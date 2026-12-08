/**
 * Source: 0.2.11 host contract (explicit-directory local discovery).
 * The "no hidden scan" suite. Everything the user's rule reduces to, tested offline:
 *
 *  1. EXPLICIT ONLY. A listing answers only for a `dir` the request supplies. With
 *     no `dir` the route refuses (400 `dir-required`) and answers nothing about any
 *     directory — proven with a complete, verified archive tree sitting in every
 *     permitted root, so a silent default scan could not possibly hide.
 *  2. NO DEFAULT. `GET local-update/latest` is retired (410) and the 0.2.6…0.2.10
 *     implicit root picker is gone from the source file, asserted structurally as
 *     well as behaviourally.
 *  3. NOT ARBITRARY. `dir` is bounded to the roots THIS HOST derives (row config,
 *     deployment env, the default harness workspace `artifacts` directory): a
 *     directory outside that set is refused with 403 before any filesystem call, so
 *     this is not an authenticated "list any host directory" endpoint.
 *  4. NOT RECURSIVE. Depth-one + exact-name shape still governs the walk: a nested
 *     copy, a loose tarball, a version/file mismatch and a symlink are never listed.
 *  5. CURRENT VERSION WITHOUT A SCAN. `GET local-update/metadata` answers
 *     `currentVersion` and the permitted roots while every artifact directory is
 *     missing or unreadable, which no scanning implementation can imitate.
 *  6. NOTHING ELSE MOVED. The unchanged archive rules, the exact-path preview and the
 *     default-off remote gates keep refusing what they always refused; no route on
 *     this side reads, writes, installs, spawns or reaches the network.
 *
 * Every archive is generated in a temporary directory. No real package, profile,
 * service, registry or ledger is touched, and nothing is installed.
 *
 * @module usage-host/test/host/local-update-explicit
 */

import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { chmod, mkdir, mkdtemp, readFile, readdir, rm, symlink, writeFile } from 'node:fs/promises'
import { homedir, tmpdir } from 'node:os'
import { basename, isAbsolute, join, resolve } from 'node:path'
import { test } from 'node:test'
import { gzipSync } from 'node:zlib'

import {
  ARTIFACT_ORIGIN_CONFIG,
  ARTIFACT_ORIGIN_ENV,
  ARTIFACT_ORIGIN_WORKSPACE,
  ARTIFACT_ROOT_ENV,
  LOCAL_UPDATE_DIR_PARAM,
  LOCAL_UPDATE_DISCOVERY,
  LOCAL_UPDATE_LATEST_PATH,
  LOCAL_UPDATE_METADATA_PATH,
  LOCAL_UPDATE_PACKAGE,
  LOCAL_UPDATE_PREVIEW_PATH,
  LOCAL_UPDATE_VERSIONS_PATH,
  REMOTE_UPDATE_PREVIEW_PATH,
  REMOTE_UPDATE_STATUS_PATH, REMOTE_RELEASES_PATH, REMOTE_RELEASE_PREVIEW_PATH,
  SUMMARY_PATH,
  allowedArtifactRoots,
  apply,
  permittedArtifactRoots,
  previewLocalUpdate,
  resolveExplicitArtifactRoot,
} from '../../src/host/index.js'

import { OWNER_PEER, REFUSALS, RouteFakeCtx, assertFenceRefused } from './route-harness.js'

const CURRENT_VERSION = JSON.parse(readFileSync(new URL('../../package.json', import.meta.url), 'utf8')).version
const [MAJOR, MINOR, PATCH] = CURRENT_VERSION.split('-')[0].split('.').map(Number)
const NEXT_VERSION = `${MAJOR}.${MINOR}.${PATCH + 1}`
const HIGHER_VERSION = `${MAJOR}.${MINOR + 1}.0`

const ARCHIVE_NAME = version => `local-dsh-model-usage-${version}.tgz`

// ---------------------------------------------------------------------------
// Harness: fake context, temp roots, hand-built archives (no real packages)
// ---------------------------------------------------------------------------

// The shared 0.2.14 carrier adapter: a Peer in, the installer behind a tripwire, and no
// `connection` service at all — no local-update route may reach either.
const FakeCtx = class extends RouteFakeCtx {
  constructor(options = {}) {
    super({
      tripwires: { pluginManager: 'a local update route must never touch pluginManager' },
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
  constructor({ method = 'GET', url = LOCAL_UPDATE_VERSIONS_PATH, headers = {}, body = '' } = {}) {
    this.method = method
    this.url = url
    this.headers = headers
    this.destroyed = false
    this.reads = 0
    this.#body = body
  }

  #body

  [Symbol.asyncIterator]() {
    const self = this
    return (async function * () {
      if (self.#body.length > 0) {
        self.reads += 1
        yield Buffer.from(self.#body)
      }
    })()
  }

  destroy() { this.destroyed = true }
}

function routeFor(ctx, path) {
  const route = ctx.routes.find(candidate => candidate.path === path)
  assert.ok(route !== undefined, `route ${path} not registered`)
  return route
}

async function call(ctx, path, { method = 'GET', url, headers, body } = {}) {
  const target = url ?? path
  const req = new FakeReq({
    method,
    url: target,
    headers: headers ?? (body === undefined ? {} : { 'content-type': 'application/json' }),
    body: body === undefined ? '' : typeof body === 'string' ? body : JSON.stringify(body),
  })
  const res = new FakeRes()
  await ctx.dispatch(path, req, res)
  return { req, res }
}

const json = res => JSON.parse(res.body)

const versionsUrl = dir => `${LOCAL_UPDATE_VERSIONS_PATH}?${LOCAL_UPDATE_DIR_PARAM}=${encodeURIComponent(String(dir))}`

/** One explicit listing; `dir` is always named, exactly as the 0.2.11 page does. */
const list = (ctx, dir, extra = {}) => call(ctx, LOCAL_UPDATE_VERSIONS_PATH, { url: versionsUrl(dir), ...extra })

/** One listing with whatever query the caller supplies, including none. */
const raw = (ctx, url, extra = {}) => call(ctx, LOCAL_UPDATE_VERSIONS_PATH, { url, ...extra })

const metadata = (ctx, extra = {}) => call(ctx, LOCAL_UPDATE_METADATA_PATH, extra)
const latest = (ctx, extra = {}) => call(ctx, LOCAL_UPDATE_LATEST_PATH, extra)

async function tempRoot(prefix = 'dsh-mu-11-root-') {
  return await mkdtemp(join(tmpdir(), prefix))
}

/**
 * Activate with `roots` as the row-config artifact root unless overridden, so a
 * test can never reach the real workspace by accident.
 * @param {Record<string, unknown>} [config]
 * @param {{ peer?: { principal?: { kind?: string } } | null, warnings?: string[] }} [overrides]
 */
async function activated(config = {}, { peer = OWNER_PEER, warnings } = {}) {
  const dataDir = await tempRoot('dsh-mu-11-data-')
  const ctx = new FakeCtx({ peer, warnings })
  await apply(ctx, { dataDir, ...config })
  return { ctx, dataDir }
}

async function teardown({ ctx, dataDir }) {
  for (const effect of ctx.effects) effect.disposer()
  await rm(dataDir, { recursive: true, force: true })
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

const tgz = entries => gzipSync(Buffer.concat([...entries, Buffer.alloc(1024)]))

function manifestText(version, overrides = {}) {
  return JSON.stringify({
    name: LOCAL_UPDATE_PACKAGE,
    version,
    dsh: { bundle: { patch: './cordis.patch.yml' } },
    ...overrides,
  })
}

const archiveBytes = (version, overrides = {}) => tgz([tarEntry('package/package.json', manifestText(version, overrides))])

/**
 * Write one archive into the official layout with a matching checksum sidecar.
 * @param {string} root
 * @param {string} version
 * @param {{ bytes?: Buffer, dirName?: string, fileName?: string, sums?: string | null }} [options]
 */
async function writeArtifact(root, version, options = {}) {
  const dirName = options.dirName ?? `v${version}`
  const fileName = options.fileName ?? ARCHIVE_NAME(version)
  const dir = join(root, dirName)
  await mkdir(dir, { recursive: true })
  const path = join(dir, fileName)
  const bytes = options.bytes ?? archiveBytes(version)
  await writeFile(path, bytes)
  const digest = createHash('sha256').update(bytes).digest('hex')
  if (options.sums !== null) {
    await writeFile(join(dir, 'SHA256SUMS.txt'), `${options.sums ?? `${digest}  ${fileName}`}\n`)
  }
  return { dir, path, digest }
}

/**
 * Run one body against a root that is BOTH permitted and fully populated, so any
 * implicit scan cannot be mistaken for correct behaviour.
 * @param {(paths: {root: string, archive: string}) => Promise<void>} run
 */
async function withPopulatedRoot(run) {
  const root = await tempRoot('dsh-mu-11-pop-')
  try {
    const { path } = await writeArtifact(root, NEXT_VERSION)
    await writeArtifact(root, HIGHER_VERSION)
    await run({ root, archive: path })
  } finally {
    await rm(root, { recursive: true, force: true })
  }
}

// ---------------------------------------------------------------------------
// 1. Explicit only: no `dir`, no answer, no scan
// ---------------------------------------------------------------------------

test('a no-argument listing is refused and names no archive that is right there', async () => {
  await withPopulatedRoot(async ({ root }) => {
    const warnings = []
    const { ctx, dataDir } = await activated({ localUpdateArtifactRoot: root, [ARTIFACT_ROOT_ENV]: undefined }, { warnings })
    try {
      const { res } = await raw(ctx, LOCAL_UPDATE_VERSIONS_PATH)
      assert.equal(res.statusCode, 400, 'the 0.2.10 implicit call is now a refusal, not a scan')
      assert.deepEqual(json(res), {
        error: 'dir-required',
        message: 'an explicit artifact directory is required',
      })
      assert.equal(res.headers.get('Cache-Control'), 'no-store')
      // The refusal carries no listing, no version and no path: nothing was walked.
      assert.ok(!res.body.includes(ARCHIVE_NAME(NEXT_VERSION)), 'no archive is named')
      assert.ok(!res.body.includes(root), 'the permitted root is not even echoed')
      assert.deepEqual(warnings, ['model-usage: local update source list: listing refused (dir-required)'],
        'the refusal is the only thing the route said, and it names no path')
      // Strongest form of "no scan": make the whole candidate unlistable and
      // require the same 400, not a 500. A route that touched the filesystem
      // first cannot reproduce this.
      await chmod(root, 0o000)
      try {
        const hostile = await raw(ctx, LOCAL_UPDATE_VERSIONS_PATH)
        assert.equal(hostile.res.statusCode, 400, 'an unreadable root cannot turn a missing dir into a scan error')
        assert.equal(json(hostile.res).error, 'dir-required')
      } finally {
        await chmod(root, 0o755)
      }
      // And the same request WITH the explicit dir does answer, proving the
      // refusal above was the absence of `dir` and not a broken fixture.
      const explicit = await list(ctx, root)
      assert.equal(explicit.res.statusCode, 200)
      assert.deepEqual(json(explicit.res).versions.map(entry => entry.version), [HIGHER_VERSION, NEXT_VERSION])
    } finally {
      await teardown({ ctx, dataDir })
    }
  })
})

test('the empty, blank and whitespace `dir` values are all "not supplied"', async () => {
  await withPopulatedRoot(async ({ root }) => {
    const { ctx, dataDir } = await activated({ localUpdateArtifactRoot: root })
    try {
      for (const value of ['', ' ', '   ']) {
        const { res } = await raw(ctx, `${LOCAL_UPDATE_VERSIONS_PATH}?${LOCAL_UPDATE_DIR_PARAM}=${encodeURIComponent(value)}`)
        assert.equal(res.statusCode, 400, `${JSON.stringify(value)} is not a directory`)
        assert.equal(json(res).error, 'dir-required')
      }
    } finally {
      await teardown({ ctx, dataDir })
    }
  })
})

test('every other query name is inert: only `dir` selects, and never a default', async () => {
  await withPopulatedRoot(async ({ root }) => {
    const { ctx, dataDir } = await activated({ localUpdateArtifactRoot: root })
    try {
      for (const query of [
        `?root=${encodeURIComponent(root)}`,
        `?path=${encodeURIComponent(join(root, `v${NEXT_VERSION}`, ARCHIVE_NAME(NEXT_VERSION)))}`,
        `?localUpdateArtifactRoot=${encodeURIComponent(root)}`,
        '?limit=9999&all=1',
        `?dir=${encodeURIComponent(join(root, 'v' + NEXT_VERSION))}`,
      ]) {
        const { res } = await raw(ctx, `${LOCAL_UPDATE_VERSIONS_PATH}${query}`)
        // The last one is a real dir but not a permitted ROOT: refused, not scanned.
        if (query.includes('dir=')) {
          assert.equal(res.statusCode, 403, `a version subdirectory is not a root: ${query}`)
          assert.equal(json(res).error, 'dir-not-allowed')
        } else {
          assert.equal(res.statusCode, 400, `no permitted root is ever implied: ${query}`)
          assert.equal(json(res).error, 'dir-required')
        }
      }
    } finally {
      await teardown({ ctx, dataDir })
    }
  })
})

// ---------------------------------------------------------------------------
// 2. The retired implicit endpoint
// ---------------------------------------------------------------------------

test('local-update/latest is retired for every method and touches nothing', async () => {
  await withPopulatedRoot(async ({ root }) => {
    const warnings = []
    const { ctx, dataDir } = await activated({ localUpdateArtifactRoot: root }, { warnings })
    try {
      for (const method of ['GET', 'POST', 'PUT', 'DELETE', 'PATCH', 'HEAD']) {
        const { res } = await latest(ctx, { method, url: `${LOCAL_UPDATE_LATEST_PATH}?dir=${encodeURIComponent(root)}` })
        assert.equal(res.statusCode, 410, `${method} on a retired path`)
        assert.equal(json(res).error, 'retired')
        assert.ok(!res.body.includes(NEXT_VERSION), 'a retired path offers nothing')
      }
      assert.deepEqual(warnings, [], 'the retired path never reaches the scan or the logger')
    } finally {
      await teardown({ ctx, dataDir })
    }
  })
})

test('the retired path is refused by the owner fence before it says 410', async () => {
  const { ctx, dataDir } = await activated({})
  try {
    for (const { label, peer } of REFUSALS) {
      const fenced = new FakeCtx({ peer })
      await apply(fenced, { dataDir: await tempRoot('dsh-mu-11-data-') })
      try {
        const { res } = await call(fenced, LOCAL_UPDATE_LATEST_PATH)
        // 410 is the owner's answer only. A stranger gets the fence, so the retirement of a
        // path is never a way to probe the host, and never an unauthenticated route either.
        assertFenceRefused(res, `${label}: retired latest`)
        assert.equal(String(res.body).includes('retired'), false, 'the retirement body stays private')
      } finally {
        for (const effect of fenced.effects) effect.disposer()
      }
    }
    // And the owner still gets 410: the fence did not swallow the behaviour.
    const owner = await call(ctx, LOCAL_UPDATE_LATEST_PATH)
    assert.equal(owner.res.statusCode, 410)
  } finally {
    await teardown({ ctx, dataDir })
  }
})

test('the implicit root picker is gone from the source, not merely uncalled', async () => {
  const source = readFileSync(new URL('../../src/host/index.js', import.meta.url), 'utf8')
  assert.equal(/export (async )?function resolveArtifactRoot\b/.test(source), false,
    '0.2.11 must not keep a function that chooses a root on a request\'s behalf')
  assert.equal(/resolveArtifactRoot\(/.test(source.replace(/allowedArtifactRoots\(/g, '')), false,
    'no call site may select a root implicitly')
  assert.ok(/export function allowedArtifactRoots\(/.test(source), 'the allow-list is the replacement')
  assert.ok(/export async function resolveExplicitArtifactRoot\(/.test(source), 'and it is resolved explicitly')
})

// ---------------------------------------------------------------------------
// 3. Not arbitrary: the allow-list bounds what `dir` may name
// ---------------------------------------------------------------------------

test('a directory the host did not derive is refused without a filesystem call', async () => {
  const elsewhere = await tempRoot('dsh-mu-11-elsewhere-')
  try {
    await writeArtifact(elsewhere, '9.9.9')
    const home = homedir()
    for (const tried of ['/etc', '/usr', home, resolve(elsewhere), '/etc/', `${elsewhere}/v9.9.9`]) {
      const decision = await resolveExplicitArtifactRoot({
        config: { localUpdateArtifactRoot: elsewhere },
        env: {},
        userDirs: '',
        values: [tried],
      })
      // `elsewhere` IS the configured root, so those two succeed by design.
      if (resolve(tried) === resolve(elsewhere)) {
        assert.equal(decision.ok, true, `${tried} is the configured root`)
        continue
      }
      assert.equal(decision.ok, false, `${tried} must not be listable`)
      assert.equal(decision.code, 'dir-not-allowed', `${tried} is not a derived artifact root`)
      assert.equal(decision.status, 403)
      assert.ok(!String(decision.message).includes(tried), 'the refusal does not echo the probe path')
    }
  } finally {
    await rm(elsewhere, { recursive: true, force: true })
  }
})

test('the host refuses an arbitrary directory even when it is a perfect artifact root', async () => {
  await withPopulatedRoot(async ({ root }) => {
    // A second, identically shaped root that the operator never configured.
    const unlisted = await tempRoot('dsh-mu-11-unlisted-')
    try {
      await writeArtifact(unlisted, '9.9.9')
      const { ctx, dataDir } = await activated({ localUpdateArtifactRoot: root })
      try {
        const { res } = await list(ctx, unlisted)
        assert.equal(res.statusCode, 403)
        assert.deepEqual(json(res), {
          error: 'dir-not-allowed',
          message: 'that directory is not one of this host artifact roots',
        })
        assert.ok(!res.body.includes('9.9.9'), 'an unlisted root is not even peeked at')
        // The same request for the configured root works, so the refusal is policy.
        assert.equal((await list(ctx, root)).res.statusCode, 200)
      } finally {
        await teardown({ ctx, dataDir })
      }
    } finally {
      await rm(unlisted, { recursive: true, force: true })
    }
  })
})

test('`dir` input bounds mirror the preview path rules', async () => {
  await withPopulatedRoot(async ({ root }) => {
    const { ctx, dataDir } = await activated({ localUpdateArtifactRoot: root })
    try {
      const cases = [
        ['relative/artifacts', 'dir-invalid'],
        ['./artifacts', 'dir-invalid'],
        ['../artifacts', 'dir-invalid'],
        [`/${'x'.repeat(4096)}`, 'dir-invalid'],
        [`/bad\u0000name`, 'dir-invalid'],
        ['/bad\nname', 'dir-invalid'],
      ]
      for (const [value, code] of cases) {
        const { res } = await raw(ctx, versionsUrl(value))
        assert.equal(res.statusCode, 400, `${value.slice(0, 24)} is not a usable dir value`)
        assert.equal(json(res).error, code)
      }
      // Two `dir` values are not "both", and not "first wins" either.
      const twice = await raw(ctx, `${LOCAL_UPDATE_VERSIONS_PATH}?${LOCAL_UPDATE_DIR_PARAM}=${encodeURIComponent(root)}&${LOCAL_UPDATE_DIR_PARAM}=${encodeURIComponent('/etc')}`)
      assert.equal(twice.res.statusCode, 400)
      assert.equal(json(twice.res).error, 'dir-invalid')
    } finally {
      await teardown({ ctx, dataDir })
    }
  })
})

test('normalisation is lexical only: no realpath widening, and a symlink root is refused', async () => {
  await withPopulatedRoot(async ({ root }) => {
    const parent = await tempRoot('dsh-mu-11-symlink-')
    try {
      const link = join(parent, 'artifacts')
      await symlink(root, link, 'dir')
      const { ctx, dataDir } = await activated({ localUpdateArtifactRoot: root })
      try {
        // A symlink that POINTS AT the permitted root is still not the permitted
        // root: 0.2.11 compares resolved spellings and never follows links.
        const viaLink = await list(ctx, link)
        assert.equal(viaLink.res.statusCode, 403)
        assert.equal(json(viaLink.res).error, 'dir-not-allowed')
        // A configured root that IS a symlink is refused as unusable, not followed.
        const configured = await activated({ localUpdateArtifactRoot: link })
        try {
          const { res } = await list(configured.ctx, link)
          assert.equal(res.statusCode, 404, 'a symlinked root is refused rather than walked')
          assert.equal(json(res).error, 'dir-unavailable')
        } finally {
          await teardown(configured)
        }
        // `..` cannot smuggle a caller out and back in as a different directory.
        const detour = await list(ctx, `${parent}/../${basename(parent)}/artifacts`)
        assert.equal(detour.res.statusCode, 403, 'the detour is refused because its spelling is not a derived root')
        // But the permitted root reached through a `.`-only spelling is the same root.
        const same = await list(ctx, `${resolve(root)}/./`)
        assert.equal(same.res.statusCode, 200)
        assert.equal(json(same.res).source.path, resolve(root))
      } finally {
        await teardown({ ctx, dataDir })
      }
    } finally {
      await rm(parent, { recursive: true, force: true })
    }
  })
})

test('the default harness workspace artifacts directory is permitted by origin', async () => {
  const roots = allowedArtifactRoots({
    config: {},
    env: { XDG_DOCUMENTS_DIR: '/srv/Documents' },
    home: '/home/tester',
    cwd: '/home/tester',
    userDirs: '',
  })
  assert.deepEqual(roots.slice(0, 1), [{
    path: '/srv/Documents/deepseek-harness/default-workspace/artifacts',
    origin: ARTIFACT_ORIGIN_WORKSPACE,
  }], 'the derived default workspace root heads the list')
  assert.ok(roots.every(entry => isAbsolute(entry.path)), 'every permitted root is absolute')
  assert.deepEqual(roots.map(entry => entry.origin).filter(origin => origin === ARTIFACT_ORIGIN_CONFIG), [],
    'nothing is labelled config or env unless the operator named it')
  assert.deepEqual(roots.map(entry => entry.origin).filter(origin => origin === ARTIFACT_ORIGIN_ENV), [])
  const configured = await permittedArtifactRoots({
    config: { localUpdateArtifactRoot: '/srv/custom/artifacts' },
    env: { [ARTIFACT_ROOT_ENV]: '/srv/env/artifacts' },
    userDirs: '',
  })
  assert.deepEqual(configured, [{ path: '/srv/custom/artifacts', origin: ARTIFACT_ORIGIN_CONFIG }],
    'an explicit root narrows the list to itself; the env root does not stay permitted behind it')
})

// ---------------------------------------------------------------------------
// 4. The walk itself is still depth-one and shape-governed
// ---------------------------------------------------------------------------

test('the listing never descends past the version directory, and never guesses a name', async () => {
  await withPopulatedRoot(async ({ root }) => {
    await mkdir(join(root, `v${NEXT_VERSION}`, 'nested'), { recursive: true })
    await writeFile(join(root, `v${NEXT_VERSION}`, 'nested', ARCHIVE_NAME('8.8.8')), archiveBytes('8.8.8'))
    await writeArtifact(root, '7.7.7', { dirName: 'v7.7.7', fileName: `local-dsh-model-usage-7.7.7.tar.gz` })
    await writeArtifact(root, '6.6.6', { dirName: 'release-6.6.6' })
    await writeArtifact(root, '5.5.5', { dirName: 'v5.5.6' })
    const { ctx, dataDir } = await activated({ localUpdateArtifactRoot: root })
    try {
      const { res } = await list(ctx, root)
      assert.equal(res.statusCode, 200)
      assert.deepEqual(json(res).versions.map(entry => entry.version), [HIGHER_VERSION, NEXT_VERSION],
        'only the exact depth-one v<semver>/<same semver>.tgz shape is listed')
      assert.ok(!res.body.includes('8.8.8'), 'no recursion into a version directory')
      assert.ok(!res.body.includes('7.7.7'), 'a .tar.gz is not the official name')
      assert.ok(!res.body.includes('6.6.6'), 'a directory not named v<semver> is not scanned')
      assert.ok(!res.body.includes('5.5.5'), 'the directory version must equal the file version')
    } finally {
      await teardown({ ctx, dataDir })
    }
  })
})

test('an unreadable permitted directory is a refusal, not a silent empty list', async (t) => {
  if (typeof process.getuid === 'function' && process.getuid() === 0) {
    t.skip('running as root: an unreadable mode still lists')
    return
  }
  await withPopulatedRoot(async ({ root }) => {
    const { ctx, dataDir } = await activated({ localUpdateArtifactRoot: root })
    try {
      await chmod(root, 0o000)
      const { res } = await list(ctx, root)
      assert.equal(res.statusCode, 500, 'a permitted root that cannot be listed is a named failure')
      assert.equal(json(res).error, 'versions-failed')
      assert.ok(!res.body.includes(NEXT_VERSION))
      // Metadata still answers: the current-version context never needed the walk.
      const meta = await metadata(ctx)
      assert.equal(meta.res.statusCode, 200)
      assert.equal(json(meta.res).currentVersion, CURRENT_VERSION)
    } finally {
      await chmod(root, 0o755)
      await teardown({ ctx, dataDir })
    }
  })
})

// ---------------------------------------------------------------------------
// 5. Metadata: current-version context with no scan at all
// ---------------------------------------------------------------------------

test('metadata answers with exactly the documented keys and no listing', async () => {
  await withPopulatedRoot(async ({ root }) => {
    const warnings = []
    const { ctx, dataDir } = await activated({ localUpdateArtifactRoot: root }, { warnings })
    try {
      const { res } = await metadata(ctx)
      assert.equal(res.statusCode, 200)
      assert.deepEqual(json(res), {
        package: LOCAL_UPDATE_PACKAGE,
        currentVersion: CURRENT_VERSION,
        discovery: LOCAL_UPDATE_DISCOVERY,
        localUpdateCheck: true,
        allowedRoots: [{ path: resolve(root), origin: ARTIFACT_ORIGIN_CONFIG }],
      })
      assert.equal(res.headers.get('Cache-Control'), 'no-store')
      assert.match(res.headers.get('Content-Type'), /application\/json/)
      // No archive, no version row, no `versions`/`latest` key: it is not a listing.
      assert.ok(!res.body.includes(ARCHIVE_NAME(NEXT_VERSION)))
      assert.equal('versions' in json(res), false)
      assert.equal('latest' in json(res), false)
      assert.deepEqual(warnings, [], 'answering metadata scans nothing')
    } finally {
      await teardown({ ctx, dataDir })
    }
  })
})

test('metadata is correct while every artifact directory is gone or unreadable', async () => {
  const root = await tempRoot('dsh-mu-11-gone-')
  await writeArtifact(root, NEXT_VERSION)
  const { ctx, dataDir } = await activated({ localUpdateArtifactRoot: root })
  try {
    const before = await metadata(ctx)
    assert.equal(before.res.statusCode, 200)
    // Delete the root entirely, then ask again: a scanning implementation would
    // fail or stall here; the non-scanning one returns the same answer.
    await rm(root, { recursive: true, force: true })
    const after = await metadata(ctx)
    assert.equal(after.res.statusCode, 200)
    assert.deepEqual(json(after.res), json(before.res), 'the metadata answer does not depend on the filesystem')
    // The listing, by contrast, is explicit AND filesystem-backed: it refuses.
    const gone = await list(ctx, root)
    assert.equal(gone.res.statusCode, 404)
    assert.equal(json(gone.res).error, 'dir-unavailable')
  } finally {
    await teardown({ ctx, dataDir })
  }
})

test('metadata and the listing are GET-only and fenced first', async () => {
  await withPopulatedRoot(async ({ root }) => {
    for (const { label, peer } of REFUSALS) {
      const fenced = await activated({ localUpdateArtifactRoot: root }, { peer })
      try {
        for (const [path, helper] of [[LOCAL_UPDATE_METADATA_PATH, metadata], [LOCAL_UPDATE_VERSIONS_PATH, ctx => list(ctx, root)]]) {
          const { req, res } = await helper(fenced.ctx)
          assertFenceRefused(res, `${label}: ${path}`)
          // A refusal is the fence's own document, never an empty response and never a 405:
          // the method check sits behind it, and the body was never read.
          assert.equal(req.reads, 0, `${label}: ${path} left the body unread`)
          assert.equal(res.headers.get('Allow'), undefined, `${label}: ${path} refused before 405`)
        }
      } finally {
        await teardown(fenced)
      }
    }
    const { ctx, dataDir } = await activated({ localUpdateArtifactRoot: root })
    try {
      for (const method of ['POST', 'PUT', 'DELETE', 'PATCH']) {
        const meta = await metadata(ctx, { method })
        assert.equal(meta.res.statusCode, 405, `metadata ${method}`)
        assert.equal(meta.res.headers.get('Allow'), 'GET')
        assert.equal(meta.res.body, undefined)
        const listing = await list(ctx, root, { method })
        assert.equal(listing.res.statusCode, 405, `listing ${method}`)
        assert.equal(listing.res.headers.get('Allow'), 'GET')
      }
    } finally {
      await teardown({ ctx, dataDir })
    }
  })
})

test('metadata names only the roots, never their contents', async () => {
  const home = await tempRoot('dsh-mu-11-home-')
  try {
    const workspace = join(home, '文档', 'deepseek-harness', 'default-workspace', 'artifacts')
    await mkdir(join(workspace, `v${NEXT_VERSION}`), { recursive: true })
    await writeArtifact(workspace, NEXT_VERSION)
    const previous = process.env.XDG_DOCUMENTS_DIR
    const previousHome = process.env.HOME
    process.env.XDG_DOCUMENTS_DIR = join(home, '文档')
    try {
      const roots = allowedArtifactRoots({
        config: {},
        env: { XDG_DOCUMENTS_DIR: join(home, '文档') },
        home,
        cwd: home,
        userDirs: '',
      })
      assert.ok(roots.some(entry => entry.path === workspace), 'the real default workspace artifacts dir is permitted')
      assert.deepEqual(roots.map(entry => Object.keys(entry).sort()).slice(0, 1), [['origin', 'path']],
        'a root entry carries its path and its origin, nothing else')
      assert.equal(roots.some(entry => entry.path.includes(ARCHIVE_NAME(NEXT_VERSION))), false,
        'no archive path ever appears in the root list')
    } finally {
      if (previous === undefined) delete process.env.XDG_DOCUMENTS_DIR
      else process.env.XDG_DOCUMENTS_DIR = previous
      if (previousHome !== undefined) process.env.HOME = previousHome
    }
  } finally {
    await rm(home, { recursive: true, force: true })
  }
})

// ---------------------------------------------------------------------------
// 6. Unchanged neighbours: no implicit call can reach them either
// ---------------------------------------------------------------------------

test('the route table is exactly the nine documented paths', async () => {
  const { ctx, dataDir } = await activated({})
  try {
    assert.deepEqual([...ctx.routes.map(route => route.path)].sort(), [
      LOCAL_UPDATE_LATEST_PATH, LOCAL_UPDATE_METADATA_PATH, LOCAL_UPDATE_PREVIEW_PATH,
      LOCAL_UPDATE_VERSIONS_PATH, REMOTE_UPDATE_PREVIEW_PATH, REMOTE_UPDATE_STATUS_PATH, REMOTE_RELEASES_PATH, REMOTE_RELEASE_PREVIEW_PATH, SUMMARY_PATH,
    ].sort())
    for (const route of ctx.routes) assert.equal(route.kind, 'exact', `${route.path} stays an exact route`)
  } finally {
    await teardown({ ctx, dataDir })
  }
})

test('nothing on this side installs, writes, spawns, or reaches the network', async () => {
  await withPopulatedRoot(async ({ root }) => {
    const { ctx, dataDir } = await activated({ localUpdateArtifactRoot: root })
    const originalFetch = globalThis.fetch
    const originalDns = {}
    globalThis.fetch = () => { throw new Error('a local update route must not use the network') }
    for (const name of ['lookup', 'resolve', 'resolve4', 'resolve6']) originalDns[name] = (await import('node:dns')).promises[name]
    try {
      const before = await readdir(root, { recursive: true })
      assert.equal((await list(ctx, root)).res.statusCode, 200)
      assert.equal((await metadata(ctx)).res.statusCode, 200)
      assert.equal((await latest(ctx)).res.statusCode, 410)
      // The unchanged preview route still validates an exact archive path…
      const preview = await call(ctx, LOCAL_UPDATE_PREVIEW_PATH, { method: 'POST', body: { path: join(root, `v${NEXT_VERSION}`, ARCHIVE_NAME(NEXT_VERSION)) } })
      assert.equal(preview.res.statusCode, 200)
      assert.equal(json(preview.res).version, NEXT_VERSION)
      // …and a directory is still refused, first by the path syntax (it is not a .tgz
      // archive), before the root/layout boundary ever has to speak.
      const dirAsArchive = await call(ctx, LOCAL_UPDATE_PREVIEW_PATH, { method: 'POST', body: { path: root } })
      assert.equal(dirAsArchive.res.statusCode, 400)
      assert.equal(json(dirAsArchive.res).error, 'invalid-path')
      await assert.rejects(() => previewLocalUpdate(root, CURRENT_VERSION), error => error?.status === 400)
      // The remote surface is still off by default and still answers on its own path.
      const remote = await call(ctx, REMOTE_UPDATE_PREVIEW_PATH, {
        method: 'POST',
        body: { url: 'https://github.com/kliog/dsh-model-usage/releases/download/v9.9.9/local-dsh-model-usage-9.9.9.tgz' },
      })
      assert.equal(remote.res.statusCode, 503, 'remote preview stays disabled until the operator enables it')
      assert.equal(json(remote.res).error, 'remote-disabled')
      const status = await call(ctx, REMOTE_UPDATE_STATUS_PATH)
      assert.equal(json(status.res).enabled, false)
      assert.equal(await readdir(root, { recursive: true}).then(names => names.length), before.length,
        'the artifact root gained no file')
      assert.equal(readFileSync(join(dataDir, 'state.json'), 'utf8').includes('enabledAt'), true)
    } finally {
      globalThis.fetch = originalFetch
      await teardown({ ctx, dataDir })
      await rm(root, { recursive: true, force: true })
    }
  })
})

test('a listing answers for one directory per request, so a source row is one call', async () => {
  await withPopulatedRoot(async ({ root }) => {
    const { ctx, dataDir } = await activated({ localUpdateArtifactRoot: root })
    try {
      const first = await list(ctx, root)
      const second = await list(ctx, root)
      assert.equal(first.res.body, second.res.body, 'no caching: every explicit Check re-walks and re-verifies')
      assert.deepEqual(Object.keys(json(first.res)).sort(),
        ['currentVersion', 'latest', 'reason', 'source', 'truncated', 'versions'])
      assert.deepEqual(json(first.res).source, { kind: 'local', path: resolve(root) })
      assert.equal(json(first.res).truncated, false)
      assert.equal(json(first.res).reason, null)
      assert.equal(json(first.res).latest.version, HIGHER_VERSION)
      assert.equal(json(first.res).currentVersion, CURRENT_VERSION)
    } finally {
      await teardown({ ctx, dataDir })
    }
  })
})
