/**
 * b0 — static package metadata (always runnable; maintainer-owned files).
 * Pins the same-package upgrade identity: name and row id must match
 * 0.1.0/0.2.0/…/0.2.10 so the versions can never be enabled side by side.
 * For 0.2.11 it checks the update-dialog contract (ONE footer Check and NO implicit
 * check source: an INDEPENDENT source-manager modal holding the user's own persistent
 * address rows, each with its own delete and edit, stored in the single bounded
 * plugin-scoped localStorage key dshmu.update.sources.v1 with no credential or query
 * token ever persisted; a manual, serial, bounded Check that walks ONLY the saved rows
 * through the EXISTING routes and merges only Host-validated results; and separate
 * install-confirmation / rollback-guide sub-dialogs over the still-mounted,
 * still-scrolled version list) — plus the Host half that makes 0.2.11 NOT a client-only
 * release (`dir` REQUIRED on GET local-update/versions with the host's own refusal
 * statuses 400 dir-required / 400 dir-invalid / 403 dir-not-allowed / 404 dir-unavailable,
 * a NEW non-scanning GET local-update/metadata answering
 * {package, currentVersion, discovery:"explicit", localUpdateCheck, allowedRoots}, and
 * GET local-update/latest RETIRED to a 410 for every method) —
 * plus the 0.2.9 classification and trust gates it carries unchanged (remote disabled
 * unless the row config sets remoteUpdateEnabled, bounded to one HTTPS GET of one
 * archive, staged + SHA256-checked, never auto-installed, never reachable by the
 * browser on its own) and that the retained 0.2.8
 * total-granularity contract is still documented (the
 * optional granularity=month|week|day parameter scoped to period=total, the
 * 400-before-ledger rule, the new timeline.unit values week and month-segment,
 * the four fixed month segments 1-7/8-14/15-21/22-month-end, the half-open
 * bounds, the no-overlap-at-end-day guarantee, the 7-day Monday-Sunday week,
 * the unchanged 24-buckets-per-page paging and the full-period table), and that
 * the retained 0.2.7 versions scan + modal (route, six-key answer with the new
 * `latest` and `reason`, managed address rows, newest/current/older labels,
 * no-live-install with the official
 * rollback, zero-network promise, shared kill switch), the retired 0.2.6
 * latest check (410) beside the retained preview / native confirmation, the 0.2.5 layout documentation
 * (centred full page + vertical scrolling) and the 0.2.4 chart-footer day/week
 * history documentation all survived the change.
 */
import { statSync } from 'node:fs'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import test from 'node:test'
import { ROOT } from './helpers.mjs'
import { PACKAGE_VERSION } from './artifacts-paths.mjs'
import { ENGINES_DSH as BASELINE_ENGINES, SHIPPED_HISTORY } from '../../scripts/compat-baseline.mjs'

const pkg = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8'))
const patchText = readFileSync(join(ROOT, 'cordis.patch.yml'), 'utf8')

test('package identity and bundle declaration', () => {
  if (pkg.name !== '@local/dsh-model-usage') throw new Error(`name: ${pkg.name}`)
  if (pkg.version !== PACKAGE_VERSION) throw new Error(`version: ${pkg.version} (must be ${PACKAGE_VERSION})`)
  if (pkg.dsh?.bundle?.patch !== './cordis.patch.yml') throw new Error('dsh.bundle.patch must be ./cordis.patch.yml')
  if (pkg.type !== 'module') throw new Error('package must be ESM ("type": "module")')
  if (pkg.private !== true) throw new Error('trial package must stay private')
  // The range is not restated here: scripts/compat-baseline.mjs owns it, and this test is the
  // third pair of eyes (build gate, CI identity gate, audit) on that single declaration.
  if (pkg.engines?.dsh !== BASELINE_ENGINES) throw new Error(`engines.dsh must be the pinned baseline ${BASELINE_ENGINES}, got ${pkg.engines?.dsh}`)
})

test('dsh.client declaration matches the official panel-plugin shape', () => {
  const client = pkg.dsh?.client
  if (client?.platform !== 'web') throw new Error('dsh.client.platform must be "web"')
  const expected = [
    '@deepseek-ai/dsh-client-locale',
    '@deepseek-ai/dsh-client-ui-renderer',
    '@deepseek-ai/dsh-client-ui-layout',
    '@deepseek-ai/dsh-client-ui-sidebar',
  ]
  for (const row of expected) {
    if (!Array.isArray(client?.inject) || !client.inject.includes(row)) {
      throw new Error(`dsh.client.inject must include ${row} (official plugin-manager module set)`)
    }
  }
})

test('exports expose host entry, client bundle, locale, and icon', () => {
  for (const key of ['.', './client', './locale/*.json', './icon', './cordis.patch.yml', './package.json']) {
    if (typeof pkg.exports?.[key] !== 'string') throw new Error(`exports[${key}] missing`)
  }
  if (pkg.exports['./client'] !== './dist/client.js') throw new Error('exports["./client"] must point at the wrapped bundle')
  if (pkg.exports['.'] !== './dist/index.js') throw new Error('exports["."] must point at the host entry')
})

test('files whitelist covers every shipped asset and nothing generated ad hoc', () => {
  const files = pkg.files ?? []
  for (const entry of ['dist/index.js', 'dist/client.js', 'cordis.patch.yml', 'locale/en.json', 'locale/zh.json', 'docs', 'icon.svg', 'README.md', 'README.zh.md', 'package.json']) {
    if (!files.includes(entry)) throw new Error(`files must include ${entry}`)
  }
  for (const banned of ['src', 'test', 'scripts', 'node_modules', 'artifacts', '.cache']) {
    if (files.some(entry => entry === banned || entry.startsWith(`${banned}/`))) {
      throw new Error(`files must not ship ${banned}`)
    }
  }
})

test('bundle patch inserts exactly the compatible row without config', () => {
  if (!patchText.includes('- insert:')) throw new Error('patch must use an insert list')
  if (!patchText.includes('id: dsh-model-usage')) throw new Error('row id `dsh-model-usage` missing')
  if (!patchText.includes("name: '@local/dsh-model-usage'")) throw new Error('row name missing')
  if (/config:/i.test(patchText)) throw new Error('this version declares no Config; row must not carry config')
  const prose = patchText.replace(/[#\s]+/g, ' ')
  // DERIVED, not restated: the same scripts/compat-baseline.mjs list scripts/build.mjs gates on,
  // plus the version package.json declares. A literal copy of it here is exactly what went stale at
  // every one of 0.2.10 -> 0.2.11 -> 0.2.12 -> 0.2.15 -> 0.2.16, so it must not come back.
  const NEVER_ENABLE = [...SHIPPED_HISTORY, PACKAGE_VERSION]
    .filter((v, i, all) => all.indexOf(v) === i)
    .sort((a, b) => {
      const pa = a.split('.').map(Number), pb = b.split('.').map(Number)
      return pa[0] - pb[0] || pa[1] - pb[1] || pa[2] - pb[2]
    })
  const neverPhrase = ('never enable ' + NEVER_ENABLE.join(', ')).replace(/, ([^,]+)$/, ' and $1')
  if (!prose.toLowerCase().includes(neverPhrase.toLowerCase())) {
    throw new Error('patch comment must warn that ' + NEVER_ENABLE.join(', ') + ' are never enabled together (expected the sentence to end "' + NEVER_ENABLE.slice(-2).join(' and ') + '")')
  }
  if (!prose.includes(PACKAGE_VERSION)) {
    throw new Error(`patch comment must name the version being released (${PACKAGE_VERSION}), not only the version the comment was first written for`)
  }
  if (!/0\.2\.11 is an in-place upgrade of the SAME package/i.test(prose)) {
    throw new Error('patch comment must state that 0.2.11 replaces 0.2.10 in the same package/row')
  }
  // 0.2.11's own headline, as it must appear in the bundle patch comment.
  if (!/NOT a client-only release|NOT client-only/i.test(prose)) {
    throw new Error('patch comment must state that 0.2.11 is NOT a client-only release')
  }
  if (!/deliberately narrows the Host discovery surface/i.test(prose)) {
    throw new Error('patch comment must state 0.2.11 narrows the Host discovery surface')
  }
  if (!/source-manager (sub-)?modal|来源管理(子)?弹窗|source-manager sub-dialog/i.test(prose)) {
    throw new Error('patch comment must describe the independent source-manager modal')
  }
  if (!/Exactly ONE Check/i.test(prose) || !/exactly two buttons/i.test(prose)) {
    throw new Error('patch comment must state the footer carries exactly two buttons and ONE Check')
  }
  if (!/no Check of its own/i.test(prose)) {
    throw new Error('patch comment must state the source-manager modal has no Check of its own')
  }
  if (!/检查最新本地版本/.test(prose) || !/重新读取版本列表/.test(prose) || !/REMOVED/.test(prose)) {
    throw new Error('patch comment must state the 0.2.10 check-latest and reload-versions controls are REMOVED')
  }
  if (!/data-dshmu-latest-action/.test(prose) || !/data-dshmu-versions-action/.test(prose)) {
    throw new Error('patch comment must name the DOM markers removed with those two controls')
  }
  if (!/classified dir \| archive \| remote/i.test(prose) || !/删除 \(Delete\) plus edit controls/.test(prose)) {
    throw new Error('patch comment must describe the persisted dir | archive | remote rows, each with its own 删除 (Delete) plus edit control')
  }
  if (!/dshmu\.update\.sources\.v1/.test(prose) || !/at most 20 rows|最多 20 条/i.test(prose)) {
    throw new Error('patch comment must name the bounded localStorage key and its 20-row cap')
  }
  if (!/no network request at all|零网络请求/.test(prose)) {
    throw new Error('patch comment must state add, edit, delete and close perform no network request at all')
  }
  if (!/确认本地更新/.test(prose) || !/rollback-guide|回滚指引/i.test(prose)) {
    throw new Error('patch comment must describe the separate confirmation and rollback sub-dialogs')
  }
  if (!/scroll position/i.test(prose) || !/inert/i.test(prose)) {
    throw new Error('patch comment must state the list keeps its scroll position and the background is inert')
  }
  // 0.2.11's discovery change, named exactly (this is the release's whole point).
  if (!/`dir` is now a REQUIRED query parameter/i.test(prose)) {
    throw new Error('patch comment must state that `dir` became REQUIRED on the versions route')
  }
  if (!/400 `dir-required` BEFORE any filesystem access/i.test(prose)) {
    throw new Error('patch comment must state a no-argument versions call is refused before any filesystem access')
  }
  if (!/403 `dir-not-allowed`/i.test(prose)) {
    throw new Error('patch comment must state the unpermitted directory answer with the Host status (403)')
  }
  if (!/`dir-invalid`/.test(prose) || !/`dir-unavailable`/.test(prose) || !/500 `versions-failed`/.test(prose)) {
    throw new Error('patch comment must keep the dir-invalid / dir-unavailable / versions-failed refusal codes')
  }
  if (!/NON-SCANNING GET \/api\/dsh-model-usage\/local-update\/metadata/.test(prose)) {
    throw new Error('patch comment must name the new NON-SCANNING metadata route')
  }
  if (!/discovery:'explicit'/.test(prose) || !/allowedRoots:\[\{path, origin:'config'\|'env'\|'workspace'\}\]/.test(prose)) {
    throw new Error('patch comment must state the metadata answer keys exactly')
  }
  if (!/reading no directory and listing nothing/i.test(prose)) {
    throw new Error('patch comment must state the metadata route reads no directory and lists nothing')
  }
  if (!/never auto-added|不会被自动写入|不会被自动加入/i.test(prose) || !/data-dshmu-browse-action/.test(prose)) {
    throw new Error('patch comment must state allowedRoots are never auto-added and reach the list only through the 0.2.13 local-browse layer')
  }
  if (!/local-update\/latest is RETIRED — 410 for every method/.test(prose)) {
    throw new Error('patch comment must state GET local-update/latest is retired to a 410 for every method')
  }
  if (!/client no longer contains that route string/i.test(prose)) {
    throw new Error('patch comment must state the 0.2.11 client no longer names the retired latest route')
  }
  if (!/version list starts EMPTY/i.test(prose) || !/data-dshmu-update-empty/.test(prose)) {
    throw new Error('patch comment must state zero saved rows leaves the list empty with the add-source prompt')
  }
  if (!/Check walks ONLY the rows the user added by hand/i.test(prose)) {
    throw new Error('patch comment must state Check walks only the explicitly saved rows')
  }
  if (!/even an existing local archive directory must be added by hand/i.test(prose)) {
    throw new Error('patch comment must state that even an existing local archive directory must be added manually')
  }
  if (!/manual, serial and bounded/i.test(prose) || !/ONE request in flight/i.test(prose)) {
    throw new Error('patch comment must state the single Check is manual, serial and bounded')
  }
  if (!/ONLY strictly validated results are\s*merged/i.test(prose) || !/capped at 200 rows/i.test(prose)) {
    throw new Error('patch comment must state only validated results merge, capped at 200 rows')
  }
  if (!/data-dshmu-origin/.test(prose) || !/implicit `listing` origin is gone/i.test(prose)) {
    throw new Error('patch comment must state merged rows carry an explicit origin and 0.2.10 implicit listing is gone')
  }
  // The 0.2.9 classification it carries over must still be named: archive-shape
  // only, the exact github release-asset path, and the bounded redirect chain.
  if (!/redirect/i.test(prose)) {
    throw new Error('patch comment must keep the bounded-redirect rule for the remote case')
  }
  if (!/releases\/download\/.*<asset>\.tgz|<tag>\/<asset>\.tgz/.test(prose)) {
    throw new Error('patch comment must keep the archive-links-only shape for github.com')
  }
  if (!/remote-update\/preview/.test(prose) || !/remote-update\/status/.test(prose)) {
    throw new Error('patch comment must name the Host remote routes (POST …/remote-update/preview, GET …/remote-update/status)')
  }
  // 0.2.13: the two new POST-only GitHub Releases routes, the repo allow-list key, the fixed API
  // host, the asset redirect host and its refusal code must each be named in the patch comment.
  for (const [re, why] of [
    [/remote-update\/releases/, 'the new listing route POST …/remote-update/releases'],
    [/remote-update\/release-preview/, 'the new preview route POST …/remote-update/release-preview'],
    [/remoteUpdateAllowedRepos/, 'the new row-config key remoteUpdateAllowedRepos'],
    [/api\.github\.com/, 'the fixed API host api.github.com'],
    [/release-assets\.githubusercontent\.com/, 'the release asset redirect host release-assets.githubusercontent.com'],
    [/repo-not-allowed/, 'the repo-not-allowed refusal code'],
  ]) {
    if (!re.test(prose)) throw new Error('patch comment must name ' + why)
  }
  if (!/listing only|ZERO asset downloads|不下载任何资产/i.test(prose)) {
    throw new Error('patch comment must state that the releases listing downloads no asset')
  }
  if (!/remoteUpdateEnabled/.test(prose) || !/(DISABLED BY DEFAULT|disabled by default|off by default)/.test(prose)) {
    throw new Error('patch comment must state remote update preview is still disabled by default')
  }
  if (!/no network request/i.test(prose)) {
    throw new Error('patch comment must state the LOCAL update routes make no network request')
  }
  if (!/native confirmation/i.test(prose) || !/never live-installed/i.test(prose)) {
    throw new Error('patch comment must keep the explicit-confirmation and never-live-install rules')
  }
  if (!/staging/i.test(prose) || !/SHA256/.test(prose)) {
    throw new Error('patch comment must state the remote archive is staged and SHA256-validated')
  }
  if (!/no new unsafe capability|relaxes nothing/i.test(prose)) {
    throw new Error('patch comment must state 0.2.11 adds no new unsafe capability and relaxes no trust gate')
  }
  if (!/strict subset/.test(prose) || !/child_process/.test(prose) || !/outbound request call sites/.test(prose)) {
    throw new Error('patch comment must state the mechanical capability proof: import subset, no child process, no new outbound call site')
  }
  // Retained 0.2.8 contract, still required in the bundle patch comment.
  if (!/granularity=month\|week\|day/.test(prose)) {
    throw new Error('patch comment must name the optional granularity=month|week|day parameter')
  }
  if (!/period=total/.test(prose)) {
    throw new Error('patch comment must scope granularity to period=total only')
  }
  if (!/timeline\.unit/.test(prose) || !/month-segment/.test(prose)) {
    throw new Error('patch comment must name the new timeline.unit values week and month-segment')
  }
  if (!/period=month/.test(prose)) {
    throw new Error('patch comment must attribute the month-segment chart to the period=month window')
  }
  if (!/days 1-7, 8-14, 15-21 and 22 to[^\n]{0,40}(last day of that month|month-end)/i.test(prose)) {
    throw new Error('patch comment must list the four month segments 1-7, 8-14, 15-21 and 22 to month-end')
  }
  if (!/24 buckets per page at every grain/.test(prose)) {
    throw new Error('patch comment must keep the 24-buckets-per-page rule at every grain')
  }
  if (!/FULL selected period/.test(prose)) {
    throw new Error('patch comment must state the table still aggregates the full selected period')
  }
  if (!/BEFORE the ledger is read/i.test(prose)) {
    throw new Error('patch comment must state an invalid grain is a 400 before the ledger is read')
  }
  if (!/local-update\/versions/.test(prose)) {
    throw new Error('patch comment must name the retained GET /api/dsh-model-usage/local-update/versions scan')
  }
  if (!/local-update\/latest/.test(prose)) {
    throw new Error('patch comment must record that the 0.2.6 GET /api/dsh-model-usage/local-update/latest route is RETIRED in 0.2.11')
  }
  if (!/read-only/i.test(prose)) {
    throw new Error('patch comment must record that the versions scan is read-only (it installs nothing)')
  }
  if (!/no network/i.test(prose)) {
    throw new Error('patch comment must record that the versions scan makes no network requests')
  }
  if (!/absence of (a )?Config/i.test(prose)) {
    throw new Error('patch comment must record that the row still carries no Config (no defineConfig in 0.2.11)')
  }
})

test('display metadata: locale files, detail document, retained update docs, icon', () => {
  for (const locale of ['en', 'zh']) {
    const data = JSON.parse(readFileSync(join(ROOT, `locale/${locale}.json`), 'utf8'))
    if (typeof data.meta?.title !== 'string' || data.meta.title.length === 0) throw new Error(`${locale}: meta.title`)
    if (typeof data.meta?.description !== 'string' || data.meta.description.length === 0) throw new Error(`${locale}: meta.description`)
    if (data.meta?.detail !== 'docs/DETAIL.md') throw new Error(`${locale}: meta.detail must name docs/DETAIL.md`)
    const title = data.meta.title
    if (locale === 'zh' && !/用量/.test(title)) throw new Error('zh title should mention 用量')
    if (!/0\.2\.11/.test(data.meta.description)) throw new Error(`${locale}: description should name 0.2.11`)
    if (!/0\.2\.9/.test(data.meta.description)) throw new Error(`${locale}: description should name the replaced 0.2.9`)
    if (!/0\.2\.8/.test(data.meta.description)) throw new Error(`${locale}: description should name the retained 0.2.8 grain contract`)
    if (!/0\.2\.7/.test(data.meta.description)) throw new Error(`${locale}: description should name the retained 0.2.7 versions modal`)
    if (!/0\.2\.6/.test(data.meta.description)) throw new Error(`${locale}: description should name the preserved 0.2.6 latest check`)
    if (!/0\.2\.5/.test(data.meta.description)) throw new Error(`${locale}: description should name the preserved 0.2.5 layout`)
    if (!/0\.2\.4/.test(data.meta.description)) throw new Error(`${locale}: description should name the preserved 0.2.4 control row`)
    // 0.2.11 headline: ONE footer Check, independent multi-row source manager, manual bounded Check,
    // validated-only merge, layered sub-dialogs; remote still opt-in.
    if (!/source-manager (sub-)?modal|来源管理(子)?弹窗/i.test(data.meta.description)) {
      throw new Error(`${locale}: description should say the sources live in a separate source-manager modal`)
    }
    if (!/remote-update\/preview/.test(data.meta.description)) {
      throw new Error(`${locale}: description should name the new remote preview Host route`)
    }
    if (!/remoteUpdateEnabled/.test(data.meta.description) || !/(off by default|disabled by default|默认关闭|默认禁用)/i.test(data.meta.description)) {
      throw new Error(`${locale}: description should state remote preview is off by default`)
    }
    if (!/(separate|independent|独立|同一弹窗|同一个弹窗|same dialog|显式|explicit)/i.test(data.meta.description)) {
      throw new Error(`${locale}: description should keep the remote case behind an explicit confirmation in a dialog`)
    }
    // Retained 0.2.8 contract: the total-granularity switch must still be documented.
    if (!/granularity|粒度/i.test(data.meta.description)) throw new Error(`${locale}: description should name the new total granularity switch`)
    if (!/month\|week\|day|月\/周\/日/.test(data.meta.description)) throw new Error(`${locale}: description should list the granularity values`)
    if (!/month-segment|month segment|分段|月段/.test(data.meta.description)) throw new Error(`${locale}: description should name the new month-segment unit`)
    if (!/1\s*[-–—~]?\s*7\s*[,，、]\s*8\s*[-–—~]?\s*14\s*[,，、]\s*15\s*[-–—~]?\s*21\s*[,，、]\s*22[\s\S]{0,60}(month[-\s]end|month-end|月末|月底)/.test(data.meta.description)) {
      throw new Error(`${locale}: description should list the four month segments 1-7, 8-14, 15-21, 22-month-end`)
    }
    if (!/(no day is counted twice|no overlap|不会重叠|不重叠|不会把同一天算进两个桶)/i.test(data.meta.description)) {
      throw new Error(`${locale}: description should state there is no overlap at the end day`)
    }
    if (!/(full selected period|完整的所选周期|完整周期|full period)/i.test(data.meta.description)) {
      throw new Error(`${locale}: description should state the table keeps the full period`)
    }
    if (!/(omitting granularity reproduces the 0\.2\.7|不传 granularity[\s\S]{0,40}0\.2\.7)/i.test(data.meta.description)) {
      throw new Error(`${locale}: description should state that omitting granularity reproduces the 0.2.7 total response`)
    }
    if (!/cent(?:er|re|ring)|居中|铺满/i.test(data.meta.description)) throw new Error(`${locale}: description should mention the retained centred page`)
    if (!/scroll|滚动/i.test(data.meta.description)) throw new Error(`${locale}: description should mention the retained vertical scrolling`)
    if (!/local-update\/latest/.test(data.meta.description) || !/410|retired|退役/i.test(data.meta.description)) throw new Error(`${locale}: description should state the 0.2.6 latest route is RETIRED with a 410`)
    if (!/local-update\/metadata/.test(data.meta.description)) throw new Error(`${locale}: description should name the new NON-SCANNING metadata route`)
    if (!/versions\?dir=/.test(data.meta.description) || !/dir-required/.test(data.meta.description)) throw new Error(`${locale}: description must name versions?dir= and the dir-required refusal`)
    if (!/403 dir-not-allowed/.test(data.meta.description)) throw new Error(`${locale}: description must give the Host's real dir-not-allowed status (403)`)
    if (!/local-update\/versions/.test(data.meta.description)) throw new Error(`${locale}: description should name the retained versions scan`)
    if (!/modal|弹窗/i.test(data.meta.description)) throw new Error(`${locale}: description should mention the local-sources modal`)
    if (!/Rows persist in browser localStorage|来源行持久化在浏览器 localStorage/i.test(data.meta.description)
      || !/its own "Delete" and edit controls|行右端各有「删除」与编辑控件/i.test(data.meta.description)) {
      throw new Error(`${locale}: description must state the persisted rows each carry their own Delete and edit control`)
    }
    if (!/dshmu\.update\.sources\.v1/.test(data.meta.description)) {
      throw new Error(`${locale}: description must name the bounded localStorage key`)
    }
    if (!/(add, edit, delete|新增、编辑、删除)[\s\S]{0,80}(no network request|零网络)/i.test(data.meta.description)) {
      throw new Error(`${locale}: description must state add, edit, delete and close perform no network request`)
    }
    if (!/(manual|手动)/i.test(data.meta.description)) {
      throw new Error(`${locale}: description must state the check is manual`)
    }
    if (!/label|标签/i.test(data.meta.description)) throw new Error(`${locale}: description should mention the version labels`)
    if (!/newest|最新/i.test(data.meta.description)) throw new Error(`${locale}: description should distinguish the newest archive`)
    if (!/current|当前/i.test(data.meta.description)) throw new Error(`${locale}: description should distinguish the current version`)
    if (!/older|更早|较旧|较早/i.test(data.meta.description)) throw new Error(`${locale}: description should distinguish older archives`)
    if (!/live.?install|直接安装/i.test(data.meta.description)) throw new Error(`${locale}: description should state that older archives are never live-installed`)
    if (!/rollback|回滚/i.test(data.meta.description)) throw new Error(`${locale}: description should point older archives at the official rollback`)
    if (!/network|网络/i.test(data.meta.description)) throw new Error(`${locale}: description should make the zero-network promise`)
    if (!/never installs|installs nothing|installing nothing|不安装任何东西|从不下载或安装|does not install|本身不(会)?安装|自身不安装/i.test(data.meta.description)) {
      throw new Error(`${locale}: description should state that listing versions installs nothing by itself`)
    }
    if (!/preview|预览/i.test(data.meta.description)) throw new Error(`${locale}: description should keep the retained preview`)
    if (!/confirm|确认/i.test(data.meta.description)) throw new Error(`${locale}: description should keep the retained explicit confirmation`)
    if (!/trend|chart|趋势|折线/i.test(data.meta.description)) throw new Error(`${locale}: description should mention the trend chart`)
    if (!/click|hover|pin|点击|悬停|固定/i.test(data.meta.description)) throw new Error(`${locale}: description should mention point hover/click interaction`)
    if (!/date|日期/i.test(data.meta.description)) throw new Error(`${locale}: description should mention the date field`)
    if (!/previous|next|上一天|下一天|上一周|下一周/i.test(data.meta.description)) throw new Error(`${locale}: description should mention previous/next history`)
    if (!/Monday|周一/i.test(data.meta.description)) throw new Error(`${locale}: description should state Monday–Sunday weeks`)
    if (!/footer|页脚|底部/i.test(data.meta.description)) throw new Error(`${locale}: description should mention the chart footer row`)
    if (!/pagination|分页|24[- ]?bucket|每页 24/i.test(data.meta.description)) throw new Error(`${locale}: description should mention chart pagination`)
    if (!/local|本地|\.tgz/i.test(data.meta.description)) throw new Error(`${locale}: description should mention the retained local update action`)
  }
  const detail = statSync(join(ROOT, 'docs/DETAIL.md'))
  if (detail.size <= 0 || detail.size > 1024 * 1024) throw new Error('docs/DETAIL.md size must be 1 B … 1 MiB')
  const detailText = readFileSync(join(ROOT, 'docs/DETAIL.md'), 'utf8')
  if (!/0\.2\.11/.test(detailText)) throw new Error('DETAIL.md must name 0.2.11')
  if (!/0\.2\.9/.test(detailText)) throw new Error('DETAIL.md must name the replaced 0.2.9')
  if (!/0\.2\.8/.test(detailText)) throw new Error('DETAIL.md must name the retained 0.2.8 grain contract')
  if (!/retained|保留|preserved/i.test(detailText) || !/0\.2\.7/.test(detailText)) {
    throw new Error('DETAIL.md must state that the 0.2.7/0.2.8 versions/modal surface is retained by 0.2.11')
  }
  // 0.2.9 update-dialog contract, as the wire document of record.
  for (const re of [
    [/POST \/api\/dsh-model-usage\/remote-update\/preview/, 'DETAIL.md must document POST …/remote-update/preview'],
    [/GET \/api\/dsh-model-usage\/remote-update\/status/, 'DETAIL.md must document GET …/remote-update/status'],
    [/"archive"/, 'DETAIL.md must document the remote preview `archive` key'],
    [/remoteUpdateEnabled/, 'DETAIL.md must name the remoteUpdateEnabled switch'],
    [/remoteUpdateAllowedHosts/, 'DETAIL.md must name the host allow-list knob'],
    [/remoteUpdateMaxBytes/, 'DETAIL.md must name the size bound knob'],
    [/remoteUpdateTimeoutMs/, 'DETAIL.md must name the timeout bound knob'],
    [/digest-mismatch|remote-disabled|address-blocked/, 'DETAIL.md must document the remote error codes'],
    [/16 MiB|16MiB/, 'DETAIL.md must state the compressed size bound'],
    [/redirect/, 'DETAIL.md must state the redirect bound'],
    [/model-usage\/remote/, 'DETAIL.md must name the private staging directory'],
    [/(not an authenticity|not a signature|comparison digest|不是签名|不代表可信)/i, 'DETAIL.md must state SHA256 is a comparison digest, not an authenticity guarantee'],
  ]) {
    if (!re[0].test(detailText)) throw new Error(re[1])
  }
  // Retained 0.2.8 total-granularity contract, still the wire document of record.
  if (!/granularity=month\|week\|day/.test(detailText)) throw new Error('DETAIL.md must document granularity=month|week|day')
  if (!/period=total/.test(detailText)) throw new Error('DETAIL.md must scope granularity to period=total')
  if (!/(before the ledger is read|400[\s\S]{0,120}before[\s\S]{0,120}ledger|读账本之前)/i.test(detailText)) {
    throw new Error('DETAIL.md must state an invalid granularity combination is answered before the ledger is read')
  }
  if (!/omit(?:ting)?[\s\S]{0,60}granularity/i.test(detailText)) {
    throw new Error('DETAIL.md must state that omitting granularity keeps the 0.2.7 default')
  }
  if (!/month-segment/.test(detailText)) throw new Error('DETAIL.md must document the new month-segment timeline unit')
  if (!/timeline\.unit/.test(detailText)) throw new Error('DETAIL.md must name the timeline.unit field it extends')
  if (!/1[–\-—~ ]{1,3}7[\s\S]{0,10}8[–\-—~ ]{1,3}14[\s\S]{0,10}15[–\-—~ ]{1,3}21[\s\S]{0,40}22[\s\S]{0,30}(month[- ]end|last day|月末|月底)/i.test(detailText)) {
    throw new Error('DETAIL.md must list the four month segments 1-7, 8-14, 15-21 and 22 to month-end')
  }
  if (!/half[- ]open/.test(detailText)) throw new Error('DETAIL.md must state the half-open civil bounds')
  if (!/(no|never)[\s\S]{0,80}overlap|不重叠|不会重叠/.test(detailText)) throw new Error('DETAIL.md must guarantee no end-day overlap')
  if (!/7[ -]day|7 天|七天/i.test(detailText)) throw new Error('DETAIL.md must state the week bucket is 7 days')
  if (!/24[- ]bucket|pageSize.{0,4}24|每页 24|24 buckets per page/i.test(detailText)) throw new Error('DETAIL.md must keep the 24-per-page rule')
  if (!/table[\s\S]{0,200}(full|whole|entire)[\s\S]{0,80}(period|window)|表格[\s\S]{0,80}完整/i.test(detailText)) {
    throw new Error('DETAIL.md must state the table aggregates the full period regardless of granularity')
  }
  if (!/GET \/api\/dsh-model-usage\/local-update\/latest/.test(detailText)) {
    throw new Error('DETAIL.md must document the retained GET /api/dsh-model-usage/local-update/latest route')
  }
  if (!/GET \/api\/dsh-model-usage\/local-update\/versions/.test(detailText)) {
    throw new Error('DETAIL.md must document the retained GET /api/dsh-model-usage/local-update/versions scan')
  }
  if (!/"update": *null/.test(detailText)) throw new Error('DETAIL.md must document the {update:null} answer')
  if (!/"source"/.test(detailText) || !/"kind"/.test(detailText) || !/"currentVersion"/.test(detailText)
    || !/"versions"/.test(detailText) || !/"truncated"/.test(detailText)) {
    throw new Error('DETAIL.md must document the versions answer keys {source,kind,currentVersion,versions,truncated}')
  }
  if (!/string\|null|string \| null/.test(detailText)) {
    throw new Error('DETAIL.md must document that source.path is string|null')
  }
  if (!/newest-first|newest first|降序/i.test(detailText)) throw new Error('DETAIL.md must state the versions ordering')
  if (!/versions-failed/.test(detailText)) throw new Error('DETAIL.md must document the 500 versions-failed code')
  if (!/modal|弹窗/i.test(detailText)) throw new Error('DETAIL.md must describe the update dialogs')
  if (!/source-manager (sub-)?modal|来源管理(子)?弹窗/i.test(detailText)) throw new Error('DETAIL.md must describe the 0.2.11 source-manager modal')
  if (!/local-update\/metadata/.test(detailText) || !/NON-SCANNING|non-scanning|不扫描/i.test(detailText)) throw new Error('DETAIL.md must document the new NON-SCANNING metadata route')
  if (!/410/.test(detailText) || !/retired|RETIRED|退役/i.test(detailText)) throw new Error('DETAIL.md must document the 410 retirement of the latest route')
  if (!/403[^\n]{0,40}dir-not-allowed/i.test(detailText) || !/404[^\n]{0,40}dir-unavailable/i.test(detailText)) throw new Error('DETAIL.md must give the Host real statuses (403 dir-not-allowed, 404 dir-unavailable)')
  if (!/allowedRoots/.test(detailText) || !/data-dshmu-browse-action/.test(detailText)) throw new Error('DETAIL.md must document the 0.2.13 local-browse layer that allowedRoots flow through')
  for (const [re, why] of [
    [/dshmu\.update\.sources\.v1/, 'DETAIL.md must name the localStorage key'],
    [/(at most|最多)\s*20[\s\S]{0,30}(rows|条)/i, 'DETAIL.md must bound the stored rows at 20'],
    [/4096/, 'DETAIL.md must state the host-path length cap'],
    [/2048/, 'DETAIL.md must state the URL length cap'],
    [/(row's right end|行右端|per row|每行)[\s\S]{0,220}(dshmu-source-delete|删除|Delete)/i, 'DETAIL.md must give each row its own delete and edit control'],
    [/(credentials|凭据)[\s\S]{0,220}(never|不|永不)[\s\S]{0,60}(persist|store|落盘|saved)/i, 'DETAIL.md must state credentials are never persisted'],
    [/(add, edit, delete|新增、编辑、删除)[\s\S]{0,160}(no network request|零网络)/i, 'DETAIL.md must state add, edit, delete and close are network-free'],
    [/(manual|手动)[\s\S]{0,140}(check|检查)/i, 'DETAIL.md must describe the manual Check'],
    [/in flight|一笔在途/, 'DETAIL.md must bound the run to one request in flight'],
    [/discard|丢弃/, 'DETAIL.md must drop late results'],
    [/(existing|unchanged|既有|不变)[\s\S]{0,160}(route|路由)/i, 'DETAIL.md must reuse the existing unchanged routes'],
    [/de-duplicat|去重/, 'DETAIL.md must de-duplicate merged rows'],
    [/200[\s\S]{0,40}(rows|行)/i, 'DETAIL.md must state the 200-row cap'],
    [/(成功|succeeded)[\s\S]{0,80}(失败|failed)[\s\S]{0,80}(忽略|ignored)/i, 'DETAIL.md must document the run summary'],
    [/(data-dshmu-origin|install-channel)/, 'DETAIL.md must expose merged-row provenance as attributes'],
    [/确认本地更新|Confirm local update/, 'DETAIL.md must name the separate confirmation dialog'],
    [/回滚指引|rollback-guide/, 'DETAIL.md must name the separate rollback dialog'],
    [/scroll position|滚动位置/i, 'DETAIL.md must preserve the list scroll position'],
    [/inert/, 'DETAIL.md must mark the background inert under a sub-dialog'],
    [/(Escape|Esc)[\s\S]{0,140}(top|最上层)/i, 'DETAIL.md must close only the top sub-dialog on Esc'],
    [/(host|Host)[\s\S]{0,240}(narrows|explicit|收窄|显式)/i, 'DETAIL.md must state the Host discovery surface narrows to explicit input'],
  ]) {
    if (!re.test(detailText)) throw new Error(why)
  }
  if (!/live.?install|直接安装/i.test(detailText)) throw new Error('DETAIL.md must state older archives are never live-installed')
  if (!/remove|卸载/i.test(detailText) || !/rollback|回滚/i.test(detailText)) {
    throw new Error('DETAIL.md must point older archives at the official remove-then-install rollback')
  }
  if (!/github/i.test(detailText)) throw new Error('DETAIL.md must record the GitHub source kind as an unimplemented extension point')
  if (!/localUpdateCheck/.test(detailText)) throw new Error('DETAIL.md must document the shared localUpdateCheck kill switch')
  if (!/never installs|installs nothing|不安装|从不安装/i.test(detailText)) {
    throw new Error('DETAIL.md must state that the checks never install anything by themselves')
  }
  if (!/"path"/.test(detailText) || !/"spec"/.test(detailText) || !/"version"/.test(detailText)) {
    throw new Error('DETAIL.md must document the {path,spec,name,version} archive fields')
  }
  if (!/localUpdateArtifactRoot|DSH_MODEL_USAGE_ARTIFACT_ROOT/.test(detailText)) {
    throw new Error('DETAIL.md must name the host-side knob that selects the artifact root')
  }
  if (!/cent(?:er|re)|居中/i.test(detailText)) throw new Error('DETAIL.md must describe the retained centred page')
  if (!/scroll/i.test(detailText)) throw new Error('DETAIL.md must describe the retained vertical scrolling')
  if (!/main pane|main column|主区/i.test(detailText)) throw new Error('DETAIL.md must name the DSH main pane the page centres in')
  if (!/dshmu-shell/.test(detailText)) throw new Error('DETAIL.md must name the scrolling shell element')
  if (!/dshmu-page/.test(detailText)) throw new Error('DETAIL.md must name the centred content column')
  if (!/max-width/.test(detailText)) throw new Error('DETAIL.md must state the content reading measure')
  if (!/overflow-y/.test(detailText)) throw new Error('DETAIL.md must state the vertical overflow rule')
  if (!/960/.test(detailText)) throw new Error('DETAIL.md must state the centred column measure used by DSH pages')
  if (!/date=YYYY-MM-DD/.test(detailText)) throw new Error('DETAIL.md must document date=YYYY-MM-DD')
  if (!/Monday|周一/.test(detailText)) throw new Error('DETAIL.md must state the Monday–Sunday week')
  if (!/previous|上一段|上一/i.test(detailText) || !/next|下一段|下一/i.test(detailText)) {
    throw new Error('DETAIL.md must describe previous/next history')
  }
  if (!/footer|页脚|底部/i.test(detailText)) throw new Error('DETAIL.md must describe the chart-footer navigation row')
  if (!/pagination|pageSize|分页/i.test(detailText)) throw new Error('DETAIL.md must explain retained chart pagination')
  if (!/only when|仅在|超过一页|more than one page/i.test(detailText)) {
    throw new Error('DETAIL.md must state that true chart pagination appears only when the window has more than one page')
  }
  if (!/Update \(local\)|更新（本地）/.test(detailText)) throw new Error('DETAIL.md must describe the retained local update')
  const localUpdate = readFileSync(join(ROOT, 'docs/LOCAL-UPDATE.md'), 'utf8')
  if (!/0\.2\.11/.test(localUpdate)) throw new Error('LOCAL-UPDATE.md must name the running 0.2.11 version')
  if (!/dshmu\.update\.sources\.v1/.test(localUpdate)) throw new Error('LOCAL-UPDATE.md must name the localStorage key')
  if (!/source-manager (sub-)?modal|来源管理(子)?弹窗/.test(localUpdate)) throw new Error('LOCAL-UPDATE.md must document the source-manager modal')
  if (!/sub-dialog|子弹窗/.test(localUpdate)) throw new Error('LOCAL-UPDATE.md must document the sub-dialogs')
  if (!/remote-update\/preview/.test(localUpdate)) throw new Error('LOCAL-UPDATE.md must document the new remote preview route')
  if (!/remoteUpdateEnabled/.test(localUpdate)) throw new Error('LOCAL-UPDATE.md must document the remoteUpdateEnabled default')
  if (!/GET \/api\/dsh-model-usage\/local-update\/latest[\s\S]{0,220}410/.test(localUpdate)) throw new Error('LOCAL-UPDATE.md must document the 410 retirement of the latest route')
  if (!/local-update\/metadata/.test(localUpdate)) throw new Error('LOCAL-UPDATE.md must document the new metadata route')
  if (!/GET \/api\/dsh-model-usage\/local-update\/versions/.test(localUpdate)) throw new Error('LOCAL-UPDATE.md must document the retained versions scan')
  if (!/localUpdateArtifactRoot|DSH_MODEL_USAGE_ARTIFACT_ROOT/.test(localUpdate)) throw new Error('LOCAL-UPDATE.md must document the artifact-root knob')
  if (!/Update \(local\)|更新（本地）/.test(localUpdate)) throw new Error('LOCAL-UPDATE.md must name the update action')
  if (!/\.tgz/.test(localUpdate)) throw new Error('LOCAL-UPDATE.md must describe the local tarball')
  if (!/ledger|账本/i.test(localUpdate)) throw new Error('LOCAL-UPDATE.md must state the ledger invariant')
  if (!/implemented|已实现/i.test(localUpdate)) throw new Error('LOCAL-UPDATE.md must mark the implemented status')
  if (!/POST \/api\/dsh-model-usage\/local-update\/preview/.test(localUpdate)) throw new Error('LOCAL-UPDATE.md must document the authenticated preview POST route')
  if (!/installBundle/.test(localUpdate)) throw new Error('LOCAL-UPDATE.md must document the native installBundle RPC')
  if (!/expected: \{ name: '@local\/dsh-model-usage', version: preview\.version \}/.test(localUpdate)) throw new Error('LOCAL-UPDATE.md must pin the expected identity passed to installBundle')
  if (!/absolute DSH host-side path/i.test(localUpdate)) throw new Error('LOCAL-UPDATE.md must require an absolute host-side path')
  if (!/No atomic-rollback promise|no atomic-rollback/i.test(localUpdate)) throw new Error('LOCAL-UPDATE.md must state the no-atomic-rollback limit')
  if (!/No immediate-HMR promise|no immediate-HMR/i.test(localUpdate)) throw new Error('LOCAL-UPDATE.md must state the no-immediate-HMR limit')
  const icon = readFileSync(join(ROOT, 'icon.svg'), 'utf8')
  if (!icon.includes('<svg')) throw new Error('icon.svg must be an SVG document')
  if (/<script/i.test(icon)) throw new Error('icon.svg must not contain script')
  if (statSync(join(ROOT, 'icon.svg')).size > 256 * 1024) throw new Error('icon.svg must stay under 256 KiB')
})

test('READMEs and docs explain history, the same-package upgrade, and local update', () => {
  for (const name of ['README.md', 'README.zh.md']) {
    const text = readFileSync(join(ROOT, name), 'utf8')
    if (text.trim().length === 0) throw new Error(`${name} is empty`)
    if (!/0\.2\.11/.test(text)) throw new Error(`${name} should name 0.2.11`)
    if (!/0\.2\.9/.test(text)) throw new Error(`${name} should name the replaced 0.2.9`)
    if (!/0\.2\.8/.test(text)) throw new Error(`${name} should name the retained 0.2.8 grain contract`)
    if (!/0\.2\.7/.test(text)) throw new Error(`${name} should name the retained 0.2.7 versions modal`)
    // 0.2.9 headline must be visible in both READMEs.
    if (!/remote-update\/preview|remoteUpdateEnabled/.test(text)) throw new Error(`${name} should document the remote update surface`)
    if (!/source-manager (sub-)?modal|来源管理(子)?弹窗/i.test(text)) throw new Error(`${name} should describe the independent source-manager modal`)
    if (!/dshmu\.update\.sources\.v1/.test(text)) throw new Error(`${name} should name the bounded localStorage key`)
    if (!/(each row|每一行|per row|每条已存地址)[\s\S]{0,120}(删除|Delete)/i.test(text)
      && !/(行右端|right end)[\s\S]{0,40}(删除|Delete)/i.test(text)
      && !/(删除|Delete)[\s\S]{0,40}(行右端|right end)/i.test(text)) {
      throw new Error(`${name} should give each saved row its own delete at the row's right end`)
    }
    if (!/默认关闭|off by default|disabled by default/i.test(text)) throw new Error(`${name} should state remote preview is off by default`)
    if (!/0\.2\.6/.test(text)) throw new Error(`${name} should name the retained 0.2.6 latest check`)
    if (!/0\.2\.5/.test(text)) throw new Error(`${name} should name the retained 0.2.5 layout`)
    if (!/0\.2\.4/.test(text)) throw new Error(`${name} should name the retained 0.2.4 chart-footer row`)
    // 0.2.8's headline must appear in both READMEs.
    if (!/granularity|粒度/i.test(text)) throw new Error(`${name} should document the new total granularity switch`)
    if (!/month\|week\|day|月\/周\/日/.test(text)) throw new Error(`${name} should list the granularity values month|week|day`)
    if (!/month-segment/.test(text)) throw new Error(`${name} should name the new month-segment timeline unit`)
    if (!/1\s*[-–—~]?\s*7\s*[,，、]\s*8\s*[-–—~]?\s*14\s*[,，、]\s*15\s*[-–—~]?\s*21\s*[,，、]\s*22[\s\S]{0,60}(month[-\s]end|last day|月末|月底)/i.test(text)) {
      throw new Error(`${name} should list the four month segments 1-7, 8-14, 15-21 and 22 to month-end`)
    }
    if (!/(no|never)[\s\S]{0,80}overlap|不重叠|不会重叠|不会把同一天/i.test(text)) throw new Error(`${name} should state there is no overlap at the end day`)
    if (!/(full|whole|entire|完整)[\s\S]{0,30}(period|window|周期)/i.test(text)) throw new Error(`${name} should state the table keeps the full period`)
    if (!/cent(?:er|re)|居中/i.test(text)) throw new Error(`${name} should document the retained centred page`)
    if (!/scroll|滚动/i.test(text)) throw new Error(`${name} should document the retained vertical scrolling`)
    if (!/local-update\/latest/.test(text) || !/410/.test(text)) throw new Error(`${name} should document the retired latest check (410)`)
    if (!/local-update\/metadata/.test(text)) throw new Error(`${name} should document the new NON-SCANNING metadata route`)
    if (!/dir-required/.test(text) || !/dir-not-allowed/.test(text)) throw new Error(`${name} should document the explicit dir refusals`)
    if (!/local-update\/versions/.test(text)) throw new Error(`${name} should document the retained versions scan`)
    if (!/modal|弹窗/i.test(text)) throw new Error(`${name} should document the update dialogs`)
    if (!/(manual|手动)[\s\S]{0,140}(check|检查)/i.test(text)) throw new Error(`${name} should describe the manual footer Check`)
    if (!/sub-dialog|子弹窗/.test(text)) throw new Error(`${name} should describe the separate install/rollback sub-dialogs`)
    if (!/live.?install|直接安装/i.test(text)) throw new Error(`${name} should state older archives are never live-installed`)
    if (!/rollback|回滚/i.test(text)) throw new Error(`${name} should point older archives at the official rollback`)
    if (!/network|网络/i.test(text)) throw new Error(`${name} should state the scan makes no network requests`)
    if (!/refresh|刷新/i.test(text)) throw new Error(`${name} should document the retained refresh action`)
    if (!/default|默认/i.test(text)) throw new Error(`${name} should document the retained default path`)
    if (!/never installs|installs nothing|不安装|从不安装/i.test(text)) throw new Error(`${name} should say the checks install nothing by themselves`)
    if (!/same package|同一个包|同包/i.test(text)) throw new Error(`${name} should call this a same-package upgrade`)
    if (!/never enable|绝不要同时启用|must not/i.test(text)) throw new Error(`${name} should forbid enabling both versions`)
    if (!/usage\.jsonl|DSH_HOME/.test(text)) throw new Error(`${name} should document storage scope`)
    if (!/not installed|没有安装|scaffold|脚手架|trial|试装/i.test(text)) throw new Error(`${name} should mark this stage as not installed`)
    if (!/Update \(local\)|更新（本地）/.test(text)) throw new Error(`${name} should document the retained local update entry`)
    if (!/\.tgz/.test(text)) throw new Error(`${name} should name the local .tgz flow`)
    if (!/Esc/.test(text)) throw new Error(`${name} should document Esc to clear a pinned point`)
    if (!/click|点击/i.test(text) || !/pin|固定/i.test(text)) throw new Error(`${name} should document click-to-pin`)
    if (!/date|日期/i.test(text)) throw new Error(`${name} should document the date selector`)
    if (!/previous|上一段|上一/i.test(text) || !/next|下一段|下一/i.test(text)) {
      throw new Error(`${name} should document day/week previous/next history`)
    }
    if (!/Monday|周一/.test(text)) throw new Error(`${name} should state the Monday–Sunday week`)
    if (!/footer|页脚|底部/i.test(text)) throw new Error(`${name} should place the controls in the chart footer row`)
    if (!/pagination|分页|24/.test(text)) throw new Error(`${name} should state the chart pagination rule`)
  }
  const upgrade = readFileSync(join(ROOT, 'docs/UPGRADE.md'), 'utf8')
  if (!/same package/i.test(upgrade)) throw new Error('UPGRADE.md must describe the same-package upgrade')
  if (!/never enable both/i.test(upgrade)) throw new Error('UPGRADE.md must forbid enabling both')
  if (!/ledger path is unchanged|usage\.jsonl/i.test(upgrade)) throw new Error('UPGRADE.md must state the ledger path is unchanged')
  if (!/restart/i.test(upgrade) || !/consent/i.test(upgrade)) throw new Error('UPGRADE.md must require consent for a restart')
  // Every release this one replaces, plus the release being made now (from package.json,
  // so UPGRADE.md is checked against the actual current version at every bump).
  for (const version of ['0.1.0', '0.2.0', '0.2.1', '0.2.2', '0.2.3', '0.2.4', '0.2.5', '0.2.6', '0.2.7', '0.2.8', '0.2.9', '0.2.10', '0.2.11', '0.2.12', PACKAGE_VERSION]) {
    if (!upgrade.includes(version)) throw new Error(`UPGRADE.md must name ${version}`)
  }
  if (!/date|日期/i.test(upgrade)) throw new Error('UPGRADE.md must describe the retained 0.2.4 day/week history')
  if (!/cent(?:er|re)|居中/i.test(upgrade)) throw new Error('UPGRADE.md must describe the retained 0.2.5 centring')
  if (!/scroll|滚动/i.test(upgrade)) throw new Error('UPGRADE.md must describe the retained 0.2.5 scrolling')
  if (!/local-update\/latest/.test(upgrade)) throw new Error('UPGRADE.md must describe the retained 0.2.6 latest check')
  if (!/local-update\/versions/.test(upgrade)) throw new Error('UPGRADE.md must describe the retained 0.2.7 versions scan and modal')
  // 0.2.11's own headline in UPGRADE.md: the explicit-only discovery change, the new dialog layer, the
  // browser-storage boundary, and remote still off until the operator enables it.
  if (!/remote-update\/preview/.test(upgrade)) throw new Error('UPGRADE.md must describe the retained remote preview route')
  if (!/remoteUpdateEnabled/.test(upgrade)) throw new Error('UPGRADE.md must name the remoteUpdateEnabled switch and its default')
  if (!/not (a )?client-only|不是纯客户端|非纯客户端/i.test(upgrade)) throw new Error('UPGRADE.md must state 0.2.11 is NOT client-only')
  if (!/410/.test(upgrade) || !/local-update\/metadata/.test(upgrade)) throw new Error('UPGRADE.md must name the retired latest route (410) and the new metadata route')
  if (!/source-manager (sub-)?modal|来源管理(子)?弹窗/i.test(upgrade)) throw new Error('UPGRADE.md must describe the source-manager modal')
  if (!/dshmu\.update\.sources\.v1/.test(upgrade)) throw new Error('UPGRADE.md must name the localStorage key the rows live in')
  if (!/(package directory|插件目录|profile)[\s\S]{0,300}(not|never|不|不会)/i.test(upgrade)) throw new Error('UPGRADE.md must state the rows never touch the package directory or profile')
  if (!/(host|Host)[\s\S]{0,240}(narrows|explicit|收窄|显式)/i.test(upgrade)) throw new Error('UPGRADE.md must state the Host discovery surface narrows to explicit input')
  if (!/403 dir-not-allowed|403 `dir-not-allowed`/.test(upgrade)) throw new Error('UPGRADE.md must give the Host real dir-not-allowed status (403)')
  if (!/modal|弹窗/i.test(upgrade)) throw new Error('UPGRADE.md must describe the dialogs')
  // 0.2.8's retained change must still be described, and it is additive: the
  // pre-existing summary behaviour stays, so the doc must say what is unchanged too.
  if (!/granularity|粒度/i.test(upgrade)) throw new Error('UPGRADE.md must still describe the retained 0.2.8 total granularity')
  if (!/month-segment/.test(upgrade)) throw new Error('UPGRADE.md must name the new month-segment timeline unit')
  if (!/month\|week\|day|月\/周\/日/.test(upgrade)) throw new Error('UPGRADE.md must list the granularity values')
  if (!/summary|统计/i.test(upgrade) || !/unchanged|不变|preserved|保留/i.test(upgrade)) throw new Error('UPGRADE.md must state which parts of the statistics surface stay unchanged')
  if (!/host|HTTP/i.test(upgrade)) throw new Error('UPGRADE.md must describe the host/HTTP surface change')
  if (!/Monday|周一/.test(upgrade)) throw new Error('UPGRADE.md must state the Monday–Sunday week')
  if (!/Esc/.test(upgrade) || !/thousand|千分/i.test(upgrade)) throw new Error('UPGRADE.md must describe the retained 0.2.1 interaction changes')
  if (!/Update \(local\)|更新（本地）/.test(upgrade)) throw new Error('UPGRADE.md must describe the local update path')
})

// ---------------------------------------------------------------------------
// Public-candidate hygiene: no private workspace names, honest cost claims,
// and pack-time checks labelled as what they are. This test always runs — it is
// a PRE-PACK gate, unlike b4's tarball assertions, which need an artifact.
// ---------------------------------------------------------------------------

const GATING_FILES = [
  'README.md', 'README.zh.md', 'package.json', 'cordis.patch.yml',
  'locale/en.json', 'locale/zh.json',
  'docs/DETAIL.md', 'docs/UPGRADE.md', 'docs/LOCAL-UPDATE.md', 'docs/HISTORY.md', 'docs/THIRD-PARTY.md',
  'src/host/index.js', 'src/client/index.ts',
  'scripts/build.mjs', 'scripts/history-check.mjs', 'scripts/install-check.mjs', 'scripts/offline-check.mjs',
]
const CONTRACT_DOC_FILES = ['README.md', 'README.zh.md', 'docs/DETAIL.md', 'docs/UPGRADE.md', 'docs/LOCAL-UPDATE.md']

// Built from fragments so this file does not match its own rule.
const PRIVATE_NAME_RE = new RegExp('dsh-' + 'plugin-(?:package|open-source|bundle)|usage0\\d{2,3}-(?:ui|host|remote|cn|check|probe)', 'g')

test('gating material names no private workspace skill, agent or profile', () => {
  for (const name of GATING_FILES) {
    const text = readFileSync(join(ROOT, name), 'utf8')
    PRIVATE_NAME_RE.lastIndex = 0
    const found = text.match(PRIVATE_NAME_RE)
    if (found !== null) throw new Error(`${name}: private workspace identifier leaked: ${[...new Set(found)].join(', ')}`)
  }
})

test('the shipped docs do not advertise a local .tar.gz the strict layout refuses', () => {
  // The Host offers and previews only `<root>/v<semver>/local-dsh-model-usage-<same semver>.tgz`.
  // A remote https link still accepts both spellings, so the pattern excludes that context.
  const advertised = /(?:host|宿主机)(?:(?!https|remote|远程)[\s\S]){0,80}\.tgz[\s\S]{0,4}\.tar\.gz/i
  for (const name of CONTRACT_DOC_FILES) {
    const text = readFileSync(join(ROOT, name), 'utf8')
    if (advertised.test(text)) throw new Error(`${name}: a local .tgz/.tar.gz pair is still advertised`)
  }
})

test('the preview-boundary cost claim is exact, not a blanket "no archive read"', () => {
  // True: 400/403/404 are answered before the archive is opened. False: the two 422
  // sums/digest answers are computed FROM the archive bytes. The unqualified sentences
  // below are what used to claim otherwise.
  const blanket = /(?:^|[.\s`])a refusal costs no[\s\S]{0,6}archive read|(?:^|[.\s`])a refusal reads no[\s\S]{0,6}archive|拒绝不读归档|digest-mismatch[\s\S]{0,90}?before the archive is read/im
  for (const name of CONTRACT_DOC_FILES) {
    const text = readFileSync(join(ROOT, name), 'utf8')
    if (!/digest-mismatch/.test(text)) continue
    if (blanket.test(text)) throw new Error(`${name}: a 422 sums/digest refusal is still described as costing no archive read`)
    // The honest version must be present wherever the 422 answers are listed.
    if (!/hashing|哈希/i.test(text)) throw new Error(`${name}: must state the digest answer comes from hashing the archive bytes`)
  }
  const hostSource = readFileSync(join(ROOT, 'src/host/index.js'), 'utf8')
  if (blanket.test(hostSource)) throw new Error('src/host/index.js: the boundary comment repeats the blanket claim')
})

test('pack-time checks are labelled post-pack, and the pre-pack recipe does not claim them', () => {
  const en = readFileSync(join(ROOT, 'README.md'), 'utf8')
  const zh = readFileSync(join(ROOT, 'README.zh.md'), 'utf8')
  for (const [name, text, marker] of [['README.md', en, /post-pack/], ['README.zh.md', zh, /打包之后/]]) {
    if (!marker.test(text)) throw new Error(`${name}: the tarball whitelist check must be labelled a post-pack check`)
    if (/DOM contract,? and the\s*\n?pack whitelist|DOM 契约与[\s\S]{0,12}打包白名单/.test(text)) {
      throw new Error(`${name}: build + test:all must not claim they verify the pack whitelist`)
    }
  }
  // And the recipe says what to re-run after a pack, so a skipped trio is never a pass.
  if (!/re-run `npm test` after `npm run pack:local`|npm run pack:local` 之后要再跑一次 `npm test`/.test(en + zh)) {
    throw new Error('the docs must tell the reader to re-run the integration suite after a pack')
  }
})

test('the manual replacement steps are not stuck on an old version pair', () => {
  const upgrade = readFileSync(join(ROOT, 'docs/UPGRADE.md'), 'utf8')
  const section = upgrade.slice(upgrade.indexOf('### B. Manual replacement'))
  if (section.length < 200) throw new Error('docs/UPGRADE.md: manual replacement section missing')
  for (const stale of [/Install the 0\.2\.6 tarball/, /Remove\/disable 0\.2\.5/, /artifacts\/v0\.2\.6\//, /reinstall 0\.2\.5/]) {
    if (stale.test(section)) throw new Error(`docs/UPGRADE.md: stale upgrade command survives: ${stale}`)
  }
  if (!/<from>|<to>/.test(section)) throw new Error('docs/UPGRADE.md: the steps must use version placeholders, not one old pair')
  if (!/artifacts\/v<to>\/local-dsh-model-usage-<to>\.tgz/.test(section)) {
    throw new Error('docs/UPGRADE.md: the steps must point at the packed layout this tree produces')
  }
  if (!/0\.2\.11/.test(section) || !/engines\.dsh/.test(section) || !/>=0\.2\.2-0 <0\.3\.0/.test(section)) {
    throw new Error('docs/UPGRADE.md: the steps must name the current release and its engines range')
  }
})
