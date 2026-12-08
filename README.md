# Model usage 0.2.16 (in development)

[中文](README.zh.md) · [English](README.md)

**MIT** · **[Releases](https://github.com/Kliog/dsh-model-usage/releases)** · **latest published: [v0.2.12](https://github.com/Kliog/dsh-model-usage/releases/tag/v0.2.12)** · **DSH Web `0.2.3-alpha.3` (exact pin)** · **local ledger, no telemetry** · **remote update off by default**

Model-usage statistics for your own DeepSeek Harness, inside the DSH Web GUI: four calendar windows,
one multi-model token trend chart, one per-model table, and an update dialog whose only action is a
manual **Check** over sources you added yourself. It counts calls made after it was enabled.

**v0.2.16 is a source-only development lane: there is no prebuilt package yet.** The installable
artifact today is the last published release, `local-dsh-model-usage-0.2.12.tgz`. When `v0.2.16` is
released its package will be `local-dsh-model-usage-0.2.16.tgz`, attached to that tag — nothing is
advertised here until that URL actually returns 200. `v0.2.13` was built in this workspace and never
published: its number is retired (the tarball `local-dsh-model-usage-0.2.13.tgz`, sha256
`15a106b1…0333`, stays exactly where it was built and is never rebuilt or replaced). `v0.2.14` — that
same feature surface re-based onto the runtime it was written for, DSH `0.2.3-alpha.3` — was built and
verified in its own tree (`local-dsh-model-usage-0.2.14.tgz`, 331 265 B, sha256 `4085e8d3…0655c`, with
its own `SHA256SUMS.txt`) and **stays retained**. `v0.2.15` — the totals-line interaction patch on that
same surface, Host untouched — was then built, verified and **packed** in its own tree
(`local-dsh-model-usage-0.2.15.tgz`, 347 071 B, sha256 `a050f3ec…84d9e`, with its own
`SHA256SUMS.txt`), also never published, also retained: that packed archive is why `RELEASED_FLOOR`
moved to `0.2.15`. 0.2.16 never reissues, repacks or replaces either one, and packs only into
`./artifacts/v0.2.16/` of this repository. 0.2.16 is a **patch of the chart's drawing only** — the
totals line stops being styled as a special case — on the 0.2.15 surface, with the Host untouched and
no behaviour changed.

**Download · verify · install (v0.2.12, the current published release):** [`local-dsh-model-usage-0.2.12.tgz`](https://github.com/Kliog/dsh-model-usage/releases/download/v0.2.12/local-dsh-model-usage-0.2.12.tgz) + [`SHA256SUMS.txt`](https://github.com/Kliog/dsh-model-usage/releases/download/v0.2.12/SHA256SUMS.txt) → `sha256sum -c SHA256SUMS.txt` → **Plugins → Add plugin**. Full steps: [Quick start](#quick-start--which-file-how-to-verify-it-how-to-install-it).

![The Model usage page (English UI), rendered offline from the shipped v0.2.12 client bundle against synthetic fixture data: an amber DEMO DATA banner above the page, a centred content column, the 总/月/周/日 window tabs (总 = total, selected), a 24-bucket multi-model token trend chart with one point clicked and pinned plus its grouped exact-value tooltip, the Months/Weeks/Days grain switch and the 1/5 pager in the chart footer, and the per-model token table below it.](assets/usage-demo-en.png)

*Synthetic sample data. Rendered offline from the shipped v0.2.12 client bundle (`dist/client.js` of
`local-dsh-model-usage-0.2.12.tgz`, build id `client sha256:dd5aec2ac60f`, tarball SHA-256 `2fb55e0c…429f`,
source commit `3dfe426`) against a stubbed Host API — **not** a capture of a running DSH instance: nothing
was installed, no DSH process ran, no ledger was read, no request left the machine. Every
number, model name, version and path in it is fixture data; the window tabs stay 总/月/周/日 in both UI
languages by design.*

*Capture 2026-11-30 (Asia/Shanghai) · 1440×918 px (the plugin page inside a 1160 CSS-px main panel, DPR
1.25) · light theme, colour tokens copied from DSH `0.2.3-alpha.3` · view: **Model usage / 用量统计**, 总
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
| 📈 **One chart, one line per model** | **24 buckets per page** at every grain; hover for the grouped exact value, click to pin a point, **Esc** to release it — and since 0.2.15 the optional **totals line** carries exactly the same affordances (0.2.16 takes away only that line's special *look*: ordinary colour, filled marker at the shared radius, normal line width) |
| 🔀 **Chart grain** | the **total** window switches `month\|week\|day`; the **month** window plots four fixed segments **1-7, 8-14, 15-21, 22 to month-end** (`timeline.unit: 'month-segment'`) |
| 🧾 **Per-model table** | always the whole selected period, independent of the chart page: `requests`, `unknownRequests`, `uncachedInputTokens`, `cacheReadTokens`, `cacheWriteTokens`, `outputTokens` |
| 🕘 **Dated history** | previous / next plus a `date=YYYY-MM-DD` field, both in the chart footer row (day and week windows) |
| 🔌 **Update (local)** | explicit source rows and one manual **Check**; opening a dialog, adding a row or reading a list installs nothing and touches no network |
| 🔒 **Honest counts** | a call with no usable token report counts as a request and an `unknownRequest`, never as zero tokens; nothing is priced, so the page is not an invoice |

## What 0.2.16 is changing (totals-line styling only — no behaviour, no package, nothing installed)

One area, and it is visual. Through 0.2.15 the totals line was the only series on the chart with a
look of its own: a dedicated theme-neutral (`TOTAL_COLOR`) stroke, a heavier width, a bold legend label,
and a marker drawn as an **oversized hollow ring** (radius 4.5 over the shared visible radius 3) whose only
purpose was to let the model dot underneath show through. **0.2.16 removes that special case**: the total is
painted from the ordinary 12-colour palette, at the ordinary line width, with a filled marker at the shared
visible radius — like any other series on the page. Nothing else about the release moves.

| Area | Change | What stays exactly as it is |
|---|---|---|
| 🎨 **The totals line reads as a series, not as a highlight** | ordinary palette colour (the same `SERIES_COLORS` source a model line hashes into, yielding to colours this page already uses so it never collides), ordinary line width from the shared `.dshmu-series-line` rule, ordinary filled dot at radius 3 with no stroke or width of its own | every 0.2.15 affordance and number: hover, click-to-pin, Enter/Space, Escape, the sum over every model's *reported* tokens regardless of legend hiding, reported-zero-is-a-real-zero, unknown-is-never-a-fabricated-zero, a node only where a model reported, total nodes still appended last, and the model-first tie on an equal-distance overlap |
| 🧷 **No new surface at all** | the change is confined to how existing elements are painted: the colour moves from an inline `style` to the same `stroke` attribute a model line uses, and of the three chart rules that specialised the total, two are deleted outright (`.dshmu-total-point{fill:none;stroke:…;stroke-width:1.5;}` and `.dshmu-legend-total .dshmu-legend-label{font-weight:600;}`) while the third keeps only `.dshmu-total-line{pointer-events:none;}` | the class chain (`dshmu-total-node` / `-point` / `-halo` / `-hit` / `dshmu-legend-total` stay on the DOM as identity hooks — `-node`, `-halo` and `-hit` never had a rule of their own), every `data-dshmu-*` attribute, the `UI_CONTRACT` selectors, the tab order, the shared hit list and the `TOTAL_POINT_RADIUS` / `UI_CONTRACT.radius.total` test names — no route, no stored key, no row setting, no locale key, no `package.json` field is added, renamed or removed |

**One accepted consequence, and it is geometric.** Because the marker is solid now instead of a ring, where
a total vertex sits exactly on a model vertex the total dot covers that model dot rather than framing it —
while the hit targets, tooltips, tab stops and the model-first arbitration stay untouched, so a total still
can never swallow a model point.

## What 0.2.15 changed (chart interaction — the surface 0.2.16 keeps)

One area. It closes the gap the 0.2.13 totals series left open: the **total line is drawn but not
operable the way a model line is**. Nothing else in the release moves — no ledger change, no window
change, no table change, no paging change, no Host change, no new network surface.

| Area | Change | What stays exactly as it is |
|---|---|---|
| 📈 **The totals line is operable** | a total-line bucket gets the **same affordances a model series already has**: hover shows the grouped exact-value tooltip, one click pins it, keyboard focus plus Enter or Space pins it, **Esc** releases it, and the pinned tooltip is a single value set for that bucket — the total, with its own accessible name and legend entry. **A node exists only for a bucket that at least one model reported**: a reported zero is a real zero and gets its point, while a bucket with no report at all keeps the 0.2.13 polyline hugging the axis with no node, no hit target, no tooltip and no tab stop. Where a total point and a model point sit at the **same** distance from the pointer the tie is deliberately given to the **model** point, so on an overlapping bucket the pointer selects the model line and the total is reached by **keyboard** (its nodes are appended last, in DOM order and in the tab order) | hiding or showing a model never changes the total (it sums every model's *reported* tokens regardless of the legend); the colours, the axis inclusion rule and the 24-bucket pages are unchanged |
| ⚪ **One value is still a point** | a series carrying exactly one reported bucket renders it as a **visible point**, so it can be hovered, clicked and focused instead of being an invisible zero-length segment ("reported" = at least one model answered for that bucket, even with a zero or an unknown value) | no point is invented: buckets before the first value, after the last, outside the current page, before enablement or in the future stay **absent**, and a bucket no model reported at all stays node-free |
| 🚫 **Unknown is never a zero** | an explicit `null` — a call with no usable token report — contributes **no token** to the total, is reported as **incomplete**, and never appears as a fabricated 0 | the 0.2.13 within-series rule is untouched: an *absent* bucket **between** two numeric points of one provider × model series is still drawn as a zero valley, while a bucket with no request at all is a real zero. Where a bucket mixes reported and unknown calls, the tooltip adds the existing **lower-bound** note (`data-dshmu-total-partial`) instead of pretending the total is exact |

**Nothing new on the surface.** 0.2.15 added **no** `data-dshmu-*` attribute name — a total point reuses
the existing `data-dshmu-point="true"` plus the existing `data-dshmu-total="true"` marker — and it adds no
route, no `localStorage` key and no config key. Inside the package the only vocabulary change is **one
key in the client's built-in dictionary**, `chart.totalPointPartial` (zh 「该桶含未知上报，数值只是下界」 /
en "this bucket carries unknown reports, so the value is a lower bound"); `locale/en.json` and
`locale/zh.json` gain no key and `package.json` gains no field. The new CSS class names
(`dshmu-total-node` / `dshmu-total-point` / `dshmu-total-halo` / `dshmu-total-hit`) are additive and always
follow the shared `dshmu-point-*` / `dshmu-hit` token, so an exact-equality selector cannot confuse a
total point with a model point. 0.2.16 keeps every one of those promises: it removes no attribute, no class
and no dictionary key, and adds none either — it only stops *styling* those classes.

**The Host does not move.** `src/host/index.js` in this tree is byte-for-byte the already-verified
0.2.14 host (`sha256 e255666d…f638`, 253 797 B) — which is also the very file 0.2.15 packed: the same nine
exact routes behind the same
`auth: 'required'` carrier-admission fence, `GET local-update/latest` still retired at 410, the same
refusal codes, the same row-config keys, the one bounded `localStorage` key `dshmu.update.sources.v1`,
no new `node:` import, no new outbound call site, no child process, and `engines.dsh` still the exact
pin `0.2.3-alpha.3`. The compatibility tiers therefore read exactly as 0.2.14 left them: **declared**
(the pin DSH checks at install and startup), **static** (read against the installed
`0.2.3-alpha.3` sources and docs), **isolated** (a throwaway profile composed the layer once,
`--dump-config` only, and that evidence belongs to 0.2.14) — **live: NOT VERIFIED** for 0.2.14, 0.2.15 or
0.2.16. 0.2.15 was built and **packed** in its own tree; this 0.2.16 tree is **neither built nor packed**:
no `dist/`, no `./artifacts/v0.2.16/` and no `SHA256SUMS.txt` exist here, and nothing was installed
anywhere. The only gate run in this tree is `npm run check:base`.

## What 0.2.13 / 0.2.14 already changed (the surface 0.2.15 and 0.2.16 inherit)

Three areas, as delivered by 0.2.13 and carried by 0.2.14 unchanged: 0.2.14 added no feature, it only
re-based the same Client byte-for-byte onto the runtime that had removed the old connection primitive,
while moving the Host's fence onto `auth: 'required'` plus carrier admission. None of the three changes
the statistics ledger, the four windows, the full-period table or the 24-buckets-per-page rule, and none
of them makes an install, a restart or an outbound request automatic.

| Area | Planned change | What stays exactly as it is |
|---|---|---|
| 📈 **Chart: a totals line, and honest gaps** | one optional **total** series per bucket, summing every model's *reported* tokens **regardless of legend hiding** — its own colour, its own legend entry and accessible name, and the value axis always includes it; a bucket whose models are all unknown is shown as **incomplete**, a bucket with no request is a real **zero**; within one provider × model series an absent bucket **between** two numeric points is drawn as a zero-valley line instead of a break | buckets that never happened before the first point or after the last, buckets outside the current page, and buckets before enablement or in the future stay **absent** — no invented focusable point; an explicit `null` still means **unknown**, contributes no token, and never pollutes a tooltip or a subtotal; paging stays 24 buckets; the table stays the whole period |
| 🧭 **Simpler source UI** | the update dialog keeps **exactly two footer buttons and ONE Check**, and gains a **`repo`** source row whose saved value is the canonical `owner/repo` slug (never a URL the browser picks) | rows are still added by hand only — neither host roots nor an allow-list is auto-added; the bounded plugin-scoped key `dshmu.update.sources.v1` and its 20-row cap stay; editing or deleting a row still drops only that source's results; opening a dialog, refreshing statistics, adding, editing or deleting a row, a storage event and browsing the page still issue **no** versions, preview or remote request at all |
| 🗂 **Local picker stays bounded** | no change of intent: the picker is still an *explicit path*, never a browser of the host | `dir` remains **REQUIRED** on the versions route — a no-argument call is refused with `dir-required` and **zero** filesystem access; a directory the Host did not derive is `dir-not-allowed`; `GET local-update/metadata` stays **non-scanning**; `GET local-update/latest` stays **retired** at 410 |
| ☁️ **GitHub Releases as a source** | two **POST-only** routes on the same carrier and the same connection fence: `remote-update/releases` (one GET to the fixed host `api.github.com`, listing only — **it downloads no asset**) and `remote-update/release-preview` (the release, then at most one bounded `.tgz` plus its `SHA256SUMS.txt`, digests cross-checked, staged privately, installed by nobody). A release that is old, a prerelease, a draft, has no `.tgz`, **or has no `SHA256SUMS.txt` sidecar** is still **listed** with a stable reason code and no install control — the sidecar is a **hard** precondition of installability, not a bonus, and a page that hit a bound reports `truncated` / `next` instead of returning a silently short list | `remoteUpdateEnabled` remains the **only** switch and stays **off by default**; repos must match `remoteUpdateAllowedRepos`, where a configured non-empty list **replaces** the default and can never widen by prefix or wildcard; a refusal for the address you named comes before any request for it, and a redirect into an unlisted repository is refused at that hop so that repository is never contacted; nothing is extracted, executed, installed or restarted; the browser never contacts a remote host directly |

**Pagination honesty.** A listing is **one page per request**: at most `perPage = 100` rows,
`page` between 1 and the documented safety cap of **20** (`limits: { maxPages: 20, perPage: 100 }` is
echoed in the answer), and continuation happens only when **you** press Check again. The cap is a
stop-loss, not a completion marker: reaching it answers `truncated: true`, so a page that ends at the cap
is reported as **incomplete**, never silently presented as "all releases". `next` is populated only when
the upstream `Link: rel="next"` URL validates byte-for-byte against the address this Host would itself
compose; anything else is `next: null` with `pagination: 'link-invalid'`. An anonymous request against
GitHub's roughly 60 req/h/IP quota answers `503 rate-limited` carrying `retryAfterSeconds` and `resetAt` —
distinct from `502 remote-unreachable` — with no retry, no ETag revalidation (an anonymous conditional
request still spends quota) and never a partial-success listing.

**The one security fix worth naming.** GitHub answers `releases/download/…` today with a `302` to
`release-assets.githubusercontent.com`, so that host joins the default asset allow-list beside
`objects.githubusercontent.com` — without it every release download fails the exact-match host gate.
Every hop is still re-validated (https, no `@`, default port only, no IP literal, no local-only
suffix, allow-list, size, deadline, address fence), a configured proxy is still refused
(`proxy-unsupported`) and never bypassed. At the same time the **existing** `remote-update/preview`
route gets *stricter*: a `github.com` release-asset URL whose `owner/repo` is not allow-listed is now
`repo-not-allowed`, where host plus shape used to be enough.

### Test plan (the 0.2.16 lane — what is claimed, and what is not)

| step | where | status here |
|---|---|---|
| `npm run check:base` — metadata, patch row, locale, docs, repo-local isolation | this tree | runs on every candidate; needs no fixture and no DSH |
| `npm run build` → `npm run test:host` → `npm run test:client` → `npm test` → `npm run pack:local` → post-pack assertions (`files` whitelist vs `tar tzf`, `SHA256SUMS.txt`, `node --check`, JSON/YAML parse) | this tree, then `artifacts/v0.2.16/` | **NOT run here (2026-12-07).** This metadata lane ran `npm run check:base` only — exit 0 (it also reports the one deliberate `0.2.16-contract` TODO marker in `cordis.patch.yml`, which is exactly the evidence still owed below). `src/client/index.ts` is the frozen client of the styling lane, `312834e8…f6df` / 514 087 B, and that lane reports its own suite green on it (136 pass `test/client/check.mjs` + 24 pass `test/client/chart213.mjs` = 160 / 0 fail, three of them new v0.2.16 cases); this tree does not re-execute it. **Still owed for this number:** `node scripts/build.mjs`, `npm run test:host`, `npm test` (b5 was retargeted to the new visual contract — shared visible radius, palette fill, no own stroke/width, `stroke` attribute instead of an inline style, no dedicated `TOTAL_COLOR` — and it skips while `dist/` is absent), `npm run pack:local` and the post-pack assertions; there is no `dist/` and no `artifacts/v0.2.16/` yet. The host source is the 0.2.14 file byte for byte (`e255666d…f638`, 253 797 B), which is also what 0.2.15 shipped, so 0.2.14's host result (2026-12-05: 249 pass / 0 fail, rebuild byte-identical) describes these very same bytes: inherited, not re-executed |
| `npm run check:history --fixtures <dir>` — predecessor archives and their published checksums | explicit entry point, external fixtures | **skipped by design** in a clean tree; a missing fixture is a named missing item, never a pass |
| `npm run check:dsh` / `install-check` — profile composition probes in a throwaway `DSH_HOME` | isolated only | **ran and passed on 2026-12-05** against the installed `dsh 0.2.3-alpha.3`, both with `--require-dsh` so an absent runtime fails instead of skipping: `offline-check` exit 0, `install-check` exit 0, `DSH_HOME`/`TMPDIR` redirected under `.cache/assembly` and cleaned up afterwards. Isolated only — no real-profile install, no activation, no restart, no rendered page, and no `pnpm` was executed |
| real install into a profile, restart, page rendering, in-app Plugins detail | a DSH instance | **not installed** — this lane is metadata, docs, scripts and integration tests only |
| DSH Web **`0.2.3-alpha.3`** | this machine, `dsh --version` | **the only runtime this release targets.** `engines.dsh` is the exact pin `"0.2.3-alpha.3"`: DSH evaluates ranges with `includePrerelease` (installed `dsh-app-boot/src/plugin-compatibility.ts:51-53`), so an interval such as `">=0.2.2-0 <0.3.0"` would admit `0.3.0-alpha.1` and every untested prerelease line. Pinning refuses them instead of promising them. What is measured on it: static source comparison (below) and the isolated `--dump-config` probes; what is NOT: a profile install and a rendered page |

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
- **Never enable two versions at the same time** (`never enable 0.1.0 … 0.2.15 and 0.2.16 together`):
  two active copies double-count calls and register the same routes twice.

After the restart, open **Model usage / 用量统计** in the sidebar.

## Which DSH Web does this run on? (declared vs measured)

| Statement | Evidence class |
|---|---|
| Supports DSH exactly `0.2.3-alpha.3` | **declared** — `engines.dsh` in `package.json`, kept equal to `scripts/compat-baseline.mjs` `ENGINES_DSH` by the build gate and by `b19`. DSH validates the string at install and at startup; the pin is deliberate, because `includePrerelease` turns any `<X.Y.Z` upper bound into a promise about that line's prereleases. |
| The range and every documented contract hold on a clean checkout | **measured offline** — `npm run check:base`, `npm run build`, `npm run test:all` (host unit + client harness + integration), all with synthetic fixtures and no network. |
| Behaviour around DSH `0.2.3-alpha.3` | **compared statically** against that installation's sources and docs, not executed inside it: the carrier fence (`dsh-host-webserver` `auth: 'required'`, `lib/types/index.d.ts:105-113`, `:784-794`), the module-loader registration shape (`dsh-client-modules/src/client/system.ts:178-199`), the shared module table on React 19.3.1 (`dsh-web-frontend/dist/assets/index-BeE8uOOg.js`) and the dynamic client rows (`ui-slots` / `ui-primitives` / `ui-dockkit`, `immediately: true`). No DSH code was executed against this package. |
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
npm run pack:local   # -> ./artifacts/v0.2.16/local-dsh-model-usage-0.2.16.tgz + SHA256SUMS.txt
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

The 0.2.13 **chart** obeys the same rule, and its one visual nuance is worth stating exactly, because
the two kinds of “missing” are drawn differently. Existence buckets (`01:00`, `12:00`) only pin that a
window happened; a bucket **between** two reported points of the same provider × model series is drawn
as a **zero on the polyline** — the line dips to 0 rather than breaking, and no extra focusable dot is
invented for it. That is a rendering decision about a bucket that genuinely occurred, **not** a claim
that a token was reported: the bucket adds nothing to a subtotal, and a tooltip still distinguishes it.
An explicitly **unknown** value breaks the line instead of zero-filling it, and buckets that never
happened before the first point or after the last, buckets on another page, buckets before the plugin
was enabled and future buckets are **not drawn at all**. So “unknown”, “no request”, “not on this page”
and “zero between two reports” remain four different things on one chart.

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
| **0.2.11** | **not client-only.** One footer **Check**, beside the source button, and every source explicit. `versions` requires `dir`: no parameter is `400 dir-required` before any filesystem access, a disallowed directory is `403 dir-not-allowed` before any `stat`. New **non-scanning** `local-update/metadata`; `local-update/latest` — the old “check latest” / 检查最新本地版本 channel — is **retired** to `410` for every method and removed from the client source. | The dialog opens **empty** with **no default path** and the single Check **disabled**; no auto-run on open, refresh or a storage event; three explicit kinds `dir` / `archive` / `remote`; `metadata`'s `allowedRoots` appear only as an `添加此目录` suggest-add button, never auto-added. **0.2.13 removed that inline button and its explanatory blocks; the equivalent path is now the `本地浏览` layer, where allowedRoots are never auto-added, `列出` is the only request and `选用` only fills the input — Add stays the only writer.** |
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
