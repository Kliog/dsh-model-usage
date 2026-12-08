/**
 * Source: 0.2.8 host contract (month-segment / week grain).
 * Historical date windows for 0.2.4: the optional `date=YYYY-MM-DD` anchor on
 * `period=day|week`, local-zone civil boundaries, Monday..Sunday weeks,
 * completed vs. current windows, no future dates or buckets, `enabledAt`
 * clipping, DST 23/25-hour days, and a table/timeline that share one record
 * set. The legacy (no `date`) API is covered by the 0.2.2 host suites.
 *
 * @module usage-host-v023/test/host/date
 */

import assert from 'node:assert/strict'
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'

import {
  SUMMARY_PATH,
  aggregate,
  apply,
  buildTimeline,
  formatCivilDate,
  parseCivilDate,
  resolveWindow,
} from '../../src/host/index.js'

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

/** Ledger line for one helper record. */
function ledgerLine(record) {
  return { v: 1, ...record }
}

/** Total tokens across every value of every timeline point. */
function timelineTokens(timeline) {
  let total = 0
  for (const point of timeline.points) {
    for (const value of point.values) total += value.totalTokens ?? 0
  }
  return total
}

/**
 * The Peer the carrier admits for an `auth: 'required'` route and hands the handler as its
 * third argument (0.2.3-alpha.3). The fake supplies no `connection` service at all: the
 * plugin must decide from this Peer alone.
 */
const OWNER_PEER = Object.freeze({ principal: Object.freeze({ kind: 'owner' }) })

/** Minimal fake of the Cordis context surface the plugin touches. */
class FakeCtx {
  constructor() {
    this.events = []
    this.effects = []
    this.routes = []
    this.warnings = []
    this.logger = { warn: (message) => this.warnings.push(message) }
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

/** Activate the plugin over a temporary data directory, optionally seeded. */
async function activated({ state, lines } = {}) {
  const dataDir = await mkdtemp(join(tmpdir(), 'dsh-model-usage-v023-date-'))
  if (state !== undefined) {
    await writeFile(join(dataDir, 'state.json'), `${JSON.stringify({ v: 1, ...state })}\n`)
  }
  if (lines !== undefined) {
    await writeFile(join(dataDir, 'usage.jsonl'), `${lines.map((line) => JSON.stringify(line)).join('\n')}\n`)
  }
  const ctx = new FakeCtx()
  await apply(ctx, { dataDir })
  const route = ctx.routes.find((candidate) => candidate.path === SUMMARY_PATH)
  return { ctx, dataDir, route }
}

/** Build and invoke one summary request as the admitted owner. */
async function request(route, params, peer = OWNER_PEER) {
  const res = new FakeRes()
  await route.handler({
    method: 'GET',
    url: `${SUMMARY_PATH}?${new URLSearchParams(params)}`,
    headers: {},
  }, res, peer)
  return res
}

test('strict civil date parsing and formatting', () => {
  assert.deepEqual(parseCivilDate('2026-11-23'), { year: 2026, month: 11, day: 23 })
  assert.equal(formatCivilDate(parseCivilDate('2026-01-05')), '2026-01-05')
  for (const bad of ['2026-11-31', '2026-02-29', '2026-13-01', '2026-00-10', '23-11-2026', '2026-1-1', 'x', '', null, undefined]) {
    assert.equal(parseCivilDate(bad), null, String(bad))
  }
  assert.deepEqual(parseCivilDate('2024-02-29'), { year: 2024, month: 2, day: 29 })
})

test('week anchor: Sunday and its Monday share one Monday..Sunday window', () => {
  const at = '2026-11-22T23:30:00+08:00' // Sunday 23:30 local
  const sunday = resolveWindow({ period: 'week', tz: 'Asia/Shanghai', date: '2026-11-22', at })
  const monday = resolveWindow({ period: 'week', tz: 'Asia/Shanghai', date: '2026-11-16', at })
  assert.equal(sunday.start, Date.parse('2026-11-15T16:00:00Z')) // Mon 00:00 +08
  assert.equal(sunday.end, Date.parse('2026-11-22T16:00:00Z')) // next Mon 00:00 +08
  assert.deepEqual(
    { start: sunday.start, end: sunday.end },
    { start: monday.start, end: monday.end },
  )
  assert.equal(sunday.clipped, true) // still Sunday 23:30 inside the week
  assert.equal(sunday.date, '2026-11-22')

  // Sunday 2026-11-15 belongs to the previous Monday's week.
  const previous = resolveWindow({ period: 'week', tz: 'Asia/Shanghai', date: '2026-11-15', at })
  assert.equal(previous.start, Date.parse('2026-11-08T16:00:00Z'))
  assert.equal(previous.end, Date.parse('2026-11-15T16:00:00Z'))
  assert.equal(previous.clipped, false)

  // Next Monday is a future anchor while "now" is still Sunday.
  assert.throws(
    () => resolveWindow({ period: 'week', tz: 'Asia/Shanghai', date: '2026-11-23', at }),
    /future/,
  )
})

test('yesterday is a complete day; today is clipped at now (no future records)', () => {
  const at = '2026-11-23T09:00:00+08:00'
  const records = [
    usageRecord({ at: '2026-11-22T00:00:00+08:00', model: 'yesterday-midnight', inputTokens: 1, outputTokens: 1 }),
    usageRecord({ at: '2026-11-22T23:59:59+08:00', model: 'yesterday-end', inputTokens: 2, outputTokens: 2 }),
    usageRecord({ at: '2026-11-23T00:00:00+08:00', model: 'today-midnight', inputTokens: 4, outputTokens: 4 }),
    usageRecord({ at: '2026-11-23T08:59:00+08:00', model: 'today-before-now', inputTokens: 8, outputTokens: 8 }),
    usageRecord({ at: '2026-11-23T09:00:00+08:00', model: 'today-now', inputTokens: 16, outputTokens: 16 }),
    usageRecord({ at: '2026-11-23T09:01:00+08:00', model: 'today-future', inputTokens: 32, outputTokens: 32 }),
    usageRecord({ at: '2026-11-24T00:01:00+08:00', model: 'tomorrow', inputTokens: 64, outputTokens: 64 }),
  ]
  const base = { records, period: 'day', tz: 'Asia/Shanghai', at }
  const yesterday = aggregate({ ...base, date: '2026-11-22' })
  assert.equal(yesterday.clipped, false)
  assert.equal(yesterday.windowStart, '2026-11-21T16:00:00.000Z')
  assert.equal(yesterday.windowEnd, '2026-11-22T16:00:00.000Z')
  assert.equal(yesterday.totals.requests, 2)
  assert.deepEqual(yesterday.rows.map((row) => row.model).sort(), ['yesterday-end', 'yesterday-midnight'])

  const today = aggregate({ ...base, date: '2026-11-23' })
  assert.equal(today.clipped, true)
  assert.equal(today.windowStart, '2026-11-22T16:00:00.000Z')
  assert.equal(today.windowEnd, '2026-11-23T16:00:00.000Z')
  assert.equal(today.totals.requests, 3) // 00:00, 08:59 and exactly 09:00
  assert.deepEqual(today.rows.map((row) => row.model).sort(), ['today-before-now', 'today-midnight', 'today-now'])

  const timeline = buildTimeline({ ...base, date: '2026-11-23' })
  assert.equal(timeline.unit, 'hour')
  assert.equal(timeline.pageCount, 1)
  assert.equal(timeline.page, 1)
  assert.equal(timeline.points.length, 10) // 00:00 .. 09:00 local
  assert.equal(timeline.points[0].start, '2026-11-22T16:00:00.000Z')
  assert.equal(timeline.points.at(-1).start, '2026-11-23T01:00:00.000Z') // 09:00 local
  assert.equal(timelineTokens(timeline), today.totals.totalTokens)
})

test('future dates are judged in the request zone, not the host zone', () => {
  const at = '2026-11-23T00:30:00+08:00' // still 2026-11-22 11:30 in New York
  assert.doesNotThrow(() => resolveWindow({ period: 'day', tz: 'America/New_York', date: '2026-11-22', at }))
  assert.throws(
    () => resolveWindow({ period: 'day', tz: 'America/New_York', date: '2026-11-23', at }),
    /future/,
  )
  assert.equal(
    resolveWindow({ period: 'day', tz: 'Asia/Shanghai', date: '2026-11-23', at }).clipped,
    true,
  )
})

test('DST fall-back day is 25 real hours; spring-forward day is 23', () => {
  const afterFallBack = '2026-11-02T12:00:00-05:00'
  const fullDay = resolveWindow({
    period: 'day', tz: 'America/New_York', date: '2026-11-01', at: afterFallBack,
  })
  assert.equal(fullDay.start, Date.parse('2026-11-01T04:00:00Z')) // 00:00 EDT
  assert.equal(fullDay.end, Date.parse('2026-11-02T05:00:00Z')) // 00:00 EST
  assert.equal((fullDay.end - fullDay.start) / 3600000, 25)
  assert.equal(fullDay.clipped, false)

  const records = [
    usageRecord({ at: '2026-11-01T04:59:00Z', model: 'before-midnight', inputTokens: 1, outputTokens: 1 }),
    usageRecord({ at: '2026-11-01T05:30:00Z', model: 'first-0130', inputTokens: 2, outputTokens: 2 }),
    usageRecord({ at: '2026-11-01T06:30:00Z', model: 'second-0130', inputTokens: 4, outputTokens: 4 }),
    usageRecord({ at: '2026-11-02T04:59:00Z', model: 'last-minute', inputTokens: 8, outputTokens: 8 }),
    usageRecord({ at: '2026-11-02T05:00:00Z', model: 'next-day', inputTokens: 16, outputTokens: 16 }),
  ]
  const base = { records, period: 'day', tz: 'America/New_York', at: afterFallBack }
  const day = aggregate({ ...base, date: '2026-11-01' })
  assert.equal(day.totals.requests, 4)
  assert.equal(day.totals.totalTokens, 30)
  // 0.2.2 pagination is unchanged: 25 real hour buckets = 24 + 1 across two
  // pages, and an omitted page means the latest page (here the last hour).
  const latest = buildTimeline({ ...base, date: '2026-11-01' })
  assert.equal(latest.unit, 'hour')
  assert.equal(latest.pageSize, 24)
  assert.equal(latest.pageCount, 2)
  assert.equal(latest.page, 2)
  assert.equal(latest.points.length, 1)
  assert.equal(latest.points[0].start, '2026-11-02T04:00:00.000Z')
  const firstPage = buildTimeline({ ...base, date: '2026-11-01', page: 1 })
  assert.equal(firstPage.page, 1)
  assert.equal(firstPage.points.length, 24)
  assert.equal(firstPage.points[0].start, '2026-11-01T04:00:00.000Z')
  assert.equal(firstPage.points.at(-1).start, '2026-11-02T03:00:00.000Z')
  assert.equal(
    timelineTokens(firstPage) + timelineTokens(latest),
    day.totals.totalTokens,
  )
  // The 25th bucket is reachable (not truncated by a 24-point cap).
  assert.equal(
    latest.points[0].values.find((value) => value.model === 'last-minute').totalTokens,
    16,
  )
  assert.equal(buildTimeline({ ...base, date: '2026-11-01', page: 99 }).page, 2)

  const spring = resolveWindow({
    period: 'day', tz: 'America/New_York', date: '2026-03-08', at: '2026-03-09T12:00:00-04:00',
  })
  assert.equal(spring.start, Date.parse('2026-03-08T05:00:00Z'))
  assert.equal(spring.end, Date.parse('2026-03-09T04:00:00Z'))
  assert.equal((spring.end - spring.start) / 3600000, 23)
  const springTimeline = buildTimeline({
    records: [],
    period: 'day',
    tz: 'America/New_York',
    date: '2026-03-08',
    at: '2026-03-09T12:00:00-04:00',
  })
  assert.equal(springTimeline.points.length, 23)
  assert.equal(springTimeline.pageCount, 1)

  const week = resolveWindow({
    period: 'week', tz: 'America/New_York', date: '2026-11-01', at: afterFallBack,
  })
  assert.equal(week.start, Date.parse('2026-10-26T04:00:00Z'))
  assert.equal(week.end, Date.parse('2026-11-02T05:00:00Z'))
  assert.equal(buildTimeline({
    records: [],
    period: 'week',
    tz: 'America/New_York',
    date: '2026-11-01',
    at: afterFallBack,
  }).points.length, 7)
})

test('empty historical windows still return full empty buckets', () => {
  const base = {
    records: [],
    tz: 'Asia/Shanghai',
    at: '2026-11-23T09:00:00+08:00',
    enabledAt: '2026-01-01T00:00:00+08:00',
  }
  const day = buildTimeline({ ...base, period: 'day', date: '2026-11-20' })
  assert.equal(day.pageCount, 1)
  assert.equal(day.points.length, 24)
  assert.equal(day.points[0].start, '2026-11-19T16:00:00.000Z')
  assert.equal(day.points.at(-1).start, '2026-11-20T15:00:00.000Z')
  for (const point of day.points) assert.deepEqual(point.values, [])

  const week = buildTimeline({ ...base, period: 'week', date: '2026-11-16' })
  assert.equal(week.unit, 'day')
  assert.equal(week.pageCount, 1)
  assert.equal(week.points.length, 7)
  assert.equal(week.points[0].start, '2026-11-15T16:00:00.000Z')
  assert.equal(week.points.at(-1).start, '2026-11-21T16:00:00.000Z')
  for (const point of week.points) assert.deepEqual(point.values, [])
})

test('enabledAt is the shared lower clamp for table and timeline', () => {
  const at = '2026-11-23T09:00:00+08:00'
  const enabledAt = '2026-11-23T05:00:00+08:00'
  const records = [
    usageRecord({ at: '2026-11-23T04:00:00+08:00', model: 'before-enabled', inputTokens: 100, outputTokens: 100 }),
    usageRecord({ at: '2026-11-23T05:00:00+08:00', model: 'at-enabled', inputTokens: 1, outputTokens: 1 }),
    usageRecord({ at: '2026-11-23T06:00:00+08:00', model: 'after-enabled', inputTokens: 2, outputTokens: 2 }),
    usageRecord({ at: '2026-11-23T10:00:00+08:00', model: 'future', inputTokens: 200, outputTokens: 200 }),
  ]
  const base = { records, period: 'day', tz: 'Asia/Shanghai', at, enabledAt, date: '2026-11-23' }
  const body = aggregate(base)
  assert.equal(body.totals.requests, 2)
  assert.equal(body.totals.totalTokens, 6)
  const timeline = buildTimeline(base)
  assert.equal(timeline.points.length, 5) // 05:00 .. 09:00 local
  assert.equal(timeline.points[0].start, '2026-11-22T21:00:00.000Z') // 05:00 local
  assert.equal(timelineTokens(timeline), body.totals.totalTokens)

  // A whole window before enabledAt stays consistently empty.
  const emptyBody = aggregate({ ...base, date: '2026-11-22', enabledAt: '2026-11-23T00:00:00+08:00' })
  assert.equal(emptyBody.totals.requests, 0)
  const emptyTimeline = buildTimeline({ ...base, date: '2026-11-22', enabledAt: '2026-11-23T00:00:00+08:00' })
  assert.deepEqual(emptyTimeline.points, [])
  assert.equal(emptyTimeline.pageSize, 24)
  assert.equal(emptyTimeline.page, 1)
  assert.equal(emptyTimeline.pageCount, 1)
})

test('current week stops at now: Monday..today only, table and chart agree', () => {
  const at = '2026-11-25T15:00:00+08:00' // Wednesday
  const records = [
    usageRecord({ at: '2026-11-22T20:00:00+08:00', model: 'previous-sunday', inputTokens: 500, outputTokens: 500 }),
    usageRecord({ at: '2026-11-23T10:00:00+08:00', model: 'monday', inputTokens: 10, outputTokens: 1 }),
    usageRecord({ at: '2026-11-24T10:00:00+08:00', model: 'tuesday', inputTokens: 20, outputTokens: 2 }),
    usageRecord({ at: '2026-11-25T12:00:00+08:00', model: 'wednesday', inputTokens: 40, outputTokens: 4 }),
    usageRecord({ at: '2026-11-25T16:00:00+08:00', model: 'future-same-day', inputTokens: 99, outputTokens: 99 }),
    usageRecord({ at: '2026-11-26T10:00:00+08:00', model: 'future-thursday', inputTokens: 99, outputTokens: 99 }),
  ]
  const base = { records, period: 'week', tz: 'Asia/Shanghai', at, date: '2026-11-23' }
  const body = aggregate(base)
  assert.equal(body.clipped, true)
  assert.equal(body.totals.requests, 3)
  assert.deepEqual(body.rows.map((row) => row.model).sort(), ['monday', 'tuesday', 'wednesday'])
  const timeline = buildTimeline(base)
  assert.equal(timeline.unit, 'day')
  assert.equal(timeline.points.length, 3)
  assert.equal(timeline.points[0].start, '2026-11-22T16:00:00.000Z') // Mon 00:00
  assert.equal(timeline.points.at(-1).start, '2026-11-24T16:00:00.000Z') // Wed 00:00
  assert.equal(timelineTokens(timeline), body.totals.totalTokens)
})

test('date is rejected for total/month and unknown periods still fail', () => {
  const at = '2026-11-23T09:00:00+08:00'
  for (const period of ['total', 'month']) {
    assert.throws(
      () => aggregate({ records: [], period, tz: 'Asia/Shanghai', date: '2026-11-22', at }),
      /day\|week/,
    )
  }
  assert.throws(
    () => aggregate({ records: [], period: 'year', tz: 'Asia/Shanghai', date: '2026-11-22', at }),
    /unsupported period/,
  )
  assert.throws(
    () => aggregate({ records: [], period: 'day', tz: 'Asia/Shanghai', date: '2026-02-30', at }),
    /invalid date/,
  )
})

test('route: dated day/week JSON, 400s, and unchanged legacy key set', async () => {
  const at = '2026-11-22T23:30:00+08:00' // Sunday 23:30 local
  const { route, dataDir } = await activated({
    state: { enabledAt: '2026-01-01T00:00:00+08:00' },
    lines: [
      ledgerLine(usageRecord({ at: '2026-11-20T12:00:00+08:00', model: 'friday', inputTokens: 3, outputTokens: 4 })),
      ledgerLine(usageRecord({ at: '2026-11-22T12:00:00+08:00', model: 'sunday', inputTokens: 5, outputTokens: 6 })),
      ledgerLine(usageRecord({ at: '2026-11-23T08:00:00+08:00', model: 'future-monday', inputTokens: 99, outputTokens: 99 })),
    ],
  })
  try {
    const legacy = await request(route, { period: 'day', tz: 'Asia/Shanghai', at, chart: '1' })
    assert.equal(legacy.statusCode, 200)
    assert.deepEqual(Object.keys(JSON.parse(legacy.body)), [
      'period', 'tz', 'enabledAt', 'generatedAt', 'totals', 'rows', 'timeline',
    ])

    const res = await request(route, {
      period: 'week', tz: 'Asia/Shanghai', at, date: '2026-11-22', chart: '1',
    })
    assert.equal(res.statusCode, 200)
    const body = JSON.parse(res.body)
    assert.deepEqual(Object.keys(body), [
      'period', 'tz', 'enabledAt', 'generatedAt', 'totals', 'rows',
      'date', 'windowStart', 'windowEnd', 'clipped', 'timeline',
    ])
    assert.equal(body.date, '2026-11-22')
    assert.equal(body.windowStart, '2026-11-15T16:00:00.000Z')
    assert.equal(body.windowEnd, '2026-11-22T16:00:00.000Z')
    assert.equal(body.clipped, true)
    assert.equal(body.totals.requests, 2)
    assert.equal(body.timeline.page, 1)
    assert.equal(body.timeline.pageCount, 1)
    assert.equal(body.timeline.points.length, 7)

    const pastDay = JSON.parse((await request(route, {
      period: 'day', tz: 'Asia/Shanghai', at, date: '2026-11-20', chart: '0',
    })).body)
    assert.equal(pastDay.totals.requests, 1)
    assert.equal(pastDay.timeline, undefined)
    assert.equal(pastDay.clipped, false)

    for (const params of [
      { period: 'day', tz: 'Asia/Shanghai', at, date: '2026-11-23' },
      { period: 'total', tz: 'Asia/Shanghai', at, date: '2026-11-22' },
      { period: 'month', tz: 'Asia/Shanghai', at, date: '2026-11-22' },
      { period: 'day', tz: 'Asia/Shanghai', at, date: '2026-02-30' },
    ]) {
      const bad = await request(route, params)
      assert.equal(bad.statusCode, 400, JSON.stringify(params))
    }
    const future = await request(route, { period: 'day', tz: 'Asia/Shanghai', at, date: '2026-11-23' })
    assert.match(future.body, /future/)
  } finally {
    await rm(dataDir, { recursive: true, force: true })
  }
})
