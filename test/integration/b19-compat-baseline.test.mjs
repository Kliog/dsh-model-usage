/**
 * b19 — 0.2.16 compatibility-baseline audit (maintainer-owned, offline, writes nothing).
 *
 * Why this file exists. 0.2.13 pinned its DSH compatibility as a bare string repeated across
 * package.json, scripts/build.mjs, .github/workflows/ci.yml and the prose of both READMEs and
 * docs/. When the installed runtime moved to 0.2.3-alpha.3 every one of those copies became an
 * independent claim, and one of them (`>=0.2.2-0 <0.3.0`) was quietly wrong in a way a reader
 * cannot see: DSH evaluates engines.dsh with `includePrerelease: true`
 * (installed dsh-app-boot/src/plugin-compatibility.ts:51-53), and semver orders a prerelease
 * BELOW its release, so `<0.3.0` admits 0.3.0-alpha.1 — an untested line, promised by accident.
 *
 * This test is the mechanical half of the fix: scripts/compat-baseline.mjs is the only place a
 * DSH version, an engines range, a fence token set or a probe profile name is written, and every
 * other artefact must agree with it. A gate that reads its own constant passes vacuously, so
 * each check here compares the baseline against a DIFFERENT file.
 */
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import test from 'node:test'
import { DIST_HOST, ROOT } from './helpers.mjs'
import {
  DSH_TARGET_VERSION, ENGINES_DSH, HOST_FENCE, OFFLINE_PROFILE_NAME, INSTALL_CHECK_PROFILE_NAME,
  RELEASED_FLOOR, SHIPPED_HISTORY, auditEnginesRange, isClosedUpperBound, isPinnedOrClosed,
  satisfies,
} from '../../scripts/compat-baseline.mjs'

const pkg = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8'))
const ci = readFileSync(join(ROOT, '.github/workflows/ci.yml'), 'utf8')
const hostReady = existsSync(DIST_HOST)

test('b19: package.json carries the baseline exactly, and the baseline is honest about 0.3 prereleases', () => {
  if (pkg.version !== '0.2.16') {
    throw new Error(`this repository is the 0.2.16 line; package.json says ${pkg.version} — do not reuse 0.2.15 (its tarball exists at sha256 a050f3ec…), 0.2.14 (its tarball exists at sha256 4085e8d3…) or 0.2.13 (candidate tarball at sha256 15a106b1…)`)
  }
  if (pkg.engines?.dsh !== ENGINES_DSH) {
    throw new Error(`engines.dsh ${JSON.stringify(pkg.engines?.dsh)} != scripts/compat-baseline.mjs ENGINES_DSH ${JSON.stringify(ENGINES_DSH)}`)
  }
  if (pkg.private !== true) throw new Error('private must stay true: this package is not on any registry')
  const errors = auditEnginesRange()
  if (errors.length) throw new Error(errors.join('; '))
  // The trap this pin exists to close, proved rather than described.
  if (!satisfies(DSH_TARGET_VERSION, ENGINES_DSH)) throw new Error(`${DSH_TARGET_VERSION} must be admitted by ${ENGINES_DSH}`)
  if (satisfies('0.3.0-alpha.1', ENGINES_DSH)) throw new Error(`${ENGINES_DSH} admits 0.3.0-alpha.1 under includePrerelease`)
  if (isPinnedOrClosed('>=0.2.2-0 <0.3.0')) throw new Error('the comparator audit calls ">=0.2.2-0 <0.3.0" closed; it is not')
  if (!isClosedUpperBound('>=0.2.2-rc.3 <0.3.0-0')) throw new Error('a "-0" upper bound must read as prerelease-closed')
})

test('b19: ci.yml no longer restates a DSH version that the baseline does not carry', () => {
  // The identity gate must compare against the same string, or CI approves a package the build
  // refuses (and vice versa) the moment the baseline moves.
  if (!ci.includes('scripts/compat-baseline.mjs')) {
    throw new Error('ci.yml must read engines.dsh / dshVerifiedAgainst from scripts/compat-baseline.mjs instead of hardcoding them')
  }
  for (const stale of ['0.2.2-rc.3', '>=0.2.2-0 <0.3.0']) {
    const hits = (ci.match(new RegExp(stale.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'g')) ?? []).length
    if (hits > 0) throw new Error(`ci.yml still hardcodes ${JSON.stringify(stale)} ${hits}× — move it into the baseline`)
  }
})

test('b19: the probes never name a real profile, and both scripts read the name from the baseline', () => {
  for (const [file, constant] of [['offline-check.mjs', 'OFFLINE_PROFILE_NAME'], ['install-check.mjs', 'INSTALL_CHECK_PROFILE_NAME']]) {
    const text = readFileSync(join(ROOT, 'scripts', file), 'utf8')
    if (!text.includes(constant)) throw new Error(`scripts/${file} must import ${constant} from scripts/compat-baseline.mjs`)
    const literal = /const PROFILE = '([^']+)'/.exec(text)
    if (literal !== null) throw new Error(`scripts/${file} hardcodes the probe profile ${literal[1]}; take it from the baseline`)
    if (new RegExp(`--profile ${constant === 'OFFLINE_PROFILE_NAME' ? 'dshmu-offline-probe' : 'dshmu-install-check'}\\b`).test(text)) {
      throw new Error(`scripts/${file} still documents the pre-0.2.14 probe profile`)
    }
  }
  // The live operator profile is `web`; nothing here may compose into it.
  if (OFFLINE_PROFILE_NAME === 'web' || INSTALL_CHECK_PROFILE_NAME === 'web') throw new Error('a probe profile must never be the real one')
  // Both probes must refuse to run against the operator's real DSH_HOME, not merely redirect it.
  for (const file of ['offline-check.mjs', 'install-check.mjs']) {
    const text = readFileSync(join(ROOT, 'scripts', file), 'utf8')
    if (!/process\.env\.DSH_HOME/.test(text)) {
      throw new Error(`scripts/${file} must refuse to run when the redirect resolves to the operator's real DSH_HOME`)
    }
  }
})

test('b19: the fence contract is the modern one, and it is what the shipped host actually does', { skip: hostReady ? false : 'dist/index.js not built yet (run: node scripts/build.mjs)' }, () => {
  const built = readFileSync(DIST_HOST, 'utf8')
  const fenced = (built.match(/auth: 'required',/g) ?? []).length
  if (fenced !== HOST_FENCE.requiredRegistrations) {
    throw new Error(`the built host declares ${fenced} auth:'required' registrations, expected ${HOST_FENCE.requiredRegistrations}`)
  }
  for (const dead of HOST_FENCE.forbiddenCalls) {
    if (built.includes(dead)) throw new Error(`the built host calls ${dead}; this runtime admits the peer itself (${HOST_FENCE.guide})`)
  }
  for (const token of HOST_FENCE.modernRequired) {
    if (!built.includes(token)) throw new Error(`the built host must use the modern fence token ${JSON.stringify(token)}`)
  }
  if (!built.includes(`inject = [${HOST_FENCE.hostInject.map(s => `'${s}'`).join(', ')}]`)) {
    throw new Error(`the built host must declare inject = [${HOST_FENCE.hostInject.map(s => `'${s}'`).join(', ')}]; a \`connection\` edge would ask for a service 0.2.16 must not touch`)
  }
})

test('b19: release floor and history agree with the artefacts that already exist on disk', () => {
  if (RELEASED_FLOOR !== '0.2.15') throw new Error(`RELEASED_FLOOR must protect the built-and-retained 0.2.15 artefact (and the 0.2.14 artefact and 0.2.13 candidate beneath it), got ${RELEASED_FLOOR}`)
  if (!SHIPPED_HISTORY.includes('0.2.15')) {
    throw new Error('SHIPPED_HISTORY must list 0.2.15: its packed artefact and SHA256SUMS.txt exist in the sibling 0.2.15 tree and are retained')
  }
  if (!SHIPPED_HISTORY.includes('0.2.14') || !SHIPPED_HISTORY.includes('0.2.13') || !SHIPPED_HISTORY.includes('0.2.12')) {
    throw new Error('SHIPPED_HISTORY must list 0.2.12 (published), 0.2.13 (candidate built here), 0.2.14 (built and verified here) and 0.2.15 (built, verified and packed here)')
  }
  if (SHIPPED_HISTORY.includes(pkg.version)) throw new Error(`${pkg.version} is not a predecessor of itself`)
  const patch = readFileSync(join(ROOT, 'cordis.patch.yml'), 'utf8')
  for (const version of SHIPPED_HISTORY) {
    if (!patch.includes(version)) throw new Error(`cordis.patch.yml must name ${version} in its never-enable-side-by-side list`)
  }
})
