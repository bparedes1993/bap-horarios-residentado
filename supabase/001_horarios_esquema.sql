-- Programación de horarios · Residentado Médico
-- Esquema multi-institución con licencias (prueba / planes) y permisos por fila.
-- Todas las tablas llevan prefijo rh_ para convivir con otras apps en el mismo proyecto.

-- ---------- tablas ----------
create table public.rh_instituciones (
  id uuid primary key default gen_random_uuid(),
  nombre text not null check (char_length(btrim(nombre)) between 2 and 120),
  plan text not null default 'prueba' check (plan in ('prueba','basico','institucional','suspendido')),
  vence date not null default (current_date + 30),
  max_usuarios int not null default 3 check (max_usuarios between 1 and 500),
  creado_por uuid references auth.users(id) on delete set null,
  creado timestamptz not null default now(),
  notas text
);

create table public.rh_miembros (
  inst_id uuid not null references public.rh_instituciones(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  email text not null check (email = lower(email)),
  rol text not null check (rol in ('admin','editor','lector')),
  creado timestamptz not null default now(),
  primary key (inst_id, user_id)
);
create index rh_miembros_user_idx on public.rh_miembros(user_id);

create table public.rh_invitaciones (
  id uuid primary key default gen_random_uuid(),
  inst_id uuid not null references public.rh_instituciones(id) on delete cascade,
  email text not null check (email = lower(email) and email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  rol text not null check (rol in ('admin','editor','lector')),
  invitado_por uuid references auth.users(id) on delete set null,
  creado timestamptz not null default now(),
  unique (inst_id, email)
);
create index rh_invitaciones_email_idx on public.rh_invitaciones(email);

create table public.rh_proyectos (
  id uuid primary key default gen_random_uuid(),
  inst_id uuid not null references public.rh_instituciones(id) on delete cascade,
  nombre text not null check (char_length(btrim(nombre)) between 1 and 120),
  datos jsonb not null,
  version int not null default 1,
  creado timestamptz not null default now(),
  actualizado timestamptz not null default now(),
  actualizado_por uuid references auth.users(id) on delete set null,
  constraint rh_proyectos_tamano check (pg_column_size(datos) < 3000000)
);
create index rh_proyectos_inst_idx on public.rh_proyectos(inst_id);

create table public.rh_superadmins (email text primary key check (email = lower(email)));

create table public.rh_config (clave text primary key, valor text not null default '');
insert into public.rh_config(clave, valor) values ('contacto', ''), ('precios', '') on conflict do nothing;

-- ---------- funciones auxiliares (security definer, sin search_path) ----------
create or replace function public.rh_email() returns text
language sql stable security definer set search_path = '' as $$
  select lower(u.email) from auth.users u where u.id = auth.uid() and u.email_confirmed_at is not null
$$;

create or replace function public.rh_es_super() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.rh_superadmins s where s.email = public.rh_email())
$$;

create or replace function public.rh_rol(p_inst uuid) returns text
language sql stable security definer set search_path = '' as $$
  select m.rol from public.rh_miembros m where m.inst_id = p_inst and m.user_id = auth.uid()
$$;

create or replace function public.rh_activa(p_inst uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.rh_instituciones i where i.id = p_inst and i.plan <> 'suspendido' and i.vence >= current_date)
$$;

-- ---------- permisos por fila ----------
alter table public.rh_instituciones enable row level security;
alter table public.rh_miembros enable row level security;
alter table public.rh_invitaciones enable row level security;
alter table public.rh_proyectos enable row level security;
alter table public.rh_superadmins enable row level security;
alter table public.rh_config enable row level security;

revoke all on public.rh_instituciones, public.rh_miembros, public.rh_invitaciones, public.rh_proyectos, public.rh_superadmins, public.rh_config from anon, authenticated;
grant select on public.rh_instituciones, public.rh_miembros, public.rh_invitaciones to authenticated;
grant select, insert, update, delete on public.rh_proyectos to authenticated;
grant select on public.rh_config to anon, authenticated;

create policy rh_inst_ver on public.rh_instituciones for select to authenticated
  using ((select public.rh_rol(id)) is not null or (select public.rh_es_super()));

create policy rh_miem_ver on public.rh_miembros for select to authenticated
  using ((select public.rh_rol(inst_id)) is not null or (select public.rh_es_super()));

create policy rh_inv_ver on public.rh_invitaciones for select to authenticated
  using ((select public.rh_rol(inst_id)) = 'admin' or email = (select public.rh_email()) or (select public.rh_es_super()));

create policy rh_proy_ver on public.rh_proyectos for select to authenticated
  using ((select public.rh_rol(inst_id)) is not null);
create policy rh_proy_crear on public.rh_proyectos for insert to authenticated
  with check ((select public.rh_rol(inst_id)) in ('admin','editor') and (select public.rh_activa(inst_id)));
create policy rh_proy_editar on public.rh_proyectos for update to authenticated
  using ((select public.rh_rol(inst_id)) in ('admin','editor') and (select public.rh_activa(inst_id)))
  with check ((select public.rh_rol(inst_id)) in ('admin','editor') and (select public.rh_activa(inst_id)));
create policy rh_proy_borrar on public.rh_proyectos for delete to authenticated
  using ((select public.rh_rol(inst_id)) = 'admin');

create policy rh_config_ver on public.rh_config for select to anon, authenticated using (true);

-- sello de edición y control de versión
create or replace function public.rh_proyectos_sello() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.actualizado := now();
  new.actualizado_por := auth.uid();
  if tg_op = 'UPDATE' then
    new.inst_id := old.inst_id;
    new.creado := old.creado;
  end if;
  return new;
end $$;
create trigger rh_proyectos_sello before insert or update on public.rh_proyectos
  for each row execute function public.rh_proyectos_sello();

-- ---------- acciones (RPC) ----------
create or replace function public.rh_crear_institucion(p_nombre text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_id uuid; v_mail text := public.rh_email(); v_n int;
begin
  if auth.uid() is null or v_mail is null then raise exception 'Debes iniciar sesión con un correo confirmado'; end if;
  select count(*) into v_n from public.rh_instituciones where creado_por = auth.uid();
  if v_n >= 2 and not public.rh_es_super() then raise exception 'Ya creaste el máximo de instituciones de prueba'; end if;
  insert into public.rh_instituciones(nombre, creado_por) values (btrim(p_nombre), auth.uid()) returning id into v_id;
  insert into public.rh_miembros(inst_id, user_id, email, rol) values (v_id, auth.uid(), v_mail, 'admin');
  return v_id;
end $$;

create or replace function public.rh_renombrar_institucion(p_inst uuid, p_nombre text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if public.rh_rol(p_inst) is distinct from 'admin' then raise exception 'Solo un administrador puede renombrar la institución'; end if;
  update public.rh_instituciones set nombre = btrim(p_nombre) where id = p_inst;
end $$;

create or replace function public.rh_invitar(p_inst uuid, p_email text, p_rol text) returns void
language plpgsql security definer set search_path = '' as $$
declare v_max int; v_usados int; v_uid uuid; v_mail text := lower(btrim(p_email));
begin
  if public.rh_rol(p_inst) is distinct from 'admin' then raise exception 'Solo un administrador puede invitar'; end if;
  if not public.rh_activa(p_inst) then raise exception 'La licencia de la institución no está activa'; end if;
  if p_rol not in ('admin','editor','lector') then raise exception 'Rol no válido'; end if;
  select max_usuarios into v_max from public.rh_instituciones where id = p_inst;
  select (select count(*) from public.rh_miembros where inst_id = p_inst) + (select count(*) from public.rh_invitaciones where inst_id = p_inst and email <> v_mail) into v_usados;
  if exists (select 1 from public.rh_miembros where inst_id = p_inst and email = v_mail) then
    update public.rh_miembros set rol = p_rol where inst_id = p_inst and email = v_mail and user_id <> auth.uid();
    return;
  end if;
  if v_usados >= v_max then raise exception 'Tu plan permite % usuarios. Amplía el plan para invitar más.', v_max; end if;
  insert into public.rh_invitaciones(inst_id, email, rol, invitado_por) values (p_inst, v_mail, p_rol, auth.uid())
    on conflict (inst_id, email) do update set rol = excluded.rol;
end $$;

create or replace function public.rh_quitar_miembro(p_inst uuid, p_email text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if public.rh_rol(p_inst) is distinct from 'admin' then raise exception 'Solo un administrador puede quitar usuarios'; end if;
  if lower(p_email) = public.rh_email() then raise exception 'No puedes quitarte a ti mismo'; end if;
  delete from public.rh_miembros where inst_id = p_inst and email = lower(p_email);
  delete from public.rh_invitaciones where inst_id = p_inst and email = lower(p_email);
end $$;

create or replace function public.rh_aceptar_invitaciones() returns int
language plpgsql security definer set search_path = '' as $$
declare v_mail text := public.rh_email(); v_n int := 0; r record;
begin
  if v_mail is null then return 0; end if;
  for r in select * from public.rh_invitaciones where email = v_mail loop
    insert into public.rh_miembros(inst_id, user_id, email, rol) values (r.inst_id, auth.uid(), v_mail, r.rol)
      on conflict (inst_id, user_id) do update set rol = excluded.rol;
    delete from public.rh_invitaciones where id = r.id;
    v_n := v_n + 1;
  end loop;
  return v_n;
end $$;

-- panel del dueño
create or replace function public.rh_admin_listar() returns table (
  id uuid, nombre text, plan text, vence date, max_usuarios int, creado timestamptz, notas text,
  admin_email text, usuarios bigint, proyectos bigint, ultima_edicion timestamptz)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.rh_es_super() then raise exception 'No autorizado'; end if;
  return query
  select i.id, i.nombre, i.plan, i.vence, i.max_usuarios, i.creado, i.notas,
    (select u.email::text from auth.users u where u.id = i.creado_por),
    (select count(*) from public.rh_miembros m where m.inst_id = i.id),
    (select count(*) from public.rh_proyectos p where p.inst_id = i.id),
    (select max(p.actualizado) from public.rh_proyectos p where p.inst_id = i.id)
  from public.rh_instituciones i order by i.creado desc;
end $$;

create or replace function public.rh_admin_licencia(p_inst uuid, p_plan text, p_vence date, p_max int, p_notas text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.rh_es_super() then raise exception 'No autorizado'; end if;
  update public.rh_instituciones set plan = p_plan, vence = p_vence, max_usuarios = p_max, notas = p_notas where id = p_inst;
end $$;

create or replace function public.rh_admin_config(p_clave text, p_valor text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.rh_es_super() then raise exception 'No autorizado'; end if;
  insert into public.rh_config(clave, valor) values (p_clave, left(p_valor, 2000))
    on conflict (clave) do update set valor = excluded.valor;
end $$;

revoke execute on function public.rh_crear_institucion(text), public.rh_renombrar_institucion(uuid,text), public.rh_invitar(uuid,text,text),
  public.rh_quitar_miembro(uuid,text), public.rh_aceptar_invitaciones(), public.rh_admin_listar(),
  public.rh_admin_licencia(uuid,text,date,int,text), public.rh_admin_config(text,text),
  public.rh_email(), public.rh_es_super(), public.rh_rol(uuid), public.rh_activa(uuid) from public, anon;
grant execute on function public.rh_crear_institucion(text), public.rh_renombrar_institucion(uuid,text), public.rh_invitar(uuid,text,text),
  public.rh_quitar_miembro(uuid,text), public.rh_aceptar_invitaciones(), public.rh_admin_listar(),
  public.rh_admin_licencia(uuid,text,date,int,text), public.rh_admin_config(text,text),
  public.rh_email(), public.rh_es_super(), public.rh_rol(uuid), public.rh_activa(uuid) to authenticated;

insert into public.rh_superadmins(email) values ('brparedes1993@gmail.com') on conflict do nothing;

-- ---------- confirmación manual de cuentas (panel del dueño) ----------
create or replace function public.rh_admin_pendientes() returns table (id uuid, email text, creado timestamptz, enviado timestamptz)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.rh_es_super() then raise exception 'No autorizado'; end if;
  return query select u.id, u.email::text, u.created_at, u.confirmation_sent_at from auth.users u
    where u.email_confirmed_at is null and u.raw_user_meta_data->>'app' = 'horarios-rm'
    order by u.created_at desc limit 200;
end $$;

create or replace function public.rh_admin_confirmar(p_user uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.rh_es_super() then raise exception 'No autorizado'; end if;
  update auth.users set email_confirmed_at = now(), updated_at = now()
    where id = p_user and email_confirmed_at is null and raw_user_meta_data->>'app' = 'horarios-rm';
  if not found then raise exception 'La cuenta no existe o ya estaba confirmada'; end if;
end $$;

revoke execute on function public.rh_admin_pendientes(), public.rh_admin_confirmar(uuid) from public, anon;
grant execute on function public.rh_admin_pendientes(), public.rh_admin_confirmar(uuid) to authenticated;
