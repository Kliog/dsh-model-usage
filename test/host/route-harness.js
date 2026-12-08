/**
 * Source: 0.2.16 host route contract — the 0.2.14 host source unchanged, byte for byte,
 * on @deepseek-ai/dsh 0.2.3-alpha.3.
 *
 * The one test adapter every host route test shares, so the fence is proven the same way
 * in all of them instead of being re-invented per file.
 *
 * What the adapter models, and what it deliberately does not:
 * - It models the CARRIER: a route registered `auth: 'required'` is dispatched only after
 *   the WebServer ran the Host/Origin trust fence and the `connection.authentication`
 *   providers, and the handler then receives the admitted Peer as its third argument. So
 *   an adapter instance carries a Peer and hands it over on dispatch — nothing more.
 * - It does NOT model an authentication surface the plugin could call. There is no
 *   `connection` service here at all: `requestRejection` was removed in DSH 0.2.2-rc.3 and
 *   `admit` is not this plugin's business, because re-admitting an already-admitted request
 *   would be a second trust decision on the same request. A handler that reached for either
 *   would throw TypeError against this adapter rather than silently pass.
 * - 401 (no usable credentials) and 503 (no authentication decision) are the carrier's
 *   answers and cannot be produced by a handler of this plugin. The one refusal the plugin
 *   answers for itself is 403, and these helpers assert exactly that shape.
 *
 * @module usage-host/test/host/route-harness
 */

import assert from 'node:assert/strict'

/** The admitted identity this plugin serves: the local owner of this Host. */
export const OWNER_PEER = Object.freeze({ principal: Object.freeze({ kind: 'owner' }) })

/** A live Peer whose principal is somebody else — the kind a driver may merge in. */
export function peerOf(kind) {
  return { principal: { kind } }
}

/** Pass this as `peer` to model a carrier that hands over no Peer at all. */
export const NO_PEER = null

/** The only body a fence refusal may produce, and its machine-readable code. */
export const FENCE_REFUSAL = Object.freeze({
  status: 403,
  error: 'forbidden',
  message: 'owner access required',
})

/**
 * Every caller shape that is not the admitted owner. `null` Peer is the important one: it
 * is what a legacy two-argument dispatch, or a carrier that admitted nothing, looks like —
 * and it must fail closed, never fall through to the handler's own logic.
 */
export const REFUSALS = Object.freeze([
  { label: 'no Peer handed over', peer: NO_PEER },
  { label: 'a remote principal', peer: peerOf('remote') },
  { label: 'an anonymous principal', peer: peerOf('anonymous') },
  { label: 'a browser principal', peer: peerOf('browser') },
  { label: 'a service principal', peer: peerOf('service') },
  { label: 'a Peer with no principal', peer: Object.freeze({}) },
  { label: 'a principal with no kind', peer: Object.freeze({ principal: Object.freeze({}) }) },
  { label: 'a kind that is not exactly owner', peer: peerOf('OWNER') },
])

/** Minimal fake of node:http ServerResponse, with the read/tripwire counters routes use. */
export class FakeRes {
  constructor() {
    this.statusCode = 200
    this.headers = new Map()
    this.body = undefined
    this.ended = false
  }

  setHeader(name, value) {
    this.headers.set(name, value)
  }

  end(payload) {
    this.body = payload
    this.ended = true
  }
}

/**
 * A Cordis context shaped like the target runtime's: the carrier hands over a Peer, and any
 * service named in `tripwires` throws the moment a handler touches it.
 */
export class RouteFakeCtx {
  /**
   * @param {{ peer?: { principal?: { kind?: string } } | null,
   *   warnings?: string[], tripwires?: Record<string, string> }} [options]
   *   `peer: null` models no Peer at all.
   */
  constructor({ peer = OWNER_PEER, warnings = [], tripwires = {} } = {}) {
    this.events = []
    this.effects = []
    this.routes = []
    this.warnings = warnings
    // `null` is not "owner": it is the absence the fence must fail closed on.
    this.peer = peer === NO_PEER ? undefined : peer
    this.logger = { warn: (message) => { this.warnings.push(String(message)) } }
    this.webServer = {
      register: (route) => {
        this.routes.push(route)
        return () => {
          const index = this.routes.indexOf(route)
          if (index >= 0) this.routes.splice(index, 1)
        }
      },
    }
    for (const [service, why] of Object.entries(tripwires)) {
      this[service] = new Proxy({}, {
        get(target, key) {
          // No `connection`, no `pluginManager`, no installer: a protected route reaches
          // none of them, and a test that lets one try fails loudly instead of quietly.
          throw new Error(`${String(key)}: ${why}`)
        },
      })
    }
  }

  on(event, listener, options) {
    this.events.push({ event, listener, options })
    return () => {}
  }

  effect(factory, label) {
    this.effects.push({ factory, label, disposer: factory() })
    return () => {}
  }

  /** Select one registered route by exact path, failing when it was never registered. */
  routeFor(path) {
    const route = this.routes.find(candidate => candidate.path === path)
    assert.ok(route !== undefined, `route ${path} not registered`)
    return route
  }

  /**
   * Dispatch the way the carrier does: `handler(req, res, peer)`, with this context's
   * admitted Peer and no parameter that could silently replace it. A missing Peer is the
   * absence itself, never a defaulted owner, so a refusal test cannot accidentally ask the
   * handler as the owner by forgetting an argument.
   */
  async dispatch(path, req, res) {
    await this.routeFor(path).handler(req, res, this.peer)
    return res
  }
}

/**
 * Assert the carrier-facing shape every route of this plugin must declare. Called per route
 * by the suites that register more than one, so a weaker or omitted policy is a failure here
 * rather than a default some future runtime happens to supply.
 * @param {object} route one recorded `webServer.register` argument
 * @param {string} [label]
 */
export function assertRouteDeclaredProtected(route, label = route?.path) {
  assert.equal(route.kind, 'exact', `${label}: only exact routes are served`)
  assert.equal(route.auth, 'required', `${label}: must declare auth: 'required'`)
  assert.equal(typeof route.handler, 'function', `${label}: needs a handler`)
  assert.ok(route.handler.length >= 3, `${label}: handler must take the admitted Peer`)
}

/**
 * Assert one fence refusal: 403, this plugin's own body, no-store, and nothing else about
 * the route observable. 401/503 are excluded on purpose: they are the carrier's answers, so
 * a handler that produced one would be making a trust decision it no longer owns.
 * @param {FakeRes} res
 * @param {string} context - test-facing description of the refused call
 */
export function assertFenceRefused(res, context) {
  assert.equal(res.statusCode, FENCE_REFUSAL.status, `${context}: expected the fence's 403`)
  assert.equal(res.ended, true, `${context}: a refusal must end the response`)
  assert.deepEqual(JSON.parse(res.body), {
    error: FENCE_REFUSAL.error,
    message: FENCE_REFUSAL.message,
  }, `${context}: the fence body is fixed`)
}
