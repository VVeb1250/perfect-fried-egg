(() => {
const { N, TAU, ENV, clamp } = EggCore, $ = id => document.getElementById(id);

/* ---------- GYRO: the phone is the pan. Tilt it to tilt, twist it flat like a tray to spin ---------- */
const Gyro = (() => {
  const RAD = Math.PI / 180, DEAD = 2.5, FULL = 24, TWIST_DEAD = 10, TWIST_FULL = 38;
  let on = false, now = null, zero = null, out = { x: 0, y: 0, s: 0 }, wake = null, angle = 0;
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], unit = a => { const l = Math.hypot(...a) || 1; return a.map(v => v / l); };
  const screenAngle = () => (screen.orientation && screen.orientation.angle) ?? window.orientation ?? 0;
  function sample(e) {
    if (e.beta == null || e.gamma == null) return; // desktops send one empty event
    const a = (e.alpha || 0) * RAD, b = e.beta * RAD, c = e.gamma * RAD, ca = Math.cos(a), sa = Math.sin(a), cb = Math.cos(b), sb = Math.sin(b), cc = Math.cos(c), sc = Math.sin(c);
    // rows of the device-to-earth matrix (Z-X'-Y''); its last row gives gravity as the phone feels it
    const r0 = [ca * cc - sa * sb * sc, -cb * sa, ca * sc + cc * sa * sb], r1 = [cc * sa + ca * sb * sc, ca * cb, sa * sc - ca * cc * sb], down = [cb * sc, -sb, -cb * cc];
    const s = screenAngle() * RAD, right = [Math.cos(s), -Math.sin(s), 0], up = [Math.sin(s), Math.cos(s), 0]; // screen axes, in phone axes
    const hx = dot(r0, up), hy = dot(r1, up); // where the top of the screen points on a compass; rolling the phone does not move it
    if (screenAngle() !== angle) { angle = screenAngle(); zero = null; } // the picture turned, so start level again
    now = { down, right, head: Math.hypot(hx, hy) > .25 ? Math.atan2(hy, hx) : null }; if (!zero) level(); solve();
  }
  // However you are holding it right now counts as flat.
  function level() { if (!now) { zero = null; return; } const d = now.down, k = dot(now.right, d), ex = unit(now.right.map((v, i) => v - k * d[i])); zero = { ex, ey: cross(d, ex), head: now.head }; out = { x: 0, y: 0, s: 0 }; }
  function solve() {
    const x = Math.asin(clamp(dot(now.down, zero.ex), -1, 1)) / RAD, y = Math.asin(clamp(dot(now.down, zero.ey), -1, 1)) / RAD, d = Math.hypot(x, y), g = d < DEAD ? 0 : Math.min(1, (d - DEAD) / (FULL - DEAD)) / d;
    let h = now.head === null || zero.head === null ? 0 : (now.head - zero.head) / RAD; h = ((h + 180) % 360 + 360) % 360 - 180; const dead = TWIST_DEAD + d * .6, t = Math.abs(h) < dead ? 0 : Math.min(1, (Math.abs(h) - dead) / (TWIST_FULL - TWIST_DEAD)) * -Math.sign(h); // a tilting hand also turns a little, so ask for more
    out = { x: x * g, y: y * g, s: t };
  }
  const paint = () => { document.body.classList.toggle('gyro', on); $('gyro').textContent = 'Gyro: ' + (on ? 'เปิด' : 'ปิด'); $('gyro').setAttribute('aria-pressed', on); };
  const awake = async () => { try { if (on && !document.hidden && navigator.wakeLock) wake = await navigator.wakeLock.request('screen'); } catch { } }; // nobody touches the glass while tilting
  document.addEventListener('visibilitychange', awake);
  async function enable() { // must be called from a tap: iPhones ask for permission
    if (on) return true; const D = window.DeviceOrientationEvent; if (!D) return false;
    try { if (D.requestPermission && await D.requestPermission() !== 'granted') return false; } catch { return false; }
    now = zero = null; addEventListener('deviceorientation', sample);
    for (let i = 0; i < 18 && !now; i++) await new Promise(r => setTimeout(r, 50));
    if (!now) { removeEventListener('deviceorientation', sample); return false; } // blocked or no sensor
    on = true; paint(); awake(); return true;
  }
  function disable() { on = false; now = zero = null; out = { x: 0, y: 0, s: 0 }; removeEventListener('deviceorientation', sample); try { wake && wake.release(); } catch { } wake = null; paint(); }
  return { enable, disable, level, get on() { return on; }, get out() { return out; } };
})();

/* ---------- INPUT: produces an action, knows nothing about eggs ---------- */
const Input = (() => {
  const keys = new Set(), map = { ArrowUp: [0, -1], KeyW: [0, -1], ArrowDown: [0, 1], KeyS: [0, 1], ArrowLeft: [-1, 0], KeyA: [-1, 0], ArrowRight: [1, 0], KeyD: [1, 0] };
  let drag = null; const held = { cw: new Set(), ccw: new Set() };
  const paint = () => ['cw', 'ccw'].forEach(b => $(b).classList.toggle('on', held[b].size > 0));
  const clear = () => { keys.clear(); drag = null; held.cw.clear(); held.ccw.clear(); paint(); };
  addEventListener('keydown', e => { if (map[e.code] || e.code === 'Space') e.preventDefault(); keys.add(e.code); });
  addEventListener('keyup', e => keys.delete(e.code));
  addEventListener('blur', clear); document.addEventListener('visibilitychange', () => document.hidden && clear());
  const c = $('c');
  c.addEventListener('pointerdown', e => { if (!drag && !Gyro.on) { drag = { id: e.pointerId, x: e.clientX, y: e.clientY, dx: 0, dy: 0 }; c.setPointerCapture(e.pointerId); } });
  c.addEventListener('pointermove', e => { if (drag && e.pointerId === drag.id) { drag.dx = e.clientX - drag.x; drag.dy = e.clientY - drag.y; } });
  ['pointerup', 'pointercancel'].forEach(t => c.addEventListener(t, e => { if (drag && e.pointerId === drag.id) drag = null; }));
  ['cw', 'ccw'].forEach(b => {
    $(b).addEventListener('pointerdown', e => { held[b].add(e.pointerId); $(b).setPointerCapture(e.pointerId); paint(); });
    ['pointerup', 'pointercancel', 'lostpointercapture'].forEach(t => $(b).addEventListener(t, e => { held[b].delete(e.pointerId); paint(); }));
    $(b).addEventListener('contextmenu', e => e.preventDefault());
  });
  return {
    clear, get drag() { return drag; },
    read() {
      let x = 0, y = 0; for (const k of keys) if (map[k]) { x += map[k][0]; y += map[k][1]; }
      const l = Math.hypot(x, y); if (l) { const g = (keys.has('ShiftLeft') || keys.has('ShiftRight') ? 1 : .5) / l; x *= g; y *= g; }
      if (drag) { const d = Math.hypot(drag.dx, drag.dy), g = d < 6 ? 0 : Math.min(1, (d - 6) / 90) / d; x = drag.dx * g; y = drag.dy * g; }
      if (Gyro.on && !l) { x = Gyro.out.x; y = Gyro.out.y; }
      return { tx: x, ty: y, spin: (keys.has('KeyE') || held.cw.size ? 1 : 0) - (keys.has('KeyQ') || held.ccw.size ? 1 : 0) || (Gyro.on ? Gyro.out.s : 0) };
    }
  };
})();

/* ---------- SOUND: optional, reacts to events only ---------- */
const Sound = (() => {
  let ac, hiss, on = true;
  const init = () => {
    if (ac) return ac.resume(); const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
    ac = new AC(); const b = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate), d = b.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (Math.random() < .004 ? 1 : .25);
    const s = ac.createBufferSource(), f = ac.createBiquadFilter(); s.buffer = b; s.loop = true; f.type = 'highpass'; f.frequency.value = 2600; hiss = ac.createGain(); hiss.gain.value = 0; s.connect(f).connect(hiss).connect(ac.destination); s.start();
  };
  const tone = (f, d, v = .12, type = 'sine', to = f) => { if (!ac || !on) return; const o = ac.createOscillator(), g = ac.createGain(), t = ac.currentTime; o.type = type; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(to, t + d); g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(.0001, t + d); o.connect(g).connect(ac.destination); o.start(); o.stop(t + d); };
  return { init, tone, hiss: v => { if (hiss) hiss.gain.setTargetAtTime(on ? v : 0, ac.currentTime, .15); }, toggle: () => on = !on };
})();

/* ---------- DEVICE: what the player is really using right now ---------- */
const touch = matchMedia('(pointer: coarse)').matches;
const Device = (() => {
  let last = touch ? 'touch' : 'key';
  addEventListener('keydown', e => { if (!e.repeat) last = 'key'; }, true);
  addEventListener('pointerdown', e => { last = e.pointerType === 'mouse' ? (e.target.id === 'c' ? 'mouse' : last === 'touch' ? 'mouse' : last) : 'touch'; }, true);
  return { get now() { return last === 'key' ? 'key' : Gyro.on ? 'gyro' : last; } };
})();

/* ---------- ROUND: ready > (book > manual) > crack > cooking > (broken) > measuring > gag > verdict > tomorrow ---------- */
let phase = 'ready', since = 0, egg, report = null, best = 0, rounds = 0, hintText = '', hintLeft = 0, hintBad = false, acc = 0, ready3d = false, sheet = null, cert = null, seenGrip = false;
// Other systems subscribe here instead of editing the round: on('served', report => ...)
const listeners = {}, on = (t, f) => (listeners[t] ||= []).push(f), emit = (t, d) => (listeners[t] || []).forEach(f => f(d));
const go = p => {
  phase = p; since = 0; document.body.dataset.phase = p; $('pad').hidden = p !== 'cooking' && p !== 'manual'; $('serve').hidden = p === 'manual'; $('start').hidden = p !== 'ready'; $('result').hidden = p !== 'verdict'; $('again').hidden = p === 'ready' || p === 'manual' || p === 'book'; $('side').hidden = p === 'measuring' || p === 'gag'; $('book').hidden = p !== 'book';
  $('info').hidden = !['cooking', 'broken', 'ready'].includes(p); $('manual').hidden = p !== 'manual'; $('quote').hidden = true; if (p !== 'verdict') $('cert').hidden = true; sheet = p === 'verdict' ? $('result').getBoundingClientRect() : null;
};
const hint = (t, s, bad) => { hintText = t; hintLeft = s; hintBad = !!bad; };
const seedNow = () => (Math.random() * 2 ** 32) >>> 0;
function begin(next) { Input.clear(); egg = next; report = null; cert = null; acc = 0; hintLeft = 0; rounds++; if (ready3d) View.reset(); go('crack'); if (rounds > 1) since = .55; emit('eggTaken', egg); }
const newRound = () => begin(EggCore.createRound(seedNow()));          // full restart: day one, relaxed hand
const tomorrow = () => begin(EggCore.nextDay(egg, seedNow()));         // a new egg in the same hand
function startCooking() { Input.clear(); Gyro.level(); go('cooking'); emit('roundStarted', egg); }
function serve(auto) { if (phase !== 'cooking' || (!auto && egg.t < ENV.serveLock)) return; finish(auto); }
function finish(auto) { report = EggCore.judge(egg); report.auto = !!auto; Input.clear(); hintLeft = 0; go('measuring'); emit('served', report); }
function toGag() { if (!cert) makeCert(); go('gag'); }

/* ---------- JUDGEMENT: three measurements, one at a time, and nothing is told before that ---------- */
const STEP = 4, CARD = 2.85, TOTAL = 12, OVER = 14.9, ORDER = ['done', 'shape', 'center'], WHAT = ['ความสุก', 'รูปทรง', 'ศูนย์กลาง'];
const PARTY = [1.3, 2.0, 2.7, 2.5, 4.5]; // how long each result is taken in, from a cough to everything at once
const tierOf = r => r.omelette ? 0 : { fail: 0, pass: 1, gold: 2, near: 3, perfect: 4 }[r.rank];
const GAGS = { // seconds after contact: when the line lands, when it ends
  stab: { say: .55, end: 3.2, q: '“Needs ketchup.”' }, white: { say: 1.75, end: 3.7, q: '“ไม่กินไข่แดง”' }, flip: { say: 1.15, end: 3.1, q: '“ขอสุกสองด้าน”' }, yum: { say: 1.0, end: 3.0, q: '“อร่อย”' }, crunch: { say: 1.0, end: 3.0, q: '“กรอบดี”' },
  raw: { say: 1.3, end: 3.3, q: '“ยังไม่สุก”' }, toast: { say: 1.5, end: 3.5, q: '“เยิ้มดี”' }, ketchup: { say: 2.5, end: 4.6, q: '“Perfect.”' }
};
const kindOf = r => { const h = f => r.faults.includes(f); return r.omelette ? (r.success ? 'ketchup' : h('burnt') ? 'crunch' : 'raw') : h('broken') ? 'toast' : h('raw') && !h('burnt') ? 'raw' : h('burnt') ? 'crunch' : { perfect: 'stab', near: 'white', gold: 'flip', pass: 'white' }[r.rank] || 'yum'; };
const gag = () => { const k = kindOf(report), tier = tierOf(report), party = PARTY[tier]; return { k, kind: k, tier, party, t0: 1.15 + party + .45, ...GAGS[k] }; };
const SEAL = r => r.omelette ? null : { perfect: '完璧', near: '合格', gold: '合格', pass: '合格', fail: r.faults.includes('broken') ? '失格' : '不合格' }[r.rank];
const pct = v => v.toFixed(2) + '%', mark = v => v === null ? '?.??' : v.toFixed(2);
// a number whose digits stop one by one, left to right
const rolling = (text, t, at) => { let n = 0; return [...text].map(c => /\d/.test(c) ? (t < at[Math.min(n++, at.length - 1)] ? Math.floor(Math.random() * 10) : c) : c).join(''); };
function cards() { // what each judge is holding: [centre, shape, doneness]
  if (!report) return null; const all = phase === 'gag' || phase === 'verdict';
  return ['center', 'shape', 'done'].map((k, i) => { const n = 2 - i, t = since - n * STEP - CARD; if (!all && t < .04) return null; const v = report.scores[k], txt = mark(v), L = [.3, .5, .85]; return { text: all || v === null ? txt : txt === '10.00' ? (t < .85 ? rolling('9.99', t, L) : txt) : rolling(txt, t, L), bad: v !== null && v < 5 && (all || t > .85) }; });
}
const knock = (f = 900) => { Sound.tone(f, .05, .22, 'square', f * .5); Sound.tone(f * .33, .08, .2, 'triangle', 90); };
const thud = () => Sound.tone(62, .16, .34, 'sine', 40);

// moments on each timeline: [seconds, what happens]
const CUES = {
  crack: [[.76, () => { knock(1500); View.kick(.35); }], [1.0, () => { knock(1800); View.kick(.5); }], [1.42, () => Sound.tone(2400, .06, .12, 'square', 900)], [1.72, () => { Sound.tone(140, .22, .3, 'sine', 60); Sound.hiss(.22); View.steam(); }]],
  measuring: [
    ...[0, 1, 2].flatMap(n => [...[.35, .95, 1.45, 1.85, 2.15, 2.4, 2.6, 2.75].map(t => [n * STEP + t, thud]), [n * STEP + CARD, () => knock(700)], ...[.3, .5].map(t => [n * STEP + CARD + t, () => Sound.tone(760 + t * 400, .06, .1, 'square')]),
      [n * STEP + CARD + .85, () => { const v = report.scores[ORDER[n]]; if (v === null) Sound.tone(180, .4, .16, 'sawtooth', 120); else if (v >= 10) { Sound.tone(1318, .5, .13); Sound.tone(1976, .5, .09); } else if (v >= 5) Sound.tone(880, .22, .12); else { Sound.tone(150, .4, .22, 'triangle', 80); View.kick(.5); } }]]),
    ...[.02, .68, 1.34, 2.0].map(t => [t, () => knock(2100)]), [5.1, () => knock(1200)], [12.5, thud], [12.8, thud], [13.05, thud], [13.75, () => { if (SEAL(report)) { Sound.tone(90, .25, .4, 'triangle', 45); View.kick(.8); } }], [14.25, () => { knock(2600); flash = matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 1; makeCert(); }]],
  gag: [[.42, () => Sound.tone(300, .22, .16, 'sawtooth', 1400)], [.95, () => knock(700)], [1.2, () => { const t = gag().tier; if (t === 4) [523, 659, 784, 1046, 1318].forEach((f, i) => Sound.tone(f, 1.6, .09, 'triangle', f)); else if (t === 2) [523, 784].forEach(f => Sound.tone(f, .7, .1, 'triangle')); else if (t === 0 && !report.omelette) { Sound.tone(210, .09, .16, 'sawtooth', 150); } }], [1.45, () => { if (gag().tier === 0 && !report.omelette) Sound.tone(190, .12, .16, 'sawtooth', 120); }],
    ...Array.from({ length: 8 }, (_, i) => [1.4 + i * .34, () => { const t = gag().tier; if (t === 4) { Sound.tone(90 + i * 13, .3, .22, 'triangle', 40); Sound.tone(1200 + i * 190, .25, .05, 'sine', 600); } else if (t === 2 || t === 1 && i % 2) knock(1500); }])]
};
let flash = 0;
on('eggTaken', () => Sound.hiss(0));
on('roundStarted', e => { Sound.tone(880, .9); e.day > 1 ? hint('วันนี้ไข่แดงแตก ก็ทอดต่อได้', 5) : hint('ทำให้เป๊ะ', 2.5); });
on('served', () => { Sound.tone(660, 1.1); Sound.hiss(0); });
on('yolkBroken', () => { Sound.tone(190, .4, .25, 'triangle', 50); View.kick(); hint('แตก!!', 3, true); });
on('letGo', () => { Sound.tone(330, 1.2, .14, 'sine', 494); hint('งั้นเป็นไข่เจียว', 4); });
on('whiteSmeared', () => { Sound.tone(150, .18, .08, 'triangle', 90); if (egg.t < 45) hint(egg.grip > .25 ? 'มือเกร็ง เอียงแรงเกินไปแล้ว' : 'ไข่ขาวย้วย!', 2, true); });
on('burning', () => hint('ไหม้แล้ว!!', 3, true));

/* ---------- MANUAL: three things, done for real, on whatever you are holding ---------- */
const MAN_ENV = { ...ENV, cookTime: 1e9, breakSpeed: 99, strainTime: 1e9, gripCost: 0, gripStroke: 0 };
const manual = { step: 0, hold: 0, a0: 0, done: 0, shown: '' };
let known = false; try { known = localStorage.getItem('egg-manual') === '47'; } catch { }
const VERB = { key: ['กดลูกศรที่กะพริบ', 'กดลูกศรฝั่งตรงข้าม', 'กด Q หรือ E ค้าง'], gyro: ['เอียงมือถือตามภาพ', 'เอียงกลับก่อนถึงกลาง', 'บิดมือถือเหมือนหมุนถาด'], touch: ['ลากนิ้วบนกระทะตามภาพ', 'ลากกลับฝั่งตรงข้าม', 'กดปุ่มหมุนค้าง'], mouse: ['ลากเมาส์บนกระทะตามภาพ', 'ลากกลับฝั่งตรงข้าม', 'กดปุ่มหมุนค้าง'] };
const WHY = ['พาไข่แดงเข้ากลาง', 'หยุดไข่แดงให้นิ่ง', 'หมุนกระทะให้สุกทั่ว'], NOTE = ['ไข่แดงไหลไปทางที่เอียง', 'ปล่อยเฉยๆ มันไหลเลย', 'หมุนแล้วไข่แดงจะถูกเหวี่ยงออก'];
const BOOK = [['ไข่กลมเป๊ะ', 'ไหม้เป็นบางส่วน ไข่แดงเยื้อง', [1, 0, 0]], ['ไข่แดงตรงเป๊ะ', 'ไข่ขาวเบี้ยว และยังดิบ', [0, 1, 0]], ['สุกเป๊ะ', 'ไข่ขาวเบี้ยว ไข่แดงเยื้อง', [0, 0, 1]]]; let bookDrawn = false;
function bookEgg(n) { // each is faultless in exactly one way
  const s = EggCore.createRound(60 + n), w = s.white; w.x = w.y = 0; s.hot = .7; for (let i = 0; i < N; i++) { const a = i / N * TAU; w.edge[i] = .6 * (n === 0 ? 1 : 1 + .13 * Math.cos(2 * a + n) + .1 * Math.cos(3 * a + n * 2)); w.cook[i] = n === 0 ? 1.1 + .48 * clamp(Math.cos(a - .7) * 1.6, 0, 1) : n === 1 ? .26 : 1.1; }
  const m = EggCore.measure(s); s.yolk.x = n === 0 ? -.24 : n === 1 ? m.cx : .22; s.yolk.y = n === 0 ? .14 : n === 1 ? m.cy : -.2; s.yolk.vx = s.yolk.vy = 0; return s;
}
function openBook() {
  go('book'); if (bookDrawn) return; bookDrawn = true; const tick = v => v ? '<b class="y">✓</b>' : '<b class="n">✕</b>';
  $('pages').innerHTML = BOOK.map((b, n) => `<figure><canvas width="420" height="420" id="egg${n}"></canvas><figcaption><strong>${b[0]}</strong><span>แต่${b[1]}</span><em><i>${tick(b[2][0])}กลม</i> <i>${tick(b[2][1])}ศูนย์กลาง</i> <i>${tick(b[2][2])}สุก</i></em></figcaption></figure>`).join('') + '<figure class="none"><div>?</div><figcaption><strong>ครบทั้งสามอย่าง</strong><span>ยังไม่มีผู้ใดทำสำเร็จ</span></figcaption></figure>';
  if (ready3d && !window.__eggNoDraw) BOOK.forEach((_, n) => View.snap(bookEgg(n), { el: 1.05, need: 1.75 }, 420, gl => $('egg' + n).getContext('2d').drawImage(gl, 0, 0)));
}
function startManual() { Input.clear(); egg = EggCore.createRound(47); egg.yolk.x = -.36; egg.yolk.y = .1; Object.assign(manual, { step: 0, hold: 0, done: 0, shown: '' }); if (ready3d) View.reset(); go('manual'); Gyro.level(); }
function endManual() { known = true; try { localStorage.setItem('egg-manual', '47'); } catch { } newRound(); }
function runManual(dt) {
  acc += dt; while (acc >= DT) { acc -= DT; EggCore.step(egg, Input.read(), DT, MAN_ENV); }
  const m = EggCore.measure(egg), p = EggCore.rot(egg.yolk.x - m.cx, egg.yolk.y - m.cy, egg.pan.a), w = EggCore.rot(egg.yolk.vx, egg.yolk.vy, egg.pan.a), sp = Math.hypot(...w), s = manual.step, dev = Device.now;
  if (manual.done > 0) { manual.done -= dt; if (manual.done <= 0) { manual.step++; manual.hold = 0; manual.a0 = egg.pan.a; if (manual.step > 2) return endManual(); if (manual.step === 2) Input.clear(); } }
  else { const good = s === 0 ? m.offset < .16 : s === 1 ? m.offset < .15 && sp < .09 : Math.abs(egg.pan.a - manual.a0) > 2.2; manual.hold = good ? manual.hold + dt : 0; if (manual.hold > (s === 1 ? .3 : 0)) { manual.done = s === 0 ? .01 : .8; if (s) Sound.tone(988, .25, .12); } }
  let x = -(p[0] + w[0] * .9), y = -(p[1] + w[1] * .9); const l = Math.hypot(x, y), k = l < .04 || s === 2 ? 0 : 1 / l; x *= k; y *= k; const d = $('demo'); d.style.setProperty('--x', x.toFixed(2)); d.style.setProperty('--y', y.toFixed(2));
  d.querySelectorAll('[data-k]').forEach(e => { const q = e.dataset.k; e.classList.toggle('on', q === 'L' ? x < -.38 : q === 'R' ? x > .38 : q === 'U' ? y < -.38 : q === 'D' ? y > .38 : s === 2); });
  const key = dev + manual.step + (manual.done > 0 && s); if (key === manual.shown || manual.step > 2) return; manual.shown = key; const i = manual.step;
  $('mstep').textContent = `ขั้นที่ ${i + 1}/3 ${WHY[i]}`; $('mdo').textContent = manual.done > 0 && s ? 'ผ่าน' : VERB[dev][i]; $('mnote').textContent = NOTE[i]; $('manual').classList.toggle('pass', manual.done > 0 && s > 0); d.className = dev + ' s' + i;
  d.innerHTML = dev === 'key' ? (i < 2 ? '<kbd data-k="U">↑</kbd><kbd data-k="L">←</kbd><kbd data-k="D">↓</kbd><kbd data-k="R">→</kbd>' : '<kbd data-k="S">Q</kbd><kbd data-k="S">E</kbd>') : dev === 'gyro' ? '<div class="phone"><i></i></div>' : i < 2 ? '<div class="stick"><i></i></div>' : '<div class="press">↻</div>'; document.body.classList.toggle('showspin', i === 2);
}

const noGyro = () => hint('อ่าน gyro ไม่ได้ ลากนิ้วบนกระทะแทน', 4); let starting = false;
// On a phone the first tap turns the gyro on; without one, dragging works as before.
async function firstRound(lesson) { if (starting) return; starting = true; if (touch) await Gyro.enable(); starting = false; if (phase !== 'ready') return; lesson ? openBook() : newRound(); }
const pressGo = () => {
  Sound.init(); if (!$('cert').hidden) { $('cert').hidden = true; return; }
  if (phase === 'ready') firstRound(!known); else if (phase === 'book') startManual(); else if (phase === 'manual') endManual(); else if (phase === 'crack') { if (since > .15) startCooking(); } else if (phase === 'cooking') serve(false);
  else if (phase === 'measuring') { if (since < .3) return; const b = [...[0, 1, 2].flatMap(n => [n * STEP + CARD, (n + 1) * STEP]), 13.7, OVER].find(t => t > since + .12); b === undefined || b === OVER ? toGag() : since = b; }
  else if (phase === 'gag') { const t0 = gag().t0; if (since < t0 - .6 && since > .4) since = t0 - .5; else if (since > t0 + .3) showVerdict(); } else if (phase === 'verdict' && since > .5) tomorrow();
};
const mute = () => { const v = Sound.toggle(); $('mute').textContent = 'เสียง: ' + (v ? 'เปิด' : 'ปิด'); $('mute').setAttribute('aria-pressed', !v); };
addEventListener('keydown', e => {
  if (e.repeat) return;
  if (e.code === 'Space' || (e.code === 'Enter' && !(e.target instanceof HTMLButtonElement))) { e.preventDefault(); pressGo(); }
  if (e.code === 'Escape') { if (!$('cert').hidden) $('cert').hidden = true; else if (phase === 'manual' || phase === 'book') endManual(); }
  if (e.code === 'KeyR' && !e.ctrlKey && !e.metaKey && !['ready', 'manual', 'book'].includes(phase)) newRound();
  if (e.code === 'KeyM') mute();
});
addEventListener('keyup', e => { if (e.code === 'Space') e.preventDefault(); }); // a focused button must not also click
$('gyro').hidden = !touch; $('gyro').onclick = async () => { if (Gyro.on) return Gyro.disable(); if (await Gyro.enable()) Input.clear(); else noGyro(); };
$('level').onclick = () => Gyro.level();
$('mute').onclick = mute; $('begin').onclick = $('retry').onclick = pressGo; $('serve').onclick = () => serve(false);
$('lesson').onclick = () => { Sound.init(); firstRound(true); }; $('skip').onclick = $('bskip').onclick = () => endManual(); $('practice').onclick = () => { Sound.init(); startManual(); };
$('again').onclick = () => { $('again').blur(); Sound.init(); newRound(); };
$('c').addEventListener('click', () => { if (['measuring', 'crack', 'gag'].includes(phase)) pressGo(); });

/* ---------- PROOF: the picture people will want to show someone ---------- */
$('proof').onclick = () => { if (!cert) makeCert(); $('shot').src = cert.toDataURL('image/jpeg', .92); $('cert').hidden = false; $('certmsg').textContent = ''; };
$('cclose').onclick = () => { $('cert').hidden = true; };
let downloads = null; (async () => { try { downloads = await window.claude?.use?.('downloads'); } catch { } })();
$('save').onclick = () => cert.toBlob(async b => {
  const name = `egg-day${report.day}.jpg`, say = t => { $('certmsg').textContent = t; };
  try { const f = new File([b], name, { type: 'image/jpeg' }); if (touch && navigator.canShare && navigator.canShare({ files: [f] })) return await navigator.share({ files: [f] }); } catch (e) { if (e && e.name === 'AbortError') return; }
  if (window.claude?.use) { if (!downloads) return say('บันทึกตรงนี้ไม่ได้ แคปหน้าจอได้เลย'); try { await downloads.save({ filename: name, data: b }); say('บันทึกแล้ว'); } catch { say('ยังไม่ได้บันทึก แคปหน้าจอได้เลย'); } return; }
  const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); say('บันทึกแล้ว');
}, 'image/jpeg', .92);
function seal(x, k, size, rot = -.16) { // k = text, drawn on context x at the origin
  const n = k.length, w = size * 1.5, h = size * (n + .5); x.save(); x.rotate(rot); x.strokeStyle = x.fillStyle = '#d2241b'; x.lineWidth = size * .11; x.fillStyle = 'rgba(255,253,245,.86)'; x.beginPath(); x.roundRect(-w / 2, -h / 2, w, h, size * .16); x.fill(); x.stroke(); x.fillStyle = '#d2241b'; x.font = `900 ${size}px Hanko,"Noto Serif JP","Hiragino Mincho ProN","Yu Mincho",serif`; x.textAlign = 'center'; x.textBaseline = 'middle'; [...k].forEach((c, i) => x.fillText(c, 0, (i - (n - 1) / 2) * size * 1.02 + size * .04)); x.restore();
}
const MISSING = 'ส่วนที่ขาด 0.01%: อยู่ระหว่างสอบสวน';
function makeCert() {
  const r = report, c = document.createElement('canvas'), x = c.getContext('2d'); c.width = 1080; c.height = 1640; const put = (t, px, py, size, w = 500, al = 'center', col = '#1b1b1b') => { x.font = `${w} ${size}px Kanit,"Noto Sans Thai",sans-serif`; x.textAlign = al; x.textBaseline = 'alphabetic'; x.fillStyle = col; x.fillText(t, px, py); };
  x.fillStyle = '#fffdf5'; x.fillRect(0, 0, 1080, 1640); x.strokeStyle = '#1b1b1b'; x.lineWidth = 8; x.strokeRect(28, 28, 1024, 1584); x.lineWidth = 2; x.strokeRect(44, 44, 992, 1552);
  put(r.rank === 'fail' ? 'ใบแจ้งความไม่เป๊ะ' : 'ใบรับรองความเป๊ะ', 540, 142, 82, 800); put(`ไข่ดาวนัดชิง วันที่ ${r.day}`, 540, 196, 36);
  x.fillStyle = '#24272a'; x.fillRect(90, 226, 900, 900); if (ready3d && !window.__eggNoDraw) View.snap(egg, { need: 1.85 }, 900, gl => x.drawImage(gl, 90, 226, 900, 900)); x.strokeStyle = '#1b1b1b'; x.lineWidth = 5; x.strokeRect(90, 226, 900, 900);
  put('PERFECTION', 92, 1198, 46, 800, 'left'); put(r.omelette ? 'วัดไม่ได้' : pct(r.perfect), 84, 1356, r.omelette ? 150 : 176, 800, 'left', r.success ? '#1b1b1b' : '#d2241b');
  ORDER.forEach((k, i) => { put('กรรมการ' + WHAT[i], 92, 1420 + i * 46, 34, 500, 'left'); put(mark(r.scores[k]), 560, 1420 + i * 46, 34, 800, 'right'); });
  put(r.perfect >= 99.99 ? MISSING : r.omelette ? 'กรรมการ 3 ท่านงง' : r.rank === 'fail' ? 'กรรมการ 3 ท่านไม่รับรอง' : 'กรรมการ 3 ท่านรับรอง', 540, 1566, 32); const k = SEAL(r); if (k) { x.save(); x.translate(880, 1170); seal(x, k, k.length > 2 ? 84 : 104); x.restore(); }
  cert = c;
}

const ADVICE = {
  broken: 'ไข่แดงชนขอบไข่ขาวแรงหรือนานเกินไป', offcenter: 'ไข่แดงไม่อยู่กลาง เอียงสวนให้ตรงจังหวะ แล้วเช็กอีกครั้งหลังหมุน',
  misshapen: 'ไข่ขาวไม่กลม เอียงเบากว่านี้ หรือหมุนเกลี่ยก่อนไข่เซ็ตตัว', burnt: 'ไหม้ เสิร์ฟเร็วขึ้น หรือหมุนให้พ้นจุดร้อน', raw: 'ยังดิบ รอให้นานขึ้น และหมุนให้ทุกด้านผ่านจุดร้อน',
  low: 'ไม่มีจุดที่พัง แต่ยังไม่ดีพอสักอย่าง', pass: 'ผ่าน เหรียญทองเริ่มที่ 90%', gold: 'เหรียญทอง กรรมการปรบมือ ลูกค้าไม่ได้สังเกต', near: 'ใกล้มาก ใกล้จนน่าแก้อีกนิด', perfect: MISSING, omelette: 'ไม่มีอะไรให้วัด และไม่มีใครถาม'
};
function showVerdict() {
  const r = report, om = r.omelette, has = f => r.faults.includes(f); best = Math.max(best, r.success && r.perfect || 0); if (!cert) makeCert();
  $('rank').textContent = om ? (r.success ? 'ไข่เจียว' : 'ไข่เจียวพัง') : { perfect: 'สูงสุดที่วัดได้', near: 'อีกนิดเดียว', gold: 'เหรียญทอง', pass: 'ผ่าน', fail: has('broken') ? 'ตัดสิทธิ์' : 'โดนดุ' }[r.rank];
  $('total').textContent = om ? (r.success ? 'อร่อย' : 'กินไม่ได้') : pct(r.perfect); $('total').className = om ? 'txt' : ''; $('result').classList.toggle('fail', !r.success); const gp = Math.round(r.grip * 100);
  $('rows').innerHTML = [...ORDER.map((k, i) => [WHAT[i], mark(r.scores[k]), r.scores[k] !== null && r.scores[k] < 5]), ['มือเกร็ง', gp + '%', gp >= 50]].map(x => `<li class="${x[2] ? 'bad' : ''}"><span>${x[0]}</span><b>${x[1]}</b></li>`).join('');
  $('advice').textContent = ADVICE[r.faults[0] || (r.rank === 'fail' ? 'low' : r.rank)] + (gp >= 30 ? ' มือจะยังเกร็งถึงพรุ่งนี้' : '') + (!om && best && r.rank !== 'perfect' ? ` (ดีที่สุด ${pct(best)})` : '');
  go('verdict'); $('result').scrollTop = 0;
}

/* ---------- LOOP ---------- */
let last = performance.now(), slow = 0, dpr = Math.min(1.75, devicePixelRatio || 1); const DT = 1 / 120;
function tick(dt) {
  const was = since, at = phase; since += dt; hintLeft -= dt; flash = Math.max(0, flash - dt * 3.2);
  for (const [t, f] of CUES[at] || []) if (was < t && since >= t && since - t < .6) f();
  if (phase === 'manual') return runManual(dt);
  if (phase === 'crack') { if (since > 2.6) startCooking(); return; }
  if (phase === 'cooking' || phase === 'broken') {
    acc += dt;
    while (acc >= DT && (phase === 'cooking' || phase === 'broken')) {
      acc -= DT;
      const act = phase === 'cooking' ? Input.read() : { tx: 0, ty: 0, spin: 0 }; // action
      for (const e of EggCore.step(egg, act, DT)) { emit(e.type, e); if (e.type === 'yolkBroken') go('broken'); } // consequence
      if (phase === 'cooking' && egg.t >= ENV.roundSeconds) finish(true);
    }
    if (phase !== 'measuring') Sound.hiss(.05 + .05 * Math.abs(egg.pan.w) / ENV.spinMax);
    if (!seenGrip && egg.grip > .3 && !egg.omelette) { seenGrip = true; hint('มือเริ่มเกร็ง ปล่อยมือก่อน', 3.5, true); }
  }
  if (phase === 'broken' && since > 2) finish(false);
  if (phase === 'measuring' && since > OVER) toGag();
  if (phase === 'gag') { const k = gag(), e = since - k.t0; if (was < k.t0 && since >= k.t0) { if (k.k === 'stab') { Sound.tone(120, .25, .35, 'triangle', 40); View.kick(.7); } else if (k.k === 'ketchup') Sound.tone(110, 1.3, .12, 'sawtooth', 190); else knock(500); } $('quote').hidden = e < k.say || e > k.end; if ($('quote').textContent !== k.q) $('quote').textContent = k.q; if (e > k.end + .25) showVerdict(); }
}
function frame(now) {
  const real = (now - last) / 1000, dt = clamp(real, 0, .1); last = now; tick(dt);
  if (ready3d && !window.__eggNoDraw) {
    const gg = phase === 'gag' ? { ...gag(), t: since } : phase === 'verdict' ? { ...gag(), t: 90 } : null; View.draw(egg, { phase, since, report, cards: cards(), live: report ? report.measure : EggCore.measure(egg), sheet, gag: gg }, dt, now / 1000); overlay();
    slow = real > .028 && real < .5 ? slow + 1 : Math.max(0, slow - .5); if (slow > 50 && dpr > .75) { dpr = Math.max(.75, dpr * .8); slow = 0; layout(); } // weaker machines trade sharpness for speed
  }
  const live = phase === 'cooking' || phase === 'broken', left = live ? Math.max(0, Math.ceil(ENV.roundSeconds - egg.t)) : 60, set = (id, t) => { if ($(id).textContent !== t) $(id).textContent = t; };
  set('clock', '' + left); $('clock').classList.toggle('late', left <= 18); set('day', 'วันที่ ' + egg.day); $('grip').querySelector('b').style.transform = `scaleX(${egg.grip.toFixed(3)})`; $('grip').setAttribute('aria-valuenow', Math.round(egg.grip * 100));
  if (phase === 'ready') set('ctl', { key: 'ลูกศรเอียง  Q E หมุน  Space เสิร์ฟ', mouse: 'ลากเมาส์เพื่อเอียง มีปุ่มหมุนและเสิร์ฟ', touch: 'เอียงมือถือ หรือลากนิ้ว', gyro: 'เอียงมือถือ บิดเพื่อหมุน' }[Device.now]);
  const lock = phase === 'cooking' && egg.t < ENV.serveLock; if ($('serve').disabled !== lock) $('serve').disabled = lock;
  if (Gyro.on) { const o = Gyro.out; $('level').firstElementChild.firstElementChild.style.transform = `translate(${(o.x * 13).toFixed(1)}px,${(o.y * 13).toFixed(1)}px) rotate(${(o.s * 70).toFixed(0)}deg)`; }
  const h = hintLeft > 0 && live; $('hint').classList.toggle('off', !h); $('hint').classList.toggle('bad', hintBad); if (h) set('hint', hintText);
  requestAnimationFrame(frame);
}

/* ---------- OVERLAY: what the chef sees, what the panel measures, the touch stick ---------- */
const cv = $('c'); let g = cv.getContext('2d'), W, H, D;
function layout() { W = innerWidth; H = innerHeight; D = Math.min(2, devicePixelRatio || 1); cv.width = W * D; cv.height = H * D; if (ready3d) View.resize(W, H, dpr); if (phase === 'verdict') sheet = $('result').getBoundingClientRect(); }
addEventListener('resize', layout);
const lerp = (a, b, t) => a + (b - a) * t, ease = t => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
const ring = (cx, cy, r, from = 0, to = 1) => { g.beginPath(); for (let i = 0; i <= 60; i++) { const a = -Math.PI / 2 + TAU * lerp(from, to, i / 60), p = View.project(cx + Math.cos(a) * r, cy + Math.sin(a) * r, .015); i ? g.lineTo(...p) : g.moveTo(...p); } };
const line = (a, b) => { g.beginPath(); g.moveTo(...a); g.lineTo(...b); g.stroke(); };
const label = (t, x, y, size, col, al = 'center') => { g.font = `800 ${size}px Kanit,sans-serif`; g.textAlign = al; g.textBaseline = 'middle'; g.lineJoin = 'round'; g.lineWidth = size * .24; g.strokeStyle = '#1b1b1b'; g.strokeText(t, x, y); g.fillStyle = col; g.fillText(t, x, y); };
function overlay() {
  g.setTransform(D, 0, 0, D, 0, 0); g.clearRect(0, 0, W, H); if (phase === 'crack') aimEgg(); else if (phase === 'cooking' && !egg.omelette) eye(); else if (phase === 'measuring') inspect(); else if (phase === 'gag') partyOverlay();
  const d = Input.drag; if (d && (phase === 'cooking' || phase === 'manual')) { const c = (r, w) => { g.beginPath(); g.arc(d.x, d.y, r, 0, TAU); g.lineWidth = w; g.stroke(); }; g.strokeStyle = 'rgba(27,27,27,.75)'; c(96, 6); g.strokeStyle = '#fff'; c(96, 3); g.setLineDash([6, 6]); c(6 + 90 * ENV.hardTilt, 2); g.setLineDash([]); const l = Math.hypot(d.dx, d.dy) || 1, q = Math.min(1, 96 / l); g.fillStyle = '#ffb400'; g.strokeStyle = '#1b1b1b'; g.lineWidth = 3; g.beginPath(); g.arc(d.x + d.dx * q, d.y + d.dy * q, 17, 0, TAU); g.fill(); g.stroke(); }
}
// Cracking an egg, planned like a bridge.
function aimEgg() {
  const t = since; if (t > 1.75) return; const C = View.project(egg.yolk.x, egg.yolk.y, .05), R = Math.min(W, H) * .07, al = ease(t / .4) * (1 - ease((t - 1.5) / .25)); g.globalAlpha = al; g.strokeStyle = '#e0231a'; g.lineWidth = 2.5; g.beginPath(); g.arc(...C, R, 0, TAU); g.stroke(); line([C[0] - R * 1.6, C[1]], [C[0] + R * 1.6, C[1]]); line([C[0], C[1] - R * 1.2], [C[0], C[1] + R * 1.2]);
  const n = t < .76 ? 'มุมตอก 45.0°' : t < 1.0 ? 'ครั้งที่ 1' : t < 1.42 ? 'ครั้งที่ 2' : 'ปล่อย'; label(n, C[0], C[1] + R * 1.9, Math.max(18, R * .5), '#fff'); g.globalAlpha = 1;
}
// Strength and shadow in one picture: it marks every flaw, and never says how big it is or whether it matters.
function eye() {
  const m = EggCore.measure(egg), k = egg.grip, C = View.project(m.cx, m.cy, .05), Y = View.project(egg.yolk.x, egg.yolk.y, .19), al = .22 + .6 * k; g.lineCap = 'round';
  g.strokeStyle = `rgba(0,120,200,${.28 + .4 * k})`; g.lineWidth = 2; g.setLineDash([7, 7]); ring(m.cx, m.cy, m.radius); g.stroke(); g.setLineDash([]); line(View.project(m.cx - .1, m.cy), View.project(m.cx + .1, m.cy)); line(View.project(m.cx, m.cy - .1), View.project(m.cx, m.cy + .1));
  if (m.rough > .012) { g.strokeStyle = `rgba(224,35,26,${al * .85})`; g.lineWidth = 2 + 2 * k; for (let i = 0; i < N; i += 2) { const a = i / N * TAU, x = egg.white.x + Math.cos(a) * egg.white.edge[i], y = egg.white.y + Math.sin(a) * egg.white.edge[i], r = Math.hypot(x - m.cx, y - m.cy); if (Math.abs(r / m.radius - 1) > .035) { const q = m.radius / r; line(View.project(x, y, .04), View.project(m.cx + (x - m.cx) * q, m.cy + (y - m.cy) * q, .04)); } } }
  if (m.offset > .008) { g.strokeStyle = `rgba(224,35,26,${al})`; g.lineWidth = 2 + 4 * k; line(C, Y); }
}
// One instrument at a time, each with its own way of keeping you waiting.
function inspect() {
  const n = Math.floor(since / STEP), p = since % STEP; if (n < 3) { if (p < CARD) { [doneness, roundness, centering][n](p); heading(n, p); } else heading(n, 9); } else grandTotal(since - TOTAL);
  if (flash > 0) { g.fillStyle = `rgba(255,255,255,${flash * .85})`; g.fillRect(0, 0, W, H); }
}
function heading(n, p) { const s = Math.max(22, Math.min(W, H) * .052), q = ease(p / .25); g.globalAlpha = q; label(`การตรวจที่ ${n + 1} ${WHAT[n]}`, 18 - (1 - q) * 40, 18 + s * .7, s, '#fff', 'left'); g.globalAlpha = 1; }
let needle = 0, trace = [];
function doneness(p) { // thermometer: the needle overshoots before it tells the truth
  const u = Math.min(W, H), R = Math.min(u * .3, 170), x = W / 2, y = H - R * .16, q = View.probe(egg, p), A = c => Math.PI + clamp(c / 1.8, 0, 1) * Math.PI, lo = ENV.doneLow, hi = ENV.doneHigh, hold = q.u, over = q.cook + (q.last ? .42 : .2) * Math.exp(-hold * (q.last ? 3.6 : 6)) * Math.cos(hold * (q.last ? 19 : 14)); needle += (Math.max(0, over) - needle) * .35;
  g.lineWidth = 5; g.strokeStyle = '#1b1b1b'; g.fillStyle = '#fffdf5'; g.beginPath(); g.arc(x, y, R * 1.08, Math.PI, TAU); g.lineTo(x + R * 1.08, y + R * .3); g.lineTo(x - R * 1.08, y + R * .3); g.closePath(); g.fill(); g.stroke(); const band = (a, b, c) => { g.strokeStyle = c; g.lineWidth = R * .2; g.lineCap = 'butt'; g.beginPath(); g.arc(x, y, R * .84, A(a), A(b)); g.stroke(); }; band(0, lo, '#9fdcf5'); band(lo, hi, '#ffb400'); band(hi, 1.8, '#d2241b');
  g.strokeStyle = '#1b1b1b'; for (let i = 0; i <= 36; i++) { const a = A(i * .05), l = i % 4 ? .07 : .14; g.lineWidth = i % 4 ? 1.5 : 3; line([x + Math.cos(a) * R * .94, y + Math.sin(a) * R * .94], [x + Math.cos(a) * R * (.94 - l), y + Math.sin(a) * R * (.94 - l)]); }
  g.fillStyle = '#1b1b1b'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = `800 ${Math.max(13, R * .13)}px Kanit,sans-serif`; for (const [c, t] of [[lo / 2, 'ดิบ'], [(lo + hi) / 2, 'พอดี'], [(hi + 1.8) / 2, 'ไหม้']]) g.fillText(t, x + Math.cos(A(c)) * R * .58, y + Math.sin(A(c)) * R * .58);
  const a = A(needle) + (Math.random() - .5) * .012; g.strokeStyle = '#1b1b1b'; g.lineWidth = R * .045; g.lineCap = 'round'; line([x - Math.cos(a) * R * .12, y - Math.sin(a) * R * .12], [x + Math.cos(a) * R * .86, y + Math.sin(a) * R * .86]); g.beginPath(); g.arc(x, y, R * .09, 0, TAU); g.fillStyle = '#d2241b'; g.fill(); label(q.last ? 'จุดสุดท้าย' : `จุดที่ ${q.n + 1}/4`, x, y - R * 1.26, Math.max(17, R * .16), '#fff');
}
function roundness(p) { // caliper: closes, hesitates, then travels round the egg while a pen records every wobble
  const u = Math.min(W, H), m = report.measure, om = egg.omelette, C = View.project(m.cx, m.cy, .02), E = []; for (let i = 0; i < N; i++) { const a = i / N * TAU; E.push(View.project(egg.white.x + Math.cos(a) * egg.white.edge[i], egg.white.y + Math.sin(a) * egg.white.edge[i], .02)); }
  const shut = p < .75 ? ease(p / .6) * .86 : lerp(.86, 1, ease((p - .75) / .3)), turn = ease((p - 1.1) / 1.6) * Math.PI, half = t => { const c = Math.cos(t), s = Math.sin(t); let a = 0, b = 0; for (const e of E) { const d = (e[0] - C[0]) * c + (e[1] - C[1]) * s; a = Math.min(a, d); b = Math.max(b, d); } return [a, b]; };
  const gap = (1 - shut) * u * .5, [h0, h1] = half(turn), a = h0 - gap + (om ? Math.sin(p * 31) * 7 : 0), b = h1 + gap + (om ? Math.cos(p * 27) * 7 : 0), t = u * .05, by = -u * .325; g.save(); g.translate(...C); g.rotate(turn); g.lineWidth = 2.5; g.strokeStyle = '#1b1b1b'; const box = (x, y, w, h) => { g.beginPath(); g.rect(x, y, w, h); g.fill(); g.stroke(); }; g.fillStyle = '#c9d0d2'; box(a - t * 1.4, by - t / 2, b - a + t * 4.4, t); g.fillStyle = '#b3bcbf'; for (const [x, s] of [[a, 1], [b, -1]]) { g.beginPath(); g.moveTo(x, by - t * .5); g.lineTo(x, t * .4); g.lineTo(x - s * t * .35, t * .4); g.lineTo(x - s * t * 1.1, by + t * .5); g.lineTo(x - s * t * 1.1, by - t * .5); g.closePath(); g.fill(); g.stroke(); } g.lineWidth = 1.5; for (let i = 0; i < (b - a) / 7; i++) line([a + i * 7, by + t * .5], [a + i * 7, by + t * (i % 5 ? .22 : 0)]); g.fillStyle = '#e9eeee'; box(b + t * .2, by - t * .85, t * 2.6, t * 1.7); g.restore();
  const w = Math.min(W * .86, 460), hh = Math.min(H * .17, 92), x = W / 2 - w / 2, y = H - hh - Math.max(14, H * .03); g.fillStyle = '#fffdf5'; g.strokeStyle = '#1b1b1b'; g.lineWidth = 4; g.beginPath(); g.rect(x, y, w, hh); g.fill(); g.stroke(); g.lineWidth = 1; g.strokeStyle = '#d8d0bb'; for (let i = 1; i < 12; i++) line([x + w * i / 12, y + 3], [x + w * i / 12, y + hh - 3]); g.strokeStyle = '#8ac6e8'; g.lineWidth = 2; line([x + 4, y + hh / 2], [x + w - 4, y + hh / 2]);
  if (turn > 0) { const mean = m.radius * 2; g.strokeStyle = '#d2241b'; g.lineWidth = 3; g.lineJoin = 'round'; g.beginPath(); const pts = 90; let last = [x, y]; for (let i = 0; i <= pts * turn / Math.PI; i++) { const th = i / pts * Math.PI, [q0, q1] = half(th), k = View.project(m.cx + m.radius, m.cy, .02)[0] - C[0], dev = (q1 - q0) / (2 * k) - 1 - .012, yy = y + hh / 2 - clamp(om ? Math.sin(i * 1.7) * .9 : dev * 7 + Math.sin(i * 2.3) * .02, -.92, .92) * hh / 2; last = [x + 6 + (w - 12) * i / pts, yy]; i ? g.lineTo(...last) : g.moveTo(...last); } g.stroke(); g.fillStyle = '#1b1b1b'; g.beginPath(); g.arc(...last, 5, 0, TAU); g.fill(); }
}
function centering(p) { // plumb line: the lens waits for the bob to stop swinging
  const m = report.measure, u = Math.min(W, H), C = View.project(m.cx, m.cy, .16), Y = View.project(egg.yolk.x, egg.yolk.y, .14), q = ease((p - 2.1) / .3); if (q <= 0 || egg.omelette) { if (egg.omelette && p > 1.4) label('หาศูนย์กลางไม่พบ', W / 2, H * .86, Math.max(22, u * .06), '#fff'); return; }
  const good = !egg.yolk.broken && m.offset <= ENV.centerFree, c = good ? '#ffd83a' : '#ff5a3c'; g.globalAlpha = q; g.strokeStyle = '#1b1b1b'; g.lineWidth = 8; const r = u * .11 * (2 - q); const arc = () => { g.beginPath(); g.ellipse(...Y, r, r * .62, 0, 0, TAU); g.stroke(); }; arc(); g.strokeStyle = c; g.lineWidth = 4; arc(); line(C, Y); label(egg.yolk.broken ? 'แตก' : (m.offset * 120).toFixed(2) + ' มม.', W / 2, H * .87, Math.max(26, u * .085), c); g.globalAlpha = 1;
}
function grandTotal(p) { // a clean egg, a number and a seal: the frame to keep
  const u = Math.min(W, H), om = egg.omelette, tall = H > W, nx = W / 2, ny = tall ? H * .8 : H * .87, ns = tall ? Math.min(W * .21, 100) : Math.min(W * .1, H * .17, 110), txt = om ? (p < 1.1 ? rolling('00.00%', 0, [9]) : 'วัดไม่ได้') : rolling(pct(report.perfect), p, report.perfect >= 10 ? [.35, .6, .95, 1.5] : [.5, .95, 1.5]);
  label('PERFECTION', nx, ny - ns * .74, ns * .3, '#fff'); label(txt, nx, ny, ns, om || report.success || p < 1.5 ? '#ffd83a' : '#ff6a50');
  const k = SEAL(report), C = View.project(report.measure.cx, report.measure.cy, .02), R = View.project(report.measure.cx + .6, report.measure.cy, .02)[0] - C[0]; if (k && p > 1.7) { const q = ease((p - 1.7) / .1), z = 1 + 2.6 * (1 - q), s = u * (k.length > 2 ? .085 : .105); g.save(); g.globalAlpha = q; g.translate(Math.min(W - s * 1.1, C[0] + R + s * .5), C[1] + R * .75); g.scale(z, z); seal(g, k, s); g.restore(); }
}
// What happens in the air while the judges take it in, and the little display nobody is watching.
function partyOverlay() {
  const G = gag(), t = since - 1.15, e = since - G.t0, u = Math.min(W, H), om = report.omelette, still = matchMedia('(prefers-reduced-motion: reduce)').matches, stop = G.tier === 4 ? 3.1 : 9;
  if (!still && t > 0 && (G.tier === 2 || G.tier === 4)) {
    if (G.tier === 4 && t < stop) for (let i = 0; i < 11; i++) { const b = t - .1 - i * .27, life = .95; if (b < 0 || b > life) continue; const x = W * (.12 + .76 * ((i * 37 % 11) / 10)), y = H * (.12 + .3 * ((i * 53 % 7) / 6)), col = ['#ffd83a', '#ff5a3c', '#4db8ff', '#7be07b', '#ff8ad1'][i % 5], R = u * .3 * (1 - (1 - b / life) ** 3); g.globalAlpha = 1 - (b / life) ** 2; g.strokeStyle = col; g.lineWidth = Math.max(3, u * .009); g.lineCap = 'round'; for (let j = 0; j < 18; j++) { const a = j / 18 * TAU + i, r0 = R * (j % 2 ? .62 : .72), r1 = R * (j % 2 ? .84 : 1); line([x + Math.cos(a) * r0, y + Math.sin(a) * r0 + b * b * 60], [x + Math.cos(a) * r1, y + Math.sin(a) * r1 + b * b * 60]); } } g.globalAlpha = 1;
    const n = G.tier === 4 ? 170 : 80; if (t < stop + .9) for (let i = 0; i < n; i++) { const q = t * (.34 + (i * 29 % 17) / 60) - (i * 13 % 40) / 60; if (q < 0 || q > 1) continue; const x = W * ((i * 61 % 100) / 100) + Math.sin(t * 3 + i) * 22, y = q * H * 1.1 - 20; g.save(); g.translate(x, y); g.rotate(t * 5 + i); g.scale(1, Math.cos(t * 9 + i * 2)); g.fillStyle = ['#ffd83a', '#d2241b', '#2b9be6', '#3fae5a', '#ff8ad1'][i % 5]; g.fillRect(-6, -4, 12, 8); g.restore(); }
  }
  if (G.tier === 3 && t > .5 && e < -.1) label('อีก ' + (99.99 - report.perfect).toFixed(2), W / 2, H * .87, Math.max(34, u * .12), '#fff');
  if (G.tier === 4 && t > 0 && t < stop) { const z = 1 + .05 * Math.sin(t * 12); g.save(); g.translate(W / 2, H * .87); g.scale(z, z); label('99.99%', 0, 0, Math.min(W * .2, H * .2, 130), '#ffd83a'); g.restore(); }
  const s = Math.max(24, Math.min(H * .06, 34)), txt = !om ? pct(report.perfect) : report.success && e > 1.72 && e < 2.2 ? '100.00%' : 'วัดไม่ได้'; g.font = `800 ${s}px Kanit,sans-serif`; const w = Math.max(s * 4.9, g.measureText(txt).width + s), x = W / 2 - w / 2, y = 12; g.fillStyle = '#160b09'; g.strokeStyle = '#1b1b1b'; g.lineWidth = 5; g.beginPath(); g.roundRect(x, y, w, s * 1.5, 6); g.fill(); g.stroke(); g.fillStyle = '#ff4a32'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(txt, W / 2, y + s * .8);
}

egg = EggCore.createRound(7); go('ready'); $('lesson').hidden = !known;
(async () => {
  try { await Promise.all([document.fonts.load('500 20px Kanit', 'กa'), document.fonts.load('800 20px Kanit', 'กa'), document.fonts.load('900 20px Hanko', '完璧合格不失')]); } catch { }
  try { View.init($('gl')); ready3d = true; } catch (e) { console.warn(e); $('start').hidden = true; $('nogl').hidden = false; return; }
  layout(); last = performance.now(); requestAnimationFrame(frame);
})();
// Read-only window for automated checks.
window.eggGame = { get state() { return structuredClone(egg); }, get phase() { return phase; }, get report() { return report; }, get rounds() { return rounds; }, get since() { return since; }, get best() { return best; }, get action() { return Input.read(); }, get dpr() { return dpr; }, get device() { return Device.now; }, get lesson() { return manual.step; }, get kind() { return report && kindOf(report); }, get tier() { return report && tierOf(report); }, get cards() { return cards(); } };
})();
