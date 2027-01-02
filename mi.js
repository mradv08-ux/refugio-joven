'use strict';
/* =========================================================
   Mi Refugio · portal de solo lectura para los chavales
   Entran con su código personal. No tocan nada: solo miran.
   ========================================================= */

const CFG = window.CJ_CONFIG;
const $ = (s, r = document) => r.querySelector(s);
const CLAVE = 'cj-mi-codigo';
let codigo = '';
let datos = null;
let temporizador;
let wg = null;          // datos del Wild Game (si está activo)

/* ---------- Utilidades ---------- */
function esc(t) {
  return String(t ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
function limpiar(c) { return String(c || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8); }
function bonito(c) { return c.length > 4 ? `${c.slice(0, 4)}-${c.slice(4)}` : c; }
function minutosDesde(ts) { return Math.max(0, Math.floor((Date.now() - new Date(ts)) / 60000)); }
function duracion(min) { return min < 60 ? `${min} min` : `${Math.floor(min / 60)} h ${String(min % 60).padStart(2, '0')}`; }
function fechaCorta(iso) { const [, m, d] = iso.split('-'); return `${d}/${m}`; }
function guardar(c) { try { c ? localStorage.setItem(CLAVE, c) : localStorage.removeItem(CLAVE); } catch (e) { /* nada */ } }
function leer() { try { return localStorage.getItem(CLAVE) || ''; } catch (e) { return ''; } }
function mostrar(id) { ['#m-carga', '#m-login', '#m-app'].forEach(s => $(s).classList.toggle('oculto', s !== id)); }

/* ---------- Pedir mis datos ---------- */
async function pedir(c) {
  const r = await fetch(`${CFG.supabaseUrl}/rest/v1/rpc/cj_portal`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', apikey: CFG.supabaseKey, Authorization: `Bearer ${CFG.supabaseKey}` },
    body: JSON.stringify({ p_codigo: c })
  });
  if (!r.ok) throw new Error('red');
  return r.json();
}

let tienda = null;
let huellas = null;     // Huellas (puntos de The Wild Side)
async function pedirHuellas(c) {
  try {
    const r = await fetch(`${CFG.supabaseUrl}/rest/v1/rpc/cj_huellas_portal`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', apikey: CFG.supabaseKey, Authorization: `Bearer ${CFG.supabaseKey}` },
      body: JSON.stringify({ p_codigo: c })
    });
    return r.ok ? await r.json() : null;
  } catch (e) { return null; }
}
let temas = null;       // temas del DNI desbloqueados y el elegido
async function pedirTemas(c) {
  try {
    const r = await fetch(`${CFG.supabaseUrl}/rest/v1/rpc/cj_temas_portal`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', apikey: CFG.supabaseKey, Authorization: `Bearer ${CFG.supabaseKey}` },
      body: JSON.stringify({ p_codigo: c })
    });
    return r.ok ? await r.json() : null;
  } catch (e) { return null; }
}
async function pedirTienda(c) {
  try {
    const r = await fetch(`${CFG.supabaseUrl}/rest/v1/rpc/cj_tienda_portal`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', apikey: CFG.supabaseKey, Authorization: `Bearer ${CFG.supabaseKey}` },
      body: JSON.stringify({ p_codigo: c })
    });
    return r.ok ? await r.json() : null;
  } catch (e) { return null; }
}
async function pedirAct(c) {
  try {
    const r = await fetch(`${CFG.supabaseUrl}/rest/v1/rpc/cj_act_portal`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', apikey: CFG.supabaseKey, Authorization: `Bearer ${CFG.supabaseKey}` },
      body: JSON.stringify({ p_codigo: c })
    });
    if (!r.ok) return [];
    return (await r.json()) || [];
  } catch (e) { return []; }
}
async function pedirWG(c) {
  try {
    const r = await fetch(`${CFG.supabaseUrl}/rest/v1/rpc/cj_wg_portal`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', apikey: CFG.supabaseKey, Authorization: `Bearer ${CFG.supabaseKey}` },
      body: JSON.stringify({ p_codigo: c })
    });
    if (!r.ok) return null;
    const d = await r.json();
    return d && d.activo ? d : null;
  } catch (e) { return null; }
}

async function entrar(c, silencioso = false) {
  if (!silencioso) mostrar('#m-carga');
  $('#m-carga-error').classList.add('oculto');
  try {
    const [d, w, ac, ti, hu, tm, bb] = await Promise.all([pedir(c), pedirWG(c), pedirAct(c), pedirTienda(c), pedirHuellas(c), pedirTemas(c), typeof pedirB7 === 'function' ? pedirB7(c) : null]);
    wg = w; acts = ac || []; tienda = ti; huellas = hu; temas = tm; if (typeof b7 !== 'undefined') b7 = bb;
    if (!d) {
      guardar('');
      mostrar('#m-login');
      $('#m-msg').textContent = 'Ese código no existe o ya no vale. Pide uno nuevo en recepción.';
      return;
    }
    codigo = c; datos = d; guardar(c);
    if (bb) datos.fundador = bb.fundador || null;
    // El código viaja en la dirección: si la añaden a la pantalla de inicio (iPhone) o la guardan, entra sola
    try { if (location.hash.slice(1) !== c) history.replaceState(null, '', location.pathname + '#' + c); } catch (e) { /* nada */ }
    try { localStorage.setItem('wp-nombre', d.nombre.split(' ')[0]); } catch (e) { /* nada */ }
    const primera = $('#m-app').classList.contains('oculto');
    pintar();
    mostrar('#m-app');
    if (primera && !document.getElementById('splash')) { const m = $('#m-main'); m.classList.add('entrando'); setTimeout(() => m.classList.remove('entrando'), 1200); }
  } catch (e) {
    if (silencioso) return;
    $('#m-carga-error').classList.remove('oculto');
  }
}

/* ---------- Pintar ---------- */
function pintar() {
  const d = datos;
  pintarWild();
  if (typeof pintarB7 === 'function') pintarB7();
  $('#m-nombre').textContent = `Hola, ${d.nombre.split(' ')[0]} 👋`;
  const navidad = !!(window.NAVIDAD && NAVIDAD.activa(d.hoy));

  // Comportamiento
  const r = { leve: 0, moderada: 0, grave: 0 };
  d.faltas.forEach(f => r[f.gravedad]++);
  let est;
  if (r.grave) est = { c: 'var(--grave)', e: '🔴', t: 'Tienes faltas graves', s: 'Habla con el equipo para arreglarlo.' };
  else if (r.moderada) est = { c: 'var(--flame)', e: '🟠', t: 'Cuidado con el comportamiento', s: `Tienes ${r.moderada} falta${r.moderada > 1 ? 's' : ''} moderada${r.moderada > 1 ? 's' : ''}${r.leve ? ` y ${r.leve} leve${r.leve > 1 ? 's' : ''}` : ''}.` };
  else if (r.leve) est = { c: 'var(--flame-hi)', e: '🟡', t: 'Vas bien, pero ojo', s: `Tienes ${r.leve} falta${r.leve > 1 ? 's' : ''} leve${r.leve > 1 ? 's' : ''}.` };
  else est = { c: 'var(--green)', e: '🟢', t: 'Te estás portando de lujo', s: navidad ? NAVIDAD.textoConducta : 'Sin faltas. Así sí, superviviente. 🔥' };
  pintarCarnet(est, r);

  // Lo mío ahora: jugando o esperando
  const yo = [];
  d.juegos.forEach(j => {
    if (j.uso && j.uso.yo) {
      yo.push(`<div class="yo-item jugando"><span class="ico">${j.icono}</span>
        <div><div class="grande">Estás jugando</div><span class="meta">${esc(j.nombre)}${j.uso.yo_responsable ? ' · eres el responsable 🔑' : ''}</span></div>
        <span class="num">⏱ ${duracion(minutosDesde(j.uso.desde))}</span></div>`);
    }
    const mia = j.espera.find(e => e.yo);
    if (mia) {
      const delante = mia.pos - 1;
      yo.push(`<div class="yo-item"><span class="ico">${j.icono}</span>
        <div><div class="grande">${esc(j.nombre)}</div><span class="meta">${delante ? `${delante} grupo${delante > 1 ? 's' : ''} delante` : (j.uso ? '¡Eres el siguiente!' : '¡Te toca! Ve a recepción')}</span></div>
        <span class="num">nº ${mia.pos}</span></div>`);
    }
  });
  $('#m-yo').innerHTML = yo.length ? `<div class="yo-caja">${yo.join('')}</div>` : '';

  // Normas para apuntarse: fichado hoy, una sola reserva, no esperar al juego al que juegas
  const miReserva = d.juegos.find(j => j.espera.some(e => e.yo));
  $('#m-aviso-reserva').innerHTML = d.abierto_hoy === false
    ? '<div class="alerta alerta-suave">🔒 Hoy la Casa de la Juventud está <b>cerrada</b>.</div>'
    : !d.dentro_hoy
    ? '<div class="alerta alerta-suave">🚪 Para apuntarte a un juego, primero <b>ficha tu entrada en recepción</b>.</div>'
    : (miReserva ? '' : '<p class="resumen">Toca <b>⏳ Apuntarme</b> en el juego que quieras. Solo puedes estar en una lista a la vez.</p>');

  // Todos los juegos
  $('#m-juegos').innerHTML = d.juegos.map(j => {
    const esp = j.espera.length;
    let clase = 'libre', estado = '● Libre', crono = '';
    if (j.uso) {
      const min = minutosDesde(j.uso.desde);
      const pasado = j.limite && esp && min >= j.limite;
      clase = pasado ? 'pasado' : 'ocupado';
      estado = pasado ? '⏱ Tiempo cumplido' : '● Ocupado';
      crono = `<span class="crono">${duracion(min)}${j.limite ? ` <small class="resumen">/ ${duracion(j.limite)}</small>` : ''}</span>`;
    }
    const mio = (j.uso && j.uso.yo) || j.espera.some(e => e.yo);
    return `<div class="juego ${clase} ${mio ? 'mio' : ''}">
      <div class="juego-cab"><span class="ico">${j.icono}</span><span class="tit">${esc(j.nombre)}</span>
        <div style="text-align:right"><div class="estado">${estado}</div>${crono}</div></div>
      ${j.uso ? `<span class="resumen">Juega: ${j.uso.yo ? '<b>tú y tu grupo</b>' : `${esc(j.uso.responsable)}${j.uso.personas > 1 ? ` y ${j.uso.personas - 1} más` : ''}`}</span>` : ''}
      ${esp ? `<ol class="cola">${j.espera.map(e => `<li class="${e.yo ? 'yo' : ''}"><span class="pos">${e.pos}</span>
          <span>${e.yo ? 'Tú' + (e.personas > 1 ? ` y ${e.personas - 1} más` : '') : `${esc(e.responsable)}${e.personas > 1 ? ` +${e.personas - 1}` : ''}`}</span>
          <small>${duracion(minutosDesde(e.desde))}</small></li>`).join('')}</ol>`
        : `<p class="sin-cola">${j.uso ? 'Nadie esperando' : 'Libre: pídelo en recepción'}</p>`}
      ${botonReserva(j, d, miReserva)}
    </div>`;
  }).join('');

  pintarPestanas();
  if (navidad) NAVIDAD.pintar(d);

  // Mis faltas
  $('#m-faltas').innerHTML = d.faltas.length ? `
    <h2 class="seccion">Mis faltas <span class="mono">(${d.faltas.length})</span></h2>
    <div class="lista">${d.faltas.map(f => `<div class="falta" style="--c:var(--${f.gravedad})">
      <div class="info"><span class="meta"><span class="pildora p-${f.gravedad}">${f.gravedad}</span> ${fechaCorta(f.fecha)}</span>
      <p>${esc(f.motivo)}</p></div></div>`).join('')}</div>` : '';
}

/* ---------- Pestañas: Mi DNI · Juegos y reservas · Wild Game ---------- */
let acts = [];
// La pestaña Actividades sale si hay actividades o si hay un Wild Game en marcha
const hayActs = () => acts.length > 0 || !!wg;
let pestanasListas = false;
// Solo ven la pestaña Wild Game los que juegan (aunque hayan caído)
const juegaWG = () => !!(wg && wg.yo && !wg.yo.salio && wg.yo.num);
let pestana = (() => { try { return sessionStorage.getItem('cj-mi-pestana') || 'dni'; } catch (e) { return 'dni'; } })();
function cambiarPestana(v) {
  if (v === 'wild' && !juegaWG()) v = 'dni';
  if (v === 'act' && !hayActs()) v = 'dni';
  if (v === 'act') { actVistas(acts.map(a => a.id)); const pt = $('#mv-punto-act'); if (pt) pt.classList.add('oculto'); }
  pestana = v;
  try { sessionStorage.setItem('cj-mi-pestana', v); } catch (e) { /* nada */ }
  document.querySelectorAll('.barra .tab').forEach(t => t.classList.toggle('activo', t.dataset.mv === v));
  document.querySelectorAll('.mv').forEach(s => s.classList.toggle('oculto', s.id !== 'mv-' + v));
  window.scrollTo({ top: 0 });
}
function pintarPestanas() {
  $('#mv-tab-wild').classList.toggle('oculto', !juegaWG());
  $('#mv-tab-act').classList.toggle('oculto', !hayActs());
  // Punto en «Actividades» si hay alguna nueva que aún no ha visto
  const vistas = actVistas();
  $('#mv-punto-act').classList.toggle('oculto', pestana === 'act' || !acts.some(a => !vistas.includes(a.id)));
  pintarActividadesMi();
  // Punto en «Juegos» si estás jugando o en una lista; en «Wild Game» si hay partida o aviso sin leer
  const enJuego = datos && datos.juegos.some(j => (j.uso && j.uso.yo) || j.espera.some(e => e.yo));
  $('#mv-punto-juegos').classList.toggle('oculto', !enJuego);
  const p = wg && wg.partida;
  $('#mv-punto-wild').classList.toggle('oculto', !(juegaWG() && ((p && p.unido && p.estado === 'en_juego') || (wg.aviso && !wg.aviso.visto))));
  if (!pestanasListas || (pestana === 'wild' && !juegaWG()) || (pestana === 'act' && !hayActs())) { pestanasListas = true; cambiarPestana(pestana); }
}
document.addEventListener('click', (ev) => {
  const t = ev.target.closest('.barra .tab');
  if (t) { cambiarPestana(t.dataset.mv); try { navigator.vibrate && navigator.vibrate(8); } catch (e) { /* nada */ } }
});

/* ---------- Actividades con inscripción ---------- */
function actVistas(nuevas) {
  let v = [];
  try { v = JSON.parse(localStorage.getItem('cj-act-vistas') || '[]'); } catch (e) { /* nada */ }
  if (nuevas) { v = [...new Set([...v, ...nuevas])]; try { localStorage.setItem('cj-act-vistas', JSON.stringify(v)); } catch (e) { /* nada */ } }
  return v;
}
const DIAS_MI = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
const MESES_MI = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
function cuandoMi(a) {
  if (!a.fecha) return '📅 Fecha por confirmar';
  const [y, m, d] = a.fecha.split('-').map(Number), f = new Date(y, m - 1, d, 12);
  return `📅 ${DIAS_MI[f.getDay()][0].toUpperCase() + DIAS_MI[f.getDay()].slice(1)} ${d} de ${MESES_MI[m - 1]}${a.hora ? ' · ' + a.hora : ''}`;
}
function pintarActividadesMi() {
  const caja = $('#m-act');
  if (!caja) return;
  // El Wild Game también sale aquí, con la inscripción cerrada
  let tarjetaWG = '';
  if (wg) {
    const yo = wg.yo, juega = juegaWG();
    const n = (wg.jugadores || []).length;
    tarjetaWG = `<div class="tarjeta act-mi act-wg ${juega ? 'dentro' : ''}">
      <div class="act-mi-cab"><span class="act-mi-ico">☢️</span>
        <div><b>Wild Game</b><small>📅 En marcha · ${n} supervivientes</small></div></div>
      ${wg.intro ? `<p class="act-mi-desc">${WG.esc(wg.intro)}</p>` : ''}
      ${juega ? `<div class="act-yo dentro">✅ Estás dentro: ${WG.esc(WG.sup(yo.num))}</div>
        <button type="button" class="btn btn-sangre btn-grande" data-ir-wild>☢️ Ver mi Wild Game</button>`
        : '<div class="act-yo cerrada">🔒 Inscripción cerrada: ya no se puede entrar en este Wild Game.</div>'}
    </div>`;
  }
  caja.innerHTML = acts.map(tarjetaActMi).join('') + tarjetaWG;
}
function tarjetaActMi(a) {
  {
    const lleno = a.plazas && a.inscritos >= a.plazas;
    const dentro = a.puesto && (!a.plazas || a.puesto <= a.plazas);
    const reserva = a.puesto && !dentro;
    const edades = a.edad_min && a.edad_max ? `De ${a.edad_min} a ${a.edad_max} años` : a.edad_min ? `Desde ${a.edad_min} años` : a.edad_max ? `Hasta ${a.edad_max} años` : '';
    let estado, boton = '';
    if (a.por_grupo) return tarjetaGrupoMi(a, edades);
    if (dentro) { estado = `<div class="act-yo dentro">✅ ¡Estás dentro!${a.plazas ? ` Plaza ${a.puesto} de ${a.plazas}` : ''}</div>`; boton = `<button type="button" class="btn-enlace" data-act-salir="${a.id}">Desapuntarme</button>`; }
    else if (reserva) { estado = `<div class="act-yo reserva">⏳ Estás en reserva: nº ${a.puesto - a.plazas}. Si alguien se borra, subes.</div>`; boton = `<button type="button" class="btn-enlace" data-act-salir="${a.id}">Desapuntarme</button>`; }
    else if (datos && datos.suspendido) estado = `<div class="act-yo cerrada">⛔ Estás suspendido hasta que ${WG.esc(datos.suspendido_por || 'el equipo')} retire la suspensión.</div>`;
    else if (!a.abierta) estado = '<div class="act-yo cerrada">🔒 Inscripción cerrada</div>';
    else if (!a.edad_ok) estado = `<div class="act-yo cerrada">Esta actividad es para otra edad (${WG.esc(edades)}).</div>`;
    else boton = `<button type="button" class="btn btn-verde btn-grande" data-act-apuntar="${a.id}">${lleno ? '⏳ Apuntarme en reserva' : '🙋 ¡Me apunto!'}</button>`;
    return `<div class="tarjeta act-mi ${dentro ? 'dentro' : ''}">
      ${a.img ? `<img class="act-mi-foto" src="${WG.esc(a.img)}" alt="">` : ''}
      <div class="act-mi-cab"><span class="act-mi-ico">${WG.esc(a.icono ?? '🎟️')}</span>
        <div><b>${WG.esc(a.nombre)}</b><small>${cuandoMi(a)}${edades ? ' · ' + WG.esc(edades) : ''}</small></div>
        <span class="act-precio ${a.precio > 0 ? '' : 'gratis'}">${a.precio > 0 ? String(Number(a.precio)).replace('.', ',') + ' €' : 'Gratis'}</span></div>
      ${a.descripcion ? `<p class="act-mi-desc">${WG.esc(a.descripcion)}</p>` : ''}
      <div class="act-mi-plazas">${a.plazas ? `<div class="act-barra"><i style="width:${Math.min(100, Math.round(a.inscritos / a.plazas * 100))}%"></i></div>
        <span>${lleno ? '¡Plazas llenas!' : `Quedan <b>${a.plazas - a.inscritos}</b> de ${a.plazas} plazas`}</span>` : `<span><b>${a.inscritos}</b> apuntado${a.inscritos === 1 ? '' : 's'}</span>`}</div>
      ${estado || ''}${boton}
    </div>`;
  }
}
// Contacto de Mister para contratar actividades
const MISTER_WA = '34685330576', MISTER_IG = 'thewildside_es';
// Precio por cabeza: 100 € entre 6 → «16,67 €»
const porCabeza = (precio, n) => (Math.round(Number(precio) / n * 100) / 100).toFixed(2).replace(/\.00$/, '').replace('.', ',') + ' €';
const totalAct = (a, h) => Number(a.precio || 0) * (a.por_hora ? (h || 1) : 1);
const htmlPorCabeza = (a, n, h) => {
  const t = totalAct(a, h), tot = a.por_hora ? `Total <b>${porCabeza(t, 1)}</b> · ` : '';
  return n > 1 ? `${tot}Sale a <b>${porCabeza(t, n)}</b> por persona` : `<b>${porCabeza(t, 1)}</b> para ti solo`;
};
const txtHoras = h => `${h} hora${h == 1 ? '' : 's'}`;
function enlacesMister(a, n, h) {
  const quien = datos && datos.nombre ? datos.nombre : '';
  const dur = a.por_hora && h ? ` durante ${txtHoras(h)}` : '';
  const txt = n === 'mas' ? `Hola Mister, soy ${quien} (Wild Pass). Queremos hacer ${a.nombre} y somos más de ${a.max_grupo || 10}. ¿Nos preparas un precio?`
    : `Hola Mister, soy ${quien} (Wild Pass). Quiero reservar ${a.nombre} para un grupo de ${n} persona${n == 1 ? '' : 's'}${dur}. ¿Qué días tienes?`;
  return { wa: `https://wa.me/${MISTER_WA}?text=${encodeURIComponent(txt)}`, ig: `https://ig.me/m/${MISTER_IG}` };
}
function botonesMister(a, n, id, h) {
  const l = enlacesMister(a, n, h);
  return `<div class="act-contacto">
      <a class="btn act-wa" href="${l.wa}" target="_blank" rel="noopener" ${id ? `data-act-reservar="${id}"` : ''}>
        <svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2zm0 18.2a8.2 8.2 0 0 1-4.2-1.2l-.3-.2-3 .8.8-2.9-.2-.3A8.2 8.2 0 1 1 12 20.2zm4.5-6.1c-.2-.1-1.5-.7-1.7-.8s-.4-.1-.6.1-.7.8-.8 1-.3.2-.5.1a6.7 6.7 0 0 1-3.3-2.9c-.3-.4.3-.4.7-1.4.1-.2 0-.3 0-.4l-.8-1.8c-.2-.5-.4-.4-.6-.4h-.5a1 1 0 0 0-.7.3 3 3 0 0 0-.9 2.2 5.2 5.2 0 0 0 1.1 2.7 11.8 11.8 0 0 0 4.5 4c1.7.7 2.3.8 3.2.6.5-.1 1.5-.6 1.7-1.2s.2-1.1.2-1.2-.2-.2-.5-.3z"/></svg>
        ${id ? 'Reservar por WhatsApp' : 'Escribir por WhatsApp'}</a>
      <a class="btn act-ig" href="${l.ig}" target="_blank" rel="noopener" ${id ? `data-act-reservar="${id}"` : ''}>
        <svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M12 7.3a4.7 4.7 0 1 0 0 9.4 4.7 4.7 0 0 0 0-9.4zm0 7.7a3 3 0 1 1 0-6 3 3 0 0 1 0 6zm6-7.9a1.1 1.1 0 1 1-2.2 0 1.1 1.1 0 0 1 2.2 0zM21.9 7.2c-.1-1.6-.4-3-1.6-4.1C19.1 1.9 17.7 1.6 16.1 1.5c-1.6-.1-6.6-.1-8.2 0-1.6.1-3 .4-4.2 1.6C2.6 4.2 2.2 5.6 2.1 7.2c-.1 1.6-.1 6.6 0 8.2.1 1.6.4 3 1.6 4.2 1.2 1.1 2.6 1.5 4.2 1.6 1.6.1 6.6.1 8.2 0 1.6-.1 3-.4 4.2-1.6 1.1-1.2 1.5-2.6 1.6-4.2.1-1.6.1-6.6 0-8.2zm-2.1 10.1a3.3 3.3 0 0 1-1.9 1.9c-1.3.5-4.4.4-5.9.4s-4.6.1-5.9-.4a3.3 3.3 0 0 1-1.9-1.9c-.5-1.3-.4-4.4-.4-5.9s-.1-4.6.4-5.9a3.3 3.3 0 0 1 1.9-1.9c1.3-.5 4.4-.4 5.9-.4s4.6-.1 5.9.4a3.3 3.3 0 0 1 1.9 1.9c.5 1.3.4 4.4.4 5.9s.1 4.6-.4 5.9z"/></svg>
        ${id ? 'Reservar por Instagram' : 'Escribir por Instagram'}</a>
    </div>`;
}
// Actividades que se contratan para un grupo (precio por grupo)
function tarjetaGrupoMi(a, edades) {
  const max = a.max_grupo || 10, precio = String(Number(a.precio || 0)).replace('.', ',') + (a.por_hora ? ' €/h' : ' €');
  const n0 = Math.min(5, max), h0 = 1, mh = a.mis_horas || 1;
  let cuerpo;
  if (a.mis_personas) cuerpo = `<div class="act-yo dentro">✅ La has pedido para un grupo de <b>${a.mis_personas}</b>${a.por_hora ? `, <b>${txtHoras(mh)}</b>` : ''} (${a.por_hora ? `total ${porCabeza(totalAct(a, mh), 1)}` : ''}${a.por_hora && a.mis_personas > 1 ? ', ' : ''}${a.mis_personas > 1 ? porCabeza(totalAct(a, mh), a.mis_personas) + ' por persona' : a.por_hora ? '' : porCabeza(a.precio, 1)}). Si aún no le has escrito, habla con Mister para fijar el día:</div>
      ${botonesMister(a, a.mis_personas, null, mh)}
      <button type="button" class="btn-enlace" data-act-salir="${a.id}">Cancelar la solicitud</button>`;
  else if (datos && datos.suspendido) cuerpo = `<div class="act-yo cerrada">⛔ Estás suspendido hasta que ${WG.esc(datos.suspendido_por || 'el equipo')} retire la suspensión.</div>`;
  else if (!a.abierta) cuerpo = '<div class="act-yo cerrada">🔒 Ahora mismo no se puede contratar</div>';
  else cuerpo = `<label class="act-grupo-n">¿Cuántos sois?<select data-act-personas="${a.id}">${Array.from({ length: max }, (_, i) => `<option value="${i + 1}" ${i + 1 === n0 ? 'selected' : ''}>${i + 1} ${i ? 'personas' : 'persona'}</option>`).join('')}</select></label>
      ${a.por_hora ? `<label class="act-grupo-n">¿Cuántas horas?<select data-act-horas="${a.id}">${[1, 2, 3, 4, 5, 6].map(h => `<option value="${h}" ${h === h0 ? 'selected' : ''}>${txtHoras(h)}</option>`).join('')}</select></label>` : ''}
      <div class="act-cabeza" data-act-cabeza="${a.id}">${htmlPorCabeza(a, n0, h0)}</div>
      <p class="act-grupo-mas" style="margin:0 0 8px">Reserva escribiendo a Mister y fijáis el día juntos:</p>
      ${botonesMister(a, n0, a.id, h0)}`;
  return `<div class="tarjeta act-mi ${a.mis_personas ? 'dentro' : ''}">
      ${a.img ? `<img class="act-mi-foto" src="${WG.esc(a.img)}" alt="">` : ''}
      <div class="act-mi-cab"><span class="act-mi-ico">${WG.esc(a.icono ?? '🎟️')}</span>
        <div><b>${WG.esc(a.nombre)}</b><small>${a.fecha ? cuandoMi(a) : '📅 Día a convenir'}${edades ? ' · ' + WG.esc(edades) : ''}</small></div>
        <span class="act-precio">${precio}<small>${a.por_hora ? 'el grupo, por hora' : 'el grupo'}</small></span></div>
      ${a.descripcion ? `<p class="act-mi-desc">${WG.esc(a.descripcion)}</p>` : ''}
      <div class="act-mi-plazas"><span>👥 Grupos de hasta <b>${max}</b> personas</span></div>
      <p class="act-grupo-mas">¿Sois más de ${max}? <a href="${enlacesMister(a, 'mas').wa}" target="_blank" rel="noopener"><b>Consulta con Mister</b></a> y os prepara un precio.</p>
      ${cuerpo}
    </div>`;
}
// Al reservar por WhatsApp o Instagram se abre el chat y, a la vez, queda apuntada la solicitud
document.addEventListener('change', (ev) => {
  const sel = ev.target.closest('[data-act-personas],[data-act-horas]');
  if (!sel) return;
  const caja = sel.closest('.act-mi'), id = Number(sel.dataset.actPersonas || sel.dataset.actHoras);
  const a = acts.find(x => x.id === id), s = caja && caja.querySelector('[data-act-personas]'), sh = caja && caja.querySelector('[data-act-horas]');
  if (!a || !caja || !s) return;
  const hh = sh ? Number(sh.value) : 1;
  const l = enlacesMister(a, Number(s.value), hh);
  const wa = caja.querySelector('.act-wa[data-act-reservar]'); if (wa) wa.href = l.wa;
  const pc = caja.querySelector('[data-act-cabeza]'); if (pc) pc.innerHTML = htmlPorCabeza(a, Number(s.value), hh);
});
document.addEventListener('click', (ev) => {
  const b = ev.target.closest('[data-act-reservar]');
  if (!b) return;                       // el enlace se abre solo (WhatsApp / Instagram)
  const id = Number(b.dataset.actReservar), s = document.querySelector(`[data-act-personas="${id}"]`), sh = document.querySelector(`[data-act-horas="${id}"]`);
  fetch(`${CFG.supabaseUrl}/rest/v1/rpc/cj_act_apuntar`, {
    method: 'POST', keepalive: true,
    headers: { 'Content-Type': 'application/json', apikey: CFG.supabaseKey, Authorization: `Bearer ${CFG.supabaseKey}` },
    body: JSON.stringify({ p_codigo: codigo, p_act: id, p_personas: Number(s ? s.value : 1), p_horas: sh ? Number(sh.value) : null })
  }).then(r => r.ok ? r.json() : null).then(async res => {
    if (res && res.ok) { acts = await pedirAct(codigo); pintarPestanas(); }
    else if (res && res.motivo) alert(MOTIVOS_ACT[res.motivo] || 'No se ha podido apuntar la solicitud.');
  }).catch(() => { /* sin conexión: el chat ya está abierto */ });
});
document.addEventListener('click', (ev) => { if (ev.target.closest('[data-ir-wild]')) cambiarPestana('wild'); });
const MOTIVOS_ACT = { get suspendido() { return `Estás suspendido. Si tienes algo que decir, habla con ${(datos && datos.suspendido_por) || 'el equipo'}.`; }, cerrada: 'La inscripción está cerrada.', edad: 'Esta actividad no es para tu edad.', no_existe: 'Esta actividad ya no está disponible.', personas: 'Dinos cuántos sois.', get grupo_grande() { return 'Sois demasiados para un grupo. Consulta con Mister y os prepara un precio.'; }, codigo: 'Tu código no vale. Pide uno nuevo en recepción.' };
document.addEventListener('click', async (ev) => {
  const b = ev.target.closest('[data-act-apuntar],[data-act-salir]');
  if (!b) return;
  const apuntar = b.hasAttribute('data-act-apuntar'), id = Number(b.dataset.actApuntar || b.dataset.actSalir);
  const a = acts.find(x => x.id === id) || {};
  if (!apuntar && !confirm(a.por_grupo ? `¿Cancelar la solicitud de ${a.nombre}?` : `¿Desapuntarte de ${a.nombre}? Perderás tu sitio.`)) return;
  const selN = apuntar && a.por_grupo ? document.querySelector(`[data-act-personas="${id}"]`) : null;
  b.disabled = true;
  try {
    const r = await fetch(`${CFG.supabaseUrl}/rest/v1/rpc/${apuntar ? 'cj_act_apuntar' : 'cj_act_salir'}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', apikey: CFG.supabaseKey, Authorization: `Bearer ${CFG.supabaseKey}` },
      body: JSON.stringify(selN ? { p_codigo: codigo, p_act: id, p_personas: Number(selN.value) } : { p_codigo: codigo, p_act: id })
    });
    const res = r.ok ? await r.json() : null;
    if (!res || !res.ok) alert(MOTIVOS_ACT[res && res.motivo] || 'No se ha podido. Inténtalo otra vez.');
    else if (apuntar) { try { navigator.vibrate && navigator.vibrate([30, 40, 30]); } catch (e) { /* nada */ } }
    acts = await pedirAct(codigo);
    pintarPestanas();
  } catch (e) { alert('Sin conexión. Inténtalo otra vez.'); b.disabled = false; }
});

/* ---------- Chapa de Fundador de Búnker 7 (20 primeros en pasárselo entero) ---------- */
function chapaNota(f) {
  return f.estado === 'aprobada' ? `Fundador nº ${f.numero} de 20 · Búnker 7`
    : f.estado === 'pendiente' ? '🔨 En fábrica… esperando a Mister'
    : f.estado === 'rechazada' ? `✋ Mister te pide otro nombre${f.motivo ? `: «${esc(f.motivo)}»` : ''}`
    : '¡Eres de los 20 primeros! Elige el nombre que quieres grabar';
}
function htmlChapaImg(f) {
  const num = String(f.numero).padStart(2, '0');
  const nombre = f.estado === 'aprobada' || f.estado === 'pendiente' ? f.nombre_chapa || '' : '';
  return `<div class="chapa"><img src="img/chapa-fundador.webp" alt="Chapa de Fundador nº ${num}">
      <span class="chapa-t chapa-num">${num}</span><span class="chapa-t chapa-nom">${esc(nombre)}</span></div>`;
}
function htmlChapaColgante(f) {
  const fab = f.estado === 'aprobada';
  return `<button type="button" class="chapa-colgante ${fab ? '' : 'apagada'}" data-chapa aria-label="Ver mi Chapa de Fundador">
    ${htmlChapaImg(f)}${fab ? '' : '<span class="chapa-aviso">!</span>'}</button>`;
}
function abrirChapa() {
  const f = datos && datos.fundador; if (!f) return;
  let m = $('#chapa-modal');
  if (!m) { m = document.createElement('div'); m.id = 'chapa-modal'; m.className = 'chapa-modal'; document.body.appendChild(m); }
  m.innerHTML = `<div class="chapa-modal-in ${f.estado === 'aprobada' ? 'lista' : 'sin-fabricar'}">
      <h2 class="seccion">🎖️ Chapa de Fundador</h2>${htmlChapaImg(f)}<p class="chapa-nota">${chapaNota(f)}</p>${typeof htmlFormChapa === 'function' ? htmlFormChapa(f) : ''}
      <button type="button" class="btn btn-borde" data-chapa-cerrar>Cerrar</button></div>`;
  m.classList.remove('oculto');
  m.onclick = (ev) => { if (ev.target === m || ev.target.closest('[data-chapa-cerrar]')) m.classList.add('oculto'); };
}

/* ---------- Temas del DNI (se desbloquean; se eligen con el botón 🎨) ---------- */
const TEMAS = {
  wildpass: { n: 'Wild Pass' },
  b7: { n: '☢️ Búnker 7', titulo: 'BÚNKER 7', sub: 'Superviviente · T1 y T2', logo: 'img/b7-logo.webp' }
};
function temaActual() { const t = temas && temas.actual; return TEMAS[t] ? t : 'wildpass'; }
function temasDisponibles() { return ((temas && temas.disponibles) || ['wildpass']).filter(t => TEMAS[t]); }
function menuTemas() {
  const w = $('#m-carnet .carnet-wrap'); if (!w) return;
  let m = $('.temas-menu', w);
  if (m) { m.remove(); return; }
  m = document.createElement('div'); m.className = 'temas-menu'; m.setAttribute('role', 'menu');
  m.innerHTML = temasDisponibles().map(t => `<button type="button" role="menuitemradio" aria-checked="${t === temaActual()}" class="${t === temaActual() ? 'on' : ''}" data-tema="${t}">${esc(TEMAS[t].n)}${t === temaActual() ? ' ✓' : ''}</button>`).join('');
  w.appendChild(m);
}
function elegirTema(t) {
  if (!temas || !TEMAS[t]) return;
  temas.actual = t;
  if (ultimoCarnet) { carnetPintado = true; pintarCarnet(...ultimoCarnet); }
  const c = $('#m-carnet .carnet'); if (c) { c.classList.add('cambia-tema'); setTimeout(() => c.classList.remove('cambia-tema'), 600); }
  fetch(`${CFG.supabaseUrl}/rest/v1/rpc/cj_tema_elegir`, {
    method: 'POST', keepalive: true,
    headers: { 'Content-Type': 'application/json', apikey: CFG.supabaseKey, Authorization: `Bearer ${CFG.supabaseKey}` },
    body: JSON.stringify({ p_codigo: codigo, p_tema: t })
  }).catch(() => {});
}
let ultimoCarnet = null;

/* ---------- Carnet de superviviente (se voltea y enseña el QR) ---------- */
let carnetVuelto = false, carnetPintado = false;
function qrSVG() {
  const base = location.href.split('#')[0].split('?')[0];
  try {
    const qr = window.qrcode(0, 'M');
    qr.addData(`${base}#${codigo}`);
    qr.make();
    return qr.createSvgTag({ cellSize: 8, margin: 4, scalable: true });
  } catch (e) { return '<p>No se ha podido dibujar el QR. Di tu código en recepción.</p>'; }
}
function pintarCarnet(est, r) {
  ultimoCarnet = [est, r];
  const d = datos, tema = temaActual(), T = TEMAS[tema];
  const sello = r.grave ? ['grave', 'AVISO GRAVE'] : r.moderada ? ['moderada', 'EN OBSERVACIÓN'] : r.leve ? ['leve', 'OJO'] : ['bien', 'CONDUCTA EJEMPLAR'];
  $('#m-carnet').innerHTML = `
    <div class="carnet-wrap">
    <div class="carnet tema-${tema} ${carnetVuelto ? 'vuelto' : ''} ${carnetPintado ? '' : 'entra'}" role="button" tabindex="0" data-carnet
         aria-label="${carnetVuelto ? 'Ocultar mi pase' : 'Enseñar mi pase para entrar'}">
      <div class="carnet-in">
        <div class="carnet-cara frente">
          ${tema === 'b7' && !d.fundador ? '<i class="b7-cinta" aria-hidden="true"></i>' : ''}
          <div class="cn-cab"><img src="${T.logo || 'img/logo.png'}" alt="" class="${T.logo ? 'cn-logo-tema' : ''}"><div><b>${T.titulo || (document.body.dataset.app === 'wildpass' ? 'WILD PASS' : 'REFUGIO JOVEN')}</b><small>${esc(T.sub || 'DNI de superviviente')}</small></div>
</div>
          ${window.NAVIDAD && NAVIDAD.activa(d.hoy) ? '<div class="cn-navidad">❄ Edición Invierno Nuclear ❄</div>' : ''}
          <div class="cn-nombre">${esc(d.nombre)}</div>
          <div class="cn-fila"><span></span><div class="cn-sello ${sello[0]}">${sello[1]}</div></div>
          <div class="cn-datos">
            ${huellas ? `<div class="cn-huellas"><b class="mono" data-cuenta="${huellas.saldo}">${carnetPintado ? puntos(huellas.saldo) : 0}</b><small>🐾 Huellas${huellas.nivel && huellas.nivel.nombre ? ` · ${esc(huellas.nivel.nombre)}` : ''}</small></div>` : ''}
            <div><b class="mono" data-cuenta="${d.dias_total}">${carnetPintado ? d.dias_total : 0}</b><small>días en la Casa</small></div>
          </div>
          ${temasDisponibles().length > 1 ? '<button type="button" class="cn-temas" data-temas aria-label="Cambiar el tema de mi DNI">🎨</button>' : ''}
          <div class="cn-pie">↻ Toca para enseñar tu pase</div>
        </div>
        <div class="carnet-cara dorso">
          <div class="cn-qr">${carnetVuelto || carnetPintado ? qrSVG() : ''}</div>
          <div class="cn-cod mono">${esc(bonito(codigo))}</div>
          <div class="cn-dorso-pie">Enséñalo en recepción · <button type="button" class="btn-enlace" data-pase-grande>Ampliar</button></div>
        </div>
      </div>
    </div>
    ${d.fundador ? htmlChapaColgante(d.fundador) : ''}
    </div>
    ${d.suspendido ? `<div class="aviso-suspension">⛔ <b>Estás suspendido hasta que ${esc(d.suspendido_por || 'el equipo')} retire la suspensión.</b> No puedes jugar ni apuntarte a nada. Si tienes algo que decir, habla directamente con ${esc(d.suspendido_por || 'el equipo')}.</div>` : ''}
    <div class="estado-mini" style="--c:${est.c}">${est.e} <b>${esc(est.t)}</b> <span>${esc(est.s)}</span></div>`;
  if (!carnetPintado) { carnetPintado = true; contar(); }
}
// Los números del carnet suben contando la primera vez
const puntos = n => String(Math.round(Number(n) || 0)).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
function contar() {
  const quieto = matchMedia('(prefers-reduced-motion: reduce)').matches;
  document.querySelectorAll('#m-carnet [data-cuenta]').forEach(el => {
    const fin = Number(el.dataset.cuenta) || 0;
    if (quieto || !fin) { el.textContent = puntos(fin); return; }
    const t0 = performance.now(), dur = 900;
    const paso = t => { const k = Math.min(1, (t - t0) / dur); el.textContent = puntos(Math.round(fin * (1 - Math.pow(1 - k, 3)))); if (k < 1) requestAnimationFrame(paso); };
    setTimeout(() => requestAnimationFrame(paso), 350);
  });
}
function voltearCarnet() {
  carnetVuelto = !carnetVuelto;
  const c = $('#m-carnet .carnet');
  if (carnetVuelto && !$('.cn-qr svg', c)) $('.cn-qr', c).innerHTML = qrSVG();
  c.classList.remove('entra');
  c.classList.toggle('vuelto', carnetVuelto);
  c.setAttribute('aria-label', carnetVuelto ? 'Ocultar mi pase' : 'Enseñar mi pase para entrar');
  try { navigator.vibrate && navigator.vibrate(15); } catch (e) { /* nada */ }
}
document.addEventListener('click', (ev) => {
  if (ev.target.closest('[data-pase-grande]')) { ev.stopPropagation(); return abrirPase(); }
  if (ev.target.closest('[data-chapa]')) { ev.stopPropagation(); return abrirChapa(); }
  if (ev.target.closest('[data-temas]')) { ev.stopPropagation(); return menuTemas(); }
  const bt = ev.target.closest('[data-tema]');
  if (bt) { ev.stopPropagation(); return elegirTema(bt.dataset.tema); }
  const abierto = $('#m-carnet .temas-menu');
  if (abierto) { abierto.remove(); if (ev.target.closest('[data-carnet]')) return; }
  if (ev.target.closest('[data-carnet]')) voltearCarnet();
});
document.addEventListener('keydown', (ev) => {
  if ((ev.key === 'Enter' || ev.key === ' ') && ev.target.matches && ev.target.matches('[data-carnet]')) { ev.preventDefault(); voltearCarnet(); }
});

/* ---------- Wild Game ---------- */
function pintarWild() {
  const caja = $('#m-wild');
  if (!wg) { caja.innerHTML = ''; return; }
  const yo = wg.yo, dentro = yo && !yo.salio;
  const rangoYo = dentro ? WG.rango(WG.calcular(wg).pasados.get(yo.num)) : '';
  let estado;
  const nPas = dentro ? Math.min(WG.calcular(wg).pasados.get(yo.num) || 0, 4) : 0;
  if (!dentro) estado = '<p>No participas en este Wild Game, pero puedes seguirlo aquí.</p>';
  else if (yo.eliminado) estado = `<div class="wg-yo fuera"><div class="wg-yo-cab"><span class="wg-yo-ico">💀</span><div><b>${WG.sup(yo.num)}</b><span class="wg-yo-est">Has caído</span></div></div>
      ${WG.ecg('fuera')}<p>Tu Wild Game ha terminado. ¡Gracias por jugar, superviviente!</p></div>`;
  else if (yo.infectado) estado = `<div class="wg-yo zombi"><div class="wg-yo-cab"><span class="wg-yo-ico bio">☣</span><div><b>${WG.sup(yo.num)}</b><span class="wg-yo-est">Estás infectado</span></div></div>
      ${WG.ecg('inf')}<p>${yo.vence ? `Si no te curas, morirás al acabar el juego del <strong>${WG.larga(yo.vence)}</strong>` : 'Aún tienes tiempo para curarte'}. Cuanto más tardes, más curas te costará.</p></div>${WG.curas(wg, yo.curas_usadas || [], WG.costeCura(wg, (wg.jugadores.find(x => x.yo) || {}).inf_dia))}`;
  else estado = `<div class="wg-yo sano"><div class="wg-yo-cab">${WG.insignia(nPas)}<div><b>${WG.sup(yo.num)}</b><span class="wg-yo-est">${WG.esc(rangoYo)}</span></div></div>
      ${WG.ecg('sano')}<p>${WG.cuentas(wg).ganador ? '¡Eres el último superviviente! 🏆' : 'Constantes estables. Sigue así y aguanta.'}</p></div>`;
  caja.innerHTML = WG.cabecera(wg, estado + htmlPartida(dentro, yo) + htmlQRJuego(dentro, yo)) + WG.juegos(wg) + WG.rejilla(wg) + WG.historial(wg) + '<div class="wg-sep"></div>';
  mostrarAnuncioWild(dentro);
}

/* ---------- Partida con roles secretos (El Refugio) ---------- */
let rolVisible = false;
// QR del jugador para que el equipo lo añada al juego de hoy
function htmlQRJuego(dentro, yo) {
  if (!dentro || yo.eliminado) return '';
  const p = wg.partida;
  const hoy = wg.dias.find(x => x.fecha === wg.hoy && !x.cerrado);
  if (p && p.unido && (p.estado !== 'terminada' || (hoy && (hoy.modo ? hoy.modo !== 'roles' : !hoy.roles)))) return '';
  if (!hoy) return '';
  return `<div class="wg-qr-juego">
    <b>🎟️ Tu QR para «${WG.esc(hoy.juego)}»</b>
    <button type="button" class="wg-qr-mini" data-wg-qr aria-label="Ampliar mi QR">${qrSVG()}</button>
    <span>${WG.esc(WG.sup(yo.num))} · Enséñaselo al equipo para entrar en el juego de hoy</span>
    <small>Toca el QR para verlo en grande</small>
  </div>`;
}
/* ---------- Infección secreta ----------
   Todos ven «Tu estado secreto». El infectado elige a quién infectar desde aquí;
   a la víctima le salta la pantalla para adivinar quién fue. */
let infVisible = false, infOcultar = null, infElegido = null, infRondas = null, infEntre = null;
function botonesJugadores(inf, accion) {
  return `<div class="inf-lista">${inf.lista.filter(x => !x.yo && !x.fuera).map(x =>
    `<button type="button" class="inf-j ${infElegido === x.num ? 'elegido' : ''}" data-inf-elegir="${x.num}"><span class="mono">${x.num}</span>${WG.esc(x.nombre)}</button>`).join('')}</div>
    <button type="button" class="btn btn-grande ${accion === 'infectar' ? 'btn-sangre' : 'btn-verde'}" data-inf-${accion} ${infElegido ? '' : 'disabled'}>
      ${accion === 'infectar' ? `☣ Infectar${infElegido ? ` a nº ${infElegido}` : ''}` : `🎯 ${infElegido ? `Fue nº ${infElegido}` : 'Elige quién fue'}`}</button>`;
}
function htmlInfeccion(p, juego) {
  if (!p.unido) return p.estado === 'en_juego' ? `<div class="wg-partida-yo"><b>☣ «${WG.esc(juego)}» ha empezado</b>${p.jugadores} jugadores.</div>` : '';
  if (p.estado === 'abierta') return `<div class="wg-partida-yo inf"><b>☣ Estás dentro de «${WG.esc(juego)}»</b>Cuando empiece, aquí verás tu estado secreto. <small>${p.jugadores} jugadores dentro</small></div>`;
  const inf = p.inf || { lista: [], hechas: [] };
  const soyPortador = p.rol === 'portador';
  const nombreDe = n => { const x = inf.lista.find(y => y.num === n); return x ? `nº ${n} ${WG.esc(x.nombre)}` : `nº ${n}`; };
  const rondas = inf.rondas || [], ult = rondas[rondas.length - 1];
  const txtRonda = r => r.acierto ? `nº ${r.a} adivinó que era nº ${r.de} → cae nº ${r.de}` : `nº ${r.de} infectó a nº ${r.a}, que falló → cae nº ${r.a}`;
  if (p.estado === 'terminada') {
    const ultimo = inf.lista.find(x => !x.fuera);
    return `<div class="wg-partida-yo inf fin gana-sup">
      <b>🏆 ${ultimo ? `¡${nombreDe(ultimo.num)} es el último superviviente!` : '¡Partida terminada!'}</b>
      <small>${ultimo && ultimo.yo ? '¡Has ganado! 🟢' : 'Caíste en la partida 💀'} · ${rondas.length} ronda${rondas.length === 1 ? '' : 's'}</small></div>`;
  }
  // Nueva ronda: se tapa el estado y se avisa
  if (rondas.length !== infRondas) {
    if (infRondas !== null && infVisible) { infVisible = false; infElegido = null; }
    if (infRondas !== null) { try { navigator.vibrate && navigator.vibrate([60, 60, 60]); } catch (e) { /* nada */ } }
    infRondas = rondas.length;
  }
  // El narrador ha empezado una ronda nueva: se avisa con vibración
  const entre = !!inf.entre_rondas;
  if (infEntre === true && !entre) { infVisible = false; infElegido = null; try { navigator.vibrate && navigator.vibrate([80, 60, 80, 60, 200]); } catch (e) { /* nada */ } }
  infEntre = entre;
  const cabRonda = ult ? `<div class="inf-ronda">Ronda ${rondas.length}: ${txtRonda(ult)}</div>` : '';
  // Me han infectado: tengo que adivinar
  if (inf.adivinar) return `<div class="inf-alerta" role="alert">
      <div class="inf-alerta-tit">☣ ¡TE HAN INFECTADO!</div>
      <p>Adivina quién te infectó. <span class="inf-n">Si aciertas, cae él. Si fallas, caes tú.</span></p>
      ${botonesJugadores(inf, 'adivinar')}
    </div>`;
  const yoNum = (inf.lista.find(x => x.yo) || {}).num;
  if (p.fuera) {
    const mia = rondas.slice().reverse().find(r => (r.a === yoNum && !r.acierto) || (r.de === yoNum && r.acierto));
    return `<div class="wg-partida-yo inf caido"><b>💀 Has caído en «${WG.esc(juego)}»</b>
      ${mia ? (mia.a === yoNum ? `Dijiste ${inf.mio && inf.mio.dijo ? nombreDe(inf.mio.dijo) : 'otro'}, pero fue ${nombreDe(mia.de)}` : `Te descubrieron: eras el infectado de esa ronda.`) : ''}
      <small>La partida sigue: ${inf.lista.filter(x => !x.fuera).length} en pie.</small></div>`;
  }
  const ultimo = inf.mio && inf.mio.acierto && ult && inf.mio.id === ult.id ? `<div class="inf-aviso bien">🎯 ¡Acertaste! ${nombreDe(inf.mio.dijo)} era el infectado.</div>` : '';
  if (entre) return `<div class="wg-partida-yo inf">
    <b>⏸ Fin de la ronda ${rondas.length} · ${inf.lista.filter(x => !x.fuera).length} en pie</b>
    ${cabRonda}${ultimo}
    <div class="inf-espera">Espera al narrador. Cuando empiece la ronda ${rondas.length + 1} habrá un nuevo infectado secreto y te vibrará el móvil: mira entonces tu estado.</div>
  </div>`;
  let dentroCarta;
  if (!infVisible) dentroCarta = `<span class="inf-cand">🔒</span><span class="tit">Tu estado en la ronda ${rondas.length + 1}</span><span class="txt">Tápate y toca para verlo. Que nadie lo vea.</span>`;
  else if (!soyPortador) dentroCarta = `<span class="inf-ico">🟢</span><span class="tit">SANO</span>
      <span class="txt">En esta ronda hay un infectado escondido. Si te infecta, te saltará aquí y tendrás que adivinar quién fue.</span><small>Toca para ocultarlo</small>`;
  else dentroCarta = `<span class="inf-ico bio">☣</span><span class="tit">ERES EL INFECTADO</span>
      <span class="txt">${inf.esperando ? `Has infectado a <span class="inf-n">${nombreDe(inf.esperando)}</span>, que está adivinando quién fue… Disimula.` : 'En esta ronda eres tú. Elige a quién infectar sin que nadie te vea.'}</span>
      <small>Toca aquí arriba para ocultarlo</small>`;
  return `<div class="wg-partida-yo inf">
    <b>☣ Ronda ${rondas.length + 1} · ${inf.lista.filter(x => !x.fuera).length} en pie</b>
    ${cabRonda}${ultimo}
    <button type="button" class="inf-carta ${infVisible ? (soyPortador ? 'portador' : 'sano') : 'oculta'}" data-inf-ver aria-label="${infVisible ? 'Ocultar mi estado' : 'Ver mi estado en secreto'}">${dentroCarta}</button>
    ${infVisible && soyPortador && !inf.esperando ? botonesJugadores(inf, 'infectar') : ''}
  </div>`;
}
async function rpcInf(fn, num) {
  const r = await fetch(`${CFG.supabaseUrl}/rest/v1/rpc/${fn}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', apikey: CFG.supabaseKey, Authorization: `Bearer ${CFG.supabaseKey}` },
    body: JSON.stringify({ p_codigo: codigo, p_num: num })
  });
  if (!r.ok) throw new Error('red');
  return r.json();
}
const MOTIVOS_INF = { esperando: 'Espera a que tu víctima adivine.', no_valido: 'Ese jugador ya no está en la partida.', no_eres: 'Ya no eres el infectado.', no_en_juego: 'La partida ya no está en juego.', nada: 'Ya no tienes que adivinar.' };
document.addEventListener('click', async (ev) => {
  if (ev.target.closest('[data-inf-ver]')) {
    infVisible = !infVisible; infElegido = null;
    clearTimeout(infOcultar);
    // Se tapa solo a los 40 s para que nadie lo vea por encima del hombro
    if (infVisible) infOcultar = setTimeout(() => { infVisible = false; infElegido = null; pintarWild(); }, 40000);
    try { navigator.vibrate && navigator.vibrate(30); } catch (e) { /* nada */ }
    return pintarWild();
  }
  const el = ev.target.closest('[data-inf-elegir]');
  if (el) { infElegido = Number(el.dataset.infElegir); return pintarWild(); }
  const accion = ev.target.closest('[data-inf-infectar],[data-inf-adivinar]');
  if (!accion || !infElegido) return;
  const infectar = accion.hasAttribute('data-inf-infectar');
  const n = infElegido;
  if (!confirm(infectar ? `¿Infectar a nº ${n}? No hay vuelta atrás.` : `¿Seguro que fue nº ${n}? Si fallas, caes tú.`)) return;
  accion.disabled = true;
  try {
    const r = await rpcInf(infectar ? 'cj_inf_infectar' : 'cj_inf_adivinar', n);
    infElegido = null;
    if (!r || !r.ok) alert(MOTIVOS_INF[r && r.motivo] || 'No se ha podido. Inténtalo otra vez.');
    else if (infectar) { try { navigator.vibrate && navigator.vibrate([40, 60, 40]); } catch (e) { /* nada */ } }
    else alert(r.acierto ? '🎯 ¡ACERTASTE! Él era el infectado y queda eliminado. Empieza otra ronda.' : '💀 No era él… Has caído. Empieza otra ronda.');
    await refrescarWG();
  } catch (e) { alert('Sin conexión. Inténtalo otra vez.'); accion.disabled = false; }
});
// Durante la partida de infección se actualiza cada 4 s, y avisa si te infectan
let infAvisado = false;
async function refrescarWG() {
  if (!codigo) return;
  const w = await pedirWG(codigo);
  if (!w) return;
  wg = w;
  const p = wg.partida, adiv = !!(p && p.inf && p.inf.adivinar && p.estado === 'en_juego');
  if (adiv && !infAvisado) {
    try { navigator.vibrate && navigator.vibrate([300, 120, 300, 120, 500]); } catch (e) { /* nada */ }
    if (typeof cambiarPestana === 'function') cambiarPestana('wild');
  }
  infAvisado = adiv;
  pintarWild();
  pintarPestanas();
}
setInterval(() => {
  const p = wg && wg.partida;
  if (!p || !p.unido || document.hidden || !codigo || p.estado === 'terminada') return;
  const dia = (wg.dias || []).find(x => x.id === p.dia) || {};
  if (dia.modo === 'infeccion') refrescarWG();
}, 4000);

function htmlPartida(dentro, yo) {
  const p = wg && wg.partida;
  if (!p) return '';
  const diaP = wg.dias.find(x => x.id === p.dia) || {};
  const juego = diaP.juego || 'el juego';
  const modo = diaP.modo || (diaP.roles ? 'roles' : 'lista');
  if (modo === 'infeccion') return htmlInfeccion(p, juego);
  // Juego sin roles: solo una lista de quién juega
  if (modo === 'lista') return p.unido && p.estado === 'abierta' ? `<div class="wg-partida-yo lista"><b>✅ Estás en la lista de «${WG.esc(juego)}»</b><small>${p.jugadores} jugadores apuntados</small></div>` : '';
  const zs = p.zombis != null ? ` · ${p.zombis} zombi${p.zombis === 1 ? '' : 's'}` : '';
  if (p.estado === 'abierta') {
    if (p.unido) return `<div class="wg-partida-yo"><b>🃏 Estás dentro de «${WG.esc(juego)}»</b>Espera a que el narrador empiece la partida. Entonces verás aquí tu rol secreto. <small>${p.jugadores} jugadores dentro</small></div>`;
    return '';
  }
  if (!p.unido) return p.estado === 'en_juego' ? `<div class="wg-partida-yo"><b>🃏 «${WG.esc(juego)}» ha empezado</b>${p.jugadores} jugadores${zs}.</div>` : '';
  const R = WG.rol(p.rol);
  // Ilustración del rol: siempre la misma para cada jugador (según su número)
  const img = `img/roles/${R.img[(yo && yo.num ? yo.num : 0) % R.img.length]}.jpg`;
  if (!rolVisible) { const pre = new Image(); pre.src = img; }
  if (p.estado === 'terminada') return `<div class="wg-partida-yo"><b>🃏 Partida terminada</b><img src="${img}" alt="" class="wg-rol-mini">Eras ${R.tit}.</div>`;
  return `<div class="wg-partida-yo">
    <b>🃏 «${WG.esc(juego)}» · ${p.jugadores} jugadores${zs}</b>
    <button type="button" class="wg-rol ${rolVisible ? 'abierto ' + (p.rol || 'superviviente') : 'oculto-rol'}" data-wg-rol aria-label="${rolVisible ? 'Ocultar mi rol' : 'Ver mi rol en secreto'}">
      ${rolVisible
        ? `<img src="${img}" alt="" class="wg-rol-img"><span class="wg-rol-pie">
            <span class="tit">${R.tit}</span>
            <span class="txt">${R.txt}</span>
            <small>Toca para ocultarlo</small></span>`
        : '<img src="img/logo.png" alt="" class="wg-rol-logo"><span class="tit">Tu rol secreto</span><span class="txt">Tápate y toca para verlo. Que nadie lo vea.</span>'}
    </button>
    ${p.fuera ? '<small>💀 Has caído en esta partida.</small>' : ''}
  </div>`;
}
document.addEventListener('click', (ev) => {
  if (ev.target.closest('[data-wg-rol]')) { rolVisible = !rolVisible; try { navigator.vibrate && navigator.vibrate(30); } catch (e) { /* nada */ } pintarWild(); }
  if (ev.target.closest('[data-wg-qr]')) abrirPase();
});

/* ---------- Aviso a pantalla completa (hay que pulsar «Entendido») ---------- */
function mostrarAnuncioWild(dentro) {
  const a = wg && wg.aviso, caja = $('#wg-anuncio');
  if (!caja) return;
  if (!a || a.visto || !dentro) { caja.classList.add('oculto'); return; }
  $('#wg-anuncio-num').textContent = WG.sup(wg.yo.num);
  $('#wg-anuncio-txt').textContent = a.texto;
  caja.dataset.aviso = a.id;
  caja.classList.remove('oculto');
}
$('#wg-anuncio-ok').addEventListener('click', async (ev) => {
  const b = ev.currentTarget, id = Number($('#wg-anuncio').dataset.aviso);
  b.disabled = true;
  try {
    await fetch(`${CFG.supabaseUrl}/rest/v1/rpc/cj_wg_aviso_visto`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', apikey: CFG.supabaseKey, Authorization: `Bearer ${CFG.supabaseKey}` },
      body: JSON.stringify({ p_codigo: codigo, p_aviso: id })
    });
    if (wg && wg.aviso) wg.aviso.visto = true;
    $('#wg-anuncio').classList.add('oculto');
    try { navigator.vibrate && navigator.vibrate(40); } catch (e) { /* nada */ }
  } catch (e) {
    aviso('No hay conexión. Revisa la cobertura y vuelve a intentarlo.', true);
  }
  b.disabled = false;
});
$('#m-wild').addEventListener('click', async (ev) => {
  const b = ev.target.closest('[data-wg]');
  if (!b) return;
  const apuntar = b.dataset.wg === 'apuntar';
  if (!apuntar && !confirm('¿Seguro que quieres salirte del Wild Game?')) return;
  b.disabled = true;
  try {
    const r = await fetch(`${CFG.supabaseUrl}/rest/v1/rpc/${apuntar ? 'cj_wg_apuntar' : 'cj_wg_salir'}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', apikey: CFG.supabaseKey, Authorization: `Bearer ${CFG.supabaseKey}` },
      body: JSON.stringify({ p_codigo: codigo })
    }).then(x => x.json());
    if (r && r.ok) aviso(apuntar ? `¡Dentro! Eres el ${WG.sup(r.num)} 💀` : 'Te has salido del Wild Game');
    else aviso({ cerrado: 'Las inscripciones están cerradas.', lista_cerrada: 'La lista está cerrada: ya no puedes salirte.', eliminado: 'Estás infectado o eliminado: ya no puedes salirte.', codigo: 'Tu código ya no vale. Pide uno nuevo en recepción.' }[r && r.motivo] || 'No se ha podido. Pregunta en recepción.', true);
  } catch (e) { aviso('No hay conexión. Revisa la cobertura y vuelve a intentarlo.', true); }
  await entrar(codigo, true);
});

/* ---------- Apuntarse / salir de la lista de espera ---------- */
function botonReserva(j, d, miReserva) {
  const estoy = j.espera.find(e => e.yo);
  if (estoy) return `<button class="btn btn-borde btn-reserva" data-salir="${esc(j.id)}">Salir de la lista</button>`;
  if (!d.dentro_hoy) return `<button class="btn btn-borde btn-reserva" data-sin-entrada="1">⏳ Apuntarme</button>`;
  if (j.uso && j.uso.yo) return '<p class="sin-cola">Estás jugando aquí. Cuando lo devuelvas en recepción, podrás volver a apuntarte.</p>';
  if (miReserva) return `<p class="sin-cola">Ya estás en la lista de ${esc(miReserva.nombre)} (solo una a la vez).</p>`;
  if (datos && datos.suspendido) return `<p class="sin-cola">⛔ Estás suspendido hasta que ${esc(datos.suspendido_por || 'el equipo')} retire la suspensión.</p>`;
  return `<button class="btn btn-verde btn-reserva" data-apuntar="${esc(j.id)}">⏳ Apuntarme</button>`;
}

const MOTIVOS = {
  sin_entrada: 'Primero tienes que fichar tu entrada en recepción.',
  get suspendido() { return `Estás suspendido. Si tienes algo que decir, habla con ${(datos && datos.suspendido_por) || 'el equipo'}.`; },
  ya_reserva: 'Ya estás en otra lista. Solo puedes estar en una a la vez.',
  jugando: 'Ya estás jugando a este juego. Cuando lo devuelvas, podrás apuntarte.',
  codigo: 'Tu código ya no vale. Pide uno nuevo en recepción.',
  juego: 'Ese juego no está disponible.'
};

async function llamar(fn, material) {
  const r = await fetch(`${CFG.supabaseUrl}/rest/v1/rpc/${fn}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', apikey: CFG.supabaseKey, Authorization: `Bearer ${CFG.supabaseKey}` },
    body: JSON.stringify({ p_codigo: codigo, p_material: material })
  });
  if (!r.ok) throw new Error('red');
  return r.json();
}

let toastTimer;
function aviso(texto, error = false) {
  const t = $('#toast');
  t.textContent = texto;
  t.classList.toggle('error', error);
  t.classList.add('ver');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('ver'), 3200);
}

$('#m-juegos').addEventListener('click', async (ev) => {
  // Tocar la tarjeta del juego hace lo mismo que su botón
  let b = ev.target.closest('[data-apuntar],[data-salir],[data-sin-entrada]');
  if (!b) { const card = ev.target.closest('.juego'); b = card && card.querySelector('[data-apuntar],[data-sin-entrada]'); }
  if (!b) return;
  if (b.dataset.sinEntrada) {
    return aviso(datos && datos.abierto_hoy === false ? 'Hoy la Casa de la Juventud está cerrada. ¡Te esperamos el próximo día!' : 'Para apuntarte, primero ficha tu entrada en recepción enseñando tu QR.', true);
  }
  const apuntar = !!b.dataset.apuntar;
  const mid = b.dataset.apuntar || b.dataset.salir;
  const juego = datos.juegos.find(j => j.id === mid);
  if (!apuntar && !confirm(`¿Salir de la lista de ${juego.nombre}? Perderás tu puesto.`)) return;
  b.disabled = true;
  try {
    const r = await llamar(apuntar ? 'cj_portal_apuntar' : 'cj_portal_salir', mid);
    if (r && r.ok) {
      try { navigator.vibrate && navigator.vibrate(40); } catch (e) { /* nada */ }
      aviso(apuntar ? `Apuntado a ${juego.nombre} ⏳ Cuando te toque, ve a recepción.` : 'Has salido de la lista');
    } else {
      const m = r && r.motivo === 'ya_reserva' && r.juego ? `Ya estás en la lista de ${r.juego}. Solo puedes estar en una a la vez.` : (MOTIVOS[r && r.motivo] || 'No se ha podido. Pregunta en recepción.');
      aviso(m, true);
    }
  } catch (e) {
    aviso('No hay conexión. Revisa la cobertura y vuelve a intentarlo.', true);
  }
  await entrar(codigo, true);
});

/* ---------- Pase con QR ---------- */
function abrirPase() {
  if (!codigo || !datos) return;
  $('#m-pase-qr').innerHTML = qrSVG();
  $('#m-pase-nombre').textContent = datos.nombre;
  $('#m-pase-cod').textContent = bonito(codigo);
  $('#m-pase').classList.remove('oculto');
}
$('#m-pase-cerrar').addEventListener('click', () => $('#m-pase').classList.add('oculto'));

/* ---------- Eventos ---------- */
$('#m-codigo').addEventListener('input', ev => {
  const c = limpiar(ev.target.value);
  ev.target.value = bonito(c);
});
$('#m-form').addEventListener('submit', ev => {
  ev.preventDefault();
  const c = limpiar($('#m-codigo').value);
  if (c.length !== 8) { $('#m-msg').textContent = 'El código tiene 8 letras y números.'; return; }
  entrar(c);
});
$('#m-reintentar').addEventListener('click', () => entrar(codigo || leer()));
$('#m-refrescar').addEventListener('click', () => entrar(codigo, true));
$('#m-salir').addEventListener('click', () => {
  if (!confirm('¿Salir? Necesitarás tu código para volver a entrar.')) return;
  guardar(''); codigo = ''; datos = null;
  try { history.replaceState(null, '', location.pathname); } catch (e) { /* nada */ }
  $('#m-codigo').value = ''; $('#m-msg').textContent = '';
  mostrar('#m-login');
});

// Se actualiza solo cada 20 s y al volver a la app
clearInterval(temporizador);
temporizador = setInterval(() => { if (!document.hidden && codigo) entrar(codigo, true); }, 20000);
document.addEventListener('visibilitychange', () => { if (!document.hidden && codigo) entrar(codigo, true); });

// Versión nueva publicada: se busca al volver a la app y cada 5 min, y la app se recarga sola
if ('serviceWorker' in navigator && location.protocol === 'https:') {
  const teniaSW = !!navigator.serviceWorker.controller;
  let recargando = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!teniaSW || recargando) return;
    recargando = true;
    location.reload();
  });
  navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).then(reg => {
    const buscar = () => reg.update().catch(() => {});
    setInterval(buscar, 5 * 60 * 1000);
    document.addEventListener('visibilitychange', () => { if (!document.hidden) buscar(); });
  }).catch(() => {});
}

/* ---------- Arranque ---------- */
(function () {
  // El QR de recepción trae el código tras la # (no viaja al servidor)
  const deQR = limpiar(decodeURIComponent(location.hash.slice(1)));
  const c = deQR.length === 8 ? deQR : leer();
  let nombre = '';
  try { nombre = localStorage.getItem('wp-nombre') || ''; } catch (e) { /* nada */ }
  if (typeof Splash !== 'undefined') Splash.iniciar({ nombre: c ? nombre : '' });
  const abrir = (texto) => { if (typeof Splash !== 'undefined') Splash.listo(texto); };
  if (c) entrar(c).finally(() => abrir(datos ? null : 'Identifícate, superviviente'));
  else { mostrar('#m-login'); abrir('Identifícate, superviviente'); }
})();
