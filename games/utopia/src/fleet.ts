// Length and width use the same 1:2 scale as buildings, signals and the lane model.
export const fleet = [
  ['城市轿车', 2.21, 1.01],
  ['巡游出租', 2.3, 1.03],
  ['环湾公交', 4.46, 1.31],
  ['厢式货车', 3.14, 1.19],
  ['旅行车', 2.41, 1.06],
  ['双门跑车', 2.16, 1.08],
  ['迷你电车', 1.66, 0.93],
  ['越野车', 2.34, 1.12],
  ['双排皮卡', 2.69, 1.09],
  ['复古露营车', 2.73, 1.12],
  ['冷链配送车', 3.41, 1.19],
  ['观光巴士', 4.42, 1.32],
  ['商务七座车', 2.58, 1.09],
  ['城市微巴', 3.26, 1.17],
] as const
export const fleetMix = [
  0, 1, 0, 4, 6, 3, 7, 5, 2, 12, 8, 1, 9, 0, 6, 7, 10, 4, 13, 0, 5, 12, 7, 11, 1, 8, 4, 2,
]
export const carLength = (kind: number) => fleet[kind][1]
export const fleetCount = 196,
  citizens = 528,
  islandStart = 312
