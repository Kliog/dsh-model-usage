/**
 * Source: 0.2.11 host contract (explicit-directory discovery).
 * Update-source listing tests (0.2.7 listing, 0.2.11 explicit root): exact route
 * wiring, the trust fence order, the six-key response contract, the REQUIRED `dir`
 * parameter and the host allow-list that bounds it, newest-first ordering by SemVer
 * precedence over the whole root — older, the running version, and newer
 * releases alike — the reused bounded checksum + identity validation, the
 * truncation flag, the host-side-only root, and the two guarantees that matter
 * most here: the listing changes nothing about `/latest` or `/preview`, and it
 * opens no downgrade, write, install or network path.
 *
 * Every archive is generated in a temporary directory. No real package,
 * profile, service, registry, or ledger is touched, and nothing is installed.
 *
 * Trust is the 0.2.14 shape: every route declares `auth: 'required'`, the carrier admits the
 * request and hands over its Peer, and the fence refuses a caller that is not the owner
 * before the method check, before `dir` validation, and before a single stat.
 *
 * @module usage-host/test/host/local-update-versions
 */

import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { chmod, lstat, mkdir, mkdtemp, open, readFile, readdir, rm, symlink, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { isAbsolute, join, resolve } from 'node:path'
import { test } from 'node:test'
import { gzipSync } from 'node:zlib'

import {
  ARTIFACT_ROOT_ENV,
  LOCAL_UPDATE_LATEST_PATH,
  LOCAL_UPDATE_METADATA_PATH,
  LOCAL_UPDATE_PACKAGE,
  LOCAL_UPDATE_PREVIEW_PATH,
  LOCAL_UPDATE_VERSIONS_PATH,
  REMOTE_UPDATE_PREVIEW_PATH,
  REMOTE_UPDATE_STATUS_PATH, REMOTE_RELEASES_PATH, REMOTE_RELEASE_PREVIEW_PATH,
  SUMMARY_PATH,
  UPDATE_SOURCE_KIND,
  apply,
  latestLocalUpdate,
  previewLocalUpdate,
  versionsLocalUpdate,
} from '../../src/host/index.js'

import { OWNER_PEER, REFUSALS, RouteFakeCtx, assertFenceRefused, assertRouteDeclaredProtected } from './route-harness.js'

// The running version comes from the assembled package, exactly as `apply`
// reads it, so the fixtures never hard-code a release number.
const CURRENT_VERSION = JSON.parse(readFileSync(new URL('../../package.json', import.meta.url), 'utf8')).version
const [MAJOR, MINOR, PATCH] = CURRENT_VERSION.split('-')[0].split('.').map(Number)
const OLDER_VERSION = PATCH > 0 ? `${MAJOR}.${MINOR}.${PATCH - 1}` : `${MAJOR}.${MINOR - 1}.0`
const NEXT_VERSION = `${MAJOR}.${MINOR}.${PATCH + 1}`
const HIGHER_VERSION = `${MAJOR}.${MINOR + 1}.0`

const ARCHIVE_NAME = version => `local-dsh-model-usage-${version}.tgz`

// The shared 0.2.14 carrier adapter. The listing must never reach the installer, the plugin
// manager, or an authentication service: `tripwires` makes any such read fail loudly, and the
// adapter supplies no `connection` at all, so a route that tried to re-admit its own request
// throws instead of quietly passing.
const FakeCtx = class extends RouteFakeCtx {
  /**
   * @param {{ peer?: { principal?: { kind?: string } } | null, warnings?: string[] }} [overrides]
   */
  constructor(options = {}) {
    super({
      tripwires: { pluginManager: 'the local update listing must never touch pluginManager' },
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

/**
 * Activate against a throwaway ledger directory and an explicit host-side
 * artifact root, so no test can scan the real workspace by accident.
 * @param {string} root
 * @param {{ peer?: { principal?: { kind?: string } } | null, config?: Record<string, unknown>,
 *   warnings?: string[] }} [overrides]
 */
async function activated(root, { peer = OWNER_PEER, config, warnings } = {}) {
  const dataDir = await mkdtempSafe('dsh-model-usage-versions-data-')
  const ctx = new FakeCtx({ peer, warnings })
  await apply(ctx, { dataDir, localUpdateArtifactRoot: root, ...config })
  // 0.2.11: a listing needs an explicit `dir`, so the default request names the
  // host-side root this test configured. Tests that want a refusal override `url`.
  ctx.artifactRoot = isAbsolute(String(root)) ? resolve(root) : String(root)
  return { ctx, dataDir }
}

/** The explicit-directory URL for the root the test configured. */
function versionsUrl(root) {
  return `${LOCAL_UPDATE_VERSIONS_PATH}?dir=${encodeURIComponent(String(root))}`
}

async function mkdtempSafe(prefix) {
  return await mkdtemp(join(tmpdir(), prefix))
}

async function versions(ctx, { method = 'GET', url = versionsUrl(ctx.artifactRoot), headers, body } = {}) {
  const req = new FakeReq({
    method,
    url,
    headers: headers ?? (body === undefined ? {} : { 'content-type': 'application/json' }),
    body: body === undefined ? '' : typeof body === 'string' ? body : JSON.stringify(body),
  })
  const res = new FakeRes()
  await ctx.dispatch(LOCAL_UPDATE_VERSIONS_PATH, req, res)
  return { req, res }
}

async function latest(ctx, { method = 'GET', url = LOCAL_UPDATE_LATEST_PATH } = {}) {
  const req = new FakeReq({ method, url })
  const res = new FakeRes()
  await ctx.dispatch(LOCAL_UPDATE_LATEST_PATH, req, res)
  return { req, res }
}

async function preview(ctx, path) {
  const req = new FakeReq({
    method: 'POST',
    url: LOCAL_UPDATE_PREVIEW_PATH,
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ path }),
  })
  const res = new FakeRes()
  await ctx.dispatch(LOCAL_UPDATE_PREVIEW_PATH, req, res)
  return { req, res }
}

function json(res) {
  return JSON.parse(res.body)
}

async function teardown({ ctx, dataDir }) {
  for (const effect of ctx.effects) effect.disposer()
  await rm(dataDir, { recursive: true, force: true })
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

function archiveBytes(version, overrides = {}) {
  return tgz([tarEntry('package/package.json', manifestText(version, overrides))])
}

const digestHex = bytes => createHash('sha256').update(bytes).digest('hex')

/**
 * Write one artifact into the official layout:
 * `<root>/v<version>/<package>-<version>.tgz` plus its `SHA256SUMS.txt`.
 * @param {string} root
 * @param {string} version
 * @param {{ bytes?: Buffer, dirName?: string, fileName?: string,
 *   sums?: string | null, sumsName?: string }} [options]
 * @returns {Promise<{dir: string, path: string, digest: string, sumsPath: string}>}
 */
async function writeArtifact(root, version, options = {}) {
  const dirName = options.dirName ?? `v${version}`
  const fileName = options.fileName ?? ARCHIVE_NAME(version)
  const dir = join(root, dirName)
  await mkdir(dir, { recursive: true })
  const path = join(dir, fileName)
  const bytes = options.bytes ?? archiveBytes(version)
  await writeFile(path, bytes)
  const digest = digestHex(bytes)
  const sumsPath = join(dir, options.sumsName ?? 'SHA256SUMS.txt')
  if (options.sums !== null) {
    const line = options.sums ?? `${digest}  ${fileName}`
    await writeFile(sumsPath, `${line}\n`)
  }
  return { dir, path, digest, sumsPath, bytes }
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
    for (const entry of [...entries].sort((a, b) => (a.name < b.name ? -1 : 1))) {
      const name = `${prefix}/${entry.name}`
      lines.push(entry.isDirectory() ? `${name}/` : `${name}:${await digestOf(join(dir, entry.name))}`)
    }
    for (const entry of [...entries].sort((a, b) => (a.name < b.name ? -1 : 1))) {
      if (entry.isDirectory()) lines.push(...await walk(join(dir, entry.name), `${prefix}/${entry.name}`))
    }
    return lines
  }
  return (await walk(root, '')).join('\n')
}

async function digestOf(path) {
  try {
    return digestHex(await readFile(path))
  } catch {
    return 'unreadable'
  }
}

async function withRoot(run) {
  const root = await mkdtempSafe('dsh-model-usage-versions-root-')
  try {
    return await run(root)
  } finally {
    await rm(root, { recursive: true, force: true })
  }
}

/** The listed versions, newest-first, as plain strings. */
const listed = body => body.versions.map(entry => entry.version)

/**
 * Local SemVer precedence, used only to assert the ordering the listing must
 * produce: release above its own prereleases, numeric fields compared numerically.
 */
function precedence(version) {
  const [core, pre = ''] = version.split('-')
  const [major, minor, patch] = core.split('.').map(Number)
  return { major, minor, patch, pre: pre === '' ? [] : pre.split('.') }
}

function newerFirst(a, b) {
  const left = precedence(a)
  const right = precedence(b)
  for (const key of ['major', 'minor', 'patch']) {
    if (left[key] !== right[key]) return left[key] - right[key]
  }
  if (left.pre.length === 0 || right.pre.length === 0) return right.pre.length - left.pre.length
  const max = Math.max(left.pre.length, right.pre.length)
  for (let index = 0; index < max; index += 1) {
    const l = left.pre[index]
    const r = right.pre[index]
    if (l === undefined) return -1
    if (r === undefined) return 1
    if (/^\d+$/.test(l) && /^\d+$/.test(r)) return Number(r) - Number(l)
    if (l !== r) return l < r ? 1 : -1
  }
  return 0
}

// ---------------------------------------------------------------------------
// Route wiring and the trust fence
// ---------------------------------------------------------------------------

test('apply registers the nine exact routes and the listing is GET-only', async () => {
  await withRoot(async (root) => {
    const { ctx, dataDir } = await activated(root)
    try {
      assert.equal(ctx.routes.length, 9)
      assert.deepEqual(
        [...ctx.routes.map(route => route.path)].sort(),
        [
          SUMMARY_PATH, LOCAL_UPDATE_PREVIEW_PATH, LOCAL_UPDATE_LATEST_PATH, LOCAL_UPDATE_METADATA_PATH,
          LOCAL_UPDATE_VERSIONS_PATH, REMOTE_UPDATE_PREVIEW_PATH, REMOTE_UPDATE_STATUS_PATH, REMOTE_RELEASES_PATH, REMOTE_RELEASE_PREVIEW_PATH,
        ].sort(),
      )
      const route = routeFor(ctx, LOCAL_UPDATE_VERSIONS_PATH)
      assert.equal(route.kind, 'exact')
      assert.equal(
        ctx.effects.filter(effect => effect.label.includes(LOCAL_UPDATE_VERSIONS_PATH)).length,
        1,
        'the listing registers exactly one effect',
      )

      for (const method of ['POST', 'PUT', 'DELETE', 'HEAD', 'PATCH']) {
        const { res } = await versions(ctx, { method })
        assert.equal(res.statusCode, 405, `${method} must be refused`)
        assert.equal(res.headers.get('Allow'), 'GET')
        assert.equal(res.body, undefined, 'a 405 has no JSON body')
      }

      const ok = await versions(ctx)
      assert.equal(ok.res.statusCode, 200)
      assert.equal(ok.res.headers.get('Cache-Control'), 'no-store')
      assert.match(ok.res.headers.get('Content-Type'), /application\/json/)
    } finally {
      await teardown({ ctx, dataDir })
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
          const { req, res } = await versions(ctx, { method, body: method === 'POST' ? { root } : undefined })
          // 403 is the only refusal this plugin can produce; 401/503 are the carrier's, and
          // an empty body here would mean the handler answered without deciding anything.
          assertFenceRefused(res, `${label}: ${method} versions`)
          assert.equal(res.headers.get('Allow'), undefined, `${label}: the fence answers before 405`)
          assert.equal(req.reads, 0, `${label}: a refused request has its body left unread`)
        }
        // `dir` is required, so an owner with no `dir` gets 400 dir-required; a stranger must
        // not be able to use that difference to learn the parameter contract.
        const missing = await versions(ctx, { url: LOCAL_UPDATE_VERSIONS_PATH })
        assertFenceRefused(missing.res, `${label}: versions with no dir`)
        assert.deepEqual(ctx.warnings, [], `${label}: a refused request must not reach the scan`)
      } finally {
        await teardown({ ctx, dataDir })
      }
    }
  })
})

test('every route this plugin registers is carrier-admitted and Peer-aware', async () => {
  await withRoot(async (root) => {
    const { ctx, dataDir } = await activated(root)
    try {
      assert.equal(ctx.routes.length, 9)
      for (const route of ctx.routes) assertRouteDeclaredProtected(route)
      // No authentication service on the context: the fence can only read its Peer.
      assert.equal(ctx.connection, undefined)
    } finally {
      await teardown({ ctx, dataDir })
    }
  })
})

test('0.2.11: only `dir` is read, and no other parameter can choose a root', async () => {
  await withRoot(async (trustedRoot) => {
    await withRoot(async (outsideRoot) => {
      // The only valid archive outside the permitted root stays unreachable.
      await writeArtifact(outsideRoot, HIGHER_VERSION)
      await writeArtifact(trustedRoot, NEXT_VERSION)
      const { ctx, dataDir } = await activated(trustedRoot)
      try {
        const answers = []
        for (const extra of [
          '',
          `&root=${encodeURIComponent(outsideRoot)}`,
          `&path=${encodeURIComponent(join(outsideRoot, 'v' + HIGHER_VERSION, ARCHIVE_NAME(HIGHER_VERSION)))}`,
          `&package=${encodeURIComponent('@local/dsh-session-reminder')}`,
          '&limit=9999&all=1',
        ]) {
          const { res } = await versions(ctx, { url: versionsUrl(trustedRoot) + extra })
          assert.equal(res.statusCode, 200)
          answers.push(res)
        }
        assert.equal(new Set(answers.map(answer => answer.body)).size, 1,
          'the answer depends on nothing but the permitted `dir`')
        assert.deepEqual(listed(json(answers[0])), [NEXT_VERSION], 'only the permitted root is listed')
        assert.equal(json(answers[0]).source.path, resolve(trustedRoot))

        // A directory the host did not derive is refused, and the refusal is quiet
        // about its contents: the outside archive never appears.
        const outside = await versions(ctx, { url: versionsUrl(outsideRoot) })
        assert.equal(outside.res.statusCode, 403)
        assert.deepEqual(json(outside.res).error, 'dir-not-allowed')
        assert.ok(!String(outside.res.body).includes(HIGHER_VERSION), 'no echo of the refused directory')
        assert.ok(!String(outside.res.body).includes(outsideRoot), 'the refused path is never echoed')

        const posted = await versions(ctx, { method: 'POST', body: { root: outsideRoot } })
        assert.equal(posted.res.statusCode, 405, 'a body is never read, only POST-refused')
      } finally {
        await teardown({ ctx, dataDir })
      }
    })
  })
})

// ---------------------------------------------------------------------------
// Response contract
// ---------------------------------------------------------------------------

test('the body is exactly the six documented keys with the documented shapes', async () => {
  await withRoot(async (root) => {
    await writeArtifact(root, OLDER_VERSION)
    await writeArtifact(root, CURRENT_VERSION)
    await writeArtifact(root, NEXT_VERSION)
    const absolute = resolve(root)
    const { ctx, dataDir } = await activated(root)
    try {
      const { res } = await versions(ctx)
      assert.equal(res.statusCode, 200)
      const body = json(res)
      assert.deepEqual(Object.keys(body).sort(),
        ['currentVersion', 'latest', 'reason', 'source', 'truncated', 'versions'])
      assert.deepEqual(Object.keys(body.source).sort(), ['kind', 'path'])
      assert.equal(body.reason, null, 'a real listing carries no reason')
      assert.equal(body.latest.version, NEXT_VERSION, 'latest is the newest strictly newer entry')
      assert.deepEqual(Object.keys(body.latest).sort(), ['name', 'path', 'spec', 'version'])
      assert.equal(body.source.kind, UPDATE_SOURCE_KIND)
      assert.equal(body.source.kind, 'local', 'the only source kind this build answers with')
      assert.equal(body.source.path, absolute)
      assert.equal(body.currentVersion, CURRENT_VERSION)
      assert.equal(typeof body.truncated, 'boolean')
      assert.ok(Array.isArray(body.versions))
      for (const entry of body.versions) {
        assert.deepEqual(Object.keys(entry).sort(), ['name', 'path', 'spec', 'version'])
        assert.equal(entry.name, LOCAL_UPDATE_PACKAGE)
        assert.ok(isAbsolute(entry.path), 'a listed path is an absolute host path')
        assert.ok(entry.path.startsWith(absolute + '/'), 'a listed path stays inside the trusted root')
        assert.equal(entry.spec, `file:${entry.path}`, 'spec is exactly the official file: spec')
        assert.match(entry.version, /^\d+\.\d+\.\d+/)
      }
    } finally {
      await teardown({ ctx, dataDir })
    }
  })
})

test('old, current and new releases are all listed, newest-first', async () => {
  await withRoot(async (root) => {
    await writeArtifact(root, OLDER_VERSION)
    await writeArtifact(root, CURRENT_VERSION)
    await writeArtifact(root, NEXT_VERSION)
    await writeArtifact(root, HIGHER_VERSION)
    const direct = await versionsLocalUpdate(root, CURRENT_VERSION)
    assert.deepEqual(listed(direct), [HIGHER_VERSION, NEXT_VERSION, CURRENT_VERSION, OLDER_VERSION])
    assert.equal(direct.truncated, false, 'a fully covered root is not reported as truncated')

    const { ctx, dataDir } = await activated(root)
    try {
      const { res } = await versions(ctx)
      assert.deepEqual(json(res), {
        source: { kind: 'local', path: resolve(root) },
        currentVersion: CURRENT_VERSION,
        latest: {
          path: join(root, `v${HIGHER_VERSION}`, ARCHIVE_NAME(HIGHER_VERSION)),
          spec: `file:${join(root, `v${HIGHER_VERSION}`, ARCHIVE_NAME(HIGHER_VERSION))}`,
          name: LOCAL_UPDATE_PACKAGE,
          version: HIGHER_VERSION,
        },
        versions: [HIGHER_VERSION, NEXT_VERSION, CURRENT_VERSION, OLDER_VERSION].map(version => ({
          path: join(root, `v${version}`, ARCHIVE_NAME(version)),
          spec: `file:${join(root, `v${version}`, ARCHIVE_NAME(version))}`,
          name: LOCAL_UPDATE_PACKAGE,
          version,
        })),
        truncated: false,
        reason: null,
      }, '`latest` is the newest strictly-newer entry of the same verified walk')
    } finally {
      await teardown({ ctx, dataDir })
    }
  })
})

test('ordering follows SemVer precedence, not lexical order', async () => {
  await withRoot(async (root) => {
    const fixtures = ['9.0.9', '9.0.10', '9.0.10-rc.1', '9.0.10-rc.2', '9.1.0', '9.10.0', '9.2.0']
    for (const version of fixtures) await writeArtifact(root, version)
    const { versions: listedEntries, truncated } = await versionsLocalUpdate(root, CURRENT_VERSION)
    assert.equal(truncated, false)
    assert.deepEqual(listedEntries.map(entry => entry.version), [
      '9.10.0',
      '9.2.0',
      '9.1.0',
      '9.0.10',
      '9.0.10-rc.2',
      '9.0.10-rc.1',
      '9.0.9',
    ], 'patch 10 outranks patch 9, a release outranks its own prereleases, and minor 10 outranks minor 2')
  })
})

test('the running version is listed when its own archive is in the root', async () => {
  await withRoot(async (root) => {
    await writeArtifact(root, CURRENT_VERSION)
    await writeArtifact(root, OLDER_VERSION)
    const { ctx, dataDir } = await activated(root)
    try {
      const { res } = await versions(ctx)
      const body = json(res)
      assert.ok(listed(body).includes(CURRENT_VERSION), 'the current release is part of the update history')
      assert.deepEqual(listed(body), [CURRENT_VERSION, OLDER_VERSION])
      // Nothing newer exists, so `latest` is null — and the retired route names
      // no archive at all, so no old caller can be handed one by accident.
      assert.equal(body.latest, null)
      const check = await latest(ctx)
      assert.equal(check.res.statusCode, 410)
      assert.deepEqual(json(check.res).error, 'retired')
    } finally {
      await teardown({ ctx, dataDir })
    }
  })
})

// ---------------------------------------------------------------------------
// The reused validation: only verified archives are listed
// ---------------------------------------------------------------------------

test('same package only: a foreign archive with a valid digest is not listed', async () => {
  await withRoot(async (root) => {
    await writeArtifact(root, NEXT_VERSION)
    await writeArtifact(root, OLDER_VERSION, {
      bytes: archiveBytes(OLDER_VERSION, { name: '@local/dsh-session-reminder' }),
    })
    const { versions: listedEntries, truncated } = await versionsLocalUpdate(root, CURRENT_VERSION)
    assert.deepEqual(listedEntries.map(entry => entry.version), [NEXT_VERSION])
    assert.equal(truncated, false, 'a refused package is a skip, not a truncated scan')
  })
})

test('a non-bundle or unversioned archive is not listed', async () => {
  await withRoot(async (root) => {
    await writeArtifact(root, NEXT_VERSION)
    await writeArtifact(root, OLDER_VERSION, { bytes: archiveBytes(OLDER_VERSION, { dsh: {} }) })
    await writeArtifact(root, '9.9.9', { bytes: archiveBytes('9.9.9-not-semver') })
    const { versions: listedEntries } = await versionsLocalUpdate(root, CURRENT_VERSION)
    assert.deepEqual(listedEntries.map(entry => entry.version), [NEXT_VERSION])
  })
})

test('an archive whose manifest contradicts its name and directory is not listed', async () => {
  await withRoot(async (root) => {
    await writeArtifact(root, NEXT_VERSION)
    // Named v9.9.9, packaged as 9.9.9, manifest says something else.
    await writeArtifact(root, '9.9.9', { bytes: archiveBytes('9.9.8') })
    const { versions: listedEntries } = await versionsLocalUpdate(root, CURRENT_VERSION)
    assert.deepEqual(listedEntries.map(entry => entry.version), [NEXT_VERSION])
  })
})

test('a tampered archive is excluded while its neighbours stay listed', async () => {
  await withRoot(async (root) => {
    await writeArtifact(root, OLDER_VERSION)
    const victim = await writeArtifact(root, NEXT_VERSION)
    await writeArtifact(root, HIGHER_VERSION)
    await writeFile(victim.path, Buffer.concat([victim.bytes, Buffer.from('tampered')]))
    const { versions: listedEntries, truncated } = await versionsLocalUpdate(root, CURRENT_VERSION)
    assert.deepEqual(listedEntries.map(entry => entry.version), [HIGHER_VERSION, OLDER_VERSION])
    assert.equal(truncated, false, 'a checksum failure is not a bound')
  })
})

test('a missing, symlinked or unrelated checksum manifest excludes that release', async () => {
  await withRoot(async (root) => {
    await writeArtifact(root, NEXT_VERSION)
    await writeArtifact(root, OLDER_VERSION, { sums: null })
    await writeArtifact(root, HIGHER_VERSION, { sums: `${digestHex(Buffer.alloc(0))}  other-file.tgz\n` })
    const elsewhere = join(root, 'elsewhere.txt')
    await writeFile(elsewhere, `${'0'.repeat(64)}  ${ARCHIVE_NAME('9.9.9')}\n`)
    const linked = await writeArtifact(root, '9.9.9')
    await rm(linked.sumsPath)
    await symlink(elsewhere, linked.sumsPath)
    // A directory in place of the sidecar is refused too.
    const directorySums = await writeArtifact(root, '9.9.8', { sums: null })
    await mkdir(directorySums.sumsPath, { recursive: true })
    const { versions: listedEntries } = await versionsLocalUpdate(root, CURRENT_VERSION)
    assert.deepEqual(listedEntries.map(entry => entry.version), [NEXT_VERSION],
      'only the release with a usable SHA256SUMS.txt entry survives')
  })
})

test('symlinked archives and version directories are refused, never followed', async () => {
  await withRoot(async (root) => {
    const outside = await mkdtempSafe('dsh-model-usage-versions-outside-')
    const elsewhere = await mkdtempSafe('dsh-model-usage-versions-elsewhere-')
    try {
      const real = join(outside, ARCHIVE_NAME(NEXT_VERSION))
      await writeFile(real, archiveBytes(NEXT_VERSION))
      const dir = join(root, `v${NEXT_VERSION}`)
      await mkdir(dir, { recursive: true })
      await symlink(real, join(dir, ARCHIVE_NAME(NEXT_VERSION)))
      await writeFile(join(dir, 'SHA256SUMS.txt'), `${digestHex(await readFile(real))}  ${ARCHIVE_NAME(NEXT_VERSION)}\n`)

      const inside = archiveBytes(OLDER_VERSION)
      await writeFile(join(elsewhere, ARCHIVE_NAME(OLDER_VERSION)), inside)
      await symlink(elsewhere, join(root, `v${OLDER_VERSION}`))

      const body = await versionsLocalUpdate(root, CURRENT_VERSION)
      assert.deepEqual(body.versions, [], 'a symlink is not a verified local release')

      // A symlinked root is refused outright: no source, nothing listed.
      const linkedRoot = join(outside, 'root-link')
      await symlink(root, linkedRoot)
      assert.deepEqual(await versionsLocalUpdate(linkedRoot, CURRENT_VERSION), { versions: [], truncated: false })
    } finally {
      await rm(outside, { recursive: true, force: true })
      await rm(elsewhere, { recursive: true, force: true })
    }
  })
})

test('an oversize archive is skipped without turning the listing into a 500', async () => {
  await withRoot(async (root) => {
    await writeArtifact(root, NEXT_VERSION)
    const version = '9.9.7'
    const dir = join(root, `v${version}`)
    await mkdir(dir, { recursive: true })
    const path = join(dir, ARCHIVE_NAME(version))
    const handle = await open(path, 'w')
    try {
      await handle.truncate(17 * 1024 * 1024)
    } finally {
      await handle.close()
    }
    const bytes = await readFile(path)
    await writeFile(join(dir, 'SHA256SUMS.txt'), `${digestHex(bytes)}  ${ARCHIVE_NAME(version)}\n`)
    const direct = await versionsLocalUpdate(root, CURRENT_VERSION)
    assert.deepEqual(listed(direct), [NEXT_VERSION])
    const { ctx, dataDir } = await activated(root)
    try {
      const { res } = await versions(ctx)
      assert.equal(res.statusCode, 200)
      assert.equal(json(res).truncated, false)
    } finally {
      await teardown({ ctx, dataDir })
    }
  })
})

test('stray files and directories outside the official layout are never listed', async () => {
  await withRoot(async (root) => {
    await writeArtifact(root, NEXT_VERSION)
    await writeFile(join(root, ARCHIVE_NAME('8.8.8')), archiveBytes('8.8.8'))
    await writeArtifact(root, '8.7.0', { dirName: 'v0.2' })
    await writeArtifact(root, '8.6.0', { dirName: 'v8.6.0-old', fileName: ARCHIVE_NAME('8.6.0') })
    await writeArtifact(root, '8.5.0', { fileName: `local-session-reminder-8.5.0.tgz` })
    await mkdir(join(root, 'v8.4.0'), { recursive: true })
    const { versions: listedEntries } = await versionsLocalUpdate(root, CURRENT_VERSION)
    assert.deepEqual(listedEntries.map(entry => entry.version), [NEXT_VERSION])
  })
})

// ---------------------------------------------------------------------------
// Truncation
// ---------------------------------------------------------------------------

test('truncated is true when the root holds more versions than the scan covers', async () => {
  await withRoot(async (root) => {
    // More `v<semver>` directories than the listing bound, each complete.
    const count = 70
    for (let index = 0; index < count; index += 1) {
      await writeArtifact(root, `9.${index}.0`)
    }
    const direct = await versionsLocalUpdate(root, CURRENT_VERSION)
    assert.equal(direct.truncated, true, 'a bound was hit, so the list must be reported as possibly incomplete')
    assert.ok(direct.versions.length < count, 'the listing is bounded, not exhaustive over an unbounded root')
    assert.ok(direct.versions.length > 0, 'a truncated scan still reports what it verified')
    const names = direct.versions.map(entry => entry.version)
    for (let index = 1; index < names.length; index += 1) {
      assert.ok(newerFirst(names[index - 1], names[index]) >= 0,
        `even a truncated list stays newest-first at ${names[index - 1]} / ${names[index]}`)
    }

    const { ctx, dataDir } = await activated(root)
    try {
      const { res } = await versions(ctx)
      assert.equal(res.statusCode, 200, 'truncation is a note, never an error')
      assert.equal(json(res).truncated, true)
      assert.ok(json(res).versions.length > 0)
    } finally {
      await teardown({ ctx, dataDir })
    }
  })
})

test('a root the scan covers completely reports truncated false', async () => {
  await withRoot(async (root) => {
    for (const version of [OLDER_VERSION, CURRENT_VERSION, NEXT_VERSION, HIGHER_VERSION]) {
      await writeArtifact(root, version)
    }
    const { ctx, dataDir } = await activated(root)
    try {
      const { res } = await versions(ctx)
      assert.equal(json(res).truncated, false)
    } finally {
      await teardown({ ctx, dataDir })
    }
  })
})

// ---------------------------------------------------------------------------
// Absence and the kill switch
// ---------------------------------------------------------------------------

test('an empty or unmatched root is an empty list, not an error', async () => {
  await withRoot(async (root) => {
    const { ctx, dataDir } = await activated(root)
    try {
      const { res } = await versions(ctx)
      assert.equal(res.statusCode, 200)
      assert.deepEqual(json(res), {
        source: { kind: 'local', path: resolve(root) },
        currentVersion: CURRENT_VERSION,
        latest: null,
        versions: [],
        truncated: false,
        reason: null,
      })
    } finally {
      await teardown({ ctx, dataDir })
    }
  })
})

test('a permitted directory that is not there is a dir-unavailable 404', async () => {
  const missing = join(await mkdtempSafe('dsh-model-usage-versions-parent-'), 'nowhere')
  const { ctx, dataDir } = await activated(missing)
  try {
    const { res } = await versions(ctx)
    assert.equal(res.statusCode, 404, '0.2.11 answers an unusable explicit directory, never a silent empty list')
    assert.deepEqual(json(res).error, 'dir-unavailable')
    assert.ok(!String(res.body).includes(missing), 'the refusal does not echo the directory')
  } finally {
    await teardown({ ctx, dataDir })
    await rm(missing, { recursive: true, force: true })
  }
})

test('a relative `dir` is refused outright, never resolved against the cwd', async () => {
  const { ctx, dataDir } = await activated('relative/artifacts')
  try {
    const { res } = await versions(ctx)
    assert.equal(res.statusCode, 400)
    assert.deepEqual(json(res).error, 'dir-invalid')
    // And with no `dir` at all the route refuses without a default root either.
    const bare = await versions(ctx, { url: LOCAL_UPDATE_VERSIONS_PATH })
    assert.equal(bare.res.statusCode, 400)
    assert.deepEqual(json(bare.res).error, 'dir-required')
  } finally {
    await teardown({ ctx, dataDir })
  }
})

test('localUpdateCheck false answers no source without scanning', async () => {
  await withRoot(async (root) => {
    await writeArtifact(root, NEXT_VERSION)
    assert.deepEqual((await versionsLocalUpdate(root, CURRENT_VERSION)).versions.length, 1, 'control case')
    const warnings = []
    const { ctx, dataDir } = await activated(root, { config: { localUpdateCheck: false }, warnings })
    try {
      const { res } = await versions(ctx)
      assert.equal(res.statusCode, 200)
      assert.deepEqual(json(res), {
        source: { kind: 'local', path: null },
        currentVersion: CURRENT_VERSION,
        latest: null,
        versions: [],
        truncated: false,
        reason: 'disabled',
      })
      assert.deepEqual(warnings, [], 'the switch answers before any filesystem work')
      // The retired route never needed the switch: it touches no filesystem at all.
      const retired = await latest(ctx)
      assert.equal(retired.res.statusCode, 410)
      assert.deepEqual(json(retired.res).error, 'retired')
    } finally {
      await teardown({ ctx, dataDir })
    }
  })
})

test('the environment variable selects the root for the listing too', async () => {
  await withRoot(async (root) => {
    await writeArtifact(root, HIGHER_VERSION)
    const dataDir = await mkdtempSafe('dsh-model-usage-versions-data-')
    const ctx = new FakeCtx()
    // No config root: the route falls back to `process.env`, which is exactly
    // how the 0.2.6 check resolves it.
    const previous = process.env[ARTIFACT_ROOT_ENV]
    process.env[ARTIFACT_ROOT_ENV] = root
    ctx.artifactRoot = resolve(root)
    try {
      await apply(ctx, { dataDir })
      const { res } = await versions(ctx)
      assert.equal(res.statusCode, 200)
      assert.deepEqual(listed(json(res)), [HIGHER_VERSION])
      assert.equal(json(res).source.path, resolve(root))
    } finally {
      if (previous === undefined) delete process.env[ARTIFACT_ROOT_ENV]
      else process.env[ARTIFACT_ROOT_ENV] = previous
      for (const effect of ctx.effects) effect.disposer()
      await rm(dataDir, { recursive: true, force: true })
    }
  })
})

// ---------------------------------------------------------------------------
// Internal failure mapping
// ---------------------------------------------------------------------------

test('an unusable running version is a versions-failed 500', async () => {
  await withRoot(async (root) => {
    await writeArtifact(root, NEXT_VERSION)
    for (const version of [undefined, 'not-a-version', '02.6.0', '', null]) {
      await assert.rejects(
        () => versionsLocalUpdate(root, version),
        error => error?.name === 'LatestFailure' && error.code === 'unknown-version',
        `version ${String(version)} must fail the listing itself`,
      )
    }
    const { ctx, dataDir } = await activated(root)
    try {
      // `apply` reads the real package version, so the route answers normally.
      assert.equal((await versions(ctx)).res.statusCode, 200)
    } finally {
      await teardown({ ctx, dataDir })
    }
  })
})

test('a root that exists but cannot be listed is a versions-failed 500', async (t) => {
  if (typeof process.getuid === 'function' && process.getuid() === 0) {
    t.skip('running as root: an unreadable mode still lists')
    return
  }
  await withRoot(async (root) => {
    await writeArtifact(root, NEXT_VERSION)
    await chmod(root, 0o000)
    try {
      await assert.rejects(
        () => versionsLocalUpdate(root, CURRENT_VERSION),
        error => error?.name === 'LatestFailure' && error.code === 'root-unreadable',
      )
      const { ctx, dataDir } = await activated(root)
      try {
        const { res } = await versions(ctx)
        assert.equal(res.statusCode, 500)
        assert.deepEqual(Object.keys(json(res)).sort(), ['error', 'message'])
        assert.equal(json(res).error, 'versions-failed')
        assert.equal(typeof json(res).message, 'string')
        // The retired route cannot be turned into a 500 either: it never reads.
        assert.equal(json((await latest(ctx)).res).error, 'retired')
      } finally {
        await teardown({ ctx, dataDir })
      }
    } finally {
      await chmod(root, 0o755)
    }
  })
})

// ---------------------------------------------------------------------------
// v026 compatibility and the no-downgrade guarantee
// ---------------------------------------------------------------------------

test('listing every release does not change what the check offers', async () => {
  await withRoot(async (root) => {
    for (const version of [OLDER_VERSION, CURRENT_VERSION, NEXT_VERSION, HIGHER_VERSION]) {
      await writeArtifact(root, version)
    }
    const { ctx, dataDir } = await activated(root)
    try {
      const body = json((await versions(ctx)).res)
      assert.deepEqual(listed(body), [HIGHER_VERSION, NEXT_VERSION, CURRENT_VERSION, OLDER_VERSION])
      const newest = json((await versions(ctx)).res).latest
      assert.deepEqual(newest, {
        path: join(root, `v${HIGHER_VERSION}`, ARCHIVE_NAME(HIGHER_VERSION)),
        spec: `file:${join(root, `v${HIGHER_VERSION}`, ARCHIVE_NAME(HIGHER_VERSION))}`,
        name: LOCAL_UPDATE_PACKAGE,
        version: HIGHER_VERSION,
      }, 'the listing names exactly the one newest strictly-newer archive 0.2.10 offered')
      // Every listed entry that is genuinely newer matches the check's shape.
      assert.deepEqual(Object.keys(newest).sort(), Object.keys(body.versions[0]).sort())
      // And the two scans agree when called directly: same verified newest entry.
      assert.deepEqual(await latestLocalUpdate(root, CURRENT_VERSION), body.versions[0])
    } finally {
      await teardown({ ctx, dataDir })
    }
  })
})

test('no downgrade bypass: preview still refuses every listed non-newer entry', async () => {
  await withRoot(async (root) => {
    for (const version of [OLDER_VERSION, CURRENT_VERSION, NEXT_VERSION]) {
      await writeArtifact(root, version)
    }
    const { ctx, dataDir } = await activated(root)
    try {
      const body = json((await versions(ctx)).res)
      assert.deepEqual(listed(body), [NEXT_VERSION, CURRENT_VERSION, OLDER_VERSION])
      for (const entry of body.versions) {
        const { res } = await preview(ctx, entry.path)
        if (entry.version === NEXT_VERSION) {
          assert.equal(res.statusCode, 200, 'a genuinely newer listing entry previews as before')
          assert.deepEqual(json(res), { spec: entry.spec, name: entry.name, version: entry.version })
        } else {
          assert.equal(res.statusCode, 422, `${entry.version} is listed but never previewable as an update`)
          assert.equal(json(res).error, 'not-newer')
        }
      }
      // The direct helper refuses them too, so no caller can be talked around it.
      for (const version of [OLDER_VERSION, CURRENT_VERSION]) {
        await assert.rejects(
          () => previewLocalUpdate(join(root, `v${version}`, ARCHIVE_NAME(version)), CURRENT_VERSION),
          error => error?.code === 'not-newer',
        )
      }
    } finally {
      await teardown({ ctx, dataDir })
    }
  })
})

// ---------------------------------------------------------------------------
// Read-only, install-free, network-free guarantees
// ---------------------------------------------------------------------------

test('the listing writes nothing: root tree and ledger bytes are unchanged', async () => {
  await withRoot(async (root) => {
    await writeArtifact(root, OLDER_VERSION)
    await writeArtifact(root, CURRENT_VERSION)
    await writeArtifact(root, NEXT_VERSION)
    await writeArtifact(root, HIGHER_VERSION, { sums: null })
    const before = await snapshotTree(root)
    const { ctx, dataDir } = await activated(root)
    const ledgerPath = join(dataDir, 'usage.jsonl')
    let ledgerBefore = 'absent'
    try {
      await writeFile(ledgerPath, '{"at":1}\n', { flag: 'wx' })
      ledgerBefore = await readFile(ledgerPath, 'utf8')
    } catch {
      // The ledger is created lazily; absence is also a valid baseline.
    }
    try {
      const first = await versions(ctx)
      const second = await versions(ctx, { url: `${versionsUrl(root)}&path=${encodeURIComponent('/etc/passwd')}` })
      assert.equal(first.res.statusCode, 200)
      assert.equal(second.res.statusCode, 200)
      assert.equal(first.res.body, second.res.body, 'no caching, same answer')

      assert.equal(await snapshotTree(root), before, 'the artifact root is byte-for-byte untouched')
      assert.equal(await readFile(ledgerPath, 'utf8').catch(() => 'absent'), ledgerBefore, 'the usage ledger is untouched')
      const state = await lstat(join(dataDir, 'state.json')).catch(() => undefined)
      if (state !== undefined) assert.equal(state.isFile(), true)
      const names = await readdir(root, { recursive: true })
      assert.equal(names.some(name => String(name).includes('.tmp')), false)
    } finally {
      await teardown({ ctx, dataDir })
    }
  })
})

test('the listing never installs and never reaches the network', async () => {
  await withRoot(async (root) => {
    await writeArtifact(root, NEXT_VERSION)
    await writeArtifact(root, OLDER_VERSION)
    const warnings = []
    const { ctx, dataDir } = await activated(root, { warnings })
    const originalFetch = globalThis.fetch
    // Any outbound request at all throws inside the call, so a network path
    // would surface as a route failure rather than as a silent success.
    globalThis.fetch = () => { throw new Error('the update source list must not use the network') }
    try {
      const { res } = await versions(ctx)
      assert.equal(res.statusCode, 200)
      const body = json(res)
      assert.deepEqual(listed(body), [NEXT_VERSION, OLDER_VERSION])
      assert.equal(body.source.kind, 'local', 'a local listing needs no remote source')
      // `ctx.pluginManager` throws on any property read; the route never reads it, and the
      // listing is served from the admitted owner Peer alone — there is no auth surface.
      assert.equal(ctx.connection, undefined)
      assert.equal(ctx.peer.principal.kind, 'owner')
      const logged = warnings.filter(line => /install|pluginManager|rpc|http|https|registry/i.test(line))
      assert.deepEqual(logged, [], 'no diagnostics about installing or fetching')
    } finally {
      globalThis.fetch = originalFetch
      await teardown({ ctx, dataDir })
    }
  })
})
