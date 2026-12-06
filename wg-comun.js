'use strict';
/* =========================================================
   Wild Game · piezas comunes (Mi Refugio y app del equipo)
   Datos normalizados:
   { hoy, inicio, intro, aviso,
     dias: [{ id, fecha, juego, normas, cerrado }],          (ordenados por fecha)
     eventos: [{ num, tipo: infectado|curado|muerto, dia, nota }],
     jugadores: [{ num, nombre, yo, eliminado, elim_dia, en, juego, fecha, id,
                   infectado, inf_dia, inf_juego, inf_fecha, vence, curado, cura }] }
   Estados: 🟩 sano → 🧟 infectado (pierde un juego) → 💉 vuelve a sano si el equipo lo cura,
   o 💀 muerto al llegar el día del siguiente juego sin curarse.
   Rangos: cada juego terminado que pasa sano, sube un rango.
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

  // Rangos: empiezan como Superviviente y suben uno por cada juego terminado que pasan sanos
  const RANGOS = ['Superviviente', 'Superviviente experimentado', 'Saqueador', 'Guardián del Refugio', 'Leyenda de la Zona Cero'];
  const rango = n => RANGOS[Math.min(n || 0, RANGOS.length - 1)];

  // Cuántos juegos terminados ha pasado sano cada jugador, y qué pasó en cada juego
  function calcular(d) {
    const evs = d.eventos || [];
    const fecha = id => (d.dias.find(x => x.id === id) || {}).fecha || '';
    const tiene = (num, tipo, dia) => evs.some(v => v.num === num && v.tipo === tipo && v.dia === dia);
    // ¿Arrastra una infección sin curar de un juego anterior a «dia»? Entonces ya no juega ese día.
    const muertoAntes = (num, dia) => evs.some(v => v.num === num && v.tipo === 'infectado' && fecha(v.dia) < fecha(dia) && !tiene(num, 'curado', v.dia));
    const pasa = (num, x) => x.cerrado && !tiene(num, 'infectado', x.id) && !muertoAntes(num, x.id);
    const pasados = new Map(d.jugadores.map(j => [j.num, d.dias.filter(x => pasa(j.num, x)).length]));
    const historial = d.dias.filter(x => x.fecha <= d.hoy || x.cerrado).map(x => {
      const de = tipo => evs.filter(v => v.tipo === tipo && v.dia === x.id).map(v => v.num);
      const inf = [...new Set(de('infectado'))], cur = [...new Set(de('curado'))];
      const muertos = d.jugadores.filter(j => j.eliminado && j.elim_dia === x.id).map(j => j.num);
      const pasan = x.cerrado ? d.jugadores.filter(j => pasa(j.num, x)).length : null;
      return { ...x, inf, cur, muertos, pasan, enJuego: inf.filter(n => !cur.includes(n) && !muertos.includes(n)) };
    }).reverse();
    return { pasados, historial };
  }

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
      ${ini && d.inicio !== d.hoy ? `<div class="wg-inicio"><b>${e(ini.txt)}</b><span>${ini.falta}</span></div>` : ''}
      ${(() => { const x = d.dias.find(y => y.fecha === d.hoy && y.empieza && !y.cerrado) || d.dias.find(y => y.fecha > d.hoy && y.empieza);
        return x ? `<div class="wg-cuenta-cab"><small>${e(x.juego)}</small>${cuenta(x)}</div>` : ''; })()}
      <div class="wg-cifras"><div><b class="mono">${d.jugadores.length}</b><span>jugadores</span></div><div class="sano"><b class="mono">${vivos.length}</b><span>sanos</span></div><div class="zombi"><b class="mono">${infectados.length}</b><span>infectados</span></div><div class="rojo"><b class="mono">${caidos.length}</b><span>muertos</span></div></div>
      ${ganador ? `<div class="wg-ganador">🏆 ${e(sup(ganador.num))} · ${e(ganador.nombre)} es el último superviviente</div>` : ''}
      ${estado ? `<div class="wg-estado">${estado}</div>` : ''}
    </div>`;
  }
  // Formas de curarse (las escribe el equipo, una por línea)
  const IG = 'https://www.instagram.com/thewildside_es/';
  // Cuántas curas cuesta curarse: 1 antes del siguiente juego, +1 por cada juego jugado estando infectado (máx. 3)
  function costeCura(d, infDia) {
    const inf = d.dias.find(x => x.id === infDia);
    if (!inf) return 1;
    const jugados = d.dias.filter(x => x.fecha > inf.fecha && (x.cerrado || x.fecha < d.hoy)).length;
    return Math.min(1 + jugados, 3);
  }
  // «usadas»: curas que ya gastó el jugador (cada una sirve una sola vez); «coste»: cuántas necesita ahora
  function curas(d, usadas = [], coste = 1) {
    const ls = String(d.curas || '').split('\n').map(x => x.trim()).filter(Boolean);
    if (!ls.length) return '';
    const quedan = ls.filter(x => !usadas.includes(x));
    if (quedan.length < coste) return `<div class="wg-curas"><b>💉 Curarte ahora cuesta ${coste} curas y te quedan ${quedan.length}.</b><small>Habla con el equipo en recepción.</small></div>`;
    return `<div class="wg-curas"><b>💉 Curarte ahora te cuesta ${coste === 1 ? '1 cura' : coste + ' curas'} (te quedan ${quedan.length}). Haz ${coste === 1 ? 'UNA' : coste} de estas:</b>
      ${coste < 3 ? `<small class="wg-sube">⚠️ Cuando termine el próximo juego, curarte costará ${coste + 1} curas.</small>` : '<small class="wg-sube">⚠️ Última oportunidad: si termina el próximo juego sin curarte, mueres.</small>'}<ol>${ls.map(x => usadas.includes(x)
      ? `<li class="gastada">${e(x)} <small>· ya la usaste</small></li>` : `<li>${e(x)}</li>`).join('')}</ol>
      <a class="btn btn-grande wg-ig" href="${IG}" target="_blank" rel="noopener">📲 Abrir Instagram de The Wild Side</a>
      <small>Cuando lo hagas, enséñaselo al equipo en recepción y te curan.</small></div>`;
  }
  // Normas generales del Wild Game (siempre visibles)
  function comoFunciona(abierto = false, d = {}) {
    return `<details class="tarjeta wg-como"${abierto ? ' open' : ''}><summary>📜 Cómo funciona el Wild Game</summary>
      <ol>
        <li><b>Cada día de juego hay una prueba distinta.</b> Lee abajo sus instrucciones para llegar preparado.</li>
        <li><b>Si pierdes, no quedas eliminado al momento:</b> te conviertes en <b>🧟 infectado</b>.</li>
        <li><b>Puedes seguir infectado, pero curarte cada vez cuesta más 💉:</b> 1 cura hasta que termine el siguiente juego, luego 2 curas hasta que termine el otro, y luego 3. Cada cura sirve una sola vez. ${d.curas ? 'Curas: ' + String(d.curas).split('\n').map(x => x.trim()).filter(Boolean).map(e).join(' · ') + '.' : ''} El equipo decide quién se cura.</li>
        <li><b>Si termina el 3.er juego después del que te infectaste y sigues infectado, mueres 💀.</b></li>
        <li><b>Cada juego que pasas sano subes de rango:</b> ${RANGOS.map(e).join(' → ')}.</li>
        <li><b>Gana el último superviviente.</b> 🏆</li>
      </ol>
    </details>`;
  }
  // Cuenta atrás: un <span data-hasta> que se actualiza solo cada segundo
  const cuenta = x => x.empieza && !x.cerrado ? `<span class="wg-cuenta" data-hasta="${e(x.empieza)}">${e(restante(x.empieza))}</span>` : '';
  function restante(iso) {
    const s = Math.floor((new Date(iso) - Date.now()) / 1000);
    if (s <= 0) return '🔥 ¡Ya ha empezado!';
    const d = Math.floor(s / 86400), h = Math.floor(s % 86400 / 3600), m = Math.floor(s % 3600 / 60), ss = s % 60;
    const dd = n => String(n).padStart(2, '0');
    return '⏳ Empieza en ' + (d ? `${d} d ${h} h` : `${h ? h + ':' + dd(m) : m}:${dd(ss)}`) + (d || h ? '' : ' min');
  }
  if (!window.__wgCuenta) {
    window.__wgCuenta = setInterval(() => {
      document.querySelectorAll('[data-hasta]').forEach(el => { el.textContent = restante(el.dataset.hasta); });
    }, 1000);
  }
  const tarjetaJuego = (x, etiqueta) => `<div class="tarjeta wg-juego">${etiqueta ? `<div class="wg-etq">${e(etiqueta)}</div>` : ''}
    <div class="wg-fecha">${e(larga(x.fecha))}${x.hora ? ' · ' + e(x.hora) + ' h' : ''}</div><div class="wg-nombre-juego">${e(x.juego)}</div>${cuenta(x)}
    <div class="wg-normas">${e(x.normas) || '<span class="resumen">Las instrucciones se publicarán pronto.</span>'}</div></div>`;
  // Normas (plegadas), el juego de hoy y el próximo
  function juegos(d) {
    const ini = inicio(d);
    const deHoy = d.dias.filter(x => x.fecha === d.hoy);
    const sig = d.dias.filter(x => x.fecha > d.hoy)[0];
    let h = comoFunciona(false, d);
    if (deHoy.length) h += `<h2 class="seccion">🎯 Juego de hoy</h2>${deHoy.map(x => tarjetaJuego(x, x.cerrado ? '✅ Terminado' : '')).join('')}`;
    if (sig) h += `<h2 class="seccion">⏭️ Próximo juego</h2>${tarjetaJuego(sig, '📖 Léelo con tiempo')}`;
    if (!deHoy.length && !sig) h += `<div class="tarjeta"><p class="resumen">${ini ? e(ini.txt) + '. ' : ''}Pronto publicaremos el próximo juego. ¡Atento!</p></div>`;
    return h;
  }
  // Historial: qué causó cada juego
  function historial(d) {
    const { historial: hs } = calcular(d);
    if (!hs.length) return '';
    const porNum = new Map(d.jugadores.map(j => [j.num, j]));
    const lista = nums => nums.map(n => { const j = porNum.get(n); return `<span class="wg-chip${j && j.yo ? ' yo' : ''}">nº ${n}${j ? ' ' + e(j.nombre) : ''}</span>`; }).join('');
    return `<h2 class="seccion">📜 Historial de juegos</h2><div class="lista">${hs.map(x => `<div class="tarjeta wg-hist">
      <div class="wg-hist-cab"><b>${e(x.juego)}</b><small>${e(corta(x.fecha))}${x.cerrado ? ' · terminado' : x.fecha === d.hoy ? ' · en juego' : ''}</small></div>
      ${x.inf.length ? `<div class="wg-hist-f inf"><span>🧟 Infectó a</span><div>${lista(x.inf)}</div></div>` : ''}
      ${x.cur.length ? `<div class="wg-hist-f cur"><span>💉 Se curaron</span><div>${lista(x.cur)}</div></div>` : ''}
      ${x.muertos.length ? `<div class="wg-hist-f muerto"><span>💀 Mató a</span><div>${lista(x.muertos)}</div></div>` : ''}
      ${x.enJuego.length && !x.muertos.length ? `<div class="wg-hist-f nota">⏳ Tienen hasta el próximo juego para curarse.</div>` : ''}
      ${x.pasan != null ? `<div class="wg-hist-f pasa">✅ <b>${x.pasan}</b> pasaron sanos y subieron de rango</div>`
        : (!x.inf.length ? '<div class="wg-hist-f nota">Aún no hay resultados.</div>' : '')}
    </div>`).join('')}</div>`;
  }
  // Rejilla de jugadores. «botones(j)» añade controles (solo el equipo).
  // Tarjeta de un jugador según su estado
  // Línea de constantes vitales: latido normal, irregular o plana
  const ECG = {
    sano: 'M0 10 H22 L25 10 L28 3 L31 17 L34 10 H60 L63 10 L66 3 L69 17 L72 10 H100',
    inf: 'M0 10 H12 L14 6 L16 15 L18 9 H30 L32 3 L34 17 L35 7 L38 12 H52 L54 8 L56 13 H66 L68 2 L71 18 L73 10 H84 L86 7 L88 13 H100',
    fuera: 'M0 10 H100',
  };
  const ecg = k => `<svg class="wg-ecg" viewBox="0 0 100 20" preserveAspectRatio="none" aria-hidden="true"><path d="${ECG[k]}"/><path class="pulso" d="${ECG[k]}"/></svg>`;
  function tarjeta(j, ganador, botones, pasados) {
    const est = j.eliminado ? 'fuera' : j.infectado ? 'inf' : 'sano';
    const n = pasados.get(j.num) || 0;
    const etiqueta = j.eliminado ? 'Caído' : j.infectado ? 'Infectado' : rango(n);
    const icono = j.eliminado ? '<span class="wg-j-ico">💀</span>' : j.infectado ? '<span class="wg-j-ico bio">☣</span>' : insignia(n);
    let pie = '';
    if (j.eliminado) pie = `<span class="cayo">${j.juego ? e(j.juego) + ' · ' + e(corta(j.fecha)) : 'Muerto'}</span>`;
    else if (j.infectado) pie = `<span class="plazo">⏳ ${j.vence ? 'Muere tras el juego del ' + e(corta(j.vence)) : 'Aún puede curarse'}</span>`;
    else if (j.curado) pie = `<span class="info-cura">💉 Curado${j.cura ? ' · ' + e(j.cura) : ''}</span>`;
    return `<div class="wg-j ${est}${j.curado && !j.infectado && !j.eliminado ? ' curado' : ''}${j.yo ? ' yo' : ''}${ganador === j ? ' gana' : ''}">
      ${j.eliminado ? SANGRE : j.infectado ? VENAS : ''}${j.yo ? '<span class="wg-tu">TÚ</span>' : ''}
      <div class="wg-j-cab">${icono}<span class="n mono">${j.num}</span></div>
      <span class="nm">${e(j.nombre)}</span>
      ${j.eliminado ? '<span class="wg-sello-caido">CAÍDO</span>' : `<span class="sup">${e(etiqueta)}</span>`}
      ${ecg(est)}
      ${pie}${botones(j)}</div>`;
  }
  // Rejilla de jugadores: primero infectados (para verlos bien), luego sanos y al final eliminados.
  // «botones(j)» añade controles (solo el equipo).
  function rejilla(d, botones = () => '') {
    const { vivos, infectados, caidos, ganador } = cuentas(d);
    const porNum = (a, b) => a.num - b.num;
    const orden = infectados.slice().sort(porNum).concat(vivos.slice().sort(porNum), caidos.slice().sort((a, b) => String(b.en).localeCompare(String(a.en))));
    const { pasados } = calcular(d);
    return `<h2 class="seccion">Jugadores <span class="mono">(${d.jugadores.length})</span></h2>
      <div class="wg-leyenda"><span class="l-sano">● Sano</span><span class="l-inf">☣ Infectado</span><span class="l-fuera">💀 Caído</span></div>
      <div class="wg-rejilla">${orden.map(j => tarjeta(j, ganador, botones, pasados)).join('')
        || '<p class="resumen">Todavía no se ha inscrito nadie.</p>'}</div>`;
  }
  // Roles de El Refugio (partida con roles secretos)
  const ROLES = {
    zombi:         { ico: '🧟', nombre: 'Zombi',         tit: '🧟 ZOMBI',         img: ['merodeador', 'propagador'], bando: 'zombi', txt: 'Infecta a los supervivientes sin que te descubran.' },
    superviviente: { ico: '🛡️', nombre: 'Superviviente', tit: '🛡️ SUPERVIVIENTE', img: ['yaku'],  bando: 'superv', txt: 'Descubre quién es zombi antes de que os infecten a todos.' },
    sanadora:      { ico: '💉', nombre: 'Sanadora',      tit: '💉 SANADORA',      img: ['kura'],  bando: 'superv', txt: 'Eres de los supervivientes. Cada noche puedes salvar a alguien de la infección (también a ti).' },
    ejecutor:      { ico: '⚔️', nombre: 'Ejecutor',      tit: '⚔️ EJECUTOR',      img: ['syba'],  bando: 'superv', txt: 'Eres de los supervivientes. Puedes ejecutar a quien creas que es zombi… pero si fallas, cae un inocente.' },
  };
  const rol = r => ROLES[r] || ROLES.superviviente;

  // Insignia de cada rango (0..4), en SVG: escudo cada vez más imponente
  const TIER = [
    ['#b07a46', '#5b3a1c', '#e2b07a'],   // Superviviente: bronce oxidado
    ['#a9b4b8', '#4c5659', '#e8f0f2'],   // Experimentado: acero
    ['#c6a74c', '#5e4a14', '#ffe08a'],   // Saqueador: oro sucio
    ['#00c837', '#0b4a1c', '#7dffa0'],   // Guardián: verde Wild Side
    ['#f06a12', '#5a1405', '#ffcc2e'],   // Leyenda: fuego
  ];
  function insignia(n) {
    n = Math.max(0, Math.min(n || 0, 4));
    const [c, o, l] = TIER[n], id = 'ins' + n;
    const chev = k => Array.from({ length: k }, (_, i) =>
      `<path d="M30 ${70 - i * 9} l20 -9 l20 9" fill="none" stroke="${l}" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>`).join('');
    const emblema = [
      chev(1),
      chev(2),
      // Saqueador: palanca y llave cruzadas
      `<g stroke="${l}" stroke-width="5" stroke-linecap="round" fill="none"><path d="M34 34 L66 70"/><path d="M66 34 L34 70"/><path d="M30 30 q-4 6 4 8"/><circle cx="70" cy="30" r="5"/></g>`,
      // Guardián: escudo dentro de laureles
      `<g fill="none" stroke="${l}" stroke-width="4" stroke-linecap="round"><path d="M24 70 q-6 -22 8 -38"/><path d="M76 70 q6 -22 -8 -38"/><path d="M50 32 l14 6 v12 q0 14 -14 20 q-14 -6 -14 -20 v-12 z" fill="${o}"/></g>`,
      // Leyenda: símbolo radiactivo en llamas
      `<g><path d="M50 18 q10 12 4 20 q12 -4 10 -16 q14 14 6 34 h-40 q-8 -20 6 -34 q-2 12 10 16 q-6 -8 4 -20z" fill="${l}" opacity=".85"/>
        <circle cx="50" cy="56" r="17" fill="${o}"/><circle cx="50" cy="56" r="4" fill="${l}"/>
        ${[0, 120, 240].map(a => `<path d="M50 56 L${50 + 15 * Math.cos((a - 90 - 30) * Math.PI / 180)} ${56 + 15 * Math.sin((a - 90 - 30) * Math.PI / 180)} A15 15 0 0 1 ${50 + 15 * Math.cos((a - 90 + 30) * Math.PI / 180)} ${56 + 15 * Math.sin((a - 90 + 30) * Math.PI / 180)} Z" fill="${l}"/>`).join('')}</g>`,
    ][n];
    return `<svg class="insignia t${n}" viewBox="0 0 100 110" aria-hidden="true">
      <defs><linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${l}"/><stop offset=".35" stop-color="${c}"/><stop offset="1" stop-color="${o}"/></linearGradient></defs>
      <path d="M50 4 L92 18 V52 Q92 88 50 106 Q8 88 8 52 V18 Z" fill="url(#${id})" stroke="${o}" stroke-width="3"/>
      <path d="M50 13 L83 24 V52 Q83 81 50 96 Q17 81 17 52 V24 Z" fill="${o}" opacity=".55"/>
      ${emblema}
    </svg>`;
  }
  return { ecg, insignia, ROLES, rol, curas, costeCura, num, sup, larga, corta, cuentas, calcular, rango, RANGOS, cabecera, juegos, historial, rejilla, esc: e };
})();
