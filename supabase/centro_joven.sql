-- =========================================================
--  Centro Joven San Juan del Puerto · The Wild Side
--  Tablas con prefijo cj_ dentro del proyecto Wild Pass.
--  No tocan nada de Wild Pass. Se puede volver a ejecutar.
-- =========================================================

/* ---------- Equipo (quién puede entrar) ---------- */
create table if not exists public.cj_equipo (
  email   text primary key,
  nombre  text not null,
  color   text not null default '#00c837',
  creado  timestamptz not null default now()
);

/* ---------- Chavales ---------- */
create table if not exists public.cj_chavales (
  id      bigint generated always as identity primary key,
  nombre  text not null check (length(trim(nombre)) between 2 and 60),
  edad    smallint not null check (edad between 6 and 35),
  notas   text check (length(notas) <= 500),
  creado  timestamptz not null default now(),
  creado_por text
);
-- Dos chavales no pueden llamarse igual (sin distinguir mayúsculas ni espacios)
create unique index if not exists cj_chavales_nombre_unico
  on public.cj_chavales (lower(trim(nombre)));

/* ---------- Entradas (un registro por chaval y día) ---------- */
create table if not exists public.cj_entradas (
  id        bigint generated always as identity primary key,
  chaval_id bigint not null references public.cj_chavales(id) on delete cascade,
  fecha     date not null default (now() at time zone 'Europe/Madrid')::date,
  hora      timestamptz not null default now(),
  registrado_por text,
  unique (chaval_id, fecha)
);
create index if not exists cj_entradas_fecha on public.cj_entradas (fecha);

/* ---------- Faltas ---------- */
create table if not exists public.cj_faltas (
  id        bigint generated always as identity primary key,
  chaval_id bigint not null references public.cj_chavales(id) on delete cascade,
  fecha     date not null default (now() at time zone 'Europe/Madrid')::date,
  gravedad  text not null check (gravedad in ('leve','moderada','grave')),
  motivo    text not null check (length(trim(motivo)) between 2 and 300),
  puesta_por text,
  creado    timestamptz not null default now()
);
create index if not exists cj_faltas_chaval on public.cj_faltas (chaval_id);

/* ---------- Turnos (quién trabaja cada día) ---------- */
create table if not exists public.cj_turnos (
  fecha date not null,
  email text not null references public.cj_equipo(email) on update cascade on delete cascade,
  primary key (fecha, email)
);

/* ---------- ¿Soy del equipo? ---------- */
-- Solo cuenta si el correo está confirmado, para que nadie se registre con
-- un correo ajeno y se cuele.
create or replace function public.cj_es_equipo()
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.cj_equipo e
    join auth.users u on lower(u.email) = lower(e.email)
    where u.id = auth.uid() and u.email_confirmed_at is not null
  );
$$;
revoke all on function public.cj_es_equipo() from public, anon;
grant execute on function public.cj_es_equipo() to authenticated;

-- Pone automáticamente quién registra cada cosa
create or replace function public.cj_mi_nombre()
returns text language sql stable security definer set search_path = '' as $$
  select e.nombre from public.cj_equipo e
  join auth.users u on lower(u.email) = lower(e.email)
  where u.id = auth.uid();
$$;
revoke all on function public.cj_mi_nombre() from public, anon;
grant execute on function public.cj_mi_nombre() to authenticated;

alter table public.cj_chavales alter column creado_por set default public.cj_mi_nombre();
alter table public.cj_entradas alter column registrado_por set default public.cj_mi_nombre();
alter table public.cj_faltas   alter column puesta_por set default public.cj_mi_nombre();

/* ---------- Seguridad (RLS): solo el equipo ve y toca datos ---------- */
alter table public.cj_equipo   enable row level security;
alter table public.cj_chavales enable row level security;
alter table public.cj_entradas enable row level security;
alter table public.cj_faltas   enable row level security;
alter table public.cj_turnos   enable row level security;

revoke all on public.cj_equipo, public.cj_chavales, public.cj_entradas,
              public.cj_faltas, public.cj_turnos from anon;

drop policy if exists cj_equipo_ver on public.cj_equipo;
create policy cj_equipo_ver on public.cj_equipo
  for select to authenticated using ((select public.cj_es_equipo()));
-- El equipo solo se cambia desde el panel de Supabase (SQL), no desde la app.

do $$
declare t text;
begin
  foreach t in array array['cj_chavales','cj_entradas','cj_faltas','cj_turnos'] loop
    execute format('drop policy if exists %I on public.%I', t||'_equipo', t);
    execute format(
      'create policy %I on public.%I for all to authenticated
         using ((select public.cj_es_equipo()))
         with check ((select public.cj_es_equipo()))', t||'_equipo', t);
  end loop;
end $$;

/* ---------- Equipo inicial ---------- */
insert into public.cj_equipo (email, nombre, color) values
  ('thewildsidebusiness@gmail.com', 'Mister', '#00c837'),
  ('castellanoleira@gmail.com',     'Leira',  '#f06a12')
on conflict (email) do nothing;

/* ---------- Permisos (Wild Pass no los da por defecto a tablas nuevas) ---------- */
grant select on public.cj_equipo to authenticated;
grant select, insert, update, delete on public.cj_chavales, public.cj_entradas, public.cj_faltas, public.cj_turnos to authenticated;
grant usage, select on all sequences in schema public to authenticated;

/* ---------- Material del centro y sus usos ---------- */
create table if not exists public.cj_material (
  id     text primary key,
  nombre text not null,
  icono  text not null default '🎮',
  orden  smallint not null default 0,
  activo boolean not null default true
);
create table if not exists public.cj_usos (
  id            bigint generated always as identity primary key,
  material_id   text not null references public.cj_material(id) on update cascade,
  responsable_id bigint not null references public.cj_chavales(id) on delete cascade,
  grupo         bigint[] not null default '{}',
  fecha         date not null default (now() at time zone 'Europe/Madrid')::date,
  inicio        timestamptz not null default now(),
  fin           timestamptz,
  devolucion    text check (devolucion in ('bien','danado','perdido','cambio')),
  nota          text check (length(nota) <= 300),
  falta_id      bigint references public.cj_faltas(id) on delete set null,
  abierto_por   text default public.cj_mi_nombre(),
  cerrado_por   text
);
-- Solo un uso abierto a la vez por cada cosa
create unique index if not exists cj_usos_abierto on public.cj_usos (material_id) where fin is null;
create index if not exists cj_usos_responsable on public.cj_usos (responsable_id);
create index if not exists cj_usos_falta on public.cj_usos (falta_id);
create index if not exists cj_usos_fecha on public.cj_usos (fecha);

alter table public.cj_material enable row level security;
alter table public.cj_usos enable row level security;
revoke all on public.cj_material, public.cj_usos from anon;
grant select on public.cj_material to authenticated;
grant select, insert, update, delete on public.cj_usos to authenticated;

drop policy if exists cj_material_equipo on public.cj_material;
create policy cj_material_equipo on public.cj_material for select to authenticated using ((select public.cj_es_equipo()));
drop policy if exists cj_usos_equipo on public.cj_usos;
create policy cj_usos_equipo on public.cj_usos for all to authenticated
  using ((select public.cj_es_equipo())) with check ((select public.cj_es_equipo()));

insert into public.cj_material (id, nombre, icono, orden) values
  ('billar','Billar','🎱',1), ('pc1','Ordenador 1','💻',2), ('pc2','Ordenador 2','💻',3),
  ('futbolin','Futbolín','⚽',4), ('ps5','PS5','🎮',5), ('pingpong','Ping pong','🏓',6),
  ('mandotv','Mando de la TV','📺',7)
on conflict (id) do nothing;

/* ---------- Límites de tiempo, turnos y lista de espera ---------- */
alter table public.cj_material add column if not exists limite_min smallint;
update public.cj_material set limite_min = 60 where id in ('ps5','mandotv');
update public.cj_material set limite_min = 40 where id in ('pc1','pc2');
update public.cj_material set limite_min = 30 where id in ('billar','futbolin','pingpong');

-- Cuándo empezó el turno del grupo (no se reinicia al cambiar solo el responsable)
alter table public.cj_usos add column if not exists turno_inicio timestamptz;
update public.cj_usos set turno_inicio = inicio where turno_inicio is null;
alter table public.cj_usos alter column turno_inicio set default now();
alter table public.cj_usos alter column turno_inicio set not null;
alter table public.cj_usos drop constraint if exists cj_usos_devolucion_check;
alter table public.cj_usos add constraint cj_usos_devolucion_check check (devolucion in ('bien','danado','perdido','cambio','turno'));

create table if not exists public.cj_espera (
  id             bigint generated always as identity primary key,
  material_id    text not null references public.cj_material(id) on update cascade on delete cascade,
  responsable_id bigint not null references public.cj_chavales(id) on delete cascade,
  grupo          bigint[] not null default '{}',
  fecha          date not null default (now() at time zone 'Europe/Madrid')::date,
  creado         timestamptz not null default now(),
  creado_por     text default public.cj_mi_nombre()
);
create index if not exists cj_espera_material on public.cj_espera (material_id, creado);
create index if not exists cj_espera_responsable on public.cj_espera (responsable_id);
alter table public.cj_espera enable row level security;
revoke all on public.cj_espera from anon;
grant select, insert, update, delete on public.cj_espera to authenticated;
drop policy if exists cj_espera_equipo on public.cj_espera;
create policy cj_espera_equipo on public.cj_espera for all to authenticated
  using ((select public.cj_es_equipo())) with check ((select public.cj_es_equipo()));

/* ---------- Acceso temporal ----------
   «hasta» (incluido): pasada esa fecha la cuenta deja de ver nada. Sin fecha = permanente. */
alter table public.cj_equipo add column if not exists hasta date;
create or replace function public.cj_es_equipo()
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.cj_equipo e
    join auth.users u on lower(u.email) = lower(e.email)
    where u.id = auth.uid() and u.email_confirmed_at is not null
      and (e.hasta is null or e.hasta >= (now() at time zone 'Europe/Madrid')::date)
  );
$$;
-- Para dar otro día:  update public.cj_equipo set hasta = 'AAAA-MM-DD' where nombre = 'Hermana';

-- 2026-12-11 · Actividades con inscripción (migración cj_actividades)
-- cj_actividades (nombre, icono, descripcion, fecha, hora, plazas, edad_min/max, abierta, visible)
-- cj_act_inscritos (actividad_id, chaval_id, creado, por). Reserva = puesto > plazas, por orden de inscripción.
-- RPC anon: cj_act_portal, cj_act_apuntar, cj_act_salir.

-- 2026-12-18 · Suspensión de participación (migración cj_suspension_participacion)
-- cj_chavales.suspendido_en. Triggers cj_bloqueo_suspendidos en cj_usos, cj_espera, cj_act_inscritos y
-- cj_wg_partida_jugadores impiden apuntar a un chaval suspendido. cj_portal devuelve 'suspendido';
-- cj_portal_apuntar y cj_act_apuntar responden motivo 'suspendido'.
-- 2026-12-18 · cj_suspension_por: suspendido_por / suspendido_por_email (trigger cj_suspension_dueno).
-- Solo quien suspende puede retirar la suspensión. cj_portal devuelve 'suspendido_por'.

-- 2026-12-20 · Tienda de merchandising (migración cj_tienda)
-- cj_productos (nombre, precio, descripcion, tallas[], img, activo, orden) · cj_pedidos (producto, chaval, talla, precio,
-- estado pendiente/entregado/cancelado, entregado_en, por). Se paga en persona; el stock lo lleva Mister aparte.
-- RPC anon: cj_tienda_portal, cj_tienda_pedir (máx. 3 reservas pendientes), cj_tienda_cancelar.

-- 2026-12-21 · Cambio de nombre desde Wild Pass (migración cj_cambio_nombre)
-- cj_chavales.nombre_cambios / nombre_permiso / nombre_anterior. RPC anon cj_portal_cambiar_nombre: 1 vez gratis,
-- después solo si un monitor da permiso (nombre_permiso). cj_portal devuelve 'puede_cambiar_nombre'.

-- 2026-12-21 · Huellas (puntos de The Wild Side) en Wild Pass: migraciones cj_huellas, cj_huellas_formato_precio, cj_huellas_por_default.
-- cj_huellas (movimientos), cj_huellas_reglas (100/€, 1000 actividad, 500 partida Wild Game, 100 día en la Casa; niveles de settings.levels).
-- Triggers en cj_pedidos (entregado), cj_act_inscritos, cj_wg_partida_jugadores y cj_entradas. RPC anon cj_huellas_portal(codigo).
-- Traspaso desde Wild Pass (profiles.balance) para Andrei Scintei (193), Ángela Díaz (145) y Yasser Sbae (207) vía cj_chavales.wp_user.

-- 2026-12-22 · Pestaña Equipo: cj_trabajadores (nombre, funcion, orden). Lo ve el equipo; solo Mister (cj_es_mister) lo cambia. Huellas por entrar a la Casa = 0.

-- 2026-12-22 · Días especiales: cj_dias_especiales (fecha, abierto) + cj_abierto(fecha); cj_portal devuelve abierto_hoy.
-- Navidad 2026: abierto martes 22 y miércoles 23; cerrado jueves 24 y viernes 25.

-- 2026-12-22 · Equipo a cargo de cada actividad: cj_act_equipo (actividad_id, trabajador_id). Lo ve el equipo; solo Mister lo cambia.

-- 2026-12-22 · Solo se ganan Huellas con dinero: compras de merch y actividades de pago (cj_actividades.precio).
-- cj_act_inscritos.pagado_en: al marcar pagado, 100 Huellas/€ (ref actpago:…); apuntarse solo cuenta para el nivel (0 Huellas).

-- 2026-12-23 · Actividades por grupo: cj_actividades.por_grupo/max_grupo, cj_act_inscritos.personas; cj_act_apuntar(codigo, act, personas).
-- Escalada: 100 € el grupo, hasta 10 personas, día a convenir; más de 10, consultar con Mister.

-- 2026-12-24 · Actividades por hora: cj_actividades.por_hora, cj_act_inscritos.horas; cj_act_apuntar(codigo, act, personas, horas).
-- Animación para niños y adultos: 100 €/h el grupo, hasta 50 personas. Huellas = precio × horas × 100.

-- 2026-12-24 · cj_actividades.img (foto de la actividad, también en cj_act_portal). Escalada: img/act-escalada.jpg (Instagram, 8 jun 2024).

-- 2027-01-01 · cj_casa_equipo (equipo a cargo de la Casa de la Juventud; solo Mister lo cambia).

-- ===== cj_b7_fundadores (2027-01-01) =====
-- Búnker 7: cj_b7_progreso (t1_normal, t1_dificil, t2 por superviviente) y cj_b7_fundadores (números 1..20, únicos).
-- RPC anon cj_b7_hito(codigo, hito): marca el hito; con los tres hitos y plazas libres asigna el siguiente número
-- (pg_advisory_xact_lock evita números repetidos). Lectura solo para el equipo. Se activa al integrar el juego.

-- ===== cj_b7_chapa_nombre (2027-01-01) =====
-- El fundador elige el nombre de su chapa: cj_b7_chapa_pedir(codigo, nombre) (2-12 caracteres, en mayúsculas) → 'pendiente'.
-- Solo Mister: cj_b7_chapa_revisar(numero, aprobar, motivo) → 'aprobada' (fabricada, ya no se cambia) o 'rechazada' con motivo
-- (el chaval propone otro nombre). Estados: sin_nombre / pendiente / aprobada / rechazada.

-- ===== cj_temas_dni (2027-01-01) =====
-- cj_chavales.tema_dni; cj_temas_disponibles(id) (wildpass siempre; b7 con T1 Normal + T1 Difícil + T2);
-- RPC anon cj_temas_portal(codigo) → {disponibles, actual} (recién desbloqueado se pone b7 solo) y cj_tema_elegir(codigo, tema).
-- Para añadir un tema nuevo: sumar su regla en cj_temas_disponibles y su entrada en TEMAS (mi.js) + estilos .tema-<id> (mi.css).

-- ===== cj_b7_partidas (2027-01-02) =====
-- Búnker 7 jugado desde Wild Pass (carpeta b7/ del repo). cj_b7_partidas guarda las claves tws-bunker-* y b7-* del móvil por superviviente.
-- RPC anon: cj_b7_guardar(codigo, datos), cj_b7_cargar(codigo), cj_b7_portal(codigo) → hitos, fundador, nº de fundadores y plazas libres.
-- b7/nube.js sube la partida cada 15 s y al salir, y marca los hitos leyendo tws-bunker-prog-v1 (s1, hardDone, s2). En modo #mister no sincroniza.
