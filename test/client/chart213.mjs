/**
 * chart213 — v0.2.13 图表泳道自测（只测图，不碰 host / 表格 / 请求通道）。
 *
 * 运行：node test/client/chart213.mjs   （从仓库根目录；零依赖；Node ≥ 22.13）
 *
 * 装载方式与 `test/client/check.mjs`、以及构建侧完全一致：读取泳道自己的
 * `src/client/index.ts` → node:module.stripTypeScriptTypes 擦类型（同时校验「可擦除 TS」
 * 方言）→ new Function 工厂体求值，react 用同目录的 react-stub.cjs 顶替。
 * 渲染/查找小工具是从 check.mjs 复制的最小副本：这份文件必须能独立跑，
 * 也不允许为了复用而去改共享的 check.mjs。
 *
 * 覆盖（逐条对应用户确认的口径）：
 *   A. 缺席补 0 只在两个已知数值点之间生效，走线但**不**产生圆点/热区/tooltip；
 *   B. 不外推：首个已知点之前、末个已知点之后的缺席永不补 0；
 *   C. 显式 null（未知）照旧断开，且缺席绝不跨过 null 连接；
 *   D. 显式 0 的行为不变（本来就是数字，从来不是问题）；
 *   E. 总量线逐桶求和、整桶全未知断开、无请求桶为 0、部分未知标记为不完整；
 *   F. 总量线不受图例隐藏影响（形状与数值逐字节相同），并且隐藏全部模型后仍在画；
 *   G. 纵轴容纳总量线，且与 hidden 无关；模型线仍画在自己的高度上（不堆叠）；
 *   H. 不跨页连接（一页只有一份 points）；
 *   I. 小计/请求数/knownTotal 与表格口径不受影响；
 *   J. 词典 zh/en 对称 + 宿主回吐裸键时仍走内置词典；样式表带上新规则。
 *
 * v0.2.15 追加（同一条泳道，仍然只测图，不碰 host / 表格 / 请求通道）：
 *   K.  总量节点与模型点同一套构造（三圆 / role / tabIndex / 精确值属性 / 五个事件入口）；
 *   K2. 真实 0（报了 0）可点可聚焦，无上报的空桶只是走线上的 0，不是可查询伪节点；
 *   K3. 单桶页 + 单模型时总量点与模型点精确重叠：Tab/Enter 独立选中总量，普通点不丢；
 *   K4. 重叠裁决：每个普通点在自己坐标上仍被选中，总量点只在自己最近处被选中；
 *   K5. 图例开关（含总量那条）与换 timeline 对象对总量点同样清幽灵；
 *   K6. 总量点文案 zh/en 同名同形 + 含未知桶的下界提示 + 新样式规则的位置与顺序。
 *
 * v0.2.16 追加（**只降级视觉，不动任何行为**）：
 *   L.  总量线降级为一条普通线：取色来自常规 12 色板（尽量不与本页模型序列重色）、
 *       描边写法与普通线一致（stroke 属性、无 inline style、无线宽特化）、
 *       节点实心 r=3 无专属描边、图例项无专属字重、颜色不随图例隐藏变化；
 *       求和 / 断开 / 真实 0 / 碰撞裁决 / Tab 顺序逐条不变（E~K6 的既有断言原样保留）；
 *   L4. 规则级不变量：样式表里凡命中总量序列身份类的规则**有且只有一条非视觉的**
 *       `.dshmu-total-line{pointer-events:none;}` —— 枚举式断言，将来偷偷加回任何
 *       颜色/尺寸/形状/字重特化都会当场失败；同时反向保护 KPI 数字、下界说明、表格合计行三条不被顺手删。
 */

import { stripTypeScriptTypes, createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import assert from 'node:assert/strict';

const here = path.dirname(fileURLToPath(import.meta.url));
const pkgRoot = path.resolve(here, '..', '..');
const entryPath = path.join(pkgRoot, 'src', 'client', 'index.ts');
const stub = createRequire(import.meta.url)('./react-stub.cjs');

const failures = [];
let count = 0;
async function test(name, fn) {
  count++;
  try {
    await fn();
    console.log('ok   -', name);
  } catch (error) {
    failures.push(name);
    console.log('FAIL -', name, '::', error && error.message);
    if (process.env.DSHMU_TEST_STACK === '1' && error && error.stack) {
      console.log(error.stack.split('\n').slice(1, 6).join('\n'));
    }
  }
}

/* ---------------- 装载（与构建同路径） ---------------- */

const source = readFileSync(entryPath, 'utf8');
assert(!/^\s*(import|export)\b/m.test(
  source.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/[^\n]*/g, '$1'),
), 'client source must stay a CJS factory body');

const stripped = stripTypeScriptTypes(source, { mode: 'strip' });
const moduleObj = { exports: {} };
const fakeRequire = (spec) => {
  if (spec === 'react') return stub;
  throw new Error('unexpected require in client module: ' + spec);
};
new Function('require', 'module', 'exports', stripped + '\n//# sourceURL=src/client/index.ts')
  (fakeRequire, moduleObj, moduleObj.exports);
const T = moduleObj.exports.__test;

/* ---------------- 渲染小工具（check.mjs 同形状的最小副本） ---------------- */

// 内置词典按 navigator.language 选择，断言必须自己钉住语言（同 check.mjs 的理由）。
function withNavigator(languages, fn) {
  const desc = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
  Object.defineProperty(globalThis, 'navigator', {
    value: { languages, language: languages[0] }, configurable: true, writable: true,
  });
  try {
    return fn();
  } finally {
    if (desc) Object.defineProperty(globalThis, 'navigator', desc);
    else delete globalThis.navigator;
  }
}

function newFrame(childPath) {
  return { i: 0, state: {}, memo: {}, memoDeps: {}, effects: [], children: new Map(), path: childPath };
}
function renderWithFrame(frame, component, props) {
  stub.__begin(frame);
  let element;
  try {
    element = component(props);
  } finally {
    stub.__end();
  }
  return { node: firstElement(flattenNodes(element, [], frame, '')) };
}
function renderFrame(component, props) {
  const frame = newFrame('root');
  return { frame, ...renderWithFrame(frame, component, props) };
}
function flattenNodes(node, out, ownerFrame, nodePath) {
  if (node === null || node === undefined || typeof node === 'boolean' || node === '') return out;
  if (Array.isArray(node)) {
    node.forEach((child) => flattenNodes(child, out, ownerFrame, nodePath));
    return out;
  }
  if (typeof node === 'string' || typeof node === 'number') {
    out.push({ kind: 'text', value: String(node) });
    return out;
  }
  if (typeof node.type === 'function') {
    const key = node.props && node.props.key !== undefined ? 'k:' + node.props.key : 'i:' + out.length;
    const childPath = nodePath + '/' + (node.type.name || 'fn') + '[' + key + ']';
    let subFrame = ownerFrame.children.get(childPath);
    if (!subFrame) {
      subFrame = newFrame(childPath);
      ownerFrame.children.set(childPath, subFrame);
    }
    const sub = renderWithFrame(subFrame, node.type, node.props);
    if (sub.node) out.push(sub.node);
    return out;
  }
  const children = flattenNodes(node.props && node.props.children, [], ownerFrame, nodePath + '/' + String(node.type));
  out.push({ kind: 'el', tag: String(node.type), props: node.props || {}, children });
  return out;
}
function firstElement(nodes) {
  return nodes.find((n) => n.kind === 'el') || null;
}
function walk(node, visit) {
  if (!node) return;
  visit(node);
  (node.children || []).forEach((child) => walk(child, visit));
}
const byTag = (root, tag) => {
  const found = [];
  walk(root, (n) => {
    if (n.kind === 'el' && n.tag === tag) found.push(n);
  });
  return found;
};
const byClass = (root, cls) => {
  const found = [];
  walk(root, (n) => {
    if (n.kind === 'el' && String((n.props && n.props.className) || '').split(/\s+/).includes(cls)) found.push(n);
  });
  return found;
};
const textOf = (node) => {
  if (!node) return '';
  if (node.kind === 'text') return node.value;
  return (node.children || []).map(textOf).join('');
};

/* ---------------- 图表 fixture 小工具 ---------------- */

// 本泳道的文案断言全部钉在 zh-CN（en 的对照在 J 里临时切换并还原）：
// 内置词典按 navigator.language 选择，不钉住就只在 zh 机器上过、在 en/C.UTF-8 的 CI 上假失败。
Object.defineProperty(globalThis, 'navigator', {
  value: { languages: ['zh-CN', 'zh'], language: 'zh-CN' }, configurable: true, writable: true,
});

function tv(provider, model, totalTokens, requests, unknownRequests) {
  return {
    provider,
    model,
    totalTokens: totalTokens === undefined ? null : totalTokens,
    requests: requests === undefined ? 1 : requests,
    unknownRequests: unknownRequests === undefined ? 0 : unknownRequests,
  };
}
function pt(start, values) {
  return { start, values: values || [] };
}
function makeTimeline(unit, points, page, pageCount) {
  return {
    unit,
    page: page === undefined ? 1 : page,
    pageCount: pageCount === undefined ? 1 : pageCount,
    pageSize: 24,
    points: points || [],
  };
}
/** 同一天的 24 个小时桶（固定 +08:00，避免依赖本机时区）。 */
function hourPoints(list) {
  const points = [];
  for (let hour = 0; hour < 24; hour++) {
    const hh = String(hour).padStart(2, '0');
    points.push(pt('2026-11-21T' + hh + ':00:00+08:00', list[hour] || []));
  }
  return points;
}
function renderChart(timeline, overrides) {
  const t = T.createTranslator(undefined);
  return renderFrame(T.UsageChart, Object.assign({
    timeline,
    tz: 'Asia/Shanghai',
    t,
    requestedPage: null,
  }, overrides || {}));
}
/*
 * v0.2.15：总量点与模型点共用同一套类名，只多 `data-dshmu-total="true"`。
 * `chartPoints` 从此只数**模型**点（0.2.13 那批断言的语义一字不动），
 * 总量点必须显式用 total* 版本去断言。
 */
const isTotalNode = (node) => String((node && node.props || {})['data-dshmu-total']) === 'true';
const markerNodes = (node) => byClass(node, 'dshmu-point');
const chartPoints = (node) => markerNodes(node).filter((item) => !isTotalNode(item));
const totalMarkers = (node) => markerNodes(node).filter(isTotalNode);
const pointNodesAll = (node) => byClass(node, 'dshmu-point-node');
const totalPointNodes = (node) => pointNodesAll(node).filter(isTotalNode);
const modelPointNodes = (node) => pointNodesAll(node).filter((item) => !isTotalNode(item));
const totalHits = (node) => byClass(node, 'dshmu-hit').filter(isTotalNode);
const modelHits = (node) => byClass(node, 'dshmu-hit').filter((item) => !isTotalNode(item));
const tooltipNode = (node) => byClass(node, 'dshmu-chart-tooltip')[0] || null;
const tooltipValue = (node) => {
  const tip = tooltipNode(node);
  if (!tip) return '';
  const value = byClass(tip, 'dshmu-tooltip-value')[0];
  return value ? textOf(value) : '';
};
const chartSvg = (node) => byTag(node, 'svg')[0] || null;
const seriesLines = (node) => byClass(node, 'dshmu-series-line');
const totalLines = (node) => seriesLines(node).filter((p) => p.props['data-dshmu-total'] === 'true');
const modelLines = (node) => seriesLines(node).filter((p) => p.props['data-dshmu-total'] !== 'true');
const totalLegendItem = (node) => byClass(node, 'dshmu-legend-item').find((b) => b.props['data-dshmu-total'] === 'true');
/** 解析 'M12 30 L14 8' → [{cmd:'M',x:12,y:30}, …]。 */
function parsePath(d) {
  return [...String(d).matchAll(/([ML])(-?[\d.]+) (-?[\d.]+)/g)]
    .map((m) => ({ cmd: m[1], x: Number(m[2]), y: Number(m[3]) }));
}
const yOfZero = (model) => T.chartYFor(model, 0);

/* ================================================================== *
 * A/B/D. 缺席走 0：只在两个已知点之间，不外推，不加可聚焦元素
 * ================================================================== */

await test('v0.2.13 A: 01:00 与 12:00 之间的缺席桶按 0 走线，且一个圆点都不多画', async () => {
  // 用户原话的场景：同一个 provider×model 只有 01:00 与 12:00 有上报，
  // 其余小时桶都「被观测但没有这个序列」——由 beta 保证这些桶确实存在。
  const perHour = {};
  for (let hour = 0; hour < 24; hour++) perHour[hour] = [tv('provider-b', 'model-beta', 10 + hour, 1)];
  perHour[1] = [tv('provider-a', 'model-alpha', 100, 2), tv('provider-b', 'model-beta', 11, 1)];
  perHour[12] = [tv('provider-a', 'model-alpha', 500, 3), tv('provider-b', 'model-beta', 22, 1)];
  const timeline = makeTimeline('hour', hourPoints(perHour));
  const model = T.buildChartModel(timeline);
  const key = T.seriesKey('provider-a', 'model-alpha');
  const alpha = model.series.find((s) => s.key === key);
  assert.ok(alpha, 'fixture must contain provider-a×model-alpha');

  const segments = T.splitSeriesValues(alpha.values);
  assert.equal(segments.length, 1, 'the hour run is one continuous line now, not 11 fragments');
  const seg = segments[0];
  assert.deepEqual(seg.map((v) => v.index), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12],
    'vertices: 01:00 through 12:00 inclusive, nothing outside');
  assert.equal(seg[0].synthetic, undefined, 'the real point 01:00 is not synthetic');
  assert.equal(seg[seg.length - 1].synthetic, undefined, 'the real point 12:00 is not synthetic');
  assert.deepEqual(seg.slice(1, -1).map((v) => [v.index, v.value, v.synthetic === true]),
    [[2, 0, true], [3, 0, true], [4, 0, true], [5, 0, true], [6, 0, true], [7, 0, true],
      [8, 0, true], [9, 0, true], [10, 0, true], [11, 0, true]],
    'every bucket between two known points is a synthetic 0 vertex');

  const view = renderChart(timeline);
  const paths = modelLines(view.node).filter((p) => p.props.stroke === alpha.color);
  assert.equal(paths.length, 1, 'exactly one path for provider-a across the gap');
  const vertices = parsePath(paths[0].props.d);
  assert.equal(vertices.length, 12);
  assert.equal(vertices[0].cmd, 'M');
  assert.equal(vertices[0].x, model.x[1], 'line starts at the first known bucket, not at 00:00');
  assert.equal(vertices[vertices.length - 1].x, model.x[12], 'line ends at the last known bucket, not at 23:00');
  vertices.slice(1, -1).forEach((v, i) => {
    assert.equal(v.x, model.x[i + 2], 'gap vertex x must sit on its own bucket');
    assert.equal(v.y, yOfZero(model), 'gap vertex sits on the zero baseline');
  });

  // 「不额外添加可聚焦圆点」：alpha 依旧只有 2 个圆点 + 2 个热区 + 2 个无障碍名。
  const alphaNodes = byClass(view.node, 'dshmu-point-node')
    .filter((g) => g.props['data-dshmu-series'] === key);
  assert.equal(alphaNodes.length, 2, 'no extra focusable node for the bridged zeros');
  assert.deepEqual(alphaNodes.map((g) => g.props['data-dshmu-point-index']), [1, 12]);
  const hitTargets = T.collectPointHitTargets(model, model.series).filter((h) => h.seriesKey === key);
  assert.equal(hitTargets.length, 2, 'hit targets unchanged');
  assert.equal(alphaNodes.filter((g) => byClass(g, 'dshmu-hit').length !== 1).length, 0);
  assert.equal(byClass(view.node, 'dshmu-point')
    .filter((c) => c.props['data-dshmu-series'] === key && c.props['aria-label'].includes(' · 0 tokens')).length, 0,
  'a bridged zero never becomes a tooltip/aria node');
});

await test('v0.2.13 B: 首末缺席不外推；页外/启用前的桶根本不存在于数组里', async () => {
  const timeline = makeTimeline('hour', hourPoints({
    5: [tv('p', 'm', 40, 1)],
  }));
  const model = T.buildChartModel(timeline);
  const seg = T.splitSeriesValues(model.series[0].values);
  assert.equal(seg.length, 1);
  assert.deepEqual(seg[0], [{ index: 5, value: 40 }], 'a lone point stays a lone point');
  const view = renderChart(timeline);
  assert.equal(modelLines(view.node).length, 0, 'no path fabricated from one known value');
  assert.equal(chartPoints(view.node).length, 1);

  // 24 个桶里只有 1 个有上报：其余 23 个桶的缺席都不会被画成贴底 0 线。
  const flat = T.splitSeriesValues(T.buildChartModel(makeTimeline('hour', hourPoints({
    1: [tv('p', 'm', 1, 1)],
    23: [tv('p', 'm', 2, 1)],
  }))).series[0].values);
  assert.equal(flat.length, 1);
  assert.equal(flat[0].length, 23, 'only the run strictly between 01:00 and 23:00 is bridged');
  assert.equal(flat[0][0].index, 1);
  assert.equal(flat[0][flat[0].length - 1].index, 23);
});

await test('v0.2.13 C: 显式 null 仍断开，缺席绝不跨过未知连接', async () => {
  const starts = [
    '2026-11-17T00:00:00+08:00', '2026-11-18T00:00:00+08:00', '2026-11-19T00:00:00+08:00',
    '2026-11-20T00:00:00+08:00', '2026-11-21T00:00:00+08:00', '2026-11-22T00:00:00+08:00',
  ];
  const timeline = makeTimeline('day', [
    pt(starts[0], [tv('p', 'm', 100)]),
    pt(starts[1], [tv('p', 'm', 200)]),
    pt(starts[2], [tv('p', 'm', null)]),
    pt(starts[3], []),
    pt(starts[4], [tv('p', 'm', 500)]),
    pt(starts[5], [tv('p', 'm', 600)]),
  ]);
  const model = T.buildChartModel(timeline);
  const segments = T.splitSeriesValues(model.series[0].values);
  assert.deepEqual(segments.map((s) => s.map((v) => v.index)), [[0, 1], [4, 5]],
    'null closes the run; the trailing/leading absence around it is not bridged');
  const view = renderChart(timeline);
  assert.equal(modelLines(view.node).length, 2, 'two paths, split by the unknown bucket');
  assert.equal(chartPoints(view.node).length, 4, 'markers only on known values (no marker at null)');
  const subtotal = T.summarizeTimelinePage(timeline);
  assert.equal(subtotal.total, 1400, 'the unknown bucket contributes nothing to the subtotal');
  assert.equal(subtotal.unknownCount, 1);
});

await test('v0.2.13 D: 显式 0 的行为一字不变（本来就是数字，不是缺席）', async () => {
  const timeline = makeTimeline('day', [
    pt('2026-11-17T00:00:00+08:00', [tv('p', 'm', 100)]),
    pt('2026-11-18T00:00:00+08:00', [tv('p', 'm', 0)]),
    pt('2026-11-19T00:00:00+08:00', [tv('p', 'm', 300)]),
  ]);
  const segments = T.splitSeriesValues(T.buildChartModel(timeline).series[0].values);
  assert.equal(segments.length, 1);
  assert.deepEqual(segments[0], [{ index: 0, value: 100 }, { index: 1, value: 0 }, { index: 2, value: 300 }],
    'an explicit 0 is a real vertex, never a synthetic one');
  const view = renderChart(timeline);
  assert.equal(chartPoints(view.node).length, 3, 'the explicit zero keeps its own marker');
});

/* ================================================================== *
 * E/F/G/H. 总量线
 * ================================================================== */

function totalFixture() {
  const starts = [
    '2026-11-17T00:00:00+08:00', '2026-11-18T00:00:00+08:00', '2026-11-19T00:00:00+08:00',
    '2026-11-20T00:00:00+08:00', '2026-11-21T00:00:00+08:00',
  ];
  return makeTimeline('day', [
    pt(starts[0], [tv('provider-a', 'model-alpha', 100, 1), tv('provider-b', 'model-beta', 50, 1)]),
    pt(starts[1], [tv('provider-a', 'model-alpha', 200, 1)]),
    pt(starts[2], [tv('provider-a', 'model-alpha', null, 1, 1), tv('provider-b', 'model-beta', 700, 1)]),
    pt(starts[3], []),
    pt(starts[4], [tv('provider-a', 'model-alpha', 400, 1), tv('provider-b', 'model-beta', null, 1, 2)]),
  ]);
}

await test('v0.2.13 E: 总量线逐桶求和 —— 已知和 / 全未知断开 / 无请求为 0 / 部分未知标不完整', async () => {
  const timeline = totalFixture();
  const total = T.buildTotalSeries(timeline);
  assert.deepEqual(total.values, [150, 200, 700, 0, 400],
    'b0 100+50; b1 only alpha; b2 alpha unknown + beta 700 → 已知下界 700; b3 无上报 → 0; b4 alpha 400 + beta unknown → 400');
  assert.deepEqual(total.partial, [false, false, true, false, true], 'only mixed buckets are flagged');
  assert.equal(total.partialCount, 2);
  assert.equal(total.unknownCount, 0);
  assert.equal(total.hasKnown, true);
  assert.equal(total.max, 700, 'the mixed bucket is the peak: 700 of known reports');
  assert.equal(total.key, T.TOTAL_SERIES_KEY);
  assert.notEqual(T.TOTAL_SERIES_KEY, T.seriesKey(null, null), 'the total key cannot collide with a series');
  assert.notEqual(T.TOTAL_SERIES_KEY, T.seriesKey('\u0000total', null), 'nor with a literal-shaped series key');
  assert.notEqual(T.TOTAL_SERIES_KEY, T.seriesKey('p', 'm'));

  // 整桶全未知 → null（断开），绝不落到 0。
  const allUnknown = makeTimeline('hour', [
    pt('2026-11-21T10:00:00+08:00', [tv('p', 'm', 100, 1)]),
    pt('2026-11-21T11:00:00+08:00', [tv('p', 'm', null, 4, 4), tv('q', 'n', null, 2, 2)]),
    pt('2026-11-21T12:00:00+08:00', [tv('p', 'm', 200, 1)]),
  ]);
  const broken = T.buildTotalSeries(allUnknown);
  assert.deepEqual(broken.values, [100, null, 200], 'a fully unknown bucket breaks the total line');
  assert.equal(broken.unknownCount, 1);
  assert.deepEqual(T.splitSeriesValues(broken.values).map((s) => s.map((v) => v.index)), [[0], [2]],
    'and produces two single-vertex runs: never a line through the unknown');

  const view = renderChart(totalFixture());
  const paths = totalLines(view.node);
  assert.equal(paths.length, 1, 'the total is drawn as its own path');
  // v0.2.16：总量线与普通线同一个写法 —— 颜色走 stroke 属性，来自常规 12 色板，不再有 inline style。
  assert.ok(T.SERIES_COLORS.includes(paths[0].props.stroke), 'total stroke comes from the regular palette');
  assert.equal(paths[0].props.style, undefined, 'no inline style any more: normal lines colour by attribute');
  assert.equal(paths[0].props.stroke, T.buildChartModel(totalFixture()).total.color,
    'the path uses exactly the colour the model exposes for the total series');
  assert.equal(modelLines(view.node).every((p) => p.props.style === undefined), true,
    '…which is how every model line does it too');
  // alpha 两段（null 断开）里只有一段长度 >=2 ⇒ 1 条线；beta 的缺席被补 0 后连成 1 条线。
  assert.equal(modelLines(view.node).length, 2, 'alpha 1 path + beta 1 path');
  // 模型点：a 的 3 个已知 + b 的 2 个已知。
  assert.equal(chartPoints(view.node).length, 5, 'model markers: A 3 + B 2');
  // v0.2.15 改了口径：总量线不再「只有一条线」——有值且有上报的桶各配一个点。
  // totalFixture 的 b3 是 `pt(starts[3], [])`：一条上报都没有 ⇒ 数值 0、线照旧贴底走过去，
  // 但它不许变成一个可点可聚焦的伪节点（真实 0 =「报了 0」，见 K2）。
  assert.equal(totalMarkers(view.node).length, 4, '0.2.15: one total marker per reported known bucket');
  assert.equal(totalPointNodes(view.node).length, 4, '…as a focusable node');
  assert.equal(totalHits(view.node).length, 4, '…with its own hot zone');
  assert.deepEqual(totalPointNodes(view.node).map((g) => g.props['data-dshmu-point-index']), [0, 1, 2, 4],
    'bucket 3 is skipped: its 0 is a no-request zero, not a queryable value');
  assert.ok(parsePath(totalLines(view.node)[0].props.d).some((v) => v.x === T.buildChartModel(totalFixture()).x[3]),
    'the total LINE still runs through that zero (0.2.13 caliber untouched)');
  const hitModel = T.buildChartModel(totalFixture());
  const hitKeys = T.collectPointHitTargets(hitModel, hitModel.series).map((h) => h.seriesKey);
  assert.equal(hitKeys.includes(T.TOTAL_SERIES_KEY), false,
    'the 2-argument call stays model-only, so every 0.2.13 hit-target assertion still means ordinary points');
  const withTotal = T.collectPointHitTargets(hitModel, hitModel.series, hitModel.total);
  assert.deepEqual(withTotal.map((h) => h.seriesKey).slice(0, 5), hitKeys,
    '0.2.15: model targets come first, total targets are appended last');
  assert.deepEqual(withTotal.filter((h) => h.seriesKey === T.TOTAL_SERIES_KEY).map((h) => h.index), [0, 1, 2, 4],
    'the total is hittable on every reported known bucket — and on no unreported zero');
  assert.deepEqual(hitModel.total.values, [150, 200, 700, 0, 400], '…while its numeric array still carries the 0');
  assert.deepEqual(hitModel.total.reported, [true, true, true, false, true], 'reported = 该桶有没有一条上报');
});

await test('v0.2.13 E2: 部分未知的总量桶在页面上有可见说明，且数值不被改写', async () => {
  const timeline = totalFixture();
  const view = renderChart(timeline);
  const note = byClass(view.node, 'dshmu-total-note');
  assert.equal(note.length, 1, 'one visible qualifier for the incomplete buckets');
  assert.equal(note[0].props['data-dshmu-total-partial'], '2');
  assert.equal(textOf(note[0]), '2 个桶含未知上报，总量不完整');
  // 总量只加已知值：150+200+700+0+400 = 1450，未知的那份绝不掺进来。
  const total = T.buildTotalSeries(timeline);
  const sum = total.values.reduce((acc, value) => acc + (typeof value === 'number' ? value : 0), 0);
  assert.equal(sum, 1450);
  assert.equal(T.summarizeTimelinePage(timeline).total, 1450,
    'the chart subtotal and the per-bucket total agree on known values only');
  assert.equal(T.summarizeTimelinePage(timeline).unknownCount, 2);
});

await test('v0.2.13 F: 总量线不受图例隐藏影响；隐藏全部模型后仍独立成图', async () => {
  const timeline = totalFixture();
  const model = T.buildChartModel(timeline);
  const alphaKey = T.seriesKey('provider-a', 'model-alpha');
  const betaKey = T.seriesKey('provider-b', 'model-beta');
  const plain = renderChart(timeline);
  const baselineTotalD = totalLines(plain.node).map((p) => p.props.d).join('|');
  const baselineY = model.y.max;

  const hiddenOne = renderChart(timeline, { hidden: { [alphaKey]: true } });
  assert.equal(totalLines(hiddenOne.node).map((p) => p.props.d).join('|'), baselineTotalD,
    'hiding one model leaves the total line byte-identical');
  assert.equal(T.buildChartModel(timeline).y.max, baselineY, 'axis is derived from the timeline only');

  const hiddenAll = renderChart(timeline, { hidden: { [alphaKey]: true, [betaKey]: true } });
  assert.equal(modelLines(hiddenAll.node).length, 0, 'every model line is gone');
  assert.equal(totalLines(hiddenAll.node).map((p) => p.props.d).join('|'), baselineTotalD,
    'the total line is still there, unchanged');
  assert.equal(chartSvg(hiddenAll.node) !== null, true, 'no longer collapsed into the all-hidden empty state');
  assert.ok(textOf(hiddenAll.node).includes('已隐藏全部模型曲线'));
  assert.ok(!textOf(hiddenAll.node).includes('已隐藏全部图例'), 'the old empty state is reserved for a truly empty canvas');
  assert.equal(chartPoints(hiddenAll.node).length, 0, 'no model marker survives hiding every model');
  // v0.2.15：隐藏全部模型之后，总量点是唯一还能点、还能 Tab 到的东西。
  assert.equal(totalPointNodes(hiddenAll.node).length, 4, 'the total keeps its own focusable markers');
  assert.deepEqual(totalPointNodes(hiddenAll.node).map((g) => g.props['data-dshmu-value']),
    ['150', '200', '700', '400'], 'and its values are the same known sums, unaffected by hiding');
  assert.equal(totalLines(hiddenAll.node).map((p) => p.props.d).join('|') === baselineTotalD, true,
    'hiding models changes neither the total line nor its numbers');

  // 总量线自己也能单独关掉，关掉之后模型线不受影响。
  const totalOnlyHidden = renderChart(timeline, { hidden: { [T.TOTAL_SERIES_KEY]: true } });
  assert.equal(totalLines(totalOnlyHidden.node).length, 0);
  // v0.2.15：总量自己的图例开关同样管住它的点/热区/可聚焦元素（不留幽灵）。
  assert.equal(totalPointNodes(totalOnlyHidden.node).length, 0, 'hiding the total removes its nodes');
  assert.equal(totalHits(totalOnlyHidden.node).length, 0, '…and its hot zones');
  assert.equal(modelPointNodes(totalOnlyHidden.node).length, 5,
    'hiding the total never takes an ordinary model point with it');
  assert.ok(modelLines(totalOnlyHidden.node).length >= 1, 'hiding the total does not hide models');
  assert.ok(!textOf(totalOnlyHidden.node).includes('已隐藏全部模型曲线'));

  // 全隐藏（模型 + 总量）才回到「已隐藏全部图例」空态。
  const everythingHidden = renderChart(timeline, {
    hidden: { [alphaKey]: true, [betaKey]: true, [T.TOTAL_SERIES_KEY]: true },
  });
  assert.equal(chartSvg(everythingHidden.node), null);
  assert.ok(textOf(everythingHidden.node).includes('已隐藏全部图例'));
});

await test('v0.2.13 F2: 总量图例条目独立可切换，无障碍名交代合计/不完整/断开', async () => {
  const timeline = totalFixture();
  const view = renderChart(timeline);
  const item = totalLegendItem(view.node);
  assert.ok(item, 'the total has its own legend entry');
  assert.equal(item.props['aria-pressed'], true);
  assert.equal(item.props['data-dshmu-total'], 'true');
  assert.equal(textOf(item), '总量（本页逐桶）');
  assert.equal(item.props['aria-label'],
    T.createTranslator(undefined)('chart.totalAria', { sum: '1,450', partial: 2, broken: 0 }));
  assert.ok(item.props['aria-label'].includes('1,450'), 'exact grouped sum, not a compact K/M value');
  item.props.onClick();
  const after = renderWithFrame(view.frame, T.UsageChart, {
    timeline, tz: 'Asia/Shanghai', t: T.createTranslator(undefined), requestedPage: null,
  });
  assert.equal(totalLines(after.node).length, 0, 'clicking the total legend item hides only the total');
  assert.equal(byClass(after.node, 'dshmu-legend-item').length, 3, 'the entry stays so it can be switched back on');
  assert.equal(totalLegendItem(after.node).props['aria-pressed'], false);
  assert.ok(modelLines(after.node).length >= 1);
});

await test('v0.2.13 G: 纵轴容纳总量线，模型序列不堆叠', async () => {
  const timeline = makeTimeline('day', [
    pt('2026-11-17T00:00:00+08:00', [
      tv('provider-a', 'model-alpha', 2000, 1),
      tv('provider-b', 'model-beta', 2000, 1),
      tv('provider-c', 'model-gamma', 2000, 1),
    ]),
    pt('2026-11-18T00:00:00+08:00', [tv('provider-a', 'model-alpha', 1000, 1)]),
  ]);
  const model = T.buildChartModel(timeline);
  assert.equal(T.buildTotalSeries(timeline).max, 6000);
  assert.ok(model.y.max >= 6000, 'axis must fit the total line: got ' + model.y.max);
  const plotHeight = T.CHART.height - T.CHART.top - T.CHART.bottom;
  assert.ok(Math.abs(T.chartYFor(model, 6000) - T.CHART.top) <= plotHeight,
    'the total stays inside the plot box');
  // 模型线仍画在自己的数值高度上（不堆叠）：2000 在 6000 轴上位于下三分之一处。
  const alphaY = T.chartYFor(model, 2000);
  const zeroY = yOfZero(model);
  assert.ok(Math.abs((zeroY - alphaY) / (zeroY - T.CHART.top) - 1 / 3) < 1e-6, 'independent series, shared axis');
  const view = renderChart(timeline);
  assert.equal(chartPoints(view.node).length, 4, 'markers: 3 in bucket 0 + 1 in bucket 1');
});

await test('v0.2.13 H: 不跨页连接——一页一份 points，翻页不伪造相邻关系', async () => {
  // 第 1 页最后一个桶有值，第 2 页第一个桶有值：两个 payload 各自独立，
  // 任何一页的 points 都不含另一页的桶，所以既不会连线也不会补 0。
  const page1 = makeTimeline('day', [
    pt('2026-11-20T00:00:00+08:00', [tv('p', 'm', 10, 1)]),
    pt('2026-11-21T00:00:00+08:00', [tv('other', 'model', 5, 1)]),
  ], 1, 2);
  const page2 = makeTimeline('day', [
    pt('2026-11-22T00:00:00+08:00', [tv('p', 'm', 20, 1)]),
    pt('2026-11-23T00:00:00+08:00', [tv('other', 'model', 7, 1)]),
  ], 2, 2);
  const m1 = T.buildChartModel(page1);
  const m2 = T.buildChartModel(page2);
  const key = T.seriesKey('p', 'm');
  const s1 = T.splitSeriesValues(m1.series.find((s) => s.key === key).values);
  const s2 = T.splitSeriesValues(m2.series.find((s) => s.key === key).values);
  assert.deepEqual(s1.map((s) => s.map((v) => v.index)), [[0]], 'page 1 knows only bucket 0');
  assert.deepEqual(s2.map((s) => s.map((v) => v.index)), [[0]], 'page 2 knows only bucket 0');
  assert.equal(m1.x.length, 2);
  assert.equal(m2.x.length, 2);
  const v1 = renderChart(page1);
  const v2 = renderChart(page2);
  assert.equal(modelLines(v1.node).filter((p) => p.props.stroke === m1.series.find((s) => s.key === key).color).length, 0,
    'no path can be fabricated across a page boundary');
  assert.equal(modelLines(v2.node).filter((p) => p.props.stroke === m2.series.find((s) => s.key === key).color).length, 0);
  // 总量线同理：每页只汇总本页的桶。
  assert.deepEqual(T.buildTotalSeries(page1).values, [10, 5]);
  assert.deepEqual(T.buildTotalSeries(page2).values, [20, 7]);
});

/* ================================================================== *
 * I/J. 不变量：小计、请求数、词典、样式
 * ================================================================== */

await test('v0.2.13 I: 序列小计与请求数不因走线改变（只改分段策略）', async () => {
  const timeline = totalFixture();
  const model = T.buildChartModel(timeline);
  const alpha = model.series.find((s) => s.key === T.seriesKey('provider-a', 'model-alpha'));
  const beta = model.series.find((s) => s.key === T.seriesKey('provider-b', 'model-beta'));
  assert.deepEqual(alpha.values, [100, 200, null, undefined, 400], 'values keep the three-state shape');
  assert.equal(alpha.knownTotal, 700, 'synthetic zeros are not counted into any subtotal');
  assert.equal(alpha.unknownCount, 1);
  assert.equal(alpha.requests, 4);
  assert.equal(beta.knownTotal, 750);
  assert.equal(beta.unknownCount, 1);
  const summary = T.summarizeTimelinePage(timeline);
  assert.deepEqual(
    { total: summary.total, knownCount: summary.knownCount, unknownCount: summary.unknownCount, requests: summary.requests },
    { total: 1450, knownCount: 5, unknownCount: 2, requests: 7 },
  );
  assert.equal(model.total.values.length, 5, 'one total value per observed bucket, nothing appended');
});

await test('v0.2.13 J: 新词典键 zh/en 对称、槽位一致，宿主回吐裸键时仍走内置词典', async () => {
  const keys = ['chart.totalSeries', 'chart.totalTip', 'chart.totalAria', 'chart.totalPartial', 'chart.modelsHidden'];
  const zh = T.DICTS.zh;
  const en = T.DICTS.en;
  const paramsOf = (text) => [...String(text).matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort().join(',');
  for (const key of keys) {
    assert.equal(typeof zh[key], 'string', 'zh 缺 ' + key);
    assert.ok(zh[key].trim() !== '', 'zh 空值 ' + key);
    assert.equal(typeof en[key], 'string', 'en 缺 ' + key);
    assert.ok(en[key].trim() !== '', 'en 空值 ' + key);
    assert.equal(paramsOf(zh[key]), paramsOf(en[key]), '槽位不一致：' + key);
  }
  assert.equal(paramsOf(zh['chart.totalAria']), 'broken,partial,sum');
  assert.equal(zh['chart.totalAria'].replace('{sum}', '1,450').replace('{partial}', '2').replace('{broken}', '0')
    .includes('本页逐桶'), true);
  // 全字典仍然对称（新增键必须两边都有）。
  assert.deepEqual(Object.keys(zh).sort(), Object.keys(en).sort(), 'zh/en 键集合完全对称');
  // 宿主翻译器坏掉（回吐裸键）时，总量文案仍来自内置词典（语言由 navigator 决定）。
  const broken = T.createTranslator((key) => key);
  assert.equal(broken('chart.totalSeries'), zh['chart.totalSeries']);
  assert.equal(broken('chart.totalPartial', { count: 3 }), '3 个桶含未知上报，总量不完整');
  withNavigator(['en-US', 'en'], () => {
    const english = T.createTranslator((key) => key);
    assert.equal(english('chart.totalSeries'), en['chart.totalSeries']);
    assert.equal(english('chart.totalPartial', { count: 3 }), en['chart.totalPartial'].replace('{count}', '3'));
    assert.equal(english('chart.modelsHidden'), en['chart.modelsHidden']);
  });
});

await test('v0.2.13 J2: 样式表带上总量线/说明/提示三组新规则', async () => {
  const css = String(T.STYLE_TEXT);
  // v0.2.16：总量线那条规则只剩「不吃事件」——线宽特化与图例字重特化都已删除。
  assert.ok(css.includes('.dshmu-total-line{pointer-events:none;}'),
    'the total-line rule keeps only the hit-test exemption (interaction口径不变)');
  assert.ok(!css.includes('.dshmu-total-line{stroke-width'), 'no stroke-width override for the total line');
  assert.ok(!css.includes('.dshmu-legend-total'), 'no legend-entry styling for the total item at all');
  assert.ok(css.includes('.dshmu-total-note'), 'partial qualifier rule');
  assert.ok(css.includes('.dshmu-hidden-hint'), 'models-hidden hint rule');
  // 线宽/端点/拐角因此完全由通用那条决定，与顺序无关。
  assert.ok(css.includes('.dshmu-series-line{fill:none;stroke-width:2;stroke-linejoin:round;stroke-linecap:round;}'),
    'the shared line rule is the only source of line geometry');
});

await test('v0.2.13 边界：单桶页 / 全空桶页 / 全未知页都保持原有空态与形状', async () => {
  const single = makeTimeline('month', [pt('2026-11-01T00:00:00+08:00', [tv('p', 'm', 123, 1)])]);
  const singleView = renderChart(single);
  assert.equal(totalLines(singleView.node).length, 0, 'one bucket cannot draw a line');
  assert.equal(chartPoints(singleView.node).length, 1);
  assert.equal(byClass(singleView.node, 'dshmu-legend-item').length, 2, 'model + total entries');

  // 没有任何序列的桶：总量是确定的 0，但图上没有可画的模型线，保持既有空态优先级。
  const emptyBuckets = makeTimeline('hour', hourPoints({}));
  const emptyView = renderChart(emptyBuckets);
  assert.equal(T.buildTotalSeries(emptyBuckets).values.every((v) => v === 0), true, 'no request = 0 per bucket');
  assert.equal(totalLines(emptyView.node).length, 0, 'no model series → 图例与总量条目都不出现');
  assert.equal(byClass(emptyView.node, 'dshmu-legend-item').length, 0);
  assert.equal(chartSvg(emptyView.node), null);
  assert.ok(textOf(emptyView.node).includes('趋势数值均未知'), '0.2.12 的空态优先级不变');

  // 全部未知：整条总量都是 null（只有被观测的桶才出现在数组里）。
  const unknown = makeTimeline('hour', [
    pt('2026-11-21T10:00:00+08:00', [tv('p', 'm', null, 2, 2), tv('q', 'n', null, 1, 1)]),
    pt('2026-11-21T11:00:00+08:00', [tv('p', 'm', null, 1, 1)]),
  ]);
  const unknownView = renderChart(unknown);
  assert.deepEqual(T.buildTotalSeries(unknown).values, [null, null]);
  assert.equal(T.buildTotalSeries(unknown).unknownCount, 2);
  assert.equal(T.buildTotalSeries(unknown).hasKnown, false);
  assert.equal(totalLines(unknownView.node).length, 0);
  assert.equal(byClass(unknownView.node, 'dshmu-legend-item').length, 2,
    'the two all-unknown model series keep their entries…');
  assert.equal(totalLegendItem(unknownView.node), undefined,
    '…but a total with nothing known never gets a legend entry or a line');
  assert.equal(chartPoints(unknownView.node).length, 0);
  assert.ok(textOf(unknownView.node).includes('趋势数值均未知'));
});

await test('v0.2.13 交互：补出来的 0 不可聚焦、不可命中，也不留幽灵 tooltip', async () => {
  const perHour = {};
  for (let hour = 0; hour < 24; hour++) perHour[hour] = [tv('provider-b', 'model-beta', 1, 1)];
  perHour[1] = [tv('provider-a', 'model-alpha', 100, 1)];
  perHour[12] = [tv('provider-a', 'model-alpha', 500, 1)];
  const timeline = makeTimeline('hour', hourPoints(perHour));
  const view = renderChart(timeline);
  const nodes = byClass(view.node, 'dshmu-point-node');
  const alphaKey = T.seriesKey('provider-a', 'model-alpha');
  const focusable = nodes.filter((g) => g.props['data-dshmu-series'] === alphaKey)
    .map((g) => g.props['data-dshmu-point-index']);
  assert.deepEqual(focusable, [1, 12], 'Tab lands only on the two real points');
  assert.equal(nodes.filter((g) => String(g.props['data-dshmu-value-exact'] || '') === '0').length, 0,
    'no zero-token node was invented for the bridged hours');
  const model = T.buildChartModel(timeline);
  const targets = T.collectPointHitTargets(model, model.series);
  // beta 缺席第 01/12 两小时（那两小时只有 alpha），其余 22 个桶都有真实上报；
  // alpha 只有 2 个已知点。合计 24 个命中点——缺席补的 0 一个都不在内。
  assert.equal(targets.length, 24, 'hit targets = real values only');
  assert.equal(targets.filter((h) => h.seriesKey === alphaKey).length, 2);
  assert.equal(targets.filter((h) => h.seriesKey !== alphaKey).length, 22);
  assert.equal(T.nearestPointAt(targets, model.x[6], yOfZero(model), T.POINT_HIT_RADIUS).seriesKey,
    T.seriesKey('provider-b', 'model-beta'),
    'the bridged zero sits on beta’s own real point, not on a fabricated alpha one');
  const bridged = T.splitSeriesValues(model.series.find((s) => s.key === alphaKey).values)[0];
  assert.equal(bridged.filter((v) => v.synthetic === true).length, 10);
  assert.equal(targets.some((h) => h.seriesKey === alphaKey && h.value === 0), false,
    'alpha contributes no zero target');
});

/* ================================================================== *
 * K. v0.2.15：总量节点与模型点同权
 * ================================================================== */

function kProps(timeline, overrides) {
  return Object.assign({
    timeline,
    tz: 'Asia/Shanghai',
    t: T.createTranslator(undefined),
    requestedPage: null,
  }, overrides || {});
}
/** 带状态的渲染：同一 frame + 同一 props 反复重渲染，才能看到 hover/focus/pin 的结果。 */
function kRender(timeline, overrides) {
  const props = kProps(timeline, overrides);
  const view = renderFrame(T.UsageChart, props);
  return {
    props,
    frame: view.frame,
    node: view.node,
    redraw: () => renderWithFrame(view.frame, T.UsageChart, props).node,
  };
}
/** 带 viewBox 坐标的事件（走最近点裁决）。 */
function kPoint(x, y) {
  return { dshmuX: x, dshmuY: y, preventDefault() {}, stopPropagation() {} };
}
/** 拿不到坐标的事件（真实浏览器里极少数合成事件）：处理函数回退到事件自己所属的点。 */
function kBare() {
  return { preventDefault() {}, stopPropagation() {} };
}
function kKey(key) {
  return { key, preventDefault() {}, stopPropagation() {} };
}
const attrNum = (node, name) => Number(node.props[name]);

await test('v0.2.15 K: 总量节点与模型点同一套构造 —— 三圆、role/tabIndex、精确值属性一个不缺', async () => {
  const timeline = totalFixture();
  const view = kRender(timeline);
  const model = T.buildChartModel(timeline);
  const total = view.node && totalPointNodes(view.node);
  assert.equal(total.length, 4, 'one node per reported known bucket');
  const g = total[0];
  const mg = modelPointNodes(view.node)[0];

  // 身份：只有 data-dshmu-total 与 series 不同。
  assert.equal(g.props['data-dshmu-total'], 'true');
  assert.equal(g.props['data-dshmu-series'], T.TOTAL_SERIES_KEY);
  assert.equal(g.props['data-dshmu-key'], T.TOTAL_SERIES_KEY);
  assert.equal(mg.props['data-dshmu-total'], undefined, 'model points carry no total marker');
  // 同权：role / tabindex / aria 三件套与状态字段完全一致。
  ['role', 'tabIndex', 'aria-pressed', 'data-state', 'aria-label', 'aria-describedby'].forEach((name) => {
    assert.equal(typeof g.props[name], typeof mg.props[name], name + ' present with the same type');
  });
  assert.equal(g.props.role, 'button');
  assert.equal(g.props.tabIndex, 0, 'the total node is Tab-focusable like any other point');
  assert.equal(g.props['aria-pressed'], false);
  assert.equal(g.props['data-state'], 'idle');
  assert.equal(g.props['aria-describedby'], undefined, 'idle: nothing described');
  assert.equal(String(g.props.className).indexOf('dshmu-point-node'), 0, 'shared point class');
  assert.ok(String(g.props.className).includes('dshmu-total-node'), 'plus its own identity class');
  // 数值属性：原始值不分组、展示值三位分组，坐标与折线共用同一个换算。
  assert.equal(g.props['data-dshmu-value'], '150', 'raw value ungrouped');
  assert.equal(g.props['data-dshmu-value-exact'], '150');
  assert.equal(attrNum(g, 'data-dshmu-x'), model.x[0]);
  assert.equal(attrNum(g, 'data-dshmu-y'), T.chartYFor(model, 150), 'same y as the total line vertex');
  // 三圆同形：halo / 可见点 / 热区，顺序一致；差别只有可见点的形状常量。
  const circles = (node) => node.children.filter((c) => c.kind === 'el' && c.tag === 'circle');
  assert.deepEqual(circles(g).map((c) => String(c.props.className)),
    ['dshmu-point-halo dshmu-total-halo', 'dshmu-point dshmu-total-point', 'dshmu-hit dshmu-total-hit'],
    'paint order and class chain identical to a model point, with the total identity appended after each shared class');
  // 共享类必须是**第一个** token：任何按 token 匹配的样式（.dshmu-hit{pointer-events:all} 之类）
  // 照旧命中总量点；而 `className === 'dshmu-hit'` 这种精确等值匹配仍然只数得到普通点。
  ['dshmu-point-halo', 'dshmu-point', 'dshmu-hit'].forEach((cls) => {
    assert.ok(circles(g).some((c) => String(c.props.className).split(/\s+/)[0] === cls), cls + ' stays the primary class');
  });
  assert.equal(byClass(view.node, 'dshmu-total-halo').length, 4, 'the ring halo is addressable on its own');
  assert.equal(byClass(view.node, 'dshmu-total-hit').length, 4, '…and so is the hot zone');
  assert.deepEqual(circles(mg).map((c) => String(c.props.className)),
    ['dshmu-point-halo', 'dshmu-point', 'dshmu-hit']);
  const halo = circles(g)[0];
  const visible = circles(g)[1];
  const hit = circles(g)[2];
  assert.equal(halo.props.r, T.POINT_HALO_RADIUS, 'same halo radius');
  assert.equal(hit.props.r, T.POINT_HIT_RADIUS, 'same 11px hot zone');
  assert.equal(hit.props.pointerEvents, 'all');
  assert.equal(hit.props['data-dshmu-total'], 'true');
  assert.equal(hit.props['data-dshmu-series'], T.TOTAL_SERIES_KEY);
  // v0.2.16：可见点与模型点**逐字同构** —— 实心、r=3、无专属描边，颜色就是这条序列自己的色。
  const mvisible = circles(mg)[1];
  assert.equal(visible.props.r, T.POINT_RADIUS, '0.2.16: a normal 3px dot, no size tier of its own');
  assert.equal(visible.props.r, mvisible.props.r, '…the very same radius a model dot gets');
  assert.equal(visible.props.r, T.TOTAL_POINT_RADIUS, '…and the contract alias names that same number');
  assert.equal(visible.props.fill, model.total.color, 'solid, painted with the regular palette colour');
  assert.ok(T.SERIES_COLORS.includes(visible.props.fill), '…which is a palette entry, not a theme neutral');
  assert.equal(visible.props.stroke, undefined, 'no total-specific stroke: the shared .dshmu-point rule owns the outline');
  assert.equal(visible.props.strokeWidth, undefined, '…and no total-specific stroke width either');
  assert.equal(mvisible.props.stroke, undefined, 'model dots never had one — parity, not a new shape');
  assert.equal(T.TOTAL_POINT_RADIUS, T.POINT_RADIUS, 'TOTAL_POINT_RADIUS is an alias, not a third size');
  assert.equal(T.UI_CONTRACT.radius.total, T.UI_CONTRACT.radius.visible, '…also in the exported contract');
  assert.equal(textOf(visible.children.find((c) => c.tag === 'title')).includes('150'), true, 'svg <title> like models');
  // 五个交互入口一个不少（同一条流程，不是另一套）。
  ['onClick', 'onPointerEnter', 'onFocus', 'onBlur', 'onKeyDown'].forEach((name) => {
    assert.equal(typeof g.props[name], 'function', name + ' wired on the total node');
  });
});

await test('v0.2.15 K2: 真实 0 可交互，无上报的补零不是可查询节点（线照旧走过去）', async () => {
  // b0 报了 0（有上报、已知和为 0）= 真实 0；b2 一条上报都没有 = 只是走线的 0。
  const timeline = makeTimeline('day', [
    pt('2026-11-17T00:00:00+08:00', [tv('p', 'm', 0, 1)]),
    pt('2026-11-18T00:00:00+08:00', [tv('p', 'm', 5000, 1)]),
    pt('2026-11-19T00:00:00+08:00', []),
    pt('2026-11-20T00:00:00+08:00', [tv('p', 'm', null, 2, 2)]),
  ]);
  const total = T.buildTotalSeries(timeline);
  assert.deepEqual(total.values, [0, 5000, 0, null], 'numeric caliber untouched since 0.2.13');
  // b3 只有一条「未知」上报：reported 为真（确实有请求），但数值是 null ⇒ 仍然不是节点。
  assert.deepEqual(total.reported, [true, true, false, true], 'observed marker distinguishes 报了的 0 与 没请求');
  assert.equal(T.totalBucketIsNode(total, 0), true, 'a reported zero is a real, queryable value');
  assert.equal(T.totalBucketIsNode(total, 2), false, 'a no-request zero is not a node');
  assert.equal(T.totalBucketIsNode(total, 3), false, 'and an all-unknown bucket never was one');

  const view = kRender(timeline);
  const nodes = totalPointNodes(view.node);
  assert.deepEqual(nodes.map((g) => g.props['data-dshmu-point-index']), [0, 1]);
  assert.deepEqual(nodes.map((g) => g.props['data-dshmu-value']), ['0', '5000']);
  assert.equal(nodes[0].props['data-dshmu-value-exact'], '0');
  assert.equal(nodes[0].props.tabIndex, 0, 'the real zero is focusable');
  assert.equal(totalHits(view.node).length, 2, 'and hittable');
  const model = T.buildChartModel(timeline);
  const targets = T.collectPointHitTargets(model, model.series, model.total);
  assert.deepEqual(targets.filter((h) => h.seriesKey === T.TOTAL_SERIES_KEY).map((h) => h.index), [0, 1]);
  assert.equal(targets.some((h) => h.seriesKey === T.TOTAL_SERIES_KEY && h.index === 2), false,
    'the unreported zero never enters the hit list');
  // 线本身不变：0 仍然是折线上的一个顶点，24 桶页贴底走线是 0.2.13 的事实。
  const d = totalLines(view.node)[0].props.d;
  assert.equal(parsePath(d).map((v) => v.x).join(','), [model.x[0], model.x[1], model.x[2]].join(','),
    'the line still runs through the no-request zero (3 vertices, 2 nodes)');
  assert.equal(parsePath(d).length, 3);
  // 真实 0 点开就是 0 tokens，不是 unknown、也不是空提示。
  nodes[0].props.onFocus();
  const focused = view.redraw();
  const tip = tooltipNode(focused);
  assert.ok(tip, 'hover/focus on a reported zero opens the tooltip');
  assert.equal(tip.props['data-dshmu-total'], 'true');
  assert.equal(tooltipValue(focused), '0 tokens');
  assert.equal(tip.props['data-dshmu-value-exact'], '0');
  assert.equal(byClass(tip, 'dshmu-tooltip-note').length, 0, 'no unknown-hint for a clean bucket');
});

await test('v0.2.15 K3: 只有一个总量点且与模型点精确重叠时，Tab/Enter 独立选中总量、普通点不丢', async () => {
  // 用户最初的那句话：「周一只有一个日节点」——一页一桶、一个模型，总量点与模型点完全重合。
  const timeline = makeTimeline('week', [pt('2026-11-16T00:00:00+08:00', [tv('provider-a', 'model-alpha', 42000, 3)])]);
  const view = kRender(timeline);
  const key = T.seriesKey('provider-a', 'model-alpha');
  const all = pointNodesAll(view.node);
  assert.equal(all.length, 2, 'one model point + one total point, both real nodes');
  const mg = modelPointNodes(view.node)[0];
  const tg = totalPointNodes(view.node)[0];
  assert.equal(all.indexOf(tg) > all.indexOf(mg), true, 'the total comes last in Tab order');
  assert.equal(tg.props['data-dshmu-x'], mg.props['data-dshmu-x'], 'identical x');
  assert.equal(tg.props['data-dshmu-y'], mg.props['data-dshmu-y'], 'identical y: a single model IS the total');
  assert.equal(totalLines(view.node).length, 0, 'one bucket cannot draw a line — and that is exactly when the node matters');

  // 键盘：Tab 到总量点 → Enter 固定。
  tg.props.onFocus();
  let node = view.redraw();
  assert.equal(tooltipNode(node).props['data-state'], 'focused');
  assert.equal(tooltipNode(node).props['data-dshmu-total'], 'true');
  const focusedTotal = totalPointNodes(node)[0];
  assert.equal(focusedTotal.props['aria-describedby'], T.TOOLTIP_ID);
  assert.equal(modelPointNodes(node)[0].props['data-state'], 'idle', 'the model point is not dragged along');
  const enter = kKey('Enter');
  focusedTotal.props.onKeyDown(enter);
  node = view.redraw();
  let pinned = totalPointNodes(node)[0];
  assert.equal(pinned.props['data-state'], 'pinned', 'Enter pins the total point');
  assert.equal(pinned.props['aria-pressed'], true);
  assert.ok(String(pinned.props.className).includes('is-pinned'));
  assert.equal(tooltipNode(node).props['data-state'], 'pinned');
  assert.equal(tooltipValue(node), '42,000 tokens', 'exact grouped value, not 42K');
  assert.equal(modelPointNodes(node)[0].props['aria-pressed'], false, 'the ordinary point is still its own control');
  // Esc 取消（同一套键盘语义）。
  totalPointNodes(node)[0].props.onKeyDown(kKey('Escape'));
  node = view.redraw();
  assert.equal(tooltipNode(node), null, 'Escape clears the pinned total');
  assert.equal(totalPointNodes(node)[0].props['data-state'], 'idle');

  // 鼠标：坐标完全重合时最近裁决先给普通点 —— 总量点不吞掉它。
  const x = attrNum(mg, 'data-dshmu-x');
  const y = attrNum(mg, 'data-dshmu-y');
  chartSvg(node).props.onClick(kPoint(x, y));
  node = view.redraw();
  assert.equal(tooltipNode(node).props['data-dshmu-series'], key,
    'an exact tie at a coincident point still selects the ordinary model point');
  assert.equal(tooltipNode(node).props['data-dshmu-total'], undefined);
  assert.equal(modelPointNodes(node)[0].props['aria-pressed'], true);
  assert.equal(totalPointNodes(node)[0].props['aria-pressed'], false);

  // 而总量点自己的热区被点中、又拿不到可裁决坐标时，回退就是它本身 —— 两条通道都到得了。
  chartSvg(node).props.onClick(kBare());   // 空白点击：先清掉上面的 pin
  node = view.redraw();
  assert.equal(tooltipNode(node), null, 'blank/coordinate-less click clears the pin');
  totalPointNodes(node)[0].props.onClick(kBare());
  node = view.redraw();
  assert.equal(tooltipNode(node).props['data-dshmu-total'], 'true', 'the total is reachable by its own click');
  assert.equal(tooltipValue(node), '42,000 tokens');
  assert.equal(modelPointNodes(node)[0].props['data-state'], 'idle', '…without stealing the model point state');
});

await test('v0.2.15 K4: 重叠裁决 —— 每个普通点在自己坐标上仍被选中，总量点只在自己的坐标上被选中', async () => {
  const timeline = totalFixture();
  const model = T.buildChartModel(timeline);
  const targets = T.collectPointHitTargets(model, model.series, model.total);
  const keyA = T.seriesKey('provider-a', 'model-alpha');
  const keyB = T.seriesKey('provider-b', 'model-beta');
  const modelTargets = targets.filter((h) => h.seriesKey !== T.TOTAL_SERIES_KEY);
  assert.equal(modelTargets.length, 5, 'A 3 + B 2');
  modelTargets.forEach((target) => {
    const hit = T.nearestPointAt(targets, target.x, target.y, T.POINT_HIT_RADIUS);
    assert.equal(hit.seriesKey, target.seriesKey, 'bucket ' + target.index + ' keeps its own model point');
    assert.equal(hit.index, target.index);
    assert.notEqual(hit.seriesKey, T.TOTAL_SERIES_KEY, 'the total never swallows an ordinary point');
  });
  // 桶 2：beta 700 与总量 700 完全重合（alpha 在那一桶是未知）⇒ 等距先普通点。
  const atCoincident = T.nearestPointAt(targets, model.x[2], T.chartYFor(model, 700), T.POINT_HIT_RADIUS);
  assert.equal(atCoincident.seriesKey, keyB, 'exact overlap resolves to the model point');
  // 桶 0：总量 150 在 alpha 100 / beta 50 之上，自己的坐标离自己最近 ⇒ 选总量。
  const atTotal = T.nearestPointAt(targets, model.x[0], T.chartYFor(model, 150), T.POINT_HIT_RADIUS);
  assert.equal(atTotal.seriesKey, T.TOTAL_SERIES_KEY, 'the total point is chosen where it is the nearest one');
  assert.equal(atTotal.value, 150);
  // 半径之外不算命中（不给总量开后门）。
  assert.equal(T.nearestPointAt(targets, model.x[0], T.chartYFor(model, 150) - 40, T.POINT_HIT_RADIUS), null);
  // 组件层同样如此：hover 总量点的坐标 → tooltip 是总量；hover alpha → 是 alpha。
  const view = kRender(timeline);
  const tg = totalPointNodes(view.node)[0];
  const ag = modelPointNodes(view.node).find((g) => g.props['data-dshmu-series'] === keyA);
  chartSvg(view.node).props.onPointerMove(kPoint(attrNum(tg, 'data-dshmu-x'), attrNum(tg, 'data-dshmu-y')));
  let node = view.redraw();
  assert.equal(tooltipNode(node).props['data-dshmu-series'], T.TOTAL_SERIES_KEY);
  assert.equal(totalPointNodes(node)[0].props['data-state'], 'hover');
  chartSvg(node).props.onPointerMove(kPoint(attrNum(ag, 'data-dshmu-x'), attrNum(ag, 'data-dshmu-y')));
  node = view.redraw();
  assert.equal(tooltipNode(node).props['data-dshmu-series'], keyA, 'pointer over a model point reads that model');
  assert.equal(stateOfTotal(node), 'idle', 'and the total node falls back to idle');
});

function stateOfTotal(node) {
  const g = totalPointNodes(node)[0];
  return g ? g.props['data-state'] : null;
}

await test('v0.2.15 K5: 翻页 / 图例开关（含总量自己那条）对总量点同样清幽灵，隐藏后不可命中也不可聚焦', async () => {
  const timeline = totalFixture();
  const view = kRender(timeline);
  const keyA = T.seriesKey('provider-a', 'model-alpha');
  // 先固定一个含未知的总量点（bucket 2 = 700，partial）。
  let node = view.node;
  totalPointNodes(node)[2].props.onFocus();
  node = view.redraw();
  totalPointNodes(node)[2].props.onKeyDown(kKey('Enter'));
  node = view.redraw();
  assert.equal(tooltipNode(node).props['data-dshmu-total'], 'true');
  assert.equal(tooltipNode(node).props['data-dshmu-point-index'], 2);
  assert.equal(tooltipNode(node).props['data-dshmu-total-partial'], 'true', 'that bucket carries the unknown hint');

  // 关掉总量图例：点、热区、可聚焦元素、tooltip 一起消失，且不留旧引用。
  totalLegendItem(node).props.onClick();
  node = view.redraw();
  assert.equal(totalPointNodes(node).length, 0, 'a hidden total has no nodes at all');
  assert.equal(totalHits(node).length, 0, '…no hot zones');
  assert.equal(tooltipNode(node), null, '…and no ghost tooltip');
  assert.equal(modelPointNodes(node).length, 5, 'hiding the total leaves every model point in place');
  assert.equal(T.collectPointHitTargets(T.buildChartModel(timeline),
    T.buildChartModel(timeline).series, null).filter((h) => h.seriesKey === T.TOTAL_SERIES_KEY).length, 0,
  'the hit list without a visible total is model-only again');
  // 再打开：不复活。
  totalLegendItem(node).props.onClick();
  node = view.redraw();
  assert.equal(tooltipNode(node), null, 'switching the total back on does not resurrect the pin');
  assert.equal(totalPointNodes(node).length, 4);

  // 换一个 timeline 对象（翻页就是换对象）：旧 pin 认不出来，直接丢。
  totalPointNodes(node)[0].props.onKeyDown(kKey('Enter'));
  node = view.redraw();
  assert.equal(tooltipNode(node).props['data-dshmu-total'], 'true', 'pinned again before the page changes');
  const nextPage = kRender(makeTimeline('day', [
    pt('2026-11-24T00:00:00+08:00', [tv('provider-a', 'model-alpha', 9, 1)]),
  ]), { hidden: {} });
  assert.equal(tooltipNode(nextPage.node), null, 'a fresh timeline drops the stale total pin');
  // 切换任意图例（这里是模型条目）也照旧丢弃所有交互态。
  const toggleView = kRender(timeline);
  totalPointNodes(toggleView.node)[0].props.onFocus();
  const pinnedNode = toggleView.redraw();
  assert.equal(tooltipNode(pinnedNode).props['data-dshmu-total'], 'true');
  byClass(pinnedNode, 'dshmu-legend-item')
    .find((item) => item.props['data-dshmu-total'] !== 'true' && textOf(item).includes('provider-a'))
    .props.onClick();
  const afterToggle = toggleView.redraw();
  assert.equal(tooltipNode(afterToggle), null, 'legend toggling discards interaction state for the total too');

  // 文档级 Esc 兜底：焦点不在图内也能取消。
  const esc = kRender(timeline);
  totalPointNodes(esc.node)[0].props.onKeyDown(kKey('Enter'));
  const pinnedEsc = esc.redraw();
  assert.equal(tooltipNode(pinnedEsc) && tooltipNode(pinnedEsc).props['data-state'], 'pinned');
  chartSvg(pinnedEsc).props.onKeyDown(kKey('Escape'));
  assert.equal(tooltipNode(esc.redraw()), null, 'section-level Escape clears a pinned total');
});

await test('v0.2.15 K6: 总量点文案 zh/en 同名同形，含未知的桶多一句下界提示；样式表带上环与提示两条规则', async () => {
  const point = { start: '2026-11-17T00:00:00+08:00', values: [] };
  const zh = T.createTranslator(undefined);
  const clean = T.totalPointTooltipText(point, 12345678, false, 'day', zh, 'Asia/Shanghai');
  const dirty = T.totalPointTooltipText(point, 700, true, 'day', zh, 'Asia/Shanghai');
  const modelText = T.pointTooltipText(
    { key: 'k', provider: 'provider-a', model: 'model-alpha', color: '#000', values: [], knownTotal: 0, unknownCount: 0, requests: 0 },
    point, 12345678, 'day', zh, 'Asia/Shanghai',
  );
  assert.ok(clean.includes(T.DICTS.zh['chart.totalSeries']), 'same leading name as the legend entry');
  assert.ok(clean.includes('12,345,678 tokens'), 'same grouped exact value: ' + clean);
  assert.equal(clean, T.DICTS.zh['chart.totalSeries'] + ' · '
    + T.formatTickTitle(point.start, 'day', 'Asia/Shanghai') + ' · ' + '12,345,678 tokens',
  'same bucket label as the axis, same separator chain: ' + clean);
  assert.equal(/12345678/.test(clean), false, 'no bare integer in the tooltip');
  // 骨架与模型点逐字同形（除了名字）。
  assert.equal(clean.replace(T.DICTS.zh['chart.totalSeries'], 'provider-a · model-alpha'), modelText,
    'the total tooltip is the model tooltip with a different subject');
  assert.ok(dirty.endsWith(T.DICTS.zh['chart.totalPointPartial']), 'partial bucket ends with the lower-bound hint');
  assert.equal(dirty.includes('700 tokens'), true);
  // 词典键 zh/en 对称、没有占位符漂移；宿主回吐裸键时仍走内置词典。
  assert.equal(typeof T.DICTS.en['chart.totalPointPartial'], 'string');
  assert.equal(/\{\w+\}/.test(T.DICTS.zh['chart.totalPointPartial']), false);
  assert.equal(/\{\w+\}/.test(T.DICTS.en['chart.totalPointPartial']), false);
  assert.equal(T.createTranslator((key) => key)('chart.totalPointPartial'), T.DICTS.zh['chart.totalPointPartial']);
  withNavigator(['en-US', 'en'], () => {
    const en = T.createTranslator(undefined);
    const english = T.totalPointTooltipText(point, 700, true, 'day', en, 'Asia/Shanghai');
    assert.ok(english.includes(T.DICTS.en['chart.totalSeries']), 'en subject: ' + english);
    assert.ok(english.endsWith(T.DICTS.en['chart.totalPointPartial']), 'en hint appended the same way');
    assert.ok(english.includes('700 tokens'));
    assert.equal(T.resolvePointTarget({ seriesKey: T.TOTAL_SERIES_KEY, index: 0, timeline: totalFixture() }, {
      timeline: totalFixture(),
      visibleSeries: [],
      total: T.buildTotalSeries(totalFixture()),
      totalVisible: true,
      t: en,
      tz: 'Asia/Shanghai',
    }) === null, true, 'a stale ref whose timeline is a different object never resolves — zh or en');
  });

  const css = String(T.STYLE_TEXT);
  // v0.2.16：空心环那整条规则删除；类名仍在 DOM 上，但样式表里不再引用它 —— 纯身份钩子。
  assert.ok(!css.includes('.dshmu-total-point{'), 'the hollow-ring rule is gone entirely');
  assert.ok(!css.includes('.dshmu-total-node{') && !css.includes('.dshmu-total-halo{')
    && !css.includes('.dshmu-total-hit{'), 'identity classes carry no styling of their own');
  assert.ok(css.includes('.dshmu-point{stroke:var(--dsw-alias-bg-layer-1,#fff);stroke-width:1.5;pointer-events:none;}'),
    'one shared point rule styles both kinds');
  assert.ok(css.includes('.dshmu-point-node.is-hover .dshmu-point,.dshmu-point-node.is-pinned .dshmu-point{stroke-width:2.5;}'),
    'hover/pinned emphasis is written once and therefore applies to the total point too');
  assert.ok(css.includes('.dshmu-point-node:focus-visible .dshmu-point{stroke-width:2.5;}'),
    '…and so is the focus-visible one');
  assert.ok(css.includes('.dshmu-tooltip-note{'), 'the partial note has its own rule');
  assert.ok(css.indexOf('.dshmu-tooltip-note{') > css.indexOf('.dshmu-tooltip-value{'),
    'the note reads below the value, never over it');
  assert.equal(T.UI_CONTRACT.totalPoint, '.dshmu-total-point');
  assert.deepEqual(T.UI_CONTRACT.radius, { visible: 3, halo: 7, hit: 11, total: 3 });
});

/* ================================================================== *
 * L. v0.2.16：总量线就是一条普通线（取色 / 稳定性 / 无特化）
 * ================================================================== */

await test('v0.2.16 L1: 总量取色来自常规 12 色板，并尽量避开本页模型已用的色', async () => {
  const timeline = totalFixture();
  const model = T.buildChartModel(timeline);
  const used = model.series.map((s) => s.color);
  assert.ok(used.length >= 2, 'fixture has two model series');
  assert.ok(T.SERIES_COLORS.includes(model.total.color), 'the total colour is a palette entry, nothing bespoke');
  assert.equal(used.includes(model.total.color), false,
    `it steps aside from a colour a model line already wears: used=${JSON.stringify(used)} total=${model.total.color}`);
  // 稳定：同一个 key 任何时候同一个起点；与序列出现顺序无关。
  assert.equal(T.totalSeriesColor(), T.totalSeriesColor(), 'stable across calls');
  assert.equal(T.totalSeriesColor(used), T.totalSeriesColor(used.slice().reverse()),
    'de-conflicting does not depend on the order the series arrived in');
  // 12 色全被占满 ⇒ 无色可让，退回稳定起点，绝不返回色板外的东西、也不抛错。
  const allTaken = T.SERIES_COLORS.slice();
  assert.ok(T.SERIES_COLORS.includes(T.totalSeriesColor(allTaken)), 'saturated palette still yields a palette colour');
  assert.equal(T.totalSeriesColor([]), T.totalSeriesColor(), 'an empty "used" list is the same as none');
  // buildTotalSeries 单独调用（无序列上下文）也必须拿到色板内的色。
  assert.ok(T.SERIES_COLORS.includes(T.buildTotalSeries(timeline).color),
    'buildTotalSeries alone still colours from the palette');
});

await test('v0.2.16 L2: 图例隐藏不改变总量的色，线/点/光环/色块共用同一个色', async () => {
  const timeline = totalFixture();
  const model = T.buildChartModel(timeline);
  const keys = model.series.map((s) => s.key);
  const plain = kRender(timeline);
  const hiddenAll = kRender(timeline, { hidden: keys.reduce((acc, key) => Object.assign(acc, { [key]: true }), {}) });
  const plainLine = totalLines(plain.node)[0];
  const hiddenLine = totalLines(hiddenAll.node)[0];
  assert.ok(plainLine && hiddenLine, 'hiding every model keeps the total line on the canvas');
  assert.equal(hiddenLine.props.stroke, plainLine.props.stroke, '…with the exact same colour');
  assert.equal(plainLine.props.stroke, model.total.color);
  const oneHidden = kRender(timeline, { hidden: { [keys[0]]: true } });
  assert.equal(totalLines(oneHidden.node)[0].props.stroke, model.total.color,
    'hiding a single model never re-picks the colour either');
  // 同一个色贯穿：折线、可见点、光环、图例色块。
  const node = totalPointNodes(plain.node)[0];
  const circles = (n) => n.children.filter((c) => c.kind === 'el' && c.tag === 'circle');
  const swatch = byClass(totalLegendItem(plain.node), 'dshmu-swatch')[0];
  assert.equal(circles(node)[0].props.fill, model.total.color, 'halo');
  assert.equal(circles(node)[1].props.fill, model.total.color, 'visible dot');
  assert.equal(swatch.props.style.background, model.total.color, 'legend swatch');
  assert.equal(swatch.props.style.color, model.total.color, '…and its currentColor twin');
  // 图例那条比普通项没有任何字重/填色特化：DOM 上只有身份类，样式表里不引用它（见 J2/K6）。
  assert.ok(String(totalLegendItem(plain.node).props.className).includes('dshmu-legend-item'),
    'the total legend item is still an ordinary legend item');
  assert.ok(!String(T.STYLE_TEXT).includes('dshmu-legend-total'), 'with no rule keyed off its identity class');
});

await test('v0.2.16 L3: 只去视觉特化 —— 数值/断开/真实 0/碰撞/无障碍一字不动', async () => {
  const timeline = totalFixture();
  const model = T.buildChartModel(timeline);
  assert.deepEqual(model.total.values, [150, 200, 700, 0, 400], 'summing口径 unchanged by the colour change');
  assert.equal(model.total.partialCount, 2);
  assert.equal(model.total.unknownCount, 0);
  // 无上报的空桶（b3）依然只是走线上的 0：不是节点、不进热区。
  assert.equal(T.totalBucketIsNode(model.total, 3), false, 'the no-report zero bucket stays a vertex');
  assert.equal(T.totalBucketIsNode(model.total, 0), true, 'a reported bucket is a node');
  const view = kRender(timeline);
  assert.equal(totalPointNodes(view.node).length, 4);
  assert.equal(totalHits(view.node).length, 4);
  // 碰撞裁决：等距仍然先普通点。
  const overlap = T.collectPointHitTargets(model, model.series, model.total);
  const totalTargets = overlap.filter((x) => x.seriesKey === T.TOTAL_SERIES_KEY);
  const modelTargets = overlap.filter((x) => x.seriesKey !== T.TOTAL_SERIES_KEY);
  assert.ok(totalTargets.length > 0 && modelTargets.length > 0, 'both kinds are in the hit list');
  const shared = totalTargets.find((tt) => modelTargets.some((mt) => mt.x === tt.x && mt.y === tt.y));
  assert.ok(shared, 'the fixture must contain a bucket where the total point sits exactly on a model point');
  assert.notEqual(T.nearestPointAt(overlap, shared.x, shared.y, T.UI_CONTRACT.radius.hit).seriesKey,
    T.TOTAL_SERIES_KEY, 'an exact tie still resolves to the model point, not the total');
  // 身份钩子一个没删。
  assert.equal(overlap.length, modelTargets.length + totalTargets.length);
  assert.equal(T.isTotalSeriesKey(T.TOTAL_SERIES_KEY), true);
  assert.equal(T.UI_CONTRACT.totalPoint, '.dshmu-total-point');
  assert.equal(totalLines(view.node)[0].props['data-dshmu-total'], 'true');
  assert.ok(String(totalPointNodes(view.node)[0].props.className).includes('dshmu-total-node'));
  assert.equal(byClass(view.node, 'dshmu-total-halo').length, 4, 'halo hook still selectable');
  assert.equal(byClass(view.node, 'dshmu-total-hit').length, 4, 'hit hook still selectable');
});

await test('v0.2.16 L4: 样式表里总量序列只剩一条非视觉规则（规则级不变量，挡得住未来偷偷加回特化）', async () => {
  /*
   * 为什么要有这一条：J2/K6 只能逐个否定「我记得的那条旧规则」，改天有人新写一支
   * `.dshmu-total-point{stroke-width:3}` 之类，字面量断言全都不会响。这里改成**枚举式**断言：
   * 把样式表按 `选择器{声明}` 拆开，凡选择器命中总量序列的身份类，就必须在白名单里。
   * 也顺带避开两种 grep 坑（v0.2.16 交接里记过）：
   *   · 源码注释里写着「此规则已删除」，裸 grep 会误判成「还在」→ 我们读的是 STYLE_TEXT 的**值**，
   *     数组字面量之间的注释根本进不了这个字符串；
   *   · `.dshmu-total-point` 同时是画点的 className 字符串 → 只匹配带 `{` 的规则体才算规则。
   */
  const seriesIdentity = /dshmu-(total-line|total-point|total-node|total-halo|total-hit|legend-total)/;
  const totalSeriesRules = [...String(T.STYLE_TEXT).matchAll(/([^{}\n]+)\{([^{}]*)\}/g)]
    .map((m) => ({
      selector: m[1].trim(),
      declarations: m[2].split(';').map((d) => d.trim()).filter(Boolean),
    }))
    .filter((rule) => seriesIdentity.test(rule.selector));
  // 唯一允许的一条，且只声明「线不吃事件」这条交互口径 —— 不含任何颜色、尺寸、形状、字重。
  assert.deepEqual(totalSeriesRules, [{ selector: '.dshmu-total-line', declarations: ['pointer-events:none'] }],
    'the total series owns exactly one style rule and it is not a visual one: '
    + JSON.stringify(totalSeriesRules));
  // 反向保护：总量序列降级**不许顺手删掉**这三个同前缀但不是这条线的东西（KPI 数字 / 下界说明 / 表格合计行）。
  const css = String(T.STYLE_TEXT);
  assert.ok(css.includes('.dshmu-chart-total{'), 'chart header KPI number keeps its own rule');
  assert.ok(css.includes('.dshmu-total-note{'), 'the "known lower bound" note keeps its own rule');
  assert.ok(css.includes('.dshmu-total td{'), 'the table footer row keeps its own rule');
});

/* ---------------- 汇总 ---------------- */

console.log('');
if (failures.length) {
  console.log(failures.length + '/' + count + ' chart-lane checks FAILED:');
  failures.forEach((name) => console.log('  - ' + name));
  process.exit(1);
}
console.log('all ' + count + ' chart-lane checks passed');
