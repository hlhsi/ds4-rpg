/* Pixel Blade: Echo — atmospheric scene renderer + combat effects. */
window.PBE_SCENE = (function () {
  'use strict';
  const bgCanvas = document.getElementById('bg-canvas');
  const fxCanvas = document.getElementById('fx-canvas');
  const bctx = bgCanvas.getContext('2d');
  const fctx = fxCanvas ? fxCanvas.getContext('2d') : null;

  let W = 0, H = 0, DPR = 1;
  let mode = 'title';
  let staticLayer = null;
  let embers = [];
  let motes = [];
  let slashes = [];
  let casts = [];
  let sparks = [];
  let torches = [];
  let last = 0;
  let time = 0;
  let freezeUntil = 0;
  let raf = 0;

  function resize() {
    W = window.innerWidth;
    H = window.innerHeight;
    DPR = Math.min(2, window.devicePixelRatio || 1);
    bgCanvas.width = Math.max(1, Math.floor(W * DPR));
    bgCanvas.height = Math.max(1, Math.floor(H * DPR));
    bgCanvas.style.width = W + 'px';
    bgCanvas.style.height = H + 'px';
    bctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    if (fxCanvas) {
      fxCanvas.width = Math.max(1, Math.floor(W * DPR));
      fxCanvas.height = Math.max(1, Math.floor(H * DPR));
      fxCanvas.style.width = W + 'px';
      fxCanvas.style.height = H + 'px';
      fctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    }
    buildStatic();
    seedParticles();
    torches = [
      { x: Math.max(30, W * 0.07), y: H * 0.36, s: Math.max(0.8, Math.min(1.5, W / 1100)) },
      { x: Math.min(W - 30, W * 0.93), y: H * 0.36, s: Math.max(0.8, Math.min(1.5, W / 1100)) },
    ];
  }

  function hash(a, b) {
    let h = (a * 374761393 + b * 668265263) ^ 0x5bf03635;
    h = (h ^ (h >> 13)) * 1274126177;
    return ((h ^ (h >> 16)) >>> 0) / 4294967296;
  }

  function buildStatic() {
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.floor(W * DPR));
    c.height = Math.max(1, Math.floor(H * DPR));
    const g = c.getContext('2d');
    g.setTransform(DPR, 0, 0, DPR, 0, 0);
    drawBackdrop(g);
    staticLayer = c;
  }

  function drawBackdrop(g) {
    const horizon = H * 0.8;
    const grad = g.createLinearGradient(0, 0, 0, H);
    grad.addColorStop(0, '#0a0612');
    grad.addColorStop(0.45, '#120c22');
    grad.addColorStop(0.8, '#0c0816');
    grad.addColorStop(1, '#06040c');
    g.fillStyle = grad;
    g.fillRect(0, 0, W, H);

    // stone wall
    const bw = Math.max(44, W / 20);
    const bh = bw * 0.42;
    for (let row = 0; row * bh < horizon; row++) {
      const y = row * bh;
      const off = row % 2 ? bw / 2 : 0;
      for (let col = -1; col * bw < W + bw; col++) {
        const x = col * bw + off;
        const n = hash(row, col);
        const shade = 18 + Math.floor(n * 10);
        g.fillStyle = 'rgb(' + (shade + 6) + ',' + (shade + 1) + ',' + (shade + 16) + ')';
        g.fillRect(x + 2, y + 2, bw - 4, bh - 4);
        if (n > 0.72) {
          g.fillStyle = 'rgba(255,255,255,0.022)';
          g.fillRect(x + 4, y + 4, bw - 8, 2);
        }
        if (n < 0.08) {
          g.fillStyle = 'rgba(0,0,0,0.25)';
          g.fillRect(x + bw * 0.2, y + bh * 0.2, bw * 0.5, bh * 0.3);
        }
      }
    }
    // darken wall edges
    const side = g.createLinearGradient(0, 0, W, 0);
    side.addColorStop(0, 'rgba(3,2,8,0.82)');
    side.addColorStop(0.18, 'rgba(3,2,8,0.12)');
    side.addColorStop(0.82, 'rgba(3,2,8,0.12)');
    side.addColorStop(1, 'rgba(3,2,8,0.82)');
    g.fillStyle = side;
    g.fillRect(0, 0, W, H);

    // cathedral arch
    const ax = W / 2;
    const aw = Math.min(W * 0.64, 780);
    const top = H * 0.1;
    const base = horizon;
    const spring = top + aw * 0.34;
    g.save();
    g.beginPath();
    g.moveTo(ax - aw / 2, base);
    g.lineTo(ax - aw / 2, spring);
    g.quadraticCurveTo(ax, top - aw * 0.05, ax + aw / 2, spring);
    g.lineTo(ax + aw / 2, base);
    g.closePath();
    const archGrad = g.createLinearGradient(0, top, 0, base);
    archGrad.addColorStop(0, '#0a0614');
    archGrad.addColorStop(0.55, '#0d0819');
    archGrad.addColorStop(1, '#080510');
    g.fillStyle = archGrad;
    g.fill();
    // inner purple glow
    const glow = g.createRadialGradient(ax, H * 0.52, 10, ax, H * 0.55, aw * 0.55);
    glow.addColorStop(0, 'rgba(90,48,140,0.16)');
    glow.addColorStop(0.55, 'rgba(50,24,90,0.08)');
    glow.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = glow;
    g.fill();
    // arch stone bands
    g.lineWidth = 14;
    g.strokeStyle = '#1c1430';
    g.beginPath();
    g.moveTo(ax - aw / 2, base);
    g.lineTo(ax - aw / 2, spring);
    g.quadraticCurveTo(ax, top - aw * 0.05, ax + aw / 2, spring);
    g.lineTo(ax + aw / 2, base);
    g.stroke();
    g.lineWidth = 2;
    g.strokeStyle = 'rgba(180,150,220,0.1)';
    g.stroke();

    // columns
    for (const sx of [-1, 1]) {
      const cx = ax + sx * (aw / 2);
      const cw = 26;
      g.fillStyle = '#191227';
      g.fillRect(cx - cw / 2, spring - 20, cw, base - spring + 20);
      for (let y = spring - 10; y < base; y += 26) {
        const n = hash(sx + 3, y);
        g.fillStyle = n > 0.5 ? 'rgba(255,255,255,0.03)' : 'rgba(0,0,0,0.28)';
        g.fillRect(cx - cw / 2 + 2, y, cw - 4, 2);
      }
      // capital
      g.fillStyle = '#241a38';
      g.fillRect(cx - cw / 2 - 8, spring - 26, cw + 16, 10);
      g.fillStyle = 'rgba(232,187,106,0.08)';
      g.fillRect(cx - cw / 2 - 8, spring - 26, cw + 16, 2);
    }

    // hanging chains
    for (const cx of [W * 0.3, W * 0.7]) {
      g.strokeStyle = 'rgba(80,66,104,0.5)';
      g.lineWidth = 2;
      for (let y = 0; y < H * 0.26; y += 12) {
        g.beginPath();
        g.ellipse(cx, y, 3, 6, 0, 0, Math.PI * 2);
        g.stroke();
      }
    }

    // floor
    const floorGrad = g.createLinearGradient(0, horizon, 0, H);
    floorGrad.addColorStop(0, '#110b1c');
    floorGrad.addColorStop(1, '#070410');
    g.fillStyle = floorGrad;
    g.beginPath();
    g.moveTo(0, horizon);
    g.lineTo(W, horizon);
    g.lineTo(W, H);
    g.lineTo(0, H);
    g.closePath();
    g.fill();
    // perspective tiles
    g.strokeStyle = 'rgba(110,88,145,0.1)';
    g.lineWidth = 1;
    const vpX = W / 2;
    const vpY = horizon - H * 0.1;
    for (let i = -8; i <= 8; i++) {
      g.beginPath();
      g.moveTo(vpX + i * (W / 10), H);
      g.lineTo(vpX + i * (W / 34), horizon);
      g.stroke();
    }
    for (let i = 0; i < 7; i++) {
      const t = i / 7;
      const y = horizon + Math.pow(t, 1.7) * (H - horizon);
      g.beginPath();
      g.moveTo(0, y);
      g.lineTo(W, y);
      g.stroke();
    }
    // floor front shadow
    const fshadow = g.createLinearGradient(0, H * 0.72, 0, H);
    fshadow.addColorStop(0, 'rgba(0,0,0,0)');
    fshadow.addColorStop(1, 'rgba(0,0,0,0.55)');
    g.fillStyle = fshadow;
    g.fillRect(0, H * 0.72, W, H * 0.28);

    // torch brackets (static)
    for (const sx of [0.07, 0.93]) {
      const x = W * sx;
      const y = H * 0.36;
      g.fillStyle = '#241a30';
      g.fillRect(x - 3, y + 8, 6, 34);
      g.fillStyle = '#3a2a4a';
      g.fillRect(x - 9, y + 4, 18, 6);
      g.fillStyle = '#161020';
      g.fillRect(x - 9, y + 10, 18, 3);
    }

    // foreground rubble
    g.fillStyle = '#05030a';
    g.beginPath();
    g.moveTo(0, H);
    g.lineTo(0, H * 0.88);
    g.lineTo(W * 0.05, H * 0.9);
    g.lineTo(W * 0.09, H * 0.86);
    g.lineTo(W * 0.14, H * 0.93);
    g.lineTo(W * 0.2, H * 0.9);
    g.lineTo(W * 0.24, H);
    g.closePath();
    g.fill();
    g.beginPath();
    g.moveTo(W, H);
    g.lineTo(W, H * 0.87);
    g.lineTo(W * 0.95, H * 0.9);
    g.lineTo(W * 0.91, H * 0.85);
    g.lineTo(W * 0.86, H * 0.92);
    g.lineTo(W * 0.8, H * 0.9);
    g.lineTo(W * 0.76, H);
    g.closePath();
    g.fill();
  }

  function seedParticles() {
    embers = [];
    const n = Math.min(46, Math.floor(W / 34));
    for (let i = 0; i < n; i++) embers.push(newEmber(true));
    motes = [];
    for (let i = 0; i < 26; i++) {
      motes.push({ x: Math.random() * W, y: Math.random() * H, s: Math.random() * 1.4 + 0.4, a: Math.random() * 0.4 + 0.1, ph: Math.random() * 6 });
    }
  }

  function newEmber(anywhere) {
    return {
      x: Math.random() * W,
      y: anywhere ? Math.random() * H : H + 8,
      v: 6 + Math.random() * 16,
      drift: 4 + Math.random() * 12,
      ph: Math.random() * 6.28,
      s: Math.random() < 0.75 ? 1 : 2,
      a: 0.18 + Math.random() * 0.5,
      warm: Math.random() < 0.7,
    };
  }

  function drawTorch(g, x, y, s, phase) {
    const flick = 0.82 + Math.sin(time * 7.3 + phase) * 0.1 + Math.sin(time * 13.1 + phase) * 0.05;
    const gr = g.createRadialGradient(x, y, 2, x, y, 120 * s);
    gr.addColorStop(0, 'rgba(255,170,70,' + 0.18 * flick + ')');
    gr.addColorStop(0.5, 'rgba(255,120,40,' + 0.05 * flick + ')');
    gr.addColorStop(1, 'rgba(255,120,40,0)');
    g.fillStyle = gr;
    g.fillRect(x - 130 * s, y - 130 * s, 260 * s, 260 * s);
    g.save();
    g.translate(x, y + 2);
    g.scale(s, s);
    g.fillStyle = '#ff9a3c';
    g.beginPath();
    g.moveTo(0, -22 * flick);
    g.quadraticCurveTo(11, -6, 7, 6);
    g.quadraticCurveTo(3, 14, 0, 10);
    g.quadraticCurveTo(-4, 14, -7, 6);
    g.quadraticCurveTo(-10, -4, 0, -22 * flick);
    g.fill();
    g.fillStyle = '#ffd97a';
    g.beginPath();
    g.moveTo(0, -13 * flick);
    g.quadraticCurveTo(6, -3, 4, 5);
    g.quadraticCurveTo(0, 9, -4, 5);
    g.quadraticCurveTo(-6, -3, 0, -13 * flick);
    g.fill();
    g.fillStyle = 'rgba(255,248,210,0.9)';
    g.fillRect(-1, -4, 2, 6);
    g.restore();
  }

  function drawFog(g) {
    for (let i = 0; i < 3; i++) {
      const x = (W * (0.2 + i * 0.3) + Math.sin(time * 0.06 + i * 2) * W * 0.1) % (W + 400);
      const y = H * (0.62 + i * 0.06);
      const r = Math.min(W, H) * (0.34 + i * 0.05);
      const gr = g.createRadialGradient(x, y, 10, x, y, r);
      gr.addColorStop(0, 'rgba(90,60,130,0.05)');
      gr.addColorStop(1, 'rgba(90,60,130,0)');
      g.fillStyle = gr;
      g.fillRect(x - r, y - r, r * 2, r * 2);
    }
  }

  function drawBattleLight(g) {
    const cx = W / 2;
    const cy = H * 0.56;
    const gr = g.createRadialGradient(cx, cy, 20, cx, cy, Math.min(W, H) * 0.5);
    gr.addColorStop(0, 'rgba(120,70,170,0.13)');
    gr.addColorStop(0.5, 'rgba(80,44,120,0.05)');
    gr.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = gr;
    g.fillRect(0, 0, W, H);
    // floor sigil
    g.save();
    g.translate(cx, H * 0.81);
    g.scale(1, 0.36);
    g.rotate(time * 0.12);
    g.strokeStyle = 'rgba(200,150,255,0.1)';
    g.lineWidth = 1.5;
    for (let ring = 0; ring < 2; ring++) {
      g.beginPath();
      g.arc(0, 0, 120 + ring * 46, 0, Math.PI * 2);
      g.stroke();
    }
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      g.beginPath();
      g.moveTo(Math.cos(a) * 120, Math.sin(a) * 120);
      g.lineTo(Math.cos(a) * 166, Math.sin(a) * 166);
      g.stroke();
    }
    g.restore();
  }

  function drawTitleSigil(g) {
    g.save();
    g.translate(W / 2, H * 0.52);
    g.rotate(-time * 0.035);
    g.globalAlpha = 0.5;
    const r = Math.min(W, H) * 0.31;
    g.strokeStyle = 'rgba(232,187,106,0.09)';
    g.lineWidth = 1;
    g.beginPath();
    g.arc(0, 0, r, 0, Math.PI * 2);
    g.stroke();
    g.beginPath();
    g.arc(0, 0, r * 0.82, 0, Math.PI * 2);
    g.stroke();
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      g.beginPath();
      g.moveTo(Math.cos(a) * r * 0.82, Math.sin(a) * r * 0.82);
      g.lineTo(Math.cos(a + 0.25) * r, Math.sin(a + 0.25) * r);
      g.stroke();
    }
    g.restore();
  }

  function draw() {
    if (!staticLayer) return;
    bctx.drawImage(staticLayer, 0, 0, W, H);
    drawFog(bctx);
    if (mode === 'title') drawTitleSigil(bctx);
    if (mode === 'battle') drawBattleLight(bctx);
    for (let i = 0; i < torches.length; i++) drawTorch(bctx, torches[i].x, torches[i].y, torches[i].s, i * 2.3);

    // embers
    for (const e of embers) {
      const a = e.a * (0.6 + 0.4 * Math.sin(time * 2 + e.ph));
      bctx.fillStyle = e.warm ? 'rgba(255,170,80,' + a + ')' : 'rgba(150,180,255,' + a * 0.7 + ')';
      bctx.fillRect(e.x, e.y, e.s, e.s);
    }
    for (const m of motes) {
      bctx.fillStyle = 'rgba(210,190,255,' + m.a * 0.5 + ')';
      bctx.fillRect(m.x, m.y, m.s, m.s);
    }

    if (fctx && mode === 'battle') drawFx();
  }

  function drawFx() {
    fctx.clearRect(0, 0, W, H);
    for (let i = slashes.length - 1; i >= 0; i--) {
      const s = slashes[i];
      const p = (performance.now() - s.start) / s.dur;
      if (p >= 1) { slashes.splice(i, 1); continue; }
      drawSlashFx(s, p);
    }
    for (let i = casts.length - 1; i >= 0; i--) {
      const c = casts[i];
      const p = (performance.now() - c.start) / c.dur;
      if (p >= 1) { casts.splice(i, 1); continue; }
      drawCastFx(c, p);
    }
    for (let i = sparks.length - 1; i >= 0; i--) {
      const sp = sparks[i];
      sp.life -= 0.016;
      if (sp.life <= 0) { sparks.splice(i, 1); continue; }
      sp.x += sp.vx;
      sp.y += sp.vy;
      sp.vy += 0.18;
      const a = Math.max(0, sp.life / sp.max);
      fctx.fillStyle = 'rgba(' + sp.rgb + ',' + a + ')';
      fctx.fillRect(sp.x, sp.y, sp.s, sp.s);
    }
  }

  function drawSlashFx(s, p) {
    const r = s.rect;
    if (!r) return;
    const cx = r.left + r.width / 2;
    const cy = r.top + r.height / 2;
    const w = r.width;
    const h = r.height;
    const ease = 1 - Math.pow(1 - Math.min(1, p * 1.5), 3);
    const alpha = Math.sin(Math.PI * Math.min(1, p * 1.15)) * 0.9;
    const col = s.color || '255,245,220';
    fctx.save();
    fctx.globalCompositeOperation = 'lighter';
    fctx.lineCap = 'round';
    let x1, y1, x2, y2, x3, y3, x4, y4;
    if (s.kind === 'left') {
      x1 = cx + w * 0.52; y1 = cy - h * 0.34;
      x2 = cx - w * 0.52; y2 = cy + h * 0.3;
    } else if (s.kind === 'right') {
      x1 = cx - w * 0.52; y1 = cy - h * 0.34;
      x2 = cx + w * 0.52; y2 = cy + h * 0.3;
    } else if (s.kind === 'chop') {
      x1 = cx; y1 = cy - h * 0.48;
      x2 = cx; y2 = cy + h * 0.42;
    } else if (s.kind === 'sweep') {
      x1 = cx - w * 0.55; y1 = cy + h * 0.02;
      x2 = cx + w * 0.55; y2 = cy - h * 0.03;
    } else {
      // thrust
      x1 = cx - w * 0.45; y1 = cy;
      x2 = cx + w * 0.1; y2 = cy;
    }
    const tipX = x1 + (x2 - x1) * ease;
    const tipY = y1 + (y2 - y1) * ease;
    fctx.shadowColor = s.color || 'rgba(255,220,160,0.9)';
    fctx.shadowBlur = 18;
    fctx.strokeStyle = 'rgba(' + col + ',' + alpha + ')';
    fctx.lineWidth = s.kind === 'thrust' ? 8 : 6;
    fctx.beginPath();
    fctx.moveTo(x1, y1);
    fctx.lineTo(tipX, tipY);
    fctx.stroke();
    fctx.strokeStyle = 'rgba(255,255,255,' + alpha * 0.9 + ')';
    fctx.lineWidth = 2;
    fctx.beginPath();
    fctx.moveTo(x1, y1);
    fctx.lineTo(tipX, tipY);
    fctx.stroke();
    // secondary trail
    fctx.strokeStyle = 'rgba(' + col + ',' + alpha * 0.3 + ')';
    fctx.lineWidth = 14;
    fctx.beginPath();
    fctx.moveTo(x1 - 6, y1 - 10);
    fctx.lineTo(tipX - 4, tipY - 8);
    fctx.stroke();
    if (s.kind === 'thrust') {
      const rad = 16 + 44 * ease;
      fctx.strokeStyle = 'rgba(255,240,200,' + alpha * 0.75 + ')';
      fctx.lineWidth = 2;
      fctx.beginPath();
      fctx.arc(cx + w * 0.18, cy, rad, 0, Math.PI * 2);
      fctx.stroke();
    }
    fctx.restore();
  }

  function drawCastFx(c, p) {
    const r = c.rect;
    if (!r) return;
    const cx = r.left + r.width / 2;
    const cy = r.top + r.height * 0.55;
    const maxR = Math.min(r.width, r.height) * 0.78;
    const ease = 1 - Math.pow(1 - Math.min(1, p * 1.2), 3);
    const alpha = Math.sin(Math.PI * Math.min(1, p * 1.1));
    fctx.save();
    fctx.globalCompositeOperation = 'lighter';
    fctx.shadowColor = c.color;
    fctx.shadowBlur = 22;
    fctx.strokeStyle = c.color;
    fctx.globalAlpha = alpha;
    fctx.lineWidth = 3;
    fctx.beginPath();
    fctx.arc(cx, cy, 12 + maxR * ease, 0, Math.PI * 2);
    fctx.stroke();
    fctx.lineWidth = 1;
    fctx.beginPath();
    fctx.arc(cx, cy, Math.max(1, maxR * ease - 16), 0, Math.PI * 2);
    fctx.stroke();
    fctx.save();
    fctx.translate(cx, cy);
    fctx.rotate(p * 2.2);
    fctx.strokeStyle = c.color;
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      fctx.beginPath();
      fctx.moveTo(Math.cos(a) * maxR * 0.4 * ease, Math.sin(a) * maxR * 0.4 * ease);
      fctx.lineTo(Math.cos(a + 0.3) * maxR * 0.62 * ease, Math.sin(a + 0.3) * maxR * 0.62 * ease);
      fctx.stroke();
    }
    fctx.restore();
    fctx.restore();
  }

  function update(dt) {
    for (const e of embers) {
      e.y -= e.v * dt;
      e.x += Math.sin(time * 0.7 + e.ph) * e.drift * dt;
      if (e.y < -6 || e.x < -10 || e.x > W + 10) {
        Object.assign(e, newEmber(false));
      }
    }
    for (const m of motes) {
      m.y -= 2.2 * dt;
      m.x += Math.sin(time * 0.3 + m.ph) * 2 * dt;
      if (m.y < -2) { m.y = H + 2; m.x = Math.random() * W; }
    }
    for (const sp of sparks) {
      // updated in drawFx
    }
  }

  function frame(ts) {
    raf = requestAnimationFrame(frame);
    if (!last) last = ts;
    const dt = Math.min(0.05, (ts - last) / 1000);
    last = ts;
    if (document.hidden) return;
    if (performance.now() < freezeUntil) return;
    time += dt;
    update(dt);
    draw();
  }

  function freeze(ms) {
    freezeUntil = Math.max(freezeUntil, performance.now() + (ms || 60));
  }

  function setMode(m) {
    mode = m;
    if (fctx) fctx.clearRect(0, 0, W, H);
    slashes = [];
    casts = [];
    sparks = [];
  }

  function getRect(el) {
    if (!el) return { left: W * 0.5 - 100, top: H * 0.3, width: 200, height: 200 };
    const r = el.getBoundingClientRect();
    if (r.width < 4) return { left: W * 0.5 - 100, top: H * 0.3, width: 200, height: 200 };
    return r;
  }

  const SLASH_COLORS = {
    left: '255,248,230',
    right: '255,232,210',
    chop: '255,236,200',
    sweep: '255,242,220',
    thrust: '255,214,170',
  };

  function slash(kind, el) {
    const rect = getRect(el);
    slashes.push({ kind, rect, start: performance.now(), dur: 380, color: SLASH_COLORS[kind] || '255,240,220' });
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    burst(cx, cy, kind === 'thrust' ? '255,210,150' : '255,230,190', 14);
  }

  function cast(color, el) {
    const rect = getRect(el);
    casts.push({ color: color || '#c79bff', rect, start: performance.now(), dur: 760 });
    burst(rect.left + rect.width / 2, rect.top + rect.height / 2, '210,170,255', 18);
  }

  function burst(x, y, rgb, n) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = 1.4 + Math.random() * 4.5;
      sparks.push({
        x, y,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp - 1.2,
        s: Math.random() < 0.3 ? 2 : 1,
        life: 0.5 + Math.random() * 0.5,
        max: 1,
        rgb,
      });
    }
  }

  function init() {
    resize();
    window.addEventListener('resize', () => {
      clearTimeout(init._t);
      init._t = setTimeout(resize, 120);
    });
    if (!raf) raf = requestAnimationFrame(frame);
  }

  return { init, setMode, slash, cast, burst, freeze, get mode() { return mode; } };
})();
