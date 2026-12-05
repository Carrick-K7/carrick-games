# Firmware and build-tool license record

## RA2 VM firmware: GPL-3.0-or-later

The unchanged [assembly](<../../src/upstream/vm86/boot.asm>) and [reference firmware](<../../src/upstream/vm86/boot.bin>) originate from ra2-games/ra2 revision `fc4dd415628216e21e09e80d233ba228692b12dc`. The pinned upstream package declares `GPL-3.0-or-later`; the existing [source inventory](<../ra2vm/SOURCE_MANIFEST.json>) records that license for both files. This rebuild introduces no changes to their bytes or notices.

The exact [GNU GPL v3 text](<../ra2vm/LICENSE>), [upstream contributors](<../ra2vm/CONTRIBUTORS.md>) and [integration notice](<../ra2vm/NOTICE.md>) remain in the existing RA2 VM notice directory. The newly assembled output remains GPL-covered firmware; using NASM does not relicense it under NASM's license. Corresponding-source/build-material and notice obligations remain applicable to any later distribution. This local verification is not a binary publication or a claim that those distribution obligations have been discharged.

## NASM: BSD-2-Clause; Debian packaging: GPL-2.0-or-later

The extracted Ubuntu `nasm 2.16.01-1build1` package's [copyright notice](<NASM-COPYRIGHT.txt>) is retained byte-for-byte, SHA-256 `cc42d1d93aedec675ce979cd2a7ae6ad280219be43f63683dfc96388b8c5cc81`.

It identifies NASM as the **2-clause BSD license** and includes the complete copyright, conditions and disclaimer. The separate Debian packaging notices declare GPL version 2 or later. The cached package description's sentence saying NASM is LGPL is stale; it is not used as the license authority here.

NASM and its Debian payload remain solely in the external build-toolchain prefix; neither is added to the runtime source, package dependencies or game assets. Their use is restricted here to assembling the open-source firmware. No proprietary EA executable, asset or game license is supplied or changed by this task.
