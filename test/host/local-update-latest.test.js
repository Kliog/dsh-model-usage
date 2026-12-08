/**
 * Source: 0.2.11 host contract (explicit-directory discovery).
 * Newest-archive RULE tests plus the 0.2.11 retirement of the implicit check:
 * exact route wiring, the trust fence ordering, the shape-governed bounded scan,
 * the three-way version binding, the SHA256SUMS.txt verification, candidate
 * skipping, the host-side ALLOW-LIST that bounds an explicit `dir`, and the
 * read-only guarantee.
 *
 * 0.2.11 keeps every scan rule below, but reachable only through
 * `GET local-update/versions?dir=<permitted root>`: `GET local-update/latest` is
 * retired (410, zero filesystem), and the 0.2.6…0.2.10 implicit root picker is
 * gone, so a request can never make this Host list a directory it did not name.
 *
 * Every archive is generated in a temporary directory. No real package,
 * profile, service, registry, or ledger is touched, and nothing is installed.
 *
 * @module usage-host/test/host/local-update-latest
 */

import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { chmod, lstat, mkdir, mkdtemp, readFile, readdir, rm, symlink, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { dirname, isAbsolute, join, resolve } from 'node:path'
import { test } from 'node:test'
import { gzipSync } from 'node:zlib'

import {
  ARTIFACT_ORIGIN_CONFIG,
  ARTIFACT_ORIGIN_ENV,
  ARTIFACT_ORIGIN_WORKSPACE,
  ARTIFACT_ROOT_ENV,
  LOCAL_UPDATE_DISCOVERY,
  LOCAL_UPDATE_LATEST_PATH,
  LOCAL_UPDATE_METADATA_PATH,
  LOCAL_UPDATE_PACKAGE,
  LOCAL_UPDATE_PREVIEW_PATH,
  LOCAL_UPDATE_VERSIONS_PATH,
  SUMMARY_PATH,
  apply,
  allowedArtifactRoots,
  artifactRootCandidates,
  documentsFromUserDirs,
  latestLocalUpdate,
  permittedArtifactRoots,
  previewLocalUpdate,
  resolveExplicitArtifactRoot,
} from '../../src/host/index.js'

import { OWNER_PEER, REFUSALS, RouteFakeCtx, assertFenceRefused, assertRouteDeclaredProtected } from './route-harness.js'

// The running version comes from the assembled package, exactly as `apply`
// reads it, so the fixtures never hard-code a release number.
const CURRENT_VERSION = JSON.parse(readFileSync(new URL('../../package.json', import.meta.url), 'utf8')).version
const NEXT_VERSION = (() => {
  const [major, minor, patch] = CURRENT_VERSION.split('.').map(Number)
  return `${major}.${minor}.${patch + 1}`
})()
const HIGHER_VERSION = (() => {
  const [major, minor, patch] = CURRENT_VERSION.split('.').map(Number)
  return `${major}.${minor + 1}.0`
})()

const ARCHIVE_NAME = version => `local-dsh-model-usage-${version}.tgz`

// The shared 0.2.14 carrier adapter: it hands the handler a Peer, keeps the installer behind
// a tripwire, and supplies no `connection` service — a route that tried to re-admit its own
// request would throw here rather than silently pass.
const FakeCtx = class extends RouteFakeCtx {
  /**
   * @param {{ peer?: { principal?: { kind?: string } } | null, warnings?: string[] }} [overrides]
   */
  constructor(options = {}) {
    super({
      tripwires: { pluginManager: 'the local update check must never touch pluginManager' },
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
  constructor({ method = 'GET', url = LOCAL_UPDATE_LATEST_PATH, headers = {}, body = '' } = {}) {
    this.method = method
    this.url = url
    this.headers = headers
    this.destroyed = false
    this.#body = body
  }

  #body

  [Symbol.asyncIterator]() {
    return (async function * () {
      if (this.#body.length > 0) yield Buffer.from(this.#body)
    }).call(this)
  }

  destroy() { this.destroyed = true }
}

function routeFor(ctx, path) {
  const route = ctx.routes.find(candidate => candidate.path === path)
  assert.ok(route !== undefined, `route ${path} not registered`)
  return route
}

/**
 * Activate against a throwaway ledger directory and an explicit host-side
 * artifact root, so no test can scan the real workspace by accident.
 * @param {string} root
 * @param {{ peer?: { principal?: { kind?: string } } | null, config?: Record<string, unknown>,
 *   warnings?: string[] }} [overrides]
 */
async function activated(root, { peer = OWNER_PEER, config, warnings } = {}) {
  const dataDir = await mkdtempSafe('dsh-model-usage-latest-data-')
  const ctx = new FakeCtx({ peer, warnings })
  await apply(ctx, { dataDir, localUpdateArtifactRoot: root, ...config })
  ctx.artifactRoot = isAbsolute(String(root)) ? resolve(root) : String(root)
  return { ctx, dataDir }
}

/**
 * One EXPLICIT-directory listing, the only route in 0.2.11 that can walk a root.
 * @param {object} ctx
 * @param {string} [root] - the directory to name in the query; defaults to the
 *   root this test configured, i.e. exactly what an explicit source row carries.
 */
async function listVersions(ctx, root = ctx.artifactRoot) {
  const req = new FakeReq({
    method: 'GET',
    url: `${LOCAL_UPDATE_VERSIONS_PATH}?dir=${encodeURIComponent(String(root))}`,
  })
  const res = new FakeRes()
  await ctx.dispatch(LOCAL_UPDATE_VERSIONS_PATH, req, res)
  return { req, res }
}

async function mkdtempSafe(prefix) {
  const { mkdtemp } = await import('node:fs/promises')
  return await mkdtemp(join(tmpdir(), prefix))
}

async function latest(ctx, { method = 'GET', url = LOCAL_UPDATE_LATEST_PATH, headers, body } = {}) {
  const req = new FakeReq({
    method,
    url,
    headers: headers ?? (body === undefined ? {} : { 'content-type': 'application/json' }),
    body: body === undefined ? '' : typeof body === 'string' ? body : JSON.stringify(body),
  })
  const res = new FakeRes()
  await ctx.dispatch(LOCAL_UPDATE_LATEST_PATH, req, res)
  return { req, res }
}

/** One metadata GET: the non-scanning current-version context. */
async function metadata(ctx, { method = 'GET', url = LOCAL_UPDATE_METADATA_PATH } = {}) {
  const req = new FakeReq({ method, url })
  const res = new FakeRes()
  await ctx.dispatch(LOCAL_UPDATE_METADATA_PATH, req, res)
  return { req, res }
}

function json(res) {
  return JSON.parse(res.body)
}

// ---------------------------------------------------------------------------
// Archive fixtures
// ---------------------------------------------------------------------------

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

function manifestText(version, overrides = {}) {
  return JSON.stringify({
    name: LOCAL_UPDATE_PACKAGE,
    version,
    dsh: { bundle: { patch: './cordis.patch.yml' } },
    ...overrides,
  })
}

/**
 * Build one archive body for a given version. `raw` bypasses the builders so a
 * test can drop a non-gzip or foreign-content file into the layout.
 * @param {string} version
 * @param {Record<string, unknown>} [overrides] - manifest overrides
 */
function archiveBytes(version, overrides = {}) {
  return tgz([tarEntry('package/package.json', manifestText(version, overrides))])
}

/**
 * Write one artifact into the official layout:
 * `<root>/v<version>/<package>-<version>.tgz` plus its `SHA256SUMS.txt`.
 * @param {string} root
 * @param {string} version
 * @param {{ bytes?: Buffer, dirName?: string, fileName?: string,
 *   sums?: string | null, sumsName?: string }} [options]
 * @returns {Promise<{ dir: string, path: string, digest: string, sumsPath: string }>}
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
  const sumsPath = join(dir, 'SHA256SUMS.txt')
  if (options.sums !== null) {
    const line = options.sums ?? `${digest}  ${fileName}`
    await writeFile(sumsPath, `${line}\n`)
  }
  return { dir, path, digest, sumsPath }
}

async function snapshotTree(root) {
  const walk = async (dir, prefix) => {
    let entries
    try {
      entries = await readdir(dir, { withFileTypes: true })
    } catch {
      return []
    }
    const lines = []
    for (const entry of entries.sort((a, b) => (a.name < b.name ? -1 : 1))) {
      const name = `${prefix}/${entry.name}`
      lines.push(entry.isDirectory() ? `${name}/` : `${name}:${await digestOf(join(dir, entry.name))}`)
    }
    for (const entry of entries.sort((a, b) => (a.name < b.name ? -1 : 1))) {
      if (entry.isDirectory()) lines.push(...await walk(join(dir, entry.name), `${prefix}/${entry.name}`))
    }
    return lines
  }
  return (await walk(root, '')).join('\n')
}

async function digestOf(path) {
  try {
    return createHash('sha256').update(await readFile(path)).digest('hex')
  } catch {
    return 'unreadable'
  }
}

async function withRoot(run) {
  const root = await mkdtempSafe('dsh-model-usage-latest-root-')
  try {
    return await run(root)
  } finally {
    await rm(root, { recursive: true, force: true })
  }
}

// ---------------------------------------------------------------------------
// Route wiring and the trust fence
// ---------------------------------------------------------------------------

test('apply registers the nine exact routes and the retired check answers 410', async () => {
  await withRoot(async (root) => {
    const { ctx, dataDir } = await activated(root)
    try {
      assert.equal(ctx.routes.length, 9)
      assert.equal(routeFor(ctx, SUMMARY_PATH).kind, 'exact')
      assert.equal(routeFor(ctx, LOCAL_UPDATE_PREVIEW_PATH).kind, 'exact')
      assert.equal(routeFor(ctx, LOCAL_UPDATE_VERSIONS_PATH).kind, 'exact')
      assert.equal(routeFor(ctx, LOCAL_UPDATE_METADATA_PATH).kind, 'exact')
      const route = routeFor(ctx, LOCAL_UPDATE_LATEST_PATH)
      assert.equal(route.kind, 'exact')
      assert.equal(
        ctx.effects.filter(effect => effect.label.includes(LOCAL_UPDATE_LATEST_PATH)).length,
        1,
        'the retired path registers exactly one effect',
      )

      // Retired means retired for every method: a stable 410 JSON refusal, never a
      // scan, never a 405 that an old caller could mistake for a retryable state.
      for (const method of ['GET', 'POST', 'PUT', 'DELETE', 'HEAD', 'PATCH']) {
        const { res } = await latest(ctx, { method })
        assert.equal(res.statusCode, 410, `${method} must be refused as retired`)
        assert.deepEqual(json(res), {
          error: 'retired',
          message: 'the implicit newest-artifact check is retired; list one explicit artifact directory instead',
        })
        assert.equal(res.headers.get('Cache-Control'), 'no-store')
        assert.match(res.headers.get('Content-Type'), /application\/json/)
      }
      assert.deepEqual(ctx.warnings, [], 'the retired path never reaches the scan')
    } finally {
      for (const effect of ctx.effects) effect.disposer()
      await rm(dataDir, { recursive: true, force: true })
    }
  })
})

test('the owner fence runs before the method check and before any scan', async () => {
  await withRoot(async (root) => {
    await writeArtifact(root, NEXT_VERSION)
    for (const { label, peer } of REFUSALS) {
      const { ctx, dataDir } = await activated(root, { peer })
      try {
        for (const method of ['GET', 'POST']) {
          const { res } = await latest(ctx, { method })
          // The retired path answers 410 to its owner and 403 to everyone else: the fence
          // runs first, so a stranger cannot even learn that the route was retired.
          assertFenceRefused(res, `${label}: ${method} latest`)
          assert.equal(res.headers.get('Allow'), undefined, `${label}: the fence answers before 405`)
        }
        const listed = await listVersions(ctx)
        assertFenceRefused(listed.res, `${label}: versions`)
        const meta = await metadata(ctx)
        assertFenceRefused(meta.res, `${label}: metadata`)
        assert.deepEqual(ctx.warnings, [], `${label}: a refused request must not reach the scan`)
      } finally {
        for (const effect of ctx.effects) effect.disposer()
        await rm(dataDir, { recursive: true, force: true })
      }
    }
  })
})

test('the retired route is still carrier-admitted, not silently public', async () => {
  await withRoot(async (root) => {
    const { ctx, dataDir } = await activated(root)
    try {
      assert.equal(ctx.routes.length, 9)
      for (const route of ctx.routes) assertRouteDeclaredProtected(route)
      // 410 is the owner's answer: retirement is a behaviour change, never an opening.
      const { res } = await latest(ctx)
      assert.equal(res.statusCode, 410)
      assert.equal(ctx.connection, undefined)
    } finally {
      for (const effect of ctx.effects) effect.disposer()
      await rm(dataDir, { recursive: true, force: true })
    }
  })
})

test('no request input can name a root on the retired path: query and body are ignored', async () => {
  await withRoot(async (trustedRoot) => {
    await withRoot(async (outsideRoot) => {
      // A complete, verified archive exists OUTSIDE the permitted root.
      await writeArtifact(outsideRoot, NEXT_VERSION)
      const { ctx, dataDir } = await activated(trustedRoot)
      try {
        const queries = [
          `?localUpdateArtifactRoot=${encodeURIComponent(outsideRoot)}`,
          `?root=${encodeURIComponent(outsideRoot)}`,
          `?dir=${encodeURIComponent(outsideRoot)}`,
          `?path=${encodeURIComponent(join(outsideRoot, `v${NEXT_VERSION}`, ARCHIVE_NAME(NEXT_VERSION)))}`,
          `?artifactRoot=${encodeURIComponent(outsideRoot)}`,
        ]
        for (const query of queries) {
          const { res } = await latest(ctx, { url: `${LOCAL_UPDATE_LATEST_PATH}${query}` })
          assert.equal(res.statusCode, 410, `${query} cannot revive a retired scan`)
          assert.deepEqual(json(res).error, 'retired')
        }
        const posted = await latest(ctx, { method: 'GET', body: JSON.stringify({ root: outsideRoot }) })
        assert.equal(posted.res.statusCode, 410, 'a GET body is never read')
        assert.ok(!String(posted.res.body).includes(NEXT_VERSION), 'no archive is named by the retired path')
      } finally {
        for (const effect of ctx.effects) effect.disposer()
        await rm(dataDir, { recursive: true, force: true })
      }
    })
  })
})

// ---------------------------------------------------------------------------
// Newest-wins
// ---------------------------------------------------------------------------

test('the highest newer verified archive wins, numeric order not lexical', async () => {
  await withRoot(async (root) => {
    // One genuinely newer archive plus two lexical decoys: the running version
    // (not newer, so it must be refused) and an older release whose directory
    // name sorts ABOVE the winner under a plain string compare
    // ("v0.2.9" > "v0.2.1x"). Written version-agnostically so the release bump
    // cannot silently turn the winner into a `not-newer` candidate.
    await writeArtifact(root, NEXT_VERSION)
    await writeArtifact(root, CURRENT_VERSION)
    await writeArtifact(root, '0.2.9')
    const { ctx, dataDir } = await activated(root)
    try {
      // 0.2.11: the newest strictly-newer verified archive is a FIELD of the
      // explicit listing, not a route a page has to fire blind.
      const { res } = await listVersions(ctx)
      assert.equal(res.statusCode, 200)
      const update = json(res).latest
      assert.ok(update, 'a newer archive must be named')
      assert.equal(update.version, NEXT_VERSION, `${NEXT_VERSION} outranks the running ${CURRENT_VERSION} and the lexical decoy v0.2.9`)
      assert.equal(update.name, LOCAL_UPDATE_PACKAGE)
      assert.equal(update.path, resolve(join(root, `v${NEXT_VERSION}`, ARCHIVE_NAME(NEXT_VERSION))))
      assert.ok(isAbsolute(update.path))
      assert.equal(update.spec, `file:${update.path}`)
      // Byte-identical to what the unchanged preview route returns, and to the
      // retained newest-archive rule: retirement changed no selection semantics.
      const preview = await previewLocalUpdate(update.path, CURRENT_VERSION)
      assert.deepEqual({ ...preview }, { spec: update.spec, name: update.name, version: update.version })
      assert.deepEqual(await latestLocalUpdate(root, CURRENT_VERSION), update)
    } finally {
      for (const effect of ctx.effects) effect.disposer()
      await rm(dataDir, { recursive: true, force: true })
    }
  })
})

test('a prerelease directory outranks a lower release but not its own release', async () => {
  await withRoot(async (root) => {
    await writeArtifact(root, NEXT_VERSION)
    await writeArtifact(root, '0.3.0-rc.1')
    const rc = await latestLocalUpdate(root, CURRENT_VERSION)
    assert.equal(rc?.version, '0.3.0-rc.1', 'a prerelease outranks the 0.2.x line')
    await writeArtifact(root, HIGHER_VERSION)
    const final = await latestLocalUpdate(root, CURRENT_VERSION)
    assert.equal(final?.version, HIGHER_VERSION, 'the release outranks its own prerelease')
  })
})

test('newest-of-many follows SemVer precedence through the retained rule', async () => {
  await withRoot(async (root) => {
    await writeArtifact(root, NEXT_VERSION)
    await writeArtifact(root, HIGHER_VERSION)
    const found = await latestLocalUpdate(root, CURRENT_VERSION)
    assert.equal(found?.version, HIGHER_VERSION)
    // With a running version above both, nothing is newer.
    assert.equal(await latestLocalUpdate(root, '9.9.9'), null)
  })
})

// ---------------------------------------------------------------------------
// No candidate
// ---------------------------------------------------------------------------

test('no candidate: empty root, missing root, and nothing matching the layout', async () => {
  await withRoot(async (root) => {
    const { ctx, dataDir } = await activated(root)
    try {
      assert.deepEqual(json((await listVersions(ctx)).res).versions, [], 'empty root lists nothing')
      assert.equal(json((await listVersions(ctx)).res).latest, null, 'an empty root offers no newest archive')
      assert.equal(json((await latest(ctx)).res).error, 'retired', 'and the implicit path stays retired')
    } finally {
      for (const effect of ctx.effects) effect.disposer()
      await rm(dataDir, { recursive: true, force: true })
    }
  })

  const missing = join(await mkdtempSafe('dsh-model-usage-latest-parent-'), 'artifacts')
  // A permitted-but-absent directory is an explicit refusal, never a silent
  // empty answer and never a fall-through to some other root.
  assert.deepEqual(
    await resolveExplicitArtifactRoot({
      config: { localUpdateArtifactRoot: missing }, userDirs: '', values: [missing],
    }),
    { ok: false, status: 404, code: 'dir-unavailable', message: 'the artifact directory is not a listable directory' },
  )
  assert.equal(await latestLocalUpdate(missing, CURRENT_VERSION), null)
  await rm(dirname(missing), { recursive: true, force: true })

  await withRoot(async (root) => {
    // Everything in this root is a shape violation, so nothing is scanned.
    await writeArtifact(root, NEXT_VERSION, { dirName: 'v0.2', fileName: ARCHIVE_NAME(NEXT_VERSION) })
    await writeArtifact(root, NEXT_VERSION, { fileName: `local-dsh-model-usage-${NEXT_VERSION}.tar.gz` })
    await writeArtifact(root, NEXT_VERSION, { fileName: `local-session-reminder-${NEXT_VERSION}.tgz` })
    await mkdir(join(root, 'vNotAVersions'), { recursive: true })
    await writeFile(join(root, 'nested'), 'x')
    // A loose tarball directly under the root is not the documented layout.
    await writeFile(join(root, ARCHIVE_NAME(NEXT_VERSION)), archiveBytes(NEXT_VERSION))
    // Dir version must equal file version.
    await writeArtifact(root, NEXT_VERSION, { dirName: 'v9.9.9', fileName: ARCHIVE_NAME(NEXT_VERSION) })
    // Nested one level too deep.
    await writeArtifact(join(root, 'deeper'), NEXT_VERSION)
    assert.equal(await latestLocalUpdate(root, CURRENT_VERSION), null)
  })
})

test('an archive whose manifest version contradicts its name is skipped', async () => {
  await withRoot(async (root) => {
    await writeArtifact(root, NEXT_VERSION, { bytes: archiveBytes('8.8.8') })
    assert.equal(await latestLocalUpdate(root, CURRENT_VERSION), null)
  })
})

test('a wrong-package or non-bundle archive is skipped, never offered', async () => {
  await withRoot(async (root) => {
    await writeArtifact(root, HIGHER_VERSION, {
      bytes: tgz([tarEntry('package/package.json', JSON.stringify({
        name: '@local/dsh-something-else',
        version: HIGHER_VERSION,
        dsh: { bundle: { patch: './cordis.patch.yml' } },
      }))]),
    })
    await writeArtifact(root, '0.4.0', {
      bytes: tgz([tarEntry('package/package.json', JSON.stringify({
        name: LOCAL_UPDATE_PACKAGE,
        version: '0.4.0',
      }))]),
    })
    assert.equal(await latestLocalUpdate(root, CURRENT_VERSION), null)

    // A good one below them still wins, because those faults skip and continue.
    await writeArtifact(root, NEXT_VERSION)
    const found = await latestLocalUpdate(root, CURRENT_VERSION)
    assert.equal(found?.version, NEXT_VERSION)
  })
})

test('equal and older versions are not newer, so nothing is offered', async () => {
  await withRoot(async (root) => {
    await writeArtifact(root, CURRENT_VERSION)
    await writeArtifact(root, '0.0.1')
    assert.equal(await latestLocalUpdate(root, CURRENT_VERSION), null)
  })
})

// ---------------------------------------------------------------------------
// Checksum verification
// ---------------------------------------------------------------------------

test('a bad digest is skipped and the next-lower valid archive wins', async () => {
  await withRoot(async (root) => {
    await writeArtifact(root, NEXT_VERSION)
    const corrupted = await writeArtifact(root, HIGHER_VERSION, { sums: null })
    await writeFile(corrupted.sumsPath, `${'0'.repeat(64)}  ${ARCHIVE_NAME(HIGHER_VERSION)}\n`)
    const found = await latestLocalUpdate(root, CURRENT_VERSION)
    assert.equal(found?.version, NEXT_VERSION, 'the digest mismatch must not hide the good archive')

    // With nothing but the corrupt archive left, the answer is null, not an
    // error, because a candidate fault is never a route failure.
    await rm(corrupted.dir, { recursive: true, force: true })
    await rm(join(root, `v${NEXT_VERSION}`), { recursive: true, force: true })
    await writeArtifact(root, HIGHER_VERSION, { sums: null })
    await writeFile(join(root, `v${HIGHER_VERSION}`, 'SHA256SUMS.txt'), `${'0'.repeat(64)}  ${ARCHIVE_NAME(HIGHER_VERSION)}\n`)
    assert.equal(await latestLocalUpdate(root, CURRENT_VERSION), null)
  })
})

test('a tampered archive body fails the digest even when the name is right', async () => {
  await withRoot(async (root) => {
    const artifact = await writeArtifact(root, NEXT_VERSION)
    await writeFile(artifact.path, `${archiveBytes(NEXT_VERSION).subarray(0, 20)}tampered`)
    assert.equal(await latestLocalUpdate(root, CURRENT_VERSION), null)
    assert.equal(artifact.dir, artifact.dir)
  })
})

test('a missing or unusable checksum manifest skips the candidate', async () => {
  await withRoot(async (root) => {
    const noManifest = await writeArtifact(root, HIGHER_VERSION, { sums: null })
    await rm(noManifest.sumsPath, { force: true })
    assert.equal(await latestLocalUpdate(root, CURRENT_VERSION), null)

    await writeArtifact(root, NEXT_VERSION)
    const found = await latestLocalUpdate(root, CURRENT_VERSION)
    assert.equal(found?.version, NEXT_VERSION, 'the version directory without a manifest is skipped')
  })
})

test('manifest entries are matched by the exact file name', async () => {
  await withRoot(async (root) => {
    const bytes = archiveBytes(NEXT_VERSION)
    const digest = createHash('sha256').update(bytes).digest('hex')
    // Correct digest recorded under a different name: not a match.
    await writeArtifact(root, NEXT_VERSION, { sums: null, bytes })
    const dir = join(root, `v${NEXT_VERSION}`)
    await writeFile(join(dir, 'SHA256SUMS.txt'), `${digest}  something-else-${NEXT_VERSION}.tgz\n${digest}  ${ARCHIVE_NAME(NEXT_VERSION)}\n`)
    assert.equal((await latestLocalUpdate(root, CURRENT_VERSION))?.version, NEXT_VERSION)

    // Binary-mode marker (star before the name) and uppercase hex both work.
    await writeFile(join(dir, 'SHA256SUMS.txt'), `${digest.toUpperCase()} *${ARCHIVE_NAME(NEXT_VERSION)}\n`)
    assert.equal((await latestLocalUpdate(root, CURRENT_VERSION))?.version, NEXT_VERSION)

    // A path prefix is not the portable form and never matches.
    await writeFile(join(dir, 'SHA256SUMS.txt'), `${digest}  ./${ARCHIVE_NAME(NEXT_VERSION)}\n`)
    assert.equal(await latestLocalUpdate(root, CURRENT_VERSION), null)

    // An unparseable manifest is a candidate fault, not a route failure.
    await writeFile(join(dir, 'SHA256SUMS.txt'), 'not-a-checksum-file\n')
    assert.equal(await latestLocalUpdate(root, CURRENT_VERSION), null)
  })
})

test('an oversize archive is skipped without a 500', async () => {
  await withRoot(async (root) => {
    await writeArtifact(root, NEXT_VERSION)
    const big = Buffer.alloc(17 * 1024 * 1024, 7)
    const artifact = await writeArtifact(root, HIGHER_VERSION, { bytes: big })
    assert.equal(artifact.path.includes(HIGHER_VERSION), true)
    const found = await latestLocalUpdate(root, CURRENT_VERSION)
    assert.equal(found?.version, NEXT_VERSION, 'the oversize candidate is skipped, the good one wins')
  })
})

// ---------------------------------------------------------------------------
// Symlinks and directory types
// ---------------------------------------------------------------------------

test('symlinked archives, version directories and roots are refused, never followed', async () => {
  await withRoot(async (root) => {
    await writeArtifact(root, NEXT_VERSION)
    const good = join(root, `v${NEXT_VERSION}`, ARCHIVE_NAME(NEXT_VERSION))

    // A symlink standing in for a newer archive.
    const newerDir = join(root, `v${HIGHER_VERSION}`)
    await mkdir(newerDir, { recursive: true })
    await symlink(good, join(newerDir, ARCHIVE_NAME(HIGHER_VERSION)))
    await writeFile(join(newerDir, 'SHA256SUMS.txt'), `0000000000000000000000000000000000000000000000000000000000000000  ${ARCHIVE_NAME(HIGHER_VERSION)}\n`)
    const found = await latestLocalUpdate(root, CURRENT_VERSION)
    assert.equal(found?.version, NEXT_VERSION, 'the symlinked candidate is skipped, not followed')
    assert.equal(found?.path, resolve(good))

    // A symlinked version directory is not a version directory.
    const outside = await mkdtempSafe('dsh-model-usage-latest-outside-')
    await writeArtifact(outside, '0.9.0')
    await symlink(join(outside, 'v0.9.0'), join(root, 'v0.9.0'), 'dir')
    assert.equal((await latestLocalUpdate(root, CURRENT_VERSION))?.version, NEXT_VERSION)

    // A symlinked root is refused by the allow-list check and by the scan itself.
    const linkRoot = `${await mkdtempSafe('dsh-model-usage-latest-linkparent-')}/link`
    await symlink(root, linkRoot, 'dir')
    const linked = await resolveExplicitArtifactRoot({
      config: { localUpdateArtifactRoot: linkRoot }, userDirs: '', values: [linkRoot],
    })
    assert.equal(linked.ok, false)
    assert.equal(linked.code, 'dir-unavailable', '0.2.11 never follows a symlinked artifact root')
    assert.equal(await latestLocalUpdate(linkRoot, CURRENT_VERSION), null)
    await rm(outside, { recursive: true, force: true })
  })
})

test('a non-directory path cannot serve as a root', async () => {
  const parent = await mkdtempSafe('dsh-model-usage-latest-file-root-')
  try {
    const file = join(parent, 'artifacts')
    await writeFile(file, 'not a directory')
    for (const named of [file, join(parent, 'missing')]) {
      const decision = await resolveExplicitArtifactRoot({
        config: { localUpdateArtifactRoot: named }, userDirs: '', values: [named],
      })
      assert.equal(decision.ok, false, `${named} cannot serve as a root`)
      assert.equal(decision.code, 'dir-unavailable')
    }
    assert.equal(await latestLocalUpdate(file, CURRENT_VERSION), null)
  } finally {
    await rm(parent, { recursive: true, force: true })
  }
})

// ---------------------------------------------------------------------------
// Root precedence: host-side facts only
// ---------------------------------------------------------------------------

test('the environment variable and the config key each bound the permitted root', async () => {
  await withRoot(async (root) => {
    await writeArtifact(root, NEXT_VERSION)
    const previous = process.env[ARTIFACT_ROOT_ENV]
    process.env[ARTIFACT_ROOT_ENV] = root
    try {
      // The env root is the ONLY permitted root, and it carries its origin.
      assert.deepEqual(allowedArtifactRoots({ config: {}, env: process.env, userDirs: '' }),
        [{ path: root, origin: ARTIFACT_ORIGIN_ENV }])
      assert.deepEqual((await listVersionsForEnv(root)).slice(0, 1), [NEXT_VERSION], 'the env root lists through an explicit dir')
    } finally {
      if (previous === undefined) delete process.env[ARTIFACT_ROOT_ENV]
      else process.env[ARTIFACT_ROOT_ENV] = previous
    }
    const found = await latestLocalUpdate(root, CURRENT_VERSION)
    assert.equal(found?.version, NEXT_VERSION)
  })
})

/** List one explicitly named env root through a throwaway activation. */
async function listVersionsForEnv(root) {
  const { ctx, dataDir } = await activated(root)
  try {
    const { res } = await listVersions(ctx, root)
    assert.equal(res.statusCode, 200)
    return json(res).versions.map(entry => entry.version)
  } finally {
    for (const effect of ctx.effects) effect.disposer()
    await rm(dataDir, { recursive: true, force: true })
  }
}

test('config outranks the environment, and an explicit root never falls through', async () => {
  await withRoot(async (trustedRoot) => {
    await withRoot(async (envRoot) => {
      await writeArtifact(trustedRoot, NEXT_VERSION)
      await writeArtifact(envRoot, HIGHER_VERSION)
      assert.deepEqual(
        allowedArtifactRoots({
          config: { localUpdateArtifactRoot: trustedRoot },
          env: { [ARTIFACT_ROOT_ENV]: envRoot },
          userDirs: '',
        }),
        [{ path: trustedRoot, origin: ARTIFACT_ORIGIN_CONFIG }],
        'the row config is consulted before the environment, and the env root is NOT added to the list',
      )
      assert.deepEqual(
        (await resolveExplicitArtifactRoot({
          config: { localUpdateArtifactRoot: trustedRoot },
          env: { [ARTIFACT_ROOT_ENV]: envRoot },
          userDirs: '',
          values: [envRoot],
        })).code,
        'dir-not-allowed',
        'a root the row config did not name is refused, not scanned',
      )
      assert.deepEqual(
        allowedArtifactRoots({
          config: {},
          env: { [ARTIFACT_ROOT_ENV]: envRoot },
          home: '/home/other',
          cwd: '/srv/dsh',
          userDirs: '',
        }),
        [{ path: envRoot, origin: ARTIFACT_ORIGIN_ENV }],
        'the environment variable alone bounds the list: no derived candidate survives behind it',
      )
      // An explicit but unusable root stops the search: no derived fallback,
      // so a typo can never make the check scan some other directory.
      const parent = await mkdtempSafe('dsh-model-usage-latest-explicit-')
      try {
        assert.deepEqual(
          allowedArtifactRoots({
            config: { localUpdateArtifactRoot: join(parent, 'typo-artifacts') },
            env: { [ARTIFACT_ROOT_ENV]: envRoot },
            home: parent,
            cwd: envRoot,
            userDirs: '',
          }).map(entry => entry.path),
          [join(parent, 'typo-artifacts')],
          'a missing explicit root is not replaced by a derived one',
        )
        const typo = await resolveExplicitArtifactRoot({
          config: { localUpdateArtifactRoot: join(parent, 'typo-artifacts') },
          env: { [ARTIFACT_ROOT_ENV]: envRoot },
          home: parent,
          cwd: envRoot,
          userDirs: '',
          values: [envRoot],
        })
        assert.equal(typo.code, 'dir-not-allowed', 'the env root stays unreachable when the typo narrows the list')
        assert.deepEqual(
          allowedArtifactRoots({
            config: { localUpdateArtifactRoot: 'relative/artifacts' },
            env: { [ARTIFACT_ROOT_ENV]: envRoot },
            home: parent,
            cwd: envRoot,
            userDirs: '',
          }),
          [],
          'a relative explicit root empties the list: nothing is permitted, nothing is resolved against cwd',
        )
        const relative = await resolveExplicitArtifactRoot({
          config: { localUpdateArtifactRoot: 'relative/artifacts' },
          env: { [ARTIFACT_ROOT_ENV]: envRoot },
          home: parent,
          cwd: envRoot,
          userDirs: '',
          values: [envRoot],
        })
        assert.equal(relative.ok, false)
        assert.equal(relative.code, 'dir-not-allowed', 'even an existing directory is refused when the list is empty')
      } finally {
        await rm(parent, { recursive: true, force: true })
      }
      // The pure candidate list is absolute-only and derived from host facts.
      const candidates = artifactRootCandidates({
        config: { localUpdateArtifactRoot: 'artifacts' },
        env: { [ARTIFACT_ROOT_ENV]: 'relative/too' },
        home: '/home/tester',
        cwd: '/srv/dsh',
        userDirs: '',
      })
      assert.deepEqual(candidates, [
        join('/home/tester', 'Documents', 'deepseek-harness', 'default-workspace', 'artifacts'),
        join('/home/tester', '文档', 'deepseek-harness', 'default-workspace', 'artifacts'),
        join('/srv/dsh', 'artifacts'),
        join('/srv', 'artifacts'),
        '/artifacts',
      ])
      assert.equal(candidates.some(value => !isAbsolute(value)), false)
      assert.equal(candidates.some(value => value.includes('artifacts') && value.startsWith('relative')), false)
    })
  })
})

test('the official workspace is derived from the XDG Documents directory', async () => {
  const candidates = artifactRootCandidates({
    config: {},
    env: { XDG_DOCUMENTS_DIR: '/srv/Documents' },
    home: '/home/tester',
    cwd: '/home/tester',
    userDirs: '',
  })
  assert.equal(candidates[0], '/srv/Documents/deepseek-harness/default-workspace/artifacts')
  const fromFile = artifactRootCandidates({
    config: {},
    env: {},
    home: '/home/tester',
    cwd: '/nowhere',
    userDirs: '# comment\nXDG_DOCUMENTS_DIR="$HOME/文档"\n',
  })
  assert.equal(fromFile[0], join('/home/tester', '文档', 'deepseek-harness', 'default-workspace', 'artifacts'))
  assert.equal(documentsFromUserDirs('XDG_DOCUMENTS_DIR="$HOME/文档"', '/home/tester'), resolve('/home/tester/文档'))
  assert.equal(documentsFromUserDirs("XDG_DOCUMENTS_DIR='/abs/Docs'", '/home/tester'), '/abs/Docs')
  assert.equal(documentsFromUserDirs('XDG_DOCUMENTS_DIR=$HOME/文档', '/home/tester'), resolve('/home/tester/文档'))
  assert.equal(documentsFromUserDirs('XDG_DOCUMENTS_DIR=relative', '/home/tester'), undefined)
  assert.equal(documentsFromUserDirs('XDG_DOCUMENTS_DIR="$HOME"', '/home/tester'), undefined)
  assert.equal(documentsFromUserDirs('XDG_DOWNLOAD_DIR="$HOME/下载"\n', '/home/tester'), undefined)
  assert.equal(documentsFromUserDirs(undefined, '/home/tester'), undefined)
})

test('localUpdateCheck false disables the listing before any path is examined', async () => {
  await withRoot(async (root) => {
    await writeArtifact(root, NEXT_VERSION)
    assert.equal((await latestLocalUpdate(root, CURRENT_VERSION))?.version, NEXT_VERSION, 'control case')
    const warnings = []
    const { ctx, dataDir } = await activated(root, { config: { localUpdateCheck: false }, warnings })
    try {
      const { res } = await listVersions(ctx)
      assert.equal(res.statusCode, 200)
      assert.deepEqual(json(res), {
        source: { kind: 'local', path: null },
        currentVersion: CURRENT_VERSION,
        latest: null,
        versions: [],
        truncated: false,
        reason: 'disabled',
      })
      // The switch answer costs no filesystem call: no warning, no listing.
      assert.deepEqual(warnings, [], 'the kill switch answers before any path is examined')
      // Metadata reports the switch instead of scanning, and the retired path stays 410.
      const meta = await metadata(ctx)
      assert.equal(meta.res.statusCode, 200)
      assert.equal(json(meta.res).localUpdateCheck, false)
      assert.equal(json(meta.res).discovery, LOCAL_UPDATE_DISCOVERY)
      assert.equal(json((await latest(ctx)).res).error, 'retired')
    } finally {
      for (const effect of ctx.effects) effect.disposer()
      await rm(dataDir, { recursive: true, force: true })
    }
  })
})

test('a misconfigured root permits nothing: no default, no fall-through, no scan', async () => {
  const { ctx, dataDir } = await activated('relative/artifacts')
  try {
    // The relative value the operator typed is refused as a request input...
    const relative = await listVersions(ctx, 'relative/artifacts')
    assert.equal(relative.res.statusCode, 400)
    assert.deepEqual(json(relative.res).error, 'dir-invalid')
    // ...and because the explicit root was unusable, the derived workspace
    // candidates are NOT silently permitted in its place.
    const derived = await listVersions(ctx, join('/home/tester', '文档', 'deepseek-harness', 'default-workspace', 'artifacts'))
    assert.equal(derived.res.statusCode, 403)
    assert.deepEqual(json(derived.res).error, 'dir-not-allowed')
    // No argument at all is a refusal too, never a scan of somewhere else.
    const bare = await listVersions(ctx, '')
    assert.equal(bare.res.statusCode, 400)
    assert.deepEqual(json(bare.res).error, 'dir-required')
  } finally {
    for (const effect of ctx.effects) effect.disposer()
    await rm(dataDir, { recursive: true, force: true })
  }
})

// ---------------------------------------------------------------------------
// Internal failure mapping
// ---------------------------------------------------------------------------

test('an unusable running version fails the rule; the retired route needs no version at all', async () => {
  await withRoot(async (root) => {
    await writeArtifact(root, NEXT_VERSION)
    for (const version of [undefined, 'not-a-version', '02.6.0', '']) {
      await assert.rejects(
        () => latestLocalUpdate(root, version),
        error => error?.name === 'LatestFailure' && error.code === 'unknown-version',
        `version ${String(version)} must fail the check itself`,
      )
    }
    const { ctx, dataDir } = await activated(root)
    try {
      // `apply` reads the real package version, so the listing answers normally,
      // and the retired path never needs a version at all.
      assert.equal((await listVersions(ctx)).res.statusCode, 200)
      assert.equal((await latest(ctx)).res.statusCode, 410)
    } finally {
      for (const effect of ctx.effects) effect.disposer()
      await rm(dataDir, { recursive: true, force: true })
    }
  })
})

test('a root that exists but cannot be listed is a versions-failed 500, never a retired-route 500', async (t) => {
  if (typeof process.getuid === 'function' && process.getuid() === 0) {
    t.skip('running as root: an unreadable mode still lists')
    return
  }
  await withRoot(async (root) => {
    await writeArtifact(root, NEXT_VERSION)
    await chmod(root, 0o000)
    try {
      await assert.rejects(
        () => latestLocalUpdate(root, CURRENT_VERSION),
        error => error?.name === 'LatestFailure' && error.code === 'root-unreadable',
      )
      const { ctx, dataDir } = await activated(root)
      try {
        const { res } = await listVersions(ctx)
        assert.equal(res.statusCode, 500)
        assert.equal(json(res).error, 'versions-failed')
        assert.equal(typeof json(res).message, 'string')
        // The retired path cannot be provoked into a 500: it reads nothing.
        assert.equal(json((await latest(ctx)).res).error, 'retired')
      } finally {
        for (const effect of ctx.effects) effect.disposer()
        await rm(dataDir, { recursive: true, force: true })
      }
    } finally {
      await chmod(root, 0o755)
    }
  })
})

// ---------------------------------------------------------------------------
// Read-only guarantees
// ---------------------------------------------------------------------------

test('the check writes nothing: root tree and ledger bytes are unchanged', async () => {
  await withRoot(async (root) => {
    await writeArtifact(root, NEXT_VERSION)
    await writeArtifact(root, HIGHER_VERSION, { sums: null })
    const before = await snapshotTree(root)
    const { ctx, dataDir } = await activated(root)
    const ledgerPath = join(dataDir, 'usage.jsonl')
    let ledgerBefore = 'absent'
    try {
      await writeFile(ledgerPath, '{"at":1}\n', 'flag:wx')
      ledgerBefore = await readFile(ledgerPath, 'utf8')
    } catch {
      // The ledger is created lazily; absence is also a valid baseline.
    }
    try {
      const first = await listVersions(ctx)
      const second = await listVersions(ctx, `${resolve(root)}/`)
      assert.equal(first.res.statusCode, 200)
      assert.equal(second.res.statusCode, 200)
      assert.deepEqual(json(first.res).versions, json(second.res).versions, 'a trailing slash is the same permitted directory')
      assert.deepEqual(json(first.res).latest, json(second.res).latest, 'no caching, same answer')

      assert.equal(await snapshotTree(root), before, 'the artifact root is byte-for-byte untouched')
      const ledgerAfter = await readFile(ledgerPath, 'utf8').catch(() => 'absent')
      assert.equal(ledgerAfter, ledgerBefore, 'the usage ledger is untouched')

      const state = await lstat(join(dataDir, 'state.json')).catch(() => undefined)
      if (state !== undefined) assert.equal(state.isFile(), true)
      // No temporary or marker files were created anywhere under the root.
      const names = await readdir(root, { recursive: true })
      assert.equal(names.some(name => String(name).includes('.tmp')), false)
    } finally {
      for (const effect of ctx.effects) effect.disposer()
      await rm(dataDir, { recursive: true, force: true })
    }
  })
})

test('the scan never installs: pluginManager and network stay untouched', async () => {
  await withRoot(async (root) => {
    await writeArtifact(root, NEXT_VERSION)
    const warnings = []
    const { ctx, dataDir } = await activated(root, { warnings })
    try {
      const { res } = await listVersions(ctx)
      assert.equal(res.statusCode, 200)
      assert.ok(json(res).latest, 'a good archive is named without any install step')
      // Reading ctx.pluginManager would throw; the route never reads it, and it decides from
      // the admitted owner Peer alone — there is no authentication surface on the context.
      assert.equal(ctx.connection, undefined)
      assert.equal(ctx.peer.principal.kind, 'owner')
      const logged = warnings.filter(line => /install|pluginManager|rpc/i.test(line))
      assert.deepEqual(logged, [], 'no diagnostics about installing')
    } finally {
      for (const effect of ctx.effects) effect.disposer()
      await rm(dataDir, { recursive: true, force: true })
    }
  })
})

test('every documented code path is reachable without a symlink escape', async () => {
  await withRoot(async (root) => {
    // Two good candidates and one archive whose manifest is a symlink.
    await writeArtifact(root, NEXT_VERSION)
    const newer = await writeArtifact(root, HIGHER_VERSION)
    const real = join(root, 'elsewhere.txt')
    await writeFile(real, `${'0'.repeat(64)}  ${ARCHIVE_NAME(HIGHER_VERSION)}\n`)
    await rm(newer.sumsPath)
    await symlink(real, newer.sumsPath)
    const found = await latestLocalUpdate(root, CURRENT_VERSION)
    assert.equal(found?.version, NEXT_VERSION, 'a symlinked checksum manifest is refused')
  })
})
