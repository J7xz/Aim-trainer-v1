import './styles.css';
import { Vector3 } from 'three';
import { safeStorage } from './core/storage.js';
import { loadSettings, saveSettings, activeSensitivity, DEFAULT_SENS } from './core/settings.js';
import { loadProgress, recordStageRun, isUnlocked, totalStars, rankFor, continueStage, STAGE_COUNT } from './core/progress.js';
import { createRng } from './core/rng.js';
import { applyLook, aimDirection, countsToDegrees } from './core/aim.js';
import { createDrill, DURATION, EYE, drillName } from './drills/index.js';
import { hintFor } from './drills/hints.js';
import { getStage, practiceStage, DRILL_ORDER } from './stages/stages.js';
import { createSprayWarmup, BREAK_SECONDS } from './app/sprayWarmup.js';
import { createSprayDrill } from './spray/drill.js';
import { ROUNDS, getRound } from './spray/rounds.js';
import { loadSprayHistory, recordWarmup, verdict, recordPracticeBest } from './spray/history.js';
import { reduce, INITIAL, fireAction } from './app/state.js';
import { createScene } from './game/scene.js';
import { createAudio } from './game/audio.js';
import { estimateRefreshMs, createPerfGuard } from './game/perf.js';
import { requestLock, exitLock, isLocked, onMouseMove, onLockChange } from './game/input.js';
import { createLoop } from './game/loop.js';
import { createPopups } from './ui/popups.js';
import * as ui from './ui/screens.js';

const canvas = document.getElementById('view');
const root = document.getElementById('ui');
const crosshair = document.getElementById('crosshair');
const storage = safeStorage();
let settings = loadSettings(storage);
let progress = loadProgress(storage);
const scene = createScene(canvas);
const audio = createAudio();
const popups = createPopups(document.getElementById('fx'));
scene.setFov(settings.fovH);
scene.setGlow(settings.glow);
audio.setVolume(settings.volume);
audio.setMuted(settings.muted);

const rng = createRng((Date.now() ^ (Math.random() * 2 ** 32)) >>> 0);
const COUNTDOWN = 3;
const TICK_INTERVAL = 0.12;
const FLASH_TIME = 0.08;
const PERCENT_DRILLS = new Set(['strafe', 'micro']);
const fmt = (id, score) => (score == null ? '—' : PERCENT_DRILLS.has(id) ? `${score}%` : `${score}`);
const stageTitle = (stage) => `Stage ${stage.n} · ${drillName(stage.drillId)}`;
const HIT_SOUND_GAP = 0.1; // spray hits land 14 times a second: play the hit sound at most this often

let state = INITIAL;
let view = { yaw: 0, pitch: 0 };
let lockRaw = null; // unknown until the first lock
let stage = null;
let drill = null;
let warmup = null;
let spray = null; // { roundId, title } while a spray round is the current run
let sprayBefore = null; // saved history when this warm-up started: the baseline for its verdicts
let sprayStrength = 'medium'; // recoil strength the current warm-up runs at
let sprayScores = []; // this warm-up's round scores, in order
let sprayVerdict = null; // { kind, today, usual, count } shown on the summary
let retrying = false; // the current round is a "one more?" ready check
let hitSoundAt = -1;
let hud = null;
let countdownLeft = 0;
let lastBeep = 0;
let breakLeft = 0;
let breakView = null;
let last = null; // { stage, result, record }
let cal = null; // { counts, sens, fovH, view }
let homeView = 'home'; // 'home' | 'practice'
let tickAcc = 0;
let ghosts = []; // briefly flashed copies of a target that was just hit or killed
const refreshSamples = [];
let refreshMs = 16.7;
const guard = createPerfGuard();
let glowAutoOff = false; // Glow switched off for smoothness this session; the saved setting is unchanged

const sens = () => activeSensitivity(settings, lockRaw ?? true).value;
const isSpray = () => drill?.id === 'spray';
/** What the camera and the shots use: the player's view plus the recoil offset in spray rounds. */
function effectiveView() {
  if (!isSpray()) return view;
  const r = drill.recoilOffset();
  return { yaw: view.yaw + r.yaw, pitch: view.pitch + r.pitch };
}
const aim = () => { const v = effectiveView(); return { origin: EYE, dir: aimDirection(v.yaw, v.pitch) }; };
const runTitle = () => (spray ? spray.title : stageTitle(stage));
const releaseTrigger = () => drill?.setTrigger?.(false);
const persist = () => saveSettings(storage, settings);
const glowOn = () => settings.glow && !glowAutoOff;

window.addEventListener('pointerdown', () => audio.resume());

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
  if (e.button !== 0 || !isLocked() || !drill) return;
  const action = fireAction(state.screen, isSpray() ? 'spray' : 'stage');
  if (action === 'trigger') drill.setTrigger(true);
  else if (action === 'click') {
    const radius = drill.id === 'flick' ? drill.targets()[0].radius : 0;
    drill.click(aim());
    handleEvents(radius);
  }
});

window.addEventListener('mouseup', (e) => { if (e.button === 0) releaseTrigger(); });
window.addEventListener('blur', releaseTrigger);
document.addEventListener('fullscreenchange', () => scene.resize());
window.addEventListener('resize', () => scene.resize());

// ---------- feedback ----------

function handleEvents(hitRadius = 0) {
  for (const ev of drill.drainEvents()) {
    if (ev.type === 'hit') {
      ghosts.push({ target: { kind: 'ball', position: ev.point, radius: hitRadius }, ttl: FLASH_TIME });
      scene.burst(ev.point, 16);
      audio.play('hit');
      const p = scene.projectToScreen(ev.point);
      if (p.visible) popups.show(`+${ev.points}`, p.x, p.y);
    } else if (ev.type === 'kill') {
      const feet = new Vector3(ev.point.x, 0, ev.point.z);
      ghosts.push({ target: { kind: 'body', position: feet, height: stage.params.height }, ttl: FLASH_TIME });
      scene.burst(ev.point, 20);
      audio.play('kill');
    } else if (ev.type === 'shot') {
      audio.play('shot');
    } else if (ev.type === 'sprayHit') {
      scene.flash(ev.index);
      if (drill.elapsed - hitSoundAt >= HIT_SOUND_GAP || drill.elapsed < hitSoundAt) { hitSoundAt = drill.elapsed; audio.play('hit'); }
    } else if (ev.type === 'sprayKill') {
      ghosts.push({ target: { kind: 'body', position: new Vector3(ev.point.x, 0, ev.point.z), height: 1.8 }, ttl: FLASH_TIME });
      scene.burst(ev.point, 20);
      audio.play('kill');
    } else if (ev.type === 'reload') {
      audio.play('reload');
    } else if (ev.type === 'miss') {
      audio.play('miss');
      hud?.shake();
    }
  }
}

function extraText() {
  if (isSpray()) return '';
  if (drill.id === 'flick') return drill.combo >= 2 ? `Combo ×${drill.combo}` : '';
  return drill.streak >= 1 ? `Streak ${drill.streak.toFixed(1)} s` : '';
}

// ---------- flow ----------

function newDrill(n) {
  spray = null;
  stage = getStage(n);
  drill = createDrill(stage.drillId, stage.params, rng);
  view = { yaw: 0, pitch: 0 };
  ghosts = [];
  tickAcc = 0;
  startCountdown();
}

function startCountdown() {
  countdownLeft = COUNTDOWN;
  lastBeep = 0;
  refreshSamples.length = 0;
}

async function startStage(n) {
  if (!(await lock())) return;
  warmup = null;
  newDrill(n);
  dispatch({ type: 'startStage', stage: n });
}

function newSprayRound(roundId, title, strength = settings.recoil) {
  spray = { roundId, title };
  stage = null;
  drill = createSprayDrill(roundId, strength, rng);
  view = { yaw: 0, pitch: 0 };
  ghosts = [];
  tickAcc = 0;
  hitSoundAt = -1;
  startCountdown();
}

const warmupTitle = (step) => `Warm-up · ${step.label}`;

async function startWarmup() {
  if (!(await lock())) return;
  warmup = createSprayWarmup();
  sprayBefore = loadSprayHistory(storage);
  sprayStrength = settings.recoil;
  sprayScores = [];
  sprayVerdict = null;
  retrying = false;
  newSprayRound(warmup.current().roundId, warmupTitle(warmup.current()), sprayStrength);
  dispatch({ type: 'startWarmup' });
}

async function retryReady() {
  if (!(await lock())) return;
  warmup.startRetry();
  retrying = true;
  newSprayRound(warmup.current().roundId, 'Warm-up · Ready check (one more)', sprayStrength);
  dispatch({ type: 'retryReady' });
}

async function startSprayPractice(roundId) {
  if (!(await lock())) return;
  warmup = null;
  newSprayRound(roundId, `Practice · ${getRound(roundId).name}`);
  dispatch({ type: 'startSpray' });
}

function finishSprayRound(result) {
  if (!warmup) {
    last = { result, title: spray.title, best: recordPracticeBest(storage, spray.roundId, settings.recoil, result.score) };
    return;
  }
  last = { result, title: spray.title };
  breakLeft = BREAK_SECONDS;
  let today = null;
  if (retrying) {
    retrying = false;
    today = warmup.finishRetry(result);
  } else {
    warmup.finish(result);
    sprayScores.push(result.score);
    if (warmup.isFinished()) {
      recordWarmup(storage, { date: new Date().toISOString().slice(0, 10), strength: sprayStrength, rounds: [...sprayScores] });
      today = warmup.readyScore();
    }
  }
  if (today != null) sprayVerdict = { ...verdict(today, sprayBefore, sprayStrength), today };
}

function finishDrill() {
  releaseTrigger();
  const result = drill.result();
  if (spray) {
    finishSprayRound(result);
    dispatch({ type: 'drillDone' });
    if (!warmup) exitLock();
    return;
  }
  const record = recordStageRun(storage, stage.n, result.score, stage.goals);
  progress = loadProgress(storage);
  last = { stage, result, record };
  // Leave the drill screen before releasing the mouse, so the release isn't read as a pause.
  dispatch({ type: 'drillDone' });
  exitLock();
}

function nextAfterBreak() {
  const step = warmup.current();
  if (step) newSprayRound(step.roundId, warmupTitle(step), sprayStrength);
  else exitLock();
  dispatch({ type: 'breakDone', nextStage: !!step });
}

function dispatch(event) {
  const prev = state;
  state = reduce(state, event);
  if (state === prev) return;
  if (state.screen === 'paused') releaseTrigger();
  if (state.screen === 'countdown' && prev.screen === 'paused') startCountdown();
  render();
}

// ---------- screens ----------

function homeData() {
  const total = totalStars(progress);
  const rank = rankFor(total);
  return {
    rank: rank.name,
    total,
    nextMin: rank.nextMin,
    continueStage: continueStage(progress),
    stages: progress.map((p, i) => ({ n: i + 1, drillId: getStage(i + 1).drillId, stars: p.stars, unlocked: isUnlocked(progress, i + 1) })),
    showOffer: !settings.calibrationOffered,
    needsRecal: lockRaw != null && activeSensitivity(settings, lockRaw).needsRecalibration,
    glow: glowOn(),
    volume: settings.volume,
    recoil: settings.recoil,
    muted: settings.muted,
    trackTick: settings.trackTick,
  };
}

function markOffered() {
  if (!settings.calibrationOffered) { settings = { ...settings, calibrationOffered: true }; persist(); }
}

function setSetting(patch) {
  settings = { ...settings, ...patch };
  persist();
}

function toggleFullscreen() {
  if (document.fullscreenElement) document.exitFullscreen?.()?.catch?.(() => {});
  else document.documentElement.requestFullscreen?.()?.catch?.(() => {});
}

function renderHomeScreen() {
  if (homeView === 'practice') {
    ui.renderPracticePicker(root, DRILL_ORDER.map((d) => ({ drillId: d, name: drillName(d), stage: practiceStage(d, progress) })), {
      pick: (n) => { homeView = 'home'; startStage(n); },
      pickSpray: (id) => { homeView = 'home'; startSprayPractice(id); },
      back: () => { homeView = 'home'; render(); },
    }, ROUNDS.map((r) => ({ roundId: r.id, name: r.name })));
    return;
  }
  ui.renderHome(root, homeData(), {
    continue: () => { markOffered(); startStage(continueStage(progress)); },
    stage: (n) => { markOffered(); if (isUnlocked(progress, n)) startStage(n); },
    warmup: () => { markOffered(); startWarmup(); },
    practice: () => { markOffered(); homeView = 'practice'; render(); },
    calibrate: () => { markOffered(); dispatch({ type: 'openCalibration' }); },
    glow: (b) => { glowAutoOff = false; setSetting({ glow: b }); scene.setGlow(b); },
    volume: (v) => { setSetting({ volume: v }); audio.setVolume(v); audio.play('hit'); },
    mute: (b) => { setSetting({ muted: b }); audio.setMuted(b); render(); },
    tick: (b) => setSetting({ trackTick: b }),
    recoil: (v) => setSetting({ recoil: v }),
    fullscreen: toggleFullscreen,
    skipOffer: () => { markOffered(); render(); },
  });
}

function render() {
  const s = state.screen;
  crosshair.hidden = !(s === 'countdown' || s === 'drill' || s === 'calibration');
  scene.setMarker(s === 'calibration');
  hud = null;

  if (s === 'home') {
    drill = null; stage = null; spray = null; cal = null; view = { yaw: 0, pitch: 0 };
    renderHomeScreen();
  } else if (s === 'countdown' || s === 'drill') {
    hud = ui.renderHud(root, { title: runTitle(), goals: spray ? null : stage.goals });
  } else if (s === 'paused') {
    ui.renderPaused(root, { title: runTitle() }, {
      resume: async () => { if (await lock()) dispatch({ type: 'resume' }); },
      restart: async () => {
        if (!(await lock())) return;
        if (spray) newSprayRound(spray.roundId, spray.title, warmup ? sprayStrength : settings.recoil);
        else newDrill(stage.n);
        dispatch({ type: 'restart' });
      },
      quit: () => { warmup = null; dispatch({ type: 'quit' }); },
    });
  } else if (s === 'results') {
    const { stage: st, result, record } = last;
    const rankUp = record.rankAfter.name !== record.rankBefore.name ? record.rankAfter.name : null;
    ui.renderResults(root, {
      title: stageTitle(st),
      display: result.display,
      detail: result.detail,
      stars: record.runStars,
      goals: st.goals,
      fmt: (g) => fmt(st.drillId, g),
      bestDisplay: fmt(st.drillId, record.bestScore),
      isNewBest: record.isNewBest,
      hint: hintFor(st.drillId, result.stats),
      unlocked: record.newlyUnlocked,
      rankUp,
      hasNext: st.n < STAGE_COUNT && isUnlocked(progress, st.n + 1),
    }, {
      retry: () => startStage(st.n),
      next: () => startStage(st.n + 1),
      home: () => dispatch({ type: 'home' }),
      star: () => audio.play('star'),
      done: () => { if (rankUp) audio.play('rankup'); },
    });
  } else if (s === 'sprayResults') {
    const { result, title, best } = last;
    ui.renderSprayResults(root, {
      title, display: result.display, detail: result.detail, bestDisplay: `${best.best}%`, isNewBest: best.isNewBest,
    }, {
      again: () => startSprayPractice(spray.roundId),
      home: () => dispatch({ type: 'home' }),
    });
  } else if (s === 'warmupBreak') {
    const next = warmup.current();
    breakView = ui.renderBreak(root, {
      title: last.title, display: last.result.display, detail: last.result.detail, stars: null,
      isNewBest: false, unlocked: null, hint: '', nextName: next ? next.label : null,
    });
  } else if (s === 'warmupSummary') {
    ui.renderSpraySummary(root, { rows: warmup.rows(), verdict: sprayVerdict }, {
      again: () => startWarmup(),
      retry: () => retryReady(),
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
    if (!(v > 0) || !Number.isFinite(v)) { calView.setSens(cal.sens); return; }
    cal.sens = v;
    // Apply live so the readout and the view use it immediately.
    settings = lockRaw === false ? { ...settings, sensNonRaw: v } : { ...settings, sensRaw: v };
    calView.setSens(v);
    calView.setDegrees(countsToDegrees(cal.counts, v));
  };
  const saved = { sensRaw: settings.sensRaw, sensNonRaw: settings.sensNonRaw, fovH: settings.fovH };
  const calView = ui.renderCalibration(root, { sens: cal.sens, fovH: cal.fovH, modeLabel: modeLabel() }, {
    measure: async () => {
      if (!(await lock())) return;
      // The lock tells us the mouse mode: use that mode's sensitivity from here on.
      cal.sens = sens();
      calView.setSens(cal.sens);
      calView.setModeLabel(modeLabel());
      cal.counts = 0;
      view = { yaw: 0, pitch: 0 };
      calView.setStatus('Measuring… make your 360° swipe, then press Esc.');
    },
    reset: () => { cal.counts = 0; view = { yaw: 0, pitch: 0 }; calView.setDegrees(0); },
    scale: (f) => setSens(cal.sens * f),
    setSens,
    setFov: (v) => {
      if (v >= 60 && v <= 130) { cal.fovH = v; scene.setFov(v); } else calView.setFov(cal.fovH);
    },
    save: () => {
      settings = { ...settings, fovH: cal.fovH, calibrationOffered: true };
      if (lockRaw === false) settings.sensNonRaw = cal.sens; else settings.sensRaw = cal.sens;
      persist();
      exitLock();
      dispatch({ type: 'closeCalibration' });
    },
    back: () => {
      settings = { ...settings, ...saved };
      scene.setFov(settings.fovH);
      exitLock();
      dispatch({ type: 'closeCalibration' });
    },
  });
  cal.view = calView;
  if (sens() === DEFAULT_SENS) calView.setStatus('Using the default sensitivity.');
}

// ---------- frame loop ----------

function trackTick(dt) {
  if (!settings.trackTick || drill.id === 'flick' || isSpray() || !drill.onTarget) { tickAcc = 0; return; }
  tickAcc -= dt;
  if (tickAcc <= 0) { audio.play('tick'); tickAcc += TICK_INTERVAL; }
}

function drawTargets(dt) {
  const showing = drill && state.screen !== 'home';
  const targets = showing ? drill.targets() : [];
  const fills = showing && drill.progress ? drill.progress() : [];
  const live = targets.length;
  ghosts = ghosts.filter((g) => (g.ttl -= dt) > 0);
  const all = ghosts.length ? [...targets, ...ghosts.map((g) => g.target)] : targets;
  const onIndex = showing && drill.onTarget ? onTargetIndex(targets) : -1;
  scene.setTargets(all, fills, onIndex);
  for (let i = live; i < all.length; i++) scene.flash(i);
}

function onTargetIndex(targets) {
  if (targets.length === 1) return 0;
  // Nearest target to the aim ray: the one the drill counted as on target.
  const v = effectiveView();
  const dir = aimDirection(v.yaw, v.pitch);
  let best = -1, bestAng = Infinity;
  targets.forEach((t, i) => {
    const c = t.kind === 'ball' ? t.position.clone() : t.position.clone().setY(t.position.y + t.height / 2);
    const ang = c.sub(EYE).normalize().angleTo(dir);
    if (ang < bestAng) { bestAng = ang; best = i; }
  });
  return best;
}

createLoop((dt) => {
  const s = state.screen;
  if ((s === 'countdown' || s === 'drill') && !isLocked()) dispatch({ type: 'lockLost' });
  const workStart = performance.now();

  if (state.screen === 'countdown') {
    if (dt > 0) refreshSamples.push(dt * 1000);
    countdownLeft -= dt;
    const n = Math.max(0, Math.ceil(countdownLeft));
    if (n > 0 && n !== lastBeep) { lastBeep = n; audio.play('beep'); }
    hud?.setCountdown(n);
    if (countdownLeft <= 0) {
      refreshMs = estimateRefreshMs(refreshSamples);
      audio.play('go');
      dispatch({ type: 'countdownDone' });
    }
  } else if (state.screen === 'drill') {
    drill.update(dt, aim());
    handleEvents();
    trackTick(dt);
    if (drill.done) finishDrill();
  } else if (state.screen === 'warmupBreak') {
    breakLeft -= dt;
    breakView?.set(breakLeft);
    if (breakLeft <= 0) nextAfterBreak();
  }

  if (drill && hud) {
    const r = drill.result();
    hud.update(DURATION - drill.elapsed, drill.elapsed / DURATION, drill.hud(), r.score, extraText());
    if (isSpray()) { const a = drill.ammo(); hud.setAmmo(a.left, a.reloading); }
  }
  if (cal?.view && state.screen === 'calibration') cal.view.setDegrees(countsToDegrees(cal.counts, cal.sens));

  const ev = effectiveView();
  scene.setView(ev.yaw, ev.pitch);
  drawTargets(dt);
  scene.update(dt);
  scene.render();

  if (state.screen === 'drill' && glowOn() && guard.record(performance.now() - workStart, refreshMs, dt * 1000)) {
    glowAutoOff = true;
    scene.setGlow(false);
    ui.showToast(ui.GLOW_NOTE, 7000);
  }
}).start();

// Dev-only hook for scripted browser checks (the browser pane can't capture the mouse). Not in builds.
if (import.meta.env.DEV) {
  window.__dbg = {
    get drill() { return drill; },
    get screen() { return state.screen; },
    get glowAutoOff() { return glowAutoOff; },
    setView(yaw, pitch) { view = { yaw, pitch }; },
    trigger(b) { drill?.setTrigger?.(b); },
    tripGuard() { for (let i = 0; i < 200; i++) if (guard.record(1000, refreshMs)) { glowAutoOff = true; scene.setGlow(false); ui.showToast(ui.GLOW_NOTE, 7000); } },
  };
}

scene.resize();
render();
