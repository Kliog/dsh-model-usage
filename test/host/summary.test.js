/**
 * Source: 0.2.8 host contract (month-segment / week grain).
 * Aggregation contract tests: exact JSON shape, counting rules (unknown not
 * zero-filled), per-provider/model rows, period windows, and the
 * enabledAt read-time filter.
 *
 * @module usage-host/test/host/summary
 */

import assert from 'node:assert/strict'
import { test } from 'node:test'

import { aggregate } from '../../src/host/index.js'

const NUMERIC_FIELDS = [
  'requests',
  'unknownRequests',
  'uncachedInputTokens',
  'cacheReadTokens',
  'cacheWriteTokens',
  'outputTokens',
  'totalTokens',
]

/** A settled record with a usable usage report. */
function usageRecord({ at, provider, model, inputTokens, outputTokens, cacheReadTokens = 0, cacheWriteTokens = 0, reasoningTokens = 0 }) {
  return { at, provider, model, status: 'usage', usage: { inputTokens, outputTokens, cacheReadTokens, cacheWriteTokens, reasoningTokens } }
}

/** A settled record whose usage never arrived. */
function unknownRecord({ at, provider, model, reason = 'no-usage' }) {
  return { at, provider, model, status: 'unknown', reason }
}

test('contract shape: exact top-level keys, totals fields, row fields', () => {
  const body = aggregate({
    records: [usageRecord({ at: '2026-11-21T02:00:00Z', provider: 'deepseek', model: 'deepseek-chat', inputTokens: 10, outputTokens: 20 })],
    period: 'total',
    tz: 'Asia/Shanghai',
    at: '2026-11-21T10:00:00+08:00',
    enabledAt: '2026-01-01T00:00:00Z',
    generatedAt: '2026-11-21T10:00:01+08:00',
  })
  assert.deepEqual(Object.keys(body), ['period', 'tz', 'enabledAt', 'generatedAt', 'totals', 'rows'])
  assert.deepEqual(Object.keys(body.totals).sort(), [...NUMERIC_FIELDS].sort())
  assert.equal(body.rows.length, 1)
  assert.deepEqual(Object.keys(body.rows[0]).sort(), ['model', 'provider', ...NUMERIC_FIELDS].sort())
})

test('usage totals follow the disjoint convention; reasoning stays inside output', () => {
  const records = [
    usageRecord({ at: '2026-11-21T02:00:00Z', provider: 'deepseek', model: 'deepseek-chat', inputTokens: 100, outputTokens: 200, cacheReadTokens: 50, cacheWriteTokens: 30, reasoningTokens: 80 }),
    usageRecord({ at: '2026-11-21T03:00:00Z', provider: 'deepseek', model: 'deepseek-reasoner', inputTokens: 10, outputTokens: 5 }),
  ]
  const body = aggregate({ records, period: 'total', tz: 'Asia/Shanghai' })
  assert.equal(body.totals.requests, 2)
  assert.equal(body.totals.unknownRequests, 0)
  assert.equal(body.totals.uncachedInputTokens, 110)
  assert.equal(body.totals.cacheReadTokens, 50)
  assert.equal(body.totals.cacheWriteTokens, 30)
  assert.equal(body.totals.outputTokens, 205)
  assert.equal(body.totals.totalTokens, 110 + 50 + 30 + 205)
})

test('unknown requests are counted but never zero-filled into tokens', () => {
  const records = [
    usageRecord({ at: '2026-11-21T02:00:00Z', provider: 'deepseek', model: 'deepseek-chat', inputTokens: 100, outputTokens: 200 }),
    unknownRecord({ at: '2026-11-21T02:30:00Z', provider: 'deepseek', model: 'deepseek-chat', reason: 'aborted' }),
    unknownRecord({ at: '2026-11-21T03:00:00Z', provider: 'axonhub', model: 'Fast', reason: 'stream-error' }),
  ]
  const body = aggregate({ records, period: 'total', tz: 'Asia/Shanghai' })
  assert.equal(body.totals.requests, 3)
  assert.equal(body.totals.unknownRequests, 2)
  assert.equal(body.totals.uncachedInputTokens, 100)
  assert.equal(body.totals.outputTokens, 200)
  assert.equal(body.totals.totalTokens, 300)
  const chat = body.rows.find((row) => row.model === 'deepseek-chat')
  assert.equal(chat.requests, 2)
  assert.equal(chat.unknownRequests, 1)
  const fast = body.rows.find((row) => row.model === 'Fast')
  assert.equal(fast.requests, 1)
  assert.equal(fast.unknownRequests, 1)
  assert.equal(fast.totalTokens, 0)
})

test('rows group by provider and model, heaviest total first', () => {
  const records = [
    usageRecord({ at: '2026-11-21T02:00:00Z', provider: 'deepseek', model: 'deepseek-chat', inputTokens: 10, outputTokens: 1 }),
    usageRecord({ at: '2026-11-21T02:01:00Z', provider: 'axonhub', model: 'Fast', inputTokens: 1000, outputTokens: 500 }),
    usageRecord({ at: '2026-11-21T02:02:00Z', provider: 'deepseek', model: 'deepseek-chat', inputTokens: 10, outputTokens: 1 }),
  ]
  const body = aggregate({ records, period: 'total', tz: 'Asia/Shanghai' })
  assert.deepEqual(body.rows.map((row) => [row.provider, row.model, row.totalTokens]), [
    ['axonhub', 'Fast', 1500],
    ['deepseek', 'deepseek-chat', 22],
  ])
  assert.equal(body.rows[1].requests, 2)
})

test('day/week/month windows follow the requested Asia/Shanghai calendar', () => {
  const records = [
    usageRecord({ at: '2026-11-15T20:00:00+08:00', provider: 'p', model: 'sunday-before', inputTokens: 1, outputTokens: 1 }),
    usageRecord({ at: '2026-11-16T10:00:00+08:00', provider: 'p', model: 'monday', inputTokens: 1, outputTokens: 1 }),
    usageRecord({ at: '2026-11-21T10:00:00+08:00', provider: 'p', model: 'saturday', inputTokens: 1, outputTokens: 1 }),
    usageRecord({ at: '2026-10-20T10:00:00+08:00', provider: 'p', model: 'last-month', inputTokens: 1, outputTokens: 1 }),
    usageRecord({ at: '2026-11-01T05:00:00+08:00', provider: 'p', model: 'month-start-day', inputTokens: 1, outputTokens: 1 }),
  ]
  const at = '2026-11-21T10:00:00+08:00'
  const base = { records, tz: 'Asia/Shanghai', at }
  const models = (body) => body.rows.map((row) => row.model).sort()
  assert.deepEqual(models(aggregate({ ...base, period: 'day' })), ['saturday'])
  assert.deepEqual(models(aggregate({ ...base, period: 'week' })), ['monday', 'saturday'])
  // November contains all four November records; only last-month (10-20) is out.
  assert.deepEqual(models(aggregate({ ...base, period: 'month' })), ['monday', 'month-start-day', 'saturday', 'sunday-before'])
  assert.deepEqual(models(aggregate({ ...base, period: 'total' })), ['last-month', 'monday', 'month-start-day', 'saturday', 'sunday-before'])
  assert.equal(aggregate({ ...base, period: 'total' }).totals.requests, 5)
})

test('records before enabledAt are ignored even in the total window', () => {
  const records = [
    usageRecord({ at: '2026-11-20T00:00:00Z', provider: 'p', model: 'before', inputTokens: 1, outputTokens: 1 }),
    usageRecord({ at: '2026-11-21T00:00:00Z', provider: 'p', model: 'after', inputTokens: 2, outputTokens: 2 }),
  ]
  const body = aggregate({
    records,
    period: 'total',
    tz: 'Asia/Shanghai',
    enabledAt: '2026-11-20T12:00:00Z',
  })
  assert.equal(body.totals.requests, 1)
  assert.equal(body.rows[0].model, 'after')
})

test('malformed record instants are skipped without poisoning totals', () => {
  const records = [
    { at: 'not-a-date', provider: 'p', model: 'x', status: 'usage', usage: { inputTokens: 5, outputTokens: 5 } },
    usageRecord({ at: '2026-11-21T02:00:00Z', provider: 'p', model: 'ok', inputTokens: 1, outputTokens: 1 }),
  ]
  const body = aggregate({ records, period: 'total', tz: 'Asia/Shanghai' })
  assert.equal(body.totals.requests, 1)
  assert.equal(body.rows[0].model, 'ok')
})

test('validation: bad period, bad tz, and bad at instant throw', () => {
  const base = { records: [], tz: 'Asia/Shanghai' }
  assert.throws(() => aggregate({ ...base, period: 'hour' }))
  assert.throws(() => aggregate({ ...base, period: 'total', tz: 'Mars/Olympus' }))
  assert.throws(() => aggregate({ ...base, period: 'total', at: 'yesterday-ish' }))
})

test('tz defaults to the host zone and echoes in the body', () => {
  const body = aggregate({ records: [], period: 'total' })
  assert.equal(typeof body.tz, 'string')
  assert.ok(body.tz.length > 0)
  assert.equal(body.period, 'total')
})
