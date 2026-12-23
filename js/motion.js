// Microinteractions shared by every page. The app re-renders with innerHTML, so motion works by
// taking a snapshot of positions before a render and animating from it afterwards.
// Everything starts from the element's *current* on-screen state, so a change of mind mid-animation
// retargets smoothly instead of finishing first (interruptible).

export const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const SPRING = 'cubic-bezier(.2, .9, .25, 1.15)';
const segKey = (s) => s.querySelector('[data-act]')?.dataset.act || '';
const shown = new Map(); // last value each counter displayed, by data-ck

export function snapshot(root) {
  const snap = { flips: new Map(), pills: new Map() };
  root.querySelectorAll('[data-flip]').forEach((el) => snap.flips.set(el.dataset.flip, el.getBoundingClientRect()));
  root.querySelectorAll('.seg').forEach((s) => {
    const p = s.querySelector('.seg-pill'); if (!p) return;
    const a = p.getBoundingClientRect(), b = s.getBoundingClientRect();
    snap.pills.set(segKey(s), { x: a.left - b.left, w: a.width });
  });
  return snap;
}

export function play(root, snap, money) {
  // Tab indicator: one pill per segmented control slides to the chosen option.
  root.querySelectorAll('.seg').forEach((s) => {
    const on = s.querySelector('button.on'); if (!on) return;
    const pill = document.createElement('i'); pill.className = 'seg-pill'; pill.setAttribute('aria-hidden', 'true');
    s.prepend(pill);
    const to = { x: on.offsetLeft, w: on.offsetWidth }, from = snap?.pills.get(segKey(s));
    const set = (p) => { pill.style.transform = `translateX(${p.x}px)`; pill.style.width = `${p.w}px`; };
    if (!from || still()) return set(to);
    pill.style.transition = 'none'; set(from); pill.getBoundingClientRect(); pill.style.transition = ''; set(to);
  });
  if (still()) { root.querySelectorAll('[data-count]').forEach((el) => shown.set(el.dataset.ck, +el.dataset.count)); return; }
  // Animated sorting: anything with data-flip glides from where it was to where it now is.
  root.querySelectorAll('[data-flip]').forEach((el) => {
    const was = snap?.flips.get(el.dataset.flip); if (!was) return;
    const now = el.getBoundingClientRect(), dx = was.left - now.left, dy = was.top - now.top;
    if (Math.abs(dx) + Math.abs(dy) > 1) el.animate([{ transform: `translate(${dx}px, ${dy}px)` }, { transform: 'none' }], { duration: 420, easing: SPRING });
  });
  // Number counter: from the value it last showed to the new one.
  root.querySelectorAll('[data-count]').forEach((el) => {
    const key = el.dataset.ck, to = +el.dataset.count, from = shown.get(key) ?? 0;
    if (from === to) return;
    const t0 = performance.now(), token = {}; el._count = token;
    const tick = (t) => {
      if (el._count !== token) return;
      const k = Math.min(1, (t - t0) / 600), v = from + (to - from) * (1 - (1 - k) ** 3);
      shown.set(key, v); el.textContent = money(v, true);
      if (k < 1) requestAnimationFrame(tick);
    };
    el.textContent = money(from, true); requestAnimationFrame(tick);
  });
}

// Magnetic buttons and the card spotlight follow the mouse (desktop pointers only).
export function pointerEffects(app) {
  if (!matchMedia('(pointer: fine)').matches) return;
  let mag = null;
  app.addEventListener('mousemove', (e) => {
    const m = e.target.closest('.magnetic, button.primary');
    if (mag && mag !== m) mag.style.translate = '';
    mag = m;
    if (m && !still()) {
      const r = m.getBoundingClientRect(), k = 0.25, cap = 10;
      const dx = Math.max(-cap, Math.min(cap, (e.clientX - r.left - r.width / 2) * k)), dy = Math.max(-cap, Math.min(cap, (e.clientY - r.top - r.height / 2) * k));
      m.style.translate = `${dx}px ${dy}px`;
    }
    const c = e.target.closest('.spot');
    if (c) { const r = c.getBoundingClientRect(); c.style.setProperty('--mx', `${e.clientX - r.left}px`); c.style.setProperty('--my', `${e.clientY - r.top}px`); }
  });
  app.addEventListener('mouseleave', () => { if (mag) mag.style.translate = ''; mag = null; });
}

// Drag to reorder: the row follows the pointer and its neighbours slide aside to show where it lands.
export function dragRows(app, onDrop) {
  app.addEventListener('pointerdown', (e) => {
    const grip = e.target.closest('[data-grip]'); if (!grip || e.button !== 0) return;
    e.preventDefault();
    const row = grip.closest('[data-row]'), list = [...row.parentElement.querySelectorAll(':scope > [data-row]')];
    const from = list.indexOf(row), rects = list.map((r) => r.getBoundingClientRect());
    const step = list.length > 1 ? rects[1].top - rects[0].top : rects[0].height, y0 = e.clientY;
    let to = from;
    row.classList.add('dragging'); document.body.classList.add('is-dragging');
    const move = (ev) => {
      const dy = Math.max(-from * step, Math.min((list.length - 1 - from) * step, ev.clientY - y0));
      row.style.transform = `translateY(${dy}px)`;
      to = Math.max(0, Math.min(list.length - 1, from + Math.round(dy / step)));
      list.forEach((r, i) => { if (r !== row) r.style.transform = i > from && i <= to ? `translateY(${-step}px)` : i < from && i >= to ? `translateY(${step}px)` : ''; });
    };
    const up = () => {
      removeEventListener('pointermove', move); removeEventListener('pointerup', up); removeEventListener('pointercancel', up);
      document.body.classList.remove('is-dragging');
      if (to === from) { row.classList.remove('dragging'); list.forEach((r) => { r.style.transform = ''; }); return; }
      onDrop(row.dataset.row, to); // re-render; data-flip carries each row from its dragged spot to its new home
    };
    addEventListener('pointermove', move); addEventListener('pointerup', up); addEventListener('pointercancel', up);
  });
}

// Drag a box onto another to swap them. The box follows the pointer and the one under it lights up.
export function dragBoxes(app, onSwap) {
  app.addEventListener('pointerdown', (e) => {
    const grip = e.target.closest('[data-swap]'); if (!grip || e.button !== 0) return;
    e.preventDefault();
    const box = grip.closest('[data-box]'), x0 = e.clientX, y0 = e.clientY; let over = null;
    box.classList.add('dragging'); box.style.pointerEvents = 'none'; document.body.classList.add('is-dragging');
    const move = (ev) => {
      box.style.transform = `translate(${ev.clientX - x0}px, ${ev.clientY - y0}px)`;
      const t = document.elementFromPoint(ev.clientX, ev.clientY)?.closest('[data-box]') || null;
      if (t !== over) { over?.classList.remove('drop-to'); over = t; over?.classList.add('drop-to'); }
    };
    const up = (ev) => {
      removeEventListener('pointermove', move); removeEventListener('pointerup', up); removeEventListener('pointercancel', up);
      document.body.classList.remove('is-dragging');
      if (over && ev.type === 'pointerup') return onSwap(box.dataset.box, over.dataset.box);
      box.classList.remove('dragging'); over?.classList.remove('drop-to'); box.style.transform = box.style.pointerEvents = '';
    };
    addEventListener('pointermove', move); addEventListener('pointerup', up); addEventListener('pointercancel', up);
  });
}

// Scroll past the end of a page and its cards stretch away from that edge, then settle back, the way lists do on Apple devices.
// Each wheel step adds pull, every frame lets most of it go, so it follows the hand, never sticks, and can be caught at any moment.
export function rubber() {
  let pull = 0, axis = 'y', cards = null, frame = 0;
  const canMove = (el, d, x) => (x ? (d < 0 ? el.scrollLeft > 0 : el.scrollLeft + el.clientWidth < el.scrollWidth - 1) : d < 0 ? el.scrollTop > 0 : el.scrollTop + el.clientHeight < el.scrollHeight - 1);
  const collect = () => {
    const all = [...document.querySelectorAll('.page-body .card')].filter((c) => !c.parentElement.closest('.card')), loose = [...document.querySelectorAll('.page-body > *')].filter((e) => !e.matches('.card') && !e.querySelector('.card'));
    return [...all, ...loose].map((el) => { const r = el.getBoundingClientRect(); return { el, x: (r.left + r.width / 2) / innerWidth, y: (r.top + r.height / 2) / innerHeight, seen: r.bottom > -200 && r.top < innerHeight + 200 }; }).filter((c) => c.seen);
  };
  const stop = () => { cards?.forEach((c) => { c.el.style.translate = ''; }); cards = null; pull = 0; frame = 0; document.querySelector('main')?.classList.remove('pulling'); };
  const tick = () => {
    pull *= 0.86; if (Math.abs(pull) < 0.8) return stop();
    const off = Math.sign(pull) * 90 * (1 - 1 / (Math.abs(pull) / 260 + 1)); // the further it goes, the harder it gets
    for (const c of cards) { const p = Math.max(0, Math.min(1, axis === 'y' ? c.y : c.x)), far = off > 0 ? p : 1 - p, v = `${(off * (0.35 + 0.65 * far)).toFixed(1)}px`; c.el.style.translate = axis === 'y' ? `0 ${v}` : v; } // cards far from the edge travel most, so the gaps open up
    frame = requestAnimationFrame(tick);
  };
  addEventListener('wheel', (e) => {
    if (e.ctrlKey || still() || e.target.closest?.('dialog, nav, [popover]') || document.body.classList.contains('is-dragging')) return;
    const x = Math.abs(e.deltaX) > Math.abs(e.deltaY), d = (x ? e.deltaX : e.deltaY) * (e.deltaMode ? 16 : 1); if (!d) return;
    for (let el = e.target; el && el !== document.body; el = el.parentElement) if (/auto|scroll/.test(getComputedStyle(el)[x ? 'overflowX' : 'overflowY']) && canMove(el, d, x)) return;
    if (canMove(document.scrollingElement, d, x)) return;
    if (cards && axis !== (x ? 'x' : 'y')) { if (Math.abs(pull) > 20) return; stop(); }
    if (!cards) { axis = x ? 'x' : 'y'; cards = collect(); document.querySelector('main')?.classList.add('pulling'); }
    pull -= Math.max(-120, Math.min(120, d)); frame ||= requestAnimationFrame(tick);
  }, { passive: true });
}
