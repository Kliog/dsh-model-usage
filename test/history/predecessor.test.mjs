/**
 * Release history — the explicit, fixtures-required check as a test file.
 *
 * This is the ONLY test file that needs the earlier releases, and it exists so that
 * "history was verified" has a command behind it: without an external fixture root it
 * FAILS. It never skips. (`test/integration/` is where a fixture-dependent comparison may
 * report an explicit SKIP; that skip is not a pass, which is why this entry point exists.)
 *
 *   DSH_MODEL_USAGE_FIXTURE_ROOT=<dir> npm run test:history
 *
 * @module dsh-model-usage/test/history/predecessor
 */

import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { existsSync } from 'node:fs'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { test } from 'node:test'

const REPO = fileURLToPath(new URL('../..', import.meta.url))
const HISTORY_SCRIPT = new URL('../../scripts/history-check.mjs', import.meta.url)

const FIXTURE_ROOT = typeof process.env.DSH_MODEL_USAGE_FIXTURE_ROOT === 'string'
  && process.env.DSH_MODEL_USAGE_FIXTURE_ROOT.trim() !== ''
  ? resolve(process.env.DSH_MODEL_USAGE_FIXTURE_ROOT.trim())
  : null

test('the history entry point requires an explicit fixture root — no default, no sibling fallback', () => {
  assert.notEqual(FIXTURE_ROOT, null,
    'DSH_MODEL_USAGE_FIXTURE_ROOT must name the directory holding the archived artifacts/ tree (docs/HISTORY.md)')
  assert.ok(existsSync(FIXTURE_ROOT), `fixture root does not exist: ${FIXTURE_ROOT}`)
  assert.notEqual(resolve(FIXTURE_ROOT), resolve(REPO), 'the fixture root must be external to this repository')
})

test('scripts/history-check.mjs verifies every predecessor archive and the capability delta', () => {
  const run = spawnSync(process.execPath, [fileURLToPath(HISTORY_SCRIPT), '--fixtures', FIXTURE_ROOT ?? '(unset)'],
    { encoding: 'utf8', cwd: REPO })
  const output = `${run.stdout ?? ''}${run.stderr ?? ''}`
  assert.equal(run.status, 0, `history-check exited ${String(run.status)}:\n${output}`)
  assert.match(output, /PASS/, `history-check did not report a pass:\n${output}`)
  assert.doesNotMatch(output, /FAIL:/, `history-check reported failures:\n${output}`)
})

test('scripts/history-check.mjs refuses to pretend when the fixture root is missing', () => {
  const env = { ...process.env }
  delete env.DSH_MODEL_USAGE_FIXTURE_ROOT
  const run = spawnSync(process.execPath, [fileURLToPath(HISTORY_SCRIPT)], { encoding: 'utf8', cwd: REPO, env })
  assert.notEqual(run.status, 0, 'a history check with no fixture root must fail, never pass silently')
  const output = `${run.stdout ?? ''}${run.stderr ?? ''}`
  assert.match(output, /fixture root/i)
})
