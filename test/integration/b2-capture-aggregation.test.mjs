/**
 * b2 — capture + aggregation integration: drive the real `llm/stream`
 * listener with synthetic adapter streams at controlled instants, then query
 * the summary route for the four windows and check time-zone calendar math,
 * enabledAt gating, unknown-request counting, and row aggregation.
 */
import { existsSync, writeFileSync } from 'node:fs'
import test from 'node:test'
import {
  appendUsageRow, dayStartTz, DIST_HOST, findSummaryRoute, freezeNow, loadHost,
  makeFakeCtx, mockReq, mockRes, monthStartTz, parseJson, readState, readUsageRows,
  ROUTE_PATH, seedEnabledAt, tempDshHome, TOTALS_FIELDS, weekStartTz,
} from './helpers.mjs'

const hostReady = existsSync(DIST_HOST)

// Reference clock: 2026-11-01T18:30:00Z == 2026-11-02 02:30 Asia/Shanghai (Monday).
const T_NOW = Date.UTC(2026, 10, 1, 18, 30, 0)
const T_ENABLE = Date.UTC(2026, 9, 20, 0, 0, 0) // 2026-10-20T00:00Z
// +08 month window starts 2026-10-31T16:00Z; the UTC month would start 11-01T00:00Z.
const T_R1 = T_NOW - 3_600_000 // in +08 day/week/month
const T_R2 = Date.UTC(2026, 10, 1, 5, 0, 0) // 11-01 13:00 +08: month only
const T_R3 = Date.UTC(2026, 9, 31, 20, 0, 0) // 11-01 04:00 +08: month only (UTC-month bug excludes this)
const CHAT_USAGE = { inputTokens: 100, outputTokens: 50, cacheReadTokens: 40, cacheWriteTokens: 10 }
const REASONER_USAGE = { inputTokens: 10, outputTokens: 5 }

/** One synthetic adapter dispatch through the real observer. */
async function dispatch(listener, { provider, model, usage, atMs }) {
  const restore = freezeNow(atMs)
  try {
    const chunks = usage === undefined
      ? [{ type: 'finish', reason: { kind: 'stop' } }]
      : [{ type: 'usage', usage }, { type: 'finish', reason: { kind: 'stop' } }]
    const stream = listener({ provider, model }, async function* downstream() {
      yield* chunks
    })
    for await (const chunk of stream) void chunk // drain: settles the record
  } finally {
    restore()
  }
}

/** Query one window (clock frozen at T_NOW) and parse the JSON body. */
async function query(handler, period, tz = 'Asia/Shanghai') {
  const restore = freezeNow(T_NOW)
  try {
    const res = mockRes()
    await handler(mockReq('GET', `${ROUTE_PATH}?period=${period}&tz=${encodeURIComponent(tz)}`), res)
    if (res.statusCode !== 200) throw new Error(`${period}: expected 200, got ${res.statusCode} ${String(res.body)}`)
    return parseJson(res)
  } finally {
    restore()
  }
}

test('capture, storage, and window aggregation', { skip: hostReady ? false : 'dist/index.js not built yet (waiting for npm run build)' }, async t => {
  const [home, dispose] = tempDshHome('b2')
  t.after(dispose)
  seedEnabledAt(home, T_ENABLE)

  const mod = await loadHost(home)
  const ctx = makeFakeCtx()
  await mod.apply(ctx, {})

  const listener = ctx.__listeners.get('llm/stream')?.[0]
  if (typeof listener !== 'function') {
    throw new Error(`llm/stream listener not registered; got events: ${[...ctx.__listeners.keys()].join(', ')}`)
  }
  const route = findSummaryRoute(ctx)
  const handler = route.handler

  await dispatch(listener, { provider: 'deepseek', model: 'deepseek-chat', usage: CHAT_USAGE, atMs: T_R1 })
  await dispatch(listener, { provider: 'deepseek', model: 'deepseek-chat', usage: CHAT_USAGE, atMs: T_R2 })
  await dispatch(listener, { provider: 'deepseek', model: 'deepseek-chat', usage: CHAT_USAGE, atMs: T_R3 })
  await dispatch(listener, { provider: 'deepseek', model: 'deepseek-reasoner', usage: REASONER_USAGE, atMs: T_NOW })
  // Lost/absent provider usage: counted, never padded to zero.
  await dispatch(listener, { provider: 'deepseek', model: 'deepseek-chat', usage: undefined, atMs: T_NOW })

  // readAll() waits for the write chain, so querying first guarantees the
  // ledger file is flushed before we inspect it directly.
  const firstQuery = await query(handler, 'total')
  if (firstQuery.totals.requests !== 5) {
    throw new Error(`listener recorded ${firstQuery.totals.requests} requests, expected 5`)
  }

  const storage = readUsageRows(home)
  if (storage.length !== 5) throw new Error(`ledger rows: expected 5, got ${storage.length}`)
  const unknownRows = storage.filter(row => row.status === 'unknown')
  if (unknownRows.length !== 1) throw new Error(`unknown rows: expected 1, got ${unknownRows.length}`)
  if (storage.some(row => 'sessionId' in row || 'session' in row)) {
    throw new Error('ledger rows must not carry session identifiers')
  }
  if (storage.some(row => typeof row.at !== 'string' || !Number.isFinite(Date.parse(row.at)))) {
    throw new Error('ledger rows must carry an ISO `at` instant')
  }

  t.test('window membership: total=5, month=5, week=3, day=3 in Asia/Shanghai', async () => {
    const expected = { total: 5, month: 5, week: 3, day: 3 }
    for (const [period, requests] of Object.entries(expected)) {
      const body = await query(handler, period)
      if (body.totals.requests !== requests) {
        throw new Error(`${period}: requests ${body.totals.requests} != ${requests} (check tz calendar math)`)
      }
      if (body.period !== period) throw new Error(`${period}: period echo ${body.period}`)
      // month=5 discriminates the Asia/Shanghai month start (UTC-month math would answer 4).
    }
  })

  t.test('reference boundaries match the independent tz math', () => {
    const monthStart = monthStartTz(T_NOW, 'Asia/Shanghai')
    const weekStart = weekStartTz(T_NOW, 'Asia/Shanghai')
    const dayStart = dayStartTz(T_NOW, 'Asia/Shanghai')
    if (!(monthStart < weekStart && weekStart === dayStart)) {
      throw new Error(`reference math inconsistent: month=${monthStart} week=${weekStart} day=${dayStart}`)
    }
    if (monthStart !== Date.UTC(2026, 9, 31, 16, 0, 0)) {
      throw new Error(`month start should be 2026-10-31T16:00Z, got ${new Date(monthStart).toISOString()}`)
    }
    if (weekStart !== Date.UTC(2026, 10, 1, 16, 0, 0)) {
      throw new Error(`week start should be 2026-11-01T16:00Z (Mon 00:00 +08), got ${new Date(weekStart).toISOString()}`)
    }
  })

  t.test('token totals: known usage summed, unknown contributes nothing', async () => {
    const body = await query(handler, 'total')
    // Per record: uncached=100, cr=40, cw=10, out=50, derived total=200 (chat x3);
    // reasoner: uncached=10, out=5, total=15.
    const expected = {
      requests: 5,
      unknownRequests: 1,
      uncachedInputTokens: 310,
      cacheReadTokens: 120,
      cacheWriteTokens: 30,
      outputTokens: 155,
      totalTokens: 615,
    }
    for (const field of TOTALS_FIELDS) {
      if (body.totals[field] !== expected[field]) {
        throw new Error(`totals.${field}: ${body.totals[field]} != ${expected[field]}`)
      }
    }
  })

  t.test('rows: provider/model split, sorted by total desc, sums equal totals', async () => {
    const body = await query(handler, 'total')
    if (body.rows.length !== 2) throw new Error(`rows: expected 2, got ${body.rows.length}`)
    const [chat, reasoner] = body.rows
    if (chat.provider !== 'deepseek' || chat.model !== 'deepseek-chat') throw new Error(`row[0]: ${JSON.stringify(chat)}`)
    if (reasoner.model !== 'deepseek-reasoner') throw new Error(`row[1]: ${JSON.stringify(reasoner)}`)
    if (chat.requests !== 4 || chat.unknownRequests !== 1) {
      throw new Error(`chat row counters: ${chat.requests}/${chat.unknownRequests}`)
    }
    if (reasoner.requests !== 1) throw new Error(`reasoner requests: ${reasoner.requests}`)
    if (chat.totalTokens !== 600 || reasoner.totalTokens !== 15) {
      throw new Error(`row totals: ${chat.totalTokens}/${reasoner.totalTokens}`)
    }
    if (chat.totalTokens <= reasoner.totalTokens) throw new Error('rows must sort by totalTokens descending')
    for (const row of body.rows) {
      for (const field of TOTALS_FIELDS) {
        if (typeof row[field] !== 'number') throw new Error(`row missing numeric ${field}`)
      }
    }
    const sum = (field) => body.rows.reduce((acc, row) => acc + row[field], 0)
    for (const field of TOTALS_FIELDS) {
      if (sum(field) !== body.totals[field]) throw new Error(`rows ${field} sum ${sum(field)} != totals ${body.totals[field]}`)
    }
  })

  t.test('read-time enabledAt filter ignores pre-enable ledger rows', async () => {
    const before = await query(handler, 'total')
    const cloned = { ...readUsageRows(home)[0] }
    cloned.at = new Date(T_ENABLE - 86_400_000).toISOString()
    appendUsageRow(home, cloned)
    const after = await query(handler, 'total')
    if (after.totals.requests !== before.totals.requests) {
      throw new Error(`pre-enable row counted: ${before.totals.requests} -> ${after.totals.requests}`)
    }
  })

  t.test('re-activation preserves the earliest enabledAt', async () => {
    const seeded = readState(home)
    await mod.apply(makeFakeCtx(), {})
    const after = readState(home)
    if (after.enabledAt !== seeded.enabledAt) {
      throw new Error(`enabledAt moved: ${seeded.enabledAt} -> ${after.enabledAt}`)
    }
    if (Number.isNaN(Date.parse(after.enabledAt))) throw new Error(`enabledAt not ISO: ${after.enabledAt}`)
  })

  t.test('first activation writes a usable enabledAt (fresh home)', async t2 => {
    const [fresh, disposeFresh] = tempDshHome('b2-fresh')
    t2.after(disposeFresh)
    const freshMod = await loadHost(fresh)
    const freshCtx = makeFakeCtx()
    await freshMod.apply(freshCtx, {})
    const state = readState(fresh)
    if (Number.isNaN(Date.parse(state.enabledAt))) throw new Error(`enabledAt: ${state.enabledAt}`)
    if (new Date(state.enabledAt).getTime() > Date.now() + 1000) throw new Error('enabledAt is in the future')
  })

  t.test('corrupted state.json is replaced, not fatal', async t2 => {
    const [broken, disposeBroken] = tempDshHome('b2-broken')
    t2.after(disposeBroken)
    writeFileSync(`${broken}/model-usage/state.json`, '{not json at all')
    const brokenMod = await loadHost(broken)
    const brokenCtx = makeFakeCtx()
    await brokenMod.apply(brokenCtx, {})
    const state = readState(broken)
    if (Number.isNaN(Date.parse(state.enabledAt))) throw new Error('state.json not recovered')
    findSummaryRoute(brokenCtx)
  })

  t.test('window rows respect the same boundaries', async () => {
    const month = await query(handler, 'month')
    if (month.rows.length !== 2) throw new Error(`month rows: ${month.rows.length}`)
    const week = await query(handler, 'week')
    const weekRequests = week.rows.reduce((acc, row) => acc + row.requests, 0)
    if (weekRequests !== 3) throw new Error(`week row requests: ${weekRequests}`)
    const day = await query(handler, 'day')
    if (day.rows.reduce((acc, row) => acc + row.requests, 0) !== 3) throw new Error('day rows mismatch')
    if (week.totals.unknownRequests !== 1 || day.totals.unknownRequests !== 1) {
      throw new Error('unknown request missing in week/day windows')
    }
    // The R3 record lives only in the +08 month window, never in week/day.
    if (month.totals.unknownRequests !== 1) throw new Error('month unknown counter')
  })
})

/**
 * Existing 0.1 ledger compatibility: a pre-0.2 usage.jsonl + state.json is
 * read as-is. Known rows keep their totals, unknown rows stay unknown (never
 * zero-filled), and pre-enable rows stay excluded. The chart path reads the
 * same snapshot without changing the table totals.
 */
test('0.1 ledger is read unchanged, unknown rows survive', { skip: hostReady ? false : 'dist/index.js not built yet' }, async t => {
  const [home, dispose] = tempDshHome('b2-v01-ledger')
  t.after(dispose)
  const enable = Date.UTC(2026, 10, 1, 0, 0, 0)
  seedEnabledAt(home, enable)
  const at = '2026-11-10T08:00:00.000Z'
  for (let index = 0; index < 3; index++) {
    appendUsageRow(home, {
      v: 1, at, provider: 'deepseek', model: 'deepseek-chat', status: 'usage',
      usage: { inputTokens: 100, outputTokens: 50, cacheReadTokens: 40, cacheWriteTokens: 10 },
    })
  }
  appendUsageRow(home, {
    v: 1, at: '2026-11-11T08:00:00.000Z', provider: 'deepseek', model: 'deepseek-reasoner',
    status: 'unknown', reason: 'missing-usage',
  })
  appendUsageRow(home, {
    v: 1, at: new Date(enable - 86_400_000).toISOString(), provider: 'deepseek', model: 'deepseek-chat',
    status: 'usage', usage: { inputTokens: 999, outputTokens: 999 },
  })

  const mod = await loadHost(home)
  const ctx = makeFakeCtx()
  await mod.apply(ctx, {})
  const handler = findSummaryRoute(ctx).handler

  for (const suffix of ['', '&chart=1']) {
    const res = mockRes()
    await handler(mockReq('GET', `${ROUTE_PATH}?period=total&tz=UTC&at=2026-11-21T12:00:00.000Z${suffix}`), res)
    if (res.statusCode !== 200) throw new Error(`chart${suffix}: ${res.statusCode} ${String(res.body)}`)
    const body = parseJson(res)
    if (body.totals.requests !== 4) throw new Error(`chart${suffix}: requests ${body.totals.requests} != 4`)
    if (body.totals.unknownRequests !== 1) throw new Error(`chart${suffix}: unknownRequests ${body.totals.unknownRequests} != 1`)
    if (body.totals.totalTokens !== 600) throw new Error(`chart${suffix}: totalTokens ${body.totals.totalTokens} != 600`)
    if (body.rows.length !== 2) throw new Error(`chart${suffix}: rows ${body.rows.length} != 2`)
    const unknownRow = body.rows.find(row => row.model === 'deepseek-reasoner')
    if (unknownRow.requests !== 1 || unknownRow.unknownRequests !== 1 || unknownRow.totalTokens !== 0) {
      throw new Error(`chart${suffix}: unknown row counters ${JSON.stringify(unknownRow)}`)
    }
    if ('timeline' in body !== (suffix === '&chart=1')) {
      throw new Error(`chart${suffix}: timeline presence mismatch`)
    }
  }

  const chart = mockRes()
  await handler(mockReq('GET', `${ROUTE_PATH}?period=total&tz=UTC&chart=1&at=2026-11-21T12:00:00.000Z`), chart)
  const timeline = parseJson(chart).timeline
  const unknownPoint = timeline.points
    .flatMap(point => point.values)
    .find(value => value.model === 'deepseek-reasoner')
  if (unknownPoint === undefined) throw new Error('unknown series missing from timeline')
  if (unknownPoint.unknownRequests !== 1 || unknownPoint.requests !== 1) {
    throw new Error(`unknown timeline counters: ${JSON.stringify(unknownPoint)}`)
  }
  if (unknownPoint.totalTokens !== null) {
    throw new Error(`unknown-only bucket must keep totalTokens null, got ${JSON.stringify(unknownPoint.totalTokens)}`)
  }
})
