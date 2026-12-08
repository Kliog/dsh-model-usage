# Release history and the external fixture root

This repository is self-contained: `npm run build`, `npm test` and `npm run pack:local`
need nothing but the files in it and a Node.js runtime. Nothing here reads a neighbouring
directory, an older checkout or a parent folder.

The earlier releases of this plugin (0.1.0 and 0.2.0 … 0.2.10) are therefore **external
fixtures**. They are consulted by exactly one entry point, and only when you point it at
them:

```sh
node scripts/history-check.mjs --fixtures <dir>
# the same thing, through npm:
DSH_MODEL_USAGE_FIXTURE_ROOT=<dir> npm run check:history
npm run test:history                    # the same check as a test file
```

`<dir>` is a directory that holds the archived release tree:

```
<dir>/artifacts/local-dsh-model-usage-0.1.0.tgz
<dir>/artifacts/SHA256SUMS.txt
<dir>/artifacts/v0.2/local-dsh-model-usage-0.2.0.tgz
<dir>/artifacts/v0.2/SHA256SUMS.txt
… one directory per released version …
<dir>/artifacts/v0.2.10/local-dsh-model-usage-0.2.10.tgz
<dir>/artifacts/v0.2.10/SHA256SUMS.txt
```

## The chain stops at 0.2.10 — and 0.2.11 is deliberately not a release

`scripts/history-check.mjs` verifies 0.1.0 and 0.2.0 … 0.2.10. **0.2.11 is not in that chain,
by decision, not by omission.** A 0.2.11 tarball does exist in the maintainer's private
workspace, but it was built from a different tree than this one, was never published anywhere,
and is not a "release" a stranger can compare against. Admitting it to the chain would present
an unobtainable private artifact as published history and would give a future release a fixture
nobody else can supply.

What is enforced instead, in both places, so a version number can never be reused:

- `scripts/build.mjs` reads the version from `package.json` (one source, no duplicated literal)
  and refuses any build whose version is not a plain `X.Y.Z` **strictly above**
  `RELEASED_FLOOR` — in this tree `0.2.15`, declared once in `scripts/compat-baseline.mjs` and
  cross-checked by `b19`. 0.2.11 therefore stays skipped forever as a release number, and no
  number that ever produced an artifact here is ever reused.
- `scripts/history-check.mjs` fails if the version being checked is listed in its own
  predecessor chain, and never edits, moves or deletes an archived artifact — it only hashes
  and reads.
- An earlier version's `artifacts/v<old>/` directory and its `SHA256SUMS.txt` are read-only to
  every script here; a pack writes only `artifacts/v<current>/`. `--pack --immutable` refuses
  even to replace the *current* version's own prior artifact, which is the mode a tagged
  release build must run in.

The next number, **0.2.13**, is a development lane in this workspace only: no tag, no Release,
no package. It is the release that adds the chart totals series and the GitHub Releases source kind,
so its artifact — when it exists — will be `local-dsh-model-usage-0.2.13.tgz` attached to the tag
`v0.2.13`, with its own `SHA256SUMS.txt`. The published `v0.2.12` archive
(`2fb55e0c45c58fddae9d32d89faa0fc7ac1e4a21569df766f66bf5a288cc429f`) stays immutable: 0.2.13 is a
**new** version and never a replacement of that asset, and rebuilding `main` after the docs commits
already produces different bytes than the published 0.2.12 archive — which is precisely why a content
change must be a new number rather than a silent edit.

**0.2.13 was then built and never published** (`local-dsh-model-usage-0.2.13.tgz`, sha256
`15a106b1…0333`): its number is retired as a release number and the archive stays where it was built.
**0.2.14** is that same feature surface re-based onto the runtime it was written for, DSH
`0.2.3-alpha.3`; it was built and verified inside its own tree and its archive is **retained** there
(`local-dsh-model-usage-0.2.14.tgz`, 331 265 B, sha256 `4085e8d3…0655c`, with that directory's own
`SHA256SUMS.txt`) — also never published, and never rebuilt or replaced under that number. That is why
`RELEASED_FLOOR` was `0.2.14` in the 0.2.15 tree.

**0.2.15** is the totals-line interaction patch on top of that surface — only the chart's totals-line
interaction moved, the Host source was byte-for-byte the verified 0.2.14 host — and it was built, verified
and **packed** inside its own tree: `local-dsh-model-usage-0.2.15.tgz`, 347 071 B, sha256
`a050f3ec…84d9e`, with that directory's own `SHA256SUMS.txt` (`../dsh-model-usage-v0215/artifacts/v0.2.15/`).
It was never published either, and it is never rebuilt or replaced under that number. **That retained
archive is why `RELEASED_FLOOR` is `0.2.15` here** — the floor always names the highest version that ever
produced an artifact in this line, which is precisely the number no later release may take.

**0.2.16 is this repository.** It is a styling patch on top of the 0.2.15 surface: the chart's totals line
stops being drawn as a special case (ordinary palette colour, ordinary line width, a filled marker at the
shared visible radius instead of an oversized hollow ring), the Host source is byte-for-byte the same
verified 0.2.14 host 0.2.15 shipped, and no behaviour, route, attribute, stored key or setting moves. It
obeys the same self-containment rule: it packs only into its own `./artifacts/v0.2.16/`, it writes nothing
into the 0.2.13, 0.2.14 or 0.2.15 directories, and it takes no earlier archive as a build input. A pack of
0.2.16 that found `./artifacts/v0.2.16/local-dsh-model-usage-0.2.16.tgz` already there would refuse to
replace it under `--immutable`; the older numbers are not rewritten by construction, because their
directories are not this repository's output paths at all. As of this writing 0.2.16 is **prepared, not
built**: this tree has run `npm run check:base` only, so it has no `dist/`, no `artifacts/v0.2.16/` and no
`SHA256SUMS.txt` of its own yet.

So **0.2.12 is the first release this repository publishes**, built from a tagged commit, and
`0.2.11` is neither a release nor a fixture — and `0.2.13`, `0.2.14`, `0.2.15` and `0.2.16` are not
published either until someone approves a tag and a Release for them.

## What the history check proves


1. **Integrity.** Each predecessor archive is a regular file whose SHA-256 equals the
   digest published in that version's own `SHA256SUMS.txt` — and the manifest itself is
   re-read and compared, so a swapped archive and an edited manifest are both caught.
2. **Capability delta.** The 0.2.10 host is read out of the hash-verified archive
   (`package/dist/index.js`; no old source tree is needed) and compared with this
   `src/host/index.js`:
   - no `node:` builtin this host did not already import, and still only `node:` builtins;
   - no more outbound request call sites than 0.2.10 had — this release adds no network path;
   - the route delta is exactly the reviewed set in `scripts/compat-baseline.mjs`
     `HOST_ROUTE_ADDITIONS` — `GET local-update/metadata` (0.2.11) plus the two POST-only GitHub
     Releases routes `remote-update/releases` and `remote-update/release-preview` (0.2.13); nothing
     else may appear. `GET /api/dsh-model-usage/local-update/latest` stays registered and answers **410**;
   - the retired route still answers rather than disappearing.

## What it does not prove

It installs nothing, starts nothing and fetches nothing. It says nothing about whether an
old release behaved correctly in a browser — that is what `test/integration/` and
`test/host/` are for, and those run without any fixtures at all.

## No silent gating

There is deliberately no default fixture location and no fallback to a sibling directory:

| situation | behaviour |
|---|---|
| no `--fixtures` / `DSH_MODEL_USAGE_FIXTURE_ROOT` | `check:history` **fails**, listing what it needs |
| fixture root missing or not a directory | **fails** with that path |
| one archive or `SHA256SUMS.txt` absent | **fails**, listing every missing path |
| a digest differs from the published one | **fails**, printing both digests |
| integration tests that compare against 0.2.10 without a fixture root | report an explicit **SKIP with the reason** (`npm run test:history` is the entry that turns that skip into a failure) |

A history check that never ran must always be reported as **unverified**, never as a pass.
