/**
 * b5 — 0.2 trend/pagination integration.
 *
 * Covers the new surface the 0.1 tests cannot:
 *  - chart=1 timeline units per period, fixed pageSize 24, latest-page default;
 *  - the 24 → 25 bucket page boundary (day buckets of a month window);
 *  - multi-model values, unknown-only buckets (totalTokens null, never 0);
 *  - the table always aggregates the whole period, independent of chart page;
 *  - existing 0.1 ledger compatibility through the chart path;
 *  - client factory + real slot registration, chart rendering with compact
 *    K/M/B/T labels and exact-value tooltips.
 */
import { existsSync, readFileSync } from 'node:fs'
import test from 'node:test'
import {
  appendUsageRow, evaluateClientBundle, DIST_CLIENT, DIST_HOST, findSummaryRoute,
  loadHost, makeFakeClientCtx, makeFakeCtx, materializeFactory, mockReq, mockRes,
  parseJson, ROUTE_PATH, seedEnabledAt, tempDshHome,
} from './helpers.mjs'

const hostReady = existsSync(DIST_HOST)
const clientReady = existsSync(DIST_CLIENT)

const AT = '2026-11-25T12:00:00.000Z'
const ENABLED_NOV_1 = Date.UTC(2026, 10, 1, 0, 0, 0)
const ENABLED_NOV_2 = Date.UTC(2026, 10, 2, 0, 0, 0)

function usageRow(at, model, tokens, provider = 'deepseek') {
  return {
    v: 1,
    at,
    provider,
    model,
    status: 'usage',
    usage: { inputTokens: tokens, outputTokens: 0, cacheReadTokens: 0, cacheWriteTokens: 0 },
  }
}

function unknownRow(at, model, provider = 'deepseek') {
  return { v: 1, at, provider, model, status: 'unknown', reason: 'missing-usage' }
}

async function query(handler, queryString) {
  const res = mockRes()
  await handler(mockReq('GET', `${ROUTE_PATH}?${queryString}`), res)
  if (res.statusCode !== 200) throw new Error(`${queryString}: ${res.statusCode} ${String(res.body)}`)
  return parseJson(res)
}

function isoDay(day) {
  return new Date(Date.UTC(2026, 10, day, 8, 0, 0)).toISOString()
}

/** Depth-first walk over the react-stub element tree. */
function walk(node, visit) {
  if (node === null || node === undefined) return
  if (Array.isArray(node)) {
    for (const child of node) walk(child, visit)
    return
  }
  if (typeof node === 'object' && 'type' in node && 'props' in node) {
    visit(node)
    if (Array.isArray(node.children)) walk(node.children, visit)
    else walk(node.children, visit)
  }
}

function textContent(node) {
  const parts = []
  walk(node, (element) => {
    if (Array.isArray(element.children)) {
      for (const child of element.children) if (typeof child === 'string') parts.push(child)
    }
  })
  return parts.join(' ')
}

test('24 → 25 buckets flips pageCount and defaults to the latest page', { skip: hostReady ? false : 'dist/index.js not built yet' }, async t => {
  const cases = [
    { name: '24', enabledAt: ENABLED_NOV_2, expectedPoints: 24, expectedPages: 1, defaultPage: 1 },
    { name: '25', enabledAt: ENABLED_NOV_1, expectedPoints: 25, expectedPages: 2, defaultPage: 2 },
  ]
  for (const item of cases) {
    const [home, dispose] = tempDshHome(`b5-${item.name}`)
    t.after(dispose)
    seedEnabledAt(home, item.enabledAt)
    appendUsageRow(home, usageRow(isoDay(1), 'deepseek-chat', 10))
    appendUsageRow(home, usageRow(isoDay(25), 'deepseek-chat', 20))
    const mod = await loadHost(home)
    const ctx = makeFakeCtx()
    await mod.apply(ctx, {})
    const handler = findSummaryRoute(ctx).handler

    // 0.2.8: the month window charts four segments (<= 4 buckets, always one page),
    // so the 24 -> 25 bucket paging rule is proven on a day-bucketed window that
    // can still overflow one page: the total window at granularity=day, where the
    // enabledAt clamp gives exactly the same 24 / 25 civil-day buckets.
    const latest = await query(handler, `period=total&granularity=day&tz=UTC&chart=1&at=${AT}`)
    const timeline = latest.timeline
    if (timeline.pageCount !== item.expectedPages) {
      throw new Error(`${item.name}: pageCount ${timeline.pageCount} != ${item.expectedPages}`)
    }
    if (timeline.page !== item.defaultPage) {
      throw new Error(`${item.name}: default page ${timeline.page} != ${item.defaultPage}`)
    }
    if (timeline.pageSize !== 24) throw new Error(`${item.name}: pageSize ${timeline.pageSize}`)
    if (timeline.points.length > 24) throw new Error(`${item.name}: page overflow ${timeline.points.length}`)

    // Walk every page and count distinct buckets: exactly 24 or 25 exist.
    const seen = new Set()
    for (let page = 1; page <= timeline.pageCount; page++) {
      const body = await query(handler, `period=total&granularity=day&tz=UTC&chart=1&page=${page}&at=${AT}`)
      if (body.timeline.page !== page) throw new Error(`${item.name}: page echo ${body.timeline.page} != ${page}`)
      for (const point of body.timeline.points) seen.add(point.start)
      if (page === timeline.pageCount && body.timeline.points.length > 24) {
        throw new Error(`${item.name}: latest page holds too many points`)
      }
    }
    if (seen.size !== item.expectedPoints) {
      throw new Error(`${item.name}: distinct buckets ${seen.size} != ${item.expectedPoints}`)
    }
    if (timeline.points.length !== (item.expectedPages === 1 ? item.expectedPoints : 1)) {
      throw new Error(`${item.name}: latest page length ${timeline.points.length}`)
    }
    if (item.expectedPages === 2) {
      const page1 = await query(handler, `period=total&granularity=day&tz=UTC&chart=1&page=1&at=${AT}`)
      if (page1.timeline.points.length !== 24) throw new Error('page 1 must be full at 25 buckets')
      if (page1.timeline.points[0].start !== new Date(Date.UTC(2026, 10, 1)).toISOString()) {
        throw new Error(`page 1 first bucket: ${page1.timeline.points[0].start}`)
      }
    }
  }
})

test('multi-model timeline values, unknown buckets, and full-period table', { skip: hostReady ? false : 'dist/index.js not built yet' }, async t => {
  const [home, dispose] = tempDshHome('b5-models')
  t.after(dispose)
  seedEnabledAt(home, ENABLED_NOV_1)
  for (let day = 1; day <= 25; day++) {
    appendUsageRow(home, usageRow(isoDay(day), 'deepseek-chat', 1000))
    appendUsageRow(home, usageRow(isoDay(day), 'deepseek-reasoner', 500))
  }
  appendUsageRow(home, unknownRow(isoDay(10), 'deepseek-chat'))
  appendUsageRow(home, unknownRow(isoDay(12), 'deepseek-audit'))

  const mod = await loadHost(home)
  const ctx = makeFakeCtx()
  await mod.apply(ctx, {})
  const handler = findSummaryRoute(ctx).handler

  // Day-grain buckets with a multi-model per-bucket breakdown: proven on the total
  // window at granularity=day (0.2.8), which yields the same 25 civil-day buckets
  // here; the month window now charts four segments instead.
  const latest = await query(handler, `period=total&granularity=day&tz=UTC&chart=1&at=${AT}`)
  if (latest.totals.requests !== 52) throw new Error(`totals.requests ${latest.totals.requests} != 52`)
  if (latest.totals.unknownRequests !== 2) throw new Error(`totals.unknownRequests ${latest.totals.unknownRequests} != 2`)
  if (latest.totals.totalTokens !== 37_500) throw new Error(`totals.totalTokens ${latest.totals.totalTokens} != 37500`)
  if (latest.rows.length !== 3) throw new Error(`table rows ${latest.rows.length} != 3`)
  if (latest.timeline.unit !== 'day') throw new Error(`unit ${latest.timeline.unit} != day`)

  const page1 = await query(handler, `period=total&granularity=day&tz=UTC&chart=1&page=1&at=${AT}`)
  if (JSON.stringify(page1.totals) !== JSON.stringify(latest.totals)) {
    throw new Error('table totals changed with chart page (must always cover the whole period)')
  }
  if (JSON.stringify(page1.rows) !== JSON.stringify(latest.rows)) {
    throw new Error('table rows changed with chart page')
  }
  if (page1.timeline.points.length !== 24) throw new Error(`page 1 points ${page1.timeline.points.length} != 24`)

  const day10 = page1.timeline.points.find(point => point.start === new Date(Date.UTC(2026, 10, 10)).toISOString())
  if (day10 === undefined) throw new Error('day 10 bucket missing')
  if (day10.values.length !== 2) throw new Error(`day 10 values ${day10.values.length} != 2 (multi-model)`)
  const chat = day10.values.find(value => value.model === 'deepseek-chat')
  if (chat === undefined) throw new Error('chat series missing from day 10')
  if (chat.requests !== 2 || chat.unknownRequests !== 1 || chat.totalTokens !== 1000) {
    throw new Error(`day 10 chat value: ${JSON.stringify(chat)}`)
  }
  if (JSON.stringify(day10.values.map(value => value.model)) !== JSON.stringify(['deepseek-chat', 'deepseek-reasoner'])) {
    throw new Error(`values sort order: ${JSON.stringify(day10.values.map(value => value.model))}`)
  }

  // Sum all buckets across both pages: known tokens/requests/unknown must equal
  // the full-period table, and no unknown bucket may be zero-filled.
  let tokens = 0
  let requests = 0
  let unknown = 0
  for (let page = 1; page <= latest.timeline.pageCount; page++) {
    const body = await query(handler, `period=total&granularity=day&tz=UTC&chart=1&page=${page}&at=${AT}`)
    for (const point of body.timeline.points) {
      for (const value of point.values) {
        if (value.totalTokens === null) {
          if (value.unknownRequests === 0) throw new Error('null totalTokens without an unknown request')
        } else {
          tokens += value.totalTokens
        }
        requests += value.requests
        unknown += value.unknownRequests
      }
    }
  }
  if (requests !== latest.totals.requests) throw new Error(`bucket requests ${requests} != totals ${latest.totals.requests}`)
  if (unknown !== latest.totals.unknownRequests) throw new Error(`bucket unknown ${unknown} != totals ${latest.totals.unknownRequests}`)
  if (tokens !== latest.totals.totalTokens) throw new Error(`bucket tokens ${tokens} != totals ${latest.totals.totalTokens}`)

  const unknownOnly = page1.timeline.points
    .flatMap(point => point.values)
    .find(value => value.unknownRequests > 0 && value.totalTokens === null)
  if (unknownOnly === undefined) throw new Error('unknown-only bucket must keep totalTokens null')
})

test('client factory: compact K/M/B/T + exact tooltip + real slots + chart render', { skip: clientReady ? false : 'dist/client.js not built yet' }, async t => {
  const { registrations } = await evaluateClientBundle(DIST_CLIENT)
  if (registrations.length !== 1) throw new Error(`registrations ${registrations.length} != 1`)
  const { exports } = materializeFactory(registrations[0])
  const helpers = exports.__test
  if (helpers === undefined) throw new Error('client must expose __test helpers for the integration tests')

  const compact = [
    [0, '0'], [999, '999'], [1000, '1K'], [1234, '1.23K'], [999_999, '1M'],
    [1_234_567, '1.23M'], [1_500_000_000, '1.5B'], [2_500_000_000_000, '2.5T'],
    [999_999_999_999, '1T'],
  ]
  for (const [value, expected] of compact) {
    const actual = helpers.formatTokenCompact(value)
    if (actual !== expected) throw new Error(`formatTokenCompact(${value}) = ${JSON.stringify(actual)}, expected ${expected}`)
    if (!/^(\d+|\d+(\.\d{1,2})?[KMBT])$/.test(actual)) throw new Error(`compact form has too many decimals: ${actual}`)
  }
  if (helpers.formatExact(1_234_567) !== '1234567') throw new Error('formatExact must keep the exact integer')
  // 0.2.2 exact display helper: grouped thousands for tooltips/aria/title only.
  if (typeof helpers.formatExactGrouped !== 'function') throw new Error('client must expose formatExactGrouped for grouped exact values')
  const groupedCases = [
    [0, '0'], [999, '999'], [1_000, '1,000'], [1_234_567, '1,234,567'],
    [333_333_333, '333,333,333'], [-1_234_567, '-1,234,567'],
  ]
  for (const [value, expected] of groupedCases) {
    const actual = helpers.formatExactGrouped(value)
    if (actual !== expected) throw new Error(`formatExactGrouped(${value}) = ${JSON.stringify(actual)}, expected ${expected}`)
  }
  for (const [name, expected] of [['POINT_RADIUS', 3], ['POINT_HALO_RADIUS', 7], ['POINT_HIT_RADIUS', 11]]) {
    if (helpers[name] !== expected) throw new Error(`${name} = ${helpers[name]}, expected ${expected}`)
  }
  for (const name of ['collectPointHitTargets', 'nearestPointAt', 'pointRefKey', 'buildChartModel', 'buildTotalSeries']) {
    if (typeof helpers[name] !== 'function') throw new Error(`client __test.${name} must be a function`)
  }
  if (helpers.UI_CONTRACT === null || typeof helpers.UI_CONTRACT !== 'object') throw new Error('client must expose __test.UI_CONTRACT')

  const timeline = {
    unit: 'day',
    page: 1,
    pageCount: 1,
    pageSize: 24,
    points: [
      {
        start: '2026-11-10T00:00:00.000Z',
        values: [{ provider: 'deepseek', model: 'deepseek-chat', totalTokens: 1_234_567, requests: 2, unknownRequests: 0 }],
      },
      {
        start: '2026-11-11T00:00:00.000Z',
        values: [{ provider: 'deepseek', model: 'deepseek-chat', totalTokens: 2_000, requests: 1, unknownRequests: 0 }],
      },
    ],
  }
  const chart = helpers.UsageChart({ timeline, tz: 'UTC', t: key => key })
  const tooltips = []
  const compactLabels = []
  walk(chart, (element) => {
    if (Array.isArray(element.children)) {
      for (const child of element.children) {
        if (typeof child === 'string' && / tokens$/.test(child)) tooltips.push(child)
        if (typeof child === 'string' && /^\d+(\.\d{1,2})?[KMBT]$/.test(child)) compactLabels.push(child)
      }
    }
    if (typeof element.props?.title === 'string') {
      tooltips.push(element.props.title)
      if (/ tokens$/.test(element.props.title)) tooltips.push(element.props.title)
    }
  })
  if (!tooltips.some(text => text.includes('1,234,567 tokens'))) {
    throw new Error(`grouped exact-token tooltip missing; saw: ${JSON.stringify(tooltips.slice(0, 8))}`)
  }
  if (tooltips.some(text => /(^|[^,\d])1234567 tokens/.test(text))) {
    throw new Error('tooltip must not expose a raw ungrouped 1234567 tokens value')
  }
  if (compactLabels.length === 0) throw new Error('chart axis lost compact K/M/B/T labels')

  // 0.2.2 point DOM: visible marker + halo + oversized transparent hit target.
  const pointNodes = []
  const hitTargets = []
  const halos = []
  const visiblePoints = []
  const idleTooltips = []
  walk(chart, (element) => {
    // 0.2.15: the TOTAL line reuses the very same point node, so it also carries
    // `data-dshmu-point="true"` plus `data-dshmu-total="true"`. This count is the MODEL-line contract,
    // so the total series is excluded here and asserted on its own below (the shared-construction
    // proofs also live in test/client/chart213.mjs, K section). Excluding it must never mean
    // ignoring it: the total nodes are counted, inspected and asserted further down.
    if (element.type === 'g' && element.props?.['data-dshmu-point'] === 'true'
      && element.props?.['data-dshmu-total'] !== 'true') pointNodes.push(element)
    if (element.type === 'circle') {
      if (element.props?.className === 'dshmu-hit') hitTargets.push(element)
      if (element.props?.className === 'dshmu-point-halo') halos.push(element)
      if (element.props?.className === 'dshmu-point') visiblePoints.push(element)
    }
    if (element.type === 'div' && typeof element.props?.className === 'string' && element.props.className.includes('dshmu-chart-tooltip')) {
      idleTooltips.push(element)
    }
  })
  if (pointNodes.length !== 2) throw new Error(`chart must render one point node per known value, got ${pointNodes.length}`)
  if (visiblePoints.length !== 2 || halos.length !== 2 || hitTargets.length !== 2) {
    throw new Error(`each point needs point/halo/hit circles, got ${visiblePoints.length}/${halos.length}/${hitTargets.length}`)
  }
  for (const [index, node] of pointNodes.entries()) {
    const props = node.props
    if (props['data-dshmu-point-index'] !== index) throw new Error(`point ${index}: data-dshmu-point-index ${props['data-dshmu-point-index']}`)
    if (props.tabIndex !== 0 || props.role !== 'button') throw new Error(`point ${index}: not a keyboard-focusable button (tabindex=${props.tabIndex}, role=${props.role})`)
    if (props['data-state'] !== 'idle' || props['aria-pressed'] !== false) throw new Error(`point ${index}: initial state must be idle/unpressed`)
    const exact = index === 0 ? '1,234,567' : '2,000'
    if (String(props['aria-label'] ?? '').includes(exact) === false) throw new Error(`point ${index}: aria-label lacks grouped value ${exact}`)
    if (props['data-dshmu-value-exact'] !== exact) throw new Error(`point ${index}: data-dshmu-value-exact ${props['data-dshmu-value-exact']}`)
    if (props['data-dshmu-value'] !== String(index === 0 ? 1_234_567 : 2000)) throw new Error(`point ${index}: raw data-dshmu-value changed`)
  }
  for (const circle of visiblePoints) if (circle.props?.r !== 3) throw new Error(`visible point radius ${circle.props?.r} != 3`)
  for (const circle of halos) {
    if (circle.props?.r !== 7) throw new Error(`halo radius ${circle.props?.r} != 7`)
    if (circle.props?.opacity !== 0 || circle.props?.fillOpacity !== 0) throw new Error('idle halo must stay invisible')
  }
  for (const circle of hitTargets) {
    if (circle.props?.r !== 11) throw new Error(`hit radius ${circle.props?.r} != 11 (must exceed the visible radius)`)
    if (circle.props?.fill !== 'transparent') throw new Error('hit target must be transparent')
    if (circle.props?.pointerEvents !== 'all') throw new Error('hit target must accept pointer events')
    if (circle.props?.['data-dshmu-hit'] !== 'true') throw new Error('hit target must carry data-dshmu-hit=true')
    if (circle.props?.['data-dshmu-point-index'] === undefined) throw new Error('hit target must identify its point')
  }
  if (idleTooltips.length !== 0) throw new Error('tooltip must only render for an active point')

  // 0.2.15: the total line is no longer "a line without points". Every reported, known
  // bucket gets a node built by the very same buildPointNode as a model point — three
  // circles, role=button, tabIndex=0, the shared hit list. 0.2.16 removes the last deliberate
  // difference: the oversized HOLLOW RING (radius 4.5, `fill:none`, a dedicated stroke) is gone,
  // and the total's marker is an ordinary FILLED dot at the SHARED visible radius, painted with
  // its own palette colour and carrying no stroke or width of its own. The only remaining
  // difference is therefore the `data-dshmu-total="true"` identity itself. This
  // fixture renders two buckets, so the total series must render two real nodes here; a
  // missing or non-operable total point fails, exactly like a broken model point would.
  // (Stateful hover/focus/pin arbitration is proven in test/client/chart213.mjs K3–K5.)
  const allPointNodes = []
  walk(chart, (element) => {
    if (element.type === 'g' && element.props?.['data-dshmu-point'] === 'true') allPointNodes.push(element)
  })
  const totalPointNodes = allPointNodes.filter(node => node.props['data-dshmu-total'] === 'true')
  for (const node of pointNodes) {
    if (node.props['data-dshmu-total'] !== undefined) throw new Error('a model point must not carry the total marker')
  }
  if (allPointNodes.length !== pointNodes.length + totalPointNodes.length) {
    throw new Error('the point-node split must be exhaustive: every point node is a model point or a total point')
  }
  // 单点: exactly one total node per bucket, and it is the last series in Tab order.
  if (totalPointNodes.length !== timeline.points.length) {
    throw new Error(`total line must render one node per bucket, got ${totalPointNodes.length} for ${timeline.points.length} buckets`)
  }
  if (JSON.stringify(totalPointNodes.map(node => node.props['data-dshmu-point-index'])) !== JSON.stringify([0, 1])) {
    throw new Error(`total point indices: ${JSON.stringify(totalPointNodes.map(node => node.props['data-dshmu-point-index']))}`)
  }
  if (allPointNodes.slice(pointNodes.length).some(node => node.props['data-dshmu-total'] !== 'true')) {
    throw new Error('Tab order must be model points first, total points appended last')
  }
  if (helpers.UI_CONTRACT.totalPoint !== '.dshmu-total-point') {
    throw new Error('UI_CONTRACT must publish the total-point selector for the shared point contract')
  }
  if (typeof helpers.TOTAL_SERIES_KEY !== 'string' || typeof helpers.TOTAL_POINT_RADIUS !== 'number') {
    throw new Error('client must expose __test.TOTAL_SERIES_KEY / TOTAL_POINT_RADIUS for the total-point contract')
  }
  // 0.2.16: TOTAL_POINT_RADIUS survives only as an ALIAS of the shared visible radius. A second,
  // larger size for the total marker is exactly what this release removes, so the alias and the
  // contract key must both read the model value — never 4.5 again.
  if (helpers.TOTAL_POINT_RADIUS !== helpers.POINT_RADIUS
    || helpers.UI_CONTRACT.radius.total !== helpers.UI_CONTRACT.radius.visible) {
    throw new Error(`0.2.16: the total marker must share the visible radius (TOTAL_POINT_RADIUS ${helpers.TOTAL_POINT_RADIUS} vs POINT_RADIUS ${helpers.POINT_RADIUS}; UI_CONTRACT.radius.total ${helpers.UI_CONTRACT.radius.total} vs .visible ${helpers.UI_CONTRACT.radius.visible})`)
  }
  // 0.2.16: the total draws its colour from the ordinary series palette, so the dedicated
  // theme-neutral TOTAL_COLOR is gone from the source and from the test surface entirely.
  if (!Array.isArray(helpers.SERIES_COLORS) || helpers.SERIES_COLORS.length !== 12
    || typeof helpers.totalSeriesColor !== 'function' || helpers.TOTAL_COLOR !== undefined) {
    throw new Error(`0.2.16: client must expose SERIES_COLORS (12 entries) and totalSeriesColor, and must NOT expose a dedicated TOTAL_COLOR (got ${Array.isArray(helpers.SERIES_COLORS) ? helpers.SERIES_COLORS.length : typeof helpers.SERIES_COLORS} / ${typeof helpers.totalSeriesColor} / ${JSON.stringify(helpers.TOTAL_COLOR)})`)
  }
  const totalSeries = helpers.buildTotalSeries(timeline)
  const chartModel = helpers.buildChartModel(timeline)
  for (const [bucket, node] of totalPointNodes.entries()) {
    const props = node.props
    const value = totalSeries.values[bucket]
    if (typeof value !== 'number') throw new Error(`fixture bucket ${bucket} must have a known total`)
    const exact = helpers.formatExactGrouped(value)
    // grouped exact value: display attribute grouped, raw attribute untouched.
    if (props['data-dshmu-value'] !== String(value)) {
      throw new Error(`total ${bucket}: raw data-dshmu-value ${props['data-dshmu-value']} must stay ungrouped ${value}`)
    }
    if (props['data-dshmu-value-exact'] !== exact) {
      throw new Error(`total ${bucket}: data-dshmu-value-exact ${JSON.stringify(props['data-dshmu-value-exact'])} != grouped ${exact}`)
    }
    // identity: same node attributes as a model point, plus the one total marker.
    if (props['data-dshmu-series'] !== helpers.TOTAL_SERIES_KEY || props['data-dshmu-key'] !== helpers.TOTAL_SERIES_KEY) {
      throw new Error(`total ${bucket}: series identity ${JSON.stringify(props['data-dshmu-series'])}`)
    }
    if (String(props.className).split(/\s+/)[0] !== 'dshmu-point-node' || String(props.className).includes('dshmu-total-node') === false) {
      throw new Error(`total ${bucket}: class chain must keep the shared point class first, got ${JSON.stringify(props.className)}`)
    }
    // tab: the total point is a keyboard-focusable button like any model point.
    if (props.tabIndex !== 0 || props.role !== 'button') {
      throw new Error(`total ${bucket}: must be a keyboard-focusable button (tabindex=${props.tabIndex}, role=${props.role})`)
    }
    if (props['data-state'] !== 'idle' || props['aria-pressed'] !== false || props['aria-describedby'] !== undefined) {
      throw new Error(`total ${bucket}: initial state must be idle/unpressed/undescribed`)
    }
    if (String(props['aria-label'] ?? '').includes(`${exact} tokens`) === false) {
      throw new Error(`total ${bucket}: aria-label lacks the grouped value ${exact}, got ${JSON.stringify(props['aria-label'])}`)
    }
    for (const name of ['onClick', 'onPointerEnter', 'onFocus', 'onBlur', 'onKeyDown']) {
      if (typeof props[name] !== 'function') throw new Error(`total ${bucket}: ${name} missing — the total point must be operable like a model point`)
    }
    // same coordinate mapping as the model series and the total line itself.
    if (Number(props['data-dshmu-x']) !== chartModel.x[bucket]) {
      throw new Error(`total ${bucket}: x ${props['data-dshmu-x']} != model.x ${chartModel.x[bucket]}`)
    }
    // visible/hit DOM: three circles in the model order, shared class first, total identity appended.
    const circles = (Array.isArray(node.children) ? node.children : []).filter(child => child && child.type === 'circle')
    if (JSON.stringify(circles.map(circle => String(circle.props.className))) !== JSON.stringify([
      'dshmu-point-halo dshmu-total-halo', 'dshmu-point dshmu-total-point', 'dshmu-hit dshmu-total-hit',
    ])) {
      throw new Error(`total ${bucket}: circle chain ${JSON.stringify(circles.map(circle => circle.props.className))}`)
    }
    const [halo, visible, hit] = circles
    if (halo.props.r !== helpers.POINT_HALO_RADIUS || halo.props.opacity !== 0 || halo.props.fillOpacity !== 0) {
      throw new Error(`total ${bucket}: idle halo must stay invisible at the model halo radius`)
    }
    if (visible.props.r !== helpers.TOTAL_POINT_RADIUS) {
      throw new Error(`total ${bucket}: visible point r ${visible.props.r} != TOTAL_POINT_RADIUS ${helpers.TOTAL_POINT_RADIUS}`)
    }
    // 0.2.16: ordinary size — the marker sits ON the shared visible radius, not between the
    // model dot and the halo. Covering a coincident model dot is the accepted geometric
    // consequence of dropping the hollow ring; hit targets, Tab order and tooltips stay
    // separate per series, which is what the arbitration below proves.
    if (visible.props.r !== helpers.UI_CONTRACT.radius.visible) {
      throw new Error(`total ${bucket}: 0.2.16 marker must use the shared visible radius ${helpers.UI_CONTRACT.radius.visible}, got ${visible.props.r}`)
    }
    // 0.2.16: ordinary paint — filled with the series' own palette colour, like a model dot.
    if (visible.props.fill !== chartModel.total.color
      || helpers.SERIES_COLORS.includes(chartModel.total.color) !== true) {
      throw new Error(`total ${bucket}: the marker must be filled with an ordinary palette colour, got fill=${JSON.stringify(visible.props.fill)} / total colour ${JSON.stringify(chartModel.total.color)}`)
    }
    if (visible.props.stroke !== undefined || visible.props.strokeWidth !== undefined) {
      throw new Error(`total ${bucket}: 0.2.16 leaves the outline to the shared .dshmu-point rule, so stroke/strokeWidth must stay unset (got ${JSON.stringify(visible.props.stroke)}/${JSON.stringify(visible.props.strokeWidth)})`)
    }
    if (visible.props['data-dshmu-visible'] !== 'true' || visible.props['data-dshmu-total'] !== 'true') {
      throw new Error(`total ${bucket}: the visible circle must carry data-dshmu-visible + data-dshmu-total`)
    }
    if (textContent(visible).includes(`${exact} tokens`) === false) {
      throw new Error(`total ${bucket}: svg <title> must carry the grouped value, got ${JSON.stringify(textContent(visible))}`)
    }
    if (hit.props.r !== helpers.POINT_HIT_RADIUS || hit.props.fill !== 'transparent' || hit.props.pointerEvents !== 'all') {
      throw new Error(`total ${bucket}: hit circle ${hit.props.r}/${hit.props.fill}/${hit.props.pointerEvents} must match the model oversized transparent target`)
    }
    if (hit.props['data-dshmu-hit'] !== 'true' || hit.props['data-dshmu-total'] !== 'true') {
      throw new Error(`total ${bucket}: the hit circle must carry data-dshmu-hit + data-dshmu-total`)
    }
    if (hit.props['data-dshmu-point-index'] !== bucket || hit.props['data-dshmu-series'] !== helpers.TOTAL_SERIES_KEY) {
      throw new Error(`total ${bucket}: the hit circle must identify its own bucket and series`)
    }
    if (hit.props['data-dshmu-value'] !== String(value)) {
      throw new Error(`total ${bucket}: hit raw value ${JSON.stringify(hit.props['data-dshmu-value'])} != ${value}`)
    }
  }
  // 0.2.16: the total LINE is painted like any other series line. The colour travels in the
  // `stroke` ATTRIBUTE (0.2.15 set it through an inline `style.stroke`), no own `strokeWidth`
  // is set, and the width comes from the shared `.dshmu-series-line` rule — whose class the
  // path must therefore still carry first. `dshmu-total-line` survives as identity only.
  const totalLinePaths = []
  const ordinaryLinePaths = []
  walk(chart, (element) => {
    if (element.type !== 'path') return
    const first = String(element.props?.className ?? '').trim().split(/\s+/)[0]
    if (first !== 'dshmu-series-line') return
    if (element.props?.['data-dshmu-total'] === 'true') totalLinePaths.push(element)
    else ordinaryLinePaths.push(element)
  })
  if (totalLinePaths.length === 0) throw new Error('the total line rendered no path of its own')
  if (ordinaryLinePaths.length === 0) throw new Error('fixture guard: no model series line to compare the total line against')
  if (JSON.stringify(chartModel.total.color) !== JSON.stringify(helpers.totalSeriesColor(chartModel.series.map(series => series.color)))) {
    throw new Error(`the total colour must come from the ordinary palette rule over this page's model colours, got ${JSON.stringify(chartModel.total.color)} vs ${JSON.stringify(helpers.totalSeriesColor(chartModel.series.map(series => series.color)))}`)
  }
  for (const path of totalLinePaths) {
    if (String(path.props.className) !== 'dshmu-series-line dshmu-total-line') {
      throw new Error(`total line class chain ${JSON.stringify(path.props.className)} must be the shared series class first, then the total identity`)
    }
    if (path.props.stroke !== chartModel.total.color) {
      throw new Error(`total line stroke ${JSON.stringify(path.props.stroke)} != its palette colour ${JSON.stringify(chartModel.total.color)}`)
    }
    if (path.props.style !== undefined) {
      throw new Error(`0.2.16: the total line must not carry an inline style, got ${JSON.stringify(path.props.style)}`)
    }
    if (path.props.strokeWidth !== undefined) {
      throw new Error(`0.2.16: the total line must not set its own width, got strokeWidth=${JSON.stringify(path.props.strokeWidth)}`)
    }
  }
  for (const path of ordinaryLinePaths) {
    if (path.props.style !== undefined || path.props.strokeWidth !== undefined) {
      throw new Error('fixture guard: a model line must be painted the same way the total line now is (attribute colour, no inline style, no own width)')
    }
  }
  // One shared interaction path, not a second one: the total nodes are appended to the
  // same hit list a model point resolves through. Here the single series means the total
  // vertex coincides with its model vertex exactly, and nearestPointAt breaks that tie
  // TOWARD THE MODEL POINT on purpose — a normal point can never be swallowed by the total
  // line. The total point is still selected on its own (Tab/Enter, and the strict-nearest
  // case proven on the summed timeline below).
  const pointTargets = helpers.collectPointHitTargets(chartModel, chartModel.series, totalSeries)
  const modelTargets = pointTargets.filter(target => target.seriesKey !== helpers.TOTAL_SERIES_KEY)
  const totalTargets = pointTargets.filter(target => target.seriesKey === helpers.TOTAL_SERIES_KEY)
  if (pointTargets.length !== pointNodes.length + totalPointNodes.length) {
    throw new Error(`hit targets ${pointTargets.length} != model ${pointNodes.length} + total ${totalPointNodes.length}`)
  }
  if (modelTargets.length !== pointNodes.length || totalTargets.length !== totalPointNodes.length) {
    throw new Error('the shared hit list must hold every model point and every total point')
  }
  if (pointTargets.slice(modelTargets.length).some(target => target.seriesKey !== helpers.TOTAL_SERIES_KEY)) {
    throw new Error('total targets must be appended after the model targets (model-first tie preference)')
  }
  const firstTotalTarget = totalTargets[0]
  const firstModelTarget = modelTargets[0]
  if (firstTotalTarget.x !== firstModelTarget.x || firstTotalTarget.y !== firstModelTarget.y) {
    throw new Error('fixture guard: this bucket must be the exact-overlap case (single series)')
  }
  const landedOverlap = helpers.nearestPointAt(pointTargets, firstTotalTarget.x, firstTotalTarget.y)
  if (landedOverlap?.seriesKey !== firstModelTarget.seriesKey || landedOverlap?.index !== firstModelTarget.index) {
    throw new Error(`an equal-distance vertex must resolve to the model point, got ${JSON.stringify(landedOverlap)}`)
  }
  for (const target of modelTargets) {
    const landed = helpers.nearestPointAt(pointTargets, target.x, target.y)
    if (landed?.seriesKey === helpers.TOTAL_SERIES_KEY) {
      throw new Error(`the total point swallowed model vertex ${target.index}: ${JSON.stringify(landed)}`)
    }
  }
  // Every pointer position in this overlap case is equidistant from the model point and its
  // total, so the resolver can never hand the pointer to the total here — the total point is
  // reached by keyboard instead (tabIndex/role/handlers asserted above, pinning in
  // test/client/chart213.mjs K3), and its pointer path is proven on the summed timeline below.

  // A one-series bucket cannot tell "the total" from "that model's own value", so the
  // summed value is proven on a second timeline: 1,000,000 + 234,567 lands on the total
  // node as the grouped 1,234,567, matches no model node, and the all-unknown bucket
  // gets a total LINE break instead of a fake 0-valued node.
  const sumTimeline = {
    unit: 'day',
    page: 1,
    pageCount: 1,
    pageSize: 24,
    points: [
      {
        start: '2026-11-10T00:00:00.000Z',
        values: [
          { provider: 'deepseek', model: 'deepseek-chat', totalTokens: 1_000_000, requests: 1, unknownRequests: 0 },
          { provider: 'deepseek', model: 'deepseek-reasoner', totalTokens: 234_567, requests: 1, unknownRequests: 0 },
        ],
      },
      {
        start: '2026-11-11T00:00:00.000Z',
        values: [{ provider: 'deepseek', model: 'deepseek-chat', totalTokens: 2_000, requests: 1, unknownRequests: 0 }],
      },
      {
        start: '2026-11-12T00:00:00.000Z',
        values: [{ provider: 'deepseek', model: 'deepseek-audit', totalTokens: null, requests: 1, unknownRequests: 1 }],
      },
    ],
  }
  const sumChart = helpers.UsageChart({ timeline: sumTimeline, tz: 'UTC', t: key => key })
  const sumModelNodes = []
  const sumTotalNodes = []
  walk(sumChart, (element) => {
    if (element.type === 'g' && element.props?.['data-dshmu-point'] === 'true') {
      if (element.props['data-dshmu-total'] === 'true') sumTotalNodes.push(element)
      else sumModelNodes.push(element)
    }
  })
  if (sumModelNodes.length !== 3) throw new Error(`sum fixture must render 3 model points, got ${sumModelNodes.length}`)
  if (sumTotalNodes.length !== 2) {
    throw new Error(`an all-unknown bucket must not get a total node, got ${sumTotalNodes.length} total nodes for 3 buckets`)
  }
  if (JSON.stringify(sumTotalNodes.map(node => node.props['data-dshmu-point-index'])) !== JSON.stringify([0, 1])) {
    throw new Error(`sum fixture total indices: ${JSON.stringify(sumTotalNodes.map(node => node.props['data-dshmu-point-index']))}`)
  }
  const sumExact = String(sumTotalNodes[0].props['data-dshmu-value-exact'] ?? '')
  if (sumExact !== '1,234,567') {
    throw new Error(`the total node must carry the summed grouped value, got ${JSON.stringify(sumTotalNodes[0].props['data-dshmu-value-exact'])}`)
  }
  if (sumTotalNodes[0].props['data-dshmu-value'] !== '1234567') {
    throw new Error(`summed raw value must stay ungrouped, got ${JSON.stringify(sumTotalNodes[0].props['data-dshmu-value'])}`)
  }
  const bucketModelExact = sumModelNodes
    .filter(node => node.props['data-dshmu-point-index'] === 0)
    .map(node => String(node.props['data-dshmu-value-exact']))
  if (JSON.stringify(bucketModelExact) !== JSON.stringify(['1,000,000', '234,567'])) {
    throw new Error(`sum fixture model values changed: ${JSON.stringify(bucketModelExact)}`)
  }
  if (bucketModelExact.includes(sumExact) === true) {
    throw new Error('the total value must be a sum, not a copy of one model value')
  }
  if (sumTotalNodes[0].props['data-dshmu-value'] === sumModelNodes[0].props['data-dshmu-value']) {
    throw new Error('the total node must not echo a single model raw value')
  }
  // With a real sum the total vertex is its own coordinate, so the shared resolver must
  // hand it to the pointer there — the total point is selectable on its own merit.
  const sumModel = helpers.buildChartModel(sumTimeline)
  const sumTargets = helpers.collectPointHitTargets(sumModel, sumModel.series, helpers.buildTotalSeries(sumTimeline))
  if (sumTargets.length !== 5) throw new Error(`sum fixture hit targets ${sumTargets.length} != 3 model + 2 total`)
  const sumTotalTarget = sumTargets.find(target => target.seriesKey === helpers.TOTAL_SERIES_KEY && target.index === 0)
  if (sumTotalTarget === undefined) throw new Error('sum fixture total series produced no hit target')
  if (sumTotalTarget.value !== 1_234_567) {
    throw new Error(`sum fixture total target value ${sumTotalTarget.value} != 1234567`)
  }
  const landedSumTotal = helpers.nearestPointAt(sumTargets, sumTotalTarget.x, sumTotalTarget.y)
  if (landedSumTotal?.seriesKey !== helpers.TOTAL_SERIES_KEY || landedSumTotal?.index !== 0) {
    throw new Error(`a pointer on the summed total vertex must resolve to the total point, got ${JSON.stringify(landedSumTotal)}`)
  }
  for (const target of sumTargets.filter(item => item.seriesKey !== helpers.TOTAL_SERIES_KEY)) {
    const landed = helpers.nearestPointAt(sumTargets, target.x, target.y)
    if (landed?.seriesKey === helpers.TOTAL_SERIES_KEY) {
      throw new Error(`the total point swallowed the model vertex ${target.index}: ${JSON.stringify(landed)}`)
    }
  }
  for (const node of sumTotalNodes) {
    const props = node.props
    if (props.tabIndex !== 0 || props.role !== 'button' || props['data-state'] !== 'idle') {
      throw new Error(`summed total point ${props['data-dshmu-point-index']} must stay a focusable idle button`)
    }
    if (String(props['aria-label'] ?? '').includes(`${props['data-dshmu-value-exact']} tokens`) === false) {
      throw new Error(`summed total point ${props['data-dshmu-point-index']} aria-label must carry its grouped value`)
    }
    const hitCircles = (Array.isArray(node.children) ? node.children : [])
      .filter(child => child && child.type === 'circle' && String(child.props.className).split(/\s+/).includes('dshmu-total-hit'))
    if (hitCircles.length !== 1 || hitCircles[0].props.r !== helpers.POINT_HIT_RADIUS) {
      throw new Error(`summed total point ${props['data-dshmu-point-index']} needs exactly one ${helpers.POINT_HIT_RADIUS}px hit circle, got ${hitCircles.length}`)
    }
    const dotCircles = (Array.isArray(node.children) ? node.children : [])
      .filter(child => child && child.type === 'circle' && String(child.props.className).split(/\s+/).includes('dshmu-total-point'))
    if (dotCircles.length !== 1 || dotCircles[0].props.r !== helpers.TOTAL_POINT_RADIUS) {
      throw new Error(`summed total point ${props['data-dshmu-point-index']} needs exactly one visible point, got ${dotCircles.length}`)
    }
    // 0.2.16 on the summed vertex too: shared radius, ordinary palette fill, no own stroke.
    if (dotCircles[0].props.r !== helpers.UI_CONTRACT.radius.visible
      || dotCircles[0].props.fill !== sumModel.total.color
      || helpers.SERIES_COLORS.includes(sumModel.total.color) !== true
      || dotCircles[0].props.stroke !== undefined || dotCircles[0].props.strokeWidth !== undefined) {
      throw new Error(`summed total point ${props['data-dshmu-point-index']} must be an ordinary filled dot at the shared radius (r=${dotCircles[0].props.r}, fill=${JSON.stringify(dotCircles[0].props.fill)}, total colour ${JSON.stringify(sumModel.total.color)}, stroke ${JSON.stringify(dotCircles[0].props.stroke)}/${JSON.stringify(dotCircles[0].props.strokeWidth)})`)
    }
  }

  const ctx = makeFakeClientCtx()
  await exports.apply(ctx)
  ctx.__flushInjections()
  const panel = ctx.registered.find(entry => entry.options.name === 'sidebar.panellist')
  const main = ctx.registered.find(entry => entry.options.name === 'main')
  if (panel?.options.order !== 20) throw new Error(`panellist order ${panel?.options.order} != 20`)
  if (main?.options.key !== 'model-usage') throw new Error(`main key ${main?.options.key}`)
  if (typeof main.component !== 'function') throw new Error('main component missing')

  const summary = {
    period: 'month', tz: 'UTC', enabledAt: '2026-11-01T00:00:00.000Z',
    generatedAt: '2026-11-25T12:00:00.000Z',
    totals: { requests: 3, unknownRequests: 0, uncachedInputTokens: 1_236_567, cacheReadTokens: 0, cacheWriteTokens: 0, outputTokens: 0, totalTokens: 1_236_567 },
    rows: [{ provider: 'deepseek', model: 'deepseek-chat', requests: 3, unknownRequests: 0, uncachedInputTokens: 1_236_567, cacheReadTokens: 0, cacheWriteTokens: 0, outputTokens: 0, totalTokens: 1_236_567 }],
    timeline,
    date: null, windowStart: null, windowEnd: null, clipped: null,
  }
  const snapshot = { period: 'month', page: null, date: null, view: { kind: 'ready', data: summary, at: Date.now() } }
  const source = {
    getSnapshot: () => snapshot,
    subscribe: () => () => {},
    getPeriod: () => 'month',
    getPage: () => null,
    getDate: () => null,
    ensureLoaded: () => {},
    setPeriod: () => {},
    setPage: () => {},
    setDate: () => {},
    refresh: () => {},
    dispose: () => {},
  }
  const page = main.component({ t: key => key, source })
  const classNames = []
  let chartElement = null
  walk(page, (element) => {
    if (typeof element.props?.className === 'string') classNames.push(element.props.className)
    if (element.type === helpers.UsageChart) chartElement = element
  })
  if (!classNames.some(name => name.includes('dshmu-page'))) throw new Error('page root class missing')
  if (chartElement === null) throw new Error('the real page did not compose the chart component')
  if (chartElement.props?.timeline !== timeline) throw new Error('chart component did not receive the timeline payload')
  if (chartElement.props?.tz !== 'UTC') throw new Error('chart component did not receive the request time zone')
  // Legend visibility is page-owned so a chart remount on paging/period change
  // cannot silently reset the user's hidden-series choices.
  if (chartElement.props?.hidden === null || typeof chartElement.props?.hidden !== 'object') {
    throw new Error('page must pass controlled legend state (`hidden`) so it survives chart remounts')
  }
  if (typeof chartElement.props?.onToggleSeries !== 'function') {
    throw new Error('page must pass `onToggleSeries` so legend toggles update the page-owned state')
  }

  // Table exact title/aria must use grouped integers too. The page composes
  // the table as a child element, so materialize that one child (shallow) to
  // inspect the real table tree instead of duplicating the table markup.
  let tableDescriptor = null
  walk(page, (element) => {
    if (typeof element.type === 'function' && element.type.name === 'UsageTable') tableDescriptor = element
  })
  if (tableDescriptor === null) throw new Error('the page must compose the usage table')
  const table = tableDescriptor.type(tableDescriptor.props)
  const groupedTableTexts = []
  walk(table, (element) => {
    if (element.props?.title === '1,236,567') groupedTableTexts.push('title')
    if (element.props?.['aria-label'] === '1,236,567') groupedTableTexts.push('aria-label')
  })
  if (groupedTableTexts.length === 0) throw new Error('table exact title/aria-label must use grouped 1,236,567')
  t.diagnostic(`slots: ${ctx.injected.map(entry => entry.name).join(', ')}; page composes chart with ${timeline.points.length} points`)
})

test('DST 25-hour day: hour buckets spill to a second page (24 + 1)', { skip: hostReady ? false : 'dist/index.js not built yet' }, async t => {
  const [home, dispose] = tempDshHome('b5-dst')
  t.after(dispose)
  // 2026-11-01 in America/New_York is 25 real hours (EDT -> EST).
  seedEnabledAt(home, Date.UTC(2026, 10, 1, 4, 0, 0))
  appendUsageRow(home, usageRow('2026-11-02T04:10:00.000Z', 'deepseek-chat', 700))
  const mod = await loadHost(home)
  const ctx = makeFakeCtx()
  await mod.apply(ctx, {})
  const handler = findSummaryRoute(ctx).handler

  const at = '2026-11-02T04:30:00.000Z'
  const latest = await query(handler, `period=day&tz=America%2FNew_York&chart=1&at=${at}`)
  const timeline = latest.timeline
  if (timeline.unit !== 'hour') throw new Error(`unit ${timeline.unit} != hour`)
  if (timeline.pageCount !== 2) throw new Error(`25-hour day pageCount ${timeline.pageCount} != 2`)
  if (timeline.page !== 2) throw new Error(`default page ${timeline.page} != 2`)
  if (timeline.points.length !== 1) throw new Error(`last page length ${timeline.points.length} != 1`)
  const page1 = await query(handler, `period=day&tz=America%2FNew_York&chart=1&page=1&at=${at}`)
  if (page1.timeline.points.length !== 24) throw new Error(`page 1 length ${page1.timeline.points.length} != 24`)
  if (page1.timeline.points[0].start !== '2026-11-01T04:00:00.000Z') {
    throw new Error(`first DST bucket ${page1.timeline.points[0].start}`)
  }
  if (latest.totals.requests !== 1) throw new Error(`DST table requests ${latest.totals.requests} != 1`)
})

test('0.2.6 keeps the 0.2.4 chart-footer history: no top strip, date at right, day/week prev/next limits, pager only when >1', { skip: clientReady ? false : 'dist/client.js not built yet' }, async (t) => {
  const { registrations } = await evaluateClientBundle(DIST_CLIENT)
  const { exports } = materializeFactory(registrations[0])
  const T = exports.__test
  for (const name of ['ModelUsagePage', 'UsageChart', 'HistoryNav', 'todayCivilDate', 'shiftCivilDate', 'weekStartOf', 'createTranslator']) {
    if (typeof T?.[name] !== 'function') throw new Error(`client must expose __test.${name}`)
  }
  if (typeof T.DICTS !== 'object') throw new Error('client must expose __test.DICTS')

  const ZERO = {
    requests: 0, unknownRequests: 0, uncachedInputTokens: 0, cacheReadTokens: 0,
    cacheWriteTokens: 0, outputTokens: 0, totalTokens: 0,
  }
  const keyEcho = (key, params) => (params ? key + '[' + Object.values(params).join('|') + ']' : key)
  const findAll = (root, predicate) => {
    const found = []
    walk(root, element => { if (predicate(element)) found.push(element) })
    return found
  }
  const byClass = (root, name) => findAll(root, element => (
    typeof element.props?.className === 'string'
    && element.props.className.split(/\s+/).includes(name)))
  const textOf = (root) => {
    const parts = []
    walk(root, element => {
      if (Array.isArray(element.children)) {
        for (const child of element.children) if (typeof child === 'string') parts.push(child)
      }
    })
    return parts.join(' ')
  }
  /** Render the page's chart and its HistoryNav child (the react stub does not invoke components). */
  const renderPage = (pageProps) => {
    const page = T.ModelUsagePage(pageProps)
    const chartEl = findAll(page, element => element.type === T.UsageChart)[0]
    if (chartEl === undefined) throw new Error('page must render UsageChart')
    const chart = T.UsageChart(chartEl.props)
    const historyEl = findAll(chart, element => element.type === T.HistoryNav)[0]
    if (historyEl === undefined) throw new Error('chart must render HistoryNav for day/week')
    const history = T.HistoryNav(historyEl.props)
    return { page, chart, chartEl, historyEl, history };
  }
  const makeSource = (data, date, calls = []) => ({
    calls,
    source: {
      getSnapshot: () => ({ period: data.period, page: data.timeline ? data.timeline.page - 1 : null, date, view: { kind: 'ready', data, at: Date.now() } }),
      subscribe: () => () => {},
      getPeriod: () => data.period,
      getPage: () => (data.timeline ? data.timeline.page - 1 : null),
      getDate: () => date,
      ensureLoaded: () => {},
      setPeriod: (period) => calls.push({ kind: 'period', value: period }),
      setPage: (page) => calls.push({ kind: 'page', value: page }),
      setDate: (next) => calls.push({ kind: 'date', value: next }),
      refresh: () => {},
      dispose: () => {},
    },
  })

  const today = T.todayCivilDate('UTC')
  const threeDaysAgo = T.shiftCivilDate(today, -3)
  const point = (start) => ({
    start, values: [{ provider: 'deepseek', model: 'deepseek-chat', totalTokens: 1234, requests: 2, unknownRequests: 0 }],
  })
  const dayData = (overrides = {}) => ({
    period: 'day', tz: 'UTC', enabledAt: threeDaysAgo + 'T00:00:00.000Z',
    generatedAt: '2026-11-25T12:00:00.000Z', date: null,
    windowStart: null, windowEnd: null, clipped: true,
    totals: { ...ZERO, requests: 2, totalTokens: 1234 },
    rows: [{ provider: 'deepseek', model: 'deepseek-chat', ...ZERO, requests: 2, totalTokens: 1234 }],
    timeline: { unit: 'hour', page: 1, pageCount: 1, pageSize: 24, points: [point(today + 'T01:00:00.000Z')] },
    ...overrides,
  })

  // --- 1. The top strip is gone; the controls live in the chart footer row.
  const live = makeSource(dayData(), null)
  const { page, history } = renderPage({ t: keyEcho, source: live.source })
  const tabs = byClass(page, 'dshmu-tabs')[0]
  if (tabs === undefined) throw new Error('tab row missing')
  const tabElements = []
  walk(tabs, element => tabElements.push(element))
  for (const banned of ['dshmu-history', 'dshmu-history-badge', 'dshmu-history-range', 'dshmu-history-today', 'dshmu-history-weeknote', 'dshmu-history-clipped', 'dshmu-history-date-label']) {
    if (byClass(tabs, banned).length > 0) throw new Error(`${banned} must not exist on the tab row: the whole top history strip is removed`)
  }
  if (tabElements.some(element => element.type === T.HistoryNav || element.type === 'input')) {
    throw new Error('the tab row must contain only the four period tabs')
  }
  for (const banned of ['dshmu-history-badge', 'dshmu-history-range', 'dshmu-history-today', 'dshmu-history-weeknote', 'dshmu-history-clipped', 'dshmu-history-date-label', 'dshmu-history-btn']) {
    if (byClass(page, banned).length > 0 || byClass(history, banned).length > 0) {
      throw new Error(`${banned} must not exist anywhere: the whole top history strip is removed`)
    }
  }
  const input = byClass(history, 'dshmu-history-date')[0]
  const prev = byClass(history, 'dshmu-history-prev')[0]
  const next = byClass(history, 'dshmu-history-next')[0]
  if (prev === undefined || next === undefined || input === undefined) throw new Error('history prev/next/date missing')
  const row = history
  if (String(row.props?.className ?? '') !== 'dshmu-chart-pager dshmu-chart-pager--history') {
    throw new Error(`history row class: ${String(row.props?.className)}`)
  }
  if (row.props['data-history'] !== 'live') throw new Error(`live row marker: ${row.props['data-history']}`)
  const rowElements = []
  walk(row, element => rowElements.push(element))
  if (rowElements[rowElements.length - 1] !== input) {
    throw new Error('date input must be the right-most element of the chart footer row')
  }
  if (rowElements.slice(0, -1).some(element => element.type === 'input' || element.type === 'label')) {
    throw new Error('the date input must be the only form control on the right of the footer row')
  }
  if (input.props.type !== 'date' || input.props.max !== today) throw new Error('date input must be type=date capped at today')
  if (input.props.value !== today) throw new Error(`live date value ${input.props.value} != today`)

  // --- 2. Day limits: prev enabled until the enable day, next only at today.
  if (prev.props.disabled === true) throw new Error('live day prev must be enabled (enabledAt is 3 days ago)')
  if (next.props.disabled !== true) throw new Error('live day next must be disabled at the current day')
  prev.props.onClick()
  const yesterday = T.shiftCivilDate(today, -1)
  if (JSON.stringify(live.calls.at(-1)) !== JSON.stringify({ kind: 'date', value: yesterday })) {
    throw new Error(`prev date call: ${JSON.stringify(live.calls.at(-1))}`)
  }

  // --- 3. Date field: future/picked-today resolves to live, a past day is a date, empty is live.
  const live2 = makeSource(dayData(), null)
  const pageTwo = renderPage({ t: keyEcho, source: live2.source })
  const input2 = byClass(pageTwo.history, 'dshmu-history-date')[0]
  input2.props.onChange({ target: { value: T.shiftCivilDate(today, 2) } })
  if (JSON.stringify(live2.calls.at(-1)) !== JSON.stringify({ kind: 'date', value: null })) {
    throw new Error(`future date input must clamp to the live window, got ${JSON.stringify(live2.calls.at(-1))}`)
  }
  input2.props.onChange({ target: { value: today } })
  if (JSON.stringify(live2.calls.at(-1)) !== JSON.stringify({ kind: 'date', value: null })) {
    throw new Error(`picking today must resolve to the live window, got ${JSON.stringify(live2.calls.at(-1))}`)
  }
  input2.props.onChange({ target: { value: threeDaysAgo } })
  if (live2.calls.at(-1)?.value !== threeDaysAgo) throw new Error('a past date must become the history anchor')
  input2.props.onChange({ target: { value: '' } })
  if (JSON.stringify(live2.calls.at(-1)) !== JSON.stringify({ kind: 'date', value: null })) {
    throw new Error(`clearing the date must return to live, got ${JSON.stringify(live2.calls.at(-1))}`)
  }

  // --- 4. Historical day at the enable day: prev disabled, next steps forward.
  const earliest = makeSource(dayData({
    date: threeDaysAgo, clipped: false,
    windowStart: threeDaysAgo + 'T00:00:00.000Z', windowEnd: T.shiftCivilDate(threeDaysAgo, 1) + 'T00:00:00.000Z',
  }), threeDaysAgo)
  const earliestPage = renderPage({ t: keyEcho, source: earliest.source })
  const earliestPrev = byClass(earliestPage.history, 'dshmu-history-prev')[0]
  const earliestNext = byClass(earliestPage.history, 'dshmu-history-next')[0]
  if (earliestPage.history.props['data-history'] !== 'selected') throw new Error('historical row must be marked selected')
  if (earliestPrev.props.disabled !== true) throw new Error('prev must be disabled at the enable day (real lower limit)')
  if (earliestNext.props.disabled === true) throw new Error('next must be enabled for a historical day')
  earliestNext.props.onClick()
  if (earliest.calls.at(-1)?.value !== T.shiftCivilDate(threeDaysAgo, 1)) {
    throw new Error(`next date call: ${JSON.stringify(earliest.calls.at(-1))}`)
  }
  // The last forward step from yesterday lands on the live window, not a date.
  const yesterdayAnchor = T.shiftCivilDate(today, -1)
  const yesterdayView = makeSource(dayData({
    date: yesterdayAnchor, clipped: false,
    windowStart: yesterdayAnchor + 'T00:00:00.000Z', windowEnd: today + 'T00:00:00.000Z',
  }), yesterdayAnchor)
  const yesterdayPage = renderPage({ t: keyEcho, source: yesterdayView.source })
  const yesterdayNext = byClass(yesterdayPage.history, 'dshmu-history-next')[0]
  if (yesterdayNext.props.disabled === true) throw new Error('next from yesterday must be enabled (it returns to live)')
  yesterdayNext.props.onClick()
  if (JSON.stringify(yesterdayView.calls.at(-1)) !== JSON.stringify({ kind: 'date', value: null })) {
    throw new Error(`last forward step must return to live, got ${JSON.stringify(yesterdayView.calls.at(-1))}`)
  }

  // --- 5. Week windows are Monday–Sunday; limits are the enable week and the current week.
  const todayWeek = T.weekStartOf(today)
  if (typeof todayWeek !== 'string') throw new Error('weekStartOf must return a YYYY-MM-DD string')
  // enabledAt has to sit before the PREVIOUS week ends, otherwise stepping back would land
  // entirely before the plugin started counting and the control is correctly disabled. The
  // fixture pins the enable date 20 days before this week's Monday so the assertion below is
  // about the anchor, not about which weekday the suite happens to run on.
  const currentWeek = makeSource(dayData({
    period: 'week', date: null, clipped: true,
    enabledAt: T.shiftCivilDate(todayWeek, -20) + 'T00:00:00.000Z',
    timeline: { unit: 'day', page: 1, pageCount: 1, pageSize: 24, points: [point(todayWeek + 'T00:00:00.000Z')] },
  }), null)
  const currentWeekPage = renderPage({ t: keyEcho, source: currentWeek.source })
  const weekNext = byClass(currentWeekPage.history, 'dshmu-history-next')[0]
  if (weekNext.props.disabled !== true) throw new Error('week next must be disabled at the current Monday–Sunday week')
  byClass(currentWeekPage.history, 'dshmu-history-prev')[0].props.onClick()
  if (currentWeek.calls.at(-1)?.value !== T.shiftCivilDate(todayWeek, -7)) {
    throw new Error(`week prev anchor: ${JSON.stringify(currentWeek.calls.at(-1))}`)
  }
  const enableWeek = T.weekStartOf(threeDaysAgo)
  const earliestWeek = makeSource(dayData({
    period: 'week', date: enableWeek, clipped: false,
    timeline: { unit: 'day', page: 1, pageCount: 1, pageSize: 24, points: [] },
  }), enableWeek)
  const earliestWeekPage = renderPage({ t: keyEcho, source: earliestWeek.source })
  if (byClass(earliestWeekPage.history, 'dshmu-history-prev')[0].props.disabled !== true) {
    throw new Error('week prev must be disabled at the enable week')
  }

  // --- 6. True chart pagination is separate and only exists for day/week when pageCount > 1.
  if (byClass(history, 'dshmu-page-prev').length !== 0 || byClass(history, 'dshmu-page-info').length !== 0 || byClass(history, 'dshmu-chart-pages').length !== 0) {
    throw new Error('single-page day must not render chart pagination controls')
  }
  const pagedData = dayData({
    date: threeDaysAgo, clipped: false,
    windowStart: threeDaysAgo + 'T00:00:00.000Z', windowEnd: T.shiftCivilDate(threeDaysAgo, 1) + 'T00:00:00.000Z',
    timeline: { unit: 'hour', page: 2, pageCount: 2, pageSize: 24, points: [point(threeDaysAgo + 'T04:00:00.000Z')] },
  })
  const paged = makeSource(pagedData, threeDaysAgo)
  const pagedPage = renderPage({ t: keyEcho, source: paged.source })
  const pagerEl = findAll(pagedPage.history, element => element.type === T.TimelinePager)[0]
  if (pagerEl === undefined) throw new Error('pageCount=2 day must pass the separate chart pager into the footer')
  const pagerTree = T.TimelinePager(pagerEl.props)
  const pagesNode = byClass(pagerTree, 'dshmu-chart-pages')[0]
  if (pagesNode === undefined || pagerTree.type !== 'span') throw new Error('hour pageCount=2 day must render span.dshmu-chart-pages')
  if (String(pagesNode.props['data-chart-pages']) !== '2') throw new Error(`data-chart-pages: ${pagesNode.props['data-chart-pages']}`)
  const pagerPrev = byClass(pagerTree, 'dshmu-page-prev')[0]
  if (pagerPrev === undefined) throw new Error('pageCount=2 day must render the chart prev button')
  pagerPrev.props.onClick()
  if (JSON.stringify(paged.calls.at(-1)) !== JSON.stringify({ kind: 'page', value: 1 })) {
    throw new Error(`chart pager call: ${JSON.stringify(paged.calls.at(-1))}`)
  }
  if (byClass(pagedPage.history, 'dshmu-history-date').length !== 1) throw new Error('date input must stay present beside a multi-page chart')

  // total/month keep the 0.2.3 pagination row (no history input). 0.2.8 renders
  // that row through ChartFooter, which carries the inline TimelinePager when the
  // page cannot hold every bucket; only the total window adds a grain switch.
  const monthData = dayData({
    period: 'month', date: null,
    timeline: { unit: 'month-segment', page: 1, pageCount: 2, pageSize: 24, points: [point(today + 'T00:00:00.000Z')] },
  })
  const month = makeSource(monthData, null)
  const monthPage = T.ModelUsagePage({ t: keyEcho, source: month.source })
  const monthChartEl = findAll(monthPage, element => element.type === T.UsageChart)[0]
  const monthChart = T.UsageChart(monthChartEl.props)
  if (findAll(monthChart, element => element.type === T.HistoryNav).length !== 0) {
    throw new Error('total/month must not render the day/week history nav')
  }
  const monthFooterEl = findAll(monthChart, element => element.type === T.ChartFooter)[0]
  if (monthFooterEl === undefined) throw new Error('total/month must keep the chart footer row')
  const monthFooter = T.ChartFooter(monthFooterEl.props)
  if (monthFooter.type !== 'div' || !String(monthFooter.props.className).includes('dshmu-chart-pager')) {
    throw new Error('total/month must keep the div.dshmu-chart-pager footer row')
  }
  if (monthFooter.props['data-chart-grain'] !== undefined) {
    throw new Error('the month window must not carry a grain switch (total only)')
  }
  const monthPagerEl = findAll(monthFooter, element => element.type === T.TimelinePager)[0]
  if (monthPagerEl === undefined) throw new Error('pageCount=2 month must keep the chart pager inside the footer row')
  const monthPager = T.TimelinePager(monthPagerEl.props)
  if (monthPager.type !== 'span' || byClass(monthPager, 'dshmu-page-prev').length === 0
    || byClass(monthPager, 'dshmu-page-next').length === 0) {
    throw new Error('the month pager must render span.dshmu-chart-pages with prev/next')
  }

  // --- 7. No raw translation keys: render with the shipped dictionary and a key-echo host translator.
  const hardened = T.createTranslator({
    locale: { register() {}, bind: () => (key) => key },
  })
  if (/^dshModelUsage\.|^history\./.test(hardened('history.prev.day'))) {
    throw new Error(`bound translator returning the key must fall back to the dictionary, got ${hardened('history.prev.day')}`)
  }
  const realPage = renderPage({ t: T.createTranslator(), source: makeSource(dayData(), null).source })
  const rawKey = /^(history|chart|tab|page|table|update|error|state|empty|cell|note)\.[A-Za-z0-9.]+$/
  for (const root of [realPage.page, realPage.chart, realPage.history]) {
    walk(root, (element) => {
      for (const [name, value] of Object.entries(element.props ?? {})) {
        if ((name === 'title' || name === 'aria-label') && typeof value === 'string' && rawKey.test(value)) {
          throw new Error(`raw translation key in ${name}: ${value}`)
        }
      }
      if (Array.isArray(element.children)) {
        for (const child of element.children) {
          if (typeof child === 'string' && rawKey.test(child.trim())) {
            throw new Error(`raw translation key rendered as text: ${child}`)
          }
        }
      }
    })
  }

  t.diagnostic(`day footer: prev=${prev.props.disabled ? 'off' : 'on'} next=${next.props.disabled ? 'off' : 'on'} date=${input.props.value}`)
})
