const LOCK_TIMEOUT_MS = 3000;

/** Resolve once `el` holds the pointer lock; reject on pointerlockerror or timeout. */
function waitForLock(el, doc) {
  if (doc.pointerLockElement === el) return Promise.resolve();
  return new Promise((resolve, reject) => {
    const done = (fn, arg) => {
      clearTimeout(timer);
      doc.removeEventListener('pointerlockchange', onChange);
      doc.removeEventListener('pointerlockerror', onError);
      fn(arg);
    };
    const onChange = () => { if (doc.pointerLockElement === el) done(resolve); };
    const onError = () => done(reject, new Error('Pointer lock was refused'));
    const timer = setTimeout(() => done(reject, new Error('Pointer lock timed out')), LOCK_TIMEOUT_MS);
    doc.addEventListener('pointerlockchange', onChange);
    doc.addEventListener('pointerlockerror', onError);
  });
}

/**
 * Lock the pointer, asking for raw (unaccelerated) input first.
 * Resolves only once the lock is actually held: {raw:true} when the browser confirmed the
 * unadjusted request, {raw:false} otherwise (e.g. Firefox, which returns no promise).
 */
export async function requestLock(el, doc = globalThis.document) {
  let first;
  try {
    first = el.requestPointerLock({ unadjustedMovement: true });
  } catch {
    first = null; // options not accepted: fall through to a plain request
  }
  if (first && typeof first.then === 'function') {
    try {
      await first;
      return { raw: true };
    } catch {
      // unsupported: fall through to a plain request
    }
  } else if (first === undefined) {
    // No promise: the request is in flight and options were ignored. Don't request twice.
    await waitForLock(el, doc);
    return { raw: false };
  }
  const second = el.requestPointerLock();
  if (second && typeof second.then === 'function') await second;
  else await waitForLock(el, doc);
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
