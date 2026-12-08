/**
 * b6 — local-update integration (maintainer-owned; retained from 0.2.2).
 *
 * 0.2.7 keeps this whole preview + native-confirmation contract exactly as
 * 0.2.6 did, together with the read-only discovery route beside it; that new
 * route is covered by `b9-latest-local-update.test.mjs` (latest) and
 * `b10-local-update-versions.test.mjs` (versions), not here.
 *
 * Covers the confirmed Host preview + native pluginManager contract without
 * installing anything or starting a server:
 *  - POST-only, authenticated `/api/dsh-model-usage/local-update/preview`;
 *  - exact request `{ path }`, success `{ spec, name, version }`, bounded
 *    error mapping, no pkg-manager/install side effects;
 *  - package identity / declared bundle / newer-version checks;
 *  - ledger bytes unchanged by preview and by a simulated package replacement;
 *  - client preview fetch + controller confirming through mocked
 *    `installBundle(spec, { enabled, requestId, expected })`, with no
 *    optimistic success and no fake rollback.
 */
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { cpSync, existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import test from 'node:test'
import {
  DIST_CLIENT, DIST_HOST, evaluateClientBundle, expectOwnerRefusal, GUEST_PEER, loadHost,
  makeFakeCtx, materializeFactory, mockReq, mockRes, parseJson, tempDshHome, TMP_ROOT,
} from './helpers.mjs'
import { NEXT_VERSION, PACKAGE_VERSION } from './artifacts-paths.mjs'

const PACKAGE_ID = '@local/dsh-model-usage'
const PREVIEW_PATH = '/api/dsh-model-usage/local-update/preview'
const SUMMARY_PATH = '/api/dsh-model-usage/summary'
const hostReady = existsSync(DIST_HOST)
const clientReady = existsSync(DIST_CLIENT)
const ROOT = fileURLToPath(new URL('../..', import.meta.url))

let fixtureSeq = 0

/**
 * The preview route opens only an archive that sits in the version layout of a host-allowed
 * artifact root and is covered by that directory's SHA256SUMS.txt, so the fixtures are
 * staged that way. The root is declared through the deployment variable — the same host
 * fact the versions scan uses — and it lives under .cache/assembly/tmp, inside this repo.
 */
const ARTIFACT_ROOT = join(TMP_ROOT, 'b6-artifact-root')
mkdirSync(ARTIFACT_ROOT, { recursive: true })
process.env.DSH_MODEL_USAGE_ARTIFACT_ROOT = ARTIFACT_ROOT

/** Minimal same-package tarball written under .cache/assembly/tmp (never npm pack/install). */
function makeTarball({ name = PACKAGE_ID, version = NEXT_VERSION, bundle = true, ext = 'tgz' } = {}) {
  fixtureSeq += 1
  const dir = join(TMP_ROOT, `b6-tar-${process.pid}-${fixtureSeq}-${Math.random().toString(36).slice(2)}`)
  mkdirSync(join(dir, 'package'), { recursive: true })
  const manifest = {
    name,
    version,
    private: true,
    ...(bundle ? { dsh: { bundle: { patch: './cordis.patch.yml' } } } : {}),
  }
  writeFileSync(join(dir, 'package', 'package.json'), `${JSON.stringify(manifest, null, 2)}\n`)
  writeFileSync(join(dir, 'package', 'cordis.patch.yml'), '- insert:\n    - id: dsh-model-usage\n')
  const staged = join(dir, `local-dsh-model-usage-${version}.${ext}`)
  execFileSync('tar', ['-czf', staged, '-C', dir, 'package'])
  if (ext !== 'tgz') return { dir, archive: staged }
  // Publish it where the host would list it: <root>/v<version>/<exact name> + SHA256SUMS.txt.
  const versionDir = join(ARTIFACT_ROOT, `v${version}`)
  mkdirSync(versionDir, { recursive: true })
  const archiveName = `local-dsh-model-usage-${version}.tgz`
  const archive = join(versionDir, archiveName)
  renameSync(staged, archive)
  const digest = createHash('sha256').update(readFileSync(archive)).digest('hex')
  writeFileSync(join(versionDir, 'SHA256SUMS.txt'), `${digest}  ${archiveName}\n`)
  return { dir, archive, versionDir }
}

function makePreviewReq(body, { method = 'POST', headers = {}, onRead } = {}) {
  const text = body === undefined ? '' : typeof body === 'string' ? body : JSON.stringify(body)
  return {
    method,
    url: PREVIEW_PATH,
    headers: { host: '127.0.0.1:3080', 'content-type': 'application/json', ...headers },
    async *[Symbol.asyncIterator]() {
      onRead?.()
      if (text.length > 0) yield Buffer.from(text)
    },
  }
}

function routeFor(ctx, path) {
  return ctx.__routes.find(route => route?.path === path && typeof route.handler === 'function')
}

async function callPreview(handler, body, options) {
  const res = mockRes()
  await handler(makePreviewReq(body, options), res)
  return res
}

async function queryTotal(handler) {
  const res = mockRes()
  await handler(mockReq('GET', `${SUMMARY_PATH}?period=total&tz=UTC`), res)
  if (res.statusCode !== 200) throw new Error(`summary ${res.statusCode}: ${String(res.body)}`)
  return parseJson(res)
}

function ledgerBytes(home) {
  return {
    usage: readFileSync(join(home, 'model-usage', 'usage.jsonl'), 'utf8'),
    state: readFileSync(join(home, 'model-usage', 'state.json'), 'utf8'),
  }
}

function seedLedger(home) {
  mkdirSync(join(home, 'model-usage'), { recursive: true })
  writeFileSync(join(home, 'model-usage', 'state.json'), `${JSON.stringify({ v: 1, enabledAt: '2026-01-01T00:00:00.000Z' }, null, 2)}\n`)
  writeFileSync(join(home, 'model-usage', 'usage.jsonl'), [
    { v: 1, at: '2026-11-01T00:00:00.000Z', provider: 'deepseek', model: 'deepseek-chat', status: 'usage', usage: { inputTokens: 100, outputTokens: 50, cacheReadTokens: 40, cacheWriteTokens: 10 } },
    { v: 1, at: '2026-11-02T00:00:00.000Z', provider: 'deepseek', model: 'deepseek-reasoner', status: 'unknown', reason: 'missing-usage' },
  ].map(row => `${JSON.stringify(row)}\n`).join(''))
}

test('b6 docs/contract pins the authenticated preview and native RPC', () => {
  const docs = ['README.md', 'README.zh.md', 'docs/DETAIL.md', 'docs/LOCAL-UPDATE.md']
    .map(name => readFileSync(join(ROOT, name), 'utf8')).join('\n')
  for (const needle of [
    'POST /api/dsh-model-usage/local-update/preview',
    '{ path }',
    'installBundle(spec',
    'expected: { name',
    "enabled: true",
    'requestId',
    'No atomic-rollback',
    'No immediate-HMR',
  ]) {
    if (!docs.includes(needle)) throw new Error(`contract documentation is missing: ${needle}`)
  }
})

test('host preview: POST-only, auth-first, exact success/error contract, no side effects', { skip: hostReady ? false : 'dist/index.js not built yet' }, async t => {
  const { archive, dir } = makeTarball()
  t.after(() => execFileSync('rm', ['-rf', dir]))
  const [home, dispose] = tempDshHome('b6-preview')
  t.after(dispose)
  seedLedger(home)
  const mod = await loadHost(home)
  const ctx = makeFakeCtx()
  await mod.apply(ctx, {})
  const route = routeFor(ctx, PREVIEW_PATH)
  if (route === undefined) throw new Error('preview route is not registered')
  if (route.kind !== 'exact') throw new Error(`preview route must be exact, got ${route.kind}`)

  const before = ledgerBytes(home)
  const success = await callPreview(route.handler, { path: archive })
  if (success.statusCode !== 200) throw new Error(`preview: ${success.statusCode} ${String(success.body)}`)
  if ((success.headers['cache-control'] ?? '') !== 'no-store') throw new Error('preview must be no-store')
  const preview = parseJson(success)
  if (preview.name !== PACKAGE_ID) throw new Error(`preview name: ${preview.name}`)
  if (preview.version !== NEXT_VERSION) throw new Error(`preview version: ${preview.version}`)
  if (preview.spec !== `file:${archive}`) throw new Error(`preview spec: ${preview.spec}`)
  if ('ok' in preview) throw new Error('preview success must not invent an `ok` envelope')
  if (JSON.stringify(ledgerBytes(home)) !== JSON.stringify(before)) throw new Error('preview changed the ledger')

  const method = await callPreview(route.handler, { path: archive }, { method: 'GET' })
  if (method.statusCode !== 405 || String(method.headers.allow ?? '') !== 'POST') {
    throw new Error(`GET must be 405 Allow: POST, got ${method.statusCode}/${method.headers.allow}`)
  }

  for (const [label, headers, status, code] of [
    ['non-json', { 'content-type': 'text/plain' }, 415, 'unsupported-media-type'],
  ]) {
    const res = await callPreview(route.handler, { path: archive }, { headers })
    if (res.statusCode !== status || parseJson(res).error !== code) {
      throw new Error(`${label}: ${res.statusCode} ${String(res.body)}`)
    }
  }

  for (const [label, body, status, code] of [
    ['extra field', { path: archive, extra: 1 }, 400, 'invalid-request'],
    ['relative path', { path: 'local.tgz' }, 400, 'invalid-path'],
    ['wrong extension', { path: '/tmp/x.zip' }, 400, 'invalid-path'],
    // Right layout, absent bytes: the boundary passes and the open reports the miss.
    ['missing', { path: join(ARTIFACT_ROOT, 'v9.9.7', 'local-dsh-model-usage-9.9.7.tgz') }, 404, 'not-found'],
    // Inside the root but not in the layout: refused without opening anything.
    ['loose archive in the root', { path: join(ARTIFACT_ROOT, `loose-${NEXT_VERSION}.tgz`) }, 403, 'path-not-allowed'],
  ]) {
    const res = await callPreview(route.handler, body)
    if (res.statusCode !== status || parseJson(res).error !== code) {
      throw new Error(`${label}: ${res.statusCode} ${String(res.body)}`)
    }
  }

  const wrongPackage = makeTarball({ name: '@local/other', version: '0.2.3' })
  t.after(() => execFileSync('rm', ['-rf', wrongPackage.dir]))
  let res = await callPreview(route.handler, { path: wrongPackage.archive })
  if (res.statusCode !== 422 || parseJson(res).error !== 'wrong-package') {
    throw new Error(`wrong package: ${res.statusCode} ${String(res.body)}`)
  }

  const notBundle = makeTarball({ bundle: false })
  t.after(() => execFileSync('rm', ['-rf', notBundle.dir]))
  res = await callPreview(route.handler, { path: notBundle.archive })
  if (res.statusCode !== 422 || parseJson(res).error !== 'not-bundle') {
    throw new Error(`not-bundle: ${res.statusCode} ${String(res.body)}`)
  }

  const notNewer = makeTarball({ version: PACKAGE_VERSION })
  t.after(() => execFileSync('rm', ['-rf', notNewer.dir]))
  res = await callPreview(route.handler, { path: notNewer.archive })
  if (res.statusCode !== 422 || parseJson(res).error !== 'not-newer') {
    throw new Error(`not-newer (${PACKAGE_VERSION} is not newer than the running ${PACKAGE_VERSION}): ${res.statusCode} ${String(res.body)}`)
  }

  // Auth runs before the body: the iterator must not be read on a refusal. 0.2.14 moves the
  // unauthenticated case to the carrier (a `required` route is never invoked without an admitted
  // peer, and the carrier answers 503), while the handler still owes a fail-closed 403 for a
  // missing peer and for a non-owner principal. All three must cost zero body reads.
  {
    const unadmitted = makeFakeCtx({ peer: 'none' })
    await mod.apply(unadmitted, {})
    let carrierReads = 0
    const carrierRes = mockRes()
    await routeFor(unadmitted, PREVIEW_PATH).handler(
      makePreviewReq({ path: archive }, { onRead: () => { carrierReads += 1 } }), carrierRes)
    if (carrierRes.statusCode !== 503) throw new Error(`unadmitted preview: ${carrierRes.statusCode}`)
    if (carrierReads !== 0) throw new Error('an unadmitted preview read the request body')

    const fencedCtx = makeFakeCtx()
    await mod.apply(fencedCtx, {})
    const fencedRoute = routeFor(fencedCtx, PREVIEW_PATH)
    for (const [label, peer] of [['missing peer', undefined], ['non-owner principal', GUEST_PEER]]) {
      let reads = 0
      const gatedRes = mockRes()
      await fencedRoute.rawHandler(makePreviewReq({ path: archive }, { onRead: () => { reads += 1 } }), gatedRes, peer)
      expectOwnerRefusal(gatedRes, `preview ${label}`)
      if (reads !== 0) throw new Error(`preview ${label} read the request body`)
    }
  }

  // The 0.2.3 target itself is accepted when the running version is 0.2.2.
  const target023 = makeTarball({ version: '0.2.3' })
  t.after(() => execFileSync('rm', ['-rf', target023.dir]))
  const target = await mod.previewLocalUpdate?.(target023.archive, '0.2.2')
  if (target?.version !== '0.2.3' || target?.spec !== `file:${target023.archive}`) {
    throw new Error(`direct 0.2.2 -> 0.2.3 preview failed: ${JSON.stringify(target)}`)
  }
})

test('package replacement preserves the usage ledger byte-for-byte', { skip: hostReady ? false : 'dist/index.js not built yet' }, async t => {
  const [home, dispose] = tempDshHome('b6-ledger')
  t.after(dispose)
  seedLedger(home)
  const before = ledgerBytes(home)

  const mod = await loadHost(home)
  const ctx = makeFakeCtx()
  await mod.apply(ctx, {})
  const beforeSummary = await queryTotal(routeFor(ctx, SUMMARY_PATH).handler)

  // Simulate replacing the package files: a copied tree at the next version, same
  // DSH_HOME, re-imported. No profile install, no service, no ledger write.
  const updatedRoot = join(TMP_ROOT, `b6-updated-package-${process.pid}-${Math.random().toString(36).slice(2)}`)
  mkdirSync(updatedRoot, { recursive: true })
  cpSync(join(ROOT, 'dist'), join(updatedRoot, 'dist'), { recursive: true })
  const manifest = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8'))
  writeFileSync(join(updatedRoot, 'package.json'), `${JSON.stringify({ ...manifest, version: NEXT_VERSION }, null, 2)}\n`)
  t.after(() => execFileSync('rm', ['-rf', updatedRoot]))

  process.env.DSH_HOME = home
  const updatedMod = await import(`${pathToFileURL(join(updatedRoot, 'dist/index.js')).href}?instance=b6-updated`)
  const updatedCtx = makeFakeCtx()
  await updatedMod.apply(updatedCtx, {})
  const afterSummary = await queryTotal(routeFor(updatedCtx, SUMMARY_PATH).handler)

  if (JSON.stringify(afterSummary.totals) !== JSON.stringify(beforeSummary.totals)) {
    throw new Error(`totals changed across package replacement: ${JSON.stringify(beforeSummary.totals)} -> ${JSON.stringify(afterSummary.totals)}`)
  }
  if (JSON.stringify(afterSummary.rows) !== JSON.stringify(beforeSummary.rows)) {
    throw new Error('rows changed across package replacement')
  }
  if (JSON.stringify(ledgerBytes(home)) !== JSON.stringify(before)) {
    throw new Error('ledger bytes changed across package replacement')
  }
})

test('client preview + mocked native installBundle: exact identity, explicit confirmation, no optimistic success', { skip: clientReady ? false : 'dist/client.js not built yet' }, async () => {
  const { registrations } = await evaluateClientBundle(DIST_CLIENT)
  if (registrations.length !== 1) throw new Error(`client registrations: ${registrations.length}`)
  const { exports } = materializeFactory(registrations[0])
  const T = exports.__test
  for (const name of ['previewLocalUpdate', 'createLocalUpdateController', 'createLocalUpdateFace']) {
    if (typeof T?.[name] !== 'function') throw new Error(`client __test.${name} is missing`)
  }

  // Preview fetch: POST {path}, exact endpoint, no upload.
  const fetchCalls = []
  const okPreview = await T.previewLocalUpdate(`/tmp/local-dsh-model-usage-${NEXT_VERSION}.tgz`, async (url, init) => {
    fetchCalls.push({ url, init })
    return {
      ok: true,
      status: 200,
      text: async () => JSON.stringify({ spec: `file:/tmp/local-dsh-model-usage-${NEXT_VERSION}.tgz`, name: PACKAGE_ID, version: NEXT_VERSION }),
    }
  })
  if (fetchCalls.length !== 1) throw new Error(`preview fetch calls: ${fetchCalls.length}`)
  if (fetchCalls[0].url !== '/api/dsh-model-usage/local-update/preview') throw new Error(`preview URL: ${fetchCalls[0].url}`)
  if (fetchCalls[0].init.method !== 'POST') throw new Error('preview must be POST')
  if (fetchCalls[0].init.headers['content-type'] !== 'application/json') throw new Error('preview content-type')
  if (fetchCalls[0].init.body !== JSON.stringify({ path: `/tmp/local-dsh-model-usage-${NEXT_VERSION}.tgz` })) {
    throw new Error(`preview body: ${fetchCalls[0].init.body}`)
  }
  if (okPreview.name !== PACKAGE_ID || okPreview.version !== NEXT_VERSION || okPreview.spec !== `file:/tmp/local-dsh-model-usage-${NEXT_VERSION}.tgz`) {
    throw new Error(`preview result: ${JSON.stringify(okPreview)}`)
  }

  // Bounded Host error mapping: only a safe code survives.
  await assertRejectsCode(() => T.previewLocalUpdate('/tmp/x.tgz', async () => ({
    ok: false, status: 422, text: async () => JSON.stringify({ error: 'wrong-package', message: 'x' }),
  })), 'wrong-package')
  await assertRejectsCode(() => T.previewLocalUpdate('/tmp/x.tgz', async () => ({
    ok: false, status: 401, text: async () => '',
  })), 'unauthorized')

  // Controller: preview -> explicit confirm -> official applied result.
  const installCalls = []
  let resolveInstall
  const manager = {
    installBundle(spec, options) {
      installCalls.push({ spec, options })
      return new Promise((resolve) => { resolveInstall = resolve })
    },
    waitForInstall: async () => ({ ok: true, value: null }),
    cancelInstall: async () => ({ ok: true, value: { status: 'cancelled' } }),
  }
  const face = {
    remote: { pluginManager: manager },
    available: () => true,
    subscribe: () => () => {},
    preview: async () => okPreview,
    openPlugins: () => {},
  }
  const controller = T.createLocalUpdateController(face, { requestId: () => 'req-b6-1' })
  controller.setPath(`/tmp/local-dsh-model-usage-${NEXT_VERSION}.tgz`)
  if (controller.getState().phase !== 'editing') throw new Error('path edit must not preview automatically')
  await controller.preview()
  if (controller.getState().phase !== 'confirm') throw new Error(`after preview: ${controller.getState().phase}`)
  if (installCalls.length !== 0) throw new Error('preview invoked installBundle')
  const confirming = controller.confirm()
  if (controller.getState().phase !== 'installing') throw new Error('confirm must enter installing before the official result')
  if (controller.getState().result !== null) throw new Error('confirm showed a result before the RPC settled')
  if (installCalls.length !== 1) throw new Error(`installBundle calls after confirm: ${installCalls.length}`)
  const call = installCalls[0]
  if (call.spec !== okPreview.spec) throw new Error(`install spec: ${call.spec}`)
  if (call.options.enabled !== true) throw new Error('installBundle must enable the bundle')
  if (call.options.requestId !== 'req-b6-1') throw new Error(`requestId: ${call.options.requestId}`)
  if (call.options.expected?.name !== PACKAGE_ID || call.options.expected?.version !== NEXT_VERSION) {
    throw new Error(`expected identity: ${JSON.stringify(call.options.expected)}`)
  }
  resolveInstall({ ok: true, value: { application: 'applied', version: NEXT_VERSION, bundle: PACKAGE_ID, stage: 'install' } })
  await confirming
  if (controller.getState().phase !== 'done' || controller.getState().result?.application !== 'applied') {
    throw new Error(`official result not applied: ${JSON.stringify(controller.getState())}`)
  }

  // A failed official result is failed; no fabricated rollback.
  const failedFace = {
    ...face,
    remote: { pluginManager: {
      installBundle: async () => ({ ok: true, value: { application: 'failed', stage: 'enable', error: { code: 'enable-failed' }, packageResult: { logPath: '/tmp/install.log' } } }),
      waitForInstall: async () => ({ ok: true, value: null }),
    } },
  }
  const failed = T.createLocalUpdateController(failedFace)
  failed.setPath('/tmp/x.tgz')
  await failed.preview()
  await failed.confirm()
  if (failed.getState().phase !== 'failed' || failed.getState().error?.code !== 'enable-failed') {
    throw new Error(`failed result mapping: ${JSON.stringify(failed.getState())}`)
  }
  if (failed.getState().logPath !== '/tmp/install.log') throw new Error('failure log path missing')

  // A native pre-refusal (`already-installed`) is surfaced as an official
  // failure; it must not be hidden behind waitForInstall/unknown or retried by
  // a custom remove/install workaround.
  let waited = 0
  const alreadyFace = {
    ...face,
    remote: { pluginManager: {
      installBundle: async () => ({ ok: false, error: { code: 'already-installed', message: 'same saved spec' } }),
      waitForInstall: async () => { waited += 1; return { ok: true, value: null } },
    } },
  }
  const already = T.createLocalUpdateController(alreadyFace)
  already.setPath('/tmp/x.tgz')
  await already.preview()
  await already.confirm()
  if (already.getState().phase !== 'failed' || already.getState().error?.code !== 'already-installed') {
    throw new Error(`already-installed mapping: ${JSON.stringify(already.getState())}`)
  }
  if (waited !== 0) throw new Error('already-installed must not call waitForInstall')
  if (already.getState().note === 'unknown') throw new Error('already-installed must not be reported unknown')

  // A genuinely lost result (carrier failure + waitForInstall null) is unknown.
  const lostFace = {
    ...face,
    remote: { pluginManager: {
      installBundle: async () => ({ ok: false, error: { code: 'gateway', message: 'lost' } }),
      waitForInstall: async () => ({ ok: true, value: null }),
    } },
  }
  const lost = T.createLocalUpdateController(lostFace)
  lost.setPath('/tmp/x.tgz')
  await lost.preview()
  await lost.confirm()
  if (lost.getState().phase !== 'unknown') throw new Error(`lost result must be unknown: ${lost.getState().phase}`)

  // Double confirm must call installBundle exactly once.
  let release
  const onceCalls = []
  const onceFace = {
    ...face,
    remote: { pluginManager: {
      installBundle: (spec, options) => new Promise((resolve) => { onceCalls.push({ spec, options }); release = resolve }),
    } },
  }
  const once = T.createLocalUpdateController(onceFace, { requestId: () => 'req-b6-2' })
  once.setPath('/tmp/x.tgz')
  await once.preview()
  const first = once.confirm()
  const second = once.confirm()
  if (onceCalls.length !== 1) throw new Error(`double confirm calls: ${onceCalls.length}`)
  release({ ok: true, value: { application: 'cancelled', stage: 'install' } })
  await Promise.all([first, second])
  if (once.getState().phase !== 'cancelled') throw new Error(`cancelled mapping: ${once.getState().phase}`)

  // Manager missing: preview still works, confirm reports manager-unavailable.
  const missing = T.createLocalUpdateController({ ...face, remote: null })
  missing.setPath('/tmp/x.tgz')
  await missing.preview()
  await missing.confirm()
  if (missing.getState().phase !== 'failed' || missing.getState().error?.code !== 'manager-unavailable') {
    throw new Error(`manager-missing mapping: ${JSON.stringify(missing.getState())}`)
  }
})

async function assertRejectsCode(fn, code) {
  try {
    await fn()
  } catch (error) {
    if (error?.code !== code) throw new Error(`rejected with ${error?.code}, expected ${code}`)
    return
  }
  throw new Error(`expected rejection ${code}`)
}
