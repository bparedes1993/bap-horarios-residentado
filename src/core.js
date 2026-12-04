/* Motor de programación: lectura del plan, sesiones, programación automática y conflictos */
(function (G) {
  const DIAS = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo'];
  const AÑOS = { PRIMER: 1, PRIMERO: 1, SEGUNDO: 2, TERCER: 3, TERCERO: 3, CUARTO: 4, QUINTO: 5 };
  const norm = s => String(s == null ? '' : s).normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/ /g, ' ').toLowerCase().replace(/\s+/g, ' ').trim();
  const clean = s => String(s == null ? '' : s).replace(/ /g, ' ').replace(/\s+/g, ' ').trim();
  const titulo = s => clean(s).toLowerCase().replace(/(^|[\s(/-])([a-záéíóúñü])/g, (m, a, b) => a + b.toUpperCase()).replace(/\b(De|Del|La|Las|Los|Y|En|E|A)\b/g, w => w.toLowerCase()).replace(/^./, c => c.toUpperCase());
  const RE_DIA = /(lunes|martes|mi[eé]rcoles|jueves|viernes|s[aá]bado|domingo)/i;
  const RE_COD = /^[A-Z]{1,5}\s*\d{0,3}$/;
  const NO_NOMBRE = ['presencial', 'semipresencial', 'a distancia', 'obligatorio', 'electivo', 'general', 'de especialidad', 'especifico', 'ninguno', 'sincronicas', 'asincronicas', 'total', 'ciclo lecti', 'ciclo lectivo'];
  const esNum = v => typeof v === 'number' || (typeof v === 'string' && /^\s*-?\d+(\.\d+)?\s*$/.test(v.replace(/ /g, '')));
  const num = v => esNum(v) ? Number(String(v).replace(/ /g, '')) : 0;

  function diaIndex(t) { const m = norm(t).match(/(lunes|martes|miercoles|jueves|viernes|sabado|domingo)/); return m ? ['lunes', 'martes', 'miercoles', 'jueves', 'viernes', 'sabado', 'domingo'].indexOf(m[1]) : -1; }
  function horaInicio(t) { const s = norm(t).replace(RE_DIA, ' '); const m = s.match(/(\d{1,2})\s*(?::|-|–|a-?)\s*(\d{1,2})/) || s.match(/(\d{1,2})/); return m ? Number(m[1]) : null; }

  /* Lee hojas [{name, rows:[[valores]]}] y devuelve cursos */
  function parsePlan(sheets) {
    const cursos = []; const avisos = [];
    for (const sh of sheets) {
      let esp = clean(sh.name).replace(/\.(pdf|docx?|csv|xlsx?|ods|txt)$/i, '');
      let anio = 0, n = 0;
      let filaN = -1, pend = null;
      for (const row0 of sh.rows) {
        filaN++;
        const row = [];
        for (let i = 0; i < row0.length; i++) {
          const a = clean(row0[i]), b = clean(row0[i + 1]);
          const mm = a.match(/^(\d{4,6})\s*([A-Z]{1,5}\s*\d{0,3})$/);
          if (/^[A-Z]{2,5}$/.test(a) && /^\d{3}$/.test(b) && a !== 'TOTAL') { row.push(a + ' ' + b); i++; }
          else if (mm) { row.push(mm[1], mm[2]); }
          else row.push(row0[i]);
        }
        const cells = row.map(clean);
        const me = cells.map(c => c.match(/SEGUNDA ESPECIALIDAD (?:PROFESIONAL )?EN ([^:]+)$/i)).find(Boolean);
        if (me) { const e2 = titulo(me[1]); if (e2 !== esp) { esp = e2; anio = 0; } continue; }
        const yr = cells.map(c => { const u = c.toUpperCase(); return u.match(/^(?:CICLO\s*)?(?:\d+\s*)?(PRIMER|PRIMERO|SEGUNDO|TERCER|TERCERO|CUARTO|QUINTO)\s*AÑO\s*$/); }).find(Boolean);
        if (yr) { anio = AÑOS[yr[1]]; continue; }
        if (!anio) continue;
        if (cells.some(c => /^total$/i.test(c))) { if (cells.filter(c => c).length) continue; }
        let iNom = -1;
        for (let i = 0; i < cells.length; i++) {
          const c = cells[i]; if (!c || esNum(c) || c.length < 3) continue;
          if (RE_COD.test(c)) continue;
          const nc = norm(c);
          if (NO_NOMBRE.includes(nc) || nc.startsWith('aprobar') || nc.startsWith('ciclo')) continue;
          if (RE_DIA.test(c) && c.replace(RE_DIA, '').replace(/[\d\s:apm.\-–]/gi, '').length < 3) continue;
          const after = row.slice(i + 1).filter(v => clean(v) !== '' && !(RE_DIA.test(clean(v)) && !esNum(v)));
          if (after.length >= 6 && after.slice(0, 6).every(esNum)) { iNom = i; break; }
        }
        if (iNom < 0) {
          const ult = cursos[cursos.length - 1];
          const codC = cells.find(c => /^[A-Z]{1,5}\s*\d{1,3}$/.test(c));
          if (sh.continuar && codC) {
            const frag = cells.filter(c => c !== codC && !/^0?\d{4,6}$/.test(c)).join(' ');
            if (ult && ult._fila === filaN - 1 && /^S\/C-/.test(ult.codigo)) { ult.codigo = codC.replace(/\s+/g, ' '); if (frag) ult._frag = (ult._frag || '') + ' ' + frag; ult._fila = filaN; }
            else pend = { fila: filaN, cells };
            continue;
          }
          if (sh.continuar && ult && ult._fila === filaN - 1 && cells.length <= 3 && cells.every(c => /^[\d\s:\-–apm.]+$/i.test(c) || RE_DIA.test(c))) { ult._frag = (ult._frag || '') + ' ' + cells.join(' '); continue; }
          if (sh.continuar && ult && ult._fila === filaN - 1 && cells.length && cells.length <= 3 && !cells.some(esNum)) {
            const t = cells.find(c => !/año\.?$|^aprobar|^cursos|ninguno/i.test(c) && !RE_COD.test(c));
            if (t && t.length < 60 && !/total/i.test(t)) { ult.nombre = (ult.nombre + ' ' + t).trim(); ult._fila = filaN; }
          }
          continue;
        }
        let extra = '';
        if (pend && pend.fila === filaN - 1 && !cells.some(c => /^[A-Z]{1,5}\s*\d{1,3}$/.test(c))) { cells.unshift(...pend.cells); row.unshift(...pend.cells); iNom += pend.cells.length; extra = pend.cells.filter(c => !/^[A-Z]{1,5}\s*\d{1,3}$/.test(c) && !/^0?\d{4,6}$/.test(c)).join(' '); }
        pend = null;
        let nombre = cells[iNom], horario = '';
        const hc = cells.find((c, i) => i !== iNom && c && RE_DIA.test(c) && !esNum(c));
        if (hc) horario = hc;
        const dm = nombre.match(/\s+(\d{1,2}\s*(?:[:\-–]|a-?)\s*\d{1,2}\s*(?:pm|am)?\s*)?(lunes|martes|mi[eé]rcoles|jueves|viernes|s[aá]bado|domingo)\b.*$/i) || nombre.match(/\s+(lunes|martes|mi[eé]rcoles|jueves|viernes|s[aá]bado|domingo)\b.*$/i);
        if (dm) { horario = horario || dm[0].trim(); nombre = nombre.slice(0, dm.index).trim(); }
        nombre = nombre.replace(/\s+\d{1,2}\s*[:\-–]\s*\d{1,2}\s*(pm|am)?$/i, '').trim();
        if (sh.continuar) {
          const tk = nombre.split(/\s+/), keep = [], hor = [];
          tk.forEach((t, i) => { if (RE_DIA.test(t) && t.replace(RE_DIA, '').length < 2) hor.push(t); else if (/^[\-–]$/.test(t) && !(/\d/.test(tk[i - 1] || '') || /\d/.test(tk[i + 1] || ''))) keep.push(t); else if (/^([\d:\-–]+|\d{0,2}(pm|am)|a-?|-|–)$/i.test(t) && !/^[IVX]+$/.test(t)) hor.push(t); else keep.push(t); });
          if (keep.length) nombre = keep.join(' ');
          if (hor.length || extra) horario = (horario + ' ' + extra + ' ' + hor.join(' ')).trim();
        }
        const nums = row.slice(iNom + 1).filter(v => clean(v) !== '' && !(RE_DIA.test(clean(v)) && !esNum(v))).slice(0, 6).map(num);
        const [tp, tvs, tva, pp, pvs, pva] = nums;
        let codigo = cells.slice(0, iNom).concat(cells.slice(iNom + 1)).find(c => /^[A-Z]{1,5}\s*\d{1,3}$/.test(c) || c === 'RM') || '';
        codigo = codigo.replace(/\s+/g, ' ');
        if (codigo === 'RM' || !codigo) {
          const nn = norm(nombre);
          if (/salud mental|metodolog|salud publica/.test(nn)) codigo = 'RM ' + anio + '01';
          else { const d3 = cells.slice(0, iNom).find(c => /^\d{3}$/.test(c)); codigo = d3 || ('S/C-' + (++n)); }
        }
        const interno = cells.slice(0, iNom).find(c => /^0?\d{5}$/.test(c)) || '';
        const general = /^RM \d/.test(codigo) || cells.some(c => norm(c) === 'general');
        let modalidad = cells.find(c => ['PRESENCIAL', 'SEMIPRESENCIAL', 'A DISTANCIA'].includes(c.toUpperCase()));
        const pres = tp + pp, virt = tvs + tva + pvs + pva;
        if (!modalidad) modalidad = pres && virt ? 'SEMIPRESENCIAL' : virt ? 'A DISTANCIA' : 'PRESENCIAL';
        const sinc = tp + tvs + pp + pvs;
        const id = (esp + '|' + anio + '|' + codigo + '|' + nombre).replace(/\s+/g, ' ');
        if (cursos.some(c => c.id === id)) continue;
        cursos.push({
          id, esp, anio, codigo, interno: interno.replace(/^0/, ''), nombre: titulo(nombre) === nombre.toUpperCase() ? titulo(nombre) : nombre,
          tipo: general ? 'GENERAL' : 'ESPECIALIDAD', modalidad: modalidad.toUpperCase(),
          hTP: tp, hTVs: tvs, hTVa: tva, hPP: pp, hPVs: pvs, hPVa: pva, total: tp + tvs + tva + pp + pvs + pva,
          ses: sinc > 0 ? 1 : 0, docente: '', sede: '', prefTxt: horario,
          prefDia: horario ? diaIndex(horario) : -1, prefHora: horario ? horaInicio(horario) : null, _fila: filaN
        });
      }
      if (!cursos.some(c => c.esp === esp)) avisos.push('En "' + sh.name + '" no se reconocieron cursos.');
    }
    for (const c of cursos) { if (c._frag) { c.prefTxt = (c.prefTxt + ' ' + c._frag).replace(/\s+/g, ' ').trim(); } if (c.prefTxt) { c.prefDia = diaIndex(c.prefTxt); c.prefHora = c.prefDia >= 0 ? horaInicio(c.prefTxt) : null; } delete c._frag; delete c._fila; c.id = (c.esp + '|' + c.anio + '|' + c.codigo + '|' + c.nombre).replace(/\s+/g, ' '); }
    return { cursos, avisos };
  }

  function configBase() {
    return {
      institucion: 'Residentado Médico', periodo: '2025-1',
      dias: [true, true, true, true, true, true, true],
      bloques: [
        { id: 'b1', ini: '08:00', fin: '12:00', on: true },
        { id: 'b2', ini: '12:00', fin: '16:00', on: true },
        { id: 'b3', ini: '16:00', fin: '20:00', on: false }
      ],
      conjunto: true, usarPref: true, maxDiaGrupo: 2
    };
  }
  const grupoKey = c => c.esp + ' · Año ' + c.anio;

  function slots(cfg) { const out = []; cfg.dias.forEach((on, d) => { if (on) cfg.bloques.forEach(b => { if (b.on) out.push(d + '|' + b.id); }); }); return out; }
  function bloquePorHora(cfg, h) { if (h == null) return null; const b = cfg.bloques.find(b => Number(b.ini.slice(0, 2)) === h || (h < 7 && Number(b.ini.slice(0, 2)) === h + 12)); return b ? b.id : null; }

  /* Construye la lista de sesiones a partir de los cursos */
  function sesiones(st) {
    const cfg = st.config, out = [], shared = {};
    for (const c of st.cursos) {
      const n = Math.max(0, Math.min(14, Number(c.ses) || 0)); if (!n) continue;
      if (c.tipo === 'GENERAL' && cfg.conjunto) {
        const k = 'G|' + c.codigo + '|' + c.anio;
        if (!shared[k]) { shared[k] = { key: k, n, cursos: [], grupos: [], nombre: c.nombre, codigo: c.codigo, anio: c.anio, esp: 'Todas las especialidades', tipo: 'GENERAL', modalidad: c.modalidad, docente: '', sede: '', prefDia: -1, prefHora: null }; }
        const s = shared[k]; s.n = Math.max(s.n, n); s.cursos.push(c.id); s.grupos.push(grupoKey(c)); if (!s.docente && c.docente) s.docente = c.docente; if (!s.sede && c.sede) s.sede = c.sede;
        continue;
      }
      for (let i = 0; i < n; i++) out.push({ sid: c.id + '#' + i, idx: i, n, cursos: [c.id], grupos: [grupoKey(c)], nombre: c.nombre, codigo: c.codigo, anio: c.anio, esp: c.esp, tipo: c.tipo, modalidad: c.modalidad, docente: c.docente, sede: c.sede, prefDia: c.prefDia, prefHora: c.prefHora, practica: c.hPP + c.hPVs > 0 });
    }
    for (const s of Object.values(shared)) for (let i = 0; i < s.n; i++) out.push(Object.assign({}, s, { sid: s.key + '#' + i, idx: i, grupos: [...new Set(s.grupos)], practica: false }));
    return out;
  }

  /* Docentes que pueden dictar una sesión */
  function candidatos(st, s) {
    if (s.docente) return st.docentes.some(d => d.id === s.docente) ? [s.docente] : [];
    const nn = norm(s.nombre), cod = norm(s.codigo);
    return st.docentes.filter(d => {
      if (d.programas && d.programas.trim() && s.tipo !== 'GENERAL') {
        const ps = d.programas.split(/[;,]/).map(norm).filter(Boolean);
        if (!ps.some(p => norm(s.esp).includes(p) || p.includes(norm(s.esp)))) return false;
      }
      const as = String(d.areas || '').split(/[;,]/).map(norm).filter(Boolean);
      return as.some(a => nn.includes(a) || a === cod);
    }).map(d => d.id);
  }
  const noDisp = (d, slot) => !!(d && d.nodisp && d.nodisp.includes(slot));

  /* Programación automática */
  function programar(st, opts) {
    opts = Object.assign({ respetarBloqueados: true }, opts || {});
    const cfg = st.config, S = sesiones(st), SL = slots(cfg);
    const docs = Object.fromEntries(st.docentes.map(d => [d.id, d]));
    const grp = {}, doc = {}, carga = {}, cursoDia = {}, grpDia = {};
    const asig = {};
    const ocupa = (s, a) => {
      for (const g of s.grupos) { (grp[g] = grp[g] || {})[a.slot] = s.sid; const d = a.slot.split('|')[0]; (grpDia[g] = grpDia[g] || {})[d] = ((grpDia[g] || {})[d] || 0) + 1; }
      if (a.doc) { (doc[a.doc] = doc[a.doc] || {})[a.slot] = s.sid; carga[a.doc] = (carga[a.doc] || 0) + 1; }
      const ck = s.cursos[0] + '|' + a.slot.split('|')[0]; cursoDia[ck] = (cursoDia[ck] || 0) + 1;
      asig[s.sid] = a;
    };
    const libera = (s) => {
      const a = asig[s.sid]; if (!a) return;
      for (const g of s.grupos) { delete grp[g][a.slot]; grpDia[g][a.slot.split('|')[0]]--; }
      if (a.doc) { delete doc[a.doc][a.slot]; carga[a.doc]--; }
      cursoDia[s.cursos[0] + '|' + a.slot.split('|')[0]]--;
      delete asig[s.sid];
    };
    const libre = (s, slot, d) => {
      for (const g of s.grupos) if (grp[g] && grp[g][slot]) return false;
      if (d) { const D = docs[d]; if (noDisp(D, slot)) return false; if (doc[d] && doc[d][slot]) return false; if (D.max && (carga[d] || 0) >= D.max) return false; }
      return true;
    };
    const cands = {}; S.forEach(s => cands[s.sid] = candidatos(st, s));
    const pendientes = [];
    for (const s of S) {
      const prev = st.asig[s.sid];
      if (opts.respetarBloqueados && prev && prev.lock && SL.includes(prev.slot) && libre(s, prev.slot, prev.doc && docs[prev.doc] ? prev.doc : '')) ocupa(s, { slot: prev.slot, doc: prev.doc && docs[prev.doc] ? prev.doc : '', lock: true });
      else pendientes.push(s);
    }
    const deseo = {};
    for (const s of S) if (cfg.usarPref && s.prefDia >= 0) { const pb = bloquePorHora(cfg, s.prefHora) || (cfg.bloques.find(b => b.on) || {}).id; for (const g of s.grupos) { const k = g + '@' + s.prefDia + '|' + pb; (deseo[k] = deseo[k] || []).push(s.sid); } }
    const costo = (s, slot, d) => {
      const [di, b] = slot.split('|'), dn = Number(di);
      let c = dn * 0.6 + cfg.bloques.findIndex(x => x.id === b) * 1.5;
      if (cfg.usarPref && s.prefDia >= 0) { const pb = bloquePorHora(cfg, s.prefHora); if (dn === s.prefDia) c -= 40; if (dn === s.prefDia && (!pb || pb === b)) c -= 40; }
      c += (cursoDia[s.cursos[0] + '|' + di] || 0) * 60;
      for (const g of s.grupos) { const w = deseo[g + '@' + slot]; if (w && w.some(x => x !== s.sid && !asig[x])) c += 70; const k = (grpDia[g] || {})[di] || 0; c += k * 6; if (cfg.maxDiaGrupo && k >= cfg.maxDiaGrupo) c += 25; }
      if (d) c += (carga[d] || 0) * 3; else if (cands[s.sid].length) c += 300;
      return c;
    };
    const opciones = (s) => {
      const ds = cands[s.sid]; const out = [];
      const lista = s.docente ? ds : ds.concat(['']);
      for (const slot of SL) for (const d of lista) if (libre(s, slot, d)) out.push({ slot, doc: d });
      return out;
    };
    let resto = pendientes.slice();
    while (resto.length) {
      let best = null, bo = null, bi = -1;
      for (let i = 0; i < resto.length; i++) {
        const o = opciones(resto[i]);
        const peso = o.length - resto[i].grupos.length * 3;
        if (!best || peso < bo.peso) { best = resto[i]; bo = { o, peso }; bi = i; if (!o.length) break; }
      }
      resto.splice(bi, 1);
      if (!bo.o.length) continue;
      bo.o.sort((x, y) => costo(best, x.slot, x.doc) - costo(best, y.slot, y.doc));
      ocupa(best, { slot: bo.o[0].slot, doc: bo.o[0].doc });
    }
    /* reparación: mover una sesión que bloquea */
    const sMap = Object.fromEntries(S.map(s => [s.sid, s]));
    for (let pasada = 0; pasada < 2; pasada++) for (const s of S) {
      if (asig[s.sid]) continue;
      const lista = s.docente ? cands[s.sid] : cands[s.sid].concat(['']);
      let hecho = false;
      for (const slot of SL) {
        for (const d of lista) {
          if (d && (noDisp(docs[d], slot) || (docs[d].max && (carga[d] || 0) >= docs[d].max))) continue;
          const bloq = new Set(); s.grupos.forEach(g => { if (grp[g] && grp[g][slot]) bloq.add(grp[g][slot]); }); if (d && doc[d] && doc[d][slot]) bloq.add(doc[d][slot]);
          if (bloq.size !== 1) continue; const bs = sMap[[...bloq][0]]; const ba = asig[bs.sid]; if (ba.lock) continue;
          libera(bs);
          if (!libre(s, slot, d)) { ocupa(bs, ba); continue; }
          ocupa(s, { slot, doc: d });
          const o = opciones(bs).filter(x => x.slot !== slot).sort((x, y) => costo(bs, x.slot, x.doc) - costo(bs, y.slot, y.doc));
          if (o.length) { ocupa(bs, o[0]); hecho = true; break; }
          libera(s); ocupa(bs, ba);
        }
        if (hecho) break;
      }
    }
    const nuevo = {};
    for (const s of S) if (asig[s.sid]) nuevo[s.sid] = { slot: asig[s.sid].slot, doc: asig[s.sid].doc || '', lock: !!asig[s.sid].lock };
    return { asig: nuevo, total: S.length, asignadas: Object.keys(nuevo).length };
  }

  /* Detección de conflictos */
  function conflictos(st) {
    const cfg = st.config, S = sesiones(st), SL = new Set(slots(cfg)), out = [];
    const docs = Object.fromEntries(st.docentes.map(d => [d.id, d]));
    const grp = {}, doc = {}, carga = {}, cd = {};
    const etq = slot => { const [d, b] = slot.split('|'); const B = cfg.bloques.find(x => x.id === b); return DIAS[d] + ' ' + (B ? B.ini + '–' + B.fin : ''); };
    for (const s of S) {
      const a = st.asig[s.sid];
      if (!a || !a.slot) { out.push({ tipo: 'Sin horario', grave: true, sids: [s.sid], detalle: s.nombre + ' (' + (s.grupos.length > 2 ? s.grupos.length + ' grupos' : s.grupos.join(', ')) + ') no tiene día ni bloque.' + (s.docente ? ' Revisa la disponibilidad y la carga máxima de su docente fijo.' : ' Puede faltar espacio: activa más días o bloques.') }); continue; }
      if (!SL.has(a.slot)) out.push({ tipo: 'Fuera de jornada', grave: true, sids: [s.sid], detalle: s.nombre + ' está en ' + etq(a.slot) + ', que está desactivado.' });
      for (const g of s.grupos) ((grp[g] = grp[g] || {})[a.slot] = grp[g][a.slot] || []).push(s);
      if (a.doc && docs[a.doc]) {
        ((doc[a.doc] = doc[a.doc] || {})[a.slot] = doc[a.doc][a.slot] || []).push(s);
        carga[a.doc] = (carga[a.doc] || 0) + 1;
        if (noDisp(docs[a.doc], a.slot)) out.push({ tipo: 'Docente no disponible', grave: true, sids: [s.sid], detalle: docs[a.doc].nombre + ' no está disponible el ' + etq(a.slot) + ' (' + s.nombre + ').' });
      } else if (!a.doc) out.push({ tipo: 'Sin docente', grave: false, sids: [s.sid], detalle: s.nombre + ' · ' + s.grupos.join(', ') + ' · ' + etq(a.slot) });
      const k = s.cursos[0] + '|' + a.slot.split('|')[0]; (cd[k] = cd[k] || []).push(s);
    }
    for (const g in grp) for (const sl in grp[g]) if (grp[g][sl].length > 1) out.push({ tipo: 'Cruce de grupo', grave: true, sids: grp[g][sl].map(s => s.sid), detalle: g + ' tiene ' + grp[g][sl].length + ' cursos el ' + etq(sl) + ': ' + grp[g][sl].map(s => s.nombre).join(' / ') + '.' });
    for (const d in doc) for (const sl in doc[d]) if (doc[d][sl].length > 1) out.push({ tipo: 'Cruce de docente', grave: true, sids: doc[d][sl].map(s => s.sid), detalle: docs[d].nombre + ' dicta ' + doc[d][sl].length + ' sesiones el ' + etq(sl) + ': ' + doc[d][sl].map(s => s.nombre + ' (' + s.grupos.join(', ') + ')').join(' / ') + '.' });
    for (const d in carga) if (docs[d].max && carga[d] > docs[d].max) out.push({ tipo: 'Exceso de carga', grave: true, sids: Object.values(doc[d]).flat().map(s => s.sid), detalle: docs[d].nombre + ' tiene ' + carga[d] + ' bloques; su máximo es ' + docs[d].max + '.' });
    for (const k in cd) if (cd[k].length > 1) out.push({ tipo: 'Mismo curso el mismo día', grave: false, sids: cd[k].map(s => s.sid), detalle: cd[k][0].nombre + ' (' + cd[k][0].grupos[0] + ') se repite ' + cd[k].length + ' veces el mismo día.' });
    const orden = { 'Cruce de grupo': 0, 'Cruce de docente': 1, 'Docente no disponible': 2, 'Exceso de carga': 3, 'Fuera de jornada': 4, 'Sin horario': 5, 'Sin docente': 6, 'Mismo curso el mismo día': 7 };
    out.sort((a, b) => orden[a.tipo] - orden[b.tipo]);
    return out;
  }


  /* Reconstruye filas y celdas a partir del texto de un PDF: pages = [[{s, x, y, w, h}]] */
  function filasPDF(pages) {
    const rows = [];
    for (const items of pages) {
      const its = items.filter(i => i.s && i.s.trim()).sort((a, b) => b.y - a.y || a.x - b.x);
      const lineas = [];
      for (const it of its) {
        const tol = Math.max(2, (it.h || 8) * 0.45);
        let L = lineas.find(l => Math.abs(l.y - it.y) <= tol);
        if (!L) { L = { y: it.y, items: [] }; lineas.push(L); }
        L.items.push(it);
      }
      lineas.sort((a, b) => b.y - a.y);
      for (const L of lineas) {
        L.items.sort((a, b) => a.x - b.x);
        const cells = []; let prev = null;
        for (const it of L.items) {
          const gap = prev ? it.x - (prev.x + prev.w) : 99;
          const esp = Math.max(1.5, (it.h || 8) * 0.55);
          const soloNum = /^\s*-?\d+([.,]\d+)?\s*$/;
          if (prev && gap < esp && !(soloNum.test(it.s) && soloNum.test(cells[cells.length - 1]))) cells[cells.length - 1] += (gap > 0.5 && !/\s$/.test(cells[cells.length - 1]) && !/^\s/.test(it.s) ? ' ' : '') + it.s;
          else cells.push(it.s);
          prev = it;
        }
        rows.push(cells.map(c => c.replace(/\s+/g, ' ').trim()).filter(c => c !== ''));
      }
    }
    return rows;
  }

  G.Core = { filasPDF, DIAS, norm, clean, titulo, parsePlan, configBase, grupoKey, slots, sesiones, candidatos, programar, conflictos, bloquePorHora, diaIndex, horaInicio };
})(typeof window !== 'undefined' ? window : globalThis);
