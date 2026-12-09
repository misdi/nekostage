/* NEKOSTAGE timeline editor.
   Rows: ruler · audio · RIKU drum hits (kick/snare/hat/crash) · KAI / MIRA / SORA / NEKO playing regions · camera clips · effects.
   Mouse: click = add · drag = move / resize · right-click (or Alt+click) = delete · double-click a camera clip = cut it in two
   Wheel = scroll · Ctrl+wheel = zoom · Delete = remove selection · Ctrl+Z = undo */
'use strict';
const tl = document.getElementById('tl'), tctx = tl.getContext('2d');
const SHOT_COL = { wide:'#5b6cff', med:'#ff7a1a', mcu:'#ffb066', cu:'#ff4f6e', low:'#4fd18b', crowd:'#3dd6ff', orbit:'#b07aff' };
const LBL = 150;
const ROWS = [
  { id:'ruler', h:20 },
  { id:'audio', h:24, label:'Audio' },
  { id:'drums', h:48, label:'RIKU · Drums', sub:['kick','snare','hat','crash'], subLabel:['kick','snare','hi-hat','crash'],
    col:{ kick:'#ff7a1a', snare:'#ffd23f', hat:'#9aa0ad', crash:'#3dd6ff' } },
  { id:'guitar', h:22, label:'KAI · Guitar', col:'#ff8a3d', who:'kai' },
  { id:'bass', h:22, label:'MIRA · Bass', col:'#a77bff', who:'mira' },
  { id:'keys', h:22, label:'SORA · Keyboard', col:'#ff4f6e', who:'sora' },
  { id:'vocal', h:22, label:'NEKO · Vocals', col:'#4fd18b', who:'neko' },
  { id:'camera', h:26, label:'Camera' },
  { id:'lights', h:20, label:'Light colour' },
  { id:'fx', h:18, label:'Confetti', col:'#ffd23f' },
  { id:'strobe', h:17, label:'Strobe', col:'#e8e8f0' },
  { id:'smoke', h:17, label:'Smoke', col:'#8f90a6' },
  { id:'crowd', h:32, label:'Crowd energy', col:'#3dd6ff' },
];
const REG_ROWS = ['guitar','bass','keys','vocal','strobe','smoke'];   // rows made of [start, end] regions
const regsOf = id => PARTS.includes(id) ? TL.parts[id] : TL.fx[id];
const setRegs = (id, v) => { if (PARTS.includes(id)) TL.parts[id] = v; else TL.fx[id] = v; };
{ let y = 0; for (const r of ROWS){ r.y = y; y += r.h; } }
const TL_H = ROWS[ROWS.length - 1].y + ROWS[ROWS.length - 1].h;
const R = id => ROWS.find(r => r.id === id);
const V = { t0:0, pps:6 };          // view: time at the left edge, pixels per second
let sel = { kind:null };            // selection: drum | region | cam | fx
let drag = null, snap = true;
const undoStack = [];

function pushUndo(){ if (!TL) return; undoStack.push(JSON.stringify(TL)); if (undoStack.length > 80) undoStack.shift(); }
function undo(){ const s = undoStack.pop(); if (s){ setTL(JSON.parse(s)); sel = { kind:null }; updateCamSel(); } }
const areaW = () => Math.max(50, tl.clientWidth - LBL);
const tx = t => LBL + (t - V.t0) * V.pps;
const xt = x => V.t0 + (x - LBL) / V.pps;
const clampT = t => Math.max(0, Math.min(TL.dur, t));
function snapT(t){ t = clampT(t); if (!snap) return +t.toFixed(3); const g = 60 / TL.bpm / 4; return +(Math.round(t / g) * g).toFixed(3); }
function clampView(){ const vis = areaW() / V.pps; V.t0 = Math.max(0, Math.min(V.t0, Math.max(0, TL.dur - vis * 0.95))); }
function tlFit(){ if (!TL) return; V.pps = Math.max(1, (areaW() - 10) / Math.max(1, TL.dur)); V.t0 = 0; }
function zoom(f, atX){ const t = xt(atX ?? (LBL + areaW() / 2)); V.pps = Math.min(400, Math.max(0.5, V.pps * f)); V.t0 = t - ((atX ?? (LBL + areaW() / 2)) - LBL) / V.pps; clampView(); }
function rowAt(y){ return ROWS.find(r => y >= r.y && y < r.y + r.h); }
function nearest(arr, t, tol){ let best = -1, bd = tol; for (let i = Math.max(0, lb(arr, t - tol)); i < arr.length && arr[i] <= t + tol; i++){ const d = Math.abs(arr[i] - t); if (d <= bd){ bd = d; best = i; } } return best; }
function normParts(p){ const r = regsOf(p).filter(g => g[1] - g[0] > 0.05).sort((a, b) => a[0] - b[0]); const out = [];
  for (const g of r){ const l = out[out.length - 1]; if (l && g[0] <= l[1]) l[1] = Math.max(l[1], g[1]); else out.push([g[0], g[1]]); } setRegs(p, out); }
const crowdY = (r, v) => r.y + r.h - 4 - v * (r.h - 8);
const crowdV = (r, y) => Math.min(1, Math.max(0, (r.y + r.h - 4 - y) / (r.h - 8)));
// generic "clips" rows (camera shots, light colours): each item starts at .t and lasts until the next one
const CLIPS = { camera:() => TL.camera, lights:() => TL.lights };
function rr(c, x, y, w, h, r){ r = Math.min(r, w / 2, h / 2); c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r); c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath(); }

// ---------------------------------------------------------------- drawing
function drawTimeline(){
  const Wc = tl.clientWidth, H = tl.clientHeight, dpr = devicePixelRatio;
  if (tl.width !== Math.round(Wc * dpr) || tl.height !== Math.round(H * dpr)){ tl.width = Math.round(Wc * dpr); tl.height = Math.round(H * dpr); }
  const c = tctx; c.setTransform(dpr, 0, 0, dpr, 0, 0); c.clearRect(0, 0, Wc, H);
  if (!TL) return;
  if (S.playing && !drag){ const x = tx(S.t); if (x > LBL + areaW() * 0.9 || x < LBL){ V.t0 = S.t - areaW() * 0.1 / V.pps; clampView(); } }
  ROWS.forEach((r, i) => { c.fillStyle = i === 0 ? '#121317' : (i % 2 ? '#17181d' : '#1b1c22'); c.fillRect(0, r.y, Wc, r.h); c.fillStyle = '#24252c'; c.fillRect(0, r.y + r.h - 1, Wc, 1); });
  c.save(); c.beginPath(); c.rect(LBL, 0, Wc - LBL, H); c.clip();
  const t1 = xt(Wc), bar = 60 / TL.bpm * 4;
  // bars
  let every = 1; while (bar * every * V.pps < 42) every *= 2;
  c.font = '10px system-ui';
  for (let b = Math.floor(V.t0 / bar / every) * every; b * bar < t1; b += every){
    const x = tx(b * bar);
    c.fillStyle = '#25262e'; c.fillRect(x, ROWS[1].y, 1, TL_H - ROWS[1].y);
    c.fillStyle = '#8b8c96'; c.fillText(String(b + 1), x + 3, 12); c.fillRect(x, 15, 1, 7);
  }
  if (V.pps * 60 / TL.bpm > 10){ c.fillStyle = '#4a4b55'; for (let b = Math.floor(V.t0 / (bar / 4)); b * bar / 4 < t1; b++) c.fillRect(tx(b * bar / 4), 18, 1, 4); }
  // audio
  const ra = R('audio'), w = TL.wave;
  if (w && w.length){
    const per = TL.dur / w.length, i0 = Math.max(0, Math.floor(V.t0 / per)), i1 = Math.min(w.length, Math.ceil(t1 / per)), st = Math.max(1, Math.floor((i1 - i0) / Wc));
    c.fillStyle = TL.fromAudio ? '#4b4e5c' : '#33343c';
    for (let i = i0; i < i1; i += st){ const h = Math.max(1, w[i] * (ra.h - 8)); c.fillRect(tx(i * per), ra.y + ra.h / 2 - h / 2, Math.max(1, per * V.pps * st - 0.5), h); }
  }
  if (!TL.fromAudio){ c.fillStyle = '#6b6c76'; c.fillText('demo (no song yet)', LBL + 8, ra.y + ra.h / 2 + 3); }
  // drum hits
  const rd = R('drums'), sh = rd.h / 4;
  rd.sub.forEach((k, si) => {
    const arr = TL.drums[k], yy = rd.y + si * sh + 2; c.fillStyle = rd.col[k];
    for (let i = Math.max(0, lb(arr, V.t0 - 1)); i < arr.length && arr[i] < t1; i++){
      const x = tx(arr[i]);
      if (sel.kind === 'drum' && sel.key === k && sel.i === i){ c.fillStyle = '#fff'; c.fillRect(x - 2, yy - 1, 5, sh - 2); c.fillStyle = rd.col[k]; }
      else c.fillRect(x - 1, yy, k === 'crash' ? 3 : 2, sh - 4);
    }
  });
  // playing regions
  for (const p of REG_ROWS){
    const r = R(p);
    regsOf(p).forEach((g, i) => {
      const x0 = tx(g[0]), x1 = tx(g[1]); if (x1 < LBL || x0 > Wc) return;
      c.fillStyle = r.col; c.globalAlpha = 0.82; rr(c, x0, r.y + 4, Math.max(3, x1 - x0), r.h - 8, 4); c.fill(); c.globalAlpha = 1;
      if (sel.kind === 'region' && sel.part === p && sel.i === i){ c.strokeStyle = '#fff'; c.lineWidth = 2; rr(c, x0, r.y + 4, Math.max(3, x1 - x0), r.h - 8, 4); c.stroke(); c.lineWidth = 1; }
      if (x1 - x0 > 60 && PARTS.includes(p)){ c.fillStyle = 'rgba(14,15,19,.75)'; c.fillText(p === 'vocal' ? 'singing' : 'playing', Math.max(x0, LBL) + 6, r.y + r.h / 2 + 3); }
    });
    if (p === 'vocal' && TL.env.vocal && V.pps > 4){
      const e = TL.env.vocal, dt = TL.env_dt; c.strokeStyle = 'rgba(14,15,19,.55)'; c.beginPath();
      for (let i = Math.max(0, Math.floor(V.t0 / dt)); i < e.length && i * dt < t1; i += Math.max(1, Math.floor(1 / (V.pps * dt)))){
        const x = tx(i * dt), y = r.y + r.h - 5 - e[i] * (r.h - 10); i === 0 ? c.moveTo(x, y) : c.lineTo(x, y);
      }
      c.stroke();
    }
  }
  if (drag && drag.mode === 'newRegion'){ const r = R(drag.part), a = Math.min(drag.a, drag.b), b = Math.max(drag.a, drag.b);
    c.fillStyle = r.col; c.globalAlpha = 0.45; rr(c, tx(a), r.y + 4, Math.max(2, tx(b) - tx(a)), r.h - 8, 4); c.fill(); c.globalAlpha = 1; }
  // camera clips
  const rc = R('camera');
  TL.camera.forEach((q, i) => {
    const e = i + 1 < TL.camera.length ? TL.camera[i + 1].t : TL.dur, x0 = tx(q.t), x1 = tx(e);
    if (x1 < LBL || x0 > Wc) return;
    c.fillStyle = SHOT_COL[q.shot] || '#666'; c.fillRect(x0 + 1, rc.y + 4, Math.max(1, x1 - x0 - 2), rc.h - 8);
    if (sel.kind === 'cam' && sel.i === i){ c.strokeStyle = '#fff'; c.lineWidth = 2; c.strokeRect(x0 + 1, rc.y + 4, Math.max(1, x1 - x0 - 2), rc.h - 8); c.lineWidth = 1; }
    if (x1 - x0 > 54){ const s = SHOTS.find(z => z.id === q.shot); c.fillStyle = '#0e0f13';
      c.fillText((s && s.target ? MEMBERS.find(m => m.id === q.target).name + ' · ' : '') + (s ? s.label : q.shot), Math.max(x0, LBL) + 5, rc.y + rc.h / 2 + 3); }
  });
  // light colours
  const rl = R('lights');
  TL.lights.forEach((q, i) => {
    const e = i + 1 < TL.lights.length ? TL.lights[i + 1].t : TL.dur, x0 = tx(q.t), x1 = tx(e);
    if (x1 < LBL || x0 > Wc) return;
    const g = c.createLinearGradient(x0, 0, x1, 0), pal = PALETTES[q.pal] || PALETTES[0];
    pal.forEach((col, j) => g.addColorStop(j / (pal.length - 1), col));
    c.fillStyle = g; c.globalAlpha = 0.85; c.fillRect(x0 + 1, rl.y + 3, Math.max(1, x1 - x0 - 2), rl.h - 6); c.globalAlpha = 1;
    if (sel.kind === 'light' && sel.i === i){ c.strokeStyle = '#fff'; c.lineWidth = 2; c.strokeRect(x0 + 1, rl.y + 3, Math.max(1, x1 - x0 - 2), rl.h - 6); c.lineWidth = 1; }
  });
  // crowd energy curve
  const rcw = R('crowd'), K = TL.crowd;
  c.strokeStyle = rcw.col; c.lineWidth = 1.5; c.beginPath();
  c.moveTo(LBL, crowdY(rcw, crowdAt(xt(LBL))));
  for (const [t, v] of K){ const x = tx(t); if (x > LBL && x < Wc) c.lineTo(x, crowdY(rcw, v)); }
  c.lineTo(Wc, crowdY(rcw, crowdAt(xt(Wc)))); c.stroke(); c.lineWidth = 1;
  c.fillStyle = 'rgba(61,214,255,.12)'; c.fill();
  K.forEach(([t, v], i) => { const x = tx(t); if (x < LBL - 5 || x > Wc + 5) return;
    c.fillStyle = sel.kind === 'crowd' && sel.i === i ? '#fff' : rcw.col; c.beginPath(); c.arc(x, crowdY(rcw, v), 4, 0, 7); c.fill(); });
  // effects
  const rf = R('fx');
  TL.fx.confetti.forEach((t, i) => {
    const x = tx(t); if (x < LBL - 8 || x > Wc + 8) return;
    c.fillStyle = sel.kind === 'fx' && sel.i === i ? '#fff' : rf.col;
    c.beginPath(); c.moveTo(x, rf.y + 3); c.lineTo(x + 6, rf.y + rf.h / 2); c.lineTo(x, rf.y + rf.h - 3); c.lineTo(x - 6, rf.y + rf.h / 2); c.fill();
  });
  // playhead
  const px = tx(S.t); c.fillStyle = '#fff'; c.fillRect(px, 0, 1.5, TL_H);
  c.beginPath(); c.moveTo(px - 5, 0); c.lineTo(px + 6, 0); c.lineTo(px + 0.5, 8); c.fill();
  c.restore();
  // labels + who is playing right now
  c.fillStyle = '#16171c'; c.fillRect(0, 0, LBL, H); c.fillStyle = '#2a2b33'; c.fillRect(LBL - 1, 0, 1, H);
  c.font = '11px system-ui';
  c.fillStyle = '#e6e6ea'; c.fillText(`${fmtTime(S.t)} / ${fmtTime(TL.dur)}`, 10, 15);
  for (const r of ROWS){
    if (!r.label) continue;
    const on = r.who ? partActive(r.id, S.t) : r.id === 'drums' ? drumsActive(S.t) : false;
    c.fillStyle = on ? '#e6e6ea' : '#8b8c96'; c.fillText(r.label, 18, r.id === 'drums' ? r.y + 14 : r.y + r.h / 2 + 4);
    if (r.who || r.id === 'drums'){ c.fillStyle = on ? (r.col && typeof r.col === 'string' ? r.col : '#ff7a1a') : '#3a3b45'; c.beginPath(); c.arc(9, (r.id === 'drums' ? r.y + 10 : r.y + r.h / 2), 3.5, 0, 7); c.fill(); }
    if (r.id === 'strobe' || r.id === 'smoke'){ const on2 = inRegion(TL.fx[r.id], S.t); c.fillStyle = on2 ? r.col : '#3a3b45'; c.beginPath(); c.arc(9, r.y + r.h / 2, 3, 0, 7); c.fill(); }
    if (r.sub){ c.font = '9.5px system-ui'; r.subLabel.forEach((s, i) => { c.fillStyle = r.col[r.sub[i]]; c.fillText(s, LBL - 40, r.y + i * (r.h / 4) + r.h / 8 + 3.5); }); c.font = '11px system-ui'; }
  }
  // scrollbar
  const vis = areaW() / V.pps;
  if (vis < TL.dur){ const sx = LBL + V.t0 / TL.dur * areaW(), sw = Math.max(24, vis / TL.dur * areaW());
    c.fillStyle = '#24252c'; c.fillRect(LBL, H - 7, areaW(), 7); c.fillStyle = '#50515c'; rr(c, sx, H - 6, sw, 5, 2.5); c.fill(); }
}

// ---------------------------------------------------------------- editing
function pos(e){ const r = tl.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; }
tl.addEventListener('contextmenu', e => e.preventDefault());
tl.addEventListener('pointerdown', e => {
  if (!TL) return;
  const [x, y] = pos(e), right = e.button === 2 || e.altKey, tol = 6 / V.pps;
  if (y > tl.clientHeight - 9 && x > LBL){ drag = { mode:'scroll', x0:x, t00:V.t0 }; tl.setPointerCapture(e.pointerId); return; }
  if (x < LBL) return;
  const row = rowAt(y); if (!row) return;
  const t = xt(x);
  const grab = () => tl.setPointerCapture(e.pointerId);
  if (row.id === 'ruler' || row.id === 'audio'){ drag = { mode:'seek' }; seek(clampT(t)); grab(); return; }

  if (row.id === 'drums' || row.id === 'fx'){
    const key = row.id === 'fx' ? 'confetti' : row.sub[Math.min(3, Math.floor((y - row.y) / (row.h / 4)))];
    const arr = row.id === 'fx' ? TL.fx.confetti : TL.drums[key], kind = row.id === 'fx' ? 'fx' : 'drum';
    const i = nearest(arr, t, tol);
    if (i >= 0){
      if (right){ pushUndo(); arr.splice(i, 1); sel = { kind:null }; return; }
      pushUndo(); sel = { kind, key, i }; drag = { mode:'moveHit', arr, kind, key }; grab(); return;
    }
    if (right) return;
    pushUndo(); const nt = snapT(t), j = lb(arr, nt); arr.splice(j, 0, nt);
    sel = { kind, key, i:j }; drag = { mode:'moveHit', arr, kind, key }; grab(); return;
  }

  if (REG_ROWS.includes(row.id)){
    const p = row.id, regs = regsOf(p);
    for (let i = 0; i < regs.length; i++){
      const g = regs[i];
      const nearA = Math.abs(t - g[0]) < tol, nearB = Math.abs(t - g[1]) < tol;
      if (!right && (nearA || nearB)){ pushUndo(); sel = { kind:'region', part:p, i }; drag = { mode:'edge', part:p, i, side: nearB ? 1 : 0 }; grab(); return; }
      if (t > g[0] && t < g[1]){
        if (right){ pushUndo(); regs.splice(i, 1); sel = { kind:null }; return; }
        pushUndo(); sel = { kind:'region', part:p, i }; drag = { mode:'moveRegion', part:p, i, off:t - g[0], len:g[1] - g[0] }; grab(); return;
      }
    }
    if (right) return;
    pushUndo(); const a = snapT(t); drag = { mode:'newRegion', part:p, a, b:a }; grab(); return;
  }

  if (row.id === 'lights'){
    const L = TL.lights, bi = L.findIndex((q, j) => j > 0 && Math.abs(q.t - t) < tol);
    if (bi > 0){
      if (right){ pushUndo(); L.splice(bi, 1); sel = { kind:null }; updateCamSel(); return; }
      pushUndo(); sel = { kind:'light', i:bi }; updateCamSel(); drag = { mode:'clipEdge', row:'lights', i:bi }; grab(); return;
    }
    let i = L.length - 1; while (i > 0 && L[i].t > t) i--;
    if (right){ if (i > 0){ pushUndo(); L.splice(i, 1); } sel = { kind:null }; updateCamSel(); return; }
    sel = { kind:'light', i }; updateCamSel(); return;
  }
  if (row.id === 'crowd'){
    const K = TL.crowd, hit = K.findIndex(([kt, kv]) => Math.abs(tx(kt) - x) < 7 && Math.abs(crowdY(row, kv) - y) < 7);
    if (hit >= 0){
      if (right){ if (K.length > 1){ pushUndo(); K.splice(hit, 1); } sel = { kind:null }; return; }
      pushUndo(); sel = { kind:'crowd', i:hit }; drag = { mode:'crowdKey', row }; grab(); return;
    }
    if (right) return;
    pushUndo(); const nt = snapT(t), v = +crowdV(row, y).toFixed(2), j = lb(K.map(k => k[0]), nt);
    K.splice(j, 0, [nt, v]); sel = { kind:'crowd', i:j }; drag = { mode:'crowdKey', row }; grab(); return;
  }
  if (row.id === 'camera'){
    const cams = TL.camera;
    const bi = cams.findIndex((q, j) => j > 0 && Math.abs(q.t - t) < tol);
    if (bi > 0){
      if (right){ pushUndo(); cams.splice(bi, 1); sel = { kind:null }; updateCamSel(); return; }
      pushUndo(); sel = { kind:'cam', i:bi }; updateCamSel(); drag = { mode:'camEdge', i:bi }; grab(); return;
    }
    let i = cams.length - 1; while (i > 0 && cams[i].t > t) i--;
    if (right){ if (i > 0){ pushUndo(); cams.splice(i, 1); } sel = { kind:null }; updateCamSel(); return; }
    sel = { kind:'cam', i }; updateCamSel();
    // switch the view to follow the timeline camera
    if (S.camMode !== 'auto') document.querySelector('#camMode [data-cm="auto"]').click();
  }
});
// double-click a camera clip: cut it in two at that point
tl.addEventListener('dblclick', e => {
  if (!TL) return;
  const [x, y] = pos(e), row = rowAt(y); if (!row || !CLIPS[row.id] || x < LBL) return;
  const cams = CLIPS[row.id](), t = xt(x); let i = cams.length - 1; while (i > 0 && cams[i].t > t) i--;
  const nt = snapT(t), end = i + 1 < cams.length ? cams[i + 1].t : TL.dur;
  if (nt > cams[i].t + 0.25 && nt < end - 0.25){ pushUndo(); cams.splice(i + 1, 0, { ...cams[i], t:nt }); sel = { kind: row.id === 'camera' ? 'cam' : 'light', i:i + 1 }; updateCamSel(); }
});
tl.addEventListener('pointermove', e => {
  const [x, y] = pos(e);
  if (!drag){ hoverCursor(x, y); return; }
  const t = xt(x);
  switch (drag.mode){
    case 'seek': seek(clampT(t)); break;
    case 'scroll': V.t0 = drag.t00 + (x - drag.x0) / areaW() * TL.dur; clampView(); break;
    case 'moveHit': {
      const arr = drag.arr, nt = snapT(t); arr.splice(sel.i, 1); const j = lb(arr, nt); arr.splice(j, 0, nt); sel.i = j; break;
    }
    case 'edge': {
      const regs = regsOf(drag.part), g = regs[drag.i], nt = snapT(t);
      const prevEnd = drag.i > 0 ? regs[drag.i - 1][1] : 0, nextStart = drag.i + 1 < regs.length ? regs[drag.i + 1][0] : TL.dur;
      if (drag.side === 0) g[0] = Math.min(g[1] - 0.1, Math.max(prevEnd, nt)); else g[1] = Math.max(g[0] + 0.1, Math.min(nextStart, nt));
      break;
    }
    case 'moveRegion': {
      const regs = regsOf(drag.part), prevEnd = drag.i > 0 ? regs[drag.i - 1][1] : 0, nextStart = drag.i + 1 < regs.length ? regs[drag.i + 1][0] : TL.dur;
      const s = Math.min(nextStart - drag.len, Math.max(prevEnd, snapT(t - drag.off)));
      regs[drag.i] = [+s.toFixed(3), +(s + drag.len).toFixed(3)]; break;
    }
    case 'newRegion': drag.b = snapT(t); break;
    case 'clipEdge': {
      const L = CLIPS[drag.row](), lo = L[drag.i - 1].t + 0.25, hi = (drag.i + 1 < L.length ? L[drag.i + 1].t : TL.dur) - 0.25;
      L[drag.i].t = Math.min(hi, Math.max(lo, snapT(t))); break;
    }
    case 'crowdKey': {
      const K = TL.crowd, k = K[sel.i], lo = sel.i > 0 ? K[sel.i - 1][0] + 0.05 : 0, hi = sel.i + 1 < K.length ? K[sel.i + 1][0] - 0.05 : TL.dur;
      k[0] = sel.i === 0 && K.length > 1 && k[0] === 0 ? 0 : Math.min(hi, Math.max(lo, snapT(t)));
      k[1] = +crowdV(drag.row, y).toFixed(2); break;
    }
    case 'camEdge': {
      const cams = TL.camera, lo = cams[drag.i - 1].t + 0.25, hi = (drag.i + 1 < cams.length ? cams[drag.i + 1].t : TL.dur) - 0.25;
      cams[drag.i].t = Math.min(hi, Math.max(lo, snapT(t))); break;
    }
  }
});
tl.addEventListener('pointerup', () => {
  if (!drag) return;
  if (drag.mode === 'newRegion'){
    const a = Math.min(drag.a, drag.b), b = Math.max(drag.a, drag.b);
    if (b - a >= 0.1){ regsOf(drag.part).push([a, b]); normParts(drag.part); sel = { kind:'region', part:drag.part, i:regsOf(drag.part).findIndex(g => g[0] <= a + 1e-6 && g[1] >= b - 1e-6) }; }
    else undoStack.pop();
  }
  if (drag.mode === 'edge' || drag.mode === 'moveRegion'){ normParts(drag.part); }
  drag = null;
});
function hoverCursor(x, y){
  if (!TL || x < LBL){ tl.style.cursor = 'default'; return; }
  const row = rowAt(y), t = xt(x), tol = 6 / V.pps;
  let cur = 'pointer';
  if (!row || row.id === 'ruler' || row.id === 'audio') cur = 'col-resize';
  else if (REG_ROWS.includes(row.id) && regsOf(row.id).some(g => Math.abs(t - g[0]) < tol || Math.abs(t - g[1]) < tol)) cur = 'ew-resize';
  else if (CLIPS[row.id] && CLIPS[row.id]().some((q, j) => j > 0 && Math.abs(q.t - t) < tol)) cur = 'ew-resize';
  else if (row.id === 'crowd') cur = TL.crowd.some(([kt, kv]) => Math.abs(tx(kt) - x) < 7 && Math.abs(crowdY(row, kv) - y) < 7) ? 'move' : 'crosshair';
  else if (REG_ROWS.includes(row.id)) cur = regsOf(row.id).some(g => t > g[0] && t < g[1]) ? 'grab' : 'crosshair';
  tl.style.cursor = cur;
}
tl.addEventListener('wheel', e => {
  if (!TL) return; e.preventDefault();
  const [x] = pos(e);
  if (e.ctrlKey || e.metaKey) zoom(e.deltaY < 0 ? 1.2 : 1 / 1.2, Math.max(LBL, x));
  else { V.t0 += (e.deltaX || e.deltaY) / V.pps * 0.8; clampView(); }
}, { passive:false });
addEventListener('keydown', e => {
  if (S.home || ['INPUT','SELECT','TEXTAREA'].includes(e.target.tagName)) return;
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z'){ e.preventDefault(); undo(); return; }
  if ((e.key === 'Delete' || e.key === 'Backspace') && sel.kind){
    e.preventDefault(); pushUndo();
    if (sel.kind === 'drum') TL.drums[sel.key].splice(sel.i, 1);
    else if (sel.kind === 'fx') TL.fx.confetti.splice(sel.i, 1);
    else if (sel.kind === 'region') regsOf(sel.part).splice(sel.i, 1);
    else if (sel.kind === 'light' && sel.i > 0) TL.lights.splice(sel.i, 1);
    else if (sel.kind === 'crowd' && TL.crowd.length > 1) TL.crowd.splice(sel.i, 1);
    else if (sel.kind === 'cam' && sel.i > 0) TL.camera.splice(sel.i, 1);
    sel = { kind:null }; updateCamSel();
  }
});

// ---------------------------------------------------------------- toolbar
const tlShot = document.getElementById('tlShot'), tlTarget = document.getElementById('tlTarget');
tlShot.innerHTML = SHOTS.map(s => `<option value="${s.id}">${s.label}</option>`).join('');
tlTarget.innerHTML = MEMBERS.map(m => `<option value="${m.id}">${m.name}</option>`).join('');
const tlTrans = document.getElementById('tlTrans'), tlPal = document.getElementById('tlPal');
tlPal.innerHTML = PALETTES.map((p, i) => `<option value="${i}">Colour ${i + 1}</option>`).join('');
function updateCamSel(){
  const box = document.getElementById('tlCam'), lb2 = document.getElementById('tlLight');
  lb2.hidden = !(sel.kind === 'light' && TL.lights[sel.i]);
  if (!lb2.hidden) tlPal.value = TL.lights[sel.i].pal;
  if (sel.kind !== 'cam' || !TL.camera[sel.i]){ box.hidden = true; return; }
  const q = TL.camera[sel.i]; box.hidden = false; tlShot.value = q.shot; tlTarget.value = q.target; tlTrans.value = q.trans || '';
  tlTarget.disabled = !SHOTS.find(s => s.id === q.shot).target;
}
tlShot.onchange = () => { if (sel.kind === 'cam'){ pushUndo(); TL.camera[sel.i].shot = tlShot.value; updateCamSel(); } };
tlTarget.onchange = () => { if (sel.kind === 'cam'){ pushUndo(); TL.camera[sel.i].target = tlTarget.value; } };
tlTrans.onchange = () => { if (sel.kind === 'cam'){ pushUndo(); if (tlTrans.value) TL.camera[sel.i].trans = tlTrans.value; else delete TL.camera[sel.i].trans; } };
tlPal.onchange = () => { if (sel.kind === 'light'){ pushUndo(); TL.lights[sel.i].pal = +tlPal.value; } };
document.getElementById('tlDetect').onclick = () => autoDetect(false);
document.getElementById('tlSnap').onchange = e => snap = e.target.checked;
document.getElementById('tlZoomIn').onclick = () => zoom(1.5);
document.getElementById('tlZoomOut').onclick = () => zoom(1 / 1.5);
document.getElementById('tlFit').onclick = tlFit;
document.getElementById('tlUndo').onclick = undo;
document.getElementById('tlCamAuto').onclick = () => { if (!TL) return; pushUndo(); autoCamera(TL); sel = { kind:null }; updateCamSel(); };
setTimeout(tlFit, 50);
