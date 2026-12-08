/**
 * b12 — remote update source integration (0.2.9).
 *
 * Covers the assembled host surface without any network or install:
 *  - both remote routes are registered as exact authenticated routes;
 *  - the status route is read-only and reports the effective default-off switch,
 *    the default allow-list and the effective bounds;
 *  - a configured allow-list replaces the defaults (it is not additive), invalid
 *    entries are dropped and numeric bounds are clamped;
 *  - the preview route refuses a disabled host with 503 remote-disabled without
 *    making an outbound call, and enforces the fence/method/content-type order;
 *  - the exported previewRemoteUpdate helper, exercised with an injected
 *    transport, stages one verified archive and returns the file: spec the page
 *    may confirm, and a pin mismatch is a 422 digest-mismatch with nothing staged;
 *  - the address policy accepts archive links only and refuses repository pages.
 */
import { createHash } from 'node:crypto'
import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import https from 'node:https'
import test from 'node:test'
import {
  DIST_HOST, expectOwnerRefusal, GUEST_PEER, loadHost, makeFakeCtx, mockReq, mockRes, parseJson,
  tempDshHome, TMP_ROOT,
} from './helpers.mjs'
import { NEXT_VERSION } from './artifacts-paths.mjs'

const PREVIEW = '/api/dsh-model-usage/remote-update/preview'
const STATUS = '/api/dsh-model-usage/remote-update/status'
const STATUS_BODY = '/api/dsh-model-usage/remote-update/status'
const PACKAGE_ID = '@local/dsh-model-usage'
const ROOT = fileURLToPath(new URL('../..', import.meta.url))
const hostReady = existsSync(DIST_HOST)

let seq = 0

function makeTarball(version = NEXT_VERSION) {
  seq += 1
  const dir = join(TMP_ROOT, `b12-tar-${process.pid}-${seq}-${Math.random().toString(36).slice(2)}`)
  mkdirSync(join(dir, 'package'), { recursive: true })
  writeFileSync(join(dir, 'package', 'package.json'), `${JSON.stringify({
    name: PACKAGE_ID,
    version,
    private: true,
    dsh: { bundle: { patch: './cordis.patch.yml' } },
  }, null, 2)}\n`)
  writeFileSync(join(dir, 'package', 'cordis.patch.yml'), '- insert:\n    - id: dsh-model-usage\n')
  const archive = join(dir, `local-dsh-model-usage-${version}.tgz`)
  execFileSync('tar', ['-czf', archive, '-C', dir, 'package'])
  return { dir, archive, bytes: readFileSync(archive) }
}

function routeFor(ctx, path) {
  return ctx.__routes.find(route => route?.path === path && typeof route.handler === 'function')
}

function previewReq(body, { method = 'POST', headers = {}, read = false } = {}) {
  const text = body === undefined ? '' : typeof body === 'string' ? body : JSON.stringify(body)
  return {
    method,
    url: PREVIEW,
    headers: { host: '127.0.0.1:3080', 'content-type': 'application/json', ...headers },
    async *[Symbol.asyncIterator]() {
      if (read) throw new Error('the disabled route must not read the request body')
      if (text.length > 0) yield Buffer.from(text)
    },
  }
}

async function call(handler, req) {
  const res = mockRes()
  await handler(req, res)
  return res
}

test('b12 remote docs pin the opt-in contract and its bounds', () => {
  const docs = ['docs/DETAIL.md', 'docs/LOCAL-UPDATE.md', 'docs/UPGRADE.md', 'README.md', 'README.zh.md']
    .map(name => readFileSync(join(ROOT, name), 'utf8')).join('\n')
  for (const needle of [
    'POST /api/dsh-model-usage/remote-update/preview',
    'GET /api/dsh-model-usage/remote-update/status',
    'remoteUpdateEnabled',
    'remoteUpdateAllowedHosts',
    'remoteUpdateMaxBytes',
    'remoteUpdateTimeoutMs',
    'remoteUpdatePins',
    'off by default',
    'digest-mismatch',
    '16 MiB',
    'objects.githubusercontent.com',
    'model-usage/remote',
    'comparison digest',
  ]) {
    if (!docs.includes(needle)) throw new Error(`remote contract documentation is missing: ${needle}`)
  }
})

test('remote status is read-only, default-off, and reports effective policy', { skip: hostReady ? false : 'dist/index.js not built yet' }, async t => {
  const [home, dispose] = tempDshHome('b12-status')
  t.after(dispose)
  const mod = await loadHost(home)

  const ctx = makeFakeCtx()
  await mod.apply(ctx, {})
  const status = routeFor(ctx, STATUS)
  if (status === undefined) throw new Error('remote status route is not registered')
  if (status.kind !== 'exact') throw new Error(`status route must be exact, got ${status.kind}`)

  const off = await call(status.handler, mockReq('GET', STATUS_BODY))
  if (off.statusCode !== 200) throw new Error(`status: ${off.statusCode}`)
  const offBody = parseJson(off)
  if (offBody.enabled !== false || offBody.reason !== 'disabled') {
    throw new Error(`default status must be disabled, got ${JSON.stringify(offBody)}`)
  }
  // 0.2.13: GitHub answers releases/download with a 302 to release-assets.githubusercontent.com, so
  // that host joins the defaults. An ADDITION to the exact-match gate, not a loosening — an unknown
  // redirect host must still be refused, which is asserted further down in this file.
  if (JSON.stringify(offBody.hosts) !== JSON.stringify(['github.com', 'objects.githubusercontent.com', 'release-assets.githubusercontent.com'])) {
    throw new Error(`default hosts: ${JSON.stringify(offBody.hosts)}`)
  }
  if (offBody.maxBytes !== 16 * 1024 * 1024 || offBody.timeoutMs !== 15000) {
    throw new Error(`default bounds: ${JSON.stringify(offBody)}`)
  }

  const method = await call(status.handler, mockReq('POST', STATUS_BODY))
  if (method.statusCode !== 405 || method.headers.allow !== 'GET') throw new Error('status must be GET-only')

  // 0.2.14: an unauthenticated request is answered by the carrier (503/401/403) and never reaches
  // this handler, so the plugin no longer fabricates a 401 here. Its own obligation is the
  // fail-closed owner refusal for a missing peer or a non-owner principal.
  const unadmitted = makeFakeCtx({ peer: 'none' })
  await mod.apply(unadmitted, {})
  const carrierDenied = await call(routeFor(unadmitted, STATUS).handler, mockReq('GET', STATUS_BODY))
  if (carrierDenied.statusCode !== 503) {
    throw new Error(`an unadmitted status request must be denied by the carrier, got ${carrierDenied.statusCode}`)
  }
  const fencedCtx = makeFakeCtx()
  await mod.apply(fencedCtx, {})
  const fencedRoute = routeFor(fencedCtx, STATUS)
  for (const [label, peer] of [['missing peer', undefined], ['non-owner principal', GUEST_PEER]]) {
    const res = mockRes()
    await fencedRoute.rawHandler(mockReq('GET', STATUS_BODY), res, peer)
    expectOwnerRefusal(res, `status ${label}`)
  }

  const enabledCtx = makeFakeCtx()
  await mod.apply(enabledCtx, {
    remoteUpdateEnabled: true,
    remoteUpdateAllowedHosts: ['example.com', '*', 'bad-entry', 'a@b'],
    remoteUpdateMaxBytes: 999999999,
    remoteUpdateTimeoutMs: 1,
  })
  const enabled = parseJson(await call(routeFor(enabledCtx, STATUS).handler, mockReq('GET', STATUS_BODY)))
  if (enabled.enabled !== true || enabled.reason !== null) throw new Error(`enabled status: ${JSON.stringify(enabled)}`)
  if (JSON.stringify(enabled.hosts) !== JSON.stringify(['example.com'])) {
    throw new Error(`configured allow-list must replace defaults: ${JSON.stringify(enabled.hosts)}`)
  }
  if (enabled.maxBytes !== 16 * 1024 * 1024 || enabled.timeoutMs !== 3000) {
    throw new Error(`bounds must clamp: ${JSON.stringify(enabled)}`)
  }
})

test('remote preview is disabled before any network or body read', { skip: hostReady ? false : 'dist/index.js not built yet' }, async t => {
  const [home, dispose] = tempDshHome('b12-off')
  t.after(dispose)
  const mod = await loadHost(home)
  const ctx = makeFakeCtx()
  await mod.apply(ctx, {})
  const preview = routeFor(ctx, PREVIEW)
  if (preview === undefined) throw new Error('remote preview route is not registered')

  const originalGet = https.get
  let outbound = 0
  https.get = () => { outbound += 1; throw new Error('outbound request is forbidden while disabled') }
  t.after(() => { https.get = originalGet })

  const disabled = await call(preview.handler, previewReq({ url: 'https://github.com/kliog/dsh-model-usage/releases/download/v0.3.0/x.tgz' }))
  if (disabled.statusCode !== 503) throw new Error(`disabled preview: ${disabled.statusCode} ${String(disabled.body)}`)
  if (parseJson(disabled).error !== 'remote-disabled') throw new Error('disabled preview must answer remote-disabled')
  if (outbound !== 0) throw new Error(`disabled preview made ${outbound} outbound call(s)`)
  if (disabled.headers['cache-control'] !== undefined && disabled.headers['cache-control'] !== 'no-store') {
    throw new Error('unexpected cache header on the refusal')
  }

  const wrongType = await call(preview.handler, previewReq({ url: 'https://example.com/x.tgz' }, { headers: { 'content-type': 'text/plain' } }))
  if (wrongType.statusCode !== 415) throw new Error('preview must require application/json')

  const get = await call(preview.handler, previewReq(undefined, { method: 'GET' }))
  if (get.statusCode !== 405 || get.headers.allow !== 'POST') throw new Error('preview must be POST-only')

  // The refusal ordering survives the fence move: the carrier denies before any body work, and
  // the handler refuses a non-owner or a missing peer with 403 before it would fetch anything.
  const unadmittedPreview = makeFakeCtx({ peer: 'none' })
  await mod.apply(unadmittedPreview, {})
  const carrierPreview = await call(routeFor(unadmittedPreview, PREVIEW).handler, previewReq({ url: 'https://example.com/x.tgz' }))
  if (carrierPreview.statusCode !== 503) throw new Error(`unadmitted preview must be denied by the carrier, got ${carrierPreview.statusCode}`)

  const deniedCtx = makeFakeCtx()
  await mod.apply(deniedCtx, {})
  const deniedRoute = routeFor(deniedCtx, PREVIEW)
  const outboundBefore = https.get
  let deniedCalls = 0
  https.get = () => { deniedCalls += 1; throw new Error('a refused preview must not fetch') }
  t.after(() => { https.get = outboundBefore })
  for (const [label, peer] of [['missing peer', undefined], ['non-owner principal', GUEST_PEER]]) {
    const res = mockRes()
    await deniedRoute.rawHandler(previewReq({ url: 'https://example.com/x.tgz' }), res, peer)
    expectOwnerRefusal(res, `preview ${label}`)
  }
  if (deniedCalls !== 0) throw new Error(`a refused preview made ${deniedCalls} outbound call(s)`)
})

test('classifyRemoteUrl accepts archive links only and enforces the allow-list', { skip: hostReady ? false : 'dist/index.js not built yet' }, async t => {
  const [home, dispose] = tempDshHome('b12-url')
  t.after(dispose)
  const mod = await loadHost(home)
  const policy = { hosts: ['github.com', 'objects.githubusercontent.com'] }
  const ok = mod.classifyRemoteUrl('https://github.com/kliog/dsh-model-usage/releases/download/v0.3.0/local-dsh-model-usage-0.3.0.tgz', policy)
  if (ok.host !== 'github.com' || !ok.path.endsWith('.tgz')) throw new Error('release asset link must classify')
  const redirect = mod.classifyRemoteUrl('https://objects.githubusercontent.com/x/y.tgz', { ...policy, isRedirect: true })
  if (redirect.host !== 'objects.githubusercontent.com') throw new Error('redirect hop must classify')

  const expectRefusal = (url, code, p = policy) => {
    try {
      mod.classifyRemoteUrl(url, p)
    } catch (error) {
      if (error.code !== code) throw new Error(`expected ${code}, got ${error.code} for ${url}`)
      return
    }
    throw new Error(`expected ${code} for ${url}`)
  }
  expectRefusal('https://github.com/o/r', 'unsupported-form')
  expectRefusal('https://github.com/o/r/releases', 'unsupported-form')
  expectRefusal('https://github.com/o/r/archive/v0.3.0.tgz', 'unsupported-form')
  expectRefusal('http://github.com/kliog/dsh-model-usage/releases/download/v0.3.0/x.tgz', 'invalid-url')
  expectRefusal('https://example.com/x.tgz', 'invalid-url', policy)
  expectRefusal('https://github.com:8443/o/r/releases/download/v0.3.0/x.tgz', 'invalid-url')
  expectRefusal('https://user:pass@github.com/kliog/dsh-model-usage/releases/download/v0.3.0/x.tgz', 'invalid-url')
  expectRefusal('https://127.0.0.1/x.tgz', 'invalid-url')

  // --- 0.2.13: the release-asset shape is no longer enough; the repository itself is gated ---
  // Host + shape used to be the whole test. Now a github.com release asset whose owner/repo is
  // not in the effective allowlist is refused, so an archive hosted on someone else's repository
  // under a matching file name cannot reach the preview path at all.
  expectRefusal('https://github.com/someone/else/releases/download/v0.3.0/local-dsh-model-usage-0.3.0.tgz', 'repo-not-allowed')
  // The effective default is this project's repository only.
  const defaultOk = mod.classifyRemoteUrl('https://github.com/kliog/dsh-model-usage/releases/download/v0.3.0/local-dsh-model-usage-0.3.0.tgz', { hosts: ['github.com'] })
  if (defaultOk.host !== 'github.com') throw new Error('the default repo allowlist must accept this project')
  // A configured list SUBSTITUTES the default: it can add an exact entry and it must then drop
  // the built-in one — narrowing, never widening by prefix or wildcard.
  const substituted = { hosts: ['github.com'], repos: ['someone/else'] }
  const otherOk = mod.classifyRemoteUrl('https://github.com/someone/else/releases/download/v0.3.0/local-dsh-model-usage-0.3.0.tgz', substituted)
  if (otherOk.host !== 'github.com') throw new Error('an exact configured repo must be accepted')
  expectRefusal('https://github.com/kliog/dsh-model-usage/releases/download/v0.3.0/local-dsh-model-usage-0.3.0.tgz', 'repo-not-allowed', substituted)
  // A one-segment path is not a release-asset shape at all: the shape gate answers first, so the
  // repo gate is never reached. Recorded deliberately — the ORDER of the two refusals is part of
  // the contract, and an implementation that checked repos before shape would leak which
  // repositories are allow-listed through a different status code.
  expectRefusal('https://github.com/someone/releases/download/v0.3.0/local-dsh-model-usage-0.3.0.tgz', 'unsupported-form', substituted)
  // A redirect hop back into github.com is re-gated on the repo as well, not just on the host.
  expectRefusal('https://github.com/someone/else/releases/download/v0.3.0/local-dsh-model-usage-0.3.0.tgz', 'repo-not-allowed', { ...policy, isRedirect: true })
  // The asset redirect host GitHub actually answers with today joins the defaults.
  const assetHop = mod.classifyRemoteUrl('https://release-assets.githubusercontent.com/x/y.tgz', {
    hosts: ['github.com', 'objects.githubusercontent.com', 'release-assets.githubusercontent.com'], isRedirect: true,
  })
  if (assetHop.host !== 'release-assets.githubusercontent.com') throw new Error('the release asset redirect host must classify')
})

test('previewRemoteUpdate stages one verified archive and honours a pin', { skip: hostReady ? false : 'dist/index.js not built yet' }, async t => {
  const [home, dispose] = tempDshHome('b12-preview')
  t.after(dispose)
  const { dir, archive, bytes } = makeTarball()
  t.after(() => { execFileSync('rm', ['-rf', dir]) })
  const mod = await loadHost(home)
  const stagingDir = join(home, 'model-usage', 'remote')
  const sha256 = createHash('sha256').update(bytes).digest('hex')
  const policy = {
    enabled: true,
    hosts: ['github.com'],
    maxBytes: 16 * 1024 * 1024,
    timeoutMs: 5000,
    pins: {},
    proxyConfigured: false,
  }
  let requests = 0
  const transport = async () => { requests += 1; return { status: 200, headers: {}, body: bytes } }

  const result = await mod.previewRemoteUpdate(
    'https://github.com/kliog/dsh-model-usage/releases/download/v0.3.0/local-dsh-model-usage-0.3.0.tgz',
    '0.2.9',
    { policy, stagingDir, transport, resolveRecords: async () => [{ address: '140.82.112.3' }] },
  )
  if (requests !== 1) throw new Error(`expected one fetch, got ${requests}`)
  if (result.name !== PACKAGE_ID || result.version !== NEXT_VERSION) throw new Error('wrong staged identity')
  if (result.source.kind !== 'remote' || result.source.host !== 'github.com') throw new Error('wrong source provenance')
  if (result.archive.sha256 !== sha256 || result.archive.reused !== false) throw new Error('wrong archive digest metadata')
  if (!result.spec.startsWith('file:') || !result.spec.endsWith(result.archive.filename)) throw new Error('spec must be the staged file')
  if (!existsSync(archive)) throw new Error('fixture archive vanished')
  if (!existsSync(result.spec.slice('file:'.length))) throw new Error('staged archive is missing')

  const pinned = { ...policy, pins: { [NEXT_VERSION]: '0'.repeat(64) } }
  let refused = null
  try {
    await mod.previewRemoteUpdate(
      'https://github.com/kliog/dsh-model-usage/releases/download/v0.3.0/local-dsh-model-usage-0.3.0.tgz',
      '0.2.9',
      { policy: pinned, stagingDir: join(home, 'model-usage', 'remote-pinned'), transport, resolveRecords: async () => [{ address: '140.82.112.3' }] },
    )
  } catch (error) {
    refused = error
  }
  if (refused === null || refused.code !== 'digest-mismatch' || refused.status !== 422) {
    throw new Error(`pin mismatch must be 422 digest-mismatch, got ${refused?.code}`)
  }
  const pinnedDir = join(home, 'model-usage', 'remote-pinned')
  if (existsSync(pinnedDir) && readdirSync(pinnedDir).length !== 0) {
    throw new Error('a refused pinned archive must leave nothing staged')
  }
})
