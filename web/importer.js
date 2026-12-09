/* NEKOSTAGE: import your own pictures (green-screen sheets made with the prompt doc).
   The sheet is cut in the browser; with the engine running the pieces are saved to web/assets/custom
   and listed in assets/custom/manifest.json, so they come back next time. */
'use strict';
const IMP = { pieces:null };
const KINDS = {
  face:   { label:'Ekspresi wajah (3 × 3 kepala)', who:true, names:1, hint:'9 kepala dalam grid 3 × 3, urutan: normal, kedip, nyanyi pelan, nyanyi keras, teriak, ketawa, fokus, kaget, penghayatan.' },
  outfit1:{ label:'Outfit 1 set (baju, celana, sepatu berjejer)', who:true, names:1, hint:'Baju di kiri, celana di tengah, sepatu di kanan.' },
  outfit3:{ label:'Outfit 3 set (3 kolom)', who:true, names:3, hint:'3 kolom, tiap kolom: baju di atas, celana, lalu sepatu.' },
  axe:    { label:'Gitar / bass (1 gambar mendatar)', who:'axe', names:1, hint:'Satu alat mendatar, kepala gitar di KIRI.' },
  crowd:  { label:'Crowd tampak belakang (2 × 4)', who:false, names:1, hint:'8 penonton dari belakang, 2 baris × 4.' },
};
const $ = id => document.getElementById(id);
function impKindChanged(){
  const k = KINDS[$('impKind').value];
  $('impWhoRow').hidden = !k.who;
  $('impWho').innerHTML = MEMBERS.filter(m => k.who !== 'axe' || m.inst === 'guitar' || m.inst === 'bass').map(m => `<option value="${m.id}">${m.name} · ${m.role}</option>`).join('');
  $('impName').placeholder = k.names === 3 ? 'nama1, nama2, nama3' : 'nama (huruf/angka)';
  $('impHint').textContent = k.hint; IMP.pieces = null; $('impPrev').innerHTML = ''; $('impSave').disabled = true;
}
async function impCut(){
  const f = $('impFile').files[0]; if (!f) return;
  $('impMsg').textContent = 'Memotong…'; $('impPrev').innerHTML = ''; $('impSave').disabled = true;
  try {
    const K = Slicer.key(await Slicer.loadImage(f));
    IMP.pieces = Slicer.cut($('impKind').value, K);
    $('impPrev').innerHTML = '';
    for (const p of IMP.pieces){ const fig = document.createElement('figure'); p.canvas.className = 'pc'; fig.appendChild(p.canvas);
      const cap = document.createElement('figcaption'); cap.textContent = p.name.replace(/^\d\//, (s) => `#${+s[0] + 1} `); fig.appendChild(cap); $('impPrev').appendChild(fig); }
    $('impMsg').textContent = `${IMP.pieces.length} bagian siap. Cek dulu, lalu Simpan.`; $('impSave').disabled = false;
  } catch (e){ $('impMsg').textContent = e.message; }
}
const slug = s => s.toLowerCase().trim().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '').slice(0, 32);
async function putAsset(path, blob){
  if (S.server){ const r = await fetch('api/asset?path=' + encodeURIComponent(path), { method:'POST', body:blob }); if (!r.ok) throw new Error('gagal simpan ' + path); }
  BLOB[path] = URL.createObjectURL(blob); delete texCache[path];
}
async function impSave(){
  const kind = $('impKind').value, k = KINDS[kind], who = $('impWho').value;
  let names = $('impName').value.split(',').map(slug).filter(Boolean);
  if (names.length < k.names){ $('impMsg').textContent = k.names === 3 ? 'Isi 3 nama, dipisah koma.' : 'Isi namanya dulu.'; return; }
  const toBlob = c => new Promise(r => c.toBlob(r, 'image/png'));
  $('impSave').disabled = true; $('impMsg').textContent = 'Menyimpan…';
  try {
    const m = MEMBERS.find(x => x.id === who);
    for (const p of IMP.pieces){
      let path;
      if (kind === 'face') path = `custom/band/${who}/faces/${names[0]}/${p.name}.png`;
      else if (kind === 'outfit1') path = `custom/band/${who}/outfits/${names[0]}/${p.name}.png`;
      else if (kind === 'outfit3'){ const [i, part] = p.name.split('/'); path = `custom/band/${who}/outfits/${names[+i]}/${part}.png`; }
      else if (kind === 'axe') path = `custom/instruments/${m.inst}/${names[0]}/axe.png`;
      else path = `custom/crowd/${names[0]}/${p.name}.png`;
      await putAsset(path, await toBlob(p.canvas));
    }
    const add = (bucket, id, list) => { const arr = bucket[id] = bucket[id] || []; for (const n of list) if (!arr.includes(n)) arr.push(n); };
    if (kind === 'face'){ add(CUSTOM.faces, who, names.slice(0, 1)); m.face = 'c:' + names[0]; }
    if (kind === 'outfit1' || kind === 'outfit3'){ const ns = names.slice(0, k.names); add(CUSTOM.outfits, who, ns); m.outfit = 'c:' + ns[0]; }
    if (kind === 'axe'){ add(CUSTOM.styles, who, names.slice(0, 1)); m.style = 'c:' + names[0]; }
    if (kind === 'crowd'){ if (!CUSTOM.crowds.includes(names[0])) CUSTOM.crowds.push(names[0]); fillCrowdOptions(); setVal('crowdPreset', 'c:' + names[0]); }
    if (m){ rebuildMember(m); fillMemberCard(m); }
    if (S.server) await fetch('api/asset?path=custom/manifest.json', { method:'POST', body:JSON.stringify(CUSTOM, null, 1) });
    $('impMsg').textContent = S.server ? 'Tersimpan di assets/custom, langsung dipakai.' : 'Dipakai sekarang. Tanpa engine, gambar ini hilang kalau halaman ditutup.';
  } catch (e){ $('impMsg').textContent = 'Gagal: ' + e.message; }
  $('impSave').disabled = false;
}
$('btnImport').onclick = () => { $('impModal').hidden = false; impKindChanged(); };
$('impClose').onclick = () => $('impModal').hidden = true;
$('impKind').innerHTML = Object.entries(KINDS).map(([k, v]) => `<option value="${k}">${v.label}</option>`).join('');
$('impKind').onchange = impKindChanged;
$('impFile').onchange = impCut;
$('impSave').onclick = impSave;
// pictures saved in earlier sessions
fetch('assets/custom/manifest.json').then(r => r.ok ? r.json() : null).then(j => {
  if (!j) return;
  Object.assign(CUSTOM, { outfits:j.outfits || {}, faces:j.faces || {}, styles:j.styles || {}, crowds:j.crowds || [] });
  MEMBERS.forEach(fillMemberCard); fillCrowdOptions();
}).catch(() => {});
