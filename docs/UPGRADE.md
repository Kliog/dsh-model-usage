# Upgrading to 0.2.16 (same package)

**0.2.16 is an in-place upgrade of the same package and the same row, and it is a Client-only patch: the
totals line stops being styled as a special case. The Host source is byte-for-byte the verified 0.2.14 host
— the same file 0.2.15 shipped — so the
remove-then-install order, the data rules and the restart rules below are exactly the ones 0.2.13 and
0.2.14 already followed.** The surface it carries was set by 0.2.13, the first release since 0.2.11 that
changed both halves again.
It is still an in-place upgrade of the same package `@local/dsh-model-usage` and the same row id
`dsh-model-usage`: install it by removing the older row and adding this one, never beside it. It
adds an optional **totals series** to the trend chart, a **`repo` (GitHub Releases) source kind**
backed by two new POST-only host routes, and one **security fix** — the asset redirect host
`release-assets.githubusercontent.com` joins `remoteUpdateAllowedHosts` defaults, and a
`github.com` release-asset URL on the existing `remote-update/preview` route is now also gated by
`remoteUpdateAllowedRepos`. `remoteUpdateEnabled` stays the only switch and stays **off by
default**, so a plain upgrade changes no outbound behaviour at all: after removing 0.2.12 and
installing 0.2.13, restart requires your consent, the ledger path is unchanged
(`usage.jsonl` + `state.json` under the plugin data directory), `enabledAt` is not re-pinned, and
saved source rows in the browser key `dshmu.update.sources.v1` keep their 20-row cap. A row saved
as `dir` / `archive` / `remote` stays valid; a `repo` row can only appear after you add it by hand.
**0.2.15 and 0.2.16 are the smallest kind of release this package makes: only the Client half moves.**
They are the same in-place upgrade of `@local/dsh-model-usage` on the same row `dsh-model-usage`.
0.2.15 changed exactly one behaviour — the chart's **total line became operable** the way a model line
already is (hover shows the grouped exact value, click pins it, keyboard focus plus Enter or Space pins
it, Escape releases it), a bucket that carries one numeric value still renders a visible point, and an
unknown bucket stays unknown instead of being drawn as a fabricated zero. 0.2.16 changes **no** behaviour
at all on top of that: it keeps every affordance, every number and every hit-arbitration rule of 0.2.15
and only removes the total line's special appearance — its dedicated theme-neutral colour
(`TOTAL_COLOR`), its heavier width, its bold legend label and its oversized hollow ring marker
(`total: 4.5`, `fill: none`) — in favour of the ordinary series palette, the normal line width and a
filled marker at the shared visible radius. `src/host/index.js` is
byte-for-byte the verified 0.2.14 host (`sha256 e255666d…f638`, 253 797 B), which is also exactly what
0.2.15 packed: the nine routes, their
`auth: 'required'` fence, every refusal code, every row-config key, the `dshmu.update.sources.v1`
browser key, the ledger path and `enabledAt` are untouched — so nothing an operator can notice during
an upgrade changes except how the total line and its points are painted.

**This document describes the release as designed; 0.2.16 is PREPARED in its own tree — `npm run
check:base` exits 0, and the styling lane reports its own client suite green on the frozen
`src/client/index.ts` (`312834e8…`, 514 087 B; 160 pass / 0 fail) — but this tree is not built, not
packed and not installed,
and its `engines.dsh` is the exact pin `0.2.3-alpha.3` — nothing outside that runtime is claimed,
and no DSH at all has been given this version to install.**
Everything below is the 0.2.11 contract that 0.2.12 carried and 0.2.13 keeps. **0.2.11 itself was
never published as a release and is never rebuilt or replaced** — see [HISTORY.md](HISTORY.md).

### Operator-visible narrowing in 0.2.13 (read this before you upgrade a row you did not write)

A `github.com` release-asset URL that 0.2.12 accepted **for any repository** — host plus the
`releases/download/<tag>/<asset>.tgz` shape was the whole gate — is now refused with
`repo-not-allowed` unless that exact `owner/repo` is on `remoteUpdateAllowedRepos`. The default is
this project's own repository (`kliog/dsh-model-usage`), so **an operator who pointed a remote row at a
third-party repository must name that repository in the config** after upgrading, or the row stops
working. That is a deliberate narrowing, not a regression: a matching file name under somebody else's
repository used to be enough to reach the download path. Shape refusals still come first
(`unsupported-form` / `invalid-url`), so the new gate reveals only which repositories this operator
allow-lists — never whether some repository exists upstream.

Two bounds worth knowing when you read a listing: a Check fetches **one page** of at most 100 rows,
`page` is capped at the documented safety limit of 20 (`limits: { maxPages: 20, perPage: 100 }`), and
hitting the cap reports `truncated: true` — the cap is a stop-loss, never a claim that the list is
complete. And installability now requires **both** the `.tgz` and its `SHA256SUMS.txt` sidecar:
`sums-missing` is a **hard** blocker, while `digest-missing` (sidecar present, GitHub's own digest
absent) stays a soft label. `GET /remote-update/status` distinguishes `no-hosts` from the new
`no-repos` reason, so an operator who configured an empty or all-invalid repository list can see that
it was the repo list, not the host list, that disabled the source.

**Next, 0.2.12, because it changed what "upgrading" meant at the time:** the host and the client of
0.2.12 are the 0.2.11 sources unchanged — 0.2.12 exists so the public source tree has an
installable artifact, a bilingual download page and CI. Upgrading from 0.2.11 (or from any
0.2.x) is therefore a same-package replace with no behavioural migration at all; everything
below is the 0.2.11 contract that 0.2.12 carries. **0.2.11 itself was never published as a
release and is never rebuilt or replaced** — see [HISTORY.md](HISTORY.md).

`@local/dsh-model-usage` 0.2.11 is an **in-place upgrade of the same package
name**. It is not a second plugin and must not be installed beside 0.2.10, 0.2.9,
0.2.8, 0.2.7, 0.2.6, 0.2.5, 0.2.4, 0.2.3, 0.2.2, 0.2.1, 0.2.0 or 0.1.0. The safe chain is
`0.1.0 → 0.2.0 → 0.2.1 → 0.2.2 → 0.2.3 → 0.2.4 → 0.2.5 → 0.2.6 → 0.2.7 → 0.2.8 →
0.2.9 → 0.2.10 → 0.2.11`, replacing one copy at a time.

**0.2.11 is not a client-only upgrade.** Unlike 0.2.10 (whose host was byte-equivalent
to 0.2.9), 0.2.11 changes three *discovery* routes on the Host:
`local-update/versions` now **requires** `?dir=`, a new **non-scanning**
`local-update/metadata` route is added, and `local-update/latest` is **retired to 410**.
Everything else — every statistics window, the 0.2.8 chart time grain
(`granularity=month|week|day` on the total window, the four `month-segment`
within-month buckets), the 0.2.7 versions row shape, the preview route, both remote
routes and every trust gate — is retained from 0.2.10 unchanged. The ledger, the route
surface beneath the chart and the `installBundle` RPC are untouched.

On the client the update dialog gains **one Check and no implicit source**: the footer
holds exactly two buttons, `检查最新本地版本` and `重新读取版本列表` are removed, and the
version list starts empty until the user adds a source row by hand — including an
existing local archive directory.

## Why never enable both

All versions declare the same bundle row id (`dsh-model-usage`) and register
the same summary route (`/api/dsh-model-usage/summary`) and the same live
`llm/stream` observer. Two active copies would double-count model calls into
the same ledger and race on the same route registration. Enable exactly one
version at a time: never enable 0.1.0 and 0.2.x together, never keep 0.2.0 and
0.2.1 together, never keep 0.2.1 and 0.2.2 together, never keep 0.2.2 and
0.2.3 together, never keep 0.2.3 and 0.2.4 together, never keep 0.2.4 and
0.2.5 together, never keep 0.2.5 and 0.2.6 together, never keep 0.2.6 and
0.2.7 together, never keep 0.2.7 and 0.2.8 together, never keep 0.2.8 and
0.2.9 together, never keep 0.2.9 and 0.2.10 together, and never keep 0.2.10 and
0.2.11 together — and the same rule carries through 0.2.12, 0.2.13, 0.2.14, 0.2.15 and this 0.2.16, because
none of them changed the row id, the summary route or the stream observer. Never enable both halves of
any consecutive pair.

## Data compatibility

- The storage path is unchanged: `$DSH_HOME/model-usage/usage.jsonl` and
  `state.json` (default `~/.dsh/model-usage/`). The ledger path is unchanged and
  the row format is unchanged; existing 0.1.0–0.2.7 rows are read as-is, rows
  that recorded missing provider usage still count in `unknownRequests` and are
  never padded to zero.
- `enabledAt` is preserved. 0.2.8 does not reset or re-baseline it, does not
  rewrite the ledger, and stores no grain preference anywhere — the selected
  total grain is in-memory page state only (no `localStorage`, no URL, no
  profile or plugin-directory write).
- 0.2.10 added exactly one piece of persistent state, and it is **browser state**:
  the saved update-source addresses under `localStorage` key
  `dshmu.update.sources.v1` (≤20 rows). **0.2.11 reuses that same key and adds none** —
  no migration step, no second key; stored values are re-validated by the widened
  `dir | archive | remote` classifier, the valid ones are kept and the rest counted, and
  **no source is ever added for the user**: not the default artifacts root, not
  `metadata.allowedRoots`. It is not written to the package directory,
  the profile, `cordis.patch.yml`, the ledger or anywhere under `$DSH_HOME`, so an
  upgrade or rollback of the bundle neither creates nor destroys host-side data —
  and no credential, `?query` or `#fragment` is ever stored in it. Removing the
  bundle leaves that browser key alone; it is not install-time state and no
  install, rollback or backup step touches it. Deleting a row deletes only the
  entry from this local list — no file and no installed package is removed.
- 0.2.14 replaces the historical range with an exact pin (0.2.15 keeps the pin and the fence exactly
  as they are — it moves no Host surface at all — and so does 0.2.16, which moves no Host surface either):
  `engines.dsh` is
  `"0.2.3-alpha.3"`, and it is derived from `scripts/compat-baseline.mjs`, not restated.
  The reason is mechanical: DSH evaluates `engines.dsh` with `includePrerelease` (installed
  `dsh-app-boot/src/plugin-compatibility.ts:51-53`), so the old `">=0.2.2-0 <0.3.0"` admitted
  `0.3.0-alpha.1` and every other untested prerelease of the next minor. Older runtimes
  (0.1.x, 0.2.0, 0.2.1, 0.2.2-rc.x) are now refused by declaration, which is the honest state:
  0.2.14's host fence needs the carrier admission that landed after 0.2.2-rc.2, and nothing in
  this release has been measured on any other DSH. To widen the range, first install and run this
  version on the runtime you want to name, then change the baseline in one place and let the
  gates follow.
- The statistics host/HTTP contract changes **additively on one axis only**:
  `summary` keeps `period`, `tz`, `at`, `chart`, `page` and the optional
  `date=YYYY-MM-DD` day/week windows exactly as before, and gains the optional
  `granularity` parameter for `period=total`. The Monday–Sunday week rule and the
  `local-update/preview` POST keep answering as before. **The table is
  unaffected**: `totals` and `rows` still aggregate the full selected period at
  every grain, so a cached 0.2.7 page keeps working against a 0.2.8 host. The
  reverse also holds: a 0.2.8 page pointed at a pre-0.2.8 host simply gets `400`
  for a grain request and falls back to the default month chart — counts stay
  correct.
- One visible behaviour change is deliberate: the chart-footer **paging block**
  (`.dshmu-chart-pages`: 上一页 / 下一页 / 最新) now appears only when
  `pageCount > 1` or the view is an explicit `page=` request, instead of staying
  mounted on a single page for total/month. The footer row itself
  (`.dshmu-chart-pager`) and its "table shows the full period" note always stay,
  and on `total` the row still carries the three grain buttons, so it is never
  empty. This is control visibility, not removed structure.
- 0.2.8 retains 0.2.4's chart-footer history row (`date`, previous/next,
  Monday–Sunday weeks, pagination only when the window truly has more than one
  24-bucket page), 0.2.5's centred and vertically scrolling page, and 0.2.1's
  chart-interaction guarantees: exact values in tooltips/`title`/`aria-label` use
  grouped thousands (`1,234,567`), clicking pins a point, and Esc clears the pin;
  the raw machine value stays unchanged.

## What 0.2.11 changes

- **The Host discovery surface narrows to explicit input.**
  `GET /api/dsh-model-usage/local-update/versions` now **requires** `dir`: a call without
  it is `400 dir-required` **before any filesystem access**, and the directory is matched
  against the Host's own allow-list (`localUpdateArtifactRoot`, then
  `DSH_MODEL_USAGE_ARTIFACT_ROOT`, then the derived workspace root) **before any stat**, so
  a directory the operator did not configure is `403 dir-not-allowed` and the route can
  never be used to browse the host. Non-absolute / over-long / control-character-bearing
  values are `dir-invalid`; a missing, unreadable or symlinked directory is
  `404 dir-unavailable`; a directory that exists but cannot be listed is `500 versions-failed` — never a silent empty list — and any other internal failure stays `versions-failed`. A new **non-scanning**
  `GET /api/dsh-model-usage/local-update/metadata` answers
  `{package, currentVersion, discovery:"explicit", localUpdateCheck, allowedRoots:[{path, origin}]}`
  and reads no directory. `GET /api/dsh-model-usage/local-update/latest` is **retired to
  `410`** for every method. The `versions` answer keeps every 0.2.7 key and adds `latest`
  plus `reason: null|"disabled"`.
- **Exactly ONE Check.** The main dialog footer holds exactly two buttons —
  `更新来源与自定义路径` and, last, `检查`. The source-manager modal has no Check of its own,
  and 0.2.10's `检查最新本地版本` (check latest) and `重新读取版本列表` (Reload) buttons are
  **removed** together with their DOM markers (`data-dshmu-latest-action`,
  `data-dshmu-versions-action`, `.dshmu-update-latest*`, `.dshmu-update-versions-reload`),
  their locale keys and the explanatory paragraph; the main dialog declares
  `data-dshmu-dialog-explanatory="false"` and carries no `aria-describedby`.
- **No implicit local source, and an existing directory still has to be added.** The
  dialog opens **empty**: `p.dshmu-update-empty[data-dshmu-update-empty="no-sources"]`
  plus an add-source prompt, and the single Check carries `data-dshmu-check-enabled="false"`
  and is disabled. Check walks **only** the saved rows — 0.2.10's "default path first"
  candidate is gone. `metadata.allowedRoots` is rendered **only** as an explicit
  `添加此目录` suggestion (`data-dshmu-source-action="suggest-add"` — **removed in 0.2.13**, where the
  equivalent surface is the `本地浏览` layer: `data-dshmu-browse-action="list"` lists one allow-listed
  directory per explicit click and `"choose"` only fills the input, so **allowedRoots are never
  auto-added** and Add remains the only writer); a row is written only
  when the user clicks it or types it. Nothing is seeded, nothing is migrated in, and no
  source is checked without the user having added it.
- **Rows are unchanged in storage, wider in kind.** The same bounded plugin-scoped
  `localStorage` key `dshmu.update.sources.v1` (`{version:1, items:[…]}`, at most 20 rows)
  is reused — no second key, no migration step. 0.2.11 re-validates the stored values with
  the widened classifier and keeps the valid ones, counting the rest into `dropped`. Each
  row is now classified `dir` | `archive` | `remote` (0.2.10's single `local` kind is split,
  so a directory can never reach the file-preview route and a file can never reach
  `versions`), keeps its own `删除` plus `edit` / `edit-save` / `edit-cancel` controls, and
  carries `data-dshmu-source-value`. **Editing or deleting a row drops exactly that
  source's merged result rows.** Credentials, query tokens, fragments, whitespace and
  control characters are still refused, counted and never persisted; add, edit, delete and
  close still make **no network request at all**; this state still never touches the
  package directory, the profile, the ledger or `$DSH_HOME`.
- **The single Check stays manual, serial and bounded** — at most 20 candidates in row
  order, one request in flight, late results discarded when the dialog closes or a newer run
  starts, no automatic retry, no automatic install — and it reaches only the unchanged
  authenticated routes: `versions?dir=` for a directory row, `POST local-update/preview` for
  an archive row, `POST remote-update/preview` for a remote row. The client route vocabulary
  is now exactly `/summary`, `/local-update/metadata`, `/local-update/preview`,
  `/local-update/versions`, `/remote-update/preview`: `/local-update/latest` and
  `/remote-update/status` are gone from the client source.
- **Merge rules carried over, provenance tightened.** Only Host-validated rows merge,
  de-duplicated by `name`/`version`/`spec`, capped at 200 rows, illegal entries counted and
  never rendered, per-row failure codes plus `成功 N／失败 M／忽略 K`. `data-dshmu-origin`
  is now `dir | archive | remote` — 0.2.10's implicit `listing` origin and its
  `update.rowOriginListing` note are removed, because no row can appear without a saved
  source behind it.
- **Install and rollback are unchanged.** A *Newer* row still opens `确认本地更新`
  (`确认更新` / `返回`), an *Older* row still opens the rollback guide (`知道了`) and is never
  live-installed, the main list still stays mounted with its scroll position, the background
  is still `inert`, Esc still closes only the top sub-dialog, and the official
  `pluginManager.installBundle` RPC is still reached only from an explicit `确认更新`.
- **No new capability, and no gate relaxed.** `scripts/build.mjs` proves it: the host route
  vocabulary is the seven known paths and nothing else, the five `dir` codes and the `410`
  are present, every `node:` builtin the host imports was already imported by 0.2.10 (a
  strict subset), `node:child_process` is absent, the outbound request call-site count did
  not grow, and `remoteUpdateEnabled` / `remoteUpdateAllowedHosts` / `remoteUpdateMaxBytes` /
  `remoteUpdateTimeoutMs` / `digest-mismatch` / `localUpdateCheck` / `SHA256SUMS.txt` all
  survived. Remote preview stays **off by default**, the local routes still make no network
  request, and nothing installs on read.
- **Unchanged:** every statistics window and the 0.2.8 grain contract, the 0.2.5 layout, the
  0.2.4 footer row, the `date=YYYY-MM-DD` windows, the ledger, the remote bounds, the row id
  and the injections, and the absence of a Config schema.

## What 0.2.10 changed (retained, except where 0.2.11 supersedes it)

> 0.2.11 supersedes three points below: the footer is no longer "Check plus a source
> button **and** the 0.2.10 latest/reload controls", Check no longer walks "the default
> path first", and the 0.2.6 latest channel with its Refresh action and default path is
> **retired to 410**. The source-manager modal, the bounded `dshmu.update.sources.v1`
> storage, the merge rules and the layered sub-dialogs are retained.
- **Client-only.** The Host source is the 0.2.9 host with its version stamp: same
  routes, same auth fence, same validation order, same bounds. 0.2.10 adds no
  route, no response field, no row-config key and no relaxation;
  `scripts/build.mjs` refuses a build whose comment-stripped host differs from the
  0.2.9 host source.
- **0.2.9's single folded address input is gone.** Addresses are now managed: the
  main update dialog's footer button `更新来源与自定义路径` opens an **independent
  source-manager modal** (`role=dialog`, `aria-modal`, `.dshmu-source-manager`) that
  holds **one persistent row per saved address**, each with its own `删除` (Delete)
  control at the row's right end, above a compact add field and an `添加` (Add)
  button. `完成` (Done) closes it; Esc returns to the update dialog.
- **The rows persist in browser `localStorage`** under one bounded, plugin-scoped
  key `dshmu.update.sources.v1` (`{version:1, items:[…]}`, at most 20 rows; a
  host-side archive path ≤4096 characters or an `https` archive URL ≤2048
  characters). Values are validated before the write and again after the read;
  anything carrying `user:pass@`, a `?query`, a `#fragment`, whitespace or control
  characters, a non-`https` scheme or a non-archive shape is refused, counted and
  **never persisted** — no credential or token is ever stored, and this state never
  touches the package directory, the profile, the ledger or `$DSH_HOME`.
- **`检查` (Check) is the last button on the main dialog footer, beside the source
  button.** It is manual, serial and bounded: the default path first, then the
  saved, recognised rows in row order, **at most 20 candidates, one request in
  flight, late results discarded when the dialog closes or a new run starts, no
  automatic retry** — and it walks only the **existing** routes (`GET
  local-update/versions`, `POST local-update/preview`, `POST remote-update/preview`;
  `remote-update/status` is never called and nothing is polled). Add, open and
  delete make no network request at all.
- **Only validated results merge.** A row is accepted only on the Host's
  authoritative `name`/`version`/`spec`; duplicates collapse on that triple, the
  displayed list is capped at 200 rows, illegal entries are counted and never
  rendered, and the run reports per-candidate failure codes plus
  `成功 N／失败 M／忽略 K`, so a partial failure can never hide a success. Merged rows
  keep their provenance as attributes and a per-row note
  (`data-dshmu-origin` / `data-dshmu-install-channel` = `listing|local|remote`), not
  as a badge; a remote row's note states that the Host-staged local archive is what
  would install.
- **Install and rollback became their own sub-dialogs.** A *Newer* row opens
  `确认本地更新` (buttons `确认更新` / `返回`); an *Older* row opens the separate
  rollback-guide dialog (`知道了`) and never a live install. The main version list
  stays mounted, is not rebuilt, and **keeps its scroll position**; while a
  sub-dialog is open the background is `inert` and unreachable, Esc closes only the
  top layer and returns focus to that row's install button, and the official
  `pluginManager.installBundle` RPC is reached only from an explicit `确认更新`.
- **Unchanged:** every statistics window, the 0.2.8 grain contract, the 0.2.7
  versions list and its newest / current / older labels, the 0.2.6 latest check with
  its Refresh action and default path, the 0.2.5 layout, the 0.2.4 footer row, the
  ledger, the remote bounds, and the default-off `remoteUpdateEnabled` switch.
- **Nothing about the data changed.** Same ledger, same `state.json`, same
  `enabledAt`, same row id, same injections, no Config schema. Saved source rows are
  browser state: they survive an in-place bundle upgrade and are not part of any
  archive, profile file or install-time backup.

## What 0.2.9 changes (retained)

- **Client — one address input.** The folded `<details>` in the update dialog
  (closed by default) now holds exactly one free-text field, one short hint that
  follows the recognised kind, and one **Check** button; Enter does the same as
  Check. The 0.2.7/0.2.8 source radio pair, the duplicate explainer lines, the
  read-only archive-directory row and the disabled GitHub placeholder are gone.
  An absolute DSH host path ending in `.tgz` is the local archive case and runs the
  unchanged `POST /api/dsh-model-usage/local-update/preview`, bounded to the strict
  `v<semver>/local-dsh-model-usage-<same semver>.tgz` layout; a `.tar.gz` spelling is invalid
  and never saved or sent, while an
  `https://` archive link (or a bare `github.com/owner/repo`, normalised to
  `https://` before sending) is the remote case and runs the new
  `POST /api/dsh-model-usage/remote-update/preview`. Anything else disables Check
  and sends no request.
- **Remote is off by default.** The new route is inert unless the plugin's raw
  row config carries `remoteUpdateEnabled: true` (the boolean `true`, not a
  truthy value). Off, it answers `503 remote-disabled` without reading the body
  and the status route answers `enabled: false`; the Host makes no outbound
  request on page load, dialog open, typing or any automatic refresh. Only an
  operator's explicit **Check** can start one. `localUpdateCheck` still controls
  only the two local scans.
- **Bounded, allow-listed, archive-only fetch.** `https:` only, default port
  only, no URL credentials, no IP literal, no local-only host suffix; the
  effective allow-list is `remoteUpdateAllowedHosts`, defaulting to
  `github.com` + `objects.githubusercontent.com`. A configured list **replaces**
  the defaults rather than extending them, and matching is exact. `github.com` is
  accepted only for the exact `/owner/repo/releases/download/<tag>/<asset>.tgz`
  release-asset shape — **archive links only**, never a repository page, release
  page, tag page or source archive (`400 unsupported-form`). Other allow-listed
  hosts accept any `https` `.tgz`/`.tar.gz` path. Redirects are followed at most
  3 times and each hop is revalidated; a configured proxy is refused, never
  bypassed.
- **Size and time caps, one at a time.** The compressed archive is capped by
  `remoteUpdateMaxBytes`, default and hard maximum **16 MiB** (configured values
  clamp to 1 KiB…16 MiB); `remoteUpdateTimeoutMs` defaults to 15,000 ms and
  clamps to 3,000…60,000 ms per request; a second concurrent preview answers
  `409 busy`.
- **Optional pins are comparison digests.** `remoteUpdatePins` maps a SemVer
  version to a 64-hex SHA256. Only well-formed pairs are used (malformed pairs
  are ignored), a version with no entry is not pinned, and a mismatch for a
  pinned version answers `422 digest-mismatch` before the archive is offered for
  install. A pin is not a publisher signature or an authenticity guarantee — it
  only compares bytes with the digest the operator wrote down.
- **Staging is local and private.** The verified archive is written under
  `$DSH_HOME/model-usage/remote` (mode 700, files 600) as
  `local-dsh-model-usage-<version>-<sha256>.tgz`; nothing is extracted or
  executed and no install is attempted. The preview response's `spec` is the
  only value the page may hand to the official `pluginManager.installBundle`,
  and only after the same explicit native confirmation as the local case. The
  browser never contacts a remote host directly.
- **Read-only status route.** `GET /api/dsh-model-usage/remote-update/status`
  reports `{ enabled, reason, hosts, maxBytes, timeoutMs }` with no filesystem
  scan and no network request. The two remote routes sit behind the same
  connection fence and method rules as the local-update routes.
- **Unchanged:** the chart contract from 0.2.8, every statistics window, the
  ledger format and path, the slot registration and page key, the three local
  update routes and the whole install confirmation flow. No Config schema is
  declared; the `remoteUpdate*` keys are optional raw row-config values read
  defensively. Setting them is an operator action, not something this package
  writes.

## What 0.2.8 changes (retained)

- **Host:** the authenticated summary route parses one new optional parameter,
  `granularity=month|week|day`, and accepts it with `period=total` only. An
  unknown token, an empty value, or a grain paired with `day`/`week`/`month` is a
  `400` produced by validation **before the ledger is read**; it is never a
  silently ignored parameter. A supplied grain is echoed as a top-level
  `granularity` key right after `period`; an omitted grain is not echoed, so the
  0.2.7 total body and its key order (`period, tz, enabledAt, generatedAt,
  totals, rows`) are reproduced byte-for-byte. `timeline.unit` now ranges over
  `month | week | day | month-segment | hour`:
  - `period=total` → `month` (default, unchanged) / `week` (7-day Monday–Sunday
    civil week) / `day`;
  - `period=month` → `month-segment`, the four fixed within-month segments days
    **1–7, 8–14, 15–21 and 22 to the last day of that month**, on half-open civil
    bounds. 0.2.7 bucketed that window per day (`unit: 'day'`, up to 31 points on
    two pages); a month is now at most four points and always one page.
  Segment four is length-driven (28–31 days), never a fifth bucket, and ends
  exactly at the next month's first local midnight — so the segments are
  contiguous and **no day is counted in two neighbouring buckets: there is no
  overlap at the chart's end day**. Paging is untouched at every grain
  (`pageSize: 24`, `pageCount = ceil(real buckets / 24)`, omitted page = latest,
  out-of-range page clamps), and `totals`/`rows` stay the full-period aggregate.
- **Client:** the chart footer gains a three-button grain group
  (`.dshmu-chart-pager--grain` > `span.dshmu-chart-grain[role=group]` > three
  `button.dshmu-grain-btn[data-dshmu-grain]` with `aria-pressed` and `.is-active`)
  shown only on the **total** tab; the four period tabs and their order are
  unchanged. The default grain is `month` and, because that equals the 0.2.7
  default, the first-load request URL is identical to 0.2.7 — only a departure
  from the default adds `granularity=`. Selection is session-only in-memory state
  that survives tab switches and resets on reload. The X-axis label stride is now
  width-driven per page with the terminal tick always drawn, and the outermost
  pair is measured with the `start`/`end` anchor asymmetry taken into account
  (a first or last label consumes a full label width toward the plot, so that pair
  yields once more), so segment and week labels cannot overlap; `month-segment`
  and `week` tooltips carry the full
  inclusive span (e.g. `2026-11-22 ~ 2026-11-30`, never a next-month date). New
  localized keys: `chart.grain.aria`, `chart.grain.month|week|day`,
  `chart.grain.tip.*`, `chart.unit.week`, `chart.unit.month-segment`,
  `chart.unitTip.week`, `chart.unitTip.month-segment`.
- **Unchanged:** the ledger format and path, `enabledAt`, the slot registration
  and page key, the four windows themselves, every counting rule, the
  `local-update/preview` + native-confirmation install flow, 0.2.7's versions scan
  and modal, and (until 0.2.11 retired it) 0.2.6's latest check with its Refresh action
  and default path.
  No Config is declared and no new route is added.

## What 0.2.7 changed (retained)

- **Host:** one more authenticated, read-only route on the same carrier —
  `GET /api/dsh-model-usage/local-update/versions` →
  `200 {"source":{"kind":"local","path":string|null},"currentVersion","versions":[{"path","spec","name","version"}],"truncated"}`,
  `405` + `Allow: GET` for any other method, bare `401`/`403` from the fence
  (answered before the method check and before any filesystem access),
  `Cache-Control: no-store` on success, and `500 {"error":"versions-failed"}`
  only for a genuine internal failure. Unlike `/latest` it applies **no
  newer-than rule to the listing**: every archive that passes the same
  checksum + identity validation is named, newest-first, older, current and
  newer alike, including this package's own tarball when it sits in the
  `v<semver>/local-dsh-model-usage-<same semver>.tgz` layout. Scan bounds are
  wider (≤ 512 entries, ≤ 64 version dirs, ≤ 128 candidates, ≤ 128 validations,
  ≤ 96 MiB read); hitting one sets `truncated: true` rather than failing. The
  root resolution, the "explicit root is the whole decision" rule, the
  no-request-input rule and the read-only promise are inherited unchanged from
  0.2.6, and `localUpdateCheck: false` now switches off **both** scans.
- **Client:** the Update (local) surface becomes a real dialog in DSH's
  `shell.overlay` slot (`role="dialog"`, `aria-modal`, labelled title, backdrop,
  focus taken and returned, Tab confined, Esc to close — close is ignored while
  an install or a cancel is in flight). It lists 本机可用版本 / "Local builds on
  this host" with a **Newer / Current / Older** (可更新 / 当前 / 较旧) label per
  row and the running version named above the table. The default source is the
  scanned **local directory**, whose path is shown read-only, and the manual
  custom-path control is **folded** into a closed-by-default
  更新来源与自定义路径 / "Update source and custom path" `<details>`. A disabled
  GitHub row documents the extension point and issues nothing: this build makes
  **zero network requests**. 0.2.6's check-latest button, its refresh and the
  default path it filled were kept verbatim on their own channel until 0.2.11 retired
  that channel to `410`.
- **What still gates an install — nothing looser.** Only a row labelled *Newer*
  can start one, and it runs the unchanged
  `POST /api/dsh-model-usage/local-update/preview` followed by the explicit
  native confirmation before `installBundle` is called once. A *Current* row's
  button is disabled. An *Older* row is **never live-installed**: it only shows
  the official rollback wording (remove the running version on the Plugins page,
  then install the archived older tarball), which is the documented
  official remove → install order performed by the operator. The
  preview route still refuses every equal-or-older archive with `422 not-newer`,
  so the list cannot become a downgrade path.
- **Ledger, statistics, layout:** untouched. The 0.2.7 host legitimately differs
  from the packed 0.2.6 host by this added route; b4 asserts the difference is
  the addition (and that `/latest` survived), and b1/b2/b5/b7/b9 keep running the
  preserved routes.

## What 0.2.6 changes (retained)

- **Host:** one new authenticated read-only route on the same carrier —
  `GET /api/dsh-model-usage/local-update/latest` → `200 {"update":null}` or
  `200 {"update":{"path","spec","name","version"}}`, `405` + `Allow: GET` for any
  other method, bare `401`/`403` from the fence, `Cache-Control: no-store` on
  success. The artifact root is resolved on the Host (row config
  `localUpdateArtifactRoot` → env `DSH_MODEL_USAGE_ARTIFACT_ROOT` → the derived
  workspace `artifacts` directory); no request can point it elsewhere, and an
  explicit root that is relative, missing, symlinked or not a directory stops the
  check with `{ "update": null }` instead of falling back to the environment
  variable or a derived root. An archive is offered only if it passes the
  preview's checks **and** matches the SHA256 in its own `SHA256SUMS.txt`,
  newest-first, skipping corrupt/foreign/unbound candidates. The route performs no
  write. Offered archives are `v<semver>/local-dsh-model-usage-<same semver>.tgz`
  only: a `.tar.gz`, a loose root-level archive, a foreign name, or a
  non-semver directory such as `v0.2` is simply not a candidate.
- **Client:** the Update (local) panel gains the explicit
  **Check the newest local build** / 「检查最新本地版本」 action, and the page's
  existing **Refresh** button re-reads the answer too (in parallel with the
  statistics request, no second refresh control). The reported `path` becomes the
  field's **default** — never overwriting a path the user typed, never resetting
  an existing preview — and the reported name/version are shown beside it.
  Triggers are open / refresh / panel-open only, with a shared 5-second cooldown
  and one request in flight: no polling, no new timers.
- **Nothing else:** no new Config (`defineConfig` is still absent, the patch row
  still carries no `config:` key), no changed sidebar entry or row id, no new
  summary query field, no ledger write, no layout change.
- **The install decision is unchanged:** a latest check never installs anything
  by itself. The retained **Update (local)** flow still requires the explicit
  preview POST and the explicit native confirmation before
  `pluginManager.installBundle` runs.

## What 0.2.5 changed (retained)

0.2.5 was layout-only: the page root became `div.dshmu-shell` filling the main
pane, the content column `div.dshmu-page` gained `margin:0 auto` on its 960px
reading measure (the same measure DSH's own Plugins and Automation pages use), so
the page is centred in the main pane rather than stuck to its left edge; and
`.dshmu-shell` became the page's only vertical scroll container
(`min-height:0; overflow-y:auto`), so header, tabs, chart, table and footnote
scroll as one region and the chart-footer navigation row is reachable on a short
window. Horizontal table scrolling (`.dshmu-scroll { overflow-x:auto }`) and the
narrow-pane compaction (now measured with `@container dshmu (max-width: 640px)`,
with the previous `@media` rule kept as a fallback) stayed. 0.2.6 keeps every
part of that.

## What 0.2.4 changed (retained)

0.2.3 put a full history strip on the same row as the four window tabs. 0.2.4
removes that strip entirely. Day/week navigation now lives in the existing
trend-chart footer row: **Previous** and **Next** step one calendar day or one
Monday–Sunday week, and the optional `date` field (`YYYY-MM-DD`) sits at the right
end of that same row. Previous is disabled only at the enable day/week bound
(there is no recorded usage before it); Next is disabled only at the current
day/week, so the UI never requests a future window. True chart pagination stays a
separate control and is rendered only when the selected window genuinely has more
than one 24-bucket page (for example a 25-hour DST day); a normal day or week
shows no pager. Switching to total/month removes the day/week controls. See
`docs/DETAIL.md` for the exact query fields and response.

## Two upgrade paths

### A. In-app Update (local) — implemented, trial package

The page's **Update (local)** / **更新（本地）** button opens the version dialog.
**Since 0.2.11 there is no default list at all** — the dialog opens empty with the
add-source prompt and the single **检查** disabled. An operator adds a source row by hand
in the separate **source-manager modal** — an absolute DSH host-side archive **directory**,
an absolute DSH host-side `.tgz` path, or an `https` archive address — and the manual
**检查** on the dialog footer then walks **only those saved rows** through the same
authenticated routes (`versions?dir=`, `preview`, `remote preview`). Either way the row's Install
opens its own confirmation sub-dialog, and only an explicit **确认更新** makes the
client call the native `pluginManager.installBundle` to replace the same package
in place. The button, preview, the discovery check, the mocked native flow and the
dialog layer are verified offline in this trial package; a real install remains a
later, user-approved step. See `docs/LOCAL-UPDATE.md` for the exact contract and
result limits.

Preview requires an archive version strictly newer than the running package
(0.2.6). If the chosen `.tgz` path is the same path already saved for the
dependency, the native installer refuses with `already-installed` before
changing the old version; use a new/versioned file path rather than a custom
remove/install workaround. `expected` is checked after the package-manager run
and restoration is best-effort, not an atomic rollback.

### B. Manual replacement through DSH's plugin manager (later, approved stage)

This repository stage only produces and verifies an independent trial package;
it does **not** install anything into the real profile, does not attach a real
browser, and does not restart any service.

When the user approves the actual replacement:

Replace the running release with the one this tree builds (0.2.11 over 0.2.10, or
whatever pair you are actually moving between). `<from>` and `<to>` below are those two
versions; the steps are not version-hardcoded.

1. Read the current state first (installed version, profile name, running
   tasks) with read-only commands — `dsh --profile <profile> plugin list`, or the GUI
   **Plugins** page.
2. Verify the new tarball's own `SHA256SUMS.txt` (`sha256sum -c`, run inside the version
   directory that holds it) and inspect the archive's `package.json` identity/version and
   `engines.dsh` range (0.2.11 declares `>=0.2.2-0 <0.3.0`; the running `dsh --version`
   must satisfy it).
3. Remove the currently installed `<from>` through DSH's own plugin manager (GUI
   **Plugins** or `dsh plugin --profile <profile> remove @local/dsh-model-usage`), so only
   one copy remains. Installing over an already-selected bundle fails with
   `already-installed` before anything changes.
4. Install the `<to>` tarball through the same official path — GUI **Add plugin**,
   `dsh plugin --profile <profile> add <absolute path to
   artifacts/v<to>/local-dsh-model-usage-<to>.tgz>`, or `plugin_manager install_bundle`.
   This tree's own `npm run pack:local` writes exactly that layout under
   `artifacts/v<version>/` — the directory name is derived from `package.json`, so it is
   `artifacts/v0.2.13/` for this release and it never writes into an older version's directory.
5. Compose/verify before restarting: `dsh --profile <profile> --dump-config`
   must show exactly one `dsh-model-usage` row.
6. Refresh the page. On 0.2.11 the update dialog opens **empty**: add the source rows by
   hand (a host directory, a strict-layout `.tgz` path, or an `https` archive address) and
   press the single **检查** / Check. A restart is only needed if DSH's composition reports
   `restart-required`. **Any restart of the user's running web profile requires the user's
   explicit consent and must happen while no task is running.** Do not start a second server.
7. If anything fails, remove `<to>` and reinstall the archived `<from>` tarball the same
   official way, after verifying its `SHA256SUMS.txt`; the ledger and `enabledAt` remain
   valid in both directions.

## What a direct archive path now has to look like

This public source tree narrows one thing beyond 0.2.11: `POST /api/dsh-model-usage/local-update/preview`
opens an archive only when it lives at `<one allowed artifact root>/v<semver>/local-dsh-model-usage-<same semver>.tgz`
and that version directory's `SHA256SUMS.txt` still matches the bytes. The refusal answers are
`400 invalid-path`, `403 path-not-allowed`, `404 dir-unavailable` / `404 not-found`,
`422 sums-missing` and `422 digest-mismatch` — and they differ in cost: the
`400`/`403`/`404` ones are decided before the archive is opened, while the two `422` answers
are computed from the archive's bytes, because comparing a recorded digest means hashing the
file. Neither kind extracts, writes or installs anything.

In practice nothing you do changes: the rows the dialog saves and the version list produces
already point at that layout, so an upgrade from 0.2.10 keeps working. What stops working is
typing a loose tarball path (a `~/Downloads/local-dsh-model-usage-0.2.11.tgz`, a `.tar.gz`
spelling — which the client now refuses to save as a local row at all — or an archive that was
never checksummed) and expecting the Host to open it: install that build through the official
remove-then-install path instead. The remote preview, its
staging directory and pins, and the rollback guide are untouched by this narrowing.

## Rollback

The ledger is append-only and version-agnostic, so rolling back to 0.2.10 (or
further) keeps all counts. What disappears on rollback is only what the newer
version added: in this case the 0.2.11 layer — the single footer 检查 over
explicitly added rows, the non-scanning `metadata` route, the required `dir`, and
the narrowed preview boundary. Because the statistics contract and the ledger
format never changed, no data is migrated in either direction; a rolled-back
0.2.10 page still answers against the same Host, but it calls the implicit
`versions` read and the `/latest` route that 0.2.11 retired to `410`, so an older
client needs its own older host.
The saved source rows are browser `localStorage` under
`dshmu.update.sources.v1`, so a rollback leaves that list in place (0.2.9 simply
does not read it); clearing it is a deliberate user action in the modal, and
deleting a row there removes no file and uninstalls nothing. Roll back the same
way the release was installed: **remove first, then install** the archived
predecessor tarball `artifacts/v0.2.10/local-dsh-model-usage-0.2.10.tgz` after
verifying its `SHA256SUMS.txt` (the archived predecessor of whatever release is
actually running). If an update attempt fails after a partial
replacement, follow DSH's recovery message and reinstall the last known-good
version before restarting anything.
