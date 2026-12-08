/**
 * b17 — the 0.2.11 Host capability audit (maintainer-owned).
 *
 * 0.2.11 is the first release in this line that lets a route take a PATH from a request.
 * That is only acceptable while three things hold, and this file proves all three on the
 * SHIPPED host (dist/index.js), against the packed 0.2.10 predecessor:
 *
 *  A. no new capability: no new module import, no child process, no extra outbound
 *     network call site, no route outside the known set (seven at 0.2.11, plus the two
 *     explicit GitHub Releases routes of 0.2.13), and every route still behind the same
 *     carrier admission (`auth: 'required'`) — proved per route, behaviourally, not by text;
 *  B. no hidden automatic scan: the implicit artifact-root picker is gone from the
 *     shipped file, the metadata handler contains no directory access, the retired
 *     `latest` handler does nothing but answer 410, and every remaining `readdir` sits
 *     behind the `dir` gate;
 *  C. nothing else moved LOOSELY: `previewLocalUpdate` and `makeGuardedLookup` are byte-equal to
 *     0.2.10 modulo comments, and the remote changes of 0.2.13/0.2.14 are accounted line-by-line —
 *     every archived guard that disappeared must be answered by the line it became, and the only
 *     lines allowed to leave a route handler are the three of the carrier call this runtime
 *     removed. So the new surface cannot have loosened an old one.
 *
 * Static analysis only: no service, no profile, no install, no network.
 */
import { execFileSync } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import test from 'node:test'
import { DIST_HOST, ROOT } from './helpers.mjs'
import { HOST_FENCE } from '../../scripts/compat-baseline.mjs'
import { FIXTURE_SKIP, PREDECESSOR_ARTIFACT, skipReason } from './artifacts-paths.mjs'

const hostReady = existsSync(DIST_HOST)
const skip = 'dist/index.js not built yet (run: node scripts/build.mjs)'
const host = hostReady ? readFileSync(DIST_HOST, 'utf8') : ''

/** Comment-free code text (line comments only; keeps URL literals intact). */
const strip = (text) => text
  .split('\n')
  .map(line => line.replace(/(^|[^:/])\/\/.*$/, '$1').trim())
  .filter(line => line !== '' && !line.startsWith('/*') && !line.startsWith('*'))
  .join('\n')
const CODE = strip(host)

/**
 * Extract a top-level `function NAME(` body by brace matching from shipped source. The body
 * starts at the first `{` OUTSIDE the parameter list, so a default like `options = {}` is
 * never mistaken for the block.
 */
function bodyFrom(text, at) {
  let depth = 0
  let open = -1
  for (let i = at; i < text.length; i += 1) {
    const ch = text[i]
    if (ch === '(') depth += 1
    else if (ch === ')') depth -= 1
    else if (ch === '{' && depth === 0) { open = i; break }
  }
  if (open < 0) return null
  let braces = 0
  for (let i = open; i < text.length; i += 1) {
    if (text[i] === '{') braces += 1
    else if (text[i] === '}') {
      braces -= 1
      if (braces === 0) return text.slice(open, i + 1)
    }
  }
  return null
}

function functionBody(name) {
  const at = CODE.indexOf(`function ${name}(`)
  if (at < 0) return null
  return bodyFrom(CODE, at)
}

const packedHost0210 = (() => {
  if (PREDECESSOR_ARTIFACT === null || !existsSync(PREDECESSOR_ARTIFACT)) return null
  try {
    return execFileSync('tar', ['-xzOf', PREDECESSOR_ARTIFACT, 'package/dist/index.js'], {
      encoding: 'utf8', maxBuffer: 32 * 1024 * 1024,
    })
  } catch { return null }
})()

test('b17: the shipped host imports nothing the 0.2.10 host did not already import', { skip: hostReady ? false : skip }, t => {
  if (packedHost0210 === null) { t.skip('packed 0.2.10 host unavailable'); return }
  const importsOf = (text) => [...new Set([...text.matchAll(/(?:^|\n)\s*import\s+(?:type\s+)?[^'"]*['"]([^'"]+)['"]/g)].map(m => m[1]))]
  const now = importsOf(host)
  const before = importsOf(packedHost0210)
  const added = now.filter(spec => !before.includes(spec))
  if (added.length > 0) throw new Error(`0.2.11 added module import(s): ${added.join(', ')} — a new capability`)
  const nonNode = now.filter(spec => !spec.startsWith('node:'))
  if (nonNode.length > 0) throw new Error(`the host must stay dependency-free; found ${nonNode.join(', ')}`)
})

test('b17: no child process, and no new outbound network call site', { skip: hostReady ? false : skip }, () => {
  if (/child_process|\bexecSync\(|\bspawnSync\(|\bexecFile\(/.test(CODE)) {
    throw new Error('the shipped host reaches a shell or a child process')
  }
  const siteCount = (text) => (strip(text).match(/\bhttps?\.request\(|\bhttps?\.get\(|\bfetch\(|\bnet\.connect\(/g) ?? []).length
  if (packedHost0210 !== null) {
    const now = siteCount(host)
    const before = siteCount(packedHost0210)
    if (now > before) throw new Error(`outbound request call sites grew ${before} → ${now}`)
  }
})

test('b17: the route set is exactly the nine known paths, all fenced and all no-store', { skip: hostReady ? false : skip }, () => {
  const routes = [...new Set([...host.matchAll(/['"`](\/api\/dsh-model-usage[A-Za-z0-9/_-]*)['"`]/g)].map(m => m[1]))].sort()
  const expected = [
    '/api/dsh-model-usage/local-update/latest',
    '/api/dsh-model-usage/local-update/metadata',
    '/api/dsh-model-usage/local-update/preview',
    '/api/dsh-model-usage/local-update/versions',
    '/api/dsh-model-usage/remote-update/preview',
    '/api/dsh-model-usage/remote-update/release-preview',
    '/api/dsh-model-usage/remote-update/releases',
    '/api/dsh-model-usage/remote-update/status',
    '/api/dsh-model-usage/summary',
  ]
  if (routes.join(',') !== expected.join(',')) {
    throw new Error(`host route set changed: ${routes.join(', ')}`)
  }
  // 0.2.14 moves the fence onto the carrier and keeps NO fallback: the old textual oracle (counting
  // `connection.requestRejection`) is retired with the API itself — that method was removed from
  // DSH's connection service in 0.2.2-rc.3 (upgrade guide v0.2.2-rc.2/connection-page-peer), so
  // counting it would pin a capability this runtime does not have. What is asserted here, textually:
  // every route registers `auth: 'required'` (counted with its trailing comma, so header prose
  // cannot satisfy it), the in-source fence primitive is defined and called enough times to cover
  // all routes, and no removed or double-admission API is called. Counting is a cheap tripwire; the
  // behavioural proof for each route is the last test in this file.
  const fencedRegistrations = (CODE.match(/auth: 'required',/g) ?? []).length
  if (fencedRegistrations !== routes.length) {
    throw new Error(`${fencedRegistrations} "auth: 'required'," registrations for ${routes.length} routes: a route would be reachable without carrier admission`)
  }
  const fenceSites = (CODE.match(new RegExp(`\\b${HOST_FENCE.fenceFunction}\\(`, 'g')) ?? []).length
  if (fenceSites < HOST_FENCE.fenceCallSitesMin + 1) {
    throw new Error(`${HOST_FENCE.fenceFunction}() appears ${fenceSites} times (definition + call sites); at least ${HOST_FENCE.fenceCallSitesMin + 1} are needed to cover ${routes.length} routes`)
  }
  for (const dead of HOST_FENCE.forbiddenCalls) {
    if (CODE.includes(dead)) throw new Error(`the shipped host still calls ${dead}; the carrier admits the peer (see ${HOST_FENCE.guide})`)
  }
  if (!/no-store/.test(CODE)) throw new Error('the discovery answers must stay Cache-Control: no-store')
})

test('b17: the implicit artifact-root picker is gone from the shipped file', { skip: hostReady ? false : skip }, () => {
  if (/\bfunction resolveArtifactRoot\b|\bresolveArtifactRoot\(/.test(CODE)) {
    throw new Error('dist/index.js still contains an implicit default-root picker')
  }
  if (!/function resolveExplicitArtifactRoot\b/.test(CODE)) {
    throw new Error('dist/index.js must resolve the root only from an explicit request')
  }
})

test('b17: the metadata handler performs no filesystem access at all', { skip: hostReady ? false : skip }, () => {
  const body = functionBody('handleLocalUpdateMetadata')
  if (body === null) throw new Error('the metadata handler is missing from dist/index.js')
  for (const banned of ['readdir', 'lstat', 'stat(', 'readFile', 'open(', 'createReadStream', 'fetch(', 'https.']) {
    if (body.includes(banned)) throw new Error(`the metadata handler touches the filesystem or the network via ${banned}`)
  }
  if (!/allowedRoots/.test(body) || !/discovery/.test(body)) throw new Error('metadata must answer discovery + allowedRoots')
})

test('b17: the retired latest handler does nothing but answer 410', { skip: hostReady ? false : skip }, () => {
  const body = functionBody('handleLocalUpdateLatest')
  if (body === null) throw new Error('the latest handler is missing from dist/index.js')
  if (!/410/.test(body) || !/retired/.test(body)) throw new Error('latest must answer 410 retired')
  for (const banned of ['readdir', 'readArchive', 'preview', 'SHA256', 'fetch(']) {
    if (body.includes(banned)) throw new Error(`the retired latest handler still references ${banned}`)
  }
})

test('b17: every directory read sits behind the dir gate, and the scan stays depth-one', { skip: hostReady ? false : skip }, () => {
  const versions = functionBody('handleLocalUpdateVersions')
  const collect = functionBody('collectVersionCandidates')
  if (versions === null) throw new Error('the versions handler is missing')
  if (!/resolveExplicitArtifactRoot\(/.test(versions)) {
    throw new Error('versions must decide the directory through the explicit resolver (gate first)')
  }
  const gate = [functionBody('normalizeDirInput'), functionBody('resolveExplicitArtifactRoot'),
    functionBody('permitPath')].filter(Boolean).join('\n')
  if (!/dir-required|ERROR_DIR_REQUIRED/.test(gate)) {
    throw new Error('the dir-required refusal must be produced by the explicit-dir gate')
  }
  if (!/dir-invalid|ERROR_DIR_INVALID/.test(gate) || !/dir-not-allowed|ERROR_DIR_NOT_ALLOWED/.test(gate)) {
    throw new Error('the dir gate must also produce dir-invalid and dir-not-allowed')
  }
  if (versions.indexOf('resolveExplicitArtifactRoot(') < 0) {
    throw new Error('versions must delegate the decision to the explicit resolver')
  }
  const readdirSites = (CODE.match(/\breaddir(?:Sync)?\s*\(/g) ?? []).length
  if (readdirSites > 3) throw new Error(`unexpected number of directory-read sites: ${readdirSites}`)
  if (collect !== null && /function collectVersionCandidates[\s\S]*\bcollectVersionCandidates\(/.test(strip(collect))) {
    throw new Error('the scan recurses — depth-one only')
  }
})

test('b17: the frozen primitives stay byte-equal, every later remote delta is accounted line-by-line, and the local preview handler gains only the root boundary', { skip: skipReason(hostReady ? false : skip, FIXTURE_SKIP, packedHost0210 === null ? 'the verified 0.2.10 host could not be read from its archive' : false) }, () => {
  const before = strip(packedHost0210)
  const bodyIn = (text, name) => {
    const at = text.indexOf(`function ${name}(`)
    return at < 0 ? null : bodyFrom(text, at)
  }
  const linesOf = (text) => text.split('\n').map(line => line.trim()).filter(line => line !== '')
  /** The distinct lines of an archived body that no longer appear anywhere in `text`. */
  const linesGone = (was, text) => {
    const kept = new Set(linesOf(text))
    return [...new Set(linesOf(was))].filter(line => !kept.has(line))
  }
  const say = (text, needle, message) => { if (!text.includes(needle)) throw new Error(message) }

  // C-1 — the TWO byte-equality anchors, unchanged since 0.2.9: the internal preview primitive
  // every local route answers through, and the DNS guard that pins every remote connect to an
  // address the host allow-list already accepted. Neither ever moved, so neither may move now.
  for (const name of ['previewLocalUpdate', 'makeGuardedLookup']) {
    const now = bodyIn(CODE, name)
    const was = bodyIn(before, name)
    if (now === null || was === null) throw new Error(`cannot compare ${name} between 0.2.10 and this release`)
    if (now !== was) throw new Error(`${name} changed since 0.2.10 — the internal preview primitive and the DNS guard must not move`)
  }

  // C-2 — classifyRemoteUrl, changed by 0.2.13 (an explicit repository allow-list in front of the
  // host gate). That is a tightening plus one caller opt-in, proved as such rather than waived: no
  // archived rejection may disappear, and the single line that left must survive as a conjunct.
  const classify = bodyIn(CODE, 'classifyRemoteUrl')
  const classifyWas = bodyIn(before, 'classifyRemoteUrl')
  if (classify === null || classifyWas === null) throw new Error('cannot compare classifyRemoteUrl between 0.2.10 and this release')
  if (linesGone(classifyWas, classify).join('\n') !== 'if (!TARBALL_NAME.test(path)) {') {
    throw new Error(`classifyRemoteUrl removed archived guard line(s) beyond the reviewed archive-name opt-in: ${JSON.stringify(linesGone(classifyWas, classify))}`)
  }
  say(classify, 'if (policy?.requireArchiveName !== false && !TARBALL_NAME.test(path)) {',
    'the .tgz-name rule must survive as a conjunct of an opt-in condition, never as a deletion')
  for (const literal of [...new Set([...classifyWas.matchAll(/'([^'\n]+)'/g)].map(m => m[1]))]) {
    if (!classify.includes(`'${literal}'`)) throw new Error(`classifyRemoteUrl stopped answering '${literal}' — a remote-address rejection was removed`)
  }
  for (const line of [
    'const repoSet = Array.isArray(policy?.repos) ? policy.repos : [...DEFAULT_REMOTE_REPOS]',
    'const gateRepo = () => {',
    'if (host !== GITHUB_RELEASE_HOST) return',
    'const repo = repoOfReleasePath(path)',
    'if (repo !== null && !repoSet.includes(repo)) {',
    "throw new PreviewRefusal(403, 'repo-not-allowed', 'that repository is not on the configured remote target allowlist')",
  ]) say(classify, line, `the 0.2.13 repository gate is missing its part: ${line}`)
  const repoSetUses = [...classify.matchAll(/\brepoSet\.(\w+)/g)].map(m => m[1])
  if (repoSetUses.length === 0 || repoSetUses.some(use => use !== 'includes')) {
    throw new Error(`the repository allow-list must be exact-membership only; it is read via ${JSON.stringify([...new Set(repoSetUses)])}`)
  }
  if ((classify.match(/\bgateRepo\(\)/g) ?? []).length !== 2) {
    throw new Error('gateRepo() must guard BOTH exits of the classifier — a redirect target is a remote target too')
  }
  say(CODE, "export const DEFAULT_REMOTE_REPOS = ['kliog/dsh-model-usage']",
    'the default remote target set must stay exactly the one repository this plugin publishes')
  const relaxSites = (CODE.match(/requireArchiveName: false/g) ?? []).length
  if (relaxSites !== 1) throw new Error(`the archive-name relaxation must exist at exactly one call site (the bounded checksum manifest), found ${relaxSites}`)
  const releasePreview = bodyIn(CODE, 'previewGitHubRelease')
  if (releasePreview === null) throw new Error('the release-preview flow is missing from the shipped host')
  say(releasePreview, 'maxBytes: RELEASES_SUMS_MAX_BYTES,', 'the only name-relaxed fetch must stay size-capped')
  say(releasePreview, 'fetchRemoteArchiveBytes(composedAssetUrl(repo, tag, expectedName), policy, transport, lookup, {})',
    'the release ARCHIVE fetch must relax nothing')

  // C-3 — previewRemoteUpdate, changed by 0.2.13 (the fetch loop and the staging block were
  // extracted into fetchRemoteArchiveBytes + stageRemoteArchive so the release preview can share
  // them). A move, not a relaxation: every line that left must be answered by the line it became,
  // and the bounds on the network and on the staged bytes must still be there after the move.
  const remoteNow = bodyIn(CODE, 'previewRemoteUpdate')
  const remoteWas = bodyIn(before, 'previewRemoteUpdate')
  const fetchBody = bodyIn(CODE, 'fetchRemoteArchiveBytes')
  const stageBody = bodyIn(CODE, 'stageRemoteArchive')
  if (remoteNow === null || remoteWas === null || fetchBody === null || stageBody === null) {
    throw new Error('the remote preview is not the reviewed previewRemoteUpdate + fetchRemoteArchiveBytes + stageRemoteArchive shape')
  }
  const pipeline = `${remoteNow}\n${fetchBody}\n${stageBody}`
  const REMOTE_MOVED = [
    ['let current = classifyRemoteUrl(rawUrl, { hosts: policy.hosts })', 'let current = classifyRemoteUrl(rawUrl, { hosts: policy.hosts, ...shape })'],
    ['maxBytes: policy.maxBytes,', 'const maxBytes = typeof opts.maxBytes === \'number\' ? opts.maxBytes : policy.maxBytes'],
    ['maxBytes: policy.maxBytes,', 'maxBytes,'],
    ['...lookup === undefined ? {} : { lookup },', '...(lookup === undefined ? {} : { lookup }),'],
    ['throw remoteRefusal(error)', 'const refusal = remoteRefusal(error)'],
    ['throw remoteRefusal(error)', 'throw refusal'],
    ['current = classifyRemoteUrl(next, { hosts: policy.hosts, isRedirect: true })', 'current = classifyRemoteUrl(next, { hosts: policy.hosts, isRedirect: true, ...shape })'],
    ["throw new PreviewRefusal(404, 'remote-not-found', 'the remote archive was not found')", "throw new PreviewRefusal(opts.missingStatus ?? 404, opts.missingCode ?? 'remote-not-found', 'the remote archive was not found')"],
    ['const archive = Buffer.isBuffer(response.body) ? response.body : Buffer.alloc(0)', 'const buffer = Buffer.isBuffer(response.body) ? response.body : Buffer.alloc(0)'],
    ['const archive = Buffer.isBuffer(response.body) ? response.body : Buffer.alloc(0)', 'const archive = downloaded.buffer'],
    ["if (archive.length === 0) throw new PreviewRefusal(422, 'invalid-archive', 'the downloaded archive is empty')", "if (buffer.length === 0) throw new PreviewRefusal(422, 'invalid-archive', 'the downloaded archive is empty')"],
    ['if (archive.length > policy.maxBytes) {', 'if (buffer.length > maxBytes) {'],
    ["throw new PreviewRefusal(413, 'too-large', 'the remote archive is larger than the configured limit')", "throw new PreviewRefusal(413, opts.tooLargeCode ?? 'too-large', 'the remote archive is larger than the configured limit')"],
    ['const filename = stagedArchiveName(manifest.version, sha256)', 'const filename = stagedArchiveName(version, sha256)'],
    ['await cleanStaleTempFiles(stagingDir, now(), warn)', 'await cleanStaleTempFiles(stagingDir, now(), input.warn)'],
    ['let reused = await stagedDigestMatches(staged, sha256, policy.maxBytes)', 'const reused = await stagedDigestMatches(staged, sha256, policy.maxBytes)'],
    ['if (!reused) {', 'if (reused) return { path: staged, filename, reused: true }'],
    ['verified = await inspectLocalUpdateArchive(staged, currentVersion)', 'verified = await inspectLocalUpdateArchive(staged.path, currentVersion)'],
    ['await rm(staged, { force: true }).catch(() => {})', 'await rm(staged.path, { force: true }).catch(() => {})'],
    ['source: { kind: REMOTE_UPDATE_SOURCE_KIND, host: current.host, path: current.path },', 'source: { kind: REMOTE_UPDATE_SOURCE_KIND, host: downloaded.host, path: downloaded.path },'],
    ['archive: { filename, bytes: archive.length, sha256, reused },', 'archive: { filename: staged.filename, bytes: archive.length, sha256, reused: staged.reused },'],
  ]
  const remoteGone = linesGone(remoteWas, pipeline)
  const accounted = new Set(REMOTE_MOVED.map(pair => pair[0]))
  if (remoteGone.some(line => !accounted.has(line))) {
    throw new Error(`previewRemoteUpdate lost line(s) with no replacement in the extraction: ${JSON.stringify(remoteGone.filter(line => !accounted.has(line)))}`)
  }
  for (const [was, now] of REMOTE_MOVED) {
    if (!remoteGone.includes(was)) throw new Error(`the reviewed remote delta no longer holds: '${was}' is back — re-read clause C`)
    say(pipeline, now, `the extraction dropped '${was}' without its replacement '${now}'`)
  }
  for (const invariant of [
    'if (!Array.isArray(policy.hosts) || policy.hosts.length === 0) {',
    "throw new PreviewRefusal(502, 'proxy-unsupported'",
    'hop >= REMOTE_MAX_REDIRECTS',
    "throw new PreviewRefusal(502, 'remote-unreachable', 'the remote host redirected too many times')",
    'timeoutMs: policy.timeoutMs,',
    'if (status >= 400) {',
    'if (status < 200 || status >= 300) {',
    'if (manifest.name !== LOCAL_UPDATE_PACKAGE) {',
    'if (!isValidSemver(manifest.version)) {',
    'const pin = policy.pins?.[manifest.version]',
    "if (typeof pin === 'string' && pin !== sha256) {",
    'fsConstants.O_WRONLY | fsConstants.O_CREAT | fsConstants.O_EXCL',
    'O_NOFOLLOW ?? 0), 0o600',
    'await chmod(temp, 0o600)',
    'fetchRemoteArchiveBytes(rawUrl, policy, transport, lookup, {})',
  ]) say(pipeline, invariant, `the remote pipeline lost an invariant: ${invariant}`)

  // C-4 — the two remote ROUTE HANDLERS, migrated by 0.2.14: the only lines that may leave are the
  // three of `connection.requestRejection`, the method DSH removed in 0.2.2-rc.3 (see
  // HOST_FENCE.guide), and they must be replaced by the plugin's own fail-closed fence as the FIRST
  // statement. The refusal itself is proved per route, behaviourally, in the last test of this file.
  const RETIRED_FENCE_LINES = [
    'const rejection = ctx.connection.requestRejection(req)',
    'if (rejection !== undefined) {',
    'res.statusCode = rejection',
  ]
  const OWNER_FENCE_CALL = 'if (!ownerFence(res, peer)) return'
  const STATUS_DISCLOSURE = new Set([
    ": policy.repos.length === 0 ? 'no-repos'",
    'repos: policy.repos,',
    'releasePaths: [',
    '`/repos/{owner}/{repo}/releases`,',
    '`/repos/{owner}/{repo}/releases/tags/{tag}`,',
    '],',
    'releaseLimits: {',
    'maxPages: RELEASES_MAX_PAGES,',
    'perPage: RELEASES_PER_PAGE,',
    'maxRows: RELEASES_MAX_ROWS,',
    'maxAssets: RELEASES_MAX_ASSETS,',
    'apiMaxBytes: RELEASES_API_MAX_BYTES,',
    'sumsMaxBytes: RELEASES_SUMS_MAX_BYTES,',
    '},',
  ])
  for (const name of ['handleRemoteUpdatePreview', 'handleRemoteUpdateStatus']) {
    const nowBody = bodyIn(CODE, name)
    const wasBody = bodyIn(before, name)
    if (nowBody === null || wasBody === null) throw new Error(`${name} is missing on one side of the comparison`)
    const gone = linesGone(wasBody, nowBody)
    if (gone.join('\n') !== RETIRED_FENCE_LINES.join('\n')) {
      throw new Error(`${name}: only the three lines of the retired carrier fence may leave this handler; found ${JSON.stringify(gone)}`)
    }
    if (linesOf(nowBody)[1] !== OWNER_FENCE_CALL) {
      throw new Error(`${name}: '${OWNER_FENCE_CALL}' must be the first statement, found ${JSON.stringify(linesOf(nowBody)[1])}`)
    }
    const extra = linesOf(nowBody).filter(line => !linesOf(wasBody).includes(line) && line !== OWNER_FENCE_CALL)
    if (extra.some(line => !STATUS_DISCLOSURE.has(line))) {
      throw new Error(`${name}: unaccounted addition(s) since 0.2.10: ${JSON.stringify(extra.filter(line => !STATUS_DISCLOSURE.has(line)))}`)
    }
    if (extra.some(line => /readdir|readFile|createReadStream|\bfetch\(|https?\.|child_process|exec|spawn|writeFile|\brm\(|install/i.test(line))) {
      throw new Error(`${name}: a route handler grew a side effect instead of an answer`)
    }
    for (const dead of HOST_FENCE.forbiddenCalls) {
      if (nowBody.includes(dead)) throw new Error(`${name} still calls ${dead}; the carrier admits the peer (see ${HOST_FENCE.guide})`)
    }
  }
  const previewRoute = bodyIn(CODE, 'handleRemoteUpdatePreview')
  for (const retained of [
    "if (req.method !== 'POST') {", "res.setHeader('Allow', 'POST')", 'unsupported-media-type',
    'if (!policy.enabled) {', "sendPreviewJson(res, 409, { error: 'busy'",
    'normalizeRemoteConfig(options.config, options.env)',
  ]) say(previewRoute, retained, `the remote preview route no longer answers its own '${retained}' guard`)
  const statusRoute = bodyIn(CODE, 'handleRemoteUpdateStatus')
  for (const banned of ['fetch(', 'https.', 'readdir', 'readFile', 'previewRemoteUpdate(', 'fetchRemoteArchiveBytes(', 'fetchGitHubApi(', 'install']) {
    if (statusRoute.includes(banned)) throw new Error(`the read-only status route must never ${banned}; it reports policy, it does not act on it`)
  }
  say(statusRoute, "if (req.method !== 'GET') {", 'status must stay GET-only')
  say(statusRoute, "res.setHeader('Allow', 'GET')", 'status must still answer 405 with its Allow')
  // The local preview ROUTE is the one place that may differ, and only by gaining the
  // boundary: it still fences, still answers 405/415/400 first, and still ends in the same
  // identity validation — it just refuses paths outside an allowed root's version directory.
  const preview = bodyIn(CODE, 'handleLocalUpdatePreview')
  const previewWas = bodyIn(before, 'handleLocalUpdatePreview')
  if (preview === null || previewWas === null) throw new Error('the preview handler is missing on one side')
  if (preview === previewWas) throw new Error('the packed host carries no preview path boundary — rebuild from this source tree')
  // `connection.requestRejection` left this list with the API: 0.2.14's preview route is fenced by
  // the carrier (`auth: 'required'`, counted above and proved per route below), so asserting the
  // removed call here would pin a capability the running DSH does not offer.
  for (const keep of ['unsupported-media-type', "'POST'", 'Allow']) {
    if (!preview.includes(keep)) throw new Error(`the preview handler dropped the retained answer '${keep}'`)
  }
  if (!preview.includes('previewLocalUpdateWithinRoots')) throw new Error('the preview route must answer through the bounded entry point')
  if (/(installBundle|pluginManager|child_process)/.test(preview)) throw new Error('the preview route must still install nothing and spawn nothing')
  const locate = bodyIn(CODE, 'classifyPreviewLocation')
  if (!locate) throw new Error('the root/layout rule is missing from the shipped host')
  if (CODE.indexOf("LOCAL_UPDATE_ERROR_PATH_NOT_ALLOWED = 'path-not-allowed'") < 0) {
    throw new Error('the boundary must answer the bounded path-not-allowed refusal')
  }
  const within = bodyIn(CODE, 'previewLocalUpdateWithinRoots') ?? ''
  for (const gate of ['classifyPreviewLocation', 'checkRootDirectory', 'readSumsText', 'expectedDigestOf', 'digest-mismatch', 'readArchiveManifest']) {
    if (!within.includes(gate)) throw new Error(`the preview boundary lost the '${gate}' gate`)
  }
  if (!locate.includes('VERSION_DIR_PATTERN') || !locate.includes('ARTIFACT_FILE_PATTERN')) {
    throw new Error('the boundary must reuse the listing layout patterns, not invent a second one')
  }
})

test('b17: the 410 / dir refusals echo no filesystem detail', { skip: hostReady ? false : skip }, () => {
  const versions = functionBody('handleLocalUpdateVersions') ?? ''
  const permit = functionBody('permitPath') ?? ''
  if (!permit.includes('not one of this host artifact roots')) {
    throw new Error('the allow-list refusal must be a fixed sentence')
  }
  if (/message:\s*`[^`]*\$\{.*(wanted|absolute|dir|path)/s.test(versions + permit)) {
    throw new Error('a refusal must not interpolate the requested path into the message')
  }
})

test('b17: the source tree matches what was packed (no stale dist)', { skip: hostReady ? false : skip }, () => {
  const src = join(ROOT, 'src/host/index.js')
  if (!existsSync(src)) throw new Error('src/host/index.js missing')
  const srcCode = strip(readFileSync(src, 'utf8'))
  const distCode = CODE.replace(/^\s*\/\* @local\/dsh-model-usage[^\n]*\n/, '')
  if (srcCode.split('\n').length - distCode.split('\n').length > 2) {
    throw new Error('dist/index.js is not the copied source — rebuild before packing')
  }
})

test('b17: the 0.2.10 predecessor archive is still byte-identical (external fixtures)',
  { skip: FIXTURE_SKIP === false ? false : `${FIXTURE_SKIP} (npm run test:history fails without it)` }, () => {
  // The fixture is the ARCHIVE, so the comparison never needs an old source tree.
  if (packedHost0210 === null) throw new Error(`0.2.10 host could not be read from ${PREDECESSOR_ARTIFACT}`)
  if (!/local-update\/versions/.test(packedHost0210)) throw new Error('predecessor host looks wrong')
  if (/dir-required/.test(packedHost0210)) throw new Error('the 0.2.10 fixture must not contain the 0.2.11 dir contract')
})

// In-repo precondition, no fixtures involved: the integration suite runs on the built
// files of THIS repository, so a missing dist is a real failure, not a skip.
test('b17: the packed bundle exists (the suite must never silently skip it)', () => {
  if (!existsSync(DIST_HOST)) throw new Error('dist/index.js is missing — run `node scripts/build.mjs` before the integration suite')
  if (!existsSync(join(ROOT, 'dist/client.js'))) throw new Error('dist/client.js is missing — run `node scripts/build.mjs` before the integration suite')
})

// ---------------------------------------------------------------------------
// 0.2.14 — admission is proved BEHAVIOURALLY, per route, not by counting text.
//
// The invariant never changed in kind: no route may be reached without an authenticated owner.
// Its carrier changed. DSH removed `connection.requestRejection` in 0.2.2-rc.3 (upgrade guide
// v0.2.2-rc.2/connection-page-peer), and the web server now authorises at registration time:
// a route declared `auth: 'required'` is only invoked with an admitted peer, and a request the
// carrier did not admit is answered by the carrier itself (503 `authentication unavailable`, 401
// or 403) before this plugin's code runs. So this test drives every registered path twice —
// once through a carrier that admitted nobody, once straight into the handler with a missing peer
// and with a non-owner principal — and requires: the carrier denial before any handler output,
// the handler's own fail-closed 403 with the bounded JSON body and no-store, and no method that
// bypasses either. Lowering this to a token count would hide a route that refuses nowhere.
// ---------------------------------------------------------------------------

const FENCED_ROUTES = [
  '/api/dsh-model-usage/local-update/latest',
  '/api/dsh-model-usage/local-update/metadata',
  '/api/dsh-model-usage/local-update/preview',
  '/api/dsh-model-usage/local-update/versions',
  '/api/dsh-model-usage/remote-update/preview',
  '/api/dsh-model-usage/remote-update/release-preview',
  '/api/dsh-model-usage/remote-update/releases',
  '/api/dsh-model-usage/remote-update/status',
  '/api/dsh-model-usage/summary',
]

test('b17: every route is declared auth:\'required\', and both the carrier denial and the handler refusal hold per method', { skip: hostReady ? false : skip }, async t => {
  const { expectOwnerRefusal, GUEST_PEER, loadHost, makeFakeCtx, mockReq, mockRes, tempDshHome } = await import('./helpers.mjs')
  const [home, dispose] = tempDshHome('b17-fence')
  t.after(dispose)
  const mod = await loadHost(home)

  const admitted = makeFakeCtx()
  await mod.apply(admitted, {})
  const unadmitted = makeFakeCtx({ peer: 'none' })
  await mod.apply(unadmitted, {})
  const registered = admitted.__routes.map(r => r?.path)
  let probes = 0
  for (const path of FENCED_ROUTES) {
    if (!registered.includes(path)) throw new Error(`route ${path} is not registered, so the admission claim is vacuous`)
    const route = admitted.__routes.find(r => r?.path === path)
    if (route.kind !== 'exact' || route.auth !== 'required') {
      throw new Error(`${path}: must register as kind 'exact' with auth 'required', got ${JSON.stringify({ kind: route.kind, auth: route.auth })}`)
    }
    const carrierRoute = unadmitted.__routes.find(r => r?.path === path)
    for (const method of ['GET', 'POST', 'PUT']) {
      // (a) the carrier's own answer: nothing of this plugin runs.
      const denied = mockRes()
      await carrierRoute.handler(mockReq(method, path), denied)
      if (denied.statusCode !== 503) throw new Error(`${path} ${method}: an unadmitted request must be answered 503 by the carrier, got ${denied.statusCode}`)
      if (!denied.ended) throw new Error(`${path} ${method}: the carrier denial must end the response`)
      // (b) the handler, handed no peer at all, must fail closed rather than serve.
      const orphan = mockRes()
      await route.rawHandler(mockReq(method, path), orphan, undefined)
      expectOwnerRefusal(orphan, `${path} ${method} without a peer`)
      if (!orphan.ended) throw new Error(`${path} ${method}: the refusal must end the response`)
      // (c) an admitted but non-owner principal is refused the same way.
      const guest = mockRes()
      await route.rawHandler(mockReq(method, path), guest, GUEST_PEER)
      expectOwnerRefusal(guest, `${path} ${method} as a guest principal`)
      probes += 3
    }
  }
  if (probes !== FENCED_ROUTES.length * 3 * 3) throw new Error(`expected ${FENCED_ROUTES.length * 3 * 3} admission probes, ran ${probes}`)
})

