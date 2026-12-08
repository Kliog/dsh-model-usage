# 0.2.11 local update — implemented contract (0.2.2 flow, 0.2.7 versions modal, 0.2.8 grain, 0.2.9 opt-in remote source, 0.2.10 source-manager modal + layered sub-dialogs, 0.2.11 explicit sources only + one footer Check + required `dir`)

> **0.2.14, 0.2.15 and 0.2.16 move nothing on this surface.** 0.2.14 re-based the same Client onto DSH
> `0.2.3-alpha.3` and moved the Host's fence onto carrier admission; 0.2.15 is a chart-interaction patch
> and 0.2.16 a chart-styling patch, so neither changes any route, refusal code or storage key described
> below. Everything here is still the
> shipped 0.2.11 → 0.2.14 contract; what 0.2.15 and 0.2.16 themselves have and have not been shown to do is
> stated in `README.md` and `docs/UPGRADE.md`.

> **Status: implemented and verified offline.** The button, preview route, and
> native-RPC call described here shipped in 0.2.2 and are retained unchanged by
> 0.2.3–0.2.11. **0.2.6 added one thing beside them**: an authenticated, read-only
> discovery route — `GET /api/dsh-model-usage/local-update/latest` — that reported
> the newest **validated** local archive of this same package, plus the panel
> action that refreshed it and used it as the default path. **0.2.11 retired that
> route to `410`** (and removed its button), because it was the one implicit local
> source left. **0.2.7 added a second
> read-only route** — `GET /api/dsh-model-usage/local-update/versions` — that
> lists **every** validated local archive (older, current and newer), and turns
> the update surface into a modal over that list. **0.2.9 added a separate
> opt-in** remote archive source — `POST /api/dsh-model-usage/remote-update/preview`
> plus its read-only `GET /api/dsh-model-usage/remote-update/status`, off by
> default (`remoteUpdateEnabled: true` required).
>
> **0.2.10 changed the client dialog layer only; 0.2.11 changes the client layer
> again and narrows the Host discovery surface.** Everywhere else the Host is unchanged: the
> statistics routes, the preview's request body and identity rules, both remote routes, the auth fence, the
> validation order, the size / timeout / redirect bounds, the staging + SHA256 comparison
> and the "nothing installs on read" rule are 不变 (unchanged) from 0.2.10. The one
> deliberate addition in this public source tree is a narrower acceptance set for
> `POST /local-update/preview` (root + version-directory layout + `SHA256SUMS.txt`), which
> only ever refuses more — see "The preview path boundary (this candidate)" below. The 0.2.9 folded address input had already become
> an **independent source-manager modal** (来源管理弹窗) with persistent rows and a per-row
> delete; 0.2.11 keeps that modal and makes it the **only** way a source ever appears.
> Three Host changes carry it: `dir` becomes **required** on
> `GET /api/dsh-model-usage/local-update/versions` (a no-argument call is `400
> dir-required` with **zero filesystem access**, and a directory outside the Host's own
> allow-list is `403 dir-not-allowed` **before any stat**), a **non-scanning**
> `GET /api/dsh-model-usage/local-update/metadata` supplies the running version and the
> allow-listed roots, and `GET /api/dsh-model-usage/local-update/latest` is **retired to
> `410`**. On the client the footer now holds **exactly two buttons** — the source button
> and, last, **one** `检查`; `检查最新本地版本` and `重新读取版本列表` are removed. The dialog
> **opens empty** and the Check is **disabled** until the user adds a row: **even an
> existing local archive directory must be added by hand**, and `metadata.allowedRoots` is
> only ever an explicit `添加此目录` suggestion. Check merges only validated results, and
> install / rollback stay in their own **sub-dialog** above the still-mounted,
> still-scrolled version list. The remote source is still **off by default**, is consulted
> only after an explicit Check, and still ends at the same explicit native confirmation.
> Nothing in the local preview → confirm → native `installBundle` **flow** changed: no route
> installs, the versions scan still makes zero network requests, and the client never calls
> or polls `remote-update/status`. What did move is one step narrower: the direct preview now
> accepts only an archive inside a host-allowed root's `v<semver>` directory whose
> `SHA256SUMS.txt` digest matches (see "The preview path boundary"), which can only refuse
> more, never reach further. 0.2.11 adds no new capability — no new module import, no child
> process, no new outbound call site, no unauthenticated route, and no relaxed bound. No real profile, service, browser, or ledger is touched by the verification, and
> the native install is exercised only with mocks.

## The preview path boundary (this candidate)

`POST /api/dsh-model-usage/local-update/preview` keeps its body (`{ "path": … }`), its auth
fence, its method rule and its archive identity rules — it just no longer opens an arbitrary
host path. An archive is previewable only when all three hold:

| gate | answer when it fails |
|---|---|
| inside one of the host's own allowed artifact roots (row setting → `DSH_MODEL_USAGE_ARTIFACT_ROOT` → derived workspace root; a request can never add one) | `403 path-not-allowed` |
| exactly `<root>/v<semver>/local-dsh-model-usage-<same semver>.tgz` — one directory deep, strict SemVer, name matches its directory | `403 path-not-allowed` |
| that version directory's `SHA256SUMS.txt` is readable, names this file, and its digest still matches | `422 sums-missing` / `422 digest-mismatch` |

Ordering and cost: the path syntax answers `400 invalid-path` first, the layout/root decision
is pure path arithmetic plus at most two `lstat` calls on the directories the path itself
names, so a `400`/`403`/`404` refusal reads no archive and lists no directory. The two `422`
answers are the exception and are named as such: `sums-missing` and `digest-mismatch` come
after the archive bytes have been read, because comparing a recorded digest means hashing the
file (nothing is extracted, written or installed either way) — so this narrows what the route
accepts without adding any listing capability. The listing (`versions?dir=`) already verified
both the layout and the digest, so an archive the dialog found through a `dir` row previews
exactly as before; a hand-typed archive path outside that shape now says so instead of being
opened. The remote staging path, its bounds and pins, and the official
remove-then-install rollback are untouched.


## The source rows and where they live (introduced in 0.2.10, explicit-only since 0.2.11)

| Item | Contract |
|---|---|
| Storage | browser `localStorage`, one key: `dshmu.update.sources.v1` — **reused by 0.2.11, no second key, no migration step** |
| Shape | `{ "version": 1, "items": [ "<address>", … ] }` |
| Bound | at most 20 rows; host directory / archive path ≤4096 chars, `https` archive URL ≤2048 chars |
| Seeded by | **nobody.** No row is ever added automatically — not the default artifacts root, not the Host's own scan root, not `metadata.allowedRoots` (those are reachable only through the explicit local-browse layer since 0.2.13 — `data-dshmu-browse-action="list"` then `"choose"`, which fills the input only; the 0.2.11 `添加此目录` / `data-dshmu-source-action="suggest-add"` button is removed and allowedRoots are never auto-added) |
| Accepted | absolute DSH host **directory** (kind `dir`, checked through `versions?dir=`); absolute DSH host path ending `.tgz` (kind `archive` — a `.tar.gz` spelling is invalid here because the Host previews only the `<allowed root>/v<semver>/local-dsh-model-usage-<same semver>.tgz` layout, with a matching `SHA256SUMS.txt`); `https://` archive address ending `.tgz` / `.tar.gz` (kind `remote`, unchanged) |
| Refused | credentials (`user:pass@`), `?query`, `#fragment`, whitespace/control chars, non-`https`, non-archive shape — refused and counted, **never persisted**, re-validated again after every read; invalid stored entries are dropped and counted on load |
| Staleness | editing or deleting a row drops exactly that source's merged result rows (`data-dshmu-source-value` on both row kinds) |
| Network | add, edit, delete and close perform no request at all; opening the dialog may at most call the non-scanning `metadata` route; only the single `检查` issues versions / preview / remote requests, one at a time |
| Scope | this is browser state only: never the package directory, never the profile, never `cordis.patch.yml`, never the ledger, never `$DSH_HOME`; deleting a row removes no file and uninstalls no package |

## Behaviour

Add an **Update (local)** / **更新（本地）** action to the Model usage page. The
user supplies an **absolute DSH host-side path** to a local `.tgz` of
`@local/dsh-model-usage`; DSH previews it, the user confirms, and the native
`pluginManager` RPC updates the same package and the same bundle row. This is a
local-file flow: no marketplace, registry, browser upload, multipart body, or
remote download.

The usage ledger (`$DSH_HOME/model-usage/usage.jsonl`) and enable marker
(`state.json`) must survive the package replacement unchanged. The sidebar
entry, order, page key, summary route, and chart contract must not change as a
side effect of updating.

## Remote archive source (new in 0.2.9, off by default)

Each saved source row holds one address (in 0.2.9 this was the dialog's single
folded input; since 0.2.10 it is a persistent row in the source-manager modal).
An absolute DSH host path
ending `.tgz` is the local case above (a `.tar.gz` spelling is invalid and never sent); an
`https://` archive link (or a
bare `github.com/owner/repo`, normalised to `https://` before sending) is the
remote case:

```
POST /api/dsh-model-usage/remote-update/preview
{ "url": "<https .tgz/.tar.gz address>" }
-> 200 { "spec": "file:<staged absolute path>", "name": "@local/dsh-model-usage",
         "version": "<strict and newer>", "source": { "kind": "remote", "host", "path" },
         "archive": { "filename", "bytes", "sha256", "reused" } }
GET /api/dsh-model-usage/remote-update/status
-> 200 { "enabled", "reason", "hosts", "maxBytes", "timeoutMs" }
```

- **Default off, as enforced.** The Host reads the boolean
  `remoteUpdateEnabled` from its raw row config; anything other than the literal
  `true` leaves it off. Off, the preview answers `503 remote-disabled` before it
  reads the body, the status route answers `enabled: false`, and **no outbound
  request is made** on page load, dialog open, typing or any automatic refresh.
  Only the operator's explicit **Check** invokes the route. `localUpdateCheck`
  still switches only the two local scans.
- **Allow-list, as enforced.** `remoteUpdateAllowedHosts` defaults to
  `github.com` + `objects.githubusercontent.com`. A configured array is trimmed,
  lower-cased and filtered to valid hostnames (entries with `*` or `@` are
  dropped); if any valid entry remains, that list **replaces** the defaults and
  does not extend them. Matching is exact — no wildcard or subdomain. `https:`
  and the default port only, no URL credentials, no IP literal, no local-only
  name suffix, and DNS answers are restricted to public addresses at connect
  time. Redirects are followed at most 3 times and revalidated per hop; a
  configured proxy is refused with `502 proxy-unsupported`, never bypassed.
- **Archive links only.** The URL must end in `.tgz` or `.tar.gz`. `github.com`
  is accepted only for the exact
  `/owner/repo/releases/download/<tag>/<asset>.tgz` release-asset shape; a
  repository/release/tag page or a source archive answers `400 unsupported-form`.
  Other allow-listed hosts accept any `https` archive path. This is not a Git
  fetcher, registry client or package-name lookup.
- **Bounds.** The compressed archive is capped by `remoteUpdateMaxBytes`
  (default and hard ceiling **16 MiB**, clamped to 1 KiB…16 MiB);
  `remoteUpdateTimeoutMs` defaults to 15,000 ms (clamped 3,000…60,000 per
  request); one preview runs at a time (`409 busy`); one archive per request.
- **Pins.** `remoteUpdatePins` may map a SemVer version to a 64-hex SHA256. Only
  well-formed pairs are honoured; malformed pairs are ignored, and an unpinned
  version is not checked. A mismatch for a pinned version answers
  `422 digest-mismatch`. The digest is a **comparison value, not a signature or
  an authenticity guarantee**.
- **Staging, not install.** Verified bytes go to
  `$DSH_HOME/model-usage/remote` (mode 700, files 600) as
  `local-dsh-model-usage-<version>-<sha256>.tgz`; nothing is extracted, executed
  or installed. The returned `spec` is the staged local `file:` path, and only
  the operator's **Confirm** passes it to `pluginManager.installBundle` with the
  same `expected` identity. The browser never contacts the remote host directly;
  a remote URL never reaches the local preview route, and a local path never
  reaches remote preview.
- **Error codes.** `400 invalid-request|invalid-url|unsupported-form|address-blocked`,
  `404 remote-not-found`, `409 busy`, `413 too-large`,
  `415 unsupported-media-type`, `422 invalid-archive|wrong-package|invalid-version|not-bundle|not-newer|digest-mismatch`,
  `500 remote-failed`, `502 remote-unreachable|proxy-unsupported`,
  `503 remote-disabled|staging-unavailable`; errors carry a fixed
  `{error,message}` sentence and never echo the URL or upstream text.

## UI

- Button in the statistics header `.dshmu-meta`, after Refresh:
  `dshmu-refresh dshmu-update`; Chinese "更新（本地）", English "Update (local)";
  `aria-expanded`/`aria-controls` point at the panel; native button keyboard
  activation; tab order after Refresh.
- **Container.** From 0.2.2 to 0.2.6 this was an inline `role="region"` panel (no
  modal, no portal, no focus trap). **0.2.7 replaced the container with a real
  dialog** in the `shell.overlay` slot — see "UI: the local-sources modal" below —
  while keeping the same contents and the same gating. What did not change in
  either release: an absolute host-path text input accepting a `.tgz` in the strict layout,
  with explicit copy that browser-local files cannot be uploaded. No
  `<input type=file>`, no upload, no multipart body.
- Flow, since 0.2.11: add explicit source row(s) → **Check** (the only action) → preview shows
  (0.2.6–0.2.10 additionally had an optional **Check latest** step, retired in 0.2.11)
  Host-provided `name`, `version`, `spec` read-only → **Confirm update**.
  Editing the path clears preview/result. Inputs/buttons are disabled while
  checking/installing/cancelling; `gate.busy` blocks double submission.
- **Check latest / refresh (0.2.6).** A second action calls
  `GET /api/dsh-model-usage/local-update/latest` and uses the answer to fill the
  path field: `{update:{path,…}}` used to prefill `path` as the panel's **default path**
  (removed with the route in 0.2.11)
  (with the reported `name`/`version` shown), `{update:null}` leaves the field
  untouched and says there is no newer verified local archive. A refresh never
  previews, never confirms and never installs; the preview POST stays mandatory.
  A path the user already typed is not silently overwritten — that is the point
  of a manual override, and the discovered value is always one click away again.
- States: `checking` / `confirm` / `installing` (may show stage) / `cancelling`
  / `done(applied|restart-required|overridden)` / `failed` / `cancelled` /
  `unknown`. Only a `ChangeResult` produces `done`.
- `restart-required` only tells the user to restart DSH (reason code shown); it
  does not auto-restart, reload, or promise HMR. `overridden` means "installed
  but overridden by a higher layer", not "active".
- Closing the panel does not cancel an install; Back is disabled while
  installing. Cancel calls `cancelInstall(requestId)` and reports
  `cancelled` / `too-late` / `not-running` honestly.
- Lost result: `waitForInstall(requestId)`; if still unknown show "结果未知，
  安装可能仍在后台；请到插件页查看" and optionally navigate with
  `pluginNavigation.openBundle('@local/dsh-model-usage')`. No blind retry.

## Host latest discovery (new in 0.2.6, **RETIRED in 0.2.11: `410` for every method**)

> 0.2.11 removed this channel from the product: the button (`检查最新本地版本`), its
> `data-dshmu-latest-action` marker, its locale keys, the `LATEST_ENDPOINT` constant and
> the route string are all gone from the client source, and the Host answers `410`
> **before any filesystem work**. It is documented below as the historical contract of
> 0.2.6–0.2.10, because archives from those releases still ship it. The replacement is the
> non-scanning `GET /api/dsh-model-usage/local-update/metadata`
> (`{package, currentVersion, discovery:"explicit", localUpdateCheck,
> allowedRoots:[{path, origin:"config"|"env"|"workspace"}]}`, reading no directory and
> listing nothing) plus an explicit `dir` row checked through
> `GET /api/dsh-model-usage/local-update/versions?dir=…`.

```
GET /api/dsh-model-usage/local-update/latest        (0.2.11: RETIRED)
-> 410 { "error": "retired",
         "message": "the implicit newest-artifact check is retired; list one explicit artifact directory instead" }

   Historical 0.2.6 … 0.2.10 answers, no longer served:
-> 200 { "update": null }
-> 200 { "update": { "path": "<absolute host .tgz>", "spec": "file:<same path>",
                     "name": "@local/dsh-model-usage", "version": "0.2.7" } }
```

- GET only. The same `connection.requestRejection` fence as the summary and
  preview routes runs first; a rejected request is answered 401/403 with an
  **empty** body before any path handling. Any other method gets 405 with
  `Allow: GET` and an empty body. Success is `Cache-Control: no-store`.
- The body carries exactly one key, `update`. There is no `ok` envelope and no
  sibling field. "Nothing newer is locally verified" is a **200 `{update:null}`**,
  never a 404 — the absence of an update is not an error. `500` with
  `{ "error": "latest-failed" }` is reserved for a genuine internal failure
  (the running version is unreadable, or a directory the Host could stat then
  failed to be read); a bad candidate is skipped instead.
- **The artifact root is host-side only.** It is never taken from the request:
  no `path`, `dir`, `root`, or `artifactRoot` query parameter is read, and any
  query string is ignored. Resolution order is
  row config `localUpdateArtifactRoot` → environment
  `DSH_MODEL_USAGE_ARTIFACT_ROOT` → the official workspace
  `<Documents>/deepseek-harness/default-workspace/artifacts` derived the same
  way the harness derives it (with `XDG_DOCUMENTS_DIR` /
  `~/.config/user-dirs.dirs` as inputs, no child process) → ancestor
  directories containing `artifacts`. A candidate must `lstat` as a real,
  non-symlink directory. And an **explicit** root is the whole decision: the
  first non-blank value (config, then env) that is relative, missing, symlinked
  or not a directory makes the answer `{ "update": null }` — it is never resolved
  against the cwd and never falls back to the environment variable or a derived
  root, so a typo can only narrow the scan, never redirect it. The
  environment variable is the documented deployment knob; the row config key is
  the programmatic override and does reach `apply()` unchanged exactly like the
  existing `dataDir` — but 0.2.6 adds no `defineConfig`, so the GUI Config
  panel shows **no field** for either key. That is a real limitation, not a
  silent failure.
- Discovery shape: one level below the root, a version directory
  `v<full semver>/` containing `local-dsh-model-usage-<same semver>.tgz` whose
  own `package.json` repeats that version. Foreign names
  (`local-session-reminder-*.tgz`), loose root-level archives, `.tar.gz`
  files, non-semver directories such as `v0.2`, and missing
  `SHA256SUMS.txt` are all simply not candidates.
- **Validated** means: the same in-memory archive read as the preview
  (`package/package.json` only), `name === "@local/dsh-model-usage"`, valid
  SemVer, `dsh.bundle.patch` declared, **strictly newer** than the running
  version, **and** the file's SHA256 equal to the `SHA256SUMS.txt` entry in the
  same directory. Candidates are ordered by parsed SemVer (prerelease-aware),
  and the first fully valid one wins; a candidate that fails validation is
  skipped, so a corrupt newer archive can neither be offered nor hide a good
  older one.
- **The rule is "newer than the running version", not "the newest archive
  there is".** Once 0.2.6 is installed and archived, `latest` keeps answering
  `{ "update": null }` until a strictly newer (0.2.7-class) archive appears under
  the artifact root. That silence is the designed outcome, and the panel states it
  in words (`update.checkNone`) so it is not misread as a broken check.
- **Cost.** No cache, no state, `Cache-Control: no-store`: each GET re-`lstat`s
  the root, lists it, and validates candidates until one passes. Measured on this
  machine against the real artifacts root: ~7.6 ms on a candidate hit, ~10.7 ms
  worst case (it validates one not-newer archive first, then stops). The UI's
  shared 5-second cooldown and single in-flight request keep this well off any
  hot path.
- `spec` is `file:` + the reported absolute path, byte-identical to what the
  preview returns for that same file, so the panel can prefill and re-preview
  without inventing anything.
- Bounds: ≤ 32 version directories, ≤ 512 entries per directory, ≤ 64
  candidates, ≤ 24 full archive validations, ≤ 16 MiB per archive and ≤ 64 MiB
  in aggregate, ≤ 64 KiB for a `SHA256SUMS.txt`.
- **Read-only.** No write, create, rename or delete anywhere on this path; the
  ledger (`usage.jsonl`, `state.json`) is never opened for writing and
  `pluginManager` is never called. `localUpdateCheck: false` turns the route
  into an immediate `{update:null}` with zero filesystem work (kill switch).

## Host versions listing (new in 0.2.7; **`dir` required since 0.2.11**)

```
GET /api/dsh-model-usage/local-update/versions?dir=<absolute host directory>
-> 200 { "source": { "kind": "local", "path": "<that directory>" },
         "currentVersion": "0.2.11",
         "latest": { "path": "<abs .tgz>", "spec": "file:<same abs path>",
                     "name": "@local/dsh-model-usage", "version": "0.2.10" } | null,
         "versions": [ { "path": "<abs .tgz>", "spec": "file:<same abs path>",
                         "name": "@local/dsh-model-usage", "version": "0.2.10" }, … ],
         "truncated": false,
         "reason": null }
-> 400 { "error": "dir-required" }      no `dir`, and ZERO filesystem access
-> 400 { "error": "dir-invalid" }       not absolute / over 4096 chars / control characters
-> 403 { "error": "dir-not-allowed" }   not an allowed root — decided BEFORE any stat
-> 404 { "error": "dir-unavailable" }   missing, not a directory, or a symlink where a real directory is required
                                        (a root that EXISTS but cannot be listed is 500 versions-failed)
-> 200 { …, "versions": [], "reason": "disabled" }   when the `localUpdateCheck` switch is off
-> 500 { "error": "versions-failed" }    an internal failure only

GET /api/dsh-model-usage/local-update/metadata
-> 200 { "package": "@local/dsh-model-usage", "currentVersion": "0.2.11",
         "discovery": "explicit", "localUpdateCheck": true,
         "allowedRoots": [ { "path": "<host-derived root>", "origin": "workspace" } ] }
-> 500 { "error": "metadata-failed" }   this package's own version unreadable (no fs error
                                        is possible here — the route reads no directory)
```

**`dir` is required since 0.2.11.** The value may only *select* a root the Host already
configured (`localUpdateArtifactRoot`, then `DSH_MODEL_USAGE_ARTIFACT_ROOT`, then the
derived workspace root) — it can never extend that set, so the route is not a way to walk
the host filesystem: an unlisted directory is refused before any `stat`, and `..`, a
trailing slash, a case variant or a symlinked subdirectory do not widen the allow-list.
A refusal never echoes filesystem detail back.

- GET only, the same `connection.requestRejection` fence as every other route;
  the fence answers 401/403 with an **empty** body *before* the method check and
  before any filesystem access. Any other method is 405 + `Allow: GET`, empty
  body. Success is `Cache-Control: no-store`. Since 0.2.11 the top-level keys are six —
  `source`, `currentVersion`, `latest`, `versions`, `truncated`, `reason` — the last two
  being the only addition over 0.2.7; `source` stays exactly
  `{kind, path}` and each entry exactly `{path, spec, name, version}`, the same
  four fields as `update` above, so a listed row feeds the retained preview
  unchanged.
- **`kind` is always `'local'`, and `path` is `string | null`.** The path is the
  host directory the list came from, or `null` when there is no usable root or
  the scan is switched off. The key is always present: the page never has to
  branch on the shape. **This scan has no remote source** — the separate,
  opt-in remote preview route (0.2.9) never feeds this list and never changes
  `source.kind`, and the whole scan makes **zero network requests** (it has no
  `fetch`, no HTTP client, no child process, and no write of any kind).
- **The root is host-side only**, resolved exactly as for `latest`: row config
  `localUpdateArtifactRoot` → environment `DSH_MODEL_USAGE_ARTIFACT_ROOT` → the
  derived official workspace → ancestors containing `artifacts`. Nothing is read
  from the request: no query parameter, no body, no path. An explicit-but-unusable
  root is a hard stop, never a fallback.
- **All valid releases, not just upgrades.** A candidate must satisfy the same
  conditions as in the 0.2.6 paragraph above — layout, real non-symlink entries,
  matching `SHA256SUMS.txt` digest, packaged identity — **minus** the
  strictly-newer rule. So an archive equal to or older than the running version
  is listed, and this package's own tarball is listed when it is in the layout.
  Rejected candidates are skipped and logged, one at a time, and never become an
  error or a truncation flag.
- **Order and bounds.** `versions` is sorted newest-first by SemVer precedence
  (prerelease below its own release), ties by path. The scan is finite:
  ≤ 512 entries per listing, ≤ 64 version directories, ≤ 128 candidates,
  ≤ 128 full validations, ≤ 96 MiB of reads. Reaching a bound sets
  `"truncated": true` and stops — the answer then says it may be incomplete
  instead of pretending to be the whole directory.
- **`500 {"error":"versions-failed","message":…}` is only** for a genuine
  internal failure: the running version is not readable as SemVer, or a root that
  exists cannot be listed. **Absence is never an error** — no usable root, or
  nothing that validates, is `200` with `"versions": []`.
- **The listing is not an install path.** It offers no downgrade: the retained
  `POST /api/dsh-model-usage/local-update/preview` still answers `422 not-newer`
  for every equal-or-older entry (asserted per entry), and there is no other
  mutation endpoint. Moving to another release in either direction is the
  operator's official `dsh plugin remove` → `dsh plugin add` sequence, which this
  package never invokes on its own.
- **Kill switch shared.** `localUpdateCheck: false` turns off both scans: the
  check answers `{ "update": null }` and the list answers
  `source.path: null` with an empty list, with zero filesystem work.

## UI: the local-sources modal (new in 0.2.7)

- The update surface is no longer an inline region: it is a dialog rendered into
  DSH's official `shell.overlay` slot, with `role="dialog"`, `aria-modal="true"`,
  `aria-labelledby` on its title, a backdrop, focus moved in and returned on
  close, Tab confined inside, and Esc to close. Esc and the backdrop are ignored
  while an install or a cancel is in flight, so a running update cannot be
  dismissed by accident. Closing it never cancels an install any more than the
  0.2.2 panel did.
- **The local list is still the default surface.** The table is fed by the
  read-only local scan; the everyday flow is open the dialog → read the list →
  pick a row.
- **One folded address input (0.2.9) — retired in 0.2.10.** The 0.2.7/0.2.8 source
  radio pair, the duplicate explainers, the read-only root row and the disabled
  GitHub placeholder stay gone, and 0.2.10 also removes the closed-by-default
  `<details>` block, its single free-text input and its kind-aware hint: no
  `<details>` element is rendered in the update dialog at all. The addresses are
  now **managed rows** in their own modal, and the 0.2.6 check-latest (retired in 0.2.11)
  area keeps its own place, buttons and cooldown.
- **Table and labels.** Title 本机可用版本 / "Local builds on this host"; the
  running version is named above the table; columns are 版本 / 状态 / 文件路径 /
  操作 (Version / Status / Archive path / Action). The status label is computed
  client-side from SemVer precedence, never trusted from the file name:
  *可更新 / Newer*, *当前 / Current*, *较旧 / Older*.
- **Independent source-manager modal (0.2.10).** The main footer carries exactly
  two controls: `更新来源与自定义路径` (opens the modal) and — as its last,
  right-most button — `检查` (Check). The modal
  (`.dshmu-source-manager`, `role="dialog"`, `aria-modal="true"`, labelled and
  described) lists `li.dshmu-source-row[data-dshmu-source-row="<index>"][data-dshmu-source-kind="local|remote|invalid"]`,
  one saved address per row, each with `button.dshmu-source-delete[data-dshmu-source-action="delete"]`
  at its right end, above `input#dshmu-source-input` + `button.dshmu-source-add-btn`.
  `完成` (`data-dshmu-source-action="done"`) closes it; Esc closes only this top
  layer. Saved/limit/duplicate/refusal states are stated in place
  (`update.sourcesCount`, `update.sourcesTruncated`, `update.sourcesDropped`,
  `update.sourceErrorInvalid|Duplicate|Limit|Storage`), and the modal names its own
  storage key and cap (`data-dshmu-source-storage-key`, `data-dshmu-source-max`).
  When the browser offers no usable storage the list is session-only and says so
  (`data-dshmu-source-available="false"`) — nothing moves into the plugin directory.
- **Manual check, serial and bounded (0.2.10; explicit rows only since 0.2.11).** `检查` walks
  **only** the rows the user added, in row order — 0.2.10's leading default-path
  candidate is gone: at most 20 candidates,
  strictly **one request in flight**, results of a superseded or closed run
  discarded, no automatic retry, and only the existing routes
  (`GET local-update/versions?dir=`, `POST local-update/preview`, `POST
  remote-update/preview`; `remote-update/status` is never called or polled).
  Progress and outcome are announced in `.dshmu-update-run-block[data-dshmu-run-state]`
  with `data-dshmu-run-ok/-failed/-dropped/-merged/-done/-total`, per-candidate
  `data-dshmu-run-failure[-code][-kind]`, and the
  `检查完成：成功 N 条，失败 M 条，忽略 K 条` summary — a failed row never hides a
  successful one, and a failure of the default listing is reported separately
  without cancelling the address rows.
- **Per-row install control, and its limits.**
  - *Newer* → **安装 / Install** runs the unchanged preview POST and then opens its
    **own confirmation sub-dialog** (`.dshmu-update-confirm-dialog`,
    `确认更新` = `data-dshmu-confirm-action="install"`, `返回` = `"back"`), showing
    the Host-returned `name`/`version`/`spec`. Only that explicit `确认更新` issues
    one `installBundle` call, with the expected identity.
  - *Current* → the button is disabled: "already running; nothing to install".
  - *Older* → **never a live install.** It opens a **separate** rollback-guide
    sub-dialog (`.dshmu-update-rollback-dialog[data-dshmu-rollback-version]`) with
    the official note (降级需要官方回滚流程 / "Downgrading needs the official
    rollback flow"), spelling out remove-then-install with the archived older
    tarball, dismissable with 知道了
    (`data-dshmu-rollback-action="dismiss"`). No preview request, no RPC, no timer.
  - A row whose running version could not be compared is not installable at all;
    the dialog says so and is not installable rather than guessing.
- **Sub-dialogs keep the list where it is.** While a sub-dialog is open the main
  dialog is `inert` (`data-dshmu-dialog-inactive="true"`), its key and backdrop
  handlers return immediately, and `.dshmu-dialog-layer` uses `display: contents`
  so no extra scroll container appears. The version list is not unmounted and not
  rebuilt: **its scroll position is preserved**, and when the sub-dialog closes
  focus returns to that same row's install button. Esc closes only the top layer,
  never the whole stack, and closing a sub-dialog cancels nothing that is already
  installing.
- **Merged rows state their provenance without a badge.** Every row keeps
  `data-dshmu-origin` (`listing|local|remote`) plus
  `data-dshmu-install-channel` (`preview|checked`) and an origin sentence
  (`update.rowOriginListing` / `rowOriginLocal` / `rowOriginRemote` — a remote row
  installs the Host-staged local archive, not the address), `update.rowsCount`
  states how many rows came from this run, and `data-dshmu-versions-rows` carries
  the displayed row count. Merging de-duplicates by the Host's authoritative
  name/version/spec and caps the display at 200 rows.
- **`truncated` and dropped rows are stated, not hidden.** When the Host says the
  list hit a bound, the dialog says 本机版本目录过大，列表已被截断；未列出的包仍可用
  自定义路径安装 — a saved custom row reaches the same preview validation. Rows
  that fail strict field validation (`name` not this package, non-absolute
  `path`, `spec` not an absolute `file:` `.tgz`, non-SemVer versions) are dropped
  from the DOM and counted in 已忽略 {count} 个无法校验的条目; the same rule applies
  to results a check run merges and to addresses restored from storage.
- **Failure stays on its own channel.** Versions errors
  (`versions-network`, `versions-unauthorized`, `versions-method`,
  `versions-unavailable`, `versions-server`, `versions-protocol`, …) render only
  in the versions area; they never enter the statistics error block
  (`.dshmu-error`), the preview state or the install state. The 0.2.6 latest
  channel — with its own hints, cooldown and Refresh button — is retired in 0.2.11.
- **Cost.** Since 0.2.11 the list is read **only** when the user presses the single
  `检查` — not when the dialog opens, and there is no Reload button; one request in flight,
  its own throttle, no timers, no polling, and the automatic bucket/visibility refreshes
  never fetch it. Opening the dialog may at most call the non-scanning `metadata` route.

## Host preview

```
POST /api/dsh-model-usage/local-update/preview
Content-Type: application/json
{ "path": "<absolute host-side path to a .tgz in the strict layout>" }
```

- POST only. The same `connection.requestRejection` fence as the summary route
  runs before method/body/path handling; 401/403 are empty responses. The fence
  is never lifted.
- Request body is exactly `{ path }`, `application/json`, body ≤ 4096 B,
  path ≤ 4096 chars, no extra fields.
- Success 200 `{ spec, name, version }` (no `ok`), `Cache-Control: no-store`;
  `spec` is a `file:/<absolute path>` string. The client displays the values
  read-only and passes `spec` verbatim to the native RPC.
- Errors `{ error, message }`:
  - 400 `invalid-request`, `invalid-path`, `not-regular-file`,
    `invalid-archive`, `unreadable-path`
  - 403 `path-not-allowed` — outside every allowed root, or not in the
    `v<semver>/local-dsh-model-usage-<same semver>.tgz` layout (so a `.tar.gz` spelling is
    refused here, and this answer is reached without opening the archive)
  - 404 `dir-unavailable` (the artifact root behind the path is not a usable directory),
    `not-found`
  - 405 empty response with `Allow: POST`
  - 413 `too-large`
  - 415 `unsupported-media-type`
  - 422 `sums-missing`, `digest-mismatch` — the two refusals that DO read the archive,
    because comparing a recorded digest means hashing its bytes
  - 422 `wrong-package`, `invalid-version`, `not-bundle`, `not-newer`
  - 500 `preview-failed`
  - 401/403 are the empty connection-fence responses
- The Host reads the gzip/tar stream in memory and only
  `package/package.json`; it does not extract, execute, shell out, call pnpm,
  install, enable, or write the ledger/profile. It requires a non-empty
  `dsh.bundle.patch`; it does not read the patch file or validate the row id.
- The archive version must be **strictly newer** than the running package
  version (`0.2.6` at this stage). A 0.2.6 fixture is therefore 422
  `not-newer`; b6 uses a 0.2.7 fixture for route success, and separately calls
  the exported `previewLocalUpdate(path, '0.2.2')` to keep the real 0.2.3
  upgrade target covered. (Updating 0.2.5 → 0.2.6 through this action is
  accepted: 0.2.6 is strictly newer than 0.2.5, and the 0.2.6 tarball in
  `./artifacts/v0.2.6/` is exactly the file a 0.2.5 page would preview.)
- The 0.2.6 discovery route applies the same version rule from the same
  comparator, so `{update:null}` and a 422 `not-newer` preview of the same file
  cannot disagree.

## Native confirm

```js
ctx.remote.pluginManager.installBundle(spec, {
  enabled: true,
  requestId,
  expected: { name: '@local/dsh-model-usage', version: preview.version },
})
```

- `spec` is exactly the preview-returned string; `name`/`version` are the
  preview-returned values; `requestId` is client-generated
  (`crypto.randomUUID` preferred, time+random fallback).
- Return: `RemoteResult<ChangeResult>`. Success is `ok === true` and
  `application` in `applied` / `restart-required` / `overridden`.
  `application === 'failed'` is failure; `'cancelled'` is cancelled.
  Display `value.version`, `value.bundle`, `value.restartReason`,
  `value.error.code`, `value.packageResult.logPath` as available.
- Recovery: `waitForInstall(requestId)`. Cancel: `cancelInstall(requestId)`.
- Do not call `inspect` (cannot name a tgz before install), `updateBundle`
  (registry/git only), or any custom mutation endpoint.

## Safety / correctness invariants

- **Same package only.** Verify `package.json` `name` is exactly
  `@local/dsh-model-usage` (bundle row id stays `dsh-model-usage`) before any
  install operation. Reject other packages, even similarly named folders.
- **Same row.** Replace the existing row; never append a second copy. Two
  active copies double-count calls and race on the route.
- **No ledger reset.** Do not delete, rewrite, migrate, or re-baseline
  `usage.jsonl`, `state.json`, or `enabledAt`.
- **No silent restart.** Tests never start/stop the user's web service; any
  production restart guidance requires explicit user consent.
- **Isolation in tests.** `DSH_HOME`/`TMPDIR` under `.cache/assembly/`; the real
  profile, ledger, browser profile, and running service are out of scope.
- **No network on the local routes.** The local update path reads the host-side
  file and adds no runtime dependency. 0.2.9's remote preview is a separate,
  off-by-default facility: even when enabled it only performs the bounded,
  allow-listed HTTPS fetch described above, never on page load and never
  automatically.

## Result limits / non-promises

- **No atomic-rollback promise.** A preview refusal leaves the old version
  untouched. After activation begins, a failure can leave the new package
  installed but not running; show the official `failed`/`enable` stage.
- **No immediate-HMR promise.** The replacement may need the restart/reload DSH
  names.
- **No success before the official result.** No optimistic version display.
- **No auth bypass.** Preview stays behind the normal GUI/Host-Origin checks.
- **`already-installed` is a native pre-refusal.** When the preview `spec`
  normalizes to the profile's saved dependency spec (the same tarball path),
  `installBundle` refuses with the official `already-installed` code before
  changing the old version. Preview cannot detect this because it does not read
  the profile. Surface the official error and recommend using a new/versioned
  `.tgz` path; do not add a custom remove/install workaround.
- **`expected` is not a pre-install guarantee.** The native `installBundle`
  runs the package manager first and only then checks `expected`; on a mismatch
  it restores profile files and reinstalls `node_modules` best-effort. Install
  scripts may already have run, and a failed repair can leave `node_modules`
  inconsistent. Preview→install also leaves a file-swap TOCTOU window and binds
  no archive hash. The UI/docs must not turn this into an atomic-rollback or
  identity-guarantee claim.
- **Known risk:** if the `spec` equals the saved dependency spec under HMR,
  DSH refuses with `already-installed` before changing the old version. If
  install succeeds but activation fails, the new package is installed and the
  old one no longer runs; the UI must say so, not promise rollback.

Residual window (TOCTOU). `latest` and `preview` are point-in-time reads. Every GET re-`lstat`s the final component, re-opens it with `O_NOFOLLOW`, re-checks `fstat` size, recomputes the SHA256 against that version directory's `SHA256SUMS.txt`, and re-runs the full preview validation — so a swap is caught by the NEXT check, never by one already returned. Plugin code cannot make the file immutable, cannot hold a descriptor across the native RPC, and cannot verify what the installer re-reads at that moment; only the operator's filesystem permissions on the artifacts directory can. Therefore `update.path` is a display hint and the preview `spec` is the value that was true at check time: re-Check before Confirm whenever the directory is writable by others. No auto-install path exists — Confirm is required after every preview.

## Verification (offline, maintainer-owned)

The assembled 0.2.10 package and `test/integration/b6-local-update.test.mjs`
(retained flow) plus `test/integration/b9-latest-local-update.test.mjs` (the
0.2.6 discovery route, unchanged) plus
`test/integration/b10-local-update-versions.test.mjs` (the 0.2.7 versions scan
and the modal contract it feeds) prove:

- `GET /latest` is GET-only behind the same fence (401/403 empty, 405 +
  `Allow: GET`), answers `{update:null}` or exactly
  `{update:{path,spec,name,version}}` with `no-store`, ignores every query
  parameter, prefers the newest validated archive, skips corrupt / foreign /
  unbound / symlinked / digest-mismatching candidates without turning them into
  errors, honours the `localUpdateCheck: false` kill switch, resolves the root
  from config → env only (config wins; an unusable explicit value stops the
  check with `{ "update": null }` instead of falling back), never
  writes the ledger or the artifact root, and its `spec` equals the preview
  `spec` for the same file;
- `POST /preview` is POST-only, requires the normal auth gate, and a rejected
  request never reaches the native RPC;
- wrong package, non-`.tgz`, empty/unreadable/oversized/malformed paths are
  rejected at preview without invoking `installBundle`;
- preview never calls pnpm/install and never changes the ledger;
- explicit confirmation is required; editing/cancelling performs no RPC;
- a valid preview/confirm calls mocked `installBundle` exactly once with the
  expected identity, `enabled: true`, and the preview `spec`;
- the UI stays pending until the mocked official result; success/error mapping
  covers `applied`/`restart-required`/`overridden`/`failed`/`cancelled`;
- `waitForInstall`/`cancelInstall` are used for lost/cancel paths;
- ledger files and `enabledAt` are byte-identical before/after the simulated
  update; summary/chart still render;
- a retired `latest` GET answers `410` and never reaches `installBundle`; the
  metadata GET likewise never installs, and no check reaches `installBundle` without the
  explicit confirm step;
- `GET /versions?dir=` is GET-only behind the same fence (the fence answers before the
  method check and before any filesystem access), and since 0.2.11 returns exactly
  `{source:{kind,path},currentVersion,latest,versions[{path,spec,name,version}],truncated,reason}`
  newest-first with `no-store`. **`dir` is required and never ignored**: a missing
  `dir` is `400 dir-required` before any filesystem access, a directory outside the
  Host's allow-list is `403 dir-not-allowed` before any stat, a bad shape is
  `dir-invalid`, a missing/symlinked/not-a-directory path is `404 dir-unavailable`, and a directory that exists but cannot be listed is `500 versions-failed`. 0.2.10 ignored every
  query parameter and scanned its own root; 0.2.11 **lists equal and
  older archives** as well as newer ones, skips corrupt / foreign / unbound /
  symlinked candidates without turning them into errors or into `truncated`,
  sets `truncated: true` when a scan bound stops it, honours the shared
  `localUpdateCheck: false` kill switch with `source.path: null`, resolves the
  root from config → env only, performs **no write and no network call** (the
  route still answers 200 with `globalThis.fetch` replaced by a thrower), and
  never becomes a downgrade path: every listed equal/older entry still answers
  `422 not-newer` through the retained preview;
- the client renders the list in a `role="dialog"` / `aria-modal` overlay with
  the local directory as the default source, labels rows Newer / Current / Older
  from SemVer precedence, keeps the install control only on Newer rows (preview +
  explicit confirm), disables the Current row, and shows the official
  remove-then-install rollback wording for an Older row **without** issuing a
  preview or an install RPC;
- the 0.2.10 dialog layer (`test/integration/b14-…`, plus the client harness the UI
  owner maintains): the source manager is its own `aria-modal` sub-dialog with one
  persistent row per saved address and a per-row delete, the addresses live only
  under `localStorage` key `dshmu.update.sources.v1` with the 20-row / 4096 / 2048
  bounds and are re-validated on read (credentials, `?query`, `#fragment`,
  whitespace/control characters and unknown shapes are refused and counted, never
  persisted), add / open / delete issue **no** fetch at all, `检查` sits last in the
  main footer and walks candidates serially (one in flight, ≤20, late results
  dropped, no retry) through the existing routes only, only validated Host results
  merge (deduplicated by name/version/spec, ≤200 rows, invalid counted not
  rendered, provenance kept as `data-dshmu-origin` + `data-dshmu-install-channel`
  and an origin sentence) with a succeeded/failed/ignored summary, and the confirm
  and rollback steps are each their own sub-dialog over the still-mounted list
  (background `inert`, Esc closes only the top layer, the list's scroll position is
  preserved and focus returns to the row's install button; 0.2.9's `<details>`
  folded area is gone);
- no real profile/service/browser is touched; all temp state is under
  `.cache/assembly/`.

The host tests (`test/host/`) cover the preview route/fence/archive bounds and the
discovery scan; 0.2.11 changes this host on purpose (required `dir`, the non-scanning
`metadata` route, the `410` retirement and the preview boundary), so what is asserted is the
retained surface plus that documented delta, not byte equality with 0.2.9 — `scripts/build.mjs`
gates the surface directly. The client harness (`test/client/`)
covers the preview fetch/controller/panel and the refresh action; b6 covers the
preview route JSON, auth ordering, ledger preservation and the mocked native
identity/result mapping; b9 covers the new route's JSON, fence/method ordering,
skip semantics, root precedence, kill switch, read-only behaviour and client
GET-without-install.

## What this stage does not claim

- 401/403 here are the bare status codes the Connection fence returns; this
  package does not add, inspect or promise any authentication header, cookie or
  token of its own.
- The discovered `spec` is not bound to an install: preview → install still has
  the file-swap TOCTOU window described above, and the discovery answer is a
  point-in-time scan with no lock on the directory.
