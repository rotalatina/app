/* ============================================================
   ADICIONAIS OFICIAIS DINÂMICOS — Bachatas do Caribe 2027
   ------------------------------------------------------------
   Consome exclusivamente a view pública oficial
   public.app_bdc2027_vw_addons_public. package_items é usado apenas
   para composição visual das inclusões, nunca para publicar itens.
   Sem catálogo estático paralelo, fallback ou ressurreição por alias.
   ============================================================ */
(function () {
  'use strict';

  var loadedAddons = [];
  var loadedPackages = [];
  var isLoading = false;

  document.addEventListener('DOMContentLoaded', initAdicionais);

  function escapeHtml(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function slugify(str) {
    return String(str == null ? '' : str)
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '');
  }

  function formatBRL(val) {
    return 'R$ ' + Number(val || 0).toLocaleString('pt-BR', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2
    });
  }

  function getCategoryIcon(category) {
    var cat = slugify(category);
    if (cat === 'transporte') return '🚌';
    if (cat === 'refeicao' || cat === 'gastronomia') return '🍽️';
    if (cat === 'atividade') return '🌊';
    if (cat === 'experiencia') return '✨';
    return '🎟️';
  }

  function renderAddonMediaHtml(item) {
    if (!item.image_url) return '';
    var icon = getCategoryIcon(item.category);
    return '<div class="addon-card-media">' +
      '<img src="' + escapeHtml(item.image_url) + '" alt="' + escapeHtml(item.name) + '" class="addon-card-img" loading="lazy" onerror="this.style.display=\'none\';if(this.nextElementSibling){this.nextElementSibling.style.display=\'flex\';}">' +
      '<div class="addon-card-placeholder" style="display:none;" aria-hidden="true"><span>' + icon + '</span></div>' +
    '</div>';
  }

  /* OS 84691 (aditamento) — a view pública continua sendo a fonte única.
     A guarda em catalog.js remove apenas os quatro itens do aditamento,
     por UUID/código/alias; o item R$ 70,00 permanece elegível. */
  function isBlockedAddon(addon) {
    var guard = window.BC_CATALOG_GUARD;
    return Boolean(guard && typeof guard.isBlocked === 'function' && guard.isBlocked(addon));
  }

  function isAddonEligible(addon) {
    if (!addon || addon.is_active !== true || addon.show_on_site !== true) return false;
    if (addon.excluded_at || isBlockedAddon(addon)) return false;
    return Boolean(addon.code || addon.name);
  }

  function isIncludedItem(addon) {
    return Boolean(addon && addon.sale_mode === 'incluso');
  }

  function getAddonMatchTokens(addon) {
    var code = slugify(addon.code || '');
    var nameSlug = slugify(addon.name || '');
    var tokens = [code, nameSlug].filter(Boolean);

    if (code === 'transporte-rodoviario' || code === 'onibus') {
      tokens.push('transporte-rodoviario', 'onibus', 'onibus-semi-leito-ida-e-volta', 'onibus-executivo');
    } else if (code === 'refeicoes') {
      tokens.push('refeicoes', 'almoco-e-jantar', 'passaporte-de-refeicoes-completas');
    } else if (code === 'aquaticas') {
      tokens.push('aquaticas', 'water-bike-ou-caiaque', 'atividades-aquaticas');
    }
    return tokens;
  }

  function findSelectedPackage(packageCode) {
    var target = slugify(packageCode);
    if (!target || !Array.isArray(loadedPackages)) return null;
    return loadedPackages.find(function (p) {
      return slugify(p.code) === target;
    }) || null;
  }

  function isAddonIncludedInPackage(addon, pkg) {
    if (!pkg || !Array.isArray(pkg.app_bdc2027_package_items)) return false;
    var addonTokens = getAddonMatchTokens(addon);

    return pkg.app_bdc2027_package_items.some(function (pkgItem) {
      if (!pkgItem || pkgItem.included === false) return false;
      var itemSlug = slugify(pkgItem.label || '');
      if (!itemSlug) return false;

      if (addonTokens.indexOf(itemSlug) !== -1) return true;
      // Correspondência parcial segura para nomes compostos (ex.: "Ônibus semi-leito" vs "Ônibus Semi-Leito (ida e volta)")
      return addonTokens.some(function (tok) {
        return tok.length >= 6 && (itemSlug.indexOf(tok) !== -1 || tok.indexOf(itemSlug) !== -1);
      });
    });
  }

  var ROOM_SHARE_CODE_RE = /^BDC-\d{5}$/;
  function normalizeRoomShareCode(value) {
    return String(value == null ? '' : value).trim().toUpperCase();
  }
  /* Lê ?codigo= na URL e guarda no estado (provisório até validar). Um
     código novo substitui o anterior e invalida a validação dele. Com
     quarto próprio escolhido o código não se aplica e é limpo. Mesmo
     padrão de hospedagem.js / resumo.js. */
  function readRoomShareCodeParam(state) {
    var st = state || {};
    /* Com quarto próprio escolhido o código não se aplica: limpa um
       código guardado e nunca guarda o da URL (o backend recusa
       lodging + room_share_code juntos). */
    if (st.lodging && st.lodging.innId) {
      if (window.BC_SALE_STATE && typeof window.BC_SALE_STATE.saveState === 'function' &&
          (st.roomShareCode || st.roomShareValidated)) {
        window.BC_SALE_STATE.saveState({ roomShareCode: null, roomShareValidated: null });
        return window.BC_SALE_STATE.getState();
      }
      return st;
    }
    var code = null;
    try {
      var params = new URLSearchParams(window.location.search || '');
      code = params.get('codigo');
    } catch (e) { code = null; }
    if (!code) return st;
    var norm = normalizeRoomShareCode(code);
    if (!ROOM_SHARE_CODE_RE.test(norm)) return st;
    if (st.roomShareCode === norm) return st;
    if (window.BC_SALE_STATE && typeof window.BC_SALE_STATE.saveState === 'function') {
      window.BC_SALE_STATE.saveState({ roomShareCode: norm, roomShareValidated: null });
      return window.BC_SALE_STATE.getState();
    }
    return st;
  }

  async function initAdicionais() {
    var state = window.BC_SALE_STATE ? window.BC_SALE_STATE.getState() : {};

    // Sincroniza pacote com a URL se necessário. Em acesso direto, carrega o
    // catálogo oficial para que preço e nome do pacote venham da fonte única.
    var params = new URLSearchParams(window.location.search);
    var pkgFromUrl = params.get('pacote');
    if (pkgFromUrl && (!state.packageCode || state.packageCode !== pkgFromUrl || !Number(state.basePrice))) {
      if (window.Catalog && typeof window.Catalog.carregar === 'function' &&
          typeof window.Catalog.formato === 'function' && !window.Catalog.formato(pkgFromUrl)) {
        await window.Catalog.carregar();
      }
      window.BC_SALE_STATE.setPackage(pkgFromUrl);
      state = window.BC_SALE_STATE.getState();
    }

    /* Código do quarto compartilhado (?codigo=BDC-12345, link do convite):
       lê na entrada e guarda no estado — viaja no sessionStorage pelas
       páginas do fluxo (adicionais → hospedagem → resumo). Depois da
       sincronização do pacote acima, para o código sobreviver a ela. */
    state = readRoomShareCodeParam(state);

    if (!state.packageCode) {
      /* Sem pacote o fluxo volta ao index — e o Home.render zera a venda
         (clearState). O código do link sobrevive levando-o na URL, para o
         index capturar de novo na entrada. */
      var indexUrl = './index.html#formatos';
      if (state.roomShareCode) indexUrl = './index.html?codigo=' + encodeURIComponent(state.roomShareCode) + '#formatos';
      if (window.BC_SOFT_NAV && typeof window.BC_SOFT_NAV.navigate === 'function') {
        window.BC_SOFT_NAV.navigate(indexUrl);
      } else {
        window.location.href = indexUrl;
      }
      return;
    }

    // Configura URL de retorno contextual
    /* Voltar (09/12/2026, regra nova do Max): no Essencial/Monte o Voltar
       volta DIRETO para o index, para escolher o pacote de novo — a venda
       é zerada por desenho (Home.render chama clearState()). No
       Experience/Confort o Voltar continua indo para a hospedagem, como
       antes. O destino é determinístico: o botão Voltar navega para este
       backUrl, nunca para "uma entrada atrás no histórico". A seta do
       navegador segue o mesmo destino (soft-nav-engine.js, popstate). */
    var isOptionalLodgingPkg = (state.packageCode === 'essencial' || state.packageCode === 'monte');
    var backUrl = isOptionalLodgingPkg
      ? './index.html#formatos'
      : './hospedagem.html?pacote=' + encodeURIComponent(state.packageCode);

    // Renderiza cabeçalho e stepper compartilhado
    if (window.BC_SALE_STATE && window.BC_SALE_STATE.renderFlowHeader) {
      window.BC_SALE_STATE.renderFlowHeader('flow-header-container', 'adicionais', backUrl);
    }

    // Atualiza resumo superior e barra inferior
    updateTopSummary(state);
    updateBottomSummary();

    // Carrega catálogo dinâmico oficial do Supabase
    loadRemoteAddons();

    // Botão de avançar: roteamento contextual (OS 84710 etapa 1)
    // - Essencial/Monte SEM o adicional Hospedagem (Q=0): vai DIRETO para
    //   o resumo — nunca para a hospedagem (09/12/2026: o desvio antigo
    //   deixava escolher a pousada sem comprar o adicional e o resumo a
    //   mostrava de graça). COM o adicional (Q>0) e sem hospedagem
    //   escolhida, continua indo para a hospedagem (comportamento atual).
    // - Confort/Experience: hospedagem inicial já definida; se usuário pediu
    //   acrescentar outra hospedagem/vaga, retorna a hospedagem.html.
    var btnAdvance = document.getElementById('btn-advance-review');
    if (btnAdvance && !btnAdvance.dataset.boundAdvance) {
      btnAdvance.dataset.boundAdvance = '1';
      btnAdvance.addEventListener('click', function () {
        var st = window.BC_SALE_STATE ? window.BC_SALE_STATE.getState() : {};
        var pkg = (st.packageCode || '').toLowerCase();
        var isOptionalLodging = (pkg === 'essencial' || pkg === 'monte');
        var wantsAddLodging = false;
        try { wantsAddLodging = sessionStorage.getItem('bc_add_lodging_intent') === '1'; } catch (e) { wantsAddLodging = false; }
        var lodgingDone = !!st.lodgingStepDone;
        var hasLodging = !!(st.lodging && st.lodging.innName);
        var lodgingAddonQty = 0;
        try {
          if (window.BC_SALE_STATE && typeof window.BC_SALE_STATE.lodgingAddonQty === 'function') {
            lodgingAddonQty = window.BC_SALE_STATE.lodgingAddonQty(st) || 0;
          }
        } catch (e) { lodgingAddonQty = 0; }

        var goToHospedagem = false;
        /* Sem adicional não há para onde ir na hospedagem: o cliente não
           comprou hospedagem, então o Avançar segue para o resumo. */
        if (isOptionalLodging && lodgingAddonQty > 0 && !hasLodging && !lodgingDone) {
          goToHospedagem = true;
        }
        /* A intenção de ir para a hospedagem só vale quando ainda não há
           pousada escolhida: se a pousada já foi escolhida (a intenção
           ficou para trás), o Avançar segue para o resumo. No
           Essencial/Monte a intenção só existe com o adicional comprado. */
        if (wantsAddLodging && !hasLodging && (!isOptionalLodging || lodgingAddonQty > 0)) {
          goToHospedagem = true;
          try { sessionStorage.removeItem('bc_add_lodging_intent'); } catch (e) {}
        }

        var target = goToHospedagem ? './hospedagem.html?pacote=' + encodeURIComponent(pkg) : './resumo.html';
        if (window.BC_SOFT_NAV && typeof window.BC_SOFT_NAV.navigate === 'function') {
          window.BC_SOFT_NAV.navigate(target);
        } else {
          window.location.href = target;
        }
      });
    }
  }

  function renderLoadingState() {
    var container = document.getElementById('addons-grid-container');
    if (!container) return;
    container.innerHTML = [1, 2, 3].map(function () {
      return '<article class="flow-addon-card" aria-busy="true" style="opacity:0.7;">' +
        '<div>' +
          '<span class="flow-mod-tag">Carregando...</span>' +
          '<div class="flow-addon-head" style="margin-top:0.65rem;">' +
            '<div style="height:20px;width:65%;background:rgba(255,255,255,0.08);border-radius:6px;"></div>' +
            '<div style="height:20px;width:24%;background:rgba(255,255,255,0.08);border-radius:6px;"></div>' +
          '</div>' +
          '<div style="height:38px;width:100%;margin-top:0.75rem;background:rgba(255,255,255,0.05);border-radius:8px;"></div>' +
        '</div>' +
        '<div style="margin-top:1rem;height:36px;width:100%;background:rgba(255,255,255,0.06);border-radius:8px;"></div>' +
      '</article>';
    }).join('');
  }

  function renderErrorState(message) {
    var container = document.getElementById('addons-grid-container');
    if (!container) return;
    container.innerHTML =
      '<div class="flow-empty-state" style="grid-column:1 / -1;padding:2rem;border-radius:16px;background:rgba(239,68,68,0.08);border:1px solid rgba(239,68,68,0.3);text-align:center;">' +
        '<p style="color:#fca5a5;font-weight:700;margin:0 0 0.5rem 0;">Não foi possível carregar os serviços adicionais.</p>' +
        '<p style="color:var(--muted,#94A3B8);font-size:0.88rem;margin:0 0 1rem 0;">' + escapeHtml(message || 'Verifique sua conexão e tente novamente.') + '</p>' +
        '<button type="button" class="btn btn-gold btn-sm" id="btn-retry-addons">Tentar novamente</button>' +
      '</div>';

    var retryBtn = document.getElementById('btn-retry-addons');
    if (retryBtn) {
      retryBtn.addEventListener('click', function () {
        loadRemoteAddons();
      });
    }
  }

  function renderEmptyState() {
    var container = document.getElementById('addons-grid-container');
    if (!container) return;
    container.innerHTML =
      '<div class="flow-empty-state" style="grid-column:1 / -1;padding:2rem;border-radius:16px;background:rgba(255,255,255,0.03);border:1px solid rgba(255,255,255,0.1);text-align:center;">' +
        '<p style="color:#FFF;font-weight:700;margin:0 0 0.35rem 0;">Nenhum serviço adicional avulso disponível no momento.</p>' +
        '<p style="color:var(--muted,#94A3B8);font-size:0.88rem;margin:0;">Você pode prosseguir normalmente para revisar e concluir sua compra.</p>' +
      '</div>';
  }

  async function loadRemoteAddons() {
    if (isLoading) return;
    isLoading = true;
    renderLoadingState();

    var baseUrl = (window.SUPABASE_URL || '').replace(/\/+$/, '');
    var anonKey = window.SUPABASE_ANON_KEY || '';


    if (!baseUrl || !anonKey) {
      isLoading = false;
      renderErrorState('Configuração do catálogo indisponível.');
      return;
    }

    var headers = {
      'apikey': anonKey,
      'Authorization': 'Bearer ' + anonKey,
      'Accept': 'application/json'
    };

    try {
      var responses = await Promise.all([
        fetch(baseUrl + '/rest/v1/app_bdc2027_vw_addons_public?select=*&order=sort_order.asc', { headers: headers }),
        fetch(baseUrl + '/rest/v1/app_bdc2027_packages?select=id,code,name,base_price,app_bdc2027_package_items(*)&order=sort_order.asc', { headers: headers })
      ]);

      if (!responses[0].ok) {
        throw new Error('Falha ao consultar o catálogo público oficial (HTTP ' + responses[0].status + ').');
      }
      if (!responses[1].ok) {
        throw new Error('Falha ao consultar inclusões dos pacotes (HTTP ' + responses[1].status + ').');
      }

      var addonsData = await responses[0].json();
      var packagesData = await responses[1].json();
      if (!Array.isArray(addonsData)) {
        throw new Error('O catálogo público não retornou uma lista válida.');
      }

      loadedPackages = Array.isArray(packagesData) ? packagesData : [];
      loadedAddons = addonsData.filter(isAddonEligible);

      var state = window.BC_SALE_STATE ? window.BC_SALE_STATE.getState() : {};
      if (window.BC_SALE_STATE && window.BC_SALE_STATE.sanitizeAddonState) {
        state = window.BC_SALE_STATE.sanitizeAddonState(state, loadedAddons);
      } else {
        state = reconcileSavedAddons(state, loadedAddons);
      }

      updateTopSummary(state);
      renderAddonsGrid(state);
      updateBottomSummary();
    } catch (err) {
      console.error('Erro ao carregar adicionais do Supabase:', err);
      renderErrorState(err && err.message ? err.message : 'Erro de comunicação com o servidor.');
    } finally {
      isLoading = false;
    }
  }

  function reconcileSavedAddons(state, eligibleAddons) {
    if (!window.BC_SALE_STATE) return state;
    if (window.BC_SALE_STATE.sanitizeAddonState) {
      return window.BC_SALE_STATE.sanitizeAddonState(state, eligibleAddons);
    }
    if (!Array.isArray(state.addons) || state.addons.length === 0) return state;

    // Fallback-local somente para builds sem a sanitização central: ainda assim
    // remove qualquer item que não esteja na view e qualquer item incluso.
    var nextAddons = state.addons.filter(function (saved) {
      if (isBlockedAddon(saved)) return false;
      return eligibleAddons.some(function (a) {
        return a.id === saved.id || slugify(a.code) === slugify(saved.code || saved.key);
      });
    }).filter(function (saved) {
      return !eligibleAddons.some(function (a) {
        return (a.id === saved.id || slugify(a.code) === slugify(saved.code || saved.key)) && isIncludedItem(a);
      });
    });
    if (nextAddons.length === state.addons.length) return state;
    return window.BC_SALE_STATE.saveState({ addons: nextAddons });
  }

  function updateTopSummary(state) {
    var pkgNameEl = document.getElementById('info-pkg-name');
    var pkgPriceEl = document.getElementById('info-pkg-price');
    var lodgingNameEl = document.getElementById('info-lodging-name');
    var wrapLodgingInvite = document.getElementById('wrap-lodging-invite');

    if (pkgNameEl) pkgNameEl.textContent = 'Pacote ' + (state.packageName || state.packageCode);
    if (pkgPriceEl) pkgPriceEl.textContent = 'R$ ' + Number(state.basePrice || 0).toLocaleString('pt-BR');

    if (lodgingNameEl) {
      if (state.lodging && state.lodging.innName) {
        var modText = state.lodging.mode === 'privativo' ? 'Quarto Privativo' : 'Quarto Coletivo';
        /* Mostra só o extra acima do crédito de R$ 350; tarifa coberta não soma nada. */
        var lodgingExtra = (window.BC_SALE_STATE && typeof window.BC_SALE_STATE.lodgingExtra === 'function')
          ? window.BC_SALE_STATE.lodgingExtra(state) : Number(state.lodging.price || 0);
        var paidLodgingAddon = window.BC_SALE_STATE && typeof window.BC_SALE_STATE.lodgingAddonQty === 'function'
          ? window.BC_SALE_STATE.lodgingAddonQty(state) > 0 : false;
        var priceText = lodgingExtra > 0 ? ' (+R$ ' + Number(lodgingExtra).toLocaleString('pt-BR') + ')'
          : (paidLodgingAddon ? ' (sem extra)' : ' (sem acréscimo)');
        lodgingNameEl.textContent = state.lodging.innName + ' • ' + modText + priceText;
        lodgingNameEl.style.color = 'var(--gold, #F4C400)';
        if (wrapLodgingInvite) wrapLodgingInvite.style.display = 'none';
      } else {
        lodgingNameEl.textContent = 'Hospedagem por conta própria';
        lodgingNameEl.style.color = 'var(--turq, #3FB8B0)';
        if (state.packageCode === 'essencial' || state.packageCode === 'monte') {
          if (wrapLodgingInvite) wrapLodgingInvite.style.display = 'block';
        } else {
          if (wrapLodgingInvite) wrapLodgingInvite.style.display = 'none';
        }
      }
    }
  }

  function renderAddonsGrid(state) {
    var container = document.getElementById('addons-grid-container');
    if (!container) return;

    if (!loadedAddons || loadedAddons.length === 0) {
      renderEmptyState();
      return;
    }

    var currentPkg = findSelectedPackage(state.packageCode);

    function buildPayload(item, isIncludedInPkg) {
      var preco = Number(item.price);
      if (!Number.isFinite(preco)) preco = 0;
      return {
        id: item.id,
        code: item.code,
        key: item.code,
        name: item.name,
        label: item.name,
        category: item.category || 'servico',
        price: preco,
        unitPrice: preco,
        quantity: 1,
        isExtra: isIncludedInPkg === true,
        includedInPackage: isIncludedInPkg === true
      };
    }

    var visibleAddons = loadedAddons.filter(function (item) { return !isBlockedAddon(item); });
    if (visibleAddons.length === 0) {
      renderEmptyState();
      return;
    }

    container.innerHTML = visibleAddons.map(function (item) {
      var safeId = escapeHtml(item.id);
      var safeCode = escapeHtml(item.code || item.name);
      var safeName = escapeHtml(item.name);
      var descricaoHtml = item.description
        ? '<p class="addon-description">' + escapeHtml(item.description) + '</p>'
        : '';

      // Itens sintéticos publicados: exibição informativa, sem preço, quantidade ou compra.
      if (isIncludedItem(item)) {
        return '<article class="flow-addon-card addon-included-card" id="card-addon-' + safeCode + '">' +
          renderAddonMediaHtml(item) +
          '<span class="addon-included-badge">Incluso no pacote</span>' +
          '<h3 class="flow-addon-title" title="' + safeName + '">' + safeName + '</h3>' +
          descricaoHtml +
          '<p class="addon-included-note">Já faz parte da sua experiência. Sem cobrança adicional.</p>' +
        '</article>';
      }

      var isIncludedInPkg = isAddonIncludedInPackage(item, currentPkg);
      var currentQty = window.BC_SALE_STATE && window.BC_SALE_STATE.getAddonQuantity
        ? window.BC_SALE_STATE.getAddonQuantity(item.code) : 0;
      currentQty = Number(currentQty) || 0;

      var preco = Number(item.price);
      var compravel = item.price_pending !== true && item.price !== null && item.price !== undefined &&
        Number.isFinite(preco) && preco > 0;

      /* Adicional Hospedagem (R$ 500) — 07/12/2026: não é um item avulso
         comum; é a porta de entrada para escolher a pousada. */
      if (slugify(item.code || '') === 'hospedagem') {
        var pkgIncludesLodging = window.BC_SALE_STATE && typeof window.BC_SALE_STATE.packageIncludesLodging === 'function'
          ? window.BC_SALE_STATE.packageIncludesLodging(state.packageCode) : false;
        if (pkgIncludesLodging) {
          return '<article class="flow-addon-card addon-included-card" id="card-addon-' + safeCode + '">' +
            renderAddonMediaHtml(item) +
            '<span class="addon-included-badge">Incluso no pacote</span>' +
            '<h3 class="flow-addon-title" title="' + safeName + '">' + safeName + '</h3>' +
            descricaoHtml +
            '<p class="addon-included-note">Sua hospedagem já está coberta pelo pacote. Escolha a pousada na etapa de hospedagem.</p>' +
            '<button type="button" class="btn btn-gold btn-sm btn-goto-lodging">Escolher pousada</button>' +
          '</article>';
        }
        /* Sem seletor de quantidade (Max, 12/12/2026): o adicional é
           para as pessoas do pedido. Só Adicionar — e, ativo, Escolher
           pousada + Remover. */
        var pessoasPedido = window.BC_SALE_STATE && typeof window.BC_SALE_STATE.ticketCount === 'function'
          ? window.BC_SALE_STATE.ticketCount(state) : 1;
        if (currentQty > 0) {
          return '<article class="flow-addon-card has-extra" id="card-addon-' + safeCode + '">' +
            renderAddonMediaHtml(item) +
            '<h3 class="flow-addon-title" title="' + safeName + '">' + safeName + '</h3>' +
            '<div class="flow-addon-price">' + formatBRL(preco) + '<small class="addon-price-unit">/ pessoa</small></div>' +
            descricaoHtml +
            '<p class="addon-inclusion-note">Adicional ativo para ' + pessoasPedido + (pessoasPedido === 1 ? ' pessoa' : ' pessoas') + ' do pedido — escolha sua pousada.</p>' +
            '<div class="addon-card-actions">' +
              '<button type="button" class="btn btn-gold btn-sm btn-goto-lodging">Escolher pousada</button>' +
              '<button type="button" class="btn btn-sm btn-remove-addon" data-addon-id="' + safeId + '" data-addon-key="' + safeCode + '">Remover</button>' +
            '</div>' +
          '</article>';
        }
        return '<article class="flow-addon-card" id="card-addon-' + safeCode + '">' +
          renderAddonMediaHtml(item) +
          '<h3 class="flow-addon-title" title="' + safeName + '">' + safeName + '</h3>' +
          '<div class="flow-addon-price">' + formatBRL(preco) + '<small class="addon-price-unit">/ pessoa</small></div>' +
          descricaoHtml +
          '<p class="addon-inclusion-note">Para ' + pessoasPedido + (pessoasPedido === 1 ? ' pessoa' : ' pessoas') + ' do pedido.</p>' +
          '<div class="addon-card-actions">' +
            '<button type="button" class="btn btn-gold btn-sm btn-add-addon" data-addon-id="' + safeId + '" data-addon-key="' + safeCode + '">Adicionar</button>' +
          '</div>' +
        '</article>';
      }
      /* Adicional Ônibus (transporte-rodoviario) — Max, 12/12/2026,
         opção 1: para as pessoas do pedido, sem seletor de quantidade,
         igual ao adicional Hospedagem. Experience/Confort/Essencial já
         incluem o ônibus: card de incluso, sem compra extra. No Monte,
         só Adicionar — e, ativo, Remover. O embarque (SP ou RJ) cada um
         responde no resumo. */
      if (slugify(item.code || '') === 'transporte-rodoviario' && compravel) {
        var pkgIncludesBus = window.BC_SALE_STATE && typeof window.BC_SALE_STATE.packageIncludesBus === 'function'
          ? window.BC_SALE_STATE.packageIncludesBus(state.packageCode) : false;
        if (pkgIncludesBus) {
          return '<article class="flow-addon-card addon-included-card" id="card-addon-' + safeCode + '">' +
            renderAddonMediaHtml(item) +
            '<span class="addon-included-badge">Incluso no pacote</span>' +
            '<h3 class="flow-addon-title" title="' + safeName + '">' + safeName + '</h3>' +
            descricaoHtml +
            '<p class="addon-included-note">Seu ônibus ida e volta já está no pacote. No resumo você escolhe o embarque: SP ou RJ.</p>' +
          '</article>';
        }
        var pessoasOnibus = window.BC_SALE_STATE && typeof window.BC_SALE_STATE.ticketCount === 'function'
          ? window.BC_SALE_STATE.ticketCount(state) : 1;
        if (currentQty > 0) {
          return '<article class="flow-addon-card has-extra" id="card-addon-' + safeCode + '">' +
            renderAddonMediaHtml(item) +
            '<h3 class="flow-addon-title" title="' + safeName + '">' + safeName + '</h3>' +
            '<div class="flow-addon-price">' + formatBRL(preco) + '<small class="addon-price-unit">/ pessoa</small></div>' +
            descricaoHtml +
            '<p class="addon-inclusion-note">Adicional ativo para ' + pessoasOnibus + (pessoasOnibus === 1 ? ' pessoa' : ' pessoas') + ' do pedido — no resumo, cada um escolhe o embarque: SP ou RJ.</p>' +
            '<div class="addon-card-actions">' +
              '<button type="button" class="btn btn-sm btn-remove-addon" data-addon-id="' + safeId + '" data-addon-key="' + safeCode + '">Remover</button>' +
            '</div>' +
          '</article>';
        }
        return '<article class="flow-addon-card" id="card-addon-' + safeCode + '">' +
          renderAddonMediaHtml(item) +
          '<h3 class="flow-addon-title" title="' + safeName + '">' + safeName + '</h3>' +
          '<div class="flow-addon-price">' + formatBRL(preco) + '<small class="addon-price-unit">/ pessoa</small></div>' +
          descricaoHtml +
          '<p class="addon-inclusion-note">Para ' + pessoasOnibus + (pessoasOnibus === 1 ? ' pessoa' : ' pessoas') + ' do pedido.</p>' +
          '<div class="addon-card-actions">' +
            '<button type="button" class="btn btn-gold btn-sm btn-add-addon" data-addon-id="' + safeId + '" data-addon-key="' + safeCode + '">Adicionar</button>' +
          '</div>' +
        '</article>';
      }
      var cardClass = 'flow-addon-card' + (currentQty > 0 ? ' has-extra' : '');
      var inclusionHtml = isIncludedInPkg
        ? '<p class="addon-inclusion-note">Já incluso no pacote<br>Comprar extra?</p>'
        : '';
      var priceHtml = compravel
        ? '<div class="flow-addon-price" title="' + escapeHtml(formatBRL(preco) + ' / pessoa') + '">' +
            formatBRL(preco) + '<small class="addon-price-unit">/ pessoa</small>' +
          '</div>'
        : '<div class="flow-addon-price addon-price-pending">Sob consulta</div>';
      var actionsHtml = compravel
        ? '<div class="addon-card-actions">' +
            '<div class="addon-qty" role="group" aria-label="Quantidade de ' + safeName + '">' +
              '<button type="button" class="addon-qty-btn" data-addon-action="dec" data-addon-id="' + safeId + '" data-addon-key="' + safeCode + '" aria-label="Diminuir quantidade de ' + safeName + '"' + (currentQty <= 0 ? ' disabled' : '') + '>-</button>' +
              '<span class="addon-qty-val" aria-live="polite">' + currentQty + '</span>' +
              '<button type="button" class="addon-qty-btn" data-addon-action="inc" data-addon-id="' + safeId + '" data-addon-key="' + safeCode + '" aria-label="Aumentar quantidade de ' + safeName + '">+</button>' +
            '</div>' +
            '<button type="button" class="btn btn-gold btn-sm btn-add-addon" data-addon-id="' + safeId + '" data-addon-key="' + safeCode + '">Adicionar</button>' +
          '</div>'
        : '<p class="addon-unavailable">Disponibilidade informada no checkout.</p>';

      return '<article class="' + cardClass + '" id="card-addon-' + safeCode + '">' +
        renderAddonMediaHtml(item) +
        '<h3 class="flow-addon-title" title="' + safeName + '">' + safeName + '</h3>' +
        priceHtml +
        descricaoHtml +
        inclusionHtml +
        actionsHtml +
      '</article>';
    }).join('');

    container.querySelectorAll('.btn-goto-lodging').forEach(function (btn) {
      btn.addEventListener('click', function (e) {
        e.stopPropagation();
        var target = './hospedagem.html?pacote=' + encodeURIComponent(state.packageCode || '');
        if (window.BC_SOFT_NAV && typeof window.BC_SOFT_NAV.navigate === 'function') {
          window.BC_SOFT_NAV.navigate(target);
        } else {
          window.location.href = target;
        }
      });
    });

    /* Remover adicional por pessoa: Hospedagem tira o adicional e a
       hospedagem escolhida junto; Ônibus tira só o adicional (sem
       seletor, é o caminho de desmarcar nos dois). */
    container.querySelectorAll('.btn-remove-addon').forEach(function (btn) {
      btn.addEventListener('click', function (e) {
        e.stopPropagation();
        if (!window.BC_SALE_STATE) return;
        var removeKey = btn.getAttribute('data-addon-key') || '';
        if (slugify(removeKey) === 'hospedagem') {
          try { sessionStorage.removeItem('bc_add_lodging_intent'); } catch (err) {}
          if (window.BC_SALE_STATE.removeAddonByCode) window.BC_SALE_STATE.removeAddonByCode('hospedagem');
          if (window.BC_SALE_STATE.removeLodging) window.BC_SALE_STATE.removeLodging();
        } else if (window.BC_SALE_STATE.removeAddonByCode) {
          window.BC_SALE_STATE.removeAddonByCode(removeKey);
        }
        var stRemoved = window.BC_SALE_STATE.getState();
        renderAddonsGrid(stRemoved);
        updateTopSummary(stRemoved);
        updateBottomSummary();
      });
    });

    container.querySelectorAll('.btn-add-addon, .addon-qty-btn').forEach(function (btn) {
      btn.addEventListener('click', function (e) {
        e.stopPropagation();
        if (btn.disabled) return;

        var id = btn.getAttribute('data-addon-id');
        var key = btn.getAttribute('data-addon-key');
        var addon = loadedAddons.find(function (a) {
          return (id && a.id === id) || a.code === key;
        });
        if (!addon || isIncludedItem(addon) || addon.price_pending === true ||
            addon.price === null || addon.price === undefined || !Number.isFinite(Number(addon.price)) ||
            !window.BC_SALE_STATE || !window.BC_SALE_STATE.changeAddonUnits) return;

        /* Adicional Hospedagem (Essencial/Monte), sem seletor de
           quantidade (Max, 12/12/2026): Adicionar compra para as pessoas
           do pedido (quantidade = ingressos) e leva direto para a
           escolha da pousada. Remover é o botão próprio do card ativo. */
        if (slugify(addon.code || '') === 'hospedagem' && !isAddonIncludedInPackage(addon, findSelectedPackage(state.packageCode))) {
          var qtyBeforeHosp = window.BC_SALE_STATE.getAddonQuantity(addon.code);
          if (qtyBeforeHosp > 0) return;
          window.BC_SALE_STATE.changeAddonUnits(buildPayload(addon, false), 1);
          try { sessionStorage.setItem('bc_add_lodging_intent', '1'); } catch (err) {}
          var targetHosp = './hospedagem.html?pacote=' + encodeURIComponent(state.packageCode || '');
          if (window.BC_SOFT_NAV && typeof window.BC_SOFT_NAV.navigate === 'function') {
            window.BC_SOFT_NAV.navigate(targetHosp);
          } else {
            window.location.href = targetHosp;
          }
          return;
        }

        var delta = btn.getAttribute('data-addon-action') === 'dec' ? -1 : 1;
        var included = isAddonIncludedInPackage(addon, findSelectedPackage(state.packageCode));
        window.BC_SALE_STATE.changeAddonUnits(buildPayload(addon, included), delta);

        var updatedState = window.BC_SALE_STATE.getState();
        if (window.BC_SALE_STATE.sanitizeAddonState) {
          updatedState = window.BC_SALE_STATE.sanitizeAddonState(updatedState, loadedAddons);
        }
        renderAddonsGrid(updatedState);
        updateBottomSummary();
      });
    });
  }

  function updateBottomSummary() {
    var state = window.BC_SALE_STATE ? window.BC_SALE_STATE.getState() : {};
    var pkgNameEl = document.getElementById('summary-pkg-name');
    var lodgingStatusEl = document.getElementById('summary-lodging-status');
    var addonsStatusEl = document.getElementById('summary-addons-status');
    var totalValEl = document.getElementById('summary-total-val');
    var subtotalDisplayEl = document.getElementById('pkg-subtotal-display');

    if (pkgNameEl) pkgNameEl.textContent = state.packageName || state.packageCode || '—';

    if (lodgingStatusEl) {
      if (state.lodging && state.lodging.innName) {
        lodgingStatusEl.textContent = state.lodging.innName;
        lodgingStatusEl.style.color = 'var(--gold, #F4C400)';
      } else {
        lodgingStatusEl.innerHTML = '<span class="flow-desktop-text">Por conta própria</span><span class="flow-mobile-text">Nenhum</span>';
        lodgingStatusEl.style.color = 'var(--turq, #3FB8B0)';
      }
    }

    var addonsList = Array.isArray(state.addons) ? state.addons : [];
    var addonUnits = addonsList.reduce(function (sum, item) {
      var qty = Number(item.quantity || 1);
      return sum + (Number.isFinite(qty) && qty > 0 ? qty : 1);
    }, 0);
    if (addonsStatusEl) {
      addonsStatusEl.innerHTML = '<span class="flow-desktop-text">' + addonUnits + ' selecionado' + (addonUnits === 1 ? '' : 's') + '</span><span class="flow-mobile-text">' + addonUnits + '</span>';
    }

    if (window.BC_SALE_STATE) {
      var total = window.BC_SALE_STATE.calculateTotal(state);
      if (totalValEl) totalValEl.textContent = 'R$ ' + total.toLocaleString('pt-BR');
      if (subtotalDisplayEl) subtotalDisplayEl.textContent = 'R$ ' + total.toLocaleString('pt-BR');
    }
  }

  window.BC_INIT_ADICIONAIS = initAdicionais;

})();
