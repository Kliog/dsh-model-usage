/**
 * b13 — behaviour-level proof that the packed remote surface is off by default.
 *
 * b4 only pins that the packed host names the switch. This test answers the
 * packed route with no row config (and with every near-miss config) and counts
 * outbound calls by replacing `https.get`: activation, the status route and a
 * disabled preview must all reach it zero times.
 */
import { existsSync } from 'node:fs'
import https from 'node:https'
import test from 'node:test'
import { DIST_HOST, loadHost, makeFakeCtx, mockReq, mockRes, parseJson, tempDshHome } from './helpers.mjs'

const PREVIEW = '/api/dsh-model-usage/remote-update/preview'
const STATUS = '/api/dsh-model-usage/remote-update/status'
const hostReady = existsSync(DIST_HOST)

function routeFor(ctx, path) {
  return ctx.__routes.find(route => route?.path === path && typeof route.handler === 'function')
}

function req(body) {
  const text = JSON.stringify(body)
  return {
    method: 'POST',
    url: PREVIEW,
    headers: { host: '127.0.0.1:3080', 'content-type': 'application/json' },
    async *[Symbol.asyncIterator]() { yield Buffer.from(text) },
  }
}

async function call(handler, request) {
  const res = mockRes()
  await handler(request, res)
  return res
}

test('packed remote routes make no outbound call unless exactly remoteUpdateEnabled:true', { skip: hostReady ? false : 'dist/index.js not built yet' }, async t => {
  const [home, dispose] = tempDshHome('b13-off')
  t.after(dispose)
  const mod = await loadHost(home)

  const originalGet = https.get
  let outbound = 0
  https.get = () => { outbound += 1; throw new Error('outbound request reached https.get') }
  t.after(() => { https.get = originalGet })

  const scenarios = [
    ['absent config', {}],
    ['explicit false', { remoteUpdateEnabled: false }],
    ['truthy string', { remoteUpdateEnabled: 'true' }],
    ['numeric truthy', { remoteUpdateEnabled: 1 }],
    ['local switch only', { localUpdateCheck: true }],
    ['local switch off', { localUpdateCheck: false }],
  ]
  for (const [label, config] of scenarios) {
    const ctx = makeFakeCtx()
    await mod.apply(ctx, config)
    const status = parseJson(await call(routeFor(ctx, STATUS).handler, mockReq('GET', STATUS)))
    if (status.enabled !== false || status.reason !== 'disabled') {
      throw new Error(`${label}: expected disabled status, got ${JSON.stringify(status)}`)
    }
    const preview = await call(routeFor(ctx, PREVIEW).handler, req({ url: 'https://github.com/o/r/releases/download/v0.3.0/x.tgz' }))
    if (preview.statusCode !== 503 || parseJson(preview).error !== 'remote-disabled') {
      throw new Error(`${label}: expected 503 remote-disabled, got ${preview.statusCode} ${String(preview.body)}`)
    }
  }
  if (outbound !== 0) throw new Error(`disabled configurations made ${outbound} outbound call(s)`)

  // A true switch enables the status surface without any request of its own.
  const enabledCtx = makeFakeCtx()
  await mod.apply(enabledCtx, { remoteUpdateEnabled: true })
  const enabled = parseJson(await call(routeFor(enabledCtx, STATUS).handler, mockReq('GET', STATUS)))
  if (enabled.enabled !== true || enabled.reason !== null) throw new Error(`enabled status: ${JSON.stringify(enabled)}`)
  if (outbound !== 0) throw new Error('enabling or reading status must not make an outbound call')
})
