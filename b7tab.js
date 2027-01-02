/* Búnker 7 dentro de Wild Pass: pestaña, partida en la nube, camino a Fundador, fundadores y chapa */
let b7 = null;          // { t1_normal, t1_dificil, t2, fundador, fundadores, plazas_libres }
const B7_KEYS = k => k.startsWith('tws-bunker-') || k.startsWith('b7-');
const B7_LOCAL = new Set(['b7-dev']);

function b7rpc(fn, body) {
  return fetch(`${CFG.supabaseUrl}/rest/v1/rpc/${fn}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', apikey: CFG.supabaseKey, Authorization: `Bearer ${CFG.supabaseKey}` },
    body: JSON.stringify(body)
  }).then(r => (r.ok ? r.json() : null)).catch(() => null);
}
async function pedirB7(c) {
  const r = await b7rpc('cj_b7_portal', { p_codigo: c });
  if (r && datos) datos.fundador = r.fundador || null;
  return r;
}

/* ---------- Estado de la partida guardada en este móvil ---------- */
function b7Leer(k) { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch (e) { return null; } }
function b7Estado() {
  const run = b7Leer('tws-bunker-run-v5'), s2 = b7Leer('b7-s2-save');
  if (s2 && s2.node != null) return { txt: `Temporada 2 · Tramo ${Math.min(10, (s2.node | 0) + 1)} de 10`, sigue: true, gente: (s2.hs || []).filter(h => h.alive).map(h => h.id === 'nat' ? 'natasha' : h.id) };
  if (run && run.day) return { txt: `Temporada 1 · Día ${run.day} de 30 · ${run.mode === 'dificil' ? 'Difícil' : 'Normal'}`, sigue: true, gente: (run.chars || []).filter(c => c.alive).map(c => c.id) };
  return { txt: 'Temporada 1 · El búnker · 30 días', sigue: false, gente: ['yaku', 'syba', 'kura'] };
}

/* ---------- Pestaña ---------- */
function pintarB7() {
  const v = $('#mv-b7'); if (!v) return;
  const e = b7Estado(), p = b7 || {};
  const fmt = iso => { try { return new Date(iso).toLocaleDateString('es-ES', { day: 'numeric', month: 'numeric' }); } catch (x) { return ''; } };
  const paso = (hecho, abierto, ic, tit, sub) => `<li class="${hecho ? 'hecho' : abierto ? '' : 'bloq'}"><span class="ic">${hecho ? '✅' : ic}</span><div><b>${tit}</b><small>${sub}</small></div></li>`;
  const n = p.fundadores || 0;
  v.innerHTML = `
    <div class="b7-hero">
      <img class="b7-logo" src="b7/ilus/wall_logo.webp" alt="">
      <div class="b7-tit">BÚNKER 7</div>
      <div class="b7-sub">${esc(e.txt)}</div>
      <div class="b7-grupo">${e.gente.filter(g => ['yaku', 'syba', 'kura', 'natasha'].includes(g)).map(g => `<img src="b7/av/${g}.webp" alt="">`).join('')}</div>
      <button type="button" class="b7-jugar" data-b7-jugar>${e.sigue ? '▶ CONTINUAR PARTIDA' : '▶ EMPEZAR A JUGAR'}<small>Tu partida se guarda sola en tu DNI</small></button>
    </div>
    <h2 class="seccion">🎯 Tu camino a Fundador</h2>
    <ul class="b7-lista">
      ${paso(p.t1_normal, true, '☢️', 'Temporada 1 · Normal', p.t1_normal ? `Superada el ${fmt(p.t1_normal)}` : 'Sobrevive 30 días en el búnker')}
      ${paso(p.t1_dificil, !!p.t1_normal, p.t1_normal ? '🔥' : '🔒', 'Temporada 1 · Difícil', p.t1_dificil ? `Superada el ${fmt(p.t1_dificil)}` : p.t1_normal ? 'Desbloqueado · aún sin superar' : 'Se abre al pasarte la Normal')}
      ${paso(p.t2, !!p.t1_normal, p.t1_normal ? '🚶' : '🔒', 'Temporada 2 · El trayecto', p.t2 ? `Superada el ${fmt(p.t2)}` : p.t1_normal ? 'Desbloqueada · llega al Penal de San Telmo' : 'Se abre al llegar a San Telmo')}
      ${paso(false, false, '🔒', 'Temporada 3 · El Penal', 'Próximamente')}
    </ul>
    <h2 class="seccion">🎖️ Fundadores</h2>
    <div class="b7-fund" ${datos && datos.fundador ? 'data-chapa role="button" tabindex="0"' : ''}>
      <img src="img/chapa-fundador.webp" alt="">
      <div><b>${n} de 20 fundadores</b><small>${p.plazas_libres === 0 ? 'Las 20 chapas ya tienen dueño.' : `Quedan ${p.plazas_libres ?? 20} chapas para los que se lo pasen entero.`}</small>
        <div class="b7-plazas">${'<i class="no"></i>'.repeat(Math.min(20, n))}${'<i></i>'.repeat(Math.max(0, 20 - n))}</div></div>
    </div>`;
}

/* ---------- Jugar: trae la partida de la nube si es más nueva y abre el juego ---------- */
async function b7Jugar(btn) {
  if (btn) { btn.disabled = true; btn.firstChild.textContent = 'Preparando el búnker…'; }
  try {
    const due = localStorage.getItem('b7-nube-c');
    if (due && due !== codigo) {   // otro superviviente jugó en este móvil: su partida no se mezcla
      Object.keys(localStorage).filter(k => B7_KEYS(k) && !B7_LOCAL.has(k)).forEach(k => localStorage.removeItem(k));
    }
    const r = await b7rpc('cj_b7_cargar', { p_codigo: codigo });
    const tLocal = Number(localStorage.getItem('b7-nube-t') || 0);
    if (r && r.datos && r.t > tLocal) {
      Object.keys(localStorage).filter(k => B7_KEYS(k) && !B7_LOCAL.has(k) && !k.startsWith('b7-nube')).forEach(k => localStorage.removeItem(k));
      for (const [k, val] of Object.entries(r.datos)) if (B7_KEYS(k) && !B7_LOCAL.has(k)) localStorage.setItem(k, val);
      localStorage.setItem('b7-nube-t', String(r.t));
      localStorage.removeItem('b7-nube-h');
    }
    localStorage.setItem('b7-nube-c', codigo);
    const p = b7 || {};
    localStorage.setItem('b7-nube-hitos', JSON.stringify({ t1_normal: p.t1_normal ? 1 : 0, t1_dificil: p.t1_dificil ? 1 : 0, t2: p.t2 ? 1 : 0 }));
  } catch (e) { /* si falla la nube se juega con lo del móvil */ }
  location.href = 'b7/index.html';
}

/* ---------- Chapa: grabar el nombre y mandarla a fabricar ---------- */
function htmlFormChapa(f) {
  if (!f || (f.estado !== 'sin_nombre' && f.estado !== 'rechazada')) return '';
  return `<form class="chapa-form" id="chapa-form">
    <label for="chapa-nombre">Nombre para grabar (máx. 12)</label>
    <input id="chapa-nombre" maxlength="12" autocomplete="off" placeholder="Tu nombre o apodo" value="${esc(f.estado === 'rechazada' ? '' : (f.nombre_chapa || ''))}">
    <button type="submit" class="btn btn-verde">🔨 Mandar a fabricar</button>
    <p class="chapa-nota" id="chapa-msg"></p></form>`;
}
document.addEventListener('click', (ev) => {
  const b = ev.target.closest('[data-b7-jugar]');
  if (b) { ev.preventDefault(); b7Jugar(b); }
});
document.addEventListener('submit', async (ev) => {
  if (ev.target.id !== 'chapa-form') return;
  ev.preventDefault();
  const nom = $('#chapa-nombre').value.trim(), msg = $('#chapa-msg');
  if (nom.length < 2) { msg.textContent = 'Escribe al menos 2 letras.'; return; }
  const r = await b7rpc('cj_b7_chapa_pedir', { p_codigo: codigo, p_nombre: nom });
  if (!r || r.error) { msg.textContent = r && r.error === 'nombre_no_valido' ? 'Solo letras, números, espacios, puntos o guiones.' : 'No se ha podido enviar. Prueba otra vez.'; return; }
  datos.fundador = r.fundador; if (b7) b7.fundador = r.fundador;
  if (typeof pintarCarnet === 'function' && typeof ultimoCarnet !== 'undefined' && ultimoCarnet) pintarCarnet(...ultimoCarnet);
  if (typeof abrirChapa === 'function') abrirChapa();
});
