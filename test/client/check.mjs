/**
 * dsh-model-usage v0.2.6 — client 侧简明可运行检查。
 *
 * 运行：node test/client/check.mjs   （零依赖；需 Node ≥ 22.13 的 stripTypeScriptTypes）
 *
 * 走与装配侧完全相同的装载路径：
 *   1. 读取 src/client/index.ts；
 *   2. node:module.stripTypeScriptTypes 擦除类型（同时校验「可擦除 TS」方言约束）；
 *   3. new Function('require','module','exports', …) 以 CJS 工厂体求值（同构建的
 *      window.__ModuleLoader__ 包装形态），react 以 test/client/react-stub.cjs 顶替。
 *
 * 覆盖：模块形态、词典、归一化/排序、十进制 K/M/B/T 与精确倍率、
 * 图表 1/2/3/24 与 25 分页、固定图框、多 provider 稳定配色/图例开关、
 * 精确 tooltip、空/未知/断线、分页时表不变、时区/DST 边界、自动刷新、
 * 数据源竞态与卸载清理、apply 注册契约（两槽位、order=20、样式幂等）。
 * v0.2.1 新增：formatExactGrouped 三位逗号（图/表/总/y 轴）、透明热区 > 可见点、
 * hover/focus/click/pin、同点/空白/Esc 取消、Enter/Space、Tab 顺序、
 * 分页/图例/timeline 换对象清幽灵、重叠点最近裁决、letterbox 坐标映射。
 * v0.2.4 改写：顶部历史条删除（标签行只剩四个标签）；日/周页脚一行 =
 * 上一天/下一天（上一周/下一周）＋仅 pageCount>1 时出现的真图表翻页＋行尾唯一
 * <input type=date>；无徽标/可见日期文字/区间说明/今天按钮；next 到当前段禁用、
 * prev 按 enabledAt 下界禁用（未知则保持可用）；空账本与 busy 下控件只禁用不消失；
 * total/month 页脚保持 0.2.2 原样；宿主翻译器回吐裸键（含 ns. 前缀/undefined/空串/抛错）
 * 时全部文案与 aria 仍走内置词典；带 mock fetch 的真实用户路径（箭头/日期框改图表+表格）。
 * v0.2.5 新增：.dshmu-shell 是页面唯一的竖向滚动容器、.dshmu-page 在主面板里居中，
 * 表格横向滚动与容器/媒体断点保持原样。
 * v0.2.6 新增（本机新版检查，只加不改）：
 *   · GET /api/dsh-model-usage/local-update/latest 的形状（GET、无请求体、accept json）、
 *     Host 权威的 {update:null|{path,spec,name,version}} 解析、严格字段校验与状态码映射；
 *   · 触发点只有首屏打开、显式刷新（与统计请求并行、互不等待）、面板「还没查过」补一次，
 *     外加面板上的显式按钮；在途合流 + 节流窗口 + 零定时器 ⇒ 绝不轮询；
 *   · 只在「从未手动编辑路径」且不在预览/确认/安装流程时填默认路径；手动路径、
 *     已有预览、已填路径在 null/失败/更新结果下都不被覆盖；采纳检查值是显式按钮；
 *   · 检查错误只进 check 通道（.dshmu-update-latest / -block，role=status 非 alert），
 *     与统计错误区、预览/安装错误互不串台；卸载/迟到结果全部丢弃；
 *   · 检查成功后仍需手动「检查」→ 预览 → 显式确认才走官方 RPC，永不自动安装；
 *   · 0.2.5 的布局不变量与日期导航不变量在新提示存在时仍然成立，
 *     新词典键 zh/en 对称且宿主回吐裸键时仍然回退内置词典。
 * v0.2.15 追加（总量节点与模型点同权，只加不改口径）：
 *   · 选择器助手拆成 model 与 total 两组 —— `chartPoints` 从此只数**模型**可见点，
 *     0.2.1~0.2.13 那批「普通点」断言语义一字不动；总量点必须显式用 total* 断言。
 *   · 隐藏全部模型后总量点仍在（且是图上唯一还能点/Tab 的东西），关掉总量图例则点、
 *     热区、可聚焦元素一起消失；Tab 顺序里总量点排在所有模型点之后，
 *     聚焦它出同一个 tooltip（2,005 tokens 这种三位分组精确值），blur 即清。
 *   · UI_CONTRACT.radius 带一个 total 键；**v0.2.16 起 total === visible === 3**
 *     （总量点不再有 4.5 这档专属尺寸），同时钉住「模型点半径仍是不变的那 3px」。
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

// 方言护栏：CJS 工厂体，不允许 import/export 语句；只允许 require('react')。
const codeOnly = source
  .replace(/\/\*[\s\S]*?\*\//g, '')
  .replace(/(^|[^:])\/\/[^\n]*/g, '$1');
assert(!/^\s*(import|export)\b/m.test(codeOnly), 'source must not use import/export statements');
{
  const specs = [...codeOnly.matchAll(/require\(\s*['"]([^'"]+)['"]\s*\)/g)].map((m) => m[1]);
  assert(specs.length >= 1 && specs.every((s) => s === 'react'), "only require('react') is allowed");
}
assert(!codeOnly.includes('window.__ModuleLoader__'), 'client source must not reference __ModuleLoader__ itself');

const stripped = stripTypeScriptTypes(source, { mode: 'strip' });

function evaluate(fakeDocument) {
  const prevDocument = globalThis.document;
  const hadPrev = prevDocument !== undefined;
  if (fakeDocument !== undefined) {
    Object.defineProperty(globalThis, 'document', { value: fakeDocument, configurable: true, writable: true });
  }
  try {
    const moduleObj = { exports: {} };
    const fakeRequire = (spec) => {
      if (spec === 'react') return stub;
      throw new Error('unexpected require in client module: ' + spec);
    };
    const factory = new Function('require', 'module', 'exports', stripped + '\n//# sourceURL=src/client/index.ts');
    factory(fakeRequire, moduleObj, moduleObj.exports);
    return moduleObj.exports;
  } finally {
    if (fakeDocument !== undefined) {
      if (hadPrev) Object.defineProperty(globalThis, 'document', { value: prevDocument, configurable: true, writable: true });
      else delete globalThis.document;
    }
  }
}

const mod = evaluate(undefined);
const T = mod.__test;

/* ---------------- 小工具 ---------------- */

// Any check that asserts the built-in zh dictionary must run inside withNavigator(['zh-CN'], …).
// Node's navigator.language follows the machine's LANG/LC_ALL, and dictionaryTranslate re-runs
// detectLang() on every call, so an unpinned zh assertion passes only on a zh machine and fails on
// an en_US / C.UTF-8 CI runner for an environmental reason rather than a code one.
function withNavigator(languages, fn) {
  const desc = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
  const override = { value: { languages, language: languages[0] }, configurable: true, writable: true };
  Object.defineProperty(globalThis, 'navigator', override);
  const restore = () => {
    if (desc) Object.defineProperty(globalThis, 'navigator', desc);
    else delete globalThis.navigator;
  };
  let result;
  try {
    result = fn();
  } catch (error) {
    restore();
    throw error;
  }
  if (result && typeof result.then === 'function') return result.finally(restore);
  restore();
  return result;
}

function fakeDocument(visibilityState) {
  const appended = [];
  const listeners = new Map();
  const doc = {
    appended,
    listeners,
    visibilityState: visibilityState === undefined ? 'visible' : visibilityState,
    documentElement: null,
    head: {
      appendChild(el) {
        appended.push(el);
      },
    },
    createElement(tag) {
      const el = {
        tag,
        id: '',
        attrs: {},
        textContent: '',
        removed: false,
        setAttribute(k, v) {
          el.attrs[k] = v;
        },
        remove() {
          el.removed = true;
          const i = appended.indexOf(el);
          if (i >= 0) appended.splice(i, 1);
        },
      };
      return el;
    },
    getElementById(id) {
      return appended.find((el) => el.id === id) || null;
    },
    addEventListener(name, handler) {
      listeners.set(name, handler);
    },
    removeEventListener(name) {
      listeners.delete(name);
    },
  };
  return doc;
}

const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

/* 渲染：函数组件 → 节点树（支持嵌套函数组件与数组/文本子节点） */
function newFrame(path) {
  return { i: 0, state: {}, memo: {}, memoDeps: {}, effects: [], children: new Map(), path };
}

/**
 * 根渲染：frame 持久化组件状态。子函数组件按 path + key 复用子 frame，
 * 以模拟 React 的 keyed remount（key 变 = 新 state；key 同 = state 保留）。
 */
function renderFrame(component, props) {
  const frame = newFrame('root');
  return { frame, ...renderWithFrame(frame, component, props) };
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

function flattenNodes(node, out, ownerFrame, path) {
  if (node === null || node === undefined || typeof node === 'boolean' || node === '') return out;
  if (Array.isArray(node)) {
    node.forEach((child) => flattenNodes(child, out, ownerFrame, path));
    return out;
  }
  if (typeof node === 'string' || typeof node === 'number') {
    out.push({ kind: 'text', value: String(node) });
    return out;
  }
  if (typeof node.type === 'function') {
    const key = node.props && node.props.key !== undefined ? 'k:' + node.props.key : 'i:' + out.length;
    const childPath = path + '/' + (node.type.name || 'fn') + '[' + key + ']';
    let subFrame = ownerFrame.children.get(childPath);
    if (!subFrame) {
      subFrame = newFrame(childPath);
      ownerFrame.children.set(childPath, subFrame);
    }
    const sub = renderWithFrame(subFrame, node.type, node.props);
    if (sub.node) {
      sub.node.componentName = node.type.name || 'fn';
      sub.node.componentKey = node.props && node.props.key;
      sub.node.componentPath = childPath;
      out.push(sub.node);
    }
    return out;
  }
  const children = flattenNodes(node.props && node.props.children, [], ownerFrame, path + '/' + String(node.type));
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
const byClassIn = (root, cls) => {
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

/* mock fetch */
function mockFetch() {
  const calls = [];
  const fn = (url, init) => {
    const call = { url, init };
    calls.push(call);
    call.promise = new Promise((resolve, reject) => {
      call.resolveWith = (payload) => resolve({ ok: true, status: 200, text: async () => JSON.stringify(payload) });
      call.resolveStatus = (status, body) => resolve({
        ok: status >= 200 && status < 300,
        status,
        text: async () => (body === undefined ? '{}' : body),
      });
      call.resolveText = (text) => resolve({ ok: true, status: 200, text: async () => text });
      call.rejectWith = (error) => reject(error);
    });
    return call.promise;
  };
  fn.calls = calls;
  return fn;
}

const PAYLOAD_TOTAL = {
  period: 'total',
  tz: 'Asia/Shanghai',
  enabledAt: '2026-11-20T08:00:00+08:00',
  generatedAt: '2026-11-21T10:00:00+08:00',
  totals: {
    requests: 120, unknownRequests: 5, uncachedInputTokens: 12345,
    cacheReadTokens: 67890, cacheWriteTokens: 2345, outputTokens: 45678, totalTokens: 178258,
  },
  rows: [
    { provider: 'provider-b', model: 'model-beta', requests: 20, unknownRequests: 0, uncachedInputTokens: null, cacheReadTokens: null, cacheWriteTokens: null, outputTokens: null, totalTokens: null },
    { provider: 'provider-a', model: 'model-alpha', requests: 100, unknownRequests: 5, uncachedInputTokens: 10000, cacheReadTokens: 60000, cacheWriteTokens: 2000, outputTokens: 40000, totalTokens: 112000 },
  ],
};
const PAYLOAD_DAY = {
  period: 'day',
  tz: 'Asia/Shanghai',
  enabledAt: '2026-11-20T08:00:00+08:00',
  generatedAt: '2026-11-21T10:05:00+08:00',
  totals: { requests: 7, unknownRequests: 0, uncachedInputTokens: 700, cacheReadTokens: 800, cacheWriteTokens: 90, outputTokens: 1000, totalTokens: 2590 },
  rows: [
    { provider: 'provider-a', model: 'model-alpha', requests: 7, unknownRequests: 0, uncachedInputTokens: 700, cacheReadTokens: 800, cacheWriteTokens: 90, outputTokens: 1000, totalTokens: 2590 },
  ],
};

/* ---------------- 图表 fixture ---------------- */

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
function payloadWithTimeline(timeline, overrides) {
  return Object.assign({}, PAYLOAD_TOTAL, overrides || {}, { timeline });
}
function readySnapshot(payload, period, page, date) {
  return {
    period: period === undefined ? 'total' : period,
    page: page === undefined ? null : page,
    date: date === undefined ? null : date,
    view: { kind: 'ready', data: T.normalizeSummary(payload, period || 'total'), at: 0 },
  };
}
function fakeSource(snapshot) {
  const calls = [];
  return {
    calls,
    getSnapshot: () => snapshot,
    subscribe: () => () => undefined,
    getPeriod: () => snapshot.period,
    getPage: () => snapshot.page,
    getDate: () => (snapshot.date === undefined ? null : snapshot.date),
    ensureLoaded() {},
    setPeriod(period) { calls.push({ kind: 'period', value: period }); },
    setPage(page) { calls.push({ kind: 'page', value: page }); },
    setDate(date) { calls.push({ kind: 'date', value: date }); },
    refresh() { calls.push({ kind: 'refresh' }); },
    dispose() { calls.push({ kind: 'dispose' }); },
  };
}
function chartSource(timeline, options) {
  const opts = options || {};
  const payload = payloadWithTimeline(timeline, opts.overrides);
  return {
    payload,
    source: fakeSource(readySnapshot(
      payload,
      opts.period || 'total',
      opts.page === undefined ? null : opts.page,
      opts.date === undefined ? null : opts.date,
    )),
  };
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
const chartSvg = (node) => byTag(node, 'svg')[0] || null;
/*
 * v0.2.15：总量点与模型点用同一套类名（`dshmu-point-node` / `dshmu-point` / `dshmu-hit`），
 * 只多一个 `data-dshmu-total="true"` 的身份属性。这里把两组选择器拆开，好让 0.2.1 到
 * 0.2.13 那批「普通点」断言的语义一字不动：`chartPoints` / `modelPointNodes` 仍然只数
 * 模型点，总量点必须显式用 `total*` 版本去断言。
 */
const isTotalNode = (node) => String((node && node.props || {})['data-dshmu-total']) === 'true';
const markerNodes = (node) => byClass(node, 'dshmu-point');
const chartPoints = (node) => markerNodes(node).filter((item) => !isTotalNode(item));
const totalMarkers = (node) => markerNodes(node).filter(isTotalNode);
const pointNodes = (node) => byClass(node, 'dshmu-point-node');
const modelPointNodes = (node) => pointNodes(node).filter((item) => !isTotalNode(item));
const totalPointNodes = (node) => pointNodes(node).filter(isTotalNode);
const hitNodes = (node) => byClass(node, 'dshmu-hit');
const modelHits = (node) => hitNodes(node).filter((item) => !isTotalNode(item));
const totalHits = (node) => hitNodes(node).filter(isTotalNode);
const tooltipNode = (node) => byClass(node, 'dshmu-chart-tooltip')[0] || null;
const tooltipValue = (node) => {
  const tip = tooltipNode(node);
  if (!tip) return '';
  const value = byClass(tip, 'dshmu-tooltip-value')[0];
  return value ? textOf(value) : '';
};
const pointNodeFor = (node, seriesKey, index) => pointNodes(node).find((item) =>
  String(item.props['data-dshmu-series']) === String(seriesKey)
  && Number(item.props['data-dshmu-point-index']) === index) || null;
const stateOf = (node) => node && node.props['data-state'];
const seriesOf = (provider, model) => T.seriesKey(provider, model);
function pointerEvent(x, y, extra) {
  const prevented = { count: 0 };
  const stopped = { count: 0 };
  return Object.assign({
    dshmuX: x,
    dshmuY: y,
    clientX: x,
    clientY: y,
    preventDefault() { prevented.count += 1; },
    stopPropagation() { stopped.count += 1; },
    __prevented: prevented,
    __stopped: stopped,
  }, extra || {});
}
function keyEvent(key, extra) {
  const event = pointerEvent(0, 0, extra);
  event.key = key;
  return event;
}
function interactionTimeline() {
  return makeTimeline('day', [
    pt('2026-11-20T00:00:00+08:00', [
      tv('provider-a', 'model-alpha', 1000, 1),
      tv('provider-b', 'model-beta', 1005, 1),
    ]),
    pt('2026-11-21T00:00:00+08:00', [
      tv('provider-a', 'model-alpha', 2000, 2),
      tv('provider-b', 'model-beta', 1990, 2),
    ]),
    pt('2026-11-22T00:00:00+08:00', [
      tv('provider-a', 'model-alpha', 3000, 3),
      tv('provider-b', 'model-beta', 3010, 3),
    ]),
  ]);
}
function chartProps(timeline, overrides) {
  return Object.assign({
    timeline,
    tz: 'Asia/Shanghai',
    t: T.createTranslator(undefined),
    requestedPage: null,
  }, overrides || {});
}
function rerenderChart(frame, props) {
  return renderWithFrame(frame, T.UsageChart, props).node;
}

/* ---------------- 用例 ---------------- */

await test('module shape: inject/apply/exports', async () => {
  assert.deepEqual(mod.inject, ['slots', 'locale']);
  assert.equal(typeof mod.apply, 'function');
  assert.equal(T.PANEL_ID, 'model-usage');
  assert.equal(T.PANEL_ORDER, 20);
  assert.deepEqual(T.PERIODS, ['total', 'month', 'week', 'day']);
  assert.equal(T.PAGE_SIZE, 24);
  assert.equal(T.CHART.width, 720);
  assert.equal(T.CHART.height, 240);
});

await test('dictionaries: zh/en tabs pinned to 总/月/周/日, chart strings present', async () => {
  await withNavigator(['zh-CN', 'en'], async () => {
    const t = T.createTranslator(undefined);
    assert.deepEqual(T.PERIODS.map((p) => t('tab.' + p)), ['总', '月', '周', '日']);
    assert.equal(t('panel.title'), '用量统计');
    assert.equal(t('error.http', { status: 503 }), '服务返回 503');
    assert.equal(t('cell.unknownPart', { count: 3 }), '含未知 3');
    assert.equal(t('chart.page', { page: 2, count: 3 }), '第 2 / 3 页');
    assert.equal(t('no.such.key'), 'no.such.key');
  });
  await withNavigator(['en-US'], async () => {
    const t = T.createTranslator(undefined);
    assert.deepEqual(T.PERIODS.map((p) => t('tab.' + p)), ['总', '月', '周', '日']);
    assert.equal(t('col.total'), 'Total tokens');
    assert.equal(t('note.scopePlain'), 'Only usage recorded after the plugin is enabled is counted; history is not read.');
  });
  await withNavigator(['ja-JP'], async () => {
    const t = T.createTranslator(undefined);
    assert.equal(t('page.title'), 'Model usage'); // 无 ja 词典 → 回退 en
  });
});

await test('translator: uses ctx.locale when available, tolerant of duplicates', async () => {
  const registered = [];
  const ctx = {
    locale: {
      register(ns, dicts) {
        registered.push({ ns, dicts });
        return () => undefined;
      },
      bind(ns) {
        return (key) => 'bound:' + ns + ':' + key;
      },
    },
  };
  const t = T.createTranslator(ctx);
  assert.equal(registered.length, 1);
  assert.equal(registered[0].ns, 'dshModelUsage');
  assert.ok(registered[0].dicts.zh && registered[0].dicts.en);
  assert.equal(t('page.title'), 'bound:dshModelUsage:page.title');
  const ctx2 = {
    locale: {
      register() {
        throw new Error('duplicate');
      },
      bind() {
        return (key) => 'fallback-bound:' + key;
      },
    },
  };
  assert.equal(T.createTranslator(ctx2)('page.title'), 'fallback-bound:page.title');
});

await test('normalizeSummary: unknown stays null, clamps, validates, timeline optional', async () => {
  const normalized = T.normalizeSummary(PAYLOAD_TOTAL, 'total');
  assert.equal(normalized.totals.totalTokens, 178258);
  assert.equal(normalized.rows[0].totalTokens, null); // null 保持未知，不转 0
  assert.equal(normalized.enabledAt, '2026-11-20T08:00:00+08:00');
  assert.equal(normalized.period, 'total');
  assert.equal(normalized.timeline, null); // 缺 timeline：表格仍可看
  assert.deepEqual(
    T.normalizeSummary({ totals: {}, rows: [{ requests: '5' }] }, 'total').rows[0].requests,
    null,
  );
  assert.equal(
    T.normalizeSummary({ totals: {}, rows: [{ requests: NaN, unknownRequests: -1 }] }, 'total').rows[0].unknownRequests,
    null,
  );
  assert.equal(
    T.normalizeSummary({ totals: {}, rows: [{ requests: 3, unknownRequests: 9 }] }, 'total').rows[0].unknownRequests,
    3,
  );
  assert.throws(() => T.normalizeSummary({ rows: [] }, 'total'), /totals/);
  assert.throws(() => T.normalizeSummary({ totals: {} }, 'total'), /rows/);
  assert.throws(() => T.normalizeSummary('nope', 'total'));
  // timeline 损坏不拖垮表格：缺 unit → null
  const broken = T.normalizeSummary({ totals: {}, rows: [], timeline: { page: 1, points: [] } }, 'total');
  assert.equal(broken.timeline, null);
});

await test('normalizeSummary: dated day/week fields are validated, undated adds nulls', async () => {
  const dated = T.normalizeSummary({
    ...PAYLOAD_DAY,
    date: '2026-11-20',
    windowStart: '2026-11-19T16:00:00.000Z',
    windowEnd: '2026-11-20T16:00:00.000Z',
    clipped: false,
  }, 'day');
  assert.equal(dated.date, '2026-11-20');
  assert.equal(dated.windowStart, '2026-11-19T16:00:00.000Z');
  assert.equal(dated.windowEnd, '2026-11-20T16:00:00.000Z');
  assert.equal(dated.clipped, false);

  const invalid = T.normalizeSummary({
    ...PAYLOAD_DAY,
    date: '2026-02-30',
    windowStart: 'not-an-instant',
    windowEnd: 42,
    clipped: 'yes',
  }, 'day');
  assert.equal(invalid.date, null);
  assert.equal(invalid.windowStart, null);
  assert.equal(invalid.windowEnd, null);
  assert.equal(invalid.clipped, null);

  const live = T.normalizeSummary(PAYLOAD_TOTAL, 'total');
  assert.equal(live.date, null);
  assert.equal(live.windowStart, null);
  assert.equal(live.windowEnd, null);
  assert.equal(live.clipped, null);
});

await test('normalizeTimeline: page bounds, 24-point hard cap, null preserved', async () => {
  const points = [];
  for (let i = 0; i < 25; i++) {
    points.push(pt('2026-11-' + String(i + 1).padStart(2, '0') + 'T00:00:00+08:00', [
      tv('provider-a', 'model-alpha', i === 0 ? null : i * 1000),
    ]));
  }
  const timeline = T.normalizeTimeline({ unit: 'day', page: 1, pageCount: 2, pageSize: 24, points });
  assert.equal(timeline.points.length, 24);
  assert.equal(timeline.pageSize, 24);
  assert.equal(timeline.page, 1);
  assert.equal(timeline.pageCount, 2);
  assert.equal(timeline.points[0].values[0].totalTokens, null);
  const clamped = T.normalizeTimeline({ unit: 'hour', page: 9, pageCount: 2, points: [] });
  assert.equal(clamped.page, 9);
  assert.equal(clamped.pageCount, 9);
  assert.equal(T.normalizeTimeline(null), null);
  // 0.2.8：week（total 的按周粒度）与 month-segment（月档四段）都是合法 unit。
  const weekTimeline = T.normalizeTimeline({ unit: 'week', page: 1, pageCount: 1, points: [] });
  assert.equal(weekTimeline.unit, 'week', '0.2.8 接受 unit=week');
  const segmentTimeline = T.normalizeTimeline({
    unit: 'month-segment',
    page: 1,
    pageCount: 1,
    points: [pt('2026-11-22T00:00:00+08:00', [tv('provider-a', 'model-alpha', 5)])],
  });
  assert.equal(segmentTimeline.unit, 'month-segment', '0.2.8 接受 unit=month-segment');
  assert.equal(segmentTimeline.points.length, 1);
  // 真正不认识的 unit 仍然整条 timeline 置 null（表格照常渲染）。
  for (const bogus of ['segment', 'weekly', 'quarter', 'minute', '', 'Month']) {
    assert.equal(T.normalizeTimeline({ unit: bogus, points: [] }), null, '未知 unit ' + bogus);
  }
});

await test('sortRowsByTotalDesc: desc, unknown last, stable tie', async () => {
  const rows = [
    { provider: 'b', model: 'm', totalTokens: 100 },
    { provider: 'z', model: 'm', totalTokens: null },
    { provider: 'a', model: 'm', totalTokens: 300 },
    { provider: 'c', model: 'm2', totalTokens: 300 },
    { provider: 'y', model: 'm', totalTokens: null },
  ];
  const sorted = T.sortRowsByTotalDesc(rows);
  assert.deepEqual(sorted.map((r) => r.provider), ['a', 'c', 'b', 'y', 'z']);
  assert.equal(sorted[0].totalTokens, 300);
});

await test('formatTokenCompact: decimal K/M/B/T, 2 decimals, trim, carry', async () => {
  assert.equal(T.formatTokenCompact(0), '0');
  assert.equal(T.formatTokenCompact(999), '999');
  assert.equal(T.formatTokenCompact(1000), '1K');
  assert.equal(T.formatTokenCompact(1050), '1.05K');
  assert.equal(T.formatTokenCompact(1250), '1.25K');
  assert.equal(T.formatTokenCompact(999999), '1M'); // 999.999K → 进位
  assert.equal(T.formatTokenCompact(1000000), '1M');
  assert.equal(T.formatTokenCompact(1234567), '1.23M');
  assert.equal(T.formatTokenCompact(1500000000), '1.5B');
  assert.equal(T.formatTokenCompact(2500000000000), '2.5T');
  assert.equal(T.formatTokenCompact(null), '');
  assert.equal(T.formatTokenCompact(0.5), '0.5');
  assert.equal(T.formatTokenCompact(1), '1');
  assert.equal(T.formatTokenCompact(999.99), '999.99');
  assert.equal(T.formatTokenCompact(999.999), '1K');
  assert.equal(T.formatExact(178258), '178258');
  assert.equal(T.formatCount(178258), '178,258');
  assert.equal(T.formatCount(1234), '1,234');
});

await test('formatExactGrouped: exact integers with three-digit commas; formatExact/compact unchanged', async () => {
  assert.equal(typeof T.formatExactGrouped, 'function', 'formatExactGrouped must be exported');
  assert.equal(T.formatExactGrouped(0), '0');
  assert.equal(T.formatExactGrouped(7), '7');
  assert.equal(T.formatExactGrouped(999), '999');
  assert.equal(T.formatExactGrouped(1000), '1,000');
  assert.equal(T.formatExactGrouped(1234), '1,234');
  assert.equal(T.formatExactGrouped(178258), '178,258');
  assert.equal(T.formatExactGrouped(1234567), '1,234,567');
  assert.equal(T.formatExactGrouped(333333333), '333,333,333');
  assert.equal(T.formatExactGrouped(-1234567), '-1,234,567');
  assert.equal(T.formatExactGrouped(999999999999), '999,999,999,999');
  assert.equal(T.formatExactGrouped(1234.9), '1,234', 'exact counts are integers; no rounding');
  assert.equal(T.formatExactGrouped(Number.NaN), '');
  assert.equal(T.formatExactGrouped(Infinity), '');

  // 回归：精确整数仍不分组；主显示 K/M/B/T 规则不受影响。
  assert.equal(T.formatExact(1234567), '1234567');
  assert.equal(T.formatExact(333333333), '333333333');
  assert.equal(T.formatTokenCompact(1234567), '1.23M');
  assert.equal(T.formatTokenCompact(333333333), '333.33M');
  assert.equal(T.formatTokenCompact(999999), '1M');
});

await test('formatTimestamp/resolveTimeZone/buildSummaryUrl: chart=1 default, page explicit only', async () => {
  const stamp = T.formatTimestamp('2026-11-21T10:00:00+08:00');
  assert.ok(stamp.includes('2026'), 'formatted time mentions year: ' + stamp);
  assert.equal(T.formatTimestamp('not-a-date'), 'not-a-date');
  assert.equal(T.formatTimestamp(null), '');
  assert.ok(T.resolveTimeZone().length > 0);
  assert.equal(
    T.buildSummaryUrl('/api/dsh-model-usage/summary', 'day', 'Asia/Shanghai'),
    '/api/dsh-model-usage/summary?period=day&tz=Asia%2FShanghai&chart=1',
  );
  assert.equal(
    T.buildSummaryUrl('/api/dsh-model-usage/summary', 'day', 'Asia/Shanghai', 2),
    '/api/dsh-model-usage/summary?period=day&tz=Asia%2FShanghai&chart=1&page=2',
  );
});

await test('civil dates: strict parse, shift, Monday–Sunday week, zone-local today, URL date', async () => {
  assert.deepEqual(T.parseCivilDate('2026-11-23'), { year: 2026, month: 11, day: 23 });
  for (const bad of ['2026-11-31', '2026-02-29', '2026-13-01', '2026-00-10', '2026-1-1', '23-11-2026', '0999-01-01', '10000-01-01', '', null, undefined]) {
    assert.equal(T.parseCivilDate(bad), null, String(bad));
  }
  assert.deepEqual(T.parseCivilDate('2024-02-29'), { year: 2024, month: 2, day: 29 });
  assert.equal(T.formatCivilDate({ year: 2026, month: 1, day: 5 }), '2026-01-05');
  assert.equal(T.shiftCivilDate('2026-12-31', 1), '2027-01-01');
  assert.equal(T.shiftCivilDate('2026-03-01', -1), '2026-02-28');
  assert.equal(T.shiftCivilDate('2024-02-28', 1), '2024-02-29');
  assert.equal(T.shiftCivilDate('2026-11-01', 0), '2026-11-01');

  // Sunday belongs to the Monday six days earlier.
  assert.equal(T.weekStartOf('2026-11-22'), '2026-11-16');
  assert.equal(T.weekStartOf('2026-11-16'), '2026-11-16');
  assert.deepEqual(T.weekRangeOf('2026-11-22'), { start: '2026-11-16', end: '2026-11-22' });

  // “today” follows the requested IANA zone, not the host/UTC date.
  const lateUtc = Date.parse('2026-11-23T00:30:00Z');
  assert.equal(T.todayCivilDate('UTC', lateUtc), '2026-11-23');
  assert.equal(T.todayCivilDate('Asia/Shanghai', lateUtc), '2026-11-23');
  assert.equal(T.todayCivilDate('America/Los_Angeles', lateUtc), '2026-11-22');
  assert.equal(T.todayCivilDate('Asia/Kathmandu', lateUtc), '2026-11-23');

  assert.deepEqual(
    T.historyRangeFor('day', '2026-11-22', 'UTC', lateUtc),
    { anchor: '2026-11-22', start: '2026-11-22', end: '2026-11-22' },
  );
  assert.deepEqual(
    T.historyRangeFor('week', '2026-11-22', 'UTC', lateUtc),
    { anchor: '2026-11-22', start: '2026-11-16', end: '2026-11-22' },
  );
  assert.deepEqual(
    T.historyRangeFor('week', null, 'Asia/Shanghai', Date.parse('2026-11-23T09:00:00+08:00')),
    { anchor: '2026-11-23', start: '2026-11-23', end: '2026-11-29' },
  );

  assert.equal(
    T.buildSummaryUrl('/x', 'day', 'UTC', 2, '2026-11-20'),
    '/x?period=day&tz=UTC&date=2026-11-20&chart=1&page=2',
  );
  assert.equal(
    T.buildSummaryUrl('/x', 'week', 'UTC', '2026-11-20', 3),
    '/x?period=week&tz=UTC&date=2026-11-20&chart=1&page=3',
  );
  assert.equal(
    T.buildSummaryUrl('/x', 'total', 'UTC', 2, '2026-11-20'),
    '/x?period=total&tz=UTC&chart=1&page=2',
  );
  assert.equal(
    T.buildSummaryUrl('/x', 'day', 'UTC', '2026-02-30'),
    '/x?period=day&tz=UTC&chart=1',
  );
});

await test('xPositions: 1 centered, 2 endpoints, 3 left/mid/right, 24 evenly, hard cap', async () => {
  assert.deepEqual(T.xPositions(1), [(T.CHART.left + T.CHART.width - T.CHART.right) / 2]);
  assert.deepEqual(T.xPositions(2), [T.CHART.left, T.CHART.width - T.CHART.right]);
  assert.deepEqual(T.xPositions(3), [
    T.CHART.left,
    (T.CHART.left + T.CHART.width - T.CHART.right) / 2,
    T.CHART.width - T.CHART.right,
  ]);
  const xs = T.xPositions(24);
  assert.equal(xs.length, 24);
  assert.equal(xs[0], T.CHART.left);
  assert.equal(xs[23], T.CHART.width - T.CHART.right);
  const gap = xs[1] - xs[0];
  for (let i = 2; i < xs.length; i++) assert.ok(Math.abs((xs[i] - xs[i - 1]) - gap) < 1e-9);
  assert.equal(T.xPositions(25).length, 24);
  assert.equal(T.xPositions(0).length, 0);
});

await test('buildYAxis: nice 1/2/5 ticks; compact labels carry exact titles', async () => {
  const axis = T.buildYAxis(178258);
  assert.equal(axis.max, 200000);
  assert.deepEqual(axis.ticks, [0, 50000, 100000, 150000, 200000]);
  assert.equal(T.formatTokenCompact(axis.ticks[4]), '200K');
  assert.equal(T.formatExact(axis.ticks[4]), '200000');
  assert.equal(T.buildYAxis(0).max, 1);
});

await test('time boundaries: month/day/hour in returned tz + DST + non-whole-hour offset', async () => {
  const iso = (ms) => new Date(ms).toISOString();
  assert.equal(
    iso(T.computeNextBoundaryMs('2026-11-01T00:00:00+08:00', 'month', 'Asia/Shanghai')),
    iso(Date.parse('2026-12-01T00:00:00+08:00')),
  );
  assert.equal(
    iso(T.computeNextBoundaryMs('2026-11-21T00:00:00+08:00', 'day', 'Asia/Shanghai')),
    iso(Date.parse('2026-11-22T00:00:00+08:00')),
  );
  assert.equal(
    iso(T.computeNextBoundaryMs('2026-11-21T10:00:00+08:00', 'hour', 'Asia/Shanghai')),
    iso(Date.parse('2026-11-21T11:00:00+08:00')),
  );
  // 春季 DST：3/8 当地午夜仍是 -05，次日午夜为 -04 → 23 小时
  const spring = T.computeNextBoundaryMs('2026-03-08T00:00:00-05:00', 'day', 'America/New_York');
  assert.equal(iso(spring), iso(Date.parse('2026-03-09T00:00:00-04:00')));
  assert.equal(spring - Date.parse('2026-03-08T00:00:00-05:00'), 23 * 3600 * 1000);
  // 秋季 DST：11/1 当地午夜 -04，次日午夜 -05 → 25 小时
  const fall = T.computeNextBoundaryMs('2026-11-01T00:00:00-04:00', 'day', 'America/New_York');
  assert.equal(fall - Date.parse('2026-11-01T00:00:00-04:00'), 25 * 3600 * 1000);
  // 非整小时偏移：加德满都 +05:45，刻度显示实际分钟
  assert.equal(T.formatTickLabel('2026-11-21T10:00:00+05:45', 'hour', 'Asia/Kathmandu'), '10:00');
  assert.equal(
    iso(T.computeNextBoundaryMs('2026-11-21T10:00:00+05:45', 'hour', 'Asia/Kathmandu')),
    iso(Date.parse('2026-11-21T11:00:00+05:45')),
  );
  assert.equal(T.formatTickLabel('2026-03-08T03:30:00-04:00', 'hour', 'America/New_York'), '03:30');
  // 小时桶按实际 1 小时推进：春季 01:00 EST → 03:00 EDT；秋季重复小时不跳过
  assert.equal(
    iso(T.computeNextBoundaryMs('2026-03-08T01:00:00-05:00', 'hour', 'America/New_York')),
    iso(Date.parse('2026-03-08T03:00:00-04:00')),
  );
  assert.equal(
    iso(T.computeNextBoundaryMs('2026-11-01T01:00:00-04:00', 'hour', 'America/New_York')),
    iso(Date.parse('2026-11-01T01:00:00-05:00')),
  );
  assert.equal(T.formatTickLabel('2026-11-21T10:00:00+08:00', 'day', 'Asia/Shanghai'), '11-21');
  assert.equal(T.formatTickLabel('2026-11-21T10:00:00+08:00', 'month', 'Asia/Shanghai'), '2026-11');
  assert.equal(T.computeNextBoundaryMs('not-a-date', 'hour', 'UTC'), null);
});

await test('nextAutoRefreshDelay: near boundary, 5-min cap, due poll', async () => {
  const timeline = makeTimeline('hour', [pt('2026-11-21T10:00:00+08:00', [tv('p', 'm', 1000)])]);
  assert.equal(T.nextAutoRefreshDelay(timeline, 'Asia/Shanghai', Date.parse('2026-11-21T10:30:00+08:00')), 5 * 60 * 1000);
  assert.equal(T.nextAutoRefreshDelay(timeline, 'Asia/Shanghai', Date.parse('2026-11-21T10:59:30+08:00')), 31 * 1000);
  assert.equal(T.nextAutoRefreshDelay(timeline, 'Asia/Shanghai', Date.parse('2026-11-21T11:00:30+08:00')), 30 * 1000);
  assert.equal(T.nextAutoRefreshDelay(makeTimeline('hour', []), 'UTC', Date.now()), 30 * 1000);
});

await test('source: loads total with chart=1 and no page, notifies, normalizes', async () => {
  const fetchMock = mockFetch();
  const source = T.createSummarySource({ endpoint: '/api/dsh-model-usage/summary', getTz: () => 'Asia/Shanghai', fetchImpl: fetchMock });
  assert.equal(source.getSnapshot().view.kind, 'idle');
  assert.equal(source.getSnapshot().page, null);
  const events = [];
  const off = source.subscribe(() => events.push(source.getSnapshot().view.kind));
  source.ensureLoaded();
  assert.equal(fetchMock.calls.length, 1);
  assert.equal(
    fetchMock.calls[0].url,
    '/api/dsh-model-usage/summary?period=total&tz=Asia%2FShanghai&chart=1',
  );
  assert.equal(source.getSnapshot().view.kind, 'loading');
  fetchMock.calls[0].resolveWith(PAYLOAD_TOTAL);
  await flush();
  const view = source.getSnapshot().view;
  assert.equal(view.kind, 'ready');
  assert.equal(view.data.totals.totalTokens, 178258);
  assert.equal(view.data.rows.length, 2);
  assert.equal(view.data.timeline, null);
  assert.ok(events.includes('ready'));
  off();
  source.dispose();
});

await test('source: page is explicit only when reviewing, period switch returns to latest', async () => {
  const fetchMock = mockFetch();
  const source = T.createSummarySource({ endpoint: '/x', getTz: () => 'UTC', fetchImpl: fetchMock });
  source.ensureLoaded();
  fetchMock.calls[0].resolveWith(payloadWithTimeline(makeTimeline('day', [
    pt('2026-11-20T00:00:00Z', [tv('p', 'm', 100)]),
  ], 2, 2)));
  await flush();
  assert.equal(source.getPage(), null);
  assert.equal(fetchMock.calls[0].url.includes('page='), false);

  source.setPage(1);
  assert.equal(source.getPage(), 1);
  assert.equal(fetchMock.calls[1].url, '/x?period=total&tz=UTC&chart=1&page=1');
  fetchMock.calls[1].resolveWith(payloadWithTimeline(makeTimeline('day', [
    pt('2026-11-19T00:00:00Z', [tv('p', 'm', 90)]),
  ], 1, 2)));
  await flush();
  assert.equal(source.getSnapshot().page, 1);
  assert.equal(source.getSnapshot().view.data.timeline.page, 1);

  // 刷新旧页不跳回最新
  source.refresh();
  assert.equal(source.getPage(), 1);
  assert.ok(fetchMock.calls[2].url.includes('page=1'));

  source.setPeriod('day');
  assert.equal(source.getPage(), null);
  assert.equal(fetchMock.calls[3].url, '/x?period=day&tz=UTC&chart=1');
  source.dispose();
});

await test('source: date anchor URL/cache, page keeps date, invalid/future rejected, total clears', async () => {
  const fetchMock = mockFetch();
  const source = T.createSummarySource({ endpoint: '/x', getTz: () => 'UTC', fetchImpl: fetchMock });
  source.setPeriod('day');
  assert.equal(fetchMock.calls[0].url, '/x?period=day&tz=UTC&chart=1');
  fetchMock.calls[0].resolveWith({ ...PAYLOAD_DAY, tz: 'UTC' });
  await flush();
  assert.equal(source.getDate(), null);

  source.setDate('2026-11-20');
  assert.equal(source.getDate(), '2026-11-20');
  assert.equal(source.getSnapshot().date, '2026-11-20');
  assert.equal(fetchMock.calls[1].url, '/x?period=day&tz=UTC&date=2026-11-20&chart=1');
  fetchMock.calls[1].resolveWith({
    ...PAYLOAD_DAY,
    tz: 'UTC',
    date: '2026-11-20',
    windowStart: '2026-11-20T00:00:00.000Z',
    windowEnd: '2026-11-21T00:00:00.000Z',
    clipped: false,
  });
  await flush();
  assert.equal(source.getSnapshot().view.data.date, '2026-11-20');
  assert.equal(source.getSnapshot().view.data.clipped, false);

  // Chart pagination keeps the same date anchor.
  source.setPage(1);
  assert.equal(source.getPage(), 1);
  assert.equal(fetchMock.calls[2].url, '/x?period=day&tz=UTC&date=2026-11-20&chart=1&page=1');
  fetchMock.calls[2].resolveWith(PAYLOAD_DAY);
  await flush();

  // Back to live; page resets, date is gone.
  source.setDate(null);
  assert.equal(source.getDate(), null);
  assert.equal(source.getPage(), null);
  assert.equal(fetchMock.calls[3].url, '/x?period=day&tz=UTC&chart=1');
  fetchMock.calls[3].resolveWith(PAYLOAD_DAY);
  await flush();

  // Malformed and future anchors never enter a request.
  const before = fetchMock.calls.length;
  source.setDate('2026-02-30');
  source.setDate('2999-01-01');
  assert.equal(fetchMock.calls.length, before);
  assert.equal(source.getDate(), null);

  // total/month have no dated window; switching clears an existing anchor.
  source.setDate('2026-11-20');
  assert.equal(fetchMock.calls.length, before + 1);
  fetchMock.calls[before].resolveWith(PAYLOAD_DAY);
  await flush();
  source.setPeriod('total');
  assert.equal(source.getDate(), null);
  assert.equal(fetchMock.calls[before + 1].url, '/x?period=total&tz=UTC&chart=1');
  source.dispose();
});

await test('source: page race is dropped, latest response wins', async () => {
  const fetchMock = mockFetch();
  const source = T.createSummarySource({ endpoint: '/x', getTz: () => 'UTC', fetchImpl: fetchMock });
  source.ensureLoaded();
  const first = fetchMock.calls[0];
  source.setPage(2);
  assert.equal(first.init.signal.aborted, true);
  assert.equal(fetchMock.calls[1].url, '/x?period=total&tz=UTC&chart=1&page=2');
  first.resolveWith(PAYLOAD_TOTAL); // 迟到的旧页响应
  await flush();
  assert.equal(source.getSnapshot().view.kind, 'loading');
  fetchMock.calls[1].resolveWith(payloadWithTimeline(makeTimeline('day', [], 2, 2)));
  await flush();
  assert.equal(source.getSnapshot().view.data.timeline.page, 2);
  source.dispose();
});

await test('source: superseded response is dropped (race guard)', async () => {
  const fetchMock = mockFetch();
  const source = T.createSummarySource({ endpoint: '/x', getTz: () => 'UTC', fetchImpl: fetchMock });
  source.ensureLoaded();
  const first = fetchMock.calls[0];
  source.refresh();
  assert.equal(fetchMock.calls.length, 2);
  assert.equal(first.init.signal.aborted, true);
  first.resolveWith({ ...PAYLOAD_TOTAL, totals: { ...PAYLOAD_TOTAL.totals, totalTokens: 1 } });
  await flush();
  assert.equal(source.getSnapshot().view.kind, 'loading');
  fetchMock.calls[1].resolveWith({ ...PAYLOAD_TOTAL, totals: { ...PAYLOAD_TOTAL.totals, totalTokens: 999 } });
  await flush();
  assert.equal(source.getSnapshot().view.data.totals.totalTokens, 999);
  source.dispose();
});

await test('source: per-period cache + background refresh + invalid period ignored', async () => {
  const fetchMock = mockFetch();
  const source = T.createSummarySource({ endpoint: '/x', getTz: () => 'UTC', fetchImpl: fetchMock });
  source.ensureLoaded();
  fetchMock.calls[0].resolveWith(PAYLOAD_TOTAL);
  await flush();
  source.setPeriod('day');
  assert.equal(source.getSnapshot().period, 'day');
  assert.equal(source.getSnapshot().view.kind, 'loading');
  fetchMock.calls[1].resolveWith(PAYLOAD_DAY);
  await flush();
  assert.equal(source.getSnapshot().view.data.period, 'day');
  source.setPeriod('total');
  assert.equal(source.getSnapshot().view.kind, 'ready');
  assert.equal(source.getSnapshot().view.data.totals.totalTokens, 178258);
  assert.ok(fetchMock.calls.length >= 3, 'cached period still refreshes in background');
  const bg = fetchMock.calls[fetchMock.calls.length - 1];
  assert.ok(bg.url.includes('period=total'));
  bg.resolveWith(PAYLOAD_TOTAL);
  await flush();
  assert.equal(source.getSnapshot().view.data.generatedAt, '2026-11-21T10:00:00+08:00');
  const before = fetchMock.calls.length;
  source.setPeriod('year');
  assert.equal(fetchMock.calls.length, before);
  assert.equal(source.getSnapshot().period, 'total');
  source.dispose();
});

await test('source: http/network/parse/protocol errors + recovery', async () => {
  const fetchMock = mockFetch();
  const source = T.createSummarySource({ endpoint: '/x', getTz: () => 'UTC', fetchImpl: fetchMock });
  source.ensureLoaded();
  fetchMock.calls[0].resolveStatus(404);
  await flush();
  let view = source.getSnapshot().view;
  assert.equal(view.kind, 'error');
  assert.equal(view.problem, 'http');
  assert.equal(view.status, 404);

  source.refresh();
  fetchMock.calls[1].rejectWith(new Error('boom'));
  await flush();
  view = source.getSnapshot().view;
  assert.equal(view.problem, 'network');
  assert.equal(view.message, 'boom');

  source.refresh();
  fetchMock.calls[2].resolveText('not-json');
  await flush();
  assert.equal(source.getSnapshot().view.problem, 'parse');

  source.refresh();
  fetchMock.calls[3].resolveStatus(200, '{"period":"total"}');
  await flush();
  assert.equal(source.getSnapshot().view.problem, 'protocol');

  source.refresh();
  fetchMock.calls[4].resolveWith(PAYLOAD_TOTAL);
  await flush();
  assert.equal(source.getSnapshot().view.kind, 'ready');
  source.dispose();
});

await test('source: background refresh failure keeps stale data visible', async () => {
  const fetchMock = mockFetch();
  const source = T.createSummarySource({ endpoint: '/x', getTz: () => 'UTC', fetchImpl: fetchMock });
  source.ensureLoaded();
  fetchMock.calls[0].resolveWith(PAYLOAD_TOTAL);
  await flush();
  source.refresh();
  assert.equal(source.getSnapshot().view.refreshing, true);
  fetchMock.calls[1].resolveStatus(500);
  await flush();
  const view = source.getSnapshot().view;
  assert.equal(view.kind, 'ready');
  assert.equal(view.refreshing, false);
  assert.equal(view.data.totals.totalTokens, 178258);
  source.dispose();
});

await test('source: dispose aborts in-flight, clears listeners, ignores late settles', async () => {
  const fetchMock = mockFetch();
  const source = T.createSummarySource({ endpoint: '/x', getTz: () => 'UTC', fetchImpl: fetchMock });
  source.ensureLoaded();
  const notified = [];
  const off = source.subscribe(() => notified.push(1));
  const call = fetchMock.calls[0];
  source.dispose();
  assert.equal(call.init.signal.aborted, true);
  off();
  call.resolveWith(PAYLOAD_TOTAL);
  await flush();
  assert.equal(notified.length, 0);
  assert.equal(source.getSnapshot().view.kind, 'idle');
  source.setPeriod('day');
  assert.equal(source.getSnapshot().period, 'total');
  source.setPage(2);
  assert.equal(source.getPage(), null);
});

await test('apply: registers main + sidebar.panellist (order 20), injects style idempotently', async () => {
  const doc = fakeDocument();
  const mod2 = evaluate(doc);
  await withNavigator(['zh-CN'], async () => {
    const injected = [];
    const entries = [];
    const makeCtx = (effectSink) => ({
      slots: {
        inject(name, factory) {
          injected.push(name);
          return factory();
        },
        register(options, component) {
          const entry = { options, component };
          entries.push(entry);
          return () => undefined;
        },
      },
      effect(setup) {
        effectSink.push(setup());
        return () => undefined;
      },
    });
    const cleanups = [];
    const ctx = makeCtx(cleanups);
    await withDocument(doc, () => {
      mod2.apply(ctx);

      assert.deepEqual(injected.slice().sort(), ['main', 'shell.overlay', 'sidebar.panellist']);
      const panellist = entries.find((e) => e.options.name === 'sidebar.panellist');
      const main = entries.find((e) => e.options.name === 'main');
      const overlay = entries.find((e) => e.options.name === 'shell.overlay');
      assert.ok(panellist && main);
      assert.ok(overlay, 'v0.2.7：本地更新弹窗注册在官方 shell.overlay 槽');
      assert.equal(panellist.options.id, 'model-usage');
      assert.equal(panellist.options.order, 20);
      assert.ok(panellist.options.order > 10, 'must sort after schedules (10), before the fixed More');
      assert.equal(panellist.options.label(), '用量统计');
      assert.equal(panellist.component, mod2.__test.ModelUsagePanelIcon);
      assert.equal(main.options.key, 'model-usage');
      assert.equal(main.component, mod2.__test.ModelUsagePage);
      const face = main.options.inject();
      assert.equal(typeof face.t, 'function');
      assert.equal(face.source.getSnapshot().view.kind, 'idle'); // materialize 阶段不得 fetch

      // 覆盖层条目：list 根槽用 id（不是 key），并且与 main 共享同一个控制器。
      assert.equal(overlay.component, mod2.__test.LocalUpdateOverlay);
      assert.equal(overlay.options.id, mod2.__test.OVERLAY_ID);
      assert.equal(overlay.options.id, 'dshmu-local-update');
      assert.equal(overlay.options.order, mod2.__test.OVERLAY_ORDER);
      assert.equal(overlay.options.key, undefined, 'list 槽位不占用 main 那样的 keyed 根');
      const overlayFace = overlay.options.inject();
      assert.equal(typeof overlayFace.t, 'function');
      assert.equal(overlayFace.localUpdate, face.localUpdate, '弹窗与统计页是同一个状态机');
      assert.equal(overlayFace.source, undefined, '覆盖层不碰统计数据源');

      assert.equal(doc.appended.length, 1);
      const styleEl = doc.appended[0];
      assert.equal(styleEl.tag, 'style');
      assert.equal(styleEl.attrs['data-plugin'], '@local/dsh-model-usage');
      assert.equal(styleEl.attrs['data-plugin-css'], 'dsh-model-usage.css');
      assert.ok(styleEl.textContent.includes('.dshmu-table'));
      assert.ok(styleEl.textContent.includes('.dshmu-chart-svg'));
      assert.ok(styleEl.textContent.includes('--dsw-alias-label-primary'));
      const secondCleanups = [];
      mod2.apply(makeCtx(secondCleanups));
      assert.equal(doc.appended.length, 1, 'second apply must not duplicate the style element');
      assert.equal(secondCleanups.length, 2, 'second apply registers source + local-update cleanups (style deduped)');

      assert.equal(cleanups.length, 3);
      cleanups[1]();
      assert.equal(styleEl.removed, true);
      cleanups[0]();
    });
  });
});

/* ---------------- v0.2.5：主面板内居中 + 整页竖向滚动 ---------------- */

/* STYLE_TEXT 的编写约定是「一行一条规则」，按行取规则比再造一个 CSS 解析器稳。 */
const styleLines = T.STYLE_TEXT.split('\n');
const ruleFor = (prefix) => {
  const line = styleLines.find((candidate) => candidate.startsWith(prefix));
  assert.ok(line, 'missing rule ' + prefix);
  return line;
};
function declsOf(rule) {
  const body = rule.slice(rule.indexOf('{') + 1, rule.lastIndexOf('}'));
  const out = Object.create(null);
  body.split(';').forEach((part) => {
    const idx = part.indexOf(':');
    if (idx > 0) out[part.slice(0, idx).trim()] = part.slice(idx + 1).trim();
  });
  return out;
}
const blockOf = (rule) => rule.slice(rule.indexOf('{') + 1, rule.lastIndexOf('}'));

await test('layout css (v0.2.5): shell owns vertical scroll; column centres in the DSH main pane', async () => {
  // 壳：DSH .mainPanel（column flex + min-height:0）里唯一的 flex item。
  const sd = declsOf(ruleFor('.dshmu-shell{'));
  assert.equal(sd['overflow-y'], 'auto', 'vertical scrolling lives on the shell');
  assert.equal(sd['overflow-x'], 'hidden', 'the shell never gains a horizontal scrollbar');
  assert.equal(sd['min-height'], '0', 'min-height:0 so the item shrinks to the pane instead of bursting it');
  assert.equal(sd.flex, '1 1 auto', 'the shell fills the main panel height');
  assert.equal(sd.width, '100%', 'the shell spans the pane, so the scrollbar sits at the pane edge');
  assert.equal(sd['box-sizing'], 'border-box');
  assert.equal(sd['scrollbar-gutter'], 'stable', 'no sideways jump when a scrollbar appears');
  assert.equal(sd['container-type'], 'inline-size', 'narrow styles key off the pane width, not the viewport');
  assert.equal(sd['container-name'], 'dshmu');
  assert.equal(sd['max-width'], undefined, 'the shell must not cap its own width');

  // 内容列：在滚动视口（= 主面板）里水平居中，不再贴着 column flex 的 cross-start。
  const pd = declsOf(ruleFor('.dshmu-page{'));
  assert.equal(pd['box-sizing'], 'border-box');
  assert.equal(pd.width, '100%');
  assert.equal(pd['max-width'], '960px', 'reading measure, matching DSH main-slot pages');
  assert.equal(pd.margin, '0 auto', 'centred inside the main panel, not the viewport');

  // 表格横向滚动与日期字段原样保留。
  const scroll = declsOf(ruleFor('.dshmu-scroll{'));
  assert.equal(scroll['overflow-x'], 'auto', 'table keeps horizontal scrolling');
  assert.equal(declsOf(ruleFor('.dshmu-table{'))['min-width'], '660px', 'table keeps its minimum width');
  assert.equal(declsOf(ruleFor('.dshmu-history-date{'))['margin-left'], 'auto', 'date field stays at the row end');
  // 选了整页竖向滚动：表格容器不得变成第二个竖向滚动区。
  assert.equal(scroll.height, undefined, 'the table scroller must not cap its height');
  assert.equal(scroll['max-height'], undefined, 'the table scroller must not cap its height');
  assert.equal(scroll['overflow-y'], undefined, 'the table container never owns vertical scrolling');

  // 视口单位会把面板内容钉在窗口尺寸上。
  assert.ok(!/[0-9](vh|vw|vmin|vmax|dvh)\b/.test(T.STYLE_TEXT), 'no viewport units in the page CSS');

  // 窄栏：@container 以主面板宽度为准，@media 只作旧浏览器兜底，两者必须等价。
  const atMedia = styleLines.filter((line) => line.startsWith('@media (max-width: 640px)'));
  const atContainer = styleLines.filter((line) => line.startsWith('@container dshmu (max-width: 640px)'));
  assert.equal(atMedia.length, 1, 'exactly one narrow @media fallback');
  assert.equal(atContainer.length, 1, 'exactly one narrow @container rule');
  assert.equal(blockOf(atContainer[0]), blockOf(atMedia[0]), 'the two narrow rules must declare the same thing');
  assert.ok(blockOf(atMedia[0]).includes('.dshmu-page{padding:14px 12px 20px;}'), 'insets shrink on a narrow pane');
  assert.ok(blockOf(atMedia[0]).includes('.dshmu-chart-pager--history .dshmu-history-date{margin-left:0;}'),
    'the date field stops pushing right on a narrow pane');

  // 注入的样式只许碰自己的类名，绝不改 DSH 外壳。
  const foreign = styleLines.filter((line) => line.length > 0 && !line.startsWith('@') && !line.startsWith('.dshmu'));
  assert.deepEqual(foreign, [], 'every rule must be scoped to .dshmu-*');
  assert.ok(!T.STYLE_TEXT.includes('mainPanel') && !T.STYLE_TEXT.includes('data-slot'),
    'the plugin must not restyle the DSH app frame');
});

await test('layout tree (v0.2.5): shell > page > every section in order, all rows in flow', async () => {
  await withNavigator(['zh-CN'], async () => {
    const t = T.createTranslator(undefined);
    const rows = [];
    for (let i = 0; i < 60; i++) {
      rows.push({
        provider: 'provider-' + (i % 3), model: 'model-' + i, requests: i + 1, unknownRequests: 0,
        uncachedInputTokens: 40000 - i, cacheReadTokens: 0, cacheWriteTokens: 0,
        outputTokens: 60000 - i, totalTokens: 100000 - i,
      });
    }
    const payload = payloadWithTimeline(
      makeTimeline('month', [pt('2026-11-01T00:00:00.000Z', [tv('provider-a', 'model-0', 5)])]),
      { rows },
    );
    const { source } = await makeReadySource(payload);
    const { node } = renderFrame(T.ModelUsagePage, { t, source });

    assert.equal(node.tag, 'div');
    assert.equal(node.props.className, 'dshmu-shell', 'the root is the scroll shell');
    const columns = node.children.filter((child) => child.kind === 'el');
    assert.equal(columns.length, 1, 'the shell wraps exactly one content column');
    assert.equal(columns[0].props.className, 'dshmu-page');
    const pageEl = columns[0];

    // 所有区块都在这一个滚动容器里，顺序不变。
    const classes = [];
    walk(pageEl, (n) => {
      if (n.kind === 'el' && typeof n.props.className === 'string') classes.push(n.props.className);
    });
    const order = ['dshmu-header', 'dshmu-tabs', 'dshmu-chart', 'dshmu-scroll', 'dshmu-footnote'];
    const at = order.map((cls) => {
      const idx = classes.findIndex((value) => value.split(/\s+/).includes(cls));
      assert.ok(idx >= 0, 'missing .' + cls);
      return idx;
    });
    assert.deepEqual(at, at.slice().sort((a, b) => a - b), 'sections keep their document order');

    // 表格横向滚动器在内容列内部；60 行全在文档流里，最后一行是真实数据行。
    const scroller = byClass(pageEl, 'dshmu-scroll')[0];
    assert.ok(scroller, 'the table scroller is inside the column');
    const trs = byTag(scroller, 'tr');
    assert.equal(trs.length, 62, 'header + 60 rows + total row: ' + trs.length);
    const lastDataRow = textOf(trs[trs.length - 2]);
    assert.ok(lastDataRow.includes('model-59'), 'the last data row is reachable in flow: ' + lastDataRow);
    assert.ok(textOf(byClass(pageEl, 'dshmu-footnote')[0]).length > 0, 'footnote follows the table');
  });
});

await test('panel icon: svg at requested size, aria-hidden', async () => {

  const sized = renderFrame(T.ModelUsagePanelIcon, { size: 16, active: false });
  assert.equal(sized.node.tag, 'svg');
  assert.equal(sized.node.props.width, 16);
  assert.equal(sized.node.props['aria-hidden'], true);
  const fallback = renderFrame(T.ModelUsagePanelIcon, {});
  assert.equal(fallback.node.props.width, 18);
});

function withDocument(doc, fn) {
  const desc = Object.getOwnPropertyDescriptor(globalThis, 'document');
  Object.defineProperty(globalThis, 'document', { value: doc, configurable: true, writable: true });
  const restore = () => {
    if (desc) Object.defineProperty(globalThis, 'document', desc);
    else delete globalThis.document;
  };
  let result;
  try {
    result = fn();
  } catch (error) {
    restore();
    throw error;
  }
  if (result && typeof result.then === 'function') return result.finally(restore);
  restore();
  return result;
}

async function makeReadySource(payload) {
  const fetchMock = mockFetch();
  const source = T.createSummarySource({ endpoint: '/x', getTz: () => 'UTC', fetchImpl: fetchMock });
  source.ensureLoaded();
  fetchMock.calls[0].resolveWith(payload || PAYLOAD_TOTAL);
  await flush();
  return { fetchMock, source };
}

await test('table (zh): headers unchanged, Token compact, requests grouped, unknown not 0', async () => {
  await withNavigator(['zh-CN'], async () => {
    const t = T.createTranslator(undefined);
    const { source } = await makeReadySource();
    const { node } = renderFrame(T.ModelUsagePage, { t, source });
    assert.equal(textOf(byTag(node, 'h2')[0]), '用量统计');

    const tabs = byClass(node, 'dshmu-tab');
    assert.deepEqual(tabs.map((tab) => textOf(tab)), ['总', '月', '周', '日']);
    assert.equal(tabs[0].props['aria-selected'], true);
    assert.equal(tabs[3].props['aria-selected'], false);
    assert.equal(byClass(node, 'dshmu-history').length, 0, 'total/month hide history controls');

    const head = byTag(node, 'th').map(textOf);
    assert.deepEqual(head, ['供应商', '实际模型', '请求数', '未缓存输入', '缓存读', '缓存写', '输出', '总 Token']);

    const bodyRows = byTag(node, 'tbody')[0].children.filter((r) => r.tag === 'tr');
    assert.equal(bodyRows.length, 2);
    assert.ok(textOf(bodyRows[0]).includes('provider-a'), '默认按总 Token 降序：provider-a 在前');
    assert.ok(textOf(bodyRows[0]).includes('112K'), 'row total compact: ' + textOf(bodyRows[0]));
    assert.ok(textOf(bodyRows[0]).includes('60K'), 'cache read compact');
    assert.ok(textOf(bodyRows[0]).includes('含未知 5'));
    const unknownCells = byClass(bodyRows[1], 'dshmu-unknown');
    assert.equal(unknownCells.length, 5, 'provider-b 五个 Token 字段全缺 → 未知而非 0');
    assert.equal(textOf(unknownCells[0]), '未知');

    const tokenCells = byClass(node, 'dshmu-token');
    assert.ok(tokenCells.length >= 1);
    assert.ok(tokenCells.some((cell) => cell.props.title === '112,000'), 'table title is grouped exact integer');
    assert.ok(tokenCells.some((cell) => textOf(cell) === '112K'));

    const foot = byTag(node, 'tfoot')[0];
    assert.ok(textOf(foot).includes('合计'));
    assert.ok(textOf(foot).includes('178.26K'), 'totals compact: ' + textOf(foot));
    assert.ok(textOf(foot).includes('120'));
    assert.ok(textOf(foot).includes('含未知 5'));
    assert.ok(byClass(foot, 'dshmu-token').some((cell) => cell.props.title === '178,258'));

    const note = byClass(node, 'dshmu-footnote')[0];
    assert.ok(textOf(note).includes('仅统计插件启用后的用量'));
    assert.ok(textOf(note).includes('2026'));
    assert.ok(textOf(byClass(node, 'dshmu-updated')[0]).includes('更新于'));

    // 缺 timeline：无图表，表格仍完整
    assert.equal(byClass(node, 'dshmu-chart').length, 0);
  });
});

await test('table (zh): tab switch rerenders with day data and marks selection', async () => {
  await withNavigator(['zh-CN'], async () => {
    const t = T.createTranslator(undefined);
    const { fetchMock, source } = await makeReadySource();
    const { frame, node } = renderFrame(T.ModelUsagePage, { t, source });
    frame.effects[0]();
    const bg = fetchMock.calls[fetchMock.calls.length - 1];
    assert.ok(bg.url.includes('period=total'));
    bg.resolveWith(PAYLOAD_TOTAL);
    await flush();

    const tabs = byClass(node, 'dshmu-tab');
    tabs[3].props.onClick();
    assert.equal(fetchMock.calls[fetchMock.calls.length - 1].url.includes('period=day'), true);
    assert.equal(fetchMock.calls[fetchMock.calls.length - 1].url.includes('page='), false);
    fetchMock.calls[fetchMock.calls.length - 1].resolveWith(PAYLOAD_DAY);
    await flush();

    const rerendered = renderWithFrame(frame, T.ModelUsagePage, { t, source });
    const tabs2 = byClass(rerendered.node, 'dshmu-tab');
    assert.equal(tabs2[3].props['aria-selected'], true);
    assert.equal(tabs2[0].props['aria-selected'], false);
    assert.ok(textOf(rerendered.node).includes('2.59K'), 'day totals compact');
    assert.ok(textOf(rerendered.node).includes('当日') === false);
  });
});

/* ---------------- v0.2.4：图页脚的日/周导航（顶部历史条已删除） ---------------- */

/** 页脚里 0.2.3 那套「历史条」残留一律不允许再出现。 */
const FORBIDDEN_HISTORY = [
  'dshmu-history',
  'dshmu-history-badge',
  'dshmu-history-range',
  'dshmu-history-weeknote',
  'dshmu-history-clipped',
  'dshmu-history-today',
  'dshmu-history-btn',
  'dshmu-history-date-label',
];

function classTokens(root) {
  const seen = new Set();
  walk(root, (n) => {
    if (n.kind === 'el') {
      String((n.props && n.props.className) || '').split(/\s+/).forEach((c) => c && seen.add(c));
    }
  });
  return seen;
}

/** 整棵树里出现过的所有文案/无障碍文本（含 aria-label、title、input 值）。 */
function allTexts(root) {
  const out = [];
  walk(root, (n) => {
    if (n.kind === 'text') out.push(n.value);
    if (n.kind !== 'el') return;
    const p = n.props || {};
    ['aria-label', 'title', 'alt', 'placeholder', 'value'].forEach((k) => {
      if (typeof p[k] === 'string') out.push(p[k]);
    });
  });
  return out;
}

function footerRow(node) {
  return byClass(node, 'dshmu-chart-pager--history')[0] || null;
}

const dayTimelineOf = (points, page, pageCount) => makeTimeline('hour', points || [], page, pageCount);

/** day 快照：tz 固定 UTC，enabledAt 默认「今天启用」，便于按真实今天推导上下界。 */
function daySnapshot(options) {
  const opts = options || {};
  const today = T.todayCivilDate('UTC');
  const payload = {
    ...PAYLOAD_DAY,
    tz: 'UTC',
    enabledAt: opts.enabledAt === undefined ? today + 'T00:00:00.000Z' : opts.enabledAt,
    timeline: opts.timeline === undefined
      ? dayTimelineOf([pt(today + 'T00:00:00.000Z', [tv('provider-a', 'model-alpha', 100)])])
      : opts.timeline,
  };
  if (opts.date) {
    payload.date = opts.date;
    payload.windowStart = opts.date + 'T00:00:00.000Z';
    payload.windowEnd = T.shiftCivilDate(opts.date, 1) + 'T00:00:00.000Z';
    payload.clipped = false;
  }
  if (opts.rows !== undefined) payload.rows = opts.rows;
  if (opts.timeline === null) delete payload.timeline;
  return readySnapshot(payload, opts.period || 'day', opts.page === undefined ? null : opts.page, opts.date || null);
}

await test('v0.2.4: the tab row holds only the four period tabs; no history strip anywhere', async () => {
  await withNavigator(['zh-CN'], async () => {
    const t = T.createTranslator(undefined);
    for (const period of ['day', 'week']) {
      const source = fakeSource(daySnapshot({ period, date: null }));
      const { node } = renderFrame(T.ModelUsagePage, { t, source });
      const tabs = byClass(node, 'dshmu-tabs')[0];
      assert.equal(tabs.children.length, 4, 'exactly four children on the window row');
      assert.equal(tabs.children.every((c) => c.props && c.props.role === 'tab'), true, 'every child is a period tab');
      assert.deepEqual(tabs.children.map((c) => textOf(c)), ['总', '月', '周', '日']);
      const classes = classTokens(node);
      FORBIDDEN_HISTORY.forEach((cls) => {
        assert.equal(classes.has(cls), false, period + ': .' + cls + ' must be gone');
      });
    }
  });
});

await test('v0.2.4 footer (day, live): prev/next replace the chart pager; date box is the last child of the same row', async () => {
  await withNavigator(['zh-CN'], async () => {
    const t = T.createTranslator(undefined);
    const today = T.todayCivilDate('UTC');
    const yesterday = T.shiftCivilDate(today, -1);
    const source = fakeSource(daySnapshot({ enabledAt: '2020-01-01T00:00:00.000Z' }));
    const { node } = renderFrame(T.ModelUsagePage, { t, source });

    const row = footerRow(node);
    assert.ok(row, 'day footer renders');
    assert.equal(row.props.role, 'group');
    assert.equal(row.props['aria-label'], '日/周时间导航');
    assert.equal(row.props['data-history'], 'live');
    assert.equal(row.props['data-period'], 'day');
    assert.equal(row.props['data-earliest'], '2020-01-01');
    // 一页装得下（24 小时）→ 真正的图表翻页控件不出现
    assert.equal(byClass(row, 'dshmu-chart-pages').length, 0, 'no chart pager at pageCount=1');
    assert.equal(byClass(node, 'dshmu-page-prev').length, 0, 'the usual page prev/next are replaced');
    assert.equal(byClass(node, 'dshmu-page-info').length, 0);

    const [prev, next, input] = row.children;
    assert.deepEqual(row.children.map((c) => c.tag), ['button', 'button', 'input'], 'left buttons, right date box, one row');
    assert.equal(textOf(prev), '上一天');
    assert.equal(textOf(next), '下一天');
    assert.equal(prev.props['aria-label'], '前一天');
    assert.equal(next.props['aria-label'], '后一天');
    assert.equal(prev.props.disabled, false, 'a tracked earlier day exists');
    assert.equal(next.props.disabled, true, 'already on the current day');
    assert.equal(input.props.type, 'date');
    assert.equal(input.props.value, today, 'live shows today, no separate date label');
    assert.equal(input.props.max, today, 'the box can never offer the future');
    assert.equal(input.props['aria-label'], '选择日期，格式 YYYY-MM-DD；按浏览器时区选择自然日或自然周');
    assert.equal('title' in input.props, false, 'no title tooltip text');
    assert.equal(row.children.length, 3, 'nothing else on the row');

    prev.props.onClick();
    assert.deepEqual(source.calls[source.calls.length - 1], { kind: 'date', value: yesterday });
    input.props.onChange({ target: { value: yesterday } });
    assert.deepEqual(source.calls[source.calls.length - 1], { kind: 'date', value: yesterday });
    input.props.onChange({ target: { value: today } });
    assert.deepEqual(source.calls[source.calls.length - 1], { kind: 'date', value: null }, 'picking today = live window');
    input.props.onChange({ target: { value: T.shiftCivilDate(today, 5) } });
    assert.deepEqual(source.calls[source.calls.length - 1], { kind: 'date', value: null }, 'future input clamps to live');
    input.props.onChange({ target: { value: '' } });
    assert.deepEqual(source.calls[source.calls.length - 1], { kind: 'date', value: null });
    input.props.onChange({ target: { value: 'garbage' } });
    assert.equal(source.calls.length, 5, 'an unparsable date never reaches the source');
  });
});

await test('v0.2.4 footer (day): next walks back into the live window, prev locks at the enable day', async () => {
  await withNavigator(['zh-CN'], async () => {
    const t = T.createTranslator(undefined);
    const today = T.todayCivilDate('UTC');
    const yesterday = T.shiftCivilDate(today, -1);
    const dayBefore = T.shiftCivilDate(today, -2);

    // enabledAt = 今天 → 昨天已经是第一天，「上一天」到头但仍在原地。
    const edge = fakeSource(daySnapshot({ date: yesterday }));
    const edgeView = renderFrame(T.ModelUsagePage, { t, source: edge });
    const edgeRow = footerRow(edgeView.node);
    assert.equal(edgeRow.props['data-history'], 'selected');
    assert.equal(byClass(edgeRow, 'dshmu-history-prev')[0].props.disabled, true, 'nothing tracked before the enable day');
    assert.equal(byClass(edgeRow, 'dshmu-history-prev')[0].props['data-nav-target'], dayBefore);
    const edgeNext = byClass(edgeRow, 'dshmu-history-next')[0];
    assert.equal(edgeNext.props.disabled, false);
    assert.equal(edgeNext.props['data-nav-target'], 'live', 'the last forward step lands on the live day');
    edgeNext.props.onClick();
    assert.deepEqual(edge.calls[edge.calls.length - 1], { kind: 'date', value: null });
    byClass(edgeRow, 'dshmu-history-prev')[0].props.onClick();
    assert.equal(edge.calls.length, 1, 'a disabled prev is inert even when clicked');

    // enabledAt = 今天-3 → 今天-2 还能再往前一步。
    const older = fakeSource(daySnapshot({
      date: dayBefore,
      enabledAt: T.shiftCivilDate(today, -3) + 'T00:00:00.000Z',
    }));
    const olderRow = footerRow(renderFrame(T.ModelUsagePage, { t, source: older }).node);
    assert.equal(byClass(olderRow, 'dshmu-history-prev')[0].props.disabled, false);
    assert.equal(byClass(olderRow, 'dshmu-history-next')[0].props['data-nav-target'], yesterday);

    // enabledAt 缺失（老 Host / 空账本）→ 「上一天」保持可用，控件不锁死。
    const unknown = fakeSource(daySnapshot({ date: yesterday, enabledAt: null }));
    const unknownRow = footerRow(renderFrame(T.ModelUsagePage, { t, source: unknown }).node);
    assert.equal(unknownRow.props['data-earliest'], '');
    assert.equal(byClass(unknownRow, 'dshmu-history-prev')[0].props.disabled, false);
    assert.equal(byClass(unknownRow, 'dshmu-history-next')[0].props.disabled, false);
  });
});

await test('v0.2.4 footer (week): Monday–Sunday steps, live week = next disabled, prev locks before the enable week', async () => {
  await withNavigator(['zh-CN'], async () => {
    const t = T.createTranslator(undefined);
    const today = T.todayCivilDate('UTC');
    const currentMonday = T.weekStartOf(today);
    const previousMonday = T.shiftCivilDate(currentMonday, -7);
    const thursdayBefore = T.shiftCivilDate(previousMonday, 3);

    const source = fakeSource(daySnapshot({
      period: 'week',
      date: thursdayBefore,
      enabledAt: '2020-01-01T00:00:00.000Z',
      timeline: makeTimeline('day', [pt(previousMonday + 'T00:00:00.000Z', [tv('provider-a', 'model-alpha', 100)])]),
    }));
    const { node } = renderFrame(T.ModelUsagePage, { t, source });
    const row = footerRow(node);
    assert.equal(row.props['data-period'], 'week');
    assert.equal(textOf(byClass(row, 'dshmu-history-prev')[0]), '上一周');
    assert.equal(textOf(byClass(row, 'dshmu-history-next')[0]), '下一周');
    assert.equal(byClass(row, 'dshmu-history-prev')[0].props['aria-label'], '前一周');
    assert.equal(byClass(row, 'dshmu-history-prev')[0].props['data-nav-target'], T.shiftCivilDate(previousMonday, -7));
    const next = byClass(row, 'dshmu-history-next')[0];
    assert.equal(next.props['data-nav-target'], 'live', 'forward lands on the current Monday–Sunday week');
    next.props.onClick();
    assert.deepEqual(source.calls[source.calls.length - 1], { kind: 'date', value: null });
    byClass(row, 'dshmu-history-prev')[0].props.onClick();
    assert.deepEqual(source.calls[source.calls.length - 1], { kind: 'date', value: T.shiftCivilDate(previousMonday, -7) });
    // 输入框停在所选那一天，max 仍是今天
    assert.equal(byClass(row, 'dshmu-history-date')[0].props.value, thursdayBefore);
    assert.equal(byClass(row, 'dshmu-history-date')[0].props.max, today);

    // 实时这一周：next 禁用；prev 仍可（启用早于本周）。
    const live = fakeSource(daySnapshot({
      period: 'week',
      enabledAt: '2020-01-01T00:00:00.000Z',
      timeline: makeTimeline('day', [pt(currentMonday + 'T00:00:00.000Z', [tv('provider-a', 'model-alpha', 100)])]),
    }));
    const liveRow = footerRow(renderFrame(T.ModelUsagePage, { t, source: live }).node);
    assert.equal(liveRow.props['data-history'], 'live');
    assert.equal(byClass(liveRow, 'dshmu-history-next')[0].props.disabled, true);
    assert.equal(byClass(liveRow, 'dshmu-history-prev')[0].props.disabled, false);
    assert.equal(byClass(liveRow, 'dshmu-history-date')[0].props.value, today);

    // 启用日落在本周中间：上一周整段都早于启用日 → 禁用；本周自身可达。
    const midweek = fakeSource(daySnapshot({
      period: 'week',
      date: T.shiftCivilDate(currentMonday, 6),
      enabledAt: currentMonday + 'T12:00:00.000Z',
      timeline: makeTimeline('day', []),
    }));
    const midweekRow = footerRow(renderFrame(T.ModelUsagePage, { t, source: midweek }).node);
    assert.equal(byClass(midweekRow, 'dshmu-history-prev')[0].props.disabled, true);
    assert.ok(midweekRow, 'controls stay mounted at the edge, not removed');
    assert.equal(byClass(midweekRow, 'dshmu-history-date')[0].props.disabled, false);
  });
});

await test('v0.2.4 footer (day, pageCount>1): the true chart pager joins the same row, date box still last', async () => {
  await withNavigator(['zh-CN'], async () => {
    const t = T.createTranslator(undefined);
    const today = T.todayCivilDate('UTC');
    const points = [];
    for (let i = 0; i < 24; i++) {
      points.push(pt(today + 'T' + String(i).padStart(2, '0') + ':00:00.000Z', [tv('provider-a', 'model-alpha', 100 + i)]));
    }
    const source = fakeSource(daySnapshot({
      date: today,
      page: 1,
      enabledAt: '2020-01-01T00:00:00.000Z',
      timeline: makeTimeline('hour', points, 1, 2),
    }));
    const { node } = renderFrame(T.ModelUsagePage, { t, source });
    const row = footerRow(node);
    assert.equal(byClass(node, 'dshmu-chart-pager').length, 1, 'exactly one footer row per chart');
    const order = row.children.map((c) => (c.props && c.props.className) || c.tag);
    assert.deepEqual(order, [
      'dshmu-page-btn dshmu-history-prev',
      'dshmu-page-btn dshmu-history-next',
      'dshmu-chart-pages',
      'dshmu-history-date',
    ], 'prev, next, chart pager, date box at the right end');
    const pages = byClass(row, 'dshmu-chart-pages')[0];
    assert.equal(pages.tag, 'span', 'inline variant, not a second row');
    assert.equal(pages.props['aria-label'], '趋势分页');
    assert.equal(textOf(byClass(pages, 'dshmu-page-info')[0]), '第 1 / 2 页');
    assert.equal(byClass(pages, 'dshmu-chart-note').length, 0, 'the table note is not repeated');
    assert.equal(byClass(pages, 'dshmu-page-prev')[0].props.disabled, true, 'page 1 is the oldest page');
    byClass(pages, 'dshmu-page-next')[0].props.onClick();
    assert.deepEqual(source.calls[source.calls.length - 1], { kind: 'page', value: null },
      'the newest page is requested without an explicit page');
    assert.equal(textOf(byClass(pages, 'dshmu-page-latest')[0]), '最新');
    byClass(row, 'dshmu-history-prev')[0].props.onClick();
    assert.deepEqual(source.calls[source.calls.length - 1], { kind: 'date', value: T.shiftCivilDate(today, -1) }, 'period nav is separate');
    assert.equal(row.children[row.children.length - 1].props.className, 'dshmu-history-date');
  });
});

await test('v0.2.4 footer: total/month keep the pager row and never get a date box', async () => {
  await withNavigator(['zh-CN'], async () => {
    const t = T.createTranslator(undefined);
    const renderFooter = (period, page, pageCount) => renderFrame(T.ModelUsagePage, {
      t,
      source: fakeSource(readySnapshot({
        ...PAYLOAD_TOTAL,
        timeline: makeTimeline('day', [pt('2026-11-21T00:00:00.000Z', [tv('provider-a', 'model-alpha', 10)])], page, pageCount),
      }, period, null, null)),
    }).node;
    for (const period of ['total', 'month']) {
      // 单页（月档四段、total 的最新页）：分页按钮不出现，但页脚行与表格说明照样留着。
      const row = byClass(renderFooter(period, 1, 1), 'dshmu-chart-pager')[0];
      assert.ok(row, period + ': the footer row is always mounted');
      assert.equal(footerRow(renderFooter(period, 1, 1)), null, period + ': no history nav');
      assert.equal(byClass(renderFooter(period, 1, 1), 'dshmu-history-date').length, 0, period + ': no date box');
      assert.equal(byClass(row, 'dshmu-page-prev').length, 0, period + ': no pager at pageCount=1');
      assert.equal(byClass(row, 'dshmu-chart-pages').length, 0, period + ': no pager block at pageCount=1');
      assert.equal(row.children[row.children.length - 1].props.className, 'dshmu-chart-note');
      assert.equal(textOf(row.children[row.children.length - 1]), '表格始终显示当前周期全量数据。');
      // 多一页就回来，并且 prev / next / info 的 0.2.2 语义不变。
      const paged = byClass(renderFooter(period, 1, 2), 'dshmu-chart-pager')[0];
      assert.equal(textOf(byClass(paged, 'dshmu-page-prev')[0]), '上一页');
      assert.equal(textOf(byClass(paged, 'dshmu-page-next')[0]), '下一页');
      assert.equal(byClass(paged, 'dshmu-page-prev')[0].props['aria-label'], '上一页');
      assert.equal(byClass(paged, 'dshmu-page-info')[0] && textOf(byClass(paged, 'dshmu-page-info')[0]), '第 1 / 2 页');
      assert.equal(paged.children[paged.children.length - 1].props.className, 'dshmu-chart-note');
    }
    // 0.2.8：只有 total 的页脚里有多出来的东西 —— 粒度开关，且它在分页之前。
    const totalRow = byClass(renderFooter('total', 1, 1), 'dshmu-chart-pager')[0];
    assert.equal(byClass(totalRow, 'dshmu-chart-grain').length, 1, 'total 页脚有粒度开关');
    assert.equal(byClass(renderFooter('month', 1, 1), 'dshmu-chart-grain').length, 0, '月档没有粒度开关');
  });
});

await test('v0.2.4 footer: null/empty history keeps the controls mounted (day + week)', async () => {
  await withNavigator(['zh-CN'], async () => {
    const t = T.createTranslator(undefined);
    for (const period of ['day', 'week']) {
      const source = fakeSource(daySnapshot({
        period,
        timeline: null,
        rows: [],
        enabledAt: '2020-01-01T00:00:00.000Z',
      }));
      const { node } = renderFrame(T.ModelUsagePage, { t, source });
      const row = footerRow(node);
      assert.ok(row, period + ': nav survives a missing timeline');
      assert.equal(byClass(node, 'dshmu-chart-empty').length, 1, period + ': the chart says it is empty');
      assert.ok(textOf(node).includes('暂无用量记录'), period + ': table empty state intact');
      assert.equal(byClass(row, 'dshmu-history-prev')[0].props.disabled, false);
      assert.equal(byClass(row, 'dshmu-history-next')[0].props.disabled, true);
      assert.equal(byClass(row, 'dshmu-history-date')[0].props.disabled, false);
      assert.equal(byClass(row, 'dshmu-chart-pages').length, 0);
      // 空账本且 enabledAt 也未知：同样必须给出一条可点的「上一段」，绝不锁死。
      const blindRow = footerRow(renderFrame(T.ModelUsagePage, {
        t,
        source: fakeSource(daySnapshot({ period, timeline: null, rows: [], enabledAt: null })),
      }).node);
      assert.ok(blindRow, period + ': nav renders without enabledAt');
      assert.equal(byClass(blindRow, 'dshmu-history-prev')[0].props.disabled, false);
      assert.equal(byClass(blindRow, 'dshmu-history-prev')[0].props['data-nav-target'] !== '', true);
    }
  });
});

await test('v0.2.4 footer: while loading the row stays mounted and every control is disabled', async () => {
  await withNavigator(['zh-CN'], async () => {
    const t = T.createTranslator(undefined);
    const snapshot = daySnapshot({ enabledAt: '2020-01-01T00:00:00.000Z' });
    snapshot.view = { kind: 'ready', data: snapshot.view.data, at: 0, refreshing: true };
    const source = fakeSource(snapshot);
    const { node } = renderFrame(T.ModelUsagePage, { t, source });
    const row = footerRow(node);
    assert.ok(row, 'busy keeps the controls visible');
    ['dshmu-history-prev', 'dshmu-history-next', 'dshmu-history-date'].forEach((cls) => {
      assert.equal(byClass(row, cls)[0].props.disabled, true, cls + ' disabled while refreshing');
    });
  });
});

await test('v0.2.4 footer: a host translator that echoes raw keys still renders localized labels', async () => {
  const mkCtx = (echo) => ({
    slots: { inject() { return () => undefined; }, register() { return () => undefined; } },
    locale: {
      register() {},
      bind() {
        return (key) => echo(key);
      },
    },
  });
  for (const shape of [
    (key) => key,
    (key) => 'dshModelUsage.' + key,
    (key) => undefined,
    (key) => '',
    (key) => { throw new Error('locale exploded'); },
  ]) {
    await withNavigator(['zh-CN'], () => {
      const t = T.createTranslator(mkCtx(shape));
      const source = fakeSource(daySnapshot({ enabledAt: '2020-01-01T00:00:00.000Z' }));
      const { node } = renderFrame(T.ModelUsagePage, { t, source });
      const row = footerRow(node);
      assert.ok(row, 'footer renders with a raw-key translator');
      assert.equal(textOf(byClass(row, 'dshmu-history-prev')[0]), '上一天');
      assert.equal(textOf(byClass(row, 'dshmu-history-next')[0]), '下一天');
      assert.equal(byClass(row, 'dshmu-history-prev')[0].props['aria-label'], '前一天');
      assert.equal(byClass(row, 'dshmu-history-next')[0].props['aria-label'], '后一天');
      assert.equal(byClass(row, 'dshmu-history-date')[0].props['aria-label'], '选择日期，格式 YYYY-MM-DD；按浏览器时区选择自然日或自然周');
      assert.equal(row.props['aria-label'], '日/周时间导航');
      // 整页任何可见文本/aria/title 都不许漏出裸键
      allTexts(node).forEach((text) => {
        assert.equal(/^[a-zA-Z][\w-]*(\.[a-zA-Z][\w-]*)+$/.test(text.trim()), false, 'raw key leaked as text: ' + text);
        assert.equal(/\b(history|chart|tab|table|page|update|error|note)\.[a-z]/.test(text), false, 'raw key inside text: ' + text);
      });
    });
  }
  // 插值键在宿主只回吐模板时同样兜底
  await withNavigator(['zh-CN'], () => {
    const t = T.createTranslator(mkCtx((key) => key));
    assert.equal(t('chart.page', { page: 2, count: 3 }), '第 2 / 3 页');
    assert.equal(t('cell.unknownPart', { count: 5 }), '含未知 5');
    assert.equal(t('tab.day'), '日');
    assert.equal(t('nope.missing.key'), 'nope.missing.key', 'a key with no dictionary entry stays visible');
  });
});

await test('v0.2.4 scenario: yesterday → prev → next back to live, chart + table follow the same window', async () => {
  await withNavigator(['zh-CN'], async () => {
    const t = T.createTranslator(undefined);
    const today = T.todayCivilDate('UTC');
    const yesterday = T.shiftCivilDate(today, -1);
    const jump = T.shiftCivilDate(today, -4);
    const fetchMock = mockFetch();
    const source = T.createSummarySource({ endpoint: '/x', getTz: () => 'UTC', fetchImpl: fetchMock });
    source.setPeriod('day');
    const { frame, node } = renderFrame(T.ModelUsagePage, { t, source });
    frame.effects[0]();
    assert.equal(fetchMock.calls.length, 1);
    assert.ok(fetchMock.calls[0].url.includes('period=day'), 'live day request carries no date');
    assert.ok(!fetchMock.calls[0].url.includes('date='));
    fetchMock.calls[0].resolveWith({
      ...PAYLOAD_DAY,
      tz: 'UTC',
      enabledAt: '2020-01-01T00:00:00.000Z',
      totals: { ...PAYLOAD_DAY.totals, totalTokens: 2590 },
      timeline: dayTimelineOf([pt(today + 'T00:00:00.000Z', [tv('provider-a', 'model-alpha', 2590)])]),
    });
    await flush();
    let view = renderWithFrame(frame, T.ModelUsagePage, { t, source });
    let row = footerRow(view.node);
    assert.equal(textOf(row), '上一天下一天');
    assert.equal(byClass(row, 'dshmu-history-date')[0].props.value, today);
    assert.ok(textOf(view.node).includes('2.59K'), 'live table shows the live total');

    // 用户点「上一天」
    byClass(row, 'dshmu-history-prev')[0].props.onClick();
    assert.equal(fetchMock.calls.length, 2);
    assert.ok(fetchMock.calls[1].url.includes('date=' + yesterday), 'arrow drives the request: ' + fetchMock.calls[1].url);
    fetchMock.calls[1].resolveWith({
      ...PAYLOAD_DAY,
      tz: 'UTC',
      enabledAt: '2020-01-01T00:00:00.000Z',
      date: yesterday,
      windowStart: yesterday + 'T00:00:00.000Z',
      windowEnd: today + 'T00:00:00.000Z',
      clipped: false,
      totals: { ...PAYLOAD_DAY.totals, totalTokens: 1234 },
      rows: [{ provider: 'provider-a', model: 'model-alpha', requests: 3, unknownRequests: 0, uncachedInputTokens: 400, cacheReadTokens: 300, cacheWriteTokens: 90, outputTokens: 444, totalTokens: 1234 }],
      timeline: dayTimelineOf([pt(yesterday + 'T05:00:00.000Z', [tv('provider-a', 'model-alpha', 1234)])]),
    });
    await flush();
    view = renderWithFrame(frame, T.ModelUsagePage, { t, source });
    row = footerRow(view.node);
    assert.equal(row.props['data-history'], 'selected');
    assert.ok(textOf(view.node).includes('1.23K'), 'table follows the navigated window');
    assert.ok(textOf(byClass(view.node, 'dshmu-chart-total')[0]).includes('1.23K'), 'chart subtotal follows');
    assert.equal(byClass(row, 'dshmu-history-date')[0].props.value, yesterday, 'date box shows the day in view');
    assert.equal(byClass(row, 'dshmu-history-next')[0].props.disabled, false);

    // 「下一天」回到实时：请求里不带 date
    byClass(row, 'dshmu-history-next')[0].props.onClick();
    assert.ok(!fetchMock.calls[2].url.includes('date='), 'back to live drops the date: ' + fetchMock.calls[2].url);
    fetchMock.calls[2].resolveWith({
      ...PAYLOAD_DAY,
      tz: 'UTC',
      enabledAt: '2020-01-01T00:00:00.000Z',
      timeline: dayTimelineOf([pt(today + 'T00:00:00.000Z', [tv('provider-a', 'model-alpha', 2590)])]),
    });
    await flush();
    view = renderWithFrame(frame, T.ModelUsagePage, { t, source });
    row = footerRow(view.node);
    assert.equal(footerRow(view.node).props['data-history'], 'live');
    assert.equal(byClass(row, 'dshmu-history-next')[0].props.disabled, true);

    // 直接在日期框里跳到更早的一天
    byClass(row, 'dshmu-history-date')[0].props.onChange({ target: { value: jump } });
    assert.ok(fetchMock.calls[3].url.includes('date=' + jump), 'date box drives the request: ' + fetchMock.calls[3].url);
    fetchMock.calls[3].resolveWith({
      ...PAYLOAD_DAY,
      tz: 'UTC',
      enabledAt: '2020-01-01T00:00:00.000Z',
      date: jump,
      windowStart: jump + 'T00:00:00.000Z',
      windowEnd: T.shiftCivilDate(jump, 1) + 'T00:00:00.000Z',
      clipped: false,
      totals: { ...PAYLOAD_DAY.totals, totalTokens: 700 },
      timeline: dayTimelineOf([pt(jump + 'T09:00:00.000Z', [tv('provider-a', 'model-alpha', 700)])]),
    });
    await flush();
    view = renderWithFrame(frame, T.ModelUsagePage, { t, source });
    row = footerRow(view.node);
    assert.ok(textOf(view.node).includes('700'), 'table + chart show the jumped day');
    assert.equal(byClass(row, 'dshmu-history-date')[0].props.value, jump);
    assert.equal(byClass(row, 'dshmu-history-prev')[0].props.disabled, false);
    assert.equal(byClass(row, 'dshmu-history-next')[0].props['data-nav-target'], T.shiftCivilDate(jump, 1));
  });
});

await test('v0.2.4 scenario: switching day→week→total keeps each footer independent', async () => {
  await withNavigator(['zh-CN'], async () => {
    const t = T.createTranslator(undefined);
    const today = T.todayCivilDate('UTC');
    const weekSnapshot = daySnapshot({
      period: 'week',
      date: T.shiftCivilDate(today, -10),
      enabledAt: '2020-01-01T00:00:00.000Z',
      timeline: makeTimeline('day', [pt(T.shiftCivilDate(today, -13) + 'T00:00:00.000Z', [tv('provider-a', 'model-alpha', 5)])]),
    });
    const weekView = renderFrame(T.ModelUsagePage, { t, source: fakeSource(weekSnapshot) });
    assert.equal(footerRow(weekView.node).props['data-period'], 'week');
    assert.equal(textOf(byClass(footerRow(weekView.node), 'dshmu-history-prev')[0]), '上一周');
    const totalView = renderFrame(T.ModelUsagePage, {
      t,
      source: fakeSource(readySnapshot({
        ...PAYLOAD_TOTAL,
        timeline: makeTimeline('month', [pt('2026-11-01T00:00:00.000Z', [tv('provider-a', 'model-alpha', 5)])]),
      }, 'total', null, null)),
    });
    assert.equal(footerRow(totalView.node), null, 'total has no day/week nav');
    // 0.2.8：total 的一页四段（这里 pageCount=1）不再画分页按钮，页脚行只剩粒度开关 + 表格说明。
    const totalRow = byClass(totalView.node, 'dshmu-chart-pager')[0];
    assert.ok(totalRow, 'total keeps its footer row');
    assert.equal(byClass(totalRow, 'dshmu-page-prev').length, 0, 'no pager buttons on a single page');
    assert.equal(byClass(totalRow, 'dshmu-chart-grain').length, 1, 'total footer carries the grain switch');
    assert.equal(textOf(byClass(totalRow, 'dshmu-chart-note')[0]), '表格始终显示当前周期全量数据。');
  });
});


await test('page (zh): loading / error / empty states with retry', async () => {
  await withNavigator(['zh-CN'], async () => {
    const t = T.createTranslator(undefined);

    const loading = mockFetch();
    const loadingSource = T.createSummarySource({ endpoint: '/x', getTz: () => 'UTC', fetchImpl: loading });
    loadingSource.ensureLoaded();
    const loadingView = renderFrame(T.ModelUsagePage, { t, source: loadingSource });
    assert.ok(textOf(loadingView.node).includes('加载中…'));
    // v0.2.5：根是滚动壳，aria-busy 仍挂在内容列上。
    assert.equal(loadingView.node.props.className, 'dshmu-shell', 'page root is the scroll shell');
    assert.equal(byClass(loadingView.node, 'dshmu-page')[0].props['aria-busy'], true);
    assert.equal(byClass(loadingView.node, 'dshmu-header')[0].props.className, 'dshmu-header');
    assert.equal(byClass(loadingView.node, 'dshmu-refresh')[0].props.disabled, true);
    assert.equal(byTag(loadingView.node, 'table').length, 0);

    const err = mockFetch();
    const errSource = T.createSummarySource({ endpoint: '/x', getTz: () => 'UTC', fetchImpl: err });
    errSource.ensureLoaded();
    err.calls[0].resolveStatus(404);
    await flush();
    const errView = renderFrame(T.ModelUsagePage, { t, source: errSource });
    const errorBox = byClass(errView.node, 'dshmu-error')[0];
    assert.ok(errorBox);
    assert.ok(textOf(errorBox).includes('加载失败'));
    assert.ok(textOf(errorBox).includes('服务返回 404'));
    const retry = byClass(errorBox, 'dshmu-refresh')[0];
    assert.equal(textOf(retry), '重试');
    retry.props.onClick();
    assert.equal(err.calls.length, 2);
    err.calls[1].resolveWith(PAYLOAD_TOTAL);
    await flush();
    assert.equal(errSource.getSnapshot().view.kind, 'ready');

    const emptySource = (await makeReadySource({ ...PAYLOAD_TOTAL, rows: [] })).source;
    const emptyView = renderFrame(T.ModelUsagePage, { t, source: emptySource });
    assert.ok(textOf(emptyView.node).includes('暂无用量记录'));
    assert.ok(textOf(emptyView.node).includes('插件启用后产生的新用量会显示在这里'));
    assert.equal(byTag(emptyView.node, 'table').length, 0);
  });
});

await test('page (en): localized headers, English note, tabs stay 总/月/周/日', async () => {
  await withNavigator(['en-US'], async () => {
    const t = T.createTranslator(undefined);
    const { source } = await makeReadySource();
    const { node } = renderFrame(T.ModelUsagePage, { t, source });
    const head = byTag(node, 'th').map(textOf);
    assert.deepEqual(head, ['Provider', 'Actual model', 'Requests', 'Uncached input', 'Cache read', 'Cache write', 'Output', 'Total tokens']);
    assert.deepEqual(byClass(node, 'dshmu-tab').map((tab) => textOf(tab)), ['总', '月', '周', '日']);
    assert.ok(textOf(byClass(node, 'dshmu-footnote')[0]).includes('Only usage recorded after the plugin was enabled'));
    assert.equal(textOf(byTag(node, 'h2')[0]), 'Model usage');
  });
});

await test('chart frame: fixed 720×240 for 1/2/3/24 points; x positions match spec', async () => {
  await withNavigator(['zh-CN'], async () => {
    const sizes = [1, 2, 3, 24];
    const frames = [];
    for (const n of sizes) {
      const points = [];
      for (let i = 0; i < n; i++) {
        points.push(pt('2026-11-21T' + String(10 + (i % 10)).padStart(2, '0') + ':00:00+08:00', [
          tv('provider-a', 'model-alpha', 1000 + i * 1000),
        ]));
      }
      const timeline = makeTimeline('hour', points);
      const { node } = renderChart(timeline);
      const svg = chartSvg(node);
      assert.equal(svg.props.viewBox, '0 0 720 240');
      assert.equal(svg.props.width, 720);
      assert.equal(svg.props.height, 240);
      const circles = chartPoints(node);
      assert.equal(circles.length, n, 'one marker per known point at n=' + n);
      const xs = circles.map((c) => c.props.cx);
      assert.deepEqual(xs, T.xPositions(n));
      frames.push(svg.props);
    }
    assert.deepEqual(frames[0].viewBox, frames[3].viewBox);
    assert.equal(frames[0].width, frames[3].width);
    assert.equal(frames[0].height, frames[3].height);
  });
});

await test('chart: 25 points → page 2 has one centered node; pager + table stay full', async () => {
  await withNavigator(['zh-CN'], async () => {
    const t = T.createTranslator(undefined);
    const points25 = [];
    for (let i = 0; i < 25; i++) {
      points25.push(pt('2026-11-' + String(i + 1).padStart(2, '0') + 'T00:00:00+08:00', [
        tv('provider-a', 'model-alpha', (i + 1) * 100),
      ]));
    }
    const normalized = T.normalizeTimeline({ unit: 'day', page: 1, pageCount: 2, pageSize: 24, points: points25 });
    assert.equal(normalized.points.length, 24);
    assert.equal(normalized.page, 1);
    assert.equal(normalized.pageCount, 2);

    const page2Timeline = makeTimeline('day', [
      pt('2026-11-25T00:00:00+08:00', [tv('provider-a', 'model-alpha', 2500)]),
    ], 2, 2);
    const { payload, source } = chartSource(page2Timeline, { page: 1 });
    const { node } = renderFrame(T.ModelUsagePage, { t, source });
    const chart = byClass(node, 'dshmu-chart')[0];
    assert.ok(chart);
    const circles = chartPoints(chart);
    assert.equal(circles.length, 1);
    assert.equal(circles[0].props.cx, (T.CHART.left + T.CHART.width - T.CHART.right) / 2);
    assert.equal(textOf(byClass(chart, 'dshmu-page-info')[0]), '第 2 / 2 页');
    const prev = byClass(chart, 'dshmu-page-prev')[0];
    assert.equal(prev.props.disabled, false);
    prev.props.onClick();
    assert.deepEqual(source.calls[source.calls.length - 1], { kind: 'page', value: 1 });
    const latest = byClass(chart, 'dshmu-page-latest')[0];
    assert.ok(latest);
    latest.props.onClick();
    assert.deepEqual(source.calls[source.calls.length - 1], { kind: 'page', value: null });

    // 表格仍是当前周期全量：两行，且与无 timeline 的表格一致
    const rows = byTag(chart.parent || node, 'tbody')[0].children.filter((r) => r.tag === 'tr');
    assert.equal(rows.length, 2);
    assert.ok(textOf(rows[0]).includes('provider-a'));
    assert.ok(textOf(rows[0]).includes('112K'));
    assert.equal(payload.timeline.pageCount, 2);
  });
});

await test('chart: multiple providers get distinct stable colors; legend toggles only chart', async () => {
  await withNavigator(['zh-CN'], async () => {
    const t = T.createTranslator(undefined);
    const timeline = makeTimeline('day', [
      pt('2026-11-20T00:00:00+08:00', [
        tv('provider-a', 'model-alpha', 1000, 2),
        tv('provider-b', 'model-beta', 500, 1),
      ]),
      pt('2026-11-21T00:00:00+08:00', [
        tv('provider-a', 'model-alpha', 2000, 3),
      ]),
      pt('2026-11-22T00:00:00+08:00', [
        tv('provider-a', 'model-alpha', null, 1, 1),
        tv('provider-b', 'model-beta', 700, 2),
      ]),
    ]);
    const overlapModel = T.buildChartModel(makeTimeline('day', [
      pt('2026-11-20T00:00:00+08:00', [
        tv('provider-a', 'model-alpha', 2000),
        tv('provider-b', 'model-beta', 2000),
      ]),
    ]));
    // v0.2.13：纵轴现在必须容得下总量线（该桶 2000+2000=4000），否则总线一画出来就被裁掉。
    // 但「独立序列不堆叠」这条不变：模型仍然画在自己的 2000 高度上，只有轴变高。
    assert.equal(overlapModel.y.max, 4000, 'y-axis must cover the per-bucket total line');
    {
      const plotHeight = T.CHART.height - T.CHART.top - T.CHART.bottom;
      assert.ok(Math.abs(T.chartYFor(overlapModel, 4000) - T.CHART.top) < 1e-6,
        'total reaches the top of the plot, not beyond it');
      assert.ok(Math.abs(T.chartYFor(overlapModel, 2000) - (T.CHART.top + plotHeight / 2)) < 1e-6,
        'model series still plots its own value: series are not stacked');
    }

    const colorA = T.colorForSeries('provider-a', 'model-alpha');
    const colorB = T.colorForSeries('provider-b', 'model-beta');
    assert.notEqual(colorA, colorB);
    assert.equal(T.colorForSeries('provider-a', 'model-alpha'), colorA);
    assert.equal(T.colorForSeries('provider-b', 'model-beta'), colorB);

    const props = { timeline, tz: 'Asia/Shanghai', t, requestedPage: null };
    const first = renderFrame(T.UsageChart, props);
    const legend = byClass(first.node, 'dshmu-legend-item');
    // v0.2.13：图例多出一条「总量（本页逐桶）」，模型条目本身仍是两个。
    assert.equal(legend.length, 3);
    assert.ok(textOf(legend[0]).includes('provider'));
    assert.equal(chartPoints(first.node).length, 4); // A 2 known + B 2 known
    const swatches = byClass(first.node, 'dshmu-swatch');
    assert.equal(swatches.length, 3, 'two model swatches + the total swatch');
    assert.ok(swatches.some((s) => s.props.style.background === colorA));
    assert.ok(swatches.some((s) => s.props.style.background === colorB));

    const target = legend.find((item) => textOf(item).includes('provider-b'));
    assert.equal(target.props['aria-pressed'], true);
    target.props.onClick();
    const second = renderWithFrame(first.frame, T.UsageChart, props);
    assert.equal(byClass(second.node, 'dshmu-legend-item').length, 3, 'legend keeps all entries (2 models + total)');
    assert.equal(
      byClass(second.node, 'dshmu-legend-item').find((item) => textOf(item).includes('provider-b')).props['aria-pressed'],
      false,
    );
    assert.equal(chartPoints(second.node).length, 2, 'only provider-a markers remain');
    const aLegend = byClass(second.node, 'dshmu-legend-item').find((item) => textOf(item).includes('provider-a'));
    aLegend.props.onClick();
    const third = renderWithFrame(first.frame, T.UsageChart, props);
    // v0.2.15 改口径：隐藏全部模型之后，「模型点」归零，但总量点必须留在图上——
    // 这正是用户当初要的东西（周一只剩一个日桶时也要能点开看总量）。
    assert.equal(chartPoints(third.node).length, 0, 'no model marker survives hiding every model');
    assert.equal(totalMarkers(third.node).length, 3, 'the total keeps one marker per known bucket');
    assert.equal(totalPointNodes(third.node).length, 3, '…each of them focusable');
    assert.equal(totalHits(third.node).length, 3, '…each with its own hot zone');
    // v0.2.13：隐藏全部模型不再清空画布——总量线独立于图例隐藏，仍然画着，
    // 上方给一句「已隐藏全部模型曲线」的提示（不再是「已隐藏全部图例」的空态）。
    assert.ok(!textOf(third.node).includes('已隐藏全部图例'), 'the all-hidden empty state is gone');
    assert.ok(textOf(third.node).includes('已隐藏全部模型曲线'), 'hint that models are hidden but the total remains');
    const surviving = byClass(third.node, 'dshmu-series-line');
    assert.equal(surviving.length, 1, 'only the total path survives hiding every model');
    assert.equal(surviving[0].props['data-dshmu-total'], 'true');
    assert.equal(chartPoints(third.node).length, 0);
    // 总量自己的图例开关关掉它：点、热区、可聚焦元素一起消失（0.2.15 之后这才是「隐藏」该有的样子）。
    // 再把总量线也关掉，才回到 0.2.x 的「已隐藏全部图例」空态。
    byClass(third.node, 'dshmu-legend-item')
      .find((item) => item.props['data-dshmu-total'] === 'true')
      .props.onClick();
    const fourth = renderWithFrame(first.frame, T.UsageChart, props);
    assert.equal(chartSvg(fourth.node), null, 'everything hidden: no chart canvas');
    assert.ok(textOf(fourth.node).includes('已隐藏全部图例'));
  });
});

await test('tooltip/aria: chart markers, subtotal, y-axis and table tokens keep exact integers', async () => {
  await withNavigator(['zh-CN'], async () => {
    const t = T.createTranslator(undefined);
    const timeline = makeTimeline('day', [
      pt('2026-11-20T00:00:00+08:00', [tv('provider-a', 'model-alpha', 178258, 100, 5)]),
    ]);
    const { node } = renderChart(timeline);
    const circles = chartPoints(node);
    assert.equal(circles.length, 1);
    assert.ok(textOf(circles[0].children.find((c) => c.tag === 'title')).includes('178,258'));
    assert.ok(String(circles[0].props['aria-label']).includes('178,258'));
    const total = byClass(node, 'dshmu-chart-total')[0];
    assert.equal(total.props.title, '178,258');
    assert.equal(textOf(total), '178.26K');
    const yTitles = byTag(node, 'text').map((text) => text.props.title).filter(Boolean);
    assert.ok(yTitles.includes('200,000'), 'y tick grouped exact title: ' + yTitles.join(','));

    const { source } = await makeReadySource(payloadWithTimeline(timeline));
    const page = renderFrame(T.ModelUsagePage, { t, source });
    const tokenCells = byClass(page.node, 'dshmu-token');
    assert.ok(tokenCells.some((cell) => cell.props.title === '178,258'));
  });
});

await test('chart: explicit null breaks line, sparse missing does not draw 0, unknown states', async () => {
  await withNavigator(['zh-CN'], async () => {
    const t = T.createTranslator(undefined);
    const starts = [
      '2026-11-17T00:00:00+08:00',
      '2026-11-18T00:00:00+08:00',
      '2026-11-19T00:00:00+08:00',
      '2026-11-20T00:00:00+08:00',
      '2026-11-21T00:00:00+08:00',
    ];
    const timeline = makeTimeline('day', [
      pt(starts[0], [tv('provider-a', 'model-alpha', 100)]),
      pt(starts[1], [tv('provider-a', 'model-alpha', 200)]),
      pt(starts[2], [tv('provider-a', 'model-alpha', null), tv('provider-b', 'model-beta', 50)]),
      pt(starts[3], [tv('provider-a', 'model-alpha', 400)]),
      pt(starts[4], [tv('provider-a', 'model-alpha', 500)]),
    ]);
    const model = T.buildChartModel(timeline);
    const a = model.series.find((s) => s.provider === 'provider-a');
    assert.deepEqual(a.values, [100, 200, null, 400, 500]);
    const segments = T.splitSeriesValues(a.values);
    assert.equal(segments.length, 2);
    assert.deepEqual(segments[0].map((s) => s.index), [0, 1]);
    assert.deepEqual(segments[1].map((s) => s.index), [3, 4]);
    const b = model.series.find((s) => s.provider === 'provider-b');
    assert.deepEqual(b.values, [undefined, undefined, 50, undefined, undefined]);
    assert.equal(T.splitSeriesValues(b.values).length, 1);
    assert.equal(T.formatTokenCompact(undefined), '');

    const { node } = renderChart(timeline);
    const paths = byClass(node, 'dshmu-series-line');
    const aPaths = paths.filter((p) => p.props.stroke === T.colorForSeries('provider-a', 'model-alpha'));
    assert.equal(aPaths.length, 2, 'null splits the provider-a line into two segments');
    const circles = chartPoints(node);
    assert.equal(circles.length, 5); // A 4 known + B 1, no marker at null
    const subtotal = T.summarizeTimelinePage(timeline);
    assert.equal(subtotal.total, 1250);
    assert.equal(subtotal.unknownCount, 1);

    const allUnknown = makeTimeline('hour', [pt('2026-11-21T10:00:00+08:00', [tv('p', 'm', null)])]);
    const unknownView = renderChart(allUnknown);
    assert.equal(chartPoints(unknownView.node).length, 0);
    assert.ok(textOf(unknownView.node).includes('趋势数值均未知'));

    const empty = renderChart(makeTimeline('hour', []));
    assert.ok(textOf(empty.node).includes('该周期暂无趋势数据'));
    assert.equal(chartSvg(empty.node), null);

    // requests 缺失同样不是 0：小计保留「含未知 n」提示
    const reqTimeline = makeTimeline('hour', [
      pt('2026-11-21T10:00:00+08:00', [tv('p', 'm', 100, null, 3)]),
    ]);
    const reqUnknown = renderChart(reqTimeline);
    assert.ok(textOf(reqUnknown.node).includes('含未知 3'));
    assert.equal(T.summarizeTimelinePage(reqTimeline).requests, 0);
  });
});

await test('page: missing timeline still shows table; timeline page does not alter table rows', async () => {
  await withNavigator(['zh-CN'], async () => {
    const t = T.createTranslator(undefined);
    const plain = renderFrame(T.ModelUsagePage, { t, source: fakeSource(readySnapshot(PAYLOAD_TOTAL)) });
    assert.equal(byClass(plain.node, 'dshmu-chart').length, 0);
    assert.equal(byTag(plain.node, 'table').length, 1);

    const timeline = makeTimeline('day', [
      pt('2026-11-21T00:00:00+08:00', [tv('provider-a', 'model-alpha', 112000)]),
      pt('2026-11-22T00:00:00+08:00', [tv('provider-b', 'model-beta', 66258)]),
    ], 1, 3);
    const paged = fakeSource(readySnapshot(payloadWithTimeline(timeline), 'total', 1));
    const withChart = renderFrame(T.ModelUsagePage, { t, source: paged });
    assert.equal(byClass(withChart.node, 'dshmu-chart').length, 1);
    assert.equal(byTag(withChart.node, 'table').length, 1);
    const headers = byTag(withChart.node, 'th').map(textOf);
    assert.deepEqual(headers, ['供应商', '实际模型', '请求数', '未缓存输入', '缓存读', '缓存写', '输出', '总 Token']);
    const bodyRows = byTag(withChart.node, 'tbody')[0].children.filter((r) => r.tag === 'tr');
    assert.equal(bodyRows.length, 2);
    assert.ok(textOf(bodyRows[0]).includes('provider-a'));
    assert.ok(textOf(withChart.node).includes('第 1 / 3 页'));
    const next = byClass(withChart.node, 'dshmu-page-next')[0];
    assert.equal(next.props.disabled, false);
    next.props.onClick();
    assert.deepEqual(paged.calls[paged.calls.length - 1], { kind: 'page', value: 2 });
  });
});

await test('auto refresh: scheduled only on latest page, visibility cleanup, no forced jump on old page', async () => {
  await withNavigator(['zh-CN'], async () => {
    const t = T.createTranslator(undefined);
    const timeline = makeTimeline('hour', [
      pt('2026-11-21T12:00:00+08:00', [tv('provider-a', 'model-alpha', 1000)]),
    ]);
    const latest = fakeSource(readySnapshot(payloadWithTimeline(timeline), 'total', null));
    const doc = fakeDocument('visible');
    await withDocument(doc, () => {
      const { frame } = renderFrame(T.ModelUsagePage, { t, source: latest });
      assert.equal(frame.effects.length, 3, 'subscription + auto-refresh + local-update effects');
      const cleanup = frame.effects[1]();
      assert.equal(typeof cleanup, 'function');
      assert.ok(doc.listeners.has('visibilitychange'));
      cleanup();
      assert.equal(doc.listeners.has('visibilitychange'), false);
    });

    // 隐藏时不安排定时器（仍会注册可见性监听，以便回到可见时刷新）
    const hiddenDoc = fakeDocument('hidden');
    await withDocument(hiddenDoc, () => {
      const { frame } = renderFrame(T.ModelUsagePage, { t, source: latest });
      const cleanup = frame.effects[1]();
      assert.equal(typeof cleanup, 'function');
      cleanup();
    });

    // 显式回看旧页：不调度自动刷新（避免被强制跳回）
    const old = fakeSource(readySnapshot(payloadWithTimeline(timeline), 'total', 1));
    const oldDoc = fakeDocument('visible');
    await withDocument(oldDoc, () => {
      const { frame } = renderFrame(T.ModelUsagePage, { t, source: old });
      assert.equal(frame.effects[1](), undefined);
      assert.equal(oldDoc.listeners.has('visibilitychange'), false);
    });

    // 历史日期窗口不调度自动刷新（只刷新实时当前窗口）。
    const dated = fakeSource(readySnapshot(
      payloadWithTimeline(timeline), 'day', null, '2026-11-20',
    ));
    const datedDoc = fakeDocument('visible');
    await withDocument(datedDoc, () => {
      const { frame } = renderFrame(T.ModelUsagePage, { t, source: dated });
      assert.equal(frame.effects[1](), undefined);
      assert.equal(datedDoc.listeners.has('visibilitychange'), false);
    });

    // 定时器到点确实刷新当前页，并继续排下一次（不依赖重新挂载）
    const realSetTimeout = globalThis.setTimeout;
    const realClearTimeout = globalThis.clearTimeout;
    const timers = [];
    globalThis.setTimeout = (fn, delay) => {
      timers.push({ fn, delay, cleared: false });
      return timers.length;
    };
    globalThis.clearTimeout = (id) => {
      const timer = timers[id - 1];
      if (timer) timer.cleared = true;
    };
    try {
      const timerDoc = fakeDocument('visible');
      await withDocument(timerDoc, () => {
        const { frame } = renderFrame(T.ModelUsagePage, { t, source: latest });
        const cleanup = frame.effects[1]();
        assert.equal(timers.length, 1);
        assert.ok(timers[0].delay > 0 && timers[0].delay <= 5 * 60 * 1000);
        timers[0].fn();
        assert.ok(latest.calls.some((call) => call.kind === 'refresh'), 'timer must refresh while visible');
        assert.equal(timers.length, 2, 'timer must schedule the next check');
        cleanup();
        assert.equal(timers[1].cleared, true);
      });
    } finally {
      globalThis.setTimeout = realSetTimeout;
      globalThis.clearTimeout = realClearTimeout;
    }

    assert.equal(T.pageIsVisible(), true);
    await withDocument(fakeDocument('hidden'), () => assert.equal(T.pageIsVisible(), false));
  });
});


/* ---------------- v0.2.1 交互与分组精确值 ---------------- */

await test('chart point node: grouped exact value, halo/visible/hit circles, hit radius > visible', async () => {
  const timeline = makeTimeline('day', [
    pt('2026-11-21T00:00:00+08:00', [tv('provider-a', 'model-alpha', 1234567, 3)]),
  ]);
  const { node } = renderChart(timeline);
  const nodes = pointNodes(node);
  // v0.2.15：同一个已知桶现在有两个节点——模型点 + 总量点（这个桶只有 a 上报，两者数值相同）。
  assert.equal(modelPointNodes(node).length, 1, 'one model point node for one known value');
  assert.equal(totalPointNodes(node).length, 1, '…plus one total point for the same bucket');
  const g = nodes[0];
  assert.equal(isTotalNode(g), false, 'model points come first: DOM/Tab order unchanged for ordinary points');
  const key = seriesOf('provider-a', 'model-alpha');
  assert.equal(String(g.props.className).includes('dshmu-point-node'), true);
  assert.equal(g.props['data-dshmu-point'], 'true');
  assert.equal(g.props['data-dshmu-point-index'], 0);
  assert.equal(g.props['data-dshmu-series'], key);
  assert.equal(g.props['data-dshmu-key'], key);
  assert.equal(g.props['data-dshmu-value'], '1234567', 'raw value stays ungrouped');
  assert.equal(g.props['data-dshmu-value-exact'], '1,234,567');
  assert.equal(g.props['data-state'], 'idle');
  assert.equal(g.props.role, 'button');
  assert.equal(g.props.tabIndex, 0, 'every point must be Tab-focusable');
  assert.equal(g.props['aria-pressed'], false);
  assert.equal(g.props['aria-describedby'], undefined, 'idle point has no tooltip description');
  assert.ok(String(g.props['aria-label']).includes('1,234,567 tokens'), 'aria-label grouped: ' + g.props['aria-label']);
  assert.equal(/1234567 tokens/.test(String(g.props['aria-label'])), false, 'no bare exact integer in aria-label');

  const circles = g.children.filter((child) => child.kind === 'el' && child.tag === 'circle');
  assert.deepEqual(circles.map((c) => String(c.props.className)), [
    'dshmu-point-halo', 'dshmu-point', 'dshmu-hit',
  ], 'paint order: halo below visible point below transparent hit target');
  const halo = circles[0];
  const visible = circles[1];
  const hit = circles[2];
  assert.equal(halo.props.r, 7);
  assert.equal(visible.props.r, 3);
  assert.equal(hit.props.r, 11);
  assert.equal(hit.props.fill, 'transparent');
  assert.equal(hit.props.pointerEvents, 'all', 'hit circle must receive pointer events even without CSS');
  assert.equal(hit.props['data-dshmu-hit'], 'true');
  assert.equal(hit.props['aria-hidden'], true);
  assert.ok(Number(hit.props.r) > Number(visible.props.r), 'hit target larger than visible point');
  assert.equal(T.POINT_RADIUS, 3);
  assert.equal(T.POINT_HALO_RADIUS, 7);
  assert.equal(T.POINT_HIT_RADIUS, 11);
  // v0.2.16：total 键保留，但值与普通可见点相同 —— 总量线不再有任何专属尺寸。
  assert.deepEqual(T.UI_CONTRACT.radius, { visible: 3, halo: 7, hit: 11, total: 3 });
  assert.equal(T.TOTAL_POINT_RADIUS, 3, '0.2.16: the total point has no size tier of its own');
  assert.equal(T.TOTAL_POINT_RADIUS, T.POINT_RADIUS,
    'TOTAL_POINT_RADIUS is an alias of POINT_RADIUS: re-specialising it must fail here first');
  assert.equal(T.UI_CONTRACT.radius.total, T.UI_CONTRACT.radius.visible, '…and the contract says the same');
  assert.equal(T.UI_CONTRACT.totalPoint, '.dshmu-total-point');
  assert.equal(T.UI_CONTRACT.point, '.dshmu-point-node');
  assert.equal(T.UI_CONTRACT.tooltip, '.dshmu-chart-tooltip');
  assert.equal(T.TOOLTIP_ID, 'dshmu-chart-tooltip');
  assert.equal(textOf(visible.children.find((c) => c.tag === 'title')).includes('1,234,567'), true);
  assert.equal(String(visible.props['aria-label']).includes('1,234,567'), true);
  assert.equal(tooltipNode(node), null, 'no tooltip while idle');

  // 纯函数：可见半径外、热区半径内仍命中；热区外不命中；边界 = 半径算命中。
  const model = T.buildChartModel(timeline);
  const targets = T.collectPointHitTargets(model, model.series);
  assert.equal(targets.length, 1);
  assert.deepEqual(Object.keys(targets[0]).sort(), ['index', 'seriesKey', 'value', 'x', 'y']);
  const target = targets[0];
  assert.equal(target.seriesKey, key);
  assert.equal(target.index, 0);
  assert.equal(target.value, 1234567);
  assert.equal(T.nearestPointAt(targets, target.x + 6, target.y, 11), target, '6px > visible r=3 but inside hit r=11');
  assert.equal(T.nearestPointAt(targets, target.x + 11, target.y, 11), target, 'radius boundary is inclusive');
  assert.equal(T.nearestPointAt(targets, target.x + 11.01, target.y, 11), null, 'outside hit radius misses');
  assert.equal(T.nearestPointAt(targets, target.x + 3.01, target.y, 0), target, 'radius <= 0 falls back to POINT_HIT_RADIUS');
  assert.equal(T.nearestPointAt(targets, target.x + 12, target.y, 0), null, 'fallback radius still has an outer bound');
});

await test('chart hover: pointer over hit-only area highlights point and shows exact grouped tooltip; leave clears', async () => {
  const timeline = makeTimeline('day', [
    pt('2026-11-21T00:00:00+08:00', [tv('provider-a', 'model-alpha', 1234567, 3)]),
  ]);
  const props = chartProps(timeline);
  const first = renderFrame(T.UsageChart, props);
  let node = first.node;
  let g = pointNodes(node)[0];
  const x = Number(g.props['data-dshmu-x']);
  const y = Number(g.props['data-dshmu-y']);

  // 6px 在可见 r=3 外、热区 r=11 内：命中，显示 hover 高亮 + tooltip。
  chartSvg(node).props.onPointerMove(pointerEvent(x + 6, y));
  node = rerenderChart(first.frame, props);
  g = pointNodes(node)[0];
  assert.equal(stateOf(g), 'hover');
  assert.equal(String(g.props.className).includes('is-hover'), true);
  assert.equal(g.props['aria-pressed'], false);
  assert.equal(g.props['aria-describedby'], undefined, 'hover tooltip is not aria-describedby');
  const halo = byClass(g, 'dshmu-point-halo')[0];
  assert.equal(halo.props.opacity, 1, 'halo visible on hover');
  assert.equal(halo.props.fillOpacity, 0.18);
  assert.equal(byClass(g, 'dshmu-point')[0].props.r, 3, 'visible radius must not grow');
  const tip = tooltipNode(node);
  assert.ok(tip, 'hover tooltip rendered');
  assert.equal(tip.props['data-state'], 'hover');
  assert.equal(tip.props.role, 'tooltip');
  assert.equal(tip.props['data-dshmu-point-index'], 0);
  assert.equal(tip.props['data-dshmu-series'], seriesOf('provider-a', 'model-alpha'));
  assert.equal(tip.props['data-dshmu-value-exact'], '1,234,567');
  assert.equal(tooltipValue(node), '1,234,567 tokens');
  assert.ok(String(tip.props.title).includes('1,234,567 tokens'));

  // 指针离开：hover 清，tooltip 消失。
  chartSvg(node).props.onPointerLeave();
  node = rerenderChart(first.frame, props);
  assert.equal(stateOf(pointNodes(node)[0]), 'idle');
  assert.equal(tooltipNode(node), null);

  // 热区外 12px：不进入 hover。
  chartSvg(node).props.onPointerMove(pointerEvent(x + 12, y));
  node = rerenderChart(first.frame, props);
  assert.equal(stateOf(pointNodes(node)[0]), 'idle');
  assert.equal(tooltipNode(node), null);

  // 坐标映射：clientX/Y + currentTarget rect（2x retina）也落在同一点；不依赖 dshmuX/Y 快捷口。
  const rectTarget = { getBoundingClientRect: () => ({ left: 0, top: 0, width: 1440, height: 480 }) };
  chartSvg(node).props.onPointerMove({
    clientX: x * 2,
    clientY: y * 2,
    currentTarget: rectTarget,
  });
  node = rerenderChart(first.frame, props);
  assert.equal(stateOf(pointNodes(node)[0]), 'hover', 'client coords map through viewBox');
  assert.equal(tooltipValue(node), '1,234,567 tokens');
});

await test('chart click: hit-area click pins; same point/blank/Esc clears without focused ghost; switch point', async () => {
  const timeline = interactionTimeline();
  const props = chartProps(timeline);
  const first = renderFrame(T.UsageChart, props);
  let node = first.node;
  const keyA = seriesOf('provider-a', 'model-alpha');
  const keyB = seriesOf('provider-b', 'model-beta');
  let gA = pointNodeFor(node, keyA, 0);
  let gB = pointNodeFor(node, keyB, 0);
  const xA = Number(gA.props['data-dshmu-x']);
  const yA = Number(gA.props['data-dshmu-y']);
  const xB = Number(gB.props['data-dshmu-x']);
  const yB = Number(gB.props['data-dshmu-y']);

  // 模拟真实鼠标：focus 先于 click；首点 click 固定。
  gA.props.onFocus();
  node = rerenderChart(first.frame, props);
  gA = pointNodeFor(node, keyA, 0);
  assert.equal(stateOf(gA), 'focused');
  assert.equal(tooltipNode(node).props['data-state'], 'focused');
  const clickA = pointerEvent(xA, yA);
  gA.props.onClick(clickA);
  assert.equal(clickA.__stopped.count, 1, 'point click stops propagation so svg blank handler does not clear');
  node = rerenderChart(first.frame, props);
  gA = pointNodeFor(node, keyA, 0);
  assert.equal(stateOf(gA), 'pinned');
  assert.equal(gA.props['aria-pressed'], true);
  assert.equal(gA.props['aria-describedby'], 'dshmu-chart-tooltip');
  assert.equal(tooltipNode(node).props['data-state'], 'pinned');
  assert.equal(tooltipNode(node).props['data-dshmu-series'], keyA);
  assert.equal(tooltipValue(node), '1,000 tokens');

  // 同点再次点击：pin 取消，focused/hover 也清；随后浏览器仍可能再发 focus，必须被抑制。
  gA.props.onClick(pointerEvent(xA, yA));
  node = rerenderChart(first.frame, props);
  gA = pointNodeFor(node, keyA, 0);
  assert.equal(stateOf(gA), 'idle');
  assert.equal(gA.props['aria-pressed'], false);
  assert.equal(gA.props['aria-describedby'], undefined);
  assert.equal(tooltipNode(node), null, 'tooltip must disappear on same-point unpin');
  gA.props.onFocus();
  node = rerenderChart(first.frame, props);
  assert.equal(stateOf(pointNodeFor(node, keyA, 0)), 'idle', 'suppressed focus must not resurrect tooltip');
  assert.equal(tooltipNode(node), null);

  // 点另一个点：切换 pin（不因 suppressed 受影响）。
  gB = pointNodeFor(node, keyB, 0);
  gB.props.onClick(pointerEvent(xB, yB));
  node = rerenderChart(first.frame, props);
  assert.equal(stateOf(pointNodeFor(node, keyA, 0)), 'idle');
  assert.equal(stateOf(pointNodeFor(node, keyB, 0)), 'pinned');
  assert.equal(tooltipValue(node), '1,005 tokens');

  // 空白点击：清 pin + focused + hover，tooltip 立即消失。
  const blank = pointerEvent(0, 0);
  chartSvg(node).props.onClick(blank);
  node = rerenderChart(first.frame, props);
  assert.equal(pointNodes(node).every((item) => stateOf(item) === 'idle'), true, 'all points idle after blank click');
  assert.equal(tooltipNode(node), null, 'blank click clears pinned tooltip');

  // 节点上 Esc（键盘可及）与 section 上 Esc 都取消。
  gA = pointNodeFor(node, keyA, 0);
  gA.props.onClick(pointerEvent(xA, yA));
  node = rerenderChart(first.frame, props);
  assert.equal(stateOf(pointNodeFor(node, keyA, 0)), 'pinned');
  gA = pointNodeFor(node, keyA, 0);
  const esc = keyEvent('Escape');
  gA.props.onKeyDown(esc);
  assert.equal(esc.__prevented.count, 1);
  assert.equal(esc.__stopped.count, 1);
  node = rerenderChart(first.frame, props);
  assert.equal(tooltipNode(node), null, 'node Esc clears pin');
  assert.equal(stateOf(pointNodeFor(node, keyA, 0)), 'idle');

  gA = pointNodeFor(node, keyA, 0);
  gA.props.onClick(pointerEvent(xA, yA));
  node = rerenderChart(first.frame, props);
  const section = byClass(node, 'dshmu-chart')[0];
  section.props.onKeyDown(keyEvent('Escape'));
  node = rerenderChart(first.frame, props);
  assert.equal(tooltipNode(node), null, 'section Esc clears pin');
  assert.equal(pointNodes(node).every((item) => stateOf(item) === 'idle'), true);
});

await test('chart focus/Tab: every point is tabbable in stable order, focus tooltip clears on blur', async () => {
  const timeline = interactionTimeline();
  const props = chartProps(timeline);
  const { frame, node } = renderFrame(T.UsageChart, props);
  const nodes = pointNodes(node);
  const model = T.buildChartModel(timeline);
  assert.equal(modelPointNodes(node).length, 6, '2 series x 3 points');
  assert.equal(totalPointNodes(node).length, 3, 'v0.2.15: one total point per bucket, same page');
  assert.equal(nodes.every((item) => item.props.tabIndex === 0), true, 'all point groups tabindex=0');
  assert.equal(nodes.every((item) => item.props.role === 'button'), true);
  const expected = [];
  model.series.forEach((series) => {
    for (let index = 0; index < series.values.length; index++) {
      if (series.values[index] !== null) expected.push(series.key + '#' + index);
    }
  });
  assert.deepEqual(modelPointNodes(node).map((item) => item.props['data-dshmu-series'] + '#' + item.props['data-dshmu-point-index']), expected,
    'Tab order = visible series stable order, then point index');
  // v0.2.15：总量点排在所有模型点之后进 Tab 顺序（模型点的既有语义不变），
  // 但它自己有 role=button / tabIndex=0 / aria-pressed，键盘走的是同一套 handler。
  assert.deepEqual(totalPointNodes(node).map((item) => item.props['data-dshmu-point-index']), [0, 1, 2]);
  assert.equal(nodes.slice(6).every(isTotalNode), true, 'the total is the last tabbable group');
  const totalFirst = totalPointNodes(node)[0];
  totalFirst.props.onFocus();
  const focusedTotal = rerenderChart(frame, props);
  assert.equal(stateOf(pointNodeFor(focusedTotal, T.TOTAL_SERIES_KEY, 0)), 'focused');
  assert.equal(pointNodeFor(focusedTotal, T.TOTAL_SERIES_KEY, 0).props['aria-describedby'], T.TOOLTIP_ID);
  assert.equal(tooltipNode(focusedTotal).props['data-dshmu-total'], 'true');
  assert.equal(tooltipValue(focusedTotal), '2,005 tokens', 'interactionTimeline bucket 0 = 1000 + 1005');
  pointNodeFor(focusedTotal, T.TOTAL_SERIES_KEY, 0).props.onBlur();
  const blurredTotal = rerenderChart(frame, props);
  assert.equal(tooltipNode(blurredTotal), null, 'blur clears the total tooltip exactly like a model point');

  const keyA = seriesOf('provider-a', 'model-alpha');
  const keyB = seriesOf('provider-b', 'model-beta');
  let gA = pointNodeFor(node, keyA, 0);
  gA.props.onFocus();
  let next = rerenderChart(frame, props);
  gA = pointNodeFor(next, keyA, 0);
  assert.equal(stateOf(gA), 'focused');
  assert.equal(gA.props['aria-describedby'], 'dshmu-chart-tooltip');
  assert.equal(gA.props['aria-pressed'], false);
  assert.equal(tooltipNode(next).props['data-state'], 'focused');
  assert.equal(tooltipValue(next), '1,000 tokens');

  // 未 blur 直接聚焦另一个点：焦点态只有一个。
  pointNodeFor(next, keyB, 0).props.onFocus();
  next = rerenderChart(frame, props);
  assert.equal(stateOf(pointNodeFor(next, keyA, 0)), 'idle');
  assert.equal(stateOf(pointNodeFor(next, keyB, 0)), 'focused');
  assert.equal(tooltipNode(next).props['data-dshmu-series'], keyB);

  pointNodeFor(next, keyB, 0).props.onBlur();
  next = rerenderChart(frame, props);
  assert.equal(stateOf(pointNodeFor(next, keyB, 0)), 'idle');
  assert.equal(tooltipNode(next), null, 'blur removes focused tooltip');
});

await test('chart keyboard: Enter/Space toggle pin with preventDefault; suppressed focus releases after real blur', async () => {
  const timeline = interactionTimeline();
  const props = chartProps(timeline);
  const first = renderFrame(T.UsageChart, props);
  const keyA = seriesOf('provider-a', 'model-alpha');
  let node = first.node;
  let gA = pointNodeFor(node, keyA, 0);
  gA.props.onFocus();
  node = rerenderChart(first.frame, props);
  gA = pointNodeFor(node, keyA, 0);

  const enter = keyEvent('Enter');
  gA.props.onKeyDown(enter);
  assert.equal(enter.__prevented.count, 1, 'Enter must prevent default');
  assert.equal(enter.__stopped.count, 1);
  node = rerenderChart(first.frame, props);
  assert.equal(stateOf(pointNodeFor(node, keyA, 0)), 'pinned');
  assert.equal(tooltipValue(node), '1,000 tokens');

  // 同一点 Space 取消；随后 focus 事件被 suppressed 抑制。
  const space = keyEvent(' ');
  pointNodeFor(node, keyA, 0).props.onKeyDown(space);
  assert.equal(space.__prevented.count, 1);
  node = rerenderChart(first.frame, props);
  assert.equal(stateOf(pointNodeFor(node, keyA, 0)), 'idle');
  assert.equal(tooltipNode(node), null);
  pointNodeFor(node, keyA, 0).props.onFocus();
  node = rerenderChart(first.frame, props);
  assert.equal(tooltipNode(node), null, 'focus after keyboard-unpin stays suppressed');

  // 真正 blur 后抑制解除；再次 Tab 聚焦仍应显示 focused tooltip。
  pointNodeFor(node, keyA, 0).props.onBlur();
  node = rerenderChart(first.frame, props);
  pointNodeFor(node, keyA, 0).props.onFocus();
  node = rerenderChart(first.frame, props);
  assert.equal(stateOf(pointNodeFor(node, keyA, 0)), 'focused');
  assert.equal(tooltipNode(node).props['data-state'], 'focused');

  // 'Space' 变体也可取消；Esc 再清。
  pointNodeFor(node, keyA, 0).props.onKeyDown(keyEvent('Enter'));
  node = rerenderChart(first.frame, props);
  pointNodeFor(node, keyA, 0).props.onKeyDown(keyEvent('Space'));
  node = rerenderChart(first.frame, props);
  assert.equal(tooltipNode(node), null, 'Space variant toggles off');
  pointNodeFor(node, keyA, 0).props.onFocus();
  node = rerenderChart(first.frame, props);
  pointNodeFor(node, keyA, 0).props.onKeyDown(keyEvent('Escape'));
  node = rerenderChart(first.frame, props);
  assert.equal(tooltipNode(node), null);
});


await test('chart close nodes: nearest point wins by geometry; enter/click on the wrong target cannot steal', async () => {
  const timeline = interactionTimeline();
  const props = chartProps(timeline);
  const first = renderFrame(T.UsageChart, props);
  let node = first.node;
  const model = T.buildChartModel(timeline);
  const targets = T.collectPointHitTargets(model, model.series);
  const keyA = seriesOf('provider-a', 'model-alpha');
  const keyB = seriesOf('provider-b', 'model-beta');
  const a0 = targets.find((t) => t.seriesKey === keyA && t.index === 0);
  const b0 = targets.find((t) => t.seriesKey === keyB && t.index === 0);
  assert.ok(a0 && b0);
  assert.equal(a0.x, b0.x, 'same time bucket shares x; only y separates the close nodes');
  assert.ok(Math.abs(a0.y - b0.y) < 2, 'fixture nodes are visually close: dy=' + Math.abs(a0.y - b0.y));

  assert.equal(T.nearestPointAt(targets, a0.x, a0.y, 11), a0);
  assert.equal(T.nearestPointAt(targets, b0.x, b0.y, 11), b0, 'exact B coordinate must pick B, not A');
  assert.equal(T.nearestPointAt(targets, a0.x, (a0.y + b0.y) / 2 + 0.2, 11), a0, 'slightly closer A wins');
  assert.equal(T.nearestPointAt(targets, a0.x, (a0.y + b0.y) / 2 - 0.2, 11), b0, 'slightly closer B wins');

  // 完全等距（重合）时稳定取 targets 第一个；不随指针抖动换点。
  const t1 = { seriesKey: 's1', index: 0, x: 100, y: 100, value: 1 };
  const t2 = { seriesKey: 's2', index: 0, x: 100, y: 100, value: 2 };
  assert.equal(T.nearestPointAt([t1, t2], 100, 100, 11), t1);
  assert.equal(T.nearestPointAt([t2, t1], 100, 100, 11), t2);

  // B 坐标从 A 的 pointerenter 冒泡：应按坐标重新裁决到 B。
  pointNodeFor(node, keyA, 0).props.onPointerEnter(pointerEvent(b0.x, b0.y));
  node = rerenderChart(first.frame, props);
  assert.equal(stateOf(pointNodeFor(node, keyA, 0)), 'idle', 'A must not be highlighted for B coordinates');
  assert.equal(stateOf(pointNodeFor(node, keyB, 0)), 'hover');
  assert.equal(tooltipNode(node).props['data-dshmu-series'], keyB);
  assert.equal(tooltipValue(node), '1,005 tokens');

  // 点击 A 的处理器但坐标落在 B：仍应固定 B。
  pointNodeFor(node, keyA, 0).props.onClick(pointerEvent(b0.x, b0.y));
  node = rerenderChart(first.frame, props);
  assert.equal(stateOf(pointNodeFor(node, keyA, 0)), 'idle');
  assert.equal(stateOf(pointNodeFor(node, keyB, 0)), 'pinned');
  assert.equal(tooltipNode(node).props['data-dshmu-series'], keyB);

  // 只收集可见 series；隐藏/缺失值不进热区列表。
  const onlyA = T.collectPointHitTargets(model, model.series.filter((series) => series.key === keyA));
  assert.equal(onlyA.length, 3);
  assert.equal(onlyA.every((target) => target.seriesKey === keyA), true);
  const sparseTimeline = makeTimeline('day', [
    pt('2026-11-20T00:00:00+08:00', [tv('provider-a', 'model-alpha', 1000), tv('provider-b', 'model-beta', null, 1, 1)]),
    pt('2026-11-21T00:00:00+08:00', [tv('provider-a', 'model-alpha', null, 1, 1), tv('provider-b', 'model-beta', 2000)]),
  ]);
  const sparseModel = T.buildChartModel(sparseTimeline);
  const sparseTargets = T.collectPointHitTargets(sparseModel, sparseModel.series);
  assert.equal(sparseTargets.length, 2, 'null tokens are not clickable points');

  // 引用键：seriesKey+index 稳定；同一个 timeline 身份才 samePointRef。
  const refA = { seriesKey: keyA, index: 0, timeline };
  const refA2 = { seriesKey: keyA, index: 0, timeline };
  const refB = { seriesKey: keyB, index: 0, timeline };
  assert.equal(T.pointRefKey(refA), T.pointRefKey(refA2));
  assert.notEqual(T.pointRefKey(refA), T.pointRefKey(refB));
  assert.equal(T.pointRefKey(null), '');
  assert.equal(T.samePointRef(refA, refA2), true);
  assert.equal(T.samePointRef(refA, refB), false);
  const timeline2 = makeTimeline('day', timeline.points.slice());
  assert.equal(T.samePointRef(refA, { seriesKey: keyA, index: 0, timeline: timeline2 }), false,
    'timeline identity is part of the reference');
});

await test('chart ghost state: pager/legend/timeline change clears pin, hover and focused tooltip', async () => {
  const timeline = makeTimeline('day', [
    pt('2026-11-20T00:00:00+08:00', [tv('provider-a', 'model-alpha', 1000), tv('provider-b', 'model-beta', 1005)]),
    pt('2026-11-21T00:00:00+08:00', [tv('provider-a', 'model-alpha', 2000), tv('provider-b', 'model-beta', 1990)]),
  ], 1, 3);
  const pages = [];
  const props = chartProps(timeline, { onPage: (page) => pages.push(page) });
  const first = renderFrame(T.UsageChart, props);
  const keyA = seriesOf('provider-a', 'model-alpha');
  const keyB = seriesOf('provider-b', 'model-beta');

  let node = first.node;
  let gA = pointNodeFor(node, keyA, 0);
  const ax = Number(gA.props['data-dshmu-x']);
  const ay = Number(gA.props['data-dshmu-y']);
  gA.props.onClick(pointerEvent(ax, ay));
  node = rerenderChart(first.frame, props);
  assert.equal(stateOf(pointNodeFor(node, keyA, 0)), 'pinned');

  // 分页包装层先清 pin，再调 onPage；不会把旧页 tooltip 带到新页。
  const next = byClass(node, 'dshmu-page-next')[0];
  assert.ok(next, 'pager next button');
  assert.equal(next.props.disabled, false);
  next.props.onClick();
  assert.deepEqual(pages, [2], 'pager forwards the requested page');
  node = rerenderChart(first.frame, props);
  assert.equal(tooltipNode(node), null, 'pager clears pinned tooltip immediately');
  assert.equal(pointNodes(node).every((item) => stateOf(item) === 'idle'), true);

  // 图例 toggle 清所有交互态（即使被隐藏的是另一个 series）。
  gA = pointNodeFor(node, keyA, 0);
  gA.props.onClick(pointerEvent(Number(gA.props['data-dshmu-x']), Number(gA.props['data-dshmu-y'])));
  node = rerenderChart(first.frame, props);
  assert.equal(stateOf(pointNodeFor(node, keyA, 0)), 'pinned');
  const legendB = byClass(node, 'dshmu-legend-item').find((item) => textOf(item).includes('provider-b'));
  assert.ok(legendB);
  legendB.props.onClick();
  node = rerenderChart(first.frame, props);
  assert.equal(tooltipNode(node), null, 'legend toggle clears pinned tooltip');
  assert.equal(pointNodes(node).every((item) => stateOf(item) === 'idle'), true);
  assert.equal(byClass(node, 'dshmu-legend-item').find((item) => textOf(item).includes('provider-b')).props['aria-pressed'], false);

  // timeline 对象身份变化（周期/翻页换新对象）：旧引用不再渲染。
  const gA2 = pointNodeFor(node, keyA, 0);
  gA2.props.onClick(pointerEvent(Number(gA2.props['data-dshmu-x']), Number(gA2.props['data-dshmu-y'])));
  node = rerenderChart(first.frame, props);
  assert.equal(stateOf(pointNodeFor(node, keyA, 0)), 'pinned');
  const timeline2 = makeTimeline('day', timeline.points.map((point) => pt(point.start, point.values.slice())), 2, 3);
  const props2 = chartProps(timeline2, { onPage: (page) => pages.push(page) });
  node = rerenderChart(first.frame, props2);
  assert.equal(tooltipNode(node), null, 'new timeline identity hides stale pin without an explicit clear');
  assert.equal(pointNodes(node).every((item) => stateOf(item) === 'idle'), true);
  assert.equal(pointNodes(node).every((item) => item.props['aria-pressed'] === false), true);
});

await test('exact numbers: 333,333,333 grouped in chart tooltip/table title while K/M/B/T stays compact', async () => {
  const t = T.createTranslator(undefined);
  const payload333 = {
    period: 'total',
    tz: 'Asia/Shanghai',
    enabledAt: '2026-11-20T08:00:00+08:00',
    generatedAt: '2026-11-21T10:00:00+08:00',
    totals: {
      requests: 1, unknownRequests: 0, uncachedInputTokens: null,
      cacheReadTokens: null, cacheWriteTokens: null, outputTokens: null, totalTokens: 333333333,
    },
    rows: [{
      provider: 'provider-a', model: 'model-alpha', requests: 1, unknownRequests: 0,
      uncachedInputTokens: null, cacheReadTokens: null, cacheWriteTokens: null,
      outputTokens: null, totalTokens: 333333333,
    }],
  };
  const { source } = await makeReadySource(payload333);
  const page = renderFrame(T.ModelUsagePage, { t, source });
  const tokenCells = byClass(page.node, 'dshmu-token');
  assert.ok(tokenCells.length >= 1);
  assert.ok(tokenCells.some((cell) => textOf(cell) === '333.33M'), 'main display keeps K/M/B/T compact');
  assert.ok(tokenCells.some((cell) => cell.props.title === '333,333,333'), 'exact title is grouped');
  assert.ok(tokenCells.some((cell) => cell.props['aria-label'] === '333,333,333'));
  assert.ok(tokenCells.some((cell) => cell.props['data-dshmu-exact'] === '333,333,333'));
  const foot = byTag(page.node, 'tfoot')[0];
  assert.ok(textOf(foot).includes('333.33M'), 'totals stay compact');
  assert.ok(byClass(foot, 'dshmu-token').some((cell) => cell.props.title === '333,333,333'));

  const timeline = makeTimeline('day', [
    pt('2026-11-21T00:00:00+08:00', [tv('provider-a', 'model-alpha', 333333333, 1)]),
  ]);
  const chart = renderFrame(T.UsageChart, chartProps(timeline));
  const total = byClass(chart.node, 'dshmu-chart-total')[0];
  assert.equal(textOf(total), '333.33M', 'chart subtotal stays compact');
  assert.equal(total.props.title, '333,333,333');
  assert.equal(total.props['aria-label'], '333,333,333');

  const g = pointNodes(chart.node)[0];
  assert.equal(g.props['data-dshmu-value'], '333333333', 'raw value attribute');
  assert.equal(g.props['data-dshmu-value-exact'], '333,333,333');
  assert.ok(String(g.props['aria-label']).includes('333,333,333 tokens'));
  assert.equal(/333333333 tokens/.test(String(g.props['aria-label'])), false);
  const visible = byClass(g, 'dshmu-point')[0];
  assert.ok(textOf(visible.children.find((c) => c.tag === 'title')).includes('333,333,333'));

  const yTitles = byTag(chart.node, 'text').map((text) => text.props.title).filter(Boolean);
  assert.ok(yTitles.length > 0);
  assert.ok(yTitles.some((title) => title.includes(',')), 'y-axis exact titles are grouped: ' + yTitles.join(','));
  assert.equal(yTitles.some((title) => /^\d{4,}$/.test(title)), false, 'no bare 4+ digit y-axis title: ' + yTitles.join(','));
  const yLabels = byTag(chart.node, 'text').map(textOf).filter((label) => /^[\d.]+[KMBT]?$/.test(label));
  assert.ok(yLabels.some((label) => /[KMBT]$/.test(label)), 'y-axis main labels stay compact: ' + yLabels.join(','));

  // hover 真实取点（6px 热区内）→ tooltip 精确分组。
  const x = Number(g.props['data-dshmu-x']);
  const y = Number(g.props['data-dshmu-y']);
  chartSvg(chart.node).props.onPointerMove(pointerEvent(x + 6, y));
  const hovered = rerenderChart(chart.frame, chartProps(timeline));
  const tip = tooltipNode(hovered);
  assert.ok(tip);
  assert.equal(tooltipValue(hovered), '333,333,333 tokens');
  assert.equal(tip.props['data-dshmu-value-exact'], '333,333,333');
  assert.equal(tip.props.title.includes('333,333,333 tokens'), true);
  assert.equal(tip.props.title.includes('333333333 tokens'), false);
});

/* ------------------------------------------------------------------ *
 * v0.2.8 —— X 轴刻度「不叠字」契约。
 * 文档（README/DETAIL/UPGRADE）承诺：刻度按本页最宽文案取样、末位必定保留、
 * 数据点/折线/热区一个不减。这里把承诺变成可运行证据，含 start/end 锚点把
 * 文案整体推向图内的那一对最外侧刻度（week 11 字、month-segment 8 字时最凶）。
 * ------------------------------------------------------------------ */

/** 画出来的一条 x 轴刻度在 SVG 用户单位里占据的真实区间（尊重 text-anchor）。 */
function tickBox(node) {
  const label = textOf(node);
  const width = label.length * T.AXIS_CHAR_WIDTH;
  const x = Number(node.props.x);
  const anchor = String(node.props.textAnchor || 'middle');
  const from = anchor === 'start' ? x : anchor === 'end' ? x - width : x - width / 2;
  return { label, x, from, to: from + width, anchor, index: Number(node.props['data-dshmu-tick-index']) };
}

/** 实际渲染出的 x 轴刻度（y 轴共用 .dshmu-axis-label，靠 tick-index 区分）。 */
function drawnTicks(root) {
  return byTag(root, 'text')
    .filter((node) => String((node.props && node.props.className) || '').split(/\s+/).includes('dshmu-axis-label')
      && node.props['data-dshmu-tick-index'] !== undefined)
    .map(tickBox)
    .sort((a, b) => a.from - b.from);
}

/** 相邻两条已画文案必须互不重叠，并留出可见空隙。 */
function assertTicksClear(boxes, minGap, tag) {
  assert.ok(boxes.length >= 2, tag + ': 期望画出多条刻度，实际 ' + boxes.length);
  for (let i = 1; i < boxes.length; i++) {
    const gap = boxes[i].from - boxes[i - 1].to;
    assert.ok(gap >= minGap, tag + ': "' + boxes[i - 1].label + '"(' + boxes[i - 1].anchor
      + ') 与 "' + boxes[i].label + '"(' + boxes[i].anchor + ') 重叠：间距 ' + gap.toFixed(2) + ' < ' + minGap);
  }
}

/** 造一条满页 timeline：unit + 一组节点起始 ISO。 */
function pageTimeline(unit, starts, page, pageCount) {
  const points = starts.map((start, i) => pt(start, [tv('provider-a', 'model-alpha', (i + 1) * 1000, i + 1)]));
  return makeTimeline(unit, points, page, pageCount);
}
function hourStarts(day, count) {
  const out = [];
  for (let h = 0; h < count; h++) out.push(day + 'T' + String(h).padStart(2, '0') + ':00:00+08:00');
  return out;
}
function dayStartsFrom(first, count) {
  const out = [];
  const base = Date.parse(first + 'T00:00:00+08:00');
  for (let d = 0; d < count; d++) {
    const t = new Date(base + d * 24 * 3600 * 1000);
    out.push(t.toISOString().slice(0, 10) + 'T00:00:00+08:00');
  }
  return out;
}
function weekStartsFrom(first, count) {
  const out = [];
  const base = Date.parse(first + 'T00:00:00+08:00');
  for (let i = 0; i < count; i++) {
    const t = new Date(base + i * 7 * 24 * 3600 * 1000);
    out.push(t.toISOString().slice(0, 10) + 'T00:00:00+08:00');
  }
  return out;
}
function segmentStarts(count) {
  // 每月四段 1/8/15/22 日，跨月连续排满一页又一页（最宽文案 8 字：11-08~14）。
  const out = [];
  let year = 2024;
  let month = 1;
  while (out.length < count) {
    for (const day of T.MONTH_SEGMENT_DAYS) {
      if (out.length >= count) break;
      out.push(year + '-' + String(month).padStart(2, '0') + '-' + String(day).padStart(2, '0') + 'T00:00:00+08:00');
    }
    month += 1;
    if (month > 12) { month = 1; year += 1; }
  }
  return out;
}

await test('v0.2.8 axis: 24-point hour page drops the colliding tick, keeps 23:00, prints no overlap', async () => {
  const timeline = pageTimeline('hour', hourStarts('2026-11-21', 24));
  const chart = renderFrame(T.UsageChart, chartProps(timeline));
  const boxes = drawnTicks(chart.node);
  const labels = boxes.map((b) => b.label);
  // 旧缺陷：22:00 与 23:00 挤在一起。新契约：末位保留、与它冲突的那条让位。
  assert.ok(labels.includes('23:00'), '末位刻度必须保留: ' + labels.join(','));
  assert.equal(labels.includes('22:00'), false, '与末位冲突的刻度让位: ' + labels.join(','));
  assert.ok(labels.length < 24, '刻度按宽度取样，不再一点一条: ' + labels.length);
  assert.equal(boxes[0].index, 0, '首位刻度保留');
  assert.equal(boxes[boxes.length - 1].index, 23, '末位刻度保留');
  assertTicksClear(boxes, 1, 'hour 24');
  // 只减文字，不减数据。
  assert.equal(chartPoints(chart.node).length, 24, '24 个模型可见点全在');
  assert.equal(modelHits(chart.node).length, 24, '24 个模型透明热区全在');
  // v0.2.15：总量点同样一点不少（这一页每桶都有已知值），但普通点的数量不被它改写。
  assert.equal(totalMarkers(chart.node).length, 24, '24 个总量点也全在');
  assert.equal(totalHits(chart.node).length, 24, '24 个总量热区也全在');
});

await test('v0.2.8 axis: 24-point day page keeps every label clear of its neighbours', async () => {
  const timeline = pageTimeline('day', dayStartsFrom('2026-10-29', 24), 2, 2);
  const chart = renderFrame(T.UsageChart, chartProps(timeline));
  const boxes = drawnTicks(chart.node);
  assert.equal(boxes[0].index, 0, 'day: 首位刻度保留');
  assert.equal(boxes[boxes.length - 1].index, 23, 'day: 末位刻度保留');
  assertTicksClear(boxes, 1, 'day 24');
  assert.equal(chartPoints(chart.node).length, 24, 'day: 模型数据点不受取样影响');
  assert.equal(totalMarkers(chart.node).length, 24, 'day: 总量点一桶不落');
});

await test('v0.2.8 axis: wide week (11-char) and month-segment pages never overlap at the edges', async () => {
  // 2026-01-05 是周一；连排 24 周必定出现跨月周（11 字文案），首尾锚点最吃紧。
  const week = pageTimeline('week', weekStartsFrom('2026-01-05', 24), 1, 2);
  const weekChart = renderFrame(T.UsageChart, chartProps(week));
  const weekBoxes = drawnTicks(weekChart.node);
  assert.ok(weekBoxes.some((b) => b.label.length === 11), 'week 页面上应出现最宽的 11 字文案: ' + weekBoxes.map((b) => b.label).join(','));
  assert.equal(weekBoxes[0].index, 0, 'week: 首位刻度保留');
  assert.equal(weekBoxes[weekBoxes.length - 1].index, 23, 'week: 末位刻度保留');
  assertTicksClear(weekBoxes, 1, 'week 24');
  assert.equal(chartPoints(weekChart.node).length, 24, 'week: 模型数据点一个不减');
  assert.equal(totalMarkers(weekChart.node).length, 24, 'week: 总量点一个不减');

  const segment = pageTimeline('month-segment', segmentStarts(24), 1, 2);
  const segmentChart = renderFrame(T.UsageChart, chartProps(segment));
  const segmentBoxes = drawnTicks(segmentChart.node);
  assert.ok(segmentBoxes.length >= 2 && segmentBoxes.length <= 24, 'month-segment: 刻度数 ' + segmentBoxes.length);
  assert.equal(segmentBoxes[0].index, 0, 'month-segment: 首位刻度保留');
  assert.equal(segmentBoxes[segmentBoxes.length - 1].index, 23, 'month-segment: 末位刻度保留');
  assertTicksClear(segmentBoxes, 1, 'month-segment 24');
  assert.equal(chartPoints(segmentChart.node).length, 24, 'month-segment: 模型数据点一个不减');
  assert.equal(totalMarkers(segmentChart.node).length, 24, 'month-segment: 总量点一个不减');
});

await test('v0.2.8 axis: 4-segment month page and 7-day week window print every label', async () => {
  // 月档四段：整月只有 4 个桶，间距极宽，四条文案全都该画出来。
  const nov = ['2026-11-01', '2026-11-08', '2026-11-15', '2026-11-22'].map((d) => d + 'T00:00:00+08:00');
  const seg = pageTimeline('month-segment', nov);
  const segChart = renderFrame(T.UsageChart, chartProps(seg));
  const segBoxes = drawnTicks(segChart.node);
  assert.equal(segBoxes.length, 4, '四段月份页画出四条刻度: ' + segBoxes.map((b) => b.label).join(','));
  assertTicksClear(segBoxes, 1, 'month 四段');
  assert.deepEqual(segBoxes.map((b) => b.index), [0, 1, 2, 3], '四段一一对应，无缺漏');

  // 周档七天：7 个日桶，文案 5 字，全部保留。
  const days = weekStartsFrom('2026-11-16', 7).map((iso) => iso.slice(0, 10) + 'T00:00:00+08:00');
  const weekPage = pageTimeline('day', days);
  const weekChart = renderFrame(T.UsageChart, chartProps(weekPage));
  const weekBoxes = drawnTicks(weekChart.node);
  assert.equal(weekBoxes.length, 7, '周档七天每天一条刻度: ' + weekBoxes.map((b) => b.label).join(','));
  assertTicksClear(weekBoxes, 1, 'week 七天');
});

await test('v0.2.8 axis: pickTickIndices exhaustive — ordered, keeps ends, anchor-aware clearance for every unit', async () => {
  const left = 64;
  const right = 720 - 16;
  for (const unit of ['hour', 'day', 'week', 'month', 'month-segment']) {
    const width = T.tickLabelWidth(unit);
    for (let n = 1; n <= 24; n++) {
      const idx = T.pickTickIndices(n, unit);
      assert.ok(idx.length >= 1 && idx.length <= n, unit + '/' + n + ': 刻度数 ' + idx.length);
      for (let i = 1; i < idx.length; i++) {
        assert.ok(idx[i] > idx[i - 1], unit + '/' + n + ': 下标必须递增 ' + idx.join(','));
      }
      assert.equal(idx[0], 0, unit + '/' + n + ': 首位保留');
      assert.equal(idx[idx.length - 1], n - 1, unit + '/' + n + ': 末位保留');
      assert.ok(idx[idx.length - 1] <= n - 1, unit + '/' + n + ': 下标越界');
      if (n === 1) continue;
      const step = (right - left) / (n - 1);
      // 用「最坏文案 + 真实锚点」量一次：首条 start 向右吃满 w，末条 end 向左吃满 w。
      for (let i = 1; i < idx.length; i++) {
        const prevCenter = left + idx[i - 1] * step;
        const hereCenter = left + idx[i] * step;
        const prevFrom = idx[i - 1] === 0 ? prevCenter : prevCenter - width / 2;
        const prevTo = idx[i - 1] === 0 ? prevCenter + width : prevCenter + width / 2;
        const hereFrom = idx[i] === n - 1 ? hereCenter - width : hereCenter - width / 2;
        assert.ok(hereFrom - prevTo >= 0,
          `${unit}/${n}: ${idx[i - 1]}→${idx[i]} 真实文案框重叠 ${(hereFrom - prevTo).toFixed(2)}`);
      }
    }
  }
});

await test('chart document Escape: effect registers only while pinned, clears tooltip, removes listener', async () => {
  const timeline = interactionTimeline();
  const props = chartProps(timeline);
  const keyA = seriesOf('provider-a', 'model-alpha');
  const doc = fakeDocument('visible');
  await withDocument(doc, () => {
    const first = renderFrame(T.UsageChart, props);
    assert.equal(first.frame.effects.length, 1, 'one effect for the optional document listener');
    assert.equal(first.frame.effects[0](), undefined, 'idle chart does not register a listener');
    assert.equal(doc.listeners.has('keydown'), false);

    let node = first.node;
    const gA = pointNodeFor(node, keyA, 0);
    gA.props.onClick(pointerEvent(Number(gA.props['data-dshmu-x']), Number(gA.props['data-dshmu-y'])));
    node = rerenderChart(first.frame, props);
    assert.equal(stateOf(pointNodeFor(node, keyA, 0)), 'pinned');
    assert.equal(first.frame.effects.length, 2);
    const cleanup = first.frame.effects[1]();
    assert.equal(typeof cleanup, 'function');
    assert.equal(doc.listeners.has('keydown'), true, 'pinned chart listens on document');

    const handler = doc.listeners.get('keydown');
    handler({ key: 'Escape' });
    node = rerenderChart(first.frame, props);
    assert.equal(tooltipNode(node), null, 'document Escape clears pinned tooltip');
    assert.equal(pointNodes(node).every((item) => stateOf(item) === 'idle'), true);
    cleanup();
    assert.equal(doc.listeners.has('keydown'), false, 'cleanup removes the document listener');
  });
});


await test('chart pointer mapping: letterbox-aware viewBox transform + transparent hit circle is the real target', async () => {
  const timeline = makeTimeline('day', [
    pt('2026-11-21T00:00:00+08:00', [tv('provider-a', 'model-alpha', 1234567, 3)]),
  ]);
  const props = chartProps(timeline);
  const first = renderFrame(T.UsageChart, props);
  let node = first.node;
  const svg = chartSvg(node);
  assert.equal(svg.props.preserveAspectRatio, 'xMidYMid meet', 'match real SVG letterbox behaviour');
  const g = pointNodes(node)[0];
  const x = Number(g.props['data-dshmu-x']);
  const y = Number(g.props['data-dshmu-y']);
  const hit = byClass(g, 'dshmu-hit')[0];
  assert.equal(typeof hit.props.onPointerEnter, 'function', 'transparent hit circle carries pointer enter');
  assert.equal(typeof hit.props.onClick, 'function', 'transparent hit circle carries click');

  // 宽画布 letterbox：1000x240 中 720x240 的 viewBox 左右各留 140px。6px 热区命中。
  const wideRect = { left: 10, top: 20, width: 1000, height: 240 };
  const wideCurrent = { getBoundingClientRect: () => wideRect };
  const mapped = T.eventViewBoxPoint({
    clientX: 10 + 140 + x,
    clientY: 20 + y,
    currentTarget: wideCurrent,
  });
  assert.ok(Math.abs(mapped.x - x) < 1e-9 && Math.abs(mapped.y - y) < 1e-9, 'letterbox offset subtracted before scaling');
  assert.equal(
    T.eventViewBoxPoint({ clientX: 10 + 140 + x, clientY: 20 + y, currentTarget: { ownerSVGElement: wideCurrent } }).x,
    x,
    'g currentTarget resolves ownerSVGElement',
  );
  assert.equal(T.eventViewBoxPoint({ clientX: 0, clientY: 0, currentTarget: { getBoundingClientRect: () => ({ left: 0, top: 0, width: 0, height: 240 }) } }), null);
  assert.equal(T.eventViewBoxPoint({ clientX: 0, clientY: 0 }), null, 'no currentTarget -> no mapping');
  assert.deepEqual(T.eventViewBoxPoint({ dshmuX: 5, dshmuY: 7 }), { x: 5, y: 7 }, 'test shortcut takes precedence');

  // 用宽画布 client 坐标驱动 hover：不能被 letterbox 带偏。
  svg.props.onPointerMove({
    clientX: 10 + 140 + x + 6,
    clientY: 20 + y,
    currentTarget: wideCurrent,
  });
  node = rerenderChart(first.frame, props);
  assert.equal(stateOf(pointNodes(node)[0]), 'hover', 'letterbox-mapped hover');
  assert.equal(tooltipValue(node), '1,234,567 tokens');

  // 真实点击目标是 hit circle：它的事件处理器直接 pin，且 stopPropagation 避免 svg 空白清 pin。
  const hitClick = pointerEvent(x + 6, y);
  byClass(pointNodes(node)[0], 'dshmu-hit')[0].props.onClick(hitClick);
  assert.equal(hitClick.__stopped.count, 1, 'hit click stops bubbling');
  node = rerenderChart(first.frame, props);
  assert.equal(stateOf(pointNodes(node)[0]), 'pinned');
  assert.equal(tooltipValue(node), '1,234,567 tokens');

  // hit 上同点再点：取消，且不会留给 focus 复活。
  byClass(pointNodes(node)[0], 'dshmu-hit')[0].props.onClick(pointerEvent(x + 6, y));
  node = rerenderChart(first.frame, props);
  assert.equal(tooltipNode(node), null);
  assert.equal(stateOf(pointNodes(node)[0]), 'idle');
});


await test('page: legend-hidden model survives page change while pinned tooltip clears', async () => {
  await withNavigator(['zh-CN'], async () => {
    const t = T.createTranslator(undefined);
    const timeline1 = makeTimeline('day', [
      pt('2026-11-20T00:00:00+08:00', [tv('provider-a', 'model-alpha', 1000), tv('provider-b', 'model-beta', 1005)]),
      pt('2026-11-21T00:00:00+08:00', [tv('provider-a', 'model-alpha', 2000), tv('provider-b', 'model-beta', 1990)]),
    ], 1, 3);
    const timeline2 = makeTimeline('day', [
      pt('2026-11-22T00:00:00+08:00', [tv('provider-a', 'model-alpha', 3000), tv('provider-b', 'model-beta', 3010)]),
    ], 2, 3);
    const payload1 = payloadWithTimeline(timeline1);
    const payload2 = payloadWithTimeline(timeline2);
    let snapshot = readySnapshot(payload1, 'total', null);
    let listener = null;
    const calls = [];
    const source = {
      calls,
      getSnapshot: () => snapshot,
      subscribe(fn) { listener = fn; return () => { listener = null; }; },
      getPeriod: () => snapshot.period,
      getPage: () => snapshot.page,
      ensureLoaded() {},
      setPeriod(period) { calls.push({ kind: 'period', value: period }); },
      setPage(page) {
        calls.push({ kind: 'page', value: page });
        snapshot = readySnapshot(payload2, 'total', page);
        if (listener) listener();
      },
      refresh() { calls.push({ kind: 'refresh' }); },
      dispose() { calls.push({ kind: 'dispose' }); },
    };

    const first = renderFrame(T.ModelUsagePage, { t, source });
    first.frame.effects[0](); // subscribe
    let node = first.node;
    const keyA = seriesOf('provider-a', 'model-alpha');
    const keyB = seriesOf('provider-b', 'model-beta');
    const legendA = () => byClass(node, 'dshmu-legend-item').find((item) => textOf(item).includes('provider-a'));
    assert.equal(chartPoints(node).length, 4, 'page 1 starts with both series');
    legendA().props.onClick();
    node = renderWithFrame(first.frame, T.ModelUsagePage, { t, source }).node;
    assert.equal(legendA().props['aria-pressed'], false, 'provider-a hidden before paging');
    assert.equal(chartPoints(node).length, 2, 'only provider-b points remain after hiding a');

    const gB = pointNodeFor(node, keyB, 0);
    gB.props.onClick(pointerEvent(Number(gB.props['data-dshmu-x']), Number(gB.props['data-dshmu-y'])));
    node = renderWithFrame(first.frame, T.ModelUsagePage, { t, source }).node;
    assert.equal(stateOf(pointNodeFor(node, keyB, 0)), 'pinned');
    assert.ok(tooltipNode(node), 'pinned tooltip before paging');

    const next = byClass(node, 'dshmu-page-next')[0];
    assert.ok(next);
    next.props.onClick();
    node = renderWithFrame(first.frame, T.ModelUsagePage, { t, source }).node;
    assert.deepEqual(calls.filter((call) => call.kind === 'page'), [{ kind: 'page', value: 2 }]);
    assert.equal(tooltipNode(node), null, 'paging clears pinned tooltip');
    assert.equal(legendA().props['aria-pressed'], false, 'hidden selection must survive page change');
    assert.equal(chartPoints(node).length, 1, 'page 2 renders only the still-visible provider-b point');
    assert.equal(pointNodeFor(node, keyA, 0), null, 'hidden provider-a must not come back on page 2');
  });
});

/* v0.2.7：统计页与 shell.overlay 弹窗共享同一个控制器，测试成对渲染。
 * draw() 返回 { page, dialog }：页眉按钮/徽章在 page 里，更新流程与列表在 dialog 里；
 * 弹窗没打开时 dialog 是 null（未打开不渲染任何节点）。 */
function renderPageAndDialog(controller, options) {
  const opts = options || {};
  const t = opts.t || T.createTranslator(undefined);
  const source = opts.source || fakeSource(readySnapshot(PAYLOAD_TOTAL));
  const pageProps = { t, source, localUpdate: controller };
  const overlayProps = { t, localUpdate: controller };
  const pageFrame = newFrame('page');
  const overlayFrame = newFrame('overlay');
  const draw = () => ({
    page: renderWithFrame(pageFrame, T.ModelUsagePage, pageProps).node,
    dialog: renderWithFrame(overlayFrame, T.LocalUpdateOverlay, overlayProps).node,
  });
  const first = draw();
  return {
    t, source, pageFrame, overlayFrame, draw,
    node: first.page,
    dialog: first.dialog,
  };
}

/** 一个可在外部决定完成/拒绝的延迟（模拟在途请求）：{ promise, resolve, reject }。 */
function deferred() {
  let resolve = null;
  let reject = null;
  const promise = new Promise((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

/** 直接渲染弹窗本体（不经覆盖层订阅），用于键盘/焦点等单点断言。 */
function renderDialogOnly(controller, t) {
  const translate = t === undefined ? T.createTranslator(undefined) : t;
  const frame = newFrame('dialog');
  const draw = () => renderWithFrame(frame, T.LocalUpdateDialog, {
    t: translate,
    state: controller.getState(),
    controller,
  }).node;
  return { frame, draw, node: draw() };
}

/* 假 DOM 的最小焦点模型：弹窗键盘契约与焦点归还没有真浏览器可测。 */
function fakeFocusSurface() {
  const surface = { focused: 0, items: [] };
  const make = (name) => {
    const el = {
      name,
      focused: false,
      focus() {
        el.focused = true;
        surface.focused += 1;
        surface.active = el;
      },
    };
    surface.items.push(el);
    return el;
  };
  surface.document = {
    activeElement: null,
    hasOwnProperty: Object.prototype.hasOwnProperty,
  };
  surface.container = {
    focus() {
      surface.container.focused = true;
      surface.active = surface.container;
    },
    querySelectorAll() {
      return surface.items;
    },
    ownerDocument: surface.document,
  };
  surface.make = make;
  return surface;
}

/* ---------------- 本地更新：preview / 控制器 / UI ---------------- */

function fakeUpdateFace(options) {
  const opts = options || {};
  const listeners = new Set();
  const face = {
    remote: opts.remote || null,
    available() {
      return Boolean(face.remote && face.remote.pluginManager
        && typeof face.remote.pluginManager.installBundle === 'function');
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    preview: opts.preview || (async () => ({
      spec: '/tmp/local-dsh-model-usage-0.2.2.tgz',
      name: '@local/dsh-model-usage',
      version: '0.2.2',
    })),
    openPlugins: opts.openPlugins,
  };
  return {
    face,
    setRemote(remote) {
      face.remote = remote;
      for (const listener of Array.from(listeners)) listener();
    },
  };
}

function fakePluginRemote(options) {
  const opts = options || {};
  const calls = { install: [], wait: [], cancel: [], listeners: new Map() };
  const remote = {
    pluginManager: {
      installBundle(spec, options2) {
        calls.install.push({ spec, options: options2 });
        return opts.install ? opts.install(spec, options2) : Promise.resolve({
          ok: true,
          value: { changed: true, application: 'applied', stage: 'enable', version: '0.2.2', bundle: '@local/dsh-model-usage' },
        });
      },
      waitForInstall(requestId) {
        calls.wait.push(requestId);
        return opts.wait ? opts.wait(requestId) : Promise.resolve({ ok: true, value: null });
      },
      cancelInstall(requestId) {
        calls.cancel.push(requestId);
        return opts.cancel ? opts.cancel(requestId) : Promise.resolve({ ok: true, value: { status: 'cancelled' } });
      },
    },
    $on(event, listener) {
      calls.listeners.set(event, listener);
      return () => calls.listeners.delete(event);
    },
  };
  return {
    remote,
    calls,
    emit(event, payload) {
      const listener = calls.listeners.get(event);
      if (listener) listener(payload);
    },
  };
}

/* ---------------- v0.2.7：本机版本列表 + shell.overlay 弹窗的测试脚手架 ---------------- */

/**
 * 0.2.7：更新面板从统计页里搬进了官方 shell.overlay 的模态弹窗。既有的面板检查盯的
 * 仍是同一批控件，只是宿主变成并排的两棵树：统计页（触发按钮 + 页眉徽标）与弹窗
 * （面板 + 版本列表）。用同一个 controller 渲染，合成一棵树交给 byClass/byTag/textOf，
 * 断言语义保持不变；弹窗关闭时 overlay 渲染 null，所以第一帧没有弹窗节点可查。
 * @returns surface：node=组合树、page/dialog=两棵树、render()=重渲染（复用两侧 state）。
 */
function renderUpdateSurface(t, source, controller) {
  const pageFrame = newFrame('root');
  const dialogFrame = newFrame('overlay');
  const render = () => {
    const page = renderWithFrame(pageFrame, T.ModelUsagePage, { t, source, localUpdate: controller }).node;
    const dialog = renderWithFrame(dialogFrame, T.LocalUpdateOverlay, { t, localUpdate: controller }).node;
    const roots = [page, dialog].filter(Boolean);
    const node = roots.length === 1
      ? roots[0]
      : { kind: 'el', tag: 'fragment', props: {}, children: roots };
    return { node, page, dialog };
  };
  const first = render();
  return Object.assign(first, { render, pageFrame, dialogFrame });
}

/** Host /versions 信封里的一条已校验存档（四字段与 Host 契约一致）。 */
function versionRow(version, options) {
  const opts = options || {};
  const path = opts.path || `/tmp/artifacts/v${version}/local-dsh-model-usage-${version}.tgz`;
  return {
    path,
    spec: opts.spec === undefined ? 'file:' + path : opts.spec,
    name: opts.name === undefined ? '@local/dsh-model-usage' : opts.name,
    version: opts.rawVersion === undefined ? version : opts.rawVersion,
  };
}

const RUNNING_VERSION = '0.2.7';
/** 三档齐全的一份列表：可更新 / 当前 / 较旧（Host 按 SemVer 倒序返回）。 */
const VERSION_FIXTURE_ROWS = [
  versionRow('0.3.0'),
  versionRow('0.2.7'),
  versionRow('0.2.6'),
];

/** 造一份合法的 Host 目录信封（0.2.11 键集合：source/currentVersion/latest/versions/truncated/reason）。 */
function versionsEnvelope(options) {
  const opts = options || {};
  const rows = opts.versions === undefined ? VERSION_FIXTURE_ROWS : opts.versions;
  return {
    source: {
      kind: 'local',
      path: opts.root === undefined ? '/tmp/artifacts' : opts.root,
    },
    currentVersion: opts.currentVersion === undefined ? RUNNING_VERSION : opts.currentVersion,
    latest: opts.latest === undefined ? (rows.length > 0 ? rows[0] : null) : opts.latest,
    versions: rows,
    truncated: opts.truncated === true,
    reason: opts.reason === undefined ? null : opts.reason,
  };
}

/** 0.2.11：不扫描的元数据信封（GET local-update/metadata）。 */
function metadataEnvelope(options) {
  const opts = options || {};
  return {
    package: '@local/dsh-model-usage',
    currentVersion: opts.currentVersion === undefined ? RUNNING_VERSION : opts.currentVersion,
    discovery: opts.discovery === undefined ? 'explicit' : opts.discovery,
    localUpdateCheck: opts.localUpdateCheck === undefined ? true : opts.localUpdateCheck,
    allowedRoots: opts.allowedRoots === undefined
      ? [{ path: '/tmp/artifacts', origin: 'workspace' }, { path: '/var/lib/dsh/artifacts', origin: 'config' }]
      : opts.allowedRoots,
  };
}

/**
 * fakeUpdateFace + 0.2.7 的只读 versions 通道，并记录 preview/versions 调用次数。
 * 关键：桩只替代 **传输**（那一笔同源 GET 的 JSON），信封仍然走出厂的
 * `fetchLocalVersions` → `parseVersionsEnvelope` → `classifyLocalVersion`，
 * 所以行里的 status、dropped 计数、越界裁剪都和真实页面拿到的一模一样。
 * 也接受 `latest`（0.2.6 通道的桩），一条替身就能同时喂两条通道。
 * @param options.versions - `(n: number) => Promise<信封>`；reject 用来模拟通道失败。
 */
/**
 * fakeUpdateFace + 0.2.11 的两条只读通道：显式目录列表与不扫描的元数据。
 * 桩只替代**传输**（那一笔同源 GET 的 JSON），信封仍走出厂的
 * fetchLocalVersions / fetchUpdateMetadata → 逐字段消毒，所以行里的 status、
 * dropped 计数、越界裁剪与真实页面拿到的完全一致。
 * @param options.versions - `(dir: string, n: number) => Promise<信封|Error>`
 * @param options.metadata - `(n: number) => Promise<信封>`；opts.noMetadata 时不装这条通道。
 */
function fakeVersionsFace(options) {
  const opts = options || {};
  const base = fakeUpdateFace(opts);
  const face = base.face;
  const versionsCalls = [];
  const versionsFetchLog = [];
  const metadataCalls = [];
  const metadataFetchLog = [];
  const previewCalls = [];
  const innerPreview = face.preview;
  face.preview = (path) => {
    previewCalls.push(path);
    return innerPreview(path);
  };
  if (opts.noMetadata !== true) {
    let metaImpl = opts.metadata === undefined
      ? () => Promise.resolve(metadataEnvelope())
      : opts.metadata;
    face.metadata = () => {
      metadataCalls.push(metadataCalls.length + 1);
      const answer = metaImpl(metadataCalls.length);
      return Promise.resolve(answer).then((envelope) => T.fetchUpdateMetadata(async (url, init) => {
        metadataFetchLog.push({ url, init });
        const status = envelope && envelope.__status ? envelope.__status : 200;
        const ok = status === 200;
        return { ok, status, text: async () => JSON.stringify(envelope.__body === undefined ? envelope : envelope.__body) };
      }));
    };
  }
  let impl = opts.versions === undefined
    ? () => Promise.resolve(versionsEnvelope())
    : opts.versions;
  face.versions = (dir) => {
    versionsCalls.push({ dir, at: versionsCalls.length + 1 });
    const answer = impl(dir, versionsCalls.length);
    return Promise.resolve(answer).then((envelope) => T.fetchLocalVersions(dir, async (url, init) => {
      versionsFetchLog.push({ url, init });
      const status = envelope && envelope.__status ? envelope.__status : 200;
      const ok = status === 200;
      return { ok, status, text: async () => JSON.stringify(envelope.__body === undefined ? envelope : envelope.__body) };
    }));
  };
  return {
    face,
    versionsCalls,
    versionsFetchLog,
    metadataCalls,
    metadataFetchLog,
    previewCalls,
    setRemote: base.setRemote,
    setVersions(next) {
      impl = next;
    },
    setMetadata(next) {
      metaImpl = next;
    },
  };
}

/** 在组合树里按 data-dshmu-version 找一行。 */
function versionRowNode(root, version) {
  return byClass(root, 'dshmu-update-version-row').find(
    (row) => String(row.props['data-dshmu-version']) === version,
  );
}

/** 取一行里的操作按钮（四列中最后一列的唯一可点元素）。 */
function rowActionButton(row) {
  return byTag(row, 'button')[0];
}

await test('local update preview: POST body, exact identity, bounded errors', async () => {
  const calls = [];
  const fetchMock = (url, init) => {
    calls.push({ url, init });
    return Promise.resolve({
      ok: true,
      status: 200,
      text: async () => JSON.stringify({
        spec: '/tmp/local-dsh-model-usage-0.2.2.tgz',
        name: '@local/dsh-model-usage',
        version: '0.2.2',
      }),
    });
  };
  const preview = await T.previewLocalUpdate('/tmp/local-dsh-model-usage-0.2.2.tgz', fetchMock);
  assert.deepEqual(preview, {
    spec: '/tmp/local-dsh-model-usage-0.2.2.tgz',
    name: '@local/dsh-model-usage',
    version: '0.2.2',
  });
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, T.PREVIEW_ENDPOINT);
  assert.equal(calls[0].init.method, 'POST');
  assert.equal(calls[0].init.headers['content-type'], 'application/json');
  assert.deepEqual(JSON.parse(calls[0].init.body), { path: '/tmp/local-dsh-model-usage-0.2.2.tgz' });

  const wrong = await T.previewLocalUpdate('/tmp/x.tgz', async () => ({
    ok: true,
    status: 200,
    text: async () => JSON.stringify({ spec: '/tmp/x.tgz', name: '@local/other', version: '0.2.2' }),
  })).then(() => null, (error) => error);
  assert.equal(wrong.code, 'wrong-package');

  const refused = await T.previewLocalUpdate('/tmp/x.tgz', async () => ({
    ok: false,
    status: 422,
    text: async () => JSON.stringify({ error: 'wrong-package', message: 'not this package' }),
  })).then(() => null, (error) => error);
  assert.equal(refused.code, 'wrong-package');
  assert.equal(refused.status, 422);

  const unauthorized = await T.previewLocalUpdate('/tmp/x.tgz', async () => ({
    ok: false, status: 401, text: async () => '',
  })).then(() => null, (error) => error);
  assert.equal(unauthorized.code, 'unauthorized');

  const fileSpec = await T.previewLocalUpdate('/tmp/local-dsh-model-usage-0.2.3.tgz', async () => ({
    ok: true,
    status: 200,
    text: async () => JSON.stringify({
      spec: 'file:/tmp/local-dsh-model-usage-0.2.3.tgz',
      name: '@local/dsh-model-usage',
      version: '0.2.3',
    }),
  }));
  assert.equal(fileSpec.spec, 'file:/tmp/local-dsh-model-usage-0.2.3.tgz');
  assert.equal(fileSpec.version, '0.2.3');

  const malformed = await T.previewLocalUpdate('/tmp/x.tgz', async () => ({
    ok: true, status: 200, text: async () => 'not json',
  })).then(() => null, (error) => error);
  assert.equal(malformed.code, 'protocol');

  const relative = await T.previewLocalUpdate('/tmp/x.tgz', async () => ({
    ok: true,
    status: 200,
    text: async () => JSON.stringify({ spec: 'local-dsh-model-usage-0.2.2.tgz', name: '@local/dsh-model-usage', version: '0.2.2' }),
  })).then(() => null, (error) => error);
  assert.equal(relative.code, 'protocol');

  const network = await T.previewLocalUpdate('/tmp/x.tgz', async () => {
    throw new Error('offline');
  }).then(() => null, (error) => error);
  assert.equal(network.code, 'network');
});

await test('local update text: host preview codes and result wording are honest', async () => withNavigator(['zh-CN'], async () => {
  const t = T.createTranslator(undefined);
  assert.ok(T.updateErrorText({ code: 'not-newer' }, t).includes('不比当前运行的版本新'));
  assert.ok(T.updateErrorText({ code: 'not-bundle' }, t).includes('没有声明 DSH bundle'));
  assert.ok(T.updateErrorText({ code: 'not-bundle' }, t, true).includes('没有 DSH bundle'));
  assert.ok(T.updateErrorText({ code: 'unauthorized' }, t).includes('登录状态'));
  assert.ok(T.localUpdateResultText({ application: 'restart-required', version: '0.2.3', restartReason: 'no-hmr' }, t).includes('重启 DSH'));
  assert.ok(T.localUpdateResultText({ application: 'overridden', version: '0.2.3' }, t).includes('更高层覆盖'));
  assert.ok(T.localUpdateResultText({ application: 'applied', version: '0.2.3' }, t).includes('已生效'));
}));

await test('local update controller: preview, path reset, confirm identity, done', async () => {
  const fakeRemote = fakePluginRemote();
  const fake = fakeUpdateFace({ remote: fakeRemote.remote });
  const controller = T.createLocalUpdateController(fake.face, { requestId: () => 'req-1' });
  const states = [];
  controller.subscribe(() => states.push(controller.getState().phase));
  controller.open();
  assert.equal(controller.getState().open, true);
  controller.setPath('/tmp/local-dsh-model-usage-0.2.2.tgz');
  await controller.preview();
  assert.equal(controller.getState().phase, 'confirm');
  assert.equal(controller.getState().preview.version, '0.2.2');

  controller.setPath('/tmp/another.tgz');
  assert.equal(controller.getState().preview, null);
  assert.equal(controller.getState().phase, 'editing');

  await controller.preview();
  await controller.confirm();
  assert.equal(controller.getState().phase, 'done');
  assert.equal(controller.getState().result.application, 'applied');
  assert.equal(fakeRemote.calls.install.length, 1);
  assert.equal(fakeRemote.calls.install[0].spec, '/tmp/local-dsh-model-usage-0.2.2.tgz');
  assert.deepEqual(fakeRemote.calls.install[0].options, {
    enabled: true,
    requestId: 'req-1',
    expected: { name: '@local/dsh-model-usage', version: '0.2.2' },
  });
  assert.ok(states.includes('checking'));
  assert.ok(states.includes('installing'));
  assert.ok(states.includes('done'));
  controller.dispose();
});

await test('local update controller: double confirm calls install once', async () => {
  let resolveInstall;
  const fakeRemote = fakePluginRemote({
    install: () => new Promise((resolve) => { resolveInstall = resolve; }),
  });
  const fake = fakeUpdateFace({ remote: fakeRemote.remote });
  const controller = T.createLocalUpdateController(fake.face, { requestId: () => 'req-2' });
  controller.setPath('/tmp/local-dsh-model-usage-0.2.2.tgz');
  await controller.preview();
  const first = controller.confirm();
  const second = controller.confirm();
  assert.equal(fakeRemote.calls.install.length, 1, 'second click while installing must be ignored');
  resolveInstall({ ok: true, value: { application: 'applied', stage: 'enable', version: '0.2.2' } });
  await Promise.all([first, second]);
  assert.equal(controller.getState().phase, 'done');
  controller.dispose();
});

await test('local update controller: preview rejection and manager missing', async () => {
  const rejecting = fakeUpdateFace({
    preview: async () => { throw Object.assign(new Error('bad'), { code: 'wrong-package', status: 409 }); },
  });
  const rejected = T.createLocalUpdateController(rejecting.face);
  rejected.setPath('/tmp/x.tgz');
  await rejected.preview();
  assert.equal(rejected.getState().phase, 'editing');
  assert.equal(rejected.getState().error.code, 'wrong-package');
  rejected.dispose();

  const missing = fakeUpdateFace({ remote: null });
  const controller = T.createLocalUpdateController(missing.face);
  controller.setPath('/tmp/local-dsh-model-usage-0.2.2.tgz');
  await controller.preview();
  await controller.confirm();
  assert.equal(controller.getState().phase, 'failed');
  assert.equal(controller.getState().error.code, 'manager-unavailable');
  controller.dispose();
});

await test('local update controller: official Remote refusal is failed, transport loss is unknown', async () => withNavigator(['zh-CN'], async () => {
  const refused = fakePluginRemote({
    install: async () => ({ ok: false, error: { code: 'already-installed', message: 'same spec' } }),
  });
  const failure = T.createLocalUpdateController(fakeUpdateFace({ remote: refused.remote }).face);
  failure.setPath('/tmp/local-dsh-model-usage-0.2.3.tgz');
  await failure.preview();
  await failure.confirm();
  assert.equal(failure.getState().phase, 'failed');
  assert.equal(failure.getState().error.code, 'already-installed');
  assert.equal(refused.calls.wait.length, 0, 'official refusal must not reconcile as a lost result');
  assert.ok(T.updateErrorText(failure.getState().error, T.createTranslator(undefined), true).includes('文件名'));
  failure.dispose();

  const transport = fakePluginRemote({
    install: async () => ({ ok: false, error: { code: 'gateway/timeout', message: 'timeout' } }),
    wait: async () => ({ ok: true, value: null }),
  });
  const lost = T.createLocalUpdateController(fakeUpdateFace({ remote: transport.remote }).face);
  lost.setPath('/tmp/local-dsh-model-usage-0.2.3.tgz');
  await lost.preview();
  await lost.confirm();
  assert.equal(lost.getState().phase, 'unknown');
  assert.equal(transport.calls.wait.length, 1);
  lost.dispose();
}));

await test('local update controller: restart, failed, cancelled and unknown are distinct', async () => {
  const restarting = fakePluginRemote({
    install: async () => ({ ok: true, value: { application: 'restart-required', restartReason: 'no-hmr', stage: 'enable', version: '0.2.2' } }),
  });
  const restart = T.createLocalUpdateController(fakeUpdateFace({ remote: restarting.remote }).face);
  restart.setPath('/tmp/x.tgz');
  await restart.preview();
  await restart.confirm();
  assert.equal(restart.getState().phase, 'done');
  assert.equal(restart.getState().result.application, 'restart-required');
  assert.equal(restart.getState().result.restartReason, 'no-hmr');
  restart.dispose();

  const failing = fakePluginRemote({
    install: async () => ({
      ok: true,
      value: {
        application: 'failed', stage: 'install', error: { code: 'unexpected-package' },
        packageResult: { logPath: '/tmp/host/pnpm.log' },
      },
    }),
  });
  const failure = T.createLocalUpdateController(fakeUpdateFace({ remote: failing.remote }).face);
  failure.setPath('/tmp/x.tgz');
  await failure.preview();
  await failure.confirm();
  assert.equal(failure.getState().phase, 'failed');
  assert.equal(failure.getState().error.code, 'unexpected-package');
  assert.equal(failure.getState().logPath, '/tmp/host/pnpm.log');
  failure.dispose();

  let resolveInstall;
  const cancelling = fakePluginRemote({
    install: () => new Promise((resolve) => { resolveInstall = resolve; }),
    cancel: async () => ({ ok: true, value: { status: 'cancelled' } }),
  });
  const cancelled = T.createLocalUpdateController(fakeUpdateFace({ remote: cancelling.remote }).face);
  cancelled.setPath('/tmp/x.tgz');
  await cancelled.preview();
  const running = cancelled.confirm();
  await flush();
  await cancelled.cancel();
  assert.equal(cancelling.calls.cancel.length, 1);
  assert.equal(cancelling.calls.cancel[0], cancelling.calls.install[0].options.requestId);
  assert.equal(cancelled.getState().phase, 'cancelling');
  resolveInstall({ ok: true, value: { application: 'cancelled', stage: 'install' } });
  await running;
  assert.equal(cancelled.getState().phase, 'cancelled');
  cancelled.dispose();

  const lost = fakePluginRemote({
    install: async () => ({ ok: false, error: { message: 'connection closed' } }),
    wait: async () => ({ ok: true, value: null }),
  });
  const unknown = T.createLocalUpdateController(fakeUpdateFace({ remote: lost.remote }).face);
  unknown.setPath('/tmp/x.tgz');
  await unknown.preview();
  await unknown.confirm();
  assert.equal(unknown.getState().phase, 'unknown');
  assert.equal(lost.calls.wait.length, 1);
  unknown.dispose();
});

await test('local update controller: Host stage event updates the installing state', async () => {
  let resolveInstall;
  const fakeRemote = fakePluginRemote({
    install: () => new Promise((resolve) => { resolveInstall = resolve; }),
  });
  const controller = T.createLocalUpdateController(fakeUpdateFace({ remote: fakeRemote.remote }).face, { requestId: () => 'req-3' });
  controller.setPath('/tmp/x.tgz');
  await controller.preview();
  const running = controller.confirm();
  fakeRemote.emit('plugin-manager/install-state', { requestId: 'req-3', phase: 'applying' });
  assert.equal(controller.getState().stage, 'applying');
  resolveInstall({ ok: true, value: { application: 'applied', stage: 'enable', version: '0.2.2' } });
  await running;
  assert.equal(controller.getState().phase, 'done');
  controller.dispose();
});

await test('local update UI: button opens the modal, check and confirm are explicit, path change clears preview', async () => {
  await withNavigator(['zh-CN'], async () => {
    const t = T.createTranslator(undefined);
    const fakeRemote = fakePluginRemote();
    // 0.2.10：弹窗里不再有临时地址输入框，安装入口回到版本行本身。
    const fake = fakeVersionsFace({
      remote: fakeRemote.remote,
      preview: async (path) => ({
        spec: 'file:' + path,
        name: '@local/dsh-model-usage',
        version: '0.3.0',
      }),
    });
    const controller = T.createLocalUpdateController(fake.face, {
      now: () => 1, requestId: () => 'req-ui', storage: fakeSourceStorage(),
    });
    const source = fakeSource(readySnapshot(PAYLOAD_TOTAL));
    // 0.2.7：面板不再住在统计页里，未打开时 overlay 一个节点都不渲染。
    const surface = renderUpdateSurface(t, source, controller);
    assert.equal(surface.dialog, null, '没有打开更新时 overlay 不渲染任何节点');
    assert.equal(byClass(surface.node, 'dshmu-update-panel').length, 0, '统计页里不再有内联面板');
    const button = byClass(surface.page, 'dshmu-update')[0];
    assert.ok(button, 'update button beside refresh');
    assert.equal(textOf(button), '更新（本地）');
    assert.equal(button.props['aria-expanded'], false);
    button.props.onClick();
    await flush();
    let node = surface.render().node;
    assert.equal(byClass(node, 'dshmu-update')[0].props['aria-expanded'], true);
    // 面板现在是官方 shell.overlay 槽里的真弹窗：容器契约先钉住。
    const dialog = byClass(node, 'dshmu-dialog')[0];
    assert.ok(dialog, '弹窗由 overlay 渲染');
    assert.equal(dialog.props.role, 'dialog');
    assert.equal(dialog.props['aria-modal'], true);
    assert.equal(byClass(node, 'dshmu-dialog-backdrop').length, 1, '只有一层遮罩（没有子弹窗）');
    assert.equal(dialog.props.tabIndex, -1, '弹窗自身可接管焦点');
    assert.equal('inert' in dialog.props, false, '没有子弹窗时背景层照常可交互');
    const panel = byClass(node, 'dshmu-update-panel')[0];
    assert.ok(panel, '0.2.2 的面板内容整体搬进了弹窗');
    assert.equal(panel.props.role, 'region');

    // 0.2.10 页脚：右侧相邻两个按钮，顺序固定，「检查」在最右且 DOM 顺序最后。
    const footer = byClass(node, 'dshmu-update-footer')[0];
    assert.ok(footer, '有页脚');
    assert.equal(footer.props.role, 'group');
    assert.equal(footer.props['aria-label'], '更新操作');
    const footerButtons = byTag(footer, 'button');
    assert.equal(footerButtons.length, 2, '页脚只有这两个按钮');
    assert.equal(textOf(footerButtons[0]), '更新来源与自定义路径');
    assert.equal(footerButtons[0].props['data-dshmu-update-action'], 'sources');
    assert.equal(footerButtons[0].props['aria-haspopup'], 'dialog');
    assert.equal(textOf(footerButtons[1]), '检查');
    assert.equal(footerButtons[1].props['data-dshmu-update-action'], 'check');

    // 0.2.11：零来源 ⇒ 那唯一的「检查」disabled，硬点也不发任何请求：
    // 没有默认目录列表可读，没有 latest，没有预览，也没有结果区占位。
    assert.equal(footerButtons[1].props.disabled, true, '零来源时唯一的检查按钮禁用');
    assert.equal(footerButtons[1].props['data-dshmu-check-enabled'], 'false');
    assert.equal(footerButtons[1].props['data-dshmu-check-sources'], '0');
    const previewsBefore = fake.previewCalls.length;
    const fetchesBefore = fake.versionsFetchLog.length;
    const metaBefore = fake.metadataCalls.length;
    footerButtons[1].props.onClick();
    await flush();
    await flush();
    node = surface.render().node;
    assert.equal(fake.previewCalls.length, previewsBefore, '无可识别地址时一笔预览都不发');
    assert.equal(fake.versionsFetchLog.length, fetchesBefore, '零来源绝不读任何目录列表');
    assert.equal(fake.metadataCalls.length, metaBefore, '点检查不会顺带再取元数据');
    assert.equal(byClass(node, 'dshmu-update-run-block').length, 0, '没真跑过就不占位');
    assert.equal(byClass(node, 'dshmu-update-empty')[0].props['data-dshmu-update-empty'], 'no-sources',
      '空列表给出「先添加来源」的提示');
    assert.equal(fakeRemote.calls.install.length, 0, '检查永不安装');

    // 页脚第一个按钮 = 独立来源管理子弹窗；打开它零网络。
    const fetchesOpen = fake.versionsFetchLog.length;
    const previewsOpen = fake.previewCalls.length;
    footerButtons[0].props.onClick();
    node = surface.render().node;
    const manager = byClass(node, 'dshmu-source-manager')[0];
    assert.ok(manager, '来源管理子弹窗出现');
    assert.equal(manager.props.role, 'dialog');
    assert.equal(manager.props['aria-modal'], true);
    assert.equal(byClass(node, 'dshmu-dialog').length, 2, '主弹窗保持挂载，子弹窗叠在上面');
    assert.equal(byClass(node, 'dshmu-dialog')[0].props.inert, '', '背景层随即 inert');
    assert.equal(byClass(node, 'dshmu-dialog')[0].props['data-dshmu-dialog-inactive'], 'true');
    assert.equal(fake.versionsFetchLog.length, fetchesOpen, '打开来源管理不多发一笔列表读取');
    assert.equal(fake.previewCalls.length, previewsOpen, '打开来源管理零预览');
    byClass(manager, 'dshmu-source-done')[0].props.onClick();
    node = surface.render().node;
    assert.equal(byClass(node, 'dshmu-source-manager').length, 0, '「完成」只收这一层');
    assert.equal('inert' in byClass(node, 'dshmu-dialog')[0].props, false, '背景恢复可交互');

    // 0.2.11：想要有行，必须「显式添加一条来源 + 点唯一的检查」。添加本身零请求。
    const fetchesBeforeDir = fake.versionsFetchLog.length;
    assert.equal(controller.addSource('/tmp/artifacts'), null, '目录来源可以显式保存');
    assert.equal(fake.versionsFetchLog.length, fetchesBeforeDir, '添加来源一笔请求都不发');
    assert.equal(fake.metadataCalls.length, metaBefore, '添加来源也不重取元数据');
    node = surface.render().node;
    assert.equal(byTag(byClass(node, 'dshmu-update-footer')[0], 'button')[1].props.disabled, false,
      '有一条来源后检查即可用');
    assert.equal(byTag(byClass(node, 'dshmu-update-footer')[0], 'button')[1].props['data-dshmu-check-enabled'], 'true');
    await controller.runCheck();
    node = surface.render().node;
    assert.equal(fake.versionsFetchLog.length, fetchesBeforeDir + 1, '一次检查 = 一笔只读列表');
    assert.match(fake.versionsFetchLog[fetchesBeforeDir].url,
      /^\/api\/dsh-model-usage\/local-update\/versions\?dir=/, '列表调用永远带显式 dir');
    assert.equal(fake.previewCalls.length, previewsBefore, '目录检查自己不做任何预览');
    assert.equal(fakeRemote.calls.install.length, 0, '检查永不安装');

    // 版本行 Install：预览 → 独立确认子弹窗；一次点击绝不安装。
    const newerRow = versionRowNode(node, '0.3.0');
    assert.ok(newerRow, '检查出来的目录行里有可更新的一行');
    assert.equal(newerRow.props['data-dshmu-origin'], 'dir');
    assert.equal(newerRow.props['data-dshmu-source-value'], '/tmp/artifacts');
    rowActionButton(newerRow).props.onClick();
    await flush();
    node = surface.render().node;
    assert.equal(fake.previewCalls.length, previewsBefore + 1, '行安装只发一笔预览');
    assert.equal(fakeRemote.calls.install.length, 0, '预览之后仍未安装');
    const confirmLayer = byClass(node, 'dshmu-update-confirm-dialog')[0];
    assert.ok(confirmLayer, '0.2.10：确认是独立子弹窗，不再是主弹窗里的区块');
    assert.equal(confirmLayer.props['data-dshmu-subdialog'], 'confirm');
    assert.equal(textOf(byClass(confirmLayer, 'dshmu-update-spec')[0]),
      'file:/tmp/artifacts/v0.3.0/local-dsh-model-usage-0.3.0.tgz');
    assert.equal(textOf(node).includes('/tmp/local-dsh-model-usage-0.2.2.tgz'), false, '主弹窗里没有旧的确认区');
    const confirmButton = byTag(confirmLayer, 'button').find((item) => textOf(item) === '确认更新');
    assert.ok(confirmButton, '「确认更新」只在确认子弹窗里');
    confirmButton.props.onClick();
    await flush();
    node = surface.render().node;
    assert.equal(fakeRemote.calls.install.length, 1);
    assert.equal(fakeRemote.calls.install[0].spec, 'file:/tmp/artifacts/v0.3.0/local-dsh-model-usage-0.3.0.tgz');
    assert.deepEqual(fakeRemote.calls.install[0].options.expected, { name: '@local/dsh-model-usage', version: '0.3.0' });
    assert.equal(byClass(node, 'dshmu-update-confirm-dialog').length, 0, '安装一开始就收起确认层');
    assert.ok(textOf(node).includes('已更新到 0.2.2'), '结果文案仍来自官方 ChangeResult');
    assert.equal(textOf(byClass(node, 'dshmu-update-actions')[0]).includes('再次更新'), true);
    controller.dispose();
  });
});

await test('local update UI: changing the path clears a confirmed preview', async () => {
  await withNavigator(['zh-CN'], async () => {
    const t = T.createTranslator(undefined);
    const fake = fakeUpdateFace({ remote: fakePluginRemote().remote });
    const controller = T.createLocalUpdateController(fake.face);
    const source = fakeSource(readySnapshot(PAYLOAD_TOTAL));
    const surface = renderUpdateSurface(t, source, controller);
    byClass(surface.page, 'dshmu-update')[0].props.onClick();
    let node = surface.render().node;
    assert.ok(byClass(node, 'dshmu-dialog')[0], '面板在弹窗里');
    // 0.2.10：弹窗里没有临时输入框了，改路径是控制器/采纳原语的事，界面契约不变。
    controller.setPath('/tmp/a.tgz');
    await controller.preview();
    node = surface.render().node;
    assert.ok(byClass(node, 'dshmu-update-confirm-dialog')[0], '预览通过后确认层出现');
    assert.equal(controller.getState().subdialog, 'confirm');
    controller.setPath('/tmp/b.tgz');
    node = surface.render().node;
    assert.equal(byClass(node, 'dshmu-update-preview').length, 0, '换路径即作废确认区');
    assert.equal(byClass(node, 'dshmu-update-confirm-dialog').length, 0, '确认层跟着一起收起');
    assert.equal(controller.getState().subdialog, null);
    assert.equal(byTag(node, 'button').some((item) => textOf(item) === '确认更新'), false);
    controller.dispose();
  });
});

/* ---------------- v0.2.7：本机来源弹窗（列表 / 折叠路径 / 显式确认 / GitHub 仅占位） ---------------- */

await test('v0.2.7 dialog: real modal container, focus handoff, Esc/backdrop rules, no accidental dismissal', async () => {
  await withNavigator(['zh-CN'], async () => {
    const t = T.createTranslator(undefined);
    const installGate = deferred();
    const remote = fakePluginRemote({ install: () => installGate.promise });
    const fake = fakeVersionsFace({
      remote: remote.remote,
      preview: async (path) => ({ spec: 'file:' + path, name: '@local/dsh-model-usage', version: '0.2.8' }),
    });
    const controller = T.createLocalUpdateController(fake.face, { now: () => 1 });
    const source = fakeSource(readySnapshot(PAYLOAD_TOTAL));
    const surface = renderUpdateSurface(t, source, controller);
    assert.equal(surface.dialog, null, '关闭时 overlay 一个节点都不渲染');
    byClass(surface.page, 'dshmu-update')[0].props.onClick();
    let node = surface.render().node;
    const dialog = byClass(node, 'dshmu-dialog')[0];
    const backdrop = byClass(node, 'dshmu-dialog-backdrop')[0];
    assert.ok(dialog && backdrop, '遮罩 + 弹窗两层');
    assert.equal(dialog.props.role, 'dialog');
    assert.equal(dialog.props['aria-modal'], true);
    assert.equal(dialog.props['aria-labelledby'], T.UPDATE_TITLE_ID);
    assert.equal(dialog.props.tabIndex, -1);
    // 0.2.11：主弹窗不再有说明段落，也不再挂 aria-describedby（引用会落空）。
    assert.equal(dialog.props['aria-describedby'], undefined, '主弹窗没有 aria-describedby');
    assert.equal(dialog.props['data-dshmu-dialog-explanatory'], 'false');
    assert.equal(byClass(dialog, 'dshmu-update-hint').length, 0, '弹窗里没有说明性段落');
    assert.ok(textOf(byClass(dialog, 'dshmu-update-head')[0]).includes('更新'), '头部有标题');
    // 遮罩只在点到弹窗容器本身时关闭：模拟 ref 接管容器。
    const self = { focus() {}, querySelectorAll: () => [], ownerDocument: {} };
    dialog.props.ref(self);
    backdrop.props.onMouseDown({ target: {} });
    assert.equal(controller.getState().open, true, '点在弹窗内容上不关闭');
    let prevented = 0;
    dialog.props.onKeyDown({ key: 'Escape', preventDefault: () => { prevented += 1; } });
    assert.equal(controller.getState().open, false, 'Esc 关闭弹窗');
    assert.equal(prevented, 1, 'Esc 被弹窗吃掉，不漏给页面');
    assert.equal(surface.render().dialog, null, '关闭后 overlay 归零');

    // 重装进行中：Esc、遮罩、关闭按钮全部失效，安装不被误关。
    controller.open();
    controller.setPath('/tmp/a.tgz');
    await controller.preview();
    const running = controller.confirm();
    node = surface.render().node;
    const busyDialog = byClass(node, 'dshmu-dialog')[0];
    const busyBackdrop = byClass(node, 'dshmu-dialog-backdrop')[0];
    busyDialog.props.ref(self);
    assert.equal(byClass(node, 'dshmu-update-close')[0].props.disabled, true, '安装中关闭按钮禁用');
    busyBackdrop.props.onMouseDown({ target: self });
    assert.equal(controller.getState().open, true, '遮罩点不断正在进行的安装');
    busyDialog.props.onKeyDown({ key: 'Escape', preventDefault: () => {} });
    assert.equal(controller.getState().open, true, 'Esc 也点不断正在进行的安装');
    installGate.resolve({ ok: true, value: { application: 'applied', version: '0.2.8' } });
    await running;
    assert.equal(controller.getState().phase, 'done', 'result=' + JSON.stringify(controller.getState().result) + ' err=' + JSON.stringify(controller.getState().error));
    controller.dispose();
  });
});

await test('v0.2.7 dialogKeydown unit: Tab is confined inside the dialog, other keys pass through', async () => {
  const first = { name: 'first', focus() { this.focused = true; } };
  const last = { name: 'last', focus() { this.focused = true; } };
  const container = {
    querySelectorAll: () => [first, last],
    ownerDocument: { activeElement: null },
  };
  let closed = 0;
  const close = () => { closed += 1; };
  const event = (key, shift) => ({ key, shiftKey: shift === true, preventDefault() { this.prevented = true; } });

  container.ownerDocument.activeElement = last;
  const e1 = event('Tab');
  assert.equal(T.dialogKeydown(e1, container, true, close), true);
  assert.equal(e1.prevented, true, '最后一个元素上 Tab 被拦下');
  assert.equal(first.focused, true, 'Tab 绕回第一个可聚焦元素');

  container.ownerDocument.activeElement = first;
  const e2 = event('Tab', true);
  assert.equal(T.dialogKeydown(e2, container, true, close), true);
  assert.equal(e2.prevented, true);
  assert.equal(last.focused, true, 'Shift+Tab 绕到最后一个');

  container.ownerDocument.activeElement = container;
  const e3 = event('Tab', true);
  T.dialogKeydown(e3, container, true, close);
  assert.equal(e3.prevented, true, '焦点还在弹窗容器上时 Shift+Tab 也拦住');

  const middle = { name: 'middle', focused: false };
  container.ownerDocument.activeElement = middle;
  const e4 = event('Tab');
  assert.equal(T.dialogKeydown(e4, container, true, close), true);
  assert.equal(e4.prevented, undefined, '中间元素上的 Tab 照常走，不抢焦点');

  const e5 = event('a');
  assert.equal(T.dialogKeydown(e5, container, true, close), false, '普通按键不拦截：输入框照常打字');
  assert.equal(closed, 0);

  const empty = { querySelectorAll: () => [], ownerDocument: {} };
  const e6 = event('Tab');
  assert.equal(T.dialogKeydown(e6, empty, true, close), true, '无可聚焦元素时 Tab 也圈在弹窗里');
  assert.equal(e6.prevented, true);

  const e7 = event('Escape');
  assert.equal(T.dialogKeydown(e7, container, false, close), true, '不可关闭时 Escape 仍被吃掉');
  assert.equal(closed, 0, '但绝不关闭');
});

await test('v0.2.10 UI: the folded area is gone and the footer carries exactly two adjacent buttons', async () => {
  await withNavigator(['zh-CN'], async () => {
    const t = T.createTranslator(undefined);
    const fake = fakeVersionsFace({});
    const controller = T.createLocalUpdateController(fake.face, { now: () => 1 });
    const source = fakeSource(readySnapshot(PAYLOAD_TOTAL));
    const surface = renderUpdateSurface(t, source, controller);
    byClass(surface.page, 'dshmu-update')[0].props.onClick();
    await flush();
    // 0.2.11：行只可能来自「显式来源 + 点检查」，所以先加一条目录来源再跑一次检查。
    controller.addSource('/tmp/artifacts');
    await controller.runCheck();
    const node = surface.render().node;
    const dialog = byClass(node, 'dshmu-dialog')[0];

    // 0.2.9 的 <details> 折叠区彻底下线：DOM 里既没有 details/summary，也没有那行提示。
    assert.equal(byClass(node, 'dshmu-update-advanced').length, 0, '没有折叠区');
    assert.equal(byTag(dialog, 'details').length, 0, '弹窗里不存在 details');
    assert.equal(byTag(dialog, 'summary').length, 0, '弹窗里不存在 summary');
    assert.equal(byClass(node, 'dshmu-update-hint').length, 0, '0.2.11：主弹窗不再有说明性段落');
    assert.equal(byClass(node, 'dshmu-update-check').length, 0, '0.2.9 的折叠区检查按钮已不在');
    // 0.2.11：重复的检查入口全部消失 —— 没有 latest 区、没有 reload，页脚只有那一个检查。
    assert.equal(byClass(node, 'dshmu-update-latest').length, 0, '没有 latest 提示');
    assert.equal(byClass(node, 'dshmu-update-latest-block').length, 0, '没有「检查最新本地版本」那一块');
    assert.equal(byClass(node, 'dshmu-update-versions-reload').length, 0, '没有「重新读取版本列表」按钮');
    assert.equal(dialog.props['aria-describedby'], undefined, '主弹窗不再引用说明节点');
    const checkButtons = byTag(dialog, 'button').filter(
      (item) => item.props['data-dshmu-update-action'] === 'check');
    assert.equal(checkButtons.length, 1, '整个弹窗里只有一颗「检查」');
    const footerRow = byClass(node, 'dshmu-update-footer')[0];
    assert.equal(footerRow.props['data-dshmu-update-footer'], 'true');
    assert.equal(byTag(footerRow, 'button').length, 2, '页脚只有来源 + 检查两个按钮');
    assert.equal(Array.isArray(footerRow.props.children) && footerRow.props.children.length, 2);
    assert.equal(footerRow.props.children[1].props['data-dshmu-update-action'], 'check',
      '「检查」就是页脚最后一个孩子');
    assert.equal(footerRow.props.children[0].props['data-dshmu-update-action'], 'sources');

    // 主弹窗里没有任何自由文本面：地址只能在来源管理子弹窗里输入。
    assert.equal(byTag(dialog, 'input').length, 0, '主弹窗零输入框');
    assert.equal(byTag(dialog, 'textarea').length, 0, '没有第二个自由文本面');
    assert.equal(byTag(dialog, 'select').length, 0, '没有来源下拉框');
    assert.equal(byTag(dialog, 'input').some((item) => item.props.type === 'file'), false, '永不上传浏览器本地文件');

    // 版本列表块与四列标签逐字保留（0.2.7 的表格形状是这一版的地基）。
    const block = byClass(node, 'dshmu-update-versions-block')[0];
    assert.ok(block, '本机版本列表仍在弹窗首屏');
    assert.equal(block.props['data-dshmu-versions-state'], 'done');
    const headers = byTag(block, 'th').map((item) => textOf(item));
    assert.deepEqual(headers, ['版本', '状态', '文件路径', '操作'], '四列与标签逐字不变');
    assert.ok(textOf(block).includes('正在运行的版本：0.2.7'), '运行版本行逐字不变');
    const flags = byClass(block, 'dshmu-update-flag').map((item) => textOf(item));
    assert.deepEqual(flags, ['可更新', '当前', '较旧'], '三档标签逐字不变');

    // 页脚：两个相邻按钮 + 固定顺序；「检查」在最右。
    const panel = byClass(node, 'dshmu-update-panel')[0];
    const kids = panel.children;
    const footer = byClass(panel, 'dshmu-update-footer')[0];
    assert.equal(textOf(kids[kids.length - 1]), textOf(footer), '页脚是面板的最后一块');
    assert.equal(kids[kids.length - 1].props.className, 'dshmu-update-footer');
    const pair = byTag(footer, 'button');
    assert.equal(pair.length, 2);
    assert.equal(textOf(pair[0]), '更新来源与自定义路径');
    assert.equal(textOf(pair[1]), '检查');
    assert.ok(t('update.sourcesButton').includes('自定义路径') && t('update.check') === '检查');

    // 「重新读取版本列表」仍在原位、仍是原标签；没跑过检查时结果区完全不占位。
    assert.equal(byClass(block, 'dshmu-update-versions-reload').length, 0, '没有第二处读取入口');
    assert.equal(byClass(node, 'dshmu-update-run-block')[0].props['data-dshmu-run-state'], 'done',
      '跑过一次检查之后结果区才出现');
    assert.equal(byClass(node, 'dshmu-update-run-block').length, 1, '结果区只有一块');
    assert.equal(controller.getState().run.status, 'done', '0.2.11：这一题自己跑过一次检查');
    assert.equal(controller.getState().subdialog, null);
    // 0.2.11：清单里只有这一题自己添加的那条显式来源，没有任何默认注入。
    assert.deepEqual(controller.getState().sources.items, ['/tmp/artifacts']);
    assert.equal(T.SOURCE_STORAGE_KEY, 'dshmu.update.sources.v1', '沿用同一个作用域键，迁移不新增默认');
    controller.dispose();
  });
});

await test('v0.2.9 UI: one input routes by content — local preview, remote preflight, and nothing else', async () => {
  await withNavigator(['zh-CN'], async () => {
    // --- classifyUpdateSource 是纯字符串判断：不读文件、不发请求、不排定时器 ---
    const local = T.classifyUpdateSource('/tmp/artifacts/v0.2.9/local-dsh-model-usage-0.2.9.tgz');
    assert.deepEqual(local, {
      kind: 'archive', value: '/tmp/artifacts/v0.2.9/local-dsh-model-usage-0.2.9.tgz', url: null,
    });
    assert.equal(T.classifyUpdateSource('/tmp/x.tgz#npm').kind, 'archive', 'npm 的 #fragment 尾巴照收');
    assert.equal(T.classifyUpdateSource('/tmp/x.zip').kind, 'dir', '非归档后缀按目录看待');
    assert.equal(T.classifyUpdateSource('/tmp/artifacts/').value, '/tmp/artifacts', '尾部斜杠被规范');

    // 0.2.13：github.com/owner/repo 与 canonical https 都是「仓库来源」，一律归一成 canonical
    // 小写 owner/repo；带 /releases/download/… 的那条才是远程归档地址，仍走既有远程预检。
    const bare = T.classifyUpdateSource('github.com/owner/repo');
    assert.equal(bare.kind, 'repo');
    assert.equal(bare.value, 'owner/repo');
    assert.equal(bare.repo, 'owner/repo');
    assert.equal(bare.url, null, '仓库来源永远不是一个 URL，也不是归档');
    const canonical = T.classifyUpdateSource('  https://GitHub.com/Kliog/Dsh-Model-Usage/  ');
    assert.equal(canonical.kind, 'repo');
    assert.equal(canonical.repo, 'kliog/dsh-model-usage', 'canonical 形态一律小写、剥结尾斜杠');
    const slug = T.classifyUpdateSource('kliog/dsh-model-usage');
    assert.equal(slug.kind, 'repo', '无歧义的裸 owner/repo 也是仓库来源');
    const asset = T.classifyUpdateSource('https://github.com/owner/repo/releases/download/v1.0.0/x.tgz');
    assert.equal(asset.kind, 'remote', '多一段路径的是归档 URL，不是仓库');

    const plain = T.classifyUpdateSource('  https://objects.githubusercontent.com/a/b.tgz  ');
    assert.equal(plain.kind, 'remote');
    assert.equal(plain.value, 'https://objects.githubusercontent.com/a/b.tgz', '首尾空白被忽略');
    assert.equal(plain.url, plain.value);
    assert.equal(plain.remote, 'https');

    for (const invalid of ['', '   ', 'relative/x.tgz', 'http://github.com/o/r/x.tgz',
      'https://user@github.com/o/r/x.tgz', 'ftp://host/x.tgz', 'relative/x.zip',
      'github.com/o/r/releases', 'x.test/a', '../x.tgz', 'a/b/c']) {
      assert.equal(T.classifyUpdateSource(invalid).kind, 'invalid', '不可提交：' + JSON.stringify(invalid));
    }
    assert.equal(T.classifyUpdateSource('/' + 'a'.repeat(5000)).kind, 'invalid', '超过本机路径上限');
    assert.equal(T.classifyUpdateSource('https://github.com/' + 'a'.repeat(3000)).kind, 'invalid', '超过远程 URL 上限');

    // --- 同一个控制器按内容选通道：本机走 preview{path}，远程走 previewRemote{url} ---
    const calls = [];
    const answer = (url, init) => {
      calls.push({ url, init });
      const body = url === T.REMOTE_PREVIEW_ENDPOINT
        ? { spec: '/home/u/.dsh/model-usage/remote/local-dsh-model-usage-1.0.0-abc.tgz', name: '@local/dsh-model-usage', version: '1.0.0' }
        : { spec: 'file:/tmp/local-dsh-model-usage-0.3.0.tgz', name: '@local/dsh-model-usage', version: '0.3.0' };
      return Promise.resolve({ ok: true, status: 200, text: async () => JSON.stringify(body) });
    };
    const face = T.createLocalUpdateFace(undefined, answer, answer, answer);
    const controller = T.createLocalUpdateController(face, { now: () => 1 });
    try {
      controller.setPath('/tmp/artifacts/v0.3.0/local-dsh-model-usage-0.3.0.tgz');
      await controller.preview();
      assert.equal(calls.length, 1);
      assert.equal(calls[0].url, T.PREVIEW_ENDPOINT, '本机路径只走本机预览');
      assert.deepEqual(JSON.parse(calls[0].init.body), { path: '/tmp/artifacts/v0.3.0/local-dsh-model-usage-0.3.0.tgz' });
      assert.equal(controller.getState().preview.origin, undefined, '本机预览没有 remote 来源');

      // 0.2.13：仓库来源不是归档 —— 归档预检路由永远收不到它，本地就拦下，零请求。
      controller.setPath('github.com/owner/repo');
      await controller.preview();
      assert.equal(calls.length, 1, '仓库形态绝不进 remote-update/preview');
      assert.equal(controller.getState().phase, 'editing');
      const remoteOnly = T.classifyUpdateSource('https://github.com/owner/repo/releases/download/v1.0.0/x.tgz');
      assert.equal(remoteOnly.kind, 'remote');
      assert.equal(remoteOnly.url, 'https://github.com/owner/repo/releases/download/v1.0.0/x.tgz');

      // 识别不出：原地不动，零请求，零错误通道（短提示已经在输入框下面）。
      controller.setPath('not-an-address');
      await controller.preview();
      assert.equal(calls.length, 1, '不可提交的输入不发任何请求');
      assert.equal(controller.getState().phase, 'editing');
      assert.equal(controller.getState().error, null, '不写 error 通道');
    } finally {
      controller.dispose();
    }

    // 旧 Host（face 上没有 previewRemote）：明确报不可用，绝不发半截请求。
    const legacy = fakeVersionsFace({});
    const legacyController = T.createLocalUpdateController(legacy.face, { now: () => 1 });
    legacyController.setPath('https://github.com/owner/repo/releases/download/v1/x.tgz');
    await legacyController.preview();
    assert.equal(legacyController.getState().phase, 'editing');
    assert.equal(legacyController.getState().error.code, 'remote-unavailable');
    assert.equal(legacy.previewCalls.length, 0, '没有 previewRemote 就不发请求');
    legacyController.dispose();

    // 来源不再是用户选项：setSource / state.source 已删除。
    assert.equal(typeof controller.setSource, 'undefined');
    assert.equal('source' in controller.getState(), false, '状态里不再有 source');

    // 数据层同样只认 local：kind 不是 local 的整份信封是协议错误，不是「另一种来源」。
    let rejected = null;
    try {
      await T.fetchLocalVersions('/tmp/artifacts', async () => ({
        ok: true, status: 200,
        text: async () => JSON.stringify({ ...versionsEnvelope(), source: { kind: 'github', path: 'https://example.invalid' } }),
      }));
    } catch (error) {
      rejected = error;
    }
    assert.ok(rejected, '非 local 来源被拒绝');
    assert.equal(rejected.code, 'versions-protocol');
    assert.equal(T.UPDATE_SOURCE_KIND, 'local', '版本列表仍只来自本机目录');
  });
});

await test('v0.2.7 UI: every validated version is listed as Newer / Current / Older from SemVer precedence', async () => {
  await withNavigator(['zh-CN'], async () => {
    const t = T.createTranslator(undefined);
    const fake = fakeVersionsFace({
      versions: () => Promise.resolve(versionsEnvelope({
        truncated: true,
        versions: [versionRow('0.3.0'), versionRow('0.2.7'), versionRow('0.2.6'), versionRow('0.2.8-beta.1'), versionRow('0.2.7-beta.2')],
      })),
    });
    const controller = T.createLocalUpdateController(fake.face, { now: () => 1 });
    const source = fakeSource(readySnapshot(PAYLOAD_TOTAL));
    const surface = renderUpdateSurface(t, source, controller);
    byClass(surface.page, 'dshmu-update')[0].props.onClick();
    await flush();
    // 0.2.11：行只可能来自「显式来源 + 点检查」，所以先加一条目录来源再跑一次检查。
    controller.addSource('/tmp/artifacts');
    await controller.runCheck();
    const node = surface.render().node;
    const block = byClass(node, 'dshmu-update-versions-block')[0];
    assert.ok(block, '版本列表区块在弹窗里');
    assert.equal(block.props.role, 'group');
    assert.equal(block.props['data-dshmu-versions-state'], 'done');
    assert.ok(textOf(block).includes('本次检查的可用版本'));
    assert.ok(textOf(block).includes('正在运行的版本：0.2.7'), '正在跑的版本在表头说明');
    assert.equal(byClass(block, 'dshmu-update-current-version')[0].props['data-dshmu-running-version'], '0.2.7');

    const headers = byTag(byClass(block, 'dshmu-update-versions')[0], 'th').map(textOf);
    assert.deepEqual(headers, ['版本', '状态', '文件路径', '操作']);

    const rows = byClass(block, 'dshmu-update-version-row');
    assert.equal(rows.length, 5, '全部已校验的存档都列出，不只是可升级的那些');
    const expectStatus = {
      '0.3.0': 'newer', '0.2.8-beta.1': 'newer', '0.2.7': 'current',
      '0.2.7-beta.2': 'older', '0.2.6': 'older',
    };
    const expectLabel = { newer: '可更新', current: '当前', older: '较旧' };
    for (const [version, status] of Object.entries(expectStatus)) {
      const row = versionRowNode(block, version);
      assert.ok(row, '缺少 ' + version + ' 这一行');
      assert.equal(row.props['data-dshmu-status'], status, version + ' 的状态判定');
      assert.equal(textOf(byClass(row, 'dshmu-update-flag')[0]), expectLabel[status], version + ' 的文案');
      assert.equal(textOf(byClass(row, 'dshmu-update-version')[0]), version);
      assert.ok(textOf(byClass(row, 'dshmu-update-file')[0]).includes('/v' + version + '/'), '路径逐字来自 Host');
    }
    // 预发布排在同版号正式版之下：这是 SemVer 优先级，不是文件名字符串比较。
    assert.equal(versionRowNode(block, '0.2.7-beta.2').props['data-dshmu-status'], 'older');
    assert.equal(T.classifyLocalVersion('0.2.7-beta.2', '0.2.7'), 'older');
    assert.equal(T.classifyLocalVersion('0.2.7', '0.2.7'), 'current');
    assert.equal(T.classifyLocalVersion('0.2.8-beta.1', '0.2.7'), 'newer');
    assert.equal(T.classifyLocalVersion('0.2.7+build.9', '0.2.7'), 'current', '构建元数据不参与比较');
    assert.equal(T.classifyLocalVersion('nonsense', '0.2.7'), 'older', '不可解析时选安全方向：只给回滚说明');

    // 每行只有一个可点入口，且权限按状态分档。
    const newerRow = versionRowNode(block, '0.3.0');
    const currentRow = versionRowNode(block, '0.2.7');
    const olderRow = versionRowNode(block, '0.2.6');
    const newerBtn = rowActionButton(newerRow);
    const currentBtn = rowActionButton(currentRow);
    const olderBtn = rowActionButton(olderRow);
    assert.equal(textOf(newerBtn), '安装');
    assert.equal(newerBtn.props.disabled, false);
    assert.equal(newerBtn.props['data-dshmu-install-status'], 'newer');
    assert.ok(String(newerBtn.props.title).includes('显式确认'), '装的是新版的行也先讲清要确认');
    assert.equal(currentBtn.props.disabled, true, '正在运行的那一行禁用');
    assert.equal('onClick' in currentBtn.props, false, '当前版本没有任何动作');
    assert.equal(currentBtn.props['data-dshmu-install-status'], 'current');
    assert.equal(olderBtn.props.disabled, false, '较旧行仍可点，但只打开回滚说明');
    assert.equal(olderBtn.props['data-dshmu-install-status'], 'older');
    assert.ok(String(olderBtn.props.title).includes('不会自动降级'));

    // 截断只说明，不假装完整。
    assert.equal(byClass(block, 'dshmu-update-note').some((p) => textOf(p).includes('结果已被截断')), true);
    // 0.2.11：表下不再重复「列表不是安装路径」这类解释块（update.listNote 已删除）。
    assert.equal(textOf(node).includes('任何安装都要你显式确认'), false, '没有多余的说明块');
    assert.equal(t('update.listNote'), 'update.listNote', '键本身也下线了（词典回吐裸键）');
    controller.dispose();
  });
});

await test('v0.2.7 flow: a Newer row previews then needs explicit confirm; one click never installs', async () => {
  await withNavigator(['zh-CN'], async () => {
    const t = T.createTranslator(undefined);
    const remote = fakePluginRemote({
      // 官方 RPC 的回答由 Host 决定；这里如实回答装成了预览里那份 0.3.0。
      install: () => Promise.resolve({
        ok: true,
        value: { changed: true, application: 'applied', stage: 'enable', version: '0.3.0', bundle: '@local/dsh-model-usage' },
      }),
    });
    const fake = fakeVersionsFace({
      remote: remote.remote,
      preview: async (path) => ({ spec: 'file:' + path, name: '@local/dsh-model-usage', version: '0.3.0' }),
    });
    const controller = T.createLocalUpdateController(fake.face, { now: () => 1, requestId: () => 'req-027' });
    const source = fakeSource(readySnapshot(PAYLOAD_TOTAL));
    const surface = renderUpdateSurface(t, source, controller);
    byClass(surface.page, 'dshmu-update')[0].props.onClick();
    await flush();
    // 0.2.11：行只可能来自「显式来源 + 点检查」，所以先加一条目录来源再跑一次检查。
    controller.addSource('/tmp/artifacts');
    await controller.runCheck();
    let node = surface.render().node;

    const newerBtn = rowActionButton(versionRowNode(node, '0.3.0'));
    newerBtn.props.onClick();
    newerBtn.props.onClick();
    await flush();
    node = surface.render().node;
    assert.deepEqual(fake.previewCalls, ['/tmp/artifacts/v0.3.0/local-dsh-model-usage-0.3.0.tgz'], '一次点击一笔预览，重复点击被 gate.busy 挡下');
    assert.equal(remote.calls.install.length, 0, '点「安装」本身绝不安装');
    assert.equal(versionRowNode(node, '0.3.0').props['data-dshmu-selected'], 'true', '选中的那一行有标记');

    // 预览块逐字展示 Host 给的身份，页面自己不拼 spec。
    const previewBlock = byClass(node, 'dshmu-update-preview')[0];
    assert.ok(previewBlock, '预览确认块出现');
    const pairs = byTag(previewBlock, 'dl')[0].children.filter((child) => child.kind === 'el');
    const readBack = {};
    for (let index = 0; index + 1 < pairs.length; index += 2) readBack[textOf(pairs[index])] = textOf(pairs[index + 1]);
    assert.equal(readBack['包名'] || readBack['Package'], '@local/dsh-model-usage');
    assert.equal(readBack['版本'] || readBack['Version'], '0.3.0');
    assert.ok(textOf(previewBlock).includes('file:/tmp/artifacts/v0.3.0/local-dsh-model-usage-0.3.0.tgz'), 'spec 原样展示');
    assert.ok(textOf(previewBlock).includes('预览后文件仍可能变化'), 'TOCTOU 提醒在确认之前');

    const confirm = byTag(node, 'button').find((item) => textOf(item) === '确认更新');
    assert.ok(confirm, '只有显式确认才继续');
    confirm.props.onClick();
    await flush();
    node = surface.render().node;
    assert.equal(remote.calls.install.length, 1, '确认后恰好一次官方 RPC');
    assert.equal(remote.calls.install[0].spec, 'file:/tmp/artifacts/v0.3.0/local-dsh-model-usage-0.3.0.tgz');
    assert.deepEqual(remote.calls.install[0].options.expected, { name: '@local/dsh-model-usage', version: '0.3.0' });
    assert.equal(remote.calls.install[0].options.enabled, true);
    assert.equal(remote.calls.install[0].options.requestId, 'req-027');
    assert.ok(textOf(node).includes('已更新到 0.3.0'));
    // 装完：正在运行的版本变了，旧列表连同节流一起作废。
    assert.deepEqual(controller.getState().run.results, [], '装完作废这一轮的检查结果');
    assert.equal(controller.getState().selectedPath, null);
    controller.dispose();
  });
});

await test('v0.2.7 flow: an Older row shows the official rollback note with zero preview and zero RPC', async () => {
  await withNavigator(['zh-CN'], async () => {
    const t = T.createTranslator(undefined);
    const remote = fakePluginRemote();
    const fake = fakeVersionsFace({ remote: remote.remote });
    const controller = T.createLocalUpdateController(fake.face, { now: () => 1 });
    const source = fakeSource(readySnapshot(PAYLOAD_TOTAL));
    const surface = renderUpdateSurface(t, source, controller);
    byClass(surface.page, 'dshmu-update')[0].props.onClick();
    await flush();
    // 0.2.11：行只可能来自「显式来源 + 点检查」，所以先加一条目录来源再跑一次检查。
    controller.addSource('/tmp/artifacts');
    await controller.runCheck();
    let node = surface.render().node;

    // 0.2.10：较旧行的入口打开的是独立回滚子弹窗（不再是主弹窗里的内联区块）。
    const beforeDialogs = byClass(node, 'dshmu-dialog').length;
    rowActionButton(versionRowNode(node, '0.2.6')).props.onClick();
    await flush();
    node = surface.render().node;
    assert.equal(byClass(node, 'dshmu-dialog').length, beforeDialogs + 1, '子弹窗叠在主弹窗之上');
    const layer = byClass(node, 'dshmu-update-rollback-dialog')[0];
    assert.ok(layer, '官方回滚说明出现，且是独立一层');
    assert.equal(layer.props.role, 'dialog');
    assert.equal(layer.props['aria-modal'], true);
    assert.equal(layer.props['data-dshmu-subdialog'], 'rollback');
    const note = byClass(layer, 'dshmu-update-rollback')[0];
    assert.equal(note.props.role, 'status', '是说明不是错误告警');
    assert.equal(note.props['data-dshmu-rollback-version'], '0.2.6');
    const text = textOf(layer);
    assert.ok(text.includes('降级需要官方回滚流程'), '标题就在这层里');
    assert.ok(text.includes('先移除当前版本'), '说明里就是官方 remove → install 顺序');
    assert.ok(text.includes('目标版本：0.2.6'));
    assert.ok(text.includes('/tmp/artifacts/v0.2.6/local-dsh-model-usage-0.2.6.tgz'), '给出目标 tarball 路径');
    assert.ok(text.includes('dsh plugin --profile <name> remove'), '第一步给出官方 CLI 移除');
    assert.ok(text.includes('dsh plugin --profile <name> add /tmp/artifacts/v0.2.6/local-dsh-model-usage-0.2.6.tgz'), '第二步带上目标 tarball');
    assert.equal(byClass(layer, 'dshmu-update-preview').length, 0, '回滚层里没有预览');
    assert.equal(fake.previewCalls.length, 0, '较旧行不发预览');
    assert.equal(remote.calls.install.length, 0, '较旧行不发安装 RPC');
    assert.equal(controller.getState().phase, 'editing', '不进入任何安装流程');
    assert.equal(controller.getState().path, '', '也不把旧路径塞进任何提交目标');
    assert.equal(versionRowNode(node, '0.2.6').props['data-dshmu-selected'], 'false', '回滚说明不是选中行');
    assert.equal(byClass(node, 'dshmu-dialog')[0].props.inert, '', '主弹窗在此期间不可交互');

    byClass(layer, 'dshmu-update-rollback-dismiss')[0].props.onClick();
    node = surface.render().node;
    assert.equal(byClass(node, 'dshmu-update-rollback-dialog').length, 0, '「知道了」收掉这一层');
    assert.equal(byClass(node, 'dshmu-dialog').length, 1, '回到只剩主弹窗');
    assert.equal('inert' in byClass(node, 'dshmu-dialog')[0].props, false, '背景恢复');
    assert.equal(controller.getState().rollback, null);
    assert.equal(controller.getState().subdialog, null);
    assert.equal(fake.previewCalls.length, 0);
    controller.dispose();
  });
});

await test('v0.2.7 UI: unvalidated rows are counted not rendered, and a versions failure stays in its own channel', async () => {
  await withNavigator(['zh-CN'], async () => {
    const t = T.createTranslator(undefined);
    const remote = fakePluginRemote();
    const junk = [
      versionRow('0.2.5', { name: '@local/some-other-plugin' }),
      versionRow('0.2.4', { path: 'relative/local-dsh-model-usage-0.2.4.tgz' }),
      versionRow('0.2.3', { spec: '/tmp/artifacts/v0.2.3/not-a-file-spec' }),
      versionRow('0.2.2', { rawVersion: '0.2' }),
      { path: '/tmp/artifacts/v0.2.1/local-dsh-model-usage-0.2.1.tgz' },
    ];
    const fake = fakeVersionsFace({
      remote: remote.remote,
      versions: () => Promise.resolve(versionsEnvelope({ versions: [versionRow('0.2.9')].concat(junk) })),
    });
    const controller = T.createLocalUpdateController(fake.face, { now: () => 1 });
    const source = fakeSource(readySnapshot(PAYLOAD_TOTAL));
    const surface = renderUpdateSurface(t, source, controller);
    byClass(surface.page, 'dshmu-update')[0].props.onClick();
    await flush();
    // 0.2.11：行只可能来自「显式来源 + 点检查」，所以先加一条目录来源再跑一次检查。
    controller.addSource('/tmp/artifacts');
    await controller.runCheck();
    let node = surface.render().node;
    let rows = byClass(node, 'dshmu-update-version-row');
    assert.equal(rows.length, 1, '只有可校验的那一行进入 DOM');
    assert.equal(versionRowNode(node, '0.2.9').props['data-dshmu-status'], 'newer');
    const allText = textOf(node);
    for (const bad of junk) {
      assert.equal(allText.includes(bad.path), false, '被丢弃的行不进 DOM：' + bad.path);
      if (typeof bad.version === 'string') {
        assert.equal(byClass(node, 'dshmu-update-version').some((cell) => textOf(cell) === bad.version), false,
          '被丢弃的版本号也不出现：' + bad.version);
      }
    }
    assert.equal(allText.includes('some-other-plugin'), false, '被丢弃的原始内容不外泄');
    assert.ok(byClass(node, 'dshmu-update-note').some((p) => textOf(p).includes('已忽略 5 个无法校验的条目')), '丢弃数量如实说明');

    // 0.2.11：列表这笔失败只进那一行的短句：不碰统计错误区、不碰预览与安装状态。
    fake.setVersions(() => Promise.reject(Object.assign(new Error('x'), { code: 'versions-network' })));
    await controller.runCheck();
    node = surface.render().node;
    const failure = byClass(node, 'dshmu-update-run-failure')[0];
    assert.ok(failure, '这笔失败单独报告');
    assert.equal(failure.props['data-dshmu-run-failure-code'], 'versions-network');
    assert.equal(failure.props['data-dshmu-run-failure-kind'], 'dir');
    assert.ok(textOf(failure).includes('无法连接 DSH 宿主机'), '细分原因可读，但不含原始 message');
    assert.equal(byClass(surface.page, 'dshmu-error').length, 0, '统计错误区不受牵连');
    assert.equal(controller.getState().phase, 'editing', '安装通道干净');
    assert.equal(controller.getState().error, null);
    assert.equal(remote.calls.install.length, 0);
    // 唯一的触发点仍是页脚那颗「检查」：第二处读取入口已经不存在。
    assert.equal(byClass(node, 'dshmu-update-versions-reload').length, 0, '没有重载按钮');
    const before = fake.versionsCalls.length;
    await controller.runCheck();
    assert.equal(fake.versionsCalls.length, before + 1, '再点一次才再读一次');
    controller.dispose();
  });
});

await test('v0.2.11 controller: metadata once on open, never on refresh, never polled', async () => {
  await withNavigator(['zh-CN'], async () => {
    const fake = fakeVersionsFace({});
    const controller = T.createLocalUpdateController(fake.face, { now: () => 1 });
    assert.equal(controller.canLoadMetadata(), true);
    assert.equal(fake.metadataCalls.length, 0, '构造时一次都不发');
    controller.open();
    await flush();
    await flush();
    assert.equal(fake.metadataCalls.length, 1, '第一次打开取一次');
    controller.close();
    controller.open();
    await flush();
    await flush();
    assert.equal(fake.metadataCalls.length, 1, '再开不重取（值仍在）');
    assert.deepEqual(controller.getState().metadata.info.allowedRoots.map((r) => r.path),
      ['/tmp/artifacts', '/var/lib/dsh/artifacts'], '允许目录只是建议，不是来源');
    assert.deepEqual(controller.getState().sources.items, [], '允许目录绝不自动进清单');
    // 列表/预览/远程一笔都不发：打开、关闭、来源层开合都不是检查。
    assert.equal(fake.versionsCalls.length, 0);
    assert.equal(fake.previewCalls.length, 0);
    // 零来源 ⇒ 那唯一的检查不可用；点它也不发请求。
    assert.equal(controller.canRunCheck(), false, '没有显式来源就没有候选');
    controller.openSources();
    controller.addSource('/tmp/artifacts');
    controller.closeSources();
    await flush();
    assert.equal(controller.canRunCheck(), true, '有了一条已保存来源才可检查');
    assert.equal(fake.versionsCalls.length, 0, '添加来源本身零请求');
    const timers = globalThis.__dshmuTimers || 0;
    assert.equal(timers, 0, '更新路径不排任何定时器');
    controller.dispose();
  });
});
await test('v0.2.7 envelope: strict host shape, one row cap that counts as truncation, and the reserved kinds', async () => {
  const row = (version) => versionRow(version);
  // 信封缺任一键或类型不对 → 协议错误，绝不部分渲染。
  for (const body of [
    null,
    [],
    { source: { kind: 'local', path: null } },
    { ...versionsEnvelope({ versions: [] }), currentVersion: 'nope' },
    { ...versionsEnvelope({ versions: [] }), truncated: 'yes' },
    { ...versionsEnvelope({ versions: [] }), source: { kind: 'local', path: 'relative/dir' } },
    { ...versionsEnvelope({ versions: 'x' }) },
  ]) {
    let thrown = null;
    try {
      await T.fetchLocalVersions('/tmp/artifacts', async () => ({ ok: true, status: 200, text: async () => JSON.stringify(body) }));
    } catch (error) {
      thrown = error;
    }
    assert.ok(thrown, '必须拒绝：' + JSON.stringify(body));
    assert.equal(thrown.code, 'versions-protocol');
  }

  // 渲染上限：超出的合法行计入 truncated，而不是 dropped。
  const many = [];
  for (let index = 0; index < T.VERSIONS_MAX_ROWS + 3; index += 1) many.push(row('9.' + index + '.0'));
  const capped = await T.fetchLocalVersions('/tmp/artifacts', async () => ({
    ok: true, status: 200, text: async () => JSON.stringify({ ...versionsEnvelope(), versions: many }),
  }));
  assert.equal(capped.versions.length, T.VERSIONS_MAX_ROWS);
  assert.equal(capped.truncated, true, '被上限砍掉的行也说明列表可能不完整');
  assert.equal(capped.dropped, 0, '它们是合法的，只是没地方画');

  // 状态码只映射成 versions-* 的自有码，绝不与预览码混用。
  for (const [status, code] of [[404, 'versions-unavailable'], [401, 'versions-unauthorized'], [403, 'versions-unauthorized'], [405, 'versions-method'], [500, 'versions-server']]) {
    let thrown = null;
    try {
      await T.fetchLocalVersions('/tmp/artifacts', async () => ({ ok: false, status, text: async () => '{}' }));
    } catch (error) {
      thrown = error;
    }
    assert.equal(thrown && thrown.code, code, 'HTTP ' + status);
  }
  let hostFailed = null;
  try {
    await T.fetchLocalVersions('/tmp/artifacts', async () => ({ ok: false, status: 500, text: async () => JSON.stringify({ error: 'versions-failed', message: 'root unreadable' }) }));
  } catch (error) {
    hostFailed = error;
  }
  assert.equal(hostFailed.code, 'versions-failed', 'Host 自己的码原样保留');
  assert.equal(hostFailed.message === undefined || String(hostFailed.message).indexOf('root unreadable') === -1, true, 'Host 的 message 不进界面');

  // zh/en 新键成对存在，占位符都能被替换。
  const keys = ['update.dialogAria', 'update.closeTip', 'update.versionsTitle',
    'update.versionsEmpty', 'update.emptyNoSources', 'update.emptyAwaitCheck',
    'update.versionsCurrent', 'update.versionsTruncated', 'update.versionsDropped', 'update.rowsCount',
    'update.versionsRowAria', 'update.colVersion', 'update.colStatus', 'update.colPath', 'update.colAction',
    'update.statusNewer', 'update.statusCurrent', 'update.statusOlder', 'update.installAction',
    'update.installNewerTip', 'update.installCurrentTip', 'update.installOlderTip', 'update.rollbackTitle',
    'update.rollbackBody', 'update.rollbackTarget', 'update.rollbackDismiss',
    'update.sourcesButton', 'update.sourcesTitle', 'update.sourceAdd', 'update.sourceDelete',
    'update.sourceHint', 'update.sourceHintDir', 'update.sourceKindDir', 'update.sourceKindArchive',
    'update.listError', 'update.listFailedDirNotAllowed', 'update.emptyNoSources', 'update.emptyAwaitCheck',
    'update.rowsCount', 'update.metadataUnavailable', 'update.browseTitle', 'update.browseList',
    'update.browseChoose', 'update.suggestOrigin.config', 'update.sourceEdit', 'update.sourceEditSave',
    'update.rowOriginDir', 'update.runKindDir', 'update.runKindArchive', 'update.sourceErrorNotFound'];
  const translate = T.createTranslator(undefined);
  for (const key of keys) {
    assert.equal(typeof T.DICTS.zh[key], 'string', 'zh 缺少 ' + key);
    assert.equal(typeof T.DICTS.en[key], 'string', 'en 缺少 ' + key);
    assert.ok(T.DICTS.zh[key].trim() !== '' && T.DICTS.en[key].trim() !== '', key + ' 不能是空串');
  }
  // 内置词典的插值不留占位符（宿主回吐裸键时由 safeTranslate 兜底，见上面的词典检查）。
  for (const [key, params] of [
    ['update.versionsCurrent', { version: '0.2.7' }],
    ['update.versionsDropped', { count: 3 }],
    ['update.rollbackTarget', { version: '0.2.6' }],
    ['update.installNewerTip', { version: '0.3.0' }],
    ['update.installCurrentTip', { version: '0.2.7' }],
    ['update.installOlderTip', { version: '0.2.6' }],
  ]) {
    const out = translate(key, params);
    assert.equal(out.indexOf('{'), -1, key + ' 不能留下占位符：' + out);
    assert.equal(out.indexOf('undefined'), -1, key + ' 不能露出 undefined');
  }
  // 英文侧同样可直接上屏（词典是内置回退，两侧都必须齐）。
  assert.equal(T.DICTS.en['update.versionsTitle'], 'Versions found by this check');
  assert.equal(T.DICTS.en['update.statusNewer'], 'Newer');
  assert.equal(T.DICTS.en['update.statusCurrent'], 'Current');
  assert.equal(T.DICTS.en['update.statusOlder'], 'Older');
});

/* ---------------- v0.2.9：单输入框 + 远程预检（离线契约检查） ----------------
 *
 * 这一组只检查「不用真网络也必须成立」的部分：单输入框只有一处自由文本；
 * 打开/渲染/输入都不是一次请求（远程预检只在显式「检查」时发出）；一次显式检查
 * 只有一笔同源 POST，正文只带那串地址原文；安装只发生在显式确认之后，且交给官方
 * RPC 的永远是 Host 返回的 spec —— 用户输入的地址既不是 spec，也永远不会进 RPC。
 * 传输全部是内存桩（Mock transport），没有 fetch、没有 Host、没有安装。
 */

const REMOTE_FIXTURE_URL = 'https://github.com/owner/repo/releases/download/v1.0.0/local-dsh-model-usage-1.0.0.tgz';
const REMOTE_PREVIEW_PATH = '/api/dsh-model-usage/remote-update/preview';
const HOST_REMOTE_SPEC = 'file:/home/u/.dsh/model-usage/remote/local-dsh-model-usage-1.0.0-0123456789abcdef.tgz';

/** 用出厂 face 走三条传输通道，只把「传输」换成记录请求的内存桩。 */
function requestSpyFace(options) {
  const opts = options || {};
  const log = [];
  const respond = (status, body) => (url, init) => {
    const call = { url, method: init && init.method, body: init && init.body };
    log.push(call);
    return Promise.resolve({ ok: status >= 200 && status < 300, status, text: async () => JSON.stringify(body) });
  };
  const ctx = opts.remote ? { get: (name) => (name === 'remote' ? opts.remote : null) } : undefined;
  const face = T.createLocalUpdateFace(
    ctx,
    respond(200, opts.preview || { spec: HOST_REMOTE_SPEC, name: '@local/dsh-model-usage', version: '1.0.0' }),
    respond(200, { update: null }),
    respond(200, versionsEnvelope({ versions: [] })),
  );
  return { face, log };
}

await test('v0.2.10 input surface: the main dialog has no free-text field, the source manager has exactly one', async () => {
  await withNavigator(['zh-CN'], async () => {
    const spy = requestSpyFace();
    const controller = T.createLocalUpdateController(spy.face, { now: () => 1, storage: null });
    controller.open();
    const view = renderDialogOnly(controller);
    try {
      // 主弹窗：零自由文本面（地址不再是临时输入）。
      assert.equal(byTag(view.node, 'input').filter((node) => node.props.type === 'text').length, 0,
        '主弹窗里没有地址输入框');
      assert.equal(byTag(view.node, 'textarea').length, 0, '没有第二个自由文本面');
      assert.equal(byTag(view.node, 'select').length, 0, '没有来源下拉框');

      // 来源管理子弹窗：恰好一个自由文本面，形状与 0.2.9 那条输入框一致。
      controller.openSources();
      let node = view.draw();
      const manager = byClass(node, 'dshmu-source-manager')[0];
      assert.ok(manager, '来源管理是独立一层');
      const inputs = byTag(manager, 'input');
      assert.equal(inputs.length, 1, '只有那一个新增输入框');
      const input = inputs[0];
      assert.equal(input.props.type, 'text');
      assert.equal(input.props.id, T.SOURCE_INPUT_ID);
      assert.equal(input.props.value, '');
      assert.equal(input.props.spellCheck, false);
      assert.equal(input.props.autoComplete, 'off');
      // 0.2.13：顶部说明段落删除后，输入框指向仍然存在的那行短提示（不留悬空引用）。
      assert.equal(input.props['aria-describedby'], T.UPDATE_HINT_ID);
      assert.ok(String(input.props.placeholder).includes('.tgz'), '占位仍说明接受的两类地址');
      const label = byTag(manager, 'label').find((item) => item.props.htmlFor === T.SOURCE_INPUT_ID);
      assert.ok(label, 'label 用 htmlFor 指向输入框');
      assert.equal(textOf(label), '宿主机目录、归档路径、GitHub 仓库或远程地址');
      assert.equal(byClass(manager, 'dshmu-source-add-btn')[0].props['data-dshmu-source-action'], 'add');

      // 输入框的 value 是组件自己的草稿，与 state.path 无关：改草稿绝不改提交目标。
      input.props.onChange({ currentTarget: { value: REMOTE_FIXTURE_URL } });
      node = view.draw();
      assert.equal(byClass(node, 'dshmu-source-manager')[0] !== undefined, true, '重渲染后仍在来源层');
      assert.equal(controller.getState().path, '', '草稿不改 state.path');
      assert.equal(controller.getState().sources.items.length, 0, '没点添加之前不落盘');

      // 回车 = 与点「添加」同一件事；两条通道各一条，落盘顺序 = 添加顺序。
      const storage = [];
      const fake = {
        getItem: () => (storage.length === 0 ? null : storage[storage.length - 1]),
        setItem: (_key, value) => storage.push(value),
      };
      controller.dispose();
      const controller2 = T.createLocalUpdateController(spy.face, { storage: fake });
      controller2.open();
      const view2 = renderDialogOnly(controller2);
      controller2.openSources();
      let node2 = view2.draw();
      let manager2 = byClass(node2, 'dshmu-source-manager')[0];
      const input2 = byTag(manager2, 'input')[0];
      input2.props.onChange({ currentTarget: { value: REMOTE_FIXTURE_URL } });
      node2 = view2.draw();
      manager2 = byClass(node2, 'dshmu-source-manager')[0];
      byTag(manager2, 'input')[0].props.onKeyDown({ key: 'Enter', preventDefault: () => undefined });
      node2 = view2.draw();
      manager2 = byClass(node2, 'dshmu-source-manager')[0];
      assert.equal(controller2.getState().sources.items.length, 1, '回车即添加一条');
      const localPath = '/tmp/artifacts/v0.2.10/local-dsh-model-usage-0.2.10.tgz';
      controller2.addSource(localPath);
      node2 = view2.draw();
      manager2 = byClass(node2, 'dshmu-source-manager')[0];
      const rows = byClass(manager2, 'dshmu-source-row');
      assert.equal(rows.length, 2, '每行一条地址');
      assert.equal(textOf(byClass(rows[0], 'dshmu-source-value')[0]), REMOTE_FIXTURE_URL);
      assert.equal(textOf(byClass(rows[1], 'dshmu-source-value')[0]), localPath);
      assert.equal(rows[0].props['data-dshmu-source-kind'], 'remote');
      assert.equal(rows[1].props['data-dshmu-source-kind'], 'archive');
      assert.deepEqual(JSON.parse(storage[storage.length - 1]).items, [REMOTE_FIXTURE_URL, localPath]);
      // 每行右侧唯一入口 = 删除；删除只改清单，零网络。
      const requestsBefore = spy.log.length;
      const deleteButtons = byTag(manager2, 'button').filter((item) => item.props['data-dshmu-source-action'] === 'delete');
      assert.equal(deleteButtons.length, 2);
      assert.equal(textOf(deleteButtons[0]), '删除');
      deleteButtons[0].props.onClick();
      node2 = view2.draw();
      manager2 = byClass(node2, 'dshmu-source-manager')[0];
      assert.equal(byClass(manager2, 'dshmu-source-row').length, 1, '删掉的是那一行');
      assert.equal(textOf(byClass(byClass(manager2, 'dshmu-source-row')[0], 'dshmu-source-value')[0]), localPath);
      assert.equal(spy.log.length, requestsBefore, '添加/删除/重排全程零请求');
      assert.deepEqual(JSON.parse(storage[storage.length - 1]).items, [localPath]);
      controller2.dispose();
    } finally {
      controller.dispose();
    }
  });
});

await test('v0.2.9 no auto-fetch: opening, rendering and typing cost no POST and touch no remote route', async () => {
  await withNavigator(['zh-CN'], async () => {
    const spy = requestSpyFace();
    const controller = T.createLocalUpdateController(spy.face, { now: () => 1 });
    try {
      controller.open();
      await flush();
      const view = renderDialogOnly(controller);
      await flush();
      controller.setPath(REMOTE_FIXTURE_URL);
      view.draw();
      await flush();
      // 若有任何延迟触发器，这里会看到第二笔请求；等一小会儿证明没有。
      await new Promise((resolve) => setTimeout(resolve, 30));

      const posts = spy.log.filter((call) => call.method === 'POST');
      assert.deepEqual(posts, [], '打开/渲染/输入都不是一次网络动作');
      assert.equal(spy.log.some((call) => call.url === REMOTE_PREVIEW_PATH), false, 'remote preview is never fired on its own');
      assert.ok(spy.log.length <= 1, '0.2.11：打开弹窗最多一笔元数据读取，绝不是一轮扫描');
      assert.equal(spy.log.filter((call) => call.url === T.METADATA_ENDPOINT).length, 1,
        '那唯一一笔就是不扫描的 metadata');
      assert.equal(spy.log.some((call) => String(call.url).indexOf(T.VERSIONS_ENDPOINT) === 0), false,
        '打开弹窗绝不读任何目录列表');
      assert.equal(source.includes('local-update/latest'), false, 'retired 的 latest 路由不在客户端里');
      for (const call of spy.log) {
        // 0.2.11：打开弹窗只做那一笔不扫描的元数据读取，别的端点一个都不碰。
        assert.equal(call.url, T.METADATA_ENDPOINT, 'read-only metadata route only: ' + call.url);
        assert.equal(String(call.url).startsWith('/api/dsh-model-usage/'), true, 'same-origin plugin route only: ' + call.url);
        assert.equal(String(call.url).includes('://'), false, 'the page never builds an absolute address: ' + call.url);
        assert.equal(call.method, 'GET', 'before Check every request is read-only');
      }

      // 0.2.10：来源管理只是本机清单的 UI：开与关都不改变请求数量。
      const before = spy.log.length;
      controller.openSources();
      byClass(view.draw(), 'dshmu-source-manager');
      controller.closeSources();
      await flush();
      assert.equal(spy.log.length, before, 'opening the source manager is not a request');
    } finally {
      controller.dispose();
    }
  });
});

await test('v0.2.9 confirmation: one Check = one same-origin POST and zero installs; only Confirm installs the Host spec', async () => {
  await withNavigator(['zh-CN'], async () => {
    const fakeRemote = fakePluginRemote();
    const spy = requestSpyFace({
      remote: fakeRemote.remote,
      preview: { spec: HOST_REMOTE_SPEC, name: '@local/dsh-model-usage', version: '1.0.0' },
    });
    const controller = T.createLocalUpdateController(spy.face, { now: () => 1, requestId: () => 'req-029' });
    try {
      controller.setPath(REMOTE_FIXTURE_URL);
      await controller.preview();

      const posts = spy.log.filter((call) => call.method === 'POST');
      assert.equal(posts.length, 1, 'one explicit Check is exactly one request');
      assert.equal(posts[0].url, T.REMOTE_PREVIEW_ENDPOINT, 'a remote address goes to the remote route only');
      assert.deepEqual(JSON.parse(posts[0].body), { url: REMOTE_FIXTURE_URL }, 'the body carries exactly the typed address');
      assert.equal(T.REMOTE_PREVIEW_FIELD, 'url', 'the field name is pinned to the Host contract');
      assert.equal(fakeRemote.calls.install.length, 0, 'a check never installs');
      assert.equal(controller.getState().phase, 'confirm');

      // 确认区只显示 Host 权威的 spec/name/version，不回显地址原文。
      const view = renderDialogOnly(controller);
      assert.equal(textOf(byClass(view.node, 'dshmu-update-spec')[0]), HOST_REMOTE_SPEC);
      assert.equal(textOf(byClass(view.node, 'dshmu-update-preview')[0]).includes('github.com'), false, 'the confirm block never echoes the address');

      await controller.confirm();
      assert.equal(fakeRemote.calls.install.length, 1, 'only the explicit confirm installs, exactly once');
      assert.equal(fakeRemote.calls.install[0].spec, HOST_REMOTE_SPEC, 'the install spec is the Host staged copy');
      assert.deepEqual(fakeRemote.calls.install[0].options.expected, { name: '@local/dsh-model-usage', version: '1.0.0' });
      assert.equal(JSON.stringify(fakeRemote.calls.install[0]).includes('github.com'), false, 'the typed address never reaches the install RPC');
      assert.equal(controller.getState().phase, 'done');
    } finally {
      controller.dispose();
    }
  });
});

await test('v0.2.9 install spec: a typed address is never a spec, only an absolute/file .tgz is', async () => {
  // 这层只是「别把明显不是安装规格的东西递给官方 RPC」的前置过滤；真正的权威
  // 判定在 Host（只看它自己暂存并校验过的那份）。用户能输入的任何地址都不以 / 或
  // file: 开头，所以永远过不了这一关。
  for (const value of [REMOTE_FIXTURE_URL, 'github.com/owner/repo', 'owner/repo', '../x.tgz', '/tmp/not-an-archive.zip']) {
    assert.equal(T.isInstallSpec(value), false, 'must not be installable: ' + value);
  }
  for (const value of [HOST_REMOTE_SPEC, '/tmp/local-dsh-model-usage-1.0.0.tgz', 'file:/tmp/x.tar.gz']) {
    assert.equal(T.isInstallSpec(value), true, 'a Host-staged archive is installable: ' + value);
  }
});

await test('v0.2.10 flow: a saved remote address is checked into a merged row, and only Confirm installs the staged copy once', async () => {
  await withNavigator(['zh-CN'], async () => {
    const fakeRemote = fakePluginRemote();
    const staged = '/home/u/.dsh/model-usage/remote/local-dsh-model-usage-1.0.0-' + 'b'.repeat(64) + '.tgz';
    const requests = [];
    const answer = (url, init) => {
      requests.push({ url, init });
      const body = url === T.REMOTE_PREVIEW_ENDPOINT
        ? {
            spec: staged,
            name: '@local/dsh-model-usage',
            version: '1.0.0',
            source: { kind: 'remote', host: 'github.com', path: '/owner/repo/releases/download/v1.0.0/x.tgz' },
            archive: { filename: 'local-dsh-model-usage-1.0.0-abc.tgz', bytes: 176, sha256: 'b'.repeat(64), reused: false },
          }
        : url === T.METADATA_ENDPOINT
          ? metadataEnvelope()
          : versionsEnvelope({ versions: [] });
      return Promise.resolve({ ok: true, status: 200, text: async () => JSON.stringify(body) });
    };
    const face = T.createLocalUpdateFace(
      { get: (name) => (name === 'remote' ? fakeRemote.remote : null) },
      answer, answer, answer,
    );
    const storage = [];
    const store = {
      getItem: () => (storage.length === 0 ? null : storage[storage.length - 1]),
      setItem: (_key, value) => storage.push(value),
    };
    const controller = T.createLocalUpdateController(face, {
      now: () => 1, requestId: () => 'req-remote', storage: store,
    });
    const t = T.createTranslator(undefined);
    const surface = renderUpdateSurface(t, fakeSource(readySnapshot(PAYLOAD_TOTAL)), controller);
    try {
      byClass(surface.page, 'dshmu-update')[0].props.onClick();
      await flush();
      let node = surface.render().node;
      const postsAfterOpen = requests.filter((call) => call.init && call.init.method === 'POST').length;
      assert.equal(postsAfterOpen, 0, '打开弹窗零 POST：远程检查绝不是自动的');

      // 一次真实的界面操作：来源管理里保存那条远程地址（零网络），再点页脚「检查」。
      const footer = byClass(node, 'dshmu-update-footer')[0];
      const [sourcesButton, checkButton] = byTag(footer, 'button');
      sourcesButton.props.onClick();
      node = surface.render().node;
      let manager = byClass(node, 'dshmu-source-manager')[0];
      const input = byTag(manager, 'input')[0];
      input.props.onChange({ currentTarget: { value: REMOTE_FIXTURE_URL } });
      node = surface.render().node;
      manager = byClass(node, 'dshmu-source-manager')[0];
      const requestsBeforeAdd = requests.length;
      byClass(manager, 'dshmu-source-add-btn')[0].props.onClick();
      assert.equal(requests.length, requestsBeforeAdd, '添加地址本身零请求');
      assert.deepEqual(JSON.parse(storage[storage.length - 1]).items, [REMOTE_FIXTURE_URL], '落盘的就是那条规范地址');
      byClass(manager, 'dshmu-source-done')[0].props.onClick();
      node = surface.render().node;

      checkButton.props.onClick();
      await flush();
      await flush();
      node = surface.render().node;
      const posts = requests.filter((call) => call.init && call.init.method === 'POST');
      assert.equal(posts.length, 1, '一次检查 = 一笔远程预检');
      assert.equal(posts[0].url, T.REMOTE_PREVIEW_ENDPOINT);
      assert.deepEqual(JSON.parse(posts[0].init.body), { url: REMOTE_FIXTURE_URL });
      assert.equal(fakeRemote.calls.install.length, 0, '检查之后仍未安装');
      assert.equal(controller.getState().phase, 'editing', '检查结果不接管主流程相位');
      assert.equal(controller.getState().preview, null, '检查绝不写确认目标');

      // 成功项并进了显示列表：它是 merged/remote 行，版本 1.0.0 相对 0.2.7 可更新。
      const mergedRow = versionRowNode(node, '1.0.0');
      assert.ok(mergedRow, 'Host 回执合并进了版本列表');
      assert.equal(mergedRow.props['data-dshmu-origin'], 'remote');
      assert.equal(mergedRow.props['data-dshmu-status'], 'newer');
      const mergedAction = rowActionButton(mergedRow);
      assert.equal(mergedAction.props['data-dshmu-install-channel'], 'checked',
        '本轮已校验的回执直接进确认层（不再重复预览）');
      assert.equal(mergedAction.props['data-dshmu-install-origin'], 'remote');
      assert.equal(mergedAction.props.disabled, false);
      const runBlock = byClass(node, 'dshmu-update-run-block')[0];
      assert.equal(runBlock.props['data-dshmu-run-state'], 'done');
      assert.equal(runBlock.props['data-dshmu-run-ok'], '1');
      assert.equal(runBlock.props['data-dshmu-run-failed'], '0');
      // 0.2.11：结果区不再重复「检查只读取不安装」这类解释块；只有数字与逐条结果。
      assert.equal(textOf(runBlock).includes('「检查」只读取与校验'), false, '没有解释性重复块');
      assert.ok(textOf(runBlock).includes('检查完成：成功 1 条'), '汇总仍在：' + textOf(runBlock).slice(0, 90));

      // 行安装：不再重复请求，只打开确认子弹窗；显示的是 Host 暂存件，不是地址原文。
      const requestsNow = requests.length;
      mergedAction.props.onClick();
      node = surface.render().node;
      assert.equal(requests.length, requestsNow, '合并行的安装入口零请求');
      const confirmLayer = byClass(node, 'dshmu-update-confirm-dialog')[0];
      assert.ok(confirmLayer, '确认是独立子弹窗');
      assert.equal(byClass(confirmLayer, 'dshmu-update-preview')[0].props['data-dshmu-origin'], 'remote');
      assert.equal(textOf(byClass(confirmLayer, 'dshmu-update-spec')[0]), staged);
      assert.equal(textOf(confirmLayer).includes('github.com'), false, '确认层不回显地址原文');
      assert.equal(T.isStagedArchiveSpec(staged), true);

      const confirmButton = byTag(confirmLayer, 'button').find((item) => textOf(item) === '确认更新');
      confirmButton.props.onClick();
      await flush();
      await flush();
      assert.equal(fakeRemote.calls.install.length, 1, '只有显式确认才安装一次');
      assert.equal(fakeRemote.calls.install[0].spec, staged, '装的是 Host 暂存件');
      assert.equal(T.isStagedArchiveSpec(fakeRemote.calls.install[0].spec), true, '规格仍是本机绝对路径');
      assert.deepEqual(fakeRemote.calls.install[0].options.expected, { name: '@local/dsh-model-usage', version: '1.0.0' });
      assert.equal(JSON.stringify(fakeRemote.calls.install[0]).includes('github.com'), false, '地址原文永不进安装 RPC');
      assert.equal(controller.getState().phase, 'done');
    } finally {
      controller.dispose();
    }
  });
});

await test('v0.2.9 remote preflight: one POST {url}, a staged-spec-only 200, and stable error codes', async () => {
  const calls = [];
  const staged = '/home/u/.dsh/model-usage/remote/local-dsh-model-usage-1.0.0-' + 'a'.repeat(64) + '.tgz';
  const okBody = {
    spec: staged,
    name: '@local/dsh-model-usage',
    version: '1.0.0',
    source: { kind: 'remote', host: 'github.com', path: '/owner/repo/releases/download/v1.0.0/x.tgz' },
    archive: { filename: 'local-dsh-model-usage-1.0.0-abc.tgz', bytes: 176, sha256: 'a'.repeat(64), reused: false },
  };
  const reply = (status, body) => (url, init) => {
    calls.push({ url, init });
    return Promise.resolve({ ok: status >= 200 && status < 300, status, text: async () => JSON.stringify(body) });
  };
  const url = 'https://github.com/owner/repo/releases/download/v1.0.0/x.tgz';
  const result = await T.previewRemoteUpdate(url, reply(200, okBody));
  assert.equal(calls.length, 1, '一次预检只有一笔同源请求');
  assert.equal(calls[0].url, T.REMOTE_PREVIEW_ENDPOINT);
  assert.equal(calls[0].url, REMOTE_PREVIEW_PATH, '端点串与 Host 契约逐字一致');
  assert.equal(calls[0].init.method, 'POST');
  assert.equal(calls[0].init.headers['content-type'], 'application/json');
  assert.deepEqual(JSON.parse(calls[0].init.body), { [T.REMOTE_PREVIEW_FIELD]: url }, '正文恰好 {url}');
  assert.deepEqual(result, {
    spec: staged,
    name: '@local/dsh-model-usage',
    version: '1.0.0',
    origin: 'remote',
    source: { host: 'github.com', path: '/owner/repo/releases/download/v1.0.0/x.tgz' },
    archive: { filename: 'local-dsh-model-usage-1.0.0-abc.tgz', bytes: 176, sha256: 'a'.repeat(64) },
  }, '回执只留 Host 权威字段：spec/name/version/origin 与消毒后的 source/archive');

  // Host 的受限 error code 原样透传；没有 code 时按状态码给稳定短码。
  for (const [status, code] of [
    [503, 'remote-disabled'], [409, 'busy'], [413, 'too-large'], [422, 'digest-mismatch'], [502, 'remote-unreachable'],
  ]) {
    await assert.rejects(T.previewRemoteUpdate(url, reply(status, { error: code })), (error) => error.code === code, code);
  }
  for (const [status, code] of [
    [401, 'unauthorized'], [403, 'unauthorized'], [404, 'unavailable'], [405, 'method-not-allowed'],
    [409, 'busy'], [413, 'too-large'], [415, 'unsupported-media-type'], [502, 'remote-unreachable'], [500, 'server'],
  ]) {
    await assert.rejects(T.previewRemoteUpdate(url, reply(status, {})), (error) => error.code === code, 'status ' + status);
  }

  // 200 也只接受「本机暂存件」：URL、相对路径与 file://host 都不是可安装规格。
  for (const spec of ['https://github.com/o/r/releases/download/v1/x.tgz', 'file://host/x.tgz', 'relative.tgz', 'file:/tmp/x.zip']) {
    await assert.rejects(T.previewRemoteUpdate(url, reply(200, { ...okBody, spec })), (error) => error.code === 'protocol', spec);
  }
  await assert.rejects(T.previewRemoteUpdate(url, reply(200, { ...okBody, name: '@local/other' })), (error) => error.code === 'wrong-package');
  await assert.rejects(T.previewRemoteUpdate(url, reply(200, { ...okBody, version: '1.0' })), (error) => error.code === 'protocol');

  // 可选的 source/archive 只是展示值：形状不合法就丢掉，绝不因此拦住一次合法安装。
  const tolerated = await T.previewRemoteUpdate(url, reply(200, {
    ...okBody,
    source: { kind: 'remote', host: 'bad host', path: '../x' },
    archive: { filename: '../x.tgz', bytes: -1, sha256: 'zz' },
  }));
  assert.equal(tolerated.source, undefined, '非法来源摘要被丢弃');
  assert.equal(tolerated.archive, undefined, '非法归档摘要被丢弃');
  assert.equal(tolerated.spec, staged, '安装规格不受影响');

  // 不能提交的地址：零请求；传输失败：network。
  const before = calls.length;
  for (const bad of ['', 'http://github.com/o/r/x.tgz', 'https://user@github.com/o/r/x.tgz', 'javascript:alert(1)']) {
    await assert.rejects(T.previewRemoteUpdate(bad, reply(200, okBody)), (error) => error.code === 'invalid-url', bad);
  }
  assert.equal(calls.length, before, '不可提交的地址不发半截请求');
  await assert.rejects(T.previewRemoteUpdate(url, () => { throw new Error('boom') }), (error) => error.code === 'network');
  await assert.rejects(T.previewRemoteUpdate(url, async () => ({ ok: true, status: 200, text: async () => { throw new Error('lost') } })), (error) => error.code === 'network');
});

await test('v0.2.9 install guard: only a staged local archive can reach the install RPC', async () => {
  for (const value of ['/tmp/local-dsh-model-usage-1.0.0.tgz', 'file:/tmp/local-dsh-model-usage-1.0.0.tgz', 'file:///tmp/x.tar.gz', '/tmp/x.tgz#npm']) {
    assert.equal(T.isStagedArchiveSpec(value), true, '本机暂存件：' + value);
  }
  for (const value of [REMOTE_FIXTURE_URL, 'github.com/owner/repo', 'file://host/x.tgz', 'relative.tgz', 'file:/tmp/x.zip', '/tmp/x.zip', '']) {
    assert.equal(T.isStagedArchiveSpec(value), false, '永远不是可安装规格：' + value);
  }
  assert.equal(T.isStagedArchiveSpec(undefined), false);
  assert.equal(T.isStagedArchiveSpec(null), false);
});

await test('v0.2.9 same-origin: every request target is a relative plugin route, never a remote host', async () => {
  const endpoints = [...codeOnly.matchAll(/\b(\w*ENDPOINT)\s*=\s*'([^']+)'/g)].map((match) => [match[1], match[2]]);
  assert.ok(endpoints.length >= 5, 'the four 0.2.8 routes plus the 0.2.9 remote preview are named');
  for (const [name, value] of endpoints) {
    assert.equal(value.startsWith('/api/dsh-model-usage/'), true, name + ' must stay same-origin: ' + value);
    assert.equal(value.includes('://'), false, name + ' must be relative');
  }
  // fetch 的实参只能是端点变量：源码里没有任何字面地址能被浏览器直接请求。
  const fetchTargets = [...codeOnly.matchAll(/fetch\(\s*([^,)]+)/g)].map((match) => match[1].trim());
  assert.ok(fetchTargets.length >= 3, 'summary + preview + latest/versions transports');
  for (const target of fetchTargets) assert.equal(target, 'url', 'fetch target must be the relative endpoint: ' + target);
  for (const banned of ['XMLHttpRequest', 'WebSocket', 'EventSource', 'sendBeacon', 'https.get', 'http.request']) {
    assert.equal(codeOnly.includes(banned), false, 'the client must not open its own transport: ' + banned);
  }
  assert.equal(codeOnly.includes(REMOTE_PREVIEW_PATH), true, 'the remote preview route is pinned in the client contract');
});

/* * v0.2.10 新增（多来源管理 + 串行检查 + 分层子弹窗，全部离线）：
 *   · normalizeSourceLink/decodeSourceStore：宿主机 .tgz 绝对路径与 https 存档地址两类可持久化，
 *     凭据（@）、?query、#fragment、空白/控制符、超长一律拒；存储里恶意条目只计数不进清单；
 *   · 一个带作用域的 localStorage key（dshmu.update.sources.v1，{version,items}，上限 20 条），
 *     添加/删除/打开/关团全程零请求；写失败与存储缺失各有各的受限错误码；
 *   · runCheck：默认本机列表 → 各条可识别地址严格串行（一次一笔），成功项经
 *     name/严格 SemVer/isStagedArchiveSpec 三重校验后合并进显示列表，同路径去重、
 *     形状不合法只计数、候选截到 20 并报告；逐条失败按序号+通道+受限 code 报告；
 *     打开弹窗/来源管理/刷新统计都绝不自动跑，一轮检查零安装 RPC，关窗即作废迟到结果；
 *   · 安装 RPC 只收经校验的 staged/本机 spec：合并行的确认入口零请求，篡改过的 spec/名称/
 *     版本、较旧与无法判定的行一律被拒；列表读不到运行版本时合并行是「未知」且禁用安装；
 *   · 分层弹窗：主弹窗保持挂载（列表行数不变）+ inert 背景、遮罩与键盘都不参与，
 *     子弹窗吃自己的 Esc、Tab 圈在自己一层、卸载把焦点归还给打开它的那个元素；
 *   · 页脚只有右侧相邻两按钮（更新来源与自定义路径 → 检查），0.2.9 的 <details> 折叠区彻底下线；
 *   · 门禁：客户端只引用 5 条既有同源路由（没有 remote-update/status），
 *     overflow-y:auto 仍只出现一次、无视口单位、zh/en 键面与参数槽位严格对称。
 */

/* ---------------- v0.2.10：多来源管理 + 串行检查 + 分层子弹窗（离线契约检查） ----------------
 * 这一节全部离线：只用内存替身喂 preview/previewRemote/versions 三条通道，
 * 存储是内存里的 Map；断言钉的是「零网络的地方真的零网络、有网络的地方真的按序、
 * 越界的东西真的进不来」。
 */

const LOCAL_ARCHIVE_10 = '/tmp/artifacts/v0.2.10/local-dsh-model-usage-0.2.10.tgz';
const LOCAL_ARCHIVE_11 = '/tmp/artifacts/v0.2.11/local-dsh-model-usage-0.2.11.tgz';
const REMOTE_ARCHIVE_12 = 'https://github.com/owner/repo/releases/download/v1.0.12/local-dsh-model-usage-1.0.12.tgz';
const STAGED_12 = '/home/u/.dsh/model-usage/remote/local-dsh-model-usage-1.0.12-' + 'c'.repeat(64) + '.tgz';

/** 内存 localStorage 替身：只记录写过的整份文本，读取按 key 返回。 */
function fakeSourceStorage(options) {
  const opts = options || {};
  const map = new Map();
  if (typeof opts.initial === 'string') map.set(T.SOURCE_STORAGE_KEY, opts.initial);
  const writes = [];
  return {
    map,
    writes,
    getItem(key) {
      if (opts.throwOnRead === true) throw new Error('blocked');
      return map.has(key) ? map.get(key) : null;
    },
    setItem(key, value) {
      if (opts.throwOnWrite === true) throw new Error('quota');
      map.set(key, value);
      writes.push(value);
    },
    last() {
      return writes.length === 0 ? null : writes[writes.length - 1];
    },
  };
}

/**
 * 记录顺序与并发度的运行替身。
 * opts.local / opts.remote / opts.versions 决定每笔的成败；抛错用 previewFailure 形状。
 */
function makeRunFace(opts) {
  const options = opts || {};
  const calls = [];
  const urlLog = [];
  let concurrent = 0;
  let maxConcurrent = 0;
  const listeners = new Set();
  const track = (kind, impl) => async (value) => {
    calls.push({ kind, value, seq: calls.length + 1 });
    concurrent += 1;
    maxConcurrent = Math.max(maxConcurrent, concurrent);
    if (options.delayMs) await new Promise((resolve) => setTimeout(resolve, options.delayMs));
    try {
      return await impl(value);
    } finally {
      concurrent -= 1;
    }
  };
  const localImpl = options.local === undefined
    ? async (path) => ({ spec: 'file:' + path, name: '@local/dsh-model-usage', version: '0.2.10' })
    : options.local;
  const remoteImpl = options.remote === undefined
    ? async () => ({ spec: 'file:' + STAGED_12, name: '@local/dsh-model-usage', version: '1.0.12', origin: 'remote' })
    : options.remote;
  const face = {
    // hostRemote = 官方 pluginManager 所在的那个 Remote；remote = 远程预检的实现。
    remote: options.hostRemote === undefined ? null : options.hostRemote,
    available: () => true,
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    preview: track('local', localImpl),
    versions: options.versions === null ? undefined : track('versions', async (dir) => {
      const impl = options.versions === undefined ? () => versionsEnvelope({ versions: [] }) : options.versions;
      const envelope = await impl(dir);
      // 信封可以带 __status/__body 来模拟 403 dir-not-allowed 一类的 Host 拒绝。
      const status = envelope && envelope.__status ? envelope.__status : 200;
      const body = envelope && envelope.__body !== undefined ? envelope.__body : envelope;
      return T.fetchLocalVersions(dir, async (url, init) => {
        urlLog.push({ url, init });
        return { ok: status === 200, status, text: async () => JSON.stringify(body) };
      });
    }),
  };
  if (options.remote !== null && options.remoteDisabled !== true) {
    face.previewRemote = track('remote', remoteImpl);
  }
  // 0.2.11：不扫描的元数据通道；noMetadata 用来模拟旧 Host（没有这条路由）。
  if (options.noMetadata !== true) {
    // 元数据不计入「一次只有一笔在途」的度量：它是与检查正交的零 fs 读取。
    face.metadata = (async () => {
      const impl = options.metadata === undefined ? () => metadataEnvelope() : options.metadata;
      const envelope = await impl();
      const status = envelope && envelope.__status ? envelope.__status : 200;
      const body = envelope && envelope.__body !== undefined ? envelope.__body : envelope;
      return T.fetchUpdateMetadata(async () => ({
        ok: status === 200, status, text: async () => JSON.stringify(body),
      }));
    });
  }
  face.available = () => Boolean(face.remote && face.remote.pluginManager
    && typeof face.remote.pluginManager.installBundle === 'function');
  const stats = {
    calls,
    urls: urlLog,
    max: () => maxConcurrent,
    kinds: () => calls.map((call) => call.kind + ':' + call.value).join(' > '),
  };
  return { face, stats };
}

const runFailure = (code, status) => Object.assign(new Error(code), { code, status });

await test('v0.2.10 storage key: one scoped key, one envelope shape, nothing else written', async () => {
  assert.equal(T.SOURCE_STORAGE_KEY, 'dshmu.update.sources.v1');
  assert.equal(T.SOURCE_MAX_ITEMS, 20);
  assert.equal(T.SOURCE_CHECK_MAX_CANDIDATES, 20);
  // 出厂编码只有 version + items 两个字段：没有别的时间戳/凭据位。
  const encoded = T.encodeSourceStore([LOCAL_ARCHIVE_10]);
  assert.deepEqual(JSON.parse(encoded), { version: T.SOURCE_STORE_VERSION, items: [LOCAL_ARCHIVE_10] });
  assert.equal(Object.keys(JSON.parse(encoded)).sort().join(','), 'items,version');
  // 读取只碰自己那一个 key。
  const storage = fakeSourceStorage();
  T.readSourceLinks(storage);
  assert.equal(storage.map.size, 0, '没有写过就不落盘');
  const outcome = T.writeSourceLinks(storage, [LOCAL_ARCHIVE_10]);
  assert.equal(outcome, null);
  assert.deepEqual([...storage.map.keys()], ['dshmu.update.sources.v1']);
});

await test('v0.2.11 normalize: host dirs, archives and https addresses in; credentials/query/fragment out', async () => {
  // 可持久化的三类：宿主机目录、宿主机归档、https 远程地址。
  assert.equal(T.normalizeSourceLink(LOCAL_ARCHIVE_10), LOCAL_ARCHIVE_10);
  assert.equal(T.normalizeSourceLink('/tmp/artifacts'), '/tmp/artifacts', '显式宿主机目录可以保存');
  assert.equal(T.normalizeSourceLink('/tmp/artifacts/'), '/tmp/artifacts', '尾部斜杠被规范掉');
  assert.equal(T.normalizeSourceLink('/tmp/带 空格/artifacts'), '/tmp/带 空格/artifacts', '目录里的空格合法');
  assert.equal(T.sourceKindOf('/tmp/artifacts'), 'dir');
  assert.equal(T.sourceKindOf(LOCAL_ARCHIVE_10), 'archive');
  // 目录不检查存在性：客户端永不 stat，交给 Host（dir-not-allowed / dir-unavailable）。
  assert.equal(T.normalizeSourceLink('/nowhere/at/all'), '/nowhere/at/all');
  assert.equal(T.normalizeSourceLink('  ' + LOCAL_ARCHIVE_10 + '  '), LOCAL_ARCHIVE_10, '只 trim 首尾空白');
  // 0.2.11 公开候选：宿主机 .tar.gz 拼写不再是可保存的归档行（Host 只预览严格 .tgz 布局）。
  assert.equal(T.normalizeSourceLink('/tmp/x.tar.gz'), null, '本机 .tar.gz 不可保存');
  assert.equal(T.classifyUpdateSource('/tmp/x.tar.gz').kind, 'invalid', '本机 .tar.gz 不是任何通道');
  assert.equal(T.normalizeSourceLink('/tmp/x.TGZ'), null, '大小写与 Host 布局同口径');
  assert.equal(T.normalizeSourceLink('/tmp/带 空格/pkg.tgz'), '/tmp/带 空格/pkg.tgz', '本机路径里的空格合法');
  assert.equal(T.normalizeSourceLink('/tmp/@scope/pkg.tgz'), '/tmp/@scope/pkg.tgz', '目录名里的 @ 不是凭据');
  assert.equal(T.normalizeSourceLink(REMOTE_ARCHIVE_12), REMOTE_ARCHIVE_12);
  // 0.2.13：仓库形态存的是 canonical slug，不是 URL —— 存进去的串就是提交给 Host 的串。
  assert.equal(T.normalizeSourceLink('github.com/owner/repo'), 'owner/repo');
  assert.equal(T.normalizeSourceLink('https://GitHub.com/Kliog/Dsh-Model-Usage'), 'kliog/dsh-model-usage');
  assert.equal(T.normalizeSourceLink('kliog/dsh-model-usage.git'), 'kliog/dsh-model-usage', '.git 尾巴归一掉');
  assert.equal(T.normalizeSourceLink('owner/repo/releases'), null, '多一段路径就不是仓库形态');
  assert.equal(T.normalizeSourceLink('owner/repo.tgz'), null, '归档后缀的裸串不当仓库');
  // 一律拒绝：空、相对、非归档、http、其它协议、控制符、超长。
  const rejected = [
    '', '   ', 'relative/pkg.tgz', '/tmp/a\u0000b', '/tmp/dir?x=1', '/tmp/dir#frag', '/c:/x', '/', 'https:/single',
    '/tmp/dir\n/etc/passwd',
    'http://github.com/owner/repo/releases/download/x.tgz',
    'file:///tmp/pkg.tgz', 'ssh://host/tmp/pkg.tgz', 'https://', 'https:/github.com',
    'https:////github.com', 'https://github.com:99999999999/a.tgz',
    'https://user:pass@github.com/owner/repo/releases/download/x.tgz',
    'https://github.com/owner/repo/releases/download/x.tgz?token=SECRET',
    'https://github.com/owner/repo/releases/download/x.tgz#fragment',
    LOCAL_ARCHIVE_10 + '#fragment',
    'https://github.com/owner/repo/releases/download/x\ty.tgz',
    '/tmp/pack.tgz\n/etc/passwd',
    '/' + 'a'.repeat(4096) + '.tgz',
    'https://github.com/' + 'b'.repeat(2048),
    'github.com/owner/repo/releases', 'a/b/c', '../repo', './repo', 'x.test/a', 'owner/repo.tar.gz',
    'owner/', 'https://github.com/o/r?token=1', 'https://github.com/o/r#frag',
    123, null, undefined, {}, [], true,
  ];
  for (const value of rejected) {
    assert.equal(T.normalizeSourceLink(value), null, '不该被接受：' + String(value).slice(0, 48));
  }
  // kind 与 normalize 同一口径。
  assert.equal(T.sourceKindOf('/tmp/local-dsh-model-usage-0.2.10.zip'), 'dir', '非归档后缀按目录看待');
  assert.equal(T.sourceKindOf(REMOTE_ARCHIVE_12), 'remote');
  // 提交层（classify）允许的形状比持久化层宽：query 能提交，但绝不落盘。
  assert.equal(T.sourceKindOf('https://github.com/owner/repo/releases/download/x.tgz?token=S'), 'remote');
  assert.equal(T.normalizeSourceLink('https://github.com/owner/repo/releases/download/x.tgz?token=S'), null);
});

await test('v0.2.10 decode: hostile stored blobs drop entries by count, never into the list', async () => {
  const shape = T.decodeSourceStore(JSON.stringify({
    version: 1,
    items: [LOCAL_ARCHIVE_10, REMOTE_ARCHIVE_12, 'https://x.test/a.tgz?token=1', 'relative/nope.tgz', ''],
  }));
  assert.deepEqual(shape.items, [LOCAL_ARCHIVE_10, REMOTE_ARCHIVE_12]);
  assert.equal(shape.dropped, 3, '非法项只计数');
  assert.equal(shape.truncated, false);
  // 重复项合并、超额截断。
  const dup = T.decodeSourceStore(JSON.stringify({ version: 1, items: [LOCAL_ARCHIVE_10, LOCAL_ARCHIVE_10] }));
  assert.deepEqual(dup.items, [LOCAL_ARCHIVE_10]);
  assert.equal(dup.dropped, 1);
  const many = [];
  for (let index = 0; index < 30; index += 1) many.push('/tmp/v' + index + '/local-dsh-model-usage-0.2.' + index + '.tgz');
  const capped = T.decodeSourceStore(JSON.stringify({ version: 1, items: many }));
  assert.equal(capped.items.length, 20, '上限 20 条');
  assert.equal(capped.truncated, true);
  assert.equal(capped.dropped, 10);
  // 不认识信封形状 / 不认识版本 / 超大文本：整份忽略，绝不把里面的串当地址。
  assert.deepEqual(T.decodeSourceStore(null).items, []);
  assert.deepEqual(T.decodeSourceStore('not json').items, []);
  assert.deepEqual(T.decodeSourceStore('{"version":2,"items":["/tmp/a.tgz"]}').items, []);
  assert.deepEqual(T.decodeSourceStore('{"version":1,"items":"nope"}').items, []);
  assert.deepEqual(T.decodeSourceStore('{"version":1,"items":[], "padding":"' + 'z'.repeat(T.SOURCE_STORE_MAX_TEXT) + '"}').items, []);
  assert.equal(T.decodeSourceStore('"' + 'y'.repeat(T.SOURCE_STORE_MAX_TEXT + 1) + '"').items.length, 0);
  // 读盘入口对存储本身不可用/抛错都安静。
  assert.equal(T.readSourceLinks(null).available, false);
  const broken = T.readSourceLinks(fakeSourceStorage({ initial: 'x', throwOnRead: true }));
  assert.equal(broken.available, false);
  assert.equal(broken.error, 'storage-failed');
  assert.deepEqual(broken.items, []);
  const written = T.readSourceLinks(fakeSourceStorage({ initial: JSON.stringify({ version: 1, items: [LOCAL_ARCHIVE_10] }) }));
  assert.deepEqual(written.items, [LOCAL_ARCHIVE_10]);
  assert.equal(written.available, true);
  assert.equal(T.writeSourceLinks(fakeSourceStorage({ throwOnWrite: true }), [LOCAL_ARCHIVE_10]), 'storage-failed');
  assert.equal(T.writeSourceLinks(null, [LOCAL_ARCHIVE_10]), 'storage-unavailable');
});

await test('v0.2.11 candidates: saved rows only, no default path, order kept, dedup, bounded', async () => {
  // 0.2.11：候选 = 已保存来源，逐字规范 + 去重 + 有界。签名里再没有「当前路径」这一参数。
  const queue = T.sourceCandidatesOf([
    REMOTE_ARCHIVE_12, LOCAL_ARCHIVE_10, '/tmp/whatever.zip', '', '  ' + LOCAL_ARCHIVE_11, LOCAL_ARCHIVE_10,
  ]);
  assert.deepEqual(queue.values,
    [REMOTE_ARCHIVE_12, LOCAL_ARCHIVE_10, '/tmp/whatever.zip', LOCAL_ARCHIVE_11],
    '按保存顺序、去重、空白项丢弃');
  assert.equal(queue.truncated, false);
  const many = [];
  for (let index = 0; index < 25; index += 1) many.push('/tmp/v' + index + '/local-dsh-model-usage-0.2.' + index + '.tgz');
  const bounded = T.sourceCandidatesOf(many);
  assert.equal(bounded.values.length, T.SOURCE_CHECK_MAX_CANDIDATES);
  assert.equal(bounded.truncated, true);
  assert.deepEqual(T.sourceCandidatesOf([]).values, []);
  assert.deepEqual(T.sourceCandidatesOf(['nope']).values, [], '相对路径永远不是候选');
});

await test('v0.2.10 receipt gate: only a validated staged or local archive becomes a row', async () => {
  const ok = { spec: 'file:' + STAGED_12, name: '@local/dsh-model-usage', version: '1.0.12', origin: 'remote' };
  const entry = T.mergedEntryFromPreview(ok, RUNNING_VERSION, REMOTE_ARCHIVE_12);
  assert.ok(entry);
  assert.equal(entry.path, STAGED_12, '显示路径 = 剥掉 file: 的本机绝对路径');
  assert.equal(entry.spec, ok.spec);
  assert.equal(entry.origin, 'remote');
  assert.equal(entry.status, 'newer');
  assert.equal(entry.sourceValue, REMOTE_ARCHIVE_12, '一行必须记住它来自哪条已保存来源');
  assert.equal(T.mergedEntryFromPreview({ spec: '/tmp/a.tgz', name: '@local/dsh-model-usage', version: '0.2.10' }, '0.2.7', '/tmp/a.tgz').origin, 'archive');
  for (const bad of [
    null, undefined, {},
    { spec: REMOTE_ARCHIVE_12, name: '@local/dsh-model-usage', version: '1.0.12' },
    { spec: 'https://x.test/a.tgz', name: '@local/dsh-model-usage', version: '1.0.12' },
    { spec: STAGED_12, name: '@local/some-other', version: '1.0.12' },
    { spec: STAGED_12, name: '@local/dsh-model-usage', version: '0.2' },
    { spec: STAGED_12, name: '@local/dsh-model-usage', version: '1.0.12', origin: 'carrier-pigeon' },
  ]) {
    const rejected = bad === null || bad === undefined
      ? null
      : T.mergedEntryFromPreview(bad, RUNNING_VERSION, STAGED_12);
    if (bad && bad.origin === 'carrier-pigeon') {
      // 未知 origin 归一成 archive：展示值不合法不该拦住一次合法的宿主机回执。
      assert.equal(rejected.origin, 'archive');
      continue;
    }
    assert.equal(rejected, null, '不该成为一行：' + JSON.stringify(bad));
  }
  // file:// 三斜杠与 #fragment 尾巴都要剥干净，剥完仍必须是归档绝对路径。
  assert.equal(T.bareArchivePath('file:///tmp/a.tgz'), '/tmp/a.tgz');
  assert.equal(T.bareArchivePath('file:/tmp/a.tgz'), '/tmp/a.tgz');
  assert.equal(T.bareArchivePath('/tmp/a.tgz#v1'), '/tmp/a.tgz');
  assert.equal(T.mergedEntryFromPreview({ spec: 'file:/tmp/not-an-archive', name: '@local/dsh-model-usage', version: '1.0.0' }, '0.2.7', '/tmp/not-an-archive'), null);
});

await test('v0.2.11 display rows: only checked rows, version-desc order, dedup, unknown without reference', async () => {
  // 目录回执 -> 行（origin 'dir'，每行都带来源归属）。
  const listing = T.parseVersionsEnvelope(
    versionsEnvelope({ versions: [versionRow('0.3.0'), versionRow('0.2.7')] }));
  const dirRows = T.mergedEntriesFromListing(listing, '/tmp/artifacts', '0.2.7');
  assert.equal(dirRows.dropped, 0);
  assert.deepEqual(dirRows.entries.map((row) => row.origin), ['dir', 'dir'], '目录回执的行 origin 是 dir');
  assert.deepEqual(dirRows.entries.map((row) => row.sourceValue),
    ['/tmp/artifacts', '/tmp/artifacts'], '每行都记住自己来自哪条已保存来源');
  assert.equal(T.mergedEntriesFromListing(null, '/tmp/artifacts', '0.2.7').entries.length, 0);
  assert.equal(T.mergedEntriesFromListing(listing, '', '0.2.7').entries.length, 0);
  assert.equal(dirRows.entries[1].status, 'current', '与运行版本相等 = current');
  const runRow = T.mergedEntryFromPreview(
    { spec: 'file:' + STAGED_12, name: '@local/dsh-model-usage', version: '1.0.12', origin: 'remote' },
    '0.2.7', REMOTE_ARCHIVE_12);
  const run = {
    ...T.emptySourceRun(), status: 'done', candidates: 2, checked: 2, succeeded: 3,
    results: dirRows.entries.concat([runRow]),
    candidateValues: ['/tmp/artifacts', REMOTE_ARCHIVE_12], reference: '0.2.7',
  };
  const rows = T.buildDisplayRows(run, '0.2.7');
  assert.deepEqual(rows.map((row) => row.version), ['1.0.12', '0.3.0', '0.2.7'], '版本降序，且没有隐式行');
  assert.deepEqual(rows.map((row) => row.origin), ['remote', 'dir', 'dir']);
  assert.deepEqual(rows.map((row) => row.state), ['newer', 'newer', 'current']);
  const dupe = { ...dirRows.entries[0], sourceValue: REMOTE_ARCHIVE_12 };
  const deduped = T.buildDisplayRows({ ...run, results: run.results.concat([dupe]) }, '0.2.7');
  assert.equal(deduped.length, 3, '同一份宿主机归档不重复出现');
  const blind = T.buildDisplayRows(run, '');
  assert.deepEqual(blind.map((row) => row.state), ['unknown', 'unknown', 'unknown']);
  assert.equal(T.buildDisplayRows(null, '0.2.7').length, 0, '没跑过检查就没有任何一行');
  assert.equal(T.buildDisplayRows({ ...T.emptySourceRun(), status: 'idle' }, '0.2.7').length, 0);
  const pruned = T.dropSourceFromRun(run, '/tmp/artifacts');
  assert.deepEqual(pruned.results.map((row) => row.origin), ['remote'], '目录的两行随该来源一起消失');
  assert.equal(pruned.candidates, 1);
  assert.equal(pruned.checked, 1);
  assert.equal(pruned.succeeded, 1);
  assert.equal(T.dropSourceFromRun(run, '/tmp/never-saved').results.length, 3, '没匹配上就不动表');
  const failed = {
    ...run,
    failures: [
      { index: 1, kind: 'dir', code: 'dir-not-allowed', sourceValue: '/tmp/artifacts' },
      { index: 2, kind: 'remote', code: 'remote-disabled', sourceValue: REMOTE_ARCHIVE_12 },
    ],
  };
  const prunedFailures = T.dropSourceFromRun(failed, REMOTE_ARCHIVE_12);
  assert.equal(prunedFailures.failures.length, 1);
  assert.equal(prunedFailures.failures[0].kind, 'dir');
});

await test('v0.2.10 sources API: add/remove persist, reject hostile input, and make zero requests', async () => {
  const spy = requestSpyFace();
  const storage = fakeSourceStorage();
  const controller = T.createLocalUpdateController(spy.face, { storage, now: () => 1 });
  controller.open();
  await flush();
  const requestsAtOpen = spy.log.length;
  controller.openSources();
  assert.deepEqual(controller.getState().sources, {
    items: [], dropped: 0, truncated: false, error: null, available: true,
  });
  assert.equal(controller.subDialogKind(), 'sources');
  // 添加：合法 → 落盘；非法/重复/超限 → 只有错误码，清单不动。
  assert.equal(controller.addSource('  ' + LOCAL_ARCHIVE_10 + ' '), null);
  assert.deepEqual(controller.getState().sources.items, [LOCAL_ARCHIVE_10]);
  assert.equal(controller.addSource(LOCAL_ARCHIVE_10), 'duplicate');
  assert.equal(controller.addSource('https://x.test/a.tgz?token=SECRET'), 'invalid');
  assert.equal(controller.addSource('relative/not-an-archive.zip'), 'invalid');
  assert.equal(controller.addSource('/tmp/dir?x=1'), 'invalid', '目录带 query 也不落盘');
  assert.equal(controller.addSource(''), 'invalid');
  assert.deepEqual(controller.getState().sources.items, [LOCAL_ARCHIVE_10], '被拒绝的输入不进清单');
  assert.equal(controller.getState().sources.error, 'invalid');
  assert.deepEqual(JSON.parse(storage.last()).items, [LOCAL_ARCHIVE_10]);
  // 凭据与 query 永不落盘：整份存储文本里找不到这些串。
  const blob = storage.map.get(T.SOURCE_STORAGE_KEY);
  assert.equal(blob.includes('SECRET'), false);
  assert.equal(blob.includes('token'), false);
  assert.equal(blob.includes('user:pass@'), false);
  // 删除按下标；越界只回 not-found。
  assert.equal(controller.addSource(LOCAL_ARCHIVE_11), null);
  assert.equal(controller.removeSource(0), null);
  assert.deepEqual(controller.getState().sources.items, [LOCAL_ARCHIVE_11]);
  assert.equal(controller.removeSource(9), 'not-found');
  assert.equal(controller.removeSource(-1), 'not-found');
  assert.deepEqual(JSON.parse(storage.last()).items, [LOCAL_ARCHIVE_11]);
  // 上限：第 21 条被拒，已有 20 条一条不少。
  for (let index = 0; index < 20; index += 1) controller.addSource('/tmp/c' + index + '/local-dsh-model-usage-0.2.1.tgz');
  assert.equal(controller.getState().sources.items.length, 20);
  assert.equal(controller.addSource('/tmp/c99/local-dsh-model-usage-0.9.9.tgz'), 'limit');
  assert.equal(controller.getState().sources.items.length, 20);
  assert.equal(spy.log.length, requestsAtOpen, '添加/删除/超限全程零请求');
  // 安装开始/取消中：来源清单不接受改动。
  const busyInstall = deferred();
  const previewCalls = [];
  const remote = fakePluginRemote({ install: () => busyInstall.promise });
  const busyController = T.createLocalUpdateController(
    fakeUpdateFace({
      remote: remote.remote,
      preview: async () => {
        previewCalls.push(1);
        return { spec: 'file:/tmp/b.tgz/local-dsh-model-usage-9.9.9.tgz', name: '@local/dsh-model-usage', version: '9.9.9' };
      },
    }).face,
    { storage: fakeSourceStorage() },
  );
  busyController.setPath('/tmp/b.tgz/local-dsh-model-usage-9.9.9.tgz');
  await busyController.preview();
  const installPromise = busyController.confirm();
  assert.equal(busyController.addSource(LOCAL_ARCHIVE_10), 'busy');
  assert.equal(busyController.removeSource(0), 'busy');
  const declined = busyController.runCheck();
  assert.equal(declined instanceof Promise, true, 'runCheck 仍是异步原语');
  await declined;
  assert.equal(previewCalls.length, 1, '安装中不接检查：没有第二笔预览');
  assert.equal(busyController.openSources === undefined, false);
  busyInstall.resolve({ ok: true, value: { application: 'cancelled', stage: 'install' } });
  await installPromise;
  busyController.dispose();
  // 存储不可用：清单仍在内存里可用，错误码明确。
  const volatile = T.createLocalUpdateController(spy.face, { storage: null });
  assert.equal(volatile.getState().sources.available, false);
  assert.equal(volatile.addSource(LOCAL_ARCHIVE_10), 'storage-unavailable');
  assert.deepEqual(volatile.getState().sources.items, [LOCAL_ARCHIVE_10], '本次会话仍可用');
  volatile.dispose();
  const blocked = T.createLocalUpdateController(spy.face, { storage: fakeSourceStorage({ throwOnWrite: true }) });
  assert.equal(blocked.addSource(LOCAL_ARCHIVE_10), 'storage-failed');
  assert.equal(blocked.getState().sources.error, 'storage-failed');
  assert.deepEqual(blocked.getState().sources.items, [LOCAL_ARCHIVE_10]);
  assert.equal(blocked.getState().sources.available, true, '读得到但写不进去：可用性说的是存储本身在不在');
  blocked.dispose();
  controller.dispose();
});

await test('v0.2.10 sources restore: a fresh controller reads the saved list back, nothing else', async () => {
  const spy = requestSpyFace();
  const storage = fakeSourceStorage();
  const first = T.createLocalUpdateController(spy.face, { storage });
  first.addSource(REMOTE_ARCHIVE_12);
  first.addSource(LOCAL_ARCHIVE_10);
  first.dispose();
  const logAfterFirst = spy.log.length;
  const second = T.createLocalUpdateController(spy.face, { storage });
  assert.deepEqual(second.getState().sources.items, [REMOTE_ARCHIVE_12, LOCAL_ARCHIVE_10]);
  assert.equal(second.getState().sources.error, null);
  assert.equal(spy.log.length, logAfterFirst, '读回清单不发任何请求');
  // 恶意存储：读回来的是消毒过的清单 + 计数，非法原文不进状态。
  const hostile = fakeSourceStorage({
    initial: JSON.stringify({ version: 1, items: [LOCAL_ARCHIVE_10, 'https://x.test/a.tgz?token=S', 42] }),
  });
  const third = T.createLocalUpdateController(spy.face, { storage: hostile });
  assert.deepEqual(third.getState().sources.items, [LOCAL_ARCHIVE_10]);
  assert.equal(third.getState().sources.dropped, 2);
  assert.equal(JSON.stringify(third.getState().sources).includes('token'), false);
  third.dispose();
  second.dispose();
});

await test('v0.2.11 runCheck: saved sources only, strict order, one in flight, partial failures reported, zero installs', async () => {
  const remote = fakePluginRemote();
  const gone = '/tmp/gone/local-dsh-model-usage-0.9.0.tgz';
  const bad = '/tmp/bad/local-dsh-model-usage-0.9.9.tgz';
  const face = makeRunFace({
    remote: async () => { throw runFailure('address-blocked', 403); },
    versions: () => versionsEnvelope({ versions: [versionRow('0.2.10'), versionRow('0.2.7')] }),
    local: async (path) => {
      if (path === gone) throw runFailure('not-found', 404);
      if (path === bad) return { spec: '/tmp/bad/not-an-archive', name: '@local/dsh-model-usage', version: '0.9.9' };
      return { spec: 'file:' + path, name: '@local/dsh-model-usage', version: path.indexOf('0.2.11') === -1 ? '0.2.10' : '0.2.11' };
    },
  });
  const storage = fakeSourceStorage();
  const controller = T.createLocalUpdateController(face.face, { storage, now: () => 1 });
  controller.addSource(LOCAL_ARCHIVE_10); // 本机归档 → 预览成功
  controller.addSource(LOCAL_ARCHIVE_11); // 新行
  controller.addSource(REMOTE_ARCHIVE_12); // 失败
  controller.addSource(gone);              // 失败
  controller.addSource(bad);               // 回执形状不合法 → dropped
  controller.open();
  face.stats.calls.length = 0;
  await controller.runCheck();
  const run = controller.getState().run;
  // 0.2.11：没有任何隐式的默认列表读取 —— 一笔一笔都来自已保存的来源行。
  assert.deepEqual(face.stats.calls.map((call) => call.kind),
    ['local', 'local', 'remote', 'local', 'local'], '只按保存顺序逐条访问，无默认列表那一笔');
  assert.deepEqual(face.stats.calls.map((call) => call.value),
    [LOCAL_ARCHIVE_10, LOCAL_ARCHIVE_11, REMOTE_ARCHIVE_12, gone, bad]);
  assert.equal(face.stats.calls.filter((call) => call.kind === 'versions').length, 0,
    '没有目录来源就不碰列表路由');
  assert.equal(face.stats.max(), 1, '全程一次只有一笔在途（严格串行）');
  assert.equal(run.status, 'done');
  assert.equal(run.candidates, 5);
  assert.equal(run.checked, 5);
  assert.equal(run.results.length, 2, '两条成功回执进列表');
  assert.deepEqual(run.results.map((row) => row.version), ['0.2.10', '0.2.11'], '行序 = 候选顺序');
  assert.deepEqual(run.results.map((row) => row.origin), ['archive', 'archive']);
  assert.deepEqual(run.results.map((row) => row.sourceValue), [LOCAL_ARCHIVE_10, LOCAL_ARCHIVE_11],
    '每行都带来源归属');
  assert.equal(run.duplicates, 0);
  assert.equal(run.succeeded, 2, '成功 2 条');
  assert.equal(run.dropped, 1, '回执形状不合法的只计数');
  assert.deepEqual(run.failures.map((item) => item.index), [3, 4], '失败按候选序号报告');
  assert.deepEqual(run.failures.map((item) => item.code), ['address-blocked', 'not-found']);
  assert.deepEqual(run.failures.map((item) => item.kind), ['remote', 'archive']);
  assert.deepEqual(run.failures.map((item) => item.sourceValue), [REMOTE_ARCHIVE_12, gone],
    '失败也按来源归属，删除来源时才能一起消失');
  assert.equal(controller.getState().phase, 'editing', '检查不接管主流程相位');
  assert.equal(controller.getState().preview, null, '检查绝不写确认目标');
  assert.equal(remote.calls.install.length, 0, '一轮检查零安装 RPC');
  // 再点一次：同一套顺序，旧结果被这一轮替换而不是叠加。
  face.stats.calls.length = 0;
  await controller.runCheck();
  assert.equal(controller.getState().run.results.length, 2);
  assert.equal(controller.getState().run.checked, 5);
  // 在途时不接受第二轮：并发被合流掉。
  const slow = makeRunFace({ delayMs: 20, versions: () => versionsEnvelope({ versions: [] }) });
  const slowController = T.createLocalUpdateController(slow.face, { storage: fakeSourceStorage() });
  slowController.addSource(LOCAL_ARCHIVE_10);
  slowController.open();
  const first = slowController.runCheck();
  assert.equal(slowController.canRunCheck(), false, '在途时不再接受第二轮');
  await Promise.all([first, slowController.runCheck()]);
  assert.equal(slow.stats.calls.filter((call) => call.kind === 'local').length, 1, '第二笔被合流掉了');
  assert.equal(slowController.getState().run.status, 'done');
  slowController.dispose();
  controller.dispose();
});

await test('v0.2.11 runCheck: nothing runs automatically, saved rows bounded, close drops late results', async () => {
  const face = makeRunFace({ versions: () => versionsEnvelope({ versions: [] }) });
  const storage = fakeSourceStorage();
  const controller = T.createLocalUpdateController(face.face, { storage, now: () => 1 });
  for (let index = 0; index < 20; index += 1) controller.addSource('/tmp/b' + index + '/local-dsh-model-usage-0.2.' + index + '.tgz');
  // 条数上限在「保存」这一步就把住：第 21 条根本进不了清单，检查也就不会 overrun。
  assert.equal(controller.addSource('/tmp/b99/local-dsh-model-usage-0.9.9.tgz'), 'limit');
  assert.equal(controller.getState().sources.items.length, T.SOURCE_MAX_ITEMS);
  // 打开、来源管理的开关都不算「检查」：列表与预览一笔都不发。
  controller.open();
  controller.openSources();
  controller.closeSources();
  await flush();
  assert.equal(face.stats.calls.filter((call) => call.kind !== 'metadata').length, 0,
    '没有任何自动检查（元数据那一笔不扫描，也不算检查）');
  assert.equal(controller.getState().run.status, 'idle', '没点检查就没有结果通道');
  // 20 条已存来源：全部是候选，一次一笔。
  face.stats.calls.length = 0;
  await controller.runCheck();
  const run = controller.getState().run;
  assert.equal(run.candidates, T.SOURCE_CHECK_MAX_CANDIDATES, '单次最多 20 条候选');
  assert.equal(run.truncated, false, '候选数不可能超过保存上限，因此没有静默丢弃');
  assert.equal(run.checked, T.SOURCE_CHECK_MAX_CANDIDATES);
  assert.equal(face.stats.calls.filter((call) => call.kind === 'local').length, T.SOURCE_CHECK_MAX_CANDIDATES);
  assert.equal(face.stats.calls.filter((call) => call.kind === 'versions').length, 0, '归档来源不碰列表路由');
  assert.equal(face.stats.max(), 1, '20 条候选仍然全程一次一笔');
  // 中途关窗：在途那轮的迟到结果作废，通道回到「从没跑过」。
  const slow = makeRunFace({ delayMs: 25, versions: () => versionsEnvelope({ versions: [] }) });
  const slowController = T.createLocalUpdateController(slow.face, { storage: fakeSourceStorage() });
  slowController.addSource(LOCAL_ARCHIVE_10);
  slowController.addSource(LOCAL_ARCHIVE_11);
  slowController.open();
  const pending = slowController.runCheck();
  await flush();
  assert.equal(slowController.getState().run.status, 'running', '进度对界面可见');
  slowController.close();
  await pending;
  const after = slowController.getState().run;
  assert.equal(after.status, 'idle', '关窗后迟到结果一律丢弃');
  assert.deepEqual(after.results, []);
  assert.equal(after.attempted, false, '作废后不谎报「跑过」');
  // 关窗再开：检查通道干净，来源清单仍在。
  slowController.open();
  assert.deepEqual(slowController.getState().sources.items, [LOCAL_ARCHIVE_10, LOCAL_ARCHIVE_11]);
  assert.equal(slowController.getState().run.status, 'idle');
  slowController.dispose();
  controller.dispose();
});

await test('v0.2.11 runCheck: a saved directory is read with ?dir= and refusals stay per-row', async () => withNavigator(['zh-CN'], async () => {
  const face = makeRunFace({
    versions: (dir) => dir === '/tmp/blocked'
      ? { __status: 403, __body: { error: 'dir-not-allowed', message: 'refused before any stat' } }
      : versionsEnvelope({ versions: [versionRow('0.3.0'), versionRow('0.2.7')] }),
  });
  const controller = T.createLocalUpdateController(face.face, { storage: fakeSourceStorage(), now: () => 1 });
  controller.addSource('/tmp/artifacts');
  controller.addSource('/tmp/blocked');
  controller.open();
  await flush();
  face.stats.calls.length = 0;
  await controller.runCheck();
  const run = controller.getState().run;
  assert.deepEqual(run.results.map((row) => row.origin), ['dir', 'dir'], '目录回执的行标记为 dir');
  assert.deepEqual(run.results.map((row) => row.sourceValue), ['/tmp/artifacts', '/tmp/artifacts']);
  assert.deepEqual(run.results.map((row) => row.status), ['newer', 'current']);
  assert.equal(run.failures.length, 1, '被拒的那条目录单独报告');
  assert.equal(run.failures[0].code, 'dir-not-allowed');
  assert.equal(run.failures[0].kind, 'dir');
  assert.equal(run.failures[0].index, 2);
  assert.equal(run.reference, RUNNING_VERSION, '目录回执自带的 currentVersion 成为参照（不扫描）');
  assert.deepEqual(face.stats.urls.map((entry) => entry.url), [
    '/api/dsh-model-usage/local-update/versions?dir=%2Ftmp%2Fartifacts',
    '/api/dsh-model-usage/local-update/versions?dir=%2Ftmp%2Fblocked',
  ], '列表调用永远带显式 dir，绝无无参那一次');
  assert.equal(face.stats.calls.filter((call) => call.kind === 'local').length, 0,
    '目录检查自己一笔预览都不发');
  assert.equal(face.stats.max(), 1, '两条目录也严格串行');
  const view = renderDialogOnly(controller);
  const empty = byClass(view.node, 'dshmu-update-empty');
  assert.equal(empty.length, 0, '有行的时候不渲染空态');
  const rows = byClass(view.node, 'dshmu-update-version-row');
  assert.equal(rows.length, 2);
  assert.equal(rows[0].props['data-dshmu-origin'], 'dir');
  assert.equal(rows[0].props['data-dshmu-source-value'], '/tmp/artifacts');
  const failureNode = byClass(view.node, 'dshmu-update-run-failure')[0];
  assert.equal(failureNode.props['data-dshmu-run-failure-source'], '/tmp/blocked',
    '失败按来源可指认（用户自己保存的那串）');
  assert.equal(failureNode.props['data-dshmu-run-failure-code'], 'dir-not-allowed');
  assert.equal(failureNode.props['data-dshmu-run-failure-kind'], 'dir');
  assert.ok(textOf(failureNode).includes('不在 Host 允许的列表里'),
    'dir-not-allowed 有一句人话：' + textOf(failureNode));
  controller.dispose();
}));

await test('v0.2.11 stale rows: deleting or editing one source drops exactly that source rows', async () => {
  const face = makeRunFace({
    versions: (dir) => versionsEnvelope({
      versions: [versionRow('0.3.0', { path: dir + '/local-dsh-model-usage-0.3.0.tgz' })],
    }),
  });
  const storage = fakeSourceStorage();
  const controller = T.createLocalUpdateController(face.face, { storage, now: () => 1 });
  controller.addSource('/tmp/a');
  controller.addSource('/tmp/b');
  controller.open();
  await flush();
  await controller.runCheck();
  assert.equal(controller.getState().run.results.length, 2, '两条来源各出一行');
  assert.deepEqual(controller.getState().run.results.map((row) => row.sourceValue), ['/tmp/a', '/tmp/b']);
  // 删除一条：只有那条来源的行消失，另一条原样保留。
  assert.equal(controller.removeSource(0), null);
  const afterDelete = controller.getState().run;
  assert.deepEqual(afterDelete.results.map((row) => row.sourceValue), ['/tmp/b']);
  assert.equal(afterDelete.candidates, 1);
  assert.equal(afterDelete.checked, 1);
  assert.deepEqual(JSON.parse(storage.last()).items, ['/tmp/b'], '清单同步落盘');
  // 就地编辑：旧值的行作废，新值不自动重跑。
  controller.addSource('/tmp/c');
  await controller.runCheck();
  assert.deepEqual(controller.getState().run.results.map((row) => row.sourceValue), ['/tmp/b', '/tmp/c']);
  assert.equal(controller.updateSource(1, '/tmp/d'), null);
  const afterEdit = controller.getState().run;
  assert.deepEqual(afterEdit.results.map((row) => row.sourceValue), ['/tmp/b'], '改掉的那行来源结果作废');
  assert.equal(afterEdit.attempted, true, '其余来源的结果仍然有效');
  assert.equal(controller.getState().editingSource, null, '保存后退出编辑态');
  assert.deepEqual(JSON.parse(storage.last()).items, ['/tmp/b', '/tmp/d']);
  assert.equal(controller.updateSource(9, '/tmp/e'), 'not-found');
  assert.equal(controller.updateSource(0, 'relative/nope.tgz'), 'invalid');
  assert.deepEqual(controller.getState().sources.items, ['/tmp/b', '/tmp/d'], '非法编辑不改清单');
  // 就地编辑的进入/退出零请求。
  const before = face.stats.calls.length;
  controller.startEditSource(0);
  assert.equal(controller.getState().editingSource, 0);
  controller.cancelEditSource();
  assert.equal(controller.getState().editingSource, null);
  assert.equal(face.stats.calls.length, before, '编辑态切换零请求');
  controller.dispose();
});
await test('v0.2.10 installMerged: zero requests, revalidated spec, explicit confirm only', async () => {
  const remote = fakePluginRemote();
  const face = makeRunFace({
    remote: null, hostRemote: remote.remote, versions: () => versionsEnvelope({ versions: [] }),
  });
  const storage = fakeSourceStorage();
  const controller = T.createLocalUpdateController(face.face, {
    storage, now: () => 1, requestId: () => 'req-m',
  });
  controller.addSource(LOCAL_ARCHIVE_10);
  controller.open();
  await flush();
  await flush();
  face.stats.calls.length = 0;
  await controller.runCheck();
  assert.equal(face.stats.calls.length, 1, '一条已保存来源 = 一笔预览，没有任何默认列表读取');
  assert.equal(face.stats.calls.filter((call) => call.kind === 'versions').length, 0,
    '归档来源不触发列表路由');
  const entry = controller.getState().run.results[0];
  assert.ok(entry, '已保存的那条来源被合并成一行');
  assert.equal(entry.version, '0.2.10');
  const requestsBefore = face.stats.calls.length;
  assert.equal(controller.installMerged(entry), true);
  assert.equal(face.stats.calls.length, requestsBefore, '合并行的确认入口零请求');
  assert.equal(controller.getState().phase, 'confirm');
  assert.equal(controller.getState().subdialog, 'confirm');
  assert.equal(controller.getState().preview.spec, entry.spec);
  assert.equal(controller.getState().preview.origin, 'archive');
  // 篡改过的 spec 进不了确认区，更进不了安装 RPC。
  assert.equal(controller.installMerged({ ...entry, spec: REMOTE_ARCHIVE_12 }), false);
  assert.equal(controller.installMerged({ ...entry, spec: '/tmp/not-an-archive' }), false);
  assert.equal(controller.installMerged({ ...entry, name: '@local/other' }), false);
  assert.equal(controller.installMerged({ ...entry, version: 'not-semver' }), false);
  assert.equal(controller.installMerged({ ...entry, status: 'older' }), false, '较旧的合并行只走回滚说明');
  assert.equal(controller.getState().preview.spec, entry.spec, '被拒绝的入口不改动已有确认目标');
  assert.equal(remote.calls.install.length, 0, '没点确认之前绝不安装');
  await controller.confirm();
  assert.equal(remote.calls.install.length, 1);
  assert.equal(remote.calls.install[0].spec, 'file:' + LOCAL_ARCHIVE_10);
  assert.deepEqual(remote.calls.install[0].options.expected, { name: '@local/dsh-model-usage', version: '0.2.10' });
  assert.equal(controller.getState().subdialog, null, '安装开始后确认层收起');
  assert.equal(controller.getState().run.status, 'idle', '装完后这一轮的检查结果作废');
  controller.dispose();
});

await test('v0.2.10 dialog layers: inert background, Esc only the top layer, focus returns to the opener', async () => {
  await withNavigator(['zh-CN'], async () => {
    const remote = fakePluginRemote();
    const fake = fakeVersionsFace({ remote: remote.remote });
    const controller = T.createLocalUpdateController(fake.face, { now: () => 1 });
    const surface = renderUpdateSurface(T.createTranslator(undefined), fakeSource(readySnapshot(PAYLOAD_TOTAL)), controller);
    byClass(surface.page, 'dshmu-update')[0].props.onClick();
    await flush();
    // 0.2.11：行只可能来自「显式来源 + 点检查」，所以先加一条目录来源再跑一次检查。
    controller.addSource('/tmp/artifacts');
    await controller.runCheck();
    let node = surface.render().node;
    const main = byClass(node, 'dshmu-dialog')[0];
    const mainBackdrop = byClass(node, 'dshmu-dialog-backdrop--main')[0];
    // 子弹窗没打开时：背景层照常，层容器标着 main。
    assert.equal('inert' in main.props, false);
    assert.equal(mainBackdrop.props['data-dshmu-dialog-layered'], 'false');
    assert.equal(byClass(node, 'dshmu-dialog-layer')[0].props['data-dshmu-dialog-layer'], 'main');

    // 较旧行 → 回滚子弹窗：主弹窗 inert、背景键盘与遮罩都不生效。
    rowActionButton(versionRowNode(node, '0.2.6')).props.onClick();
    node = surface.render().node;
    const layeredMain = byClass(node, 'dshmu-dialog')[0];
    const activeBackdrop = byClass(node, 'dshmu-dialog-backdrop--main')[0];
    assert.equal(byClass(node, 'dshmu-dialog').length, 2, '两层 dialog');
    assert.equal(layeredMain.props.inert, '');
    assert.equal(layeredMain.props['data-dshmu-dialog-inactive'], 'true');
    assert.equal(activeBackdrop.props['data-dshmu-dialog-layered'], 'true', '遮罩也报告当前层数');
    const self = { focus() {}, querySelectorAll: () => [], ownerDocument: {} };
    layeredMain.props.ref(self);
    activeBackdrop.props.onMouseDown({ target: self });
    assert.equal(controller.getState().open, true, '子弹窗期间点背景遮罩不关主弹窗');
    let mainPrevented = 0;
    layeredMain.props.onKeyDown({ key: 'Escape', preventDefault: () => { mainPrevented += 1; } });
    assert.equal(mainPrevented, 0, '背景层的键盘处理完全不参与');
    assert.equal(controller.getState().open, true);
    assert.equal(controller.getState().subdialog, 'rollback');
    // 主列表保持挂载：行还在、滚动容器与行数不变（这就是「滚动位置不丢」的可断言形式）。
    assert.equal(byClass(node, 'dshmu-update-versions-block').length, 1);
    assert.equal(byClass(node, 'dshmu-update-version-row').length, 3);
    assert.equal(byClass(node, 'dshmu-update-versions')[0].props['data-dshmu-versions-rows'], '3');
    assert.equal(byClass(node, 'dshmu-update-confirm-dialog').length, 0, '期间没有第二层确认');

    // 子弹窗自己：Esc 只收这一层，主弹窗继续开着。
    const layer = byClass(node, 'dshmu-update-rollback-dialog')[0];
    let layerPrevented = 0;
    layer.props.onKeyDown({ key: 'Escape', preventDefault: () => { layerPrevented += 1; } });
    assert.equal(layerPrevented, 1, '这一层吃掉 Esc');
    node = surface.render().node;
    assert.equal(byClass(node, 'dshmu-update-rollback-dialog').length, 0);
    assert.equal(controller.getState().open, true, '主弹窗仍然开着');
    assert.equal(controller.getState().subdialog, null);
    assert.equal('inert' in byClass(node, 'dshmu-dialog')[0].props, false, '背景恢复可交互');
    assert.equal(byClass(node, 'dshmu-update-version-row').length, 3, '列表与行没被重建过');

    // 焦点：挂载接管、卸载归还给打开它的那个元素（那一行的安装按钮）。
    const focusSurface = fakeFocusSurface();
    const opener = focusSurface.make('install-button');
    focusSurface.document.activeElement = opener;
    await withDocument(focusSurface.document, () => {
      const view = renderFrame(T.UpdateRollbackDialog, {
        t: T.createTranslator(undefined),
        state: { ...T.emptyLocalUpdateState(), open: true, subdialog: 'rollback', rollback: { version: '0.2.6', path: '/tmp/a.tgz' } },
        controller,
      });
      const inner = byClass(view.node, 'dshmu-update-rollback-dialog')[0];
      assert.ok(inner, '带假 DOM 时回滚层照常渲染');
      inner.props.ref(focusSurface.container);
      assert.equal(opener.focused, false, '还没接管');
      // 模态壳是子函数组件：接管/归还焦点的 effect 在它的子 frame 上。
      const surfaceFrame = view.frame.children.get(byClass(view.node, 'dshmu-subdialog-backdrop')[0].componentPath);
      assert.ok(surfaceFrame, '找到子弹窗自己的 frame');
      assert.equal(surfaceFrame.effects.length, 1, '这一层只有一个 effect');
      const cleanup = surfaceFrame.effects[0]();
      assert.equal(focusSurface.container.focused, true, '挂载即接管焦点');
      cleanup();
      assert.equal(opener.focused, true, '归还给打开它的那个元素');
    });

    // 来源管理层的关闭按钮/「完成」只收自己那一层。
    controller.openSources();
    node = surface.render().node;
    const manager = byClass(node, 'dshmu-source-manager')[0];
    assert.equal(manager.props['aria-labelledby'], T.SOURCE_MANAGER_TITLE_ID);
    assert.equal(byClass(node, 'dshmu-update-head')[1].props.id === undefined, true);
    assert.ok(byClass(manager, 'dshmu-subdialog-close')[0], '子弹窗有自己的关闭按钮');
    byClass(manager, 'dshmu-subdialog-close')[0].props.onClick();
    node = surface.render().node;
    assert.equal(byClass(node, 'dshmu-source-manager').length, 0);
    assert.equal(controller.getState().open, true);
    controller.dispose();
  });
});

await test('v0.2.10 i18n: every new key exists in zh and en with the same parameter slots', async () => {
  const zh = T.DICTS.zh;
  const en = T.DICTS.en;
  const keys = Object.keys(zh).filter((key) => (
    key.startsWith('update.source') || key.startsWith('update.run') || key.startsWith('update.rowOrigin')
    || key === 'update.footerAria' || key === 'update.statusUnknown' || key === 'update.confirmAria'
    || key === 'update.rollbackAria' || key === 'update.subdialogCloseTip' || key === 'update.installUnknownTip'
  ));
  assert.ok(keys.length >= 30, '新键成批出现：' + keys.length);
  const paramsOf = (text) => [...String(text).matchAll(/\{(\w+)\}/g)].map((match) => match[1]).sort().join(',');
  for (const key of keys) {
    assert.ok(Object.prototype.hasOwnProperty.call(en, key), 'en 缺键：' + key);
    assert.notEqual(zh[key], '', 'zh 空串：' + key);
    assert.notEqual(en[key], '', 'en 空串：' + key);
    assert.equal(paramsOf(zh[key]), paramsOf(en[key]), '参数槽位不一致：' + key);
  }
  // 关键槽位逐个钉住，防止文案漂移后测试还在过。
  assert.equal(paramsOf(zh['update.browseListAria']), 'path');
  assert.equal(paramsOf(zh['update.installReleaseTip']), 'repo,tag');
  assert.equal(paramsOf(zh['update.rowsHidden']), 'count,max');
  assert.equal(paramsOf(zh['update.sourcesCount']), 'count,max');
  assert.equal(paramsOf(zh['update.sourceErrorLimit']), 'max');
  assert.equal(paramsOf(zh['update.runRunning']), 'done,total');
  assert.equal(paramsOf(zh['update.runSummary']), 'dropped,failed,ok');
  assert.equal(paramsOf(zh['update.rowsCount']), 'count');
  assert.equal(paramsOf(zh['update.emptyAwaitCheck']), 'count');
  assert.equal(zh['update.runMerged'], undefined, '0.2.11：runMerged 键随默认列表一起删除');
  assert.equal(paramsOf(zh['update.runFailure']), 'index,kind');
  assert.equal(paramsOf(zh['update.installUnknownTip']), 'version');
  assert.equal(paramsOf(zh['update.sourceDeleteAria']), 'index');
  // 标签面钉字：页脚两按钮与三档版本标签一字未改。
  assert.equal(zh['update.sourcesButton'], '更新来源与自定义路径');
  assert.equal(zh['update.check'], '检查');
  assert.equal(en['update.sourcesButton'], 'Update sources & custom path');
  assert.equal(en['update.check'], 'Check');
  assert.equal(zh['update.colVersion'], '版本');
  assert.equal(zh['update.colStatus'], '状态');
  assert.equal(zh['update.colPath'], '文件路径');
  assert.equal(zh['update.colAction'], '操作');
  assert.equal(zh['update.statusNewer'], '可更新');
  assert.equal(zh['update.statusOlder'], '较旧');
  assert.equal(zh['update.statusCurrent'], '当前');
  assert.equal(zh['update.versionsCurrent'], '正在运行的版本：{version}');
  assert.equal(zh['update.versionsReload'], undefined, '0.2.11：重载键已删除');
  assert.equal(zh['update.checkLatest'], undefined, '0.2.11：latest 检查键已删除');
  assert.equal(zh['update.dialogDesc'], undefined, '0.2.11：说明段落键已删除');
  assert.deepEqual(T.DISPLAY_VERSION_STATUS_KEYS, {
    current: 'update.statusCurrent', newer: 'update.statusNewer',
    older: 'update.statusOlder', unknown: 'update.statusUnknown',
  }, '原有三格逐字不变，只多出一格 unknown');
  // 宿主翻译器回吐裸键时，新页脚与 aria 名仍走 t()，且内置词典兜底。
  const rawT = (key) => key;
  const state = { ...T.emptyLocalUpdateState(), open: true };
  const panel = T.LocalUpdatePanel({
    t: rawT,
    state,
    controller: {
      canRunCheck: () => true, canCheckLatest: () => false, canOpenPlugins: () => false,
      openSources: () => undefined, runCheck: async () => undefined, getState: () => state,
    },
  });
  const dumped = JSON.stringify(panel);
  assert.ok(dumped.includes('update.footerAria'), 'aria 名也走 t()');
  assert.ok(dumped.includes('update.sourcesButton') && dumped.includes('update.check'));
  const fellBack = T.safeTranslate(rawT, 'update.sourcesButton');
  assert.notEqual(fellBack, 'update.sourcesButton', '裸键回吐时由内置词典兜底');
  assert.equal(['Update sources & custom path', '更新来源与自定义路径'].includes(fellBack), true);
});

await test('v0.2.10 gates: no new host route, no viewport units, still one vertical scroll container', async () => {
  const routes = [...source.matchAll(/'(\/api\/[A-Za-z0-9._/-]*)'/g)].map((match) => match[1]);
  const unique = [...new Set(routes)].sort();
  assert.deepEqual(unique, [
    '/api/dsh-model-usage/local-update/metadata',
    '/api/dsh-model-usage/local-update/preview',
    '/api/dsh-model-usage/local-update/versions',
    '/api/dsh-model-usage/remote-update/preview',
    '/api/dsh-model-usage/remote-update/release-preview',
    '/api/dsh-model-usage/remote-update/releases',
    '/api/dsh-model-usage/summary',
  ], '0.2.13 客户端引用这 7 条路由：latest 仍 retired，也没有 remote-update/status');
  assert.equal(unique.length, 7);
  // 0.2.13：两条新路由只有 POST 形态（镜像标签、预取、页面加载都碰不到列表）。
  assert.equal(/request\(REMOTE_RELEASES_ENDPOINT, \{\s*method: 'POST'/.test(codeOnly), true,
    '列表调用是 POST');
  assert.equal(/request\(REMOTE_RELEASE_PREVIEW_ENDPOINT, \{\s*method: 'POST'/.test(codeOnly), true,
    '预览调用是 POST');
  assert.equal(/method: 'GET'[\s\S]{0,80}REMOTE_RELEASES_ENDPOINT/.test(codeOnly), false, '列表没有 GET 形态');
  assert.equal((codeOnly.match(/REMOTE_RELEASES_ENDPOINT/g) || []).length, 3, '常量 + 一处调用 + 测试出口');
  assert.equal((codeOnly.match(/REMOTE_RELEASE_PREVIEW_ENDPOINT/g) || []).length, 3, '同上');
  assert.equal(unique.some((route) => route.includes('status')), false, '不调用能力探测路由');
  assert.equal(unique.some((route) => route.endsWith('/latest')), false, '绝不调用已 retired 的 latest');
  assert.equal(source.includes('local-update/latest'), false, '源码里连那条路由的串都不出现');
  // 列表路由永远带 dir：源码里只有拼串一处调用，没有无参形态。
  assert.equal(source.includes("request(VERSIONS_ENDPOINT, {"), false, '没有无参列表调用');
  assert.equal(source.includes("VERSIONS_ENDPOINT + '?' + VERSIONS_DIR_PARAM + '='"), true,
    '列表调用固定拼 ?dir=');
  // 0.2.5 的布局不变量继续成立：竖向滚动容器只有 .dshmu-shell 一个，弹窗只用简写 overflow。
  const styleText = T.STYLE_TEXT;
  assert.equal((styleText.match(/overflow-y:\s*auto/g) || []).length, 1, 'overflow-y:auto 只出现一次');
  assert.equal(/\b\d+(vh|vw)\b/.test(styleText), false, '无视口单位');
  assert.equal(styleText.includes('.dshmu-dialog-layer{display:contents;}'), true, '子弹窗薄层不生成盒子');
  assert.equal(T.isInstallSpec(REMOTE_ARCHIVE_12), false, '远程 URL 永远不是安装规格');
  assert.equal(T.isStagedArchiveSpec('file:' + STAGED_12), true);
  // 方言护栏：客户端源码里不出现 window.__ModuleLoader__，也不写死 profile 路径。
  assert.equal(codeOnly.includes('window.__ModuleLoader__'), false, '注释以外不碰模块加载器');
  assert.equal(/localStorage/.test(codeOnly), true, '持久化只走浏览器 localStorage');
  assert.equal(/localStorage[^\n]*(token|secret|password)/i.test(codeOnly), false, '没有凭据相关的存储面');
});

/* ---------------- v0.2.10：来源管理界面、无障碍接线与页脚禁用态 ---------------- */

await test('v0.2.10 source manager UI: draft hint tracks recognition, nothing is submitted by typing', async () => {
  await withNavigator(['zh-CN'], async () => {
    const spy = requestSpyFace();
    const controller = T.createLocalUpdateController(spy.face, {
      storage: fakeSourceStorage({
        initial: JSON.stringify({
          version: 1,
          items: [LOCAL_ARCHIVE_10, 'https://x.test/a.tgz?token=S', 'relative/pkg.tgz', LOCAL_ARCHIVE_11],
        }),
      }),
      now: () => 1,
    });
    controller.open();
    controller.openSources();
    // open 自带两笔本机只读 GET（latest + versions）；此后一律不该再有请求。
    const baseline = spy.log.length;
    const view = renderDialogOnly(controller);
    let node = view.draw();
    assert.ok(byClass(node, 'dshmu-source-manager')[0]);
    let manager = byClass(node, 'dshmu-source-manager')[0];
    assert.ok(manager);
    // 恶意存储：合法的两条进清单，两条只计数并明确说明。
    const rows = byClass(manager, 'dshmu-source-row');
    assert.equal(rows.length, 2, '非法条目不进列表');
    assert.equal(rows[0].props['data-dshmu-source-kind'], 'archive');
    const deletes = byClass(manager, 'dshmu-source-delete');
    assert.equal(deletes.length, 2, '每行右侧一个删除');
    assert.equal(textOf(deletes[0]), '删除');
    assert.equal(deletes[0].props['aria-label'], '删除第 1 条地址');
    assert.equal(deletes[1].props['data-dshmu-source-index'], '1');
    assert.ok(textOf(manager).includes('已忽略 2 条'), '被丢掉的存储条目只报数量');
    assert.equal(JSON.stringify(node).includes('token=S'), false, '非法原文绝不进 DOM');
    // 草稿只被识别：三态提示、零请求、零提交目标改动。
    // 草稿住在组件自己的 state 里：必须复用同一个 view（同一帧）才看得到它。
    const draft = () => {
      const root = view.draw();
      return {
        hint: byClass(byClass(root, 'dshmu-source-manager')[0], 'dshmu-source-hint')[0],
        input: byClass(root, 'dshmu-source-input')[0],
      };
    };
    assert.equal(draft().hint.props['data-dshmu-hint'], 'invalid');
    assert.equal(textOf(draft().hint), T.DICTS.zh['update.sourceHint']);
    assert.equal(draft().hint.props.id, T.UPDATE_HINT_ID);
    draft().input.props.onChange({ currentTarget: { value: LOCAL_ARCHIVE_10 } });
    assert.equal(draft().hint.props['data-dshmu-hint'], 'archive');
    assert.equal(textOf(draft().hint), T.DICTS.zh['update.sourceHintLocal']);
    draft().input.props.onChange({ currentTarget: { value: REMOTE_ARCHIVE_12 } });
    assert.equal(draft().hint.props['data-dshmu-hint'], 'remote');
    assert.ok(textOf(draft().hint).includes('默认关闭'), '远程那句仍然写清默认关闭');
    draft().input.props.onChange({ currentTarget: { value: 'not a source at all' } });
    assert.equal(draft().hint.props['data-dshmu-hint'], 'invalid');
    assert.equal(spy.log.length, baseline, '打开来源管理 + 打字全程零请求');
    assert.equal(controller.getState().path, '', '打字不改提交目标');
    assert.equal(controller.getState().preview, null);
    // 被拒时给出那一行的错误短句，草稿保留原文。
    controller.addSource(REMOTE_ARCHIVE_12);
    node = view.draw();
    manager = byClass(node, 'dshmu-source-manager')[0];
    byTag(manager, 'input')[0].props.onChange({ currentTarget: { value: REMOTE_ARCHIVE_12 } });
    node = view.draw();
    manager = byClass(node, 'dshmu-source-manager')[0];
    byClass(manager, 'dshmu-source-add-btn')[0].props.onClick();
    node = view.draw();
    manager = byClass(node, 'dshmu-source-manager')[0];
    const error = byClass(manager, 'dshmu-source-error')[0];
    assert.equal(error.props.role, 'alert');
    assert.equal(error.props['data-dshmu-source-error'], 'duplicate');
    assert.equal(textOf(error), T.DICTS.zh['update.sourceErrorDuplicate']);
    assert.equal(byTag(manager, 'input')[0].props.value, REMOTE_ARCHIVE_12, '被拒时保留草稿');
    assert.equal(spy.log.length, baseline, '添加被拒不发请求');
    // 存储缺失时那一行说明出现，而不是假装已保存。
    const volatile = T.createLocalUpdateController(spy.face, { storage: null });
    volatile.open();
    volatile.openSources();
    const volatileNode = renderDialogOnly(volatile).node;
    const volatileManager = byClass(volatileNode, 'dshmu-source-manager')[0];
    assert.ok(volatileManager, '存储不可用时来源管理照常可用');
    assert.ok(textOf(volatileManager).includes('本次页面会话'), '说清只活在本次会话');
    assert.equal(byClass(volatileManager, 'dshmu-source-empty')[0] !== undefined, true);
    volatile.dispose();
    controller.dispose();
  });
});

await test('v0.2.10 a11y wiring: every dialog layer names a real title and description node', async () => {
  await withNavigator(['zh-CN'], async () => {
    const installGate = deferred();
    const remote = fakePluginRemote({ install: () => installGate.promise });
    const fake = fakeVersionsFace({
      remote: remote.remote,
      preview: async (path) => ({ spec: 'file:' + path, name: '@local/dsh-model-usage', version: '0.3.0' }),
    });
    const controller = T.createLocalUpdateController(fake.face, { now: () => 1 });
    controller.open();
    await flush();
    const view = renderDialogOnly(controller);
    // 0.2.11：行只可能来自「已保存来源 + 显式检查」。
    controller.addSource('/tmp/artifacts');
    await controller.runCheck();
    assert.equal(controller.getState().run.status, 'done', '检查落地，行才存在');
    const idsIn = (node, id) => {
      assert.ok(typeof id === 'string' && id !== '', 'aria 引用必须是稳定 id');
      let found = false;
      walk(node, (item) => {
        if (item.props && item.props.id === id) found = true;
      });
      return found;
    };
    const checkLayer = (root, label, expect) => {
      const dialogs = byTag(root, 'div').filter((item) => item.props && item.props.role === 'dialog');
      assert.ok(dialogs.length >= 1, label + '：至少一层 dialog');
      for (const dialog of dialogs) {
        assert.equal(dialog.props['aria-modal'], true, label + '：aria-modal');
        assert.equal(dialog.props.tabIndex, -1, label + '：容器可聚焦');
        assert.ok(idsIn(root, dialog.props['aria-labelledby']), label + '：labelledby 有对应节点');
        // 0.2.11：主弹窗不再有说明节点；只要挂了 describedby，就必须真的存在。
        if (dialog.props['aria-describedby'] !== undefined) {
          assert.ok(idsIn(root, dialog.props['aria-describedby']), label + '：describedby 有对应节点');
        }
      }
      for (const id of Object.keys(expect)) {
        assert.equal(idsIn(root, id), expect[id] === true, label + '：' + id + ' 应当' + (expect[id] ? '在' : '不在'));
      }
    };
    // 主弹窗一层。
    checkLayer(view.node, '主弹窗', {
      [T.UPDATE_TITLE_ID]: true,
      [T.SOURCE_MANAGER_TITLE_ID]: false, [T.SUBDIALOG_TITLE_ID]: false,
    });
    assert.equal(T.UPDATE_DESC_ID, undefined, '0.2.11：主弹窗说明 id 已随说明块删除');
    // 来源管理两层：自己的标题/说明，主弹窗那对继续存在。
    controller.openSources();
    checkLayer(view.draw(), '来源管理', {
      [T.SOURCE_MANAGER_TITLE_ID]: true, [T.UPDATE_TITLE_ID]: true,
      [T.SUBDIALOG_TITLE_ID]: false, [T.SOURCE_BROWSE_TITLE_ID]: false,
    });
    // 0.2.13：来源管理不再有说明节点（悬空 aria-describedby 比少一个引用更糟）。
    assert.equal(T.SOURCE_MANAGER_DESC_ID, undefined, '说明 id 随说明段落一起删除');
    const managerDialog = byClass(view.draw(), 'dshmu-source-manager')[0];
    assert.equal(managerDialog.props['aria-describedby'], undefined, '这一层不再挂 describedby');
    controller.closeSources();
    // 确认层与回滚层各只有一份 SUBDIALOG_* id。
    rowActionButton(versionRowNode(view.draw(), '0.3.0')).props.onClick();
    await flush();
    checkLayer(view.draw(), '确认层', {
      [T.SUBDIALOG_TITLE_ID]: true, [T.SUBDIALOG_DESC_ID]: true,
      [T.SOURCE_MANAGER_TITLE_ID]: false,
    });
    controller.edit();
    rowActionButton(versionRowNode(view.draw(), '0.2.6')).props.onClick();
    checkLayer(view.draw(), '回滚层', {
      [T.SUBDIALOG_TITLE_ID]: true, [T.SUBDIALOG_DESC_ID]: true,
      [T.SOURCE_MANAGER_TITLE_ID]: false,
    });
    controller.dismissRollback();
    // aria-haspopup 只出现在真的会打开子弹窗的入口上；当前版本那行没有入口。
    const opened = view.draw();
    const installButtons = byClass(opened, 'dshmu-update-install');
    assert.equal(installButtons.length, 3);
    assert.equal(installButtons[0].props['aria-haspopup'], 'dialog', '可更新行打开确认子弹窗');
    assert.equal('aria-haspopup' in installButtons[1].props, false, '当前版本没有入口');
    assert.equal(installButtons[2].props['aria-haspopup'], 'dialog', '较旧行打开回滚子弹窗');
    assert.equal(installButtons[1].props.disabled, true);
    // 安装进行中：页脚两按钮与主弹窗关闭按钮全部禁用，检查与来源管理都不接受新动作。
    rowActionButton(versionRowNode(opened, '0.3.0')).props.onClick();
    await flush();
    const confirmLayer = byClass(view.draw(), 'dshmu-update-confirm-dialog')[0];
    byTag(confirmLayer, 'button').find((item) => textOf(item) === '确认更新').props.onClick();
    const busyNode = view.draw();
    const pair = byTag(byClass(busyNode, 'dshmu-update-footer')[0], 'button');
    assert.equal(controller.getState().phase, 'installing', '安装还在进行');
    assert.equal(pair[0].props.disabled, true, '安装中不给再开来源管理');
    assert.equal(pair[1].props.disabled, true, '安装中不给再发检查');
    assert.equal(pair[0].props['aria-haspopup'], 'dialog', '只是禁用，语义不变');
    assert.equal(byClass(busyNode, 'dshmu-update-close')[0].props.disabled, true, '主弹窗关闭按钮禁用');
    assert.equal(byClass(busyNode, 'dshmu-update-confirm-dialog').length, 0, '确认层已收起');
    assert.equal(remote.calls.install.length, 1, '确认这一笔才是唯一安装 RPC');
    installGate.resolve({ ok: true, value: { application: 'applied', version: '0.3.0' } });
    await flush();
    controller.dispose();
  });
});

await test('v0.2.10 layer invariant: subdialog is the single source of truth for what is on top', async () => {
  const remote = fakePluginRemote();
  const face = makeRunFace({ hostRemote: remote.remote, versions: () => versionsEnvelope({ versions: [] }) });
  const controller = T.createLocalUpdateController(face.face, {
    storage: fakeSourceStorage(), now: () => 1, requestId: () => 'req-layer',
  });
  controller.addSource(LOCAL_ARCHIVE_10);
  const synced = (label) => {
    const state = controller.getState();
    assert.equal(state.sourceManagerOpen, state.subdialog === 'sources', label + '：别名与事实一致');
  };
  synced('初始');
  controller.open();
  await flush();
  await flush();
  assert.equal(controller.getState().subdialog, null);
  controller.openSources();
  assert.equal(controller.getState().subdialog, 'sources');
  assert.equal(controller.getState().sourceManagerOpen, true);
  synced('来源层打开');
  // 从列表直接确认一条合并行：来源层必须让位，绝不留「背景 inert 但没人盖在上面」的状态。
  await controller.runCheck();
  const entry = controller.getState().run.results[0];
  assert.equal(controller.installMerged(entry), true);
  assert.equal(controller.getState().subdialog, 'confirm');
  assert.equal(controller.getState().sourceManagerOpen, false, '确认层接管时来源层已收起');
  synced('确认层');
  controller.closeSubDialog();
  assert.equal(controller.getState().subdialog, null, '关闭确认层不等于关弹窗');
  assert.equal(controller.getState().open, true);
  controller.showRollbackEntry({ version: '0.0.1', path: '/tmp/a.tgz' });
  assert.equal(controller.getState().subdialog, 'rollback');
  assert.equal(controller.getState().sourceManagerOpen, false);
  controller.dismissRollback();
  assert.equal(controller.getState().subdialog, null);
  controller.openSources();
  controller.close();
  assert.equal(controller.getState().open, false, '背景被盖住时主弹窗的关闭按钮不参与，但控制器 close 仍然有效');
  assert.equal(controller.getState().subdialog, null, '关窗即收起所有层');
  assert.equal(controller.getState().sourceManagerOpen, false);
  synced('关窗后');
  controller.dispose();
});

/* ---------------- v0.2.11：唯一检查、显式来源、无隐式扫描 ---------------- */

await test('v0.2.11 census: exactly one Check in the whole surface, no second entry, no explanatory block', async () => {
  await withNavigator(['zh-CN'], async () => {
    const t = T.createTranslator(undefined);
    const fake = fakeVersionsFace({});
    const controller = T.createLocalUpdateController(fake.face, {
      now: () => 1, storage: fakeSourceStorage(),
    });
    const surface = renderUpdateSurface(t, fakeSource(readySnapshot(PAYLOAD_TOTAL)), controller);
    // 未打开：一个节点都不渲染。
    assert.equal(surface.dialog, null);
    byClass(surface.page, 'dshmu-update')[0].props.onClick();
    await flush();
    await flush();
    let view = surface.render();
    const all = () => {
      const buttons = [];
      const marks = { latest: 0, versionsAction: 0, latestBlock: 0, latestBadge: 0, reload: 0, hints: 0 };
      walk(view.node, (item) => {
        const props = item.props || {};
        if (props['data-dshmu-latest-action'] !== undefined) marks.latest += 1;
        if (props['data-dshmu-versions-action'] !== undefined) marks.versionsAction += 1;
        if (String(props.className || '').includes('dshmu-update-latest-block')) marks.latestBlock += 1;
        if (String(props.className || '').includes('dshmu-update-latest')) marks.latestBadge += 1;
        if (String(props.className || '').includes('dshmu-update-versions-reload')) marks.reload += 1;
        if (String(props.className || '').includes('dshmu-update-hint')) marks.hints += 1;
        if (props['data-dshmu-update-action'] === 'check') buttons.push(props);
      });
      return { checks: buttons.length, marks };
    };
    const census = all();
    assert.equal(census.checks, 1, '整棵树里只有一颗「检查」');
    assert.equal(census.marks.latest, 0, '没有 latest 动作标记');
    assert.equal(census.marks.versionsAction, 0, '没有列表动作标记（重载已下线）');
    assert.equal(census.marks.latestBlock, 0, '没有 latest 说明块');
    assert.equal(census.marks.reload, 0, '没有重载按钮');
    assert.equal(census.marks.hints, 0, '主弹窗里没有说明性段落');
    // 检查最新本地版本 / 重新读取版本列表 两颗按钮的文案在两侧词典里都已不存在。
    assert.equal(textOf(view.node).includes('检查最新本地版本'), false);
    assert.equal(textOf(view.node).includes('重新读取版本列表'), false);
    assert.equal(T.DICTS.zh['update.checkLatest'], undefined);
    assert.equal(T.DICTS.en['update.versionsReload'], undefined);
    // 页脚结构钉死：只有两个按钮，「检查」是最后一个孩子。
    const footer = byClass(view.node, 'dshmu-update-footer')[0];
    assert.equal(footer.props['data-dshmu-update-footer'], 'true');
    const kids = byTag(footer, 'button');
    assert.equal(kids.length, 2);
    assert.equal(kids[0].props['data-dshmu-update-action'], 'sources');
    assert.equal(kids[1].props['data-dshmu-update-action'], 'check');
    assert.equal(footer.props.children[1].props['data-dshmu-update-action'], 'check',
      '「检查」在 DOM 里就是页脚最后一个孩子');
    // 来源管理子弹窗里没有第二颗检查。
    controller.openSources();
    view = surface.render();
    const manager = byClass(view.node, 'dshmu-source-manager')[0];
    assert.ok(manager);
    assert.equal(byTag(manager, 'button').filter((b) => b.props['data-dshmu-update-action'] === 'check').length, 0,
      '来源层不带自己的检查按钮');
    controller.dispose();
  });
});

await test('v0.2.11 no implicit scans: browsing, refresh and tab switches never read versions or latest', async () => {
  await withNavigator(['zh-CN'], async () => {
    const t = T.createTranslator(undefined);
    const fake = fakeVersionsFace({});
    const controller = T.createLocalUpdateController(fake.face, {
      now: () => 1, storage: fakeSourceStorage(),
    });
    const stats = fakeSource(readySnapshot(PAYLOAD_TOTAL));
    const surface = renderUpdateSurface(t, stats, controller);
    // 普通浏览（渲染 + 切标签 + 刷新统计）：零列表、零预览、零远程。
    byClass(surface.page, 'dshmu-tab')[1].props.onClick();
    byClass(surface.page, 'dshmu-refresh')[0].props.onClick();
    await flush();
    assert.equal(fake.versionsCalls.length, 0, '刷新统计不读任何目录列表');
    assert.equal(fake.previewCalls.length, 0, '刷新统计不做任何预览');
    // 打开弹窗 + 来源管理开合 + 关窗：仍然只有那一笔不扫描的元数据。
    controller.open();
    await flush();
    await flush();
    controller.openSources();
    controller.addSource('/tmp/artifacts');
    controller.removeSource(0);
    controller.closeSources();
    controller.close();
    controller.open();
    await flush();
    assert.equal(fake.metadataCalls.length, 1, '元数据一个生命周期只取一次');
    assert.equal(fake.versionsCalls.length, 0, '打开/开关来源层都不读目录');
    assert.equal(fake.previewCalls.length, 0, '也不预览');
    // 源码层面：没有 storage 监听、没有为更新路径排的任何定时器。
    assert.equal(source.includes("addEventListener('storage'"), false, '不监听 storage');
    assert.equal(source.includes('"storage"'), false, '更没有字符串形式的 storage 订阅');
    assert.equal(/setTimeout\([^)]*(loadVersions|runCheck|loadMetadata)/.test(source), false, '不给检查通道排定时器');
    assert.equal(/setInterval\(/.test(source), false, '整个客户端没有 setInterval');
    controller.dispose();
  });
});

await test('v0.2.11 disabled state: zero saved sources keeps the single Check off and asks to add one', async () => {
  await withNavigator(['zh-CN'], async () => {
    const t = T.createTranslator(undefined);
    const fake = fakeVersionsFace({});
    const controller = T.createLocalUpdateController(fake.face, { now: () => 1, storage: fakeSourceStorage() });
    const surface = renderUpdateSurface(t, fakeSource(readySnapshot(PAYLOAD_TOTAL)), controller);
    controller.open();
    await flush();
    await flush();
    let node = surface.render().node;
    assert.equal(controller.getState().sources.items.length, 0);
    assert.equal(controller.canRunCheck(), false, '零来源没有候选');
    const checkButton = byTag(byClass(node, 'dshmu-update-footer')[0], 'button')[1];
    assert.equal(checkButton.props.disabled, true);
    assert.equal(checkButton.props['data-dshmu-check-enabled'], 'false');
    assert.equal(checkButton.props['data-dshmu-check-sources'], '0');
    const empty = byClass(node, 'dshmu-update-empty')[0];
    assert.equal(empty.props['data-dshmu-update-empty'], 'no-sources', '空列表给出添加提示');
    assert.ok(textOf(empty).includes('添加'), '提示是「先添加来源」：' + textOf(empty));
    assert.equal(byClass(node, 'dshmu-update-versions').length, 0, '零来源不渲染任何表格');
    // 加一条显式来源后立刻可用；删除后回到禁用。
    assert.equal(controller.addSource('/tmp/artifacts'), null);
    node = surface.render().node;
    assert.equal(byTag(byClass(node, 'dshmu-update-footer')[0], 'button')[1].props.disabled, false);
    assert.equal(byClass(node, 'dshmu-update-empty')[0].props['data-dshmu-update-empty'], 'await-check');
    controller.removeSource(0);
    node = surface.render().node;
    assert.equal(byTag(byClass(node, 'dshmu-update-footer')[0], 'button')[1].props.disabled, true);
    assert.equal(byClass(node, 'dshmu-update-empty')[0].props['data-dshmu-update-empty'], 'no-sources');
    assert.equal(fake.versionsCalls.length, 0, '以上全程零读取');
    controller.dispose();
  });
});

await test('v0.2.11 install trust: only a checked row of a still-saved source can open confirm', async () => {
  const remote = fakePluginRemote();
  const face = makeRunFace({
    hostRemote: remote.remote,
    local: async (path) => ({ spec: 'file:' + path, name: '@local/dsh-model-usage', version: '9.9.9' }),
  });
  const controller = T.createLocalUpdateController(face.face, {
    storage: fakeSourceStorage(), now: () => 1, requestId: () => 'req-trust',
  });
  controller.addSource(LOCAL_ARCHIVE_10);
  controller.open();
  await flush();
  await flush();
  await controller.runCheck();
  const entry = controller.getState().run.results[0];
  assert.equal(entry.origin, 'archive');
  assert.equal(entry.status, 'newer');
  // 未被判定为可更新的行永远进不来（older/unknown 一律拒绝）。
  assert.equal(controller.installMerged({ ...entry, status: 'older' }), false, '较旧的行被拒');
  assert.equal(controller.installMerged({ ...entry, status: 'current' }), false, '当前版本行被拒');
  assert.equal(controller.installMerged({ ...entry, spec: 'https://x.test/a.tgz' }), false,
    '不是本机暂存件的 spec 永远进不了安装入口');
  assert.equal(controller.installMerged({ ...entry, status: 'newer', sourceValue: '/tmp/not-saved' }), false,
    '来源不在清单里的行被拒');
  const previewsBefore = face.stats.calls.filter((call) => call.kind === 'local').length;
  await controller.installVersion(entry);
  assert.equal(face.stats.calls.filter((call) => call.kind === 'local').length, previewsBefore,
    'archive 行不走 installVersion：目录入口只服务 dir 行，一次预览都不发');
  const opened = controller.installMerged(entry);
  assert.equal(opened, true);
  assert.equal(controller.getState().phase, 'confirm');
  assert.equal(controller.getState().subdialog, 'confirm');
  assert.equal(remote.calls.install.length, 0, '打开确认层还没有安装');
  // 关掉确认层、删掉那条来源：行随之消失，同一份条目再也装不了。
  controller.closeSubDialog();
  controller.removeSource(0);
  assert.deepEqual(controller.getState().run.results, [], '来源删除后它的行不再存在');
  assert.equal(controller.installMerged(entry), false, '过期条目即使被拿着也进不了确认');
  assert.equal(remote.calls.install.length, 0);
  controller.dispose();
});

await test('v0.2.11 metadata failure degrades safely: rows are unknown and install stays off', async () => withNavigator(['zh-CN'], async () => {
  const face = makeRunFace({
    noMetadata: true,
    local: async (path) => ({ spec: 'file:' + path, name: '@local/dsh-model-usage', version: '9.9.9' }),
  });
  const controller = T.createLocalUpdateController(face.face, {
    storage: fakeSourceStorage(), now: () => 1,
  });
  controller.addSource(LOCAL_ARCHIVE_10);
  controller.open();
  await flush();
  await controller.runCheck();
  assert.equal(controller.canLoadMetadata(), false, '旧 Host 上没有元数据路由时安静降级');
  const run = controller.getState().run;
  assert.equal(run.reference, '', '没有参照版本');
  assert.equal(run.results.length, 1);
  const rows = T.buildDisplayRows(run, '');
  assert.equal(rows[0].state, 'unknown');
  assert.equal(controller.installMerged(rows[0].entry), false, '未判定的行不进入确认');
  const node = renderDialogOnly(controller).node;
  const action = rowActionButton(byClass(node, 'dshmu-update-version-row')[0]);
  assert.equal(action.props.disabled, true, '界面上同样禁用');
  assert.equal(action.props['data-dshmu-install-status'], 'unknown');
  assert.ok(String(action.props.title).includes('无法判断'));
  assert.equal(byClass(node, 'dshmu-update-running-version').length, 0);
  assert.ok(byClass(node, 'dshmu-update-current-version')[0].props['data-dshmu-running-version'] === '');
  controller.dispose();
}));

/* ---------------- v0.2.13：本地浏览选择层 + GitHub 仓库来源（全离线） ---------------- */

/** 一份 Host 形状的 Releases 列表回执（宿主 lane §4/§5 冻结字段；无任何 URL 参与判定）。 */
function releasesEnvelope(options) {
  const opts = options || {};
  const rows = opts.rows === undefined ? [
    releaseRowFixture('v0.2.13', { installable: true, newer: true }),
    releaseRowFixture('v0.2.13-rc.1', { installable: true, newer: true, prerelease: true,
      reasons: ['prerelease'] }),
    releaseRowFixture('v0.2.11', { installable: false, newer: false, reasons: ['version-not-newer'] }),
    releaseRowFixture('v0.2.10-sums-missing', { installable: false, newer: true,
      reasons: ['sums-missing', 'digest-unavailable'], asset: null }),
    releaseRowFixture('not-a-version', { installable: false, newer: null, version: null,
      reasons: ['tag-name-not-semver', 'no-tgz-asset'] }),
  ] : opts.rows;
  return {
    source: { kind: 'repo', host: 'api.github.com', repo: opts.repo || 'kliog/dsh-model-usage' },
    currentVersion: opts.currentVersion || '0.2.12',
    page: opts.page || 1,
    perPage: 100,
    limits: { maxPages: opts.maxPages === undefined ? 20 : opts.maxPages, perPage: 100 },
    releases: rows,
    latest: rows[0],
    truncated: opts.truncated === true,
    next: opts.next === undefined ? null : opts.next,
    pagination: opts.pagination || 'link-absent',
    reason: opts.reason === undefined ? null : opts.reason,
    rate: opts.rate === undefined ? null : opts.rate,
  };
}

/** 一行 Release 的 Host 形状（可安装性由 Host 判定；客户端只再叠一道 hard 码闸）。 */
function releaseRowFixture(tag, options) {
  const opts = options || {};
  const version = opts.version === undefined
    ? String(tag).replace(/^v/, '') : opts.version;
  return {
    id: opts.id === undefined ? 1001 : opts.id,
    tag,
    version,
    name: opts.name === undefined ? tag : opts.name,
    prerelease: opts.prerelease === true,
    draft: opts.draft === true,
    publishedAt: opts.publishedAt === undefined ? '2026-11-20T08:00:00Z' : opts.publishedAt,
    createdAt: '2026-11-20T07:59:00Z',
    newer: opts.newer === undefined ? true : opts.newer,
    installable: opts.installable === true,
    reasons: opts.reasons === undefined ? [] : opts.reasons,
    asset: opts.asset === null ? null : (opts.asset || {
      name: 'local-dsh-model-usage-' + version + '.tgz',
      size: 12345, state: 'uploaded',
      digest: 'a'.repeat(64), sums: true,
    }),
  };
}

/** 走真协议层的仓库 face：只把「传输」换成记录请求的内存桩。 */
function fakeRepoFace(options) {
  const opts = options || {};
  const log = [];
  let concurrent = 0;
  let maxConcurrent = 0;
  const transport = async (url, init) => {
    concurrent += 1;
    maxConcurrent = Math.max(maxConcurrent, concurrent);
    if (opts.delayMs) await new Promise((resolve) => setTimeout(resolve, opts.delayMs));
    log.push({ url, method: init && init.method, body: init && init.body });
    let status = 200;
    let body = {};
    if (url === T.REMOTE_RELEASES_ENDPOINT) {
      if (opts.releasesStatus !== undefined) status = opts.releasesStatus;
      body = typeof opts.releases === 'function'
        ? opts.releases(JSON.parse(init.body)) : (opts.releases || releasesEnvelope());
    } else if (url === T.REMOTE_RELEASE_PREVIEW_ENDPOINT) {
      if (opts.previewStatus !== undefined) status = opts.previewStatus;
      body = typeof opts.preview === 'function'
        ? opts.preview(JSON.parse(init.body)) : (opts.preview || repoPreviewFixture());
    } else if (url === T.VERSIONS_ENDPOINT) {
      body = opts.versions === undefined ? versionsEnvelope() : opts.versions;
    } else if (url === T.METADATA_ENDPOINT) {
      body = opts.metadata === undefined ? metadataEnvelope() : opts.metadata;
    } else if (url === T.PREVIEW_ENDPOINT) {
      status = 500; body = { error: 'should-not-be-called' };
    } else if (url === T.REMOTE_PREVIEW_ENDPOINT) {
      status = 500; body = { error: 'should-not-be-called' };
    }
    concurrent -= 1;
    return { ok: status >= 200 && status < 300, status, text: async () => JSON.stringify(body) };
  };
  const face = T.createLocalUpdateFace(undefined, transport, transport, transport, transport, transport);
  return {
    face, log,
    concurrentPeak: () => maxConcurrent,
    countOf(url) { return log.filter((item) => item.url === url).length; },
  };
}

/** 一份合法的 release-preview 回执（staged 本机 spec + tag 同版本 + 校验和依据）。 */
function repoPreviewFixture(options) {
  const opts = options || {};
  const repo = opts.repo || 'kliog/dsh-model-usage';
  const tag = opts.tag || 'v0.2.13';
  const version = opts.version === undefined ? tag.replace(/^v/, '') : opts.version;
  return {
    spec: opts.spec === undefined
      ? 'file:/home/u/.dsh/model-usage/remote/local-dsh-model-usage-' + version + '-ab.tgz' : opts.spec,
    name: opts.name === undefined ? '@local/dsh-model-usage' : opts.name,
    version,
    source: opts.source === undefined
      ? { kind: 'repo', host: 'github.com', repo, tag, path: '/' + repo + '/releases/download/' + tag + '/local-dsh-model-usage-' + version + '.tgz' }
      : opts.source,
    archive: opts.archive === undefined
      ? { filename: 'local-dsh-model-usage-' + version + '.tgz', bytes: 20480, sha256: 'ab', reused: false }
      : opts.archive,
    digest: opts.digest === undefined
      ? { computed: 'c'.repeat(64), api: 'a'.repeat(64), sums: 'c'.repeat(64), basis: 'sums+api' }
      : opts.digest,
  };
}

await test('v0.2.13 source manager: the three explanatory blocks are gone, one Browse button sits between input and Add', async () => {
  await withNavigator(['zh-CN'], async () => {
    const t = T.createTranslator(undefined);
    const fake = fakeVersionsFace({});
    const controller = T.createLocalUpdateController(fake.face, { storage: fakeSourceStorage(), now: () => 1 });
    const surface = renderUpdateSurface(t, fakeSource(readySnapshot(PAYLOAD_TOTAL)), controller);
    controller.open();
    await flush();
    await flush();
    controller.openSources();
    const manager = byClass(surface.render().node, 'dshmu-source-manager')[0];
    // 1) 顶部那段长说明整块不在（也不留任何悬空引用）。
    assert.equal(byClass(manager, 'dshmu-update-hint').filter(
      (p) => p.props.id === 'dshmu-source-manager-desc').length, 0, '顶部说明段落已删除');
    assert.equal(manager.props['aria-describedby'], undefined, '这一层不再挂 aria-describedby');
    assert.equal(T.SOURCE_MANAGER_DESC_ID, undefined, '说明 id 随段落一起删除');
    assert.equal(T.DICTS.zh['update.sourcesDesc'], undefined, 'sourcesDesc 键不再存在');
    assert.equal(T.DICTS.en['update.sourcesDesc'], undefined);
    // 2) 中间那组「宿主机允许目录」的内联清单整块不在：元数据里有两条，界面上一条都不铺。
    assert.equal(byClass(manager, 'dshmu-source-suggest').length, 0, '内联 allowedRoots 清单已删除');
    assert.equal(byClass(manager, 'dshmu-suggest-row').length, 0, '一行建议都不渲染');
    const roots = controller.getState().metadata.info.allowedRoots;
    assert.equal(roots.length, 2, '元数据里确实有允许目录（只是不再内联铺出来）');
    assert.deepEqual(controller.getState().sources.items, [], '没点之前一条来源都没有');
    // 3) 底部那句删除说明整块不在。
    assert.equal(T.DICTS.zh['update.sourcesStorageNote'], undefined, 'sourcesStorageNote 键已删除');
    assert.equal(T.DICTS.en['update.sourcesStorageNote'], undefined);
    assert.equal(textOf(manager).includes('不会删除任何文件'), false, '底部那句不再出现');
    // 4) 输入区顺序：输入框 → 本地浏览 → 添加（唯一的浏览入口，夹在两者之间）。
    const add = byClass(manager, 'dshmu-source-add')[0];
    const kids = add.children;
    assert.equal(kids[0].tag, 'label', '先是标签');
    assert.equal(kids[1].tag, 'input');
    assert.equal(kids[2].props['data-dshmu-source-action'], 'browse');
    assert.equal(kids[3].props['data-dshmu-source-action'], 'add');
    assert.equal(textOf(kids[2]), '本地浏览');
    assert.equal(byClass(add, 'dshmu-source-browse-btn').length, 1, '只有一个本地浏览按钮');
    assert.equal(kids[2].props['aria-haspopup'], 'dialog');
    assert.equal(kids[2].props['aria-expanded'], false);
    assert.equal(kids[1].props['aria-describedby'], T.UPDATE_HINT_ID, '输入框指向还在的那行短提示');
    // 5) 点浏览之前：零请求；浏览按钮自己不提交任何东西。
    const before = fake.metadataCalls.length + fake.versionsCalls.length + fake.previewCalls.length;
    kids[2].props.onClick();
    assert.equal(controller.getState().subdialog, 'browse');
    assert.equal(fake.metadataCalls.length + fake.versionsCalls.length + fake.previewCalls.length,
      before, '打开选择层零请求（不扫描、不补取元数据）');
    controller.dispose();
  });
});

await test('v0.2.13 browse layer: zero requests on open, one explicit List per click, only allowed roots', async () => {
  await withNavigator(['zh-CN'], async () => {
    const t = T.createTranslator(undefined);
    const fake = fakeVersionsFace({});
    const controller = T.createLocalUpdateController(fake.face, { storage: fakeSourceStorage(), now: () => 1 });
    const surface = renderUpdateSurface(t, fakeSource(readySnapshot(PAYLOAD_TOTAL)), controller);
    controller.open();
    await flush();
    await flush();
    controller.openSources();
    controller.openBrowse();
    let node = surface.render().node;
    const browse = byClass(node, 'dshmu-source-browse')[0];
    assert.ok(browse, '选择层渲染出来');
    assert.equal(browse.props['aria-labelledby'], T.SOURCE_BROWSE_TITLE_ID);
    assert.equal(browse.props['aria-describedby'], T.SOURCE_BROWSE_DESC_ID);
    assert.equal(byClass(node, 'dshmu-source-manager').length, 1, '来源管理那层保持挂载');
    const rows = byClass(browse, 'dshmu-browse-row');
    assert.deepEqual(rows.map((row) => row.props['data-dshmu-browse-root']),
      ['/tmp/artifacts', '/var/lib/dsh/artifacts'], '候选只来自 metadata.allowedRoots');
    assert.deepEqual(rows.map((row) => row.props['data-dshmu-suggest-origin']), ['workspace', 'config']);
    assert.equal(byClass(browse, 'dshmu-browse-file').length, 0, '没点列出之前一行归档都没有');
    const requests = fake.versionsCalls.length;
    assert.equal(requests, 0, '打开这一层不列任何目录');
    // 显式点「列出」→ 恰好一笔带 dir 的只读列表请求。
    byClass(rows[0], 'dshmu-browse-list')[0].props.onClick();
    await flush();
    await flush();
    assert.equal(fake.versionsCalls.length, 1, '一次点击一笔读取');
    assert.equal(fake.versionsCalls[0].dir, '/tmp/artifacts');
    assert.equal(fake.versionsFetchLog[0].url,
      T.VERSIONS_ENDPOINT + '?dir=' + encodeURIComponent('/tmp/artifacts'), '只走既有的 ?dir= 形状');
    node = surface.render().node;
    const listed = byClass(node, 'dshmu-source-browse')[0];
    const files = byClass(listed, 'dshmu-browse-file');
    assert.equal(files.length, 3, 'Host 校验过几行就显示几行');
    assert.deepEqual(files.map((row) => row.props['data-dshmu-browse-version']), ['0.3.0', '0.2.7', '0.2.6']);
    // 界面里唯一的读取入口就是每行的「列出」：两行两条目录，别处没有第二处。
    assert.equal(byClass(node, 'dshmu-browse-list').length, 2);
    assert.equal(byClass(node, 'dshmu-source-browse')[0]
      .props['data-dshmu-subdialog'], 'browse');
    // 不在 allowedRoots 里的路径：本地就拒掉，零请求（这一层不是任意文件系统的入口）。
    const before = fake.versionsCalls.length;
    assert.equal(controller.listBrowseRoot('/etc'), 'not-allowed', '不在 allowedRoots 里 = 本地拒绝');
    assert.equal(controller.listBrowseRoot('relative/dir'), 'invalid', '相对路径连形状都不过');
    assert.equal(controller.listBrowseRoot('/tmp/artifacts/../etc'), 'not-allowed');
    assert.equal(fake.versionsCalls.length, before, '被拒绝的路径不发任何请求');
    controller.dispose();
  });
});

await test('v0.2.13 browse layer: choosing backfills the draft only; cancel keeps it; nothing is added or fetched', async () => {
  await withNavigator(['zh-CN'], async () => {
    const t = T.createTranslator(undefined);
    const fake = fakeVersionsFace({});
    const storage = fakeSourceStorage();
    const controller = T.createLocalUpdateController(fake.face, { storage, now: () => 1 });
    const surface = renderUpdateSurface(t, fakeSource(readySnapshot(PAYLOAD_TOTAL)), controller);
    controller.open();
    await flush();
    await flush();
    controller.openSources();
    controller.setDraft('/tmp/typed-but-not-added.tgz');
    controller.openBrowse();
    let node = surface.render().node;
    byClass(node, 'dshmu-browse-list')[0].props.onClick();
    await flush();
    await flush();
    node = surface.render().node;
    const files = byClass(node, 'dshmu-browse-file');
    const chosen = files[0].props['data-dshmu-browse-file'];
    const before = fake.metadataCalls.length + fake.versionsCalls.length + fake.previewCalls.length;
    byClass(files[0], 'dshmu-browse-choose')[0].props.onClick();
    assert.equal(controller.getState().draft, chosen, '「选用」只回填输入框');
    assert.equal(controller.getState().subdialog, 'sources', '回填后回到来源管理那一层');
    assert.deepEqual(controller.getState().sources.items, [], '回填不等于添加：列表还是空的');
    assert.equal(storage.last(), null, '这一次点击连存储都没碰过');
    assert.equal(fake.metadataCalls.length + fake.versionsCalls.length + fake.previewCalls.length,
      before, '选用这一步零请求');
    // 界面上确实把它交给了输入框，且仍然要求用户点「添加」。
    node = surface.render().node;
    const manager = byClass(node, 'dshmu-source-manager')[0];
    assert.equal(byClass(manager, 'dshmu-source-input')[0].props.value, chosen);
    assert.equal(byClass(manager, 'dshmu-source-hint')[0].props['data-dshmu-hint'], 'archive');
    byClass(manager, 'dshmu-source-add-btn')[0].props.onClick();
    assert.deepEqual(controller.getState().sources.items, [chosen], '添加才是唯一写入点');
    assert.equal(controller.getState().draft, '', '收下之后才清空草稿');
    // 取消这条路：草稿一字不改，在途结果丢弃。
    controller.setDraft('keeper');
    controller.openBrowse();
    byClass(surface.render().node, 'dshmu-browse-list')[0].props.onClick();
    controller.closeBrowse();
    assert.equal(controller.getState().draft, 'keeper', '取消不改草稿');
    assert.equal(controller.getState().browse.status, 'idle', '选择层状态收干净');
    await flush();
    await flush();
    assert.equal(controller.getState().browse.rows.length, 0, '迟到的那份列表不落地');
    controller.dispose();
  });
});

await test('v0.2.13 browse layer is a third layer: inert below, Esc only the top, focus returns to the opener', async () => {
  await withNavigator(['zh-CN'], async () => {
    const t = T.createTranslator(undefined);
    const fake = fakeVersionsFace({});
    const controller = T.createLocalUpdateController(fake.face, { storage: fakeSourceStorage(), now: () => 1 });
    const surface = renderUpdateSurface(t, fakeSource(readySnapshot(PAYLOAD_TOTAL)), controller);
    controller.open();
    await flush();
    await flush();
    controller.openSources();
    controller.openBrowse();
    let node = surface.render().node;
    const dialogs = byClass(node, 'dshmu-dialog');
    assert.equal(dialogs.length, 3, '主弹窗 + 来源管理 + 选择层');
    assert.equal(dialogs[0].props.inert, '', '主弹窗 inert');
    assert.equal(dialogs[1].props.inert, '', '来源管理那层也 inert（它上面还有一层）');
    assert.equal(dialogs[1].props['data-dshmu-dialog-inactive'], 'true');
    assert.equal('inert' in dialogs[2].props, false, '最上层自己不 inert');
    assert.equal(byClass(node, 'dshmu-dialog-layer')[0].props['data-dshmu-dialog-stacked'], 'true');
    // 背景两层的键盘与遮罩都不参与：只有最上层收得到。
    const self = { focus() {}, querySelectorAll: () => [], ownerDocument: {} };
    dialogs[1].props.ref(self);
    dialogs[1].props.onKeyDown({ key: 'Escape', preventDefault: () => { throw new Error('inert 层不该处理键盘'); } });
    const backdrops = byClass(node, 'dshmu-subdialog-backdrop');
    assert.equal(backdrops.length, 2, '来源管理与选择层各一块遮罩');
    assert.equal(backdrops[0].props['data-dshmu-subdialog-layer'], 'sources');
    assert.equal(backdrops[1].props['data-dshmu-subdialog-layer'], 'browse');
    backdrops[0].props.onMouseDown({ target: self });
    assert.equal(controller.getState().subdialog, 'browse', '点 inert 层的遮罩什么也不发生');
    // 最上层 Esc：只收选择层，回到来源管理，主弹窗继续开着。
    let prevented = 0;
    dialogs[2].props.onKeyDown({ key: 'Escape', preventDefault: () => { prevented += 1; } });
    assert.equal(prevented, 1, '最上层吃掉 Esc');
    assert.equal(controller.getState().subdialog, 'sources');
    assert.equal(controller.getState().open, true);
    assert.equal(controller.getState().sourceManagerOpen, true, '别名仍然只由 subdialog 派生');
    node = surface.render().node;
    assert.equal('inert' in byClass(node, 'dshmu-dialog')[1].props, false, '回到来源管理后它自己恢复可交互');
    // 焦点归还：卸载选择层时把焦点还给打开它的那个「本地浏览」按钮。
    const focusSurface = fakeFocusSurface();
    const opener = focusSurface.make('browse-button');
    focusSurface.document.activeElement = opener;
    await withDocument(focusSurface.document, () => {
      controller.openBrowse();
      const view = renderFrame(T.SourceBrowseDialog, {
        t, state: controller.getState(), controller,
      });
      const inner = byClass(view.node, 'dshmu-source-browse')[0];
      inner.props.ref(focusSurface.container);
      const backdrop = byClass(view.node, 'dshmu-subdialog-backdrop')[0];
      const frame = view.frame.children.get(backdrop.componentPath);
      assert.ok(frame, '找到选择层自己的 frame');
      const cleanup = frame.effects[0]();
      assert.equal(focusSurface.container.focused, true, '挂载即接管焦点');
      cleanup();
      assert.equal(opener.focused, true, '归还给「本地浏览」按钮');
    });
    controller.dispose();
  });
});

await test('v0.2.13 repo grammar: canonical slug in, never a URL out, no default row and no auto-fetch', async () => {
  // 接受：canonical https、裸 github.com（www./.git/结尾斜杠）、无歧义的 owner/repo。
  assert.equal(T.normalizeRepoSlug('https://github.com/Kliog/dsh-model-usage'), 'kliog/dsh-model-usage');
  assert.equal(T.normalizeRepoSlug('github.com/Kliog/Dsh-Model-Usage'), 'kliog/dsh-model-usage');
  assert.equal(T.normalizeRepoSlug('www.github.com/a/b'), 'a/b');
  assert.equal(T.normalizeRepoSlug('github.com/a/b.git/'), 'a/b');
  assert.equal(T.normalizeRepoSlug('kliog/dsh-model-usage'), 'kliog/dsh-model-usage');
  // 拒绝：端口、query、fragment、凭据、多段路径、协议不对、点号开头、归档后缀、主机名样的首段。
  for (const bad of [
    'https://github.com:8080/a/b', 'https://github.com/a/b?x=1', 'https://github.com/a/b#frag',
    'https://user@github.com/a/b', 'http://github.com/a/b', 'https://github.com/a/b/releases',
    'https://github.com/a', 'https://github.com/a/b/c', 'x.test/a', '.hidden/repo', '../up/repo',
    'owner/repo.tgz', 'owner/repo.tar.gz', 'a/', '/a/b', 'a\\b', 'a b/c', 'a/b#frag', '',
    'https://gitlab.com/a/b',
  ]) {
    assert.equal(T.normalizeRepoSlug(bad), null, '不该当成仓库：' + bad);
  }
  // tag → 版本：只认 v<严格 semver> / <严格 semver>，且不带 +build。
  assert.equal(T.releaseTagVersionOf('v0.2.13'), '0.2.13');
  assert.equal(T.releaseTagVersionOf('0.2.13-rc.1'), '0.2.13-rc.1');
  assert.equal(T.releaseTagVersionOf('v0.2.13+build5'), null, '构建元数据不在 tag 语法里');
  assert.equal(T.releaseTagVersionOf('release-1'), null);
  // 客户端绝不把 URL 交给 Host：仓库行提交的是 slug，不是任何链接。
  assert.equal(T.normalizeSourceLink('https://github.com/Kliog/X'), 'kliog/x');
  assert.equal(T.classifyUpdateSource('https://github.com/Kliog/X').url, null);
  // 存储与恢复同一条口径（重复项按 canonical 归一后去重）。
  const decoded = T.decodeSourceStore(JSON.stringify({
    version: T.SOURCE_STORE_VERSION,
    items: ['https://github.com/Kliog/Dsh-Model-Usage', 'kliog/dsh-model-usage'],
  }));
  assert.deepEqual(decoded.items, ['kliog/dsh-model-usage'], '同一个仓库不会存成两行');
  assert.equal(decoded.dropped, 1);
  // 零默认：全新控制器 + 零来源 ⇒ 列表为空、检查禁用，Host 的默认目标绝不出现。
  const spy = requestSpyFace();
  const controller = T.createLocalUpdateController(spy.face, { storage: fakeSourceStorage(), now: () => 1 });
  controller.open();
  await flush();
  await flush();
  assert.deepEqual(controller.getState().sources.items, [], '没有默认仓库来源');
  assert.equal(controller.canRunCheck(), false, '零来源 ⇒ 唯一的「检查」disabled');
  assert.equal(spy.log.length, 1, '除了既有的那一次不扫描元数据 GET，什么都不发');
  assert.equal(spy.log[0].url, T.METADATA_ENDPOINT);
  assert.equal(spy.log.some((item) => item.url === T.REMOTE_RELEASES_ENDPOINT), false,
    '没有默认仓库就不读任何列表');
  controller.dispose();
});

await test('v0.2.13 Check walks a repo row with one POST and lists stable/prerelease/older/non-installable', async () => {
  await withNavigator(['zh-CN'], async () => {
    const fake = fakeRepoFace({ metadata: metadataEnvelope({ currentVersion: '0.2.12' }) });
    const controller = T.createLocalUpdateController(fake.face, {
      storage: fakeSourceStorage({ initial: null }), now: () => 1,
    });
    controller.open();
    await flush();
    controller.addSource('https://github.com/Kliog/dsh-model-usage');
    assert.deepEqual(controller.getState().sources.items, ['kliog/dsh-model-usage']);
    const before = fake.log.length;
    await controller.runCheck();
    assert.equal(fake.log.length - before, 1, '一条仓库来源 = 恰好一笔 POST');
    const call = fake.log[before];
    assert.equal(call.url, T.REMOTE_RELEASES_ENDPOINT);
    assert.equal(call.method, 'POST');
    assert.deepEqual(JSON.parse(call.body), { repo: 'kliog/dsh-model-usage' },
      '第一页不带 page 键，也永远不带 URL');
    const run = controller.getState().run;
    assert.equal(run.status, 'done');
    assert.equal(run.listings.length, 1);
    const listing = run.listings[0];
    assert.equal(listing.rows.length, 5);
    // 列表期间零资产下载：这一轮里除了那一笔 releases POST 什么都没有。
    assert.equal(fake.countOf(T.REMOTE_RELEASE_PREVIEW_ENDPOINT), 0);
    assert.equal(fake.countOf(T.REMOTE_PREVIEW_ENDPOINT), 0);
    assert.equal(fake.countOf(T.PREVIEW_ENDPOINT), 0);
    // 形状：列表里永远没有 spec，也永远没有 URL 串。
    const dumped = JSON.stringify(listing);
    assert.equal(dumped.includes('spec'), false, 'listing 状态里绝不出现 spec：' + dumped.slice(0, 120));
    assert.equal(dumped.includes('http'), false, 'listing 状态里绝不出现任何 URL');
    // 安装闸：只有 installable && newer && 无 hard 码 的行才算数。
    assert.equal(T.releaseRowInstallable(listing.rows[0]), true, '稳定可安装行');
    assert.equal(T.releaseRowInstallable(listing.rows[1]), true, '预览版是软标签，不挡安装');
    assert.equal(T.releaseRowInstallable(listing.rows[2]), false, '不比当前新 = 不可安装');
    assert.equal(T.releaseRowInstallable(listing.rows[3]), false, '缺 SHA256SUMS.txt 现在是硬条件');
    assert.equal(T.releaseRowInstallable(listing.rows[4]), false, 'tag 不是 semver = 不可安装');
    // 渲染：四类行都在表里，且各自有可断言的标记；不可安装那格没有任何控件。
    const node = renderDialogOnly(controller).node;
    const rows = byClass(node, 'dshmu-update-version-row')
      .filter((row) => row.props['data-dshmu-origin'] === 'repo');
    assert.equal(rows.length, 5, '非安装行也照样列出来，不是静默消失');
    const rowsByTag = {};
    for (const row of rows) rowsByTag[row.props['data-dshmu-release-tag']] = row;
    assert.equal(rowsByTag['v0.2.13'].props['data-dshmu-release-installable'], 'true');
    assert.equal(rowsByTag['v0.2.13'].props['data-dshmu-status'], 'newer');
    assert.equal(rowsByTag['v0.2.13-rc.1'].props['data-dshmu-release-prerelease'], 'true');
    assert.equal(rowsByTag['v0.2.13-rc.1'].props['data-dshmu-release-installable'], 'true');
    assert.equal(rowsByTag['v0.2.11'].props['data-dshmu-release-installable'], 'false');
    assert.equal(rowsByTag['v0.2.11'].props['data-dshmu-status'], 'older');
    assert.equal(rowsByTag['not-a-version'].props['data-dshmu-release-reasons'], 'tag-name-not-semver,no-tgz-asset');
    assert.equal(rowsByTag['not-a-version'].props['data-dshmu-status'], 'unknown', '解析不出版本 = unknown');
    // 不可安装的那些行：这一格里没有 button，只有原因短句。
    for (const tag of ['v0.2.11', 'v0.2.10-sums-missing', 'not-a-version']) {
      const actionCell = rowsByTag[tag].children[3];
      assert.equal(byTag(actionCell, 'button').length, 0, tag + ' 不能有安装控件');
      assert.ok(byClass(actionCell, 'dshmu-release-blocked').length === 1, tag + ' 要有原因短句');
      // 文字格才允许换行；按钮那一格仍然是原来的窄列语义（四列布局一字未改）。
      assert.equal(actionCell.props.className, 'dshmu-update-action dshmu-update-action--text',
        tag + ' 用的是可换行的文字格');
      assert.ok(byClass(actionCell, 'dshmu-release-reasons').length === 1, tag + ' 原因单独成行');
    }
    const installCell = rowsByTag['v0.2.13'].children[3];
    assert.equal(installCell.props.className, 'dshmu-update-action', '可安装那一格保持原样');
    assert.ok(textOf(rowsByTag['v0.2.10-sums-missing']).includes('SHA256SUMS.txt'), '缺旁文件那句要说出来');
    // 可安装且更新的那一行确实有一个「安装」入口，且它指向 release-preview 通道。
    const install = byClass(rowsByTag['v0.2.13'].children[3], 'dshmu-update-install')[0];
    assert.equal(install.props['data-dshmu-install-channel'], 'release-preview');
    assert.equal(install.props['data-dshmu-install-target'], 'v0.2.13');
    assert.equal(install.props.disabled, false);
    // 预览版那一行也有入口，但状态格里带着软标签。
    const pre = byClass(rowsByTag['v0.2.13-rc.1'].children[3], 'dshmu-update-install')[0];
    assert.equal(pre.props.disabled, false);
    assert.ok(byClass(rowsByTag['v0.2.13-rc.1'].children[1], 'dshmu-release-soft').length === 1);
    // 一次点击 = 一笔请求：串行、不并发、不自动重试。
    assert.equal(fake.concurrentPeak(), 1, '一次只允许一笔在途');
    controller.dispose();
  });
});

await test('v0.2.13 pagination: next page only on an explicit Load more, bounded, honest when truncated', async () => {
  await withNavigator(['zh-CN'], async () => {
    const pages = { 1: releasesEnvelope({ repo: 'kliog/dsh-model-usage', page: 1, next: { page: 2 },
      pagination: 'link-validated', currentVersion: '0.2.12',
      rows: [releaseRowFixture('v0.2.13', { installable: true, newer: true })] }),
    2: releasesEnvelope({ repo: 'kliog/dsh-model-usage', page: 2, next: { page: 3 },
      pagination: 'link-validated', currentVersion: '0.2.12',
      rows: [releaseRowFixture('v0.2.12', { installable: true, newer: true })] }) };
    const fake = fakeRepoFace({ releases: (body) => pages[body.page || 1] });
    const controller = T.createLocalUpdateController(fake.face, { storage: fakeSourceStorage(), now: () => 1 });
    controller.open();
    await flush();
    controller.addSource('kliog/dsh-model-usage');
    await controller.runCheck();
    const listing = () => controller.getState().run.listings[0];
    assert.deepEqual(listing().loadedPages, [1]);
    assert.equal(listing().next, 2, 'Host 给了可验证的下一页');
    assert.equal(controller.canLoadMore('kliog/dsh-model-usage'), true);
    const afterRun = fake.log.length;
    await flush();
    await flush();
    assert.equal(fake.log.length, afterRun, '「加载更多」绝不自动点：等一会儿也没有第二笔');
    // 界面上有那一个按钮，并且带着整数页码。
    const node = renderDialogOnly(controller).node;
    const more = byClass(node, 'dshmu-release-load-more')[0];
    assert.ok(more, 'Host 给了下一页就必须有那一个按钮：' + JSON.stringify(
      controller.getState().run.listings.map((l) => [l.repo, l.next, l.rows.length])));
    assert.equal(more.props['data-dshmu-release-page'], '2');
    assert.equal(more.props['data-dshmu-release-value'], 'kliog/dsh-model-usage');
    more.props.onClick();
    await flush();
    await flush();
    assert.equal(fake.log.length, afterRun + 1, '一次点击一笔 POST');
    assert.deepEqual(JSON.parse(fake.log[afterRun].body), { repo: 'kliog/dsh-model-usage', page: 2 });
    assert.deepEqual(listing().loadedPages, [1, 2], '两页累加，旧行不清空');
    assert.equal(listing().rows.length, 2);
    // 上限那段要说清楚：Host 回显 limits.maxPages，界面报「已读 N / 上限 M」。
    assert.equal(listing().maxPages, 20);
    // Host 说 truncated 且没有下一页 → 界面必须说「不完整」，不能假装到底了。
    const stopped = fakeRepoFace({ metadata: metadataEnvelope({ currentVersion: '0.2.12' }),
      releases: releasesEnvelope({ repo: 'a/b',
      page: 1, next: null, truncated: true, pagination: 'link-invalid',
      rows: [releaseRowFixture('v0.2.13', { installable: true, newer: true })] }) });
    const stoppedController = T.createLocalUpdateController(stopped.face, { storage: fakeSourceStorage(), now: () => 1 });
    stoppedController.open();
    await flush();
    stoppedController.addSource('a/b');
    await stoppedController.runCheck();
    assert.equal(stoppedController.canLoadMore('a/b'), false, '没有可验证的下一页就没有续读');
    const stoppedNode = renderDialogOnly(stoppedController).node;
    assert.equal(byClass(stoppedNode, 'dshmu-release-load-more').length, 0);
    const endLine = byTag(stoppedNode, 'p').find((p) => p.props['data-dshmu-release-end'] !== undefined);
    assert.equal(endLine.props['data-dshmu-release-end'], 'incomplete');
    assert.ok(textOf(endLine).includes('不完整'), '必须说这份列表不完整');
    // 全部列完（link-absent 且没截断）才允许说「已全部列出」。
    const done = fakeRepoFace({ metadata: metadataEnvelope({ currentVersion: '0.2.12' }),
      releases: releasesEnvelope({ repo: 'a/b', next: null, pagination: 'link-absent',
      rows: [releaseRowFixture('v0.2.13', { installable: true, newer: true })] }) });
    const doneController = T.createLocalUpdateController(done.face, { storage: fakeSourceStorage(), now: () => 1 });
    doneController.open();
    await flush();
    doneController.addSource('a/b');
    await doneController.runCheck();
    const doneNode = renderDialogOnly(doneController).node;
    const doneEnd = byTag(doneNode, 'p').find((p) => p.props['data-dshmu-release-end'] !== undefined);
    assert.equal(doneEnd.props['data-dshmu-release-end'], 'complete');
    assert.ok(textOf(doneEnd).includes('全部列出'));
    stoppedController.dispose();
    doneController.dispose();
    controller.dispose();
  });
});

await test('v0.2.13 install for an eligible tag = one release-preview POST → native confirm → one RPC', async () => {
  await withNavigator(['zh-CN'], async () => {
    const remote = fakePluginRemote();
    const fake = fakeRepoFace({ hostRemote: undefined, metadata: metadataEnvelope({ currentVersion: '0.2.12' }) });
    const face = fake.face;
    face.remote = remote.remote;
    const controller = T.createLocalUpdateController(face, {
      storage: fakeSourceStorage({ initial: null }), now: () => 1, requestId: () => 'req-repo',
    });
    controller.open();
    await flush();
    controller.addSource('kliog/dsh-model-usage');
    await controller.runCheck();
    const node = renderDialogOnly(controller).node;
    const row = byClass(node, 'dshmu-update-version-row')
      .find((item) => item.props['data-dshmu-release-tag'] === 'v0.2.13');
    const install = byClass(row, 'dshmu-update-install')[0];
    const before = fake.log.length;
    install.props.onClick();
    await flush();
    await flush();
    assert.equal(fake.log.length, before + 1, '一次点击恰好一笔 POST');
    assert.equal(fake.log[before].url, T.REMOTE_RELEASE_PREVIEW_ENDPOINT);
    assert.deepEqual(JSON.parse(fake.log[before].body),
      { repo: 'kliog/dsh-model-usage', tag: 'v0.2.13' }, '提交的是 repo + tag 那一对');
    const state = controller.getState();
    assert.equal(state.phase, 'confirm');
    assert.equal(state.subdialog, 'confirm', '确认走的是既有的原生子弹窗');
    assert.equal(state.preview.origin, 'repo');
    assert.equal(state.preview.spec, 'file:/home/u/.dsh/model-usage/remote/local-dsh-model-usage-0.2.13-ab.tgz');
    assert.equal(remote.calls.install.length, 0, '确认之前一次安装 RPC 都没有');
    // 确认区里显示的是 Host 权威回执（含 repo@tag 身份），不是用户输入原文。
    const confirm = byClass(renderDialogOnly(controller).node, 'dshmu-update-confirm-dialog')[0];
    const previewBlock = byClass(confirm, 'dshmu-update-preview')[0];
    assert.equal(previewBlock.props['data-dshmu-origin'], 'repo');
    assert.equal(previewBlock.props['data-dshmu-repo-preview'], 'kliog/dsh-model-usage@v0.2.13');
    assert.ok(textOf(confirm).includes('0.2.13'));
    byTag(confirm, 'button').find((b) => textOf(b) === '确认更新').props.onClick();
    await flush();
    assert.equal(remote.calls.install.length, 1, '只有「确认更新」这一笔才是安装 RPC');
    assert.equal(remote.calls.install[0].spec, state.preview.spec);
    assert.deepEqual(remote.calls.install[0].options.expected, { name: '@local/dsh-model-usage', version: '0.2.13' });
    assert.equal(remote.calls.install[0].options.requestId, 'req-repo');
    assert.equal(remote.calls.install[0].options.enabled, true);
    controller.dispose();
  });
});

await test('v0.2.13 preview gate: a repo receipt that disagrees never reaches confirm or the RPC', async () => {
  await withNavigator(['zh-CN'], async () => {
    const remote = fakePluginRemote();
    const cases = [
      ['清单版本与 tag 不一致', repoPreviewFixture({ version: '9.9.9' })],
      ['spec 不是本机暂存件', repoPreviewFixture({ spec: 'https://github.com/a/b/releases/download/v0.2.13/x.tgz' })],
      ['回显的 tag 不是我提交的那一个', repoPreviewFixture({ source: { kind: 'repo', host: 'github.com', repo: 'kliog/dsh-model-usage', tag: 'v0.2.12', path: '/a/b/c' } })],
      ['回显的是另一个仓库', repoPreviewFixture({ source: { kind: 'repo', host: 'github.com', repo: 'evil/repo', tag: 'v0.2.13', path: '/evil/repo/x' } })],
      ['包名不是本包', repoPreviewFixture({ name: '@local/other' })],
    ];
    for (const [label, body] of cases) {
      const fake = fakeRepoFace({ preview: body, hostRemote: undefined,
        metadata: metadataEnvelope({ currentVersion: '0.2.12' }) });
      fake.face.remote = remote.remote;
      const controller = T.createLocalUpdateController(fake.face, { storage: fakeSourceStorage(), now: () => 1 });
      controller.open();
      await flush();
      controller.addSource('kliog/dsh-model-usage');
      await controller.runCheck();
      const before = fake.log.length;
      const ok = await controller.installRelease(controller.getState().run.listings[0].rows[0]);
      await flush();
      assert.equal(ok, false, label + '：必须被拒绝');
      assert.equal(fake.log.length, before + 1, label + '：只发那一笔 POST');
      const state = controller.getState();
      assert.equal(state.phase, 'editing', label + '：不进气确认态');
      assert.equal(state.subdialog, null, label + '：不开确认子弹窗');
      assert.equal(state.preview, null, label + '：没有任何 spec 进得了安装链路');
      assert.equal(remote.calls.install.length, 0, label + '：绝不影响已确认的 spec');
      controller.dispose();
    }
  });
});

await test('v0.2.13 repo failures have their own sentences and cost nothing extra', async () => {
  await withNavigator(['zh-CN'], async () => {
    const t = T.createTranslator(undefined);
    // 409 busy 与 503 rate-limited 是两件事，各有自己的短句。
    const info = T.repoListingFromInfo(T.parseReleasesEnvelope(releasesEnvelope(), 'kliog/dsh-model-usage'));
    assert.ok(info.rows.length > 0);
    const busyText = T.releaseFailureText({ code: 'busy' }, t);
    const rateText = T.releaseFailureText({ code: 'rate-limited', retryAfter: 42 }, t);
    const rateUnknown = T.releaseFailureText({ code: 'rate-limited', retryAfter: null }, t);
    assert.equal(busyText, T.DICTS.zh['update.releaseBusy']);
    assert.ok(rateText.includes('42'), '速率那句只渲染整数秒：' + rateText);
    assert.ok(!rateText.includes('nope'), 'Host 的 message 原文绝不进界面');
    assert.notEqual(rateText, rateUnknown);
    assert.notEqual(busyText, rateText, 'busy 与 rate-limited 不能共用一句');
    // 形状不合法的列表信封：整份丢掉，绝不半截渲染。
    for (const broken of [
      { ...releasesEnvelope(), source: { kind: 'repo', host: 'github.com', repo: 'kliog/dsh-model-usage' } },
      { ...releasesEnvelope(), releases: 'nope' },
      { ...releasesEnvelope(), currentVersion: 'x' },
      { ...releasesEnvelope(), truncated: 'yes' },
      { ...releasesEnvelope(), source: { kind: 'repo', host: 'api.github.com', repo: 'other/repo' } },
    ]) {
      assert.throws(() => T.parseReleasesEnvelope(broken, 'kliog/dsh-model-usage'), /releases-protocol/);
    }
    // 单行形状不对：只计数，被丢的原文绝不进 DOM；合法行仍然留下。
    const mixed = T.parseReleasesEnvelope({
      ...releasesEnvelope({ repo: 'a/b' }),
      releases: [releaseRowFixture('v0.2.13', { installable: true, newer: true }),
        { tag: 'ok-but-no-installable', version: '1.0.0' },
        { tag: 'bad\u0000tag', installable: false, prerelease: false, draft: false, reasons: [] },
        { tag: 'v1.0.0', installable: true, prerelease: false, draft: false, reasons: 'nope' }],
    }, 'a/b');
    assert.equal(mixed.rows.length, 2, '形状对的行留下');
    assert.equal(mixed.dropped, 2, '形状不对的行只计数');
    assert.equal(JSON.stringify(mixed).includes('bad'), false, '被丢的 tag 原文不进状态');
    // 没有下一页时的 next 只认整数：任何 URL 形态都被丢掉。
    assert.equal(T.parseReleaseNext({ page: 2 }, 1, 20), 2);
    assert.equal(T.parseReleaseNext({ page: '2' }, 1, 20), null);
    assert.equal(T.parseReleaseNext('https://api.github.com/x?page=2', 1, 20), null);
    assert.equal(T.parseReleaseNext({ page: 21 }, 1, 20), null, '越界页码不当作下一页');
    assert.equal(T.parseReleaseNext({ url: 'https://x.test/next', page: 2 }, 1, 20), 2, '只取 page 键');
    // Host 的 limits 被采纳：maxPages 越大，可见续读越早停。
    const withLimits = T.parseReleasesEnvelope(
      releasesEnvelope({ repo: 'a/b', maxPages: 3, next: { page: 4 } }), 'a/b');
    assert.equal(withLimits.maxPages, 3);
    assert.equal(withLimits.next, null, '超出 Host 声明的上限就没有下一页');
    assert.equal(withLimits.truncated, false);
  });
});

await test('v0.2.13 stale reads: a late listing never lands, and deleting a repo source drops its rows', async () => {
  await withNavigator(['zh-CN'], async () => {
    const slow = fakeRepoFace({ delayMs: 10, metadata: metadataEnvelope({ currentVersion: '0.2.12' }) });
    const controller = T.createLocalUpdateController(slow.face, { storage: fakeSourceStorage(), now: () => 1 });
    controller.open();
    await flush();
    controller.addSource('kliog/dsh-model-usage');
    const pending = controller.runCheck();
    // 在途时关掉弹窗：这轮结果迟到也不落地。
    controller.close();
    await pending;
    await flush();
    assert.equal(controller.getState().run.status, 'idle', '关窗之后这轮检查的结果被丢弃');
    assert.equal(controller.getState().run.listings.length, 0);
    // 重新打开并跑完，再删掉那条来源：它的行与失败一起精确消失。
    controller.open();
    await flush();
    await controller.runCheck();
    assert.equal(controller.getState().run.listings.length, 1);
    const rowsBefore = controller.getState().run.listings[0].rows.length;
    assert.ok(rowsBefore > 0);
    controller.addSource('/tmp/artifacts');
    assert.equal(controller.getState().run.listings.length, 1, '加一条目录来源不影响已有的列表');
    controller.removeSource(0);
    assert.equal(controller.getState().run.listings.length, 0, '删掉那条仓库来源 = 它的多页列表一起消失');
    const node = renderDialogOnly(controller).node;
    assert.equal(byClass(node, 'dshmu-update-version-row')
      .filter((row) => row.props['data-dshmu-origin'] === 'repo').length, 0, '界面上也没有残留');
    controller.dispose();
  });
});

await test('v0.2.11 edit flow: saving a new value drops that source rows and keeps the rest', async () => {
  const face = makeRunFace({
    versions: (dir) => versionsEnvelope({
      versions: [versionRow('0.3.0', { path: dir + '/local-dsh-model-usage-0.3.0.tgz' })],
    }),
  });
  const controller = T.createLocalUpdateController(face.face, {
    storage: fakeSourceStorage(), now: () => 1,
  });
  controller.addSource('/tmp/a');
  controller.addSource('/tmp/b');
  controller.open();
  await flush();
  await controller.runCheck();
  assert.equal(controller.getState().run.results.length, 2);
  controller.openSources();
  controller.startEditSource(0);
  assert.equal(controller.getState().editingSource, 0);
  const view = renderDialogOnly(controller);
  const manager = byClass(view.node, 'dshmu-source-manager')[0];
  assert.ok(manager, '来源管理子弹窗叠在上面');
  const row = byClass(manager, 'dshmu-source-row')[0];
  assert.equal(byTag(row, 'input').length, 1, '编辑态就地变成输入框');
  assert.equal(byTag(row, 'input')[0].props.value, '/tmp/a');
  assert.equal(row.props['data-dshmu-source-kind'], 'dir', '编辑不改这一行的种类标记');
  assert.equal(byClass(row, 'dshmu-source-edit').length, 0, '编辑态没有第二个编辑入口');
  controller.cancelEditSource();
  assert.equal(controller.getState().editingSource, null);
  assert.equal(controller.updateSource(0, '/tmp/c'), null);
  const run = controller.getState().run;
  assert.deepEqual(run.results.map((entry) => entry.sourceValue), ['/tmp/b'], '/tmp/a 的两行一起作废');
  assert.equal(run.candidates, 1);
  assert.deepEqual(controller.getState().sources.items, ['/tmp/c', '/tmp/b']);
  // 新值没有被自动检查。
  assert.equal(face.stats.calls.filter((call) => call.value === '/tmp/c').length, 0,
    '编辑不会顺手重跑检查');
  controller.dispose();
});

await test('v0.2.11 dictionary completeness: every t(key) in the shipped source exists in zh and en, sets equal', async () => {
  const zh = T.DICTS.zh;
  const en = T.DICTS.en;
  // 动态拼出来的前缀（以 . 结尾）单独靠下面的显式清单钉住，不参与整体比对。
  const referenced = [...new Set([...source.matchAll(/\bt\(\s*'(update\.[A-Za-z0-9]+|[a-z]+\.[A-Za-z0-9.]+)'/g)]
    .map((m) => m[1]).filter((key) => !key.endsWith('.')))];
  assert.ok(referenced.length > 120, '扫到了足够多的键：' + referenced.length);
  const missingZh = referenced.filter((key) => typeof zh[key] !== 'string' || zh[key].trim() === '');
  const missingEn = referenced.filter((key) => typeof en[key] !== 'string' || en[key].trim() === '');
  // 动态拼出来的键（suggestOrigin.* / tab.* / chart.unit*）单独钉住。
  for (const key of ['update.suggestOrigin.config', 'update.suggestOrigin.env', 'update.suggestOrigin.workspace',
    'update.runKindDir', 'update.runKindArchive', 'update.runKindRemote', 'update.sourceKindDir',
    'update.sourceKindArchive', 'update.sourceKindRemote', 'update.rowOriginDir', 'update.rowOriginLocal',
    'update.rowOriginRemote', 'update.emptyNoSources', 'update.emptyAwaitCheck', 'update.rowsCount',
    'update.metadataUnavailable', 'update.listFailedDirRequired', 'update.listFailedDirInvalid',
    'update.listFailedDirNotAllowed', 'update.listFailedDirUnavailable', 'update.listFailedDisabled',
    'update.sourceErrorNotFound', 'update.sourceEdit', 'update.sourceEditSave', 'update.sourceEditCancel',
    'update.sourceEditAria', 'update.sourceKindRepo', 'update.rowOriginRepo', 'update.runKindRepo',
    'update.browseTitle', 'update.browseList', 'update.browseChoose', 'update.browseCancel',
    'update.releaseBusy', 'update.releaseRateUnknown', 'update.reasonSumsMissing']) {
    assert.ok(typeof zh[key] === 'string' && zh[key].trim() !== '', 'zh 缺 ' + key);
    assert.ok(typeof en[key] === 'string' && en[key].trim() !== '', 'en 缺 ' + key);
  }
  assert.deepEqual(missingZh, [], 'zh 缺键：' + missingZh.join(','));
  assert.deepEqual(missingEn, [], 'en 缺键：' + missingEn.join(','));
  const paramsOf = (text) => [...String(text).matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort().join(',');
  for (const key of referenced) {
    assert.equal(paramsOf(zh[key]), paramsOf(en[key]), '槽位不一致：' + key);
  }
  // 已下线的键不许回来（重复检查与说明块的痕迹）。
  for (const dead of ['update.checkLatest', 'update.checkError', 'update.checkFailedNetwork',
    'update.checkIdleLabel', 'update.checkNoInstall', 'update.versionsReload', 'update.versionsIdle',
    'update.versionsLoading', 'update.versionsNoSource', 'update.dialogDesc', 'update.listNote',
    'update.runNoInstall', 'update.runListingFailed', 'update.rowOriginListing', 'update.runMerged',
    'update.sourcesButtonTip', 'update.checkTip', 'update.rootLabel', 'update.rootUnknown',
    'update.sourceLocalLabel', 'update.sourceCustomLabel', 'update.sourceGroupAria',
    'update.githubLabel', 'update.githubPlanned', 'update.githubDisabledTip']) {
    assert.equal(zh[dead], undefined, 'zh 仍有已删除键 ' + dead);
    assert.equal(en[dead], undefined, 'en 仍有已删除键 ' + dead);
  }
  assert.deepEqual(Object.keys(zh).sort(), Object.keys(en).sort(), 'zh/en 键集合完全对称');
});

/* ---------------- 0.2.11 公开候选：来源口径与边界文案 ---------------- */

await test('v0.2.11 public tree: a host .tar.gz is no channel, a remote .tar.gz still is', async () => {
  // 本机归档行只认严格布局的 .tgz（Host ARTIFACT_FILE_PATTERN 同口径）。
  assert.equal(T.classifyUpdateSource('/tmp/x.tgz').kind, 'archive');
  assert.equal(T.classifyUpdateSource('/tmp/x.tgz#npm').kind, 'archive', 'npm 的 #fragment 尾巴照收');
  assert.equal(T.classifyUpdateSource(LOCAL_ARCHIVE_10).kind, 'archive');
  for (const dead of ['/tmp/x.tar.gz', '/tmp/x.TAR.GZ', '/tmp/dir/pkg.tar.gz']) {
    const info = T.classifyUpdateSource(dead);
    assert.equal(info.kind, 'invalid', dead + ' 既不是目录也不是可预览的归档，绝不出门');
  }
  // 目录通道不受影响，也不会顺手把 .tar.gz 当目录去列（那是另一条死路）。
  assert.equal(T.classifyUpdateSource('/tmp/artifacts').kind, 'dir');
  assert.equal(T.classifyUpdateSource('/tmp/x.tar.gz').kind, 'invalid');
  // 远程行为保持不变：.tgz 与 .tar.gz 两种拼写都仍然只是 https 来源，由 Host 判定。
  for (const url of [
    'https://github.com/owner/repo/releases/download/v1/pkg.tar.gz',
    REMOTE_ARCHIVE_12,
    'https://objects.example.com/a/b/xsl.tgz',
  ]) {
    const info = T.classifyUpdateSource(url);
    assert.equal(info.kind, 'remote', '远程拼写不因本机收紧而改变：' + url);
    assert.equal(info.url, url);
  }
  // 存储层同一口径：旧版本存下的 .tar.gz 行被丢弃并计数，绝不静默变成目录行。
  const decoded = T.decodeSourceStore(JSON.stringify({
    version: T.SOURCE_STORE_VERSION,
    items: [LOCAL_ARCHIVE_10, '/tmp/legacy/local-dsh-model-usage-0.2.9.tar.gz'],
  }));
  assert.deepEqual(decoded.items, [LOCAL_ARCHIVE_10]);
  assert.equal(decoded.dropped, 1, '不合规的旧行只计数，不进列表');
});

await test('v0.2.11 public tree: source copy never advertises a .tar.gz as previewable', async () => {
  const zh = T.DICTS.zh;
  const en = T.DICTS.en;
  const localKeys = [
    'update.sourceHint', 'update.sourceHintRepo', 'update.sourceErrorInvalid',
    'update.previewInvalidAddress', 'update.hint', 'update.pathLabel',
  ];
  for (const key of localKeys) {
    for (const [lang, dict] of [['zh', zh], ['en', en]]) {
      const text = dict[key];
      assert.equal(typeof text, 'string', key + ' 缺词典');
      assert.ok(/tgz/i.test(text), key + ' 必须说出 .tgz');
      assert.ok(!/\.tgz\s*\/\s*\.tar\.gz/.test(text), key + '(' + lang + ') 仍在兜售 .tar.gz');
      // 提到 .tar.gz 的地方只能是否定式说明（不在严格布局里 / 不会被预览），
      // 或者明确挂在远程子句上 —— 远程一侧仍然承认两种拼写。
      if (text.includes('.tar.gz')) {
        const qualified = /不|never|not among|outside|invalid|不会被|不在/i.test(text)
          || /远程|remote|https/i.test(text);
        assert.ok(qualified, key + '(' + lang + ') 的 .tar.gz 提法既没说会被拒，也没说是远程');
      }
    }
  }
  // 远程一侧不变：仍然承认两种拼写。
  assert.ok(/\.tgz\s*\/\s*\.tar\.gz|\.tgz 或 \.tar\.gz|\.tgz or \.tar\.gz/.test(zh['update.sourceHint']));
  assert.ok(/\.tgz\s*\/\s*\.tar\.gz|\.tgz or \.tar\.gz/.test(en['update.sourceHint']));
});

await test('v0.2.11 boundary refusals have their own sentences, per channel', async () => withNavigator(['zh-CN'], async () => {
  const t = T.createTranslator(undefined);
  const zh = T.DICTS.zh;
  const en = T.DICTS.en;
  for (const key of ['update.previewDirUnavailable', 'update.previewDigestMismatch']) {
    assert.equal(typeof zh[key], 'string', key + ' 缺 zh');
    assert.equal(typeof en[key], 'string', key + ' 缺 en');
    // 这些短句没有占位符：不填参数也不会漏出花括号。
    assert.ok(!/[{}]/.test(zh[key]) && !/[{}]/.test(en[key]), key + ' 含未替换占位符');
  }
  const failure = (kind, code) => ({ index: 1, kind, code, sourceValue: '/tmp/x' });
  // 归档通道上的 dir-unavailable 说的是产物根，绝不借用列表那句，也不回显原始码。
  const archiveDirUnavailable = T.runFailureText(failure('archive', 'dir-unavailable'), t);
  assert.equal(archiveDirUnavailable, zh['update.previewDirUnavailable']);
  assert.ok(!archiveDirUnavailable.includes('dir-unavailable'), '原始错误码不进 DOM');
  assert.notEqual(archiveDirUnavailable, zh['update.listFailedDirUnavailable']);
  // 目录通道仍然走列表文案。
  assert.equal(T.runFailureText(failure('dir', 'dir-unavailable'), t), zh['update.listFailedDirUnavailable']);
  assert.equal(T.runFailureText(failure('dir', 'dir-not-allowed'), t), zh['update.listFailedDirNotAllowed']);
  assert.equal(T.runFailureText(failure('dir', 'versions-failed'), t), zh['update.listFailedServer']);
  // 摘要不一致：远程说「下载内容」，本机/未知说通用短句；两条都不是原始码。
  assert.equal(T.runFailureText(failure('remote', 'digest-mismatch'), t), zh['update.previewRemoteDigest']);
  assert.equal(T.runFailureText(failure('archive', 'digest-mismatch'), t), zh['update.previewDigestMismatch']);
  assert.equal(T.updateErrorText({ code: 'digest-mismatch' }, t), zh['update.previewDigestMismatch']);
  assert.ok(!zh['update.previewDigestMismatch'].includes('下载'), '通用短句不能声称发生过下载');
  assert.ok(en['update.previewDigestMismatch'].toLowerCase().includes('sha-256'));
  // 边界自己的两条码依旧各自成句，且绝不如实地把原始码印出来。
  for (const code of ['path-not-allowed', 'sums-missing', 'dir-unavailable', 'digest-mismatch']) {
    const text = T.updateErrorText({ code }, t);
    assert.ok(!text.includes(code), code + ' 未被映射');
    assert.ok(text.length > 0);
  }
}));

await test('v0.2.11 shipped UI copy names no private workspace skill or agent', async () => {
  const privateName = new RegExp('dsh-' + 'plugin-' + '|usage0\\d+-', 'i');
  for (const [lang, dict] of [['zh', T.DICTS.zh], ['en', T.DICTS.en]]) {
    for (const [key, value] of Object.entries(dict)) {
      assert.ok(!privateName.test(String(value)), key + '(' + lang + ') 泄露了本地技能/agent 名');
    }
  }
  // 回滚说明保留官方顺序，但不再指向某个私有技能；键名同步改掉。
  const zh = T.DICTS.zh;
  const en = T.DICTS.en;
  assert.equal(zh['update.rollbackSkill'], undefined);
  assert.equal(en['update.rollbackSkill'], undefined);
  for (const [lang, dict] of [['zh', zh], ['en', en]]) {
    assert.ok(/remove|移除|先/.test(dict['update.rollbackBody']), 'rollbackBody(' + lang + ')');
    assert.ok(/install|安装/.test(dict['update.rollbackBody']), 'rollbackBody(' + lang + ')');
    assert.ok(dict['update.rollbackFlow'].length > 0);
    assert.ok(!/技能|skill/i.test(dict['update.rollbackFlow']), 'rollbackFlow(' + lang + ') 仍指向某个技能');
  }
});

await test('v0.2.13 copy distinctness: one code two meanings, three "too large", two 502s, honest caps', async () => {
  const zh = T.DICTS.zh;
  const en = T.DICTS.en;
  const t = T.createTranslator(undefined);
  // §E.1 同一个 code 在列表是标签、在预览是 400 拒绝：两句必须不同。
  assert.notEqual(zh['update.reasonTagNameNotSemver'], zh['update.releaseTagNameNotComparable']);
  assert.notEqual(en['update.reasonTagNameNotSemver'], en['update.releaseTagNameNotComparable']);
  assert.ok(zh['update.releaseTagNameNotComparable'].includes('没有进行预览'), '拒绝那侧要说没做预览');
  assert.equal(T.RELEASES_ERROR_KEYS['tag-name-not-semver'], 'update.releaseTagNameNotComparable');
  assert.equal(T.RELEASE_REASON_KEYS['tag-name-not-semver'], 'update.reasonTagNameNotSemver');
  // §E.2 三种「太大」互不共用。
  const tooLarge = ['update.releasesFailedTooLarge', 'update.releaseSumsTooLarge', 'update.releaseBodyTooLarge'];
  assert.equal(new Set(tooLarge.map((k) => zh[k])).size, 3, 'zh 三种太大必须三句');
  assert.equal(new Set(tooLarge.map((k) => en[k])).size, 3, 'en 同上');
  assert.equal(T.RELEASES_ERROR_KEYS['releases-too-large'], 'update.releasesFailedTooLarge');
  assert.equal(T.RELEASES_ERROR_KEYS['sums-too-large'], 'update.releaseSumsTooLarge');
  assert.equal(T.RELEASES_ERROR_KEYS['too-large'], 'update.releaseBodyTooLarge');
  // 两种 502：答了但失败 / 根本连不上，再加重定向那条，三句各走各的。
  const two502 = ['update.releaseUpstreamError', 'update.releaseUnreachable', 'update.releaseUpstreamRedirect'];
  assert.equal(new Set(two502.map((k) => zh[k])).size, 3);
  assert.equal(new Set(two502.map((k) => en[k])).size, 3);
  // busy 与 rate-limited 不共句；速率那句只渲染整数秒，绝不渲染 0 或空倒计时。
  const busy = T.releaseFailureText({ code: 'busy' }, t);
  const withSeconds = T.releaseFailureText({ code: 'rate-limited', retryAfter: 30, resetAt: '2026-12-01T16:00:00Z' }, t);
  const noCountdown = T.releaseFailureText({ code: 'rate-limited', retryAfter: null, resetAt: null }, t);
  assert.notEqual(busy, withSeconds);
  assert.notEqual(withSeconds, noCountdown);
  assert.ok(withSeconds.includes('30'), '倒计时要出现在句子里：' + withSeconds);
  assert.ok(withSeconds.includes('2026-12-01T16:00:00Z'), 'resetAt 有值时带上恢复时刻');
  assert.ok(!withSeconds.includes('（配额在  恢复）'), '不留空的插值位');
  assert.ok(!noCountdown.includes('0 秒') && !noCountdown.includes('{'), '拿不到倒计时就说稍后再试：' + noCountdown);
  // 速率两条都不得声称「读了全部」，也不得把 message 原文带出来。
  assert.ok(zh['update.releaseRateLimited'].includes('没有下载任何发行版资产'), '速率那句要说不下载资产');
  // repo-not-allowed 不能笼统说成「一个请求都没发」：重定向那一跳此前是发生过的。
  assert.ok(zh['update.releasesFailedRepoNotAllowed'].includes('重定向'), '允许清单那句要分两种情形');
  assert.ok(en['update.releasesFailedRepoNotAllowed'].includes('mid-chain'), 'en same');
  // 到头/被截两种「不完整」都不能被说成全部列出。
  const complete = zh['update.releaseComplete'];
  for (const key of ['update.releaseCeiling', 'update.releaseNoNext']) {
    assert.notEqual(zh[key], complete);
    assert.equal(zh[key].includes('全部列出'), false, key + ' 不得说全部列出');
    assert.equal(en[key].toLowerCase().includes('every published'), false, key + ' must not claim completeness');
  }
  // 上限那句必须报出页码与上界两个数（Host 声明的 limits.maxPages）。
  assert.match(zh['update.releaseCeiling'], /\{page\}.*\{max\}/, '上限那句带两个数');
});

/* ---------------- 汇总 ---------------- */

console.log('');
if (failures.length > 0) {
  console.log(`${failures.length}/${count} checks FAILED:`);
  for (const name of failures) console.log('  -', name);
  process.exitCode = 1;
} else {
  console.log(`all ${count} checks passed`);
}
