/* ============================================================
   SOFT NAVIGATION ENGINE — Bachatas do Caribe 2027 (OS 84661 Etapa 3B)
   ------------------------------------------------------------
   Implementa a Alternativa B aprovada pelo proprietário:
   - Escopo estrito: index.html <-> hospedagem.html <-> adicionais.html <-> resumo.html
   - Mantém minha-reserva.html e links externos (InfinitePay) em navegação tradicional
   - Preserva a mesma instância viva de <audio id="bc-checkout-theme-audio"> (0ms de gap)
   - Preserva histórico nativo (pushState / popstate), URLs reais e Deep Linking
   - Executa cleanup por AbortController e reinicializa o módulo de cada etapa
   ============================================================ */
(function (global) {
  'use strict';

  var ALLOWED_PAGES = {
    'index.html': 'home',
    '': 'home',
    'hospedagem.html': 'hospedagem',
    'adicionais.html': 'adicionais',
    'resumo.html': 'resumo'
  };

  var activeStageController = null;
  var isNavigating = false;
  var telemetry = {
    navigations: [],
    popstateEvents: 0
  };

  /* Última etapa visitada (09/12/2026): a seta Voltar do navegador em
     adicionais segue o mesmo destino do botão Voltar da página. */
  var lastPageType = null;

  function resolvePageInfo(urlInput) {
    try {
      var u = new URL(urlInput, global.location.href);
      if (u.origin !== global.location.origin) return null;
      var pathParts = u.pathname.split('/').filter(Boolean);
      var lastPart = pathParts.length ? pathParts[pathParts.length - 1].toLowerCase() : 'index.html';
      if (lastPart === 'vendas-bc-2027') lastPart = 'index.html';
      // Exclui minha-reserva ou qualquer outra página fora das 4 autorizadas
      if (u.pathname.toLowerCase().indexOf('minha-reserva') > -1) return null;
      if (!Object.prototype.hasOwnProperty.call(ALLOWED_PAGES, lastPart)) return null;
      return {
        urlObj: u,
        fullUrl: u.pathname + u.search + u.hash,
        fetchUrl: u.pathname + u.search,
        fileName: lastPart || 'index.html',
        pageType: ALLOWED_PAGES[lastPart]
      };
    } catch (e) {
      return null;
    }
  }

  /* Etapa inicial (carregamento direto ou refresh): a seta Voltar já
     nasce sabendo de onde o cliente está. */
  try {
    var initialInfo = resolvePageInfo(global.location.href);
    lastPageType = initialInfo ? initialInfo.pageType : null;
  } catch (e) {}

  function ensureStageRoot() {
    var root = document.getElementById('flow-page-root');
    if (root) return root;
    root = document.createElement('div');
    root.id = 'flow-page-root';
    var appEl = document.getElementById('app');
    if (appEl && appEl.parentNode) {
      appEl.parentNode.insertBefore(root, appEl);
      root.appendChild(appEl);
    } else if (document.body) {
      document.body.insertBefore(root, document.body.firstChild);
    }
    return root;
  }

  function extractStageContent(doc, pageType) {
    var explicitRoot = doc.getElementById('flow-page-root');
    if (explicitRoot) return explicitRoot.innerHTML;
    if (pageType === 'home') {
      return '<div id="app"></div>';
    }
    var frag = [];
    var headerContainer = doc.getElementById('flow-header-container');
    var mainContainer = doc.querySelector('main.flow-main-container');
    var stickySummary = doc.querySelector('aside.flow-sticky-summary');
    var payModal = doc.getElementById('payment-redirect-modal');
    if (headerContainer) frag.push(headerContainer.outerHTML);
    if (mainContainer) frag.push(mainContainer.outerHTML);
    if (stickySummary) frag.push(stickySummary.outerHTML);
    if (payModal) frag.push(payModal.outerHTML);
    return frag.join('\n');
  }

  var loadedScriptsMap = {};
  function ensureStageScriptLoaded(pageType) {
    if (pageType === 'home' && global.Home && typeof global.Home.render === 'function') {
      return Promise.resolve();
    }
    if (pageType === 'hospedagem' && typeof global.BC_INIT_HOSPEDAGEM === 'function') {
      return Promise.resolve();
    }
    if (pageType === 'adicionais' && typeof global.BC_INIT_ADICIONAIS === 'function') {
      return Promise.resolve();
    }
    if (pageType === 'resumo' && typeof global.BC_INIT_RESUMO === 'function') {
      return Promise.resolve();
    }

    var scriptSrcMap = {
      home: './js/home.js',
      hospedagem: './js/hospedagem.js',
      adicionais: './js/adicionais.js',
      resumo: './js/resumo.js'
    };
    var src = scriptSrcMap[pageType];
    if (!src) return Promise.resolve();
    if (loadedScriptsMap[src]) return loadedScriptsMap[src];

    loadedScriptsMap[src] = new Promise(function (resolve, reject) {
      var s = document.createElement('script');
      s.src = src;
      s.onload = function () { resolve(); };
      s.onerror = function (err) { reject(err); };
      document.body.appendChild(s);
    });
    return loadedScriptsMap[src];
  }

  async function runStageInitializer(pageType, urlObj) {
    await ensureStageScriptLoaded(pageType);

    if (pageType === 'home') {
      var appEl = document.getElementById('app');
      if (!appEl) {
        var stageRoot = ensureStageRoot();
        stageRoot.innerHTML = '<div id="app"></div>';
        appEl = document.getElementById('app');
      }
      appEl.__rendered = false;
      if (global.Home && typeof global.Home.render === 'function') {
        global.Home.render(appEl);
      }
      if (global.BC_CHECKOUT_AUDIO && typeof global.BC_CHECKOUT_AUDIO.mount === 'function') {
        if (document.getElementById('flow-audio-slot')) {
          global.BC_CHECKOUT_AUDIO.mount('flow-audio-slot');
        }
      }
      if (urlObj && urlObj.hash) {
        try {
          var target = document.querySelector(urlObj.hash);
          if (target) target.scrollIntoView();
        } catch (e) {}
      } else {
        global.scrollTo(0, 0);
      }
      return;
    }

    global.scrollTo(0, 0);
    if (pageType === 'hospedagem' && typeof global.BC_INIT_HOSPEDAGEM === 'function') {
      await global.BC_INIT_HOSPEDAGEM();
    } else if (pageType === 'adicionais' && typeof global.BC_INIT_ADICIONAIS === 'function') {
      await global.BC_INIT_ADICIONAIS();
    } else if (pageType === 'resumo' && typeof global.BC_INIT_RESUMO === 'function') {
      await global.BC_INIT_RESUMO();
    }
  }

  async function navigateTo(targetUrl, options) {
    var opts = options || {};
    var info = resolvePageInfo(targetUrl);
    if (!info) {
      global.location.href = targetUrl;
      return null;
    }

    // Se é apenas âncora na mesma página (ex: #formatos no index.html), faz scroll nativo
    var currentInfo = resolvePageInfo(global.location.href);
    if (currentInfo && currentInfo.pageType === info.pageType && currentInfo.urlObj.search === info.urlObj.search && info.urlObj.hash) {
      if (opts.pushState !== false) {
        history.pushState({ bcSoftNav: true, url: info.fullUrl }, document.title, info.fullUrl);
      }
      try {
        var anchorEl = document.querySelector(info.urlObj.hash);
        if (anchorEl) anchorEl.scrollIntoView({ behavior: 'smooth' });
      } catch (e) {}
      return null;
    }

    if (isNavigating) return null;
    isNavigating = true;

    var audio = (global.BC_CHECKOUT_AUDIO && typeof global.BC_CHECKOUT_AUDIO.ensureAudio === 'function')
      ? global.BC_CHECKOUT_AUDIO.ensureAudio()
      : document.getElementById('bc-checkout-theme-audio');
    var wasPlayingBefore = !!(audio && !audio.paused);
    var timeBefore = audio ? audio.currentTime : 0;
    var pauseCountBefore = (global.BC_CHECKOUT_AUDIO && typeof global.BC_CHECKOUT_AUDIO.getPauseEventsCount === 'function')
      ? global.BC_CHECKOUT_AUDIO.getPauseEventsCount()
      : 0;
    var t0 = performance.now();

    try {
      if (activeStageController) {
        activeStageController.abort();
      }
      activeStageController = new AbortController();

      // Remove modais órfãos antes do swap
      var authModal = document.getElementById('sale-auth-modal');
      if (authModal) authModal.remove();

      var resp = await fetch(info.fetchUrl, { credentials: 'same-origin' });
      if (!resp.ok) {
        isNavigating = false;
        global.location.href = targetUrl;
        return null;
      }

      var htmlText = await resp.text();
      var doc = new DOMParser().parseFromString(htmlText, 'text/html');
      var stageHtml = extractStageContent(doc, info.pageType);
      var stageRoot = ensureStageRoot();

      if (opts.pushState !== false) {
        history.pushState({ bcSoftNav: true, pageType: info.pageType, url: info.fullUrl }, doc.title || document.title, info.fullUrl);
      }
      lastPageType = info.pageType;

      document.title = doc.title || document.title;
      document.body.dataset.page = info.pageType;
      stageRoot.innerHTML = stageHtml;

      await runStageInitializer(info.pageType, info.urlObj);

      var t1 = performance.now();
      var wasPlayingAfter = !!(audio && !audio.paused);
      var timeAfter = audio ? audio.currentTime : 0;
      var pauseCountAfter = (global.BC_CHECKOUT_AUDIO && typeof global.BC_CHECKOUT_AUDIO.getPauseEventsCount === 'function')
        ? global.BC_CHECKOUT_AUDIO.getPauseEventsCount()
        : 0;
      var pausedDuringSwap = pauseCountAfter > pauseCountBefore;

      // Redirecionamento automático caso o guard de pacote tenha voltado para index.html#formatos
      var navLog = {
        targetPage: info.pageType,
        urlAfter: global.location.pathname + global.location.search + global.location.hash,
        fromTimeSec: Number(timeBefore.toFixed(3)),
        toTimeSec: Number(timeAfter.toFixed(3)),
        transitionDurationMs: Number((t1 - t0).toFixed(2)),
        wasPlayingBefore: wasPlayingBefore,
        wasPlayingAfter: wasPlayingAfter,
        audioPausedDuringSwap: pausedDuringSwap,
        sameDomAudioInstance: !!(audio && document.getElementById('bc-checkout-theme-audio') === audio),
        audioGapMs: (wasPlayingBefore && (!wasPlayingAfter || pausedDuringSwap)) ? -1 : 0
      };
      telemetry.navigations.push(navLog);
      isNavigating = false;
      return navLog;
    } catch (err) {
      isNavigating = false;
      global.location.href = targetUrl;
      return null;
    }
  }

  // Intercepta cliques em links internos para as 4 páginas do fluxo comercial
  document.addEventListener('click', function (e) {
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    var link = e.target && e.target.closest ? e.target.closest('a[href]') : null;
    if (!link) return;
    if (link.target && link.target !== '_self') return;
    if (link.hasAttribute('download') || link.hasAttribute('data-no-soft-nav')) return;

    var rawHref = link.getAttribute('href') || '';
    if (!rawHref || rawHref.charAt(0) === '#' || /^javascript:/i.test(rawHref) || /^mailto:/i.test(rawHref) || /^tel:/i.test(rawHref)) {
      return;
    }

    // Se for um link de seleção de pacote (ex: hospedagem.html?pacote=experience), registra o pacote no BC_SALE_STATE antes do swap
    var pkgMatch = rawHref.match(/pacote=([^&#]+)/);
    if (pkgMatch && pkgMatch[1] && global.BC_SALE_STATE && typeof global.BC_SALE_STATE.setPackage === 'function') {
      /* Voltar/avançar não recalcula o pacote: só registra quando o pacote
         muda; o preço base já salvo é a fonte da verdade. */
      var curState = (typeof global.BC_SALE_STATE.getState === 'function') ? global.BC_SALE_STATE.getState() : {};
      if (!curState.packageCode || curState.packageCode !== decodeURIComponent(pkgMatch[1])) {
        global.BC_SALE_STATE.setPackage(decodeURIComponent(pkgMatch[1]));
      }
    }

    var info = resolvePageInfo(link.href);
    if (!info) return; // Links externos (InfinitePay, WhatsApp) ou minha-reserva.html seguem navegação tradicional

    e.preventDefault();
    navigateTo(info.fullUrl, { pushState: true });
  });

  // Suporte ao botão Voltar / Avançar nativo do navegador
  global.addEventListener('popstate', function () {
    var info = resolvePageInfo(global.location.href);
    if (!info) return;
    telemetry.popstateEvents++;
    /* Voltar em adicionais (09/12/2026, regra do Max): no Essencial/Monte
       a seta do navegador volta DIRETO para o index, como o botão Voltar
       da página — nunca para a hospedagem. No Experience/Confort o destino
       é a hospedagem, igual ao botão, e o comportamento padrão (voltar para
       a entrada anterior) já leva para lá. A hospedagem mantém a lacuna
       conhecida: a seta lá não abre o modal (só o botão da página). */
    if (lastPageType === 'adicionais' && info.pageType !== 'adicionais') {
      var pkgCode = null;
      try {
        var st = (global.BC_SALE_STATE && typeof global.BC_SALE_STATE.getState === 'function')
          ? global.BC_SALE_STATE.getState() : null;
        pkgCode = st ? String(st.packageCode || '').toLowerCase() : null;
      } catch (e) {}
      if (pkgCode === 'essencial' || pkgCode === 'monte') {
        lastPageType = 'home';
        navigateTo('./index.html#formatos', { pushState: true });
        return;
      }
    }
    lastPageType = info.pageType;
    navigateTo(info.fullUrl, { pushState: false });
  });

  global.BC_SOFT_NAV = {
    navigate: function (url) { return navigateTo(url, { pushState: true }); },
    resolvePageInfo: resolvePageInfo,
    getTelemetry: function () {
      var audio = document.getElementById('bc-checkout-theme-audio');
      return Object.assign({}, telemetry, {
        audioInstanceId: audio ? audio.dataset.instanceId : null,
        currentTime: audio ? Number(audio.currentTime.toFixed(3)) : 0,
        paused: audio ? audio.paused : true,
        pauseEventsCount: (global.BC_CHECKOUT_AUDIO && global.BC_CHECKOUT_AUDIO.getPauseEventsCount)
          ? global.BC_CHECKOUT_AUDIO.getPauseEventsCount()
          : 0,
        exclusivityLogs: (global.BC_CHECKOUT_AUDIO && global.BC_CHECKOUT_AUDIO.getExclusivityLogs)
          ? global.BC_CHECKOUT_AUDIO.getExclusivityLogs()
          : []
      });
    }
  };
})(window);
