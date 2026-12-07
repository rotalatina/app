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
      state = window.BC_SALE_STATE.setPackage(pkgFromUrl);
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

  function renderInnsList() {
    var containerEl = document.getElementById('inns-container');
    if (!containerEl || loadedInns.length === 0) return;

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

    containerEl.innerHTML = innsToRender.map(function (inn) {
      var isCollective = (currentMode === 'coletivo');
      var privateTiers = isCollective ? [] : normalizePrivateTiers(inn.approved_private_tiers);
      var priceDisplay = '';
      var priceUnit = '';
      var priceNum = 0;
      var isAvailable = true;
      var tierOptionsHtml = '';
      var priceInfo = 'Tarifa congelada oficial';

      if (isCollective) {
        priceNum = Number(inn.approved_collective_price || 0);
        if (priceNum > 0) {
          var extraCol = extraPriceDisplay(priceNum, 1, ' extra / pessoa');
          priceDisplay = extraCol.display;
          priceUnit = extraCol.unit;
          priceInfo = extraCol.info;
        } else {
          isAvailable = false;
          priceDisplay = 'Indisponível';
          priceUnit = '';
          priceInfo = 'Sem tarifa homologada';
        }
      } else {
        // Ocupação escolhida no card, a partir dos tiers reais da acomodação.
        if (!privateTiers.length) {
          isAvailable = false;
          priceDisplay = 'Indisponível';
          priceUnit = '';
          priceInfo = 'Sem tarifa homologada';
        } else {
          var chosen = privateTiers[0];
          priceNum = chosen.price;
          var extraPriv = extraPriceDisplay(priceNum, chosen.guests, ' extra · total (' + chosen.guests + (chosen.guests === 1 ? ' hóspede' : ' hóspedes') + ')');
          priceDisplay = extraPriv.display;
          priceUnit = extraPriv.unit;
          priceInfo = extraPriv.info;
          tierOptionsHtml =
            '<div class="flow-tier-wrap">' +
              '<div class="flow-tier-label">Ocupação do quarto</div>' +
              '<div class="flow-tier-options" role="group" aria-label="Ocupação do quarto">' +
                privateTiers.map(function (t, idx) {
                  var tierExtra = lodgingExtraFor(t.price, t.guests);
                  return '<button type="button" class="flow-tier-btn' + (idx === 0 ? ' is-active' : '') + '"' +
                    ' data-guests="' + t.guests + '" data-price="' + t.price + '"' +
                    ' aria-pressed="' + (idx === 0 ? 'true' : 'false') + '">' +
                      '<span>' + t.guests + (t.guests === 1 ? ' hóspede' : ' hóspedes') + '</span>' +
                      '<span class="flow-tier-price">' + (tierExtra <= 0 ? 'Incluso' : formatMoney(tierExtra)) + '</span>' +
                    '</button>';
                }).join('') +
              '</div>' +
            '</div>';
        }
      }

      var photoUrl = inn.cover_photo_url || '../img-videos/fotos-gerais/ilha-grande-mar.jpg';
      var blueSealHtml = inn.is_blue_seal
        ? '<div class="flow-blue-seal-badge">🛡️ Selo Azul Curadoria</div>'
        : '';

      var actionBtnHtml = isAvailable
        ? '<button type="button" class="btn btn-gold btn-sm btn-select-inn" data-inn-id="' + inn.id + '" style="margin-top:0.5rem;width:100%;">' +
            'Selecionar Pousada' +
          '</button>'
        : '<button type="button" class="btn btn-outline btn-sm" disabled style="margin-top:0.5rem;width:100%;opacity:0.5;cursor:not-allowed;">' +
            'Indisponível nesta ocupação' +
          '</button>';

      var selectedGuestsAttr = (!isCollective && privateTiers.length)
        ? ' data-selected-guests="' + privateTiers[0].guests + '"'
        : '';

      return '<article class="flow-inn-card" data-inn-id="' + inn.id + '"' + selectedGuestsAttr + '>' +
        '<div class="flow-inn-media">' +
          '<img class="flow-inn-img" src="' + photoUrl + '" alt="' + (inn.name || 'Pousada') + '" loading="lazy">' +
          blueSealHtml +
        '</div>' +
        '<div class="flow-inn-body">' +
          '<div class="flow-inn-head">' +
            '<h3>' + (inn.name || 'Pousada Parceira') + '</h3>' +
            '<div class="flow-inn-location">📍 ' + (inn.address || 'Enseada de Araçatiba') + ', Ilha Grande • RJ</div>' +
          '</div>' +
          '<p class="flow-inn-desc">' + (inn.description || 'Pousada oficial parceira do evento Bachatas do Caribe 2027.') + '</p>' +
        '</div>' +
        '<div class="flow-inn-pricing-col">' +
          '<div class="flow-price-subtitle">' + (isCollective ? 'Tarifa Coletiva' : 'Tarifa Privativa') + '</div>' +
          '<div class="flow-price-val">' + priceDisplay + '<small style="font-size:0.75rem;font-weight:400;color:var(--muted);">' + priceUnit + '</small></div>' +
          '<div class="flow-price-info">' + priceInfo + '</div>' +
          tierOptionsHtml +
          actionBtnHtml +
        '</div>' +
      '</article>';
    }).join('');

    // Escolha da ocupação dentro de cada acomodação: preço acompanha o tier real.
    containerEl.querySelectorAll('.flow-tier-btn').forEach(function (btn) {
      btn.addEventListener('click', function (e) {
        e.stopPropagation();
        var card = btn.closest('.flow-inn-card');
        if (!card) return;
        card.querySelectorAll('.flow-tier-btn').forEach(function (b) {
          b.classList.remove('is-active');
          b.setAttribute('aria-pressed', 'false');
        });
        btn.classList.add('is-active');
        btn.setAttribute('aria-pressed', 'true');
        var guests = parseInt(btn.getAttribute('data-guests'), 10);
        var price = Number(btn.getAttribute('data-price'));
        card.setAttribute('data-selected-guests', String(guests));
        var valEl = card.querySelector('.flow-price-val');
        if (valEl) {
          var extraSel = extraPriceDisplay(price, guests, ' extra · total (' + guests + (guests === 1 ? ' hóspede' : ' hóspedes') + ')');
          valEl.innerHTML = extraSel.display +
            '<small style="font-size:0.75rem;font-weight:400;color:var(--muted);">' +
            extraSel.unit + '</small>';
          var infoSel = card.querySelector('.flow-price-info');
          if (infoSel) infoSel.textContent = extraSel.info;
        }
      });
    });

    // Adiciona evento de seleção para cada botão ativo
    containerEl.querySelectorAll('.btn-select-inn').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var innId = btn.getAttribute('data-inn-id');
        var selectedInn = innsToRender.find(function (i) { return String(i.id) === String(innId); });
        if (!selectedInn) return;

        var priceNum = 0;
        var guestsCount = 1;
        if (currentMode === 'coletivo') {
          priceNum = Number(selectedInn.approved_collective_price || 0);
          if (priceNum <= 0) return;
        } else {
          var card = btn.closest('.flow-inn-card');
          guestsCount = parseInt(card ? card.getAttribute('data-selected-guests') : '0', 10);
          var tiers = normalizePrivateTiers(selectedInn.approved_private_tiers);
          var tier = tiers.find(function (t) { return t.guests === guestsCount; });
          if (!tier) tier = tiers[0];
          if (!tier) return;
          guestsCount = tier.guests;
          priceNum = tier.price;
        }

        if (window.BC_SALE_STATE) {
          window.BC_SALE_STATE.setLodging({
            mode: currentMode,
            profile: currentMode === 'coletivo' ? currentProfile : null,
            bookingMode: currentMode === 'coletivo' ? 'shared' : 'private',
            occupancy: guestsCount,
            guestsCount: guestsCount,
            /* Chave canonica da escolha publica; o quarto operacional e
               derivado no backend, sem UUID inventado no navegador. */
            innId: selectedInn.id,
            publicLodgingId: selectedInn.id,
            innName: selectedInn.name,
            isBlueSeal: !!selectedInn.is_blue_seal,
            price: priceNum
          });
        }

        if (window.BC_SALE_STATE && typeof window.BC_SALE_STATE.saveState === 'function') {
          window.BC_SALE_STATE.saveState({ lodgingStepDone: true });
        }
        if (window.BC_SOFT_NAV && typeof window.BC_SOFT_NAV.navigate === 'function') {
          window.BC_SOFT_NAV.navigate('./adicionais.html');
        } else {
          window.location.href = './adicionais.html';
        }
      });
    });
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
