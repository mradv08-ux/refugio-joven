'use strict';
/* =========================================================
   Actividades con inscripción (bolas de choque y las que vengan)
   Los chavales se apuntan desde Mi Refugio; aquí el equipo las crea,
   ve quién está dentro y quién en reserva, y apunta o quita a mano.
   ========================================================= */
const AC = { lista: [], inscritos: [], equipo: [], abierta: null };

async function cargarActividades() {
  const [a, i] = await Promise.all([
    E.sb.from('cj_actividades').select('*').order('fecha', { ascending: true, nullsFirst: false }).order('id'),
    E.sb.from('cj_act_inscritos').select('*').order('creado').order('chaval_id'),
  ]);
  if (a.error || i.error) { AC.lista = []; AC.inscritos = []; return; }
  AC.lista = a.data; AC.inscritos = i.data;
  const q = await E.sb.from('cj_act_equipo').select('actividad_id,trabajador_id').order('creado');
  AC.equipo = q.error ? [] : q.data;
  const qc = await E.sb.from('cj_casa_equipo').select('trabajador_id').order('creado');
  AC.casa = qc.error ? [] : qc.data;
}

const inscritosDe = id => AC.inscritos.filter(x => x.actividad_id === id);
const precioTxt = a => a.precio > 0 ? `${String(Number(a.precio)).replace('.', ',')} €${a.por_hora ? '/h' : ''}${a.por_grupo ? ' el grupo' : ''}` : 'Gratis';
function cuandoAct(a) {
  if (!a.fecha) return 'Fecha por confirmar';
  return `${capitalizar(DIAS[aFecha(a.fecha).getDay()])} ${fechaLarga(a.fecha)}${a.hora ? ' · ' + a.hora.slice(0, 5) : ''}`;
}
const pasadaAct = a => a.fecha && a.fecha < hoyISO();
function edadesAct(a) {
  if (a.edad_min && a.edad_max) return `De ${a.edad_min} a ${a.edad_max} años`;
  if (a.edad_min) return `Desde ${a.edad_min} años`;
  if (a.edad_max) return `Hasta ${a.edad_max} años`;
  return '';
}

// Misma tarjeta que ven los clientes en Wild Pass (foto, icono, precio) + los datos del equipo
function tarjetaStaff({ attr, clase = '', foto = '', ico, tit, sub, desc = '', chips = '', cuenta = '' }) {
  return `<button type="button" class="wp-act act-st ${clase} ${foto ? 'con-foto' : ''} ${ico ? '' : 'sin-ico'}" ${attr}>
    ${foto ? `<img class="wp-act-foto" src="${esc(foto)}" alt="" loading="lazy">` : ''}
    ${ico ? `<span class="wp-act-ico">${esc(ico)}</span>` : ''}
    <span class="wp-act-txt"><b>${esc(tit)}</b><small>${esc(sub)}</small>${desc ? `<em>${esc(desc)}</em>` : ''}</span>
    <span class="wp-act-pie"><span class="st-chips">${chips}</span><span class="st-der">${cuenta}<span class="wp-flecha">›</span></span></span>
  </button>`;
}
function pintarActividades() {
  const v = $('#vista-actividades');
  if (!v) return;
  const activas = AC.lista.filter(a => !pasadaAct(a)), pasadas = AC.lista.filter(pasadaAct);
  const tarjeta = a => {
    const n = inscritosDe(a.id).length;
    const lleno = a.plazas && n >= a.plazas;
    const enc = encargadosAct(a.id);
    const est = !a.visible ? '<span class="wp-chip cerrada">🙈 Oculta</span>' : a.abierta ? '<span class="wp-chip sano">🟢 Abierta</span>' : '<span class="wp-chip cerrada">🔒 Cerrada</span>';
    return tarjetaStaff({ attr: `data-act-abrir="${a.id}"`, clase: a.visible ? '' : 'oculta', foto: a.img, ico: a.icono ?? '🎟️', tit: a.nombre,
      sub: a.por_grupo && !a.fecha ? `Grupos de hasta ${a.max_grupo || 10} · día a convenir` : cuandoAct(a),
      desc: enc.length ? `👥 ${enc.map(t => t.nombre).join(', ')}` : '',
      chips: `<span class="wp-chip ${a.precio > 0 ? 'abierta' : ''}">${esc(precioTxt(a))}</span> ${est}`,
      cuenta: `<span class="st-cuenta ${lleno ? 'lleno' : ''}"><b class="mono">${n}</b>${a.plazas ? `/${a.plazas}` : ''} <small>${a.por_grupo ? (n === 1 ? 'grupo' : 'grupos') : a.plazas ? (lleno ? 'lleno' : 'plazas') : 'apuntados'}</small></span>` });
  };
  v.innerHTML = `
    <h2 class="seccion">🎟️ Actividades</h2>
    <p class="resumen">Toca una actividad para entrar. Los chavales se apuntan desde Wild Pass, en su pestaña «Actividades».</p>
    <div class="wp-act-lista act-lista">${tarjetaCasa()}${tarjetaWGAct()}${typeof tarjetaB7Staff === 'function' ? tarjetaB7Staff() : ''}${activas.map(tarjeta).join('')}</div>
    <button type="button" class="btn btn-verde btn-grande" data-act-nueva>＋ Nueva actividad</button>
    ${pasadas.length ? `<details class="act-pasadas"><summary class="resumen">Actividades pasadas (${pasadas.length})</summary><div class="wp-act-lista act-lista">${pasadas.map(tarjeta).join('')}</div></details>` : ''}`;
  // Si la ficha de una actividad está abierta, se actualiza
  if (AC.abierta && !$('#modal').classList.contains('oculto') && $('#act-ficha')) abrirActividad(AC.abierta, true);
}

// La Casa de la Juventud: puerta, material y turnos
function tarjetaCasa() {
  const hoy = hoyISO();
  const dentro = E.entradas.filter(e => e.fecha === hoy).length;
  const jugando = (E.usos || []).filter(u => !u.fin).length;
  const esperando = (E.espera || []).filter(x => x.fecha === hoy).length;
  const enc = encargadosCasa();
  return tarjetaStaff({ attr: 'data-ir-vista="puerta"', clase: 'casa', ico: '🏠', tit: 'Casa de la Juventud', sub: 'Puerta · Material · Turnos y €',
    desc: enc.length ? `👥 ${enc.map(t => t.nombre).join(', ')}` : '',
    chips: `<span class="wp-chip ${abre(hoy) ? 'sano' : 'cerrada'}">${abre(hoy) ? `🎮 ${jugando} jugando${esperando ? ` · ⏳ ${esperando}` : ''}` : '🔒 Hoy cerrada'}</span>`,
    cuenta: `<span class="st-cuenta"><b class="mono">${dentro}</b> <small>dentro hoy</small></span>` });
}

// El Wild Game también sale en la lista (inscripción cerrada); al tocarlo, va a su pestaña
function tarjetaWGAct() {
  if (typeof WGE === 'undefined' || !WGE.cfg || !WGE.cfg.activo) return '';
  const n = (WGE.jug || []).filter(j => !j.salio_en).length;
  return tarjetaStaff({ attr: 'data-act-wild', clase: 'wild', ico: '☢️', tit: 'Wild Game', sub: 'En marcha · se gestiona en su pestaña',
    chips: '<span class="wp-chip cerrada">🔒 Inscripción cerrada</span>', cuenta: `<span class="st-cuenta"><b class="mono">${n}</b> <small>jugadores</small></span>` });
}
document.addEventListener('click', (ev) => { if (ev.target.closest('[data-act-wild]')) cambiarVista('wild'); });

/* ---------- Ficha de una actividad ---------- */
/* ---------- Equipo a cargo de cada actividad (solo Mister lo cambia) ---------- */
const encargadosAct = id => AC.equipo.filter(x => x.actividad_id === id)
  .map(x => (typeof EQ !== 'undefined' ? EQ.lista : []).find(t => t.id === x.trabajador_id)).filter(Boolean);
function htmlEncargados(id) {
  const yo = typeof soyMister === 'function' && soyMister();
  const enc = encargadosAct(id), ya = new Set(enc.map(t => t.id));
  const libres = (typeof EQ !== 'undefined' ? EQ.lista : []).filter(t => !ya.has(t.id));
  return `<div class="act-equipo">
    <b>👥 Equipo a cargo</b>
    <div class="act-equipo-lista">${enc.length ? enc.map(t => `<span class="act-enc"><span class="eq-ini">${esc((t.nombre.trim()[0] || '?').toUpperCase())}</span>
      <span><b>${esc(t.nombre)}</b><small>${esc(t.funcion)}</small></span>
      ${yo ? `<button type="button" class="mini" data-act-enc-quitar="${t.id}" aria-label="Quitar a ${esc(t.nombre)}">✕</button>` : ''}</span>`).join('')
      : '<span class="resumen">Todavía no hay nadie encargado.</span>'}</div>
    ${yo ? (libres.length ? `<select id="act-enc-add"><option value="">＋ Añadir a alguien del equipo…</option>${libres.map(t => `<option value="${t.id}">${esc(t.nombre)}</option>`).join('')}</select>`
      : (EQ.lista.length ? '' : '<span class="resumen">Añade primero a tus trabajadores en la pestaña Equipo.</span>')) : ''}
  </div>`;
}
document.addEventListener('change', (ev) => {
  if (ev.target.id !== 'act-enc-add' || !ev.target.value) return;
  const t = Number(ev.target.value), id = AC.abierta;
  accionAct(async () => { const r = await E.sb.from('cj_act_equipo').insert({ actividad_id: id, trabajador_id: t }); if (r.error) throw r.error; },
    `${(EQ.lista.find(x => x.id === t) || {}).nombre || 'Añadido'} se encarga de la actividad`);
});
document.addEventListener('click', (ev) => {
  const b = ev.target.closest('[data-act-enc-quitar]');
  if (!b) return;
  const t = Number(b.dataset.actEncQuitar), id = AC.abierta;
  accionAct(async () => { const r = await E.sb.from('cj_act_equipo').delete().eq('actividad_id', id).eq('trabajador_id', t); if (r.error) throw r.error; }, 'Quitado de la actividad');
});

function abrirActividad(id, refresco = false) {
  const a = AC.lista.find(x => x.id === id);
  if (!a) return;
  AC.abierta = id;
  const ins = inscritosDe(id);
  const fila = (x, i) => {
    const c = chaval(x.chaval_id) || {};
    const dentro = !a.plazas || i < a.plazas;
    return `<li class="act-ins ${dentro ? '' : 'reserva'}"><span class="mono">${i + 1}</span>
      <span class="nm">${esc(c.nombre || '¿?')}${c.edad ? ` <small>${c.edad} años</small>` : ''}${a.por_grupo && x.personas ? ` <small>· 👥 grupo de ${x.personas}${x.horas ? ` · ${x.horas} h` : ''}</small>` : ''}${x.por === 'equipo' ? ' <small>· apuntado por el equipo</small>' : ''}</span>
      ${dentro ? '' : '<span class="pildora">Reserva</span>'}
      ${a.precio > 0 ? `<button type="button" class="mini act-pago ${x.pagado_en ? 'si' : ''}" data-act-pago="${x.chaval_id}">${x.pagado_en ? '✅ Pagado' : '💶 Pagar'}</button>` : ''}
      <button type="button" class="mini" data-act-quitar="${x.chaval_id}" aria-label="Quitar de la actividad">✕</button></li>`;
  };
  const ya = new Set(ins.map(x => x.chaval_id));
  const html = `<div id="act-ficha">
    ${a.img ? `<img class="act-ficha-foto" src="${esc(a.img)}" alt="">` : ''}
    <p class="act-cuando">${esc(a.icono ?? '🎟️')} <b>${esc(cuandoAct(a))}</b>${edadesAct(a) ? ` · ${esc(edadesAct(a))}` : ''} · <b>${precioTxt(a)}</b></p>
    ${a.descripcion ? `<p class="act-desc">${esc(a.descripcion)}</p>` : ''}
    <div class="act-resumen"><b class="mono">${ins.length}</b> apuntado${ins.length === 1 ? '' : 's'}${a.precio > 0 ? ` · <b class="mono">${ins.filter(x => x.pagado_en).length}</b> pagado${ins.filter(x => x.pagado_en).length === 1 ? '' : 's'}` : ''}${a.plazas ? ` · ${a.plazas} plazas${ins.length > a.plazas ? ` · ${ins.length - a.plazas} en reserva` : ''}` : ' · sin límite de plazas'}</div>
    ${htmlEncargados(id)}
    <ol class="act-inscritos">${ins.map(fila).join('') || '<li class="resumen">Aún no se ha apuntado nadie.</li>'}</ol>
    <div class="fila-botones">
      <button type="button" class="btn btn-verde" data-act-escanear>📷 Apuntar con QR</button>
      <button type="button" class="btn btn-borde" data-act-copiar>📋 Copiar lista</button>
    </div>
    <label>Apuntar a mano<select id="act-mano"><option value="">Elige un chaval…</option>${E.chavales.filter(c => !ya.has(c.id) && !c.suspendido_en)
      .map(c => `<option value="${c.id}">${esc(c.nombre)}${c.edad ? ` (${c.edad})` : ''}</option>`).join('')}</select></label>
    <div class="fila-botones">
      <button type="button" class="btn btn-borde" data-act-alternar="abierta">${a.abierta ? '🔒 Cerrar inscripción' : '🟢 Abrir inscripción'}</button>
      <button type="button" class="btn btn-borde" data-act-alternar="visible">${a.visible ? '🙈 Ocultar' : '👁️ Mostrar'}</button>
    </div>
    <div class="fila-botones">
      <button type="button" class="btn btn-borde" data-act-editar>✏️ Editar</button>
      <button type="button" class="btn btn-peligro" data-act-borrar>🗑️ Borrar</button>
    </div>
  </div>`;
  if (refresco) { $("#modal-cuerpo").innerHTML = html; return; }
  abrirModal(`${a.icono ?? '🎟️'} ${a.nombre}`, html);
}

/* ---------- Crear / editar ---------- */
function abrirFormActividad(id = null) {
  const a = id ? AC.lista.find(x => x.id === id) : { nombre: '', icono: '🎟️', descripcion: '', fecha: '', hora: '', plazas: '', edad_min: '', edad_max: '', abierta: true };
  AC.abierta = null;
  abrirModal(id ? 'Editar actividad' : 'Nueva actividad', `
    <form id="act-form" class="form" data-id="${id || ''}">
      <div class="fila-campos">
        <label style="flex:0 0 72px">Icono<input id="act-icono" maxlength="4" value="${esc(a.icono || '')}"></label>
        <label style="flex:1">Nombre<input id="act-nombre" required maxlength="80" value="${esc(a.nombre)}" placeholder="Bolas de choque"></label>
      </div>
      <label>Explicación<textarea id="act-desc" rows="4" maxlength="2000" placeholder="Qué es, qué hay que traer…">${esc(a.descripcion || '')}</textarea></label>
      <div class="fila-campos">
        <label>Día (opcional)<input type="date" id="act-fecha" value="${a.fecha || ''}"></label>
        <label>Hora (opcional)<input type="time" id="act-hora" value="${a.hora ? a.hora.slice(0, 5) : ''}"></label>
      </div>
      <div class="fila-campos">
        <label>Plazas<input type="number" id="act-plazas" min="1" max="500" inputmode="numeric" value="${a.plazas || ''}" placeholder="Sin límite"></label>
        <label>Edad mín.<input type="number" id="act-emin" min="5" max="40" inputmode="numeric" value="${a.edad_min || ''}" placeholder="—"></label>
        <label>Edad máx.<input type="number" id="act-emax" min="5" max="40" inputmode="numeric" value="${a.edad_max || ''}" placeholder="—"></label>
      </div>
      <label>Precio (€)<input type="number" id="act-precio" min="0" max="9999" step="0.5" inputmode="decimal" value="${a.precio > 0 ? Number(a.precio) : ''}" placeholder="Vacío = gratis"></label>
      <label class="check"><input type="checkbox" id="act-grupo" ${a.por_grupo ? 'checked' : ''}> El precio es por grupo (se contrata para un grupo, no por persona)</label>
      <label class="check"><input type="checkbox" id="act-porhora" ${a.por_hora ? 'checked' : ''}> El precio es por hora (eligen cuántas horas)</label>
      <label>Máximo de personas por grupo<input type="number" id="act-maxgrupo" min="1" max="99" inputmode="numeric" value="${a.max_grupo || ''}" placeholder="Ej. 10"></label>
      <p class="resumen" style="margin:0">Si tiene precio, al marcar como pagado gana 100 Huellas por euro quien la contrata.</p>
      ${soyMister() && EQ.lista.length ? `<fieldset class="act-form-equipo"><legend>👥 Equipo a cargo</legend>${EQ.lista.map(t => `<label class="check"><input type="checkbox" name="act-enc" value="${t.id}" ${id && AC.equipo.some(x => x.actividad_id === id && x.trabajador_id === t.id) ? 'checked' : ''}> ${esc(t.nombre)} <small class="resumen">${esc(t.funcion)}</small></label>`).join('')}</fieldset>` : ''}
      <button type="submit" class="btn btn-verde btn-grande">${id ? 'Guardar cambios' : 'Crear actividad'}</button>
    </form>`);
}

/* ---------- Acciones ---------- */
async function accionAct(fn, ok) {
  try { await fn(); await cargarActividades(); pintarActividades(); if (ok) aviso(ok); }
  catch (e) { aviso(errorHumano(e), true); }
}
async function apuntarAct(id, chavalId) {
  const r = await E.sb.from('cj_act_inscritos').insert({ actividad_id: id, chaval_id: chavalId, por: 'equipo' });
  if (r.error && r.error.code !== '23505') throw r.error;
}

document.addEventListener('submit', (ev) => {
  if (ev.target.id !== 'act-form') return;
  ev.preventDefault();
  const id = Number(ev.target.dataset.id) || null;
  const num = v => (v === '' || v == null) ? null : Number(v);
  const datos = {
    nombre: $('#act-nombre').value.trim(), icono: $('#act-icono').value.trim() || (((AC.lista.find(x => x.id === id) || {}).img) ? '' : '🎟️'), descripcion: $('#act-desc').value.trim(),
    fecha: $('#act-fecha').value || null, hora: $('#act-hora').value || null,
    plazas: num($('#act-plazas').value), precio: num($('#act-precio').value) || null, por_grupo: $('#act-grupo').checked, por_hora: $('#act-porhora').checked, max_grupo: $('#act-grupo').checked ? num($('#act-maxgrupo').value) : null, edad_min: num($('#act-emin').value), edad_max: num($('#act-emax').value),
  };
  if (!datos.nombre) return aviso('Ponle un nombre', true);
  accionAct(async () => {
    const r = id ? await E.sb.from('cj_actividades').update(datos).eq('id', id) : await E.sb.from('cj_actividades').insert(datos).select('id').single();
    if (r.error) throw r.error;
    const nuevo = id || (r.data && r.data.id);
    // Equipo a cargo marcado en el formulario
    const marcados = [...document.querySelectorAll('input[name="act-enc"]')];
    if (marcados.length && nuevo) {
      const quiero = new Set(marcados.filter(c => c.checked).map(c => Number(c.value)));
      const tengo = new Set(AC.equipo.filter(x => x.actividad_id === nuevo).map(x => x.trabajador_id));
      const poner = [...quiero].filter(t => !tengo.has(t)).map(t => ({ actividad_id: nuevo, trabajador_id: t }));
      const quitar = [...tengo].filter(t => !quiero.has(t));
      if (poner.length) { const x = await E.sb.from('cj_act_equipo').insert(poner); if (x.error) throw x.error; }
      if (quitar.length) { const x = await E.sb.from('cj_act_equipo').delete().eq('actividad_id', nuevo).in('trabajador_id', quitar); if (x.error) throw x.error; }
    }
    cerrarModal();
    setTimeout(() => nuevo && abrirActividad(nuevo), 50);
  }, id ? 'Actividad guardada' : '🎟️ Actividad creada: ya se pueden apuntar');
});

document.addEventListener('change', (ev) => {
  if (ev.target.id !== 'act-mano' || !ev.target.value) return;
  const cid = Number(ev.target.value), id = AC.abierta;
  accionAct(() => apuntarAct(id, cid), `✅ ${(chaval(cid) || {}).nombre || 'Chaval'} apuntado`);
});

document.addEventListener('click', (ev) => {
  const b = ev.target.closest('[data-act-abrir],[data-act-nueva],[data-act-quitar],[data-act-escanear],[data-act-copiar],[data-act-alternar],[data-act-editar],[data-act-borrar]');
  if (!b) return;
  const d = b.dataset, id = AC.abierta, a = AC.lista.find(x => x.id === id);
  if (d.actAbrir) return abrirActividad(Number(d.actAbrir));
  if ('actNueva' in d) return abrirFormActividad();
  if ('actEditar' in d) return abrirFormActividad(id);
  if (d.actQuitar) {
    const c = chaval(Number(d.actQuitar)) || {};
    if (!confirm(`¿Quitar a ${c.nombre || 'este chaval'} de ${a.nombre}?`)) return;
    return accionAct(async () => { const r = await E.sb.from('cj_act_inscritos').delete().eq('actividad_id', id).eq('chaval_id', Number(d.actQuitar)); if (r.error) throw r.error; }, 'Quitado de la actividad');
  }
  if ('actEscanear' in d) {
    return abrirEscaner({
      titulo: `📷 Apuntar a ${a.nombre}`,
      alLeer: async (c) => {
        if (c.suspendido_en) return { ok: false, html: `<div class="esc-item mal">⛔ ${esc(c.nombre)} tiene la participación suspendida</div>` };
        if (inscritosDe(id).some(x => x.chaval_id === c.id)) return { ok: true, html: `<div class="esc-item">ℹ️ ${esc(c.nombre)} ya estaba apuntado</div>` };
        await apuntarAct(id, c.id); await cargarActividades(); pintarActividades();
        const n = inscritosDe(id).length;
        return { ok: true, html: `<div class="esc-item ok">✅ ${esc(c.nombre)} apuntado${a.plazas && n > a.plazas ? ' (en reserva)' : ''}</div>`, estado: `<b class="mono">${n}</b> apuntados` };
      },
    });
  }
  if ('actCopiar' in d) {
    const ins = inscritosDe(id);
    const txt = `${a.icono || ''} ${a.nombre} · ${cuandoAct(a)}\n` + ins.map((x, i) => `${i + 1}. ${(chaval(x.chaval_id) || {}).nombre || '¿?'}${a.plazas && i >= a.plazas ? ' (reserva)' : ''}`).join('\n');
    return (navigator.clipboard ? navigator.clipboard.writeText(txt) : Promise.reject()).then(() => aviso('📋 Lista copiada'), () => aviso('No se ha podido copiar', true));
  }
  if (d.actAlternar) {
    const campo = d.actAlternar, valor = !a[campo];
    return accionAct(async () => { const r = await E.sb.from('cj_actividades').update({ [campo]: valor }).eq('id', id); if (r.error) throw r.error; },
      campo === 'abierta' ? (valor ? '🟢 Inscripción abierta' : '🔒 Inscripción cerrada') : (valor ? '👁️ Ya la ven los chavales' : '🙈 Oculta para los chavales'));
  }
  if ('actBorrar' in d) {
    const n = inscritosDe(id).length;
    if (!confirm(`¿Borrar «${a.nombre}»${n ? ` y su lista de ${n} apuntado${n === 1 ? '' : 's'}` : ''}? No se puede deshacer.`)) return;
    return accionAct(async () => { const r = await E.sb.from('cj_actividades').delete().eq('id', id); if (r.error) throw r.error; AC.abierta = null; cerrarModal(); }, 'Actividad borrada');
  }
});

/* ---------- Pago de actividades (da Huellas: 100 por euro) ---------- */
document.addEventListener('click', (ev) => {
  const b = ev.target.closest('[data-act-pago]');
  if (!b) return;
  const cid = Number(b.dataset.actPago), id = AC.abierta, a = AC.lista.find(x => x.id === id);
  const x = AC.inscritos.find(i => i.actividad_id === id && i.chaval_id === cid);
  if (!x || !a) return;
  const c = chaval(cid) || {};
  if (x.pagado_en && !confirm(`¿Quitar el pago de ${c.nombre || 'este chaval'}? Se le quitarán las Huellas.`)) return;
  const pagado = !x.pagado_en;
  accionAct(async () => {
    const r = await E.sb.from('cj_act_inscritos').update({ pagado_en: pagado ? new Date().toISOString() : null }).eq('actividad_id', id).eq('chaval_id', cid);
    if (r.error) throw r.error;
  }, pagado ? `💶 ${c.nombre || 'Pagado'}: +${fmtHu(a.precio * (a.por_hora ? (x.horas || 1) : 1) * 100)} Huellas` : 'Pago quitado');
});

/* ---------- Equipo a cargo de la Casa de la Juventud (solo Mister lo cambia) ---------- */
const encargadosCasa = () => (AC.casa || []).map(x => (typeof EQ !== 'undefined' ? EQ.lista : []).find(t => t.id === x.trabajador_id)).filter(Boolean);
function pintarCasaEquipo() {
  const caja = $('#casa-equipo');
  if (!caja) return;
  const yo = typeof soyMister === 'function' && soyMister();
  const enc = encargadosCasa(), ya = new Set(enc.map(t => t.id));
  const libres = (typeof EQ !== 'undefined' ? EQ.lista : []).filter(t => !ya.has(t.id));
  if (!enc.length && !yo) { caja.innerHTML = ''; return; }
  caja.innerHTML = `<div class="act-equipo">
    <b>👥 Equipo a cargo de la Casa</b>
    <div class="act-equipo-lista">${enc.length ? enc.map(t => `<span class="act-enc"><span class="eq-ini">${esc((t.nombre.trim()[0] || '?').toUpperCase())}</span>
      <span><b>${esc(t.nombre)}</b><small>${esc(t.funcion)}</small></span>
      ${yo ? `<button type="button" class="mini" data-casa-enc-quitar="${t.id}" aria-label="Quitar a ${esc(t.nombre)}">✕</button>` : ''}</span>`).join('')
      : '<span class="resumen">Todavía no hay nadie encargado.</span>'}</div>
    ${yo ? (libres.length ? `<select id="casa-enc-add"><option value="">＋ Añadir a alguien del equipo…</option>${libres.map(t => `<option value="${t.id}">${esc(t.nombre)}</option>`).join('')}</select>`
      : (EQ.lista.length ? '' : '<span class="resumen">Añade primero a tus trabajadores en la pestaña Equipo.</span>')) : ''}
  </div>`;
}
async function accionCasa(fn, ok) {
  try { await fn(); await cargarActividades(); pintarActividades(); pintarCasaEquipo(); if (ok) aviso(ok); }
  catch (e) { aviso(errorHumano(e), true); }
}
document.addEventListener('change', (ev) => {
  if (ev.target.id !== 'casa-enc-add' || !ev.target.value) return;
  const t = Number(ev.target.value);
  accionCasa(async () => { const r = await E.sb.from('cj_casa_equipo').insert({ trabajador_id: t }); if (r.error) throw r.error; },
    `${(EQ.lista.find(x => x.id === t) || {}).nombre || 'Añadido'} está a cargo de la Casa`);
});
document.addEventListener('click', (ev) => {
  const b = ev.target.closest('[data-casa-enc-quitar]');
  if (!b) return;
  const t = Number(b.dataset.casaEncQuitar);
  accionCasa(async () => { const r = await E.sb.from('cj_casa_equipo').delete().eq('trabajador_id', t); if (r.error) throw r.error; }, 'Quitado de la Casa');
});
