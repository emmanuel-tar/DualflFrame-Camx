import {
  ASPECT_RATIO_NUMERIC,
  AspectRatioPreset,
  CropFrame,
} from '../types/camera';

export type ResizeHandle = 'nw' | 'ne' | 'sw' | 'se' | 'n' | 's' | 'e' | 'w';

export interface SnapGuides {
  vertical: number | null;
  horizontal: number | null;
}

const MIN_DIM = 0.18;
const SNAP_THRESHOLD = 0.015;

export function getTargetNormalizedRatio(
  aspectRatio: AspectRatioPreset,
  sensorAspect: number
): number | null {
  if (aspectRatio === 'FREE' || aspectRatio === 'FULL') return null;
  const pixelRatio = ASPECT_RATIO_NUMERIC[aspectRatio];
  return pixelRatio / sensorAspect;
}

export function createCenteredFrame(
  aspectRatio: AspectRatioPreset,
  sensorAspect = 16 / 9,
  heightFraction = 0.84
): CropFrame {
  if (aspectRatio === 'FULL') {
    return {
      left: 0,
      top: 0,
      width: 1,
      height: 1,
      aspectRatio: 'FULL',
      isAspectLocked: false,
      isPositionLocked: false,
    };
  }

  const height = Math.min(0.94, Math.max(MIN_DIM, heightFraction));
  const normRatio = getTargetNormalizedRatio(aspectRatio, sensorAspect);
  let width = normRatio !== null ? height * normRatio : height * ((9 / 16) / sensorAspect);
  let finalHeight = height;

  if (width > 0.88) {
    width = 0.88;
    if (normRatio !== null) {
      finalHeight = width / normRatio;
    }
  }

  if (finalHeight > 0.92) {
    finalHeight = 0.92;
    if (normRatio !== null) {
      width = finalHeight * normRatio;
    }
  }

  return {
    left: (1 - width) / 2,
    top: (1 - finalHeight) / 2,
    width,
    height: finalHeight,
    aspectRatio,
    isAspectLocked: aspectRatio !== 'FREE',
    isPositionLocked: false,
  };
}

export function createDefaultLandscapeFrame(
  aspectRatio: AspectRatioPreset = '16:9',
  sensorAspect = 16 / 9
): CropFrame {
  if (aspectRatio === 'FULL') {
    return {
      left: 0,
      top: 0,
      width: 1,
      height: 1,
      aspectRatio: 'FULL',
      isAspectLocked: false,
      isPositionLocked: false,
    };
  }

  const normRatio = getTargetNormalizedRatio(aspectRatio, sensorAspect) ?? 1;
  let width = 0.82;
  let height = width / normRatio;
  if (height > 0.82) {
    height = 0.82;
    width = height * normRatio;
  }

  return {
    left: (1 - width) / 2,
    top: (1 - height) / 2,
    width,
    height,
    aspectRatio,
    isAspectLocked: aspectRatio !== 'FREE',
    isPositionLocked: false,
  };
}

export function switchFrameAspectRatio(
  frame: CropFrame,
  newRatio: AspectRatioPreset,
  sensorAspect = 16 / 9
): CropFrame {
  if (newRatio === 'FULL') {
    return {
      ...frame,
      left: 0,
      top: 0,
      width: 1,
      height: 1,
      aspectRatio: 'FULL',
      isAspectLocked: false,
    };
  }

  if (newRatio === 'FREE') {
    return {
      ...frame,
      aspectRatio: 'FREE',
      isAspectLocked: false,
    };
  }

  const normRatio = getTargetNormalizedRatio(newRatio, sensorAspect)!;
  const centerX = frame.left + frame.width / 2;
  const centerY = frame.top + frame.height / 2;

  let newHeight = Math.max(MIN_DIM, frame.height);
  let newWidth = newHeight * normRatio;

  if (newWidth > 0.94) {
    newWidth = 0.94;
    newHeight = newWidth / normRatio;
  }
  if (newHeight > 0.94) {
    newHeight = 0.94;
    newWidth = newHeight * normRatio;
  }
  if (newWidth < MIN_DIM * normRatio) {
    newWidth = Math.max(0.14, MIN_DIM * normRatio);
    newHeight = newWidth / normRatio;
  }

  const left = clamp(centerX - newWidth / 2, 0, 1 - newWidth);
  const top = clamp(centerY - newHeight / 2, 0, 1 - newHeight);

  return {
    ...frame,
    left,
    top,
    width: newWidth,
    height: newHeight,
    aspectRatio: newRatio,
    isAspectLocked: true,
  };
}

export function moveCropFrame(
  frame: CropFrame,
  deltaX: number,
  deltaY: number,
  snapEnabled: boolean
): { frame: CropFrame; guides: SnapGuides } {
  if (frame.isPositionLocked) {
    return { frame, guides: { vertical: null, horizontal: null } };
  }

  let nextLeft = clamp(frame.left + deltaX, 0, 1 - frame.width);
  let nextTop = clamp(frame.top + deltaY, 0, 1 - frame.height);
  const guides: SnapGuides = { vertical: null, horizontal: null };

  if (snapEnabled) {
    const centerX = nextLeft + frame.width / 2;
    const centerY = nextTop + frame.height / 2;

    const xTargets = [0.5, 1 / 3, 2 / 3];
    for (const target of xTargets) {
      if (Math.abs(centerX - target) < SNAP_THRESHOLD) {
        nextLeft = clamp(target - frame.width / 2, 0, 1 - frame.width);
        guides.vertical = target;
        break;
      }
    }

    const yTargets = [0.5, 1 / 3, 2 / 3];
    for (const target of yTargets) {
      if (Math.abs(centerY - target) < SNAP_THRESHOLD) {
        nextTop = clamp(target - frame.height / 2, 0, 1 - frame.height);
        guides.horizontal = target;
        break;
      }
    }
  }

  return {
    frame: { ...frame, left: nextLeft, top: nextTop },
    guides,
  };
}

export function resizeCropFrame(
  startFrame: CropFrame,
  handle: ResizeHandle,
  deltaX: number,
  deltaY: number,
  sensorAspect = 16 / 9
): CropFrame {
  if (startFrame.isPositionLocked) return startFrame;

  const right = startFrame.left + startFrame.width;
  const bottom = startFrame.top + startFrame.height;

  const lockRatio =
    startFrame.isAspectLocked &&
    startFrame.aspectRatio !== 'FREE' &&
    startFrame.aspectRatio !== 'FULL'
      ? getTargetNormalizedRatio(startFrame.aspectRatio, sensorAspect)
      : null;

  const nextAspect =
    startFrame.aspectRatio === 'FULL' ? 'FREE' : startFrame.aspectRatio;

  if (lockRatio === null) {
    let newLeft = startFrame.left;
    let newTop = startFrame.top;
    let newRight = right;
    let newBottom = bottom;

    if (handle.includes('w')) newLeft = clamp(startFrame.left + deltaX, 0, right - 0.14);
    if (handle.includes('e')) newRight = clamp(right + deltaX, startFrame.left + 0.14, 1);
    if (handle.includes('n')) newTop = clamp(startFrame.top + deltaY, 0, bottom - MIN_DIM);
    if (handle.includes('s')) newBottom = clamp(bottom + deltaY, startFrame.top + MIN_DIM, 1);

    return {
      ...startFrame,
      aspectRatio: nextAspect,
      left: newLeft,
      top: newTop,
      width: newRight - newLeft,
      height: newBottom - newTop,
    };
  }

  let nextHeight = startFrame.height;
  let nextWidth = startFrame.width;

  if (handle === 'n' || handle === 's') {
    const rawH = handle === 'n' ? startFrame.height - deltaY : startFrame.height + deltaY;
    nextHeight = clamp(rawH, MIN_DIM, 1);
    nextWidth = nextHeight * lockRatio;
    const centerX = startFrame.left + startFrame.width / 2;
    if (nextWidth > 1) {
      nextWidth = 1;
      nextHeight = nextWidth / lockRatio;
    }
    const maxWFromCenter = Math.min(centerX, 1 - centerX) * 2;
    let newLeft = centerX - nextWidth / 2;
    if (nextWidth > maxWFromCenter) {
      newLeft = clamp(newLeft, 0, 1 - nextWidth);
    }
    if (handle === 'n' && bottom - nextHeight < 0) {
      nextHeight = bottom;
      nextWidth = nextHeight * lockRatio;
      newLeft = clamp(centerX - nextWidth / 2, 0, 1 - nextWidth);
    }
    if (handle === 's' && startFrame.top + nextHeight > 1) {
      nextHeight = 1 - startFrame.top;
      nextWidth = nextHeight * lockRatio;
      newLeft = clamp(centerX - nextWidth / 2, 0, 1 - nextWidth);
    }
    return {
      ...startFrame,
      left: clamp(newLeft, 0, 1 - nextWidth),
      top: handle === 'n' ? bottom - nextHeight : startFrame.top,
      width: nextWidth,
      height: nextHeight,
    };
  }

  if (handle === 'e' || handle === 'w') {
    const rawW = handle === 'w' ? startFrame.width - deltaX : startFrame.width + deltaX;
    const minW = Math.max(0.14, MIN_DIM * lockRatio);
    nextWidth = clamp(rawW, minW, 1);
    nextHeight = nextWidth / lockRatio;
    const centerY = startFrame.top + startFrame.height / 2;
    if (nextHeight > 1) {
      nextHeight = 1;
      nextWidth = nextHeight * lockRatio;
    }
    const newLeft =
      handle === 'w'
        ? clamp(right - nextWidth, 0, right - minW)
        : clamp(startFrame.left, 0, 1 - nextWidth);
    if (handle === 'w' && right - nextWidth < 0) {
      nextWidth = right;
      nextHeight = nextWidth / lockRatio;
    }
    if (handle === 'e' && startFrame.left + nextWidth > 1) {
      nextWidth = 1 - startFrame.left;
      nextHeight = nextWidth / lockRatio;
    }
    const newTop = clamp(centerY - nextHeight / 2, 0, 1 - nextHeight);
    return {
      ...startFrame,
      left: newLeft,
      top: newTop,
      width: nextWidth,
      height: nextHeight,
    };
  }

  const anchorX = handle.includes('w') ? right : startFrame.left;
  const anchorY = handle.includes('n') ? bottom : startFrame.top;

  const rawHeight = handle.includes('n') ? startFrame.height - deltaY : startFrame.height + deltaY;
  const rawWidth = handle.includes('w') ? startFrame.width - deltaX : startFrame.width + deltaX;

  const candidateH = Math.abs(deltaY) >= Math.abs(deltaX) ? rawHeight : rawWidth / lockRatio;

  const maxHByY = handle.includes('n') ? anchorY : 1 - anchorY;
  const maxWByX = handle.includes('w') ? anchorX : 1 - anchorX;
  const maxHByX = maxWByX / lockRatio;

  const maxH = Math.min(maxHByY, maxHByX);
  const clampedH = clamp(candidateH, MIN_DIM, Math.max(MIN_DIM, maxH));
  const clampedW = clampedH * lockRatio;

  const finalLeft = handle.includes('w') ? anchorX - clampedW : anchorX;
  const finalTop = handle.includes('n') ? anchorY - clampedH : anchorY;

  return {
    ...startFrame,
    left: clamp(finalLeft, 0, 1 - clampedW),
    top: clamp(finalTop, 0, 1 - clampedH),
    width: clampedW,
    height: clampedH,
  };
}

export function scaleCropFrameAroundCenter(
  frame: CropFrame,
  scaleFactor: number,
  sensorAspect = 16 / 9
): CropFrame {
  if (frame.isPositionLocked) return frame;

  const centerX = frame.left + frame.width / 2;
  const centerY = frame.top + frame.height / 2;
  const lockRatio =
    frame.isAspectLocked &&
    frame.aspectRatio !== 'FREE' &&
    frame.aspectRatio !== 'FULL'
      ? getTargetNormalizedRatio(frame.aspectRatio, sensorAspect)
      : frame.width / frame.height;

  const ratio = lockRatio ?? frame.width / frame.height;
  let nextH = clamp(frame.height * scaleFactor, MIN_DIM, 0.98);
  let nextW = nextH * ratio;

  if (nextW > 0.98) {
    nextW = 0.98;
    nextH = nextW / ratio;
  }

  return {
    ...frame,
    aspectRatio: frame.aspectRatio === 'FULL' ? 'FREE' : frame.aspectRatio,
    left: clamp(centerX - nextW / 2, 0, 1 - nextW),
    top: clamp(centerY - nextH / 2, 0, 1 - nextH),
    width: nextW,
    height: nextH,
  };
}

export function computeCropPixels(
  frame: CropFrame,
  sourceWidth: number,
  sourceHeight: number
): { sx: number; sy: number; sw: number; sh: number } {
  const sx = Math.round(clamp(frame.left, 0, 1) * sourceWidth);
  const sy = Math.round(clamp(frame.top, 0, 1) * sourceHeight);
  const rawW = Math.round(clamp(frame.width, 0.05, 1) * sourceWidth);
  const rawH = Math.round(clamp(frame.height, 0.05, 1) * sourceHeight);
  const sw = Math.max(2, Math.min(sourceWidth - sx, rawW - (rawW % 2)));
  const sh = Math.max(2, Math.min(sourceHeight - sy, rawH - (rawH % 2)));
  return { sx, sy, sw, sh };
}

export function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

// Legacy aliases kept clean for compatibility
export const movePortraitFrame = moveCropFrame;
export const resizePortraitFrame = resizeCropFrame;
export const scalePortraitFrameAroundCenter = scaleCropFrameAroundCenter;
