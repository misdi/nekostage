/* NEKOSTAGE: import your own pictures (green-screen sheets made with the prompt doc).
   The sheet is cut in the browser; with the engine running the pieces are saved to web/assets/custom
   and listed in assets/custom/manifest.json, so they come back next time. */
'use strict';
const IMP = { pieces:null };
const KINDS = {
  face:   { label:'Face expressions (3 × 3 heads)', who:true, names:1, hint:'9 heads in a 3 × 3 grid, in this order: normal, blink, soft singing, loud singing, shout, laugh, focus, surprised, passion.' },
  outfit1:{ label:'One outfit (top, trousers, shoes side by side)', who:true, names:1, hint:'Top on the left, trousers in the middle, shoes on the right.' },
  outfit3:{ label:'Three outfits (3 columns)', who:true, names:3, hint:'3 columns, each one: top at the top, then trousers, then shoes.' },
  axe:    { label:'Guitar / bass (1 horizontal picture)', who:'axe', names:1, hint:'One instrument lying flat, headstock on the LEFT.' },
  crowd:  { label:'Crowd seen from behind (2 × 4)', who:false, names:1, hint:'8 people seen from behind, 2 rows × 4.' },
};
const $ = id => document.getElementById(id);
function impKindChanged(){
  const k = KINDS[$('impKind').value];
  $('impWhoRow').hidden = !k.who;
  $('impWho').innerHTML = MEMBERS.filter(m => k.who !== 'axe' || m.inst === 'guitar' || m.inst === 'bass').map(m => `<option value="${m.id}">${m.name} · ${m.role}</option>`).join('');
  $('impName').placeholder = k.names === 3 ? 'name1, name2, name3' : 'name (letters/numbers)';
  $('impHint').textContent = k.hint; IMP.pieces = null; $('impPrev').innerHTML = ''; $('impSave').disabled = true;
}
async function impCut(){
  const f = $('impFile').files[0]; if (!f) return;
  $('impMsg').textContent = 'Cutting…'; $('impPrev').innerHTML = ''; $('impSave').disabled = true;
  try {
    const K = Slicer.key(await Slicer.loadImage(f));
    IMP.pieces = Slicer.cut($('impKind').value, K);
    $('impPrev').innerHTML = '';
    for (const p of IMP.pieces){ const fig = document.createElement('figure'); p.canvas.className = 'pc'; fig.appendChild(p.canvas);
      const cap = document.createElement('figcaption'); cap.textContent = p.name.replace(/^\d\//, (s) => `#${+s[0] + 1} `); fig.appendChild(cap); $('impPrev').appendChild(fig); }
    $('impMsg').textContent = `${IMP.pieces.length} pieces ready. Check them, then Save.`; $('impSave').disabled = false;
  } catch (e){ $('impMsg').textContent = e.message; }
}
const slug = s => s.toLowerCase().trim().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '').slice(0, 32);
async function putAsset(path, blob){
  if (S.server){ const r = await fetch('api/asset?path=' + encodeURIComponent(path), { method:'POST', body:blob }); if (!r.ok) throw new Error('could not save ' + path); }
  BLOB[path] = URL.createObjectURL(blob); delete texCache[path];
}
async function impSave(){
  const kind = $('impKind').value, k = KINDS[kind], who = $('impWho').value;
  let names = $('impName').value.split(',').map(slug).filter(Boolean);
  if (names.length < k.names){ $('impMsg').textContent = k.names === 3 ? 'Enter 3 names, separated by commas.' : 'Enter a name first.'; return; }
  const toBlob = c => new Promise(r => c.toBlob(r, 'image/png'));
  $('impSave').disabled = true; $('impMsg').textContent = 'Saving…';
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
    $('impMsg').textContent = S.server ? 'Saved to assets/custom and in use now.' : 'In use now. Without the engine, these pictures are lost when the page closes.';
  } catch (e){ $('impMsg').textContent = 'Failed: ' + e.message; }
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
