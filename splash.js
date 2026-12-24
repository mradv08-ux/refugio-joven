/* ===== Pantalla de carga: escáner del refugio + compuertas =====
   Splash.iniciar() al arrancar; Splash.listo() cuando la app ya ha cargado.
   Mientras carga, el escáner recorre el logo y van saliendo mensajes;
   al estar lista: «Acceso concedido», desbloqueo y las compuertas se abren.
   Todo se dibuja con pintar(t), así que también se puede grabar fotograma a fotograma. */
const Splash = (() => {
  const MENSAJES = ['Verificando superviviente…', 'Escaneando huellas…', 'Abriendo compuertas…'];
  const PASO = 1.1;           // segundos por mensaje
  const ESPERA = 0.45;        // «Acceso concedido» antes de abrir
  const ABRIR = 0.95;         // duración de la apertura
  let textoListo = 'Acceso concedido', raiz, puertas, t0 = 0, tListo = null, raf = 0, auto = true, cerrado = false;
  const reducido = () => window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;

  function contenido(lado) {
    return `<div class="sp-puerta sp-${lado}"><div class="sp-cont">
      <div class="sp-rejilla"></div>
      <div class="sp-centro">
        <div class="sp-logo"><img src="img/logo.png" alt=""><div class="sp-scan"></div><div class="sp-marco"></div></div>
        <p class="sp-texto"></p>
        <div class="sp-barra"><i></i></div>
        <p class="sp-sub">REFUGIO · THE WILD SIDE</p>
      </div>
      <div class="sp-franja"></div>
    </div></div>`;
  }

  function crear(nombre) {
    raiz = document.createElement('div');
    raiz.id = 'splash';
    raiz.setAttribute('aria-hidden', 'true');
    raiz.innerHTML = contenido('izq') + contenido('der') + '<div class="sp-junta"></div>';
    document.body.appendChild(raiz);
    puertas = [...raiz.querySelectorAll('.sp-puerta')];
    if (nombre) MENSAJES[0] = `Verificando a ${nombre}…`;
  }

  const ease = x => x < .5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
  const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));

  // Dibuja el estado en el segundo t (desde el inicio); tl = momento en que cargó (o null)
  function pintar(t, tl) {
    if (!raiz) return;
    const listo = tl != null && t >= tl;
    const dt = listo ? t - tl : 0;
    // Mensaje
    let txt, ok = false;
    if (listo) { txt = textoListo; ok = true; }
    else txt = MENSAJES[Math.min(Math.floor(t / PASO), MENSAJES.length - 1)];
    // Progreso: avanza solo hasta el 85 % mientras carga y se completa al estar lista
    const prog = listo ? clamp(0.85 + dt / 0.35 * 0.15) : 0.85 * (1 - Math.exp(-t / 1.4));
    // Escáner
    const ciclo = (t % 1.3) / 1.3;
    const scanY = listo ? 100 : ease(ciclo) * 100;
    // Entrada
    const entra = clamp(t / 0.45);
    // Apertura
    const tAbre = dt - ESPERA;
    const golpe = tAbre > -0.18 && tAbre < 0 ? Math.sin((tAbre + 0.18) / 0.18 * Math.PI) * 5 : 0;
    const abre = listo ? ease(clamp(tAbre / ABRIR)) : 0;
    const junta = listo ? clamp(dt / 0.25) * (1 - clamp(tAbre / 0.4)) : 0;

    raiz.classList.toggle('ok', ok);
    puertas.forEach((p, i) => {
      const s = i === 0 ? -1 : 1;
      p.style.transform = `translate3d(${s * (abre * 102 + 0)}%,0,0) translateX(${s * golpe}px)`;
      p.querySelector('.sp-texto').textContent = ok ? '✔ ' + txt : txt;
      p.querySelector('.sp-scan').style.top = scanY + '%';
      p.querySelector('.sp-scan').style.opacity = listo ? 0 : 1;
      p.querySelector('.sp-barra i').style.transform = `scaleX(${prog})`;
      const c = p.querySelector('.sp-centro');
      c.style.opacity = entra;
      c.style.transform = `scale(${0.94 + 0.06 * entra})`;
    });
    raiz.querySelector('.sp-junta').style.opacity = junta;
    // Las franjas de peligro del borde solo se ven cuando las compuertas se separan
    const franja = listo ? clamp((tAbre + 0.2) / 0.25) : 0;
    puertas.forEach(p => { p.querySelector('.sp-franja').style.opacity = franja; });
    raiz.style.setProperty('--fondo', String(1 - clamp(tAbre / ABRIR)));
    return listo && tAbre >= ABRIR;   // terminado
  }

  function bucle(ahora) {
    const t = (ahora - t0) / 1000;
    const fin = pintar(t, tListo);
    if (fin) return quitar();
    raf = requestAnimationFrame(bucle);
  }

  function quitar() {
    cancelAnimationFrame(raf);
    if (raiz) raiz.remove();
    raiz = null; cerrado = true;
  }

  return {
    iniciar(opc = {}) {
      if (raiz || cerrado) return;
      auto = opc.auto !== false;
      if (opc.mensajes) MENSAJES.splice(0, MENSAJES.length, ...opc.mensajes);
      crear(opc.nombre);
      if (opc.sub) raiz.querySelectorAll('.sp-sub').forEach(e => { e.textContent = opc.sub; });
      if (reducido() && auto) { raiz.classList.add('sp-quieto'); pintar(1, null); return; }
      t0 = performance.now();
      if (auto) raf = requestAnimationFrame(bucle);
    },
    listo(texto) {
      if (!raiz) return;
      if (texto) textoListo = texto;
      if (raiz.classList.contains('sp-quieto')) {          // sin animaciones: fundido corto
        raiz.style.transition = 'opacity .25s'; raiz.style.opacity = 0;
        return setTimeout(quitar, 260);
      }
      // No se espera a nada: en cuanto carga, se ve «Acceso concedido» y se abren las compuertas
      if (tListo == null) tListo = Math.max((performance.now() - t0) / 1000, 0.3);
    },
    pintar,     // para grabar el vídeo de muestra
    quitar
  };
})();
