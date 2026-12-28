import { stile, crossbar, drip, postBox, porchLamp } from './porchKit.ts'
import { brassPlate, coir, lobbyGlass, verticalMoulding, horizontalMoulding } from './porchSurface.ts'
import * as T from 'three'
import { type Kit, cream, custom, ink, labels } from './kit.ts'
import { finish } from './finishes.ts'
import { doorLever } from './doorLever.ts'
import type { Lot } from './city.ts'

const brass = 0xc79650, copper = 0x845231, trim = 0xffefd4, rail = 0x29474c
const reveal = 0x3d3230, shadow = 0x766854

// A single raised panel with a flat centre and four bevels. Its face
// and edge normals stay separate so the bevel catches the porch light.
function moulding() {
  const path = new T.Shape()
  path.moveTo(-0.425, -0.46)
  path.lineTo(0.425, -0.46)
  path.lineTo(0.425, 0.46)
  path.lineTo(-0.425, 0.46)
  path.closePath()
  return custom(new T.ExtrudeGeometry(path, {
    bevelSegments: 1, bevelSize: 0.056, bevelThickness: 0.022, depth: 0.007,
  }))
}
const panel = moulding()

// The sash sits just outside the tinted pane. Keep the pane itself in the
// normal distance tier so an entire floor never vanishes with the trim.
function sash(k: Kit, x: number, y: number, z: number, w: number, h: number) {
  const d = z + 0.038, top = y + h / 2, bottom = y - h / 2
  for (const s of [-1, 1]) {
    k.add(stile, x + s * (w / 2 + 0.018), y, d, 0.064, h + 0.064, 0.084, trim, verticalMoulding)
    k.add(crossbar, x, y + s * (h / 2 + 0.008), d, w, 0.048, 0.078, trim, horizontalMoulding)
  }
  k.box(x, y + h * 0.204, d, w, 0.032, 0.046, rail, finish.enamel)
  k.box(x, y, d, 0.03, h, 0.043, rail, finish.enamel)
  k.box(x, top + 0.049, z + 0.06, w + 0.144, 0.042, 0.136, cream)
  k.box(x, bottom - 0.066, z + 0.046, w + 0.067, 0.058, 0.09, shadow)
  k.add(drip, x, bottom - 0.045, z + 0.077, w + 0.154, 0.052, 0.168, trim, horizontalMoulding)
}

// The shader uses the local coordinates of the box, independent of lot
// rotation. Align with the same .695 by .64 opening on each upper floor.
function frames(k: Kit, x: number, bottom: number, z: number, w: number, h: number, cols: number, rows: number, first: number) {
  const bay = w / cols, floor = h / rows
  for (let i = first; i < rows; i++) for (let j = 0; j < cols; j++)
    sash(k, x + (j + 0.5 - cols * 0.5) * bay, bottom + floor * (i + 0.5), z, bay * 0.695, floor * 0.64)
}

function pane(k: Kit, x: number, y: number, z: number, w: number, h: number, seed: number) {
  const near = k.near
  k.near = false
  k.box(x, y, z + 0.009, w, h, 0.026, rail, [55, 1, 1, seed])
  k.near = true
  sash(k, x, y, z + 0.022, w, h)
  k.near = near
}

// Downturned shade, fluted base and milky diffuser above a lidded postbox.
function frontDoor(k: Kit, x: number, z: number, w: number, bottom: number, top: number, color: number, side: number, lampX: number, lampY: number, index?: number) {
  const near = k.near
  k.near = false
  const y = (bottom + top) / 2, h = top - bottom
  k.box(x, y, z + 0.023, w + 0.08, h + 0.046, 0.062, reveal)
  k.box(x, y, z + 0.049, w, h, 0.064, color, [56, 1, lampX - x, (lampY - y) / h])
  // Leave a continuous flat strip outside the raised panel for the
  // larger of the two roses, including a .008 clearance at the shoulder.
  const hinge = w / 2 - .051
  const outside = hinge - .043 - .008, inside = w * .022
  const field = outside - inside
  k.near = true
  for (const s of [-1, 1]) {
    const post = x + s * (w / 2 + 0.056)
    k.add(stile, post, y, z + 0.061, 0.088, h + 0.104, 0.125, trim, verticalMoulding)
    k.box(post, y + 0.061, z + 0.125, 0.039, h - 0.038, 0.022, cream, finish.stile)
    k.box(post, bottom + 0.041, z + 0.064, 0.114, 0.154, 0.14, shadow)
    const center = x + s * (outside + inside) / 2
    k.box(center, bottom + h * 0.281, z + 0.085, field, h * 0.376, 0.018, rail)
    k.add(panel, center, bottom + h * 0.283, z + 0.105, field * .933, h * 0.337, 0.54, color, [56, 2, lampX - center, 1.1])
    k.box(center, bottom + h * 0.103, z + 0.104, field * .921, 0.013, 0.016, brass, finish.enamel)
  }
  k.add(crossbar, x, top + 0.038, z + 0.064, w + 0.215, 0.074, 0.153, trim, horizontalMoulding)
  k.box(x, bottom + 0.033, z + 0.086, w - 0.032, 0.04, 0.021, brass, finish.enamel)
  const light = bottom + h * 0.794
  k.box(x, light, z + 0.087, w * 0.825, h * 0.29, 0.022, brass, finish.enamel)
  k.box(x, light, z + 0.101, w * 0.762, h * 0.257, 0.014, 0x82a8a4, lobbyGlass)
  for (const s of [-1, 1]) k.box(x + s * w * 0.127, light, z + 0.115, 0.022, h * 0.26, 0.022, color, finish.stile)
  k.box(x, light + h * 0.041, z + 0.115, w * 0.77, 0.023, 0.022, color, finish.rail)
  if (index !== undefined) {
    const plaque = bottom + h * 0.556
    k.box(x, plaque, z + 0.094, 0.275, 0.169, 0.033, brass, brassPlate)
    const id = labels.indexOf(String.fromCharCode(65 + index))
    for (const s of [-1,1])
      k.add('orb', x + s * .101, plaque, z + .113, .013, .013, .009, 0xe2b060, brassPlate)
    k.add('plane', x, plaque, z + 0.112, 0.25, 0.144, 1, ink, [5, id, labels.length, 0.35])
  }
  // Put the knuckles on the hinge side and keep the central throw free.
  for (const t of [.16, .53, .88]) {
    const px = x - side * (w / 2 + .007), py = bottom + h * t
    k.add('pole', px, py, z + .088, .02, .109, .02, brass, brassPlate)
    for (const s of [-1, 1])
      k.add('pole', px, py + s * .045, z + .088, .023, .008, .023, copper, brassPlate)
  }
  const pivot = x + side * hinge, level = bottom + h * .455
  doorLever(k, pivot, level, z + .081, side, lampX-pivot, lampY-level)
  k.near = near
}

function hood(k: Kit, x: number, y: number, z: number, width: number, color: number) {
  const near = k.near
  k.near = false
  k.add('b', x, y, z + 0.322, width, 0.061, 0.721, color, finish.enamel, 0, 0.11)
  k.near = true
  k.box(x, y - 0.073, z + 0.679, width + 0.026, 0.082, 0.066, rail, finish.enamel)
  k.box(x, y - 0.119, z + 0.679, width + 0.029, 0.019, 0.07, brass, finish.enamel)
  k.add('b', x, y - 0.045, z + 0.323, width - 0.075, 0.037, 0.662, trim, 0, 0, 0.11)
  for (let i = -2; i <= 2; i++)
    k.add('b', x + i * (width - 0.022) / 4, y + 0.033, z + 0.328, 0.021, 0.03, 0.697, rail, 0, 0, 0.11)
  for (const s of [-1, 1]) {
    const u = x + s * (width / 2 - 0.105)
    k.box(u, y - 0.163, z + 0.12, 0.06, 0.29, 0.058, rail, finish.enamel)
    k.rod(u, y - 0.274, z + 0.131, u, y - 0.086, z + 0.494, 0.04, brass)
  }
  k.near = near
}

export function rowFront(k: Kit, l: Lot, j: number, x: number, w: number, z: number, h: number, floors: number, paint: number, tile: number) {
  const near = k.near
  const s = j % 2 ? -1 : 1, entry = x - s * w * 0.22
  const compact = w < 3, top = Math.min(1.746, Math.max(1.534, h / floors - 0.272))
  const width = compact ? 0.703 : 0.797
  const paneX = x + s * w * (compact ? 0.28 : 0.23)
  const paneW = compact ? 0.733 : 1.482
  const postX = entry + s * (compact ? 0.661 : 0.731)
  k.near = true
  frames(k, x, 0.185, z, w - 0.025, h - 0.17, compact ? 2 : 3, floors, 1)
  pane(k, paneX, (top + 0.626) / 2, z, paneW, top - 0.648, l.seed + j * 13)
  frontDoor(k, entry, z, width, 0.354, top, paint, -s, postX, top - .335, j)
  hood(k, entry, top + 0.161, z, compact ? 1.117 : 1.266, tile)
  porchLamp(k, postX, top - 0.335, z)
  postBox(k, postX, 0.837, z, compact ? 0.264 : 0.332, paint)
  k.box(entry, 0.36, z + 0.316, 0.711, 0.016, 0.314, 0xa5774f)
  k.box(entry, 0.369, z + 0.316, 0.661, 0.01, 0.265, 0xc8a275, coir)
  k.near = near
}

export function villaFront(k: Kit, l: Lot, w: number, d: number, tile: number) {
  const near = k.near
  const z = d / 2 - 0.45, paint = 0x93533e
  frontDoor(k, 0, z, 0.98, 0.279, 1.99, paint, 1, -.817, 1.676)
  k.box(0, 2.189, z + 0.493, 2.31, 0.135, 1.394, tile)
  k.near = true
  frames(k, 0, 0.13, z, w, 3.82, 4, 2, 1)
  k.box(0, 2.091, z + 0.54, 2.257, 0.074, 1.24, cream)
  k.box(0, 2.148, z + 1.187, 2.35, 0.08, 0.057, rail, finish.enamel)
  for (const s of [-1, 1]) {
    const x = s * 0.987
    k.box(x, 1.16, z + 0.97, 0.121, 1.914, 0.121, trim, finish.stile)
    k.box(x, 0.377, z + 0.97, 0.208, 0.39, 0.208, shadow)
    k.box(x, 0.576, z + 0.97, 0.221, 0.058, 0.221, trim, finish.rail)
    k.box(x, 2.004, z + 0.97, 0.233, 0.103, 0.233, trim, finish.rail)
    k.rod(x, 1.744, z + 0.97, x, 2.064, z + 0.628, 0.068, paint)
    pane(k, s * w * 0.327, 1.254, z, w * 0.214, 1.19, l.seed + s)
  }
  porchLamp(k, -0.817, 1.676, z)
  postBox(k, -0.817, 0.932, z, 0.326, paint)
  k.near = near
}

export function poolFront(k: Kit, upperX: number, wood: number) {
  const near = k.near
  // The lower storey is a hollow shell. The fins and the right-hand
  // glazing project in front of the wall at z=1.975.
  frontDoor(k, -1.64, 1.975, 0.978, 0.287, 1.984, wood, 1, -2.4, 1.573)
  hood(k, -1.64, 2.223, 1.975, 1.534, wood)
  k.near = true
  frames(k, upperX, 2.495, 1.005, 4.71, 2.11, 3, 1, 0)
  for (let j = 0; j <= 4; j++)
    k.box(0.82 + (j - 2) * 3.65 / 4, 1.26, 2.121, 0.044, 2.016, 0.073, rail, finish.enamel)
  k.box(0.82, 1.885, 2.121, 3.68, 0.057, 0.079, wood, finish.rail)
  k.box(0.82, 2.259, 2.127, 3.68, 0.066, 0.087, trim, finish.rail)
  porchLamp(k, -2.4, 1.573, 2.111)
  postBox(k, -2.49, 0.869, 2.111, 0.389, wood)
  k.near = near
}
