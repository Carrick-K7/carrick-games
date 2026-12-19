// Run after rendering dusk with tests/offscreen.mjs and tests/render.py.
import fs from 'node:fs'
import { execFileSync } from 'node:child_process'
const symbol = fs
  .readFileSync('src/utopia.svg', 'utf8')
  .replace('<svg ', '<svg x="64" y="63" width="83" height="83" ')
const poster = `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="1600" height="840" viewBox="0 0 1600 840">
  <defs><radialGradient id="light" gradientUnits="userSpaceOnUse" cx="100" cy="110" r="607" gradientTransform="translate(0 38) scale(1 .65)">
    <stop stop-color="#ffefd2" stop-opacity=".88"/><stop offset="1" stop-color="#ffe6c4" stop-opacity="0"/>
  </radialGradient></defs>
  <image xlink:href="dusk.jpg" width="1600" height="900" x="0" y="-9"/>
  <rect width="1600" height="840" fill="url(#light)"/>
  ${symbol}
  <text x="166" y="130" font-family="Manrope" font-size="74" word-spacing="6" font-weight="800" letter-spacing="-3.3" fill="#093e43">Carrick Utopia</text>
  <text x="66" y="193" font-family="Noto Sans CJK SC" font-weight="500" font-size="26" letter-spacing="2.1" fill="#113d42">从山间的第一班车，到海湾的最后一盏灯</text>
</svg>`
fs.writeFileSync('shots/promo.svg', poster)
execFileSync('inkscape', ['shots/promo.svg', '--export-filename=shots/promo.png'])
execFileSync('magick', [
  'shots/promo.png',
  '-sampling-factor',
  '4:4:4',
  '-quality',
  '94',
  'public/utopia.jpg',
])
