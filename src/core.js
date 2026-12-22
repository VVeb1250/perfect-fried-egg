/* ============================================================
   CORE: no DOM. Same code runs in the page and in the tests.
   action  = what the player does      {tx, ty, spin}
   step()  = what that does to the egg (the consequence)
   judge() = reads a finished egg, never changes it
   ============================================================ */
const EggCore = (() => {
  const N = 48, TAU = Math.PI * 2;
  const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
  const rot = (x, y, a) => [x * Math.cos(a) - y * Math.sin(a), x * Math.sin(a) + y * Math.cos(a)];

  // Every tunable lives here. Units: pan floor radius = 1, seconds, radians.
  // Lab 3 seam: step() takes these as `env`, so a changing world passes a different env.
  const ENV = {
    roundSeconds: 60, serveLock: 5,
    tiltRate: 9, hardTilt: 0.62,
    yolkPull: 0.75, yolkDrag: 0.24, yolkR: 0.17, breakSpeed: 0.34, strainTime: 1.4,
    whitePull: 0.10, whiteDrag: 2.6, whiteHome: 0.10, whiteR: 0.6, smear: 0.8,
    spinMax: 3.2, spinAccel: 6, spinBrake: 5, fling: 0.2, smooth: 0.07,
    cookTime: 42, hotBias: 0.55,
    // Lab 2: the price of control. state.grip runs 0..1.
    gripCost: 0.015, gripStroke: 0.05, fussIn: 0.05, fussOut: 0.10, gripRest: 0.025, gripOvernight: 0.75, // how it builds, eases, and carries to tomorrow
    gripGain: 1.0, gripLag: 0.6, gripShake: 0.22, gripSmear: 1.5, gripCrease: 0.06,           // what it does to the SAME tilt later
    centerFree: 0.045, shapeFree: 0.026, doneLow: 0.86, doneHigh: 1.29,                                     // how close counts as 10.00
    letGo: 0.16, omeletteHeat: 1.3, stir: 0.9
  };

  function rng(seed) { let s = seed >>> 0; return () => { s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

  // A round is built only from a seed, so reset = createRound(). Nothing carries over.
  function createRound(seed, env = ENV, from = {}) {
    const r = rng(seed), a = r() * TAU, d = 0.27 + r() * 0.07;
    const edge = new Float64Array(N), p = [r() * TAU, r() * TAU, r() * TAU];
    for (let i = 0; i < N; i++) { const t = i / N * TAU; edge[i] = env.whiteR * (1 + .10 * Math.cos(2 * t + p[0]) + .07 * Math.cos(3 * t + p[1]) + .03 * Math.cos(5 * t + p[2])); }
    const s = {
      seed, t: 0, tilt: { x: 0, y: 0 }, pan: { a: 0, w: 0 }, hot: r() * TAU, smearing: false, burning: false,
      day: from.day || 1, grip: clamp(from.grip || 0, 0, 1), omelette: false, mix: 0, stroke: { x: 0, y: 0 },
      yolk: { x: Math.cos(a) * d, y: Math.sin(a) * d, vx: 0, vy: 0, strain: 0, broken: false, leak: 0, leakDir: 0 },
      white: { x: 0, y: 0, vx: 0, vy: 0, edge, cook: new Float64Array(N) }
    };
    keepArea(s, env); return s;
  }
  function keepArea(s, env) { // the white moves around, it never grows
    const e = s.white.edge; let m = 0; for (const v of e) m += v * v;
    const k = env.whiteR / Math.sqrt(m / N); for (let i = 0; i < N; i++) e[i] *= k;
  }
  const mean = a => { let m = 0; for (const v of a) m += v; return m / a.length; };
  const runny = s => clamp(1 - 0.72 * mean(s.white.cook), 0.12, 1);
  function edgeAt(s, ang) { const f = ((ang / TAU % 1) + 1) % 1 * N, i = f | 0, u = f - i; return s.white.edge[i % N] * (1 - u) + s.white.edge[(i + 1) % N] * u; }

  // Tomorrow keeps the hand you had today. A full restart is createRound(seed) with nothing passed.
  const nextDay = (s, seed, env = ENV) => createRound(seed, env, { day: s.day + 1, grip: s.grip * env.gripOvernight });
  // Lab 3 seam: any outside rule may push the tension up or down through here.
  const nudgeGrip = (s, d) => s.grip = clamp(s.grip + d, 0, 1);

  // A tense hand jerks the pan when it starts a push, and the good white wrinkles. Spinning can smooth it again.
  function crease(s, k, env) {
    if (!k) return; const e = s.white.edge, p = s.t * 7.7;
    for (let i = 0; i < N; i++) { const a = i / N * TAU; e[i] *= 1 + k * clamp(1.05 - s.white.cook[i] * .6, .1, 1) * (.6 * Math.sin(2 * a + p) + .5 * Math.sin(3 * a + p * 1.9) + .35 * Math.sin(5 * a - p)); }
    keepArea(s, env);
  }

  // Egg positions are in the pan's own frame; tilt and heat are in the room's frame.
  function step(s, action, dt, env = ENV) {
    const ev = [], y = s.yolk, w = s.white, pan = s.pan;
    s.t += dt;
    // the hand: input passes through tension before it reaches the pan
    const m = Math.hypot(action.tx, action.ty), k = m > 1 ? 1 / m : 1, busy = m > .05, g = s.grip;
    let hx = action.tx * k * (1 + env.gripGain * g), hy = action.ty * k * (1 + env.gripGain * g);
    if (busy) { const q = env.gripShake * g; hx += q * Math.sin(s.t * 19) * Math.sin(s.t * 7.3); hy += q * Math.sin(s.t * 17 + 1) * Math.sin(s.t * 5.9); }
    const hm = Math.hypot(hx, hy); if (hm > 1) { hx /= hm; hy /= hm; }
    const ease = 1 - Math.exp(-env.tiltRate / (1 + env.gripLag * g) * dt);
    s.tilt.x += (hx - s.tilt.x) * ease; s.tilt.y += (hy - s.tilt.y) * ease;
    // The price is for fixing what was already fine: each new push on a flaw far inside the panel's tolerance (0.14) tightens the hand.
    // Rescuing a yolk that is really off is nearly free. Hands off eases it. An omelette needs no correcting.
    const off = Math.hypot(s.yolk.x - s.white.x, s.yolk.y - s.white.y), picky = 1 - clamp((off - env.fussIn) / (env.fussOut - env.fussIn), 0, 1), st = s.stroke;
    if (s.omelette) nudgeGrip(s, -dt * env.letGo * (busy ? 1 : .4));
    else if (busy) { const fresh = st.x * action.tx + st.y * action.ty <= 0; if (fresh) { nudgeGrip(s, env.gripStroke * picky); crease(s, env.gripCrease * s.grip * picky, env); st.x = action.tx; st.y = action.ty; } nudgeGrip(s, dt * env.gripCost * (1 + picky)); }
    else { st.x = st.y = 0; if (!action.spin) nudgeGrip(s, -dt * env.gripRest); }
    const want = clamp(action.spin, -1, 1) * env.spinMax, rate = (action.spin ? env.spinAccel : env.spinBrake) * dt;
    pan.w += clamp(want - pan.w, -rate, rate); pan.a += pan.w * dt;

    const f = runny(s), [tx, ty] = rot(s.tilt.x, s.tilt.y, -pan.a), tm = Math.hypot(tx, ty), w2 = pan.w * pan.w;
    // white: heavy and sticky
    const drag = env.whiteDrag / f;
    w.vx += (env.whitePull * f * tx - drag * w.vx - env.whiteHome * w.x + env.fling * .15 * f * w2 * w.x) * dt;
    w.vy += (env.whitePull * f * ty - drag * w.vy - env.whiteHome * w.y + env.fling * .15 * f * w2 * w.y) * dt;
    w.x += w.vx * dt; w.y += w.vy * dt;

    const over = Math.max(0, tm - env.hardTilt) / (1 - env.hardTilt), ta = Math.atan2(ty, tx), e = w.edge, mr = mean(e), cm = mean(w.cook);
    let hottest = 0;
    for (let i = 0; i < N; i++) {
      const a = i / N * TAU, soft = clamp(1.05 - w.cook[i] * .9, .04, 1);
      if (over) { const c = Math.cos(a - ta); e[i] += env.smear * (1 + env.gripSmear * g) * over * soft * dt * (c > 0 ? c * c * c * .55 : c * .10); }
      e[i] += (mr - e[i]) * env.smooth * Math.abs(pan.w) * soft * dt;
      if (s.omelette) w.cook[i] += (cm - w.cook[i]) * env.stir * tm * dt;
      w.cook[i] += dt / env.cookTime * (s.omelette ? env.omeletteHeat : 1) * (1 + env.hotBias * Math.cos(a + pan.a - s.hot));
      hottest = Math.max(hottest, w.cook[i]);
    }
    keepArea(s, env);
    for (let i = 0; i < N; i++) { // pan wall
      const a = i / N * TAU, c = Math.cos(a), q = Math.sin(a), b = w.x * c + w.y * q, lim = -b + Math.sqrt(Math.max(0, b * b - w.x * w.x - w.y * w.y + .94 * .94));
      if (e[i] > lim) e[i] = lim;
    }
    if (s.omelette) s.mix = Math.min(1, s.mix + dt * tm * .45);
    // yolk: quick, and it keeps going
    if (!y.broken) {
      const dr = env.yolkDrag / f;
      y.vx += (env.yolkPull * f * tx + env.fling * f * w2 * y.x - dr * (y.vx - w.vx)) * dt;
      y.vy += (env.yolkPull * f * ty + env.fling * f * w2 * y.y - dr * (y.vy - w.vy)) * dt;
      y.x += y.vx * dt; y.y += y.vy * dt;
      const dx = y.x - w.x, dy = y.y - w.y, d = Math.hypot(dx, dy) || 1e-9, lim = edgeAt(s, Math.atan2(dy, dx)) - env.yolkR * .75;
      if (d > lim) {
        const nx = dx / d, ny = dy / d, out = (y.vx - w.vx) * nx + (y.vy - w.vy) * ny;
        y.strain += dt / env.strainTime; y.x = w.x + nx * lim; y.y = w.y + ny * lim;
        if (out > 0) { y.vx -= out * nx; y.vy -= out * ny; }
        if (out > env.breakSpeed || y.strain >= 1) { y.broken = true; y.leakDir = Math.atan2(dy, dx); y.vx = y.vy = 0; 
          s.omelette = s.day > 1; // day one: disqualified. After one return, a broken yolk is somewhere to go.
          ev.push({ type: s.omelette ? 'letGo' : 'yolkBroken', how: out > env.breakSpeed ? 'impact' : 'pressed' }); }
      }
    } else y.leak = Math.min(1, y.leak + dt * .8);
    if (over > .25 && !s.smearing && !s.omelette) ev.push({ type: 'whiteSmeared' });
    s.smearing = over > .25;
    if (hottest > 1.4 && !s.burning) { s.burning = true; ev.push({ type: 'burning' }); }
    return ev;
  }

  function measure(s) {
    const w = s.white; let A = 0, cx = 0, cy = 0; const P = [];
    for (let i = 0; i < N; i++) { const a = i / N * TAU; P.push([w.x + Math.cos(a) * w.edge[i], w.y + Math.sin(a) * w.edge[i]]); }
    for (let i = 0; i < N; i++) { const [a, b] = P[i], [c, d] = P[(i + 1) % N], q = a * d - c * b; A += q; cx += (a + c) * q; cy += (b + d) * q; }
    cx /= 3 * A; cy /= 3 * A;
    const R = P.map(p => Math.hypot(p[0] - cx, p[1] - cy)), m = mean(R);
    return { cx, cy, radius: m, offset: Math.hypot(s.yolk.x - cx, s.yolk.y - cy), rough: Math.sqrt(mean(R.map(r => (r - m) ** 2))) / m, cook: mean(w.cook), raw: mean([...w.cook].map(c => c < .75 ? 1 : 0)), burnt: mean([...w.cook].map(c => c > 1.4 ? 1 : 0)) };
  }
  // Lab 2 seam: judge() returns a plain report. Anything that reacts to a result reads this.
  const r2 = v => Math.round(v * 100) / 100;
  // The three marks multiply, so the worst one decides. Full marks from everyone is still 99.99: that is the rule, and nobody will say why.
  const perfection = sc => r2(99.99 * (sc.center / 10) * (sc.shape / 10) * (sc.done / 10));
  function judge(s) {
    const m = measure(s), q = c => c < ENV.doneLow ? clamp((c - .5) / (ENV.doneLow - .5), 0, 1) : c > ENV.doneHigh ? clamp((1.58 - c) / (1.58 - ENV.doneHigh), 0, 1) : 1, done = r2(10 * mean([...s.white.cook].map(q)));
    if (s.omelette) { // there is no centre and no circle to measure, so there is no number
      const faults = [m.burnt > .35 && 'burnt', m.raw > .35 && 'raw'].filter(Boolean);
      return { measure: m, perfect: null, omelette: true, scores: { center: null, shape: null, done }, faults, success: !faults.length, rank: faults.length ? 'fail' : 'omelette', servedAt: s.t, grip: s.grip, day: s.day };
    }
    const scores = { center: s.yolk.broken ? 0 : r2(10 * clamp(1 - Math.max(0, m.offset - ENV.centerFree) / .3, 0, 1)), shape: r2(10 * clamp(1 - Math.max(0, m.rough - ENV.shapeFree) / .2, 0, 1)), done };
    const faults = [];
    if (s.yolk.broken) faults.push('broken'); else if (m.offset > .14) faults.push('offcenter');
    if (m.rough > .09) faults.push('misshapen');
    if (m.burnt > .15) faults.push('burnt');
    if (m.raw > .15) faults.push('raw');
    const p = perfection(scores), fail = faults.length || p < 60;
    return { measure: m, perfect: p, scores, faults, success: !fail, rank: fail ? 'fail' : p >= 99.99 ? 'perfect' : p >= 99 ? 'near' : p >= 90 ? 'gold' : 'pass', servedAt: s.t, omelette: false, grip: s.grip, day: s.day };
  }
  return { N, TAU, ENV, clamp, rot, createRound, nextDay, nudgeGrip, step, judge, measure, perfection, runny };
})();
if (typeof module !== 'undefined') module.exports = EggCore;
