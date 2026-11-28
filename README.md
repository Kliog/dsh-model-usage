# Model usage 0.2.12

[English](README.md) · [中文](README.zh.md)

**A DSH Web GUI plugin: model-usage statistics for your own DeepSeek Harness.** A sidebar
entry (“Model usage” / 用量统计) opens a statistics page with **total / month / week / day**
windows, a multi-model token trend chart (24 buckets per page, hover and click-to-pin,
grouped exact values, compact K/M/B/T), a day/week history row, and an update dialog whose
only action is an explicit **Check** over sources you added by hand. It counts only calls
made after it is enabled, and records no conversation content and no credentials.

## Quick start — which file to download, how to verify it, how to install it

**Release status: no prebuilt package yet.** `v0.2.12` has not been tagged and no GitHub
Release exists, so there is **nothing to download from Releases right now** — build the
tarball from this source tree instead. When `v0.2.12` is published, the files to look at are:

| File | What it is |
|---|---|
| `local-dsh-model-usage-0.2.12.tgz` | **the installable DSH package**, attached to the `v0.2.12` **Release** |
| `SHA256SUMS.txt` | its checksum manifest, in the same Release |
| `Source code (tar.gz / zip)` | **not** a package — GitHub's automatic archive of the tag |

> **Only the `.tgz` attached to a Release is an installable package; GitHub's auto-generated
> “Source code” archives are not.** They carry no `files`-whitelist check, ship no
> `SHA256SUMS.txt`, and contain no built `dist/`, so DSH cannot load them as a bundle.

**1. Build the package from source** — needs Node.js 22.18+ (this release was built and
verified on node `v24.22.3` with npm `11.19.1`) plus a `tar` that can list and extract gzipped
tarballs. No `npm install`, no lockfile, no build-script approval:

```sh
npm run build        # gate the sources, emit dist/
npm run test:all     # host unit + client harness + integration tests
npm run pack:local   # -> ./artifacts/v0.2.12/local-dsh-model-usage-0.2.12.tgz + SHA256SUMS.txt
```

**2. Verify** — from the directory that holds both files. The manifest stores the bare file
name after two spaces, so the check keeps working when you move the pair together:

```sh
sha256sum -c SHA256SUMS.txt
# expected: local-dsh-model-usage-0.2.12.tgz: OK
```

**3. Install** — through an official DSH path only: the GUI's **Plugins → Add plugin**
(tarball / local path), or the CLI:

```sh
dsh plugin --profile <name> add ./artifacts/v0.2.12/local-dsh-model-usage-0.2.12.tgz
```

Upgrading is **remove the old version first, then add the new tarball**; installing over an
already-selected bundle fails with `already-installed` and changes nothing. Rollback is the
same official path with the previous tarball. **Do not install from `main` or from a `github:`
source**: that makes what you run depend on that day's commits. Nothing in this repository
installs, enables, disables, restarts or replaces a running service.

- **Applies to DSH:** `>=0.2.2-0 <0.3.0` (`engines.dsh`, checked at install and at startup).
  Measured here against DSH `0.2.2-rc.3` by static and offline checks only.
- **Verified / not verified:** the build gates and the offline test suites are reproducible
  from a clean clone; a real browser render, a real install into a real profile, and the
  update dialogs' behaviour inside DSH are **not** verified by them — see
  [What is verified, and what is not](#what-is-verified-and-what-is-not).
- **Source repository:** `https://github.com/Kliog/dsh-model-usage` — public, `main` is
  `3f3e6d4612ac6964c8e96fcfd74feb91e266719d`. No tag and no Release has been published yet.
- **Licence:** MIT, see [LICENSE](LICENSE). Third-party/runtime obligations and the two
  open attribution items are listed in [docs/THIRD-PARTY.md](docs/THIRD-PARTY.md).

## What this release is

**0.2.12 is a packaging release; the shipped code is the 0.2.11 contract.** The host and the
client are unchanged from 0.2.11: every route, refusal code, trust gate and dialog described
below is exactly what 0.2.12 ships. The version exists so this public source tree gets an
installable artifact of its own, a bilingual download page and CI. **`0.2.11` is deliberately
skipped as a release number** — it was built in the maintainer's private tree, was never
published, and these sources differ from it, so it is never rebuilt, republished or replaced.
See [docs/HISTORY.md](docs/HISTORY.md) and [docs/UPGRADE.md](docs/UPGRADE.md).

Model usage statistics for the DSH web GUI. The plugin adds a sidebar entry
("Model usage" / 用量统计) that opens a standalone statistics page with four
windows: **total, month, week, day**. The page keeps the 0.2.1 interactive
multi-model token trend chart (24-bucket pages, hover/click-to-pin, grouped
exact values), the 0.2.2 **Update (local)** action, the 0.2.4 chart-footer
day/week history row and the 0.2.5 centred/scrollable page. **0.2.8 changed the
chart time grain** — the **total** window gained an optional grain switch —
**month | week | day** (natural calendar month stays the default, the week bucket
being a 7-day **Monday**-Sunday civil week), and the **month** window's own chart
moved from day-by-day buckets to the four fixed within-month segments **1-7,
8-14, 15-21, 22 to month-end** under `timeline.unit: 'month-segment'`, which ends
on the last day of that month so there is **no overlap at the end day**. Paging
stays at **24 buckets per page** at every grain, and the table below the chart
still aggregates the **full period** regardless of grain or chart page. **0.2.10
kept that grain and turned the folded address input into an independent
source-manager modal; 0.2.11 keeps all of it and makes the check explicit-only**:
the update dialog footer now carries exactly **one** Check, `检查最新本地版本` and
`重新读取版本列表` are removed, no source is implicit any more — **even an existing local
archive directory must be added by hand** — and on the Host `dir` becomes required on
the versions route, a non-scanning `metadata` route is added, and `local-update/latest`
is retired to `410`. **0.2.7 extends the in-place Update (local)
action into a local-sources modal**: a second authenticated, read-only route —
`GET /api/dsh-model-usage/local-update/versions` — lists every validated local
archive of this package, the modal shows that list with a Newer / Current / Older
label per row, and the retained preview plus the explicit native confirmation
still gate every install.


## 0.2.11: one footer Check, explicit sources only, `dir` required on the Host

**0.2.11 is not client-only.** The statistics surface, the preview route and both remote
routes stay exactly as 0.2.10 shipped them, but three discovery routes move so that no
check source can be implicit:

- `GET /api/dsh-model-usage/local-update/versions` **requires `dir`**. Without it the
  answer is `400 dir-required` **before any filesystem access**; a directory the Host does
  not allow is `403 dir-not-allowed` **before any stat**. The directory may only select one
  of the roots the operator already configured (`localUpdateArtifactRoot` →
  `DSH_MODEL_USAGE_ARTIFACT_ROOT` → the derived workspace root), so the route can never be
  used to browse the host. The scan stays read-only, depth-one, capped and network-free,
  and the answer keeps the 0.2.7 keys plus `latest` and `reason`.
- A **new, non-scanning** `GET /api/dsh-model-usage/local-update/metadata` answers
  `{package, currentVersion, discovery:"explicit", localUpdateCheck, allowedRoots:[{path, origin}]}`.
  It reads no directory and lists nothing; its `allowedRoots` are rendered **only** as an
  explicit `添加此目录` suggestion button that the user has to click.
- `GET /api/dsh-model-usage/local-update/latest` is **retired** — `410` for every method —
  and the client source no longer contains it, because that route was the last implicit
  local source.

On the client:

- **Exactly one Check.** The footer holds two buttons and nothing more:
  `更新来源与自定义路径` and, last, `检查`. The source-manager modal has no Check of its own;
  0.2.10's `检查最新本地版本` and `重新读取版本列表` buttons, their DOM markers and their locale
  keys are removed — not hidden.
- **Nothing implicit.** The dialog opens **empty** with the add-source prompt
  (`data-dshmu-update-empty="no-sources"`) and the single Check **disabled**. Check walks
  **only** the rows the user added, and **an existing local archive directory counts as a
  row only after the user adds it**. No default path, no auto-seeded root, no auto-run on
  open, on refresh, on a storage event or on browsing.
- **Three explicit source kinds.** `dir` (absolute host directory → `versions?dir=`),
  `archive` (absolute host `.tgz` path → the unchanged preview route, bounded to the strict
  `v<semver>/local-dsh-model-usage-<same semver>.tgz` layout — a `.tar.gz` spelling is not it) and `remote`
  (`https` archive URL → the unchanged remote preview route). Rows keep living in the same
  bounded `localStorage` key `dshmu.update.sources.v1` (≤20 rows, re-validated on read,
  credentials / `?query` / `#fragment` refused and never persisted); editing or deleting a
  row drops exactly that source's merged rows.
- **Safety unchanged, and provably so.** No new module import, no child process, no new
  outbound call site, no unauthenticated route; remote preview stays **off by default**
  behind `remoteUpdateEnabled`; the versions/preview/metadata routes make no network
  request and install nothing; an older archive is still never live-installed and only
  points at the official remove-then-install rollback; installing still requires the
  separate `确认本地更新` dialog and an explicit `确认更新`.

## 0.2.10: an independent source-manager modal, a manual Check, layered sub-dialogs

0.2.10 was still the same package and the same row, and it was a **client-only**
release: its Host source was the 0.2.9 host with a version stamp, so **no route, no
response field and no trust gate moved** — 0.2.10's build gate compared the two host
sources with comments normalised away and refused any real difference. (0.2.11 replaces
that equality gate with the surface gate described above.)

- **The addresses moved out of the dialog into a modal of their own.** 0.2.9's
  single folded `<details>` input is retired — no `<details>` is rendered at all.
  The main dialog footer's first button, `更新来源与自定义路径` / *Update sources &
  custom path*, opens the **source-manager modal** (`role="dialog"`,
  `aria-modal="true"`): **one persistent row per saved address**, each row with
  **its own `删除` / Delete button at its right end**, above one compact field with
  an `添加` / Add button. `完成` / Done closes it; Esc returns to the update dialog.
- **One bounded browser key, and no secrets in it.** Rows live in `localStorage`
  under `dshmu.update.sources.v1` (`{version:1, items:[…]}`, **at most 20 rows**;
  a host archive path ≤4096 characters, an `https` archive URL ≤2048 characters).
  Every value is validated before the write **and again after the read**: anything
  carrying credentials (`user:pass@`), a `?query`, a `#fragment`, whitespace or
  control characters, a non-`https` scheme, or a shape that is neither an absolute
  host `.tgz` path nor an `https` archive address is refused and counted,
  **never persisted** — so no credential or query token ever lands on disk, and
  nothing is written into the package directory, the profile or the ledger.
- **Adding, opening and deleting perform no network request at all.** Those three
  actions touch in-memory state and `localStorage` only.
- **`检查` / Check is the last button in the main footer, beside the source
  button, and it is manual.** A 0.2.10 run walked the current default path first, then the
  saved, recognised rows in row order: **at most 20 candidates, one request in
  flight, late results discarded when the dialog closes or a newer run starts, no
  automatic retry, no automatic install** — and it uses only the **existing**
  routes and **existing** response fields (`GET local-update/versions`, `POST
  local-update/preview`, `POST remote-update/preview`; the read-only `GET
  remote-update/status` stays on the Host but the client never calls or polls it).
- **Only validated results merge, and nothing is hidden.** A row enters the list
  only on the Host's authoritative `name`/`version`/`spec`; duplicates collapse on
  that triple, the display caps at **200 rows**, illegal entries are counted and
  never rendered, provenance stays visible as attributes plus a per-row note
  (`data-dshmu-origin` / `data-dshmu-install-channel` = `listing|local|remote`) —
  there is no separate staged-badge. The run reports per-candidate failure codes
  plus `检查完成：成功 N 条，失败 M 条，忽略 K 条`, so a partial failure never hides a
  success.
- **Install and rollback are their own sub-dialogs, and the list does not jump.**
  A *Newer* row opens `确认本地更新` (`确认更新` / `返回`); only that explicit
  confirmation hands the official `pluginManager.installBundle` RPC the validated
  staged or local spec. An *Older* row opens the separate rollback-guide dialog
  (`知道了`) and never a live install. The main version list stays mounted, is not
  rebuilt, **keeps its scroll position**, the background is `inert` while a
  sub-dialog is open, and Esc closes only the top layer and returns focus to that
  row's install button.

## 0.2.9: one address input, local or remote (remote off by default) — retained surface

0.2.9 is still the same package and the same row. It touched only the folded
`<details>` in the update dialog, which then held **one free-text address input**,
one kind-aware hint and one **Check** button; the 0.2.7/0.2.8 source radio pair,
duplicate explainer lines, read-only archive-directory row and disabled GitHub
placeholder are gone. Enter did the same as Check. The value classifies itself
with string logic only — no request, timer or file read. **0.2.10 retired that
single input in favour of the persistent source rows above; the classification
rule itself is unchanged:**

- an **absolute DSH host path** ending `.tgz` takes the unchanged
  `POST /api/dsh-model-usage/local-update/preview` (bounded to the strict
  `v<semver>/local-dsh-model-usage-<same semver>.tgz` layout below) and the unchanged
  native confirmation; a `.tar.gz` spelling is not saved and is never previewed, while
  a remote `https` link still accepts both spellings;
- an **`https://` archive link** (or a bare `github.com/owner/repo`, normalised to
  `https://` before sending) takes the new
  `POST /api/dsh-model-usage/remote-update/preview`; the response's staged
  `file:` spec goes through the same explicit confirmation;
- anything else disables Check and sends nothing.

**Archive links only.** The remote source wants a direct `.tgz`/`.tar.gz` link.
`github.com` is accepted only for the exact
`/owner/repo/releases/download/<tag>/<asset>.tgz` shape; a repository page,
release page, tag page or source archive is refused with `unsupported-form`, not
guessed at. Other allow-listed hosts accept any `https` path with that suffix.

**Remote is off by default, and that is enforced on the Host.** Unless the raw
row config contains `remoteUpdateEnabled: true` (the boolean, not a truthy
string), the remote preview answers `503 remote-disabled` without reading the
body, the read-only `GET /api/dsh-model-usage/remote-update/status` answers
`enabled: false`, and **no outbound request happens** on page load, dialog open,
typing or automatic refresh — only an explicit **Check** can start one. The
`localUpdateCheck` switch still governs only the two local scans; the local
preview/latest/versions routes remain network-free.

- **Allow-list.** `remoteUpdateAllowedHosts` defaults to `github.com` +
  `objects.githubusercontent.com`. A configured list is trimmed and filtered to
  valid hostnames (wildcards and `@` entries are dropped); if any valid entry
  remains it **replaces** the defaults rather than extending them, and matching
  is exact — no wildcard or subdomain. `https:` and the default port only, no URL
  credentials, no IP literal, no local-only host suffix; redirects are followed
  at most **3** times and each hop is revalidated; a configured proxy is refused
  (`proxy-unsupported`), never bypassed.
- **Bounds and pins.** `remoteUpdateMaxBytes` caps the compressed archive at
  **16 MiB** by default and at most (configured values clamp to 1 KiB…16 MiB);
  `remoteUpdateTimeoutMs` defaults to 15,000 ms (clamp 3,000…60,000 per request);
  one preview runs at a time. Optional `remoteUpdatePins` maps a SemVer version
  to a 64-hex SHA256; a mismatch is `422 digest-mismatch`. A pin is a **comparison
  digest, not a signature or an authenticity guarantee**.
- **Staging, never an install.** Verified bytes are written under
  `$DSH_HOME/model-usage/remote` (mode 700, files 600); nothing is extracted or
  executed. The preview alone installs nothing; only the operator's Confirm hands
  the staged `spec` to the official `pluginManager.installBundle` with the
  unchanged `expected` identity. The browser never contacts the remote host
  directly, and a remote URL never reaches the local preview route (nor a local
  path the remote one).
- **Not a registry or Git client.** There is no package-name lookup, no
  repository clone, no source-archive handling and no build script.

## 0.2.8: chart time grain (total: month | week | day; month window: four segments) — retained by 0.2.10

0.2.8 touches the chart buckets only. The statistics windows, the table, the
route surface beneath them and every 0.2.7 control stay as they were.

- **The total window is switchable.** `GET /api/dsh-model-usage/summary`
  `?period=total&granularity=month|week|day` picks the timeline grain for the
  total chart: `month` (natural calendar month, the default and the 0.2.7
  behavior), `week` (a 7-day **Monday**-Sunday civil week, so the week always
  starts on Monday) or `day` (one civil day). The switch sits in the chart footer
  row beside the retained 0.2.4 day/week navigation, as three `aria-pressed`
  buttons; the chosen grain is held in memory for the page session only - no
  `localStorage`, no URL query, no profile or ledger write.
- **Invalid pairings are refused before any data is read.** `granularity` is
  accepted with `period=total` alone: an unknown or empty token, or a grain sent
  with `period=day|week|month`, answers `400` from parameter validation **before
  the ledger is read**, and is never silently ignored. When accepted, the body
  echoes it as a top-level `granularity` key. **Omitting `granularity` reproduces
  the 0.2.7 total response exactly**, including its body key order
  (`period, tz, enabledAt, generatedAt, totals, rows`).
- **The month chart now uses four fixed segments.** `period=month` buckets the
  month into `timeline.unit: 'month-segment'` - days **1-7, 8-14, 15-21, 22 to
  month-end** - instead of one bucket per day. The openings are fixed at 1, 8, 15
  and 22; the fourth segment is length-driven (28-31 days) so a month is never a
  fifth bucket. Bounds are half-open civil ranges, and segment four ends exactly
  at the next month's first local midnight: the four tile the month with no gap,
  **no day is counted in two neighbouring buckets, and there is no overlap at the
  chart's end day** (a November segment 4 shows `2026-11-22 ~ 2026-11-30`, never a
  December date).
- **Paging is unchanged at every grain: 24 buckets per page.** `pageSize` stays
  24, `pageCount = ceil(real buckets / 24)`, an omitted `page` returns the newest
  page, an out-of-range page clamps. A month now renders at most 4 points, so it
  always fits one page.
- **The table below the chart always aggregates the whole period.** `totals` and
  `rows` cover the full selected window no matter which grain is chosen and no
  matter which chart page is showing; only `timeline` moves. The buckets therefore
  partition the table total (bucket sum = `totals` for the same request).
- **The x-axis no longer prints overlapping labels.** Tick stride is computed per
  page from the widest label that page actually contains (so a 24-hour axis cannot
  collide at `22:00` / `23:00`), the terminal tick is always kept, and the tick
  that would collide with it gives way. Because the first label is anchored
  `start` and the last `end`, each of those two occupies a full label width
  inward, so the outermost pair yields once more — an 11-character `week` label
  on a 24-bucket page is clear of its neighbour instead of overlapping it by
  roughly a third of a label. Data points, lines, halos, hit areas and
  tooltips are untouched.
- **Everything else is preserved**: the 0.2.7 local-sources modal and its read-only
  `GET /api/dsh-model-usage/local-update/versions` scan (zero network requests,
  GitHub kept as an extension point only), the preview POST and explicit native
  confirmation, the optional
  `date=YYYY-MM-DD` day/week windows, the 0.2.5 centred scrollable page and the
  usage ledger.

## 0.2.7: local update sources (version list modal, local by default) — retained by 0.2.10

The 0.2.6 answer told you whether *one* newer build existed. When an update needs
undoing, that is not the question — the question is which releases this host
actually has, and which of them are safe to touch. 0.2.7 adds one more
authenticated, **read-only** route beside the first:

```
GET /api/dsh-model-usage/local-update/versions
-> 200 { "source": { "kind": "local", "path": "…/default-workspace/artifacts" },
         "currentVersion": "0.2.7",
         "versions": [ { "path": "…/v0.2.7/local-dsh-model-usage-0.2.7.tgz",
                         "spec": "file:…/v0.2.7/local-dsh-model-usage-0.2.7.tgz",
                         "name": "@local/dsh-model-usage", "version": "0.2.7" },
                       { "path": "…/v0.2.6/local-dsh-model-usage-0.2.6.tgz", "…": "…" } ],
         "truncated": false }
-> 200 { "source": { "kind": "local", "path": null },
         "currentVersion": "0.2.7", "versions": [], "truncated": false }
```

- **All valid releases, newest first.** `versions` is every archive under the one
  trusted host-side root that passes the same checksum + identity validation the
  newest check requires — older, current and newer alike, sorted by SemVer
  precedence descending. `source.kind` is always `'local'`; `source.path` is
  `string | null` (the scanned directory, or `null` when there is no usable root
  or the scan is switched off). `truncated: true` means a scan bound stopped the
  listing early, so the dialog says the list may be incomplete rather than
  implying it is whole. Absence is a normal 200 with `versions: []`, never a 404;
  `500 {"error":"versions-failed"}` is reserved for a genuine internal failure.
- **The modal.** **Update (local)** / 「更新（本地）」 no longer opens an inline
  panel; it opens a real dialog in DSH's `shell.overlay` slot — `role="dialog"`,
  `aria-modal`, labelled by its title, backdrop, focus taken and returned, Tab
  confined, **Esc** to close (ignored while an install or cancel is in flight, so
  a running update cannot be dismissed by accident). Its table is
  本机可用版本 / "Local builds on this host", it names the running version, and it
  had an explicit 重新读取版本列表 / "Reload version list" button until 0.2.11 removed it.
  No timers, no
  polling, one request in flight, its own throttle.
- **Local is the default source; the manual path is folded away.** The dialog
  reads from the scanned local directory by default (本机目录（默认） / "Local
  directory (default)") and shows that read-only root path. The custom host-path
  input, the source choice and the check-latest area live in a collapsed
  更新来源与自定义路径 / "Update source and custom path" `<details>` that starts
  closed, so the normal path is "open → pick a row". A 0.2.6 `local-update/latest`
  refresh and the default path it filled worked exactly as before 0.2.11 retired that
  channel to `410`.
- **Labels, and what each row is allowed to do.** Status is computed from SemVer
  precedence in the client, not trusted from a file name:
  *Newer* / 可更新 → its install button runs the **unchanged** preview POST and
  then the explicit native confirmation, and only then `installBundle`;
  *Current* / 当前 → the install button is disabled ("already running");
  *Older* / 较旧 → **never a live install**: the row only explains the official
  rollback (remove the running version on the Plugins page, then install the
  archived older tarball — the official remove → install order), and
  no preview and no RPC is attempted. The list adds no downgrade path: the
  retained preview still refuses anything not strictly newer.
- **Nothing is installed by opening the list.** Reading versions performs no
  write, no child process and **zero network requests**; the GitHub source row is
  a disabled placeholder with a "planned, this build performs no network
  requests" note — an extension point in the response shape, not a feature. Rows
  that fail strict field validation are dropped and counted, never rendered.
- **Kill switch shared.** `localUpdateCheck: false` turns off both scans: the
  newest check answers `{ "update": null }` and the list answers
  `source.path: null` with an empty `versions`, touching no filesystem.

## 0.2.6: local-update discovery (refresh + default path) — retired by 0.2.11 (`410`)

Until now the **Update (local)** panel made the user know and type an absolute
host-side `.tgz` path. 0.2.6 adds one authenticated, **read-only** route so the
panel can ask the Host what it can actually verify:

```
GET /api/dsh-model-usage/local-update/latest
-> 200 { "update": null }
-> 200 { "update": { "path": "…/artifacts/v0.2.7/local-dsh-model-usage-0.2.7.tgz",
                     "spec": "file:…/v0.2.7/local-dsh-model-usage-0.2.7.tgz",
                     "name": "@local/dsh-model-usage", "version": "0.2.7" } }
```

- **Refresh / check-latest, and the default path it fills.** The panel's explicit
  **"Check the newest local build"** / 「检查最新本地版本」 button calls that
  route, and the page's existing **Refresh** button now fires it too (in parallel
  with the statistics request; there is no second refresh control). Opening the
  panel checks once as well. When the Host reports an `update`, its `path`
  becomes the panel's **default** value in the path field (labelled "The path was
  filled from the newest local build; edit it whenever you like." /
  「路径已按本机最新的包填好，你也可以自己改。」), with a separate
  **Use the newest local path** / 「改用本机最新路径」 button for the case where
  the user already typed something. A path the user typed is never overwritten,
  and an existing preview is never reset. **Refresh re-reads the answer**: open
  and refresh share a 5-second cooldown and only the explicit button bypasses it,
  so there are no new timers and no polling; the automatic bucket/visibility
  refreshes never re-check. A late answer loses to a path typed while it was in
  flight.
- **A latest check never installs anything by itself**, and it never previews:
  `{ "update": null }` is a normal 200 (no newer verified archive) that fills
  nothing and renders one muted panel line — "No local build is newer than the
  running version: the rule is \"newer than what runs\", not \"the newest build
  around\"." / 「本机没有比当前运行版本更新的包；规则是「比正在跑的版本更新」，
  不是「最新的包」。」 — so the silence is not mistaken for a bug. That is also
  what happens right after this 0.2.6 is installed: the check stays quiet until a
  strictly newer archive is published under the artifact root. The retained flow
  is unchanged: the prefilled default still needs an explicit **Check** (the
  authenticated `POST /api/dsh-model-usage/local-update/preview`) and then
  **Confirm update**, which alone calls the native
  `pluginManager.installBundle` — once, with the previewed `spec` and expected
  identity. The found-build hint is a passive `role="status"` polite span, and a
  failed check shows only a small dashed hint in the page header that retries
  when clicked (a real `<button type="button">`, so it keeps button semantics and
  never becomes an alert); neither touches the statistics view state or its
  `.dshmu-error` block, and vice versa.
- **Host-authoritative and read-only.** The artifact root is resolved on the Host
  (row config `localUpdateArtifactRoot` → env `DSH_MODEL_USAGE_ARTIFACT_ROOT` →
  the derived workspace `artifacts` directory); no query parameter can point it
  anywhere. An **explicit** root is the whole decision: if that value is
  relative, missing, symlinked or not a directory, the check simply answers
  `{ "update": null }` and never falls back to the environment variable or a
  derived directory — a typo can narrow the scan, never redirect it. An archive is
  reported only after the same checks the preview performs plus a SHA256 match
  against that version's own `SHA256SUMS.txt`; candidates are tried newest-first
  and a corrupt, foreign or unbound candidate is skipped, never offered. Same
  fence as the other routes (bare 401/403), 405 + `Allow: GET` for other methods,
  `Cache-Control: no-store` on success.
  `localUpdateCheck: false` turns the feature off at the Host, which then answers
  `{ "update": null }` without touching the filesystem.
- **0.2.6 does change the host file** — unlike the layout-only 0.2.5, whose host
  half was the packed 0.2.4 bytes. The change is additive: this one new route.
  The statistics `summary` surface (including the optional `date=YYYY-MM-DD`
  windows), the ledger, the preview route and the panel's other controls are
  untouched, so a cached 0.2.5 page keeps working against a 0.2.6 host.
- Verified offline only: `test/integration/b9-latest-local-update.test.mjs` (the
  route answers both shapes, performs no write, and refuses other methods) and
  the client harness checks (`npm run test:client`). No live page load, no
  install, no restart.

## 0.2.5: centred page and vertical scrolling (retained)

0.2.6 keeps both of these page-layout guarantees exactly as 0.2.5 shipped them;
the section below is the retained contract, restated for this release.

The host half of the 0.2.5 package was the packed 0.2.4 host file byte for byte.
Only how the page sits inside the DSH main pane changed there:

- **Centred full page.** The page root is a new `div.dshmu-shell` that fills the
  pane (`flex:1 1 auto; width:100%`), and the content column `div.dshmu-page`
  keeps `width:100%` with `max-width:960px; margin:0 auto`. 960px is the reading
  measure DSH uses for its own pages in the same slot (Plugins, Automation
  tasks), so the column is centred **in the main pane**, not in the viewport:
  the sidebar and right panel take their share of the window first. In 0.2.4 the
  column had a `max-width` but no auto margins, so in a column flex container it
  stuck to the left edge and the page sat left on wide panels.
- **Vertical scrolling.** `.dshmu-shell` is the page's only scroll container
  (`min-height:0; overflow-y:auto; overflow-x:hidden; scrollbar-gutter:stable;
  overscroll-behavior:contain`). Header, tabs, chart, table and footnote scroll
  as one region, so the chart-footer history row and the last table row stay
  reachable on a short window. In 0.2.4 the column sized itself to its content
  with no scroller and the pane's `overflow:hidden` clipped the bottom away.
- **Horizontal table scrolling preserved.** `.dshmu-scroll` still uses
  `overflow-x:auto`, so a wide per-model table scrolls sideways in its own frame.
  That wrapper gets no height of its own, so it always contains the full table
  (`scrollHeight == clientHeight` in the headless harness) and remains the only
  horizontal scroller; the shell stays the only element that scrolls vertically.
- **Narrow panes measured on the pane.** `.dshmu-shell` declares
  `container-type:inline-size; container-name:dshmu` and the compaction block is
  `@container dshmu (max-width: 640px)`; the previous `@media (max-width: 640px)`
  rule stays as a fallback for engines without container queries.
- **Nothing else moved:** no new query parameter, no new label, no changed
  control, no ledger write, no host change. `test/integration/b8-layout.test.mjs`
  pins the shell/column contract, that exactly one element scrolls vertically,
  and that the preserved controls stay inside the centred column.

These facts come from the installed DSH 0.2.2-rc.3 sources:
`dsh-client-ui-layout/src/client/AppFrame.module.css` (`.frame` 1–9,
`.centerCol` 68–75, `.mainPanel` 77–83), `dsh-client-ui-renderer/src/client/scoped-slots.tsx`
(`ANCHOR_STYLE` 1319, the `data-slot` anchor 1348) and `dsh-client-ui-schedule/src/client/TaskManagerPage.module.css`
(`.pageScroll` 26–35, `.pageContent` 38–44).

## 0.2.4: day/week history in the chart footer (retained)

The day and week windows now navigate history from the existing trend-chart
footer navigation row (not a second toolbar, not a separate page):

- The 0.2.3 top history strip is **removed entirely**: no live/history badge,
  no separate range readout, no "Today/current" button on the tab row.
- **Previous / next** buttons sit in the chart footer row and step one natural
  day (day window) or one natural week (week window) at a time. Previous is
  disabled only when the target is entirely before the enable day/week; next is
  disabled only when the view is live or the step would pass today, with the
  last forward step returning to the live window. If no enable marker exists,
  Previous stays enabled so an empty history window remains browsable.
- The **date** field is the only history control and sits at the right end of
  that same footer row. It accepts `YYYY-MM-DD`, selects the day or the week
  containing that date in the browser's IANA time zone, clamps a future date
  to today, and picking today or clearing the field returns to the live
  window.
- Week windows are always **Monday–Sunday**: a Sunday date belongs to the week
  that started on the preceding Monday. The request sends the anchor `date`,
  not a computed epoch range.
- The table and the chart are one query with the same `date` anchor and time
  zone. The table always aggregates that whole selected window; the chart
  shows exactly the same window's buckets. A finished window is returned
  whole; a window that contains "now" stops at the request reference instant
  and is flagged `clipped`, so no future bucket is ever rendered.
- True chart pagination is a separate inline control and appears only when the
  day/week window has more than one 24-bucket page (for example a 25-hour DST
  day); a normal day or week shows no pager node. total/month keep the 0.2.3
  pagination row. All labels come from the locale dictionaries, never raw
  translation keys. 0.2.5 keeps this row exactly where 0.2.4 put it; it is now
  reachable by scrolling instead of being clipped, and 0.2.6 leaves the row and
  its pagination rule untouched.

Wire contract (additive to 0.2.2, unchanged from 0.2.3):

```
GET /api/dsh-model-usage/summary?period=day|week&tz=<IANA>
    [&date=YYYY-MM-DD][&at=<ISO instant>][&chart=1]
```

- `date` is optional and allowed only with `period=day|week`; malformed,
  impossible (`2026-02-30`), future, or day/week-less dates are `400` before
  the ledger is read.
- With `date`, the 200 body additionally carries:
  `{ date, windowStart, windowEnd, clipped }`. `windowStart`/`windowEnd` are
  the half-open civil bounds in UTC ISO form; `clipped` is true when the
  window contains the reference instant.
- `day` covers that local day (hour buckets), `week` covers that local
  Monday 00:00 through the next Monday 00:00 (day buckets). A 23/25-hour DST
  day keeps its 23/25 real hour buckets.
- A dated request only changes the window anchor; the chart keeps the
  standard 24-point pagination: `pageSize` is always 24, `pageCount` is
  `ceil(real buckets / 24)`, an omitted `page` returns the latest page, and an
  out-of-range page clamps. A 25-hour DST day therefore spans two pages
  (24 + 1), exactly like the live day; a normal day is 24 buckets/1 page and a
  completed week is 7 buckets/1 page, where no chart pager is rendered. The
  table always aggregates the whole window and is independent of the chart
  page.
- Omitting `date` is byte-compatible with 0.2.2 for the same request: the
  current day/week live view and the same fields.

## 0.2.2: Update (local), retained

The **Update (local)** / **更新（本地）** button on the statistics page lets the
user supply an **absolute host-side path** to a local `.tgz` of
`@local/dsh-model-usage` (no browser upload, no multipart). The page calls the
authenticated `POST /api/dsh-model-usage/local-update/preview` with
`{ path }`; the Host returns `{ spec, name, version }`, the user confirms
explicitly, and the client calls the native:

```js
pluginManager.installBundle(spec, {
  enabled: true,
  requestId,
  expected: { name, version },
})
```

Only the official `RemoteResult<ChangeResult>` decides success. The usage
ledger must survive the package replacement unchanged. Neither 0.2.4 nor 0.2.5
changes anything in this flow; it is retained as-is (the preview route and its
handler are the same bytes). 0.2.6 keeps this preview + explicit-confirmation
flow byte-for-byte too, and only *adds* the read-only discovery route above, so
"the panel suggested a path" is still several deliberate clicks away from an
install.

Boundaries and non-promises (unchanged):

- preview is an authenticated POST only; the GUI auth/Host-Origin fence is
  never lifted;
- the archive must be strictly newer than the running version, and a same-path
  spec is pre-refused by the native installer as `already-installed` (use a
  new/versioned `.tgz` path; no custom remove/install workaround);
- do not optimistically show success, promise atomic rollback, or promise
  immediate HMR — `expected` is checked after the package-manager run and
  restoration is best-effort;
- preview→install has a file-swap TOCTOU window and binds no archive hash.

See [docs/LOCAL-UPDATE.md](docs/LOCAL-UPDATE.md) for the exact status codes,
result mapping, and test evidence.

## Upgrading from 0.2.7 / 0.2.6 / 0.2.5 / 0.2.4 / 0.2.3 / 0.2.2 / 0.2.1 / 0.2.0 / 0.1 (same package)

0.2.8 is an **in-place upgrade of the same package**, not a sibling plugin:

- Package name stays `@local/dsh-model-usage`; bundle row id stays
  `dsh-model-usage`; the sidebar entry, order, and page key are unchanged.
- It replaces 0.2.7, which replaced 0.2.6, 0.2.5, 0.2.4, 0.2.3, 0.2.2, 0.2.1,
  0.2.0, and 0.1.0.
  **Never enable two versions at the same time** — two active copies would
  double-count calls and register the same route twice. This includes never
  keeping 0.2.7 and 0.2.8 enabled together.
- The ledger path and format are unchanged
  (`$DSH_HOME/model-usage/usage.jsonl`, `state.json`). Existing rows,
  including unknown-usage rows, and the original `enabledAt` carry over.
  Nothing is migrated or reset.
- Requests without `date` keep the original 0.2.2 response shape and behavior.
  0.2.6 adds one route and changes no statistics handler, so a cached 0.2.5 page
  keeps working against a 0.2.6 host during the transition; only the *new*
  panel's check-latest control needs the 0.2.6 host (it degrades to a check
  error on an older host, never a broken page). 0.2.8 does change the statistics
  host handler, but only the chart buckets: `timeline.unit` gains `week` and
  `month-segment`, the month window's chart switches to the four segments, and
  `period=total` accepts the optional `granularity`. `totals`, `rows`, the table,
  the paging rule and the ledger are the same computation, and a request with no
  `granularity` returns the 0.2.7 total body byte-for-byte, so a cached 0.2.7 page
  still renders against a 0.2.8 host.
- The discovery route reads the release artifacts directory and installs
  nothing: upgrading does not move, rename, rewrite or delete any archive. The
  published 0.1.0 … 0.2.10 tarballs stay byte-for-byte identical; their digests are
  verified by the separate, explicitly invoked `npm run check:history` (never by the
  ordinary build or pack — see [docs/HISTORY.md](docs/HISTORY.md)).

See [docs/UPGRADE.md](docs/UPGRADE.md) for the safe replacement order.

## What the statistics page shows

- **Hover:** the point under the pointer is highlighted, and a tooltip shows the
  exact value with grouped thousands (`1,234,567`); the compact K/M/B/T label
  remains the in-chart text.
- **Click to pin:** clicking a point pins it, so the tooltip/highlight survives
  moving the pointer away. Clicking the same point again unpins it; clicking
  empty chart space also clears the pin.
- **Esc:** pressing Escape clears the pinned point (the key is handled only
  while the chart has a pinned selection).
- **Large transparent hit areas:** each point gets an invisible, oversized hit
  target, so small dots stay easy to click without changing the visible marker
  or line.
- Pinning is presentation-only: it never changes captured counts or the
  selected period/window.
- The table always aggregates the whole selected window; the chart pages
  through 24 buckets at a time, latest page by default, for both live and
  dated windows. The table is never limited to the current chart page.

## What this repository is

This is the **public source tree** of the plugin: host and client sources, their unit
tests, the integration suite, the build/pack/check scripts, the language files, the docs and
the icon. It is a source release and it is **not installed** anywhere by itself: nothing here
is installed into a real DSH profile, no real web profile is modified, no service is started or stopped, no
second server is launched, and no live DSH page or user browser profile is attached. To
install the plugin you build a package from this tree and install that package through the
official DSH plugin path (see below) — and installing is a decision you make on your own
machine, never something a script here does.

Every generated file is repo-local and git-ignored:

```
dist/                       built by `npm run build` (host copy + wrapped client bundle)
artifacts/v0.2.12/          built by `npm run pack:local` (tarball + SHA256SUMS.txt)
.cache/assembly/            npm cache, temp trees and the isolated probes
```

Nothing outside this repository is an input to a build, a test or a pack: no neighbouring
checkout, no parent directory, no absolute machine path. If a pack is produced here it is a
rehearsal of the `files` whitelist. **No release artifact has been published yet:** 0.2.11
was built in the maintainer's private tree and is not a published release, and an artifact that
*is* published is never silently replaced or rebuilt under its own version number — a changed
package always ships as a new version, from a new tag.

The earlier releases (0.1.0 and 0.2.0 … 0.2.10) are external, read-only fixtures with
published checksums. They are consulted by one explicitly invoked entry point that needs an
external fixture root — `npm run check:history -- --fixtures <dir>` — never by the ordinary
build or test run; see [docs/HISTORY.md](docs/HISTORY.md). Where an integration test compares
against an older release it reports an explicit skip with that reason when the fixtures are
not supplied, so a check that never ran is never reported as a pass.

## The preview path boundary (this public source tree)

`POST /api/dsh-model-usage/local-update/preview` still takes `{ "path": … }`, still runs
behind the same authenticated fence and still applies the same archive identity rules
(same package, valid SemVer, declares a bundle patch, strictly newer than what runs). What
is narrower here is **which path it will open at all**:

| the archive must be … | otherwise |
|---|---|
| inside one of the host's own allowed artifact roots (row setting `localUpdateArtifactRoot` → `DSH_MODEL_USAGE_ARTIFACT_ROOT` → the derived workspace `artifacts` directory) | `403 path-not-allowed` |
| exactly `<root>/v<semver>/local-dsh-model-usage-<same semver>.tgz` | `403 path-not-allowed` |
| covered by that version directory's `SHA256SUMS.txt`, whose recorded SHA-256 still matches the bytes | `422 sums-missing` / `422 digest-mismatch` |

The route therefore accepts only what `GET …/local-update/versions?dir=` could have listed —
it is no longer a generic "open this host path" primitive. A `400`/`403`/`404` refusal costs
no archive read and no directory listing: that part is path arithmetic plus at most two
`lstat` calls on the directories the path itself names. The two `422` answers are different
and are reported as such: `sums-missing` and `digest-mismatch` are reached only after the
archive bytes have been read, because comparing a recorded SHA-256 means hashing the file.
Because that layout names the archive `.tgz`, a local `.tar.gz` spelling has never been
previewable here, and the page no longer accepts it as a row at all (it is refused and counted
like any other invalid shape); a remote `https` archive link still accepts both spellings.
Nothing else moved — the statistics routes, the versions
scan and its answer shape, the `metadata` route, the remote preview routes with their staging,
bounds and pins, the explicit native confirmation step and the official
remove-then-install rollback are the same, and no new route, module import or outbound request
path appears. See [docs/DETAIL.md](docs/DETAIL.md#the-preview-boundary-an-allowed-root-a-version-directory-a-published-digest).

## Scope and privacy

- Counting starts when the plugin is enabled: only model calls that happen
  after activation are counted. No historical sessions are read.
- Captured data is limited to usage metadata: timestamp, provider, model id,
  and token counters. No conversation content, prompts, or credentials are
  stored, and no session identifiers are kept.
- **Tokens, not money.** Nothing here is priced: the page counts tokens and never converts them
  to a currency, and it ships no price source. `uncachedInputTokens`, `cacheReadTokens`,
  `cacheWriteTokens` and `outputTokens` are billed at different rates, so comparing against an
  invoice means aligning those four separately — and then also the start point above (nothing
  before activation is recorded), the browser time zone and the calendar month/week/day cut,
  cache billing and any free tier, and currency or tax. A gap between this page and a bill is
  not evidence of a billing error.
- Data is stored locally under the dsh home directory
  (`~/.dsh/model-usage/` by default, or `$DSH_HOME/model-usage/`), never in
  the profile directory and never sent anywhere except the page that asks.
- History navigation only changes the queried calendar window; it never
  rewrites, backfills, or deletes the ledger.
- The local update reads an absolute host-side local file; it must not upload
  the archive, fetch it from the network, or add a runtime dependency. The
  0.2.6 discovery route goes the other way: the Host lists only archives already
  published under its own artifact root, never a path supplied by the browser,
  and it never installs or writes anything while doing so. 0.2.9's remote preview
  is a separate, **off-by-default** facility: even when enabled it performs only
  the bounded, allow-listed HTTPS fetch described above, only after an explicit
  Check, and still installs nothing without confirmation. 0.2.10 keeps that rule
  whole and adds one more: the saved address rows are browser `localStorage`
  state only — never the package directory, the profile, the ledger or
  `$DSH_HOME` — no credential or query token is ever persisted in them, and
  adding, opening or deleting a row sends no request at all.

## The statistics page

The page lives in the main column next to Plugins and Tasks (sidebar order 20),
centred in that column and scrollable top to bottom (0.2.5), and shows, per
window:

- `requests` / `unknownRequests` — counted model calls, and calls whose
  provider usage was missing, so nothing is padded to zero.
- Token totals: `uncachedInputTokens`, `cacheReadTokens`,
  `cacheWriteTokens`, `outputTokens`, `totalTokens`.
- Per provider/model rows with the same counters, plus a trend chart with one
  line per model. The table always aggregates the whole selected period.
- Compact token counts using K/M/B/T with at most two decimals; hovering a
  value or a chart point reveals the exact grouped integer (`1,234,567`).

Windows are calendar windows in the browser's IANA time zone (month = calendar
month, week = Monday–Sunday ISO week, day = calendar day); **total** covers
everything since the plugin was enabled. Day and week can additionally be
anchored to a past `date=YYYY-MM-DD`, with previous/next navigation in the
chart footer; that row scrolls with the page and is never cut off.

## HTTP interface

```
GET /api/dsh-model-usage/summary?period=total|month|week|day&tz=<IANA>
GET /api/dsh-model-usage/summary?period=…&tz=…&chart=1[&page=N]
GET /api/dsh-model-usage/summary?period=day|week&tz=…&date=YYYY-MM-DD[&chart=1]
```

Without `date` and without `chart` (or with `chart=0`) the response is
`{ period, tz, enabledAt, generatedAt, totals, rows }` — the same shape as 0.1.
With `date` it additionally contains
`{ date, windowStart, windowEnd, clipped }`. Without `date`, `chart=1` adds
`timeline`:

```json
{ "unit": "day", "page": 2, "pageCount": 3, "pageSize": 24,
  "points": [{ "start": "…", "values": [
    { "provider": "deepseek", "model": "deepseek-chat",
      "totalTokens": 1234, "requests": 5, "unknownRequests": 0 } ] }] }
```

Omitting `page` returns the latest page; an out-of-range page clamps to the
latest page. The same 24-point pagination applies with `date`; the date only
changes the window, not the page size. Requests that fail the GUI's
Host/Origin fence or browser authentication are
rejected (403/401) before any data is read; other methods get 405; unknown
period, time zone, date, or instant values get 400.

Local update — discovery (new in 0.2.6) and preview (0.2.2, retained):

```
GET  /api/dsh-model-usage/local-update/latest
-> 200 { "update": null }
-> 200 { "update": { "path", "spec", "name", "version" } }   Cache-Control: no-store

POST /api/dsh-model-usage/local-update/preview
Content-Type: application/json
{ "path": "<absolute host-side path to a .tgz in the strict layout>" }
-> 200 { spec, name, version }
```

The latest route takes no query parameter and no body, is GET only (other
methods get 405 with `Allow: GET`), and is authenticated by the same fence: a
rejected request is a bare 401/403 with an empty body. It answers
`{ "update": null }` — not 404 — when there is no newer verified archive, and it
writes nothing. Preview is POST only, authenticated by the same fence, body
≤ 4096 B. The Host never extracts, installs, or runs pnpm during preview. Errors
are `{ error, message }` with 400/403/404/405/413/415/422/500 (and empty 401/403 from
the fence). See [docs/LOCAL-UPDATE.md](docs/LOCAL-UPDATE.md).

## Compatibility

0.2.6 declares `engines.dsh: ">=0.2.2-0 <0.3.0"`. DSH validates that range at
install and at startup; the `-0` bound is what lets the installed
`0.2.2-rc.x` prereleases satisfy it (semver orders a prerelease *below* its
release, so a plain `>=0.2.2` would refuse them). `npm run offline-check` and
`npm run install-check` both prove the range against the real `dsh --version`
before anything is composed. The statistics host/HTTP surface, the ledger and the
local-update preview route are unchanged from 0.2.5; 0.2.6 only adds the read-only
latest route, and — like 0.2.5 — declares no Config, so the patch row carries no
`config:` key.

## Continuous integration

`.github/workflows/ci.yml` runs on every push and pull request, and again on a `v*` tag:
clean checkout → `npm run check:base` → `npm run build` → `npm run test:all` →
`npm run pack:local` → the post-pack `npm test` pass (tarball whitelist, checksum sidecar,
no stray archives) → `sha256sum -c` in a different directory → the locale `meta.detail`
declarations resolved against the files actually inside the package → provenance.

**Triggers are graded.** A pull request — including one from a fork — a branch push and a manual
`workflow_dispatch` **validate only and upload nothing**; storing the package as a workflow
artifact (`dsh-model-usage-<version>-tag-build`) happens **only** on the push of a `v*` tag whose
name equals the manifest version, as the final step, after every gate above has passed.
`scripts/ci-gate.mjs` re-derives that decision on each run: it reads the upload step's own
condition, evaluates it over a trigger matrix, and rejects the run if the condition is widened, if
an action stops being pinned to a full commit SHA, or if anything asks for a scope beyond
`contents: read`. A tag build also refuses when the tag, the manifest version, the artifact
directory and the tarball name disagree. CI holds **no secrets**, never publishes a Release, never
installs into a profile and never runs the optional DSH probes; the release history
(`npm run check:history`) needs the private predecessor fixtures and is therefore **unverified in
CI**, reported as such rather than skipped as a pass. A missing YAML parser is reported as
`SKIPPED`, distinct from a parse error, which fails the run.

## Building and testing

### Requirements

- **Node.js 22.18 or newer** (24 is what this tree is developed against). The build strips
  the erasable TypeScript types of `src/client/index.ts` with the built-in
  `node:module` `stripTypeScriptTypes()` — there is no transpiler, bundler or install step.
- **npm** (for `npm pack` / `npm test`) and a **`tar`** that can list and extract gzipped
  tarballs. No other tool is required, and `npm install` is never needed to build, test or
  pack: the host imports only `node:` built-ins and the client factory requires only `react`,
  which the DSH Web runtime provides.
- A running **DeepSeek Harness** installation is only needed for the two optional
  DSH-specific probes and, of course, to actually use the plugin.

Run everything from this directory:

```
npm run check:base     # static metadata / docs / isolation / public-tree check (no sources needed)
npm run build          # validate sources, assemble dist/, wrap the client bundle
npm run test:host      # host unit tests (synthetic fixtures, temporary directories)
npm run test:client    # isolated client harness (DOM stubs, no browser)
npm test               # integration tests against dist/ (node --test test/integration/)
npm run test:all       # host + client + integration
npm run pack:local     # build + npm pack into ./artifacts/v0.2.12/ + SHA256SUMS.txt
```

Four entry points are deliberately **not** part of build/test/pack:

```
DSH_MODEL_USAGE_FIXTURE_ROOT=<dir> npm run check:history   # release history, needs external fixtures
npm run test:history                                       # the same check as a test file
npm run check:dsh                                          # optional DSH-runtime probe
npm run install-check                                      # optional DSH profile composition probe
```

- `check:history` verifies the published SHA-256 of every predecessor release archive and the
  host capability delta against the archived 0.2.10 host. The fixture root is **required**:
  with none, or with a missing archive, it fails and lists the exact paths — see
  [docs/HISTORY.md](docs/HISTORY.md). Release history that was not checked must be reported
  as unverified, never as a pass.
- `check:dsh` and `install-check` need a `dsh` CLI on `PATH` and a DSH installation
  (`DSH_INSTALL_DIR`, default `/usr/lib/node_modules/@deepseek-ai/dsh`). Without them they
  print `SKIPPED (<reason>)`, which means "DSH display metadata and profile composition are
  unverified here". Pass `--require-dsh` to turn such a skip into a failure. Both redirect
  `DSH_HOME`/`TMPDIR` under `./.cache/assembly/`, bootstrap a throwaway profile, and never
  touch a real profile or start a server.

All caches, temporary DSH homes, unpack directories and `TMPDIR` output stay inside
`./.cache/assembly/`; `dist/` and `./artifacts/v0.2.12/` are the only other outputs, and both
are git-ignored.

### What is verified, and what is not

`npm run build` + `npm run test:all` verify the sources, the assembled `dist/`, the route
behaviour and the dialogs' DOM contract, all offline. They do not verify rendered pixels in a
real browser, a real install into a real profile, or a service restart; say so explicitly when
reporting results.

The **pack whitelist is a post-pack check**, not one of the above: `npm run pack:local` runs
`npm pack`, then verifies the tarball listing against the `files` whitelist before writing its
`SHA256SUMS.txt`, and the three `b4` tarball assertions (whitelist, checksum sidecar, no stray
archives) only run once `artifacts/v0.2.12/` exists. On a fresh clone they report an explicit
SKIP, so re-run `npm test` after `npm run pack:local` and report the two runs separately — a
pack check that never ran is unverified, not passed.

Installing into a real profile is a separate, deliberate step on your machine: build the
tarball with `npm run pack:local`, check its `SHA256SUMS.txt`, and install it through the
official DSH path — **Plugins → Add plugin** (tarball / local path), or
`dsh plugin --profile <name> add <path-to-tarball>`. An upgrade is **remove the old version
first, then add the new tarball**; installing over an already-selected bundle fails with
`already-installed`. Rollback is the same official path with the previous tarball. Nothing in
this repository installs, enables, disables, restarts or replaces a running service; see
[docs/UPGRADE.md](docs/UPGRADE.md).
