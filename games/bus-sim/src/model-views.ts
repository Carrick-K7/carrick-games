/**
 * W17-4 side-view complement (0.3.7).
 *
 * The orthographic proof frames need a camera plan and one fit rule. Keeping
 * them in a pure module (no THREE, no DOM) lets the unit test pin the side-view
 * defaults, and keeps the top/front frames on exactly the numbers they already
 * shipped with.
 */
export type OrthographicView = 'top' | 'front' | 'side';
export type OrthographicFace = 'door' | 'far';

export interface OrthographicCameraPlan {
  position: readonly [number, number, number];
  up: readonly [number, number, number];
  lookAt: readonly [number, number, number];
}

export interface OrthographicViewPlan {
  view: OrthographicView;
  /** Minimum view size; the real frame keeps the canvas aspect, so one axis grows. */
  widthMeters: number;
  heightMeters: number;
  camera: OrthographicCameraPlan;
  /** +1 when the body axis +Z points right on screen (door side), -1 for the far side. */
  screenRightZ: 1 | -1;
  /** Grid rows anchor on the ground line (front/side) or on the frame centre (top). */
  gridOrigin: 'center' | 'ground';
  scaleBarMeters: number;
  defaultTitle: string;
}

export interface OrthographicFrameSize {
  viewWidthMeters: number;
  viewHeightMeters: number;
}

export const ORTHOGRAPHIC_VIEWS: Record<OrthographicView, OrthographicViewPlan> = {
  top: {
    view: 'top', widthMeters: 11.6, heightMeters: 3.0,
    camera: { position: [0, 40, 0], up: [0, 0, -1], lookAt: [0, 0, 0] },
    screenRightZ: -1, gridOrigin: 'center', scaleBarMeters: 5, defaultTitle: 'K8 正交俯视 · 1 m 网格 · 车头向右',
  },
  front: {
    view: 'front', widthMeters: 3.0, heightMeters: 3.8,
    camera: { position: [0, 1.6, 40], up: [0, 1, 0], lookAt: [0, 1.6, 0] },
    screenRightZ: 1, gridOrigin: 'ground', scaleBarMeters: 1, defaultTitle: 'K8 正视图 · 1 m 网格',
  },
  // 0.4.2: the doors now sit on the right-hand side of the bus (-X body side).
  // Looking from -X puts the nose on the right of the frame (screen right = +Z);
  // the 1 m grid still measures the same body.
  side: {
    view: 'side', widthMeters: 11.6, heightMeters: 3.8,
    camera: { position: [-40, 1.6, 0], up: [0, 1, 0], lookAt: [0, 1.6, 0] },
    screenRightZ: 1, gridOrigin: 'ground', scaleBarMeters: 1, defaultTitle: 'K8 正交侧视 · 车门侧（右） · 1 m 网格',
  },
};

export function planOrthographicView(
  view: OrthographicView,
  options: { widthMeters?: number; heightMeters?: number; face?: OrthographicFace } = {},
): OrthographicViewPlan {
  const base = ORTHOGRAPHIC_VIEWS[view];
  if (!base) throw new Error(`Unknown orthographic view: ${String(view)}`);
  const sized = {
    ...base,
    widthMeters: Math.max(2, options.widthMeters ?? base.widthMeters),
    heightMeters: Math.max(2, options.heightMeters ?? base.heightMeters),
  };
  // 0.4.2: the far side is the same body seen from +X. It flips the camera, the
  // screen-right axis used by the dimension labels and the title, nothing else.
  if (view === 'side' && options.face === 'far') {
    return {
      ...sized,
      camera: { position: [40, 1.6, 0], up: [0, 1, 0], lookAt: [0, 1.6, 0] },
      screenRightZ: -1,
      defaultTitle: 'K8 正交侧视 · 非车门侧 · 1 m 网格',
    };
  }
  return sized;
}

/**
 * Same rule the 0.3.6 top/front frames used: cover the requested size on the
 * tighter axis, then let the canvas aspect decide the other one.
 */
export function fitOrthographicFrame(
  plan: { widthMeters: number; heightMeters: number },
  aspect: number,
): OrthographicFrameSize {
  if (!Number.isFinite(aspect) || aspect <= 0) throw new Error('Orthographic frame needs a positive aspect ratio');
  const viewWidthMeters = Math.max(plan.widthMeters, plan.heightMeters * aspect);
  return { viewWidthMeters, viewHeightMeters: viewWidthMeters / aspect };
}
