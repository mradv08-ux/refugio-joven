'use strict';
/* =========================================================
   Wild Pass (Mi Refugio + Wild Pass en una sola app)
   Usa todo lo de mi.js y cambia la forma de organizarlo:
   · Mi DNI: carnet, en qué actividades participa y su merchandising
   · Actividades: Casa de la Juventud (QR + juegos y reservas),
     Wild Game y el resto de actividades (bolas de choque…)
   ========================================================= */
let wpSub = null;   // null (lista) | 'casa' | 'wild' | 'act:ID'

function wpEstadoWG() {
  const yo = wg && wg.yo;
  if (!juegaWG()) return null;
  const n = Math.min(WG.calcular(wg).pasados.get(yo.num) || 0, WG.RANGOS.length - 1);
  if (yo.eliminado) return { clase: 'muerto', txt: '💀 Caído', rango: WG.RANGOS[n] };
  if (yo.infectado) return { clase: 'inf', txt: '☣ Infectado', rango: WG.RANGOS[n] };
  return { clase: 'sano', txt: '🟢 Sano', rango: WG.RANGOS[n] };
}
function wpCasaEstado() {
  const d = datos;
  const jugando = d.juegos.find(j => j.uso && j.uso.yo);
  const espera = d.juegos.map(j => ({ j, e: j.espera.find(x => x.yo) })).find(x => x.e);
  if (jugando) return `🎮 Jugando a ${esc(jugando.nombre)}`;
  if (espera) return `⏳ ${esc(espera.j.nombre)} · nº ${espera.e.pos} en la lista`;
  return d.dentro_hoy ? '✅ Dentro hoy' : '🚪 Enseña tu QR en la puerta';
}

/* ---------- Mi DNI: actividades y merchandising ---------- */
function wpPintarDNI() {
  const d = datos, filas = [];
  filas.push(`<button type="button" class="wp-fila" data-wp-ir="casa"><span class="wp-fila-ico">🏠</span>
      <span class="wp-fila-txt"><b>Casa de la Juventud</b><small>${d.dias_total} día${d.dias_total === 1 ? '' : 's'} · ${wpCasaEstado()}</small></span><span class="wp-flecha">›</span></button>`);
  const e = wpEstadoWG();
  if (e) filas.push(`<button type="button" class="wp-fila" data-wp-ir="wild"><span class="wp-fila-ico">☢️</span>
      <span class="wp-fila-txt"><b>Wild Game</b><small>${WG.esc(WG.sup(wg.yo.num))} · ${WG.esc(e.rango)}</small></span>
      <span class="wp-estado ${e.clase}">${e.txt}</span></button>`);
  acts.filter(a => a.puesto).forEach(a => {
    const dentro = !a.plazas || a.puesto <= a.plazas;
    filas.push(`<button type="button" class="wp-fila" data-wp-ir="act:${a.id}"><span class="wp-fila-ico">${WG.esc(a.icono || '🎟️')}</span>
      <span class="wp-fila-txt"><b>${WG.esc(a.nombre)}</b><small>${cuandoMi(a).replace('📅 ', '')}</small></span>
      <span class="wp-estado ${dentro ? 'sano' : 'reserva'}">${dentro ? '✅ Apuntado' : '⏳ Reserva'}</span></button>`);
  });
  $('#wp-mis-act').innerHTML = `<h2 class="seccion">Mis actividades</h2><div class="wp-filas">${filas.join('')}</div>`;

  // Merchandising (próximamente: lo que compre aparecerá aquí)
  const merch = Array.isArray(d.merch) ? d.merch : [];
  $('#wp-merch').innerHTML = `<h2 class="seccion">🛍️ Mi merchandising</h2>
    ${merch.length ? `<div class="wp-merch">${merch.map(m => `<div class="wp-merch-item"><span>${WG.esc(m.icono || '🧥')}</span><b>${WG.esc(m.nombre)}</b><small>${WG.esc(m.fecha || '')}</small></div>`).join('')}</div>`
      : `<div class="tarjeta wp-merch-vacio">
        <div class="wp-merch">
          <div class="wp-merch-item vacio"><span>🧥</span><b>Sudadera TWS</b></div>
          <div class="wp-merch-item vacio"><span>👕</span><b>¿?</b></div>
          <div class="wp-merch-item vacio"><span>🧢</span><b>¿?</b></div>
        </div>
        <p>Aún no tienes merchandising de The Wild Side. Cuando compres algo, aparecerá aquí.</p>
      </div>`}`;
}

/* ---------- Actividades ---------- */
function wpTarjeta({ ir, ico, tit, sub, estado, clase = '', desc = '' }) {
  return `<button type="button" class="wp-act ${clase}" data-wp-ir="${ir}">
    <span class="wp-act-ico">${ico}</span>
    <span class="wp-act-txt"><b>${tit}</b><small>${sub}</small>${desc ? `<em>${desc}</em>` : ''}</span>
    <span class="wp-act-pie">${estado}<span class="wp-flecha">›</span></span>
  </button>`;
}
function wpPintarActividades() {
  const d = datos, tarjetas = [];
  tarjetas.push(wpTarjeta({ ir: 'casa', ico: '🏠', tit: 'Casa de la Juventud', sub: 'Centro Joven · San Juan del Puerto', clase: 'casa',
    desc: 'Tu QR para entrar, los juegos y las listas de espera.', estado: `<span class="wp-chip ${d.dentro_hoy ? 'sano' : ''}">${wpCasaEstado()}</span>` }));
  if (wg) {
    const e = wpEstadoWG();
    tarjetas.push(wpTarjeta({ ir: 'wild', ico: '☢️', tit: 'Wild Game', sub: `En marcha · ${(wg.jugadores || []).length} supervivientes`, clase: 'wild',
      estado: e ? `<span class="wp-chip ${e.clase}">${e.txt}</span>` : '<span class="wp-chip cerrada">🔒 Inscripción cerrada</span>' }));
  }
  acts.forEach(a => {
    const dentro = a.puesto && (!a.plazas || a.puesto <= a.plazas);
    const est = a.puesto ? (dentro ? '<span class="wp-chip sano">✅ Apuntado</span>' : '<span class="wp-chip reserva">⏳ Reserva</span>')
      : (!a.abierta ? '<span class="wp-chip cerrada">🔒 Cerrada</span>' : '<span class="wp-chip abierta">🙋 Apúntate</span>');
    tarjetas.push(wpTarjeta({ ir: `act:${a.id}`, ico: WG.esc(a.icono || '🎟️'), tit: WG.esc(a.nombre), sub: cuandoMi(a).replace('📅 ', ''), estado: est }));
  });
  $('#wp-act-lista').innerHTML = tarjetas.join('');

  // Casa: QR de entrada
  $('#wp-casa-qr').innerHTML = `<div class="tarjeta wp-qr">
      <button type="button" class="wp-qr-img" data-pase-grande aria-label="Ver mi QR en grande">${qrSVG()}</button>
      <div class="wp-qr-txt"><b>Tu QR para entrar</b><span class="mono">${esc(bonito(codigo))}</span>
        <small>${d.dentro_hoy ? '✅ Ya has fichado hoy' : 'Enséñalo en recepción al llegar'}</small>
        <button type="button" class="btn-enlace" data-pase-grande>Ver en grande</button></div>
    </div>`;
  // Wild Game para quien no juega
  $('#wp-wild-cerrado').innerHTML = wg && !juegaWG() ? `<div class="tarjeta act-mi act-wg"><div class="act-mi-cab"><span class="act-mi-ico">☢️</span>
      <div><b>Wild Game</b><small>En marcha · ${(wg.jugadores || []).length} supervivientes</small></div></div>
      ${wg.intro ? `<p class="act-mi-desc">${WG.esc(wg.intro)}</p>` : ''}
      <div class="act-yo cerrada">🔒 Inscripción cerrada: ya no se puede entrar en este Wild Game.</div></div>` : '';
  $('#m-wild').hidden = !juegaWG();
  // Detalle de una actividad
  if (wpSub && wpSub.startsWith('act:')) {
    const a = acts.find(x => x.id === Number(wpSub.slice(4)));
    if (a) $('#wp-act-detalle').innerHTML = tarjetaActMi(a); else wpSub = null;
  }
  wpMostrarSub();
}
function wpMostrarSub() {
  $('#wp-act-inicio').classList.toggle('oculto', !!wpSub);
  $('#wp-sub-casa').classList.toggle('oculto', wpSub !== 'casa');
  $('#wp-sub-wild').classList.toggle('oculto', wpSub !== 'wild');
  $('#wp-sub-act').classList.toggle('oculto', !(wpSub && wpSub.startsWith('act:')));
}
function wpIr(destino) {
  wpSub = destino || null;
  try { sessionStorage.setItem('wp-sub', wpSub || ''); } catch (e) { /* nada */ }
  cambiarPestana('act', true);
  wpPintarActividades();
  window.scrollTo({ top: 0 });
}

/* ---------- Pestañas (sustituyen a las de mi.js) ---------- */
// eslint-disable-next-line no-func-assign
cambiarPestana = function (v, interno) {
  if (v === 'wild') { if (!interno) return wpIr('wild'); v = 'act'; }
  if (v === 'juegos') { if (!interno) return wpIr('casa'); v = 'act'; }
  if (v !== 'act') v = 'dni';
  if (v === 'act') actVistas(acts.map(a => a.id));
  pestana = v;
  try { sessionStorage.setItem('cj-mi-pestana', v); } catch (e) { /* nada */ }
  document.querySelectorAll('.barra .tab').forEach(t => t.classList.toggle('activo', t.dataset.mv === v));
  document.querySelectorAll('.mv').forEach(s => s.classList.toggle('oculto', s.id !== 'mv-' + v));
  if (!interno) window.scrollTo({ top: 0 });
  pintarPestanas();
};
// eslint-disable-next-line no-func-assign
pintarPestanas = function () {
  if (!datos) return;
  wpPintarDNI();
  wpPintarActividades();
  // Punto en «Actividades»: juego o lista en la Casa, partida del Wild Game, aviso sin leer o actividad nueva
  const enJuego = datos.juegos.some(j => (j.uso && j.uso.yo) || j.espera.some(e => e.yo));
  const p = wg && wg.partida, vistas = actVistas();
  const wild = juegaWG() && ((p && p.unido && p.estado === 'en_juego') || (wg.aviso && !wg.aviso.visto));
  $('#wp-punto-act').classList.toggle('oculto', pestana === 'act' || !(enJuego || wild || acts.some(a => !vistas.includes(a.id))));
  if (!pestanasListas) {
    pestanasListas = true;
    try { wpSub = sessionStorage.getItem('wp-sub') || null; } catch (e) { wpSub = null; }
    if (pestana !== 'act' && pestana !== 'dni') pestana = 'act';
    cambiarPestana(pestana, true);
  }
};
document.addEventListener('click', (ev) => {
  const ir = ev.target.closest('[data-wp-ir]');
  if (ir) return wpIr(ir.dataset.wpIr);
  if (ev.target.closest('[data-wp-volver]')) return wpIr(null);
  // Tocar «Actividades» estando dentro de una vuelve a la lista
  const t = ev.target.closest('.barra .tab[data-mv="act"]');
  if (t && pestana === 'act' && wpSub) setTimeout(() => wpIr(null), 0);
});
