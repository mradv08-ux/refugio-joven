/* =========================================================
   Wild Game · evento temporal de eliminación del Centro Joven
   Los chavales se inscriben desde Mi Refugio con su código.
   El equipo añade los juegos de cada día y elimina jugadores.
   ========================================================= */

create table if not exists public.cj_wg_config (
  id int primary key default 1 check (id = 1),
  activo boolean not null default false,
  inscripciones boolean not null default true,
  inicio date,
  intro text not null default 'Muchos juegos, un solo superviviente. ¿Aguantarás hasta el final?'
);
insert into public.cj_wg_config (id) values (1) on conflict do nothing;

create table if not exists public.cj_wg_dias (
  id bigint generated always as identity primary key,
  fecha date not null,
  juego text not null check (length(juego) between 1 and 80),
  normas text not null default '' check (length(normas) <= 3000),
  creado timestamptz not null default now()
);

create table if not exists public.cj_wg_jugadores (
  chaval_id bigint primary key references public.cj_chavales(id) on delete cascade,
  num int not null,
  eliminado_dia bigint references public.cj_wg_dias(id) on delete set null,
  eliminado_en timestamptz,
  salio_en timestamptz,
  creado timestamptz not null default now()
);

alter table public.cj_wg_config enable row level security;
alter table public.cj_wg_dias enable row level security;
alter table public.cj_wg_jugadores enable row level security;
create policy cj_wg_config_equipo on public.cj_wg_config for all to authenticated
  using ((select public.cj_es_equipo())) with check ((select public.cj_es_equipo()));
create policy cj_wg_dias_equipo on public.cj_wg_dias for all to authenticated
  using ((select public.cj_es_equipo())) with check ((select public.cj_es_equipo()));
create policy cj_wg_jugadores_equipo on public.cj_wg_jugadores for all to authenticated
  using ((select public.cj_es_equipo())) with check ((select public.cj_es_equipo()));
grant select, insert, update, delete on public.cj_wg_config, public.cj_wg_dias, public.cj_wg_jugadores to authenticated;
revoke all on public.cj_wg_config, public.cj_wg_dias, public.cj_wg_jugadores from anon;

/* ---------- Lo que ve el chaval (solo lectura) ---------- */
create or replace function public.cj_wg_portal(p_codigo text)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  cod text := upper(regexp_replace(coalesce(p_codigo, ''), '[^A-Za-z0-9]', '', 'g'));
  yo public.cj_chavales; cfg public.cj_wg_config;
  hoy date := (now() at time zone 'Europe/Madrid')::date;
begin
  select * into cfg from public.cj_wg_config where id = 1;
  if not found or not cfg.activo then return jsonb_build_object('activo', false); end if;
  select * into yo from public.cj_chavales where codigo = cod;
  if not found then return null; end if;
  return jsonb_build_object(
    'activo', true, 'hoy', hoy, 'inscripciones', cfg.inscripciones, 'inicio', cfg.inicio, 'intro', cfg.intro,
    'dias', coalesce((select jsonb_agg(jsonb_build_object('id', d.id, 'fecha', d.fecha, 'juego', d.juego, 'normas', d.normas,
                        'caidos', (select count(*) from public.cj_wg_jugadores j where j.eliminado_dia = d.id and j.salio_en is null))
                      order by d.fecha, d.id) from public.cj_wg_dias d where d.fecha <= hoy), '[]'::jsonb),
    'jugadores', coalesce((select jsonb_agg(jsonb_build_object('num', j.num,
                        'nombre', case when j.chaval_id = yo.id then c.nombre else public.cj_nombre_corto(c.nombre) end,
                        'yo', j.chaval_id = yo.id,
                        'eliminado', j.eliminado_en is not null, 'en', j.eliminado_en,
                        'juego', d.juego, 'fecha', d.fecha) order by j.num)
                      from public.cj_wg_jugadores j join public.cj_chavales c on c.id = j.chaval_id
                      left join public.cj_wg_dias d on d.id = j.eliminado_dia
                      where j.salio_en is null), '[]'::jsonb),
    'yo', (select jsonb_build_object('num', j.num, 'salio', j.salio_en is not null, 'eliminado', j.eliminado_en is not null)
           from public.cj_wg_jugadores j where j.chaval_id = yo.id)
  );
end $$;
revoke all on function public.cj_wg_portal(text) from public;
grant execute on function public.cj_wg_portal(text) to anon, authenticated;

/* ---------- El chaval se inscribe o se sale ---------- */
create or replace function public.cj_wg_apuntar(p_codigo text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  cod text := upper(regexp_replace(coalesce(p_codigo, ''), '[^A-Za-z0-9]', '', 'g'));
  yo public.cj_chavales; cfg public.cj_wg_config; n int; j public.cj_wg_jugadores;
begin
  select * into cfg from public.cj_wg_config where id = 1;
  if not found or not cfg.activo then return jsonb_build_object('ok', false, 'motivo', 'inactivo'); end if;
  if not cfg.inscripciones then return jsonb_build_object('ok', false, 'motivo', 'cerrado'); end if;
  select * into yo from public.cj_chavales where codigo = cod;
  if not found then return jsonb_build_object('ok', false, 'motivo', 'codigo'); end if;
  select * into j from public.cj_wg_jugadores where chaval_id = yo.id;
  if found then
    update public.cj_wg_jugadores set salio_en = null where chaval_id = yo.id;
    return jsonb_build_object('ok', true, 'num', j.num);
  end if;
  perform pg_advisory_xact_lock(777001);
  select coalesce(max(num), 0) + 1 into n from public.cj_wg_jugadores;
  insert into public.cj_wg_jugadores (chaval_id, num) values (yo.id, n);
  return jsonb_build_object('ok', true, 'num', n);
end $$;
revoke all on function public.cj_wg_apuntar(text) from public;
grant execute on function public.cj_wg_apuntar(text) to anon, authenticated;

create or replace function public.cj_wg_salir(p_codigo text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  cod text := upper(regexp_replace(coalesce(p_codigo, ''), '[^A-Za-z0-9]', '', 'g'));
  yo public.cj_chavales; j public.cj_wg_jugadores;
begin
  select * into yo from public.cj_chavales where codigo = cod;
  if not found then return jsonb_build_object('ok', false, 'motivo', 'codigo'); end if;
  select * into j from public.cj_wg_jugadores where chaval_id = yo.id;
  if not found then return jsonb_build_object('ok', true); end if;
  if j.eliminado_en is not null then return jsonb_build_object('ok', false, 'motivo', 'eliminado'); end if;
  update public.cj_wg_jugadores set salio_en = now() where chaval_id = yo.id;
  return jsonb_build_object('ok', true);
end $$;
revoke all on function public.cj_wg_salir(text) from public;
grant execute on function public.cj_wg_salir(text) to anon, authenticated;

/* ---------- Números siempre 1..N hasta el día de inicio ----------
   Antes del inicio, cada vez que alguien entra o sale se reordenan según
   el orden de inscripción. Quien se sale pierde su número (0); si vuelve,
   va al final. Desde el día de inicio los números quedan fijos. */
create or replace function public.cj_wg_antes_inicio()
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce((select inicio is null or (now() at time zone 'Europe/Madrid')::date < inicio from public.cj_wg_config where id = 1), true);
$$;
revoke all on function public.cj_wg_antes_inicio() from public, anon;

create or replace function public.cj_wg_reinscripcion()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if old.salio_en is not null and new.salio_en is null and public.cj_wg_antes_inicio() then
    new.creado := now();
  end if;
  return new;
end $$;
revoke all on function public.cj_wg_reinscripcion() from public, anon, authenticated;

create or replace function public.cj_wg_renumerar()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if pg_trigger_depth() > 1 or not public.cj_wg_antes_inicio() then return null; end if;
  with o as (
    select chaval_id, row_number() over (order by creado, chaval_id) as n
    from public.cj_wg_jugadores where salio_en is null)
  update public.cj_wg_jugadores j set num = o.n from o where j.chaval_id = o.chaval_id and j.num <> o.n;
  update public.cj_wg_jugadores set num = 0 where salio_en is not null and num <> 0;
  return null;
end $$;
revoke all on function public.cj_wg_renumerar() from public, anon, authenticated;

drop trigger if exists cj_wg_reinscripcion on public.cj_wg_jugadores;
create trigger cj_wg_reinscripcion before update of salio_en on public.cj_wg_jugadores
  for each row execute function public.cj_wg_reinscripcion();
drop trigger if exists cj_wg_renumerar on public.cj_wg_jugadores;
create trigger cj_wg_renumerar after insert or delete or update of salio_en, creado on public.cj_wg_jugadores
  for each statement execute function public.cj_wg_renumerar();

create or replace function public.cj_wg_apuntar(p_codigo text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  cod text := upper(regexp_replace(coalesce(p_codigo, ''), '[^A-Za-z0-9]', '', 'g'));
  yo public.cj_chavales; cfg public.cj_wg_config; n int;
begin
  select * into cfg from public.cj_wg_config where id = 1;
  if not found or not cfg.activo then return jsonb_build_object('ok', false, 'motivo', 'inactivo'); end if;
  if not cfg.inscripciones then return jsonb_build_object('ok', false, 'motivo', 'cerrado'); end if;
  select * into yo from public.cj_chavales where codigo = cod;
  if not found then return jsonb_build_object('ok', false, 'motivo', 'codigo'); end if;
  perform pg_advisory_xact_lock(777001);
  if exists (select 1 from public.cj_wg_jugadores where chaval_id = yo.id) then
    update public.cj_wg_jugadores set salio_en = null where chaval_id = yo.id and salio_en is not null;
  else
    select coalesce(max(num), 0) + 1 into n from public.cj_wg_jugadores where salio_en is null;
    insert into public.cj_wg_jugadores (chaval_id, num) values (yo.id, n);
  end if;
  select num into n from public.cj_wg_jugadores where chaval_id = yo.id;
  return jsonb_build_object('ok', true, 'num', n);
end $$;
revoke all on function public.cj_wg_apuntar(text) from public;
grant execute on function public.cj_wg_apuntar(text) to anon, authenticated;

/* ---------- Infectados ----------
   Al caer en un juego, el jugador queda infectado. Tiene hasta antes del
   próximo juego para curarse: el equipo decide quién y cómo (nota visible).
   Si no se cura, el equipo lo elimina del todo. */
alter table public.cj_wg_jugadores add column if not exists infectado_dia bigint references public.cj_wg_dias(id) on delete set null;
alter table public.cj_wg_jugadores add column if not exists infectado_en timestamptz;
alter table public.cj_wg_jugadores add column if not exists curado_en timestamptz;
alter table public.cj_wg_jugadores add column if not exists cura_nota text check (length(cura_nota) <= 200);
create index if not exists cj_wg_jugadores_infectado_dia on public.cj_wg_jugadores (infectado_dia);
create index if not exists cj_wg_jugadores_eliminado_dia on public.cj_wg_jugadores (eliminado_dia);
-- cj_wg_portal y cj_wg_salir se actualizaron con los campos infectado/curado
-- (ver migración «wild_game_infectados» en Supabase).

/* ---------- La infección caduca sola ----------
   Si llega el día del siguiente juego y el infectado no se ha curado,
   pasa a eliminado. Mi Refugio lo calcula al momento (cj_wg_portal) y la app
   del equipo lo guarda al cargar (cj_wg_vencer). El equipo solo cura. */
create or replace function public.cj_wg_vence(p_dia bigint)
returns date language sql stable security definer set search_path = '' as $$
  select min(d2.fecha) from public.cj_wg_dias d2
  where d2.fecha > (select d.fecha from public.cj_wg_dias d where d.id = p_dia);
$$;
revoke all on function public.cj_wg_vence(bigint) from public, anon;
grant execute on function public.cj_wg_vence(bigint) to authenticated;

create or replace function public.cj_wg_vencer()
returns int language plpgsql volatile security definer set search_path = '' as $$
declare n int; hoy date := (now() at time zone 'Europe/Madrid')::date;
begin
  if not public.cj_es_equipo() then raise exception 'Sin permiso'; end if;
  update public.cj_wg_jugadores j
     set eliminado_en = (public.cj_wg_vence(j.infectado_dia)::timestamp at time zone 'Europe/Madrid'),
         eliminado_dia = j.infectado_dia
   where j.infectado_en is not null and j.eliminado_en is null and j.salio_en is null
     and public.cj_wg_vence(j.infectado_dia) <= hoy;
  get diagnostics n = row_count;
  return n;
end $$;
revoke all on function public.cj_wg_vencer() from public, anon;
grant execute on function public.cj_wg_vencer() to authenticated;
-- cj_wg_portal: ver migraciones «wild_game_portal_yo» y «wild_game_portal_sin_siguiente».
-- Desde el 29/11: cj_wg_portal devuelve todos los juegos (también los futuros) para que
-- los chavales lean las instrucciones con tiempo (migración «wild_game_juegos_visibles»).
-- 03/12: con las inscripciones cerradas nadie puede salirse (cj_wg_salir → 'lista_cerrada'),
-- migración «wild_game_lista_cerrada».

/* ---------- Aviso a todos los jugadores (con confirmación de lectura) ----------
   cj_wg_config.aviso / aviso_id; cj_wg_avisos_vistos (chaval_id, aviso_id);
   cj_wg_aviso_visto(codigo, aviso) lo marca el chaval al pulsar «¡Entendido!».
   cj_wg_portal devuelve 'aviso': {id, texto, visto}. Migración «wild_game_avisos». */

/* ---------- Pulseras (solo el equipo) ---------- */
alter table public.cj_wg_jugadores add column if not exists pulsera_en timestamptz;  -- null = pendiente

/* ---------- Historial y rangos (04/12) ----------
   cj_wg_dias.cerrado_en: el equipo termina el juego y quien lo pasó sano sube de rango.
   cj_wg_eventos (infectado / curado / muerto por juego) se rellena solo con un trigger
   sobre cj_wg_jugadores. cj_wg_portal devuelve 'eventos', 'cerrado' y 'elim_dia'.
   Migración «wild_game_historial_rangos». Rangos (en wg-comun.js): Superviviente →
   Superviviente experimentado → Saqueador → Guardián del Refugio → Leyenda de la Zona Cero. */
-- 04/12: cj_wg_dias.hora (hora del juego) y cj_wg_portal devuelve 'hora' y 'empieza' para la cuenta atrás
-- (migración «wild_game_hora_juego»). La orda: 19:00.
-- 04/12: cj_wg_config.curas (formas de curarse, una por línea) y cj_wg_portal devuelve 'curas'
-- (migración «wild_game_formas_curarse»).
-- 04/12: cj_wg_curas_usadas (chaval_id, opcion, dia_id): cada forma de curarse sirve una vez por jugador.
-- cj_wg_portal devuelve yo.curas_usadas (migración «wild_game_curas_usadas»).
-- 05/12: la infección dura dos juegos más (cj_wg_vence = 3.er juego después del de la infección,
-- migración «wild_game_infeccion_dos_juegos»). Curarse cuesta 1 cura + 1 por cada juego jugado
-- estando infectado (máx. 3); lo calcula WG.costeCura en wg-comun.js.
-- 05/12: partidas con roles secretos (El Refugio): cj_wg_partidas, cj_wg_partida_jugadores,
-- cj_wg_iniciar_partida(partida) reparte zombis (≤5: 1, ≤10: 2, más: 3). cj_wg_portal devuelve 'partida'
-- con el rol del chaval solo cuando está en juego. Migración «wild_game_partidas_roles».
-- 05/12: muere al TERMINAR el 3.er juego después del de la infección (cj_wg_caducada), no al llegar su día.
-- Coste: 1 cura hasta que termine el siguiente juego, 2 hasta el otro, 3 hasta el 3.º.
-- Arreglo: 33 infectados de La orda pasados a muertos por la regla antigua vuelven a infectados
-- (migración «wild_game_muere_al_terminar_4o»).

-- 2026-12-05 · Roles sanadora (Kura) y ejecutor (Syba) en El Refugio
-- rol check: ('zombi','superviviente','sanadora','ejecutor')
-- cj_wg_iniciar_partida: tras los zombis, 1 sanadora si quedan ≥2 supervivientes y 1 ejecutor si quedan ≥3.

-- 2026-12-06 · Los avisos caducan a medianoche (migración cj_wg_aviso_caduca)
-- cj_wg_config.aviso_dia (lo pone el trigger cj_wg_aviso_dia al cambiar aviso/aviso_id);
-- cj_wg_portal solo devuelve el aviso si aviso_dia >= hoy (Europe/Madrid).

-- 2026-12-06 · Juegos con o sin roles (migración cj_wg_dias_roles)
-- cj_wg_dias.roles (bool, por defecto false; El Refugio = true). cj_wg_portal devuelve 'roles' en cada día.
-- Sin roles, la «partida» sirve solo como lista de quién juega (escaneando el QR).

-- 2026-12-09 · Infección secreta (migración cj_wg_infeccion_secreta)
-- cj_wg_dias.modo: 'lista' | 'roles' | 'infeccion'. Rol nuevo 'portador' (el infectado oculto).
-- cj_wg_infecciones (de → a, adivina, acierto, resuelto). RPC anon: cj_inf_infectar, cj_inf_adivinar.
-- RPC equipo: cj_inf_resolver, cj_inf_nuevo_portador. cj_wg_iniciar_partida elige 1 portador en modo infeccion.
-- cj_wg_portal: 'modo' en cada día y 'inf' (lista, adivinar, esperando, mio, hechas, portadores, ganador) en la partida.
-- 2026-12-09 · Infección secreta por rondas (migración cj_inf_rondas): tras cada ronda resuelta,
-- cj_inf_comprobar elige un nuevo portador al azar (distinto del anterior). Gana el último en pie (ganador = 'superviviente').
-- cj_inf_estado devuelve 'rondas' (públicas una vez resueltas).
-- 2026-12-09 · Ronda manual (migración cj_inf_ronda_manual): tras resolver no hay infectado hasta que el
-- equipo llama a cj_inf_siguiente_ronda(partida). cj_inf_estado devuelve 'entre_rondas'.
