// Bed-space pose. The pillow crown is .0485 above the cover, with the
// nearest support just below it as the sleeper compresses the filling.
// In the upright model the scalp is centred .84 above the heel. The head
// tilts around its own centre and grows independently of the body.
// Distances from the bed centre towards the headboard. The neck rests
// just inside the front half of the pillow, leaving space for the heels.
export const pillowOffset = .418
const crownOffset = pillowOffset - .048

export function pillowTilt(height: number, ratio: number) {
  const chin = .091 * ratio
  const rise = .1955 * ratio + .04355 / height - .06
  return Math.asin(rise / Math.hypot(.84, chin)) - Math.atan2(chin, .84)
}

// Distance from bed centre toward footboard. Anchor the crown rather than
// shortening the pillow offset for young children. Keep the legs, blanket
// and feet on the same frame throughout settling and waking.
export function bedOrigin(height: number, ratio: number, tilt: number) {
  return height * (.84 * Math.cos(tilt) - .091 * ratio * Math.sin(tilt)) - crownOffset
}
