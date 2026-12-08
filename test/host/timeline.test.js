/**
 * Source: 0.2.8 host contract (month-segment / week grain).
 * Chart timeline tests for the 0.2.8 host source: the four period grains
 * (month-segment for a month, day for a week, hour for a day), least-surprise
 * pagination (1 / 24 / 25 points and going back), sparse provider×model values,
 * empty/all-unknown buckets, same model under two providers, Asia/Shanghai
 * boundaries, DST 23/25-hour days, chart=0 / legacy client JSON, page-independent
 * totals and rows, future-record consistency, and old v1 ledger rows.
 *
 * @module usage-host-v028/test/host/timeline
 */

import assert from 'node:assert/strict'
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'

import { OWNER_PEER, REFUSALS, RouteFakeCtx, assertFenceRefused } from './route-harness.js'

import {
  SUMMARY_PATH,
  TIMELINE_PAGE_SIZE,
  aggregate,
  apply,
  buildTimeline,
} from '../../src/host/index.js'

const OLD_KEYS = ['period', 'tz', 'enabledAt', 'generatedAt', 'totals', 'rows']
const GRANULARITY_KEYS = ['period', 'granularity', 'tz', 'enabledAt', 'generatedAt', 'totals', 'rows']

/** A settled record with a usable usage report. */
function usageRecord({
  at,
  provider = 'deepseek',
  model = 'deepseek-chat',
  inputTokens = 0,
  outputTokens = 0,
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

/** The sparse value for one provider×model inside one point, or undefined. */
function valueOf(point, provider, model) {
  return point.values.find((value) => value.provider === provider && value.model === model)
}

/** The shared 0.2.14 carrier adapter: a Peer in, no authentication service to consult. */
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
  const dataDir = await mkdtemp(join(tmpdir(), 'dsh-model-usage-v02-timeline-'))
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

/** Build a summary URL from explicit query parameters (URLSearchParams encodes +). */
function summaryUrl(params) {
  return `${SUMMARY_PATH}?${new URLSearchParams(params)}`
}

/** Invoke one route handler as the admitted owner (or as `peer`) and answer it. */
async function request(route, params, peer = OWNER_PEER) {
  const res = new FakeRes()
  await route.handler({ method: 'GET', url: summaryUrl(params), headers: {} }, res, peer)
  return res
}

test('four periods map to month / month-segment / day / hour and stop at the current segment', () => {
  const at = '2026-11-21T10:00:00+08:00'
  const enabledAt = '2026-01-01T00:00:00+08:00'
  const base = { records: [], tz: 'Asia/Shanghai', at, enabledAt }

  const total = buildTimeline({ ...base, period: 'total' })
  assert.equal(total.unit, 'month')
  assert.equal(total.pageSize, 24)
  assert.equal(total.pageCount, 1)
  assert.equal(total.points.length, 11) // Jan..Nov 2026, enabled month included
  assert.equal(total.points[0].start, '2025-12-31T16:00:00.000Z')
  assert.equal(total.points.at(-1).start, '2026-10-31T16:00:00.000Z')

  // 0.2.8: a month charts its four within-month segments, never one point a day.
  const month = buildTimeline({ ...base, period: 'month' })
  assert.equal(month.unit, 'month-segment')
  assert.equal(month.pageSize, 24)
  assert.equal(month.pageCount, 1)
  assert.equal(month.points.length, 3) // 1–7, 8–14, 15–21; the 22nd is future
  assert.equal(month.points[0].start, '2026-10-31T16:00:00.000Z') // Nov 1 00:00
  assert.equal(month.points[1].start, '2026-11-07T16:00:00.000Z') // Nov 8 00:00
  assert.equal(month.points.at(-1).start, '2026-11-14T16:00:00.000Z') // Nov 15 00:00

  const week = buildTimeline({ ...base, period: 'week' })
  assert.equal(week.unit, 'day')
  assert.equal(week.points.length, 6) // Monday Nov 16..Saturday Nov 21
  assert.equal(week.points[0].start, '2026-11-15T16:00:00.000Z')
  assert.equal(week.points.at(-1).start, '2026-11-20T16:00:00.000Z')

  const day = buildTimeline({ ...base, period: 'day' })
  assert.equal(day.unit, 'hour')
  assert.equal(day.points.length, 11) // 00:00..10:00 local, current hour partial
  assert.equal(day.points[0].start, '2026-11-20T16:00:00.000Z')
  assert.equal(day.points.at(-1).start, '2026-11-21T02:00:00.000Z')
})

test('pagination: 1 point, 24 points, 25 points -> latest page, and back to page 1', () => {
  const base = { records: [], tz: 'Asia/Shanghai', at: '2026-11-21T10:00:00+08:00', period: 'total' }

  const one = buildTimeline({ ...base, enabledAt: '2026-11-01T00:00:00+08:00' })
  assert.equal(one.pageCount, 1)
  assert.equal(one.page, 1)
  assert.equal(one.points.length, 1)
  assert.equal(one.points[0].start, '2026-10-31T16:00:00.000Z')

  const exactly24 = buildTimeline({ ...base, enabledAt: '2024-12-15T00:00:00+08:00' })
  assert.equal(exactly24.pageCount, 1)
  assert.equal(exactly24.page, 1)
  assert.equal(exactly24.points.length, 24)
  assert.equal(exactly24.points[0].start, '2024-11-30T16:00:00.000Z')
  assert.equal(exactly24.points.at(-1).start, '2026-10-31T16:00:00.000Z')

  const latest = buildTimeline({ ...base, enabledAt: '2024-11-15T00:00:00+08:00' })
  assert.equal(latest.pageCount, 2)
  assert.equal(latest.page, 2) // omitted page means latest
  assert.equal(latest.points.length, 1)
  assert.equal(latest.points[0].start, '2026-10-31T16:00:00.000Z')

  const clamped = buildTimeline({ ...base, enabledAt: '2024-11-15T00:00:00+08:00', page: 999 })
  assert.equal(clamped.page, 2)
  assert.equal(clamped.points.length, 1)

  const back = buildTimeline({ ...base, enabledAt: '2024-11-15T00:00:00+08:00', page: 1 })
  assert.equal(back.page, 1)
  assert.equal(back.points.length, 24)
  assert.equal(back.points[0].start, '2024-10-31T16:00:00.000Z')
  assert.equal(back.points.at(-1).start, '2026-09-30T16:00:00.000Z')
  assert.ok(back.points[0].start !== latest.points[0].start)
})

test('sparse values: empty bucket [], all-unknown null, partial known subtotal + unknownRequests', () => {
  const at = '2026-11-21T10:00:00+08:00'
  const enabledAt = '2026-09-15T00:00:00+08:00'
  const records = [
    unknownRecord({ at: '2026-11-10T10:00:00+08:00', provider: 'p', model: 'unknown-only' }),
    usageRecord({ at: '2026-11-11T10:00:00+08:00', provider: 'p', model: 'known', inputTokens: 7, outputTokens: 3 }),
  ]

  const total = buildTimeline({ records, period: 'total', tz: 'Asia/Shanghai', at, enabledAt })
  assert.equal(total.points.length, 3) // Sep, Oct, Nov
  assert.deepEqual(total.points[0].values, [])
  assert.deepEqual(total.points[1].values, [])
  const nov = total.points[2]
  assert.equal(nov.values.length, 2)
  const aggregateValue = nov.values.find((value) => value.model === 'known')
  assert.equal(aggregateValue.totalTokens, 10)
  assert.equal(aggregateValue.requests, 1)
  assert.equal(aggregateValue.unknownRequests, 0)
  const unknownValue = nov.values.find((value) => value.model === 'unknown-only')
  assert.equal(unknownValue.totalTokens, null)
  assert.equal(unknownValue.requests, 1)
  assert.equal(unknownValue.unknownRequests, 1)

  const month = buildTimeline({ records, period: 'month', tz: 'Asia/Shanghai', at, enabledAt })
  assert.equal(month.unit, 'month-segment')
  assert.equal(month.points.length, 3) // Nov 1–7 / 8–14 / 15–21
  const segment2 = month.points[1]
  assert.equal(segment2.start, '2026-11-07T16:00:00.000Z') // Nov 8 00:00 local
  assert.equal(segment2.values.length, 2) // Nov 10 + Nov 11 share one segment
  const segmentUnknown = segment2.values.find((value) => value.model === 'unknown-only')
  assert.equal(segmentUnknown.totalTokens, null)
  assert.equal(segmentUnknown.unknownRequests, 1)
  const segmentKnown = segment2.values.find((value) => value.model === 'known')
  assert.equal(segmentKnown.totalTokens, 10)
  assert.equal(segmentKnown.requests, 1)
  assert.deepEqual(month.points[0].values, []) // days 1–7 hold no record
  assert.deepEqual(month.points[2].values, []) // days 15–21 hold no record
})

test('one model under two providers stays two separate values', () => {
  const point = buildTimeline({
    records: [
      usageRecord({ at: '2026-11-21T10:05:00+08:00', provider: 'alpha', model: 'shared', inputTokens: 10, outputTokens: 1 }),
      usageRecord({ at: '2026-11-21T10:06:00+08:00', provider: 'beta', model: 'shared', inputTokens: 20, outputTokens: 2 }),
    ],
    period: 'day',
    tz: 'Asia/Shanghai',
    at: '2026-11-21T10:30:00+08:00',
    enabledAt: '2026-11-21T00:00:00+08:00',
  }).points.at(-1)
  assert.equal(point.values.length, 2)
  assert.equal(valueOf(point, 'alpha', 'shared').totalTokens, 11)
  assert.equal(valueOf(point, 'beta', 'shared').totalTokens, 22)
  assert.notEqual(valueOf(point, 'alpha', 'shared'), valueOf(point, 'beta', 'shared'))
})

test('raw usage without optional cache counters is normalized, never NaN', () => {
  const point = buildTimeline({
    records: [{
      at: '2026-11-21T10:05:00+08:00',
      provider: 'p',
      model: 'raw',
      status: 'usage',
      usage: { inputTokens: 4, outputTokens: 6 },
    }],
    period: 'day',
    tz: 'Asia/Shanghai',
    at: '2026-11-21T10:30:00+08:00',
    enabledAt: '2026-11-21T00:00:00+08:00',
  }).points.at(-1)
  assert.equal(point.values[0].totalTokens, 10)
  assert.equal(point.values[0].unknownRequests, 0)
})

test('first and last buckets are partial: enabled instant and reference instant both cut', () => {
  const timeline = buildTimeline({
    records: [
      usageRecord({ at: '2026-11-21T09:15:00+08:00', provider: 'p', model: 'before-enabled', inputTokens: 100, outputTokens: 100 }),
      usageRecord({ at: '2026-11-21T09:45:00+08:00', provider: 'p', model: 'first', inputTokens: 10, outputTokens: 5 }),
      unknownRecord({ at: '2026-11-21T10:00:00+08:00', provider: 'p', model: 'last' }),
      usageRecord({ at: '2026-11-21T10:30:00+08:00', provider: 'p', model: 'future', inputTokens: 999, outputTokens: 999 }),
    ],
    period: 'day',
    tz: 'Asia/Shanghai',
    at: '2026-11-21T10:00:00+08:00',
    enabledAt: '2026-11-21T09:30:00+08:00',
  })
  assert.equal(timeline.points.length, 2)
  assert.equal(timeline.points[0].start, '2026-11-21T01:00:00.000Z') // 09:00 local
  assert.equal(timeline.points[1].start, '2026-11-21T02:00:00.000Z') // 10:00 local
  assert.equal(timeline.points[0].values.length, 1)
  assert.equal(timeline.points[0].values[0].model, 'first')
  assert.equal(timeline.points[0].values[0].totalTokens, 15)
  assert.equal(timeline.points[1].values.length, 1)
  assert.equal(timeline.points[1].values[0].model, 'last')
  assert.equal(timeline.points[1].values[0].totalTokens, null)
  assert.equal(timeline.points[1].values[0].unknownRequests, 1)
})

test('Asia/Shanghai boundaries: local midnight, Monday week, month start', () => {
  const at = '2026-11-21T10:00:00+08:00'
  const enabledAt = '2026-01-01T00:00:00+08:00'
  const base = { records: [], tz: 'Asia/Shanghai', at, enabledAt }
  assert.equal(buildTimeline({ ...base, period: 'day' }).points[0].start, '2026-11-20T16:00:00.000Z')
  assert.equal(buildTimeline({ ...base, period: 'week' }).points[0].start, '2026-11-15T16:00:00.000Z')
  assert.equal(buildTimeline({ ...base, period: 'month' }).points[0].start, '2026-10-31T16:00:00.000Z')
  assert.equal(buildTimeline({ ...base, period: 'total' }).points[0].start, '2025-12-31T16:00:00.000Z')
})

test('DST days have 23/25 real hours, still capped at 24 points per page', () => {
  // 2026-11-01 is the fall-back day in New York: 25 elapsed hours.
  const fallBack = buildTimeline({
    records: [],
    period: 'day',
    tz: 'America/New_York',
    at: '2026-11-01T23:30:00-05:00',
    enabledAt: '2026-10-01T00:00:00-04:00',
  })
  assert.equal(fallBack.points.length, 1) // latest page only
  assert.equal(fallBack.pageCount, 2)
  assert.equal(fallBack.page, 2)
  assert.equal(fallBack.points[0].start, '2026-11-02T04:00:00.000Z')
  const fallBackFirstPage = buildTimeline({
    records: [],
    period: 'day',
    tz: 'America/New_York',
    at: '2026-11-01T23:30:00-05:00',
    enabledAt: '2026-10-01T00:00:00-04:00',
    page: 1,
  })
  assert.equal(fallBackFirstPage.points.length, 24)
  assert.equal(fallBackFirstPage.points[0].start, '2026-11-01T04:00:00.000Z')
  assert.equal(fallBackFirstPage.points.at(-1).start, '2026-11-02T03:00:00.000Z')

  // 2026-03-08 is the spring-forward day: 23 elapsed hours.
  const springForward = buildTimeline({
    records: [],
    period: 'day',
    tz: 'America/New_York',
    at: '2026-03-08T23:59:00-04:00',
    enabledAt: '2026-03-01T00:00:00-05:00',
  })
  assert.equal(springForward.points.length, 23)
  assert.equal(springForward.pageCount, 1)
  assert.equal(springForward.points[0].start, '2026-03-08T05:00:00.000Z')
  assert.equal(springForward.points.at(-1).start, '2026-03-09T03:00:00.000Z')
})

test('route: chart=0 and no chart keep the original key set; chart=1 adds only timeline', async () => {
  const { route, dataDir } = await activated({
    state: { enabledAt: '2026-01-01T00:00:00+08:00' },
  })
  try {
    const base = { period: 'total', tz: 'Asia/Shanghai', at: '2026-11-21T10:00:00+08:00' }
    for (const chart of [undefined, '0']) {
      const params = chart === undefined ? base : { ...base, chart }
      const res = await request(route, params)
      assert.equal(res.statusCode, 200)
      const body = JSON.parse(res.body)
      assert.deepEqual(Object.keys(body), OLD_KEYS)
      assert.equal(body.timeline, undefined)
    }

    const res = await request(route, { ...base, chart: '1' })
    assert.equal(res.statusCode, 200)
    const body = JSON.parse(res.body)
    assert.deepEqual(Object.keys(body), [...OLD_KEYS, 'timeline'])
    assert.deepEqual(Object.keys(body.timeline), ['unit', 'page', 'pageCount', 'pageSize', 'points'])
    assert.equal(body.timeline.pageSize, TIMELINE_PAGE_SIZE)
    assert.equal(body.timeline.page, body.timeline.pageCount)
    assert.equal(body.timeline.unit, 'month')
    assert.equal(body.timeline.points.length, 11)
    for (const point of body.timeline.points) {
      assert.deepEqual(Object.keys(point), ['start', 'values'])
      assert.ok(Number.isFinite(Date.parse(point.start)))
      assert.ok(Array.isArray(point.values))
    }

    for (const [period, unit] of [
      ['total', 'month'], ['month', 'month-segment'], ['week', 'day'], ['day', 'hour'],
    ]) {
      const periodRes = await request(route, { ...base, period, chart: '1' })
      assert.equal(periodRes.statusCode, 200)
      assert.equal(JSON.parse(periodRes.body).timeline.unit, unit)
    }
  } finally {
    await rm(dataDir, { recursive: true, force: true })
  }
})

test('route: unknown chart and illegal page answer 400; oversized page clamps', async () => {
  const { route, dataDir } = await activated({
    state: { enabledAt: '2026-01-01T00:00:00+08:00' },
  })
  try {
    const base = { period: 'total', tz: 'Asia/Shanghai', at: '2026-11-21T10:00:00+08:00' }
    for (const chart of ['2', 'yes', '']) {
      const res = await request(route, { ...base, chart })
      assert.equal(res.statusCode, 400, `chart=${chart} must be rejected`)
    }
    for (const page of ['0', '-1', 'abc', '1.5', '']) {
      const res = await request(route, { ...base, chart: '1', page })
      assert.equal(res.statusCode, 400, `page=${page} must be rejected`)
    }
    const noChart = await request(route, { ...base, page: '0' })
    assert.equal(noChart.statusCode, 400)

    const clamp = await request(route, { ...base, chart: '1', page: '999' })
    assert.equal(clamp.statusCode, 200)
    const clampBody = JSON.parse(clamp.body)
    assert.equal(clampBody.timeline.page, clampBody.timeline.pageCount)
    assert.equal(clampBody.timeline.page, 1)
  } finally {
    await rm(dataDir, { recursive: true, force: true })
  }
})

test('route: the owner fence runs before any chart handling', async () => {
  // `page=0` is illegal and `chart=1` builds a timeline; a caller that is not the admitted
  // owner sees neither the 400 nor the chart, only the fence. The old empty-body refusal is
  // gone: on 0.2.3-alpha.3 the plugin's own refusal is this fixed 403 JSON document, while
  // 401/503 are answered by the carrier before this handler is ever dispatched.
    for (const { label, peer } of REFUSALS) {
      const { ctx, route, dataDir } = await activated({ peer })
      try {
        // Through the carrier adapter: `page=0` is a 400 for the owner, and NO_PEER must not
        // inherit a defaulted owner Peer on the way to the handler.
        const res = new FakeRes()
        await ctx.dispatch(SUMMARY_PATH, {
          method: 'GET',
          url: summaryUrl({ period: 'total', tz: 'Asia/Shanghai', chart: '1', page: '0' }),
          headers: {},
        }, res)
        assertFenceRefused(res, `${label}: chart=1&page=0`)
    } finally {
      await rm(dataDir, { recursive: true, force: true })
    }
  }
})

test('route: paging changes only the timeline; totals/rows and old v1 ledger rows stay put', async () => {
  const at = '2026-11-21T10:00:00+08:00'
  const { route, dataDir } = await activated({
    state: { enabledAt: '2024-11-15T00:00:00+08:00' },
    lines: [
      { v: 1, at: '2024-11-20T10:00:00+08:00', provider: 'legacy', model: 'old', status: 'usage', usage: { inputTokens: 1, outputTokens: 2, cacheReadTokens: 0, cacheWriteTokens: 0 } },
      { v: 1, at: '2026-11-20T10:00:00+08:00', provider: 'legacy', model: 'new', status: 'unknown', reason: 'no-usage' },
    ],
  })
  try {
    const base = { period: 'total', tz: 'Asia/Shanghai', at }
    const page1 = JSON.parse((await request(route, { ...base, chart: '1', page: '1' })).body)
    const page2 = JSON.parse((await request(route, { ...base, chart: '1', page: '2' })).body)
    const latest = JSON.parse((await request(route, { ...base, chart: '1' })).body)
    const plain = JSON.parse((await request(route, base)).body)

    assert.equal(page1.timeline.page, 1)
    assert.equal(page1.timeline.pageCount, 2)
    assert.equal(page1.timeline.points.length, 24)
    assert.equal(page2.timeline.page, 2)
    assert.equal(page2.timeline.points.length, 1)
    assert.equal(page2.timeline.points[0].start, '2026-10-31T16:00:00.000Z')
    assert.equal(latest.timeline.page, 2)

    assert.deepEqual(page1.totals, page2.totals)
    assert.deepEqual(page1.totals, latest.totals)
    assert.deepEqual(page1.totals, plain.totals)
    assert.deepEqual(page1.rows, page2.rows)
    assert.deepEqual(page1.rows, latest.rows)
    assert.deepEqual(page1.rows, plain.rows)
    assert.equal(page1.totals.requests, 2)
    assert.equal(page1.totals.totalTokens, 3)

    const oldPoint = page1.timeline.points[0]
    assert.equal(oldPoint.start, '2024-10-31T16:00:00.000Z')
    assert.equal(valueOf(oldPoint, 'legacy', 'old').totalTokens, 3)
    const newPoint = page2.timeline.points[0]
    assert.equal(valueOf(newPoint, 'legacy', 'new').totalTokens, null)
    assert.equal(valueOf(newPoint, 'legacy', 'new').unknownRequests, 1)
    assert.deepEqual(Object.keys(plain), OLD_KEYS)
  } finally {
    await rm(dataDir, { recursive: true, force: true })
  }
})

test('route: chart=1 excludes post-snapshot records from both rows and timeline', async () => {
  const at = '2026-11-21T10:00:00+08:00'
  const { route, dataDir } = await activated({
    state: { enabledAt: '2026-11-01T00:00:00+08:00' },
    lines: [
      { v: 1, at: '2026-11-21T09:00:00+08:00', provider: 'p', model: 'past', status: 'usage', usage: { inputTokens: 1, outputTokens: 1, cacheReadTokens: 0, cacheWriteTokens: 0 } },
      { v: 1, at: '2026-11-21T11:00:00+08:00', provider: 'p', model: 'future', status: 'usage', usage: { inputTokens: 99, outputTokens: 99, cacheReadTokens: 0, cacheWriteTokens: 0 } },
    ],
  })
  try {
    const body = JSON.parse((await request(route, { period: 'day', tz: 'Asia/Shanghai', at, chart: '1' })).body)
    assert.equal(body.totals.requests, 1)
    assert.equal(body.totals.totalTokens, 2)
    assert.deepEqual(body.rows.map((row) => row.model), ['past'])
    assert.equal(body.timeline.points.length, 11)
    assert.equal(body.timeline.points.at(-1).start, '2026-11-21T02:00:00.000Z') // 10:00 local, partial
    assert.deepEqual(body.timeline.points.at(-1).values, [])
    const pastPoint = body.timeline.points.find((point) => point.start === '2026-11-21T01:00:00.000Z')
    assert.equal(valueOf(pastPoint, 'p', 'past').totalTokens, 2)
  } finally {
    await rm(dataDir, { recursive: true, force: true })
  }
})

test('direct aggregate is unchanged when no timeline is requested', () => {
  const body = aggregate({
    records: [usageRecord({ at: '2026-11-21T02:00:00Z', provider: 'p', model: 'm', inputTokens: 1, outputTokens: 2 })],
    period: 'total',
    tz: 'Asia/Shanghai',
    at: '2026-11-21T10:00:00+08:00',
    enabledAt: '2026-01-01T00:00:00Z',
  })
  assert.deepEqual(Object.keys(body), OLD_KEYS)
  assert.equal(body.timeline, undefined)
})
