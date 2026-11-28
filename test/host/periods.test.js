/**
 * Source: 0.2.8 host contract (month-segment / week grain).
 * Time-zone calendar boundary tests: natural day / Monday week / month
 * boundaries under Asia/Shanghai (no DST), America/New_York (DST change
 * inside a week), and Asia/Kathmandu (non-whole-hour offset).
 *
 * @module usage-host/test/host/periods
 */

import assert from 'node:assert/strict'
import { test } from 'node:test'

import {
  civilDateOf,
  daysSinceMonday,
  isValidTimeZone,
  periodStart,
  startOfDay,
  startOfMonth,
  startOfWeek,
} from '../../src/host/index.js'

/** Parse an ISO instant with an explicit offset into epoch milliseconds. */
function instant(text) {
  const value = Date.parse(text)
  assert.ok(Number.isFinite(value), `test fixture instant must parse: ${text}`)
  return value
}

test('isValidTimeZone accepts IANA names and rejects junk', () => {
  assert.equal(isValidTimeZone('Asia/Shanghai'), true)
  assert.equal(isValidTimeZone('UTC'), true)
  assert.equal(isValidTimeZone('America/New_York'), true)
  assert.equal(isValidTimeZone('Not/AZone'), false)
  assert.equal(isValidTimeZone(''), false)
  assert.equal(isValidTimeZone(undefined), false)
  assert.equal(isValidTimeZone(null), false)
  assert.equal(isValidTimeZone(42), false)
})

test('Asia/Shanghai natural day start is local midnight = 16:00Z before', () => {
  const saturdayNoon = instant('2026-11-21T10:00:00+08:00')
  assert.equal(startOfDay(saturdayNoon, 'Asia/Shanghai'), instant('2026-11-21T00:00:00+08:00'))
  assert.equal(startOfDay(saturdayNoon, 'Asia/Shanghai'), instant('2026-11-20T16:00:00Z'))
  // One millisecond after local midnight stays in the same day window.
  const midnight = startOfDay(saturdayNoon, 'Asia/Shanghai')
  assert.equal(startOfDay(midnight + 1, 'Asia/Shanghai'), midnight)
  // One millisecond before local midnight falls into the previous day.
  assert.ok(startOfDay(midnight - 1, 'Asia/Shanghai') < midnight)
})

test('Asia/Shanghai natural week starts Monday 2026-11-16', () => {
  const saturday = instant('2026-11-21T10:00:00+08:00')
  assert.equal(daysSinceMonday(civilDateOf(saturday, 'Asia/Shanghai')), 5)
  const mondayStart = startOfWeek(saturday, 'Asia/Shanghai')
  assert.equal(mondayStart, instant('2026-11-16T00:00:00+08:00'))
  assert.equal(mondayStart, instant('2026-11-15T16:00:00Z'))
  // Sunday belongs to the week that started the previous Monday.
  const sunday = instant('2026-11-22T23:00:00+08:00')
  assert.equal(startOfWeek(sunday, 'Asia/Shanghai'), mondayStart)
  // Monday 00:00 itself starts the week.
  assert.equal(startOfWeek(mondayStart, 'Asia/Shanghai'), mondayStart)
})

test('Asia/Shanghai natural month starts 2026-11-01 local midnight', () => {
  const saturday = instant('2026-11-21T10:00:00+08:00')
  assert.equal(startOfMonth(saturday, 'Asia/Shanghai'), instant('2026-11-01T00:00:00+08:00'))
  assert.equal(startOfMonth(saturday, 'Asia/Shanghai'), instant('2026-10-31T16:00:00Z'))
})

test('America/New_York week spanning the DST end stays civil-correct', () => {
  // 2026-11-01 is the DST end (EDT -> EST) in New York.
  const wednesdayAfter = instant('2026-11-03T12:00:00-05:00')
  assert.equal(startOfDay(wednesdayAfter, 'America/New_York'), instant('2026-11-03T05:00:00Z'))
  assert.equal(startOfWeek(wednesdayAfter, 'America/New_York'), instant('2026-11-02T05:00:00Z'))
  // The week before ends inside EDT; its Monday starts at -04:00.
  const wednesdayBefore = instant('2026-10-28T12:00:00-04:00')
  assert.equal(startOfWeek(wednesdayBefore, 'America/New_York'), instant('2026-10-26T04:00:00Z'))
  // Day boundary exactly at a fall-back: 2026-11-01 has a repeated hour.
  const during = instant('2026-11-01T01:30:00-05:00')
  assert.equal(startOfDay(during, 'America/New_York'), instant('2026-11-01T04:00:00Z'))
})

test('America/New_York spring-forward day starts correctly', () => {
  // 2026-03-08 is the DST start (EST -> EDT); 02:00 local does not exist.
  const afternoon = instant('2026-03-08T12:00:00-04:00')
  assert.equal(startOfDay(afternoon, 'America/New_York'), instant('2026-03-08T05:00:00Z'))
})

test('Asia/Kathmandu half-hour offset day boundary', () => {
  const noon = instant('2026-11-21T12:00:00+05:45')
  assert.equal(startOfDay(noon, 'Asia/Kathmandu'), instant('2026-11-20T18:15:00Z'))
})

test('periodStart maps periods; total is unbounded; unknown throws', () => {
  const at = instant('2026-11-21T10:00:00+08:00')
  assert.equal(periodStart('total', at, 'Asia/Shanghai'), null)
  assert.equal(periodStart('day', at, 'Asia/Shanghai'), instant('2026-11-20T16:00:00Z'))
  assert.equal(periodStart('week', at, 'Asia/Shanghai'), instant('2026-11-15T16:00:00Z'))
  assert.equal(periodStart('month', at, 'Asia/Shanghai'), instant('2026-10-31T16:00:00Z'))
  assert.throws(() => periodStart('year', at, 'Asia/Shanghai'))
})
