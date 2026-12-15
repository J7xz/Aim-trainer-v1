/**
 * Lock the pointer, asking for raw (unaccelerated) input first.
 * Resolves {raw:true} only when the browser confirms the unadjusted request.
 */
export async function requestLock(el) {
  try {
    const p = el.requestPointerLock({ unadjustedMovement: true });
    if (p && typeof p.then === 'function') {
      await p;
      return { raw: true };
    }
  } catch {
    // fall through to a plain lock
  }
  const p2 = el.requestPointerLock();
  if (p2 && typeof p2.then === 'function') await p2;
  return { raw: false };
}

export function exitLock() {
  if (document.pointerLockElement) document.exitPointerLock();
}

export const isLocked = () => !!document.pointerLockElement;

export function onMouseMove(cb) {
  const h = (e) => { if (document.pointerLockElement) cb(e.movementX, e.movementY); };
  document.addEventListener('mousemove', h);
  return () => document.removeEventListener('mousemove', h);
}

export function onLockChange(cb) {
  const h = () => cb(!!document.pointerLockElement);
  document.addEventListener('pointerlockchange', h);
  return () => document.removeEventListener('pointerlockchange', h);
}
