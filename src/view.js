/* ============================================================
   VIEW: three.js. Reads the egg, never changes it.
   Rule of the look: the egg is real, everything else is cheap and deadly serious.
   ============================================================ */
const View = (() => {
  const { N, TAU, ENV, clamp, rot } = EggCore, T3 = THREE, V3 = T3.Vector3;
  const sm = (a, b, x) => { x = clamp((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); }, lerp = (a, b, t) => a + (b - a) * t;
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let spinA = 0, R, scene, cam, W = 1, H = 1, tiltG, spinG, panG, eggG, shown = {};
  const tex = (w, h, f) => { const c = document.createElement('canvas'); c.width = w; c.height = h; f(c.getContext('2d'), w, h); const t = new T3.CanvasTexture(c); t.colorSpace = T3.SRGBColorSpace; t.anisotropy = 4; return t; };
  const std = (color, roughness = .6, metalness = 0, o = {}) => new T3.MeshStandardMaterial({ color, roughness, metalness, ...o });
  const add = (p, geo, mat, x = 0, y = 0, z = 0, sh = true) => { const m = new T3.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = m.receiveShadow = sh; p.add(m); return m; };

  // A disc of rings whose every vertex is set each frame: egg white, leaking yolk.
  class Blob {
    constructor(M, S, mat) {
      const n = 1 + M * S, ix = []; this.M = M; this.S = S; this.p = new Float32Array(n * 3); this.c = new Float32Array(n * 4);
      for (let j = 0; j < S; j++) { const k = (j + 1) % S; ix.push(0, 1 + k, 1 + j); for (let m = 0; m < M - 1; m++) { const a = 1 + m * S + j, b = 1 + m * S + k, c = a + S, d = b + S; ix.push(a, b, c, b, d, c); } }
      const g = this.g = new T3.BufferGeometry(); g.setIndex(ix); g.setAttribute('position', new T3.BufferAttribute(this.p, 3).setUsage(T3.DynamicDrawUsage)); g.setAttribute('color', new T3.BufferAttribute(this.c, 4).setUsage(T3.DynamicDrawUsage));
      this.mesh = new T3.Mesh(g, mat); this.mesh.frustumCulled = false; this.mesh.receiveShadow = true;
    }
    set(i, x, y, z, c, a) { const p = this.p, k = this.c; p[i * 3] = x; p[i * 3 + 1] = y; p[i * 3 + 2] = z; k[i * 4] = c[0]; k[i * 4 + 1] = c[1]; k[i * 4 + 2] = c[2]; k[i * 4 + 3] = a; }
    done() { this.g.attributes.position.needsUpdate = this.g.attributes.color.needsUpdate = true; this.g.computeVertexNormals(); }
  }

  let white, yolk, leak, bubbles, flames, oil, glow, arm, hand, vein, puffs = [], J = [], handle, sway = 0, dA = 0, shake = 0, fury = 0, jig = { x: 0, y: 0, vx: 0, vy: 0, px: 0, py: 0 };
  const blisters = Array.from({ length: 7 }, (_, i) => ({ a: i * 2.399, r: .45 + .45 * ((i * 4 % 7) / 7), s: .022 + .03 * ((i * 13 % 7) / 7), p: i * 1.7 }));
  const tmp = new T3.Object3D(), v = new V3();

  function init(canvas) {
    R = new T3.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    R.toneMapping = T3.NeutralToneMapping; R.toneMappingExposure = 1.12; R.shadowMap.enabled = true; R.shadowMap.type = T3.PCFSoftShadowMap;
    scene = new T3.Scene(); scene.background = new T3.Color('#e9e3d2'); cam = new T3.PerspectiveCamera(34, 1, .1, 60);
    // a kitchen-like light box for reflections on yolk, steel and oil
    const es = new T3.Scene(), eb = (w, h, d, x, y, z, k, c = 0xffffff) => { const m = new T3.Mesh(new T3.BoxGeometry(w, h, d), new T3.MeshBasicMaterial({ color: new T3.Color(c).multiplyScalar(k), side: T3.DoubleSide })); m.position.set(x, y, z); es.add(m); };
    eb(20, 12, 20, 0, 2, 0, .42, 0xd9d2c4); eb(1.2, .1, 7, -2.2, 7, 0, 14); eb(1.2, .1, 7, 2.2, 7, 0, 14); eb(.1, 3.6, 3, -8, 3.5, -1, 9, 0xcfe6ff); for (const x of [-3.1, 0, 3.1]) eb(2.3, 2.6, .1, x, 7.2, -8, 4.2, 0xf2f8ff);
    const pm = new T3.PMREMGenerator(R); scene.environment = pm.fromScene(es, .02).texture; scene.environmentIntensity = .6; pm.dispose();
    scene.add(new T3.HemisphereLight(0xfffaf0, 0x8a7a66, .45));
    const sun = new T3.DirectionalLight(0xfff3dc, 1.9); sun.position.set(-3.2, 7, 2.2); sun.castShadow = true; sun.shadow.mapSize.set(1024, 1024); Object.assign(sun.shadow.camera, { left: -4, right: 4, top: 4, bottom: -4, near: 1, far: 16 }); sun.shadow.bias = -.0006; sun.shadow.normalBias = .02; scene.add(sun);
    kitchen(); pan(); egg(); limb(); props(); for (let i = 0; i < 3; i++) J.push(judge(i));
  }

  function kitchen() {
    const tile = tex(256, 256, (g, w) => { g.fillStyle = '#c9c1ae'; g.fillRect(0, 0, w, w); for (let i = 0; i < 4; i++) { const x = i % 2 * 128, y = (i >> 1) * 128; g.fillStyle = ['#f6f1e2', '#f3eddc', '#f8f3e6', '#f4efe0'][i]; g.fillRect(x + 3, y + 3, 122, 122); } });
    tile.wrapS = tile.wrapT = T3.RepeatWrapping; tile.repeat.set(16, 7); add(scene, new T3.PlaneGeometry(22, 9.6), std('#ffffff', .28, 0, { map: tile }), 0, 2.6, -4.3);
    add(scene, new T3.BoxGeometry(22, .5, 3), std('#a3835f', .6), 0, -.62, -3.2); // judges' table
    add(scene, new T3.BoxGeometry(22, .5, 14), std('#7f8686', .42, .6), 0, -.78, 5.2);
    const stove = std('#858c8d', .36, .7), iron = std('#1d1f20', .7, .25);
    add(scene, new T3.BoxGeometry(4.6, .16, 3.9), stove, 0, -.47, .15); add(scene, new T3.CylinderGeometry(1.42, 1.5, .05, 64), std('#4c5152', .35, .8), 0, -.38, 0); add(scene, new T3.CylinderGeometry(.55, .62, .14, 40), iron, 0, -.3, 0);
    for (let i = 0; i < 6; i++) { const b = add(scene, new T3.BoxGeometry(.9, .07, .07), iron, Math.cos(i / 6 * TAU) * 1.02, -.15, Math.sin(i / 6 * TAU) * 1.02); b.rotation.y = -i / 6 * TAU; const q = add(scene, new T3.BoxGeometry(.07, .26, .07), iron, Math.cos(i / 6 * TAU) * 1.44, -.27, Math.sin(i / 6 * TAU) * 1.44); q.rotation.y = -i / 6 * TAU; }
    for (const x of [-1.5, 1.5]) { const k = add(scene, new T3.CylinderGeometry(.17, .19, .16, 24), iron, x, -.4, 1.9); k.rotation.x = .5; }
    // ketchup and salt
    stand = new T3.Group(); stand.position.set(-2.5, -.39, -1.15); scene.add(stand); add(stand, new T3.LatheGeometry([[0, 0], [.2, 0], [.215, .06], [.195, .42], [.205, .52], [.1, .62], [.07, .64]].map(p => new T3.Vector2(...p)), 28), new T3.MeshPhysicalMaterial({ color: '#d31710', roughness: .22, clearcoat: .7 })); add(stand, new T3.ConeGeometry(.075, .26, 18), std('#f6f6f0', .4), 0, .77, 0);
    add(scene, new T3.CylinderGeometry(.13, .16, .36, 20), std('#f7f7f2', .3), -2.1, -.21, -1.35); add(scene, new T3.CylinderGeometry(.1, .13, .1, 20), std('#b9bdbd', .25, .9), -2.1, .02, -1.35);
    const fm = new T3.MeshBasicMaterial({ transparent: true, opacity: .86, depthWrite: false }); flames = new T3.InstancedMesh(new T3.LatheGeometry([[0, 0], [.035, .08], [.05, .22], [.04, .45], [.018, .75], [0, 1]].map(p => new T3.Vector2(...p)), 10), fm, 64); flames.frustumCulled = false; scene.add(flames);
    for (let i = 0; i < 64; i++) flames.setColorAt(i, new T3.Color());
  }

  function pan() {
    tiltG = new T3.Group(); spinG = new T3.Group(); scene.add(tiltG); tiltG.add(spinG); panG = new T3.Group(); eggG = new T3.Group(); spinG.add(panG, eggG);
    const speck = tex(512, 512, (g, w) => { g.fillStyle = '#24272a'; g.fillRect(0, 0, w, w); for (let i = 0; i < 2600; i++) { const q = 40 + i * 7 % 60; g.fillStyle = `rgba(${q + 60},${q + 64},${q + 68},${.1 + i % 5 * .05})`; g.fillRect(i * 197 % 512, i * 331 % 509, 1 + i % 2, 1 + i % 2); } });
    speck.wrapS = speck.wrapT = T3.RepeatWrapping; speck.repeat.set(1, 1);
    add(panG, new T3.CircleGeometry(1.02, 72).rotateX(-Math.PI / 2), std('#ffffff', .46, .1, { map: speck }), 0, -.006, 0);
    const prof = [[1.0, -.008], [1.07, .02], [1.16, .13], [1.24, .27], [1.275, .285], [1.275, .262], [1.2, .12], [1.1, -.04], [1, -.065], [0, -.07]].map(p => new T3.Vector2(...p));
    add(panG, new T3.LatheGeometry(prof, 96), std('#1c1e20', .4, .35, { side: T3.DoubleSide })); const rim = add(panG, new T3.TorusGeometry(1.262, .014, 10, 96).rotateX(Math.PI / 2), std('#cfd4d4', .18, 1), 0, .28, 0); rim.castShadow = false;
    handle = new T3.Group(); handle.rotation.y = -HA; panG.add(handle); const br = add(handle, new T3.BoxGeometry(.4, .035, .17), std('#c9cdcd', .25, 1), 1.4, .24, 0); br.rotation.z = .12; const gr = add(handle, new T3.CapsuleGeometry(.085, 1.1, 8, 20).rotateZ(Math.PI / 2), std('#17181a', .55), 2.15, .36, 0); gr.rotation.z = .12; gr.scale.z = 1.25;
    for (const q of [-.045, .045]) add(panG, new T3.SphereGeometry(.024, 12, 8), std('#cfd4d4', .2, 1), Math.cos(HA + q * 1.2) * 1.17, .16, Math.sin(HA + q * 1.2) * 1.17);
    const gt = tex(256, 256, g => { const q = g.createRadialGradient(128, 128, 4, 128, 128, 128); q.addColorStop(0, 'rgba(255,96,20,.62)'); q.addColorStop(.5, 'rgba(255,70,10,.2)'); q.addColorStop(1, 'rgba(255,60,0,0)'); g.fillStyle = q; g.fillRect(0, 0, 256, 256); });
    glow = add(tiltG, new T3.PlaneGeometry(1.2, 1.2).rotateX(-Math.PI / 2), new T3.MeshBasicMaterial({ map: gt, transparent: true, depthWrite: false, blending: T3.AdditiveBlending }), 0, .001, 0, false);
    oil = add(panG, new T3.CircleGeometry(.97, 64).rotateX(-Math.PI / 2), new T3.MeshPhysicalMaterial({ color: '#8a6a2a', roughness: .03, transparent: true, opacity: .1, depthWrite: false, clearcoat: 1 }), 0, .003, 0, false);
  }
  const HA = .95; // handle angle at rest

  function egg() {
    const wm = new T3.MeshPhysicalMaterial({ vertexColors: true, transparent: true, roughness: .3, clearcoat: .55, clearcoatRoughness: .18, envMapIntensity: .9, side: T3.DoubleSide });
    // fine skin: frying blisters, lace and scorch, finer than the mesh can carry
    wm.onBeforeCompile = q => {
      q.vertexShader = q.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vEgg; varying vec3 vTx, vTz;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvEgg = position.xz; vTx = normalMatrix * vec3(1, 0, 0); vTz = normalMatrix * vec3(0, 0, 1);');
      q.fragmentShader = q.fragmentShader.replace('#include <common>', `#include <common>
varying vec2 vEgg; varying vec3 vTx, vTz;
vec2 h2(vec2 p){ p = vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3))); return fract(sin(p) * 43758.5453); }
float n2(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h2(i).x, h2(i + vec2(1, 0)).x, f.x), mix(h2(i + vec2(0, 1)).x, h2(i + vec2(1, 1)).x, f.x), f.y); }
float fb(vec2 p){ return n2(p) * .55 + n2(p * 2.3 + 4.) * .3 + n2(p * 5.1 + 9.) * .15; }
float bub(vec2 p){ vec2 i = floor(p), f = fract(p); float d = 1.; for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec2 g = vec2(x, y), o = h2(i + g); d = min(d, length(g + o - f) / (.25 + .5 * o.y)); } return smoothstep(1., .25, d); }
float eggH(vec2 p, float k){ float a = k < .99 ? (n2(p * 4.) * .6 + n2(p * 9. + 5.) * .28) * .075 : 0.; float b = k > .01 ? bub(p * 9.) * .011 * smoothstep(.35, .7, n2(p * 4. + 2.)) + bub(p * 24. + 7.) * .0022 + fb(p * 16.) * .006 : 0.; return mix(a, b, k); }
float eggSet, eggBrown;`).replace('#include <color_fragment>', `#include <color_fragment>
eggSet = smoothstep(.45, 1., diffuseColor.a); eggBrown = clamp((diffuseColor.r - diffuseColor.b) * 2.2 - .12, 0., 1.) + smoothstep(.45, .1, diffuseColor.r);
float eN = fb(vEgg * 26.), eB = bub(vEgg * 15.);
diffuseColor.rgb *= mix(1., .42 + 1.15 * eN, clamp(eggBrown, 0., 1.) * .95);
diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(.93, .86, .7), eggSet * smoothstep(.52, .75, fb(vEgg * 7. + 3.)) * .55);
diffuseColor.a = mix(diffuseColor.a * (.92 + .16 * fb(vEgg * 4.)), diffuseColor.a, eggSet);`).replace('#include <opaque_fragment>', `{ // wet highlights stay bright even where the white is still clear
vec3 spc = totalSpecular + (clearcoatSpecularDirect + clearcoatSpecularIndirect) * material.clearcoat; float a0 = diffuseColor.a, a1 = a0 + clamp(dot(spc, vec3(.34)) * 1.3, 0., 1.) * (1. - a0);
outgoingLight = (max(outgoingLight - spc, 0.) * a0 + spc) / max(a1, .02); diffuseColor.a = a1; }
#include <opaque_fragment>`).replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
{ float k = 1. + clamp(eggBrown, 0., 1.), e = .004, h0 = eggH(vEgg, eggSet); vec2 dh = vec2(eggH(vEgg + vec2(e, 0), eggSet) - h0, eggH(vEgg + vec2(0, e), eggSet) - h0) / e * k;
normal = normalize(normal - faceDirection * (normalize(vTx) * dh.x + normalize(vTz) * dh.y)); }`);
    };
    white = new Blob(20, 96, wm); white.mesh.castShadow = false; white.mesh.renderOrder = 3; eggG.add(white.mesh);
    yolk = add(eggG, new T3.SphereGeometry(1, 56, 36), new T3.MeshPhysicalMaterial({ color: '#f58a00', roughness: .24, clearcoat: 1, clearcoatRoughness: .05, emissive: '#e07000', emissiveIntensity: .22 }));
    leak = new Blob(9, 72, new T3.MeshPhysicalMaterial({ vertexColors: true, transparent: true, roughness: .14, clearcoat: 1, clearcoatRoughness: .08, side: T3.DoubleSide })); leak.mesh.renderOrder = 4; eggG.add(leak.mesh);
    bubbles = new T3.InstancedMesh(new T3.SphereGeometry(1, 10, 7), new T3.MeshPhysicalMaterial({ color: '#fff4d2', roughness: .05, transparent: true, opacity: .42, clearcoat: 1, depthWrite: false }), 84); bubbles.frustumCulled = false; bubbles.renderOrder = 5; eggG.add(bubbles);
    const st = tex(64, 64, g => { const q = g.createRadialGradient(32, 32, 0, 32, 32, 32); q.addColorStop(0, 'rgba(255,255,255,1)'); q.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = q; g.fillRect(0, 0, 64, 64); });
    for (let i = 0; i < 30; i++) { const s = new T3.Sprite(new T3.SpriteMaterial({ map: st, transparent: true, depthWrite: false, opacity: 0 })); s.renderOrder = 8; scene.add(s); puffs.push({ s, t: 9, life: 1 }); }
  }

  // the chef: one arm, longer than it should be
  function limb() {
    const A = 44, B = 14, n = (A + 1) * B, ix = []; for (let i = 0; i < A; i++) for (let j = 0; j < B; j++) { const a = i * B + j, b = i * B + (j + 1) % B; ix.push(a, b, a + B, b, b + B, a + B); }
    const g = new T3.BufferGeometry(), p = new Float32Array(n * 3), c = new Float32Array(n * 3); g.setIndex(ix); g.setAttribute('position', new T3.BufferAttribute(p, 3)); g.setAttribute('color', new T3.BufferAttribute(c, 3));
    const m = new T3.Mesh(g, std('#ffffff', .62, 0, { vertexColors: true, side: T3.DoubleSide })); m.castShadow = true; m.frustumCulled = false; scene.add(m); arm = { A, B, g, p, c, m };
    hand = new T3.Group(); scene.add(hand); const sk = hand.skin = std('#e7ad85', .55); const palm = add(hand, new T3.SphereGeometry(.2, 24, 18), sk, 0, .03, 0); palm.scale.set(1.05, .8, .95);
    for (let i = 0; i < 4; i++) { const f = add(hand, new T3.CapsuleGeometry(.052, .17, 6, 12), sk, -.135 + i * .09, .12, -.1); f.rotation.x = 1.15; } const th = add(hand, new T3.CapsuleGeometry(.055, .17, 6, 12), sk, -.14, .1, .13); th.rotation.set(1.3, 0, -.7);
    vein = new T3.Sprite(new T3.SpriteMaterial({ map: tex(128, 128, g => { g.strokeStyle = '#e0231a'; g.lineWidth = 15; g.lineCap = 'round'; for (let i = 0; i < 4; i++) { g.save(); g.translate(64, 64); g.rotate(i * Math.PI / 2 + .2); g.beginPath(); g.moveTo(12, 46); g.quadraticCurveTo(12, 12, 46, 12); g.stroke(); g.restore(); } }), transparent: true, depthTest: false })); vein.renderOrder = 9; scene.add(vein);
  }

  const NAMES = ['ศูนย์กลาง', 'รูปทรง', 'ความสุก'];
  function judge(i) {
    const g = new T3.Group(), hd = new T3.Group(), o = { g, hd, up: 0 }; g.position.set((i - 1) * 1.34, -.42, -2.35); g.scale.setScalar(.86); scene.add(g); g.add(hd); hd.position.y = 1.38;
    const suit = std(['#20303a', '#4a4038', '#2c2a44'][i], .8), skin = o.skin = std(['#dfa67c', '#c58d63', '#edbd98'][i], .6), hair = std(['#171412', '#a9acac', '#2d1a10'][i], .7), ink = std('#14100e', .5), wh = std('#ffffff', .35);
    const t = add(g, new T3.CapsuleGeometry(.4, .42, 8, 24), suit, 0, .38, 0); t.scale.set(1.15, 1, .7); const sh = add(g, new T3.ConeGeometry(.17, .5, 3), wh, 0, .6, .235, false); sh.rotation.set(-.12, 0, Math.PI); sh.scale.z = .25; const tie = add(g, new T3.BoxGeometry(.075, .42, .03), std('#c2301c', .5), 0, .55, .3, false); tie.rotation.x = -.1;
    const h = add(hd, new T3.SphereGeometry(.38, 36, 28), skin); h.scale.set(.94, 1.14, .92); for (const q of [-1, 1]) { const e = add(hd, new T3.SphereGeometry(.085, 14, 10), skin, q * .36, -.02, 0); e.scale.x = .55; } add(hd, new T3.SphereGeometry(.062, 14, 10), skin, 0, -.05, .36);
    if (i === 0) { const c = add(hd, new T3.SphereGeometry(.4, 30, 14, 0, TAU, 0, 1.25), hair, 0, .075, -.03); c.scale.set(.97, 1.04, .95); const mo = add(hd, new T3.CapsuleGeometry(.032, .16, 4, 10).rotateZ(Math.PI / 2), hair, 0, -.15, .335); mo.scale.y = 1.3; }
    if (i === 1) { for (const q of [-1, 1]) { const c = add(hd, new T3.SphereGeometry(.16, 16, 12), hair, q * .32, .07, -.08); c.scale.set(.5, 1.15, 1); } const st = add(hd, new T3.CapsuleGeometry(.012, .3, 3, 6).rotateZ(Math.PI / 2), hair, 0, .42, .12); st.rotation.x = .4; for (const q of [-1, 1]) add(hd, new T3.TorusGeometry(.115, .014, 8, 28), ink, q * .145, .05, .355, false); add(hd, new T3.BoxGeometry(.06, .014, .014), ink, 0, .06, .37, false); }
    if (i === 2) { const c = add(hd, new T3.SphereGeometry(.41, 30, 18, 0, TAU, 0, 1.45), hair, 0, .07, -.06); c.scale.set(1.02, 1.06, 1); add(hd, new T3.SphereGeometry(.16, 18, 14), hair, 0, .56, -.08); for (const q of [-1, 1]) { const l = add(hd, new T3.CapsuleGeometry(.07, .3, 5, 10), hair, q * .36, -.06, -.06); l.rotation.z = q * .08; } const lip = add(hd, new T3.SphereGeometry(.03, 8, 6), std('#b23a3a', .4), 0, -.2, .33, false); lip.scale.set(1.4, .5, .6); }
    o.eyes = [-1, 1].map(q => { const e = new T3.Group(); e.position.set(q * .145, .05, .31); hd.add(e); const b = add(e, new T3.SphereGeometry(.078, 18, 14), wh, 0, 0, 0, false); b.scale.z = .6; e.pu = add(e, new T3.SphereGeometry(.034, 12, 10), ink, 0, 0, .04, false); e.br = add(hd, new T3.BoxGeometry(.15, .032, .03), hair, q * .145, .19, .35, false); e.q = q; return e; });
    o.tears = [-1, 1].map(q => { const m = add(hd, new T3.SphereGeometry(.036, 10, 8), tearMat, q * .15, -.05, .36, false); m.visible = false; return m; });
    o.claps = [0, 1].map(() => { const m = add(g, new T3.SphereGeometry(.13, 16, 12), skin, 0, .74, .62); m.scale.set(.55, 1.1, .8); m.visible = false; return m; });
    o.mouth = add(hd, new T3.CapsuleGeometry(.016, .1, 4, 8).rotateZ(Math.PI / 2), std('#6b2318', .5), 0, -.235, .325, false);
    add(g, new T3.BoxGeometry(1.16, .27, .05), std('#faf6ea', .5, 0, { map: tex(464, 108, (c, w, h) => { c.fillStyle = '#fbf8ee'; c.fillRect(0, 0, w, h); c.fillStyle = '#1b1b1b'; c.font = '500 66px Kanit,"Noto Sans Thai",sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(NAMES[i], w / 2, h * .54); }) }), 0, .4, .5).rotation.x = -.3;
    const card = o.card = new T3.Group(); g.add(card); const cv = document.createElement('canvas'); cv.width = 256; cv.height = 200; const ct = new T3.CanvasTexture(cv); ct.colorSpace = T3.SRGBColorSpace; o.cv = cv; o.ct = ct; add(card, new T3.BoxGeometry(.66, .52, .03), [0, 0, 0, 0, 1, 0].map(f => f ? new T3.MeshBasicMaterial({ map: ct }) : wh), .0, .3, 0); add(card, new T3.CylinderGeometry(.025, .025, .5, 8), std('#b98a55', .7), 0, -.15, -.02); const f = add(card, new T3.SphereGeometry(.095, 16, 12), skin, 0, -.16, .02); f.scale.y = .85; card.visible = false;
    return o;
  }
  function setCard(i, text, bad) { const g = J[i].cv.getContext('2d'); g.fillStyle = bad ? '#d2241b' : '#ffffff'; g.fillRect(0, 0, 256, 200); g.strokeStyle = '#1b1b1b'; g.lineWidth = 10; g.strokeRect(5, 5, 246, 190); g.fillStyle = bad ? '#fff' : '#1b1b1b'; g.font = `800 ${text.length > 4 ? 84 : 102}px Kanit,sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, 128, 106); J[i].ct.needsUpdate = true; }

  /* ---------- per frame ---------- */
  const RAW = [.95, .93, .74], SET = [.74, .715, .64], GOLD = [.5, .2, .035], BURN = [.018, .01, .007], YEL = [.92, .52, .05], mx = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
  function drawWhite(s, t) {
    const w = s.white, y = s.yolk, { M, S } = white, avg = w.cook.reduce((a, c) => a + c) / N, yx = y.broken ? w.x : y.x, yz = y.broken ? w.y : y.y, mixd = s.mix, sizzle = clamp(avg * 4, 0, 1);
    const at = (arr, j) => { const f = j / S * N, i = f | 0, u = f - i; return arr[i % N] * (1 - u) + arr[(i + 1) % N] * u; };
    const bl = blisters.map(b => { const e = at(w.edge, ((b.a % TAU) / TAU * S) % S) * b.r; return { x: w.x + Math.cos(b.a) * e, z: w.y + Math.sin(b.a) * e, s: b.s, k: sizzle * (.7 + .3 * Math.sin(t * 5 + b.p)) }; });
    const vert = (idx, j, rho) => {
      const a = j / S * TAU, e = at(w.edge, j), c = rho ? at(w.cook, j) * rho + avg * (1 - rho) : avg, lace = .012 * Math.sin(a * 23 + 1) + .01 * Math.sin(a * 41 + 2) + .007 * Math.sin(a * 67), r = rho * e * (1 + lace * sm(.8, 1, rho)), px = w.x + Math.cos(a) * r, pz = w.y + Math.sin(a) * r;
      const d2 = (px - yx) ** 2 + (pz - yz) ** 2, mound = Math.exp(-d2 / .075), ed = sm(.78, 1, rho), crisp = clamp((c - .85) / .45, 0, 1);
      let h = .014 + .04 * Math.sqrt(1 - rho ** 4) + mound * .042 * (1 - mixd) + crisp * ed * .05 * (.55 + .45 * Math.sin(a * 13 + 2) * Math.sin(a * 5)); h += clamp(c * 1.5, 0, 1) * .006 * (Math.sin(px * 17 + pz * 9) + Math.sin(pz * 21 - px * 6));
      if (sizzle > .05) for (const b of bl) { const bx = b.x - px, bz = b.z - pz, q = bx * bx + bz * bz; if (q < b.s * b.s * 5) h += Math.exp(-q / (b.s * b.s)) * b.s * .75 * b.k; }
      if (mixd) h += mixd * (.05 + .035 * Math.sin(px * 9 + 1) * Math.sin(pz * 11) + .02 * Math.sin(px * 23 - pz * 17)) * (1 - rho ** 6);
      if (rho === 1) h = .002 + crisp * .018;
      // sets from the thin edge inward; the thick ring around the yolk stays clear longest
      const op = sm(.1, .62, c * 1.12 - mound * .2 + ed * .08); let col = mx(RAW, SET, op), al = lerp(.3 + mound * .16 + .16 * sm(.86, 1, rho), 1, op);
      if (mixd) { const n = .5 + .25 * Math.sin(px * 8 + Math.sin(pz * 7) * 2) + .25 * Math.sin(pz * 10 + Math.sin(px * 6) * 2); const k = sm(n - .25, n + .15, mixd * 1.35); col = mx(col, mx(YEL, SET, .12 * Math.sin(px * 31) ** 2), k); al = Math.max(al, k * .95); }
      const dep = .05 + clamp((c - .88) * .62, 0, .5), k = c > .88 ? sm(1 - dep, 1 - dep * .25, rho + .035 * Math.sin(a * 29) * ed) : 0, spot = mixd && c > .85 ? sm(.35, .8, Math.sin(px * 13 + 2) * Math.sin(pz * 12)) * clamp((c - .85) * 2, 0, .75) : 0;
      if (k || spot) { const cc = c < 1.25 ? mx(mx(SET, GOLD, .6), GOLD, clamp((c - .88) / .3, 0, 1)) : mx(GOLD, BURN, clamp((c - 1.25) / .25, 0, 1)); col = mx(col, cc, Math.max(k * clamp((c - .86) * 5, 0, .96), spot)); }
      if (fx.grow < 1) { const gx = s.yolk.x, gz = s.yolk.y, q = fx.grow; white.set(idx, gx + (px - gx) * q, h * (1 + (1 - q) * 1.6) * Math.min(1, q * 4), gz + (pz - gz) * q, col, al); } else white.set(idx, px, h, pz, col, al);
    };
    vert(0, 0, 0); for (let m = 0; m < M; m++) { const rho = ((m + 1) / M) ** .82; for (let j = 0; j < S; j++) vert(1 + m * S + j, j, m === M - 1 ? 1 : rho); } white.done();
    white.mesh.material.roughness = lerp(.12, .42, clamp(avg, 0, 1)); white.mesh.material.clearcoat = lerp(1, .35, clamp(avg, 0, 1));
  }
  function drawYolk(s, dt, t) {
    const y = s.yolk, r = ENV.yolkR, avg = s.white.cook.reduce((a, c) => a + c) / N; yolk.visible = !y.broken; leak.mesh.visible = y.broken && s.mix < .98;
    if (!y.broken) { // jelly: a spring that lags behind the yolk
      const ax = (y.vx - jig.px) / Math.max(dt, .004), ay = (y.vy - jig.py) / Math.max(dt, .004); jig.px = y.vx; jig.py = y.vy; const st = Math.min(dt, .03);
      jig.vx += (-ax * .55 - jig.x * 260 - jig.vx * 7) * st; jig.vy += (-ay * .55 - jig.y * 260 - jig.vy * 7) * st; jig.x = clamp(jig.x + jig.vx * st, -.35, .35); jig.y = clamp(jig.y + jig.vy * st, -.35, .35);
      const sp = Math.hypot(y.vx, y.vy), fl = y.strain * .1, wob = calm ? 0 : .012 * Math.sin(t * 9) * (1 - clamp(avg, 0, 1));
      yolk.position.set(y.x + jig.x * .05, (.084 - fl * .15) + fx.fall, y.y + jig.y * .05); yolk.scale.set(r * (1 + sp * .14 + fl + wob), r * (.7 - sp * .1 - fl - wob + fx.round), r * (1 + sp * .14 + fl - wob)); yolk.rotation.set(jig.y * .9, 0, -jig.x * .9);
      yolk.material.color.setRGB(lerp(.95, .95, avg), lerp(.36, .47, clamp(avg, 0, 1.3)) * (1 - y.strain * .5), lerp(.004, .04, avg)); yolk.material.roughness = lerp(.16, .34, clamp(avg, 0, 1.2)); return;
    }
    const k = y.leak, fade = 1 - sm(.35, .95, s.mix); leak.set(0, y.x, .14, y.y, [.95, .4, .008], fade);
    for (let m = 0; m < leak.M; m++) for (let j = 0; j < leak.S; j++) { const q = (m + 1) / leak.M, a = j / leak.S * TAU, al = Math.max(0, Math.cos(a - y.leakDir)), R0 = r * (1.05 + k * (.4 + .24 * Math.sin(a * 3 + 1) + .13 * Math.sin(a * 5)) + k * 1.25 * al ** 5) * (1 + s.mix * .8) * (s.gush ? 1.3 : 1) * q; leak.set(1 + m * leak.S + j, y.x + Math.cos(a) * R0, q === 1 ? .04 : .075 + .06 * (1 - q * q) * (1.3 - k * .5), y.y + Math.sin(a) * R0, [.95, .4 - .06 * q, .008], fade); } leak.done();
  }

  /* ---------- props: two reverent hands for the egg, one customer who does not care ---------- */
  let stand, thermo, bob, cut = false, shell, plate, cust, fork, toast, bottle2, sauce, rays, gold, tearMat, fx = { grow: 1, fall: 0, round: 0 }, flat = 1, pours = { shock: 0, cry: 0 };
  function forearm(cloth) { // hand at the origin, arm leaving along +X
    const g = new T3.Group(), sk = std('#e7ad85', .55), c = std(cloth, .8), f = add(g, new T3.CylinderGeometry(.13, .1, 1.1, 18).rotateZ(-Math.PI / 2), sk, .62, 0, 0); f.receiveShadow = false; add(g, new T3.CylinderGeometry(.27, .2, 3.4, 20).rotateZ(-Math.PI / 2), c, 2.7, 0, 0); add(g, new T3.TorusGeometry(.19, .035, 10, 24).rotateY(Math.PI / 2), c, 1.02, 0, 0);
    const palm = add(g, new T3.SphereGeometry(.17, 20, 16), sk, 0, 0, 0); palm.scale.set(1.1, .85, .95); for (let i = 0; i < 4; i++) { const q = add(g, new T3.CapsuleGeometry(.045, .16, 5, 10), sk, -.13, .05 - i * .012, -.115 + i * .077); q.rotation.z = 1.25; } const th = add(g, new T3.CapsuleGeometry(.048, .14, 5, 10), sk, -.1, -.07, .1); th.rotation.z = 1.5; return g;
  }
  function props() {
    const half = q => { const g = new T3.SphereGeometry(1, 40, 18, 0, TAU, 0, Math.PI / 2), p = g.attributes.position; for (let i = 0; i < p.count; i++) if (p.getY(i) < .02) p.setY(i, .09 * Math.sin(i * 2.1) * Math.sin(i * 5.3)); g.rotateZ(-q * Math.PI / 2).scale(.31, .225, .225); g.computeVertexNormals(); return g; };
    shell = [-1, 1].map(q => { const g = new T3.Group(), m = add(g, half(q), std('#e9c39b', .62, 0, { side: T3.DoubleSide })), a = forearm('#f4f4ef'); a.position.x = q * .36; a.rotation.set(0, q < 0 ? Math.PI + .45 : -.45, q < 0 ? .75 : .75); g.add(a); g.visible = false; scene.add(g); return { g, m, q }; }); shell.whole = add(shell[0].g, new T3.SphereGeometry(1, 40, 28).scale(.315, .23, .23), std('#e9c39b', .62));
    const prof = [[0, 0], [.85, 0], [.95, .02], [1.28, .12], [1.31, .135], [1.29, .105], [.9, -.04], [0, -.05]].map(p => new T3.Vector2(...p)); plate = new T3.Group(); add(plate, new T3.LatheGeometry(prof, 80), new T3.MeshPhysicalMaterial({ color: '#f3f3ee', roughness: .18, clearcoat: .8, side: T3.DoubleSide })); for (const q of [1.2, 1.12]) add(plate, new T3.TorusGeometry(q, .011, 6, 90).rotateX(Math.PI / 2), std('#2b58a8', .3), 0, .094 - (1.2 - q) * .3, 0, false); plate.visible = false; scene.add(plate);
    cust = forearm('#d9534f'); cust.visible = false; scene.add(cust);
    const steel = std('#d5dadb', .16, 1); fork = new T3.Group(); add(fork, new T3.CapsuleGeometry(.03, .95, 5, 10).rotateZ(Math.PI / 2), steel, -.45, 0, 0).scale.y = .6; add(fork, new T3.BoxGeometry(.16, .025, .25), steel, -1.03, 0, 0); for (let i = 0; i < 4; i++) add(fork, new T3.CylinderGeometry(.016, .006, .34, 8).rotateZ(Math.PI / 2), steel, -1.27, 0, -.1 + i * .0667); cust.add(fork);
    toast = new T3.Group(); add(toast, new T3.BoxGeometry(.66, .1, .5), std('#eec07a', .85), -.4, 0, 0); add(toast, new T3.BoxGeometry(.7, .085, .54), std('#a8632a', .9), -.4, 0, 0); cust.add(toast);
    bottle2 = new T3.Group(); const red = new T3.MeshPhysicalMaterial({ color: '#d31710', roughness: .22, clearcoat: .7 }); add(bottle2, new T3.LatheGeometry([[.06, -.12], [.09, -.1], [.2, 0], [.19, .1], [.21, .5], [.19, .6], [0, .62]].map(p => new T3.Vector2(...p)), 28), red); add(bottle2, new T3.ConeGeometry(.07, .26, 18).rotateX(Math.PI), std('#f6f6f0', .4), 0, -.24, 0); bottle2.position.set(-.16, .02, 0); cust.add(bottle2);
    sauce = new T3.InstancedMesh(new T3.SphereGeometry(.042, 12, 8), new T3.MeshPhysicalMaterial({ color: '#c8140c', roughness: .16, clearcoat: 1 }), 150); sauce.frustumCulled = false; sauce.castShadow = true; sauce.count = 0; scene.add(sauce);
    // a ring that is honestly not round
    for (let i = 0; i < 150; i++) { const a = i / 146 * TAU * 1.03 - 1.2, q = .36 + .045 * Math.sin(a * 2 + 1) + .03 * Math.sin(a * 5), k = .85 + .25 * Math.sin(i * 1.3); tmp.position.set(Math.cos(a) * q * 1.08, .13 + .012 * Math.sin(i * .7), Math.sin(a) * q); tmp.rotation.set(0, 0, 0); tmp.scale.set(k, k * .8, k); tmp.updateMatrix(); sauce.setMatrixAt(i, tmp.matrix); }
    const rt = tex(512, 512, g => { g.translate(256, 256); for (let i = 0; i < 18; i++) { g.rotate(TAU / 18); const q = g.createLinearGradient(0, 0, 250, 0); q.addColorStop(0, 'rgba(255,225,120,.95)'); q.addColorStop(1, 'rgba(255,225,120,0)'); g.fillStyle = q; g.beginPath(); g.moveTo(0, 0); g.lineTo(250, -22); g.lineTo(250, 22); g.fill(); } });
    rays = add(scene, new T3.PlaneGeometry(6.4, 6.4).rotateX(-Math.PI / 2), new T3.MeshBasicMaterial({ map: rt, transparent: true, depthWrite: false, opacity: 0 }), 0, -.2, 0, false);
    thermo = new T3.Group(); add(thermo, new T3.CylinderGeometry(.014, .006, .6, 10), steel, 0, .3, 0); const dial = add(thermo, new T3.CylinderGeometry(.15, .15, .06, 32), std('#d2241b', .35), 0, .66, 0); dial.rotation.x = .5; const face = add(thermo, new T3.CylinderGeometry(.122, .122, .066, 32), std('#ffffff', .4), 0, .66, 0); face.rotation.x = .5; const hnd = add(face, new T3.BoxGeometry(.014, .01, .1), std('#1b1b1b', .5), .02, .036, -.03, false); hnd.rotation.y = -.6; thermo.visible = false; scene.add(thermo);
    const brass = std('#d9a43a', .2, 1); bob = new T3.Group(); add(bob, new T3.LatheGeometry([[0, 0], [.03, .07], [.1, .24], [.115, .34], [.09, .4], [.035, .43], [.03, .5], [0, .5]].map(p => new T3.Vector2(...p)), 28), brass); add(bob, new T3.CylinderGeometry(.009, .009, 5, 6), std('#f2efe4', .8), 0, 3, 0); bob.visible = false; scene.add(bob);
    const tm = new T3.MeshPhysicalMaterial({ color: '#8fd0ff', roughness: .05, transparent: true, opacity: .85, clearcoat: 1 }); tearMat = tm; gold = new T3.PointLight('#ffc23a', 0, 7, 1.6); gold.position.set(0, 2.3, .9); scene.add(gold);
  }
  const out3 = k => 1 - (1 - clamp(k, 0, 1)) ** 3, boing = k => k <= 0 ? 0 : k >= 1 ? 1 : 1 - Math.exp(-6 * k) * Math.cos(k * 13);
  // Cracking: solemn, two-handed, then gravity.
  function stageCrack(o, s) {
    const on = o.phase === 'crack', t = o.since; shell.forEach(h => h.g.visible = on && t < 2.5); shell.whole.visible = t < .76; if (!on) { fx.grow = 1; fx.fall = 0; fx.round = 0; return; }
    const yx = s.yolk.x, yz = s.yolk.y, rim = [.72, .66, .62], over = [yx, 1.12, yz], a = out3(t / .6), b = sm(1.08, 1.34, t), tap = k => Math.max(0, 1 - Math.abs(t - k) / .09), hit = tap(.76) + tap(1.0), x = lerp(rim[0], over[0], b), y = lerp(lerp(3.6, rim[1], a), over[1], b) - hit * .2, z = lerp(rim[2], over[2], b), open = out3((t - 1.42) / .26), leave = sm(1.95, 2.5, t);
    for (const h of shell) { h.g.position.set(x + h.q * open * .36 + h.q * leave * 1.4, y + open * .06 + leave * 2.4, z); h.g.rotation.set(0, 0, h.q * open * .85); }
    const f = clamp((t - 1.48) / .26, 0, 1); fx.fall = t < 1.48 ? 9 : 1.0 * (1 - f * f); fx.round = .28 * (1 - sm(1.74, 1.95, t)); const sp = boing((t - 1.7) / .85); fx.grow = t < 1.7 ? .001 : Math.max(.12, sp * .999);
  }
  // Four touches around the rim; the last is always the worst spot on the egg.
  function probe(s, p) { const c = s.white.cook; let w = 0; for (let i = 0; i < N; i++) if (Math.abs(c[i] - 1.07) > Math.abs(c[w] - 1.07)) w = i; const at = [w + 15, w + 33, w + 22, w], n = clamp(Math.floor(p / .66), 0, 3), i = at[n] % N; return { i, n, u: n === 3 ? clamp((p - 1.98) / .87, 0, 1) : (p / .66) % 1, cook: c[i], last: n === 3 }; }
  function stageMeasure(o, s) {
    const on = o.phase === 'measuring', k = on ? Math.floor(o.since / 4) : -1, p = on ? o.since % 4 : 0; thermo.visible = k === 0 && p < 2.85; bob.visible = k === 2 && p < 2.85;
    if (thermo.visible) { const q = probe(s, p), a = q.i / N * TAU, e = s.white.edge[q.i] * .74, [x, z] = rot(s.white.x + Math.cos(a) * e, s.white.y + Math.sin(a) * e, s.pan.a), down = q.last ? sm(0, .3, q.u) : sm(0, .32, q.u) * (1 - sm(.82, 1, q.u)); thermo.position.set(x, .5 - down * .47 + .02, z); thermo.rotation.set(.12, 0, -.2); }
    if (bob.visible) { const [x, z] = rot(o.live.cx, o.live.cy, s.pan.a), fall = sm(.1, 2.2, p), A = s.omelette ? .42 : .55 * Math.exp(-p * 1.75) * (1 - sm(2.0, 2.3, p)), w = p * 6.4; bob.position.set(x + A * Math.cos(w), lerp(2.3, s.yolk.broken ? .19 : .235, fall), z + A * .55 * Math.sin(w * .9)); bob.rotation.set(-A * .25 * Math.sin(w * .9), 0, A * .4 * Math.cos(w)); }
  }
  const KIT = { flip: 'fork', stab: 'fork', white: 'fork', yum: 'fork', crunch: 'fork', raw: 'fork', toast: 'toast', ketchup: 'bottle' };
  // Serving is the tablecloth trick. Then the customer arrives.
  function stageServe(o, s, t) {
    const g = o.gag, on = !!g, q = on ? g.t : 0; let d = s; pours.shock = 0; pours.cry = 0;
    const pull = on ? clamp((q - .42) / .2, 0, 1) : 0, wind = on ? sm(.1, .4, q) * (1 - pull) : 0, off = pull * pull * 7 - wind * .22, c = Math.cos(-s.pan.a), n = Math.sin(-s.pan.a), wx = off, wz = off * .28; panG.position.set(wx * c - wz * n, pull * .15, wx * n + wz * c); panG.visible = pull < 1; flames.visible = glow.visible = q < .42; arm.m.visible = hand.visible = pull < 1 && !(o.phase === 'crack' && o.since < 2.45); if (pull > 0) vein.visible = false;
    oil.visible = bubbles.visible = !on || q < .42; plate.visible = on && q > .3; plate.position.set(on ? lerp(-6, 0, out3((q - .36) / .3)) : 0, -.045, 0);
    eggG.position.set(0, 0, 0); eggG.rotation.set(0, 0, 0); cust.visible = false; sauce.count = 0; rays.material.opacity = 0; gold.intensity = 0; stand.visible = true; if (!on) return d;
    const fall = clamp((q - .78) / .16, 0, 1); eggG.position.y = fall < 1 ? .012 * Math.sin(q * 60) * pull - .035 * fall * fall : -.035 + .05 * Math.max(0, Math.sin((q - .94) * 16)) * Math.exp(-(q - .94) * 7);
    const k = g.kind, T0 = g.t0, e = q - T0, pt = q - 1.15, top = g.tier === 4 ? sm(0, .3, pt) * (1 - sm(3.0, 3.12, pt)) : 0; pours.cry = g.tier === 4 ? sm(.2, .6, pt) : 0; rays.material.opacity = .85 * top; rays.rotation.y = calm ? 0 : t * .5; pours.shock = sm(T0 + .02, T0 + .14, q); gold.intensity = top * 6;
    eggG.position.y += top * (.34 + .05 * Math.sin(t * 5)); if (top && !calm) eggG.rotation.y = TAU * sm(0, 3, pt);
    stand.visible = !(k === 'ketchup' && q > T0 - .5 && e < 2.2);
    const [yx, yz] = rot(s.yolk.x, s.yolk.y, s.pan.a), [cx, cz] = rot(o.live.cx, o.live.cy, s.pan.a); cust.visible = q > T0 - .5; fork.visible = KIT[k] === 'fork'; toast.visible = k === 'toast'; bottle2.visible = k === 'ketchup'; toast.rotation.z = -.5;
    const reach = KIT[k] === 'fork' ? 1.42 : k === 'toast' ? .66 : 0, aim = (x, y, z, rz = .62, ry = -.5) => { cust.rotation.set(0, ry, rz); v.set(-reach, 0, 0).applyEuler(cust.rotation); cust.position.set(x - v.x, y - v.y, z - v.z); }, come = out3((q - T0 + .5) / .36), far = 1 - come;
    if (k === 'stab') { const hit = clamp((e + .1) / .1, 0, 1), lift = sm(1.9, 2.6, e); aim(yx + far * 3 + lift * .5, .62 - hit * .6 + far * 1.4 + lift * .5, yz + far * 1.6); if (e > 0) d = { ...s, gush: true, yolk: { ...s.yolk, broken: true, strain: 0, leakDir: -s.pan.a + .5, leak: out3(e / .9) } }; }
    else if (k === 'white') { const bite = clamp(e / 1.5, 0, 1), sw = Math.sin(bite * Math.PI * 6); aim(cx + .42 * Math.cos(bite * 5) + far * 3, .05 + Math.abs(sw) * .22 + far * 1.4 + sm(1.6, 2.2, e) * 1.5, cz + .42 * Math.sin(bite * 5) + far * 1.6); fx.grow = e > 0 ? lerp(1, .3, Math.floor(bite * 6) / 6) : 1; }
    else if (k === 'flip') { const u = sm(.3, .95, e), arc = Math.sin(u * Math.PI); aim(cx + far * 3 + sm(1.5, 2.1, e) * 2, .04 + far * 1.4 + arc * .35 + sm(1.5, 2.1, e) * 1.6, cz + far * 1.6 + .1); eggG.position.y += arc * 1.15 + u * .15; eggG.rotation.x = Math.PI * u; fx.round = -.34 * u; }
    else if (k === 'yum' || k === 'crunch') { const up = sm(.25, .95, e); aim(cx + far * 3 + up * .9, .04 + far * 1.4 + up * 2.9, cz + far * 1.6 + up * .8); eggG.position.y += up * 2.86; const [lx, lz] = rot(up * .9, up * .8, -s.pan.a); eggG.position.x = lx; eggG.position.z = lz; eggG.rotation.z = calm ? 0 : up * .25 * Math.sin(q * 14); }
    else if (k === 'raw') { const poke = Math.max(0, Math.sin(clamp(e, 0, 1.2) / 1.2 * Math.PI * 3)), push = sm(1.35, 1.9, e); aim(yx + far * 3 + push * .2, .34 - poke * .14 + far * 1.4, yz + far * 1.6 + .02); fx.round = -poke * .22; plate.position.z = -push * .55; eggG.position.add(v.set(...(([a, b]) => [a, 0, b])(rot(0, -push * .55, -s.pan.a)))); cust.position.z -= push * .55; }
    else if (k === 'toast') { const dip = clamp(e / 1.4, 0, 1), sw = Math.sin(dip * Math.PI * 4); const [lx, lz] = rot(Math.cos(s.yolk.leakDir) * .12, Math.sin(s.yolk.leakDir) * .12, s.pan.a); aim(yx + lx + sw * .22 + far * 3, .14 + far * 1.4 + sm(1.5, 2.1, e) * 1.8, yz + lz + far * 1.6, .5); }
    else { const u = clamp((e - .1) / 1.5, 0, 1), i = Math.floor(u * 149), a = i / 146 * TAU * 1.03 - 1.2, r0 = .36, done = sm(1.7, 2.3, e); aim(cx + Math.cos(a) * r0 * 1.08 + .16 + far * 3 + done * 1.5, .62 + far * 1.5 + done * 1.4, cz + Math.sin(a) * r0 + far * 1.6, .25, -.6); bottle2.rotation.z = -.25; sauce.position.set(cx, eggG.position.y + .012, cz); sauce.count = e > .1 ? i : 0; }
    return d;
  }

  function puff(x, y, z, dark) { const p = puffs.find(p => p.t >= p.life); if (!p) return; p.t = 0; p.life = dark ? 1.9 : 1.5; p.dark = dark; p.s.position.set(x, y, z); p.k = Math.random() * 9; p.s.material.color.set(dark ? '#5d5852' : '#ffffff'); }
  function drawArm(s, dt, t) {
    // the hand follows the handle round; when the arm runs out it lets go and whips back the other way
    let want = ((s.pan.a + Math.PI) % TAU + TAU) % TAU - Math.PI; const d = want - dA; dA += clamp(d, -dt * 22, dt * 22); if (Math.abs(d) < .25) dA = want; const held = Math.abs(want - dA) < .3;
    const g = s.grip, tr = calm ? 0 : g * g * .03, jx = Math.sin(t * 61) * tr, jy = Math.sin(t * 53 + 1) * tr, ang = HA + dA;
    if (held) { handle.updateWorldMatrix(true, false); v.set(2.2, .42, 0).applyMatrix4(handle.matrixWorld); } else v.set(Math.cos(ang) * 2.35, .9, Math.sin(ang) * 2.35); v.x += jx; v.y += jy;
    hand.position.copy(v); hand.rotation.set(0, -ang, 0); hand.scale.setScalar(1 + g * .12);
    const skin = [lerp(.8, .86, g), lerp(.42, .2, g), lerp(.235, .12, g)]; hand.skin.color.setRGB(...skin);
    const sx = 2.5, sy = 1.15, sz = 5.2, { A, B, p, c } = arm, P = []; const hx = v.x, hy = v.y, hz = v.z, far = clamp((Math.abs(dA) - .5) / 2, 0, 1);
    for (let i = 0; i <= A; i++) { const u = i / A, q = sm(0, 1, u), a = HA + dA * Math.pow(u, .9), rr = lerp(3.3, 2.5, u); let x = Math.cos(a) * rr, z = Math.sin(a) * rr, y = .55 + Math.sin(u * Math.PI) * .35; const k0 = sm(.28, 0, u), k1 = sm(.8, 1, u); const sag = calm ? 0 : Math.sin(t * 3 + u * 7) * .02 + Math.sin(t * 57 + u * 20) * tr; x = lerp(x, sx, 1 - sm(0, .3, u)); z = lerp(z, sz, 1 - sm(0, .3, u)); y = lerp(y, sy, 1 - sm(0, .3, u)); x = lerp(x, hx, k1); y = lerp(y, hy, k1) + sag; z = lerp(z, hz, k1); if (far < .01) { x = lerp(x, lerp(sx, hx, q), .6); z = lerp(z, lerp(sz, hz, q), .6); } P.push([x, y, z]); }
    for (let i = 0; i <= A; i++) { const u = i / A, a = P[Math.max(0, i - 1)], b = P[Math.min(A, i + 1)]; let tx = b[0] - a[0], ty = b[1] - a[1], tz = b[2] - a[2]; const l = Math.hypot(tx, ty, tz) || 1; tx /= l; ty /= l; tz /= l; const sl = Math.hypot(tz, tx) || 1, ux = -tz / sl, uz = tx / sl, wx = -ty * uz, wy = uz * tx - ux * tz, wz = ty * ux, cloth = u < .62, rad = cloth ? .25 - u * .06 + (u > .57 ? .025 : 0) : lerp(.165, .1, (u - .62) / .38) * (1 + g * .25 * Math.sin((u - .62) / .38 * Math.PI));
      for (let j = 0; j < B; j++) { const q = j / B * TAU, cs = Math.cos(q) * rad, sn = Math.sin(q) * rad, k = i * B + j; p[k * 3] = P[i][0] + ux * cs + wx * sn; p[k * 3 + 1] = P[i][1] + wy * sn; p[k * 3 + 2] = P[i][2] + uz * cs + wz * sn; const cc = cloth ? [.88, .88, .85] : skin; c[k * 3] = cc[0]; c[k * 3 + 1] = cc[1]; c[k * 3 + 2] = cc[2]; } }
    arm.g.attributes.position.needsUpdate = arm.g.attributes.color.needsUpdate = true; arm.g.computeVertexNormals();
    const vk = sm(.45, .7, g); vein.visible = vk > .01; vein.position.set(v.x - .05, v.y + .42, v.z - .1); vein.scale.setScalar(.36 * vk * (1 + .12 * Math.sin(t * 12))); vein.material.opacity = vk;
  }
  function drawJudges(s, o, dt, t) {
    const m = o.live, [yx, yz] = rot(s.yolk.x, s.yolk.y, s.pan.a), idle = o.phase === 'ready', rep = o.report, om = s.omelette, over = o.phase === 'verdict' || o.phase === 'gag' && (!o.gag || o.gag.t > 1.1), sh = pours.shock, mad = over && rep && rep.rank === 'fail' && (o.phase === 'verdict' || sh < .5); fury += ((mad ? 1 : 0) - fury) * Math.min(1, dt * 6);
    const worry = idle || o.phase === 'crack' || o.phase === 'manual' ? [0, 0, 0] : om ? [.15, .15, clamp(m.burnt * 2, 0, 1)] : [s.yolk.broken ? 1 : clamp(m.offset / .3, 0, 1), clamp((m.rough - .03) / .12, 0, 1), clamp(m.burnt * 2, 0, 1)];
    const g = o.gag, pt = g ? g.t - 1.15 : -1, perfect = g && g.tier === 4, fly = [2.95, 2.45, 3.05];
    J.forEach((j, i) => {
      const w = worry[i], eat = o.phase === 'verdict' && rep.rank === 'omelette', lean = j.lean = lerp(j.lean || 0, Math.max(w, fury * .9), Math.min(1, dt * 4)); const tx = yx - j.g.position.x, tz = yz + 2.9;
      j.hd.position.set(0, 1.38 - lean * .1, lean * .42); j.hd.rotation.set(-.22 + lean * .3 + (eat ? .1 * Math.sin(t * 9 + i) : 0), Math.atan2(tx, tz) * .6, om ? (i - 1 || .6) * .22 : calm ? 0 : Math.sin(t * .8 + i * 2) * .02); if (!calm && fury > .05) { j.hd.position.x = Math.sin(t * 47 + i) * .02 * fury; } j.hd.scale.setScalar(1 + lean * .1 + fury * .14);
      const base = [[.73, .38, .2], [.56, .27, .125], [.84, .51, .31]][i], red = fury * .75 + w * .12; j.skin.color.setRGB(lerp(base[0], .8, red), lerp(base[1], .07, red), lerp(base[2], .04, red));
      for (const e of j.eyes) { e.pu.position.set(clamp(tx * .016, -.03, .03), -.034, .03); e.scale.set(1 + w * .2 + sh * .35, 1 + w * .35 - (eat ? .75 : 0) + sh * .6 - pours.cry * (1 - sh) * .6, 1); e.br.rotation.z = e.q * (lerp(-.02, .42, Math.max(w, fury))); e.br.position.y = .195 - .035 * Math.max(w, fury) + (om ? .05 : 0) + sh * .07; }
      j.tears.forEach((m, n) => { const q = (t * .9 + n * .5 + i * .3) % 1; m.visible = pours.cry > .5 && o.phase === 'gag'; m.position.y = -.02 - (sh > .5 ? .1 : q * .24); m.scale.set(1, 1.5, .7); });
      j.mouth.scale.set(1 + fury * .5, 1 + fury * 5.5 + sh * 4.5 + (eat ? 2 + 2 * Math.sin(t * 9 + i) : 0), 1);
      const c = o.cards && o.cards[i], up = !!c; if (c && c.text + c.bad !== j.shown) { j.shown = c.text + c.bad; setCard(i, c.text, c.bad); }
      j.up = lerp(j.up, up ? 1 : 0, Math.min(1, dt * 9)); j.card.scale.setScalar(over ? 1.35 : 1); j.card.visible = j.up > .02; j.card.position.set(.5, lerp(-.5, .62, j.up), .58); j.card.rotation.z = -.1 + (mad && !calm ? .06 * Math.sin(t * 31 + i) : 0);
      // how each result is taken
      let lift = 0; if (perfect && pt > 0 && !calm) { const k = sm(0, .35, pt) * (1 - sm(fly[i] - .12, fly[i], pt)); lift = k * (.34 + .16 * Math.sin(pt * 5 + i * 2)); j.hd.rotation.z += k * .3 * Math.sin(pt * 9 + i); j.hd.rotation.x -= k * .35; const doubt = sm(fly[i], fly[i] + .25, pt) * (1 - sh); if (doubt) { const look = i === 1 ? (pt < 3.3 ? 1 : pt < 3.95 ? -1 : 1) : pt < 3.8 ? 1 : i ? -1 : 1; j.hd.rotation.y = lerp(j.hd.rotation.y, look * .75, doubt); j.hd.rotation.x += doubt * .22; for (const e of j.eyes) { e.pu.position.x = look * .03 * doubt; e.br.position.y += .05 * doubt; } } }
      j.g.position.y = -.42 + lift; if (g && g.tier === 3) { const k = sm(.35 + i * .16, .6 + i * .16, pt) * (1 - sh); j.hd.position.y -= k * .62; j.hd.position.z += k * .42; j.hd.rotation.x += k * 1.15; }
      const clap = g && pt > 0 && pt < g.party && (g.tier === 2 || g.tier === 1 && i === 1); j.claps.forEach((m, n) => { m.visible = !!clap; m.position.x = (n ? 1 : -1) * (.07 + .17 * Math.abs(Math.sin(t * (g && g.tier === 1 ? 5 : 11) + i))); });
    });
  }

  function draw(s0, o, dt, t) {
    stageCrack(o, s0); stageMeasure(o, s0); const s = stageServe(o, s0, t);
    { const close = o.phase === 'measuring' && o.since < 12 && o.since % 4 >= 2.85; eggG.visible = !close; if (close) panG.visible = oil.visible = bubbles.visible = glow.visible = flames.visible = arm.m.visible = hand.visible = vein.visible = false; } // nothing between the lens and a judge
    flat += (({ cooking: 1, broken: 1, manual: 1 })[o.phase] ? 1 - flat : -flat) * Math.min(1, dt * 9); const n0 = Math.hypot(s.tilt.x, s.tilt.y), n = n0 * flat; tiltG.setRotationFromAxisAngle(v.set(n0 ? s.tilt.y / n0 : 1, 0, n0 ? -s.tilt.x / n0 : 0), n * .4); tiltG.position.set(0, .02 + n * .26, 0); spinG.rotation.y = -s.pan.a; spinA = s.pan.a; spinG.updateMatrixWorld(true);
    glow.position.set(Math.cos(s.hot) * .6, .001, Math.sin(s.hot) * .6); drawWhite(s, t); drawYolk(s, dt, t);
    const w = s.white, avg = w.cook.reduce((a, c) => a + c) / N;
    for (let i = 0; i < 84; i++) { const a = i * 2.399 % TAU, j = Math.floor(a / TAU * N), q = (t * (.9 + i % 5 * .22) + i * .37) % 1, life = o.phase === 'ready' ? .4 : clamp(.35 + w.cook[j] * 1.6, 0, 1), e = w.edge[j] * (1.0 + .045 * ((i * 7 % 9) / 9 - .2)), r = (.008 + .016 * ((i * 11 % 7) / 7)) * Math.sin(q * Math.PI) * life; tmp.position.set(w.x + Math.cos(a) * e, .008, w.y + Math.sin(a) * e); tmp.rotation.set(0, 0, 0); tmp.scale.set(r, r * .8, r); tmp.updateMatrix(); bubbles.setMatrixAt(i, tmp.matrix); } bubbles.instanceMatrix.needsUpdate = true;
    const fc = new T3.Color(); for (let i = 0; i < 64; i++) { const a = i / 64 * TAU, h = .5 + .5 * Math.cos(a - s.hot), hot = sm(.62, 1, h), fl = calm ? 1 : .78 + .22 * Math.sin(t * 17 + i * 2.7) * Math.sin(t * 11 + i); tmp.position.set(Math.cos(a) * lerp(1.13, 1.3, hot), -.3, Math.sin(a) * lerp(1.13, 1.3, hot)); tmp.rotation.set(0, 0, 0); tmp.scale.set(1 + hot * 1.1, (.2 + .62 * hot) * fl, 1 + hot * 1.1); tmp.updateMatrix(); flames.setMatrixAt(i, tmp.matrix); if (hot > .25) fc.setRGB(1, .2 + .24 * (i % 2), .01); else fc.setRGB(.03, .24, .95); flames.setColorAt(i, fc); } flames.instanceMatrix.needsUpdate = flames.instanceColor.needsUpdate = true;
    if (arm.m.visible) drawArm(s, dt, t); drawJudges(s0, o, dt, t); if (o.phase === 'crack' && o.since < 1.7) bubbles.visible = false;
    if (o.phase === 'cooking' || o.phase === 'broken') { sway += dt; if (sway > .13) { sway = 0; const i = Math.random() * N | 0, a = i / N * TAU, q = w.cook[i] > 1.35 ? 1 : Math.random() * .8; v.set(w.x + Math.cos(a) * w.edge[i] * q, .08, w.y + Math.sin(a) * w.edge[i] * q).applyMatrix4(spinG.matrixWorld); if (w.cook[i] > 1.35 || Math.random() < avg) puff(v.x, v.y, v.z, w.cook[i] > 1.35); } }
    for (const p of puffs) { p.t += dt; const q = p.t / p.life; p.s.visible = q < 1; if (q < 1) { p.s.position.y += dt * .75; p.s.position.x += Math.sin(p.t * 3 + p.k) * dt * .12; p.s.scale.setScalar(.12 + q * (p.dark ? .75 : .55)); p.s.material.opacity = (p.dark ? .5 : .13) * Math.sin(q * Math.PI); } }
    place(o, dt); shake = Math.max(0, shake - dt * 2); R.render(scene, cam);
  }
  const aimCam = (x, y, z, el, d) => { const q = calm ? 0 : shake * .05; cam.position.set(x + Math.sin(shake * 60) * q, y + Math.sin(el) * d, z + Math.cos(el) * d); cam.lookAt(x + Math.sin(shake * 50) * q, y, z); cam.updateMatrixWorld(); };
  function place(o, dt) {
    const tall = H > W, asp = W / H, k = Math.tan(cam.fov * Math.PI / 360), dist = (w, h) => Math.max(w / (2 * k * asp), h / (2 * k)); cam.aspect = asp; cam.clearViewOffset(); cam.updateProjectionMatrix();
    if (shown.tall !== tall) { shown.tall = tall; J.forEach((j, i) => { j.g.position.x = (i - 1) * (tall ? .96 : 1.34); j.g.scale.setScalar(tall ? .68 : .86); }); }
    if (o.phase === 'photo') return aimCam(0, 0, 0, o.el || 1.5, dist(o.need || 1.75, o.need || 1.75));
    if (o.phase === 'measuring') { // hard cuts, like an inspection broadcast
      cut = true; const n = Math.floor(o.since / 4), p = o.since % 4, push = calm ? 1 : 1 - .05 * p; if (n < 3 && p >= 2.85) { const j = J[2 - n], s = j.g.scale.x; return aimCam(j.g.position.x + .2 * s, -.42 + 1.12 * s, j.g.position.z + .3, .2, dist(2.1 * s, 1.75 * s) * (calm ? 1 : 1.06 - .05 * p)); }
      const [x, z] = rot(o.live.cx, o.live.cy, spinA); if (n === 0) aimCam(x, .1, z, .95, dist(2.0, 2.0) * push); else if (n === 1) aimCam(x, 0, z, 1.53, dist(2.1, 2.3)); else if (n === 2) aimCam(x, .28, z, .5, dist(1.7, 1.7) * push * push); else aimCam(x, 0, z, 1.5, dist(1.9, 3.0));
      if (n < 1 || n > 2) { cam.setViewOffset(W, H, 0, H * (n ? .12 : tall ? .06 : .13), W, H); cam.updateProjectionMatrix(); } return;
    }
    let d, ox = 0, oy = 0, el = .82, ty = .2, tz = -.62; const b = o.sheet;
    if (o.gag) { // every judge and every card has to be on screen: fit them, then frame
      el = .74; const s = J[0].g.scale.x, P = [[J[0].g.position.x - .62 * s, -.42 + 2.12 * s, -2.35], [J[2].g.position.x + 1.02 * s, -.42 + 2.12 * s, -2.35], [J[2].g.position.x + 1.02 * s, .1, -1.9], [-1.31, 0, 0], [1.31, 0, 0], [0, -.05, .95]], box = b ? (tall ? [6, 60, W - 6, b.top - 8] : [10, 8, b.left - 10, H - 8]) : [8, Math.min(70, H * .13), W - 8, H * (tall ? .8 : .86)]; let q; d = dist(4, 4);
      for (let n = 0; n < 4; n++) { aimCam(0, ty, tz, el, d); q = [1e9, 1e9, -1e9, -1e9]; for (const [x, y, z] of P) { v.set(x, y, z).project(cam); const sx = (v.x + 1) / 2 * W, sy = (1 - v.y) / 2 * H; q = [Math.min(q[0], sx), Math.min(q[1], sy), Math.max(q[2], sx), Math.max(q[3], sy)]; } if (n < 3) d *= Math.max((q[2] - q[0]) / (box[2] - box[0]), (q[3] - q[1]) / (box[3] - box[1])); }
      ox = (q[0] + q[2] - box[0] - box[2]) / 2; oy = (q[1] + q[3] - box[1] - box[3]) / 2;
    } else d = dist(tall ? 3 : 4.1, tall ? 4.4 : 4.05);
    const m = cut || shown.d === undefined || shown.w !== W || shown.h !== H ? 1 : 1 - Math.exp(-7 * dt); cut = false; shown.w = W; shown.h = H; shown.d = lerp(shown.d || d, d, m); shown.ox = lerp(shown.ox || 0, ox, m); shown.oy = lerp(shown.oy || 0, oy, m); shown.el = lerp(shown.el || el, el, m);
    aimCam(0, ty, tz, shown.el, shown.d); cam.setViewOffset(W, H, shown.ox, shown.oy, W, H); cam.updateProjectionMatrix();
  }
  // the proof photo: straight down, square, sharper than the screen. cb gets the canvas and a matching project().
  function snap(s, o, size, cb) {
    const w = W, h = H, pr = R.getPixelRatio(), k = { ...shown }; W = H = size; R.setPixelRatio(1); R.setSize(size, size, false); shake = 0; const f = flat; flat = 0; draw(s, { phase: 'photo', since: 9, report: null, live: EggCore.measure(s), gag: null, sheet: null, cards: null, ...o }, 0, 5); try { cb(R.domElement); } finally { W = w; H = h; flat = f; shown = k; cut = true; R.setPixelRatio(pr); R.setSize(w, h, false); }
  }
  return {
    init, draw, snap, probe, resize(w, h, dpr) { W = w; H = h; R.setPixelRatio(dpr); R.setSize(w, h, false); }, kick(k = 1) { shake = Math.max(shake, k); }, steam() { for (let i = 0; i < 12; i++) puff(Math.cos(i * 2.4) * .4, .1, Math.sin(i * 2.4) * .4, false); }, reset() { cut = true; fury = 0; Object.assign(jig, { x: 0, y: 0, vx: 0, vy: 0, px: 0, py: 0 }); dA = 0; for (const p of puffs) p.t = 99; },
    project(x, y, h = .06) { v.set(x, h, y).applyMatrix4(spinG.matrixWorld).project(cam); return [(v.x + 1) / 2 * W, (1 - v.y) / 2 * H]; }
  };
})();
