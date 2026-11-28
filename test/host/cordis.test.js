/**
 * Source: 0.2.8 host contract (month-segment / week grain).
 * Integration with the real cordis event system shipped inside the current
 * DSH installation. These tests pin the two assumptions the capture design
 * rests on: an appended `{ global: true }` listener lands innermost in the
 * `llm/stream` waterfall, and an outer listener that short-circuits (never
 * calls `next()`) prevents both the terminal dispatch and every inner
 * listener — so short-circuited requests are never counted.
 *
 * The tests skip when cordis cannot be resolved from this machine's DSH
 * installation; they never install anything.
 *
 * @module usage-host/test/host/cordis
 */

import assert from 'node:assert/strict'
import { test } from 'node:test'

import { observeModelStream } from '../../src/host/index.js'

/** Resolve the installed cordis, or null when unavailable on this machine. */
async function loadCordis() {
  const candidates = [
    '@deepseek-ai/cordis',
    '/usr/lib/node_modules/@deepseek-ai/dsh/node_modules/@deepseek-ai/cordis/lib/index.js',
  ]
  for (const specifier of candidates) {
    try {
      return await import(specifier)
    } catch {
      // Try the next candidate.
    }
  }
  return null
}

const cordis = await loadCordis()

test('cordis is available for integration checks', { skip: cordis === null && 'cordis not resolvable on this machine' }, () => {
  assert.ok(cordis !== null)
})

/**
 * Variant of the above that skips the whole module when cordis is absent.
 * @param {string} name
 * @param {() => Promise<void> | void} body
 */
function cordisTest(name, body) {
  test(name, { skip: cordis === null && 'cordis not resolvable on this machine' }, async (t) => {
    if (cordis === null) return t.skip('cordis not resolvable')
    await body()
  })
}

cordisTest('an appended global listener runs innermost and sees the dispatch', async () => {
  const { Context } = cordis
  const ctx = new Context('model-usage-test')
  const order = []
  ctx.on('llm/stream', (options, next) => {
    order.push('outer')
    return next()
  }, { global: true, prepend: true })
  ctx.on('llm/stream', (options, next) => {
    order.push('capture')
    return next()
  }, { global: true })
  let terminalRuns = 0
  const stream = ctx.waterfall(ctx, 'llm/stream', { provider: 'p', model: 'm' }, () => {
    terminalRuns += 1
    return (async function* () {
      yield { type: 'usage' }
      yield { type: 'finish', reason: { kind: 'stop' } }
    })()
  })
  const chunks = []
  for await (const chunk of stream) chunks.push(chunk.type)
  assert.deepEqual(order, ['outer', 'capture'])
  assert.equal(terminalRuns, 1)
  assert.deepEqual(chunks, ['usage', 'finish'])
})

cordisTest('a short-circuiting outer listener prevents the terminal and inner capture', async () => {
  const { Context } = cordis
  const ctx = new Context('model-usage-test-veto')
  let captureSaw = false
  let terminalRuns = 0
  ctx.on('llm/stream', () => {
    return (async function* () {
      yield { type: 'finish', reason: { kind: 'stop' } }
    })()
  }, { global: true, prepend: true })
  ctx.on('llm/stream', (options, next) => {
    captureSaw = true
    return next()
  }, { global: true })
  const stream = ctx.waterfall(ctx, 'llm/stream', {}, () => {
    terminalRuns += 1
    return (async function* () { yield { type: 'usage' } })()
  })
  const chunks = []
  for await (const chunk of stream) chunks.push(chunk.type)
  assert.deepEqual(chunks, ['finish'])
  assert.equal(captureSaw, false)
  assert.equal(terminalRuns, 0)
})

cordisTest('the observer inside a real waterfall settles cancellation and usage correctly', async () => {
  const { Context } = cordis
  const ctx = new Context('model-usage-test-observe')
  const records = []
  const chunks = []
  // Simulated outer middleware then the plugin's observer as inner capture.
  ctx.on('llm/stream', (options, next) => next(), { global: true, prepend: true })
  ctx.on('llm/stream', (options, next) => observeModelStream({
    provider: options.provider,
    model: options.model,
    next,
    onRecord: (record) => records.push(record),
  }), { global: true })
  // Case 1: full stream with usage.
  let stream = ctx.waterfall(ctx, 'llm/stream', { provider: 'deepseek', model: 'm1' }, () => {
    return (async function* () {
      yield { type: 'text-delta', index: 0, text: 'x' }
      yield { type: 'usage', usage: { inputTokens: 1, outputTokens: 2 } }
      yield { type: 'finish', reason: { kind: 'stop' } }
    })()
  })
  for await (const chunk of stream) chunks.push(chunk.type)
  assert.equal(records.length, 1)
  assert.equal(records[0].status, 'usage')
  assert.equal(records[0].usage.outputTokens, 2)
  // Case 2: consumer cancels mid-stream.
  stream = ctx.waterfall(ctx, 'llm/stream', { provider: 'deepseek', model: 'm2' }, () => {
    return (async function* () {
      yield { type: 'text-delta', index: 0, text: 'a' }
      yield { type: 'text-delta', index: 0, text: 'b' }
      yield { type: 'finish', reason: { kind: 'stop' } }
    })()
  })
  const early = []
  for await (const chunk of stream) {
    early.push(chunk.type)
    if (early.length === 1) break
  }
  assert.equal(records.length, 2)
  assert.equal(records[1].status, 'unknown')
  assert.equal(records[1].reason, 'cancelled')
})
