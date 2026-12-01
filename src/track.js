import { Vector3 } from 'three';
export const RING_RADIUS = 50;
export const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS;

// Gameplay uses distance along the floor. Convert to 3D only when placing a model or camera.
export function trackPosition(lateral, height, distance) {
  const angle = distance / RING_RADIUS;
  const radius = RING_RADIUS - lateral;
  return new Vector3(
    RING_RADIUS - radius * Math.cos(angle),
    height,
    -radius * Math.sin(angle),
  );
}

// There are eight slots and two opposite pivots. Starting on a pivot means
// meeting that same pivot again after a full lap (eight sectors).
export function pivotSteps(start, pivot) {
  const steps = [pivot, pivot + 4].map((slot) => (slot - start + 8) % 8 || 8);
  return { first: Math.min(...steps), exit: Math.max(...steps) };
}
