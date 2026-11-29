// Shared pieces for the stand-in animations (assets/anim-*.html).
// A 320x180 low-res scene is drawn with plain canvas shapes (red channel = brightness), then shown as
// G2-green LED dots at 6 px pitch on a 1920x1080 canvas. The glasses view is a DOM panel that uses the
// 576x288 screen-spec geometry. Every animation defines window.DURATION and window.render(t).
(function () {
  const D = {};
  D.clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
  D.lerp = (a, b, k) => a + (b - a) * k;
  D.ease = (k) => { k = D.clamp(k); return k < .5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2; };
  D.back = (k) => { k = D.clamp(k); const c = 1.6; return 1 + (c + 1) * Math.pow(k - 1, 3) + c * Math.pow(k - 1, 2); };
  D.seg = (t, a, b) => D.ease((t - a) / (b - a));     // eased 0..1 between times a and b
  D.TWINKLE = ['·', '+', '*', '★', '*', '+'];

  const GW = 320, GH = 180, P = 6;
  let g, out, grid;
  const shades = Array.from({ length: 16 }, (_, i) => `rgb(${Math.round(60 * i / 15)},${Math.round(250 * i / 15)},${Math.round(68 * i / 15)})`);

  D.setup = function (stage) {
    const cv = document.createElement('canvas'); cv.width = 1920; cv.height = 1080;
    cv.style.cssText = 'position:absolute;left:0;top:0';
    stage.prepend(cv); out = cv.getContext('2d');
    const lo = document.createElement('canvas'); lo.width = GW; lo.height = GH; g = lo.getContext('2d');
    grid = document.createElement('canvas'); grid.width = 1920; grid.height = 1080;
    const q = grid.getContext('2d'); q.fillStyle = '#0d170e';
    for (let y = 0; y < GH; y++) for (let x = 0; x < GW; x++) { q.beginPath(); q.arc(x * P + 3, y * P + 3, 1.1, 0, 7); q.fill(); }
    D.g = g;
  };
  D.clear = () => { g.fillStyle = '#000'; g.fillRect(0, 0, GW, GH); };
  D.present = function () {
    out.fillStyle = '#040704'; out.fillRect(0, 0, 1920, 1080); out.drawImage(grid, 0, 0);
    const d = g.getImageData(0, 0, GW, GH).data;
    for (let y = 0; y < GH; y++) for (let x = 0; x < GW; x++) {
      const v = d[(y * GW + x) * 4] / 255; if (v < 0.04) continue;
      out.fillStyle = shades[Math.max(1, Math.round(v * 15))];
      out.beginPath(); out.arc(x * P + 3, y * P + 3, 1.2 + 1.15 * Math.min(1, v * 1.2), 0, 7); out.fill();
    }
  };
  const ink = (v) => { const c = Math.round(255 * D.clamp(v)); return `rgb(${c},${c},${c})`; };
  D.line = (x1, y1, x2, y2, w, v) => { g.strokeStyle = ink(v); g.lineWidth = w; g.lineCap = 'round'; g.beginPath(); g.moveTo(x1, y1); g.lineTo(x2, y2); g.stroke(); };
  D.rect = (x, y, w, h, v, r = 2) => { g.fillStyle = ink(v); g.beginPath(); g.roundRect(x, y, w, h, r); g.fill(); };
  D.frame = (x, y, w, h, v, lw = 1, r = 2) => { g.strokeStyle = ink(v); g.lineWidth = lw; g.beginPath(); g.roundRect(x, y, w, h, r); g.stroke(); };
  D.disc = (x, y, r, v) => { g.fillStyle = ink(v); g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); };
  D.star = function (x, y, sym, v) {
    g.fillStyle = ink(v);
    const px = (a, b) => g.fillRect(Math.round(x + a), Math.round(y + b), 1, 1);
    const S = { '·': [[0, 0]], '+': [[0,0],[1,0],[-1,0],[0,1],[0,-1]], '*': [[0,0],[1,1],[-1,-1],[1,-1],[-1,1],[0,1],[0,-1]],
      '★': [[0,-3],[0,-2],[-1,-1],[0,-1],[1,-1],[-3,0],[-2,0],[-1,0],[0,0],[1,0],[2,0],[3,0],[-1,1],[0,1],[1,1],[-2,2],[2,2],[-2,3],[2,3]] };
    (S[sym] || S['·']).forEach(p => px(...p));
  };
  D.burst = function (cx, cy, t, t0, spread = 1) {       // stars around a point, symbols change every 250 ms
    if (t < t0) return;
    const f = Math.floor((t - t0) / 0.25);
    const pts = [[-34,-26],[30,-30],[-46,4],[44,-4],[-22,-44],[18,-48],[52,22],[-50,30],[0,-58],[60,-30]];
    pts.forEach(([dx, dy], i) => D.star(cx + dx * spread, cy + dy * spread, D.TWINKLE[(f + i) % 6], (i + f) % 3 === 0 ? 1 : 0.7));
  };

  // ---- scenery ----
  D.floor = (y = 147) => D.line(10, y, 310, y, 1, 0.16);
  D.sofa = function (x = 40, w = 230) {
    D.rect(x, 82, w, 32, 0.20, 6); D.rect(x, 112, w, 10, 0.34, 3); D.rect(x + 4, 122, w - 8, 16, 0.26, 2);
    D.rect(x - 12, 96, 18, 42, 0.40, 5); D.rect(x + w - 6, 96, 18, 42, 0.40, 5);
    D.rect(x + 12, 138, 6, 8, 0.3, 1); D.rect(x + w - 18, 138, 6, 8, 0.3, 1);
  };
  D.suitcase = function (x, y, open = 0, v = 0.42) {   // y = bottom; open 0..1 lifts the lid
    D.rect(x, y - 27, 24, 27, v, 3);
    if (open <= 0) { D.line(x + 7, y - 27, x + 7, y - 32, 1.4, v); D.line(x + 17, y - 27, x + 17, y - 32, 1.4, v); D.line(x + 7, y - 32, x + 17, y - 32, 1.4, v); }
  };
  D.caseOpen = function (x, y, k, items = 0) {          // lying-flat suitcase, lid opening by k
    D.rect(x, y - 9, 40, 9, 0.45, 2);
    if (items) for (let i = 0; i < items; i++) D.rect(x + 3 + i * 9, y - 12, 8, 4, 0.8, 1);
    // the lid: a thin filled shell hinged at the back edge, opening by k
    g.save(); g.translate(x + 40, y - 9); g.rotate(Math.PI + Math.PI * 0.62 * k);
    D.rect(0, -4, 40, 4, 0.5, 1); D.line(2, -1, 38, -1, 1, 0.25); g.restore();
  };

  // ---- the person (side view) ----
  // pose: {hip:{x,y}, torso: angle (rad, PI/2 = up, PI = pointing left), thigh: angle, shin: angle,
  //        hand: {x,y} (or null = hanging), hand2, face: +1 looks right / -1 left / 0 up (lying), phone: 0..1 glow, bob}
  D.person = function (p, t = 0) {
    const L = D.lerp, H = p.hip;
    const torso = 34, sh = { x: H.x + torso * Math.cos(p.torso), y: H.y - torso * Math.sin(p.torso) };
    const head = { x: sh.x + 10 * Math.cos(p.torso), y: sh.y - 10 * Math.sin(p.torso) };
    const knee = { x: H.x + 28 * Math.cos(p.thigh), y: H.y - 28 * Math.sin(p.thigh) };
    const foot = { x: knee.x + 30 * Math.cos(p.shin), y: knee.y - 30 * Math.sin(p.shin) };
    const legs = (k, f, v) => { D.line(H.x, H.y, k.x, k.y, 9, v); D.line(k.x, k.y, f.x, f.y, 8, v); };
    if (p.thigh2 !== undefined) {                 // far leg (walking)
      const k2 = { x: H.x + 28 * Math.cos(p.thigh2), y: H.y - 28 * Math.sin(p.thigh2) };
      legs(k2, { x: k2.x + 30 * Math.cos(p.shin2), y: k2.y - 30 * Math.sin(p.shin2) }, 0.55);
    }
    legs(knee, foot, 0.82);
    const arm = (hand, v) => {               // two-bone arm (15 + 15), elbow bends down; never stretches
      let hh = hand || { x: sh.x + 2, y: sh.y + 29 };
      let dx = hh.x - sh.x, dy = hh.y - sh.y, d = Math.hypot(dx, dy) || 1;
      if (d > 29.5) { hh = { x: sh.x + dx / d * 29.5, y: sh.y + dy / d * 29.5 }; dx = hh.x - sh.x; dy = hh.y - sh.y; d = 29.5; }
      const base = Math.atan2(dy, dx), a = Math.acos(D.clamp(d / 30, -1, 1));
      const e1 = { x: sh.x + 15 * Math.cos(base + a), y: sh.y + 15 * Math.sin(base + a) };
      const e2 = { x: sh.x + 15 * Math.cos(base - a), y: sh.y + 15 * Math.sin(base - a) };
      const el = e1.y >= e2.y ? e1 : e2;
      D.line(sh.x, sh.y, el.x, el.y, 5, v); D.line(el.x, el.y, hh.x, hh.y, 5, v);
      return hh;
    };
    if (p.hand2 !== undefined) arm(p.hand2, 0.55);
    D.line(H.x, H.y, sh.x, sh.y, 12, 0.92);
    D.disc(head.x, head.y, 8.5, 1.0);
    // glasses on the face
    const fdx = p.face === 0 ? Math.cos(p.torso - Math.PI / 2) : p.face, fdy = p.face === 0 ? -Math.sin(p.torso - Math.PI / 2) : 0;
    const ex = head.x + fdx * 6, ey = head.y + fdy * 6 - (p.face ? 1 : 0);
    D.disc(ex, ey, 2.6, 0.15); D.disc(ex, ey, 1.4, 1.0);
    D.line(ex, ey, head.x - fdx * 2, head.y - fdy * 2, 1.2, 0.15);
    const hand = arm(p.hand, 0.78);
    if (p.phone && p.hand) {                       // phone in the near hand
      D.rect(hand.x - 2, hand.y - 6, 5, 9, 0.5, 1);
      if (p.phone > 0.05) for (let i = 0; i < 2; i++) D.rect(hand.x - 1, hand.y - 5 + ((t * 8 + i * 4) % 7), 3, 1, 0.95 * p.phone, 0);
    }
    return { head, sh, hand, foot };
  };
  // ready-made poses
  D.lying = (hipX = 150, hipY = 117) => ({ hip: { x: hipX, y: hipY }, torso: Math.PI, thigh: 0, shin: 0, face: 0,
    hand: { x: hipX - 34 + 2, y: hipY - 19 }, phone: 1 });
  D.sitting = (hipX, hipY = 114) => ({ hip: { x: hipX, y: hipY }, torso: Math.PI / 2, thigh: 0, shin: -Math.PI / 2 + 0.12, face: 1 });
  D.standing = (x, y = 147) => ({ hip: { x, y: y - 58 }, torso: Math.PI / 2, thigh: -Math.PI / 2, shin: -Math.PI / 2, face: 1 });
  // walk cycle at x. phase should follow distance walked (about 20 dots per step) so the feet don't slide;
  // amp 0..1 lets the legs settle into standing.
  D.walking = function (x, phase, amp = 1, y = 147) {
    const s = Math.sin(phase) * amp, s2 = -s;
    const p = D.standing(x, y);
    p.hip.y -= Math.abs(Math.cos(phase)) * 1.2 * amp;
    p.thigh = -Math.PI / 2 + 0.28 * s; p.shin = p.thigh - 0.25 * Math.max(0, -s);
    p.thigh2 = -Math.PI / 2 + 0.28 * s2; p.shin2 = p.thigh2 - 0.25 * Math.max(0, -s2);
    const shy = p.hip.y - 34;
    p.hand = { x: x - 9 * s, y: shy + 28 }; p.hand2 = { x: x - 9 * s2, y: shy + 28 };
    return p;
  };

  // ---- input cues drawn in the dot scene ----
  D.tapRing = function (x, y, t, t0) {          // ring tap: a bright flash on the finger and two expanding rings
    const k = (t - t0) / 0.6; if (k < 0 || k > 1) return;
    if (k < 0.25) D.disc(x, y, 2.2, 1);
    for (const o of [0, 0.25]) { const q = k - o; if (q < 0) continue;
      g.strokeStyle = ink(1 - q); g.lineWidth = 1.4; g.beginPath(); g.arc(x, y, 3 + 14 * q, 0, 7); g.stroke(); }
  };
  D.pressTemple = function (head, t, t0, dur) {  // long press: a ring filling around the temple
    const k = (t - t0) / dur; if (k < 0 || k > 1.6) return;
    for (let i = 0; i < 12; i++) if (i / 12 < Math.min(1, k)) D.star(head.x + 13 * Math.cos(i / 12 * 6.283 - 1.57), head.y + 13 * Math.sin(i / 12 * 6.283 - 1.57), '·', 0.8);
  };

  // ---- the glasses view (DOM, 576x288 spec geometry) ----
  D.hudCSS = `.hudwrap{position:absolute;width:756px;transform-origin:0 0}
   .hudlabel{font-size:30px;color:#d8f5d9;margin-bottom:14px;font-family:"Helvetica Neue",Arial,sans-serif}
   .hud{position:relative;width:576px;height:288px;background:#000;color:#3CFA44;font-family:"Noto Sans",system-ui,sans-serif;font-size:21px;line-height:27px;overflow:hidden;transform:scale(1.3125);transform-origin:0 0;outline:2px solid #2a5a2c;outline-offset:3px}
   .hud .c{position:absolute;box-sizing:border-box;margin:0;white-space:pre}
   .bubble{position:absolute;padding:14px 26px 12px;border:3px solid #3CFA44;border-radius:36px;background:#0b140b;font-family:"Helvetica Neue",Arial,sans-serif;font-size:40px;font-weight:700;color:#eaffea;white-space:nowrap;transform-origin:20% 100%}
   .bubble::after{content:"";position:absolute;width:20px;height:20px;background:#0b140b;border-right:3px solid #3CFA44;border-bottom:3px solid #3CFA44;bottom:-13px;left:40px;transform:rotate(45deg)}
   .tag{position:absolute;left:28px;top:24px;font-size:21px;color:#cfe9d0;background:rgba(0,0,0,.45);padding:6px 10px;border-radius:4px;font-family:"Helvetica Neue",Arial,sans-serif}
   .note{position:absolute;font-family:"Helvetica Neue",Arial,sans-serif;font-size:28px;color:#cfe9d0}`;
  D.hudPanel = function (stage, x = 1112, y = 96, label = 'On the glasses') {
    const w = document.createElement('div'); w.className = 'hudwrap'; w.style.left = x + 'px'; w.style.top = y + 'px';
    w.innerHTML = `<div class="hudlabel">${label}</div><div class="hud"></div>`;
    stage.appendChild(w);
    const el = w.querySelector('.hud');
    return { wrap: w, set(html) { if (el.__last !== html) { el.innerHTML = html; el.__last = html; } } };
  };
  const C = (x, y, txt, extra = '') => `<p class="c" style="left:${x}px;top:${y}px;${extra}">${txt}</p>`;
  const bar = (n) => '■'.repeat(n) + '□'.repeat(5 - n);
  // icons as in the screen spec (16x16 dot art; the app sends them as image containers)
  const G = '#3CFA44';
  const svg = (x, y, w, h, vb, body, op = 1) => `<svg style="position:absolute;left:${x}px;top:${y}px;width:${w}px;height:${h}px;opacity:${op};shape-rendering:crispEdges" viewBox="${vb}">${body}</svg>`;
  const MIC = `<g fill="${G}"><rect x="6" y="1" width="4" height="8"/><rect x="4" y="6" width="1" height="3"/><rect x="11" y="6" width="1" height="3"/><rect x="5" y="9" width="1" height="1"/><rect x="10" y="9" width="1" height="1"/><rect x="6" y="10" width="4" height="1"/><rect x="7" y="11" width="2" height="2"/><rect x="5" y="13" width="6" height="1"/></g>`;
  const WAVES = (on) => on ? `<g fill="${G}" opacity="0.5"><rect x="2" y="4" width="1" height="4"/><rect x="0" y="3" width="1" height="6"/><rect x="13" y="4" width="1" height="4"/><rect x="15" y="3" width="1" height="6"/></g>` : '';
  const GLASS = (flip) => `<g fill="${G}"><rect x="3" y="1" width="10" height="1"/><rect x="3" y="14" width="10" height="1"/><rect x="4" y="2" width="1" height="2"/><rect x="11" y="2" width="1" height="2"/><rect x="5" y="4" width="1" height="1"/><rect x="10" y="4" width="1" height="1"/><rect x="6" y="5" width="1" height="1"/><rect x="9" y="5" width="1" height="1"/><rect x="7" y="6" width="2" height="4"/><rect x="6" y="10" width="1" height="1"/><rect x="9" y="10" width="1" height="1"/><rect x="5" y="11" width="1" height="1"/><rect x="10" y="11" width="1" height="1"/><rect x="4" y="12" width="1" height="2"/><rect x="11" y="12" width="1" height="2"/></g><g fill="${G}" opacity="0.55">${flip ? '<rect x="6" y="12" width="4" height="1"/><rect x="5" y="13" width="6" height="1"/>' : '<rect x="5" y="2" width="6" height="1"/><rect x="6" y="3" width="4" height="1"/>'}</g>`;
  const SITUP = (f) => `<g fill="${G}" opacity="0.45"><rect x="1" y="8" width="3" height="3"/><rect x="4" y="9" width="11" height="2"/></g><g fill="${G}" opacity="0.6"><rect x="16" y="7" width="1" height="1"/><rect x="17" y="8" width="1" height="1"/><rect x="16" y="9" width="1" height="1"/></g><g fill="${G}" opacity="${f ? 1 : 0.7}"><rect x="20" y="1" width="3" height="3"/><rect x="21" y="4" width="2" height="6"/><rect x="21" y="10" width="9" height="2"/></g>`;
  const head = (title, done, n) => C(16, 12, title, 'opacity:.42') + (n ? C(392, 12, `${bar(done)}  ${n}/5`, 'opacity:.6') : '');
  const hint = (h) => C(16, 249, h, 'opacity:.42');       // the app draws every hint at the same brightness
  const blink = (t, rate = 2) => Math.floor(t * rate) % 2 === 0;   // 2-frame icons, about 0.5 s per frame
  // digits for the countdown: 6x8 dot art shown as a 90x120 image (app/src/ui/icons/art.ts)
  const DIGITS = { 3: [[0,0,6,1],[5,1,1,2],[1,3,5,1],[5,4,1,3],[0,7,6,1]], 2: [[0,0,6,1],[5,1,1,2],[0,3,6,1],[0,4,1,3],[0,7,6,1]], 1: [[1,1,2,1],[3,0,2,7],[1,7,6,1]] };
  const digit = (n) => `<g fill="${G}">${DIGITS[n].map(([x, y, w, h]) => `<rect x="${x}" y="${y}" width="${w}" height="${h}"/>`).join('')}</g>`;
  // star twinkle, as app/src/ui/twinkle.ts: fixed positions, symbols step · + * ★ * + every 250 ms, then hold
  const RING = [[2,150,0],[2,400,2],[3,260,1],[4,90,3],[4,470,1],[5,60,2],[5,500,0],[6,120,1],[6,430,3],[7,300,2],[8,180,0],[8,380,1]];
  const FULL = []; for (let r = 0; r < 10; r++) { const xs = r === 5 ? [20, 520] : [20,110,200,290,380,470,540].map(x => x + ((r * 37) % 45)); xs.forEach((x, i) => FULL.push([r, Math.min(x, 545), (r + i) % 3])); }
  const sym = (frame, phase, full) => { const f = Math.min(frame, 5); return full ? D.TWINKLE[(f + phase) % 6] : D.TWINKLE[Math.min(5, Math.max(0, f - (phase % 2)))]; };
  const twinkle = (label, t, t0, full) => {
    const f = Math.max(0, Math.floor((t - t0) / 0.25));
    return (full ? FULL : RING).map(([r, x, ph]) => C(x, r * 27, sym(f, ph, full))).join('') + C(0, 135, label, 'width:576px;text-align:center');
  };
  const layer = (html, op) => `<div style="position:absolute;inset:0;opacity:${op}">${html}</div>`;
  D.screen = {
    idle: () => C(16, 12, 'YOISHO', 'opacity:.42') + svg(264, 104, 48, 48, '0 0 16 16', MIC, .6) + hint('hold: talk     double-tap: exit'),
    listening: (txt, t, sending = false) => C(16, 12, 'YOISHO', 'opacity:.42') + svg(16, 86, 64, 64, '0 0 16 16', MIC + WAVES(!sending && blink(t))) +
      C(100, 104, txt || ' ', 'width:460px;white-space:pre-wrap') + hint(sending ? 'sending...' : 'tap: send     ↓ cancel'),
    thinking: (title, t) => head(title) + svg(256, 84, 64, 64, '0 0 16 16', GLASS(blink(t))) + C(266, 158, '·  ·  ·', 'opacity:.6') + hint('double-tap: exit'),
    sitUp: (title, t, sub = 'Just sit up. It counts by itself.\nwhy: so tomorrow morning is calm') => head(title, 0, 1) + svg(16, 66, 136, 64, '0 0 34 16', SITUP(blink(t))) +
      C(168, 58, 'Sit up', 'width:392px;height:79px;padding:24px 14px 0;border:2px solid #3CFA44;border-radius:6px') + C(16, 148, sub, 'opacity:.6') +
      hint('(in 2s)     ↓ skip     double-tap: exit'),
    count: (title, n) => head(title, 0, 1) + svg(243, 50, 90, 120, '0 0 6 8', digit(n)) + C(238, 186, 'get ready', 'opacity:.6') + hint('↓ skip     double-tap: exit'),
    sitUpGo: (title) => head(title, 0, 1) + C(136, 66, '★          *          ★\n      +          ★\n  *       SIT UP!       *\n★          *          +\n      +          ★') + hint('↓ skip     double-tap: exit'),
    step: (title, n, text, sub = '', done = n - 1) => head(title, done, n) +
      C(16, 58, text, 'width:544px;height:79px;padding:24px 14px 0;border:2px solid #3CFA44;border-radius:6px') +
      (sub ? C(16, 148, sub, 'opacity:.6') : '') + hint('tap: done     ↓ smaller     ↑ undo'),
    // DONE! / NICE YOISHO!: one full-screen star field (no header). After hold s, cross-fade to next in 4 steps of 166 ms.
    celebrate: (label, t, t0, next = '', hold = 1.2, full = false) => {
      const stars = twinkle(label, t, t0, full);
      if (!next || t < t0 + hold) return stars;
      const k = Math.min(4, Math.floor((t - t0 - hold) / 0.166) + 1) / 4;
      return k >= 1 ? next : layer(stars, 1 - k) + layer(next, k);
    },
    text: (title, done, lines, foot) => head(title, done, done) + C(16, 58, lines) + hint(foot),
  };
  D.bubble = function (stage, text) {
    const b = document.createElement('div'); b.className = 'bubble'; b.textContent = text; stage.appendChild(b);
    return {
      at(x, y, t, t0, dur) {
        const k = (t - t0) / 0.3, on = t >= t0 && t < t0 + dur;
        b.style.opacity = on ? D.clamp(k) * (1 - D.clamp((t - t0 - dur + 0.3) / 0.3)) : 0;
        b.style.left = x + 'px'; b.style.top = y + 'px'; b.style.transform = `scale(${on ? D.back(k) : 0})`;
      }, el: b,
    };
  };
  D.boot = function () {
    const st = document.createElement('style'); st.textContent = D.hudCSS; document.head.appendChild(st);
    const stage = document.getElementById('stage'); D.setup(stage);
    const tag = document.createElement('div'); tag.className = 'tag'; tag.textContent = 'Animated reenactment · glasses screens recreated from the app'; stage.appendChild(tag);
    D.tag = tag;
    return stage;
  };
  D.loop = function () {
    window.render(0);
    if (!window.__driven) { const s = performance.now(); (function lp() { window.render(((performance.now() - s) / 1000) % window.DURATION); requestAnimationFrame(lp); })(); }
  };
  D.P = P;
  window.DOT = D;
})();
