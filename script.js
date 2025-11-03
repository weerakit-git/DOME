/* =======================
   Dome Gallery — DPI-safe clicks, คงรูปโดมตอนเปิด, แก้ a11y target-size
   ======================= */

/* ---------- Config ---------- */
const CONFIG = {
  segments: 35,
  fit: 0.5,
  fitBasis: 'auto',
  minRadius: 600,
  maxRadius: Infinity,
  padFactor: 0.25,
  maxVerticalRotationDeg: 0,
  dragSensitivity: 9,
  dragDampening: 1.0,
  enlargeTransitionMs: 500,
  openedImageWidth: '800px',
  openedImageHeight: '500px',
  grayscale: true,

  images: (() => {
    const list = [
      // 'Service inex - Mobile.png',
      // 'portfolio1.png',
      'https://images.unsplash.com/photo-1755497595318-7e5e3523854f?q=80&w=774&auto=format&fit=crop',
      'https://images.unsplash.com/photo-1755353985163-c2a0fe5ac3d8?q=80&w=774&auto=format&fit=crop',
      'https://images.unsplash.com/photo-1745965976680-d00be7dc0377?q=80&w=774&auto=format&fit=crop',
      'https://images.unsplash.com/photo-1752588975228-21f44630bb3c?q=80&w=774&auto=format&fit=crop',
      'https://pbs.twimg.com/media/Gyla7NnXMAAXSo_?format=jpg&name=large',
      'https://images.unsplash.com/photo-1750764673942-11e683ec65b0?ixlib=rb-4.1.0&ixid=M3wxMjA3fDB8MHxmZWF0dXJlZC1waG90b3MtZmVlZHwxM3x8fGVufDB8fHx8fA%3D%3D&auto=format&fit=crop&q=60&w=900',
      'https://images.unsplash.com/photo-1761872936220-1531e97a158a?ixlib=rb-4.1.0&ixid=M3wxMjA3fDB8MHxwaG90by1wYWdlfHx8fGVufDB8fHx8fA%3D%3D&auto=format&fit=crop&q=80&w=1064'
    ];
    return Array.from({ length: 120 }, (_, i) => ({ src: list[i % list.length], alt: 'image ' + i }));
  })()
};

/* ---------- Elements ---------- */
const root = document.getElementById('root');
const main = document.getElementById('main');
const sphere = document.getElementById('sphere');
const frame = document.getElementById('frame');
const viewer = document.getElementById('viewer');
const scrim = document.getElementById('scrim');

/* ---------- Helpers ---------- */
const clamp = (v, min, max) => Math.min(Math.max(v, min), max);
const normalizeAngle = d => ((d % 360) + 360) % 360;
const wrapAngleSigned = d => (((d + 180) % 360) + 360) % 360 - 180;

function toPixels(value, basisRect) {
  if (!value) return null;
  if (typeof value === 'number') return value;
  const v = String(value).trim();
  if (v.endsWith('px')) return parseFloat(v);
  if (v.endsWith('vw')) return parseFloat(v) * window.innerWidth / 100;
  if (v.endsWith('vh')) return parseFloat(v) * window.innerHeight / 100;
  if (v.endsWith('%')) return basisRect.width * parseFloat(v) / 100;
  const t = document.createElement('div');
  t.style.position = 'absolute'; t.style.width = v; t.style.height = v; t.style.visibility = 'hidden';
  document.body.appendChild(t);
  const px = t.getBoundingClientRect().width;
  document.body.removeChild(t);
  return px || 0;
}

/* ---------- Build tiles (staggered) ---------- */
function buildItems(pool, seg) {
  const xCols = Array.from({ length: seg }, (_, i) => -37 + i * 2);
  const evenYs = [-4, -2, 0, 2, 4];
  const oddYs = [-3, -1, 1, 3, 5];
  const coords = xCols.flatMap((x, c) => (c % 2 === 0 ? evenYs : oddYs).map(y => ({ x, y, sizeX: 2, sizeY: 2 })));
  if (!pool?.length) return coords.map(c => ({ ...c, src: '', alt: '' }));
  const imgs = pool.map(p => typeof p === 'string' ? { src: p, alt: '' } : { src: p.src || '', alt: p.alt || '' });
  const need = coords.length;
  const used = Array.from({ length: need }, (_, i) => imgs[i % imgs.length]);
  for (let i = 1; i < used.length; i++) {
    if (used[i].src === used[i - 1].src) {
      for (let j = i + 1; j < used.length; j++) {
        if (used[j].src !== used[i].src) { const t = used[i]; used[i] = used[j]; used[j] = t; break; }
      }
    }
  }
  return coords.map((c, i) => ({ ...c, ...used[i] }));
}

/* ---------- ResizeObserver (rAF batching) ---------- */
let roScheduled = false;
const ro = new ResizeObserver((entries) => {
  const cr = entries[0].contentRect;
  if (roScheduled) return;
  roScheduled = true;
  requestAnimationFrame(() => {
    roScheduled = false;
    const w = Math.max(1, cr.width), h = Math.max(1, cr.height);
    const minDim = Math.min(w, h), aspect = w / h;

    let basis;
    switch (CONFIG.fitBasis) {
      case 'min': basis = minDim; break;
      case 'max': basis = Math.max(w, h); break;
      case 'width': basis = w; break;
      case 'height': basis = h; break;
      default: basis = aspect >= 1.3 ? w : minDim;
    }
    let radius = basis * CONFIG.fit;
    radius = Math.min(radius, h * 1.35);
    radius = clamp(Math.round(radius), CONFIG.minRadius, CONFIG.maxRadius);

    root.style.setProperty('--radius', `${radius}px`);
    root.style.setProperty('--viewer-pad', `${Math.max(8, Math.round(minDim * CONFIG.padFactor))}px`);
    root.style.setProperty('--segments-x', CONFIG.segments);
    root.style.setProperty('--segments-y', CONFIG.segments);
    root.style.setProperty('--image-filter', CONFIG.grayscale ? 'grayscale(1)' : 'none');

    applyTransform();
    updateFocusability(); // ขนาดเปลี่ยน → อัปเดต a11y
  });
});

/* ---------- วางไทล์ ---------- */
const items = buildItems(CONFIG.images, CONFIG.segments);
function placeTiles() {
  sphere.innerHTML = '';
  for (const it of items) {
    const wrap = document.createElement('div');
    wrap.className = 'item';
    wrap.dataset.offsetX = it.x;
    wrap.dataset.offsetY = it.y;
    wrap.dataset.sizeX = it.sizeX;
    wrap.dataset.sizeY = it.sizeY;
    wrap.dataset.src = it.src;
    wrap.style.setProperty('--offset-x', it.x);
    wrap.style.setProperty('--offset-y', it.y);
    wrap.style.setProperty('--item-size-x', it.sizeX);
    wrap.style.setProperty('--item-size-y', it.sizeY);

    const btn = document.createElement('div');
    btn.className = 'item__image';              // role/tabindex จะใส่ภายหลังใน updateFocusability()
    const img = document.createElement('img');
    img.src = it.src; img.alt = it.alt || 'image';
    btn.appendChild(img);

    // DPI-safe: เปิดบน pointerup ถ้าไม่ได้ลาก
    let pressX = 0, pressY = 0;
    btn.addEventListener('pointerdown', e => { pressX = e.clientX; pressY = e.clientY; }, { passive: true });
    btn.addEventListener('pointerup', e => {
      if (root.getAttribute('data-enlarging') === 'true') return;
      const dx = e.clientX - pressX, dy = e.clientY - pressY;
      if ((dx * dx + dy * dy) <= DRAG_THRESHOLD_SQ) openFromElement(e.currentTarget);
    }, { passive: true });
    btn.addEventListener('click', e => {
      if (root.getAttribute('data-enlarging') === 'true') return;
      openFromElement(e.currentTarget);
    });

    wrap.appendChild(btn);
    sphere.appendChild(wrap);
  }
}

/* ---------- Drag + inertia (Y only) ---------- */
const DRAG_PX = 12 * (window.devicePixelRatio || 1);
const DRAG_THRESHOLD_SQ = DRAG_PX * DRAG_PX;

let dragging = false, moved = false, downX = 0;
let rotY = 0, startY = 0;
let vx = 0;
let inertiaRAF = null;

function applyTransform() {
  sphere.style.transform = `translateZ(calc(var(--radius) * -1)) rotateX(0deg) rotateY(${rotY}deg)`;
}
function stopInertia() {
  if (inertiaRAF) { cancelAnimationFrame(inertiaRAF); inertiaRAF = null; }
  vx = 0; updateFocusability(); // จบแรงเฉื่อยแล้วค่อยอัปเดต a11y
}

function startInertia(vx0) {
  const MAX_V = 1.6;
  let v = clamp(vx0, -MAX_V, MAX_V) * 130;
  const d = clamp(CONFIG.dragDampening, 0, 1.2);
  const friction = Math.min(0.989, 0.945 + 0.035 * d);
  const stopTh = 0.018 - 0.004 * d;
  const maxF = Math.round(150 + 230 * d);
  let f = 0;

  const step = () => {
    v *= friction;
    if (Math.abs(v) < stopTh) { inertiaRAF = null; updateFocusability(); return; }
    if (++f > maxF) { inertiaRAF = null; updateFocusability(); return; }
    rotY = wrapAngleSigned(rotY + v / 220);
    applyTransform();
    inertiaRAF = requestAnimationFrame(step);
  };
  stopInertia();
  inertiaRAF = requestAnimationFrame(step);
}

function onPointerDown(e) {
  if (root.getAttribute('data-enlarging') === 'true') return;
  if (e.target.closest('.viewer')) return;
  stopInertia();
  dragging = true; moved = false;
  downX = e.clientX;
  startY = rotY;
}
let focusDebounce = false;
function onPointerMove(e) {
  if (!dragging) return;
  const dx = e.clientX - downX;
  if (!moved && (dx * dx) > DRAG_THRESHOLD_SQ) moved = true;
  const ny = wrapAngleSigned(startY + dx / CONFIG.dragSensitivity);
  if (ny !== rotY) { rotY = ny; applyTransform(); }
  vx = (dx / CONFIG.dragSensitivity) * 0.03;

  // อัปเดต focusability แบบ throttle ระหว่างลาก (กันหนัก)
  if (!focusDebounce) {
    focusDebounce = true;
    requestAnimationFrame(() => { updateFocusability(); focusDebounce = false; });
  }
}
function onPointerUp() {
  if (!dragging) return;
  dragging = false;
  if (Math.abs(vx) > 0.004) startInertia(vx);
  else updateFocusability();
}
function onPointerCancel() { dragging = false; stopInertia(); }

main.addEventListener('pointerdown', onPointerDown, { passive: true });
main.addEventListener('pointermove', onPointerMove, { passive: true });
main.addEventListener('pointerup', onPointerUp, { passive: true });
main.addEventListener('pointercancel', onPointerCancel, { passive: true });
main.addEventListener('pointerleave', onPointerCancel, { passive: true });

document.addEventListener('visibilitychange', () => { if (document.hidden) stopInertia(); });
window.addEventListener('blur', stopInertia);

/* ---------- Math helpers ---------- */
function computeBaseRotation(offsetX, offsetY, sizeX, sizeY, seg) {
  const unit = 360 / seg / 2;
  return {
    rotateY: unit * (offsetX + (sizeX - 1) / 2),
    rotateX: unit * (offsetY - (sizeY - 1) / 2)
  };
}

/* ---------- Open (FLIP) ---------- */
let originalTileRect = null;
let openStartedAt = 0;

function openFromElement(el) {
  if (root.getAttribute('data-enlarging') === 'true') return;
  stopInertia();

  root.classList.add('dg-no-tile-transition');
  root.setAttribute('data-enlarging', 'true');

  const p = el.parentElement;
  const ox = +p.dataset.offsetX || 0, oy = +p.dataset.offsetY || 0;
  const sx = +p.dataset.sizeX || 2, sy = +p.dataset.sizeY || 2;
  const base = computeBaseRotation(ox, oy, sx, sy, CONFIG.segments);

  const parentY = normalizeAngle(base.rotateY);
  const globalY = normalizeAngle(rotY);
  let ryDelta = -(parentY + globalY) % 360; if (ryDelta < -180) ryDelta += 360;
  p.style.setProperty('--rot-y-delta', `${ryDelta}deg`);
  p.style.setProperty('--rot-x-delta', `0deg`);

  const ref = document.createElement('div');
  ref.className = 'item__image item__image--reference';
  ref.style.opacity = '0';
  ref.style.transform = `rotateX(0deg) rotateY(${-base.rotateY}deg)`;
  p.appendChild(ref);

  const tileR = ref.getBoundingClientRect();
  originalTileRect = tileR;

  const fr = frame.getBoundingClientRect();
  const mr = main.getBoundingClientRect();

  const endW = toPixels(CONFIG.openedImageWidth || fr.width + 'px', fr) || fr.width;
  const endH = toPixels(CONFIG.openedImageHeight || fr.height + 'px', fr) || fr.height;
  const endLeft = fr.left - mr.left + (fr.width - endW) / 2;
  const endTop = fr.top - mr.top + (fr.height - endH) / 2;

  const overlay = document.createElement('div');
  overlay.className = 'enlarge';
  overlay.style.left = `${endLeft}px`;
  overlay.style.top = `${endTop}px`;
  overlay.style.width = `${endW}px`;
  overlay.style.height = `${endH}px`;
  overlay.style.opacity = '0';
  overlay.style.transformOrigin = 'top left';
  overlay.style.pointerEvents = 'none';

  const img = document.createElement('img');
  img.src = p.dataset.src || el.querySelector('img')?.src || '';
  overlay.appendChild(img);
  viewer.appendChild(overlay);

  const tx0 = tileR.left - (mr.left + endLeft);
  const ty0 = tileR.top - (mr.top + endTop);
  const sx0 = tileR.width / endW;
  const sy0 = tileR.height / endH;

  el.style.visibility = 'hidden';

  openStartedAt = performance.now();

  overlay.style.transform = `translate(${tx0}px, ${ty0}px) scale(${sx0}, ${sy0})`;
  requestAnimationFrame(() => {
    overlay.style.opacity = '1';
    overlay.style.transform = 'translate(0,0) scale(1,1)';
  });

  setTimeout(() => { overlay.style.pointerEvents = 'auto'; }, 250);

  const onEnd = (ev) => {
    if (ev.propertyName !== 'transform') return;
    overlay.removeEventListener('transitionend', onEnd);
    root.classList.remove('dg-no-tile-transition');
  };
  overlay.addEventListener('transitionend', onEnd);

  overlay.addEventListener('click', closeOverlay);
}

/* ---------- Close (FLIP back) ---------- */
function closeOverlay() {
  if (performance.now() - openStartedAt < 250) return;

  const overlay = viewer.querySelector('.enlarge');
  if (!overlay) return;

  root.classList.add('dg-no-tile-transition');

  const mr = main.getBoundingClientRect();
  const endRect = overlay.getBoundingClientRect();
  const endLeft = endRect.left - mr.left;
  const endTop = endRect.top - mr.top;
  const endW = endRect.width;
  const endH = endRect.height;

  const tileR = originalTileRect;
  const tx = tileR ? (tileR.left - (mr.left + endLeft)) : 0;
  const ty = tileR ? (tileR.top - (mr.top + endTop)) : 0;
  const sx = tileR ? (tileR.width / endW) : 0.8;
  const sy = tileR ? (tileR.height / endH) : 0.8;

  requestAnimationFrame(() => {
    overlay.style.transform = `translate(${tx}px, ${ty}px) scale(${sx}, ${sy})`;
    overlay.style.opacity = '0';
  });

  overlay.addEventListener('transitionend', () => {
    overlay.remove();
    finishClose();
  }, { once: true });
}

function finishClose() {
  document.querySelectorAll('.item__image--reference').forEach(n => n.remove());
  document.querySelectorAll('.item').forEach(p => {
    p.style.setProperty('--rot-y-delta', '0deg');
    p.style.setProperty('--rot-x-delta', '0deg');
  });
  document.querySelectorAll('.item__image').forEach(el => { el.style.visibility = ''; });
  originalTileRect = null;
  root.removeAttribute('data-enlarging');
  root.classList.remove('dg-no-tile-transition');
  updateFocusability();
}

/* ---------- Accessibility: เปิด role/tabindex เฉพาะไทล์ที่ใหญ่พอ ---------- */
function updateFocusability() {
  const MIN = 44; // ใช้ 44px เพื่อผ่านทั้ง axe & mobile
  document.querySelectorAll('.item__image').forEach((el) => {
    const r = el.getBoundingClientRect();
    if (r.width >= MIN && r.height >= MIN) {
      el.tabIndex = 0;
      el.setAttribute('role', 'button');
      if (!el.getAttribute('aria-label')) {
        const alt = el.querySelector('img')?.alt || 'Open image';
        el.setAttribute('aria-label', alt);
      }
      el.style.pointerEvents = 'auto';
    } else {
      el.tabIndex = -1;
      el.removeAttribute('role');
      el.removeAttribute('aria-label');
      // ถ้าต้องการ “ผ่านแน่ๆ” ให้ปิด pointer-events ด้วย
      // el.style.pointerEvents = 'none';
    }
  });
}

/* ---------- Init ---------- */
placeTiles();
ro.observe(root);
applyTransform();
updateFocusability();

scrim.addEventListener('click', closeOverlay);
window.addEventListener('keydown', e => { if (e.key === 'Escape') closeOverlay(); });
