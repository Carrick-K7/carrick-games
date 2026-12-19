// Keep the screenshot untouched. A second canvas adds the printed margin below it.
export function postcard(source: HTMLCanvasElement, time: string, sky: string) {
  const card = document.createElement('canvas')
  const w = source.width,
    h = source.height
  const u = w / 1200
  card.width = w
  card.height = h + Math.ceil(u * 124)
  const ctx = card.getContext('2d')
  if (!ctx) throw Error('无法制作明信片')
  ctx.drawImage(source, 0, 0)
  ctx.fillStyle = '#fffaf0'
  ctx.fillRect(0, h, w, card.height - h)
  ctx.translate(0, h)
  ctx.scale(u, u)
  ctx.save()
  ctx.translate(38, 26)
  ctx.scale(1.5, 1.5)
  ctx.fillStyle = '#0b4b51'
  ctx.beginPath()
  ctx.roundRect(0, 0, 48, 48, 13)
  ctx.fill()
  ctx.beginPath()
  ctx.fillStyle = '#ffc478'
  ctx.arc(28.5, 13, 6.2, 0, Math.PI * 2)
  ctx.fill()
  ctx.fillStyle = '#a3ebca'
  ctx.fill(new Path2D('M14 26v-7l6-3v10l5-3v5z'))
  ctx.fillStyle = '#fff9e9'
  ctx.fill(new Path2D('M8 12l5-3v14c0 15 22 15 22 0V11l5 3v10c0 21-32 21-32 0Z'))
  ctx.strokeStyle = '#5ed9cb'
  ctx.lineWidth = 2.9
  ctx.lineCap = 'round'
  ctx.stroke(new Path2D('M13 26c7-6 14 6 22-2'))
  ctx.restore()
  ctx.fillStyle = '#0b4b51'
  const fonts =
    'Manrope, "Segoe UI", "PingFang SC", "Microsoft YaHei", "Noto Sans CJK SC", "Noto Sans CJK JP", sans-serif'
  ctx.font = 'bold 34px ' + fonts
  ctx.fillText('Carrick Utopia', 130, 56)
  ctx.font = '20px ' + fonts
  ctx.fillStyle = '#416b69'
  ctx.fillText('从山间的第一班车，到海湾的最后一盏灯', 130, 91)
  ctx.textAlign = 'right'
  ctx.font = 'bold 31px ' + fonts
  ctx.fillStyle = '#0b4b51'
  ctx.fillText(time, 1160, 56)
  ctx.font = '21px ' + fonts
  ctx.fillStyle = '#416b69'
  ctx.fillText('晴屿湾　·　' + sky, 1160, 91)
  return card
}
