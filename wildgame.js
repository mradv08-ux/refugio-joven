'use strict';
/* =========================================================
   Wild Game · panel del equipo (refugio-joven)
   Inscritos, juegos de cada día y eliminaciones.
   ========================================================= */
const WGE = { cfg: null, dias: [], jug: [], vistos: new Set(), diaElim: null, editando: null, borrar: null,
  borrador: null,      // lo que se está escribiendo en el formulario del juego (no se pierde al actualizar)
  pendiente: false };  // hay que repintar cuando se deje de escribir

async function cargarWild() {
  // Los infectados cuyo plazo ya llegó (día del siguiente juego) pasan a eliminados
  try { await E.sb.rpc('cj_wg_vencer'); } catch (e) { /* si falla, se reintenta en la próxima carga */ }
  const [c, d, j, ev, cu] = await Promise.all([
    E.sb.from('cj_wg_config').select('*').eq('id', 1).maybeSingle(),
    E.sb.from('cj_wg_dias').select('*').order('fecha').order('id'),
    E.sb.from('cj_wg_jugadores').select('*').order('num'),
    E.sb.from('cj_wg_eventos').select('chaval_id,dia_id,tipo,nota').order('en'),
    E.sb.from('cj_wg_curas_usadas').select('id,chaval_id,opcion,dia_id,en').order('en')
  ]);
  for (const r of [c, d, j]) if (r.error) throw r.error;
  WGE.cfg = c.data; WGE.dias = d.data; WGE.jug = j.data; WGE.eventos = ev.error ? [] : ev.data; WGE.curasUsadas = cu.error ? [] : cu.data;
  // Los avisos solo duran el día en que se publican: uno de otro día ya no sale
  WGE.avisoViejo = null;
  if (WGE.cfg && WGE.cfg.aviso && WGE.cfg.aviso_dia && WGE.cfg.aviso_dia < hoyISO()) { WGE.avisoViejo = WGE.cfg.aviso_dia; WGE.cfg.aviso = null; }
  await cargarPartidaWild();
  // Quién ha leído el aviso actual
  WGE.vistos = new Set();
  if (WGE.cfg && WGE.cfg.aviso) {
    const v = await E.sb.from('cj_wg_avisos_vistos').select('chaval_id').eq('aviso_id', WGE.cfg.aviso_id);
    if (!v.error) WGE.vistos = new Set(v.data.map(x => x.chaval_id));
  }
}

function datosWild() {
  const dia = id => WGE.dias.find(x => x.id === id);
  return {
    hoy: hoyISO(), inicio: WGE.cfg.inicio, intro: WGE.cfg.intro, inscripciones: WGE.cfg.inscripciones,
    aviso: WGE.cfg.aviso ? { id: WGE.cfg.aviso_id, texto: WGE.cfg.aviso } : null, curas: WGE.cfg.curas,
    dias: WGE.dias.map(x => ({ ...x, cerrado: !!x.cerrado_en, hora: x.hora ? x.hora.slice(0, 5) : null,
      empieza: x.hora ? new Date(`${x.fecha}T${x.hora.slice(0, 5)}`).toISOString() : null, caidos: WGE.jug.filter(j => j.eliminado_dia === x.id && !j.salio_en).length })),
    eventos: (WGE.eventos || []).map(v => ({ num: (WGE.jug.find(j => j.chaval_id === v.chaval_id) || {}).num, tipo: v.tipo, dia: v.dia_id, nota: v.nota })).filter(v => v.num),
    jugadores: WGE.jug.filter(j => !j.salio_en).map(j => {
      const c = chaval(j.chaval_id) || { nombre: '¿?' }, d = dia(j.eliminado_dia);
      const di = dia(j.infectado_dia);
      const sig = di && WGE.dias.filter(x => x.fecha > di.fecha).map(x => x.fecha).sort()[2];   // muere el día del 3.er juego siguiente
      return { id: j.chaval_id, num: j.num, nombre: c.nombre, eliminado: !!j.eliminado_en, elim_dia: j.eliminado_dia, en: j.eliminado_en, juego: d && d.juego, fecha: d && d.fecha,
        infectado: !!j.infectado_en && !j.eliminado_en, inf_en: j.infectado_en, inf_juego: di && di.juego, inf_fecha: di && di.fecha, inf_dia: j.infectado_dia, vence: sig || null,
        curado: !!j.curado_en && !j.infectado_en && !j.eliminado_en, cura: j.cura_nota };
    })
  };
}

// Mientras se escribe en el panel, la actualización automática no repinta (cerraba el teclado y borraba el texto)
function escribiendoEnWild() {
  const a = document.activeElement;
  return !!(a && a.closest && a.closest('#vista-wild') && a.matches('input:not([type=checkbox]),textarea,select'));
}

function pintarWild(forzar = false) {
  if (!forzar && escribiendoEnWild()) { WGE.pendiente = true; return; }
  WGE.pendiente = false;
  const activo = !!(WGE.cfg && WGE.cfg.activo);
  const tw = $('#tab-wild'); if (tw) tw.classList.toggle('oculto', !activo);
  if (!activo) { if (E.vista === 'wild') cambiarVista('actividades'); return; }
  const d = datosWild(), hoy = hoyISO();
  const pasados = WGE.dias.filter(x => x.fecha <= hoy);
  const porDefecto = WGE.diaElim && WGE.dias.some(x => x.id === WGE.diaElim) ? WGE.diaElim : (pasados.length ? pasados[pasados.length - 1].id : (WGE.dias[0] || {}).id);
  const ed = WGE.editando && WGE.dias.find(x => x.id === WGE.editando);
  const bz = WGE.borrador || { fecha: ed ? ed.fecha : hoy, hora: ed && ed.hora ? ed.hora.slice(0, 5) : '19:00', juego: ed ? ed.juego : '', normas: ed ? ed.normas : '', roles: ed ? !!ed.roles : false, modo: ed ? (ed.modo || (ed.roles ? 'roles' : 'lista')) : 'lista' };
  const nOpc = opcionesCura().length;
  const botonCuras = j => nOpc ? `<button class="btn btn-borde btn-curas" data-wg-curar="${j.id}">💉 Curas ${usadasDe(j.id).length}/${nOpc}</button>` : '';
  const botones = j => j.eliminado
    ? `<button class="btn btn-borde" data-wg-revivir="${j.id}">Revivir</button>${botonCuras(j)}`
    : j.infectado
      ? `<button class="btn btn-verde" data-wg-curar="${j.id}">💉 Curar</button>`
      : `<button class="btn btn-zombi" data-wg-infectar="${j.id}">🧟 Infectar</button>${botonCuras(j)}`;
  const infectados = d.jugadores.filter(j => j.infectado);
  const inscritos = new Set(WGE.jug.map(j => j.chaval_id));

  $('#vista-wild').innerHTML = WG.cabecera(d) + `
    <h2 class="seccion">Control</h2>
    <div class="tarjeta form wg-control">
      <label>Al pulsar «Infectar», cae en el juego:
        <select id="wg-dia-elim">${WGE.dias.slice().reverse().map(x => `<option value="${x.id}" ${x.id === porDefecto ? 'selected' : ''}>${esc(x.juego)} · ${fechaCorta(x.fecha)}</option>`).join('') || '<option value="">Primero añade un juego</option>'}</select></label>
    </div>
    ${infectados.length ? (() => {
      const v = infectados.map(j => j.vence).filter(Boolean).sort()[0];
      return `<div class="tarjeta wg-aviso-inf">
      <b>🧟 ${infectados.length} infectado${infectados.length > 1 ? 's' : ''} sin curar</b>
      <label>Formas de curarse (una por línea; las ven los infectados)<textarea id="wg-curas" rows="3" maxlength="1000">${esc(WGE.borradorCuras != null ? WGE.borradorCuras : (WGE.cfg.curas || ''))}</textarea></label>
      <button type="button" class="btn btn-borde btn-peq" data-wg-curas-guardar>Guardar formas de curarse</button>
      <p>Pulsa <b>💉 Curar</b> en quien se recupere. ${v ? `Si no se curan, morirán al <b>terminar el juego del ${esc(WG.larga(v))}</b> (3.er juego después del que se infectaron). Curarse cuesta 1 cura hasta que termine el siguiente juego, luego 2 y luego 3.` : 'Si no se curan, mueren al terminar el 3.er juego después del que se infectaron (aún no está añadido). Curarse cuesta 1 cura hasta que termine el siguiente juego, luego 2 y luego 3.'}</p>
    </div>`; })() : ''}
    ${htmlTerminarWild()}
    ${htmlPartidaWild()}
    ${WG.rejilla(d, botones)}
    ${WG.historial(d)}
    ${htmlAvisoWild()}
    ${htmlPulserasWild()}
    <h2 class="seccion" id="wg-form-tit">${ed ? 'Editar juego' : 'Añadir juego del día'}</h2>
    <form class="tarjeta form wg-control" id="wg-form">
      <div class="fila-botones"><label style="flex:1">Día<input type="date" id="wg-fecha" required value="${esc(bz.fecha)}"></label>
        <label style="flex:1">Hora<input type="time" id="wg-hora" value="${esc(bz.hora || '')}"></label></div>
      <label>Nombre del juego<input id="wg-juego" required maxlength="80" placeholder="Ej.: Luz roja, luz verde" value="${esc(bz.juego)}"></label>
      <label>Explicación y normas<textarea id="wg-normas" rows="6" maxlength="3000" placeholder="Cómo se juega, qué está prohibido y cuándo se elimina a alguien">${esc(bz.normas)}</textarea></label>
      <label>Tipo de juego<select id="wg-modo">
        <option value="lista" ${bz.modo === 'lista' ? 'selected' : ''}>📋 Normal (solo pasar lista con QR)</option>
        <option value="roles" ${bz.modo === 'roles' ? 'selected' : ''}>🃏 Roles secretos (tipo El Refugio)</option>
        <option value="infeccion" ${bz.modo === 'infeccion' ? 'selected' : ''}>☣ Infección secreta (un infectado oculto)</option>
      </select></label>
      <div class="fila-botones">${ed ? '<button type="button" class="btn btn-borde" data-wg-cancelar>Cancelar</button>' : ''}<button class="btn btn-verde" type="submit">${ed ? 'Guardar' : 'Añadir juego'}</button></div>
      <p class="resumen">Los chavales ven cada juego y sus instrucciones en cuanto lo añades, para que lleguen preparados.</p>
    </form>
    <div class="lista">${WGE.dias.slice().reverse().map(x => `<div class="fila-turno"><div style="flex:1"><b>${esc(x.juego)}</b><div class="resumen">${fechaCorta(x.fecha)}${x.hora ? ' · ' + x.hora.slice(0, 5) : ''}${x.fecha > hoy ? ' · próximamente (ya visible)' : ''} · ${WGE.jug.filter(j => j.infectado_dia === x.id && !j.salio_en).length} infectados · ${d.dias.find(y => y.id === x.id).caidos} eliminados</div></div>
      <button class="btn btn-borde btn-peq" data-wg-editar="${x.id}">Editar</button><button class="btn btn-peligro btn-peq" data-wg-borrar="${x.id}">${WGE.borrar === x.id ? '¿Seguro?' : 'Quitar'}</button></div>`).join('')}</div>`;
}

function pintarBusquedaWild() {
  const cont = $('#wg-resultados'); if (!cont) return;
  const n = normal($('#wg-buscar').value);
  if (!n) { cont.innerHTML = ''; return; }
  const activos = new Set(WGE.jug.filter(j => !j.salio_en).map(j => j.chaval_id));
  cont.innerHTML = E.chavales.filter(c => normal(c.nombre).includes(n)).slice(0, 6).map(c => `<div class="fila-chaval">
    <div class="avatar">${inicial(c.nombre)}</div><div class="info"><span class="nombre">${esc(c.nombre)}</span><span class="meta">${c.edad} años</span></div>
    ${activos.has(c.id) ? '<span class="resumen">Ya está</span>' : `<button class="btn btn-verde btn-peq" data-wg-inscribir="${c.id}">Inscribir</button>`}</div>`).join('') || '<p class="resumen">No hay nadie con ese nombre.</p>';
}

async function accionWild(fn, ok) {
  try { await fn(); await cargarWild(); pintarWild(true); if (ok) aviso(ok); }
  catch (e) { aviso(errorHumano(e), true); }
}

function enlazarWild() {
  const v = $('#vista-wild');
  v.addEventListener('click', ev => {
    const b = ev.target.closest('button'); if (!b) return;
    const d = b.dataset;
    const ok = r => { if (r.error) throw r.error; };
    if ('wgCurasGuardar' in d) {
      const t = ($('#wg-curas').value || '').trim();
      WGE.borradorCuras = null;
      return accionWild(() => E.sb.from('cj_wg_config').update({ curas: t || null }).eq('id', 1).then(ok), '💉 Formas de curarse guardadas');
    }
    if (d.wgTerminar || d.wgReabrir) {
      const id = Number(d.wgTerminar || d.wgReabrir), x = WGE.dias.find(y => y.id === id);
      if (!x) return;
      if (d.wgTerminar && !confirm(`¿Terminar «${x.juego}»? Todos los que lo han pasado sanos subirán de rango.`)) return;
      if (d.wgReabrir && !confirm(`¿Reabrir «${x.juego}»? Se deshace la subida de rango de ese juego.`)) return;
      vibrar(60);
      return accionWild(() => E.sb.from('cj_wg_dias').update({ cerrado_en: d.wgTerminar ? new Date().toISOString() : null }).eq('id', id).then(ok),
        d.wgTerminar ? `✅ «${x.juego}» terminado: los sanos suben de rango` : 'Juego reabierto');
    }
    if (d.wgPulsera) {
      const id = Number(d.wgPulsera);
      const j = WGE.jug.find(x => x.chaval_id === id);
      if (!j) return;
      const dar = !j.pulsera_en;
      if (!dar && !confirm('¿Desmarcar la pulsera? Quedará como pendiente.')) return;
      vibrar(dar ? 40 : 20);
      return accionWild(() => E.sb.from('cj_wg_jugadores').update({ pulsera_en: dar ? new Date().toISOString() : null }).eq('chaval_id', id).then(ok),
        dar ? `🎁 Pulsera entregada a nº ${j.num}` : 'Pulsera desmarcada');
    }
    if ('wgAvisoPublicar' in d) {
      const t = ($('#wg-aviso-txt').value || '').trim();
      if (t.length < 3) return aviso('Escribe el aviso.', true);
      if (!confirm('¿Publicar este aviso? Les saltará a todos los jugadores al abrir Mi Refugio.')) return;
      WGE.borradorAviso = null;
      return accionWild(() => E.sb.from('cj_wg_config').update({ aviso: t, aviso_id: (WGE.cfg.aviso_id || 0) + 1 }).eq('id', 1).then(ok), '📣 Aviso publicado');
    }
    if ('wgAvisoQuitar' in d) {
      if (!confirm('¿Quitar el aviso? Dejará de salirles.')) return;
      return accionWild(() => E.sb.from('cj_wg_config').update({ aviso: null }).eq('id', 1).then(ok), 'Aviso quitado');
    }
    if (d.wgInfectar) {
      const dia = Number(($('#wg-dia-elim') || {}).value);
      if (!dia) return aviso('Primero añade el juego del día.', true);
      vibrar(60);
      accionWild(() => E.sb.from('cj_wg_jugadores').update({ infectado_dia: dia, infectado_en: new Date().toISOString(), curado_en: null, cura_nota: null }).eq('chaval_id', d.wgInfectar).then(ok), '🧟 Infectado');
    } else if (d.wgCurar) {
      abrirCuraWild(Number(d.wgCurar));
    } else if (d.wgRevivir) {
      accionWild(() => E.sb.from('cj_wg_jugadores').update({ eliminado_dia: null, eliminado_en: null, infectado_dia: null, infectado_en: null }).eq('chaval_id', d.wgRevivir).then(ok), 'Vuelve a estar en juego');
    } else if (d.wgInscribir) {
      const id = Number(d.wgInscribir), ya = WGE.jug.find(j => j.chaval_id === id);
      const n = WGE.jug.reduce((m, j) => Math.max(m, j.num), 0) + 1;
      accionWild(() => (ya ? E.sb.from('cj_wg_jugadores').update({ salio_en: null }).eq('chaval_id', id) : E.sb.from('cj_wg_jugadores').insert({ chaval_id: id, num: n })).then(r => { if (r.error) throw r.error; }), 'Inscrito');
      $('#wg-buscar').value = '';
    } else if (d.wgEditar) {
      WGE.editando = Number(d.wgEditar); WGE.borrador = null; pintarWild(true); $('#wg-form-tit').scrollIntoView({ block: 'start', behavior: 'smooth' });
    } else if ('wgCancelar' in d) {
      WGE.editando = null; WGE.borrador = null; pintarWild(true);
    } else if (d.wgBorrar) {
      const id = Number(d.wgBorrar);
      if (WGE.borrar !== id) { WGE.borrar = id; return pintarWild(true); }
      WGE.borrar = null;
      accionWild(() => E.sb.from('cj_wg_dias').delete().eq('id', id).then(r => { if (r.error) throw r.error; }), 'Juego quitado');
    }
  });
  v.addEventListener('input', ev => {
    if (ev.target.id === 'wg-buscar') pintarBusquedaWild();
    if (ev.target.id === 'wg-aviso-txt') WGE.borradorAviso = ev.target.value;
    if (ev.target.id === 'wg-curas') WGE.borradorCuras = ev.target.value;
    if (ev.target.id === 'wg-puls-buscar') filtrarPulserasWild();
    if (['wg-fecha', 'wg-hora', 'wg-juego', 'wg-normas', 'wg-modo'].includes(ev.target.id)) {
      WGE.borrador = { fecha: $('#wg-fecha').value, hora: $('#wg-hora').value, juego: $('#wg-juego').value, normas: $('#wg-normas').value, modo: $('#wg-modo').value };
    }
  });
  // Al dejar de escribir, si llegó una actualización mientras tanto, se pinta
  v.addEventListener('focusout', () => setTimeout(() => { if (WGE.pendiente && !escribiendoEnWild()) pintarWild(); }, 300));
  v.addEventListener('change', ev => {
    const t = ev.target;
    if (t.id === 'wg-dia-elim') WGE.diaElim = Number(t.value);
    if (t.id === 'wg-insc') accionWild(() => E.sb.from('cj_wg_config').update({ inscripciones: t.checked }).eq('id', 1).then(r => { if (r.error) throw r.error; }), t.checked ? 'Inscripciones abiertas' : 'Inscripciones cerradas');
    if (t.id === 'wg-inicio') accionWild(() => E.sb.from('cj_wg_config').update({ inicio: t.value || null }).eq('id', 1).then(r => { if (r.error) throw r.error; }), 'Fecha de inicio guardada');
  });
  v.addEventListener('submit', ev => {
    if (ev.target.id !== 'wg-form') return;
    ev.preventDefault();
    const datos = { fecha: $('#wg-fecha').value, hora: $('#wg-hora').value || null, juego: $('#wg-juego').value.trim(), normas: $('#wg-normas').value.trim(), modo: $('#wg-modo').value, roles: $('#wg-modo').value === 'roles' };
    if (!datos.fecha || !datos.juego) return aviso('Pon el día y el nombre del juego.', true);
    const id = WGE.editando;
    accionWild(async () => {
      const r = id ? await E.sb.from('cj_wg_dias').update(datos).eq('id', id) : await E.sb.from('cj_wg_dias').insert(datos);
      if (r.error) throw r.error;
      WGE.editando = null; WGE.borrador = null;
    }, id ? 'Juego guardado' : 'Juego añadido · ya lo pueden leer');
  });
}


/* ---------- Mini menú de cada jugador: curas usadas y las que le quedan ---------- */
function opcionesCura() { return String((WGE.cfg && WGE.cfg.curas) || '').split('\n').map(x => x.trim()).filter(Boolean); }
function usadasDe(id) { return (WGE.curasUsadas || []).filter(u => u.chaval_id === id); }

function abrirCuraWild(id) {
  const j = WGE.jug.find(x => x.chaval_id === id);
  if (!j) return;
  const nombre = (chaval(id) || {}).nombre || '¿?';
  const infectado = !!j.infectado_en && !j.eliminado_en;
  const usadas = usadasDe(id);
  const usada = op => usadas.find(u => u.opcion === op);
  const ops = opcionesCura();
  const otras = usadas.filter(u => !ops.includes(u.opcion));      // curas de una lista anterior
  const quedan = ops.filter(op => !usada(op)).length;
  const coste = infectado ? WG.costeCura({ dias: WGE.dias.map(x => ({ ...x, cerrado: !!x.cerrado_en })), hoy: hoyISO() }, j.infectado_dia) : 0;
  const estado = j.eliminado_en ? '💀 Muerto' : infectado ? '🧟 Infectado' : '🟩 Sano';
  abrirModal(`nº ${j.num} · ${nombre}`, `
    <div class="wg-menu-estado"><b>${estado}</b><span>Le quedan <b>${quedan}</b> de ${ops.length} curas</span></div>
    ${infectado ? `<div class="wg-menu-coste">Curarse ahora cuesta <b>${coste} cura${coste > 1 ? 's' : ''}</b>${coste > 1 ? ' (ha pasado juegos infectado)' : ''}. ${coste > 1 ? 'Marca las que ha hecho.' : 'Marca la que ha hecho.'}</div>` : ''}
    <div class="lista wg-menu-curas">${ops.map(op => {
      const u = usada(op);
      return u
        ? `<div class="wg-menu-cura usada"><span class="t">✅ ${esc(op)}</span><small>Usada · ${fechaCorta(String(u.en || new Date().toISOString()).slice(0, 10))}${u.dia_id ? ' · ' + esc((WGE.dias.find(x => x.id === u.dia_id) || {}).juego || '') : ''}</small>
            <button type="button" class="mini" data-cura-quitar="${u.id}" aria-label="Deshacer: marcarla como no usada">↩️</button></div>`
        : `<div class="wg-menu-cura"><span class="t">${esc(op)}</span>${infectado
            ? `<label class="wg-cura-check"><input type="checkbox" data-cura-sel="${esc(op)}"> La ha hecho</label>`
            : '<small>Disponible</small>'}</div>`;
    }).join('')}${otras.map(u => `<div class="wg-menu-cura usada"><span class="t">✅ ${esc(u.opcion)}</span><small>Usada · ${fechaCorta(String(u.en || new Date().toISOString()).slice(0, 10))}</small></div>`).join('')}</div>
    ${infectado && quedan < coste ? `<p class="alerta alerta-duplicado">Necesita ${coste} curas y le quedan ${quedan}. Si aun así decidís curarlo, usad «Curar de otra forma».</p>` : ''}
    ${infectado && quedan >= coste ? `<button type="button" class="btn btn-verde btn-grande" id="wg-curar-ok" disabled>💉 Curar (marca ${coste})</button>` : ''}
    ${infectado ? `<details><summary class="resumen" style="cursor:pointer">Curar de otra forma</summary>
      <div class="columna" style="margin-top:8px"><input id="wg-cura-otra" maxlength="200" placeholder="¿Cómo se ha curado?">
      <button type="button" class="btn btn-borde" id="wg-cura-otra-ok">💉 Curar</button></div></details>` : ''}`);

  // ops: lista de curas gastadas (o texto libre si no se gastan)
  const curar = async (ops, gastar) => {
    cerrarModal();
    accionWild(async () => {
      if (gastar) {
        const r1 = await E.sb.from('cj_wg_curas_usadas').insert(ops.map(op => ({ chaval_id: id, opcion: op, dia_id: j.infectado_dia })));
        if (r1.error) throw r1.error;
      }
      const r2 = await E.sb.from('cj_wg_jugadores').update({ infectado_dia: null, infectado_en: null, curado_en: new Date().toISOString(), cura_nota: ops.join(' + ') })
        .eq('chaval_id', id);
      if (r2.error) throw r2.error;
    }, `💉 ${nombre} se ha curado`);
  };
  const marcadas = () => $$('[data-cura-sel]').filter(c => c.checked).map(c => c.dataset.curaSel);
  $$('[data-cura-sel]').forEach(c => c.addEventListener('change', () => {
    const n = marcadas().length, b = $('#wg-curar-ok');
    if (!b) return;
    b.disabled = n !== coste;
    b.textContent = n === coste ? `💉 Curar usando ${coste === 1 ? 'esta cura' : 'estas ' + coste + ' curas'}` : `💉 Curar (marca ${coste}; llevas ${n})`;
  }));
  $('#wg-curar-ok')?.addEventListener('click', () => { const m = marcadas(); if (m.length === coste) curar(m, true); });
  $('#wg-cura-otra-ok')?.addEventListener('click', () => {
    const t = $('#wg-cura-otra').value.trim();
    if (!t) return aviso('Escribe cómo se ha curado', true);
    curar([t], false);
  });
  $$('[data-cura-quitar]').forEach(b => b.addEventListener('click', async () => {
    if (!confirm('¿Marcar esta cura como NO usada? (no cambia si está sano o infectado)')) return;
    const r = await E.sb.from('cj_wg_curas_usadas').delete().eq('id', Number(b.dataset.curaQuitar));
    if (r.error) return aviso(errorHumano(r.error), true);
    await cargarWild(); pintarWild(true); abrirCuraWild(id);
  }));
}


/* ---------- Aviso a los jugadores (con confirmación de lectura) ---------- */
function pendientesAvisoWild() {
  if (!WGE.cfg || !WGE.cfg.aviso) return [];
  return WGE.jug.filter(j => !j.salio_en && !WGE.vistos.has(j.chaval_id)).sort((a, b) => a.num - b.num);
}

function htmlAvisoWild() {
  const activos = WGE.jug.filter(j => !j.salio_en).length;
  const pend = pendientesAvisoWild();
  const texto = WGE.borradorAviso != null ? WGE.borradorAviso : (WGE.cfg.aviso || '');
  return `<h2 class="seccion">📣 Aviso a los jugadores</h2>
    <div class="tarjeta form wg-control">
      ${WGE.cfg.aviso ? `<div class="wg-aviso-estado ${pend.length ? '' : 'todos'}">
          <b class="mono">${activos - pend.length} / ${activos}</b> lo han leído
          ${pend.length ? `<details><summary>Faltan ${pend.length}: díselo en persona</summary>
            <ol class="wg-inscritos">${pend.map(j => `<li><span class="mono">nº ${j.num}</span> ${esc((chaval(j.chaval_id) || {}).nombre || '¿?')}</li>`).join('')}</ol></details>` : ' · ✅ ¡Todos!'}
        </div>` : `<p class="resumen">${WGE.avisoViejo ? `El último aviso era del ${esc(WG.larga(WGE.avisoViejo))} y ya no les sale: cada aviso dura solo el día en que lo publicas.` : 'Ahora no hay ningún aviso publicado.'}</p>`}
      <label>Texto del aviso<textarea id="wg-aviso-txt" rows="4" maxlength="600" placeholder="Ej.: Mañana a las 19:00 empieza el primer juego">${esc(texto)}</textarea></label>
      <p class="resumen">Al publicarlo, a cada jugador le salta a pantalla completa en Mi Refugio hasta que pulsa «¡Entendido!». Si cambias el texto y lo publicas, les vuelve a saltar a todos. Se quita solo a medianoche.</p>
      <div class="fila-botones">
        ${WGE.cfg.aviso ? '<button type="button" class="btn btn-borde" data-wg-aviso-quitar>Quitar aviso</button>' : ''}
        <button type="button" class="btn btn-verde" data-wg-aviso-publicar>${WGE.cfg.aviso ? 'Publicar de nuevo' : 'Publicar aviso'}</button>
      </div>
    </div>`;
}

// En la puerta: si entra un jugador que aún no ha leído el aviso, se avisa al equipo
// (app.js se carga después, así que se engancha cuando ya está todo cargado)
document.addEventListener('DOMContentLoaded', function () {
  if (typeof registrarEntrada !== 'function') return;
  const original = registrarEntrada;
  registrarEntrada = async function (id) {
    await original(id);
    try {
      if (!WGE.cfg || !WGE.cfg.activo || !WGE.cfg.aviso) return;
      const j = WGE.jug.find(x => x.chaval_id === id && !x.salio_en);
      if (j && !WGE.vistos.has(id)) {
        const n = (chaval(id) || {}).nombre || '';
        setTimeout(() => aviso(`📣 ${n} (Superviviente nº ${j.num}) no ha leído el aviso del Wild Game. Cuéntaselo.`), 1800);
      }
    } catch (e) { /* nada */ }
  };
});


/* ---------- Pulseras (solo el equipo): a quién se le ha dado ---------- */
function htmlPulserasWild() {
  const js = WGE.jug.filter(j => !j.salio_en).sort((a, b) => a.num - b.num);
  if (!js.length) return '';
  const dadas = js.filter(j => j.pulsera_en).length;
  const q = WGE.buscaPulsera || '';
  return `<h2 class="seccion">🎁 Pulseras</h2>
    <div class="tarjeta wg-control wg-pulseras">
      <div class="wg-puls-cuenta"><b class="mono">${dadas} / ${js.length}</b> entregadas${dadas === js.length ? ' · ✅ ¡Todas!' : ''}</div>
      <input type="search" id="wg-puls-buscar" placeholder="Busca por nombre o número…" autocomplete="off" value="${esc(q)}" aria-label="Buscar superviviente">
      <p class="resumen">Toca a quien se la das. Si te equivocas, vuelve a tocar para desmarcar.</p>
      <div class="wg-puls-lista">${js.map(j => {
        const n = (chaval(j.chaval_id) || {}).nombre || '¿?';
        return `<button type="button" class="wg-puls ${j.pulsera_en ? 'dada' : ''}" data-wg-pulsera="${j.chaval_id}" data-busca="${esc(normal(n + ' ' + j.num))}"
          aria-pressed="${!!j.pulsera_en}" aria-label="Superviviente nº ${j.num}, ${esc(n)}: ${j.pulsera_en ? 'pulsera entregada' : 'sin pulsera'}">
          <span class="mono">nº ${j.num}</span><span class="nm">${esc(n)}</span><span class="ok">${j.pulsera_en ? '🎁' : ''}</span></button>`;
      }).join('')}</div>
    </div>`;
}
function filtrarPulserasWild() {
  const inp = $('#wg-puls-buscar');
  if (!inp) return;
  WGE.buscaPulsera = inp.value;
  const q = normal(inp.value);
  $$('.wg-puls').forEach(b => { b.style.display = !q || b.dataset.busca.includes(q) ? '' : 'none'; });
}
// Tras repintar, se mantiene el filtro escrito
document.addEventListener('DOMContentLoaded', () => {
  const v = $('#vista-wild');
  if (v) new MutationObserver(() => { if (WGE.buscaPulsera) filtrarPulserasWild(); }).observe(v, { childList: true });
});


/* ---------- Terminar el juego: quien lo pasó sano sube de rango ---------- */
function htmlTerminarWild() {
  const hoy = hoyISO();
  // El juego de hoy o, si no hay, el último ya jugado
  const x = WGE.dias.filter(y => y.fecha <= hoy).slice(-1)[0];
  if (!x) return '';
  const inf = WGE.jug.filter(j => !j.salio_en && j.infectado_dia === x.id && j.infectado_en).length;
  const vivos = WGE.jug.filter(j => !j.salio_en && !j.eliminado_en && !j.infectado_en).length;
  return x.cerrado_en
    ? `<div class="tarjeta wg-terminar hecho"><b>✅ «${esc(x.juego)}» terminado</b>
        <p>Los que lo pasaron sanos ya han subido de rango.</p>
        <button type="button" class="btn btn-borde btn-peq" data-wg-reabrir="${x.id}">Reabrir (si te has equivocado)</button></div>`
    : `<div class="tarjeta wg-terminar"><b>🎯 «${esc(x.juego)}»${x.fecha === hoy ? ' · hoy' : ''}</b>
        <p>Marca con <b>🧟 Infectar</b> a quien pierda. Cuando acabe el juego, pulsa terminar: los <b>${vivos}</b> que siguen sanos subirán de rango.${inf ? ` Infectados en este juego: <b>${inf}</b>.` : ''}</p>
        <button type="button" class="btn btn-verde btn-grande" data-wg-terminar="${x.id}">✅ Terminar el juego</button></div>`;
}


/* =========================================================
   Partida con roles secretos (El Refugio): zombis vs supervivientes
   1) Abrir partida  2) Escanear el QR de quien juega  3) Iniciar: se reparten
   los roles al azar (hasta 5 → 1 zombi, hasta 10 → 2, más → 3). Cada jugador
   ve el suyo en Mi Refugio. El equipo hace de narrador.
   ========================================================= */
async function cargarPartidaWild() {
  WGE.partida = null; WGE.partidaJug = [];
  const hoy = WGE.dias.find(x => x.fecha === hoyISO());
  if (!hoy) return;
  const p = await E.sb.from('cj_wg_partidas').select('*').eq('dia_id', hoy.id).order('id', { ascending: false }).limit(1);
  if (p.error || !p.data.length) return;
  WGE.partida = p.data[0];
  const j = await E.sb.from('cj_wg_partida_jugadores').select('*').eq('partida_id', WGE.partida.id).order('unido_en');
  if (!j.error) WGE.partidaJug = j.data;
  WGE.infecciones = [];
  if (modoDia(hoy) === 'infeccion') {
    const i = await E.sb.from('cj_wg_infecciones').select('*').eq('partida_id', WGE.partida.id).order('id');
    if (!i.error) WGE.infecciones = i.data;
  }
}
const modoDia = d => (d && (d.modo || (d.roles ? 'roles' : 'lista'))) || 'lista';
const zombisPara = n => n <= 5 ? 1 : n <= 10 ? 2 : 3;
function jugadorWG(id) { return WGE.jug.find(j => j.chaval_id === id && !j.salio_en); }
function nombreWG(id) { const j = jugadorWG(id); return `nº ${j ? j.num : '?'} ${(chaval(id) || {}).nombre || '¿?'}`; }

function htmlPartidaWild() {
  const hoy = WGE.dias.find(x => x.fecha === hoyISO());
  if (!hoy) return '';
  const p = WGE.partida, js = WGE.partidaJug || [];
  if (modoDia(hoy) === 'lista') return htmlListaWild(hoy, p, js);
  if (modoDia(hoy) === 'infeccion') return htmlInfeccionWild(hoy, p, js);
  if (!p || p.estado === 'terminada') return `<h2 class="seccion">🃏 Partida con roles</h2>
    <div class="tarjeta wg-partida">
      <p>Para juegos como <b>${esc(hoy.juego)}</b>: escaneas el QR de quien juega y la app reparte en secreto <b>zombis</b>, <b>supervivientes</b>, una <b>💉 sanadora</b> y un <b>⚔️ ejecutor</b>. Tú haces de narrador.</p>
      ${p ? `<p class="resumen">La última partida terminó (${js.length} jugadores).</p>` : ''}
      <button type="button" class="btn btn-verde btn-grande" data-wg-partida-abrir>🃏 ${p ? 'Nueva partida' : 'Abrir partida'}</button>
    </div>`;
  const n = js.length;
  if (p.estado === 'abierta') return `<h2 class="seccion">🃏 Partida · ${esc(hoy.juego)}</h2>
    <div class="tarjeta wg-partida">
      <div class="wg-partida-cuenta"><b class="mono">${n}</b> jugador${n === 1 ? '' : 'es'} · habrá <b class="mono">${n ? zombisPara(n) : 0}</b> zombi${n && zombisPara(n) > 1 ? 's' : ''}</div>
      <button type="button" class="btn btn-verde btn-grande" data-wg-partida-escanear>📷 Escanear QR de los jugadores</button>
      <div class="wg-partida-lista">${js.map(x => `<span class="wg-chip">${esc(nombreWG(x.chaval_id))}<button type="button" class="mini" data-wg-partida-quitar="${x.chaval_id}" aria-label="Sacar de la partida">✕</button></span>`).join('') || '<span class="resumen">Aún no ha entrado nadie. Que enseñen su pase de Mi Refugio.</span>'}</div>
      ${htmlFaltanWild(js)}
      <details><summary class="resumen" style="cursor:pointer">Añadir a mano (sin QR)</summary>
        <select id="wg-partida-mano" style="margin-top:8px"><option value="">Elige un jugador…</option>${WGE.jug.filter(j => !j.salio_en && !j.eliminado_en && !js.some(x => x.chaval_id === j.chaval_id)).sort((a, b) => a.num - b.num)
          .map(j => `<option value="${j.chaval_id}">${esc(nombreWG(j.chaval_id))}</option>`).join('')}</select></details>
      <button type="button" class="btn btn-llama btn-grande" data-wg-partida-iniciar ${n < 2 ? 'disabled' : ''}>▶ Iniciar partida y repartir roles</button>
      <button type="button" class="btn-enlace" data-wg-partida-cancelar>Cancelar partida</button>
    </div>`;
  // En juego: vista del narrador
  const zs = js.filter(x => x.rol === 'zombi'), ss = js.filter(x => x.rol && x.rol !== 'zombi');
  const esp = js.filter(x => x.rol === 'sanadora' || x.rol === 'ejecutor');
  const vivos = a => a.filter(x => !x.fuera).length;
  const ver = !!WGE.verRoles;
  const fila = x => `<div class="wg-narr ${x.fuera ? 'fuera' : ''} ${ver ? x.rol : ''}">
      <span class="nm">${ver ? WG.rol(x.rol).ico : '❔'} ${esc(nombreWG(x.chaval_id))}${ver && esp.includes(x) ? ` <small class="wg-narr-rol">${WG.rol(x.rol).nombre}</small>` : ''}</span>
      <button type="button" class="btn ${x.fuera ? 'btn-borde' : 'btn-peligro'} btn-peq" data-wg-partida-fuera="${x.chaval_id}">${x.fuera ? 'Vuelve' : 'Fuera'}</button></div>`;
  return `<h2 class="seccion">🃏 Partida en juego · ${esc(hoy.juego)}</h2>
    <div class="tarjeta wg-partida en-juego">
      <div class="wg-partida-cuenta">${n} jugadores · ${ver ? `🧟 <b>${vivos(zs)}</b>/${zs.length} zombis · 🛡️ <b>${vivos(ss)}</b>/${ss.length} supervivientes${esp.length ? ` (${esp.map(x => WG.rol(x.rol).ico + ' ' + WG.rol(x.rol).nombre.toLowerCase()).join(', ')})` : ''}` : `<b>${zs.length}</b> zombis en juego`}</div>
      <button type="button" class="btn ${ver ? 'btn-borde' : 'btn-llama'} btn-grande" data-wg-partida-ver>${ver ? '🙈 Ocultar roles' : '👁️ Ver todos los roles (solo narrador)'}</button>
      <div class="lista">${js.slice().sort((a, b) => (jugadorWG(a.chaval_id) || {}).num - (jugadorWG(b.chaval_id) || {}).num).map(fila).join('')}</div>
      <details class="wg-tarde" ${WGE.abrirTarde ? 'open' : ''}><summary>➕ Añadir a alguien que se ha quedado fuera</summary>
        <div class="columna" style="margin-top:8px">
          <select id="wg-tarde-quien"><option value="">Elige un jugador…</option>${WGE.jug.filter(j => !j.salio_en && !j.eliminado_en && !js.some(x => x.chaval_id === j.chaval_id)).sort((a, b) => a.num - b.num)
            .map(j => `<option value="${j.chaval_id}">${esc(nombreWG(j.chaval_id))}</option>`).join('')}</select>
          <div class="fila-botones">
            <button type="button" class="btn btn-borde" data-wg-tarde="superviviente">🛡️ Superviviente</button>
            <button type="button" class="btn btn-zombi" data-wg-tarde="zombi">🧟 Zombi</button>
          </div>
          <div class="fila-botones">
            <button type="button" class="btn btn-borde" data-wg-tarde="sanadora">💉 Sanadora</button>
            <button type="button" class="btn btn-borde" data-wg-tarde="ejecutor">⚔️ Ejecutor</button>
          </div>
          <button type="button" class="btn btn-verde" data-wg-tarde="azar">🎲 Rol al azar</button>
          <small class="resumen">Verá su rol en Mi Refugio al momento.</small>
        </div>
      </details>
      <p class="resumen">Cada jugador ya ve su rol en Mi Refugio. Marca «Fuera» a quien caiga en la partida. Al acabar, infecta en el Wild Game a quien haya perdido.</p>
      <div class="fila-botones">
        <button type="button" class="btn btn-borde" data-wg-partida-repartir>🔀 Repartir otra vez</button>
        <button type="button" class="btn btn-peligro" data-wg-partida-terminar>⏹ Terminar partida</button>
      </div>
    </div>`;
}

/* ---------- Infección secreta: un infectado oculto infecta desde su móvil;
   la víctima cae salvo que adivine quién fue (entonces cae el infectado) ---------- */
function htmlInfeccionWild(hoy, p, js) {
  const n = js.length;
  const chips = arr => arr.map(x => `<span class="wg-chip">${esc(nombreWG(x.chaval_id))}${p && p.estado === 'abierta' ? `<button type="button" class="mini" data-wg-partida-quitar="${x.chaval_id}" aria-label="Sacar de la partida">✕</button>` : ''}</span>`).join('');
  const manual = `<details><summary class="resumen" style="cursor:pointer">Añadir a mano (sin QR)</summary>
        <select id="wg-partida-mano" style="margin-top:8px"><option value="">Elige un jugador…</option>${WGE.jug.filter(j => !j.salio_en && !j.eliminado_en && !js.some(x => x.chaval_id === j.chaval_id)).sort((a, b) => a.num - b.num)
          .map(j => `<option value="${j.chaval_id}">${esc(nombreWG(j.chaval_id))}</option>`).join('')}</select></details>`;
  if (!p) return `<h2 class="seccion">☣ Infección secreta</h2>
    <div class="tarjeta wg-partida">
      <p>Escanea el QR de quien juega a <b>${esc(hoy.juego)}</b>. Al empezar, la app elige en secreto a 1 infectado, que infectará a los demás desde su móvil.</p>
      <button type="button" class="btn btn-verde btn-grande" data-wg-partida-abrir>☣ Abrir partida</button>
    </div>`;
  if (p.estado === 'abierta') return `<h2 class="seccion">☣ Infección secreta · ${esc(hoy.juego)}</h2>
    <div class="tarjeta wg-partida">
      <div class="wg-partida-cuenta"><b class="mono">${n}</b> jugador${n === 1 ? '' : 'es'} · habrá <b>1</b> infectado oculto</div>
      <button type="button" class="btn btn-verde btn-grande" data-wg-partida-escanear>📷 Escanear QR de los jugadores</button>
      <div class="wg-partida-lista">${chips(js) || '<span class="resumen">Aún no ha entrado nadie. Que enseñen su QR de Mi Refugio.</span>'}</div>
      ${htmlFaltanWild(js)}
      ${manual}
      <button type="button" class="btn btn-llama btn-grande" data-wg-partida-iniciar ${n < 3 ? 'disabled' : ''}>▶ Empezar y elegir al infectado</button>
      ${n < 3 ? '<p class="resumen">Hacen falta al menos 3 jugadores.</p>' : ''}
      <button type="button" class="btn-enlace" data-wg-partida-cancelar>Cancelar partida</button>
    </div>`;
  const ver = !!WGE.verRoles, infs = WGE.infecciones || [];
  const portadores = js.filter(x => x.rol === 'portador'), vivo = portadores.find(x => !x.fuera);
  const vivos = js.filter(x => !x.fuera).length;
  // (entre rondas: no hay infectado hasta que el narrador pulse «Siguiente ronda»)
  const pend = infs.find(i => !i.resuelto);
  const nm = id => esc(nombreWG(id));
  const quien = id => ver ? nm(id) : '<span class="wg-oculto">❔ oculto</span>';
  const resueltas = infs.filter(i => i.resuelto).length;
  const log = infs.slice().reverse().map(i => !i.resuelto
    ? `<div class="wg-inf-log pend">⏳ ${quien(i.de)} ha infectado a <b>${nm(i.a)}</b> · está adivinando…
        <div class="fila-botones"><button type="button" class="btn btn-verde btn-peq" data-wg-inf-resolver="${i.id}" data-acierto="1">✅ Acertó</button>
        <button type="button" class="btn btn-peligro btn-peq" data-wg-inf-resolver="${i.id}" data-acierto="0">❌ Falló</button></div>
        <small>Solo si su móvil falla: lo normal es que lo elija él en Mi Refugio.</small></div>`
    : i.acierto ? `<div class="wg-inf-log bien">🎯 <b>${nm(i.a)}</b> adivinó que era ${nm(i.de)}: cae ${nm(i.de)}</div>`
      : `<div class="wg-inf-log mal">💀 ${nm(i.de)} infectó a <b>${nm(i.a)}</b>, que falló${i.adivina ? ` (dijo ${nm(i.adivina)})` : ''}: cae ${nm(i.a)}</div>`).join('');
  const fin = p.estado === 'terminada';
  return `<h2 class="seccion">☣ ${fin ? 'Partida terminada' : 'Partida en juego'} · ${esc(hoy.juego)}</h2>
    <div class="tarjeta wg-partida en-juego wg-inf">
      ${fin ? `<div class="wg-inf-fin gana-sup">🏆 ¡${(() => { const u = js.find(x => !x.fuera); return u ? nm(u.chaval_id) + ' es el último superviviente' : 'Partida terminada'; })()}!
          <small>${resueltas} ronda${resueltas === 1 ? '' : 's'}</small></div>`
        : `<div class="wg-partida-cuenta">${!vivo && !pend ? '⏸ <b>Entre rondas</b>' : `☣ <b>Ronda ${resueltas + 1}</b>`} · 🛡️ <b class="mono">${vivos}</b> superviviente${vivos === 1 ? '' : 's'} en pie${pend ? ' · ⏳ alguien está adivinando' : ''}</div>`}
      ${!fin && !vivo && !pend ? `<div class="wg-inf-entre">⏸ Ronda ${resueltas} terminada. Cuando quieras, empieza la siguiente: la app elegirá en secreto al nuevo infectado.</div>
        <button type="button" class="btn btn-llama btn-grande" data-wg-inf-siguiente>▶ Siguiente ronda (ronda ${resueltas + 1})</button>` : ''}
      ${fin || (!vivo && !pend) ? '' : `<button type="button" class="btn ${ver ? 'btn-borde' : 'btn-llama'} btn-grande" data-wg-partida-ver>${ver ? '🙈 Ocultar' : '👁️ Ver quién es el infectado (solo narrador)'}</button>
        ${ver ? `<div class="wg-inf-portador">☣ Infectado de esta ronda: <b>${vivo ? nm(vivo.chaval_id) : '—'}</b></div>` : ''}`}
      ${log ? `<div class="wg-inf-logs">${log}</div>` : (fin ? '' : '<p class="resumen">Aún no ha infectado a nadie. Cuando lo haga, a la víctima le saltará en el móvil para que adivine quién fue. Al resolverse, tú das paso a la siguiente ronda.</p>')}
      <div class="wg-partida-lista">${js.slice().sort((a, b) => (jugadorWG(a.chaval_id) || {}).num - (jugadorWG(b.chaval_id) || {}).num)
        .map(x => `<span class="wg-chip ${x.fuera ? 'fuera' : ''}">${x.fuera ? '💀 ' : ''}${nm(x.chaval_id)}</span>`).join('')}</div>
      <div class="fila-botones">
        <button type="button" class="btn btn-borde" data-wg-partida-repartir>🔀 Empezar de cero</button>
        ${fin ? '' : '<button type="button" class="btn btn-peligro" data-wg-partida-terminar>⏹ Terminar partida</button>'}
      </div>
      ${fin ? '<button type="button" class="btn-enlace" data-wg-partida-abrir>Abrir otra partida nueva</button>' : ''}
    </div>`;
}
document.addEventListener('click', (ev) => {
  const r = ev.target.closest('[data-wg-inf-resolver]'), nv = ev.target.closest('[data-wg-inf-nuevo]');
  if (ev.target.closest('[data-wg-inf-siguiente]')) {
    WGE.verRoles = false;
    vibrar(40);
    return accionWild(async () => { const x = await E.sb.rpc('cj_inf_siguiente_ronda', { p_partida: WGE.partida.id }); if (x.error) throw x.error; if (x.data && !x.data.ok) throw new Error(x.data.motivo === 'pendiente' ? 'Alguien está adivinando todavía' : 'No se puede empezar otra ronda'); }, '☣ Nueva ronda: hay un nuevo infectado secreto');
  }
  if (r) {
    const bien = r.dataset.acierto === '1';
    if (!confirm(bien ? '¿Marcar que ACERTÓ? El infectado queda eliminado.' : '¿Marcar que FALLÓ? Queda eliminado.')) return;
    return accionWild(async () => { const x = await E.sb.rpc('cj_inf_resolver', { p_inf: Number(r.dataset.wgInfResolver), p_acierto: bien }); if (x.error) throw x.error; }, bien ? '🎯 Acertó: el infectado cae' : '💀 Falló: queda eliminado');
  }
  if (nv) {
    if (!confirm('¿Elegir en secreto otro infectado entre los que siguen en pie y continuar?')) return;
    WGE.verRoles = false;
    return accionWild(async () => { const x = await E.sb.rpc('cj_inf_nuevo_portador', { p_partida: WGE.partida.id }); if (x.error) throw x.error; if (x.data && !x.data.ok) throw new Error('Quedan muy pocos jugadores'); }, '☣ Hay un nuevo infectado. ¡Seguimos!');
  }
});

// Quién falta: jugadores vivos del Wild Game que aún no han pasado su QR
function htmlFaltanWild(js) {
  const dentro = new Set(js.map(x => x.chaval_id));
  const vivos = WGE.jug.filter(j => !j.salio_en && !j.eliminado_en);
  const faltan = vivos.filter(j => !dentro.has(j.chaval_id)).sort((a, b) => a.num - b.num);
  const vienen = vivos.length - faltan.length;
  if (!vivos.length) return '';
  return `<div class="wg-faltan">
      <div class="wg-faltan-cab"><span>✅ Han venido <b class="mono">${vienen}</b></span><span>❌ Faltan <b class="mono">${faltan.length}</b></span><span class="resumen">de ${vivos.length} vivos</span></div>
      ${faltan.length ? `<div class="wg-partida-lista">${faltan.map(j => `<span class="wg-chip falta">${esc(nombreWG(j.chaval_id))}</span>`).join('')}</div>` : '<p class="resumen">¡Están todos los que siguen vivos! 🔥</p>'}
    </div>`;
}

// Juego sin roles: solo pasar lista de quién juega hoy (escaneando su QR)
function htmlListaWild(hoy, p, js) {
  const n = js.length;
  const chips = js.slice().sort((a, b) => (jugadorWG(a.chaval_id) || {}).num - (jugadorWG(b.chaval_id) || {}).num)
    .map(x => `<span class="wg-chip">${esc(nombreWG(x.chaval_id))}${p && p.estado === 'abierta' ? `<button type="button" class="mini" data-wg-partida-quitar="${x.chaval_id}" aria-label="Quitar de la lista">✕</button>` : ''}</span>`).join('');
  if (!p) return `<h2 class="seccion">📋 Quién juega hoy</h2>
    <div class="tarjeta wg-partida">
      <p>Escanea el QR de Mi Refugio de cada jugador para saber quién juega a <b>${esc(hoy.juego)}</b>.</p>
      <button type="button" class="btn btn-verde btn-grande" data-wg-partida-abrir>📋 Empezar a pasar lista</button>
    </div>`;
  return `<h2 class="seccion">📋 Quién juega hoy · ${esc(hoy.juego)}</h2>
    <div class="tarjeta wg-partida">
      <div class="wg-partida-cuenta"><b class="mono">${n}</b> jugador${n === 1 ? '' : 'es'} en la lista</div>
      ${p.estado === 'abierta' ? `<button type="button" class="btn btn-verde btn-grande" data-wg-partida-escanear>📷 Escanear QR de los jugadores</button>` : ''}
      <div class="wg-partida-lista">${chips || '<span class="resumen">Aún no hay nadie. Que enseñen su QR de Mi Refugio.</span>'}</div>
      ${htmlFaltanWild(js)}
      ${p.estado === 'abierta' ? `<details><summary class="resumen" style="cursor:pointer">Añadir a mano (sin QR)</summary>
        <select id="wg-partida-mano" style="margin-top:8px"><option value="">Elige un jugador…</option>${WGE.jug.filter(j => !j.salio_en && !j.eliminado_en && !js.some(x => x.chaval_id === j.chaval_id)).sort((a, b) => a.num - b.num)
          .map(j => `<option value="${j.chaval_id}">${esc(nombreWG(j.chaval_id))}</option>`).join('')}</select></details>
      <button type="button" class="btn btn-borde" data-wg-lista-cerrar>✅ Cerrar la lista</button>` : '<p class="resumen">Lista cerrada.</p><button type="button" class="btn btn-borde" data-wg-lista-reabrir>Reabrir la lista</button>'}
    </div>`;
}
document.addEventListener('click', (ev) => {
  const reabrir = !!ev.target.closest('[data-wg-lista-reabrir]');
  if (!reabrir && !ev.target.closest('[data-wg-lista-cerrar]')) return;
  if (reabrir) return accionWild(() => E.sb.from('cj_wg_partidas').update({ estado: 'abierta' }).eq('id', WGE.partida.id).then(r => { if (r.error) throw r.error; }), 'Lista abierta otra vez');
  accionWild(() => E.sb.from('cj_wg_partidas').update({ estado: 'terminada' }).eq('id', WGE.partida.id).then(r => { if (r.error) throw r.error; }), 'Lista cerrada');
});

async function unirPartidaWild(c) {
  const p = WGE.partida;
  if (!p || p.estado !== 'abierta') return { ok: false, html: '<div class="esc-item mal">La lista no está abierta.</div>' };
  const j = jugadorWG(c.id);
  if (!j) return { ok: false, html: `<div class="esc-item mal">❌ <b>${esc(c.nombre)}</b> no está en el Wild Game.</div>` };
  if (j.eliminado_en) return { ok: false, html: `<div class="esc-item mal">💀 <b>${esc(c.nombre)}</b> está muerto: no puede jugar.</div>` };
  if (c.suspendido_en) return { ok: false, html: `<div class="esc-item mal">⛔ <b>${esc(c.nombre)}</b> tiene la participación suspendida.</div>` };
  if (WGE.partidaJug.some(x => x.chaval_id === c.id)) return { ok: true, html: `<div class="esc-item">↩️ <b>${esc(nombreWG(c.id))}</b> ya estaba dentro</div>` };
  const r = await E.sb.from('cj_wg_partida_jugadores').insert({ partida_id: p.id, chaval_id: c.id });
  if (r.error && r.error.code !== '23505') return { ok: false, html: `<div class="esc-item mal">${esc(errorHumano(r.error))}</div>` };
  WGE.partidaJug.push({ partida_id: p.id, chaval_id: c.id, rol: null, fuera: false });
  pintarWild(true);
  const n = WGE.partidaJug.length;
  return { ok: true, html: `<div class="esc-item ok">✅ <b>${esc(nombreWG(c.id))}</b>${j.infectado_en ? ' · 🧟 infectado' : ''} entra en la partida</div>`,
           estado: `Apunta al siguiente · <b class="mono">${n}</b> jugadores${modoDia(WGE.dias.find(x => x.id === p.dia_id)) === 'roles' ? ` · ${zombisPara(n)} zombi${zombisPara(n) > 1 ? 's' : ''}` : ''}` };
}

document.addEventListener('click', async (ev) => {
  const b = ev.target.closest('[data-wg-partida-abrir],[data-wg-partida-escanear],[data-wg-partida-quitar],[data-wg-partida-iniciar],[data-wg-partida-cancelar],[data-wg-partida-ver],[data-wg-partida-fuera],[data-wg-partida-repartir],[data-wg-partida-terminar]');
  if (!b) return;
  const d = b.dataset, ok = r => { if (r.error) throw r.error; };
  const hoy = WGE.dias.find(x => x.fecha === hoyISO());
  if ('wgPartidaAbrir' in d) {
    return accionWild(() => E.sb.from('cj_wg_partidas').insert({ dia_id: hoy.id }).then(ok), modoDia(hoy) === 'lista' ? '📋 Lista abierta: escanea a los jugadores' : '🃏 Partida abierta: escanea a los jugadores');
  }
  if ('wgPartidaEscanear' in d) {
    return abrirEscaner({ titulo: '📷 Entrar en la partida', alLeer: unirPartidaWild });
  }
  if (d.wgPartidaQuitar) {
    return accionWild(() => E.sb.from('cj_wg_partida_jugadores').delete().eq('partida_id', WGE.partida.id).eq('chaval_id', Number(d.wgPartidaQuitar)).then(ok), 'Fuera de la partida');
  }
  if ('wgPartidaIniciar' in d || 'wgPartidaRepartir' in d) {
    const n = WGE.partidaJug.length;
    const inf = modoDia(hoy) === 'infeccion';
    if (inf && n < 3) return aviso('Hacen falta al menos 3 jugadores', true);
    const txt = inf ? ('wgPartidaRepartir' in d ? '¿Empezar de cero? Se elegirá otro infectado y todos vuelven a la partida.' : `¿Empezar con ${n} jugadores? La app elegirá en secreto a 1 infectado y lo cambiará en cada ronda.`)
      : 'wgPartidaRepartir' in d ? `¿Repartir los roles otra vez? Cambiarán para todos.` : `¿Iniciar con ${n} jugadores? Habrá ${zombisPara(n)} zombi${zombisPara(n) > 1 ? 's' : ''}${n - zombisPara(n) >= 2 ? ', una sanadora' : ''}${n - zombisPara(n) >= 3 ? ' y un ejecutor' : ''}, y cada uno verá su rol en Mi Refugio.`;
    if (!confirm(txt)) return;
    WGE.verRoles = false;
    return accionWild(async () => { const r = await E.sb.rpc('cj_wg_iniciar_partida', { p_partida: WGE.partida.id }); ok(r); if (r.data && !r.data.ok) throw new Error('Hacen falta al menos 2 jugadores'); },
      inf ? '☣ Infectado elegido en secreto. ¡Que empiece el juego!' : '🃏 Roles repartidos. ¡Que empiece el juego!');
  }
  if ('wgPartidaCancelar' in d) {
    if (!confirm('¿Cancelar la partida? Se borra la lista de jugadores.')) return;
    return accionWild(() => E.sb.from('cj_wg_partidas').delete().eq('id', WGE.partida.id).then(ok), 'Partida cancelada');
  }
  if ('wgPartidaVer' in d) { WGE.verRoles = !WGE.verRoles; return pintarWild(true); }
  if (d.wgPartidaFuera) {
    const id = Number(d.wgPartidaFuera), x = WGE.partidaJug.find(y => y.chaval_id === id);
    return accionWild(() => E.sb.from('cj_wg_partida_jugadores').update({ fuera: !x.fuera }).eq('partida_id', WGE.partida.id).eq('chaval_id', id).then(ok));
  }
  if ('wgPartidaTerminar' in d) {
    if (!confirm('¿Terminar la partida? Los jugadores verán qué era cada uno.')) return;
    return accionWild(() => E.sb.from('cj_wg_partidas').update({ estado: 'terminada' }).eq('id', WGE.partida.id).then(ok), 'Partida terminada');
  }
});
// «Añadir a mano»
document.addEventListener('change', async (ev) => {
  if (ev.target.id !== 'wg-partida-mano' || !ev.target.value) return;
  const c = chaval(Number(ev.target.value));
  const r = await unirPartidaWild(c);
  aviso(r.ok ? `✅ ${nombreWG(c.id)} entra en la partida` : 'No se ha podido añadir', !r.ok);
});


// Añadir a alguien con la partida ya empezada, eligiendo su rol
document.addEventListener('click', async (ev) => {
  const b = ev.target.closest('[data-wg-tarde]');
  if (!b) return;
  const id = Number(($('#wg-tarde-quien') || {}).value);
  if (!id) return aviso('Elige primero quién entra', true);
  let rol = b.dataset.wgTarde;
  if (rol === 'azar') {
    const js = WGE.partidaJug, n = js.length + 1, z = js.filter(x => x.rol === 'zombi').length;
    rol = z < zombisPara(n) && Math.random() < 0.5 ? 'zombi' : 'superviviente';
  }
  WGE.abrirTarde = false;
  vibrar(40);
  accionWild(async () => {
    const r = await E.sb.from('cj_wg_partida_jugadores').insert({ partida_id: WGE.partida.id, chaval_id: id, rol });
    if (r.error) throw r.error;
  }, `➕ ${nombreWG(id)} entra en la partida${b.dataset.wgTarde === 'azar' ? '' : ' como ' + WG.rol(rol).ico + ' ' + WG.rol(rol).nombre.toLowerCase()}`);
});
