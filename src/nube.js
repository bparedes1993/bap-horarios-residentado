/* Modo web: portada comercial, cuentas, instituciones, periodos, equipo, licencias y guardado en Supabase */
window.Nube = (function () {
  const CFG = {
    url: 'https://dmmbisaeqvthzfsqimqc.supabase.co',
    key: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImRtbWJpc2FlcXZ0aHpmc3FpbXFjIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTYwNjY5OTIsImV4cCI6MjExMTY0Mjk5Mn0.hS6kny0JZws-SDU2wJY8qVjmrCqkK8LFRYSR7EY4wpU',
    lib: 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.45.4/dist/umd/supabase.js'
  };
  const $ = s => document.querySelector(s);
  const LSI = 'rh-inst', LSP = 'rh-proy';
  let A = null, sb = null, user = null, esSuper = false;
  let inst = null, rol = null, proy = null;          // institución, rol y proyecto abiertos
  let ultimoCorreo = '', tReenvio = 0;
  let tG = null, guardando = false, pendiente = null, cfgPub = {}, recuperando = /type=recovery/.test(location.hash), hook = null;
  const esc = s => A.esc(s);
  const ls = { get: k => { try { return localStorage.getItem(k); } catch (e) { return null; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch (e) { } } };
  const msgErr = e => { const m = (e && (e.message || e.error_description)) || String(e); return /Invalid login/i.test(m) ? 'Correo o contraseña incorrectos.' : /Email not confirmed/i.test(m) ? 'Tu correo aún no está confirmado. Revisa tu bandeja (y la carpeta de spam).' : /already registered/i.test(m) ? 'Ese correo ya tiene una cuenta. Ingresa o recupera tu contraseña.' : /Password should be/i.test(m) ? 'La contraseña debe tener al menos 6 caracteres.' : /rate limit|only request this after|security purposes/i.test(m) ? 'Espera un minuto antes de pedir otro correo.' : /Failed to fetch|NetworkError/i.test(m) ? 'Sin conexión con el servidor. Revisa tu internet.' : m; };
  const diasRest = i => { const h = new Date(); h.setHours(0, 0, 0, 0); return Math.round((new Date(i.vence + 'T00:00:00') - h) / 864e5); };
  const activa = i => i && i.plan !== 'suspendido' && diasRest(i) >= 0;
  const PLAN = { prueba: 'Prueba gratuita', basico: 'Plan básico', institucional: 'Plan institucional', suspendido: 'Suspendido' };

  function lib() { return new Promise((ok, ko) => { if (window.supabase) return ok(); const s = document.createElement('script'); s.src = CFG.lib; s.onload = ok; s.onerror = () => ko(new Error('No se pudo cargar el servicio de cuentas. Revisa tu conexión.')); document.head.appendChild(s); }); }
  const portada = on => { document.body.classList.toggle('con-portada', on); if (on) window.scrollTo(0, 0); };

  /* ---------- portada ---------- */
  function vistaPortada() { portada(true); precios(); formAuth('ingreso'); }
  function precios() {
    const c = cfgPub.contacto ? `<p class="pt-cont">${esc(cfgPub.contacto)}</p>` : '';
    $('#pt-precios').innerHTML = `<div class="pt-plan"><h3>Prueba gratuita</h3><p class="pt-big">30 días</p><p>Todas las funciones, hasta 3 usuarios por institución. Sin tarjeta.</p><button class="btn pri" data-pt="registro">Empezar gratis</button></div>
      <div class="pt-plan alt"><h3>Plan institucional</h3><p class="pt-big">${cfgPub.precios ? esc(cfgPub.precios) : 'A medida'}</p><p>Licencia anual por institución, más usuarios y acompañamiento para cargar el plan y los docentes.</p>${c || '<p class="pt-cont">Solicítalo desde tu cuenta cuando termine la prueba.</p>'}</div>`;
  }
  function formAuth(modo, aviso) {
    const t = { ingreso: 'Ingresar', registro: 'Crear cuenta gratis', olvido: 'Recuperar contraseña', nueva: 'Nueva contraseña' }[modo];
    $('#pt-auth').innerHTML = `
      <div class="pt-tabs">${modo === 'nueva' ? '' : `<button data-pt="ingreso" aria-pressed="${modo === 'ingreso'}">Ingresar</button><button data-pt="registro" aria-pressed="${modo === 'registro'}">Crear cuenta</button>`}</div>
      <h3>${t}</h3>
      ${aviso ? `<div class="probs ${aviso.ok ? 'ok' : 'no'}">${esc(aviso.t)}</div>` : ''}
      <form id="ptF" novalidate>
        ${modo !== 'nueva' ? `<label>Correo<input type="email" id="ptE" autocomplete="email" required value="${esc(ultimoCorreo)}"></label>` : ''}
        ${modo !== 'olvido' ? `<label>Contraseña<input type="password" id="ptP" autocomplete="${modo === 'ingreso' ? 'current-password' : 'new-password'}" minlength="6" required></label>` : ''}
        <button class="btn pri" type="submit" style="width:100%;justify-content:center">${modo === 'ingreso' ? 'Ingresar' : modo === 'registro' ? 'Crear cuenta y empezar la prueba' : modo === 'olvido' ? 'Enviar enlace' : 'Guardar contraseña'}</button>
      </form>
      ${modo === 'ingreso' ? '<button class="lnk" data-pt="olvido">Olvidé mi contraseña</button>' : modo === 'olvido' ? '<button class="lnk" data-pt="ingreso">Volver a ingresar</button>' : ''}
      ${modo === 'registro' ? '<p class="note">Te enviaremos un correo para confirmar tu cuenta.</p>' : ''}`;
    $('#ptF').onsubmit = async e => {
      e.preventDefault();
      const em = $('#ptE') ? $('#ptE').value.trim().toLowerCase() : '', pw = $('#ptP') ? $('#ptP').value : '';
      if (em) ultimoCorreo = em;
      if (modo !== 'nueva' && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(em)) return formAuth(modo, { t: 'Escribe un correo válido.' });
      if (modo !== 'olvido' && pw.length < 6) return formAuth(modo, { t: 'La contraseña debe tener al menos 6 caracteres.' });
      const b = $('#ptF button'); b.disabled = true; b.textContent = 'Un momento…';
      try {
        await lib(); cliente();
        const vuelta = location.origin + location.pathname;
        if (modo === 'ingreso') { const { error } = await sb.auth.signInWithPassword({ email: em, password: pw }); if (error) { if (/not confirmed/i.test(error.message || '')) return pendienteConfirmar(em, false); throw error; } }
        else if (modo === 'registro') {
          const { data, error } = await sb.auth.signUp({ email: em, password: pw, options: { emailRedirectTo: vuelta, data: { app: 'horarios-rm' } } }); if (error) throw error;
          if (data.user && Array.isArray(data.user.identities) && data.user.identities.length === 0) return formAuth('ingreso', { t: 'Ese correo ya tiene una cuenta, por eso no se envió ningún correo. Ingresa con tu contraseña o usa «Olvidé mi contraseña».' });
          if (!data.session) { tReenvio = Date.now(); return pendienteConfirmar(em, true); }
        } else if (modo === 'olvido') { const { error } = await sb.auth.resetPasswordForEmail(em, { redirectTo: vuelta }); if (error) throw error; return formAuth('ingreso', { ok: true, t: 'Si el correo tiene una cuenta, te llegará un enlace para crear una nueva contraseña.' }); }
        else { const { error } = await sb.auth.updateUser({ password: pw }); if (error) throw error; recuperando = false; try { history.replaceState(null, '', location.pathname); } catch (x) { } A.toast('Contraseña actualizada'); entrar(); }
      } catch (er) { formAuth(modo, { t: msgErr(er) }); }
    };
  }

  function pendienteConfirmar(em, recien) {
    const cont = cfgPub.contacto ? esc(cfgPub.contacto) : 'el proveedor del sistema';
    $('#pt-auth').innerHTML = `<h3>Confirma tu correo</h3>
      <div class="probs ${recien ? 'ok' : 'no'}">${recien ? 'Cuenta creada. Te enviamos un enlace de confirmación a' : 'Tu cuenta existe pero aún no está confirmada. El enlace se envió a'} <b>${esc(em)}</b>.</div>
      <ol class="ayuda"><li>Abre el correo de <b>Supabase Auth</b> (remitente <i>noreply@mail.app.supabase.io</i>) y pulsa <b>Confirm your mail</b>.</li>
      <li>Si no aparece en 2 o 3 minutos, revisa <b>Spam</b>, <b>Promociones</b> o <b>Notificaciones</b>.</li>
      <li>Después vuelve aquí y pulsa <b>Ingresar</b>.</li></ol>
      <button class="btn pri" id="ptRe" style="width:100%;justify-content:center">Reenviar correo de confirmación</button>
      <p class="note" id="ptReN"></p>
      <p class="note">¿Escribiste mal el correo? <button class="lnk" data-pt="registro">Crear la cuenta de nuevo</button>. ¿Pasaron más de 10 minutos y nada? Escribe a ${cont} y tu cuenta se activa manualmente.</p>
      <button class="lnk" data-pt="ingreso">Ya confirmé: ingresar</button>`;
    const b = $('#ptRe'), n = $('#ptReN');
    const tick = () => { const r = 60 - Math.floor((Date.now() - tReenvio) / 1000); if (r > 0) { b.disabled = true; b.textContent = 'Reenviar correo (' + r + ' s)'; setTimeout(tick, 1000); } else { b.disabled = false; b.textContent = 'Reenviar correo de confirmación'; } };
    tick();
    b.onclick = async () => {
      b.disabled = true;
      try { await lib(); cliente(); const { error } = await sb.auth.resend({ type: 'signup', email: em, options: { emailRedirectTo: location.origin + location.pathname } }); if (error) throw error; tReenvio = Date.now(); n.textContent = 'Correo reenviado a ' + em + '. Revisa también spam.'; }
      catch (e) { n.textContent = msgErr(e); }
      tick();
    };
  }

  /* ---------- sesión ---------- */
  function cliente() {
    if (sb) return sb;
    sb = window.supabase.createClient(CFG.url, CFG.key, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true } });
    sb.auth.onAuthStateChange((ev, ses) => {
      if (ev === 'PASSWORD_RECOVERY') { recuperando = true; portada(true); precios(); formAuth('nueva'); return; }
      if (recuperando) return;
      if (ev === 'SIGNED_IN' && ses && (!user || user.id !== ses.user.id)) { user = ses.user; entrar(); }
      if (ev === 'SIGNED_OUT') { user = null; salirLocal(); }
    });
    return sb;
  }
  async function entrar() {
    const { data: { user: u } } = await sb.auth.getUser(); if (!u) return vistaPortada();
    user = u; A.hooks.guardar = hook; A.setEstado('Conectando…');
    try {
      await sb.rpc('rh_aceptar_invitaciones');
      const r = await sb.rpc('rh_es_super'); esSuper = !!r.data;
      await elegirInstitucion();
    } catch (e) { A.toast(msgErr(e), true); }
  }
  async function misInstituciones() {
    const { data, error } = await sb.from('rh_miembros').select('rol, inst:rh_instituciones(id,nombre,plan,vence,max_usuarios)').eq('user_id', user.id);
    if (error) throw error; return (data || []).filter(x => x.inst);
  }
  async function elegirInstitucion(forzar) {
    const L = await misInstituciones();
    if (!L.length) return crearInstitucion(true);
    const pref = L.find(x => x.inst.id === ls.get(LSI));
    if (L.length === 1 || (pref && !forzar)) return abrirInstitucion(pref || L[0]);
    portada(false);
    A.abrir(`<h3>Elige la institución</h3><ul class="dl">${L.map((x, i) => `<li><button data-i="${i}"><span>${esc(x.inst.nombre)}</span><small>${esc(PLAN[x.inst.plan])} · ${esc(x.rol)}</small></button></li>`).join('')}</ul><div class="fx"><button class="btn" id="nuI">Crear otra institución</button></div>`);
    document.querySelectorAll('#dlgIn [data-i]').forEach(b => b.onclick = () => { A.cerrar(); abrirInstitucion(L[+b.dataset.i]); });
    $('#nuI').onclick = () => crearInstitucion(false);
  }
  function crearInstitucion(primera) {
    portada(false);
    A.abrir(`<h3>${primera ? 'Bienvenido. Registra tu institución' : 'Nueva institución'}</h3><p class="muted">Empiezas con 30 días de prueba gratuita, todas las funciones y hasta 3 usuarios.</p>
      <div class="form" style="margin-top:10px"><label class="w">Nombre de la institución o sede<input type="text" id="niN" placeholder="Ej.: Hospital Nacional … · Residentado Médico"></label></div>
      <div class="fx">${primera ? '<button class="btn" id="niS">Salir</button>' : '<button class="btn" data-x>Cancelar</button>'}<button class="btn pri" id="niOk">Crear y empezar</button></div>`);
    if ($('#niS')) $('#niS').onclick = salir;
    $('#niOk').onclick = async () => {
      const n = $('#niN').value.trim(); if (n.length < 2) { A.toast('Escribe el nombre de la institución', true); return; }
      const { data, error } = await sb.rpc('rh_crear_institucion', { p_nombre: n });
      if (error) { A.toast(msgErr(error), true); return; }
      A.cerrar(); ls.set(LSI, data);
      const L = await misInstituciones(); const x = L.find(y => y.inst.id === data); if (x) abrirInstitucion(x, true);
    };
  }
  async function abrirInstitucion(x, nueva) {
    inst = x.inst; rol = x.rol; ls.set(LSI, inst.id); portada(false); barra();
    const { data, error } = await sb.from('rh_proyectos').select('id,nombre,version,actualizado').eq('inst_id', inst.id).order('actualizado', { ascending: false });
    if (error) { A.toast(msgErr(error), true); return; }
    if (!data.length) { if (puede()) return nuevoPeriodo(true); A.cargar(A.vacio()); A.setEstado('Sin periodos todavía', 'warn'); return; }
    const pref = data.find(p => p.id === ls.get(LSP)) || data[0];
    abrirPeriodo(pref.id);
  }
  async function abrirPeriodo(id) {
    A.setEstado('Cargando periodo…');
    const { data, error } = await sb.from('rh_proyectos').select('id,nombre,version,datos,actualizado').eq('id', id).single();
    if (error) { A.toast(msgErr(error), true); return; }
    proy = { id: data.id, nombre: data.nombre, version: data.version };
    ls.set(LSP, data.id);
    A.cargar(A.valido(data.datos) ? data.datos : A.vacio());
    A.setEstado('Guardado en la nube', 'ok'); barra();
  }

  /* ---------- guardado ---------- */
  function puede() { return rol && rol !== 'lector' && activa(inst); }
  function motivo() { return !activa(inst) ? (inst.plan === 'suspendido' ? 'La licencia de la institución está suspendida: solo lectura.' : 'El periodo de uso terminó: solo lectura. Renueva la licencia para seguir editando.') : 'Tu rol es de solo lectura.'; }
  function programarGuardado(st) {
    if (!proy) return;
    pendiente = st; A.setEstado('Guardando…'); clearTimeout(tG); tG = setTimeout(subir, 1500);
  }
  async function subir(forzar) {
    if (guardando || !pendiente || !proy) return;
    guardando = true; const st = pendiente; pendiente = null;
    try {
      let q = sb.from('rh_proyectos').update({ datos: st, version: proy.version + 1 }).eq('id', proy.id);
      if (!forzar) q = q.eq('version', proy.version);
      const { data, error } = await q.select('version');
      if (error) throw error;
      if (!data.length) { conflicto(st); return; }
      proy.version = data[0].version;
      A.setEstado('Guardado en la nube', 'ok');
    } catch (e) { pendiente = pendiente || st; A.setEstado('No se pudo guardar; reintentando…', 'warn'); setTimeout(() => subir(), 8000); }
    finally { guardando = false; if (pendiente) { clearTimeout(tG); tG = setTimeout(subir, 800); } }
  }
  async function conflicto(st) {
    const { data } = await sb.from('rh_proyectos').select('version,actualizado').eq('id', proy.id).single();
    A.setEstado('Otro usuario guardó cambios', 'warn');
    A.abrir(`<h3>Alguien más modificó este periodo</h3><p class="muted">Otra persona de tu institución guardó cambios${data ? ' a las ' + new Date(data.actualizado).toLocaleTimeString('es-PE', { hour: '2-digit', minute: '2-digit' }) : ''}. ¿Qué versión quieres conservar?</p><div class="fx"><button class="btn" id="cfR">Cargar la suya (descarto mis cambios)</button><button class="btn pri" id="cfM">Guardar la mía encima</button></div>`);
    $('#cfR').onclick = () => { A.cerrar(); abrirPeriodo(proy.id); };
    $('#cfM').onclick = () => { A.cerrar(); if (data) proy.version = data.version; pendiente = st; subir(true); };
  }

  /* ---------- barra de cuenta ---------- */
  function barra() {
    const el = $('#cuenta'); if (!el) return;
    if (!user) { el.innerHTML = `<span class="tag k-teo">Modo demo</span><button class="btn sm" id="cuReg">Crear cuenta gratis</button><button class="btn sm" id="cuIn">Ingresar</button>`; $('#cuReg').onclick = () => { vistaPortada(); formAuth('registro'); }; $('#cuIn').onclick = () => { vistaPortada(); formAuth('ingreso'); }; $('#aviso').innerHTML = ''; return; }
    if (!inst) { el.innerHTML = ''; return; }
    const d = diasRest(inst), act = activa(inst);
    el.innerHTML = `<span class="cu-inst" title="${esc(inst.nombre)}">${esc(inst.nombre)}${proy ? ' · <b>' + esc(proy.nombre) + '</b>' : ''}</span>
      <span class="tag ${act ? (d <= 7 ? 'k-teo' : 'k-rot') : 'k-err'}">${esc(PLAN[inst.plan])}${act ? ' · ' + d + ' día' + (d === 1 ? '' : 's') : ' · vencido'}</span>
      <button class="btn sm" id="cuPer">Periodos</button><button class="btn sm" id="cuEq">Equipo</button>${esSuper ? '<button class="btn sm" id="cuSu">Panel del dueño</button>' : ''}<button class="btn sm" id="cuOut">Salir</button>`;
    $('#cuPer').onclick = periodos; $('#cuEq').onclick = equipo; $('#cuOut').onclick = salir; if ($('#cuSu')) $('#cuSu').onclick = panelDueno;
    $('#aviso').innerHTML = !act ? `<div class="banner no">${esc(motivo())} ${cfgPub.contacto ? 'Contacto: ' + esc(cfgPub.contacto) : ''}</div>` : rol === 'lector' ? `<div class="banner">Tienes acceso de solo lectura en esta institución.</div>` : (inst.plan === 'prueba' && d <= 7) ? `<div class="banner">Tu prueba gratuita termina en ${d} día${d === 1 ? '' : 's'}. ${cfgPub.contacto ? 'Para activar tu licencia: ' + esc(cfgPub.contacto) : 'Escríbenos para activar tu licencia.'}</div>` : '';
  }

  /* ---------- periodos ---------- */
  async function periodos() {
    const { data, error } = await sb.from('rh_proyectos').select('id,nombre,actualizado').eq('inst_id', inst.id).order('actualizado', { ascending: false });
    if (error) { A.toast(msgErr(error), true); return; }
    A.abrir(`<h3>Periodos de ${esc(inst.nombre)}</h3><p class="muted">Cada periodo guarda su propio plan, docentes y horario.</p>
      <ul class="dl">${data.map(p => `<li><button data-p="${esc(p.id)}" aria-current="${proy && p.id === proy.id}"><span>${esc(p.nombre)}</span><small>${new Date(p.actualizado).toLocaleDateString('es-PE')}</small></button></li>`).join('')}</ul>
      <div class="fx">${puede() ? '<button class="btn" id="peRen">Renombrar actual</button><button class="btn" id="peDup">Duplicar actual</button>' : ''}${rol === 'admin' && proy ? '<button class="btn dan" id="peDel">Eliminar actual</button>' : ''}${puede() ? '<button class="btn pri" id="peNew">Nuevo periodo</button>' : ''}<button class="btn" data-x>Cerrar</button></div>`);
    document.querySelectorAll('#dlgIn [data-p]').forEach(b => b.onclick = async () => { A.cerrar(); await vaciarCola(); abrirPeriodo(b.dataset.p); });
    if ($('#peNew')) $('#peNew').onclick = () => nuevoPeriodo(false);
    if ($('#peDup')) $('#peDup').onclick = async () => { await vaciarCola(); crearPeriodo((proy ? proy.nombre : 'Periodo') + ' (copia)', JSON.parse(JSON.stringify(A.st))); };
    if ($('#peRen')) $('#peRen').onclick = () => { A.abrir(`<h3>Renombrar periodo</h3><div class="form"><label class="w">Nombre<input type="text" id="rnN" value="${esc(proy.nombre)}"></label></div><div class="fx"><button class="btn" data-x>Cancelar</button><button class="btn pri" id="rnOk">Guardar</button></div>`); $('#rnOk').onclick = async () => { const n = $('#rnN').value.trim(); if (!n) return; const { error } = await sb.from('rh_proyectos').update({ nombre: n }).eq('id', proy.id); if (error) return A.toast(msgErr(error), true); proy.nombre = n; proy.version++; A.cerrar(); barra(); A.toast('Periodo renombrado'); }; };
    if ($('#peDel')) $('#peDel').onclick = () => A.confirmar('Eliminar ' + proy.nombre, 'Se borrará este periodo con su plan, docentes y horario. No se puede deshacer.', async () => { const { error } = await sb.from('rh_proyectos').delete().eq('id', proy.id); if (error) return A.toast(msgErr(error), true); proy = null; ls.set(LSP, ''); A.toast('Periodo eliminado'); abrirInstitucion({ inst, rol }); }, 'Eliminar');
  }
  async function vaciarCola() { if (pendiente) { clearTimeout(tG); await subir(); } }
  function nuevoPeriodo(primero) {
    const y = new Date().getFullYear();
    A.abrir(`<h3>${primero ? 'Crea tu primer periodo' : 'Nuevo periodo'}</h3><p class="muted">Un periodo agrupa el plan de estudios, los docentes y el horario de un ciclo académico.</p>
      <div class="form" style="margin-top:10px"><label class="w">Nombre<input type="text" id="npN" value="Periodo ${y}-1"></label>
      <label class="chk w"><input type="radio" name="npO" value="vacio" checked><span>Empezar vacío e importar mi plan de estudios (Excel, PDF o Word)</span></label>
      <label class="chk w"><input type="radio" name="npO" value="ejemplo"><span>Usar el plan de ejemplo (14 especialidades) para explorar</span></label>
      ${!primero ? '<label class="chk w"><input type="radio" name="npO" value="docentes"><span>Copiar docentes y configuración del periodo actual, sin plan</span></label>' : ''}</div>
      <div class="fx">${primero ? '' : '<button class="btn" data-x>Cancelar</button>'}<button class="btn pri" id="npOk">Crear</button></div>`);
    $('#npOk').onclick = async () => {
      const n = $('#npN').value.trim() || 'Periodo ' + y; const o = (document.querySelector('[name=npO]:checked') || {}).value;
      let d;
      if (o === 'ejemplo') d = A.estadoInicial();
      else if (o === 'docentes') { d = A.vacio(); d.docentes = JSON.parse(JSON.stringify(A.st.docentes)); d.config = JSON.parse(JSON.stringify(A.st.config)); }
      else d = A.vacio();
      d.config.institucion = inst.nombre; d.config.periodo = n.replace(/^Periodo\s+/i, '');
      await vaciarCola(); crearPeriodo(n, d);
    };
  }
  async function crearPeriodo(nombre, datos) {
    const { data, error } = await sb.from('rh_proyectos').insert({ inst_id: inst.id, nombre, datos }).select('id').single();
    if (error) { A.toast(msgErr(error), true); return; }
    A.cerrar(); await abrirPeriodo(data.id); A.toast('Periodo «' + nombre + '» creado');
  }

  /* ---------- equipo ---------- */
  async function equipo() {
    const [m, v] = await Promise.all([sb.from('rh_miembros').select('email,rol').eq('inst_id', inst.id), rol === 'admin' ? sb.from('rh_invitaciones').select('email,rol').eq('inst_id', inst.id) : Promise.resolve({ data: [] })]);
    const miem = m.data || [], inv = v.data || [];
    const R = { admin: 'Administrador', editor: 'Editor', lector: 'Solo lectura' };
    A.abrir(`<h3>Equipo de ${esc(inst.nombre)}</h3><p class="muted">${miem.length + inv.length} de ${inst.max_usuarios} usuarios de tu plan.</p>
      <table class="t" style="margin-top:8px"><tbody>${miem.map(x => `<tr><td>${esc(x.email)}</td><td>${R[x.rol]}</td><td>${rol === 'admin' && x.email !== (user.email || '').toLowerCase() ? `<button class="btn sm dan" data-q="${esc(x.email)}">Quitar</button>` : ''}</td></tr>`).join('')}
      ${inv.map(x => `<tr><td>${esc(x.email)} <span class="tag k-teo">Invitado</span></td><td>${R[x.rol]}</td><td><button class="btn sm dan" data-q="${esc(x.email)}">Anular</button></td></tr>`).join('')}</tbody></table>
      ${rol === 'admin' ? `<div class="form" style="margin-top:14px"><label>Correo de la persona<input type="email" id="eqE" placeholder="nombre@institucion.edu.pe"></label><label>Permiso<select id="eqR"><option value="editor">Editor (programa y edita)</option><option value="lector">Solo lectura</option><option value="admin">Administrador (también gestiona el equipo)</option></select></label></div>
      <p class="note">La persona debe crear su cuenta en esta página con ese mismo correo; al ingresar verá la institución.</p>
      <div class="form"><label class="w">Nombre de la institución<input type="text" id="eqN" value="${esc(inst.nombre)}"></label></div>` : ''}
      <div class="fx"><button class="btn" data-x>Cerrar</button>${rol === 'admin' ? '<button class="btn" id="eqRn">Guardar nombre</button><button class="btn pri" id="eqOk">Invitar</button>' : ''}</div>`);
    document.querySelectorAll('#dlgIn [data-q]').forEach(b => b.onclick = async () => { const { error } = await sb.rpc('rh_quitar_miembro', { p_inst: inst.id, p_email: b.dataset.q }); if (error) return A.toast(msgErr(error), true); A.toast('Acceso retirado'); equipo(); });
    if ($('#eqOk')) $('#eqOk').onclick = async () => { const em = $('#eqE').value.trim().toLowerCase(); if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(em)) return A.toast('Escribe un correo válido', true); const { error } = await sb.rpc('rh_invitar', { p_inst: inst.id, p_email: em, p_rol: $('#eqR').value }); if (error) return A.toast(msgErr(error), true); A.toast('Invitación registrada para ' + em); equipo(); };
    if ($('#eqRn')) $('#eqRn').onclick = async () => { const n = $('#eqN').value.trim(); const { error } = await sb.rpc('rh_renombrar_institucion', { p_inst: inst.id, p_nombre: n }); if (error) return A.toast(msgErr(error), true); inst.nombre = n; barra(); A.toast('Nombre actualizado'); };
  }

  /* ---------- panel del dueño ---------- */
  async function panelDueno() {
    const { data, error } = await sb.rpc('rh_admin_listar'); if (error) return A.toast(msgErr(error), true);
    const cf = await sb.from('rh_config').select('clave,valor'); const cv = Object.fromEntries((cf.data || []).map(x => [x.clave, x.valor]));
    const pe = await sb.rpc('rh_admin_pendientes'); const pend = pe.data || [];
    A.abrir(`<h3>Panel del dueño</h3><p class="muted">${data.length} institución(es) registradas · ${data.filter(i => activa(i)).length} activas.</p>
      <div class="scroll" style="max-height:52vh;overflow:auto"><table class="t"><thead><tr><th>Institución</th><th>Plan</th><th>Vence</th><th>Usuarios</th><th></th></tr></thead><tbody>
      ${data.map((i, k) => `<tr><td><b>${esc(i.nombre)}</b><br><small class="muted">${esc(i.admin_email || '')} · ${i.proyectos} periodo(s) · ${i.ultima_edicion ? 'editado ' + new Date(i.ultima_edicion).toLocaleDateString('es-PE') : 'sin uso'}</small></td>
        <td><select data-k="${k}" data-f="plan">${Object.keys(PLAN).map(p => `<option value="${p}"${p === i.plan ? ' selected' : ''}>${PLAN[p]}</option>`).join('')}</select></td>
        <td><input type="date" data-k="${k}" data-f="vence" value="${esc(i.vence)}"><br><button class="lnk" data-mas="${k}" data-d="30">+30 días</button> <button class="lnk" data-mas="${k}" data-d="365">+1 año</button></td>
        <td><input type="number" min="1" max="500" data-k="${k}" data-f="max_usuarios" value="${i.max_usuarios}" style="width:70px"> <small class="muted">(${i.usuarios} en uso)</small></td>
        <td><input type="text" data-k="${k}" data-f="notas" value="${esc(i.notas || '')}" placeholder="Notas de pago"><button class="btn sm pri" data-g="${k}" style="margin-top:4px">Guardar</button></td></tr>`).join('') || '<tr><td colspan="5" class="muted">Aún no hay instituciones.</td></tr>'}
      </tbody></table></div>
      <h3 style="font-size:17px;margin:18px 0 6px">Cuentas sin confirmar (${pend.length})</h3>
      ${pend.length ? `<p class="note" style="margin:0 0 6px">Si un cliente te avisa que no le llegó el correo, confírmalo aquí y ya podrá ingresar con su contraseña.</p><table class="t"><tbody>${pend.map((u, k) => `<tr><td>${esc(u.email)}</td><td class="muted">registrado ${new Date(u.creado).toLocaleString('es-PE', { dateStyle: 'short', timeStyle: 'short' })}</td><td><button class="btn sm" data-cf="${k}">Confirmar cuenta</button></td></tr>`).join('')}</tbody></table>` : '<p class="note" style="margin:0">No hay cuentas pendientes.</p>'}
      <div class="form" style="margin-top:14px"><label class="w">Texto de contacto para clientes (se muestra en la portada y al vencer la prueba)<input type="text" id="pdC" value="${esc(cv.contacto || '')}" placeholder="Ej.: WhatsApp 999 999 999 · ventas@tudominio.com"></label><label class="w">Precio del plan institucional (portada)<input type="text" id="pdP" value="${esc(cv.precios || '')}" placeholder="Ej.: S/ 1 500 al año"></label></div>
      <div class="fx"><button class="btn" data-x>Cerrar</button><button class="btn pri" id="pdOk">Guardar textos</button></div>`, '1000px');
    document.querySelectorAll('#dlgIn [data-cf]').forEach(b => b.onclick = async () => { const u = pend[+b.dataset.cf]; const { error } = await sb.rpc('rh_admin_confirmar', { p_user: u.id }); if (error) return A.toast(msgErr(error), true); A.toast(u.email + ' confirmado; ya puede ingresar'); panelDueno(); });
    const val = (k, f) => document.querySelector(`#dlgIn [data-k="${k}"][data-f="${f}"]`).value;
    document.querySelectorAll('#dlgIn [data-mas]').forEach(b => b.onclick = () => { const k = b.dataset.mas, inp = document.querySelector(`#dlgIn [data-k="${k}"][data-f="vence"]`); const base = new Date(Math.max(new Date(inp.value + 'T12:00:00'), new Date())); base.setDate(base.getDate() + +b.dataset.d); inp.value = base.toISOString().slice(0, 10); });
    document.querySelectorAll('#dlgIn [data-g]').forEach(b => b.onclick = async () => { const k = b.dataset.g, i = data[k]; const { error } = await sb.rpc('rh_admin_licencia', { p_inst: i.id, p_plan: val(k, 'plan'), p_vence: val(k, 'vence'), p_max: +val(k, 'max_usuarios') || 3, p_notas: val(k, 'notas') }); if (error) return A.toast(msgErr(error), true); A.toast('Licencia de ' + i.nombre + ' actualizada'); if (inst && inst.id === i.id) { const L = await misInstituciones(); const x = L.find(y => y.inst.id === i.id); if (x) { inst = x.inst; barra(); } } });
    $('#pdOk').onclick = async () => { for (const [c, v] of [['contacto', $('#pdC').value], ['precios', $('#pdP').value]]) { const { error } = await sb.rpc('rh_admin_config', { p_clave: c, p_valor: v.trim() }); if (error) return A.toast(msgErr(error), true); } cfgPub.contacto = $('#pdC').value.trim(); cfgPub.precios = $('#pdP').value.trim(); A.toast('Textos guardados'); barra(); };
  }

  /* ---------- salir / demo ---------- */
  async function salir() { await vaciarCola(); try { await sb.auth.signOut(); } catch (e) { } salirLocal(); }
  function salirLocal() { inst = rol = proy = null; esSuper = false; user = null; A.hooks.guardar = null; A.cargar(A.local()); barra(); vistaPortada(); A.setEstado('Modo demo · guardado en este navegador'); }
  function demo() { portada(false); user = null; inst = null; A.cargar(A.local()); barra(); A.setEstado('Modo demo · guardado en este navegador'); A.hooks.guardar = null; }

  /* ---------- inicio ---------- */
  async function iniciar(app) {
    A = app;
    A.hooks.puedeEditar = () => !user || puede();
    A.hooks.motivoLectura = motivo;
    hook = st => { if (user && proy) programarGuardado(st); else { try { localStorage.setItem('rm-horarios-v1', JSON.stringify(st)); } catch (e) { } } };
    document.addEventListener('click', e => { const b = e.target.closest('[data-pt]'); if (!b) return; const m = b.dataset.pt; if (m === 'demo') demo(); else { if (m === 'registro' || m === 'ingreso') document.getElementById('pt-auth').scrollIntoView({ behavior: 'smooth', block: 'center' }); formAuth(m); } });
    window.addEventListener('beforeunload', e => { if (pendiente || guardando) { e.preventDefault(); e.returnValue = ''; } });
    vistaPortada(); barra();
    try {
      await lib(); cliente(); A.hooks.guardar = hook;
      sb.from('rh_config').select('clave,valor').then(({ data }) => { (data || []).forEach(x => cfgPub[x.clave] = x.valor); precios(); barra(); });
      const { data: { session } } = await sb.auth.getSession();
      if (recuperando) { formAuth('nueva'); return; }
      if (session && !user) { user = session.user; entrar(); }
    } catch (e) { A.hooks.guardar = hook; document.querySelector('#pt-auth').insertAdjacentHTML('afterbegin', `<div class="probs no">${esc(e.message)}</div>`); }
  }
  return { iniciar };
})();
