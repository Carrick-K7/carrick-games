# Villa resident characters

The default Blender export reproduces the two characters retained in
[`src/villaResidentData.ts`](../../src/villaResidentData.ts). The residents
have been suspended since 1.25.1. Neither model is in the browser build.

* `resident_lib.py` - geometry helpers (super-ellipse sweeps, ellipsoids, caps,
  ribbons), skin weight helpers, the three.js axis conversion and the binary
  packing.
* `resident_huhu.py`, `resident_jiujiu.py` - the character geometry, the bone
  layout and the colour palette of each character.
* `resident_clips.py` - the eight clips as parametric poses.
* `build_residents.py` - builds both characters, creates the armatures and the
  actions, samples every clip frame by frame and writes the export.
* `render_previews.py` - renders the preview images.

## Regenerating

```
blender --background --python games/villa/assets-sources/residents/build_residents.py -- --out .tmp/residents/export
node games/villa/assets-sources/prepare_resident_meshes.mjs .tmp/residents/export --write
```

The packer compares the export with the committed module by default. Use
`--check` to validate that module on its own. Only `--write` replaces it.

Use `--only huhu` or `--only jiujiu` to export one of the original characters.
The [Huhu v5 draft](draft_huhu_v5/) is loaded only with `--only huhu-v5`.
That option puts the export and Blender file under a separate `huhu-v5/`
subdirectory of each output root, even when using custom output paths.
See the [review notes](../../../../docs/villa-125-residents/ART-REDO-TODO.md)
for commands and outstanding design work.

## Conventions

* Metres, Y up, right handed three.js space, the model faces +Z, the feet are
  on y = 0 and the origin sits between the feet.  Blender is Z up and the
  character faces -Y, so the export applies R = Rx(-90 deg): (x, y, z) ->
  (x, z, -y).
* No textures.  Every vertex carries a palette index into a per character
  palette of at most 48 colours.
* Skinning uses at most four influences per vertex; the exported weights are
  bytes that sum to exactly 255.
* The clips are real Blender actions with keyframes.  Loop clips are sampled
  frames 0..N-1 without the duplicated closing frame.
* `seatHeight` is the height of the lowest pelvis point in the seated pose and
  `stride` is the ground travel of the planted feet over one walk cycle.
* Prop bones (`cupR`, `bookL`) carry their own geometry so the runtime can
  hide it; `alwaysProps` lists the props that stay visible.
