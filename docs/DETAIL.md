# Model usage 0.2.16 — plugin detail

*This page documents the 0.2.16 package in development. 0.2.16 inherits the 0.2.13 → 0.2.14 → 0.2.15 surface
unchanged and changes ONE thing about how the chart is drawn: the totals line stops being styled as a special
case (see the "0.2.15 makes that totals series operable" and "0.2.16 stops styling that series apart" paragraphs
under the timeline contract below). Unlike 0.2.12 — a packaging release whose
host and client were the 0.2.11 contract unchanged — 0.2.13 changes both halves: the trend chart
gains an optional **totals series** (`incomplete` when every model in a bucket is unknown, a real
zero when the bucket had no request, a zero-valley polyline between the numeric points of one
provider × model series, and no invented point for leading/trailing, off-page, pre-enablement or
future buckets; an explicit `null` still means unknown and adds no token to a tooltip or a
subtotal), and the update dialog gains a **GitHub Releases** source. Everything the sections below
describe about the 0.2.11 discovery contract is still exactly what 0.2.13 ships — and what 0.2.16 ships,
because 0.2.16 moves no Host surface at all and its `src/host/index.js` is byte-for-byte the verified
0.2.14 host. For 0.2.13 the host surface is **nine exact routes** instead of seven: the retained set plus
`POST /api/dsh-model-usage/remote-update/releases` (one GET to the fixed host `api.github.com`,
listing only — it downloads no asset) and `POST /api/dsh-model-usage/remote-update/release-preview`
(release lookup, then at most one bounded `.tgz` and one bounded `SHA256SUMS.txt`, digests
cross-checked, staged privately, never extracted, never installed). Both are POST-only, both run
the connection fence first, and neither has an unauthenticated or implicit form. The new row-config
key `remoteUpdateAllowedRepos` holds exact `owner/repo` entries only; a non-empty configured list
**replaces** the default `kliog/dsh-model-usage` and can never widen it by prefix or wildcard; a
refusal for the named address costs no request, and a redirect into an unlisted repository is refused at that hop, so that repository is never contacted. `GET /api/dsh-model-usage/remote-update/status` stays read-only and
network-free while gaining `repos`, `releasePaths`, `releaseLimits` and the `no-repos` reason value.
The local half does not move: `dir` required, `dir-not-allowed` for a directory the host did not
derive, non-scanning `local-update/metadata`, `local-update/latest` retired at 410.
The 0.2.13 client and UI lanes had landed: the totals-series markers (`data-dshmu-total`,
`data-dshmu-total-partial`) and the releases/browse surface above are the shipped ones, pinned by
`b14`/`b15` and by `test/client/check.mjs` + `test/client/chart213.mjs`. **For 0.2.16 the totals-node
interaction has landed (0.2.15) and its styling special case has been removed in `src/client/index.ts`
(`312834e8…`, 514 087 B); the client lane reports its suite green on that exact file (136 + 24 = 160 pass /
0 fail, three of them new v0.2.16 cases), and this metadata lane re-runs nothing on its behalf. What has NOT
run in this tree is everything else: `node scripts/build.mjs`, `npm run test:host`, `npm test` and any pack —
so the integration half of the paragraph above is still a contract to be proven, not a verified result, and
this release is neither built nor packed.** The 0.2.16 Host is the
0.2.14 Host byte-for-byte (`sha256 e255666d…f638`, 253 797 B) — the same file 0.2.15 shipped — so every
route, code and gate in this document is the 0.2.14 evidence carried forward, not a fresh 0.2.16 claim.*

A native statistics page for the DSH web GUI's model usage. The plugin mounts
one host plugin and one browser panel; there are no agent tools, no model
surface, and no configuration fields in the usage-statistics feature.

0.2.11 is an **in-place upgrade of the same package** (`@local/dsh-model-usage`,
row id `dsh-model-usage`): it replaces 0.2.10 (which replaced 0.2.9, 0.2.8, 0.2.7,
0.2.6, 0.2.5, 0.2.4, 0.2.3, 0.2.2, 0.2.1, 0.2.0 and 0.1.0) rather than living beside
it. Versions must never be enabled at the same time.

**0.2.11 is NOT a client-only release.** The statistics surface, the preview route and
both remote routes are unchanged, but the *discovery* surface deliberately narrows so
that no check source is implicit any more:

| Route | 0.2.10 | 0.2.11 |
|---|---|---|
| `GET /api/dsh-model-usage/summary` | 200 / 400 | unchanged |
| `POST /api/dsh-model-usage/local-update/preview` | `{path}` | body unchanged; the accepted path is now bounded to a `v<semver>/…tgz` of a host-allowed root with a matching `SHA256SUMS.txt` |
| `GET /api/dsh-model-usage/local-update/versions` | no parameters; scanned the Host's own root | **`dir` is REQUIRED** — no argument is `400 dir-required` with **zero filesystem access**, an unlisted directory is `403 dir-not-allowed` |
| `GET /api/dsh-model-usage/local-update/metadata` | — | **new, non-scanning**: `{package, currentVersion, discovery:"explicit", localUpdateCheck, allowedRoots:[{path, origin}]}` |
| `GET /api/dsh-model-usage/local-update/latest` | 200 `{update}` / `{update:null}` | **retired — `410` for every method** |
| `POST /api/dsh-model-usage/remote-update/preview`, `GET …/remote-update/status` | opt-in, bounded | unchanged, still **off by default** |

`scripts/build.mjs` no longer asserts host equality with 0.2.10 (that was 0.2.10's
gate); it asserts this exact surface instead with `verifyHostSurface()`: the route
vocabulary is the seven paths above and nothing else, the five versions refusal codes
(`dir-required`, `dir-invalid`, `dir-not-allowed`, `dir-unavailable`,
`versions-failed`) are all present, the `410` retirement is present, every `node:`
builtin the host imports was already imported by 0.2.10 (a strict subset),
`node:child_process` is absent, the outbound request call-site count did not grow, and
the retained trust tokens (`remoteUpdateEnabled`, `remoteUpdateAllowedHosts`,
`remoteUpdateMaxBytes`, `remoteUpdateTimeoutMs`, `digest-mismatch`, `localUpdateCheck`,
`SHA256SUMS.txt`) survived. Behaviour is proven by b9 (retirement), b10 (the explicit
`dir` scan), b15/b16 (the single Check and the explicit-source rules) and b12/b13
(remote surface untouched).

**What changes in the dialog, in three rules:**

1. **Exactly one Check.** The main dialog footer holds exactly two buttons —
   `更新来源与自定义路径` / *Update sources & custom path* and, last, `检查` / *Check*.
   The source-manager modal has no Check of its own. 0.2.10's separate
   `检查最新本地版本` (check latest) and `重新读取版本列表` (reload versions) controls are
   **removed** — the buttons, their DOM markers (`data-dshmu-latest-action`,
   `data-dshmu-versions-action`, `.dshmu-update-latest*`,
   `.dshmu-update-versions-reload`), their locale keys and the explanatory paragraph
   are gone from the client source, not hidden; the main dialog declares
   `data-dshmu-dialog-explanatory="false"` and carries **no** `aria-describedby`.
2. **No implicit source, ever.** With zero saved rows the version list is **empty**, the
   add-source prompt (`data-dshmu-update-empty="no-sources"`) shows and the single Check
   is **disabled**. Check walks **only** the rows the user added. Nothing seeds the list:
   not the default artifacts root, not the Host's own scan root, not
   `metadata.allowedRoots` — those appear **only** as an explicit `添加此目录` /
   *add this directory* suggestion button (`data-dshmu-source-action="suggest-add"`, **removed in 0.2.13**)
   inside the source-manager modal, and only that click writes a row. **0.2.13 replaces that button with a bounded
   local-browse layer:** `data-dshmu-source-action="browse"` opens a third modal over the still-mounted,
   now-`inert` source manager; its `data-dshmu-browse-action="list"` is the only thing that reads a
   directory, one `?dir=` per explicit click and only for a path present in `metadata.allowedRoots`
   (anything else is refused client-side as `not-allowed`, before any fetch); `"choose"` writes only
   the draft input and `"cancel"`/Esc keeps it, so **allowedRoots are never auto-added and Add stays
   the only writer of a saved row**. Opening the layer costs zero requests. **Even an existing
   local archive directory has to be added by hand.**
3. **Install and rollback stay their own sub-dialogs.** A newer archive opens
   `确认本地更新` (*Confirm local update*, buttons `确认更新` / `返回`); an older archive
   opens the rollback guide (`知道了`) and is never live-installed. The main version list
   stays mounted and **keeps its scroll position**, the background goes `inert`, and
   `Escape` closes only the top layer.

Nothing is automatic anywhere in this release: no automatic network request, no
automatic retry, no automatic install. Adding, opening and deleting a saved row
perform **no network request at all**, page load and dialog opens perform none,
and remote preview stays **off by default** behind `remoteUpdateEnabled`.

**0.2.8 changed the chart time grain and nothing else; 0.2.9 and 0.2.10 changed only
the update dialog; 0.2.11 changes the update dialog and the discovery routes, and
retains that grain.**
The retained 0.2.8 grain has two parts, both on the trend chart:

1. The **total** window gains an optional grain switch. `GET /api/dsh-model-usage/summary`
   accepts `granularity=month|week|day` and honours it **for `period=total` alone**;
   an unknown or empty token, or a grain paired with `day`/`week`/`month`, is a
   `400` raised by parameter validation **before the ledger is read** — never a
   silently ignored query parameter. A supplied grain is echoed as a top-level
   `granularity` key; an omitted one is not echoed at all, so the 0.2.7 total
   body (key order included) is reproduced byte-for-byte. `timeline.unit` gains
   `week`, a 7-day **Monday–Sunday** civil week, beside the preserved `month`,
   `day` and `hour`. A total grain of `month` charts **natural months** — the unit
   stays `month`, identical to the 0.2.7 default.
2. The **month** window's own chart stops being day-by-day. It now renders the
   four fixed within-month segments under the new unit `timeline.unit =
   'month-segment'`: days **1–7, 8–14, 15–21, 22 to the last day of that
   month** (the fourth segment is the 22–month-end segment). 0.2.7 bucketed that window per day (unit `day`), which put up to 31
   points across two pages; one month is now at most four points and always fits
   a single page.

Both changes sit inside the same two invariants the user approved: **paging stays
24 buckets per page at every grain**, and **the table always aggregates the full
selected period** — independent of the chosen grain, of the month-segment shape,
and of the chart page. The segment bounds are half-open, and the fourth segment
is length-driven (28–31 days) rather than a fifth bucket, ending exactly at the
next month's first local midnight; that is what guarantees **no day is counted in
two neighbouring buckets, i.e. no overlap at the chart's end day**.

Everything else is **retained**: 0.2.7's `GET /api/dsh-model-usage/local-update/versions`
scan (now behind a required `dir`), the local-sources modal, the 0.2.2
preview → explicit confirmation → native `installBundle` flow, the optional
`date=YYYY-MM-DD` day/week windows, the 0.2.5 page layout (centred full page with
vertical scrolling), the ledger format and path, the slot registration and the
page key. What is **not** retained is 0.2.6's `GET /api/dsh-model-usage/local-update/latest`
discovery route: 0.2.11 retires it to `410` for every method, together with its Refresh
action and the default path it used to fill, because that route was the one implicit
local source left. Unlike 0.2.10 (client-only, host byte-equivalent to 0.2.9), **0.2.11
does change the host** — `dir` becomes required, the non-scanning `metadata` route is
added, and `latest` is retired — while the statistics, preview and remote surfaces stay
exactly as 0.2.10 shipped them. `scripts/build.mjs` enforces that shape with
`verifyHostSurface()` (route vocabulary, the five `dir` codes, the `410`, no new `node:`
import, no new outbound call site, the retained trust tokens), and `test/integration/b4`
re-checks the packed artifacts, and the predecessor archives only through
`npm run check:history`, which needs an external fixture root and skips with a stated reason
without one. Behaviour *and* shape are what this release
preserves elsewhere; `test/integration/b11` measures the grain end to end, `b14` the
dialog inheritance, and `b15`/`b16` the 0.2.11 single-Check and explicit-source rules.

## Update dialogs (0.2.11): one Check, explicit sources only, layered sub-dialogs

0.2.11 changes the client's update-dialog layer **and** the two discovery routes. The
statistics windows, the chart grain, the table, the ledger, the preview route and both
remote routes are retained from 0.2.10 **unchanged**; `versions` keeps its answer shape
but now requires `dir`, `metadata` is added and non-scanning, and `latest` is retired to
`410`. No trust gate is relaxed: the allow-list, the size/timeout/redirect bounds, the
staging + SHA256 comparison, `localUpdateCheck` and "nothing installs on read" all stay
exactly where 0.2.9 and 0.2.10 put them.

### The layers, and how you move between them

| Layer | Node (assertable) | Opened by | Closed by |
|---|---|---|---|
| Main update dialog | `.dshmu-dialog-backdrop--main[data-dshmu-dialog-state="open"][data-dshmu-dialog-layered="true|false"]` > `.dshmu-dialog[role="dialog"]` | the panel's Update (local) entry | its own close control |
| Source manager (sub-dialog) | `.dshmu-subdialog-backdrop[data-dshmu-subdialog-state="open|open-busy"][data-dshmu-subdialog-layer="sources"]` > `.dshmu-subdialog[data-dshmu-subdialog][role="dialog"][aria-modal="true"][aria-labelledby][aria-describedby]`, wrapper `.dshmu-dialog-layer[data-dshmu-dialog-layer="sources"]` | footer button `.dshmu-update-sources[data-dshmu-update-action="sources"]` (`更新来源与自定义路径`) | `.dshmu-source-done[data-dshmu-source-action="done"]` (`完成`) or `data-dshmu-subdialog-action="close"` |
| Install confirmation (sub-dialog) | `.dshmu-update-confirm-dialog`, layer `data-dshmu-dialog-layer="confirm"` | a row's Install button (`aria-haspopup="dialog"`) | `data-dshmu-confirm-action="install"` (确认更新) or `="back"` (返回) |
| Rollback guide (sub-dialog) | `.dshmu-update-rollback-dialog[data-dshmu-rollback-version]`, layer `data-dshmu-dialog-layer="rollback"` | an older row's Install button | `data-dshmu-rollback-action="dismiss"` (知道了) |

While any sub-dialog is open the main dialog gets `inert` (empty attribute)
plus `data-dshmu-dialog-inactive="true"`, and its key handler and backdrop
mouse handler return immediately: the background is not interactive.
`.dshmu-dialog-layer` is `display: contents`, so **no new scroll container is
introduced** and the version list keeps being scrolled by the element that
already scrolled it. `Escape` closes only the top layer, never the whole stack.

**Retired in 0.2.10 and removed in 0.2.11:** 0.2.9's folded single-input source area — the
`<details>` block, its single address field and its per-keystroke hint — is no
longer folded and no longer folded away: it is retired completely and the
element never appears in the DOM. Addresses are now *managed*, not typed once.

### The source-manager modal: explicit rows only, one delete per row

`ul.dshmu-source-list[data-dshmu-source-list="true"][data-dshmu-source-count]`
holds **one `li.dshmu-source-row` per saved address — and only the addresses the user
added**. The list is **never seeded**: not with the default artifacts root, not with the
Host's own scan root, not with a value from `metadata.allowedRoots`. Those roots appear
**only** as explicit `添加此目录` / *add this directory* buttons
(`data-dshmu-source-action="suggest-add"`, **removed in 0.2.13**) rendered inside this modal, and a row is
written only when the user clicks one or types one. Each row is indexed
`data-dshmu-source-row="0…n"`, carries its own `data-dshmu-source-value="<saved value>"`
and is classified `data-dshmu-source-kind="dir|archive|remote|invalid"` — `dir` is an
absolute host directory (checked through `versions?dir=`), `archive` an absolute host
`.tgz` file in the strict layout (checked through `preview`), `remote` an `https` archive address
(`.tgz` or `.tar.gz`).
0.2.10's single `local` kind is split into `dir` and `archive`, so a directory can never
be sent to the file-preview route and a file can never be sent to `versions`. Inside a
row: `span.dshmu-source-value` with the address text and, **at the row's right end**,
its own `button.dshmu-source-delete[data-dshmu-source-action="delete"][data-dshmu-source-index]`
(`删除`, tooltip `update.sourceDeleteAria` = `删除第 {index} 条地址`) plus the
`edit` / `edit-save` / `edit-cancel` controls. **Editing or deleting a row drops exactly
that source's previously merged result rows** — every version row carries the same
`data-dshmu-source-value`, so the removal is provable and never touches another row.
Below the list sits one compact add block
`.dshmu-source-add[data-dshmu-source-block="add"]` = `input#dshmu-source-input.dshmu-source-input[data-dshmu-source="draft"]`
plus `button.dshmu-source-add-btn[data-dshmu-source-action="add"]` (`添加`), with
a refusal line `.dshmu-source-error[data-dshmu-source-error]` (`role="alert"`),
an empty state `.dshmu-source-empty`, and a saved-count line
`.dshmu-source-count` (`update.sourcesCount` = `已保存 {count} / {max} 条`).

The modal's description element carries `data-dshmu-source-storage-key` (the key
below) and `data-dshmu-source-max`; when the browser offers no usable storage the
manager answers `data-dshmu-source-available="false"` and says so
(`update.sourcesVolatile`) — the rows then live in the page session only, and
nothing is ever written into the plugin's package directory or the profile.

### Storage: one bounded plugin-scoped key; credentials are never persisted

| Item | Value |
|---|---|
| Key | `dshmu.update.sources.v1` (browser `localStorage`, one key) |
| Shape | `{ "version": 1, "items": [ "<address>", … ] }` |
| Row cap | **at most 20 rows** per stored list (`update.sourcesTruncated` when the saved list already held 20) |
| Length caps | one host-side archive path ≤ **4096** chars; one `https` archive URL ≤ **2048** chars |
| Accepted forms | an absolute DSH host directory, an absolute DSH host path ending in `.tgz` (a `.tar.gz` spelling is not the layout this Host can preview), or an `https://` archive address ending `.tgz` / `.tar.gz` |
| Refused | anything carrying credentials (`user:pass@`), a `?query`, a `#fragment`, whitespace or control characters, a non-`https` scheme, or a value that is neither of the two accepted forms |

A refused value is **rejected and counted, never written** — it is refused before
the write and refused again after the read, so credentials and query tokens are
never persisted, never stored and never re-rendered: an address carrying
credentials, a query or a fragment is rejected and counted and never persisted.
Duplicate addresses are refused with `update.sourceErrorDuplicate`, an
over-cap add with `update.sourceErrorLimit`, an unusable store with
`update.sourceErrorStorage`. Entries that fail re-validation on read are dropped
and reported by `update.sourcesDropped` (`已忽略 {count} 条…`), never restored into
the list.

**add, edit, delete and close perform no network request at all** — no
fetch, no timer, no file read: those actions touch in-memory state and
`localStorage` only, and a delete changes only this local list (it deletes no
file and uninstalls nothing; `update.sourcesStorageNote` says exactly that).

### Check (检查): the only action — manual, serial, bounded, explicit rows only

The main dialog footer is `footer.dshmu-update-footer[data-dshmu-update-footer="true"][role="group"]`
and holds exactly two controls, in this DOM order: the source button above, then
`button.dshmu-update-run[data-dshmu-update-action="check"]`. So **Check is the
last (right-most) button in the footer**, immediately beside the source button —
it is a manual action (`update.checkTip`), never automatic.

A run walks **only the saved rows, in row order**. There is **no default candidate**
any more: 0.2.10 walked "the current default path plus the saved rows", and 0.2.11
removed the implicit first entry, so an existing local archive directory is checked
**only if the user added it as a row**. Each kind maps to exactly one route:

| Saved row (`data-dshmu-source-kind`) | Route | Request |
|---|---|---|
| `dir` — an absolute host directory the user added | `GET /api/dsh-model-usage/local-update/versions?dir=<that directory>` | read-only scan, `dir` required |
| `archive` — a saved absolute `.tgz` host path | `POST /api/dsh-model-usage/local-update/preview` | body `{ "path": … }` (unchanged; the route accepts only the bounded layout described below) |
| `remote` — a saved `https://` archive address | `POST /api/dsh-model-usage/remote-update/preview` | body `{ "url": … }` (unchanged) |

The single footer Check reaches only the unchanged authenticated Host routes — no new
route is introduced for it, and no response field is invented client-side.
Every kind maps to exactly one unchanged authenticated route: `dir` → `versions?dir=`,
`archive` → the 0.2.2 `POST /api/dsh-model-usage/local-update/preview`, `remote` → the
0.2.9 `POST /api/dsh-model-usage/remote-update/preview`. 0.2.11 adds no route of its own
to the check beyond the metadata read, changes no response field the client depends on,
and relaxes no trust gate; since 0.2.14 the fence is the carrier's own admission (`auth: 'required'`, unauthenticated requests answered 503/401/403 before the handler, owner refusal 403 `{error:'forbidden',message:'owner access required'}`), the same
allow-list, size, timeout and redirect bounds and the same staging + SHA256 comparison
answer as in 0.2.10.

A no-argument `versions` call no longer exists as a code path (`400 dir-required`), and
`GET /api/dsh-model-usage/local-update/latest` is **retired with `410`**: the client
source contains neither string, and `LATEST_ENDPOINT` is gone. The read-only
`GET /api/dsh-model-usage/remote-update/status` route stays on the Host **but the 0.2.11
client never calls it and never polls it**. The client's whole route vocabulary is these
five paths (`/summary`, `/local-update/metadata`, `/local-update/preview`,
`/local-update/versions`, `/remote-update/preview`); `scripts/build.mjs` fails the build
if the client references any route the Host does not serve, and fails it again if the
vocabulary is not exactly those five.

Bounds: **at most 20 candidates** per run (extra ones are reported by
`update.runTruncated`, and only the first 20 are checked), **one request in
flight** — strictly serial, each candidate awaited before the next — and late
results from a previous run are discarded by token when the dialog closes or a
new run starts. There is no automatic retry and no queue that survives a close.
Nothing installs during a run (`update.runNoInstall`: *check only reads and
validates, it never installs and never retries automatically*).

The run reports itself in `section.dshmu-update-run-block[data-dshmu-run-state="idle|running|done"]`
(`role="status"`, `aria-live="polite"`, `update.runAria`) with the counters
`data-dshmu-run-done` / `-total` / `-ok` / `-failed` / `-dropped` / `-merged`, a
per-candidate failure line `data-dshmu-run-failure[-code][-kind]` carrying the
Host's bounded failure code, `data-dshmu-run-failures-hidden` when the list is
clipped, and `update.runSummary` as an
`检查完成：成功 N 条，失败 M 条，忽略 K 条` / `N succeeded / M failed / K ignored`
summary. A partially failed run still shows every success: one row's failure can never
hide another row's result, and each refusal is attributed to the saved row that produced
it (`data-dshmu-source-value`), so a directory the Host refuses (`dir-not-allowed`,
`dir-invalid`, 404 `dir-unavailable`) is reported against that row without cancelling the
others. 0.2.10's `update.runListingFailed` default-listing line is gone with the
implicit listing.

### Merging results: only validated rows, provenance by attribute

Only a strictly validated Host answer becomes a displayed row: `name` must be
`@local/dsh-model-usage`, `version` must be strict SemVer, and `spec` must be a
validated staged or local archive spec — an install spec the page may hand to
the official RPC, never a typed address. Merged rows are de-duplicated by the
Host's authoritative name/version/spec triple; the display is capped at 200 rows
and anything beyond it is counted, not rendered. Illegal entries are counted and
**never** enter the DOM.

Provenance is exposed as attributes and a per-row note rather than as a badge, and in
0.2.11 every provenance value names the **explicit saved row** that produced it:
a row is `tr[data-dshmu-version][data-dshmu-status="current|newer|older|unknown"][data-dshmu-origin="dir|archive|remote"][data-dshmu-source-value][data-dshmu-selected]`.
0.2.10's `listing` origin — the implicit default local list — is **gone**, and so is
`update.rowOriginListing`: nothing can appear in the table without a saved row behind it.
Its install button carries `data-dshmu-install-origin` (the same value) plus
`data-dshmu-install-channel="preview|checked"` (`preview` for a checked directory row,
`checked` for an archive or remote row) and `data-dshmu-install-target`
(the version). The path cell's note is `update.rowOriginDir` (the directory the user
added, listed read-only through `versions?dir=`), `update.rowOriginArchive` (this run's local archive
preview — the Host verified it and supplied the install spec) or
`update.rowOriginRemote` (this run's remote preflight — the Host downloaded and
verified it, and what installs is the **locally staged archive, not the
address**). Outside the table, `update.rowsCount` states how many installable rows the
run produced and repeats that each still needs its own explicit confirmation, and
`data-dshmu-versions-rows` carries the displayed row count. The newest / current
/ older labels and the newest-first row ordering are unchanged from 0.2.10;
`重新读取版本列表` (Reload) and `检查最新本地版本` (check latest) are **removed** — with the
implicit default listing gone, a refresh is simply another click of the single Check.

### Install and rollback: each in its own sub-dialog, scroll and focus preserved

A `newer` row's Install opens a **separate** confirmation sub-dialog — title
`确认本地更新` / "Confirm local update" (`update.confirmTitle`), accessible name
`本地更新确认` (`update.confirmAria`) — showing the
Host-returned preview (`[data-dshmu-confirm-target]`, and
`.dshmu-update-preview[data-dshmu-origin]` for the staged local path / bytes /
digest). It offers `确认更新` / Update (`data-dshmu-confirm-action="install"`) and
`返回` / Back (`="back"`). **Only the explicit 确认更新 hands the official
`pluginManager.installBundle` RPC that validated staged or local spec**, with the
same expected name/version identity checks as before; a row's typed or stored
address is never a spec.

An `older` row opens a **separate** rollback-guide sub-dialog (回滚指引 /
rollback-guide: `.dshmu-update-rollback-dialog`, `update.rollbackAria` =
官方回滚说明, `[data-dshmu-rollback-version]`) whose only control is `知道了`
(`data-dshmu-rollback-action="dismiss"`). It explains the official
remove-then-install order with the archived older tarball and its
`SHA256SUMS.txt`, and **sends no install RPC at all** — an older archive is never
live-installed. A row whose running version could not be read is not installable
(`update.installUnknownTip`) rather than being guessed at — the running version comes
from `local-update/metadata` or from a checked `dir` answer, never from a scan the user
did not ask for.

Neither step is an inline block any more, and that is the point: the main dialog
stays mounted, the version list is not rebuilt, **its scroll position is
preserved** and focus returns to that same row's install button when the
sub-dialog closes. `update.subdialogCloseTip` states the Esc rule in the UI
itself. Both sub-dialogs are inert-blocking, top-layer-only, and never chain a
network request or an install on close.

### Both kinds still finish in an explicit native confirmation

Classification is unchanged from 0.2.9 — it now just runs over saved rows instead
of one typed value:

| Row value | Classified as | What Check does |
|---|---|---|
| absolute DSH host path ending in `.tgz` | local archive | POST `/api/dsh-model-usage/local-update/preview` (same body, bounded path); a `.tar.gz` spelling is classified invalid and is never sent |
| `https://…` archive address | remote archive | POST `/api/dsh-model-usage/remote-update/preview` |
| bare `github.com/<owner>/<repo>` | remote, normalised to `https://` before sending | the same remote POST; the Host accepts only a release asset link, so a repository page answers `unsupported-form` |
| anything else, or over the length limit | refused at save time; never stored | no request is made at all |

**Archive links only.** The remote source accepts a direct archive link ending in
`.tgz` or `.tar.gz`. It is not a repository fetcher, a release-page reader, a Git
URL resolver, a package-name lookup or a local-path bridge. `github.com` is
trusted only in the exact `/owner/repo/releases/download/<tag>/<asset>.tgz`
shape; a repository home, a `/releases` page, a tag page or a source archive is
answered `400 unsupported-form` rather than guessed at. Other allow-listed hosts
accept any `https` path with that archive suffix.

Check only produces a preview; only the operator's 确认更新 hands the
Host-produced `spec` to the unchanged `pluginManager.installBundle` flow with the
retained expected identity. A stored address is never an install spec, and the
page never assembles one. The browser never contacts a remote host directly: a
remote Check is one same-origin POST, and the install RPC receives the staged
local `file:` spec. A remote URL can never reach the local preview route (which
requires an absolute path), and a local path can never reach remote preview
(which requires `https:`).

### Remote preview routes (introduced in 0.2.9, unchanged in 0.2.10 and 0.2.11)

```
POST /api/dsh-model-usage/remote-update/preview
  body: exactly { "url": "<https .tgz/.tar.gz address>" }
        (application/json, body <= 4 KiB, url <= 2,048 chars)
-> 200 { "spec": "file:/…/model-usage/remote/local-dsh-model-usage-0.3.0-<sha256>.tgz",
         "name": "@local/dsh-model-usage", "version": "0.3.0",
         "source": { "kind": "remote", "host": "github.com",
                     "path": "/owner/repo/releases/download/v0.3.0/model-usage.tgz" },
         "archive": { "filename": "local-dsh-model-usage-0.3.0-<sha256>.tgz",
                      "bytes": 123456, "sha256": "<64 hex>", "reused": false } }
GET /api/dsh-model-usage/remote-update/status
-> 200 { "enabled": false, "reason": "disabled",
         "hosts": ["github.com", "objects.githubusercontent.com"],
         "maxBytes": 16777216, "timeoutMs": 15000 }
```

- The POST body must be exactly one object with one `url` string; extra keys,
  an array, a non-string, an empty body, a non-JSON body or a missing
  `Content-Type: application/json` is refused before any network work.
- `spec` is the absolute `file:` path of the archive **this Host staged and
  validated**; it is the only value the page may pass to `installBundle`.
  `name` is `@local/dsh-model-usage`; `version` is strict SemVer and strictly
  newer than the running copy, under the same identity, bundle and newer-than
  rules as the local preview. `source.host`/`source.path` carry only the initial
  address's host and pathname (never a query string or fragment).
  `archive.sha256` is the Host's own digest of the downloaded bytes; it is a
  **comparison digest, not a signature or an authenticity guarantee**.
- The GET is read-only and network-free: it reports the effective switch, the
  effective allow-list and the effective bounds. `reason` is `disabled` when
  `remoteUpdateEnabled` is not exactly `true`, `proxy-unsupported` when a proxy
  environment variable is set, otherwise `null`; `enabled` is true only when the
  switch is on and `reason` is `null`. The `no-hosts` reason exists in the answer
  shape, but this build's normaliser always falls back to the default hosts, so
  it does not occur in practice.
- Both routes sit behind the same `connection.requestRejection` fence as the
  summary and local-update routes: a rejected connection is a bare empty 401/403
  before the method check. Non-POST preview is `405` + `Allow: POST`; non-GET
  status is `405` + `Allow: GET`. Success bodies are `Cache-Control: no-store`.

### Remote is off by default — as enforced

- Unless the raw row config contains **`remoteUpdateEnabled: true`** (the boolean
  `true`, not a truthy string), the Host makes **no outbound request at all**.
  The preview route answers `503 remote-disabled` without reading the body; the
  status route answers `enabled: false`. Absence, `"true"`, `1` and every other
  value keep it off.
- Page load, opening the dialog, typing, rendering the version list and every
  automatic refresh are network-free. The remote POST runs only after the
  operator presses **Check**, and nothing runs automatically or on a timer.
- The 0.2.7 **`localUpdateCheck`** switch still governs only the local scans
  (`local-update/versions`, and `local-update/latest` until 0.2.11 retired it to `410`).
  It does **not** enable or
  disable the remote routes, and the remote routes do not change
  `source.kind: 'local'` in the versions payload.
- The three local routes (`local-update/preview`, `latest` while it existed, `versions`) make no
  network request and never install. Remote preview is the only facility in this
  plugin that can make an outbound request.

### Allow-list — as enforced

- Default hosts: exactly **`github.com`** and
  **`objects.githubusercontent.com`** (GitHub's release-asset store, which the
  first host redirects to).
- `remoteUpdateAllowedHosts` is an array read from the raw row config. Each
  candidate is trimmed, lower-cased, stripped of surrounding brackets, and
  accepted only if it contains a dot and matches
  `[a-z0-9][a-z0-9._-]{0,252}`; entries containing `*` or `@` are dropped.
- If at least one valid entry remains, that list **replaces** the default list
  entirely — it does **not** extend it. In particular, a custom list that expects
  a GitHub release to redirect must also contain `objects.githubusercontent.com`,
  or the redirect hop is refused. If no valid entry remains, the default list is
  used.
- Matching is exact host equality; there is no wildcard, suffix or subdomain
  matching. The URL must be `https:` on the default port (443), with no access
  information (`user:pass@`), no bare IP literal and no local-only name suffix
  (`.local`, `.internal`, `.localhost`, `.localdomain`, `.home.arpa`,
  `.intranet`, `.lan`). A host that resolves to a private, link-local, metadata,
  CGNAT, unique-local, multicast or reserved address is refused
  (`address-blocked`) at connect time, and only public answers are used.
- Redirects are followed at most **3** times and every hop is re-validated
  against the same allow-list, port, `https:` and local-address rules. A
  configured proxy (`HTTPS_PROXY`/`https_proxy`/`ALL_PROXY`/`all_proxy`) is
  refused with `502 proxy-unsupported` — it is never bypassed.

### Size, time and concurrency bounds — as enforced

- `remoteUpdateMaxBytes` caps the **compressed** archive; the default and the
  hard ceiling are **16 MiB**. A configured value is clamped into
  `1 KiB … 16 MiB`, so a larger number still caps at 16 MiB. The archive reader
  separately bounds the expanded tar stream to 32 MiB and the manifest to
  256 KiB.
- `remoteUpdateTimeoutMs` is the deadline for each HTTPS request; default
  **15,000 ms**, clamped to `3,000 … 60,000`. At most one remote preview is in
  flight (`409 busy`), and only one archive is fetched per accepted request.
- Nothing is extracted or executed, no child process is spawned, no build
  script is enabled, and the plugin never installs, restarts or enables anything
  by itself.

### Pins — as enforced

- `remoteUpdatePins` is an optional object mapping a SemVer version string to a
  64-hex SHA256. Only entries whose key is valid SemVer and whose value is
  64 hex digits are accepted; malformed pairs are silently ignored (they do not
  become errors). A version with no entry is simply not pinned.
- After the download, the Host reads the archive's own `package.json` version.
  If that version has a pin, the Host's computed SHA256 must equal it, or the
  request fails `422 digest-mismatch` and the staged file is not offered for
  install.
- A pin is a **comparison digest, not a publisher signature**. It proves only
  that the bytes match the digest the operator wrote down; it does not prove who
  published them, and it is not a substitute for `https`, the host allow-list or
  the explicit confirmation.

### Staging and install

- Verified bytes are written under the plugin's own data directory:
  `<dataDir>/remote`, by default **`$DSH_HOME/model-usage/remote`**
  (`config.dataDir` overrides the parent). The directory is mode `700`, files are
  mode `600`, and the name is
  `local-dsh-model-usage-<version>-<sha256>.tgz`.
- A staged archive is reused only when its existing bytes hash to the same
  digest. Only this plugin's own `.part-*.tmp` files older than 30 minutes are
  cleaned up; a staged archive is never auto-deleted, because the profile
  dependency that an official install records points at it.
- After staging the Host re-runs the unchanged local validation (same package,
  declared bundle, valid SemVer, strictly newer), and returns the `file:` spec.
  The operator's explicit confirmation then invokes the official
  `pluginManager.installBundle`; preview alone installs nothing.

### Remote error codes

| Status | `error` | When |
|---|---|---|
| 400 | `invalid-request`, `invalid-url`, `unsupported-form`, `address-blocked` | malformed body; non-https/default-port/userinfo/IP/local-name; repository/release page or non-archive suffix; blocked DNS answer |
| 404 | `remote-not-found` | upstream 404 or 410 |
| 405 | — | non-POST preview / non-GET status, with `Allow` |
| 409 | `busy` | another remote preview is already running |
| 413 | `too-large` | request body or archive over the configured cap |
| 415 | `unsupported-media-type` | preview body is not `application/json` |
| 422 | `invalid-archive`, `wrong-package`, `invalid-version`, `not-bundle`, `not-newer`, `digest-mismatch` | downloaded/validated archive fails a local rule or a pin |
| 500 | `remote-failed` | unexpected internal failure while answering |
| 502 | `remote-unreachable`, `proxy-unsupported` | transport/redirect failure, or a proxy is configured |
| 503 | `remote-disabled`, `staging-unavailable` | switch off, or the private staging directory is unusable |
| 401/403 | — | fence rejection, empty body |

Every JSON error body is `{ "error": …, "message": … }` with a fixed sentence:
the request URL is never echoed and no upstream response text is relayed.

## Chart time grain (0.2.8, new)

### The unit table

`timeline.unit` is one of `month | week | day | month-segment | hour`.

| Request | `timeline.unit` | Bucket | Note |
|---|---|---|---|
| `period=total`, no `granularity` | `month` | natural calendar month | the 0.2.7 default, reproduced byte-for-byte |
| `period=total&granularity=month` | `month` | natural calendar month | explicit spelling of the default |
| `period=total&granularity=week` | `week` (unit:'week') | 7-day Monday–Sunday civil week | new in 0.2.8 |
| `period=total&granularity=day` | `day` | one civil day | new choice for the total window |
| `period=month` | `month-segment` | days 1–7 / 8–14 / 15–21 / 22–month-end | **changed** from 0.2.7's `day` |
| `period=week` | `day` | one civil day | unchanged |
| `period=day` | `hour` | one real elapsed hour | unchanged; a DST day is 23 or 25 buckets |

A month is exactly four segments: the day-of-month openings are fixed at 1, 8, 15
and 22, and the segment that starts on the 22nd runs to the last day of that
month. Because segment four is length-driven (28–31 days) it is never a fifth
bucket, and because each segment ends exactly at the next segment's local
midnight the four are contiguous and non-overlapping — **no overlap at the end
day**. A month therefore never renders more than 4 points and always fits one
page.

### Wire contract (0.2.8)

```
GET /api/dsh-model-usage/summary?period=total[&granularity=month|week|day]
    &tz=<IANA>[&at=<ISO instant>][&chart=1][&page=N]
GET /api/dsh-model-usage/summary?period=month&tz=<IANA>   <!-- now month-segment buckets -->
```

- `granularity` is **optional** and accepted with `period=total` only. The route
  validates it ahead of any record walk, so an invalid value or a
  `day`/`week`/`month` pairing answers `400` **before the ledger is read** with a
  plain-text validation message — not a JSON aggregation payload, and never a
  silently ignored parameter.
- When supplied, the body echoes it as a top-level `granularity` key, inserted
  right after `period`. When omitted there is **no** `granularity` key and the
  body keeps the 0.2.7 key order exactly:
  `period, tz, enabledAt, generatedAt, totals, rows`.
- With `chart=1` the timeline keeps its standard shape
  `{ unit, page, pageCount, pageSize: 24, points }` and `points[].start` is the
  bucket's local civil opening instant as a UTC ISO string. Half-open bounds
  `[start, next start)` hold for every unit, so the buckets tile the window with
  no gap and no double-count.
- Paging is unchanged at every grain: `pageSize` stays 24,
  `pageCount = ceil(real buckets / 24)`, an omitted `page` returns the latest
  page, and an out-of-range `page` clamps rather than erroring.
- **The table is granularity-independent and page-independent.** `totals` and
  `rows` always aggregate the full selected period; switching grain or chart page
  moves only `timeline`. The chart buckets therefore partition the table total —
  Σ bucket values equals `totals` for the same request, which is the property
  `b11` asserts in every configuration (a double-counted or dropped end day
  breaks it in exactly one direction).
- `date=YYYY-MM-DD` stays valid for `period=day|week` only. It is **not** unlocked
  by `granularity`: `period=total` with a `date` is still a `400`, with or without
  a grain, and `period=week` with a grain is a `400` too.
- `enabledAt` remains the lower clamp: buckets before the enable marker are not
  invented, and a window entirely before it returns `points: []` with
  `pageCount: 1`.

### Panel surface (0.2.8)

- **Location.** The grain switch lives in the chart footer — the same row family
  as the 0.2.4 day/week navigation, not the toolbar and not a new top row:
  `.dshmu-chart-pager.dshmu-chart-pager--grain` contains
  `span.dshmu-chart-grain[role=group][aria-label=chart.grain.aria]`, which holds
  exactly three `button.dshmu-grain-btn[data-dshmu-grain]` controls (按月 / 按周 /
  按日, `chart.grain.month|week|day`), each carrying `aria-pressed` and the
  `.is-active` class on the selected one, all disabled while a fetch is in
  flight. The period tab row is untouched: still exactly four tabs
  (总 / 月 / 周 / 日).
- **Only `period=total` ever sends the parameter.** For month/week/day the client
  omits `granularity` entirely — the Host `400`s that pairing, and
  `buildSummaryUrl` guards on the period as well. The default grain is `month`,
  and because it equals the 0.2.7 default the first-load URL is byte-identical to
  0.2.7; only a departure from the default adds `granularity=`.
- **Persistence is session-only.** The chosen grain is held in the summary source
  in memory: no `localStorage`, no URL query, no profile, service or
  plugin-directory write. It survives switching between the four tabs inside the
  page session and resets to `month` on a fresh page load.
- **One refresh refreshes one cell.** Refreshing re-requests exactly the current
  `(period, date, page, granularity)` state; there is no polling and no extra
  timer introduced by the grain control.
- **Axis labels are width-driven.** The X-axis stride is computed per page from
  the widest tick label that page actually contains, the terminal tick is always
  drawn, and the tick that would collide with it gives way — so a
  `month-segment` or `week` page cannot print overlapping labels. The first label
  is anchored `start` and the last `end`, so it occupies a whole label width
  toward the plot; the outermost pair is therefore measured with that asymmetry
  (`1.5 x` label width, not `1 x`) and gives way once more, which is what keeps
  an 11-character `week` label on a full 24-bucket page clear of its neighbour.
  Month, week, day and hour labels all go through the same estimator. The 24 data
  points, hit areas, halos and tooltips are unchanged.
- **Bucket tooltips are inclusive spans.** A `month-segment` point labels its
  full covered range (for example `2026-11-22 ~ 2026-11-30`) and a `week` point
  its Monday–Sunday range. A November segment 4 never displays a December date:
  that is the user-visible counterpart of the no-overlap rule above.
- **New localized labels.** The unit and grain strings come from the page
  dictionary keys `chart.grain.aria`, `chart.grain.month|week|day`,
  `chart.grain.tip.month|week|day`, `chart.unit.week`,
  `chart.unit.month-segment`, `chart.unitTip.week` and
  `chart.unitTip.month-segment`, symmetric across the two languages, with
  `chart.unit.month|day|hour`, `chart.unitTip.*`, `chart.pager`,
  `chart.tableNote` and `chart.page/prev/next/latest` unchanged.

## Layout (0.2.5, retained): centred full page and vertical scrolling

Two outer-layout defects are fixed; nothing inside the page moved.

Why the page needs its own shell — the DSH 0.2.3-alpha.3 DOM around the `main`
slot (`@deepseek-ai/dsh-client-ui-layout/src/client/AppFrame.module.css`,
`@deepseek-ai/dsh-client-ui-renderer/src/client/scoped-slots.tsx`):

```text
.frame     { display:grid; grid-template-rows:minmax(0,1fr) auto; height:100%; overflow:hidden }
.centerCol { display:flex; flex-direction:column; overflow:hidden; min-width:0 }
.mainPanel { display:flex; flex-direction:column; flex:1; min-width:0; min-height:0 }
renderSlot('main') → <div data-slot="main" style={{ display: 'contents' }}>
```

`display: contents` gives the slot wrapper no box, so the plugin's root element
is the only flex item of `.mainPanel`, and `.centerCol` clips whatever does not
fit.

- **Full page, centred.** The root is now `div.dshmu-shell`
  (`flex:1 1 auto; width:100%`) and the content column `div.dshmu-page` keeps
  `width:100%` with `max-width:960px; margin:0 auto`. 960px is the reading
  measure DSH uses for its own pages in the same slot (Plugins, Automation
  tasks: `.pageContent { max-width:960px; margin:0 auto }`), so the column is
  centred **in the main pane**, not in the viewport — the sidebar and the right
  panel take their share of the window first. In 0.2.4 the column carried
  `max-width` alone, so inside a column flex container it stuck to the
  cross-start edge and the page sat on the left at wide panel widths. The cap
  also became `box-sizing: border-box`: 0.2.4's `max-width: 980px` measured the
  content box, so with the 24px side padding the column rendered 1028px wide
  (measured: left edge 280px in a 1327px pane); 0.2.5 measures 960px including
  padding and sits at the pane centre.
- **Vertical scrolling.** `.dshmu-shell` is the page's only scroll container:
  `min-height:0; overflow-y:auto; overflow-x:hidden; scrollbar-gutter:stable;
  overscroll-behavior:contain`. Header, tabs, chart, table and footnote scroll
  as one region, so the chart-footer navigation row and the last table row stay
  reachable on a short window. In 0.2.4 `.dshmu-page` grew to its content with
  no scroller of its own and the pane's `overflow:hidden` clipped the bottom.
- **Horizontal table scrolling is preserved unchanged:** `.dshmu-scroll` still
  uses `overflow-x:auto`, so a wide per-model table scrolls sideways inside its
  own frame while the page scrolls vertically. That wrapper still *computes*
  `overflow-y: auto` — CSS forces a `visible` axis to `auto` when the other one
  scrolls — but nothing gives it a height, so it always contains the full table
  (`scrollHeight == clientHeight` in the headless harness) and the shell stays
  the only element that actually scrolls vertically.
- **Narrow panes** are measured on the pane, not the window: `.dshmu-shell`
  declares `container-type:inline-size; container-name:dshmu` and the
  `@container dshmu (max-width: 640px)` block carries the same adjustments as
  the `@media (max-width: 640px)` fallback, which stays for engines without
  container queries.
- **0.2.6 does not touch any of this**: the new control lives inside the
  existing Update (local) panel, so the shell/column contract, the single
  vertical scroll container and the centred 960px measure are re-pinned for
  0.2.6 unchanged by `test/integration/b8-layout.test.mjs`.
- **Everything else is the 0.2.4 page**: the class names and structure inside
  `.dshmu-page`, the `main` slot key `model-usage`, sidebar order 20, chart
  hover/click-to-pin, grouped exact values, Esc, the date field, and every query
  parameter. `test/integration/b8-layout.test.mjs` pins the shell/column
  contract, that exactly one element scrolls vertically, and that the preserved
  controls are still inside the centred column.

## Day/week history in the chart footer (0.2.4, retained)

0.2.3 put a full history strip (badge, range text, Today/current button) on the
same row as the four window tabs. 0.2.4 **removes that strip entirely**; 0.2.5
leaves this row exactly where it is. The
day/week navigation now lives in the existing trend-chart footer navigation
row (`.dshmu-chart-pager`): **Previous** and **Next** step one natural day or
one natural week, and the optional `date` field (`input[type=date]`) is the
only history control, placed at the right end of that same row. There is no
second toolbar and no separate history page.

### UI behaviour

- **Previous day / Next day** (day) and **Previous week / Next week** (week)
  move the window anchor by one natural day or one natural week and are
  disabled only at genuine limits: Previous when the target lies
  entirely before the enable day/week (nothing exists before it), Next when the
  view is already the live current day/week or the forward step would pass
  today — the last forward step returns to the live window rather than
  tomorrow. If `enabledAt` is missing, Previous stays enabled so an empty
  historical window is still browsable. They are never disabled merely because
  a page is cached. While a fetch is in flight every control is disabled, not
  removed.
- The date field accepts exactly `YYYY-MM-DD`; it selects that civil day, or
  the civil week containing that date, in the browser's IANA time zone. A date
  after today is clamped to today. Picking today (or an empty value) resolves
  to the live window with no `date` parameter, so Next is immediately disabled
  again.
- The history strip is gone, so there is no live/history badge, no range
  readout, and no separate "Today/current" button. The row is marked
  `dshmu-chart-pager--history` with `data-history="live|selected"` and
  `data-period="day|week"`; buttons carry `data-nav="prev|next"` and
  `data-nav-target` (an ISO date, or the literal `live`). Switching to
  total/month removes the day/week row and keeps the 0.2.3 pagination row
  verbatim.
- Weeks are **Monday–Sunday**: the week containing a Sunday starts on the
  preceding Monday. The request sends the anchor `date`, not a computed epoch
  range, so the Host and the page use the same civil calendar rules.
- The table and the chart come from one summary response for the same
  `period`/`date`/`tz`: the table aggregates the whole selected window and the
  chart renders exactly that window's buckets. They cannot disagree because the
  page never issues separate table and chart queries.
- True chart pagination is a **separate** inline control and is rendered only
  when the selected window actually has more than one page
  (`pageCount > 1`): `pageSize` stays 24, `pageCount = ceil(real buckets / 24)`,
  an omitted page returns the latest page, and an out-of-range page clamps. A
  normal day is 24 buckets/1 page and a completed week is 7 buckets/1 page, so
  no pager node appears; a 25-hour DST day spans two pages (24 + 1) and shows
  it. The table always aggregates the whole selected window and never depends on
  the chart page.
- **0.2.8 control-visibility change (not a structure change).** The chart-footer
  row itself is always mounted for every period, and the
  "the table always shows the full current period" note stays at its end. What
  became conditional is only the paging *block* inside that row
  (`.dshmu-chart-pages` with 上一页 / 下一页 / 最新): it appears when
  `pageCount > 1`, **or** when the current view is an explicit `page=` request —
  that second clause is the escape hatch that always lets the user get back to
  the latest page. In 0.2.7 `total`/`month` kept the pager buttons mounted even
  on a single page; 0.2.8 hides them there. On `total` the row is never empty at
  `pageCount = 1`, because the three grain buttons are still in it.
  Wording for the change: *0.2.8: 趋势分页按钮改为一页装不下时才出现
  （pageCount>1，或当前是显式 page 请求）；页脚行与表格全量说明始终保留。*
  The `month` window now needs this rule routinely: its chart is at most four
  `month-segment` points, so it is always one page and shows no pager buttons at
  all.
- All visible labels come from the locale dictionaries; the page never prints
  a raw translation key (for example `history.prev`) as user text.

### Wire contract

```
GET /api/dsh-model-usage/summary?period=day|week&tz=<IANA>
    [&date=YYYY-MM-DD][&at=<ISO instant>][&chart=1]
```

- `date` is optional and valid only for `period=day|week`. A malformed or
  impossible date (`2026-02-30`), a date after the reference instant's local
  today, or `date` combined with `period=total|month` is `400` **before** the
  ledger is read.
- With `date`, the 200 body keeps the 0.2.2 fields and adds:
  - `date`: the echoed anchor `YYYY-MM-DD`;
  - `windowStart` / `windowEnd`: half-open civil bounds as UTC ISO strings;
  - `clipped`: true when the window contains the request reference instant.
- Day windows cover `[local 00:00, next local 00:00)`; week windows cover
  `[Monday local 00:00, next Monday local 00:00)`. A finished window is
  returned whole. The current window stops at the reference instant, so no
  future record or bucket is included.
- With `chart=1`, a dated request keeps the standard timeline shape:
  `{ unit: 'hour'|'day', page, pageCount, pageSize: 24, points }`. Hour buckets
  are real elapsed hours, so a DST day has 23 or 25 buckets and 25-hour days
  span two pages (24 + 1). `enabledAt` remains the lower clamp: buckets before
  the enable marker are not invented, and a window entirely before `enabledAt`
  returns `points: []` with `pageCount: 1`.
- Omitting `date` preserves 0.2.2 behaviour exactly: the live window, the
  same body without the date fields, and 24-bucket chart pages. `at` is the
  existing testable reference instant and is unchanged.

## Local update discovery (0.2.6, RETIRED in 0.2.11): the latest route now answers 410

> **0.2.11 retired this channel.** `GET /api/dsh-model-usage/local-update/latest`
> answers **`410`** for every method, and the client no longer contains the route string,
> the `LATEST_ENDPOINT` constant, the `检查最新本地版本` button or its Refresh action. The
> reason is the release rule that no check source may be implicit: this route was the
> one control that scanned the Host's own root without the user adding anything. The
> running version and the roots now come from the new **non-scanning**
> `GET /api/dsh-model-usage/local-update/metadata` (no directory read, no file listing),
> and the archives come only from a directory the user added, through
> `GET /api/dsh-model-usage/local-update/versions?dir=…`. The text below is kept as the
> historical contract of 0.2.6–0.2.10 so an older archive can still be understood.

The Update (local) panel used to require the user to *know and type* an absolute
host-side path. 0.2.6 let the panel ask the Host what it can actually verify:

```
GET /api/dsh-model-usage/local-update/latest
-> 200 { "update": null }
-> 200 { "update": { "path": "/…/artifacts/v0.2.7/local-dsh-model-usage-0.2.7.tgz",
                     "spec": "file:/…/v0.2.7/local-dsh-model-usage-0.2.7.tgz",
                     "name": "@local/dsh-model-usage", "version": "0.2.7" } }
```

- GET only, behind the same `connection.requestRejection` fence as the summary
  and preview routes: a rejected request is a bare 401/403 with an empty body,
  any other method is a 405 with `Allow: GET`; success is `Cache-Control:
  no-store`. The body has exactly one key, `update`.
- **No newer verified archive is a normal 200 `{ "update": null }`**, not a 404.
  `500 {"error":"latest-failed"}` is reserved for a genuine internal failure.
- The artifact root is **host-side only** — row config `localUpdateArtifactRoot`
  → env `DSH_MODEL_USAGE_ARTIFACT_ROOT` → the derived official
  `<Documents>/deepseek-harness/default-workspace/artifacts` → an ancestor
  containing `artifacts`. No query parameter can point it anywhere. An
  **explicit** root (the first non-blank config, then env value) is the whole
  decision: an explicit root that is relative, missing, symlinked or not a
  directory makes the check answer `{ "update": null }` — it never falls back to
  the environment variable or a derived root, and it is never resolved against
  the cwd, so a typo can only narrow the scan, never redirect it.
  0.2.6 adds no `defineConfig`, so the Config **panel** shows no field for these
  keys even though the raw row config does reach `apply()` (that is how the
  existing `dataDir` works); the environment variable is the documented
  deployment knob.
- An archive is reported only when it is *verified*, i.e. it passes exactly the
  preview's checks (same package name, valid SemVer, declares
  `dsh.bundle.patch`, strictly newer than the running version) **and** matches
  the SHA256 recorded in the same `v<version>/SHA256SUMS.txt`. Candidates are
  tried newest-first; a corrupt, foreign, unbound, oversized or symlinked
  candidate is skipped, never offered and never fatal.
- `spec` is `file:` + `path`, byte-identical to what the retained preview
  returns for the same file, so the panel prefills a value it can re-preview
  rather than inventing one.
- **Refresh never installs.** The route performs no write (the ledger and the
  artifact root are byte-identical across a request, asserted by
  `test/integration/b9-latest-local-update.test.mjs`), and the controller still
  requires **Check** (preview POST) followed by an explicit **Confirm update**
  before it calls the native `installBundle`. A path the user typed is not
  overwritten by a refresh.
- `localUpdateCheck: false` in the row config turns the feature off at the Host:
  the route answers `{ "update": null }` immediately and touches no filesystem.
- **Newer than running, not "newest available".** Because only strictly newer
  archives are offered, a page running 0.2.6 answers `{ "update": null }` until a
  0.2.7-or-newer archive is published — the intended rule, not a failure (the
  panel says so in words, see the Panel surface below).
- **Cost.** No cache and no state: every GET re-`lstat`s the root, lists it, and
  validates candidates until one passes. Measured on this machine against the real
  artifacts root: ~7.6 ms for a candidate hit, ~10.7 ms worst case (it validates a
  not-newer archive first, then stops). The 5-second shared UI cooldown and the
  single in-flight request keep this far off any hot path.

### Panel surface (0.2.6)

The discovery control lives **inside the existing Update (local) panel** and the
page header; nothing about the statistics page moved.

| Control | Key | zh / en | Notes |
|---|---|---|---|
| Explicit re-check button | `update.checkLatest` | 检查最新本地版本 / "Check the newest local build" | `.dshmu-update-latest-check`, `data-dshmu-latest-action="check"`; the only trigger that bypasses the cooldown |
| Adopt-the-checked-path button | `update.checkUsePath` | 改用本机最新路径 / "Use the newest local path" | `.dshmu-update-latest-use`; rendered only when the user already edited the field |
| Existing page refresh | `page.refresh` | 刷新 / Refresh | **Unchanged label** — it now fires the latest check alongside the statistics request; there is no second refresh control |

- **Triggers are open / refresh / panel-open only.** The check runs in parallel
  with the statistics request (neither awaits the other), one request in flight at
  a time, with a shared 5-second cooldown for open and refresh; only the explicit
  button bypasses it. Zero new timers, no polling, and the automatic bucket or
  visibility refreshes never re-check.
- **Prefill rule.** `path` fills the panel input only when the field was never
  manually edited and the flow is idle (editing, no pending preview, nothing
  installing). `state.check.autoFilled` marks it and `update.checkAutoFilled`
  explains it; a manually typed path is never overwritten, `{ "update": null }`
  renders one muted line and never clears a filled path, and an existing preview
  is never reset by a newer suggestion. That quiet-case line states the rule out
  loud (`update.checkNone`): "No local build is newer than the running version:
  the rule is \"newer than what runs\", not \"the newest build around\"." /
  「本机没有比当前运行版本更新的包；规则是「比正在跑的版本更新」，不是「最新的包」。」
  So on a page that *is* the newest archived build, the hint staying silent is the
  designed behaviour, not a failure.
- **Separate status channel.** The found-build hint (`update.checkFound`, rendered
  with `update.checkFoundTip` as its `title`) is a passive
  `<span class="dshmu-update-latest" role="status" aria-live="polite">` — polite,
  never `alert`. A failed check instead renders a small dashed hint in the page
  header that **is the retry control**: `<button type="button">` with
  `aria-live="polite"` and the reason in its `title`, deliberately *without*
  `role="status"`, because overriding the role of a button would erase its button
  semantics. It never reuses the statistics error block (`.dshmu-error`) and never
  gets `dshmu-update-error`. Check errors carry host-sanitized codes
  (`latest-network`, `latest-unauthorized`, `latest-method`, `latest-unavailable`,
  `latest-server`, `latest-protocol`, `latest-failed`, or any host code matching
  `^[a-z0-9-]{1,64}$`) and render only inside `.dshmu-update-latest` /
  `.dshmu-update-latest-block`. The statistics view state and its
  `.dshmu-error` block are untouched by the check, and vice versa, and the panel's
  `update.checkNoInstall` line states the promise out loud: checking and filling
  the path never install — you still press **Check** and confirm.
- **Layout preserved.** The 0.2.5 invariants still hold with the new hints in
  place: one vertical scroller (`.dshmu-shell`), one centred column
  (`.dshmu-page`, `max-width: 960px`), one horizontal table scroller
  (`.dshmu-scroll`), the same `@container`/`@media` pair, the same section order,
  exactly three page effects, and the same tab order 刷新 → 更新（本地）.

## Local update sources (0.2.7, explicit `dir` since 0.2.11): the versions scan and the modal

0.2.6 answered one question — "is there a newer verified archive?" 0.2.7 answered
the question an operator actually asks when an update goes wrong: **"which releases
does this host have, and which of them can I install?"** It added a second
read-only scan beside the first, and turned the inline update region into a real
modal that shows the whole list. **0.2.11 keeps that scan but removes its implicit
half:** the directory now has to be named by the caller, and the caller only ever
names a directory the user added as a row.

### Wire contract (introduced in 0.2.7, `dir` required since 0.2.11)

```
GET /api/dsh-model-usage/local-update/versions?dir=<absolute host directory>
-> 200 { "source": { "kind": "local", "path": "/…/deepseek-harness/default-workspace/artifacts" },
         "currentVersion": "0.2.11",
         "latest": { "path": "…", "spec": "…", "name": "…", "version": "…" } | null,
         "versions": [ { "path": "/…/artifacts/v0.2.10/local-dsh-model-usage-0.2.10.tgz",
                         "spec": "file:/…/v0.2.10/local-dsh-model-usage-0.2.10.tgz",
                         "name": "@local/dsh-model-usage", "version": "0.2.10" },
                       { "path": "/…/v0.2.9/local-dsh-model-usage-0.2.9.tgz", "…": "…" } ],
         "truncated": false,
         "reason": null }
-> 400 { "error": "dir-required" }      no argument, and ZERO filesystem access
-> 400 { "error": "dir-invalid" }       not absolute, over-long, or carrying control characters
-> 403 { "error": "dir-not-allowed" }   not one of the Host's allowed roots, checked BEFORE any stat
-> 404 { "error": "dir-unavailable" }   the named root is missing, a symlink, not a directory, or its own check is refused
-> 200 { …, "versions": [], "reason": "disabled" }   when `localUpdateCheck` is off
-> 500 { "error": "versions-failed" }    an internal failure only: the running version is unreadable, or a root that
                                        exists cannot be listed (a permission problem is reported, never shown as "no archives")
```

Every `local-update/versions` 200 body carries a validated `currentVersion` (the
running-version check runs before the `dir` gate, so even the kill-switch payload has a
real SemVer, never an empty string).
`latest` and `reason` are the only two keys 0.2.11 adds; the 0.2.7 keys, the newest-first
ordering, the `{path,spec,name,version}` row shape, `source.kind` staying `'local'`, the
depth-one read, the row cap behind `truncated`, the `405` + `Allow: GET` method fence and
the `Cache-Control: no-store` answers all stay. **The scan is still read-only: it
installs nothing and makes no network request.**

The allow-list is the same host-side decision the 0.2.6 scan used — the
`localUpdateArtifactRoot` row setting, then `DSH_MODEL_USAGE_ARTIFACT_ROOT`, then the
derived workspace root — and the request can only *select among those*, never extend
them: a directory outside the allow-list is refused before any `stat`, so the route
never becomes a way to browse the host filesystem, and neither `..`, a trailing slash nor
a symlinked subdirectory widens it. `dir` inherits the preview route's input rules:
absolute, no control characters, at most 4096 characters, and the value is never echoed
back with filesystem detail on a refusal.

### The metadata route (new in 0.2.11, non-scanning)

```
GET /api/dsh-model-usage/local-update/metadata
-> 200 { "package": "@local/dsh-model-usage",
         "currentVersion": "0.2.11",
         "discovery": "explicit",
         "localUpdateCheck": true,
         "allowedRoots": [ { "path": "/…/default-workspace/artifacts", "origin": "workspace" } ] }
```

This route is what the dialog may call when it opens, and it is deliberately the only
such call: it **reads no directory and lists no file** (it answers configuration and the
running version only), it sits behind the same `connection.requestRejection` 401/403
fence, it is `GET` only (`405` + `Allow: GET`) and `Cache-Control: no-store`, and the only
failure it can answer is `500 {error:"metadata-failed"}` — that package's own version being
unreadable — never a filesystem error, because it performs no filesystem access. Its
`allowedRoots` are **suggestions, never sources**: the client renders each as an explicit
`添加此目录` button (`data-dshmu-source-action="suggest-add"`, **removed in 0.2.13**) inside the source manager
and writes a row only when the user clicks it. Revealing those configured root paths to a
logged-in web session is an intentional, bounded disclosure — they are the paths the
operator already configured for this plugin, and nothing under them is listed here.

- The top-level body has exactly four keys, `"source"`, `"currentVersion"`,
  `"versions"` and `"truncated"`, in that order; `"source"` has exactly
  `"kind"` and `"path"`; every element of `"versions"` has exactly `"path"`,
  `"spec"`, `"name"` and `"version"` — the same four fields, byte-for-byte the
  same shape, as 0.2.6's `update` object, so a row can be handed to the retained
  preview without translation.
- **`source.kind` is always the string `'local'`.** There is no other value and no
  other code path: this route has no remote, registry or network source.
  **`source.path` is `string | null`** — the host directory the list came from, or
  `null` when there is no usable root or the scan is switched off. The key is
  always present, so the page never has to guess which shape it got.
- **`currentVersion`** is the running package's SemVer, always named. Because the
  response promises it, a Host that cannot read its own version treats that as an
  internal failure (`500`), never as a made-up string.
- **`versions` is newest-first**: sorted by SemVer precedence descending (a
  prerelease ranks below its own release), ties broken by path ascending. This is
  the whole list, not just upgrades — an archive equal to or older than the running
  version is listed too, and the current package's own tarball is listed when it
  sits in the layout and verifies.
- **`truncated`** is the honesty flag. The scan is bounded: ≤ 512 entries per
  directory listing, ≤ 64 version directories, ≤ 128 candidates, ≤ 128 full
  archive validations and ≤ 96 MiB of archive reads. Hitting any of those bounds
  sets `"truncated": true` and stops the listing there; the page then says the list
  may be incomplete instead of implying it is whole. A *rejected candidate* never
  sets it — one stray file must not turn into a claim that the scan stopped early.
  Truncation is never an error, and the ordering stays newest-first either way.
- **Status codes.** GET only, behind the same `connection.requestRejection` fence
  as the summary, preview and latest routes: a rejected connection is a bare
  401/403 with an empty body, answered *before* the method check and before any
  filesystem access. Any other method is `405` with `Allow: GET` and an empty
  body. Success carries `Cache-Control: no-store`. `500`
  `{"error":"versions-failed","message":…}` is reserved for a genuine internal
  failure only — the running version is unreadable, or a root that exists cannot be
  listed. **Absence is never an error**: no usable root, or a root where nothing
  verifies, is a 200 with `"versions": []`.
- **No request input is read.** The query string and body are ignored, so the
  browser can never point this route at another root, another path or another
  package. The root resolves host-side exactly as in 0.2.6: row config
  `localUpdateArtifactRoot` → env `DSH_MODEL_USAGE_ARTIFACT_ROOT` → the derived
  official workspace → ancestors containing `artifacts`; an explicit-but-unusable
  root is a hard stop, never a fall-through.
- **"Valid release" means the archive passed the same verification the newest check
  requires**: the path is exactly `<root>/v<X.Y.Z>/local-dsh-model-usage-<same X.Y.Z>.tgz`;
  the directory and the file are real, non-symlink entries of the expected type;
  that directory's `SHA256SUMS.txt` (regular file, ≤ 64 KiB) records a
  `<64 hex>  <exact file name>` digest that matches the archive's own SHA256; and
  the archive is a ≤ 16 MiB gzip tar whose single `package/package.json` declares
  `name === "@local/dsh-model-usage"`, a valid SemVer `version` equal to the
  version in its file and directory name, and a `dsh.bundle.patch`. Foreign
  packages (e.g. `local-session-reminder-*.tgz`), loose tarballs beside the root,
  directories that are not a full `v<X.Y.Z>` (such as `v0.2`), missing or malformed
  checksum lines, tampered bytes, symlinks and oversize archives are all skipped
  and logged — each one on its own, never fatally.
- **Read-only, zero network.** No write, create, rename or delete; no child
  process; no `fetch`, no HTTP client, no DNS. The host module imports only
  `node:fs`, `node:fs/promises`, `node:crypto`, `node:os`, `node:path`,
  `node:util` and `node:zlib`, and a test answers this route with
  `globalThis.fetch` replaced by a thrower. A GitHub (or any remote) source
  **kind** is a named extension point of the response shape — `source.kind`
  exists so one could be added — and is **not implemented in 0.2.7**; the only
  value this build can emit is `'local'`.
- **`localUpdateCheck: false` switches off both scans**, because they are the same
  facility with the same cost: the newest check answers `{ "update": null }` and the
  version list answers `"source": { "kind": "local", "path": null }` with an empty
  list and zero filesystem work.
- **The list adds no downgrade path.** `versions` is informational — an entry is a
  file the Host verified, not an offer. The retained preview route still refuses
  anything not strictly newer (`422 not-newer`), and that is asserted for every
  equal/older entry in the list. Switching to another release, up or down, remains
  the operator's official `dsh plugin remove` → `dsh plugin add` sequence.

### The modal (introduced in 0.2.7, retained)

The update surface stops being an inline `role="region"` panel and becomes a real
dialog mounted in DSH's official `shell.overlay` slot: `role="dialog"`,
`aria-modal="true"`, `aria-labelledby` pointing at its title, a backdrop, focus
moved in and returned on close, Tab kept inside, and Esc to close — Esc and the
backdrop are ignored while an install or a cancel is in flight, so the dialog can
never be dismissed out from under a running update. The statistics page body, its
layout and its controls are untouched by this: the page itself is still the
0.2.5 centred, vertically scrolling column.

**There is no default list any more.** Until the user adds at least one source and
presses the single `检查`, the table is empty and the dialog shows
`p.dshmu-update-empty[data-dshmu-update-empty="no-sources"]` with the add-source prompt,
and the Check button itself carries `data-dshmu-check-enabled="false"` and is disabled.
0.2.10 retired the folded single-input area and moved addresses into persistent rows of
the source-manager modal; 0.2.11 keeps that modal, **removes the implicit default
listing that fed the table without a click, and removes the two extra controls** —
`检查最新本地版本` (check latest) and `重新读取版本列表` (Reload) — so the single footer
`检查` is the only way anything is ever checked. There is no source radio pair, no
duplicate explainer, no read-only archive-directory row, no disabled GitHub placeholder,
no explanatory block any more: the main dialog renders
`data-dshmu-dialog-explanatory="false"` with no `aria-describedby`, and the
`.dshmu-update-hint` class survives **only** inside the source-manager sub-dialog where a
per-row hint belongs:

| Control | Key | zh / en | Behaviour |
|---|---|---|---|
| Source list title | `update.versionsTitle` | 本机可用版本 / "Local builds on this host" | Heading of the table; rows come from the versions route |
| Running version | `update.versionsCurrent` | 正在运行的版本：{version} | Echoes `currentVersion` so a label cannot be misread |
| ~~Reload~~ | `update.versionsReload` **(removed in 0.2.11)** | — | The button, its `data-dshmu-versions-action` marker and its locale key are gone; re-running a check is simply another click of the single `检查` |
| Truncation note | `update.versionsTruncated` | 本机版本目录过大，列表已被截断… | Rendered only when `truncated` is true; the source rows still work |
| Dropped-entry note | `update.versionsDropped` | 已忽略 {count} 个无法校验的条目… | Count of rows the client refused to render |
| Source button | `update.sourcesButton` + `update.sourcesButtonTip` | 更新来源与自定义路径 | Opens the independent source-manager sub-dialog; makes no request |
| Check button (the only one) | `update.check` + `update.checkTip` | 检查 / "Check" | Last of exactly two footer buttons; runs the serial, bounded check over **only the saved explicit rows**; no request before this click, and disabled while no row exists |
| Row-count note | `update.rowsCount` | 本次检查共 {count} 行可安装候选。 | States how many rows this run produced and that each still needs its own confirmation |

**Row labels, and what each row may do.** Status is computed client-side from
SemVer precedence (`compareSemverText`: major/minor/patch, then prerelease
identifiers per semver §11, build metadata ignored), never trusted from the file
name alone:

| Label | Key (zh / en) | Install button |
|---|---|---|
| Newer | 可更新 / "Newer" | Enabled — runs the same `POST …/preview`, then the **separate** confirmation sub-dialog (确认更新 / 返回), then `installBundle` only if the operator confirms |
| Current | 当前 / "Current" | Disabled — "{version} is already running; nothing to install." |
| Older | 较旧 / "Older" | Never a live install — it opens the **separate** rollback-guide sub-dialog (`update.rollbackTitle` / `update.rollbackBody` / `update.rollbackTarget`, dismiss 知道了) and nothing else: no preview, no RPC, no downgrade attempt |

- **Older rows are never live-installed.** Clicking one only opens the separate
  rollback-guide sub-dialog stating the official remove-then-install order
  (Plugins page → remove the running version → install the archived older
  tarball, the official remove → install order), dismissable with 知道了 / "Got it".
  The confirmation step is never bypassed, and no code path in this build
  installs without it.
- **Strict field validation before any DOM.** A row whose `name` is not this
  package, whose `path` is not an absolute host path, whose `spec` is not an
  absolute `file:` `.tgz`, or whose versions are not strict SemVer is dropped and
  counted, never rendered. A malformed *envelope* is a `versions-protocol` error
  on the versions channel only — it never enters the statistics error block
  (`.dshmu-error`) and never touches the preview or install error state.
- **Cost and triggers.** The list is read on dialog open and on the explicit
  a single in-flight request; it queues no
  timers, never polls, and the automatic bucket/visibility refreshes do not fetch
  it. Opening the source-manager modal, adding a row, deleting a row and closing it
  fetch **nothing at all** — only 检查 issues requests, strictly one at a time.
  0.2.6's latest check keeps its own separate channel, its own cooldown and its
  own Refresh button, and it still fills the default path.

## Local update (0.2.2) — implemented, verified offline, retained

> **Status:** implemented in this package (host routes and page client together) and
> verified offline in isolation. Nothing is installed into a real profile and no live DSH page or
> service is used; see the verification scope below.

### The preview boundary: an allowed root, a version directory, a published digest

The preview body and the identity rules are the ones 0.2.2 introduced, but the route no
longer opens just any absolute path a caller can type. `POST /api/dsh-model-usage/local-update/preview`
accepts only an archive that this host could itself have listed:

1. **inside a host-allowed artifact root** — the same set `?dir=` accepts and
   `metadata.allowedRoots` describes: the row setting `localUpdateArtifactRoot`, then
   `DSH_MODEL_USAGE_ARTIFACT_ROOT`, then the derived workspace `artifacts` directory. A
   request never widens it.
2. **in the version-directory layout** — exactly `<root>/v<semver>/local-dsh-model-usage-<same semver>.tgz`:
   one directory deep, a strict SemVer directory, and the file name's version equal to its
   directory's. A loose tarball, a nested one, `v0.3`, `v0.3.0-old`, a foreign package name
   and a `.tar.gz` spelling are all refused, because none of them is something the listing
   could have produced.
3. **with a published checksum** — that version directory's own `SHA256SUMS.txt` must be a
   readable regular sidecar that records an entry for exactly this file name, and the
   archive's SHA-256 must equal it. An archive nobody ever checksummed is not offered a
   path in, and a tampered archive fails even when the layout is perfect.

Refusals are `{ error, message }` with fixed sentences and never echo the requested path:
`400 invalid-path` (syntax) still comes first, then `403 path-not-allowed`, `404
dir-unavailable` / `404 not-found`, `422 sums-missing`, `422 digest-mismatch`, and after
that the unchanged identity answers (`wrong-package`, `invalid-version`, `not-bundle`,
`not-newer`) plus the existing size/type answers. The boundary is a path computation plus at
most two `lstat` calls on the directories the path itself names: it adds **no** listing
capability, no `readdir`, no new route and no new network path. Be precise about the cost:
the `400`/`403`/`404` refusals are answered **before the archive is opened**, while
`422 sums-missing` and `422 digest-mismatch` are reached **after its bytes have been read**
— a recorded digest can only be compared by hashing the file. Neither case extracts, writes
or installs anything.

What deliberately did not move: the statistics routes and their ledger maths, the read-only
`versions?dir=` scan and its answer shape, the `metadata` route, the remote preview routes
(their staging directory, bounds and pins included), the auth fence, the confirmation step,
the official remove-then-install rollback, and the exported `previewLocalUpdate` primitive
the scans and the remote path use internally.

### Flow

1. The statistics page header (`.dshmu-meta`, after Refresh) shows an
   **Update (local)** / **更新（本地）** button
   (`dshmu-refresh dshmu-update`, `aria-expanded`/`aria-controls` bound to the
   panel, keyboard Enter/Space via the native button, tab order after Refresh).
2. The button opens the update surface. **Since 0.2.7 that surface is a real
   dialog** mounted in DSH's `shell.overlay` slot (`role="dialog"`,
   `aria-modal="true"`, `aria-labelledby`, backdrop, focus in/out, Tab confined,
   Esc to close) instead of the 0.2.2–0.2.6 inline `role="region"` panel. In 0.2.11 the
   dialog opens **empty**: it shows the add-source prompt, not a version list, and the
   single `检查` is disabled until a row exists. The only request the open dialog may
   make is the non-scanning `GET /api/dsh-model-usage/local-update/metadata`. Since
   0.2.10 the **DSH host-side** address — a directory or a `.tgz` path — is
   entered and kept in the independent **source-manager modal** (footer button
   更新来源与自定义路径) rather than in a collapsed field, and in 0.2.11 that modal is
   the *only* way a source ever enters the list; the explicit note that browser-local
   files cannot be uploaded stays. There is no `<input type=file>` and no multipart body.
2a. **0.2.7 shortcut, 0.2.11 shape:** a row labelled *Newer* — which can only exist after
   the user added a source and clicked the single Check — enters step 3b for
   that archive; it still requires the preview, then the **separate**
   confirmation sub-dialog, and only 确认更新 installs. A row labelled *Older*
   only opens the separate rollback-guide sub-dialog; it never reaches steps
   3b–4.
3a. **Check latest** (0.2.6) calls the authenticated
   ~~**`GET /api/dsh-model-usage/local-update/latest`**~~ (retired with `410` in 0.2.11;
   since then the prefill comes from a checked `dir` row or from `metadata`) and, when
   the Host reports
   an `{update:{path,…}}`, uses that `path` as the panel's default and shows the
   reported `name`/`version`. `{update:null}` fills nothing. No preview, no
   install.
3b. **Check** calls the authenticated
   **`POST /api/dsh-model-usage/local-update/preview`** with `{ path }`.
   The Host reads the archive and returns the expected `name` / `version` /
   `spec`; the page shows those read-only and never invents a `spec`.
4. **Confirm update** calls the native RPC
   `ctx.remote.pluginManager.installBundle(spec, { enabled: true, requestId,
   expected: { name, version } })` with the previewed `spec`, the strict name
   `@local/dsh-model-usage`, the previewed version, and a client-generated
   `requestId` (`crypto.randomUUID` preferred, time+random fallback).
5. Only the official `RemoteResult<ChangeResult>` decides the outcome:
   `ok === true` and `application` in `applied` / `restart-required` /
   `overridden` is success. `restart-required` only tells the user to restart
   DSH (reason code shown); it does not reload or claim HMR. `overridden` says
   "installed but overridden by a higher layer", not "active". `failed` shows
   `error.code` / `packageResult.logPath`; `cancelled` shows cancelled.
6. While checking/installing/cancelling, the input and buttons are disabled and
   `gate.busy` prevents double submission. Since 0.2.7 the dialog is **not**
   dismissible by Esc or backdrop while an install or a cancel is in flight (the
   0.2.2–0.2.6 inline panel could be closed, and closing it never cancelled the
   install); "cancel install" calls `cancelInstall(requestId)` and reports
   `cancelled` / `too-late` / `not-running` honestly. Editing the path clears
   the preview and result.
7. If the result is lost, call `waitForInstall(requestId)`; if still unknown,
   show "结果未知，安装可能仍在后台；请到插件页查看" with an optional
   `pluginNavigation.openBundle('@local/dsh-model-usage')` link. No blind retry.

### Result semantics and limits

- The update replaces the same package/row; it must not add a second copy.
- The ledger (`$DSH_HOME/model-usage/usage.jsonl`) and `enabledAt`
  (`state.json`) are not touched by the package replacement; tests compare
  them byte-for-byte before/after a simulated update.
- **No atomic-rollback promise.** Before the install starts, a refusal leaves
  the old version untouched. After activation begins, a failure can leave the
  new package installed but not running; the UI reports the official
  `failed`/`enable` stage and does not claim a rollback.
- **Same-path specs are pre-refused.** If the preview `spec` normalizes to the
  saved dependency spec, the native `installBundle` refuses with
  `already-installed` before touching the old version; the UI must show that
  official code and ask for a new/versioned `.tgz` path.
- **`expected` is checked after install.** DSH's `installBundle` runs pnpm
  before checking `expected`; a mismatch triggers a best-effort restore, not a
  pre-install identity gate. Install scripts may already have run, and a failed
  repair can leave `node_modules` inconsistent. Preview also cannot bind the
  exact archive bytes used later (TOCTOU).
- **No immediate-HMR promise.** A successful replacement may require the
  restart/reload DSH names.
- **No success before the official result** and **no auth bypass**: preview is
  an authenticated POST behind the normal GUI/Host-Origin fence.
- The local tarball risk is explicit: if the HMR/spec is already-installed,
  DSH refuses before touching the old version; if installation succeeds but
  activation fails, the new version is installed and the old one no longer
  runs — the UI shows that instead of promising rollback.

### Verification

- `test/host/preview.test.js` covers the route/fence, request bounds, archive
  safety, identity/version/bundle checks, and no-install behavior; the host
  owner's discovery-scan tests cover the candidate ordering, bounds and skips.
- `test/integration/b9-latest-local-update.test.mjs` covers the new route's
  exact JSON, fence/method ordering, `{update:null}` semantics, skip
  behaviour, newest-wins ordering, root precedence (config over env, relative
  dropped, symlinked root refused), the kill switch, query-parameter
  immunity, read-only effects, spec parity with the preview, and the client
  "a refresh never calls installBundle" guarantee.
- `test/client/check.mjs` covers the preview fetch, controller state machine,
  mocked native RPC, and the panel UI.
- `test/integration/b6-local-update.test.mjs` covers the exact preview JSON,
  auth-first ordering, error statuses, ledger preservation across preview and a
  simulated package replacement, and mocked `installBundle` identity.
- `npm run install-check` (optional; needs a `dsh` CLI and a DSH installation, otherwise it
  reports SKIPPED) composes the packed package in an isolated
  `DSH_HOME`; no real profile/service is touched.

## What it shows

The sidebar keeps one row ("Model usage" / 用量统计, order 20, panel key
`model-usage`). Opening it shows the main-column statistics page with four
window selectors — total, month, week, day — computed in the browser's IANA
time zone. Each window reports:

- `requests` / `unknownRequests` — counted model calls, and how many of them
  reported no provider usage (missing usage is never padded to zero).
- Token totals: `uncachedInputTokens`, `cacheReadTokens`, `cacheWriteTokens`,
  `outputTokens`, `totalTokens`.
- One row per provider/model with the same counters, largest total first.
- A multi-model token **trend chart** above/below the table: one line per
  provider/model, one point per time bucket. The table always covers the whole
  selected window; both live and dated windows page through buckets 24 at a
  time.
- Token counts in the table use compact K/M/B/T notation with at most two
  decimals (`1.25M`, `980K`, `1.5B`). Compact text is display only: exact
  integers are shown on hover/focus and in `title`/`aria-label`, grouped by
  three digits (`1,234,567`) so large values stay readable.

## Chart interaction (0.2.1, retained)

Each known chart point is one focusable button group
(`tabindex=0`, `role=button`, `aria-pressed`), containing three circles:

- `circle.dshmu-point` — the visible marker (radius 3), keeping the 0.2.0
  selector and exact-value `title`/`aria-label` (grouped).
- `circle.dshmu-point-halo` — a hover/focus highlight outline (radius 7).
- `circle.dshmu-hit` — an oversized, fully transparent hit target (radius 11,
  `pointer-events: all`). It is the click/hover target; the visible marker does
  not grow.

Behaviour:

- **Hover / keyboard focus** highlights the nearest point (halo + state
  `hover`/`focused`) and shows one tooltip for that point. The tooltip is a
  `role=tooltip` element positioned inside the chart frame with
  `pointer-events: none`; its value line is the exact grouped integer plus
  ` tokens` (`1,234,567 tokens`).
- **Click** pins the point: the tooltip stays visible after the pointer leaves,
  `aria-pressed` becomes `true`, and the state becomes `pinned`. Clicking the
  same point again unpins it. Clicking empty chart space clears the pin.
- **Esc** clears a pinned point; the key listener is only active while a point
  is pinned, and the handler is removed on cleanup.
- Paging, switching the window, hiding a series, or unmounting clears the
  selection, so a pinned point can never refer to data that is no longer
  rendered. Moving to another day/week also clears the selection.
- Interaction is presentation-only: it never fetches, never writes the ledger,
  and never mutates the `timeline` prop object (state stays local to the chart).

Exact values use two helpers: `formatExact` keeps the raw integer
(`1234567`) for machine-facing attributes such as `data-dshmu-value`, while
`formatExactGrouped` produces the human-facing `1,234,567`. Compact formatting
is unchanged.

## Time buckets and pagination

Buckets are calendar-aligned in the requested IANA time zone; the response
names the bucket size in `timeline.unit`, one of
`month | week | day | month-segment | hour` as of 0.2.8 (`week` and
`month-segment` are the two new units — see *Chart time grain* above). A live
page holds exactly `pageSize = 24` buckets. `page` is 1-based:
omitting it returns the **latest** page. `pageCount` is the total number of
pages for the whole live window, and the table (`totals`/`rows`) is always the
aggregate for the whole window, never the current chart page. That last
independence holds at every 0.2.8 grain too: changing `granularity`, or paging
the chart, moves only `timeline`.

A dated day/week request uses the same 24-point pages: `pageSize` stays 24,
`pageCount = ceil(real buckets / 24)`, an omitted `page` is the latest page and
an out-of-range page clamps. The table and chart still describe the same
window; the table is independent of the page. A `period=month` chart is at most
four `month-segment` points, so its `pageCount` is always 1.

The chart is opt-in on the wire: only `chart=1` adds `timeline`. Requests
without `chart` (or with `chart=0`) keep the exact 0.1 response shape, plus the
date fields when `date` is present.

## How counting works

The host plugin observes live model streams while enabled and records one
append-only line per counted model call: timestamp, provider, model, and the
usage counters the adapter reported. The first activation writes `enabledAt`;
everything earlier is ignored, so counting starts fresh at enable time. There
is no history scan, no conversation content, no session ids, and no
credentials in storage.

Storage lives under the dsh home, at the **same path as 0.1/0.2.0/0.2.1/0.2.2/0.2.3**:
`~/.dsh/model-usage/` (or `$DSH_HOME/model-usage/`): `usage.jsonl` for counted
calls and `state.json` for the enable marker. Upgrading keeps the existing
ledger and `enabledAt`; existing rows (including unknown-usage rows) are read
unchanged. The summary endpoint aggregates those lines on demand. History
navigation only narrows the requested calendar window; it never rewrites,
backfills, or deletes the ledger. 0.2.6 changes the host file by **adding** the
read-only discovery route; it changes no ledger format, no statistics query and
no aggregation rule (the statistics surface is unchanged and is re-verified by
`b1`/`b2`/`b5`/`b7` on the built host), and the discovery path itself performs
no write at all (`b9` compares the ledger and the artifact-root listing
byte-for-byte around a request).

## Interface

```
GET /api/dsh-model-usage/summary?period=total|month|week|day&tz=<IANA>
GET /api/dsh-model-usage/summary?period=total[&granularity=month|week|day]&tz=<IANA>
GET /api/dsh-model-usage/summary?...&chart=1[&page=N]
GET /api/dsh-model-usage/summary?period=day|week&tz=…&date=YYYY-MM-DD[&at=…&chart=1]
```

`granularity` is optional and is accepted with `period=total` only (0.2.8); any
other pairing or value is a `400` raised before the ledger is read. When present
it is echoed as a top-level `granularity` key after `period`; when absent the
body keeps the 0.2.7 key order exactly.

Without `date` and without `chart` (or with `chart=0`) the response is the 0.1
shape: `{ period, tz, enabledAt, generatedAt, totals, rows }`.

With `date` the response adds:

```json
{
  "date": "2026-11-18",
  "windowStart": "2026-11-17T16:00:00.000Z",
  "windowEnd": "2026-11-18T16:00:00.000Z",
  "clipped": false
}
```

With `chart=1` the same fields are returned plus:

```json
"timeline": {
  "unit": "hour|day|week|month",
  "page": 2,
  "pageCount": 3,
  "pageSize": 24,
  "points": [
    {
      "start": "2026-11-01T00:00:00.000Z",
      "values": [
        { "provider": "deepseek", "model": "deepseek-chat",
          "totalTokens": 1234, "requests": 5, "unknownRequests": 0 }
      ]
    }
  ]
}
```

`points` cover the window's past and current time buckets in ascending
`start` order. Empty buckets still appear with `values: []`. A bucket whose
provider usage was not reported keeps `totalTokens: null` and records the call
in `unknownRequests`; missing usage is never padded to zero.

That sentence is about the **payload**, and it stays true in 0.2.13. How the line is *drawn* from it
is a separate, deliberate decision, and the two must not be conflated: existence buckets (`01:00`,
`12:00`) pin only that a window occurred, so a bucket **between** two reported points of one provider ×
model series is rendered as a zero on the polyline instead of a break — with no additional focusable
point created for it, and with no token contributed to a subtotal or a tooltip. An explicitly `null`
(unknown) value still **breaks** the line rather than zero-filling it, and buckets that never happened
before the first reported point or after the last one, buckets outside the current page, buckets before
the plugin was enabled, and future buckets are **not drawn at all**. The optional **totals** series
sums every model's reported tokens per bucket irrespective of legend hiding, has its own colour, legend
entry and accessible name, is always inside the value axis, and is labelled **incomplete** when the
bucket's models are all unknown — `data-dshmu-total="true"` on the path and its legend button,
`data-dshmu-total-partial="<N>"` on the note that counts the buckets carrying unknown reports.

**0.2.15 makes that totals series operable the way a model series already is.** It moves the *drawing
and interaction* rule above, never the payload rule: no field of `timeline` changes, no route changes,
and the Host does not change at all. Every rendered point of the total line carries the same affordances
as a per-model point — hover opens the grouped exact-value tooltip for that bucket (the total, with its
own accessible name, plus the bucket bounds), one click **pins** it, the chart's keyboard navigation
reaches it and Enter or Space pins it, and **Escape** releases it. A window that contains exactly **one**
reported bucket still renders a **visible, hit-testable point** instead of an invisible zero-length
segment. **Which buckets get a node is decided by reporting, not by arithmetic:** a node exists for a
bucket in which at least one model reported a value — known *or* unknown — so a reported `0` is a real
zero with its own hoverable, pinnable, focusable point, while a bucket no model reported at all keeps the
0.2.13 behaviour exactly as documented above (numeric `0`, the total polyline running along the axis) but
carries **no node, no hit target, no tooltip entry and no tab stop**. Nothing is invented to create a
point: an explicitly `null` (unknown) bucket contributes no
token to the total and is **never drawn as a fabricated zero** — it stays reported through
`data-dshmu-total-partial` as an incomplete bucket — and the absence rule above is untouched (buckets
outside the current page, before the first reported point, after the last one, before enablement, or in
the future are not drawn). Inside the page the only DOM change is that the total line's own points become
hoverable/pinnable/focusable: no new control, no new dialog, no new attribute the Host reads, no new
`localStorage` key, and no extra focusable element outside those points. **No new attribute name appears
either** — a total point reuses the existing `data-dshmu-point="true"` and the existing
`data-dshmu-total="true"` marker, and the added CSS class names (`dshmu-total-node`, `dshmu-total-point`,
`dshmu-total-halo`, `dshmu-total-hit`) always follow the shared `dshmu-point-*` / `dshmu-hit` token, so an
exact-equality selector on the model-point classes does not pick up a total point. The only new
vocabulary is **one key in the client's built-in dictionary**, `chart.totalPointPartial`
(zh「该桶含未知上报，数值只是下界」/ en "this bucket carries unknown reports, so the value is a lower
bound"), shown as the lower-bound note on a mixed bucket; `locale/en.json` and `locale/zh.json` are
unchanged by 0.2.15.

Measured shape, for the record, as 0.2.15 left it: the shared point node kept
`UI_CONTRACT.radius = { visible: 3, halo: 7, hit: 11 }` and the total line's own hollow ring added
`total: 4.5`; `data-dshmu-total="true"` rode on the group, on the visible ring and on the hit circle —
**not** on the halo; the total line's nodes are emitted **after** the model series' nodes, so they are
last in DOM order and last in the tab order; and where two point targets are at exactly the same distance
from the pointer, the hit arbitration prefers the **non-total** target, which is why an overlapping bucket
selects the model line by mouse while the total stays reachable by keyboard. None of that changes the
numbers: the total is the sum of every model's reported tokens for the bucket, whatever the legend shows.

**0.2.16 stops styling that series apart, and changes nothing else.** The paragraph above stays true for
0.2.15; from 0.2.16 the drawing half of it no longer holds. The total line loses every special case it had
carried — the theme-neutral `TOTAL_COLOR` stroke, the heavier `stroke-width`, the bold legend label, and the
oversized hollow ring (`total: 4.5`, `fill: none`, own 1.5 px stroke) that existed only so a model dot could
show through it. It is now drawn the way the client draws an ordinary series:

- **colour** — one source for every series, the 12-entry `SERIES_COLORS` palette. The total starts at the
  stable palette index its own series key hashes to (the same hash `colorForSeries` uses for a model) and
  yields forward to the first colour no model series on this page already took; when all twelve are taken it
  falls back to that stable start. The candidate set is the **unfiltered** model series list, so hiding or
  showing a model can never recolour the total. The rendered stroke is a plain `stroke` **attribute** like a
  model line's, never an inline `style`.
- **marker** — a filled dot at the **shared** visible radius: `TOTAL_POINT_RADIUS` survives as an alias of
  `POINT_RADIUS` (and `UI_CONTRACT.radius.total` equals `.visible`), the fill is that series' own palette
  colour, and no `stroke` / `strokeWidth` is set on the element at all — the outline comes from the shared
  `.dshmu-point` rule exactly as it does for a model dot.
- **line width** — no total-specific rule: the path keeps the shared class chain
  `dshmu-series-line dshmu-total-line` and gets its geometry (width, joins, caps, `fill:none`) from
  `.dshmu-series-line` alone; `.dshmu-total-line` now declares only `pointer-events:none`, so hit-testing
  still runs through the point's own oversized target.

What does **not** move is everything behavioural, and it is asserted rather than promised: one node per
reported bucket, `role=button` with `tabIndex=0`, the same `data-dshmu-*` attribute set, the same three
circles in the same order with the same class chain (`dshmu-point dshmu-total-point` etc. — of the three
chart rules that styled the total as a special case, `.dshmu-total-point{fill:none;stroke:…;stroke-width:1.5;}`
and `.dshmu-legend-total .dshmu-legend-label{font-weight:600;}` are gone and `.dshmu-total-line` keeps only
`pointer-events:none`; the marker and legend classes `dshmu-total-node` / `dshmu-total-point` /
`dshmu-total-halo` / `dshmu-total-hit` / `dshmu-legend-total` therefore stay on the DOM as pure identity
hooks, and `-node` / `-halo` / `-hit` never carried a rule of their own), nodes appended **after** the
model series so the total stays last in DOM and tab order, the equal-distance tie still given to the
**model** target, and the summed / lower-bound / never-a-fabricated-zero value rules untouched. One accepted
geometric consequence follows from dropping the hollow ring: where a total vertex sits exactly on a model
vertex, the later-painted solid total dot now **covers** the model dot instead of framing it. Nothing else
about that bucket changes — the model point keeps its own hit target, tooltip, tab stop and selection, and
the model-first arbitration above is what keeps a total from ever swallowing a model point.


A dated request keeps the same pagination: `pageSize` is 24,
`pageCount = ceil(real buckets / 24)`, and a missing `page` means the latest
page. A DST day has 23 or 25 real hour buckets and a 25-hour day spans two
pages (24 + 1) — the per-page limit is 24 points, not a whole-day cap.
`timeline` is absent for every request that does not ask for `chart=1`.

Requests that fail the GUI's Host/Origin fence or browser authentication are
rejected (403/401) before any data is read; other methods get 405; unknown
period, time zone, date, or instant values get 400.

Local update — retired discovery (0.2.6), explicit metadata (0.2.11), version listing (0.2.7) and preview (0.2.2, retained):

```
GET  /api/dsh-model-usage/local-update/latest
-> 410 { "error": "retired", "message": "the implicit newest-artifact check is retired; list one explicit artifact directory instead" }
   (0.2.6 … 0.2.10 historical answers, no longer served:
    200 { "update": null } / 200 { "update": { "path", "spec", "name", "version" } })

GET  /api/dsh-model-usage/local-update/metadata          (new in 0.2.11, NON-SCANNING)
-> 200 { "package": "@local/dsh-model-usage", "currentVersion": "0.2.11",
         "discovery": "explicit", "localUpdateCheck": true,
         "allowedRoots": [ { "path": "<host-derived root>", "origin": "config" | "env" | "workspace" } ] }

GET  /api/dsh-model-usage/local-update/versions?dir=<absolute host directory>
-> 200 { "source": { "kind": "local", "path": string | null },
         "currentVersion": "0.2.11",
         "latest": { "path", "spec", "name", "version" } | null,
         "versions": [ { "path", "spec", "name", "version" } ],
         "truncated": false, "reason": null | "disabled" }
-> 400 { "error": "dir-required" } | 400 { "error": "dir-invalid" }
-> 403 { "error": "dir-not-allowed" } | 404 { "error": "dir-unavailable" }

POST /api/dsh-model-usage/local-update/preview
Content-Type: application/json
{ "path": "<absolute host-side path to a .tgz in the strict layout>" }
-> 200 { spec, name, version }
```

POST only, authenticated by the same connection fence (401/403 empty), body
≤ 4096 B. Errors are `{ error, message }` with 400/403/404/405/413/415/422/500;
the Host reads only `package/package.json` and never extracts/installs/runs a
package manager. The archive version must be strictly newer than the running
version (0.2.6), and a same-path spec is pre-refused by the native installer as
`already-installed`. The retired discovery route used to apply the same rule from the same
comparator; since 0.2.11 that comparator backs the `latest` field of the explicit
`versions` answer instead, so a `latest: null` listing and a 422 `not-newer` preview of the
same file cannot disagree; only `.tgz` archives bound to a `v<semver>/`
directory and verified against its `SHA256SUMS.txt` are ever offered. The 0.2.7
listing route shares that identity and checksum verification but deliberately
applies no newer-than rule to the *listing*: it names every verified archive,
while preview still refuses the equal and older ones — so the list never becomes
an install path on its own. Since 0.2.11 the listing accepts exactly one input, the
required `dir`, and only ever a directory this Host derived for itself. All three GETs
are `no-store` and perform no write, no child process and no network request.

## Verification scope

The independent trial package declares `engines.dsh: ">=0.2.2-0 <0.3.0"`
(DSH re-validates it at install and startup; `-0` covers the installed
exact pin `0.2.3-alpha.3`, chosen because DSH evaluates ranges with includePrerelease). It is verified offline: packaged-bundle evaluation,
host unit tests, the client harness, integration tests (including the dated
day/week windows, table/chart consistency, the local update preview, and mocked
native RPC), the post-pack tarball whitelist/checksum check (it runs in
`npm run pack:local` and in `b4`, which skips until an artifact exists), and an isolated
`DSH_HOME` composition/metadata check. No live DSH web page, real profile,
running service, or user ledger is touched, and no package is installed into a
real profile.

## Limitations

- Counts begin at enable time; earlier calls are invisible by design. A
  historical day/week before `enabledAt` is empty or partially clipped, and the
  chart does not invent pre-enable buckets.
- Windows follow the requesting page's time zone; totals never change with
  the time zone, calendar windows do.
- Removing the storage directory resets the statistics (and re-baselines
  `enabledAt` on the next activation).
- History is read-only: changing the date does not change what was captured.
- A dated day/week window uses the standard 24-bucket chart pagination; a
  25-hour DST day spans two pages, exactly like the live day.
- A pinned point is cleared on paging/window/date/series changes; it is a view
  state, not a saved preference.
- The local-update action — including the 0.2.6 discovery route and the 0.2.7
  version listing — is verified only offline with mocked native RPCs and
  temporary roots under `.cache/assembly/`; a real end-to-end install is a
  later, user-approved step. See `docs/LOCAL-UPDATE.md`.
- The artifact root is resolved on the Host, and neither 0.2.6 nor 0.2.7 declares
  a `defineConfig`, so neither `localUpdateArtifactRoot` nor `localUpdateCheck`
  has a field in the GUI Config panel; they are set through the row config or
  `DSH_MODEL_USAGE_ARTIFACT_ROOT`. With nothing set, discovery resolves against
  the real workspace `artifacts/` directory, so a machine that keeps a newer
  verified archive there is a machine where the panel will offer it.
- A discovery answer is a point-in-time scan with no lock on the directory: it
  binds a path and a digest, not a promise about the bytes that will still be
  there when the install runs (the same TOCTOU limit as the preview).
- The 0.2.5 layout fix is verified statically (CSS contract, rendered page tree,
  one scroll container) and in an isolated headless Chromium harness. DSH's own
  pane around the `main` slot is not rendered in this stage, so the centring and
  scrolling are **not yet verified against live pixels** in the running GUI;
  that needs the user-approved install and a page view.
- The version listing sees only the packaging standard's layout,
  `<root>/v<full semver>/local-dsh-model-usage-<same semver>.tgz`, and that rule
  is shared with the 0.2.6 check. On this machine that means 0.2.0 — archived as
  `artifacts/v0.2/` — is **not** listed, and `artifacts/v0.1.*/` holds other
  packages' tarballs. Both are correct behaviour, not a scan bug: the fix for a
  missing release is to re-archive it in the layout with its own
  `SHA256SUMS.txt`, never to loosen the scan (loosening it would also change what
  `/latest` is willing to offer).
- The list is bounded, not exhaustive by contract. When `truncated` is true the
  dialog says so and a saved custom address (a row in the source-manager modal)
  still reaches the same preview validation for any archive the Host can
  verify, listed or not.
- 0.2.7 offers **no downgrade and no remote source.** An older row explains the
  official remove-then-install rollback and performs nothing; the GitHub row is a
  disabled label with no handler. This build issues zero network requests from
  either scan.
- The dialog is mounted through DSH's `shell.overlay` slot, which this stage
  verifies through the client harness and the rendered tree, not against the live
  GUI: backdrop, focus return and Esc behaviour in the running page are
  **not yet verified against live pixels** and need the user-approved install.
