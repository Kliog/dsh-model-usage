/**
 * Source: 0.2.8 host contract (month-segment / week grain).
 * Plugin wiring tests against a fake Cordis context: listener registration
 * shape, route registration, the authentication fence order, method and
 * parameter validation, and an end-to-end dispatch -> ledger -> summary read.
 *
 * @module usage-host/test/host/plugin
 */

import assert from 'node:assert/strict'
import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'

import { LOCAL_UPDATE_LATEST_PATH, LOCAL_UPDATE_METADATA_PATH, LOCAL_UPDATE_PREVIEW_PATH, LOCAL_UPDATE_VERSIONS_PATH, REMOTE_UPDATE_PREVIEW_PATH, REMOTE_UPDATE_STATUS_PATH, REMOTE_RELEASES_PATH, REMOTE_RELEASE_PREVIEW_PATH, SUMMARY_PATH, apply, defaultDataDir, inject, name } from '../../src/host/index.js'

import { REFUSALS, RouteFakeCtx, FakeRes, assertFenceRefused } from './route-harness.js'

// The shared 0.2.14 carrier adapter: `auth: 'required'` means the WebServer runs the
// Host/Origin trust fence and the authentication providers BEFORE dispatch and hands the
// resulting Peer to the handler as its third argument, so the fake carries a Peer and nothing
// else — no `connection` service, because a plugin that asked the host to re-admit an
// already-admitted request would be making a second trust decision the carrier owns.
const FakeCtx = RouteFakeCtx

function fakeReq({ method = 'GET', url = SUMMARY_PATH, headers = {} } = {}) {
  return { method, url, headers }
}

/** Select one registered exact route by path. */
function routeFor(ctx, path) {
  const route = ctx.routes.find(candidate => candidate.path === path)
  assert.ok(route !== undefined, `route ${path} not registered`)
  return route
}

/** Activate the plugin over a temporary data directory. */
async function activated(overrides = {}) {
  const dataDir = await mkdtemp(join(tmpdir(), 'dsh-model-usage-plugin-'))
  const ctx = new FakeCtx(overrides)
  await apply(ctx, { dataDir })
  return { ctx, dataDir }
}

test('apply registers an appended global llm/stream listener and nine exact routes', async () => {
  const { ctx, dataDir } = await activated()
  try {
    assert.equal(name, 'model-usage')
    // The plugin joins only the HTTP carrier: no authentication surface at all, so there
    // is nothing left for a route to ask for a second trust decision.
    assert.deepEqual(inject, ['webServer'])
    assert.equal(ctx.events.length, 1)
    assert.equal(ctx.events[0].event, 'llm/stream')
    assert.deepEqual(ctx.events[0].options, { global: true })
    // Appended, not prepended: innermost, closest to the adapter dispatch.
    assert.equal(ctx.events[0].options.prepend, undefined)
    assert.equal(ctx.routes.length, 9)
    // The exact registered set, so a tenth route can never slip in quietly.
    assert.deepEqual(
      [...ctx.routes.map(route => route.path)].sort(),
      [
        LOCAL_UPDATE_LATEST_PATH, LOCAL_UPDATE_METADATA_PATH, LOCAL_UPDATE_PREVIEW_PATH,
        LOCAL_UPDATE_VERSIONS_PATH, REMOTE_UPDATE_PREVIEW_PATH, REMOTE_UPDATE_STATUS_PATH, REMOTE_RELEASES_PATH, REMOTE_RELEASE_PREVIEW_PATH, SUMMARY_PATH,
      ].sort(),
    )
    for (const path of [
      SUMMARY_PATH, LOCAL_UPDATE_PREVIEW_PATH, LOCAL_UPDATE_LATEST_PATH,
      LOCAL_UPDATE_METADATA_PATH, LOCAL_UPDATE_VERSIONS_PATH,
      REMOTE_UPDATE_PREVIEW_PATH, REMOTE_UPDATE_STATUS_PATH, REMOTE_RELEASES_PATH, REMOTE_RELEASE_PREVIEW_PATH,
    ]) {
      assert.equal(routeFor(ctx, path).kind, 'exact')
      // Every route is carrier-admitted before its handler runs. An omitted auth would
      // default to required on this runtime but is asserted explicitly: a future
      // 'anonymous' or a policy selector would quietly create an unauthenticated form.
      assert.equal(routeFor(ctx, path).auth, 'required', `${path} must declare auth: 'required'`)
      assert.equal(typeof routeFor(ctx, path).handler, 'function')
      // A handler that dropped the third parameter could never see its Peer.
      assert.ok(routeFor(ctx, path).handler.length >= 3, `${path} handler must take the Peer`)
    }
    // state.json exists after activation: the attach instant is pinned.
    const state = JSON.parse(await readFile(join(dataDir, 'state.json'), 'utf8'))
    assert.ok(Number.isFinite(Date.parse(state.enabledAt)))
  } finally {
    await rm(dataDir, { recursive: true, force: true })
  }
})

test('listener observes a dispatch end-to-end into the ledger', async () => {
  const { ctx, dataDir } = await activated()
  try {
    const listener = ctx.events[0].listener
    const wrapped = listener(
      { provider: 'deepseek', model: 'deepseek-chat', messages: [] },
      () => (async function* () {
        yield { type: 'text-delta', index: 0, text: 'hello' }
        yield { type: 'usage', usage: { inputTokens: 12, outputTokens: 8, cacheReadTokens: 4, cacheWriteTokens: 1 } }
        yield { type: 'finish', reason: { kind: 'stop' } }
      })(),
    )
    const seen = []
    for await (const chunk of wrapped) seen.push(chunk)
    assert.equal(seen.length, 3)
    // Read the summary through the route handler.
    const res = new FakeRes()
    await ctx.dispatch(SUMMARY_PATH, fakeReq({ url: `${SUMMARY_PATH}?period=total&tz=Asia/Shanghai` }), res)
    assert.equal(res.statusCode, 200)
    const body = JSON.parse(res.body)
    assert.deepEqual(Object.keys(body), ['period', 'tz', 'enabledAt', 'generatedAt', 'totals', 'rows'])
    assert.equal(body.period, 'total')
    assert.equal(body.tz, 'Asia/Shanghai')
    assert.equal(body.totals.requests, 1)
    assert.equal(body.totals.unknownRequests, 0)
    assert.equal(body.totals.uncachedInputTokens, 12)
    assert.equal(body.totals.cacheReadTokens, 4)
    assert.equal(body.totals.cacheWriteTokens, 1)
    assert.equal(body.totals.outputTokens, 8)
    assert.equal(body.totals.totalTokens, 25)
    assert.equal(body.rows[0].provider, 'deepseek')
    assert.equal(body.rows[0].model, 'deepseek-chat')
  } finally {
    await rm(dataDir, { recursive: true, force: true })
  }
})

test('a caller that is not the admitted owner is refused before any other route logic', async () => {
  // 401 and 503 belong to the carrier's admission: by the time a handler of this plugin
  // runs, the request is already authenticated, so the only thing left to refuse is wrong
  // provenance — always 403, always with this body, and always FIRST. Each probe below
  // would otherwise answer 405 / 400 / 410, so a 403 proves the fence ran before the
  // method check, before parameter validation, and before any body, file or socket.
  for (const { label, peer } of REFUSALS) {
    const { ctx, dataDir } = await activated({ peer })
    try {
      const probes = [
        { path: SUMMARY_PATH, req: fakeReq({ method: 'POST' }), otherwise: '405' },
        { path: SUMMARY_PATH, req: fakeReq({ url: `${SUMMARY_PATH}?period=year&tz=UTC` }), otherwise: '400' },
        { path: LOCAL_UPDATE_LATEST_PATH, req: fakeReq({ url: LOCAL_UPDATE_LATEST_PATH }), otherwise: '410' },
        { path: LOCAL_UPDATE_VERSIONS_PATH, req: fakeReq({ url: LOCAL_UPDATE_VERSIONS_PATH }), otherwise: '400 dir-required' },
        { path: LOCAL_UPDATE_METADATA_PATH, req: fakeReq({ url: LOCAL_UPDATE_METADATA_PATH }), otherwise: '200 metadata' },
        { path: LOCAL_UPDATE_PREVIEW_PATH, req: fakeReq({ method: 'POST', url: LOCAL_UPDATE_PREVIEW_PATH }), otherwise: '415/400 body' },
        { path: REMOTE_UPDATE_STATUS_PATH, req: fakeReq({ url: REMOTE_UPDATE_STATUS_PATH }), otherwise: '200 status' },
        { path: REMOTE_UPDATE_PREVIEW_PATH, req: fakeReq({ method: 'POST', url: REMOTE_UPDATE_PREVIEW_PATH }), otherwise: '400/503' },
        { path: REMOTE_RELEASES_PATH, req: fakeReq({ method: 'POST', url: REMOTE_RELEASES_PATH }), otherwise: '400/503' },
        { path: REMOTE_RELEASE_PREVIEW_PATH, req: fakeReq({ method: 'POST', url: REMOTE_RELEASE_PREVIEW_PATH }), otherwise: '400/503' },
      ]
      for (const probe of probes) {
        const res = new FakeRes()
        await ctx.dispatch(probe.path, probe.req, res)
        assert.equal(res.statusCode, 403, `${label}: ${probe.path} must refuse (would be ${probe.otherwise})`)
        assert.equal(res.ended, true)
        assert.deepEqual(JSON.parse(res.body), { error: 'forbidden', message: 'owner access required' })
        // No route answers a refusal with a body the caller could steer, and none leaves a
        // half-written response: exactly one JSON document, no-store.
        assert.equal(res.headers.get('Cache-Control'), 'no-store')
      }
    } finally {
      await rm(dataDir, { recursive: true, force: true })
    }
  }
})

test('an owner Peer is served, and only an owner Peer is served', async () => {
  const { ctx, dataDir } = await activated()
  try {
    const res = new FakeRes()
    await ctx.dispatch(SUMMARY_PATH, fakeReq(), res)
    assert.equal(res.statusCode, 200)
    // The retirement answer and the fence are distinct: the owner still gets 410 here,
    // so the fence did not become the reason this route stopped working.
    const retired = new FakeRes()
    await ctx.dispatch(LOCAL_UPDATE_LATEST_PATH, fakeReq({ url: LOCAL_UPDATE_LATEST_PATH }), retired)
    assert.equal(retired.statusCode, 410)
  } finally {
    await rm(dataDir, { recursive: true, force: true })
  }
})

test('non-GET answers 405 with Allow; bad period and bad tz answer 400', async () => {
  const { ctx, dataDir } = await activated()
  try {
    const methodRes = new FakeRes()
    await ctx.dispatch(SUMMARY_PATH, fakeReq({ method: 'POST' }), methodRes)
    assert.equal(methodRes.statusCode, 405)
    assert.equal(methodRes.headers.get('Allow'), 'GET')
    const periodRes = new FakeRes()
    await ctx.dispatch(SUMMARY_PATH, fakeReq({ url: `${SUMMARY_PATH}?period=year&tz=UTC` }), periodRes)
    assert.equal(periodRes.statusCode, 400)
    const tzRes = new FakeRes()
    await ctx.dispatch(SUMMARY_PATH, fakeReq({ url: `${SUMMARY_PATH}?period=total&tz=Nowhere/Bad` }), tzRes)
    assert.equal(tzRes.statusCode, 400)
    const atRes = new FakeRes()
    await ctx.dispatch(SUMMARY_PATH, fakeReq({ url: `${SUMMARY_PATH}?period=total&tz=UTC&at=not-a-time` }), atRes)
    assert.equal(atRes.statusCode, 400)
  } finally {
    await rm(dataDir, { recursive: true, force: true })
  }
})

test('summary defaults: missing period -> total, missing tz -> host zone, tz echoed', async () => {
  const { ctx, dataDir } = await activated()
  try {
    const res = new FakeRes()
    await ctx.dispatch(SUMMARY_PATH, fakeReq(), res)
    assert.equal(res.statusCode, 200)
    const body = JSON.parse(res.body)
    assert.equal(body.period, 'total')
    assert.equal(typeof body.tz, 'string')
    assert.ok(body.tz.length > 0)
    assert.deepEqual(body.totals, {
      requests: 0,
      unknownRequests: 0,
      uncachedInputTokens: 0,
      cacheReadTokens: 0,
      cacheWriteTokens: 0,
      outputTokens: 0,
      totalTokens: 0,
    })
    assert.equal(body.rows.length, 0)
    assert.equal(res.headers.get('Cache-Control'), 'no-store')
    assert.match(res.headers.get('Content-Type'), /^application\/json/)
  } finally {
    await rm(dataDir, { recursive: true, force: true })
  }
})

test('defaultDataDir honors $DSH_HOME and ignores blank values', () => {
  assert.equal(defaultDataDir({ DSH_HOME: '/tmp/custom-home' }), join('/tmp/custom-home', 'model-usage'))
  const fallback = defaultDataDir({ DSH_HOME: '   ' })
  assert.ok(fallback.endsWith(join('.dsh', 'model-usage')))
  const empty = defaultDataDir({})
  assert.ok(empty.endsWith(join('.dsh', 'model-usage')))
})

test('apply honors config.dataDir override', async () => {
  const dataDir = await mkdtemp(join(tmpdir(), 'dsh-model-usage-override-'))
  const ctx = new FakeCtx()
  await apply(ctx, { dataDir })
  try {
    const state = JSON.parse(await readFile(join(dataDir, 'state.json'), 'utf8'))
    assert.ok(Number.isFinite(Date.parse(state.enabledAt)))
  } finally {
    await rm(dataDir, { recursive: true, force: true })
  }
})
