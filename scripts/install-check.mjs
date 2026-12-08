#!/usr/bin/env node
/**
 * @local/dsh-model-usage 0.2.11 — OPTIONAL DSH install/discovery composition check.
 *
 *   node scripts/install-check.mjs                # run the check, clean up after
 *   node scripts/install-check.mjs --keep         # keep the check profile for inspection
 *   node scripts/install-check.mjs --require-dsh  # a missing DSH runtime FAILS, never skips
 *
 * What it does — entirely inside `./.cache/assembly/install-check`, no server,
 * no network beyond the local npm pack, and the real profile untouched
 * (DSH_HOME and TMPDIR are redirected):
 *
 *  1. Bootstrap a throwaway profile through the REAL dsh CLI
 *     (`dsh plugin --profile "$PROFILE" version-exemptions` initializes a
 *     profile without pnpm).
 *  2. `npm pack` the current tree (private npm cache under `.cache/assembly/`)
 *     and unpack it into `<profile>/node_modules/@local/dsh-model-usage`,
 *     mirroring the end state a `pnpm add` produces.
 *  3. Record the bundle selection the way the real installer does: the
 *     package name goes into `dsh.profile.bundles` of the profile manifest
 *     (plus the dependency entry). The user patch layer stays untouched —
 *     the composition loads THIS package's own `cordis.patch.yml` as a
 *     bundle layer, which is what an install activates.
 *  4. Compose the profile through the real CLI (`dsh --profile "$PROFILE"
 *     --dump-config`) and assert exactly one `dsh-model-usage` row (the
 *     package's own bundle patch) is present with a clean exit and empty
 *     stderr.
 *  5. Run DSH's own display-metadata reader (`readPluginMeta` from
 *     `@deepseek-ai/dsh-app-boot`) against the INSTALLED package and assert
 *     localized title/description/icon come back.
 *
 * This is a package-discovery and config-composition verification — NOT a
 * real install or activation: no pnpm execution, no running server, no
 * enablement state, no service start/stop, and no second server.
 *
 * 0.2.2 local update (retained through 0.2.11; 0.2.7 adds the read-only
 * GET local-update/versions scan beside the retained latest discovery; 0.2.8
 * keeps that scan untouched and only changes the total-window chart grain;
 * 0.2.9 keeps all three local routes untouched and ADDS the opt-in remote
 * surface POST /api/dsh-model-usage/remote-update/preview plus
 * GET /api/dsh-model-usage/remote-update/status, which is disabled unless the
 * row config sets remoteUpdateEnabled — and it stays disabled in every check
 * this script runs, so no outbound request is ever made from here).
 * 0.2.11 DOES move the discovery surface — `dir` becomes required on
 * /local-update/versions, the non-scanning /local-update/metadata route is added, and
 * /local-update/latest is retired to 410 — while the row shape, the injections and the
 * absence of a Config block stay exactly as in 0.2.10 (so this composition check proves
 * the same layer shape as the 0.2.10 one). 0.2.11 relaxes no
 * gate, and scripts/build.mjs asserts the exact 0.2.11 host SURFACE instead of the
 * 0.2.10 host-equality oracle (seven routes, the five dir refusal codes, the 410 retirement,
 * no new node: import, no new outbound call site), so this composition check proves the
 * same layer shape while the discovery behaviour moved.
 * This check is DSH-specific and OPT-IN: it needs a `dsh` CLI on PATH and a readable
 * DSH installation (`DSH_INSTALL_DIR`, default /usr/lib/node_modules/@deepseek-ai/dsh).
 * Without them it prints SKIPPED and exits 0, because package composition can only be
 * proven against a real DSH runtime — an absent runtime is an UNVERIFIED item, not a pass.
 * `--require-dsh` turns that skip into a failure for environments that must prove it.
 * Nothing here touches the real profile, and nothing here installs a package.
 *
 * b6 covers the authenticated preview and the mocked native installBundle
 * transport (no real DNS or socket). This script deliberately exercises
 * discovery/composition only; it does not call the self-update endpoint, the
 * native install RPC, or install a real package.
 */
import { execFileSync, spawnSync } from 'node:child_process'
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { DSH_INSTALL_DEFAULT, DSH_TARGET_VERSION, INSTALL_CHECK_PROFILE_NAME } from './compat-baseline.mjs'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const KEEP = process.argv.includes('--keep')
const DSH_INSTALL = process.env.DSH_INSTALL_DIR ?? DSH_INSTALL_DEFAULT
const PROFILE = INSTALL_CHECK_PROFILE_NAME
const CHECK_ROOT = resolve(ROOT, '.cache', 'assembly', 'install-check')
const HOME = join(CHECK_ROOT, 'home')
const PROFILE_DIR = join(HOME, 'profiles', PROFILE)
const CACHE = join(CHECK_ROOT, 'npm-cache')
const TMP = join(CHECK_ROOT, 'tmp')
const ISOLATION_ROOT = resolve(ROOT, '.cache', 'assembly')

const failures = []
const fail = (message) => { failures.push(message) }
const need = (condition, message) => { if (!condition) fail(message); return condition }
const childEnv = { ...process.env, DSH_HOME: HOME, TMPDIR: TMP, TMP, TEMP: TMP }

const pkg = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8'))
const tarballName = `local-dsh-model-usage-${pkg.version}.tgz`

// Isolation guard: refuse to run if any redirected path escapes .cache/assembly.
for (const target of [CHECK_ROOT, HOME, CACHE, TMP]) {
  if (!resolve(target).startsWith(`${ISOLATION_ROOT}/`)) {
    console.error(`[install-check] refusing to run: isolated path escaped ${ISOLATION_ROOT}: ${target}`)
    process.exit(1)
  }
}
const REQUIRE_DSH = process.argv.includes('--require-dsh')
const dshVersionProbe = spawnSync('dsh', ['--version'], { encoding: 'utf8' })
const DSH_SKIP_REASON = (() => {
  if (dshVersionProbe.status !== 0) return 'no `dsh` CLI on PATH'
  if (!existsSync(DSH_INSTALL)) return `no DSH installation at ${DSH_INSTALL} (set DSH_INSTALL_DIR)`
  return null
})()
if (DSH_SKIP_REASON !== null) {
  console.log(`[install-check] SKIPPED (${DSH_SKIP_REASON})`)
  console.log('[install-check] package discovery and config composition are therefore UNVERIFIED on this machine.')
  console.log('[install-check] `npm run build`, `npm test` and `npm run pack:local` do not depend on this check.')
  process.exit(REQUIRE_DSH ? 1 : 0)
}

/**
 * Identity gate: the package NAME is the contract (an installed profile refers to this
 * package by it, so it is pinned exactly). The version is NOT a literal here — it comes
 * from package.json and is checked as a plain X.Y.Z release shape. The rule "this version
 * has never been released before" belongs to scripts/build.mjs, which owns the single
 * version source; duplicating a version literal in every probe is how the 0.2.11 gate went
 * stale at the next bump.
 */
// Isolation and target guards. The operator's shell exports DSH_HOME (and DSH_PROFILE=web); every
// child here runs with a redirected DSH_HOME under .cache/assembly, and this refuses outright if
// that redirect would collide with the real one. The runtime version must also equal the pinned
// target — this check exists to prove the claim, not to report a pass from some other DSH.
if (resolve(HOME) === resolve(process.env.DSH_HOME ?? '')) {
  console.error('[install-check] refusing to run: the isolated DSH_HOME resolves to the operator\'s real DSH_HOME')
  process.exit(1)
}
{
  const runtimeManifest = join(DSH_INSTALL, 'package.json')
  if (existsSync(runtimeManifest) && dshVersionProbe.status === 0) {
    const installed = JSON.parse(readFileSync(runtimeManifest, 'utf8')).version
    const reported = (dshVersionProbe.stdout ?? '').trim()
    if (installed !== DSH_TARGET_VERSION || reported !== DSH_TARGET_VERSION) {
      console.error(`[install-check] refusing to report: dsh CLI ${reported} / install ${installed}, this release pins ${DSH_TARGET_VERSION}`)
      process.exit(1)
    }
  }
}
if (pkg.name !== '@local/dsh-model-usage' || !/^\d+\.\d+\.\d+$/.test(String(pkg.version))) {
  console.error(`[install-check] unexpected package identity ${pkg.name}@${pkg.version}`)
  process.exit(1)
}
// Prove the declared engines.dsh range covers the installed runtime before any
// composition: DSH validates the same range at install and startup, and the
// is an exact pin on the installed runtime, so the probe below compares it against
// `dsh --version` rather than trusting a range: DSH evaluates engines.dsh with
// includePrerelease, and a range such as ">=0.2.2-0 <0.3.0" would silently admit 0.3.0-alpha.1.
{
  const runtimePkg = join(DSH_INSTALL, 'package.json')
  const runtimeVersion = existsSync(runtimePkg)
    ? JSON.parse(readFileSync(runtimePkg, 'utf8')).version
    : null
  if (runtimeVersion !== null) {
    const semverPath = join(DSH_INSTALL, 'node_modules', 'semver')
    const check = spawnSync('node', ['--input-type=module', '-e', `
      const { satisfies } = await import(${JSON.stringify(`file://${semverPath}/index.js`)});
      const version = ${JSON.stringify(runtimeVersion)};
      const range = ${JSON.stringify(pkg.engines?.dsh ?? '')};
      console.log(JSON.stringify({ version, range, ok: satisfies(version, range, { includePrerelease: true }) }));
    `], { cwd: ROOT, env: childEnv, encoding: 'utf8' })
    need(check.status === 0, `engines.dsh probe failed: ${String(check.stderr ?? check.error?.message ?? '').trim()}`)
    let verdict = null
    try { verdict = JSON.parse(check.stdout) } catch { /* reported below */ }
    need(verdict !== null && verdict.ok === true,
      `engines.dsh "${pkg.engines?.dsh}" does not cover the installed dsh ${runtimeVersion}: ${check.stdout}`)
    if (verdict !== null && verdict.ok === true) {
      console.log(`[install-check] engines.dsh "${verdict.range}" covers the installed dsh ${verdict.version}`)
    }
  }
}
if (!existsSync(join(ROOT, 'dist/index.js')) || !existsSync(join(ROOT, 'dist/client.js'))) {
  console.error('[install-check] dist/ is incomplete; run `npm run build` first')
  process.exit(1)
}

console.log(`[install-check] isolated DSH_HOME: ${HOME}`)
console.log(`[install-check] isolated TMPDIR: ${TMP}`)
rmSync(CHECK_ROOT, { recursive: true, force: true })
mkdirSync(CACHE, { recursive: true })
mkdirSync(TMP, { recursive: true })

// 1. Profile bootstrap through the real CLI (no pnpm needed for this step).
const init = spawnSync('dsh', ['plugin', '--profile', PROFILE, 'version-exemptions'], {
  cwd: CHECK_ROOT,
  env: childEnv,
  encoding: 'utf8',
})
need(init.status === 0, `profile bootstrap failed (${init.status}): ${init.stderr}`)
need(existsSync(join(PROFILE_DIR, 'package.json')), 'profile package.json not created')

// 2. Pack + unpack into the profile's node_modules.
const pack = spawnSync('npm', ['pack', '--cache', CACHE, '--pack-destination', CHECK_ROOT], {
  cwd: ROOT, env: childEnv, encoding: 'utf8',
})
need(pack.status === 0, `npm pack failed: ${pack.stderr}`)
need(existsSync(join(CHECK_ROOT, tarballName)), `expected tarball ${tarballName} not produced`)
const installedDir = join(PROFILE_DIR, 'node_modules', '@local', 'dsh-model-usage')
mkdirSync(dirname(installedDir), { recursive: true })
execFileSync('tar', ['-xzf', join(CHECK_ROOT, tarballName), '-C', dirname(installedDir)], { env: childEnv })
cpSync(join(dirname(installedDir), 'package'), installedDir, { recursive: true })
rmSync(join(dirname(installedDir), 'package'), { recursive: true, force: true })
need(existsSync(join(installedDir, 'dist/index.js')), 'installed package is missing dist/index.js')
need(existsSync(join(installedDir, 'dist/client.js')), 'installed package is missing dist/client.js (full pack required)')
need(existsSync(join(installedDir, 'docs/UPGRADE.md')), 'installed package is missing docs/UPGRADE.md')
need(existsSync(join(installedDir, 'docs/LOCAL-UPDATE.md')), 'installed package is missing docs/LOCAL-UPDATE.md')

// 3. Real-installer-style bundle selection: dependency entry + dsh.profile.bundles.
//    The user patch layer stays `[]`; composition loads this package's own
//    cordis.patch.yml as the bundle layer.
const manifestPath = join(PROFILE_DIR, 'package.json')
const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'))
manifest.dependencies = { ...manifest.dependencies, [pkg.name]: pkg.version }
manifest.dsh = {
  ...manifest.dsh,
  profile: { ...(manifest.dsh?.profile ?? {}), bundles: [...new Set([...(manifest.dsh?.profile?.bundles ?? []), pkg.name])] },
}
writeFileSync(manifestPath, `${JSON.stringify(manifest, undefined, 2)}\n`)

// 4. Compose through the real CLI; assert exactly one row, exit clean.
const dump = spawnSync('dsh', ['--profile', PROFILE, '--dump-config'], {
  cwd: CHECK_ROOT,
  env: childEnv,
  encoding: 'utf8',
  maxBuffer: 16 * 1024 * 1024,
})
need(dump.status === 0, `--dump-config exited ${dump.status}: ${dump.stderr}`)
need((dump.stderr ?? '').trim() === '', `--dump-config wrote warnings: ${dump.stderr}`)
const rowMatches = (dump.stdout ?? '').match(/id: dsh-model-usage/g) ?? []
need(rowMatches.length === 1, `composed profile tree must contain exactly one dsh-model-usage row, got ${rowMatches.length}`)
need(dump.stdout.includes(`name: '${pkg.name}'`),
  'composed profile tree does not contain the dsh-model-usage row contributed by the bundle patch')

// 5. DSH's own display-metadata reader against the installed package.
const bootEntry = join(DSH_INSTALL, 'node_modules/@deepseek-ai/dsh-app-boot/lib/index.js')
if (!need(existsSync(bootEntry), `dsh-app-boot not found at ${bootEntry}`)) {
  for (const message of failures) console.error(`[install-check] FAIL: ${message}`)
  process.exit(1)
}
const metaProbe = spawnSync('node', ['--input-type=module', '-e', `
  import { pathToFileURL } from 'node:url';
  const boot = await import(${JSON.stringify(`file://${bootEntry}`)});
  // readPluginMeta(specifier, parentURL): parentURL anchors package resolution.
  const parent = pathToFileURL(${JSON.stringify(join(installedDir, 'package.json'))}).href;
  const meta = boot.readPluginMeta(${JSON.stringify(pkg.name)}, parent);
  const checks = {
    titleEn: meta?.title?.en, titleZh: meta?.title?.zh,
    descEn: meta?.description?.en, descZh: meta?.description?.zh,
    icon: typeof meta?.icon === 'string' && meta.icon.startsWith('data:image/'),
  };
  for (const [key, value] of Object.entries(checks)) {
    if (!value || (typeof value === 'string' && value.trim() === '')) { console.error('MISSING ' + key); process.exit(1) }
  }
  console.log('META OK');
`], { cwd: PROFILE_DIR, env: childEnv, encoding: 'utf8' })
need(metaProbe.status === 0, `readPluginMeta probe failed: ${metaProbe.stderr}`)
need(/META OK/.test(metaProbe.stdout), 'readPluginMeta did not confirm all display fields')

if (failures.length > 0) {
  for (const message of failures) console.error(`[install-check] FAIL: ${message}`)
  console.error(`[install-check] profile kept at ${PROFILE_DIR} for diagnosis`)
  process.exit(1)
}

console.log('[install-check] PASS — profile bootstrap, tarball unpack, package resolution, one-row CLI composition, and display-metadata read all verified in isolation.')
console.log('[install-check] NOT verified: real local-update install (mocked only), real-profile installation, activation, UI rendering in a browser, service restart.')
if (!KEEP) {
  rmSync(CHECK_ROOT, { recursive: true, force: true })
  console.log('[install-check] check directory cleaned up')
} else {
  console.log(`[install-check] kept: ${CHECK_ROOT}`)
}
