#!/usr/bin/env node
/**
 * CI workflow gate — the single place that decides what the release pipeline may and may not do.
 *
 *   node scripts/ci-gate.mjs --check            static structure of .github/workflows/ci.yml
 *   node scripts/ci-gate.mjs --matrix           behaviour: evaluate the workflow's OWN upload
 *                                               condition over the trigger matrix (no copy of the
 *                                               predicate, so editing the `if:` changes the verdict)
 *   node scripts/ci-gate.mjs --decide --event-name E --ref R [--release-tag true|false]
 *                                               the decision this very run will act on, for logs
 *                                               and for release-manifest.json
 *
 * Design rules this file enforces (and is itself checked by test/integration/b18-ci-gate.test.mjs):
 *
 *  1. A pull request — including one from an untrusted fork — only VALIDATES. It never uploads the
 *     built package, never sees a credential, never touches a Release.
 *  2. Uploading the package requires a `push` whose ref is a version tag AND the tag/manifest
 *     consistency gate having passed (steps.meta.outputs.releaseTag == 'true'). A manual
 *     workflow_dispatch run never uploads, even when dispatched on the release tag: the publishable
 *     record is the tag push, not an operator clicking a button.
 *  3. Least privilege is asserted, not assumed: exactly one top-level `permissions: contents: read`,
 *     no job-level permissions block, no secret or OIDC reference, every action pinned to a full
 *     40-hex commit SHA.
 *  4. Upload must be the LAST step: nothing may run after an artifact has been published to the
 *     Actions artifact store and still be able to invalidate it.
 *
 * Honesty note: `--matrix` evaluates the condition with a local interpreter for the subset of
 * GitHub's expression grammar used here (== != && || ! () startsWith endsWith contains, dotted
 * context paths). It proves the predicate says what it claims; it is not the runner's evaluator, and
 * no GitHub Actions run has been observed from this machine.
 */

import { readFileSync, realpathSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, join, resolve } from 'node:path'

const HERE = dirname(fileURLToPath(import.meta.url))
const ROOT = join(HERE, '..')
export const WORKFLOW_PATH = join(ROOT, '.github', 'workflows', 'ci.yml')
const TAG_PREFIX = 'refs/tags/v'

// ---------------------------------------------------------------------------
// minimal YAML reader for this file's shape (steps at 6 spaces, props at 8)
// ---------------------------------------------------------------------------

export function parseWorkflow(text) {
  const lines = text.split(/\r?\n/)
  const steps = []
  let cur = null
  let sawJobs = false
  let sawTopPermissions = false
  const issues = []

  for (let i = 0; i < lines.length; i++) {
    const raw = lines[i]
    if (/^\s*#/.test(raw)) continue
    if (/^jobs:\s*$/.test(raw)) sawJobs = true
    if (/^permissions:\s*$/.test(raw)) sawTopPermissions = true

    const start = /^ {6}- (.*)$/.exec(raw)
    if (start) {
      cur = { index: steps.length, line: i + 1, props: {}, block: [] }
      steps.push(cur)
      const inline = /^([A-Za-z][A-Za-z0-9_-]*):\s*(.*)$/.exec(start[1])
      if (inline) cur.props[inline[1]] = inline[2].trim()
      else cur.block.push(start[1])
      continue
    }
    if (!cur) continue
    const prop = /^ {8}([A-Za-z][A-Za-z0-9_-]*):\s?(.*)$/.exec(raw)
    if (prop) {
      cur.props[prop[1]] = prop[2].trim()
      continue
    }
    cur.block.push(raw)
  }
  if (!sawJobs) issues.push('no top-level `jobs:` key found — the file shape is not what this gate reads')
  if (!sawTopPermissions) issues.push('no top-level `permissions:` key found')
  if (steps.length < 5) issues.push(`only ${steps.length} steps parsed — the file was re-indented and this gate can no longer see it`)
  return { lines, steps, issues }
}

/** Top-level `permissions:` map (column-0 key, entries indented). */
export function topPermissions(lines) {
  const out = {}
  let start = -1
  for (let i = 0; i < lines.length; i++) {
    if (/^\s*#/.test(lines[i])) continue
    if (/^permissions:\s*$/.test(lines[i])) { start = i; continue }
    if (start < 0) continue
    if (/^\S/.test(lines[i])) break
    const kv = /^\s+([A-Za-z0-9_*-]+):\s*(\S+)\s*$/.exec(lines[i])
    if (kv) out[kv[1]] = kv[2]
  }
  return out
}

/** Every `uses:` reference with its line number. */
export function actionRefs(lines) {
  const out = []
  lines.forEach((raw, i) => {
    if (/^\s*#/.test(raw)) return
    const m = /^\s*(?:-\s+)?uses:\s*(\S+)\s*$/.exec(raw)
    if (m) out.push({ line: i + 1, ref: m[1] })
  })
  return out
}

/** Trigger names declared in the `on:` block, one level deep. */
export function triggers(lines) {
  const found = new Set()
  let inOn = false
  for (const raw of lines) {
    if (/^\s*#/.test(raw)) continue
    if (/^(on|true):\s*$/.test(raw)) { inOn = true; continue }
    if (inOn && /^\S/.test(raw)) break
    if (!inOn) continue
    const m = /^ {2}([A-Za-z_]+):\s*$/.exec(raw)
    if (m) found.add(m[1])
  }
  return found
}

export function tagFilters(lines) {
  let inOn = false
  let inPush = false
  const tags = []
  for (const raw of lines) {
    if (/^\s*#/.test(raw)) continue
    if (/^(on|true):\s*$/.test(raw)) { inOn = true; continue }
    if (inOn && /^\S/.test(raw)) break
    if (!inOn) continue
    if (/^ {2}push:\s*$/.test(raw)) { inPush = true; continue }
    if (inPush && /^ {2}\S/.test(raw)) inPush = false
    if (!inPush) continue
    const m = /^ {4}tags:\s*\[(.*)\]\s*$/.exec(raw)
    if (m) tags.push(...m[1].split(',').map(s => s.trim().replace(/^['"]|['"]$/g, '')).filter(Boolean))
  }
  return tags
}

// ---------------------------------------------------------------------------
// GitHub expression subset: tokenizer, parser, evaluator
// ---------------------------------------------------------------------------

function tokenize(src) {
  const t = []
  let i = 0
  while (i < src.length) {
    const c = src[i]
    if (/\s/.test(c)) { i++; continue }
    if (c === "'") {
      let j = i + 1
      let s = ''
      while (j < src.length && src[j] !== "'") { s += src[j]; j++ }
      if (j >= src.length) throw new Error(`unterminated string in: ${src}`)
      t.push({ k: 'str', v: s })
      i = j + 1
      continue
    }
    const two = src.slice(i, i + 2)
    if (['&&', '||', '==', '!='].includes(two)) { t.push({ k: two }); i += 2; continue }
    if ('()!,'.includes(c)) { t.push({ k: c }); i++; continue }
    if (/[A-Za-z_]/.test(c)) {
      let j = i
      while (j < src.length && /[A-Za-z0-9_.]/.test(src[j])) j++
      t.push({ k: 'id', v: src.slice(i, j) })
      i = j
      continue
    }
    if (/[0-9]/.test(c)) {
      let j = i
      while (j < src.length && /[0-9.]/.test(src[j])) j++
      t.push({ k: 'num', v: Number(src.slice(i, j)) })
      i = j
      continue
    }
    throw new Error(`unexpected "${c}" at ${i} in: ${src}`)
  }
  t.push({ k: 'eof' })
  return t
}

export function parseExpression(src) {
  const tk = tokenize(src)
  let p = 0
  const peek = () => tk[p]
  const eat = (k) => {
    if (peek().k !== k) throw new Error(`expected ${k}, found ${peek().v ?? peek().k} in: ${src}`)
    return tk[p++]
  }
  const primary = () => {
    const t = peek()
    if (t.k === '(') { eat('('); const e = or(); eat(')'); return e }
    if (t.k === 'str') { eat('str'); return { type: 'lit', value: t.v } }
    if (t.k === 'num') { eat('num'); return { type: 'lit', value: t.v } }
    if (t.k === '!') { eat('!'); return { type: 'not', a: primary() } }
    if (t.k === 'id') {
      eat('id')
      if (peek().k === '(') {
        eat('(')
        const args = []
        if (peek().k !== ')') {
          args.push(or())
          while (peek().k === ',') { eat(','); args.push(or()) }
        }
        eat(')')
        return { type: 'call', name: t.v, args }
      }
      return { type: 'ctx', path: t.v }
    }
    throw new Error(`unexpected ${t.v ?? t.k} in: ${src}`)
  }
  const cmp = () => {
    const a = primary()
    const t = peek()
    if (t.k === '==' || t.k === '!=') { eat(t.k); return { type: 'cmp', op: t.k, a, b: primary() } }
    return a
  }
  const and = () => { let a = cmp(); while (peek().k === '&&') { eat('&&'); a = { type: 'and', a, b: cmp() } } return a }
  const or = () => { let a = and(); while (peek().k === '||') { eat('||'); a = { type: 'or', a, b: and() } } return a }
  const e = or()
  if (peek().k !== 'eof') throw new Error(`trailing tokens in: ${src}`)
  return e
}

const truthy = (v) => !(v === undefined || v === null || v === false || v === '' || (typeof v === 'number' && v === 0))
const str = (v) => (v === true ? 'true' : v === false ? 'false' : v === undefined || v === null ? '' : String(v))
const looseEq = (a, b) => (typeof a === 'boolean' || typeof b === 'boolean' ? str(a) === str(b) : str(a) === str(b))

const FUNCS = {
  startswith: (a, b) => str(a).startsWith(str(b)),
  endswith: (a, b) => str(a).endsWith(str(b)),
  contains: (a, b) => (Array.isArray(a) ? a.map(str).includes(str(b)) : str(a).includes(str(b))),
}

function lookup(ctx, path) {
  let v = ctx
  for (const seg of path.split('.')) {
    if (v === undefined || v === null) return undefined
    v = v[seg]
  }
  return v
}

export function evaluate(node, ctx) {
  switch (node.type) {
    case 'lit': return node.value
    case 'ctx': return lookup(ctx, node.path)
    case 'not': return !truthy(evaluate(node.a, ctx))
    case 'and': return truthy(evaluate(node.a, ctx)) && truthy(evaluate(node.b, ctx))
    case 'or': return truthy(evaluate(node.a, ctx)) || truthy(evaluate(node.b, ctx))
    case 'cmp': {
      const eq = looseEq(evaluate(node.a, ctx), evaluate(node.b, ctx))
      return node.op === '==' ? eq : !eq
    }
    case 'call': {
      const f = FUNCS[node.name.toLowerCase()]
      if (!f) throw new Error(`unsupported function "${node.name}" — extend this gate deliberately, not silently`)
      return f(...node.args.map(a => evaluate(a, ctx)))
    }
    default: throw new Error('unknown node ' + node.type)
  }
}

/** Run the workflow's own upload predicate against a trigger context. */
export function decide(predicateSrc, { eventName, ref, releaseTag = true }) {
  // Accept a real boolean or the string a CI context hands over: a bare truthiness test would read
  // the string 'false' as true and silently open the upload gate.
  const gate = releaseTag === true || releaseTag === 'true'
  const ctx = {
    github: { event_name: eventName, ref, repository: 'Kliog/dsh-model-usage', actor: 'octocat' },
    steps: { meta: { outputs: { releaseTag: gate ? 'true' : 'false' } } },
  }
  const src = predicateSrc.replace(/^\s*\$\{\{/, '').replace(/\}\}\s*$/, '').trim()
  return evaluate(parseExpression(src), ctx)
}

// ---------------------------------------------------------------------------
// the trigger matrix: what may upload, and what must not
// ---------------------------------------------------------------------------

export const MATRIX = [
  { name: 'pull_request from a fork (validation only)', eventName: 'pull_request', ref: 'refs/pull/7/merge', releaseTag: true, upload: false },
  { name: 'pull_request with the version in package.json', eventName: 'pull_request', ref: 'refs/pull/12/head', releaseTag: true, upload: false },
  { name: 'push on main (moving branch)', eventName: 'push', ref: 'refs/heads/main', releaseTag: true, upload: false },
  { name: 'push on a feature branch', eventName: 'push', ref: 'refs/heads/feature/x', releaseTag: true, upload: false },
  { name: 'workflow_dispatch from main', eventName: 'workflow_dispatch', ref: 'refs/heads/main', releaseTag: true, upload: false },
  { name: 'workflow_dispatch pinned to the release tag', eventName: 'workflow_dispatch', ref: 'refs/tags/v0.2.12', releaseTag: true, upload: false },
  { name: 'push of a non-version tag', eventName: 'push', ref: 'refs/tags/nightly', releaseTag: true, upload: false },
  { name: 'push of a v-prefixed but inconsistent tag', eventName: 'push', ref: 'refs/tags/v9.9.9', releaseTag: false, upload: false },
  { name: 'push of v* with the version gate not reached', eventName: 'push', ref: 'refs/tags/v0.2.12', releaseTag: false, upload: false },
  { name: 'push of the version tag, consistency gate passed', eventName: 'push', ref: 'refs/tags/v0.2.12', releaseTag: true, upload: true },
]

// ---------------------------------------------------------------------------
// gates
// ---------------------------------------------------------------------------

const FORBIDDEN = [
  [/secrets\./, 'references a repository secret'],
  [/GITHUB_TOKEN/, 'references the workflow token'],
  [/id-token:\s*write/, 'requests an OIDC token'],
  [/contents:\s*write/, 'requests write scope'],
  [/packages:\s*write|deployments:\s*write|pull-requests:\s*write|actions:\s*write/, 'requests another write scope'],
  [/pull_request_target/, 'uses pull_request_target (runs baseline workflow code with full secrets)'],
  [/gh\s+release|gh\s+workflow/, 'calls gh to publish'],
  [/softprops\/action-gh-release|actions\/deploy-pages/, 'uses a publishing action'],
  [/dsh\s+plugin[^\n]*\s(add|install|remove)/, 'installs or removes a bundle'],
  [/npm\s+(publish|pack\s+--pack-destination\s+\/)/, 'publishes or writes outside the workspace'],
  [/\bnpx\b/, 'fetches and runs a foreign package'],
]

export function checkStatic(wf) {
  const fails = []
  const notes = []
  const { lines, steps, issues } = wf
  issues.forEach(i => fails.push(i))

  // 1. least privilege
  const perms = topPermissions(lines)
  const keys = Object.keys(perms)
  if (keys.length !== 1 || keys[0] !== 'contents' || perms.contents !== 'read') {
    fails.push(`top-level permissions must be exactly {contents: read}, got ${JSON.stringify(perms)}`)
  } else notes.push('permissions: contents: read (only)')
  const jobPerms = lines.map((l, i) => [/^\s+permissions:\s*$/.test(l) ? i + 1 : 0, l]).filter(([n]) => n)
  if (jobPerms.length) fails.push(`job-level permissions block at line ${jobPerms[0][0]} — every privilege change needs its own approval`)
  for (const [re, why] of FORBIDDEN) {
    const hit = []
    lines.forEach((l, i) => { if (!/^\s*#/.test(l) && re.test(l)) hit.push(i + 1) })
    if (hit.length) fails.push(`line ${hit.join(', ')}: ${why}`)
  }

  // 2. triggers: PR validates, tags are the only publishable trigger
  const trig = triggers(lines)
  if (!trig.has('pull_request')) fails.push('no pull_request trigger — a PR would not be validated at all')
  if (!trig.has('push')) fails.push('no push trigger — the version tag could not be gated')
  const tf = tagFilters(lines)
  if (!tf.length) fails.push('push has no `tags:` filter, so branch pushes would look like release builds')
  else if (!tf.includes('v*')) notes.push(`tag filter: ${tf.join(', ')}`)

  // 3. every action pinned to a full commit SHA, from an owned allowlist
  const refs = actionRefs(lines)
  if (!refs.length) fails.push('no action refs parsed — this gate cannot see the workflow body')
  const ALLOWED_OWNERS = /^actions\//
  for (const { line, ref } of refs) {
    const m = /^([^@]+)@(.+)$/.exec(ref)
    if (!m) { fails.push(`line ${line}: action "${ref}" has no version reference at all`); continue }
    if (!/^[0-9a-f]{40}$/.test(m[2])) fails.push(`line ${line}: action "${ref}" is pinned to "${m[2]}", not a full 40-char commit SHA`)
    if (!ALLOWED_OWNERS.test(m[1])) fails.push(`line ${line}: action "${m[1]}" is not from the actions/ allowlist`)
  }
  if (refs.length) notes.push(`${refs.length} action ref(s), all full-SHA pinned from actions/`)
  const checkout = steps.find(s => (s.props.uses || '').startsWith('actions/checkout@'))
  if (!checkout) fails.push('no actions/checkout step found')
  else {
    const body = checkout.block.join('\n')
    if (!/persist-credentials:\s*false/.test(body)) fails.push(`line ${checkout.line}: checkout must set persist-credentials: false`)
    else notes.push('checkout: persist-credentials false')
  }

  // 4. the upload step: tag-push-only, gated on the consistency output, and last
  const upload = steps.filter(s => (s.props.uses || '').startsWith('actions/upload-artifact@'))
  if (upload.length !== 1) fails.push(`expected exactly one upload-artifact step, found ${upload.length}`)
  let predicate = null
  if (upload.length === 1) {
    const up = upload[0]
    predicate = up.props.if
    if (!predicate) fails.push(`line ${up.line}: the upload step has no \`if:\` — it would upload on every trigger, including pull requests`)
    else if (!/refs\/tags\/v/.test(predicate)) fails.push(`line ${up.line}: upload \`if\` does not require a v* tag ref: ${predicate}`)
    else if (!/github\.event_name\s*==\s*'push'/.test(predicate)) fails.push(`line ${up.line}: upload \`if\` does not require event_name == 'push' (a manual dispatch must not upload): ${predicate}`)
    else if (!/releaseTag/.test(predicate)) fails.push(`line ${up.line}: upload \`if\` does not require the version/tag consistency output: ${predicate}`)
    if (up.index !== steps.length - 1) {
      const after = steps.filter(s => s.index > up.index).map(s => `#${s.index + 1} ${s.props.name || s.props.uses || 'step'}`)
      fails.push(`line ${up.line}: upload is not the last step — these run after it: ${after.join('; ')}`)
    } else notes.push('upload is the final step')
    const gate = steps.find(s => s.props.id === 'meta')
    if (!gate) fails.push('no step with id: meta (the version/tag consistency gate) — the upload condition has nothing to depend on')
    else if (up.line < gate.line) fails.push('the upload step precedes the version/tag consistency gate')
    else notes.push(`upload (#${up.index + 1}) follows the tag gate (#${gate.index + 1})`)
  }
  return { fails, notes, steps, predicate, uploadStep: upload[0] || null }
}

export function runMatrix(predicateSrc) {
  return MATRIX.map(c => {
    let got
    let err = null
    try { got = decide(predicateSrc, c) } catch (e) { got = false; err = e.message }
    return { ...c, got, ok: got === c.upload, err }
  })
}

// ---------------------------------------------------------------------------
// CLI
// ---------------------------------------------------------------------------

const args = process.argv.slice(2)
const flag = (name) => args.includes(`--${name}`)
const opt = (name, dflt) => { const i = args.indexOf(`--${name}`); return i >= 0 && args[i + 1] ? args[i + 1] : dflt }

function reportCheck() {
  const wf = parseWorkflow(readFileSync(WORKFLOW_PATH, 'utf8'))
  const { fails, notes, predicate } = checkStatic(wf)
  console.log(`[ci-gate] static: ${WORKFLOW_PATH.replace(ROOT + '/', '')}`)
  for (const n of notes) console.log(`  ok    ${n}`)
  for (const f of fails) console.error(`  FAIL  ${f}`)
  if (fails.length) { console.error(`[ci-gate] FAIL — ${fails.length} structural problem(s)`); return 1 }
  if (!predicate) { console.error('[ci-gate] FAIL — no upload predicate to evaluate'); return 1 }
  console.log(`[ci-gate] static PASS — upload predicate: ${predicate}`)
  return 0
}

function reportMatrix() {
  const wf = parseWorkflow(readFileSync(WORKFLOW_PATH, 'utf8'))
  const { fails, predicate } = checkStatic(wf)
  if (fails.length || !predicate) {
    for (const f of fails) console.error(`  FAIL  ${f}`)
    console.error('[ci-gate] FAIL — cannot evaluate the matrix before the static gate passes')
    return 1
  }
  const rows = runMatrix(predicate)
  console.log('[ci-gate] trigger matrix, evaluated against the workflow\'s own upload condition:')
  let bad = 0
  for (const r of rows) {
    if (!r.ok) bad++
    console.log(`  ${r.ok ? 'ok  ' : 'FAIL'}  ${r.upload ? 'UPLOAD ' : 'validate only'}  ${r.name}${r.err ? ' — ' + r.err : ''}`)
  }
  if (bad) { console.error(`[ci-gate] FAIL — ${bad} trigger case(s) disagree with the policy`); return 1 }
  console.log(`[ci-gate] matrix PASS — ${rows.length} cases; exactly ${rows.filter(r => r.upload).length} may upload`)
  return 0
}

function reportDecide() {
  const eventName = opt('event-name', '')
  const ref = opt('ref', '')
  const releaseTag = opt('release-tag', 'false') === 'true'
  const wf = parseWorkflow(readFileSync(WORKFLOW_PATH, 'utf8'))
  const { predicate } = checkStatic(wf)
  if (!predicate) { console.log('upload=skipped (the workflow has no gated upload step)'); return 1 }
  const yes = decide(predicate, { eventName, ref, releaseTag })
  const reason = eventName !== 'push'
    ? `${eventName || 'unknown event'} is validation only`
    : !ref.startsWith(TAG_PREFIX)
      ? `${ref || 'no ref'} is not a version tag push`
      : !releaseTag
        ? 'the tag/manifest consistency gate did not pass'
        : 'version tag push, all checks passed'
  console.log(`upload=${yes ? 'planned' : 'skipped'} (${reason})`)
  return yes ? 0 : 2
}

// CLI tail. Guarded: this module is imported by test/integration/b18-ci-gate.test.mjs, and an
// unconditional process.exit() there would end the test worker before a single assertion ran — the
// file would then report as passed while proving nothing. Only the direct invocation may exit.
const invokedDirectly = (() => {
  const entry = process.argv[1]
  if (!entry) return false
  try { return realpathSync(resolve(entry)) === realpathSync(fileURLToPath(import.meta.url)) } catch { return false }
})()

if (invokedDirectly) {
  if (flag('matrix')) process.exit(reportMatrix())
  if (flag('decide')) process.exit(reportDecide())
  process.exit(reportCheck())
}
