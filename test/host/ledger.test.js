/**
 * Source: 0.2.8 host contract (month-segment / week grain).
 * Ledger tests: enabledAt persistence across restarts, append/read
 * roundtrip, torn-line tolerance, corrupt state recovery, and append
 * failure isolation with pending retry.
 *
 * @module usage-host/test/host/ledger
 */

import assert from 'node:assert/strict'
import { mkdtemp, readFile, rm, writeFile, mkdir } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'

import { UsageLedger, decodeRecord, normalizeUsage } from '../../src/host/index.js'

/** One fresh temporary data directory per test. */
async function tempDir() {
  return mkdtemp(join(tmpdir(), 'dsh-model-usage-test-'))
}

function makeLedger(dataDir, overrides = {}) {
  return new UsageLedger({ dataDir, warn: overrides.warn ?? (() => {}), ...overrides.options })
}

test('normalizeUsage: absent optional fields are zero, invalid present fields reject the report', () => {
  assert.deepEqual(
    normalizeUsage({ inputTokens: 5, outputTokens: 6 }),
    { inputTokens: 5, outputTokens: 6, cacheReadTokens: 0, cacheWriteTokens: 0, reasoningTokens: 0 },
  )
  assert.equal(normalizeUsage({ inputTokens: 5, outputTokens: -1 }), null)
  assert.equal(normalizeUsage({ inputTokens: Number.NaN, outputTokens: 1 }), null)
  assert.equal(normalizeUsage({ inputTokens: 1, outputTokens: 1, cacheReadTokens: -5 }), null)
  assert.equal(normalizeUsage({ inputTokens: 1, outputTokens: 1, reasoningTokens: 'many' }), null)
  assert.equal(normalizeUsage(null), null)
  assert.equal(normalizeUsage('usage'), null)
})

test('decodeRecord degrades a usage record with unusable counts to unknown', () => {
  const decoded = decodeRecord(JSON.stringify({ v: 1, at: '2026-11-21T02:00:00Z', provider: 'p', model: 'm', status: 'usage', usage: { inputTokens: null, outputTokens: 3 } }))
  assert.equal(decoded.status, 'unknown')
  assert.equal(decoded.reason, 'invalid-usage')
  assert.equal(decoded.usage, undefined)
})

test('init pins enabledAt once and keeps it across restarts', async () => {
  const dir = await tempDir()
  try {
    const first = makeLedger(dir)
    await first.init()
    assert.equal(typeof first.enabledAt, 'string')
    assert.ok(Number.isFinite(Date.parse(first.enabledAt)))
    const pinned = first.enabledAt
    // A "restart": a fresh instance over the same directory keeps the instant.
    const second = makeLedger(dir)
    await second.init()
    assert.equal(second.enabledAt, pinned)
    const state = JSON.parse(await readFile(join(dir, 'state.json'), 'utf8'))
    assert.equal(state.enabledAt, pinned)
  } finally {
    await rm(dir, { recursive: true, force: true })
  }
})

test('append + readAll roundtrip preserves usage and unknown records', async () => {
  const dir = await tempDir()
  try {
    const ledger = makeLedger(dir)
    await ledger.init()
    ledger.append({ at: '2026-11-21T02:00:00Z', provider: 'deepseek', model: 'deepseek-chat', status: 'usage', usage: { inputTokens: 11, outputTokens: 7, cacheReadTokens: 3, cacheWriteTokens: 0, reasoningTokens: 4 } })
    ledger.append({ at: '2026-11-21T02:01:00Z', provider: 'deepseek', model: 'deepseek-chat', status: 'unknown', reason: 'aborted' })
    await ledger.idle()
    const { records, malformedLines } = await ledger.readAll()
    assert.equal(malformedLines, 0)
    assert.equal(records.length, 2)
    assert.equal(records[0].usage.inputTokens, 11)
    assert.equal(records[0].usage.cacheReadTokens, 3)
    assert.equal(records[1].status, 'unknown')
    assert.equal(records[1].reason, 'aborted')
  } finally {
    await rm(dir, { recursive: true, force: true })
  }
})

test('torn and corrupt lines are skipped and counted, valid neighbors survive', async () => {
  const dir = await tempDir()
  try {
    const ledger = makeLedger(dir)
    await ledger.init()
    await ledger.idle()
    const good = `${JSON.stringify({ v: 1, at: '2026-11-21T02:00:00Z', provider: 'p', model: 'm', status: 'unknown', reason: 'no-usage' })}\n`
    await writeFile(join(dir, 'usage.jsonl'), `${good}{"v":1,"at":"2026-11-21T02:0\n${good}garbage line\n`)
    const { records, malformedLines } = await ledger.readAll()
    assert.equal(records.length, 2)
    assert.equal(malformedLines, 2)
  } finally {
    await rm(dir, { recursive: true, force: true })
  }
})

test('corrupt state.json is replaced on the next init without throwing', async () => {
  const dir = await tempDir()
  try {
    await writeFile(join(dir, 'state.json'), '{not json')
    const warnings = []
    const ledger = new UsageLedger({ dataDir: dir, warn: (message) => warnings.push(message) })
    await ledger.init()
    assert.equal(typeof ledger.enabledAt, 'string')
    assert.ok(warnings.some((message) => message.includes('state.json')))
    // The replacement is durable.
    const reread = makeLedger(dir)
    await reread.init()
    assert.equal(reread.enabledAt, ledger.enabledAt)
  } finally {
    await rm(dir, { recursive: true, force: true })
  }
})

test('append failures are isolated: records park in pending and flush later', async () => {
  const dir = await tempDir()
  try {
    // Occupy the ledger path with a directory so `open(path, 'a')` fails
    // deterministically (EISDIR) while the plugin stays alive.
    await mkdir(join(dir, 'usage.jsonl'), { recursive: true })
    const ledger = makeLedger(dir)
    await ledger.init()
    assert.equal(typeof ledger.enabledAt, 'string')
    ledger.append({ at: '2026-11-21T02:00:00Z', provider: 'p', model: 'parked', status: 'unknown', reason: 'no-usage' })
    await ledger.idle()
    assert.equal(ledger.pending.length, 1)
    // Remove the obstacle and flush: the parked record lands on disk in order.
    await rm(join(dir, 'usage.jsonl'), { recursive: true, force: true })
    await ledger.idle()
    const { records } = await ledger.readAll()
    assert.equal(records.length, 1)
    assert.equal(records[0].model, 'parked')
  } finally {
    await rm(dir, { recursive: true, force: true })
  }
})

test('readAll on a missing ledger reports empty instead of throwing', async () => {
  const dir = await tempDir()
  try {
    const ledger = makeLedger(dir)
    const { records, malformedLines } = await ledger.readAll()
    assert.deepEqual(records, [])
    assert.equal(malformedLines, 0)
  } finally {
    await rm(dir, { recursive: true, force: true })
  }
})
