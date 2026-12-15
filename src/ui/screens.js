// DOM screens. Each render function replaces the contents of the UI root.

export const RAW_TIP = 'For accurate aim, turn off Enhance pointer precision in Windows mouse settings, or use Chrome/Edge.';
const CAL_OFFER = "Match your game's sensitivity, about 1 min";
const DIFFS = [['easy', 'Easy'], ['medium', 'Medium'], ['hard', 'Hard']];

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

export function renderHome(root, data, on) {
  const drillRows = data.drills.map((d) =>
    h('button', { class: 'drill-row', onclick: () => on.drill(d.id) },
      h('span', { class: 'drill-name' }, d.name),
      h('span', { class: 'drill-best' }, d.best == null ? '—' : `best ${d.best}`)));

  const diff = h('div', { class: 'segmented', role: 'group', 'aria-label': 'Difficulty' },
    DIFFS.map(([id, label]) => h('button', {
      class: id === data.difficulty ? 'on' : '', 'aria-pressed': String(id === data.difficulty), onclick: () => on.difficulty(id),
    }, label)));

  const panel = h('div', { class: 'panel home' },
    h('h1', {}, 'Light Aim Trainer'),
    h('button', { class: 'warmup', onclick: on.warmup }, h('span', {}, '▶ Warm-up'), h('small', {}, '(all 4, ~4 min)')),
    h('div', { class: 'drills' }, drillRows),
    diff,
    h('div', { class: 'row' },
      h('button', { class: 'link', onclick: on.calibrate }, '⚙ Sensitivity'),
      h('button', { class: 'link', onclick: on.fullscreen }, '⛶ Fullscreen')),
    data.needsRecal && h('button', { class: 'notice', onclick: on.calibrate }, 'Your mouse mode changed. Recalibrate for accurate aim.'),
    h('p', { class: 'muted' }, 'Click a drill to start. Esc pauses.'),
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

/** HUD during countdown and drill. Returns updaters so the DOM is not rebuilt every frame. */
export function renderHud(root, { title }) {
  const time = h('span', { class: 'time' }, '0:45');
  const bar = h('div', { class: 'bar-fill' });
  const score = h('div', { class: 'hud-score' }, '');
  const count = h('div', { class: 'countdown' }, '');
  mount(root,
    h('div', { class: 'hud-top' }, h('span', {}, title), time),
    h('div', { class: 'bar' }, bar),
    count,
    score);
  return {
    update(timeLeft, fraction, text) {
      time.textContent = fmtTime(timeLeft);
      bar.style.width = `${Math.max(0, Math.min(1, fraction)) * 100}%`;
      score.textContent = text;
    },
    setCountdown(n) { count.textContent = n ? String(n) : ''; },
  };
}

export function renderPaused(root, { title }, on) {
  mount(root, h('div', { class: 'panel' },
    h('h2', {}, 'Paused'),
    h('p', { class: 'muted' }, title),
    h('button', { class: 'primary', onclick: on.resume }, 'Resume'),
    h('button', { onclick: on.restart }, 'Restart'),
    h('button', { onclick: on.quit }, 'Quit')));
}

export function renderResults(root, d, on) {
  mount(root, h('div', { class: 'panel' },
    h('p', { class: 'muted' }, d.title),
    h('div', { class: 'big' }, d.display),
    d.detail && h('p', { class: 'muted' }, d.detail),
    h('p', { class: d.isNewBest ? 'best new' : 'best' }, d.isNewBest ? 'New best!' : `Best: ${d.bestDisplay}`),
    h('p', { class: 'hint' }, d.hint),
    h('div', { class: 'row' },
      h('button', { class: 'primary', onclick: on.retry }, 'Retry'),
      h('button', { onclick: on.next }, `Next: ${d.nextName}`),
      h('button', { onclick: on.home }, 'Home'))));
}

export function renderBreak(root, d) {
  const n = h('span', {}, '3');
  mount(root, h('div', { class: 'panel' },
    h('p', { class: 'muted' }, d.title),
    h('div', { class: 'big' }, d.display),
    d.detail && h('p', { class: 'muted' }, d.detail),
    d.isNewBest && h('p', { class: 'best new' }, 'New best!'),
    h('p', { class: 'hint' }, d.hint),
    d.nextName ? h('p', {}, `Next: ${d.nextName} in `, n, '…') : h('p', {}, 'Finishing up…')));
  return { set(v) { n.textContent = String(Math.max(1, Math.ceil(v))); } };
}

export function renderSummary(root, d, on) {
  mount(root, h('div', { class: 'panel' },
    h('h2', {}, 'Warm-up done'),
    h('table', { class: 'summary' },
      h('tr', {}, h('th', {}, 'Drill'), h('th', {}, 'Score'), h('th', {}, 'Best')),
      d.rows.map((r) => h('tr', {},
        h('td', {}, r.name),
        h('td', { class: r.isNewBest ? 'new' : '' }, r.display, r.isNewBest ? ' ★' : ''),
        h('td', {}, r.bestDisplay)))),
    h('div', { class: 'row' },
      h('button', { class: 'primary', onclick: on.again }, 'Again'),
      h('button', { onclick: on.home }, 'Home'))));
}

export function renderCalibration(root, d, on) {
  const degrees = h('div', { class: 'big' }, '0°');
  const sensInput = h('input', { type: 'number', step: 'any', min: '0.0001', value: String(d.sens), 'aria-label': 'Sensitivity (degrees per count)' });
  const fovInput = h('input', { type: 'number', min: '60', max: '130', step: '1', value: String(d.fovH), 'aria-label': 'Field of view' });
  const status = h('p', { class: 'muted' }, '');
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
    h('p', { class: 'muted' }, d.modeLabel),
    h('div', { class: 'row' },
      h('button', { class: 'primary', onclick: on.save }, 'Save'),
      h('button', { onclick: on.back }, 'Back'))));
  return {
    setDegrees(v) { degrees.textContent = `${Math.round(v)}°`; },
    setSens(v) { sensInput.value = String(+v.toPrecision(4)); },
    setStatus(t) { status.textContent = t; },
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
