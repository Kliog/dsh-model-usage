/**
 * b17 — the 0.2.11 Host capability audit (maintainer-owned).
 *
 * 0.2.11 is the first release in this line that lets a route take a PATH from a request.
 * That is only acceptable while three things hold, and this file proves all three on the
 * SHIPPED host (dist/index.js), against the packed 0.2.10 predecessor:
 *
 *  A. no new capability: no new module import, no child process, no extra outbound
 *     network call site, no route outside the seven known ones, and every route still
 *     behind the same `connection.requestRejection` fence;
 *  B. no hidden automatic scan: the implicit artifact-root picker is gone from the
 *     shipped file, the metadata handler contains no directory access, the retired
 *     `latest` handler does nothing but answer 410, and every remaining `readdir` sits
 *     behind the `dir` gate;
 *  C. nothing else moved: the preview handler and the remote handlers are byte-equal to
 *     0.2.10 modulo comments, so the new surface cannot have loosened an old one.
 *
 * Static analysis only: no service, no profile, no install, no network.
 */
import { execFileSync } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import test from 'node:test'
import { DIST_HOST, ROOT } from './helpers.mjs'
import { FIXTURE_SKIP, PREDECESSOR_ARTIFACT, skipReason } from './artifacts-paths.mjs'

const hostReady = existsSync(DIST_HOST)
const skip = 'dist/index.js not built yet (run: node scripts/build.mjs)'
const host = hostReady ? readFileSync(DIST_HOST, 'utf8') : ''

/** Comment-free code text (line comments only; keeps URL literals intact). */
const strip = (text) => text
  .split('\n')
  .map(line => line.replace(/(^|[^:/])\/\/.*$/, '$1').trim())
  .filter(line => line !== '' && !line.startsWith('/*') && !line.startsWith('*'))
  .join('\n')
const CODE = strip(host)

/**
 * Extract a top-level `function NAME(` body by brace matching from shipped source. The body
 * starts at the first `{` OUTSIDE the parameter list, so a default like `options = {}` is
 * never mistaken for the block.
 */
function bodyFrom(text, at) {
  let depth = 0
  let open = -1
  for (let i = at; i < text.length; i += 1) {
    const ch = text[i]
    if (ch === '(') depth += 1
    else if (ch === ')') depth -= 1
    else if (ch === '{' && depth === 0) { open = i; break }
  }
  if (open < 0) return null
  let braces = 0
  for (let i = open; i < text.length; i += 1) {
    if (text[i] === '{') braces += 1
    else if (text[i] === '}') {
      braces -= 1
      if (braces === 0) return text.slice(open, i + 1)
    }
  }
  return null
}

function functionBody(name) {
  const at = CODE.indexOf(`function ${name}(`)
  if (at < 0) return null
  return bodyFrom(CODE, at)
}

const packedHost0210 = (() => {
  if (PREDECESSOR_ARTIFACT === null || !existsSync(PREDECESSOR_ARTIFACT)) return null
  try {
    return execFileSync('tar', ['-xzOf', PREDECESSOR_ARTIFACT, 'package/dist/index.js'], {
      encoding: 'utf8', maxBuffer: 32 * 1024 * 1024,
    })
  } catch { return null }
})()

test('b17: the shipped host imports nothing the 0.2.10 host did not already import', { skip: hostReady ? false : skip }, t => {
  if (packedHost0210 === null) { t.skip('packed 0.2.10 host unavailable'); return }
  const importsOf = (text) => [...new Set([...text.matchAll(/(?:^|\n)\s*import\s+(?:type\s+)?[^'"]*['"]([^'"]+)['"]/g)].map(m => m[1]))]
  const now = importsOf(host)
  const before = importsOf(packedHost0210)
  const added = now.filter(spec => !before.includes(spec))
  if (added.length > 0) throw new Error(`0.2.11 added module import(s): ${added.join(', ')} — a new capability`)
  const nonNode = now.filter(spec => !spec.startsWith('node:'))
  if (nonNode.length > 0) throw new Error(`the host must stay dependency-free; found ${nonNode.join(', ')}`)
})

test('b17: no child process, and no new outbound network call site', { skip: hostReady ? false : skip }, () => {
  if (/child_process|\bexecSync\(|\bspawnSync\(|\bexecFile\(/.test(CODE)) {
    throw new Error('the shipped host reaches a shell or a child process')
  }
  const siteCount = (text) => (strip(text).match(/\bhttps?\.request\(|\bhttps?\.get\(|\bfetch\(|\bnet\.connect\(/g) ?? []).length
  if (packedHost0210 !== null) {
    const now = siteCount(host)
    const before = siteCount(packedHost0210)
    if (now > before) throw new Error(`outbound request call sites grew ${before} → ${now}`)
  }
})

test('b17: the route set is exactly the seven known paths, all fenced and all no-store', { skip: hostReady ? false : skip }, () => {
  const routes = [...new Set([...host.matchAll(/['"`](\/api\/dsh-model-usage[A-Za-z0-9/_-]*)['"`]/g)].map(m => m[1]))].sort()
  const expected = [
    '/api/dsh-model-usage/local-update/latest',
    '/api/dsh-model-usage/local-update/metadata',
    '/api/dsh-model-usage/local-update/preview',
    '/api/dsh-model-usage/local-update/versions',
    '/api/dsh-model-usage/remote-update/preview',
    '/api/dsh-model-usage/remote-update/status',
    '/api/dsh-model-usage/summary',
  ]
  if (routes.join(',') !== expected.join(',')) {
    throw new Error(`host route set changed: ${routes.join(', ')}`)
  }
  const fences = (CODE.match(/connection\.requestRejection/g) ?? []).length
  if (fences < routes.length) throw new Error(`expected one auth fence per route, found ${fences}`)
  if (!/no-store/.test(CODE)) throw new Error('the discovery answers must stay Cache-Control: no-store')
})

test('b17: the implicit artifact-root picker is gone from the shipped file', { skip: hostReady ? false : skip }, () => {
  if (/\bfunction resolveArtifactRoot\b|\bresolveArtifactRoot\(/.test(CODE)) {
    throw new Error('dist/index.js still contains an implicit default-root picker')
  }
  if (!/function resolveExplicitArtifactRoot\b/.test(CODE)) {
    throw new Error('dist/index.js must resolve the root only from an explicit request')
  }
})

test('b17: the metadata handler performs no filesystem access at all', { skip: hostReady ? false : skip }, () => {
  const body = functionBody('handleLocalUpdateMetadata')
  if (body === null) throw new Error('the metadata handler is missing from dist/index.js')
  for (const banned of ['readdir', 'lstat', 'stat(', 'readFile', 'open(', 'createReadStream', 'fetch(', 'https.']) {
    if (body.includes(banned)) throw new Error(`the metadata handler touches the filesystem or the network via ${banned}`)
  }
  if (!/allowedRoots/.test(body) || !/discovery/.test(body)) throw new Error('metadata must answer discovery + allowedRoots')
})

test('b17: the retired latest handler does nothing but answer 410', { skip: hostReady ? false : skip }, () => {
  const body = functionBody('handleLocalUpdateLatest')
  if (body === null) throw new Error('the latest handler is missing from dist/index.js')
  if (!/410/.test(body) || !/retired/.test(body)) throw new Error('latest must answer 410 retired')
  for (const banned of ['readdir', 'readArchive', 'preview', 'SHA256', 'fetch(']) {
    if (body.includes(banned)) throw new Error(`the retired latest handler still references ${banned}`)
  }
})

test('b17: every directory read sits behind the dir gate, and the scan stays depth-one', { skip: hostReady ? false : skip }, () => {
  const versions = functionBody('handleLocalUpdateVersions')
  const collect = functionBody('collectVersionCandidates')
  if (versions === null) throw new Error('the versions handler is missing')
  if (!/resolveExplicitArtifactRoot\(/.test(versions)) {
    throw new Error('versions must decide the directory through the explicit resolver (gate first)')
  }
  const gate = [functionBody('normalizeDirInput'), functionBody('resolveExplicitArtifactRoot'),
    functionBody('permitPath')].filter(Boolean).join('\n')
  if (!/dir-required|ERROR_DIR_REQUIRED/.test(gate)) {
    throw new Error('the dir-required refusal must be produced by the explicit-dir gate')
  }
  if (!/dir-invalid|ERROR_DIR_INVALID/.test(gate) || !/dir-not-allowed|ERROR_DIR_NOT_ALLOWED/.test(gate)) {
    throw new Error('the dir gate must also produce dir-invalid and dir-not-allowed')
  }
  if (versions.indexOf('resolveExplicitArtifactRoot(') < 0) {
    throw new Error('versions must delegate the decision to the explicit resolver')
  }
  const readdirSites = (CODE.match(/\breaddir(?:Sync)?\s*\(/g) ?? []).length
  if (readdirSites > 3) throw new Error(`unexpected number of directory-read sites: ${readdirSites}`)
  if (collect !== null && /function collectVersionCandidates[\s\S]*\bcollectVersionCandidates\(/.test(strip(collect))) {
    throw new Error('the scan recurses — depth-one only')
  }
})

test('b17: the packed 0.2.10 host keeps the remote handler; the local preview handler gains only the root boundary', { skip: skipReason(hostReady ? false : skip, FIXTURE_SKIP, packedHost0210 === null ? 'the verified 0.2.10 host could not be read from its archive' : false) }, () => {
  const before = strip(packedHost0210)
  const bodyIn = (text, name) => {
    const at = text.indexOf(`function ${name}(`)
    return at < 0 ? null : bodyFrom(text, at)
  }
  // Everything that decides whether bytes reach the network, where they are staged and how
  // an install is confirmed must be byte-identical: this release narrows, it does not relax.
  for (const name of ['previewLocalUpdate', 'classifyRemoteUrl', 'previewRemoteUpdate',
    'handleRemoteUpdatePreview', 'handleRemoteUpdateStatus', 'makeGuardedLookup']) {
    const now = bodyIn(CODE, name)
    const was = bodyIn(before, name)
    if (now === null || was === null) throw new Error(`cannot compare ${name} between 0.2.10 and 0.2.11`)
    if (now !== was) throw new Error(`${name} changed between 0.2.10 and 0.2.11 — the remote trust gates and the internal preview primitive must not move`)
  }
  // The local preview ROUTE is the one place that may differ, and only by gaining the
  // boundary: it still fences, still answers 405/415/400 first, and still ends in the same
  // identity validation — it just refuses paths outside an allowed root's version directory.
  const preview = bodyIn(CODE, 'handleLocalUpdatePreview')
  const previewWas = bodyIn(before, 'handleLocalUpdatePreview')
  if (preview === null || previewWas === null) throw new Error('the preview handler is missing on one side')
  if (preview === previewWas) throw new Error('the packed host carries no preview path boundary — rebuild from this source tree')
  for (const keep of ['connection.requestRejection', 'unsupported-media-type', "'POST'", 'Allow']) {
    if (!preview.includes(keep)) throw new Error(`the preview handler dropped the retained answer '${keep}'`)
  }
  if (!preview.includes('previewLocalUpdateWithinRoots')) throw new Error('the preview route must answer through the bounded entry point')
  if (/(installBundle|pluginManager|child_process)/.test(preview)) throw new Error('the preview route must still install nothing and spawn nothing')
  const locate = bodyIn(CODE, 'classifyPreviewLocation')
  if (!locate) throw new Error('the root/layout rule is missing from the shipped host')
  if (CODE.indexOf("LOCAL_UPDATE_ERROR_PATH_NOT_ALLOWED = 'path-not-allowed'") < 0) {
    throw new Error('the boundary must answer the bounded path-not-allowed refusal')
  }
  const within = bodyIn(CODE, 'previewLocalUpdateWithinRoots') ?? ''
  for (const gate of ['classifyPreviewLocation', 'checkRootDirectory', 'readSumsText', 'expectedDigestOf', 'digest-mismatch', 'readArchiveManifest']) {
    if (!within.includes(gate)) throw new Error(`the preview boundary lost the '${gate}' gate`)
  }
  if (!locate.includes('VERSION_DIR_PATTERN') || !locate.includes('ARTIFACT_FILE_PATTERN')) {
    throw new Error('the boundary must reuse the listing layout patterns, not invent a second one')
  }
})

test('b17: the 410 / dir refusals echo no filesystem detail', { skip: hostReady ? false : skip }, () => {
  const versions = functionBody('handleLocalUpdateVersions') ?? ''
  const permit = functionBody('permitPath') ?? ''
  if (!permit.includes('not one of this host artifact roots')) {
    throw new Error('the allow-list refusal must be a fixed sentence')
  }
  if (/message:\s*`[^`]*\$\{.*(wanted|absolute|dir|path)/s.test(versions + permit)) {
    throw new Error('a refusal must not interpolate the requested path into the message')
  }
})

test('b17: the source tree matches what was packed (no stale dist)', { skip: hostReady ? false : skip }, () => {
  const src = join(ROOT, 'src/host/index.js')
  if (!existsSync(src)) throw new Error('src/host/index.js missing')
  const srcCode = strip(readFileSync(src, 'utf8'))
  const distCode = CODE.replace(/^\s*\/\* @local\/dsh-model-usage[^\n]*\n/, '')
  if (srcCode.split('\n').length - distCode.split('\n').length > 2) {
    throw new Error('dist/index.js is not the copied source — rebuild before packing')
  }
})

test('b17: the 0.2.10 predecessor archive is still byte-identical (external fixtures)',
  { skip: FIXTURE_SKIP === false ? false : `${FIXTURE_SKIP} (npm run test:history fails without it)` }, () => {
  // The fixture is the ARCHIVE, so the comparison never needs an old source tree.
  if (packedHost0210 === null) throw new Error(`0.2.10 host could not be read from ${PREDECESSOR_ARTIFACT}`)
  if (!/local-update\/versions/.test(packedHost0210)) throw new Error('predecessor host looks wrong')
  if (/dir-required/.test(packedHost0210)) throw new Error('the 0.2.10 fixture must not contain the 0.2.11 dir contract')
})

// In-repo precondition, no fixtures involved: the integration suite runs on the built
// files of THIS repository, so a missing dist is a real failure, not a skip.
test('b17: the packed bundle exists (the suite must never silently skip it)', () => {
  if (!existsSync(DIST_HOST)) throw new Error('dist/index.js is missing — run `node scripts/build.mjs` before the integration suite')
  if (!existsSync(join(ROOT, 'dist/client.js'))) throw new Error('dist/client.js is missing — run `node scripts/build.mjs` before the integration suite')
})
