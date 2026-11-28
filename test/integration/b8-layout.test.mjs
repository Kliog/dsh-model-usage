/**
 * b8 — 0.2.6 layout integration (maintainer-owned): the 0.2.5 layout contract,
 * retained unchanged.
 *
 * 0.2.5 was a presentation-only release: the statistics page fills the DSH main
 * pane, centres its content column, and scrolls vertically inside the page
 * instead of being clipped by the pane. 0.2.6 adds the local-update/latest
 * refresh and must not disturb any of that, so the same layout contract is
 * re-pinned here — plus the day/week footer navigation, the date field, chart
 * pagination and the Update (local) entry.
 *
 * NOTE: 0.2.5's fifth test here compared `dist/index.js` byte-for-byte with the
 * packed 0.2.4 host file. 0.2.6 changes the host deliberately, so that
 * host-equality test is removed (see b4 for the replacement: the packed host
 * must DIFFER from 0.2.5 and must register the new route).
 *
 * The DOM facts this test pins are the ones the client comment cites, taken
 * from the installed DSH 0.2.2-rc.3 sources:
 *   dsh-client-ui-layout/src/client/AppFrame.module.css
 *     .frame     { display:grid; grid-template-rows:minmax(0,1fr) auto; height:100%; overflow:hidden }   (1–9)
 *     .centerCol { display:flex; flex-direction:column; overflow:hidden; min-width:0 }                   (68–75)
 *     .mainPanel { display:flex; flex-direction:column; flex:1; min-width:0; min-height:0 }               (77–83)
 *   dsh-client-ui-renderer/src/client/scoped-slots.tsx
 *     ANCHOR_STYLE = { display: 'contents' } (1319) + <Anchor data-slot={slotKey} …> (1348):
 *     the `main` slot wrapper creates no box, so the plugin root is the only
 *     flex item of .mainPanel.
 *   dsh-client-ui-schedule/src/client/TaskManagerPage.module.css
 *     .pageScroll { flex:1; min-height:0; overflow:auto; scrollbar-gutter:stable } (26–35)
 *     .pageContent { max-width:960px; margin:0 auto } (38–44) — the same shape DSH uses itself.
 *
 * Scope note: this file asserts the *contract* (which declarations must be
 * present, which 0.2.4 failure modes must be gone); it never compares the
 * client's CSS string for string, so the UI owner keeps freedom over spacing.
 */
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import test from 'node:test'
import {
  DIST_CLIENT, ROOT, evaluateClientBundle, materializeFactory,
} from './helpers.mjs'

const clientReady = existsSync(DIST_CLIENT)
const SRC_CLIENT = join(ROOT, 'src', 'client', 'index.ts')

const ZERO = {
  requests: 0, unknownRequests: 0, uncachedInputTokens: 0, cacheReadTokens: 0,
  cacheWriteTokens: 0, outputTokens: 0, totalTokens: 0,
}

/** Declaration block of one flat rule, or null when the selector is absent. */
function ruleBody(css, selector) {
  const match = new RegExp(`${selector}\\s*\\{([^}]*)\\}`).exec(css)
  return match === null ? null : match[1]
}

function declarations(body) {
  const out = new Map()
  if (body === null) return out
  for (const part of body.split(';')) {
    const index = part.indexOf(':')
    if (index === -1) continue
    const name = part.slice(0, index).trim()
    const value = part.slice(index + 1).trim()
    if (name.length > 0) out.set(name, value)
  }
  return out
}

/** Only the CSS lines of STYLE_TEXT, so prose comments cannot satisfy an assert. */
function clientCssLines(source) {
  return source
    .split('\n')
    .filter(line => /^\s*'.*\{.*\}',?\s*$/.test(line))
    .join('\n')
}

function walk(node, visit) {
  if (node === null || node === undefined) return
  if (Array.isArray(node)) { for (const child of node) walk(child, visit); return }
  if (typeof node === 'object' && 'type' in node && 'props' in node) {
    visit(node)
    walk(node.children, visit)
  }
}

function classNames(node) {
  const found = []
  walk(node, (element) => {
    const value = element.props?.className
    if (typeof value === 'string') for (const name of value.split(/\s+/)) if (name) found.push(name)
  })
  return found
}

function has(node, name) {
  return classNames(node).includes(name)
}

function findAll(node, predicate) {
  const found = []
  walk(node, (element) => { if (predicate(element)) found.push(element) })
  return found
}

/**
 * The react stub never calls a component, so the boundaries the page composes
 * (chart, history row, table, update button) are materialized explicitly — the
 * same technique b5/b7 use. Everything returned here is a descendant of the
 * centred column in the real browser.
 */
function expandPage(T, column, { withUpdate = false } = {}) {
  const parts = [column]
  const chartEl = findAll(column, (element) => element.type === T.UsageChart)[0]
  if (chartEl === undefined) throw new Error('the page must compose UsageChart inside the centred column')
  const chart = T.UsageChart(chartEl.props)
  parts.push(chart)
  const historyEl = findAll(chart, (element) => element.type === T.HistoryNav)[0]
  if (historyEl !== undefined) parts.push(T.HistoryNav(historyEl.props))
  const tableEl = findAll(column, (element) => typeof element.type === 'function' && element.type.name === 'UsageTable')[0]
  if (tableEl === undefined) throw new Error('the page must compose the usage table inside the centred column')
  parts.push(tableEl.type(tableEl.props))
  if (withUpdate) {
    const updateEl = findAll(column, (element) => element.type === T.LocalUpdateButton)[0]
    if (updateEl === undefined) throw new Error('the page header must compose the Update (local) button')
    parts.push(T.LocalUpdateButton(updateEl.props))
  }
  return parts
}

/** The real page tree with a ready week-window snapshot. */
async function renderLayoutPage(T, { withUpdate = false } = {}) {
  const timeline = {
    unit: 'day', page: 1, pageCount: 1, pageSize: 24,
    points: [{
      start: '2026-11-24T00:00:00.000Z',
      values: [{ provider: 'deepseek', model: 'deepseek-chat', totalTokens: 1234, requests: 2, unknownRequests: 0 }],
    }],
  }
  const data = {
    period: 'week', tz: 'UTC', enabledAt: '2026-11-01T00:00:00.000Z',
    generatedAt: '2026-11-25T12:00:00.000Z',
    totals: { ...ZERO, requests: 2, totalTokens: 1234 },
    rows: [{ provider: 'deepseek', model: 'deepseek-chat', ...ZERO, requests: 2, totalTokens: 1234 }],
    timeline, date: null, windowStart: null, windowEnd: null, clipped: true,
  }
  const snapshot = { period: 'week', page: null, date: null, view: { kind: 'ready', data, at: Date.now() } }
  const source = {
    getSnapshot: () => snapshot,
    subscribe: () => () => {},
    getPeriod: () => 'week',
    getPage: () => null,
    getDate: () => null,
    ensureLoaded: () => {},
    setPeriod: () => {},
    setPage: () => {},
    setDate: () => {},
    refresh: () => {},
    dispose: () => {},
  }
  const localUpdate = withUpdate
    ? { getState: () => T.emptyLocalUpdateState(), subscribe: () => () => {}, dispose: () => {} }
    : undefined
  return T.ModelUsagePage({ t: (key) => key, source, localUpdate })
}

async function clientTestExports() {
  const { registrations } = await evaluateClientBundle(DIST_CLIENT)
  const { exports } = materializeFactory(registrations[0])
  if (typeof exports?.__test?.ModelUsagePage !== 'function') {
    throw new Error('client must expose __test.ModelUsagePage for the layout harness')
  }
  return exports.__test
}

test('0.2.6 keeps the 0.2.5 CSS contract: one scrolling shell plus one centred content column', () => {
  const css = clientCssLines(readFileSync(SRC_CLIENT, 'utf8'))

  const shell = declarations(ruleBody(css, '.dshmu-shell'))
  if (shell.size === 0) throw new Error('.dshmu-shell rule missing — the page needs its own scrolling shell')
  for (const [property, expected] of [
    ['flex', '1 1 auto'],
    ['min-height', '0'],
    ['width', '100%'],
    ['overflow-y', 'auto'],
  ]) {
    if (shell.get(property) !== expected) {
      throw new Error(`.dshmu-shell ${property}: ${shell.get(property)} (must be ${expected})`)
    }
  }
  if (shell.get('overflow-x') !== 'hidden') {
    throw new Error(`.dshmu-shell overflow-x: ${shell.get('overflow-x')} (the page must not scroll sideways)`)
  }
  if (shell.get('container-type') !== 'inline-size' || shell.get('container-name') !== 'dshmu') {
    throw new Error(`.dshmu-shell must be the query container (container-type: ${shell.get('container-type')}, container-name: ${shell.get('container-name')})`)
  }

  const page = declarations(ruleBody(css, '.dshmu-page'))
  if (page.size === 0) throw new Error('.dshmu-page rule missing')
  const centred = page.get('margin') === '0 auto' || page.get('margin-inline') === 'auto'
  if (centred === false) {
    throw new Error(`.dshmu-page must centre itself (margin: ${page.get('margin')}, margin-inline: ${page.get('margin-inline')})`)
  }
  if (/^\d+(px|rem|%)$/.test(String(page.get('max-width') ?? '')) === false) {
    throw new Error(`.dshmu-page max-width must be a finite reading measure, got "${page.get('max-width')}"`)
  }
  if (page.get('width') !== '100%') {
    throw new Error(`.dshmu-page width: ${page.get('width')} (must fill the pane up to max-width)`)
  }
  for (const property of ['overflow', 'overflow-y', 'max-height', 'height']) {
    if (page.has(property)) {
      throw new Error(`.dshmu-page must not declare ${property}: ${page.get(property)} — the shell owns vertical scrolling`)
    }
  }

  const scroll = declarations(ruleBody(css, '.dshmu-scroll'))
  if (scroll.get('overflow-x') !== 'auto') {
    throw new Error(`.dshmu-scroll overflow-x: ${scroll.get('overflow-x')} (table horizontal scrolling must stay)`)
  }

  // The layout invariant 0.2.6 proved additively still holds in 0.2.11: exactly one
  // vertical scroller (the shell), even after the latest-check family is removed.
  const verticalScrollers = (css.match(/overflow-y:\s*auto/g) ?? []).length
  if (verticalScrollers !== 1) {
    throw new Error(`exactly one overflow-y:auto is allowed (the shell), found ${verticalScrollers}`)
  }
  // 0.2.11 REMOVES the 0.2.6 latest-check block, so its whole CSS family must be gone
  // with it — and the removal must not disturb the layout rule the page was built on:
  // still exactly ONE vertical scroller (the shell), the centred column intact, and the
  // surviving update hooks (.dshmu-update-footer / .dshmu-update-sources) still declared.
  for (const className of ['.dshmu-update-latest', '.dshmu-update-latest-check', '.dshmu-update-latest-use', '.dshmu-update-latest-block']) {
    if (css.includes(className)) throw new Error(`0.2.11 must not keep the removed latest-check rule family ${className}`)
  }
  for (const className of ['.dshmu-update-footer', '.dshmu-update-sources']) {
    if (!css.includes(className)) throw new Error(`0.2.11 lost the layout hook ${className} that the single-Check dialog still needs`)
  }

  const source = readFileSync(SRC_CLIENT, 'utf8')
  const containerBlock = /@container\s+dshmu\s*\(max-width:\s*640px\)\s*\{([^}]*)\}/.exec(source)
  const mediaBlock = /@media\s*\(max-width:\s*640px\)\s*\{([^}]*)\}/.exec(source)
  if (containerBlock === null) throw new Error('narrow-pane adaptation must use @container dshmu (main pane width, not viewport width)')
  if (mediaBlock === null) throw new Error('the @media (max-width: 640px) fallback must stay for engines without container queries')
  const squash = (text) => text.replace(/\s+/g, '')
  if (squash(containerBlock[1]) !== squash(mediaBlock[1])) {
    throw new Error('@container and @media narrow blocks must declare the same adjustments')
  }
})

test('0.2.6 page tree: shell wraps the centred column and nothing else scrolls', { skip: clientReady ? false : 'dist/client.js not built yet' }, async () => {
  const T = await clientTestExports()
  const tree = await renderLayoutPage(T)

  if (String(tree.props?.className ?? '').split(/\s+/).includes('dshmu-shell') === false) {
    throw new Error(`page root must be the scrolling shell, got "${tree.props?.className}"`)
  }
  const children = (Array.isArray(tree.children) ? tree.children : [tree.children]).filter(Boolean)
  if (children.length !== 1) throw new Error(`shell must hold exactly one content column, got ${children.length}`)
  const column = children[0]
  if (String(column.props?.className ?? '').split(/\s+/).includes('dshmu-page') === false) {
    throw new Error(`content column must keep the .dshmu-page hook, got "${column.props?.className}"`)
  }

  // The centred column carries the whole page, so header, tabs, chart, table
  // and footnote all stay reachable through the one scroll region. The react
  // stub does not invoke components, so the composed children are
  // materialized explicitly (same technique as b5/b7).
  const parts = expandPage(T, column)
  for (const required of ['dshmu-header', 'dshmu-title', 'dshmu-tabs', 'dshmu-chart', 'dshmu-scroll', 'dshmu-footnote']) {
    if (parts.some(part => has(part, required)) === false) throw new Error(`.dshmu-page must still contain .${required}`)
  }

  // Exactly one scroll container: the shell itself, never a nested one.
  const shells = findAll(tree, (element) => (
    typeof element.props?.className === 'string' && element.props.className.split(/\s+/).includes('dshmu-shell')))
  if (shells.length !== 1) throw new Error(`exactly one shell is allowed (one scroll container), got ${shells.length}`)

  const busyNodes = []
  walk(tree, (element) => { if (element.props?.['aria-busy'] !== undefined) busyNodes.push(element) })
  if (busyNodes.length !== 1) throw new Error(`aria-busy must appear exactly once, got ${busyNodes.length}`)
})

test('0.2.6 keeps the preserved controls inside the centred column', { skip: clientReady ? false : 'dist/client.js not built yet' }, async () => {
  const T = await clientTestExports()
  const column = (await renderLayoutPage(T, { withUpdate: true })).children[0]
  const parts = expandPage(T, column, { withUpdate: true })

  // Day/week footer navigation and the date field (0.2.4 surface), still page-owned.
  for (const required of ['dshmu-chart-pager--history', 'dshmu-history-prev', 'dshmu-history-next', 'dshmu-history-date']) {
    if (parts.some(part => has(part, required)) === false) throw new Error(`preserved control lost inside the new layout: .${required}`)
  }
  // Refresh and the retained Update (local) entry in the header.
  for (const required of ['dshmu-refresh', 'dshmu-update']) {
    if (parts.some(part => has(part, required)) === false) throw new Error(`preserved header control lost: .${required}`)
  }
  const dateNodes = []
  for (const part of parts) walk(part, (element) => {
    if (typeof element.props?.className === 'string' && element.props.className.includes('dshmu-history-date')) dateNodes.push(element)
  })
  if (dateNodes.length !== 1) throw new Error(`the date field must stay a single control, got ${dateNodes.length}`)
})
