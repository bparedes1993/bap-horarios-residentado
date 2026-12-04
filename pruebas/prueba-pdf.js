require('../src/core.js'); const C=globalThis.Core;
(async()=>{
const pdfjs=require('pdfjs-dist/legacy/build/pdf.js');
const data=new Uint8Array(require('fs').readFileSync(process.argv[2]));
const doc=await pdfjs.getDocument({data,disableWorker:true}).promise;
const pages=[];
for(let i=1;i<=doc.numPages;i++){const pg=await doc.getPage(i);const tc=await pg.getTextContent();pages.push(tc.items.map(t=>({s:t.str,x:t.transform[4],y:t.transform[5],w:t.width,h:t.height||Math.abs(t.transform[3])})));}
const rows=C.filasPDF(pages);
if(process.argv[3]) rows.slice(0,40).forEach(r=>console.log(JSON.stringify(r)));
const {cursos,avisos}=C.parsePlan([{name:'plan.pdf',rows,continuar:true}]);
const ref=JSON.parse(require('fs').readFileSync(__dirname + '/../datos/cursos.json'));
console.log('pdf cursos',cursos.length,'ref',ref.length,avisos);
const ids=new Set(cursos.map(c=>c.esp+'|'+c.anio+'|'+c.codigo+'|'+c.total));
const miss=ref.filter(c=>!ids.has(c.esp+'|'+c.anio+'|'+c.codigo+'|'+c.total));console.log('faltan',miss.length,miss.slice(0,8).map(c=>c.esp+' '+c.anio+' '+c.codigo+' '+c.nombre));
const refids=new Set(ref.map(c=>c.esp+'|'+c.anio+'|'+c.codigo+'|'+c.total));
console.log('extra',cursos.filter(c=>!refids.has(c.esp+'|'+c.anio+'|'+c.codigo+'|'+c.total)).slice(0,8).map(c=>c.esp+' '+c.anio+' '+c.codigo+' '+c.nombre+' '+c.total));
const rk=Object.fromEntries(ref.map(c=>[c.esp+'|'+c.anio+'|'+c.codigo,c]));cursos.forEach(c=>{const r=rk[c.esp+'|'+c.anio+'|'+c.codigo]; if(r&&(r.prefDia!==c.prefDia||r.nombre!==c.nombre)) console.log('dif',c.codigo,JSON.stringify(c.nombre),JSON.stringify(r.nombre),c.prefTxt,'|',r.prefTxt)});
const pm=cursos.filter(c=>c.prefDia>=0).length;console.log('prefs',pm,'ref',ref.filter(c=>c.prefDia>=0).length);
})();
