# Model usage 0.2.12

[中文](README.zh.md) · [English](README.md)

**MIT** · **[Release v0.2.12](https://github.com/Kliog/dsh-model-usage/releases/tag/v0.2.12)** · **DSH Web `>=0.2.2-0 <0.3.0`** · **local ledger, no telemetry** · **remote update off by default**

Model-usage statistics for your own DeepSeek Harness, inside the DSH Web GUI: four calendar windows,
one multi-model token trend chart, one per-model table, and an update dialog whose only action is a
manual **Check** over sources you added yourself. It counts calls made after it was enabled.

**Download · verify · install:** [`local-dsh-model-usage-0.2.12.tgz`](https://github.com/Kliog/dsh-model-usage/releases/download/v0.2.12/local-dsh-model-usage-0.2.12.tgz) + [`SHA256SUMS.txt`](https://github.com/Kliog/dsh-model-usage/releases/download/v0.2.12/SHA256SUMS.txt) → `sha256sum -c SHA256SUMS.txt` → **Plugins → Add plugin**. Full steps: [Quick start](#quick-start--which-file-how-to-verify-it-how-to-install-it).

![The Model usage page (English UI), rendered offline from the shipped v0.2.12 client bundle against synthetic fixture data: an amber DEMO DATA banner above the page, a centred content column, the 总/月/周/日 window tabs (总 = total, selected), a 24-bucket multi-model token trend chart with one point clicked and pinned plus its grouped exact-value tooltip, the Months/Weeks/Days grain switch and the 1/5 pager in the chart footer, and the per-model token table below it.](assets/usage-demo-en.png)

*Synthetic sample data. Rendered offline from the shipped v0.2.12 client bundle (`dist/client.js` of
`local-dsh-model-usage-0.2.12.tgz`, build id `client sha256:dd5aec2ac60f`, tarball SHA-256 `2fb55e0c…429f`,
source commit `3dfe426`) against a stubbed Host API — **not** a capture of a running DSH instance: nothing
was installed, no DSH process ran, no ledger was read, no request left the machine. Every
number, model name, version and path in it is fixture data; the window tabs stay 总/月/周/日 in both UI
languages by design.*

*Capture 2026-11-30 (Asia/Shanghai) · 1440×918 px (the plugin page inside a 1160 CSS-px main panel, DPR
1.25) · light theme, colour tokens copied from DSH `0.2.2-rc.3` · view: **Model usage / 用量统计**, 总
window, chart grain **day**, one point pinned · the DSH sidebar and top bar are deliberately not drawn ·
fixture seed `20261127` · this image is repo-only: root `assets/` stays outside the package `files`
whitelist, so it renders on this page and ships in no tarball — the published `v0.2.12` archive contains no
image, and the sentences above, not the picture, are the evidence.*

> **DSH Web `>=0.2.2-0 <0.3.0`** is a *declared* range (`engines.dsh`, validated at install and startup).
> This tree ships source, **not installed** code: nothing was installed into a profile, restarted, or
> viewed in a live DSH page here. The evidence classes are separated in
> [Which DSH Web does this run on?](#which-dsh-web-does-this-run-on-declared-vs-measured).

## At a glance

| | |
|---|---|
| 📊 **Four windows** | total · month · week · day (the tabs themselves always read 总/月/周/日, in both UI languages), as calendar windows in the browser's IANA time zone; a week is a **Monday**–Sunday civil week |
| 📈 **One chart, one line per model** | **24 buckets per page** at every grain; hover for the grouped exact value, click to pin a point, **Esc** to release it |
| 🔀 **Chart grain** | the **total** window switches `month\|week\|day`; the **month** window plots four fixed segments **1-7, 8-14, 15-21, 22 to month-end** (`timeline.unit: 'month-segment'`) |
| 🧾 **Per-model table** | always the whole selected period, independent of the chart page: `requests`, `unknownRequests`, `uncachedInputTokens`, `cacheReadTokens`, `cacheWriteTokens`, `outputTokens` |
| 🕘 **Dated history** | previous / next plus a `date=YYYY-MM-DD` field, both in the chart footer row (day and week windows) |
| 🔌 **Update (local)** | explicit source rows and one manual **Check**; opening a dialog, adding a row or reading a list installs nothing and touches no network |
| 🔒 **Honest counts** | a call with no usable token report counts as a request and an `unknownRequest`, never as zero tokens; nothing is priced, so the page is not an invoice |

## Quick start — which file, how to verify it, how to install it

### 1 · Download — pinned to the `v0.2.12` tag (links re-checked by real download on 2026-11-30)

| File | Size | What it is |
|---|---|---|
| [`local-dsh-model-usage-0.2.12.tgz`](https://github.com/Kliog/dsh-model-usage/releases/download/v0.2.12/local-dsh-model-usage-0.2.12.tgz) | 284 277 B | **the installable DSH package** |
| [`SHA256SUMS.txt`](https://github.com/Kliog/dsh-model-usage/releases/download/v0.2.12/SHA256SUMS.txt) | 99 B | its checksum manifest |
| [`release-manifest.json`](https://github.com/Kliog/dsh-model-usage/releases/download/v0.2.12/release-manifest.json) | 1 144 B | source commit, tool versions, verified / not-verified lists |
| *Source code (tar.gz / zip)* | — | **not a package** — GitHub's automatic archive of the tag |

> **Only the `.tgz` attached to a Release is an installable package; GitHub's auto-generated
> “Source code” archives are not.** They carry no `files`-whitelist check, ship no `SHA256SUMS.txt`
> and contain no built `dist/`, so DSH cannot load one as a bundle.

Prefer the page over the command line: [Releases → v0.2.12](https://github.com/Kliog/dsh-model-usage/releases/tag/v0.2.12).
Do **not** build a download URL from `releases/latest` plus a versioned file name — `latest` moves,
the file name does not.

### 2 · Verify — offline, no `gh`, no trust in the transport

```sh
curl -LO https://github.com/Kliog/dsh-model-usage/releases/download/v0.2.12/local-dsh-model-usage-0.2.12.tgz
curl -LO https://github.com/Kliog/dsh-model-usage/releases/download/v0.2.12/SHA256SUMS.txt
sha256sum -c SHA256SUMS.txt
# expected: local-dsh-model-usage-0.2.12.tgz: OK
```

The manifest stores two spaces and the bare file name, so the check keeps working when you move the
pair together. The published digest is
`sha256 2fb55e0c45c58fddae9d32d89faa0fc7ac1e4a21569df766f66bf5a288cc429f`; `release-manifest.json`
records the same value plus `sourceCommit 3dfe4263…`. A checksum proves *integrity*, not authorship.

### 3 · Install — an official DSH path, and a restart that is always your decision

GUI: **Plugins → Add plugin** → pick the tarball (or its local path). CLI:

```sh
dsh plugin --profile <profile-name> add ./local-dsh-model-usage-0.2.12.tgz
```

- Installing **does not restart anything**. A newly added or replaced bundle is composed on the next
  DSH Web host restart, and a window refresh alone will not load server-side code — so plan the
  restart, and skip it on a shared or production host until you mean to take it.
- Upgrade is **remove the old version first, then add the new tarball**; installing over the
  already-selected bundle fails with `already-installed` and changes nothing. Rollback is the same
  official path with the previous tarball. tarball-installed packages have **no Versions / Update
  block** in the GUI, so an older release is never recommended to you automatically.
- **Never install from `main` or from a `github:` source spec**: what you would run then depends on
  that day's commits, and it needs approval for build scripts.
- **Never enable two versions at the same time** (`never enable 0.1.0 … 0.2.11 and 0.2.12 together`):
  two active copies double-count calls and register the same routes twice.

After the restart, open **Model usage / 用量统计** in the sidebar.

## Which DSH Web does this run on? (declared vs measured)

| Statement | Evidence class |
|---|---|
| Supports DSH `>=0.2.2-0 <0.3.0` | **declared** — `engines.dsh` in `package.json`; DSH validates the range at install and at startup. The `-0` bound is deliberate: semver orders `0.2.2-rc.3` *below* `0.2.2`, so a bare `>=0.2.2` would refuse the prereleases this plugin targets. |
| The range and every documented contract hold on a clean checkout | **measured offline** — `npm run check:base`, `npm run build`, `npm run test:all` (host unit + client harness + integration), all with synthetic fixtures and no network. |
| Behaviour around DSH `0.2.2-rc.3` | **compared statically** against that installation's sources and docs, not executed inside it. |
| Installed into a real profile, rendered in a real browser, restarted | **not installed.** No real install and no trial render: this is a source release, nothing in this repository was installed, enabled, restarted or replaced on any machine, and the shipped pixels were never viewed in a live DSH page. Treat every range statement above as a declaration until you run it yourself. |

Optional probes that *would* touch a DSH installation are deliberately outside build/test/pack:
`npm run check:dsh` and `npm run install-check` redirect `DSH_HOME` and `TMPDIR` under
`./.cache/assembly/`, bootstrap a throwaway profile and never touch a real one — but they are not
run here, so the in-app surface is reported as **unverified**, not passed.

## Build from source

Requires **Node.js 22.18+** (built and verified on node `v24.22.3`, npm `11.19.1`), **npm**, and a
`tar` that can list and extract gzipped tarballs. No `npm install`, no lockfile, no build-script
approval: the host imports only `node:` built-ins and the client factory requires only `react`, which
the DSH Web runtime provides.

```sh
npm run check:base   # metadata, patch row, locale, docs, icon, public-tree hygiene
npm run build        # gate the sources, emit dist/
npm run test:all     # host unit + client harness + integration
npm run pack:local   # -> ./artifacts/v0.2.12/local-dsh-model-usage-0.2.12.tgz + SHA256SUMS.txt
```

The source-built tarball is the same layout and the same whitelist as the Release asset, but it is
**not** the published artifact: releases are built from an approved tag and are never replaced in
place. Docs commits on `main` after `v0.2.12` therefore differ from the copies inside the published
`.tgz` — the tag stays the source of truth for what shipped. Two deliberately separate entry points:

```sh
DSH_MODEL_USAGE_FIXTURE_ROOT=<dir> npm run check:history   # release history; needs external fixtures
```

`check:history` is the only thing that reads the predecessor archives and their published SHA-256; an
ordinary build, test or pack never does, and a missing fixture root fails with the exact paths listed
rather than reporting a skip as a pass.

## FAQ

**Why does the page show 0 for a window I know I used?**
Counting starts when the plugin is enabled: calls made before that were never recorded, and no
historical session is read to backfill them. `$DSH_HOME/model-usage/state.json` pins `enabledAt`
exactly once, so disabling and re-enabling does **not** move the start point; each window begins at
`max(enabledAt, periodStart)`. A window entirely before the enable day is legitimately empty.

**Is a missing number a zero?**
No. A request whose provider returned no usable usage still counts in `requests` and in
`unknownRequests`, and contributes **no** tokens — nothing is padded to zero. “Not reported” and
“no usage” are different rows in the same table.

**Why doesn't it match my bill?**
Tokens, not money. The page converts nothing and ships no price source. `uncachedInputTokens`,
`cacheReadTokens`, `cacheWriteTokens` and `outputTokens` carry different rates, so align per item —
then also the enable-time start point, the browser time zone and the calendar month/week/day cut,
cache billing and any free tier, currency and tax. A gap is not evidence of a billing error.

**Where does my data live, and how do I remove it?**
`$DSH_HOME/model-usage/` (default `~/.dsh/model-usage/`): `usage.jsonl` (one row per call) and
`state.json`. Never the profile directory, never a database, never a remote host. The plugin has no
delete or reset button and this README has not tested one, so: back those two files up before you
touch them, and remember that `state.json` also carries the enable marker.

**Does it phone home?**
No. The page reads only your own authenticated `/api/dsh-model-usage/*` routes; the local scans make
no network request at all. The optional remote archive channel is **off by default** and is only
reached by an explicit **Check**; with it off, no outbound request happens on load, on typing, on
dialog open or on refresh. Saved source rows are browser `localStorage` state only, never the package
directory or the profile, and no credential or query token is ever persisted in them.

**How do I report something usefully?**
Open a [public issue](https://github.com/Kliog/dsh-model-usage/issues/new) with these read-only,
offline, install-nothing commands and what you expected instead:

```sh
node --version && npm --version && dsh --version
test -d "${DSH_HOME:-$HOME/.dsh}/model-usage" && echo "data dir present" || echo "data dir absent"
```

Please **do not** paste raw `usage.jsonl` / `state.json`, config or `package.json` dumps, HAR or
DevTools exports, session transcripts, real usernames, home directories or absolute host paths.
Vulnerability details do not belong in a public issue either: file one with no technical content and
ask for a private channel — this repository publishes no `SECURITY.md` and has not verified that
GitHub private vulnerability reporting is switched on, so no private inbox is being claimed here.

## The statistics surface (retained since 0.2.4 / 0.2.5)

- **Windows** are calendar windows in the browser's IANA time zone: month = natural month, week =
  **Monday**–Sunday, day = natural day, **total** = everything since the plugin was enabled.
- **0.2.8 grain** — `GET /api/dsh-model-usage/summary?period=total&granularity=month|week|day` picks
  the total chart's buckets: `month` (default, the 0.2.7 behaviour), `week` (7-day **Monday**-Sunday
  civil week) or `day`. Grain is held in page memory only: no `localStorage`, no URL, no ledger write.
  An unknown token, or a grain paired with `period=day|week|month`, is `400` from parameter validation
  **before the ledger is read**; **omitting `granularity` reproduces the 0.2.7 total response
  byte-for-byte**, key order included.
- **0.2.8 month segments** — the month window charts `timeline.unit: 'month-segment'`: fixed openings
  at days **1-7, 8-14, 15-21, 22 to month-end**, the fourth segment length-driven (28–31 days) so a
  month is never a fifth bucket. Bounds are half-open civil ranges ending at the next month's first
  local midnight, so **no day is counted in two neighbouring buckets and there is no overlap at the
  chart's end day**.
- **Paging is 24 buckets per page at every grain** — `pageSize` stays 24, `pageCount = ceil(buckets / 24)`,
  an omitted `page` returns the newest page, an out-of-range page clamps. The table below the chart
  always aggregates the **whole period** regardless of grain or chart page, so bucket sums equal the
  table totals for the same request.
- **0.2.4 history row** — previous / next step one natural day or one whole week; the `date` field is
  the only other history control and sits at the right end of that same footer row; a Sunday belongs
  to the week opened by the preceding Monday. Chart pagination stays a separate inline control and is
  rendered only when the window really has more than 24-bucket page (a 25-hour DST day is 24 + 1).
- **0.2.5 layout** — `div.dshmu-shell` fills the main pane and is the only vertical scroller, so the
  footer history row and the last table row stay reachable by scrolling; `div.dshmu-page` is centred
  (`max-width:960px; margin:0 auto`) in the pane, not the viewport; `.dshmu-scroll` keeps horizontal
  table scrolling; narrow panes compact via `@container dshmu (max-width: 640px)` with the old
  `@media` rule as fallback.
- **0.2.1 interaction** — hover or focus highlights a point and reveals the grouped exact value
  (`1,234,567`); clicking pins it, clicking empty space or pressing **Esc** unpins; oversized
  transparent hit areas keep small dots clickable. Pinning is presentation-only.

## The update dialog (0.2.6 → 0.2.11, in one package)

All of this is **the same package and the same bundle row** (`@local/dsh-model-usage` /
`dsh-model-usage`), replacing 0.2.10, which replaced 0.2.9 … 0.2.0 and 0.1.0.

| Version | What moved | Still true |
|---|---|---|
| **0.2.12** | packaging release only: the host and client are the 0.2.11 contract. It exists so this public tree has its own artifact, download page and CI. `0.2.11` was built in a private tree, was never published and is deliberately skipped — never rebuilt, republished or replaced. | — |
| **0.2.11** | **not client-only.** One footer **Check**, beside the source button, and every source explicit. `versions` requires `dir`: no parameter is `400 dir-required` before any filesystem access, a disallowed directory is `403 dir-not-allowed` before any `stat`. New **non-scanning** `local-update/metadata`; `local-update/latest` — the old “check latest” / 检查最新本地版本 channel — is **retired** to `410` for every method and removed from the client source. | The dialog opens **empty** with **no default path** and the single Check **disabled**; no auto-run on open, refresh or a storage event; three explicit kinds `dir` / `archive` / `remote`; `metadata`'s `allowedRoots` appear only as an `添加此目录` suggest-add button, never auto-added. |
| **0.2.10** | client-only. The folded address area became a separate **source-manager modal**: one persistent row per saved address, each row carrying **its own delete at its right end**, above one compact field plus Add. Install and rollback became their own **sub-dialogs**; the version list stays mounted and keeps its scroll position while a sub-dialog is open. | Rows live in the bounded key `dshmu.update.sources.v1` (≤20, re-validated on read, credentials / `?query` / `#fragment` refused and never persisted); adding, opening and deleting perform no network request. |
| **0.2.9** | one **single address input**, classified by string shape only, plus **remote off by default**, enforced on the Host (`503 remote-disabled` before the body is read). Retired by 0.2.10's rows; the classification rule survived. | Remote wants a direct archive link; a `github.com` URL must be the exact `/owner/repo/releases/download/<tag>/<asset>.tgz` shape or it is `unsupported-form`, never guessed. |
| **0.2.7** | **Update (local)** became a real modal listing every validated local archive, newest first, labelled *Newer* / *Current* / *Older*. | Status is computed from SemVer in the client, never trusted from a file name; an *Older* row is **never a live install** — it only points at the official remove → install rollback; opening the list installs nothing. |
| **0.2.6** | added the read-only `local-update/latest` discovery route, the **Refresh** hook and the default path it filled. | A check never installed and never previewed by itself. **Retired in 0.2.11** — listed here as history. |
| **0.2.2** | **Update (local)**: an absolute host-side `.tgz` path → `POST /api/dsh-model-usage/local-update/preview` → explicit native confirmation → one `installBundle` call. | Byte-for-byte retained through 0.2.12, including the refusal of anything not strictly newer and `already-installed` for the same path. |

**Remote channel, and its bounds** (`remoteUpdateEnabled`, off by default): `POST
/api/dsh-model-usage/remote-update/preview` behind `remoteUpdateAllowedHosts` (default `github.com` +
`objects.githubusercontent.com`, exact hostnames, no wildcard, a configured list *replaces* the
defaults), `remoteUpdateMaxBytes` 16 MiB, `remoteUpdateTimeoutMs` 15 000 ms, at most 3 redirects each
revalidated, a configured proxy is refused rather than bypassed, and optional `remoteUpdatePins`
mapping a version to a SHA256 — a pin is a **comparison digest**, not a signature and not an
authenticity guarantee. Verified bytes are staged under `$DSH_HOME/model-usage/remote` (mode 700);
nothing is extracted or executed, and the preview installs nothing: only your confirmation hands the
staged `spec` to the official `pluginManager.installBundle`. The read-only
`GET /api/dsh-model-usage/remote-update/status` exists on the Host but the client never calls or polls it.

**The preview path boundary (this public source tree).** `POST /api/dsh-model-usage/local-update/preview`
still takes `{ "path": … }` behind the same authentication fence with the same archive identity rules.
What is narrower is which path it will open at all:

| the archive must be … | otherwise |
|---|---|
| inside a host-configured artifact root (`localUpdateArtifactRoot` → `DSH_MODEL_USAGE_ARTIFACT_ROOT` → the derived workspace `artifacts` directory) | `403 path-not-allowed` |
| exactly `<root>/v<semver>/local-dsh-model-usage-<same semver>.tgz` | `403 path-not-allowed` |
| covered by that version directory's own `SHA256SUMS.txt`, whose recorded SHA-256 still matches the bytes | `422 sums-missing` / `422 digest-mismatch` |

`400` / `403` / `404` are answered by path arithmetic plus at most two `lstat` calls; the two `422`
answers are the opposite case and are reported as such — reaching them means the archive bytes were
read, because comparing a recorded SHA-256 means **hashing** the file. Because that layout names the
archive `.tgz`, no local spelling variant is previewable here, and the page no longer accepts one as a
row at all. Nothing else moved: the statistics routes, the versions scan, the `metadata` route, the
remote preview routes with their staging, bounds and pins, the explicit native confirmation and the
official remove-then-install rollback are the same, with no new route, module import or outbound path.
See [docs/DETAIL.md](docs/DETAIL.md#the-preview-boundary-an-allowed-root-a-version-directory-a-published-digest).

## HTTP surface

```
GET  /api/dsh-model-usage/summary?period=total|month|week|day&tz=<IANA>
GET  /api/dsh-model-usage/summary?period=…&tz=…&chart=1[&page=N][&granularity=month|week|day]
GET  /api/dsh-model-usage/summary?period=day|week&tz=…&date=YYYY-MM-DD[&chart=1]
POST /api/dsh-model-usage/local-update/preview     { "path": … }   -> { spec, name, version }
GET  /api/dsh-model-usage/local-update/versions?dir=<rooted dir>   -> { source, currentVersion, latest, versions, truncated }
GET  /api/dsh-model-usage/local-update/metadata                   -> non-scanning; the `versions` route requires `dir`
GET  /api/dsh-model-usage/local-update/latest                     -> 410 retired (0.2.6–0.2.10 history)
POST /api/dsh-model-usage/remote-update/preview                   -> staged file: spec, off by default
GET  /api/dsh-model-usage/remote-update/status                    -> read-only, never polled by the client
```

Without `date` and without `chart` the summary body is `{ period, tz, enabledAt, generatedAt, totals,
rows }` — the same shape as 0.1; with `date` it adds `{ date, windowStart, windowEnd, clipped }`;
`chart=1` adds `timeline` with `unit`, `page`, `pageCount`, `pageSize: 24` and `points`. Every route
sits behind the Web login and the Host/Origin fence: a rejected request is a bare 401/403 with an
empty body, other methods get 405, invalid `period` / `tz` / `date` / `at` / `granularity` get 400 —
all before any ledger read. Errors elsewhere are `{ error, message }` with 400/403/404/405/413/415/
422/500. Full status tables: [docs/LOCAL-UPDATE.md](docs/LOCAL-UPDATE.md).

## Scope and privacy

- Counting starts at enable: only calls made after activation are recorded, and no historical session
  is read. Captured fields are usage metadata — timestamp, provider, model id, token counters. No
  prompts, no conversation content, no credentials, no session identifiers.
- Data stays local under `$DSH_HOME/model-usage/` (`usage.jsonl`, `state.json`), never in the profile
  directory, and is read only by the page that asks for it. History navigation only changes the
  queried window: it never rewrites, backfills or deletes the ledger.
- The local update reads an absolute host-side file; it does not upload it, fetch it, or add a runtime
  dependency. The discovery routes list only archives already published under the Host's own root and
  never accept a path pointing anywhere else.
- Requests that fail the fence are rejected before any data is read; nothing in this repository
  installs, enables, disables, restarts or replaces a running service.

## Upgrade / rollback

Same package, same row, same ledger path and format — existing rows (including the unknown-usage ones)
and the original `enabledAt` carry over; nothing is migrated or reset. The published 0.1.0 … 0.2.12
tarballs stay byte-for-byte identical: an upgrade never moves, renames, rewrites or deletes an archive.
Official order is **remove, then install**; rollback is the same path with the previous tarball, and a
restart is required before the new code composes. See [docs/UPGRADE.md](docs/UPGRADE.md).

## Repository, CI, and what is verified

Generated output is repo-local and git-ignored (`dist/`, `artifacts/v0.2.12/`, `.cache/assembly/`), and
nothing outside the repository is an input to a build, test or pack: no neighbouring checkout, no parent
directory, no absolute machine path. The first-screen demo image is repo-only by the same rule: `assets/`
is not in `files`, so a rebuilt tarball ships these READMEs with that one picture unresolved, and the
published `v0.2.12` archive contains no image at all. Moving it inside the package would mean editing both
post-pack whitelists — a packaging change, therefore a new version and a new tag, never a replaced asset.

`.github/workflows/ci.yml` runs on every push and pull request, and again on a `v*` tag: clean checkout
→ `check:base` → `build` → `test:all` → `pack:local` → a second `npm test` graded on its skips →
`sha256sum -c` from a different directory → the locale `meta.detail` declarations resolved against the
files actually inside the package → provenance. Triggers are graded: a PR (including a fork's), a branch
push and `workflow_dispatch` **validate only and upload nothing**; an artifact is stored only by the
push of a `v*` tag whose name equals the manifest version, as the last step. `scripts/ci-gate.mjs`
re-derives that decision on every run and fails if the upload condition is widened, an action stops
being pinned to a full commit SHA, or anything asks for more than `permissions: contents: read`. CI
holds **no secrets**, never publishes a Release, and never installs into a profile.

### What is verified, and what is not

`npm run build` + `npm run test:all` verify the sources, the assembled `dist/`, route behaviour and
the dialogs' DOM contract — offline, on synthetic fixtures. They do **not** verify rendered pixels in a
real browser, a real install into a real profile, or a service restart; and this repository declares
`private: true` with no npm publish and no marketplace listing, so no one has observed the in-app
detail page in either UI language.

**The tarball whitelist is a post-pack check**, not one of the two commands above: `npm run pack:local`
runs `npm pack`, verifies the archive listing against the `files` whitelist, and only then writes
`SHA256SUMS.txt`; the three `b4` archive assertions run only once `artifacts/v0.2.12/` exists. On a
fresh clone they report an explicit SKIP, so re-run `npm test` after `npm run pack:local` and report the
two runs separately — a pack check that never ran is unverified, not passed. Skipped-by-design counts
(`check:history`, `check:dsh`, `install-check`) are reported as skips with a reason, never folded into a
pass. Release history in particular is **unverified in CI**: the predecessor fixtures are private.

## Docs map

| Document | Read it for |
|---|---|
| [docs/DETAIL.md](docs/DETAIL.md) | the full surface: routes, status codes, dialog DOM, trust gates (this is also what DSH shows in-app) |
| [docs/LOCAL-UPDATE.md](docs/LOCAL-UPDATE.md) | the local-update flow, refusal codes and test evidence |
| [docs/UPGRADE.md](docs/UPGRADE.md) | safe replacement order for every version this one replaces |
| [docs/HISTORY.md](docs/HISTORY.md) | published digests of 0.1.0 … 0.2.10 and how `check:history` uses them |
| [docs/THIRD-PARTY.md](docs/THIRD-PARTY.md) | third-party / runtime obligations, two attribution items still open |
| [test/integration/README.md](test/integration/README.md) | what each integration test asserts, and which need an artifact |

**Licence** — MIT, see [LICENSE](LICENSE). **Package id** — `@local/dsh-model-usage`, `private: true`:
kept deliberately, because the name is a contract with anyone who already installed an older version.
Ask on the issue tracker for anything not covered here.
