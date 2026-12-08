#!/usr/bin/env node
/**
 * @local/dsh-model-usage 0.2.16 — build, base-check & pack script.
 *
 *   node scripts/build.mjs --base-only  # scaffold/metadata/isolation check; no sources needed
 *   node scripts/build.mjs              # validate sources, assemble dist/
 *   node scripts/build.mjs --host-only  # interim: validate host only, emit dist/index.js
 *   node scripts/build.mjs --pack       # build + `npm pack` into ./artifacts/v<version>/
 *
 * SELF-CONTAINMENT RULE (public source tree): this script reads and writes ONLY
 * inside its own repository. `dist/` and `artifacts/v<version>/` are repo-local,
 * the npm cache and temporary files live under `./.cache/assembly/`, and no
 * predecessor release archive, neighbouring source tree or absolute machine path
 * is an input. Release-history integrity is a SEPARATE, explicitly invoked check:
 * `node scripts/history-check.mjs --fixtures <root>` (or `npm run check:history`).
 * It is never part of build, test or pack, and it fails — rather than skipping —
 * when the fixture root is missing. DSH-runtime probes are optional too
 * (`npm run check:dsh`), and are not gates here.
 *
 * Responsibilities (none of these touch the running DSH profile):
 *  1. Validate package metadata: exports/files whitelist, bundle patch row, locale,
 *     icon, docs and the update contract frozen at 0.2.11, which 0.2.12 carries
 *     unchanged. 0.2.11's headline is: ONE footer
 *     Check and NO implicit local source. The update dialog footer carries exactly
 *     two buttons — the source-manager button and, last, the single 检查/Check — and
 *     Check walks ONLY the rows the user added by hand: 0.2.10's implicit default
 *     path is gone, the `检查最新本地版本` and `重新读取版本列表` controls are removed,
 *     nothing is seeded from the Host's own roots, and even the EXISTING local
 *     archive directory has to be added as a row before it can be checked. The Host
 *     moves with it (this is NOT a client-only release): `dir` becomes a REQUIRED
 *     query parameter of GET /api/dsh-model-usage/local-update/versions (a no-arg
 *     call is 400 `dir-required` with zero filesystem access), a new NON-SCANNING
 *     GET /api/dsh-model-usage/local-update/metadata supplies the running version and
 *     the allow-listed roots as explicit add-suggestions only, and GET
 *     /api/dsh-model-usage/local-update/latest is retired to 410. That new surface is
 *     gated by verifyHostSurface() (route vocabulary, the five dir codes, the 410, no
 *     new module import, no new outbound call site) plus b9/b10/b15/b16. The retained
 *     0.2.8 total-granularity contract and the 0.2.7 versions/preview trust gates must
 *     not move. While a TODO(<version>-contract) marker survives in the shipped or gating
 *     material, --pack is refused.
 *  2. Validate src/host/index.js (plain ESM: `name`, `inject`, `apply`), gate its
 *     discovery surface, and copy it to dist/index.js. The host stays shape-checked
 *     (dependency-free node: builtins, no child process, no hard-coded home paths, no
 *     ssh/credential material, no session ids) against frozen in-repo ceilings, so no
 *     older release tree has to exist next to this repository.
 *  3. Wrap src/client/index.ts (CJS factory BODY + erasable TS types, no self-wrapping)
 *     into dist/client.js:
 *       window.__ModuleLoader__.load({ id, factory(require) { var module/exports …; <source>; return module.exports } })
 *     …matching the official decoration template shape, then evaluate the wrapper in a
 *     sandbox (window/document shims) and smoke-materialize the factory with a `react`
 *     stub. The client's route literals must be exactly the five routes 0.2.11 uses —
 *     no `local-update/latest`, no `remote-update/status`, no new network surface.
 *  4. Stamp a content hash of the client bundle as a header comment (rebuild = new bytes).
 *  5. --pack: npm pack the `files` whitelist into ./artifacts/v<version>/, verify the
 *     archive listing, then sha256 the tarball into that directory's own SHA256SUMS.txt.
 *     The pack destination is inside this repository, so a pack never writes outside it.
 *     A pack of THIS tree writes only its own version's directory: an artifact of any
 *     earlier release is never overwritten, replaced or reissued under its number.
 *
 * Isolation rules:
 *  - Every mutable path this script touches is inside the repository: `dist/`,
 *    `artifacts/v<version>/` (one tarball plus its own SHA256SUMS.txt) and
 *    `.cache/assembly/` (npm cache and temporary output). Nothing outside the
 *    repository is read as an input or written as an output, and no release archive of
 *    an earlier version is needed to build, test or pack this one.
 *  - Output directories are refused when they are symlinks, and the script cleans up
 *    only its own exact tarball name.
 *  - npm cache and temporary output stay under `./.cache/assembly/`.
 *
 * Packing is refused while any `TODO(<version>-contract)` marker remains in the shipped or
 * gating material (README*, docs/*, package.json, cordis.patch.yml, locale/*). Use
 * --allow-contract-todo only for interim builds, never a pack.
 */
import { spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import {
  existsSync, lstatSync, mkdirSync, readFileSync, readdirSync, rmSync,
  statSync, writeFileSync,
} from 'node:fs'
import { homedir } from 'node:os'
import { dirname, isAbsolute, join, relative, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import vm from 'node:vm'
import {
  DSH_TARGET_VERSION, ENGINES_DSH, HOST_FENCE, RELEASED_FLOOR as BASELINE_FLOOR,
  SHIPPED_HISTORY as BASELINE_HISTORY, auditEnginesRange, isClosedUpperBound, isPinnedOrClosed,
} from './compat-baseline.mjs'
const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..')

/**
 * The current release version has exactly ONE source: `package.json`.
 *
 * Up to 0.2.11 this file also carried a literal (`EXPECTED_VERSION = '0.2.11'`), so the
 * "is this the version we are releasing?" gate silently became "is this still 0.2.11?" and
 * every bump had to remember to edit the same number in build.mjs, install-check.mjs,
 * offline-check.mjs and test/integration/artifacts-paths.mjs. That duplicate is gone. What
 * replaces it is NOT weaker — three real gates now run before anything is built:
 *  1. the version is a plain three-part release semver (no `-local`, no `-rc.1` sneak-in);
 *  2. it is STRICTLY ABOVE `RELEASED_FLOOR`, the highest version whose artifact was ever
 *     built or published here — so a bump can never reuse, rename or overwrite a released
 *     number, and `artifacts/v<floor>/` stays untouched by construction;
 *  3. when a release tag is declared (`--tag vX.Y.Z`, or the Actions tag context), it must
 *     equal `v<package.json version>` character for character.
 * Per-version history (0.1.0 … 0.2.10 archives and their published checksums) is still
 * verified by the explicit entry point `scripts/history-check.mjs`, never by this build.
 */
const RELEASED_FLOOR = BASELINE_FLOOR
const pkg = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8'))
const EXPECTED_VERSION = pkg.version
const RELEASE_SEMVER = /^\d+\.\d+\.\d+$/

/** Numeric compare; returns <0, 0 or >0. Only ever used on RELEASE_SEMVER-shaped input. */
function compareSemver(a, b) {
  const pa = a.split('.').map(Number)
  const pb = b.split('.').map(Number)
  for (let i = 0; i < 3; i += 1) {
    if (pa[i] !== pb[i]) return pa[i] < pb[i] ? -1 : 1
  }
  return 0
}

/** `--tag vX.Y.Z`, else the Actions tag context, else null. */
function declaredTag(argv) {
  const at = argv.indexOf('--tag')
  if (at !== -1) return argv[at + 1] ?? ''
  if (process.env.GITHUB_REF_TYPE === 'tag') return process.env.GITHUB_REF_NAME ?? ''
  if (/^refs\/tags\//.test(process.env.GITHUB_REF ?? '')) return process.env.GITHUB_REF.replace(/^refs\/tags\//, '')
  return null
}

const DECLARED_TAG = declaredTag(process.argv.slice(2))
const versionErrors = []
if (!RELEASE_SEMVER.test(EXPECTED_VERSION)) {
  versionErrors.push(`package.json version "${EXPECTED_VERSION}" is not a plain release semver X.Y.Z`)
}
if (EXPECTED_VERSION !== pkg.version) {
  versionErrors.push('internal: version source is not package.json')
}
if (RELEASE_SEMVER.test(EXPECTED_VERSION) && compareSemver(EXPECTED_VERSION, RELEASED_FLOOR) <= 0) {
  versionErrors.push(`package.json version ${EXPECTED_VERSION} must be STRICTLY NEWER than the already released ${RELEASED_FLOOR} — an ever-built artifact is never reissued under the same number`)
}
if (DECLARED_TAG !== null && DECLARED_TAG !== `v${EXPECTED_VERSION}`) {
  versionErrors.push(`declared release tag "${DECLARED_TAG}" does not match v${EXPECTED_VERSION} from package.json — tag, manifest, artifact directory and tarball name must all agree`)
}
if (versionErrors.length > 0) {
  for (const message of versionErrors) console.error(`[build] FAIL: ${message}`)
  process.exit(1)
}
console.log(`[build] version ${EXPECTED_VERSION} (> floor ${RELEASED_FLOOR})${DECLARED_TAG ? `, tag ${DECLARED_TAG} agrees` : ''}`)

const SRC_HOST = join(ROOT, 'src/host/index.js')
const SRC_CLIENT = join(ROOT, 'src/client/index.ts')
const DIST = join(ROOT, 'dist')
const DIST_HOST = join(DIST, 'index.js')
const DIST_CLIENT = join(DIST, 'client.js')
const ARTIFACTS = join(ROOT, 'artifacts', `v${EXPECTED_VERSION}`)
const CACHE = join(ROOT, '.cache', 'assembly')
const NPM_CACHE = join(CACHE, 'npm-cache')
const TMP = join(CACHE, 'tmp')
const TARBALL_NAME = `local-dsh-model-usage-${EXPECTED_VERSION}.tgz`
// Local rehearsal artifact for this version, if one was packed here. Informational only:
// it is NOT a published release asset and must never be described as one in the README.
const LOCAL_REHEARSAL = existsSync(join(ROOT, 'artifacts', `v${EXPECTED_VERSION}`, TARBALL_NAME))
// Any release's unresolved-contract marker blocks a pack, not just this one's: the marker
// carries the version it was written for, so matching only the current version would let a
// stale `TODO(0.2.9-contract)` ship. Broadened deliberately; never narrow it again.
const CONTRACT_TODO = /TODO\(\d+\.\d+\.\d+-contract\)/
const CONTRACT_DOCS = ['README.md', 'README.zh.md', 'docs/DETAIL.md', 'docs/UPGRADE.md',
  'docs/LOCAL-UPDATE.md', 'package.json', 'cordis.patch.yml', 'locale/en.json', 'locale/zh.json']
// Release history is deliberately NOT an input of the default build: the predecessor
// release archives (0.1.0, 0.2.0 … 0.2.10) and their published checksums belong to
// `scripts/history-check.mjs`, the explicitly invoked history entry point that requires
// an external fixture root (see docs/HISTORY.md). Nothing below reads them.
//
// Frozen capability ceilings of THIS host source, so the "no new capability" rule stays
// enforced without an older tree to diff against. Both were measured from
// src/host/index.js at 0.2.11 (10 `node:` builtins; 2 matches of the outbound-call-site
// pattern below: the single `https.get(` in the remote transport and the `node:dns`
// resolver reference). Raising either number is a capability change and needs a review.
const ALLOWED_HOST_BUILTINS = [
  'node:crypto', 'node:dns', 'node:fs', 'node:fs/promises', 'node:https',
  'node:net', 'node:os', 'node:path', 'node:util', 'node:zlib',
]
const HOST_OUTBOUND_CALL_CEILING = 2
const HOST_OUTBOUND_CALL_PATTERN = /\bhttps?\.request\(|\bfetch\(|\bhttps?\.get\(|node:dns|\bnet\.connect\(/g

const SHIPPED_FILES = new Set([
  'package/dist/index.js',
  'package/dist/client.js',
  'package/cordis.patch.yml',
  'package/locale/en.json',
  'package/locale/zh.json',
  'package/icon.svg',
  'package/docs/DETAIL.md',
  'package/docs/UPGRADE.md',
  'package/docs/LOCAL-UPDATE.md',
  'package/docs/HISTORY.md',
  'package/docs/THIRD-PARTY.md',
  'package/README.md',
  'package/README.zh.md',
  'package/LICENSE',
  'package/package.json',
])

const failures = []
const fail = (message) => { failures.push(message) }
const need = (condition, message) => { if (!condition) fail(message); return condition }
const has = (flag) => process.argv.includes(flag)
const BASE_ONLY = has('--base-only')
const HOST_ONLY = has('--host-only')
const PACK = has('--pack')
const ALLOW_CONTRACT_TODO = has('--allow-contract-todo')
// Release builds pass --immutable: an artifact that already exists is never replaced in place.
const IMMUTABLE = has('--immutable') || process.env.DSH_MODEL_USAGE_IMMUTABLE === '1'

console.log(`[build] root: ${ROOT}`)
console.log(`[build] artifacts: ${ARTIFACTS}`)

/**
 * 0.2.11 DOES change the Host, so an equality gate against an older release would be the
 * wrong oracle - and the public tree has no older release beside it anyway. The surface is
 * gated instead against two things that live IN this repository: the exact route vocabulary
 * and refusal codes, and frozen capability ceilings for the host module (its `node:` builtin
 * imports and the number of outbound request call sites). `scripts/history-check.mjs`
 * re-runs those two capabilities as a real COMPARISON against the archived 0.2.10 host,
 * but only when an explicit fixture root is supplied.
 *
 * Behaviour is gated by the integration suite: b1/b2/b5/b7 statistics surface,
 * b6 preview, b9 the retired latest route, b10 the explicit-dir versions scan,
 * b11 total-granularity contract, b12/b13 remote surface, b14 the 0.2.10 dialog
 * inheritance, and b15/b16 the 0.2.11 single-Check / explicit-source contract.
 */

/** Strip comments/blank lines; leave `https://`-style URL text inside code intact. */
function stripHostComments(text) {
  return text
    .split('\n')
    .map(line => line.replace(/(^|[^:/])\/\/.*$/, '$1').trim())
    .filter(line => line !== '' && !line.startsWith('//') && !line.startsWith('/*') && !line.startsWith('*'))
    .join('\n')
}

/**
 * The seven routes frozen at 0.2.11 and retained by every later release. An entry leaves this
 * list only through a commit that also proves the route still answers — retirement is a
 * behaviour change, not a vocabulary change (`local-update/latest` stays listed because it stays
 * registered and answers 410).
 */
const HOST_ROUTES_0211 = [
  '/api/dsh-model-usage/local-update/latest',
  '/api/dsh-model-usage/local-update/metadata',
  '/api/dsh-model-usage/local-update/preview',
  '/api/dsh-model-usage/local-update/versions',
  '/api/dsh-model-usage/remote-update/preview',
  '/api/dsh-model-usage/remote-update/status',
  '/api/dsh-model-usage/summary',
]

/**
 * 0.2.13 adds exactly TWO routes, both POST-only, both behind the same connection fence, both
 * reachable only from an explicit Check on a saved `repo` row — there is no GET form of either,
 * so no image tag, prefetch or page load can reach them. A tenth route is a new capability and
 * must be a deliberate edit here, with the b16/b17 sets and the docs moving with it.
 */
const HOST_ROUTES_0213 = [
  '/api/dsh-model-usage/remote-update/releases',
  '/api/dsh-model-usage/remote-update/release-preview',
]

const HOST_ROUTES = [...HOST_ROUTES_0211, ...HOST_ROUTES_0213]

function verifyHostSurface() {
  if (!existsSync(SRC_HOST)) return // reported by the host-source section
  const hostText = readFileSync(SRC_HOST, 'utf8')
  const routeLiteral = /['"`](\/api\/dsh-model-usage[A-Za-z0-9/_-]*)['"`]/g
  const routes = [...new Set([...hostText.matchAll(routeLiteral)].map(m => m[1]))].sort()
  const extra = routes.filter(r => !HOST_ROUTES.includes(r))
  const missing = HOST_ROUTES.filter(r => !routes.includes(r))
  need(extra.length === 0,
    `host surface gate: src/host/index.js serves unknown route(s) — a new endpoint is a new capability: ${extra.join(', ')}`)
  need(missing.length === 0,
    `host surface gate: src/host/index.js must serve exactly the seven routes frozen at 0.2.11 plus the two explicit GitHub Releases routes of ${EXPECTED_VERSION}: missing ${missing.join(', ')}`)
  need(routes.length === HOST_ROUTES.length,
    `host surface gate: the host route set must be ${HOST_ROUTES.length} paths for ${EXPECTED_VERSION}, found ${routes.length}`)
  for (const code of ['dir-required', 'dir-invalid', 'dir-not-allowed', 'dir-unavailable', 'versions-failed']) {
    need(hostText.includes(code), `host surface gate: the versions scan must answer the '${code}' refusal frozen at 0.2.11`)
  }
  // 0.2.13's own additions, named rather than counted: a repo source that silently lost its
  // allow-list or its digest cross-check would still pass a route-count check alone.
  for (const token of ['remoteUpdateAllowedRepos', 'repo-not-allowed', 'release-assets.githubusercontent.com',
    'api.github.com', 'sums-entry-missing', 'version-mismatch']) {
    need(hostText.includes(token),
      `host surface gate: 0.2.13 must keep the trust token '${token}' in src/host/index.js (repo allow-list, refusal code, asset redirect host, fixed API host, sums cross-check, tag/manifest identity)`)
  }
  need(/\b410\b/.test(hostText), 'host surface gate: GET local-update/latest must be retired with a 410 answer')
  need(/['"]dir['"]|searchParams\.get\(['"]dir['"]\)/.test(hostText),
    'host surface gate: the versions route must read the required `dir` query parameter')
  need(/allowedRoots/.test(hostText) && /metadata/.test(hostText),
    'host surface gate: the non-scanning metadata route must expose allowedRoots')
  // Trust vocabulary carried over from 0.2.9/0.2.10 — 0.2.11 must not relax it.
  for (const keep of ['remoteUpdateEnabled', 'remoteUpdateAllowedHosts', 'remoteUpdateMaxBytes',
    'remoteUpdateTimeoutMs', 'digest-mismatch', 'localUpdateCheck', 'SHA256SUMS.txt']) {
    need(hostText.includes(keep), `host surface gate: the retained trust token '${keep}' is gone from src/host/index.js`)
  }
  // 0.2.14 fence: the carrier admits the peer and the route declares `auth: 'required'`.
  // `connection.requestRejection` was removed from DSH's connection service (upgrade guide
  // v0.2.2-rc.2/connection-page-peer, live from HOST_FENCE.removedIn), and 0.2.14 keeps NO
  // fallback: the fence reads the admitted Peer and refuses otherwise. Counting `auth: 'required'`
  // with its trailing comma keeps prose mentions in the header comments from satisfying the gate.
  const fenced = (hostText.match(new RegExp(HOST_FENCE.registrationToken.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'g')) ?? []).length
  need(fenced === HOST_ROUTES.length,
    `host fence gate: every exact route must register with ${HOST_FENCE.registrationToken} — found ${fenced} for ${HOST_ROUTES.length} routes (the carrier denies a required route with no admitted peer by answering 503, so an unfenced registration is a trust regression, not a style choice)`)
  need(HOST_FENCE.requiredRegistrations === HOST_ROUTES.length,
    `host fence gate: scripts/compat-baseline.mjs declares ${HOST_FENCE.requiredRegistrations} fenced routes but the frozen route set is ${HOST_ROUTES.length} — reconcile the baseline with HOST_ROUTES`)
  const exactKind = (hostText.match(/kind:\s*'exact'/g) ?? []).length
  need(exactKind >= HOST_ROUTES.length,
    `host fence gate: expected at least ${HOST_ROUTES.length} "${HOST_FENCE.routeKind}" registrations, found ${exactKind}`)
  for (const token of HOST_FENCE.modernRequired) {
    need(hostText.includes(token),
      `host fence gate: the modern fence must use '${token}' in src/host/index.js (owner-principal refusal is the shipped dsh-host-open-in-app pattern)`)
  }
  const fenceSites = (hostText.match(new RegExp(`\\b${HOST_FENCE.fenceFunction}\\(`, 'g')) ?? []).length
  need(fenceSites >= HOST_FENCE.fenceCallSitesMin + 1,
    `host fence gate: ${HOST_FENCE.fenceFunction}() must be defined and called at least ${HOST_FENCE.fenceCallSitesMin} times to cover ${HOST_ROUTES.length} routes, found ${fenceSites} occurrences`)
  for (const dead of HOST_FENCE.forbiddenCalls) {
    need(!hostText.includes(dead),
      `host fence gate: the host still calls ${dead} — this runtime admits the peer itself (see ${HOST_FENCE.guide}); a second trust decision on an admitted request is not a fallback, it is a bypass`)
  }
  {
    const injectLine = /export const inject = \[([^\]]*)\]/.exec(hostText)
    const declared = injectLine === null ? null : injectLine[1].split(',').map(s => s.trim().replace(/['"]/g, '')).filter(Boolean)
    need(declared !== null && declared.join(',') === HOST_FENCE.hostInject.join(','),
      `host fence gate: src/host/index.js must declare inject = [${HOST_FENCE.hostInject.map(s => `'${s}'`).join(', ')}] (no auth surface is touched, so no \`connection\` edge), got ${JSON.stringify(declared)}`)
  }
  // No new module capability, and never a child process.
  const importsOf = (text) => [...new Set([...text.matchAll(/^\s*import\s+(?:type\s+)?[^'"]*['"]([^'"]+)['"]/gm)].map(m => m[1]))]
  const nowImports = importsOf(hostText)
  const forbidden = nowImports.filter(spec => !spec.startsWith('node:'))
  need(forbidden.length === 0,
    `host surface gate: dependency-free rule broken, non-node: imports: ${forbidden.join(', ')}`)
  need(!nowImports.some(spec => /child_process/.test(spec)),
    'host surface gate: src/host/index.js must not spawn a child process')
  // Frozen in-repo ceilings: the no-new-capability rule needs no older tree.
  const added = nowImports.filter(spec => !ALLOWED_HOST_BUILTINS.includes(spec))
  need(added.length === 0,
    `host surface gate: src/host/index.js imports a module outside the frozen builtin allow-list (measured at 0.2.11) - a new capability: ${added.join(', ')}`)
  const calls = (hostText.match(HOST_OUTBOUND_CALL_PATTERN) ?? []).length
  need(calls <= HOST_OUTBOUND_CALL_CEILING,
    `host surface gate: outbound request call sites are ${calls}, over the frozen ceiling ${HOST_OUTBOUND_CALL_CEILING} (measured at 0.2.11) - ${EXPECTED_VERSION} adds no network path`)
}

/** Every mutable path must stay inside this repository (cross-platform path API). */
function insideRepo(target) {
  const rel = relative(ROOT, resolve(target))
  return rel !== '' && !rel.startsWith('..') && !isAbsolute(rel)
}

function verifyIsolation() {
  for (const target of [DIST, ARTIFACTS, NPM_CACHE, TMP]) {
    if (!insideRepo(target)) {
      fail(`isolation: output path is outside the repository: ${target}`)
    }
  }
  for (const target of [NPM_CACHE, TMP]) {
    if (!resolve(target).startsWith(`${CACHE}/`)) {
      fail(`isolation: cache path escaped ${CACHE}: ${target}`)
    }
  }
  if (ARTIFACTS !== join(ROOT, 'artifacts', `v${EXPECTED_VERSION}`)) {
    fail(`isolation: artifacts destination escaped ./artifacts/v${EXPECTED_VERSION}: ${ARTIFACTS}`)
  }
  for (const target of [DIST, ARTIFACTS, CACHE]) {
    if (existsSync(target) && lstatSync(target).isSymbolicLink()) {
      fail(`isolation: output path is a symlink and will not be written: ${target}`)
    }
  }
}

/**
 * Public-tree hygiene: the repository must be publishable as it stands, so no file in
 * it may carry an absolute machine path or reach outside itself. Four concrete rules,
 * checked over the tracked text files (build output and caches are not scanned):
 *  1. nothing may contain the home directory of the machine running the check;
 *  2. no `/home/<name>/` or `/Users/<name>/` literal except the obviously synthetic
 *     placeholder accounts the tests use to exercise path handling;
 *  3. no path expression that walks above the repository root (three or more parent segments in one
 *     path, or resolving the parent of the repository as an input).
 *  4. no private-workspace identifier: the maintainer's own skill, agent and profile names
 *     are not part of this package's vocabulary and must never reach the published docs, the
 *     shipped UI copy or the scripts. They are matched from fragments below, so this rule
 *     does not match its own source.
 */
const HYGIENE_TEXT_SUFFIXES = ['.mjs', '.cjs', '.js', '.ts', '.json', '.md', '.yml', '.yaml']
const HYGIENE_SKIP_DIRS = new Set(['.cache', '.git', 'node_modules', 'dist', 'artifacts'])
const SYNTHETIC_ACCOUNTS = 'example|examples|someone|tester|user|username|other'
const PRIVATE_SKILL_RE = new RegExp('dsh-' + 'plugin-(?:package|open-source|bundle)\\b', 'g')
const PRIVATE_AGENT_RE = /\busage0\d{2,3}-(?:ui|host|remote|cn|check|probe)\b/g

function hygieneWalk(dir, prefix, offenders) {
  for (const entry of readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
    if (HYGIENE_SKIP_DIRS.has(entry.name)) continue
    const abs = join(dir, entry.name)
    const rel = prefix === '' ? entry.name : `${prefix}/${entry.name}`
    if (entry.isDirectory()) { hygieneWalk(abs, rel, offenders); continue }
    if (!entry.isFile()) continue
    const dot = entry.name.lastIndexOf('.')
    if (dot < 0 || !HYGIENE_TEXT_SUFFIXES.includes(entry.name.slice(dot).toLowerCase())) continue
    const text = readFileSync(abs, 'utf8')
    const escapePattern = new RegExp('\\.\\.[/\\\\]\\.\\.[/\\\\]\\.\\.', 'g')
    const home = homedir()
    if (home && text.includes(home)) offenders.push(`${rel}: absolute home path of this machine (${home})`)
    const account = new RegExp(`(?:/home/|\\\\Users\\\\|/Users/)(?!${SYNTHETIC_ACCOUNTS}\\b)[A-Za-z0-9._-]{2,}[/\\\\]`)
    const accountMatch = account.exec(text)
    if (accountMatch !== null) offenders.push(`${rel}: absolute account path "${accountMatch[0]}"`)
    if (escapePattern.test(text)) offenders.push(`${rel}: path traversal above the repository (three parent segments in one path)`)
    if (/resolve\(ROOT, '\.'\)/.test(text)) offenders.push(`${rel}: resolves the parent of the repository as an input`)
    for (const [pattern, label] of [[PRIVATE_SKILL_RE, 'private workspace skill name'], [PRIVATE_AGENT_RE, 'private agent/profile name']]) {
      pattern.lastIndex = 0
      const found = pattern.exec(text)
      if (found !== null) offenders.push(`${rel}: ${label} "${found[0]}"`)
    }
  }
}

function verifyPublicTree() {
  const offenders = []
  hygieneWalk(ROOT, '', offenders)
  need(offenders.length === 0,
    `public tree hygiene: ${offenders.length} file(s) leak a machine path, a private workspace name, or reach outside the repository:\n  ${offenders.join('\n  ')}`)
}

// ---------------------------------------------------------------------------
// 1. Package metadata + patch + display resources + docs
// ---------------------------------------------------------------------------
need(pkg.name === '@local/dsh-model-usage', 'package.json: name must be @local/dsh-model-usage')
// Version consistency is structural, not a copy-pasted literal: one manifest value must
// drive the artifact directory AND the tarball name, and it may never step on a version
// that was already built or published.
need(ARTIFACTS === join(ROOT, 'artifacts', `v${pkg.version}`) && TARBALL_NAME === `local-dsh-model-usage-${pkg.version}.tgz`,
  `package.json: version ${pkg.version} must drive both ./artifacts/v<version>/ and the tarball name (got ${ARTIFACTS}, ${TARBALL_NAME})`)
need(compareSemver(pkg.version, RELEASED_FLOOR) > 0,
  `package.json: version must stay strictly above the already released ${RELEASED_FLOOR}; ${pkg.version} is not`)
need(pkg.private === true, 'package.json: private must stay true (trial package)')
need(pkg.engines?.dsh === ENGINES_DSH,
  `package.json: engines.dsh must equal scripts/compat-baseline.mjs ENGINES_DSH (${ENGINES_DSH}), got ${JSON.stringify(pkg.engines?.dsh)} — one source of truth; widen the baseline only with measured evidence, never to make an install succeed`)
need(isPinnedOrClosed(pkg.engines?.dsh ?? ''),
  `package.json: engines.dsh ${JSON.stringify(pkg.engines?.dsh)} must pin one version or close its upper bound against prereleases (DSH evaluates with includePrerelease, so "<0.3.0" still admits 0.3.0-alpha.1)`)
{
  const rangeErrors = auditEnginesRange(pkg.engines?.dsh ?? '', DSH_TARGET_VERSION)
  need(rangeErrors.length === 0,
    `package.json: engines.dsh ${JSON.stringify(pkg.engines?.dsh)} is not a truthful declaration for ${DSH_TARGET_VERSION}: ${rangeErrors.join('; ')}`)
}
need(pkg.type === 'module', 'package.json: type must be "module"')
need(pkg.dsh?.bundle?.patch === './cordis.patch.yml', 'package.json: dsh.bundle.patch must point at ./cordis.patch.yml')
need(pkg.dsh?.client?.platform === 'web', 'package.json: dsh.client.platform must be "web"')
need(Array.isArray(pkg.dsh?.client?.inject)
  && pkg.dsh.client.inject.includes('@deepseek-ai/dsh-client-ui-layout')
  && pkg.dsh.client.inject.includes('@deepseek-ai/dsh-client-ui-sidebar'),
'package.json: dsh.client.inject must include the layout and sidebar client rows')
need(typeof pkg.exports?.['./client'] === 'string', 'package.json: exports["./client"] missing')
need(pkg.exports?.['.'] === './dist/index.js', 'package.json: exports["."] must point at ./dist/index.js')
need(pkg.files?.includes('docs'), 'package.json: files must ship docs/ (contract + upgrade docs)')
for (const banned of ['src', 'test', 'scripts', 'node_modules', 'artifacts', '.cache']) {
  if (pkg.files?.some(entry => entry === banned || entry.startsWith(`${banned}/`))) {
    fail(`package.json: files must not ship ${banned}`)
  }
}

const patchText = readFileSync(join(ROOT, 'cordis.patch.yml'), 'utf8')
need(patchText.includes('id: dsh-model-usage'), 'cordis.patch.yml: insert row id `dsh-model-usage` missing')
need(patchText.includes("name: '@local/dsh-model-usage'"), 'cordis.patch.yml: insert row name missing')
need(!/config:/i.test(patchText), 'cordis.patch.yml: this version declares no Config; the row must not carry config')
const patchProse = patchText.replace(/[#\s]+/g, ' ')
// The bundle patch must speak about the release it ships, not about the release the
// comment was first written for. Derived from package.json, so it cannot go stale.
need(patchProse.includes(EXPECTED_VERSION),
  `cordis.patch.yml: comment must name the version being released (${EXPECTED_VERSION})`)
// The warning must name every version that has ever shipped, in order, and must end with the
// version being released. Derived from `package.json` + the published history below, so a bump
// cannot leave this sentence talking about an older release (a literal list here went stale at
// every one of 0.2.10 → 0.2.11 → 0.2.12 before this was made derived).
const SHIPPED_HISTORY = [...BASELINE_HISTORY]
const NEVER_ENABLE = [...SHIPPED_HISTORY.filter(v => v !== EXPECTED_VERSION), EXPECTED_VERSION]
  .sort(compareSemver)
const neverPhrase = 'never enable '
  .concat(NEVER_ENABLE.join(', '))
  .replace(/, ([^,]+)$/, ' and $1')
need(patchProse.toLowerCase().includes(neverPhrase.toLowerCase()),
  `cordis.patch.yml: comment must warn that ${NEVER_ENABLE.join(', ')} are never enabled together (expected the sentence to end "… ${NEVER_ENABLE.slice(-2).join(' and ')}")`)
need(/0\.2\.11 is an in-place upgrade of the SAME package/i.test(patchProse),
  'cordis.patch.yml: comment must state that 0.2.11 is an in-place upgrade of the same package/row')
// Retained 0.2.8 contract: the patch comment must still name the one
// new optional query parameter, the two new timeline units, the four fixed month
// segments, and the no-overlap / full-table rules.
need(/granularity=month\|week\|day/.test(patchProse),
  'cordis.patch.yml: comment must name the new optional granularity=month|week|day parameter')
need(/period=total/.test(patchProse),
  'cordis.patch.yml: comment must scope granularity to period=total only')
need(/400 BEFORE the ledger is read|400 before the ledger/i.test(patchProse),
  'cordis.patch.yml: comment must state an invalid granularity combination is 400 before any ledger read')
need(/timeline\.unit/.test(patchProse) && /month-segment/.test(patchProse) && /week/.test(patchProse),
  'cordis.patch.yml: comment must name the new timeline.unit values month-segment and week')
need(/days 1-7, 8-14, 15-21 and 22 to[^\n]{0,40}(last day of that month|month-end)/i.test(patchProse),
  'cordis.patch.yml: comment must state the four fixed month segments (1-7, 8-14, 15-21, 22-month-end)')
need(/period=month/i.test(patchProse) && /month-segment/.test(patchProse),
  'cordis.patch.yml: comment must attribute the month-segment chart to the period=month window')
need(/no day is counted in two neighbouring buckets|no end-day chart overlap|never counted in two neighbouring buckets/i.test(patchProse),
  'cordis.patch.yml: comment must state the chart has no overlap at the end day')
need(/7-day Monday-Sunday|Monday-Sunday window/i.test(patchProse),
  'cordis.patch.yml: comment must keep the 7-day Monday-Sunday week rule')
need(/24 buckets per page at every grain/i.test(patchProse),
  'cordis.patch.yml: comment must state paging stays 24 buckets per page at every grain')
need(/table always aggregates the FULL selected period/i.test(patchProse),
  'cordis.patch.yml: comment must state the table keeps the full period regardless of grain/page')
need(/omitting granularity reproduces the 0\.2\.7 total response exactly/i.test(patchProse),
  'cordis.patch.yml: comment must state that omitting granularity reproduces the 0.2.7 total response')
need(/local-update\/versions/.test(patchProse),
  'cordis.patch.yml: comment must name the preserved 0.2.7 GET /api/dsh-model-usage/local-update/versions scan')
need(/local-update\/latest/.test(patchProse),
  'cordis.patch.yml: comment must record that the 0.2.6 GET /api/dsh-model-usage/local-update/latest route is preserved')
need(/read-only/i.test(patchProse),
  'cordis.patch.yml: comment must record that the versions scan is read-only (it installs nothing)')
need(/no network/i.test(patchProse),
  'cordis.patch.yml: comment must record that the LOCAL update routes make no network requests')
// 0.2.9: the remote half must be documented as opt-in and bounded, never automatic.
need(/remote-update\/preview/.test(patchProse) && /remote-update\/status/.test(patchProse),
  'cordis.patch.yml: comment must name the new Host routes POST /api/dsh-model-usage/remote-update/preview and GET /api/dsh-model-usage/remote-update/status')
need(/remoteUpdateEnabled/i.test(patchProse) && /(disabled by default|off by default|default:\s*false|默认关闭|默认禁用)/i.test(patchProse),
  'cordis.patch.yml: comment must state that remote update preview is DISABLED BY DEFAULT (remoteUpdateEnabled)')
need(/(one|at most one|exactly one|单个|一个)[^\n]{0,120}(archive|https|request|fetch)|at most ONE read-only HTTPS GET/i.test(patchProse),
  'cordis.patch.yml: comment must bound the remote check to one archive / one HTTPS GET')
need(/staging/i.test(patchProse) && /SHA256/i.test(patchProse),
  'cordis.patch.yml: comment must state the remote archive is staged and SHA256-validated')
// 0.2.11 headline gates: exactly ONE footer Check, NO implicit local source (an existing
// local archive directory must be added by hand), and the Host narrowed to explicit input.
need(/0\.2\.11 deliberately narrows the Host discovery surface|NOT a client-only release/i.test(patchProse),
  'cordis.patch.yml: comment must state that 0.2.11 is NOT client-only but narrows the Host discovery surface')
need(/Exactly ONE Check|ONE 检查|exactly two buttons/i.test(patchProse),
  'cordis.patch.yml: comment must state the main dialog footer carries exactly two buttons and ONE Check')
need(/source-manager (sub-)?modal has none|has no Check of its own|不再有检查按钮|no Check of its own/i.test(patchProse),
  'cordis.patch.yml: comment must state the source-manager modal has no Check of its own')
need(/检查最新本地版本/.test(patchProse) && /重新读取版本列表/.test(patchProse) && /REMOVED|removed/i.test(patchProse),
  'cordis.patch.yml: comment must state that 0.2.10 check-latest and reload-versions controls are removed')
need(/data-dshmu-latest-action/.test(patchProse) && /data-dshmu-versions-action/.test(patchProse),
  'cordis.patch.yml: comment must name the DOM markers removed with those controls')
need(/version list starts EMPTY|the version list is EMPTY|版本列表为空/i.test(patchProse) && /data-dshmu-update-empty/.test(patchProse),
  'cordis.patch.yml: comment must state zero saved rows leaves the list empty with the add-source prompt')
need(/Check walks ONLY the rows the user added|只走用户已保存的来源|ONLY the saved rows/i.test(patchProse),
  'cordis.patch.yml: comment must state Check walks only the explicitly saved rows')
need(/even an existing local archive directory must be added|including an existing local archive directory|包括本已存在的本机归档目录|EVERY source must be added by hand/i.test(patchProse),
  'cordis.patch.yml: comment must state that even an existing local archive directory must be added manually')
// 0.2.11 proved this with an inline suggest-add button; 0.2.13 removed that button, so the SAME
// invariant (roots are offered, never written) is now pinned on the local-browse layer instead. The
// assertion moved with the mechanism — deleting it would have retired the guarantee silently.
need(/never auto-added|不会被自动写入|不会被自动加入|都不会被自动/i.test(patchProse)
  && /data-dshmu-browse-action/.test(patchProse)
  && /(Add (is|remains|stays) the only writer|only (the )?writer of a saved row|唯一的写入入口)/i.test(patchProse),
  'cordis.patch.yml: comment must state allowedRoots are never auto-added, are reachable only through the 0.2.13 local-browse layer (data-dshmu-browse-action), and that Add stays the only writer of a row')
need(/dir` is now a REQUIRED query parameter|dir 成为 versions 的必填/i.test(patchProse),
  'cordis.patch.yml: comment must state that `dir` is now required on the versions route')
need(/400 `dir-required` BEFORE any filesystem access|不带参数的请求在读文件系统之前/i.test(patchProse),
  'cordis.patch.yml: comment must state a no-argument versions call is 400 dir-required with zero filesystem access')
need(/allow-list/.test(patchProse) && /403 `dir-not-allowed`|403 dir-not-allowed/i.test(patchProse) && /never becomes a way to browse the host|绝不会被用来浏览主机|can never be used to browse the host/i.test(patchProse),
  'cordis.patch.yml: comment must state the dir is allow-listed before any stat, so the route cannot browse the host')
for (const code of ['dir-invalid', 'dir-unavailable', 'versions-failed']) {
  need(patchProse.includes(code), `cordis.patch.yml: comment must keep the versions refusal code ${code}`)
}
need(/local-update\/metadata/.test(patchProse) && /discovery:'explicit'|discovery: 'explicit'/i.test(patchProse) && /allowedRoots:\[\{path, origin:/.test(patchProse),
  'cordis.patch.yml: comment must name the new NON-SCANNING metadata route and its exact answer keys')
need(/NON-SCANNING/.test(patchProse) && /(reading no directory|reads no directory|不读任何目录)/i.test(patchProse),
  'cordis.patch.yml: comment must state the metadata route reads no directory and lists nothing')
need(/local-update\/latest is RETIRED/.test(patchProse) && /410/.test(patchProse) && /never contains that route string|no longer contains that route string/i.test(patchProse),
  'cordis.patch.yml: comment must state GET local-update/latest is retired to 410 and gone from the client source')
need(/currentVersion, latest,.*truncated, reason|truncated, reason: null \| "disabled"/.test(patchProse) && /keeps the 0\.2\.7 keys/i.test(patchProse),
  'cordis.patch.yml: comment must document the 0.2.11 versions 200 key set (0.2.7 keys plus latest and reason)')
need(/data-dshmu-source-value/.test(patchProse) && /(editing or deleting|编辑或删除)[\s\S]{0,160}(drops|丢弃)/i.test(patchProse),
  'cordis.patch.yml: comment must state that editing or deleting a row drops exactly that source result rows')
need(/dir \| archive \| remote/.test(patchProse) && /implicit `listing` origin is gone|implicit .listing. origin is gone/i.test(patchProse),
  'cordis.patch.yml: comment must state merged origins are dir | archive | remote, with 0.2.10 implicit listing gone')
need(/no new module capability|no child process/i.test(patchProse) && /no new (node: )?import|no new `node:` import|无新增模块导入/i.test(patchProse) && /no new outbound call site|无新增出站调用点/i.test(patchProse),
  'cordis.patch.yml: comment must state 0.2.11 adds no child process, no new import and no new outbound call site')
need(/(add, edit, \ndelete|add, edit, delete|新增、编辑、删除)[\s\S]{0,60}(no network request|零网络)/i.test(patchProse.replace(/\s+/g, ' ').replace(/ /g, ' '),
  ) || /perform no network request at all/i.test(patchProse) || /四个动作零网络请求/i.test(patchProse),
  'cordis.patch.yml: comment must state that add, edit, delete and close perform no network request at all')
need(/manual, serial and bounded|手动、串行且有界/i.test(patchProse) && /at most 20 candidates|最多 20 个候选/i.test(patchProse) && /ONE request in flight|only one request in flight|同时只有一笔在途/i.test(patchProse),
  'cordis.patch.yml: comment must state Check is manual, serial and bounded (20 candidates, one in flight)')
need(/(only|ONLY)[\s\S]{0,40}(validated|严格校验)/i.test(patchProse) && /de-duplicat|去重/i.test(patchProse) && /200/.test(patchProse),
  'cordis.patch.yml: comment must state only validated results merge, de-duplicated and capped at 200 rows')
need(/data-dshmu-origin/.test(patchProse),
  'cordis.patch.yml: comment must describe merged rows carrying their explicit origin as data-dshmu-origin plus an origin note')
need(/never calls it and never polls|不调用它、也不轮询|不调用也不轮询/i.test(patchProse),
  'cordis.patch.yml: comment must state the client never calls or polls remote-update/status')
need(/成功 N／失败 M／忽略 K|N succeeded \/ M failed \/ K ignored/i.test(patchProse),
  'cordis.patch.yml: comment must keep the per-row failure report plus the 成功 N／失败 M／忽略 K summary')
need(/确认本地更新/.test(patchProse) && /确认更新/.test(patchProse) && /返回/.test(patchProse),
  'cordis.patch.yml: comment must describe the separate 确认本地更新 dialog (确认更新 / 返回)')
need(/知道了/.test(patchProse) && /rollback-guide|回滚指引/i.test(patchProse),
  'cordis.patch.yml: comment must describe the separate rollback-guide dialog (知道了)')
need(/scroll position/i.test(patchProse) && /inert/i.test(patchProse) && /Escape closes only the top/i.test(patchProse),
  'cordis.patch.yml: comment must state the main list keeps its scroll position, the background is inert, and Escape closes only the top sub-dialog')
need(/adds no new unsafe capability|no unauthenticated route|不新增任何能力/i.test(patchProse),
  'cordis.patch.yml: comment must state that 0.2.11 adds no new unsafe capability and relaxes no trust gate')

for (const locale of ['en', 'zh']) {
  const file = join(ROOT, `locale/${locale}.json`)
  if (need(existsSync(file), `locale/${locale}.json missing`)) {
    const data = JSON.parse(readFileSync(file, 'utf8'))
    need(typeof data.meta?.title === 'string' && data.meta.title.length > 0, `locale/${locale}.json: meta.title missing`)
    need(typeof data.meta?.description === 'string' && data.meta.description.length > 0, `locale/${locale}.json: meta.description missing`)
    need(data.meta?.detail === 'docs/DETAIL.md', `locale/${locale}.json: meta.detail must name docs/DETAIL.md`)
    need(/0\.2\.11/.test(data.meta.description), `locale/${locale}.json: description must name 0.2.11`)
    need(/0\.2\.10/.test(data.meta.description), `locale/${locale}.json: description must name the replaced 0.2.10`)
    need(/0\.2\.9/.test(data.meta.description), `locale/${locale}.json: description must name the 0.2.9 trust gates it keeps`)
    need(/0\.2\.8/.test(data.meta.description), `locale/${locale}.json: description must name the retained 0.2.8 grain contract`)
    need(/0\.2\.7/.test(data.meta.description), `locale/${locale}.json: description must name the retained 0.2.7 versions modal`)
    need(/0\.2\.6/.test(data.meta.description), `locale/${locale}.json: description must name the 0.2.6 latest check that 0.2.11 retires`)
    need(/0\.2\.5/.test(data.meta.description), `locale/${locale}.json: description must name the preserved 0.2.5 layout`)
    need(/0\.2\.4/.test(data.meta.description), `locale/${locale}.json: description must name the preserved 0.2.4 control row`)
    need(/date|日期/i.test(data.meta.description), `locale/${locale}.json: description must mention the date field`)
    need(/footer|页脚|底部/i.test(data.meta.description), `locale/${locale}.json: description must mention the chart footer row`)
    need(/pagination|分页|24[ -]?bucket|每页 24/i.test(data.meta.description), `locale/${locale}.json: description must mention chart pagination`)
    need(/cent(?:er|re)|居中|铺满|fills? the main pane/i.test(data.meta.description),
      `locale/${locale}.json: description must mention the retained centred full-page layout`)
    need(/scroll|滚动/i.test(data.meta.description), `locale/${locale}.json: description must mention the retained vertical scrolling`)
    // 0.2.11 RETIRES the 0.2.6 latest route: the description must name it and the 410.
    need(/local-update\/latest/.test(data.meta.description) && /(retired|410|退役)/i.test(data.meta.description),
      `locale/${locale}.json: description must state GET local-update/latest is RETIRED with a 410 in 0.2.11`)
    need(/preview|预览/i.test(data.meta.description), `locale/${locale}.json: description must mention the retained preview`)
    need(/confirm|确认/i.test(data.meta.description), `locale/${locale}.json: description must mention the retained explicit confirmation`)
    // Retained 0.2.8 granularity contract: the description must still name the new
    // optional parameter, its three values, the two new timeline units, the four
    // fixed month segments, the 7-day week, the no-overlap rule, the 24-per-page
    // rule at every grain, the full-period table, and the unchanged default.
    need(/granularity/i.test(data.meta.description), `locale/${locale}.json: description must name the new total granularity switch`)
    need(/month\|week\|day|月\/周\/日/.test(data.meta.description), `locale/${locale}.json: description must list the granularity values month|week|day`)
    need(/period=total|总计/.test(data.meta.description), `locale/${locale}.json: description must scope granularity to the total window`)
    need(/month-segment|month segment|分段|月段/.test(data.meta.description), `locale/${locale}.json: description must name the new month-segment timeline unit`)
    need(/timeline\.unit|时间桶单位|新增[^\n]{0,40}week/.test(data.meta.description), `locale/${locale}.json: description must name the timeline.unit change`)
    need(/1\s*[-–—~]?\s*7\s*[,，、]\s*8\s*[-–—~]?\s*14\s*[,，、]\s*15\s*[-–—~]?\s*21\s*[,，、]\s*22[\s\S]{0,60}(month[-\s]end|month end|last day|最后一天|月末|月底)/.test(data.meta.description),
      `locale/${locale}.json: description must state the four month segments 1-7, 8-14, 15-21, 22-month-end`)
    need(/Monday.?Sunday|周一|周一至周日/.test(data.meta.description), `locale/${locale}.json: description must keep the 7-day Monday-Sunday week`)
    need(/no day is counted twice|not counted twice|no overlap|不会与相邻段重叠|不会把同一天[\s\S]{0,8}算进两个|不重叠|不会重叠/i.test(data.meta.description),
      `locale/${locale}.json: description must state the chart has no overlap at the end day`)
    need(/full selected period|完整的所选周期|完整周期|full period/i.test(data.meta.description),
      `locale/${locale}.json: description must state the table keeps aggregating the full period`)
    need(/omitting granularity reproduces the 0\.2\.7|不传 granularity[\s\S]{0,40}0\.2\.7/i.test(data.meta.description),
      `locale/${locale}.json: description must state that omitting granularity reproduces the 0.2.7 total response`)
    // The 0.2.7 versions-scan release stays preserved through 0.2.10: the description must still
    // name the read-only route, the version list it feeds (labelled rows),
    // the no-live-install rule for older archives, and the zero-network promise.
    need(/local-update\/versions/.test(data.meta.description), `locale/${locale}.json: description must name the preserved GET local-update/versions scan`)
    need(/modal|弹窗|dialog/i.test(data.meta.description), `locale/${locale}.json: description must mention the dialogs`)
    need(/label|标签/i.test(data.meta.description), `locale/${locale}.json: description must mention the version labels`)
    need(/newest|最新|可更新/i.test(data.meta.description), `locale/${locale}.json: description must distinguish the newest archive (newest/current/older labels)`)
    need(/current|当前/i.test(data.meta.description), `locale/${locale}.json: description must distinguish the current version`)
    need(/older|更早|较旧|较早/i.test(data.meta.description), `locale/${locale}.json: description must distinguish older archives`)
    need(/live.?install|直接安装/i.test(data.meta.description), `locale/${locale}.json: description must state that older archives are never live-installed`)
    need(/rollback|回滚/i.test(data.meta.description), `locale/${locale}.json: description must point older archives at the official rollback path`)
    need(/network|网络/i.test(data.meta.description), `locale/${locale}.json: description must keep the no-network promise for the LOCAL update routes`)
    // 0.2.11 headline gates: ONE footer Check, no implicit source, an explicit dir
    // parameter on the Host, a non-scanning metadata route, and the retired latest route.
    need(/source-manager (sub-)?modal|来源管理(子)?弹窗/i.test(data.meta.description),
      `locale/${locale}.json: description must say the sources live in a separate source-manager modal`)
    need(/exactly two buttons|只有两个按钮|ONE .{0,3}Check.{0,40}|单个「检查」|单个检查/i.test(data.meta.description),
      `locale/${locale}.json: description must state the footer carries exactly two buttons and ONE Check`)
    need(/(check latest|检查最新本地版本)[\s\S]{0,120}(reload versions|重新读取版本列表)/i.test(data.meta.description)
      && /(removed|REMOVED|删除|去掉|取消)/i.test(data.meta.description),
      `locale/${locale}.json: description must state the 0.2.10 check-latest and reload-versions controls are removed`)
    need(/(EMPTY|为空)/i.test(data.meta.description) && /data-dshmu-update-empty/.test(data.meta.description)
      && /(disabled|禁用)/i.test(data.meta.description),
      `locale/${locale}.json: description must state zero saved rows leaves the list empty and the Check disabled`)
    need(/(EVERY source must be added by hand|每一条来源都必须由用户手动添加)/i.test(data.meta.description)
      && /(existing local archive directory|本已存在的本机归档目录)/i.test(data.meta.description),
      `locale/${locale}.json: description must state that even an existing local archive directory must be added manually`)
    need(/(allowedRoots is ever auto-added|is never auto-added|都不会被自动写入|都不会被自动加入|never auto-added)/i.test(data.meta.description)
      && /(data-dshmu-browse-action|local-browse|本地浏览)/.test(data.meta.description)
      && /(Add (is|stays|remains) the only writer|Add stays the only writer|唯一的写入入口|only writer)/i.test(data.meta.description),
      `locale/${locale}.json: description must state allowedRoots are never auto-added, reach the list only through the 0.2.13 local-browse layer, and that Add stays the only writer`)
    need(/local-update\/versions\?dir=/i.test(data.meta.description) && /dir-required/i.test(data.meta.description),
      `locale/${locale}.json: description must name versions?dir= and the dir-required refusal`)
    need(/dir-not-allowed/i.test(data.meta.description) && /(before any stat|再 stat|allow-list|允许列表)/i.test(data.meta.description),
      `locale/${locale}.json: description must state the dir is allow-listed before any stat (dir-not-allowed)`)
    need(/local-update\/metadata/.test(data.meta.description) && /(NON-SCANNING|不扫描|只读不扫描)/i.test(data.meta.description)
      && /allowedRoots/.test(data.meta.description),
      `locale/${locale}.json: description must name the new NON-SCANNING metadata route with allowedRoots`)
    need(/no child process|无子进程/i.test(data.meta.description) && /(no new import|无新增模块导入)/i.test(data.meta.description),
      `locale/${locale}.json: description must state 0.2.11 adds no child process and no new module import`)
    need(/data-dshmu-source-value/.test(data.meta.description) && /(editing or deleting|编辑或删除)/i.test(data.meta.description),
      `locale/${locale}.json: description must state that editing or deleting a row drops that source rows only`)
    need(/(its own|per row|每行|行右端)[\s\S]{0,60}(Delete|删除)/i.test(data.meta.description),
      `locale/${locale}.json: description must give every saved row its own Delete (删除) control`)
    need(/dshmu\.update\.sources\.v1/.test(data.meta.description),
      `locale/${locale}.json: description must name the bounded localStorage key dshmu.update.sources.v1`)
    need(/(at most 20|最多 20)/.test(data.meta.description),
      `locale/${locale}.json: description must bound the stored address rows at 20`)
    need(/(credential|凭据)[\s\S]{0,120}(never|not|不|never lands|永不)[\s\S]{0,60}(persist|store|落盘|disk|stored)/i.test(data.meta.description),
      `locale/${locale}.json: description must state that credentials and query tokens are never persisted`)
    need(/(add, edit, delete|新增、编辑、删除)[\s\S]{0,90}(no .*request|zero network|零网络)/i.test(data.meta.description),
      `locale/${locale}.json: description must state that add, edit, delete and close perform no network request at all`)
    need(/(footer|页脚)[\s\S]{0,80}(Check|检查)/i.test(data.meta.description),
      `locale/${locale}.json: description must put the Check (检查) button on the main dialog footer`)
    need(/manual|手动/i.test(data.meta.description),
      `locale/${locale}.json: description must state that the check is manual, never automatic`)
    need(/(only|only validated|merging only|只有严格校验通过)[\s\S]{0,60}(validated|校验)/i.test(data.meta.description),
      `locale/${locale}.json: description must state that only validated results merge into the list`)
    need(/(de-duplicated|去重)/i.test(data.meta.description),
      `locale/${locale}.json: description must state merged rows are de-duplicated by the Host identity`)
    need(/200/.test(data.meta.description), `locale/${locale}.json: description must state the 200-row display cap`)
    need(/data-dshmu-origin/.test(data.meta.description) && /(origin note|来源说明|dir\|archive\|remote)/i.test(data.meta.description),
      `locale/${locale}.json: description must mark merged rows by their explicit origin attribute and note`)
    need(/(never calls|不调用)[\s\S]{0,60}remote-update\/status|remote-update\/status[\s\S]{0,80}(never calls|不调用)/i.test(data.meta.description),
      `locale/${locale}.json: description must state the client never calls remote-update/status`)
    need(/succeeded|成功/i.test(data.meta.description) && /failed|失败/i.test(data.meta.description) && /ignored|忽略/i.test(data.meta.description),
      `locale/${locale}.json: description must report the per-row and 成功／失败／忽略 summary`)
    need(/(separate|independent|独立)[\s\S]{0,80}(确认本地更新|Confirm local update)/i.test(data.meta.description),
      `locale/${locale}.json: description must describe the separate install-confirmation dialog`)
    need(/(rollback-guide|回滚指引)[\s\S]{0,80}(知道了|Got it)/i.test(data.meta.description) || /(知道了|Got it)[\s\S]{0,80}(rollback-guide|回滚指引)/i.test(data.meta.description),
      `locale/${locale}.json: description must describe the separate rollback-guide dialog (知道了)`)
    need(/(scroll position|滚动位置)/i.test(data.meta.description),
      `locale/${locale}.json: description must state the version list keeps its scroll position`)
    need(/inert/i.test(data.meta.description),
      `locale/${locale}.json: description must state the background is inert while a sub-dialog is open`)
    need(/(Escape|Esc)[\s\S]{0,80}(top|最上层)/i.test(data.meta.description) || /(top|最上层)[\s\S]{0,80}(Escape|Esc)/i.test(data.meta.description),
      `locale/${locale}.json: description must state Escape closes only the top sub-dialog`)
    need(/unchanged authenticated|既有 Host 路由|existing Host routes|既有路由/i.test(data.meta.description),
      `locale/${locale}.json: description must state the check reaches only the unchanged authenticated Host routes`)
    need(/remote-update\/preview/.test(data.meta.description),
      `locale/${locale}.json: description must name the remote preview Host route the check may use`)
    need(/remoteUpdateEnabled/.test(data.meta.description) && /(off by default|disabled by default|默认关闭|默认禁用)/i.test(data.meta.description),
      `locale/${locale}.json: description must state remote preview is off by default`)
    need(/https/i.test(data.meta.description) && /(explicit|显式|only after the user clicks|只有点击|确认后)/i.test(data.meta.description),
      `locale/${locale}.json: description must keep the remote case behind an explicit Check and confirmation`)
    need(/never|不|no /i.test(data.meta.description) && /confirm|确认/i.test(data.meta.description),
      `locale/${locale}.json: description must keep the nothing-installs-without-confirmation rule`)
    need(/never installs|installs nothing|does not install|not.*itself|本身不(会)?安装|自身不安装|绝不自动安装|不自动安装/i.test(data.meta.description),
      `locale/${locale}.json: description must state that opening a list or a dialog installs nothing by itself`)
    need(!/one address input|ONE address input|单个地址输入框是|同一个输入框决定/i.test(data.meta.description),
      `locale/${locale}.json: description must not still describe 0.2.9's single folded address input as the current surface`)
  }
}
for (const doc of ['docs/DETAIL.md', 'docs/UPGRADE.md', 'docs/LOCAL-UPDATE.md']) {
  if (need(existsSync(join(ROOT, doc)), `${doc} missing`)) {
    const bytes = statSync(join(ROOT, doc)).size
    need(bytes > 0 && bytes <= 1024 * 1024, `${doc} must be 1 B … 1 MiB`)
  }
}
const detailText = readFileSync(join(ROOT, 'docs/DETAIL.md'), 'utf8')
const upgradeText = readFileSync(join(ROOT, 'docs/UPGRADE.md'), 'utf8')
const localUpdateText = readFileSync(join(ROOT, 'docs/LOCAL-UPDATE.md'), 'utf8')
need(/same package/i.test(upgradeText), 'docs/UPGRADE.md must describe the same-package upgrade')
need(/never enable both|must not be installed beside|never enable/i.test(upgradeText), 'docs/UPGRADE.md must warn against enabling both versions')
need(/0\.2\.11/.test(detailText) && /0\.2\.11/.test(upgradeText), 'docs/DETAIL.md and UPGRADE.md must name 0.2.11')
need(/0\.2\.10/.test(detailText) && /0\.2\.10/.test(upgradeText), 'docs/DETAIL.md and UPGRADE.md must name the replaced 0.2.10')
need(/0\.2\.9/.test(detailText) && /0\.2\.9/.test(upgradeText), 'docs/DETAIL.md and UPGRADE.md must name the replaced 0.2.9')
need(/0\.2\.7/.test(upgradeText), 'docs/UPGRADE.md must name the retained 0.2.7 versions scan')
// 0.2.10 gates for UPGRADE.md: the release is client-only, and the new persistent
// state is BROWSER storage under one bounded key — never the package directory, the
// profile or the ledger — so a reinstall keeps it and an uninstall does not leak it.
need(/dshmu\.update\.sources\.v1/.test(upgradeText),
  'docs/UPGRADE.md must name the browser localStorage key the 0.2.10 source rows live in')
need(/(package directory|插件目录|profile|账本|ledger)[\s\S]{0,200}(not|never|不|不会)/i.test(upgradeText) || /(not|never|不|不会)[\s\S]{0,120}(package directory|插件目录)/i.test(upgradeText),
  'docs/UPGRADE.md must state the saved source rows never touch the package directory, profile or ledger')
need(/(host|Host)[\s\S]{0,160}(unchanged|不变|no new route|adds no route)/i.test(upgradeText),
  'docs/UPGRADE.md must state that 0.2.11 narrows the Host discovery surface (dir required, metadata added, latest retired)')
need(/not a client-only upgrade/i.test(upgradeText) || /不是纯客户端/i.test(upgradeText) || /no longer client-only/i.test(upgradeText),
  'docs/UPGRADE.md must state that 0.2.11 is NOT a client-only upgrade')
need(/dir-not-allowed[\s\S]{0,400}(before any stat|stat 之前|any `stat`)/i.test(upgradeText) || /before any stat/.test(upgradeText),
  'docs/UPGRADE.md must state the dir allow-list decision happens before any stat')
need(/date=YYYY-MM-DD/.test(detailText), 'docs/DETAIL.md must document the optional date=YYYY-MM-DD query')
need(/Monday|周一/.test(detailText), 'docs/DETAIL.md must state the Monday–Sunday week')
need(/previous|上一段|上一/i.test(detailText) && /next|下一段|下一/i.test(detailText), 'docs/DETAIL.md must describe previous/next history')
need(/footer|页脚|底部/i.test(detailText), 'docs/DETAIL.md must describe the chart-footer navigation row')
need(/only when|仅在|超过一页|more than one page/i.test(detailText), 'docs/DETAIL.md must state when chart pagination appears')
need(/Update \(local\)|更新（本地）/.test(detailText), 'docs/DETAIL.md must describe the retained Update (local) surface')
// 0.2.8 is the chart-grain release. DETAIL.md is the wire contract of record, so
// it must name: the optional query parameter and its three values, the
// period=total-only scope, the 400-before-ledger rule, the unchanged default and
// its top-level echo rule, the new timeline.unit values with the window each one
// belongs to (week on the total grain, month-segment on period=month), the four
// fixed month segments with their exact day ranges, the half-open bound rule, the
// no-overlap-at-end-day guarantee, the 7-day Monday-Sunday week, the
// 24-buckets-per-page rule at every grain, and the full-period table rule that
// stays independent of granularity and page.
need(/granularity=month\|week\|day/.test(detailText),
  'docs/DETAIL.md must document the new optional granularity=month|week|day query')
need(/period=total/.test(detailText),
  'docs/DETAIL.md must scope the granularity parameter to period=total')
need(/400[\s\S]{0,120}(before|读账本之前)[\s\S]{0,120}ledger|before the ledger is read/i.test(detailText),
  'docs/DETAIL.md must state an invalid granularity combination is answered before the ledger is read')
need(/omit(?:ting)?[\s\S]{0,60}granularity[\s\S]{0,120}(0\.2\.7|unchanged|default)/i.test(detailText),
  'docs/DETAIL.md must state that omitting granularity keeps the 0.2.7 default behaviour')
// Attribution guard: `month-segment` is the MONTH window's unit, and a total
// grain of `month` is a natural-month chart. Getting these the other way round
// is the one way this release's documentation could be materially wrong.
need(/month-segment[\s\S]{0,200}period=month|period=month[\s\S]{0,200}month-segment/.test(detailText),
  'docs/DETAIL.md must attribute the month-segment unit to the period=month window')
need(/granularity=month[\s\S]{0,200}unit:?'?month|natural month/i.test(detailText),
  'docs/DETAIL.md must state that a total granularity of month charts natural months (unit stays month)')
need(/granularity=week[\s\S]{0,160}unit:?'?week/i.test(detailText),
  'docs/DETAIL.md must pair the total week grain with timeline.unit week')
need(/echo/i.test(detailText) && /granularity/.test(detailText),
  'docs/DETAIL.md must document the top-level granularity echo and its absence when omitted')
need(/month-segment/.test(detailText) && /week/.test(detailText),
  'docs/DETAIL.md must document the new timeline.unit values month-segment and week')
need(/timeline\.unit/.test(detailText),
  'docs/DETAIL.md must name the timeline.unit field it is extending')
need(/1\s*[-–—~]?\s*7\s*[,，、]\s*8\s*[-–—~]?\s*14\s*[,，、]\s*15\s*[-–—~]?\s*21\s*[,，、]\s*22[\s\S]{0,40}(month[-\s]end|last day|月末|月底)/i.test(detailText),
  'docs/DETAIL.md must list the four month segments 1-7, 8-14, 15-21 and 22 to month-end')
need(/half[- ]open/.test(detailText), 'docs/DETAIL.md must state the half-open civil bucket bounds')
need(/(no|never)[\s\S]{0,80}overlap|不会重叠|不重叠|no day is counted twice|not counted in two/i.test(detailText),
  'docs/DETAIL.md must guarantee no chart overlap at the end day')
need(/7[ -]day|7 天|七天/i.test(detailText), 'docs/DETAIL.md must state the week bucket is 7 days')
need(/24[- ]bucket|pageSize.{0,4}24|每页 24|24 buckets per page/i.test(detailText),
  'docs/DETAIL.md must keep the 24-buckets-per-page rule at every grain')
need(/table[\s\S]{0,200}(full|whole|entire)[\s\S]{0,80}(period|window)|表格[\s\S]{0,80}(完整|全)/i.test(detailText),
  'docs/DETAIL.md must state the table aggregates the full period regardless of granularity/page')
need(/pageCount[\s\S]{0,80}ceil|ceil\(real/i.test(detailText),
  'docs/DETAIL.md must keep the pageCount = ceil(real buckets / 24) rule')
// The 0.2.6 discovery surface is preserved: the docs must still name the
// latest route, both of its answers, and the retained preview contract.
need(/GET \/api\/dsh-model-usage\/local-update\/latest/.test(detailText) && /(RETIRED|retired|410|退役)/.test(detailText),
  'docs/DETAIL.md must document that GET /api/dsh-model-usage/local-update/latest is RETIRED with 410 in 0.2.11')
need(/local-update\/metadata/.test(detailText) && /allowedRoots/.test(detailText) && /(non-scanning|NON-SCANNING|不扫描)/.test(detailText),
  'docs/DETAIL.md must document the new non-scanning local-update/metadata route and its allowedRoots')
need(/\?dir=/.test(detailText) && /dir-required/.test(detailText) && /dir-not-allowed/.test(detailText),
  'docs/DETAIL.md must document versions?dir= with dir-required and dir-not-allowed')
need(/data-dshmu-update-empty/.test(detailText) && /data-dshmu-check-enabled/.test(detailText),
  'docs/DETAIL.md must document the empty state and the disabled single Check with zero sources')
need(/data-dshmu-source-kind="dir\|archive\|remote/.test(detailText) || /`dir` \| `archive` \| `remote`/.test(detailText),
  'docs/DETAIL.md must document the three explicit source kinds dir | archive | remote')
need(/"update": *null/.test(detailText), 'docs/DETAIL.md must document the {update:null} answer')
need(/"path"/.test(detailText) && /"spec"/.test(detailText) && /"version"/.test(detailText),
  'docs/DETAIL.md must document the update {path,spec,name,version} fields')
need(/no-store/.test(detailText), 'docs/DETAIL.md must state the discovery routes are no-store')
need(/never installs|installs nothing|不安装|不装/i.test(detailText),
  'docs/DETAIL.md must state that a latest check never installs anything by itself')
need(/POST \/api\/dsh-model-usage\/local-update\/preview/.test(detailText),
  'docs/DETAIL.md must keep the retained authenticated preview POST contract')
// 0.2.7 introduced the versions scan and 0.2.8 preserves it: the docs must still
// name that read-only route, its exact four-key answer, the modal it feeds
// (folded path, labelled rows), the no-live-install rule for older archives
// (official rollback only) and the zero-network promise (GitHub stays an
// extension point).
need(/GET \/api\/dsh-model-usage\/local-update\/versions/.test(detailText),
  'docs/DETAIL.md must document the preserved GET /api/dsh-model-usage/local-update/versions scan')
need(/"source"/.test(detailText) && /"kind"/.test(detailText) && /"currentVersion"/.test(detailText) && /"versions"/.test(detailText) && /"truncated"/.test(detailText),
  'docs/DETAIL.md must document the versions answer keys {source,kind,currentVersion,versions,truncated}')
need(/string\|null|string \| null/.test(detailText),
  'docs/DETAIL.md must document that source.path is string|null')
need(/truncated: *true|"truncated": *true|truncated/.test(detailText),
  'docs/DETAIL.md must explain the truncated bound')
need(/newest-first|newest first|降序/i.test(detailText),
  'docs/DETAIL.md must state the versions ordering')
need(/405/.test(detailText) && /Allow: GET/.test(detailText),
  'docs/DETAIL.md must keep the versions method contract (405 + Allow: GET)')
need(/versions-failed/.test(detailText),
  'docs/DETAIL.md must document the 500 versions-failed code')
need(/modal|弹窗/i.test(detailText), 'docs/DETAIL.md must describe the update dialogs')
need(/(source-manager modal|来源管理弹窗)/i.test(detailText),
  'docs/DETAIL.md must describe 0.2.10 independent source-manager modal')
need(/(no longer folded|retired the folded|下线|不再折叠)/i.test(detailText),
  'docs/DETAIL.md must state that 0.2.9 single folded address input is retired')
need(/newest|最新/i.test(detailText) && /current|当前/i.test(detailText) && /(older|更早|较旧)/i.test(detailText),
  'docs/DETAIL.md must describe the newest/current/older row labels')
need(/live.?install|直接安装/i.test(detailText),
  'docs/DETAIL.md must state that older archives are never live-installed')
need(/remove|卸载/i.test(detailText) && /rollback|回滚/i.test(detailText),
  'docs/DETAIL.md must point older archives at the official remove-then-install rollback')
need(/network|网络/i.test(detailText) && /(zero|no|never|不|零)[^\n]{0,80}(network|网络)|(network|网络)[^\n]{0,40}(zero|none|no )/i.test(detailText),
  'docs/DETAIL.md must state the LOCAL versions/latest/preview scan makes no network requests')
// 0.2.9 remote surface, as the wire document of record.
need(/POST \/api\/dsh-model-usage\/remote-update\/preview/.test(detailText),
  'docs/DETAIL.md must document POST /api/dsh-model-usage/remote-update/preview')
need(/GET \/api\/dsh-model-usage\/remote-update\/status/.test(detailText),
  'docs/DETAIL.md must document GET /api/dsh-model-usage/remote-update/status')
need(/"spec"/.test(detailText) && /"source"/.test(detailText) && /"archive"/.test(detailText),
  'docs/DETAIL.md must document the remote preview answer keys {spec,name,version,source,archive}')
need(/remoteUpdateEnabled/.test(detailText) && /(off by default|disabled by default|默认关闭|默认禁用|false)/i.test(detailText),
  'docs/DETAIL.md must state remote preview is off by default')
need(/digest-mismatch|remote-disabled|address-blocked/.test(detailText),
  'docs/DETAIL.md must document the remote error codes')
need(/16 MiB|16MiB/.test(detailText) && /(redirect|重定向)/i.test(detailText),
  'docs/DETAIL.md must state the remote size and redirect bounds')
need(/github/i.test(detailText),
  'docs/DETAIL.md must record that a GitHub source kind is only an extension point, not implemented')
need(/localUpdateCheck/.test(detailText),
  'docs/DETAIL.md must document the shared localUpdateCheck kill switch for both discovery routes')
// 0.2.10 headline, as the wire document of record. DETAIL.md must state: the source
// manager is its own modal with one persistent row per saved address and a per-row
// delete; storage is the single bounded plugin-scoped localStorage key with its caps,
// re-validated on read, credentials never persisted; add/open/delete are network-free;
// Check sits on the MAIN dialog footer, is manual, serial and bounded (20 candidates,
// one in flight, late results dropped, no auto retry) and reuses the EXISTING routes and
// response fields; only Host-validated rows merge, de-duplicated by name/version/spec and
// capped at 200, with the per-row failure codes and the succeeded/failed/ignored summary;
// install and rollback each get their own sub-dialog (never inline, never a live install)
// while the main list stays mounted with its scroll position, the background is inert and
// Escape closes only the top layer; and the Host surface is unchanged — no new route, no
// relaxed gate, remote preview still off by default, nothing automatic.
need(/dshmu\.update\.sources\.v1/.test(detailText),
  'docs/DETAIL.md must name the bounded localStorage key dshmu.update.sources.v1')
need(/(at most|最多)\s*20[\s\S]{0,30}(rows|条)/i.test(detailText),
  'docs/DETAIL.md must bound the stored address rows at 20')
need(/4096/.test(detailText) && /2048/.test(detailText),
  'docs/DETAIL.md must keep the per-address 4096 (path) / 2048 (URL) length caps')
need(/(per row|每一行|每行|row's right end|Inside a row)[\s\S]{0,240}(delete|删除)/i.test(detailText),
  'docs/DETAIL.md must give every saved source row its own delete control')
need(/(credentials|凭据|user:pass)[\s\S]{0,160}(never|不|拒绝)[\s\S]{0,40}(persist|store|落盘|保存)/i.test(detailText),
  'docs/DETAIL.md must state credentials and query tokens are refused and never persisted')
need(/(add, edit, delete and close|新增、编辑、删除、关闭)[\s\S]{0,80}(no network request|zero network|零网络|no request)/i.test(detailText),
  'docs/DETAIL.md must state that add, edit, delete and close perform no network request')
need(/(manual|手动)[\s\S]{0,80}(check|检查)/i.test(detailText) && /(footer|页脚)/i.test(detailText),
  'docs/DETAIL.md must describe the manual Check button on the main dialog footer')
need(/(one|单一|1 笔)[\s\S]{0,60}(in flight|在途)/i.test(detailText) && /(late|迟到)[\s\S]{0,60}(drop|discard|丢弃)/i.test(detailText),
  'docs/DETAIL.md must bound the check to one request in flight with late results dropped')
need(/(existing|既有|unchanged)[\s\S]{0,120}(routes|路由)/i.test(detailText),
  'docs/DETAIL.md must state the check reaches only the unchanged authenticated Host routes')
need(/unchanged authenticated (Host )?routes?|既有路由|same unchanged/.test(detailText)
  && /`dir` → `versions\?dir=`/.test(detailText) && /remote-update\/preview/.test(detailText),
  'docs/DETAIL.md must name the unchanged route each explicit source kind maps to')
need(/(de-duplicat|去重)[\s\S]{0,80}(name\/version\/spec|name、version、spec)/i.test(detailText),
  'docs/DETAIL.md must state merged rows are de-duplicated by the Host name/version/spec')
need(/200[\s\S]{0,30}(rows|行)/i.test(detailText),
  'docs/DETAIL.md must state the 200-row merged-list cap')
need(/(succeeded|成功)[\s\S]{0,40}(failed|失败)[\s\S]{0,40}(ignored|忽略)/i.test(detailText),
  'docs/DETAIL.md must document the succeeded/failed/ignored run summary')
need(/(install|安装)[\s\S]{0,120}(separate|own|独立)[\s\S]{0,60}(dialog|弹窗)/i.test(detailText),
  'docs/DETAIL.md must describe the separate install-confirmation dialog')
need(/(rollback|回滚)[\s\S]{0,120}(separate|own|独立)[\s\S]{0,60}(dialog|弹窗)/i.test(detailText),
  'docs/DETAIL.md must describe the separate rollback-guide dialog')
need(/(scroll position|滚动位置)[\s\S]{0,120}(kept|preserve|保持|不动)/i.test(detailText) || /(kept|preserve|保持)[\s\S]{0,120}(scroll position|滚动位置)/i.test(detailText),
  'docs/DETAIL.md must state the version list keeps its scroll position under a sub-dialog')
need(/inert/.test(detailText) && /(Escape|Esc)/.test(detailText) && /(top|最上层)/.test(detailText),
  'docs/DETAIL.md must state the background is inert and Escape closes only the top sub-dialog')
need(/(host|Host)[\s\S]{0,80}(unchanged|不变|no new route|adds no route)/i.test(detailText),
  'docs/DETAIL.md must state that 0.2.11 keeps the statistics/preview/remote surface unchanged while narrowing discovery')
need(/no new module|not a client-only release|no new capability|adds no new unsafe capability/i.test(detailText),
  'docs/DETAIL.md must state that 0.2.11 adds no new capability (no new module, no child process, no new outbound call site)')
need(/(never|不|no)\s.{0,40}(automatic|auto)[\s\S]{0,60}(install|fetch|download|安装|下载)/i.test(detailText) || /(绝不|不会)\s*自动(安装|下载|发起)/.test(detailText),
  'docs/DETAIL.md must state nothing installs, downloads or fetches automatically')
// The 0.2.5 page layout is retained: the docs must still describe both halves.
need(/cent(?:er|re)|居中/i.test(detailText), 'docs/DETAIL.md must describe the retained centred page layout')
need(/scroll/i.test(detailText), 'docs/DETAIL.md must describe the retained vertical scrolling behaviour')
need(/main pane|main column|主区/i.test(detailText), 'docs/DETAIL.md must name the DSH main pane the page is centred in')
need(/dshmu-shell/.test(detailText) && /dshmu-page/.test(detailText),
  'docs/DETAIL.md must name the retained 0.2.5 shell and content column')
need(/retained|保留|preserved/i.test(detailText) && /0\.2\.7/.test(detailText),
  'docs/DETAIL.md must state that the 0.2.7/0.2.8 versions modal and local-update surface are retained')
// 0.2.8 does change the statistics surface, but only additively: the docs must
// say the pre-existing summary windows, paging and dated queries are otherwise
// unchanged/preserved, rather than claiming the whole host contract is frozen.
need(/unchanged|preserved|保持不变|保留/i.test(detailText) && /summary|statistics|统计/i.test(detailText) && /host|HTTP|接口/i.test(detailText),
  'docs/DETAIL.md must state which parts of the statistics host/HTTP surface stay unchanged')
need(/implemented|已实现/i.test(localUpdateText),
  'docs/LOCAL-UPDATE.md must keep its implemented status for 0.2.10')
need(/0\.2\.11/.test(localUpdateText), 'docs/LOCAL-UPDATE.md must name the running 0.2.11 version')
need(/0\.2\.9/.test(localUpdateText), 'docs/LOCAL-UPDATE.md must name the replaced 0.2.9')
need(/(source-manager modal|来源管理弹窗)/i.test(localUpdateText),
  'docs/LOCAL-UPDATE.md must document the 0.2.10 source-manager modal')
need(/dshmu\.update\.sources\.v1/.test(localUpdateText),
  'docs/LOCAL-UPDATE.md must name the bounded localStorage key the source rows live in')
need(/(never persisted|不落盘|不会被保存|never stored)/i.test(localUpdateText),
  'docs/LOCAL-UPDATE.md must state credentials and query tokens are never persisted')
need(/(sub-dialog|子弹窗)/i.test(localUpdateText),
  'docs/LOCAL-UPDATE.md must document the separate install/rollback sub-dialogs')
need(/scroll (position|preserve)|滚动位置/i.test(localUpdateText),
  'docs/LOCAL-UPDATE.md must state the version list keeps its scroll position under a sub-dialog')
need(/(host|Host)[\s\S]{0,120}(unchanged|不变)/i.test(localUpdateText),
  'docs/LOCAL-UPDATE.md must state the 0.2.11 Host change is limited to the explicit discovery routes and keeps the trust gates')
need(/dir-required/.test(localUpdateText) && /dir-not-allowed/.test(localUpdateText) && /local-update\/metadata/.test(localUpdateText),
  'docs/LOCAL-UPDATE.md must document dir-required, dir-not-allowed and the metadata route')
need(/data-dshmu-browse-action[\s\S]{0,400}(never auto-added|not auto|only fills|Add remains the only writer)|never auto-added[\s\S]{0,400}data-dshmu-browse-action|本地浏览[\s\S]{0,200}不会被自动加入|allowedRoots[\s\S]{0,300}never auto-added/i.test(localUpdateText),
  'docs/LOCAL-UPDATE.md must state that since 0.2.13 allowedRoots are reachable only through the local-browse layer, are never auto-added, and that Add stays the only writer')
need(/GET \/api\/dsh-model-usage\/local-update\/latest/.test(localUpdateText),
  'docs/LOCAL-UPDATE.md must document the preserved latest route')
need(/GET \/api\/dsh-model-usage\/local-update\/versions/.test(localUpdateText),
  'docs/LOCAL-UPDATE.md must document the preserved versions scan')
need(/localUpdateArtifactRoot|DSH_MODEL_USAGE_ARTIFACT_ROOT/.test(localUpdateText),
  'docs/LOCAL-UPDATE.md must document how the host picks the artifact root (never from the request)')
need(/No atomic-rollback promise|no atomic-rollback/i.test(localUpdateText),
  'docs/LOCAL-UPDATE.md must keep the no-atomic-rollback limit')
need(/No immediate-HMR promise|no immediate-HMR/i.test(localUpdateText),
  'docs/LOCAL-UPDATE.md must keep the no-immediate-HMR limit')

for (const name of ['README.md', 'README.zh.md']) {
  const text = readFileSync(join(ROOT, name), 'utf8')
  need(text.trim().length > 0, `${name} is empty`)
  need(/0\.2\.11/.test(text), `${name} should name 0.2.11`)
  need(/0\.2\.9/.test(text), `${name} should name the replaced 0.2.9`)
  need(/0\.2\.7/.test(text), `${name} should name the retained 0.2.7 versions modal`)
  need(/0\.2\.6/.test(text), `${name} should name the retained 0.2.6 latest check`)
  need(/0\.2\.5/.test(text), `${name} should name the retained 0.2.5 layout`)
  need(/0\.2\.4/.test(text), `${name} should name the retained 0.2.4 chart-footer row`)
  need(/same package|同一个包|同包/i.test(text), `${name} should call this a same-package upgrade`)
  need(/never enable|绝不要同时启用|must not/i.test(text), `${name} should forbid enabling both versions`)
  need(/Update \(local\)|更新（本地）/.test(text), `${name} should document the retained local update entry`)
  need(/local-update\/latest/.test(text), `${name} should document the retained GET local-update/latest check`)
  need(/local-update\/versions/.test(text), `${name} should document the preserved GET local-update/versions scan`)
  need(/modal|弹窗/i.test(text), `${name} should document the update dialogs`)
  need(/(source-manager modal|来源管理弹窗)/i.test(text),
    `${name} should document the 0.2.10 independent source-manager modal`)
  need(/newest|最新/i.test(text) && /(older|更早|较旧)/i.test(text), `${name} should document the newest/current/older labels`)
  need(/live.?install|直接安装/i.test(text), `${name} should state that older archives are never live-installed`)
  need(/rollback|回滚/i.test(text), `${name} should point older archives at the official rollback path`)
  need(/network|网络/i.test(text), `${name} should state the LOCAL scans make no network requests`)
  // 0.2.9: both READMEs must describe the single input and the opt-in remote check.
  need(/remote-update\/preview|remoteUpdateEnabled/i.test(text), `${name} should name the remote update surface`)
  need(/one address input|single address input|单个地址输入|一个地址输入|同一输入框/i.test(text),
    `${name} should describe the retired folded area and the explicit source rows`)
  need(/默认关闭|off by default|disabled by default/i.test(text), `${name} should state remote preview is off by default`)
  need(/检查最新本地版本|check latest|check-latest/i.test(text) && /(retired|removed|退役|删除|取消|410)/i.test(text),
    `${name} should document that the check-latest channel is retired in 0.2.11`)
  need(/(no default path|没有默认路径|不.*默认|default path|默认路径)/i.test(text) && /(empty|为空|disabled|禁用)/i.test(text),
    `${name} should document that the dialog opens empty with no default path and a disabled Check`)
  need(/preview|预览/i.test(text), `${name} should keep documenting the retained preview`)
  need(/never installs|installs nothing|不安装|从不安装/i.test(text),
    `${name} should state that the latest check installs nothing by itself`)
  need(/cent(?:er|re)|居中/i.test(text), `${name} should document the retained centred page layout`)
  need(/scroll|滚动/i.test(text), `${name} should document the retained vertical scrolling behaviour`)
  need(/retained|保留/i.test(text),
    `${name} should state that 0.2.9 keeps the 0.2.5 layout, the 0.2.8 grain contract and the statistics surface`)
  need(/date|日期/i.test(text) && /previous|上一段|上一/i.test(text) && /next|下一段|下一/i.test(text),
    `${name} should document day/week previous/next and the date field`)
  need(/Monday|周一/.test(text), `${name} should state the Monday–Sunday week`)
  need(/footer|页脚|底部/i.test(text), `${name} should place the controls in the chart footer row`)
  need(/pagination|分页/i.test(text), `${name} should state the chart pagination rule`)
  // Retained 0.2.8 headline: the optional total granularity switch. Both READMEs must
  // state the three grains, the four month segments, the new timeline units, the
  // no-overlap guarantee, the 24-per-page rule and the untouched full-period table.
  need(/granularity|粒度/i.test(text), `${name} should document the new total granularity switch`)
  need(/month\|week\|day|月\/周\/日/.test(text), `${name} should list the granularity values month|week|day`)
  need(/total|总计/i.test(text), `${name} should scope granularity to the total window`)
  need(/1\s*[-–—~]?\s*7\s*[,，、]\s*8\s*[-–—~]?\s*14\s*[,，、]\s*15\s*[-–—~]?\s*21\s*[,，、]\s*22[\s\S]{0,30}(month[-\s]end|last day|月末|月底)/i.test(text),
    `${name} should list the four month segments 1-7, 8-14, 15-21 and 22 to month-end`)
  need(/month-segment/.test(text), `${name} should name the new month-segment timeline unit`)
  need(/(no|never)[\s\S]{0,80}overlap|不重叠|不会重叠|不会把同一天/i.test(text),
    `${name} should state the chart has no overlap at the end day`)
  need(/24[\s\S]{0,30}(bucket|page|桶|页)/i.test(text), `${name} should keep the 24-buckets-per-page rule`)
  need(/(full|whole|entire|完整)[\s\S]{0,30}(period|window|周期)/i.test(text),
    `${name} should state the table keeps the full period regardless of granularity`)
  need(/omit(?:ting)?[\s\S]{0,60}granularity|不传 granularity|默认/i.test(text),
    `${name} should state that omitting granularity keeps the 0.2.7 default`)
  need(/not installed|没有安装|scaffold|脚手架|trial|试装/i.test(text), `${name} should mark this stage as not installed`)
  // --- release-page gates: the first screen must answer what / which file / how to verify+install ---
  const firstLine = text.split('\n', 1)[0]
  need(firstLine.includes(EXPECTED_VERSION),
    `${name}: the title must carry the version being released (${EXPECTED_VERSION}), so the page and the tag agree`)
  need(name === 'README.md' ? /\[中文\]\(README\.zh\.md\)/.test(text) : /\[English\]\(README\.md\)/.test(text),
    `${name} must link the sibling language README from the first screen`)
  need(name === 'README.md'
    ? /Only the `\.tgz` attached to a Release is an installable package/.test(text)
    : /只有 Release 附带的 `\.tgz` 是 DSH 可安装包/.test(text),
    `${name} must carry the fixed sentence separating a Release .tgz from GitHub's auto-generated Source code archive`)
  need(/sha256sum -c SHA256SUMS\.txt/.test(text),
    `${name} must give the copy-paste checksum command with its expected output`)
  need(/Add plugin|dsh plugin --profile/.test(text),
    `${name} must name an official install entry (GUI Plugins > Add plugin, or dsh plugin --profile <name> add)`)
  need(new RegExp(`local-dsh-model-usage-${EXPECTED_VERSION.replace(/\./g, '\\.')}\\.tgz`).test(text),
    `${name} must name the exact Release asset file name for this version`)
  // Download-status honesty: the page either says no prebuilt package is published yet,
  // or points at a real Release-download URL — never both, never neither. A locally packed
  // ./artifacts/v<version>/ rehearsal must not flip this line: it is not a published asset.
  const saysUnavailable = /no prebuilt package yet|暂无预编译包/i.test(text)
  const escaped = EXPECTED_VERSION.replace(/\./g, '\\.')
  const advertisesDownload = new RegExp('releases/download/[^\\s"\\\')]*local-dsh-model-usage-' + escaped + '\\.tgz').test(text)
  need(saysUnavailable !== advertisesDownload,
    `${name}: the download status is contradictory or missing — say either "no prebuilt package yet" or link a releases/download/... asset, not both and not neither (never advertise a download that 404s)`)
}

const iconBytes = need(existsSync(join(ROOT, 'icon.svg')), 'icon.svg missing') ? readFileSync(join(ROOT, 'icon.svg')) : null
if (iconBytes) {
  need(iconBytes.length <= 256 * 1024, 'icon.svg must stay under 256 KiB')
  need(iconBytes.toString('utf8').includes('<svg'), 'icon.svg must contain an <svg> root')
  need(!/<script/i.test(iconBytes.toString('utf8')), 'icon.svg must not contain script')
}

verifyIsolation()
verifyPublicTree()

// Contract gate: a release must not ship unresolved history-contract docs.
const todoDocs = CONTRACT_DOCS.filter(name => existsSync(join(ROOT, name)) && CONTRACT_TODO.test(readFileSync(join(ROOT, name), 'utf8')))
if (BASE_ONLY) {
  if (todoDocs.length === 0) {
    console.log('[base] contract TODO marker already resolved (docs ready for final contract review)')
  } else {
    console.log(`[base] contract TODO present (expected before the final contract review): ${todoDocs.join(', ')}`)
  }
} else if (todoDocs.length > 0 && !ALLOW_CONTRACT_TODO) {
  fail(`${EXPECTED_VERSION} update-contract TODO still present in: ${todoDocs.length ? todoDocs.join(', ') : ''} — resolve the contract in the shipped docs, or use --allow-contract-todo for an interim build (never a pack)`)
} else if (PACK && ALLOW_CONTRACT_TODO && todoDocs.length > 0) {
  // The comment above always said "never a pack"; it was only prose. An unresolved contract is an
  // unresolved claim about what this release does, and a packed tarball is what gets installed and
  // quoted in a Release — so the flag may relax the interim build, never the artifact.
  fail(`--pack refuses while a TODO(<version>-contract) marker survives in: ${todoDocs.join(', ')} — --allow-contract-todo is for interim builds only; resolve the host/client contract, then pack`)
}

if (BASE_ONLY) {
  if (failures.length > 0) {
    for (const message of failures) console.error(`[base] FAIL: ${message}`)
    process.exit(1)
  }
  console.log('[base] OK — metadata, patch row, locale, docs, icon and repo-local isolation verified inside this repository alone.')
  console.log('[base] NOT verified: sources, dist, browser bundle, integration behaviour, package discovery, real local-update install, and — always — the release history, which only `npm run check:history --fixtures <dir>` speaks to.' +
    ' Nothing outside this repository was read.')
  process.exit(0)
}

// ---------------------------------------------------------------------------
// 2. Host source (plain ESM, exports name/inject/apply; dependency-free)
// ---------------------------------------------------------------------------
if (need(existsSync(SRC_HOST), `src/host/index.js missing (waiting for the final ${EXPECTED_VERSION} host source)`)) {
  const hostText = readFileSync(SRC_HOST, 'utf8')
  need(/export\s+const\s+name\s*=/.test(hostText), 'src/host/index.js: must `export const name` (cordis function-plugin name)')
  need(/export\s+const\s+inject\s*=/.test(hostText), 'src/host/index.js: must `export const inject` (webServer + connection)')
  need(/export\s+(async\s+)?function\s+apply|export\s+const\s+apply\s*=/.test(hostText), 'src/host/index.js: must export an `apply` function plugin')
  const bareImports = [...hostText.matchAll(/^\s*import\s+(?:type\s+)?[^'"]*['"]([^'"]+)['"]/gm)].map(m => m[1])
  const foreignImports = bareImports.filter(spec => !spec.startsWith('node:'))
  need(foreignImports.length === 0,
    `src/host/index.js: dependency-free rule — only node: builtins may be imported; found: ${foreignImports.join(', ')}`)
  if (/['"]\/home\//.test(hostText)) fail('src/host/index.js: hard-coded /home/ path — use process.env.DSH_HOME || os.homedir()')
  if (/(id_rsa|\.ssh\/|known_hosts|authorized_keys)/.test(hostText)) fail('src/host/index.js: ssh/private-file reference found')
  if (/(apiKey|api_key|secret\s*[:=]|password\s*[:=])/i.test(hostText)) fail('src/host/index.js: credential-like assignment found')
  if (/session\.id|sessionId/.test(hostText.replace(/\/\/[^\n]*|\/\*[\s\S]*?\*\//g, ''))) {
    fail('src/host/index.js: session identifiers must not be persisted (privacy scope)')
  }
  // 0.2.11 changes the host discovery surface, so gate the exact new shape instead
  // of equality: route vocabulary, dir codes, 410 retirement, no new module or network.
  verifyHostSurface()
}

// ---------------------------------------------------------------------------
// 3. Client source (src/client/index.ts: CJS factory body + erasable TS types)
//    → Node built-in stripTypeScriptTypes (no external toolchain) → wrapped
//    ModuleLoader bundle.
// ---------------------------------------------------------------------------
let clientBundle = null
if (HOST_ONLY) {
  console.log('[build] --host-only: skipping the client bundle (interim host verification mode)')
} else if (need(existsSync(SRC_CLIENT), `src/client/index.ts missing (waiting for the final ${EXPECTED_VERSION} client source)`)) {
  const { stripTypeScriptTypes } = await import('node:module')
  const clientText = readFileSync(SRC_CLIENT, 'utf8').replace(/\r\n/g, '\n')
  // Doc comments may mention the loader; only real code lines may not call it.
  const codeLines = clientText.split('\n').filter((line) => {
    const trimmed = line.trim()
    return !(trimmed.startsWith('//') || trimmed.startsWith('*') || trimmed.startsWith('/*'))
  })
  need(!codeLines.some(line => line.includes('__ModuleLoader__')), 'src/client/index.ts must NOT call window.__ModuleLoader__ itself — scripts/build.mjs wraps it')
  need(!/^\s*export\s/m.test(clientText), 'src/client/index.ts must be a CJS factory body (no export statements — exports.assign only)')
  need(/exports\.apply\s*=|exports\[.apply.\]\s*=/.test(clientText), 'src/client/index.ts must assign exports.apply')
  // Only erasable TS is allowed: after stripping, no import/export may survive.
  let stripped = ''
  try {
    stripped = stripTypeScriptTypes(clientText, { mode: 'strip' })
  } catch (error) {
    fail(`src/client/index.ts: not erasable-type syntax (strip mode failed): ${error?.message ?? error}`)
  }
  if (stripped !== '') {
    need(!/^\s*import\s(?!type\s)/m.test(stripped),
      'src/client/index.ts: runtime `import` statements are not allowed — use require(\'react\') and import type for types only')
    need(!/^\s*export\s/m.test(stripped), 'src/client/index.ts: export statements survive stripping — use exports.* assignments')
    const requires = [...stripped.matchAll(/require\(\s*['"]([^'"]+)['"]\s*\)/g)].map(m => m[1])
    const foreign = [...new Set(requires.filter(spec => spec !== 'react'))]
    need(foreign.length === 0,
      `src/client/index.ts: only require('react') is allowed (baseline module table); found: ${foreign.join(', ') || '(none)'}`)
  }

  // 0.2.10 network-surface gate: the client may only reference routes the host serves,
  // it must not grow a new one, and it must not call or poll remote-update/status.
  const routeLiteral = /['"`](\/api\/dsh-model-usage[A-Za-z0-9/_-]*)['"`]/g
  const clientRoutes = [...new Set([...clientText.matchAll(routeLiteral)].map(m => m[1]))].sort()
  const hostRoutes = new Set([...readFileSync(SRC_HOST, 'utf8').matchAll(routeLiteral)].map(m => m[1]))
  const unknownRoutes = clientRoutes.filter(route => !hostRoutes.has(route))
  need(unknownRoutes.length === 0,
    `src/client/index.ts: references routes the host does not serve (new network surface): ${unknownRoutes.join(', ')}`)
  // 0.2.11 froze FIVE client routes; 0.2.13 adds the two GitHub Releases ones and nothing else, so
  // the client now speaks exactly seven of the host's nine. The two it must NEVER reference stay
  // asserted by name: `local-update/latest` is retired (a client that still calls it would revive a
  // dead scan) and `remote-update/status` must never be called or polled from the page.
  const EXPECTED_CLIENT_ROUTES = [
    '/api/dsh-model-usage/local-update/metadata',
    '/api/dsh-model-usage/local-update/preview',
    '/api/dsh-model-usage/local-update/versions',
    '/api/dsh-model-usage/remote-update/preview',
    '/api/dsh-model-usage/remote-update/release-preview',
    '/api/dsh-model-usage/remote-update/releases',
    '/api/dsh-model-usage/summary',
  ]
  need([...clientRoutes].sort().join(',') === [...EXPECTED_CLIENT_ROUTES].sort().join(','),
    `src/client/index.ts: 0.2.13 must reference exactly these seven client routes (metadata instead of the retired latest; remote-update/status is never called or polled); found: ${clientRoutes.join(', ')}`)
  for (const forbiddenRoute of ['/api/dsh-model-usage/local-update/latest', '/api/dsh-model-usage/remote-update/status']) {
    need(!clientRoutes.includes(forbiddenRoute),
      `src/client/index.ts must not reference ${forbiddenRoute} (retired scan / status is host-only and never polled)`)
  }
  const clientCode = codeLines.join('\n')

  // 0.2.11 network-vocabulary gate: the retired channel must be GONE from the client
  // source, not merely unused, so no code path can fall back to an implicit scan.
  for (const gone of ['local-update/latest', 'remote-update/status', 'LATEST_ENDPOINT']) {
    need(!clientCode.includes(gone),
      `src/client/index.ts: 0.2.11 must remove the retired discovery channel '${gone}' from the client source entirely`)
  }
  need(/dir=|['"]dir['"]/.test(clientCode),
    'src/client/index.ts: 0.2.11 may only reach the versions route with the explicit `dir` parameter the user added')

  // 0.2.11 shape gate: ONE footer Check beside the source button, explicit rows only.
  need(/SOURCE_STORAGE_KEY\s*=\s*'dshmu\.update\.sources\.v1'/.test(clientText),
    'src/client/index.ts: must keep the bounded plugin-scoped key dshmu.update.sources.v1 (no v2, no auto-seeded row)')
  need(/data-dshmu-update-footer/.test(clientCode) && /['"]check['"]/.test(clientCode)
    && /['"]sources['"]/.test(clientCode),
    'src/client/index.ts: the main footer must carry exactly the sources action and the single manual check action')
  need(/data-dshmu-source-action/.test(clientCode),
    'src/client/index.ts: every saved source row must carry its own action control (add/delete/edit/done/suggest-add)')
  for (const kind of ["'dir'", "'archive'", "'remote'"]) {
    need(clientCode.includes(kind),
      `src/client/index.ts: the 0.2.11 explicit source kind ${kind} must exist (dir | archive | remote)`)
  }
  // Removed 0.2.10 controls must be gone from the CODE, not just hidden.
  for (const goneMarker of ['data-dshmu-latest-action', 'data-dshmu-versions-action',
    'dshmu-update-latest-block', 'dshmu-update-latest', 'dshmu-update-versions-reload']) {
    need(!clientCode.includes(goneMarker),
      `src/client/index.ts: the removed 0.2.10 control marker '${goneMarker}' must not survive in the code`)
  }
  need(!/['"]reload['"]/.test(clientCode),
    "src/client/index.ts: the 重新读取版本列表 (reload) action must be removed with its control")
  need(!/['"]listing['"]/.test(clientCode),
    "src/client/index.ts: 0.2.10's implicit 'listing' origin is gone — merged rows are dir | archive | remote only")
  need(/data-dshmu-update-empty/.test(clientCode),
    'src/client/index.ts: zero explicit sources must render the empty state, never an implicit default list')
  // The explanatory block is not merely hidden: the dialog declares it false and drops
  // its aria-describedby, and the merged-row vocabulary is replaced by a row count.
  need(/data-dshmu-dialog-explanatory['"]?\s*:\s*'false'/.test(clientCode),
    "src/client/index.ts: the main dialog must declare data-dshmu-dialog-explanatory='false'")
  need(!/['"]listing\|merged['"]|install-channel['"]?\s*[:=]\s*['"]merged['"]/.test(clientCode),
    "src/client/index.ts: 0.2.10's 'merged' install channel must be gone (it is preview | checked now)")
  need(/'data-dshmu-install-channel': 'preview'/.test(clientCode) && /'data-dshmu-install-channel': 'checked'/.test(clientCode),
    'src/client/index.ts: install channel must distinguish preview (dir row) from checked (archive/remote row)')
  need(/update\.rowsCount/.test(clientCode) && !/update\.runMerged/.test(clientCode),
    'src/client/index.ts: the merged-row announcement is update.rowsCount, not the retired update.runMerged')
  // 0.2.9's folded area stays retired (history comments may still name <details>).
  const foldedArea = /createElement\(\s*['"]details['"]|<details[\s>]|update\.advancedSummary|dshmu-update-advanced/.test(clientCode)
  need(!foldedArea,
    'src/client/index.ts: the 0.2.9 folded source area (<details> / update.advancedSummary / .dshmu-update-advanced) must stay retired')

  clientBundle = `/* @local/dsh-model-usage ${EXPECTED_VERSION} client bundle — GENERATED by scripts/build.mjs from src/client/index.ts (types stripped). Do not edit. */
/* CLIENT_BUILD __PLACEHOLDER__ */
window.__ModuleLoader__.load({
  id: ${JSON.stringify(pkg.name)},
  factory: function (require) {
    var module = { exports: {} };
    var exports = module.exports;
    Object.defineProperty(exports, Symbol.toStringTag, { value: 'Module' });
/* __CLIENT_SOURCE_BEGIN__ */
${stripped}
/* __CLIENT_SOURCE_END__ */
    return module.exports;
  },
});
`

  // Sandbox smoke: the wrapper registers exactly one factory; materialization returns {inject?, apply}.
  const registrations = []
  const styleNodes = []
  const makeElement = () => {
    const node = { textContent: '', attrs: {}, isConnected: true }
    node.setAttribute = (name, value) => { node.attrs[name] = String(value) }
    node.getAttribute = (name) => node.attrs[name]
    return node
  }
  const documentShim = {
    head: { appendChild(node) { styleNodes.push(node) } },
    createElement(tag) { return tag.toLowerCase() === 'style' ? makeElement() : {} },
    querySelector() { return null },
    querySelectorAll() { return [] },
    addEventListener() {},
  }
  const reactStub = new Proxy({}, {
    get(_target, prop) {
      if (prop === Symbol.toStringTag) return 'Module'
      if (prop === 'Fragment') return 'Fragment'
      return (...args) => ({ type: prop, props: args[1], children: args.slice(2) })
    },
  })
  const sandbox = {
    window: { __ModuleLoader__: { load: registration => registrations.push(registration) }, addEventListener() {} },
    document: documentShim,
    navigator: { language: 'zh-CN' },
    localStorage: { getItem: () => null, setItem() {}, removeItem() {} },
    fetch: () => { throw new Error('fetch must not run at materialization') },
    location: { pathname: '/' },
    console,
  }
  try {
    const context = vm.createContext(sandbox)
    vm.runInContext(clientBundle, context, { filename: 'dist/client.js' })
    need(registrations.length === 1, `client wrapper must register exactly one factory, got ${registrations.length}`)
    if (registrations.length === 1) {
      need(registrations[0]?.id === pkg.name, `client wrapper id must be ${pkg.name}`)
      need(typeof registrations[0]?.factory === 'function', 'client wrapper factory must be a function')
      const materialized = registrations[0].factory(spec => {
        need(spec === 'react', `factory materialization requested "${spec}" — only react is allowed`)
        return reactStub
      })
      const shape = materialized && typeof materialized === 'object' ? materialized : null
      need(shape !== null, 'client factory must return its module exports object')
      if (shape !== null) {
        need(typeof shape.apply === 'function', 'client exports.apply must be a function')
        need(shape.inject === undefined || (Array.isArray(shape.inject) && shape.inject.includes('slots')),
          'client exports.inject, when present, must be an array including "slots"')
      }
    }
  } catch (error) {
    fail(`client bundle smoke failed: ${error?.stack ?? error}`)
  }

  if (failures.length === 0 && clientBundle !== null) {
    const buildId = createHash('sha256').update(clientBundle).digest('hex').slice(0, 12)
    clientBundle = clientBundle.replace('__PLACEHOLDER__', `client sha256:${buildId}`)
  }
}

// ---------------------------------------------------------------------------
// 4. Emit dist/
// ---------------------------------------------------------------------------
if (failures.length > 0) {
  for (const message of failures) console.error(`[build] FAIL: ${message}`)
  process.exit(1)
}
rmSync(DIST, { recursive: true, force: true })
mkdirSync(DIST, { recursive: true })
writeFileSync(DIST_HOST, `/* @local/dsh-model-usage ${EXPECTED_VERSION} host plugin — copied from src/host/index.js by scripts/build.mjs. */\n${readFileSync(SRC_HOST, 'utf8').replace(/\r\n/g, '\n')}`)
if (!HOST_ONLY) writeFileSync(DIST_CLIENT, clientBundle)

// Host contract check on the emitted file (name/inject/apply + declared services).
const hostModule = await import(`${pathToFileURL(DIST_HOST).href}?instance=${Date.now()}`)
need(typeof hostModule.name === 'string' && hostModule.name.length > 0, 'dist/index.js: `name` export must be a nonempty string')
need(Array.isArray(hostModule.inject) && hostModule.inject.join(',') === HOST_FENCE.hostInject.join(','),
  `dist/index.js: \`inject\` must be exactly [${HOST_FENCE.hostInject.map(s => `"${s}"`).join(', ')}] — ${EXPECTED_VERSION} touches no auth surface, so it must not request the \`connection\` service (got ${JSON.stringify(hostModule.inject)})`)
need(typeof hostModule.apply === 'function', 'dist/index.js: `apply` must be a function')

console.log(`[build] OK — dist/: ${readdirSync(DIST).sort().join(', ')}`)
console.log(`[build] client build id: ${(clientBundle?.match(/client sha256:([0-9a-f]+)/) ?? [])[1] ?? 'n/a'}`)

// ---------------------------------------------------------------------------
// 5. --pack: npm pack → artifacts/v<version>/ + SHA256SUMS.txt (POST-pack listing check)
// ---------------------------------------------------------------------------
if (PACK) {
  if (HOST_ONLY) {
    console.error('[pack] --pack requires the full build (client bundle); rerun without --host-only')
    process.exit(1)
  }
  if (failures.length > 0) {
    for (const message of failures) console.error(`[pack] FAIL: ${message}`)
    process.exit(1)
  }
  mkdirSync(ARTIFACTS, { recursive: true })
  mkdirSync(NPM_CACHE, { recursive: true })
  mkdirSync(TMP, { recursive: true })
  // Scoped cleanup: only THIS version's own tarball inside ./artifacts/v<version>/.
  // An earlier release's archive (0.1.0, 0.2.0 … 0.2.10 and, from this release on, 0.2.11)
  // is never read, never listed and never removed: it lives outside this directory and this
  // script deletes no directory it did not just create. `--immutable` goes one step further
  // and refuses even to replace this version's own prior artifact — that is the mode a
  // tagged release build must run in, because an artifact a user already checksummed is
  // never silently reissued.
  if (IMMUTABLE) {
    const clash = [join(ARTIFACTS, TARBALL_NAME), join(ARTIFACTS, 'SHA256SUMS.txt')].filter(existsSync)
    if (clash.length > 0) {
      console.error(`[pack] FAIL: --immutable refuses to overwrite an existing artifact: ${clash.join(', ')}`)
      console.error('[pack] A published version is never rebuilt in place — cut a new version and a new tag instead.')
      process.exit(1)
    }
  }
  rmSync(join(ARTIFACTS, TARBALL_NAME), { force: true })
  const packed = spawnSync('npm', ['pack', '--cache', NPM_CACHE, '--pack-destination', ARTIFACTS], {
    cwd: ROOT,
    encoding: 'utf8',
    env: { ...process.env, TMPDIR: TMP, TMP: TMP, TEMP: TMP },
  })
  if (packed.status !== 0) {
    console.error(`[pack] npm pack failed:\n${packed.stdout}\n${packed.stderr}`)
    process.exit(1)
  }
  const tarballPath = join(ARTIFACTS, TARBALL_NAME)
  if (!need(existsSync(tarballPath), `npm pack did not produce ${TARBALL_NAME}`)) {
    for (const message of failures) console.error(`[pack] FAIL: ${message}`)
    process.exit(1)
  }

  // Verify the archive listing before publishing its checksum.
  const listing = spawnSync('tar', ['-tzf', tarballPath], { encoding: 'utf8' })
  if (listing.status !== 0) {
    fail(`tar could not list ${TARBALL_NAME}: ${listing.stderr}`)
  } else {
    const names = listing.stdout.split('\n').filter(line => line.trim() !== '')
    const unexpected = names.filter(name => !SHIPPED_FILES.has(name))
    const missing = [...SHIPPED_FILES].filter(name => !names.includes(name))
    need(unexpected.length === 0, `packed archive has unexpected entries: ${unexpected.join(', ')}`)
    need(missing.length === 0, `packed archive is missing entries: ${missing.join(', ')}`)
  }

  const digest = createHash('sha256').update(readFileSync(tarballPath)).digest('hex')
  writeFileSync(join(ARTIFACTS, 'SHA256SUMS.txt'), `${digest}  ${TARBALL_NAME}\n`)
  // Release-history integrity is NOT re-checked here: run scripts/history-check.mjs.
  if (failures.length > 0) {
    for (const message of failures) console.error(`[pack] FAIL: ${message}`)
    process.exit(1)
  }
  console.log(`[pack] ${tarballPath}`)
  console.log(`[pack] size: ${statSync(tarballPath).size} bytes`)
  console.log(`[pack] sha256: ${digest}`)
}
