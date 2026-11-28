/**
 * b4 — packaged artifact: tarball contents (files whitelist, no source/test
 * leakage, no private data), size sanity, checksum consistency, and proof that
 * the 0.1.0 … 0.2.10 release artifacts and source trees were not touched.
 *
 * These are POST-PACK assertions: they need ./artifacts/v<version>/ to exist, so they SKIP
 * on a fresh clone. Run `npm run pack:local` and then `npm test` again to actually execute
 * them; until then the pack whitelist is unverified, not passed.
 *
 * Releases 0.2.4/0.2.5 proved host equality by bytes; that gate went away when
 * 0.2.6 added a host route on purpose, and 0.2.7/0.2.8/0.2.9 each changed the host
 * further (versions scan, total-granularity buckets, opt-in remote preview/status).
 * 0.2.11 is NOT client-only: it deliberately moves three discovery routes. So the
 * equality oracle is replaced by a DELTA oracle, measured on the packed hosts:
 *   - the packed 0.2.11 host must DIFFER from the packed 0.2.10 host,
 *   - the difference must include the explicit-dir surface (`dir-required`,
 *     `dir-not-allowed`, `dir-invalid`, `dir-unavailable`, `local-update/metadata`,
 *     `allowedRoots`, the `410` retirement) and must NOT include a new module import,
 *     a child process, an extra outbound call site, or the loss of any retained trust
 *     or statistics token, and
 *   - the packed 0.2.10 host must still be reachable as a fixture, so the delta cannot
 *     be a coincidence of a stale archive.
 * The positive surface checks stay: statistics route, the three local-update routes,
 * both remote routes, the `granularity` parameter, `month-segment`, and the
 * remoteUpdateEnabled default living in the packed host rather than only in docs.
 * Behaviour is still run, not assumed (b1/b2/b5/b6/b7/b9/b10/b11/b12/b13 run the
 * routes; b14 pins the 0.2.10 client dialog contract).
 */
import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { join } from 'node:path'
import test from 'node:test'
import {
  ARTIFACTS_DIR,
  BASE_ARTIFACT, BASE_ARTIFACT_SHA256,
  CENTRED_ARTIFACT, CENTRED_ARTIFACT_SHA256,
  DISCOVERY_ARTIFACT, DISCOVERY_ARTIFACT_SHA256,
  FIXTURE_SKIP,
  GRAIN_ARTIFACT, GRAIN_ARTIFACT_SHA256,
  HISTORY_ARTIFACT, HISTORY_ARTIFACT_SHA256,
  LAYOUT_ARTIFACT, LAYOUT_ARTIFACT_SHA256,
  LEGACY_ARTIFACT, LEGACY_ARTIFACT_SHA256,
  PACKAGE_VERSION,
  PATCH_ARTIFACT, PATCH_ARTIFACT_SHA256,
  PREDECESSOR_ARTIFACT, PREDECESSOR_ARTIFACT_SHA256,
  PREVIOUS_ARTIFACT, PREVIOUS_ARTIFACT_SHA256,
  REPLACED_ARTIFACT, REPLACED_ARTIFACT_SHA256,
  skipReason,
} from './artifacts-paths.mjs'
import { ROOT, TMP_ROOT } from './helpers.mjs'

const tarballName = `local-dsh-model-usage-${PACKAGE_VERSION}.tgz`
const tarballPath = join(ARTIFACTS_DIR, tarballName)
const packed = existsSync(tarballPath)

const ALLOWED = new Set([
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

const PRIVACY_PATTERNS = [
  [/\/home\/[a-z]/i, 'absolute home path'],
  [/id_rsa|authorized_keys|known_hosts/i, 'ssh key material'],
  [/\bBEGIN (RSA |OPENSSH |EC |DSA |PGP )?PRIVATE KEY\b/, 'private key block'],
  [/\.ssh\//i, 'ssh path'],
  [/apiKey|api_key/i, 'api key identifier'],
  [/password\s*[:=]/i, 'password assignment'],
  [/secret\s*[:=]/i, 'secret assignment'],
  // Session identifiers are the privacy rule (`sessionId`, `session.id`).
  // A literal `session-…` prefix is deliberately NOT matched here: the 0.2.7
  // host carries one such string on purpose — the comment that documents the
  // artifact shape filter names the sibling archive
  // `local-session-reminder-*` as an example of what must be ignored. That is a
  // package name in a comment, not a session id, and `scripts/build.mjs` applies
  // the same distinction (`/session\.id|sessionId/` over comment-stripped code).
  [/session[_.]?ids?\b/i, 'session identifier'],
  // The maintainer's own workspace vocabulary is not part of this package. Built from
  // fragments so this test file does not match its own rule.
  [new RegExp('dsh-' + 'plugin-(?:package|open-source|bundle)|usage0\\d{2,3}-(?:ui|host|remote|cn|check|probe)'), 'private workspace skill/agent name'],
]

const sha256 = (path) => createHash('sha256').update(readFileSync(path)).digest('hex')

test(`packed ${PACKAGE_VERSION} artifact ships exactly the whitelisted files`, { skip: packed ? false : 'artifact not packed yet (run npm run pack:local after both sources land)' }, t => {
  const listing = execFileSync('tar', ['-tzf', tarballPath], { encoding: 'utf8' })
    .split('\n')
    .filter(line => line.trim().length > 0)
    .sort()
  const allowed = [...ALLOWED].sort()
  const extra = listing.filter(name => !ALLOWED.has(name))
  const missing = allowed.filter(name => !listing.includes(name))
  if (extra.length > 0) throw new Error(`unexpected entries in tarball: ${extra.join(', ')}`)
  if (missing.length > 0) throw new Error(`missing entries in tarball: ${missing.join(', ')}`)

  const size = statSync(tarballPath).size
  if (size <= 0 || size > 5 * 1024 * 1024) throw new Error(`tarball size out of bounds: ${size}`)

  // Extract and scan every shipped text file for private data.
  const extractDir = join(TMP_ROOT, `dsh-model-usage-0210-pack-scan-${process.pid}-${Math.random().toString(36).slice(2)}`)
  mkdirSync(extractDir, { recursive: true })
  execFileSync('tar', ['-xzf', tarballPath, '-C', extractDir])
  t.after(() => execFileSync('rm', ['-rf', extractDir]))
  const shippedTexts = ['dist/index.js', 'dist/client.js', 'cordis.patch.yml', 'locale/en.json', 'locale/zh.json', 'icon.svg', 'package.json', 'docs/DETAIL.md', 'docs/UPGRADE.md', 'docs/LOCAL-UPDATE.md', 'docs/HISTORY.md', 'docs/THIRD-PARTY.md', 'README.md', 'README.zh.md', 'LICENSE']
    .map(relative => [relative, readFileSync(join(extractDir, 'package', relative), 'utf8')])
  for (const [relative, text] of shippedTexts) {
    for (const [pattern, label] of PRIVACY_PATTERNS) {
      if (pattern.test(text)) throw new Error(`${relative}: possible ${label} in shipped file`)
    }
  }

  const manifest = JSON.parse(readFileSync(join(extractDir, 'package', 'package.json'), 'utf8'))
  if (manifest.name !== '@local/dsh-model-usage' || manifest.version !== PACKAGE_VERSION) {
    throw new Error(`packed manifest identity mismatch: ${manifest.name}@${manifest.version}`)
  }

  // Client bundle must still be the wrapped ModuleLoader form, and the host
  // must keep its contract exports inside the packed copy.
  const clientText = readFileSync(join(extractDir, 'package', 'dist/client.js'), 'utf8')
  if (!clientText.includes('window.__ModuleLoader__.load')) throw new Error('packed client.js lost the ModuleLoader wrapper')
  const hostText = readFileSync(join(extractDir, 'package', 'dist/index.js'), 'utf8')
  if (!/export const name/.test(hostText) || !/export async function apply/.test(hostText)) {
    throw new Error('packed host entry lost its plugin exports')
  }
  // Packed host surface: the statistics route + ALL THREE local-update routes
  // (retained preview, retained latest, retained versions scan) + the two remote
  // routes 0.2.9 added and 0.2.10 carries untouched.
  for (const needle of [
    '/api/dsh-model-usage/summary',
    '/api/dsh-model-usage/local-update/preview',
    '/api/dsh-model-usage/local-update/latest',
    '/api/dsh-model-usage/local-update/versions',
    '/api/dsh-model-usage/remote-update/preview',
    '/api/dsh-model-usage/remote-update/status',
  ]) {
    if (!hostText.includes(needle)) throw new Error(`packed host entry no longer mentions ${needle}`)
  }
  // 0.2.10 red line (inherited from 0.2.9): the remote surface must be OFF unless
  // the operator enables it, and that default lives in the packed host code, not
  // just in the docs.
  if (!/remoteUpdateEnabled/.test(hostText)) {
    throw new Error('packed host entry lost the remoteUpdateEnabled switch')
  }
  // The behaviour-level default-off proof lives in b13 (it answers the packed
  // route with no row config); here we only pin that the switch is named in the
  // shipped host at all, so a rename cannot silently drop the gate.
  if ((hostText.match(/remoteUpdateEnabled/g) ?? []).length < 2) {
    throw new Error('packed host entry must read AND document the remoteUpdateEnabled switch')
  }
  if (!/objects\.githubusercontent\.com/.test(hostText) || !/github\.com/.test(hostText)) {
    throw new Error('packed host entry lost the remote host allow-list default')
  }
  if (!/model-usage\/remote/.test(hostText)) {
    throw new Error('packed host entry lost the private staging directory')
  }
  // The shipped docs must describe both discovery routes (no orphan feature).
  for (const relative of ['docs/DETAIL.md', 'docs/LOCAL-UPDATE.md', 'README.md', 'README.zh.md']) {
    const text = readFileSync(join(extractDir, 'package', relative), 'utf8')
    for (const needle of [
      '/api/dsh-model-usage/local-update/latest',
      '/api/dsh-model-usage/local-update/versions',
      '/api/dsh-model-usage/remote-update/preview',
    ]) {
      if (!text.includes(needle)) {
        throw new Error(`${relative} does not document GET ${needle}`)
      }
    }
  }
})

test(`SHA256SUMS.txt matches the packed ${PACKAGE_VERSION} tarball`, { skip: packed ? false : 'artifact not packed yet' }, () => {
  const sumsPath = join(ARTIFACTS_DIR, 'SHA256SUMS.txt')
  if (!existsSync(sumsPath)) throw new Error('SHA256SUMS.txt missing')
  const lines = readFileSync(sumsPath, 'utf8').trim().split('\n').filter(Boolean)
  if (lines.length !== 1) throw new Error(`SHA256SUMS.txt must describe exactly the ${PACKAGE_VERSION} tarball, got ${lines.length} lines`)
  const line = lines.find(entry => entry.endsWith(tarballName))
  if (line === undefined) throw new Error(`SHA256SUMS.txt has no entry for ${tarballName}`)
  const recorded = line.split(/\s+/)[0]
  const actual = sha256(tarballPath)
  if (recorded !== actual) throw new Error(`checksum mismatch: recorded ${recorded}, actual ${actual}`)
})

test(`${PACKAGE_VERSION} artifacts directory holds no stray plugin archives`, { skip: existsSync(ARTIFACTS_DIR) ? false : `${ARTIFACTS_DIR} not created yet` }, () => {
  const strays = readdirSync(ARTIFACTS_DIR).filter(name => name.endsWith('.tgz') && name !== tarballName)
  if (strays.length > 0) throw new Error(`stale archives in ${ARTIFACTS_DIR}: ${strays.join(', ')}`)
})

test(`0.1.0 … 0.2.10 release artifacts remain byte-identical (external fixtures)`,
  { skip: FIXTURE_SKIP === false ? false : `${FIXTURE_SKIP} (npm run test:history fails without it)` }, () => {
  for (const [label, artifact, expected, version] of [
    ['0.1.0', LEGACY_ARTIFACT, LEGACY_ARTIFACT_SHA256, '0.1.0'],
    ['0.2.0', PREVIOUS_ARTIFACT, PREVIOUS_ARTIFACT_SHA256, '0.2.0'],
    ['0.2.1', BASE_ARTIFACT, BASE_ARTIFACT_SHA256, '0.2.1'],
    ['0.2.2', PATCH_ARTIFACT, PATCH_ARTIFACT_SHA256, '0.2.2'],
    ['0.2.3', HISTORY_ARTIFACT, HISTORY_ARTIFACT_SHA256, '0.2.3'],
    ['0.2.4', LAYOUT_ARTIFACT, LAYOUT_ARTIFACT_SHA256, '0.2.4'],
    ['0.2.5', CENTRED_ARTIFACT, CENTRED_ARTIFACT_SHA256, '0.2.5'],
    ['0.2.6', DISCOVERY_ARTIFACT, DISCOVERY_ARTIFACT_SHA256, '0.2.6'],
    ['0.2.7', GRAIN_ARTIFACT, GRAIN_ARTIFACT_SHA256, '0.2.7'],
    // 0.2.8 is the pre-remote baseline the "differs" half of the oracle measures on.
    ['0.2.8', REPLACED_ARTIFACT, REPLACED_ARTIFACT_SHA256, '0.2.8'],
    // 0.2.10 is the release THIS package replaces; b4 measures the discovery delta from
    // its archive. Only archives are fixtures — no old source tree is required.
    ['0.2.10', PREDECESSOR_ARTIFACT, PREDECESSOR_ARTIFACT_SHA256, '0.2.10'],
  ]) {
    if (!existsSync(artifact)) throw new Error(`${label} artifact missing: ${artifact}`)
    const actual = sha256(artifact)
    if (actual !== expected) throw new Error(`${label} artifact changed: ${actual} != ${expected}`)
    // The published SHA256SUMS.txt beside the archive has to say the same thing,
    // so a fixture is verified against its own manifest and not just against this file.
    const sumsPath = join(artifact, '..', 'SHA256SUMS.txt')
    if (!existsSync(sumsPath)) throw new Error(`${label} checksum manifest missing: ${sumsPath}`)
    const recorded = readFileSync(sumsPath, 'utf8').split('\n')
      .filter(line => line.trim() !== '')
      .map(line => line.trim().split(/\s+/))
      .filter(parts => (parts[parts.length - 1] ?? '').endsWith(`${version}.tgz`))
    if (recorded.length === 0) throw new Error(`${label}: ${sumsPath} records no entry for the ${version} archive`)
    if (recorded[0][0].toLowerCase() !== expected) throw new Error(`${label} published digest disagrees: ${recorded[0][0]}`)
  }
})

const stripComments = (text) => text
  .split('\n')
  .map(line => line.replace(/(^|[^:/])\/\/.*$/, '$1').trim())
  .filter(line => line !== '' && !line.startsWith('//') && !line.startsWith('/*') && !line.startsWith('*'))
  .join('\n')

/** Read the packed `package/dist/index.js` out of a tarball, comment-stripped. */
function packedHost(tarball) {
  const text = execFileSync('tar', ['-xzOf', tarball, 'package/dist/index.js'], {
    encoding: 'utf8', maxBuffer: 32 * 1024 * 1024,
  })
  return stripComments(text)
}

test(`packed ${PACKAGE_VERSION} host half CHANGES the discovery routes and nothing else unsafe (0.2.11 is not client-only)`,
  { skip: skipReason(packed ? false : 'artifact not packed yet', FIXTURE_SKIP) }, () => {
  if (!existsSync(PREDECESSOR_ARTIFACT)) throw new Error(`predecessor artifact missing: ${PREDECESSOR_ARTIFACT}`)
  const current = packedHost(tarballPath)          // 0.2.11
  const previous = packedHost(PREDECESSOR_ARTIFACT) // 0.2.10
  // 0.2.11 MUST differ from 0.2.10: `dir` required, metadata added, latest retired.
  if (current === previous) throw new Error('0.2.11 packed host is identical to 0.2.10 — the explicit-dir change is missing')
  for (const needle of ['dir-required', 'dir-not-allowed', 'dir-invalid', 'dir-unavailable',
    'local-update/metadata', 'allowedRoots', '410']) {
    if (!current.includes(needle)) throw new Error(`0.2.11 packed host is missing the explicit-discovery piece '${needle}'`)
    if (needle !== '410' && previous.includes(needle)) {
      throw new Error(`0.2.10 already carried '${needle}' — the fixture set is stale, not the release`)
    }
  }
  // The change is discovery-only: the retained trust + statistics vocabulary must
  // survive verbatim into the packed 0.2.11 host.
  for (const keep of ['remoteUpdateEnabled', 'remoteUpdateAllowedHosts', 'remoteUpdateMaxBytes',
    'remoteUpdateTimeoutMs', 'digest-mismatch', 'localUpdateCheck', 'SHA256SUMS.txt',
    'granularity', 'month-segment', 'objects.githubusercontent.com', 'model-usage/remote']) {
    if (!current.includes(keep)) throw new Error(`0.2.11 dropped the retained trust/statistics token '${keep}'`)
  }
  // No new capability: no child process, and no module import 0.2.10 did not already have.
  if (/child_process/.test(current)) throw new Error('0.2.11 packed host imports or mentions child_process — a new capability')
  const importsOf = (text) => [...new Set([...text.matchAll(/^\s*import\s+(?:type\s+)?[^'"]*['"]([^'"]+)['"]/gm)].map(m => m[1]))]
  const packedCurrent = execFileSync('tar', ['-xzOf', tarballPath, 'package/dist/index.js'], { encoding: 'utf8', maxBuffer: 32 * 1024 * 1024 })
  const packedPrevious = execFileSync('tar', ['-xzOf', PREDECESSOR_ARTIFACT, 'package/dist/index.js'], { encoding: 'utf8', maxBuffer: 32 * 1024 * 1024 })
  const added = importsOf(packedCurrent).filter(spec => !importsOf(packedPrevious).includes(spec))
  if (added.length > 0) throw new Error(`0.2.11 host added new module import(s) over 0.2.10: ${added.join(', ')}`)
  const calls = (text) => (text.match(/\bhttps?\.request\(|\bfetch\(|\bhttps?\.get\(|\bnet\.connect\(/g) ?? []).length
  if (calls(packedCurrent) > calls(packedPrevious)) {
    throw new Error(`0.2.11 host outbound request call sites grew (${calls(packedPrevious)} → ${calls(packedCurrent)})`)
  }
  // The 0.2.10 fixture is its ARCHIVE: the packed host must be the discovery-surfacing
  // one, which is also the guard against a swapped-out fixture.
  if (!packedHost(PREDECESSOR_ARTIFACT).includes('local-update/versions')) {
    throw new Error('the 0.2.10 predecessor archive is not the discovery-surfacing release expected')
  }
})

test(`packed ${PACKAGE_VERSION} host half still differs from the packed 0.2.8 host half (the remote routes predate 0.2.10)`, { skip: skipReason(packed ? false : 'artifact not packed yet', FIXTURE_SKIP) }, () => {
  if (existsSync(REPLACED_ARTIFACT) === false) throw new Error(`predecessor artifact missing: ${REPLACED_ARTIFACT}`)
  const read = (tarball) => execFileSync('tar', ['-xzOf', tarball, 'package/dist/index.js'], { encoding: 'utf8', maxBuffer: 16 * 1024 * 1024 })
  const current = read(tarballPath)
  const previous = read(REPLACED_ARTIFACT)   // 0.2.8
  const grain = read(GRAIN_ARTIFACT)         // 0.2.7
  const discovery = read(DISCOVERY_ARTIFACT) // 0.2.6
  if (current === previous) {
    throw new Error(`0.2.8 shipped an identical host file — the 0.2.9 remote-update routes are missing from this oracle`)
  }
  // 0.2.8's own additions must still be present in the packed 0.2.10 host.
  if (!/granularity/.test(current)) {
    throw new Error('packed 0.2.10 host does not parse the optional granularity parameter')
  }
  if (!current.includes('month-segment')) {
    throw new Error('packed 0.2.10 host does not emit the month-segment timeline unit')
  }
  // 0.2.8 genuinely had NO remote surface: without this, "0.2.9 differs from
  // 0.2.8" would prove nothing about the new routes.
  if (/remote-update\/preview|remoteUpdateEnabled/.test(previous)) {
    throw new Error('unexpected: the 0.2.8 artifact host already had the remote surface')
  }
  if (!/searchParams\.get\('granularity'\)/.test(previous)) {
    throw new Error('the 0.2.8 artifact host must be the release that parsed granularity (baseline for this diff)')
  }
  // Everything 0.2.7/0.2.8 shipped stays registered in 0.2.10.
  if (!current.includes('/api/dsh-model-usage/local-update/versions')) {
    throw new Error('packed 0.2.10 host dropped the retained GET /api/dsh-model-usage/local-update/versions')
  }
  if (!current.includes('/api/dsh-model-usage/local-update/latest')) {
    throw new Error('packed 0.2.10 host dropped the retained GET /api/dsh-model-usage/local-update/latest')
  }
  if (!current.includes('/api/dsh-model-usage/local-update/preview')) {
    throw new Error('packed 0.2.10 host dropped the retained POST /api/dsh-model-usage/local-update/preview')
  }
  // …and so do the two remote routes 0.2.9 added, untouched by 0.2.10.
  for (const needle of ['/api/dsh-model-usage/remote-update/preview', '/api/dsh-model-usage/remote-update/status']) {
    if (!current.includes(needle)) throw new Error(`packed 0.2.10 host dropped the retained route ${needle}`)
  }
  // Negative control for the versions surface: 0.2.6 predates it, so the
  // 0.2.6 → 0.2.7 difference really was an addition rather than a rename.
  if (discovery.includes('/api/dsh-model-usage/local-update/versions')) {
    throw new Error(`unexpected: the 0.2.6 artifact host already had the versions route`)
  }
  if (!discovery.includes('/api/dsh-model-usage/local-update/latest')) {
    throw new Error('the 0.2.6 artifact host must still be the release that added the latest route')
  }
  if (!grain.includes('/api/dsh-model-usage/local-update/versions')) {
    throw new Error('the 0.2.7 artifact host must be the release that added the versions scan')
  }
  if (/searchParams\.get\('granularity'\)/.test(grain)) {
    throw new Error('unexpected: the 0.2.7 artifact host already parsed granularity')
  }
})

test(`packed ${PACKAGE_VERSION} client half carries the 0.2.10 dialog contract the host does not`, { skip: skipReason(packed ? false : 'artifact not packed yet', FIXTURE_SKIP) }, () => {
  const clientText = execFileSync('tar', ['-xzOf', tarballPath, 'package/dist/client.js'], { encoding: 'utf8', maxBuffer: 16 * 1024 * 1024 })
  const clientCode = stripComments(clientText)
  // The change lives in the client bundle: bounded storage key, per-row delete,
  // manual footer check, layered sub-dialogs — and none of 0.2.9's folded area.
  for (const needle of [
    'dshmu.update.sources.v1',
    'data-dshmu-source-action',
    'data-dshmu-update-action',
    'data-dshmu-run-state',
    'data-dshmu-subdialog-layer',
    'data-dshmu-install-channel',
  ]) {
    if (!clientText.includes(needle)) throw new Error(`packed client.js lost the 0.2.10 marker ${needle}`)
  }
  if (clientText.includes('update.advancedSummary') || /createElement\(\s*['"]details['"]/.test(clientText)) {
    throw new Error('packed client.js still carries 0.2.9\'s folded source area')
  }
  if (clientCode.includes('/api/dsh-model-usage/remote-update/status')) {
    throw new Error('packed client.js must not reference GET remote-update/status in code (0.2.10 never calls or polls it; comments may explain that it is not used)')
  }
  // The packed locale/icon/docs identity must still match the manifest version.
  const manifest = JSON.parse(execFileSync('tar', ['-xzOf', tarballPath, 'package/package.json'], { encoding: 'utf8', maxBuffer: 16 * 1024 * 1024 }))
  if (manifest.version !== PACKAGE_VERSION) throw new Error(`packed manifest version ${manifest.version} != ${PACKAGE_VERSION}`)
})
