// Shared pieces for the stand-in animations (assets/anim-*.html).
// The room is a flat colour illustration on a 1920x1080 canvas, in scene units of 6 px (a 320x180 grid).
// The glasses view is a DOM panel with the 576x288 screen-spec geometry, framed as a lens: only it uses
// the G2 green. Every animation defines window.DURATION and window.render(t).
(function () {
  const D = {};
  D.clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
  D.lerp = (a, b, k) => a + (b - a) * k;
  D.ease = (k) => { k = D.clamp(k); return k < .5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2; };
  D.back = (k) => { k = D.clamp(k); const c = 1.6; return 1 + (c + 1) * Math.pow(k - 1, 3) + c * Math.pow(k - 1, 2); };
  D.seg = (t, a, b) => D.ease((t - a) / (b - a));     // eased 0..1 between times a and b
  D.TWINKLE = ['·', '+', '*', '★', '*', '+'];

  // The real world is drawn as a flat, full-colour illustration (1920x1080 canvas, scene units of 6 px
  // so the old 320x180 scene coordinates still work). Only the glasses view (the DOM panel below) uses
  // the G2 look, inside a drawn lens, so viewers can tell the room from what the glasses show.
  const GW = 320, GH = 180, P = 6;
  let g, out;
  D.COL = {
    wallTop: '#EEF2F7', wallBot: '#E2E8F0', floor: '#D9D0C1', floorEdge: '#C7BCAA',
    skin: '#F0C29E', hair: '#3A2A25', shirt: '#2E9C92', shirtFar: '#247C74', pants: '#33405C', pantsFar: '#26304A',
    frame: '#1E2530', lens: '#CFE6FF', phone: '#262B35', screen: '#F7F9FC', glow: '#9ED3FF',
    sofa: '#7F99C4', sofaDark: '#6683B2', sofaSeat: '#8EA8D0', sofaLeg: '#3A3F4B',
    case: '#E98A43', caseDark: '#C96E2C', caseHandle: '#8A4A1F', accent: '#F2A93B', ring: '#B9C1CC', shadow: 'rgba(40,50,70,.16)',
  };
  const K = D.COL;
  D.setup = function (stage) {
    const cv = document.createElement('canvas'); cv.width = 1920; cv.height = 1080;
    cv.style.cssText = 'position:absolute;left:0;top:0';
    stage.prepend(cv); out = g = cv.getContext('2d');
    D.g = g;
  };
  // camera: zoom z around the scene point (cx, cy), which stays where it is on screen
  D.cam = { z: 1, cx: 160, cy: 90 };
  D.sx = (x) => D.cam.cx * P + (x - D.cam.cx) * P * D.cam.z;   // scene -> screen px (for DOM labels)
  D.sy = (y) => D.cam.cy * P + (y - D.cam.cy) * P * D.cam.z;
  D.clear = () => {
    const M = P * D.cam.z;
    g.setTransform(M, 0, 0, M, D.cam.cx * P - D.cam.cx * M, D.cam.cy * P - D.cam.cy * M);
    const gr = g.createLinearGradient(0, 0, 0, 147); gr.addColorStop(0, K.wallTop); gr.addColorStop(1, K.wallBot);
    g.fillStyle = gr; g.fillRect(-400, -300, 1200, 447);
    g.fillStyle = K.floor; g.fillRect(-400, 147, 1200, 300);
    g.fillStyle = K.floorEdge; g.fillRect(-400, 146.3, 1200, 1.4);
  };
  // Focus, one place at a time: push in on the hand around each tap/swipe (taps: [{at, x, y}] in scene
  // units), and enlarge the glasses view over a dimmed room while it shows the result (big: [[from, to]]).
  D.fx = function (t, o = {}) {
    let z = 1, c = null, best = 0;
    for (const a of o.taps || []) {
      const k = D.ease((t - (a.at - 0.6)) / 0.45) * (1 - D.ease((t - (a.at + 0.3)) / 0.45));
      if (k > best) { best = k; c = a; }
    }
    if (c) z = 1 + (o.zoom || 0.3) * best;
    D.cam = { z, cx: c ? c.x : 160, cy: c ? c.y : 90 };
    let b = 0;
    for (const [a, e] of o.big || []) b = Math.max(b, D.ease((t - a) / 0.35) * (1 - D.ease((t - (e - 0.35)) / 0.35)));
    if (D._hud) {
      const T = o.bigTo || { x: 960, y: 560, s: 1.5 }, W = 804, H = 472, X = D._hud.x, Y = D._hud.y;
      const s = 1 + (T.s - 1) * b, tx = (T.x - W * T.s / 2 - X) * b, ty = (T.y - H * T.s / 2 - Y) * b;
      D._hud.wrap.style.transform = `translate(${tx}px, ${ty}px) scale(${s})`;
      D._hud.dim.style.opacity = 0.55 * b;
    }
    return b;
  };
  D.present = () => {};
  // v: a number 0..1 (how strongly an object stands out: 0 = faint, 1 = dark ink) or a colour string
  const ramp = (v) => { const k = Math.pow(D.clamp(v), 0.85), a = [214, 221, 231], b = [36, 48, 70];
    return `rgb(${a.map((c, i) => Math.round(c + (b[i] - c) * k)).join(',')})`; };
  const ink = (v) => typeof v === 'string' ? v : ramp(v);
  D.line = (x1, y1, x2, y2, w, v) => { g.strokeStyle = ink(v); g.lineWidth = w; g.lineCap = 'round'; g.beginPath(); g.moveTo(x1, y1); g.lineTo(x2, y2); g.stroke(); };
  D.rect = (x, y, w, h, v, r = 2) => { g.fillStyle = ink(v); g.beginPath(); g.roundRect(x, y, w, h, r); g.fill(); };
  D.frame = (x, y, w, h, v, lw = 1, r = 2) => { g.strokeStyle = ink(v); g.lineWidth = lw; g.beginPath(); g.roundRect(x, y, w, h, r); g.stroke(); };
  D.disc = (x, y, r, v) => { g.fillStyle = ink(v); g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); };
  D.shadow = (x, y, w) => { g.fillStyle = K.shadow; g.beginPath(); g.ellipse(x, y, w / 2, 1.8, 0, 0, 7); g.fill(); };
  D.ring = (x, y) => { D.disc(x, y, 1.7, K.frame); D.disc(x, y, 1.1, K.ring); };   // the R1 ring on a finger
  D.star = function (x, y, sym, v) {              // effect sparkles in the room (gold)
    g.save(); g.globalAlpha = D.clamp(v); g.fillStyle = g.strokeStyle = K.accent; g.lineWidth = 0.7; g.lineCap = 'round';
    if (sym === '★') { g.beginPath(); for (let i = 0; i < 10; i++) { const r = i % 2 ? 1.5 : 3.6, a = -Math.PI / 2 + i * Math.PI / 5; g.lineTo(x + r * Math.cos(a), y + r * Math.sin(a)); } g.closePath(); g.fill(); }
    else if (sym === '+') { g.beginPath(); g.moveTo(x - 1.8, y); g.lineTo(x + 1.8, y); g.moveTo(x, y - 1.8); g.lineTo(x, y + 1.8); g.stroke(); }
    else if (sym === '*') { g.beginPath(); for (let i = 0; i < 3; i++) { const a = i * Math.PI / 3; g.moveTo(x - 1.9 * Math.cos(a), y - 1.9 * Math.sin(a)); g.lineTo(x + 1.9 * Math.cos(a), y + 1.9 * Math.sin(a)); } g.stroke(); }
    else { g.beginPath(); g.arc(x, y, 0.9, 0, 7); g.fill(); }
    g.restore();
  };
  D.burst = function (cx, cy, t, t0, spread = 1) {       // sparkles around a point, symbols change every 250 ms
    if (t < t0) return;
    const f = Math.floor((t - t0) / 0.25);
    const pts = [[-34,-26],[30,-30],[-46,4],[44,-4],[-22,-44],[18,-48],[52,22],[-50,30],[0,-58],[60,-30]];
    pts.forEach(([dx, dy], i) => D.star(cx + dx * spread, cy + dy * spread, D.TWINKLE[(f + i) % 6], (i + f) % 3 === 0 ? 1 : 0.75));
  };

  // ---- scenery ----
  D.floor = () => {};
  D.sofa = function (x = 40, w = 230) {
    D.shadow(x + w / 2, 147, w + 26);
    D.rect(x, 82, w, 32, K.sofaDark, 6); D.rect(x + 2, 84, w - 4, 6, 'rgba(255,255,255,.12)', 4);
    D.rect(x, 112, w, 10, K.sofaSeat, 3); D.rect(x + 4, 122, w - 8, 16, K.sofa, 2);
    D.rect(x - 12, 96, 18, 42, K.sofa, 5); D.rect(x + w - 6, 96, 18, 42, K.sofa, 5);
    D.rect(x - 12, 96, 18, 5, 'rgba(255,255,255,.18)', 4); D.rect(x + w - 6, 96, 18, 5, 'rgba(255,255,255,.18)', 4);
    D.rect(x + 12, 138, 6, 8, K.sofaLeg, 1); D.rect(x + w - 18, 138, 6, 8, K.sofaLeg, 1);
  };
  D.suitcase = function (x, y, open = 0) {   // y = bottom
    if (y >= 146) D.shadow(x + 12, y, 30);
    D.rect(x, y - 27, 24, 27, K.case, 3); D.rect(x, y - 27, 24, 4, 'rgba(255,255,255,.2)', 3);
    D.line(x + 8, y - 24, x + 8, y - 3, 1, K.caseDark); D.line(x + 16, y - 24, x + 16, y - 3, 1, K.caseDark);
    if (open <= 0) { D.line(x + 7, y - 27, x + 7, y - 32, 1.4, K.caseHandle); D.line(x + 17, y - 27, x + 17, y - 32, 1.4, K.caseHandle); D.line(x + 7, y - 32, x + 17, y - 32, 1.4, K.caseHandle); }
  };
  D.caseOpen = function (x, y, k, items = 0) {          // lying-flat suitcase, lid opening by k
    D.shadow(x + 20, y, 48);
    D.rect(x, y - 9, 40, 9, K.case, 2); D.rect(x + 2, y - 9, 36, 3, K.caseDark, 1);
    const SH = ['#5DA6E8', '#F2D06B', '#E86A7A'];
    if (items) for (let i = 0; i < items; i++) D.rect(x + 3 + i * 9, y - 12, 8, 4, SH[i % 3], 1);
    g.save(); g.translate(x + 40, y - 9); g.rotate(Math.PI + Math.PI * 0.62 * k);
    D.rect(0, -4, 40, 4, K.case, 1); D.line(2, -1, 38, -1, 1, K.caseDark); g.restore();
  };

  // ---- the person (side view) ----
  // pose: {hip:{x,y}, torso: angle (rad, PI/2 = up, PI = pointing left), thigh: angle, shin: angle,
  //        hand: {x,y} (or null = hanging), hand2, face: +1 looks right / -1 left / 0 up (lying), phone: 0..1 glow, bob}
  D.person = function (p, t = 0) {
    const H = p.hip;
    const torso = 34, sh = { x: H.x + torso * Math.cos(p.torso), y: H.y - torso * Math.sin(p.torso) };
    const head = { x: sh.x + 10 * Math.cos(p.torso), y: sh.y - 10 * Math.sin(p.torso) };
    const knee = { x: H.x + 28 * Math.cos(p.thigh), y: H.y - 28 * Math.sin(p.thigh) };
    const foot = { x: knee.x + 30 * Math.cos(p.shin), y: knee.y - 30 * Math.sin(p.shin) };
    if (foot.y > 140 && p.torso > 1.2 && p.torso < 1.95) D.shadow(H.x, 147, 26);
    const legs = (k, f, c) => { D.line(H.x, H.y, k.x, k.y, 9, c); D.line(k.x, k.y, f.x, f.y, 8, c); D.disc(f.x + 2, f.y, 3.2, K.frame); };
    if (p.thigh2 !== undefined) {                 // far leg (walking)
      const k2 = { x: H.x + 28 * Math.cos(p.thigh2), y: H.y - 28 * Math.sin(p.thigh2) };
      legs(k2, { x: k2.x + 30 * Math.cos(p.shin2), y: k2.y - 30 * Math.sin(p.shin2) }, K.pantsFar);
    }
    legs(knee, foot, K.pants);
    const arm = (hand, sleeve) => {          // two-bone arm (15 + 15), elbow bends down; never stretches
      let hh = hand || { x: sh.x + 2, y: sh.y + 29 };
      let dx = hh.x - sh.x, dy = hh.y - sh.y, d = Math.hypot(dx, dy) || 1;
      if (d > 29.5) { hh = { x: sh.x + dx / d * 29.5, y: sh.y + dy / d * 29.5 }; dx = hh.x - sh.x; dy = hh.y - sh.y; d = 29.5; }
      const base = Math.atan2(dy, dx), a = Math.acos(D.clamp(d / 30, -1, 1));
      const e1 = { x: sh.x + 15 * Math.cos(base + a), y: sh.y + 15 * Math.sin(base + a) };
      const e2 = { x: sh.x + 15 * Math.cos(base - a), y: sh.y + 15 * Math.sin(base - a) };
      const el = e1.y >= e2.y ? e1 : e2;
      D.line(sh.x, sh.y, el.x, el.y, 5.5, sleeve); D.line(el.x, el.y, hh.x, hh.y, 4.6, K.skin); D.disc(hh.x, hh.y, 2.6, K.skin);
      return hh;
    };
    if (p.hand2 !== undefined) arm(p.hand2, K.shirtFar);
    D.line(H.x, H.y, sh.x, sh.y, 13, K.shirt);
    D.line(sh.x, sh.y, head.x, head.y, 4, K.skin);   // neck
    const fdx = p.face === 0 ? Math.cos(p.torso - Math.PI / 2) : p.face, fdy = p.face === 0 ? -Math.sin(p.torso - Math.PI / 2) : 0;
    D.disc(head.x, head.y, 8.5, K.skin);
    // hair: the back half of the head
    const fa = Math.atan2(fdy, fdx);
    g.fillStyle = K.hair; g.beginPath(); g.arc(head.x, head.y, 9, fa + Math.PI * 0.42, fa + Math.PI * 1.62); g.closePath(); g.fill();
    // the G2 on the face: a round lens and the temple running back
    const ex = head.x + fdx * 6, ey = head.y + fdy * 6 - (p.face ? 1 : 0);
    D.line(ex, ey, head.x - fdx * 3, head.y - fdy * 3 - (p.face ? 1 : 0), 1, K.frame);
    g.fillStyle = K.lens; g.strokeStyle = K.frame; g.lineWidth = 0.9; g.beginPath(); g.arc(ex, ey, 2.7, 0, 7); g.fill(); g.stroke();
    const hand = arm(p.hand, K.shirt);
    if (p.phone && p.hand) {                       // phone in the near hand
      D.rect(hand.x - 2.5, hand.y - 6.5, 6, 10, K.phone, 1.2);
      if (p.phone > 0.05) { g.save(); g.globalAlpha = p.phone; D.rect(hand.x - 1.6, hand.y - 5.6, 4.2, 8.2, K.glow, 0.8);
        for (let i = 0; i < 2; i++) D.rect(hand.x - 1, hand.y - 5 + ((t * 8 + i * 4) % 7), 3, 0.8, '#ffffff', 0); g.restore(); }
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

  // ---- input cues drawn in the room ----
  D.tapRing = function (x, y, t, t0) {          // ring tap: the thumb presses down on the ring, then a flash and two rings
    const pre = (t - (t0 - 0.35)) / 0.5;
    if (pre > 0 && pre < 1) {                   // thumb: comes down 0..0.7, lifts after the tap
      const d = pre < 0.7 ? D.ease(pre / 0.7) : 1 - D.ease((pre - 0.7) / 0.3);
      D.disc(x + 2.2, y - 6 + 4.6 * d, 2.2, K.skin); D.frame(x + 0.1, y - 8.2 + 4.6 * d, 4.2, 4.4, 'rgba(120,80,60,.35)', 0.5, 2);
    }
    const k = (t - t0) / 0.6; if (k < 0 || k > 1) return;
    if (k < 0.25) D.disc(x, y, 2.6, K.accent);
    for (const o of [0, 0.25]) { const q = k - o; if (q < 0) continue;
      g.save(); g.globalAlpha = 1 - q; g.strokeStyle = K.accent; g.lineWidth = 1.2; g.beginPath(); g.arc(x, y, 3 + 14 * q, 0, 7); g.stroke(); g.restore(); }
  };

  // ---- the glasses view (DOM, 576x288 spec geometry) ----
  D.hudCSS = `.hudwrap{position:absolute;width:756px;padding:20px 24px 30px;background:linear-gradient(#202733,#10141b);border-radius:38px 38px 64px 64px;box-shadow:0 22px 44px rgba(30,40,62,.28),inset 0 0 0 3px #343e4d;transform-origin:0 0}
   .hudwrap::before{content:"";position:absolute;left:-58px;top:118px;width:62px;height:16px;border-radius:9px;background:#202733;box-shadow:inset 0 0 0 3px #343e4d}
   .hudlabel{display:flex;align-items:center;gap:12px;font-size:24px;letter-spacing:.3px;color:#c7d1de;margin:0 0 14px 6px;font-family:"Helvetica Neue",Arial,sans-serif}
   .hudlabel svg{width:44px;height:20px}
   .hud{position:relative;width:576px;height:288px;background:#000;color:#3CFA44;font-family:"Noto Sans",system-ui,sans-serif;font-size:21px;line-height:27px;overflow:hidden;transform:scale(1.3125);transform-origin:0 0;border-radius:4px;margin-bottom:90px}
   .hud .c{position:absolute;box-sizing:border-box;margin:0;white-space:pre}
   .bubble{position:absolute;padding:14px 26px 12px;border:3px solid #24324A;border-radius:36px;background:#ffffff;font-family:"Helvetica Neue",Arial,sans-serif;font-size:40px;font-weight:700;color:#24324A;white-space:nowrap;transform-origin:20% 100%;box-shadow:0 10px 24px rgba(30,40,62,.16)}
   .bubble::after{content:"";position:absolute;width:20px;height:20px;background:#ffffff;border-right:3px solid #24324A;border-bottom:3px solid #24324A;bottom:-13px;left:40px;transform:rotate(45deg)}
   .tag{position:absolute;left:28px;top:24px;font-size:19px;color:#6a788c;font-family:"Helvetica Neue",Arial,sans-serif}
   .note{position:absolute;font-family:"Helvetica Neue",Arial,sans-serif;font-size:28px;color:#24324A}
   .cue{padding:6px 16px;border-radius:12px;background:rgba(255,255,255,.92);box-shadow:0 6px 16px rgba(30,40,62,.14)}`;
  // the glasses view, framed as one lens of the glasses (the bridge sticks out on the left)
  D.hudPanel = function (stage, x = 1078, y = 64, label = 'What the glasses show') {
    const dim = document.createElement('div'); dim.style.cssText = 'position:absolute;inset:0;background:#1a2230;opacity:0;z-index:4;pointer-events:none';
    stage.appendChild(dim);
    const w = document.createElement('div'); w.className = 'hudwrap'; w.style.left = x + 'px'; w.style.top = y + 'px'; w.style.zIndex = 5;
    w.innerHTML = `<div class="hudlabel"><svg viewBox="0 0 44 20"><g fill="none" stroke="#c7d1de" stroke-width="2.4"><rect x="2" y="4" width="15" height="12" rx="5"/><rect x="27" y="4" width="15" height="12" rx="5"/><path d="M17 9q5-4 10 0"/></g></svg>${label}</div><div class="hud"></div>`;
    stage.appendChild(w);
    const el = w.querySelector('.hud');
    D._hud = { wrap: w, dim, x, y };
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
    sitUp: (title, t, sub = 'Just sit up. It counts by itself.\nwhy: So tomorrow morning is calm') => head(title, 0, 1) + svg(16, 66, 136, 64, '0 0 34 16', SITUP(blink(t))) +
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
