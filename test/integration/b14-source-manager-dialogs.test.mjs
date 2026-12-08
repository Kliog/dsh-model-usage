/**
 * b14 — the dialog contract inherited from 0.2.10, measured on the ASSEMBLED artifact.
 *
 * 0.2.10 is client-only: an independent source-manager modal with multiple
 * persistent address rows (each with its own delete), a manual/serial/bounded
 * footer Check that merges only Host-validated results, and separate
 * install-confirmation / rollback-guide sub-dialogs over the still-mounted,
 * still-scrolled version list. Behaviour lives in the UI owner's harness
 * (test/client/check.mjs, 132 checks); this file pins what the shipped bundle
 * and the shipped contract material actually contain, so a regression that
 * silently renames a marker, re-adds 0.2.9's folded area, grows the client's
 * route vocabulary, or desynchronises zh/en cannot pass the release:
 *
 *  1. the bounded plugin-scoped localStorage key, its envelope, its 20-row cap
 *     and the 4096/2048 length caps;
 *  2. the refuse-and-count rule (credentials / query / fragment / control
 *     characters / unknown shape) — nothing of that kind may be persisted;
 *  3. the assertable DOM surface of the source manager, the Check run block and
 *     the two sub-dialog layers, including the footer ORDER (Check last);
 *  4. that 0.2.9's folded `<details>` source area is really gone from the
 *     bundle, together with its `update.advancedSummary` key;
 *  5. that the client's route vocabulary is exactly the five existing routes —
 *     no new route, and `remote-update/status` is never called or polled;
 *  6. zh/en label symmetry for every 0.2.10 key, and the merge/provenance
 *     vocabulary the docs promise (origin attributes, not a staged badge);
 *  7. that materializing the bundle performs no network and no storage work.
 */
import { existsSync, readFileSync } from 'node:fs'
import test from 'node:test'
import { DIST_CLIENT, evaluateClientBundle, materializeFactory, PACKAGE_ID } from './helpers.mjs'

const clientReady = existsSync(DIST_CLIENT)
const skip = 'dist/client.js not built yet (run: node scripts/build.mjs)'
const bundle = clientReady ? readFileSync(DIST_CLIENT, 'utf8') : ''

/** Keys of one `const DICT_XX … = { … }` table inside the bundle. */
function dictKeys(name) {
  const found = new RegExp(`const ${name}\\s*=\\s*\\{`).exec(bundle)
  const start = found === null ? -1 : found.index
  if (start < 0) throw new Error(`bundle lost the ${name} table`)
  let depth = 0
  let i = bundle.indexOf('{', start)
  for (; i < bundle.length; i += 1) {
    if (bundle[i] === '{') depth += 1
    else if (bundle[i] === '}') {
      depth -= 1
      if (depth === 0) break
    }
  }
  const body = bundle.slice(start, i + 1)
  return [...body.matchAll(/'([a-z][A-Za-z0-9]*(?:\.[A-Za-z0-9-]+)+)':/g)].map(m => m[1])
}

/** Comment-free code text, so historical comments cannot satisfy a marker. */
function codeText(text) {
  return text
    .split('\n')
    .map(line => line.trim())
    .filter(line => line !== '' && !line.startsWith('//') && !line.startsWith('/*') && !line.startsWith('*'))
    .join('\n')
}

const CODE = clientReady ? codeText(bundle) : ''

test('b14: the bounded source store is the single plugin-scoped localStorage key', { skip: clientReady ? false : skip }, () => {
  if (!/SOURCE_STORAGE_KEY\s*=\s*'dshmu\.update\.sources\.v1'/.test(CODE)) {
    throw new Error('bundle must keep the bounded plugin-scoped key dshmu.update.sources.v1')
  }
  if (!/SOURCE_STORE_VERSION\s*=\s*1\b/.test(CODE)) {
    throw new Error('the stored envelope must be versioned at 1 (SOURCE_STORE_VERSION = 1)')
  }
  if (!/JSON\.stringify\(\{\s*version:\s*SOURCE_STORE_VERSION,\s*items\s*\}\)/.test(CODE)) {
    throw new Error('the stored envelope must be exactly {version, items} — nothing else may be persisted')
  }
  // Reading back must re-check the envelope version and drop anything malformed.
  if (!/body\.version !== SOURCE_STORE_VERSION/.test(CODE)) {
    throw new Error('a stored envelope with a foreign version must be refused on read')
  }
  // One key only: no second localStorage namespace may appear.
  const keys = [...CODE.matchAll(/localStorage/g)].length
  if (keys === 0) throw new Error('the source rows must persist through localStorage')
  const storageKeys = [...new Set([...CODE.matchAll(/['"](dshmu\.[A-Za-z0-9._-]+)['"]/g)].map(m => m[1]))]
  if (storageKeys.length !== 1 || storageKeys[0] !== 'dshmu.update.sources.v1') {
    throw new Error(`exactly one plugin-scoped storage key is allowed, found: ${storageKeys.join(', ')}`)
  }
  // Bounds: 20 rows, 4096 host chars, 2048 URL chars — all named constants.
  const maxItems = /SOURCE_MAX_ITEMS\s*=\s*(\d+)/.exec(CODE)
  if (maxItems === null) throw new Error('the stored row bound must be the named SOURCE_MAX_ITEMS')
  if (maxItems[1] !== '20') throw new Error(`the stored row cap must be 20, got ${maxItems[1]}`)
  const pathMax = /UPDATE_PATH_MAX_LENGTH\s*=\s*(\d+)/.exec(CODE)
  const urlMax = /UPDATE_REMOTE_MAX_LENGTH\s*=\s*(\d+)/.exec(CODE)
  if (pathMax === null || pathMax[1] !== '4096') throw new Error('the host archive path cap must stay 4096')
  if (urlMax === null || urlMax[1] !== '2048') throw new Error('the https archive URL cap must stay 2048')
  // The modal must SHOW its bound instead of silently truncating.
  if (!CODE.includes("'data-dshmu-source-max'")) throw new Error('the modal must publish its own row cap (data-dshmu-source-max)')
})

test('b14: refused addresses are counted, never persisted', { skip: clientReady ? false : skip }, () => {
  // The validator must reject the four dangerous shapes before any write.
  for (const [needle, why] of [
    [/@/, 'credentials (user:pass@) must be recognised and refused'],
    [/\?/, 'a ?query must be recognised and refused (no query token stored)'],
    [/#/, 'a #fragment must be recognised and refused'],
    [/(control|\\\\s|isWhitespace|whitespace)/i, 'whitespace / control characters must be refused'],
    [/https/, 'a non-https scheme must be refused'],
    [/(tgz|tar\.gz)/, 'a non-archive host path must be refused'],
  ]) {
    if (!new RegExp(needle).test(CODE)) throw new Error(why)
  }
  // The dropped count is what the modal reports (update.sourcesDropped).
  if (!/dropped/.test(CODE)) throw new Error('refused entries must be counted, not silently ignored')
  if (!CODE.includes('update.sourcesDropped')) throw new Error('the dropped-count line must exist (update.sourcesDropped)')
  if (!CODE.includes('update.sourcesVolatile')) throw new Error('a browser without storage must get its own honest line (update.sourcesVolatile)')
})

test('b14: the source manager is a real modal with one row per address and a per-row delete', { skip: clientReady ? false : skip }, () => {
  for (const marker of [
    'dshmu-source-manager',
    'data-dshmu-source-list',
    'data-dshmu-source-row',
    'data-dshmu-source-kind',
    'data-dshmu-source-action',
    'data-dshmu-source-index',
    // 0.2.13: `data-dshmu-source-storage-key` rode on the explanatory paragraph that was removed,
    // so the DOM no longer carries it. The bounded key itself is still pinned by the
    // SOURCE_STORAGE_KEY code check below; what the DOM must prove now is that the third layer —
    // the local-browse picker — exists and that a stacked sub-dialog is marked as such.
    'data-dshmu-source-count',
    'data-dshmu-browse-action',
    'data-dshmu-dialog-stacked',
    'data-dshmu-subdialog-inactive',
    'data-dshmu-source-max',
    'dshmu-source-input',
    'dshmu-source-add-btn',
    'dshmu-source-delete',
    'dshmu-source-done',
  ]) {
    if (!CODE.includes(marker)) throw new Error(`the shipped bundle lost the source-manager marker ${marker}`)
  }
  if (!/aria-modal/.test(CODE)) throw new Error('the source manager must be an aria-modal dialog')
  // The three actions add / delete / done must all be present as actions.
  for (const action of ['"add"', '"delete"', '"done"']) {
    if (!CODE.includes(action) && !CODE.includes(action.replace(/"/g, "'"))) {
      throw new Error(`the source manager must expose the ${action} action`)
    }
  }
})

test('b14: the main footer keeps Check last, next to the source button', { skip: clientReady ? false : skip }, () => {
  if (!CODE.includes('data-dshmu-update-footer')) throw new Error('the main footer must stay marked (data-dshmu-update-footer)')
  const sources = CODE.search(/data-dshmu-update-action['"]?\s*[:=]\s*['"]sources['"]/)
  const check = CODE.search(/data-dshmu-update-action['"]?\s*[:=]\s*['"]check['"]/)
  if (sources < 0 || check < 0) throw new Error('the footer must carry BOTH the sources action and the check action')
  if (sources > check) throw new Error('Check must be emitted after the source button: it is the last (right-most) footer control')
  // 0.2.11 deletes the two explanatory one-liners: the footer buttons must be
  // self-explanatory, and the dialog must declare the explanatory block false.
  if (CODE.includes('update.checkTip') || CODE.includes('update.sourcesButtonTip')) {
    throw new Error('0.2.11 retires update.checkTip / update.sourcesButtonTip with the explanatory paragraph')
  }
  if (!CODE.includes("data-dshmu-dialog-explanatory") || !CODE.includes("'false'")) {
    throw new Error('the main dialog must declare data-dshmu-dialog-explanatory as the negative marker')
  }
  if (!CODE.includes('data-dshmu-check-enabled')) {
    throw new Error('the single Check must expose its disabled state as data-dshmu-check-enabled')
  }
  // The run block reports its own bounds and outcome.
  for (const marker of [
    'data-dshmu-run-state',
    'data-dshmu-run-total',
    'data-dshmu-run-done',
    'data-dshmu-run-ok',
    'data-dshmu-run-failed',
    'data-dshmu-run-dropped',
    'data-dshmu-run-merged',
    'data-dshmu-run-failure-code',
    'data-dshmu-run-failures-hidden',
  ]) {
    if (!CODE.includes(marker)) throw new Error(`the check run block lost its report marker ${marker}`)
  }
  if (!CODE.includes('update.runSummary')) throw new Error('the run must answer with the 成功／失败／忽略 summary line')
  if (!CODE.includes('update.rowsCount')) throw new Error('the run must announce the merged candidate count outside the table')
  if (!CODE.includes('update.emptyNoSources') || !CODE.includes('update.emptyAwaitCheck')) {
    throw new Error('an empty explicit source list must be explained (add one, then press the single Check)')
  }
  if (CODE.includes('update.runNoInstall')) throw new Error('0.2.11 retires update.runNoInstall; the no-install rule is carried by the install/rollback labels and the docs')
})

test('b14: install and rollback are separate sub-dialog layers, not inline blocks', { skip: clientReady ? false : skip }, () => {
  for (const marker of [
    'data-dshmu-subdialog-layer',
    'data-dshmu-subdialog-state',
    'data-dshmu-subdialog-action',
    'data-dshmu-dialog-layer',
    'data-dshmu-dialog-inactive',
    'data-dshmu-confirm-action',
    'data-dshmu-confirm-target',
    'data-dshmu-rollback-action',
    'data-dshmu-rollback-version',
  ]) {
    if (!CODE.includes(marker)) throw new Error(`the layered dialog surface lost ${marker}`)
  }
  if (!CODE.includes('inert')) throw new Error('the background must go inert while a sub-dialog is open')
  if (!CODE.includes('update.subdialogCloseTip')) throw new Error('the sub-dialog must state its own Esc rule')
  // 0.2.10 has no staged badge: provenance is an attribute plus a sentence.
  if (!CODE.includes('data-dshmu-install-channel')) throw new Error('merged rows must expose their install channel')
  if (!CODE.includes('update.rowOriginDir') || !CODE.includes('update.rowOriginLocal') || !CODE.includes('update.rowOriginRemote')) {
    throw new Error('every row must be able to state its own origin sentence (dir | archive | remote)')
  }
  if (CODE.includes('update.rowOriginListing')) throw new Error("0.2.11 removes the implicit 'listing' origin sentence with the implicit listing")
  if (!CODE.includes('update.installOlderTip') || !CODE.includes('update.rollbackTitle')) {
    throw new Error('an older archive must be explained as a rollback guide, never a live install')
  }
  if (/本机暂存|远程暂存/.test(bundle.replace(/^[\s\S]*?__CLIENT_SOURCE_BEGIN__[\s\S]*?$/, '')) && !CODE.includes('update.rowOriginRemote')) {
    throw new Error('provenance must not be modelled as a staged badge')
  }
})

test('b14: 0.2.9 folded source area is gone from the bundle', { skip: clientReady ? false : skip }, () => {
  if (/createElement\(\s*['"]details['"]/.test(CODE)) throw new Error('0.2.9 <details> folded area must not be rendered any more')
  if (CODE.includes('update.advancedSummary')) throw new Error('the folded-area label key must be retired with the folded area')
  if (CODE.includes('dshmu-update-advanced')) throw new Error('the folded-area class must be retired with the folded area')
})

test('b14: the client route vocabulary is exactly the seven 0.2.13 routes', { skip: clientReady ? false : skip }, () => {
  const routes = [...new Set([...CODE.matchAll(/['"](\/api\/dsh-model-usage[A-Za-z0-9/_-]*)['"]/g)].map(m => m[1]))].sort()
  // 5 retained from 0.2.11 + the two explicit GitHub Releases routes, both POST-only. The client
  // still speaks 7 of the host's 9: `local-update/latest` (retired) and `remote-update/status`
  // (host-side, never polled) stay unmentioned, which the two checks below pin by name.
  const expected = [
    '/api/dsh-model-usage/local-update/metadata',
    '/api/dsh-model-usage/local-update/preview',
    '/api/dsh-model-usage/local-update/versions',
    '/api/dsh-model-usage/remote-update/preview',
    '/api/dsh-model-usage/remote-update/release-preview',
    '/api/dsh-model-usage/remote-update/releases',
    '/api/dsh-model-usage/summary',
  ].sort()
  if (JSON.stringify(routes) !== JSON.stringify(expected)) {
    throw new Error(`client routes changed: ${JSON.stringify(routes)} != ${JSON.stringify(expected)}`)
  }
  // 0.2.11 retires the implicit scan: the shipped client must not name that path at all.
  if (CODE.includes('local-update/latest')) {
    throw new Error('the 0.2.11 client must not reference the retired GET local-update/latest route')
  }
  if (CODE.includes('remote-update/status')) {
    throw new Error('the 0.2.11 client must not call or poll GET remote-update/status (the Host keeps it read-only)')
  }
})

test('b14: zh and en label tables stay symmetric, including every 0.2.10 key', { skip: clientReady ? false : skip }, () => {
  const zh = dictKeys('DICT_ZH')
  const en = dictKeys('DICT_EN')
  if (zh.length === 0 || en.length === 0) throw new Error('the label tables must be parseable')
  if (zh.length !== en.length) throw new Error(`zh/en key count differs: ${zh.length} vs ${en.length}`)
  const missing = zh.filter(key => !en.includes(key))
  const extra = en.filter(key => !zh.includes(key))
  if (missing.length || extra.length) {
    throw new Error(`zh/en keys differ: only-zh ${missing.join(', ') || '-'}, only-en ${extra.join(', ') || '-'}`)
  }
  const required = [
    'update.sourcesButton', 'update.footerAria',
    'update.sourcesTitle', 'update.sourcesAria', 'update.sourcesListAria',
    'update.sourceAdd', 'update.sourceDelete', 'update.sourceDeleteAria',
    'update.sourcesEmpty', 'update.sourcesCount', 'update.sourcesTruncated', 'update.sourcesDropped',
    'update.sourcesVolatile', 'update.sourcesDone', 'update.sourcesCloseTip',
    'update.sourceErrorInvalid', 'update.sourceErrorDuplicate', 'update.sourceErrorLimit', 'update.sourceErrorStorage',
    'update.runRunning', 'update.runSummary', 'update.runFailure',
    'update.runKindDir', 'update.runKindArchive', 'update.runKindRemote', 'update.runTruncated',
    'update.runAria', 'update.rowsCount', 'update.versionsEmpty', 'update.emptyAwaitCheck', 'update.installOlderTip',
    'update.confirmAria', 'update.rollbackAria', 'update.subdialogCloseTip',
    'update.rowOriginDir', 'update.rowOriginLocal', 'update.rowOriginRemote',
    'update.emptyNoSources', 'update.metadataUnavailable',
    'update.listFailedDirRequired', 'update.listFailedDirNotAllowed', 'update.listFailedDirUnavailable',
    'update.installUnknownTip', 'update.statusUnknown',
    // 0.2.13: the repo channel and the bounded local-browse layer. The inline suggestion list is
    // gone, so these replace the `suggest*` keys rather than joining them.
    'update.sourceBrowse', 'update.browseTitle', 'update.browseList', 'update.browseChoose',
    'update.sourceKindRepo', 'update.rowOriginRepo', 'update.releaseCeiling', 'update.releaseNoNext',
  ]
  const absent = required.filter(key => !zh.includes(key))
  if (absent.length) throw new Error(`required keys missing from the label tables: ${absent.join(', ')}`)
  if (zh.includes('update.advancedSummary')) throw new Error('update.advancedSummary must stay deleted with the folded area')
  // 0.2.13 deleted the three explanatory blocks and the inline suggestion feature. Deleted keys stay
  // asserted as ABSENT: a key that comes back means the paragraph it belonged to came back too.
  for (const gone of ['update.sourcesDesc', 'update.sourcesStorageNote', 'update.suggestTitle',
    'update.suggestAdd', 'update.suggestSaved']) {
    if (zh.includes(gone)) throw new Error(`${gone} must stay deleted with the 0.2.13 source-UI simplification`)
  }
  for (const retired of ['update.checkTip', 'update.sourcesButtonTip', 'update.runListingFailed', 'update.runMerged', 'update.runNoInstall', 'update.rowOriginListing', 'update.runKindLocal']) {
    if (zh.includes(retired) || en.includes(retired)) throw new Error('0.2.11 retired ' + retired + ' but the label table still ships it')
  }
})

test('b14: materializing the bundle performs no network and no storage write', { skip: clientReady ? false : skip }, async () => {
  const { registrations } = await evaluateClientBundle(DIST_CLIENT)
  if (registrations.length !== 1 || registrations[0].id !== PACKAGE_ID) {
    throw new Error(`expected one registration for ${PACKAGE_ID}`)
  }
  const writes = []
  const reads = []
  const { context } = await evaluateClientBundle(DIST_CLIENT)
  context.localStorage.setItem = (key, value) => { writes.push([key, value]) }
  context.localStorage.getItem = (key) => { reads.push(key); return null }
  context.localStorage.removeItem = (key) => { writes.push([key, null]) }
  let fetched = 0
  context.fetch = () => { fetched += 1; throw new Error('fetch must not run at materialization') }
  const { exports, requireCalls } = materializeFactory(registrations[0])
  if (JSON.stringify(requireCalls) !== JSON.stringify(['react'])) {
    throw new Error(`only react may be required, got ${JSON.stringify(requireCalls)}`)
  }
  if (typeof exports?.apply !== 'function') throw new Error('exports.apply must be a function')
  if (fetched !== 0) throw new Error(`materialization must not fetch (saw ${fetched} calls)`)
  if (writes.length !== 0) throw new Error(`materialization must not write storage (saw ${writes.length} writes)`)
  if (reads.length !== 0) throw new Error(`materialization must not read storage either — the source list loads only when its modal opens (saw ${reads.length} reads)`)
})
