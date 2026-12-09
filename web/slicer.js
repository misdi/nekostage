/* NEKOSTAGE sheet cutter (browser side): removes the green background, finds every separate
   drawing on the sheet and crops it to its own transparent PNG. Same rules as tools/slice.py. */
'use strict';
const Slicer = (() => {
  function loadImage(file){
    return new Promise((res, rej) => { const im = new Image(); im.onload = () => res(im); im.onerror = () => rej(new Error('the image could not be opened')); im.src = URL.createObjectURL(file); });
  }
  // chroma key: alpha from how much green beats red/blue, then pull the green spill out of the edges
  function key(im){
    const c = document.createElement('canvas'); c.width = im.naturalWidth; c.height = im.naturalHeight;
    const x = c.getContext('2d', { willReadFrequently:true }); x.drawImage(im, 0, 0);
    const d = x.getImageData(0, 0, c.width, c.height), p = d.data;
    for (let i = 0; i < p.length; i += 4){
      const r = p[i], g = p[i + 1], b = p[i + 2], mx = Math.max(r, b), diff = g - mx;
      const a = Math.min(1, Math.max(0, 1 - (diff - 30) / 70));
      if (diff > 0) p[i + 1] = Math.min(255, mx + diff * 0.15);
      p[i + 3] = Math.round(a * 255);
    }
    x.putImageData(d, 0, 0);
    return { canvas:c, data:p, w:c.width, h:c.height };
  }
  // find separate drawings on a 1/4-size mask (grown a little so loose bits stay with their drawing)
  function blobs(K, grow = 2, minFrac = 0.0015){
    const s = 4, W = Math.ceil(K.w / s), H = Math.ceil(K.h / s), m = new Uint8Array(W * H);
    for (let y = 0; y < K.h; y += s) for (let x = 0; x < K.w; x += s) if (K.data[(y * K.w + x) * 4 + 3] > 128) m[(y / s | 0) * W + (x / s | 0)] = 1;
    let g = m;
    for (let it = 0; it < grow; it++){
      const n = new Uint8Array(W * H);
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++){
        const i = y * W + x; if (g[i] || (x && g[i - 1]) || (x < W - 1 && g[i + 1]) || (y && g[i - W]) || (y < H - 1 && g[i + W])) n[i] = 1;
      }
      g = n;
    }
    const lab = new Int32Array(W * H), out = [], st = [];
    let id = 0;
    for (let i = 0; i < W * H; i++){
      if (!g[i] || lab[i]) continue;
      id++; let x0 = 1e9, y0 = 1e9, x1 = -1, y1 = -1, area = 0; st.push(i); lab[i] = id;
      while (st.length){
        const j = st.pop(), x = j % W, y = (j / W) | 0; if (m[j]) area++;
        x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
        for (const k of [j - 1, j + 1, j - W, j + W]){
          if (k < 0 || k >= W * H || lab[k] || !g[k]) continue;
          if ((k === j - 1 && x === 0) || (k === j + 1 && x === W - 1)) continue;
          lab[k] = id; st.push(k);
        }
      }
      if (area >= minFrac * W * H) out.push({ x0:x0 * s, y0:y0 * s, x1:Math.min(K.w, (x1 + 1) * s), y1:Math.min(K.h, (y1 + 1) * s),
        cx:(x0 + x1 + 1) * s / 2, cy:(y0 + y1 + 1) * s / 2 });
    }
    return out;
  }
  function crop(K, list, pad = 6, maxW = 600){
    const x0 = Math.max(0, Math.min(...list.map(b => b.x0)) - pad), y0 = Math.max(0, Math.min(...list.map(b => b.y0)) - pad);
    const x1 = Math.min(K.w, Math.max(...list.map(b => b.x1)) + pad), y1 = Math.min(K.h, Math.max(...list.map(b => b.y1)) + pad);
    const k = Math.min(1, maxW / (x1 - x0)), c = document.createElement('canvas');
    c.width = Math.round((x1 - x0) * k); c.height = Math.round((y1 - y0) * k);
    c.getContext('2d').drawImage(K.canvas, x0, y0, x1 - x0, y1 - y0, 0, 0, c.width, c.height);
    return c;
  }
  const byRows = (bl, n) => { bl = [...bl].sort((a, b) => a.cy - b.cy); const per = Math.round(bl.length / n), out = [];
    for (let r = 0; r < n; r++) out.push(...bl.slice(r * per, (r + 1) * per).sort((a, b) => a.cx - b.cx)); return out; };
  const byCols = (bl, n, w) => { const cols = Array.from({ length:n }, () => []); for (const b of bl) cols[Math.min(n - 1, Math.floor(b.cx / w * n))].push(b); return cols.map(c => c.sort((a, b) => a.cy - b.cy)); };

  // What each kind of sheet turns into. Returns [{ name, canvas }] or throws with a readable reason.
  const EXPR = ['normal','blink','sing_soft','sing','shout','happy','focus','surprised','passion'];
  function cut(kind, K){
    const bl = blobs(K);
    const need = (n, what) => { if (bl.length !== n) throw new Error(`Found ${bl.length} separate pictures, expected ${n} (${what}). Make sure the background is flat green and the pictures don't touch.`); };
    if (kind === 'face'){ need(9, '3 × 3 heads'); return byRows(bl, 3).map((b, i) => ({ name:`head_${EXPR[i]}`, canvas:crop(K, [b], 6, 400) })); }
    if (kind === 'outfit1'){
      if (bl.length < 3) throw new Error(`Found ${bl.length} pictures, need at least 3 (top, trousers, shoes).`);
      const s = [...bl].sort((a, b) => a.cx - b.cx);
      return [{ name:'body', canvas:crop(K, [s[0]], 6, 500) }, { name:'legs', canvas:crop(K, [s[1]], 6, 400) }, { name:'shoes', canvas:crop(K, s.slice(2), 6, 400) }];
    }
    if (kind === 'outfit3'){
      const cols = byCols(bl, 3, K.w), out = [];
      cols.forEach((c, i) => {
        if (c.length < 3) throw new Error(`Column ${i + 1} has only ${c.length} pieces, expected top, trousers, shoes.`);
        out.push({ name:`${i}/body`, canvas:crop(K, [c[0]], 6, 500) }, { name:`${i}/legs`, canvas:crop(K, [c[1]], 6, 400) }, { name:`${i}/shoes`, canvas:crop(K, c.slice(2), 6, 400) });
      });
      return out;
    }
    if (kind === 'axe'){ if (!bl.length) throw new Error('No instrument picture found.'); return [{ name:'axe', canvas:crop(K, bl, 6, 900) }]; }
    if (kind === 'crowd'){ need(8, '2 rows × 4 people'); return byRows(bl, 2).map((b, i) => ({ name:`back_${String(i + 1).padStart(2, '0')}`, canvas:crop(K, [b], 6, 300) })); }
    throw new Error('unknown kind');
  }
  return { loadImage, key, blobs, cut };
})();
