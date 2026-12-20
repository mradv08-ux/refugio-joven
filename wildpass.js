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
  const merch = ((tienda && tienda.pedidos) || []).filter(x => x.estado === 'entregado')
    .map(x => ({ img: x.img, nombre: x.nombre + (x.talla ? ` · ${x.talla}` : ''), fecha: x.entregado ? fechaCorta(x.entregado) : '' }));
  $('#wp-merch').innerHTML = `<h2 class="seccion">🛍️ Mi merchandising</h2>
    ${merch.length ? `<p class="resumen">Tienes ${merch.length} pieza${merch.length === 1 ? '' : 's'} de The Wild Side 🔥</p><div class="wp-merch">${merch.map(m => `<div class="wp-merch-item">${m.img ? `<img src="${WG.esc(m.img)}" alt="">` : '<span>🛍️</span>'}<b>${WG.esc(m.nombre)}</b><small>${WG.esc(m.fecha || '')}</small></div>`).join('')}</div>`
      : `<div class="tarjeta wp-merch-vacio">
        <div class="wp-merch">
          <div class="wp-merch-item vacio"><span>🧥</span><b>Sudadera TWS</b></div>
          <div class="wp-merch-item vacio"><span>👕</span><b>¿?</b></div>
          <div class="wp-merch-item vacio"><span>🧢</span><b>¿?</b></div>
        </div>
        <p>Aún no tienes merchandising de The Wild Side. Cuando compres algo, aparecerá aquí.</p>
        <button type="button" class="btn btn-borde" data-wp-tienda>🛍️ Ver la tienda</button>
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
  if (v !== 'act' && v !== 'tienda') v = 'dni';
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
  wpPintarTienda();
  // Punto en «Actividades»: juego o lista en la Casa, partida del Wild Game, aviso sin leer o actividad nueva
  const enJuego = datos.juegos.some(j => (j.uso && j.uso.yo) || j.espera.some(e => e.yo));
  const p = wg && wg.partida, vistas = actVistas();
  const wild = juegaWG() && ((p && p.unido && p.estado === 'en_juego') || (wg.aviso && !wg.aviso.visto));
  $('#wp-punto-act').classList.toggle('oculto', pestana === 'act' || !(enJuego || wild || acts.some(a => !vistas.includes(a.id))));
  if (!pestanasListas) {
    pestanasListas = true;
    try { wpSub = sessionStorage.getItem('wp-sub') || null; } catch (e) { wpSub = null; }
    if (!['act', 'dni', 'tienda'].includes(pestana)) pestana = 'act';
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

/* ---------- Tienda ---------- */
const euros = n => n == null ? 'Consultar precio' : `${Number(n).toLocaleString('es-ES', { minimumFractionDigits: Number(n) % 1 ? 2 : 0, maximumFractionDigits: 2 })} €`;
let wpTalla = null, wpFoto = 0;
function wpPintarTienda() {
  const caja = $('#wp-tienda');
  if (!caja) return;
  const prods = (tienda && tienda.productos) || [];
  const pend = ((tienda && tienda.pedidos) || []).filter(x => x.estado === 'pendiente');
  $('#wp-mis-pedidos').innerHTML = pend.length ? `<div class="tarjeta wp-pedidos"><b>🧾 Tus reservas</b>
      ${pend.map(x => `<div class="wp-pedido">${x.img ? `<img src="${WG.esc(x.img)}" alt="">` : ''}<span><b>${WG.esc(x.nombre)}</b><small>${x.talla ? `Talla ${WG.esc(x.talla)} · ` : ''}${euros(x.precio)}</small></span>
        <button type="button" class="btn-enlace" data-wp-cancelar="${x.id}">Cancelar</button></div>`).join('')}
      <small class="resumen">Págalo y recógelo en persona. Cuando te lo den, aparecerá en tu DNI.</small></div>` : '';
  caja.innerHTML = prods.length ? prods.map(p => `<button type="button" class="wp-prod-tarjeta" data-wp-prod="${p.id}">
      <span class="wp-prod-foto">${p.img ? `<img src="${WG.esc(p.img)}" alt="" loading="lazy">` : '🛍️'}</span>
      <b>${WG.esc(p.nombre)}</b><span class="wp-precio">${euros(p.precio)}</span>
      ${pend.some(x => x.producto === p.id) ? '<span class="wp-chip reserva">🧾 Reservado</span>' : ''}
    </button>`).join('') : '<p class="resumen">Muy pronto habrá cosas aquí 🔥</p>';
}
function wpAbrirProducto(id) {
  const p = ((tienda && tienda.productos) || []).find(x => x.id === id);
  if (!p) return;
  wpTalla = p.tallas.length === 1 ? p.tallas[0] : null;
  wpFoto = 0;
  const fotos = (p.imgs && p.imgs.length ? p.imgs : (p.img ? [p.img] : []));
  const pintarCaja = () => {
    $('#wp-prod-caja').innerHTML = `
      <button type="button" class="wp-prod-x" data-wp-prod-cerrar aria-label="Cerrar">✕</button>
      <div class="wp-prod-grande">${fotos.length ? `<img src="${WG.esc(fotos[wpFoto])}" alt="${WG.esc(p.nombre)}">` : '<span>🛍️</span>'}
        ${fotos.length > 1 ? `<button type="button" class="wp-foto-sig" data-wp-foto="${(wpFoto + 1) % fotos.length}" aria-label="Ver otra foto">›</button>` : ''}</div>
      ${fotos.length > 1 ? `<div class="wp-miniaturas">${fotos.map((f, i) => `<button type="button" class="wp-mini ${i === wpFoto ? 'on' : ''}" data-wp-foto="${i}"><img src="${WG.esc(f)}" alt="Foto ${i + 1}"></button>`).join('')}</div>` : ''}
      <h3>${WG.esc(p.nombre)}</h3>
      <div class="wp-precio grande">${euros(p.precio)}</div>
      ${p.descripcion ? `<p>${WG.esc(p.descripcion)}</p>` : ''}
      ${p.tallas.length ? `<div class="wp-tallas">${p.tallas.map(t => `<button type="button" class="wp-talla ${wpTalla === t ? 'on' : ''}" data-wp-talla="${WG.esc(t)}">${WG.esc(t)}</button>`).join('')}</div>` : ''}
      <button type="button" class="btn btn-verde btn-grande" data-wp-pedir="${p.id}" ${p.tallas.length && !wpTalla ? 'disabled' : ''}>${p.tallas.length && !wpTalla ? 'Elige tu talla' : '🙋 Lo quiero'}</button>
      <small class="resumen">Lo reservas aquí y lo pagas y recoges en persona.</small>`;
  };
  wpAbrirProducto.pintar = pintarCaja;
  pintarCaja();
  $('#wp-prod').classList.remove('oculto');
}
const MOTIVOS_TIENDA = { talla: 'Elige una talla.', muchos: 'Ya tienes 3 reservas pendientes. Recoge alguna primero.', ya: 'Ya lo tienes reservado.', no_existe: 'Este producto ya no está disponible.', codigo: 'Tu código no vale. Pide uno nuevo.' };
async function rpcTienda(fn, cuerpo) {
  const r = await fetch(`${CFG.supabaseUrl}/rest/v1/rpc/${fn}`, {
    method: 'POST', headers: { 'Content-Type': 'application/json', apikey: CFG.supabaseKey, Authorization: `Bearer ${CFG.supabaseKey}` },
    body: JSON.stringify(Object.assign({ p_codigo: codigo }, cuerpo))
  });
  return r.ok ? r.json() : null;
}
document.addEventListener('click', async (ev) => {
  if (ev.target.closest('[data-wp-tienda]')) return cambiarPestana('tienda');
  const pr = ev.target.closest('[data-wp-prod]');
  if (pr) return wpAbrirProducto(Number(pr.dataset.wpProd));
  if (ev.target.closest('[data-wp-prod-cerrar]') || ev.target.id === 'wp-prod') return $('#wp-prod').classList.add('oculto');
  const fo = ev.target.closest('[data-wp-foto]');
  if (fo) { wpFoto = Number(fo.dataset.wpFoto); return wpAbrirProducto.pintar(); }
  const t = ev.target.closest('[data-wp-talla]');
  if (t) { wpTalla = t.dataset.wpTalla; return wpAbrirProducto.pintar(); }
  const pe = ev.target.closest('[data-wp-pedir]');
  if (pe) {
    pe.disabled = true;
    try {
      const r = await rpcTienda('cj_tienda_pedir', { p_producto: Number(pe.dataset.wpPedir), p_talla: wpTalla || '' });
      if (!r || !r.ok) { alert(MOTIVOS_TIENDA[r && r.motivo] || 'No se ha podido. Inténtalo otra vez.'); pe.disabled = false; return; }
      try { navigator.vibrate && navigator.vibrate([30, 40, 30]); } catch (e) { /* nada */ }
      $('#wp-prod').classList.add('oculto');
      tienda = await pedirTienda(codigo); pintarPestanas();
      alert('🧾 ¡Reservado! Págalo y recógelo en persona.');
    } catch (e) { alert('Sin conexión. Inténtalo otra vez.'); pe.disabled = false; }
    return;
  }
  const ca = ev.target.closest('[data-wp-cancelar]');
  if (ca) {
    if (!confirm('¿Cancelar esta reserva?')) return;
    ca.disabled = true;
    try { await rpcTienda('cj_tienda_cancelar', { p_pedido: Number(ca.dataset.wpCancelar) }); tienda = await pedirTienda(codigo); pintarPestanas(); }
    catch (e) { alert('Sin conexión. Inténtalo otra vez.'); ca.disabled = false; }
  }
});
