/* Búnker 7 en la app del equipo: progreso de los supervivientes y fábrica de chapas (solo Mister fabrica) */
const B7S = { fund: [], prog: [] };
async function cargarB7Staff() {
  try {
    const [f, p] = await Promise.all([
      E.sb.from('cj_b7_fundadores').select('*').order('numero'),
      E.sb.from('cj_b7_progreso').select('*')
    ]);
    B7S.fund = f.data || []; B7S.prog = p.data || [];
  } catch (e) { /* sin datos */ }
}
function tarjetaB7Staff() {
  const pend = B7S.fund.filter(f => f.chapa_estado === 'pendiente').length;
  const jugando = B7S.prog.length;
  return tarjetaStaff({ attr: 'data-b7-abrir', clase: 'wild', ico: '☢️', tit: 'Búnker 7', sub: `${jugando} superviviente${jugando === 1 ? '' : 's'} jugando · ${B7S.fund.length} de 20 fundadores`,
    chips: pend ? `<span class="wp-chip abierta">🔨 ${pend} chapa${pend === 1 ? '' : 's'} por fabricar</span>` : '<span class="wp-chip cerrada">Sin chapas pendientes</span>',
    cuenta: `<span class="st-cuenta"><b class="mono">${B7S.fund.length}</b>/20 <small>fundadores</small></span>` });
}
function abrirB7Staff(refresco = false) {
  const yo = typeof soyMister === 'function' && soyMister();
  const nom = id => ((E.chavales || []).find(c => c.id === id) || {}).nombre || '¿?';
  const est = { sin_nombre: '⏳ Sin nombre aún', pendiente: '🔨 Por fabricar', aprobada: '✅ Fabricada', rechazada: '✋ Esperando otro nombre' };
  const filas = B7S.fund.map(f => `<li class="b7s-f">
      <span class="b7s-n mono">${String(f.numero).padStart(2, '0')}</span>
      <div class="b7s-t"><b>${esc(nom(f.chaval_id))}</b>
        <small>${f.nombre_chapa ? `Chapa: <b class="mono">${esc(f.nombre_chapa)}</b> · ` : ''}${est[f.chapa_estado] || ''}${f.chapa_estado === 'rechazada' && f.chapa_motivo ? ` («${esc(f.chapa_motivo)}»)` : ''}</small>
        ${yo && f.chapa_estado === 'pendiente' ? `<div class="b7s-acc">
          <button type="button" class="btn btn-verde" data-b7-fab="${f.numero}">🔨 Fabricar</button>
          <input type="text" id="b7-mot-${f.numero}" placeholder="Motivo (opcional)" maxlength="80">
          <button type="button" class="btn btn-borde" data-b7-rech="${f.numero}">✋ Pedir otro nombre</button></div>` : ''}
      </div></li>`).join('');
  const hitos = B7S.prog.filter(p => p.t1_normal || p.t1_dificil || p.t2);
  const html = `<div id="b7s">
    <p class="resumen">${yo ? 'Cuando un fundador manda su chapa a fabricar, te sale aquí. Tú decides: la fabricas o le pides otro nombre.' : 'Solo Mister puede fabricar las chapas.'}</p>
    <h3 class="seccion">🎖️ Fundadores (${B7S.fund.length}/20)</h3>
    <ol class="b7s-lista">${filas || '<li class="resumen">Todavía nadie se ha pasado el juego entero.</li>'}</ol>
    <h3 class="seccion">🎯 Progreso</h3>
    <ul class="b7s-prog">${hitos.map(p => `<li><b>${esc(nom(p.chaval_id))}</b><span>${p.t1_normal ? '✅' : '▫️'} T1 · ${p.t1_dificil ? '✅' : '▫️'} Difícil · ${p.t2 ? '✅' : '▫️'} T2</span></li>`).join('') || '<li class="resumen">Aún nadie ha superado ninguna temporada.</li>'}</ul>
  </div>`;
  if (refresco && $('#b7s')) { $('#modal-cuerpo').innerHTML = html; return; }
  abrirModal('☢️ Búnker 7', html);
}
document.addEventListener('click', async (ev) => {
  if (ev.target.closest('[data-b7-abrir]')) { await cargarB7Staff(); return abrirB7Staff(); }
  const fab = ev.target.closest('[data-b7-fab]'), rech = ev.target.closest('[data-b7-rech]');
  if (!fab && !rech) return;
  const n = Number((fab || rech).dataset.b7Fab || (fab || rech).dataset.b7Rech);
  (fab || rech).disabled = true;
  const motivo = rech ? (($('#b7-mot-' + n) || {}).value || '').trim() : null;
  const r = await E.sb.rpc('cj_b7_chapa_revisar', { p_numero: n, p_aprobar: !!fab, p_motivo: motivo });
  if (r.error || (r.data && r.data.error)) { aviso('No se ha podido guardar'); (fab || rech).disabled = false; return; }
  aviso(fab ? '🔨 Chapa fabricada' : '✋ Le hemos pedido otro nombre');
  await cargarB7Staff(); abrirB7Staff(true);
  if (typeof pintarActividades === 'function') pintarActividades();
});
