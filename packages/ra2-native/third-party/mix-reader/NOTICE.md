# Native MIX reader — third-party notices and modification record

The graduated pure reader in [src/mix](../../src/mix/index.ts) is **GPL-3.0-or-later**, with no warranty. Copyright (c) 2026 Carrick contributors; the adapted Blowfish code/tables retain Copyright (c) The OpenRA Developers and Contributors. The complete license is [COPYING](COPYING). No proprietary game bytes are included or licensed by this notice.

## Fixed source provenance

All OpenRA references are pinned to revision **9636b63eaee62fcb60ef2e896e7985bdf2f1ee68**, under GPL-3.0-or-later. [manifest.json](manifest.json) records exact original paths, hashes and uses. Verbatim copies retain their original copyright/license headers:

- [Blowfish.cs](sources/Blowfish.cs): `1dd9a45e8875398e17bb9cb6078b7b962c0f73fe2f95c22d8270969da7ffa4cc`
- [BlowfishKeyProvider.cs](sources/BlowfishKeyProvider.cs): `2505dbea6d11933d9bf73f809b31123c13c122195ae2d892cb2a25859f0eda07`
- [PackageEntry.cs](sources/PackageEntry.cs): `e3ec4e716b4c6bf3feaef0bbbf1385d6f6521f65cb53fff1501bd02480107fd2`
- [MixFile.cs](sources/MixFile.cs): `661705808fcad525ef940ee315cd1de0652a7051ddc272ba6bac62db72a87ddb`
- [COPYING](COPYING): `e79e9c8a0c85d735ff98185918ec94ed7d175efc377012787aebcf3b80f0d90b`

Canonical upstream base: [OpenRA fixed revision](https://github.com/OpenRA/OpenRA/tree/9636b63eaee62fcb60ef2e896e7985bdf2f1ee68). Additional format references are Olaf van der Spek's [XCC MIX documentation](http://xhp.xwis.net/documents/MIX_Format.html), GPL-2.0-or-later, and [CSF format revision 3973](https://modenc2.markjfox.net/index.php?title=CSF_File_Format&oldid=3973). No upstream binary or XCC implementation is executed or imported at runtime. Source copies in this directory are separate from, and do not alter, the native VM's upstream receipt sources.

## Modification record — 2026-11-01

1. Adapted standard 16-round Blowfish to pure TS byte-array ECB, explicit uint32 arithmetic, no padding, bounded input, per-instance key schedules, owned output and disposal. The algorithm is an archive-format decoder, not a constant-time/general security API.
2. Mechanically generated 18 P + 1024 S words from the full-SHA-verified upstream source. These are conventional hexadecimal fractional digits of pi, not invented or hand-copied constants. [generate-constants.mjs](generate-constants.mjs) reproduces [blowfish-constants.ts](../../src/mix/blowfish-constants.ts) offline; `--check` verifies exact equality and `--stdout` emits the deterministic result without overwriting source.
3. Reused the already-validated rules from [inspect-original-mix.mjs](../../tools/inspect-original-mix.mjs) for filename IDs, public-format BigInt key transform and archive layout, independently ported without Buffer/Node crypto. The 80-byte → 56-byte transform is an archive format rule, **not** a game entitlement/license key.
4. Replaced whole-archive reads with caller-selected Blob/File bounded slices, nested offset windows, hard size/count/depth/I/O budgets, frozen readonly metadata, owned entry bytes, abort handling and disposal. Added bounded independent CSF/PKT metadata extraction; no original titles or resource fixtures are embedded.
5. Graduated the reviewed browser prototype into `src/mix/`, preserving all seven implementation bodies, changing only source-location notice comments and adding a pure local barrel. The original prototype/history remains unchanged. Package-owned Vitest cases preserve all 22 original cases, with child-local Node OpenSSL as an independent test-only oracle, plus graduated API/provenance/closure contracts. This scoped migration does not edit the parent-owned package root entry, scene/VM/ModPlan/storage/UI code or publication metadata.

## Reproduce the constants

From the checkout root, using only the existing Node installation:

```sh
node packages/ra2-native/third-party/mix-reader/generate-constants.mjs --check
node packages/ra2-native/third-party/mix-reader/generate-constants.mjs --stdout
```

The corresponding modified source is the complete local `src/mix` closure; the deterministic generator, retained upstream code, compiler configurations and tests are also retained in this package. There is no runtime download or npm crypto dependency.

## Published mathematical test data

[sources/vectors-2.txt](sources/vectors-2.txt) retains **Eric Young**'s published numerical Blowfish test vectors, hosted by Bruce Schneier at [vectors-2.txt](https://www.schneier.com/wp-content/uploads/2015/12/vectors-2.txt), retrieved 2026-11-01; SHA-256 `d61b2748f239e1366cb3ad32e572788900eae157897b52a52bfd00a99a9da9f1`. The 34 ECB triples and 24 key-schedule results are numerical known-answer test data, not an imported cipher implementation. Their attribution is retained; this notice does not purport to relicense the publisher's accompanying material.

## Limit of this component

Archive checksum trailers are only **present-unverified**, not authenticated or signature-verified. Format decoding neither proves lawful ownership nor authorizes redistribution. No original executable, installer, media check, serial-number handling or program authorization check is executed or changed. Graduation into a library is not a game integration, peaceful-mode verification, complete-original compatibility claim or publication of supported native gameplay.
