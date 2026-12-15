import { test, expect, vi } from 'vitest';
import { requestLock } from '../src/game/input.js';

test('raw when the unadjusted request resolves', async () => {
  const el = { requestPointerLock: vi.fn(() => Promise.resolve()) };
  await expect(requestLock(el)).resolves.toEqual({ raw: true });
  expect(el.requestPointerLock).toHaveBeenCalledWith({ unadjustedMovement: true });
});

test('falls back when unsupported (returns undefined, e.g. Firefox)', async () => {
  const el = { requestPointerLock: vi.fn(() => undefined) };
  await expect(requestLock(el)).resolves.toEqual({ raw: false });
  expect(el.requestPointerLock).toHaveBeenCalledTimes(2);
});

test('falls back when the unadjusted request rejects', async () => {
  const el = {
    requestPointerLock: vi.fn()
      .mockReturnValueOnce(Promise.reject(new Error('NotSupportedError')))
      .mockReturnValueOnce(Promise.resolve()),
  };
  await expect(requestLock(el)).resolves.toEqual({ raw: false });
});

test('falls back when the unadjusted request throws synchronously', async () => {
  const el = {
    requestPointerLock: vi.fn()
      .mockImplementationOnce(() => { throw new Error('bad options'); })
      .mockReturnValueOnce(undefined),
  };
  await expect(requestLock(el)).resolves.toEqual({ raw: false });
});

test('rejects when the plain request also fails', async () => {
  const el = { requestPointerLock: vi.fn(() => Promise.reject(new Error('denied'))) };
  await expect(requestLock(el)).rejects.toThrow('denied');
});
