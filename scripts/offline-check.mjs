#!/usr/bin/env node
/**
 * @local/dsh-model-usage 0.2.11 — OPTIONAL DSH-runtime capability probe.
 *
 *   node scripts/offline-check.mjs                # run and clean up
 *   node scripts/offline-check.mjs --keep         # keep the probe tree
 *   node scripts/offline-check.mjs --require-dsh  # a missing DSH runtime FAILS instead of skipping
 *
 * This probe is not part of `npm run build`, `npm test` or `npm run pack:local`: it is
 * the DSH-specific half of the verification, opt-in, and useful only on a machine that
 * actually has a DSH installation. It proves, without installing a real package,
 * starting a web server, or using a real browser profile, that one can:
 *  1. evaluate a ModuleLoader-shaped client bundle in a node:vm sandbox and
 *     materialize its factory with a react stub (the mock-UI primitive; needs no DSH);
 *  2. read display metadata through DSH's own `readPluginMeta` from an
 *     unpacked fixture under `.cache/assembly/` (the same reader install-check
 *     uses), with all locale/icon resources resolved inside the fixture;
 *  3. initialize and compose a throwaway profile through the real `dsh` CLI
 *     with DSH_HOME/TMPDIR redirected under `.cache/assembly/`, then run
 *     `dsh --profile <probe> --dump-config` without booting any app.
 *
 * Sections 2 and 3 need a `dsh` CLI on PATH and a readable DSH installation
 * (`DSH_INSTALL_DIR`, default `/usr/lib/node_modules/@deepseek-ai/dsh`). When either is
 * missing they are reported as `SKIPPED (<reason>)` and the probe still exits 0 — a skip
 * is never printed as a pass, and `--require-dsh` turns it into a failure. So "DSH
 * display metadata and profile composition" is UNVERIFIED on a machine without DSH, and
 * must be reported that way. Release history (the predecessor release archives) is not
 * probed here at all: that is `scripts/history-check.mjs`, which requires an explicit
 * fixture root and fails when it is missing.
 * No pnpm, no npm install, no network fetch, no service start, and no use of the
 * real DSH_HOME, profile, browser, or ledger.
 *
 * 0.2.11 moves only the discovery routes, so nothing here touches the update dialogs' network
 * surface: the remote update routes are NOT probed (they are disabled by default
 * and covered offline by the host tests with an injected transport, no real DNS
 * or socket), and the new source-manager rows are browser localStorage state the
 * probe never writes.
 */
import { spawnSync } from 'node:child_process'

import {
  cpSync, existsSync, mkdirSync, readFileSync, rmSync, statSync,
} from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import vm from 'node:vm'
import { DSH_INSTALL_DEFAULT, DSH_TARGET_VERSION, OFFLINE_PROFILE_NAME } from './compat-baseline.mjs'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const KEEP = process.argv.includes('--keep')
const DSH_INSTALL = process.env.DSH_INSTALL_DIR ?? DSH_INSTALL_DEFAULT
const REQUIRE_DSH = process.argv.includes('--require-dsh')
// The DSH-runtime half of this probe is OPTIONAL: it needs a `dsh` CLI on PATH and a
// readable DSH installation. With neither, those sections report SKIPPED — never a pass
// — and `--require-dsh` escalates a skip to a failure for environments that must prove it.
const dshVersionProbe = spawnSync('dsh', ['--version'], { encoding: 'utf8' })
const skipped = []
const DSH_SKIP_REASON = (() => {
  if (dshVersionProbe.status !== 0) return 'no `dsh` CLI on PATH'
  if (!existsSync(DSH_INSTALL)) return `no DSH installation at ${DSH_INSTALL} (set DSH_INSTALL_DIR)`
  return null
})()
const CHECK_ROOT = resolve(ROOT, '.cache', 'assembly', 'offline-check')
const HOME = join(CHECK_ROOT, 'home')
const TMP = join(CHECK_ROOT, 'tmp')
const META_ROOT = join(CHECK_ROOT, 'meta-probe')
const META_PACKAGE = join(META_ROOT, 'node_modules', '@local', 'dsh-model-usage')
const ISOLATION_ROOT = resolve(ROOT, '.cache', 'assembly')
const PROFILE = OFFLINE_PROFILE_NAME
const PROFILE_DIR = join(HOME, 'profiles', PROFILE)

// Hard isolation guards, before anything spawns the real CLI.
//  1. The operator's environment exports DSH_HOME (and often DSH_PROFILE=web). Every child here
//     gets a redirected DSH_HOME; this refuses to run at all if the redirect would land on the
//     real one, so a typo cannot compose a probe profile into the live web profile.
//  2. The probe only means what the release claims if it runs against the pinned runtime. A
//     different `dsh --version` here is a refusal, not a pass: engines.dsh is an exact pin.
if (resolve(HOME) === resolve(process.env.DSH_HOME ?? '') || resolve(CHECK_ROOT) === resolve(process.env.DSH_HOME ?? '')) {
  console.error('[offline-check] refusing to run: the isolated DSH_HOME resolves to the operator\'s real DSH_HOME')
  process.exit(1)
}
if (dshVersionProbe.status === 0) {
  const reported = (dshVersionProbe.stdout ?? '').trim()
  if (reported !== DSH_TARGET_VERSION) {
    console.error(`[offline-check] refusing to report: the installed dsh is ${reported}, this release pins ${DSH_TARGET_VERSION}`)
    process.exit(1)
  }
}

const failures = []
const fail = (message) => { failures.push(message) }
const need = (condition, message) => { if (!condition) fail(message); return condition }

const pkg = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8'))
/**
 * Identity gate: the package NAME is the contract (an installed profile refers to this
 * package by it, so it is pinned exactly). The version is NOT a literal here — it comes
 * from package.json and is checked as a plain X.Y.Z release shape. The rule "this version
 * has never been released before" belongs to scripts/build.mjs, which owns the single
 * version source; duplicating a version literal in every probe is how the 0.2.11 gate went
 * stale at the next bump.
 */
if (pkg.name !== '@local/dsh-model-usage' || !/^\d+\.\d+\.\d+$/.test(String(pkg.version))) {
  console.error(`[offline-check] unexpected package identity ${pkg.name}@${pkg.version}`)
  process.exit(1)
}

// Isolation guard: every mutable path is under this package's private cache.
for (const target of [CHECK_ROOT, HOME, TMP, META_ROOT, META_PACKAGE, PROFILE_DIR]) {
  if (!resolve(target).startsWith(`${ISOLATION_ROOT}/`)) {
    console.error(`[offline-check] refusing to run: path escaped ${ISOLATION_ROOT}: ${target}`)
    process.exit(1)
  }
}
if (existsSync(CHECK_ROOT) && statSync(CHECK_ROOT).isSymbolicLink()) {
  console.error(`[offline-check] refusing to run: check root is a symlink: ${CHECK_ROOT}`)
  process.exit(1)
}

const childEnv = { ...process.env, DSH_HOME: HOME, TMPDIR: TMP, TMP, TEMP: TMP }
console.log(`[offline-check] isolated DSH_HOME: ${HOME}`)
console.log(`[offline-check] isolated TMPDIR: ${TMP}`)
console.log('[offline-check] real DSH_HOME is not used by any child process')
rmSync(CHECK_ROOT, { recursive: true, force: true })
mkdirSync(HOME, { recursive: true })
mkdirSync(TMP, { recursive: true })
mkdirSync(META_PACKAGE, { recursive: true })
mkdirSync(join(META_PACKAGE, 'locale'), { recursive: true })
mkdirSync(join(META_PACKAGE, 'docs'), { recursive: true })

// ---------------------------------------------------------------------------
// 1. Mock-UI primitive: ModuleLoader wrapper + vm sandbox + react stub.
// ---------------------------------------------------------------------------
{
  const registrations = []
  const source = `
    window.__ModuleLoader__.load({
      id: '@local/dsh-model-usage',
      factory: function (require) {
        var module = { exports: {} };
        var exports = module.exports;
        var react = require('react');
        exports.inject = ['slots'];
        exports.apply = function (ctx) { ctx.slots.inject('main', function () { return null }); };
        exports.__probe = { react: typeof react, css: 'dshmu-page' };
        return module.exports;
      },
    });
  `
  const reactStub = new Proxy({}, {
    get(_target, prop) {
      if (prop === Symbol.toStringTag) return 'Module'
      return (...args) => ({ type: prop, props: args[1], children: args.slice(2) })
    },
  })
  const sandbox = {
    window: { __ModuleLoader__: { load: registration => registrations.push(registration) }, addEventListener() {} },
    document: {
      head: { appendChild() {} },
      createElement() { return { setAttribute() {}, textContent: '' } },
      querySelector() { return null },
      querySelectorAll() { return [] },
      addEventListener() {},
    },
    navigator: { language: 'zh-CN' },
    localStorage: { getItem: () => null, setItem() {}, removeItem() {} },
    fetch: () => { throw new Error('mock UI must not fetch during materialization') },
    location: { pathname: '/' },
    console,
  }
  try {
    vm.runInContext(source, vm.createContext(sandbox), { filename: 'mock-client.js' })
    need(registrations.length === 1, `mock UI: expected one registration, got ${registrations.length}`)
    if (registrations.length === 1) {
      const exports = registrations[0].factory(spec => {
        need(spec === 'react', `mock UI: factory requested "${spec}"`)
        return reactStub
      })
      need(exports?.__probe?.react === 'object' || exports?.__probe?.react === 'function',
        'mock UI: react stub was not materialized')
      need(typeof exports?.apply === 'function', 'mock UI: exports.apply missing')
      need(exports?.__probe?.css === 'dshmu-page', 'mock UI: probe marker missing')
    }
  } catch (error) {
    fail(`mock UI probe failed: ${error?.stack ?? error}`)
  }
  console.log('[offline-check] mock UI: ModuleLoader sandbox + react stub OK')
}

// ---------------------------------------------------------------------------
// 2. DSH display-metadata reader against an isolated unpacked fixture.
// ---------------------------------------------------------------------------
const bootEntry = join(DSH_INSTALL, 'node_modules/@deepseek-ai/dsh-app-boot/lib/index.js')
if (DSH_SKIP_REASON !== null) {
  skipped.push(`readPluginMeta display metadata: SKIPPED (${DSH_SKIP_REASON})`)
} else if (need(existsSync(bootEntry), `dsh-app-boot not found at ${bootEntry}`)) {
  for (const relative of ['package.json', 'locale/en.json', 'locale/zh.json', 'icon.svg', 'docs/DETAIL.md', 'docs/LOCAL-UPDATE.md']) {
    cpSync(join(ROOT, relative), join(META_PACKAGE, relative), { recursive: true })
  }
  const metaProbe = spawnSync('node', ['--input-type=module', '-e', `
    import { pathToFileURL } from 'node:url';
    const boot = await import(${JSON.stringify(`file://${bootEntry}`)});
    const parent = pathToFileURL(${JSON.stringify(join(META_PACKAGE, 'package.json'))}).href;
    const meta = boot.readPluginMeta(${JSON.stringify(pkg.name)}, parent);
    if (meta === undefined) { console.error('META UNDEFINED'); process.exit(1) }
    if (meta.error !== undefined) { console.error(String(meta.error)); process.exit(1) }
    const checks = {
      titleEn: meta?.title?.en, titleZh: meta?.title?.zh,
      descEn: meta?.description?.en, descZh: meta?.description?.zh,
      icon: typeof meta?.icon === 'string' && meta.icon.startsWith('data:image/'),
    };
    for (const [key, value] of Object.entries(checks)) {
      if (!value || (typeof value === 'string' && value.trim() === '')) { console.error('MISSING ' + key); process.exit(1) }
    }
    console.log(JSON.stringify({ titleEn: meta.title.en, iconPrefix: meta.icon.slice(0, 24) }));
  `], { cwd: HOME, env: childEnv, encoding: 'utf8' })
  const metaStderr = String(metaProbe.stderr ?? metaProbe.error?.message ?? '')
  need(metaProbe.status === 0, `readPluginMeta probe failed (status ${String(metaProbe.status)}): ${metaStderr.trim()}`)
  if (metaProbe.status === 0) {
    console.log(`[offline-check] DSH readPluginMeta: ${metaProbe.stdout.trim()}`)
  }
}

// ---------------------------------------------------------------------------
// 3. Real DSH CLI: isolated profile init + composition dump (no boot).
// ---------------------------------------------------------------------------
if (DSH_SKIP_REASON === null) {
  const init = spawnSync('dsh', ['plugin', '--profile', PROFILE, 'version-exemptions'], {
    cwd: CHECK_ROOT,
    env: childEnv,
    encoding: 'utf8',
  })
  need(init.status === 0, `profile bootstrap failed (${init.status}): ${String(init.stderr ?? init.error?.message ?? '').trim()}`)
  need(existsSync(PROFILE_DIR), 'isolated profile directory not created')
  if (existsSync(PROFILE_DIR)) {
    const manifest = JSON.parse(readFileSync(join(PROFILE_DIR, 'package.json'), 'utf8'))
    need(typeof manifest === 'object' && manifest !== null, 'isolated profile package.json is invalid')
    // Prove the selected profile lives under the redirected DSH_HOME.
    need(resolve(PROFILE_DIR).startsWith(`${resolve(HOME)}/`), 'profile path escaped isolated DSH_HOME')
  }

  const dump = spawnSync('dsh', ['--profile', PROFILE, '--dump-config'], {
    cwd: CHECK_ROOT,
    env: childEnv,
    encoding: 'utf8',
    maxBuffer: 16 * 1024 * 1024,
  })
  need(dump.status === 0, `--dump-config exited ${String(dump.status)}: ${String(dump.stderr ?? dump.error?.message ?? '').trim()}`)
  need((dump.stderr ?? '').trim() === '', `--dump-config wrote warnings: ${dump.stderr}`)
  need((dump.stdout ?? '').length > 0, '--dump-config produced no output')
  need(!(dump.stdout ?? '').includes('dsh-model-usage'), 'fresh isolated profile unexpectedly contains the plugin row')
  // The declared engines.dsh range must cover the real runtime (DSH re-checks
  // the same range at install and startup).
  const reportedVersion = spawnSync('dsh', ['--version'], { encoding: 'utf8' }).stdout.trim()
  const semverPath = join(DSH_INSTALL, 'node_modules', 'semver')
  if (need(existsSync(semverPath), `semver module not found under ${DSH_INSTALL} (engines.dsh probe skipped)`)) {
    const probe = spawnSync('node', ['--input-type=module', '-e', `
      const { satisfies } = await import(${JSON.stringify(`file://${semverPath}/index.js`)});
      const version = ${JSON.stringify(reportedVersion)};
      const range = ${JSON.stringify(pkg.engines?.dsh ?? '')};
      console.log(JSON.stringify({ version, range, ok: satisfies(version, range, { includePrerelease: true }) }));
    `], { cwd: CHECK_ROOT, env: childEnv, encoding: 'utf8' })
    need(probe.status === 0, `engines.dsh probe failed: ${String(probe.stderr ?? probe.error?.message ?? '').trim()}`)
    let verdict = null
    try { verdict = JSON.parse(probe.stdout) } catch { /* reported below */ }
    need(verdict !== null && verdict.ok === true,
      `engines.dsh "${pkg.engines?.dsh}" does not cover the installed dsh ${reportedVersion}: ${probe.stdout}`)
    console.log(`[offline-check] engines.dsh "${verdict.range}" covers the installed dsh ${verdict.version}`)
  }
  console.log(`[offline-check] dsh ${reportedVersion} dump-config OK (${(dump.stdout ?? '').length} bytes, no app boot)`)
} else {
  skipped.push(`isolated profile init + composition dump: SKIPPED (${DSH_SKIP_REASON})`)
}

// ---------------------------------------------------------------------------
// 4. Release history is verified elsewhere, on purpose.
// ---------------------------------------------------------------------------
console.log('[offline-check] release history: NOT checked here — run `npm run check:history -- --fixtures <dir>`')
console.log('[offline-check]   the predecessor archives are external fixtures; this probe needs no old release')

for (const note of skipped) console.log(`[offline-check] ${note}`)
if (skipped.length > 0 && REQUIRE_DSH) {
  for (const note of skipped) fail(note.replace(': SKIPPED', ': skipped while --require-dsh was set'))
}

if (failures.length > 0) {
  for (const message of failures) console.error(`[offline-check] FAIL: ${message}`)
  if (!KEEP) rmSync(CHECK_ROOT, { recursive: true, force: true })
  process.exit(1)
}

console.log(`[offline-check] ${skipped.length === 0 ? 'PASS' : 'PASS (partially)'} — mock UI and, where a DSH runtime exists, the DSH metadata reader and isolated profile init/dump-config were verified without install, boot or network.`)
console.log('[offline-check] NOT verified: real local-update install (b6 mocks the native RPC), real profile install, live UI pixels, service restart.')
if (!KEEP) {
  rmSync(CHECK_ROOT, { recursive: true, force: true })
  console.log('[offline-check] probe directory cleaned up')
} else {
  console.log(`[offline-check] kept: ${CHECK_ROOT}`)
}
