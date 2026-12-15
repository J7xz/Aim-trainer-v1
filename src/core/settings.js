import { readJson, writeJson } from './storage.js';

const KEY = 'lat.settings';
export const DEFAULT_SENS = 0.05; // degrees of turn per mouse count
const DIFFICULTIES = ['easy', 'medium', 'hard'];

const isSens = (v) => typeof v === 'number' && Number.isFinite(v) && v > 0;

export function loadSettings(storage) {
  const raw = readJson(storage, KEY, {});
  const s = raw && typeof raw === 'object' ? raw : {};
  return {
    sensRaw: isSens(s.sensRaw) ? s.sensRaw : null,
    sensNonRaw: isSens(s.sensNonRaw) ? s.sensNonRaw : null,
    fovH: typeof s.fovH === 'number' && s.fovH >= 60 && s.fovH <= 130 ? s.fovH : 90,
    difficulty: DIFFICULTIES.includes(s.difficulty) ? s.difficulty : 'easy',
    calibrationOffered: s.calibrationOffered === true,
    rawTipShown: s.rawTipShown === true,
  };
}

export function saveSettings(storage, settings) {
  writeJson(storage, KEY, settings);
}

/** Sensitivity for the current input mode; flags when only the other mode was calibrated. */
export function activeSensitivity(settings, isRaw) {
  const mine = isRaw ? settings.sensRaw : settings.sensNonRaw;
  const other = isRaw ? settings.sensNonRaw : settings.sensRaw;
  if (mine != null) return { value: mine, needsRecalibration: false };
  if (other != null) return { value: other, needsRecalibration: true };
  return { value: DEFAULT_SENS, needsRecalibration: false };
}
