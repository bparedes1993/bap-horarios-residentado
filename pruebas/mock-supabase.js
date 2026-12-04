/* Simulación mínima de supabase-js para probar la interfaz sin red */
(function () {
  const db = { rh_instituciones: [], rh_miembros: [], rh_invitaciones: [], rh_proyectos: [], rh_config: [{ clave: 'contacto', valor: 'WhatsApp 900 000 000' }, { clave: 'precios', valor: 'S/ 1 500 al año' }] };
  const users = {}; let ses = null; const subs = [];
  window.__mock = { db, users, log: [] };
  const uid = () => 'u' + Math.random().toString(36).slice(2, 10);
  const emit = (ev) => subs.forEach(f => setTimeout(() => f(ev, ses), 0));
  const hoy = n => { const d = new Date(); d.setDate(d.getDate() + n); return d.toISOString().slice(0, 10); };
  function Q(table) {
    const st = { table, op: 'select', filters: [], cols: '*', single: false, order: null, payload: null, ret: false };
    const run = () => {
      __mock.log.push(st.op + ' ' + table);
      let rows = db[table];
      const match = r => st.filters.every(([k, v]) => r[k] === v);
      if (st.op === 'insert') { const r = Object.assign({ id: uid(), version: 1, actualizado: new Date().toISOString(), creado: new Date().toISOString() }, st.payload); rows.push(r); return { data: st.single ? r : [r], error: null }; }
      if (st.op === 'update') { const hit = rows.filter(match); hit.forEach(r => Object.assign(r, st.payload, { actualizado: new Date().toISOString() })); return { data: hit.map(r => ({ version: r.version })), error: null }; }
      if (st.op === 'delete') { db[table] = rows.filter(r => !match(r)); return { data: null, error: null }; }
      let out = rows.filter(match).map(r => {
        if (/inst:rh_instituciones/.test(st.cols)) return { rol: r.rol, inst: db.rh_instituciones.find(i => i.id === r.inst_id) };
        return JSON.parse(JSON.stringify(r));
      });
      if (st.order) out.sort((a, b) => (a[st.order] < b[st.order] ? 1 : -1));
      return { data: st.single ? out[0] : out, error: st.single && !out[0] ? { message: 'not found' } : null };
    };
    const b = {
      select(c) { if (st.op === 'select') st.cols = c || '*'; else st.ret = true; return b; },
      eq(k, v) { st.filters.push([k, v]); return b; }, order(k) { st.order = k; return b; },
      single() { st.single = true; return b; },
      insert(p) { st.op = 'insert'; st.payload = p; return b; }, update(p) { st.op = 'update'; st.payload = p; return b; }, delete() { st.op = 'delete'; return b; },
      then(ok, ko) { return Promise.resolve(run()).then(ok, ko); }
    };
    return b;
  }
  const yo = () => ses && ses.user;
  const rpc = async (n, a) => {
    __mock.log.push('rpc ' + n);
    const u = yo();
    if (n === 'rh_aceptar_invitaciones') { const inv = db.rh_invitaciones.filter(i => i.email === u.email); inv.forEach(i => db.rh_miembros.push({ inst_id: i.inst_id, user_id: u.id, email: u.email, rol: i.rol })); db.rh_invitaciones = db.rh_invitaciones.filter(i => i.email !== u.email); return { data: inv.length }; }
    if (n === 'rh_es_super') return { data: u.email === 'dueno@x.com' };
    if (n === 'rh_crear_institucion') { const id = uid(); db.rh_instituciones.push({ id, nombre: a.p_nombre, plan: 'prueba', vence: hoy(30), max_usuarios: 3 }); db.rh_miembros.push({ inst_id: id, user_id: u.id, email: u.email, rol: 'admin' }); return { data: id }; }
    if (n === 'rh_invitar') { db.rh_invitaciones.push({ inst_id: a.p_inst, email: a.p_email, rol: a.p_rol }); return { data: null }; }
    if (n === 'rh_admin_listar') return { data: db.rh_instituciones.map(i => Object.assign({ admin_email: 'a@x.com', usuarios: 1, proyectos: db.rh_proyectos.filter(p => p.inst_id === i.id).length, ultima_edicion: null, notas: '' }, i)) };
    if (n === 'rh_admin_licencia') { const i = db.rh_instituciones.find(x => x.id === a.p_inst); Object.assign(i, { plan: a.p_plan, vence: a.p_vence, max_usuarios: a.p_max }); return { data: null }; }
    if (n === 'rh_admin_pendientes') return { data: Object.values(users).filter(x => x.confirmado === false).map(x => ({ id: x.id, email: x.email, creado: new Date().toISOString() })) };
    if (n === 'rh_admin_confirmar') { users[a.p_user].confirmado = true; return { data: null }; }
    return { data: null };
  };
  window.supabase = {
    createClient() {
      return {
        auth: {
          onAuthStateChange(f) { subs.push(f); return { data: { subscription: { unsubscribe() { } } } }; },
          async getSession() { return { data: { session: ses } }; },
          async getUser() { return { data: { user: yo() } }; },
          async signUp({ email, password }) { if (Object.values(users).some(u => u.email === email)) return { data: { user: { id: uid(), email, identities: [] }, session: null }, error: null }; const u = { id: uid(), email, password, confirmado: !window.__sinConfirmar, identities: [{}] }; users[u.id] = u; return { data: { user: u, session: null }, error: null }; },
          async resend({ email }) { __mock.log.push('resend ' + email); return { error: null }; },
          async signInWithPassword({ email, password }) { const u = Object.values(users).find(x => x.email === email && x.password === password); if (!u) return { error: { message: 'Invalid login credentials' } }; if (u.confirmado === false) return { error: { message: 'Email not confirmed' } }; ses = { user: { id: u.id, email } }; emit('SIGNED_IN'); return { data: { session: ses }, error: null }; },
          async signOut() { ses = null; emit('SIGNED_OUT'); return {}; },
          async resetPasswordForEmail() { return { error: null }; },
          async updateUser() { return { error: null }; }
        },
        from: Q, rpc
      };
    }
  };
})();
