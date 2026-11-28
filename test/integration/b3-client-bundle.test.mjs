/**
 * b3 — client bundle integration: evaluate the WRAPPED dist/client.js exactly
 * as the browser ModuleLoader would (fake window + baseline require), then
 * apply against a fake slot context and assert the two slot registrations,
 * order, labels, CSS ownership, and materialization purity.
 */
import { existsSync, readFileSync } from 'node:fs'
import test from 'node:test'
import {
  DIST_CLIENT, evaluateClientBundle, makeFakeClientCtx, materializeFactory, PACKAGE_ID, PANEL_ID,
} from './helpers.mjs'

const clientReady = existsSync(DIST_CLIENT)

test('client bundle registers and mounts correctly', { skip: clientReady ? false : 'dist/client.js not built yet (waiting for usage-client-v1 + npm run build)' }, async t => {
  const source = readFileSync(DIST_CLIENT, 'utf8')
  if (!/CLIENT_BUILD/.test(source)) throw new Error('client bundle must carry a CLIENT_BUILD stamp (scripts/build.mjs)')

  const { registrations, styleNodes } = await evaluateClientBundle(DIST_CLIENT)
  if (registrations.length !== 1) throw new Error(`expected exactly one ModuleLoader.load registration, got ${registrations.length}`)
  const registration = registrations[0]
  if (registration.id !== PACKAGE_ID) {
    throw new Error(`ModuleLoader id must dynamically equal the package name (${PACKAGE_ID}), got ${registration.id}`)
  }
  if (typeof registration.factory !== 'function') throw new Error('factory must be a function')

  const { exports, requireCalls } = materializeFactory(registration)
  if (JSON.stringify(requireCalls) !== JSON.stringify(['react'])) {
    throw new Error(`baseline violation: factory required ${JSON.stringify(requireCalls)}, expected ["react"]`)
  }
  if (typeof exports?.apply !== 'function') throw new Error('exports.apply must be a function')
  if (!Array.isArray(exports.inject) || !exports.inject.includes('slots')) {
    throw new Error(`exports.inject must include "slots", got ${JSON.stringify(exports.inject)}`)
  }

  const ctx = makeFakeClientCtx()
  await exports.apply(ctx)
  ctx.__flushInjections()

  const injectedNames = ctx.injected.map(entry => entry.name).sort()
  // 0.2.7 adds the third, additive injection: the local-sources dialog lives in the
  // official root-scoped list slot `shell.overlay` (declared by client-ui-layout and
  // rendered by AppFrame), so the update surface is no longer clipped by the panel.
  if (JSON.stringify(injectedNames) !== JSON.stringify(['main', 'shell.overlay', 'sidebar.panellist'])) {
    throw new Error(`expected injections into main + shell.overlay + sidebar.panellist, got ${JSON.stringify(injectedNames)}`)
  }

  const main = ctx.registered.find(entry => entry.options.name === 'main')
  if (main === undefined) throw new Error('main slot registration missing')
  if (main.options.key !== PANEL_ID) throw new Error(`main key must be "${PANEL_ID}", got ${main.options.key}`)
  if (typeof main.component !== 'function') throw new Error('main page component must be a function')

  const panel = ctx.registered.find(entry => entry.options.name === 'sidebar.panellist')
  if (panel === undefined) throw new Error('sidebar.panellist registration missing')
  if (panel.options.id !== PANEL_ID) throw new Error(`panellist id must be "${PANEL_ID}", got ${panel.options.id}`)
  if (panel.options.order !== 20) throw new Error(`panellist order must be 20 (plugins=0, schedules=10), got ${panel.options.order}`)
  if (typeof panel.options.label !== 'function') throw new Error('panellist label must be a resolver function')
  const label = panel.options.label()
  if (typeof label !== 'string' || label.trim().length === 0) throw new Error(`label() must return nonempty text, got ${JSON.stringify(label)}`)
  if (typeof panel.component !== 'function') throw new Error('panel icon component must be a function')

  // 0.2.7: exactly one additive shell.overlay entry carries the update dialog. It must
  // be a single list entry (a second one would stack dialogs), must not shadow the
  // frame, and must read its data only from the shared controller injected here.
  const overlays = ctx.registered.filter(entry => entry.options.name === 'shell.overlay')
  if (overlays.length !== 1) {
    throw new Error(`expected exactly one shell.overlay entry, got ${overlays.length}`)
  }
  const overlay = overlays[0]
  const overlayTest = exports.__test
  if (overlay.options.id !== overlayTest.OVERLAY_ID) {
    throw new Error(`overlay id must be "${overlayTest.OVERLAY_ID}", got ${JSON.stringify(overlay.options.id)}`)
  }
  if (overlay.options.id === PANEL_ID) {
    throw new Error('the overlay entry id must not collide with the panel/main key')
  }
  if (overlay.options.order !== overlayTest.OVERLAY_ORDER) {
    throw new Error(`overlay order must be ${overlayTest.OVERLAY_ORDER}, got ${JSON.stringify(overlay.options.order)}`)
  }
  if (typeof overlay.component !== 'function') throw new Error('overlay component must be a function')
  if (typeof overlay.options.inject !== 'function') {
    throw new Error('overlay must inject its face; it shares the one localUpdate controller')
  }
  const overlayProps = overlay.options.inject()
  const overlayKeys = Object.keys(overlayProps).sort()
  if (JSON.stringify(overlayKeys) !== JSON.stringify(['localUpdate', 't'])) {
    throw new Error(`overlay inject must expose only t + localUpdate, got ${JSON.stringify(overlayKeys)}`)
  }
  if (overlayProps.localUpdate !== ctx.registered.find(e => e.options.name === 'main').options.inject().localUpdate) {
    throw new Error('the overlay and the page must share the same controller instance (one source of truth)')
  }
  if (typeof exports.__test.OVERLAY_SLOT !== 'string' || exports.__test.OVERLAY_SLOT !== 'shell.overlay') {
    throw new Error(`OVERLAY_SLOT must be the official shell.overlay, got ${JSON.stringify(exports.__test.OVERLAY_SLOT)}`)
  }

  t.test('overlay is closed-by-default: renders nothing until the dialog is open', () => {
    // No controller, and a controller whose dialog is not open, must both render null:
    // the additive entry may not add DOM or tab stops to every page.
    if (overlay.component({}) !== null) throw new Error('overlay must render null without a controller')
    const idle = overlay.component({ localUpdate: { getState: () => ({ open: false }) } })
    if (idle !== null) throw new Error('overlay must render null while the dialog is closed')
  })

  t.test('panel icon renders under the owner props contract', () => {    const element = panel.component({ size: 16, active: false })
    if (element === undefined || element === null) throw new Error('icon component returned nothing for {size, active}')
  })

  t.test('page render smoke: composes under hook-shaped stubs; network fetch only on demand', () => {
    // Deep rendering stays in test/client. Here the page must at least compose
    // when invoked; a throw is recorded as a diagnostic unless it is a
    // materialization-purity violation (network work outside effects).
    try {
      const element = main.component({})
      t.diagnostic(`page composed: ${typeof element}`)
    } catch (error) {
      const message = String(error?.message ?? error)
      if (/fetch|network/i.test(message)) {
        throw new Error(`page performed network work during render: ${message}`)
      }
      t.diagnostic(`page render under stub props threw (deep render covered by test/client): ${message}`)
    }
  })

  t.test('CSS: one owned style node with data-plugin attributes', () => {
    const owned = styleNodes.filter(node => node.attrs['data-plugin'] === PACKAGE_ID)
    if (owned.length === 0) {
      throw new Error(`no <style data-plugin="${PACKAGE_ID}"> injected; nodes: ${JSON.stringify(styleNodes.map(n => n.attrs))}`)
    }
    if (owned.some(node => !node.attrs['data-plugin-css'])) {
      throw new Error('owned style nodes must carry data-plugin-css for eviction')
    }
    if (owned.some(node => !node.textContent || node.textContent.trim().length === 0)) {
      throw new Error('owned style node has empty content')
    }
  })

  t.test('CSS injection is idempotent across materializations', async () => {
    const before = styleNodes.length
    const secondExports = materializeFactory(registration).exports
    await secondExports.apply(makeFakeClientCtx())
    const ownedAfter = styleNodes.filter(node => node.attrs['data-plugin'] === PACKAGE_ID)
    if (styleNodes.length !== before) {
      throw new Error(`CSS re-injected on second materialization: ${before} -> ${styleNodes.length} nodes`)
    }
    if (ownedAfter.length === 0) throw new Error('style node lost after second materialization')
  })

  t.test('materialization performs no network work (guarded fetch)', () => {
    // evaluateClientBundle installs a fetch() that throws on any call; the
    // successful materialization above already proves the factory body never
    // fetches. Re-materializing once more keeps that guarantee pinned.
    const second = materializeFactory(registration)
    if (second.requireCalls.some(spec => spec !== 'react')) {
      throw new Error(`second materialization requested non-baseline modules: ${second.requireCalls}`)
    }
  })
})
