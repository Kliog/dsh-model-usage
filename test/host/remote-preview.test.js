/**
 * Source: 0.2.9 host contract (remote-update preview + capability status).
 * Remote-update preview tests, entirely offline.
 *
 * Every download in this file goes through an injected mock transport; the real
 * `https.get` is replaced by a tripwire for the whole run, so a test that ever
 * reached the network fails loudly instead of making a request. The suite
 * covers the five guarantees the 0.2.9 remote half is judged on:
 *   · default denied — the surface is off until the operator writes
 *     `remoteUpdateEnabled: true`, and off means no body read, no DNS, no socket;
 *   · digest pin — `remoteUpdatePins` refuses an archive whose SHA256 differs;
 *   · trusted host gating — https, allow-listed host, release-asset shape only,
 *     every redirect hop and every resolved address re-checked;
 *   · staged local install spec — the only value the route hands back is a
 *     `file:` spec for an archive this Host staged and validated itself, and the
 *     unchanged local validator still accepts it;
 *   · confirmation / no auto-fetch — a remote address can never reach the local
 *     preview route (or vice versa), and nothing is fetched or installed without
 *     an explicit POST that the page only makes from the Check action.
 *
 * No package, profile, service or network is touched: archives are generated in
 * a temporary directory and served by a mock transport.
 *
 * @module usage-host/test/host/remote-preview
 */

import assert from 'node:assert/strict'
import { createHash, randomBytes } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { gzipSync } from 'node:zlib'
import { mkdtemp, readdir, rm, stat } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { after, test } from 'node:test'
import https from 'node:https'

import {
  LOCAL_UPDATE_PACKAGE,
  LOCAL_UPDATE_PREVIEW_PATH,
  REMOTE_CONNECT_TIMEOUT_MS,
  REMOTE_DEFAULT_HOSTS,
  REMOTE_MAX_BYTES_CEILING,
  REMOTE_MAX_REDIRECTS,
  REMOTE_STAGING_DIR_NAME,
  REMOTE_UPDATE_PREVIEW_PATH,
  REMOTE_UPDATE_SOURCE_KIND,
  REMOTE_UPDATE_STATUS_PATH, REMOTE_RELEASES_PATH, REMOTE_RELEASE_PREVIEW_PATH,
  DEFAULT_REMOTE_REPOS, RELEASES_MAX_PAGES, RELEASES_PER_PAGE, RELEASES_MAX_ROWS,
  RELEASES_MAX_ASSETS, RELEASES_API_MAX_BYTES, RELEASES_SUMS_MAX_BYTES,
  REMOTE_URL_LIMIT,
  apply,
  classifyRemoteUrl,
  isBlockedIpAddress,
  makeGuardedLookup,
  normalizeRemoteConfig,
  previewLocalUpdate,
  previewRemoteUpdate,
} from '../../src/host/index.js'

import { OWNER_PEER, REFUSALS, RouteFakeCtx, assertFenceRefused, assertRouteDeclaredProtected } from './route-harness.js'

// The running version comes from the assembled package; fixtures derive the next
// patch so the contract test never hard-codes a release number.
const CURRENT_VERSION = JSON.parse(readFileSync(new URL('../../package.json', import.meta.url), 'utf8')).version
const NEXT_VERSION = (() => {
  const [major, minor, patch] = CURRENT_VERSION.split('.').map(Number)
  return `${major}.${minor}.${patch + 1}`
})()

// --- network tripwire ------------------------------------------------------
// The host source has exactly one outbound call (`https.get` inside
// `httpsTransport`). Replacing it for the duration of this file turns "no
// network" from an expectation into an observed fact: any accidental request
// throws here and is counted, so every mock-transport assertion below is
// falsifiable rather than assumed.
const realGet = https.get
const networkAttempts = []
https.get = function tripwire() {
  networkAttempts.push([...arguments].map(arg => (typeof arg === 'string' ? arg : arg?.href ?? arg?.hostname ?? 'options')))
  throw new Error('offline test: the host source reached the network')
}
after(() => {
  https.get = realGet
})

function assertNoNetwork(message = 'no outbound request is allowed here') {
  assert.deepEqual(networkAttempts, [], `${message}: ${JSON.stringify(networkAttempts)}`)
}

// --- fakes, same shape as test/host/preview.test.js ------------------------

// The shared 0.2.14 carrier adapter: the handler gets a Peer, the installer stays a tripwire,
// and there is no `connection` service to ask for a trust decision.
const FakeCtx = class extends RouteFakeCtx {
  constructor(options = {}) {
    super({
      tripwires: { pluginManager: 'remote preview must never touch pluginManager' },
      ...options,
    })
  }
}

class FakeRes {
  constructor() {
    this.statusCode = 200
    this.headers = new Map()
    this.body = undefined
    this.ended = false
  }

  setHeader(name, value) { this.headers.set(name, value) }

  end(payload) {
    this.body = payload
    this.ended = true
  }
}

class FakeReq {
  constructor({ method = 'POST', url = REMOTE_UPDATE_PREVIEW_PATH, body = '', headers = {} } = {}) {
    this.method = method
    this.url = url
    this.headers = headers
    this.body = body
    this.reads = 0
    this.destroyed = false
  }

  async *[Symbol.asyncIterator]() {
    this.reads += 1
    if (this.body.length > 0) yield Buffer.from(this.body)
  }

  destroy() { this.destroyed = true }
}

function routeFor(ctx, path) {
  const route = ctx.routes.find(candidate => candidate.path === path)
  assert.ok(route !== undefined, `route ${path} not registered`)
  return route
}

async function activated(config = {}) {
  const dataDir = await mkdtemp(join(tmpdir(), 'dsh-model-usage-remote-'))
  // `'peer' in config` rather than a nullish default: NO_PEER is an explicit absence that
  // must reach the handler as one, never as a defaulted owner.
  const ctx = new FakeCtx({ peer: 'peer' in config ? config.peer : OWNER_PEER })
  await apply(ctx, { dataDir, ...config.row })
  return { ctx, dataDir }
}

async function call(ctx, path, { method = 'POST', body, headers = {} } = {}) {
  const req = new FakeReq({
    method,
    url: path,
    body: body === undefined ? '' : typeof body === 'string' ? body : JSON.stringify(body),
    headers: { 'content-type': 'application/json', ...headers },
  })
  const res = new FakeRes()
  await ctx.dispatch(path, req, res)
  return { req, res }
}

function json(res) {
  return JSON.parse(res.body)
}

/** Directory entries, or [] when the directory was never created. */
async function entriesOrEmpty(dir) {
  return readdir(dir).catch(() => [])
}

// --- fixtures (mock transport only) ---------------------------------------

function tarHeader(name, size, { type = '0', prefix = '' } = {}) {
  const header = Buffer.alloc(512)
  header.write(name, 0, 100, 'utf8')
  header.write('0000644\0', 100, 8, 'ascii')
  header.write('0000000\0', 108, 8, 'ascii')
  header.write('0000000\0', 116, 8, 'ascii')
  header.write(`${size.toString(8).padStart(11, '0')}\0`, 124, 12, 'ascii')
  header.write('00000000000\0', 136, 12, 'ascii')
  header.write('        ', 148, 8, 'ascii')
  header.write(type, 156, 1, 'ascii')
  header.write('ustar\0', 257, 6, 'ascii')
  header.write('00', 263, 2, 'ascii')
  if (prefix !== '') header.write(prefix, 345, 155, 'utf8')
  let sum = 0
  for (const byte of header) sum += byte
  header.write(`${sum.toString(8).padStart(6, '0')}\0 `, 148, 8, 'ascii')
  return header
}

function tarEntry(name, content, options = {}) {
  const bytes = Buffer.isBuffer(content) ? content : Buffer.from(content)
  const padding = Buffer.alloc((512 - (bytes.length % 512)) % 512)
  return Buffer.concat([tarHeader(name, bytes.length, options), bytes, padding])
}

function tgz(entries) {
  return gzipSync(Buffer.concat([...entries, Buffer.alloc(1024)]))
}

function packageManifest(overrides = {}) {
  return JSON.stringify({
    name: LOCAL_UPDATE_PACKAGE,
    version: NEXT_VERSION,
    dsh: { bundle: { patch: './cordis.patch.yml' } },
    ...overrides,
  })
}

function archiveFor(manifest = packageManifest()) {
  const content = typeof manifest === 'string' ? manifest : JSON.stringify(manifest)
  return tgz([tarEntry('package/package.json', content)])
}

/** A mock transport that answers one request and records every call it gets. */
function mockTransport(responder) {
  const calls = []
  const transport = async (request) => {
    calls.push(request)
    const answer = typeof responder === 'function' ? await responder(request, calls.length - 1) : responder
    return answer ?? { status: 200, headers: {}, body: archiveFor() }
  }
  return { transport, calls }
}

// ---------------------------------------------------------------------------
// 1. Default denied: the remote surface is off until the operator enables it
// ---------------------------------------------------------------------------

test('apply registers both remote routes as exact routes and nothing else', async () => {
  const { ctx, dataDir } = await activated()
  try {
    assert.equal(ctx.routes.length, 9, 'the five local/summary routes plus exactly four remote ones')
    assert.equal(routeFor(ctx, REMOTE_UPDATE_PREVIEW_PATH).kind, 'exact')
    assert.equal(routeFor(ctx, REMOTE_UPDATE_STATUS_PATH).kind, 'exact')
    assert.ok(routeFor(ctx, REMOTE_RELEASES_PATH) !== undefined, 'the listing route is registered')
    assert.ok(routeFor(ctx, REMOTE_RELEASE_PREVIEW_PATH) !== undefined, 'the release preview route is registered')
    // Registered `auth: 'required'` and Peer-taking, every one of them: the remote facility
    // gains no unauthenticated form when the fence moves onto the carrier.
    for (const route of ctx.routes) assertRouteDeclaredProtected(route)
    assert.equal(ctx.connection, undefined)
    assertNoNetwork('activation registers routes but never fetches')
  } finally {
    await rm(dataDir, { recursive: true, force: true })
  }
})

test('remote preview is denied by default: 503 remote-disabled, no body read, no request', async () => {
  const { ctx, dataDir } = await activated()
  try {
    const { req, res } = await call(ctx, REMOTE_UPDATE_PREVIEW_PATH, {
      body: { url: 'https://github.com/kliog/dsh-model-usage/releases/download/v1.0.0/local-dsh-model-usage-1.0.0.tgz' },
    })
    assert.equal(res.statusCode, 503)
    assert.deepEqual(json(res), {
      error: 'remote-disabled',
      message: 'remote update preview is not enabled on this host',
    })
    // Denied before the body is even read: an off surface costs no I/O at all.
    assert.equal(req.reads, 0)
    assert.equal(res.headers.get('Cache-Control'), 'no-store')
    assertNoNetwork('a disabled remote preview must never open a socket')
    // Activation is also the moment a staging directory could be created: it is
    // not, so nothing on disk hints at an enabled remote surface either.
    assert.equal(await readdir(join(dataDir, REMOTE_STAGING_DIR_NAME)).then(() => 'created', () => 'absent'), 'absent')
  } finally {
    await rm(dataDir, { recursive: true, force: true })
  }
})

test('the owner fence runs before method, content type, configuration and any fetch', async () => {
  // The strongest ordering claim in this file: not one byte of the remote facility is
  // reachable by a caller who is not the admitted owner. No body read, no 415, no row-config
  // lookup, no staging directory, no socket — and the refusal is this plugin's own 403
  // document, never an unanswered response and never a carrier status.
  for (const { label, peer } of REFUSALS) {
    const { ctx, dataDir } = await activated({ peer })
    try {
      const { req, res } = await call(ctx, REMOTE_UPDATE_PREVIEW_PATH, {
        body: { url: 'https://github.com/kliog/dsh-model-usage/releases/download/v1/x.tgz' },
      })
      assertFenceRefused(res, `${label}: remote preview`)
      assert.equal(req.reads, 0, `${label}: the body stayed unread`)
      const status = await call(ctx, REMOTE_UPDATE_STATUS_PATH, { method: 'GET', body: undefined })
      assertFenceRefused(status.res, `${label}: remote status`)
      const releases = await call(ctx, REMOTE_RELEASES_PATH, { body: { repo: 'kliog/dsh-model-usage' } })
      assertFenceRefused(releases.res, `${label}: releases`)
      const releasePreview = await call(ctx, REMOTE_RELEASE_PREVIEW_PATH, {
        body: { repo: 'kliog/dsh-model-usage', tag: 'v1.0.0' },
      })
      assertFenceRefused(releasePreview.res, `${label}: release preview`)
      assertNoNetwork('a refused request never reaches the remote facility')
    } finally {
      await rm(dataDir, { recursive: true, force: true })
    }
  }
})

test('remote preview is POST-only and remote status is GET-only, both with empty 405 bodies', async () => {
  const { ctx, dataDir } = await activated({ row: { remoteUpdateEnabled: true } })
  try {
    let result = await call(ctx, REMOTE_UPDATE_PREVIEW_PATH, { method: 'GET', body: undefined })
    assert.equal(result.res.statusCode, 405)
    assert.equal(result.res.headers.get('Allow'), 'POST')
    assert.equal(result.res.body, undefined)

    for (const method of ['POST', 'PUT', 'DELETE']) {
      result = await call(ctx, REMOTE_UPDATE_STATUS_PATH, { method, body: undefined })
      assert.equal(result.res.statusCode, 405, method)
      assert.equal(result.res.headers.get('Allow'), 'GET')
      assert.equal(result.res.body, undefined)
    }
    assertNoNetwork('a wrong method is refused before any capability work')
  } finally {
    await rm(dataDir, { recursive: true, force: true })
  }
})

test('the capability status route is read-only and reports the off-by-default shape', async () => {
  const { ctx, dataDir } = await activated()
  try {
    const { req, res } = await call(ctx, REMOTE_UPDATE_STATUS_PATH, { method: 'GET', body: undefined })
    assert.equal(res.statusCode, 200)
    assert.deepEqual(json(res), {
      enabled: false,
      reason: 'disabled',
      hosts: [...REMOTE_DEFAULT_HOSTS],
      maxBytes: REMOTE_MAX_BYTES_CEILING,
      timeoutMs: REMOTE_CONNECT_TIMEOUT_MS,
      repos: [...DEFAULT_REMOTE_REPOS],
      releasePaths: [
        '/repos/{owner}/{repo}/releases',
        '/repos/{owner}/{repo}/releases/tags/{tag}',
      ],
      releaseLimits: {
        maxPages: RELEASES_MAX_PAGES,
        perPage: RELEASES_PER_PAGE,
        maxRows: RELEASES_MAX_ROWS,
        maxAssets: RELEASES_MAX_ASSETS,
        apiMaxBytes: RELEASES_API_MAX_BYTES,
        sumsMaxBytes: RELEASES_SUMS_MAX_BYTES,
      },
    })
    assert.equal(req.reads, 0, 'the capability GET reads no body')
    assert.equal(res.headers.get('Cache-Control'), 'no-store')
    assertNoNetwork('the status GET answers what a check would accept, nothing more')
  } finally {
    await rm(dataDir, { recursive: true, force: true })
  }
})

test('status flips to enabled only with the operator switch, and reports a proxy instead of bypassing it', async () => {
  const saved = { HTTPS_PROXY: process.env.HTTPS_PROXY, https_proxy: process.env.https_proxy, ALL_PROXY: process.env.ALL_PROXY, all_proxy: process.env.all_proxy }
  try {
    let { ctx, dataDir } = await activated({ row: { remoteUpdateEnabled: true } })
    try {
      const { res } = await call(ctx, REMOTE_UPDATE_STATUS_PATH, { method: 'GET', body: undefined })
      assert.equal(json(res).enabled, true)
      assert.equal(json(res).reason, null)
      assert.deepEqual(json(res).hosts, [...REMOTE_DEFAULT_HOSTS])
    } finally {
      await rm(dataDir, { recursive: true, force: true })
    }

    process.env.HTTPS_PROXY = 'http://127.0.0.1:1'
    ;({ ctx, dataDir } = await activated({ row: { remoteUpdateEnabled: true } }))
    try {
      const { res } = await call(ctx, REMOTE_UPDATE_STATUS_PATH, { method: 'GET', body: undefined })
      assert.deepEqual(json(res).enabled, false)
      assert.equal(json(res).reason, 'proxy-unsupported')
      // Enabled + a configured proxy: the check refuses rather than bypassing it.
      const preview = await call(ctx, REMOTE_UPDATE_PREVIEW_PATH, {
        body: { url: 'https://github.com/kliog/dsh-model-usage/releases/download/v1/x.tgz' },
      })
      assert.equal(preview.res.statusCode, 502)
      assert.equal(json(preview.res).error, 'proxy-unsupported')
      assertNoNetwork('a configured proxy is never bypassed')
    } finally {
      await rm(dataDir, { recursive: true, force: true })
    }
  } finally {
    for (const [key, value] of Object.entries(saved)) {
      if (value === undefined) delete process.env[key]
      else process.env[key] = value
    }
  }
})

// ---------------------------------------------------------------------------
// 2. The two channels stay separate: a URL is never a path and vice versa
// ---------------------------------------------------------------------------

test('the remote route accepts exactly {url} and the local route exactly {path}', async () => {
  const { ctx, dataDir } = await activated({ row: { remoteUpdateEnabled: true } })
  try {
    for (const body of [
      undefined, '', 'not-json', [], {},
      { path: '/tmp/x.tgz' },
      { url: 'https://github.com/kliog/dsh-model-usage/releases/download/v1/x.tgz', path: '/tmp/x.tgz' },
      { url: 1 },
      { url: {} },
    ]) {
      const { res } = await call(ctx, REMOTE_UPDATE_PREVIEW_PATH, { body })
      assert.equal(res.statusCode, 400, `body ${JSON.stringify(body)}`)
      assert.equal(json(res).error, 'invalid-request')
      assertNoNetwork('a malformed body is refused before any address work')
    }

    const contentType = await call(ctx, REMOTE_UPDATE_PREVIEW_PATH, {
      body: { url: 'https://github.com/kliog/dsh-model-usage/releases/download/v1/x.tgz' },
      headers: { 'content-type': 'text/plain' },
    })
    assert.equal(contentType.res.statusCode, 415)
    assert.equal(json(contentType.res).error, 'unsupported-media-type')

    const oversized = await call(ctx, REMOTE_UPDATE_PREVIEW_PATH, {
      body: { url: `https://github.com/kliog/dsh-model-usage/releases/download/v1/${'x'.repeat(4200)}.tgz` },
    })
    assert.equal(oversized.res.statusCode, 413)
    assert.equal(json(oversized.res).error, 'too-large')
    assertNoNetwork()
  } finally {
    await rm(dataDir, { recursive: true, force: true })
  }
})

test('a remote address never reaches the local preview route and a local path never reaches the remote one', async () => {
  const { ctx, dataDir } = await activated({ row: { remoteUpdateEnabled: true } })
  try {
    // Remote POST carrying a local path shape: refused, no staging, no fetch.
    const remoteWithPath = await call(ctx, REMOTE_UPDATE_PREVIEW_PATH, { body: { path: '/tmp/x.tgz' } })
    assert.equal(remoteWithPath.res.statusCode, 400)
    assert.equal(json(remoteWithPath.res).error, 'invalid-request')

    // Local POST carrying a URL: refused by the unchanged {path}-only contract,
    // so no client-side "GitHub URL" can ever be steered into the file reader.
    const localWithUrl = await call(ctx, LOCAL_UPDATE_PREVIEW_PATH, {
      body: { url: 'https://github.com/kliog/dsh-model-usage/releases/download/v1/x.tgz' },
    })
    assert.equal(localWithUrl.res.statusCode, 400)
    assert.equal(json(localWithUrl.res).error, 'invalid-request')

    // And the local route still cannot be pointed anywhere by a query string.
    const localLatest = await call(ctx, LOCAL_UPDATE_PREVIEW_PATH, { method: 'GET', body: undefined })
    assert.equal(localLatest.res.statusCode, 405)
    assertNoNetwork('the local channel makes no request of any kind')
    assert.equal(await readdir(join(dataDir, REMOTE_STAGING_DIR_NAME)).then(() => 'created', () => 'absent'), 'absent')
  } finally {
    await rm(dataDir, { recursive: true, force: true })
  }
})

// ---------------------------------------------------------------------------
// 3. Trusted host gating: address policy and resolved-address fence
// ---------------------------------------------------------------------------

const ASSET_URL = 'https://github.com/kliog/dsh-model-usage/releases/download/v1.0.0/local-dsh-model-usage-1.0.0.tgz'
const ASSET_HOSTS = [...REMOTE_DEFAULT_HOSTS]

function refusal(fn) {
  try {
    fn()
  } catch (error) {
    return { status: error.status, code: error.code, message: error.message }
  }
  throw new Error('expected the address policy to refuse this input')
}

test('the address policy accepts exactly an https release-asset download on an allow-listed host', () => {
  assert.deepEqual(classifyRemoteUrl(ASSET_URL, { hosts: ASSET_HOSTS }), {
    href: ASSET_URL,
    host: 'github.com',
    path: '/kliog/dsh-model-usage/releases/download/v1.0.0/local-dsh-model-usage-1.0.0.tgz',
  })

  // The asset store is the only other default host and is not shape-restricted.
  assert.deepEqual(
    classifyRemoteUrl('https://objects.githubusercontent.com/a/b/c.tgz', { hosts: ASSET_HOSTS }),
    { href: 'https://objects.githubusercontent.com/a/b/c.tgz', host: 'objects.githubusercontent.com', path: '/a/b/c.tgz' },
  )

  // Query strings and fragments can carry signed tokens: they stay in the
  // request href but are never part of the path the response echoes.
  const signed = classifyRemoteUrl(`${ASSET_URL}?token=secret#frag`, { hosts: ASSET_HOSTS })
  assert.equal(signed.href, `${ASSET_URL}?token=secret`)
  assert.equal(signed.path, '/kliog/dsh-model-usage/releases/download/v1.0.0/local-dsh-model-usage-1.0.0.tgz')
  assert.equal(signed.href.includes('#'), false)

  // A redirect hop is judged on https + allow-listed host only, because the
  // asset store names files with opaque ids (no .tgz tail to rely on).
  assert.deepEqual(
    classifyRemoteUrl('https://objects.githubusercontent.com/opaque?id=1', { hosts: ASSET_HOSTS, isRedirect: true }),
    { href: 'https://objects.githubusercontent.com/opaque?id=1', host: 'objects.githubusercontent.com', path: '/opaque' },
  )
})

test('the address policy refuses a wrong scheme, port, credentials, IP literal, local name and foreign host', () => {
  const cases = [
    [`http://github.com/kliog/dsh-model-usage/releases/download/v1/x.tgz`, 'invalid-url', 'https only'],
    ['https://github.com:8443/kliog/dsh-model-usage/releases/download/v1/x.tgz', 'invalid-url', 'non-default port'],
    ['https://user:pass@github.com/kliog/dsh-model-usage/releases/download/v1/x.tgz', 'invalid-url', 'access information'],
    ['https://140.82.112.3/x.tgz', 'invalid-url', 'bare IP'],
    ['https://github.local/x.tgz', 'invalid-url', 'local-only suffix'],
    ['https://evil.example/x.tgz', 'invalid-url', 'host not allow-listed'],
    ['https://github.com.evil.example/x.tgz', 'invalid-url', 'suffix-confusion host'],
    ['https://objects.githubusercontent.com/x.zip', 'invalid-url', 'not a tarball'],
    ['not a url', 'invalid-url', 'not a URL'],
    [`https://github.com/${'x'.repeat(REMOTE_URL_LIMIT)}.tgz`, 'invalid-url', 'over the URL limit'],
    ['https://github.com/kliog/dsh-model-usage/releases/download/v1/x\n.tgz', 'invalid-url', 'control character'],
  ]
  for (const [url, expectedCode, label] of cases) {
    const refused = refusal(() => classifyRemoteUrl(url, { hosts: ASSET_HOSTS }))
    assert.equal(refused.status, 400, label)
    assert.equal(refused.code, expectedCode, label)
  }
})

test('a github.com page, release page or source archive is refused as unsupported-form, never guessed at', () => {
  // A repository home and every releases/archive page are named as such instead
  // of being guessed at. The trailing-slash form falls through to the generic
  // non-archive refusal, which is the same "not this" answer with a plainer code.
  for (const [url, code] of [
    ['https://github.com/kliog/dsh-model-usage', 'unsupported-form'],
    ['https://github.com/kliog/dsh-model-usage/releases', 'unsupported-form'],
    ['https://github.com/kliog/dsh-model-usage/releases/', 'unsupported-form'],
    ['https://github.com/kliog/dsh-model-usage/releases/download/v1/x.zip', 'unsupported-form'],
    ['https://github.com/kliog/dsh-model-usage/archive/refs/tags/v1.0.0.tgz', 'unsupported-form'],
    ['https://github.com/kliog/dsh-model-usage/archive/v1.0.0.tgz', 'unsupported-form'],
    ['https://github.com/kliog/dsh-model-usage/', 'invalid-url'],
  ]) {
    const refused = refusal(() => classifyRemoteUrl(url, { hosts: ASSET_HOSTS }))
    assert.equal(refused.status, 400, url)
    assert.equal(refused.code, code, url)
  }
})

test('the operator allowlist is normalized, bounded and never widened by the request', () => {
  const defaults = normalizeRemoteConfig({}, {})
  assert.equal(defaults.enabled, false)
  assert.deepEqual(defaults.hosts, ASSET_HOSTS)
  assert.deepEqual(defaults.configuredHosts, [])
  assert.equal(defaults.maxBytes, REMOTE_MAX_BYTES_CEILING)
  assert.equal(defaults.timeoutMs, REMOTE_CONNECT_TIMEOUT_MS)
  assert.deepEqual(defaults.pins, {})
  assert.equal(defaults.proxyConfigured, false)

  const configured = normalizeRemoteConfig({
    remoteUpdateEnabled: true,
    remoteUpdateAllowedHosts: ['GitHub.com', ' github.com ', 'bad*host', 'a@b.c', 'no-dot', 'Sub.Example.org', '[::1]', 'objects.githubusercontent.com'],
    remoteUpdateMaxBytes: 500,
    remoteUpdateTimeoutMs: 1e9,
    remoteUpdatePins: { [NEXT_VERSION]: 'A'.repeat(64), bad: 'b'.repeat(64), '0.2.9': 'c'.repeat(63), '0.2.8': 7 },
  }, {})
  assert.equal(configured.enabled, true)
  assert.deepEqual(configured.hosts, ['github.com', 'sub.example.org', 'objects.githubusercontent.com'])
  assert.deepEqual(configured.configuredHosts, configured.hosts)
  assert.equal(configured.maxBytes, 1024, 'a sub-1 KiB limit is clamped up')
  assert.equal(configured.timeoutMs, 60000, 'a huge deadline is clamped down')
  assert.deepEqual(configured.pins, { [NEXT_VERSION]: 'a'.repeat(64) }, 'only strict SemVer keys with a 64-hex digest survive')

  const ceiling = normalizeRemoteConfig({ remoteUpdateMaxBytes: 1e12, remoteUpdateTimeoutMs: 'nope' }, { HTTPS_PROXY: 'http://p' })
  assert.equal(ceiling.maxBytes, REMOTE_MAX_BYTES_CEILING)
  assert.equal(ceiling.timeoutMs, REMOTE_CONNECT_TIMEOUT_MS)
  assert.equal(ceiling.proxyConfigured, true)
  assert.equal(normalizeRemoteConfig({}, { HTTPS_PROXY: '   ' }).proxyConfigured, false, 'a blank proxy value is not a proxy')
})

test('the connect-time fence refuses every private, link-local, metadata, CGNAT, reserved and multicast address', () => {
  const blocked = [
    '127.0.0.1', '10.1.2.3', '169.254.169.254', '100.64.0.1', '172.16.0.1', '192.168.1.1',
    '198.18.0.1', '203.0.113.9', '198.51.100.7', '224.0.0.1', '0.0.0.0',
    '::1', '::', 'fe80::1', 'fc00::1', 'fd12:3456::1', 'ff02::1', '2002::1', '2001:db8::1',
    'example.com', '', '1.2.3', 'not-an-ip',
  ]
  for (const ip of blocked) assert.equal(isBlockedIpAddress(ip), true, `${ip} must be refused`)
  for (const ip of ['8.8.8.8', '140.82.112.3', '2606:4700::1111', '2a00:1450::1']) {
    assert.equal(isBlockedIpAddress(ip), false, `${ip} is a public address`)
  }
  // A v4-mapped form is refused outright rather than judged as a global v6
  // destination — conservative, and never a way to reach a private address.
  assert.equal(isBlockedIpAddress('::ffff:127.0.0.1'), true)
})

test('the guarded resolver only ever hands the socket an allowed address', async () => {
  const mixed = makeGuardedLookup(async () => [{ address: '10.0.0.5' }, { address: '140.82.112.3' }])
  const picked = await new Promise((resolve, reject) => {
    mixed('github.com', { all: true }, (error, value) => (error ? reject(error) : resolve(value)))
  })
  assert.deepEqual(picked, [{ address: '140.82.112.3', family: 4 }], 'a private answer is dropped, not used as fallback')

  const privateOnly = makeGuardedLookup(async () => [{ address: '10.0.0.5' }, { address: '127.0.0.1' }])
  const failure = await new Promise((resolve) => {
    privateOnly('github.com', {}, (error) => resolve(error))
  })
  assert.equal(failure?.remoteCode, 'address-blocked')
  assert.doesNotMatch(String(failure?.message), /10\.0\.0\.5|127\.0\.0\.1/, 'the refusal names no address')

  // The lookup is what the transport receives: a request can only connect to an
  // address this fence produced.
  const { transport, calls } = mockTransport({ status: 200, headers: {}, body: archiveFor() })
  const stagingDir = await mkdtemp(join(tmpdir(), 'dsh-model-usage-remote-lookup-'))
  try {
    await previewRemoteUpdate(ASSET_URL, CURRENT_VERSION, {
      policy: normalizeRemoteConfig({ remoteUpdateEnabled: true }, {}),
      stagingDir,
      transport,
      resolveRecords: async () => [{ address: '140.82.112.3' }],
    })
    assert.equal(typeof calls[0].lookup, 'function', 'every transport call gets the guarded resolver')
  } finally {
    await rm(stagingDir, { recursive: true, force: true })
  }
})

// ---------------------------------------------------------------------------
// 4. Digest pin: a pinned version must match SHA256 exactly
// ---------------------------------------------------------------------------

function digestOf(buffer) {
  return createHash('sha256').update(buffer).digest('hex')
}

test('a pinned version refuses an archive whose SHA256 differs, before anything is staged', async () => {
  const stagingDir = await mkdtemp(join(tmpdir(), 'dsh-model-usage-remote-pin-'))
  const body = archiveFor()
  const { transport, calls } = mockTransport({ status: 200, headers: {}, body })
  try {
    const policy = {
      enabled: true,
      hosts: ASSET_HOSTS,
      maxBytes: REMOTE_MAX_BYTES_CEILING,
      timeoutMs: REMOTE_CONNECT_TIMEOUT_MS,
      pins: { [NEXT_VERSION]: 'a'.repeat(64) },
      proxyConfigured: false,
    }
    await assert.rejects(
      previewRemoteUpdate(ASSET_URL, CURRENT_VERSION, { policy, stagingDir, transport }),
      (error) => {
        assert.equal(error.status, 422)
        assert.equal(error.code, 'digest-mismatch')
        assert.doesNotMatch(error.message, /[0-9a-f]{64}/, 'neither digest is echoed')
        return true
      },
    )
    assert.equal(calls.length, 1, 'one bounded request, no retry')
    assert.deepEqual(await readdir(stagingDir), [], 'a digest mismatch stages nothing')
    assertNoNetwork()
  } finally {
    await rm(stagingDir, { recursive: true, force: true })
  }
})

test('a matching pin accepts the archive and a pin for another version does not block it', async () => {
  const body = archiveFor()
  const sha256 = digestOf(body)
  // Pins go through the operator-config normalizer, as the route does, so a
  // digest typed in upper case still matches its lower-case SHA256.
  for (const pins of [{ [NEXT_VERSION]: sha256 }, { [NEXT_VERSION]: sha256.toUpperCase() }, { '9.9.9': 'b'.repeat(64) }]) {
    const stagingDir = await mkdtemp(join(tmpdir(), 'dsh-model-usage-remote-pin-ok-'))
    const { transport } = mockTransport({ status: 200, headers: {}, body })
    try {
      const result = await previewRemoteUpdate(ASSET_URL, CURRENT_VERSION, {
        policy: normalizeRemoteConfig({ remoteUpdateEnabled: true, remoteUpdatePins: pins }, {}),
        stagingDir,
        transport,
      })
      assert.equal(result.version, NEXT_VERSION)
      assert.equal(result.archive.sha256, sha256)
      assertNoNetwork()
    } finally {
      await rm(stagingDir, { recursive: true, force: true })
    }
  }
})

// ---------------------------------------------------------------------------
// 5. Staged local install spec: the only value the page may hand to installBundle
// ---------------------------------------------------------------------------

test('a verified remote archive yields a file: spec for this Host\'s own private staging copy', async () => {
  const stagingDir = await mkdtemp(join(tmpdir(), 'dsh-model-usage-remote-stage-'))
  const body = archiveFor()
  const sha256 = digestOf(body)
  const { transport, calls } = mockTransport({ status: 200, headers: {}, body })
  try {
    const result = await previewRemoteUpdate(`${ASSET_URL}?token=secret`, CURRENT_VERSION, {
      policy: normalizeRemoteConfig({ remoteUpdateEnabled: true }, {}),
      stagingDir,
      transport,
    })
    const filename = `local-dsh-model-usage-${NEXT_VERSION}-${sha256}.tgz`
    assert.deepEqual(result, {
      spec: `file:${join(stagingDir, filename)}`,
      name: LOCAL_UPDATE_PACKAGE,
      version: NEXT_VERSION,
      source: {
        kind: REMOTE_UPDATE_SOURCE_KIND,
        host: 'github.com',
        path: '/kliog/dsh-model-usage/releases/download/v1.0.0/local-dsh-model-usage-1.0.0.tgz',
      },
      archive: { filename, bytes: body.length, sha256, reused: false },
    })
    // The spec is derived from the digest this Host computed, never from caller
    // text: the query token appears nowhere in the answer.
    assert.equal(JSON.stringify(result).includes('secret'), false)
    assert.equal(Object.hasOwn(result.source, 'url'), false)

    // Staging is private by construction: 0700 directory, 0600 file, one entry.
    const dirMode = (await stat(stagingDir)).mode & 0o777
    assert.equal(dirMode, 0o700)
    const filePath = join(stagingDir, filename)
    const fileStat = await stat(filePath)
    assert.equal(fileStat.mode & 0o777, 0o600)
    assert.equal(fileStat.size, body.length)
    assert.deepEqual(await readdir(stagingDir), [filename], 'nothing is extracted, no temp file is left behind')

    // The very same bytes pass the unchanged local validator: the staged spec is
    // exactly the contract the local route already returns.
    assert.deepEqual(await previewLocalUpdate(filePath, CURRENT_VERSION), {
      spec: `file:${filePath}`,
      name: LOCAL_UPDATE_PACKAGE,
      version: NEXT_VERSION,
    })
    assert.equal(calls.length, 1, 'one explicit request per check — the check is never repeated automatically')
    assertNoNetwork()
  } finally {
    await rm(stagingDir, { recursive: true, force: true })
  }
})

test('an identical second check reuses the staged archive, and a rejected archive leaves nothing staged', async () => {
  const stagingDir = await mkdtemp(join(tmpdir(), 'dsh-model-usage-remote-reuse-'))
  const body = archiveFor()
  const { transport, calls } = mockTransport({ status: 200, headers: {}, body })
  const options = {
    policy: normalizeRemoteConfig({ remoteUpdateEnabled: true }, {}),
    stagingDir,
    transport,
  }
  try {
    const first = await previewRemoteUpdate(ASSET_URL, CURRENT_VERSION, options)
    const inode = (await stat(join(stagingDir, first.archive.filename))).ino
    const second = await previewRemoteUpdate(ASSET_URL, CURRENT_VERSION, options)
    assert.equal(second.archive.reused, true)
    assert.equal(second.spec, first.spec)
    assert.equal(second.archive.filename, first.archive.filename)
    assert.equal((await stat(join(stagingDir, second.archive.filename))).ino, inode, 'the staged file is reused, not rewritten')
    assert.equal(calls.length, 2, 'each explicit check still performs its own bounded request')

    // A staged-then-rejected archive is removed, so no refused bytes linger.
    const refused = [
      [packageManifest({ version: CURRENT_VERSION }), 422, 'not-newer'],
      [packageManifest({ name: '@local/other-plugin' }), 422, 'wrong-package'],
      [packageManifest({ version: 'not-semver' }), 422, 'invalid-version'],
      [JSON.stringify({ name: LOCAL_UPDATE_PACKAGE, version: NEXT_VERSION }), 422, 'not-bundle'],
    ]
    for (const [index, [manifest, status, code]] of refused.entries()) {
      const refusedDir = join(stagingDir, `refused-${index}`)
      const { transport: badTransport } = mockTransport({ status: 200, headers: {}, body: archiveFor(manifest) })
      await assert.rejects(
        previewRemoteUpdate(ASSET_URL, CURRENT_VERSION, { ...options, stagingDir: refusedDir, transport: badTransport }),
        (error) => error.status === status && error.code === code,
        code,
      )
      assert.deepEqual(await entriesOrEmpty(refusedDir), [], `${code}: a refused archive is never left staged`)
    }
    assertNoNetwork()
  } finally {
    await rm(stagingDir, { recursive: true, force: true })
  }
})

// ---------------------------------------------------------------------------
// 6. Bounds, redirects and stable refusals (all through the mock transport)
// ---------------------------------------------------------------------------

test('the transport is given the configured bounds and one request per check', async () => {
  const stagingDir = await mkdtemp(join(tmpdir(), 'dsh-model-usage-remote-bounds-'))
  const { transport, calls } = mockTransport({ status: 200, headers: {}, body: archiveFor() })
  try {
    await previewRemoteUpdate(ASSET_URL, CURRENT_VERSION, {
      policy: { enabled: true, hosts: ASSET_HOSTS, maxBytes: 4096, timeoutMs: 5000, pins: {}, proxyConfigured: false },
      stagingDir,
      transport,
    })
    assert.equal(calls.length, 1)
    assert.equal(calls[0].href, ASSET_URL)
    assert.equal(calls[0].maxBytes, 4096)
    assert.equal(calls[0].timeoutMs, 5000)
    assert.equal(typeof calls[0].lookup, 'function')
    assertNoNetwork()
  } finally {
    await rm(stagingDir, { recursive: true, force: true })
  }
})

test('stable refusals: 404, 5xx, empty body, oversized download and an address-blocked connect', async () => {
  const cases = [
    [{ status: 404, headers: {}, body: Buffer.alloc(0) }, 404, 'remote-not-found'],
    [{ status: 410, headers: {}, body: Buffer.alloc(0) }, 404, 'remote-not-found'],
    [{ status: 500, headers: {}, body: Buffer.alloc(0) }, 502, 'remote-unreachable'],
    [{ status: 200, headers: {}, body: Buffer.alloc(0) }, 422, 'invalid-archive'],
    [{ status: 204, headers: {}, body: Buffer.alloc(0) }, 422, 'invalid-archive'],
    [() => { throw Object.assign(new Error('too big'), { remoteCode: 'too-large' }) }, 413, 'too-large'],
    [() => { throw Object.assign(new Error('blocked'), { remoteCode: 'address-blocked' }) }, 400, 'address-blocked'],
    [() => { throw new Error('boom') }, 502, 'remote-unreachable'],
  ]
  for (const [responder, status, code] of cases) {
    const stagingDir = await mkdtemp(join(tmpdir(), 'dsh-model-usage-remote-refuse-'))
    const { transport } = mockTransport(responder)
    try {
      await assert.rejects(
        previewRemoteUpdate(ASSET_URL, CURRENT_VERSION, {
          policy: normalizeRemoteConfig({ remoteUpdateEnabled: true }, {}),
          stagingDir,
          transport,
        }),
        (error) => {
          assert.equal(error.status, status, code)
          assert.equal(error.code, code)
          assert.equal(typeof error.message, 'string')
          return true
        },
        code,
      )
      assert.deepEqual(await readdir(stagingDir), [], `${code}: a refusal writes nothing`)
    } finally {
      await rm(stagingDir, { recursive: true, force: true })
    }
  }
  assertNoNetwork()
})

test('an archive over the configured byte cap is refused and never staged', async () => {
  const stagingDir = await mkdtemp(join(tmpdir(), 'dsh-model-usage-remote-cap-'))
  const oversized = archiveFor(packageManifest({ padding: randomBytes(4096).toString('hex') }))
  assert.ok(oversized.length > 1024)
  const { transport } = mockTransport({ status: 200, headers: {}, body: oversized })
  try {
    await assert.rejects(
      previewRemoteUpdate(ASSET_URL, CURRENT_VERSION, {
        policy: { enabled: true, hosts: ASSET_HOSTS, maxBytes: 1024, timeoutMs: 5000, pins: {}, proxyConfigured: false },
        stagingDir,
        transport,
      }),
      (error) => error.status === 413 && error.code === 'too-large',
    )
    assert.deepEqual(await readdir(stagingDir), [])
  } finally {
    await rm(stagingDir, { recursive: true, force: true })
  }
})

test('every redirect hop is re-validated, bounded to three, and never leaves the allowlist', async () => {
  // One hop to the asset store: allowed, and the provenance names the final host.
  const stagingDir = await mkdtemp(join(tmpdir(), 'dsh-model-usage-remote-redirect-'))
  const { transport, calls } = mockTransport((request, index) => (index === 0
    ? { status: 302, headers: { location: 'https://objects.githubusercontent.com/opaque/x.tgz' }, body: Buffer.alloc(0) }
    : { status: 200, headers: {}, body: archiveFor() }))
  try {
    const result = await previewRemoteUpdate(ASSET_URL, CURRENT_VERSION, {
      policy: normalizeRemoteConfig({ remoteUpdateEnabled: true }, {}),
      stagingDir,
      transport,
    })
    assert.equal(calls.length, 2)
    assert.equal(calls[1].href, 'https://objects.githubusercontent.com/opaque/x.tgz')
    assert.deepEqual(result.source, {
      kind: REMOTE_UPDATE_SOURCE_KIND,
      host: 'objects.githubusercontent.com',
      path: '/opaque/x.tgz',
    })

    // A hop to a host the operator did not allow is refused, not followed.
    const offlist = mockTransport({ status: 302, headers: { location: 'https://evil.example/x.tgz' }, body: Buffer.alloc(0) })
    await assert.rejects(
      previewRemoteUpdate(ASSET_URL, CURRENT_VERSION, {
        policy: normalizeRemoteConfig({ remoteUpdateEnabled: true }, {}),
        stagingDir: join(stagingDir, 'offlist'),
        transport: offlist.transport,
      }),
      (error) => error.status === 400 && error.code === 'invalid-url',
    )
    assert.equal(offlist.calls.length, 1, 'the foreign hop is refused before it is requested')

    // A redirect loop hits the hop cap and answers a stable refusal.
    const loop = mockTransport({ status: 302, headers: { location: ASSET_URL }, body: Buffer.alloc(0) })
    await assert.rejects(
      previewRemoteUpdate(ASSET_URL, CURRENT_VERSION, {
        policy: normalizeRemoteConfig({ remoteUpdateEnabled: true }, {}),
        stagingDir: join(stagingDir, 'loop'),
        transport: loop.transport,
      }),
      (error) => error.status === 502 && error.code === 'remote-unreachable',
    )
    assert.equal(loop.calls.length, REMOTE_MAX_REDIRECTS + 1)

    // A redirect without a usable target is a refusal, never a crash.
    const unusable = mockTransport({ status: 302, headers: {}, body: Buffer.alloc(0) })
    await assert.rejects(
      previewRemoteUpdate(ASSET_URL, CURRENT_VERSION, {
        policy: normalizeRemoteConfig({ remoteUpdateEnabled: true }, {}),
        stagingDir: join(stagingDir, 'unusable'),
        transport: unusable.transport,
      }),
      (error) => error.status === 502 && error.code === 'remote-unreachable',
    )
  } finally {
    await rm(stagingDir, { recursive: true, force: true })
  }
  assertNoNetwork()
})

test('a configured proxy and a missing staging directory are refused before any request', async () => {
  const proxyDir = await mkdtemp(join(tmpdir(), 'dsh-model-usage-remote-proxy-'))
  const proxy = mockTransport()
  try {
    await assert.rejects(
      previewRemoteUpdate(ASSET_URL, CURRENT_VERSION, {
        policy: normalizeRemoteConfig({ remoteUpdateEnabled: true }, { HTTPS_PROXY: 'http://127.0.0.1:9' }),
        stagingDir: proxyDir,
        transport: proxy.transport,
      }),
      (error) => error.status === 502 && error.code === 'proxy-unsupported',
    )
    assert.equal(proxy.calls.length, 0)
    assert.deepEqual(await readdir(proxyDir), [], 'a proxy refusal touches no file')
  } finally {
    await rm(proxyDir, { recursive: true, force: true })
  }

  const noDir = mockTransport()
  await assert.rejects(
    previewRemoteUpdate(ASSET_URL, CURRENT_VERSION, {
      policy: normalizeRemoteConfig({ remoteUpdateEnabled: true }, {}),
      stagingDir: '',
      transport: noDir.transport,
    }),
    (error) => error.status === 503 && error.code === 'staging-unavailable',
  )
  assert.equal(noDir.calls.length, 0)
  assertNoNetwork()
})

// ---------------------------------------------------------------------------
// 7. No auto-fetch, no install: the source shape that makes those promises
// ---------------------------------------------------------------------------

test('the host has exactly one outbound call site, reached only from the explicit remote POST', async () => {
  const source = await readFileSync(new URL('../../src/host/index.js', import.meta.url), 'utf8')
  const code = source.replace(/\/\*[\s\S]*?\*\/|\/\/[^\n]*/g, '')
  assert.equal((code.match(/https\.get\(/g) ?? []).length, 1, 'one socket call site exists')
  assert.equal((code.match(/previewRemoteUpdate\(/g) ?? []).length, 2, 'definition + the one POST handler')
  for (const banned of ['fetch(', 'http.get(', 'http.request(', 'child_process', 'execSync(', 'spawnSync(', 'execFile(', 'spawn(', 'eval(', 'new Function', 'pluginManager', 'installBundle']) {
    assert.equal(code.includes(banned), false, `host source must not contain ${banned}`)
  }
  // apply() wires the routes with no transport override, so the shipped path can
  // only ever use httpsTransport; a test cannot inject a transport into it.
  const applyBody = code.slice(code.indexOf('export async function apply'))
  assert.equal(applyBody.includes('transport'), false, 'the production route never accepts an injected transport')
  assert.ok(applyBody.includes('join(dataDir, REMOTE_STAGING_DIR_NAME)'), 'staging is below this plugin\'s own data directory')
})
