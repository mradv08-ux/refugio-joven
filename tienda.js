'use strict';
/* =========================================================
   Tienda de merchandising (app del equipo)
   · Reservas que hacen los clientes desde Wild Pass (se paga en persona)
   · Apuntar una venta en recepción (aparece en su DNI)
   · Productos del escaparate (el stock lo lleva Mister aparte)
   ========================================================= */
const TI = { productos: [], pedidos: [] };

async function cargarTienda() {
  const [p, x] = await Promise.all([
    E.sb.from('cj_productos').select('*').order('orden').order('id'),
    E.sb.from('cj_pedidos').select('*').neq('estado', 'cancelado').order('creado', { ascending: false }).limit(300),
  ]);
  if (p.error || x.error) return;
  TI.productos = p.data; TI.pedidos = x.data;
}
const productoTI = id => TI.productos.find(p => p.id === id) || { nombre: '¿?' };
const eurosTI = n => n == null ? '—' : `${Number(n).toLocaleString('es-ES', { maximumFractionDigits: 2 })} €`;

function pintarTienda() {
  const v = $('#vista-tienda');
  if (!v) return;
  const pend = TI.pedidos.filter(x => x.estado === 'pendiente');
  const mes = hoyISO().slice(0, 7);
  const ventasMes = TI.pedidos.filter(x => x.estado === 'entregado' && (x.entregado_en || '').slice(0, 7) === mes);
  const totalMes = ventasMes.reduce((s, x) => s + Number(x.precio || 0), 0);
  // Punto en la pestaña si hay reservas sin atender
  const tab = document.querySelector('.barra .tab[data-vista="tienda"]');
  if (tab) tab.classList.toggle('con-aviso', pend.length > 0);
  v.innerHTML = `
    <h2 class="seccion">🛍️ Tienda</h2>
    <div class="stats">
      <div class="stat"><span class="mono">${pend.length}</span><small>Reservas</small></div>
      <div class="stat"><span class="mono">${ventasMes.length}</span><small>Vendidos este mes</small></div>
      <div class="stat"><span class="mono">${eurosTI(totalMes)}</span><small>Este mes</small></div>
    </div>
    <button type="button" class="btn btn-verde btn-grande" data-ti-venta>＋ Apuntar una venta</button>

    <h3 class="seccion sin-margen">🧾 Reservas pendientes</h3>
    <div class="lista">${pend.length ? pend.map(x => {
      const c = chaval(x.chaval_id) || {}, p = productoTI(x.producto_id);
      return `<div class="ti-pedido">
        ${p.img ? `<img src="${esc(p.img)}" alt="">` : '<span class="ti-ico">🛍️</span>'}
        <div class="info"><b>${esc(c.nombre || '¿?')}</b><span class="meta">${esc(p.nombre)}${x.talla ? ` · talla ${esc(x.talla)}` : ''} · ${eurosTI(x.precio)} · ${fechaCorta(x.creado.slice(0, 10))}</span></div>
        <div class="ti-botones"><button type="button" class="btn btn-verde btn-peq" data-ti-entregar="${x.id}">✅ Entregado</button>
        <button type="button" class="mini" data-ti-cancelar="${x.id}" aria-label="Cancelar reserva">✕</button></div>
      </div>`;
    }).join('') : '<p class="resumen">No hay reservas. Cuando alguien pulse «Lo quiero» en Wild Pass, saldrá aquí.</p>'}</div>

    <h3 class="seccion sin-margen">Productos del escaparate</h3>
    <div class="ti-productos">${TI.productos.map(p => `<button type="button" class="ti-prod ${p.activo ? '' : 'oculto-prod'}" data-ti-prod="${p.id}">
        ${p.img ? `<span class="ti-prod-fotos">${fotosTI(p).map(f => `<img src="${esc(f)}" alt="">`).join('')}</span>` : '<span class="ti-ico">🛍️</span>'}
        <span><b>${esc(p.nombre)}</b><small>${eurosTI(p.precio)}${p.tallas.length ? ` · ${p.tallas.join(', ')}` : ''}${p.activo ? '' : ' · 🙈 oculto'}</small></span></button>`).join('')}</div>
    <button type="button" class="btn btn-borde" data-ti-nuevo>＋ Nuevo producto</button>
    <p class="resumen">Las fotos de los productos las prepara Claude: pásale la foto y queda con el estilo de la tienda.</p>

    ${TI.pedidos.some(x => x.estado === 'entregado') ? `<details><summary class="resumen" style="cursor:pointer">Últimas ventas</summary>
      <div class="lista">${TI.pedidos.filter(x => x.estado === 'entregado').slice(0, 40).map(x => `<div class="fila-turno"><div style="flex:1"><b>${esc((chaval(x.chaval_id) || {}).nombre || '¿?')}</b>
        <div class="resumen">${esc(productoTI(x.producto_id).nombre)}${x.talla ? ` · ${esc(x.talla)}` : ''} · ${eurosTI(x.precio)} · ${x.entregado_en ? fechaCorta(x.entregado_en.slice(0, 10)) : ''}</div></div>
        <button type="button" class="mini" data-ti-cancelar="${x.id}" aria-label="Anular venta">✕</button></div>`).join('')}</div></details>` : ''}`;
}

// Todas las fotos del producto (la principal primero, sin repetir)
const fotosTI = p => [...new Set([p.img, ...(p.imgs || [])].filter(Boolean))];

/* ---------- Apuntar una venta ---------- */
function abrirVentaTI(chavalId = null) {
  const activos = TI.productos.filter(p => p.activo);
  abrirModal('＋ Apuntar una venta', `
    <form id="ti-venta" class="form" style="max-width:none">
      <label>Cliente<select id="ti-cliente" required><option value="">Elige…</option>${E.chavales.map(c => `<option value="${c.id}" ${c.id === chavalId ? 'selected' : ''}>${esc(c.nombre)}</option>`).join('')}</select></label>
      <button type="button" class="btn btn-borde" data-ti-escanear>📷 Escanear su QR</button>
      <label>Producto<select id="ti-producto" required>${activos.map(p => `<option value="${p.id}">${esc(p.nombre)} · ${eurosTI(p.precio)}</option>`).join('')}</select></label>
      <label id="ti-talla-l">Talla<select id="ti-talla"></select></label>
      <label>Precio cobrado (€)<input id="ti-precio" type="number" min="0" step="0.5" inputmode="decimal"></label>
      <button type="submit" class="btn btn-verde btn-grande">✅ Vendido</button>
      <p class="resumen">Le aparecerá en «Mi merchandising» de su Wild Pass.</p>
    </form>`);
  const ajustar = () => {
    const p = productoTI(Number($('#ti-producto').value));
    $('#ti-talla-l').classList.toggle('oculto', !p.tallas || !p.tallas.length);
    $('#ti-talla').innerHTML = (p.tallas || []).map(t => `<option>${esc(t)}</option>`).join('');
    $('#ti-precio').value = p.precio ?? '';
  };
  ajustar();
  $('#ti-producto').addEventListener('change', ajustar);
}

/* ---------- Crear / editar producto ---------- */
function abrirProductoTI(id = null) {
  const p = id ? productoTI(id) : { nombre: '', precio: '', descripcion: '', tallas: [], activo: true };
  abrirModal(id ? 'Editar producto' : 'Nuevo producto', `
    ${fotosTI(p).length ? `<div class="ti-galeria">${fotosTI(p).map(f => `<img src="${esc(f)}" alt="" class="ti-foto-grande">`).join('')}</div>
      ${fotosTI(p).length > 1 ? `<p class="resumen" style="text-align:center;margin:4px 0 0">${fotosTI(p).length} fotos · desliza para verlas</p>` : ''}` : ''}
    <form id="ti-prod-form" class="form" style="max-width:none" data-id="${id || ''}">
      <label>Nombre<input id="ti-p-nombre" required maxlength="80" value="${esc(p.nombre)}" placeholder="Sudadera TWS"></label>
      <label>Precio (€)<input id="ti-p-precio" type="number" min="0" step="0.5" inputmode="decimal" value="${p.precio ?? ''}" placeholder="Sin precio = «Consultar precio»"></label>
      <label>Tallas (separadas por comas, opcional)<input id="ti-p-tallas" value="${esc((p.tallas || []).join(', '))}" placeholder="S, M, L, XL"></label>
      <label>Descripción<textarea id="ti-p-desc" rows="3" maxlength="1000">${esc(p.descripcion || '')}</textarea></label>
      <button type="submit" class="btn btn-verde btn-grande">${id ? 'Guardar' : 'Crear producto'}</button>
      ${id ? `<div class="fila-botones">
        <button type="button" class="btn btn-borde" data-ti-ocultar="${id}">${p.activo ? '🙈 Quitar del escaparate' : '👁️ Poner en el escaparate'}</button>
        <button type="button" class="btn btn-peligro" data-ti-borrar="${id}">🗑️ Borrar</button></div>` : ''}
    </form>`);
}

/* ---------- Acciones ---------- */
async function accionTI(fn, ok) {
  try { await fn(); await cargarTienda(); pintarTienda(); if (ok) aviso(ok); }
  catch (e) { aviso(errorHumano(e), true); }
}
document.addEventListener('submit', (ev) => {
  if (ev.target.id === 'ti-venta') {
    ev.preventDefault();
    const cid = Number($('#ti-cliente').value), pid = Number($('#ti-producto').value);
    if (!cid || !pid) return aviso('Elige el cliente y el producto', true);
    const p = productoTI(pid), precio = $('#ti-precio').value;
    return accionTI(async () => {
      const r = await E.sb.from('cj_pedidos').insert({ producto_id: pid, chaval_id: cid, talla: p.tallas.length ? $('#ti-talla').value : null,
        precio: precio === '' ? null : Number(precio), estado: 'entregado', entregado_en: new Date().toISOString(), por: 'equipo' });
      if (r.error) throw r.error;
      cerrarModal();
    }, `✅ Venta apuntada: ${(chaval(cid) || {}).nombre}`);
  }
  if (ev.target.id === 'ti-prod-form') {
    ev.preventDefault();
    const id = Number(ev.target.dataset.id) || null;
    const precio = $('#ti-p-precio').value;
    const datos = { nombre: $('#ti-p-nombre').value.trim(), precio: precio === '' ? null : Number(precio), descripcion: $('#ti-p-desc').value.trim(),
      tallas: $('#ti-p-tallas').value.split(',').map(t => t.trim().toUpperCase()).filter(Boolean) };
    if (!datos.nombre) return aviso('Ponle un nombre', true);
    return accionTI(async () => {
      const r = id ? await E.sb.from('cj_productos').update(datos).eq('id', id) : await E.sb.from('cj_productos').insert({ ...datos, orden: TI.productos.length + 1 });
      if (r.error) throw r.error;
      cerrarModal();
    }, id ? 'Producto guardado' : '🛍️ Producto creado');
  }
});
document.addEventListener('click', (ev) => {
  const b = ev.target.closest('[data-ti-venta],[data-ti-entregar],[data-ti-cancelar],[data-ti-prod],[data-ti-nuevo],[data-ti-ocultar],[data-ti-borrar],[data-ti-escanear]');
  if (!b) return;
  const d = b.dataset;
  if ('tiVenta' in d) return abrirVentaTI();
  if ('tiNuevo' in d) return abrirProductoTI();
  if (d.tiProd) return abrirProductoTI(Number(d.tiProd));
  if ('tiEscanear' in d) {
    return abrirEscaner({
      titulo: '📷 ¿Quién compra?',
      alLeer: async (c) => { setTimeout(() => abrirVentaTI(c.id), 400); return { ok: true, html: `<div class="esc-item ok">🛍️ ${esc(c.nombre)}</div>` }; },
    });
  }
  if (d.tiEntregar) {
    const x = TI.pedidos.find(y => y.id === Number(d.tiEntregar));
    if (!confirm(`¿Entregado y pagado: ${productoTI(x.producto_id).nombre} a ${(chaval(x.chaval_id) || {}).nombre}?`)) return;
    return accionTI(async () => { const r = await E.sb.from('cj_pedidos').update({ estado: 'entregado', entregado_en: new Date().toISOString() }).eq('id', x.id); if (r.error) throw r.error; }, '✅ Entregado: ya le sale en su DNI');
  }
  if (d.tiCancelar) {
    if (!confirm('¿Cancelar esta reserva o venta?')) return;
    return accionTI(async () => { const r = await E.sb.from('cj_pedidos').update({ estado: 'cancelado' }).eq('id', Number(d.tiCancelar)); if (r.error) throw r.error; }, 'Cancelado');
  }
  if (d.tiOcultar) {
    const p = productoTI(Number(d.tiOcultar));
    return accionTI(async () => { const r = await E.sb.from('cj_productos').update({ activo: !p.activo }).eq('id', p.id); if (r.error) throw r.error; cerrarModal(); }, p.activo ? '🙈 Quitado del escaparate' : '👁️ Ya se ve en la tienda');
  }
  if (d.tiBorrar) {
    const p = productoTI(Number(d.tiBorrar));
    if (!confirm(`¿Borrar «${p.nombre}»? También se borran sus reservas y ventas. Si solo quieres que no se vea, usa «Quitar del escaparate».`)) return;
    return accionTI(async () => { const r = await E.sb.from('cj_productos').delete().eq('id', p.id); if (r.error) throw r.error; cerrarModal(); }, 'Producto borrado');
  }
});
