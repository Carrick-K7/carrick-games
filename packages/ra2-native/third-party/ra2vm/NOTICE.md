# RA2 VM execution closure

Upstream: <https://github.com/ra2-games/ra2>, pinned commit `fc4dd415628216e21e09e80d233ba228692b12dc`.

License: **GPL-3.0-or-later**, as declared by that revision's root and relay package metadata. The original [GNU GPL v3 text](<LICENSE>), [relay license](<relay-LICENSE>) and [contributors](<CONTRIBUTORS.md>) are retained verbatim. Existing source comments/notices are retained; changed copies carry dated modification notices. No proprietary game bytes are included. Open-source boot firmware is accompanied by its assembly source.

The vendored layout preserves upstream `src/` relative paths beneath the [execution source directory](<../../src/upstream/>). The seven browser-only relay files preserve their package's `src/` layout beneath `upstream/relay/`. The `BattleResult` contract is extracted from the upstream control package's source without importing its AI/control runtime.

- [Source inventory](<SOURCE_MANIFEST.json>): exhaustive file mapping, original and local SHA-256 values, modification descriptions, license records.
- [Modification record](<MODIFICATIONS.md>): default policies, per-file changes, unchanged firmware provenance and verification limits.
- Execution entry: [VmCore](<../../src/upstream/adapter/vmCore.ts>).
- RA2 host composition: [composition](<../../src/upstream/games/ra2/composition.ts>).

This is a local source integration, not a published release or proof that a game started. Distribution of the combined GPL-covered program must include its exact corresponding source, modifications and necessary build/install materials under the applicable terms. The parent integration owns the separately licensed v86 browser binding/WASM and immutable game-artifact delivery; these are not supplied or licensed by this RA2 VM inventory. Users must supply their own complete lawful installation. Native protection, launcher, installation and authorization checks are not removed or replaced.

Excluded: React UI, PostHog, AI graphics/agents, YR/MO implementations, relay servers, Node networking and automatic remote resource downloads. The browser relay client source is retained solely as the dependency closure of the real WinSock compatibility mixin; the provided composition disables networking and DirectPlay defaults fail closed.
