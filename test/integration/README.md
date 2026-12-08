# Integration tests — 0.2.11 (maintainer owned)

Run from this package root (the repository root of this source tree):

```
node --test 'test/integration/*.test.mjs'   # or: npm test
```

Everything these tests need is inside this repository, plus a prior `npm run build`.
Release-history comparisons are a second exception: they read the external fixture root
`DSH_MODEL_USAGE_FIXTURE_ROOT` and report an explicit SKIP with a reason when it is unset
(`npm run test:history` is the entry point that fails instead of skipping).

**Some assertions are post-pack and skip until an artifact exists.** `b4`'s tarball trio —
exact `files` whitelist, `SHA256SUMS.txt` consistency, no stray archives in
`artifacts/v0.2.16/` — is gated on the packed tarball, which `npm run test:all` never produces
(`pack:local` is its own entry point). So a pre-pack run of `npm test` is a *build* verification,
not a pack verification. The order that covers everything is:

```
npm run build && npm run test:all   # sources, dist, routes, dialogs  (b4 tarball trio SKIPs)
npm run pack:local                  # npm pack + post-pack listing check + SHA256SUMS.txt
npm test                            # re-run: the b4 trio now executes instead of skipping
```

Report the two runs separately. A pack check that never ran is **unverified**, never a pass.

These tests cover the assembled deliverable — the built `dist/` files and the packed
artifact — against the 0.2.11 contract.

## What 0.2.11 is

The user's rule for this release: **one footer Check, and every check source explicit**.
0.2.10 already moved addresses into a source-manager modal with persistent rows, but its
single Check still walked an **implicit** default path, and the dialog carried two extra
entries (`检查最新本地版本` check-latest and `重新读取版本列表` reload-versions). 0.2.11
removes all of that:

- the update dialog footer holds **exactly two buttons** — 更新来源与自定义路径 and, last,
  **ONE** 检查; the source-manager modal has no Check of its own;
- **nothing is checked implicitly**: opening the dialog, refreshing statistics, adding,
  editing or deleting a row, a `storage` event or browsing the page issues no versions,
  preview or remote request at all;
- **every source is added by hand, including a local archive directory that already
  exists**: with zero saved rows the version list is empty
  (`data-dshmu-update-empty="no-sources"`) and the single Check is disabled;
- `metadata.allowedRoots` is rendered **only** as an explicit *add this directory*
  suggestion (`data-dshmu-source-action="suggest-add"`); only the click writes a row;
- merged rows are labelled by their **explicit** origin `dir | archive | remote`
  (0.2.10's implicit `listing` origin is gone), editing or deleting a row drops exactly
  that source's stale result rows.

**0.2.11 is NOT a client-only release.** The Host narrows to explicit input to match:

```
GET  /api/dsh-model-usage/local-update/versions?dir=<absolute host directory>
  `dir` is REQUIRED. Exactly one value, absolute, <= 4096 chars, no control characters.
  -> 200 { source:{kind:'local', path}, currentVersion, latest,
           versions:[{path,spec,name,version}], truncated, reason:null|'disabled' }
     (the 0.2.7 keys, plus `latest` and `reason`; newest-first, depth-one, SHA256SUMS-verified)
  -> 400 {error:'dir-required'}    no `dir`, and ZERO filesystem access
  -> 400 {error:'dir-invalid'}     relative / over-long / control character / duplicated
  -> 403 {error:'dir-not-allowed'} not one of this Host's derived roots, decided BEFORE any stat
  -> 404 {error:'dir-unavailable'} the named root is missing, a symlink, not a directory,
                                   or its own check is refused
  -> 500 {error:'versions-failed'} unreadable running version, or a root that exists but
                                   cannot be listed (a permission problem is never shown
                                   as "no archives")
  -> 405 + Allow: GET (empty) for any other method; 401/403 empty from the connection fence;
     200 answers are Cache-Control: no-store.

GET  /api/dsh-model-usage/local-update/metadata          (new in 0.2.11, NON-SCANNING)
  -> 200 { package:'@local/dsh-model-usage', currentVersion, discovery:'explicit',
           localUpdateCheck:boolean, allowedRoots:[{path, origin:'config'|'env'|'workspace'}] }
     reads no directory and lists nothing; an explicit root NARROWS the set to itself.
  -> 405 + Allow: GET; 500 {error:'metadata-failed'}; 401/403 empty from the fence.

GET  /api/dsh-model-usage/local-update/latest            (RETIRED in 0.2.11)
  -> 410 {error:'retired', message} for EVERY method, after the fence, with zero
     filesystem access; the client no longer contains the route string at all. The
     newest strictly-newer verified archive is now the `latest` field of the explicit
     `versions` answer, with the same spec the retained preview produces.
```

The statistics surface (`summary` with `period`/`tz`/`chart`/`page`/`date`/`granularity`,
the 0.2.8 grain contract and the 0.2.4/0.2.5 layout), the authenticated local preview, and
the 0.2.9 remote surface (off by default, one bounded HTTPS GET of one archive, staged +
SHA256-validated) are unchanged. 0.2.11 adds **no new capability**: no new `node:` import
over the 0.2.10 host, no child process, no new outbound call site, no new unauthenticated
route, and it relaxes no trust gate.

## Files

| File | Scope | Needs |
|---|---|---|
| `b0-manifest.test.mjs` | package identity (`@local/dsh-model-usage` 0.2.11, private, engines.dsh, exports/files), the bundle patch row and its 0.2.11 comments (ONE Check, no implicit source, `dir` required, metadata NON-SCANNING, latest 410, no new capability), locale `meta.*` + detail + icon, and the four contract docs (README×2, DETAIL, UPGRADE, LOCAL-UPDATE) including the real refusal statuses 400/400/403/404/500 | always runs |
| `b1-host-route.test.mjs` | summary route registration, auth fence, query validation, unchanged no-chart shape, `chart=1` timeline shape/units, page validation | `dist/index.js` |
| `b2-capture-aggregation.test.mjs` | real `llm/stream` observer at frozen instants; window math vs an independent tz reference; enabledAt gating; unknown counting; ledger compatibility | `dist/index.js` |
| `b3-client-bundle.test.mjs` | wrapped bundle evaluated like the browser ModuleLoader: one factory under the package-name id, `main` key + `sidebar.panellist` order 20, label, owned CSS + idempotence, materialization purity | `dist/client.js` |
| `b4-pack-artifacts.test.mjs` | tarball whitelist (incl. `docs/LOCAL-UPDATE.md`, `docs/UPGRADE.md`, both READMEs), no source/test leakage, privacy scan, no stray archives in `artifacts/v0.2.13/`, **packed host DIFFERS from the packed 0.2.10 host exactly in the discovery area** (`dir-required`, `dir-not-allowed`, `dir-invalid`, `dir-unavailable`, `local-update/metadata`, `retired`/410) while the retained trust/statistics tokens survive verbatim, no new `node:` import and no new outbound call site, packed client.js carries the 0.2.11 markers and none of the removed ones, 0.1.0 … 0.2.10 release archives untouched (external fixtures: skipped with a reason when DSH_MODEL_USAGE_FIXTURE_ROOT is unset) | `./artifacts/v0.2.13/local-dsh-model-usage-0.2.13.tgz` |
| `b5-timeline-chart.test.mjs` | 24→25 bucket pagination, latest-page default, multi-model values, unknown-only null, table independent of chart page, DST 25-hour day, client factory + real slots + chart render, compact labels, grouped exact tooltip, hit-target DOM | `dist/index.js`, `dist/client.js` |
| `b6-local-update.test.mjs` | authenticated POST preview contract (exact `{path}`/`{spec,name,version}`, statuses, no side effects, newer-version/identity checks), ledger unchanged, client preview fetch, controller confirming through mocked `installBundle` with exact identity/requestId/expected, failure mapping | `dist/index.js`, `dist/client.js` |
| `b7-date-history.test.mjs` | optional `date` day/week windows: strict validation, local civil bounds, Monday–Sunday weeks, finished vs clipped windows, dated standard pagination, enabledAt clamp, unknown-only null tokens | `dist/index.js` |
| `b8-layout.test.mjs` | 0.2.5 layout contract held through 0.2.11: one scrolling shell, centred column with a finite max-width, table horizontal scrolling preserved, `@container`/`@media` blocks identical, preserved controls still inside the column — **and the removed `.dshmu-update-latest*` CSS family really gone** | `src/client/index.ts`, `dist/index.js`, `dist/client.js` |
| `b9-latest-local-update.test.mjs` | **0.2.11 retirement:** the retired path stays registered (labelled), answers 410 `{error:'retired',message}` for every method with `no-store` and no `update` key, the fence runs first, the 410 costs zero filesystem access (mode-000 root, missing root), no network/install is reachable, `resolveArtifactRoot` is gone, and the capability moved into `versions` `latest` with preview-parity `spec`; metadata is the non-scanning replacement | `dist/index.js` (+ `dist/client.js` for the marker sweep) |
| `b10-local-update-versions.test.mjs` | 0.2.7 scan kept **with a required `dir`**: seven-route registration incl. metadata, `dir-required` with zero filesystem work, `dir-not-allowed` (403) before any stat, input bounds, symlink/missing (403/404), the exact 200 key set newest-first, non-downgrading rows, truncation bound, kill switch, metadata zero-scan answer | `dist/index.js`, `dist/client.js` |
| `b11-total-granularity.test.mjs` | 0.2.8 surface: granularity total-only + value-strict (400 before ledger read), echoed top-level key, `month-segment`/`week` units, omitted grain reproduces the 0.2.7 total response incl. key order, 24 buckets per page at every grain, full-period table | `dist/index.js` |
| `b12-remote-update.test.mjs` | 0.2.9 remote surface: both routes registered exact, status default-off/effective policy, custom allow-list, disabled preview refuses before body/network and zero `https.get`, archive-link-only address policy, staging + `file:` spec + pin `422 digest-mismatch` | `dist/index.js` |
| `b13-remote-default-off.test.mjs` | 0.2.9 red line, unchanged in 0.2.11: the packed host makes **zero outbound calls** under absent/false/truthy-string/numeric configs and under either `localUpdateCheck` value; only `remoteUpdateEnabled: true` flips the status surface | `dist/index.js` |
| `b14-source-manager-dialogs.test.mjs` | the 0.2.10 dialog contract 0.2.11 inherits: the single bounded storage key + envelope + 20/4096/2048 bounds, refuse-and-count, the source-manager DOM surface, footer ORDER (sources then Check last), the run block markers, the install/rollback sub-dialog layers with `inert`, the retired 0.2.9 folded area, **the 0.2.11 five-route vocabulary with no `local-update/latest`**, zh/en label symmetry incl. the 0.2.11 keys and the retired ones staying deleted | `dist/client.js` |
| `b15-explicit-single-check.test.mjs` | **0.2.11 shipped client contract:** no trace of the latest channel (route string, `LATEST_ENDPOINT`, markers, labels, `reload`, `listing`); exactly one check action (+ the install cancel); versions is only ever `GET versions?dir=<value>` and an unusable value costs zero requests; metadata is a body-less query-free GET whose roots are capped, origin-labelled suggestions; a metadata failure degrades to unknown with no hidden scan; the store's key/envelope/limits and refuse-and-count; classification `dir \| archive \| remote`; the run walks only saved rows, capped at 20 and de-duplicated; materialization does no fetch and no storage read/write; the build stamp | `dist/client.js` |
| `b16-host-explicit-discovery.test.mjs` | **0.2.11 shipped host contract:** `metadata.allowedRoots` ≡ the set `?dir=` accepts (and nothing else), an explicit root narrows the list to itself with the right origin label, every refusal happens before the filesystem (mode-000 root keeps 400/200, a child path is 403, a missing configured root is 404, an existing-but-unlistable root is 500), the shared kill switch reported by both routes, the listing shape (depth-one, checksum-verified, newest-first, honest `truncated`, `no-store`), GET-only + fence, and the packed host carrying no new capability | `dist/index.js` |
| `b17-host-capability-audit.test.mjs` | **static host capability audit of the shipped `dist/index.js`: (A) no new module import, no child process, no extra outbound call site, only the seven known routes, every one still behind the connection fence; (B) no hidden scan — the implicit root picker is gone, the metadata handler touches no directory, the retired handler only answers 410, and every remaining `readdir` sits behind the `dir` gate; (C) the preview and remote handlers are byte-equal to the packed 0.2.10 modulo comments (needs `DSH_MODEL_USAGE_FIXTURE_ROOT`, skips with a reason without it) | `dist/index.js` (+ packed 0.2.10 fixture) |

`helpers.mjs` provides the fakes (temp `DSH_HOME`, fresh host module instance, request/
response shims, the client-bundle sandbox, the independent time-zone reference), and
`artifacts-paths.mjs` pins the artifact destinations plus every predecessor archive path
and SHA256SUMS hash.

## Rules these files obey

- **Missing inputs produce explicit skips, never silent passes.** A test that needs
  `dist/client.js` says so when it is absent.
- **No live operations.** Nothing starts a DSH server, loads the running Web page, touches
  `$DSH_HOME/profiles/*` of the real profile, installs a bundle or restarts a service. Everything runs
  in-process against fakes and mocks.
- **Predecessors are read-only fixtures.** The 0.1.0 … 0.2.10 archives (and their source
  trees) are hash-checked before and after, never rewritten; each published
  `SHA256SUMS.txt` stays exactly as archived. Only `artifacts/v0.2.16/` is written (the 0.2.13,
  0.2.14 and 0.2.15 archives belong to other trees and are never written here), and
  only by `node scripts/build.mjs --pack`.
- **Scratch stays inside the package**: every temp `DSH_HOME`, unpack dir and `TMPDIR`
  lives under `./.cache/assembly/tmp` (inside this repository).
- The host/src conventions verified against the installed DSH: host is a cordis function
  plugin (`name` / `inject=['webServer','connection']` / `apply`) authenticating through
  the carrier's admission (`auth: 'required'` + the admitted owner peer, the shipped open-in-app pattern; `requestRejection` was removed in 0.2.2-rc.3); the client is a
  `window.__ModuleLoader__.load({ id: <package name>, factory(require) })` decoration using
  the `main` (keyed) and `sidebar.panellist` (list) slots and `<style data-plugin-css=…>`
  owned styles, with `react` from the baseline module table.
- The X-axis label contract (width-driven sampling, terminal tick kept, no overlapping
  text, decimation touching nothing but printed labels) is exercised in
  `test/client/check.mjs` — the UI owner's 121-check behavioural harness, run by
  `npm run test:client`.
