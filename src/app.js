{
const C = window.Core;
const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = v => String(v == null ? '' : v).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const LS = 'rm-horarios-v1';
const SEED = JSON.parse($('#seed').textContent);
const LOCK = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" aria-label="Bloqueado"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></svg>';
const uid = () => 'd' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const hoy = () => { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };

function estadoInicial() { const s = { config: C.configBase(), cursos: SEED.map(c => Object.assign({}, c)), docentes: [], asig: {} }; s.asig = C.programar(s).asig; return s; }
function valido(s) { return s && s.config && Array.isArray(s.cursos) && Array.isArray(s.docentes) && s.asig && typeof s.asig === 'object'; }
function leerLocal() { try { const t = localStorage.getItem(LS); if (t) { const s = JSON.parse(t); if (valido(s)) return s; } } catch (e) { } return null; }
let st = leerLocal() || estadoInicial();
const view = { tab: 'tablero', modo: 'grupo', grupo: '', docente: '', fEsp: '', fAnio: '', fTxt: '', dSel: '', dTxt: '' };
let S = [], SM = {}, CF = [], BAD = new Set(), GRUPOS = [];
const hist = [];

const B = id => st.config.bloques.find(b => b.id === id);
const etqSlot = slot => { const [d, b] = String(slot).split('|'); const x = B(b); return C.DIAS[d] + ' ' + (x ? x.ini + '–' + x.fin : ''); };
const diasOn = () => C.DIAS.map((n, i) => ({ n, i })).filter(x => st.config.dias[x.i]);
const bloquesOn = () => st.config.bloques.filter(b => b.on);
const kind = s => s.tipo === 'GENERAL' ? 'gen' : (s.practica ? 'rot' : 'teo');
const docN = id => (st.docentes.find(d => d.id === id) || {}).nombre || '';
const aMin = t => { const [h, m] = String(t || '0:0').split(':').map(Number); return (h || 0) * 60 + (m || 0); };
const durSlot = slot => { const b = B(String(slot).split('|')[1]); return b ? Math.max(0, (aMin(b.fin) - aMin(b.ini)) / 60) : 0; };
const horasDe = L => L.reduce((t, s) => t + (st.asig[s.sid] ? durSlot(st.asig[s.sid].slot) : 0), 0);
const grupoTxt = s => s.grupos.length > 1 ? 'Sesión conjunta · ' + s.grupos.length + ' grupos' : s.grupos[0];

function recompute() {
  S = C.sesiones(st); SM = Object.fromEntries(S.map(s => [s.sid, s])); CF = C.conflictos(st);
  BAD = new Set(CF.filter(c => c.grave && c.tipo !== 'Sin horario').flatMap(c => c.sids));
  const g = new Map(); st.cursos.forEach(c => { const k = C.grupoKey(c); if (!g.has(k)) g.set(k, { k, esp: c.esp, anio: c.anio }); });
  GRUPOS = [...g.values()].sort((a, b) => a.esp.localeCompare(b.esp, 'es') || a.anio - b.anio);
  if (!GRUPOS.some(x => x.k === view.grupo)) view.grupo = GRUPOS[0] ? GRUPOS[0].k : '';
  if (!st.docentes.some(d => d.id === view.docente)) view.docente = st.docentes[0] ? st.docentes[0].id : '';
}
const hooks = {};
function cambio(fn, msg) { if (hooks.puedeEditar && !hooks.puedeEditar()) { toast(hooks.motivoLectura ? hooks.motivoLectura() : 'Solo lectura', true); render(); return; } hist.push(JSON.stringify(st)); if (hist.length > 40) hist.shift(); fn(); guardar(); render(); if (msg) toast(msg); }
function deshacer() { if (hooks.puedeEditar && !hooks.puedeEditar()) return; if (!hist.length) { toast('No hay cambios para deshacer'); return; } st = JSON.parse(hist.pop()); guardar(); render(); toast('Cambio deshecho'); }

/* ---------- guardado ---------- */
let db = null, dl = null, ultimo = {}, tG = null, escribiendo = false, otraVez = false, soloLectura = false;
const PARTES = ['config', 'cursos', 'docentes', 'asig'];
function setEstado(t, c) { const e = $('#save'); e.textContent = t; e.className = 'save' + (c ? ' ' + c : ''); }
function guardar() {
  if (hooks.guardar) { hooks.guardar(st); return; }
  try { localStorage.setItem(LS, JSON.stringify(st)); } catch (e) { }
  if (db && !soloLectura) { setEstado('Guardando…'); clearTimeout(tG); tG = setTimeout(subir, 1200); }
  else setEstado(soloLectura ? 'Solo lectura: cambios en este navegador' : 'Guardado en este navegador', soloLectura ? 'warn' : '');
}
async function subir() {
  if (escribiendo) { otraVez = true; return; }
  escribiendo = true;
  try {
    for (const p of PARTES) { const j = JSON.stringify(st[p]); if (ultimo[p] !== j) { await db.doc('proyecto/' + p).set({ v: j, at: new Date().toISOString() }); ultimo[p] = j; } }
    setEstado('Guardado en la nube', 'ok');
  } catch (e) {
    if (e && e.code === 'invalid_argument') { soloLectura = true; setEstado('Solo lectura: cambios en este navegador', 'warn'); }
    else if (e && e.code === 'quota_exceeded') setEstado('Espacio en la nube lleno; guardado en este navegador', 'warn');
    else setEstado('Sin conexión a la nube; guardado en este navegador', 'warn');
  }
  escribiendo = false; if (otraVez) { otraVez = false; subir(); }
}
async function conectar() {
  if (!window.claude || !claude.use) return;
  claude.use('downloads').then(x => { dl = x; }).catch(() => { });
  let d; try { d = await claude.use('db'); } catch (e) { d = null; }
  if (!d) return;
  setEstado('Conectando con la nube…');
  const timer = new Promise(r => setTimeout(() => r('timeout'), 10000));
  try {
    const res = await Promise.race([Promise.all(PARTES.map(p => d.doc('proyecto/' + p).get())), timer]);
    if (res === 'timeout') { setEstado('No se pudo llegar a la nube; guardado en este navegador', 'warn'); return; }
    db = d;
    const nube = {}; let hay = false;
    res.forEach((sn, i) => { if (sn.exists) { const v = sn.data().v; try { nube[PARTES[i]] = JSON.parse(v); ultimo[PARTES[i]] = v; hay = true; } catch (e) { } } });
    if (hay && !hist.length) {
      const nuevo = Object.assign({}, st, nube);
      if (valido(nuevo)) { st = nuevo; try { localStorage.setItem(LS, JSON.stringify(st)); } catch (e) { } render(); }
      setEstado('Guardado en la nube', 'ok');
    } else if (hist.length) subir();
    else setEstado('Listo · se guardará en la nube al editar', 'ok');
  } catch (e) { setEstado('Guardado en este navegador', 'warn'); }
}

/* ---------- utilidades UI ---------- */
let tT = null;
function toast(t, err) { const e = $('#toast'); e.textContent = t; e.className = 'on' + (err ? ' err' : ''); clearTimeout(tT); tT = setTimeout(() => e.className = '', 3800); }
const dlg = $('#dlg');
function abrir(html, ancho) { dlg.style.maxWidth = ancho || ''; $('#dlgIn').innerHTML = html; try { dlg.showModal(); } catch (e) { dlg.setAttribute('open', ''); } }
function cerrar() { try { dlg.close(); } catch (e) { dlg.removeAttribute('open'); } }
function confirmar(titulo, texto, ok, okTxt) {
  abrir(`<h3>${esc(titulo)}</h3><p class="muted">${esc(texto)}</p><div class="fx"><button class="btn" data-x>Cancelar</button><button class="btn pri" id="cOk">${esc(okTxt || 'Continuar')}</button></div>`);
  $('#cOk').onclick = () => { cerrar(); ok(); };
}
dlg.addEventListener('click', e => { if (e.target === dlg || e.target.closest('[data-x]')) cerrar(); });

/* problemas de colocar una sesión en un bloque con un docente */
function problemas(s, slot, doc) {
  const out = []; if (!slot) return out;
  for (const o of S) {
    if (o.sid === s.sid) continue; const a = st.asig[o.sid]; if (!a || a.slot !== slot) continue;
    const comun = o.grupos.filter(g => s.grupos.includes(g));
    if (comun.length) out.push('Cruce con ' + o.nombre + ' (' + (comun.length > 2 ? comun.length + ' grupos' : comun.join(', ')) + ')');
    if (doc && a.doc === doc) out.push(docN(doc) + ' ya dicta ' + o.nombre + ' (' + grupoTxt(o) + ')');
  }
  const D = st.docentes.find(d => d.id === doc);
  if (D) {
    if ((D.nodisp || []).includes(slot)) out.push(D.nombre + ' no está disponible en ese horario');
    if (D.max) { const n = S.filter(o => o.sid !== s.sid && st.asig[o.sid] && st.asig[o.sid].doc === doc).length; if (n + 1 > D.max) out.push(D.nombre + ' superaría su máximo de ' + D.max + ' bloques'); }
  }
  if (!C.slots(st.config).includes(slot)) out.push('Ese día o bloque está desactivado en Configuración');
  return out;
}

/* ---------- encabezado ---------- */
function renderTop() {
  $('#per').textContent = st.config.institucion + ' · Periodo ' + st.config.periodo + ' · ' + GRUPOS.length + ' grupos en ' + new Set(GRUPOS.map(g => g.esp)).size + ' especialidades';
  const prog = S.filter(s => st.asig[s.sid]).length;
  const cr = CF.filter(c => c.grave && c.tipo !== 'Sin horario').length;
  const sd = CF.filter(c => c.tipo === 'Sin docente').length;
  $('#kpis').innerHTML = `
    <div class="kpi ${prog === S.length ? 'good' : ''}"><b>${prog} / ${S.length}</b><span>sesiones semanales programadas</span></div>
    <div class="kpi ${cr ? 'alert' : 'good'}"><b>${cr}</b><span>cruces de horario</span></div>
    <div class="kpi"><b>${sd}</b><span>sesiones sin docente</span></div>
    <div class="kpi"><b>${st.docentes.length}</b><span>docentes registrados</span></div>`;
  $$('.tab').forEach(t => t.setAttribute('aria-selected', t.dataset.t === view.tab));
}

/* ---------- tablero ---------- */
function renderTablero() {
  if (!st.cursos.length) {
    $('#main').innerHTML = `<div class="empty" style="text-align:left;max-width:680px"><h2 style="font-size:24px;color:var(--ink);margin-bottom:10px">Empieza importando tu plan de estudios</h2><p>Sube el plan en Excel, PDF, Word o CSV. El sistema reconoce cada especialidad, sus años, los cursos y sus horas, y arma el horario automáticamente.</p><div class="acts" style="margin-top:14px"><button class="btn pri" id="tImp">Importar plan de estudios</button><button class="btn" id="tEj">Usar el plan de ejemplo</button></div></div>`;
    $('#tImp').onclick = () => $('#fPlan').click();
    $('#tEj').onclick = () => cambio(() => { const e = estadoInicial(); st.cursos = e.cursos; st.asig = C.programar(st).asig; }, 'Plan de ejemplo cargado');
    return;
  }
  const ds = diasOn(), bs = bloquesOn();
  const ocup = {}; S.forEach(s => { const a = st.asig[s.sid]; if (a) s.grupos.forEach(g => { (ocup[g + '@' + a.slot] = ocup[g + '@' + a.slot] || []).push(s); }); });
  let h = '<tr><th></th>' + ds.map(d => `<th colspan="${bs.length}">${d.n.slice(0, 3)}</th>`).join('') + '</tr>';
  h += '<tr><th></th>' + ds.map(() => bs.map(b => `<th>${esc(b.ini.slice(0, 2).replace(/^0/, ''))}</th>`).join('')).join('') + '</tr>';
  let esp = '';
  for (const g of GRUPOS) {
    const nueva = g.esp !== esp; esp = g.esp;
    h += `<tr class="${nueva ? 'esp' : ''}" data-g="${esc(g.k)}"><th class="g" title="${esc(g.k)}">${nueva ? esc(g.esp) : ''}<small>Año ${g.anio}</small></th>`;
    for (const d of ds) for (const b of bs) {
      const sl = d.i + '|' + b.id, L = ocup[g.k + '@' + sl] || [];
      const cl = L.length > 1 ? 'x' : L.length ? 'f k-' + kind(L[0]) : '';
      h += `<td class="${cl}" title="${esc(g.k + ' · ' + etqSlot(sl) + (L.length ? ' · ' + L.map(s => s.nombre).join(' / ') : ' · libre'))}"></td>`;
    }
    h += '</tr>';
  }
  const graves = CF.filter(c => c.grave), leves = CF.filter(c => !c.grave);
  const lista = graves.concat(leves).slice(0, 40);
  $('#main').innerHTML = `
  <div class="dash">
    <section>
      <div class="sec-h"><h2>La semana completa del programa</h2><span class="note">Cada fila es un grupo; toca una para abrir su horario.</span></div>
      <div class="legend" style="margin-bottom:10px"><span><i style="background:var(--teal)"></i>Rotación / práctica</span><span><i style="background:var(--ocre)"></i>Curso teórico</span><span><i style="background:var(--gen)"></i>Curso general conjunto</span><span><i style="background:var(--red)"></i>Cruce</span><span><i style="background:var(--pan);outline:1px solid var(--line)"></i>Libre</span></div>
      <div class="scroll"><table class="mx" id="mx">${h}</table></div>
    </section>
    <section>
      <div class="sec-h"><h2>Por resolver</h2><span class="note">${graves.length} graves · ${leves.length} avisos</span></div>
      ${lista.length ? `<ul class="cf">${lista.map((c, i) => `<li><div><div class="t ${c.grave ? 'g' : 'l'}">${esc(c.tipo)}</div>${esc(c.detalle)}</div><button class="btn sm" data-ver="${i}">Ver</button></li>`).join('')}</ul>${CF.length > 40 ? `<p class="note">Y ${CF.length - 40} más en el reporte de conflictos.</p>` : ''}`
      : '<div class="empty">Sin cruces ni pendientes. El horario está listo para exportar.</div>'}
      ${!st.docentes.length ? `<div class="empty" style="margin-top:14px;text-align:left">Aún no hay docentes. Regístralos en <b>Docentes</b> (o impórtalos desde Excel) y vuelve a generar: el sistema los asignará sin que nadie quede en dos lugares a la vez.</div>` : ''}
    </section>
  </div>`;
  $('#mx').onclick = e => { const tr = e.target.closest('tr[data-g]'); if (tr) { view.modo = 'grupo'; view.grupo = tr.dataset.g; ir('horarios'); } };
  $$('[data-ver]').forEach(b => b.onclick = () => { const c = lista[+b.dataset.ver]; const s = SM[c.sids[0]]; if (!s) return; if (c.tipo === 'Cruce de docente' || c.tipo === 'Exceso de carga' || c.tipo === 'Docente no disponible') { view.modo = 'docente'; view.docente = (st.asig[s.sid] || {}).doc || view.docente; } else { view.modo = 'grupo'; view.grupo = s.grupos[0]; } ir('horarios'); });
}

/* ---------- horarios ---------- */
function sesVista() { return view.modo === 'grupo' ? S.filter(s => s.grupos.includes(view.grupo)) : S.filter(s => (st.asig[s.sid] || {}).doc === view.docente); }
function chip(s) {
  const a = st.asig[s.sid] || {};
  const sub = view.modo === 'docente' ? grupoTxt(s) : (a.doc ? docN(a.doc) : 'Sin docente');
  return `<button class="chip k-${kind(s)}${BAD.has(s.sid) ? ' bad' : ''}${!a.doc ? ' nodoc' : ''}" draggable="true" data-sid="${esc(s.sid)}"><b>${esc(s.nombre)}</b><span>${esc(s.codigo)}${s.n > 1 ? ' · sesión ' + (s.idx + 1) + ' de ' + s.n : ''}${s.sede ? ' · ' + esc(s.sede) : ''}</span><span class="sub">${esc(sub)}</span>${a.lock ? LOCK : ''}</button>`;
}
function renderHorarios() {
  const ds = diasOn(), bs = bloquesOn(), L = sesVista();
  const opts = view.modo === 'grupo'
    ? GRUPOS.map(g => `<option value="${esc(g.k)}"${g.k === view.grupo ? ' selected' : ''}>${esc(g.k)}</option>`).join('')
    : st.docentes.map(d => `<option value="${esc(d.id)}"${d.id === view.docente ? ' selected' : ''}>${esc(d.nombre)}</option>`).join('');
  let body = '';
  if (view.modo === 'docente' && !st.docentes.length) body = '<div class="empty">No hay docentes registrados. Agrégalos en la pestaña Docentes.</div>';
  else {
    let g = `<table class="grid"><thead><tr><th>Bloque</th>${ds.map(d => `<th>${d.n}</th>`).join('')}</tr></thead><tbody>`;
    for (const b of bs) {
      g += `<tr><td class="h">${esc(b.ini)}<small>a ${esc(b.fin)}</small></td>`;
      for (const d of ds) { const sl = d.i + '|' + b.id; g += `<td data-slot="${sl}">${L.filter(s => (st.asig[s.sid] || {}).slot === sl).map(chip).join('')}</td>`; }
      g += '</tr>';
    }
    g += '</tbody></table>';
    const pend = view.modo === 'grupo' ? L.filter(s => !st.asig[s.sid]) : [];
    const fuera = L.filter(s => st.asig[s.sid] && !C.slots(st.config).includes(st.asig[s.sid].slot));
    const nCr = L.filter(s => BAD.has(s.sid)).length, nSd = L.filter(s => st.asig[s.sid] && !st.asig[s.sid].doc).length;
    const D = st.docentes.find(d => d.id === view.docente);
    body = `<div class="sumline"><span><b>${L.length}</b> sesiones</span>${view.modo === 'grupo' ? `<span><b>${pend.length}</b> sin horario</span><span><b>${nSd}</b> sin docente</span>` : `<span><b>${L.length}</b> de ${D && D.max ? D.max : '—'} bloques máximos · ${horasDe(L)} h semanales</span>`}<span class="${nCr ? 'r' : ''}"><b>${nCr}</b> con cruce</span></div>
      <div class="scroll">${g}</div>
      ${view.modo === 'grupo' ? `<div class="tray ${pend.length ? '' : 'ok'}" data-slot=""><b>Sesiones sin horario</b> <span class="note">· arrastra aquí para quitar una sesión del horario</span>${pend.length ? `<div class="chips" style="margin-top:8px">${pend.map(chip).join('')}</div>` : '<p class="note" style="margin:6px 0 0">Todas las sesiones de este grupo tienen día y bloque.</p>'}</div>` : ''}
      ${fuera.length ? `<p class="note" style="color:var(--red)">${fuera.length} sesión(es) están en días o bloques desactivados: ${fuera.map(s => esc(s.nombre)).join(', ')}.</p>` : ''}`;
  }
  $('#main').innerHTML = `
    <div class="sec-h"><h2>${view.modo === 'grupo' ? esc(view.grupo) : esc(docN(view.docente) || 'Horario por docente')}</h2><span class="note">Arrastra una sesión a otra celda (verde = libre, rojo = cruce) o tócala para editar día, bloque y docente.</span></div>
    <div class="tb">
      <div class="seg"><button data-m="grupo" aria-pressed="${view.modo === 'grupo'}">Por grupo</button><button data-m="docente" aria-pressed="${view.modo === 'docente'}">Por docente</button></div>
      <button class="btn" id="prev" aria-label="Anterior">‹</button>
      <select class="selg" id="selE" aria-label="Seleccionar">${opts}</select>
      <button class="btn" id="next" aria-label="Siguiente">›</button>
      <button class="btn" id="expV">Exportar esta vista</button>
    </div>${body}`;
  $$('[data-m]').forEach(b => b.onclick = () => { view.modo = b.dataset.m; render(); });
  const sel = $('#selE');
  if (sel) sel.onchange = () => { view[view.modo] = sel.value; render(); };
  const mover = k => { const arr = view.modo === 'grupo' ? GRUPOS.map(g => g.k) : st.docentes.map(d => d.id); if (!arr.length) return; const i = arr.indexOf(view[view.modo]); view[view.modo] = arr[(i + k + arr.length) % arr.length]; render(); };
  $('#prev').onclick = () => mover(-1); $('#next').onclick = () => mover(1);
  $('#expV').onclick = () => exportar(view.modo === 'grupo' ? 'grupo' : 'docente1');
  activarArrastre();
}
let arrastrando = null;
function activarArrastre() {
  $$('.chip[data-sid]').forEach(c => {
    c.onclick = () => editar(c.dataset.sid);
    c.ondragstart = e => { arrastrando = c.dataset.sid; c.classList.add('dragging'); try { e.dataTransfer.setData('text/plain', arrastrando); e.dataTransfer.effectAllowed = 'move'; } catch (er) { } marcar(arrastrando); };
    c.ondragend = () => { c.classList.remove('dragging'); arrastrando = null; $$('td[data-slot]').forEach(t => t.classList.remove('ok', 'no')); };
  });
  $$('[data-slot]').forEach(t => {
    t.ondragover = e => { if (arrastrando) e.preventDefault(); };
    t.ondrop = e => {
      e.preventDefault(); const sid = arrastrando; if (!sid) return; const s = SM[sid]; const slot = t.dataset.slot; const a = st.asig[sid] || { doc: s.docente || '' };
      if (!slot) { if (st.asig[sid]) cambio(() => { delete st.asig[sid]; }, 'Sesión quitada del horario'); return; }
      if (a.slot === slot) return;
      const p = problemas(s, slot, a.doc);
      cambio(() => { st.asig[sid] = { slot, doc: a.doc || '', lock: !!a.lock }; }, p.length ? 'Movida, pero hay cruce: ' + p[0] : 'Movida a ' + etqSlot(slot));
    };
  });
}
function marcar(sid) { const s = SM[sid], a = st.asig[sid] || {}; $$('td[data-slot]').forEach(t => { t.classList.add(problemas(s, t.dataset.slot, a.doc).length ? 'no' : 'ok'); }); }

function editar(sid) {
  const s = SM[sid]; if (!s) return; const a = st.asig[sid] || {};
  const [d0, b0] = a.slot ? a.slot.split('|') : ['', ''];
  const cand = C.candidatos(st, Object.assign({}, s, { docente: '' }));
  const otros = st.docentes.filter(d => !cand.includes(d.id));
  const cursosTxt = s.cursos.length > 1 ? 'Sesión conjunta de ' + s.grupos.length + ' grupos' : s.grupos[0];
  abrir(`<h3>${esc(s.nombre)}</h3><p class="muted" style="margin:0">${esc(s.codigo)} · ${esc(cursosTxt)} · ${esc(s.modalidad)}${s.n > 1 ? ' · sesión ' + (s.idx + 1) + ' de ' + s.n : ''}</p>
   <div class="form" style="margin-top:14px">
    <label>Día<select id="eD"><option value="">— Sin horario —</option>${C.DIAS.map((n, i) => `<option value="${i}"${String(i) === d0 ? ' selected' : ''}${st.config.dias[i] ? '' : ' disabled'}>${n}</option>`).join('')}</select></label>
    <label>Bloque<select id="eB">${st.config.bloques.map(b => `<option value="${b.id}"${b.id === b0 ? ' selected' : ''}${b.on ? '' : ' disabled'}>${b.ini}–${b.fin}</option>`).join('')}</select></label>
    <label class="w">Docente<select id="eDoc"><option value="">— Sin docente —</option>${cand.length ? `<optgroup label="Dictan este curso">${cand.map(id => `<option value="${esc(id)}"${id === a.doc ? ' selected' : ''}>${esc(docN(id))}</option>`).join('')}</optgroup>` : ''}${otros.length ? `<optgroup label="Otros docentes">${otros.map(d => `<option value="${esc(d.id)}"${d.id === a.doc ? ' selected' : ''}>${esc(d.nombre)}</option>`).join('')}</optgroup>` : ''}</select></label>
    <label class="chk w"><input type="checkbox" id="eL"${a.lock ? ' checked' : ''}><span>Bloquear: la programación automática no moverá esta sesión</span></label>
   </div><div id="eP"></div>
   <div class="fx"><button class="btn" data-x>Cancelar</button><button class="btn pri" id="eOk">Guardar</button></div>`);
  const chk = () => { const d = $('#eD').value, slot = d === '' ? '' : d + '|' + $('#eB').value; const p = problemas(s, slot, $('#eDoc').value); $('#eP').innerHTML = !slot ? '<div class="probs no">La sesión quedará sin horario.</div>' : p.length ? `<div class="probs no"><b>Generaría ${p.length} conflicto(s):</b><ul>${p.map(x => `<li>${esc(x)}</li>`).join('')}</ul></div>` : '<div class="probs ok">Sin cruces: el grupo y el docente están libres en ese bloque.</div>'; };
  ['#eD', '#eB', '#eDoc'].forEach(i => $(i).onchange = chk); chk();
  $('#eOk').onclick = () => { const d = $('#eD').value, slot = d === '' ? '' : d + '|' + $('#eB').value, doc = $('#eDoc').value, lock = $('#eL').checked; cerrar(); cambio(() => { if (!slot) delete st.asig[sid]; else st.asig[sid] = { slot, doc, lock }; }, 'Sesión actualizada'); };
}

/* ---------- cursos ---------- */
function renderCursos() {
  const esps = [...new Set(st.cursos.map(c => c.esp))].sort((a, b) => a.localeCompare(b, 'es'));
  if (view.fEsp && !esps.includes(view.fEsp)) view.fEsp = '';
  const q = C.norm(view.fTxt);
  const L = st.cursos.filter(c => (!view.fEsp || c.esp === view.fEsp) && (!view.fAnio || String(c.anio) === view.fAnio) && (!q || C.norm(c.nombre + ' ' + c.codigo + ' ' + c.esp).includes(q)));
  const prog = {}; S.forEach(s => { const a = st.asig[s.sid]; if (a) s.cursos.forEach(id => { (prog[id] = prog[id] || []).push(etqSlot(a.slot)); }); });
  const docOpts = sel => '<option value="">Automático</option>' + st.docentes.map(d => `<option value="${esc(d.id)}"${d.id === sel ? ' selected' : ''}>${esc(d.nombre)}</option>`).join('');
  const kc = c => c.tipo === 'GENERAL' ? 'gen' : (c.hPP + c.hPVs > 0 ? 'rot' : 'teo');
  $('#main').innerHTML = `
   <div class="sec-h"><h2>Cursos del plan de estudios</h2><span class="note">${st.cursos.length} cursos leídos del plan. Ajusta sesiones por semana, docente fijo o sede; los cambios se aplican al generar.</span></div>
   <div class="tb">
     <select id="fE" aria-label="Especialidad"><option value="">Todas las especialidades</option>${esps.map(e => `<option${e === view.fEsp ? ' selected' : ''}>${esc(e)}</option>`).join('')}</select>
     <select id="fA" aria-label="Año"><option value="">Todos los años</option>${[1, 2, 3, 4, 5].filter(n => st.cursos.some(c => c.anio === n)).map(n => `<option value="${n}"${String(n) === view.fAnio ? ' selected' : ''}>Año ${n}</option>`).join('')}</select>
     <input type="text" id="fT" placeholder="Buscar curso o código" value="${esc(view.fTxt)}" style="flex:1 1 200px">
     <button class="btn" id="bImp">Importar plan (Excel, PDF, Word)</button>
     <button class="btn" id="bAdd">Agregar curso</button>
   </div>
   <p class="note">${L.length} cursos en la vista${st.config.conjunto ? ' · los cursos generales (RM 101, 201, 301) se dictan en una sola sesión para todas las especialidades del mismo año' : ''}.</p>
   <div class="scroll"><table class="t stack"><thead><tr><th>Código</th><th>Curso</th><th>Grupo</th><th>Tipo</th><th>Horas</th><th>Ses./sem.</th><th>Docente fijo</th><th>Sede o servicio</th><th>Sugerido en el plan</th><th>Programado</th></tr></thead><tbody>
   ${L.map(c => `<tr data-id="${esc(c.id)}"><td>${esc(c.codigo)}</td><td><b>${esc(c.nombre)}</b></td><td>${esc(c.esp)} · ${c.anio}</td><td><span class="tag k-${kc(c)}">${c.tipo === 'GENERAL' ? 'General' : c.hPP + c.hPVs > 0 ? 'Práctica' : 'Teórico'}</span> <span class="muted" style="font-size:12px">${esc(c.modalidad.toLowerCase())}</span></td><td class="n">${c.total}</td>
     <td><input type="number" min="0" max="14" data-f="ses" value="${c.ses}" aria-label="Sesiones por semana"></td>
     <td><select data-f="docente" aria-label="Docente fijo">${docOpts(c.docente)}</select></td>
     <td><input type="text" data-f="sede" value="${esc(c.sede)}" placeholder="Opcional" aria-label="Sede"></td>
     <td class="muted">${esc(c.prefTxt || '—')}</td><td>${(prog[c.id] || []).map(esc).join('<br>') || (c.ses ? '<span style="color:var(--red)">Pendiente</span>' : '<span class="muted">No requiere</span>')}</td></tr>`).join('')}
   </tbody></table></div>`;
  $('#fE').onchange = e => { view.fEsp = e.target.value; render(); };
  $('#fA').onchange = e => { view.fAnio = e.target.value; render(); };
  $('#fT').oninput = e => { view.fTxt = e.target.value; clearTimeout(tT2); tT2 = setTimeout(() => { render(); const i = $('#fT'); i.focus(); i.setSelectionRange(i.value.length, i.value.length); }, 300); };
  $('#bImp').onclick = () => $('#fPlan').click();
  $('#bAdd').onclick = agregarCurso;
  $('#main tbody').onchange = e => {
    const f = e.target.dataset.f, tr = e.target.closest('tr'); if (!f || !tr) return;
    const c = st.cursos.find(x => x.id === tr.dataset.id); if (!c) return;
    let v = e.target.value; if (f === 'ses') v = Math.max(0, Math.min(14, parseInt(v, 10) || 0));
    cambio(() => { c[f] = v; if (f === 'docente') S.filter(s => s.cursos.includes(c.id)).forEach(s => { if (st.asig[s.sid]) st.asig[s.sid].doc = v; }); }, 'Curso actualizado');
  };
}
let tT2 = null;
function agregarCurso() {
  const esps = [...new Set(st.cursos.map(c => c.esp))].sort((a, b) => a.localeCompare(b, 'es'));
  abrir(`<h3>Agregar curso</h3><div class="form" style="margin-top:12px">
    <label class="w">Especialidad<input type="text" id="nE" list="lE" value="${esc(view.fEsp || esps[0] || '')}"><datalist id="lE">${esps.map(e => `<option value="${esc(e)}">`).join('')}</datalist></label>
    <label>Año<select id="nA">${[1, 2, 3, 4, 5].map(n => `<option>${n}</option>`).join('')}</select></label>
    <label>Código<input type="text" id="nC" placeholder="Ej. RMG 113"></label>
    <label class="w">Nombre del curso<input type="text" id="nN"></label>
    <label>Tipo<select id="nT"><option value="ESPECIALIDAD">De especialidad</option><option value="GENERAL">General</option></select></label>
    <label>Sesiones por semana<input type="number" id="nS" min="1" max="14" value="1"></label>
    <label>Horas de práctica<input type="number" id="nP" min="0" value="0"></label>
    <label>Horas de teoría<input type="number" id="nTe" min="0" value="48"></label>
  </div><div class="fx"><button class="btn" data-x>Cancelar</button><button class="btn pri" id="nOk">Agregar</button></div>`);
  $('#nOk').onclick = () => {
    const esp = C.clean($('#nE').value), nombre = C.clean($('#nN').value), codigo = C.clean($('#nC').value) || 'S/C', anio = +$('#nA').value;
    if (!esp || !nombre) { toast('Escribe la especialidad y el nombre del curso', true); return; }
    const pp = +$('#nP').value || 0, tp = +$('#nTe').value || 0;
    const id = esp + '|' + anio + '|' + codigo + '|' + nombre;
    if (st.cursos.some(c => c.id === id)) { toast('Ese curso ya existe', true); return; }
    cerrar();
    cambio(() => st.cursos.push({ id, esp, anio, codigo, interno: '', nombre, tipo: $('#nT').value, modalidad: 'PRESENCIAL', hTP: tp, hTVs: 0, hTVa: 0, hPP: pp, hPVs: 0, hPVa: 0, total: tp + pp, ses: Math.max(1, +$('#nS').value || 1), docente: '', sede: '', prefTxt: '', prefDia: -1, prefHora: null }), 'Curso agregado; genera el horario para ubicarlo');
  };
}

/* ---------- docentes ---------- */
function renderDocentes() {
  const q = C.norm(view.dTxt);
  const carga = {}; S.forEach(s => { const a = st.asig[s.sid]; if (a && a.doc) carga[a.doc] = (carga[a.doc] || 0) + 1; });
  const L = st.docentes.filter(d => !q || C.norm(d.nombre + ' ' + d.areas + ' ' + d.especialidad).includes(q)).sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));
  if (!st.docentes.some(d => d.id === view.dSel)) view.dSel = L[0] ? L[0].id : '';
  const D = st.docentes.find(d => d.id === view.dSel);
  const hayEj = st.docentes.some(d => d.ejemplo);
  let form = '';
  if (D) {
    const pued = S.filter(s => C.candidatos(st, Object.assign({}, s, { docente: '' })).includes(D.id));
    const mias = S.filter(s => (st.asig[s.sid] || {}).doc === D.id);
    const ds = C.DIAS.map((n, i) => ({ n, i })), bs = st.config.bloques;
    form = `<div class="sec-h"><h2>${esc(D.nombre)}</h2><button class="btn sm dan" id="dDel">Eliminar docente</button></div>
     <div class="form" id="dF">
      <label class="w">Nombre completo<input type="text" data-f="nombre" value="${esc(D.nombre)}"></label>
      <label>DNI o código<input type="text" data-f="dni" value="${esc(D.dni)}"></label>
      <label>Correo<input type="email" data-f="correo" value="${esc(D.correo)}"></label>
      <label>Especialidad del docente<input type="text" data-f="especialidad" value="${esc(D.especialidad)}"></label>
      <label>Máximo de bloques por semana<input type="number" min="0" max="49" data-f="max" value="${D.max || 0}"><span style="font-weight:400">0 = sin límite</span></label>
      <label class="w">Cursos o áreas que dicta<input type="text" data-f="areas" value="${esc(D.areas)}" placeholder="Ej.: Cardiología; Ecocardiografía; Curso de la Especialidad"><span style="font-weight:400">Separa con punto y coma. Se asigna a todo curso cuyo nombre contenga alguno de estos textos (o su código exacto).</span></label>
      <label class="w">Especialidades (programas) donde enseña<input type="text" data-f="programas" value="${esc(D.programas)}" placeholder="Vacío = todas. Ej.: Cardiología; Medicina Interna"></label>
     </div>
     <h3 style="font-size:17px;margin:20px 0 6px">Disponibilidad</h3><p class="note" style="margin:0 0 8px">Toca un bloque para marcarlo como no disponible.</p>
     <div class="scroll"><table class="av"><tr><th></th>${ds.map(d => `<th>${d.n.slice(0, 3)}</th>`).join('')}</tr>
     ${bs.map(b => `<tr><th>${esc(b.ini)}</th>${ds.map(d => { const k = d.i + '|' + b.id, off = (D.nodisp || []).includes(k); return `<td><button data-k="${k}" class="${off ? 'off' : ''}" aria-pressed="${off}">${off ? 'No' : 'Sí'}</button></td>`; }).join('')}</tr>`).join('')}</table></div>
     <h3 style="font-size:17px;margin:20px 0 6px">Carga actual: ${mias.length} bloque(s) · ${horasDe(mias)} h semanales</h3>
     ${mias.length ? `<ul style="margin:0;padding-left:18px">${mias.map(s => `<li>${esc(etqSlot(st.asig[s.sid].slot))} — ${esc(s.nombre)} (${esc(grupoTxt(s))})</li>`).join('')}</ul>` : '<p class="note">Sin sesiones asignadas todavía.</p>'}
     <p class="note" style="margin-top:12px">Puede dictar ${pued.length} sesión(es) según sus áreas${pued.length ? ': ' + [...new Set(pued.map(s => s.nombre))].slice(0, 10).map(esc).join(', ') + (new Set(pued.map(s => s.nombre)).size > 10 ? '…' : '') : '. Revisa el campo «Cursos o áreas que dicta».'}</p>`;
  } else form = `<div class="empty" style="text-align:left"><h3 style="font-size:19px;margin-bottom:8px;color:var(--ink)">Registra a tus docentes</h3>Para cada docente indica qué cursos dicta, en qué especialidades y cuándo no está disponible. El generador los asigna sin cruces y respetando su carga máxima.<div class="acts" style="margin-top:14px"><button class="btn pri" id="dNew2">Agregar docente</button><button class="btn" id="dImp2">Importar desde Excel</button><button class="btn" id="dEj">Cargar docentes de ejemplo</button></div></div>`;
  $('#main').innerHTML = `<div class="two">
    <section><div class="tb"><button class="btn pri" id="dNew">Agregar</button><button class="btn" id="dImp">Importar</button><button class="btn" id="dTpl">Plantilla</button></div>
      <input type="text" id="dQ" placeholder="Buscar docente o área" value="${esc(view.dTxt)}" style="width:100%">
      ${hayEj ? '<p class="note" style="margin:8px 0 0">Hay docentes de ejemplo. <button class="btn sm" id="dBorEj">Quitarlos</button></p>' : ''}
      <ul class="dl">${L.map(d => `<li><button data-d="${esc(d.id)}" aria-current="${d.id === view.dSel}"><span>${esc(d.nombre)}</span><small>${carga[d.id] || 0}${d.max ? '/' + d.max : ''} bloq.</small></button></li>`).join('') || '<li class="note" style="padding:10px">Sin docentes.</li>'}</ul></section>
    <section>${form}</section></div>`;
  const nuevo = () => { const d = { id: uid(), nombre: 'Nuevo docente', dni: '', correo: '', especialidad: '', areas: '', programas: '', max: 0, nodisp: [] }; cambio(() => st.docentes.push(d)); view.dSel = d.id; render(); const i = $('#dF [data-f=nombre]'); if (i) { i.focus(); i.select(); } };
  $('#dNew').onclick = nuevo; if ($('#dNew2')) $('#dNew2').onclick = nuevo;
  $('#dImp').onclick = () => $('#fDoc').click(); if ($('#dImp2')) $('#dImp2').onclick = () => $('#fDoc').click();
  $('#dTpl').onclick = plantillaDocentes;
  if ($('#dEj')) $('#dEj').onclick = cargarEjemplo;
  if ($('#dBorEj')) $('#dBorEj').onclick = () => confirmar('Quitar docentes de ejemplo', 'Se eliminarán los docentes marcados como ejemplo y sus asignaciones.', () => cambio(() => borrarDocentes(st.docentes.filter(d => d.ejemplo).map(d => d.id)), 'Docentes de ejemplo eliminados'), 'Quitar');
  $('#dQ').oninput = e => { view.dTxt = e.target.value; clearTimeout(tT2); tT2 = setTimeout(() => { render(); const i = $('#dQ'); i.focus(); i.setSelectionRange(i.value.length, i.value.length); }, 300); };
  $$('[data-d]').forEach(b => b.onclick = () => { view.dSel = b.dataset.d; render(); });
  if (D) {
    $('#dF').onchange = e => { const f = e.target.dataset.f; if (!f) return; let v = e.target.value; if (f === 'max') v = Math.max(0, parseInt(v, 10) || 0); if (f === 'nombre' && !C.clean(v)) { toast('El nombre no puede quedar vacío', true); render(); return; } cambio(() => { D[f] = f === 'max' ? v : C.clean(v); delete D.ejemplo; }, 'Docente actualizado'); };
    $$('.av [data-k]').forEach(b => b.onclick = () => { const k = b.dataset.k; cambio(() => { D.nodisp = D.nodisp || []; const i = D.nodisp.indexOf(k); if (i >= 0) D.nodisp.splice(i, 1); else D.nodisp.push(k); }); });
    $('#dDel').onclick = () => confirmar('Eliminar a ' + D.nombre, 'Sus sesiones quedarán sin docente hasta que vuelvas a generar o asignes otro.', () => cambio(() => borrarDocentes([D.id]), 'Docente eliminado'), 'Eliminar');
  }
}
function borrarDocentes(ids) { st.docentes = st.docentes.filter(d => !ids.includes(d.id)); st.cursos.forEach(c => { if (ids.includes(c.docente)) c.docente = ''; }); for (const k in st.asig) if (ids.includes(st.asig[k].doc)) st.asig[k].doc = ''; }
function cargarEjemplo() {
  const esps = [...new Set(st.cursos.map(c => c.esp))];
  const L = esps.map((e, i) => ({ nombre: 'Coordinador(a) de ' + e + ' (ejemplo)', areas: 'Curso de la Especialidad; Rotación Electiva; Telesalud', programas: e, max: 8, nodisp: i % 4 === 0 ? ['6|b1', '6|b2'] : [] }));
  [['Salud Mental', 'Psiquiatría'], ['Metodología de la Investigación', 'Epidemiología'], ['Salud Pública', 'Salud Pública'], ['Cardiología', 'Cardiología'], ['Medicina Interna', 'Medicina Interna'], ['Anestesiología; Anestesia', 'Anestesiología'], ['Radiología; Imágenes; Ecografía', 'Radiología'], ['Cuidados Intensivos; UCI', 'Medicina Intensiva'], ['Neurología; Neumología', 'Medicina Interna'], ['Anatomía Patológica; Banco de Sangre', 'Patología']].forEach(([a, e], i) => L.push({ nombre: 'Docente de ' + a.split(';')[0] + ' (ejemplo)', areas: a, programas: '', especialidad: e, max: 10, nodisp: i % 3 === 1 ? ['0|b1'] : [] }));
  cambio(() => L.forEach(d => st.docentes.push(Object.assign({ id: uid(), dni: '', correo: '', especialidad: '', ejemplo: true }, d))), L.length + ' docentes de ejemplo cargados. Pulsa «Generar horario automático».');
}

/* ---------- reportes ---------- */
function renderReportes() {
  $('#main').innerHTML = `<div class="sec-h"><h2>Reportes en Excel</h2><span class="note">Cada archivo sale con formato listo para imprimir (horizontal, ajustado al ancho).</span></div>
  <div class="cards">
    <div class="card main"><h3>Libro completo de programación</h3><p>Resumen, listado de todas las sesiones, un horario por especialidad (sus tres años), horarios por docente, carga docente, conflictos y directorio.</p><button class="btn" data-r="completo">Descargar .xlsx</button></div>
    <div class="card"><h3>Horarios por especialidad</h3><p>Una hoja por especialidad con la grilla semanal de cada año, docente y sede en cada celda.</p><button class="btn" data-r="especialidades">Descargar .xlsx</button></div>
    <div class="card"><h3>Horarios y carga docente</h3><p>Grilla semanal de cada docente, horas asignadas frente a su máximo y directorio.</p><button class="btn" data-r="docentes">Descargar .xlsx</button></div>
    <div class="card"><h3>Listado de programación</h3><p>Una fila por sesión: especialidad, año, código, curso, día, hora, docente, sede y estado. Ideal para filtrar o cruzar con otros sistemas.</p><button class="btn" data-r="listado">Descargar .xlsx</button></div>
    <div class="card"><h3>Conflictos y pendientes</h3><p>Cruces de grupo o docente, sesiones sin horario o sin docente, excesos de carga.</p><button class="btn" data-r="conflictos">Descargar .xlsx</button></div>
    <div class="card"><h3>Respaldo del proyecto</h3><p>Guarda todo (cursos, docentes, horario y configuración) en un archivo .json, o restaura uno anterior.</p><div class="acts"><button class="btn" id="rJ">Descargar respaldo</button><button class="btn" id="rR">Restaurar</button></div></div>
  </div>`;
  $$('[data-r]').forEach(b => b.onclick = () => exportar(b.dataset.r));
  $('#rJ').onclick = () => descargar('Respaldo_horarios_' + st.config.periodo.replace(/[^\w.-]+/g, '_') + '_' + hoy() + '.json', JSON.stringify(st, null, 1));
  $('#rR').onclick = () => $('#fJson').click();
}

/* ---------- configuración ---------- */
function renderAjustes() {
  const c = st.config;
  $('#main').innerHTML = `<div class="sec-h"><h2>Configuración</h2><span class="note">Los cambios de días y bloques se aplican la próxima vez que generes el horario.</span></div>
  <div style="max-width:760px" id="cf">
   <fieldset><legend>Datos del periodo</legend><div class="form"><label>Institución<input type="text" data-c="institucion" value="${esc(c.institucion)}"></label><label>Periodo académico<input type="text" data-c="periodo" value="${esc(c.periodo)}"></label></div></fieldset>
   <fieldset><legend>Días de programación</legend><div class="days">${C.DIAS.map((n, i) => `<label><input type="checkbox" data-dia="${i}"${c.dias[i] ? ' checked' : ''}>${n}</label>`).join('')}</div></fieldset>
   <fieldset><legend>Bloques horarios</legend>${c.bloques.map((b, i) => `<div class="bl"><input type="checkbox" data-bon="${i}"${b.on ? ' checked' : ''} aria-label="Activo" style="width:20px;height:20px;accent-color:var(--teal)"><input type="time" data-bini="${i}" value="${esc(b.ini)}" aria-label="Inicio"><input type="time" data-bfin="${i}" value="${esc(b.fin)}" aria-label="Fin"><button class="btn sm dan" data-bdel="${i}">Quitar</button></div>`).join('')}<button class="btn sm" id="bAddB">Agregar bloque</button></fieldset>
   <fieldset><legend>Reglas de programación</legend>
    <label class="chk"><input type="checkbox" data-o="conjunto"${c.conjunto ? ' checked' : ''}><span>Dictar los cursos generales (Salud Mental, Metodología, Salud Pública) en una sola sesión para todas las especialidades del mismo año</span></label>
    <label class="chk" style="margin-top:10px"><input type="checkbox" data-o="usarPref"${c.usarPref ? ' checked' : ''}><span>Respetar los días y horas anotados en el plan de estudios (p. ej. «Lunes 8-12») cuando sea posible</span></label>
    <label style="display:flex;gap:10px;align-items:center;margin-top:12px;font-size:14px">Máximo de sesiones por día para un grupo (preferencia) <input type="number" min="1" max="6" data-o="maxDiaGrupo" value="${c.maxDiaGrupo}" style="width:80px"></label>
   </fieldset>
   <fieldset><legend>Datos</legend><div class="acts"><button class="btn" id="aClr">Vaciar horario (excepto bloqueadas)</button><button class="btn dan" id="aRst">Volver al plan original</button></div></fieldset>
  </div>`;
  const cf = $('#cf');
  cf.onchange = e => {
    const t = e.target, d = t.dataset;
    cambio(() => {
      if (d.c) c[d.c] = C.clean(t.value) || c[d.c];
      else if (d.dia != null) c.dias[+d.dia] = t.checked;
      else if (d.bon != null) c.bloques[+d.bon].on = t.checked;
      else if (d.bini != null) c.bloques[+d.bini].ini = t.value || c.bloques[+d.bini].ini;
      else if (d.bfin != null) c.bloques[+d.bfin].fin = t.value || c.bloques[+d.bfin].fin;
      else if (d.o === 'maxDiaGrupo') c.maxDiaGrupo = Math.max(1, parseInt(t.value, 10) || 2);
      else if (d.o) c[d.o] = t.checked;
    }, 'Configuración guardada');
  };
  $$('[data-bdel]').forEach(b => b.onclick = () => { const i = +b.dataset.bdel, id = c.bloques[i].id; if (c.bloques.length < 2) { toast('Debe quedar al menos un bloque', true); return; } confirmar('Quitar bloque ' + c.bloques[i].ini + '–' + c.bloques[i].fin, 'Las sesiones en este bloque quedarán sin horario.', () => cambio(() => { c.bloques.splice(i, 1); for (const k in st.asig) if (st.asig[k].slot.split('|')[1] === id) delete st.asig[k]; st.docentes.forEach(d => d.nodisp = (d.nodisp || []).filter(x => x.split('|')[1] !== id)); }, 'Bloque quitado'), 'Quitar'); });
  $('#bAddB').onclick = () => cambio(() => { const last = c.bloques[c.bloques.length - 1]; c.bloques.push({ id: 'b' + Date.now().toString(36), ini: last ? last.fin : '08:00', fin: '20:00', on: true }); }, 'Bloque agregado');
  $('#aClr').onclick = () => confirmar('Vaciar horario', 'Se quitarán todas las sesiones no bloqueadas del horario.', () => cambio(() => { for (const k in st.asig) if (!st.asig[k].lock) delete st.asig[k]; }, 'Horario vaciado'), 'Vaciar');
  $('#aRst').onclick = () => confirmar('Volver al plan original', 'Se restaurarán los cursos del plan cargado inicialmente y se regenerará el horario. Los docentes se conservan.', () => cambio(() => { const docs = st.docentes; st = estadoInicial(); st.docentes = docs; st.asig = C.programar(st).asig; }, 'Plan original restaurado'), 'Restaurar');
}

/* ---------- generar ---------- */
function generar() {
  const nb = Object.values(st.asig).filter(a => a.lock).length;
  abrir(`<h3>Generar horario automático</h3><p class="muted" style="margin:0">Ubica ${S.length} sesiones en ${C.slots(st.config).length} bloques semanales, sin cruces de grupo ni de docente, respetando la disponibilidad y la carga máxima de cada docente.</p>
   <div style="margin-top:14px"><label class="chk"><input type="checkbox" id="gL" checked><span>Mantener las ${nb} sesión(es) bloqueadas donde están</span></label>
   <label class="chk" style="margin-top:8px"><input type="checkbox" id="gP"${st.config.usarPref ? ' checked' : ''}><span>Respetar los días sugeridos en el plan de estudios</span></label></div>
   <p class="note">Las sesiones no bloqueadas se reubicarán. Puedes deshacer después.</p>
   <div class="fx"><button class="btn" data-x>Cancelar</button><button class="btn pri" id="gOk">Generar</button></div>`);
  $('#gOk').onclick = () => {
    const lock = $('#gL').checked, pref = $('#gP').checked; cerrar();
    cambio(() => { st.config.usarPref = pref; const r = C.programar(st, { respetarBloqueados: lock }); st.asig = r.asig; });
    const prog = S.filter(s => st.asig[s.sid]).length, cr = CF.filter(c => c.grave && c.tipo !== 'Sin horario').length, sd = CF.filter(c => c.tipo === 'Sin docente').length;
    toast(prog + ' de ' + S.length + ' sesiones programadas · ' + cr + ' cruces · ' + sd + ' sin docente');
  };
}

/* ---------- Excel ---------- */
const XC = { teal: 'FF0B5D63', ink: 'FF14161A', mut: 'FF56616A', line: 'FFD5DCDE', rot: 'FFE1F0F0', teo: 'FFFBEED5', gen: 'FFEAE9F8', bad: 'FFFDE6E7', head: 'FFF1F5F5' };
const fill = c => ({ type: 'pattern', pattern: 'solid', fgColor: { argb: c } });
const borde = { top: { style: 'thin', color: { argb: XC.line } }, left: { style: 'thin', color: { argb: XC.line } }, bottom: { style: 'thin', color: { argb: XC.line } }, right: { style: 'thin', color: { argb: XC.line } } };
function hoja(wb, nombre) { const n = nombre.replace(/[\[\]*?\/\\:]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 31); let k = n, i = 2; while (wb.getWorksheet(k)) k = n.slice(0, 27) + ' (' + i++ + ')'; return wb.addWorksheet(k, { views: [{ showGridLines: false }], pageSetup: { orientation: 'landscape', fitToPage: true, fitToWidth: 1, fitToHeight: 0, paperSize: 9, margins: { left: .4, right: .4, top: .5, bottom: .5, header: .2, footer: .2 } } }); }
function encabezado(ws, t, sub, cols) { ws.mergeCells(1, 1, 1, cols); ws.getCell(1, 1).value = t; ws.getCell(1, 1).font = { name: 'Calibri', bold: true, size: 15, color: { argb: XC.teal } }; ws.getRow(1).height = 24; ws.mergeCells(2, 1, 2, cols); ws.getCell(2, 1).value = sub; ws.getCell(2, 1).font = { name: 'Calibri', size: 10, color: { argb: XC.mut } }; return 4; }
function tabla(ws, r, heads, rows, widths) {
  heads.forEach((h, i) => { const c = ws.getCell(r, i + 1); c.value = h; c.font = { bold: true, color: { argb: 'FFFFFFFF' } }; c.fill = fill(XC.teal); c.alignment = { vertical: 'middle', wrapText: true }; c.border = borde; });
  ws.getRow(r).height = 30;
  rows.forEach((row, j) => row.forEach((v, i) => { const c = ws.getCell(r + 1 + j, i + 1); c.value = v; c.border = borde; c.alignment = { vertical: 'top', wrapText: true }; if (j % 2) c.fill = fill(XC.head); }));
  if (widths) widths.forEach((w, i) => ws.getColumn(i + 1).width = w);
  ws.autoFilter = { from: { row: r, column: 1 }, to: { row: r + Math.max(rows.length, 1), column: heads.length } };
  ws.views = [{ state: 'frozen', ySplit: r, showGridLines: false }];
  return r + rows.length + 2;
}
function totales(ws, fila, desde, hasta, cols, etq) {
  const c1 = ws.getCell(fila, 1); c1.value = etq; c1.font = { bold: true }; c1.border = { top: { style: 'medium', color: { argb: XC.ink } } };
  for (const c of cols) { const L = ws.getColumn(c).letter; const cell = ws.getCell(fila, c); let v = 0; for (let i = desde; i <= hasta; i++) { const x = ws.getCell(i, c).value; v += typeof x === 'number' ? x : 0; } cell.value = hasta >= desde ? { formula: 'SUBTOTAL(9,' + L + desde + ':' + L + hasta + ')', result: v } : 0; cell.font = { bold: true }; cell.border = { top: { style: 'medium', color: { argb: XC.ink } } }; }
}
function grilla(ws, r, titulo, filtro, modo) {
  const ds = diasOn(), bs = bloquesOn(), n = ds.length + 1;
  ws.mergeCells(r, 1, r, n); const t = ws.getCell(r, 1); t.value = titulo; t.font = { bold: true, size: 12, color: { argb: 'FFFFFFFF' } }; t.fill = fill(XC.teal); t.alignment = { vertical: 'middle', indent: 1 }; ws.getRow(r).height = 22; r++;
  ['Bloque'].concat(ds.map(d => d.n)).forEach((h, i) => { const c = ws.getCell(r, i + 1); c.value = h; c.font = { bold: true, color: { argb: XC.ink } }; c.fill = fill(XC.head); c.border = borde; c.alignment = { horizontal: 'center', vertical: 'middle' }; }); r++;
  for (const b of bs) {
    let maxL = 3;
    const cb = ws.getCell(r, 1); cb.value = b.ini + ' – ' + b.fin; cb.font = { bold: true }; cb.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true }; cb.border = borde;
    ds.forEach((d, i) => {
      const sl = d.i + '|' + b.id, L = S.filter(s => filtro(s) && (st.asig[s.sid] || {}).slot === sl);
      const txt = L.map(s => { const a = st.asig[s.sid]; return s.nombre + ' (' + s.codigo + ')\n' + (modo === 'docente' ? grupoTxt(s) : (a.doc ? docN(a.doc) : 'Sin docente')) + (s.sede ? '\n' + s.sede : ''); }).join('\n\n');
      const c = ws.getCell(r, i + 2); c.value = txt; c.border = borde; c.alignment = { vertical: 'top', wrapText: true }; c.font = { size: 10 };
      if (L.length) c.fill = fill(L.length > 1 || L.some(s => BAD.has(s.sid)) ? XC.bad : XC[kind(L[0])]);
      maxL = Math.max(maxL, txt.split('\n').length + L.length);
    });
    ws.getRow(r).height = Math.min(400, 14 * maxL + 6); r++;
  }
  ws.getColumn(1).width = 14; for (let i = 2; i <= n; i++) ws.getColumn(i).width = 26;
  return r + 1;
}
function hojaListado(wb) {
  const ws = hoja(wb, 'Programación');
  let r = encabezado(ws, 'Programación de sesiones · ' + st.config.periodo, st.config.institucion + ' · generado el ' + hoy(), 14);
  const rows = [];
  const orden = S.slice().sort((a, b) => a.esp.localeCompare(b.esp, 'es') || a.anio - b.anio || String((st.asig[a.sid] || {}).slot || 'z').localeCompare(String((st.asig[b.sid] || {}).slot || 'z')));
  for (const s of orden) {
    const a = st.asig[s.sid]; const [d, b] = a ? a.slot.split('|') : ['', '']; const bl = B(b);
    const est = !a ? 'Sin horario' : BAD.has(s.sid) ? 'Con cruce' : !a.doc ? 'Sin docente' : 'Programado';
    const hc = (st.cursos.find(c => c.id === s.cursos[0]) || {}).total || '';
    rows.push([s.esp, s.anio, s.grupos.length > 1 ? 'Conjunta (' + s.grupos.length + ' grupos)' : 'Grupo', s.codigo, s.nombre, s.tipo === 'GENERAL' ? 'General' : s.practica ? 'Práctica' : 'Teórico', s.modalidad, a ? C.DIAS[d] : '', bl ? bl.ini : '', bl ? bl.fin : '', a ? durSlot(a.slot) : 0, hc, a && a.doc ? docN(a.doc) : '', s.sede || '', est, a && a.lock ? 'Sí' : '']);
  }
  const fin = tabla(ws, r, ['Especialidad', 'Año', 'Tipo de sesión', 'Código', 'Curso', 'Naturaleza', 'Modalidad', 'Día', 'Inicio', 'Fin', 'Horas semana', 'Horas del curso (plan)', 'Docente', 'Sede / servicio', 'Estado', 'Bloqueada'], rows, [30, 6, 16, 11, 40, 11, 15, 11, 8, 8, 9, 11, 30, 20, 13, 10]);
  ws.eachRow((row, i) => { if (i > r) { const e = row.getCell(15); if (e.value === 'Con cruce' || e.value === 'Sin horario') e.font = { bold: true, color: { argb: 'FFC1121F' } }; } });
  totales(ws, fin - 1, r + 1, fin - 2, [11], 'Total de horas semanales programadas');
}
function hojaResumen(wb) {
  const ws = hoja(wb, 'Resumen');
  let r = encabezado(ws, 'Programación de horarios · ' + st.config.institucion, 'Periodo ' + st.config.periodo + ' · generado el ' + hoy(), 6);
  const prog = S.filter(s => st.asig[s.sid]).length, cr = CF.filter(c => c.grave && c.tipo !== 'Sin horario').length, sd = CF.filter(c => c.tipo === 'Sin docente').length;
  [['Cursos en el plan', st.cursos.length], ['Horas del plan de estudios', st.cursos.reduce((t, c) => t + (c.total || 0), 0)], ['Sesiones semanales', S.length], ['Horas semanales programadas', horasDe(S)], ['Programadas', prog], ['Sin horario', S.length - prog], ['Cruces de horario', cr], ['Sin docente', sd], ['Docentes', st.docentes.length], ['Bloques activos por semana', C.slots(st.config).length]].forEach(([k, v]) => { ws.getCell(r, 1).value = k; ws.getCell(r, 2).value = v; ws.getCell(r, 2).font = { bold: true }; r++; });
  r++;
  const rows = GRUPOS.map((g, j) => { const L = S.filter(s => s.grupos.includes(g.k)), fr = r + 1 + j; const pc = st.cursos.filter(c => C.grupoKey(c) === g.k); return [g.esp, g.anio, pc.length, L.length, L.filter(s => st.asig[s.sid]).length, { formula: 'D' + fr + '-E' + fr, result: L.length - L.filter(s => st.asig[s.sid]).length }, horasDe(L), pc.reduce((t, c) => t + (c.total || 0), 0), L.filter(s => st.asig[s.sid] && !st.asig[s.sid].doc).length, L.filter(s => BAD.has(s.sid)).length]; });
  const fin = tabla(ws, r, ['Especialidad', 'Año', 'Cursos', 'Sesiones semanales', 'Programadas', 'Sin horario', 'Horas semanales', 'Horas del plan (año)', 'Sin docente', 'Con cruce'], rows, [36, 7, 9, 12, 13, 11, 12, 14, 12, 11]);
  totales(ws, fin - 1, r + 1, fin - 2, [3, 4, 5, 6, 7, 8, 9, 10], 'Total');
}
function hojasEspecialidad(wb, solo) {
  const esps = [...new Set(GRUPOS.map(g => g.esp))].filter(e => !solo || e === solo);
  for (const e of esps) {
    const ws = hoja(wb, e); let r = encabezado(ws, 'Horario semanal · ' + e, st.config.institucion + ' · Periodo ' + st.config.periodo, diasOn().length + 1);
    for (const g of GRUPOS.filter(x => x.esp === e)) r = grilla(ws, r, g.esp + ' — Año ' + g.anio, s => s.grupos.includes(g.k), 'grupo');
  }
}
function hojaDocentes(wb, soloId) {
  const ws = hoja(wb, soloId ? docN(soloId) : 'Horario docentes');
  let r = encabezado(ws, soloId ? 'Horario de ' + docN(soloId) : 'Horarios por docente', st.config.institucion + ' · Periodo ' + st.config.periodo, diasOn().length + 1);
  const L = st.docentes.filter(d => !soloId || d.id === soloId).sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));
  if (!L.length) { ws.getCell(r, 1).value = 'No hay docentes registrados.'; return; }
  for (const d of L) { const n = S.filter(s => (st.asig[s.sid] || {}).doc === d.id).length; r = grilla(ws, r, d.nombre + ' · ' + n + ' bloque(s), ' + horasDe(S.filter(s => (st.asig[s.sid] || {}).doc === d.id)) + ' h', s => (st.asig[s.sid] || {}).doc === d.id, 'docente'); }
}
function hojaCarga(wb) {
  const ws = hoja(wb, 'Carga docente'); const r = encabezado(ws, 'Carga docente semanal', 'Horas según la duración de cada bloque · % de uso = bloques / máximo', 8);
  const D = st.docentes.slice().sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));
  const rows = D.map((d, j) => { const L = S.filter(s => (st.asig[s.sid] || {}).doc === d.id), fr = r + 1 + j; return [d.nombre, d.dni || '', d.especialidad || '', L.length, horasDe(L), d.max || '', d.max ? { formula: 'IF(F' + fr + '>0,D' + fr + '/F' + fr + ',"")', result: L.length / d.max } : '', [...new Set(L.map(s => s.nombre))].join('; ')]; });
  const fin = tabla(ws, r, ['Docente', 'DNI / código', 'Especialidad', 'Bloques', 'Horas semanales', 'Máximo de bloques (vacío = sin límite)', '% de uso', 'Cursos asignados'], rows, [34, 14, 20, 10, 12, 14, 10, 60]);
  ws.getColumn(7).numFmt = '0%';
  totales(ws, fin - 1, r + 1, fin - 2, [4, 5], 'Total');
}
function hojaConflictos(wb) {
  const ws = hoja(wb, 'Conflictos'); const r = encabezado(ws, 'Conflictos y pendientes', CF.length ? CF.length + ' registro(s)' : 'Sin conflictos', 3);
  tabla(ws, r, ['Tipo', 'Gravedad', 'Detalle'], CF.map(c => [c.tipo, c.grave ? 'Grave' : 'Aviso', c.detalle]), [26, 10, 110]);
}
function hojaDirectorio(wb) {
  const ws = hoja(wb, 'Docentes'); const r = encabezado(ws, 'Directorio de docentes', st.docentes.length + ' docente(s)', 7);
  tabla(ws, r, ['Nombre', 'DNI / código', 'Correo', 'Especialidad', 'Cursos o áreas que dicta', 'Programas', 'No disponible'], st.docentes.map(d => [d.nombre, d.dni || '', d.correo || '', d.especialidad || '', d.areas || '', d.programas || 'Todos', (d.nodisp || []).map(etqSlot).join('; ')]), [34, 14, 28, 20, 40, 28, 40]);
}
async function exportar(tipo) {
  if (!window.ExcelJS) { toast('La librería de Excel aún se está cargando; intenta en unos segundos', true); return; }
  toast('Preparando el archivo…');
  const wb = new ExcelJS.Workbook(); wb.creator = st.config.institucion; wb.created = new Date();
  let nombre = 'Programacion';
  if (tipo === 'completo') { hojaResumen(wb); hojaListado(wb); hojasEspecialidad(wb); hojaDocentes(wb); hojaCarga(wb); hojaConflictos(wb); hojaDirectorio(wb); nombre = 'Programacion_completa'; }
  else if (tipo === 'especialidades') { hojaResumen(wb); hojasEspecialidad(wb); nombre = 'Horarios_por_especialidad'; }
  else if (tipo === 'docentes') { hojaDocentes(wb); hojaCarga(wb); hojaDirectorio(wb); nombre = 'Horarios_docentes'; }
  else if (tipo === 'listado') { hojaListado(wb); nombre = 'Listado_programacion'; }
  else if (tipo === 'conflictos') { hojaConflictos(wb); nombre = 'Conflictos'; }
  else if (tipo === 'grupo') { const g = GRUPOS.find(x => x.k === view.grupo); if (!g) return; hojasEspecialidad(wb, g.esp); nombre = 'Horario_' + g.esp; }
  else if (tipo === 'docente1') { if (!view.docente) { toast('Elige un docente', true); return; } hojaDocentes(wb, view.docente); nombre = 'Horario_' + docN(view.docente); }
  const buf = await wb.xlsx.writeBuffer();
  const f = (nombre + '_' + st.config.periodo + '_' + hoy()).normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^\w.-]+/g, '_') + '.xlsx';
  descargar(f, new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }));
}
async function descargar(nombre, data) {
  if (!window.claude || !claude.use) {
    const blob = data instanceof Blob ? data : new Blob([data], { type: 'application/json' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = nombre; document.body.appendChild(a); a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 2000); toast('Archivo descargado: ' + nombre); return;
  }
  if (!dl) { try { dl = await claude.use('downloads'); } catch (e) { } }
  if (!dl) { toast('Las descargas no están disponibles en esta vista. Abre la página en claude.ai.', true); return; }
  try { await dl.save({ filename: nombre, data }); toast('Archivo descargado: ' + nombre); }
  catch (e) {
    const c = e && e.code;
    toast(c === 'declined' ? 'Descarga cancelada' : c === 'rate_limited' ? 'Hay una descarga en curso; inténtalo en un momento' : c === 'host_unavailable' ? 'Esta app no puede guardar archivos; abre la página en un navegador' : 'No se pudo descargar (' + (c || 'error') + ')', c !== 'declined');
  }
}
async function plantillaDocentes() {
  if (!window.ExcelJS) { toast('La librería de Excel aún se está cargando', true); return; }
  const wb = new ExcelJS.Workbook(); const ws = hoja(wb, 'Docentes');
  const r = encabezado(ws, 'Plantilla de docentes', 'Llena una fila por docente y luego impórtala en la pestaña Docentes. Borra las filas de ejemplo.', 7);
  tabla(ws, r, ['Nombre', 'DNI', 'Correo', 'Especialidad', 'Cursos o áreas que dicta', 'Programas donde enseña', 'Máximo de bloques por semana', 'No disponible'].slice(0, 8),
    [['Ejemplo: Ana Pérez Ríos', '40000000', 'ana.perez@correo.pe', 'Cardiología', 'Cardiología; Ecocardiografía', 'Cardiología; Medicina Interna', 6, 'Domingo; Lunes 08:00-12:00'], ['Ejemplo: Luis Gómez Soto', '40000001', '', 'Psiquiatría', 'Salud Mental', '', 4, 'Sábado']], [30, 12, 26, 18, 36, 30, 14, 34]);
  const w2 = hoja(wb, 'Instrucciones');
  ['Nombre: obligatorio.', 'Cursos o áreas que dicta: separa con punto y coma. Se asigna a cada curso cuyo nombre contenga el texto (Cardiología cubre «Cardiología Pediátrica»). También acepta el código exacto (p. ej. RM 101).', 'Programas donde enseña: especialidades donde dicta; vacío = todas. No aplica a cursos generales.', 'Máximo de bloques por semana: 0 o vacío = sin límite.', 'No disponible: días o bloques separados por punto y coma, p. ej. «Domingo; Lunes 08:00-12:00». Un día sin hora bloquea el día completo.', 'Si el DNI o el nombre ya existe, el docente se actualiza en lugar de duplicarse.'].forEach((t, i) => { w2.getCell(i + 2, 1).value = t; w2.getCell(i + 2, 1).alignment = { wrapText: true }; });
  w2.getColumn(1).width = 110;
  descargar('Plantilla_docentes.xlsx', new Blob([await wb.xlsx.writeBuffer()]));
}

/* ---------- importaciones ---------- */
const LIBS = { xlsx: 'https://cdn.jsdelivr.net/npm/xlsx@0.18.5/dist/xlsx.full.min.js', pdf: 'https://cdn.jsdelivr.net/npm/pdfjs-dist@3.11.174/build/pdf.min.js', pdfw: 'https://cdn.jsdelivr.net/npm/pdfjs-dist@3.11.174/build/pdf.worker.min.js', docx: 'https://cdn.jsdelivr.net/npm/mammoth@1.6.0/mammoth.browser.min.js' };
const cargas = {};
function lib(u) { return cargas[u] || (cargas[u] = new Promise((ok, ko) => { const s = document.createElement('script'); s.src = u; s.onload = ok; s.onerror = () => { delete cargas[u]; ko(new Error('no se pudo cargar el lector; revisa tu conexión')); }; document.head.appendChild(s); })); }
const EXT_OK = ['xlsx', 'xlsm', 'xls', 'ods', 'csv', 'txt', 'tsv', 'pdf', 'docx'];
async function leerArchivo(file) {
  const ext = (file.name.split('.').pop() || '').toLowerCase();
  if (ext === 'pdf') {
    await lib(LIBS.pdf); await lib(LIBS.pdfw);
    const doc = await pdfjsLib.getDocument({ data: new Uint8Array(await file.arrayBuffer()), isEvalSupported: false, disableFontFace: true }).promise;
    const pages = [];
    for (let i = 1; i <= doc.numPages; i++) { const tc = await (await doc.getPage(i)).getTextContent(); pages.push(tc.items.map(t => ({ s: t.str, x: t.transform[4], y: t.transform[5], w: t.width, h: t.height || Math.abs(t.transform[3]) }))); }
    if (!pages.some(p => p.length)) throw new Error('el PDF no tiene texto (parece escaneado). Exporta el PDF desde Excel o Word, o usa el archivo original');
    return [{ name: file.name, rows: C.filasPDF(pages), continuar: true }];
  }
  if (ext === 'docx') {
    await lib(LIBS.docx);
    const r = await mammoth.convertToHtml({ arrayBuffer: await file.arrayBuffer() });
    const dom = new DOMParser().parseFromString(r.value, 'text/html'), rows = [];
    for (const el of dom.body.children) {
      if (el.tagName === 'TABLE') for (const tr of el.querySelectorAll('tr')) rows.push([...tr.children].map(td => td.textContent.trim()));
      else if (el.textContent.trim()) rows.push([el.textContent.trim()]);
    }
    return [{ name: file.name, rows, continuar: true }];
  }
  if (!EXT_OK.includes(ext)) throw new Error('formato .' + ext + ' no admitido. Usa Excel (.xlsx, .xls), .ods, .csv, PDF o Word (.docx)');
  await lib(LIBS.xlsx);
  const wb = ['csv', 'txt', 'tsv'].includes(ext) ? XLSX.read(await file.text(), { type: 'string', raw: false }) : XLSX.read(new Uint8Array(await file.arrayBuffer()), { type: 'array' });
  return wb.SheetNames.map(n => ({ name: n, rows: XLSX.utils.sheet_to_json(wb.Sheets[n], { header: 1, raw: true, defval: '', blankrows: false }).map(r => r.map(v => v instanceof Date ? '' : v)) }));
}
$('#fPlan').onchange = async e => {
  const f = e.target.files[0]; e.target.value = ''; if (!f) return;
  try {
    toast('Leyendo ' + f.name + '…'); const { cursos, avisos } = C.parsePlan(await leerArchivo(f));
    if (!cursos.length) { toast('No se encontraron cursos. El archivo debe tener filas «PRIMER AÑO», «SEGUNDO AÑO»… y, por curso, su nombre seguido de 6 columnas de horas.', true); return; }
    const esps = new Set(cursos.map(c => c.esp));
    abrir(`<h3>Plan leído: ${cursos.length} cursos</h3><p class="muted">${esps.size} especialidades: ${[...esps].map(esc).join(', ')}.</p>${avisos.length ? `<div class="probs no"><ul>${avisos.map(a => `<li>${esc(a)}</li>`).join('')}</ul></div>` : ''}<p class="note">Se reemplazará la lista de cursos. Se conservan docentes, configuración y el horario de los cursos que coincidan.</p><div class="fx"><button class="btn" data-x>Cancelar</button><button class="btn pri" id="pOk">Reemplazar y generar</button></div>`);
    $('#pOk').onclick = () => { cerrar(); cambio(() => { const v = Object.fromEntries(st.cursos.map(c => [c.id, c])); cursos.forEach(c => { const o = v[c.id]; if (o) { c.ses = o.ses; c.docente = o.docente; c.sede = o.sede; } }); st.cursos = cursos; st.asig = C.programar(st).asig; }, 'Plan importado y horario generado'); };
  } catch (er) { toast('No se pudo leer el archivo: ' + (er.message || er), true); }
};
function noDispDesde(t) { const out = []; String(t || '').split(/[;\n]/).forEach(seg => { const d = C.diaIndex(seg); if (d < 0) return; const h = C.horaInicio(seg); const bs = h == null ? st.config.bloques : st.config.bloques.filter(b => b.id === C.bloquePorHora(st.config, h)); bs.forEach(b => out.push(d + '|' + b.id)); }); return [...new Set(out)]; }
$('#fDoc').onchange = async e => {
  const f = e.target.files[0]; e.target.value = ''; if (!f) return;
  try {
    toast('Leyendo ' + f.name + '…'); const sh = await leerArchivo(f); let nuevos = 0, act = 0, lista = [];
    for (const s of sh) {
      const hi = s.rows.findIndex(r => r.some(c => /^nombre/.test(C.norm(c)))); if (hi < 0) continue;
      const H = s.rows[hi].map(C.norm), col = re => H.findIndex(h => re.test(h));
      const ix = { nombre: col(/^nombre/), dni: col(/dni|codigo|documento/), correo: col(/correo|email/), esp: col(/^especialidad/), areas: col(/curso|area/), prog: col(/programa/), max: col(/max|bloques/), nd: col(/no disp|disponib/) };
      for (const r of s.rows.slice(hi + 1)) { const n = C.clean(r[ix.nombre]); if (!n || /^ejemplo/i.test(n)) continue; lista.push({ nombre: n, dni: ix.dni >= 0 ? C.clean(r[ix.dni]) : '', correo: ix.correo >= 0 ? C.clean(r[ix.correo]) : '', especialidad: ix.esp >= 0 ? C.clean(r[ix.esp]) : '', areas: ix.areas >= 0 ? C.clean(r[ix.areas]) : '', programas: ix.prog >= 0 ? C.clean(r[ix.prog]) : '', max: ix.max >= 0 ? parseInt(r[ix.max], 10) || 0 : 0, nodisp: ix.nd >= 0 ? noDispDesde(r[ix.nd]) : [] }); }
      if (lista.length) break;
    }
    if (!lista.length) { toast('No se encontraron docentes. Usa la plantilla (columna «Nombre»).', true); return; }
    cambio(() => lista.forEach(d => { const o = st.docentes.find(x => (d.dni && x.dni === d.dni) || C.norm(x.nombre) === C.norm(d.nombre)); if (o) { Object.assign(o, d); delete o.ejemplo; act++; } else { st.docentes.push(Object.assign({ id: uid() }, d)); nuevos++; } }));
    toast(nuevos + ' docente(s) nuevos y ' + act + ' actualizados. Genera el horario para asignarlos.');
  } catch (er) { toast('No se pudo leer el archivo: ' + (er.message || er), true); }
};
$('#fJson').onchange = async e => {
  const f = e.target.files[0]; e.target.value = ''; if (!f) return;
  try { const o = JSON.parse(await f.text()); if (!valido(o)) throw new Error('no es un respaldo de este sistema'); confirmar('Restaurar respaldo', 'Se reemplazará todo el proyecto actual por el del archivo.', () => cambio(() => { st = o; }, 'Respaldo restaurado'), 'Restaurar'); }
  catch (er) { toast('Archivo no válido: ' + (er.message || er), true); }
};

/* ---------- navegación ---------- */
const TABS = { tablero: renderTablero, horarios: renderHorarios, cursos: renderCursos, docentes: renderDocentes, reportes: renderReportes, ajustes: renderAjustes };
function render() { recompute(); renderTop(); (TABS[view.tab] || renderTablero)(); }
function ir(t) { if (!TABS[t]) t = 'tablero'; view.tab = t; if (location.hash !== '#' + t) { try { history.replaceState(null, '', '#' + t); } catch (e) { location.hash = t; } } render(); window.scrollTo(0, 0); }
$('#tabs').onclick = e => { const b = e.target.closest('[data-t]'); if (b) ir(b.dataset.t); };
$$('[data-go]').forEach(b => b.onclick = () => ir(b.dataset.go));
$('#bGen').onclick = generar; $('#bUndo').onclick = deshacer;
addEventListener('hashchange', () => { const t = location.hash.slice(1); if (TABS[t] && t !== view.tab) { view.tab = t; render(); } });
addEventListener('keydown', e => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z' && !/INPUT|SELECT|TEXTAREA/.test((document.activeElement || {}).tagName)) { e.preventDefault(); deshacer(); } });
view.tab = TABS[location.hash.slice(1)] ? location.hash.slice(1) : 'tablero';
window.App = {
  hooks, esc, toast, abrir, cerrar, confirmar, setEstado, render, estadoInicial, valido,
  get st() { return st; },
  cargar(nuevo, tituloPer) { st = nuevo; hist.length = 0; render(); },
  vacio() { const s = estadoInicial(); s.cursos = []; s.asig = {}; return s; },
  local() { return leerLocal() || estadoInicial(); }
};
render();
if (window.claude && claude.use) { guardar(); conectar(); }
else if (window.Nube) window.Nube.iniciar(window.App);
else guardar();
}
