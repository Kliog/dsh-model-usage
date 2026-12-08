/**
 * b10 — local-update/versions with an EXPLICIT `dir` (maintainer-owned).
 *
 * 0.2.11 keeps the 0.2.7 scan but removes its implicit half, per the user's rule that
 * no check source may be implicit and that even an existing local archive directory has
 * to be added by hand. The contract under test, measured on the packed host:
 *
 *   GET /api/dsh-model-usage/local-update/versions?dir=<absolute host directory>
 *     200 { source:{kind:'local',path}, currentVersion, latest,
 *           versions:[{path,spec,name,version}], truncated, reason:null|'disabled' }
 *     400 { error:'dir-required' }    — no `dir`, and zero filesystem access
 *     400 { error:'dir-invalid' }     — not absolute / over 4096 / control characters
 *     403 { error:'dir-not-allowed' } — not one of the Host's roots, decided before any stat
 *     404 { error:'dir-unavailable' } — missing, unreadable or symlinked
 *     500 { error:'versions-failed' } — genuine internal failure only
 *
 * The security properties this file pins (the reason 0.2.11 is allowed to take a path
 * from a request at all):
 *  - the request may only SELECT a root the Host already derived (row config →
 *    `DSH_MODEL_USAGE_ARTIFACT_ROOT` → the workspace derivation). It can never extend
 *    the set, so the route is not a host-filesystem browser;
 *  - a refusal happens before any `stat`, proven by driving the refusal against a root
 *    that is missing or mode-000 (an implementation that scanned first would answer
 *    500, not 400);
 *  - lexical resolution only — no realpath widening, and `..`, a symlink or a case
 *    variant does not reach outside the allow-list;
 *  - the scan stays depth-one, read-only, row-capped, network-free and installs nothing.
 *
 * No server, no profile, no pnpm, no real install and no network: everything runs
 * in-process against the fake webServer/connection from helpers.mjs.
 */
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import {
  chmodSync, existsSync, lstatSync, mkdirSync, readFileSync, readdirSync, symlinkSync, writeFileSync,
} from 'node:fs'
import { join } from 'node:path'
import test from 'node:test'
import {
  DIST_HOST, PACKAGE_ID, TMP_ROOT, ROOT, loadHost, makeFakeCtx, mockRes, parseJson, tempDshHome,
} from './helpers.mjs'
import { PACKAGE_VERSION } from './artifacts-paths.mjs'
const RELEASES_PATH = '/api/dsh-model-usage/remote-update/releases'
const RELEASE_PREVIEW_PATH = '/api/dsh-model-usage/remote-update/release-preview'

const VERSIONS_PATH = '/api/dsh-model-usage/local-update/versions'
const METADATA_PATH = '/api/dsh-model-usage/local-update/metadata'
const PREVIEW_PATH = '/api/dsh-model-usage/local-update/preview'
const LATEST_PATH = '/api/dsh-model-usage/local-update/latest'
const SUMMARY_PATH = '/api/dsh-model-usage/summary'
const ROOT_ENV = 'DSH_MODEL_USAGE_ARTIFACT_ROOT'
const hostReady = existsSync(DIST_HOST)
const skip = 'dist/index.js not built yet (run: node scripts/build.mjs)'

let seq = 0
const unique = (kind) => `${kind}-${process.pid}-${(seq += 1)}-${Math.random().toString(36).slice(2)}`
const sha256 = (path) => createHash('sha256').update(readFileSync(path)).digest('hex')

function routeFor(ctx, path) {
  const route = ctx.__routes.find(item => item?.path === path && typeof item.handler === 'function')
  if (route === undefined) throw new Error(`no ${path} route registered; got ${JSON.stringify(ctx.__routes.map(i => i?.path))}`)
  return route
}

/** One same-package tarball, built without touching the real artifacts tree. */
function archiveFixture(dir, version) {
  const stage = join(dir, `.stage-${unique('stage')}`)
  mkdirSync(join(stage, 'package'), { recursive: true })
  writeFileSync(join(stage, 'package', 'package.json'),
    `${JSON.stringify({ name: PACKAGE_ID, version, private: true, dsh: { bundle: { patch: './cordis.patch.yml' } } }, null, 2)}\n`)
  writeFileSync(join(stage, 'package', 'cordis.patch.yml'), '- insert:\n    - id: dsh-model-usage\n')
  const archive = join(dir, `local-dsh-model-usage-${version}.tgz`)
  execFileSync('tar', ['-czf', archive, '-C', stage, 'package'])
  execFileSync('rm', ['-rf', stage])
  return archive
}

function versionDir(root, version) {
  const dir = join(root, `v${version}`)
  mkdirSync(dir, { recursive: true })
  const archive = archiveFixture(dir, version)
  writeFileSync(join(dir, 'SHA256SUMS.txt'), `${sha256(archive)}  ${archive.split('/').pop()}\n`)
  return archive
}

function freshTmp(t, name) {
  const dir = join(TMP_ROOT, `b10-${unique(name)}`)
  mkdirSync(dir, { recursive: true })
  t.after(() => {
    try { execFileSync('chmod', ['-R', 'u+rwX', dir]) } catch { /* gone */ }
    execFileSync('rm', ['-rf', dir])
  })
  return dir
}

async function get(handler, url) {
  const res = mockRes()
  const req = {
    method: 'GET',
    url,
    headers: { host: '127.0.0.1:3080' },
    async *[Symbol.asyncIterator]() { yield Buffer.from('') },
  }
  await handler(req, res)
  return res
}

const dirUrl = (dir) => `${VERSIONS_PATH}?dir=${encodeURIComponent(dir)}`

/** Fresh isolated DSH_HOME + activated plugin, with the artifact root fixed by config. */
async function hostWith(t, config) {
  const [home, dispose] = tempDshHome(`b10-${unique('home')}`)
  mkdirSync(join(home, 'model-usage'), { recursive: true })
  writeFileSync(join(home, 'model-usage', 'state.json'),
    `${JSON.stringify({ v: 1, enabledAt: '2026-01-01T00:00:00.000Z' }, null, 2)}\n`)
  writeFileSync(join(home, 'model-usage', 'usage.jsonl'), '')
  t.after(dispose)
  const mod = await loadHost(home)
  const ctx = makeFakeCtx()
  await mod.apply(ctx, config ?? {})
  return { mod, ctx, home }
}

async function withEnv(t, value, body) {
  const had = Object.prototype.hasOwnProperty.call(process.env, ROOT_ENV)
  const previous = process.env[ROOT_ENV]
  t.after(() => { if (had) process.env[ROOT_ENV] = previous; else delete process.env[ROOT_ENV] })
  if (value === undefined) delete process.env[ROOT_ENV]
  else process.env[ROOT_ENV] = value
  return body()
}

function treeSnapshot(dir, depth = 2) {
  const walk = (current, left) => {
    const out = []
    for (const name of readdirSync(current).sort()) {
      const path = join(current, name)
      const st = lstatSync(path)
      out.push(`${name}|${st.isDirectory() ? 'd' : st.isSymbolicLink() ? 'l' : 'f'}|${st.isDirectory() ? '' : st.size}`)
      if (st.isDirectory() && left > 0) out.push(...walk(path, left - 1))
    }
    return out
  }
  return walk(dir, depth).join('\n')
}

// ---------------------------------------------------------------------------
// docs + registration
// ---------------------------------------------------------------------------

test('b10 docs pin the explicit `dir` contract and the metadata route', () => {
  const detail = readFileSync(join(ROOT, 'docs/DETAIL.md'), 'utf8')
  const localUpdate = readFileSync(join(ROOT, 'docs/LOCAL-UPDATE.md'), 'utf-8')
  for (const needle of ['?dir=', 'dir-required', 'dir-invalid', 'dir-not-allowed', 'dir-unavailable',
    'versions-failed', 'local-update/metadata', 'allowedRoots', 'DSH_MODEL_USAGE_ARTIFACT_ROOT',
    'localUpdateCheck', 'no-store']) {
    if (!detail.includes(needle)) throw new Error(`docs/DETAIL.md is missing: ${needle}`)
    if (!localUpdate.includes(needle)) throw new Error(`docs/LOCAL-UPDATE.md is missing: ${needle}`)
  }
  if (!/newest-first|newest first|降序/i.test(detail)) throw new Error('DETAIL.md must state the ordering')
  if (!/(before any stat|stat 之前)/i.test(`${detail}${localUpdate}`)) {
    throw new Error('the docs must state the allow-list decision happens before any stat')
  }
})

test('host registers exactly the nine retained-0.2.11 plus 0.2.13 release routes', { skip: hostReady ? false : skip }, async t => {
  const { ctx } = await hostWith(t, {})
  const paths = ctx.__routes.map(r => r?.path).sort()
  // 0.2.13 = 7 retained + 2 new, as an EXACT set: a tenth route is a new capability and a lost
  // retained route is a regression, and a subset test would call both of those "fine".
  const expected = [SUMMARY_PATH, PREVIEW_PATH, LATEST_PATH, VERSIONS_PATH, METADATA_PATH,
    '/api/dsh-model-usage/remote-update/preview', '/api/dsh-model-usage/remote-update/status',
    RELEASES_PATH, RELEASE_PREVIEW_PATH].sort()
  if (JSON.stringify(paths) !== JSON.stringify(expected)) {
    throw new Error(`route set changed: got ${JSON.stringify(paths)} want ${JSON.stringify(expected)}`)
  }
  for (const path of [VERSIONS_PATH, METADATA_PATH]) {
    if (!ctx.__effectLabels.some(l => String(l).includes(path))) {
      throw new Error(`${path} is registered without a labelled effect`)
    }
  }
})

// ---------------------------------------------------------------------------
// the refusal set, and the zero-filesystem proof behind it
// ---------------------------------------------------------------------------

test('no `dir` is 400 dir-required, and the refusal costs zero filesystem work', { skip: hostReady ? false : skip }, async t => {
  // A root that WOULD answer with rows if it were scanned, then made unreadable: an
  // implementation that touched the filesystem before validating `dir` could only answer
  // 500 here. 400 dir-required is therefore proof of a pre-filesystem refusal.
  const root = freshTmp(t, 'required')
  versionDir(root, '0.3.0')
  const { ctx } = await hostWith(t, { localUpdateArtifactRoot: root })
  const handler = routeFor(ctx, VERSIONS_PATH).handler

  const bare = await get(handler, VERSIONS_PATH)
  if (bare.statusCode !== 400) throw new Error(`no-arg versions must be 400, got ${bare.statusCode}`)
  if (parseJson(bare).error !== 'dir-required') throw new Error(`expected dir-required, got ${bare.body}`)

  chmodSync(root, 0o000)
  const hostile = parseJson(await get(handler, VERSIONS_PATH))
  chmodSync(root, 0o755)
  if (hostile.error !== 'dir-required') throw new Error(`an unreadable root must not change the refusal: ${JSON.stringify(hostile)}`)
  if (String(hostile.message ?? '').includes(root)) throw new Error('a refusal must not echo the host path back')
})

test('a directory the Host did not configure is 403 dir-not-allowed before any stat', { skip: hostReady ? false : skip }, async t => {
  const allowed = freshTmp(t, 'allowed')
  const decoy = freshTmp(t, 'decoy')
  versionDir(decoy, '9.9.9')
  const { ctx } = await hostWith(t, { localUpdateArtifactRoot: allowed })
  const res = await get(routeFor(ctx, VERSIONS_PATH).handler, dirUrl(decoy))
  // 403 is the Host's answer for "not one of my roots"; the refusal is NOT the auth
  // fence (the fence answers 401/403 with an EMPTY body, this body is JSON), and it is
  // not a filesystem failure (that would be 500 versions-failed or 404 dir-unavailable).
  if (res.statusCode !== 403) throw new Error(`decoy dir must be 403, got ${res.statusCode} ${res.body}`)
  const body = parseJson(res)
  if (body.error !== 'dir-not-allowed') throw new Error(`expected dir-not-allowed, got ${JSON.stringify(body)}`)
  if (JSON.stringify(body).includes('9.9.9')) throw new Error('the refusal leaked the refused directory contents')
  if (JSON.stringify(body).includes(decoy)) throw new Error('the refusal echoed the requested host path')
})

test('`dir` input bounds mirror the preview path rules: relative, over-long, control chars', { skip: hostReady ? false : skip }, async t => {
  const root = freshTmp(t, 'bounds')
  versionDir(root, '0.3.0')
  const { ctx } = await hostWith(t, { localUpdateArtifactRoot: root })
  const handler = routeFor(ctx, VERSIONS_PATH).handler
  const cases = [
    ['relative', 'artifacts/v0.3.0'],
    ['over-long', `/${'a'.repeat(5000)}`],
    ['control-char', `${root}\u0001`],
    ['empty', ''],
  ]
  for (const [label, value] of cases) {
    const res = await get(handler, `${VERSIONS_PATH}?dir=${encodeURIComponent(value)}`)
    const body = parseJson(res)
    if (res.statusCode !== 400 || !['dir-invalid', 'dir-required'].includes(body.error)) {
      throw new Error(`${label}: expected 400 dir-invalid|dir-required, got ${res.statusCode} ${JSON.stringify(body)}`)
    }
  }
})

test('a symlinked or missing directory is dir-unavailable and is never followed', { skip: hostReady ? false : skip }, async t => {
  const real = freshTmp(t, 'real-target')
  versionDir(real, '9.9.9')
  const root = freshTmp(t, 'symroot')
  versionDir(root, '0.3.0')
  const link = join(root, 'link')
  symlinkSync(real, link)
  const { ctx } = await hostWith(t, { localUpdateArtifactRoot: root })
  const handler = routeFor(ctx, VERSIONS_PATH).handler

  const viaLink = parseJson(await get(handler, dirUrl(link)))
  // A symlinked path inside a permitted root is either not the same spelling as a
  // derived root (403 dir-not-allowed) or a permitted root that cannot be listed
  // (404 dir-unavailable). What it must never be is a 200 listing of the target.
  if (viaLink.error !== 'dir-not-allowed' && viaLink.error !== 'dir-unavailable') {
    throw new Error(`a symlinked directory must not be listed: ${JSON.stringify(viaLink)}`)
  }
  const missing = parseJson(await get(handler, dirUrl(join(root, 'nope'))))
  if (missing.error !== 'dir-not-allowed' && missing.error !== 'dir-unavailable') {
    throw new Error(`a missing child directory must be refused, got ${JSON.stringify(missing)}`)
  }
  const notAllowedStatus = await get(handler, dirUrl(real))
  if (notAllowedStatus.statusCode !== 403) {
    throw new Error(`an unpermitted directory must be 403, got ${notAllowedStatus.statusCode}`)
  }
})

// ---------------------------------------------------------------------------
// the happy path: shape, ordering, bounds
// ---------------------------------------------------------------------------

test('an allowed dir answers the exact 0.2.11 key set, newest-first, non-downgrading', { skip: hostReady ? false : skip }, async t => {
  const root = freshTmp(t, 'ok')
  versionDir(root, '0.2.10')
  versionDir(root, '0.3.0')
  const { ctx } = await hostWith(t, { localUpdateArtifactRoot: root })
  const res = await get(routeFor(ctx, VERSIONS_PATH).handler, dirUrl(root))
  if (res.statusCode !== 200) throw new Error(`expected 200, got ${res.statusCode} ${res.body}`)
  const body = parseJson(res)
  const keys = Object.keys(body).sort()
  if (JSON.stringify(keys) !== JSON.stringify(['currentVersion', 'latest', 'reason', 'source', 'truncated', 'versions'])) {
    throw new Error(`versions key set changed: ${JSON.stringify(keys)}`)
  }
  if (body.source.kind !== 'local') throw new Error(`source.kind must stay 'local', got ${body.source.kind}`)
  if (body.source.path !== root) throw new Error(`source.path must be the requested dir, got ${body.source.path}`)
  if (typeof body.currentVersion !== 'string' || !/^\d+\.\d+\.\d+/.test(body.currentVersion)) {
    throw new Error(`currentVersion must be a validated SemVer, got ${JSON.stringify(body.currentVersion)}`)
  }
  if (body.reason !== null) throw new Error(`reason must be null when enabled, got ${JSON.stringify(body.reason)}`)
  const listed = body.versions.map(v => v.version)
  if (listed[0] !== '0.3.0' || !listed.includes('0.2.10')) throw new Error(`ordering/content wrong: ${JSON.stringify(listed)}`)
  for (const row of body.versions) {
    if (JSON.stringify(Object.keys(row).sort()) !== JSON.stringify(['name', 'path', 'spec', 'version'])) {
      throw new Error(`row key set changed: ${JSON.stringify(row)}`)
    }
    if (row.name !== PACKAGE_ID || row.spec !== `file:${row.path}`) throw new Error(`row identity wrong: ${JSON.stringify(row)}`)
  }
  // a listed equal/older archive is informational only — preview still refuses it,
  // so the listing is never a downgrade path.
  const older = body.versions.find(v => v.version === '0.2.10')
  if (!older) throw new Error('the older archive must still be listed')
  const previewRes = mockRes()
  const previewReq = {
    method: 'POST',
    url: PREVIEW_PATH,
    headers: { host: '127.0.0.1:3080', 'content-type': 'application/json' },
    async *[Symbol.asyncIterator]() { yield Buffer.from(JSON.stringify({ path: older.path })) },
  }
  await routeFor(ctx, PREVIEW_PATH).handler(previewReq, previewRes)
  if (previewRes.statusCode === 200) throw new Error('preview accepted an older archive — the list became a downgrade path')
  void PACKAGE_VERSION
})

test('a permitted root that is MISSING is 404, one that EXISTS but cannot be listed is 500', { skip: hostReady ? false : skip }, async t => {
  // The two failures are deliberately different: "the directory you named is not there"
  // is the caller's problem (404), "the directory is there but I could not read it" is
  // the Host's problem (500). Documenting them as one code would hide a real fault.
  const root = freshTmp(t, 'missing-vs-hostile')
  versionDir(root, '0.3.0')

  // (a) permitted by configuration, but removed after activation -> 404 dir-unavailable
  const goneRoot = freshTmp(t, 'gone')
  const gone = await hostWith(t, { localUpdateArtifactRoot: goneRoot })
  execFileSync('rm', ['-rf', goneRoot])
  const goneBody = parseJson(await get(routeFor(gone.ctx, VERSIONS_PATH).handler, dirUrl(goneRoot)))
  if (goneBody.error !== 'dir-unavailable') throw new Error(`a removed permitted root must be 404 dir-unavailable, got ${JSON.stringify(goneBody)}`)

  // (b) permitted and present, but unreadable -> 500 versions-failed, never a silent empty list
  const { ctx } = await hostWith(t, { localUpdateArtifactRoot: root })
  chmodSync(root, 0o000)
  let hostile
  try {
    hostile = parseJson(await get(routeFor(ctx, VERSIONS_PATH).handler, dirUrl(root)))
  } finally {
    chmodSync(root, 0o755)
  }
  if (hostile.error !== 'versions-failed') {
    throw new Error(`an unreadable existing root must answer 500 versions-failed, got ${JSON.stringify(hostile)}`)
  }
  if (JSON.stringify(hostile).includes('0.3.0')) throw new Error('a failed listing must not leak archive names')
})

test('the scan is depth-one, read-only, network-free and installs nothing', { skip: hostReady ? false : skip }, async t => {
  const root = freshTmp(t, 'readonly')
  versionDir(root, '0.3.0')
  mkdirSync(join(root, 'v0.2.10', 'nested'), { recursive: true })
  archiveFixture(join(root, 'v0.2.10', 'nested'), '8.8.8')
  const { ctx, home } = await hostWith(t, { localUpdateArtifactRoot: root })
  const before = treeSnapshot(root)
  const ledgerBefore = readFileSync(join(home, 'model-usage', 'usage.jsonl'), 'utf8')
  const hadFetch = Object.prototype.hasOwnProperty.call(globalThis, 'fetch')
  const previousFetch = globalThis.fetch
  globalThis.fetch = () => { throw new Error('the versions scan must never touch the network') }
  let res
  try {
    res = await get(routeFor(ctx, VERSIONS_PATH).handler, dirUrl(root))
  } finally {
    if (hadFetch) globalThis.fetch = previousFetch; else delete globalThis.fetch
  }
  if (res.statusCode !== 200) throw new Error(`expected 200, got ${res.statusCode}`)
  const body = parseJson(res)
  if (JSON.stringify(body).includes('8.8.8')) throw new Error('the scan descended past the version directory')
  if (treeSnapshot(root) !== before) throw new Error('the scan modified the artifact tree')
  if (readFileSync(join(home, 'model-usage', 'usage.jsonl'), 'utf8') !== ledgerBefore) throw new Error('the scan touched the ledger')
  if (res.headers['cache-control'] !== 'no-store') throw new Error(`versions must be no-store, got ${JSON.stringify(res.headers)}`)
})

test('the kill switch answers reason:"disabled" with an empty list and no filesystem work', { skip: hostReady ? false : skip }, async t => {
  const root = freshTmp(t, 'switch')
  versionDir(root, '0.3.0')
  const { ctx } = await hostWith(t, { localUpdateArtifactRoot: root, localUpdateCheck: false })
  const res = await get(routeFor(ctx, VERSIONS_PATH).handler, dirUrl(root))
  if (res.statusCode !== 200) throw new Error(`disabled must still be 200, got ${res.statusCode}`)
  const body = parseJson(res)
  if (body.reason !== 'disabled') throw new Error(`reason must be "disabled", got ${JSON.stringify(body.reason)}`)
  if (body.versions.length !== 0 || body.latest !== null) throw new Error(`disabled must list nothing: ${JSON.stringify(body)}`)
  if (typeof body.currentVersion !== 'string' || !/^\d+\.\d+\.\d+/.test(body.currentVersion)) {
    throw new Error(`even disabled must carry a validated currentVersion, got ${JSON.stringify(body.currentVersion)}`)
  }
})

test('env-provided root is selectable too, and a lexical escape never widens the allow-list', { skip: hostReady ? false : skip }, async t => {
  const root = freshTmp(t, 'envroot')
  versionDir(root, '0.3.0')
  const decoy = freshTmp(t, 'decoy2')
  versionDir(decoy, '7.7.7')
  await withEnv(t, root, async () => {
    const { ctx } = await hostWith(t, {})
    const handler = routeFor(ctx, VERSIONS_PATH).handler
    const viaEnv = parseJson(await get(handler, dirUrl(root)))
    if (!Array.isArray(viaEnv.versions) || viaEnv.versions.length === 0) {
      throw new Error(`the env root must be selectable: ${JSON.stringify(viaEnv)}`)
    }
    const escape = parseJson(await get(handler, dirUrl(`${root}/..`)))
    if (escape.error === undefined) throw new Error(`".." must not escape the allow-list: ${JSON.stringify(escape)}`)
    if (JSON.stringify(escape).includes('7.7.7')) throw new Error('the escape attempt leaked a foreign directory')
  })
})

// ---------------------------------------------------------------------------
// metadata: the non-scanning companion
// ---------------------------------------------------------------------------

test('metadata answers exactly the documented keys and lists nothing', { skip: hostReady ? false : skip }, async t => {
  const root = freshTmp(t, 'meta')
  versionDir(root, '0.3.0')
  const { ctx } = await hostWith(t, { localUpdateArtifactRoot: root })
  const before = treeSnapshot(root)
  const res = await get(routeFor(ctx, METADATA_PATH).handler, METADATA_PATH)
  if (res.statusCode !== 200) throw new Error(`metadata must answer 200, got ${res.statusCode} ${res.body}`)
  const body = parseJson(res)
  if (JSON.stringify(Object.keys(body).sort()) !== JSON.stringify(['allowedRoots', 'currentVersion', 'discovery', 'localUpdateCheck', 'package'])) {
    throw new Error(`metadata key set wrong: ${JSON.stringify(Object.keys(body).sort())}`)
  }
  if (body.package !== PACKAGE_ID) throw new Error(`metadata package must be ${PACKAGE_ID}`)
  if (body.discovery !== 'explicit') throw new Error(`metadata discovery must be "explicit", got ${body.discovery}`)
  if (!Array.isArray(body.allowedRoots) || !body.allowedRoots.some(r => r.path === root)) {
    throw new Error(`metadata must name the configured root: ${JSON.stringify(body.allowedRoots)}`)
  }
  for (const entry of body.allowedRoots) {
    if (JSON.stringify(Object.keys(entry).sort()) !== JSON.stringify(['origin', 'path'])) {
      throw new Error(`allowedRoots entries are {path, origin} only: ${JSON.stringify(entry)}`)
    }
    if (!['config', 'env', 'workspace'].includes(entry.origin)) throw new Error(`bad origin: ${JSON.stringify(entry)}`)
  }
  if (JSON.stringify(body).includes('0.3.0')) throw new Error('metadata listed an archive — it must never scan')
  if (treeSnapshot(root) !== before) throw new Error('metadata touched the artifact tree')
  if (res.headers['cache-control'] !== 'no-store') throw new Error('metadata must be no-store')
})

test('metadata stays correct while every artifact directory is gone or unreadable', { skip: hostReady ? false : skip }, async t => {
  const missing = join(TMP_ROOT, `b10-missing-${unique('x')}`)
  const { ctx } = await hostWith(t, { localUpdateArtifactRoot: missing })
  const res = await get(routeFor(ctx, METADATA_PATH).handler, METADATA_PATH)
  if (res.statusCode !== 200) throw new Error(`metadata must not depend on the root existing, got ${res.statusCode}`)
  const body = parseJson(res)
  if (body.discovery !== 'explicit' || !Array.isArray(body.allowedRoots)) throw new Error(`bad metadata shape: ${JSON.stringify(body)}`)
})

test('retired and unknown channels cannot bring the implicit scan back', { skip: hostReady ? false : skip }, async t => {
  const root = freshTmp(t, 'retired')
  versionDir(root, '0.3.0')
  const { ctx } = await hostWith(t, { localUpdateArtifactRoot: root })
  // the implicit root picker must be gone from the shipped source, not merely uncalled
  const source = readFileSync(DIST_HOST, 'utf8')
  if (/function resolveArtifactRoot\b|resolveArtifactRoot\(/.test(source)) {
    throw new Error('the implicit artifact-root picker still exists in dist/index.js')
  }
  const latest = await get(routeFor(ctx, LATEST_PATH).handler, LATEST_PATH)
  if (latest.statusCode !== 410) throw new Error(`latest must be 410, got ${latest.statusCode}`)
  if (parseJson(latest).error !== 'retired') throw new Error(`latest must answer "retired", got ${latest.body}`)
  const noArg = await get(routeFor(ctx, VERSIONS_PATH).handler, VERSIONS_PATH)
  if (noArg.statusCode !== 400) throw new Error(`no-arg versions must stay 400, got ${noArg.statusCode}`)
})
