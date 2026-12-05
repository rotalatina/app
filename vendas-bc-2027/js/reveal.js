/* ============================================================
   EFEITOS DE ROLAGEM — Bachatas do Caribe 2027
   ------------------------------------------------------------
   Revelação por scroll, parallax, scrub de vídeo e vídeo que
   entra em reprodução quando aparece. Tudo com IntersectionObserver
   e requestAnimationFrame — nenhuma biblioteca externa.

   Respeita prefers-reduced-motion: sem deslocamento, sem parallax,
   sem scrub e sem autoplay.
   ============================================================ */
(function () {
  'use strict';

  var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* Marca o documento para que o CSS só esconda os blocos quando o JS
     está ativo. Sem JS (ou se o script falhar), nada fica invisível. */
  document.documentElement.classList.add('rl-js');

  function init(root) {
    root = root || document;

    /* Kinetic text: cada palavra acende em sequencia. */
    function acendePalavras(el) {
      var kws = el.querySelectorAll('.kw');
      if (!kws.length) return;
      Array.prototype.forEach.call(kws, function (kw, i) {
        kw.style.transitionDelay = (120 + i * 55) + 'ms';
        kw.classList.add('is-on');
      });
    }

    /* ---------------------------------------------------------
       Revelação por scroll
       --------------------------------------------------------- */
    var alvos = root.querySelectorAll('.reveal');
    function mostrarTudo() {
      Array.prototype.forEach.call(alvos, function (el) {
        el.classList.add('is-visible');
        acendePalavras(el);
      });
    }
    if (!('IntersectionObserver' in window)) {
      mostrarTudo();
    } else {
      var obs = new IntersectionObserver(function (entries) {
        entries.forEach(function (e) {
          if (!e.isIntersecting) return;
          var el = e.target;
          var ordem = parseInt(el.dataset.reveal || '0', 10);
          el.style.transitionDelay = (ordem * 90) + 'ms';
          el.classList.add('is-visible');
          obs.unobserve(el);
          acendePalavras(el);
        });
      }, { threshold: 0.08, rootMargin: '0px 0px -5% 0px' });
      Array.prototype.forEach.call(alvos, function (el) { obs.observe(el); });

      /* Rede de segurança: se o elemento ainda nao apareceu (rolagem
         muito rapida, ancora, impressao ou leitor de tela), ele e
         mostrado mesmo assim. Conteudo nunca fica invisivel. */
      window.setTimeout(mostrarTudo, 2500);
      window.addEventListener('load', mostrarTudo);
      window.addEventListener('beforeprint', mostrarTudo);
    }

    /* Kinetic text: palavra a palavra, com a linha dourada */
    var kinetic = root.querySelector('[data-kinetic]');
    if (kinetic && !reduce) {
      var html = kinetic.innerHTML;
      var partes = html.split(/(<em>.*?<\/em>)/);
      kinetic.innerHTML = partes.map(function (p) {
        if (p.indexOf('<em>') === 0) {
          return p.replace(/>([^<]*)</, '><span class="kw kw--destaque">$1</span><');
        }
        return p.split(' ').filter(Boolean).map(function (w) {
          return '<span class="kw">' + w + '</span>';
        }).join(' ');
      }).join(' ');
    }
    if (reduce) return;

    /* ---------------------------------------------------------
       Parallax (profundidade em camadas)
       --------------------------------------------------------- */
    var layers = root.querySelectorAll('[data-parallax]');
    if (layers.length) {
      var tickP = function () {
        var vh = window.innerHeight;
        Array.prototype.forEach.call(layers, function (el) {
          var r = el.getBoundingClientRect();
          if (r.bottom < -200 || r.top > vh + 200) return;
          var centro = r.top + r.height / 2 - vh / 2;
          var f = parseFloat(el.dataset.parallax || '10');
          el.style.setProperty('--py', (centro * -f / 100).toFixed(2) + 'px');
        });
        requestAnimationFrame(tickP);
      };
      requestAnimationFrame(tickP);
    }

    /* ---------------------------------------------------------
       Scrub de vídeo (B04): o vídeo é revelado conforme o scroll
       --------------------------------------------------------- */
    var scrub = root.querySelector('[data-scrub]');
    if (scrub) {
      var video = scrub.querySelector('video');
      var tickS = function () {
        var r = scrub.getBoundingClientRect();
        var vh = window.innerHeight;
        var progresso = (vh - r.top) / (vh + r.height);
        progresso = Math.min(Math.max(progresso, 0), 1);
        scrub.style.setProperty('--scrub', progresso.toFixed(3));
        if (video) {
          try { video.currentTime = (video.duration || 0) * progresso * 0.92; } catch (e) {}
        }
      };
      requestAnimationFrame(tickS);
    }

    /* ---------------------------------------------------------
       Vídeo entra em reprodução quando visível
       --------------------------------------------------------- */
    var vids = root.querySelectorAll('[data-autoplay-inview]');
    if (vids.length && 'IntersectionObserver' in window) {
      var obsV = new IntersectionObserver(function (entries) {
        entries.forEach(function (e) {
          var v = e.target;
          if (e.isIntersecting) { v.play().catch(function () {}); }
          else { v.pause(); }
        });
      }, { threshold: 0.25 });
      Array.prototype.forEach.call(vids, function (v) { obsV.observe(v); });
    }

    /* ---------------------------------------------------------
       Rota desenhada (B06)
       --------------------------------------------------------- */
    var rotas = root.querySelectorAll('[data-rota]');
    if (rotas.length && 'IntersectionObserver' in window) {
      var obsR = new IntersectionObserver(function (entries) {
        entries.forEach(function (e) {
          if (e.isIntersecting) e.target.classList.add('is-drawn');
        });
      }, { threshold: 0.4 });
      Array.prototype.forEach.call(rotas, function (r) { obsR.observe(r); });
    }
  }

  window.Reveal = { init: init };
})();
