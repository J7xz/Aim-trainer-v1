import { test, expect, vi } from 'vitest';
import { requestLock } from '../src/game/input.js';

/** A fake document: an EventTarget with a settable pointerLockElement. */
function fakeDoc() {
  const doc = new EventTarget();
  doc.pointerLockElement = null;
  doc.grant = (el) => { doc.pointerLockElement = el; doc.dispatchEvent(new Event('pointerlockchange')); };
  doc.refuse = () => doc.dispatchEvent(new Event('pointerlockerror'));
  return doc;
}

test('raw when the unadjusted request resolves', async () => {
  const el = { requestPointerLock: vi.fn(() => Promise.resolve()) };
  await expect(requestLock(el, fakeDoc())).resolves.toEqual({ raw: true });
  expect(el.requestPointerLock).toHaveBeenCalledWith({ unadjustedMovement: true });
});

test('no promise (Firefox): waits for the lock, does not request twice', async () => {
  const doc = fakeDoc();
  const el = { requestPointerLock: vi.fn(() => undefined) };
  let settled = false;
  const p = requestLock(el, doc).then((r) => { settled = true; return r; });
  await Promise.resolve(); await Promise.resolve();
  expect(settled).toBe(false); // not before the browser grants the lock
  doc.grant(el);
  await expect(p).resolves.toEqual({ raw: false });
  expect(el.requestPointerLock).toHaveBeenCalledTimes(1);
});

test('no promise and the lock is refused: rejects', async () => {
  const doc = fakeDoc();
  const el = { requestPointerLock: vi.fn(() => undefined) };
  const p = requestLock(el, doc);
  doc.refuse();
  await expect(p).rejects.toThrow();
});

test('falls back when the unadjusted request rejects', async () => {
  const el = {
    requestPointerLock: vi.fn()
      .mockReturnValueOnce(Promise.reject(new Error('NotSupportedError')))
      .mockReturnValueOnce(Promise.resolve()),
  };
  await expect(requestLock(el, fakeDoc())).resolves.toEqual({ raw: false });
});

test('falls back when the unadjusted request throws synchronously, then waits for the lock', async () => {
  const doc = fakeDoc();
  const el = {
    requestPointerLock: vi.fn()
      .mockImplementationOnce(() => { throw new Error('bad options'); })
      .mockReturnValueOnce(undefined),
  };
  const p = requestLock(el, doc);
  doc.grant(el);
  await expect(p).resolves.toEqual({ raw: false });
});

test('rejects when the plain request also fails', async () => {
  const el = { requestPointerLock: vi.fn(() => Promise.reject(new Error('denied'))) };
  await expect(requestLock(el, fakeDoc())).rejects.toThrow('denied');
});
