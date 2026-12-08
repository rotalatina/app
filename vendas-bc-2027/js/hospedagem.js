/* ============================================================
   HOSPEDAGEM OFICIAL — Bachatas do Caribe 2027
   ------------------------------------------------------------
   Consome app_bdc2027_public_lodging, gerencia modalidade
   (coletivo/privativo), perfis e integra com BC_SALE_STATE.
   ============================================================ */
(function () {
  'use strict';

  var currentMode = null; // null | 'coletivo' | 'privativo'
  var currentProfile = null; // null até o cliente clicar num perfil (trava do coletivo, 08/12/2026): 'feminino' | 'masculino' | 'misto'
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

    /* Quarto privativo salvo que não comporta as pessoas hospedadas
       (ex.: voltou ao index e aumentou os ingressos, ou aumentou a
       quantidade do adicional Hospedagem): limpa a hospedagem para o
       cliente escolher um quarto que caiba o grupo. */
    if (state.lodging && state.lodging.mode === 'privativo' &&
        Number(state.lodging.guestsCount || 0) > 0 &&
        Number(state.lodging.guestsCount) < lodgingPeople() &&
        window.BC_SALE_STATE.removeLodging) {
      window.BC_SALE_STATE.removeLodging();
      state = window.BC_SALE_STATE.getState();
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

  /* Regra de hospedagem (08/12/2026, quantidade do adicional Hospedagem):
     o pacote já cobre R$ 350 por pessoa com crédito — Experience/Confort
     no preço base (crédito 350 x ingressos); Essencial/Monte no adicional
     de R$ 500 (crédito 350 x unidades do adicional, Q). Pessoas hospedadas
     P = ingressos no Experience/Confort e max(ingressos, Q) no
     Essencial/Monte. O card mostra só o extra acima do crédito; tarifa
     coberta aparece como "Incluso no pacote". No privativo o preço do tier
     é o total do quarto e o extra é quarto − 350 x crédito; no coletivo a
     tarifa é por pessoa e o extra total é P x tarifa − 350 x crédito. */
  function ticketCount() {
    try {
      if (window.BC_SALE_STATE && typeof window.BC_SALE_STATE.ticketCount === 'function') {
        return window.BC_SALE_STATE.ticketCount();
      }
    } catch (e) {}
    return 1;
  }

  /* Pessoas hospedadas (P) e pessoas com crédito, pela regra do adicional. */
  function lodgingPeople() {
    try {
      if (window.BC_SALE_STATE && typeof window.BC_SALE_STATE.lodgingCoveredPersons === 'function') {
        return window.BC_SALE_STATE.lodgingCoveredPersons();
      }
    } catch (e) {}
    return ticketCount();
  }
  function lodgingCreditPersons() {
    try {
      if (window.BC_SALE_STATE && typeof window.BC_SALE_STATE.lodgingCreditPersons === 'function') {
        return window.BC_SALE_STATE.lodgingCreditPersons();
      }
    } catch (e) {}
    return ticketCount();
  }

  function lodgingExtraFor(listedPrice, persons) {
    var listed = Number(listedPrice || 0);
    if (!Number.isFinite(listed) || listed <= 0) return 0;
    return Math.max(0, listed - 350 * Math.max(1, Number(persons || 1) || 1));
  }

  /* Extra total da hospedagem para a compra. */
  function lodgingExtraTotal(listedPrice, mode) {
    var listed = Number(listedPrice || 0);
    if (!Number.isFinite(listed) || listed <= 0) return 0;
    var credit = 350 * lodgingCreditPersons();
    if (mode === 'privativo') return Math.max(0, listed - credit);
    return Math.max(0, lodgingPeople() * listed - credit);
  }

  function extraPriceDisplay(listedPrice, persons, unitSuffix) {
    var extra = lodgingExtraFor(listedPrice, persons);
    if (extra <= 0) {
      return { display: 'Incluso no pacote', unit: '', info: 'Tarifa coberta pelo seu pacote', extra: 0 };
    }
    return { display: formatMoney(extra), unit: unitSuffix, info: 'Diferença acima da tarifa do pacote', extra: extra };
  }

  function extraPriceDisplayFor(listedPrice, mode, unitSuffix) {
    var extra = lodgingExtraTotal(listedPrice, mode);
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

    function resetProfileChoice() {
      currentProfile = null;
      document.querySelectorAll('.flow-profile-pill').forEach(function (b) { b.classList.remove('is-active'); });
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
        /* Ao entrar no coletivo vindo de outro modo (ou do zero), o perfil
           volta a ser escolha obrigatória: a escolha anterior não vale. */
        if (currentMode !== 'coletivo') resetProfileChoice();
        applyModeSelection('coletivo', true, false, true, false);
      });
      cardCollective.addEventListener('keydown', function (e) {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          if (currentMode !== 'coletivo') resetProfileChoice();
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

    /* Desclicar a hospedagem escolhida (botão da barra de resumo). */
    var removeLodgingBtn = document.getElementById('btn-remove-lodging');
    if (removeLodgingBtn) removeLodgingBtn.addEventListener('click', function () { deselectLodging(); });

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
        /* Sem display inline: o CSS decide — coluna única no mobile,
           grade de 3 colunas no desktop (min-width: 861px). */
        if (containerEl) containerEl.style.display = '';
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
  var currentDetailRoom = null;
  var currentDetailRooms = [];
  var lightboxEl = null;
  var lightboxPhotos = [];
  var lightboxIndex = 0;
  var STORAGE_MEDIA_BASE = 'https://dsiyqphktrpjohzpixyx.supabase.co/storage/v1/object/public/event-media/';

  /* Disponibilidade dos quartos (07/12/2026): um quarto privativo pode já
     estar vendido (pedido confirmado) ou em reserva (outro cliente com o
     bloqueio de 10 min ativo no checkout). A RPC devolve uma linha por
     unidade física; o quarto vale pelo conjunto das unidades dele. Sem dado
     de disponibilidade, o quarto segue como disponível — a venda não trava
     por falha de consulta; a checagem final acontece no Prosseguir. */
  var availabilityByRoom = {};
  var detailOpenToken = 0;
  async function loadInnAvailability(inn) {
    availabilityByRoom = {};
    if (!inn || !inn.id) return;
    try {
      var client = window.BC_SALE_STATE ? window.BC_SALE_STATE.getAuthClient() : null;
      if (!client || typeof client.rpc !== 'function') return;
      var res = await client.rpc('bdc2027_lodging_availability_by_registration', { p_registration_id: inn.id });
      if (res.error || !Array.isArray(res.data)) return;
      res.data.forEach(function (row) {
        if (!row || !row.room_id) return;
        var key = String(row.room_id);
        var cur = availabilityByRoom[key] || { available: false, onHold: false, seen: false, units: 0, blockedUnits: 0, blockReason: null };
        cur.seen = true;
        cur.units += 1;
        if (row.private_available === true) cur.available = true;
        if (Number(row.active_holds || 0) > 0) cur.onHold = true;
        if (row.blocked === true) {
          cur.blockedUnits += 1;
          if (!cur.blockReason && row.block_reason) cur.blockReason = row.block_reason;
        }
        availabilityByRoom[key] = cur;
      });
      Object.keys(availabilityByRoom).forEach(function (key) {
        var cur = availabilityByRoom[key];
        cur.blocked = cur.seen && cur.units > 0 && cur.blockedUnits >= cur.units;
      });
    } catch (e) {}
  }
  function roomAvailability(room) {
    if (!room || !room.catalog_room_id) return null;
    var cur = availabilityByRoom[String(room.catalog_room_id)];
    return cur && cur.seen ? cur : null;
  }

  /* Trava de seleção (07/12/2026): ao escolher o quarto privativo, o site
     trava a unidade por 10 minutos no servidor, para outro cliente ver o
     quarto como "Em reserva". O dono é o token desta sessão do navegador. */
  function getSessionToken() {
    try {
      var token = sessionStorage.getItem('bdc2027_session_token');
      if (!token) {
        token = (window.crypto && window.crypto.randomUUID)
          ? window.crypto.randomUUID()
          : ('sess-' + Date.now() + '-' + Math.random().toString(36).slice(2));
        sessionStorage.setItem('bdc2027_session_token', token);
      }
      return token;
    } catch (e) { return null; }
  }
  function myRoomLock(room) {
    var roomId = room && (room.catalog_room_id || room.id);
    if (!roomId) return null;
    try {
      var raw = sessionStorage.getItem('bdc2027_room_selection_lock');
      var lock = raw ? JSON.parse(raw) : null;
      if (!lock || String(lock.roomId) !== String(roomId)) return null;
      if (lock.expiresAt && new Date(lock.expiresAt).getTime() < Date.now()) return null;
      return lock;
    } catch (e) { return null; }
  }
  function showDetailLockNote(text) {
    var note = document.getElementById('detail-lock-note');
    if (!note) return;
    note.textContent = text;
    note.hidden = false;
  }
  async function lockSelectedRoom(entry) {
    var client = window.BC_SALE_STATE.getAuthClient();
    if (!client || typeof client.rpc !== 'function') return;
    var roomId = entry.catalogRoomId || entry.roomId || (entry.room && (entry.room.catalog_room_id || entry.room.id));
    if (!roomId) return;
    try {
      var result = await client.rpc('bdc2027_lock_room_selection', { p_room_id: roomId, p_session_token: getSessionToken() });
      if (result && result.error) return; // fail-open: a checagem final no Prosseguir continua valendo
      var data = result && result.data;
      if (data && data.locked) {
        try { sessionStorage.setItem('bdc2027_room_selection_lock', JSON.stringify({ lockId: data.lock_id, roomId: roomId, unitId: data.unit_id, expiresAt: data.expires_at })); } catch (e) {}
        return;
      }
      // Outro cliente levou o quarto entre a consulta e o clique: desfaz a
      // seleção e mostra o quarto como indisponível.
      if (window.BC_SALE_STATE.removeLodging) window.BC_SALE_STATE.removeLodging();
      if (currentDetailInn) await openInnDetail(currentDetailInn.id);
      showDetailLockNote('Este quarto acabou de ser reservado por outro cliente. Escolha outro quarto.');
    } catch (e) { /* fail-open */ }
  }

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

  /* Galeria da pousada (desktop): TODAS as fotos cadastradas — capa +
     galeria da pousada + fotos dos quartos (do quarto e das unidades
     físicas) — sem duplicar a mesma URL. */
  function innAllPhotos(inn) {
    var list = [];
    function push(url) {
      if (!url) return;
      if (list.indexOf(url) === -1) list.push(url);
    }
    innGalleryPhotos(inn).forEach(push);
    var rooms = Array.isArray(inn.rooms_configuration) ? inn.rooms_configuration : [];
    rooms.forEach(function (room) {
      (Array.isArray(room.photos) ? room.photos : []).forEach(function (p) { push(resolvePhotoUrl(p)); });
      (Array.isArray(room.physical_units) ? room.physical_units : []).forEach(function (unit) {
        (Array.isArray(unit.photos) ? unit.photos : []).forEach(function (p) { push(resolvePhotoUrl(p)); });
      });
    });
    return list;
  }

  /* Link do Google Maps: NÃO EXISTE no cadastro público hoje (nem na view
     app_bdc2027_public_lodging, nem no OpenAPI, nem em
     operational_details). O bloco do mapa só aparece quando o cadastro
     passar a expor o link — campo esperado: google_maps_url (vindo de
     operational_details.google_maps_url + campo no portal do parceiro).
     Sem link: nenhum mapa, nenhum iframe, nada no lugar dele. */
  function innMapsUrl(inn) {
    if (!inn) return '';
    return inn.google_maps_url || inn.maps_url || inn.google_maps_link || '';
  }
  function mapsEmbedUrl(link) {
    var s = String(link || '');
    if (!s) return '';
    if (s.indexOf('output=embed') !== -1) return s;
    if (/google\.[a-z.]+\/maps/i.test(s) || /maps\.google/i.test(s) || /goo\.gl\/maps/i.test(s) || /maps\.app\.goo\.gl/i.test(s)) {
      return s + (s.indexOf('?') !== -1 ? '&output=embed' : '?output=embed');
    }
    return s;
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

  /* Seleção da pousada (antes inline no botão da lista; agora na tela da pousada).
     No privativo, room carrega o quarto escolhido pelo nome (id do catálogo +
     nome); o pedido precisa do room_id para registrar qual quarto foi vendido. */
  function selectInn(inn, priceNum, guestsCount, room) {
    if (!window.BC_SALE_STATE || !inn) return;
    /* Trava do perfil coletivo: sem perfil escolhido não há seleção. */
    if (currentMode === 'coletivo' && !currentProfile) return;
    var lodging = {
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
    };
    if (room) {
      if (room.catalogRoomId) lodging.roomId = room.catalogRoomId;
      if (room.name) lodging.roomName = room.name;
    }
    window.BC_SALE_STATE.setLodging(lodging);
    /* Pousada escolhida: o pedido de ir para a hospedagem (vindo dos
       adicionais) está atendido — limpa a intenção, senão o Avançar dos
       adicionais manda de volta para a hospedagem em vez do resumo. */
    try { sessionStorage.removeItem('bc_add_lodging_intent'); } catch (e) {}
    if (typeof window.BC_SALE_STATE.saveState === 'function') {
      window.BC_SALE_STATE.saveState({ lodgingStepDone: true });
    }
    if (window.BC_SOFT_NAV && typeof window.BC_SOFT_NAV.navigate === 'function') {
      window.BC_SOFT_NAV.navigate('./adicionais.html');
    } else {
      window.location.href = './adicionais.html';
    }
  }

  /* Remover a hospedagem escolhida (08/12/2026): o cliente pode desclicar
     da pousada ou do quarto sem trocar por outra opção. removeLodging()
     já libera a trava de seleção do quarto; no Essencial/Monte o adicional
     Hospedagem também sai, como ao pular a etapa. O total é recalculado
     na hora — se o item removido não mudava o preço (extra zero), o total
     não muda e nenhum selo aparece. */
  function deselectLodging() {
    var prevTotal = 0;
    if (window.BC_SALE_STATE && typeof window.BC_SALE_STATE.calculateTotal === 'function') {
      try { prevTotal = window.BC_SALE_STATE.calculateTotal(window.BC_SALE_STATE.getState()); } catch (e) { prevTotal = 0; }
    }
    if (window.BC_SALE_STATE) {
      if (window.BC_SALE_STATE.removeLodging) window.BC_SALE_STATE.removeLodging();
      if (typeof window.BC_SALE_STATE.removeAddonByCode === 'function') {
        window.BC_SALE_STATE.removeAddonByCode('hospedagem');
      }
    }
    try { sessionStorage.removeItem('bc_add_lodging_intent'); } catch (e) {}
    currentDetailRoom = null;
    updateSummaryBar();
    var newTotal = prevTotal;
    if (window.BC_SALE_STATE && typeof window.BC_SALE_STATE.calculateTotal === 'function') {
      try { newTotal = window.BC_SALE_STATE.calculateTotal(window.BC_SALE_STATE.getState()); } catch (e) {}
    }
    animateSummaryBump(newTotal - prevTotal);
    /* Sem seleção, volta a lista (ou recarrega a tela da pousada sem o
       quarto/pousada marcados). */
    if (currentDetailInn) {
      var innId = currentDetailInn.id;
      openInnDetail(innId);
    } else {
      renderInnsList();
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

    /* Trava do perfil coletivo (08/12/2026): no modo coletivo as pousadas
       só aparecem depois de o cliente clicar num perfil (Feminino,
       Masculino ou Misto). Sem perfil não há o que registrar no pedido, e
       o cliente podia pular a escolha sem perceber. No privativo não há
       perfil e nada muda. */
    if (currentMode === 'coletivo' && !currentProfile) {
      containerEl.innerHTML = '<div class="flow-empty-box" style="margin:1rem auto;padding:1.75rem 1.25rem;width:100%;">' +
        '<div class="flow-empty-icon">👥</div>' +
        '<h3 class="flow-empty-title">Escolha o perfil do quarto compartilhado</h3>' +
        '<p class="flow-empty-desc">Antes de ver as pousadas, escolha acima se o quarto compartilhado é <strong>Feminino</strong>, <strong>Masculino</strong> ou <strong>Misto</strong>. Assim a sua vaga fica no quarto certo e o pedido registra o perfil escolhido.</p>' +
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
          var extraCol = extraPriceDisplayFor(priceNum, 'coletivo', lodgingPeople() > 1 ? ' extra no total' : ' extra / pessoa');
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
      var removeBtnHtml = (selectedInnId && String(selectedInnId) === String(inn.id))
        ? '<button type="button" class="btn flow-remove-inn-btn" data-inn-id="' + inn.id + '">Remover</button>'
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
            removeBtnHtml +
          '</div>' +
        '</div>' +
      '</article>';
    }).join('');

    // O card inteiro abre a tela da pousada (fotos, detalhes e escolha).
    containerEl.querySelectorAll('.flow-inn-card').forEach(function (card) {
      card.addEventListener('click', function () {
        return openInnDetail(card.getAttribute('data-inn-id'));
      });
      card.addEventListener('keydown', function (e) {
        /* Enter/Espaço no botão Remover desclica; não abre a tela. */
        if (e.target && e.target.classList && typeof e.target.classList.contains === 'function' && e.target.classList.contains('flow-remove-inn-btn')) return;
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          return openInnDetail(card.getAttribute('data-inn-id'));
        }
      });
    });

    // Desclicar a pousada escolhida direto no card (não abre a tela).
    containerEl.querySelectorAll('.flow-remove-inn-btn').forEach(function (btn) {
      btn.addEventListener('click', function (ev) {
        if (ev && typeof ev.stopPropagation === 'function') ev.stopPropagation();
        deselectLodging();
      });
    });
  }

  async function openInnDetail(innId) {
    var containerEl = document.getElementById('inns-container');
    if (!containerEl) return;
    /* Trava do perfil coletivo: sem perfil escolhido a tela não abre. */
    if (currentMode === 'coletivo' && !currentProfile) return;
    var inn = loadedInns.find(function (i) { return String(i.id) === String(innId); });
    if (!inn) return;
    /* A disponibilidade é consultada antes de montar a tela, para o quarto
       vendido ou em reserva já nascer cinza e sem botão. Se outra pousada
       for aberta antes da resposta, esta abertura é descartada. */
    var myToken = ++detailOpenToken;
    await loadInnAvailability(inn);
    if (myToken !== detailOpenToken) return;
    currentDetailInn = inn;
    currentDetailRoom = null;
    var isCollective = (currentMode === 'coletivo');
    var photos = innGalleryPhotos(inn);
    var amenities = innAmenities(inn);
    var rooms = Array.isArray(inn.rooms_configuration) ? inn.rooms_configuration : [];
    /* Quartos da tela, com preço (privativo) e id do catálogo — usados pela
       seleção, pelo resumo e pela lupa de fotos. */
    currentDetailRooms = rooms.map(function (room) {
      return { room: room, name: room.name || 'Quarto', capacity: Number(room.commercial_capacity || 0) || 0, price: null, catalogRoomId: room.catalog_room_id || null };
    });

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
        '<div class="flow-detail-rooms-grid">' +
        rooms.map(function (room, roomIdx) {
          var roomPhoto = (Array.isArray(room.photos) && room.photos.length) ? resolvePhotoUrl(room.photos[0]) : photos[0];
          var beds = (Array.isArray(room.beds_configuration) ? room.beds_configuration : []).map(bedLabel).filter(Boolean).join(' · ');
          var meta = [];
          if (beds) meta.push(beds);
          meta.push(room.bathroom_type === 'privativo' ? 'Banheiro privativo' : 'Banheiro ' + (room.bathroom_type || 'privativo'));
          if (room.units_count) meta.push(room.units_count + (Number(room.units_count) === 1 ? ' unidade' : ' unidades'));
          return '<div class="flow-detail-room">' +
            '<span class="flow-room-photo-zoom" data-room-index="' + roomIdx + '" title="Toque para ver as fotos do quarto">' +
              '<img class="flow-detail-room-photo" src="' + escHtml(roomPhoto) + '" alt="Foto do quarto ' + escHtml(room.name || 'Quarto') + '" loading="lazy">' +
              '<span class="flow-photo-zoom-badge" aria-hidden="true"><svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="11" cy="11" r="7"/><line x1="16.5" y1="16.5" x2="21" y2="21"/><line x1="8" y1="11" x2="14" y2="11"/><line x1="11" y1="8" x2="11" y2="14"/></svg></span>' +
            '</span>' +
            '<div class="flow-detail-room-info"><strong>' + escHtml(room.name || 'Quarto') + '</strong>' +
            '<span>' + escHtml(meta.join(' · ')) + '</span></div></div>';
        }).join('') + '</div></div>';
    }

    var selectHtml = '';
    if (isCollective) {
      var colPrice = Number(inn.approved_collective_price || 0);
      var colExtra = extraPriceDisplayFor(colPrice, 'coletivo', lodgingPeople() > 1 ? ' extra no total' : ' extra / pessoa');
      var profileLabel = currentProfile === 'feminino' ? 'Feminino' : currentProfile === 'masculino' ? 'Masculino' : 'Misto';
      currentDetailPrice = colPrice;
      currentDetailGuests = 1;
      /* Esta pousada já é a escolhida? Então oferece desclicar aqui mesmo. */
      var isSavedInn = false;
      try {
        var savedStateCol = window.BC_SALE_STATE ? window.BC_SALE_STATE.getState() : null;
        if (savedStateCol && savedStateCol.lodging && String(savedStateCol.lodging.innId || savedStateCol.lodging.publicLodgingId || '') === String(inn.id)) isSavedInn = true;
      } catch (e) {}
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
          (isSavedInn ? '<button type="button" class="btn flow-detail-remove-btn" id="btn-detail-remove">Remover hospedagem</button>' : '') +
        '</div>';
    } else {
      /* O cliente escolhe o quarto pelo nome: o preço é o da tabela para a
         quantidade de vagas daquele quarto (não importa se ele vai sozinho —
         paga o valor da tabela da capacidade do quarto). O crédito é de
         R$ 350 por pessoa com crédito: quarto de R$ 700 com 2 ingressos
         não soma nada no total. Cada quarto tem o botão "Selecionar quarto";
         ao tocar, o acréscimo aparece no resumo lá embaixo e o botão Avançar
         pulsa para continuar. Não há botão "Selecionar Pousada" no privativo:
         o que vale é o quarto. Quarto com menos vagas que as pessoas
         hospedadas não pode ser escolhido: não comporta o grupo. */
      var tiers = normalizePrivateTiers(inn.approved_private_tiers);
      var tierByGuests = {};
      tiers.forEach(function (t) { tierByGuests[t.guests] = t.price; });
      var savedRoomId = null;
      try {
        var savedState = window.BC_SALE_STATE ? window.BC_SALE_STATE.getState() : null;
        if (savedState && savedState.lodging && savedState.lodging.innId === inn.id) savedRoomId = savedState.lodging.roomId || null;
      } catch (e) { savedRoomId = null; }
      var pricedRooms = [];
      var optionsHtml = rooms.map(function (room, roomIdx) {
        var cap = Number(room.commercial_capacity || 0) || 0;
        var price = cap > 0 && tierByGuests[cap] != null ? Number(tierByGuests[cap]) : null;
        currentDetailRooms[roomIdx].price = price;
        /* Quarto vendido ou em reserva (outro cliente com o bloqueio ativo):
           nasce cinza, sem botão, e o toque não seleciona. */
        var avail = roomAvailability(room);
        var isMyLock = !!myRoomLock(room);
        var roomTaken = !isMyLock && !!(avail && !avail.available);
        var roomBlocked = !!(avail && avail.blocked);
        var roomStatus = roomTaken ? (roomBlocked ? 'Bloqueado' : (avail.onHold ? 'Em reserva' : 'Reservado')) : null;
        currentDetailRooms[roomIdx].unavailable = roomTaken;
        var roomPhoto = (Array.isArray(room.photos) && room.photos.length) ? resolvePhotoUrl(room.photos[0]) : photos[0];
        var beds = (Array.isArray(room.beds_configuration) ? room.beds_configuration : []).map(bedLabel).filter(Boolean).join(' · ');
        var meta = [];
        if (beds) meta.push(beds);
        meta.push(room.bathroom_type === 'privativo' ? 'Banheiro privativo' : 'Banheiro ' + (room.bathroom_type || 'privativo'));
        var isSelected = !!(savedRoomId && room.catalog_room_id && String(room.catalog_room_id) === String(savedRoomId)) && !roomTaken;
        var fitsGroup = cap >= lodgingPeople();
        if (price != null) {
          pricedRooms.push({ capacity: cap, price: price });
          if (isSelected) { currentDetailRoom = currentDetailRooms[roomIdx]; currentDetailPrice = price; currentDetailGuests = cap; }
        }
        /* Extra do quarto com o crédito de 350 x pessoas com crédito. */
        var extra = price != null ? lodgingExtraFor(price, lodgingCreditPersons()) : 0;
        var note = roomTaken
          ? (roomBlocked
            ? ('Bloqueado' + (avail.blockReason ? ' — ' + escHtml(avail.blockReason) : ''))
            : (avail.onHold ? 'Em reserva — outro cliente está finalizando a compra' : 'Quarto já vendido'))
          : price == null
          ? 'Sem tarifa para ' + cap + ' vagas no cadastro'
          : (!fitsGroup ? 'Não comporta ' + lodgingPeople() + (lodgingPeople() === 1 ? ' pessoa' : ' pessoas') + ' (quarto para até ' + cap + ')'
          : (extra <= 0 ? 'Incluso no pacote' : 'Acréscimo de ' + formatMoney(extra) + ' no total'));
        return '<article class="flow-room-option' + (isSelected ? ' is-active' : '') + (roomTaken ? ' is-unavailable' : '') + '"' +
          ' data-room-index="' + roomIdx + '"' +
          ' aria-pressed="' + (isSelected ? 'true' : 'false') + '">' +
          '<span class="flow-room-option-photo-wrap" data-room-index="' + roomIdx + '" title="Toque para ver as fotos do quarto">' +
            '<img class="flow-room-option-photo" src="' + escHtml(roomPhoto) + '" alt="Foto do quarto ' + escHtml(room.name || 'Quarto') + '" loading="lazy">' +
            '<span class="flow-photo-zoom-badge" aria-hidden="true"><svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="11" cy="11" r="7"/><line x1="16.5" y1="16.5" x2="21" y2="21"/><line x1="8" y1="11" x2="14" y2="11"/><line x1="11" y1="8" x2="11" y2="14"/></svg></span>' +
          '</span>' +
          '<span class="flow-room-option-main">' +
            '<span class="flow-room-option-name">' + escHtml(room.name || 'Quarto') + ' · ' + cap + ' vagas</span>' +
            '<span class="flow-room-option-meta">' + escHtml(meta.join(' · ')) + '</span>' +
          '</span>' +
          '<span class="flow-room-option-price">' + (price != null ? formatMoney(price) : '—') + '</span>' +
          '<span class="flow-room-option-note">' + note + '</span>' +
          (roomTaken
            ? '<span class="flow-room-option-status">' + roomStatus + '</span>'
            : (price == null || !fitsGroup
            ? ''
            : '<button type="button" class="btn flow-room-select-btn" data-room-index="' + roomIdx + '">' + (isSelected ? '✓ Selecionado' : 'Selecionar quarto') + '</button>')) +
        '</article>';
      }).join('');
      if (!currentDetailRoom) {
        if (pricedRooms.length) { currentDetailPrice = pricedRooms[0].price; currentDetailGuests = pricedRooms[0].capacity; }
        else { currentDetailPrice = 0; currentDetailGuests = 1; }
      }
      selectHtml =
        '<div class="flow-detail-select">' +
          '<h3 class="flow-detail-section-title">Escolha seu quarto</h3>' +
          '<div class="flow-detail-hint">O valor é o da tabela para as vagas do quarto. Ao selecionar, o acréscimo aparece no resumo lá embaixo.</div>' +
          '<div class="flow-detail-lock-note" id="detail-lock-note" hidden></div>' +
          (rooms.length ? '<div class="flow-room-options" role="group" aria-label="Quartos disponíveis">' + optionsHtml + '</div>'
            : '<div class="flow-detail-unavailable">Sem quartos disponíveis para esta ocupação.</div>') +
          '<button type="button" class="btn btn-gold flow-detail-advance-btn" id="btn-detail-advance"' + (currentDetailRoom ? '' : ' hidden') + '>Avançar</button>' +
          (currentDetailRoom ? '<button type="button" class="btn flow-detail-remove-btn" id="btn-detail-remove">Remover hospedagem</button>' : '') +
        '</div>';
    }

    /* Mosaico (desktop, estilo Booking): foto grande + menores ao lado,
       até 5 tiles; o "+N fotos" conta o que falta na GALERIA completa
       (pousada + quartos), não só nas fotos da pousada. No mobile o
       mosaico fica escondido e vale a galeria antiga (foto + miniaturas),
       que continua renderizada logo acima — por isso as duas existem no
       HTML. Clicar num tile abre a galeria da pousada (todas as fotos). */
    var mosaicCount = Math.min(photos.length, 5);
    var allPhotosCount = innAllPhotos(inn).length;
    var mosaicTilesHtml = photos.slice(0, 5).map(function (url, idx) {
      var more = (idx === mosaicCount - 1 && allPhotosCount > mosaicCount)
        ? '<span class="flow-mosaic-more">+' + (allPhotosCount - mosaicCount) + ' fotos</span>' : '';
      return '<button type="button" class="flow-mosaic-tile" data-mosaic-index="' + idx + '" aria-label="Ver foto ' + (idx + 1) + ' de ' + photos.length + '">' +
        '<img src="' + escHtml(url) + '" alt="" loading="lazy">' + more + '</button>';
    }).join('');
    var mosaicHtml = '<div class="flow-mosaic flow-mosaic--count-' + mosaicCount + '" role="group" aria-label="Fotos da pousada">' +
      mosaicTilesHtml +
      (inn.is_blue_seal ? '<div class="flow-blue-seal-badge">🛡️ Selo Azul Curadoria</div>' : '') +
    '</div>';

    /* Mapa (desktop): SÓ se o cadastro trouxer o link (ver innMapsUrl).
       Sem link, mapHtml é vazio — nenhum bloco, nenhum iframe. */
    var mapsUrl = innMapsUrl(inn);
    var mapHtml = mapsUrl
      ? '<div class="flow-detail-section flow-detail-map"><h3 class="flow-detail-section-title">Onde fica</h3>' +
        '<iframe class="flow-detail-map-frame" src="' + escHtml(mapsEmbedUrl(mapsUrl)) + '" title="Mapa da pousada ' + escHtml(inn.name || '') + '" loading="lazy" referrerpolicy="no-referrer-when-downgrade" allowfullscreen></iframe></div>'
      : '';

    containerEl.innerHTML =
      '<div class="flow-inn-detail">' +
        '<button type="button" class="flow-detail-back" id="btn-detail-back">← Voltar para as pousadas</button>' +
        '<div class="flow-detail-gallery">' +
          '<img class="flow-detail-main-photo" id="detail-main-photo" src="' + escHtml(photos[0]) + '" alt="' + escHtml(inn.name || 'Pousada') + '">' +
          (inn.is_blue_seal ? '<div class="flow-blue-seal-badge">🛡️ Selo Azul Curadoria</div>' : '') +
        '</div>' +
        (photos.length > 1 ? '<div class="flow-detail-thumbs">' + thumbsHtml + '</div>' : '') +
        mosaicHtml +
        '<div class="flow-detail-head">' +
          '<h2 class="flow-detail-name">' + escHtml(inn.name || 'Pousada Parceira') + '</h2>' +
          '<div class="flow-inn-location">📍 ' + escHtml(inn.address || 'Enseada de Araçatiba') + ', ' + escHtml(inn.city || 'Angra dos Reis') + ' • ' + escHtml(inn.state || 'RJ') + '</div>' +
        '</div>' +
        /* Desktop: descrição + comodidades + quartos na coluna principal e,
           no coletivo, tarifa + ação na coluna lateral compacta. No
           privativo não há lateral: as opções de quarto + Avançar ficam na
           coluna principal. No mobile tudo empilha na mesma ordem de antes. */
        '<div class="flow-detail-layout' + (isCollective ? ' flow-detail-layout--side' : '') + '">' +
          '<div class="flow-detail-main">' +
            '<p class="flow-detail-desc">' + escHtml(inn.description || 'Pousada oficial parceira do evento Bachatas do Caribe 2027.') + '</p>' +
            amenitiesHtml +
            (isCollective ? roomsHtml : '') +
            (isCollective ? '' : selectHtml) +
          '</div>' +
          (isCollective ? '<aside class="flow-detail-side">' + selectHtml + '</aside>' : '') +
        '</div>' +
        mapHtml +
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
    /* Tile do mosaico (desktop): abre a galeria da pousada na foto do tile. */
    containerEl.querySelectorAll('.flow-mosaic-tile').forEach(function (tile) {
      tile.addEventListener('click', function () {
        openInnGalleryLightbox(Number(tile.getAttribute('data-mosaic-index')) || 0);
      });
    });
    /* Foto do quarto (opção e lista do coletivo): abre a lupa com as fotos. */
    var zoomTargets = [];
    containerEl.querySelectorAll('.flow-room-option-photo-wrap').forEach(function (z) { zoomTargets.push(z); });
    containerEl.querySelectorAll('.flow-room-photo-zoom').forEach(function (z) { zoomTargets.push(z); });
    zoomTargets.forEach(function (zoom) {
      zoom.addEventListener('click', function (ev) {
        if (ev && typeof ev.stopPropagation === 'function') ev.stopPropagation();
        openRoomLightbox(Number(zoom.getAttribute('data-room-index')) || 0);
      });
    });
    /* Toque no card ou no botão "Selecionar quarto": marca o quarto, salva
       na venda e mostra o acréscimo no resumo lá embaixo. */
    containerEl.querySelectorAll('.flow-room-option').forEach(function (opt) {
      opt.addEventListener('click', function () {
        selectDetailRoom(Number(opt.getAttribute('data-room-index')) || 0);
      });
    });
    containerEl.querySelectorAll('.flow-room-select-btn').forEach(function (btn) {
      btn.addEventListener('click', function (ev) {
        if (ev && typeof ev.stopPropagation === 'function') ev.stopPropagation();
        selectDetailRoom(Number(btn.getAttribute('data-room-index')) || 0);
      });
    });
    var advanceBtn = document.getElementById('btn-detail-advance');
    if (advanceBtn) advanceBtn.addEventListener('click', function () { advanceFromDetail(); });
    var selectBtn = document.getElementById('btn-detail-select');
    if (selectBtn) selectBtn.addEventListener('click', function () {
      if (!currentDetailInn) return;
      selectInn(currentDetailInn, currentDetailPrice, currentDetailGuests);
    });
    var removeBtn = document.getElementById('btn-detail-remove');
    if (removeBtn) removeBtn.addEventListener('click', function () { deselectLodging(); });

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

  /* Escolha do quarto privativo: marca o card, salva a hospedagem com o
     quarto (id do catálogo + nome) e mostra no resumo lá embaixo quanto o
     total subiu — o acréscimo é o valor da tabela menos R$ 350 por ingresso
     da compra. Quarto com menos vagas que os ingressos não pode ser
     escolhido (o botão nem aparece, mas o toque no card também é barrado).
     Depois de escolher, o botão Avançar aparece pulsando. */
  function selectDetailRoom(idx) {
    var entry = currentDetailRooms[idx];
    if (!entry || entry.price == null || !currentDetailInn) return;
    if (entry.unavailable) return;
    if (Number(entry.capacity || 0) > 0 && Number(entry.capacity) < lodgingPeople()) return;
    var prevTotal = 0;
    if (window.BC_SALE_STATE && typeof window.BC_SALE_STATE.calculateTotal === 'function') {
      try { prevTotal = window.BC_SALE_STATE.calculateTotal(window.BC_SALE_STATE.getState()); } catch (e) { prevTotal = 0; }
    }
    currentDetailRoom = entry;
    currentDetailPrice = entry.price;
    currentDetailGuests = entry.capacity;
    var containerEl = document.getElementById('inns-container');
    if (containerEl) {
      containerEl.querySelectorAll('.flow-room-option').forEach(function (opt, i) {
        var on = (i === idx);
        opt.classList.toggle('is-active', on);
        opt.setAttribute('aria-pressed', on ? 'true' : 'false');
        var btn = (typeof opt.querySelector === 'function') ? opt.querySelector('.flow-room-select-btn') : null;
        if (btn) btn.textContent = on ? '✓ Selecionado' : 'Selecionar quarto';
      });
    }
    if (window.BC_SALE_STATE) {
      window.BC_SALE_STATE.setLodging({
        mode: 'privativo',
        profile: null,
        bookingMode: 'private',
        occupancy: entry.capacity,
        guestsCount: entry.capacity,
        innId: currentDetailInn.id,
        publicLodgingId: currentDetailInn.id,
        innName: currentDetailInn.name,
        isBlueSeal: !!currentDetailInn.is_blue_seal,
        price: entry.price,
        roomId: entry.catalogRoomId || null,
        roomName: entry.name
      });
      /* Quarto escolhido: o pedido de ir para a hospedagem (vindo dos
         adicionais) está atendido — limpa a intenção, senão o Avançar dos
         adicionais manda de volta para a hospedagem em vez do resumo. */
      try { sessionStorage.removeItem('bc_add_lodging_intent'); } catch (e) {}
      /* Trocar de quarto libera a trava anterior; o quarto novo é travado por 10 minutos. */
      if (window.BC_SALE_STATE.releaseRoomSelectionLock) window.BC_SALE_STATE.releaseRoomSelectionLock();
      lockSelectedRoom(entry);
    }
    updateSummaryBar();
    var newTotal = prevTotal;
    if (window.BC_SALE_STATE && typeof window.BC_SALE_STATE.calculateTotal === 'function') {
      try { newTotal = window.BC_SALE_STATE.calculateTotal(window.BC_SALE_STATE.getState()); } catch (e) {}
    }
    animateSummaryBump(newTotal - prevTotal);
    var advBtn = document.getElementById('btn-detail-advance');
    if (advBtn) { advBtn.hidden = false; advBtn.classList.add('is-pulsing'); }
  }

  /* Depois do quarto escolhido, o Avançar leva para os adicionais. */
  function advanceFromDetail() {
    if (!currentDetailInn || !currentDetailRoom) return;
    if (window.BC_SALE_STATE && typeof window.BC_SALE_STATE.saveState === 'function') {
      window.BC_SALE_STATE.saveState({ lodgingStepDone: true });
    }
    if (window.BC_SOFT_NAV && typeof window.BC_SOFT_NAV.navigate === 'function') {
      window.BC_SOFT_NAV.navigate('./adicionais.html');
    } else {
      window.location.href = './adicionais.html';
    }
  }

  /* Animação do resumo lá embaixo: o total pulsa e um selo "+ R$ X" sobe e
     some, mostrando quanto a escolha somou ao total. */
  function animateSummaryBump(delta) {
    if (!delta || !isFinite(delta)) return;
    var totalValEl = document.getElementById('summary-total-val');
    var wrapEl = document.getElementById('summary-total-wrap');
    if (totalValEl && totalValEl.classList) {
      totalValEl.classList.remove('is-bump');
      void totalValEl.offsetWidth;
      totalValEl.classList.add('is-bump');
      window.setTimeout(function () { totalValEl.classList.remove('is-bump'); }, 1600);
    }
    if (!wrapEl || typeof document.createElement !== 'function') return;
    var chip = document.createElement('span');
    chip.className = 'flow-summary-bump' + (delta < 0 ? ' is-negative' : '');
    chip.textContent = (delta > 0 ? '+ ' : '− ') + formatMoney(Math.abs(delta));
    if (typeof wrapEl.appendChild === 'function') wrapEl.appendChild(chip);
    window.setTimeout(function () {
      if (chip.parentNode && typeof chip.parentNode.removeChild === 'function') chip.parentNode.removeChild(chip);
    }, 1800);
  }

  /* Lupa das fotos do quarto: o cadastro pode ter várias fotos por quarto;
     abre em tela cheia (mobile e desktop), com setas, miniaturas e contador. */
  function openRoomLightbox(idx) {
    var entry = currentDetailRooms[idx];
    if (!entry) return;
    var room = entry.room || {};
    var photos = (Array.isArray(room.photos) ? room.photos : []).map(resolvePhotoUrl).filter(Boolean);
    if (!photos.length && currentDetailInn) photos = innGalleryPhotos(currentDetailInn);
    if (!photos.length) return;
    openGalleryLightbox(photos, room.name || 'Quarto', currentDetailInn ? currentDetailInn.name : '', 0);
  }

  /* Galeria da pousada (mosaico, desktop): todas as fotos cadastradas
     (pousada + quartos, sem duplicar), no formato real (contain, sem
     corte nem esticamento). Reaproveita o lightbox do quarto. */
  function openInnGalleryLightbox(startIdx) {
    if (!currentDetailInn) return;
    openGalleryLightbox(innAllPhotos(currentDetailInn), currentDetailInn.name || 'Pousada', '', startIdx || 0);
  }

  /* Lightbox genérico: mesmas setas, contador, miniaturas, Esc e fechar do
     lightbox do quarto; só mudam as fotos e o título. */
  function openGalleryLightbox(photos, captionTitle, captionSuffix, startIdx) {
    if (!photos || !photos.length) return;
    closeRoomLightbox();
    lightboxPhotos = photos.slice();
    lightboxIndex = Math.max(0, Math.min(startIdx || 0, photos.length - 1));
    var el = document.createElement('div');
    el.className = 'flow-lightbox';
    el.setAttribute('role', 'dialog');
    el.setAttribute('aria-label', 'Fotos — ' + (captionTitle || ''));
    el.innerHTML =
      '<div class="flow-lightbox-backdrop" data-lightbox-close></div>' +
      '<div class="flow-lightbox-card">' +
        '<button type="button" class="flow-lightbox-close" data-lightbox-close aria-label="Fechar">✕</button>' +
        '<img class="flow-lightbox-img" src="' + escHtml(photos[lightboxIndex]) + '" alt="Foto ' + (lightboxIndex + 1) + ' de ' + photos.length + '">' +
        '<div class="flow-lightbox-caption">' +
          '<strong>' + escHtml(captionTitle || '') + '</strong>' +
          (captionSuffix ? '<span> · ' + escHtml(captionSuffix) + '</span>' : '') +
          '<span class="flow-lightbox-counter">' + (lightboxIndex + 1) + ' / ' + photos.length + '</span>' +
        '</div>' +
        (photos.length > 1
          ? '<button type="button" class="flow-lightbox-nav flow-lightbox-prev" data-lightbox-nav="-1" aria-label="Foto anterior">‹</button>' +
            '<button type="button" class="flow-lightbox-nav flow-lightbox-next" data-lightbox-nav="1" aria-label="Próxima foto">›</button>' +
            '<div class="flow-lightbox-thumbs">' + photos.map(function (url, i) {
              return '<button type="button" class="flow-lightbox-thumb' + (i === lightboxIndex ? ' is-active' : '') + '" data-lightbox-thumb="' + i + '" aria-label="Ver foto ' + (i + 1) + '"><img src="' + escHtml(url) + '" alt="" loading="lazy"></button>';
            }).join('') + '</div>'
          : '') +
      '</div>';
    if (document.body && typeof document.body.appendChild === 'function') document.body.appendChild(el);
    lightboxEl = el;
    var closeEls = (typeof el.querySelectorAll === 'function') ? el.querySelectorAll('[data-lightbox-close]') : [];
    closeEls.forEach(function (c) { c.addEventListener('click', function () { closeRoomLightbox(); }); });
    var navEls = (typeof el.querySelectorAll === 'function') ? el.querySelectorAll('[data-lightbox-nav]') : [];
    navEls.forEach(function (n) {
      n.addEventListener('click', function (ev) {
        if (ev && typeof ev.stopPropagation === 'function') ev.stopPropagation();
        updateLightboxPhoto(lightboxIndex + (Number(n.getAttribute('data-lightbox-nav')) || 0));
      });
    });
    var thumbEls = (typeof el.querySelectorAll === 'function') ? el.querySelectorAll('[data-lightbox-thumb]') : [];
    thumbEls.forEach(function (t) {
      t.addEventListener('click', function () { updateLightboxPhoto(Number(t.getAttribute('data-lightbox-thumb')) || 0); });
    });
    if (typeof document.addEventListener === 'function') {
      document.addEventListener('keydown', onLightboxKeydown);
    }
  }

  function onLightboxKeydown(ev) {
    if (!lightboxEl) return;
    if (ev && ev.key === 'Escape') closeRoomLightbox();
    if (ev && ev.key === 'ArrowLeft') updateLightboxPhoto(lightboxIndex - 1);
    if (ev && ev.key === 'ArrowRight') updateLightboxPhoto(lightboxIndex + 1);
  }

  function updateLightboxPhoto(idx) {
    if (!lightboxEl || !lightboxPhotos.length) return;
    lightboxIndex = (idx + lightboxPhotos.length) % lightboxPhotos.length;
    var img = (typeof lightboxEl.querySelector === 'function') ? lightboxEl.querySelector('.flow-lightbox-img') : null;
    if (img) img.src = lightboxPhotos[lightboxIndex];
    var counter = (typeof lightboxEl.querySelector === 'function') ? lightboxEl.querySelector('.flow-lightbox-counter') : null;
    if (counter) counter.textContent = (lightboxIndex + 1) + ' / ' + lightboxPhotos.length;
    var thumbs = (typeof lightboxEl.querySelectorAll === 'function') ? lightboxEl.querySelectorAll('.flow-lightbox-thumb') : [];
    thumbs.forEach(function (t, i) { t.classList.toggle('is-active', i === lightboxIndex); });
  }

  function closeRoomLightbox() {
    if (lightboxEl && lightboxEl.parentNode && typeof lightboxEl.parentNode.removeChild === 'function') {
      lightboxEl.parentNode.removeChild(lightboxEl);
    }
    lightboxEl = null;
    lightboxPhotos = [];
    lightboxIndex = 0;
    if (typeof document.removeEventListener === 'function') {
      document.removeEventListener('keydown', onLightboxKeydown);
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
        var lodLabel = state.lodging.innName;
        if (state.lodging.roomName) lodLabel += ' — ' + state.lodging.roomName;
        lodgingStatusEl.textContent = lodLabel + ' (' + (state.lodging.mode === 'privativo' ? 'Privativo' : 'Coletivo') + ')';
        lodgingStatusEl.style.color = 'var(--gold, #F4C400)';
      } else {
        lodgingStatusEl.innerHTML = '<span class="flow-desktop-text">Nenhuma (Por conta própria)</span><span class="flow-mobile-text">Nenhum</span>';
        lodgingStatusEl.style.color = 'var(--turq, #3FB8B0)';
      }
    }

    /* O botão de remover só existe quando há hospedagem escolhida. */
    var removeLodgingBtn = document.getElementById('btn-remove-lodging');
    if (removeLodgingBtn) removeLodgingBtn.hidden = !(state.lodging && state.lodging.innName);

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
