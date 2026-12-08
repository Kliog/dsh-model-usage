/**
 * b18 — the release pipeline may validate anything and publish from exactly one trigger.
 *
 * Who runs this: `npm test`, so both CI runs (pre-pack and post-pack) grade it, and the same
 * machine that edits `.github/workflows/ci.yml` sees it fail locally.
 *
 * The contract:
 *
 *   pull_request (any head, fork included)   → build, test, pack, check. Uploads nothing.
 *   push on a branch                         → same. Uploads nothing.
 *   workflow_dispatch, even on the tag       → same. Uploads nothing.
 *   push of a non-version tag                → fails the tag/manifest gate. Uploads nothing.
 *   push of vX.Y.Z == manifest version       → the ONLY run that stores the package artifact,
 *                                              and only after every earlier step passed.
 *
 * Why it is worth a test file rather than a comment: the upload condition is a single `if:` line,
 * and the cheapest way to break a release pipeline is to widen it during a "quick fix" — drop the
 * event clause, or move the step above the version gate. Both changes keep CI green while making a
 * pull request's build reachable under a release-shaped artifact name.
 *
 * So this file does four things instead of trusting the prose:
 *  1. reads the workflow's OWN upload predicate and evaluates it over the trigger matrix — there is
 *     no second copy of the condition here that could drift into agreeing with a broken file;
 *  2. mutates the workflow in memory (ungated upload, write scope, a moving action tag, an
 *     ungated `pull_request_target`, upload moved ahead of the version gate) and requires the static
 *     gate to reject each one — a guard nobody tried to trip is not a guard;
 *  3. pins the interpreter's own behaviour, because gate 1 and 2 are only as trustworthy as it is;
 *  4. executes the Release-gate step's real `run:` body under a runner-shaped `bash -e -o pipefail`
 *     for every trigger, because a gate that aborts its own job on a validation run is not a gate —
 *     `--decide` exits 2 whenever an upload is not planned, which is the normal outcome on a branch
 *     push, a pull request and a manual dispatch, and errexit turns that into a red build.
 *
 * Honest scope: this evaluates the predicate with this repository's interpreter, which implements
 * the subset GitHub's expression grammar uses here. It is not the runner's evaluator. Item 4 is the
 * closest thing to a runner available offline: the step body is executed here, under the same
 * `bash --noprofile --norc -e -o pipefail` the runner uses, but that is still a local stand-in for an
 * Actions run — see the README's "What is verified" section.
 *
 * No profile, no network, no install, no DSH, no build output required: only committed files.
 */
import test from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'

import {
  MATRIX,
  WORKFLOW_PATH,
  checkStatic,
  decide,
  evaluate,
  parseExpression,
  parseWorkflow,
  runMatrix,
  topPermissions,
} from '../../scripts/ci-gate.mjs'

const workflowText = readFileSync(WORKFLOW_PATH, 'utf8')
const parsed = parseWorkflow(workflowText)
const staticResult = checkStatic(parsed)
const predicate = staticResult.predicate

test('b18: the workflow parses into steps this gate can actually see', () => {
  assert.deepEqual(parsed.issues, [], `parser issues: ${parsed.issues.join('; ')}`)
  assert.ok(parsed.steps.length >= 15, `expected the full pipeline, parsed ${parsed.steps.length} steps`)
  assert.ok(predicate, 'the upload step must expose an `if:` predicate to evaluate')
})

test('b18: static gate passes — read-only scope, full-SHA pins, gated upload as the last step', () => {
  assert.deepEqual(staticResult.fails, [], `static gate failed:\n${staticResult.fails.join('\n')}`)
  assert.deepEqual(topPermissions(parsed.lines), { contents: 'read' })
})

test('b18: the upload predicate is tag-push AND version-consistency, not either alone', () => {
  assert.match(predicate, /github\.event_name\s*==\s*'push'/)
  assert.match(predicate, /startsWith\(github\.ref,\s*'refs\/tags\/v'\)/)
  assert.match(predicate, /steps\.meta\.outputs\.releaseTag\s*==\s*'true'/)
})

test('b18: the trigger matrix has exactly one uploading case, and the predicate agrees', () => {
  assert.equal(MATRIX.filter(c => c.upload).length, 1, 'the policy itself must allow exactly one trigger')
  const rows = runMatrix(predicate)
  const bad = rows.filter(r => !r.ok)
  assert.deepEqual(bad.map(r => `${r.name} → got ${r.got}${r.err ? ' (' + r.err + ')' : ''}`), [], 'matrix disagreement')
  assert.deepEqual(
    rows.filter(r => r.got).map(r => r.name),
    ['push of the version tag, consistency gate passed'],
  )
})

test('b18: --decide reports the reason, so a skipped upload is visible rather than silent', () => {
  const say = (eventName, ref, releaseTag) => decide(predicate, { eventName, ref, releaseTag })
  assert.equal(say('pull_request', 'refs/pull/9/merge', true), false)
  assert.equal(say('push', 'refs/heads/main', true), false)
  assert.equal(say('workflow_dispatch', 'refs/tags/v0.2.13', true), false)
  assert.equal(say('push', 'refs/tags/v0.2.13', false), false)
  assert.equal(say('push', 'refs/tags/v0.2.13', true), true)
  // a CI context hands step outputs over as strings: 'false' must not read as truthy and open the gate
  assert.equal(say('push', 'refs/tags/v0.2.13', 'false'), false)
  assert.equal(say('pull_request', 'refs/pull/9/merge', 'true'), false)
  assert.equal(say('push', 'refs/tags/v0.2.13', 'true'), true)
})

// ---------------------------------------------------------------------------
// the gate must reject a workflow that quietly widened its own permissions
// ---------------------------------------------------------------------------

const MUTANTS = [
  {
    name: 'upload loses its condition',
    apply: (t) => t.replace(/^ {8}if: github\.event_name == 'push'.*$/m, '        # condition removed'),
    expect: /upload step has no `if:`/,
  },
  {
    name: 'upload gated on the tag alone (dispatch and inconsistent tags would publish)',
    apply: (t) => t.replace(/^ {8}if: github\.event_name == 'push'.*$/m, "        if: startsWith(github.ref, 'refs/tags/v')"),
    expect: /does not require event_name/,
  },
  {
    name: 'upload gated on the tag prefix without the consistency output',
    apply: (t) => t.replace(/^ {8}if: github\.event_name == 'push'.*$/m, "        if: github.event_name == 'push' && startsWith(github.ref, 'refs/tags/v')"),
    expect: /does not require the version\/tag consistency output/,
  },
  {
    name: 'top-level scope widened',
    apply: (t) => t.replace(/^permissions:$/m, 'permissions:\n  contents: read\n  packages: write\n# frozen:'),
    expect: /permissions must be exactly/,
  },
  {
    name: 'a job asks for write scope',
    apply: (t) => t.replace(/^    runs-on: ubuntu-latest$/m, '    permissions:\n      contents: write\n    runs-on: ubuntu-latest'),
    expect: /job-level permissions block|requests write scope/,
  },
  {
    name: 'an action reference becomes a moving tag',
    apply: (t) => t.replace(/actions\/checkout@[0-9a-f]{40}/, 'actions/checkout@v7'),
    expect: /not a full 40-char commit SHA/,
  },
  {
    name: 'a foreign action is added',
    apply: (t) => t.replace(/actions\/checkout@[0-9a-f]{40}/, 'somebody-elses/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1'),
    expect: /not from the actions\/ allowlist/,
  },
  {
    name: 'pull_request_target appears',
    apply: (t) => t.replace(/^  pull_request:$/m, '  pull_request_target:\n    branches: [main]\n  pull_request:'),
    expect: /pull_request_target/,
  },
  {
    name: 'a credential reference appears',
    apply: (t) => t.replace(/^  NPM_CONFIG_IGNORE_SCRIPTS/m, '  RELEASE_TOKEN: ${{ secrets.FOO }}\n  NPM_CONFIG_IGNORE_SCRIPTS'),
    expect: /repository secret/,
  },
  {
    name: 'upload stops being the last step',
    apply: (t) => {
      const i = t.lastIndexOf('      - name: Upload the verified package')
      const up = t.slice(i)
      const head = t.slice(0, i)
      const cut = head.lastIndexOf('      - name: Self-check')
      return head.slice(0, cut) + up + '\n' + head.slice(cut)
    },
    expect: /upload is not the last step/,
  },
  {
    name: 'the PR trigger disappears',
    apply: (t) => t.replace(/^  pull_request:\n    branches: \[main\]\n/m, ''),
    expect: /no pull_request trigger/,
  },
  {
    name: 'the tag filter is dropped from push',
    apply: (t) => t.replace(/^    tags: \['v\*'\]$/m, ''),
    expect: /push has no `tags:` filter/,
  },
  {
    name: 'checkout keeps credentials',
    apply: (t) => t.replace(/persist-credentials: false/, 'persist-credentials: true'),
    expect: /persist-credentials: false/,
  },
]

for (const mutant of MUTANTS) {
  test(`b18: static gate rejects the mutant "${mutant.name}"`, () => {
    const text = mutant.apply(workflowText)
    assert.notEqual(text, workflowText, 'the mutation did not apply — the test would pass vacuously')
    const result = checkStatic(parseWorkflow(text))
    assert.ok(result.fails.length, 'the mutant passed the gate')
    assert.ok(
      result.fails.some(f => mutant.expect.test(f)),
      `no failure matched ${mutant.expect}; got: ${result.fails.join(' | ')}`,
    )
  })
}

// ---------------------------------------------------------------------------
// the interpreter itself
// ---------------------------------------------------------------------------

const ctx = (over = {}) => ({
  github: { event_name: 'push', ref: 'refs/tags/v0.2.13', ...over.github },
  steps: { meta: { outputs: { releaseTag: 'true', ...over.outputs } } },
})

test('b18: expression interpreter covers exactly the grammar the workflow uses', () => {
  const run = (src, over) => evaluate(parseExpression(src), ctx(over))
  assert.equal(run("github.event_name == 'push' && startsWith(github.ref, 'refs/tags/v')"), true)
  assert.equal(run("github.event_name == 'push' && startsWith(github.ref, 'refs/tags/v')", { github: { ref: 'refs/heads/main' } }), false)
  assert.equal(run("github.ref != 'refs/heads/main'", { github: { ref: 'refs/heads/main' } }), false)
  assert.equal(run("!(github.event_name == 'push')", { github: { event_name: 'pull_request' } }), true)
  assert.equal(run("contains(github.ref, 'tags') || contains(github.ref, 'heads')"), true)
  // Derived from the fixture ref instead of a hard-coded '.12': a literal tail here silently
  // tracked whichever version the fixture happened to use, and a bump made this assertion
  // describe the previous release. Positive case comes from ctx(), negative case is fixed.
  const refTail = ctx().github.ref.replace(/^[^.]*(?=\.)/, '')
  assert.ok(refTail.startsWith('.') && refTail.length > 1, `fixture ref tail is unusable: "${refTail}"`)
  assert.equal(run(`endsWith(github.ref, '${refTail}')`), true)
  assert.equal(run("endsWith(github.ref, '.99')"), false)
  assert.equal(run("github.event_name == 'push' || github.event_name == 'pull_request'", { github: { event_name: 'pull_request' } }), true)
  assert.equal(run("steps.meta.outputs.releaseTag == 'true'", { outputs: { releaseTag: 'false' } }), false)
})

test('b18: the interpreter fails loudly instead of guessing', () => {
  assert.throws(() => parseExpression("github.event_name == 'push' &&"), /trailing|expected/)
  assert.throws(() => parseExpression("github.ref =~ 'v'"), /unexpected/)
  assert.throws(() => parseExpression("'unterminated"), /unterminated/)
  assert.throws(() => evaluate(parseExpression("format(github.ref)"), ctx()), /unsupported function/)
  // a missing context path is false-ish, never a crash and never a truthy accident
  assert.equal(evaluate(parseExpression("steps.nope.outputs.missing == 'true'"), ctx()), false)
})

test('b18: the workflow never runs a publish, install or fixture probe', () => {
  // checkStatic already covers secrets and scopes; these are the behavioural red lines of §1/§4.
  for (const forbidden of ['gh release', 'actions/gh-pages', 'npm publish', 'check:history', 'install-check', 'check:dsh']) {
    assert.ok(!workflowText.includes(forbidden), `the workflow mentions ${forbidden}`)
  }
  assert.match(workflowText, /NPM_CONFIG_IGNORE_SCRIPTS: 'true'/)
  assert.match(workflowText, /fetch-depth: 1/)
})

// ---------------------------------------------------------------------------
// the gate step's own body, executed under the runner's shell semantics
// ---------------------------------------------------------------------------

/*
 * Why this runs the body instead of asserting about it: the bug this pins was invisible to every
 * check above. `scripts/ci-gate.mjs --decide` returns 2 for "this run must not upload" — the correct,
 * expected answer on a branch push, a pull request and a manual dispatch — and the step read it with
 * `DECISION=$(…)` followed by `CODE=$?`. GitHub runs a `run: |` block with
 * `bash --noprofile --norc -e -o pipefail`; `set -uo pipefail` inside the body does not turn errexit
 * back off, so the failing substitution ended the step at exit 2 before `CODE=$?` ever ran. The
 * predicate, the matrix and the static gate were all green; only the job was red, on every non-tag
 * trigger. No in-memory evaluation of the `if:` line could see that.
 *
 * So: extract the real body out of ci.yml and execute it the way the runner would, once per trigger.
 * If someone reintroduces the bare assignment, this test fails locally, before a push.
 */

const REPO = resolve(dirname(WORKFLOW_PATH), '..', '..')

/** The gate step's `run: |` body, dedented, exactly as the runner would receive it. */
function gateStepBody(text) {
  const lines = text.split(/\r?\n/)
  const start = lines.findIndex(l => /^ {6}- name: Release gate/.test(l))
  assert.notEqual(start, -1, 'no "Release gate" step in ci.yml — this test would pass vacuously')
  let end = lines.length
  for (let i = start + 1; i < end; i++) if (/^ {6}- /.test(lines[i])) { end = i; break }
  const run = lines.findIndex((l, i) => i > start && i < end && /^ {8}run: \|\s*$/.test(l))
  assert.notEqual(run, -1, 'the gate step no longer uses a block-scalar `run: |` — nothing to execute')
  const body = []
  for (let i = run + 1; i < end; i++) {
    const line = lines[i]
    if (line.trim() === '') continue
    if (!/^ {10}/.test(line)) break
    body.push(line.replace(/^ {10}/, ''))
  }
  assert.ok(body.length >= 10, `extracted only ${body.length} body line(s) — the extractor is out of date`)
  assert.ok(!body.some(l => /\$\{\{/.test(l)), 'the extracted body contains an Actions expression — wrong slice')
  return body.join('\n') + '\n'
}

const GATE_BODY = gateStepBody(workflowText)

const RUNNER_SHELL = ['--noprofile', '--norc', '-e', '-o', 'pipefail']

const GATE_TRIGGERS = [
  { name: 'push on main', event: 'push', ref: 'refs/heads/main', releaseTag: 'false',
    gate: 'skipped', reason: 'is not a version tag push' },
  { name: 'pull_request from a fork', event: 'pull_request', ref: 'refs/pull/9/merge', releaseTag: 'false',
    gate: 'skipped', reason: 'is validation only' },
  { name: 'workflow_dispatch pinned to the tag', event: 'workflow_dispatch', ref: 'refs/tags/v0.2.13',
    releaseTag: 'true', gate: 'skipped', reason: 'is validation only' },
  { name: 'push of the version tag', event: 'push', ref: 'refs/tags/v0.2.13', releaseTag: 'true',
    gate: 'planned', reason: 'version tag push, all checks passed' },
]

for (const t of GATE_TRIGGERS) {
  test(`b18: the gate step survives runner errexit — ${t.name}`, () => {
    const dir = mkdtempSync(join(tmpdir(), 'b18-gate-'))
    const out = join(dir, 'github_output')
    try {
      writeFileSync(out, '')
      const r = spawnSync('bash', [...RUNNER_SHELL, '-c', GATE_BODY], {
        cwd: REPO, encoding: 'utf8', timeout: 180_000,
        env: { ...process.env, EVENT: t.event, REF: t.ref, RELEASE_TAG: t.releaseTag, GITHUB_OUTPUT: out },
      })
      // Missing bash is a broken environment, not a reason to skip: an unrun check must never be
      // counted as a pass, and the post-pack run grades skips.
      assert.equal(r.error, undefined, `could not run bash: ${r.error && r.error.message}`)
      assert.equal(
        r.status, 0,
        `the step aborted (exit ${r.status}) instead of recording the decision — errexit is back:\n`
        + `--- stdout ---\n${r.stdout}\n--- stderr ---\n${r.stderr}`,
      )
      const written = readFileSync(out, 'utf8')
      assert.match(written, new RegExp(`^gate=${t.gate}$`, 'm'), `wrong gate outcome for ${t.name}: ${written}`)
      assert.match(written, new RegExp(`^releaseTag=${t.releaseTag}$`, 'm'), 'releaseTag must pass through')
      assert.match(written, /^decision=upload=/m, 'the decision line must be written, not swallowed')
      assert.ok(r.stdout.includes(t.reason), `stdout lost the reason "${t.reason}": ${r.stdout}`)
      // a validation run must be visible in the log; the tag build must say it will upload
      assert.ok(r.stdout.includes(`::notice::release gate: upload=${t.gate === 'planned' ? 'planned' : 'skipped'}`),
        `notice missing: ${r.stdout}`)
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })
}

test('b18: exactly one trigger plans an upload and the others all complete with a recorded skip', () => {
  const planned = GATE_TRIGGERS.filter(t => t.gate === 'planned')
  assert.deepEqual(planned.map(t => t.name), ['push of the version tag'],
    'the trigger table must mirror the upload policy, not drift from it')
  assert.equal(planned.length, 1)
})
