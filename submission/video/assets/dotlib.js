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
    for (const [a, e, cut] of o.big || []) b = Math.max(b, (cut ? (t >= a ? 1 : 0) : D.ease((t - a) / 0.35)) * (1 - D.ease((t - (e - 0.35)) / 0.35)));   // cut: straight in after a close-up
    if (D._hud) {
      const T = o.bigTo || { x: 960, y: 560, s: 1.5 }, W = 804, H = 472, X = D._hud.x, Y = D._hud.y;
      const S0 = D.HUD_SCALE, s = S0 + (T.s - S0) * b, tx = (T.x - W * T.s / 2 - X) * b, ty = (T.y - H * T.s / 2 - Y) * b;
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
  D.ring = (x, y) => { if (!D._ring || Math.hypot(x - D._ring.x, y - D._ring.y) > 3.5) D.violations.push({ t: D.now, rule: 'R1 drawn away from the right index finger' }); };   // the person draws the ring; this only checks a scene's idea of where it is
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
  // A 3-seat sofa in real proportions for this figure (a 175 cm adult is about 108 units, so 1 unit = 1.62 cm):
  // 210 cm long (130 u), seat 45 cm (28 u), armrests 60 cm (37 u), back 85 cm (52 u). x = left end.
  D.sofa3 = function (x = 40) {
    const L = 130, F = 147, seat = F - 28, arm = F - 37, back = F - 52, aw = 12;
    D.shadow(x + L / 2, F, L + 16);
    D.rect(x + 4, back, L - 8, seat - back + 2, K.sofaDark, 5); D.rect(x + 6, back + 2, L - 12, 4, 'rgba(255,255,255,.12)', 3);   // back
    D.rect(x + aw - 2, seat - 6, L - 2 * aw + 4, 8, K.sofaSeat, 3); D.line(x + aw + (L - 2 * aw) / 3, seat - 5, x + aw + (L - 2 * aw) / 3, seat + 1, 0.6, 'rgba(0,0,0,.12)');
    D.line(x + aw + 2 * (L - 2 * aw) / 3, seat - 5, x + aw + 2 * (L - 2 * aw) / 3, seat + 1, 0.6, 'rgba(0,0,0,.12)');   // seat cushions
    D.rect(x + 2, seat + 1, L - 4, F - 5 - seat - 1, K.sofa, 2);                                                       // base
    D.rect(x, arm, aw, F - 5 - arm, K.sofa, 4); D.rect(x + L - aw, arm, aw, F - 5 - arm, K.sofa, 4);                       // armrests
    D.rect(x, arm, aw, 4, 'rgba(255,255,255,.18)', 3); D.rect(x + L - aw, arm, aw, 4, 'rgba(255,255,255,.18)', 3);
    D.rect(x + 8, F - 5, 4, 5, K.sofaLeg, 1); D.rect(x + L - 12, F - 5, 4, 5, K.sofaLeg, 1);
    return { x, L, seat, arm, aw };
  };
  // the living room around D.sofa3(x0): window light from the left, a framed picture, a side table with a lamp and a mug,
  // a rug under the sofa (flat style; cf. streamlinehq.com "Checking Phone 3")
  D.livingRoom = function (x0 = 40) {
    const G = D.g;
    const lg = G.createLinearGradient(0, 0, 140, 0); lg.addColorStop(0, 'rgba(255,248,228,.55)'); lg.addColorStop(1, 'rgba(255,248,228,0)');
    G.fillStyle = lg; G.fillRect(-20, -20, 180, 167);                                              // window light
    D.rect(6, 22, 30, 50, '#FFFFFF', 2); D.rect(9, 25, 24, 44, '#CFE6F5', 1); D.line(21, 25, 21, 69, 1.2, '#FFFFFF'); D.line(9, 47, 33, 47, 1.2, '#FFFFFF');   // window
    D.rect(4, 20, 6, 54, '#E9D8C4', 1.5); D.rect(32, 20, 6, 54, '#E9D8C4', 1.5);                   // curtains
    D.rect(x0 + 52, 44, 30, 22, '#8C6A4D', 1.5); D.rect(x0 + 54, 46, 26, 18, '#F3E6D2', 1); D.disc(x0 + 61, 53, 3, '#E98A43'); D.line(x0 + 56, 61, x0 + 78, 58, 1.6, '#5FA86B');   // picture
    G.fillStyle = '#C9B79F'; G.beginPath(); G.moveTo(x0 - 6, 147); G.lineTo(x0 + 140, 147); G.lineTo(x0 + 150, 156); G.lineTo(x0 - 16, 156); G.closePath(); G.fill();   // rug
    G.strokeStyle = 'rgba(255,255,255,.35)'; G.lineWidth = 0.6; G.beginPath(); G.moveTo(x0 - 3, 149); G.lineTo(x0 + 142, 149); G.moveTo(x0 - 12, 154); G.lineTo(x0 + 147, 154); G.stroke();
    // side table with a lamp and a mug, left of the sofa
    D.rect(x0 - 26, 112, 20, 2.5, '#9C7656', 1); D.line(x0 - 24, 114, x0 - 24, 147, 1.4, '#8C6A4D'); D.line(x0 - 8, 114, x0 - 8, 147, 1.4, '#8C6A4D');
    D.line(x0 - 20, 112, x0 - 20, 94, 0.9, '#5B6578'); G.fillStyle = '#F2D06B'; G.beginPath(); G.moveTo(x0 - 25, 94); G.lineTo(x0 - 15, 94); G.lineTo(x0 - 17, 86); G.lineTo(x0 - 23, 86); G.closePath(); G.fill();
    D.rect(x0 - 12, 108, 3.4, 4, '#FFFFFF', 0.8); D.line(x0 - 8.6, 109.4, x0 - 7.8, 110.6, 0.6, '#FFFFFF');   // mug
  };
  D.phoneDown = (x, y) => { D.g.save(); D.g.translate(x, y); D.g.transform(1, 0, -0.9, 0.45, 0, 0);   // a phone lying face-up on the cushion, 3/4 view
    D.rect(-4.5, -9, 9, 9, D.COL.phone, 1.2); D.rect(-3.8, -8.3, 7.6, 7.6, '#3a404c', 0.8); D.g.restore(); };
  D.cushion = (x, y) => { D.g.save(); D.g.translate(x, y); D.g.rotate(0.18); D.rect(-7, -7, 14, 14, '#E98A43', 4); D.line(-5, 0, 5, 0, 0.5, 'rgba(0,0,0,.12)'); D.g.restore(); };
  D.pillow = (x, y) => { D.g.fillStyle = '#F3EDE2'; D.g.strokeStyle = '#C9BBA4'; D.g.lineWidth = 0.5; D.g.beginPath(); D.g.ellipse(x, y, 9, 4.2, -0.1, 0, 7); D.g.fill(); D.g.stroke(); D.line(x - 6, y - 1, x + 6, y - 2, 0.5, 'rgba(0,0,0,.08)'); };
  // A cabin suitcase, 55 x 40 x 23 cm (Rimowa / Decathlon cabin sizes), upright: 25 x 34 units, taller than wide.
  D.suitcase = function (x, y, open = 0) {   // y = bottom
    if (y >= 146) D.shadow(x + 12.5, y, 30);
    D.rect(x, y - 34, 25, 34, K.case, 3); D.rect(x, y - 34, 25, 4, 'rgba(255,255,255,.2)', 3);
    D.line(x + 8.5, y - 31, x + 8.5, y - 3, 1, K.caseDark); D.line(x + 16.5, y - 31, x + 16.5, y - 3, 1, K.caseDark);
    D.line(x + 0.6, y - 17, x + 24.4, y - 17, 0.5, 'rgba(0,0,0,.18)');   // the zip seam between the two shells
    D.line(x - 1.2, y - 23, x - 1.2, y - 13, 1.3, K.caseHandle); D.line(x - 1.2, y - 23, x, y - 23, 1.3, K.caseHandle); D.line(x - 1.2, y - 13, x, y - 13, 1.3, K.caseHandle);   // side carry handle
    if (open <= 0) { D.line(x + 8, y - 34, x + 8, y - 37.5, 1.4, K.caseHandle); D.line(x + 17, y - 34, x + 17, y - 37.5, 1.4, K.caseHandle); D.line(x + 8, y - 37.5, x + 17, y - 37.5, 1.4, K.caseHandle); }
  };
  // the same cabin case lying flat and opened like a clamshell: base half 34 long x 7 deep, the lid half on a hinge at
  // the back edge, opening by k (0 shut .. 1 about 110 deg); folded clothes inside the base
  // the cabin case lying on its back, opened like a clamshell along its LONG side (as hard-shell cabin cases do, e.g.
  // Samsonite Paralux): the base half is a 34 x 7 shell (about 11 cm deep); the lid half is hinged along the back long
  // edge and stands up behind the base over its full length as it opens (k 0 shut .. 1 open); wheels on the right end.
  D.caseOpen = function (x, y, k, items = 0) {
    D.shadow(x + 17, y, 42);
    const lidH = 25 * D.clamp(k);   // the lid's outer face seen rising behind the base
    if (lidH > 0.5) { D.rect(x + 0.5, y - 7 - lidH, 33, lidH + 1, K.caseDark, 2); D.rect(x + 2, y - 7 - lidH + 1.5, 30, lidH - 2, '#D9773A', 1.5);
      D.line(x + 11, y - 7 - lidH + 2, x + 11, y - 8, 0.8, 'rgba(0,0,0,.15)'); D.line(x + 23, y - 7 - lidH + 2, x + 23, y - 8, 0.8, 'rgba(0,0,0,.15)'); }
    D.rect(x, y - 7, 34, 7, K.case, 2);                                   // base shell
    if (k <= 0.02) { D.rect(x, y - 14, 34, 7, K.case, 2); D.line(x + 1, y - 7, x + 33, y - 7, 0.6, 'rgba(0,0,0,.25)'); D.rect(x + 12, y - 15.5, 10, 1.6, K.caseHandle, 0.6); }   // shut: the top shell, the zip seam, the carry handle
    D.rect(x + 1.5, y - 7, 31, 1.6, '#3A3F4B', 0.6);                       // the open rim / lining
    const SH = ['#5DA6E8', '#F2D06B', '#E86A7A', '#9DD38A'];
    if (items) for (let i = 0; i < items; i++) D.rect(x + 2.5 + i * 7.5, y - 9.2, 7, 3, SH[i % 4], 1);
  };

  // ---- the person (side view) ----
  // pose: {hip:{x,y}, torso: angle (rad, PI/2 = up, PI = pointing left), thigh: angle, shin: angle,
  //        hand: {x,y} (or null = hanging), hand2, face: +1 looks right / -1 left / 0 = along the body (lying), phone: 0..1 glow}
  // Proportions (scene units): hip->shoulder 29, shoulder->neck 6, head r 7.6, upper arm 15, forearm 13.5,
  // thigh 28, shin 29. Arms start at the shoulder, not at the neck.
  const UA = 15, FA = 13.5, REACH = UA + FA - 0.6;
  const limb = (a, b, w1, w2, c) => {          // a tapered limb segment with round ends
    const dx = b.x - a.x, dy = b.y - a.y, L = Math.hypot(dx, dy) || 1, nx = -dy / L, ny = dx / L;
    g.fillStyle = c; g.beginPath();
    g.moveTo(a.x + nx * w1 / 2, a.y + ny * w1 / 2); g.lineTo(b.x + nx * w2 / 2, b.y + ny * w2 / 2);
    g.arc(b.x, b.y, w2 / 2, Math.atan2(ny, nx), Math.atan2(ny, nx) + Math.PI, true);
    g.lineTo(a.x - nx * w1 / 2, a.y - ny * w1 / 2);
    g.arc(a.x, a.y, w1 / 2, Math.atan2(-ny, -nx), Math.atan2(-ny, -nx) + Math.PI, true); g.fill();
  };
  D.limb = limb;
  D.violations = []; window.__violations = D.violations;
  D.person = function (p, t = 0) {
    D.now = t;
    const H = p.hip, ca = Math.cos(p.torso), sa = Math.sin(p.torso);
    const at = (d) => ({ x: H.x + d * ca, y: H.y - d * sa });
    const sh = at(27), nb = at(30);
    const ha = p.torso + (p.headLead || 0), hc = Math.cos(ha), hs = Math.sin(ha);
    const neckTop = { x: nb.x + 5 * hc, y: nb.y - 5 * hs }, head = { x: nb.x + 12.5 * hc, y: nb.y - 12.5 * hs };
    const knee = { x: H.x + 28 * Math.cos(p.thigh), y: H.y - 28 * Math.sin(p.thigh) };
    const foot = { x: knee.x + 29 * Math.cos(p.shin), y: knee.y - 29 * Math.sin(p.shin) };
    let fdx = p.face === 0 ? Math.cos(ha - Math.PI / 2) : p.face, fdy = p.face === 0 ? -Math.sin(ha - Math.PI / 2) : 0;
    if (!p.look && p.lookPhone && p.phone > 0.05) p.look = p.phoneHand === 2 ? p.hand2 : p.hand;
    if (p.look) { const lx = p.look.x - head.x, ly = p.look.y - head.y, ll = Math.hypot(lx, ly) || 1; fdx = lx / ll; fdy = ly / ll; }   // face turned to a point (the phone)
    const fwd = p.face === 0 ? (Math.cos(p.torso - Math.PI / 2) >= 0 ? 1 : -1) : p.face;   // which way the toes point
    if (foot.y > 140 && p.torso > 1.2 && p.torso < 1.95) D.shadow(H.x, 147, 28);
    const shoe = (f, k) => {
      const ang = Math.atan2(f.y - k.y, f.x - k.x) - Math.PI / 2 * fwd;
      g.save(); g.translate(f.x, f.y); g.rotate(ang);
      if (p.socks) {   // indoors: socked feet (charcoal blue), a heel bump at the back and a rounded toe
        g.fillStyle = '#4A5A78'; g.beginPath(); g.moveTo(-2.2, -1.6); g.lineTo(4.5, -1.6); g.quadraticCurveTo(7.4, -1.4, 7.2, 0.6); g.quadraticCurveTo(7.0, 2.2, 4.5, 2.2);
        g.lineTo(-1.2, 2.2); g.quadraticCurveTo(-3.4, 2.0, -3.0, 0.0); g.quadraticCurveTo(-2.8, -1.4, -2.2, -1.6); g.fill();
        g.fillStyle = 'rgba(255,255,255,.18)'; g.fillRect(-2.2, -1.6, 2.0, 3.8); g.restore(); return; }
      g.fillStyle = K.frame; g.beginPath(); g.roundRect(-2.6 * (fwd < 0 ? 2.6 : 1), -1.6, 10.5, 4.2, [2, 3, 2, 1]); g.fill();
      g.fillStyle = '#ffffff'; g.fillRect(-2.6 * (fwd < 0 ? 2.6 : 1), 1.8, 10.5, 0.9); g.restore();
    };
    const leg = (k, f, c) => { limb(H, k, 10, 7.5, c); limb(k, f, 7.5, 5.2, c); shoe(f, k); };
    // a hand at w, pointing along angle a: palm, four fingers, thumb
    const handAt = (w, a, skin, grip, mirror) => {
      g.save(); g.translate(w.x, w.y); g.rotate(a); if (mirror) g.scale(1, -1); g.fillStyle = skin; g.strokeStyle = skin; g.lineCap = 'round';
      g.beginPath(); g.roundRect(-1.2, -1.75, 4.5, 3.5, 1.2); g.fill();
      g.lineWidth = 0.95;
      for (let i = 0; i < 4; i++) { const y = -1.35 + i * 0.9, L = grip ? 1.6 : [2.6, 3.0, 2.8, 2.4][i];
        g.beginPath(); g.moveTo(3, y); grip ? g.arc(3, y + 0.6, 0.7, -Math.PI / 2, Math.PI / 2) : g.lineTo(3 + L, y); g.stroke(); }
      g.strokeStyle = 'rgba(120,70,50,.35)'; g.lineWidth = 0.18; for (let i = 0; i < 3; i++) { const y = -0.9 + i * 0.9; g.beginPath(); g.moveTo(2.6, y); g.lineTo(grip ? 3.6 : 5.2, y); g.stroke(); }
      g.strokeStyle = skin;
      g.lineWidth = 1.3; g.beginPath(); g.moveTo(0.4, -1.6); g.lineTo(0.4 + 2.6 * Math.cos(-0.87), -1.6 + 2.6 * Math.sin(-0.87)); g.stroke();
      g.restore();
    };
    // which arm is near: right is near when (facing x head-up) points at the camera (same rule as the ring, below)
    const rightNearNow = (fdx * -(-hs) - -fdy * hc) >= 0;
    // Arms. The body's axes: down = from the shoulder towards the hips, front = the way the face points (square to down).
    const dn = { x: -ca, y: sa };
    let fr = { x: fdx - (fdx * dn.x + fdy * dn.y) * dn.x, y: fdy - (fdx * dn.x + fdy * dn.y) * dn.y };
    { const l = Math.hypot(fr.x, fr.y); fr = l > 1e-3 ? { x: fr.x / l, y: fr.y / l } : { x: -dn.y, y: dn.x }; }
    const arm = (hand, sleeve, far, grip) => {  // two-bone arm from the shoulder; never stretches
      const s0 = { x: sh.x, y: sh.y };
      let hh = hand || { x: s0.x + dn.x * REACH * 0.95 + fr.x * 1.5, y: s0.y + dn.y * REACH * 0.95 + fr.y * 1.5 };
      let dx = hh.x - s0.x, dy = hh.y - s0.y, d = Math.hypot(dx, dy) || 1;
      if (d > REACH) { hh = { x: s0.x + dx / d * REACH, y: s0.y + dy / d * REACH }; dx = hh.x - s0.x; dy = hh.y - s0.y; d = REACH; }
      const base = Math.atan2(dy, dx), a = Math.acos(D.clamp((UA * UA + d * d - FA * FA) / (2 * UA * d), -1, 1));
      const e1 = { x: s0.x + UA * Math.cos(base + a), y: s0.y + UA * Math.sin(base + a) };
      const e2 = { x: s0.x + UA * Math.cos(base - a), y: s0.y + UA * Math.sin(base - a) };
      // the elbow sits on the hip side of the shoulder-hand line (and a little behind): the arm bends forwards, as a real one does
      const sc = (e) => (e.x - s0.x) * dn.x + (e.y - s0.y) * dn.y - 0.25 * ((e.x - s0.x) * fr.x + (e.y - s0.y) * fr.y);
      const el = sc(e1) >= sc(e2) ? e1 : e2;
      // joint ranges (checked every frame; tools/render.py fails the render on any violation)
      const ux1 = (el.x - s0.x) / UA, uy1 = (el.y - s0.y) / UA, fx1 = (hh.x - el.x) / FA, fy1 = (hh.y - el.y) / FA;
      const flex = Math.atan2(ux1 * fr.x + uy1 * fr.y, ux1 * dn.x + uy1 * dn.y) * 180 / Math.PI;   // + forwards, - backwards
      const elbow = Math.acos(D.clamp(ux1 * fx1 + uy1 * fy1, -1, 1)) * 180 / Math.PI;
      const sg = Math.sign(dn.x * fr.y - dn.y * fr.x) || 1;   // the rotation sense of a forward (flexion) move
      const elbowSide = (ux1 * fy1 - uy1 * fx1) * sg >= -1e-6 || elbow < 3;   // the forearm folds forwards (anterior side of the upper arm)
      if (flex < -50.5 || flex > 180.5 || elbow > 145.5 || !elbowSide) D.violations.push({ t: D.now, side: far ? 'far' : 'near', flex: +flex.toFixed(1), elbow: +elbow.toFixed(1), elbowSide });
      const skin = far ? '#D9A988' : K.skin;
      const hem = { x: D.lerp(s0.x, el.x, 0.45), y: D.lerp(s0.y, el.y, 0.45) };
      limb(hem, el, 5.0, 4.6, skin); limb(el, hh, 4.4, 3.4, skin);
      limb(s0, hem, 7.4, 6.8, 'rgba(0,0,0,.16)'); limb(s0, hem, 6.6, 6.0, sleeve);   // short sleeve over the upper arm, outlined
      g.strokeStyle = 'rgba(0,0,0,.18)'; g.lineWidth = 0.5; g.beginPath(); g.moveTo(hem.x - uy1 * 3, hem.y + ux1 * 3); g.lineTo(hem.x + uy1 * 3, hem.y - ux1 * 3); g.stroke();   // hem
      g.strokeStyle = 'rgba(120,70,50,.35)'; g.beginPath(); g.arc(el.x, el.y, 1.4, Math.atan2(uy1, ux1) + 1.2, Math.atan2(uy1, ux1) + 2.0); g.stroke();   // elbow crease
      const fa = Math.atan2(hh.y - el.y, hh.x - el.x);
      // the thumb is on the front side of the hand (palm towards the body), so mirror the hand when the front is on the other side
      // Every hand declares its side (R/L) and which face the camera sees (back = dorsum, palm). The near arm shows its
      // back, the far arm its palm. From that: right-back / left-palm put the thumb at -90 deg from the pointing
      // direction (screen coords), left-back / right-palm at +90. That has to agree with anatomy (the thumb towards the
      // body's front); a mismatch is recorded and fails the render.
      const side = far === rightNearNow ? 'L' : 'R', view = far ? 'palm' : 'back';
      const decl = (p.handDecl || {})[far ? 'far' : 'near'];   // a scene may declare a hand explicitly; it must agree
      if (decl && (decl.side !== side || decl.view !== view)) D.violations.push({ t: D.now, rule: 'hand declared ' + decl.side + '/' + decl.view + ' but drawn as ' + side + '/' + view });
      const thumbMinus90 = (side === 'R') === (view === 'back');   // R-back / L-palm: thumb at -90 deg; L-back / R-palm: +90
      handAt(hh, fa, skin, grip, !thumbMinus90);
      D._hands = (D._hands || []).concat([{ side, view, thumb: thumbMinus90 ? -90 : 90 }]);
      return { x: hh.x + 2.2 * Math.cos(fa), y: hh.y + 2.2 * Math.sin(fa), a: fa };
    };
    if (p.thigh2 !== undefined) {               // far leg (walking, kneeling); thigh2Len < 28 = foreshortened (knee towards the camera)
      const t2 = p.thigh2Len || 28, k2 = { x: H.x + t2 * Math.cos(p.thigh2), y: H.y - t2 * Math.sin(p.thigh2) };
      leg(k2, { x: k2.x + 29 * Math.cos(p.shin2), y: k2.y - 29 * Math.sin(p.shin2) }, K.pantsFar);
    }
    let hand2 = null;
    if (p.hand2 !== undefined && !p.front2) hand2 = arm(p.hand2, K.shirtFar, true, p.grip2);
    // torso: chest deeper than the hips, a darker back, the waistband and one fold
    const nx = -sa, ny = -ca;
    const pt = (d, w) => ({ x: H.x + d * ca + nx * w, y: H.y - d * sa + ny * w });
    const poly = (ps, c) => { g.fillStyle = c; g.beginPath(); ps.forEach((q, i) => i ? g.lineTo(q.x, q.y) : g.moveTo(q.x, q.y)); g.closePath(); g.fill(); };
    leg(knee, foot, K.pants);
    limb(nb, neckTop, 3.5, 3.5, K.skin);
    poly([pt(-3, 5.8), pt(12, 6.6), pt(24, 9.0), pt(29.5, 7.0), pt(31, 3.0), pt(31, -3.5), pt(29.5, -7.5), pt(24, -8.6), pt(12, -6.4), pt(-3, -5.8)], K.shirt);
    poly([pt(-3, -5.8), pt(12, -6.4), pt(24, -8.6), pt(29.5, -7.5), pt(31, -3.5), pt(28, -4.5), pt(12, -3.6), pt(-3, -3.2)], 'rgba(0,0,0,.12)');
    poly([pt(-3, 6.0), pt(2, 6.2), pt(2, -6.2), pt(-3, -6.0)], K.pants);
    g.strokeStyle = 'rgba(0,0,0,.14)'; g.lineWidth = 0.6; g.beginPath(); const f1 = pt(9, 3.5), f2 = pt(17, 1.5); g.moveTo(f1.x, f1.y); g.lineTo(f2.x, f2.y); g.stroke();
    // head
    const ux = fdx, uy = fdy;
    let vx = hc, vy = -hs; { const d = vx * ux + vy * uy; vx -= d * ux; vy -= d * uy; const l = Math.hypot(vx, vy) || 1; vx /= l; vy /= l; }   // top of the head, square to the face
    D.disc(head.x, head.y, 7.6, K.skin);
    g.fillStyle = K.skin; g.beginPath(); g.ellipse(head.x + ux * 7.5 - vx * 0.2, head.y + uy * 7.5 - vy * 0.2, 2.1, 1.5, Math.atan2(uy, ux), 0, 7); g.fill();   // nose
    const tv = Math.atan2(vy, vx), tb = Math.atan2(-uy, -ux);
    let dl = tb - tv; while (dl > Math.PI) dl -= 2 * Math.PI; while (dl < -Math.PI) dl += 2 * Math.PI;
    const sg = dl >= 0 ? 1 : -1;
    g.fillStyle = K.hair; g.beginPath(); g.arc(head.x, head.y, 8.2, tv - sg * 0.55, tb + sg * 0.75, sg < 0); g.lineTo(head.x - ux * 1.5, head.y - uy * 1.5); g.closePath(); g.fill();
    g.beginPath(); g.ellipse(head.x + vx * 5.6 + ux * 2.2, head.y + vy * 5.6 + uy * 2.2, 4.2, 2.3, Math.atan2(uy, ux), 0, 7); g.fill();
    const ear = { x: head.x - ux * 1.2, y: head.y - uy * 1.2 };
    D.disc(ear.x, ear.y, 1.6, '#DDAA86');
    g.fillStyle = K.skin; g.beginPath(); g.ellipse(head.x + ux * 4.8 - vx * 4.6, head.y + uy * 4.8 - vy * 4.6, 3.0, 2.4, Math.atan2(uy, ux), 0, 7); g.fill();   // jaw and chin, forward and below
    D.disc(head.x + ux * 5.4 + vx * 1.6, head.y + uy * 5.4 + vy * 1.6, 0.8, K.frame);   // eye, near the front at the glasses' height
    D.line(head.x + ux * 4.6 + vx * 2.8, head.y + uy * 4.6 + vy * 2.8, head.x + ux * 6.2 + vx * 2.6, head.y + uy * 6.2 + vy * 2.6, 0.5, K.hair);   // brow
    // G2 in profile: a small rounded lens frame just in front of the eye, a thin temple to the ear, hooked down behind it
    // G2 (Panto) in profile: a thin front edge just in front of the eye, flat on top and rounded below, see-through,
    // and a straight thin arm back to the ear (evenrealities.com/products/g2-a)
    const lc = { x: head.x + ux * 6.6 + vx * 1.5, y: head.y + uy * 6.6 + vy * 1.5 }, GF = '#7A6A5E';
    g.save(); g.translate(lc.x, lc.y); g.rotate(Math.atan2(uy, ux));   // local x = forward, local -y = top of the head? (v)
    const top = (vx * -uy + vy * ux) > 0 ? -1 : 1;                      // which local y side is the top of the head
    g.strokeStyle = GF; g.lineWidth = 0.45; g.lineCap = 'round';
    g.beginPath(); g.moveTo(-0.5, 2.0 * top); g.lineTo(0.4, 2.0 * top); g.stroke();                          // flat top
    g.beginPath(); g.moveTo(0.4, 2.0 * top); g.quadraticCurveTo(1.0, -1.6 * top, 0.1, -2.1 * top); g.stroke();   // the front edge, rounded below
    g.fillStyle = 'rgba(200,230,255,.18)'; g.beginPath(); g.moveTo(-0.5, 2.0 * top); g.lineTo(0.4, 2.0 * top); g.quadraticCurveTo(1.0, -1.6 * top, 0.1, -2.1 * top); g.closePath(); g.fill();
    g.restore();
    const tmp0 = { x: lc.x - ux * 0.5 + vx * 2.0, y: lc.y - uy * 0.5 + vy * 2.0 }, earTop = { x: ear.x + vx * 1.2, y: ear.y + vy * 1.2 };
    g.strokeStyle = GF; g.lineWidth = 0.55; g.lineCap = 'round'; g.beginPath(); g.moveTo(tmp0.x, tmp0.y); g.lineTo(earTop.x, earTop.y);
    g.lineTo(earTop.x - ux * 1.0 - vx * 1.0, earTop.y - uy * 1.0 - vy * 1.0); g.stroke();
    D.disc(sh.x, sh.y, 3.6, K.shirt); D.disc(sh.x - 0.6 * sa, sh.y - 0.6 * ca, 3.0, 'rgba(255,255,255,.08)');   // the near shoulder cap
    if (p.hand2 !== undefined && p.front2) hand2 = arm(p.hand2, K.shirt, false, p.grip2);
    const hand = arm(p.hand, K.shirt, false, p.grip || (p.phone && p.hand));
    // mouth (talking: p.mouth 0..1 opens it)
    { const mx = head.x + ux * 6.9 - vx * 3.0, my = head.y + uy * 6.9 - vy * 3.0, o = D.clamp(p.mouth || 0);   // mouth on the front edge, below the nose, above the chin
      if (o > 0.05) { g.fillStyle = '#8A4B3C'; g.beginPath(); g.ellipse(mx, my, 0.3 + 0.7 * o, 1.0, Math.atan2(uy, ux), 0, 7); g.fill(); }
      else D.line(mx - vx * 0.9, my - vy * 0.9, mx + vx * 0.9, my + vy * 0.9, 0.35, 'rgba(150,80,60,.7)'); }   // closed: a short line
    // Rule for the whole video: the R1 is on the RIGHT index finger, the phone in the LEFT hand. The right arm is the
    // near one when (facing x head-up) points at the camera; the ring is drawn here, so a scene can't put it elsewhere.
    const rightNear = (fdx * -vy - -fdy * vx) >= 0;
    const rightHand = rightNear ? hand : hand2;
    let ring = null;
    if (rightHand && !p.noRing) {
      const a2 = rightHand.a !== undefined ? rightHand.a : 0;
      ring = { x: rightHand.x + Math.cos(a2) * 1.0, y: rightHand.y + Math.sin(a2) * 1.0 };
      g.save(); g.translate(ring.x, ring.y); g.rotate(a2);
      g.fillStyle = '#8D939C'; g.beginPath(); g.roundRect(-0.55, -1.25, 1.1, 2.5, 0.4); g.fill();   // a slim grey band, side-on
      g.fillStyle = 'rgba(255,255,255,.45)'; g.fillRect(-0.4, -1.1, 0.3, 2.2); g.restore();
    }
    D._ring = ring; D._rightNear = rightNear;
    const phH = p.phoneHand === 2 ? hand2 : hand;
    if (p.phone && phH) {                       // phone in 3/4 view, screen tilted 20 deg towards the face
      // Grip (the user's reference photo of a left hand): the phone is held from the side; the four fingertips, nails
      // showing, line up along the NEAR edge (towards the camera) and the thumb wraps round the FAR edge, so from our
      // side-on camera the thumb is mostly hidden behind the phone. The palm is behind the phone.
      const hand = phH, toFace = Math.atan2(head.y - hand.y, head.x - hand.x);
      const sk = p.phoneHand === 2 ? '#D9A988' : K.skin, nl = p.phoneHand === 2 ? '#E9C3AE' : '#F8DDCB';
      D.disc(hand.x, hand.y + 0.4, 2.4, sk);                                        // palm, behind
      g.save(); g.translate(hand.x, hand.y); g.rotate(toFace + Math.PI / 2);
      g.fillStyle = sk; g.beginPath(); g.ellipse(-2.7, 0.2, 0.9, 1.3, 0, 0, 7); g.fill();   // thumb tip, behind the far edge
      // we see the phone's back and edge (the screen faces his eyes, away from the camera), with a faint glow on its rim
      D.rect(-2.5, -4.5, 5, 9, K.phone, 1); D.rect(-2.0, -4.0, 4.0, 8.0, '#4A505C', 0.8); D.disc(-1.0, -2.9, 0.75, '#2A2F39');   // back panel, camera
      if (p.phone > 0.05) { g.strokeStyle = 'rgba(158,211,255,.55)'; g.lineWidth = 0.35; g.beginPath(); g.roundRect(-2.5, -4.5, 5, 9, 1); g.stroke(); }
      for (let i = 0; i < 4; i++) {                                                   // index .. little finger along the near edge
        const fy = -1.55 + i * 1.05, sz = 1 - i * 0.08;   // index .. little, centred on the edge
        g.fillStyle = sk; g.beginPath(); g.ellipse(2.4, fy, 1.05 * sz, 0.62 * sz, 0, 0, 7); g.fill();
        g.fillStyle = nl; g.beginPath(); g.ellipse(2.75, fy, 0.42 * sz, 0.36 * sz, 0, 0, 7); g.fill();
      }
      g.restore();
    }
    if (p.phone && phH && (p.phoneHand === 2) !== rightNear) D.violations.push({ t: D.now, rule: 'phone must be in the LEFT hand' });
    return { head, sh, hand, hand2, foot, knee, ring };
  };
  // ready-made poses
  // lying on the back on the sofa, head on the armrest (a little raised), one knee up, phone held above the face
  D.lying = (hipX = 150, hipY = 117) => {
    const p = { hip: { x: hipX, y: hipY }, torso: Math.PI - 0.13, thigh: 0.42, shin: -0.42, face: 0, phone: 1, lookPhone: true };
    const sh = { x: hipX + 27 * Math.cos(p.torso), y: hipY - 27 * Math.sin(p.torso) };
    p.hand = { x: sh.x - 6, y: sh.y - 22 };   // phone above the face: upper arm up from the shoulder, elbow bent a little towards the hips
    return p;
  };
  // Lying on the back on D.sofa3(x0), head on the left armrest (on a cushion), one knee up, socks. The FAR arm (behind the
  // torso, darker) holds the phone above the face; the NEAR arm rests on the belly, the R1 on its index finger.
  D.lyingSofa = (x0 = 40) => {
    // the hips sink ~10 px into the seat cushion
    const hip = { x: x0 + 54, y: 116 }, torso = Math.PI - 0.22, ca = Math.cos(torso), sa = Math.sin(torso);
    const sh = { x: hip.x + 27 * ca, y: hip.y - 27 * sa };
    return { hip, torso, thigh: 0.45, shin: -0.4, face: 0, phone: 1, phoneHand: 2, lookPhone: true, socks: true,
      hand2: { x: sh.x + 5, y: sh.y - 15 }, hand: { x: hip.x + 12 * ca + 1, y: hip.y - 12 * sa - 8 } };   // phone low over the chest, elbow resting by the side
  };
  // kneeling on one knee: the near (back) knee on the floor with the shin flat behind and the toes tucked; the far
  // (front) leg with the knee up and the foot flat under it (thigh foreshortened: the knee comes towards the camera)
  D.kneeling = (x, lean = 0.6) => ({ hip: { x, y: 117.5 }, torso: Math.PI / 2 - lean, face: 1, socks: true,
    thigh: -Math.PI / 2, shin: Math.PI, thigh2: 0, thigh2Len: 26, shin2: -Math.PI / 2 });   // front thigh level to the knee, shin straight down
  D.sitting = (hipX, hipY = 114) => ({ hip: { x: hipX, y: hipY }, torso: Math.PI / 2, thigh: 0, shin: -Math.PI / 2 + 0.12, face: 1 });
  D.standing = (x, y = 147) => ({ hip: { x, y: y - 58 }, torso: Math.PI / 2, thigh: -Math.PI / 2, shin: -Math.PI / 2, face: 1 });
  // walk cycle at x. phase should follow distance walked (about 20 dots per step) so the feet don't slide;
  // amp 0..1 lets the legs settle into standing.
  D.walking = function (x, phase, amp = 1, y = 147) {
    const s = Math.sin(phase) * amp, s2 = -s;
    const p = D.standing(x, y);
    p.hip.y -= Math.abs(Math.cos(phase)) * 1.5 * amp;        // hip bob
    p.torso = Math.PI / 2 - 0.05 * amp;                       // a slight forward lean
    p.thigh = -Math.PI / 2 + 0.28 * s; p.shin = p.thigh - 0.25 * Math.max(0, -s);
    p.thigh2 = -Math.PI / 2 + 0.28 * s2; p.shin2 = p.thigh2 - 0.25 * Math.max(0, -s2);
    const shx = x + 27 * Math.cos(p.torso), shy = p.hip.y - 27 * Math.sin(p.torso);
    // hands swing opposite to the leg on their side (upper arm +-20 deg), the elbow bent 15-25 deg forwards
    const armAt = (sw) => { const a = 0.45 * sw, b = a + 0.3 + 0.1 * Math.abs(sw);
      return { x: shx + 15 * Math.sin(a) + 13.5 * Math.sin(b), y: shy + 15 * Math.cos(a) + 13.5 * Math.cos(b) }; };
    p.hand = armAt(-s); p.hand2 = armAt(-s2);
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

  // ---- ring close-up: ONE illustrated right hand (SVG), back of the hand to the camera, fingers to the right.
  // Right hand seen from the back with the fingers pointing right: the thumb is on top, then index (straight, the R1 on
  // its base segment), middle, ring and little finger curled under it with the tips hidden in the palm (a finger-gun pose).
  // Only the thumb tip moves: it rests with its pad ~5 px over the ring; a tap pushes it 4-6 px in with a slight squash,
  // a hold keeps it pressed, a swipe slides it along the ring towards the fingertip. evs: [{at, kind, dur}].
  D.closeupWindow = (e) => e.kind === 'hold' ? [e.at - 0.55, e.at + (e.dur || 0.8) + 0.45] : [e.at - 0.6, e.at + 0.65];
  const SK = '#F0C29E', SK2 = '#E3AE88', SK3 = '#CF9874', NL = '#F8DDCB', CR = 'rgba(150,90,60,.45)';
  const HAND_SVG = `<svg viewBox="0 0 1920 1080" width="1920" height="1080" style="position:absolute;inset:0">
  <defs>
    <radialGradient id="cuBg" cx="45%" cy="55%" r="75%"><stop offset="0" stop-color="#F7F9FC"/><stop offset="1" stop-color="#DCE3EC"/></radialGradient>
    <linearGradient id="cuFade" x1="0" x2="1"><stop offset="0" stop-color="#fff" stop-opacity="0"/><stop offset=".22" stop-color="#fff" stop-opacity="1"/></linearGradient>
    <mask id="cuMask" maskUnits="userSpaceOnUse" x="-400" y="-400" width="2600" height="1800"><rect x="-200" y="0" width="1200" height="1080" fill="url(#cuFade)"/></mask>
    <linearGradient id="cuRing" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="#B9BEC6"/><stop offset=".5" stop-color="#8D939C"/><stop offset="1" stop-color="#6C727B"/></linearGradient>
    <linearGradient id="cuArm" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="${SK}"/><stop offset="1" stop-color="${SK2}"/></linearGradient>
  </defs>
  <rect width="1920" height="1080" fill="url(#cuBg)"/>
  <g transform="translate(-150,250)">
  <g mask="url(#cuMask)">
    <!-- forearm and wrist, fading out to the left edge -->
    <path d="M-40 405 C 160 415 330 440 470 462 L 470 628 C 330 650 160 665 -40 680 Z" fill="url(#cuArm)"/>
    <path d="M-40 612 C 160 600 330 600 470 600 L 470 628 C 330 650 160 665 -40 680 Z" fill="${SK2}" opacity=".55"/>
  </g>
  <g id="cuHandle" style="display:none"><rect x="620" y="626" width="420" height="30" rx="15" fill="#3A3F4B"/><rect x="626" y="630" width="408" height="7" rx="3" fill="#6E7682"/><rect x="650" y="656" width="20" height="500" fill="#5B6578"/><rect x="990" y="656" width="20" height="500" fill="#5B6578"/></g>
  <!-- curled middle / ring / little fingers, tucked under the index, tips hidden in the palm; knuckle bumps -->
  <g stroke-linecap="round" fill="none">
    <path d="M700 640 C 760 655 820 668 862 690" stroke="${SK}" stroke-width="54"/>
    <path d="M722 590 C 790 600 850 612 898 640" stroke="${SK}" stroke-width="60"/>
    <path d="M745 538 C 820 545 885 556 930 586" stroke="${SK}" stroke-width="66"/>
    <path d="M860 650 C 880 676 870 700 846 708" stroke="${SK}" stroke-width="44"/>
    <path d="M896 600 C 918 630 908 660 882 670" stroke="${SK}" stroke-width="48"/>
    <path d="M930 548 C 956 580 946 616 916 628" stroke="${SK}" stroke-width="52"/>
    <path d="M 730 568 C 800 576 870 590 925 618 M 712 618 C 780 630 840 646 890 668" stroke="${CR}" stroke-width="2.5"/>
    <path d="M 800 600 q 6 -12 0 -26" stroke="${CR}" stroke-width="2"/>
    <path d="M905 595 q 10 18 0 34 M 870 646 q 8 14 0 26 M 940 548 q 10 18 2 34" stroke="${CR}" stroke-width="3"/>
  </g>
  <!-- back of the hand -->
  <path d="M465 462 C 560 438 680 428 790 440 C 815 470 820 560 800 600 C 720 640 590 640 465 628 Z" fill="${SK}"/>
  <path d="M465 600 C 590 612 720 612 800 590 L 800 600 C 720 640 590 640 465 628 Z" fill="${SK2}" opacity=".6"/>
  <path d="M560 470 C 640 462 700 462 760 470 M 575 520 C 650 515 710 515 770 522" stroke="${CR}" stroke-width="2.5" fill="none" opacity=".5"/>
  <path d="M 600 505 C 650 470 700 452 740 446" stroke="${SK2}" stroke-width="10" stroke-linecap="round" fill="none" opacity=".35"/>
  <circle cx="790" cy="486" r="16" fill="${SK2}" opacity=".45"/><circle cx="800" cy="540" r="14" fill="${SK2}" opacity=".35"/>
  <!-- index finger, straight: three segments, crease lines only, nail -->
  <path d="M740 454 C 760 446 776 446 790 452 L 1050 470 L 1205 480 L 1340 490 C 1372 492 1372 538 1340 540 L 1205 542 L 1050 548 L 790 542 C 770 546 750 546 740 540 Z" fill="${SK}"/>
  <path d="M 790 452 L 1050 470 L 1205 480 L 1340 490 C 1372 492 1372 538 1340 540 L 1205 542 L 1050 548 L 800 542" fill="none" stroke="rgba(150,90,60,.3)" stroke-width="2"/>
  <ellipse cx="792" cy="466" rx="24" ry="14" fill="#F6CCAA" opacity=".7"/>
  <path d="M780 528 L 1050 538 L 1205 536 L 1340 532 C 1360 532 1366 538 1340 540 L 1205 542 L 1050 548 L 780 540 Z" fill="${SK2}" opacity=".6"/>
  <path d="M1050 474 q -6 12 0 24 M 1205 484 q -6 11 0 22" stroke="${CR}" stroke-width="3" fill="none"/>
  <path d="M1300 492 C 1326 492 1344 498 1350 510 L 1300 508 Z" fill="${NL}"/>
  <!-- the R1: a slim grey zirconia band on the base segment, seen side-on -->
  <ellipse cx="897" cy="452" rx="17" ry="5" fill="#5E646D"/>
  <path d="M 880 452 Q 868 500 880 552 L 914 552 Q 902 500 914 452 Z" fill="url(#cuRing)"/>
  <path d="M 885 456 Q 874 500 885 548" stroke="#fff" stroke-opacity=".45" stroke-width="5" fill="none"/>
  <path d="M 880 552 Q 897 560 914 552" stroke="#5E646D" stroke-width="3" fill="none"/>
  <!-- the thumb (only its tip moves) -->
  <g id="cuThumb">
    <path id="cuThumbPath" fill="${SK}" d=""/>
    <path id="cuThumbLine" fill="none" stroke="rgba(150,90,60,.45)" stroke-width="2.5" d=""/>
    <path id="cuThumbNail" fill="${NL}" d=""/>
    <path id="cuThumbCrease" stroke="${CR}" stroke-width="3" fill="none" d=""/>
  </g>
  <g id="cuFx" fill="none" stroke="#F2A93B" stroke-linecap="round"></g>
  </g>
  </svg>`;
  D.closeup = function (t, evs = []) {
    const stage = document.getElementById('stage');
    if (!D._cu) {
      const w = document.createElement('div'); w.style.cssText = 'position:absolute;inset:0;z-index:3;display:none'; w.innerHTML = HAND_SVG; stage.appendChild(w);
      const l = document.createElement('div'); l.className = 'note cue'; l.style.cssText += 'left:140px;top:170px;font-size:44px;font-weight:700;z-index:3;display:none'; stage.appendChild(l);
      D._cu = { w, l, handle: w.querySelector('#cuHandle'), path: w.querySelector('#cuThumbPath'), nail: w.querySelector('#cuThumbNail'), crease: w.querySelector('#cuThumbCrease'), fx: w.querySelector('#cuFx') };
    }
    const C = D._cu;
    const e = evs.find(x => { const [a, b] = D.closeupWindow(x); return t >= a && t < b; });
    C.w.style.display = e ? 'block' : 'none'; C.l.style.display = e ? 'block' : 'none';
    if (!e) return false;
    C.handle.style.display = e.handle ? 'block' : 'none';   // hands full: the curled fingers hold the suitcase handle
    let d = 0, slide = 0;
    if (e.kind === 'tap') { const u = t - e.at; d = u < -0.06 ? 0 : u < 0 ? D.ease((u + 0.06) / 0.06) : u < 0.15 ? 1 : 1 - D.ease((u - 0.15) / 0.1); }   // drop 0.06 s, held 0.15 s (flattened), release 0.1 s
    if (e.kind === 'hold') d = D.ease((t - (e.at - 0.2)) / 0.2) * (1 - D.ease((t - (e.at + (e.dur || 0.8))) / 0.2));
    if (e.kind === 'swipe') { d = 0.6; slide = D.ease((t - (e.at - 0.15)) / 0.45); }
    // thumb: from the side of the hand (by the wrist) arching over the index, its pad landing on the ring's front face.
    // A tap moves the tip 5 px down and back up; a hold keeps it pressed; a swipe slides it along the ring.
    // at rest the pad just touches the ring's top edge; the thumb starts well inside the hand (no wedge at its base)
    const T0 = { x: 896, y: 431 + 7 * d + 22 * slide }, B0 = { x: 600, y: 520 }, Q0 = { x: 735, y: 392 };
    const at = (u) => ({ x: (1 - u) * (1 - u) * B0.x + 2 * u * (1 - u) * Q0.x + u * u * T0.x, y: (1 - u) * (1 - u) * B0.y + 2 * u * (1 - u) * Q0.y + u * u * T0.y });
    const L = [], R2 = [];   // the two sides of the thumb (the pad spreads a little when pressed)
    for (let i = 0; i <= 16; i++) { const u = i / 16, a1 = at(Math.max(0, u - 0.01)), a2 = at(Math.min(1, u + 0.01)), dx = a2.x - a1.x, dy = a2.y - a1.y, l = Math.hypot(dx, dy) || 1;
      const w = (64 - 18 * u) / 2 * (u > 0.82 ? 1 + 0.08 * d : 1), m = at(u); L.push([m.x - dy / l * w, m.y + dx / l * w]); R2.push([m.x + dy / l * w, m.y - dx / l * w]); }
    const tipA = Math.atan2(T0.y - at(0.9).y, T0.x - at(0.9).x), rr = 23 * (1 + 0.08 * d);
    let dd = `M ${L[0][0]} ${L[0][1]} ` + L.map(q => `L ${q[0].toFixed(1)} ${q[1].toFixed(1)}`).join(' ');
    dd += ` A ${rr} ${rr} 0 0 0 ${R2[16][0].toFixed(1)} ${R2[16][1].toFixed(1)} ` + R2.slice().reverse().map(q => `L ${q[0].toFixed(1)} ${q[1].toFixed(1)}`).join(' ') + ' Z';
    C.path.setAttribute('d', dd);
    // outline only from a third of the way along (no hard edge where the thumb joins the hand)
    C.line = C.line || C.w.querySelector('#cuThumbLine');
    C.line.setAttribute('d', `M ${L[5][0]} ${L[5][1]} ` + L.slice(6).map(q => `L ${q[0].toFixed(1)} ${q[1].toFixed(1)}`).join(' ') + ` A ${rr} ${rr} 0 0 0 ${R2[16][0].toFixed(1)} ${R2[16][1].toFixed(1)} ` + R2.slice(5).reverse().map(q => `L ${q[0].toFixed(1)} ${q[1].toFixed(1)}`).join(' '));
    const nx = T0.x - Math.cos(tipA) * 14, ny = T0.y - Math.sin(tipA) * 14;
    C.nail.setAttribute('d', `M ${nx - 14} ${ny - 16} q 18 -8 30 2 q -4 12 -24 12 z`);   // nail on the top of the tip
    const k = at(0.58); C.crease.setAttribute('d', `M ${k.x - 10} ${k.y - 24} q 8 22 2 46`);
    const cx = T0.x + 4, cy = T0.y + rr - 2;   // the contact point: the pad on the ring's front face
    let fx = '';
    if (e.kind === 'tap') { const k = (t - e.at) / 0.45; if (k > 0 && k < 1) [0, 0.3].forEach(o => { const q = k - o; if (q > 0) fx += `<circle cx="${cx}" cy="${cy}" r="${24 + 110 * q}" stroke-width="7" opacity="${(1 - q).toFixed(2)}"/>`; }); }
    if (e.kind === 'hold') { const k = D.clamp((t - e.at) / (e.dur || 0.8)); if (k > 0.03) { const a = -Math.PI / 2 + 6.283 * k, r = 92;
      fx += `<path d="M ${cx} ${cy - r} A ${r} ${r} 0 ${k > 0.5 ? 1 : 0} 1 ${cx + r * Math.cos(a)} ${cy + r * Math.sin(a)}" stroke-width="10"/>`; } }
    if (e.kind === 'swipe' && slide > 0.05) fx += `<path d="M 960 420 L 960 540 M 936 512 L 960 544 L 984 512" stroke-width="9" opacity="${Math.min(1, slide * 2).toFixed(2)}"/>`;   // down the ring's face, as the thumb moves
    C.fx.innerHTML = fx;
    C.l.textContent = e.kind === 'tap' ? 'tap the ring' : e.kind === 'hold' ? 'press and hold the ring, then talk' : 'scroll down on the ring';
    return true;
  };

  // ---- the glasses view (DOM, 576x288 spec geometry) ----
  D.hudCSS = `.hudwrap{position:absolute;width:756px;padding:20px 24px 30px;background:linear-gradient(#202733,#10141b);border-radius:38px 38px 64px 64px;box-shadow:0 22px 44px rgba(30,40,62,.28),inset 0 0 0 3px #343e4d;transform-origin:0 0}
   .hudlabel{display:flex;align-items:center;gap:12px;font-size:24px;letter-spacing:.3px;color:#c7d1de;margin:0 0 14px 6px;font-family:"Helvetica Neue",Arial,sans-serif}
   .hudlabel svg{width:44px;height:20px}
   .hud{position:relative;width:576px;height:288px;background:#000;color:#3CFA44;font-family:"Noto Sans",system-ui,sans-serif;font-size:21px;line-height:27px;overflow:hidden;transform:scale(1.3125);transform-origin:0 0;border-radius:4px;margin-bottom:90px}
   .hud .c{position:absolute;box-sizing:border-box;margin:0;white-space:pre}
   .bubble{position:absolute;padding:14px 26px 12px;border:3px solid #24324A;border-radius:36px;background:#ffffff;font-family:"Helvetica Neue",Arial,sans-serif;font-size:40px;font-weight:700;color:#24324A;white-space:nowrap;transform-origin:20% 100%;box-shadow:0 10px 24px rgba(30,40,62,.16)}
   .bubble::after{content:"";position:absolute;width:20px;height:20px;background:#ffffff;border-right:3px solid #24324A;border-bottom:3px solid #24324A;bottom:-13px;left:var(--tail,40px);transform:rotate(45deg)}
   .tag{position:absolute;left:28px;top:22px;font-size:26px;color:#5b6a80;font-family:"Helvetica Neue",Arial,sans-serif}
   .note{position:absolute;font-family:"Helvetica Neue",Arial,sans-serif;font-size:28px;color:#24324A}
   .cue{padding:6px 16px;border-radius:12px;background:rgba(255,255,255,.92);box-shadow:0 6px 16px rgba(30,40,62,.14)}`;
  // the glasses view, framed as one lens of the glasses (the bridge sticks out on the left)
  D.HUD_SCALE = 1.15;   // the corner glasses view is drawn 15% larger than the 1.3125x spec scale, so its text stays readable
  D.hudPanel = function (stage, x = 1920 - 20 - 804 * 1.15, y = 36, label = 'What the glasses show') {
    const dim = document.createElement('div'); dim.style.cssText = 'position:absolute;inset:0;background:#1a2230;opacity:0;z-index:4;pointer-events:none';
    stage.appendChild(dim);
    const w = document.createElement('div'); w.className = 'hudwrap'; w.style.left = x + 'px'; w.style.top = y + 'px'; w.style.zIndex = 5;
    w.innerHTML = `<div class="hudlabel"><svg viewBox="0 0 44 20"><g fill="none" stroke="#c7d1de" stroke-width="2.4"><path d="M3 7h13q1 0 1 2q0 7-7 7q-7 0-7-7q0-2 0-2z"/><path d="M28 7h13q0 0 0 2q0 7-7 7q-7 0-7-7q0-2 1-2z"/><path d="M17 9q5-4 10 0"/></g></svg>${label}</div><div class="hud"></div>`;
    stage.appendChild(w);
    const el = w.querySelector('.hud');
    D._hud = { wrap: w, dim, x, y }; w.style.transform = `scale(${D.HUD_SCALE})`;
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
  const hint = (h) => C(16, 249, h, 'opacity:.62');       // hints: one brightness for all (brighter than the app's dim level so they read in the video)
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
      const k = Math.min(4, Math.floor((t - t0 - hold) / 0.166) + 1) / 4;   // 4 steps of 166 ms: the stars go out, then the next step comes in
      return k >= 1 ? next : k < 0.5 ? layer(stars, 1 - 2 * k) : layer(next, k);   // never an empty frame between them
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

// ---- an iPhone-like phone screen (DOM): Dynamic Island, status bar, banner margins and radii in iPhone proportions ----
// w px wide; 1 pt = w / 393 (iPhone 15/16 logical width). Banners: 8 pt side margins, 24 pt corner radius, 12 pt padding,
// 38 pt app icon, 15 pt semibold title and 15 pt body; status bar text 17 pt semibold.
(function () {
  const D = window.DOT;
  D.phoneDOM = function (stage, left, top, w, time = '11:42') {   // time: the status-bar text (a carrier name on a lock screen)
    const pt = w / 393, h = Math.round(w * 2.17);
    const ph = document.createElement('div');
    ph.style.cssText = `position:absolute;left:${left}px;top:${top}px;width:${w + 14 * pt * 2}px;height:${h + 14 * pt * 2}px;border-radius:${68 * pt}px;background:#1d2129;box-shadow:0 ${20 * pt}px ${44 * pt}px rgba(30,40,62,.28)`;
    ph.innerHTML = `<div class="scr" style="position:absolute;left:${14 * pt}px;top:${14 * pt}px;width:${w}px;height:${h}px;border-radius:${55 * pt}px;overflow:hidden;background:#000;font-family:-apple-system,'Helvetica Neue',Arial,sans-serif">
      <div class="feed" style="position:absolute;inset:0"></div>
      <div style="position:absolute;left:0;right:0;top:0;height:${54 * pt}px;display:flex;align-items:center;justify-content:space-between;padding:${6 * pt}px ${30 * pt}px 0 ${34 * pt}px;box-sizing:border-box;color:#fff;font-weight:600;font-size:${17 * pt}px;z-index:3">
        <span>${time}</span><span style="display:flex;gap:${5 * pt}px;align-items:center"><svg width="${18 * pt}" height="${12 * pt}" viewBox="0 0 18 12"><g fill="#fff"><rect x="0" y="8" width="3" height="4" rx="1"/><rect x="5" y="5.5" width="3" height="6.5" rx="1"/><rect x="10" y="3" width="3" height="9" rx="1"/><rect x="15" y="0" width="3" height="12" rx="1"/></g></svg><svg width="${27 * pt}" height="${13 * pt}" viewBox="0 0 27 13"><rect x="0.5" y="0.5" width="23" height="12" rx="3.5" fill="none" stroke="#fff" stroke-opacity=".5"/><rect x="2" y="2" width="17" height="9" rx="2" fill="#fff"/><rect x="24.5" y="4.5" width="2" height="4" rx="1" fill="#fff" fill-opacity=".5"/></svg></span></div>
      <div style="position:absolute;left:50%;top:${11 * pt}px;width:${126 * pt}px;height:${37 * pt}px;margin-left:${-63 * pt}px;border-radius:${19 * pt}px;background:#000;z-index:4"></div>
      <div class="ban" style="position:absolute;left:${8 * pt}px;right:${8 * pt}px;top:${56 * pt}px;padding:${12 * pt}px ${14 * pt}px;border-radius:${24 * pt}px;background:rgba(245,245,247,.96);box-shadow:0 ${4 * pt}px ${18 * pt}px rgba(0,0,0,.25);display:flex;gap:${10 * pt}px;align-items:flex-start;opacity:0;z-index:5">
        <div class="ic" style="flex:none;width:${38 * pt}px;height:${38 * pt}px;border-radius:${9 * pt}px;background:#FF9F0A"></div>
        <div style="flex:1;min-width:0;color:#1c1c1e"><div style="display:flex;justify-content:space-between;font-size:${13 * pt}px;color:#6e6e73"><span class="app"></span><span class="when">now</span></div>
        <div class="tt" style="font-size:${15 * pt}px;font-weight:600;margin-top:${2 * pt}px"></div><div class="bd" style="font-size:${15 * pt}px;line-height:1.25"></div></div></div>
    </div>`;
    stage.appendChild(ph);
    const q = (c) => ph.querySelector('.' + c);
    return { el: ph, pt, w, h, feed: q('feed'), ban: q('ban'),
      banner(app, title, body, color, when) { q('app').textContent = app; if (when) q('when').textContent = when; q('tt').textContent = title; q('bd').textContent = body; if (color) q('ic').style.background = color; } };
  };
})();
