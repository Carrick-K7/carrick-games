# Browser MIX prototype — notices and provenance

This prototype is **GPL-3.0-or-later**, with no warranty. Copyright (c) 2026 Carrick contributors, and (c) The OpenRA Developers and Contributors for the adapted Blowfish implementation/tables. The complete GNU GPL v3 text is retained in [COPYING](COPYING). No game program or proprietary game asset is included or licensed by these notices.

## Fixed upstream reference

OpenRA revision **9636b63eaee62fcb60ef2e896e7985bdf2f1ee68**, GPL-3.0-or-later:

| Reference | SHA-256 | Use |
| --- | --- | --- |
| [Blowfish.cs](https://raw.githubusercontent.com/OpenRA/OpenRA/9636b63eaee62fcb60ef2e896e7985bdf2f1ee68/OpenRA.Mods.Cnc/FileFormats/Blowfish.cs) | `1dd9a45e8875398e17bb9cb6078b7b962c0f73fe2f95c22d8270969da7ffa4cc` | Retained verbatim in [upstream/Blowfish.cs](upstream/Blowfish.cs); cipher/key schedule port and mechanically extracted P/S tables. |
| [BlowfishKeyProvider.cs](https://raw.githubusercontent.com/OpenRA/OpenRA/9636b63eaee62fcb60ef2e896e7985bdf2f1ee68/OpenRA.Mods.Cnc/FileFormats/BlowfishKeyProvider.cs) | `2505dbea6d11933d9bf73f809b31123c13c122195ae2d892cb2a25859f0eda07` | Public MIX format modulus and block ordering, via existing Node tool. |
| [PackageEntry.cs](https://raw.githubusercontent.com/OpenRA/OpenRA/9636b63eaee62fcb60ef2e896e7985bdf2f1ee68/OpenRA.Mods.Cnc/FileSystem/PackageEntry.cs) | `e3ec4e716b4c6bf3feaef0bbbf1385d6f6521f65cb53fff1501bd02480107fd2` | Classic and CRC32 filename ID rules, via existing Node tool. |
| [MixFile.cs](https://raw.githubusercontent.com/OpenRA/OpenRA/9636b63eaee62fcb60ef2e896e7985bdf2f1ee68/OpenRA.Mods.Cnc/FileSystem/MixFile.cs) | `661705808fcad525ef940ee315cd1de0652a7051ddc272ba6bac62db72a87ddb` | Header/index and encrypted block layout, via existing Node tool. |
| [COPYING](https://raw.githubusercontent.com/OpenRA/OpenRA/9636b63eaee62fcb60ef2e896e7985bdf2f1ee68/COPYING) | `e79e9c8a0c85d735ff98185918ec94ed7d175efc377012787aebcf3b80f0d90b` | Verbatim GPL v3 license text. |

Additional format references: Olaf van der Spek's [XCC MIX format documentation](http://xhp.xwis.net/documents/MIX_Format.html), GPL-2.0-or-later; [CSF format revision 3973](https://modenc2.markjfox.net/index.php?title=CSF_File_Format&oldid=3973). No XCC implementation code is imported at runtime. The corresponding browser source, original Blowfish source, deterministic generation script, synthetic tests, compiler configuration and verification runner are all retained here. No runtime network code is used.

## Modification record — 2026-11-01

- Adapted Blowfish to TypeScript byte-array ECB with explicit unsigned 32-bit arithmetic, owned output, bounded blocks, per-instance tables and disposal. Standard 16 rounds; no padding. This is an archive-format decoder, **not** a general-purpose security/constant-time encryption API.
- [generate-constants.mjs](generate-constants.mjs) verifies the **entire upstream source SHA** before extracting exactly 18 P and 1024 S words. The words are the conventional hexadecimal fractional digits of pi. They were not hand-copied or invented. [blowfish-constants.ts](blowfish-constants.ts) is reproducible offline; no mathematical runtime generator or mutable global table is required.
- Ported filename IDs and 80-byte → 56-byte public-format BigInt key decoding from the already validated adjacent [Node inspection tool](../inspect-original-mix.mjs). Removed Buffer, Node crypto and whole-archive reads from the browser modules. The Node tool is only a test oracle; production modules do not import it.
- Replaced whole-file parsing with selected Blob/File slices and nested offset windows. Added per-session size/count/depth/I/O budgets, exact declared-length checks, owned bytes, immutable metadata, abort/disposal and failure behavior.
- Added independent bounded CSF/PKT data readers. The test fixtures contain only authored synthetic strings, not original titles, personal information or original resources.

## Published test data

[upstream/vectors-2.txt](upstream/vectors-2.txt) is the published numerical Blowfish test-vector data by **Eric Young**, hosted by Bruce Schneier at [vectors-2.txt](https://www.schneier.com/wp-content/uploads/2015/12/vectors-2.txt), retrieved 2026-11-01, SHA-256 `d61b2748f239e1366cb3ad32e572788900eae157897b52a52bfd00a99a9da9f1`. Attribution is retained in the file. Tests use the 34 ECB triples and 24 key-schedule results, including the duplicate zero-key vector. The numerical vectors are test data, not a copied third-party cipher implementation, and this notice does not purport to relicense their publisher's accompanying material.

The archive RSA/Blowfish transform is public asset-format decoding for locally selected lawful mod inputs. It does not execute or modify original programs, media checks, serial-number handling or entitlement/authorization checks. A decoded archive or matching digest proves neither ownership nor permission to redistribute game content.
