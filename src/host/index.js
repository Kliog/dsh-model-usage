/**
 * Source: 0.2.8 host contract (month-segment / week grain) + 0.2.9 remote source.
 * DSH model-usage Host plugin — 0.2.11 host source (single-file host plugin).
 *
 * 0.2.11 makes local version discovery EXPLICIT-ONLY. Nothing in this file scans a
 * directory any more because a request happened to arrive: the root a listing walks
 * must be named by that request, and the named directory must be exactly one of the
 * host's own artifact roots (row config, deployment env, or the derived default
 * harness workspace `artifacts` directory). The consequences, and the whole of the
 * host change:
 * - `GET local-update/versions` now REQUIRES `?dir=<absolute host directory>`. With
 *   no `dir`, with a second `dir`, or with a `dir` the host did not derive, the
 *   request is refused (400 `dir-required` / 400 `dir-invalid` / 403
 *   `dir-not-allowed`) and no filesystem call is made at all: there is no
 *   "otherwise use the default root" path, and no path a request can name that the
 *   host did not derive first.
 * - `GET local-update/latest` is RETIRED: it answers 410 `{ error: 'retired' }` for
 *   every method, after the connection fence, with zero filesystem access. The
 *   newest strictly-newer verified archive is now the `latest` field of the explicit
 *   `versions` listing, so retirement adds no capability and removes one implicit
 *   scan. `resolveArtifactRoot` — the 0.2.6…0.2.10 "pick the first candidate root
 *   that exists" helper — is gone from the file, so no code path can select a root
 *   on a request's behalf.
 * - `GET local-update/metadata` is NEW and answers the current-version context a page
 *   needs WITHOUT scanning: `currentVersion` plus the host's own `allowedRoots`, the
 *   exact directory list `?dir=` will accept. It lstats nothing and reads no artifact;
 *   the only file it may read is the bounded XDG `user-dirs.dirs` line that derives
 *   where the default workspace lives, which is a host fact, never a request input.
 * - What is deliberately UNCHANGED: the archive identity rules (`v<semver>/
 *   local-dsh-model-usage-<same semver>.tgz`, real non-symlink directory and regular
 *   file, `SHA256SUMS.txt` digest match, full preview validation, same-package and
 *   not-newer refusals), every scan bound and the `truncated` flag, the non-following
 *   root check, the exact-path `POST local-update/preview`, both remote routes and all
 *   of their gates (https-only, host allow-list, GitHub release-asset form, redirect
 *   and address guards, size and time bounds, private staging, SHA256 comparison,
 *   `remoteUpdateEnabled` default off), the `localUpdateCheck` kill switch, the ledger,
 *   and the summary route. 0.2.11 relaxes nothing and opens nothing new to the network.
 *
 * 0.2.10 was a CLIENT-ONLY release: its host file was the 0.2.9 host with its version
 * stamp only. The preview trust gates (route table, https/allow-list/size/redirect
 * bounds, staging + SHA256 comparison, localUpdateCheck, no-install-on-read) and the
 * version discovery (local-update/versions scan, local-update/latest) were UNCHANGED,
 * and 0.2.10 added no route, no response field and no relaxation.
 *
 * 0.2.9 adds the remote half of the update dialog on the Host side: two new
 * authenticated routes (POST `/remote-update/preview`, GET `/remote-update/status`)
 * that turn one operator-enabled https archive address into the same
 * `{ spec, name, version }` confirmation the local preview already returns, with
 * the archive downloaded into this plugin's own staging directory and validated
 * by the unchanged local rules. Everything else — the ledger, the summary route
 * and its grain handling, and all three local-update routes — is exactly the
 * 0.2.8 behavior, byte for byte.
 *
 * 0.2.8 adds chart grain selection to the read side only: `period=total` accepts
 * an optional `granularity=month|week|day` for its chart timeline, `timeline.unit`
 * gains `week` and `month-segment`, and `period=month` charts the four within-month
 * segments (days 1–7 / 8–14 / 15–21 / 22–month-end) instead of up to 31 days.
 * Nothing else moves: the ledger, the four period windows, the optional `date`
 * history anchor, every `totals`/`rows` figure, `pageSize`, and the three
 * local-update routes are exactly the 0.2.7 behavior.
 *
 * Counts DeepSeek Harness model calls made after this plugin is enabled,
 * locally only, with no network traffic and no session reads:
 * - Capture: an innermost, global listener on the `llm/stream` waterfall —
 *   the seam around every actual streaming model call (one dispatch equals
 *   one real provider request; loop retries arrive as their own dispatches).
 * - Content: per request only the instant, provider route, model id, status,
 *   and token counters. Never prompts, reasoning, responses, or credentials.
 * - Storage: an append-only JSONL ledger plus a `state.json` under
 *   `<DSH_HOME>/model-usage/` (override with `config.dataDir`); it survives
 *   restarts. Tests pass their own temporary directory.
 * - Read: one read-only, authenticated GET summary route, four authenticated
 *   local-update routes and two authenticated remote-update routes on the
 *   browser HTTP carrier: the POST preview of a caller-named archive, the GET
 *   version listing of ONE explicitly named host artifact root, the GET
 *   non-scanning current-version metadata, and the 0.2.11-retired
 *   newest-artifact path, which now refuses without touching the filesystem;
 *   plus the remote preview POST and its read-only capability GET.
 *   Every exact route sits in
 *   front of the `/api` prefix bridge, so each enforces the connection trust
 *   fence itself via `connection.requestRejection` (Host/Origin fence + browser
 *   auth) before answering — the shipped open-in-app route follows the same
 *   pattern. 0.2.11 scans nothing by default: a listing answers only for a
 *   `dir` the caller supplied explicitly AND that matches a root this host
 *   derived for itself (row config, deployment env, or the official harness
 *   workspace `artifacts` directory), the walk stays depth-one and shape-governed,
 *   checksum-verified and read-only, and nothing is ever installed or written.
 *   Network: the capture path, the ledger, the summary route and all local-update
 *   routes make no request of any kind. The remote preview is a
 *   separate facility that is OFF until the operator writes
 *   `remoteUpdateEnabled: true` on this plugin's row; enabled, it performs
 *   exactly one bounded, read-only HTTPS GET of one `.tgz` archive, only in
 *   answer to that route, and installs nothing.
 *
 * Contract for the page and the build scripts (0.2.2 keys stay unchanged):
 *   GET /api/dsh-model-usage/summary?period=total|month|week|day&tz=<IANA>
 *     [&date=YYYY-MM-DD]
 *     -> 200 JSON { period, tz, enabledAt, generatedAt, totals, rows }
 *     `date` is an optional local-calendar anchor for period=day|week only:
 *     day = that local day [00:00, next 00:00), week = the Monday..Sunday
 *     week containing that date. A finished window is returned whole; the
 *     current window is clipped at the request reference instant; a date
 *     after the local today is rejected. With `date`, the body additionally
 *     carries { date, windowStart, windowEnd, clipped }. Chart pagination is
 *     unchanged: 24 points per page, omitted page = latest, explicit page
 *     clamps (a 25-hour DST day spans 24 + 1 points across two pages, as the
 *     live day already does).
 *     totals = { requests, unknownRequests, uncachedInputTokens,
 *                cacheReadTokens, cacheWriteTokens, outputTokens, totalTokens }
 *     rows[i] = totals fields + { provider, model }
 *   Optional chart (only `chart=1` adds the key; `chart=0`/absent keeps the
 *   original JSON byte-for-byte, plus the `granularity` echo when requested):
 *     …&chart=1[&page=N][&granularity=month|week|day]
 *     timeline = { unit: 'month'|'week'|'day'|'month-segment'|'hour', page,
 *                  pageCount, pageSize: 24, points: [{ start, values:
 *                  [{ provider, model, totalTokens: number|null, requests,
 *                    unknownRequests }] }] }
 *     One grain per period, and the grain only ever changes how the same
 *     selected window is cut into points:
 *       total -> `month` (default, 0.2.7), or `week` (Monday..Sunday buckets)
 *                or `day`, chosen by the optional `granularity`;
 *       month -> `month-segment`: the four within-month segments days 1–7,
 *                8–14, 15–21 and 22..month-end, so one month is at most 4
 *                points instead of up to 31;
 *       week  -> `day` (a 7-day window is at most 7 points);
 *       day   -> `hour` (unchanged, real elapsed hours).
 *     `granularity` is accepted with `period=total` only — an unknown token, an
 *     empty value, or a grain paired with day|week|month is a 400 raised before
 *     the ledger is read — and it is echoed as a top-level `granularity` key
 *     right after `period` whenever the caller supplied one (never inside
 *     `timeline`, whose key set is unchanged). Omitting it leaves the 0.2.7
 *     body byte-for-byte. `page` is 1-based, defaults to the latest page, and an
 *     out-of-range positive page clamps to the latest page; `pageSize` stays 24
 *     for every grain. totals/rows stay full-period and are independent of
 *     grain and page.
 *   Errors: 400 bad period/tz/date/granularity/instant/chart/page (date outside
 *   day|week, malformed, or in the future; a grain with a period other than
 *   total), 405 non-GET, 401/403 unauthenticated.
 *
 *   POST /api/dsh-model-usage/local-update/preview
 *     Request: application/json, exactly { path: "<absolute host path ending .tgz>" };
 *     body <= 4 KiB, path <= 4,096 chars, regular file <= 16 MiB. The path is accepted
 *     only where `?dir=` could have listed it: `<allowed root>/v<semver>/`
 *     `local-dsh-model-usage-<same semver>.tgz`, with that version directory's own
 *     `SHA256SUMS.txt` recording a matching digest. A `.tar.gz` spelling passes the
 *     syntax gate and is then refused by that layout rule; so is a `.tgz` anywhere else.
 *     -> 200 JSON { spec, name, version }
 *     Errors: 400 invalid request/path/archive, 403 path-not-allowed (outside an allowed
 *     root, or not in the version-directory layout), 404 dir-unavailable / not-found,
 *     405 non-POST, 413 too large, 415 non-JSON, 422 sums-missing / digest-mismatch,
 *     422 wrong package/version/bundle/not-newer, 401/403 unauthenticated.
 *     A 400/403/404 refusal costs no archive read; a 422 sums/digest answer is computed
 *     from the archive bytes, because comparing a digest means hashing them. Nothing here
 *     installs, extracts or writes; the manifest is read from the gzip/tar stream alone.
 *
 *   GET /api/dsh-model-usage/local-update/latest
 *     RETIRED in 0.2.11. Every method is answered 410 JSON { error: 'retired',
 *     message } after the connection fence, and the handler reads nothing: no
 *     directory is named, listed, opened or stat'ed on this path, so the route
 *     cannot be an implicit scan any more. The newest strictly-newer verified
 *     archive is the `latest` field of the explicit `versions` listing below,
 *     and 0.2.6…0.2.10 clients are replaced by the same bundle, so no caller
 *     keeps a default-scan path.
 *
 *   GET /api/dsh-model-usage/local-update/metadata
 *     Request: no body, no parameters. 0.2.11. The current-version context a page
 *     needs when nothing has been checked yet, produced with NO artifact-directory
 *     access at all: no `readdir`, no `lstat` of a root or an archive, no read of a
 *     tarball, no network, no child process, no install. The running version is the
 *     one read once from this package's own manifest at activation; the root list is
 *     the same host-side derivation 0.2.10 used to choose a root (row config, then
 *     deployment env, then the official harness workspace layout), returned as data
 *     instead of being walked.
 *     -> 200 JSON { package: '@local/dsh-model-usage', currentVersion,
 *                   discovery: 'explicit', localUpdateCheck: boolean,
 *                   allowedRoots: [{ path, origin }] }
 *     `discovery` is the fixed capability marker `'explicit'`: a listing needs an
 *     explicit `dir`, there is no default scan. `localUpdateCheck` echoes the
 *     effective kill switch (false only when the row config says false).
 *     `allowedRoots` is the exact, ordered, de-duplicated set `?dir=` accepts, each
 *     entry labelled `origin` = 'config' | 'env' | 'workspace'; paths are
 *     host-derived, may or may not exist, and are never taken from a request.
 *     Errors: 405 non-GET (empty, `Allow: GET`), 500 { error: 'metadata-failed',
 *     message } when this package's own version is unreadable, 401/403
 *     unauthenticated.
 *
 *   GET /api/dsh-model-usage/local-update/versions?dir=<absolute host directory>
 *     Request: no body. `dir` is REQUIRED and must be supplied explicitly by the
 *     caller: exactly one `dir` query parameter, an absolute path, <= 4,096 chars,
 *     no control characters. There is no default and no fall-back: an absent `dir` is
 *     a 400, never a scan of some directory the caller did not name.
 *     -> 200 JSON { source: { kind: 'local', path: string | null },
 *                   currentVersion, latest: { path, spec, name, version } | null,
 *                   versions: [{ path, spec, name, version }],
 *                   truncated, reason: string | null }
 *     Errors, all bodies exactly { error, message } with no echoed path:
 *     400 { error: 'dir-required' } no `dir` at all (the 0.2.10 implicit call);
 *     400 { error: 'dir-invalid' } several `dir`s, an empty or relative one, one over
 *     the length bound, or one carrying control characters;
 *     403 { error: 'dir-not-allowed' } a directory the host did not derive as one of
 *     its own artifact roots — the allow-list answer costs no filesystem call, so a
 *     refusal never reveals whether the named path exists;
 *     404 { error: 'dir-unavailable' } a permitted directory that is missing, is a
 *     symlink, is not a directory, or cannot be listed;
 *     500 { error: 'versions-failed', message } for an internal failure only (this
 *     package's own version unreadable, or a listing bound tripped mid-read);
 *     405 non-GET (empty, `Allow: GET`), 401/403 unauthenticated.
 *     The whole update-source list of that one named directory, newest-first: every
 *     archive that passes the same bounded checksum + identity validation the
 *     0.2.10 newest-artifact check required, including versions older than or equal
 *     to the running one. `latest` is the highest entry strictly newer than
 *     `currentVersion`, or null — the exact archive the retired `latest` route used to
 *     name, computed from the listing this request already verified, so retirement
 *     costs no second walk. `versions` and `latest` are informational: an entry is a
 *     file the Host verified, not an offer — the preview route still refuses anything
 *     not strictly newer, so this route adds no downgrade path. Switching to another
 *     release, older or newer, is the official `dsh plugin remove` + `add` sequence
 *     performed by the operator.
 *     `source.kind` is always `'local'` and `source.path` is the permitted directory
 *     this list came from, or `null` when nothing was walked. `reason` is null for a
 *     real listing and `'disabled'` when the `localUpdateCheck` kill switch is off —
 *     then, and only then, `versions` is empty, `latest` is null and `truncated` is
 *     false without any filesystem access at all.
 *     `truncated` is true when a scan bound stopped the listing early, so the page can
 *     say the list may be incomplete instead of implying it is whole.
 *     The walk itself is the unchanged 0.2.7 shape, never a tree search: depth-one
 *     `readdir` of the named directory, then depth-one of each `v<strict SemVer>`
 *     subdirectory, and only `<dir>/v<semver>/local-dsh-model-usage-<same semver>.tgz`
 *     regular non-symlink files with that directory's own `SHA256SUMS.txt` entry
 *     matching the file's SHA256 and the archive identity passing full preview
 *     validation; anything else is skipped and logged. Hard bounds: 512 entries per
 *     listing, 64 version directories, 128 candidates, 128 validations, 96 MiB of
 *     archive reads. Read-only: no writes, no child processes, no network, no install.
 *
 *   POST /api/dsh-model-usage/remote-update/preview
 *     Request: application/json, exactly { url: "<https .tgz/.tar.gz address>" };
 *     body <= 4 KiB, url <= 2,048 chars. Never a path, a git spec or a package
 *     name: those are refused, and no local route ever accepts a URL.
 *     -> 200 JSON { spec, name, version, source, archive }
 *       spec   = "file:" + the absolute path of the archive THIS host staged and
 *                validated — the only value the page may hand to the official
 *                `pluginManager.installBundle`; the page never assembles it.
 *       name   = '@local/dsh-model-usage', version = strict SemVer, strictly
 *                newer than the running copy (same four rules as local preview).
 *       source = { kind: 'remote', host, path } with the initial URL's host and
 *                pathname only; a query string or fragment is never echoed.
 *       archive= { filename, bytes, sha256, reused } — the digest is computed
 *                here for display and comparison. It is not a signature and
 *                proves no publisher identity.
 *     Address policy: https only, default port only, no access information in
 *     the URL, no IP literal, no local-only name suffix. The host must be in
 *     `remoteUpdateAllowedHosts` (default github.com, objects.githubusercontent.com);
 *     github.com is accepted only in the exact
 *     `/owner/repo/releases/download/<tag>/<asset>.tgz` form, so a
 *     repository home page, a `/releases` page, a tag page or a source archive
 *     is refused with `unsupported-form` instead of being guessed at. Redirects
 *     are followed at most 3 times and every hop re-validated. Every address a
 *     name resolves to is checked at connect time (private, link-local,
 *     metadata, CGNAT, unique-local, multicast and reserved ranges refused), and
 *     a configured proxy is refused rather than bypassed.
 *     Bounds: one archive, <= 16 MiB compressed and <= 32 MiB expanded, one
 *     request at a time, 15 s default deadline (<= 60 s). Written to
 *     `<dataDir>/remote` (mode 700) as `local-dsh-model-usage-<version>-<sha256>.tgz`
 *     through a private temporary file; staged archives are never auto-deleted,
 *     because the profile dependency the official install records points at them
 *     (only this plugin's own `.part-*.tmp` files older than 30 minutes are
 *     removed). Nothing is extracted or executed; no child process; the plugin
 *     never installs, never enables a build script, and never restarts anything.
 *     Errors: 400 invalid-request/invalid-url/unsupported-form/address-blocked,
 *     404 remote-not-found, 405 non-POST (empty, `Allow: POST`), 409 busy,
 *     413 too-large, 415 non-JSON, 422 invalid-archive/wrong-package/
 *     invalid-version/not-bundle/not-newer/digest-mismatch, 500 remote-failed,
 *     502 remote-unreachable/proxy-unsupported, 503 remote-disabled/
 *     staging-unavailable, 401/403 unauthenticated. Every body is
 *     { error, message } with a fixed sentence: no echoed URL, no upstream text.
 *
 *   GET /api/dsh-model-usage/remote-update/status
 *     Request: no body, no parameters. Read-only and network-free: it reports
 *     what the remote preview would accept, nothing more.
 *     -> 200 JSON { enabled, reason, hosts, maxBytes, timeoutMs }
 *     `reason` is 'disabled', 'no-hosts', 'proxy-unsupported' or null.
 *     Errors: 405 non-GET (empty, `Allow: GET`), 401/403 unauthenticated.
 *
 * Plugin form: pure ESM JavaScript, dependency-free (Node builtins only),
 * entry `src/host/index.js`; exports `name`, `inject`, `apply`. No `Config`
 * schema is exported: the Loader passes the row config through unchanged, and
 * `apply` reads the optional `dataDir` string defensively.
 *
 * @module usage-host
 */

import { constants as fsConstants } from 'node:fs'
import { lstat, mkdir, open, readFile, readdir, rename, rm, chmod } from 'node:fs/promises'
import { createHash, randomBytes } from 'node:crypto'
import { promises as dns } from 'node:dns'
import https from 'node:https'
import { isIP } from 'node:net'
import { homedir } from 'node:os'
import { dirname, isAbsolute, join, relative, resolve, sep } from 'node:path'
import { promisify } from 'node:util'
import { gunzip } from 'node:zlib'

/** Cordis plugin name used by Loader diagnostics. */
export const name = 'model-usage'

/** Services this plugin joins; the route needs the carrier and the fence. */
export const inject = ['webServer', 'connection']

/** Exact route paths served by this plugin. */
export const SUMMARY_PATH = '/api/dsh-model-usage/summary'
export const LOCAL_UPDATE_PREVIEW_PATH = '/api/dsh-model-usage/local-update/preview'
/** 0.2.11: retired. Served only to answer 410 `{ error: 'retired' }`. */
export const LOCAL_UPDATE_LATEST_PATH = '/api/dsh-model-usage/local-update/latest'
export const LOCAL_UPDATE_VERSIONS_PATH = '/api/dsh-model-usage/local-update/versions'
export const LOCAL_UPDATE_METADATA_PATH = '/api/dsh-model-usage/local-update/metadata'

/**
 * The only query parameter `local-update/versions` reads in 0.2.11: the artifact
 * directory to list. It must be supplied explicitly, and it is never a default —
 * with no `dir` the route refuses (400 `dir-required`) without touching the
 * filesystem. Every other parameter, including `root`, `path` and `package`, is
 * ignored, exactly as in 0.2.10.
 */
export const LOCAL_UPDATE_DIR_PARAM = 'dir'

/** Fixed capability marker of 0.2.11 discovery: listings need an explicit `dir`. */
export const LOCAL_UPDATE_DISCOVERY = 'explicit'

/** `reason` value of an empty listing produced by the kill switch, never a scan. */
export const LOCAL_UPDATE_REASON_DISABLED = 'disabled'

/**
 * `origin` labels of `metadata.allowedRoots`: which host fact placed a directory on
 * the list. `'config'` is the row-config key, `'env'` the deployment variable, and
 * `'workspace'` the derived official harness workspace `artifacts` directory (the
 * XDG Documents spelling, the home-relative spellings, and the working-directory
 * ancestors). No origin is ever derived from a request.
 */
export const ARTIFACT_ORIGIN_CONFIG = 'config'
export const ARTIFACT_ORIGIN_ENV = 'env'
export const ARTIFACT_ORIGIN_WORKSPACE = 'workspace'

/**
 * Stable refusal codes of the explicit listing route. Bodies are exactly
 * `{ error, message }` with fixed sentences: a refusal never echoes the requested
 * path and never carries a filesystem detail, so `dir-not-allowed` costs no
 * filesystem call and cannot be used to probe whether a path exists.
 */
export const LOCAL_UPDATE_ERROR_DIR_REQUIRED = 'dir-required'
export const LOCAL_UPDATE_ERROR_DIR_INVALID = 'dir-invalid'
export const LOCAL_UPDATE_ERROR_DIR_NOT_ALLOWED = 'dir-not-allowed'
export const LOCAL_UPDATE_ERROR_DIR_UNAVAILABLE = 'dir-unavailable'
export const LOCAL_UPDATE_ERROR_VERSIONS_FAILED = 'versions-failed'
export const LOCAL_UPDATE_ERROR_METADATA_FAILED = 'metadata-failed'
/**
 * Direct-preview boundary codes (this candidate). `path-not-allowed` says the named
 * archive is not one this host could ever have listed; `sums-missing` says the version
 * directory carries no usable `SHA256SUMS.txt`. `digest-mismatch` and
 * `dir-unavailable` are the existing codes reused at the same meaning.
 */
export const LOCAL_UPDATE_ERROR_PATH_NOT_ALLOWED = 'path-not-allowed'
export const LOCAL_UPDATE_ERROR_SUMS_MISSING = 'sums-missing'
export const LOCAL_UPDATE_ERROR_RETIRED = 'retired'

/**
 * Deployment knob for local update discovery: the absolute host directory holding
 * `v<semver>/local-dsh-model-usage-<semver>.tgz` archives. Read from the raw row
 * config (`config.localUpdateArtifactRoot`) and from this environment variable
 * only — never from a request, query string or body. In 0.2.11 it does not select
 * a directory to scan: it names the ONE directory a request may then ask about
 * explicitly, and it can only narrow that set, never widen it.
 */
export const ARTIFACT_ROOT_ENV = 'DSH_MODEL_USAGE_ARTIFACT_ROOT'

/** Same root as a row-config key; must be an absolute path when present. */
export const ARTIFACT_ROOT_CONFIG_KEY = 'localUpdateArtifactRoot'

/**
 * Boolean kill switch for the local artifact listing (default enabled). Off, the
 * listing answers an empty result with `reason: 'disabled'` and the metadata route
 * reports `localUpdateCheck: false`; in 0.2.11 nothing scans on its own, so this
 * switch is the operator's belt-and-braces stop, not the only brake.
 */
export const LATEST_CHECK_CONFIG_KEY = 'localUpdateCheck'

/**
 * The one local-update source kind this plugin answers with. A version listing is
 * always produced from one permitted host-side root, so `kind` is `'local'`; in
 * 0.2.11 `path` is `null` exactly when no walk happened — the kill switch case —
 * because a permitted-but-unusable `dir` is now a 404, not an empty 200.
 */
export const UPDATE_SOURCE_KIND = 'local'

/** Package identity a local update archive must carry. */
export const LOCAL_UPDATE_PACKAGE = '@local/dsh-model-usage'

/** Exact route paths for the remote update source (0.2.9, unchanged in 0.2.10). */
export const REMOTE_UPDATE_PREVIEW_PATH = '/api/dsh-model-usage/remote-update/preview'
export const REMOTE_UPDATE_STATUS_PATH = '/api/dsh-model-usage/remote-update/status'

/** The source kind the remote preview answers with; the local routes keep `'local'`. */
export const REMOTE_UPDATE_SOURCE_KIND = 'remote'

/** Staging directory for a verified remote archive, below this plugin's data directory. */
export const REMOTE_STAGING_DIR_NAME = 'remote'

/**
 * Row-config keys for the remote source. All are read defensively from the raw
 * row config — never from a request, query string or body. The remote surface is
 * off until the operator writes `remoteUpdateEnabled: true` on this plugin's row.
 */
export const REMOTE_ENABLED_CONFIG_KEY = 'remoteUpdateEnabled'
export const REMOTE_HOSTS_CONFIG_KEY = 'remoteUpdateAllowedHosts'
export const REMOTE_BYTES_CONFIG_KEY = 'remoteUpdateMaxBytes'
export const REMOTE_TIMEOUT_CONFIG_KEY = 'remoteUpdateTimeoutMs'
export const REMOTE_PINS_CONFIG_KEY = 'remoteUpdatePins'

/**
 * The hosts a remote archive may be fetched from when the operator configured no
 * list of their own. `github.com` is accepted only in its exact release-asset
 * download form; `objects.githubusercontent.com` is GitHub's release asset store,
 * which the first host redirects to.
 */
export const REMOTE_DEFAULT_HOSTS = ['github.com', 'objects.githubusercontent.com']

/** Bounds for one remote request. A fetch never exceeds any of them. */
export const REMOTE_URL_LIMIT = 2048
export const REMOTE_MAX_REDIRECTS = 3
export const REMOTE_MAX_BYTES_CEILING = 16 * 1024 * 1024
export const REMOTE_TIMEOUT_CEILING_MS = 60000
export const REMOTE_CONNECT_TIMEOUT_MS = 15000
export const REMOTE_TEMP_STALE_MS = 30 * 60 * 1000
export const REMOTE_TEMP_SCAN_LIMIT = 2000

/** The one path shape `github.com` is trusted for: a release asset download. */
const GITHUB_RELEASE_ASSET = /^\/[A-Za-z0-9._-]{1,100}\/[A-Za-z0-9._-]{1,100}\/releases\/download\/[^\s/]{1,200}\/[^\s/]{1,200}$/
/** A GitHub path that names a repository or a page rather than one asset. */
const GITHUB_PAGE_SHAPE = /^\/[A-Za-z0-9._-]{1,100}\/[A-Za-z0-9._-]{1,100}(?:\/(?:releases|archive)(?:\/|$)|$)/
/** An archive file name tail. */
const TARBALL_NAME = /\.(?:tgz|tar\.gz)$/i
/** Host suffixes that point at name services this plugin will not resolve. */
const LOCAL_ONLY_HOST_SUFFIXES = ['.local', '.internal', '.localhost', '.localdomain', '.home.arpa', '.intranet', '.lan']
/** Environment variables whose presence means traffic must go through a proxy we do not implement. */
const PROXY_ENV_KEYS = ['HTTPS_PROXY', 'https_proxy', 'ALL_PROXY', 'all_proxy']

/** Bounds for the preview body and the archive reader. */
const PREVIEW_BODY_LIMIT = 4 * 1024
const PREVIEW_PATH_LIMIT = 4096
const PREVIEW_ARCHIVE_LIMIT = 16 * 1024 * 1024
const PREVIEW_TAR_LIMIT = 32 * 1024 * 1024
const PREVIEW_MANIFEST_LIMIT = 256 * 1024
const TAR_BLOCK = 512
const TAR_MANIFEST = 'package/package.json'
const TAR_MAX_ENTRIES = 20000

/** Strict SemVer 2.0.0, used only to require a real upgrade. */
const SEMVER_PATTERN = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-((?:0|[1-9]\d*|[A-Za-z-][0-9A-Za-z-]*)(?:\.(?:0|[1-9]\d*|[A-Za-z-][0-9A-Za-z-]*))*))?(?:\+[0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*)?$/

const gunzipAsync = promisify(gunzip)

/**
 * Resolve the default ledger directory: the DeepSeek Harness home (same
 * precedence as the harness itself: `$DSH_HOME` when non-blank, else
 * `~/.dsh`) plus this plugin's directory, mirroring the shipped
 * `<dshHome>/<plugin-dir>` layout.
 * @param {Record<string, string | undefined>} env
 * @returns {string}
 */
export function defaultDataDir(env = process.env) {
  const fromEnv = env.DSH_HOME
  const home = fromEnv !== undefined && fromEnv.trim().length > 0 ? fromEnv : join(homedir(), '.dsh')
  return join(home, 'model-usage')
}

// ---------------------------------------------------------------------------
// Time-zone calendar math (natural day / Monday week / month boundaries)
// ---------------------------------------------------------------------------

/** Query periods accepted by the summary route. */
export const PERIODS = /** @type {const} */ (['total', 'month', 'week', 'day'])

const MS_PER_HOUR = 3600000
/** Search half-window for civil-instant conversion; every real UTC offset stays far inside it. */
const SEARCH_SLOP_MS = 15 * MS_PER_HOUR

/**
 * Validate an IANA time-zone name the way `Intl` does.
 * @param {string} timeZone - candidate IANA time-zone identifier.
 * @returns {boolean} true when `Intl.DateTimeFormat` accepts the identifier.
 */
export function isValidTimeZone(timeZone) {
  if (typeof timeZone !== 'string' || timeZone.length === 0) return false
  try {
    // A formatter with a fixed shape keeps the cache small and rejects zones
    // Intl does not know without touching host-local settings.
    new Intl.DateTimeFormat('en-US', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' })
    return true
  } catch {
    return false
  }
}

/**
 * The host process's own IANA zone, used only when a request omits `tz`.
 * @returns {string} IANA zone of the host clock, or 'UTC' when unresolvable.
 */
export function hostTimeZone() {
  try {
    const resolved = new Intl.DateTimeFormat().resolvedOptions().timeZone
    return typeof resolved === 'string' && resolved.length > 0 ? resolved : 'UTC'
  } catch {
    return 'UTC'
  }
}

/** @typedef {{year: number, month: number, day: number}} CivilDate */

/**
 * Cached `formatToParts` reader for one zone.
 * @param {string} timeZone
 * @returns {(instant: number) => CivilDate} civil date of an epoch instant.
 */
function civilReader(timeZone) {
  const format = new Intl.DateTimeFormat('en-US', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hourCycle: 'h23',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  })
  return (instant) => {
    const parts = format.formatToParts(new Date(instant))
    const values = {}
    for (const part of parts) {
      if (part.type !== 'literal') values[part.type] = part.value
    }
    // `year` may carry an era prefix for far-past dates; Number() strips it.
    return {
      year: Number(values.year),
      month: Number(values.month),
      day: Number(values.day),
    }
  }
}

const civilReaders = new Map()

/**
 * Civil-date reader for one zone, memoized.
 * @param {string} timeZone
 */
function civilOf(timeZone) {
  let reader = civilReaders.get(timeZone)
  if (reader === undefined) {
    reader = civilReader(timeZone)
    civilReaders.set(timeZone, reader)
  }
  return reader
}

/**
 * Lexicographic civil-date comparison.
 * @param {CivilDate} a
 * @param {CivilDate} b
 * @returns {number} negative when a < b, 0 when equal, positive when a > b.
 */
function compareCivil(a, b) {
  if (a.year !== b.year) return a.year - b.year
  if (a.month !== b.month) return a.month - b.month
  return a.day - b.day
}

/**
 * Convert a civil calendar date in a zone to the first epoch instant whose
 * civil date equals it. `Intl` civil seconds are monotone non-decreasing in
 * the instant, so a lower-bound binary search finds the day's start even when
 * a transition repeats or skips wall-clock hours around midnight.
 * @param {number} year - full year.
 * @param {number} month - 1-based month.
 * @param {number} day - 1-based day of month.
 * @param {string} timeZone
 * @returns {number} epoch milliseconds of local midnight for that civil date.
 */
export function civilDateToInstant(year, month, day, timeZone) {
  const read = civilOf(timeZone)
  const target = { year, month, day }
  const guess = Date.UTC(year, month - 1, day)
  let low = guess - SEARCH_SLOP_MS
  let high = guess + SEARCH_SLOP_MS
  while (high - low > 1) {
    const mid = Math.floor((low + high) / 2)
    if (compareCivil(read(mid), target) >= 0) high = mid
    else low = mid
  }
  return high
}

/**
 * The civil calendar date one instant falls on in a zone.
 * @param {number} instant - epoch milliseconds.
 * @param {string} timeZone
 * @returns {CivilDate}
 */
export function civilDateOf(instant, timeZone) {
  return civilOf(timeZone)(instant)
}

/**
 * Day of week of a civil date; Monday is 0.
 * @param {CivilDate} date
 * @returns {number} 0=Monday .. 6=Sunday.
 */
export function daysSinceMonday(date) {
  const utcWeekday = new Date(Date.UTC(date.year, date.month - 1, date.day)).getUTCDay()
  return (utcWeekday + 6) % 7
}

/**
 * Shift a civil date by whole days using calendar arithmetic on the date
 * itself (not elapsed-time arithmetic), so offsets and DST never skew it.
 * @param {CivilDate} date
 * @param {number} days - may be negative.
 * @returns {CivilDate}
 */
export function shiftCivilDate(date, days) {
  const shifted = new Date(Date.UTC(date.year, date.month - 1, date.day + days))
  return { year: shifted.getUTCFullYear(), month: shifted.getUTCMonth() + 1, day: shifted.getUTCDate() }
}

/**
 * Start of the natural day containing `instant` in `timeZone`.
 * @param {number} instant - epoch milliseconds.
 * @param {string} timeZone
 * @returns {number} epoch milliseconds of local midnight.
 */
export function startOfDay(instant, timeZone) {
  const date = civilDateOf(instant, timeZone)
  return civilDateToInstant(date.year, date.month, date.day, timeZone)
}

/**
 * Start of the natural week (Monday) containing `instant` in `timeZone`.
 * @param {number} instant - epoch milliseconds.
 * @param {string} timeZone
 * @returns {number} epoch milliseconds of local Monday midnight.
 */
export function startOfWeek(instant, timeZone) {
  const date = civilDateOf(instant, timeZone)
  const monday = shiftCivilDate(date, -daysSinceMonday(date))
  return civilDateToInstant(monday.year, monday.month, monday.day, timeZone)
}

/**
 * Start of the natural month containing `instant` in `timeZone`.
 * @param {number} instant - epoch milliseconds.
 * @param {string} timeZone
 * @returns {number} epoch milliseconds of local first-day midnight.
 */
export function startOfMonth(instant, timeZone) {
  const date = civilDateOf(instant, timeZone)
  return civilDateToInstant(date.year, date.month, 1, timeZone)
}

/**
 * Inclusive window start for a period at a reference instant; `total` has no start.
 * @param {string} period - one of {@link PERIODS}.
 * @param {number} instant - reference epoch milliseconds ("now" of the query).
 * @param {string} timeZone
 * @returns {number | null} window start in epoch milliseconds, or null for `total`.
 * @throws {Error} for an unsupported period.
 */
export function periodStart(period, instant, timeZone) {
  switch (period) {
    case 'total':
      return null
    case 'day':
      return startOfDay(instant, timeZone)
    case 'week':
      return startOfWeek(instant, timeZone)
    case 'month':
      return startOfMonth(instant, timeZone)
    default:
      throw new Error(`unsupported period "${period}"`)
  }
}

/** Strict calendar-date query parameter: exactly `YYYY-MM-DD`. */
const DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/

/**
 * Parse a strict `YYYY-MM-DD` civil date (Gregorian, 1000..9999).
 * @param {unknown} value
 * @returns {CivilDate | null} parsed date, or null when malformed/impossible.
 */
export function parseCivilDate(value) {
  if (typeof value !== 'string') return null
  const match = DATE_PATTERN.exec(value)
  if (match === null) return null
  const year = Number(match[1])
  const month = Number(match[2])
  const day = Number(match[3])
  if (year < 1000 || year > 9999 || month < 1 || month > 12 || day < 1 || day > 31) return null
  // Round-trip through UTC to reject e.g. 2026-02-30 and 2026-13-01.
  const probe = new Date(Date.UTC(year, month - 1, day))
  if (probe.getUTCFullYear() !== year || probe.getUTCMonth() + 1 !== month || probe.getUTCDate() !== day) {
    return null
  }
  return { year, month, day }
}

/**
 * Format a civil date as `YYYY-MM-DD`.
 * @param {CivilDate} date
 * @returns {string}
 */
export function formatCivilDate(date) {
  return `${String(date.year).padStart(4, '0')}-${String(date.month).padStart(2, '0')}-${String(date.day).padStart(2, '0')}`
}

/**
 * Resolve the query window for one summary request.
 *
 * Without `date` this is exactly the 0.2.2 behavior: `total` is unbounded and
 * the other periods start at their natural unit containing the reference
 * instant. With `date` (only `day`/`week`), the window is the local civil day
 * or the Monday..Sunday week containing the anchor date; a finished window is
 * complete and the current one is clipped at the reference instant, so no
 * future bucket or record can enter.
 *
 * @param {{
 *   period: 'total' | 'month' | 'week' | 'day',
 *   tz?: string,
 *   date?: string,
 *   at?: string | number | Date,
 * }} input
 * @returns {{
 *   period: 'total' | 'month' | 'week' | 'day',
 *   tz: string,
 *   reference: number,
 *   date: string | null,
 *   start: number | null,
 *   end: number | null,
 *   clipped: boolean,
 * }}
 * @throws {Error} for a bad period, zone, instant, date, or a future date.
 */
export function resolveWindow({ period, tz, date, at }) {
  if (!PERIODS.includes(period)) throw new Error(`unsupported period "${period}"`)
  const timeZone = tz ?? hostTimeZone()
  if (!isValidTimeZone(timeZone)) throw new Error(`unknown time zone "${timeZone}"`)
  let reference
  if (at === undefined) {
    reference = Date.now()
  } else {
    const parsed = typeof at === 'number' ? at : Date.parse(at)
    if (!Number.isFinite(parsed)) throw new Error(`invalid instant "${at}"`)
    reference = parsed
  }
  if (date === undefined || date === null) {
    return {
      period,
      tz: timeZone,
      reference,
      date: null,
      start: periodStart(period, reference, timeZone),
      end: null,
      clipped: false,
    }
  }
  if (period !== 'day' && period !== 'week') {
    throw new Error(`date is only supported with period day|week, not "${period}"`)
  }
  const anchor = parseCivilDate(date)
  if (anchor === null) throw new Error(`invalid date "${date}"; expected YYYY-MM-DD`)
  const today = civilDateOf(reference, timeZone)
  if (compareCivil(anchor, today) > 0) throw new Error(`date "${date}" is in the future`)
  const first = period === 'day'
    ? anchor
    : shiftCivilDate(anchor, -daysSinceMonday(anchor))
  const after = shiftCivilDate(first, period === 'day' ? 1 : 7)
  const start = civilDateToInstant(first.year, first.month, first.day, timeZone)
  const end = civilDateToInstant(after.year, after.month, after.day, timeZone)
  return {
    period,
    tz: timeZone,
    reference,
    date: formatCivilDate(anchor),
    start,
    end,
    clipped: reference < end,
  }
}

// ---------------------------------------------------------------------------
// Optional chart timeline (months / weeks / days / month segments / hours)
// ---------------------------------------------------------------------------

/** Fixed number of timeline points per page, independent of period and grain. */
export const TIMELINE_PAGE_SIZE = 24

/**
 * Timeline grains accepted by the optional `granularity` parameter. It is
 * honored for `period=total` only; every other period has one fixed grain, so a
 * request that pairs `granularity` with `day`/`week`/`month` is a 400.
 */
export const GRANULARITIES = Object.freeze(/** @type {const} */ (['month', 'week', 'day']))

/**
 * Default bucket unit per summary period. `total` defaults to natural months
 * (the 0.2.7 behavior, byte-for-byte when `granularity` is omitted) and is the
 * only period whose grain a caller may pick. `month` buckets are the four
 * within-month segments below, so one month never renders more than 4 points;
 * `week` stays day-by-day, which a 7-day window already bounds to 7 points.
 */
const TIMELINE_UNITS = Object.freeze({
  total: 'month',
  month: 'month-segment',
  week: 'day',
  day: 'hour',
})

/**
 * Day-of-month that opens each of the four month segments: 1–7, 8–14, 15–21 and
 * 22 through the last day of that month. The fourth segment is length-driven
 * (28–31 days), never a fifth bucket, and it ends exactly at the next month's
 * first local midnight, so segments are contiguous and non-overlapping.
 */
export const MONTH_SEGMENT_DAYS = Object.freeze(/** @type {const} */ ([1, 8, 15, 22]))

/** Number of within-month segments, i.e. the hard point cap for `month-segment`. */
export const MONTH_SEGMENT_COUNT = MONTH_SEGMENT_DAYS.length

/**
 * Zero-based index of the month segment containing a civil day-of-month.
 * Days 22 and later all belong to segment 3 (the fourth segment), and the
 * clamp is deliberate: it is the guard that keeps a month at four points even
 * if a caller hands over an impossible day 32 or beyond (see
 * {@link monthSegmentStartDay}).
 * @param {number} dayOfMonth - 1-based day of month.
 * @returns {number} 0..{@link MONTH_SEGMENT_COUNT} - 1.
 */
function monthSegmentIndex(dayOfMonth) {
  const index = Math.floor((dayOfMonth - 1) / 7)
  return index > MONTH_SEGMENT_COUNT - 1 ? MONTH_SEGMENT_COUNT - 1 : index
}

/**
 * The day-of-month that opens the segment containing a civil day: 1, 8, 15 or
 * 22. Days 22..month-end share the fourth segment, and any later day — a
 * fabricated 32nd, or a corrupt calendar read — is clamped into it instead of
 * starting a fifth bucket or being pushed into the next month. The fourth
 * segment's end is always the next month's first local midnight, so it absorbs
 * exactly the leftover days (28–31) and never swallows day 1 of the next month.
 * @param {number} dayOfMonth - 1-based day of month, any positive integer.
 * @returns {number} one of {@link MONTH_SEGMENT_DAYS}.
 */
export function monthSegmentStartDay(dayOfMonth) {
  return MONTH_SEGMENT_DAYS[monthSegmentIndex(dayOfMonth)]
}

/**
 * The first civil day AFTER the segment containing `date`: day 8, 15 or 22 of
 * the same month, or day 1 of the next month after the fourth segment.
 * @param {CivilDate} date - any civil date, not only a segment start.
 * @returns {CivilDate}
 */
export function monthSegmentNextCivil(date) {
  const index = monthSegmentIndex(date.day)
  if (index < MONTH_SEGMENT_COUNT - 1) {
    return { year: date.year, month: date.month, day: MONTH_SEGMENT_DAYS[index + 1] }
  }
  // `date.month` is 1-based, so this also normalizes December into January.
  const next = new Date(Date.UTC(date.year, date.month, 1))
  return { year: next.getUTCFullYear(), month: next.getUTCMonth() + 1, day: 1 }
}

/**
 * Start of the month segment containing `instant`: local midnight of day 1, 8,
 * 15 or 22 of that civil month.
 * @param {number} instant - epoch milliseconds.
 * @param {string} timeZone
 * @returns {number} epoch milliseconds of the segment start.
 */
export function startOfMonthSegment(instant, timeZone) {
  const date = civilDateOf(instant, timeZone)
  return civilDateToInstant(date.year, date.month, monthSegmentStartDay(date.day), timeZone)
}

/**
 * Validate one `granularity` value against the resolved period and return the
 * timeline bucket unit to use.
 * @param {'total' | 'month' | 'week' | 'day'} period
 * @param {string} [granularity] - omitted means the period default.
 * @returns {'month' | 'week' | 'day' | 'month-segment' | 'hour'} bucket unit.
 * @throws {Error} unsupported grain, or a grain paired with a period other than
 *   `total`; the route maps this to HTTP 400 before it reads the ledger.
 */
export function resolveTimelineUnit(period, granularity) {
  if (granularity === undefined || granularity === null) {
    if (!PERIODS.includes(period)) throw new Error(`unsupported period "${period}"`)
    return TIMELINE_UNITS[period]
  }
  if (period !== 'total') {
    throw new Error(`granularity is only supported with period total, not "${period}"`)
  }
  if (!GRANULARITIES.includes(granularity)) {
    throw new Error(`unsupported granularity "${granularity}"; expected one of ${GRANULARITIES.join('|')}`)
  }
  return granularity
}

/**
 * Start of the timeline bucket containing `instant`.
 *
 * Day/week/month/month-segment buckets use the same civil-calendar helpers as
 * the summary windows (weeks are Monday-start, matching {@link startOfWeek}).
 * Hour buckets advance by real elapsed hours from the local midnight of that
 * day, so a DST day has 23 or 25 buckets instead of a broken wall clock; that
 * also keeps every page bounded by {@link TIMELINE_PAGE_SIZE}.
 * @param {number} instant - epoch milliseconds.
 * @param {'month' | 'week' | 'day' | 'month-segment' | 'hour'} unit
 * @param {string} timeZone
 * @returns {number} epoch milliseconds of the bucket start.
 */
function timelineSegmentStart(instant, unit, timeZone) {
  if (unit === 'month') return startOfMonth(instant, timeZone)
  if (unit === 'week') return startOfWeek(instant, timeZone)
  if (unit === 'month-segment') return startOfMonthSegment(instant, timeZone)
  if (unit === 'day') return startOfDay(instant, timeZone)
  const dayStart = startOfDay(instant, timeZone)
  return dayStart + Math.floor((instant - dayStart) / MS_PER_HOUR) * MS_PER_HOUR
}

/**
 * Start of the bucket immediately after `start`. Every unit yields half-open
 * `[start, next)` buckets that tile the window without gaps or overlaps.
 * @param {number} start - epoch milliseconds of a bucket start.
 * @param {'month' | 'week' | 'day' | 'month-segment' | 'hour'} unit
 * @param {string} timeZone
 * @returns {number} epoch milliseconds of the next bucket start.
 */
function timelineNextStart(start, unit, timeZone) {
  const date = civilDateOf(start, timeZone)
  if (unit === 'hour') return start + MS_PER_HOUR
  if (unit === 'month') {
    // `date.month` is 1-based, so Date.UTC's 0-based month argument already
    // names the following month and normalizes December into January.
    const next = new Date(Date.UTC(date.year, date.month, 1))
    return civilDateToInstant(next.getUTCFullYear(), next.getUTCMonth() + 1, 1, timeZone)
  }
  if (unit === 'week') {
    // Seven civil days forward, never 168 elapsed hours: a DST week is still
    // Monday..Sunday and keeps one bucket per calendar week.
    const next = shiftCivilDate(date, 7)
    return civilDateToInstant(next.year, next.month, next.day, timeZone)
  }
  if (unit === 'month-segment') {
    // Segment 4 closes at the first local midnight of the next month, so it
    // absorbs the leftover days (22–28..31) and hands over to the next month's
    // segment 1 without a gap and without overlap on the turning day.
    const next = monthSegmentNextCivil(date)
    return civilDateToInstant(next.year, next.month, next.day, timeZone)
  }
  const next = shiftCivilDate(date, 1)
  return civilDateToInstant(next.year, next.month, next.day, timeZone)
}

/**
 * Add one scoped record to a bucket's provider×model value map.
 * Unknown records raise only the request counters; a route with no usable
 * usage at all keeps `totalTokens: null` instead of pretending zero tokens.
 * @param {Map<string, object>} byRoute
 * @param {object} record
 */
function accumulateTimelineValue(byRoute, record) {
  const key = `${record.provider}\u0000${record.model}`
  let value = byRoute.get(key)
  if (value === undefined) {
    value = { provider: record.provider, model: record.model, requests: 0, unknownRequests: 0, totalTokens: null }
    byRoute.set(key, value)
  }
  value.requests += 1
  // The ledger normally hands over normalized usage; normalizing again keeps
  // direct callers and hand-seeded fixtures from turning absent optional cache
  // counters into NaN. An unusable report is unknown, never zero-filled.
  const usage = record.status === 'usage' && record.usage !== undefined
    ? normalizeUsage(record.usage)
    : null
  if (usage === null) {
    value.unknownRequests += 1
    return
  }
  value.totalTokens = (value.totalTokens ?? 0)
    + usage.inputTokens
    + usage.cacheReadTokens
    + usage.cacheWriteTokens
    + usage.outputTokens
}

/**
 * Sort timeline values heaviest-known first, unknown-only last, then stable
 * provider/model order (the same tie-break as the summary rows).
 * @param {object} a
 * @param {object} b
 * @returns {number}
 */
function compareTimelineValues(a, b) {
  const aTokens = a.totalTokens ?? -1
  const bTokens = b.totalTokens ?? -1
  if (bTokens !== aTokens) return bTokens - aTokens
  if (a.provider !== b.provider) return a.provider < b.provider ? -1 : 1
  if (a.model !== b.model) return a.model < b.model ? -1 : 1
  return 0
}

/**
 * Build the paginated timeline for a `chart=1` summary request.
 *
 * The window runs from the bucket containing `max(enabledAt, periodStart)` to
 * the bucket containing the reference instant: no pre-enable padding, no
 * future buckets. Only the selected page (at most `TIMELINE_PAGE_SIZE`
 * points) is materialized. The caller must pass the same scoped record batch
 * and reference instant used for `totals`/`rows`, so the table and the chart
 * always describe one snapshot.
 * @param {{
 *   records: readonly object[],
 *   period: 'total' | 'month' | 'week' | 'day',
 *   granularity?: 'month' | 'week' | 'day',
 *   tz?: string,
 *   at?: string | number | Date,
 *   enabledAt?: string,
 *   page?: number,
 * }} input
 * @returns {{unit: 'month'|'week'|'day'|'month-segment'|'hour', page: number, pageCount: number, pageSize: number, points: object[]}}
 * @throws {Error} for an invalid period, zone, instant, page, or a granularity
 *   this period does not accept; the route maps these validation errors to
 *   HTTP 400.
 */
export function buildTimeline({ records, period, granularity, tz, at, enabledAt, page, date }) {
  // Grain first: an unusable grain is a request error, reported before any
  // calendar or window work, and identical to the route's pre-ledger 400.
  const unit = resolveTimelineUnit(period, granularity)
  const window = resolveWindow({ period, tz, date, at })
  const timeZone = window.tz
  const reference = window.reference
  if (page !== undefined && (!Number.isSafeInteger(page) || page < 1)) {
    throw new Error(`invalid page "${page}"`)
  }
  const enabledInstant = typeof enabledAt === 'string' && Number.isFinite(Date.parse(enabledAt))
    ? Date.parse(enabledAt)
    : null
  const periodBegin = window.start
  const dated = window.date !== null
  const scoped = []
  let earliest = Infinity
  for (const record of records) {
    const instant = Date.parse(record.at)
    if (!Number.isFinite(instant)) continue
    if (instant > reference) continue
    if (enabledInstant !== null && instant < enabledInstant) continue
    if (dated) {
      // Same effective half-open window as `aggregate`: the table and chart
      // observe exactly one record set.
      if (instant < periodBegin || instant >= window.end) continue
    } else if (periodBegin !== null && instant < periodBegin) continue
    scoped.push({ record, instant })
    if (instant < earliest) earliest = instant
  }
  // A dated request only changes the window anchor; pagination keeps the
  // 0.2.2 semantics (24 points per page, omitted page = latest, explicit page
  // clamps). A 25-hour DST day therefore spans two chart pages (24 + 1) just
  // like the live day does, instead of silently hiding the last hour.
  let lower
  let upper
  if (dated) {
    lower = periodBegin
    if (enabledInstant !== null) lower = Math.max(lower, enabledInstant)
    upper = Math.min(window.end - 1, reference)
    if (lower > upper) {
      // The whole window predates enabledAt: keep the same empty-page shape
      // the legacy path uses for "no bucket exists" instead of inventing data.
      return { unit, page: 1, pageCount: 1, pageSize: TIMELINE_PAGE_SIZE, points: [] }
    }
  } else {
    lower = periodBegin
    if (enabledInstant !== null) lower = lower === null ? enabledInstant : Math.max(lower, enabledInstant)
    // A missing 'total' start (no enabledAt) still gets a finite window: begin
    // at the earliest scoped record, or at the current bucket when empty.
    if (lower === null) lower = Number.isFinite(earliest) ? earliest : reference
    upper = reference
  }
  const currentStart = timelineSegmentStart(upper, unit, timeZone)
  let firstStart = timelineSegmentStart(lower, unit, timeZone)
  if (firstStart > currentStart) firstStart = currentStart
  const starts = []
  let cursor = firstStart
  // The real window per grain is small (24 buckets/page: months, weeks, days or
  // at most 4 month segments; 24 + 1 hours on a 25-hour DST day), but a
  // pathological state file must not make this loop unbounded.
  while (cursor <= currentStart && starts.length < 100000) {
    starts.push(cursor)
    const next = timelineNextStart(cursor, unit, timeZone)
    if (!(next > cursor)) break
    cursor = next
  }
  if (starts.length === 0) starts.push(currentStart)
  const pageCount = Math.max(1, Math.ceil(starts.length / TIMELINE_PAGE_SIZE))
  // Omitted page means the latest page; a legal but too-large page clamps to it.
  const resolvedPage = page === undefined ? pageCount : Math.min(page, pageCount)
  const windowStart = (resolvedPage - 1) * TIMELINE_PAGE_SIZE
  const points = []
  for (const start of starts.slice(windowStart, windowStart + TIMELINE_PAGE_SIZE)) {
    const end = timelineNextStart(start, unit, timeZone)
    const byRoute = new Map()
    for (const { record, instant } of scoped) {
      if (instant >= start && instant < end) accumulateTimelineValue(byRoute, record)
    }
    points.push({
      start: new Date(start).toISOString(),
      values: [...byRoute.values()].sort(compareTimelineValues),
    })
  }
  return { unit, page: resolvedPage, pageCount, pageSize: TIMELINE_PAGE_SIZE, points }
}

// ---------------------------------------------------------------------------
// Append-only JSONL ledger with an `enabledAt` state file
// ---------------------------------------------------------------------------

/** Records kept waiting after a failed append before the oldest are dropped. */
const PENDING_CAP = 5000

/**
 * Validate one token-count field: only finite non-negative numbers count.
 * @param {unknown} value
 * @returns {number | null} the value, or null when unusable.
 */
function usableCount(value) {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : null
}

/**
 * Normalize one usage object to the persisted counters, or null when the
 * report is unusable. Every field that is present must be a finite
 * non-negative number; a present-but-invalid field makes the whole report
 * unusable (the request degrades to unknown) instead of silently zeroing a
 * counter. Absent optional cache/reasoning fields mean zero. The provider
 * `totalTokens` is intentionally not persisted: the contract derives totals.
 * @param {unknown} usage - raw `TokenUsage`-shaped value from a usage chunk.
 * @returns {{inputTokens: number, outputTokens: number, cacheReadTokens: number, cacheWriteTokens: number, reasoningTokens: number} | null}
 */
export function normalizeUsage(usage) {
  if (typeof usage !== 'object' || usage === null) return null
  const inputTokens = usableCount(usage.inputTokens)
  const outputTokens = usableCount(usage.outputTokens)
  if (inputTokens === null || outputTokens === null) return null
  const cacheReadTokens = usage.cacheReadTokens === undefined ? 0 : usableCount(usage.cacheReadTokens)
  const cacheWriteTokens = usage.cacheWriteTokens === undefined ? 0 : usableCount(usage.cacheWriteTokens)
  const reasoningTokens = usage.reasoningTokens === undefined ? 0 : usableCount(usage.reasoningTokens)
  if (cacheReadTokens === null || cacheWriteTokens === null || reasoningTokens === null) return null
  return { inputTokens, outputTokens, cacheReadTokens, cacheWriteTokens, reasoningTokens }
}

/**
 * Build the JSON line for one settled request record.
 * @param {{
 *   at: string,
 *   provider: string,
 *   model: string,
 *   status: 'usage' | 'unknown',
 *   reason?: string,
 *   usage?: object,
 * }} record
 * @returns {string} one JSONL line including the trailing newline.
 */
function encodeRecord(record) {
  const line = { v: 1, at: record.at, provider: record.provider, model: record.model, status: record.status }
  if (record.reason !== undefined) line.reason = record.reason
  if (record.usage !== undefined) line.usage = record.usage
  return `${JSON.stringify(line)}\n`
}

/**
 * Parse one ledger line into a record, or null for anything unusable.
 * @param {string} line
 * @returns {object | null}
 */
export function decodeRecord(line) {
  try {
    const value = JSON.parse(line)
    if (typeof value !== 'object' || value === null) return null
    const at = typeof value.at === 'string' && Number.isFinite(Date.parse(value.at)) ? value.at : null
    const provider = typeof value.provider === 'string' ? value.provider : null
    const model = typeof value.model === 'string' ? value.model : null
    const status = value.status === 'usage' || value.status === 'unknown' ? value.status : null
    if (at === null || provider === null || model === null || status === null) return null
    const record = { at, provider, model, status }
    if (typeof value.reason === 'string') record.reason = value.reason
    if (status === 'usage') {
      const usage = normalizeUsage(value.usage)
      if (usage === null) {
        // A usage record with unusable counts degrades to unknown, not to zero.
        record.status = 'unknown'
        record.reason = 'invalid-usage'
      } else {
        record.usage = usage
      }
    }
    return record
  } catch {
    return null
  }
}

/**
 * Append-only JSONL usage ledger with an `enabledAt` state file.
 *
 * Design rules:
 * - Append-only: one JSON line per settled model request. Existing lines are
 *   never rewritten, so restarts lose nothing that was settled.
 * - No content: records carry only the wall-clock instant, provider route,
 *   model id, status, and token counts.
 * - Failure isolation: every method catches its own I/O errors, keeps
 *   unsaved records in a bounded pending buffer, and reports through an
 *   injected warn callback. Nothing here ever throws into the chat path.
 */
export class UsageLedger {
  /**
   * @param {{
   *   dataDir: string,
   *   ledgerFileName?: string,
   *   stateFileName?: string,
   *   warn?: (message: string) => void,
   *   now?: () => Date,
   * }} options
   */
  constructor({ dataDir, ledgerFileName = 'usage.jsonl', stateFileName = 'state.json', warn = () => {}, now = () => new Date() }) {
    this.dataDir = dataDir
    this.ledgerPath = join(dataDir, ledgerFileName)
    this.statePath = join(dataDir, stateFileName)
    this.warn = warn
    this.now = now
    /** @type {string | undefined} */
    this.enabledAt = undefined
    /** @type {string[]} */
    this.pending = []
    this.droppedPending = 0
    this.writeChain = Promise.resolve()
    this.handle = undefined
    this.writeFailed = false
  }

  /**
   * Create the data directory and pin `enabledAt` once. Existing valid state
   * wins, so disabling and re-enabling the plugin keeps the original attach
   * instant. Never throws; a broken state file is set aside and replaced.
   */
  async init() {
    try {
      await mkdir(this.dataDir, { recursive: true })
    } catch (error) {
      this.warn(`model-usage: cannot create data directory ${this.dataDir}: ${error?.message ?? error}`)
    }
    const existing = await this.readEnabledAt()
    if (existing !== undefined) {
      this.enabledAt = existing
      return
    }
    const enabledAt = this.now().toISOString()
    try {
      await this.writeState(enabledAt)
      this.enabledAt = enabledAt
    } catch (error) {
      // Keep counting even without a persisted attach instant; the next
      // activation retries the write and the summary falls back to now.
      this.warn(`model-usage: cannot persist enabledAt: ${error?.message ?? error}`)
      this.enabledAt = enabledAt
    }
  }

  /**
   * Read the persisted `enabledAt`, tolerating absence and corruption.
   * @returns {Promise<string | undefined>}
   */
  async readEnabledAt() {
    try {
      const raw = await readFile(this.statePath, 'utf8')
      const state = JSON.parse(raw)
      if (typeof state?.enabledAt === 'string' && Number.isFinite(Date.parse(state.enabledAt))) {
        return state.enabledAt
      }
      this.warn('model-usage: state.json has no usable enabledAt')
      return undefined
    } catch (error) {
      if (error?.code !== 'ENOENT') {
        this.warn(`model-usage: state.json unreadable (${error?.message ?? error}); it will be replaced`)
      }
      return undefined
    }
  }

  /**
   * Atomically write the state file. A pre-existing file is never overwritten
   * blindly: callers check {@link readEnabledAt} first; a corrupt file is set
   * aside under a distinct name instead of destroyed.
   * @param {string} enabledAt
   */
  async writeState(enabledAt) {
    const temporary = `${this.statePath}.${process.pid}.tmp`
    await rm(temporary, { force: true })
    const handle = await open(temporary, 'w')
    try {
      await handle.writeFile(`${JSON.stringify({ v: 1, enabledAt })}\n`, 'utf8')
      await handle.sync()
    } finally {
      await handle.close()
    }
    try {
      await rename(temporary, this.statePath)
    } catch (error) {
      if (error?.code === 'EEXIST' || error?.code === 'ENOTEMPTY') {
        // Another activation wrote state first; their record of the attach
        // instant is as good as ours.
        await rm(temporary, { force: true })
        return
      }
      throw error
    }
  }

  /**
   * Queue one settled record for append. Never throws and never blocks the
   * caller: serialization happens on an internal promise chain, and write
   * failures move the line into the bounded pending buffer for a later retry.
   * @param {{
   *   at: string,
   *   provider: string,
   *   model: string,
   *   status: 'usage' | 'unknown',
   *   reason?: string,
   *   usage?: object,
   * }} record
   */
  append(record) {
    let line
    try {
      line = encodeRecord(record)
    } catch (error) {
      this.warn(`model-usage: cannot encode usage record: ${error?.message ?? error}`)
      return
    }
    this.writeChain = this.writeChain
      .then(() => this.writeLine(line))
      .catch((error) => {
        // Pure safety net: writeLine itself is failure-isolated.
        this.stash(line)
        this.warn(`model-usage: ledger write chain failed (${error?.message ?? error}); line parked`)
      })
  }

  /**
   * Hold one unsaved line for a later retry, dropping the oldest beyond the cap.
   * @param {string} line
   */
  stash(line) {
    this.pending.push(line)
    if (this.pending.length > PENDING_CAP) {
      this.pending.splice(0, this.pending.length - PENDING_CAP)
      this.droppedPending += 1
      this.warn('model-usage: pending usage records exceeded the cap; oldest dropped')
    }
  }

  /**
   * Write one line, reporting success instead of throwing. A failed write
   * closes the handle so the next attempt reopens it.
   * @param {string} line
   * @returns {Promise<boolean>} true when the line reached the file.
   */
  async tryWrite(line) {
    try {
      if (this.handle === undefined) {
        await mkdir(this.dataDir, { recursive: true })
        this.handle = await open(this.ledgerPath, 'a')
      }
      await this.handle.writeFile(line, 'utf8')
      this.writeFailed = false
      return true
    } catch {
      this.writeFailed = true
      try {
        await this.handle?.close()
      } catch {
        // The handle is already unusable; reopening happens on the next line.
      }
      this.handle = undefined
      return false
    }
  }

  /**
   * Retry every pending line in order. On the first failure the failed line
   * and everything after it goes back to the buffer in order, so no record
   * is dropped or reordered.
   */
  async flushPending() {
    const lines = this.pending
    this.pending = []
    for (let index = 0; index < lines.length; index += 1) {
      const written = await this.tryWrite(lines[index])
      if (!written) {
        this.pending.push(...lines.slice(index))
        this.warn(`model-usage: ledger append failed; ${this.pending.length} line(s) pending`)
        return
      }
    }
  }

  /**
   * Append one line after flushing earlier parked lines. Failures park the
   * line instead of throwing.
   * @param {string} line
   */
  async writeLine(line) {
    if (this.pending.length > 0) await this.flushPending()
    const written = await this.tryWrite(line)
    if (!written) this.stash(line)
  }

  /**
   * Read every well-formed record. The in-flight write chain settles first,
   * so a summary query observes requests that settled immediately before it.
   * A torn final line (crash mid-append) or a corrupt line is skipped, not
   * fatal; the count is reported to the warn hook.
   * @returns {Promise<{records: object[], malformedLines: number}>}
   */
  async readAll() {
    await this.idle()
    let raw
    try {
      raw = await readFile(this.ledgerPath, 'utf8')
    } catch (error) {
      if (error?.code === 'ENOENT') return { records: [], malformedLines: 0 }
      this.warn(`model-usage: cannot read ledger (${error?.message ?? error})`)
      return { records: [], malformedLines: 0 }
    }
    const records = []
    let malformedLines = 0
    for (const line of raw.split('\n')) {
      if (line.length === 0) continue
      const record = decodeRecord(line)
      if (record === null) {
        malformedLines += 1
        continue
      }
      records.push(record)
    }
    if (malformedLines > 0) this.warn(`model-usage: skipped ${malformedLines} malformed ledger line(s)`)
    return { records, malformedLines }
  }

  /**
   * Wait for the serialization chain to settle; used by tests and shutdown.
   */
  async idle() {
    await this.writeChain
    if (this.pending.length > 0) await this.flushPending()
  }
}

// ---------------------------------------------------------------------------
// Pure aggregation into the summary contract JSON
// ---------------------------------------------------------------------------

/** Zeroed accumulator matching the contract's numeric fields. */
function emptyCounts() {
  return {
    requests: 0,
    unknownRequests: 0,
    uncachedInputTokens: 0,
    cacheReadTokens: 0,
    cacheWriteTokens: 0,
    outputTokens: 0,
    totalTokens: 0,
  }
}

/**
 * Add one record to an accumulator. Only `usage`-status records contribute
 * token sums; unknown records raise the request and unknown counters only.
 * @param {object} counts - accumulator to mutate.
 * @param {object} record - decoded ledger record.
 */
function accumulate(counts, record) {
  counts.requests += 1
  if (record.status !== 'usage' || record.usage === undefined) {
    counts.unknownRequests += 1
    return
  }
  counts.uncachedInputTokens += record.usage.inputTokens
  counts.cacheReadTokens += record.usage.cacheReadTokens
  counts.cacheWriteTokens += record.usage.cacheWriteTokens
  counts.outputTokens += record.usage.outputTokens
  counts.totalTokens =
    counts.totalTokens +
    record.usage.inputTokens +
    record.usage.cacheReadTokens +
    record.usage.cacheWriteTokens +
    record.usage.outputTokens
}

/**
 * Sort key: heaviest total first, then stable provider/model ordering.
 * @param {object} a
 * @param {object} b
 * @returns {number}
 */
function compareRows(a, b) {
  if (b.totalTokens !== a.totalTokens) return b.totalTokens - a.totalTokens
  if (a.provider !== b.provider) return a.provider < b.provider ? -1 : 1
  if (a.model !== b.model) return a.model < b.model ? -1 : 1
  return 0
}

/**
 * Aggregate ledger records for one summary request.
 *
 * The optional `date` anchor resolves through {@link resolveWindow} and applies
 * the same effective window as the chart timeline: finished windows are whole,
 * the current window stops at `reference`, and `enabledAt` remains the lower
 * clamp in both. Without `date` the 0.2.2 behavior is preserved byte-for-byte
 * (future-dated records are not filtered here; the chart route pre-scopes).
 * @param {{
 *   records: readonly object[],
 *   period: 'total' | 'month' | 'week' | 'day',
 *   granularity?: 'month' | 'week' | 'day',
 *   tz?: string,
 *   date?: string,
 *   at?: string | number | Date,
 *   enabledAt?: string,
 *   generatedAt?: string,
 * }} input
 * @returns {object} contract JSON body. The optional `granularity` echo is the
 *   only shape change, it appears immediately after `period`, and only when the
 *   caller actually supplied a grain: an omitted `granularity` keeps the 0.2.7
 *   body byte-for-byte. `totals`/`rows` never depend on the grain.
 * @throws {Error} when `period`, `tz`, `date`, `at`, or the grain/period pairing
 *   is invalid; the route maps validation errors to HTTP 400.
 */
export function aggregate({ records, period, granularity, tz, date, at, enabledAt, generatedAt }) {
  // Grain validation is cheap and must precede any record walk, so a request
  // that pairs a grain with a fixed-grain period fails like the route does.
  const grain = granularity === undefined || granularity === null ? null : resolveTimelineUnit(period, granularity)
  const window = resolveWindow({ period, tz, date, at })
  const timeZone = window.tz
  const reference = window.reference
  const generated = generatedAt ?? new Date().toISOString()
  // The listener only records calls made while the plugin was enabled, so the
  // read-time filter is a second line of defense (stale ledgers, clock moves).
  // Records from before the attach instant are ignored, never folded in.
  const enabledInstant = typeof enabledAt === 'string' && Number.isFinite(Date.parse(enabledAt))
    ? Date.parse(enabledAt)
    : null
  const start = window.start
  const dated = window.date !== null
  const totals = emptyCounts()
  /** @type {Map<string, object>} */
  const byRoute = new Map()
  for (const record of records) {
    const instant = Date.parse(record.at)
    if (!Number.isFinite(instant)) continue
    if (enabledInstant !== null && instant < enabledInstant) continue
    if (dated) {
      // Date windows are exact half-open ranges and never observe the future.
      if (instant < start || instant >= window.end || instant > reference) continue
    } else if (start !== null && instant < start) continue
    accumulate(totals, record)
    const key = `${record.provider}\u0000${record.model}`
    let row = byRoute.get(key)
    if (row === undefined) {
      row = { provider: record.provider, model: record.model, ...emptyCounts() }
      byRoute.set(key, row)
    }
    accumulate(row, record)
  }
  const rows = [...byRoute.values()].sort(compareRows)
  const body = { period }
  // Echoed only when requested, so an omitted grain reproduces the 0.2.7 key
  // order byte-for-byte: period, tz, enabledAt, generatedAt, totals, rows.
  if (grain !== null) body.granularity = grain
  Object.assign(body, {
    tz: timeZone,
    enabledAt: enabledAt ?? generated,
    generatedAt: generated,
    totals,
    rows,
  })
  if (dated) {
    body.date = window.date
    body.windowStart = new Date(window.start).toISOString()
    body.windowEnd = new Date(window.end).toISOString()
    body.clipped = window.clipped
  }
  return body
}

// ---------------------------------------------------------------------------
// One usage record per `llm/stream` dispatch
// ---------------------------------------------------------------------------

/**
 * Create the observer for one dispatch and return the wrapped stream.
 *
 * Semantics (verified against the installed 0.2.2-rc.3 sources):
 * - `LlmRuntime.stream()` wraps every single adapter dispatch in the
 *   `llm/stream` waterfall (`dsh-llm/src/index.ts` `streamWithRegistration`).
 *   Retries are NOT looped inside the waterfall: `dsh-llm-retry` re-runs the
 *   agent step at the `agent/request-error` boundary, which issues a new
 *   `llm.stream()` — another real, billed provider request. Replay metadata
 *   (`replayState`) only shapes later requests; there is no dispatch-free
 *   replay path. So one waterfall dispatch is exactly one provider request.
 * - The listener registers appended (`ctx.on` default) and `global`, landing
 *   innermost: outer middleware that short-circuits without calling `next()`
 *   (no provider call) never reaches this observer and is not counted.
 * - Adapters emit usage before the terminal finish and nothing afterward;
 *   exactly one usage chunk is honored per dispatch (first wins, later ones
 *   are ignored so streaming usage of one request can never stack).
 * - A dispatch that produced no usable usage chunk (error, abort, provider
 *   omission) settles as an `unknown` request: counted in `requests` and
 *   `unknownRequests`, contributing no tokens — never zero-filled.
 * - The observer never throws into the chat path: forwarding is the primary
 *   job, recording is best-effort, and every consumer-visible behavior is
 *   identical to an unobserved stream.
 *
 * @param {{
 *   provider: string,
 *   model: string,
 *   next: () => AsyncIterable<object> | Promise<AsyncIterable<object>>,
 *   now?: () => Date,
 *   onRecord?: (record: object) => void,
 * }} args
 *   `provider`/`model` come from the request options at listener time; `next`
 *   is the downstream waterfall chain; `onRecord` receives one settled record
 *   (`{at, provider, model, status, reason?, usage?}`) and must not throw
 *   (the ledger queues internally; a throw here is swallowed).
 * @returns {AsyncIterable<object>} the stream to return to the waterfall.
 */
export function observeModelStream({ provider, model, next, now = () => new Date(), onRecord = () => {} }) {
  return observe(provider, model, next, now, onRecord)
}

/**
 * Generator implementing {@link observeModelStream}.
 * @param {string} provider
 * @param {string} model
 * @param {() => AsyncIterable<object> | Promise<AsyncIterable<object>>} next
 * @param {() => Date} now
 * @param {(record: object) => void} onRecord
 */
async function* observe(provider, model, next, now, onRecord) {
  let settled = false
  let startedAt
  let usage
  const route = { provider, model }

  /**
   * Settle the record exactly once. Status `usage` requires an honored usage
   * chunk; anything else is an unknown request with a stable reason code.
   * @param {'finish' | 'error' | 'cancelled'} outcome
   * @param {string} [finishKind] - finish chunk kind when outcome is 'finish'.
   */
  const settle = (outcome, finishKind) => {
    if (settled) return
    settled = true
    const record = {
      at: startedAt ?? now().toISOString(),
      provider: route.provider,
      model: route.model,
      status: usage !== undefined ? 'usage' : 'unknown',
    }
    if (usage !== undefined) {
      record.usage = usage
    } else if (outcome === 'cancelled') {
      record.reason = 'cancelled'
    } else if (outcome === 'error') {
      record.reason = 'stream-error'
    } else if (finishKind === 'aborted') {
      record.reason = 'aborted'
    } else if (finishKind === 'error') {
      record.reason = 'finish-error'
    } else {
      record.reason = 'no-usage'
    }
    try {
      onRecord(record)
    } catch {
      // Recording must never disturb the stream consumer.
    }
  }

  try {
    const downStream = await next()
    for await (const chunk of downStream) {
      if (startedAt === undefined) {
        // First pulled chunk: the adapter dispatch has begun, so this is the
        // request instant used for period bucketing.
        startedAt = now().toISOString()
      }
      if (chunk?.type === 'usage' && usage === undefined) {
        const candidate = normalizeUsage(chunk.usage)
        // First honored usage wins; later usage chunks of the same request
        // are ignored so one request can never be counted twice.
        if (candidate !== null) usage = candidate
      }
      if (chunk?.type === 'finish') {
        settle('finish', chunk?.reason?.kind)
      }
      yield chunk
    }
    // Iterator completed without a terminal finish chunk (a non-contract
    // upstream); still one request, usage unknown unless already reported.
    settle('finish', undefined)
  } catch (error) {
    if (startedAt !== undefined) settle('error', undefined)
    throw error
  } finally {
    // Consumer cancellation (`.return()`) closes this generator; the provider
    // call already started, so settle as an explicit cancelled-unknown request.
    if (!settled && startedAt !== undefined) settle('cancelled', undefined)
  }
}


// ---------------------------------------------------------------------------
// Local-update preview: safe, read-only metadata from a user-selected tarball
// ---------------------------------------------------------------------------

/** A request/archive refusal with the HTTP status and stable client code. */
class PreviewRefusal extends Error {
  /**
   * @param {number} status - HTTP status to return.
   * @param {string} code - stable machine-readable error code.
   * @param {string} message - short human-readable explanation.
   */
  constructor(status, code, message) {
    super(message)
    this.name = 'PreviewRefusal'
    this.status = status
    this.code = code
  }
}

/**
 * Read the running package's own version from the package root beside this
 * module. `dist/index.js` needs `../package.json`; the source test import needs
 * `../../package.json`. Only the matching package identity is accepted.
 * @returns {Promise<string | undefined>}
 */
async function readOwnVersion() {
  const candidates = [
    new URL('../package.json', import.meta.url),
    new URL('../../package.json', import.meta.url),
  ]
  for (const url of candidates) {
    try {
      const manifest = JSON.parse(await readFile(url, 'utf8'))
      if (manifest?.name === LOCAL_UPDATE_PACKAGE && isValidSemver(manifest.version)) return manifest.version
    } catch {
      // Try the other layout; a missing/unreadable own manifest disables preview.
    }
  }
  return undefined
}

/**
 * Parse one strict SemVer 2.0.0 string.
 * @param {unknown} value
 * @returns {{major: number, minor: number, patch: number, pre: string[]} | undefined}
 */
function parseSemver(value) {
  if (typeof value !== 'string') return undefined
  const match = SEMVER_PATTERN.exec(value)
  if (match === null) return undefined
  const major = Number(match[1])
  const minor = Number(match[2])
  const patch = Number(match[3])
  if (![major, minor, patch].every(Number.isSafeInteger)) return undefined
  return {
    major,
    minor,
    patch,
    pre: match[4] === undefined ? [] : match[4].split('.'),
  }
}

/**
 * Whether a semver string is syntactically valid.
 * @param {unknown} value
 * @returns {boolean}
 */
function isValidSemver(value) {
  return parseSemver(value) !== undefined
}

/**
 * Compare two valid SemVer versions by precedence, ignoring build metadata.
 * @param {{major: number, minor: number, patch: number, pre: string[]}} a
 * @param {{major: number, minor: number, patch: number, pre: string[]}} b
 * @returns {number} negative, zero, or positive.
 */
function compareSemver(a, b) {
  for (const key of ['major', 'minor', 'patch']) {
    if (a[key] !== b[key]) return a[key] - b[key]
  }
  if (a.pre.length === 0 && b.pre.length === 0) return 0
  if (a.pre.length === 0) return 1
  if (b.pre.length === 0) return -1
  const length = Math.max(a.pre.length, b.pre.length)
  for (let index = 0; index < length; index += 1) {
    const left = a.pre[index]
    const right = b.pre[index]
    if (left === undefined) return -1
    if (right === undefined) return 1
    const leftNumeric = /^\d+$/.test(left)
    const rightNumeric = /^\d+$/.test(right)
    if (leftNumeric && rightNumeric) {
      if (left.length !== right.length) return left.length - right.length
      if (left !== right) return left < right ? -1 : 1
    } else if (leftNumeric) {
      return -1
    } else if (rightNumeric) {
      return 1
    } else if (left !== right) {
      return left < right ? -1 : 1
    }
  }
  return 0
}

/**
 * Parse a bounded integer from a tar header field.
 * @param {Buffer} header
 * @param {number} offset
 * @param {number} length
 * @returns {number}
 */
function parseTarNumber(header, offset, length) {
  const field = header.subarray(offset, offset + length).toString('ascii')
  const end = field.indexOf('\0')
  const text = (end === -1 ? field : field.slice(0, end)).trim()
  if (text === '') return 0
  if (!/^[0-7]+$/.test(text)) throw new PreviewRefusal(400, 'invalid-archive', 'archive header is malformed')
  const value = Number.parseInt(text, 8)
  if (!Number.isSafeInteger(value)) throw new PreviewRefusal(400, 'invalid-archive', 'archive header is too large')
  return value
}

/**
 * Read a NUL-terminated tar string field without interpreting it as a path.
 * @param {Buffer} header
 * @param {number} offset
 * @param {number} length
 * @returns {string}
 */
function tarString(header, offset, length) {
  const field = header.subarray(offset, offset + length)
  const end = field.indexOf(0)
  return (end === -1 ? field : field.subarray(0, end)).toString('utf8')
}

/**
 * Verify the standard unsigned tar checksum. The checksum field itself is
 * treated as spaces, as the tar format requires.
 * @param {Buffer} header
 */
function verifyTarChecksum(header) {
  let sum = 0
  for (let index = 0; index < TAR_BLOCK; index += 1) {
    sum += index >= 148 && index < 156 ? 32 : header[index]
  }
  const stored = parseTarNumber(header, 148, 8)
  if (stored !== sum) throw new PreviewRefusal(400, 'invalid-archive', 'archive header checksum is invalid')
}

/**
 * Find exactly one regular `package/package.json` entry in an uncompressed tar
 * stream. This does not extract files; PAX/GNU long-name entries are skipped
 * and therefore cannot smuggle a different manifest path.
 * @param {Buffer} tar
 * @returns {Buffer}
 */
function findTarManifest(tar) {
  let offset = 0
  let found
  let entries = 0
  while (offset + TAR_BLOCK <= tar.length) {
    const header = tar.subarray(offset, offset + TAR_BLOCK)
    if (header.every(byte => byte === 0)) break
    entries += 1
    if (entries > TAR_MAX_ENTRIES) throw new PreviewRefusal(400, 'invalid-archive', 'archive has too many entries')
    verifyTarChecksum(header)
    const name = tarString(header, 0, 100)
    const prefix = tarString(header, 345, 155)
    const path = prefix === '' ? name : `${prefix}/${name}`
    const size = parseTarNumber(header, 124, 12)
    const type = header[156] === 0 ? '0' : String.fromCharCode(header[156])
    const dataStart = offset + TAR_BLOCK
    const dataEnd = dataStart + size
    if (dataEnd > tar.length) throw new PreviewRefusal(400, 'invalid-archive', 'archive entry is truncated')
    if (path === TAR_MANIFEST && (type === '0' || type === '5')) {
      if (type !== '0') throw new PreviewRefusal(400, 'invalid-archive', 'package manifest is not a regular file')
      if (found !== undefined) throw new PreviewRefusal(400, 'invalid-archive', 'archive has duplicate package manifests')
      if (size > PREVIEW_MANIFEST_LIMIT) throw new PreviewRefusal(413, 'too-large', 'package/package.json is too large')
      found = tar.subarray(dataStart, dataEnd)
    }
    offset = dataStart + Math.ceil(size / TAR_BLOCK) * TAR_BLOCK
  }
  if (found === undefined) throw new PreviewRefusal(400, 'invalid-archive', 'archive has no package/package.json')
  return found
}

/**
 * Read the archive's sole manifest without extracting or executing anything.
 * @param {Buffer} archive
 * @returns {Promise<object>}
 */
async function readArchiveManifest(archive) {
  let tar
  try {
    tar = await gunzipAsync(archive, { maxOutputLength: PREVIEW_TAR_LIMIT })
  } catch (error) {
    if (error?.code === 'ERR_BUFFER_TOO_LARGE') throw new PreviewRefusal(413, 'too-large', 'archive expands beyond the preview limit')
    throw new PreviewRefusal(400, 'invalid-archive', 'archive is not valid gzip data')
  }
  const manifestBytes = findTarManifest(tar)
  let manifest
  try {
    manifest = JSON.parse(manifestBytes.toString('utf8'))
  } catch {
    throw new PreviewRefusal(400, 'invalid-archive', 'package/package.json is not valid JSON')
  }
  if (manifest === null || typeof manifest !== 'object' || Array.isArray(manifest)) {
    throw new PreviewRefusal(400, 'invalid-archive', 'package/package.json must be a JSON object')
  }
  return manifest
}

/**
 * Read a JSON request body with a hard byte cap, independent of
 * Content-Length. The body must be a single object with exactly `path`.
 * @param {import('node:http').IncomingMessage} req
 * @returns {Promise<{path: string}>}
 */
async function readPreviewBody(req) {
  const declared = req.headers?.['content-length']
  if (declared !== undefined && Number(declared) > PREVIEW_BODY_LIMIT) {
    throw new PreviewRefusal(413, 'too-large', 'request body is too large')
  }
  if (typeof req[Symbol.asyncIterator] !== 'function') {
    throw new PreviewRefusal(400, 'invalid-request', 'request body is unreadable')
  }
  const chunks = []
  let total = 0
  for await (const chunk of req) {
    const bytes = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk)
    total += bytes.length
    if (total > PREVIEW_BODY_LIMIT) throw new PreviewRefusal(413, 'too-large', 'request body is too large')
    chunks.push(bytes)
  }
  if (total === 0) throw new PreviewRefusal(400, 'invalid-request', 'request body must not be empty')
  let parsed
  try {
    parsed = JSON.parse(Buffer.concat(chunks).toString('utf8'))
  } catch {
    throw new PreviewRefusal(400, 'invalid-request', 'request body must be valid JSON')
  }
  if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)
    || Object.keys(parsed).length !== 1 || !Object.hasOwn(parsed, 'path')
    || typeof parsed.path !== 'string') {
    throw new PreviewRefusal(400, 'invalid-request', 'request body must be exactly { path: string }')
  }
  return parsed
}

/**
 * Validate the caller-provided host path without opening anything.
 * @param {string} value
 * @returns {string} resolved absolute path.
 */
function resolvePreviewPath(value) {
  if (value.length === 0 || value.length > PREVIEW_PATH_LIMIT || /[\u0000-\u001f\u007f]/.test(value)) {
    throw new PreviewRefusal(400, 'invalid-path', 'path must be a non-empty absolute .tgz/.tar.gz path without control characters')
  }
  if (!isAbsolute(value)) throw new PreviewRefusal(400, 'invalid-path', 'path must be absolute')
  if (!/\.(?:tgz|tar\.gz)$/i.test(value)) throw new PreviewRefusal(400, 'invalid-path', 'path must end in .tgz or .tar.gz')
  const absolute = resolve(value)
  if (!/\.(?:tgz|tar\.gz)$/i.test(absolute)) throw new PreviewRefusal(400, 'invalid-path', 'path must end in .tgz or .tar.gz')
  return absolute
}

/**
 * Open and read one bounded regular archive. `lstat` rejects a final symlink,
 * directory, device, FIFO or socket before open; `O_NOFOLLOW` and `fstat`
 * re-check the opened object to close the lstat/open race on POSIX.
 * @param {string} path
 * @returns {Promise<Buffer>}
 */
async function readArchiveFile(path) {
  let before
  try {
    before = await lstat(path)
  } catch (error) {
    if (error?.code === 'ENOENT' || error?.code === 'ENOTDIR') throw new PreviewRefusal(404, 'not-found', 'archive was not found')
    throw new PreviewRefusal(400, 'unreadable-path', 'archive cannot be read')
  }
  if (before.isSymbolicLink() || !before.isFile()) {
    throw new PreviewRefusal(400, 'not-regular-file', 'path must name a regular archive file, not a symlink, directory or device')
  }
  if (before.size === 0) throw new PreviewRefusal(400, 'invalid-archive', 'archive is empty')
  if (before.size > PREVIEW_ARCHIVE_LIMIT) throw new PreviewRefusal(413, 'too-large', 'archive is too large')

  let handle
  try {
    handle = await open(path, fsConstants.O_RDONLY | (fsConstants.O_NOFOLLOW ?? 0))
  } catch (error) {
    if (error?.code === 'ENOENT' || error?.code === 'ENOTDIR') throw new PreviewRefusal(404, 'not-found', 'archive was not found')
    if (error?.code === 'ELOOP') throw new PreviewRefusal(400, 'not-regular-file', 'path must not be a symlink')
    throw new PreviewRefusal(400, 'unreadable-path', 'archive cannot be read')
  }
  try {
    const opened = await handle.stat()
    if (!opened.isFile()) throw new PreviewRefusal(400, 'not-regular-file', 'path must name a regular archive file')
    if (opened.size === 0) throw new PreviewRefusal(400, 'invalid-archive', 'archive is empty')
    if (opened.size > PREVIEW_ARCHIVE_LIMIT) throw new PreviewRefusal(413, 'too-large', 'archive is too large')
    const buffer = await handle.readFile()
    if (buffer.length > PREVIEW_ARCHIVE_LIMIT) throw new PreviewRefusal(413, 'too-large', 'archive is too large')
    return buffer
  } finally {
    await handle.close()
  }
}

/**
 * Validate one local update archive as a release of this package: same package
 * name, valid SemVer, declared bundle patch, and — when `currentVersion` is a
 * valid version — strictly newer than it. Pure read-only work: no pnpm, no
 * install, no extraction, no child process.
 *
 * `previewLocalUpdate` is the confirmation step of the 0.2.2 update flow and
 * keeps the newer-version rule; the 0.2.7 version listing passes
 * `currentVersion: null`, because a list of update sources has to name the
 * releases that already exist, old ones included. Nothing downstream changes: a
 * listed older archive still cannot be previewed or installed through these
 * routes, so the listing adds no downgrade path.
 * @param {string} path - absolute host path.
 * @param {string | null} currentVersion - running version, or null to skip the
 *   strictly-newer rule (identity validation only).
 * @returns {Promise<{spec: string, name: string, version: string}>}
 */
/**
 * The archive-identity rules, in one place: same package, valid SemVer, declares a
 * bundle patch, and — unless `currentVersion` is null — strictly newer. `name` and
 * `version` come back for the caller to build its own answer.
 * @param {{ name?: unknown, version?: unknown, dsh?: unknown }} manifest
 * @param {string | null} currentVersion
 * @returns {{ name: string, version: string }}
 */
function validateArchiveIdentity(manifest, currentVersion) {
  if (manifest.name !== LOCAL_UPDATE_PACKAGE) {
    throw new PreviewRefusal(422, 'wrong-package', `archive package must be ${LOCAL_UPDATE_PACKAGE}`)
  }
  if (!isValidSemver(manifest.version)) {
    throw new PreviewRefusal(422, 'invalid-version', 'archive package version must be valid SemVer')
  }
  if (typeof manifest.dsh?.bundle?.patch !== 'string' || manifest.dsh.bundle.patch.trim() === '') {
    throw new PreviewRefusal(422, 'not-bundle', 'archive package must declare a dsh.bundle.patch')
  }
  if (currentVersion !== null) {
    const target = parseSemver(manifest.version)
    const current = parseSemver(currentVersion)
    if (target === undefined || current === undefined || compareSemver(target, current) <= 0) {
      throw new PreviewRefusal(422, 'not-newer', `archive version must be newer than the running ${String(currentVersion)}`)
    }
  }
  return { name: manifest.name, version: manifest.version }
}

async function inspectLocalUpdateArchive(path, currentVersion) {
  const absolute = resolvePreviewPath(path)
  const archive = await readArchiveFile(absolute)
  const manifest = await readArchiveManifest(archive)
  const identity = validateArchiveIdentity(manifest, currentVersion)
  return { spec: `file:${absolute}`, name: identity.name, version: identity.version }
}

/**
 * Inspect a local update archive and enforce same-package, declared-bundle and
 * newer-version invariants. This is pure read-only work: no pnpm, no install,
 * no extraction, no child process. Behaviour is unchanged since 0.2.2.
 * @param {string} path - absolute host path.
 * @param {string} currentVersion - running package version.
 * @returns {Promise<{spec: string, name: string, version: string}>}
 */
export async function previewLocalUpdate(path, currentVersion) {
  return inspectLocalUpdateArchive(path, currentVersion)
}

/**
 * Answer one local-update preview POST. The connection trust fence is applied
 * before method, body, path or archive handling; no install is ever started.
 * @param {object} ctx - Cordis plugin context.
 * @param {import('node:http').IncomingMessage} req
 * @param {import('node:http').ServerResponse} res
 * @param {string | undefined} currentVersion
 */
async function handleLocalUpdatePreview(ctx, req, res, currentVersion, options = {}) {
  const rejection = ctx.connection.requestRejection(req)
  if (rejection !== undefined) {
    res.statusCode = rejection
    res.end()
    return
  }
  if (req.method !== 'POST') {
    res.statusCode = 405
    res.setHeader('Allow', 'POST')
    res.end()
    return
  }
  const contentType = req.headers?.['content-type']
  if (typeof contentType !== 'string' || !/^application\/json(?:\s*;|$)/i.test(contentType)) {
    sendPreviewJson(res, 415, { error: 'unsupported-media-type', message: 'Content-Type must be application/json' })
    return
  }
  try {
    if (currentVersion === undefined) {
      throw new PreviewRefusal(500, 'preview-failed', 'cannot determine the running package version')
    }
    const body = await readPreviewBody(req)
    // The boundary is part of the ROUTE, not of the internal validation primitive: the
    // listing and the remote staging path keep calling the unchanged `previewLocalUpdate`.
    const result = await previewLocalUpdateWithinRoots(body.path, currentVersion, options)
    sendPreviewJson(res, 200, result)
  } catch (error) {
    if (error instanceof PreviewRefusal) {
      sendPreviewJson(res, error.status, { error: error.code, message: error.message })
      return
    }
    sendPreviewJson(res, 500, { error: 'preview-failed', message: 'local update preview failed' })
  }
}

/**
 * Send one JSON preview response without caching.
 * @param {import('node:http').ServerResponse} res
 * @param {number} status
 * @param {object} body
 */
function sendPreviewJson(res, status, body) {
  const payload = JSON.stringify(body)
  res.statusCode = status
  res.setHeader('Content-Type', 'application/json; charset=utf-8')
  res.setHeader('Cache-Control', 'no-store')
  res.setHeader('Content-Length', Buffer.byteLength(payload))
  res.end(payload)
}

// ---------------------------------------------------------------------------
// Local-update discovery: newest verified artifact inside a trusted host root
// ---------------------------------------------------------------------------

/**
 * A failure of the check itself rather than of one candidate: the running
 * version is unusable, or a root that exists cannot be listed. Only these map
 * to a 500. Every candidate fault — missing sidecar, bad digest, symlink,
 * oversize, wrong package, not newer — skips that candidate instead, so one
 * corrupt archive can never hide the good archive below it.
 */
class LatestFailure extends Error {
  /**
   * @param {string} code - internal diagnostic code.
   * @param {string} message - short human-readable explanation.
   */
  constructor(code, message) {
    super(message)
    this.name = 'LatestFailure'
    this.code = code
  }
}

/** Leaf names of the derived official harness workspace layout. */
const ARTIFACTS_DIRECTORY = 'artifacts'
const HARNESS_DIRECTORY = 'deepseek-harness'
const DEFAULT_WORKSPACE_DIRECTORY = 'default-workspace'

/**
 * English and localized spelling of the XDG Documents directory, consulted
 * only when neither `XDG_DOCUMENTS_DIR` nor `~/.config/user-dirs.dirs`
 * answers. `xdg-user-dir DOCUMENTS` is the official lookup behind the
 * harness's own first-use workspace rule
 * (`<Documents>/deepseek-harness/default-workspace`,
 * `@deepseek-ai/dsh-api-workspace-controller/lib/index.js:586,640`); its
 * result is cached in the XDG file, so reading that file derives the same
 * directory without ever starting a child process here.
 */
const DOCUMENTS_LEAVES = ['Documents', '文档']

/** `v<strict SemVer>` version directory; `v0.2` and `v0.2.6-old` never match. */
const VERSION_DIR_PATTERN = new RegExp(`^v(${SEMVER_PATTERN.source.slice(1, -1)})$`)

/**
 * The only file name the scan can offer: this package, gzip tarball, strict
 * SemVer version. `.tar.gz`, other packages (the workspace also archives
 * `local-session-reminder-*`) and loose tarballs beside the root are ignored.
 * The direct preview route enforces the same name and layout for the path it is
 * given, so a `.tar.gz` is never previewed or installed through either route.
 */
const ARTIFACT_FILE_PATTERN = new RegExp(`^local-dsh-model-usage-(${SEMVER_PATTERN.source.slice(1, -1)})\\.tgz$`)

/** Checksum sidecar shipped beside every archive by the packaging standard. */
const SUMS_FILE_NAME = 'SHA256SUMS.txt'
const SUMS_ENTRY_PATTERN = /^([0-9a-fA-F]{64})[ \t]+\*?(.+?)[ \t]*$/
const USER_DIRS_LINE_PATTERN = /^XDG_DOCUMENTS_DIR=(?:"([^"]*)"|'([^']*)'|([^"'\r\n]*))?$/

/** Bounds that make one scan's cost finite whatever the root holds. */
const LATEST_MAX_ENTRIES = 512
const LATEST_MAX_VERSION_DIRS = 32
const LATEST_MAX_CANDIDATES = 64
const LATEST_MAX_VALIDATIONS = 24
const LATEST_TOTAL_READ_LIMIT = 64 * 1024 * 1024
const LATEST_SUMS_LIMIT = 64 * 1024
const LATEST_MAX_ANCESTORS = 6
const USER_DIRS_LIMIT = 16 * 1024

/**
 * Bounds for the 0.2.7 version listing. They are deliberately wider than the
 * newest-artifact check, which can stop at the first good archive: a list of
 * update sources has to see every release the root holds. They are still hard
 * bounds, so the cost of one GET stays finite whatever the directory contains,
 * and hitting one is reported as `truncated: true` rather than silently
 * presented as a complete list.
 */
const VERSIONS_MAX_ENTRIES = 512
const VERSIONS_MAX_VERSION_DIRS = 64
const VERSIONS_MAX_CANDIDATES = 128
const VERSIONS_MAX_VALIDATIONS = 128
const VERSIONS_TOTAL_READ_LIMIT = 96 * 1024 * 1024

/**
 * Whether a value can serve as a scan root. A relative configured path is
 * never resolved against the working directory, so a misconfiguration can
 * only narrow the scan, never widen it.
 * @param {unknown} value
 * @returns {boolean}
 */
function isSaneRootPath(value) {
  return typeof value === 'string'
    && value.length > 0
    && value.length <= PREVIEW_PATH_LIMIT
    && !/[\u0000-\u001f\u007f]/.test(value)
    && isAbsolute(value)
}

/**
 * Classify one candidate root with `lstat`, so a symlinked root is refused
 * rather than followed into a directory the operator never named.
 * @param {string} path
 * @returns {Promise<'ok' | 'missing' | 'symlink' | 'not-a-directory' | 'unreadable'>}
 */
async function checkRootDirectory(path) {
  let info
  try {
    info = await lstat(path)
  } catch (error) {
    if (error?.code === 'ENOENT' || error?.code === 'ENOTDIR') return 'missing'
    if (error?.code === 'EACCES' || error?.code === 'EPERM') return 'unreadable'
    return 'unreadable'
  }
  if (info.isSymbolicLink()) return 'symlink'
  if (!info.isDirectory()) return 'not-a-directory'
  return 'ok'
}

/**
 * Read `~/.config/user-dirs.dirs` if it is a small regular file. Missing or
 * unusable is normal and simply yields no derivation input.
 * @param {string} home
 * @returns {Promise<string | undefined>}
 */
async function readUserDirsText(home) {
  const path = join(home, '.config', 'user-dirs.dirs')
  try {
    const info = await lstat(path)
    if (info.isSymbolicLink() || !info.isFile() || info.size === 0 || info.size > USER_DIRS_LIMIT) return undefined
    return await readFile(path, 'utf8')
  } catch {
    return undefined
  }
}

/**
 * Derive the XDG Documents directory from one `user-dirs.dirs` body, the same
 * `$HOME`-relative form the file itself documents. A directory equal to the
 * home directory is rejected exactly as the harness rejects it.
 * @param {string | undefined} text
 * @param {string} home
 * @returns {string | undefined}
 */
export function documentsFromUserDirs(text, home = homedir()) {
  if (typeof text !== 'string' || text.length === 0 || text.length > USER_DIRS_LIMIT) return undefined
  for (const line of text.split(/\r?\n/)) {
    const match = USER_DIRS_LINE_PATTERN.exec(line.trim())
    if (match === null) continue
    const raw = match[1] ?? match[2] ?? match[3]
    if (typeof raw !== 'string' || raw.length === 0) continue
    const candidate = raw.startsWith('$HOME') ? join(home, raw.slice(5)) : raw
    if (!isAbsolute(candidate)) continue
    const absolute = resolve(candidate)
    if (absolute === resolve(home)) continue
    return absolute
  }
  return undefined
}

/**
 * Ordered list of possible artifact roots, host-side facts only: the row
 * config key, the deployment environment variable, the derived official
 * harness workspace, the working directory's ancestors, and the home-relative
 * Documents spellings. Nothing here reads a request, and a non-absolute
 * configured value is dropped rather than resolved against the cwd.
 * @param {{ config?: Record<string, unknown>, env?: Record<string, string | undefined>,
 *   home?: string, cwd?: string, userDirs?: string }} [options]
 * @returns {string[]} absolute candidate paths, best first, de-duplicated
 */
export function artifactRootCandidates(options = {}) {
  const config = options.config && typeof options.config === 'object' ? options.config : {}
  const env = options.env ?? process.env
  const home = isSaneRootPath(options.home) ? options.home : homedir()
  const cwd = isSaneRootPath(options.cwd) ? options.cwd : process.cwd()
  const out = []
  const seen = new Set()
  const push = (value) => {
    if (typeof value !== 'string') return
    const trimmed = value.trim()
    if (!isSaneRootPath(trimmed) || seen.has(trimmed)) return
    seen.add(trimmed)
    out.push(trimmed)
  }
  push(config[ARTIFACT_ROOT_CONFIG_KEY])
  push(env[ARTIFACT_ROOT_ENV])
  const documents = []
  if (isSaneRootPath(env.XDG_DOCUMENTS_DIR)) documents.push(env.XDG_DOCUMENTS_DIR.trim())
  const derived = documentsFromUserDirs(options.userDirs, home)
  if (derived !== undefined) documents.push(derived)
  for (const leaf of DOCUMENTS_LEAVES) documents.push(join(home, leaf))
  for (const directory of documents) {
    push(join(directory, HARNESS_DIRECTORY, DEFAULT_WORKSPACE_DIRECTORY, ARTIFACTS_DIRECTORY))
  }
  let directory = resolve(cwd)
  for (let depth = 0; depth < LATEST_MAX_ANCESTORS; depth += 1) {
    push(join(directory, ARTIFACTS_DIRECTORY))
    const parent = dirname(directory)
    if (parent === directory) break
    directory = parent
  }
  return out
}

/**
 * First host-side explicit root, whatever its shape: the row config key, then
 * the deployment environment variable. A value that is present but unusable is
 * a deliberate stop, never a reason to scan some other directory the operator
 * did not name, so an explicit root can only narrow the scan.
 * @param {Record<string, unknown>} config
 * @param {Record<string, string | undefined>} env
 * @returns {string | undefined}
 */
function explicitArtifactRoot(config, env) {
  for (const value of [config[ARTIFACT_ROOT_CONFIG_KEY], env[ARTIFACT_ROOT_ENV]]) {
    if (typeof value !== 'string') continue
    const trimmed = value.trim()
    if (trimmed.length > 0) return trimmed
  }
  return undefined
}

/**
 * The host's own artifact roots, each labelled with the fact that produced it.
 *
 * This is the 0.2.11 replacement for `resolveArtifactRoot`. The 0.2.6…0.2.10 helper
 * walked the derived candidates and returned the first directory that happened to
 * exist, which is a default scan: a GET with no input could make this Host list a
 * directory nobody named. That helper is gone. The same derivation is now an
 * ALLOW-LIST, and it only answers the question "may a request name this directory";
 * nothing here opens, lists or stats a single path, so a caller can compute the whole
 * policy with no filesystem at all.
 *
 * Order and narrowing are unchanged from `artifactRootCandidates`: the row-config
 * root first, then the deployment variable, then the derived official harness
 * workspace `artifacts` directories, then the working directory and its ancestors. A
 * value that is present but not an absolute path is dropped rather than resolved
 * against the cwd, so a misconfiguration can only shrink the list. And exactly as in
 * 0.2.10, an explicit root NARROWS: when the row config or the environment names one,
 * the permitted set is that root alone — the derived workspace candidates do not stay
 * on the list behind the operator's back.
 *
 * @param {{ config?: Record<string, unknown>, env?: Record<string, string | undefined>,
 *   home?: string, cwd?: string, userDirs?: string }} [options]
 * @returns {Array<{path: string, origin: 'config' | 'env' | 'workspace'}>}
 */
export function allowedArtifactRoots(options = {}) {
  const config = options.config && typeof options.config === 'object' && !Array.isArray(options.config)
    ? options.config
    : {}
  const env = options.env ?? process.env
  const explicit = explicitArtifactRoot(config, env)
  if (explicit !== undefined) {
    return isSaneRootPath(explicit)
      ? [{ path: explicit, origin: explicit === (typeof config[ARTIFACT_ROOT_CONFIG_KEY] === 'string'
        ? config[ARTIFACT_ROOT_CONFIG_KEY].trim()
        : undefined) ? ARTIFACT_ORIGIN_CONFIG : ARTIFACT_ORIGIN_ENV }]
      : []
  }
  return artifactRootCandidates(options).map(path => ({ path, origin: ARTIFACT_ORIGIN_WORKSPACE }))
}

/**
 * The permitted roots including the one host fact that costs a file: the XDG
 * `user-dirs.dirs` line that says where the localized Documents directory is, which
 * is how the default harness workspace is located at all. This is the SAME bounded
 * read (regular non-symlink file, <= 16 KiB) 0.2.10 performed on every implicit
 * scan; here it happens at most once per activation, and it is not a scan — no
 * artifact directory is listed, opened or stat'ed by it.
 * @param {{ config?: Record<string, unknown>, env?: Record<string, string | undefined>,
 *   home?: string, cwd?: string, userDirs?: string | undefined }} [options]
 * @returns {Promise<Array<{path: string, origin: string}>>}
 */
export async function permittedArtifactRoots(options = {}) {
  const config = options.config && typeof options.config === 'object' && !Array.isArray(options.config)
    ? options.config
    : {}
  const env = options.env ?? process.env
  const home = isSaneRootPath(options.home) ? options.home : homedir()
  // With an explicit root there is nothing to derive, so no file is read at all;
  // the XDG config is consulted only to locate the DEFAULT workspace spelling.
  const skipDerivation = explicitArtifactRoot(config, env) !== undefined
  const userDirs = options.userDirs !== undefined
    ? options.userDirs
    : skipDerivation ? '' : await readUserDirsText(home)
  return allowedArtifactRoots({ ...options, config, env, home, userDirs })
}

/**
 * Wrap a roots computation so the derivation runs at most once and every later
 * request reads the same array. Keeps a refused or answered request free of
 * filesystem work, and keeps `metadata` and `versions` agreeing on one list.
 * @param {() => Promise<Array<{path: string, origin: string}>>} compute
 * @returns {() => Promise<Array<{path: string, origin: string}>>}
 */
function rootsOnce(compute) {
  let cached = null
  return async () => {
    if (cached === null) cached = await compute()
    return cached
  }
}

/**
 * Read the permitted roots out of a handler option: an injected array (unit tests),
 * a cached producer (the activated routes), or the plain host facts.
 * @param {{ config?: unknown, env?: Record<string, string | undefined>,
 *   allowedRoots?: Array<{path: string}> | (() => Promise<Array<{path: string}>>) }} options
 * @returns {Promise<Array<{path: string}>>}
 */
async function resolvePermittedRoots(options) {
  if (Array.isArray(options.allowedRoots)) return options.allowedRoots
  if (typeof options.allowedRoots === 'function') return await options.allowedRoots()
  return permittedArtifactRoots({
    config: options.config && typeof options.config === 'object' && !Array.isArray(options.config)
      ? options.config
      : {},
    env: options.env ?? process.env,
  })
}

/**
 * The two `dir` gates, run in this order and nothing else.
 *
 * `normalizeDirInput` is the syntax pass, run with NO host facts at all, so the
 * 0.2.10-style no-argument call is refused before this plugin even looks at its own
 * configuration:
 * - exactly one `dir` parameter must be present and non-blank → else `dir-required`;
 * - more than one `dir`, or a value that is relative, longer than the preview path
 *   bound, or carrying a control character → `dir-invalid`.
 *
 * `permitPath` is the policy pass, and it is the only gate that needs the allow-list:
 * - the value is canonicalised with `resolve` (no `realpath`, so a symlink is never
 *   followed here) and must be EXACTLY equal to one permitted root → else
 *   `dir-not-allowed`. A trailing slash and a `.` segment are the same directory
 *   after `resolve`; a `..` that leaves a permitted root lands somewhere the list
 *   does not contain and is refused; a symlink spelled differently is a different
 *   path and is refused; a case variant is a different path on this filesystem, so
 *   it is refused too. Nothing widens by following anything.
 *
 * @param {string[] | null} values - every `dir` value in the query, in order.
 * @returns {{ok: true, path: string} | {ok: false, code: string, message: string}}
 */
function normalizeDirInput(values) {
  if (!Array.isArray(values) || values.length === 0) {
    return { ok: false, code: LOCAL_UPDATE_ERROR_DIR_REQUIRED, message: 'an explicit artifact directory is required' }
  }
  if (values.length > 1) {
    return { ok: false, code: LOCAL_UPDATE_ERROR_DIR_INVALID, message: 'exactly one artifact directory must be supplied' }
  }
  const raw = values[0]
  if (typeof raw !== 'string' || raw.trim().length === 0) {
    return { ok: false, code: LOCAL_UPDATE_ERROR_DIR_REQUIRED, message: 'an explicit artifact directory is required' }
  }
  if (!isSaneRootPath(raw)) {
    return { ok: false, code: LOCAL_UPDATE_ERROR_DIR_INVALID, message: 'the artifact directory is not a usable absolute path' }
  }
  return { ok: true, path: resolve(raw) }
}

/**
 * @param {string} wanted - the canonicalised request value, from `normalizeDirInput`.
 * @param {Array<{path: string}>} permitted - `allowedArtifactRoots()` output.
 * @returns {{ok: true, path: string} | {ok: false, code: string, message: string}}
 */
function permitPath(wanted, permitted) {
  const permittedPaths = Array.isArray(permitted) ? permitted : []
  for (const entry of permittedPaths) {
    const path = typeof entry === 'string' ? entry : entry?.path
    if (typeof path !== 'string' || !isSaneRootPath(path)) continue
    if (resolve(path) === wanted) return { ok: true, path: wanted }
  }
  return { ok: false, code: LOCAL_UPDATE_ERROR_DIR_NOT_ALLOWED, message: 'that directory is not one of this host artifact roots' }
}

/**
 * The artifact root a request may be answered for, or a refusal.
 *
 * The kill switch is consulted before any path is examined, so an operator-disabled
 * facility cannot be woken by a well-formed request. Then `dir` must be present
 * explicitly and must be one of `allowedArtifactRoots()`. Only a permitted directory
 * is classified with `lstat`, and a permitted directory that turns out to be missing,
 * symlinked, not a directory or unreadable is an explicit `dir-unavailable`: 0.2.11
 * never silently falls back to another root, because a silent empty answer to an
 * explicitly named directory would hide the reason the check found nothing.
 *
 * @param {{ config?: Record<string, unknown>, env?: Record<string, string | undefined>,
 *   home?: string, cwd?: string, userDirs?: string, values?: string[] | null,
 *   allowedRoots?: Array<{path: string}>,
 *   warn?: (message: string) => void }} options
 * @returns {Promise<{ok: true, path: string, disabled: false}
 *   | {ok: false, status: number, code: string, message: string, disabled?: boolean}>}
 */
export async function resolveExplicitArtifactRoot(options = {}) {
  const warn = typeof options.warn === 'function' ? options.warn : () => {}
  const config = options.config && typeof options.config === 'object' && !Array.isArray(options.config)
    ? options.config
    : {}
  if (config[LATEST_CHECK_CONFIG_KEY] === false) {
    return {
      ok: false,
      status: 200,
      code: LOCAL_UPDATE_REASON_DISABLED,
      message: 'the local artifact listing is switched off',
      disabled: true,
    }
  }
  // Syntax first, with no host facts and no filesystem: the retired 0.2.10 call
  // (no `dir`) is answered here, before a root is even considered.
  const input = normalizeDirInput(options.values)
  if (input.ok === false) {
    warn(`listing refused (${input.code})`)
    return { ok: false, status: 400, code: input.code, message: input.message }
  }
  const permitted = await resolvePermittedRoots(options)
  const decision = permitPath(input.path, permitted)
  if (decision.ok === false) {
    const status = decision.code === LOCAL_UPDATE_ERROR_DIR_NOT_ALLOWED ? 403 : 400
    warn(`listing refused (${decision.code})`)
    return { ok: false, status, code: decision.code, message: decision.message }
  }
  const state = await checkRootDirectory(decision.path)
  if (state !== 'ok') {
    warn(`the permitted artifact root is unusable (${state}): ${decision.path}`)
    return {
      ok: false,
      status: 404,
      code: LOCAL_UPDATE_ERROR_DIR_UNAVAILABLE,
      message: 'the artifact directory is not a listable directory',
    }
  }
  return { ok: true, path: decision.path, disabled: false }
}

/**
 * Read one version directory's `SHA256SUMS.txt`. `null` means "no usable
 * manifest", which is a candidate fault and skips that candidate: an archive
 * the packaging standard never verified must never be offered by a route that
 * claims to verify it.
 * @param {string} sumsPath
 * @param {(message: string) => void} warn
 * @returns {Promise<string | null>}
 */
async function readSumsText(sumsPath, warn) {
  try {
    const info = await lstat(sumsPath)
    if (info.isSymbolicLink() || !info.isFile()) {
      warn(`checksum manifest is not a regular file: ${sumsPath}`)
      return null
    }
    if (info.size === 0 || info.size > LATEST_SUMS_LIMIT) {
      warn(`checksum manifest has an unusable size: ${sumsPath}`)
      return null
    }
    const handle = await open(sumsPath, fsConstants.O_RDONLY | (fsConstants.O_NOFOLLOW ?? 0))
    try {
      const opened = await handle.stat()
      if (!opened.isFile() || opened.size === 0 || opened.size > LATEST_SUMS_LIMIT) return null
      return await handle.readFile('utf8')
    } finally {
      await handle.close()
    }
  } catch (error) {
    if (error?.code === 'ELOOP') warn(`checksum manifest is a symlink: ${sumsPath}`)
    else if (error?.code === 'ENOENT' || error?.code === 'ENOTDIR') warn(`checksum manifest is missing: ${sumsPath}`)
    else warn(`checksum manifest cannot be read: ${sumsPath}`)
    return null
  }
}

/**
 * The `SHA256SUMS.txt` digest recorded for one exact file name. Lines are the
 * portable `<64 hex>  <file name>` form the packaging standard mandates; a
 * leading `*` (binary mode) is tolerated, a path prefix is not.
 * @param {string} text
 * @param {string} fileName
 * @returns {string | undefined} lowercase hex digest
 */
function expectedDigestOf(text, fileName) {
  for (const line of text.split(/\r?\n/)) {
    const match = SUMS_ENTRY_PATTERN.exec(line)
    if (match === null) continue
    if (match[2] !== fileName) continue
    return match[1].toLowerCase()
  }
  return undefined
}

/**
 * Shape-governed discovery shared by both local-update scans.
 *
 * Cheap to expensive, and never trusting the listing: only
 * `<root>/v<semver>/local-dsh-model-usage-<same semver>.tgz` entries whose
 * directory and file are real (non-symlink) entries of the exact type survive,
 * and only when the version in the file name is the version of its directory.
 * Everything else is skipped and logged, so one stray file can never widen the
 * scan. The result is sorted by SemVer precedence, descending, and is *not*
 * verified yet: a caller must still check the digest and the archive identity.
 *
 * `truncated` reports whether a bound stopped the walk early, which lets the
 * version listing admit it may be incomplete instead of implying it is whole.
 *
 * @param {string} root - trusted absolute artifact root, never request input.
 * @param {(message: string) => void} warn
 * @param {{ maxEntries?: number, maxVersionDirs?: number, maxCandidates?: number }} [limits]
 * @returns {Promise<{candidates: Array<{name: string, version: string, parsed: object, path: string, sumsPath: string}>, truncated: boolean} | null>}
 *   `null` when there is nothing to scan; a `LatestFailure` when a root that
 *   exists cannot be listed at all.
 */
/**
 * Which host-allowed artifact root and version directory an archive path belongs to.
 *
 * The answer is only `ok` when the path is EXACTLY
 * `<one allowed root>/v<semver>/local-dsh-model-usage-<the same semver>.tgz`: the same
 * shape-governed layout the read-only listing produces, and nothing wider. It is path
 * arithmetic on `path.relative` (cross-platform, no string prefix tricks: a sibling
 * directory that merely shares a name prefix, a `..` that leaves a root, and any extra or
 * missing level all fail), and it costs no filesystem call and no directory listing.
 *
 * @param {string} absolute - already resolved, already syntax-validated archive path.
 * @param {Array<{path: string}> | string[]} permitted - `allowedArtifactRoots()` output.
 * @returns {{ok: true, root: string, versionDir: string, version: string, fileName: string, sumsPath: string}
 *   | {ok: false, code: string, message: string}}
 */
export function classifyPreviewLocation(absolute, permitted) {
  const entries = Array.isArray(permitted) ? permitted : []
  for (const entry of entries) {
    const rootPath = typeof entry === 'string' ? entry : entry?.path
    if (typeof rootPath !== 'string' || !isSaneRootPath(rootPath)) continue
    const root = resolve(rootPath)
    const rel = relative(root, absolute)
    if (rel === '' || rel.startsWith('..') || isAbsolute(rel)) continue
    const segments = rel.split(sep)
    if (segments.length !== 2) continue
    const directory = VERSION_DIR_PATTERN.exec(segments[0])
    if (directory === null) continue
    const file = ARTIFACT_FILE_PATTERN.exec(segments[1])
    if (file === null) continue
    if (directory[1] !== file[1]) continue
    const versionDir = join(root, segments[0])
    return {
      ok: true,
      root,
      versionDir,
      version: file[1],
      fileName: segments[1],
      sumsPath: join(versionDir, SUMS_FILE_NAME),
    }
  }
  return {
    ok: false,
    code: LOCAL_UPDATE_ERROR_PATH_NOT_ALLOWED,
    message: 'the archive must live in a v<version> directory of one of this host artifact roots',
  }
}

/**
 * The boundary the preview ROUTE enforces: root membership, version-directory layout, a
 * usable `SHA256SUMS.txt` beside the archive, and the digest that manifest records.
 *
 * Why this exists: `versions?dir=` was narrowed to the host's own allow-list, but a direct
 * `POST local-update/preview` still accepted ANY absolute path the caller could name, so
 * the route was a filesystem-read primitive sitting beside the listing. Now the preview
 * accepts only what this host could itself have listed, verified the same way the listing
 * verifies it. This adds no listing capability (at most two `lstat` calls on the exact
 * directories named by the path, never a `readdir`): the layout and root refusals are
 * answered before the archive is opened, while the `422` sums/digest answers are computed
 * from the archive bytes a digest needs. It changes nothing for archives discovered
 * through a listed directory — nor anything on the remote staging path or the official
 * remove-then-install rollback.
 *
 * @param {string} path - the requested absolute archive path.
 * @param {string} currentVersion - the running package version.
 * @param {{ config?: Record<string, unknown>, env?: Record<string, string | undefined>,
 *   allowedRoots?: Array<{path: string}> | (() => Promise<Array<{path: string}>>),
 *   warn?: (message: string) => void }} [options]
 * @returns {Promise<{spec: string, name: string, version: string}>}
 */
export async function previewLocalUpdateWithinRoots(path, currentVersion, options = {}) {
  const warn = typeof options.warn === 'function' ? options.warn : () => {}
  const absolute = resolvePreviewPath(path)
  const location = classifyPreviewLocation(absolute, await resolvePermittedRoots(options))
  if (location.ok === false) {
    warn(`preview refused (${location.code})`)
    throw new PreviewRefusal(403, location.code, location.message)
  }
  // Both levels must be real directories of the roots this host derived — the same
  // classification the listing uses, so a symlinked hop is never followed.
  const rootState = await checkRootDirectory(location.root)
  if (rootState !== 'ok') {
    warn(`preview refused (artifact root ${rootState})`)
    throw new PreviewRefusal(404, LOCAL_UPDATE_ERROR_DIR_UNAVAILABLE, 'the artifact directory is not a usable directory')
  }
  if (await checkRootDirectory(location.versionDir) !== 'ok') {
    throw new PreviewRefusal(404, 'not-found', 'the version directory was not found')
  }
  const archive = await readArchiveFile(absolute)
  const sumsText = await readSumsText(location.sumsPath, warn)
  if (sumsText === null) {
    throw new PreviewRefusal(422, LOCAL_UPDATE_ERROR_SUMS_MISSING,
      'the version directory carries no usable SHA256SUMS.txt for this archive')
  }
  const expected = expectedDigestOf(sumsText, location.fileName)
  if (expected === undefined) {
    throw new PreviewRefusal(422, 'digest-mismatch', 'SHA256SUMS.txt records no digest for this archive')
  }
  const actual = createHash('sha256').update(archive).digest('hex')
  if (actual !== expected) {
    throw new PreviewRefusal(422, 'digest-mismatch', 'the archive digest does not match SHA256SUMS.txt')
  }
  const manifest = await readArchiveManifest(archive)
  const identity = validateArchiveIdentity(manifest, currentVersion)
  return { spec: `file:${absolute}`, name: identity.name, version: identity.version }
}

async function collectVersionCandidates(root, warn, limits = {}) {
  const maxEntries = limits.maxEntries ?? LATEST_MAX_ENTRIES
  const maxVersionDirs = limits.maxVersionDirs ?? LATEST_MAX_VERSION_DIRS
  const maxCandidates = limits.maxCandidates ?? LATEST_MAX_CANDIDATES
  if (!isSaneRootPath(root)) return null
  // Validated here as well as by `resolveExplicitArtifactRoot`, so a direct
  // caller gets the same guarantee: a symlinked or non-directory root is
  // refused rather than followed.
  const rootState = await checkRootDirectory(root)
  if (rootState !== 'ok') {
    warn(`artifact root is unusable (${rootState}): ${root}`)
    return null
  }

  let entries
  let truncated = false
  try {
    entries = await readdir(root, { withFileTypes: true })
  } catch (error) {
    if (error?.code === 'ENOENT' || error?.code === 'ENOTDIR') {
      warn('artifact root disappeared before it could be listed')
      return null
    }
    throw new LatestFailure('root-unreadable', 'artifact root cannot be listed')
  }
  if (entries.length > maxEntries) {
    warn('artifact root holds more entries than the scan lists')
    truncated = true
  }

  const versionDirs = []
  for (const entry of entries.slice(0, maxEntries)) {
    if (versionDirs.length >= maxVersionDirs) {
      warn('artifact root holds more version directories than the scan covers')
      truncated = true
      break
    }
    const match = VERSION_DIR_PATTERN.exec(entry.name)
    if (match === null) continue
    if (!entry.isDirectory() || entry.isSymbolicLink()) {
      warn(`skipped ${entry.name}: a version directory must be a real directory`)
      continue
    }
    versionDirs.push({ version: match[1], path: join(root, entry.name) })
  }

  const candidates = []
  for (const directory of versionDirs) {
    let files
    try {
      files = await readdir(directory.path, { withFileTypes: true })
    } catch {
      warn(`skipped ${directory.path}: cannot be listed`)
      continue
    }
    if (files.length > maxEntries) {
      warn(`skipped late entries of ${directory.path}: too many files`)
      truncated = true
    }
    for (const entry of files.slice(0, maxEntries)) {
      const match = ARTIFACT_FILE_PATTERN.exec(entry.name)
      if (match === null) continue
      if (match[1] !== directory.version) {
        warn(`skipped ${entry.name}: its version does not match the ${directory.path} directory`)
        continue
      }
      if (!entry.isFile() || entry.isSymbolicLink()) {
        warn(`skipped ${entry.name}: not a regular file`)
        continue
      }
      const path = resolve(directory.path, entry.name)
      if (path.length > PREVIEW_PATH_LIMIT) {
        warn(`skipped ${entry.name}: path is too long`)
        continue
      }
      candidates.push({
        name: entry.name,
        version: match[1],
        parsed: parseSemver(match[1]),
        path,
        sumsPath: join(directory.path, SUMS_FILE_NAME),
      })
      if (candidates.length >= maxCandidates) {
        warn('artifact root holds more candidate archives than the scan covers')
        truncated = true
        break
      }
    }
    if (candidates.length >= maxCandidates) break
  }

  candidates.sort((a, b) => {
    const byVersion = compareSemver(b.parsed, a.parsed)
    if (byVersion !== 0) return byVersion
    return a.path < b.path ? -1 : a.path > b.path ? 1 : 0
  })
  return { candidates, truncated }
}

/**
 * Verify one discovered candidate from bytes: the file's own SHA256 against that
 * version directory's `SHA256SUMS.txt`, then the full archive identity
 * validation, so a listed entry is exactly a file the Host has confirmed.
 *
 * @param {{name: string, version: string, path: string, sumsPath: string}} candidate
 * @param {(message: string) => void} warn
 * @param {string | null} currentVersion - running version, or `null` to list
 *   older and equal releases as well (0.2.7 listing only; the preview route
 *   still requires a newer version).
 * @returns {Promise<{status: 'ok', entry: {path: string, spec: string, name: string, version: string}, reason: string | undefined, bytes: number} | {status: 'skip' | 'stop' | 'fatal', entry: undefined, reason: string | undefined, bytes: number}>}
 */
async function verifyVersionCandidate(candidate, warn, currentVersion) {
  const sumsText = await readSumsText(candidate.sumsPath, warn)
  if (sumsText === null) return { status: 'skip', entry: undefined, reason: 'no-sums', bytes: 0 }
  const expected = expectedDigestOf(sumsText, candidate.name)
  if (expected === undefined) {
    warn(`skipped ${candidate.name}: no ${SUMS_FILE_NAME} entry for this exact file name`)
    return { status: 'skip', entry: undefined, reason: 'no-sums-entry', bytes: 0 }
  }

  let buffer
  try {
    // The shared reader: bounded size, `lstat` plus `O_NOFOLLOW` and `fstat`
    // re-check, so a swap between listing and opening is refused.
    buffer = await readArchiveFile(candidate.path)
  } catch (error) {
    if (error instanceof PreviewRefusal) {
      warn(`skipped ${candidate.name}: ${error.code}`)
      return { status: 'skip', entry: undefined, reason: error.code, bytes: 0 }
    }
    return { status: 'fatal', entry: undefined, reason: 'scan-failed', bytes: 0 }
  }
  const bytes = buffer.length

  const actual = createHash('sha256').update(buffer).digest('hex')
  if (actual !== expected) {
    warn(`skipped ${candidate.name}: checksum does not match its ${SUMS_FILE_NAME} entry`)
    return { status: 'skip', entry: undefined, reason: 'digest-mismatch', bytes }
  }

  let preview
  try {
    // Full identity validation on a fresh open, so neither route can offer
    // something the other would refuse.
    preview = await inspectLocalUpdateArchive(candidate.path, currentVersion)
  } catch (error) {
    if (error instanceof PreviewRefusal) {
      warn(`skipped ${candidate.name}: ${error.code}`)
      // Descending order: once a candidate is not newer, nothing below can be.
      const stop = currentVersion !== null && (error.code === 'not-newer' || error.code === 'invalid-version')
      return { status: stop ? 'stop' : 'skip', entry: undefined, reason: error.code, bytes }
    }
    return { status: 'fatal', entry: undefined, reason: 'scan-failed', bytes }
  }

  if (preview.name !== LOCAL_UPDATE_PACKAGE
    || preview.version !== candidate.version
    || preview.spec !== `file:${candidate.path}`) {
    warn(`skipped ${candidate.name}: preview identity does not match its path`)
    return { status: 'skip', entry: undefined, reason: 'identity-mismatch', bytes }
  }
  return {
    status: 'ok',
    reason: undefined,
    bytes,
    entry: {
      path: candidate.path,
      spec: preview.spec,
      name: preview.name,
      version: preview.version,
    },
  }
}

/**
 * Find the newest trustworthy local update archive under one trusted root.
 *
 * 0.2.11 note: no route calls this any more — `GET local-update/latest` is retired
 * and the listing answers `latest` from its own single walk. The function stays as
 * the reference form of the strictly-newer rule, and the tests pin that the two
 * answers agree, so retiring the route changed no selection semantics.
 *
 * Shape first, cheap to expensive, and never trusting the listing: only
 * `<root>/v<semver>/local-dsh-model-usage-<same semver>.tgz` entries whose
 * directory and file are real (non-symlink) entries of the exact type survive.
 * Candidates are then ordered by SemVer precedence, descending, and each is
 * verified from bytes: the file's own SHA256 against that version directory's
 * `SHA256SUMS.txt`, then the complete `previewLocalUpdate` validation, so the
 * answer is exactly what the existing preview route would confirm for the same
 * path. The first candidate that passes everything is returned; a fault skips
 * it and the scan moves to the next lower version. Read-only throughout: no
 * write, no extraction, no child process, no install, no network.
 *
 * @param {string} root - trusted absolute artifact root, never request input.
 * @param {string} currentVersion - running package version.
 * @param {{ warn?: (message: string) => void }} [options]
 * @returns {Promise<{path: string, spec: string, name: string, version: string} | null>}
 */
export async function latestLocalUpdate(root, currentVersion, options = {}) {
  const warn = typeof options.warn === 'function' ? options.warn : () => {}
  if (!isValidSemver(currentVersion)) {
    throw new LatestFailure('unknown-version', 'cannot determine the running package version')
  }
  const collected = await collectVersionCandidates(root, warn)
  if (collected === null) return null
  const { candidates } = collected

  let readBytes = 0
  let validations = 0
  for (const candidate of candidates) {
    if (validations >= LATEST_MAX_VALIDATIONS) {
      warn('candidate budget reached before a trustworthy archive was found')
      break
    }
    if (readBytes >= LATEST_TOTAL_READ_LIMIT) {
      warn('read budget reached before a trustworthy archive was found')
      break
    }
    validations += 1
    const outcome = await verifyVersionCandidate(candidate, warn, currentVersion)
    readBytes += outcome.bytes
    if (outcome.status === 'fatal') throw new LatestFailure(outcome.reason, 'artifact scan failed')
    if (outcome.status === 'stop') break
    if (outcome.status === 'ok') return outcome.entry
  }
  return null
}

/**
 * The complete update-source list of one trusted root, newest first.
 *
 * This is the same scan as `latestLocalUpdate` — the same shape rules, the same
 * `SHA256SUMS.txt` verification, the same archive identity validation — but it
 * does not stop at the first hit and it does not require the archive to be
 * newer than the running version: the point of the list is to show the operator
 * every local release that this Host has verified, old, current and new alike.
 *
 * Listing is not offering. Each entry carries exactly what the preview route
 * would return for the same path *if* it were newer; an entry equal to or older
 * than the running version stays refused by preview, and switching to it is the
 * official `dsh plugin remove` + `add` sequence. Read-only throughout: no write,
 * no extraction, no child process, no install, no network.
 *
 * @param {string} root - trusted absolute artifact root, never request input.
 * @param {string} currentVersion - running package version.
 * @param {{ warn?: (message: string) => void }} [options]
 * @returns {Promise<{versions: Array<{path: string, spec: string, name: string, version: string}>, truncated: boolean}>}
 */
export async function versionsLocalUpdate(root, currentVersion, options = {}) {
  const warn = typeof options.warn === 'function' ? options.warn : () => {}
  if (!isValidSemver(currentVersion)) {
    throw new LatestFailure('unknown-version', 'cannot determine the running package version')
  }
  const collected = await collectVersionCandidates(root, warn, {
    maxEntries: VERSIONS_MAX_ENTRIES,
    maxVersionDirs: VERSIONS_MAX_VERSION_DIRS,
    maxCandidates: VERSIONS_MAX_CANDIDATES,
  })
  if (collected === null) return { versions: [], truncated: false }
  const { candidates } = collected
  let truncated = collected.truncated

  const versions = []
  let readBytes = 0
  let validations = 0
  for (const candidate of candidates) {
    if (validations >= VERSIONS_MAX_VALIDATIONS) {
      warn('candidate budget reached; the version list may be incomplete')
      truncated = true
      break
    }
    if (readBytes >= VERSIONS_TOTAL_READ_LIMIT) {
      warn('read budget reached; the version list may be incomplete')
      truncated = true
      break
    }
    validations += 1
    // `null` current version: verify the identity of every release, never the
    // upgrade direction. The newer-than-running rule still guards preview.
    const outcome = await verifyVersionCandidate(candidate, warn, null)
    readBytes += outcome.bytes
    if (outcome.status === 'fatal') throw new LatestFailure(outcome.reason, 'artifact scan failed')
    if (outcome.status === 'ok') versions.push(outcome.entry)
  }
  return { versions, truncated }
}

/**
 * The newest entry of a verified listing, in the exact sense the retired
 * `latestLocalUpdate` used: the highest version strictly newer than the running one,
 * or `null`. The listing is already ordered by SemVer precedence descending and every
 * entry in it passed the same checksum and identity validation, so this picks the
 * archive `GET local-update/latest` would have named — from the walk this request
 * already did, never a second one.
 * @param {Array<{version: string}>} versions
 * @param {string} currentVersion
 * @returns {{version: string} | null}
 */
function newestEntry(versions, currentVersion) {
  const current = parseSemver(currentVersion)
  if (current === undefined || !Array.isArray(versions)) return null
  for (const entry of versions) {
    const parsed = parseSemver(entry?.version)
    if (parsed !== undefined && compareSemver(parsed, current) > 0) return entry
  }
  return null
}

/**
 * Build one versions response body. `source.path` is the permitted directory the list
 * came from, or `null` when nothing was walked; the shape is the same either way, so
 * the page never has to guess which keys exist. `reason` is null for a real listing and
 * `'disabled'` for a kill-switch answer.
 * @param {string | null} path
 * @param {string} currentVersion
 * @param {{versions: Array<object>, truncated: boolean}} listing
 * @param {{latest?: object | null, reason?: string | null}} [extras]
 */
function versionsPayload(path, currentVersion, listing, extras = {}) {
  return {
    source: { kind: UPDATE_SOURCE_KIND, path },
    currentVersion,
    latest: extras.latest === undefined ? null : extras.latest,
    versions: listing.versions,
    truncated: listing.truncated,
    reason: extras.reason === undefined ? null : extras.reason,
  }
}

/**
 * Answer the retired newest-artifact GET. 0.2.11 removed the implicit scan, and this
 * path exists only to say so precisely: fence, then 410 `{ error: 'retired' }` for
 * every method, with no `resolveArtifactRoot`, no `readdir`, no `lstat` and no
 * archive read behind it. A 410 is chosen over an unregistered path so a stale page
 * gets a stable machine-readable refusal instead of an HTML 404, and so the
 * retirement is visible to the route-table tests.
 * @param {object} ctx - Cordis plugin context.
 * @param {import('node:http').IncomingMessage} req
 * @param {import('node:http').ServerResponse} res
 */
async function handleLocalUpdateLatest(ctx, req, res) {
  const rejection = ctx.connection.requestRejection(req)
  if (rejection !== undefined) {
    res.statusCode = rejection
    res.end()
    return
  }
  sendPreviewJson(res, 410, {
    error: LOCAL_UPDATE_ERROR_RETIRED,
    message: 'the implicit newest-artifact check is retired; list one explicit artifact directory instead',
  })
}

/**
 * Answer one current-version metadata GET: what a page needs to label rows and to
 * offer an explicit directory source, computed with no artifact-directory access.
 * The running version is the one read from this package's own manifest at activation;
 * `allowedRoots` is the host's own derivation. No `readdir`, no archive read, no
 * install, no network.
 * @param {object} ctx - Cordis plugin context.
 * @param {import('node:http').IncomingMessage} req
 * @param {import('node:http').ServerResponse} res
 * @param {{ config: unknown, currentVersion: string | undefined,
 *   env?: Record<string, string | undefined>,
 *   allowedRoots?: Array<{path: string}> | (() => Promise<Array<{path: string}>>),
 *   warn?: (message: string) => void }} options
 */
async function handleLocalUpdateMetadata(ctx, req, res, options) {
  const rejection = ctx.connection.requestRejection(req)
  if (rejection !== undefined) {
    res.statusCode = rejection
    res.end()
    return
  }
  if (req.method !== 'GET') {
    res.statusCode = 405
    res.setHeader('Allow', 'GET')
    res.end()
    return
  }
  try {
    const config = options.config && typeof options.config === 'object' && !Array.isArray(options.config)
      ? options.config
      : {}
    if (!isValidSemver(options.currentVersion)) {
      throw new LatestFailure('unknown-version', 'cannot determine the running package version')
    }
    sendPreviewJson(res, 200, {
      package: LOCAL_UPDATE_PACKAGE,
      currentVersion: options.currentVersion,
      discovery: LOCAL_UPDATE_DISCOVERY,
      localUpdateCheck: config[LATEST_CHECK_CONFIG_KEY] !== false,
      allowedRoots: await resolvePermittedRoots({ config, env: options.env ?? process.env, allowedRoots: options.allowedRoots }),
    })
  } catch (error) {
    const message = error instanceof LatestFailure
      ? error.message
      : 'local update metadata unavailable'
    sendPreviewJson(res, 500, { error: LOCAL_UPDATE_ERROR_METADATA_FAILED, message })
  }
}

/**
 * Answer one explicit-directory listing GET. The connection trust fence runs before
 * the method check, and the method check runs before any path is examined, so an
 * untrusted request never reaches the filesystem. Unlike 0.2.10 this route has no
 * default root: `dir` must be supplied explicitly, must be one of this host's own
 * artifact roots, and a refusal costs no filesystem call at all.
 * @param {object} ctx - Cordis plugin context.
 * @param {import('node:http').IncomingMessage} req
 * @param {import('node:http').ServerResponse} res
 * @param {{ config: unknown, currentVersion: string | undefined,
 *   env?: Record<string, string | undefined>,
 *   allowedRoots?: Array<{path: string}> | (() => Promise<Array<{path: string}>>),
 *   warn?: (message: string) => void }} options
 */
async function handleLocalUpdateVersions(ctx, req, res, options) {
  const rejection = ctx.connection.requestRejection(req)
  if (rejection !== undefined) {
    res.statusCode = rejection
    res.end()
    return
  }
  if (req.method !== 'GET') {
    res.statusCode = 405
    res.setHeader('Allow', 'GET')
    res.end()
    return
  }
  const warn = typeof options.warn === 'function' ? options.warn : () => {}
  try {
    const config = options.config && typeof options.config === 'object' && !Array.isArray(options.config)
      ? options.config
      : {}
    // The response always names the running version, including the kill-switch
    // answer, so a version this Host cannot read is an internal failure here and
    // never an empty string handed to the page.
    if (!isValidSemver(options.currentVersion)) {
      throw new LatestFailure('unknown-version', 'cannot determine the running package version')
    }
    let values = null
    try {
      values = new URL(req.url ?? LOCAL_UPDATE_VERSIONS_PATH, 'http://dsh.invalid').searchParams
        .getAll(LOCAL_UPDATE_DIR_PARAM)
    } catch {
      values = []
    }
    const root = await resolveExplicitArtifactRoot({
      config,
      env: options.env ?? process.env,
      allowedRoots: options.allowedRoots,
      values,
      warn,
    })
    if (root.ok === false) {
      if (root.disabled === true) {
        sendPreviewJson(res, 200, versionsPayload(null, options.currentVersion,
          { versions: [], truncated: false }, { reason: LOCAL_UPDATE_REASON_DISABLED }))
        return
      }
      sendPreviewJson(res, root.status, { error: root.code, message: root.message })
      return
    }
    const listing = await versionsLocalUpdate(root.path, options.currentVersion, { warn })
    sendPreviewJson(res, 200, versionsPayload(root.path, options.currentVersion, listing, {
      latest: newestEntry(listing.versions, options.currentVersion),
    }))
  } catch (error) {
    const message = error instanceof LatestFailure
      ? error.message
      : 'local update version listing failed'
    sendPreviewJson(res, 500, { error: LOCAL_UPDATE_ERROR_VERSIONS_FAILED, message })
  }
}

// ---------------------------------------------------------------------------
// Remote-update preview: one bounded HTTPS fetch into a private staging
// directory, then the exact archive validation the local preview already does
// ---------------------------------------------------------------------------

/** A transport failure with the stable code the route reports it as. */
class RemoteTransportError extends Error {
  /**
   * @param {string} code - `unreachable`, `timeout` or `too-large`.
   * @param {string} [detail] - diagnostics for the log only, never the response.
   */
  constructor(code, detail) {
    super(detail ?? `remote ${code}`)
    this.name = 'RemoteTransportError'
    this.remoteCode = code
  }
}

/** Refuse anything that is not a plain IPv4 or IPv6 address. */
function addressGroups(ip) {  const text = ip.toLowerCase().trim().replace(/^\[|\]$/g, '')
  if (text.includes('%')) return null
  const embedded = /(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(text)
  let tail = null
  let body = text
  if (embedded !== null) {
    const octets = embedded.slice(1).map(Number)
    if (octets.some((part) => part > 255)) return null
    tail = [(octets[0] << 8) | octets[1], (octets[2] << 8) | octets[3]]
    body = text.slice(0, embedded.index)
  }
  if (body.includes('.')) return null
  const halves = body.split('::')
  if (halves.length > 2) return null
  const head = halves[0] === '' ? [] : halves[0].split(':')
  const last = halves.length === 2
    ? (halves[1] === '' ? [] : halves[1].split(':'))
    : []
  if ([...head, ...last].some((group) => !/^[0-9a-f]{1,4}$/.test(group))) return null
  const parsedHead = head.map((group) => Number.parseInt(group, 16))
  const parsedLast = [...last, ...(tail ?? [])].map((group) => (typeof group === 'number' ? group : Number.parseInt(group, 16)))
  const missing = 8 - parsedHead.length - parsedLast.length
  if (halves.length === 1 && missing !== 0) return null
  if (missing < 0) return null
  return [...parsedHead, ...Array(missing).fill(0), ...parsedLast]
}

/**
 * Whether an IP literal names a private, reserved or otherwise unreachable-by-
 * design range. Used as the SSRF fence: a name that resolves to any of these is
 * refused before a socket opens, and every redirect hop is checked again.
 * @param {unknown} ip - IPv4 dotted-quad or IPv6 text form.
 * @returns {boolean} true when the address must not be contacted.
 */
export function isBlockedIpAddress(ip) {
  if (typeof ip !== 'string' || ip.length === 0) return true
  const version = isIP(ip.trim())
  if (version === 0) return true
  if (version === 4) {
    const parts = ip.trim().split('.')
    if (parts.length !== 4 || parts.some((part) => !/^\d{1,3}$/.test(part))) return true
    const [a, b, c, d] = parts.map(Number)
    return blockedIpv4Octets(a, b, c, d)
  }
  const groups = addressGroups(ip)
  if (groups === null) return true
  if (groups.every((group) => group === 0)) return true
  if (groups.slice(0, 7).every((group) => group === 0) && groups[7] === 1) return true
  const first = groups[0]
  if ((first & 0xfe00) === 0xfc00) return true
  if ((first & 0xffc0) === 0xfe80) return true
  if ((first & 0xff00) === 0xff00) return true
  if (first === 0x2002) return true
  if (first === 0x2001 && groups[1] === 0x0db8) return true
  if (groups.slice(0, 5).every((group) => group === 0) && (groups[5] === 0xffff || groups[5] === 0x0000)) {
    // An embedded IPv4 address (v4-mapped, or the deprecated v4-compatible form)
    // is judged by the IPv4 rules, never as a global v6 destination.
    return blockedIpv4Octets(groups[6] >> 8, groups[6] & 255, groups[7] >> 8, groups[7] & 255)
  }
  return false
}

/** The range test for one IPv4 address given as four octets. */
function blockedIpv4Octets(a, b, c, d) {
  if (a === undefined || b === undefined || c === undefined || d === undefined) return true
  if (![a, b, c, d].every((part) => Number.isInteger(part) && part >= 0 && part <= 255)) return true
  if (a === 0 || a === 10 || a === 127) return true
  if (a === 100 && b >= 64 && b <= 127) return true
  if (a === 169 && b === 254) return true
  if (a === 172 && b >= 16 && b <= 31) return true
  if (a === 192 && (b === 0 || b === 168)) return true
  if (a === 198 && (b === 18 || b === 19 || b === 51)) return true
  if (a === 203 && b === 0) return true
  if (a >= 224) return true
  return false
}

/**
 * Validate one remote address against the policy and return the pieces the fetch
 * and the response need. Only the origin and pathname are ever returned for
 * display: a query string can hold a signature or a token and is never echoed.
 * @param {string} raw - the address as typed, or a redirect target.
 * @param {{hosts: string[], isRedirect?: boolean}} policy
 * @returns {{href: string, host: string, path: string}}
 */
export function classifyRemoteUrl(raw, policy) {
  const invalid = (reason) => new PreviewRefusal(400, 'invalid-url', reason)
  if (typeof raw !== 'string') throw invalid('the address must be a string')
  const text = raw.trim()
  if (text.length === 0 || text.length > REMOTE_URL_LIMIT) {
    throw invalid('the address must be non-empty and within the length limit')
  }
  if (/[\u0000-\u001f\u007f\s]/.test(text)) throw invalid('the address must not contain control characters or spaces')
  let url
  try {
    url = new URL(text)
  } catch {
    throw invalid('the address is not a URL')
  }
  if (url.protocol !== 'https:') throw invalid('only an https address is accepted')
  const authority = text.slice(text.indexOf('://') + 3).split(/[/?#]/)[0]
  if (authority.includes('@')) throw invalid('the address must not carry access information')
  if (url.port !== '' && url.port !== '443') throw invalid('only the default https port is accepted')
  const host = url.hostname.toLowerCase().replace(/\.$/, '').replace(/^\[|\]$/g, '')
  if (host === '') throw invalid('the address names no host')
  if (isIP(host) !== 0) throw invalid('a bare IP address is not accepted; name the host')
  if (LOCAL_ONLY_HOST_SUFFIXES.some((suffix) => host.endsWith(suffix))) throw invalid('the host name is not usable here')
  const allowed = Array.isArray(policy?.hosts) ? policy.hosts : []
  if (!allowed.includes(host)) throw invalid('the host is not in the configured remote allowlist')
  const path = url.pathname
  if (policy?.isRedirect === true) {
    return { href: `${url.origin}${path}${url.search}`, host, path }
  }
  if (!TARBALL_NAME.test(path)) {
    if (host === 'github.com' && GITHUB_PAGE_SHAPE.test(path)) {
      throw new PreviewRefusal(400, 'unsupported-form', 'paste the exact release asset download link, not the repository or release page')
    }
    throw invalid('the archive name must end in .tgz or .tar.gz')
  }
  if (host === 'github.com' && !GITHUB_RELEASE_ASSET.test(path)) {
    throw new PreviewRefusal(400, 'unsupported-form', 'only a github.com release asset download link is accepted')
  }
  return { href: `${url.origin}${path}${url.search}`, host, path }
}

/** Read the remote row-config keys into bounded, normalized values. */
export function normalizeRemoteConfig(config = {}, env = process.env) {
  const rawHosts = Array.isArray(config?.[REMOTE_HOSTS_CONFIG_KEY]) ? config[REMOTE_HOSTS_CONFIG_KEY] : []
  const hosts = [...new Set(rawHosts
    .filter((entry) => typeof entry === 'string' && !entry.includes('*') && !entry.includes('@'))
    .map((entry) => entry.trim().toLowerCase().replace(/^\[|\]$/g, ''))
    .filter((entry) => /^[a-z0-9][a-z0-9._-]{0,252}$/.test(entry) && entry.includes('.')))]
  const maxBytes = clampNumber(config?.[REMOTE_BYTES_CONFIG_KEY], REMOTE_MAX_BYTES_CEILING, 1024, REMOTE_MAX_BYTES_CEILING)
  const timeoutMs = clampNumber(config?.[REMOTE_TIMEOUT_CONFIG_KEY], REMOTE_CONNECT_TIMEOUT_MS, 3000, REMOTE_TIMEOUT_CEILING_MS)
  const pins = {}
  const rawPins = config?.[REMOTE_PINS_CONFIG_KEY]
  if (rawPins !== null && typeof rawPins === 'object' && !Array.isArray(rawPins)) {
    for (const [version, digest] of Object.entries(rawPins)) {
      if (isValidSemver(version) && typeof digest === 'string' && /^[0-9a-f]{64}$/i.test(digest.trim())) {
        pins[version] = digest.trim().toLowerCase()
      }
    }
  }
  return {
    enabled: config?.[REMOTE_ENABLED_CONFIG_KEY] === true,
    hosts: hosts.length > 0 ? hosts : [...REMOTE_DEFAULT_HOSTS],
    configuredHosts: hosts,
    maxBytes,
    timeoutMs,
    pins,
    proxyConfigured: PROXY_ENV_KEYS.some((key) => typeof env?.[key] === 'string' && env[key].trim() !== ''),
  }
}

/** Clamp a row-config number, falling back to the default for anything unusable. */
function clampNumber(value, fallback, floor, ceiling) {
  const numeric = typeof value === 'number' ? value : Number(value)
  if (!Number.isFinite(numeric)) return fallback
  return Math.min(Math.max(Math.trunc(numeric), floor), ceiling)
}

/** Resolve a host name and drop every address the fence refuses. */
async function resolveAllowedRecords(hostname) {
  const records = await dns.lookup(hostname, { all: true, verbatim: true })
  const list = Array.isArray(records) ? records : [records]
  return list
    .map((record) => (typeof record === 'string' ? { address: record } : record))
    .filter((record) => typeof record?.address === 'string')
}

/**
 * Build the resolver handed to the socket: it runs on every connect, so the
 * address actually contacted is one the fence accepted, and a name that answers
 * with both a public and an internal address cannot be steered to the latter.
 * @param {(hostname: string) => Promise<Array<{address: string}>>} [resolveRecords]
 * @returns {(hostname: string, options: object, callback: Function) => void}
 */
export function makeGuardedLookup(resolveRecords = resolveAllowedRecords) {
  return (hostname, options, callback) => {
    const done = (error, value, family) => {
      if (typeof options === 'function') options(error, value)
      else callback(error, value, family)
    }
    resolveAllowedGuarded(hostname, options, resolveRecords).then((result) => {
      if (result.all) done(null, result.records, undefined)
      else done(null, result.address, result.family)
    }, (error) => done(error))
  }
}

async function resolveAllowedGuarded(hostname, options, resolveRecords) {
  const wantAll = options === true || (options && options.all === true)
  const records = await resolveRecords(hostname)
  const allowed = records.filter((record) => !isBlockedIpAddress(record.address))
  if (allowed.length === 0) {
    const error = new Error('the host name resolves to an address this plugin will not contact')
    error.remoteCode = 'address-blocked'
    throw error
  }
  const first = allowed[0]
  return wantAll
    ? { all: true, records: allowed.map((record) => ({ address: record.address, family: isIP(record.address) })) }
    : { all: false, address: first.address, family: isIP(first.address) }
}

/**
 * Fetch one https URL with a hard byte cap and a hard deadline. Redirects are
 * `manual` at the caller: this reads exactly one response.
 * @param {{href: string, maxBytes: number, timeoutMs: number, lookup?: Function}} request
 * @returns {Promise<{status: number, headers: object, body: Buffer}>}
 */
export function httpsTransport({ href, maxBytes, timeoutMs, lookup }) {
  return new Promise((resolvePromise, rejectPromise) => {
    let url
    try {
      url = new URL(href)
    } catch {
      rejectPromise(new RemoteTransportError('unreachable'))
      return
    }
    const chunks = []
    let received = 0
    let settled = false
    let request
    const deadline = setTimeout(() => reject(new RemoteTransportError('timeout')), timeoutMs)
    const settle = (fn, value) => {
      if (settled) return
      settled = true
      clearTimeout(deadline)
      fn(value)
    }
    const reject = (error) => settle(rejectPromise, error)
    const fail = (code) => {
      try {
        request?.destroy()
      } catch {
        // The socket is already gone; the answer stands.
      }
      reject(new RemoteTransportError(code))
    }
    request = https.get({
      protocol: 'https:',
      hostname: url.hostname,
      port: 443,
      path: `${url.pathname}${url.search}`,
      servername: url.hostname.toLowerCase(),
      headers: {
        accept: 'application/octet-stream',
        'accept-encoding': 'identity',
        'user-agent': 'dsh-model-usage/remote-preview',
      },
      timeout: timeoutMs,
      ...lookup === undefined ? {} : { lookup },
    }, (response) => {
      const declared = Number(response.headers?.['content-length'])
      if (Number.isFinite(declared) && declared > maxBytes) {
        fail('too-large')
        return
      }
      response.on('data', (chunk) => {
        received += chunk.length
        if (received > maxBytes) {
          fail('too-large')
          return
        }
        chunks.push(chunk)
      })
      response.on('error', () => fail('unreachable'))
      response.on('aborted', () => fail('unreachable'))
      response.on('end', () => settle(resolvePromise, {
        status: Number(response.statusCode ?? 0),
        headers: response.headers ?? {},
        body: Buffer.concat(chunks),
      }))
    })
    request.on('timeout', () => fail('timeout'))
    request.on('error', (error) => {
      if (error?.remoteCode === 'address-blocked') {
        settle(rejectPromise, error)
        return
      }
      fail('unreachable')
    })
  })
}

/** Translate a transport failure into the route's stable refusal. */
function remoteRefusal(error) {
  if (error instanceof PreviewRefusal) return error
  if (error?.remoteCode === 'too-large') {
    return new PreviewRefusal(413, 'too-large', 'the remote archive is larger than the configured limit')
  }
  if (error?.remoteCode === 'address-blocked') {
    return new PreviewRefusal(400, 'address-blocked', 'the host name resolves to an address this plugin will not contact')
  }
  return new PreviewRefusal(502, 'remote-unreachable', 'the remote archive could not be reached')
}

/** Name the staged archive from its verified identity and digest only. */
function stagedArchiveName(version, sha256) {
  return `local-dsh-model-usage-${version}-${sha256}.tgz`
}

/** Create or check the private staging directory, refusing a symlink or a file. */
async function ensureStagingDir(dir) {
  try {
    await mkdir(dir, { recursive: true, mode: 0o700 })
  } catch {
    // Re-read below: an existing directory with tight bits is fine.
  }
  let stat
  try {
    stat = await lstat(dir)
  } catch {
    throw new PreviewRefusal(503, 'staging-unavailable', 'the staging directory cannot be prepared')
  }
  if (stat.isSymbolicLink() || !stat.isDirectory()) {
    throw new PreviewRefusal(503, 'staging-unavailable', 'the staging path is not a directory of this plugin')
  }
  if ((stat.mode & 0o077) !== 0) {
    try {
      await chmod(dir, 0o700)
    } catch {
      throw new PreviewRefusal(503, 'staging-unavailable', 'the staging directory permissions could not be tightened')
    }
  }
  return dir
}

/** Remove this plugin's own temporary downloads older than the stale window. */
async function cleanStaleTempFiles(dir, nowMs, warn) {
  let entries
  try {
    entries = await readdir(dir)
  } catch {
    return
  }
  let scanned = 0
  for (const entry of entries) {
    if (scanned >= REMOTE_TEMP_SCAN_LIMIT) break
    scanned += 1
    if (!entry.startsWith('.part-') || !entry.endsWith('.tmp')) continue
    try {
      const stat = await lstat(join(dir, entry))
      if (!stat.isFile() || nowMs - stat.mtimeMs <= REMOTE_TEMP_STALE_MS) continue
      await rm(join(dir, entry), { force: true })
      warn?.(`removed a stale temporary download (${entry})`)
    } catch {
      // Cleanup is best effort and never fails a request.
    }
  }
}

/** Whether a staged archive already holds exactly these bytes. */
async function stagedDigestMatches(path, sha256, maxBytes) {
  try {
    const stat = await lstat(path)
    if (stat.isSymbolicLink() || !stat.isFile() || stat.size > maxBytes) return false
    const buffer = await readFile(path)
    return buffer.length <= maxBytes && createHash('sha256').update(buffer).digest('hex') === sha256
  } catch {
    return false
  }
}

/**
 * Fetch one remote archive, stage it in this plugin's private directory, and
 * validate it with the unchanged local-preview rules. Returns the same
 * `{ spec, name, version }` the local preview answers with, plus the provenance
 * the page confirms against. Nothing is extracted, installed, or executed.
 * @param {string} rawUrl - the https address as typed.
 * @param {string} currentVersion - the running package version.
 * @param {{policy?: object, stagingDir: string, transport?: Function,
 *   resolveRecords?: Function, now?: () => number, warn?: (m: string) => void,
 *   allowProxy?: boolean}} options
 * @returns {Promise<{spec: string, name: string, version: string,
 *   source: {kind: string, host: string, path: string},
 *   archive: {filename: string, bytes: number, sha256: string, reused: boolean}}>}
 */
export async function previewRemoteUpdate(rawUrl, currentVersion, options) {
  const policy = options?.policy ?? normalizeRemoteConfig(options?.config, options?.env)
  if (policy.proxyConfigured && options?.allowProxy !== true) {
    throw new PreviewRefusal(502, 'proxy-unsupported', 'a proxy is configured on this host; the remote check does not bypass it')
  }
  if (!Array.isArray(policy.hosts) || policy.hosts.length === 0) {
    throw new PreviewRefusal(503, 'remote-disabled', 'no remote host is configured for update previews')
  }
  const stagingDir = options?.stagingDir
  if (typeof stagingDir !== 'string' || stagingDir.length === 0) {
    throw new PreviewRefusal(503, 'staging-unavailable', 'the staging directory is not configured')
  }
  const transport = options?.transport ?? httpsTransport
  const lookup = makeGuardedLookup(options?.resolveRecords ?? resolveAllowedRecords)
  const now = options?.now ?? (() => Date.now())
  const warn = options?.warn
  let current = classifyRemoteUrl(rawUrl, { hosts: policy.hosts })
  let response
  for (let hop = 0; ; hop += 1) {
    let answer
    try {
      answer = await transport({
        href: current.href,
        maxBytes: policy.maxBytes,
        timeoutMs: policy.timeoutMs,
        ...lookup === undefined ? {} : { lookup },
      })
    } catch (error) {
      throw remoteRefusal(error)
    }
    const status = Number(answer?.status ?? 0)
    if (status >= 300 && status < 400) {
      if (hop >= REMOTE_MAX_REDIRECTS) {
        throw new PreviewRefusal(502, 'remote-unreachable', 'the remote host redirected too many times')
      }
      const location = answer?.headers?.location
      if (typeof location !== 'string' || location.trim() === '') {
        throw new PreviewRefusal(502, 'remote-unreachable', 'the remote redirect was unusable')
      }
      let next
      try {
        next = new URL(location, current.href).href
      } catch {
        throw new PreviewRefusal(502, 'remote-unreachable', 'the remote redirect was unusable')
      }
      current = classifyRemoteUrl(next, { hosts: policy.hosts, isRedirect: true })
      continue
    }
    response = answer
    break
  }
  const status = Number(response?.status ?? 0)
  if (status === 404 || status === 410) {
    throw new PreviewRefusal(404, 'remote-not-found', 'the remote archive was not found')
  }
  if (status >= 400) {
    throw new PreviewRefusal(502, 'remote-unreachable', 'the remote host did not return the archive')
  }
  if (status < 200 || status >= 300) {
    throw new PreviewRefusal(422, 'invalid-archive', 'the remote host did not return an archive')
  }
  const archive = Buffer.isBuffer(response.body) ? response.body : Buffer.alloc(0)
  if (archive.length === 0) throw new PreviewRefusal(422, 'invalid-archive', 'the downloaded archive is empty')
  if (archive.length > policy.maxBytes) {
    throw new PreviewRefusal(413, 'too-large', 'the remote archive is larger than the configured limit')
  }
  const sha256 = createHash('sha256').update(archive).digest('hex')
  // Read the manifest once to learn the version the staged name is built from;
  // the authoritative decision is still the on-disk validation below.
  const manifest = await readArchiveManifest(archive)
  if (manifest.name !== LOCAL_UPDATE_PACKAGE) {
    throw new PreviewRefusal(422, 'wrong-package', `archive package must be ${LOCAL_UPDATE_PACKAGE}`)
  }
  if (!isValidSemver(manifest.version)) {
    throw new PreviewRefusal(422, 'invalid-version', 'archive package version must be valid SemVer')
  }
  const pin = policy.pins?.[manifest.version]
  if (typeof pin === 'string' && pin !== sha256) {
    throw new PreviewRefusal(422, 'digest-mismatch', 'the archive digest does not match the digest pinned for that version')
  }
  const filename = stagedArchiveName(manifest.version, sha256)
  await ensureStagingDir(stagingDir)
  await cleanStaleTempFiles(stagingDir, now(), warn)
  const staged = join(stagingDir, filename)
  let reused = await stagedDigestMatches(staged, sha256, policy.maxBytes)
  if (!reused) {
    const temp = join(stagingDir, `.part-${randomBytes(6).toString('hex')}.tmp`)
    let handle
    try {
      handle = await open(temp, fsConstants.O_WRONLY | fsConstants.O_CREAT | fsConstants.O_EXCL
        | (fsConstants.O_NOFOLLOW ?? 0), 0o600)
      await handle.writeFile(archive)
    } catch (error) {
      if (error instanceof PreviewRefusal) throw error
      throw new PreviewRefusal(503, 'staging-unavailable', 'the staging directory is not writable')
    } finally {
      await handle?.close?.()
    }
    try {
      await chmod(temp, 0o600)
      await rename(temp, staged)
    } catch {
      await rm(temp, { force: true }).catch(() => {})
      throw new PreviewRefusal(503, 'staging-unavailable', 'the staged archive could not be put in place')
    }
  }
  // Same-package, valid SemVer, declared bundle, strictly newer — re-read from
  // disk, exactly as the local preview route validates a caller-named archive.
  let verified
  try {
    verified = await inspectLocalUpdateArchive(staged, currentVersion)
  } catch (error) {
    await rm(staged, { force: true }).catch(() => {})
    throw error
  }
  return {
    spec: verified.spec,
    name: verified.name,
    version: verified.version,
    source: { kind: REMOTE_UPDATE_SOURCE_KIND, host: current.host, path: current.path },
    archive: { filename, bytes: archive.length, sha256, reused },
  }
}

/**
 * Read a JSON remote-preview body with a hard byte cap. The body must be a
 * single object holding exactly `url`.
 * @param {import('node:http').IncomingMessage} req
 * @returns {Promise<{url: string}>}
 */
async function readRemoteBody(req) {
  const declared = req.headers?.['content-length']
  if (declared !== undefined && Number(declared) > PREVIEW_BODY_LIMIT) {
    throw new PreviewRefusal(413, 'too-large', 'request body is too large')
  }
  if (typeof req[Symbol.asyncIterator] !== 'function') {
    throw new PreviewRefusal(400, 'invalid-request', 'request body is unreadable')
  }
  const chunks = []
  let total = 0
  for await (const chunk of req) {
    const bytes = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk)
    total += bytes.length
    if (total > PREVIEW_BODY_LIMIT) throw new PreviewRefusal(413, 'too-large', 'request body is too large')
    chunks.push(bytes)
  }
  if (total === 0) throw new PreviewRefusal(400, 'invalid-request', 'request body must not be empty')
  let parsed
  try {
    parsed = JSON.parse(Buffer.concat(chunks).toString('utf8'))
  } catch {
    throw new PreviewRefusal(400, 'invalid-request', 'request body must be valid JSON')
  }
  if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)
    || Object.keys(parsed).length !== 1 || !Object.hasOwn(parsed, 'url')
    || typeof parsed.url !== 'string') {
    throw new PreviewRefusal(400, 'invalid-request', 'request body must be exactly { url: string }')
  }
  return parsed
}

/**
 * Answer one remote-preview POST. The connection trust fence runs before the
 * method, body, configuration and any network work; the download is bounded,
 * read-only into a private directory, and nothing is installed here.
 * @param {object} ctx - Cordis plugin context.
 * @param {import('node:http').IncomingMessage} req
 * @param {import('node:http').ServerResponse} res
 * @param {{config?: object, env?: object, currentVersion?: string,
 *   stagingDir?: string, gate?: {busy: boolean}, transport?: Function,
 *   resolveRecords?: Function, now?: () => number}} options
 */
async function handleRemoteUpdatePreview(ctx, req, res, options) {
  const rejection = ctx.connection.requestRejection(req)
  if (rejection !== undefined) {
    res.statusCode = rejection
    res.end()
    return
  }
  if (req.method !== 'POST') {
    res.statusCode = 405
    res.setHeader('Allow', 'POST')
    res.end()
    return
  }
  const contentType = req.headers?.['content-type']
  if (typeof contentType !== 'string' || !/^application\/json(?:\s*;|$)/i.test(contentType)) {
    sendPreviewJson(res, 415, { error: 'unsupported-media-type', message: 'Content-Type must be application/json' })
    return
  }
  const gate = options.gate ?? { busy: false }
  try {
    const policy = normalizeRemoteConfig(options.config, options.env)
    if (!policy.enabled) {
      sendPreviewJson(res, 503, { error: 'remote-disabled', message: 'remote update preview is not enabled on this host' })
      return
    }
    if (policy.proxyConfigured) {
      sendPreviewJson(res, 502, { error: 'proxy-unsupported', message: 'a proxy is configured on this host, and this plugin does not bypass it' })
      return
    }
    if (options.currentVersion === undefined) {
      throw new PreviewRefusal(500, 'remote-failed', 'cannot determine the running package version')
    }
    if (gate.busy) {
      sendPreviewJson(res, 409, { error: 'busy', message: 'another remote check is already running' })
      return
    }
    const body = await readRemoteBody(req)
    gate.busy = true
    try {
      const result = await previewRemoteUpdate(body.url, options.currentVersion, {
        policy,
        stagingDir: options.stagingDir,
        transport: options.transport,
        resolveRecords: options.resolveRecords,
        now: options.now,
        warn: (message) => {
          try {
            ctx.logger?.warn?.(`model-usage: remote update check: ${message}`)
          } catch {
            // Diagnostics never turn into a route failure.
          }
        },
      })
      sendPreviewJson(res, 200, result)
    } finally {
      gate.busy = false
    }
  } catch (error) {
    if (error instanceof PreviewRefusal) {
      sendPreviewJson(res, error.status, { error: error.code, message: error.message })
      return
    }
    sendPreviewJson(res, 500, { error: 'remote-failed', message: 'remote update preview failed' })
  }
}

/**
 * Answer the read-only remote capability GET: what the host would accept, with
 * no filesystem scan and no network request of any kind.
 * @param {object} ctx - Cordis plugin context.
 * @param {import('node:http').IncomingMessage} req
 * @param {import('node:http').ServerResponse} res
 * @param {{config?: object, env?: object}} options
 */
async function handleRemoteUpdateStatus(ctx, req, res, options) {
  const rejection = ctx.connection.requestRejection(req)
  if (rejection !== undefined) {
    res.statusCode = rejection
    res.end()
    return
  }
  if (req.method !== 'GET') {
    res.statusCode = 405
    res.setHeader('Allow', 'GET')
    res.end()
    return
  }
  const policy = normalizeRemoteConfig(options.config, options.env)
  const reason = !policy.enabled ? 'disabled'
    : policy.hosts.length === 0 ? 'no-hosts'
      : policy.proxyConfigured ? 'proxy-unsupported' : null
  sendPreviewJson(res, 200, {
    enabled: policy.enabled && reason === null,
    reason,
    hosts: policy.hosts,
    maxBytes: policy.maxBytes,
    timeoutMs: policy.timeoutMs,
  })
}

// ---------------------------------------------------------------------------
// Plugin activation: ledger, llm/stream observer, authenticated summary route
// ---------------------------------------------------------------------------

/**
 * Activate the plugin: open the ledger, install the `llm/stream` observer,
 * the summary route and the four local-update routes. Activation failures
 * of a route must not disable the ledger, and ledger failures must never throw
 * into the chat path; the listener and the ledger already isolate their own
 * failures.
 * @param {object} ctx - Cordis plugin context.
 * @param {{ dataDir?: string, localUpdateArtifactRoot?: string,
 *   localUpdateCheck?: boolean } | undefined} config - raw row config (no schema).
 */
export async function apply(ctx, config) {
  const dataDir = typeof config?.dataDir === 'string' && config.dataDir.trim().length > 0
    ? config.dataDir
    : defaultDataDir()
  const ledger = new UsageLedger({
    dataDir,
    warn: (message) => {
      try {
        ctx.logger?.warn?.(message)
      } catch {
        // A missing logger must not turn diagnostics into failures.
      }
    },
  })
  await ledger.init()
  const currentVersion = await readOwnVersion()
  // The permitted artifact roots are host facts, derived at most once per activation
  // and shared by both local-update routes, so a listing decision and a metadata
  // answer always describe the same set and neither route re-reads anything.
  const localRoots = rootsOnce(() => permittedArtifactRoots({ config, env: process.env }))

  // Innermost global listener: appended hooks run last in the waterfall chain,
  // closest to the adapter dispatch, so outer short-circuits are not counted.
  ctx.on('llm/stream', (options, next) => observeModelStream({
    provider: typeof options?.provider === 'string' && options.provider.length > 0 ? options.provider : 'unknown',
    model: typeof options?.model === 'string' && options.model.length > 0 ? options.model : 'unknown',
    next,
    onRecord: (record) => ledger.append(record),
  }), { global: true })

  ctx.effect(() => ctx.webServer.register({
    kind: 'exact',
    path: SUMMARY_PATH,
    handler: async (req, res) => {
      // Exact routes bypass the /api prefix bridge, so the connection trust
      // fence is applied here first: undefined means authenticated, and 401
      // or 403 is returned verbatim (shipped open-in-app route pattern).
      const rejection = ctx.connection.requestRejection(req)
      if (rejection !== undefined) {
        res.statusCode = rejection
        res.end()
        return
      }
      if (req.method !== 'GET') {
        res.statusCode = 405
        res.setHeader('Allow', 'GET')
        res.end()
        return
      }
      try {
        await sendSummary(req, res, ledger)
      } catch (error) {
        // Reading or aggregating failed after the fence and method checks;
        // answer plainly instead of crashing the connection handler.
        res.statusCode = 500
        res.end(`summary failed: ${error?.message ?? error}`)
      }
    },
  }), `model-usage: GET ${SUMMARY_PATH}`)

  ctx.effect(() => ctx.webServer.register({
    kind: 'exact',
    path: LOCAL_UPDATE_PREVIEW_PATH,
    handler: async (req, res) => {
      // Same fence as the summary route; this exact route never reaches the
      // /api bridge. 401/403 is returned verbatim before method or body work.
      // The preview may name only an archive inside one of the SAME roots the listing
      // accepts, in the version-directory layout, with a matching SHA256SUMS.txt entry —
      // and those roots are derived once per activation, never from the request.
      await handleLocalUpdatePreview(ctx, req, res, currentVersion, {
        config,
        allowedRoots: localRoots,
        warn: (message) => {
          try {
            ctx.logger?.warn?.(`model-usage: local update preview: ${message}`)
          } catch {
            // Diagnostics never turn into a route failure.
          }
        },
      })
    },
  }), `model-usage: POST ${LOCAL_UPDATE_PREVIEW_PATH}`)

  ctx.effect(() => ctx.webServer.register({
    kind: 'exact',
    path: LOCAL_UPDATE_LATEST_PATH,
    handler: async (req, res) => {
      // 0.2.11: retired. Fence first, then a flat 410 — this path performs no
      // filesystem work at all, so no caller can wake the implicit scan.
      await handleLocalUpdateLatest(ctx, req, res)
    },
  }), `model-usage: GET ${LOCAL_UPDATE_LATEST_PATH} (retired)`)

  ctx.effect(() => ctx.webServer.register({
    kind: 'exact',
    path: LOCAL_UPDATE_METADATA_PATH,
    handler: async (req, res) => {
      // Fence first, like every other exact route. This one answers the
      // current-version context without touching an artifact directory: a page
      // needs `currentVersion` and the permitted roots before it can offer an
      // explicit source, and that must not cost a scan.
      await handleLocalUpdateMetadata(ctx, req, res, {
        config,
        currentVersion,
        allowedRoots: localRoots,
        warn: (message) => {
          try {
            ctx.logger?.warn?.(`model-usage: local update metadata: ${message}`)
          } catch {
            // Diagnostics never turn into a route failure.
          }
        },
      })
    },
  }), `model-usage: GET ${LOCAL_UPDATE_METADATA_PATH}`)

  ctx.effect(() => ctx.webServer.register({
    kind: 'exact',
    path: LOCAL_UPDATE_VERSIONS_PATH,
    handler: async (req, res) => {
      // Fence first, exactly as every other route. 0.2.11 has no default root:
      // the listing answers only for a `dir` the caller named explicitly AND
      // that this host derived for itself, and a refusal costs no filesystem
      // call. The listing is advisory and read-only; it reports what this Host
      // verified, and the official plugin remove/add path is the only way to
      // switch releases.
      await handleLocalUpdateVersions(ctx, req, res, {
        config,
        currentVersion,
        allowedRoots: localRoots,
        warn: (message) => {
          try {
            ctx.logger?.warn?.(`model-usage: local update source list: ${message}`)
          } catch {
            // Diagnostics never turn into a route failure.
          }
        },
      })
    },
  }), `model-usage: GET ${LOCAL_UPDATE_VERSIONS_PATH}`)

  // The remote source is a separate, off-by-default facility: it never shares
  // the `localUpdateCheck` switch, never touches the local routes, and starts no
  // request until the browser posts an explicit check of its own.
  const remoteGate = { busy: false }
  const remoteStagingDir = join(dataDir, REMOTE_STAGING_DIR_NAME)
  const remoteWarn = (message) => {
    try {
      ctx.logger?.warn?.(`model-usage: remote update check: ${message}`)
    } catch {
      // Diagnostics never turn into a route failure.
    }
  }

  ctx.effect(() => ctx.webServer.register({
    kind: 'exact',
    path: REMOTE_UPDATE_PREVIEW_PATH,
    handler: async (req, res) => {
      await handleRemoteUpdatePreview(ctx, req, res, {
        config,
        env: process.env,
        currentVersion,
        stagingDir: remoteStagingDir,
        gate: remoteGate,
        warn: remoteWarn,
      })
    },
  }), `model-usage: POST ${REMOTE_UPDATE_PREVIEW_PATH}`)

  ctx.effect(() => ctx.webServer.register({
    kind: 'exact',
    path: REMOTE_UPDATE_STATUS_PATH,
    handler: async (req, res) => {
      await handleRemoteUpdateStatus(ctx, req, res, { config, env: process.env })
    },
  }), `model-usage: GET ${REMOTE_UPDATE_STATUS_PATH}`)
}

/**
 * Parse the optional `page` query parameter. Absent means "latest page"
 * (undefined); malformed values are rejected (null) before any ledger read.
 * @param {string | null} raw
 * @returns {number | undefined | null} positive page, undefined when absent,
 *   null when invalid.
 */
function parsePageParam(raw) {
  if (raw === null) return undefined
  if (!/^\d+$/.test(raw)) return null
  const page = Number(raw)
  return Number.isSafeInteger(page) && page >= 1 ? page : null
}

/**
 * Parse the optional `granularity` query parameter: the chart grain for
 * `period=total` only. Absent means the period default (natural months), so the
 * 0.2.7 total response stays byte-for-byte. A present-but-unusable value — an
 * unknown token, an empty string, or any grain paired with the fixed-grain
 * periods `month`/`week`/`day` — is a 400 the route reports before it reads the
 * ledger.
 * @param {string | null} raw - raw query value, null when the key is absent.
 * @param {string} period - the already-validated period.
 * @returns {{value: 'month' | 'week' | 'day' | undefined, error: string | null}}
 */
function parseGranularityParam(raw, period) {
  if (raw === null) return { value: undefined, error: null }
  if (period !== 'total') {
    return { value: undefined, error: `granularity is only supported with period total, not "${period}"` }
  }
  if (!GRANULARITIES.includes(raw)) {
    return { value: undefined, error: `unsupported granularity "${raw}"; expected one of ${GRANULARITIES.join('|')}` }
  }
  return { value: raw, error: null }
}

/**
 * Answer one summary request with the contract JSON.
 * @param {import('node:http').IncomingMessage} req
 * @param {import('node:http').ServerResponse} res
 * @param {UsageLedger} ledger
 */
async function sendSummary(req, res, ledger) {
  const url = new URL(String(req.url), 'http://localhost')
  const period = url.searchParams.get('period') ?? 'total'
  if (!PERIODS.includes(period)) {
    res.statusCode = 400
    res.end(`unsupported period "${period}"; expected one of ${PERIODS.join('|')}`)
    return
  }
  // Grain before any calendar work or ledger read: a grain this period does not
  // accept is a plain 400, never a silently ignored parameter.
  const grain = parseGranularityParam(url.searchParams.get('granularity'), period)
  if (grain.error !== null) {
    res.statusCode = 400
    res.end(grain.error)
    return
  }
  const tzParam = url.searchParams.get('tz')
  const timeZone = tzParam !== null && tzParam.length > 0 ? tzParam : hostTimeZone()
  if (!isValidTimeZone(timeZone)) {
    res.statusCode = 400
    res.end(`unknown time zone "${timeZone}"`)
    return
  }
  const atParam = url.searchParams.get('at')
  let at
  if (atParam !== null) {
    at = Date.parse(atParam)
    if (!Number.isFinite(at)) {
      res.statusCode = 400
      res.end(`invalid instant "${atParam}"`)
      return
    }
  }
  const dateParam = url.searchParams.get('date')
  let datedWindow
  if (dateParam !== null) {
    // Validate the anchor (format, period compatibility, local "today") before
    // reading the ledger; a future or impossible date never answers 200.
    try {
      datedWindow = resolveWindow({ period, tz: timeZone, date: dateParam, at })
    } catch (error) {
      res.statusCode = 400
      res.end(error?.message ?? String(error))
      return
    }
  }
  const chartParam = url.searchParams.get('chart')
  let chart = false
  if (chartParam !== null) {
    if (chartParam === '1') chart = true
    else if (chartParam !== '0') {
      res.statusCode = 400
      res.end(`unsupported chart "${chartParam}"; expected 0 or 1`)
      return
    }
  }
  const pageParam = url.searchParams.get('page')
  const page = parsePageParam(pageParam)
  if (page === null) {
    res.statusCode = 400
    res.end(`invalid page "${pageParam}"; expected a positive integer`)
    return
  }
  const { records } = await ledger.readAll()
  let body
  if (chart) {
    // One snapshot for both the table and the chart: filter out future-dated
    // records once, use one reference instant, and pass the same record batch
    // to `aggregate` and `buildTimeline`. Paging never re-reads the ledger.
    // With `date`, the reference is frozen during pre-validation and the
    // scope is exactly the dated window, so table and chart stay identical.
    const reference = datedWindow?.reference ?? at ?? Date.now()
    const scopeRecords = records.filter((record) => {
      const instant = Date.parse(record.at)
      if (!Number.isFinite(instant) || instant > reference) return false
      if (datedWindow === null || datedWindow === undefined) return true
      return instant >= datedWindow.start && instant < datedWindow.end
    })
    const generatedAt = new Date(reference).toISOString()
    body = aggregate({
      records: scopeRecords,
      period,
      granularity: grain.value,
      tz: timeZone,
      date: datedWindow?.date ?? undefined,
      at: reference,
      enabledAt: ledger.enabledAt,
      generatedAt,
    })
    body.timeline = buildTimeline({
      records: scopeRecords,
      period,
      granularity: grain.value,
      tz: timeZone,
      date: datedWindow?.date ?? undefined,
      at: reference,
      enabledAt: ledger.enabledAt,
      page,
    })
  } else {
    // No chart (or explicit chart=0): the original JSON and behavior exactly;
    // a dated request still applies the same window and clipping. A requested
    // grain is echoed (it selects the chart grain only) and never moves a total.
    body = aggregate({
      records,
      period,
      granularity: grain.value,
      tz: timeZone,
      date: datedWindow?.date ?? undefined,
      at: datedWindow?.reference ?? at,
      enabledAt: ledger.enabledAt,
    })
  }
  const payload = JSON.stringify(body)
  res.statusCode = 200
  res.setHeader('Content-Type', 'application/json; charset=utf-8')
  res.setHeader('Cache-Control', 'no-store')
  res.end(payload)
}
