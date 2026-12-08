/**
 * Shared helpers for the maintainer-owned integration tests (0.2.11).
 *
 * 0.2.11 changes the discovery surface only: GET local-update/versions now REQUIRES an
 * explicit `dir` (400 dir-required / 400 dir-invalid / 403 dir-not-allowed /
 * 404 dir-unavailable / 500 versions-failed), a NON-SCANNING GET local-update/metadata
 * supplies the running version plus the host-derived roots as suggestions, and GET
 * local-update/latest is RETIRED (410 for every method). The statistics contract below is
 * the unchanged one every release since 0.1 has carried; see test/integration/README.md
 * for the full 0.2.11 surface.
 *
 * Contract under test (do not invent a second protocol):
 *   GET /api/dsh-model-usage/summary?period=total|month|week|day&tz=<IANA>
 *   200 → { period, tz, enabledAt, generatedAt, totals, rows }
 *   totals numeric fields: requests, unknownRequests, uncachedInputTokens,
 *     cacheReadTokens, cacheWriteTokens, outputTokens, totalTokens
 *   rows: one per provider/model, carrying the same numeric fields.
 *   missing/lost usage must NOT be padded to zero (counted via unknownRequests).
 *
 * 0.2.6 adds one read-only route to the same authenticated surface:
 *   GET /api/dsh-model-usage/local-update/latest
 *     -> 200 { update: null } | { update: { path, spec, name, version } }
 *     -> 405 + Allow: GET for any other method; 401/403 empty from the fence
 *   The artifact root is host-side only (row config `localUpdateArtifactRoot`
 *   → env DSH_MODEL_USAGE_ARTIFACT_ROOT → derived workspace), never a query
 *   parameter, and discovering an archive installs nothing.
 */
import { appendFileSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'

export const ROOT = join(import.meta.dirname, '..', '..')
/** Every integration temp artifact stays inside the new package's private cache. */
export const CACHE_ROOT = join(ROOT, '.cache', 'assembly')
// Each integration FILE gets its own subdirectory: concurrent `node --test` runs and
// cleanup hooks can never remove another file's fixture root out from under it (a
// missing hostile root changes 500 versions-failed into 404 dir-unavailable, which is
// exactly the order-sensitivity b10/b16 saw once).
const invoked = process.argv.slice(2).find(arg => arg.endsWith('.mjs')) ?? 'shared'
const fileScope = invoked.split('/').pop().replace(/[^A-Za-z0-9._-]/g, '_')
export const TMP_ROOT = join(CACHE_ROOT, 'tmp', fileScope)
mkdirSync(TMP_ROOT, { recursive: true })
process.env.TMPDIR = TMP_ROOT
process.env.TMP = TMP_ROOT
process.env.TEMP = TMP_ROOT
export const DIST_HOST = join(ROOT, 'dist/index.js')
export const DIST_CLIENT = join(ROOT, 'dist/client.js')
export const ROUTE_PATH = '/api/dsh-model-usage/summary'
export const PACKAGE_ID = '@local/dsh-model-usage'
export const PANEL_ID = 'model-usage'

export const TOTALS_FIELDS = [
  'requests', 'unknownRequests', 'uncachedInputTokens', 'cacheReadTokens',
  'cacheWriteTokens', 'outputTokens', 'totalTokens',
]

/** Fresh temporary DSH_HOME under .cache/assembly/tmp; returns [path, dispose]. */
export function tempDshHome(name) {
  const dir = join(TMP_ROOT, `dsh-model-usage-026-test-${name}-${process.pid}-${Math.random().toString(36).slice(2)}`)
  rmSync(dir, { recursive: true, force: true })
  mkdirSync(join(dir, 'model-usage'), { recursive: true })
  return [dir, () => rmSync(dir, { recursive: true, force: true })]
}

/** Seed <home>/model-usage/state.json exactly as the host writes it ({v:1, enabledAt ISO}). */
export function seedEnabledAt(home, epochMs) {
  writeFileSync(
    join(home, 'model-usage', 'state.json'),
    `${JSON.stringify({ v: 1, enabledAt: new Date(epochMs).toISOString() }, null, 2)}\n`,
  )
}

/** Read the host-written state.json. */
export function readState(home) {
  return JSON.parse(readFileSync(join(home, 'model-usage', 'state.json'), 'utf8'))
}

/** Read the host-written usage.jsonl as parsed rows (host-owned format). */
export function readUsageRows(home) {
  const text = readFileSync(join(home, 'model-usage', 'usage.jsonl'), 'utf8')
  return text.split('\n').filter(line => line.trim() !== '').map(line => JSON.parse(line))
}

/** Append one raw line to usage.jsonl (already in host format). */
export function appendUsageRow(home, row) {
  appendFileSync(join(home, 'model-usage', 'usage.jsonl'), `${JSON.stringify(row)}\n`)
}

/**
 * Import dist/index.js with a fresh module instance and a given DSH_HOME.
 * The host must resolve its storage root inside apply (per contract), so the
 * env must be set before apply is invoked; busting the import cache gives
 * every scenario an independent module instance.
 */
export async function loadHost(home) {
  process.env.DSH_HOME = home
  return import(`${pathToFileURL(DIST_HOST).href}?instance=${encodeURIComponent(home)}`)
}

/** Minimal IncomingMessage-like request. */
export function mockReq(method, url, headers = {}) {
  return { method, url, headers: { host: '127.0.0.1:3080', ...headers } }
}

/** Minimal ServerResponse-like capture. */
export function mockRes() {
  const res = {
    statusCode: 0,
    headers: {},
    body: null,
    ended: false,
    setHeader(name, value) { res.headers[String(name).toLowerCase()] = value },
    end(chunk) { res.ended = true; if (chunk !== undefined) res.body = chunk },
  }
  return res
}

export function parseJson(res) {
  if (typeof res.body !== 'string') throw new Error(`expected JSON string body, got ${typeof res.body}`)
  return JSON.parse(res.body)
}

/**
 * The peer that the DSH 0.2.3-alpha.3 web carrier admits and hands to a route registered with
 * `auth: 'required'` (installed evidence: dsh-host-webserver lib/types/index.d.ts:105-113 and
 * :784-794; the shipped pattern dsh-host-open-in-app/src/index.ts:170-185 then tests
 * `peer?.principal.kind !== 'owner'`). `GUEST_PEER` and the literal `'none'` cover the two
 * refusals: a non-owner principal and a request the carrier never admitted.
 */
export const OWNER_PEER = Object.freeze({ principal: Object.freeze({ kind: 'owner', id: 'integration-owner' }) })
export const GUEST_PEER = Object.freeze({ principal: Object.freeze({ kind: 'guest', id: 'integration-guest' }) })

/**
 * Fake cordis context: captures effect() route registrations and on() event
 * listeners; exposes webServer/connection both as properties (ctx.webServer)
 * and via get() so either author-side access pattern works.
 *
 * 0.2.14 re-shapes this fake onto the carrier instead of onto the old helper API. Two rules
 * the previous version encoded are now wrong and were removed:
 *  - `connection.requestRejection` does not exist on this runtime (upgrade guide
 *    v0.2.2-rc.2/connection-page-peer, live from 0.2.2-rc.3). The fake connection therefore
 *    exposes the modern surface (admit / createPeer / browserPeer / rpc / fetch / authentication)
 *    and NO `requestRejection`: a host that still calls it fails here with a TypeError instead
 *    of being quietly gratified by a stub.
 *  - admission happens BEFORE the handler runs, and the handler receives the peer as its third
 *    argument. `register()` wraps the route the way the carrier does: the stored `handler`
 *    auto-presents `peer` (default `OWNER_PEER`; pass `peer: 'none'` to model an unadmitted
 *    request, which the carrier itself answers 503 without reaching the handler), while
 *    `rawHandler` stays the plugin's own function so a test can assert the handler's
 *    fail-closed behaviour when it is handed no peer at all.
 */
export function makeFakeCtx({ connection, webServer, peer = OWNER_PEER } = {}) {
  const routes = []
  const listeners = new Map()
  const effectLabels = []
  const connectionFake = connection ?? {
    admit: async () => ({ allowed: true }),
    createPeer: () => ({ dispose: () => {} }),
    browserPeer: null,
    rpc: {},
    fetch: () => { throw new Error('integration helper: the fake connection performs no fetch') },
    authentication: { register: () => () => {} },
  }
  if (connectionFake !== connection && 'requestRejection' in connectionFake) {
    throw new Error('makeFakeCtx: a carrier-shaped fake must not expose requestRejection (removed from DSH in 0.2.2-rc.3)')
  }
  const defaultPeer = peer === 'none' ? undefined : peer
  const webServerFake = webServer ?? {
    protocol: 'http:',
    host: '127.0.0.1',
    port: 3080,
    register(route) {
      const raw = route.handler
      const admitted = {
        ...route,
        rawHandler: raw,
        handler: (req, res, peerArg) => {
          if (route.auth === 'required' && defaultPeer === undefined && peerArg === undefined) {
            res.statusCode = 503
            res.setHeader('Cache-Control', 'no-store')
            res.end(JSON.stringify({ error: 'authentication-unavailable' }))
            return undefined
          }
          return raw(req, res, peerArg === undefined ? defaultPeer : peerArg)
        },
      }
      routes.push(admitted)
      return () => {}
    },
  }
  const ctx = {
    effect(fn, label) { effectLabels.push(label); return fn() },
    on(event, handler) {
      if (!listeners.has(event)) listeners.set(event, [])
      listeners.get(event).push(handler)
      return () => { listeners.set(event, listeners.get(event).filter(h => h !== handler)) }
    },
    get(name) { return name === 'connection' ? connectionFake : name === 'webServer' ? webServerFake : undefined },
    emit(event, ...args) { for (const handler of listeners.get(event) ?? []) handler(...args) },
    __routes: routes,
    __effectLabels: effectLabels,
    __listeners: listeners,
  }
  ctx.webServer = webServerFake
  ctx.connection = connectionFake
  return ctx
}

/**
 * The 0.2.14 fence invariant, asserted rather than assumed: every route this plugin registers
 * is `kind: 'exact'` AND `auth: 'required'`, and the count is exactly what the build declares.
 * A route that quietly drops its `auth` would still answer in-process under a permissive stub,
 * which is precisely the regression this check exists to refuse.
 */
export function assertAllRoutesFenced(ctx, expectedCount) {
  const unfenced = ctx.__routes.filter(r => r.kind !== 'exact' || r.auth !== 'required')
  if (unfenced.length > 0) {
    throw new Error(`every route must register with kind:'exact' and auth:'required'; unfenced: ${unfenced.map(r => r.path).join(', ')}`)
  }
  if (expectedCount !== undefined && ctx.__routes.length !== expectedCount) {
    throw new Error(`expected ${expectedCount} registered routes, got ${ctx.__routes.length}: ${ctx.__routes.map(r => r.path).join(', ')}`)
  }
  return ctx.__routes
}

/**
 * The 0.2.14 refusal contract, shared so no test invents its own.
 *
 * Where 0.2.13 asserted "the connection fence answers a bare 401/403 with an empty body", the
 * carrier now answers unauthenticated requests itself (503 `authentication unavailable`, 401 or
 * 403) and the plugin's handler only ever sees an admitted peer. What the handler owes the world
 * is therefore different, and it is not weaker: a missing peer, a non-owner principal, or a
 * connection surface it cannot recognise must produce 403 with the JSON body
 * `{ error: 'forbidden', message: 'owner access required' }` and `Cache-Control: no-store`, and
 * it must cost no ledger read, no filesystem access and no outbound request.
 */
export function expectOwnerRefusal(res, label = 'owner refusal') {
  if (res.statusCode !== 403) throw new Error(`${label}: expected 403, got ${res.statusCode}`)
  let body = null
  try { body = JSON.parse(String(res.body)) } catch { body = null }
  if (body === null || body.error !== 'forbidden' || body.message !== 'owner access required') {
    throw new Error(`${label}: expected {error:'forbidden',message:'owner access required'}, got ${JSON.stringify(res.body)}`)
  }
  if (res.headers['cache-control'] !== 'no-store') {
    throw new Error(`${label}: a refusal must be no-store, got ${JSON.stringify(res.headers['cache-control'])}`)
  }
  return body
}



/** The one route the plugin must register. */
export function findSummaryRoute(ctx) {
  const route = ctx.__routes.find(r => r?.path === ROUTE_PATH && typeof r.handler === 'function')
  if (route === undefined) throw new Error(`no ${ROUTE_PATH} route registered; got: ${JSON.stringify(ctx.__routes.map(r => r?.path))}`)
  return route
}

/**
 * React stub returning plain descriptors; hook-shaped for the hooks a page
 * component may call when invoked directly under the stub.
 */
export function reactStub() {
  const noop = () => {}
  const hooks = {
    useState(initial) { return [typeof initial === 'function' ? initial() : initial, noop] },
    useEffect: () => undefined,
    useLayoutEffect: () => undefined,
    useCallback: fn => fn,
    useMemo: fn => (typeof fn === 'function' ? fn() : undefined),
    useRef: (initial) => ({ current: initial ?? null }),
    useReducer: (reducer, initial) => [initial, noop],
    createContext: () => ({ Provider: 'Provider', Consumer: 'Consumer' }),
    createElement(type, props, ...children) { return { type, props, children } },
    cloneElement(element, props) { return { ...element, props: { ...element.props, ...props } } },
    Fragment: 'Fragment',
    StrictMode: 'StrictMode',
    memo(component) { return component },
    forwardRef(render) { return render },
    Children: { map: (c, f) => c, count: c => (Array.isArray(c) ? c.length : c ? 1 : 0) },
  }
  return new Proxy(hooks, {
    get(target, prop) {
      if (prop in target) return target[prop]
      if (prop === Symbol.toStringTag) return 'Module'
      return (...args) => ({ type: prop, props: args[1], children: args.slice(2) })
    },
  })
}

/**
 * Evaluate the wrapped dist/client.js inside a VM sandbox, returning
 * { registrations, styleNodes, context } for assertions. The document shim
 * tracks injected <style> nodes so author-side "already injected" guards see
 * them (idempotence is observable), and fetch throws to prove the factory
 * body performs no network work at materialization.
 */
export async function evaluateClientBundle(clientPath, options = {}) {
  const vm = await import('node:vm')
  const source = readFileSync(clientPath, 'utf8')
  const registrations = []
  const styleNodes = []
  const networkCalls = []
  const storageWrites = []
  const makeElement = () => {
    const node = { textContent: '', attrs: {}, isConnected: true, id: '' }
    node.setAttribute = (name, value) => { node.attrs[name] = String(value) }
    node.getAttribute = (name) => node.attrs[name]
    node.remove = () => { node.isConnected = false }
    return node
  }
  const createdElements = []
  const findStyle = (selector) => {
    const match = /data-plugin-css\s*=\s*"([^"]+)"/.exec(selector)
    if (match === null) return null
    return styleNodes.find(node => node.attrs['data-plugin-css'] === match[1]) ?? null
  }
  const documentShim = {
    head: { appendChild(node) { styleNodes.push(node) } },
    documentElement: { appendChild(node) { styleNodes.push(node) } },
    createElement(tag) {
      const node = tag.toLowerCase() === 'style' ? makeElement() : makeElement()
      createdElements.push(node)
      return node
    },
    getElementById(id) {
      return [...styleNodes, ...createdElements].find(node => node.id === id) ?? null
    },
    querySelector(selector) { return findStyle(String(selector)) },
    querySelectorAll() { return [] },
    addEventListener() {},
  }
  const sandbox = {
    window: { __ModuleLoader__: { load: r => registrations.push(r) }, addEventListener() {} },
    document: documentShim,
    navigator: { language: 'zh-CN' },
    localStorage: {
      getItem: () => null,
      setItem(key, value) {
        storageWrites.push(String(key))
        if (typeof options.onStorageWrite === 'function') options.onStorageWrite(String(key), value)
      },
      removeItem(key) { storageWrites.push(`remove:${String(key)}`) },
    },
    fetch: (...args) => {
      networkCalls.push(String(args[0] ?? ''))
      if (typeof options.onFetch === 'function') return options.onFetch(args[0])
      throw new Error('fetch must not run at materialization')
    },
    location: { pathname: '/' },
    console,
  }
  const context = vm.createContext(sandbox)
  vm.runInContext(source, context, { filename: 'dist/client.js' })
  return { registrations, styleNodes, context, networkCalls, storageWrites }
}

/**
 * Materialize a registered client factory with guarded require (react only).
 * Returns { exports, requireCalls }.
 */
export function materializeFactory(registration) {
  const requireCalls = []
  const exports = registration.factory(spec => {
    requireCalls.push(spec)
    if (spec !== 'react') throw new Error(`baseline violation: client required "${spec}"`)
    return reactStub()
  })
  return { exports, requireCalls }
}

/**
 * Fake client ctx: captures slots.inject/slots.register pairs.
 * __flushInjections() invokes every captured inject factory the way a slot
 * region would at declaration lifetime.
 */
export function makeFakeClientCtx(extraServices = {}) {
  const injected = []
  const registered = []
  const slots = {
    inject(name, factory) { injected.push({ name, factory }) },
    register(options, component) { registered.push({ options, component }); return { dispose() {} } },
  }
  return {
    slots,
    injected,
    registered,
    effect(fn) { return fn?.() },
    on() { return () => {} },
    locale: extraServices.locale ?? {
      resolveText: text => String(text),
      languages: ['zh-CN'],
    },
    __flushInjections() {
      const handles = []
      for (const { factory } of injected) handles.push(factory())
      return handles
    },
  }
}

// ---------------------------------------------------------------------------
// Time-zone reference math (independent of the host implementation).
// ---------------------------------------------------------------------------
function wallParts(ms, tz) {
  const formatter = new Intl.DateTimeFormat('en-CA', {
    timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23',
  })
  const parts = Object.fromEntries(formatter.formatToParts(new Date(ms)).map(p => [p.type, p.value]))
  return {
    y: Number(parts.year), mo: Number(parts.month), d: Number(parts.day),
    h: Number(parts.hour), mi: Number(parts.minute), s: Number(parts.second),
  }
}

function wallToInstant(wall, tz) {
  const asUTC = ({ y, mo, d, h, mi, s }) => Date.UTC(y, mo - 1, d, h, mi, s)
  let guess = asUTC(wall)
  for (let i = 0; i < 4; i++) {
    const observed = wallParts(guess, tz)
    guess += asUTC(wall) - asUTC(observed)
  }
  return guess
}

/** Instant of local midnight (in tz) of the wall-clock day containing ms. */
export function dayStartTz(ms, tz) {
  const wall = wallParts(ms, tz)
  return wallToInstant({ ...wall, h: 0, mi: 0, s: 0 }, tz)
}

/** Calendar-month start (local midnight, day 1) in tz. */
export function monthStartTz(ms, tz) {
  const wall = wallParts(ms, tz)
  return wallToInstant({ y: wall.y, mo: wall.mo, d: 1, h: 0, mi: 0, s: 0 }, tz)
}

/** Monday-start ISO-week start (local midnight) in tz. */
export function weekStartTz(ms, tz) {
  const start = dayStartTz(ms, tz)
  const wall = wallParts(start, tz)
  const weekday = new Date(Date.UTC(wall.y, wall.mo - 1, wall.d)).getUTCDay() // 0=Sun
  return start - ((weekday + 6) % 7) * 86_400_000
}

/**
 * Freeze the host clock to a fixed instant. The delivered host reads time via
 * `new Date()` (ledger `now` default and observer timestamps), so freezing
 * must cover both the Date constructor's no-argument form and `Date.now()`.
 * Returns a restore function.
 */
export function freezeNow(fixedMs) {
  const OriginalDate = Date
  const originalNow = OriginalDate.now
  class FrozenDate extends OriginalDate {
    constructor(...args) {
      if (args.length === 0) super(fixedMs)
      else super(...args)
    }
    static now() { return fixedMs }
  }
  Object.setPrototypeOf(FrozenDate, OriginalDate)
  OriginalDate.now = () => fixedMs
  globalThis.Date = FrozenDate
  return () => {
    globalThis.Date = OriginalDate
    OriginalDate.now = originalNow
  }
}

/** Synthetic session/event payloads (shape per docs/subsystems/session.md). */
export function assistantMessageEvent({ provider, model, usage, interrupted } = {}) {
  return {
    type: 'assistant/message',
    turn: 1,
    step: 1,
    message: { role: 'assistant', source: { kind: 'model', provider, model } },
    ...(usage === undefined ? {} : { usage }),
    ...(interrupted ? { interrupted: true } : {}),
  }
}
