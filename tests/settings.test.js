import { test, expect, afterEach } from 'vitest';
import { loadSettings, saveSettings, activeSensitivity, DEFAULT_SENS } from '../src/core/settings.js';
import { safeStorage } from '../src/core/storage.js';
import { fakeStorage } from './helpers.js';

const DEFAULTS = { sensRaw: null, sensNonRaw: null, fovH: 90, calibrationOffered: false, rawTipShown: false, glow: true, volume: 0.6, muted: false, trackTick: true, recoil: 'medium' };

test('defaults when nothing saved', () => {
  expect(loadSettings(fakeStorage())).toEqual(DEFAULTS);
});

test('corrupt JSON falls back to defaults', () => {
  expect(loadSettings(fakeStorage({ 'lat.settings': '{not json' }))).toEqual(DEFAULTS);
});

test('invalid field values fall back individually', () => {
  const s = fakeStorage({ 'lat.settings': JSON.stringify({ glow: 'yes', fovH: 100, sensRaw: -2 }) });
  const r = loadSettings(s);
  expect(r.glow).toBe(true);
  expect(r.fovH).toBe(100);
  expect(r.sensRaw).toBe(null);
});

test('save then load round-trips', () => {
  const s = fakeStorage();
  const settings = { sensRaw: 0.031, sensNonRaw: null, fovH: 103, calibrationOffered: true, rawTipShown: true, glow: false, volume: 0.25, muted: true, trackTick: false, recoil: 'heavy' };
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

test('v1 settings migrate: sensitivity/FOV/flags kept, difficulty dropped, new defaults', () => {
  const s = fakeStorage({ 'lat.settings': JSON.stringify({ sensRaw: 0.04, fovH: 103, difficulty: 'hard', calibrationOffered: true }) });
  const r = loadSettings(s);
  expect(r).toMatchObject({ sensRaw: 0.04, fovH: 103, calibrationOffered: true, glow: true, volume: 0.6, muted: false, trackTick: true });
  expect('difficulty' in r).toBe(false);
});

test('volume out of range falls back to 0.6', () => {
  expect(loadSettings(fakeStorage({ 'lat.settings': JSON.stringify({ volume: 3 }) })).volume).toBe(0.6);
  expect(loadSettings(fakeStorage({ 'lat.settings': JSON.stringify({ volume: 0 }) })).volume).toBe(0);
});

test('recoil strength defaults to medium and rejects junk', () => {
  expect(loadSettings(fakeStorage()).recoil).toBe('medium');
  expect(loadSettings(fakeStorage({ 'lat.settings': JSON.stringify({ recoil: 'heavy' }) })).recoil).toBe('heavy');
  expect(loadSettings(fakeStorage({ 'lat.settings': JSON.stringify({ recoil: 'huge' }) })).recoil).toBe('medium');
});
