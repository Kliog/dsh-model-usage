/**
 * Local-update preview tests: exact route wiring, the trust fence ordering, bounded JSON,
 * path/archive safety, package identity, SemVer progression, the 0.2.11 preview boundary
 * (host-allowed root + version-directory layout + SHA256SUMS digest) and the
 * no-install/no-child-process guarantee. All archives are synthetic fixtures generated in
 * a temporary directory; no real package, profile, or service is touched.
 * Trust is proven the 0.2.14 way: the route declares `auth: 'required'`, the carrier hands
 * over the admitted owner Peer, and the fence refuses anyone else before the body is read.
 *
 * @module dsh-model-usage/test/host/preview
 */

import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFileSync, rmSync } from 'node:fs'
import { gzipSync } from 'node:zlib'
import { mkdir, mkdtemp, readFile, rm, symlink, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'

import {
  ARTIFACT_ROOT_ENV,
  LOCAL_UPDATE_PACKAGE,
  LOCAL_UPDATE_PREVIEW_PATH,
  SUMMARY_PATH,
  apply,
  previewLocalUpdate,
} from '../../src/host/index.js'

import { OWNER_PEER, REFUSALS, RouteFakeCtx, assertFenceRefused, assertRouteDeclaredProtected } from './route-harness.js'

// The running version comes from the assembled package. The preview contract
// only requires a strictly newer target, so the fixtures derive the next patch
// instead of hard-coding a release number.
const CURRENT_VERSION = JSON.parse(readFileSync(new URL('../../package.json', import.meta.url), 'utf8')).version
const NEXT_VERSION = (() => {
  const [major, minor, patch] = CURRENT_VERSION.split('.').map(Number)
  return `${major}.${minor}.${patch + 1}`
})()

const ARCHIVE_NAME = (version) => `local-dsh-model-usage-${version}.tgz`

/**
 * One shared artifact root for this file. A direct preview is bounded to
 * `<host-allowed root>/v<semver>/local-dsh-model-usage-<semver>.tgz` plus that directory's
 * own `SHA256SUMS.txt`, so every archive fixture is placed in that layout and the
 * environment variable is what makes the root "allowed" for the activated host.
 */
const ARTIFACT_ROOT = await mkdtemp(join(tmpdir(), 'dsh-model-usage-preview-root-'))
process.env[ARTIFACT_ROOT_ENV] = ARTIFACT_ROOT
process.on('exit', () => { rmSync(ARTIFACT_ROOT, { recursive: true, force: true }) })

/**
 * Place one synthetic archive in the version layout and checksum it.
 * @param {Buffer} bytes
 * @param {{ version?: string, dirVersion?: string, fileName?: string, sums?: boolean|'good'|'absent'|'wrong'|'no-entry' }} [options]
 * @returns {Promise<string>} the archive path
 */
async function place(bytes, {
  version = NEXT_VERSION,
  dirVersion = version,
  fileName = ARCHIVE_NAME(version),
  sums = 'good',
} = {}) {
  const directory = join(ARTIFACT_ROOT, `v${dirVersion}`)
  await mkdir(directory, { recursive: true })
  const path = join(directory, fileName)
  await writeFile(path, bytes)
  const digest = createHash('sha256').update(bytes).digest('hex')
  if (sums === 'good') await writeFile(join(directory, 'SHA256SUMS.txt'), `${digest}  ${fileName}\n`)
  else if (sums === 'wrong') await writeFile(join(directory, 'SHA256SUMS.txt'), `${'0'.repeat(64)}  ${fileName}\n`)
  else if (sums === 'no-entry') await writeFile(join(directory, 'SHA256SUMS.txt'), `${digest}  other-package-1.0.0.tgz\n`)
  // 'absent': no SHA256SUMS.txt at all — exactly what an unverified directory looks like.
  return path
}

// The shared 0.2.14 carrier adapter: it hands the handler a Peer and supplies no
// authentication service, so the preview route can only decide from the admitted identity.
const PREVIEW_TRIPWIRES = { pluginManager: 'preview must never touch pluginManager' }
const FakeCtx = class extends RouteFakeCtx {
  constructor(options = {}) {
    super({ tripwires: PREVIEW_TRIPWIRES, ...options })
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
    this.url = LOCAL_UPDATE_PREVIEW_PATH
    this.headers = headers
    this.body = body
    this.reads = 0
    this.destroyed = false
  }

  async *[Symbol.asyncIterator]() {
    this.reads += 1
    if (this.body.length > 0) yield Buffer.from(this.body)
  }

  destroy() { this.destroyed = true }
}

function routeFor(ctx, path) {
  const route = ctx.routes.find(candidate => candidate.path === path)
  assert.ok(route !== undefined, `route ${path} not registered`)
  return route
}

async function activated({ peer = OWNER_PEER, ...overrides } = {}) {
  const dataDir = await mkdtemp(join(tmpdir(), 'dsh-model-usage-preview-'))
  const ctx = new FakeCtx({ ...overrides, peer })
  await apply(ctx, { dataDir })
  return { ctx, dataDir }
}

function tarHeader(name, size, { type = '0', prefix = '' } = {}) {
  const header = Buffer.alloc(512)
  header.write(name, 0, 100, 'utf8')
  header.write('0000644\0', 100, 8, 'ascii')
  header.write('0000000\0', 108, 8, 'ascii')
  header.write('0000000\0', 116, 8, 'ascii')
  header.write(`${size.toString(8).padStart(11, '0')}\0`, 124, 12, 'ascii')
  header.write('00000000000\0', 136, 12, 'ascii')
  header.write('        ', 148, 8, 'ascii')
  header.write(type, 156, 1, 'ascii')
  header.write('ustar\0', 257, 6, 'ascii')
  header.write('00', 263, 2, 'ascii')
  if (prefix !== '') header.write(prefix, 345, 155, 'utf8')
  let sum = 0
  for (const byte of header) sum += byte
  header.write(`${sum.toString(8).padStart(6, '0')}\0 `, 148, 8, 'ascii')
  return header
}

function tarEntry(name, content, options = {}) {
  const bytes = Buffer.isBuffer(content) ? content : Buffer.from(content)
  const padding = Buffer.alloc((512 - (bytes.length % 512)) % 512)
  return Buffer.concat([tarHeader(name, bytes.length, options), bytes, padding])
}

function tgz(entries) {
  return gzipSync(Buffer.concat([...entries, Buffer.alloc(1024)]))
}

function packageManifest(overrides = {}) {
  return JSON.stringify({
    name: LOCAL_UPDATE_PACKAGE,
    version: NEXT_VERSION,
    dsh: { bundle: { patch: './cordis.patch.yml' } },
    ...overrides,
  })
}

/** One checksummed archive of the given manifest inside the allowed root. */
async function archiveFor(manifest = packageManifest(), { name = 'package/package.json', prefix = '', extra = [] } = {}) {
  const content = typeof manifest === 'string' ? manifest : JSON.stringify(manifest)
  const path = await place(tgz([tarEntry(name, content, { prefix }), ...extra]))
  return { dir: ARTIFACT_ROOT, path }
}

async function preview(ctx, { body, method = 'POST', headers = {} } = {}) {
  const req = new FakeReq({
    method,
    body: body === undefined ? '' : typeof body === 'string' ? body : JSON.stringify(body),
    headers: { 'content-type': 'application/json', ...headers },
  })
  const res = new FakeRes()
  await ctx.dispatch(LOCAL_UPDATE_PREVIEW_PATH, req, res)
  return { req, res }
}

function json(res) {
  return JSON.parse(res.body)
}

test('apply registers the nine exact routes; preview is POST-only', async () => {
  const { ctx, dataDir } = await activated()
  try {
    assert.equal(ctx.routes.length, 9)
    assert.equal(routeFor(ctx, SUMMARY_PATH).kind, 'exact')
    const previewRoute = routeFor(ctx, LOCAL_UPDATE_PREVIEW_PATH)
    assert.equal(previewRoute.kind, 'exact')
    // Every route of this plugin is carrier-admitted and Peer-aware, preview included:
    // a POST that reads a body has no business being reachable unadmitted.
    for (const route of ctx.routes) assertRouteDeclaredProtected(route)
    const { res } = await preview(ctx, { method: 'GET', body: { path: '/tmp/x.tgz' } })
    assert.equal(res.statusCode, 405)
    assert.equal(res.headers.get('Allow'), 'POST')
  } finally {
    await rm(dataDir, { recursive: true, force: true })
  }
})

test('the owner fence runs before reading the body', async () => {
  // The archive path is a valid-looking body a stranger must never get to parse: `reads` is
  // the proof. The refusal is this plugin's fixed 403 JSON — an empty body would mean the
  // handler answered without deciding, and a 401/503 here would mean the plugin made a
  // trust call the carrier owns.
  for (const { label, peer } of REFUSALS) {
    const { ctx, dataDir } = await activated({ peer })
    try {
      const { req, res } = await preview(ctx, { body: { path: '/tmp/x.tgz' } })
      assertFenceRefused(res, `${label}: preview`)
      assert.equal(req.reads, 0, `${label}: a refused POST must never read the body`)
    } finally {
      await rm(dataDir, { recursive: true, force: true })
    }
  }
})

test('requires JSON content type and bounded exact {path} body', async () => {
  const { ctx, dataDir } = await activated()
  try {
    let result = await preview(ctx, { body: { path: '/tmp/x.tgz' }, headers: { 'content-type': 'text/plain' } })
    assert.equal(result.res.statusCode, 415)
    assert.equal(json(result.res).error, 'unsupported-media-type')

    for (const body of ['', 'not-json', [], { path: 1 }, { path: '/tmp/x.tgz', extra: 1 }, { other: '/tmp/x.tgz' }]) {
      result = await preview(ctx, { body })
      assert.equal(result.res.statusCode, 400, `body ${JSON.stringify(body)}`)
      assert.equal(json(result.res).error, 'invalid-request')
    }

    result = await preview(ctx, { body: { path: '/tmp/x.tgz' }, headers: { 'content-length': '5000' } })
    assert.equal(result.res.statusCode, 413)
    assert.equal(json(result.res).error, 'too-large')

    result = await preview(ctx, { body: { path: `/tmp/${'x'.repeat(5000)}.tgz` } })
    assert.equal(result.res.statusCode, 413)
    assert.equal(json(result.res).error, 'too-large')
  } finally {
    await rm(dataDir, { recursive: true, force: true })
  }
})

test('path syntax is checked before the boundary and before any filesystem read', async () => {
  const { ctx, dataDir } = await activated()
  try {
    for (const path of ['relative.tgz', '/tmp/not-a-tarball.zip', '', '/tmp/line\nbreak.tgz']) {
      const { res } = await preview(ctx, { body: { path } })
      assert.equal(res.statusCode, 400)
      assert.equal(json(res).error, 'invalid-path', path)
    }

    const nested = join(ARTIFACT_ROOT, `v${NEXT_VERSION}`, 'nothing-here.tgz', 'unused.tgz')
    let result = await preview(ctx, { body: { path: nested } })
    assert.equal(result.res.statusCode, 403, 'a path with an extra level is not the version layout')
    assert.equal(json(result.res).error, 'path-not-allowed')

    result = await preview(ctx, { body: { path: '/tmp/definitely-not-listed/local-dsh-model-usage-9.9.9.tgz' } })
    assert.equal(result.res.statusCode, 403, 'an archive outside the host roots is refused, not opened')
    assert.equal(json(result.res).error, 'path-not-allowed')
  } finally {
    await rm(dataDir, { recursive: true, force: true })
  }
})

test('rejects a directory and a symlink where the archive should be', async () => {
  const { ctx, dataDir } = await activated()
  const directory = join(ARTIFACT_ROOT, 'v9.9.1', ARCHIVE_NAME('9.9.1'))
  const link = join(ARTIFACT_ROOT, 'v9.9.2', ARCHIVE_NAME('9.9.2'))
  const target = join(ARTIFACT_ROOT, 'v9.9.3', ARCHIVE_NAME('9.9.3'))
  try {
    await mkdir(join(ARTIFACT_ROOT, 'v9.9.1', ARCHIVE_NAME('9.9.1')), { recursive: true })
    let result = await preview(ctx, { body: { path: directory } })
    assert.equal(result.res.statusCode, 400)
    assert.equal(json(result.res).error, 'not-regular-file')

    await mkdir(join(ARTIFACT_ROOT, 'v9.9.3'), { recursive: true })
    await mkdir(join(ARTIFACT_ROOT, 'v9.9.2'), { recursive: true })
    await writeFile(target, tgz([tarEntry('package/package.json', packageManifest({ version: '9.9.3' }))]))
    await writeFile(join(ARTIFACT_ROOT, 'v9.9.3', 'SHA256SUMS.txt'),
      `${createHash('sha256').update(readFileSync(target)).digest('hex')}  ${ARCHIVE_NAME('9.9.3')}\n`)
    await symlink(target, link)
    result = await preview(ctx, { body: { path: link } })
    assert.equal(result.res.statusCode, 400)
    assert.equal(json(result.res).error, 'not-regular-file')
  } finally {
    await rm(join(ARTIFACT_ROOT, 'v9.9.1'), { recursive: true, force: true })
    await rm(join(ARTIFACT_ROOT, 'v9.9.2'), { recursive: true, force: true })
    await rm(join(ARTIFACT_ROOT, 'v9.9.3'), { recursive: true, force: true })
    await rm(dataDir, { recursive: true, force: true })
  }
})

test('returns the exact success shape for a valid newer same-package archive', async () => {
  const { ctx, dataDir } = await activated()
  try {
    const path = await place(tgz([tarEntry('package/package.json', packageManifest())]))
    const { res } = await preview(ctx, { body: { path } })
    assert.equal(res.statusCode, 200, String(res.body))
    assert.equal(res.headers.get('Cache-Control'), 'no-store')
    assert.match(res.headers.get('Content-Type'), /^application\/json/)
    assert.deepEqual(json(res), { spec: `file:${path}`, name: LOCAL_UPDATE_PACKAGE, version: NEXT_VERSION })
    assert.equal(Object.hasOwn(json(res), 'ok'), false)
  } finally {
    await rm(join(ARTIFACT_ROOT, `v${NEXT_VERSION}`), { recursive: true, force: true })
    await rm(dataDir, { recursive: true, force: true })
  }
})

test('previewLocalUpdate (the internal primitive, no route) still validates one path', async () => {
  const path = await place(tgz([tarEntry('package/package.json', packageManifest({ version: '0.2.2' }))]),
    { version: '0.2.2' })
  const result = await previewLocalUpdate(path, '0.2.1')
  assert.deepEqual(result, { spec: `file:${path}`, name: LOCAL_UPDATE_PACKAGE, version: '0.2.2' })
})

test('rejects wrong package, invalid version, missing bundle and non-newer version', async () => {
  const { ctx, dataDir } = await activated()
  try {
    let path = await place(tgz([tarEntry('package/package.json',
      packageManifest({ name: '@local/other-plugin' }))]))
    let result = await preview(ctx, { body: { path } })
    assert.equal(result.res.statusCode, 422)
    assert.equal(json(result.res).error, 'wrong-package')

    path = await place(tgz([tarEntry('package/package.json', packageManifest({ version: 'not-semver' }))]))
    result = await preview(ctx, { body: { path } })
    assert.equal(result.res.statusCode, 422)
    assert.equal(json(result.res).error, 'invalid-version')

    path = await place(tgz([tarEntry('package/package.json',
      JSON.stringify({ name: LOCAL_UPDATE_PACKAGE, version: '0.2.3' }))]))
    result = await preview(ctx, { body: { path } })
    assert.equal(result.res.statusCode, 422)
    assert.equal(json(result.res).error, 'not-bundle')

    for (const version of [CURRENT_VERSION, '0.2.2', '0.2.1', `${CURRENT_VERSION}-beta.1`]) {
      // The FILE keeps the version-directory shape; the MANIFEST lies about its version,
      // which is exactly what the identity rules have to catch.
      path = await place(tgz([tarEntry('package/package.json', packageManifest({ version }))]))
      result = await preview(ctx, { body: { path } })
      assert.equal(result.res.statusCode, 422, version)
      assert.equal(json(result.res).error, 'not-newer')
    }
  } finally {
    await rm(join(ARTIFACT_ROOT, `v${NEXT_VERSION}`), { recursive: true, force: true })
    await rm(dataDir, { recursive: true, force: true })
  }
})

test('rejects malformed gzip, missing manifest, duplicate manifest and non-object manifest', async () => {
  const { ctx, dataDir } = await activated()
  try {
    let path = await place(Buffer.from('not gzip'))
    let result = await preview(ctx, { body: { path } })
    assert.equal(result.res.statusCode, 400)
    assert.equal(json(result.res).error, 'invalid-archive')

    path = await place(gzipSync(Buffer.alloc(1024)))
    result = await preview(ctx, { body: { path } })
    assert.equal(result.res.statusCode, 400)
    assert.equal(json(result.res).error, 'invalid-archive')

    path = await place(tgz([
      tarEntry('package/package.json', packageManifest()),
      tarEntry('package/package.json', packageManifest({ version: `9.9.${Date.now() % 1000}` })),
    ]))
    result = await preview(ctx, { body: { path } })
    assert.equal(result.res.statusCode, 400)
    assert.equal(json(result.res).error, 'invalid-archive')

    path = await place(tgz([tarEntry('package/package.json', '[]')]))
    result = await preview(ctx, { body: { path } })
    assert.equal(result.res.statusCode, 400)
    assert.equal(json(result.res).error, 'invalid-archive')
  } finally {
    await rm(join(ARTIFACT_ROOT, `v${NEXT_VERSION}`), { recursive: true, force: true })
    await rm(dataDir, { recursive: true, force: true })
  }
})

test('rejects a decompression bomb before parsing the tar', async () => {
  const { ctx, dataDir } = await activated()
  try {
    const path = await place(gzipSync(Buffer.alloc(32 * 1024 * 1024 + 1, 0)))
    const { res } = await preview(ctx, { body: { path } })
    assert.equal(res.statusCode, 413)
    assert.equal(json(res).error, 'too-large')
  } finally {
    await rm(join(ARTIFACT_ROOT, `v${NEXT_VERSION}`), { recursive: true, force: true })
    await rm(dataDir, { recursive: true, force: true })
  }
})

test('rejects an oversized manifest before parsing it', async () => {
  const { ctx, dataDir } = await activated()
  try {
    const path = await place(tgz([tarEntry('package/package.json', Buffer.alloc(300 * 1024, 0x20))]))
    const { res } = await preview(ctx, { body: { path } })
    assert.equal(res.statusCode, 413)
    assert.equal(json(res).error, 'too-large')
  } finally {
    await rm(join(ARTIFACT_ROOT, `v${NEXT_VERSION}`), { recursive: true, force: true })
    await rm(dataDir, { recursive: true, force: true })
  }
})

test('source uses no shell, eval, extraction or install path', async () => {
  const source = await readFile(new URL('../../src/host/index.js', import.meta.url), 'utf8')
  const code = source.replace(/\/\*[\s\S]*?\*\/|\/\/[^\n]*/g, '')
  for (const banned of ['child_process', 'execSync', 'spawnSync', 'execFile', 'eval(', 'new Function', 'pluginManager', 'installBundle']) {
    assert.equal(code.includes(banned), false, `host source must not contain ${banned}`)
  }
})
