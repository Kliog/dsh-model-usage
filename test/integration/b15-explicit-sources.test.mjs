/**
 * b15 — the 0.2.11 single-Check / explicit-source contract, measured on the ASSEMBLED
 * bundle (maintainer-owned).
 *
 * The release rule is three sentences long, and this file is what
 * makes each of them machine-checkable instead of a promise in the prose:
 *
 *  1. ONE footer Check. The main update dialog footer holds exactly two actions —
 *     `sources` and, last, `check` — and no other Check exists anywhere. The retired
 *     0.2.10 controls (check latest, reload versions, the explanatory block) are gone
 *     from the code, not merely unmounted.
 *  2. NO implicit default local source. Nothing may enter the saved-source list except a
 *     user mutation, and nothing may reach the Host except from the single Check (plus
 *     the one non-scanning metadata read). The list starts empty, the Check is disabled,
 *     and `metadata.allowedRoots` is only ever a suggestion the user must click.
 *  3. An EXISTING local archive directory must be added by hand. A directory is a source
 *     kind of its own (`dir`), it is checked through `versions?dir=`, and there is no
 *     code path that seeds it, pre-selects it, or scans it on open.
 *
 * Everything here is static analysis of the shipped bundle plus one sandbox
 * materialization: no service, no profile, no browser, no network, no install.
 */
import { existsSync, readFileSync } from 'node:fs'
import test from 'node:test'
import { DIST_CLIENT, ROOT, evaluateClientBundle, materializeFactory } from './helpers.mjs'

const clientReady = existsSync(DIST_CLIENT)
const skip = 'dist/client.js not built yet (run: node scripts/build.mjs)'
const bundle = clientReady ? readFileSync(DIST_CLIENT, 'utf8') : ''

/** Comment-free code text, so historical comments can never satisfy a marker. */
const CODE = bundle
  .split('\n')
  .map(line => line.trim())
  .filter(line => line !== '' && !line.startsWith('//') && !line.startsWith('/*') && !line.startsWith('*'))
  .join('\n')

const countOf = (needle) => bundle.split(needle).length - 1

// ---------------------------------------------------------------------------
// 1. exactly one footer Check
// ---------------------------------------------------------------------------

test('b15: the footer carries exactly one Check and one source action', { skip: clientReady ? false : skip }, () => {
  const check = countOf("'data-dshmu-update-action': 'check'")
  const sources = countOf("'data-dshmu-update-action': 'sources'")
  if (check !== 1) throw new Error(`there must be exactly ONE check action in the bundle, found ${check}`)
  if (sources !== 1) throw new Error(`there must be exactly one sources action, found ${sources}`)
  if (!CODE.includes("'data-dshmu-update-footer': 'true'")) {
    throw new Error('the main footer must stay marked with data-dshmu-update-footer="true"')
  }
  // Check is emitted after the source button, i.e. it is the last footer control.
  if (bundle.indexOf("'data-dshmu-update-action': 'sources'") > bundle.indexOf("'data-dshmu-update-action': 'check'")) {
    throw new Error('Check must be emitted after the source button: it is the last (right-most) footer control')
  }
  // The only remaining footer-adjacent action is the body cancel, never a second Check.
  if (countOf("'data-dshmu-update-action': 'cancel'") > 1) {
    throw new Error('the cancel action must stay a single body-row control')
  }
  if (!CODE.includes("'data-dshmu-check-enabled'") || !CODE.includes("'data-dshmu-check-sources'")) {
    throw new Error('the single Check must publish its own disabled state and the saved-source count')
  }
})

test('b15: the retired 0.2.10 update controls are gone from the code', { skip: clientReady ? false : skip }, () => {
  for (const marker of [
    'data-dshmu-latest-action',
    'data-dshmu-versions-action',
    'dshmu-update-latest-block',
    'dshmu-update-versions-reload',
    'LATEST_ENDPOINT',
    'VERSIONS_CHECK_COOLDOWN_MS',
  ]) {
    if (CODE.includes(marker)) throw new Error(`0.2.11 removed the ${marker} control, but it survives in the bundle`)
  }
  // `.dshmu-update-latest` as a rendered class (the CSS family is retired with it).
  if (/className:\s*'dshmu-update-latest'/.test(CODE)) throw new Error('the retired latest badge class is still rendered')
  for (const key of ['update.checkLatest', 'update.versionsReload', 'update.checkTip',
    'update.sourcesButtonTip', 'update.runMerged', 'update.runNoInstall', 'update.runKindLocal',
    'update.rowOriginListing', 'update.runListingFailed', 'update.dialogDesc', 'update.listNote']) {
    if (CODE.includes(`'${key}'`)) throw new Error(`${key} was retired with its control but still ships`)
  }
  if (CODE.includes('update.advancedSummary') || /createElement\(\s*'details'/.test(CODE)) {
    throw new Error('0.2.9 folded source area must stay retired')
  }
})

// ---------------------------------------------------------------------------
// 2/3. explicit sources only
// ---------------------------------------------------------------------------

test('b15: sources are three explicit kinds and the list is bounded by one key', { skip: clientReady ? false : skip }, () => {
  if (!CODE.includes("SOURCE_STORAGE_KEY = 'dshmu.update.sources.v1'")) {
    throw new Error('the bounded plugin-scoped key dshmu.update.sources.v1 must stay, with no second key')
  }
  for (const kind of ["'dir'", "'archive'", "'remote'"]) {
    if (!CODE.includes(kind)) throw new Error(`the explicit source kind ${kind} is missing`)
  }
  for (const key of ['update.sourceKindDir', 'update.sourceKindArchive', 'update.sourceKindRemote',
    'update.sourceHintDir', 'update.runKindDir', 'update.runKindArchive', 'update.rowOriginDir']) {
    if (!CODE.includes(`'${key}'`)) throw new Error(`the 0.2.11 label ${key} is missing from the bundle`)
  }
  if (countOf('setItem(SOURCE_STORAGE_KEY') !== 1) {
    throw new Error('there must be exactly ONE place that writes the source list, reached only by a user mutation')
  }
  const writeCalls = (bundle.match(/writeSourceLinks\(storage, items\)/g) ?? []).length
  if (writeCalls !== 3) {
    throw new Error(`the source list may only be written by add / delete / edit (3 sites), found ${writeCalls}`)
  }
})

test('b15: the dialog opens empty and nothing may be seeded as a default source', { skip: clientReady ? false : skip }, () => {
  // Empty-state markers, in the order the user sees them.
  for (const marker of ['data-dshmu-update-empty', "'update.emptyNoSources'", "'update.emptyAwaitCheck'"]) {
    if (!CODE.includes(marker)) throw new Error(`the empty state lost ${marker}`)
  }
  if (!CODE.includes("'data-dshmu-dialog-explanatory': 'false'")) {
    throw new Error("the main dialog must declare data-dshmu-dialog-explanatory='false' instead of shipping the explanatory block")
  }
  // 0.2.13: the inline `suggest-add` list is gone (the whole explanatory block with it), replaced by
  // a bounded local-browse layer. The invariant it used to prove — host roots are only ever offered,
  // never added — must still hold, so it is pinned against the new surface instead of deleted with
  // the old one: zero suggest-add controls anywhere, exactly one browse trigger, and allowedRoots
  // reachable only through an explicit "list" action.
  if (countOf("'data-dshmu-source-action': 'suggest-add'") !== 0) {
    throw new Error('the inline suggest-add control must be gone in 0.2.13')
  }
  for (const retired of ["'update.suggestAdd'", "'update.suggestTitle'", "'update.suggestSaved'"]) {
    if (CODE.includes(retired)) throw new Error(`${retired} must stay deleted with the inline suggestion list`)
  }
  if (countOf("'data-dshmu-source-action': 'browse'") !== 1) {
    throw new Error(`exactly one browse trigger is allowed, found ${countOf("'data-dshmu-source-action': 'browse'")}`)
  }
  if (!CODE.includes("'data-dshmu-browse-action': 'list'")) {
    throw new Error('allowedRoots may only be reached through the browse layer\'s explicit list action')
  }
  if (!CODE.includes('data-dshmu-browse-action')) {
    throw new Error('the local-browse layer markers are missing — roots have no explicit listing path')
  }
  // No default anywhere: the seed set is empty and the store read never appends.
  if (/items\.push\(\s*(DEFAULT|defaultRoot|allowedRoots)/.test(CODE)) {
    throw new Error('a default source is being pushed into the saved list')
  }
  if (/writeSourceLinks\([^)]*\)\s*;?\s*\/\/\s*(load|mount)/.test(CODE)) throw new Error('the store is written on load')
  // The retired implicit listing vocabulary must be gone.
  if (/'listing'/.test(CODE)) throw new Error("0.2.10's implicit 'listing' origin must not survive")
})

// ---------------------------------------------------------------------------
// network discipline
// ---------------------------------------------------------------------------

test('b15: only the seven 0.2.13 routes exist and only Check/listing triggers them', { skip: clientReady ? false : skip }, () => {
  const routes = [...new Set([...bundle.matchAll(/['"`](\/api\/dsh-model-usage[A-Za-z0-9/_-]*)['"`]/g)].map(m => m[1]))].sort()
  const expected = [
    '/api/dsh-model-usage/local-update/metadata',
    '/api/dsh-model-usage/local-update/preview',
    '/api/dsh-model-usage/local-update/versions',
    '/api/dsh-model-usage/remote-update/preview',
    '/api/dsh-model-usage/remote-update/release-preview',
    '/api/dsh-model-usage/remote-update/releases',
    '/api/dsh-model-usage/summary',
  ]
  if (routes.join(',') !== expected.join(',')) {
    throw new Error(`client route vocabulary changed: got ${routes.join(', ')} — 0.2.13 allows exactly ${expected.join(', ')}`)
  }
  if (!CODE.includes('versions?dir=') && !CODE.includes("VERSIONS_DIR_PARAM = 'dir'")) {
    throw new Error('the versions call must carry the explicit dir parameter')
  }
  if (CODE.includes('setInterval(')) throw new Error('0.2.11 must not add any polling timer')
  const timers = countOf('setTimeout(')
  if (timers > 1) throw new Error(`at most one timer is allowed (the page visibility refresh), found ${timers}`)
})

test('b15: materializing the bundle touches neither the network nor storage', { skip: clientReady ? false : skip }, async () => {
  const calls = []
  const writes = []
  const { registrations, networkCalls, storageWrites } = await evaluateClientBundle(DIST_CLIENT)
  calls.push(...networkCalls)
  writes.push(...storageWrites)
  if (registrations.length !== 1) throw new Error(`expected one registration, got ${registrations.length}`)
  const { exports } = materializeFactory(registrations[0])
  if (typeof exports?.apply !== 'function') throw new Error('the client factory must expose exports.apply')
  if (calls.length > 0) throw new Error(`materialization issued network calls: ${calls.join(', ')}`)
  if (writes.length > 0) throw new Error(`materialization wrote storage: ${writes.join(', ')}`)
})

// ---------------------------------------------------------------------------
// contract material
// ---------------------------------------------------------------------------

test('b15: the shipped contract material states the three rules', { skip: clientReady ? false : skip }, () => {
  const detail = readFileSync(`${ROOT}/docs/DETAIL.md`, 'utf8')
  const patch = readFileSync(`${ROOT}/cordis.patch.yml`, 'utf8')
  const manifest = JSON.parse(readFileSync(`${ROOT}/package.json`, 'utf8'))
  for (const text of [detail, patch, manifest.description]) {
    if (!/one Check|ONE 检查|exactly two buttons|一个页脚/.test(text)) throw new Error('a contract file omits the single-Check rule')
    if (!/dir-required/.test(text) || !/dir-not-allowed/.test(text)) throw new Error('a contract file omits the explicit-dir refusals')
    if (!/existing local archive directory|本已存在的本机归档目录|existing local archive directory/.test(text)) {
      throw new Error('a contract file omits the rule that an existing local archive directory must be added by hand')
    }
    if (!/metadata/.test(text)) throw new Error('a contract file omits the new non-scanning metadata route')
    if (!/410/.test(text)) throw new Error('a contract file omits the latest-route retirement')
  }
  if (!/0\.2\.11/.test(manifest.description)) throw new Error('the manifest description must describe 0.2.11')
})
