# Firmware-only rebuild instructions

Requires an existing Node.js installation (tested: 24.22.1) and an explicitly selected working NASM executable (tested: Ubuntu 24.04 amd64 package `2.16.01-1build1`). No project dependency install, package-manager build, CPU build, game resources or game execution is required.

## Reuse the verified external assembler

Run from the repository root. The parent external directory must already exist; choose a **new, nonexistent** output directory for every invocation:

```sh
node packages/ra2-native/tools/build-firmware.mjs \
  --nasm /root/projects/red-homestead-native-reference/firmware-toolchain/nasm-2.16.01-1build1-amd64/root/usr/bin/nasm \
  --outdir /root/projects/red-homestead-native-reference/firmware-build/baseline-c
```

The [tool](<../../tools/build-firmware.mjs>) uses Node built-ins only, requires both absolute paths, resolves their parents, rejects all existing output directories (including empty directories and symlinks) and refuses in-repository output. It does not search PATH for NASM, download anything, delete anything, change permissions, install files or repair a host.

It reads current [assembly](<../../src/upstream/vm86/boot.asm>) and [reference binary](<../../src/upstream/vm86/boot.bin>), retains an exact assembly snapshot, and invokes the explicitly selected executable with:

```sh
/absolute/path/to/nasm -f bin -o boot.bin boot.asm
```

The command's working directory is the exclusively created external output directory. This is the upstream `-f bin` command with paths redirected to the preserved source snapshot and new output. Its child environment contains only `LANG=C`, `LC_ALL=C`, `TZ=UTC`; caller NASMENV/loader environment is not inherited. The current self-contained source needs no include paths. Future external assembly inputs are refused until a complete hashed input closure is implemented and reviewed.

Each run retains the snapshot, generated binary, stdout/stderr and a JSON manifest containing source/reference/NASM/tool hashes, tool and Node versions, argv/cwd, UTC start/end times, return codes, output size/hash, source stability and exact-byte comparison (including mismatch count and first 32 differing offsets). No reference binary is written. Exit 0 requires a successful assembler, stable inputs, exactly 65536 output bytes and equality with the current reference. A changed source still produces an artifact, but if it differs from the old reference the tool deliberately exits nonzero and preserves the difference evidence; **do not replace the reference merely to force a pass**. Assembler/version failure is recorded non-successfully. Preflight refusals happen before artifact creation.

For two independent checks, invoke again with another new outdir, then compare both outputs and the reference:

```sh
cmp /absolute/first/output/boot.bin /absolute/second/output/boot.bin
cmp packages/ra2-native/src/upstream/vm86/boot.bin /absolute/first/output/boot.bin
sha256sum /absolute/first/output/boot.bin /absolute/second/output/boot.bin
```

## Recreate the user-space NASM prefix

This does **not** use `apt install` or `apt-get download`. The latter had a previously reported host `setgroups` limitation and was not retried. The task used existing `apt-cache` metadata and a direct official Ubuntu HTTPS payload. It did not escalate privileges or bypass a policy denial. The following commands require an existing parent directory and a **new** dedicated prefix; they retain failures rather than overwriting or cleaning them:

```sh
set -eu
set -C
PREFIX=/absolute/existing/parent/new-nasm-2.16.01-1build1-amd64
test ! -e "$PREFIX" && test ! -L "$PREFIX"
mkdir "$PREFIX"
apt-cache show nasm=2.16.01-1build1 > "$PREFIX/apt-cache-show.txt"
apt-cache policy nasm > "$PREFIX/apt-cache-policy.txt"
# Confirm the package metadata names this exact payload and SHA-256 before downloading.
curl --fail --show-error --location --proto '=https' --proto-redir '=https' \
  --tlsv1.2 --connect-timeout 20 --max-time 120 \
  --dump-header "$PREFIX/download-headers.txt" \
  --output "$PREFIX/nasm_2.16.01-1build1_amd64.deb" \
  --write-out 'effective_url=%{url_effective}\nhttp_code=%{http_code}\nssl_verify_result=%{ssl_verify_result}\nsize_download=%{size_download}\n' \
  https://archive.ubuntu.com/ubuntu/pool/universe/n/nasm/nasm_2.16.01-1build1_amd64.deb \
  > "$PREFIX/download-result.txt"
printf '%s  %s\n' \
  22eede0f2dd62343b0298182f62f7485704fe02f166395b02c92a8883377e0b3 \
  "$PREFIX/nasm_2.16.01-1build1_amd64.deb" | sha256sum -c -
test "$(stat -c %s "$PREFIX/nasm_2.16.01-1build1_amd64.deb")" = 458884
mkdir "$PREFIX/root"
dpkg-deb --extract "$PREFIX/nasm_2.16.01-1build1_amd64.deb" "$PREFIX/root"
"$PREFIX/root/usr/bin/nasm" -v
printf '%s  %s\n' \
  9b9ed9dd9a5ed930a57e32ebd1556415376e73028f17fa5b4bf43afdb61972e9 \
  "$PREFIX/root/usr/bin/nasm" | sha256sum -c -
```

Stop on metadata/hash/TLS/executable incompatibility; never fall back to disabling certificate validation, installing host packages or silently using another assembler. The package requires amd64 and an existing compatible libc (metadata: `libc6 >= 2.38`). Extracting a Debian package is not a portable replacement for those host prerequisites. Retain its packaged copyright; see [license notes](<LICENSE.md>).

## Evidence

The [recorded evidence](<build-evidence.json>) embeds both successful run manifests, input identities, download/index facts and eight safety checks. The original artifacts remain in the external `firmware-build/baseline-a` and `firmware-build/baseline-b` directories. These are retained evidence, not destinations for future overwrites.

No automatic cleanup is supplied. If cleanup is later explicitly authorized, first verify each resolved real path is an exclusively owned artifact from the intended run. No cleanup was needed or performed in this verification.
