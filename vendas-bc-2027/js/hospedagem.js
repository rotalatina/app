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
  var includedOnly = false; // filtro "Incluso no pacote" (09/12/2026): mostra só o que não tem acréscimo para esta compra; sobrevive a re-renders e à troca de modo
  var loadedInns = [];
  var lodgingReady = false;
  var pendingScrollAfterLoad = false;

  document.addEventListener('DOMContentLoaded', initHospedagem);

  async function initHospedagem() {
    var state0 = window.BC_SALE_STATE ? window.BC_SALE_STATE.getState() : {};
    var isExtra = !!(window.BC_SALE_STATE && typeof window.BC_SALE_STATE.isExtraPurchase === 'function' &&
      window.BC_SALE_STATE.isExtraPurchase(state0));
    // 1. Renderiza cabeçalho e stepper compartilhado
    if (window.BC_SALE_STATE && window.BC_SALE_STATE.renderFlowHeader) {
      /* Voltar destrutivo (09/12/2026): pede confirmação antes de zerar
         a venda — é o único Voltar do fluxo que apaga o estado. No
         continuar comprando, voltar é para os Adicionais. */
      if (isExtra) {
        window.BC_SALE_STATE.renderFlowHeader('flow-header-container', 'hospedagem', './adicionais.html');
      } else {
        window.BC_SALE_STATE.renderFlowHeader('flow-header-container', 'hospedagem', './index.html#formatos', { confirmReset: true });
      }
    }

    // 2. Sincroniza pacote com a URL ou estado
    var state = state0;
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

    if (!isExtra && pkgFromUrl && (!state.packageCode || state.packageCode !== pkgFromUrl || !state.basePrice)) {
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

    /* Código do quarto compartilhado (?codigo=BDC-12345, link do convite):
       lê na entrada e guarda no estado — viaja no sessionStorage pelas
       páginas do fluxo (hospedagens → adicionais → resumo). */
    if (!isExtra) state = readRoomShareCodeParam(state);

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

    // 3. Atualiza o resumo inferior
    updateSummaryBar();

    // 4. Configura ouvintes dos seletores de modalidade
    setupModalityListeners();

    // 4b. Filtro "Incluso no pacote" (liga/desliga, sem tocar em preços)
    setupIncludedOnlyFilter();
    /* Volta da pousada com o filtro ligado (?incluido=1): o filtro volta
       junto — sem isso ele nasceria desligado a cada retorno da pousada. */
    if (params.get('incluido') === '1') setIncludedOnly(true);

    // 5. Configura botões de avançar/pular
    setupNavigationButtons();

    // 5b. Código do quarto compartilhado (acompanhante): campo + validação.
    renderRoomShareBox(state);
    autoValidateRoomShareBox();

    // 6. Carrega pousadas homologadas da view pública
    await loadPublicLodging();
  }

  function prefersReducedMotion() {
    return !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  }

  function formatMoney(value) {
    return 'R$ ' + Number(value).toLocaleString('pt-BR');
  }

  /* ---------------------------------------------------------
     QUARTO COMPARTILHADO — código do convite (09/12/2026)
     O código (BDC-12345) identifica o quarto privativo da compradora.
     A validação é só leitura, pela RPC bdc2027_validate_room_code.
     Sem login, o código fica guardado como provisório e é validado de
     verdade no resumo (que exige login). A palavra "crédito" nunca
     aparece para o cliente.
     --------------------------------------------------------- */
  var ROOM_SHARE_CODE_RE = /^BDC-\d{5}$/;
  var roomShareNotice = null; // { kind: 'error'|'info', text }
  var roomShareFormOpen = false;
  function normalizeRoomShareCode(value) {
    return String(value == null ? '' : value).trim().toUpperCase();
  }
  /* Mesmas mensagens do resumo (Max, 12/12/2026): quarto cheio diz
     quantas vagas restam e e-mail não declarado nomeia a dona. */
  var ROOM_SHARE_ERROR_MESSAGES = {
    ROOM_CODE_NOT_FOUND: 'Código não encontrado. Confira o código do e-mail e tente de novo.',
    ROOM_CODE_RESERVATION_NOT_CONFIRMED: 'A reserva deste quarto ainda não está confirmada.',
    ROOM_CODE_RESERVATION_CANCELLED: 'Este quarto foi cancelado e não está mais disponível.',
    ROOM_CODE_FULL: 'Este quarto já está completo.',
    ROOM_CODE_EMAIL_NOT_DECLARED: 'Este código não é para o seu e-mail. Peça para a dona do quarto te cadastrar na Minha Conta.',
    ROOM_CODE_OTHER_LODGING: 'Você já tem uma hospedagem confirmada para o evento. Para dividir este quarto, libere a sua reserva primeiro (fale com a organização).',
    ROOM_CODE_ALREADY_LINKED: 'Este código já foi usado por você para este quarto.',
    ROOM_CODE_INVALID_INPUT: 'Informe um código e um e-mail válidos.',
    PACKAGE_NOT_FOUND: 'Pacote inexistente.'
  };
  function roomShareErrorMessage(errorCode, data) {
    var code = String(errorCode || '');
    var d = data || {};
    if (code === 'ROOM_CODE_FULL' && d.remaining_vagas != null) {
      var restam = Number(d.remaining_vagas);
      if (isFinite(restam) && restam > 0) {
        return 'Restam ' + restam + (restam > 1 ? ' vagas' : ' vaga') + ' neste quarto.';
      }
      return 'Este quarto já está completo.';
    }
    if (code === 'ROOM_CODE_EMAIL_NOT_DECLARED' && d.buyer_name) {
      return 'Este código não é para o seu e-mail. Peça para ' + d.buyer_name + ' te cadastrar na Minha Conta.';
    }
    return ROOM_SHARE_ERROR_MESSAGES[code] ||
      'Não foi possível validar o código agora. Tente novamente.';
  }
  /* Validação guardada no estado, só vale sem quarto próprio e para o
     pacote com o qual foi validada (trocar de pacote invalida). */
  function validatedRoomShare(state) {
    var st = state || {};
    var v = st.roomShareValidated;
    if (!v || !v.code) return null;
    if (st.lodging && st.lodging.innId) return null;
    if (v.packageCode && st.packageCode && String(v.packageCode) !== String(st.packageCode)) return null;
    return v;
  }
  /* Lê ?codigo= na URL e guarda no estado (provisório até validar). Um
     código novo substitui o anterior e invalida a validação dele. Com
     quarto próprio escolhido o código não se aplica e é limpo. Mesmo
     padrão de home.js / adicionais.js / resumo.js. */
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
  async function callValidateRoomCode(code, email, packageCode, ticketCount, emails) {
    var client = window.BC_SALE_STATE && window.BC_SALE_STATE.getAuthClient
      ? window.BC_SALE_STATE.getAuthClient() : null;
    if (!client || typeof client.rpc !== 'function') throw new Error('Cliente de acesso indisponível.');
    var res = await client.rpc('bdc2027_validate_room_code', {
      p_code: code,
      p_email: email,
      p_package_code: packageCode,
      p_ticket_count: ticketCount,
      p_participant_emails: Array.isArray(emails) ? emails : [email]
    });
    if (res && res.error) throw new Error(res.error.message || 'Não foi possível validar o código.');
    return (res && res.data) || null;
  }

  /* Regra de hospedagem (08/12/2026, quantidade do adicional Hospedagem):
     o pacote já cobre R$ 400 por pessoa com crédito — Experience/Confort
     no preço base (crédito 400 x ingressos); Essencial/Monte no adicional
     de R$ 500 para as pessoas do pedido (sem seletor de quantidade;
     crédito 400 x ingressos). Pessoas hospedadas = ingressos. O card mostra só o extra acima do crédito; tarifa
     coberta aparece como "Incluso no pacote". No privativo o preço do tier
     é o total do quarto e o extra é quarto − 400 x crédito; no coletivo a
     tarifa é por pessoa e o extra total é P x tarifa − 400 x crédito. */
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

  /* Quem pagou o adicional Hospedagem (Essencial/Monte) não lê
     "Incluso no pacote": tarifa coberta é "Sem extra" além do adicional. */
  function paidLodgingAddon() {
    try {
      return !!(window.BC_SALE_STATE && typeof window.BC_SALE_STATE.lodgingAddonQty === 'function' &&
        window.BC_SALE_STATE.lodgingAddonQty() > 0);
    } catch (e) { return false; }
  }
  function coveredDisplay() {
    return paidLodgingAddon()
      ? { display: 'Sem extra', unit: '', info: 'Tarifa coberta pelo adicional de hospedagem', extra: 0 }
      : { display: 'Incluso no pacote', unit: '', info: 'Tarifa coberta pelo seu pacote', extra: 0 };
  }

  function lodgingExtraFor(listedPrice, persons) {
    var listed = Number(listedPrice || 0);
    if (!Number.isFinite(listed) || listed <= 0) return 0;
    /* 0 pessoas com crédito = tarifa cheia (09/12/2026): sem o adicional
       Hospedagem não há crédito — o mínimo antigo de 1 pessoa inventava
       R$ 400 de crédito no preço exibido do quarto. */
    return Math.max(0, listed - 400 * Math.max(0, Number(persons || 0) || 0));
  }

  /* Extra total da hospedagem para a compra. */
  function lodgingExtraTotal(listedPrice, mode) {
    var listed = Number(listedPrice || 0);
    if (!Number.isFinite(listed) || listed <= 0) return 0;
    var credit = 400 * lodgingCreditPersons();
    if (mode === 'privativo') return Math.max(0, listed - credit);
    return Math.max(0, lodgingPeople() * listed - credit);
  }

  /* Preço de tabela de um quarto privativo: o tier da capacidade do quarto
     (rooms_configuration), nunca um valor fixo. Sem tier, sem preço. */
  function privateRoomPrice(inn, room) {
    var cap = Number(room && room.commercial_capacity || 0) || 0;
    if (!cap) return null;
    var tiers = normalizePrivateTiers(inn && inn.approved_private_tiers);
    for (var i = 0; i < tiers.length; i++) {
      if (tiers[i].guests === cap) return tiers[i].price;
    }
    return null;
  }

  /* Vagas por modalidade (18/12/2026): o backend devolve coletivo e
     privativo separados — coletivo é o tipo da tarifa coletiva menos
     ocupados/pendentes/travas; privativo são as unidades vendáveis
     agora. Sem dado da RPC, nenhum número é inventado e a seleção
     segue para a checagem final do servidor. */
  function innModeAvailability(inn, mode) {
    if (!inn || !inn.mode_availability) return null;
    var m = mode === 'coletivo' ? inn.mode_availability.collective
      : inn.mode_availability.private;
    return m && typeof m === 'object' ? m : null;
  }
  function innModeRemaining(inn, mode) {
    var m = innModeAvailability(inn, mode);
    if (!m || m.remaining == null) return null;
    var n = Number(m.remaining);
    return isFinite(n) ? n : null;
  }
  /* Lotado para ESTA compra: coletivo sem vagas para as pessoas
     hospedadas; privativo sem unidade livre que comporte o grupo. */
  function innModeSoldOut(inn, mode) {
    var m = innModeAvailability(inn, mode);
    if (!m) return false;
    if (m.sellable === false) return true;
    if (mode === 'coletivo') {
      var rem = innModeRemaining(inn, mode);
      return rem != null && rem < lodgingPeople();
    }
    var units = Array.isArray(m.units) ? m.units : null;
    if (!units) return m.sold_out === true;
    return !units.some(function (u) {
      return Number(u && u.capacity || 0) >= lodgingPeople();
    });
  }

  /* Filtro "Incluso no pacote" (09/12/2026): qualifica pelos dados de
     tarifa do cadastro, reutilizando lodgingExtraTotal — extra zero para o
     estado atual da venda. Coletivo: a tarifa coletiva dá extra zero.
     Privativo: pelo menos um quarto qualifica — preço de tabela com extra
     zero E capacidade para as pessoas hospedadas (quarto que não comporta
     o grupo não pode ser escolhido, então não qualifica). Lotado na
     modalidade não qualifica (18/12/2026): incluso sem vaga não é opção
     para esta compra; no privativo o quarto qualificado precisa estar
     livre agora, não só existir no cadastro. */
  function innQualifiesIncluded(inn, mode) {
    if (!inn) return false;
    if (innModeSoldOut(inn, mode)) return false;
    if (mode === 'coletivo') {
      var collectivePrice = Number(inn.approved_collective_price || 0);
      return collectivePrice > 0 && lodgingExtraTotal(collectivePrice, 'coletivo') <= 0;
    }
    var avail = innModeAvailability(inn, mode);
    var freeUnits = avail && Array.isArray(avail.units) ? avail.units : null;
    var rooms = Array.isArray(inn.rooms_configuration) ? inn.rooms_configuration : [];
    return rooms.some(function (room) {
      var cap = Number(room && room.commercial_capacity || 0) || 0;
      var price = privateRoomPrice(inn, room);
      if (price == null || cap < lodgingPeople() ||
          lodgingExtraTotal(price, 'privativo') > 0) return false;
      if (!freeUnits) return true;
      return freeUnits.some(function (u) {
        return Number(u && u.capacity || 0) === cap;
      });
    });
  }

  /* Liga/desliga do filtro: só muda a lista exibida — preços, resumo e
     total não mudam. O estado vive no módulo, então sobrevive a
     re-renders e à troca de modalidade. */
  function setIncludedOnly(on) {
    includedOnly = !!on;
    var btn = document.getElementById('btn-included-only');
    if (btn) {
      btn.classList.toggle('is-active', includedOnly);
      btn.setAttribute('aria-pressed', includedOnly ? 'true' : 'false');
    }
    syncIncludedOnlyUrl();
    renderInnsList();
  }

  /* O estado do filtro viaja na URL (?incluido=1): é assim que ele chega
     à página da pousada e volta dela sem se perder — sem tocar no
     sessionStorage da venda e sem persistir ao sair do fluxo por outro
     caminho (o comportamento documentado da frente anterior). */
  function syncIncludedOnlyUrl() {
    try {
      if (!window.history || typeof window.history.replaceState !== 'function') return;
      if (!window.location || typeof window.location.pathname !== 'string') return;
      var u = new URLSearchParams(window.location.search || '');
      if (includedOnly) u.set('incluido', '1'); else u.delete('incluido');
      var qs = u.toString();
      window.history.replaceState(null, '', window.location.pathname + (qs ? '?' + qs : '') + (window.location.hash || ''));
    } catch (e) {}
  }

  function setupIncludedOnlyFilter() {
    var btn = document.getElementById('btn-included-only');
    if (!btn || btn.dataset.boundIncludedOnly) return;
    btn.dataset.boundIncludedOnly = '1';
    btn.addEventListener('click', function () { setIncludedOnly(!includedOnly); });
  }

  function extraPriceDisplay(listedPrice, persons, unitSuffix) {
    var extra = lodgingExtraFor(listedPrice, persons);
    if (extra <= 0) {
      return coveredDisplay();
    }
    return { display: formatMoney(extra), unit: unitSuffix, info: 'Diferença acima da tarifa do pacote', extra: extra };
  }

  function extraPriceDisplayFor(listedPrice, mode, unitSuffix) {
    var extra = lodgingExtraTotal(listedPrice, mode);
    if (extra <= 0) {
      return coveredDisplay();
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
        isBlueSeal: sameMode ? !!lod.isBlueSeal : false,
        /* Quarto escolhido (09/12/2026, auditoria do filtro): sem isso a
           reentrada na pousada apagava o quarto da venda — o resumo
           perdia o nome do quarto e a grade não o reconhecia como
           selecionado. Só vale no mesmo modo; trocar de modo limpa. */
        roomId: sameMode ? (lod.roomId || null) : null,
        roomName: sameMode ? (lod.roomName || null) : null,
        unitId: sameMode ? (lod.unitId || null) : null,
        unitLabel: sameMode ? (lod.unitLabel || null) : null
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
        el.classList.toggle('is-hidden', !show);
        el.classList.remove('is-revealing');
        if (show) {
          void el.offsetWidth;
          el.classList.add('is-revealing');
        }
      }
      revealSuboptions(wrapProfiles, mode === 'coletivo');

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
      document.querySelectorAll('.flow-profile-pill').forEach(function (b) {
        b.classList.remove('is-active');
        b.setAttribute('aria-pressed', 'false');
      });
    }

    // Restaura modalidade somente se já existir escolha salva no carrinho
    var initialState = window.BC_SALE_STATE ? window.BC_SALE_STATE.getState() : {};
    if (initialState && initialState.lodging && initialState.lodging.mode) {
      if (initialState.lodging.mode === 'coletivo' && initialState.lodging.profile) {
        currentProfile = initialState.lodging.profile;
        document.querySelectorAll('.flow-profile-pill').forEach(function (b) {
          var isCurrentProfile = b.getAttribute('data-profile') === currentProfile;
          b.classList.toggle('is-active', isCurrentProfile);
          b.setAttribute('aria-pressed', isCurrentProfile ? 'true' : 'false');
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
        profileButtons.forEach(function (b) {
          b.classList.remove('is-active');
          b.setAttribute('aria-pressed', 'false');
        });
        btn.classList.add('is-active');
        btn.setAttribute('aria-pressed', 'true');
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

  }

  function setupNavigationButtons() {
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

    if (continueEmpty) continueEmpty.addEventListener('click', advanceWithoutLodging);

    /* "Escolher Outro Pacote" (estado vazio) tem a mesma intenção
       destrutiva do Voltar da hospedagem: passa pelo mesmo modal de
       confirmação em vez de zerar a venda em silêncio (09/12/2026). */
    var anotherPkg = document.getElementById('btn-choose-another-package');
    if (anotherPkg && !anotherPkg.dataset.boundResetConfirm) {
      anotherPkg.dataset.boundResetConfirm = '1';
      anotherPkg.addEventListener('click', function (e) {
        e.preventDefault();
        if (window.BC_SALE_STATE && typeof window.BC_SALE_STATE.confirmResetAndGoHome === 'function') {
          window.BC_SALE_STATE.confirmResetAndGoHome();
        }
      });
    }

    /* A barra fixa NÃO tem botão Remover (08/12/2026): o desclicar é o
       botão "Remover" do card da pousada escolhida. */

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

  /* ---------------------------------------------------------
     CÓDIGO DO QUARTO COMPARTILHADO (acompanhante)
     Link "Vou dividir um quarto já reservado (tenho um código)" abre o
     campo ali mesmo; com o código (da URL ou digitado) a página mostra
     o quarto compartilhado e o Avançar funciona sem escolher quarto —
     ele não escolhe nada, basta avançar. Quem chega sem código compra
     normalmente: a página não muda para ele. A validação de verdade
     acontece no resumo (que exige login); aqui, sem login, o código
     fica guardado como provisório, com o aviso.
     --------------------------------------------------------- */
  function renderRoomShareBox(state) {
    var box = document.getElementById('room-share-box');
    if (!box) return;
    var st = state || (window.BC_SALE_STATE ? window.BC_SALE_STATE.getState() : {});
    /* Quarto próprio escolhido: o código não se aplica. */
    if (st.lodging && st.lodging.innId) { box.innerHTML = ''; updateSummaryBar(); return; }
    var v = validatedRoomShare(st);
    var code = String(st.roomShareCode || '');
    var html = '';
    if (v && v.code) {
      var occupantsNames = (Array.isArray(v.occupantsDetail) ? v.occupantsDetail : [])
        .map(function (o) { return String((o && o.full_name) || '').trim(); }).filter(Boolean);
      html = '<div class="rs-card rs-card--ok">' +
        '<p class="rs-eyebrow"><span class="rs-dot"></span>Código validado</p>' +
        '<p class="rs-title">Você vai dividir o quarto ' + escHtml(v.roomName || '') +
          (v.unitLabel && v.unitLabel !== v.roomName ? ' · ' + escHtml(v.unitLabel) : '') +
          ' da pousada ' + escHtml(v.innName || '') + ' com ' + escHtml(v.buyerName || '') + '.</p>' +
        (v.remainingVagas != null && v.roomCapacity
          ? '<p class="rs-meta">' + v.remainingVagas + ' vagas restantes de ' + v.roomCapacity + '</p>'
          : '') +
        (occupantsNames.length
          ? '<p class="rs-meta">Já no quarto: ' + occupantsNames.map(escHtml).join(', ') + '</p>'
          : '') +
        '<div class="rs-actions"><button type="button" data-room-share-action="clear" class="rs-clear">Trocar código</button></div>' +
      '</div>';
    } else {
      var showForm = roomShareFormOpen || !!code;
      html = '<div class="rs-open-wrap">' +
        '<button type="button" data-room-share-action="open" class="rs-open" aria-controls="room-share-form" aria-expanded="' + (showForm ? 'true' : 'false') + '">Vou dividir um quarto já reservado (tenho um código)</button>' +
      '</div>' +
      '<div id="room-share-form" class="rs-card' + (showForm ? '' : ' is-hidden') + '">' +
        '<p class="rs-eyebrow"><span class="rs-dot"></span>Código do quarto</p>' +
        '<div class="rs-row">' +
          '<input type="text" id="room-share-code-input" class="rs-input" value="' + escHtml(code) + '" placeholder="BDC-12345" autocomplete="off" spellcheck="false" aria-label="Código do quarto compartilhado">' +
          '<button type="button" data-room-share-action="validate" class="rs-validate">Validar</button>' +
        '</div>' +
        '<p class="rs-hint">Código do e-mail do convite.</p>' +
      '</div>';
    }
    if (roomShareNotice) {
      html += '<p class="rs-notice rs-notice--' + (roomShareNotice.kind === 'info' ? 'info' : 'error') + '">' + escHtml(roomShareNotice.text) + '</p>';
    }
    box.innerHTML = html;

    /* Um único ouvinte no container (delegação): cada tecla já guarda o
       código provisório no estado; o Validar chama a RPC quando há login
       e só guarda o provisório quando não há. Anexado uma só vez. */
    if (!box.__roomShareListener) {
      box.__roomShareListener = true;
      box.addEventListener('input', function (ev) {
        var input = ev && ev.target;
        if (!input || input.id !== 'room-share-code-input') return;
        var value = normalizeRoomShareCode(input.value);
        var st2 = window.BC_SALE_STATE ? window.BC_SALE_STATE.getState() : {};
        if (value === String(st2.roomShareCode || '')) return;
        window.BC_SALE_STATE.saveState({ roomShareCode: value || null, roomShareValidated: null });
        updateSummaryBar();
      });
      box.addEventListener('click', function (ev) {
        var t = ev && ev.target;
        if (!t || typeof t.getAttribute !== 'function') return;
        var action = t.getAttribute('data-room-share-action');
        if (action === 'open') {
          roomShareFormOpen = true;
          renderRoomShareBox(window.BC_SALE_STATE ? window.BC_SALE_STATE.getState() : {});
          var input = document.getElementById('room-share-code-input');
          if (input && typeof input.focus === 'function') input.focus();
        } else if (action === 'validate') {
          validateRoomShareFromBox();
        } else if (action === 'clear') {
          window.BC_SALE_STATE.saveState({ roomShareCode: null, roomShareValidated: null });
          roomShareNotice = null;
          roomShareFormOpen = false;
          renderRoomShareBox(window.BC_SALE_STATE ? window.BC_SALE_STATE.getState() : {});
        }
      });
    }
    updateSummaryBar();
  }

  async function runRoomShareValidation(code, email) {
    var st = window.BC_SALE_STATE ? window.BC_SALE_STATE.getState() : {};
    var n = 1;
    try {
      if (window.BC_SALE_STATE && typeof window.BC_SALE_STATE.ticketCount === 'function') {
        n = window.BC_SALE_STATE.ticketCount(st);
      }
    } catch (e) { n = 1; }
    /* E-mails de todos os participantes (comprador primeiro): a RPC
       confere ficha por ficha contra o cadastro da dona do quarto. */
    var emails = [String(email || '').trim()];
    var parts = Array.isArray(st.participants) ? st.participants : [];
    for (var pi = 0; pi < n - 1; pi++) {
      emails.push(String((parts[pi] && parts[pi].email) || '').trim());
    }
    try {
      var data = await callValidateRoomCode(code, email, st.packageCode, n, emails);
      if (data && data.ok) {
        window.BC_SALE_STATE.saveState({
          roomShareCode: code,
          roomShareValidated: {
            code: code,
            email: email,
            innName: data.inn_name || '',
            roomName: data.room_name || '',
            unitLabel: data.unit_label || '',
            buyerName: data.buyer_name || '',
            discountPerTicket: Number(data.discount_per_ticket) || 0,
            remainingVagas: data.remaining_vagas,
            roomCapacity: data.room_capacity,
            occupants: data.occupants,
            occupantsDetail: Array.isArray(data.occupants_detail) ? data.occupants_detail : [],
            participants: Array.isArray(data.participants) ? data.participants : [],
            packageCode: st.packageCode,
            validatedFor: {
              emails: emails, packageCode: st.packageCode,
              ticketCount: n, buyerEmail: email
            }
          }
        });
        roomShareNotice = null;
      } else {
        window.BC_SALE_STATE.saveState({ roomShareCode: code, roomShareValidated: null });
        roomShareNotice = { kind: 'error', text: roomShareErrorMessage(data && data.error_code, data) };
      }
    } catch (e) {
      roomShareNotice = { kind: 'error', text: 'Não foi possível validar o código agora. Tente novamente.' };
    }
    renderRoomShareBox(window.BC_SALE_STATE ? window.BC_SALE_STATE.getState() : {});
  }

  async function validateRoomShareFromBox() {
    var input = document.getElementById('room-share-code-input');
    var code = normalizeRoomShareCode(input ? input.value : '');
    if (!ROOM_SHARE_CODE_RE.test(code)) {
      roomShareNotice = { kind: 'error', text: 'Informe um código válido (formato BDC-12345).' };
      renderRoomShareBox(window.BC_SALE_STATE ? window.BC_SALE_STATE.getState() : {});
      return;
    }
    var user = null;
    try {
      user = window.BC_SALE_STATE && window.BC_SALE_STATE.getCurrentUser
        ? await window.BC_SALE_STATE.getCurrentUser() : null;
    } catch (e) { user = null; }
    if (!user || !user.email) {
      /* Sem login: guarda o código como provisório e avisa — a validação
         de verdade acontece no resumo, depois do login. */
      window.BC_SALE_STATE.saveState({ roomShareCode: code });
      roomShareNotice = { kind: 'info', text: 'Código ' + code + ' guardado. Validação no resumo, após entrar.' };
      renderRoomShareBox(window.BC_SALE_STATE ? window.BC_SALE_STATE.getState() : {});
      return;
    }
    await runRoomShareValidation(code, user.email);
  }

  /* Código vindo do link do convite: se o acompanhante já estiver
     autenticado, valida agora; sem login, fica provisório. */
  async function autoValidateRoomShareBox() {
    var st = window.BC_SALE_STATE ? window.BC_SALE_STATE.getState() : {};
    var code = String(st.roomShareCode || '');
    if (!code || !ROOM_SHARE_CODE_RE.test(code)) return;
    if (st.lodging && st.lodging.innId) return;
    var v = validatedRoomShare(st);
    if (v && v.code === code) return;
    var user = null;
    try {
      user = window.BC_SALE_STATE && window.BC_SALE_STATE.getCurrentUser
        ? await window.BC_SALE_STATE.getCurrentUser() : null;
    } catch (e) { user = null; }
    if (!user || !user.email) return;
    await runRoomShareValidation(code, user.email);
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

      if (loadingEl) loadingEl.classList.add('is-hidden');

      if (res.error) {
        console.warn('Erro ao consultar view pública de hospedagem:', res.error);
        if (emptyEl) emptyEl.classList.remove('is-hidden');
        return;
      }

      loadedInns = Array.isArray(res.data) ? res.data : [];

      // Contagem de vagas (Fase 4, 10/12/2026 — Decisões 23/24): uma
      // chamada por pousada à RPC do backend; o card mostra "Restam N
      // vagas" ou "Esgotado". Se a RPC falhar, o card aparece sem o
      // selo (nunca um número inventado).
      await loadRemainingSeats();

      if (loadedInns.length === 0) {
        // Estado Vazio Honesto Canônico
        if (emptyEl) emptyEl.classList.remove('is-hidden');
        if (containerEl) containerEl.classList.add('is-hidden');
      } else {
        if (emptyEl) emptyEl.classList.add('is-hidden');
        /* Sem classe is-hidden: o CSS decide — coluna única no mobile,
           grade de 3 colunas no desktop (min-width: 861px). */
        if (containerEl) containerEl.classList.remove('is-hidden');
        renderInnsList();
      }
    } catch (err) {
      console.warn('Falha na requisição de hospedagem:', err);
      if (loadingEl) loadingEl.classList.add('is-hidden');
      if (emptyEl) emptyEl.classList.remove('is-hidden');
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

  /* Detalhe da pousada (08/12/2026): o detalhe inline foi removido — a
     lista vira só lista e o clique navega para pousada.html/js, que mostra
     o detalhe em largura total (fotos, descrição, quartos e seleção).
     Na lista ficam só foto de capa, descrição e (no coletivo) o preço; no
     privativo não aparece valor na lista, porque o quarto é escolhido na
     página da pousada. */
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
    updateSummaryBar();
    var newTotal = prevTotal;
    if (window.BC_SALE_STATE && typeof window.BC_SALE_STATE.calculateTotal === 'function') {
      try { newTotal = window.BC_SALE_STATE.calculateTotal(window.BC_SALE_STATE.getState()); } catch (e) {}
    }
    animateSummaryBump(newTotal - prevTotal);
    /* Sem seleção, volta a lista. */
    renderInnsList();
  }

  /* Lista vira só lista (08/12/2026): o clique no card / "Ver pousada"
     navega para a página dedicada da pousada (pousada.html/js), que mostra
     o detalhe em largura total — fotos, descrição, quartos e seleção.
     A soft-nav não conhece pousada.html e cai no location.href sozinha;
     o fallback cobre o caso de BC_SOFT_NAV não existir. */
  function navigateToInn(innId) {
    if (!innId) return;
    /* Trava do perfil coletivo: sem perfil escolhido não há para onde ir. */
    if (currentMode === 'coletivo' && !currentProfile) return;
    /* Lotado na modalidade não abre para seleção (18/12/2026) — a
       pousada já escolhida continua abrindo para desclicar. */
    var targetInn = null;
    for (var ti = 0; ti < loadedInns.length; ti++) {
      if (String(loadedInns[ti].id) === String(innId)) { targetInn = loadedInns[ti]; break; }
    }
    var stSel = window.BC_SALE_STATE ? window.BC_SALE_STATE.getState() : {};
    var selId = stSel && stSel.lodging
      ? (stSel.lodging.innId || stSel.lodging.publicLodgingId || null) : null;
    if (targetInn && innModeSoldOut(targetInn, currentMode) &&
        !(selId && String(selId) === String(innId))) return;
    /* Escolher a própria pousada anula o código do quarto compartilhado:
       o acompanhante passa a comprar o quarto dele (o backend recusa
       lodging + room_share_code juntos). */
    var st0 = window.BC_SALE_STATE ? window.BC_SALE_STATE.getState() : {};
    if (st0.roomShareCode || st0.roomShareValidated) {
      window.BC_SALE_STATE.saveState({ roomShareCode: null, roomShareValidated: null });
      roomShareNotice = null;
    }
    var url = './pousada.html?inn=' + encodeURIComponent(innId) +
      '&mode=' + encodeURIComponent(currentMode);
    if (currentProfile) url += '&profile=' + encodeURIComponent(currentProfile);
    /* Filtro "Incluso no pacote" (09/12/2026): o estado viaja na URL —
       sem isso a pousada abria mostrando todos os quartos, inclusive os
       com acréscimo, e o filtro morria na fronteira entre as páginas. */
    if (includedOnly) url += '&incluido=1';
    if (window.BC_SOFT_NAV && typeof window.BC_SOFT_NAV.navigate === 'function') {
      window.BC_SOFT_NAV.navigate(url);
    } else {
      window.location.href = url;
    }
  }

  // Contagem de vagas (Fase 4, 10/12/2026 — Decisões 23/24; por
  // modalidade em 18/12/2026): uma chamada por pousada à RPC do
  // backend (bdc2027_inn_remaining_seats). Coletivo e privativo têm
  // número próprio — nunca o total da pousada nos dois modos.
  async function loadRemainingSeats() {
    var client = window.BC_SALE_STATE ? window.BC_SALE_STATE.getAuthClient() : null;
    if (!client || !loadedInns.length) return;
    await Promise.all(loadedInns.map(async function (inn) {
      try {
        var res = await client.rpc('bdc2027_inn_remaining_seats', { p_inn_id: inn.id });
        if (!res.error && res.data) {
          inn.mode_availability = {
            collective: res.data.collective || null,
            private: res.data.private || null,
            units: Array.isArray(res.data.units) ? res.data.units : []
          };
        }
      } catch (e) {
        console.warn('Contagem de vagas indisponível para ' + (inn.name || inn.id) + ':', e);
      }
    }));
  }

  function renderInnsList() {
    var containerEl = document.getElementById('inns-container');
    if (!containerEl || loadedInns.length === 0) return;

    if (!currentMode) {
      containerEl.innerHTML = '<div class="flow-empty-box">' +
        '<h3 class="flow-empty-title">Escolha sua modalidade acima</h3>' +
        '<p class="flow-empty-desc">Privativo ou Compartilhado para ver as pousadas de Araçatiba.</p>' +
      '</div>';
      return;
    }

    /* Trava do perfil coletivo (08/12/2026): no modo coletivo as pousadas
       só aparecem depois de o cliente clicar num perfil (Feminino,
       Masculino ou Misto). Sem perfil não há o que registrar no pedido, e
       o cliente podia pular a escolha sem perceber. No privativo não há
       perfil e nada muda. */
    if (currentMode === 'coletivo' && !currentProfile) {
      containerEl.innerHTML = '<div class="flow-empty-box">' +
        '<h3 class="flow-empty-title">Escolha o perfil do quarto compartilhado</h3>' +
        '<p class="flow-empty-desc">Feminino, Masculino ou Misto — escolha acima para ver as pousadas.</p>' +
      '</div>';
      return;
    }

    // 1. Filtra estritamente pela modalidade ativa conforme homologado pela curadoria
    var innsToRender = loadedInns.filter(function (inn) {
      return currentMode === 'coletivo' ? !!inn.allows_collective : !!inn.allows_private;
    });

    if (innsToRender.length === 0) {
      containerEl.innerHTML = '<div class="flow-empty-box">' +
        '<h3 class="flow-empty-title">Nenhuma pousada com modalidade ' + (currentMode === 'coletivo' ? 'coletiva' : 'privativa') + ' disponível</h3>' +
        '<p class="flow-empty-desc">Sem vagas nesta modalidade no momento.</p>' +
      '</div>';
      return;
    }

    var savedState = window.BC_SALE_STATE ? window.BC_SALE_STATE.getState() : {};
    var selectedInnId = savedState && savedState.lodging
      ? (savedState.lodging.innId || savedState.lodging.publicLodgingId || null) : null;

    /* Filtro "Incluso no pacote" (09/12/2026): só a lista exibida muda.
       A pousada/quarto já escolhido continua aparecendo mesmo sem
       qualificar — a seleção se mantém registrada e visível, e o resumo e
       o total ficam intactos. No privativo a qualificação é por quarto:
       a pousada entra na lista se ao menos um quarto qualificar; a
       filtragem dos quartos dentro do card vive na página da pousada
       (pousada.js), que já marca cada quarto qualificado como
       "Incluso no pacote" — a lista aqui não renderiza quartos. */
    if (includedOnly) {
      var filteredInns = innsToRender.filter(function (inn) {
        if (selectedInnId && String(selectedInnId) === String(inn.id)) return true;
        return innQualifiesIncluded(inn, currentMode);
      });
      if (filteredInns.length === 0) {
        containerEl.innerHTML = '<div class="flow-empty-box">' +
          '<h3 class="flow-empty-title">Nenhuma pousada inclusa no pacote nesta modalidade</h3>' +
          '<p class="flow-empty-desc">Nenhuma sem acréscimo no momento. Veja todas as pousadas.</p>' +
          '<div class="flow-empty-actions">' +
            '<button type="button" id="btn-show-all-inns" class="btn btn-outline">Ver todas as pousadas</button>' +
          '</div>' +
        '</div>';
        var showAllBtn = document.getElementById('btn-show-all-inns');
        if (showAllBtn && !showAllBtn.dataset.boundIncludedEmpty) {
          showAllBtn.dataset.boundIncludedEmpty = '1';
          showAllBtn.addEventListener('click', function () { setIncludedOnly(false); });
        }
        return;
      }
      innsToRender = filteredInns;
    }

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
           na página da pousada. */
        var tiersCount = normalizePrivateTiers(inn.approved_private_tiers).length;
        priceBlockHtml =
          '<div class="flow-price-block flow-price-block--none">' +
            '<div class="flow-price-info">' + (tiersCount ? 'Escolha o quarto na próxima tela para ver o valor' : 'Sem quartos disponíveis') + '</div>' +
          '</div>';
      }

      var photoUrl = inn.cover_photo_url || '../img-videos/fotos-gerais/ilha-grande-mar.jpg';
      var blueSealHtml = inn.is_blue_seal
        ? '<div class="flow-blue-seal-badge"><span class="flow-seal-dot"></span>Selo Azul Curadoria</div>'
        : '';
      var selectedBadgeHtml = (selectedInnId && String(selectedInnId) === String(inn.id))
        ? ' <span class="flow-inn-selected-badge">Selecionada</span>'
        : '';
      var isSelectedInn = !!(selectedInnId && String(selectedInnId) === String(inn.id));
      // Decisão 24 + vagas por modalidade (18/12/2026): "Restam N
      // vagas" DA MODALIDADE no card; lotado para esta compra mostra
      // "Esgotado" (ou o restante curto) com botão e card travados.
      // A pousada continua na lista. A já escolhida não é bloqueada.
      var modeRemaining = innModeRemaining(inn, currentMode);
      var soldOut = innModeSoldOut(inn, currentMode) && !isSelectedInn;
      var seatsBadgeHtml = soldOut && !(modeRemaining > 0)
        ? '<span class="flow-seats flow-seats--soldout"><span class="flow-seats-dot"></span>Esgotado</span>'
        : (modeRemaining != null
          ? '<span class="flow-seats' + (soldOut ? ' flow-seats--soldout' : '') + '"><span class="flow-seats-dot"></span>Restam ' + modeRemaining + (modeRemaining === 1 ? ' vaga' : ' vagas') + '</span>'
          : '');
      var removeBtnHtml = (selectedInnId && String(selectedInnId) === String(inn.id))
        ? '<button type="button" class="btn flow-remove-inn-btn" data-inn-id="' + inn.id + '">Remover</button>'
        : '';

      return '<article class="flow-inn-card' + (soldOut ? ' flow-inn-card--soldout' : '') + '" data-inn-id="' + inn.id + '"' + (soldOut ? ' aria-disabled="true"' : ' tabindex="0" role="button"') + ' aria-label="Ver pousada ' + escHtml(inn.name || 'Pousada') + '">' +
        '<div class="flow-inn-media">' +
          '<img class="flow-inn-img" src="' + escHtml(photoUrl) + '" alt="Foto da pousada ' + escHtml(inn.name || 'parceira') + ' em Araçatiba, Ilha Grande" loading="lazy" decoding="async">' +
          blueSealHtml +
        '</div>' +
        '<div class="flow-inn-body">' +
          '<div class="flow-inn-head">' +
            '<h3>' + escHtml(inn.name || 'Pousada Parceira') + selectedBadgeHtml + '</h3>' +
            (seatsBadgeHtml ? '<div class="flow-seats-wrap">' + seatsBadgeHtml + '</div>' : '') +
            '<div class="flow-inn-location">Araçatiba, Ilha Grande</div>' +
          '</div>' +
          '<p class="flow-inn-desc">' + escHtml(inn.description || 'Pousada oficial parceira do evento Bachatas do Caribe 2027.') + '</p>' +
          '<div class="flow-inn-foot">' +
            priceBlockHtml +
            '<button type="button" class="btn flow-view-inn-btn" data-inn-id="' + inn.id + '"' + (soldOut ? ' disabled' : '') + '>' + (soldOut ? (modeRemaining > 0 ? 'Lotado' : 'Esgotado') : 'Ver pousada') + '</button>' +
            removeBtnHtml +
          '</div>' +
        '</div>' +
      '</article>';
    }).join('');

    // O card inteiro (e o botão "Ver pousada") navega para a página da
    // pousada (fotos, detalhes e escolha em largura total). Card
    // esgotado não navega (Decisão 24).
    containerEl.querySelectorAll('.flow-inn-card').forEach(function (card) {
      card.addEventListener('click', function () {
        if (card.classList && card.classList.contains('flow-inn-card--soldout')) return;
        navigateToInn(card.getAttribute('data-inn-id'));
      });
      card.addEventListener('keydown', function (e) {
        if (card.classList && card.classList.contains('flow-inn-card--soldout')) return;
        /* Enter/Espaço no botão Remover desclica; não navega. */
        if (e.target && e.target.classList && typeof e.target.classList.contains === 'function' && e.target.classList.contains('flow-remove-inn-btn')) return;
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          navigateToInn(card.getAttribute('data-inn-id'));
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
        lodgingStatusEl.classList.add('is-selected-lodging');
      } else if (validatedRoomShare(state)) {
        /* Quarto compartilhado validado: o Avançar funciona sem escolher
           quarto — a barra mostra o quarto da compradora. */
        var vBar = validatedRoomShare(state);
        lodgingStatusEl.textContent = 'Quarto compartilhado — ' + (vBar.innName || '') + (vBar.roomName ? ' · ' + vBar.roomName : '');
        lodgingStatusEl.classList.add('is-selected-lodging');
      } else if (state.roomShareCode) {
        /* Código provisório (sem login): a validação acontece no resumo. */
        lodgingStatusEl.textContent = 'Quarto compartilhado (código ' + state.roomShareCode + ' — a validar no resumo)';
        lodgingStatusEl.classList.remove('is-selected-lodging');
      } else {
        lodgingStatusEl.innerHTML = '<span class="flow-desktop-text">Nenhuma (Por conta própria)</span><span class="flow-mobile-text">Nenhum</span>';
        lodgingStatusEl.classList.remove('is-selected-lodging');
      }
    }

    /* A barra fixa NÃO tem botão Remover (08/12/2026). */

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
