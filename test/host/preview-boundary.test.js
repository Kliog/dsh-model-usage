/**
 * The 0.2.11 public-candidate preview boundary.
 *
 * A direct `POST /api/dsh-model-usage/local-update/preview` may name only an archive this
 * host could itself have listed: inside one of ITS OWN allowed artifact roots, exactly one
 * `v<semver>` directory deep, under the exact file name for that version, and verified
 * against that version directory's `SHA256SUMS.txt`. Before this rule the route accepted
 * any absolute path the caller could name, which made it a filesystem-read primitive
 * beside the (already explicit-only) listing.
 *
 * These tests also pin what must NOT move: the syntax gate still runs first, a
 * `400`/`403`/`404` refusal costs no archive read (the `422` sums/digest answers do — a digest
 * can only be compared over bytes that were read, which two of the tests below pin rather than
 * pretend otherwise), the listing behaviour is unchanged, and the remote staging path
 * is untouched. All fixtures are synthetic, inside a temporary directory.
 *
 * Two 403s live here and must stay distinguishable: the boundary refuses a PATH
 * (`path-not-allowed`) and the owner fence refuses a CALLER (`forbidden`). Trust is proven the
 * 0.2.14 way — the route declares `auth: 'required'`, the carrier hands over the admitted
 * owner Peer, and a caller that is not the owner never reaches the boundary at all.
 *
 * @module dsh-model-usage/test/host/preview-boundary
 */

import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { chmodSync, readFileSync, readdirSync, rmSync } from 'node:fs'
import { gzipSync } from 'node:zlib'
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { test } from 'node:test'

import {
  ARTIFACT_ROOT_ENV,
  LOCAL_UPDATE_LATEST_PATH,
  LOCAL_UPDATE_PACKAGE,
  LOCAL_UPDATE_PREVIEW_PATH,
  LOCAL_UPDATE_METADATA_PATH,
  LOCAL_UPDATE_VERSIONS_PATH,
  apply,
  classifyPreviewLocation,
} from '../../src/host/index.js'

import { OWNER_PEER, REFUSALS, RouteFakeCtx, assertFenceRefused, assertRouteDeclaredProtected, peerOf } from './route-harness.js'

const CURRENT_VERSION = JSON.parse(readFileSync(new URL('../../package.json', import.meta.url), 'utf8')).version
const [maj, min, pat] = CURRENT_VERSION.split('.').map(Number)
const NEXT_VERSION = `${maj}.${min}.${pat + 1}`
const ARCHIVE_NAME = (version) => `local-dsh-model-usage-${version}.tgz`

// ---------------------------------------------------------------------------
// Route-level harness
// ---------------------------------------------------------------------------

// The shared 0.2.14 carrier adapter: a Peer in, no authentication service for the route to
// consult, and the installer kept as a tripwire. FakeRes stays local because the 405
// assertions read lowercased header names.
const FakeCtx = class extends RouteFakeCtx {
  constructor(options = {}) {
    super({ tripwires: { pluginManager: 'preview must never touch pluginManager' }, ...options })
  }
}

class FakeRes {
  constructor() { this.statusCode = 200; this.headers = new Map(); this.body = undefined; this.ended = false }

  setHeader(name, value) { this.headers.set(String(name).toLowerCase(), value) }

  end(payload) {
    this.body = payload
    this.ended = true
  }
}

class FakeReq {
  constructor({ method = 'POST', url = LOCAL_UPDATE_PREVIEW_PATH, body = '', headers = {} } = {}) {
    this.method = method
    this.url = url
    this.headers = { 'content-type': 'application/json', ...headers }
    this.body = body
    this.opened = []
  }

  async *[Symbol.asyncIterator]() {
    if (this.body !== '') yield Buffer.from(typeof this.body === 'string' ? this.body : JSON.stringify(this.body))
  }
}

const routeFor = (ctx, path) => {
  const route = ctx.routes.find(candidate => candidate.path === path)
  assert.ok(route !== undefined, `route ${path} not registered`)
  return route
}

const json = (res) => JSON.parse(res.body)

/** Synthetic archive bytes for a manifest override set. */
function archiveBytes(manifestOverrides = {}) {
  const manifest = JSON.stringify({
    name: LOCAL_UPDATE_PACKAGE,
    version: NEXT_VERSION,
    dsh: { bundle: { patch: './cordis.patch.yml' } },
    ...manifestOverrides,
  })
  const bytes = Buffer.from(manifest)
  const header = Buffer.alloc(512)
  header.write('package/package.json', 0, 100, 'utf8')
  header.write('0000644\0', 100, 8, 'ascii')
  header.write(bytes.length.toString(8).padStart(11, '0') + '\0', 124, 12, 'ascii')
  header.write('        ', 148, 8, 'ascii')
  header.write('0', 156, 1, 'ascii')
  header.write('ustar\0', 257, 6, 'ascii')
  header.write('00', 263, 2, 'ascii')
  let sum = 0
  for (const byte of header) sum += byte
  header.write(sum.toString(8).padStart(6, '0') + '\0 ', 148, 8, 'ascii')
  const padding = Buffer.alloc((512 - (bytes.length % 512)) % 512)
  return gzipSync(Buffer.concat([header, bytes, padding, Buffer.alloc(1024)]))
}

/** One activated host whose allowed root is `root`; restores the env afterwards. */
async function hostWithRoot(root, config = {}, { peer = OWNER_PEER } = {}) {
  const dataDir = await mkdtemp(join(tmpdir(), 'dsh-model-usage-boundary-data-'))
  const previous = process.env[ARTIFACT_ROOT_ENV]
  process.env[ARTIFACT_ROOT_ENV] = root
  const ctx = new FakeCtx({ peer })
  await apply(ctx, { dataDir, ...config })
  const restore = async () => {
    if (previous === undefined) delete process.env[ARTIFACT_ROOT_ENV]
    else process.env[ARTIFACT_ROOT_ENV] = previous
    for (const effect of ctx.effects) effect.disposer?.()
    await rm(dataDir, { recursive: true, force: true })
  }
  return { ctx, restore }
}

async function post(ctx, path) {
  const req = new FakeReq({ body: { path } })
  const res = new FakeRes()
  await ctx.dispatch(LOCAL_UPDATE_PREVIEW_PATH, req, res)
  return res
}

/**
 * Place an archive at an arbitrary location under `root`, optionally with a
 * SHA256SUMS.txt recording `digestMode` for it.
 */
async function stage(root, relativeDir, fileName, { digestMode = 'good', bytes = null } = {}) {
  const directory = join(root, relativeDir)
  await mkdir(directory, { recursive: true })
  const path = join(directory, fileName)
  const content = bytes ?? archiveBytes()
  await writeFile(path, content)
  const digest = createHash('sha256').update(content).digest('hex')
  if (digestMode === 'good') await writeFile(join(directory, 'SHA256SUMS.txt'), `${digest}  ${fileName}\n`)
  else if (digestMode === 'wrong') await writeFile(join(directory, 'SHA256SUMS.txt'), `${'0'.repeat(64)}  ${fileName}\n`)
  else if (digestMode === 'no-entry') await writeFile(join(directory, 'SHA256SUMS.txt'), `${digest}  something-else-1.0.0.tgz\n`)
  else if (digestMode === 'empty') await writeFile(join(directory, 'SHA256SUMS.txt'), '')
  // 'absent' writes no sidecar at all.
  return path
}

// ---------------------------------------------------------------------------
// 1. The location rule is pure path arithmetic — unit-testable without a filesystem.
// ---------------------------------------------------------------------------

test('classifyPreviewLocation accepts only root/v<semver>/local-dsh-model-usage-<same semver>.tgz', () => {
  const root = join(tmpdir(), 'dshmu-root')
  const permitted = [{ path: root, origin: 'env' }]
  const ok = classifyPreviewLocation(join(root, `v${NEXT_VERSION}`, ARCHIVE_NAME(NEXT_VERSION)), permitted)
  assert.equal(ok.ok, true)
  assert.equal(ok.version, NEXT_VERSION)
  assert.equal(ok.fileName, ARCHIVE_NAME(NEXT_VERSION))
  assert.equal(ok.sumsPath, join(root, `v${NEXT_VERSION}`, 'SHA256SUMS.txt'))

  const rejected = [
    // loose archive directly in the root: no version directory at all
    join(root, ARCHIVE_NAME(NEXT_VERSION)),
    // one level too deep
    join(root, `v${NEXT_VERSION}`, 'nested', ARCHIVE_NAME(NEXT_VERSION)),
    // a directory name that is not `v<strict SemVer>`
    join(root, 'v0.3', ARCHIVE_NAME(NEXT_VERSION)),
    join(root, `v${NEXT_VERSION}-old`, ARCHIVE_NAME(NEXT_VERSION)),
    // file version disagrees with its directory version
    join(root, `v${NEXT_VERSION}`, ARCHIVE_NAME(`${maj}.${min}.${pat + 9}`)),
    // a foreign package name
    join(root, `v${NEXT_VERSION}`, `local-other-plugin-${NEXT_VERSION}.tgz`),
    // a different compression spelling: the listing never produces it
    join(root, `v${NEXT_VERSION}`, `local-dsh-model-usage-${NEXT_VERSION}.tar.gz`),
    // outside the root: a sibling whose name merely shares the root's prefix
    join(tmpdir(), 'dshmu-rootX', `v${NEXT_VERSION}`, ARCHIVE_NAME(NEXT_VERSION)),
    // outside the root through a .. hop that lands back inside a similar path
    join(root, 'elsewhere', '..', '..', 'dshmu-other', ARCHIVE_NAME(NEXT_VERSION)),
    // the root itself
    root,
  ]
  for (const path of rejected) {
    const decision = classifyPreviewLocation(path, permitted)
    assert.equal(decision.ok, false, `must refuse ${path}`)
    assert.equal(decision.code, 'path-not-allowed')
  }
})

test('classifyPreviewLocation tolerates the harmless spellings of one directory', () => {
  const root = join(tmpdir(), 'dshmu-root')
  const archive = ARCHIVE_NAME(NEXT_VERSION)
  // A trailing separator on the root is the same directory.
  assert.equal(classifyPreviewLocation(join(root, `v${NEXT_VERSION}`, archive), [{ path: `${root}/` }]).ok, true)
  // A `.` segment resolves away before the comparison.
  assert.equal(classifyPreviewLocation(resolve(join(root, '.', `v${NEXT_VERSION}`, archive)), [{ path: root }]).ok, true)
  assert.equal(classifyPreviewLocation(join(root, `v${NEXT_VERSION}`, archive), []).ok, false)
  assert.equal(classifyPreviewLocation(join(root, `v${NEXT_VERSION}`, archive), null).ok, false)
  assert.equal(classifyPreviewLocation(`relative/${archive}`, [{ path: root }]).ok, false)
})

// ---------------------------------------------------------------------------
// 2. The route enforces it, in this order, and refuses cheaply.
// ---------------------------------------------------------------------------

test('the route previews a compliant, checksummed archive in an allowed root', async () => {
  const root = await mkdtemp(join(tmpdir(), 'dshmu-boundary-'))
  try {
    const { ctx, restore } = await hostWithRoot(root)
    const path = await stage(root, `v${NEXT_VERSION}`, ARCHIVE_NAME(NEXT_VERSION))
    const res = await post(ctx, path)
    assert.equal(res.statusCode, 200, String(res.body))
    assert.deepEqual(json(res), { spec: `file:${path}`, name: LOCAL_UPDATE_PACKAGE, version: NEXT_VERSION })
    await restore()
  } finally {
    await rm(root, { recursive: true, force: true })
  }
})

test('an archive outside every allowed root is refused before it is opened', async () => {
  const root = await mkdtemp(join(tmpdir(), 'dshmu-boundary-'))
  const elsewhere = await mkdtemp(join(tmpdir(), 'dshmu-elsewhere-'))
  try {
    const { ctx, restore } = await hostWithRoot(root)
    // Content that WOULD fail archive parsing: reaching the parser would answer
    // invalid-archive, so 403 here proves the refusal costs no read.
    const path = join(elsewhere, ARCHIVE_NAME(NEXT_VERSION))
    await writeFile(path, Buffer.from('not gzip at all'))
    const res = await post(ctx, path)
    assert.equal(res.statusCode, 403)
    assert.equal(json(res).error, 'path-not-allowed')
    assert.equal(String(json(res).message).includes(path), false, 'a refusal must not echo the requested path')
    await restore()
  } finally {
    await rm(root, { recursive: true, force: true })
    await rm(elsewhere, { recursive: true, force: true })
  }
})

test('a loose or badly layered archive inside the root is refused, not discovered', async () => {
  const root = await mkdtemp(join(tmpdir(), 'dshmu-boundary-'))
  try {
    const { ctx, restore } = await hostWithRoot(root)
    const loose = await stage(root, '.', ARCHIVE_NAME(NEXT_VERSION))
    assert.equal((await post(ctx, loose)).statusCode, 403)
    const deep = await stage(root, join(`v${NEXT_VERSION}`, 'nested'), ARCHIVE_NAME(NEXT_VERSION))
    assert.equal((await post(ctx, deep)).statusCode, 403)
    const stale = await stage(root, 'v0.3.0-old', ARCHIVE_NAME('0.3.0'))
    assert.equal((await post(ctx, stale)).statusCode, 403)
    await restore()
  } finally {
    await rm(root, { recursive: true, force: true })
  }
})

test('SHA256SUMS.txt is required and authoritative', async () => {
  const root = await mkdtemp(join(tmpdir(), 'dshmu-boundary-'))
  try {
    const { ctx, restore } = await hostWithRoot(root)
    const versionDir = `v${NEXT_VERSION}`

    let path = await stage(root, versionDir, ARCHIVE_NAME(NEXT_VERSION), { digestMode: 'absent' })
    let res = await post(ctx, path)
    assert.equal(res.statusCode, 422, 'no sidecar means nothing was ever verified')
    assert.equal(json(res).error, 'sums-missing')

    path = await stage(root, versionDir, ARCHIVE_NAME(NEXT_VERSION), { digestMode: 'empty' })
    res = await post(ctx, path)
    assert.equal(res.statusCode, 422)
    assert.equal(json(res).error, 'sums-missing', 'an empty sidecar is not a usable manifest')

    path = await stage(root, versionDir, ARCHIVE_NAME(NEXT_VERSION), { digestMode: 'no-entry' })
    res = await post(ctx, path)
    assert.equal(res.statusCode, 422)
    assert.equal(json(res).error, 'digest-mismatch', 'no entry for this file is not a verification')

    path = await stage(root, versionDir, ARCHIVE_NAME(NEXT_VERSION), { digestMode: 'wrong' })
    res = await post(ctx, path)
    assert.equal(res.statusCode, 422)
    assert.equal(json(res).error, 'digest-mismatch')

    // And the good case again, to prove the same directory only needed a matching line.
    path = await stage(root, versionDir, ARCHIVE_NAME(NEXT_VERSION), { digestMode: 'good' })
    res = await post(ctx, path)
    assert.equal(res.statusCode, 200, String(res.body))
    await restore()
  } finally {
    await rm(root, { recursive: true, force: true })
  }
})

test('a tampered archive keeps failing the sidecar even when the layout is perfect', async () => {
  const root = await mkdtemp(join(tmpdir(), 'dshmu-boundary-'))
  try {
    const { ctx, restore } = await hostWithRoot(root)
    const path = await stage(root, `v${NEXT_VERSION}`, ARCHIVE_NAME(NEXT_VERSION))
    assert.equal((await post(ctx, path)).statusCode, 200)
    // Replace the bytes without touching SHA256SUMS.txt: the published digest wins.
    await writeFile(path, archiveBytes({ version: '9.9.9' }))
    const res = await post(ctx, path)
    assert.equal(res.statusCode, 422)
    assert.equal(json(res).error, 'digest-mismatch')
    await restore()
  } finally {
    await rm(root, { recursive: true, force: true })
  }
})

test('with no configured root an arbitrary temp path is still refused', async () => {
  const stray = await mkdtemp(join(tmpdir(), 'dshmu-stray-'))
  try {
    const dataDir = await mkdtemp(join(tmpdir(), 'dshmu-boundary-data-'))
    const previous = process.env[ARTIFACT_ROOT_ENV]
    delete process.env[ARTIFACT_ROOT_ENV]
    const ctx = new FakeCtx()
    await apply(ctx, { dataDir })
    const path = join(stray, ARCHIVE_NAME(NEXT_VERSION))
    await writeFile(path, archiveBytes())
    const res = await post(ctx, path)
    if (previous !== undefined) process.env[ARTIFACT_ROOT_ENV] = previous
    for (const effect of ctx.effects) effect.disposer?.()
    await rm(dataDir, { recursive: true, force: true })
    assert.equal(res.statusCode, 403, 'no root means nothing is previewable, never a fallback read')
    assert.equal(json(res).error, 'path-not-allowed')
  } finally {
    await rm(stray, { recursive: true, force: true })
  }
})

test('the boundary adds no listing: a refusal reads no directory entry', async () => {
  const root = await mkdtemp(join(tmpdir(), 'dshmu-boundary-'))
  try {
    const { ctx, restore } = await hostWithRoot(root)
    // The named path is inside an allowed root's NAME space but not in the layout, so the
    // only way to answer it would be to browse. The answer must be a refusal, and the
    // sibling archive that WOULD preview must stay untouched and unmentioned.
    await stage(root, `v${NEXT_VERSION}`, ARCHIVE_NAME(NEXT_VERSION))
    const res = await post(ctx, join(root, `v${NEXT_VERSION}`, 'local-dsh-model-usage-7.7.7.tgz'))
    assert.equal(res.statusCode, 403)
    assert.equal(json(res).error, 'path-not-allowed')
    assert.equal(String(json(res).message).includes(root), false, 'the root path is never echoed back')
    await restore()
  } finally {
    await rm(root, { recursive: true, force: true })
  }
})

test('a listed archive previews exactly as before: listing and preview agree', async () => {
  const root = await mkdtemp(join(tmpdir(), 'dshmu-boundary-'))
  try {
    const { ctx, restore } = await hostWithRoot(root)
    const path = await stage(root, `v${NEXT_VERSION}`, ARCHIVE_NAME(NEXT_VERSION))
    const req = new FakeReq({ method: 'GET', url: `${LOCAL_UPDATE_VERSIONS_PATH}?dir=${encodeURIComponent(root)}` })
    const res = new FakeRes()
    await ctx.dispatch(LOCAL_UPDATE_VERSIONS_PATH, req, res)
    assert.equal(res.statusCode, 200, String(res.body))
    const listed = json(res)
    assert.equal(listed.versions.some(entry => entry.path === path), true, 'the listing must offer that path')
    const preview = await post(ctx, path)
    assert.equal(preview.statusCode, 200, String(preview.body))
    await restore()
  } finally {
    await rm(root, { recursive: true, force: true })
  }
})

test('the retired route and the other routes are untouched by the boundary', async () => {
  const root = await mkdtemp(join(tmpdir(), 'dshmu-boundary-'))
  try {
    const { ctx, restore } = await hostWithRoot(root)
    const retired = new FakeReq({ method: 'GET', url: '/api/dsh-model-usage/local-update/latest' })
    const retiredRes = new FakeRes()
    await ctx.dispatch(LOCAL_UPDATE_LATEST_PATH, retired, retiredRes)
    assert.equal(retiredRes.statusCode, 410)
    const badMethod = new FakeReq({ method: 'GET', body: { path: join(root, ARCHIVE_NAME(NEXT_VERSION)) } })
    const methodRes = new FakeRes()
    await ctx.dispatch(LOCAL_UPDATE_PREVIEW_PATH, badMethod, methodRes)
    assert.equal(methodRes.statusCode, 405)
    assert.equal(methodRes.headers.get('allow'), 'POST')
    await restore()
    // A stranger of the same host gets neither 405 nor 403 `path-not-allowed` nor 410: only
    // the fence, and never a word about the root.
    const stranger = new FakeCtx({ peer: peerOf('remote') })
    const strangerData = await mkdtemp(join(tmpdir(), 'dshmu-boundary-stranger-'))
    await apply(stranger, { dataDir: strangerData })
    const strangerRes = await post(stranger, join(root, ARCHIVE_NAME(NEXT_VERSION)))
    assertFenceRefused(strangerRes, 'remote principal: preview')
    assert.equal(String(strangerRes.body).includes(root), false, 'the fence echoes no host path')
    for (const route of stranger.routes) assertRouteDeclaredProtected(route)
    for (const effect of stranger.effects) effect.disposer?.()
    await rm(strangerData, { recursive: true, force: true })
  } finally {
    await rm(root, { recursive: true, force: true })
  }
})

test('every local route refuses a non-owner before it touches the boundary', async () => {
  const root = await mkdtemp(join(tmpdir(), 'dshmu-boundary-'))
  try {
    await stage(root, `v${NEXT_VERSION}`, ARCHIVE_NAME(NEXT_VERSION))
    const archive = join(root, ARCHIVE_NAME(NEXT_VERSION))
    for (const { label, peer } of REFUSALS) {
      const { ctx, restore } = await hostWithRoot(root, {}, { peer })
      const probes = [
        { path: LOCAL_UPDATE_PREVIEW_PATH, req: new FakeReq({ body: { path: archive } }) },
        { path: LOCAL_UPDATE_VERSIONS_PATH, req: new FakeReq({ method: 'GET', url: `${LOCAL_UPDATE_VERSIONS_PATH}?dir=${encodeURIComponent(root)}` }) },
        { path: LOCAL_UPDATE_METADATA_PATH, req: new FakeReq({ method: 'GET', url: LOCAL_UPDATE_METADATA_PATH }) },
        { path: LOCAL_UPDATE_LATEST_PATH, req: new FakeReq({ method: 'GET', url: LOCAL_UPDATE_LATEST_PATH }) },
      ]
      for (const probe of probes) {
        const res = new FakeRes()
        await ctx.dispatch(probe.path, probe.req, res)
        assertFenceRefused(res, `${label}: ${probe.path}`)
        // Not a boundary answer, and not a directory answer either: a refusal that named the
        // root, or listed anything, would turn the fence into a probing tool.
        assert.equal(String(res.body).includes(root), false, `${label}: ${probe.path} leaks the root`)
        assert.equal(String(res.body).includes(NEXT_VERSION), false, `${label}: ${probe.path} leaks a version`)
      }
      await restore()
    }
  } finally {
    await rm(root, { recursive: true, force: true })
  }
})

// ---------------------------------------------------------------------------
// 3. What each refusal actually costs — the honest version of the old blanket claim.
// ---------------------------------------------------------------------------

test('a .tar.gz spelling is refused by the layout, before its bytes are opened', async () => {
  const root = await mkdtemp(join(tmpdir(), 'dshmu-boundary-'))
  try {
    const { ctx, restore } = await hostWithRoot(root)
    // The strict layout names this package as `<name>-<version>.tgz`, so a `.tar.gz` is
    // not previewable even in an allowed root's version directory. Made unreadable on
    // purpose: an answer of 400 unreadable-path would prove the file was opened first.
    const path = await stage(root, `v${NEXT_VERSION}`, `local-dsh-model-usage-${NEXT_VERSION}.tar.gz`)
    chmodSync(path, 0o000)
    const res = await post(ctx, path)
    chmodSync(path, 0o600)
    assert.equal(res.statusCode, 403, String(res.body))
    assert.equal(json(res).error, 'path-not-allowed')
    await restore()
  } finally {
    await rm(root, { recursive: true, force: true })
  }
})

test('a 422 sums/digest refusal is reached only after the archive bytes were read', async () => {
  const root = await mkdtemp(join(tmpdir(), 'dshmu-boundary-'))
  try {
    const { ctx, restore } = await hostWithRoot(root)
    const versionDir = `v${NEXT_VERSION}`
    // Perfect layout, NO sidecar: if the boundary checked SHA256SUMS.txt first this would
    // answer 422 sums-missing. It opens the archive before the sidecar, so an unreadable
    // archive answers 400 unreadable-path — the honest cost statement.
    const path = await stage(root, versionDir, ARCHIVE_NAME(NEXT_VERSION), { digestMode: 'absent' })
    chmodSync(path, 0o000)
    let res = await post(ctx, path)
    chmodSync(path, 0o600)
    assert.equal(res.statusCode, 400, 'the archive is opened before the sidecar is consulted')
    assert.equal(json(res).error, 'unreadable-path')
    // Same fixture, now readable: the missing sidecar answers 422.
    res = await post(ctx, path)
    assert.equal(res.statusCode, 422)
    assert.equal(json(res).error, 'sums-missing')
    await restore()
  } finally {
    await rm(root, { recursive: true, force: true })
  }
})

test('a digest refusal changes nothing on disk: no write, no extraction, no spec', async () => {
  const root = await mkdtemp(join(tmpdir(), 'dshmu-boundary-'))
  try {
    const { ctx, restore } = await hostWithRoot(root)
    const versionDir = join(root, `v${NEXT_VERSION}`)
    const path = await stage(root, `v${NEXT_VERSION}`, ARCHIVE_NAME(NEXT_VERSION), { digestMode: 'wrong' })
    const before = readdirSync(versionDir).sort()
    const sumsBefore = readFileSync(join(versionDir, 'SHA256SUMS.txt'), 'utf8')
    const res = await post(ctx, path)
    assert.equal(res.statusCode, 422)
    assert.equal(json(res).error, 'digest-mismatch')
    assert.equal(json(res).spec, undefined, 'a refused archive never yields an install spec')
    assert.deepEqual(readdirSync(versionDir).sort(), before, 'the refusal wrote nothing into the version directory')
    assert.equal(readFileSync(join(versionDir, 'SHA256SUMS.txt'), 'utf8'), sumsBefore)
    await restore()
  } finally {
    await rm(root, { recursive: true, force: true })
  }
})
