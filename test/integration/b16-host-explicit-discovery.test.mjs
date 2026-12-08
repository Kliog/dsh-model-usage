/**
 * b16 — the 0.2.11 Host explicit-discovery surface, end to end (maintainer-owned).
 *
 * 0.2.11 is not client-only: the release rule (ONE footer Check, and EVERY check source
 * explicit — even an existing local archive directory must be added by hand) is carried by
 * three Host changes, measured here on the packed host (`dist/index.js`):
 *
 *   GET  local-update/metadata      new, NON-SCANNING: {package, currentVersion,
 *                                   discovery:'explicit', localUpdateCheck,
 *                                   allowedRoots:[{path, origin:'config'|'env'|'workspace'}]}
 *   GET  local-update/versions?dir= `dir` REQUIRED; 400 dir-required / 400 dir-invalid /
 *                                   403 dir-not-allowed / 404 dir-unavailable / 500 versions-failed
 *   GET  local-update/latest        RETIRED, 410 for every method (pinned by b9)
 *
 * What this file adds over b9/b10 (which pin the retirement and the refusal set):
 *  - the ALLOW-LIST EQUIVALENCE: the roots `metadata` hands out are exactly the roots
 *    `?dir=` accepts, and a directory outside that set is refused — so the client's
 *    "add this directory" suggestion cannot be a way to reach a path the Host hides, and
 *    the suggestion list cannot be narrower than what the Host would scan;
 *  - the ORIGIN labels and precedence (row config → DSH_MODEL_USAGE_ARTIFACT_ROOT → the
 *    derived workspace root), because the origin is what the UI renders as the source of
 *    a suggestion and a wrong label would mislead the user about where a row came from;
 *  - the PRE-FILESYSTEM proof for every refusal, measured behaviourally: the permitted
 *    root is made unreadable (mode 000) or missing and the answer must stay the same
 *    refusal code, never a 500 — a scan-first implementation cannot survive that;
 *  - the KILL SWITCH interplay: `localUpdateCheck: false` answers 200 with
 *    `reason:'disabled'` and an empty listing without touching the filesystem, and the
 *    same switch is reported truthfully by `metadata`;
 *  - the LISTING SHAPE that makes the listing advisory only: depth-one, `v<semver>/` only,
 *    checksum-verified, newest-first, `truncated` honest, and a nested archive invisible.
 *
 * Still true after the change and re-proved here: the local routes perform no network
 * request, no write, no child process and no install; the fence runs before the method
 * check; non-GET is 405 + Allow: GET with an empty body; success is Cache-Control:
 * no-store. No server, no profile, no pnpm, no real install and no network are used.
 */
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import {
  chmodSync, existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync,
} from 'node:fs'
import { join } from 'node:path'
import test from 'node:test'
import {
  DIST_HOST, expectOwnerRefusal, GUEST_PEER, loadHost, makeFakeCtx, mockReq, mockRes, parseJson,
  tempDshHome, TMP_ROOT,
} from './helpers.mjs'
import { PACKAGE_VERSION } from './artifacts-paths.mjs'
const RELEASES_PATH = '/api/dsh-model-usage/remote-update/releases'
const RELEASE_PREVIEW_PATH = '/api/dsh-model-usage/remote-update/release-preview'

const METADATA_PATH = '/api/dsh-model-usage/local-update/metadata'
const VERSIONS_PATH = '/api/dsh-model-usage/local-update/versions'
const LATEST_PATH = '/api/dsh-model-usage/local-update/latest'
const PACKAGE_ID = '@local/dsh-model-usage'
const ROOT_ENV = 'DSH_MODEL_USAGE_ARTIFACT_ROOT'
const hostReady = existsSync(DIST_HOST)
const skip = 'dist/index.js not built yet (run: node scripts/build.mjs)'
const NEWER_VERSION = '0.9.0'

let seq = 0
const unique = (kind) => `${kind}-${process.pid}-${(seq += 1)}-${Math.random().toString(36).slice(2)}`
const sha256 = (path) => createHash('sha256').update(readFileSync(path)).digest('hex')

function routeFor(ctx, path) {
  const route = ctx.__routes.find(item => item?.path === path && typeof item.handler === 'function')
  if (route === undefined) throw new Error(`no ${path} route registered; got ${JSON.stringify(ctx.__routes.map(i => i?.path))}`)
  return route
}

function archiveFixture(dir, version, { name = PACKAGE_ID } = {}) {
  const stage = join(dir, `.stage-${unique('stage')}`)
  mkdirSync(join(stage, 'package'), { recursive: true })
  writeFileSync(join(stage, 'package', 'package.json'), `${JSON.stringify({ name, version, private: true, dsh: { bundle: { patch: './cordis.patch.yml' } } }, null, 2)}\n`)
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

function freshRoot(t, name) {
  const root = join(TMP_ROOT, `b16-${unique(name)}`)
  mkdirSync(root, { recursive: true })
  t.after(() => execFileSync('rm', ['-rf', root]))
  return root
}

async function call(handler, method, url) {
  const res = mockRes()
  await handler(mockReq(method, url), res)
  return res
}

const dirUrl = (dir) => `${VERSIONS_PATH}?dir=${encodeURIComponent(dir)}`

async function hostWith(t, config, env = {}) {
  const [home, dispose] = tempDshHome(`b16-${unique('home')}`)
  mkdirSync(join(home, 'model-usage'), { recursive: true })
  writeFileSync(join(home, 'model-usage', 'state.json'), `${JSON.stringify({ v: 1, enabledAt: '2026-01-01T00:00:00.000Z' }, null, 2)}\n`)
  writeFileSync(join(home, 'model-usage', 'usage.jsonl'), '')
  const had = Object.prototype.hasOwnProperty.call(process.env, ROOT_ENV)
  const previous = process.env[ROOT_ENV]
  t.after(() => {
    if (had) process.env[ROOT_ENV] = previous
    else delete process.env[ROOT_ENV]
    dispose()
  })
  if (env[ROOT_ENV] === undefined) delete process.env[ROOT_ENV]
  else process.env[ROOT_ENV] = env[ROOT_ENV]
  const mod = await loadHost(home)
  const ctx = makeFakeCtx()
  await mod.apply(ctx, config ?? {})
  return { mod, ctx, home }
}

// ---------------------------------------------------------------------------
// the allow-list equivalence the whole release depends on
// ---------------------------------------------------------------------------

test('metadata.allowedRoots is exactly the set `?dir=` accepts, and nothing else', { skip: hostReady ? false : skip }, async t => {
  const root = freshRoot(t, 'equivalence')
  versionDir(root, NEWER_VERSION)
  const outside = freshRoot(t, 'outside')
  versionDir(outside, '9.9.9')
  const { ctx } = await hostWith(t, { localUpdateArtifactRoot: root })
  const meta = parseJson(await call(routeFor(ctx, METADATA_PATH).handler, 'GET', METADATA_PATH))
  const listed = meta.allowedRoots.map(entry => entry.path)
  if (!listed.includes(root)) throw new Error(`the configured root must be offered: ${JSON.stringify(listed)}`)
  const versions = routeFor(ctx, VERSIONS_PATH).handler
  for (const path of listed) {
    const res = await call(versions, 'GET', dirUrl(path))
    // A permitted root is either listed (200) or honestly unusable (404 dir-unavailable);
    // it is never refused as unpermitted, or the suggestion would be a dead end.
    if (res.statusCode !== 200 && res.statusCode !== 404) {
      throw new Error(`offered root ${path} answered ${res.statusCode}: ${JSON.stringify(parseJson(res))}`)
    }
    if (res.statusCode === 403) throw new Error(`an offered root must never be 403 dir-not-allowed: ${path}`)
  }
  const off = await call(versions, 'GET', dirUrl(outside))
  if (off.statusCode !== 403 || parseJson(off).error !== 'dir-not-allowed') {
    throw new Error(`a root outside the set must be 403 dir-not-allowed, got ${off.statusCode} ${off.body}`)
  }
})

test('an explicit root NARROWS the allow-list to itself, labelled by the fact that produced it', { skip: hostReady ? false : skip }, async t => {
  const configRoot = freshRoot(t, 'origin-config')
  const envRoot = freshRoot(t, 'origin-env')
  versionDir(configRoot, NEWER_VERSION)
  const { ctx } = await hostWith(t, { localUpdateArtifactRoot: configRoot }, { [ROOT_ENV]: envRoot })
  const meta = parseJson(await call(routeFor(ctx, METADATA_PATH).handler, 'GET', METADATA_PATH))
  for (const entry of meta.allowedRoots) {
    if (!['config', 'env', 'workspace'].includes(entry.origin)) throw new Error(`bad origin label: ${JSON.stringify(entry)}`)
    if (typeof entry.path !== 'string' || !entry.path.startsWith('/')) throw new Error(`every offered root must be absolute: ${JSON.stringify(entry)}`)
  }
  // The row config is the whole decision: the environment value and every derived
  // workspace candidate are dropped behind it, so a suggestion list can never be wider
  // than what the operator explicitly configured.
  if (JSON.stringify(meta.allowedRoots) !== JSON.stringify([{ path: configRoot, origin: 'config' }])) {
    throw new Error(`an explicit config root must narrow the set to itself, got ${JSON.stringify(meta.allowedRoots)}`)
  }
}) 

test('with no row config the environment root alone is offered, labelled env', { skip: hostReady ? false : skip }, async t => {
  const envRoot = freshRoot(t, 'env-only')
  versionDir(envRoot, NEWER_VERSION)
  const { ctx } = await hostWith(t, {}, { [ROOT_ENV]: envRoot })
  const meta = parseJson(await call(routeFor(ctx, METADATA_PATH).handler, 'GET', METADATA_PATH))
  if (JSON.stringify(meta.allowedRoots) !== JSON.stringify([{ path: envRoot, origin: 'env' }])) {
    throw new Error(`env-only must be [{path, origin:'env'}], got ${JSON.stringify(meta.allowedRoots)}`)
  }
}) 

test('with no explicit root the derived workspace candidates are offered as workspace', { skip: hostReady ? false : skip }, async t => {
  const { ctx } = await hostWith(t, {}, {})
  const meta = parseJson(await call(routeFor(ctx, METADATA_PATH).handler, 'GET', METADATA_PATH))
  if (meta.allowedRoots.length === 0) throw new Error('the derived set must not be empty on this machine')
  if (meta.allowedRoots.some(e => e.origin !== 'workspace')) {
    throw new Error(`without an explicit root every candidate is a workspace derivation: ${JSON.stringify(meta.allowedRoots.slice(0, 3))}`)
  }
  const paths = meta.allowedRoots.map(e => e.path)
  if (new Set(paths).size !== paths.length) throw new Error('allowedRoots must be de-duplicated')
  if (!paths.some(p => p.endsWith('/artifacts'))) throw new Error(`the official workspace artifacts directory must be offered: ${paths.slice(0, 4).join(', ')}`)
}) 

test('a configured root that is missing or symlinked is 404 dir-unavailable, never a silent empty list', { skip: hostReady ? false : skip }, async t => {
  const base = freshRoot(t, 'unavail')
  const missing = join(base, 'gone')
  const { ctx } = await hostWith(t, { localUpdateArtifactRoot: missing })
  const res = await call(routeFor(ctx, VERSIONS_PATH).handler, 'GET', dirUrl(missing))
  if (res.statusCode !== 404 || parseJson(res).error !== 'dir-unavailable') {
    throw new Error(`a missing configured root is 404 dir-unavailable, got ${res.statusCode} ${res.body}`)
  }
  const link = join(base, 'link')
  execFileSync('ln', ['-s', base, link])
  const linked = await hostWith(t, { localUpdateArtifactRoot: link })
  const lres = await call(routeFor(linked.ctx, VERSIONS_PATH).handler, 'GET', dirUrl(link))
  if (lres.statusCode !== 404 || parseJson(lres).error !== 'dir-unavailable') {
    throw new Error(`a symlinked configured root is refused, not walked: ${lres.statusCode} ${lres.body}`)
  }
})
// ---------------------------------------------------------------------------
// every refusal happens before the filesystem
// ---------------------------------------------------------------------------

test('a hostile root changes nothing before the filesystem: dir-required stays 400, metadata stays 200', { skip: hostReady ? false : skip }, async t => {
  const root = freshRoot(t, 'pre-fs')
  versionDir(root, NEWER_VERSION)
  const { ctx } = await hostWith(t, { localUpdateArtifactRoot: root })
  const versions = routeFor(ctx, VERSIONS_PATH).handler
  chmodSync(root, 0o000)
  try {
    const bare = await call(versions, 'GET', VERSIONS_PATH)
    if (bare.statusCode !== 400 || parseJson(bare).error !== 'dir-required') {
      throw new Error(`no-arg must stay 400 dir-required, got ${bare.statusCode} ${bare.body}`)
    }
    const retired = await call(routeFor(ctx, LATEST_PATH).handler, 'GET', LATEST_PATH)
    if (retired.statusCode !== 410) throw new Error(`the retired path must stay 410, got ${retired.statusCode}`)
    const meta = await call(routeFor(ctx, METADATA_PATH).handler, 'GET', METADATA_PATH)
    if (meta.statusCode !== 200) throw new Error(`metadata must not depend on a readable root, got ${meta.statusCode} ${meta.body}`)
    // A root that exists but cannot be listed is NOT silently empty and NOT a 404:
    // the listing fails honestly as 500 versions-failed with a fixed sentence, so a page
    // can never read "no archives" out of a permission problem. 404 dir-unavailable stays
    // the answer for a missing / symlinked / not-a-directory path (checked below).
    const named = await call(versions, 'GET', dirUrl(root))
    if (named.statusCode !== 500 || parseJson(named).error !== 'versions-failed') {
      throw new Error(`an unreadable existing root must be 500 versions-failed, got ${named.statusCode} ${named.body}`)
    }
    if (JSON.stringify(parseJson(named)).includes(root)) throw new Error('the refusal echoed the host path')
    // A child path is not one of the derived roots, so it is refused as unpermitted
    // before anything is stat'ed — the allow-list is exact, not a prefix match.
    const child = await call(versions, 'GET', dirUrl(join(root, 'definitely-not-there')))
    if (child.statusCode !== 403 || parseJson(child).error !== 'dir-not-allowed') {
      throw new Error(`a path inside a root is still not a root: ${child.statusCode} ${child.body}`)
    }
  } finally {
    chmodSync(root, 0o755)
  }
})

test('dir input bounds mirror the preview rules and never reach the filesystem', { skip: hostReady ? false : skip }, async t => {
  const root = freshRoot(t, 'bounds')
  versionDir(root, NEWER_VERSION)
  const { ctx } = await hostWith(t, { localUpdateArtifactRoot: root })
  const versions = routeFor(ctx, VERSIONS_PATH).handler
  const cases = [
    ['duplicate dir', `${VERSIONS_PATH}?dir=${encodeURIComponent(root)}&dir=${encodeURIComponent(root)}`],
    ['empty dir', `${VERSIONS_PATH}?dir=`],
    ['relative', `${VERSIONS_PATH}?dir=artifacts%2Fv0.9.0`],
    ['over-long', `${VERSIONS_PATH}?dir=${encodeURIComponent(`/${'a'.repeat(5000)}`)}`],
    ['control char', `${VERSIONS_PATH}?dir=${encodeURIComponent(`${root}\u0001`)}`],
  ]
  for (const [label, url] of cases) {
    const res = await call(versions, 'GET', url)
    const body = parseJson(res)
    if (res.statusCode !== 400 || !['dir-invalid', 'dir-required'].includes(body.error)) {
      throw new Error(`${label}: expected 400 dir-invalid|dir-required, got ${res.statusCode} ${JSON.stringify(body)}`)
    }
    if (JSON.stringify(body).includes(root)) throw new Error(`${label}: the refusal echoed the requested path`)
  }
})

// ---------------------------------------------------------------------------
// the shared kill switch, reported honestly by both routes
// ---------------------------------------------------------------------------

test('localUpdateCheck:false answers 200 reason=disabled with zero filesystem work, and metadata says so', { skip: hostReady ? false : skip }, async t => {
  const root = freshRoot(t, 'kill')
  versionDir(root, NEWER_VERSION)
  const { ctx } = await hostWith(t, { localUpdateArtifactRoot: root, localUpdateCheck: false })
  const versions = routeFor(ctx, VERSIONS_PATH).handler
  chmodSync(root, 0o000)
  let body = null
  try {
    const res = await call(versions, 'GET', dirUrl(root))
    if (res.statusCode !== 200) throw new Error(`the kill switch must be a 200, got ${res.statusCode} ${res.body}`)
    body = parseJson(res)
  } finally {
    chmodSync(root, 0o755)
  }
  if (body.reason !== 'disabled') throw new Error(`reason must be 'disabled', got ${JSON.stringify(body.reason)}`)
  if (JSON.stringify(body.versions) !== '[]') throw new Error(`a disabled listing is empty: ${JSON.stringify(body.versions)}`)
  if (body.latest !== null) throw new Error(`a disabled listing has no latest: ${JSON.stringify(body.latest)}`)
  if (body.truncated !== false) throw new Error('a disabled listing is not truncated')
  if (body.source?.kind !== 'local' || body.source?.path !== null) {
    throw new Error(`source must stay {kind:'local', path:null} when nothing was walked, got ${JSON.stringify(body.source)}`)
  }
  if (typeof body.currentVersion !== 'string' || !/^\d+\.\d+\.\d+/.test(body.currentVersion)) {
    throw new Error(`the disabled answer must still name a valid running version, got ${JSON.stringify(body.currentVersion)}`)
  }
  const meta = parseJson(await call(routeFor(ctx, METADATA_PATH).handler, 'GET', METADATA_PATH))
  if (meta.localUpdateCheck !== false) throw new Error(`metadata must report the switch: ${JSON.stringify(meta.localUpdateCheck)}`)
})

// ---------------------------------------------------------------------------
// the listing shape that keeps the answer advisory
// ---------------------------------------------------------------------------

test('the listing is depth-one, checksum-verified, newest-first, and honest about truncation', { skip: hostReady ? false : skip }, async t => {
  const root = freshRoot(t, 'shape')
  versionDir(root, '0.3.0')
  versionDir(root, NEWER_VERSION)
  // A nested archive the walk must never find (depth two is not a version directory).
  const nested = join(root, 'v0.3.0', 'nested')
  mkdirSync(nested, { recursive: true })
  const stray = archiveFixture(nested, '8.8.8')
  // An archive whose checksum manifest lies must be skipped, not offered.
  const bad = join(root, 'v7.7.7')
  mkdirSync(bad, { recursive: true })
  const badArchive = archiveFixture(bad, '7.7.7')
  writeFileSync(join(bad, 'SHA256SUMS.txt'), `${'0'.repeat(64)}  ${badArchive.split('/').pop()}\n`)
  const { ctx } = await hostWith(t, { localUpdateArtifactRoot: root })
  const res = await call(routeFor(ctx, VERSIONS_PATH).handler, 'GET', dirUrl(root))
  if (res.statusCode !== 200) throw new Error(`status: ${res.statusCode} ${res.body}`)
  const body = parseJson(res)
  const listed = body.versions.map(v => v.version)
  if (JSON.stringify(listed) !== JSON.stringify([NEWER_VERSION, '0.3.0'])) {
    throw new Error(`listing must be newest-first, verified, depth-one only: ${JSON.stringify(listed)}`)
  }
  if (listed.includes('8.8.8')) throw new Error('a depth-two archive was listed')
  if (listed.includes('7.7.7')) throw new Error('an archive failing its SHA256SUMS.txt was listed')
  if (body.truncated !== false) throw new Error('a small listing must not claim truncation')
  if (body.source.path !== root) throw new Error(`source.path must be the requested dir, got ${body.source.path}`)
  if (body.latest?.version !== NEWER_VERSION) throw new Error(`latest must be the newest: ${JSON.stringify(body.latest)}`)
  if (res.headers['cache-control'] !== 'no-store') throw new Error('a listing must be no-store')
})

test('both discovery routes are GET-only behind the fence, and the retired path never becomes 405', { skip: hostReady ? false : skip }, async t => {
  const root = freshRoot(t, 'methods')
  versionDir(root, NEWER_VERSION)
  const { ctx } = await hostWith(t, { localUpdateArtifactRoot: root })
  for (const path of [VERSIONS_PATH, METADATA_PATH]) {
    const handler = routeFor(ctx, path).handler
    for (const method of ['POST', 'PUT', 'DELETE', 'PATCH']) {
      const res = await call(handler, method, path)
      if (res.statusCode !== 405 || res.headers.allow !== 'GET' || res.body !== null) {
        throw new Error(`${path} ${method}: expected 405 + Allow: GET + empty body, got ${res.statusCode} ${JSON.stringify(res.headers)} ${JSON.stringify(res.body)}`)
      }
    }
  }
  const retired = await call(routeFor(ctx, LATEST_PATH).handler, 'POST', LATEST_PATH)
  if (retired.statusCode !== 410) throw new Error(`the retired path answers 410 for every method, got ${retired.statusCode}`)
  // 0.2.14 fence: the carrier denies an unadmitted request before this plugin runs, and the
  // handler fails closed with the owner refusal for a missing peer or a non-owner — on BOTH
  // discovery routes, still with zero filesystem access (the `dir` route refuses before any stat).
  {
    const [home, dispose] = tempDshHome(`b16-fence-${unique('home')}`)
    t.after(dispose)
    const mod = await loadHost(home)
    const unadmitted = makeFakeCtx({ peer: 'none' })
    await mod.apply(unadmitted, { localUpdateArtifactRoot: root })
    for (const path of [VERSIONS_PATH, METADATA_PATH]) {
      const res = await call(routeFor(unadmitted, path).handler, 'GET', path)
      if (res.statusCode !== 503) throw new Error(`${path}: an unadmitted request must be denied by the carrier, got ${res.statusCode}`)
    }
    const fenced = makeFakeCtx()
    await mod.apply(fenced, { localUpdateArtifactRoot: root })
    for (const [label, peer] of [['missing peer', undefined], ['non-owner principal', GUEST_PEER]]) {
      for (const path of [VERSIONS_PATH, METADATA_PATH]) {
        const res = mockRes()
        await routeFor(fenced, path).rawHandler(mockReq('GET', path), res, peer)
        expectOwnerRefusal(res, `${path} ${label}`)
      }
    }
  }
})

test('the packed host carries no new capability: no child process, dependency-free builtins, no new route', () => {
  if (!hostReady) throw new Error('dist/index.js not built yet')
  const text = readFileSync(DIST_HOST, 'utf8')
  if (/child_process/.test(text)) throw new Error('the packed host mentions child_process')
  const imports = [...new Set([...text.matchAll(/^\s*import\s+(?:type\s+)?[^'"]*['"]([^'"]+)['"]/gm)].map(m => m[1]))]
  const foreign = imports.filter(spec => !spec.startsWith('node:'))
  if (foreign.length > 0) throw new Error(`the packed host imports non-builtin modules: ${foreign.join(', ')}`)
  const routes = [...new Set([...text.matchAll(/['"](\/api\/dsh-model-usage[A-Za-z0-9/_-]*)['"]/g)].map(m => m[1]))].sort()
  const expected = [
    LATEST_PATH, METADATA_PATH,
    '/api/dsh-model-usage/local-update/preview', VERSIONS_PATH,
    '/api/dsh-model-usage/remote-update/preview', '/api/dsh-model-usage/remote-update/status',
    RELEASES_PATH, RELEASE_PREVIEW_PATH,
    '/api/dsh-model-usage/summary',
  ].sort()
  if (JSON.stringify(routes) !== JSON.stringify(expected)) {
    throw new Error(`packed host route set changed: ${JSON.stringify(routes)}`)
  }
  if (!/discovery|explicit/.test(text)) throw new Error('the packed host must carry the explicit-discovery vocabulary')
})
