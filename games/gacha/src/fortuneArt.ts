// Fixed positions in the local collection atlas, independent of catalogue order.
const tiles = [
  'ring', 'headphones', 'phone', 'watch',
  'bag', 'car', 'supercar', 'luxury',
  'villa', 'yacht', 'jet', 'island',
  'arena', 'gold', 'bitcoin', 'diamond',
];

export function fortuneArt(id: string): string {
  if (id === 'cash' || id === 'oil') return `<i aria-hidden="true" class="ft-reserve ft-${id}"></i>`;
  const index = tiles.indexOf(id);
  if (index < 0) return '';
  return `<i aria-hidden="true" class="ft-tile" style="background-position:${index % 4 * 100 / 3}% ${Math.floor(index / 4) * 100 / 3}%"></i>`;
}
