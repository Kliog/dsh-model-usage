/**
 * b7 — 0.2.6 day/week history integration (maintainer-owned; unchanged from 0.2.4).
 *
 * Covers the additive `date=YYYY-MM-DD` window for `period=day|week`:
 *  - optional anchor, strict `YYYY-MM-DD`, only day/week, future rejected 400;
 *  - local civil windows in the requested IANA zone (day + Monday–Sunday week);
 *  - completed windows returned whole, the current window clipped at `at`;
 *  - the extra `date`/`windowStart`/`windowEnd`/`clipped` fields and key order;
 *  - one table/chart record set: totals/rows equal the sum of the dated
 *    timeline pages, no future records or buckets;
 *  - `date` only changes the window anchor: timeline pagination is the 0.2.2
 *    standard (pageSize 24, pageCount ceil(buckets/24), latest default, clamp),
 *    so a 25-hour DST day spans two pages (24 + 1) and a normal day/week does
 *    not;
 *  - `enabledAt` remains the lower clamp in both table and chart, including
 *    the empty-window shape.
 */
import { existsSync, writeFileSync } from 'node:fs'
import test from 'node:test'
import {
  appendUsageRow, DIST_HOST, findSummaryRoute, loadHost, makeFakeCtx, mockReq,
  mockRes, parseJson, ROUTE_PATH, seedEnabledAt, tempDshHome, TOTALS_FIELDS,
} from './helpers.mjs'

const hostReady = existsSync(DIST_HOST)
const skip = hostReady ? false : 'dist/index.js not built yet'

const AT = '2026-11-25T12:00:00.000Z' // Wed 2026-11-25 12:00 UTC
const ENABLE = Date.UTC(2026, 0, 1, 0, 0, 0)

function usageRow(at, { model = 'deepseek-chat', tokens = 100, provider = 'deepseek' } = {}) {
  return {
    v: 1,
    at,
    provider,
    model,
    status: 'usage',
    usage: { inputTokens: tokens, outputTokens: 0, cacheReadTokens: 0, cacheWriteTokens: 0 },
  }
}

function unknownRow(at, { model = 'deepseek-chat', provider = 'deepseek' } = {}) {
  return { v: 1, at, provider, model, status: 'unknown', reason: 'missing-usage' }
}

async function setup(t, name, rows, { enabledAt = ENABLE, state } = {}) {
  const [home, dispose] = tempDshHome(`b7-${name}`)
  t.after(dispose)
  if (state === 'broken') writeFileSync(`${home}/model-usage/state.json`, '{not json')
  else seedEnabledAt(home, enabledAt)
  for (const row of rows) appendUsageRow(home, row)
  const mod = await loadHost(home)
  const ctx = makeFakeCtx()
  await mod.apply(ctx, {})
  return { home, handler: findSummaryRoute(ctx).handler }
}

async function query(handler, queryString) {
  const res = mockRes()
  await handler(mockReq('GET', `${ROUTE_PATH}?${queryString}`), res)
  return res
}

async function ok(handler, queryString) {
  const res = await query(handler, queryString)
  if (res.statusCode !== 200) throw new Error(`${queryString}: ${res.statusCode} ${String(res.body)}`)
  return parseJson(res)
}

async function bad(handler, queryString) {
  const res = await query(handler, queryString)
  if (res.statusCode !== 400) throw new Error(`${queryString}: expected 400, got ${res.statusCode} ${String(res.body)}`)
  return res
}

function sumPointValues(timeline) {
  let requests = 0
  let unknown = 0
  let tokens = 0
  for (const point of timeline.points) {
    for (const value of point.values) {
      requests += value.requests
      unknown += value.unknownRequests
      tokens += value.totalTokens ?? 0
    }
  }
  return { requests, unknown, tokens }
}

/** Collect every page of one dated chart and assert the standard page shape. */
async function allDatedPages(handler, baseQuery, expectedPages) {
  const first = await ok(handler, baseQuery)
  const timeline = first.timeline
  if (timeline.pageSize !== 24) throw new Error(`dated pageSize must stay 24, got ${timeline.pageSize}`)
  if (timeline.pageCount !== expectedPages) throw new Error(`pageCount ${timeline.pageCount} != ${expectedPages}`)
  const points = []
  for (let page = 1; page <= expectedPages; page++) {
    const body = await ok(handler, `${baseQuery}&page=${page}`)
    if (body.timeline.page !== page) throw new Error(`page echo ${body.timeline.page} != ${page}`)
    if (body.timeline.pageSize !== 24) throw new Error(`page ${page}: pageSize ${body.timeline.pageSize}`)
    if (body.timeline.points.length > 24) throw new Error(`page ${page}: ${body.timeline.points.length} points`)
    points.push(...body.timeline.points)
  }
  return { first, points }
}

test('dated day: exact local civil window, standard 24-point page, finished whole', { skip }, async t => {
  const { handler } = await setup(t, 'day', [
    usageRow('2026-11-19T23:59:59.999Z', { tokens: 7 }), // previous day
    usageRow('2026-11-20T00:00:00.000Z', { tokens: 100 }),
    usageRow('2026-11-20T12:34:56.000Z', { tokens: 50 }),
    usageRow('2026-11-21T00:00:00.000Z', { tokens: 900 }), // next day
  ])

  const body = await ok(handler, `period=day&tz=UTC&date=2026-11-20&at=${AT}`)
  if (body.date !== '2026-11-20') throw new Error(`date echo: ${body.date}`)
  if (body.windowStart !== '2026-11-20T00:00:00.000Z') throw new Error(`windowStart: ${body.windowStart}`)
  if (body.windowEnd !== '2026-11-21T00:00:00.000Z') throw new Error(`windowEnd: ${body.windowEnd}`)
  if (body.clipped !== false) throw new Error(`finished day must not be clipped: ${body.clipped}`)
  if (body.totals.requests !== 2) throw new Error(`requests: ${body.totals.requests} != 2`)
  if (body.totals.totalTokens !== 150) throw new Error(`tokens: ${body.totals.totalTokens} != 150`)
  if (body.rows.length !== 1 || body.rows[0].requests !== 2) throw new Error(`rows: ${JSON.stringify(body.rows)}`)
  const keys = Object.keys(body)
  const expected = ['period', 'tz', 'enabledAt', 'generatedAt', 'totals', 'rows', 'date', 'windowStart', 'windowEnd', 'clipped']
  if (JSON.stringify(keys) !== JSON.stringify(expected)) {
    throw new Error(`key order changed: ${JSON.stringify(keys)}`)
  }

  const chart = await ok(handler, `period=day&tz=UTC&date=2026-11-20&at=${AT}&chart=1`)
  if (chart.timeline.unit !== 'hour') throw new Error(`unit: ${chart.timeline.unit}`)
  if (chart.timeline.page !== 1 || chart.timeline.pageCount !== 1) throw new Error('normal day must be one page')
  if (chart.timeline.pageSize !== 24 || chart.timeline.points.length !== 24) {
    throw new Error(`dated day page: pageSize=${chart.timeline.pageSize}, points=${chart.timeline.points.length}`)
  }
  if (chart.timeline.points[0].start !== '2026-11-20T00:00:00.000Z') {
    throw new Error(`first bucket: ${chart.timeline.points[0].start}`)
  }
  const summed = sumPointValues(chart.timeline)
  if (summed.requests !== chart.totals.requests || summed.tokens !== chart.totals.totalTokens) {
    throw new Error(`table/chart mismatch: ${JSON.stringify(summed)} vs ${chart.totals.requests}/${chart.totals.totalTokens}`)
  }
  // A legal page beyond pageCount clamps to the latest page; pageSize stays 24.
  const clamped = await ok(handler, `period=day&tz=UTC&date=2026-11-20&at=${AT}&chart=1&page=99`)
  if (clamped.timeline.page !== 1 || clamped.timeline.pageCount !== 1) throw new Error('page=99 must clamp to 1')
  if (clamped.timeline.pageSize !== 24) throw new Error('clamped dated pageSize must stay 24')
})

test('dated week is Monday–Sunday, 7 buckets on a standard page, Sunday anchor', { skip }, async t => {
  const { handler } = await setup(t, 'week', [
    usageRow('2026-11-15T23:59:59.999Z', { tokens: 1 }), // previous Sunday
    usageRow('2026-11-16T00:00:00.000Z', { tokens: 10 }), // Monday
    usageRow('2026-11-18T12:00:00.000Z', { tokens: 20 }), // Wednesday
    usageRow('2026-11-22T23:59:59.999Z', { tokens: 30 }), // Sunday
    usageRow('2026-11-23T00:00:00.000Z', { tokens: 40 }), // next Monday
  ])

  for (const anchor of ['2026-11-16', '2026-11-18', '2026-11-22']) {
    const body = await ok(handler, `period=week&tz=UTC&date=${anchor}&at=${AT}`)
    if (body.date !== anchor) throw new Error(`${anchor}: date echo ${body.date}`)
    if (body.windowStart !== '2026-11-16T00:00:00.000Z') throw new Error(`${anchor}: start ${body.windowStart}`)
    if (body.windowEnd !== '2026-11-23T00:00:00.000Z') throw new Error(`${anchor}: end ${body.windowEnd}`)
    if (body.totals.requests !== 3) throw new Error(`${anchor}: requests ${body.totals.requests} != 3`)
    if (body.totals.totalTokens !== 60) throw new Error(`${anchor}: tokens ${body.totals.totalTokens} != 60`)
    if (body.clipped !== false) throw new Error(`${anchor}: finished week clipped`)
  }

  const chart = await ok(handler, `period=week&tz=UTC&date=2026-11-22&at=${AT}&chart=1`)
  if (chart.timeline.unit !== 'day') throw new Error(`week unit: ${chart.timeline.unit}`)
  if (chart.timeline.pageSize !== 24) throw new Error(`week pageSize ${chart.timeline.pageSize} != 24`)
  if (chart.timeline.pageCount !== 1 || chart.timeline.points.length !== 7) {
    throw new Error(`week page: ${chart.timeline.pageSize}/${chart.timeline.points.length}`)
  }
  const starts = chart.timeline.points.map(point => point.start)
  if (starts[0] !== '2026-11-16T00:00:00.000Z' || starts[6] !== '2026-11-22T00:00:00.000Z') {
    throw new Error(`week buckets must run Monday..Sunday: ${starts.join(',')}`)
  }
  if (sumPointValues(chart.timeline).tokens !== chart.totals.totalTokens) throw new Error('week table/chart mismatch')

  // Totals/rows are page-independent.
  const pageOne = await ok(handler, `period=week&tz=UTC&date=2026-11-22&at=${AT}&chart=1&page=1`)
  if (JSON.stringify(pageOne.totals) !== JSON.stringify(chart.totals) ||
      JSON.stringify(pageOne.rows) !== JSON.stringify(chart.rows)) {
    throw new Error('week table changed with the chart page')
  }
})

test('current window is clipped at the reference instant; no future bucket or record', { skip }, async t => {
  const { handler } = await setup(t, 'clipped', [
    usageRow('2026-11-25T00:30:00.000Z', { tokens: 5 }),
    usageRow('2026-11-25T11:59:00.000Z', { tokens: 6 }),
    usageRow('2026-11-25T12:30:00.000Z', { tokens: 700 }), // after AT
    usageRow('2026-11-26T00:00:00.000Z', { tokens: 800 }), // next day
  ])

  const day = await ok(handler, `period=day&tz=UTC&date=2026-11-25&at=${AT}&chart=1`)
  if (day.clipped !== true) throw new Error('current day must be clipped')
  if (day.totals.requests !== 2 || day.totals.totalTokens !== 11) {
    throw new Error(`clipped day totals: ${JSON.stringify(day.totals)}`)
  }
  if (day.timeline.pageSize !== 24 || day.timeline.pageCount !== 1) {
    throw new Error(`current day page: ${day.timeline.pageSize}/${day.timeline.pageCount}`)
  }
  if (day.timeline.points.length !== 13) {
    throw new Error(`12:00 bucket inclusive: ${day.timeline.points.length} points`)
  }
  const last = day.timeline.points[day.timeline.points.length - 1]
  if (last.start !== '2026-11-25T12:00:00.000Z') throw new Error(`last bucket: ${last.start}`)

  const week = await ok(handler, `period=week&tz=UTC&date=2026-11-25&at=${AT}&chart=1`)
  if (week.clipped !== true) throw new Error('current week must be clipped')
  if (week.timeline.pageSize !== 24 || week.timeline.pageCount !== 1) {
    throw new Error(`current week page: ${week.timeline.pageSize}/${week.timeline.pageCount}`)
  }
  if (week.timeline.points.length !== 3) throw new Error(`Mon/Tue/Wed buckets only: ${week.timeline.points.length}`)
  if (week.totals.requests !== 2) throw new Error(`week requests: ${week.totals.requests}`)
})

test('date is validated before any 200: format, calendar, period, future, time zone', { skip }, async t => {
  const { handler } = await setup(t, 'invalid', [])

  for (const badDate of [
    '2026-2-3', '20261123', '2026-13-01', '2026-02-30', '2026-11-31', '2026-00-10',
    'not-a-date', '2026-11-20T00:00:00Z', '', ' 2026-11-20',
  ]) {
    await bad(handler, `period=day&tz=UTC&date=${encodeURIComponent(badDate)}&at=${AT}`)
  }
  await bad(handler, `period=week&tz=UTC&date=2026-02-29&at=${AT}`) // 2026 is not a leap year
  for (const period of ['total', 'month', 'bogus']) {
    await bad(handler, `period=${period}&tz=UTC&date=2026-11-20&at=${AT}`)
  }
  await bad(handler, `period=day&tz=UTC&date=2026-11-26&at=${AT}`) // tomorrow in UTC
  await bad(handler, `period=day&tz=Not/AZone&date=2026-11-20&at=${AT}`)
  await bad(handler, `period=day&tz=UTC&date=2026-11-20&at=not-an-instant`)

  // The local "today" follows the requested zone, not UTC.
  const atLateUtc = '2026-11-25T00:30:00.000Z' // 2026-11-24 in Los Angeles
  await bad(handler, `period=day&tz=America%2FLos_Angeles&date=2026-11-25&at=${atLateUtc}`)
  const laToday = await ok(handler, `period=day&tz=America%2FLos_Angeles&date=2026-11-24&at=${atLateUtc}`)
  if (laToday.clipped !== true) throw new Error('LA 11-24 is the current local day')
  if (laToday.windowStart !== '2026-11-24T08:00:00.000Z') throw new Error(`LA start: ${laToday.windowStart}`)

  // A `date`-less request keeps the old total/month behavior.
  for (const period of ['total', 'month']) {
    const body = await ok(handler, `period=${period}&tz=UTC&at=${AT}`)
    if ('date' in body || 'windowStart' in body || 'windowEnd' in body || 'clipped' in body) {
      throw new Error(`${period}: undated response grew date fields`)
    }
  }
})

test('date windows respect Asia/Shanghai civil boundaries', { skip }, async t => {
  const { handler } = await setup(t, 'shanghai', [
    usageRow('2026-11-19T15:59:59.999Z', { tokens: 1 }), // 23:59:59 +08 previous day
    usageRow('2026-11-19T16:00:00.000Z', { tokens: 10 }), // 00:00 +08 on 11-20
    usageRow('2026-11-20T15:59:59.999Z', { tokens: 20 }), // 23:59:59 +08
    usageRow('2026-11-20T16:00:00.000Z', { tokens: 30 }), // next local day
  ])
  const body = await ok(handler, `period=day&tz=Asia%2FShanghai&date=2026-11-20&at=${AT}`)
  if (body.windowStart !== '2026-11-19T16:00:00.000Z') throw new Error(`start: ${body.windowStart}`)
  if (body.windowEnd !== '2026-11-20T16:00:00.000Z') throw new Error(`end: ${body.windowEnd}`)
  if (body.totals.requests !== 2 || body.totals.totalTokens !== 30) {
    throw new Error(`+08 day totals: ${body.totals.requests}/${body.totals.totalTokens}`)
  }
})

test('dated DST fall-back day keeps 25 real buckets across two standard pages', { skip }, async t => {
  // 2026-11-01 in America/New_York is 25 real hours (EDT -> EST).
  const { handler } = await setup(t, 'dst', [
    usageRow('2026-11-01T04:30:00.000Z', { tokens: 10 }), // 00:30 EDT
    usageRow('2026-11-02T04:30:00.000Z', { tokens: 20 }), // 23:30 EST
  ])
  const base = `period=day&tz=America%2FNew_York&date=2026-11-01&at=2026-11-02T06:00:00.000Z&chart=1`
  const latest = await ok(handler, base)
  if (latest.clipped !== false) throw new Error('finished DST day must not be clipped')
  if (latest.timeline.pageSize !== 24) throw new Error(`DST pageSize ${latest.timeline.pageSize} != 24`)
  if (latest.timeline.pageCount !== 2 || latest.timeline.page !== 2) {
    throw new Error(`DST default page: ${latest.timeline.page}/${latest.timeline.pageCount}`)
  }
  if (latest.timeline.points.length !== 1) throw new Error(`latest DST page points ${latest.timeline.points.length} != 1`)
  if (latest.timeline.points[0].start !== '2026-11-02T04:00:00.000Z') {
    throw new Error(`latest DST bucket ${latest.timeline.points[0].start}`)
  }

  const page1 = await ok(handler, `${base}&page=1`)
  if (page1.timeline.page !== 1 || page1.timeline.points.length !== 24) {
    throw new Error(`page 1 must hold 24 points: ${page1.timeline.points.length}`)
  }
  if (page1.timeline.points[0].start !== '2026-11-01T04:00:00.000Z') {
    throw new Error(`first DST bucket ${page1.timeline.points[0].start}`)
  }
  if (page1.timeline.points[23].start !== '2026-11-02T03:00:00.000Z') {
    throw new Error(`24th DST bucket ${page1.timeline.points[23].start}`)
  }
  const clamped = await ok(handler, `${base}&page=99`)
  if (clamped.timeline.page !== 2 || clamped.timeline.points.length !== 1) {
    throw new Error(`page=99 must clamp to 2: ${clamped.timeline.page}`)
  }

  const { points } = await allDatedPages(handler, base, 2)
  if (points.length !== 25) throw new Error(`DST buckets ${points.length} != 25`)
  const summed = sumPointValues({ points })
  if (summed.requests !== 2 || summed.tokens !== 30) throw new Error(`DST sums: ${JSON.stringify(summed)}`)
  // Table is page-independent and matches both pages.
  if (JSON.stringify(page1.totals) !== JSON.stringify(latest.totals) ||
      JSON.stringify(page1.rows) !== JSON.stringify(latest.rows)) {
    throw new Error('DST table changed with the chart page')
  }
  if (latest.totals.totalTokens !== summed.tokens) throw new Error('DST table/chart mismatch')
})

test('dated DST spring-forward day is 23 buckets on one page', { skip }, async t => {
  const { handler } = await setup(t, 'dst-spring', [], {
    enabledAt: Date.UTC(2026, 2, 1),
  })
  const body = await ok(handler,
    `period=day&tz=America%2FNew_York&date=2026-03-08&at=2026-03-09T06:00:00.000Z&chart=1`)
  if (body.clipped !== false) throw new Error('finished spring DST day must not be clipped')
  if (body.timeline.pageCount !== 1 || body.timeline.pageSize !== 24) {
    throw new Error(`spring day page: ${body.timeline.pageCount}/${body.timeline.pageSize}`)
  }
  if (body.timeline.points.length !== 23) throw new Error(`spring day buckets ${body.timeline.points.length} != 23`)
})

test('empty historical windows return full empty buckets; pre-enable windows return no points', { skip }, async t => {
  const { handler } = await setup(t, 'empty', [], { enabledAt: ENABLE })
  const day = await ok(handler, `period=day&tz=UTC&date=2026-11-20&at=${AT}&chart=1`)
  if (day.totals.requests !== 0 || day.rows.length !== 0) throw new Error('empty day must be zeroed')
  if (day.timeline.pageSize !== 24 || day.timeline.pageCount !== 1 || day.timeline.points.length !== 24) {
    throw new Error(`empty day buckets: ${day.timeline.points.length}`)
  }
  if (day.timeline.points.some(point => point.values.length !== 0)) throw new Error('empty day invented values')

  const week = await ok(handler, `period=week&tz=UTC&date=2026-11-18&at=${AT}&chart=1`)
  if (week.timeline.pageSize !== 24 || week.timeline.pageCount !== 1 || week.timeline.points.length !== 7) {
    throw new Error(`empty week buckets: ${week.timeline.points.length}`)
  }
  if (week.timeline.points.some(point => point.values.length !== 0)) throw new Error('empty week invented values')

  // The whole window predates enabledAt: no fake pre-enable buckets.
  const [lateHome, lateDispose] = tempDshHome('b7-late-enable')
  t.after(lateDispose)
  seedEnabledAt(lateHome, Date.UTC(2026, 10, 25))
  const lateMod = await loadHost(lateHome)
  const lateCtx = makeFakeCtx()
  await lateMod.apply(lateCtx, {})
  const lateHandler = findSummaryRoute(lateCtx).handler
  const lateDay = await ok(lateHandler, `period=day&tz=UTC&date=2026-11-20&at=${AT}&chart=1`)
  if (lateDay.timeline.points.length !== 0) throw new Error('pre-enable day invented buckets')
  if (lateDay.timeline.pageCount !== 1 || lateDay.timeline.pageSize !== 24) {
    throw new Error(`pre-enable page shape: ${lateDay.timeline.pageCount}/${lateDay.timeline.pageSize}`)
  }
  const lateWeek = await ok(lateHandler, `period=week&tz=UTC&date=2026-11-18&at=${AT}&chart=1`)
  if (lateWeek.timeline.points.length !== 0) throw new Error('pre-enable week invented buckets')
})

test('enabledAt clamps both the dated table and page one of the dated chart', { skip }, async t => {
  const enabledAt = Date.UTC(2026, 10, 20, 9, 30, 0) // 2026-11-20T09:30Z
  const { handler } = await setup(t, 'enabled-clamp', [
    usageRow('2026-11-20T09:00:00.000Z', { tokens: 999 }), // pre-enable, must not count
    usageRow('2026-11-20T10:15:00.000Z', { tokens: 5 }),
    usageRow('2026-11-20T11:45:00.000Z', { tokens: 6 }),
  ], { enabledAt })

  const body = await ok(handler, `period=day&tz=UTC&date=2026-11-20&at=${AT}&chart=1`)
  if (body.totals.requests !== 2 || body.totals.totalTokens !== 11) {
    throw new Error(`enabledAt clamp: ${body.totals.requests}/${body.totals.totalTokens}`)
  }
  if (body.timeline.pageSize !== 24 || body.timeline.pageCount !== 1) {
    throw new Error(`clamped page shape: ${body.timeline.pageSize}/${body.timeline.pageCount}`)
  }
  if (body.timeline.points.length !== 15) {
    throw new Error(`chart must start at the 09:00 bucket: ${body.timeline.points.length}`)
  }
  if (body.timeline.points[0].start !== '2026-11-20T09:00:00.000Z') {
    throw new Error(`first enabled bucket: ${body.timeline.points[0].start}`)
  }
  if (body.timeline.points.some(point => point.start < '2026-11-20T09:00:00.000Z')) {
    throw new Error('dated chart invented pre-enable buckets')
  }
})

test('unknown-only dated window keeps null tokens and never pads to zero', { skip }, async t => {
  const { handler } = await setup(t, 'unknown', [
    unknownRow('2026-11-20T08:00:00.000Z'),
    unknownRow('2026-11-20T08:10:00.000Z'),
  ])
  const body = await ok(handler, `period=day&tz=UTC&date=2026-11-20&at=${AT}&chart=1`)
  if (body.totals.unknownRequests !== 2 || body.totals.totalTokens !== 0) {
    throw new Error(`unknown totals: ${JSON.stringify(body.totals)}`)
  }
  const values = body.timeline.points.flatMap(point => point.values)
  if (values.length !== 1) throw new Error(`unknown series values: ${values.length}`)
  if (values[0].unknownRequests !== 2 || values[0].totalTokens !== null) {
    throw new Error(`unknown value must keep null tokens: ${JSON.stringify(values[0])}`)
  }
  for (const field of TOTALS_FIELDS) {
    if (typeof body.totals[field] !== 'number') throw new Error(`totals.${field} missing`)
  }
})

test('undated live windows keep the 0.2.2 24-bucket pagination', { skip }, async t => {
  const { handler } = await setup(t, 'live', [], { enabledAt: Date.UTC(2026, 10, 1) })
  // 0.2.8: the month window charts the four within-month segments, so it always
  // fits one page; the >24-bucket paging rule for an undated live window is now
  // proven on the total window at granularity=day (same 25 civil-day buckets that
  // 0.2.7 read off the month chart).
  const month = await ok(handler, `period=month&tz=UTC&chart=1&at=2026-11-25T12:00:00.000Z`)
  if (month.timeline.pageSize !== 24) throw new Error(`undated pageSize: ${month.timeline.pageSize}`)
  if (month.timeline.unit !== 'month-segment') throw new Error(`undated month unit: ${month.timeline.unit}`)
  if (month.timeline.pageCount !== 1 || month.timeline.page !== 1) {
    throw new Error(`undated month pages: ${month.timeline.page}/${month.timeline.pageCount}`)
  }
  if (month.timeline.points.length > 4) {
    throw new Error(`undated month must render at most 4 segments, got ${month.timeline.points.length}`)
  }
  const totalDays = await ok(handler, `period=total&granularity=day&tz=UTC&chart=1&at=2026-11-25T12:00:00.000Z`)
  if (totalDays.timeline.pageSize !== 24) throw new Error(`undated total/day pageSize: ${totalDays.timeline.pageSize}`)
  if (totalDays.timeline.pageCount !== 2 || totalDays.timeline.page !== 2) {
    throw new Error(`undated total/day pages: ${totalDays.timeline.page}/${totalDays.timeline.pageCount}`)
  }
  if (totalDays.timeline.points.length !== 1) {
    throw new Error(`undated total/day latest page must hold the 25th bucket, got ${totalDays.timeline.points.length}`)
  }
  const week = await ok(handler, `period=week&tz=UTC&chart=1&at=2026-11-25T12:00:00.000Z`)
  // Live week starts Monday and stops at the reference: Mon/Tue/Wed = 3 points.
  if (week.timeline.pageCount !== 1 || week.timeline.points.length !== 3) {
    throw new Error(`undated live week points: ${week.timeline.points.length} != 3`)
  }
  if (week.timeline.pageSize !== 24) throw new Error(`undated week pageSize ${week.timeline.pageSize}`)
  if ('date' in week) throw new Error('undated week must not carry date fields')
})
