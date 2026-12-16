// DOM screens. Each render function replaces the contents of the UI root.

export const RAW_TIP = 'For accurate aim, turn off Enhance pointer precision in Windows mouse settings, or use Chrome/Edge.';
export const GLOW_NOTE = 'Glow turned off to keep things smooth. Turn it back on in settings.';
const CAL_OFFER = "Match your game's sensitivity, about 1 min";
const SHORT = { strafe: 'Strafe', flick: 'Flick', switch: 'Switch', micro: 'Micro' };
const STAR_STEP_MS = 300;

/** Tiny element builder: h('div', {class: 'x', onclick}, 'text', child). */
function h(tag, attrs = {}, ...children) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v == null || v === false) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'class') el.className = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const c of children.flat()) if (c != null && c !== false) el.append(c);
  return el;
}

const mount = (root, ...nodes) => { root.replaceChildren(...nodes); };
const fmtTime = (s) => { const t = Math.max(0, Math.ceil(s)); return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`; };
const starText = (n) => '★'.repeat(n) + '☆'.repeat(3 - n);
const stars = (n, label = `${n} of 3 stars`) => h('span', { class: 'stars', 'aria-label': label }, starText(n));
const setText = (el, t) => { if (el.textContent !== t) el.textContent = t; };

/** Summary copy for a ready-check verdict: { kind, today, usual, count }. */
export function verdictText(v) {
  if (v.kind === 'baseline') return { headline: `Building your baseline (${v.count}/3)`, line: `Today ${v.today}%` };
  const line = `Today ${v.today}% · usual ${v.usual}%`;
  return { headline: v.kind === 'ready' ? 'Ready' : 'Not quite — one more?', line };
}

const RECOIL_OPTIONS = [['light', 'Light'], ['medium', 'Medium'], ['heavy', 'Heavy']];

/** Where the 1★/2★/3★ markers sit on the score bar (0..1): g3 lands at 90%. */
export function starMarkerPositions(goals) {
  const g3 = goals[2];
  return [goals[0] / g3, goals[1] / g3, 1].map((f) => f * 0.9);
}

function settingsRow(data, on) {
  const glow = h('input', { type: 'checkbox', checked: data.glow, onchange: (e) => on.glow(e.target.checked) });
  const tick = h('input', { type: 'checkbox', checked: data.trackTick, onchange: (e) => on.tick(e.target.checked) });
  const volume = h('input', {
    type: 'range', min: '0', max: '1', step: '0.05', value: String(data.volume), 'aria-label': 'Volume',
    onchange: (e) => on.volume(parseFloat(e.target.value)),
  });
  const mute = h('button', {
    class: 'icon', 'aria-pressed': String(data.muted), 'aria-label': data.muted ? 'Unmute' : 'Mute', onclick: () => on.mute(!data.muted),
  }, data.muted ? '🔇' : '🔊');
  const recoil = h('select', { 'aria-label': 'Recoil strength', onchange: (e) => on.recoil(e.target.value) },
    RECOIL_OPTIONS.map(([v, label]) => h('option', { value: v, selected: v === data.recoil }, label)));
  return h('div', { class: 'settings' },
    h('label', { class: 'check' }, glow, 'Glow'),
    h('label', { class: 'check' }, 'Recoil ', recoil),
    h('span', { class: 'volume' }, mute, volume),
    h('label', { class: 'check' }, tick, 'On-target tick'),
    h('button', { class: 'link', onclick: on.calibrate }, '⚙ Sensitivity'),
    h('button', { class: 'link', onclick: on.fullscreen }, '⛶ Fullscreen'));
}

export function renderHome(root, data, on) {
  const tiles = data.stages.map((s) => h('button', {
    class: `tile${s.unlocked ? '' : ' locked'}${s.n === data.continueStage ? ' current' : ''}`,
    disabled: !s.unlocked,
    'aria-label': s.unlocked ? `Stage ${s.n}, ${SHORT[s.drillId]}, ${s.stars} of 3 stars` : `Stage ${s.n}, locked`,
    onclick: () => on.stage(s.n),
  },
  h('span', { class: 'tile-n' }, String(s.n)),
  h('span', { class: 'tile-drill' }, SHORT[s.drillId]),
  s.unlocked ? h('span', { class: 'stars' }, starText(s.stars)) : h('span', { class: 'lock' }, '🔒')));

  const toNext = data.nextMin == null ? 'Top rank' : `${data.nextMin - data.total} ★ to next rank`;
  const panel = h('div', { class: 'panel home' },
    h('header', { class: 'home-head' },
      h('h1', {}, 'Light Aim Trainer'),
      h('div', { class: 'rank' },
        h('span', { class: 'rank-name' }, data.rank),
        h('span', { class: 'rank-stars' }, `${data.total}/90 ★`),
        h('span', { class: 'muted' }, toNext))),
    h('button', { class: 'continue', onclick: on.continue },
      h('span', {}, `▶ Continue: Stage ${data.continueStage}`),
      h('small', {}, SHORT[data.stages[data.continueStage - 1].drillId])),
    h('div', { class: 'row two' },
      h('button', { onclick: on.warmup }, 'Warm-up ', h('small', { class: 'muted' }, 'spray, 6 rounds, ~6 min')),
      h('button', { onclick: on.practice }, 'Free practice')),
    h('div', { class: 'grid', role: 'group', 'aria-label': 'Stages' }, tiles),
    settingsRow(data, on),
    data.needsRecal && h('button', { class: 'notice', onclick: on.calibrate }, 'Your mouse mode changed. Recalibrate for accurate aim.'),
    h('p', { class: 'muted' }, 'Earn 1 ★ on a stage to unlock the next. Esc pauses.'),
  );

  const nodes = [panel];
  if (data.showOffer) {
    nodes.push(h('div', { class: 'modal' },
      h('div', { class: 'panel' },
        h('h2', {}, 'Match your sensitivity?'),
        h('p', {}, CAL_OFFER),
        h('div', { class: 'row' },
          h('button', { class: 'primary', onclick: on.calibrate }, 'Calibrate'),
          h('button', { onclick: on.skipOffer }, 'Skip')))));
  }
  mount(root, ...nodes);
}

/**
 * @param rows [{drillId, name, stage}] the four drills at your highest unlocked stage
 * @param sprayRows [{roundId, name}] the spray round types; on.pickSpray(roundId)
 */
export function renderPracticePicker(root, rows, on, sprayRows = []) {
  mount(root, h('div', { class: 'panel' },
    h('h2', {}, 'Free practice'),
    h('p', { class: 'muted' }, 'Each drill at your highest unlocked stage.'),
    rows.map((r) => h('button', { class: 'drill-row', onclick: () => on.pick(r.stage) },
      h('span', {}, r.name), h('span', { class: 'muted' }, `Stage ${r.stage}`))),
    sprayRows.length > 0 && h('h3', { class: 'picker-head' }, 'Spray'),
    sprayRows.map((r) => h('button', { class: 'drill-row', onclick: () => on.pickSpray(r.roundId) },
      h('span', {}, r.name), h('span', { class: 'muted' }, 'SMG'))),
    h('button', { onclick: on.back }, 'Back')));
}

/**
 * HUD during countdown and drill. Returns updaters so the DOM is not rebuilt every frame.
 * `goals: null` (spray rounds) leaves out the score bar and star markers.
 */
export function renderHud(root, { title, goals }) {
  const time = h('span', { class: 'time' }, '0:45');
  const timeFill = h('div', { class: 'time-fill' });
  const scoreFill = h('div', { class: 'score-fill' });
  const markers = goals ? starMarkerPositions(goals).map((f, i) =>
    h('span', { class: 'marker', style: `left:${(f * 100).toFixed(1)}%`, title: `${i + 1} ★: ${goals[i]}` }, '★')) : [];
  const ammoText = h('span', {}, '');
  const reloadFill = h('div', { class: 'reload-fill' });
  const ammo = h('div', { class: 'ammo', hidden: true }, ammoText, h('div', { class: 'reload-bar' }, reloadFill));
  const score = h('div', { class: 'hud-score' }, '');
  const extra = h('div', { class: 'hud-extra' }, '');
  const count = h('div', { class: 'countdown' }, '');
  const hud = h('div', { class: 'hud' },
    h('div', { class: 'hud-top' }, h('span', {}, title), time),
    h('div', { class: 'time-bar' }, timeFill),
    goals && h('div', { class: 'score-bar' }, scoreFill, markers),
    count,
    ammo,
    h('div', { class: 'hud-bottom' }, score, extra));
  mount(root, hud);
  const g3 = goals ? goals[2] : 1;
  return {
    update(timeLeft, fraction, scoreText, scoreValue, extraText) {
      setText(time, fmtTime(timeLeft));
      timeFill.style.width = `${(Math.max(0, Math.min(1, fraction)) * 100).toFixed(2)}%`;
      scoreFill.style.width = `${(Math.max(0, Math.min(1, (scoreValue / g3) * 0.9)) * 100).toFixed(2)}%`;
      markers.forEach((m, i) => m.classList.toggle('reached', scoreValue >= goals[i]));
      setText(score, scoreText);
      setText(extra, extraText || '');
    },
    setCountdown(n) { setText(count, n ? String(n) : ''); },
    /** Rounds left, or the reload bar while `reloading` (0..1) is above 0. */
    setAmmo(left, reloading) {
      ammo.hidden = false;
      ammo.classList.toggle('reloading', reloading > 0);
      setText(ammoText, reloading > 0 ? 'Reloading' : `${left} / 30`);
      reloadFill.style.width = `${(Math.min(1, reloading) * 100).toFixed(1)}%`;
    },
    shake() {
      hud.classList.remove('shake');
      void hud.offsetWidth; // restart the animation
      hud.classList.add('shake');
    },
  };
}

export function renderPaused(root, { title }, on) {
  mount(root, h('div', { class: 'panel narrow' },
    h('h2', {}, 'Paused'),
    h('p', { class: 'muted' }, title),
    h('button', { class: 'primary', onclick: on.resume }, 'Resume'),
    h('button', { onclick: on.restart }, 'Restart'),
    h('button', { onclick: on.quit }, 'Quit')));
}

function goalLine(goals, fmt) {
  return h('p', { class: 'goals muted' }, goals.map((g, i) => `${'★'.repeat(i + 1)} ${fmt(g)}`).join('   '));
}

/**
 * @param d {title, display, detail, stars, goals, fmt, bestDisplay, isNewBest, hint, unlocked, rankUp, hasNext}
 * Stars light up one by one, 300 ms apart; on.star(i) fires for each, then on.done().
 */
export function renderResults(root, d, on) {
  const starEls = [0, 1, 2].map(() => h('span', { class: 'star' }, '★'));
  const panel = h('div', { class: 'panel results' },
    h('p', { class: 'muted' }, d.title),
    h('div', { class: 'star-row', 'aria-label': `${d.stars} of 3 stars` }, starEls),
    h('div', { class: 'big' }, d.display),
    d.detail && h('p', { class: 'muted' }, d.detail),
    goalLine(d.goals, d.fmt),
    h('p', { class: d.isNewBest ? 'best new' : 'best' }, d.isNewBest ? 'New best!' : `Best: ${d.bestDisplay}`),
    d.unlocked && h('p', { class: 'banner' }, `Stage ${d.unlocked} unlocked!`),
    d.rankUp && h('p', { class: 'banner rank-up' }, `Rank up: ${d.rankUp}`),
    h('p', { class: 'hint' }, d.hint),
    h('div', { class: 'row' },
      h('button', { class: d.stars === 0 ? 'primary' : '', onclick: on.retry }, 'Retry'),
      h('button', { class: d.stars > 0 ? 'primary' : '', disabled: !d.hasNext, onclick: on.next }, 'Next stage'),
      h('button', { onclick: on.home }, 'Home')));
  mount(root, panel);
  let i = 0;
  const step = () => {
    if (!panel.isConnected) return;
    if (i < d.stars) {
      starEls[i].classList.add('on');
      on.star?.(i);
      i++;
      setTimeout(step, STAR_STEP_MS);
    } else {
      on.done?.();
    }
  };
  setTimeout(step, STAR_STEP_MS);
}

export function renderBreak(root, d) {
  const n = h('span', {}, '3');
  mount(root, h('div', { class: 'panel' },
    h('p', { class: 'muted' }, d.title),
    d.stars != null && stars(d.stars),
    h('div', { class: 'big' }, d.display),
    d.detail && h('p', { class: 'muted' }, d.detail),
    d.isNewBest && h('p', { class: 'best new' }, 'New best!'),
    d.unlocked && h('p', { class: 'banner' }, `Stage ${d.unlocked} unlocked!`),
    h('p', { class: 'hint' }, d.hint),
    d.nextName ? h('p', {}, `Next: ${d.nextName} in `, n, '…') : h('p', {}, 'Finishing up…')));
  return { set(v) { n.textContent = String(Math.max(1, Math.ceil(v))); } };
}

/** @param d {rows:[{stage, name, display, stars, bestDisplay}]} */
export function renderSummary(root, d, on) {
  mount(root, h('div', { class: 'panel' },
    h('h2', {}, 'Warm-up done'),
    h('table', { class: 'summary' },
      h('tr', {}, h('th', {}, 'Stage'), h('th', {}, 'Score'), h('th', {}, 'Stars'), h('th', {}, 'Best')),
      d.rows.map((r) => h('tr', {},
        h('td', {}, `${r.stage} · ${r.name}`),
        h('td', {}, r.display),
        h('td', {}, stars(r.stars)),
        h('td', {}, r.bestDisplay)))),
    h('div', { class: 'row' },
      h('button', { class: 'primary', onclick: on.again }, 'Again'),
      h('button', { onclick: on.home }, 'Home'))));
}

/** @param d {rows:[{label, display, detail}], verdict:{kind, today, usual, count}} */
export function renderSpraySummary(root, d, on) {
  const v = verdictText(d.verdict);
  mount(root, h('div', { class: 'panel' },
    h('h2', {}, 'Warm-up done'),
    h('div', { class: `verdict ${d.verdict.kind}` }, h('div', { class: 'verdict-head' }, v.headline), h('p', { class: 'muted' }, v.line)),
    h('table', { class: 'summary' },
      h('tr', {}, h('th', {}, 'Round'), h('th', {}, 'Damage'), h('th', {}, '')),
      d.rows.map((r) => h('tr', {}, h('td', {}, r.label), h('td', {}, r.display), h('td', { class: 'muted' }, r.detail)))),
    h('div', { class: 'row' },
      d.verdict.kind === 'notQuite' && h('button', { class: 'primary', onclick: on.retry }, 'One more'),
      h('button', { class: d.verdict.kind === 'notQuite' ? '' : 'primary', onclick: on.again }, 'Again'),
      h('button', { onclick: on.home }, 'Home'))));
}

/** @param d {title, display, detail, bestDisplay, isNewBest} */
export function renderSprayResults(root, d, on) {
  mount(root, h('div', { class: 'panel results' },
    h('p', { class: 'muted' }, d.title),
    h('div', { class: 'big' }, d.display),
    h('p', { class: 'muted' }, d.detail),
    h('p', { class: d.isNewBest ? 'best new' : 'best' }, d.isNewBest ? 'New best!' : `Best: ${d.bestDisplay}`),
    h('div', { class: 'row' },
      h('button', { class: 'primary', onclick: on.again }, 'Again'),
      h('button', { onclick: on.home }, 'Home'))));
}

export function renderCalibration(root, d, on) {
  const degrees = h('div', { class: 'big' }, '0°');
  const sensInput = h('input', { type: 'number', step: 'any', min: '0.0001', value: String(d.sens), 'aria-label': 'Sensitivity (degrees per count)' });
  const fovInput = h('input', { type: 'number', min: '60', max: '130', step: '1', value: String(d.fovH), 'aria-label': 'Field of view' });
  const status = h('p', { class: 'muted' }, '');
  const mode = h('p', { class: 'muted' }, d.modeLabel);
  sensInput.addEventListener('change', () => on.setSens(parseFloat(sensInput.value)));
  fovInput.addEventListener('change', () => on.setFov(parseFloat(fovInput.value)));
  const step = (f) => h('button', { onclick: () => on.scale(f) }, f > 1 ? `+${Math.round((f - 1) * 100)}%` : `−${Math.round((1 - f) * 100)}%`);

  mount(root, h('div', { class: 'panel calibration' },
    h('h2', {}, 'Match your sensitivity'),
    h('ol', {},
      h('li', {}, 'In your game, find the mouse distance that turns you exactly 360°: line up on a landmark, put the mouse against the edge of something, and swipe until you are back on the landmark.'),
      h('li', {}, 'Here, click Measure, then make the same swipe. Adjust until the swipe reads 360°. Press Esc to use the buttons.')),
    h('button', { class: 'primary', onclick: on.measure }, 'Measure'),
    degrees,
    status,
    h('div', { class: 'row' }, h('button', { onclick: on.reset }, 'Reset'), step(0.9), step(0.99), step(1.01), step(1.1)),
    h('label', {}, 'Sensitivity ', sensInput),
    h('label', {}, 'Field of view ', fovInput),
    mode,
    h('div', { class: 'row' },
      h('button', { class: 'primary', onclick: on.save }, 'Save'),
      h('button', { onclick: on.back }, 'Back'))));
  return {
    setDegrees(v) { setText(degrees, `${Math.round(v)}°`); },
    setSens(v) { sensInput.value = String(+v.toPrecision(4)); },
    setFov(v) { fovInput.value = String(v); },
    setStatus(t) { status.textContent = t; },
    setModeLabel(t) { mode.textContent = t; },
  };
}

let toastTimer = 0;
export function showToast(text, ms = 6000) {
  let el = document.getElementById('toast');
  if (!el) { el = h('div', { id: 'toast', role: 'status' }); document.body.append(el); }
  el.textContent = text;
  el.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { el.hidden = true; }, ms);
}
