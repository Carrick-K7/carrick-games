# Synthetic Windows encoding verification

This fixture tests the actual `Win32Shim` dispatch and guest-memory interface plus pure code-page conversions. It does **not** start the CPU, load game resources, or establish original RA2 Chinese-name/gameplay compatibility. No native Windows execution was available.

## References and implementation scope

- [Microsoft MultiByteToWideChar](https://learn.microsoft.com/en-us/windows/win32/api/stringapiset/nf-stringapiset-multibytetowidechar)
- [Microsoft WideCharToMultiByte](https://learn.microsoft.com/en-us/windows/win32/api/stringapiset/nf-stringapiset-widechartomultibyte)
- [Code Page Identifiers](https://learn.microsoft.com/en-us/windows/win32/intl/code-page-identifiers)
- [Microsoft WindowsBestFit data/format](https://www.unicode.org/Public/MAPPINGS/VENDORS/MICSFT/WindowsBestFit/readme.txt), distributed under [Unicode License V3](https://www.unicode.org/license.txt).

The runtime supports CP950, CP936, CP1252 and UTF-8 (65001). CP_ACP (0) and CP_OEMCP (1) retain 950. Other pages fail with 87; composition/glyph flags are explicitly unsupported (1004), not approximated with Unicode normalization. Legacy MB flags are 0/1/8/9; legacy WC flags are 0/0x400; UTF-8 MB flags are 0/8 and WC flags 0/0x80. Invalid encoding replacement targets the documented Vista+ semantics, not Win9x/XP. Legacy custom defaults must be exactly one valid code-page character; invalid defaults fail with 87. The bounded input/terminated scan is 1,048,576 bytes or UTF-16 units; exceeding it returns 8 rather than truncated success. Invalid guest ranges produce 87/998. Buffer shortages produce 122; WCTMB may write a complete-character prefix, never beyond capacity. BOOL output is four bytes. Successful calls retain the preceding last-error value.

Browser WHATWG Big5 and CPython `cp950` are **not** identical to Windows CP950. Windows EUDC ranges and WCTABLE canonical duplicate/best-fit choices are taken from Microsoft's tables. Inverting a host decoder, using UTF-8 for unknown pages, and generic NFKD best-fit substitution are deliberately avoided. The generated data in [windowsEncoding.ts](../../src/windowsEncoding.ts) includes a retained Unicode copyright/permission notice.

| Source | Original SHA-256 | Decode / encode records |
| --- | --- | --- |
| [bestfit950.txt](https://www.unicode.org/Public/MAPPINGS/VENDORS/MICSFT/WindowsBestFit/bestfit950.txt) | `cf8c23389a42a226ea707f7ec32c665556d1fc3364db25bd765ce64d54eaee2a` | 19,850 / 20,321 |
| [bestfit936.txt](https://www.unicode.org/Public/MAPPINGS/VENDORS/MICSFT/WindowsBestFit/bestfit936.txt) | `e5070a2d6ad26619f5872ddbe64d3381c11620af5adbb04cda0f0abb1a91fdae` | 24,070 / 24,482 |
| [bestfit1252.txt](https://www.unicode.org/Public/MAPPINGS/VENDORS/MICSFT/WindowsBestFit/bestfit1252.txt) | `72ea23c939c5b26fae7aded0207b327e2f3902d7d3c168d7087f5cfc38ee76a9` | 256 / 698 |

[generate-tables.py](generate-tables.py) uses Python stdlib only. It checks these source hashes and writes only the marked generated block. Tables use fixed legal byte ranges and bounded reverse arrays; WCTABLE overrides preserve canonical duplicates and best-fit mappings. There is no runtime network access or dependency. These mapping tables pin NLS data; they do not prove all behavior of every Windows release.

## Run

From repository root:

```sh
npx vitest run packages/ra2-native/tests/windowsEncoding.test.ts
npx tsc --noEmit --target ES2020 --module ESNext --moduleResolution bundler --lib ES2020,DOM --strict --skipLibCheck packages/ra2-native/src/windowsEncoding.ts
node packages/ra2-native/browser-build/verify-encoding.mjs
```

The last command downloads **only development reference data**, checks its hashes, compares Python stdlib vectors, and runs actual Chromium shim cases plus all Microsoft decode/encode records (including `WC_NO_BEST_FIT_CHARS`) independently of the runtime's packed data. The fixture server has `hmr:false`, uses an ephemeral loopback port, denies external browser requests and closes browser/Vite/server in `finally`. Generated reports are in ignored [artifacts/](artifacts/).

## Observed local result, 2026-10-31

Node 24.22.1 / CPython 3.12.3 / Chromium 147.0.7727.15:

- 13 focused Vitest tests and strict ES2020 codec typecheck passed.
- 11 real-shim browser cases passed, including NUL/query/exact lengths, character-vs-byte counts, UTF-8 BOM/surrogates, illegal sequences, flags/pages/defaults/BOOL, buffer guards, guest-range and resource bounds.
- Independent published Microsoft table checks: 44,176 decode records, 45,501 encode records, 45,501 no-best-fit checks.
- 3,440 shared Python reference vectors matched. Ten additional Python CP950 extension vectors differ from Windows; every difference is recorded and independently explained by the Microsoft table (Windows EUDC slots), not hidden by changing conversion expectations.
- Zero browser page errors or external requests; all cleanup steps completed.

The evidence is synthetic API/mapping evidence only, **not** native Windows differential testing or RA2 resource/game validation. The first unit run caught a fixture sentinel that a preceding conversion had overwritten; it was reset before the next independent operation. The initial broader Python scan exposed CPython CP950 extensions; the final verifier records those disagreements instead of treating CPython as an oracle for Windows-only mappings.
