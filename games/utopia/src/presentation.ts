// A software WebGL compositor can monopolise the entire browser for one
// raster. Leave a short interval for the HTML controls after slow presents.
// Only count the interval between submission and the next paint, not our
// own yield. Fast renderers keep the original single rAF callback.
export function softwarePresenter(
  draw: FrameRequestCallback,
  paint: typeof requestAnimationFrame = requestAnimationFrame,
  defer: (f: () => void, ms: number) => void = setTimeout,
) {
  const submit = () => paint(draw)
  return (submitted: number) => {
    paint((ready) => {
      const duration = ready - submitted
      if (duration > 160) defer(submit, Math.min(100, duration * 0.08))
      else draw(ready)
    })
  }
}
