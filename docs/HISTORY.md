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
  `RELEASED_FLOOR = 0.2.11`. 0.2.11 therefore stays skipped forever as a release number.
- `scripts/history-check.mjs` fails if the version being checked is listed in its own
  predecessor chain, and never edits, moves or deletes an archived artifact — it only hashes
  and reads.
- An earlier version's `artifacts/v<old>/` directory and its `SHA256SUMS.txt` are read-only to
  every script here; a pack writes only `artifacts/v<current>/`. `--pack --immutable` refuses
  even to replace the *current* version's own prior artifact, which is the mode a tagged
  release build must run in.

So **0.2.12 is the first release this repository publishes**, built from a tagged commit, and
`0.2.11` is neither a release nor a fixture.

## What the history check proves


1. **Integrity.** Each predecessor archive is a regular file whose SHA-256 equals the
   digest published in that version's own `SHA256SUMS.txt` — and the manifest itself is
   re-read and compared, so a swapped archive and an edited manifest are both caught.
2. **Capability delta.** The 0.2.10 host is read out of the hash-verified archive
   (`package/dist/index.js`; no old source tree is needed) and compared with this
   `src/host/index.js`:
   - no `node:` builtin this host did not already import, and still only `node:` builtins;
   - no more outbound request call sites than 0.2.10 had — this release adds no network path;
   - the route delta is exactly one addition, `GET /api/dsh-model-usage/local-update/metadata`;
     `GET /api/dsh-model-usage/local-update/latest` stays registered and answers **410**;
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
