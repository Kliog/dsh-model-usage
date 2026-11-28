/**
 * Source: 0.2.8 host contract (month-segment / week grain).
 * Stream-observer tests: streaming usage is honored exactly once per request
 * (no stacking), unknown outcomes are explicit, cancellation settles, and
 * consumer-visible behavior is untouched.
 *
 * @module usage-host/test/host/stream
 */

import assert from 'node:assert/strict'
import { test } from 'node:test'

import { observeModelStream } from '../../src/host/index.js'

/** Minimal async-iterable from an array of chunks. */
function streamOf(chunks) {
  return (async function* () {
    yield* chunks
  })()
}

/** Collect a wrapped stream the way the agent loop would. */
async function drain(iterable, { breakAfter } = {}) {
  const seen = []
  for await (const chunk of iterable) {
    seen.push(chunk)
    if (breakAfter !== undefined && seen.length >= breakAfter) break
  }
  return seen
}

const USAGE = { inputTokens: 11, outputTokens: 7, cacheReadTokens: 3, cacheWriteTokens: 2, reasoningTokens: 4 }

test('streaming usage settles once: the first usage chunk wins, later ones never stack', async () => {
  const records = []
  const wrapped = observeModelStream({
    provider: 'deepseek',
    model: 'deepseek-chat',
    next: () => streamOf([
      { type: 'block-start', index: 0, blockType: 'text' },
      { type: 'text-delta', index: 0, text: 'hi' },
      { type: 'usage', usage: USAGE },
      // A second usage chunk (out of contract) must be ignored entirely.
      { type: 'usage', usage: { inputTokens: 999, outputTokens: 999 } },
      { type: 'finish', reason: { kind: 'stop' } },
    ]),
    now: () => new Date('2026-11-21T02:00:00Z'),
    onRecord: (record) => records.push(record),
  })
  const seen = await drain(wrapped)
  assert.equal(seen.length, 5)
  assert.deepEqual(seen.map((chunk) => chunk.type), ['block-start', 'text-delta', 'usage', 'usage', 'finish'])
  assert.equal(records.length, 1)
  assert.equal(records[0].status, 'usage')
  assert.deepEqual(records[0].usage, { inputTokens: 11, outputTokens: 7, cacheReadTokens: 3, cacheWriteTokens: 2, reasoningTokens: 4 })
  assert.equal(Date.parse(records[0].at), Date.parse('2026-11-21T02:00:00Z'))
})

test('aborted finish without usage settles as an explicit unknown request', async () => {
  const records = []
  const wrapped = observeModelStream({
    provider: 'deepseek',
    model: 'deepseek-reasoner',
    next: () => streamOf([
      { type: 'text-delta', index: 0, text: 'par' },
      { type: 'finish', reason: { kind: 'aborted', failure: { code: 'ABORTED' } } },
    ]),
    onRecord: (record) => records.push(record),
  })
  await drain(wrapped)
  assert.equal(records.length, 1)
  assert.equal(records[0].status, 'unknown')
  assert.equal(records[0].reason, 'aborted')
  assert.equal(records[0].usage, undefined)
})

test('error finish without usage settles as finish-error unknown', async () => {
  const records = []
  const wrapped = observeModelStream({
    provider: 'p',
    model: 'm',
    next: () => streamOf([{ type: 'finish', reason: { kind: 'error', failure: { code: 'SERVER' } } }]),
    onRecord: (record) => records.push(record),
  })
  await drain(wrapped)
  assert.equal(records.length, 1)
  assert.equal(records[0].status, 'unknown')
  assert.equal(records[0].reason, 'finish-error')
})

test('an upstream throw after dispatch rethrows and settles stream-error', async () => {
  const records = []
  const wrapped = observeModelStream({
    provider: 'p',
    model: 'm',
    next: () => (async function* () {
      yield { type: 'text-delta', index: 0, text: 'x' }
      throw new Error('provider exploded')
    })(),
    onRecord: (record) => records.push(record),
  })
  await assert.rejects(() => drain(wrapped), /provider exploded/)
  assert.equal(records.length, 1)
  assert.equal(records[0].status, 'unknown')
  assert.equal(records[0].reason, 'stream-error')
})

test('consumer cancellation after dispatch settles a cancelled unknown request', async () => {
  const records = []
  const wrapped = observeModelStream({
    provider: 'p',
    model: 'm',
    next: () => streamOf([
      { type: 'text-delta', index: 0, text: 'a' },
      { type: 'text-delta', index: 0, text: 'b' },
      { type: 'finish', reason: { kind: 'stop' } },
    ]),
    onRecord: (record) => records.push(record),
  })
  const seen = await drain(wrapped, { breakAfter: 1 })
  assert.equal(seen.length, 1)
  assert.equal(records.length, 1)
  assert.equal(records[0].status, 'unknown')
  assert.equal(records[0].reason, 'cancelled')
  assert.equal(records[0].usage, undefined)
})

test('a dispatch that is never iterated records nothing', async () => {
  const records = []
  const wrapped = observeModelStream({
    provider: 'p',
    model: 'm',
    next: () => streamOf([{ type: 'finish', reason: { kind: 'stop' } }]),
    onRecord: (record) => records.push(record),
  })
  // The waterfall returns the iterable; a consumer that never pulls it never
  // started a provider call, so no record may appear.
  assert.equal(typeof wrapped[Symbol.asyncIterator], 'function')
  await new Promise((resolve) => setTimeout(resolve, 10))
  assert.deepEqual(records, [])
})

test('next() rejection before dispatch propagates and records nothing', async () => {
  const records = []
  const wrapped = observeModelStream({
    provider: 'p',
    model: 'm',
    next: () => {
      throw new Error('waterfall veto')
    },
    onRecord: (record) => records.push(record),
  })
  await assert.rejects(() => drain(wrapped), /waterfall veto/)
  assert.deepEqual(records, [])
})

test('a throwing onRecord never disturbs the stream', async () => {
  const wrapped = observeModelStream({
    provider: 'p',
    model: 'm',
    next: () => streamOf([
      { type: 'text-delta', index: 0, text: 'ok' },
      { type: 'finish', reason: { kind: 'stop' } },
    ]),
    onRecord: () => {
      throw new Error('sink exploded')
    },
  })
  const seen = await drain(wrapped)
  assert.deepEqual(seen.map((chunk) => chunk.type), ['text-delta', 'finish'])
})

test('an unusable usage report degrades to unknown with no tokens', async () => {
  const records = []
  const wrapped = observeModelStream({
    provider: 'p',
    model: 'm',
    next: () => streamOf([
      { type: 'usage', usage: { inputTokens: -1, outputTokens: 5 } },
      { type: 'finish', reason: { kind: 'stop' } },
    ]),
    onRecord: (record) => records.push(record),
  })
  await drain(wrapped)
  assert.equal(records.length, 1)
  assert.equal(records[0].status, 'unknown')
  assert.equal(records[0].reason, 'no-usage')
})

test('record.at is the first-chunk instant, not the settle instant', async () => {
  const clock = ['2026-11-21T02:00:00Z', '2026-11-21T02:05:00Z']
  const records = []
  const wrapped = observeModelStream({
    provider: 'p',
    model: 'm',
    next: () => streamOf([
      { type: 'text-delta', index: 0, text: 'x' },
      { type: 'finish', reason: { kind: 'stop' } },
    ]),
    now: () => new Date(clock.shift() ?? '2026-11-21T09:00:00Z'),
    onRecord: (record) => records.push(record),
  })
  await drain(wrapped)
  assert.equal(Date.parse(records[0].at), Date.parse('2026-11-21T02:00:00Z'))
})
