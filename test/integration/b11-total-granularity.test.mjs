/**
 * b11 — 0.2.8 total-granularity + month-segment integration (maintainer-owned),
 * retained and re-run unchanged by 0.2.9 (the release adds no statistics change).
 *
 * Written against the contract as the 0.2.8 host actually landed it, which
 * sharpens the early wording of the goal in one place: the four within-month
 * segments are the MONTH window's own chart, while `granularity` is the TOTAL
 * window's chart grain.
 *
 * Contract under test:
 *  - `GET /api/dsh-model-usage/summary` gains an OPTIONAL `granularity=month|
 *    week|day`, honored for `period=total` only. An unknown token, an empty
 *    value, or `granularity` paired with day/week/month is a 400 produced by
 *    parameter validation before the ledger is read — never a silently ignored
 *    query parameter and never a JSON aggregation payload.
 *  - `timeline.unit` gains `week` (total grain=week) and `month-segment`
 *    (period=month). The full unit set is month|week|day|month-segment|hour.
 *  - Omitting `granularity` reproduces the 0.2.7 total chart byte-for-byte:
 *    `unit: 'month'`, and the body key order stays
 *    [period, tz, enabledAt, generatedAt, totals, rows] with NO `granularity`
 *    echo. A supplied grain echoes a top-level `granularity` key.
 *  - `period=month` now charts the four fixed segments — days 1-7, 8-14, 15-21
 *    and 22 to the last day of that month — instead of 0.2.7's day-by-day
 *    buckets. Segment 4 is length-driven (28-31 days), never a fifth bucket, and
 *    ends exactly at the next month's first local midnight, so the buckets are
 *    contiguous and no day is counted in two neighbouring segments (the
 *    end-day chart overlap the user ruled out).
 *  - A `week` bucket is a 7-day Monday-Sunday civil week; a month never renders
 *    more than 4 points and always fits one page.
 *  - Paging stays 24 buckets per page at every grain (`pageSize: 24`,
 *    `pageCount = ceil(real buckets / 24)`, omitted page = latest, out-of-range
 *    page clamps).
 *  - The table always aggregates the FULL selected period, independent of
 *    `granularity`, of the month segment shape, and of the chart page: Σ chart
 *    buckets === table total in every configuration.
 */
import { existsSync } from 'node:fs'
import test from 'node:test'
import {
  appendUsageRow, DIST_HOST, findSummaryRoute, loadHost, makeFakeCtx, mockReq,
  mockRes, parseJson, ROUTE_PATH, seedEnabledAt, tempDshHome,
} from './helpers.mjs'

const hostReady = existsSync(DIST_HOST)
const skip = hostReady ? false : 'dist/index.js not built yet (waiting for the final 0.2.9 host source)'

const TZ = 'Asia/Shanghai'
/** Local 2026-11-30 noon: a complete November for the month-segment fixture. */
const NOV_AT = '2026-11-30T04:00:00.000Z'
/** Local 2026-12-15 noon: reference for the long total-window fixtures. */
const LONG_AT = '2026-12-15T04:00:00.000Z'
const ENABLE = Date.UTC(2020, 0, 1, 0, 0, 0)
/** Asia/Shanghai is UTC+8 all year, so 04:00Z is always local noon: no DST trap. */
function noonLocal(isoDate) {
  return `${isoDate}T04:00:00.000Z`
}
function row(at, model = 'deepseek-chat') {
  return {
    v: 1, at, provider: 'deepseek', model, status: 'usage',
    usage: { inputTokens: 10, outputTokens: 5, cacheReadTokens: 0, cacheWriteTokens: 0 },
  }
}
function daysInRange(startYmd, endYmd) {
  const out = []
  const cursor = new Date(`${startYmd}T00:00:00.000Z`)
  const end = new Date(`${endYmd}T00:00:00.000Z`)
  while (cursor <= end) {
    out.push(cursor.toISOString().slice(0, 10))
    cursor.setUTCDate(cursor.getUTCDate() + 1)
  }
  return out
}
const NOVEMBER_ROWS = daysInRange('2026-11-01', '2026-11-30').map(d => row(noonLocal(d)))
const TOTAL_DAYS = 30

async function setup(t, name, rows, { enabledAt = ENABLE } = {}) {
  const [home, dispose] = tempDshHome(`b11-${name}`)
  t.after(dispose)
  seedEnabledAt(home, enabledAt)
  for (const each of rows) appendUsageRow(home, each)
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

/** Local civil parts of an ISO instant in `tz` — the same calendar the Host uses. */
function localParts(iso, tz = TZ) {
  const fmt = new Intl.DateTimeFormat('en-GB', {
    timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit', weekday: 'short', hour: '2-digit',
  })
  const out = {}
  for (const part of fmt.formatToParts(new Date(iso))) {
    if (part.type !== 'literal') out[part.type] = part.value
  }
  return {
    year: Number(out.year),
    month: Number(out.month),
    day: Number(out.day),
    weekday: out.weekday, // Mon | Tue | … | Sun
    hour: Number(String(out.hour).replace(/\D/g, '')),
  }
}

/** Walk every chart page in ascending page order and return the points in order. */
async function allPages(handler, baseQuery) {
  const first = await ok(handler, `${baseQuery}&chart=1`)
  const timeline = first.timeline
  if (timeline.pageSize !== 24) throw new Error(`${baseQuery}: pageSize must stay 24, got ${timeline.pageSize}`)
  // An omitted `page` is the LATEST page, so it cannot seed the walk: collect
  // pages 1..pageCount in order instead (page 1 is the oldest bucket page).
  const points = []
  for (let page = 1; page <= timeline.pageCount; page += 1) {
    const next = page === timeline.pageCount && page === timeline.page
      ? first
      : await ok(handler, `${baseQuery}&chart=1&page=${page}`)
    if (next.timeline.page !== page) throw new Error(`page ${page} echoed ${next.timeline.page}`)
    if (next.timeline.points.length > 24) throw new Error(`page ${page} carried ${next.timeline.points.length} points`)
    points.push(...next.timeline.points)
  }
  return { body: first, points, timeline }
}

function pointRequests(points) {
  let requests = 0
  for (const point of points) for (const value of point.values) requests += value.requests ?? 0
  return requests
}

// ---------------------------------------------------------------------------
// 1. The parameter is total-only and value-strict, and a rejection is a
//    validation 400 (the 200 path always answers application/json).
// ---------------------------------------------------------------------------
test('granularity is total-only and value-strict, never silently ignored', { skip }, async (t) => {
  const { handler } = await setup(t, 'validation', NOVEMBER_ROWS)
  const rejected = [
    'period=week&granularity=month',
    'period=day&granularity=day',
    'period=month&granularity=week',
    'period=total&granularity=hour',
    'period=total&granularity=',
    'period=total&granularity=MONTH',
    'period=total&granularity=month-',
    'period=total&granularity=month,week',
    'period=total&granularity=0',
    'period=total&granularity=segment',
  ]
  for (const queryString of rejected) {
    const res = await query(handler, queryString)
    if (res.statusCode !== 400) throw new Error(`${queryString}: expected 400, got ${res.statusCode} ${String(res.body)}`)
    if (/application\/json/i.test(String(res.headers?.['content-type'] ?? ''))) {
      throw new Error(`${queryString}: a rejected grain must be a validation 400, not a JSON aggregation payload`)
    }
    // 400 before the ledger is read means no aggregation fields at all.
    if (/"totals"|"rows"|"timeline"/.test(String(res.body))) {
      throw new Error(`${queryString}: the 400 body must not carry an aggregation payload`)
    }
  }
  for (const grain of ['month', 'week', 'day']) {
    const body = await ok(handler, `period=total&tz=${TZ}&at=${LONG_AT}&granularity=${grain}&chart=1`)
    if (body.period !== 'total') throw new Error(`period must stay total, got ${body.period}`)
    if (body.granularity !== grain) throw new Error(`granularity=${grain} must echo as a top-level key, got ${JSON.stringify(body.granularity)}`)
  }
  // `period` still defaults to total, so granularity alone is legal.
  const defaulted = await ok(handler, `tz=${TZ}&at=${LONG_AT}&granularity=month&chart=1`)
  if (defaulted.period !== 'total') throw new Error(`omitted period must default to total, got ${defaulted.period}`)
})

// ---------------------------------------------------------------------------
// 2. Unit table: the two new units, and the 0.2.7 default that must not move.
// ---------------------------------------------------------------------------
test('timeline.unit gains week and month-segment; omitted grain keeps the 0.2.7 total chart', { skip }, async (t) => {
  const { handler } = await setup(t, 'units', NOVEMBER_ROWS)
  const omitted = await ok(handler, `period=total&tz=${TZ}&at=${LONG_AT}&chart=1`)
  if (omitted.timeline.unit !== 'month') {
    throw new Error(`omitting granularity must reproduce the 0.2.7 total unit 'month', got '${omitted.timeline.unit}'`)
  }
  if (omitted.granularity !== undefined) {
    throw new Error(`an omitted granularity must not be echoed (0.2.7 body), got ${JSON.stringify(omitted.granularity)}`)
  }
  // 0.2.7 appends `timeline` last (body.timeline = ...), so the no-grain chart=1
  // body is exactly the 0.2.7 key set and order, with no `granularity` echo.
  if (Object.keys(omitted).join(',') !== 'period,tz,enabledAt,generatedAt,totals,rows,timeline') {
    throw new Error(`the no-grain body key order must stay 0.2.7, got ${Object.keys(omitted).join(',')}`)
  }
  const expected = { month: 'month', week: 'week', day: 'day' }
  for (const [grain, unit] of Object.entries(expected)) {
    const body = await ok(handler, `period=total&tz=${TZ}&at=${LONG_AT}&granularity=${grain}&chart=1`)
    if (body.timeline.unit !== unit) {
      throw new Error(`granularity=${grain}: timeline.unit must be '${unit}', got '${body.timeline.unit}'`)
    }
    if (body.timeline.pageSize !== 24) throw new Error(`granularity=${grain}: pageSize must stay 24`)
  }
  // The new month-segment unit belongs to period=month (0.2.7 charted it 'day').
  const monthBody = await ok(handler, `period=month&tz=${TZ}&at=${NOV_AT}&chart=1`)
  if (monthBody.timeline.unit !== 'month-segment') {
    throw new Error(`period=month must now chart month segments, got unit '${monthBody.timeline.unit}'`)
  }
  // week/day windows keep their own units untouched.
  for (const [period, unit] of [['day', 'hour'], ['week', 'day']]) {
    const body = await ok(handler, `period=${period}&tz=${TZ}&at=${NOV_AT}&chart=1`)
    if (body.timeline.unit !== unit) throw new Error(`period=${period}: unit must stay '${unit}', got '${body.timeline.unit}'`)
  }
  // No period accepts a grain except total.
  const monthGrain = await query(handler, `period=month&tz=${TZ}&at=${NOV_AT}&granularity=day`)
  if (monthGrain.statusCode !== 400) throw new Error(`period=month must reject granularity, got ${monthGrain.statusCode}`)
})

// ---------------------------------------------------------------------------
// 3. The month is exactly four segments: 1-7, 8-14, 15-21, 22..month-end,
//    contiguous and non-overlapping, on a 30-day November.
// ---------------------------------------------------------------------------
test('period=month charts four non-overlapping segments 1-7, 8-14, 15-21, 22..month-end', { skip }, async (t) => {
  const { handler } = await setup(t, 'segments', NOVEMBER_ROWS)
  const { points, timeline } = await allPages(handler, `period=month&tz=${TZ}&at=${NOV_AT}`)
  if (timeline.unit !== 'month-segment') throw new Error(`unit: ${timeline.unit}`)
  if (timeline.pageCount !== 1) throw new Error(`a month is at most 4 buckets: pageCount ${timeline.pageCount}`)
  if (points.length !== 4) throw new Error(`2026-11 must produce exactly 4 segments, got ${points.length}`)
  const starts = points.map(p => Date.parse(p.start))
  for (let i = 1; i < starts.length; i += 1) {
    if (!(starts[i] > starts[i - 1])) throw new Error(`segment ${i} (${points[i].start}) does not follow ${points[i - 1].start}`)
  }
  // Segment openings are the fixed civil days 1/8/15/22 at local 00:00.
  const days = points.map(p => localParts(p.start))
  for (const [index, parts] of days.entries()) {
    if (parts.day !== [1, 8, 15, 22][index]) {
      throw new Error(`segment ${index} must open on local day ${[1, 8, 15, 22][index]}, got ${parts.day} (${points[index].start})`)
    }
    if (parts.hour !== 0) throw new Error(`segment ${index} must open at local 00:00, got ${parts.hour}`)
    if (parts.month !== 11 || parts.year !== 2026) throw new Error(`segment ${index} left the month window: ${JSON.stringify(parts)}`)
  }
  // Partition identity over a complete 30-day month: every day lands in exactly
  // one segment. 30 requests in, 30 counted out — no double-count at the
  // month-end, no dropped day.
  const summed = pointRequests(points)
  if (summed !== TOTAL_DAYS) {
    throw new Error(`Σ month-segment buckets ${summed} != ${TOTAL_DAYS} seeded days (a double-counted or dropped end day)`)
  }
  const table = await ok(handler, `period=month&tz=${TZ}&at=${NOV_AT}`)
  if (table.totals.requests !== TOTAL_DAYS) {
    throw new Error(`the month table must aggregate the full month (${TOTAL_DAYS}), got ${table.totals.requests}`)
  }
  // Segment 4 is length-driven: it must absorb days 22-30 and stop there, so a
  // record on the last day of the month is counted once and never bleeds into
  // the next month's first segment.
  const last = points[3]
  const lastDayCount = last.values.reduce((sum, value) => sum + (value.requests ?? 0), 0)
  if (lastDayCount !== 9) throw new Error(`segment 4 must cover days 22-30 (9 rows), counted ${lastDayCount}`)
  // A 31-day month must still be four segments, with segment 4 = 22..31.
  const january = await ok(handler, `period=month&tz=${TZ}&at=2026-01-31T04:00:00.000Z&chart=1`)
  if (january.timeline.unit !== 'month-segment') throw new Error(`January unit: ${january.timeline.unit}`)
  if (january.timeline.points.length !== 4) throw new Error(`a 31-day month must still give 4 segments, got ${january.timeline.points.length}`)
  for (const point of january.timeline.points) {
    const parts = localParts(point.start)
    if (![1, 8, 15, 22].includes(parts.day)) throw new Error(`illegal January segment start: ${point.start}`)
    if (parts.month !== 1) throw new Error(`January segment left the month window: ${point.start}`)
  }
})

// ---------------------------------------------------------------------------
// 4. The total week grain buckets are 7-day Monday-Sunday civil weeks.
// ---------------------------------------------------------------------------
test('total granularity=week buckets are Monday-starting 7-day civil weeks', { skip }, async (t) => {
  const { handler } = await setup(t, 'weeks', NOVEMBER_ROWS)
  const { points, timeline } = await allPages(handler, `period=total&tz=${TZ}&at=${LONG_AT}&granularity=week`)
  if (timeline.unit !== 'week') throw new Error(`unit: ${timeline.unit}`)
  if (points.length < 2) throw new Error(`expected several week buckets, got ${points.length}`)
  for (const point of points) {
    const parts = localParts(point.start)
    if (parts.weekday !== 'Mon') throw new Error(`week bucket must start on a local Monday, got ${parts.weekday} (${point.start})`)
    if (parts.hour !== 0) throw new Error(`week bucket must start at local 00:00, got ${parts.hour} (${point.start})`)
  }
  const starts = points.map(p => Date.parse(p.start))
  for (let i = 1; i < starts.length; i += 1) {
    const gapDays = Math.round((starts[i] - starts[i - 1]) / 86400000)
    if (gapDays !== 7) throw new Error(`week buckets must be 7 days apart, got ${gapDays} (${points[i - 1].start} -> ${points[i].start})`)
  }
  // Partition identity for the week grain too.
  const table = await ok(handler, `period=total&tz=${TZ}&at=${LONG_AT}&granularity=week`)
  if (pointRequests(points) !== table.totals.requests) {
    throw new Error(`Σ week buckets ${pointRequests(points)} != table ${table.totals.requests}`)
  }
})

// ---------------------------------------------------------------------------
// 5. The table is granularity-independent and page-independent: it always
//    aggregates the full selected period, and the chart partitions it.
// ---------------------------------------------------------------------------
test('the table aggregates the full period regardless of grain or page', { skip }, async (t) => {
  const { handler } = await setup(t, 'partition', NOVEMBER_ROWS)
  const baseline = await ok(handler, `period=total&tz=${TZ}&at=${LONG_AT}`)
  const baselineRequests = baseline.totals.requests
  if (baselineRequests !== TOTAL_DAYS) {
    throw new Error(`fixture: expected ${TOTAL_DAYS} requests in the full period, table says ${baselineRequests}`)
  }
  const baselineRows = JSON.stringify(baseline.rows)
  for (const grain of ['month', 'week', 'day']) {
    const whole = await ok(handler, `period=total&tz=${TZ}&at=${LONG_AT}&granularity=${grain}`)
    if (whole.totals.requests !== baselineRequests) {
      throw new Error(`granularity=${grain}: the table must still aggregate the FULL period (${baselineRequests}), got ${whole.totals.requests}`)
    }
    if (JSON.stringify(whole.rows) !== baselineRows) {
      throw new Error(`granularity=${grain}: rows must be granularity-independent`)
    }
    const { points } = await allPages(handler, `period=total&tz=${TZ}&at=${LONG_AT}&granularity=${grain}`)
    const summed = pointRequests(points)
    if (summed !== baselineRequests) {
      throw new Error(`granularity=${grain}: Σ chart buckets ${summed} != full-period table ${baselineRequests} (a double-counted or dropped day)`)
    }
    // The table must not move between chart pages either.
    const page1 = await ok(handler, `period=total&tz=${TZ}&at=${LONG_AT}&granularity=${grain}&chart=1&page=1`)
    if (page1.totals.requests !== baselineRequests) {
      throw new Error(`granularity=${grain}: totals changed on chart page 1 — the table must stay full-period`)
    }
  }
})

// ---------------------------------------------------------------------------
// 6. Paging stays 24 buckets per page at every grain, with the 0.2.2 semantics:
//    pageCount = ceil(real/24), omitted page = latest, out-of-range page clamps.
//    Jan 2024 .. Jun 2026 = 30 natural months, 30*4 = 120 month segments.
// ---------------------------------------------------------------------------
test('paging is 24 buckets per page at every grain and clamps out-of-range pages', { skip }, async (t) => {
  const rows = daysInRange('2024-01-01', '2026-06-30').map(d => row(noonLocal(d)))
  const { handler } = await setup(t, 'paging', rows, { enabledAt: Date.UTC(2023, 11, 31, 16, 0, 0) })
  const reference = '2026-06-30T04:00:00.000Z'
  const cases = [
    ['total', `period=total&tz=${TZ}&at=${reference}&granularity=month&chart=1`, 30, 'month'],
    ['total', `period=total&tz=${TZ}&at=${reference}&granularity=week&chart=1`, null, 'week'],
    ['total', `period=total&tz=${TZ}&at=${reference}&granularity=day&chart=1`, 911, 'day'],
    ['total', `period=total&tz=${TZ}&at=${reference}&chart=1`, 30, 'month (omitted grain)'],
  ]
  for (const [period, q, realBuckets, label] of cases) {
    const first = await ok(handler, q)
    const timeline = first.timeline
    if (timeline.pageSize !== 24) throw new Error(`${label}: pageSize ${timeline.pageSize}`)
    if (timeline.points.length > 24) throw new Error(`${label}: a page carried ${timeline.points.length} points`)
    if (realBuckets !== null) {
      const expectedPages = Math.ceil(realBuckets / 24)
      if (timeline.pageCount !== expectedPages) {
        throw new Error(`${label}: pageCount ${timeline.pageCount} != ceil(${realBuckets}/24)=${expectedPages}`)
      }
      if (timeline.page !== expectedPages) {
        throw new Error(`${label}: an omitted page must return the latest page (${expectedPages}), got ${timeline.page}`)
      }
    }
    const clamped = await ok(handler, `${q}&page=${timeline.pageCount + 50}`)
    if (clamped.timeline.page !== timeline.pageCount) {
      throw new Error(`${label}: out-of-range page must clamp to ${timeline.pageCount}, got ${clamped.timeline.page}`)
    }
    if (clamped.timeline.pageCount !== timeline.pageCount) throw new Error(`${label}: pageCount moved between requests`)
    const firstPage = await ok(handler, `${q}&page=1`)
    if (firstPage.totals.requests !== clamped.totals.requests) {
      throw new Error(`${label}: totals changed between chart pages — the table must stay full-period`)
    }
  }
  // 120 month segments need 5 pages; month segments themselves never paginate.
  const monthSegments = await ok(handler, `period=month&tz=${TZ}&at=${reference}&chart=1`)
  if (monthSegments.timeline.pageCount !== 1 || monthSegments.timeline.points.length > 4) {
    throw new Error(`a single month must fit one page of ≤4 segments, got ${monthSegments.timeline.pageCount} pages / ${monthSegments.timeline.points.length} points`)
  }
})

// ---------------------------------------------------------------------------
// 7. The dated day/week history surface from 0.2.3-0.2.7 is undisturbed, and
//    `granularity` never unlocks a window the old contract refused.
// ---------------------------------------------------------------------------
test('the dated day/week history surface is undisturbed by granularity', { skip }, async (t) => {
  const { handler } = await setup(t, 'undisturbed', NOVEMBER_ROWS)
  const dated = await ok(handler, `period=week&tz=${TZ}&at=${NOV_AT}&date=2026-11-16&chart=1`)
  if (dated.timeline.unit !== 'day') throw new Error(`dated week chart must keep unit 'day', got '${dated.timeline.unit}'`)
  if (dated.date !== '2026-11-16') throw new Error(`dated echo: ${dated.date}`)
  if (localParts(dated.windowStart).weekday !== 'Mon') {
    throw new Error(`dated week window must still start on Monday, got ${localParts(dated.windowStart).weekday}`)
  }
  // period=total still refuses `date` exactly as in 0.2.7 …
  const badDate = await query(handler, `period=total&tz=${TZ}&at=${NOV_AT}&date=2026-11-16`)
  if (badDate.statusCode !== 400) throw new Error(`total+date must stay 400, got ${badDate.statusCode}`)
  // … and adding a grain does not change that, in either combination order.
  const badBoth = await query(handler, `period=total&tz=${TZ}&at=${NOV_AT}&date=2026-11-16&granularity=month`)
  if (badBoth.statusCode !== 400) throw new Error(`total+date+granularity must stay 400, got ${badBoth.statusCode}`)
  const grainDate = await query(handler, `period=week&tz=${TZ}&at=${NOV_AT}&date=2026-11-16&granularity=week`)
  if (grainDate.statusCode !== 400) throw new Error(`week+granularity must stay 400, got ${grainDate.statusCode}`)
})
