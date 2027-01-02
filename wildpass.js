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

/* ---------- Insignias (trofeos) ---------- */
function trofeoSVG() {
  return `<svg class="wp-trofeo" viewBox="0 0 120 130" aria-hidden="true">
    <defs><linearGradient id="oro" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff3b0"/><stop offset=".45" stop-color="#ffcc2e"/><stop offset="1" stop-color="#b07a12"/></linearGradient>
      <radialGradient id="fuego" cx=".5" cy=".8" r=".7"><stop offset="0" stop-color="#ffcc2e"/><stop offset=".6" stop-color="#f06a12"/><stop offset="1" stop-color="#f06a12" stop-opacity="0"/></radialGradient></defs>
    <path d="M60 4 C70 18 64 26 72 34 C80 24 78 16 84 10 C96 30 92 50 60 58 C28 50 24 30 36 10 C42 16 40 24 48 34 C56 26 50 18 60 4Z" fill="url(#fuego)" opacity=".9"/>
    <path d="M34 26 H86 V44 C86 64 74 76 60 78 C46 76 34 64 34 44Z" fill="url(#oro)" stroke="#7a5208" stroke-width="2"/>
    <path d="M34 32 C18 32 16 54 36 58" fill="none" stroke="url(#oro)" stroke-width="6"/><path d="M86 32 C102 32 104 54 84 58" fill="none" stroke="url(#oro)" stroke-width="6"/>
    <rect x="53" y="78" width="14" height="16" fill="url(#oro)"/><rect x="38" y="94" width="44" height="12" rx="3" fill="url(#oro)" stroke="#7a5208" stroke-width="2"/>
    <rect x="32" y="106" width="56" height="14" rx="3" fill="#1a1a1a" stroke="#ffcc2e" stroke-width="2"/>
    <circle cx="60" cy="48" r="13" fill="#1a1a1a"/><circle cx="60" cy="48" r="3" fill="#ffcc2e"/>
    ${[0, 120, 240].map(g => { const a1 = (g - 120) * Math.PI / 180, a2 = (g - 60) * Math.PI / 180;
      return `<path d="M60 48 L${60 + 11 * Math.cos(a1)} ${48 + 11 * Math.sin(a1)} A11 11 0 0 1 ${60 + 11 * Math.cos(a2)} ${48 + 11 * Math.sin(a2)}Z" fill="#ffcc2e"/>`; }).join('')}
  </svg>`;
}
function wpInsignia(i) {
  return `<div class="wp-insignia ${WG.esc(i.tipo)}">${trofeoSVG()}
    <div><b>${WG.esc(i.titulo)}</b>${i.detalle ? `<small>${WG.esc(i.detalle)}</small>` : ''}</div></div>`;
}

/* ---------- Mi DNI: actividades y merchandising ---------- */
function wpPintarDNI() {
  const d = datos, filas = [];
  filas.push(`<button type="button" class="wp-fila" data-wp-ir="casa"><span class="wp-fila-ico">🏠</span>
      <span class="wp-fila-txt"><b>Casa de la Juventud</b><small>${d.dias_total} día${d.dias_total === 1 ? '' : 's'} · ${wpCasaEstado()}</small></span><span class="wp-flecha">›</span></button>`);
  const e = wpEstadoWG();
  if (e) filas.push(`<button type="button" class="wp-fila" data-wp-ir="wild"><span class="wp-fila-ico">☢️</span>
      <span class="wp-fila-txt"><b>Wild Game</b><small>${WG.esc(WG.sup(wg.yo.num))}</small></span>
      <span class="wp-estado ${e.clase}">${e.txt}</span></button>`);
  acts.filter(a => a.puesto).forEach(a => {
    const dentro = !a.plazas || a.puesto <= a.plazas;
    filas.push(`<button type="button" class="wp-fila" data-wp-ir="act:${a.id}"><span class="wp-fila-ico">${WG.esc(a.icono ?? '🎟️')}</span>
      <span class="wp-fila-txt"><b>${WG.esc(a.nombre)}</b><small>${cuandoMi(a).replace('📅 ', '')}</small></span>
      <span class="wp-estado ${dentro ? 'sano' : 'reserva'}">${a.por_grupo ? '✅ Pedida' : dentro ? '✅ Apuntado' : '⏳ Reserva'}</span></button>`);
  });
  // Cambiar el nombre: una vez; después hace falta permiso de un monitor
  const cajaNombre = $('#wp-nombre');
  if (cajaNombre && !cajaNombre.querySelector('form')) cajaNombre.innerHTML = d.puede_cambiar_nombre
    ? '<button type="button" class="btn-enlace wp-cambiar-nombre" data-wp-nombre>✏️ ¿Tu nombre está mal? Cámbialo (solo una vez)</button>' : '';
  const ins = d.insignias || [];
  $('#wp-mis-act').innerHTML = (ins.length ? `<h2 class="seccion">🏆 Mis insignias</h2><div class="wp-insignias">${ins.map(wpInsignia).join('')}</div>` : '')
    + `<h2 class="seccion">Mis actividades</h2><div class="wp-filas">${filas.join('')}</div>`;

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
function wpTarjeta({ ir, ico, tit, sub, estado, clase = '', desc = '', foto = '' }) {
  return `<button type="button" class="wp-act ${clase} ${foto ? 'con-foto' : ''} ${ico ? '' : 'sin-ico'}" data-wp-ir="${ir}">
    ${foto ? `<img class="wp-act-foto" src="${foto}" alt="">` : ''}
    ${ico ? `<span class="wp-act-ico">${ico}</span>` : ''}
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
    const est = a.por_grupo ? (a.mis_personas ? `<span class="wp-chip sano">✅ Pedida · ${a.mis_personas} pers.</span>` : `<span class="wp-chip abierta">${String(Number(a.precio || 0)).replace('.', ',')} €${a.por_hora ? '/h' : ''} el grupo</span>`)
      : a.puesto ? (dentro ? '<span class="wp-chip sano">✅ Apuntado</span>' : '<span class="wp-chip reserva">⏳ Reserva</span>')
      : (!a.abierta ? '<span class="wp-chip cerrada">🔒 Cerrada</span>' : '<span class="wp-chip abierta">🙋 Apúntate</span>');
    tarjetas.push(wpTarjeta({ ir: `act:${a.id}`, foto: a.img ? WG.esc(a.img) : '', ico: WG.esc(a.icono ?? '🎟️'), tit: WG.esc(a.nombre), sub: a.por_grupo && !a.fecha ? `Grupos de hasta ${a.max_grupo || 10} · día a convenir` : cuandoMi(a).replace('📅 ', ''), estado: est }));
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
  if (v !== 'act' && v !== 'tienda' && v !== 'b7') v = 'dni';
  if (v === 'b7' && typeof pintarB7 === 'function') pintarB7();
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
  wpPintarRedes();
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

/* ---------- Cambiar el nombre (una sola vez) ---------- */
document.addEventListener('click', (ev) => {
  if (ev.target.closest('[data-wp-nombre]')) {
    $('#wp-nombre').innerHTML = `<form class="tarjeta wp-form-nombre" id="wp-form-nombre">
      <label>Tu nombre y apellido<input id="wp-nuevo-nombre" maxlength="50" autocomplete="name" value="${WG.esc(datos.nombre)}"></label>
      <p class="resumen">⚠️ Solo puedes cambiarlo <b>una vez</b>. Si luego quieres cambiarlo otra vez, tendrás que pedírselo a un monitor.</p>
      <div class="fila-botones"><button type="submit" class="btn btn-verde">Guardar</button><button type="button" class="btn btn-borde" data-wp-nombre-cancelar>Cancelar</button></div>
    </form>`;
    $('#wp-nuevo-nombre').focus();
  }
  if (ev.target.closest('[data-wp-nombre-cancelar]')) { $('#wp-nombre').innerHTML = ''; wpPintarDNI(); }
});
document.addEventListener('submit', async (ev) => {
  if (ev.target.id !== 'wp-form-nombre') return;
  ev.preventDefault();
  const nuevo = $('#wp-nuevo-nombre').value.trim();
  if (nuevo === datos.nombre) { $('#wp-nombre').innerHTML = ''; return wpPintarDNI(); }
  if (!confirm(`¿Cambiar tu nombre a «${nuevo}»? Solo puedes hacerlo una vez.`)) return;
  const b = ev.target.querySelector('button[type=submit]'); b.disabled = true;
  try {
    const r = await fetch(`${CFG.supabaseUrl}/rest/v1/rpc/cj_portal_cambiar_nombre`, {
      method: 'POST', headers: { 'Content-Type': 'application/json', apikey: CFG.supabaseKey, Authorization: `Bearer ${CFG.supabaseKey}` },
      body: JSON.stringify({ p_codigo: codigo, p_nombre: nuevo })
    });
    const res = r.ok ? await r.json() : null;
    if (!res || !res.ok) {
      alert({ largo: 'El nombre tiene que tener entre 2 y 50 letras.', sin_permiso: 'Ya cambiaste tu nombre. Para cambiarlo otra vez, pídeselo a un monitor.', codigo: 'Tu código no vale.' }[res && res.motivo] || 'No se ha podido. Inténtalo otra vez.');
      b.disabled = false; return;
    }
    $('#wp-nombre').innerHTML = '';
    await entrar(codigo, true);
  } catch (e) { alert('Sin conexión. Inténtalo otra vez.'); b.disabled = false; }
});

/* ---------- Síguenos (redes de The Wild Side) ---------- */
const REDES = [
  { id: 'ig', nombre: 'Instagram', usuario: '@thewildside_es', url: 'https://www.instagram.com/thewildside_es/',
    svg: '<path d="M12 7.3a4.7 4.7 0 1 0 0 9.4 4.7 4.7 0 0 0 0-9.4zm0 7.7a3 3 0 1 1 0-6 3 3 0 0 1 0 6zm6-7.9a1.1 1.1 0 1 1-2.2 0 1.1 1.1 0 0 1 2.2 0zM21.9 7.2c-.1-1.6-.4-3-1.6-4.1C19.1 1.9 17.7 1.6 16.1 1.5 14.5 1.4 9.5 1.4 7.9 1.5 6.3 1.6 4.9 1.9 3.7 3.1 2.6 4.2 2.2 5.6 2.1 7.2c-.1 1.6-.1 6.6 0 8.2.1 1.6.4 3 1.6 4.2 1.2 1.1 2.6 1.5 4.2 1.6 1.6.1 6.6.1 8.2 0 1.6-.1 3-.4 4.2-1.6 1.1-1.2 1.5-2.6 1.6-4.2.1-1.6.1-6.6 0-8.2zm-2.1 10.1a3.3 3.3 0 0 1-1.9 1.9c-1.3.5-4.4.4-5.9.4s-4.6.1-5.9-.4a3.3 3.3 0 0 1-1.9-1.9c-.5-1.3-.4-4.4-.4-5.9s-.1-4.6.4-5.9a3.3 3.3 0 0 1 1.9-1.9c1.3-.5 4.4-.4 5.9-.4s4.6-.1 5.9.4a3.3 3.3 0 0 1 1.9 1.9c.5 1.3.4 4.4.4 5.9s.1 4.6-.4 5.9z"/>' },
  { id: 'tt', nombre: 'TikTok', usuario: '@thewildside_es', url: 'https://www.tiktok.com/@thewildside_es',
    svg: '<path d="M16.6 5.8A4.3 4.3 0 0 1 15.5 3h-3.1v12.4a2.6 2.6 0 1 1-2.6-2.6c.3 0 .5 0 .8.1V9.7a5.7 5.7 0 1 0 4.9 5.7V9a7.4 7.4 0 0 0 4.3 1.4V7.3a4.3 4.3 0 0 1-3.2-1.5z"/>' },
  { id: 'yt', nombre: 'YouTube', usuario: '@thewildside_business', url: 'https://www.youtube.com/@thewildside_business',
    svg: '<path d="M23 7.2a3 3 0 0 0-2.1-2.1C19 4.6 12 4.6 12 4.6s-7 0-8.9.5A3 3 0 0 0 1 7.2C.5 9.1.5 12 .5 12s0 2.9.5 4.8a3 3 0 0 0 2.1 2.1c1.9.5 8.9.5 8.9.5s7 0 8.9-.5a3 3 0 0 0 2.1-2.1c.5-1.9.5-4.8.5-4.8s0-2.9-.5-4.8zM9.7 15.1V8.9l5.8 3.1-5.8 3.1z"/>' },
];
function wpPintarRedes() {
  const caja = $('#wp-redes');
  if (!caja || caja.dataset.listo) return;
  caja.dataset.listo = '1';
  caja.innerHTML = `<h2 class="seccion">📣 Síguenos</h2>
    <div class="tarjeta wp-redes">
      <p>Entérate antes que nadie de juegos, actividades y merchandising nuevo de The Wild Side.</p>
      <div class="wp-redes-lista">${REDES.filter(r => r.url).map(r => `<a class="wp-red ${r.id}" href="${r.url}" target="_blank" rel="noopener">
        <span class="wp-red-ico"><svg viewBox="0 0 24 24" aria-hidden="true">${r.svg.replace('<path ', '<path fill="currentColor" ')}</svg></span>
        <span class="wp-red-txt"><b>${r.nombre}</b><small>${r.usuario}</small></span><span class="wp-flecha">↗</span></a>`).join('')}</div>
    </div>`;
}

/* ---------- Huellas (puntos de The Wild Side) ---------- */
const fmtH = n => String(Math.round(Number(n || 0))).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
function wpPintarHuellas() {
  const caja = $('#wp-huellas');
  if (!caja) return;
  const h = huellas;
  if (!h) { caja.innerHTML = ''; return; }
  const n = h.nivel || {}, sig = n.siguiente, R = h.reglas || {};
  const niveles = n.niveles || [];
  const ini = (niveles[n.idx] || {}).min || 0;
  const pct = sig ? Math.max(4, Math.min(100, (n.acts - ini) / Math.max(1, sig.min - ini) * 100)) : 100;
  const faltan = sig ? sig.min - n.acts : 0;
  const movs = h.movs || [];
  caja.innerHTML = `<h2 class="seccion">🐾 Mis Huellas</h2>
    <div class="tarjeta wp-huellas">
      <div class="wp-h-top">
        <div><span class="wp-h-num">${fmtH(h.saldo)}</span><small>Huellas</small></div>
        <span class="wp-h-nivel nv${n.idx || 0}">${WG.esc(n.nombre || 'Huella')}${n.mult ? ` · +${n.mult}%` : ''}</span>
      </div>
      <div class="wp-h-barra"><i style="width:${pct}%"></i></div>
      <p class="wp-h-sig">${sig ? `Te ${faltan === 1 ? 'falta 1 actividad' : `faltan ${faltan} actividades`} para <b>${WG.esc(sig.nombre)}</b> (+${sig.mult}% Huellas)`
        : '¡Nivel máximo! Ganas un 50% más de Huellas en todo 🔥'}</p>
      <div class="wp-h-niveles">${niveles.map((l, i) => `<span class="${i === n.idx ? 'on' : i < n.idx ? 'hecho' : ''}"><b>${WG.esc(l.name)}</b>${l.min} act. · +${l.mult}%</span>`).join('')}</div>
      <details class="wp-h-como"><summary>¿Cómo se ganan?</summary>
        <ul>
          <li>🛍️ <b>${fmtH(R.por_euro)} Huellas por cada euro</b> que gastes en merchandising.</li>
          <li>🎟️ <b>${fmtH(R.actividad)}</b> por apuntarte a una actividad (bolas de choque…).</li>
          <li>☢️ <b>${fmtH(R.wild)}</b> por cada partida del Wild Game.</li>
          ${R.casa ? `<li>🏠 <b>${fmtH(R.casa)}</b> por cada día que vengas a la Casa de la Juventud.</li>` : ''}
          <li>⬆️ Las actividades y partidas del último año suben tu nivel, y cuanto más alto, más Huellas ganas.</li>
        </ul>
      </details>
      ${movs.length ? `<details class="wp-h-como"><summary>Últimos movimientos</summary>
        <div class="wp-h-movs">${movs.map(m => `<div><span>${WG.esc(m.texto)}<small>${fechaCorta(m.dia)}</small></span><b class="${m.cantidad < 0 ? 'menos' : ''}">${m.cantidad > 0 ? '+' : ''}${fmtH(m.cantidad)}</b></div>`).join('')}</div>
      </details>` : '<p class="wp-h-sig">Aún no tienes Huellas. ¡Apúntate a una actividad para conseguir las primeras!</p>'}
    </div>`;
}
