// Generated offline by ../assets-sources/prepare_interior_swatches.py. Poly Haven / CC0.
// Binary WebP files live in ../public/assets/swatches/; see ../assets-sources/INTERIOR-FINISHES.md.
export const VILLA_INTERIOR_SWATCHES = {
  oak: 'assets/swatches/oak.webp',
  limestone: 'assets/swatches/limestone.webp',
  plaster: 'assets/swatches/plaster.webp',
} as const;

export const VILLA_INTERIOR_SWATCH_META = {
  oak: { path: VILLA_INTERIOR_SWATCHES.oak, width: 1024, height: 256, bytes: 57026, sha256: 'bf1585a9edfd8d07a3df407024215bb218f25564b4dc8f84c3c216ae43d167f0' },
  limestone: { path: VILLA_INTERIOR_SWATCHES.limestone, width: 1024, height: 1024, bytes: 211154, sha256: 'cbac978178962179223603a970745ec9360079edfb7fc35d4eba1930cae8da83' },
  plaster: { path: VILLA_INTERIOR_SWATCHES.plaster, width: 512, height: 512, bytes: 49162, sha256: '077b5bfd752ff332b2ee737435b4bf6c21d88380e2fe3c288ee4cfd8b017ae41' },
} as const;

// Tangent-space normal maps for the same three finishes,
// derived offline from the committed colour swatches by
// ../assets-sources/prepare_interior_normals.py. They are a luminance-derived
// approximation of the micro-relief, not a measured normal scan.
export const VILLA_INTERIOR_SWATCH_NORMALS = {
  oak: 'assets/swatches/oak-normal.webp',
  limestone: 'assets/swatches/limestone-normal.webp',
  plaster: 'assets/swatches/plaster-normal.webp',
} as const;

export const VILLA_INTERIOR_NORMAL_SWATCH_META = {
  oak: { path: VILLA_INTERIOR_SWATCH_NORMALS.oak, width: 512, height: 128, bytes: 22448, sha256: 'd78211265b73df03783a9ee43b7f603e41ed1a65485d1acddaec3505a32b8ede' },
  limestone: { path: VILLA_INTERIOR_SWATCH_NORMALS.limestone, width: 512, height: 512, bytes: 46610, sha256: 'd72bb1181895aed61bdae9bd08bc4db12c68268a70d030bafd3fb1d24ba04ca3' },
  plaster: { path: VILLA_INTERIOR_SWATCH_NORMALS.plaster, width: 128, height: 128, bytes: 2244, sha256: '41d38c5b62da0f2932dfaf891f60ce467ad21b47718d2d5aeb698d6e62dba1bb' },
} as const;
