/* NEKOSTAGE prototype 0.1 — web front end (Three.js r128).
   Everything you can change without compiling is in this file and in the assets/ folder. */
'use strict';

// ---------------------------------------------------------------- data
const A = 'assets/';
const EXPR = ['normal','blink','sing_soft','sing','shout','happy','focus','surprised','passion'];
const MEMBERS = [
  { id:'riku', skinIdx:2, name:'RIKU', role:'Drums',    skin:'#f7c8a0', inst:'drums',  pos:[0, 0.72, -2.55],
    outfits:['stage','street','hoodie','sport','denim','camo'], styles:['cherry','midnight','pearl','electronic'] },
  { id:'sora', skinIdx:3, name:'SORA', role:'Keyboard', skin:'#efc59c', inst:'keys',   pos:[-3.3, 0, -1.3],
    outfits:['default','suit','turtleneck','tux','polo','zip_hoodie','vest'], styles:['red_stage','black_synth','keytar','grand_piano'] },
  { id:'kai', skinIdx:2,  name:'KAI',  role:'Guitar',   skin:'#f3c49c', inst:'guitar', pos:[-1.9, 0, 0.1],
    outfits:['default','leather','aloha','cozy','track','punk','velvet'], styles:['orange','singlecut','metal_v','pink_strat','acoustic'] },
  { id:'neko', skinIdx:1, name:'NEKO', role:'Vocals',   skin:'#fde2cf', inst:'mic',    pos:[0, 0, 0.9],
    outfits:['default','idol','cat_tee','sailor','yukata','rocker','cheer'], styles:['classic','vintage','wireless','sparkle'] },
  { id:'mira', skinIdx:2, name:'MIRA', role:'Bass',     skin:'#f1c7a0', inst:'bass',   pos:[2.0, 0, 0.1],
    outfits:['default','moon','overall','varsity','goth','sporty','cardigan'], styles:['navy','red_classic','white_jazz','black_5string'] },
];
const STYLE_NAMES = { cherry:'Cherry red', midnight:'Midnight black', pearl:'White pearl', electronic:'Electronic',
  red_stage:'Red stage', black_synth:'Black synth', keytar:'Keytar', grand_piano:'Grand piano',
  orange:'Orange', singlecut:'Singlecut', metal_v:'Metal V', pink_strat:'Pink strat', acoustic:'Acoustic',
  classic:'Classic mic', vintage:'Vintage mic', wireless:'Wireless mic', sparkle:'Sparkle mic',
  navy:'Navy', red_classic:'Classic red', white_jazz:'White jazz', black_5string:'Black 5-string' };
MEMBERS.forEach(m => { m.outfit = m.outfits[0]; m.style = m.styles[0]; });
// stage presets: where the LED goes on each backdrop, how tall the side pieces are, and what fits with it
const STAGES = {
  festival:{ name:'FESTIVAL',   led:{ y:2.6, w:9.2, h:5.18 }, sideH:6.4, sideX:6.4, crowd:'festival', palette:0, bg:'#07070a', frontY:-0.05 },
  club:    { name:'CLUB',       led:{ y:5.4, w:7.2, h:4.05 }, sideH:3.6, sideX:5.4, crowd:'metal',    palette:2, bg:'#0a0607', frontY:-0.05 },
  idol:    { name:'IDOL ARENA', led:{ y:3.5, w:9.8, h:2.95 }, sideH:4.4, sideX:6.0, crowd:'idol',     palette:1, bg:'#0b0810', frontY:-0.05, extra:[{ img:'balloons.png', h:2.0, x:-5.0, z:1.6 }, { img:'balloons.png', h:1.7, x:5.1, z:1.7 }] },
};
const SLEEVELESS = ['riku/stage', 'riku/sport'];
const BAND_ARMS = false;   // band arms off for now (crowd arms stay); set true to bring them back

const SHOTS = [
  { id:'wide',  label:'Wide' },
  { id:'med',   label:'Medium', target:true },
  { id:'mcu',   label:'Medium close', target:true },
  { id:'cu',    label:'Close up', target:true },
  { id:'low',   label:'Low angle', target:true },
  { id:'crowd', label:'From the crowd' },
  { id:'orbit', label:'Orbit' },
];
const PALETTES = [
  ['#ff7a1a','#ffd23f','#ff3d6e'], ['#3dd6ff','#7a5cff','#ff4fd8'], ['#ff2b2b','#ffffff','#ff2b2b'], ['#4fffb0','#3d8bff','#e6ff4f'],
];

const S = {   // state
  playing:false, t:0, dur:180, bpm:124, mode:'auto', aspect:'16:9',
  camMode:'auto', shot:'wide', target:'neko', trans:'cut', shake:0.3,
  crowdPreset:'festival', density:60, energy:1.0, props:'mix', palette:0,
  fx:{ beams:true, strobe:true, smoke:true, confetti:true, led:true },
  audio:null, analyser:null, src:null, audioCtx:null, fileName:null,
  home:true,   // the projects screen covers the editor; nothing is rendered behind it
};

// ---------------------------------------------------------------- three setup
const canvas = document.getElementById('gl');
const renderer = new THREE.WebGLRenderer({ canvas, antialias:true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.outputEncoding = THREE.sRGBEncoding;
const scene = new THREE.Scene();
scene.background = new THREE.Color('#07070a');
scene.fog = new THREE.Fog('#07070a', 16, 34);
const camera = new THREE.PerspectiveCamera(40, 16/9, 0.05, 80);
camera.position.set(0, 3.2, 11);

const loader = new THREE.TextureLoader();
const texCache = {};
// pictures imported in this session without the engine live as blob: URLs, keyed by their asset path
const BLOB = {};
const assetURL = path => BLOB[path] || A + path;
// custom pictures cut in the app are stored under assets/custom and named with a "c:" prefix in lists
const CUSTOM = { outfits:{}, faces:{}, styles:{}, crowds:[] };
const isC = v => typeof v === 'string' && v.startsWith('c:');
const outfitBase = (m, o = m.outfit) => isC(o) ? `custom/band/${m.id}/outfits/${o.slice(2)}/` : `band/${m.id}/outfits/${o}/`;
const faceBase = (m, f = m.face || 'default') => isC(f) ? `custom/band/${m.id}/faces/${f.slice(2)}/` : `band/${m.id}/`;
const crowdBase = p => isC(p) ? `custom/crowd/${p.slice(2)}/` : `crowd/${p}/`;
function tex(path){
  if (!texCache[path]) {
    const t = loader.load(assetURL(path));
    t.encoding = THREE.sRGBEncoding; t.anisotropy = 4;
    texCache[path] = t;
  }
  return texCache[path];
}
// A flat card anchored at bottom-centre. Size set by width or height once the image is known.
function card(path, { w, h, anchor='bottom', alphaTest=0.45, depthWrite=true, flip=false } = {}){
  const g = new THREE.PlaneGeometry(1, 1);
  if (anchor === 'bottom') g.translate(0, 0.5, 0);
  else if (anchor === 'top') g.translate(0, -0.5, 0);
  const t = tex(path);
  const mat = new THREE.MeshBasicMaterial({ map:t, transparent:true, alphaTest, depthWrite, side:THREE.DoubleSide });
  const mesh = new THREE.Mesh(g, mat);
  mesh.userData.size = { w:w||1, h:h||1 };
  const fit = () => {
    const ar = t.image.width / t.image.height;
    if (w) mesh.scale.set(w, w / ar, 1); else mesh.scale.set(h * ar, h, 1);
    mesh.userData.size = { w:mesh.scale.x, h:mesh.scale.y };
    if (flip) mesh.scale.x *= -1;
  };
  if (t.image && t.image.width) fit(); else { const iv = setInterval(() => { if (t.image && t.image.width){ fit(); clearInterval(iv);} }, 50); }
  return mesh;
}
function setCardTex(mesh, path){ mesh.material.map = tex(path); mesh.material.needsUpdate = true; }

// arm: capsule texture drawn per skin colour, origin at the shoulder
const armTexCache = {};
function armTex(skin){
  if (armTexCache[skin]) return armTexCache[skin];
  const c = document.createElement('canvas'); c.width = 64; c.height = 256;
  const x = c.getContext('2d');
  x.lineCap = 'round';
  x.strokeStyle = '#241726'; x.lineWidth = 34; x.beginPath(); x.moveTo(32, 22); x.lineTo(32, 228); x.stroke();
  x.strokeStyle = skin; x.lineWidth = 22; x.beginPath(); x.moveTo(32, 22); x.lineTo(32, 228); x.stroke();
  x.fillStyle = '#241726'; x.beginPath(); x.arc(32, 226, 26, 0, 7); x.fill();
  x.fillStyle = skin; x.beginPath(); x.arc(32, 226, 19, 0, 7); x.fill();
  const t = new THREE.CanvasTexture(c); t.encoding = THREE.sRGBEncoding;
  return armTexCache[skin] = t;
}
// ---------------------------------------------------------------- arms
// Two sprites per arm (upper arm, forearm + hand) from assets/band/arms, bent at the elbow with 2-bone IK.
const ARM_K = 0.14 / 100;           // world units per pixel of the half-size arm sprites
const ARM_W = 0.14;                 // tube thickness
function sleeveTex(col){
  const key = 'sl' + col; if (armTexCache[key]) return armTexCache[key];
  const c = document.createElement('canvas'); c.width = 64; c.height = 96;
  const x = c.getContext('2d');
  x.fillStyle = '#241726'; x.beginPath(); x.roundRect ? x.roundRect(2, 2, 60, 92, [30, 30, 6, 6]) : x.rect(2, 2, 60, 92); x.fill();
  x.fillStyle = col; x.beginPath(); x.roundRect ? x.roundRect(8, 8, 48, 80, [24, 24, 3, 3]) : x.rect(8, 8, 48, 80); x.fill();
  x.fillStyle = 'rgba(0,0,0,0.12)'; x.fillRect(40, 10, 14, 76);
  const t = new THREE.CanvasTexture(c); t.encoding = THREE.sRGBEncoding;
  return armTexCache[key] = t;
}
function makeArm(skin, side, sleeve, s = 1.3){
  const g = new THREE.Group();
  const mk = (p, h) => { const m = card(p, { h, anchor:'top', flip: side < 0 }); g.add(m); return m; };
  const up = mk(`band/arms/upper_${skin}.png`, 252 * ARM_K * s);
  const lo = mk(`band/arms/lower_${skin}.png`, 354 * ARM_K * s);
  lo.position.z = 0.004;
  let sl = null;
  if (sleeve){
    const sg = new THREE.PlaneGeometry(1, 1); sg.translate(0, -0.5, 0);
    sl = new THREE.Mesh(sg, new THREE.MeshBasicMaterial({ map:sleeveTex(sleeve), transparent:true, alphaTest:0.4, side:THREE.DoubleSide }));
    sl.scale.set(ARM_W * s * 1.25, 252 * ARM_K * s * 0.5, 1); sl.position.z = 0.008; g.add(sl);
  }
  g.userData = { up, lo, sl, side, s, L1: (252 * ARM_K - ARM_W * 0.6) * s, L2: 354 * ARM_K * 0.78 * s };
  return g;
}
// shoulder (x1,y1) to hand target (x2,y2), elbow bowing outward
function aimArm(arm, x1, y1, x2, y2, z){
  const { up, lo, sl, side, s, L1, L2 } = arm.userData;
  arm.visible = BAND_ARMS;
  let dx = x2 - x1, dy = y2 - y1, d = Math.hypot(dx, dy);
  const dd = Math.min(Math.max(d, 0.05), L1 + L2 - 0.002);
  const base = Math.atan2(dy, dx);
  const A = Math.acos(Math.min(1, Math.max(-1, (L1 * L1 + dd * dd - L2 * L2) / (2 * L1 * dd))));
  // pick which way the elbow bends once, then keep it, so the arm never flips between frames
  if (arm.userData.bend === undefined){
    let best = null;
    for (const s of [1, -1]){
      const eyy = y1 + L1 * Math.sin(base + s * A), exx = x1 + L1 * Math.cos(base + s * A);
      const score = -eyy + (exx - x1) * side * 0.35;   // elbows hang down, a little outward
      if (!best || score > best.score) best = { s, score };
    }
    arm.userData.bend = best.s;
  }
  const bs = arm.userData.bend;
  const ex = x1 + L1 * Math.cos(base + bs * A), ey = y1 + L1 * Math.sin(base + bs * A);
  const rot = (vx, vy) => Math.atan2(vx, -vy);
  const r1 = rot(ex - x1, ey - y1), r2 = rot(x2 - ex, y2 - ey);
  const lift = ARM_W * 0.3 * s;
  up.position.set(x1 - Math.sin(r1) * lift, y1 + Math.cos(r1) * lift, 0); up.rotation.z = r1;
  lo.position.set(ex - Math.sin(r2) * lift, ey + Math.cos(r2) * lift, 0.004); lo.rotation.z = r2;
  if (sl){ sl.position.set(up.position.x, up.position.y, 0.008); sl.rotation.z = r1; }
  arm.position.z = z;
  arm.userData.hand = [ex + Math.sin(r2) * L2, ey - Math.cos(r2) * L2, r2];
  arm.userData.target = [x2, y2, d];
  if (S.debug){
    for (const [k, col, p] of [['dbT', '#ff0000', [x2, y2]], ['dbH', '#00ff00', arm.userData.hand], ['dbE', '#0000ff', [ex, ey]]]){
      if (!arm.userData[k]){ const mm = new THREE.Mesh(new THREE.PlaneGeometry(0.05, 0.05), new THREE.MeshBasicMaterial({ color:col, depthTest:false })); mm.renderOrder = 99; arm.parent.add(mm); arm.userData[k] = mm; }
      arm.userData[k].position.set(p[0], p[1], 0.3);
    }
  }
}
// a drumstick held in the hand
function makeStick(){
  const c = document.createElement('canvas'); c.width = 24; c.height = 256; const x = c.getContext('2d');
  x.lineCap = 'round'; x.strokeStyle = '#241726'; x.lineWidth = 16; x.beginPath(); x.moveTo(12, 12); x.lineTo(12, 244); x.stroke();
  x.strokeStyle = '#e8bf86'; x.lineWidth = 9; x.beginPath(); x.moveTo(12, 12); x.lineTo(12, 244); x.stroke();
  const t = new THREE.CanvasTexture(c); t.encoding = THREE.sRGBEncoding;
  const g = new THREE.PlaneGeometry(1, 1); g.translate(0, 0.5, 0);
  const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ map:t, transparent:true, alphaTest:0.4, side:THREE.DoubleSide }));
  m.scale.set(0.045, 0.55, 1); return m;
}
// main colour of an outfit, taken from the side of the torso image
function outfitColor(path, cb){
  const t = tex(path);
  const go = () => { const c = document.createElement('canvas'); c.width = c.height = 1; const x = c.getContext('2d');
    const im = t.image; x.drawImage(im, im.width * 0.14, im.height * 0.45, 4, 4, 0, 0, 1, 1);
    const d = x.getImageData(0, 0, 1, 1).data; cb(`rgb(${d[0]},${d[1]},${d[2]})`); };
  if (t.image && t.image.width) go(); else { const iv = setInterval(() => { if (t.image && t.image.width){ clearInterval(iv); go(); } }, 50); }
}

// ---------------------------------------------------------------- stage
const stage = new THREE.Group(); scene.add(stage);
function buildStage(name = S.stage || 'festival'){
  S.stage = name; const C = STAGES[name], P = `stage/${name}/`;
  stage.clear();
  scene.background = new THREE.Color(C.bg); scene.fog.color.set(C.bg);
  const back = card(P + 'backdrop.jpg', { w:24, anchor:'center', alphaTest:0 });
  back.position.set(0, 4.2, -5.2); stage.add(back);
  // LED panel fitted onto the screen area of this backdrop
  const lt = tex(P + 'led_screen.jpg');
  const led = new THREE.Mesh(new THREE.PlaneGeometry(C.led.w, C.led.h), new THREE.MeshBasicMaterial({ map:lt }));
  led.position.set(0, C.led.y, -5.15); led.name = 'led'; stage.add(led);
  const frame = new THREE.Mesh(new THREE.PlaneGeometry(C.led.w + 0.16, C.led.h + 0.16), new THREE.MeshBasicMaterial({ color:'#15131a' }));
  frame.position.set(0, C.led.y, -5.16); frame.name = 'ledframe'; stage.add(frame);
  const floorT = tex(P + 'floor.jpg'); floorT.wrapS = floorT.wrapT = THREE.RepeatWrapping; floorT.repeat.set(3, 1.5);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(14, 7.6), new THREE.MeshBasicMaterial({ map:floorT }));
  floor.rotation.x = -Math.PI/2; floor.position.set(0, 0, -1.4); stage.add(floor);
  const front = new THREE.Mesh(new THREE.PlaneGeometry(14, 1), new THREE.MeshBasicMaterial({ color:'#121216' }));
  front.position.set(0, -0.5, 2.4); stage.add(front);
  const riser = card(P + 'riser.png', { w:3.4 });
  riser.position.set(0, 0, -2.0); stage.add(riser);
  const rtop = new THREE.Mesh(new THREE.PlaneGeometry(3.3, 1.4), new THREE.MeshBasicMaterial({ color:'#2a2b31' }));
  rtop.rotation.x = -Math.PI/2; rtop.position.set(0, 0.72, -2.7); stage.add(rtop);
  const sl = card(P + 'side_left.png', { h:C.sideH }); sl.position.set(-C.sideX, 0, -1.6); stage.add(sl);
  const sr = card(P + 'side_right.png', { h:C.sideH }); sr.position.set(C.sideX, 0, -1.6); stage.add(sr);
  const fp = card(P + 'front_props.png', { w:12.5 }); fp.position.set(0, C.frontY, 2.25); stage.add(fp);
  for (const x of C.extra || []){ const e = card(P + x.img, { h:x.h }); e.position.set(x.x, 0, x.z); stage.add(e); }
  const pit = new THREE.Mesh(new THREE.PlaneGeometry(40, 20), new THREE.MeshBasicMaterial({ color:'#0b0b0e' }));
  pit.rotation.x = -Math.PI/2; pit.position.set(0, -1, 10); stage.add(pit);
}
buildStage();

// ---------------------------------------------------------------- band rigs
const rigs = {};
function buildMember(m){
  const g = new THREE.Group(); g.position.set(...m.pos);
  const base = outfitBase(m);
  const r = { m, g, hit:{}, exprT:0, expr:'normal', blinkT:2+Math.random()*3, bob:0, act:0 };
  r.shoes = card(base + 'shoes.png', { w:0.62 }); r.shoes.position.z = 0.03;
  r.legs  = card(base + 'legs.png',  { w:0.5 });  r.legs.position.z = 0.01;
  r.body  = card(base + 'body.png',  { w:0.95 }); r.body.position.z = 0.02;
  r.head  = card(faceBase(m) + 'head_normal.png', { w:0.92 }); r.head.position.z = 0.05;
  EXPR.forEach(e => tex(faceBase(m) + `head_${e}.png`));  // preload
  const sleeveless = SLEEVELESS.includes(m.id + '/' + m.outfit);
  r.armL = makeArm(m.skinIdx, -1, null); r.armR = makeArm(m.skinIdx, 1, null);
  g.add(r.shoes, r.legs, r.body, r.head, r.armL, r.armR);
  if (!sleeveless) outfitColor(base + 'body.png', col => {
    for (const side of ['armL', 'armR']){ const old = r[side]; const nw = makeArm(m.skinIdx, side === 'armL' ? -1 : 1, col);
      g.remove(old); g.add(nw); r[side] = nw; }
  });
  r.inst = new THREE.Group(); r.inst.position.z = 0.07; g.add(r.inst);
  const I = 'instruments/', st = m.style;
  r.seat = 0;
  if (m.inst === 'guitar' || m.inst === 'bass' || st === 'keytar'){
    // held across the belly; guitar & bass turned 180 degrees (not mirrored) so the neck points to the viewer's right
    const p = isC(st) ? `custom/instruments/${m.inst}/${st.slice(2)}/axe.png`
      : m.inst === 'guitar' ? `${I}guitar/${st}/guitar.png` : m.inst === 'bass' ? `${I}bass/${st}/bass.png` : `${I}keyboard/keytar/keyboard.png`;
    r.axe = card(p, { w: m.inst === 'bass' ? 1.5 : st === 'keytar' ? 1.45 : 1.3, anchor:'center', flip: st === 'keytar' });
    r.axeTurn = st === 'keytar' ? 0 : Math.PI;
    r.inst.add(r.axe);
  } else if (m.inst === 'mic'){
    r.stand = card(I+'mic/stand_straight.png', { h:1.55 }); r.stand.position.set(0.0, 0, 0.12);
    r.mic = card(`${I}mic/mic_${st}.png`, { h:0.34, anchor:'center' });
    r.inst.add(r.stand, r.mic);
  } else if (st === 'grand_piano'){
    // SORA sits at the piano: the piano stands in front of him, he is lowered onto the bench
    r.piano = card(`${I}keyboard/grand_piano/keyboard.png`, { w:2.2 }); r.piano.position.set(0.85, 0, 0.3);
    r.inst.add(r.piano); r.seat = -0.25;   // SORA sits at the keys: the piano covers his legs, the lid opens to his right
  } else if (m.inst === 'keys'){
    // stand in front of the player; the keyboard is a real box lying on it, keys turned toward the player
    const synth = st === 'black_synth';
    r.kstand = card(`${I}keyboard/${st}/keyboard_stand.png`, { w:synth ? 1.15 : 1.0 }); r.kstand.position.set(0, 0, 0.42);
    const kt = loader.load(`${A}${I}keyboard/${st}/keyboard.png`); kt.encoding = THREE.sRGBEncoding;
    kt.center.set(0.5, 0.5); kt.rotation = Math.PI;
    const lin = c => new THREE.Color(c).convertSRGBToLinear();
    const face = new THREE.MeshBasicMaterial({ color:lin(synth ? '#2b2a2e' : '#d9303a') }), dark = new THREE.MeshBasicMaterial({ color:lin(synth ? '#6b4426' : '#8e1f28') });
    const top = new THREE.MeshBasicMaterial({ map:kt });
    r.keys = new THREE.Mesh(new THREE.BoxGeometry(synth ? 1.4 : 1.6, synth ? 0.18 : 0.13, synth ? 0.55 : 0.45), [dark, dark, top, dark, face, dark]);
    r.keys.add(new THREE.LineSegments(new THREE.EdgesGeometry(r.keys.geometry), new THREE.LineBasicMaterial({ color:'#241726' })));
    r.keys.position.set(0, synth ? 0.8 : 0.92, 0.38);
    r.inst.add(r.kstand, r.keys);
  } else if (m.inst === 'drums'){
    const D = `${I}drums/${st}/`;
    const kit = r.kit = {};
    r.stickL = makeStick(); r.stickR = makeStick(); g.add(r.stickL, r.stickR);
    const put = (k, opt, x, y, z) => { const c = card(D+k+'.png', opt); c.position.set(x, y, z); r.inst.add(c); kit[k] = c; };
    // kit sits on the riser in front of the drummer
    put('hihat', { h:2.0 }, -1.45, 0, 0.05);
    put('crash', { h:2.6 },  1.55, 0, 0.05);
    put('floortom', { w:0.78 }, 1.0, 0, 0.12);
    put('snare', { w:0.72 }, -0.82, 0.3, 0.14);
    put('kick',  { w:1.35 },  0.0, 0, 0.2);
    put('tom1',  { w:0.5 }, -0.3, 1.2, 0.25);
    put('tom2',  { w:0.55 },  0.33, 1.2, 0.25);
    r.inst.position.set(0, 0, 0.4);
  }
  scene.add(g);
  return r;
}
function rebuildMember(m){ if (rigs[m.id]) scene.remove(rigs[m.id].g); rigs[m.id] = buildMember(m); }
MEMBERS.forEach(rebuildMember);

function setExpr(r, e, hold=0){
  if (r.expr === e && hold <= 0) return;
  r.expr = e; r.exprT = hold;
  setCardTex(r.head, faceBase(r.m) + `head_${e}.png`);
}

// ---------------------------------------------------------------- crowd
const crowdG = new THREE.Group(); scene.add(crowdG);
let crowd = [];
function rand(seed){ let s = seed; return () => (s = (s * 16807) % 2147483647) / 2147483647; }
let RNG = rand(20261209);
function buildCrowd(){
  crowdG.clear(); crowd = [];
  const R = rand(7), n = S.density;
  const propList = { mix:['lighter','phone','lightstick_pink','lightstick_blue','sign','foam_hand'], lightstick:['lightstick_pink','lightstick_blue'], phone:['phone'], none:[] }[S.props];
  for (let i = 0; i < n; i++){
    const row = Math.floor(i / 14), col = i % 14;
    const x = -7 + col + (row % 2 ? 0.5 : 0) + (R() - 0.5) * 0.4;
    const z = 3.2 + row * 0.85 + (R() - 0.5) * 0.3;
    const k = 1 + Math.floor(R() * 8);
    const c = card(crowdBase(S.crowdPreset) + `back_${String(k).padStart(2,'0')}.png`, { h:1.15 + R() * 0.2 });
    c.position.set(x, -1, z);
    const p = { c, x, z, ph:R() * 6.28, amp:0.6 + R() * 0.6, prop:null };
    const hasProp = propList.length && R() < 0.3;
    if (hasProp || R() < 0.3){
      // raised arm(s): seen from behind, pointing up, swaying to the beat
      const skin = 1 + Math.floor(R() * 6), both = !hasProp && R() < 0.5;
      p.arms = [];
      for (const sd of both ? [-1, 1] : [1]){
        const g = new THREE.Group();
        const up = card(`band/arms/upper_${skin}.png`, { h:252 * ARM_K * 1.1, anchor:'top', flip: sd < 0 });
        const lo = card(`band/arms/lower_${skin}.png`, { h:354 * ARM_K * 1.1, anchor:'top', flip: sd < 0 });
        up.rotation.z = Math.PI; lo.rotation.z = Math.PI; lo.position.y = 252 * ARM_K * 1.1 - ARM_W * 0.5;
        g.add(up, lo); crowdG.add(g); p.arms.push({ g, sd, len: (252 + 354 * 0.8) * ARM_K * 1.1 });
      }
    }
    if (hasProp){
      const pr = propList[Math.floor(R() * propList.length)];
      p.prop = card(`crowd/props/${pr}.png`, { h: pr === 'sign' ? 0.5 : 0.42, anchor:'center' });
      crowdG.add(p.prop);
    }
    crowdG.add(c); crowd.push(p);
  }
}
buildCrowd();

// ---------------------------------------------------------------- lights & fx
const strobeQuad = new THREE.Mesh(new THREE.PlaneGeometry(10, 10), new THREE.MeshBasicMaterial({ color:'#ffffff', transparent:true, opacity:0, depthTest:false, depthWrite:false }));
strobeQuad.position.z = -0.3; strobeQuad.renderOrder = 999; camera.add(strobeQuad); scene.add(camera);
const beams = [];
function coneTex(){
  const c = document.createElement('canvas'); c.width = 4; c.height = 128;
  const x = c.getContext('2d'); const gr = x.createLinearGradient(0, 0, 0, 128);
  gr.addColorStop(0, 'rgba(255,255,255,0.9)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = gr; x.fillRect(0, 0, 4, 128); return new THREE.CanvasTexture(c);
}
const ctex = coneTex();
for (let i = 0; i < 8; i++){
  const g = new THREE.ConeGeometry(0.9, 9, 24, 1, true); g.translate(0, -4.5, 0);
  const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ map:ctex, transparent:true, opacity:0.16, blending:THREE.AdditiveBlending, depthWrite:false, side:THREE.DoubleSide }));
  m.position.set(-5.6 + i * 1.6, 7.2, -2.6 + (i % 2) * 1.2);
  scene.add(m); beams.push(m);
}
// smoke: soft sprites drifting on the stage floor
function smokeTex(){
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const x = c.getContext('2d'); const gr = x.createRadialGradient(64, 64, 4, 64, 64, 64);
  gr.addColorStop(0, 'rgba(255,255,255,0.35)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = gr; x.fillRect(0, 0, 128, 128); return new THREE.CanvasTexture(c);
}
const smoke = []; const stex = smokeTex();
for (let i = 0; i < 14; i++){
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map:stex, transparent:true, opacity:0.22, depthWrite:false, color:'#b9b6c8' }));
  s.scale.set(4, 2, 1); s.position.set(-7 + i, 0.5, 1.6 - (i % 3)); s.userData.v = 0.15 + Math.random() * 0.2;
  scene.add(s); smoke.push(s);
}
// confetti
const CONF = 500;
const confGeo = new THREE.BufferGeometry();
const confPos = new Float32Array(CONF * 3), confCol = new Float32Array(CONF * 3), confVel = new Float32Array(CONF * 3);
confGeo.setAttribute('position', new THREE.BufferAttribute(confPos, 3));
confGeo.setAttribute('color', new THREE.BufferAttribute(confCol, 3));
const confetti = new THREE.Points(confGeo, new THREE.PointsMaterial({ size:0.09, vertexColors:true }));
confetti.visible = false; scene.add(confetti);
let confT = 0;
function burstConfetti(){
  if (!S.fx.confetti) return;
  const pal = PALETTES[TL ? lightsAt(S.t) : S.palette].map(c => new THREE.Color(c));
  for (let i = 0; i < CONF; i++){
    confPos.set([(RNG() - 0.5) * 14, 6 + RNG() * 3, (RNG() - 0.3) * 8], i * 3);
    confVel.set([(RNG() - 0.5) * 0.6, -1 - RNG() * 1.2, (RNG() - 0.5) * 0.6], i * 3);
    const c = pal[i % pal.length]; confCol.set([c.r, c.g, c.b], i * 3);
  }
  confGeo.attributes.color.needsUpdate = true; confetti.visible = true; confT = 6;
}

// ---------------------------------------------------------------- timeline document (TL)
// Everything that happens in the song lives in TL and is edited in the timeline at the bottom:
//   drums  : hit times per drum          parts : when each player is playing [[start, end], ...]
//   camera : shot cuts                   fx    : confetti bursts
const beat = { kick:0, snare:0, hat:0, crash:0, vox:0, inst:{ guitar:0, bass:0, keys:0 }, strum:{ guitar:0, bass:0, keys:0 } };
const PARTS = ['guitar','bass','keys','vocal'];
const PART_OF = { kai:'guitar', mira:'bass', sora:'keys', neko:'vocal' };
const TR = {};   // loaded audio: { mix | drums | guitar | bass | keys | vocal : { file, an } }
let TL = null;
let last = performance.now(), prevT = 0;

function emptyTL(dur, bpm){
  return { dur, bpm, drums:{ kick:[], snare:[], hat:[], crash:[] }, parts:{ guitar:[], bass:[], keys:[], vocal:[] },
           camera:[], fx:{ confetti:[] }, env:{}, env_dt:0.05, wave:[], fromAudio:false };
}
function demoTL(){
  const bpm = 124, bl = 60 / bpm, bar = bl * 4, dur = 64 * bar, T = emptyTL(+dur.toFixed(2), bpm);
  for (let i = 0; i * bl / 2 < dur; i++){
    const t = +(i * bl / 2).toFixed(3), st = i % 8;
    T.drums.hat.push(t); if (st % 2 === 0) T.drums.kick.push(t); if (st === 2 || st === 6) T.drums.snare.push(t); if (i % 64 === 0) T.drums.crash.push(t);
  }
  const R = (a, b) => [+(a * bar).toFixed(2), +(b * bar).toFixed(2)];
  T.parts.bass = [R(0, 64)]; T.parts.guitar = [R(4, 28), R(32, 64)]; T.parts.keys = [R(8, 16), R(24, 32), R(48, 64)];
  for (let b = 8; b < 64; b += 4) T.parts.vocal.push(R(b, b + 3));
  T.fx.confetti = T.drums.crash.filter(t => t >= 16 * bar);
  const R2 = rand(3); T.wave = Array.from({ length:900 }, (_, i) => +(0.25 + 0.55 * R2() * (0.6 + 0.4 * Math.sin(i / 40))).toFixed(3));
  autoCamera(T); return T;
}
function lb(arr, t){ let lo = 0, hi = arr.length; while (lo < hi){ const m = (lo + hi) >> 1; if (arr[m] < t) lo = m + 1; else hi = m; } return lo; }
function anyIn(arr, a, b){ if (!arr) return false; const i = lb(arr, a); return i < arr.length && arr[i] <= b; }
function inRegion(regs, t){ if (!regs) return false; for (const r of regs){ if (t >= r[0] && t < r[1]) return true; if (r[0] > t) return false; } return false; }
function partActive(part, t){ return inRegion(TL.parts[part], t); }
function drumsActive(t){ const D = TL.drums; return ['kick','snare','hat','crash'].some(k => anyIn(D[k], t - 1.0, t + 0.15)); }
function memberActive(m, t){ return m.inst === 'drums' ? drumsActive(t) : partActive(PART_OF[m.id], t); }
function envVal(name, t){ const e = TL.env[name]; if (!e || !e.length) return null; return e[Math.min(e.length - 1, Math.max(0, Math.floor(t / TL.env_dt)))]; }
// every timeline gets the effect lanes, even ones saved before they existed
function ensureLanes(T){
  T.lights = T.lights && T.lights.length ? T.lights : [{ t:0, pal:S.palette || 0 }];
  T.fx = T.fx || {}; T.fx.confetti = T.fx.confetti || [];
  T.fx.strobe = T.fx.strobe || [[0, T.dur]];
  T.fx.smoke = T.fx.smoke || [[0, T.dur]];
  T.crowd = T.crowd && T.crowd.length ? T.crowd : [[0, 0.7]];
  return T;
}
function setTL(T){ TL = ensureLanes(T); S.dur = T.dur; S.bpm = T.bpm; if (S.t > S.dur) S.t = 0; }
function lightsAt(t){ let p = TL.lights[0]; for (const q of TL.lights){ if (q.t <= t) p = q; else break; } return p ? p.pal : 0; }
// crowd energy: straight lines between the keyframes
function crowdAt(t){ const k = TL.crowd; if (!k.length) return 0.7; if (t <= k[0][0]) return k[0][1];
  for (let i = 1; i < k.length; i++) if (t <= k[i][0]){ const [t0, v0] = k[i - 1], [t1, v1] = k[i]; return v0 + (v1 - v0) * (t - t0) / Math.max(1e-6, t1 - t0); }
  return k[k.length - 1][1]; }
const hasData = () => !!(TL && TL.fromAudio);

// director: one camera clip every 4 bars, aimed at someone who is actually playing
function autoCamera(T){
  T.camera = []; const R = rand(42), bar = 60 / T.bpm * 4;
  const seq = ['med','mcu','cu','wide','crowd','low','mcu','orbit','cu','med'];
  for (let t = 0, i = 0; t < T.dur; t += bar * 4, i++){
    const mid = t + bar * 2, who = [];
    if (inRegion(T.parts.vocal, mid)) who.push('neko', 'neko');
    if (inRegion(T.parts.guitar, mid)) who.push('kai');
    if (inRegion(T.parts.bass, mid)) who.push('mira');
    if (inRegion(T.parts.keys, mid)) who.push('sora');
    if (anyIn(T.drums.kick, t, t + bar * 4)) who.push('riku');
    T.camera.push({ t:+t.toFixed(2), shot: i === 0 ? 'wide' : seq[Math.floor(R() * seq.length)], target: who.length ? who[Math.floor(R() * who.length)] : 'neko' });
  }
}
function camAt(t){ const c = TL.camera; let p = c[0]; for (const q of c){ if (q.t <= t) p = q; else break; } return p || { shot:'wide', target:'neko' }; }

// TL from analysed audio: drums from the mix (AUTO) or the drum stem (STEMS), playing regions per instrument
function tlFromAnalysis(){
  const stems = S.mode === 'stems';
  const have = stems ? Object.keys(SLOTS).filter(k => TR[k] && TR[k].an) : (TR.mix && TR.mix.an ? ['mix'] : []);
  if (!have.length) return null;
  const ref = stems ? TR[have.includes('drums') ? 'drums' : have[0]] : TR.mix;
  const dur = Math.max(...have.map(k => TR[k].an.duration));
  const T = emptyTL(+dur.toFixed(2), Math.round(ref.an.bpm));
  const d = stems ? (TR.drums && TR.drums.an) : TR.mix.an;
  if (d) for (const k of ['kick','snare','hat','crash']) T.drums[k] = d[k].slice();
  for (const p of PARTS){
    const an = stems ? (TR[p] && TR[p].an) : TR.mix.an;
    if (!an) continue;
    const env = stems ? an.env.full : an.env[p];
    T.parts[p] = Analyzer.regions(env, an.env_dt, stems ? 0.2 : 0.42);
    if (p === 'vocal') T.env.vocal = env;
  }
  T.env_dt = ref.an.env_dt; T.wave = ref.an.wave; T.fromAudio = true;
  T.fx.confetti = T.drums.crash.slice();
  autoCamera(T); return T;
}

// what happens between t0 and t1
function tlEvents(t0, t1){
  const ev = [];
  if (t1 < t0) return ev;                       // jumped backwards: no burst of old hits
  for (const k of ['kick','snare','hat','crash']) if (anyIn(TL.drums[k], t0 + 1e-6, t1)) ev.push(k);
  if (anyIn(TL.fx.confetti, t0 + 1e-6, t1)) ev.push('confetti');
  if (partActive('vocal', t1)){
    const e = envVal('vocal', t1);
    beat.vox = e === null ? 0.45 + 0.4 * Math.abs(Math.sin(t1 * 5.3) * Math.sin(t1 * 1.7)) : e;
  } else beat.vox = 0;
  const e8 = 60 / TL.bpm / 2, crossed = Math.floor(t1 / e8) > Math.floor(t0 / e8);
  for (const p of ['guitar','bass','keys']){ const on = partActive(p, t1); beat.inst[p] = on ? 1 : 0; if (on && crossed) beat.strum[p] = 1; }
  return ev;
}

function shotPose(shot, targetId, t){
  const r = rigs[targetId], p = r ? r.g.position : new THREE.Vector3();
  const headY = p.y + (r ? r.headY : 1.6);
  switch (shot){
    case 'wide':  return { pos:[0, 3.0, 11.5], look:[0, 1.3, -0.5], fov:40 };
    case 'crowd': return { pos:[1.6, 0.25, 8.8], look:[0, 1.9, -1], fov:44 };
    case 'orbit': { const a = t * 0.12; return { pos:[Math.sin(a) * 9, 3.4, 2 + Math.cos(a) * 9], look:[0, 1.2, -0.8], fov:40 }; }
    case 'med':   return { pos:[p.x * 0.85, headY - 0.1, p.z + 4.3], look:[p.x, headY - 0.55, p.z], fov:36 };
    case 'mcu':   return { pos:[p.x * 0.9, headY + 0.05, p.z + 2.7], look:[p.x, headY - 0.3, p.z], fov:34 };
    case 'cu':    return { pos:[p.x, headY + 0.05, p.z + 1.55], look:[p.x, headY - 0.05, p.z], fov:32 };
    case 'low':   return { pos:[p.x + 0.7, p.y + 0.35, p.z + 2.6], look:[p.x, headY - 0.2, p.z], fov:42 };
  }
}
const camState = { pos:new THREE.Vector3(0, 3, 11.5), look:new THREE.Vector3(0, 1.3, 0), fov:40, key:'' };

// one animation step at time t; used by the live preview and by the exporter
function step(t, dt, playing){
  const ev = playing ? tlEvents(prevT, t) : [];
  if (!playing){ beat.vox = 0; for (const k in beat.inst) beat.inst[k] = 0; }
  prevT = t;
  for (const e of ev) if (e in beat) beat[e] = 1;
  if (ev.includes('confetti')) burstConfetti();
  for (const k of ['kick','snare','hat','crash']) beat[k] = Math.max(0, beat[k] - dt * (k === 'hat' ? 9 : 5));
  for (const k in beat.strum) beat.strum[k] = Math.max(0, beat.strum[k] - dt * 6);
  animateBand(t, dt, ev);
  animateCrowd(t);
  animateFx(t, dt, ev);
  animateCamera(t, dt);
  renderer.render(scene, camera);
}

function tick(now){
  const dt = Math.min(0.05, (now - last) / 1000); last = now;
  if (!EXP.running && !S.home){
    if (S.playing){
      const m = master();
      if (m){ S.t = m.currentTime; syncStems(); if (m.ended) togglePlay(false); }
      else { S.t += dt; if (S.t >= S.dur) S.t = 0; }
    }
    step(S.t, dt, S.playing);
    meters();
    if (typeof drawTimeline === 'function') drawTimeline();
  }
  requestAnimationFrame(tick);
}

function animateBand(t, dt, ev){
  const pulse = beat.kick;
  for (const m of MEMBERS){
    const r = rigs[m.id];
    const on = S.playing && !!TL && memberActive(m, t);   // only players whose instrument is sounding move
    const L = r.legs.userData.size, B = r.body.userData.size, H = r.head.userData.size;
    const bob = on ? Math.pow(m.inst === 'mic' ? Math.max(pulse * 0.6, beat.vox * 0.5) : pulse, 2) * 0.06 : 0;
    const legsY = 0.12 + (m.inst === 'drums' ? 0.25 : 0) + (r.seat || 0);  // drummer on the throne, pianist on the bench
    const bodyY = legsY + L.h * 0.82 - bob;
    const bodyTop = bodyY + B.h;
    r.legs.position.y = legsY;
    r.body.position.y = bodyY;
    r.body.scale.y = B.h; // keep fitted size
    r.head.position.y = bodyTop - H.h * 0.12 - bob * 0.5;
    r.headY = r.head.position.y + H.h * 0.5;
    const nod = on ? Math.sin(t * Math.PI * 2 * S.bpm / 120) * 0.05 : 0;
    r.head.rotation.z = nod * (m.id === 'riku' ? 1.6 : 1);
    const shY = bodyTop - 0.2, shX = B.w * 0.36;
    let act = 0;

    if (r.axe){
      const strum = on ? Math.sin(t * Math.PI * 2 * S.bpm / 60 * 2) : 0;
      // held like the reference photos: body on the player's right hip (viewer's left),
      // neck rising to the viewer's right, picking hand over the pickups, fretting hand under the neck
      const len = r.axe.userData.size.w, tilt = m.inst === 'keys' ? 0.22 : 0.38;
      const cx = 0.1, cy = bodyY + B.h * (m.inst === 'bass' ? 0.42 : 0.36);   // both sit up at the belly, away from the legs
      r.inst.position.set(cx, cy, 0.07);
      r.axe.rotation.z = r.axeTurn + tilt + strum * 0.01 + (beat.strum[m.inst] || 0) * 0.04;
      const along = f => [cx + Math.cos(tilt) * f * len, cy + Math.sin(tilt) * f * len];
      const pick = along(-0.1), fret = along(0.4);   // fretting hand holds still
      const strokeY = on ? Math.sin(t * Math.PI * 2 * S.bpm / 60 * 2) * 0.05 : 0;
      aimArm(r.armL, -shX, shY, pick[0] + 0.02, pick[1] + 0.03 + strokeY, 0.1);      // picking arm drapes over the body
      aimArm(r.armR, shX, shY, fret[0] - 0.04, fret[1] - 0.13, 0.1);  // wrist under the neck, fingers come up over it                     // fretting hand wraps under the neck
      act = on ? 0.5 + beat.strum[m.inst] * 0.5 : 0;
    } else if (m.inst === 'mic'){
      // mic stays in the stand clip, its head just under her mouth; the stand is resized to reach it
      r.inst.position.set(0, 0, 0.07);
      const mouthY = r.head.position.y + H.h * 0.26;
      const micH = r.mic.userData.size.h, micY = mouthY - 0.06 - micH / 2;
      r.mic.position.set(0, micY, 0.2); r.mic.rotation.z = 0;
      const ss = r.stand.userData.size, sh = micY - micH * 0.25;
      r.stand.visible = true; r.stand.scale.set(ss.w * sh / ss.h, sh, 1); r.stand.position.set(0, 0, 0.16);
      const reach = r.armL.userData.L1 + r.armL.userData.L2;
      const wave = on ? Math.sin(t * 5) * 0.2 : 0;
      if (beat.vox > 0.3) aimArm(r.armR, shX, shY, 0.03, micY - micH * 0.15, 0.36);        // hand on the mic, in front of it
      else aimArm(r.armR, shX, shY, shX + 0.1, shY - reach * 0.97, 0.06);
      if (beat.vox > 0.7) aimArm(r.armL, -shX, shY, -shX - 0.4, shY + 0.5 + wave, 0.06); // arm up when belting
      else aimArm(r.armL, -shX, shY, -shX - 0.1, shY - reach * 0.97, 0.06);
      act = beat.vox;
      // singer expression follows vocal level
      if (r.exprT <= 0){
        if (beat.vox > 0.85) setExpr(r, RNG() < 0.5 ? 'passion' : 'sing', 0.35);
        else if (beat.vox > 0.55) setExpr(r, 'sing', 0.25);
        else if (beat.vox > 0.15) setExpr(r, 'sing_soft', 0.2);
        else if (on && beat.crash > 0.9) setExpr(r, 'shout', 0.6);
      }
    } else if (r.piano){
      r.inst.position.set(0, 0, 0.07);
      act = on ? 0.4 + Math.abs(Math.sin(t * 9)) * 0.3 : 0;
    } else if (m.inst === 'keys'){
      r.inst.position.set(0, 0, 0.07);
      const k = r.keys.position.y + 0.08, ph = on ? Math.sin(t * 9) : 0;
      aimArm(r.armL, -shX, shY, -0.35 + ph * 0.08, k + Math.abs(ph) * 0.04, 0.2);
      aimArm(r.armR, shX, shY, 0.38, k, 0.2);   // left hand holds a chord, still
      act = on ? 0.35 + Math.abs(ph) * 0.3 : 0;
    } else if (m.inst === 'drums'){
      const kit = r.kit;
      const hit = k => on ? beat[k] : 0;
      for (const [k, e] of [['kick','kick'],['snare','snare'],['hihat','hat'],['crash','crash'],['tom1','snare'],['floortom','kick']]){
        const c = kit[k]; if (!c) continue;
        const s = c.userData.size, v = hit(e) * (k === 'tom1' || k === 'floortom' ? 0.3 : 1);
        c.scale.set(s.w * (1 + v * 0.06), s.h * (1 - v * 0.05), 1);
        if (k === 'crash' || k === 'hihat') c.rotation.z = (k === 'crash' ? -1 : 1) * v * 0.08;
      }
      // sticks: arms go up between hits and down onto the target
      const sn = kit.snare.position, hh = kit.hihat.position;
      const up = 1 - Math.max(beat.snare, beat.hat * 0.7);
      const lift = up * 0.35;
      // drummer group is on the riser; kit is placed in world-ish local coords below
      aimArm(r.armL, -shX, shY, -0.75, bodyY + 0.2 + lift * (1 - beat.snare), 0.12);
      aimArm(r.armR, shX, shY, 0.75, bodyY + 0.2 + (1 - beat.hat) * 0.3, 0.12);
      for (const [arm, st, sd] of [[r.armL, r.stickL, -1], [r.armR, r.stickR, 1]]){
        const h = arm.userData.hand; if (!h) continue;
        st.position.set(h[0], h[1] + 0.04, 0.14); st.rotation.z = h[2] + Math.PI - sd * 0.9;
        st.visible = BAND_ARMS;
      }
      act = on ? Math.max(beat.kick, beat.snare) : 0;
      if (r.exprT <= 0 && on){
        if (beat.crash > 0.9) setExpr(r, 'shout', 0.7);
        else if (beat.snare > 0.95 && RNG() < 0.08) setExpr(r, 'focus', 0.8);
      }
    }
    // shared: blink & settle back to a resting face
    r.exprT -= dt; r.blinkT -= dt;
    if (r.exprT <= 0){
      if (r.blinkT <= 0){ setExpr(r, 'blink', 0.13); r.blinkT = 2 + RNG() * 4; }
      else if (on && beat.kick > 0.9 && RNG() < 0.04) setExpr(r, 'happy', 1.2);
      else setExpr(r, 'normal', 0);
    }
    r.act += (act - r.act) * 0.2;
    const bar = document.querySelector(`.member[data-id="${m.id}"] .act i`); if (bar) bar.style.width = (r.act * 100).toFixed(0) + '%';
    // face the camera, but only around the vertical axis
    r.g.rotation.y = Math.atan2(camera.position.x - r.g.position.x, camera.position.z - r.g.position.z) * 0.85;
  }
  // drum kit stands on the stage floor in front of the riser, but belongs to RIKU's rig
}

function animateCrowd(t){
  const e = Math.min(1.5, (TL ? crowdAt(t) : 0.7) * S.energy) * (S.playing ? 1 : 0.15);
  for (const p of crowd){
    const jump = Math.max(0, Math.sin(t * Math.PI * 2 * S.bpm / 60 / 2 + p.ph)) * 0.22 * e * p.amp + beat.kick * 0.06 * e;
    p.c.position.y = -1 + jump;
    p.c.rotation.y = Math.atan2(camera.position.x - p.x, camera.position.z - p.z);
    const H = p.c.userData.size.h, W = p.c.userData.size.w;
    if (p.arms) p.arms.forEach((a, i) => {
      const sway = Math.sin(t * Math.PI * 2 * S.bpm / 60 / 2 + p.ph + i) * 0.35 * (0.3 + e);
      a.g.position.set(p.x + a.sd * W * 0.3, -1 + H * 0.3 + jump, p.z + 0.03);
      a.g.rotation.set(0, p.c.rotation.y, a.sd * 0.25 + sway);
      a.hand = [a.g.position.x - Math.sin(a.g.rotation.z) * a.len, a.g.position.y + Math.cos(a.g.rotation.z) * a.len];
    });
    if (p.prop){
      const hnd = p.arms && p.arms[0].hand;
      if (hnd) p.prop.position.set(hnd[0], hnd[1] + 0.05, p.z + 0.06);
      else p.prop.position.set(p.x + 0.18, -1 + H + 0.1 + jump, p.z + 0.02);
      p.prop.rotation.z = p.arms ? p.arms[0].g.rotation.z * 0.6 : 0;
      p.prop.rotation.y = p.c.rotation.y;
    }
  }
}

let smokeLevel = 1;
function animateFx(t, dt, ev){
  const pal = PALETTES[TL ? lightsAt(t) : S.palette];
  beams.forEach((b, i) => {
    b.visible = S.fx.beams;
    b.rotation.z = Math.sin(t * 0.7 + i) * 0.45;
    b.rotation.x = 0.25 + Math.cos(t * 0.5 + i * 1.3) * 0.2;
    b.material.color.set(pal[i % pal.length]);
    b.material.opacity = 0.1 + beat.kick * 0.12;
  });
  const smokeOn = S.fx.smoke && TL && inRegion(TL.fx.smoke, t);
  smokeLevel += ((smokeOn ? 1 : 0) - smokeLevel) * Math.min(1, dt * 1.5);   // fades in and out
  smoke.forEach(s => { s.visible = smokeLevel > 0.02; s.material.opacity = 0.22 * smokeLevel; s.position.x += s.userData.v * dt; if (s.position.x > 8) s.position.x = -8; });
  const led = stage.getObjectByName('led'); if (led){ led.visible = S.fx.led; const k = 0.75 + beat.kick * 0.25; led.material.color.setRGB(k, k, k); }
  strobeQuad.material.opacity = S.fx.strobe && S.playing && TL && inRegion(TL.fx.strobe, t) ? beat.snare * 0.16 : 0;
  if (confetti.visible){
    confT -= dt; if (confT <= 0) confetti.visible = false;
    for (let i = 0; i < CONF; i++){
      confPos[i*3] += confVel[i*3] * dt; confPos[i*3+1] += confVel[i*3+1] * dt; confPos[i*3+2] += confVel[i*3+2] * dt;
      confVel[i*3] += Math.sin(t * 3 + i) * dt * 0.4;
    }
    confGeo.attributes.position.needsUpdate = true;
  }
}

function animateCamera(t, dt){
  let shot = S.shot, target = S.target;
  let trans = S.trans;
  if (S.camMode === 'auto' && TL){ const p = camAt(t); shot = p.shot; target = p.target; if (p.trans) trans = p.trans; }
  const pose = shotPose(shot, target, t);
  if (camera.aspect < 1){
    // 9:16: keep the target in the middle and narrow the shot so nobody important falls off the sides
    const wideish = ['wide','crowd','orbit'].includes(shot), r = rigs[target];
    if (wideish && r){ const tx0 = r.g.position.x * 0.75; pose.pos[0] += tx0; pose.look[0] += tx0; }
    const hf = 2 * Math.atan(Math.tan(pose.fov * Math.PI / 360) * 16 / 9) * (wideish ? 0.62 : 0.85);
    pose.fov = 2 * Math.atan(Math.tan(hf / 2) / camera.aspect) * 180 / Math.PI;
  }
  const key = shot + target;
  const P = new THREE.Vector3(...pose.pos), L = new THREE.Vector3(...pose.look);
  const snap = trans === 'cut' && key !== camState.key;
  const k = snap ? 1 : 1 - Math.pow(0.02, dt);
  camState.pos.lerp(P, k); camState.look.lerp(L, k); camState.fov += (pose.fov - camState.fov) * k;
  camState.key = key;
  const sh = S.shake * 0.06;
  camera.position.copy(camState.pos).add(new THREE.Vector3(Math.sin(t * 1.3) * sh, Math.sin(t * 1.7 + 1) * sh * 0.6, 0));
  camera.lookAt(camState.look);
  camera.fov = camState.fov; camera.updateProjectionMatrix();
  document.getElementById('shotName').textContent = SHOTS.find(s => s.id === shot).label.toUpperCase();
  const st = SHOTS.find(s => s.id === shot).target;
  document.getElementById('shotTarget').textContent = st ? MEMBERS.find(m => m.id === target).name : '';
  document.querySelectorAll('#shotBtns button').forEach(b => b.classList.toggle('on', b.dataset.shot === shot));
  document.querySelectorAll('#targetBtns button').forEach(b => b.classList.toggle('on', b.dataset.t === target));
}

function meters(){
  const set = (id, v) => document.getElementById(id).style.width = (Math.min(1, v) * 100).toFixed(0) + '%';
  set('mKick', beat.kick); set('mSnare', beat.snare); set('mHat', beat.hat); set('mVox', beat.vox);
  const t = S.t; document.getElementById('clock').textContent = `${String(Math.floor(t / 60)).padStart(2,'0')}:${(t % 60).toFixed(1).padStart(4,'0')}`;
  document.getElementById('bpm').textContent = `${S.bpm} BPM`;
}

// (the timeline editor lives in timeline.js)

// ---------------------------------------------------------------- UI wiring
function seg(id, attr, fn){
  const el = document.getElementById(id);
  el.addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return;
    el.querySelectorAll('button').forEach(x => x.classList.toggle('on', x === b)); fn(b.dataset[attr]); });
}
seg('modeSeg', 'mode', v => { S.mode = v; document.getElementById('autoPanel').hidden = v !== 'auto'; document.getElementById('stemPanel').hidden = v !== 'stems'; });
seg('aspectSeg', 'aspect', v => { S.aspect = v; document.getElementById('view').classList.toggle('vertical', v === '9:16'); resize(); });
seg('camMode', 'cm', v => { S.camMode = v; document.getElementById('camBar').classList.toggle('auto', v === 'auto'); });
seg('transSeg', 'tr', v => S.trans = v);
document.getElementById('camBar').classList.add('auto');

const shotBtns = document.getElementById('shotBtns');
SHOTS.forEach(s => { const b = document.createElement('button'); b.textContent = s.label; b.dataset.shot = s.id; shotBtns.appendChild(b); });
shotBtns.addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; manual(); S.shot = b.dataset.shot; });
const tgtBtns = document.getElementById('targetBtns');
MEMBERS.forEach(m => { const b = document.createElement('button'); b.textContent = m.name; b.dataset.t = m.id; tgtBtns.appendChild(b); });
tgtBtns.addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; manual(); S.target = b.dataset.t; if (!SHOTS.find(s => s.id === S.shot).target) S.shot = 'mcu'; });
function manual(){
  if (S.camMode !== 'manual'){
    const p = camAt(S.t); S.shot = p.shot; S.target = p.target;
    document.querySelector('#camMode [data-cm="manual"]').click();
  }
}

const band = document.getElementById('bandList');
const optLabel = v => isC(v) ? '★ ' + v.slice(2) : v === 'default' ? 'default' : (STYLE_NAMES[v] || v.replace('_', ' '));
function fillMemberCard(m){
  const d = document.querySelector(`.member[data-id="${m.id}"]`);
  const fill = (sel, list, cur, pre) => { sel.innerHTML = list.map(v => `<option value="${v}">${pre}${optLabel(v)}</option>`).join(''); sel.value = cur; };
  fill(d.querySelector('.selOutfit'), m.outfits.concat((CUSTOM.outfits[m.id] || []).map(n => 'c:' + n)), m.outfit, 'outfit: ');
  fill(d.querySelector('.selStyle'), m.styles.concat((CUSTOM.styles[m.id] || []).map(n => 'c:' + n)), m.style, '');
  const faces = (CUSTOM.faces[m.id] || []).map(n => 'c:' + n);
  const fs = d.querySelector('.selFace'); fs.hidden = !faces.length; fill(fs, ['default'].concat(faces), m.face || 'default', 'face: ');
  d.querySelector('img').src = assetURL(faceBase(m) + 'head_normal.png');
}
MEMBERS.forEach(m => {
  m.face = 'default';
  const d = document.createElement('div'); d.className = 'member'; d.dataset.id = m.id;
  d.innerHTML = `<img alt=""><div class="nm">${m.name}<small>${m.role}</small></div>
    <select class="selOutfit" title="Outfit"></select><select class="selStyle" title="Instrument"></select><select class="selFace" title="Face" hidden></select><div class="act"><i></i></div>`;
  d.querySelector('.selOutfit').addEventListener('change', e => { m.outfit = e.target.value; rebuildMember(m); });
  d.querySelector('.selStyle').addEventListener('change', e => { m.style = e.target.value; rebuildMember(m); });
  d.querySelector('.selFace').addEventListener('change', e => { m.face = e.target.value; rebuildMember(m); fillMemberCard(m); });
  d.querySelectorAll('select').forEach(s => s.addEventListener('click', e => e.stopPropagation()));
  d.addEventListener('click', () => { manual(); S.target = m.id; if (!SHOTS.find(s => s.id === S.shot).target) S.shot = 'mcu'; });
  band.appendChild(d); fillMemberCard(m);
});
function fillCrowdOptions(){
  const sel = document.getElementById('crowdPreset'), cur = S.crowdPreset;
  sel.querySelectorAll('option.c').forEach(o => o.remove());
  for (const n of CUSTOM.crowds){ const o = document.createElement('option'); o.className = 'c'; o.value = 'c:' + n; o.textContent = '★ ' + n; sel.appendChild(o); }
  sel.value = cur;
}

const range = (id, valId, fn, fmt) => { const el = document.getElementById(id); el.addEventListener('input', () => { fn(+el.value); document.getElementById(valId).textContent = fmt(+el.value); }); };
range('crowdDensity', 'densVal', v => { S.density = v; buildCrowd(); }, v => v);
range('crowdEnergy', 'enVal', v => S.energy = v / 100, v => v + '%');
range('shake', 'shakeVal', v => S.shake = v / 100, v => v + '%');
document.getElementById('crowdPreset').addEventListener('change', e => { S.crowdPreset = e.target.value; buildCrowd(); });
document.getElementById('stagePreset').addEventListener('change', e => {
  buildStage(e.target.value);
  // each stage comes with a crowd and light colours that fit; both can still be changed after
  const C = STAGES[e.target.value]; setVal('crowdPreset', C.crowd); document.querySelectorAll('#palette button')[C.palette].click();
});
document.getElementById('crowdProps').addEventListener('change', e => { S.props = e.target.value; buildCrowd(); });
['beams','strobe','smoke','confetti','led'].forEach(k => document.getElementById('fx' + k[0].toUpperCase() + k.slice(1)).addEventListener('change', e => S.fx[k] = e.target.checked));
const pal = document.getElementById('palette');
PALETTES.forEach((p, i) => { const b = document.createElement('button'); b.style.background = `linear-gradient(90deg,${p.join(',')})`; if (!i) b.classList.add('on');
  b.onclick = () => { S.palette = i; pal.querySelectorAll('button').forEach(x => x.classList.toggle('on', x === b));
    if (TL && !applyingProject){ pushUndo(); let q = TL.lights[0]; for (const c of TL.lights){ if (c.t <= S.t) q = c; else break; } if (q) q.pal = i; } }; pal.appendChild(b); });

// ---------------------------------------------------------------- engine (nekostage.exe)
S.server = false; S.players = {}; S.project = 'demo_festival';
const EXP = { running:false, cancel:false };
const api = (p, o) => fetch('api/' + p, o).then(async r => { const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(j.error || r.statusText); return j; });
S.ready = fetch('api/ping').then(r => r.json()).then(j => {
  S.server = !!j.ok; S.ffmpeg = !!j.ffmpeg; S.version = j.version;
  document.getElementById('liveTag').textContent = 'ENGINE ' + j.version;
  document.getElementById('liveTag').style.color = '#4fd18b';
}).catch(() => { S.server = false; });

const SLOTS = { drums:'Drums', guitar:'Guitar', bass:'Bass', keys:'Keyboard', vocal:'Vocals' };
function activeSlots(){ return S.mode === 'auto' ? ['mix'] : Object.keys(SLOTS); }
function master(){ for (const k of activeSlots()) if (S.players[k]) return S.players[k]; return S.audio || null; }
function syncStems(){
  if (S.mode !== 'stems') return;
  for (const k of activeSlots()){ const p = S.players[k]; if (p && Math.abs(p.currentTime - S.t) > 0.08) p.currentTime = S.t; }
}
function seek(s){
  S.t = s; prevT = s;
  for (const k of activeSlots()) if (S.players[k]) S.players[k].currentTime = s;
  if (S.audio) S.audio.currentTime = s;
}

// transport
function togglePlay(force){
  S.playing = force === undefined ? !S.playing : force;
  document.getElementById('btnPlay').innerHTML = S.playing ? '&#10074;&#10074;' : '&#9654;';
  for (const k of Object.keys(S.players)){
    const p = S.players[k];
    if (S.playing && activeSlots().includes(k)){ p.currentTime = S.t; p.play().catch(() => {}); } else p.pause();
  }
  if (S.audio){ if (S.playing){ S.audioCtx.resume(); S.audio.play(); } else S.audio.pause(); }
}
document.getElementById('btnPlay').onclick = () => togglePlay();
document.getElementById('btnStart').onclick = () => seek(0);
addEventListener('keydown', e => { if (e.code === 'Space' && !S.home && !['INPUT','SELECT','BUTTON'].includes(e.target.tagName)){ e.preventDefault(); togglePlay(); } });

// ---------------------------------------------------------------- loading tracks
function fmtTime(s){ return `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`; }
function setPlayer(slot, url){ if (S.players[slot]) S.players[slot].pause(); const p = new Audio(url); p.preload = 'auto'; S.players[slot] = p; }
async function loadTrack(slot, file, label){
  togglePlay(false);
  try {
    const name = (slot === 'mix' ? '' : slot + '_') + file.name;
    let url;
    if (S.server){ label.textContent = 'Uploading…'; await api('upload?name=' + encodeURIComponent(name), { method:'POST', body:file }); url = 'media/' + encodeURIComponent(name); }
    else url = URL.createObjectURL(file);
    label.textContent = 'Reading audio…';
    const an = await Analyzer.analyze(await Analyzer.decode(file), p => label.textContent = `Detecting beats… ${Math.round(p * 100)}%`);
    TR[slot] = { file:name, an, url };
    setPlayer(slot, url);
    label.textContent = `${file.name} · ${fmtTime(an.duration)} · ${Math.round(an.bpm)} BPM · ${an.kick.length} kick`;
    autoDetect(true);
  } catch (e){ console.error(e); label.textContent = 'Failed: ' + e.message; }
}
// analyse again (e.g. after opening a project) and rebuild the whole timeline from the audio
async function autoDetect(quiet){
  const slots = activeSlots().filter(k => TR[k]);
  if (!slots.length){ if (!quiet) alert(S.mode === 'auto' ? 'Add a song first with "Choose file…".' : 'Add at least one stem first.'); return; }
  if (!quiet && !confirm('Detecting again replaces the whole timeline (beats, playing sections, camera, effects). Continue?')) return;
  for (const k of slots) if (!TR[k].an){
    const buf = await (await fetch(TR[k].url)).arrayBuffer();
    TR[k].an = await Analyzer.analyze(await Analyzer.decode(buf));
  }
  const T = tlFromAnalysis(); if (!T) return;
  if (typeof pushUndo === 'function') pushUndo();
  setTL(T); seek(0);
  if (typeof tlFit === 'function') tlFit();
}
const fileIn = document.getElementById('fileIn');
document.getElementById('btnLoad').onclick = () => fileIn.click();
fileIn.addEventListener('change', () => { const f = fileIn.files[0]; if (f) loadTrack('mix', f, document.getElementById('mixName')); fileIn.value = ''; });

// STEMS panel: one slot per player
const stemPanel = document.getElementById('stemPanel');
stemPanel.innerHTML = Object.entries(SLOTS).map(([k, v]) => `
  <div class="stem" data-slot="${k}"><b>${v}</b><span class="sname">no file yet</span>
    <button class="sbtn">Choose…</button><input type="file" accept="audio/*" hidden>
    ${k === 'drums' ? '<div class="lanes"><i>kick</i><i>snare</i><i>hihat</i><i>crash</i></div>' : ''}</div>`).join('') +
  '<p class="note">STEMS: each player moves to their own track. Drums drive the kick, snare, hi-hat and crash; vocals drive NEKO\'s mouth.</p>';
stemPanel.querySelectorAll('.stem').forEach(el => {
  const inp = el.querySelector('input');
  el.querySelector('.sbtn').onclick = () => inp.click();
  inp.onchange = () => { const f = inp.files[0]; if (f) loadTrack(el.dataset.slot, f, el.querySelector('.sname')); inp.value = ''; };
});
document.querySelectorAll('#modeSeg button').forEach(b => b.addEventListener('click', () => togglePlay(false)));

// ---------------------------------------------------------------- projects
function projectState(){
  return {
    app:'NEKOSTAGE', version:1, name:S.project, mode:S.mode, aspect:S.aspect,
    tracks:Object.fromEntries(Object.entries(TR).map(([k, v]) => [k, v.file])),
    // keep the bundled fallback copy (e.g. web/demo/) of tracks that came from a project, so they still play on reopen
    preview:Object.fromEntries(Object.entries(TR).filter(([, v]) => v.prev).map(([k, v]) => [k, v.prev])),
    timeline:TL,
    outfits:Object.fromEntries(MEMBERS.map(m => [m.id, m.outfit])),
    styles:Object.fromEntries(MEMBERS.map(m => [m.id, m.style])), faces:Object.fromEntries(MEMBERS.map(m => [m.id, m.face])), stage:S.stage,
    crowd:{ preset:S.crowdPreset, density:S.density, energy:S.energy, props:S.props },
    fx:S.fx, palette:S.palette,
    camera:{ mode:S.camMode, shot:S.shot, target:S.target, trans:S.trans, shake:S.shake },
  };
}
function setVal(id, v){ const el = document.getElementById(id); el.value = v; el.dispatchEvent(new Event(el.type === 'range' ? 'input' : 'change')); }
let applyingProject = false;
const NO_MIX = 'No song yet · playing the demo beat', NO_STEM = 'no file yet';
// Load a project into the editor. Anything the file leaves out gets the default, so nothing
// from the previously open project (its audio, outfits, stage) carries over.
async function applyProject(p){
  applyingProject = true;
  S.project = p.name || S.project;
  togglePlay(false);
  for (const k of Object.keys(S.players)){ const a = S.players[k]; a.pause(); a.removeAttribute('src'); a.load(); delete S.players[k]; }
  for (const k of Object.keys(TR)) delete TR[k];
  document.getElementById('mixName').textContent = NO_MIX;
  document.querySelectorAll('#stemPanel .sname').forEach(el => el.textContent = NO_STEM);
  document.querySelector(`#modeSeg [data-mode="${p.mode === 'stems' ? 'stems' : 'auto'}"]`).click();
  document.querySelector(`#aspectSeg [data-aspect="${p.aspect === '9:16' ? '9:16' : '16:9'}"]`).click();
  const stg = STAGES[p.stage] ? p.stage : 'festival';
  buildStage(stg); document.getElementById('stagePreset').value = stg;
  for (const m of MEMBERS){
    const o = p.outfits && p.outfits[m.id], st = p.styles && p.styles[m.id];
    const fc = p.faces && p.faces[m.id];
    m.outfit = o && (m.outfits.includes(o) || isC(o)) ? o : m.outfits[0];
    m.style = st && (m.styles.includes(st) || isC(st)) ? st : m.styles[0];
    m.face = fc || 'default';
    rebuildMember(m); fillMemberCard(m);
  }
  const cr = Object.assign({ preset:STAGES[stg].crowd, density:60, energy:1, props:'mix' }, p.crowd);
  setVal('crowdPreset', cr.preset); setVal('crowdDensity', cr.density); setVal('crowdEnergy', Math.round(cr.energy * 100)); setVal('crowdProps', cr.props);
  const fx = Object.assign({ beams:true, strobe:true, smoke:true, confetti:true, led:true }, p.fx);
  for (const k in fx){ S.fx[k] = fx[k]; const el = document.getElementById('fx' + k[0].toUpperCase() + k.slice(1)); if (el) el.checked = fx[k]; }
  const palBtns = document.querySelectorAll('#palette button');
  (palBtns[p.palette] || palBtns[STAGES[stg].palette] || palBtns[0]).click();
  const cam = Object.assign({ mode:'auto', shot:'wide', target:'neko', trans:'cut', shake:0.3 }, p.camera);
  document.querySelector(`#camMode [data-cm="${cam.mode}"]`).click(); S.shot = cam.shot; S.target = cam.target;
  document.querySelector(`#transSeg [data-tr="${cam.trans}"]`).click(); setVal('shake', Math.round(cam.shake * 100));
  for (const [slot, file] of Object.entries(p.tracks || {})){
    // engine running and the file is in media/ -> play the original; otherwise the small preview copy
    const prev = p.preview && p.preview[slot];
    let url = 'media/' + encodeURIComponent(file);
    if (prev && (!S.server || !(await fetch(url, { headers:{ Range:'bytes=0-1' } }).then(r => r.ok).catch(() => false)))) url = prev;
    TR[slot] = { file, url, prev, an:null }; setPlayer(slot, url);
    const lab = slot === 'mix' ? document.getElementById('mixName') : document.querySelector(`.stem[data-slot="${slot}"] .sname`);
    if (lab) lab.textContent = file.replace(/^(drums|guitar|bass|keys|vocal)_/, '');
  }
  setTL(p.timeline || demoTL());
  if (typeof undoStack !== 'undefined') undoStack.length = 0;   // undo never reaches into another project
  applyingProject = false;
  seek(0); if (typeof tlFit === 'function') tlFit();
}
// creating, opening, saving and renaming projects lives in projects.js

// drop audio straight onto the mix box or a stem row
function dropTarget(el, onFile){
  el.addEventListener('dragover', e => { if (e.dataTransfer.types.includes('Files')){ e.preventDefault(); el.classList.add('over'); } });
  el.addEventListener('dragleave', () => el.classList.remove('over'));
  el.addEventListener('drop', e => {
    e.preventDefault(); el.classList.remove('over');
    const f = [...e.dataTransfer.files].find(f => /^audio\//.test(f.type) || /\.(mp3|wav|flac|ogg|m4a|aac)$/i.test(f.name));
    if (f) onFile(f);
  });
}
dropTarget(document.getElementById('dropMix'), f => loadTrack('mix', f, document.getElementById('mixName')));
stemPanel.querySelectorAll('.stem').forEach(el => dropTarget(el, f => loadTrack(el.dataset.slot, f, el.querySelector('.sname'))));
// a file dropped anywhere else must not make the browser leave the app
addEventListener('dragover', e => { if (e.dataTransfer && e.dataTransfer.types.includes('Files')) e.preventDefault(); });
addEventListener('drop', e => { if (e.dataTransfer && e.dataTransfer.types.includes('Files')) e.preventDefault(); });

// ---------------------------------------------------------------- export
const exModal = document.getElementById('exportModal');
document.getElementById('btnExport').onclick = () => {
  exModal.hidden = false;
  document.getElementById('exName').value = S.project;
  document.getElementById('exFrom').value = '0:00'; document.getElementById('exTo').value = fmtTime(TL.dur);
  const ok = S.server && S.ffmpeg;
  document.getElementById('exStart').disabled = !ok;
  document.getElementById('exNote').textContent = !S.server ? 'Export needs nekostage.exe to be running.'
    : !S.ffmpeg ? 'ffmpeg not found. Put ffmpeg.exe next to nekostage.exe.'
    : hasData() ? `Length ${fmtTime(TL.dur)}. The video goes to the exports/ folder.`
    : 'No song yet: this renders 30 seconds of the demo without sound.';
};
document.getElementById('exClose').onclick = () => { if (EXP.running) EXP.cancel = true; else exModal.hidden = true; };
document.getElementById('exStart').onclick = runExport;
async function runExport(){
  const [W, H] = document.getElementById('exRes').value.split('x').map(Number);
  const fps = +document.getElementById('exFps').value;
  const name = document.getElementById('exName').value || 'nekostage';
  const audio = S.server ? activeSlots().filter(k => TR[k]).map(k => TR[k].file) : [];
  const parseT = s => { s = String(s).trim(); if (!s) return null; const p = s.split(':').map(Number); return p.some(isNaN) ? null : p.length === 2 ? p[0] * 60 + p[1] : p[0]; };
  const full = audio.length ? TL.dur : Math.min(TL.dur, 30);
  const t0 = Math.max(0, Math.min(full - 0.5, parseT(document.getElementById('exFrom').value) ?? 0));
  const t1 = Math.max(t0 + 0.5, Math.min(full, parseT(document.getElementById('exTo').value) ?? full));
  const dur = t1 - t0;
  const frames = Math.ceil(dur * fps);
  const bar = document.getElementById('exBar'), note = document.getElementById('exNote'), btn = document.getElementById('exStart');
  togglePlay(false);
  try { await api('export/start', { method:'POST', body:JSON.stringify({ w:W, h:H, fps, audio, name, dur:frames / fps, start:t0 }) }); }
  catch (e){ note.textContent = 'Could not start: ' + e.message; return; }
  EXP.running = true; EXP.cancel = false; btn.disabled = true;
  document.getElementById('exClose').textContent = 'Cancel';
  // fresh, repeatable run
  RNG = rand(20261209); prevT = t0 - 1e-3; for (const k of ['kick','snare','hat','crash','vox']) beat[k] = 0;
  const pr = renderer.getPixelRatio();
  renderer.setPixelRatio(1); renderer.setSize(W, H, false); camera.aspect = W / H; camera.updateProjectionMatrix();
  S.playing = true;
  const gl = renderer.getContext(), buf = new Uint8Array(W * H * 4);
  const tStart = performance.now();
  let failed = null;
  for (let f = 0; f < frames; f++){
    if (EXP.cancel) break;
    step(t0 + f / fps, 1 / fps, true);
    gl.readPixels(0, 0, W, H, gl.RGBA, gl.UNSIGNED_BYTE, buf);
    try { await api('export/frame', { method:'POST', body:buf }); } catch (e){ failed = e.message; break; }
    if (f % 3 === 0){
      const p = (f + 1) / frames, el = (performance.now() - tStart) / 1000;
      bar.style.width = (p * 100).toFixed(1) + '%';
      note.textContent = `Frame ${f + 1} / ${frames} · about ${fmtTime(el / p - el)} left`;
    }
  }
  S.playing = false; EXP.running = false;
  renderer.setPixelRatio(pr); resize();
  document.getElementById('exClose').textContent = 'Close'; btn.disabled = false;
  if (EXP.cancel || failed){ await api('export/cancel', { method:'POST' }).catch(() => {}); note.textContent = failed ? 'Failed: ' + failed : 'Cancelled.'; bar.style.width = '0'; return; }
  note.textContent = 'Finishing the video…';
  try { const r = await api('export/finish', { method:'POST' }); bar.style.width = '100%'; note.textContent = 'Done: ' + r.out; api('open-exports', { method:'POST' }).catch(() => {}); }
  catch (e){ note.textContent = 'Failed: ' + e.message; }
}

// layout
function resize(){
  if (EXP.running) return;
  const v = document.getElementById('view');
  const wrap = document.getElementById('viewWrap');
  const ar = S.aspect === '9:16' ? 9/16 : 16/9;
  let w = wrap.clientWidth - 20, h = w / ar;
  if (h > wrap.clientHeight - 20){ h = wrap.clientHeight - 20; w = h * ar; }
  v.style.width = w + 'px'; v.style.height = h + 'px';
  renderer.setSize(w, h, false); camera.aspect = ar; camera.updateProjectionMatrix();
}
addEventListener('resize', resize); resize();
addEventListener('load', () => requestAnimationFrame(tick));   // start once every script (timeline.js too) is in

setTL(demoTL());
// what opens first (the projects screen, or the project named in the address) is decided in projects.js
