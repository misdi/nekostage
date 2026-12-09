/* NEKOSTAGE beat & instrument analyser — runs in the browser, no engine needed.
   Decodes an audio file, runs a short-time FFT and finds:
     kick (30–150 Hz), snare (1–4 kHz crack + 150–300 Hz body), hi-hat (6–16 kHz), crash (loud ringing highs),
     tempo (BPM), and a 0..1 loudness envelope per instrument band, used to decide who is playing when. */
'use strict';
const Analyzer = (() => {
  const N = 1024, HOP = 512;

  function fft(re, im){
    const n = re.length;
    for (let i = 1, j = 0; i < n; i++){
      let bit = n >> 1; for (; j & bit; bit >>= 1) j ^= bit; j ^= bit;
      if (i < j){ [re[i], re[j]] = [re[j], re[i]]; [im[i], im[j]] = [im[j], im[i]]; }
    }
    for (let len = 2; len <= n; len <<= 1){
      const ang = -2 * Math.PI / len, wr = Math.cos(ang), wi = Math.sin(ang), h = len >> 1;
      for (let i = 0; i < n; i += len){
        let cr = 1, ci = 0;
        for (let k = 0; k < h; k++){
          const a = i + k, b = a + h;
          const tr = re[b] * cr - im[b] * ci, ti = re[b] * ci + im[b] * cr;
          re[b] = re[a] - tr; im[b] = im[a] - ti; re[a] += tr; im[a] += ti;
          const nr = cr * wr - ci * wi; ci = cr * wi + ci * wr; cr = nr;
        }
      }
    }
  }

  async function decode(fileOrBuffer){
    const buf = fileOrBuffer instanceof ArrayBuffer ? fileOrBuffer : await fileOrBuffer.arrayBuffer();
    const Ctx = window.OfflineAudioContext || window.webkitOfflineAudioContext;
    const ctx = new Ctx(1, 44100, 44100);
    const ab = await ctx.decodeAudioData(buf.slice(0));
    const n = ab.length, ch = ab.numberOfChannels, mono = new Float32Array(n);
    for (let c = 0; c < ch; c++){ const d = ab.getChannelData(c); for (let i = 0; i < n; i++) mono[i] += d[i] / ch; }
    return { rate:ab.sampleRate, mono };
  }

  const pct = (arr, p) => { const s = Float32Array.from(arr).sort(); return s.length ? s[Math.floor((s.length - 1) * p)] : 0; };

  function peaks(f, fdt, gap, k, floorFrac){
    const w = Math.floor(0.35 / fdt); let gmax = 0; for (const v of f) gmax = Math.max(gmax, v);
    const floor = gmax * floorFrac, pre = new Float64Array(f.length + 1);
    for (let i = 0; i < f.length; i++) pre[i + 1] = pre[i] + f[i];
    const out = []; let last = -10;
    for (let i = 0; i < f.length - 1; i++){
      const a = Math.max(0, i - w), b = Math.min(f.length, i + w), mean = (pre[b] - pre[a]) / (b - a), v = f[i];
      if (v > (i ? f[i - 1] : 0) && v >= f[i + 1] && v > mean * k && v > floor){
        const t = i * fdt; if (t - last >= gap){ out.push(+t.toFixed(3)); last = t; }
      }
    }
    return out;
  }

  function tempo(f, fdt){
    if (f.length < 64) return 120;
    let mean = 0; for (const v of f) mean += v; mean /= f.length;
    const x = f.map(v => v - mean), lag = bpm => 60 / bpm / fdt;
    let best = [0, -Infinity];
    for (let l = Math.floor(lag(180)); l <= Math.ceil(lag(70)) && l < x.length; l++){
      let s = 0; for (let i = 0; i < x.length - l; i++) s += x[i] * x[i + l];
      if (s > best[1]) best = [l, s];
    }
    return best[0] ? Math.round(600 / (best[0] * fdt)) / 10 : 120;
  }

  // onProgress(0..1) is called while the FFT runs so the UI can show a bar
  async function analyze({ rate:sr, mono:x }, onProgress){
    const frames = Math.max(1, Math.floor((x.length - N) / HOP) + 1), fdt = HOP / sr;
    const bin = hz => Math.min(N / 2 - 1, Math.max(1, Math.round(hz / sr * N)));
    const B = {
      kick:[bin(30), bin(150)], snare:[bin(1000), bin(4000)], hat:[bin(6000), bin(16000)], body:[bin(150), bin(300)], full:[bin(30), bin(16000)],
      bass:[bin(40), bin(250)], guitar:[bin(250), bin(1500)], keys:[bin(1500), bin(5000)], vocal:[bin(300), bin(3000)],
    };
    const E = {}; for (const k in B) E[k] = new Float32Array(frames);
    const win = new Float32Array(N); for (let i = 0; i < N; i++) win[i] = 0.5 - 0.5 * Math.cos(2 * Math.PI * i / N);
    const re = new Float32Array(N), im = new Float32Array(N), pw = new Float32Array(N / 2 + 1), pre = new Float64Array(N / 2 + 2);
    for (let f = 0; f < frames; f++){
      const s = f * HOP;
      for (let i = 0; i < N; i++){ re[i] = (x[s + i] || 0) * win[i]; im[i] = 0; }
      fft(re, im);
      for (let k = 0; k <= N / 2; k++){ pw[k] = re[k] * re[k] + im[k] * im[k]; pre[k + 1] = pre[k] + pw[k]; }
      for (const k in B){ const [lo, hi] = B[k]; E[k][f] = Math.log(1 + (pre[hi + 1] - pre[lo]) / (hi - lo + 1) * 1000); }
      if (onProgress && f % 2000 === 0){ onProgress(f / frames); await new Promise(r => setTimeout(r, 0)); }
    }
    const flux = e => { const o = new Float32Array(e.length); o[0] = Math.max(0, e[0] - pct(e, 0.1)); for (let i = 1; i < e.length; i++) o[i] = Math.max(0, e[i] - e[i - 1]); return o; };
    const fk = flux(E.kick), fh = flux(E.hat), fb = flux(E.body), ff = flux(E.full), fsr = flux(E.snare);
    const fs = fsr.map((v, i) => Math.max(0, v + 0.5 * fb[i] - 0.8 * fh[i] - 0.5 * fk[i]));
    const kick = peaks(fk, fdt, 0.12, 1.6, 0.08), snare = peaks(fs, fdt, 0.12, 1.7, 0.08), hat = peaks(fh, fdt, 0.07, 1.5, 0.05);
    // crash: a top-10% high-band hit that keeps ringing for a second
    const he = E.hat, med = pct(he, 0.5), p90 = pct(he, 0.9), crash = []; let last = -10;
    for (const t of hat){
      const i = Math.floor(t / fdt), a0 = Math.min(he.length, i + Math.floor(0.3 / fdt)), a1 = Math.min(he.length, i + Math.floor(1.0 / fdt));
      if (a1 <= a0) continue;
      let tail = Infinity; for (let j = a0; j < a1; j++) tail = Math.min(tail, he[j]);
      if (he[i] >= p90 && tail > med + 0.5 * (p90 - med) && t - last > 2){
        let j = i, m = he[i]; for (let q = i; q < Math.min(he.length, i + Math.floor(0.3 / fdt)); q++) if (he[q] > m){ m = he[q]; j = q; }
        crash.push(+(j * fdt).toFixed(3)); last = j * fdt;
      }
    }
    // loudness envelopes at 20 Hz, each normalised between its quiet and loud parts
    const envDt = 0.05, nEnv = Math.ceil(frames * fdt / envDt), env = {};
    for (const k of ['bass','guitar','keys','vocal','full']){
      const src = E[k], o = new Float32Array(nEnv);
      for (let j = 0; j < nEnv; j++){
        const a = Math.floor(j * envDt / fdt), b = Math.min(src.length, Math.max(a + 1, Math.floor((j + 1) * envDt / fdt)));
        let s = 0; for (let i = a; i < b; i++) s += src[i] || 0; o[j] = s / Math.max(1, b - a);
      }
      const lo = pct(o, 0.1), hi = pct(o, 0.97);
      env[k] = Array.from(o, v => +Math.min(1, Math.max(0, (v - lo) / Math.max(1e-3, hi - lo))).toFixed(3));
    }
    const buckets = 1500, per = Math.max(1, Math.floor(x.length / buckets)), wave = [];
    let wmax = 1e-6;
    for (let i = 0; i < x.length; i += per){ let m = 0; for (let j = i; j < Math.min(x.length, i + per); j++) m = Math.max(m, Math.abs(x[j])); wave.push(m); wmax = Math.max(wmax, m); }
    if (onProgress) onProgress(1);
    return { duration:x.length / sr, bpm:tempo(ff, fdt), kick, snare, hat, crash, env, env_dt:envDt, wave:wave.map(v => +(v / wmax).toFixed(3)) };
  }

  // turn an envelope into "playing" regions: smoothed, above a threshold, small gaps closed, tiny bits dropped
  function regions(env, dt, thr = 0.35, maxGap = 1.2, minLen = 1.0){
    if (!env || !env.length) return [];
    const w = Math.max(1, Math.round(0.5 / dt)), sm = new Float32Array(env.length);
    let acc = 0; for (let i = 0; i < env.length; i++){ acc += env[i]; if (i >= w) acc -= env[i - w]; sm[i] = acc / Math.min(i + 1, w); }
    const out = []; let s = -1;
    for (let i = 0; i <= sm.length; i++){
      const on = i < sm.length && sm[i] > thr;
      if (on && s < 0) s = i;
      if (!on && s >= 0){ out.push([s * dt, i * dt]); s = -1; }
    }
    const merged = [];
    for (const r of out){ const l = merged[merged.length - 1]; if (l && r[0] - l[1] < maxGap) l[1] = r[1]; else merged.push(r.slice()); }
    return merged.filter(r => r[1] - r[0] >= minLen).map(r => [+r[0].toFixed(2), +r[1].toFixed(2)]);
  }

  return { decode, analyze, regions };
})();
