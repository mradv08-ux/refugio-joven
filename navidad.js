'use strict';
/* =========================================================
   Navidad en el Yermo (Mi Refugio)
   Se activa sola del 1 de diciembre al 6 de enero.
   - Nieve radiactiva, guirnalda de luces rotas y gorro en el logo
   - Toque en el DNI y en los textos (solo diseño)
   ========================================================= */
(function () {

  function activa(hoy) {
    if (!hoy) return false;
    const md = hoy.slice(5);
    return md >= '12-01' || md <= '01-06';
  }

  // Ambiente: nieve, luces y gorro (una sola vez)
  let puesto = false;
  function ambiente() {
    if (puesto) return; puesto = true;
    document.body.classList.add('navidad');
    const quieto = matchMedia('(prefers-reduced-motion: reduce)').matches;
    // Gorro de Papá Noel sobre la calavera del logo
    const logo = document.querySelector('#m-app .logo-cab');
    if (logo && !logo.parentNode.classList.contains('logo-nav')) {
      const w = document.createElement('span'); w.className = 'logo-nav';
      logo.parentNode.insertBefore(w, logo); w.appendChild(logo);
      w.insertAdjacentHTML('beforeend', `<svg class="gorro" viewBox="0 0 60 48" aria-hidden="true">
        <path d="M8 38 C10 18 24 4 40 6 C50 7 56 16 52 26 C49 20 44 18 40 20 C42 28 44 34 46 38 Z" fill="#c4161c"/>
        <path d="M40 6 C50 7 56 16 52 26 C49 20 44 18 40 20 Z" fill="#8e0f13"/>
        <rect x="4" y="34" width="46" height="10" rx="5" fill="#f4f1ea"/>
        <circle cx="52" cy="28" r="6" fill="#f4f1ea"/></svg>`);
    }
    // Guirnalda de luces rotas colgando de la cabecera
    const cab = document.querySelector('#m-app .cabecera');
    if (cab && !cab.querySelector('.guirnalda')) {
      const col = ['#ff3b30', '#00c837', '#ffcc2e', '#f06a12'];
      let bombillas = '';
      for (let i = 0; i < 16; i++) {
        const x = 3 + i * 6.2, y = 4 + Math.sin((i % 4) / 4 * Math.PI) * 5;
        const estado = i === 5 ? 'fundida' : i === 11 ? 'parpadea' : '';
        bombillas += `<g class="bomb ${estado}" style="--d:${(i % 4) * .45}s"><rect x="${x - .6}" y="${y}" width="1.2" height="1.6" fill="#333"/>
          <ellipse cx="${x}" cy="${y + 3.6}" rx="1.5" ry="2.3" fill="${col[i % 4]}"/></g>`;
      }
      cab.insertAdjacentHTML('beforeend', `<svg class="guirnalda" viewBox="0 0 100 12" preserveAspectRatio="none" aria-hidden="true">
        <path d="M0 3 Q12.5 10 25 4 T50 4 T75 4 T100 3" fill="none" stroke="#2a2a2a" stroke-width=".6"/>${bombillas}</svg>`);
    }
    // Nieve radiactiva
    if (!quieto && !document.querySelector('.nieve')) {
      const n = document.createElement('div'); n.className = 'nieve'; n.setAttribute('aria-hidden', 'true');
      let h = '';
      for (let i = 0; i < 26; i++) {
        const verde = i % 5 === 0;
        h += `<i class="${verde ? 'rad' : ''}" style="left:${Math.random() * 100}%;--t:${9 + Math.random() * 10}s;--d:-${Math.random() * 18}s;--s:${2 + Math.random() * 4}px;--x:${Math.random() * 40 - 20}px"></i>`;
      }
      n.innerHTML = h; document.body.appendChild(n);
    }
  }

  window.NAVIDAD = {
    activa,
    // Se llama desde mi.js cada vez que se pinta
    pintar(d) {
      if (!activa(d.hoy)) return;
      ambiente();
      document.getElementById('m-nombre').textContent = `Feliz Navidad, ${d.nombre.split(' ')[0]} 🎄`;
      const pie = document.querySelector('#m-main .pie');
      if (pie) pie.textContent = 'by The Wild Side · Que la plaga se propague… y el turrón también ☢️🎄';
    },
    textoConducta: 'Papá Noel ha visto tu ficha: estás en la lista buena 🎁',
  };
})();
