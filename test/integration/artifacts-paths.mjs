import { existsSync, readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

/**
 * Paths shared by the integration suite and `scripts/build.mjs --pack`.
 *
 * SELF-CONTAINMENT RULE: everything an ordinary test of THIS release needs lives inside
 * this repository. `ARTIFACTS_DIR` is the repo-local pack destination
 * (`./artifacts/v<version>/`, derived from package.json), `dist/` is repo-local, and no neighbouring source tree or
 * parent directory is ever an input.
 *
 * The earlier releases (0.1.0 … 0.2.10) are EXTERNAL fixtures: their archives come only
 * from an explicitly supplied fixture root, `DSH_MODEL_USAGE_FIXTURE_ROOT`, which must
 * contain the archived `artifacts/` tree (see docs/HISTORY.md). There is no default
 * location and no fallback to a sibling directory. Tests that compare against an older
 * release report that as a SKIP WITH A REASON rather than passing, and the entry point
 * that actually verifies history — `npm run check:history` / `npm run test:history` —
 * FAILS when the fixture root or one of its archives is missing. Nothing here lets a
 * check that never ran be reported as a pass.
 *
 * 0.2.11 is not a client-only release: `dir` becomes a REQUIRED parameter of
 * GET /api/dsh-model-usage/local-update/versions (no argument is 400 dir-required with
 * zero filesystem access, an unlisted directory is 403 dir-not-allowed before any stat),
 * the non-scanning GET /api/dsh-model-usage/local-update/metadata supplies the running
 * version plus the allow-listed roots as suggestions only, and
 * GET /api/dsh-model-usage/local-update/latest is retired to 410. The in-repo gates for
 * that surface are b9/b10/b15/b16/b17 plus `scripts/build.mjs`; the archive-to-archive
 * delta oracle (b4, and b17's predecessor comparison) is the part that needs fixtures.
 */
export const REPO_ROOT = fileURLToPath(new URL('../..', import.meta.url))

/**
 * The version these tests speak about is the version the package declares — not a literal
 * copy kept in sync by hand. `PACKAGE_VERSION = '0.2.11'` here (and `EXPECTED_VERSION` in
 * scripts/build.mjs) meant every release had to remember to edit the same number in four
 * places; forgetting turned a correct tree into a failing build, and fixing only the
 * manifest turned the suite into a test of the previous release. `ARTIFACTS_DIR` follows the
 * same value, so the post-pack assertions always look at `./artifacts/v<version>/`.
 * What a bump must still NOT do is reuse a released number: that gate lives in
 * scripts/build.mjs (RELEASED_FLOOR) and is re-asserted by scripts/history-check.mjs.
 */
const manifest = JSON.parse(readFileSync(new URL('../../package.json', import.meta.url), 'utf8'))
export const PACKAGE_NAME = manifest.name
export const PACKAGE_VERSION = manifest.version
export const ARTIFACTS_DIR = join(REPO_ROOT, 'artifacts', `v${PACKAGE_VERSION}`)
/** Version strictly newer than this package; used by the local-update fixtures. */
export const NEXT_VERSION = '0.3.0'

/** Explicit external fixture root, or null when the caller supplied none. */
export const FIXTURE_ROOT = typeof process.env.DSH_MODEL_USAGE_FIXTURE_ROOT === 'string'
  && process.env.DSH_MODEL_USAGE_FIXTURE_ROOT.trim() !== ''
  ? resolve(process.env.DSH_MODEL_USAGE_FIXTURE_ROOT.trim())
  : null

export const FIXTURE_ROOT_EXISTS = FIXTURE_ROOT !== null && existsSync(FIXTURE_ROOT)

/**
 * Reason the fixture-dependent comparisons cannot run, or `false` when they can.
 * `skip: FIXTURE_SKIP` on a node:test case turns "history was not verified" into an
 * explicit SKIP line instead of an implied pass.
 */
export const FIXTURE_SKIP = FIXTURE_ROOT === null
  ? 'external release fixtures not supplied: set DSH_MODEL_USAGE_FIXTURE_ROOT=<dir holding the archived artifacts/ tree> (docs/HISTORY.md), or run `npm run test:history`'
  : (FIXTURE_ROOT_EXISTS ? false : `fixture root does not exist: ${FIXTURE_ROOT}`)

/** First blocking reason of a list, or `false` when nothing blocks. */
export function skipReason(...reasons) {
  for (const reason of reasons) {
    if (reason === undefined || reason === null || reason === false) continue
    return reason
  }
  return false
}

/** One path inside the external fixture root; null when there is no root at all. */
export function fixturePath(...parts) {
  return FIXTURE_ROOT === null ? null : join(FIXTURE_ROOT, ...parts)
}

// ---------------------------------------------------------------------------
// Predecessor release archives: external fixtures, never repo inputs. The digest
// of each is the one published in that version's own SHA256SUMS.txt; the full
// authoritative list (and the failure when one is missing) is in
// scripts/history-check.mjs.
// ---------------------------------------------------------------------------
export const PREDECESSOR_ARTIFACT = fixturePath('artifacts', 'v0.2.10', 'local-dsh-model-usage-0.2.10.tgz')
export const PREDECESSOR_ARTIFACT_SHA256 = '6d9f9fec039b04957b6091a9e6330a306017328c396173babde80cf32ba07531'
/**
 * 0.2.10 — the release this package replaces, and the behavioural baseline: the
 * statistics, preview and remote surfaces must still answer exactly as that archive
 * shipped them while the three discovery routes move. Read-only fixture.
 */

export const PREDECESSOR29_ARTIFACT = fixturePath('artifacts', 'v0.2.9', 'local-dsh-model-usage-0.2.9.tgz')
export const PREDECESSOR29_ARTIFACT_SHA256 = '12c8b002c084a4afde3a6b3942c07414bbaed07862ed8b0ee63dfee228f18f89'
/** 0.2.9 — introduced the opt-in remote surface; read-only fixture. */

export const REPLACED_ARTIFACT = fixturePath('artifacts', 'v0.2.8', 'local-dsh-model-usage-0.2.8.tgz')
export const REPLACED_ARTIFACT_SHA256 = 'e76286063d60b1df0b5d586c3995f9ff706bb94c381b4695de3ec99117e7afc3'
/** 0.2.8 — the total-granularity release, replaced by 0.2.9; read-only fixture. */

export const GRAIN_ARTIFACT = fixturePath('artifacts', 'v0.2.7', 'local-dsh-model-usage-0.2.7.tgz')
export const GRAIN_ARTIFACT_SHA256 = '4b1421c3b302e1c8f95585b6f597a6aa74192aacb5aa64677fe157ad15525d0c'
/** 0.2.7 — the versions-scan release; 0.2.8 has NO granularity parameter at all. */

export const DISCOVERY_ARTIFACT = fixturePath('artifacts', 'v0.2.6', 'local-dsh-model-usage-0.2.6.tgz')
export const DISCOVERY_ARTIFACT_SHA256 = '39e4acea0a6879fa740e9255505dc561f0d2d148680d3b33a1841840c98c89da'
/**
 * 0.2.6 — added the read-only `local-update/latest` route and had no `versions` route
 * yet: the negative control that shows the versions surface arrived with 0.2.7.
 */

export const CENTRED_ARTIFACT = fixturePath('artifacts', 'v0.2.5', 'local-dsh-model-usage-0.2.5.tgz')
export const CENTRED_ARTIFACT_SHA256 = '6d0f58a3629d14a909244983d5aa84354e74f9b06be84f0128778391e3dd8c98'

export const LAYOUT_ARTIFACT = fixturePath('artifacts', 'v0.2.4', 'local-dsh-model-usage-0.2.4.tgz')
export const LAYOUT_ARTIFACT_SHA256 = '86a1a8c540cca40edc94c40ffdaec699b62dfad6076c695e8d02934ff420e5a4'

export const HISTORY_ARTIFACT = fixturePath('artifacts', 'v0.2.3', 'local-dsh-model-usage-0.2.3.tgz')
export const HISTORY_ARTIFACT_SHA256 = '1646c52db034cabddb23a2093d2048995ae266c9bb194cc27e8d34f87f3084a9'

export const PATCH_ARTIFACT = fixturePath('artifacts', 'v0.2.2', 'local-dsh-model-usage-0.2.2.tgz')
export const PATCH_ARTIFACT_SHA256 = '26866e3a93430f49e38de0f0b21628fb9d74db342138fbf6ffcadd9d3ae442f6'

export const BASE_ARTIFACT = fixturePath('artifacts', 'v0.2.1', 'local-dsh-model-usage-0.2.1.tgz')
export const BASE_ARTIFACT_SHA256 = '71eff16db07d195d9da1ccbd9b985eb977a7c0ad954bab4dd99b7ad4dec43bd1'

export const PREVIOUS_ARTIFACT = fixturePath('artifacts', 'v0.2', 'local-dsh-model-usage-0.2.0.tgz')
export const PREVIOUS_ARTIFACT_SHA256 = 'd9bf98c81c9290394e86d8bfccb64c04f4510c7e8eaa2f84daeae38ccf8a4308'

export const LEGACY_ARTIFACT = fixturePath('artifacts', 'local-dsh-model-usage-0.1.0.tgz')
export const LEGACY_ARTIFACT_SHA256 = '9c573d8bac19bceb7a700e052b0dfb2166b7bac5e50200d4df6c551114571446'

/** Every predecessor in the order history-check.mjs verifies them. */
export const PREDECESSOR_CHAIN = [
  ['0.1.0', LEGACY_ARTIFACT, LEGACY_ARTIFACT_SHA256],
  ['0.2.0', PREVIOUS_ARTIFACT, PREVIOUS_ARTIFACT_SHA256],
  ['0.2.1', BASE_ARTIFACT, BASE_ARTIFACT_SHA256],
  ['0.2.2', PATCH_ARTIFACT, PATCH_ARTIFACT_SHA256],
  ['0.2.3', HISTORY_ARTIFACT, HISTORY_ARTIFACT_SHA256],
  ['0.2.4', LAYOUT_ARTIFACT, LAYOUT_ARTIFACT_SHA256],
  ['0.2.5', CENTRED_ARTIFACT, CENTRED_ARTIFACT_SHA256],
  ['0.2.6', DISCOVERY_ARTIFACT, DISCOVERY_ARTIFACT_SHA256],
  ['0.2.7', GRAIN_ARTIFACT, GRAIN_ARTIFACT_SHA256],
  ['0.2.8', REPLACED_ARTIFACT, REPLACED_ARTIFACT_SHA256],
  ['0.2.9', PREDECESSOR29_ARTIFACT, PREDECESSOR29_ARTIFACT_SHA256],
  ['0.2.10', PREDECESSOR_ARTIFACT, PREDECESSOR_ARTIFACT_SHA256],
]
