// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (c) 2026 Carrick contributors. Test-only DOM adapter to graduated src/mix, NOT a game entry.
import { MixSession, mixBlobSource as blobSource, mixFilenameId as filenameId,
  readCsfMetadata as readCsf, readPktMetadata as readPkt } from '/src/mix/index.ts';
const sha = async bytes => [...new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))].map(n => n.toString(16).padStart(2, '0')).join('');
function check(ok, reason) { if (!ok) throw new Error(reason); }
// Inputs come solely from the user's selected FileList and its supplied relative
// mapping. No fetch, filesystem path resolution, uploads, Node or persisted bytes.
export async function verifySelectedFiles(paths, plans) {
  const input = document.querySelector('input'), files = [...input.files];
  check(files.length === 179 && paths.length === files.length, 'Expected 179 selected Files');
  const selected = new Map(), reads = [], archives = new Map(), lifetime = new AbortController();
  const session = new MixSession({ signal: lifetime.signal });
  try {
    for (let i = 0; i < paths.length; i++) {
      const path = paths[i];
      check(typeof path === 'string' && !path.startsWith('/') && !path.includes('\\') && path.split('/').every(p => p && p !== '.' && p !== '..'), 'Unsafe selected-file mapping');
      check(!selected.has(path.toLowerCase()) && files[i].name === path.slice(path.lastIndexOf('/') + 1), 'Duplicate/incorrect file mapping');
      selected.set(path.toLowerCase(), files[i]);
    }
    async function openArchive(root, chain = []) {
      const key = JSON.stringify([root, chain]);
      if (archives.has(key)) return archives.get(key);
      let archive;
      if (chain.length === 0) {
        const file = selected.get(root.toLowerCase()); check(file instanceof File, 'Missing selected File');
        const source = blobSource(file);
        archive = await session.open({ size: source.size, async readRange(offset, length) {
          reads.push({ file: root, offset, length }); return source.readRange(offset, length);
        } });
      } else {
        const parent = await openArchive(root, chain.slice(0, -1));
        archive = await parent.openNested(chain[chain.length - 1]);
      }
      archives.set(key, archive); return archive;
    }
    // The essential user path runs FIRST, from selected Files and public filename
    // IDs alone. No Node reference plan, extracted bytes, offsets or keys are used.
    const targetStatsBefore = session.stats;
    const local = await openArchive('ra2.mix', [filenameId('local.mix')]);
    const multi = await openArchive('multi.mix');
    const rules = await local.readEntry(filenameId('rules.ini')), map = await multi.readEntry(filenameId('mp02t2.map'));
    const targets = [{ name: 'rules.ini', bytes: rules.length, sha256: await sha(rules) }, { name: 'mp02t2.map', bytes: map.length, sha256: await sha(map) }];
    check(targets[0].bytes === 541915 && targets[0].sha256 === 'fd1e95cea0306ea78049dc81c8cd816e18c28c496872a1ff02edd50bd082062f', 'rules hash mismatch');
    check(targets[1].bytes === 204050 && targets[1].sha256 === '9ffad3f52a777452a4803b58011d5bc13f6468069092cb4889139a3b1fd85c9f', 'map hash mismatch');
    const targetStatsAfter = session.stats;
    // Only now consult the pre-existing Node metadata as an independent audit
    // oracle for the rest of the indexes. It is not a user import prerequisite.
    const allIndexIds = new Set(), indexResults = [];
    for (const plan of plans) {
      const archive = await openArchive(plan.root, plan.chain);
      const indexHash = await sha(new TextEncoder().encode(JSON.stringify(archive.entries)));
      check(archive.bytes === plan.bytes && archive.flags === plan.flags && archive.entries.length === plan.count && indexHash === plan.indexHash, 'Index differs from Node reference');
      check(archive.checksum === plan.checksum, 'Checksum presence differs');
      for (const e of archive.entries) allIndexIds.add(e.id);
      indexResults.push({ root: plan.root, chain: plan.chain, bytes: archive.bytes, count: archive.entries.length, flags: archive.flags, checksum: archive.checksum, indexHash });
    }
    const indexStats = { requestedBytes: session.stats.requestedBytes - rules.length - map.length, readCalls: session.stats.readCalls - 2 };
    const language = await openArchive('language.mix');
    const pktBytes = await local.readEntry(filenameId('missions.pkt')), csfBytes = await language.readEntry(filenameId('ra2.csf'));
    const maps = readPkt(pktBytes), csf = readCsf(csfBytes), labels = new Map(csf.labels.map(label => [label.label.toLowerCase(), label.value]));
    const available = maps.filter(m => m.candidates.some(c => allIndexIds.has(c.id)));
    const localized = available.filter(m => labels.has(m.description.toLowerCase()));
    const metadata = { catalogEntries: maps.length, availableCatalogEntries: available.length, localizedAvailableEntries: localized.length,
      distinctAvailableMapIds: new Set(available.flatMap(m => m.candidates.filter(c => allIndexIds.has(c.id)).map(c => c.id))).size,
      csfLabelCount: csf.labelCount, csfStringCount: csf.stringCount,
      pkt: { bytes: pktBytes.length, sha256: await sha(pktBytes) }, csf: { bytes: csfBytes.length, sha256: await sha(csfBytes) } };
    // No raw INI/MAP/CSF/title strings are returned, posted, logged or stored.
    rules.fill(0); map.fill(0); pktBytes.fill(0); csfBytes.fill(0);
    return { selectedFileCount: files.length, indexes: indexResults, targets, metadata, stats: session.stats, directTargetsBeforeReferenceAudit: true, targetStatsBefore, targetStatsAfter, indexStats, reads };
  } finally { lifetime.abort(); session.dispose(); archives.clear(); selected.clear(); input.value = ''; }
}
