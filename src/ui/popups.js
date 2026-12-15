// "+points" pops that float up from where a target was hit. Pooled: no elements are created after start.

const POOL_SIZE = 8;

export function createPopups(layer) {
  const pool = Array.from({ length: POOL_SIZE }, () => {
    const el = document.createElement('div');
    el.className = 'popup';
    el.hidden = true;
    el.addEventListener('animationend', () => { el.hidden = true; });
    layer.append(el);
    return el;
  });
  let next = 0;
  return {
    show(text, x, y) {
      const el = pool[next];
      next = (next + 1) % POOL_SIZE;
      el.textContent = text;
      el.style.left = `${x}px`;
      el.style.top = `${y}px`;
      el.hidden = false;
      el.classList.remove('go');
      void el.offsetWidth; // restart the float-and-fade animation
      el.classList.add('go');
    },
  };
}
