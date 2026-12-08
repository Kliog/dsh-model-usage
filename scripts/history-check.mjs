#!/usr/bin/env node
/**
 * @local/dsh-model-usage — release-history check (EXPLICIT entry point).
 * Runs against whatever `package.json` declares as the current version; the frozen
 * baseline it compares to is the archived 0.2.10 host, not "the version this file was written for".
 *
 *   node scripts/history-check.mjs --fixtures <dir>
 *   DSH_MODEL_USAGE_FIXTURE_ROOT=<dir> npm run check:history
 *
 * This is the ONLY place the earlier releases are consulted, and it is deliberately
 * separate from `build`, `test` and `pack`: a clean clone of this repository can build,
 * test and pack without ever having seen an older archive. What lives here:
 *
 *  1. the published SHA-256 of every predecessor release archive (0.1.0, 0.2.0 … 0.2.10),
 *     checked read-only against the archive itself AND against the `SHA256SUMS.txt` that
 *     was published beside it;
 *  2. the capability comparison the default build cannot do on its own: this host must add
 *     no `node:` builtin and no outbound request call site over the archived 0.2.10 host,
 *     and the discovery delta (new `local-update/metadata`, required `dir`,
 *     `local-update/latest` retired to 410) must be exactly that.
 *     The 0.2.10 host is taken out of the hash-verified archive (`package/dist/index.js`),
 *     so the comparison needs no old source tree either.
 *
 * THE FIXTURE ROOT IS REQUIRED. There is no default location, no fallback to a sibling
 * directory, and no silent skip: with no `--fixtures` / `DSH_MODEL_USAGE_FIXTURE_ROOT`,
 * with a root that does not exist, or with any archive or checksum missing or different,
 * this script lists the exact missing/changed paths and exits 1. "History not verified"
 * must never be reported as a pass.
 *
 * Everything here is read-only: no extraction to disk, no writes, no install, no network,
 * no child process other than `tar` reading one archive member to stdout.
 */
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { existsSync, lstatSync, readFileSync, statSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { HOST_ROUTE_ADDITIONS } from './compat-baseline.mjs'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const pkg = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8'))
const CURRENT_VERSION = pkg.version

const failures = []
const notes = []
const fail = (message) => { failures.push(message) }
const need = (condition, message) => { if (!condition) fail(message); return condition }

/** `--fixtures <dir>`, `--fixtures=<dir>`, or DSH_MODEL_USAGE_FIXTURE_ROOT. */
function fixtureRootFrom(argv, env) {
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i]
    if (arg === '--fixtures' || arg === '--fixture-root') {
      const value = argv[i + 1]
      if (typeof value !== 'string' || value.trim() === '') {
        fail(`${arg} needs a directory argument`)
        return null
      }
      return resolve(value)
    }
    if (arg.startsWith('--fixtures=')) return resolve(arg.slice('--fixtures='.length))
    if (arg.startsWith('--fixture-root=')) return resolve(arg.slice('--fixture-root='.length))
  }
  const fromEnv = env.DSH_MODEL_USAGE_FIXTURE_ROOT
  if (typeof fromEnv === 'string' && fromEnv.trim() !== '') return resolve(fromEnv)
  return null
}

/**
 * The published release archives. Every path is relative to the fixture root, so that
 * root can be any directory holding the archived `artifacts/` tree. The digests are the
 * ones published in each version's own SHA256SUMS.txt.
 */
const PREDECESSORS = [
  { version: '0.1.0', file: 'artifacts/local-dsh-model-usage-0.1.0.tgz', sums: 'artifacts/SHA256SUMS.txt', sha256: '9c573d8bac19bceb7a700e052b0dfb2166b7bac5e50200d4df6c551114571446' },
  { version: '0.2.0', file: 'artifacts/v0.2/local-dsh-model-usage-0.2.0.tgz', sums: 'artifacts/v0.2/SHA256SUMS.txt', sha256: 'd9bf98c81c9290394e86d8bfccb64c04f4510c7e8eaa2f84daeae38ccf8a4308' },
  { version: '0.2.1', file: 'artifacts/v0.2.1/local-dsh-model-usage-0.2.1.tgz', sums: 'artifacts/v0.2.1/SHA256SUMS.txt', sha256: '71eff16db07d195d9da1ccbd9b985eb977a7c0ad954bab4dd99b7ad4dec43bd1' },
  { version: '0.2.2', file: 'artifacts/v0.2.2/local-dsh-model-usage-0.2.2.tgz', sums: 'artifacts/v0.2.2/SHA256SUMS.txt', sha256: '26866e3a93430f49e38de0f0b21628fb9d74db342138fbf6ffcadd9d3ae442f6' },
  { version: '0.2.3', file: 'artifacts/v0.2.3/local-dsh-model-usage-0.2.3.tgz', sums: 'artifacts/v0.2.3/SHA256SUMS.txt', sha256: '1646c52db034cabddb23a2093d2048995ae266c9bb194cc27e8d34f87f3084a9' },
  { version: '0.2.4', file: 'artifacts/v0.2.4/local-dsh-model-usage-0.2.4.tgz', sums: 'artifacts/v0.2.4/SHA256SUMS.txt', sha256: '86a1a8c540cca40edc94c40ffdaec699b62dfad6076c695e8d02934ff420e5a4' },
  { version: '0.2.5', file: 'artifacts/v0.2.5/local-dsh-model-usage-0.2.5.tgz', sums: 'artifacts/v0.2.5/SHA256SUMS.txt', sha256: '6d0f58a3629d14a909244983d5aa84354e74f9b06be84f0128778391e3dd8c98' },
  { version: '0.2.6', file: 'artifacts/v0.2.6/local-dsh-model-usage-0.2.6.tgz', sums: 'artifacts/v0.2.6/SHA256SUMS.txt', sha256: '39e4acea0a6879fa740e9255505dc561f0d2d148680d3b33a1841840c98c89da' },
  { version: '0.2.7', file: 'artifacts/v0.2.7/local-dsh-model-usage-0.2.7.tgz', sums: 'artifacts/v0.2.7/SHA256SUMS.txt', sha256: '4b1421c3b302e1c8f95585b6f597a6aa74192aacb5aa64677fe157ad15525d0c' },
  { version: '0.2.8', file: 'artifacts/v0.2.8/local-dsh-model-usage-0.2.8.tgz', sums: 'artifacts/v0.2.8/SHA256SUMS.txt', sha256: 'e76286063d60b1df0b5d586c3995f9ff706bb94c381b4695de3ec99117e7afc3' },
  { version: '0.2.9', file: 'artifacts/v0.2.9/local-dsh-model-usage-0.2.9.tgz', sums: 'artifacts/v0.2.9/SHA256SUMS.txt', sha256: '12c8b002c084a4afde3a6b3942c07414bbaed07862ed8b0ee63dfee228f18f89' },
  { version: '0.2.10', file: 'artifacts/v0.2.10/local-dsh-model-usage-0.2.10.tgz', sums: 'artifacts/v0.2.10/SHA256SUMS.txt', sha256: '6d9f9fec039b04957b6091a9e6330a306017328c396173babde80cf32ba07531' },
]

// A version that already has a released archive is never reissued: this run's own version
// must not appear in its own history. Deleting or editing an entry above is a change to
// published history and fails here, not silently.
if (PREDECESSORS.some(entry => entry.version === CURRENT_VERSION)) {
  console.error(`[history] FAIL: ${CURRENT_VERSION} is listed as a predecessor release. That artifact already exists — publish a NEW version, never a rebuilt one.`)
  process.exit(1)
}

const SUMS_LINE = /^([0-9a-fA-F]{64})[ \t]+\*?(.+?)[ \t]*$/
const ROUTE_LITERAL = /['"`](\/api\/dsh-model-usage[A-Za-z0-9/_-]*)['"`]/g
const OUTBOUND = /\bhttps?\.request\(|\bfetch\(|\bhttps?\.get\(|node:dns|\bnet\.connect\(/g
const IMPORT_SPEC = /^\s*import\s+(?:type\s+)?[^'"]*['"]([^'"]+)['"]/gm

const routesOf = (text) => [...new Set([...text.matchAll(ROUTE_LITERAL)].map(m => m[1]))].sort()
const importsOf = (text) => [...new Set([...text.matchAll(IMPORT_SPEC)].map(m => m[1]))]
const callsOf = (text) => (text.match(OUTBOUND) ?? []).length

const sha256Of = (path) => createHash('sha256').update(readFileSync(path)).digest('hex')

/** The digest a published SHA256SUMS.txt records for one exact file name. */
function digestFromSums(sumsPath, fileName) {
  if (!existsSync(sumsPath)) return { ok: false, reason: `missing checksum manifest ${sumsPath}` }
  let text
  try {
    text = readFileSync(sumsPath, 'utf8')
  } catch (error) {
    return { ok: false, reason: `unreadable checksum manifest ${sumsPath}: ${String(error?.code ?? error)}` }
  }
  for (const line of text.split(/\r?\n/)) {
    const match = SUMS_LINE.exec(line)
    if (match === null) continue
    if (match[2] !== fileName) continue
    return { ok: true, digest: match[1].toLowerCase() }
  }
  return { ok: false, reason: `${sumsPath} records no entry for ${fileName}` }
}

const root = fixtureRootFrom(process.argv.slice(2), process.env)
if (root === null) {
  console.error('[history] FAIL: no fixture root.')
  console.error('[history]   pass one explicitly: node scripts/history-check.mjs --fixtures <dir>')
  console.error('[history]   or set DSH_MODEL_USAGE_FIXTURE_ROOT=<dir>.')
  console.error('[history] <dir> must contain the archived `artifacts/` tree (see docs/HISTORY.md).')
  console.error('[history] This check is never skipped silently: without it the release history')
  console.error('[history] is simply UNVERIFIED, and has to be reported as unverified.')
  process.exit(1)
}
if (!existsSync(root) || !lstatSync(root).isDirectory()) {
  console.error(`[history] FAIL: fixture root is not a directory: ${root}`)
  process.exit(1)
}
if (resolve(root) === resolve(ROOT)) {
  console.error('[history] FAIL: the fixture root must be an EXTERNAL archive directory, not this repository.')
  process.exit(1)
}
console.log(`[history] fixture root: ${root}`)

// ---------------------------------------------------------------------------
// 1. Predecessor archive integrity (read-only).
// ---------------------------------------------------------------------------
const archivePaths = new Map()
for (const fixture of PREDECESSORS) {
  const path = join(root, fixture.file)
  const sumsPath = join(root, fixture.sums)
  const fileName = fixture.file.split('/').pop()
  if (!existsSync(path)) {
    fail(`history: predecessor archive missing: ${path}`)
    continue
  }
  if (!statSync(path).isFile()) {
    fail(`history: predecessor archive is not a regular file: ${path}`)
    continue
  }
  const actual = sha256Of(path)
  if (actual !== fixture.sha256) {
    fail(`history: ${fixture.version} archive changed: ${path} (${actual} != ${fixture.sha256})`)
    continue
  }
  const recorded = digestFromSums(sumsPath, fileName)
  if (recorded.ok === false) {
    fail(`history: ${fixture.version}: ${recorded.reason}`)
    continue
  }
  if (recorded.digest !== fixture.sha256) {
    fail(`history: ${fixture.version}: published manifest disagrees: ${sumsPath} says ${recorded.digest}`)
    continue
  }
  archivePaths.set(fixture.version, path)
}
notes.push(`${archivePaths.size}/${PREDECESSORS.length} predecessor archives hash-checked against their own SHA256SUMS.txt`)

// ---------------------------------------------------------------------------
// 2. Capability comparison against the 0.2.10 host from the verified archive.
// ---------------------------------------------------------------------------
const predecessorArchive = archivePaths.get('0.2.10')
if (predecessorArchive === undefined) {
  fail('history: the verified 0.2.10 fixture is unavailable, so the capability comparison did not run')
} else {
  let previousHost = null
  try {
    previousHost = execFileSync('tar', ['-xzOf', predecessorArchive, 'package/dist/index.js'], {
      encoding: 'utf8',
      maxBuffer: 32 * 1024 * 1024,
    })
  } catch (error) {
    fail(`history: the 0.2.10 host could not be read from ${predecessorArchive}: ${String(error?.message ?? error).trim()}`)
  }
  const hostPath = join(ROOT, 'src/host/index.js')
  if (previousHost !== null && need(existsSync(hostPath), 'history: src/host/index.js is missing, there is nothing to compare')) {
    const currentHost = readFileSync(hostPath, 'utf8')
    const added = importsOf(currentHost).filter(spec => !importsOf(previousHost).includes(spec))
    need(added.length === 0,
      `history: this host imports module(s) the archived 0.2.10 host never did — a new capability: ${added.join(', ')}`)
    need(importsOf(currentHost).every(spec => spec.startsWith('node:')),
      'history: the host must stay dependency-free (only node: builtins)')
    const beforeCalls = callsOf(previousHost)
    const afterCalls = callsOf(currentHost)
    need(afterCalls <= beforeCalls,
      `history: outbound request call sites grew from ${beforeCalls} (0.2.10) to ${afterCalls} (${CURRENT_VERSION}) — this release adds no network path`)

    const beforeRoutes = routesOf(previousHost)
    const afterRoutes = routesOf(currentHost)
    const appeared = afterRoutes.filter(route => !beforeRoutes.includes(route))
    const vanished = beforeRoutes.filter(route => !afterRoutes.includes(route))
    // The route delta is a CEILING named by the baseline, not a claim that this release is the one
    // that added it: 0.2.11 added the non-scanning metadata route and 0.2.13/0.2.14 add the two
    // explicit GitHub Releases routes (contract-213-releases.md §1). Anything outside that named set
    // is a new capability, deleting a route is a capability change too, and the retirement must keep
    // answering. Widening HOST_ROUTE_ADDITIONS is deliberate work, never a side effect of a release.
    const ALLOWED_APPEARED = Object.keys(HOST_ROUTE_ADDITIONS)
    const unexpected = appeared.filter(route => !ALLOWED_APPEARED.includes(route))
    need(unexpected.length === 0,
      `history: the host added route(s) outside the reviewed additions in scripts/compat-baseline.mjs (metadata at 0.2.11, the two GitHub Releases routes at 0.2.13): ${unexpected.join(', ')}`)
    need(vanished.length === 0,
      `history: ${CURRENT_VERSION} must keep the 0.2.11 retirement shape — local-update/latest answers 410, it is not deleted: ${vanished.join(', ')}`)
    need(/retired|LOCAL_UPDATE_ERROR_RETIRED/.test(currentHost) && /\b410\b/.test(currentHost),
      'history: the retired latest route must still answer 410')
    notes.push(`host delta vs the archived 0.2.10 host: imports ${importsOf(currentHost).length} (no addition), outbound sites ${afterCalls} <= ${beforeCalls}, routes +[${appeared.join(', ') || 'none'}]`)
  }
}

// ---------------------------------------------------------------------------
// 3. This repository's own built artifact, if there is one.
// ---------------------------------------------------------------------------
{
  const versionDir = join(ROOT, 'artifacts', `v${CURRENT_VERSION}`)
  const tarballName = `local-dsh-model-usage-${CURRENT_VERSION}.tgz`
  const ownSums = join(versionDir, 'SHA256SUMS.txt')
  if (existsSync(ownSums)) {
    const tarball = join(versionDir, tarballName)
    const recorded = digestFromSums(ownSums, tarballName)
    if (!existsSync(tarball)) fail(`history: this repository advertises a ${CURRENT_VERSION} artifact but ${tarball} is absent`)
    else if (recorded.ok === false) fail(`history: ${recorded.reason}`)
    else if (sha256Of(tarball) !== recorded.digest) fail(`history: the local ${CURRENT_VERSION} tarball no longer matches its own SHA256SUMS.txt`)
    else notes.push(`own ${CURRENT_VERSION} artifact matches its SHA256SUMS.txt`)
  } else {
    notes.push(`no local ${versionDir} artifact — not a failure, it simply has not been packed here yet`)
  }
}

if (failures.length > 0) {
  for (const message of failures) console.error(`[history] FAIL: ${message}`)
  console.error('[history] RESULT: release history is INCOMPLETE — fix the items above and run this script again.')
  process.exit(1)
}
for (const note of notes) console.log(`[history] ${note}`)
console.log(`[history] PASS — ${PREDECESSORS.length} predecessor archives, their published checksums and the host capability delta are verified read-only against ${root}.`)
console.log('[history] NOT verified: real installs, UI behaviour, or anything the integration suite owns. This script starts no service and installs nothing.')
