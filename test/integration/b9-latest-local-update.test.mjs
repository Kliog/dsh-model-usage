/**
 * b9 — the RETIREMENT of GET /api/dsh-model-usage/local-update/latest (maintainer-owned).
 *
 * 0.2.6 added that route as a read-only "what is the newest local archive?" helper and
 * 0.2.7–0.2.10 kept it. 0.2.11 removes it from the product, because it was the one
 * update channel whose source was never chosen by the user: it scanned the Host's own
 * artifact root with no argument at all. The release rule is that ONE
 * footer Check is the only update action and that EVERY check source is explicit, so an
 * implicit scan cannot survive — not in the client (the route string, the button, the
 * locale keys and the CSS family are gone) and not in the Host either.
 *
 * The contract under test, measured on the packed host:
 *
 *   GET|POST|PUT|PATCH|DELETE|HEAD|OPTIONS /api/dsh-model-usage/local-update/latest
 *     -> 410 { "error": "retired",
 *              "message": "the implicit newest-artifact check is retired; list one explicit artifact directory instead" }
 *     -> 401 / 403 EMPTY body from the same connection fence, BEFORE the 410
 *     -> no 405: the path is retired for every method, so there is no "allowed method" to advertise
 *
 * What this file proves, and why each proof matters:
 *  - the path stays REGISTERED, so a 0.2.6…0.2.10 page gets a deliberate 410 with a
 *    sentence instead of an anonymous 404 from the router;
 *  - the 410 costs ZERO filesystem access: the same root that a valid explicit
 *    `versions?dir=` listing answers is unreadable (mode 000) and the answer is still a
 *    410, never a 500 — an implementation that walked the root before answering would be
 *    caught here;
 *  - nothing else moves: the ledger bytes and the artifact-tree snapshot are identical
 *    before and after, and no install RPC is reachable through this path;
 *  - retirement moves the capability, it does not lose it: the newest strictly-newer
 *    verified archive is now the `latest` field of the explicit `versions?dir=` answer,
 *    with a `spec` byte-identical to what the retained preview route produces;
 *  - no implicit entry point is left in the Host module: the old default-root resolver is
 *    gone and only the explicit resolver (which refuses a missing `dir`) is exported;
 *  - the shipped docs name the 410 and the new metadata route beside the historical
 *    0.2.6–0.2.10 text, so an operator reading the docs is not sent to a dead channel.
 *
 * No server, no profile, no pnpm, no real install and no network: everything runs
 * in-process against the fake webServer/connection from helpers.mjs, with temp roots
 * under `.cache/assembly/tmp`.
 */
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import {
  chmodSync, existsSync, lstatSync, mkdirSync, readdirSync, readFileSync, writeFileSync,
} from 'node:fs'
import { join } from 'node:path'
import test from 'node:test'
import {
  DIST_CLIENT, DIST_HOST, expectOwnerRefusal, GUEST_PEER, TMP_ROOT, loadHost, makeFakeCtx,
  mockReq, mockRes, parseJson, tempDshHome,
} from './helpers.mjs'
import { PACKAGE_VERSION } from './artifacts-paths.mjs'

const LATEST_PATH = '/api/dsh-model-usage/local-update/latest'
const VERSIONS_PATH = '/api/dsh-model-usage/local-update/versions'
const METADATA_PATH = '/api/dsh-model-usage/local-update/metadata'
const PREVIEW_PATH = '/api/dsh-model-usage/local-update/preview'
const SUMMARY_PATH = '/api/dsh-model-usage/summary'
const REMOTE_PREVIEW = '/api/dsh-model-usage/remote-update/preview'
const REMOTE_STATUS = '/api/dsh-model-usage/remote-update/status'
const PACKAGE_ID = '@local/dsh-model-usage'
const ROOT_ENV = 'DSH_MODEL_USAGE_ARTIFACT_ROOT'
const hostReady = existsSync(DIST_HOST)
const clientReady = existsSync(DIST_CLIENT)
const skip = 'dist/index.js not built yet (run: node scripts/build.mjs)'

/** A newer archive than the running 0.2.11, used as the "would have been found" fixture. */
const NEWER_VERSION = '0.9.0'

let seq = 0
const unique = (kind) => `${kind}-${process.pid}-${(seq += 1)}-${Math.random().toString(36).slice(2)}`
const sha256 = (path) => createHash('sha256').update(readFileSync(path)).digest('hex')

function routeFor(ctx, path) {
  const route = ctx.__routes.find(item => item?.path === path && typeof item.handler === 'function')
  if (route === undefined) throw new Error(`no ${path} route registered; got ${JSON.stringify(ctx.__routes.map(i => i?.path))}`)
  return route
}

/** One same-package tarball (the same shape the b6/b10 fixtures build). */
function archiveFixture(dir, version, { name = PACKAGE_ID, bundle = true, ext = 'tgz' } = {}) {
  const stage = join(dir, `.stage-${unique('stage')}`)
  mkdirSync(join(stage, 'package'), { recursive: true })
  const manifest = {
    name,
    version,
    private: true,
    ...(bundle ? { dsh: { bundle: { patch: './cordis.patch.yml' } } } : {}),
  }
  writeFileSync(join(stage, 'package', 'package.json'), `${JSON.stringify(manifest, null, 2)}\n`)
  writeFileSync(join(stage, 'package', 'cordis.patch.yml'), '- insert:\n    - id: dsh-model-usage\n')
  const archive = join(dir, `local-dsh-model-usage-${version}.${ext}`)
  execFileSync('tar', ['-czf', archive, '-C', stage, 'package'])
  execFileSync('rm', ['-rf', stage])
  return archive
}

/** `v<version>/local-dsh-model-usage-<version>.tgz` plus its SHA256SUMS.txt entry. */
function versionDir(root, version, options = {}) {
  const dir = join(root, `v${version}`)
  mkdirSync(dir, { recursive: true })
  const archive = archiveFixture(dir, version, options)
  writeFileSync(join(dir, 'SHA256SUMS.txt'), `${sha256(archive)}  ${archive.split('/').pop()}\n`)
  return archive
}

function freshRoot(t, name) {
  const root = join(TMP_ROOT, `b9-${unique(name)}`)
  mkdirSync(root, { recursive: true })
  t.after(() => execFileSync('rm', ['-rf', root]))
  return root
}

/** Depth-two structural snapshot: names, kinds and sizes, never contents. */
function treeSnapshot(dir) {
  const walk = (current, depth) => {
    const entries = []
    for (const name of readdirSync(current).sort()) {
      const path = join(current, name)
      const stat = lstatSync(path)
      entries.push(`${name}|${stat.isDirectory() ? 'd' : stat.isSymbolicLink() ? 'l' : 'f'}|${stat.isDirectory() ? '' : stat.size}`)
      if (stat.isDirectory() && depth > 0) entries.push(...walk(path, depth - 1))
    }
    return entries
  }
  return walk(dir, 2).join('\n')
}

function ledgerSnapshot(home) {
  const dir = join(home, 'model-usage')
  const out = {}
  for (const file of readdirSync(dir).sort()) out[file] = readFileSync(join(dir, file), 'utf8')
  return JSON.stringify(out)
}

async function call(handler, method, url = LATEST_PATH) {
  const res = mockRes()
  await handler(mockReq(method, url), res)
  return res
}

/** Fresh isolated DSH_HOME + seeded ledger + activated plugin. */
async function hostWith(t, config, options = {}) {
  const [home, dispose] = tempDshHome(`b9-${unique('home')}`)
  mkdirSync(join(home, 'model-usage'), { recursive: true })
  writeFileSync(join(home, 'model-usage', 'state.json'), `${JSON.stringify({ v: 1, enabledAt: '2026-01-01T00:00:00.000Z' }, null, 2)}\n`)
  writeFileSync(join(home, 'model-usage', 'usage.jsonl'), '')
  t.after(dispose)
  const mod = await loadHost(home)
  const ctx = makeFakeCtx(options)
  await mod.apply(ctx, config ?? {})
  return { mod, ctx, home }
}

const dirUrl = (dir) => `${VERSIONS_PATH}?dir=${encodeURIComponent(dir)}`

// ---------------------------------------------------------------------------
// 1. the shipped documentation tells the truth about the retired channel
// ---------------------------------------------------------------------------

test('b9 docs pin the 410 retirement beside the new metadata route', () => {
  const docs = ['README.md', 'README.zh.md', 'docs/DETAIL.md', 'docs/LOCAL-UPDATE.md']
    .map(name => readFileSync(join(import.meta.dirname, '..', '..', name), 'utf8'))
  for (const [name, text] of docs.map((text, i) => [['README.md', 'README.zh.md', 'docs/DETAIL.md', 'docs/LOCAL-UPDATE.md'][i], text])) {
    if (!/local-update\/latest/.test(text)) throw new Error(`${name} must name the retired local-update/latest channel`)
    if (!/410/.test(text)) throw new Error(`${name} must state the 410 answer`)
    if (!/retired|RETIRED|退役/.test(text)) throw new Error(`${name} must say the channel is retired, not merely unused`)
    if (!/local-update\/metadata/.test(text)) throw new Error(`${name} must document the non-scanning replacement route`)
    if (!/versions\?dir=|versions` route requires|`dir` (?:is|became)/i.test(text)) {
      throw new Error(`${name} must point the newest-archive question at the explicit versions?dir= listing`)
    }
    // The historical {update:null} text may stay, but only as clearly-marked history.
    if (/200 \{ "update": null \}/.test(text) && !/0\.2\.6|历史|historical|Historical/.test(text)) {
      throw new Error(`${name} may only show the old {update:null} answers as marked history`)
    }
  }
})

test('the shipped client names neither the retired route nor its removed controls', { skip: clientReady ? false : 'dist/client.js not built yet' }, () => {
  const bundle = readFileSync(DIST_CLIENT, 'utf8')
  const code = bundle
    .split('\n')
    .map(line => line.trim())
    .filter(line => line !== '' && !line.startsWith('//') && !line.startsWith('/*') && !line.startsWith('*'))
    .join('\n')
  if (code.includes('local-update/latest')) throw new Error('dist/client.js still references the retired latest route')
  for (const marker of ['data-dshmu-latest-action', 'data-dshmu-versions-action', '.dshmu-update-latest', '检查最新本地版本', '重新读取版本列表']) {
    if (code.includes(marker)) throw new Error(`dist/client.js still ships the removed control marker ${marker}`)
  }
})

// ---------------------------------------------------------------------------
// 2. the route is retired ON PURPOSE: registered, labelled, and 410 for everything
// ---------------------------------------------------------------------------

test('the retired path stays registered so the answer is a deliberate 410, not a router 404', { skip: hostReady ? false : skip }, async t => {
  const { ctx } = await hostWith(t, {})
  const paths = ctx.__routes.map(r => r?.path).sort()
  const expected = [SUMMARY_PATH, PREVIEW_PATH, LATEST_PATH, VERSIONS_PATH, METADATA_PATH, REMOTE_PREVIEW, REMOTE_STATUS,
    '/api/dsh-model-usage/remote-update/releases', '/api/dsh-model-usage/remote-update/release-preview'].sort()
  if (JSON.stringify(paths) !== JSON.stringify(expected)) {
    throw new Error(`0.2.13 registers exactly nine routes (7 retained + 2 GitHub Releases): got ${JSON.stringify(paths)}`)
  }
  const latest = routeFor(ctx, LATEST_PATH)
  if (latest.kind !== 'exact') throw new Error(`the retired route must stay exact, got ${latest.kind}`)
  const label = ctx.__effectLabels.find(l => String(l).includes(LATEST_PATH))
  if (!label || !/retired/i.test(String(label))) {
    throw new Error(`the retired route effect must be labelled as retired, got ${JSON.stringify(label)}`)
  }
})

test('every method on the retired path answers 410 {error:retired,message}, never a 405 or a body leak', { skip: hostReady ? false : skip }, async t => {
  const { ctx } = await hostWith(t, {})
  const handler = routeFor(ctx, LATEST_PATH).handler
  for (const method of ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'HEAD', 'OPTIONS']) {
    const res = await call(handler, method)
    if (res.statusCode !== 410) throw new Error(`${method}: expected 410, got ${res.statusCode} ${res.body}`)
    const body = parseJson(res)
    if (body.error !== 'retired') throw new Error(`${method}: expected error 'retired', got ${JSON.stringify(body)}`)
    if (typeof body.message !== 'string' || body.message.length === 0) throw new Error(`${method}: the 410 must explain the replacement`)
    if (Object.keys(body).sort().join(',') !== 'error,message') throw new Error(`${method}: body keys changed: ${JSON.stringify(Object.keys(body))}`)
    if ('update' in body) throw new Error(`${method}: the retired shape must not leak back into the answer`)
    if (res.headers['cache-control'] !== 'no-store') throw new Error(`${method}: a discovery answer must stay no-store`)
  }
  // A query string is not a way back into the old behaviour.
  const withQuery = await call(handler, 'GET', `${LATEST_PATH}?path=%2Ftmp%2Fanything.tgz`)
  if (withQuery.statusCode !== 410) throw new Error(`a query string must not revive the scan: ${withQuery.statusCode}`)
})

test('auth precedes the 410: the carrier denies an unadmitted request, and the handler fails closed', { skip: hostReady ? false : skip }, async t => {
  // 0.2.14: `connection.requestRejection` no longer exists on this runtime, so the plugin cannot
  // answer 401/403 itself and must not try. The carrier denies before the handler; the handler's
  // own obligation is a fail-closed 403 for a missing peer or a non-owner, still before the 410.
  const { ctx } = await hostWith(t, {}, { peer: 'none' })
  const carrier = await call(routeFor(ctx, LATEST_PATH).handler, 'GET')
  if (carrier.statusCode !== 503) throw new Error(`an unadmitted request must not reach the 410: got ${carrier.statusCode}`)

  const admitted = await hostWith(t, {})
  const route = routeFor(admitted.ctx, LATEST_PATH)
  for (const [label, peer] of [['missing peer', undefined], ['non-owner principal', GUEST_PEER]]) {
    const res = mockRes()
    await route.rawHandler(mockReq('GET', LATEST_PATH), res, peer)
    expectOwnerRefusal(res, `retired route ${label}`)
  }
  const retired = await call(route.handler, 'GET')
  if (retired.statusCode !== 410) throw new Error(`the admitted owner must still get the 410, got ${retired.statusCode}`)
})

// ---------------------------------------------------------------------------
// 3. zero filesystem access: the retirement is not a scan that answers differently
// ---------------------------------------------------------------------------

test('the 410 costs zero filesystem access: the same root stays listable but is never touched', { skip: hostReady ? false : skip }, async t => {
  // A root that WOULD yield a newer archive for an explicit listing.
  const root = freshRoot(t, 'zero')
  versionDir(root, NEWER_VERSION)
  const before = treeSnapshot(root)
  const { ctx, home } = await hostWith(t, { localUpdateArtifactRoot: root })
  const ledgerBefore = ledgerSnapshot(home)
  const handler = routeFor(ctx, LATEST_PATH).handler

  // Make the root hostile: a handler that walked it before answering could only
  // produce a 500 (or a 200 with an archive) here. 410 proves nothing was read.
  chmodSync(root, 0o000)
  try {
    const res = await call(handler, 'GET')
    if (res.statusCode !== 410) throw new Error(`an unreadable root must not change the answer: ${res.statusCode}`)
    if (String(res.body).includes(root)) throw new Error('the 410 must not echo the host path')
  } finally {
    chmodSync(root, 0o755)
  }

  // A missing root is the same story, and no marker file appears anywhere.
  const gone = join(root, 'does-not-exist')
  if ((await call(handler, 'GET', `${LATEST_PATH}?dir=${encodeURIComponent(gone)}`)).statusCode !== 410) {
    throw new Error('a named directory must not revive the retired route')
  }
  if (treeSnapshot(root) !== before) throw new Error('the retired route changed the artifact tree')
  if (ledgerSnapshot(home) !== ledgerBefore) throw new Error('the retired route touched the ledger')
})

test('no install RPC and no network are reachable through the retired path', { skip: hostReady ? false : skip }, async t => {
  const root = freshRoot(t, 'network')
  versionDir(root, NEWER_VERSION)
  const { ctx, mod } = await hostWith(t, { localUpdateArtifactRoot: root })
  const https = await import('node:https')
  const dns = await import('node:dns')
  const net = await import('node:net')
  // NOTE: the ESM namespace of node:fs/promises is frozen, so `readdir` cannot be
  // spied here. The zero-filesystem claim is instead proven behaviourally, by the
  // neighbouring test that points the artifact root at a mode-000 / missing directory
  // and still gets a bare 410 (a scan-first implementation could only answer 500).
  // The host dereferences these objects at call time (it imports the node:https default
  // object and node:dns promises), so patching that property does intercept it. The
  // node:fs/promises ESM namespace is frozen and cannot be spied this way, which is why
  // the zero-filesystem claim is proven behaviourally (mode-000 / missing root still 410).
  const hits = []
  const realGet = https.default.get
  const realRequest = https.default.request
  const realLookup = dns.default.promises.lookup
  const realNetConnect = net.default.connect
  https.default.get = (...args) => { hits.push('https.get'); return realGet(...args) }
  https.default.request = (...args) => { hits.push('https.request'); return realRequest(...args) }
  dns.default.promises.lookup = (...args) => { hits.push('dns.promises.lookup'); return realLookup(...args) }
  net.default.connect = (...args) => { hits.push('net.connect'); return realNetConnect(...args) }
  try {
    const res = await call(routeFor(ctx, LATEST_PATH).handler, 'GET')
    if (res.statusCode !== 410) throw new Error(`status: ${res.statusCode}`)
    if (hits.length > 0) throw new Error(`the retired route performed ${hits.length} side effect(s): ${hits.slice(0, 4).join(', ')}`)
  } finally {
    https.default.get = realGet
    https.default.request = realRequest
    dns.default.promises.lookup = realLookup
    net.default.connect = realNetConnect
  }
  // The module exposes no implicit scan entry point any more.
  if (typeof mod.resolveExplicitArtifactRoot !== 'function') throw new Error('the host must export the explicit resolver')
  if (mod.resolveArtifactRoot !== undefined) throw new Error('the 0.2.10 implicit default-root resolver must be gone')
})

// ---------------------------------------------------------------------------
// 4. the capability moved to the explicit route, intact
// ---------------------------------------------------------------------------

test('the newest archive is now the versions `latest` field, with preview-parity spec', { skip: hostReady ? false : skip }, async t => {
  const root = freshRoot(t, 'parity')
  const older = versionDir(root, '0.2.10')
  const newest = versionDir(root, NEWER_VERSION)
  const { mod, ctx } = await hostWith(t, { localUpdateArtifactRoot: root })
  const handler = routeFor(ctx, VERSIONS_PATH).handler
  const res = await call(handler, 'GET', dirUrl(root))
  if (res.statusCode !== 200) throw new Error(`explicit listing must answer 200, got ${res.statusCode} ${res.body}`)
  const body = parseJson(res)
  if (body?.latest?.version !== NEWER_VERSION) throw new Error(`latest must name ${NEWER_VERSION}, got ${JSON.stringify(body?.latest)}`)
  if (body.latest.path !== newest) throw new Error(`latest.path: ${body.latest.path}`)
  if (body.latest.spec !== `file:${newest}`) throw new Error(`latest.spec: ${body.latest.spec}`)
  if (body.latest.name !== PACKAGE_ID) throw new Error(`latest.name: ${body.latest.name}`)
  if (!body.versions.map(v => v.version).includes('0.2.10')) throw new Error('the older archive must still be listed')
  if (body.latest.version === PACKAGE_VERSION || body.versions.every(v => v.version === PACKAGE_VERSION)) {
    throw new Error('the listing must not collapse to the running version')
  }
  // Parity with the retained preview route: same file, same spec string.
  const preview = await mod.previewLocalUpdate(newest, PACKAGE_VERSION)
  if (preview.spec !== body.latest.spec) throw new Error(`spec parity: ${preview.spec} vs ${body.latest.spec}`)
  // And an equal/older archive is still refused by preview, so listing is advisory only.
  let refused = null
  try {
    await mod.previewLocalUpdate(older, PACKAGE_VERSION)
  } catch (error) {
    refused = error?.code ?? error?.message
  }
  if (!refused || !/not-newer|notNewer|not newer/i.test(String(refused))) {
    throw new Error(`preview must still refuse the older archive, got ${JSON.stringify(refused)}`)
  }
  if (!existsSync(newest)) throw new Error('fixture lost its archive')
})

test('metadata is the non-scanning replacement for the running-version context', { skip: hostReady ? false : skip }, async t => {
  const root = freshRoot(t, 'meta')
  versionDir(root, NEWER_VERSION)
  const before = treeSnapshot(root)
  const { ctx } = await hostWith(t, { localUpdateArtifactRoot: root })
  const res = await call(routeFor(ctx, METADATA_PATH).handler, 'GET')
  if (res.statusCode !== 200) throw new Error(`metadata status: ${res.statusCode} ${res.body}`)
  const body = parseJson(res)
  if (body.package !== PACKAGE_ID) throw new Error(`metadata package: ${body.package}`)
  if (body.currentVersion !== PACKAGE_VERSION) throw new Error(`metadata currentVersion: ${body.currentVersion}`)
  if (body.discovery !== 'explicit') throw new Error(`metadata discovery must be 'explicit', got ${body.discovery}`)
  if (typeof body.localUpdateCheck !== 'boolean') throw new Error(`metadata localUpdateCheck: ${JSON.stringify(body.localUpdateCheck)}`)
  if (!Array.isArray(body.allowedRoots) || body.allowedRoots.length === 0) throw new Error('metadata must offer the host-derived roots as data')
  if (body.allowedRoots.some(r => r.path !== root && !['config', 'env', 'workspace'].includes(r.origin))) {
    throw new Error(`allowedRoots origins must be config|env|workspace, got ${JSON.stringify(body.allowedRoots)}`)
  }
  if (JSON.stringify(body).includes(NEWER_VERSION)) throw new Error('metadata listed an archive — it must scan nothing')
  if (treeSnapshot(root) !== before) throw new Error('metadata touched the artifact tree')
})
