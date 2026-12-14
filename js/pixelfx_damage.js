/* Enemy damage numbers played with the bundled pixelfx damage-number effect. */
window.PBE_DAMAGE_FX = (function () {
  'use strict';
  const W = 76;
  const H = 68;
  const ORIGIN_X = 30;
  const ORIGIN_Y = 52;
  const effects = [];
  let raf = 0;
  let last = 0;

  function scaleForViewport() {
    return window.innerWidth < 620 ? 2.2 : 2.6;
  }

  function removeEffect(e) {
    if (e.canvas.parentNode) e.canvas.parentNode.removeChild(e.canvas);
    e.fx.stop();
    e.dead = true;
  }

  function frame(ts) {
    raf = 0;
    if (!last) last = ts;
    const dt = Math.min(0.05, (ts - last) / 1000);
    last = ts;
    let alive = false;
    for (const e of effects) {
      if (e.dead) continue;
      e.fx.update(dt);
      e.lib.clearFrame(e.frame);
      e.fx.draw(e.frame);
      e.lib.composite(e.frame, e.img.data, null);
      e.ctx.putImageData(e.img, 0, 0);
      if (e.fx.done()) removeEffect(e);
      else alive = true;
    }
    for (let i = effects.length - 1; i >= 0; i--) if (effects[i].dead) effects.splice(i, 1);
    if (alive || effects.length) raf = requestAnimationFrame(frame);
    else last = 0;
  }

  function position(canvas, target, scale) {
    const r = target.getBoundingClientRect();
    const pointX = Math.min(window.innerWidth - 24, r.right + 6);
    const pointY = r.top + r.height * 0.5;
    let left = pointX - ORIGIN_X * scale;
    let top = pointY - ORIGIN_Y * scale;
    left = Math.max(2, Math.min(window.innerWidth - W * scale - 2, left));
    top = Math.max(2, Math.min(window.innerHeight - H * scale - 2, top));
    canvas.style.left = left + 'px';
    canvas.style.top = top + 'px';
  }

  function spawn(target, amount, opts) {
    opts = opts || {};
    const lib = window.PBE_PIXELFX;
    if (!lib || !target) return false;
    const scale = scaleForViewport();
    const canvas = document.createElement('canvas');
    canvas.width = W;
    canvas.height = H;
    canvas.className = 'pixelfx-dmg' + (opts.weak ? ' weak' : '');
    canvas.style.width = W * scale + 'px';
    canvas.style.height = H * scale + 'px';
    position(canvas, target, scale);
    document.body.appendChild(canvas);
    const ctx = canvas.getContext('2d');
    const frameObj = lib.createFrame(W, H);
    const fx = lib.createFx(lib.damageNumber, {
      x: ORIGIN_X,
      y: ORIGIN_Y,
      text: String(amount),
      seed: (Math.random() * 100000) | 0,
    });
    effects.push({ lib, canvas, ctx, frame: frameObj, fx, img: new ImageData(W, H), dead: false });
    if (!raf) raf = requestAnimationFrame(frame);
    return true;
  }

  function clear() {
    for (const e of effects) removeEffect(e);
    effects.length = 0;
    if (raf) cancelAnimationFrame(raf);
    raf = 0;
    last = 0;
  }

  return { spawn, clear };
})();
