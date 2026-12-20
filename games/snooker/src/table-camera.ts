import { PerspectiveCamera, Vector3 } from 'three';
import { TABLE, W, H } from './table-spec';
import type { TableSize } from './view2d';

// Effective eye position in metres from the table centre. The 1997 main
// camera calibration gives a near/far cushion width ratio of about 1.415.
// +X is the black end. Looking along -X puts yellow on the viewer's left.
const back = 7.96;
const above = 4.388;
const distance = Math.hypot(back, above);
export const TABLE_YAW = Math.PI / 2;
export const TABLE_ELEVATION = Math.atan2(above, back);

export function frameFullTable(
  camera: PerspectiveCamera,
  size: TableSize,
  yaw = TABLE_YAW,
  elevation = TABLE_ELEVATION,
  zoom = 1,
) {
  camera.position.setFromSphericalCoords(distance, Math.PI / 2 - elevation, yaw);
  camera.lookAt(0, 0, 0);
  camera.updateMatrixWorld();

  // Fit the outer rails by cropping the lens, never by moving the eye.
  // The mid-point of the projected bounds sits below the blue spot.
  const halfX = W / 2 + TABLE.railWidth;
  const halfZ = H / 2 + TABLE.railWidth;
  const point = new Vector3();
  let left = Infinity, right = -Infinity, top = Infinity, bottom = -Infinity;
  for (const x of [-halfX, halfX]) {
    for (const z of [-halfZ, halfZ]) {
      for (const y of [0, TABLE.railTop]) {
        point.set(x, y, z).applyMatrix4(camera.matrixWorldInverse);
        const u = -point.x / point.z, v = point.y / point.z;
        left = Math.min(left, u);
        right = Math.max(right, u);
        top = Math.min(top, v);
        bottom = Math.max(bottom, v);
      }
    }
  }
  const { width, height } = size;
  const focal = zoom * Math.min(
    Math.max(1, width - size.left - size.right) / (right - left),
    Math.max(1, height - size.top - size.bottom) / (bottom - top),
  );
  camera.fov = (360 / Math.PI) * Math.atan(height / (2 * focal));
  const dx = (size.right - size.left + focal * (left + right)) / 2;
  const dy = (size.bottom - size.top + focal * (top + bottom)) / 2;
  camera.setViewOffset(width, height, dx, dy, width, height);
}
