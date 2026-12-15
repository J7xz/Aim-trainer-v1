import './styles.css';
import { safeStorage } from './core/storage.js';
import { loadSettings, saveSettings, activeSensitivity, DEFAULT_SENS } from './core/settings.js';
import { recordRun, getStats } from './core/scores.js';
import { createRng } from './core/rng.js';
import { applyLook, aimDirection, countsToDegrees } from './core/aim.js';
import { createDrill, DRILLS, DURATION, EYE, drillName } from './drills/index.js';
import { hintFor } from './drills/hints.js';
import { createWarmup, BREAK_SECONDS } from './app/warmup.js';
import { reduce, INITIAL } from './app/state.js';
import { createScene } from './game/scene.js';
import { requestLock, exitLock, isLocked, onMouseMove, onLockChange } from './game/input.js';
import { createLoop } from './game/loop.js';
import * as ui from './ui/screens.js';

const canvas = document.getElementById('view');
const root = document.getElementById('ui');
const crosshair = document.getElementById('crosshair');
const storage = safeStorage();
let settings = loadSettings(storage);
const scene = createScene(canvas);
scene.setFov(settings.fovH);

const rng = createRng((Date.now() ^ (Math.random() * 2 ** 32)) >>> 0);
const COUNTDOWN = 3;
const PERCENT_DRILLS = new Set(['strafe', 'micro']);
const fmt = (id, score) => (score == null ? '—' : PERCENT_DRILLS.has(id) ? `${score}%` : `${score}`);
const diffLabel = (d) => d[0].toUpperCase() + d.slice(1);

let state = INITIAL;
let view = { yaw: 0, pitch: 0 };
let lockRaw = null; // unknown until the first lock
let drill = null;
let warmup = null;
let hud = null;
let countdownLeft = 0;
let breakLeft = 0;
let breakView = null;
let last = null; // { drillId, result, best }
let cal = null; // { counts, view }

const sens = () => activeSensitivity(settings, lockRaw ?? true).value;
const aim = () => ({ origin: EYE, dir: aimDirection(view.yaw, view.pitch) });
const persist = () => saveSettings(storage, settings);

// ---------- pointer lock ----------

async function lock() {
  try {
    const { raw } = await requestLock(canvas);
    lockRaw = raw;
    if (!raw && !settings.rawTipShown) {
      settings = { ...settings, rawTipShown: true };
      persist();
      ui.showToast(ui.RAW_TIP, 9000);
    }
    return true;
  } catch {
    ui.showToast("Couldn't capture the mouse. Click again to start.", 4000);
    return false;
  }
}

onLockChange((locked) => {
  if (!locked) dispatch({ type: 'lockLost' });
});

onMouseMove((dx, dy) => {
  if (state.screen === 'drill' || state.screen === 'calibration') {
    view = applyLook(view, dx, dy, sens());
    if (cal) cal.counts += dx;
  }
});

canvas.addEventListener('mousedown', (e) => {
  if (e.button === 0 && state.screen === 'drill' && isLocked()) drill.click(aim());
});

document.addEventListener('fullscreenchange', () => scene.resize());
window.addEventListener('resize', () => scene.resize());

// ---------- flow ----------

function newDrill(id) {
  drill = createDrill(id, settings.difficulty, rng);
  view = { yaw: 0, pitch: 0 };
  countdownLeft = COUNTDOWN;
}

async function startDrill(id) {
  if (!(await lock())) return;
  warmup = null;
  newDrill(id);
  dispatch({ type: 'startDrill', drillId: id });
}

async function startWarmup() {
  if (!(await lock())) return;
  warmup = createWarmup();
  newDrill(warmup.current());
  dispatch({ type: 'startWarmup' });
}

function finishDrill() {
  const result = drill.result();
  const best = recordRun(storage, drill.id, settings.difficulty, result.score);
  last = { drillId: drill.id, result, best };
  if (warmup) {
    warmup.finish(result, best);
    breakLeft = BREAK_SECONDS;
  }
  // Leave the drill screen before releasing the mouse, so the release isn't read as a pause.
  dispatch({ type: 'drillDone' });
  if (!warmup) exitLock();
}

function nextAfterBreak() {
  const next = warmup.current();
  if (next) newDrill(next);
  else exitLock();
  dispatch({ type: 'breakDone', nextDrillId: next });
}

function dispatch(event) {
  const prev = state;
  state = reduce(state, event);
  if (state === prev) return;
  render();
}

// ---------- screens ----------

function homeData() {
  const needsRecal = lockRaw != null && activeSensitivity(settings, lockRaw).needsRecalibration;
  return {
    difficulty: settings.difficulty,
    drills: DRILLS.map((d) => ({ ...d, best: (() => { const b = getStats(storage, d.id, settings.difficulty).best; return b == null ? null : fmt(d.id, b); })() })),
    needsRecal,
    showOffer: !settings.calibrationOffered,
  };
}

function markOffered() {
  if (!settings.calibrationOffered) { settings = { ...settings, calibrationOffered: true }; persist(); }
}

function render() {
  const s = state.screen;
  crosshair.hidden = !(s === 'countdown' || s === 'drill' || s === 'calibration');
  scene.setMarker(s === 'calibration');
  hud = null;

  if (s === 'home') {
    drill = null; cal = null; view = { yaw: 0, pitch: 0 };
    ui.renderHome(root, homeData(), {
      warmup: () => { markOffered(); startWarmup(); },
      drill: (id) => { markOffered(); startDrill(id); },
      difficulty: (d) => { settings = { ...settings, difficulty: d }; persist(); render(); },
      calibrate: () => { markOffered(); dispatch({ type: 'openCalibration' }); },
      fullscreen: () => { if (document.fullscreenElement) document.exitFullscreen(); else document.documentElement.requestFullscreen?.(); },
      skipOffer: () => { markOffered(); render(); },
    });
  } else if (s === 'countdown' || s === 'drill') {
    hud = ui.renderHud(root, { title: `${drillName(drill.id)} · ${diffLabel(settings.difficulty)}` });
  } else if (s === 'paused') {
    ui.renderPaused(root, { title: `${drillName(drill.id)} · ${diffLabel(settings.difficulty)}` }, {
      resume: async () => { if (await lock()) { countdownLeft = COUNTDOWN; dispatch({ type: 'resume' }); } },
      restart: async () => { if (await lock()) { newDrill(drill.id); dispatch({ type: 'restart' }); } },
      quit: () => { warmup = null; dispatch({ type: 'quit' }); },
    });
  } else if (s === 'results') {
    const i = DRILLS.findIndex((d) => d.id === last.drillId);
    const next = DRILLS[(i + 1) % DRILLS.length];
    ui.renderResults(root, {
      title: `${drillName(last.drillId)} · ${diffLabel(settings.difficulty)}`,
      display: last.result.display,
      detail: last.result.detail,
      bestDisplay: fmt(last.drillId, last.best.best),
      isNewBest: last.best.isNewBest,
      hint: hintFor(last.drillId, last.result.stats),
      nextName: next.name,
    }, {
      retry: () => startDrill(last.drillId),
      next: () => startDrill(next.id),
      home: () => dispatch({ type: 'home' }),
    });
  } else if (s === 'warmupBreak') {
    const next = warmup.current();
    breakView = ui.renderBreak(root, {
      title: `${drillName(last.drillId)} · ${diffLabel(settings.difficulty)}`,
      display: last.result.display,
      detail: last.result.detail,
      isNewBest: last.best.isNewBest,
      hint: hintFor(last.drillId, last.result.stats),
      nextName: next ? drillName(next) : null,
    });
  } else if (s === 'warmupSummary') {
    ui.renderSummary(root, {
      rows: warmup.summary().map((r) => ({ name: drillName(r.drillId), display: r.display, bestDisplay: fmt(r.drillId, r.best), isNewBest: r.isNewBest })),
    }, {
      again: () => startWarmup(),
      home: () => { warmup = null; dispatch({ type: 'home' }); },
    });
  } else if (s === 'calibration') {
    renderCalibration();
  }
}

function renderCalibration() {
  cal = { counts: 0, sens: sens(), fovH: settings.fovH };
  view = { yaw: 0, pitch: 0 };
  const modeLabel = () => (lockRaw === false
    ? 'Raw mouse input is not available in this browser; this calibration is saved for that mode.'
    : 'Saved for raw mouse input.');
  const setSens = (v) => {
    if (!(v > 0) || !Number.isFinite(v)) return;
    cal.sens = v;
    // Apply live so the readout and the view use it immediately.
    settings = lockRaw === false ? { ...settings, sensNonRaw: v } : { ...settings, sensRaw: v };
    calView.setSens(v);
    calView.setDegrees(countsToDegrees(cal.counts, v));
  };
  const saved = { ...settings };
  const calView = ui.renderCalibration(root, { sens: cal.sens, fovH: cal.fovH, modeLabel: modeLabel() }, {
    measure: async () => { if (await lock()) { cal.counts = 0; view = { yaw: 0, pitch: 0 }; calView.setStatus('Measuring… make your 360° swipe, then press Esc.'); } },
    reset: () => { cal.counts = 0; view = { yaw: 0, pitch: 0 }; calView.setDegrees(0); },
    scale: (f) => setSens(cal.sens * f),
    setSens,
    setFov: (v) => { if (v >= 60 && v <= 130) { cal.fovH = v; scene.setFov(v); } },
    save: () => {
      settings = { ...settings, fovH: cal.fovH, calibrationOffered: true };
      if (lockRaw === false) settings.sensNonRaw = cal.sens; else settings.sensRaw = cal.sens;
      persist();
      exitLock();
      dispatch({ type: 'closeCalibration' });
    },
    back: () => {
      settings = saved;
      scene.setFov(settings.fovH);
      exitLock();
      dispatch({ type: 'closeCalibration' });
    },
  });
  cal.view = calView;
  if (sens() === DEFAULT_SENS) calView.setStatus('Using the default sensitivity.');
}

// ---------- frame loop ----------

createLoop((dt) => {
  const s = state.screen;
  if ((s === 'countdown' || s === 'drill') && !isLocked()) dispatch({ type: 'lockLost' });

  if (state.screen === 'countdown') {
    countdownLeft -= dt;
    hud?.setCountdown(Math.ceil(countdownLeft));
    if (countdownLeft <= 0) { hud?.setCountdown(0); dispatch({ type: 'countdownDone' }); }
  } else if (state.screen === 'drill') {
    drill.update(dt, aim());
    if (drill.done) finishDrill();
  } else if (state.screen === 'warmupBreak') {
    breakLeft -= dt;
    breakView?.set(breakLeft);
    if (breakLeft <= 0) nextAfterBreak();
  }

  if (drill && hud) hud.update(DURATION - drill.elapsed, drill.elapsed / DURATION, drill.hud());
  if (cal?.view && state.screen === 'calibration') cal.view.setDegrees(countsToDegrees(cal.counts, cal.sens));

  scene.setView(view.yaw, view.pitch);
  scene.setTargets(drill && state.screen !== 'home' ? drill.targets() : [], drill?.progress ? drill.progress() : []);
  scene.render();
}).start();

scene.resize();
render();
