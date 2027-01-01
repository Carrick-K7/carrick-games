// Settled follow views. These coordinates stay independent of the art so
// the exact same zoom, not a reframed picture, is used on the old build.
const cases = [
  ['eastApproach', .25, .637],
  ['eastBeam', 22 / 24, .637],
  ['eastExit', 2.5, .637],
  ['riseWide', 10, 1],
  ['highWide', 44, 1],
  ['westApproach', 78, .54],
  ['westBeam', 79.5, .54],
  ['westExit', 81, .54],
]
export function wheelFollow(lights) {
  const shots = []
  for (const slot of ['morning', 'rain']) {
    const [time, weather] = lights[slot]
    for (const [name, elapsed, zoom] of cases) {
      const a = elapsed * Math.PI / 44
      const aim = [98 + 16 * Math.sin(a), 19.09 - 16 * Math.cos(a), 157.28]
      const distance = 12 * zoom, ground = distance * Math.cos(.29)
      const eye = [aim[0] + ground * Math.sin(.73), aim[1] + distance * Math.sin(.29),
        aim[2] + ground * Math.cos(.73)]
      shots.push({id: slot + '-' + name, time, weather, elapsed, eye, aim, fov: 39})
    }
  }
  return shots
}
