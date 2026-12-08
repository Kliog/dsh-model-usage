/**
 * Source: 0.2.13 host contract (GitHub Releases source).
 * Repository listing and release preview tests, entirely offline.
 *
 * Every request in this file goes through an injected fake transport, and the real
 * `https.get` is replaced by a tripwire for the whole run, so "no network" is an
 * observed fact rather than an assumption. The guarantees under test are the ones
 * this release is judged on:
 *   · narrow source — a row names an owner/repo, never a URL the Host will fetch;
 *     the Host composes the address from a fixed host and one of two fixed paths,
 *     and a repository off the allow-list is refused without any call at all;
 *   · listing is metadata — one API request per Check, zero asset bytes, and every
 *     release stays visible with a grade instead of a filtered list;
 *   · bounded and honest paging — one page per request, a next page offered only
 *     when the upstream Link header matches the address this Host would itself
 *     compose, and a rate limit reported as a rate limit, never as an unreachable
 *     host;
 *   · preview is the exact versioned asset — the archive name comes from the tag,
 *     the published checksum sidecar must cover it, GitHub's own digest must agree
 *     when it published one, and only then does a staged file: spec appear;
 *   · the trust fence and the off switch are the ones the 0.2.9 remote half already
 *     had, and the existing archive preview route is now repo-gated as well.
 *
 * No package, profile, service, install or live request: fixtures are generated in
 * a temporary directory and answered by a mock transport.
 *
 * @module usage-host/test/host/remote-releases
 */

import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { gzipSync } from 'node:zlib'
import { mkdtemp, readdir, rm, stat } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { after, test } from 'node:test'
import https from 'node:https'

import {
  DEFAULT_REMOTE_REPOS,
  GITHUB_API_HOST,
  LOCAL_UPDATE_PACKAGE,
  REPO_SOURCE_KIND,
  RELEASES_API_MAX_BYTES,
  RELEASES_MAX_ASSETS,
  RELEASES_MAX_PAGES,
  RELEASES_MAX_ROWS,
  RELEASES_PER_PAGE,
  RELEASES_SUMS_MAX_BYTES,
  RELEASE_INSTALL_BLOCKERS,
  REMOTE_DEFAULT_HOSTS,
  REMOTE_RELEASES_PATH,
  REMOTE_RELEASE_PREVIEW_PATH,
  REMOTE_UPDATE_PREVIEW_PATH,
  apply,
  classifyRemoteUrl,
  listGitHubReleases,
  normalizeReleaseTag,
  normalizeRemoteConfig,
  normalizeRepoSlug,
  parseReleasesLink,
  previewGitHubRelease,
  releaseArchiveName,
  safeRequestHeaders,
} from '../../src/host/index.js'

import { OWNER_PEER, REFUSALS, RouteFakeCtx, assertFenceRefused, assertRouteDeclaredProtected } from './route-harness.js'

// The running version comes from the assembled package, so the fixtures derive the
// next patch instead of hard-coding a release number.
const CURRENT_VERSION = JSON.parse(readFileSync(new URL('../../package.json', import.meta.url), 'utf8')).version
const NEXT_VERSION = (() => {
  const [major, minor, patch] = CURRENT_VERSION.split('.').map(Number)
  return `${major}.${minor}.${patch + 1}`
})()
const REPO = DEFAULT_REMOTE_REPOS[0]

// --- network tripwire ------------------------------------------------------
const realGet = https.get
const networkAttempts = []
https.get = function tripwire() {
  networkAttempts.push([...arguments].map((arg) => (typeof arg === 'string' ? arg : arg?.href ?? arg?.hostname ?? 'options')))
  throw new Error('offline test: the host source reached the network')
}
after(() => {
  https.get = realGet
})

function assertNoNetwork(message = 'no outbound request is allowed here') {
  assert.deepEqual(networkAttempts, [], `${message}: ${JSON.stringify(networkAttempts)}`)
}

// --- fakes -----------------------------------------------------------------

// The shared 0.2.14 carrier adapter: the handler receives a Peer, the installer is a
// tripwire, and no `connection` service exists for a route to re-admit its own request.
const FakeCtx = class extends RouteFakeCtx {
  constructor(options = {}) {
    super({
      tripwires: { pluginManager: 'a release source must never touch pluginManager' },
      ...options,
    })
  }
}

class FakeRes {
  constructor() {
    this.statusCode = 200
    this.headers = new Map()
    this.body = undefined
    this.ended = false
  }

  setHeader(name, value) { this.headers.set(name, value) }

  end(payload) {
    this.body = payload
    this.ended = true
  }
}

class FakeReq {
  constructor({ method = 'POST', body = '', headers = {} } = {}) {
    this.method = method
    this.headers = headers
    this.body = body
    this.reads = 0
  }

  async *[Symbol.asyncIterator]() {
    this.reads += 1
    if (this.body.length > 0) yield Buffer.from(this.body)
  }
}

async function activated(row = {}, peer = OWNER_PEER) {
  const dataDir = await mkdtemp(join(tmpdir(), 'dsh-model-usage-releases-'))
  const ctx = new FakeCtx({ peer })
  await apply(ctx, { dataDir, ...row })
  return { ctx, dataDir }
}

async function call(ctx, path, { method = 'POST', body, headers = {} } = {}) {
  const route = ctx.routes.find((candidate) => candidate.path === path)
  assert.ok(route !== undefined, `route ${path} not registered`)
  const req = new FakeReq({
    method,
    body: body === undefined ? '' : typeof body === 'string' ? body : JSON.stringify(body),
    headers: { 'content-type': 'application/json', ...headers },
  })
  const res = new FakeRes()
  await ctx.dispatch(path, req, res)
  return { req, res }
}

function json(res) {
  return JSON.parse(res.body)
}

async function entriesOrEmpty(dir) {
  return readdir(dir).catch(() => [])
}

// --- fixtures --------------------------------------------------------------

function tarHeader(name, size) {
  const header = Buffer.alloc(512)
  header.write(name, 0, 100, 'utf8')
  header.write('0000644\0', 100, 8, 'ascii')
  header.write('0000000\0', 108, 8, 'ascii')
  header.write('0000000\0', 116, 8, 'ascii')
  header.write(`${size.toString(8).padStart(11, '0')}\0`, 124, 12, 'ascii')
  header.write('00000000000\0', 136, 12, 'ascii')
  header.write('        ', 148, 8, 'ascii')
  header.write('0', 156, 1, 'ascii')
  header.write('ustar\0', 257, 6, 'ascii')
  header.write('00', 263, 2, 'ascii')
  let sum = 0
  for (const byte of header) sum += byte
  header.write(`${sum.toString(8).padStart(6, '0')}\0 `, 148, 8, 'ascii')
  return header
}

function tgz(entries) {
  const blocks = entries.map(([name, body]) => {
    const bytes = Buffer.isBuffer(body) ? body : Buffer.from(body)
    return [tarHeader(name, bytes.length), bytes, Buffer.alloc((512 - (bytes.length % 512)) % 512)]
  }).flat()
  return gzipSync(Buffer.concat([...blocks, Buffer.alloc(1024)]))
}

/** A release archive that passes every identity rule: right name, right version. */
function archiveFor(version = NEXT_VERSION, manifest = null) {
  return tgz([['package/package.json', manifest === null
    ? JSON.stringify({ name: LOCAL_UPDATE_PACKAGE, version, dsh: { bundle: { patch: './cordis.patch.yml' } } })
    : manifest]])
}

const sha256 = (buffer) => createHash('sha256').update(buffer).digest('hex')

/** A portable one-line checksum manifest, exactly the packaging standard's shape. */
function sumsFor(entries) {
  return entries.map(([digest, name]) => `${digest}  ${name}`).join('\n') + '\n'
}

function asset(name, { state = 'uploaded', digest = null, size = 176, url } = {}) {
  return {
    name,
    size,
    state,
    digest: digest === null ? null : `sha256:${digest}`,
    browser_download_url: url ?? `https://github.com/${REPO}/releases/download/v${NEXT_VERSION}/${name}`,
  }
}

function releaseJson(overrides = {}) {
  return {
    id: 1001,
    tag_name: `v${NEXT_VERSION}`,
    name: `v${NEXT_VERSION}`,
    prerelease: false,
    draft: false,
    published_at: '2026-11-29T15:39:12Z',
    created_at: '2026-11-29T15:30:00Z',
    assets: [],
    ...overrides,
  }
}

const RATE_HEADERS = {
  'x-ratelimit-limit': '60',
  'x-ratelimit-remaining': '59',
  'x-ratelimit-used': '1',
  'x-ratelimit-reset': String(Math.floor(Date.now() / 1000) + 3600),
}

/** A transport that records calls and answers by URL path. */
function fakeTransport(routes, fallback = { status: 404, headers: {}, body: Buffer.alloc(0) }) {
  const calls = []
  const transport = async (request) => {
    calls.push(request)
    const url = new URL(request.href)
    const answer = routes[url.hostname + url.pathname] ?? fallback
    return typeof answer === 'function' ? await answer(request, url) : answer
  }
  return { transport, calls }
}

const apiPath = (repo = REPO) => `/repos/${repo}/releases`
const tagPath = (repo = REPO, tag = `v${NEXT_VERSION}`) => `/repos/${repo}/releases/tags/${tag}`
const assetPath = (repo, tag, name) => `/${repo}/releases/download/${tag}/${name}`
const apiJson = (body, headers = {}) => ({ status: 200, headers: { ...RATE_HEADERS, ...headers }, body: Buffer.from(JSON.stringify(body)) })

// ---------------------------------------------------------------------------
// 1. The source grammar: a repository is an owner/repo pair, never an address
// ---------------------------------------------------------------------------

test('a repository source is an exact owner/repo slug, canonicalized to lowercase', () => {
  assert.equal(normalizeRepoSlug('Kliog/dsh-model-usage'), 'kliog/dsh-model-usage')
  assert.equal(normalizeRepoSlug('  kliog/dsh-model-usage  '), 'kliog/dsh-model-usage')
  assert.equal(normalizeRepoSlug('https://github.com/Kliog/dsh-model-usage'), 'kliog/dsh-model-usage')
  assert.equal(normalizeRepoSlug('https://github.com/kliog/dsh-model-usage/'), 'kliog/dsh-model-usage')
  assert.equal(normalizeRepoSlug(' owner/repo '), 'owner/repo', 'outer whitespace is trimmed, never part of the slug')
  for (const junk of [
    '', '   ', 'owner', 'owner/repo/extra', 'owner/repo/releases', 'a/b/c',
    'https://github.com/owner/repo/releases', 'https://github.com/owner/repo?x=1',
    'https://github.com/owner/repo#frag', 'https://user:pass@github.com/owner/repo',
    'https://github.com:8443/owner/repo', 'http://github.com/owner/repo',
    'https://evil.example/owner/repo', 'github.com/owner/repo', 'ssh://git@github.com/o/r',
    '..//repo', 'owner/../repo', 'owner repo', 'owner\t/repo',
    'owner\n/repo', `owner/${'r'.repeat(101)}`, 'git@github.com:owner/repo.git',
  ]) {
    assert.throws(() => normalizeRepoSlug(junk), (error) => error.status === 400 && error.code === 'repo-invalid',
      `refused: ${JSON.stringify(junk)}`)
  }
  assert.throws(() => normalizeRepoSlug(null), (error) => error.code === 'repo-invalid')
  assert.throws(() => normalizeRepoSlug('x'.repeat(600)), (error) => error.code === 'repo-invalid')
})

test('a release tag is one path segment that spells a version, and the archive name follows it', () => {
  assert.deepEqual(normalizeReleaseTag(`v${NEXT_VERSION}`), { tag: `v${NEXT_VERSION}`, version: NEXT_VERSION })
  assert.deepEqual(normalizeReleaseTag(NEXT_VERSION), { tag: NEXT_VERSION, version: NEXT_VERSION })
  assert.deepEqual(normalizeReleaseTag('v1.2.3-rc.5'), { tag: 'v1.2.3-rc.5', version: '1.2.3-rc.5' })
  for (const junk of ['', 'release 1', 'v1.0.0/build', '../../etc/passwd', 'v1.0.0%20', 'v1.0.0+build',
    'latest', 'v1', 'v1.0', `v${'9'.repeat(120)}.${'9'.repeat(120)}.${'9'.repeat(120)}`]) {
    assert.throws(() => normalizeReleaseTag(junk), (error) => error.status === 400, `refused: ${JSON.stringify(junk)}`)
  }
  assert.throws(() => normalizeReleaseTag('not-a-version'), (error) => error.code === 'tag-name-not-semver')
  assert.equal(releaseArchiveName('1.2.3'), 'local-dsh-model-usage-1.2.3.tgz')
  assert.equal(releaseArchiveName('1.2.3-rc.1'), 'local-dsh-model-usage-1.2.3-rc.1.tgz')
})

test('the transport only ever lets a caller replace accept and user-agent', () => {
  assert.deepEqual(safeRequestHeaders({ accept: 'application/vnd.github+json', 'user-agent': 'x' }),
    { accept: 'application/vnd.github+json', 'user-agent': 'x' })
  for (const attempt of ['authorization', 'cookie', 'host', 'proxy-authorization', 'x-oauth-token']) {
    assert.equal(Object.hasOwn(safeRequestHeaders({ [attempt]: 'secret' }), attempt), false, attempt)
  }
  assert.deepEqual(safeRequestHeaders(undefined), {})
  assert.deepEqual(safeRequestHeaders(null), {})
  assert.deepEqual(safeRequestHeaders('accept: text'), {})
  assert.equal(Object.hasOwn(safeRequestHeaders({ accept: 'a\r\nX-Injected: 1' }), 'accept'), false)
})

test('a next link is honoured only when it is the address this Host would compose', () => {
  const link = (href, rel = 'next') => String.fromCharCode(60) + href + String.fromCharCode(62) + `; rel="${rel}"`
  const pageUrl = (page, repo = REPO, per = RELEASES_PER_PAGE) => `https://${GITHUB_API_HOST}${apiPath(repo)}?per_page=${per}&page=${page}`
  assert.deepEqual(parseReleasesLink(link(pageUrl(2)), REPO, 1), { state: 'link-validated', next: { page: 2 } })
  assert.deepEqual(parseReleasesLink(link(pageUrl(1), 'prev') + ', ' + link(pageUrl(2)), REPO, 1),
    { state: 'link-validated', next: { page: 2 } }, 'a realistic multi-link header')
  assert.deepEqual(parseReleasesLink(link(pageUrl(2)) + '; rel="next"; extra="x"', REPO, 1).state, 'link-validated',
    'extra attributes are ignored because the address itself must match byte for byte')
  assert.deepEqual(parseReleasesLink(undefined, REPO, 1), { state: 'link-absent', next: null })
  assert.deepEqual(parseReleasesLink('', REPO, 1), { state: 'link-absent', next: null })
  assert.deepEqual(parseReleasesLink(link(pageUrl(3), 'last'), REPO, 1), { state: 'link-absent', next: null })
  for (const hostile of [
    link(`https://evil.example${apiPath()}?per_page=${RELEASES_PER_PAGE}&page=2`),
    link(`https://${GITHUB_API_HOST}${apiPath('other/repo')}?per_page=${RELEASES_PER_PAGE}&page=2`),
    link(pageUrl(9)),
    link(`https://${GITHUB_API_HOST}${apiPath()}?per_page=100&page=2&access_token=x`),
    link(`https://${GITHUB_API_HOST}${apiPath()}`),
    link(`http://${GITHUB_API_HOST}${apiPath()}?per_page=${RELEASES_PER_PAGE}&page=2`),
    link(`https://${GITHUB_API_HOST}${apiPath()}?per_page=${RELEASES_PER_PAGE}&page=2&sig=1`),
    link(`https://${GITHUB_API_HOST}${apiPath()}?per_page=30&page=2`),
    'garbage-not-a-link',
    pageUrl(2),
  ]) {
    assert.equal(parseReleasesLink(hostile, REPO, 1).state, 'link-invalid', hostile)
    assert.equal(parseReleasesLink(hostile, REPO, 1).next, null, hostile)
  }
  // The ceiling is part of the rule: a link past it is not offered as a next page.
  assert.equal(parseReleasesLink(link(pageUrl(RELEASES_MAX_PAGES + 1)), REPO, RELEASES_MAX_PAGES).state, 'link-invalid')
  assert.equal(RELEASES_MAX_PAGES, 20, 'the lifetime bound is a declared finite ceiling, not five')
})

test('the remote config treats a repository list as exact targets that can only substitute', () => {
  const base = normalizeRemoteConfig({}, {})
  assert.deepEqual(base.repos, [...DEFAULT_REMOTE_REPOS])
  assert.equal(base.repos[0], 'kliog/dsh-model-usage')
  assert.equal(base.usesDefaultRepos, true)
  assert.equal(base.reposProvided, false)
  const extras = normalizeRemoteConfig({ remoteUpdateAllowedRepos: ['Other/Repo', ' a/b ', 'x/*', 'https://github.com/o/r', 'no-slash', 'a/b/c'] }, {})
  assert.deepEqual(extras.repos, ['other/repo', 'a/b'])
  assert.deepEqual(extras.configuredRepos, ['other/repo', 'a/b'])
  assert.equal(extras.usesDefaultRepos, false)
  assert.deepEqual(normalizeRemoteConfig({ remoteUpdateAllowedRepos: ['evil/*'] }, {}).repos, [],
    'a list whose entries are all unusable stays empty instead of falling back to the default')
  assert.equal(normalizeRemoteConfig({ remoteUpdateAllowedRepos: [] }, {}).repos.length, 1, 'an absent list means the project default')
  assert.deepEqual(base.hosts, [...REMOTE_DEFAULT_HOSTS])
  assert.ok(REMOTE_DEFAULT_HOSTS.includes('release-assets.githubusercontent.com'), 'the measured redirect host is allowed')
  assert.ok(REMOTE_DEFAULT_HOSTS.includes('objects.githubusercontent.com'), 'the older asset store stays allowed')
})

// ---------------------------------------------------------------------------
// 2. The listing: one request, metadata only, same repository only
// ---------------------------------------------------------------------------

const policy = () => normalizeRemoteConfig({ remoteUpdateEnabled: true }, {})
const records = async () => [{ address: '140.82.112.6' }]
const listingOptions = (transport, extra = {}) => ({
  policy: policy(),
  currentVersion: CURRENT_VERSION,
  transport: transport.transport,
  resolveRecords: records,
  ...extra,
})

test('a Check of a repository row sends exactly one fixed-shape API request', async () => {
  const transport = fakeTransport({ [`${GITHUB_API_HOST}${apiPath()}`]: apiJson([releaseJson({ assets: [
    asset(goodArchive, { size: 284277, digest: 'ab'.repeat(32) }),
    asset('SHA256SUMS.txt'),
  ] })]) })
  const result = await listGitHubReleases('Kliog/dsh-model-usage', listingOptions(transport))
  assert.equal(transport.calls.length, 1, 'one request per Check, no auto-retry')
  assert.equal(transport.calls[0].href, `https://${GITHUB_API_HOST}${apiPath()}?per_page=${RELEASES_PER_PAGE}&page=1`)
  assert.equal(transport.calls[0].headers.accept, 'application/vnd.github+json')
  assert.equal(transport.calls[0].headers.authorization, undefined, 'no credential is ever sent')
  assert.equal(transport.calls[0].maxBytes, RELEASES_API_MAX_BYTES)
  assert.ok(transport.calls.every((call) => new URL(call.href).hostname === GITHUB_API_HOST), 'a listing fetches no asset')
  assertNoNetwork('the listing only ever goes through the injected transport')
  assert.deepEqual(Object.keys(result).sort(), [
    'currentVersion', 'latest', 'limits', 'next', 'pagination', 'page', 'perPage', 'rate',
    'reason', 'releases', 'source', 'truncated',
  ].sort())
  assert.deepEqual(result.source, { kind: REPO_SOURCE_KIND, host: GITHUB_API_HOST, repo: 'kliog/dsh-model-usage' })
  assert.equal(result.currentVersion, CURRENT_VERSION)
  assert.equal(result.page, 1)
  assert.equal(result.perPage, RELEASES_PER_PAGE)
  assert.equal(result.reason, null)
  assert.equal(result.truncated, false)
  assert.deepEqual(result.rate, { limit: 60, remaining: 59, used: 1, resetAt: result.rate.resetAt })
  assert.match(result.rate.resetAt, /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/)
  assert.equal(result.releases.length, 1)
  assert.equal(result.latest.tag, `v${NEXT_VERSION}`)
  assert.equal(result.latest.installable, true)
  assert.deepEqual(result.latest.reasons, [])
})

test('a repository off the target allow-list is refused with no request at all', async () => {
  const transport = fakeTransport({})
  await assert.rejects(
    listGitHubReleases('somebody-else/other-project', listingOptions(transport)),
    (error) => error.status === 403 && error.code === 'repo-not-allowed',
  )
  assert.equal(transport.calls.length, 0, 'the allow-list answer costs no network call')
  // The same is true of an unusable page number, and of a proxy: no socket opens.
  await assert.rejects(
    listGitHubReleases(REPO, listingOptions(transport, { page: RELEASES_MAX_PAGES + 1 })),
    (error) => error.status === 400 && error.code === 'page-invalid',
  )
  await assert.rejects(
    listGitHubReleases(REPO, { ...listingOptions(transport), policy: normalizeRemoteConfig({ remoteUpdateEnabled: true }, { HTTPS_PROXY: 'http://127.0.0.1:9' }) }),
    (error) => error.status === 502 && error.code === 'proxy-unsupported',
  )
  assert.equal(transport.calls.length, 0)
  assertNoNetwork('a refusal never becomes a request')
})

test('the allow-listed target is not a saved source: nothing is listed until asked', async () => {
  const transport = fakeTransport({})
  const { ctx, dataDir } = await activated({ remoteUpdateEnabled: true })
  try {
    assert.equal(transport.calls.length, 0)
    const metadata = await call(ctx, '/api/dsh-model-usage/local-update/metadata', { method: 'GET', body: undefined })
    assert.equal(metadata.res.statusCode, 200)
    const body = json(metadata.res)
    assert.equal(body.discovery, 'explicit')
    assert.equal(Object.hasOwn(body, 'repos'), false, 'metadata names no remote target and suggests no row')
    assert.equal(Object.hasOwn(body, 'remote'), false)
  } finally {
    await rm(dataDir, { recursive: true, force: true })
  }
})

// ---------------------------------------------------------------------------
// 3. Graded, not filtered: every still-public release stays visible
// ---------------------------------------------------------------------------

const goodArchive = releaseArchiveName(NEXT_VERSION)
const olderVersion = '0.1.0'

test('prerelease, older and asset-less releases are listed with a grade, never hidden', async () => {
  const rows = [
    releaseJson({ id: 1, tag_name: `v${NEXT_VERSION}`, assets: [asset(goodArchive, { digest: 'ab'.repeat(32) }), asset('SHA256SUMS.txt')] }),
    releaseJson({ id: 2, tag_name: 'v9.9.9', prerelease: true, assets: [asset(releaseArchiveName('9.9.9'), { digest: 'cd'.repeat(32) }), asset('SHA256SUMS.txt')] }),
    releaseJson({ id: 3, tag_name: `v${olderVersion}`, assets: [asset(releaseArchiveName(olderVersion)), asset('SHA256SUMS.txt')] }),
    releaseJson({ id: 4, tag_name: 'v0.9.0', assets: [] }),
    releaseJson({ id: 5, tag_name: 'v0.8.0', assets: [asset('source-archive.zip')] }),
    releaseJson({ id: 6, tag_name: 'v0.7.0', assets: [asset('local-dsh-model-usage-0.7.0.tar.gz', {}), asset('SHA256SUMS.txt')] }),
    releaseJson({ id: 7, tag_name: 'v0.6.0', assets: [asset(releaseArchiveName('0.6.0'), { state: 'new' }), asset('SHA256SUMS.txt')] }),
    releaseJson({ id: 8, tag_name: 'not-a-version', assets: [asset('x.tgz')] }),
    releaseJson({ id: 9, tag_name: 'v0.5.0', assets: [asset(releaseArchiveName('0.5.0'))] }),
    releaseJson({ id: 10, tag_name: 'v0.4.0', assets: [asset(releaseArchiveName('0.4.0'), { digest: 'ab'.repeat(32) })] }),
    releaseJson({ id: 11, tag_name: 'v0.3.0', draft: true, assets: [asset(releaseArchiveName('0.3.0'), { state: 'uploaded' }), asset('SHA256SUMS.txt')] }),
  ]
  const transport = fakeTransport({ [`${GITHUB_API_HOST}${apiPath()}`]: apiJson(rows) })
  const result = await listGitHubReleases(REPO, listingOptions(transport))
  assert.equal(transport.calls.length, 1)
  assert.equal(result.releases.length, rows.length, 'nothing is dropped for being old, pre or asset-less')
  const byTag = new Map(result.releases.map((row) => [row.tag, row]))
  assert.deepEqual(byTag.get(`v${NEXT_VERSION}`).reasons, [], 'the current project shape is clean')
  assert.equal(byTag.get(`v${NEXT_VERSION}`).installable, true)
  assert.equal(byTag.get('v9.9.9').installable, true, 'a prerelease is installable when named explicitly')
  assert.deepEqual(byTag.get('v9.9.9').reasons, ['prerelease'])
  assert.equal(byTag.get(`v${olderVersion}`).newer, false)
  assert.ok(byTag.get(`v${olderVersion}`).reasons.includes('version-not-newer'))
  assert.equal(byTag.get(`v${olderVersion}`).installable, false, 'an older release is listed but not offered')
  assert.deepEqual(byTag.get('v0.9.0').reasons, ['no-tgz-asset'])
  assert.deepEqual(byTag.get('v0.8.0').reasons, ['no-tgz-asset'], "GitHub's auto source archive is not a package")
  assert.deepEqual(byTag.get('v0.7.0').reasons, ['asset-name-mismatch', 'digest-missing'],
    'that release does publish a sidecar, but its tarball is not the project archive name')
  assert.ok(byTag.get('v0.6.0').reasons.includes('asset-state-not-uploaded'), 'an unfinished upload is not installable')
  assert.deepEqual(byTag.get('not-a-version').reasons, ['tag-name-not-semver'])
  assert.equal(byTag.get('not-a-version').version, null)
  assert.deepEqual(byTag.get('v0.5.0').reasons, ['sums-missing', 'digest-missing', 'digest-unavailable'],
    'no sidecar and no published digest means nothing to verify against')
  assert.deepEqual(byTag.get('v0.4.0').reasons, ['sums-missing'], 'the sidecar is required; a missing API digest is not')
  assert.ok(byTag.get('v0.3.0').reasons.includes('draft'))
  for (const row of result.releases) {
    assert.equal(Object.hasOwn(row, 'spec'), false, 'a listing row is never an install path')
    assert.equal(Object.hasOwn(row, 'url'), false, 'no address is echoed to the page')
    assert.equal(row.newer === true || row.newer === false || row.newer === null, true)
    assert.ok(Array.isArray(row.reasons))
    for (const hard of row.reasons.filter((code) => RELEASE_INSTALL_BLOCKERS.includes(code))) {
      assert.equal(row.installable, false, `${row.tag} carries the hard code ${hard}`)
    }
  }
  assert.equal(result.latest.tag, 'v9.9.9', 'latest is the newest installable row, prerelease label and all')
  assert.deepEqual(result.releases.map((row) => row.tag).slice(0, 3), ['v9.9.9', 'v0.9.0', 'v0.8.0'],
    'rows are ordered by version descending, not by the upstream creation order (ids went 1, 2, 3…)')
  assert.deepEqual(result.releases.map((row) => row.id).slice(0, 3), [2, 4, 5], 'the same rows, reordered')
})

// ---------------------------------------------------------------------------
// 4. Bounds, truncation, continuation and an honest rate limit
// ---------------------------------------------------------------------------

test('a bound that stops the walk says so, and a next page is offered only on proof', async () => {
  const many = Array.from({ length: RELEASES_MAX_ROWS + 7 }, (unused, index) => releaseJson({
    id: index + 1,
    tag_name: `v0.0.${RELEASES_MAX_ROWS + 7 - index}`,
    assets: [asset(releaseArchiveName(`0.0.${RELEASES_MAX_ROWS + 7 - index}`)), asset('SHA256SUMS.txt')],
  }))
  const link = String.fromCharCode(60) + `https://${GITHUB_API_HOST}${apiPath()}?per_page=${RELEASES_PER_PAGE}&page=2` + String.fromCharCode(62) + '; rel="next"'
  const transport = fakeTransport({ [`${GITHUB_API_HOST}${apiPath()}`]: apiJson(many, { link }) })
  const result = await listGitHubReleases(REPO, listingOptions(transport))
  assert.equal(result.releases.length, RELEASES_MAX_ROWS, 'the row cap is enforced')
  assert.equal(result.truncated, true, 'a capped listing is never advertised as complete')
  assert.deepEqual(result.pagination, 'link-validated')
  assert.deepEqual(result.next, { page: 2 }, 'only an integer page number continues the walk')
  const second = fakeTransport({ [`${GITHUB_API_HOST}${apiPath()}`]: apiJson([], {}) })
  const resumed = await listGitHubReleases(REPO, listingOptions(second, { page: 2 }))
  assert.equal(second.calls[0].href, `https://${GITHUB_API_HOST}${apiPath()}?per_page=${RELEASES_PER_PAGE}&page=2`)
  assert.equal(resumed.page, 2)
  assert.deepEqual(resumed.next, null)
  assert.equal(resumed.pagination, 'link-absent')
})

test('an asset cap and an unmappable entry both surface as truncation', async () => {
  const wide = releaseJson({
    tag_name: `v${NEXT_VERSION}`,
    assets: Array.from({ length: RELEASES_MAX_ASSETS + 5 }, (unused, index) => asset(`file-${index}.bin`)),
  })
  const transport = fakeTransport({ [`${GITHUB_API_HOST}${apiPath()}`]: apiJson([wide, { id: 2 }, releaseJson({ id: 3 })]) })
  const result = await listGitHubReleases(REPO, listingOptions(transport))
  assert.equal(result.truncated, true)
  assert.equal(result.releases.length, 2, 'the entry with no tag at all is dropped, not guessed at')
  assert.equal(result.releases[0].asset, null)
})

test('a rate limit is reported as a rate limit, never as an unreachable host', async () => {
  const spent = { 'x-ratelimit-remaining': '0', 'x-ratelimit-reset': String(Math.floor(Date.now() / 1000) + 120), 'retry-after': '120' }
  for (const status of [403, 429]) {
    const transport = fakeTransport({ [`${GITHUB_API_HOST}${apiPath()}`]: { status, headers: { ...spent }, body: Buffer.from('{"message":"API rate limit exceeded"}') } })
    await assert.rejects(
      listGitHubReleases(REPO, listingOptions(transport)),
      (error) => error.status === 503 && error.code === 'rate-limited',
      `status ${status}`,
    )
    assert.equal(transport.calls.length, 1, 'no automatic retry against a limit')
  }
  // A 403 that is not a rate limit stays an upstream error, and a 500 is not a 404.
  const forbidden = fakeTransport({ [`${GITHUB_API_HOST}${apiPath()}`]: { status: 403, headers: {}, body: Buffer.from('{}') } })
  await assert.rejects(listGitHubReleases(REPO, listingOptions(forbidden)),
    (error) => error.status === 502 && error.code === 'upstream-error')
  const broken = fakeTransport({ [`${GITHUB_API_HOST}${apiPath()}`]: { status: 500, headers: {}, body: Buffer.from('{}') } })
  await assert.rejects(listGitHubReleases(REPO, listingOptions(broken)),
    (error) => error.status === 502 && error.code === 'upstream-error')
  const gone = fakeTransport({ [`${GITHUB_API_HOST}${apiPath()}`]: { status: 404, headers: {}, body: Buffer.from('{}') } })
  await assert.rejects(listGitHubReleases(REPO, listingOptions(gone)),
    (error) => error.status === 404 && error.code === 'release-not-found')
  const moved = fakeTransport({ [`${GITHUB_API_HOST}${apiPath()}`]: { status: 301, headers: { location: 'https://api.github.com/repositories/1/releases' }, body: Buffer.alloc(0) } })
  await assert.rejects(listGitHubReleases(REPO, listingOptions(moved)),
    (error) => error.status === 502 && error.code === 'upstream-redirect', 'an API redirect is never followed')
  assert.equal(moved.calls.length, 1)
})

test('an unreadable or oversized API answer is refused instead of half-read', async () => {
  const junk = fakeTransport({ [`${GITHUB_API_HOST}${apiPath()}`]: { status: 200, headers: {}, body: Buffer.from('<html>rate limited</html>') } })
  await assert.rejects(listGitHubReleases(REPO, listingOptions(junk)),
    (error) => error.status === 422 && error.code === 'releases-malformed')
  const object = fakeTransport({ [`${GITHUB_API_HOST}${apiPath()}`]: apiJson({ message: 'Not Found' }) })
  await assert.rejects(listGitHubReleases(REPO, listingOptions(object)),
    (error) => error.status === 422 && error.code === 'releases-malformed')
  const oversized = fakeTransport({ [`${GITHUB_API_HOST}${apiPath()}`]: { status: 200, headers: {}, body: Buffer.alloc(RELEASES_API_MAX_BYTES + 1) } })
  await assert.rejects(listGitHubReleases(REPO, listingOptions(oversized)),
    (error) => error.status === 413 && error.code === 'releases-too-large', 'the API body cap is enforced after receipt too')
})

// ---------------------------------------------------------------------------
// 5. The preview: the exact versioned asset, verified before anything is staged
// ---------------------------------------------------------------------------

function releaseFixture(overrides = {}) {
  const archive = overrides.archive ?? archiveFor()
  const digest = sha256(archive)
  const sums = overrides.sums ?? sumsFor([[digest, releaseArchiveName(NEXT_VERSION)]])
  const assets = overrides.assets ?? [
    asset(releaseArchiveName(NEXT_VERSION), { digest: overrides.apiDigest === undefined ? digest : overrides.apiDigest, size: archive.length }),
    asset('SHA256SUMS.txt', { size: sums.length }),
  ]
  const routes = {
    [`${GITHUB_API_HOST}${tagPath()}`]: overrides.release === null
      ? { status: 404, headers: { ...RATE_HEADERS }, body: Buffer.from('{"message":"Not Found"}') }
      : apiJson(releaseJson({ assets, ...(overrides.release ?? {}) })),
    [`${GITHUB_API_HOST}${assetPath(REPO, `v${NEXT_VERSION}`, 'SHA256SUMS.txt')}`]: { status: 200, headers: {}, body: Buffer.from(sums) },
    [`${GITHUB_API_HOST}${assetPath(REPO, `v${NEXT_VERSION}`, releaseArchiveName(NEXT_VERSION))}`]: { status: 200, headers: {}, body: archive },
    ...overrides.extra,
  }
  for (const host of ['github.com', 'release-assets.githubusercontent.com']) {
    for (const key of Object.keys(routes)) {
      if (!key.startsWith(`${GITHUB_API_HOST}/repos/`)) {
        const path = key.slice(GITHUB_API_HOST.length)
        routes[host + path] = routes[key]
      }
    }
  }
  return { transport: fakeTransport(routes), archive, digest, sums }
}

async function previewWith(fixture, extra = {}) {
  const stagingDir = await mkdtemp(join(tmpdir(), 'dsh-model-usage-release-stage-'))
  const options = {
    policy: policy(),
    stagingDir,
    transport: fixture.transport.transport,
    resolveRecords: records,
    now: () => Date.parse('2026-12-01T12:00:00Z'),
    ...extra,
  }
  return { stagingDir, options }
}

test('a selected release yields a staged file: spec only after both digests agree', async () => {
  const fixture = releaseFixture()
  const { stagingDir, options } = await previewWith(fixture)
  try {
    const result = await previewGitHubRelease(REPO, `v${NEXT_VERSION}`, CURRENT_VERSION, options)
    const hosts = fixture.transport.calls.map((call) => new URL(call.href).hostname)
    assert.deepEqual(hosts, [GITHUB_API_HOST, 'github.com', 'github.com'], 'one API read, then the sidecar, then the archive')
    assert.deepEqual(fixture.transport.calls.map((call) => new URL(call.href).pathname), [
      tagPath(),
      assetPath(REPO, `v${NEXT_VERSION}`, 'SHA256SUMS.txt'),
      assetPath(REPO, `v${NEXT_VERSION}`, releaseArchiveName(NEXT_VERSION)),
    ], 'the archive is fetched at the address the tag names, not at a URL the page sent')
    assert.deepEqual(Object.keys(result).sort(), ['archive', 'digest', 'name', 'source', 'spec', 'version'])
    assert.equal(result.name, LOCAL_UPDATE_PACKAGE)
    assert.equal(result.version, NEXT_VERSION)
    assert.equal(result.source.kind, REPO_SOURCE_KIND)
    assert.deepEqual({ repo: result.source.repo, tag: result.source.tag, host: result.source.host },
      { repo: REPO, tag: `v${NEXT_VERSION}`, host: 'github.com' })
    assert.equal(result.digest.computed, result.archive.sha256)
    assert.equal(result.digest.sums, result.archive.sha256)
    assert.equal(result.digest.api, result.archive.sha256)
    assert.equal(result.digest.basis, 'sums+api')
    assert.match(result.spec, /^file:/)
    assert.equal(result.spec, `file:${join(stagingDir, `local-dsh-model-usage-${NEXT_VERSION}-${result.archive.sha256}.tgz`)}`)
    const info = await stat(result.spec.slice(5))
    assert.equal(info.size, fixture.archive.length, 'the spec points at the bytes this Host verified')
    assert.equal((await readdir(stagingDir)).length, 1, 'only the staged archive is left behind')
    assertNoNetwork('every byte came from the injected transport')
  } finally {
    await rm(stagingDir, { recursive: true, force: true })
  }
})

test('the sidecar is required: a release without one is refused before a byte moves', async () => {
  const fixture = releaseFixture({ assets: [asset(releaseArchiveName(NEXT_VERSION), { digest: 'ab'.repeat(32) })] })
  const { stagingDir, options } = await previewWith(fixture)
  try {
    await assert.rejects(previewGitHubRelease(REPO, `v${NEXT_VERSION}`, CURRENT_VERSION, options),
      (error) => error.status === 422 && error.code === 'sums-missing')
    assert.equal(fixture.transport.calls.length, 1, 'the refusal costs no download')
    assert.deepEqual(await readdir(stagingDir).catch(() => []), [], 'nothing is staged')
  } finally {
    await rm(stagingDir, { recursive: true, force: true })
  }
})

test('a digest that disagrees with either attestation stops the preview, and nothing is staged', async () => {
  const wrongSums = releaseFixture({ sums: sumsFor([['cd'.repeat(32), releaseArchiveName(NEXT_VERSION)]]) })
  let held = await previewWith(wrongSums)
  try {
    await assert.rejects(previewGitHubRelease(REPO, `v${NEXT_VERSION}`, CURRENT_VERSION, held.options),
      (error) => error.status === 422 && error.code === 'digest-mismatch', 'the sidecar governs')
    assert.deepEqual(await readdir(held.stagingDir).catch(() => []), [])
  } finally {
    await rm(held.stagingDir, { recursive: true, force: true })
  }
  const wrongApi = releaseFixture({ apiDigest: 'ef'.repeat(32) })
  held = await previewWith(wrongApi)
  try {
    await assert.rejects(previewGitHubRelease(REPO, `v${NEXT_VERSION}`, CURRENT_VERSION, held.options),
      (error) => error.status === 422 && error.code === 'digest-mismatch', 'GitHub published digest must agree too')
    assert.equal(wrongApi.transport.calls.length, 3, 'both files were read, then refused')
  } finally {
    await rm(held.stagingDir, { recursive: true, force: true })
  }
  const noEntry = releaseFixture({ sums: sumsFor([['ab'.repeat(32), 'some-other-file.tgz']]) })
  held = await previewWith(noEntry)
  try {
    await assert.rejects(previewGitHubRelease(REPO, `v${NEXT_VERSION}`, CURRENT_VERSION, held.options),
      (error) => error.status === 422 && error.code === 'sums-entry-missing')
  } finally {
    await rm(held.stagingDir, { recursive: true, force: true })
  }
  const malformed = releaseFixture({ sums: '\u0000binary' })
  held = await previewWith(malformed)
  try {
    await assert.rejects(previewGitHubRelease(REPO, `v${NEXT_VERSION}`, CURRENT_VERSION, held.options),
      (error) => error.status === 422 && error.code === 'sums-malformed')
  } finally {
    await rm(held.stagingDir, { recursive: true, force: true })
  }
  const huge = releaseFixture({ sums: 'ab'.repeat(32) + '  ' + releaseArchiveName(NEXT_VERSION) + '\n'.repeat(40000) })
  held = await previewWith(huge)
  try {
    await assert.rejects(previewGitHubRelease(REPO, `v${NEXT_VERSION}`, CURRENT_VERSION, held.options),
      (error) => error.status === 413 && error.code === 'sums-too-large')
  } finally {
    await rm(held.stagingDir, { recursive: true, force: true })
  }
})

test('the release object itself has to describe the asset this project publishes', async () => {
  const cases = [
    [{ assets: [asset('source-archive.zip'), asset('SHA256SUMS.txt')] }, 'no-tgz-asset'],
    [{ assets: [asset('local-dsh-model-usage-9.9.9.tgz'), asset('SHA256SUMS.txt')] }, 'asset-name-mismatch'],
    [{ assets: [asset(releaseArchiveName(NEXT_VERSION), { state: 'new' }), asset('SHA256SUMS.txt')] }, 'asset-state-not-uploaded'],
    [{ assets: [asset(releaseArchiveName(NEXT_VERSION)), asset('SHA256SUMS.txt', { url: 'https://evil.example/side/SHA256SUMS.txt' })] }, 'asset-url-mismatch'],
    [{ assets: [asset(releaseArchiveName(NEXT_VERSION), { url: `https://github.com/other/repo/releases/download/v${NEXT_VERSION}/${releaseArchiveName(NEXT_VERSION)}` }), asset('SHA256SUMS.txt')] }, 'asset-url-mismatch'],
  ]
  for (const [release, code] of cases) {
    const fixture = releaseFixture({ assets: release.assets })
    const { stagingDir, options } = await previewWith(fixture)
    try {
      await assert.rejects(previewGitHubRelease(REPO, `v${NEXT_VERSION}`, CURRENT_VERSION, options),
        (error) => error.status === 422 && error.code === code, code)
      assert.deepEqual(await readdir(stagingDir).catch(() => []), [], 'a refused release leaves no file')
    } finally {
      await rm(stagingDir, { recursive: true, force: true })
    }
  }
  // The API answering a different tag than asked is a refusal, not a substitution.
  const shifted = releaseFixture({ release: { tag_name: 'v9.9.9' } })
  const moved = await previewWith(shifted)
  try {
    await assert.rejects(previewGitHubRelease(REPO, `v${NEXT_VERSION}`, CURRENT_VERSION, moved.options),
      (error) => error.status === 422 && error.code === 'release-tag-mismatch')
  } finally {
    await rm(moved.stagingDir, { recursive: true, force: true })
  }
  const missing = releaseFixture({ release: null })
  const gone = await previewWith(missing)
  try {
    await assert.rejects(previewGitHubRelease(REPO, `v${NEXT_VERSION}`, CURRENT_VERSION, gone.options),
      (error) => error.status === 404 && error.code === 'release-not-found')
  } finally {
    await rm(gone.stagingDir, { recursive: true, force: true })
  }
})

test('the archive inside the release has to be this package at the tag version', async () => {
  let fixture = releaseFixture({ archive: archiveFor('9.9.9') })
  let held = await previewWith(fixture)
  try {
    await assert.rejects(previewGitHubRelease(REPO, `v${NEXT_VERSION}`, CURRENT_VERSION, held.options),
      (error) => error.status === 422 && error.code === 'version-mismatch', 'the tag is what the user confirmed')
    assert.deepEqual(await readdir(held.stagingDir).catch(() => []), [], 'a staged-but-refused archive is removed again')
  } finally {
    await rm(held.stagingDir, { recursive: true, force: true })
  }
  fixture = releaseFixture({ archive: archiveFor(NEXT_VERSION, JSON.stringify({ name: 'some-other-plugin', version: NEXT_VERSION, dsh: { bundle: { patch: './x.yml' } } })) })
  held = await previewWith(fixture)
  try {
    await assert.rejects(previewGitHubRelease(REPO, `v${NEXT_VERSION}`, CURRENT_VERSION, held.options),
      (error) => error.status === 422 && error.code === 'wrong-package')
  } finally {
    await rm(held.stagingDir, { recursive: true, force: true })
  }
  fixture = releaseFixture({ archive: archiveFor(NEXT_VERSION, JSON.stringify({ name: LOCAL_UPDATE_PACKAGE, version: NEXT_VERSION })) })
  held = await previewWith(fixture)
  try {
    await assert.rejects(previewGitHubRelease(REPO, `v${NEXT_VERSION}`, CURRENT_VERSION, held.options),
      (error) => error.status === 422 && error.code === 'not-bundle')
  } finally {
    await rm(held.stagingDir, { recursive: true, force: true })
  }
  // An older release stays unbuyable through this route, exactly like the local one.
  const olderTag = 'v0.1.0'
  const olderArchive = releaseArchiveName('0.1.0')
  const olderBytes = archiveFor('0.1.0')
  const olderTransport = fakeTransport({
    [`${GITHUB_API_HOST}${tagPath(REPO, olderTag)}`]: apiJson(releaseJson({
      tag_name: olderTag,
      assets: [
        asset(olderArchive, { digest: sha256(olderBytes), url: `https://github.com/${REPO}/releases/download/${olderTag}/${olderArchive}` }),
        asset('SHA256SUMS.txt', { url: `https://github.com/${REPO}/releases/download/${olderTag}/SHA256SUMS.txt` }),
      ],
    })),
  })
  held = await previewWith(fixture)
  try {
    await assert.rejects(previewGitHubRelease(REPO, olderTag, CURRENT_VERSION, {
      ...held.options, transport: olderTransport.transport,
    }), (error) => error.status === 422 && error.code === 'not-newer')
    assert.equal(olderTransport.calls.length, 1, 'the version rule is checked before any download')
  } finally {
    await rm(held.stagingDir, { recursive: true, force: true })
  }
})

test('one repository row can never reach another repository asset', async () => {
  const transport = fakeTransport({})
  const stagingDir = await mkdtemp(join(tmpdir(), 'dsh-model-usage-release-iso-'))
  try {
    await assert.rejects(previewGitHubRelease('someone-else/dsh-model-usage', `v${NEXT_VERSION}`, CURRENT_VERSION, {
      policy: policy(), stagingDir, transport: transport.transport, resolveRecords: records,
    }), (error) => error.status === 403 && error.code === 'repo-not-allowed')
    assert.equal(transport.calls.length, 0)
    // The archive preview route is gated the same way now: a foreign owner/repo
    // asset link is refused even though github.com itself is allow-listed.
    assert.throws(() => classifyRemoteUrl('https://github.com/someone-else/x/releases/download/v1/local-dsh-model-usage-1.0.0.tgz',
      { hosts: [...REMOTE_DEFAULT_HOSTS] }), (error) => error.status === 403 && error.code === 'repo-not-allowed')
    assert.doesNotThrow(() => classifyRemoteUrl('https://github.com/kliog/dsh-model-usage/releases/download/v1/local-dsh-model-usage-1.0.0.tgz',
      { hosts: [...REMOTE_DEFAULT_HOSTS] }))
    const widened = normalizeRemoteConfig({ remoteUpdateEnabled: true, remoteUpdateAllowedRepos: ['someone-else/dsh-model-usage'] }, {})
    assert.deepEqual(widened.repos, ['someone-else/dsh-model-usage'])
    assert.throws(() => classifyRemoteUrl('https://github.com/kliog/dsh-model-usage/releases/download/v1/local-dsh-model-usage-1.0.0.tgz',
      { hosts: widened.hosts, repos: widened.repos }), (error) => error.code === 'repo-not-allowed',
    'configuring a list substitutes it, it does not add to the default')
  } finally {
    await rm(stagingDir, { recursive: true, force: true })
  }
})

// ---------------------------------------------------------------------------
// 6. The measured redirect: github.com hands off to its asset store
// ---------------------------------------------------------------------------

test('the release asset redirect host is accepted, and an unknown one is not', async () => {
  const fixture = releaseFixture()
  const archivePath = assetPath(REPO, `v${NEXT_VERSION}`, releaseArchiveName(NEXT_VERSION))
  const hops = []
  const transport = async (request) => {
    const url = new URL(request.href)
    hops.push(url.hostname)
    if (url.hostname === 'github.com' && url.pathname === archivePath) {
      return { status: 302, headers: { location: `https://release-assets.githubusercontent.com${archivePath}?Expires=1&Signature=x` }, body: Buffer.alloc(0) }
    }
    if (url.hostname === 'release-assets.githubusercontent.com') return { status: 200, headers: {}, body: fixture.archive }
    if (url.pathname.endsWith('SHA256SUMS.txt')) return { status: 200, headers: {}, body: Buffer.from(fixture.sums) }
    return { status: 404, headers: {}, body: Buffer.alloc(0) }
  }
  const stagingDir = await mkdtemp(join(tmpdir(), 'dsh-model-usage-release-hop-'))
  try {
    // The API call still has to answer, so replay the fixture routes for it.
    const composed = async (request) => {
      const url = new URL(request.href)
      if (url.hostname === GITHUB_API_HOST && url.pathname === tagPath()) {
        return apiJson(releaseJson({ assets: [
          asset(releaseArchiveName(NEXT_VERSION), { digest: fixture.digest, size: fixture.archive.length }),
          asset('SHA256SUMS.txt', { size: fixture.sums.length }),
        ] }))
      }
      if (url.hostname === GITHUB_API_HOST) return { status: 404, headers: {}, body: Buffer.alloc(0) }
      return transport(request)
    }
    const result = await previewGitHubRelease(REPO, `v${NEXT_VERSION}`, CURRENT_VERSION, {
      policy: policy(), stagingDir, transport: composed, resolveRecords: records,
    })
    assert.deepEqual(hops, ['github.com', 'github.com', 'release-assets.githubusercontent.com'],
      'the sidecar and the archive both start at github.com and the archive lands on the store GitHub uses')
    assert.equal(result.source.host, 'github.com', 'the answer names the repository host, not the store')
    assert.equal(result.archive.sha256, fixture.digest)
    // A hop off the allow-list is refused, bounds intact.
    const hostile = async (request) => {
      const url = new URL(request.href)
      if (url.hostname === GITHUB_API_HOST && url.pathname === tagPath()) {
        return apiJson(releaseJson({ assets: [
          asset(releaseArchiveName(NEXT_VERSION), { digest: fixture.digest, size: fixture.archive.length }),
          asset('SHA256SUMS.txt', { size: fixture.sums.length }),
        ] }))
      }
      if (url.hostname === GITHUB_API_HOST) return { status: 404, headers: {}, body: Buffer.alloc(0) }
      if (url.pathname.endsWith('.tgz')) {
        return { status: 302, headers: { location: 'https://evil.example/hosted/file.tgz' }, body: Buffer.alloc(0) }
      }
      return { status: 200, headers: {}, body: Buffer.from(fixture.sums) }
    }
    const hostileDir = await mkdtemp(join(tmpdir(), 'dsh-model-usage-release-hostile-'))
    await assert.rejects(previewGitHubRelease(REPO, `v${NEXT_VERSION}`, CURRENT_VERSION, {
      policy: policy(), stagingDir: hostileDir, transport: hostile, resolveRecords: records,
    }), (error) => error.status === 400 && error.code === 'invalid-url', 'a redirect off the allow-list is no redirect at all')
    assert.deepEqual(await readdir(hostileDir).catch(() => []), [], 'and it leaves nothing behind')
    await rm(hostileDir, { recursive: true, force: true })
    assert.equal((await readdir(stagingDir)).length, 1, 'the earlier success is untouched by the later refusal')
  } finally {
    await rm(stagingDir, { recursive: true, force: true })
  }
})

// ---------------------------------------------------------------------------
// 7. The routes: fence first, off by default, POST only, one check in flight
// ---------------------------------------------------------------------------

test('both release routes put the owner fence, the method and the type first', async () => {
  // GitHub is reachable for exactly one caller: the admitted owner. A stranger is refused
  // with this plugin's 403 before the method check, before the content type, before the
  // remote switch, and above all before a single byte of body or a single socket.
  for (const { label, peer } of REFUSALS) {
    for (const path of [REMOTE_RELEASES_PATH, REMOTE_RELEASE_PREVIEW_PATH]) {
      const { ctx, dataDir } = await activated({ remoteUpdateEnabled: true }, peer)
      try {
        const denied = await call(ctx, path, { body: { repo: REPO } })
        assertFenceRefused(denied.res, `${label}: ${path}`)
        assert.equal(denied.req.reads, 0, `${label}: a refused POST reads no body`)
        assert.equal(denied.res.headers.get('Allow'), undefined, `${label}: refused before 405`)
        assertNoNetwork(`${label}: ${path} never reaches the transport`)
        for (const route of ctx.routes) assertRouteDeclaredProtected(route)
      } finally {
        await rm(dataDir, { recursive: true, force: true })
      }
    }
  }
  const { ctx, dataDir } = await activated({ remoteUpdateEnabled: true })
  try {
    for (const path of [REMOTE_RELEASES_PATH, REMOTE_RELEASE_PREVIEW_PATH]) {
      const wrong = await call(ctx, path, { method: 'GET', body: undefined })
      assert.equal(wrong.res.statusCode, 405, `${path} is POST only`)
      assert.equal(wrong.res.headers.get('Allow'), 'POST')
      assert.equal(wrong.res.body, undefined)
      const typed = await call(ctx, path, { body: { repo: REPO }, headers: { 'content-type': 'text/plain' } })
      assert.equal(typed.res.statusCode, 415)
      assert.equal(json(typed.res).error, 'unsupported-media-type')
    }
    assertNoNetwork('a refused method or type never reaches the transport')
  } finally {
    await rm(dataDir, { recursive: true, force: true })
  }
})

test('the remote switch stays the only brake: off means both routes refuse with no attempt', async () => {
  const { ctx, dataDir } = await activated({})
  try {
    for (const [path, body] of [[REMOTE_RELEASES_PATH, { repo: REPO }], [REMOTE_RELEASE_PREVIEW_PATH, { repo: REPO, tag: 'v9.9.9' }]]) {
      const { req, res } = await call(ctx, path, { body })
      assert.equal(res.statusCode, 503, path)
      assert.deepEqual(json(res), { error: 'remote-disabled', message: 'remote update preview is not enabled on this host' })
      assert.equal(req.reads, 0, 'the switch is read before the body')
    }
    const status = await call(ctx, '/api/dsh-model-usage/remote-update/status', { method: 'GET', body: undefined })
    assert.equal(json(status.res).reason, 'disabled')
    assert.equal(json(status.res).enabled, false)
    assertNoNetwork('disabled means no request of any kind')
  } finally {
    await rm(dataDir, { recursive: true, force: true })
  }
})

test('the bodies are exact objects: an extra key or a missing one is a refusal, not a hint', async () => {
  const { ctx, dataDir } = await activated({ remoteUpdateEnabled: true })
  try {
    const cases = [
      [REMOTE_RELEASES_PATH, {}, 'invalid-request'],
      [REMOTE_RELEASES_PATH, { repo: REPO, url: 'https://github.com/x/y.tgz' }, 'invalid-request'],
      [REMOTE_RELEASES_PATH, { path: '/tmp/x' }, 'invalid-request'],
      [REMOTE_RELEASES_PATH, { repo: 42 }, 'invalid-request'],
      [REMOTE_RELEASES_PATH, { repo: REPO, page: 'two' }, 'page-invalid'],
      [REMOTE_RELEASES_PATH, { repo: REPO, page: 0 }, 'page-invalid'],
      [REMOTE_RELEASES_PATH, { repo: REPO, page: RELEASES_MAX_PAGES + 1 }, 'page-invalid'],
      [REMOTE_RELEASES_PATH, { repo: 'someone-else/project' }, 'repo-not-allowed'],
      [REMOTE_RELEASES_PATH, { repo: 'not a slug' }, 'repo-invalid'],
      [REMOTE_RELEASE_PREVIEW_PATH, { repo: REPO }, 'invalid-request'],
      [REMOTE_RELEASE_PREVIEW_PATH, { repo: REPO, tag: 'v1.0.0', url: 'x' }, 'invalid-request'],
      [REMOTE_RELEASE_PREVIEW_PATH, { repo: REPO, tag: 'nightly' }, 'tag-name-not-semver'],
      [REMOTE_RELEASE_PREVIEW_PATH, { repo: REPO, tag: '../etc' }, 'tag-invalid'],
      [REMOTE_RELEASE_PREVIEW_PATH, { repo: REPO, tag: `v${NEXT_VERSION}`, path: '/tmp' }, 'invalid-request'],
      [REMOTE_RELEASES_PATH, '[1,2]', 'invalid-request'],
    ]
    for (const [path, body, code] of cases) {
      const { res } = await call(ctx, path, { body: typeof body === 'string' ? body : body })
      assert.equal(res.statusCode, code === 'repo-not-allowed' ? 403 : Number({ 'invalid-request': 400, 'page-invalid': 400, 'repo-invalid': 400, 'repo-not-allowed': 403, 'tag-name-not-semver': 400, 'tag-invalid': 400 }[code]), `${path} ${code}`)
      assert.equal(json(res).error, code, `${path} ${JSON.stringify(body)}`)
      assert.equal(typeof json(res).message, 'string')
      assert.equal(Object.hasOwn(json(res), 'url'), false, 'a refusal never echoes an address')
    }
    assertNoNetwork('every refusal above cost no request')
  } finally {
    await rm(dataDir, { recursive: true, force: true })
  }
})

test('one remote check is in flight at a time, and the second caller is told so plainly', async () => {
  const saved = https.get
  const inFlight = []
  https.get = (options, callback) => {
    const record = { options, callback, handlers: {} }
    inFlight.push(record)
    return {
      on: (event, handler) => { record.handlers[event] = handler },
      once: () => {},
      destroy: () => {},
      setTimeout: () => {},
      headersSent: false,
    }
  }
  const { ctx, dataDir } = await activated({ remoteUpdateEnabled: true })
  try {
    const first = call(ctx, REMOTE_RELEASES_PATH, { body: { repo: REPO } })
    for (let tick = 0; tick < 40 && inFlight.length === 0; tick += 1) {
      await new Promise((resolve) => setImmediate(resolve))
    }
    assert.equal(inFlight.length, 1, 'the real path opened exactly one socket for the listing')
    const second = await call(ctx, REMOTE_RELEASE_PREVIEW_PATH, { body: { repo: REPO, tag: `v${NEXT_VERSION}` } })
    assert.equal(second.res.statusCode, 409, 'the gate is shared across the remote routes')
    assert.deepEqual(json(second.res), { error: 'busy', message: 'another remote check is already running' })
    assert.equal(inFlight.length, 1, 'the refused caller opened no second socket')
    const record = inFlight[0]
    const complete = (entry) => entry.callback({
      headers: {},
      statusCode: 200,
      on: (event, handler) => {
        if (event === 'end') setImmediate(() => handler())
      },
    })
    complete(record)
    const { res } = await first
    assert.equal(res.statusCode, 422, 'the hung request now finishes as a malformed answer')
    assert.equal(json(res).error, 'releases-malformed')
    const third = call(ctx, REMOTE_RELEASES_PATH, { body: { repo: REPO } })
    for (let tick = 0; tick < 60 && inFlight.length < 2; tick += 1) {
      await new Promise((resolve) => setImmediate(resolve))
    }
    assert.equal(inFlight.length, 2, 'the gate released, so the next explicit check opens its own socket')
    complete(inFlight[1])
    const thirdDone = await third
    assert.equal(thirdDone.res.statusCode, 422, 'and it is answered, not refused as busy')
  } finally {
    https.get = saved
    await rm(dataDir, { recursive: true, force: true })
  }
})

test('the capability route reports an empty target list instead of falling back', async () => {
  const { ctx, dataDir } = await activated({ remoteUpdateEnabled: true, remoteUpdateAllowedRepos: ['evil/*/x'] })
  try {
    const { res } = await call(ctx, '/api/dsh-model-usage/remote-update/status', { method: 'GET', body: undefined })
    const body = json(res)
    assert.equal(body.enabled, false)
    assert.equal(body.reason, 'no-repos')
    assert.deepEqual(body.repos, [])
    assert.equal(body.releaseLimits.maxPages, RELEASES_MAX_PAGES)
    assert.equal(body.releaseLimits.perPage, RELEASES_PER_PAGE)
    const listing = await call(ctx, REMOTE_RELEASES_PATH, { body: { repo: REPO } })
    assert.equal(listing.res.statusCode, 403, 'no target means no listing')
    assert.equal(json(listing.res).error, 'repo-not-allowed')
    assertNoNetwork()
  } finally {
    await rm(dataDir, { recursive: true, force: true })
  }
})

// ---------------------------------------------------------------------------
// 8. Capability audit: the release surface adds no power to the host
// ---------------------------------------------------------------------------

test('the host still has one outbound call site and no new capability', () => {
  const source = readFileSync(new URL('../../src/host/index.js', import.meta.url), 'utf8')
  const code = source.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/[^\n]*/g, '')
  assert.equal((code.match(/https\.get\(/g) ?? []).length, 1, 'exactly one socket call site, shared by all three remote routes')
  for (const banned of ['fetch(', 'http.get(', 'http.request(', 'child_process', 'execSync(', 'spawnSync(',
    'execFile(', 'spawn(', 'eval(', 'new Function', 'pluginManager', 'installBundle', 'Authorization', 'token']) {
    assert.equal(code.includes(banned), false, `host source must not contain ${banned}`)
  }
  const applyBody = code.slice(code.indexOf('export async function apply'))
  assert.equal(applyBody.includes('transport'), false, 'no production route accepts a socket override')
  assert.equal((source.match(/api\.github\.com/g) ?? []).length >= 1, true, 'the API host is a named constant, not a request input')
  assert.equal(/process\.env\.(GITHUB_TOKEN|GH_TOKEN)/.test(source), false, 'no GitHub credential is read')
  assert.equal(code.includes('authToken'), false)
  // The listing path is composed, never parsed from a caller.
  assert.equal(/composeApiHref\(/.test(code), true)
  assert.equal(code.includes('classifyRemoteUrl(rawUrl'), true, 'the archive route still validates the pasted address')
})

test('nothing about the release surface installs, writes outside staging, or restarts', async () => {
  const fixture = releaseFixture()
  const stagingDir = await mkdtemp(join(tmpdir(), 'dsh-model-usage-release-quiet-'))
  try {
    const before = await readdir(stagingDir)
    const result = await previewGitHubRelease(REPO, `v${NEXT_VERSION}`, CURRENT_VERSION, {
      policy: policy(), stagingDir, transport: fixture.transport.transport, resolveRecords: records,
    })
    const after = await readdir(stagingDir)
    assert.deepEqual(after, [...before, `local-dsh-model-usage-${NEXT_VERSION}-${result.archive.sha256}.tgz`],
      'exactly one file appears, in this plugin staging directory only')
    const info = await stat(join(stagingDir, after[0]))
    assert.equal((info.mode & 0o777).toString(8), '600', 'the staged archive is private')
    assert.equal(result.source.kind, REPO_SOURCE_KIND)
  } finally {
    await rm(stagingDir, { recursive: true, force: true })
  }
})

test('an operator digest pin binds the repository route exactly as it binds the archive route', async () => {
  const fixture = releaseFixture()
  let held = await previewWith(fixture, { policy: normalizeRemoteConfig({
    remoteUpdateEnabled: true, remoteUpdatePins: { [NEXT_VERSION]: fixture.digest },
  }, {}) })
  try {
    const result = await previewGitHubRelease(REPO, `v${NEXT_VERSION}`, CURRENT_VERSION, held.options)
    assert.equal(result.archive.sha256, fixture.digest, 'a matching pin lets the verified archive through')
  } finally {
    await rm(held.stagingDir, { recursive: true, force: true })
  }
  // Disagreement with the published API digest is caught before a single byte moves.
  const apiPin = releaseFixture()
  held = await previewWith(apiPin, { policy: normalizeRemoteConfig({
    remoteUpdateEnabled: true, remoteUpdatePins: { [NEXT_VERSION]: 'ee'.repeat(32) },
  }, {}) })
  try {
    await assert.rejects(previewGitHubRelease(REPO, `v${NEXT_VERSION}`, CURRENT_VERSION, held.options),
      (error) => error.status === 422 && error.code === 'digest-mismatch')
    assert.equal(apiPin.transport.calls.length, 1, 'the API answer alone was enough to refuse')
    assert.deepEqual(await readdir(held.stagingDir).catch(() => []), [])
  } finally {
    await rm(held.stagingDir, { recursive: true, force: true })
  }
  // With no published digest the sidecar is the next attestation the pin is checked
  // against, so the archive is still never downloaded for a version known to be wrong.
  const sumsPin = releaseFixture({ apiDigest: null })
  held = await previewWith(sumsPin, { policy: normalizeRemoteConfig({
    remoteUpdateEnabled: true, remoteUpdatePins: { [NEXT_VERSION]: 'ee'.repeat(32) },
  }, {}) })
  try {
    await assert.rejects(previewGitHubRelease(REPO, `v${NEXT_VERSION}`, CURRENT_VERSION, held.options),
      (error) => error.status === 422 && error.code === 'digest-mismatch')
    assert.deepEqual(sumsPin.transport.calls.map((call) => new URL(call.href).hostname),
      [GITHUB_API_HOST, 'github.com'], 'refused on the sidecar, before the archive request')
  } finally {
    await rm(held.stagingDir, { recursive: true, force: true })
  }
  // A pin for another version never blocks this one.
  held = await previewWith(releaseFixture(), { policy: normalizeRemoteConfig({
    remoteUpdateEnabled: true, remoteUpdatePins: { '9.9.9': 'ee'.repeat(32) },
  }, {}) })
  try {
    const result = await previewGitHubRelease(REPO, `v${NEXT_VERSION}`, CURRENT_VERSION, held.options)
    assert.equal(result.version, NEXT_VERSION)
  } finally {
    await rm(held.stagingDir, { recursive: true, force: true })
  }
})

test('a redirect cannot cross into an unlisted repository, and an archive failure follows a fetched sidecar', async () => {
  const fixture = releaseFixture()
  const archiveName = releaseArchiveName(NEXT_VERSION)
  const otherArchive = assetPath('someone-else/dsh-model-usage', `v${NEXT_VERSION}`, archiveName)
  const hops = []
  const hops2 = []
  const crossHost = async (request) => {
    const url = new URL(request.href)
    hops.push(url.hostname + url.pathname)
    if (url.hostname === GITHUB_API_HOST && url.pathname === tagPath()) {
      return apiJson(releaseJson({ assets: [
        asset(archiveName, { digest: fixture.digest, size: fixture.archive.length }),
        asset('SHA256SUMS.txt', { size: fixture.sums.length }),
      ] }))
    }
    if (url.pathname.endsWith('SHA256SUMS.txt')) return { status: 200, headers: {}, body: Buffer.from(fixture.sums) }
    if (url.pathname === assetPath(REPO, `v${NEXT_VERSION}`, archiveName)) {
      return { status: 302, headers: { location: `https://github.com${otherArchive}` }, body: Buffer.alloc(0) }
    }
    return { status: 404, headers: {}, body: Buffer.alloc(0) }
  }
  const stagingDir = await mkdtemp(join(tmpdir(), 'dsh-model-usage-release-cross-'))
  try {
    await assert.rejects(previewGitHubRelease(REPO, `v${NEXT_VERSION}`, CURRENT_VERSION, {
      policy: policy(), stagingDir, transport: crossHost, resolveRecords: records,
    }), (error) => error.status === 403 && error.code === 'repo-not-allowed')
    assert.equal(hops.length, 3, 'API read, sidecar, then the listed archive: the refusal is mid-redirect, not pre-request')
    assert.ok(hops.every((hop) => !hop.includes('someone-else')), 'the unlisted repository was never contacted')
    assert.deepEqual(await readdir(stagingDir).catch(() => []), [], 'nothing is staged by a mid-chain refusal')
    // And a failure on the archive step arrives after the sidecar was already read,
    // so a copy line claiming "nothing was downloaded" would be wrong.
    const afterSums = async (request) => {
      const url = new URL(request.href)
      hops2.push(url.hostname + url.pathname)
      if (url.hostname === GITHUB_API_HOST && url.pathname === tagPath()) {
        return apiJson(releaseJson({ assets: [
          asset(archiveName, { digest: fixture.digest, size: fixture.archive.length }),
          asset('SHA256SUMS.txt', { size: fixture.sums.length }),
        ] }))
      }
      if (url.pathname.endsWith('SHA256SUMS.txt')) return { status: 200, headers: {}, body: Buffer.from(fixture.sums) }
      return { status: 503, headers: {}, body: Buffer.alloc(0) }
    }
    await assert.rejects(previewGitHubRelease(REPO, `v${NEXT_VERSION}`, CURRENT_VERSION, {
      policy: policy(), stagingDir, transport: afterSums, resolveRecords: records,
    }), (error) => error.status === 502 && error.code === 'remote-unreachable')
    assert.equal(hops.filter((hop) => hop.endsWith('SHA256SUMS.txt')).length, 1,
      'the sidecar was transferred before the archive failed')
    assert.equal(hops2.filter((hop) => hop.endsWith('SHA256SUMS.txt')).length, 1,
      'that sidecar read happened in this second scenario')
    assert.deepEqual(await readdir(stagingDir).catch(() => []), [], 'but nothing was staged or written')
  } finally {
    await rm(stagingDir, { recursive: true, force: true })
  }
})
