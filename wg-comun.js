'use strict';
/* =========================================================
   Wild Game · piezas comunes (Mi Refugio y app del equipo)
   Datos normalizados:
   { hoy, inicio, intro, inscripciones,
     dias: [{ id, fecha, juego, normas, caidos }],           (ordenados por fecha)
     jugadores: [{ num, nombre, yo, eliminado, en, juego, fecha, id,
                   infectado, inf_en, inf_juego, inf_fecha, vence, curado, cura }] }
   Estados: en juego → 🧟 infectado (cayó en un juego) → 💉 curado (lo decide el equipo)
   o 💀 eliminado automáticamente al llegar el día del siguiente juego (vence).
   ========================================================= */
const WG = (() => {
  const e = t => String(t ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const num = n => '#' + String(n).padStart(3, '0');
  const sup = n => 'Superviviente nº ' + n;
  const f12 = iso => new Date(iso + 'T12:00');
  const larga = iso => f12(iso).toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long' });
  const corta = iso => f12(iso).toLocaleDateString('es-ES', { day: 'numeric', month: 'short' }).replace('.', '');
  const SANGRE = '<svg class="wg-sangre" viewBox="0 0 120 60" aria-hidden="true"><path d="M8 30c10-6 22-4 34-8 10-3 18-12 30-10 12 2 22 10 38 8-12 6-22 4-34 10-10 5-16 12-30 12S22 34 8 30z"/><circle cx="96" cy="14" r="4"/><circle cx="20" cy="46" r="3"/><circle cx="62" cy="52" r="2.5"/><path d="M58 40c1 6 0 10-2 14-2-4-3-8-2-14z"/><path d="M84 38c1 4 0 7-1.5 9-1.5-2-2-5-1-9z"/></svg>';

  // Venas negras para los infectados
  const VENAS = '<svg class="wg-venas" viewBox="0 0 120 90" preserveAspectRatio="none" aria-hidden="true"><g fill="none" stroke-linecap="round">'
    + '<path d="M-2 18c14 2 20 10 30 9s14-10 24-8" stroke-width="2.2"/><path d="M28 27c2 8-3 14-1 22" stroke-width="1.4"/><path d="M52 19c6-6 4-14 10-18" stroke-width="1.2"/>'
    + '<path d="M122 70c-12-3-18 4-28 1s-12-12-22-10" stroke-width="2.2"/><path d="M94 71c-1 8 4 12 2 20" stroke-width="1.4"/><path d="M72 61c-7 3-9-4-16-1" stroke-width="1.1"/>'
    + '<path d="M104 -2c-2 10 6 14 3 24s-10 10-9 18" stroke-width="1.6"/><path d="M8 92c4-10-4-16 2-26" stroke-width="1.5"/></g></svg>';

  function cuentas(d) {
    const caidos = d.jugadores.filter(j => j.eliminado);
    const infectados = d.jugadores.filter(j => !j.eliminado && j.infectado);
    const vivos = d.jugadores.filter(j => !j.eliminado && !j.infectado);
    const ganador = vivos.length === 1 && !infectados.length && caidos.length > 0 ? vivos[0] : null;
    return { vivos, infectados, caidos, ganador };
  }
  function inicio(d) {
    if (!d.inicio || d.inicio < d.hoy) return null;
    const n = Math.round((f12(d.inicio) - f12(d.hoy)) / 864e5);
    return { txt: 'Empieza el ' + larga(d.inicio), falta: n === 0 ? '¡Empieza hoy!' : n === 1 ? '¡Empieza mañana!' : `Faltan ${n} días` };
  }
  // Cabecera con cifras. «estado» es el HTML de la zona de inscripción.
  function cabecera(d, estado = '') {
    const { vivos, infectados, caidos, ganador } = cuentas(d), ini = inicio(d);
    return `<div class="wg-hero">
      <div class="wg-logo">Wild Game</div>
      <div class="wg-intro">${e(d.intro)}</div>
      ${d.aviso && d.aviso.texto ? `<div class="wg-aviso">📣 ${e(d.aviso.texto)}</div>` : ''}
      ${ini ? `<div class="wg-inicio"><b>${e(ini.txt)}</b><span>${ini.falta}</span></div>` : ''}
      <div class="wg-cifras"><div><b class="mono">${d.jugadores.length}</b><span>inscritos</span></div><div><b class="mono">${vivos.length}</b><span>sanos</span></div><div class="zombi"><b class="mono">${infectados.length}</b><span>infectados</span></div><div class="rojo"><b class="mono">${caidos.length}</b><span>eliminados</span></div></div>
      ${ganador ? `<div class="wg-ganador">🏆 ${e(sup(ganador.num))} · ${e(ganador.nombre)} es el último superviviente</div>` : ''}
      ${estado ? `<div class="wg-estado">${estado}</div>` : ''}
    </div>`;
  }
  // Normas generales del Wild Game (siempre visibles)
  function comoFunciona(abierto = false) {
    return `<details class="tarjeta wg-como"${abierto ? ' open' : ''}><summary>📜 Cómo funciona el Wild Game</summary>
      <ol>
        <li><b>Cada día de juego hay una prueba distinta.</b> Lee abajo sus instrucciones para llegar preparado.</li>
        <li><b>Si pierdes, no quedas eliminado al momento:</b> te conviertes en <b>🧟 infectado</b>.</li>
        <li><b>Tienes hasta el siguiente juego para curarte 💉.</b> El equipo te dirá qué puedes hacer y decide quién se cura.</li>
        <li><b>Si llega el día del siguiente juego y sigues infectado, quedas 💀 eliminado.</b></li>
        <li><b>Gana el último superviviente.</b> 🏆</li>
      </ol>
    </details>`;
  }
  const tarjetaJuego = (x, etiqueta) => `<div class="tarjeta wg-juego">${etiqueta ? `<div class="wg-etq">${e(etiqueta)}</div>` : ''}
    <div class="wg-fecha">${e(larga(x.fecha))}</div><div class="wg-nombre-juego">${e(x.juego)}</div>
    <div class="wg-normas">${e(x.normas) || '<span class="resumen">Las instrucciones se publicarán pronto.</span>'}</div></div>`;
  // Normas generales, juego de hoy (o el próximo), próximos juegos y anteriores. Todo visible desde que se añade.
  function juegos(d) {
    const ini = inicio(d);
    const pasados = d.dias.filter(x => x.fecha < d.hoy);
    const deHoy = d.dias.filter(x => x.fecha === d.hoy);
    const futuros = d.dias.filter(x => x.fecha > d.hoy);
    let h = comoFunciona(!pasados.length && !deHoy.length);
    if (deHoy.length) {
      h += `<h2 class="seccion">Juego de hoy</h2>${deHoy.map(x => tarjetaJuego(x)).join('')}`;
    } else if (futuros.length) {
      h += `<h2 class="seccion">Próximo juego</h2>${tarjetaJuego(futuros[0], '📖 Léelo con tiempo')}`;
    } else if (!pasados.length) {
      h += `<div class="tarjeta"><p class="resumen">${ini ? e(ini.txt) + '. Pronto publicaremos el primer juego. ¡Atento!' : 'Pronto publicaremos el primer juego. ¡Atento!'}</p></div>`;
    }
    const resto = deHoy.length ? futuros : futuros.slice(1);
    if (resto.length) h += `<h2 class="seccion">Próximos juegos</h2><div class="lista">${resto.map(x =>
      `<details class="tarjeta wg-ant"><summary><span>${e(x.juego)}</span><small>${e(corta(x.fecha))}</small></summary><div class="wg-normas">${e(x.normas) || '<span class="resumen">Instrucciones pronto.</span>'}</div></details>`).join('')}</div>`;
    if (pasados.length) h += `<h2 class="seccion">Juegos anteriores</h2><div class="lista">${pasados.slice().reverse().map(x =>
      `<details class="tarjeta wg-ant"><summary><span>${e(x.juego)}</span><small>${e(corta(x.fecha))} · ${x.caidos} eliminado${x.caidos === 1 ? '' : 's'}</small></summary><div class="wg-normas">${e(x.normas)}</div></details>`).join('')}</div>`;
    return h;
  }
  // Rejilla de jugadores. «botones(j)» añade controles (solo el equipo).
  // Tarjeta de un jugador según su estado
  function tarjeta(j, ganador, botones) {
    const clase = j.eliminado ? ' fuera' : j.infectado ? ' inf' : j.curado ? ' curado' : '';
    let pie = '';
    if (j.eliminado) pie = `<span class="cayo">💀 ${j.juego ? e(j.juego) + ' · ' + e(corta(j.fecha)) : 'Eliminado'}</span>`;
    else if (j.infectado) pie = `<span class="info-inf">🧟 Infectado${j.inf_juego ? ' · ' + e(j.inf_juego) : ''}</span><span class="plazo">${j.vence ? 'Se cura antes del ' + e(corta(j.vence)) : 'Se cura antes del próximo juego'}</span>`;
    else if (j.curado) pie = `<span class="info-cura">💉 Curado${j.cura ? ' · ' + e(j.cura) : ''}</span>`;
    return `<div class="wg-j${clase}${j.yo ? ' yo' : ''}${ganador === j ? ' gana' : ''}">
      ${j.eliminado ? SANGRE : j.infectado ? VENAS : ''}<span class="sup">Superviviente</span><span class="n mono">nº ${j.num}</span><span class="nm">${e(j.nombre)}${j.yo ? ' (tú)' : ''}</span>
      ${pie}${botones(j)}</div>`;
  }
  // Rejilla de jugadores: primero infectados (para verlos bien), luego sanos y al final eliminados.
  // «botones(j)» añade controles (solo el equipo).
  function rejilla(d, botones = () => '') {
    const { vivos, infectados, caidos, ganador } = cuentas(d);
    const porNum = (a, b) => a.num - b.num;
    const orden = infectados.slice().sort(porNum).concat(vivos.slice().sort(porNum), caidos.slice().sort((a, b) => String(b.en).localeCompare(String(a.en))));
    return `<h2 class="seccion">Jugadores <span class="mono">(${d.jugadores.length})</span></h2>
      <div class="wg-leyenda"><span>🟩 En juego</span><span>🧟 Infectado</span><span>💉 Curado</span><span>💀 Eliminado</span></div>
      <div class="wg-rejilla">${orden.map(j => tarjeta(j, ganador, botones)).join('')
        || '<p class="resumen">Todavía no se ha inscrito nadie.</p>'}</div>`;
  }
  return { num, sup, larga, corta, cuentas, cabecera, juegos, rejilla, esc: e };
})();
