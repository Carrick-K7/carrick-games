import * as THREE from 'three';
import { DecorBench } from './villaDecorArtBench.js';
import { flowerVase, pottedPlant } from './villaDecorArtPlants.js';
import { heron, ribbon } from './villaDecorArtSculpture.js';
import { framedPrint } from './villaDecorArtFrames.js';

/** Sizes include the widest branch, easel foot and soft contact edge. Table
 * coordinates start on the desk, wall coordinates on the plaster. Both face +Z. */
export const DECOR_ART = [
  { id: 'quince', name: 'Quince in celadon', zh: '青瓷 · 海棠疏枝', mount: 'table', width: .32, depth: .20, height: .43 },
  { id: 'cosmos', name: 'Garden cosmos', zh: '白釉 · 秋英', mount: 'table', width: .235, depth: .16, height: .255 },
  { id: 'jade', name: 'Jade tree', zh: '紫砂 · 玉树', mount: 'table', width: .195, depth: .155, height: .185 },
  { id: 'fern', name: 'Fern in stoneware', zh: '炻器 · 翠蕨', mount: 'table', width: .305, depth: .21, height: .31 },
  { id: 'portrait-cat', name: 'Cat by the window', zh: '窗边的小猫', mount: 'table', width: .145, depth: .115, height: .18 },
  { id: 'portrait-dog', name: 'Puppy in clover', zh: '草地上的小狗', mount: 'table', width: .145, depth: .115, height: .18 },
  { id: 'estate', name: 'The garden pavilion', zh: '庄园花亭', mount: 'table', width: .225, depth: .125, height: .16 },
  { id: 'loop', name: 'Bronze ribbon', zh: '青铜 · 回环', mount: 'table', width: .205, depth: .135, height: .255 },
  { id: 'heron', name: 'White heron', zh: '白瓷 · 鹭', mount: 'table', width: .18, depth: .125, height: .28 },
  { id: 'print-lake', name: 'First light', zh: '版画 · 湖上初阳', mount: 'wall', width: 1.36, depth: .046, height: .88 },
  { id: 'print-grove', name: 'Birch path', zh: '版画 · 桦林小径', mount: 'wall', width: .88, depth: .046, height: 1.24 },
  { id: 'print-hills', name: 'Hills after rain', zh: '版画 · 雨后青峦', mount: 'wall', width: 1.52, depth: .046, height: .73 },
  { id: 'print-moon', name: 'Moonlit reeds', zh: '版画 · 芦岸月色', mount: 'wall', width: .91, depth: .046, height: .91 },
] as const;
export type DecorArtId = typeof DECOR_ART[number]['id'];

export function createDecorArt(id: DecorArtId): THREE.Group {
  const item = DECOR_ART.find(piece => piece.id === id)!;
  const bench = new DecorBench();
  switch (id) {
    case 'quince': case 'cosmos': flowerVase(bench, id); break;
    case 'jade': case 'fern': pottedPlant(bench, id); break;
    case 'loop': ribbon(bench); break;
    case 'heron': heron(bench); break;
    default: framedPrint(bench, id, item.width, item.height, item.depth);
  }
  return bench.finish(id);
}
