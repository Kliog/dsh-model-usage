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

import { LOCAL_UPDATE_LATEST_PATH, LOCAL_UPDATE_METADATA_PATH, LOCAL_UPDATE_PREVIEW_PATH, LOCAL_UPDATE_VERSIONS_PATH, REMOTE_UPDATE_PREVIEW_PATH, REMOTE_UPDATE_STATUS_PATH, SUMMARY_PATH, apply, defaultDataDir } from '../../src/host/index.js'

/** Minimal fake of the Cordis context surface this plugin touches. */
class FakeCtx {
  constructor({ rejection = undefined } = {}) {
    this.events = []
    this.effects = []
    this.routes = []
    this.warnings = []
    this.rejection = rejection
    this.logger = { warn: (message) => this.warnings.push(message) }
    this.connection = {
      requestRejection: () => this.rejection,
    }
    this.webServer = {
      register: (route) => {
        this.routes.push(route)
        return () => {
          const index = this.routes.indexOf(route)
          if (index >= 0) this.routes.splice(index, 1)
        }
      },
    }
  }

  on(event, listener, options) {
    this.events.push({ event, listener, options })
    return () => {}
  }

  effect(factory, label) {
    this.effects.push({ factory, label, disposer: factory() })
    return () => {}
  }
}

/** Minimal fake of node:http ServerResponse. */
class FakeRes {
  constructor() {
    this.statusCode = 200
    this.headers = new Map()
    this.body = undefined
    this.ended = false
  }

  setHeader(name, value) {
    this.headers.set(name, value)
  }

  end(payload) {
    this.body = payload
    this.ended = true
  }
}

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

test('apply registers an appended global llm/stream listener and seven exact routes', async () => {
  const { ctx, dataDir } = await activated()
  try {
    assert.equal(ctx.events.length, 1)
    assert.equal(ctx.events[0].event, 'llm/stream')
    assert.deepEqual(ctx.events[0].options, { global: true })
    // Appended, not prepended: innermost, closest to the adapter dispatch.
    assert.equal(ctx.events[0].options.prepend, undefined)
    assert.equal(ctx.routes.length, 7)
    // The exact registered set, so a seventh route can never slip in quietly.
    assert.deepEqual(
      [...ctx.routes.map(route => route.path)].sort(),
      [
        LOCAL_UPDATE_LATEST_PATH, LOCAL_UPDATE_METADATA_PATH, LOCAL_UPDATE_PREVIEW_PATH,
        LOCAL_UPDATE_VERSIONS_PATH, REMOTE_UPDATE_PREVIEW_PATH, REMOTE_UPDATE_STATUS_PATH, SUMMARY_PATH,
      ].sort(),
    )
    for (const path of [
      SUMMARY_PATH, LOCAL_UPDATE_PREVIEW_PATH, LOCAL_UPDATE_LATEST_PATH,
      LOCAL_UPDATE_METADATA_PATH, LOCAL_UPDATE_VERSIONS_PATH,
      REMOTE_UPDATE_PREVIEW_PATH, REMOTE_UPDATE_STATUS_PATH,
    ]) {
      assert.equal(routeFor(ctx, path).kind, 'exact')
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
    const route = routeFor(ctx, SUMMARY_PATH)
    const res = new FakeRes()
    await route.handler(fakeReq({ url: `${SUMMARY_PATH}?period=total&tz=Asia/Shanghai` }), res)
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

test('unauthenticated requests are rejected before any other logic', async () => {
  const { ctx, dataDir } = await activated({ rejection: 401 })
  try {
    const route = routeFor(ctx, SUMMARY_PATH)
    for (const method of ['GET', 'POST']) {
      const res = new FakeRes()
      await route.handler(fakeReq({ method }), res)
      assert.equal(res.statusCode, 401)
      assert.equal(res.ended, true)
      assert.equal(res.body, undefined)
    }
  } finally {
    await rm(dataDir, { recursive: true, force: true })
  }
})

test('non-GET answers 405 with Allow; bad period and bad tz answer 400', async () => {
  const { ctx, dataDir } = await activated()
  try {
    const route = routeFor(ctx, SUMMARY_PATH)
    const methodRes = new FakeRes()
    await route.handler(fakeReq({ method: 'POST' }), methodRes)
    assert.equal(methodRes.statusCode, 405)
    assert.equal(methodRes.headers.get('Allow'), 'GET')
    const periodRes = new FakeRes()
    await route.handler(fakeReq({ url: `${SUMMARY_PATH}?period=year&tz=UTC` }), periodRes)
    assert.equal(periodRes.statusCode, 400)
    const tzRes = new FakeRes()
    await route.handler(fakeReq({ url: `${SUMMARY_PATH}?period=total&tz=Nowhere/Bad` }), tzRes)
    assert.equal(tzRes.statusCode, 400)
    const atRes = new FakeRes()
    await route.handler(fakeReq({ url: `${SUMMARY_PATH}?period=total&tz=UTC&at=not-a-time` }), atRes)
    assert.equal(atRes.statusCode, 400)
  } finally {
    await rm(dataDir, { recursive: true, force: true })
  }
})

test('summary defaults: missing period -> total, missing tz -> host zone, tz echoed', async () => {
  const { ctx, dataDir } = await activated()
  try {
    const res = new FakeRes()
    await routeFor(ctx, SUMMARY_PATH).handler(fakeReq(), res)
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
