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
 * So this file does three things instead of trusting the prose:
 *  1. reads the workflow's OWN upload predicate and evaluates it over the trigger matrix — there is
 *     no second copy of the condition here that could drift into agreeing with a broken file;
 *  2. mutates the workflow in memory (ungated upload, write scope, a moving action tag, an
 *     ungated `pull_request_target`, upload moved ahead of the version gate) and requires the static
 *     gate to reject each one — a guard nobody tried to trip is not a guard;
 *  3. pins the interpreter's own behaviour, because gate 1 and 2 are only as trustworthy as it is.
 *
 * Honest scope: this evaluates the predicate with this repository's interpreter, which implements
 * the subset GitHub's expression grammar uses here. It is not the runner's evaluator, and no GitHub
 * Actions run has been observed from this machine — see the README's "What is verified" section.
 *
 * No profile, no network, no install, no DSH, no build output required: only committed files.
 */
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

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
  assert.equal(say('workflow_dispatch', 'refs/tags/v0.2.12', true), false)
  assert.equal(say('push', 'refs/tags/v0.2.12', false), false)
  assert.equal(say('push', 'refs/tags/v0.2.12', true), true)
  // a CI context hands step outputs over as strings: 'false' must not read as truthy and open the gate
  assert.equal(say('push', 'refs/tags/v0.2.12', 'false'), false)
  assert.equal(say('pull_request', 'refs/pull/9/merge', 'true'), false)
  assert.equal(say('push', 'refs/tags/v0.2.12', 'true'), true)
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
  github: { event_name: 'push', ref: 'refs/tags/v0.2.12', ...over.github },
  steps: { meta: { outputs: { releaseTag: 'true', ...over.outputs } } },
})

test('b18: expression interpreter covers exactly the grammar the workflow uses', () => {
  const run = (src, over) => evaluate(parseExpression(src), ctx(over))
  assert.equal(run("github.event_name == 'push' && startsWith(github.ref, 'refs/tags/v')"), true)
  assert.equal(run("github.event_name == 'push' && startsWith(github.ref, 'refs/tags/v')", { github: { ref: 'refs/heads/main' } }), false)
  assert.equal(run("github.ref != 'refs/heads/main'", { github: { ref: 'refs/heads/main' } }), false)
  assert.equal(run("!(github.event_name == 'push')", { github: { event_name: 'pull_request' } }), true)
  assert.equal(run("contains(github.ref, 'tags') || contains(github.ref, 'heads')"), true)
  assert.equal(run("endsWith(github.ref, '.12')"), true)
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
