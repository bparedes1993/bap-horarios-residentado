const ExcelJS = require('exceljs');
require('../src/core.js');
const C = globalThis.Core;
function cellVal(v) {
  if (v == null) return '';
  if (typeof v === 'object') {
    if (v instanceof Date) return '';
    if ('result' in v) return v.result == null ? '' : v.result;
    if (v.richText) return v.richText.map(t => t.text).join('');
    if ('text' in v) return v.text;
    if ('formula' in v || 'sharedFormula' in v) return '';
    return '';
  }
  return v;
}
(async () => {
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.readFile(process.argv[2]);
  const sheets = wb.worksheets.map(ws => { const rows = []; ws.eachRow({ includeEmpty: false }, r => { const a = []; for (let i = 1; i <= Math.min(ws.columnCount, 25); i++) a.push(cellVal(r.getCell(i).value)); rows.push(a); }); return { name: ws.name, rows }; });
  const { cursos, avisos } = C.parsePlan(sheets);
  console.log('cursos', cursos.length, avisos);
  const byEsp = {}; cursos.forEach(c => { byEsp[c.esp] = byEsp[c.esp] || [0, 0, 0]; byEsp[c.esp][c.anio - 1]++; });
  console.log(byEsp);
  if (process.argv[3] === 'list') cursos.forEach(c => console.log(c.esp.slice(0, 18), c.anio, c.codigo, '|', c.nombre, '|', c.tipo, c.modalidad, c.total, 'ses', c.ses, 'pref', c.prefTxt, c.prefDia, c.prefHora));
  require('fs').writeFileSync('/tmp/cursos-prueba.json', JSON.stringify(cursos));
  const st = { config: C.configBase(), cursos, docentes: [], asig: {} };
  let t = Date.now(); let r = C.programar(st); console.log('sin docentes', r.asignadas, '/', r.total, Date.now() - t, 'ms');
  st.asig = r.asig; let cf = C.conflictos(st); const cnt = {}; cf.forEach(c => cnt[c.tipo] = (cnt[c.tipo] || 0) + 1); console.log(cnt);
  // prefs respected?
  const S = C.sesiones(st); let pm = 0, pt = 0; S.forEach(s => { if (s.prefDia >= 0) { pt++; if (st.asig[s.sid] && +st.asig[s.sid].slot.split('|')[0] === s.prefDia) pm++; } }); console.log('pref dia respetada', pm, '/', pt);
  // docentes de prueba
  const areas = {}; cursos.forEach(c => { const k = c.nombre.replace(/\s+(I{1,3}|IV)$/, ''); areas[k] = (areas[k] || 0) + 1; });
  st.docentes = Object.keys(areas).map((a, i) => ({ id: 'd' + i, nombre: 'Docente ' + a, areas: a, programas: '', max: 6, nodisp: i % 3 === 0 ? ['0|b1', '6|b1', '6|b2'] : [] }));
  t = Date.now(); r = C.programar(st); console.log('con docentes', st.docentes.length, r.asignadas, '/', r.total, Date.now() - t, 'ms');
  st.asig = r.asig; cf = C.conflictos(st); const cnt2 = {}; cf.forEach(c => cnt2[c.tipo] = (cnt2[c.tipo] || 0) + 1); console.log(cnt2);
  cf.filter(c => c.tipo !== 'Sin docente').slice(0, 8).forEach(c => console.log(' -', c.tipo, c.detalle));
  // tight docentes: one docente for all 'Curso de la Especialidad'
  st.docentes.push({ id: 'dx', nombre: 'Coord', areas: 'Curso de la Especialidad', programas: '', max: 40, nodisp: [] });
  st.docentes = st.docentes.filter(d => !/Curso de la Especialidad/.test(d.areas) || d.id === 'dx');
  r = C.programar(st); st.asig = r.asig; cf = C.conflictos(st); const c3 = {}; cf.forEach(c => c3[c.tipo] = (c3[c.tipo] || 0) + 1); console.log('coord unico', r.asignadas, '/', r.total, c3);
})();
