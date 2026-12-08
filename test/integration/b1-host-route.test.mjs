/**
 * b1 — host plugin contract: route registration, auth gate, method and query
 * validation, response shape. Runs against dist/index.js once usage-host-v1's
 * source has been built; skips explicitly until then.
 *
 * Aligned with the delivered host (src/host/index.js):
 *  - async handler; 405 + `Allow: GET` for non-GET (handler-form routes see all methods);
 *  - `tz` optional → host-zone fallback; invalid tz or `at` → 400;
 *  - 200 JSON with `Content-Type: application/json; charset=utf-8`,
 *    `Cache-Control: no-store`.
 */
import { existsSync } from 'node:fs'
import test from 'node:test'
import {
  DIST_HOST, expectOwnerRefusal, findSummaryRoute, GUEST_PEER, loadHost, makeFakeCtx, mockReq,
  mockRes, OWNER_PEER, parseJson, ROUTE_PATH, seedEnabledAt, tempDshHome, TOTALS_FIELDS,
} from './helpers.mjs'

const hostReady = existsSync(DIST_HOST)

async function callHandler(handler, query, method = 'GET') {
  const res = mockRes()
  await handler(mockReq(method, `${ROUTE_PATH}${query}`), res)
  return res
}

test('host route contract', { skip: hostReady ? false : 'dist/index.js not built yet (waiting for usage-host-v1 + npm run build)' }, async t => {
  const [home, dispose] = tempDshHome('b1')
  t.after(dispose)
  seedEnabledAt(home, 1) // epoch 1: every stored row is inside the total window

  const mod = await loadHost(home)
  const ctx = makeFakeCtx()
  await mod.apply(ctx, {})

  const route = findSummaryRoute(ctx)
  if (route.kind !== 'exact') throw new Error(`route kind must be "exact", got ${route.kind}`)
  if (route.path !== ROUTE_PATH) throw new Error(`route path must be ${ROUTE_PATH}`)
  const handler = route.handler

  t.test('200 shape for every period', async () => {
    for (const period of ['total', 'month', 'week', 'day']) {
      const res = await callHandler(handler, `?period=${period}&tz=Asia/Shanghai`)
      if (res.statusCode !== 200) throw new Error(`${period}: expected 200, got ${res.statusCode}`)
      const contentType = res.headers['content-type'] ?? ''
      if (!contentType.includes('application/json')) throw new Error(`content-type: ${contentType}`)
      const body = parseJson(res)
      if (body.period !== period) throw new Error(`period echo: ${body.period}`)
      if (body.tz !== 'Asia/Shanghai') throw new Error(`tz echo: ${body.tz}`)
      if (typeof body.enabledAt !== 'string' || Number.isNaN(Date.parse(body.enabledAt))) {
        throw new Error(`enabledAt must be an ISO string: ${JSON.stringify(body.enabledAt)}`)
      }
      if (typeof body.generatedAt !== 'string' || Number.isNaN(Date.parse(body.generatedAt))) {
        throw new Error(`generatedAt must be an ISO string: ${JSON.stringify(body.generatedAt)}`)
      }
      for (const field of TOTALS_FIELDS) {
        const value = body.totals?.[field]
        if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < 0) {
          throw new Error(`totals.${field} must be a non-negative safe integer, got ${JSON.stringify(value)}`)
        }
      }
      if (!Array.isArray(body.rows)) throw new Error('rows must be an array')
    }
  })

  t.test('no-store caching on summaries', async () => {
    const res = await callHandler(handler, '?period=total&tz=UTC')
    if ((res.headers['cache-control'] ?? '') !== 'no-store') {
      throw new Error(`cache-control: ${res.headers['cache-control']}`)
    }
  })

  t.test('empty storage yields zeroed totals and empty rows', async () => {
    const res = await callHandler(handler, '?period=total&tz=UTC')
    const body = parseJson(res)
    if (body.totals.requests !== 0) throw new Error(`requests: ${body.totals.requests}`)
    if (body.totals.unknownRequests !== 0) throw new Error(`unknownRequests: ${body.totals.unknownRequests}`)
    if (body.rows.length !== 0) throw new Error(`rows: ${JSON.stringify(body.rows)}`)
  })

  t.test('omitted period defaults, omitted tz falls back to the host zone', async () => {
    const noPeriod = await callHandler(handler, '?tz=UTC')
    if (noPeriod.statusCode !== 200 || parseJson(noPeriod).period !== 'total') {
      throw new Error(`missing period: ${noPeriod.statusCode} ${String(noPeriod.body)}`)
    }
    const noTz = await callHandler(handler, '?period=total')
    if (noTz.statusCode !== 200) throw new Error(`missing tz: ${noTz.statusCode}`)
    const body = parseJson(noTz)
    if (typeof body.tz !== 'string' || body.tz.length === 0) {
      throw new Error(`tz fallback echo must be a nonempty zone name: ${JSON.stringify(body.tz)}`)
    }
  })

  t.test('invalid period, tz, and at rejected with 400', async () => {
    for (const query of ['?period=bogus&tz=UTC', '?period=total&tz=Not/AZone', '?period=total&tz=Mars/Olympus', '?period=total&tz=UTC&at=not-a-date']) {
      const res = await callHandler(handler, query)
      if (res.statusCode !== 400) throw new Error(`${query}: expected 400, got ${res.statusCode}`)
    }
  })

  t.test('real zones beyond UTC answer 200', async () => {
    for (const tz of ['America/New_York', 'Europe/Berlin', 'Pacific/Kiritimati']) {
      const res = await callHandler(handler, `?period=day&tz=${encodeURIComponent(tz)}`)
      if (res.statusCode !== 200) throw new Error(`${tz}: expected 200, got ${res.statusCode}`)
      if (parseJson(res).tz !== tz) throw new Error(`${tz}: tz echo mismatch`)
    }
  })

  t.test('non-GET methods answer 405 with Allow: GET', async () => {
    for (const method of ['POST', 'PUT', 'DELETE', 'HEAD']) {
      const res = await callHandler(handler, '?period=total&tz=UTC', method)
      if (res.statusCode !== 405) throw new Error(`${method}: expected 405, got ${res.statusCode}`)
      if (String(res.headers.allow ?? '').includes('GET') === false) {
        throw new Error(`${method}: Allow header missing GET (${res.headers.allow})`)
      }
      if (res.body !== null && res.body !== undefined && String(res.body).length > 0) {
        throw new Error(`${method}: 405 must not carry a body`)
      }
    }
  })

  t.test('no chart (and chart=0) keeps the exact 0.1 response shape', async () => {
    const at = '&at=2026-11-21T12:00:00.000Z'
    const plain = await callHandler(handler, `?period=week&tz=UTC${at}`)
    const explicitOff = await callHandler(handler, `?period=week&tz=UTC&chart=0${at}`)
    if (plain.statusCode !== 200 || explicitOff.statusCode !== 200) {
      throw new Error(`expected 200s, got ${plain.statusCode}/${explicitOff.statusCode}`)
    }
    const plainBody = parseJson(plain)
    const offBody = parseJson(explicitOff)
    const expectedKeys = ['enabledAt', 'generatedAt', 'period', 'rows', 'totals', 'tz']
    for (const [label, body] of [['no chart', plainBody], ['chart=0', offBody]]) {
      const keys = Object.keys(body).sort()
      if (JSON.stringify(keys) !== JSON.stringify(expectedKeys)) {
        throw new Error(`${label}: response keys changed: ${JSON.stringify(keys)}`)
      }
      if ('timeline' in body) throw new Error(`${label}: timeline must be absent`)
    }
    // generatedAt is a wall-clock stamp for the non-chart path; everything else
    // must be identical between "no chart" and "chart=0".
    for (const key of ['period', 'tz', 'enabledAt', 'totals', 'rows']) {
      if (JSON.stringify(plainBody[key]) !== JSON.stringify(offBody[key])) {
        throw new Error(`chart=0 changed ${key}`)
      }
    }
  })

  t.test('chart=1 adds exactly one paginated timeline with the documented units', async () => {
    // 0.2.8 changes the month window's chart grain: `day` buckets become the four
    // within-month segments (`month-segment`). total/week/day are untouched.
    const units = { total: 'month', month: 'month-segment', week: 'day', day: 'hour' }
    for (const [period, unit] of Object.entries(units)) {
      const res = await callHandler(handler, `?period=${period}&tz=UTC&chart=1&at=2026-11-21T12:00:00.000Z`)
      if (res.statusCode !== 200) throw new Error(`${period}: expected 200, got ${res.statusCode} ${String(res.body)}`)
      const body = parseJson(res)
      const timeline = body.timeline
      if (timeline === undefined || timeline === null) throw new Error(`${period}: timeline missing for chart=1`)
      if (timeline.unit !== unit) throw new Error(`${period}: unit ${timeline.unit} != ${unit}`)
      if (timeline.pageSize !== 24) throw new Error(`${period}: pageSize ${timeline.pageSize} != 24`)
      if (!Number.isSafeInteger(timeline.page) || timeline.page < 1) throw new Error(`${period}: page ${timeline.page}`)
      if (!Number.isSafeInteger(timeline.pageCount) || timeline.pageCount < 1) throw new Error(`${period}: pageCount ${timeline.pageCount}`)
      if (timeline.page !== timeline.pageCount) throw new Error(`${period}: omitted page must resolve to the latest page`)
      if (!Array.isArray(timeline.points)) throw new Error(`${period}: points must be an array`)
      if (timeline.points.length > 24) throw new Error(`${period}: page holds ${timeline.points.length} points`)
      let previous = -Infinity
      for (const point of timeline.points) {
        if (typeof point.start !== 'string' || !Number.isFinite(Date.parse(point.start))) {
          throw new Error(`${period}: bad point.start ${JSON.stringify(point.start)}`)
        }
        if (Date.parse(point.start) <= previous) throw new Error(`${period}: points must ascend by start`)
        previous = Date.parse(point.start)
        if (!Array.isArray(point.values)) throw new Error(`${period}: point.values must be an array`)
        for (const value of point.values) {
          if (typeof value.provider !== 'string' || typeof value.model !== 'string') {
            throw new Error(`${period}: value route: ${JSON.stringify(value)}`)
          }
          if (!Number.isSafeInteger(value.requests) || value.requests < 0) throw new Error(`${period}: value.requests`)
          if (!Number.isSafeInteger(value.unknownRequests) || value.unknownRequests < 0) throw new Error(`${period}: value.unknownRequests`)
          if (value.totalTokens !== null && (!Number.isSafeInteger(value.totalTokens) || value.totalTokens < 0)) {
            throw new Error(`${period}: value.totalTokens ${JSON.stringify(value.totalTokens)}`)
          }
        }
      }
    }
  })

  t.test('invalid chart/page are 400; oversized page clamps to the latest page', async () => {
    for (const query of ['?period=total&tz=UTC&chart=2', '?period=total&tz=UTC&chart=yes',
      '?period=total&tz=UTC&chart=1&page=0', '?period=total&tz=UTC&chart=1&page=-1',
      '?period=total&tz=UTC&chart=1&page=abc', '?period=total&tz=UTC&chart=1&page=1.5']) {
      const res = await callHandler(handler, query)
      if (res.statusCode !== 400) throw new Error(`${query}: expected 400, got ${res.statusCode}`)
    }
    const clamped = await callHandler(handler, '?period=total&tz=UTC&chart=1&page=999&at=2026-11-21T12:00:00.000Z')
    if (clamped.statusCode !== 200) throw new Error(`clamped page: ${clamped.statusCode}`)
    const timeline = parseJson(clamped).timeline
    if (timeline.page !== timeline.pageCount) throw new Error('oversized page must clamp to pageCount')

    const ignored = await callHandler(handler, '?period=total&tz=UTC&page=2&at=2026-11-21T12:00:00.000Z')
    if (ignored.statusCode !== 200 || 'timeline' in parseJson(ignored)) {
      throw new Error('page without chart must not grow the response')
    }
  })

  t.test('auth happens before any data access: carrier admission, then the handler fails closed', async t2 => {
    // 0.2.14 replaces `connection.requestRejection` (removed from DSH in 0.2.2-rc.3) with the
    // carrier's own admission: a route registered `auth: 'required'` is only ever invoked with an
    // admitted peer, and an unadmitted request is answered by the carrier without reaching this
    // plugin. The handler still owes a fail-closed answer when it is handed nothing, or a
    // non-owner, and that answer must cost no ledger read.
    const unadmitted = makeFakeCtx({ peer: 'none' })
    await mod.apply(unadmitted, {})
    const denied = await callHandler(findSummaryRoute(unadmitted).handler, '?period=total&tz=UTC')
    if (denied.statusCode !== 503) {
      throw new Error(`an unadmitted request must be answered 503 by the carrier, got ${denied.statusCode}`)
    }

    const admitted = makeFakeCtx()
    await mod.apply(admitted, {})
    const route = findSummaryRoute(admitted)
    for (const [label, peer] of [['missing peer', undefined], ['non-owner principal', GUEST_PEER]]) {
      const res = mockRes()
      await route.rawHandler(mockReq('GET', `${ROUTE_PATH}?period=total&tz=UTC`), res, peer)
      expectOwnerRefusal(res, label)
    }
    const ok = await callHandler(route.handler, '?period=total&tz=UTC')
    if (ok.statusCode !== 200) throw new Error(`the admitted owner peer must be served, got ${ok.statusCode}`)
    t2.diagnostic('owner peer served; missing peer and guest both refused 403 before data access')
  })

})
