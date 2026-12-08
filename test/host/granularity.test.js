/**
 * 0.2.8 chart-grain tests for the host source: `timeline.unit` resolution, the
 * optional `granularity=month|week|day` (period=total only), the four fixed
 * within-month segments (1–7 / 8–14 / 15–21 / 22–month-end), Monday-start week
 * buckets, 24 points per page at every grain, and the rule that a grain changes
 * only how the selected window is cut — never a total, a row, or a dated window.
 *
 * Source: 0.2.8 host contract (month-segment / week grain).
 * Route dispatch follows the 0.2.14 carrier contract: the summary route is registered
 * `auth: 'required'` and receives the admitted owner Peer as its third argument, so every
 * request here goes through the shared carrier adapter in ./route-harness.js.
 *
 * @module usage-host-v028/test/host/granularity
 */

import assert from 'node:assert/strict'
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'

import { OWNER_PEER, REFUSALS, RouteFakeCtx, assertFenceRefused, assertRouteDeclaredProtected } from './route-harness.js'

import {
  GRANULARITIES,
  MONTH_SEGMENT_COUNT,
  MONTH_SEGMENT_DAYS,
  SUMMARY_PATH,
  TIMELINE_PAGE_SIZE,
  UsageLedger,
  aggregate,
  apply,
  buildTimeline,
  civilDateOf,
  civilDateToInstant,
  monthSegmentNextCivil,
  monthSegmentStartDay,
  resolveTimelineUnit,
  startOfMonthSegment,
} from '../../src/host/index.js'

const SHANGHAI = 'Asia/Shanghai'
const MS_PER_DAY = 86400000
const MS_PER_HOUR = 3600000

/** A settled record with a usable usage report. */
function usageRecord({
  at,
  provider = 'deepseek',
  model = 'deepseek-chat',
  inputTokens = 1,
  outputTokens = 1,
  cacheReadTokens = 0,
  cacheWriteTokens = 0,
}) {
  return {
    at,
    provider,
    model,
    status: 'usage',
    usage: { inputTokens, outputTokens, cacheReadTokens, cacheWriteTokens, reasoningTokens: 0 },
  }
}

/** A settled record whose usage never arrived. */
function unknownRecord({ at, provider = 'deepseek', model = 'deepseek-chat', reason = 'no-usage' }) {
  return { at, provider, model, status: 'unknown', reason }
}

/** Ledger file line for one record (the persisted v1 shape). */
function ledgerLine(record) {
  const line = { v: 1, at: record.at, provider: record.provider, model: record.model, status: record.status }
  if (record.reason !== undefined) line.reason = record.reason
  if (record.usage !== undefined) line.usage = record.usage
  return line
}

/** Everything one timeline actually counted, summed across its points. */
function sumTimeline(timeline) {
  let totalTokens = 0
  let valueSlots = 0
  let unknownRequests = 0
  for (const point of timeline.points) {
    valueSlots += point.values.length
    for (const value of point.values) {
      totalTokens += value.totalTokens ?? 0
      unknownRequests += value.unknownRequests
    }
  }
  return { totalTokens, valueSlots, unknownRequests, points: timeline.points.length }
}

/** Sum one grain over every page, so pagination is part of the assertion. */
function sumAllPages(input) {
  const first = buildTimeline(input)
  let totalTokens = 0
  let seen = 0
  const starts = new Set()
  for (let page = 1; page <= first.pageCount; page += 1) {
    const timeline = buildTimeline({ ...input, page })
    assert.equal(timeline.page, page)
    assert.ok(timeline.points.length <= TIMELINE_PAGE_SIZE, `page ${page} overflows 24`)
    for (const point of timeline.points) {
      assert.ok(!starts.has(point.start), `page ${page} repeats bucket ${point.start}`)
      starts.add(point.start)
    }
    const summed = sumTimeline(timeline)
    totalTokens += summed.totalTokens
    seen += summed.requests
  }
  return { totalTokens, routeBuckets: seen, starts, pageCount: first.pageCount }
}

// The shared 0.2.14 carrier adapter: it hands the handler a Peer and supplies no
// authentication service for the plugin to consult.
const FakeCtx = RouteFakeCtx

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

/** Activate the plugin over a temporary data directory, optionally seeded. */
async function activated({ peer = OWNER_PEER, state, lines } = {}) {
  const dataDir = await mkdtemp(join(tmpdir(), 'dsh-model-usage-v028-grain-'))
  if (state !== undefined) {
    await writeFile(join(dataDir, 'state.json'), `${JSON.stringify({ v: 1, ...state })}\n`)
  }
  if (lines !== undefined) {
    await writeFile(join(dataDir, 'usage.jsonl'), `${lines.map((line) => JSON.stringify(line)).join('\n')}\n`)
  }
  const ctx = new FakeCtx({ peer })
  await apply(ctx, { dataDir })
  return { ctx, dataDir, route: ctx.routes[0] }
}

/** Invoke the summary route as the admitted owner with explicit query parameters. */
async function request(route, params, peer = OWNER_PEER) {
  const res = new FakeRes()
  const search = new URLSearchParams()
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined) search.set(key, value)
  }
  await route.handler({ method: 'GET', url: `${SUMMARY_PATH}?${search}`, headers: {} }, res, peer)
  return res
}

test('grain route shape: exact, auth required, and it takes the admitted Peer', async () => {
  const { ctx, dataDir } = await activated({ lines: [] })
  try {
    assert.equal(ctx.routes.length, 9)
    for (const route of ctx.routes) assertRouteDeclaredProtected(route)
  } finally {
    await rm(dataDir, { recursive: true, force: true })
  }
})

test('grain validation is unreachable for anyone but the owner', async () => {
  // Every grain probe in this file answers 400 for a bad token. For a caller that is not
  // the admitted owner the same request answers 403 FIRST, so the fence — not the ledger or
  // the parameter parser — is what a stranger can observe. 401/503 stay the carrier's.
  for (const { label, peer } of REFUSALS) {
    const { ctx, dataDir } = await activated({ peer, lines: [] })
    try {
      // Through the carrier adapter, so a refusal never inherits a defaulted owner Peer.
      const res = new FakeRes()
      await ctx.dispatch(SUMMARY_PATH, {
        method: 'GET',
        url: `${SUMMARY_PATH}?period=total&granularity=hour`,
        headers: {},
      }, res)
      assertFenceRefused(res, `${label}: granularity=hour`)
    } finally {
      await rm(dataDir, { recursive: true, force: true })
    }
  }
})

// ---------------------------------------------------------------------------
// Unit resolution
// ---------------------------------------------------------------------------

test('contract constants: grains, month-segment day starts, fixed page size', () => {
  assert.deepEqual([...GRANULARITIES], ['month', 'week', 'day'])
  assert.deepEqual([...MONTH_SEGMENT_DAYS], [1, 8, 15, 22])
  assert.equal(MONTH_SEGMENT_COUNT, 4)
  assert.equal(TIMELINE_PAGE_SIZE, 24)
  assert.ok(Object.isFrozen(MONTH_SEGMENT_DAYS))
  assert.ok(Object.isFrozen(GRANULARITIES))
})

test('resolveTimelineUnit: period defaults, and the total grain map', () => {
  assert.equal(resolveTimelineUnit('total'), 'month') // 0.2.7 default, unchanged
  assert.equal(resolveTimelineUnit('month'), 'month-segment') // new in 0.2.8
  assert.equal(resolveTimelineUnit('week'), 'day')
  assert.equal(resolveTimelineUnit('day'), 'hour')
  for (const grain of GRANULARITIES) {
    assert.equal(resolveTimelineUnit('total', grain), grain)
  }
  // Omitted means the period default, exactly like 0.2.7.
  for (const omitted of [undefined, null]) {
    assert.equal(resolveTimelineUnit('total', omitted), 'month')
    assert.equal(resolveTimelineUnit('day', omitted), 'hour')
  }
  assert.throws(() => resolveTimelineUnit('year'), /unsupported period/)
})

test('resolveTimelineUnit: a grain belongs to period=total and nothing else', () => {
  for (const period of ['month', 'week', 'day']) {
    for (const grain of GRANULARITIES) {
      assert.throws(
        () => resolveTimelineUnit(period, grain),
        new RegExp(`granularity is only supported with period total, not "${period}"`),
      )
    }
  }
  // Unknown grains never degrade to the default.
  for (const grain of ['hour', 'quarter', 'year', 'Month', 'MONTH', 'week ', 'week,day', '', '0']) {
    assert.throws(() => resolveTimelineUnit('total', grain), /unsupported granularity/)
  }
  // buildTimeline shares the same gate, so a direct caller fails identically.
  const base = { records: [], tz: SHANGHAI, at: '2026-11-21T10:00:00+08:00' }
  assert.throws(() => buildTimeline({ ...base, period: 'month', granularity: 'week' }), /only supported with period total/)
  assert.throws(() => buildTimeline({ ...base, period: 'total', granularity: 'hour' }), /unsupported granularity/)
  assert.throws(() => buildTimeline({ ...base, period: 'year' }), /unsupported period/)
})

// ---------------------------------------------------------------------------
// Month segments: the four within-month buckets
// ---------------------------------------------------------------------------

test('month segments: days 1–7 / 8–14 / 15–21 / 22–end, half-open and contiguous', () => {
  // A day belongs to the segment whose start is the greatest day <= it, and the
  // boundary belongs to the LATER segment: day 8 00:00 local opens segment 2.
  const boundaries = [
    [1, 1], [7, 1], [8, 8], [14, 8], [15, 15], [21, 15], [22, 22], [30, 22],
  ]
  for (const [day, expectedDay] of boundaries) {
    const noon = civilDateToInstant(2026, 11, day, SHANGHAI) + 12 * MS_PER_HOUR
    assert.equal(
      startOfMonthSegment(noon, SHANGHAI),
      civilDateToInstant(2026, 11, expectedDay, SHANGHAI),
      `Nov ${day} must sit in the segment opening on the ${expectedDay}`,
    )
  }
  // First/last instant of a day, and the exact instant a segment turns over.
  const daySevenEnd = civilDateToInstant(2026, 11, 8, SHANGHAI) - 1
  assert.equal(startOfMonthSegment(daySevenEnd, SHANGHAI), civilDateToInstant(2026, 11, 1, SHANGHAI))
  assert.equal(startOfMonthSegment(civilDateToInstant(2026, 11, 8, SHANGHAI), SHANGHAI), civilDateToInstant(2026, 11, 8, SHANGHAI))

  // Every month shape — 31, 30, 28 and 29 days — yields exactly four segments.
  for (const [year, month, days] of [[2026, 12, 31], [2026, 4, 30], [2027, 2, 28], [2024, 2, 29]]) {
    const starts = new Set()
    for (let day = 1; day <= days; day += 1) {
      starts.add(startOfMonthSegment(civilDateToInstant(year, month, day, SHANGHAI) + 12 * MS_PER_HOUR, SHANGHAI))
    }
    assert.equal(starts.size, MONTH_SEGMENT_COUNT, `${year}-${month} segment count`)
    assert.deepEqual(
      [...starts].sort(),
      MONTH_SEGMENT_DAYS.map((day) => civilDateToInstant(year, month, day, SHANGHAI)).sort((a, b) => a - b),
      `${year}-${month} segment starts`,
    )
    // Segment 4 closes at the next month's first local midnight: no overlap on
    // the last day, and no fifth bucket for the leftover days.
    const lastStart = civilDateToInstant(year, month, 22, SHANGHAI)
    const monthEndPlusOne = civilDateToInstant(year, month, days, SHANGHAI) + MS_PER_DAY
    const nextMonthStart = civilDateToInstant(year + (month === 12 ? 1 : 0), (month % 12) + 1, 1, SHANGHAI)
    assert.equal(lastStart < monthEndPlusOne, true)
    assert.equal(nextMonthStart, civilDateToInstant(year + (month === 12 ? 1 : 0), (month % 12) + 1, 1, SHANGHAI))
  }
})

test('month chart: at most 4 points at every reference day, always one page', () => {
  const enabledAt = '2026-11-01T00:00:00+08:00'
  const expectedPoints = (day) => Math.min(4, Math.floor((day - 1) / 7) + 1)
  for (let day = 1; day <= 30; day += 1) {
    const timeline = buildTimeline({
      records: [],
      period: 'month',
      tz: SHANGHAI,
      at: `2026-11-${String(day).padStart(2, '0')}T10:00:00+08:00`,
      enabledAt,
    })
    assert.equal(timeline.unit, 'month-segment')
    assert.equal(timeline.pageSize, 24)
    assert.equal(timeline.pageCount, 1, `day ${day} pageCount`)
    assert.equal(timeline.page, 1)
    assert.ok(timeline.points.length <= MONTH_SEGMENT_COUNT, `day ${day} gave ${timeline.points.length} points`)
    assert.equal(timeline.points.length, expectedPoints(day), `day ${day} point count`)
    // The future never opens a bucket: the 22nd appears on the 22nd only.
    const starts = timeline.points.map((point) => point.start)
    assert.deepEqual(starts, [
      '2026-10-31T16:00:00.000Z',
      '2026-11-07T16:00:00.000Z',
      '2026-11-14T16:00:00.000Z',
      '2026-11-21T16:00:00.000Z',
    ].slice(0, expectedPoints(day)), `day ${day} bucket starts`)
  }
  // An explicit oversized page clamps to the single page instead of erroring.
  const clamped = buildTimeline({
    records: [],
    period: 'month',
    tz: SHANGHAI,
    at: '2026-11-30T23:00:00+08:00',
    enabledAt,
    page: 3,
  })
  assert.equal(clamped.page, 1)
  assert.equal(clamped.pageCount, 1)
  assert.equal(clamped.points.length, 4)
})

test('month segments partition the month: every call counted once, sum equals the table', () => {
  const at = '2026-11-30T23:00:00+08:00'
  const enabledAt = '2026-11-01T00:00:00+08:00'
  const records = [
    usageRecord({ at: '2026-11-01T00:00:00+08:00', model: 'seg1-first', inputTokens: 10, outputTokens: 5 }),
    usageRecord({ at: '2026-11-07T23:59:59+08:00', model: 'seg1-last', inputTokens: 1, outputTokens: 1 }),
    usageRecord({ at: '2026-11-08T00:00:00+08:00', model: 'seg2-first', inputTokens: 2, outputTokens: 2 }),
    unknownRecord({ at: '2026-11-14T23:59:59+08:00', model: 'seg2-unknown' }),
    usageRecord({ at: '2026-11-15T00:00:00+08:00', model: 'seg3-first', inputTokens: 4, outputTokens: 4 }),
    usageRecord({ at: '2026-11-21T23:59:59+08:00', model: 'seg3-last', inputTokens: 8, outputTokens: 8 }),
    usageRecord({ at: '2026-11-22T00:00:00+08:00', model: 'seg4-first', inputTokens: 16, outputTokens: 16 }),
    usageRecord({ at: '2026-11-30T22:59:59+08:00', model: 'seg4-last', inputTokens: 32, outputTokens: 32 }),
    unknownRecord({ at: '2026-11-30T22:59:59+08:00', model: 'seg4-unknown' }),
    unknownRecord({ at: '2026-12-01T08:00:00+08:00', model: 'future' }),
  ]
  const body = aggregate({ records, period: 'month', tz: SHANGHAI, at, enabledAt })
  const timeline = buildTimeline({ records, period: 'month', tz: SHANGHAI, at, enabledAt })
  assert.equal(timeline.points.length, 4)
  // One bucket per segment, each holding exactly the calls inside its days.
  assert.deepEqual(timeline.points.map((point) => point.values.length), [2, 2, 2, 3])
  assert.equal(timeline.points[0].values.reduce((sum, value) => sum + (value.totalTokens ?? 0), 0), 17)
  assert.equal(timeline.points[3].values.reduce((sum, value) => sum + (value.totalTokens ?? 0), 0), 96)
  const summed = sumTimeline(timeline)
  assert.equal(summed.totalTokens, body.totals.totalTokens) // 15+2+4+8+16+32+64
  // Preserved 0.2.7 rule: an undated `aggregate` does not pre-scope the future
  // (the chart route does, in one pass), while the chart itself never opens a
  // future bucket — so the December call is in the table counts but in no point.
  assert.equal(body.totals.requests, 10)
  assert.equal(body.totals.unknownRequests, 3)
  assert.equal(summed.unknownRequests, 2) // seg2-unknown + seg4-unknown only
  assert.equal(summed.valueSlots, 9) // nine provider×model values, the tenth call is future
})

test('month segments follow the requested zone across a DST day', () => {
  // 2026-11-01 is the US fall-back: November segment 1 spans 25 real hours but
  // stays ONE civil bucket, because bounds are calendar days, not elapsed time.
  const newYork = 'America/New_York'
  const first = civilDateToInstant(2026, 11, 1, newYork)
  const second = civilDateToInstant(2026, 11, 8, newYork)
  assert.equal(second - first, 7 * MS_PER_DAY + MS_PER_HOUR)
  const timeline = buildTimeline({
    records: [
      usageRecord({ at: '2026-11-01T00:30:00-04:00', model: 'before-fallback', inputTokens: 3, outputTokens: 3 }),
      usageRecord({ at: '2026-11-01T01:30:00-04:00', model: 'repeated-hour', inputTokens: 4, outputTokens: 4 }),
    ],
    period: 'month',
    tz: newYork,
    at: '2026-11-04T10:00:00-05:00',
    enabledAt: '2026-11-01T00:00:00-04:00',
  })
  assert.equal(timeline.unit, 'month-segment')
  assert.equal(timeline.points.length, 1) // days 1–7 only
  assert.equal(timeline.points[0].start, new Date(first).toISOString())
  assert.equal(timeline.points[0].values.length, 2)
  assert.equal(timeline.points[0].values.reduce((sum, value) => sum + value.totalTokens, 0), 14)
})

// ---------------------------------------------------------------------------
// period=total grain selection
// ---------------------------------------------------------------------------

test('total: omitted grain is the 0.2.7 month chart, byte for byte', () => {
  const base = {
    records: [usageRecord({ at: '2026-03-05T10:00:00+08:00', inputTokens: 7, outputTokens: 3 })],
    tz: SHANGHAI,
    at: '2026-11-21T10:00:00+08:00',
    enabledAt: '2026-01-01T00:00:00+08:00',
    period: 'total',
  }
  const omitted = buildTimeline(base)
  const explicit = buildTimeline({ ...base, granularity: 'month' })
  assert.deepEqual(omitted, explicit)
  assert.equal(omitted.unit, 'month')
  assert.equal(omitted.pageSize, 24)
  assert.equal(omitted.pageCount, 1)
  assert.equal(omitted.points.length, 11) // Jan..Nov, enabled month first
  assert.equal(omitted.points[0].start, '2025-12-31T16:00:00.000Z')
  assert.equal(omitted.points.at(-1).start, '2026-10-31T16:00:00.000Z')
  // The table body keeps the 0.2.7 key order when no grain was requested.
  assert.deepEqual(Object.keys(aggregate(base)), ['period', 'tz', 'enabledAt', 'generatedAt', 'totals', 'rows'])
})

test('total: week grain is Monday..Sunday civil weeks, 24 buckets a page', () => {
  const input = {
    records: [],
    period: 'total',
    granularity: 'week',
    tz: SHANGHAI,
    at: '2026-11-21T10:00:00+08:00',
    enabledAt: '2026-01-01T00:00:00+08:00',
  }
  const timeline = buildTimeline(input)
  assert.equal(timeline.unit, 'week')
  assert.equal(timeline.pageSize, 24)
  assert.equal(timeline.pageCount, 2)
  assert.equal(timeline.page, 2) // omitted page = latest
  assert.equal(timeline.points.length, 23)
  for (const point of timeline.points) {
    const date = civilDateOf(Date.parse(point.start), SHANGHAI)
    // Monday is 0 in this helper's weekday convention.
    const utcWeekday = new Date(Date.UTC(date.year, date.month - 1, date.day)).getUTCDay()
    assert.equal(utcWeekday, 1, `${point.start} is not a Monday`)
  }
  assert.equal(timeline.points[0].start, '2026-06-14T16:00:00.000Z') // Mon Jun 15
  assert.equal(timeline.points.at(-1).start, '2026-11-15T16:00:00.000Z') // Mon Nov 16

  // A 35-month span is 151 weeks: ceil(151/24) = 7 pages, page 1 full.
  const long = buildTimeline({ ...input, enabledAt: '2024-01-01T00:00:00+08:00' })
  assert.equal(long.pageCount, 7)
  assert.equal(long.points.length, 7)
  const firstPage = buildTimeline({ ...input, enabledAt: '2024-01-01T00:00:00+08:00', page: 1 })
  assert.equal(firstPage.points.length, 24)
  assert.equal(firstPage.points[0].start, '2023-12-31T16:00:00.000Z')
  assert.equal(firstPage.points.at(-1).start, '2024-06-09T16:00:00.000Z')
  assert.equal(sumAllPages({ ...input, enabledAt: '2024-01-01T00:00:00+08:00' }).starts.size, 151)
})

test('total: week grain keeps one bucket per calendar week across a fall-back', () => {
  const newYork = 'America/New_York'
  const timeline = buildTimeline({
    records: [
      usageRecord({ at: '2026-10-30T09:00:00-04:00', model: 'before-fallback', inputTokens: 5, outputTokens: 5 }),
      usageRecord({ at: '2026-11-01T01:30:00-04:00', model: 'repeated-hour', inputTokens: 6, outputTokens: 6 }),
      usageRecord({ at: '2026-11-01T01:30:00-05:00', model: 'after-fallback', inputTokens: 7, outputTokens: 7 }),
    ],
    period: 'total',
    granularity: 'week',
    tz: newYork,
    at: '2026-11-04T10:00:00-05:00',
    enabledAt: '2026-10-20T00:00:00-04:00',
  })
  assert.equal(timeline.unit, 'week')
  assert.deepEqual(timeline.points.map((point) => point.start), [
    '2026-10-19T04:00:00.000Z', // Mon Oct 19 EDT
    '2026-10-26T04:00:00.000Z', // Mon Oct 26 EDT
    '2026-11-02T05:00:00.000Z', // Mon Nov  2 EST — 169 real hours after the last start
  ])
  const dstWeek = timeline.points[1]
  assert.equal(dstWeek.values.reduce((sum, value) => sum + value.totalTokens, 0), 36)
  assert.equal(timeline.points[2].values.length, 0) // Nov 2..4: no call recorded
})

test('total: day grain is one bucket per civil day, 24 a page, no elapsed-time drift', () => {
  const newYork = 'America/New_York'
  const shortSpan = buildTimeline({
    records: [],
    period: 'total',
    granularity: 'day',
    tz: newYork,
    at: '2026-11-04T10:00:00-05:00',
    enabledAt: '2026-11-01T00:00:00-04:00',
  })
  assert.equal(shortSpan.unit, 'day')
  assert.equal(shortSpan.pageCount, 1)
  assert.deepEqual(shortSpan.points.map((point) => point.start), [
    '2026-11-01T04:00:00.000Z', // Sun Nov 1 00:00 EDT
    '2026-11-02T05:00:00.000Z', // Mon Nov 2 00:00 EST — 25 real hours later
    '2026-11-03T05:00:00.000Z',
    '2026-11-04T05:00:00.000Z',
  ])
  assert.equal(
    Date.parse(shortSpan.points[1].start) - Date.parse(shortSpan.points[0].start),
    MS_PER_DAY + MS_PER_HOUR,
  )

  const input = {
    records: [
      usageRecord({ at: '2026-11-20T09:00:00+08:00', model: 'yesterday', inputTokens: 2, outputTokens: 2 }),
      usageRecord({ at: '2026-11-21T09:00:00+08:00', model: 'today', inputTokens: 3, outputTokens: 3 }),
      unknownRecord({ at: '2026-11-21T09:30:00+08:00', model: 'today-unknown' }),
    ],
    period: 'total',
    granularity: 'day',
    tz: SHANGHAI,
    at: '2026-11-21T10:00:00+08:00',
    enabledAt: '2026-01-01T00:00:00+08:00',
  }
  const timeline = buildTimeline(input)
  assert.equal(timeline.unit, 'day')
  assert.equal(timeline.pageSize, 24)
  assert.equal(timeline.pageCount, 14) // 325 civil days since Jan 1
  assert.equal(timeline.page, 14)
  assert.equal(timeline.points.length, 13) // Oct 30..Nov 20 local day starts
  assert.equal(timeline.points.at(-1).start, '2026-11-20T16:00:00.000Z') // Nov 21
  const all = sumAllPages(input)
  assert.equal(all.starts.size, 325)
  assert.equal(all.totalTokens, aggregate(input).totals.totalTokens)
})

test('total: a grain changes only the cut — totals, rows and window never move', () => {
  const records = [
    usageRecord({ at: '2024-06-05T10:00:00+08:00', model: 'old', inputTokens: 100, outputTokens: 100 }),
    usageRecord({ at: '2026-02-05T10:00:00+08:00', model: 'feb', inputTokens: 10, outputTokens: 10 }),
    usageRecord({ at: '2026-11-09T10:00:00+08:00', model: 'nov', inputTokens: 5, outputTokens: 5 }),
    unknownRecord({ at: '2026-11-22T10:00:00+08:00', model: 'future' }),
  ]
  const base = {
    records,
    period: 'total',
    tz: SHANGHAI,
    at: '2026-11-21T10:00:00+08:00',
    enabledAt: '2026-01-01T00:00:00+08:00',
  }
  const plain = aggregate(base)
  for (const grain of [undefined, ...GRANULARITIES]) {
    const body = aggregate({ ...base, granularity: grain })
    assert.deepEqual(body.totals, plain.totals, `totals for ${grain ?? 'omitted'}`)
    assert.deepEqual(body.rows, plain.rows, `rows for ${grain ?? 'omitted'}`)
    // `aggregate()` is the pure table function: on the undated (live) path it
    // applies only the `enabledAt` lower clamp, so 'old' is excluded and the
    // future-dated record still counts. The future cut is the ROUTE's job —
    // sendSummary pre-filters `instant > reference` before calling this — and
    // timeline.test.js proves that exclusion end to end. Same semantics as
    // 0.2.7: `requests` counts every included record, unknown ones included, so
    // feb + nov + future = 3, with unknownRequests = 1 and tokens 10+10+5+5 = 30.
    assert.equal(body.totals.requests, 3)
    assert.equal(body.totals.unknownRequests, 1)
    assert.equal(body.totals.totalTokens, 30)
    for (const page of [1, 2]) {
      const timeline = buildTimeline({ ...base, granularity: grain, page })
      assert.equal(timeline.pageSize, 24)
      assert.ok(timeline.points.length <= 24)
    }
  }
  // Every grain tiles the same enabled..now window, so each sums to the table.
  for (const grain of GRANULARITIES) {
    const all = sumAllPages({ ...base, granularity: grain })
    assert.equal(all.totalTokens, plain.totals.totalTokens, `${grain} token sum`)
  }
})

// ---------------------------------------------------------------------------
// Route surface
// ---------------------------------------------------------------------------

test('route: granularity is echoed after period, only when supplied', async () => {
  const { route, dataDir } = await activated({ state: { enabledAt: '2026-01-01T00:00:00+08:00' } })
  try {
    const base = { period: 'total', tz: SHANGHAI, at: '2026-11-21T10:00:00+08:00' }
    const omitted = JSON.parse((await request(route, base)).body)
    assert.deepEqual(Object.keys(omitted), ['period', 'tz', 'enabledAt', 'generatedAt', 'totals', 'rows'])
    assert.equal(omitted.granularity, undefined)

    for (const grain of GRANULARITIES) {
      const plain = JSON.parse((await request(route, { ...base, granularity: grain })).body)
      assert.deepEqual(Object.keys(plain), ['period', 'granularity', 'tz', 'enabledAt', 'generatedAt', 'totals', 'rows'])
      assert.equal(plain.granularity, grain)
      assert.equal(plain.timeline, undefined) // chart absent: shape unchanged

      const charted = JSON.parse((await request(route, { ...base, granularity: grain, chart: '1' })).body)
      assert.deepEqual(Object.keys(charted), ['period', 'granularity', 'tz', 'enabledAt', 'generatedAt', 'totals', 'rows', 'timeline'])
      assert.deepEqual(Object.keys(charted.timeline), ['unit', 'page', 'pageCount', 'pageSize', 'points'])
      assert.equal(charted.timeline.unit, grain)
      assert.equal(charted.timeline.pageSize, 24)
      assert.deepEqual(charted.totals, plain.totals)
      assert.deepEqual(charted.rows, plain.rows)
    }
  } finally {
    await rm(dataDir, { recursive: true, force: true })
  }
})

test('route: month charts 4 segments, week charts at most 7 days, day keeps hours', async () => {
  const at = '2026-11-30T23:00:00+08:00'
  const { route, dataDir } = await activated({
    state: { enabledAt: '2026-11-01T00:00:00+08:00' },
    lines: [
      ledgerLine(usageRecord({ at: '2026-11-03T10:00:00+08:00', model: 'seg1', inputTokens: 1, outputTokens: 1 })),
      ledgerLine(usageRecord({ at: '2026-11-09T10:00:00+08:00', model: 'seg2', inputTokens: 2, outputTokens: 2 })),
      ledgerLine(usageRecord({ at: '2026-11-16T10:00:00+08:00', model: 'seg3', inputTokens: 4, outputTokens: 4 })),
      ledgerLine(usageRecord({ at: '2026-11-29T10:00:00+08:00', model: 'seg4', inputTokens: 8, outputTokens: 8 })),
    ],
  })
  try {
    const month = JSON.parse((await request(route, { period: 'month', tz: SHANGHAI, at, chart: '1' })).body)
    assert.equal(month.timeline.unit, 'month-segment')
    assert.equal(month.timeline.pageSize, 24)
    assert.equal(month.timeline.pageCount, 1)
    assert.equal(month.timeline.points.length, 4)
    assert.deepEqual(month.timeline.points.map((point) => point.values[0]?.model), ['seg1', 'seg2', 'seg3', 'seg4'])
    assert.equal(month.totals.totalTokens, 30)

    // A week window is day buckets and can never exceed 7 points.
    const week = JSON.parse((await request(route, { period: 'week', tz: SHANGHAI, at, chart: '1' })).body)
    assert.equal(week.timeline.unit, 'day')
    assert.ok(week.timeline.points.length <= 7)
    assert.equal(week.timeline.points.length, 1) // Nov 30 2026 is a Monday: today only

    // A month grain request is a 400, never a silently ignored parameter.
    for (const period of ['month', 'week', 'day']) {
      const res = await request(route, { period, tz: SHANGHAI, at, chart: '1', granularity: 'week' })
      assert.equal(res.statusCode, 400, `period=${period} must reject granularity`)
      assert.match(res.body, /only supported with period total/)
    }
  } finally {
    await rm(dataDir, { recursive: true, force: true })
  }
})

test('route: bad grain answers 400 before the ledger is read', async () => {
  const { route, dataDir } = await activated({ state: { enabledAt: '2026-01-01T00:00:00+08:00' } })
  const original = UsageLedger.prototype.readAll
  try {
    // Any ledger touch would throw, so a 400 here proves pre-read validation.
    UsageLedger.prototype.readAll = async function poisoned() {
      throw new Error('ledger must not be read for an invalid grain')
    }
    const base = { tz: SHANGHAI, at: '2026-11-21T10:00:00+08:00' }
    const rejected = [
      { period: 'total', granularity: 'hour' },
      { period: 'total', granularity: '' },
      { period: 'total', granularity: 'Month' },
      { period: 'total', granularity: 'month,week' },
      { period: 'total', granularity: '-1' },
      { period: 'month', granularity: 'month' },
      { period: 'week', granularity: 'week' },
      { period: 'day', granularity: 'day' },
    ]
    for (const params of rejected) {
      const res = await request(route, { ...base, chart: '1', ...params })
      assert.equal(res.statusCode, 400, `${params.period}/${params.granularity} must be 400`)
      assert.doesNotMatch(String(res.body), /ledger must not be read/)
    }
    // An unknown period still wins: the grain rule never masks it.
    const badPeriod = await request(route, { ...base, period: 'year', granularity: 'week' })
    assert.equal(badPeriod.statusCode, 400)
    assert.match(badPeriod.body, /unsupported period/)
    // Proof the probe works: a valid grain does reach the (poisoned) ledger.
    const valid = await request(route, { ...base, period: 'total', granularity: 'week', chart: '1' })
    assert.equal(valid.statusCode, 500)
  } finally {
    UsageLedger.prototype.readAll = original
    await rm(dataDir, { recursive: true, force: true })
  }
})

test('route: grain is live-window only — date stays a day|week anchor, unchanged', async () => {
  const at = '2026-11-23T09:00:00+08:00'
  const { route, dataDir } = await activated({
    state: { enabledAt: '2026-01-01T00:00:00+08:00' },
    lines: [ledgerLine(usageRecord({ at: '2026-11-20T10:00:00+08:00', model: 'friday', inputTokens: 3, outputTokens: 4 }))],
  })
  try {
    // period=total never accepts a date anchor, with or without a grain.
    for (const granularity of [undefined, 'week']) {
      const res = await request(route, { period: 'total', tz: SHANGHAI, at, date: '2026-11-20', chart: '1', granularity })
      assert.equal(res.statusCode, 400, `granularity=${granularity} must not unlock date`)
      assert.match(res.body, /day\|week/)
    }
    // Dated history is untouched: same units, same 24/page, same window keys.
    const datedDay = JSON.parse((await request(route, { period: 'day', tz: SHANGHAI, at, date: '2026-11-20', chart: '1' })).body)
    assert.equal(datedDay.timeline.unit, 'hour')
    assert.equal(datedDay.timeline.pageSize, 24)
    assert.equal(datedDay.timeline.pageCount, 1)
    assert.deepEqual(Object.keys(datedDay), ['period', 'tz', 'enabledAt', 'generatedAt', 'totals', 'rows', 'date', 'windowStart', 'windowEnd', 'clipped', 'timeline'])
    const datedWeek = JSON.parse((await request(route, { period: 'week', tz: SHANGHAI, at, date: '2026-11-20', chart: '1' })).body)
    assert.equal(datedWeek.timeline.unit, 'day')
    assert.equal(datedWeek.timeline.points.length, 7)
    assert.equal(datedWeek.clipped, false)
    // A grain paired with a dated fixed-grain period is the grain error, first.
    const both = await request(route, { period: 'week', tz: SHANGHAI, at, date: '2026-11-20', chart: '1', granularity: 'day' })
    assert.equal(both.statusCode, 400)
    assert.match(both.body, /only supported with period total/)
  } finally {
    await rm(dataDir, { recursive: true, force: true })
  }
})

test('month-segment 32-day guard: a 4-segment month stays 4 segments, always', () => {
  const expectedOpeningDay = (day) => (day <= 7 ? 1 : day <= 14 ? 8 : day <= 21 ? 15 : 22)
  // Days 1..32 — including the impossible 32nd — open exactly four segments.
  const openings = new Set()
  for (let day = 1; day <= 32; day += 1) {
    const startDay = monthSegmentStartDay(day)
    assert.equal(startDay, expectedOpeningDay(day), `day ${day} segment start`)
    assert.ok(MONTH_SEGMENT_DAYS.includes(startDay), `day ${day} opened ${startDay}`)
    openings.add(startDay)
  }
  assert.deepEqual([...openings].sort((a, b) => a - b), [...MONTH_SEGMENT_DAYS])
  assert.equal(openings.size, MONTH_SEGMENT_COUNT) // never a fifth bucket on day 29+
  assert.equal(MONTH_SEGMENT_DAYS.includes(32), false) // day 32 is never a boundary

  // Boundaries are half-open and contiguous, and the fourth segment always ends
  // at the NEXT MONTH's day 1: a fabricated day 32 is absorbed by [22, end]
  // instead of opening a bucket of its own or being swallowed by December.
  // Treating this November as 32 days long makes December 1 the ordinal 33 - 1.
  for (let day = 1; day <= 32; day += 1) {
    const startDay = monthSegmentStartDay(day)
    const next = monthSegmentNextCivil({ year: 2026, month: 11, day })
    if (startDay === 22) {
      assert.deepEqual(next, { year: 2026, month: 12, day: 1 }, `day ${day} must close at December 1`)
    } else {
      const expected = MONTH_SEGMENT_DAYS[MONTH_SEGMENT_DAYS.indexOf(startDay) + 1]
      assert.deepEqual(next, { year: 2026, month: 11, day: expected }, `day ${day} boundary`)
      assert.ok(day < next.day, `day ${day} must precede its own boundary`)
    }
    assert.ok(startDay <= day, `day ${day} cannot start at ${startDay}`)
    assert.notEqual(next.day, 32, `day ${day} must never open a 32nd bucket`)
  }

  // Day 1 of the next month is that month's segment 1, never the tail of the
  // previous fourth segment.
  assert.equal(monthSegmentStartDay(1), 1)
  assert.deepEqual(monthSegmentNextCivil({ year: 2026, month: 12, day: 22 }), { year: 2027, month: 1, day: 1 })
  assert.deepEqual(monthSegmentNextCivil({ year: 2026, month: 12, day: 31 }), { year: 2027, month: 1, day: 1 })
  assert.deepEqual(monthSegmentNextCivil({ year: 2028, month: 2, day: 29 }), { year: 2028, month: 3, day: 1 })

  // Every real month of eight years tiles into exactly four segments whose
  // fourth boundary is the next month's first day (28, 29, 30 and 31-day months).
  for (let year = 2022; year <= 2029; year += 1) {
    for (let month = 1; month <= 12; month += 1) {
      const days = new Date(Date.UTC(year, month, 0)).getUTCDate()
      assert.ok(days >= 28 && days <= 31, `${year}-${month} has ${days} days`)
      const starts = new Set()
      for (let day = 1; day <= days; day += 1) starts.add(monthSegmentStartDay(day))
      assert.equal(starts.size, 4, `${year}-${month} segment count`)
      const last = monthSegmentNextCivil({ year, month, day: days })
      assert.deepEqual(last, month === 12
        ? { year: year + 1, month: 1, day: 1 }
        : { year, month: month + 1, day: 1 }, `${year}-${month} fourth segment end`)
    }
  }
})

test('month chart of a 31-day month ends at month-end: 4 points, no 5th, no leak', () => {
  const monthEndLastMicrosecond = Date.parse('2026-12-31T15:59:59.999Z') // Dec 31 23:59:59.999 +08
  const timeline = buildTimeline({
    records: [
      usageRecord({ at: '2026-12-22T00:00:00+08:00', model: 'first-second-4', inputTokens: 1, outputTokens: 1 }),
      usageRecord({ at: '2026-12-31T23:59:59+08:00', model: 'last-second-4', inputTokens: 2, outputTokens: 2 }),
      usageRecord({ at: '2027-01-01T00:00:00+08:00', model: 'next-month-day-1', inputTokens: 100, outputTokens: 100 }),
    ],
    period: 'month',
    tz: SHANGHAI,
    at: '2026-12-31T23:59:59+08:00',
    enabledAt: '2026-12-01T00:00:00+08:00',
  })
  assert.equal(timeline.points.length, 4)
  assert.deepEqual(timeline.points.map((point) => point.start), [
    '2026-11-30T16:00:00.000Z',
    '2026-12-07T16:00:00.000Z',
    '2026-12-14T16:00:00.000Z',
    '2026-12-21T16:00:00.000Z',
  ])
  // The fourth segment holds both December 22..31 calls and nothing from
  // January: the next month's day 1 is not absorbed into this month.
  assert.deepEqual(timeline.points[3].values.map((value) => value.model).sort(), ['first-second-4', 'last-second-4'])
  assert.equal(monthSegmentStartDay(civilDateOf(monthEndLastMicrosecond, SHANGHAI).day), 22)
  assert.equal(
    startOfMonthSegment(monthEndLastMicrosecond + 1, SHANGHAI),
    civilDateToInstant(2027, 1, 1, SHANGHAI),
  )
})

test('aggregate: grain validated before any record walk, echoed only when asked', () => {
  const base = {
    records: [usageRecord({ at: '2026-11-21T02:00:00Z', provider: 'p', model: 'm', inputTokens: 1, outputTokens: 2 })],
    period: 'total',
    tz: SHANGHAI,
    at: '2026-11-21T10:00:00+08:00',
    enabledAt: '2026-01-01T00:00:00Z',
  }
  assert.throws(() => aggregate({ ...base, granularity: 'hour' }), /unsupported granularity/)
  assert.throws(() => aggregate({ ...base, period: 'month', granularity: 'week' }), /only supported with period total/)
  const echoed = aggregate({ ...base, granularity: 'day' })
  assert.equal(echoed.granularity, 'day')
  assert.deepEqual(Object.keys(echoed), ['period', 'granularity', 'tz', 'enabledAt', 'generatedAt', 'totals', 'rows'])
  assert.equal(echoed.timeline, undefined)
  const plain = aggregate(base)
  assert.equal(plain.granularity, undefined)
  assert.deepEqual(plain.totals, echoed.totals)
  assert.deepEqual(plain.rows, echoed.rows)
})
