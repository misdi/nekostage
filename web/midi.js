/* NEKOSTAGE: import a MIDI file exported from FL Studio / any DAW.
   Each MIDI track can drive one row of the timeline: drum hits (General MIDI drum map) or a player's playing regions.
   Notes land exactly where they are in the DAW, so the band follows the song note for note. */
'use strict';
const Midi = (() => {
  function parse(buf){
    const d = new DataView(buf); let p = 0;
    const str = n => { let s = ''; for (let i = 0; i < n; i++) s += String.fromCharCode(d.getUint8(p + i)); p += n; return s; };
    const u32 = () => { const v = d.getUint32(p); p += 4; return v; }, u16 = () => { const v = d.getUint16(p); p += 2; return v; };
    const vlq = () => { let v = 0, b; do { b = d.getUint8(p++); v = (v << 7) | (b & 0x7f); } while (b & 0x80); return v; };
    if (str(4) !== 'MThd') throw new Error('Not a MIDI file (.mid).');
    const hl = u32(); u16(); const ntr = u16(), div = u16(); p += hl - 6;
    if (div & 0x8000) throw new Error('SMPTE-based MIDI is not supported yet.');
    const tempos = [{ tick:0, us:500000 }], tracks = [];
    for (let t = 0; t < ntr && p < d.byteLength; t++){
      if (str(4) !== 'MTrk'){ break; }
      const len = u32(), end = p + len; let tick = 0, run = 0, name = '';
      const notes = [], open = {}, chans = new Set();
      while (p < end){
        tick += vlq();
        let st = d.getUint8(p);
        if (st & 0x80){ p++; if (st < 0xf0) run = st; } else st = run;
        if (st === 0xff){
          const type = d.getUint8(p++), l = vlq();
          if (type === 0x51) tempos.push({ tick, us:(d.getUint8(p) << 16) | (d.getUint8(p + 1) << 8) | d.getUint8(p + 2) });
          if (type === 0x03 || (type === 0x04 && !name)) { const q = p; name = ''; for (let i = 0; i < l; i++) name += String.fromCharCode(d.getUint8(q + i)); }
          p += l;
        } else if (st === 0xf0 || st === 0xf7){ p += vlq(); }
        else {
          const hi = st & 0xf0, ch = st & 0x0f, a = d.getUint8(p++), b = (hi === 0xc0 || hi === 0xd0) ? 0 : d.getUint8(p++);
          if (hi === 0x90 && b > 0){ (open[ch * 128 + a] = open[ch * 128 + a] || []).push({ tick, v:b }); chans.add(ch); }
          else if (hi === 0x80 || (hi === 0x90 && b === 0)){ const o = (open[ch * 128 + a] || []).shift(); if (o) notes.push({ tick:o.tick, endTick:tick, n:a, v:o.v, ch }); }
        }
      }
      for (const k in open) for (const o of open[k]) notes.push({ tick:o.tick, endTick:o.tick + div / 4, n:k % 128, v:o.v, ch:Math.floor(k / 128) });
      p = end;
      if (notes.length) tracks.push({ name:name.trim() || `Track ${t + 1}`, notes, chans:[...chans] });
    }
    // ticks -> seconds through the tempo map
    tempos.sort((a, b) => a.tick - b.tick);
    const segs = []; let sec = 0;
    for (let i = 0; i < tempos.length; i++){
      const s = tempos[i], e = tempos[i + 1]; segs.push({ tick:s.tick, sec, us:s.us });
      if (e) sec += (e.tick - s.tick) / div * s.us / 1e6;
    }
    const toSec = tick => { let s = segs[0]; for (const g of segs){ if (g.tick <= tick) s = g; else break; } return s.sec + (tick - s.tick) / div * s.us / 1e6; };
    for (const tr of tracks) for (const n of tr.notes){ n.t = toSec(n.tick); n.e = toSec(n.endTick); }
    const bpm = Math.round(60e6 / (tempos.find(x => x.tick === 0 && x.us !== 500000) || tempos[tempos.length > 1 ? 1 : 0]).us * 100) / 100;
    return { tracks, bpm };
  }
  const GM = { kick:[35, 36], snare:[37, 38, 39, 40], hat:[42, 44, 46], crash:[49, 52, 55, 57] };
  function guess(tr){
    const n = tr.name.toLowerCase();
    if (tr.chans.includes(9) || /drum|kit|perc|kick|snare/.test(n)) return 'drums';
    if (/bass/.test(n)) return 'bass';
    if (/guit|gtr|gitar/.test(n)) return 'guitar';
    if (/piano|key|synth|organ|pad|rhodes/.test(n)) return 'keys';
    if (/vox|vocal|voice|lead|melod|vokal/.test(n)) return 'vocal';
    return '';
  }
  function regionsOf(notes, gap){
    const s = [...notes].sort((a, b) => a.t - b.t), out = [];
    for (const n of s){ const l = out[out.length - 1]; if (l && n.t - l[1] < gap) l[1] = Math.max(l[1], n.e); else out.push([n.t, Math.max(n.e, n.t + 0.1)]); }
    return out.map(r => [+r[0].toFixed(3), +r[1].toFixed(3)]);
  }
  return { parse, guess, GM, regionsOf };
})();

// ---------------------------------------------------------------- UI
(() => {
  const $ = id => document.getElementById(id);
  const TARGETS = [['', 'ignore'], ['drums', 'RIKU · Drums (GM map)'], ['kick', 'Kick only'], ['snare', 'Snare only'], ['hat', 'Hi-hat only'], ['crash', 'Crash only'],
                   ['guitar', 'KAI · Guitar'], ['bass', 'MIRA · Bass'], ['keys', 'SORA · Keyboard'], ['vocal', 'NEKO · Vocals']];
  let M = null;
  $('tlMidi').onclick = () => { $('midiModal').hidden = false; };
  $('midiClose').onclick = () => $('midiModal').hidden = true;
  $('midiFile').onchange = async () => {
    const f = $('midiFile').files[0]; if (!f) return;
    try {
      M = Midi.parse(await f.arrayBuffer());
      $('midiList').innerHTML = M.tracks.map((tr, i) => `<div class="mrow"><span title="${tr.notes.length} notes">${tr.name} <small>(${tr.notes.length} notes${tr.chans.includes(9) ? ', drum channel' : ''})</small></span>
        <select data-i="${i}">${TARGETS.map(([v, l]) => `<option value="${v}" ${Midi.guess(tr) === v ? 'selected' : ''}>${l}</option>`).join('')}</select></div>`).join('');
      $('midiMsg').textContent = `${M.tracks.length} tracks, tempo ${M.bpm} BPM. Choose what each track drives.`;
      $('midiApply').disabled = false;
    } catch (e){ $('midiMsg').textContent = e.message; $('midiApply').disabled = true; }
  };
  $('midiApply').onclick = () => {
    if (!M || !TL) return;
    const off = +$('midiOffset').value || 0, replace = $('midiReplace').checked;
    pushUndo();
    const used = new Set();
    const clear = k => { if (replace && !used.has(k)){ used.add(k); if (k in TL.drums) TL.drums[k] = []; else TL.parts[k] = []; } };
    let last = 0;
    $('midiList').querySelectorAll('select').forEach(sel => {
      const tgt = sel.value; if (!tgt) return;
      const notes = M.tracks[+sel.dataset.i].notes.map(n => ({ ...n, t:n.t + off, e:n.e + off })).filter(n => n.t >= 0);
      last = Math.max(last, ...notes.map(n => n.e));
      if (tgt === 'drums' || tgt in TL.drums){
        for (const k of ['kick','snare','hat','crash']){
          const pick = tgt === 'drums' ? notes.filter(n => Midi.GM[k].includes(n.n)) : (tgt === k ? notes : []);
          if (!pick.length) continue;
          clear(k); TL.drums[k] = [...new Set(TL.drums[k].concat(pick.map(n => +n.t.toFixed(3))))].sort((a, b) => a - b);
        }
      } else {
        clear(tgt);
        const gap = Math.max(0.4, 60 / (M.bpm || TL.bpm));
        TL.parts[tgt] = TL.parts[tgt].concat(Midi.regionsOf(notes, gap)); normParts(tgt);
      }
    });
    if (!TL.fromAudio && M.bpm){ TL.bpm = M.bpm; S.bpm = M.bpm; }
    if (last > TL.dur){ TL.dur = +last.toFixed(2); S.dur = TL.dur; }
    TL.fx.confetti = TL.fx.confetti.length ? TL.fx.confetti : TL.drums.crash.slice();
    $('midiMsg').textContent = 'Added to the timeline. Ctrl+Z to undo.';
  };
})();
