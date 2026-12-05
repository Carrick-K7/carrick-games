# Unchanged RA2 VM firmware: verified rebuild

Verified on **2026-11-01 Asia/Shanghai** (assembly timestamps are recorded in UTC). This is a local assembly/reproducibility check, not a runtime/game test or a publication.

## Corresponding source

Upstream: [ra2-games/ra2, revision fc4dd415628216e21e09e80d233ba228692b12dc](<https://github.com/ra2-games/ra2/tree/fc4dd415628216e21e09e80d233ba228692b12dc>).

The local pinned upstream checkout was read-only at that revision. Its firmware and the vendored [assembly](<../../src/upstream/vm86/boot.asm>) / [reference binary](<../../src/upstream/vm86/boot.bin>) have the same hashes. Neither firmware file was changed during this task.

| Input | Bytes | SHA-256 |
| --- | ---: | --- |
| [Assembly](<../../src/upstream/vm86/boot.asm>) | 11780 | `9dcb5be2c3d15d564a5032d1d48f5c2bf1cd20d404e63355017c2c2d0f51cbc6` |
| [Reference binary](<../../src/upstream/vm86/boot.bin>) | 65536 | `2a20018d4657c06c46cf5e2d28fc574678c03a8ca5262606c42a67a2f7ab7387` |

The original [package build script, line 26](<https://github.com/ra2-games/ra2/blob/fc4dd415628216e21e09e80d233ba228692b12dc/package.json#L26>) is:

```sh
nasm -f bin -o src/vm86/boot.bin src/vm86/boot.asm
```

The pinned [testing guide, line 17](<https://github.com/ra2-games/ra2/blob/fc4dd415628216e21e09e80d233ba228692b12dc/docs/TESTING.md#L17>) requires rebuilding after assembly changes and checking firmware differences. Those local source documents were read before building. This assembly has no external include/incbin inputs. Its own `BITS 16`, `BITS 32`, `ORG 0xF0000` and final padding/reset-vector directives control the image; no extra NASM definitions or linker stage are required.

## Assembler provenance

Host NASM was absent and remains uninstalled. Existing `apt-cache show nasm=2.16.01-1build1` and `apt-cache policy nasm` identified Ubuntu Noble universe amd64:

- Payload: [official Ubuntu HTTPS archive](<https://archive.ubuntu.com/ubuntu/pool/universe/n/nasm/nasm_2.16.01-1build1_amd64.deb>).
- Debian package version: `2.16.01-1build1`; executable reports `NASM version 2.16.01`.
- Payload: **458884 bytes**, SHA-256 `22eede0f2dd62343b0298182f62f7485704fe02f166395b02c92a8883377e0b3`, matching the cached package-index metadata.
- Extracted executable: **1944312 bytes**, SHA-256 `9b9ed9dd9a5ed930a57e32ebd1556415376e73028f17fa5b4bf43afdb61972e9`.
- Download used curl with HTTPS-only original/redirect protocols and normal certificate validation: HTTP 200, `ssl_verify_result=0`, unchanged effective URL. No insecure TLS flags or alternate CA/profile settings.
- The package was hash/size verified **before** `dpkg-deb --extract` into the new dedicated prefix `/root/projects/red-homestead-native-reference/firmware-toolchain/nasm-2.16.01-1build1-amd64/root`. No maintainer scripts were run. The executable uses the host's existing compatible shared libraries; no host package or permission was changed.
- Trust boundary: existing local apt-cache metadata is the index trust anchor. This task did not refresh apt indexes or independently reverify the signed InRelease chain. The package-description LGPL sentence is stale; the actual packaged copyright identifies NASM as BSD-2-Clause (see [license record](<LICENSE.md>)).

Raw package metadata, HTTP headers, TLS result, payload and extracted package remain in the dedicated external toolchain directory. Relevant text and hashes are retained in the [machine-readable evidence](<build-evidence.json>).

## Actual result and limits

Two separate invocations in newly created external directories produced **65536 bytes each**, byte-for-byte equal to each other and the unchanged original reference. All three SHA-256 values are `2a20018d4657c06c46cf5e2d28fc574678c03a8ca5262606c42a67a2f7ab7387`. Both assembler exits were 0 with empty stdout/stderr; both runs confirmed source, reference and NASM hashes were stable. The second run deliberately supplied an unwanted caller `NASMENV`; the tool's minimal child environment excluded it.

[Build instructions](<BUILD.md>) describe the reusable [firmware-only tool](<../../tools/build-firmware.mjs>). It assembles a byte-exact source snapshot in a fresh external directory; it never copies output over the source-tree reference. Existing-directory, symlink-directory, missing/relative NASM, unknown-option, in-repository-output and failed-version refusal checks also passed (eight cases).

Only the firmware build tool and this new evidence/license/instructions directory were added by this subtask. No source, Core/VMMemory/kernel/loader, source manifest/modification record, root documents, package metadata or lockfile was edited by this subtask; other agents may work concurrently outside its ownership. No project dependencies were installed; no apt install, host permissions/CA/profile/service changes, cleanup, commit, push or deployment occurred. No firmware, synthetic guest or original game program was executed; only the assembler and build-tool safety checks ran. No TLS/thread support was implemented. This proves the unchanged image's assembly provenance, **not** its runtime semantics, compatibility or game startup.

The earlier [integration modification record](<../ra2vm/MODIFICATIONS.md>) correctly describes that earlier scoped import as not having rebuilt firmware. This separate evidence records the later successful rebuild without changing that historical record. Any future assembly modification needs fresh output/evidence and independent behavioral validation; this baseline result does not validate future firmware. Retain exact corresponding source, notices and necessary build materials with any later GPL-covered distribution. Local cache paths or upstream URLs alone are not publication closure.
