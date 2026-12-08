/**
 * b15 — the 0.2.11 single-Check / explicit-source contract, measured on the SHIPPED bundle.
 *
 * 0.2.11's headline is a rule the user stated directly: the update dialog has ONE check
 * action and EVERY check source is explicit. Not "implicit by default with an opt-out":
 * a source only exists once the user added it, including a local archive directory that
 * already exists on this machine. The Host half of that rule is b9/b10/b16; the UI
 * owner's own harness (test/client/check.mjs, 121 behavioural checks) drives the rendered
 * dialogs. This file is the release-lane view of the same contract on the artifact that
 * actually ships — `dist/client.js` — and it pins the two things a UI-only harness can
 * hide: a marker that survives under another name, and a request that a component makes
 * outside the one Check action.
 *
 * What is asserted:
 *  1. the retired channel is gone from the bundle: no `local-update/latest` route string,
 *     no `LATEST_ENDPOINT`, no check-latest / reload-versions marker, class, label or key;
 *  2. exactly ONE check entry: the footer carries the sources action and the check action
 *     and nothing else issues a listing; the client's route vocabulary is exactly the five
 *     routes 0.2.11 uses, `remote-update/status` is never named, and there is no timer in
 *     the update path (no polling, no automatic retry);
 *  3. a versions read is only ever `GET versions?dir=<user value>`: the helper refuses a
 *     missing/relative/archive-shaped/over-long value before touching fetch, sends no body,
 *     and never invents a default directory;
 *  4. metadata is the only read an open dialog may make, it is a body-less GET, its answer
 *     is treated as SUGGESTIONS (`allowedRoots` with origin ∈ config|env|workspace, capped),
 *     and a metadata failure degrades to "unknown" instead of a hidden scan;
 *  5. the stored source list is the single bounded plugin-scoped key with its 20/4096/2048/
 *     200 limits, the `{version:1, items:[…]}` envelope, the refuse-and-count rule and the
 *     dir | archive | remote classification — with no implicit `listing`/`local` kind;
 *  6. materializing the shipped bundle performs no fetch and no storage write.
 *
 * No server, no profile, no network: the bundle is evaluated in the helpers.mjs sandbox
 * with `fetch` throwing and `localStorage` instrumented.
 */
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import test from 'node:test'
import { DIST_CLIENT, ROOT, evaluateClientBundle, materializeFactory, PACKAGE_ID } from './helpers.mjs'
import { PACKAGE_VERSION } from './artifacts-paths.mjs'

const clientReady = existsSync(DIST_CLIENT)
const skip = 'dist/client.js not built yet (run: node scripts/build.mjs)'
const bundle = clientReady ? readFileSync(DIST_CLIENT, 'utf8') : ''

/** Comment-free code text, so a historical comment can never satisfy a marker. */
function codeText(text) {
  return text
    .split('\n')
    .map(line => line.trim())
    .filter(line => line !== '' && !line.startsWith('//') && !line.startsWith('/*') && !line.startsWith('*'))
    .join('\n')
}

const CODE = clientReady ? codeText(bundle) : ''

const METADATA_PATH = '/api/dsh-model-usage/local-update/metadata'
const VERSIONS_PATH = '/api/dsh-model-usage/local-update/versions'
const LATEST_PATH = '/api/dsh-model-usage/local-update/latest'
const PACKAGE_HOST_PATH = '@local/dsh-model-usage'

async function shipped() {
  const { registrations } = await evaluateClientBundle(DIST_CLIENT)
  if (registrations.length !== 1 || registrations[0].id !== PACKAGE_ID) {
    throw new Error(`expected exactly one registration for ${PACKAGE_ID}, got ${registrations.map(r => r.id).join(', ')}`)
  }
  const { exports } = materializeFactory(registrations[0])
  const T = exports.__test
  if (T === null || typeof T !== 'object') throw new Error('the shipped bundle must keep its __test surface')
  return T
}

/** A fetch stub that records every call and answers one JSON body. */
function recordingFetch(answer, status = 200) {
  const calls = []
  const impl = async (url, init) => {
    calls.push({ url, init })
    return {
      ok: status >= 200 && status < 300,
      status,
      text: async () => (typeof answer === 'string' ? answer : JSON.stringify(answer)),
    }
  }
  impl.calls = calls
  return impl
}

// ---------------------------------------------------------------------------
// 1. the retired channel is really gone, not renamed
// ---------------------------------------------------------------------------

test('b15: the shipped bundle contains no trace of the retired latest channel', { skip: clientReady ? false : skip }, () => {
  if (CODE.includes(LATEST_PATH)) throw new Error('dist/client.js still names the retired local-update/latest route')
  if (/\bLATEST_ENDPOINT\b/.test(CODE)) throw new Error('the LATEST_ENDPOINT constant must be gone with the channel')
  for (const gone of ['data-dshmu-latest-action', 'data-dshmu-versions-action', 'dshmu-update-latest',
    'dshmu-update-versions-reload', '检查最新本地版本', '重新读取版本列表']) {
    if (CODE.includes(gone)) throw new Error(`a removed 0.2.10 control marker survived in the bundle: ${gone}`)
  }
  if (/['"]reload['"]/.test(CODE)) throw new Error('the reload-versions action must be gone, not renamed')
  if (/['"]listing['"]/.test(CODE)) throw new Error("0.2.10's implicit 'listing' origin must be gone")
})

test('b15: the client route vocabulary is exactly the seven 0.2.13 routes', { skip: clientReady ? false : skip }, async () => {
  const T = await shipped()
  if (T.METADATA_ENDPOINT !== METADATA_PATH) throw new Error(`METADATA_ENDPOINT: ${T.METADATA_ENDPOINT}`)
  if (T.VERSIONS_ENDPOINT !== VERSIONS_PATH) throw new Error(`VERSIONS_ENDPOINT: ${T.VERSIONS_ENDPOINT}`)
  if (T.VERSIONS_DIR_PARAM !== 'dir') throw new Error(`the versions parameter must be 'dir', got ${T.VERSIONS_DIR_PARAM}`)
  const routes = [...new Set([...CODE.matchAll(/['"](\/api\/dsh-model-usage[A-Za-z0-9/_-]*)['"]/g)].map(m => m[1]))].sort()
  const expected = [
    METADATA_PATH, VERSIONS_PATH,
    '/api/dsh-model-usage/local-update/preview',
    '/api/dsh-model-usage/remote-update/preview',
    // 0.2.13: the two explicit GitHub Releases routes, both POST-only.
    '/api/dsh-model-usage/remote-update/releases',
    '/api/dsh-model-usage/remote-update/release-preview',
    '/api/dsh-model-usage/summary',
  ].sort()
  if (JSON.stringify(routes) !== JSON.stringify(expected)) {
    throw new Error(`shipped routes changed: ${JSON.stringify(routes)} != ${JSON.stringify(expected)}`)
  }
  if (CODE.includes('remote-update/status')) throw new Error('the client must never call or poll GET remote-update/status')
})

// ---------------------------------------------------------------------------
// 2. ONE check entry, and nothing else that can list
// ---------------------------------------------------------------------------

test('b15: the dialog exposes exactly one check action and no timer-driven check', { skip: clientReady ? false : skip }, () => {
  const actions = [...CODE.matchAll(/['"]data-dshmu-update-action['"]\s*:\s*['"]([a-z-]+)['"]/g)].map(m => m[1])
  const unique = [...new Set(actions)].sort()
  // 'cancel' is the install-cancel the panel shows ONLY while an install is running
  // (0.2.6 vocabulary, kept); it is not a check entry and must not reach any route.
  if (JSON.stringify(unique) !== JSON.stringify(['cancel', 'check', 'sources'])) {
    throw new Error(`the dialog may expose only sources + the single Check (+ the install cancel), got ${JSON.stringify(unique)}`)
  }
  const checkSites = actions.filter(a => a === 'check').length
  if (checkSites !== 1) throw new Error(`exactly one check action declaration is allowed, got ${checkSites}`)
  if (!/'data-dshmu-update-action': 'cancel'[\s\S]{0,240}controller\.cancel\(\)/.test(CODE)) {
    throw new Error('the cancel action must stay the install-cancel (controller.cancel), never a re-check')
  }
  if (/setInterval\(/.test(CODE)) throw new Error('the update path must not poll on a timer')
  if (!CODE.includes('data-dshmu-check-enabled')) {
    throw new Error('the single Check must expose its disabled state so an empty source list cannot be pressed')
  }
  if (!CODE.includes('data-dshmu-update-empty')) throw new Error('an explicit-only list must render the empty state')
})

// ---------------------------------------------------------------------------
// 3. a versions read is only ever an explicit dir GET
// ---------------------------------------------------------------------------

test('b15: fetchLocalVersions sends exactly versions?dir=<value> and refuses anything implicit', { skip: clientReady ? false : skip }, async () => {
  const T = await shipped()
  const body = {
    source: { kind: 'local', path: '/home/user/artifacts' },
    currentVersion: '0.2.11', latest: null, versions: [], truncated: false, reason: null,
  }
  const dir = '/home/user/Documents/deepseek-harness/default-workspace/artifacts'
  const fetchImpl = recordingFetch(body)
  const parsed = await T.fetchLocalVersions(dir, fetchImpl)
  if (fetchImpl.calls.length !== 1) throw new Error(`a versions read is exactly one request, got ${fetchImpl.calls.length}`)
  const { url, init } = fetchImpl.calls[0]
  if (url !== `${VERSIONS_PATH}?dir=${encodeURIComponent(dir)}`) throw new Error(`versions URL: ${url}`)
  if (String(init?.method ?? 'GET').toUpperCase() !== 'GET') throw new Error('versions must be GET')
  if (init?.body !== undefined && init?.body !== null) throw new Error('a versions read must send no body')
  if (parsed && parsed.entries !== undefined && parsed.entries.length !== 0) {
    throw new Error('an empty listing must stay empty')
  }
  // Nothing implicit: an unusable value never reaches fetch.
  for (const bad of ['', '   ', 'artifacts/v0.9.0', `${dir}/local-dsh-model-usage-0.9.0.tgz`, `/${'a'.repeat(5000)}`, `${dir}?x=1`, `${dir}#f`]) {
    const guard = recordingFetch(body)
    let threw = null
    try {
      await T.fetchLocalVersions(bad, guard)
    } catch (error) {
      threw = error?.code ?? error?.message
    }
    if (!threw) throw new Error(`an implicit or malformed dir must be refused: ${JSON.stringify(bad)}`)
    if (guard.calls.length !== 0) throw new Error(`a refused dir must cost no request: ${JSON.stringify(bad)}`)
  }
})

test('b15: metadata is a body-less GET and its roots are suggestions only', { skip: clientReady ? false : skip }, async () => {
  const T = await shipped()
  const answer = {
    package: PACKAGE_HOST_PATH,
    currentVersion: '0.2.11',
    discovery: 'explicit',
    localUpdateCheck: true,
    allowedRoots: [
      { path: '/srv/artifacts', origin: 'config' },
      { path: '/home/user/Documents/deepseek-harness/default-workspace/artifacts', origin: 'workspace' },
      { path: '/elsewhere', origin: 'made-up' },
    ],
  }
  const fetchImpl = recordingFetch(answer)
  const meta = await T.fetchUpdateMetadata(fetchImpl)
  if (fetchImpl.calls.length !== 1) throw new Error(`metadata is one request, got ${fetchImpl.calls.length}`)
  const { url, init } = fetchImpl.calls[0]
  if (url !== METADATA_PATH) throw new Error(`metadata URL must carry no query: ${url}`)
  if (String(init?.method ?? 'GET').toUpperCase() !== 'GET') throw new Error('metadata must be GET')
  if (init?.body !== undefined && init?.body !== null) throw new Error('metadata must send no body')
  const roots = meta?.allowedRoots ?? meta?.roots ?? []
  if (!Array.isArray(roots)) throw new Error(`allowedRoots must be an array, got ${JSON.stringify(meta)}`)
  if (roots.some(r => !['config', 'env', 'workspace'].includes(r.origin))) {
    throw new Error(`an unknown origin must be dropped, never rendered: ${JSON.stringify(roots)}`)
  }
  if (roots.length > T.ALLOWED_ROOTS_MAX) throw new Error(`allowedRoots must be capped at ${T.ALLOWED_ROOTS_MAX}`)
  if (T.ALLOWED_ORIGIN_SET?.config !== true || T.ALLOWED_ORIGIN_SET?.env !== true || T.ALLOWED_ORIGIN_SET?.workspace !== true) {
    throw new Error('the three host-derived origins must be the accepted set')
  }
  // Metadata is never a listing: nothing in this path may name a directory parameter.
  if (JSON.stringify(fetchImpl.calls).includes('dir=')) throw new Error('metadata must not smuggle a versions scan')
})

test('b15: a metadata failure degrades to unknown, never to a hidden scan', { skip: clientReady ? false : skip }, async () => {
  const T = await shipped()
  const failing = recordingFetch({ error: 'metadata-failed', message: 'no' }, 500)
  let outcome = null
  let thrown = null
  try {
    outcome = await T.fetchUpdateMetadata(failing)
  } catch (error) {
    thrown = error
  }
  if (thrown) {
    const code = thrown.code ?? ''
    if (!/metadata/.test(String(code))) throw new Error(`metadata failure must be labelled, got ${JSON.stringify({ code, message: thrown.message })}`)
    if (typeof T.emptyMetadataChannel !== 'function') throw new Error('the bundle must offer an unknown-channel fallback')
    const empty = T.emptyMetadataChannel()
    if ((empty?.allowedRoots ?? []).length !== 0) throw new Error('the fallback channel lists no root')
    return
  }
  if ((outcome?.allowedRoots ?? []).length !== 0) throw new Error('a failed metadata answer must yield no roots')
  if (outcome?.currentVersion) throw new Error('a failed metadata answer must not claim a running version')
})

// ---------------------------------------------------------------------------
// 4. the stored list is bounded, explicit and classified
// ---------------------------------------------------------------------------

test('b15: the source store keeps the single bounded key and the published limits', { skip: clientReady ? false : skip }, async () => {
  const T = await shipped()
  if (T.SOURCE_STORAGE_KEY !== 'dshmu.update.sources.v1') throw new Error(`SOURCE_STORAGE_KEY: ${T.SOURCE_STORAGE_KEY}`)
  if (T.SOURCE_STORE_VERSION !== 1) throw new Error(`SOURCE_STORE_VERSION: ${T.SOURCE_STORE_VERSION}`)
  if (T.SOURCE_MAX_ITEMS !== 20) throw new Error(`SOURCE_MAX_ITEMS: ${T.SOURCE_MAX_ITEMS}`)
  if (T.SOURCE_CHECK_MAX_CANDIDATES !== 20) throw new Error(`SOURCE_CHECK_MAX_CANDIDATES: ${T.SOURCE_CHECK_MAX_CANDIDATES}`)
  if (T.VERSIONS_MAX_ROWS !== 200) throw new Error(`VERSIONS_MAX_ROWS: ${T.VERSIONS_MAX_ROWS}`)
  if (T.UPDATE_PATH_MAX_LENGTH !== 4096) throw new Error(`UPDATE_PATH_MAX_LENGTH: ${T.UPDATE_PATH_MAX_LENGTH}`)
  if (T.UPDATE_REMOTE_MAX_LENGTH !== 2048) throw new Error(`UPDATE_REMOTE_MAX_LENGTH: ${T.UPDATE_REMOTE_MAX_LENGTH}`)
  const empty = T.emptyUpdateSources()
  if (JSON.stringify(empty.items) !== '[]' || empty.dropped !== 0 || empty.truncated !== false) {
    throw new Error(`an empty store starts with nothing: ${JSON.stringify(empty)}`)
  }
  if (Object.keys(T.emptySourceRun()).length === 0) throw new Error('the run block must have a defined empty shape')
  // one key literal only, no second store
  const keys = [...new Set([...CODE.matchAll(/['"](dshmu\.[a-z0-9.]+)['"]/g)].map(m => m[1]))]
  if (keys.length !== 1 || keys[0] !== 'dshmu.update.sources.v1') {
    throw new Error(`the client must use exactly one storage key, got ${JSON.stringify(keys)}`)
  }
})

test('b15: classification is dir | archive | remote | repo, and never a silent accept', { skip: clientReady ? false : skip }, async () => {
  const T = await shipped()
  const cases = [
    ['/home/u/Documents/deepseek-harness/default-workspace/artifacts', 'dir'],
    ['/home/u/artifacts/v0.9.0/local-dsh-model-usage-0.9.0.tgz', 'archive'],
    ['https://github.com/o/r/releases/download/v0.9.0/a.tgz', 'remote'],
    ['http://host/a.tgz', 'invalid'],
    ['https://user:pw@host/a.tgz', 'invalid'],
    ['https://host/a.tgz?token=***', 'remote'],
    ['/home/u/Documents/deepseek-harness/default-workspace/artifacts ', 'dir'],
    // 0.2.13 adds a fourth kind. A two-segment relative token is now a repository slug, not an
    // invalid path — this is the one place where the new kind makes a previously-rejected input
    // accepted, so the safety of that choice is asserted right below rather than left implicit:
    // a repo classification can never carry a filesystem path, and never reaches a local route.
    ['relative/dir', 'repo'],
    ['/home/u/dir#fragment', 'invalid'],
    ['', 'invalid'],
  ]
  for (const [value, want] of cases) {
    const info = T.classifyUpdateSource(value)
    if (info?.kind !== want) throw new Error(`classify(${JSON.stringify(value)}) = ${JSON.stringify(info)}, want kind '${want}'`)
  }
  // The ambiguity is contained: an owner/repo-shaped string is classified as a remote repository
  // target and is NEVER handed to the directory/archive channel, so a mistyped relative path can
  // only ever be refused by the host's repo allow-list — it cannot open, stat or list a path.
  const repoShaped = T.classifyUpdateSource('someone/else')
  if (repoShaped?.kind !== 'repo') throw new Error(`a bare owner/repo token must classify as repo, got ${JSON.stringify(repoShaped)}`)
  if (repoShaped.url !== null) throw new Error('a repo classification must not carry a URL')
  if (repoShaped.path !== undefined && repoShaped.path !== null) throw new Error('a repo classification must never carry a filesystem path')
  if (repoShaped.repo !== 'someone/else') throw new Error(`the repo slug must be canonical, got ${JSON.stringify(repoShaped.repo)}`)
  if (T.UPDATE_SOURCE_KIND !== 'local') throw new Error("the Host's source kind stays 'local'")
  const rowKinds = Object.keys(T.ROW_ORIGIN_KEYS ?? {})
  if (rowKinds.some(k => k === 'listing' || k === 'local')) {
    throw new Error(`merged rows are labelled by their explicit origin, got ${JSON.stringify(rowKinds)}`)
  }
})

test('b15: normalizeHostDirectory accepts only an absolute directory the user named', { skip: clientReady ? false : skip }, async () => {
  const T = await shipped()
  const good = '/home/u/Documents/deepseek-harness/default-workspace/artifacts'
  if (T.normalizeHostDirectory(good) !== good) throw new Error('an absolute directory must survive normalization')
  if (T.normalizeHostDirectory(`  ${good}  `) !== good) throw new Error('surrounding whitespace must be trimmed, not stored')
  for (const bad of ['', '/', 'artifacts', `/${'a'.repeat(5000)}`, `${good}/a.tgz`, `${good}?q=1`, `${good}#f`, `${good}\u0001`, null, 7]) {
    if (T.normalizeHostDirectory(bad) !== null) throw new Error(`must be refused: ${JSON.stringify(bad)}`)
  }
})

test('b15: the store refuses an unnormalizable value and counts it, never storing it', { skip: clientReady ? false : skip }, async () => {
  const T = await shipped()
  for (const bad of ['https://user:pw@host/a.tgz', 'https://host/a.tgz?token=***', 'https://host/a.tgz#frag',
    'relative/a.tgz', 'ftp://host/a.tgz', '', '   ', '/home/u/dir#f']) {
    if (T.normalizeSourceLink(bad) !== null) throw new Error(`must be refused before any write: ${JSON.stringify(bad)}`)
  }
  if (T.normalizeSourceLink('  /home/u/Documents/deepseek-harness/default-workspace/artifacts  ')
    !== '/home/u/Documents/deepseek-harness/default-workspace/artifacts') {
    throw new Error('a valid directory row must be trimmed and kept')
  }
  const encoded = T.encodeSourceStore(['/home/u/artifacts/v0.9.0/local-dsh-model-usage-0.9.0.tgz'])
  if (JSON.parse(encoded).version !== 1 || !Array.isArray(JSON.parse(encoded).items)) {
    throw new Error(`envelope shape: ${encoded}`)
  }
  const decoded = T.decodeSourceStore(JSON.stringify({ version: 1, items: [
    '/home/u/Documents/deepseek-harness/default-workspace/artifacts',
    'https://user:pw@host/a.tgz',
    'not-an-address',
    '/home/u/again/v1/local-dsh-model-usage-1.0.0.tgz?x=1',
  ] }))
  if (decoded.items.length !== 1) throw new Error(`only the one valid row survives: ${JSON.stringify(decoded)}`)
  if (decoded.dropped !== 3) throw new Error(`refused rows are counted, never stored: ${JSON.stringify(decoded)}`)
  const foreign = T.decodeSourceStore(JSON.stringify({ version: 99, items: ['/home/u/Documents/deepseek-harness/default-workspace/artifacts'] }))
  if (foreign.items.length !== 0) throw new Error('an unknown envelope version is ignored, not guessed at')
  const junk = T.decodeSourceStore('{not json')
  if (junk.items.length !== 0 || junk.dropped !== 0) throw new Error('unreadable storage answers an empty list')
  if (T.readSourceLinks(null).available !== false) throw new Error('a browser without storage must be reported, not faked')
})

test('b15: the single Check walks only the saved rows, capped and de-duplicated', { skip: clientReady ? false : skip }, async () => {
  const T = await shipped()
  const nothing = T.sourceCandidatesOf([])
  if (JSON.stringify(nothing.values) !== '[]' || nothing.truncated !== false) {
    throw new Error(`with zero saved rows there is no candidate at all (no implicit default path): ${JSON.stringify(nothing)}`)
  }
  const dir = '/home/u/Documents/deepseek-harness/default-workspace/artifacts'
  const many = [dir, dir, ...Array.from({ length: 30 }, (_x, i) => `/home/u/other${i}/artifacts`)]
  const walk = T.sourceCandidatesOf(many)
  if (walk.values.length !== T.SOURCE_CHECK_MAX_CANDIDATES) {
    throw new Error(`one run walks at most ${T.SOURCE_CHECK_MAX_CANDIDATES} candidates, got ${walk.values.length}`)
  }
  if (walk.truncated !== true) throw new Error('an over-cap list must say so')
  if (new Set(walk.values).size !== walk.values.length) throw new Error('candidates must be de-duplicated')
  if (walk.values[0] !== dir) throw new Error('the run keeps row order')
})

// ---------------------------------------------------------------------------
// 5. the artifact itself stays clean
// ---------------------------------------------------------------------------

test('b15: materializing the shipped bundle performs no fetch and no storage write', { skip: clientReady ? false : skip }, async () => {
  const { registrations, context } = await evaluateClientBundle(DIST_CLIENT)
  const writes = []
  const reads = []
  context.localStorage.setItem = (key, value) => { writes.push([key, value]) }
  context.localStorage.getItem = (key) => { reads.push(key); return null }
  context.localStorage.removeItem = (key) => { writes.push([key, null]) }
  let fetched = 0
  context.fetch = () => { fetched += 1; throw new Error('the shipped bundle must not fetch at materialization') }
  materializeFactory(registrations[0])
  if (fetched !== 0) throw new Error(`materialization issued ${fetched} request(s)`)
  if (writes.length !== 0) throw new Error(`materialization wrote ${JSON.stringify(writes)}`)
  if (reads.length !== 0) throw new Error(`materialization read storage ${reads.length} time(s) before the user opened anything`)
})

test('b15: the bundle names its own version and carries the build stamp', { skip: clientReady ? false : skip }, () => {
  // The stamp must name THIS release, not the release this test file was written for.
  if (!bundle.includes(PACKAGE_VERSION)) throw new Error(`dist/client.js must name the release it was built for (${PACKAGE_VERSION})`)
  if (/GENERATED by scripts\/build\.mjs/.test(bundle) === false) throw new Error('dist/client.js must be marked as generated')
  const stamp = /CLIENT_BUILD client sha256:[0-9a-f]{12}/.exec(bundle)
  if (stamp === null) throw new Error('the client bundle must carry its content-hash build stamp (rebuild = new bytes)')
  const hostText = readFileSync(join(ROOT, 'dist/index.js'), 'utf8')
  if (hostText.includes('data-dshmu')) throw new Error('the host bundle must not carry client markers')
})
