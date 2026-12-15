import { test, expect, afterEach } from 'vitest';
import { loadSettings, saveSettings, activeSensitivity, DEFAULT_SENS } from '../src/core/settings.js';
import { safeStorage } from '../src/core/storage.js';
import { fakeStorage } from './helpers.js';

const DEFAULTS = { sensRaw: null, sensNonRaw: null, fovH: 90, difficulty: 'easy', calibrationOffered: false, rawTipShown: false };

test('defaults when nothing saved', () => {
  expect(loadSettings(fakeStorage())).toEqual(DEFAULTS);
});

test('corrupt JSON falls back to defaults', () => {
  expect(loadSettings(fakeStorage({ 'lat.settings': '{not json' }))).toEqual(DEFAULTS);
});

test('invalid field values fall back individually', () => {
  const s = fakeStorage({ 'lat.settings': JSON.stringify({ difficulty: 'insane', fovH: 100, sensRaw: -2 }) });
  const r = loadSettings(s);
  expect(r.difficulty).toBe('easy');
  expect(r.fovH).toBe(100);
  expect(r.sensRaw).toBe(null);
});

test('save then load round-trips', () => {
  const s = fakeStorage();
  const settings = { sensRaw: 0.031, sensNonRaw: null, fovH: 103, difficulty: 'hard', calibrationOffered: true, rawTipShown: true };
  saveSettings(s, settings);
  expect(loadSettings(s)).toEqual(settings);
});

test('activeSensitivity uses matching mode', () => {
  expect(activeSensitivity({ sensRaw: 0.03, sensNonRaw: 0.04 }, true)).toEqual({ value: 0.03, needsRecalibration: false });
  expect(activeSensitivity({ sensRaw: 0.03, sensNonRaw: 0.04 }, false)).toEqual({ value: 0.04, needsRecalibration: false });
});

test('activeSensitivity flags recalibration when only other mode is calibrated', () => {
  expect(activeSensitivity({ sensRaw: 0.03, sensNonRaw: null }, false)).toEqual({ value: 0.03, needsRecalibration: true });
});

test('activeSensitivity default when uncalibrated', () => {
  expect(activeSensitivity({ sensRaw: null, sensNonRaw: null }, true)).toEqual({ value: DEFAULT_SENS, needsRecalibration: false });
});

const realLS = globalThis.localStorage;
afterEach(() => { globalThis.localStorage = realLS; });

test('safeStorage falls back to memory when localStorage throws', () => {
  globalThis.localStorage = { setItem() { throw new Error('denied'); }, getItem() { throw new Error('denied'); }, removeItem() {} };
  const s = safeStorage();
  s.setItem('a', '1');
  expect(s.getItem('a')).toBe('1');
});

test('safeStorage falls back to memory when localStorage is missing', () => {
  globalThis.localStorage = undefined;
  const s = safeStorage();
  s.setItem('a', '2');
  expect(s.getItem('a')).toBe('2');
});
