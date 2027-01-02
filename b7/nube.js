/* Búnker 7 dentro de Wild Pass: guarda la partida en el DNI del superviviente,
   marca los hitos (T1 Normal, T1 Difícil, T2) y entrega el tema del DNI y la Chapa de Fundador. */
(function () {
  const SB = 'https://vnrgnagsssooklbgqjbk.supabase.co';
  const KEY = 'sb_publishable_jeqsUraKtzVDb9GGaU7ivQ_6gb9t-vw';
  const NO_SYNC = new Set(['b7-dev', 'b7-nube-t', 'b7-nube-h', 'b7-nube-c', 'b7-nube-hitos']);
  const ls = {
    get: (k) => { try { return localStorage.getItem(k); } catch (e) { return null; } },
    set: (k, v) => { try { localStorage.setItem(k, v); } catch (e) { /* nada */ } }
  };
  const modoPruebas = () => location.hash === '#mister' || ls.get('b7-dev') === '1' || /(?:^|; )b7dev=1/.test(document.cookie);
  const codigo = () => (ls.get('cj-mi-codigo') || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  const activo = () => codigo().length === 8 && !modoPruebas();

  function rpc(fn, body, keep) {
    return fetch(`${SB}/rest/v1/rpc/${fn}`, {
      method: 'POST', keepalive: !!keep,
      headers: { 'Content-Type': 'application/json', apikey: KEY, Authorization: `Bearer ${KEY}` },
      body: JSON.stringify(body)
    }).then(r => (r.ok ? r.json() : null)).catch(() => null);
  }
  function foto() {
    const o = {};
    try {
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if ((k.startsWith('tws-bunker-') || k.startsWith('b7-')) && !NO_SYNC.has(k)) o[k] = localStorage.getItem(k);
      }
    } catch (e) { /* nada */ }
    return o;
  }
  function huella(s) { let h = 0; for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0; return String(h); }

  let ultimoHito = null;
  async function hitos() {
    let p = {};
    try { p = JSON.parse(ls.get('tws-bunker-prog-v1') || '{}') || {}; } catch (e) { /* nada */ }
    let hechos = {};
    try { hechos = JSON.parse(ls.get('b7-nube-hitos') || '{}') || {}; } catch (e) { /* nada */ }
    const quiero = [['s1', 't1_normal'], ['hardDone', 't1_dificil'], ['s2', 't2']].filter(([k, h]) => p[k] && !hechos[h]);
    for (const [, h] of quiero) {
      const r = await rpc('cj_b7_hito', { p_codigo: codigo(), p_hito: h });
      if (r) { hechos[h] = 1; ultimoHito = r; }
    }
    ls.set('b7-nube-hitos', JSON.stringify(hechos));
    return ultimoHito;
  }
  let subiendo = false;
  async function guardar(keep) {
    if (!activo() || subiendo) return;
    const datos = foto(), s = JSON.stringify(datos), h = huella(s);
    if (h === ls.get('b7-nube-h')) return hitos();
    subiendo = true;
    const r = await rpc('cj_b7_guardar', { p_codigo: codigo(), p_datos: datos }, keep);
    subiendo = false;
    if (r && r.ok) { ls.set('b7-nube-h', h); ls.set('b7-nube-t', String(r.t)); ls.set('b7-nube-c', codigo()); }
    return hitos();
  }
  setInterval(() => guardar(false), 15000);
  document.addEventListener('visibilitychange', () => { if (document.hidden) guardar(true); });
  addEventListener('pagehide', () => guardar(true));
  setTimeout(() => guardar(false), 3000);

  /* ---------- Final de la Temporada 2: nota de Mister + tema + chapa ---------- */
  function capa(html) {
    const o = document.createElement('div');
    o.style.cssText = 'position:fixed;inset:0;z-index:99999;background:rgba(5,4,3,.95);display:flex;align-items:center;justify-content:center;padding:18px;overflow:auto;font-family:Georgia,serif';
    o.innerHTML = html;
    document.body.appendChild(o);
    return new Promise(res => { o.addEventListener('click', (e) => { if (e.target.closest('[data-b7-ok]')) { o.remove(); res(); } }); });
  }
  const btn = (t, extra = '') => `<button data-b7-ok style="display:block;margin:18px auto 0;border:3px solid #111;background:#ffd23f;color:#111;font:24px Bangers,Impact,sans-serif;letter-spacing:1px;padding:10px 22px;box-shadow:4px 4px 0 #000;cursor:pointer" ${extra}>${t}</button>`;
  const nota = () => capa(`<div style="max-width:430px;width:100%;position:relative">
      <div style="background:#f2e6c9;color:#2a2218;padding:26px 24px 22px;transform:rotate(-1.2deg);box-shadow:0 14px 40px rgba(0,0,0,.6);font-size:17px;line-height:1.5">
        <span style="position:absolute;top:-12px;left:42%;width:90px;height:26px;background:rgba(255,240,180,.75);transform:rotate(3deg)"></span>
        <p style="margin:0 0 10px;font-weight:bold">¡Lo habéis conseguido, supervivientes!</p>
        <p style="margin:0 0 10px">Habéis cruzado media ciudad y habéis llegado a San Telmo. Gracias de verdad por seguir hasta aquí.</p>
        <p style="margin:0 0 10px">La historia no acaba: en la Temporada 3 tocará aguantar dentro del Penal hasta que llegue The Wild Side. Ya estoy en ello…</p>
        <p style="margin:0">¡Nos vemos dentro!</p>
        <p style="margin:12px 0 0;text-align:right;font-style:italic">— Mister</p>
      </div>${btn('Seguir')}</div>`);
  function chapaHTML(n) {
    return `<div style="position:relative;max-width:420px;margin:0 auto;container-type:inline-size;filter:drop-shadow(0 10px 14px rgba(0,0,0,.7))">
      <img src="../img/chapa-fundador.webp" alt="" style="display:block;width:100%">
      <span style="position:absolute;left:64.6%;top:35.6%;font:700 5.2cqw 'JetBrains Mono',monospace;color:#5f6061;mix-blend-mode:multiply;text-shadow:-1px -1px 0 rgba(255,255,255,.5),1px 1.5px 0 rgba(0,0,0,.55)">${String(n).padStart(2, '0')}</span></div>`;
  }
  async function finalT2() {
    await new Promise(r => setTimeout(r, 2600));
    await nota();
    if (!activo()) return;
    const r = (await guardar(false)) || ultimoHito;
    const f = r && r.fundador;
    const todo = r && r.t1_normal && r.t1_dificil && r.t2;
    if (f && f.nuevo) {
      await capa(`<div style="max-width:440px;width:100%;text-align:center;color:#f3e6cc">
        <div style="font:34px Bangers,Impact,sans-serif;color:#ffd23f;letter-spacing:2px">¡ERES FUNDADOR!</div>
        <p style="margin:6px 0 14px">Eres el nº ${f.numero} de 20 en pasarse Búnker 7 entero.</p>
        ${chapaHTML(f.numero)}
        <p style="margin:14px 0 0">Entra en Wild Pass, graba el nombre que quieras en tu chapa y mándala a fabricar. Mister la revisará.</p>
        <p style="margin:8px 0 0;color:#c6a74c">🎨 Además, has desbloqueado el tema Búnker 7 para tu DNI.</p>
        ${btn('¡Vamos!')}<a href="../mi.html" style="display:block;margin-top:12px;color:#ffd23f">Abrir Wild Pass</a></div>`);
    } else if (todo) {
      await capa(`<div style="max-width:420px;width:100%;text-align:center;color:#f3e6cc">
        <div style="font:32px Bangers,Impact,sans-serif;color:#ffd23f;letter-spacing:2px">🎨 TEMA DESBLOQUEADO</div>
        <p style="margin:8px 0 0">Te has pasado Búnker 7 entero: ya puedes poner tu DNI de Wild Pass con el tema Búnker 7.</p>
        ${r.plazas_libres === 0 ? '<p style="margin:8px 0 0;color:#999">Las 20 chapas de Fundador ya tienen dueño.</p>' : ''}
        ${btn('¡Genial!')}</div>`);
    }
  }

  /* Botón para volver a Wild Pass (solo en el menú principal y si se entró desde la app) */
  function botonVolver() {
    if (!activo() || document.getElementById('b7-volver')) return;
    const b = document.createElement('a');
    b.id = 'b7-volver'; b.href = '../mi.html'; b.textContent = '← Wild Pass';
    b.style.cssText = 'position:fixed;left:10px;top:calc(env(safe-area-inset-top,0px) + 50px);z-index:9000;display:none;padding:7px 12px;border-radius:99px;background:rgba(0,0,0,.7);border:1px solid rgba(255,210,63,.6);color:#ffd23f;font:700 13px system-ui,sans-serif;text-decoration:none';
    b.addEventListener('click', (e) => { e.preventDefault(); guardar(true).finally(() => { location.href = '../mi.html'; }); setTimeout(() => { location.href = '../mi.html'; }, 1200); });
    document.body.appendChild(b);
    setInterval(() => { const m = document.getElementById('menu'); const cs = m && getComputedStyle(m); b.style.display = m && !m.hidden && m.getClientRects().length && cs.display !== 'none' && cs.visibility !== 'hidden' && +cs.opacity > 0.1 ? 'block' : 'none'; }, 500);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', botonVolver); else botonVolver();

  window.B7Nube = { guardar, finalT2, activo };
})();
