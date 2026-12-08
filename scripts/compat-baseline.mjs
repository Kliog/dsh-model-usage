/**
 * compat-baseline.mjs — ONE source of truth for what DSH runtime this release is
 * written for, what it claims, and what it must never call again.
 *
 * Why this file exists. Up to 0.2.13 the DSH version lived as separate literals in
 * package.json (`engines.dsh`), scripts/build.mjs, .github/workflows/ci.yml (identity
 * gate + the provenance record), scripts/offline-check.mjs, scripts/install-check.mjs and
 * the prose of README.md / README.zh.md / docs/*.md. When the installed runtime moved from
 * `0.2.2-rc.3` to `0.2.3-alpha.3`, every one of those literals became a separate decision —
 * which is exactly how a "verified against 0.2.2-rc.3" sentence survives into a package
 * shipping a host written for a newer runtime. Here there is one value per fact, and the
 * gates read it instead of restating it.
 *
 * Nothing in this file ships: `package.json` `files` stays the whitelist, so this is a
 * build-time authority, not a runtime import. It is imported by scripts/build.mjs,
 * scripts/offline-check.mjs, scripts/install-check.mjs and
 * test/integration/b19-compat-baseline.test.mjs; ci.yml reads it through `node`.
 *
 * Static evidence for every claim below (all paths inside the installed runtime, read
 * 2026-12-05, `dsh --version` = 0.2.3-alpha.3):
 *  - engines semantics: node_modules/@deepseek-ai/dsh-app-boot/src/plugin-compatibility.ts:51-53
 *    evaluates `engines.dsh` with `semver.satisfies(runtimeVersion, range, { includePrerelease: true })`,
 *    and :55-61 shows an own `engines.dsh` decides ALONE (peerDependencies are not consulted).
 *  - the fence this release must use: docs/upgrade-guide/v0.2.2-rc.2/connection-page-peer/guide.md:12
 *    lists `requestRejection` and `ConnectionRequestRejection` among what `connection` REMOVED
 *    (the section describes leaving 0.2.2-rc.2, so the removal is live from 0.2.2-rc.3 onward),
 *    and :22 gives the replacement: "Use `admit` instead of `requestRejection`. Without an
 *    authorization decision, `required` returns 503 and `anonymous` allows access."
 *    Modern shape in this runtime: node_modules/@deepseek-ai/dsh-api-gateway/src/index.ts:279-286
 *    registers a route with `auth: 'required'` and receives the admitted `peer`.
 *  - the client module system: docs/subsystems/client-modules.md:17-41 (`WebBootEntry`),
 *    node_modules/@deepseek-ai/dsh-client-modules/src/client/system.ts:178-199 (registration
 *    shape `{ id, factory, chunk?, deps? }`), :424-441 (the module-table miss message),
 *    src/index.ts:930-958 (`dsh.client` must have an `exports["./client"]` bundle).
 *  - React 19 + the shared table: docs/upgrade-guide/v0.2.3-alpha.2/react-19-client-runtime/guide.md,
 *    and the installed shell node_modules/@deepseek-ai/dsh-web-frontend/dist/assets/index-BeE8uOOg.js
 *    (`staticModules:`, ids react / react-dom / react-dom/client / react/jsx-runtime /
 *    @deepseek-ai/cordis / @deepseek-ai/dsh-client-store, version string 19.3.1, no 18.x).
 *  - row resolution: docs/upgrade-guide/v0.2.3-alpha.2/bundle-row-package-selection/guide.md.
 */

/** The DSH release this package is written and statically compared against. */
export const DSH_TARGET_VERSION = '0.2.3-alpha.3'

/**
 * `package.json` engines.dsh must equal this string, character for character.
 *
 * EXACT PIN, by decision, not an oversight. The reason is the evaluator above: with
 * `includePrerelease: true`, a range written `>=0.2.2-0 <0.3.0` ACCEPTS 0.3.0-alpha.1,
 * because semver orders a prerelease below its release. That is how a wide "safe-looking"
 * upper bound silently promises support for a prerelease line that was never measured.
 * The declared range now admits exactly the runtime that was actually read and (once the
 * trial lands) exercised, and DSH will refuse install/startup anywhere else instead of
 * pretending.
 *
 * Widening is a deliberate, evidence-first act — see WIDENING below. Do not broaden this
 * string to make an install succeed.
 */
export const ENGINES_DSH = DSH_TARGET_VERSION

/** Throwaway profile names for the isolated probes (never the operator's own profile). */
export const OFFLINE_PROFILE_NAME = 'dshmu-alpha213-offline'
export const INSTALL_CHECK_PROFILE_NAME = 'dshmu-alpha213-pack'

/**
 * Evidence tiers. Report them separately, never merged into one sentence: a clean build is
 * not a composition probe, and a composition probe is not a live page.
 *  - declared   : the engines range DSH checks at install/startup. Acceptance, not behaviour.
 *  - static     : this project's sources were read against the installed DSH_TARGET_VERSION
 *                 sources/docs listed above. No DSH code executed against this package.
 *  - isolated   : throwaway DSH_HOME + throwaway profile, `--dump-config` only. Proves the
 *                 layer composes and the metadata reader resolves. NOT an install.
 *  - live       : a real deployment into a real profile with the page opened. Nothing in this
 *                 release may claim this until it happens; see docs/UPGRADE.md.
 */
export const EVIDENCE_TIERS = Object.freeze({
  declared: `engines.dsh = "${ENGINES_DSH}"`,
  static: `read against the installed @deepseek-ai/dsh ${DSH_TARGET_VERSION} sources and docs`,
  isolated: `isolated DSH_HOME + profile "${OFFLINE_PROFILE_NAME}"/"${INSTALL_CHECK_PROFILE_NAME}", --dump-config only`,
  live: 'NOT VERIFIED for 0.2.16 — no profile deployment, no browser rendering',
})

/** Default location of the installed runtime for the probes (`DSH_INSTALL_DIR` overrides). */
export const DSH_INSTALL_DEFAULT = '/usr/lib/node_modules/@deepseek-ai/dsh'

/**
 * The highest version whose artifact was ever BUILT or published in this workspace line:
 * 0.2.15 is the highest number with an artifact behind it. It was built, verified and packed in the
 * sibling 0.2.15 lane (`../dsh-model-usage-v0215/artifacts/v0.2.15/
 * local-dsh-model-usage-0.2.15.tgz`, 347 071 B, sha256
 * a050f3ec44acaac6dce3051f3fbea92399d33aa3df38f0d278575eca15784d9e, verified against that
 * directory's own SHA256SUMS.txt) and that tree and its archive are RETAINED — this repository
 * never rewrites, re-packs or supersedes them under
 * the 0.2.15 number. Underneath it sits 0.2.14, built and verified in the 0.2.13-alpha lane
 * (`../dsh-model-usage-v0213-alpha/artifacts/v0.2.14/local-dsh-model-usage-0.2.14.tgz`, 331 265 B,
 * sha256 4085e8d3673ecc98cfe5d8b0ad996803e6d59731bba3f30bffbcd8367740655c, verified against that
 * directory's own SHA256SUMS.txt) and retained on the same terms, and beneath that the
 * built-but-never-published 0.2.13 candidate
 * (`../dsh-model-usage-v0213/artifacts/v0.2.13/local-dsh-model-usage-0.2.13.tgz`,
 * sha256 15a106b130c85752430dcaf9a8dbd8aba7129e96bb4c5d01b1f300f6d65b0333), which stays retired
 * as a release number too. Carrying 0.2.15 as the floor means this repository can never rebuild,
 * rename or overwrite any of those shaped artifacts, and 0.2.16 packs only into its own repo-local
 * `./artifacts/v0.2.16/`.
 */
export const RELEASED_FLOOR = '0.2.15'

/** Releases whose archives are predecessors: the never-enable-side-by-side list and history. */
export const SHIPPED_HISTORY = Object.freeze([
  '0.1.0', '0.2.0', '0.2.1', '0.2.2', '0.2.3', '0.2.4', '0.2.5', '0.2.6',
  '0.2.7', '0.2.8', '0.2.9', '0.2.10', '0.2.11', '0.2.12', '0.2.13', '0.2.14', '0.2.15',
])

/**
 * Host fence contract, as delivered by the alpha host lane (agent alpha-host-impl,
 * 2026-12-05) and re-checked against the installed runtime. This is the ONE place the build
 * gate, the integration audit and the docs look; reconcile it when the host lane freezes.
 *
 * Modern path (the only path this release may rely on): every route registers with
 * `auth: 'required'` and the carrier-admitted peer arrives as the handler's third argument,
 * `(req, res, peer)`. Evidence in the install:
 *  - `node_modules/@deepseek-ai/dsh-host-webserver/lib/types/index.d.ts:105-113` (WebRoute),
 *    `:784-794` (`authorize: policy` defaults to `required`; an allow with no peer on a
 *    `required` route is denied 503 by the carrier, so a live peer always reaches the handler);
 *  - canonical shipped user: `node_modules/@deepseek-ai/dsh-host-open-in-app/src/index.ts:170-185`
 *    (`auth: 'required'` then `peer?.principal.kind !== 'owner'` → 403 'owner access required').
 * Legacy path: there is NONE in 0.2.14. The host does not re-admit the request it was handed and
 * does not emulate the old fence on an older runtime; a route that cannot see an owner Peer simply
 * refuses with 403. That is also why `engines.dsh` above is an exact pin rather than an interval:
 * an older DSH would mount a host whose only fence is a carrier feature it does not have.
 */
export const HOST_FENCE = Object.freeze({
  removedIn: '0.2.2-rc.3',
  guide: 'docs/upgrade-guide/v0.2.2-rc.2/connection-page-peer/guide.md',
  /** Exactly this many routes, each with `auth: 'required'` (9 exact routes since 0.2.13). */
  requiredRegistrations: 9,
  /** Counted WITH the trailing comma so prose mentions are not mistaken for registrations. */
  registrationToken: "auth: 'required',",
  routeKind: 'exact',
  /** The in-source fence primitive, and the minimum number of call sites covering 9 routes. */
  fenceFunction: 'ownerFence',
  fenceCallSitesMin: 8,
  /** Host service edges: `connection` is gone because no auth surface is touched at all. */
  hostInject: Object.freeze(['webServer']),
  /** Tokens the modern fence must actually use. */
  modernRequired: Object.freeze([
    "auth: 'required',", 'ownerFence(', "principal?.kind", 'owner access required', 'forbidden',
  ]),
  /**
   * APIs that must NOT be called anywhere in the host. `requestRejection` was removed from
   * DSH's connection service; `admit` / `admissionRequest` were the 0.2.14 interim fallback and
   * are gone too, because a route declared `auth: 'required'` is admitted by the carrier before
   * it runs — calling `admit` again would be a second trust decision on the same request.
   * `code:` is the installed open-in-app spelling; this package answers `error:` and says so.
   */
  forbiddenCalls: Object.freeze([
    'connection.requestRejection(', 'connection.admit(', 'admissionRequest(',
    'authorizeIndex(', 'authenticatedUrl(',
  ]),
  /** 0.2.11's retirement answer must survive the fence move. */
  retiredRouteToken: '410',
  /** The refusal the plugin itself answers, proved per route in b17. */
  refusal: Object.freeze({ status: 403, error: 'forbidden', message: 'owner access required' }),
})


/**
 * Minimal semver comparator, only ever used to PROVE the engines declaration says what the
 * comment claims (see test/integration/b19-compat-baseline.test.mjs). Deliberately strict:
 * it supports the `||`-free `>= > <= < = X.Y.Z` subset that engines.dsh uses and refuses
 * anything else, so a range written in some other shape fails the gate instead of passing
 * vacuously.
 */
export function parseVersion(value) {
  const match = /^(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z.-]+))?(?:\+[0-9A-Za-z.-]+)?$/.exec(String(value).trim())
  if (!match) return undefined
  return {
    major: Number(match[1]), minor: Number(match[2]), patch: Number(match[3]),
    pre: match[4] === undefined ? null : match[4].split('.'),
  }
}

function compareIdentifiers(a, b) {
  const na = /^\d+$/.test(a); const nb = /^\d+$/.test(b)
  if (na && nb) return Number(a) - Number(b)
  if (na) return -1
  if (nb) return 1
  return a < b ? -1 : a > b ? 1 : 0
}

/** semver ordering INCLUDING the prerelease-below-its-release rule. */
export function compareVersions(left, right) {
  const a = parseVersion(left); const b = parseVersion(right)
  if (!a || !b) throw new Error(`compat-baseline: not a semver version: ${!a ? left : right}`)
  for (const key of ['major', 'minor', 'patch']) {
    if (a[key] !== b[key]) return a[key] < b[key] ? -1 : 1
  }
  if (a.pre === null && b.pre === null) return 0
  if (a.pre === null) return 1
  if (b.pre === null) return -1
  for (let i = 0; i < Math.max(a.pre.length, b.pre.length); i += 1) {
    if (a.pre[i] === undefined) return -1
    if (b.pre[i] === undefined) return 1
    const delta = compareIdentifiers(a.pre[i], b.pre[i])
    if (delta !== 0) return delta
  }
  return 0
}

/**
 * `semver.satisfies(version, range, { includePrerelease: true })` for the comparator subset
 * engines.dsh is allowed to use. Mirrors the installed evaluator so a gate failure here means
 * the same refusal DSH would make.
 * @throws when the range uses a form this project must not declare.
 */
export function satisfies(version, range) {
  const parts = String(range).trim().split(/\s+/)
  if (parts.length === 0) throw new Error(`compat-baseline: empty engines.dsh range`)
  for (const part of parts) {
    const match = /^(>=|<=|>|<|=)?(\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?(?:\+[0-9A-Za-z.-]+)?)$/.exec(part)
    if (!match) throw new Error(`compat-baseline: unsupported engines.dsh comparator ${JSON.stringify(part)}`)
    const op = match[1] ?? '='
    const delta = compareVersions(version, match[2])
    const ok = op === '>=' ? delta >= 0 : op === '<=' ? delta <= 0
      : op === '>' ? delta > 0 : op === '<' ? delta < 0 : delta === 0
    if (!ok) return false
  }
  return true
}

/**
 * Assert the engines declaration is the honest one: it admits the target runtime, admits
 * nothing outside the tested line, and specifically refuses the two traps —
 * the next minor's first prerelease (`0.3.0-alpha.1`) and the runtime the previous
 * candidate ran on (`0.2.2-rc.3`), which the alpha host source no longer supports.
 * @returns list of violations; empty means the declaration is safe to ship.
 */
export function auditEnginesRange(range = ENGINES_DSH, target = DSH_TARGET_VERSION) {
  const errors = []
  let admitsTarget = false
  try { admitsTarget = satisfies(target, range) } catch (error) { errors.push(String(error.message)) }
  if (!admitsTarget) errors.push(`engines.dsh "${range}" does not admit the target runtime ${target}`)
  for (const probe of ['0.3.0-alpha.1', '0.3.0', '0.4.0']) {
    try {
      if (satisfies(probe, range)) errors.push(`engines.dsh "${range}" admits ${probe}, which was never measured`)
    } catch (error) { errors.push(String(error.message)) }
  }
  return errors
}

/** The upper-bound spelling that keeps an untested 0.3 prerelease out under includePrerelease. */
export function isClosedUpperBound(range) {
  const match = /<(\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?)/.exec(String(range))
  if (match === null) return false
  const bound = parseVersion(match[1])
  if (!bound) return false
  // `<0.3.0` is NOT closed against prereleases; `<0.3.0-0` (or an exact pin) is.
  if (bound.pre === null) return false
  return compareVersions(match[1], '0.0.0') > 0
}

/**
 * A declaration is safe when it either pins ONE version (no interval to leak through) or
 * carries a prerelease-closed upper bound. Written out because `>=0.2.2-0 <0.3.0` reads as
 * closed and is not: with includePrerelease it admits 0.3.0-alpha.1.
 * @param range - the engines.dsh string to classify.
 * @returns true for an exact pin or a prerelease-closed interval.
 */
export function isPinnedOrClosed(range) {
  const text = String(range).trim()
  if (!/[<>]/.test(text)) return parseVersion(text) !== undefined
  return isClosedUpperBound(text)
}

/**
 * Route additions that are legitimate over the archived 0.2.10 host, keyed by path with the release
 * that introduced each one. `scripts/history-check.mjs` compares against THIS list instead of
 * restating "exactly one route, added by 0.2.11": that literal was written while 0.2.11 was current,
 * and 0.2.13/0.2.14 add the two explicit GitHub Releases routes under the frozen contract
 * (contract-213-releases.md §1). Adding an entry here requires the reviewed contract that justifies
 * it; deleting one is a capability change too, and `vanished` stays a hard failure either way.
 */
export const HOST_ROUTE_ADDITIONS = Object.freeze({
  '/api/dsh-model-usage/local-update/metadata': '0.2.11',
  '/api/dsh-model-usage/remote-update/releases': '0.2.13',
  '/api/dsh-model-usage/remote-update/release-preview': '0.2.13',
})
