/* ============================================================
   HOSPEDAGEM OFICIAL — Bachatas do Caribe 2027
   ------------------------------------------------------------
   Consome app_bdc2027_public_lodging, gerencia modalidade
   (coletivo/privativo), perfis e integra com BC_SALE_STATE.
   ============================================================ */
(function () {
  'use strict';

  var currentMode = null; // null | 'coletivo' | 'privativo'
  var currentProfile = 'feminino'; // 'feminino' | 'masculino' | 'misto'
  var loadedInns = [];
  var lodgingReady = false;
  var pendingScrollAfterLoad = false;
  var profilePulseTimer = null;
  var profilePulseTimeout = null;
  var profilePulseIndex = 0;
  var cardPulseTimers = [];
  var cardPulseIndex = 0;

  document.addEventListener('DOMContentLoaded', initHospedagem);

  async function initHospedagem() {
    // 1. Renderiza cabeçalho e stepper compartilhado
    if (window.BC_SALE_STATE && window.BC_SALE_STATE.renderFlowHeader) {
      window.BC_SALE_STATE.renderFlowHeader('flow-header-container', 'hospedagem', './index.html#formatos');
    }

    // 2. Sincroniza pacote com a URL ou estado
    var state = window.BC_SALE_STATE ? window.BC_SALE_STATE.getState() : {};
    var params = new URLSearchParams(window.location.search);
    /* Sem ?pacote= na URL (ex.: Voltar dos adicionais), usa o pacote já
       escolhido; só vai para a inicial se não houver pacote nenhum. */
    var pkgFromUrl = params.get('pacote') || (state.packageCode || null);

    /* O catálogo remoto precisa estar carregado antes de registrar o pacote:
       sem ele o preço base volta 0 (ex.: aba atualizada ou link direto).
       Mesmo padrão já usado em adicionais.js. */
    if (pkgFromUrl && window.Catalog && typeof window.Catalog.carregar === 'function' &&
        typeof window.Catalog.formato === 'function' && !window.Catalog.formato(pkgFromUrl)) {
      try { await window.Catalog.carregar(); } catch (e) {}
    }

    if (pkgFromUrl && (!state.packageCode || state.packageCode !== pkgFromUrl || !state.basePrice)) {
      /* setPackage devolve a URL da próxima página, não o estado: relê o
         estado depois de registrar (a atribuição direta quebrava o init em
         acesso direto, porque string não tem packageCode). */
      window.BC_SALE_STATE.setPackage(pkgFromUrl);
      state = window.BC_SALE_STATE.getState();
    }

    if (!state.packageCode) {
      if (window.BC_SOFT_NAV && typeof window.BC_SOFT_NAV.navigate === 'function') {
        window.BC_SOFT_NAV.navigate('./index.html#formatos');
      } else {
        window.location.href = './index.html#formatos';
      }
      return;
    }

    // 3. Atualiza Banner do Pacote e Resumo Inferior
    updatePackageBanner(state);
    updateSummaryBar();

    // 4. Configura ouvintes dos seletores de modalidade
    setupModalityListeners();

    // 5. Configura botões de avançar/pular
    setupNavigationButtons();

    // 6. Carrega pousadas homologadas da view pública
    await loadPublicLodging();
  }

  function updatePackageBanner(state) {
    var titleEl = document.getElementById('pkg-title-display');
    var descEl = document.getElementById('pkg-desc-display');
    var priceEl = document.getElementById('pkg-price-display');

    if (titleEl) titleEl.textContent = 'Pacote ' + (state.packageName || state.packageCode);
    if (priceEl) priceEl.textContent = 'R$ ' + Number(state.basePrice || 0).toLocaleString('pt-BR');
    if (descEl) {
      if (state.packageCode === 'experience') {
        descEl.textContent = 'Experiência máxima em Araçatiba com passaporte de refeições e acesso VIP.';
      } else if (state.packageCode === 'confort') {
        descEl.textContent = 'Conforto e comodidade com hospedagem oficial nas pousadas credenciadas.';
      } else {
        descEl.textContent = 'Selecione sua hospedagem oficial homologada pela curadoria do evento.';
      }
    }
  }

  function prefersReducedMotion() {
    return !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  }

  function formatMoney(value) {
    return 'R$ ' + Number(value).toLocaleString('pt-BR');
  }

  /* Regra de hospedagem (07/12/2026): o pacote já cobre R$ 350 por pessoa
     (Experience/Confort no preço base; Essencial/Monte no adicional de
     R$ 500). O card mostra só o extra acima disso; tarifa coberta aparece
     como "Incluso no pacote". No privativo o preço do tier é o total do
     quarto, então o crédito é 350 x hóspedes. */
  function lodgingExtraFor(listedPrice, persons) {
    var listed = Number(listedPrice || 0);
    if (!Number.isFinite(listed) || listed <= 0) return 0;
    return Math.max(0, listed - 350 * Math.max(1, Number(persons || 1) || 1));
  }

  function extraPriceDisplay(listedPrice, persons, unitSuffix) {
    var extra = lodgingExtraFor(listedPrice, persons);
    if (extra <= 0) {
      return { display: 'Incluso no pacote', unit: '', info: 'Tarifa coberta pelo seu pacote', extra: 0 };
    }
    return { display: formatMoney(extra), unit: unitSuffix, info: 'Diferença acima da tarifa do pacote', extra: extra };
  }

  /* Le somente os tiers cadastrados. Nenhum preço ou capacidade é inferido. */
  function normalizePrivateTiers(raw) {
    var found = [];
    if (!raw) return found;

    if (Array.isArray(raw)) {
      raw.forEach(function (t) {
        if (!t || typeof t !== 'object') return;
        var g = Number(t.guests != null ? t.guests : (t.occupancy != null ? t.occupancy : t.key));
        var p = Number(t.price != null ? t.price : t.value);
        if (g > 0 && isFinite(g) && isFinite(p) && p > 0) found.push({ guests: g, price: p });
      });
    } else if (typeof raw === 'object') {
      Object.keys(raw).forEach(function (k) {
        var g = Number(k);
        var v = raw[k];
        var p = (v && typeof v === 'object') ? Number(v.price != null ? v.price : v.value) : Number(v);
        if (g > 0 && isFinite(p) && p > 0) found.push({ guests: g, price: p });
      });
    }

    var seen = {};
    var result = [];
    found.forEach(function (t) {
      var key = String(t.guests);
      if (seen[key]) return;
      seen[key] = true;
      result.push(t);
    });
    result.sort(function (a, b) { return a.guests - b.guests; });
    return result;
  }

  /* Pulso dos perfis: um por vez, sequencial, parado na escolha. */
  function stopProfilePulse() {
    if (profilePulseTimer) {
      window.clearInterval(profilePulseTimer);
      profilePulseTimer = null;
    }
    if (profilePulseTimeout) {
      window.clearTimeout(profilePulseTimeout);
      profilePulseTimeout = null;
    }
    document.querySelectorAll('.flow-profile-pill.is-pulsing').forEach(function (el) {
      el.classList.remove('is-pulsing');
    });
  }

  function startProfilePulse() {
    stopProfilePulse();
    if (prefersReducedMotion()) return;
    var pills = document.querySelectorAll('.flow-profile-pill');
    if (!pills.length) return;
    profilePulseIndex = 0;
    profilePulseTimer = window.setInterval(function () {
      pills.forEach(function (p) { p.classList.remove('is-pulsing'); });
      var pill = pills[profilePulseIndex % pills.length];
      profilePulseIndex += 1;
      if (!pill) return;
      pill.classList.add('is-pulsing');
      if (profilePulseTimeout) window.clearTimeout(profilePulseTimeout);
      profilePulseTimeout = window.setTimeout(function () {
        pill.classList.remove('is-pulsing');
        profilePulseTimeout = null;
      }, 700);
    }, 3000);
  }

  /* Pulso dos mini cards: só depois da entrada lateral de 1.650 ms. */
  function stopCardPulse() {
    cardPulseTimers.forEach(function (t) { window.clearTimeout(t); });
    cardPulseTimers = [];
    ['mod-card-collective', 'mod-card-private'].forEach(function (id) {
      var el = document.getElementById(id);
      if (el) el.classList.remove('is-pulsing');
    });
  }

  function startCardPulseAfterEntrance() {
    stopCardPulse();
    if (prefersReducedMotion()) return;
    var ids = ['mod-card-private', 'mod-card-collective'];
    // Entrada: 240 ms de defasagem + 1.650 ms = 1.890 ms. Folga de 60 ms.
    cardPulseTimers.push(window.setTimeout(function () {
      cardPulseIndex = 0;
      cardPulseTimers.push(window.setInterval(function () {
        ids.forEach(function (id) {
          var el = document.getElementById(id);
          if (el) el.classList.remove('is-pulsing');
        });
        var el = document.getElementById(ids[cardPulseIndex % ids.length]);
        cardPulseIndex += 1;
        if (!el) return;
        el.classList.add('is-pulsing');
        cardPulseTimers.push(window.setTimeout(function () { el.classList.remove('is-pulsing'); }, 780));
      }, 3000));
    }, 1950));
  }

  function clearLodgingPulseTimers() {
    stopCardPulse();
    stopProfilePulse();
  }

  window.addEventListener('pagehide', clearLodgingPulseTimers);
  window.addEventListener('beforeunload', clearLodgingPulseTimers);

  /* Rola até a divisão entre modalidade e pousadas, com folga do cabeçalho fixo. */
  function scrollToInnsBoundary() {
    var section = document.querySelector('.flow-inns-section');
    if (!section || !section.getBoundingClientRect) return;
    var headerOffset = 0;
    var capsule = document.querySelector('.capsule-header-wrapper');
    if (capsule) headerOffset = capsule.getBoundingClientRect().height + 18;
    var y = section.getBoundingClientRect().top + window.pageYOffset - headerOffset - 12;
    if (y < 0) y = 0;
    window.scrollTo({
      top: y,
      behavior: prefersReducedMotion() ? 'auto' : 'smooth'
    });
  }

  /* Grava a modalidade e o identificador canonico da pousada no estado unico
     da venda. publicLodgingId e innId guardam app_bdc2027_public_lodging.id
     (= owner_registrations.id). room_id nao entra: o backend resolve o quarto
     a partir da inscricao aprovada e da tarifa homologada. */
  function persistLodgingMode(mode, profileComplete) {
    if (!window.BC_SALE_STATE || !window.BC_SALE_STATE.saveState) return;
    var st = window.BC_SALE_STATE.getState() || {};
    var lod = st.lodging || {};
    var sameMode = !!lod.mode && lod.mode === mode;
    var profile = (mode === 'coletivo') ? (profileComplete ? currentProfile : null) : null;
    var canonicalId = sameMode ? (lod.publicLodgingId || lod.innId || null) : null;
    var occupancy = sameMode
      ? Math.max(1, Number(lod.occupancy || lod.guestsCount || 1) || 1)
      : 1;
    window.BC_SALE_STATE.saveState({
      lodging: {
        mode: mode,
        profile: profile,
        bookingMode: mode === 'privativo' ? 'private' : 'shared',
        occupancy: occupancy,
        innId: canonicalId,
        publicLodgingId: canonicalId,
        innName: sameMode ? (lod.innName || null) : null,
        guestsCount: sameMode ? (lod.guestsCount || occupancy) : 1,
        price: sameMode ? (lod.price || 0) : 0,
        isBlueSeal: sameMode ? !!lod.isBlueSeal : false
      }
    });
  }

  function setupModalityListeners() {
    var cardCollective = document.getElementById('mod-card-collective');
    var cardPrivate = document.getElementById('mod-card-private');
    var wrapProfiles = document.getElementById('wrap-collective-profiles');

    function applyModeSelection(mode, clearIncompatible, shouldScroll, persistMode, profileComplete) {
      currentMode = mode;
      if (clearIncompatible && window.BC_SALE_STATE) {
        var st = window.BC_SALE_STATE.getState();
        if (st && st.lodging && st.lodging.mode && st.lodging.mode !== mode) {
          window.BC_SALE_STATE.removeLodging();
        }
      }
      if (persistMode) persistLodgingMode(mode, !!profileComplete);

      if (cardCollective) {
        var isCol = (mode === 'coletivo');
        cardCollective.classList.toggle('is-selected', isCol);
        cardCollective.setAttribute('aria-pressed', isCol ? 'true' : 'false');
      }
      if (cardPrivate) {
        var isPriv = (mode === 'privativo');
        cardPrivate.classList.toggle('is-selected', isPriv);
        cardPrivate.setAttribute('aria-pressed', isPriv ? 'true' : 'false');
      }

      /* Apresentacao suave das subopcoes; a regra de limpeza incompativel
         continua exatamente a mesma de applyModeSelection. */
      function revealSuboptions(el, show) {
        if (!el) return;
        el.style.display = show ? 'block' : 'none';
        el.classList.remove('is-revealing');
        if (show) {
          void el.offsetWidth;
          el.classList.add('is-revealing');
        }
      }
      revealSuboptions(wrapProfiles, mode === 'coletivo');

      // Seleção interrompe os pulsos de orientação.
      stopCardPulse();
      if (mode === 'coletivo') startProfilePulse(); else stopProfilePulse();

      renderInnsList();
      updateSummaryBar();

      if (shouldScroll) {
        if (lodgingReady) {
          window.requestAnimationFrame(function () {
            window.requestAnimationFrame(scrollToInnsBoundary);
          });
        } else {
          pendingScrollAfterLoad = true;
        }
      }
    }

    // Restaura modalidade somente se já existir escolha salva no carrinho
    var initialState = window.BC_SALE_STATE ? window.BC_SALE_STATE.getState() : {};
    if (initialState && initialState.lodging && initialState.lodging.mode) {
      if (initialState.lodging.mode === 'coletivo' && initialState.lodging.profile) {
        currentProfile = initialState.lodging.profile;
        document.querySelectorAll('.flow-profile-pill').forEach(function (b) {
          b.classList.toggle('is-active', b.getAttribute('data-profile') === currentProfile);
        });
      }
      applyModeSelection(initialState.lodging.mode, false, false, false, false);
    }

    if (cardCollective && cardPrivate) {
      cardCollective.addEventListener('click', function () {
        applyModeSelection('coletivo', true, false, true, false);
      });
      cardCollective.addEventListener('keydown', function (e) {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          applyModeSelection('coletivo', true, false, true, false);
        }
      });

      cardPrivate.addEventListener('click', function () {
        applyModeSelection('privativo', true, true, true, false);
      });
      cardPrivate.addEventListener('keydown', function (e) {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          applyModeSelection('privativo', true, true, true, false);
        }
      });
    }

    // Perfis coletivos
    var profileButtons = document.querySelectorAll('.flow-profile-pill');
    profileButtons.forEach(function (btn) {
      btn.addEventListener('click', function (e) {
        e.stopPropagation();
        stopProfilePulse();
        profileButtons.forEach(function (b) { b.classList.remove('is-active'); });
        btn.classList.add('is-active');
        currentProfile = btn.getAttribute('data-profile') || 'feminino';
        persistLodgingMode('coletivo', true);
        updateSummaryBar();
        renderInnsList();
        if (lodgingReady) {
          window.requestAnimationFrame(function () {
            window.requestAnimationFrame(scrollToInnsBoundary);
          });
        } else {
          pendingScrollAfterLoad = true;
        }
      });
    });

    // Os pulsos dos cards começam após a animação de entrada, não antes.
    startCardPulseAfterEntrance();
  }

  function setupNavigationButtons() {
    var skipTop = document.getElementById('btn-skip-lodging-top');
    var continueEmpty = document.getElementById('btn-continue-no-lodging');
    var bottomAdvance = document.getElementById('btn-bottom-advance');

    function advanceWithoutLodging() {
      if (window.BC_SALE_STATE) {
        window.BC_SALE_STATE.removeLodging();
        /* Sem pousada, o adicional Hospedagem (R$ 500) também sai: o cliente
           não paga por uma hospedagem que não escolheu. */
        if (typeof window.BC_SALE_STATE.removeAddonByCode === 'function') {
          window.BC_SALE_STATE.removeAddonByCode('hospedagem');
        }
        try { sessionStorage.removeItem('bc_add_lodging_intent'); } catch (e) {}
        if (typeof window.BC_SALE_STATE.saveState === 'function') {
          window.BC_SALE_STATE.saveState({ lodgingStepDone: true });
        }
      }
      if (window.BC_SOFT_NAV && typeof window.BC_SOFT_NAV.navigate === 'function') {
        window.BC_SOFT_NAV.navigate('./adicionais.html');
      } else {
        window.location.href = './adicionais.html';
      }
    }

    if (skipTop) skipTop.addEventListener('click', advanceWithoutLodging);
    if (continueEmpty) continueEmpty.addEventListener('click', advanceWithoutLodging);

    if (bottomAdvance) {
      bottomAdvance.addEventListener('click', function () {
        if (window.BC_SALE_STATE && typeof window.BC_SALE_STATE.saveState === 'function') {
          window.BC_SALE_STATE.saveState({ lodgingStepDone: true });
        }
        if (window.BC_SOFT_NAV && typeof window.BC_SOFT_NAV.navigate === 'function') {
          window.BC_SOFT_NAV.navigate('./adicionais.html');
        } else {
          window.location.href = './adicionais.html';
        }
      });
    }
  }

  async function loadPublicLodging() {
    var loadingEl = document.getElementById('inns-loading-state');
    var emptyEl = document.getElementById('inns-empty-state');
    var containerEl = document.getElementById('inns-container');

    try {
      var client = window.BC_SALE_STATE ? window.BC_SALE_STATE.getAuthClient() : null;
      if (!client) throw new Error('Cliente Supabase não inicializado.');

      var res = await client
        .from('app_bdc2027_public_lodging')
        .select('*');

      if (loadingEl) loadingEl.style.display = 'none';

      if (res.error) {
        console.warn('Erro ao consultar view pública de hospedagem:', res.error);
        if (emptyEl) emptyEl.style.display = 'block';
        return;
      }

      loadedInns = Array.isArray(res.data) ? res.data : [];

      if (loadedInns.length === 0) {
        // Estado Vazio Honesto Canônico
        if (emptyEl) emptyEl.style.display = 'block';
        if (containerEl) containerEl.style.display = 'none';
      } else {
        if (emptyEl) emptyEl.style.display = 'none';
        if (containerEl) containerEl.style.display = 'flex';
        renderInnsList();
      }
    } catch (err) {
      console.warn('Falha na requisição de hospedagem:', err);
      if (loadingEl) loadingEl.style.display = 'none';
      if (emptyEl) emptyEl.style.display = 'block';
    } finally {
      lodgingReady = true;
      if (pendingScrollAfterLoad) {
        pendingScrollAfterLoad = false;
        window.requestAnimationFrame(function () {
          window.requestAnimationFrame(scrollToInnsBoundary);
        });
      }
    }
  }

  /* Tela da pousada (07/12/2026): cada pousada tem sua própria tela, estilo
     booking.com — fotos, descrição e detalhes do cadastro; a seleção acontece
     lá dentro. Na lista ficam só foto de capa, descrição e (no coletivo) o
     preço; no privativo não aparece valor na lista, porque o quarto é
     escolhido na tela da pousada. */
  var currentDetailInn = null;
  var currentDetailPrice = 0;
  var currentDetailGuests = 1;
  var STORAGE_MEDIA_BASE = 'https://dsiyqphktrpjohzpixyx.supabase.co/storage/v1/object/public/event-media/';

  function escHtml(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  function resolvePhotoUrl(p) {
    if (!p) return '';
    var s = String(p);
    if (s.indexOf('http') === 0) return s;
    return STORAGE_MEDIA_BASE + s.replace(/^\/+/, '');
  }

  function innGalleryPhotos(inn) {
    var list = [];
    function push(url) {
      if (!url) return;
      if (list.indexOf(url) === -1) list.push(url);
    }
    push(inn.cover_photo_url || '');
    var gallery = Array.isArray(inn.gallery_photos) ? inn.gallery_photos : [];
    gallery.forEach(function (p) { push(resolvePhotoUrl(p)); });
    if (!list.length) list.push('../img-videos/fotos-gerais/ilha-grande-mar.jpg');
    return list;
  }

  function innAmenities(inn) {
    var seen = {};
    var out = [];
    var rooms = Array.isArray(inn.rooms_configuration) ? inn.rooms_configuration : [];
    rooms.forEach(function (room) {
      (Array.isArray(room.amenities) ? room.amenities : []).forEach(function (a) {
        var key = String(a || '').trim();
        if (key && !seen[key]) { seen[key] = true; out.push(key); }
      });
    });
    return out;
  }

  function bedLabel(bed) {
    if (!bed || typeof bed !== 'object') return '';
    var type = String(bed.bed_type || '').toLowerCase();
    var qty = Number(bed.quantity || 1) || 1;
    var name = type === 'casal' ? 'cama de casal'
      : type === 'solteiro' ? 'cama de solteiro'
      : type === 'beliche' ? 'beliche'
      : (type || 'cama');
    return qty + ' ' + name + (qty > 1 ? 's' : '');
  }

  /* Seleção da pousada (antes inline no botão da lista; agora na tela da pousada). */
  function selectInn(inn, priceNum, guestsCount) {
    if (!window.BC_SALE_STATE || !inn) return;
    window.BC_SALE_STATE.setLodging({
      mode: currentMode,
      profile: currentMode === 'coletivo' ? currentProfile : null,
      bookingMode: currentMode === 'coletivo' ? 'shared' : 'private',
      occupancy: guestsCount,
      guestsCount: guestsCount,
      /* Chave canonica da escolha publica; o quarto operacional e
         derivado no backend, sem UUID inventado no navegador. */
      innId: inn.id,
      publicLodgingId: inn.id,
      innName: inn.name,
      isBlueSeal: !!inn.is_blue_seal,
      price: priceNum
    });
    if (typeof window.BC_SALE_STATE.saveState === 'function') {
      window.BC_SALE_STATE.saveState({ lodgingStepDone: true });
    }
    if (window.BC_SOFT_NAV && typeof window.BC_SOFT_NAV.navigate === 'function') {
      window.BC_SOFT_NAV.navigate('./adicionais.html');
    } else {
      window.location.href = './adicionais.html';
    }
  }

  function renderInnsList() {
    var containerEl = document.getElementById('inns-container');
    if (!containerEl || loadedInns.length === 0) return;
    currentDetailInn = null;

    if (!currentMode) {
      containerEl.innerHTML = '<div class="flow-empty-box" style="margin:1rem auto;padding:1.75rem 1.25rem;width:100%;">' +
        '<div class="flow-empty-icon">🏝️</div>' +
        '<h3 class="flow-empty-title">Escolha sua modalidade acima</h3>' +
        '<p class="flow-empty-desc">Selecione entre <strong>Privativo</strong> ou <strong>Compartilhado</strong> para visualizar as opções disponíveis em Araçatiba.</p>' +
      '</div>';
      return;
    }

    // 1. Filtra estritamente pela modalidade ativa conforme homologado pela curadoria
    var innsToRender = loadedInns.filter(function (inn) {
      return currentMode === 'coletivo' ? !!inn.allows_collective : !!inn.allows_private;
    });

    if (innsToRender.length === 0) {
      containerEl.innerHTML = '<div class="flow-empty-box" style="margin:1rem auto;padding:2rem 1.5rem;width:100%;">' +
        '<div class="flow-empty-icon">🏖️</div>' +
        '<h3 class="flow-empty-title">Nenhuma pousada com modalidade ' + (currentMode === 'coletivo' ? 'coletiva' : 'privativa') + ' disponível</h3>' +
        '<p class="flow-empty-desc">Não há vagas homologadas pela curadoria para esta modalidade no momento.</p>' +
      '</div>';
      return;
    }

    var savedState = window.BC_SALE_STATE ? window.BC_SALE_STATE.getState() : {};
    var selectedInnId = savedState && savedState.lodging
      ? (savedState.lodging.innId || savedState.lodging.publicLodgingId || null) : null;

    containerEl.innerHTML = innsToRender.map(function (inn) {
      var isCollective = (currentMode === 'coletivo');
      var priceBlockHtml = '';

      if (isCollective) {
        var priceNum = Number(inn.approved_collective_price || 0);
        if (priceNum > 0) {
          var extraCol = extraPriceDisplay(priceNum, 1, ' extra / pessoa');
          priceBlockHtml =
            '<div class="flow-price-block">' +
              '<div class="flow-price-subtitle">Tarifa Coletiva</div>' +
              '<div class="flow-price-val">' + extraCol.display + '<small>' + extraCol.unit + '</small></div>' +
              '<div class="flow-price-info">' + extraCol.info + '</div>' +
            '</div>';
        } else {
          priceBlockHtml =
            '<div class="flow-price-block">' +
              '<div class="flow-price-subtitle">Tarifa Coletiva</div>' +
              '<div class="flow-price-val">Indisponível</div>' +
              '<div class="flow-price-info">Sem tarifa homologada</div>' +
            '</div>';
        }
      } else {
        /* Privativo: sem valores na lista — o quarto (e o valor) é escolhido
           na tela da pousada. */
        var tiersCount = normalizePrivateTiers(inn.approved_private_tiers).length;
        priceBlockHtml =
          '<div class="flow-price-block flow-price-block--none">' +
            '<div class="flow-price-info">' + (tiersCount ? 'Escolha o quarto na próxima tela para ver o valor' : 'Sem quartos disponíveis') + '</div>' +
          '</div>';
      }

      var photoUrl = inn.cover_photo_url || '../img-videos/fotos-gerais/ilha-grande-mar.jpg';
      var blueSealHtml = inn.is_blue_seal
        ? '<div class="flow-blue-seal-badge">🛡️ Selo Azul Curadoria</div>'
        : '';
      var selectedBadgeHtml = (selectedInnId && String(selectedInnId) === String(inn.id))
        ? ' <span class="flow-inn-selected-badge">Selecionada</span>'
        : '';

      return '<article class="flow-inn-card" data-inn-id="' + inn.id + '" tabindex="0" role="button" aria-label="Ver pousada ' + escHtml(inn.name || 'Pousada') + '">' +
        '<div class="flow-inn-media">' +
          '<img class="flow-inn-img" src="' + escHtml(photoUrl) + '" alt="' + escHtml(inn.name || 'Pousada') + '" loading="lazy">' +
          blueSealHtml +
        '</div>' +
        '<div class="flow-inn-body">' +
          '<div class="flow-inn-head">' +
            '<h3>' + escHtml(inn.name || 'Pousada Parceira') + selectedBadgeHtml + '</h3>' +
            '<div class="flow-inn-location">📍 ' + escHtml(inn.address || 'Enseada de Araçatiba') + ', Ilha Grande • RJ</div>' +
          '</div>' +
          '<p class="flow-inn-desc">' + escHtml(inn.description || 'Pousada oficial parceira do evento Bachatas do Caribe 2027.') + '</p>' +
          '<div class="flow-inn-foot">' +
            priceBlockHtml +
            '<button type="button" class="btn flow-view-inn-btn" data-inn-id="' + inn.id + '">Ver pousada</button>' +
          '</div>' +
        '</div>' +
      '</article>';
    }).join('');

    // O card inteiro abre a tela da pousada (fotos, detalhes e escolha).
    containerEl.querySelectorAll('.flow-inn-card').forEach(function (card) {
      card.addEventListener('click', function () {
        openInnDetail(card.getAttribute('data-inn-id'));
      });
      card.addEventListener('keydown', function (e) {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          openInnDetail(card.getAttribute('data-inn-id'));
        }
      });
    });
  }

  function openInnDetail(innId) {
    var containerEl = document.getElementById('inns-container');
    if (!containerEl) return;
    var inn = loadedInns.find(function (i) { return String(i.id) === String(innId); });
    if (!inn) return;
    currentDetailInn = inn;
    var isCollective = (currentMode === 'coletivo');
    var photos = innGalleryPhotos(inn);
    var amenities = innAmenities(inn);
    var rooms = Array.isArray(inn.rooms_configuration) ? inn.rooms_configuration : [];

    var thumbsHtml = photos.map(function (url, idx) {
      return '<button type="button" class="flow-detail-thumb' + (idx === 0 ? ' is-active' : '') + '" data-photo="' + escHtml(url) + '" aria-label="Ver foto ' + (idx + 1) + '">' +
        '<img src="' + escHtml(url) + '" alt="" loading="lazy"></button>';
    }).join('');

    var amenitiesHtml = amenities.length
      ? '<div class="flow-detail-section"><h3 class="flow-detail-section-title">O que a pousada oferece</h3>' +
        '<div class="flow-amenities">' + amenities.map(function (a) { return '<span class="flow-amenity-chip">✓ ' + escHtml(a) + '</span>'; }).join('') + '</div></div>'
      : '';

    var roomsHtml = '';
    if (rooms.length) {
      roomsHtml = '<div class="flow-detail-section"><h3 class="flow-detail-section-title">Quartos da pousada</h3>' +
        rooms.map(function (room) {
          var roomPhoto = (Array.isArray(room.photos) && room.photos.length) ? resolvePhotoUrl(room.photos[0]) : photos[0];
          var beds = (Array.isArray(room.beds_configuration) ? room.beds_configuration : []).map(bedLabel).filter(Boolean).join(' · ');
          var meta = [];
          if (beds) meta.push(beds);
          meta.push(room.bathroom_type === 'privativo' ? 'Banheiro privativo' : 'Banheiro ' + (room.bathroom_type || 'privativo'));
          if (room.units_count) meta.push(room.units_count + (Number(room.units_count) === 1 ? ' unidade' : ' unidades'));
          return '<div class="flow-detail-room">' +
            '<img class="flow-detail-room-photo" src="' + escHtml(roomPhoto) + '" alt="" loading="lazy">' +
            '<div class="flow-detail-room-info"><strong>' + escHtml(room.name || 'Quarto') + '</strong>' +
            '<span>' + escHtml(meta.join(' · ')) + '</span></div></div>';
        }).join('') + '</div>';
    }

    var selectHtml = '';
    if (isCollective) {
      var colPrice = Number(inn.approved_collective_price || 0);
      var colExtra = extraPriceDisplay(colPrice, 1, ' extra / pessoa');
      var profileLabel = currentProfile === 'feminino' ? 'Feminino' : currentProfile === 'masculino' ? 'Masculino' : 'Misto';
      currentDetailPrice = colPrice;
      currentDetailGuests = 1;
      selectHtml =
        '<div class="flow-detail-select">' +
          '<div class="flow-detail-price">' +
            '<div class="flow-price-subtitle">Tarifa Coletiva</div>' +
            '<div class="flow-price-val">' + colExtra.display + '<small>' + colExtra.unit + '</small></div>' +
            '<div class="flow-price-info">' + colExtra.info + '</div>' +
            '<div class="flow-detail-tariff">Tarifa da pousada: ' + formatMoney(colPrice) + ' por pessoa · Quarto compartilhado · Perfil ' + profileLabel + '</div>' +
          '</div>' +
          '<button type="button" class="btn btn-gold flow-detail-select-btn" id="btn-detail-select"' + (colPrice > 0 ? '' : ' disabled') + '>Selecionar Pousada</button>' +
          (colPrice > 0 ? '' : '<div class="flow-detail-unavailable">Sem tarifa homologada para esta ocupação.</div>') +
        '</div>';
    } else {
      /* O cliente escolhe o quarto pelo nome: o preço é o da tabela para a
         quantidade de vagas daquele quarto (não importa se ele vai sozinho —
         paga o valor da tabela da capacidade do quarto). */
      var tiers = normalizePrivateTiers(inn.approved_private_tiers);
      var tierByGuests = {};
      tiers.forEach(function (t) { tierByGuests[t.guests] = t.price; });
      var pricedRooms = [];
      var optionsHtml = rooms.map(function (room) {
        var cap = Number(room.commercial_capacity || 0) || 0;
        var price = cap > 0 && tierByGuests[cap] != null ? Number(tierByGuests[cap]) : null;
        var roomPhoto = (Array.isArray(room.photos) && room.photos.length) ? resolvePhotoUrl(room.photos[0]) : photos[0];
        var beds = (Array.isArray(room.beds_configuration) ? room.beds_configuration : []).map(bedLabel).filter(Boolean).join(' · ');
        var meta = [];
        if (beds) meta.push(beds);
        meta.push(room.bathroom_type === 'privativo' ? 'Banheiro privativo' : 'Banheiro ' + (room.bathroom_type || 'privativo'));
        var isFirstPriced = false;
        if (price != null) { pricedRooms.push({ capacity: cap, price: price }); isFirstPriced = pricedRooms.length === 1; }
        var extra = price != null ? lodgingExtraFor(price, cap) : 0;
        var note = price == null
          ? 'Sem tarifa para ' + cap + ' vagas no cadastro'
          : (extra <= 0 ? 'Incluso no pacote' : 'Acréscimo de ' + formatMoney(extra) + ' no total');
        return '<button type="button" class="flow-room-option' + (isFirstPriced ? ' is-active' : '') + '"' +
          ' data-guests="' + cap + '" data-price="' + (price != null ? price : 0) + '"' +
          ' aria-pressed="' + (isFirstPriced ? 'true' : 'false') + '"' +
          (price == null ? ' disabled' : '') + '>' +
          '<img class="flow-room-option-photo" src="' + escHtml(roomPhoto) + '" alt="" loading="lazy">' +
          '<span class="flow-room-option-main">' +
            '<span class="flow-room-option-name">' + escHtml(room.name || 'Quarto') + ' · ' + cap + ' vagas</span>' +
            '<span class="flow-room-option-meta">' + escHtml(meta.join(' · ')) + '</span>' +
          '</span>' +
          '<span class="flow-room-option-price">' + (price != null ? formatMoney(price) : '—') + '</span>' +
          '<span class="flow-room-option-note">' + note + '</span>' +
        '</button>';
      }).join('');
      if (pricedRooms.length) { currentDetailPrice = pricedRooms[0].price; currentDetailGuests = pricedRooms[0].capacity; }
      else { currentDetailPrice = 0; currentDetailGuests = 1; }
      selectHtml =
        '<div class="flow-detail-select">' +
          '<h3 class="flow-detail-section-title">Escolha seu quarto</h3>' +
          '<div class="flow-detail-hint">O valor é o da tabela para a quantidade de vagas do quarto.</div>' +
          (rooms.length ? '<div class="flow-room-options" role="group" aria-label="Quartos disponíveis">' + optionsHtml + '</div>'
            : '<div class="flow-detail-unavailable">Sem quartos disponíveis para esta ocupação.</div>') +
          '<button type="button" class="btn btn-gold flow-detail-select-btn" id="btn-detail-select"' + (pricedRooms.length ? '' : ' disabled') + '>Selecionar Pousada</button>' +
        '</div>';
    }

    containerEl.innerHTML =
      '<div class="flow-inn-detail">' +
        '<button type="button" class="flow-detail-back" id="btn-detail-back">← Voltar para as pousadas</button>' +
        '<div class="flow-detail-gallery">' +
          '<img class="flow-detail-main-photo" id="detail-main-photo" src="' + escHtml(photos[0]) + '" alt="' + escHtml(inn.name || 'Pousada') + '">' +
          (inn.is_blue_seal ? '<div class="flow-blue-seal-badge">🛡️ Selo Azul Curadoria</div>' : '') +
        '</div>' +
        (photos.length > 1 ? '<div class="flow-detail-thumbs">' + thumbsHtml + '</div>' : '') +
        '<h2 class="flow-detail-name">' + escHtml(inn.name || 'Pousada Parceira') + '</h2>' +
        '<div class="flow-inn-location">📍 ' + escHtml(inn.address || 'Enseada de Araçatiba') + ', ' + escHtml(inn.city || 'Angra dos Reis') + ' • ' + escHtml(inn.state || 'RJ') + '</div>' +
        '<p class="flow-detail-desc">' + escHtml(inn.description || 'Pousada oficial parceira do evento Bachatas do Caribe 2027.') + '</p>' +
        amenitiesHtml +
        /* No privativo as opções de quarto já mostram os quartos; a lista
           informativa só aparece no coletivo. */
        (isCollective ? roomsHtml : '') +
        selectHtml +
      '</div>';

    var backBtn = document.getElementById('btn-detail-back');
    if (backBtn) backBtn.addEventListener('click', function () { closeInnDetail(); });
    containerEl.querySelectorAll('.flow-detail-thumb').forEach(function (th) {
      th.addEventListener('click', function () {
        containerEl.querySelectorAll('.flow-detail-thumb').forEach(function (t) { t.classList.remove('is-active'); });
        th.classList.add('is-active');
        var main = document.getElementById('detail-main-photo');
        if (main) main.src = th.getAttribute('data-photo');
      });
    });
    containerEl.querySelectorAll('.flow-room-option').forEach(function (opt) {
      opt.addEventListener('click', function () {
        containerEl.querySelectorAll('.flow-room-option').forEach(function (o) { o.classList.remove('is-active'); o.setAttribute('aria-pressed', 'false'); });
        opt.classList.add('is-active');
        opt.setAttribute('aria-pressed', 'true');
        currentDetailGuests = parseInt(opt.getAttribute('data-guests'), 10) || 1;
        currentDetailPrice = Number(opt.getAttribute('data-price')) || 0;
      });
    });
    var selectBtn = document.getElementById('btn-detail-select');
    if (selectBtn) selectBtn.addEventListener('click', function () {
      if (!currentDetailInn) return;
      selectInn(currentDetailInn, currentDetailPrice, currentDetailGuests);
    });

    if (typeof scrollToInnsBoundary === 'function') {
      window.requestAnimationFrame(function () { window.requestAnimationFrame(scrollToInnsBoundary); });
    }
  }

  function closeInnDetail() {
    currentDetailInn = null;
    renderInnsList();
    if (typeof scrollToInnsBoundary === 'function') {
      window.requestAnimationFrame(function () { window.requestAnimationFrame(scrollToInnsBoundary); });
    }
  }

  function updateSummaryBar() {
    var state = window.BC_SALE_STATE ? window.BC_SALE_STATE.getState() : {};
    var pkgNameEl = document.getElementById('summary-pkg-name');
    var lodgingStatusEl = document.getElementById('summary-lodging-status');
    var addonsCountEl = document.getElementById('summary-addons-count');
    var totalValEl = document.getElementById('summary-total-val');

    if (pkgNameEl) pkgNameEl.textContent = state.packageName || state.packageCode || '—';

    if (lodgingStatusEl) {
      if (state.lodging && state.lodging.innName) {
        lodgingStatusEl.textContent = state.lodging.innName + ' (' + (state.lodging.mode === 'privativo' ? 'Privativo' : 'Coletivo') + ')';
        lodgingStatusEl.style.color = 'var(--gold, #F4C400)';
      } else {
        lodgingStatusEl.innerHTML = '<span class="flow-desktop-text">Nenhuma (Por conta própria)</span><span class="flow-mobile-text">Nenhum</span>';
        lodgingStatusEl.style.color = 'var(--turq, #3FB8B0)';
      }
    }

    if (addonsCountEl) {
      var count = (Array.isArray(state.addons) ? state.addons : []).reduce(function (sum, item) {
        var qty = Number(item.quantity || 1);
        return sum + (Number.isFinite(qty) && qty > 0 ? qty : 1);
      }, 0);
      addonsCountEl.innerHTML = '<span class="flow-desktop-text">' + count + ' selecionado' + (count === 1 ? '' : 's') + '</span><span class="flow-mobile-text">' + count + '</span>';
    }

    if (totalValEl && window.BC_SALE_STATE) {
      var total = window.BC_SALE_STATE.calculateTotal(state);
      totalValEl.textContent = 'R$ ' + total.toLocaleString('pt-BR');
    }
  }

  window.BC_INIT_HOSPEDAGEM = initHospedagem;

})();
