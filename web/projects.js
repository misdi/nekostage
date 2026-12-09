/* NEKOSTAGE projects: the projects screen, making a new project, autosave and the project menu.
   Projects are files in projects/<name>.json (+ <name>.jpg thumbnail), kept by nekostage.exe.
   Address: #/ is the projects screen, #/p/<name> is the editor with that project open. */
'use strict';

const byId = id => document.getElementById(id);
const enc = encodeURIComponent;
const STAGE_NAMES = { festival:'Festival', club:'Club', idol:'Idol Arena' };
const SLOT_LABEL = { drums:'Drums · RIKU', guitar:'Guitar · KAI', bass:'Bass · MIRA', keys:'Keyboard · SORA', vocal:'Vocals · NEKO' };
const AUDIO_RE = /\.(mp3|wav|flac|ogg|oga|m4a|aac|aiff?|opus)$/i;
const isAudio = f => /^audio\//.test(f.type) || AUDIO_RE.test(f.name);

const PJ = {
  list: [], listed: false,     // projects on disk (from the engine)
  loaded: null,                // name of the project in the editor
  sig: '', seen: '',           // JSON of the last saved state / of the state at the last check
  dirty: false, saving: null, again: false, timer: 0, applying: false,
  thumbAt: 0, pending: null,
  sort: localStorage.getItem('nk.sort') || 'recent', query: '',
};

const homeEl = byId('home'), EDITOR = [byId('top'), document.querySelector('main'), byId('timeline')];
const nameIn = byId('projName'), saveBtn = byId('saveState');

// ---------------------------------------------------------------- names
// Same rules as the engine: letters, digits, space . - _ ( ); no leading or trailing dots; 80 characters.
function cleanName(s){
  return String(s || '').replace(/[^\p{L}\p{N} ._()-]/gu, '').trim().replace(/^\.+/, '').slice(0, 80).replace(/[. ]+$/, '');
}
const fileStem = f => cleanName(f.name.replace(/\.[^.]+$/, '').replace(/_/g, ' ').replace(/\s+/g, ' '));
const taken = n => PJ.list.some(p => p.name.toLowerCase() === n.toLowerCase());
function freeName(base){
  base = cleanName(base) || 'New project';
  if (!taken(base)) return base;
  for (let i = 2; ; i++){ const n = `${base.slice(0, 76)} ${i}`; if (!taken(n)) return n; }
}

// ---------------------------------------------------------------- small UI helpers
const toastBox = byId('toasts');
function announce(msg){
  if (document.ariaNotify) document.ariaNotify(msg);
  else { const a = byId('announce'); a.textContent = ''; requestAnimationFrame(() => a.textContent = msg); }
}
// short, non-blocking messages; errors stay longer. Everything a toast says is also visible elsewhere.
function toast(msg, kind = 'info', { action, onAction, ms } = {}){
  const t = document.createElement('div');
  t.className = 'toast ' + kind;
  t.innerHTML = '<i aria-hidden="true"></i><span class="msg"></span>' +
    (action ? '<button type="button" class="t-act"></button>' : '') +
    '<button type="button" class="t-x icon-btn" aria-label="Dismiss notification"><svg class="ic" viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><path d="M4 4l8 8M12 4l-8 8"/></svg></button>';
  t.querySelector('.msg').textContent = msg;
  const close = () => {
    clearTimeout(timer);   // declared below; close only ever runs after that
    const wasFocused = t.contains(document.activeElement);
    t.remove();
    if (!toastBox.children.length){ try { toastBox.hidePopover(); } catch {} }
    if (wasFocused) (toastBox.querySelector('.t-x') || document.body).focus?.();
  };
  if (action){ const b = t.querySelector('.t-act'); b.textContent = action; b.onclick = () => { close(); onAction(); }; }
  t.querySelector('.t-x').onclick = close;
  // the countdown holds while the pointer is over the toast or focus is inside it, and resumes only when both have left
  let left = ms || (kind === 'error' ? 9000 : 4500), timer = 0, start = 0, hovered = false, focused = false;
  const update = () => {
    const hold = hovered || focused;
    if (hold && timer){ clearTimeout(timer); timer = 0; left -= performance.now() - start; }
    else if (!hold && !timer){ start = performance.now(); timer = setTimeout(close, Math.max(left, 1500)); }
  };
  t.addEventListener('pointerenter', () => { hovered = true; update(); });
  t.addEventListener('pointerleave', () => { hovered = false; update(); });
  t.addEventListener('focusin', () => { focused = true; update(); });
  t.addEventListener('focusout', e => { if (!t.contains(e.relatedTarget)){ focused = false; update(); } });
  toastBox.append(t);
  if (!toastBox.matches(':popover-open')){ try { toastBox.showPopover(); } catch {} }
  announce(msg + (action ? '. Actions available.' : ''));
  update();
}

// confirmation for destructive actions; resolves true when confirmed
function confirmBox(title, body, okText){
  const d = byId('confirmDlg');
  byId('cfTitle').textContent = title; byId('cfBody').textContent = body; byId('cfOk').textContent = okText;
  d.returnValue = '';
  d.showModal();
  return new Promise(res => d.addEventListener('close', () => { const ok = d.returnValue === 'ok'; d.returnValue = ''; res(ok); }, { once:true }));
}

function ago(ms){
  const s = (ms - Date.now()) / 1000, a = Math.abs(s);
  const rtf = new Intl.RelativeTimeFormat('en', { numeric:'auto' });
  if (a < 45) return 'just now';
  if (a < 3600) return rtf.format(Math.round(s / 60), 'minute');
  if (a < 86400) return rtf.format(Math.round(s / 3600), 'hour');
  if (a < 86400 * 7) return rtf.format(Math.round(s / 86400), 'day');
  return new Date(ms).toLocaleDateString('en', { day:'numeric', month:'short', year:'numeric' });
}

// ---------------------------------------------------------------- popup menus
// Each menu is a popover="auto" placed from script: below its trigger, or above when there is no room.
const HAS_FOCUSGROUP = 'focusGroup' in HTMLElement.prototype;
const HAS_INVOKERS = 'commandForElement' in HTMLButtonElement.prototype;
function menuItems(menu){ return [...menu.querySelectorAll('[focusgroup] > button')].filter(b => !b.disabled); }
function placeMenu(menu, trigger){
  const r = trigger.getBoundingClientRect(), vw = innerWidth, vh = innerHeight;
  const m = menu.getBoundingClientRect(), h = m.height || 200, w = m.width || 220;
  let left = menu.dataset.align === 'end' ? r.right - w : r.left;
  left = Math.max(8, Math.min(left, vw - w - 8));
  let top = r.bottom + 4;
  if (top + h > vh - 8 && r.top - h - 4 > 8) top = r.top - h - 4;
  menu.style.left = left + 'px'; menu.style.top = top + 'px';
}
function setupMenu(menu, onAct){
  const group = menu.querySelector('[focusgroup]');
  let trigger = null, viaKeys = false;
  if (!HAS_FOCUSGROUP){
    group.setAttribute('role', 'menu');
    group.querySelectorAll('button:not([role])').forEach(b => b.setAttribute('role', 'menuitem'));
    group.addEventListener('keydown', e => {
      if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(e.key)) return;
      const items = menuItems(menu), cur = items.indexOf(document.activeElement);
      const next = e.key === 'Home' ? 0 : e.key === 'End' ? items.length - 1 : (cur + (e.key === 'ArrowUp' ? -1 : 1) + items.length) % items.length;
      e.preventDefault(); items[next].focus({ preventScroll:true });
    });
  }
  // the element that opened it: an invoker button (command event) or the source given to showPopover
  menu.addEventListener('command', e => { trigger = e.source; placeMenu(menu, trigger); });
  menu.addEventListener('beforetoggle', e => { if (e.newState === 'open' && e.source) trigger = e.source; });
  let expanded = null;   // one menu can serve many triggers (every project card): only the current one is expanded
  menu.addEventListener('toggle', () => {
    const open = menu.matches(':popover-open');
    if (expanded && expanded !== trigger) expanded.setAttribute('aria-expanded', 'false');
    if (trigger) trigger.setAttribute('aria-expanded', String(open));
    expanded = open ? trigger : null;
    if (open){
      if (trigger) placeMenu(menu, trigger);
      // focus moves in here, not on `command`: that fires before the menu is open
      if (viaKeys && !menu.contains(document.activeElement)) menuItems(menu)[0]?.focus();
    }
    viaKeys = false;   // also after a keyboard close, so the next mouse open stays on the trigger
  });
  menu.markKeyboard = () => { viaKeys = true; };
  // Tab out of an open menu closes it (popover="auto" only light-dismisses on clicks and Esc)
  document.addEventListener('focusin', e => {
    if (menu.matches(':popover-open') && !menu.contains(e.target) && e.target !== trigger) menu.hidePopover();
  });
  // the menu lives at the end of <body>: hand focus back to the trigger so Tab carries on from the card, not the page end
  group.addEventListener('keydown', e => { if (e.key === 'Tab' && trigger) trigger.focus({ preventScroll:true }); });
  group.addEventListener('pointermove', e => { const b = e.target.closest('button'); if (b && document.activeElement !== b) b.focus({ preventScroll:true }); });
  group.addEventListener('click', e => {
    const b = e.target.closest('button[data-act]'); if (!b) return;
    const t = trigger; menu.hidePopover(); onAct(b.dataset.act, t);
  });
}
// keyboard on a trigger: Enter/Space/ArrowDown open the menu and move into it
function menuTrigger(btn, menu){
  if (!HAS_INVOKERS) btn.setAttribute('popovertarget', menu.id);
  btn.addEventListener('keydown', e => {
    if (e.key === 'Enter' || e.key === ' ') menu.markKeyboard();   // the invoker toggles it natively; toggle moves focus in
    else if (e.key === 'ArrowDown'){
      e.preventDefault(); menu.markKeyboard();
      if (menu.matches(':popover-open')) menuItems(menu)[0]?.focus(); else btn.click();
    }
  });
}

// ---------------------------------------------------------------- engine status
function showEngineState(){
  const el = byId('engineState'), txt = el.querySelector('.txt');
  if (!S.server){ el.dataset.state = 'off'; txt.textContent = 'Engine not connected'; byId('offlineNote').hidden = false; byId('btnFolder').hidden = true; return; }
  el.dataset.state = S.ffmpeg ? 'on' : 'warn';
  txt.textContent = `Engine ${S.version || ''} running` + (S.ffmpeg ? '' : ' · no ffmpeg, video export is off');
  el.title = S.ffmpeg ? 'nekostage.exe is running. Projects save automatically to the projects/ folder.' : 'Put ffmpeg.exe next to nekostage.exe to export MP4.';
}

// ---------------------------------------------------------------- projects screen
const grid = byId('libGrid'), libTools = byId('home').querySelector('.lib-tools');
function renderSkeleton(){ grid.innerHTML = '<div class="pcard skel"><div class="pthumb"></div><div class="pinfo"><span></span><span></span></div></div>'.repeat(3); }

async function refreshList(highlight){
  if (!S.server){ PJ.list = []; PJ.listed = true; renderList(); return; }
  try { PJ.list = await api('project/list'); } catch { PJ.list = []; }
  PJ.listed = true; renderList(highlight);
}

// keep keyboard focus on a card after the grid re-renders (falls back to the nearest card, then the first starter)
function focusCard(name, index){
  const cards = [...grid.children];
  const c = cards.find(x => x.dataset.name === name) || cards[Math.min(index ?? 0, cards.length - 1)];
  (c?.querySelector('.pname a') || byId('home').querySelector('.starter'))?.focus({ preventScroll:true });
}

function renderList(highlight){
  grid.removeAttribute('aria-busy');
  const q = PJ.query.trim().toLowerCase();
  let items = PJ.list.filter(p => !q || p.name.toLowerCase().includes(q));
  if (PJ.sort === 'name') items = items.slice().sort((a, b) => a.name.localeCompare(b.name, 'en', { numeric:true, sensitivity:'base' }));
  byId('libCount').textContent = PJ.list.length ? String(PJ.list.length) : '';
  libTools.hidden = !PJ.list.length;   // nothing to search or sort yet
  grid.replaceChildren(...items.map(projectCard));
  const empty = byId('libEmpty');
  empty.hidden = items.length > 0;
  if (!items.length){
    empty.innerHTML = q
      ? `<p class="e-title">No projects named “<span></span>”</p><p>Try another word, or clear the search.</p>`
      : !S.server
        ? `<p class="e-title">The project list needs nekostage.exe</p><p>Saved projects are in the <b>projects/</b> folder next to nekostage.exe.</p>`
        : `<div class="e-band" aria-hidden="true">${['sora','kai','riku','neko','mira'].map(id => `<img src="assets/band/${id}/head_normal.png" alt="">`).join('')}</div>
           <p class="e-title">No projects yet</p>
           <p>Start with one of the options above, or drop a song file onto this window. Every project saves automatically to the <b>projects/</b> folder.</p>`;
    const sp = empty.querySelector('.e-title span'); if (sp) sp.textContent = PJ.query.trim();
  }
  if (highlight){
    const el = [...grid.children].find(c => c.dataset.name === highlight);
    if (el){ el.classList.add('fresh'); el.scrollIntoView({ block:'nearest', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); setTimeout(() => el.classList.remove('fresh'), 1600); }
  }
}

function projectCard(p){
  const a = document.createElement('article');
  a.className = 'pcard'; a.dataset.name = p.name;
  const vertical = p.aspect === '9:16';
  const thumb = p.thumb ? `api/project/thumb?name=${enc(p.name)}&v=${p.thumb}` : `assets/stage/${STAGE_NAMES[p.stage] ? p.stage : 'festival'}/backdrop.jpg`;
  const mode = p.mode === 'stems' ? 'Stems' : 'One song';
  const bits = [p.tracks ? mode : 'No song yet', STAGE_NAMES[p.stage] || 'Festival'];
  if (p.bpm && p.tracks) bits.push(`${Math.round(p.bpm)} BPM`);
  a.innerHTML = `
    <div class="pthumb${p.thumb ? '' : ' ph'}">
      <img src="${thumb}" alt="" loading="lazy" decoding="async">
      ${vertical ? '<span class="badge fmt">9:16</span>' : ''}
      ${p.dur ? `<span class="badge dur">${fmtTime(p.dur)}</span>` : ''}
    </div>
    <div class="pinfo">
      <h3 class="pname"><a href="#/p/${enc(p.name)}"></a></h3>
      <button type="button" class="pmore icon-btn" aria-haspopup="menu" aria-expanded="false" commandfor="cardMenu" command="toggle-popover">
        <svg class="ic" viewBox="0 0 16 16" width="16" height="16" aria-hidden="true"><circle cx="3.5" cy="8" r=".9"/><circle cx="8" cy="8" r=".9"/><circle cx="12.5" cy="8" r=".9"/></svg>
      </button>
      <p class="pmeta">${bits.join(' · ')}</p>
      <p class="ptime">Edited <time datetime="${new Date(p.modified).toISOString()}">${ago(p.modified)}</time></p>
    </div>`;
  a.querySelector('.pname a').textContent = p.name;
  const more = a.querySelector('.pmore');
  more.setAttribute('aria-label', `Actions for ${p.name}`);
  menuTrigger(more, cardMenu);
  if (!p.readable) a.querySelector('.pmeta').textContent = 'Project file is damaged or unreadable';
  return a;
}

// rename a card in place: the name turns into a text field
function inlineRename(name){
  const c = [...grid.children].find(x => x.dataset.name === name); if (!c) return;
  const h = c.querySelector('.pname');
  const inp = document.createElement('input');
  inp.type = 'text'; inp.value = name; inp.className = 'pname-edit'; inp.maxLength = 80;
  inp.setAttribute('aria-label', `New name for ${name}`);
  h.replaceChildren(inp); inp.focus(); inp.select();
  let done = false;
  const finish = async commit => {
    if (done) return; done = true;
    const n = commit ? await renameProject(name, inp.value) : null;
    await refreshList();
    focusCard(n || name);
  };
  inp.addEventListener('keydown', e => { if (e.key === 'Enter'){ e.preventDefault(); finish(true); } else if (e.key === 'Escape'){ e.preventDefault(); finish(false); } });
  inp.addEventListener('blur', () => finish(true));
}

const cardMenu = byId('cardMenu');
setupMenu(cardMenu, async (act, trigger) => {
  const name = trigger && trigger.closest('.pcard')?.dataset.name; if (!name) return;
  if (act === 'open') goProject(name);
  else if (act === 'rename') inlineRename(name);
  else if (act === 'dup'){
    try { const r = await api('project/duplicate?name=' + enc(name), { method:'POST' }); await refreshList(r.name); focusCard(r.name); toast(`Copy created: “${r.name}”.`, 'ok'); }
    catch (e){ toast('Could not duplicate: ' + e.message, 'error'); }
  }
  else if (act === 'delete'){
    const ok = await confirmBox(`Delete “${name}”?`, 'The project moves to the projects/trash folder, so you can still restore it from there. Song files in the media/ folder are not deleted.', 'Delete project');
    if (!ok){ trigger.focus(); return; }
    const at = [...grid.children].findIndex(x => x.dataset.name === name);
    try {
      await api('project/delete?name=' + enc(name), { method:'POST' });
      if (PJ.loaded === name) PJ.loaded = null;
      await refreshList(); focusCard(null, at); toast(`“${name}” moved to projects/trash.`, 'ok');
    } catch (e){ toast('Could not delete: ' + e.message, 'error'); }
  }
});

byId('libSearch').addEventListener('input', e => { PJ.query = e.target.value; renderList(); });
byId('libSort').value = PJ.sort;
byId('libSort').addEventListener('change', e => { PJ.sort = e.target.value; localStorage.setItem('nk.sort', PJ.sort); renderList(); });
byId('btnFolder').onclick = () => api('open-projects', { method:'POST' }).catch(() => toast('The folder can\'t be opened from here. Look for the projects/ folder next to nekostage.exe.', 'error'));

// starter artwork: a waveform for "one song", one lane per player for "stems"
(function drawStarterArt(){
  const R = rand(11), bars = Array.from({ length:56 }, (_, i) => 0.18 + 0.82 * Math.abs(Math.sin(i * 0.37) * 0.6 + (R() - 0.5) * 0.7));
  byId('home').querySelector('.art-auto .wave').innerHTML =
    `<svg viewBox="0 0 224 60" preserveAspectRatio="none">${bars.map((h, i) => `<rect x="${i * 4}" y="${30 - h * 26}" width="2.4" height="${h * 52}" rx="1.2"/>`).join('')}</svg>`;
  const L = [['riku', '#ffd23f'], ['kai', '#ff8a3d'], ['mira', '#a77bff'], ['sora', '#ff4f6e'], ['neko', '#4fd18b']];
  byId('home').querySelector('.art-stems .lanes').innerHTML = L.map(([id, col], i) => {
    const segs = []; let x = R() * 14;
    while (x < 92){ const w = 10 + R() * 28; segs.push(`<b style="left:${x}%;width:${Math.min(w, 96 - x)}%"></b>`); x += w + 4 + R() * 10; }
    return `<span class="lane" style="--c:${col}"><img src="assets/band/${id}/head_normal.png" alt="">${segs.join('')}</span>`;
  }).join('');
})();

document.querySelectorAll('.starter').forEach(b => b.addEventListener('click', () => openNew(b.dataset.start)));
const homeFiles = byId('homeFiles');
byId('homeDrop').onclick = () => homeFiles.click();
homeFiles.onchange = () => { handleFiles([...homeFiles.files]); homeFiles.value = ''; };

// drag files anywhere on the projects screen
const veil = byId('dropVeil'); let dragDepth = 0;
homeEl.addEventListener('dragenter', e => { if (!e.dataTransfer.types.includes('Files')) return; dragDepth++; veil.hidden = false; });
homeEl.addEventListener('dragleave', () => { if (--dragDepth <= 0){ dragDepth = 0; veil.hidden = true; } });
homeEl.addEventListener('drop', e => { e.preventDefault(); dragDepth = 0; veil.hidden = true; handleFiles([...e.dataTransfer.files]); });

async function handleFiles(files){
  const proj = files.filter(f => /\.json$/i.test(f.name)), audio = files.filter(isAudio);
  for (const f of proj) await importProject(f);
  if (audio.length === 1) openNew('auto', audio);
  else if (audio.length > 1) openNew('stems', audio);
  else if (!proj.length && files.length) toast('That isn\'t a song file. Use MP3, WAV, FLAC, OGG or M4A.', 'error');
}
// a .json saved by NEKOSTAGE (e.g. from another computer) becomes a project here
async function importProject(f){
  try {
    const p = JSON.parse(await f.text());
    if (p.app !== 'NEKOSTAGE' || !p.timeline) throw new Error('not a NEKOSTAGE project file');
    if (!S.server) throw new Error('needs nekostage.exe to be running');
    const name = freeName(p.name || fileStem(f)); p.name = name;
    await api('project/save?create=1&name=' + enc(name), { method:'POST', body:JSON.stringify(p) });
    await refreshList(name);
    toast(`Project “${name}” imported.`, 'ok');
  } catch (e){ toast(`Could not import ${f.name}: ${e.message}`, 'error'); }
}

// ---------------------------------------------------------------- new project dialog
const newDlg = byId('newDlg'), newForm = byId('newForm');
const ND = { mix:null, stems:[], nameTouched:false };
const radio = (n, v) => { const el = newForm.querySelector(`input[name="${n}"][value="${v}"]`); if (el) el.checked = true; };
const radioVal = n => newForm.querySelector(`input[name="${n}"]:checked`)?.value;

// which player a stem file belongs to, from its name
function slotOf(name){
  const n = name.toLowerCase();
  if (/vox|vocal|vokal|voice|sing|lyric|acapella|a.capella/.test(n)) return 'vocal';
  if (/drum|kick|snare|hihat|hi-hat|perc|beat|kit/.test(n)) return 'drums';
  if (/bass/.test(n)) return 'bass';
  if (/guitar|gitar|gtr|riff/.test(n)) return 'guitar';
  if (/key|piano|synth|pad|organ|rhodes|chord/.test(n)) return 'keys';
  return '';
}
function suggestName(){
  const start = radioVal('start');
  if (start === 'demo') return freeName('Demo band');
  if (start === 'auto' && ND.mix) return freeName(fileStem(ND.mix));
  if (start === 'stems' && ND.stems.length){
    // shared start of the file names, e.g. "MySong drums.wav" + "MySong bass.wav" -> "MySong"
    const names = ND.stems.map(s => fileStem(s.file));
    let pre = names[0]; for (const n of names) while (pre && !n.toLowerCase().startsWith(pre.toLowerCase())) pre = pre.slice(0, -1);
    pre = pre.replace(/[\s._-]+$/, '');
    if (pre.length >= 3) return freeName(pre);
  }
  return freeName(start === 'stems' ? 'New stems' : 'New song');
}
function syncNewForm(){
  const start = radioVal('start');
  newForm.querySelectorAll('[data-for]').forEach(el => el.hidden = el.dataset.for !== start);
  if (!ND.nameTouched) byId('npName').value = suggestName();
  byId('npMixName').textContent = ND.mix ? `${ND.mix.name} · ${(ND.mix.size / 1048576).toFixed(1)} MB` : 'You can add it later from the Audio panel.';
  byId('npMixName').classList.toggle('set', !!ND.mix);
  byId('npMixClear').hidden = !ND.mix;
  byId('npPickMix').textContent = ND.mix ? 'Change…' : 'Choose song…';
  renderStemMap();
  byId('npErr').textContent = '';
}
function renderStemMap(){
  const ul = byId('npStemList');
  ul.replaceChildren(...ND.stems.map((s, i) => {
    const li = document.createElement('li');
    li.className = s.slot ? '' : 'unset';
    li.innerHTML = `<select aria-label="Player for ${s.file.name.replace(/"/g, '')}"><option value="">Skip this file</option>${Object.entries(SLOT_LABEL).map(([k, v]) => `<option value="${k}">${v}</option>`).join('')}</select>
      <span class="fname"></span>
      <button type="button" class="icon-btn" aria-label="Remove ${s.file.name.replace(/"/g, '')}"><svg class="ic" viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><path d="M4 4l8 8M12 4l-8 8"/></svg></button>`;
    li.querySelector('.fname').textContent = s.file.name;
    const sel = li.querySelector('select'); sel.value = s.slot;
    sel.onchange = () => {
      // one file per player: whoever had this player before is skipped
      ND.stems.forEach((o, j) => { if (j !== i && sel.value && o.slot === sel.value) o.slot = ''; });
      s.slot = sel.value; renderStemMap();
    };
    li.querySelector('button').onclick = () => { ND.stems.splice(i, 1); syncNewForm(); };
    return li;
  }));
  const miss = ND.stems.filter(s => !s.slot).length;
  byId('npStemHint').textContent = !ND.stems.length ? 'Pick several at once. Players are matched by file name.'
    : miss ? `${miss} ${miss === 1 ? 'file isn\'t' : 'files aren\'t'} matched yet. Pick a player, or leave it skipped.` : 'Every file is matched to a player.';
}
function addStems(files){
  for (const f of files.filter(isAudio)){
    const want = slotOf(f.name), used = ND.stems.some(s => s.slot === want);
    ND.stems.push({ file:f, slot: want && !used ? want : '' });
  }
  ND.stems = ND.stems.slice(0, 12);
}
function openNew(start = 'auto', files = []){
  if (newDlg.open) return;
  if (S.server && !PJ.listed) refreshList();   // to suggest a name nobody uses yet
  newForm.reset();
  ND.mix = null; ND.stems = []; ND.nameTouched = false;
  radio('start', start);
  radio('stage', localStorage.getItem('nk.stage') || 'festival');
  radio('aspect', localStorage.getItem('nk.aspect') || '16:9');
  if (start === 'auto' && files.length) ND.mix = files[0];
  if (start === 'stems' && files.length) addStems(files);
  syncNewForm();
  byId('npCreate').disabled = false; byId('npCreate').textContent = 'Create project';
  newDlg.showModal();
  const nm = byId('npName');
  if (files.length) byId('npCreate').focus(); else { nm.focus(); nm.select(); }
}
newForm.addEventListener('change', e => { if (e.target.name === 'start') syncNewForm(); });
byId('npName').addEventListener('input', () => { ND.nameTouched = true; byId('npErr').textContent = ''; });
byId('npPickMix').onclick = () => byId('npMixFile').click();
byId('npMixFile').onchange = e => { if (e.target.files[0]) ND.mix = e.target.files[0]; e.target.value = ''; syncNewForm(); };
byId('npMixClear').onclick = () => { ND.mix = null; syncNewForm(); byId('npPickMix').focus(); };
byId('npPickStems').onclick = () => byId('npStemFiles').click();
byId('npStemFiles').onchange = e => { addStems([...e.target.files]); e.target.value = ''; syncNewForm(); };
newDlg.querySelectorAll('[data-close]').forEach(b => b.onclick = () => newDlg.close());
newDlg.addEventListener('dragover', e => e.preventDefault());
newDlg.addEventListener('drop', e => {
  e.preventDefault(); e.stopPropagation();
  const files = [...e.dataTransfer.files].filter(isAudio); if (!files.length) return;
  if (radioVal('start') === 'demo') radio('start', files.length > 1 ? 'stems' : 'auto');
  if (radioVal('start') === 'auto' && files.length === 1) ND.mix = files[0];
  else { radio('start', 'stems'); addStems(files); }
  syncNewForm();
});

function blankProject(mode){
  return {
    app:'NEKOSTAGE', version:1, mode, tracks:{}, preview:{}, timeline:demoTL(),
    outfits:Object.fromEntries(MEMBERS.map(m => [m.id, m.outfits[0]])),
    styles:Object.fromEntries(MEMBERS.map(m => [m.id, m.styles[0]])),
    faces:Object.fromEntries(MEMBERS.map(m => [m.id, 'default'])),
    fx:{ beams:true, strobe:true, smoke:true, confetti:true, led:true },
    camera:{ mode:'auto', shot:'wide', target:'neko', trans:'cut', shake:0.3 },
  };
}
async function buildProject(start, name, stage, aspect){
  let p;
  if (start === 'demo'){
    const r = await fetch('templates/template_band.json');
    if (!r.ok) throw new Error('demo template not found (web/templates/template_band.json)');
    p = await r.json();
  } else p = blankProject(start);
  const before = p.stage || 'festival';
  Object.assign(p, { name, stage, aspect });
  // a different stage brings its own crowd and light colours, like picking it in the editor
  if (start !== 'demo' || stage !== before){ p.crowd = Object.assign({ density:60, energy:1, props:'mix' }, p.crowd, { preset:STAGES[stage].crowd }); p.palette = STAGES[stage].palette; }
  return p;
}

newForm.addEventListener('submit', async e => {
  e.preventDefault();
  const err = byId('npErr'), btn = byId('npCreate'), nm = byId('npName');
  const name = cleanName(nm.value);
  if (!name){ err.textContent = 'Enter a project name first (letters or numbers).'; nm.focus(); return; }
  if (taken(name)){ err.textContent = `“${name}” is already used by another project. Try another name.`; nm.focus(); nm.select(); return; }
  const start = radioVal('start'), stage = radioVal('stage') || 'festival', aspect = radioVal('aspect') || '16:9';
  localStorage.setItem('nk.stage', stage); localStorage.setItem('nk.aspect', aspect);
  btn.disabled = true; btn.textContent = 'Creating…';
  try {
    const p = await buildProject(start, name, stage, aspect);
    if (S.server) await api('project/save?create=1&name=' + enc(name), { method:'POST', body:JSON.stringify(p) });
    const files = start === 'auto' && ND.mix ? [['mix', ND.mix]]
      : start === 'stems' ? ND.stems.filter(s => s.slot).map(s => [s.slot, s.file]) : [];
    newDlg.close();
    PJ.list.unshift({ name, modified:Date.now(), stage, aspect, mode:start === 'stems' ? 'stems' : 'auto', readable:true });
    PJ.pending = { name, p, files };
    goProject(name);
  } catch (ex){
    err.textContent = /exists/.test(ex.message) ? `“${name}” is already used by another project. Try another name.` : 'Could not create the project: ' + ex.message;
  } finally { btn.disabled = false; btn.textContent = 'Create project'; }
});

// audio picked in the dialog: upload and analyse one file at a time (each one refills the timeline)
async function loadPicked(files){
  if (!files.length) return;
  toast(files.length > 1 ? `Adding ${files.length} stems. The timeline fills in once the beats are detected.` : 'Analysing the song. The timeline fills in shortly.');
  for (const [slot, f] of files){
    const label = slot === 'mix' ? byId('mixName') : document.querySelector(`.stem[data-slot="${slot}"] .sname`);
    await loadTrack(slot, f, label);
  }
}

// ---------------------------------------------------------------- open / close the editor
function showHome(){
  if (S.playing) togglePlay(false);
  const from = S.home ? null : PJ.loaded;   // coming back from the editor: land on that project's card
  S.home = true;
  homeEl.classList.add('open'); homeEl.inert = false;
  EDITOR.forEach(el => el.inert = true);
  document.title = 'NEKOSTAGE';
  refreshList().then(() => { if (from && S.home) focusCard(from); });
}
function showEditor(){
  S.home = false;
  homeEl.classList.remove('open'); homeEl.inert = true;
  EDITOR.forEach(el => el.inert = false);
  document.title = `${S.project} · NEKOSTAGE`;
  resize();
}

async function openProject(name){
  const pend = PJ.pending && PJ.pending.name === name ? PJ.pending : null;
  PJ.pending = null;
  if (PJ.loaded === name && !pend){ showEditor(); return; }
  await flush();
  let p = pend && pend.p;
  if (!p){
    if (!S.server){ toast('Opening a project needs nekostage.exe to be running.', 'error'); history.replaceState(null, '', '#/'); showHome(); return; }
    try { p = await api('project/load?name=' + enc(name)); }
    catch { toast(`Project “${name}” wasn't found. It may have been renamed or deleted.`, 'error'); history.replaceState(null, '', '#/'); showHome(); return; }
  }
  PJ.applying = true; PJ.loaded = name; S.project = name;
  nameIn.value = name;
  showEditor();
  try { await applyProject(p); } finally { PJ.applying = false; }
  S.project = name;              // the file name is the project's name, whatever is stored inside
  PJ.sig = PJ.seen = JSON.stringify(projectState()); PJ.dirty = false;
  setSave(S.server ? 'saved' : 'offline');
  if (pend) await loadPicked(pend.files);
  setTimeout(() => { if (PJ.loaded === name && !S.home) saveThumb(name, true); }, 2500);
}

async function closeEditor(){
  if (!PJ.loaded) return;
  await flush();
  if (S.server && !S.home) await saveThumb(PJ.loaded, true);
}

// ---------------------------------------------------------------- saving
const SAVE_TXT = { saved:'Saved', dirty:'Unsaved changes', saving:'Saving…', error:'Save failed', offline:'Not saved' };
const SAVE_TIP = {
  saved:'All changes are saved in the projects/ folder. Every change saves automatically.',
  dirty:'New changes will save automatically in a moment. Click to save now.',
  saving:'Saving…',
  error:'Saving failed. Click to try again.',
  offline:'nekostage.exe isn\'t connected, so changes can\'t be saved.',
};
function setSave(st){
  saveBtn.dataset.state = st;
  saveBtn.querySelector('.txt').textContent = SAVE_TXT[st];
  saveBtn.title = SAVE_TIP[st];
  saveBtn.setAttribute('aria-label', `${SAVE_TXT[st]}. ${SAVE_TIP[st]}`);
}

async function saveNow(){
  clearTimeout(PJ.timer);
  if (!PJ.loaded || PJ.applying) return false;
  if (!S.server){ setSave('offline'); return false; }
  if (PJ.saving){ PJ.again = true; return PJ.saving; }
  const name = PJ.loaded, body = JSON.stringify(projectState());
  setSave('saving');
  PJ.saving = (async () => {
    try {
      await api('project/save?name=' + enc(name), { method:'POST', body });
      if (PJ.loaded === name){ PJ.sig = body; PJ.dirty = JSON.stringify(projectState()) !== body; setSave(PJ.dirty ? 'dirty' : 'saved'); }
      saveThumb(name);
      return true;
    } catch (e){
      if (PJ.loaded === name){ setSave('error'); toast('The project could not be saved: ' + e.message + '. Trying again automatically.', 'error'); PJ.timer = setTimeout(saveNow, 8000); }
      return false;
    } finally {
      PJ.saving = null;
      if (PJ.again){ PJ.again = false; if (PJ.dirty) saveNow(); }
    }
  })();
  return PJ.saving;
}
async function flush(){
  clearTimeout(PJ.timer);
  if (PJ.saving) await PJ.saving;
  if (PJ.loaded && S.server && !PJ.applying && JSON.stringify(projectState()) !== PJ.sig) await saveNow();
}

// autosave: look for changes every second, save once things have been quiet for 1.5 s
setInterval(() => {
  if (S.home || !PJ.loaded || PJ.applying || EXP.running) return;
  const s = JSON.stringify(projectState());
  if (s === PJ.sig){ if (PJ.dirty && !PJ.saving){ PJ.dirty = false; clearTimeout(PJ.timer); setSave('saved'); } PJ.seen = s; return; }
  if (!S.server){ PJ.dirty = true; setSave('offline'); return; }
  if (!PJ.dirty){ PJ.dirty = true; setSave('dirty'); }
  if (s !== PJ.seen){ PJ.seen = s; clearTimeout(PJ.timer); PJ.timer = setTimeout(saveNow, 1500); }
}, 1000);

// the stage as it looks now, as a 480x270 JPEG for the projects screen
function captureThumb(){
  const src = renderer.domElement, sw = src.width, sh = src.height;
  if (!sw || !sh) return Promise.resolve(null);
  renderer.render(scene, camera);   // copy the frame out before the browser clears the WebGL buffer
  const W = 480, H = 270, c = document.createElement('canvas'); c.width = W; c.height = H;
  const x = c.getContext('2d');
  const cover = () => { const k = Math.max(W / sw, H / sh), w = sw * k, h = sh * k; x.drawImage(src, (W - w) / 2, (H - h) / 2, w, h); };
  if (sw / sh < 1.2){
    x.filter = 'blur(14px) brightness(0.45)'; cover(); x.filter = 'none';
    const w = H * sw / sh; x.drawImage(src, (W - w) / 2, 0, w, H);
  } else cover();
  return new Promise(r => c.toBlob(r, 'image/jpeg', 0.82));
}
async function saveThumb(name, force){
  if (!S.server || EXP.running || !name) return;
  if (!force && performance.now() - PJ.thumbAt < 20000) return;
  PJ.thumbAt = performance.now();
  const blob = await captureThumb(); if (!blob) return;
  await api('project/thumb?name=' + enc(name), { method:'POST', body:blob }).catch(() => {});
}

// rename on disk; returns the new name, or null when it did not happen
async function renameProject(from, raw){
  const to = cleanName(raw);
  if (!to){ if (raw.trim()) toast('Project names can only use letters, numbers, spaces and . - _ ( )', 'error'); return null; }
  if (to === from) return from;
  if (!S.server){
    if (PJ.loaded === from){ PJ.loaded = S.project = nameIn.value = to; }
    return to;
  }
  const open = PJ.loaded === from;
  if (open){ await flush(); PJ.applying = true; }   // no autosave to the old file name while it moves
  try {
    const r = await api(`project/rename?name=${enc(from)}&to=${enc(to)}`, { method:'POST' });
    if (open){
      PJ.loaded = S.project = nameIn.value = r.name;
      PJ.sig = PJ.seen = JSON.stringify(projectState());
      if (!S.home){ history.replaceState(null, '', '#/p/' + enc(r.name)); document.title = `${r.name} · NEKOSTAGE`; }
    }
    return r.name;
  } catch (e){
    toast(/exists/.test(e.message) ? `“${to}” is already used by another project.` : 'Could not rename: ' + e.message, 'error');
    return null;
  } finally { if (open) PJ.applying = false; }
}

// ---------------------------------------------------------------- editor header
nameIn.addEventListener('keydown', e => {
  if (e.key === 'Enter'){ e.preventDefault(); nameIn.blur(); }
  else if (e.key === 'Escape'){ e.preventDefault(); nameIn.value = S.project; nameIn.blur(); }
});
nameIn.addEventListener('blur', async () => {
  if (!PJ.loaded || nameIn.value === S.project) return;
  const n = await renameProject(PJ.loaded, nameIn.value);
  nameIn.value = n || S.project;
});
saveBtn.onclick = () => { if (!S.server) toast(SAVE_TIP.offline, 'error'); else saveNow(); };
byId('btnHome').onclick = () => goHome();

const projMenu = byId('projMenu');
setupMenu(projMenu, async act => {
  if (act === 'save'){ if (!S.server) toast(SAVE_TIP.offline, 'error'); else if (await saveNow()) toast('Project saved.', 'ok', { ms:2500 }); }
  else if (act === 'rename'){ nameIn.focus(); nameIn.select(); }
  else if (act === 'saveas'){
    if (!S.server) return toast(SAVE_TIP.offline, 'error');
    await flush();
    try {
      const r = await api('project/duplicate?name=' + enc(PJ.loaded), { method:'POST' });
      PJ.loaded = S.project = r.name; nameIn.value = r.name;
      PJ.sig = PJ.seen = JSON.stringify(projectState()); setSave('saved');
      history.replaceState(null, '', '#/p/' + enc(r.name)); document.title = `${r.name} · NEKOSTAGE`;
      toast(`Now editing the copy “${r.name}”. The original is unchanged.`, 'ok');
      nameIn.focus(); nameIn.select();
    } catch (e){ toast('Could not make a copy: ' + e.message, 'error'); }
  }
  else if (act === 'new'){ await flush(); openNew('auto'); }
  else if (act === 'home') goHome();
  else if (act === 'folder') api('open-projects', { method:'POST' }).catch(() => {});
});
menuTrigger(byId('projMenuBtn'), projMenu);

addEventListener('keydown', e => {
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's'){
    e.preventDefault();
    if (S.home) return;
    if (!S.server) toast(SAVE_TIP.offline, 'error'); else saveNow();
  }
});
addEventListener('beforeunload', e => {
  if (PJ.loaded && S.server && (PJ.saving || JSON.stringify(projectState()) !== PJ.sig)){ saveNow(); e.preventDefault(); }
});

// ---------------------------------------------------------------- routing
const hashName = () => { const m = location.hash.match(/^#\/p\/(.+)$/); return m ? decodeURIComponent(m[1]) : null; };
function goHome(){ if (hashName() !== null) location.hash = '#/'; else route(); }
function goProject(name){ const h = '#/p/' + enc(name); if (location.hash !== h) location.hash = h; else route(); }
let routing = Promise.resolve();
function route(){
  routing = routing.then(async () => {
    const name = hashName();
    if (name) await openProject(name);
    else { await closeEditor(); showHome(); }
  }).catch(e => { console.error(e); toast('Something went wrong: ' + e.message, 'error'); });
  return routing;
}
addEventListener('hashchange', route);

// ---------------------------------------------------------------- start
EDITOR.forEach(el => el.inert = true);
renderSkeleton();
S.ready.then(() => { showEngineState(); route(); });
