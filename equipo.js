/* ===== Equipo: trabajadores de The Wild Side (solo Mister los cambia) ===== */
const EQ = { lista: [] };
const soyMister = () => !!(E.usuario && E.usuario.email && E.usuario.email.toLowerCase() === 'thewildsidebusiness@gmail.com');

async function cargarEquipo() {
  const r = await E.sb.from('cj_trabajadores').select('*').order('orden').order('id');
  if (!r.error) EQ.lista = r.data;
}

function pintarEquipo() {
  const v = $('#vista-equipo');
  if (!v) return;
  const yo = soyMister();
  v.innerHTML = `
    <h2 class="seccion">👥 Equipo</h2>
    <div class="lista">${EQ.lista.length ? EQ.lista.map(t => `
      <${yo ? 'button type="button"' : 'div'} class="eq-tarjeta" ${yo ? `data-eq="${t.id}"` : ''}>
        <span class="eq-ini">${esc((t.nombre.trim()[0] || '?').toUpperCase())}</span>
        <span class="eq-info"><b>${esc(t.nombre)}</b><small>${esc(t.funcion)}</small></span>
        ${yo ? '<span class="eq-editar">✎</span>' : ''}
      </${yo ? 'button' : 'div'}>`).join('') : '<p class="resumen">Todavía no hay nadie en el equipo.</p>'}</div>
    ${yo ? '<button type="button" class="btn btn-verde btn-grande" data-eq-nuevo>＋ Añadir trabajador</button>'
         : '<p class="resumen">Solo Mister puede añadir o cambiar trabajadores.</p>'}`;
}

function formEquipo(t) {
  abrirModal(t ? 'Editar trabajador' : 'Nuevo trabajador', `
    <form id="form-eq" class="form" style="max-width:none">
      <label>Nombre o apodo<input id="eq-nombre" maxlength="40" required value="${t ? esc(t.nombre) : ''}" placeholder="Ej. Leira"></label>
      <label>Función<textarea id="eq-funcion" maxlength="200" rows="3" required placeholder="Ej. Monitora · organiza las actividades">${t ? esc(t.funcion) : ''}</textarea></label>
      <button class="btn btn-verde btn-grande" type="submit">${t ? 'Guardar' : 'Añadir'}</button>
      ${t ? '<button type="button" class="btn btn-borde" data-eq-borrar>🗑 Quitar del equipo</button>' : ''}
    </form>`);
  $('#form-eq').addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const datos = { nombre: $('#eq-nombre').value.trim(), funcion: $('#eq-funcion').value.trim() };
    if (!datos.nombre || !datos.funcion) return;
    const r = t ? await E.sb.from('cj_trabajadores').update(datos).eq('id', t.id)
                : await E.sb.from('cj_trabajadores').insert({ ...datos, orden: EQ.lista.length });
    if (r.error) return aviso(errorHumano(r.error), true);
    cerrarModal(); aviso(t ? 'Guardado' : `Añadido al equipo: ${datos.nombre}`);
    await cargarEquipo(); pintarEquipo();
  });
  const borrar = $('[data-eq-borrar]');
  if (borrar) borrar.addEventListener('click', async () => {
    if (borrar.dataset.seguro !== '1') { borrar.dataset.seguro = '1'; borrar.textContent = '¿Seguro? Pulsa otra vez'; return; }
    const r = await E.sb.from('cj_trabajadores').delete().eq('id', t.id);
    if (r.error) return aviso(errorHumano(r.error), true);
    cerrarModal(); aviso(`${t.nombre} ya no está en el equipo`);
    await cargarEquipo(); pintarEquipo();
  });
}

document.addEventListener('click', (ev) => {
  if (ev.target.closest('[data-eq-nuevo]')) return formEquipo(null);
  const b = ev.target.closest('[data-eq]');
  if (b) formEquipo(EQ.lista.find(t => t.id === Number(b.dataset.eq)));
});
