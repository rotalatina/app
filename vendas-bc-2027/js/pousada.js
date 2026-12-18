/* ============================================================
   POUSADA (PÁGINA DEDICADA) — Bachatas do Caribe 2027
   ------------------------------------------------------------
   Mesmo detalhe da pousada que antes abria inline na lista de
   hospedagem, agora em página própria de largura total.
   Autocontida: não carrega nem depende do script da lista de hospedagem.
   Consome app_bdc2027_public_lodging e integra com BC_SALE_STATE.
   ============================================================ */
(function () {
  'use strict';

  var currentMode = null; // 'coletivo' | 'privativo'
  var currentProfile = null; // 'feminino' | 'masculino' | 'misto' (obrigatório no coletivo)
  var includedOnly = false; // filtro "Incluso no pacote" vindo da lista (?incluido=1): só os quartos sem acréscimo aparecem
  var currentInnId = null;
  var currentDetailInn = null;
  var currentDetailPrice = 0;
  var currentDetailGuests = 1;
  var currentDetailRoom = null;
  var currentDetailRooms = [];
  var lightboxEl = null;
  var lightboxPhotos = [];
  var lightboxIndex = 0;
  var STORAGE_MEDIA_BASE = 'https://dsiyqphktrpjohzpixyx.supabase.co/storage/v1/object/public/event-media/';

  document.addEventListener('DOMContentLoaded', initPousada);

  function navigateTo(url) {
    if (window.BC_SOFT_NAV && typeof window.BC_SOFT_NAV.navigate === 'function') {
      window.BC_SOFT_NAV.navigate(url);
    } else {
      window.location.href = url;
    }
  }

  /* Volta para a lista carregando o filtro (?incluido=1) quando ele estava
     ligado — sem isso o filtro se perdia a cada ida e volta da pousada. */
  function backToListUrl() {
    return './hospedagem.html' + (includedOnly ? '?incluido=1' : '');
  }

  /* Mantém a URL honesta ao ligar/desligar o filtro dentro da pousada. */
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

  /* Liga/desliga do filtro na pousada: só muda os quartos exibidos —
     preços, resumo e total não mudam. A seleção já feita continua
     visível, como na lista. */
  function setIncludedOnly(on) {
    includedOnly = !!on;
    syncIncludedOnlyUrl();
    /* O Voltar do cabeçalho também carrega o filtro — e o clique dele usa
       o backUrl da montagem, não o href: re-renderiza o cabeçalho com o
       novo destino, senão desligar o filtro aqui e voltar pelo cabeçalho
       faria o filtro renascer ligado. */
    if (window.BC_SALE_STATE && typeof window.BC_SALE_STATE.renderFlowHeader === 'function') {
      window.BC_SALE_STATE.renderFlowHeader('flow-header-container', 'hospedagem', backToListUrl());
    }
    if (currentDetailInn) renderInnDetail({ skipScroll: true });
  }

  /* Quarto qualificado pelo filtro (09/12/2026): a mesma regra da lista —
     extra zero para o estado atual da venda E capacidade para as pessoas
     hospedadas. Reutiliza lodgingExtraTotal, como innQualifiesIncluded.
     Quarto lotado/reservado/bloqueado não qualifica (18/12/2026). */
  function roomQualifiesIncluded(entry, price) {
    if (price == null) return false;
    if (entry && entry.unavailable) return false;
    if (Number(entry.capacity || 0) < lodgingPeople()) return false;
    return lodgingExtraTotal(price, 'privativo') <= 0;
  }

  async function initPousada() {
    /* O filtro "Incluso no pacote" viaja na URL (?incluido=1): lido antes
       do cabeçalho, porque o Voltar dele também precisa carregar o estado. */
    var params = new URLSearchParams(window.location.search);
    includedOnly = params.get('incluido') === '1';

    // 1. Renderiza cabeçalho e stepper compartilhado (etapa Hospedagem)
    if (window.BC_SALE_STATE && window.BC_SALE_STATE.renderFlowHeader) {
      window.BC_SALE_STATE.renderFlowHeader('flow-header-container', 'hospedagem', backToListUrl());
    }

    // 2. Sincroniza pacote com a URL ou estado (mesmo padrão da lista)
    var state = window.BC_SALE_STATE ? window.BC_SALE_STATE.getState() : {};
    var pkgFromUrl = params.get('pacote') || (state.packageCode || null);

    /* Catálogo fora do caminho crítico (08/12/2026, desempenho): o catálogo
       só é AGUARDADO quando setPackage() vai ser chamado e precisa do preço
       dele — sem ele o preço base volta 0 (ex.: aba atualizada ou link
       direto). Quando o estado já tem pacote + preço base, o catálogo não
       segura a primeira exibição: carrega em segundo plano (fire-and-forget)
       e a página segue direto para a pousada. */
    var isExtra = !!(window.BC_SALE_STATE && typeof window.BC_SALE_STATE.isExtraPurchase === 'function' &&
      window.BC_SALE_STATE.isExtraPurchase(state));
    var needsSetPackage = !!(!isExtra && pkgFromUrl && (!state.packageCode || state.packageCode !== pkgFromUrl || !state.basePrice));
    if (pkgFromUrl && window.Catalog && typeof window.Catalog.carregar === 'function' &&
        typeof window.Catalog.formato === 'function' && !window.Catalog.formato(pkgFromUrl)) {
      if (needsSetPackage) {
        try { await window.Catalog.carregar(); } catch (e) {}
      } else {
        try {
          var catalogPromise = window.Catalog.carregar();
          if (catalogPromise && typeof catalogPromise.catch === 'function') catalogPromise.catch(function () {});
        } catch (e) {}
      }
    }

    if (needsSetPackage) {
      /* setPackage devolve a URL da próxima página, não o estado: relê o
         estado depois de registrar. */
      window.BC_SALE_STATE.setPackage(pkgFromUrl);
      state = window.BC_SALE_STATE.getState();
    }

    // Guarda 1: sem pacote no estado, volta para a escolha de pacote.
    if (!state.packageCode) {
      navigateTo('./index.html#formatos');
      return;
    }

    // 3. Resolve pousada, modo e perfil: URL primeiro, estado como fallback.
    currentInnId = params.get('inn') || null;
    var modeFromUrl = params.get('mode');
    var profileFromUrl = params.get('profile');
    if (modeFromUrl !== 'coletivo' && modeFromUrl !== 'privativo') modeFromUrl = null;
    if (profileFromUrl !== 'feminino' && profileFromUrl !== 'masculino' && profileFromUrl !== 'misto') profileFromUrl = null;

    currentMode = modeFromUrl || (state.lodging && state.lodging.mode) || null;
    currentProfile = profileFromUrl || (state.lodging && state.lodging.profile) || null;

    // Guarda 2: modo coletivo sem perfil escolhido — nunca assumir "misto".
    if (currentMode === 'coletivo' && !currentProfile) {
      navigateTo(backToListUrl());
      return;
    }
    // Sem modo resolvido, a lista é quem escolhe: volta para ela.
    if (!currentMode) {
      navigateTo(backToListUrl());
      return;
    }
    // Guarda 3: sem id da pousada, volta para a lista.
    if (!currentInnId) {
      navigateTo(backToListUrl());
      return;
    }

    /* Modo diferente do salvo (ex.: link direto com outro modo): a escolha
       anterior é incompatível e sai, como ao trocar de modalidade na lista. */
    if (state.lodging && state.lodging.mode && state.lodging.mode !== currentMode &&
        window.BC_SALE_STATE.removeLodging) {
      window.BC_SALE_STATE.removeLodging();
      state = window.BC_SALE_STATE.getState();
    }
    /* Grava modo/perfil vindos da URL no estado, para o Voltar preservar. */
    if (modeFromUrl || profileFromUrl) persistLodgingMode(currentMode, currentMode === 'coletivo');

    /* Quarto privativo salvo que não comporta as pessoas hospedadas
       (ex.: voltou ao index e aumentou os ingressos): limpa a hospedagem
       para o cliente escolher um quarto que caiba o grupo. */
    state = window.BC_SALE_STATE ? window.BC_SALE_STATE.getState() : {};
    if (state.lodging && state.lodging.mode === 'privativo' &&
        Number(state.lodging.guestsCount || 0) > 0 &&
        Number(state.lodging.guestsCount) < lodgingPeople() &&
        window.BC_SALE_STATE.removeLodging) {
      window.BC_SALE_STATE.removeLodging();
      state = window.BC_SALE_STATE.getState();
    }

    // 4. Atualiza a barra fixa de resumo e seus botões
    updateSummaryBar();
    setupNavigationButtons();

    // 5. Carrega a pousada e renderiza o detalhe em largura total
    await loadAndRenderInn();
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
     de R$ 500 para as pessoas do pedido (sem seletor de quantidade;
     crédito 350 x ingressos). Pessoas hospedadas = ingressos. O card mostra só o extra acima do crédito; tarifa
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
       R$ 350 de crédito no preço exibido do quarto. */
    return Math.max(0, listed - 350 * Math.max(0, Number(persons || 0) || 0));
  }

  /* Extra total da hospedagem para a compra. */
  function lodgingExtraTotal(listedPrice, mode) {
    var listed = Number(listedPrice || 0);
    if (!Number.isFinite(listed) || listed <= 0) return 0;
    var credit = 350 * lodgingCreditPersons();
    if (mode === 'privativo') return Math.max(0, listed - credit);
    return Math.max(0, lodgingPeople() * listed - credit);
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

  /* Carrega a pousada pela view pública (mesmo acesso da lista) e renderiza
     o detalhe. Sem pousada, sem aprovação para o modo, ou sem cliente
     Supabase: volta para a lista. Desempenho (08/12/2026): a view é filtrada
     por id no servidor e traz só as colunas que a página usa — sem trazer
     todas as colunas nem as outras pousadas para filtrar no cliente — e o
     detalhe é exibido assim que a view responde; a disponibilidade carrega em
     segundo plano e atualiza os quartos quando voltar (ver
     requestInnAvailability). O spinner some na primeira exibição. */
  /* ATENÇÃO: só colunas que EXISTEM na view (conferido ao vivo 08/12/2026):
     google_maps_url e google_maps_link NÃO existem nela — incluí-las no
     select dá erro 400 e derruba o carregamento. O mapa usa só maps_url;
     innMapsUrl() mantém as leituras de fallback (undefined, inofensivas). */
  /* Endereço não desce para a página (18/12/2026): nem exibido, nem
     buscado — o mapa usa o link cadastrado ou nome + Araçatiba. */
  var INN_COLUMNS = 'id, name, description, cover_photo_url, gallery_photos, rooms_configuration, approved_collective_price, approved_private_tiers, allows_collective, allows_private, maps_url, is_blue_seal, whatsapp, contact_email, instagram, social_links, checkin_time, checkout_time';
  async function loadAndRenderInn() {
    var loadingEl = document.getElementById('inn-page-loading');
    try {
      var client = window.BC_SALE_STATE ? window.BC_SALE_STATE.getAuthClient() : null;
      if (!client) throw new Error('Cliente Supabase não inicializado.');

      /* Nova abertura: a disponibilidade em cache é da pousada anterior. */
      availabilityByRoom = {};
      availabilityByUnit = {};
      availabilityByUnitLabel = {};
      modeAvailability = null;
      availabilityInnId = null;
      availabilityLoaded = false;
      availabilityLoading = false;

      var res = await client
        .from('app_bdc2027_public_lodging')
        .select(INN_COLUMNS)
        .eq('id', currentInnId)
        .maybeSingle();

      if (res.error) throw res.error;
      var inn = null;
      if (Array.isArray(res.data)) {
        for (var i = 0; i < res.data.length; i++) {
          if (String(res.data[i].id) === String(currentInnId)) { inn = res.data[i]; break; }
        }
      } else if (res.data) {
        inn = res.data;
      }
      /* A view só traz pousadas aprovadas; o modo ainda precisa estar
         homologado para ela (coletivo ou privativo). */
      if (!inn) { navigateTo(backToListUrl()); return; }
      if (currentMode === 'coletivo' && !inn.allows_collective) { navigateTo(backToListUrl()); return; }
      if (currentMode === 'privativo' && !inn.allows_private) { navigateTo(backToListUrl()); return; }

      currentDetailInn = inn;
      renderInnDetail();
    } catch (err) {
      console.warn('Falha ao carregar a pousada:', err);
      navigateTo(backToListUrl());
    } finally {
      if (loadingEl) loadingEl.classList.add('is-hidden');
    }
  }

  /* Disponibilidade dos quartos (07/12/2026, por UNIDADE 08/12/2026): um
     quarto privativo pode já estar vendido (pedido confirmado) ou em
     reserva (outro cliente com o bloqueio de 10 min ativo no checkout).
     A RPC devolve uma linha por unidade física — e a grade também é por
     unidade — então o estado é por unidade, não por tipo: cada unidade
     tem o próprio selo (Reservado / Em reserva / Bloqueado). Sem dado de
     disponibilidade, a unidade segue como disponível — a venda não trava
     por falha de consulta; a checagem final acontece no Prosseguir.
     availabilityByRoom fica só como fallback agregado para quartos sem
     physical_units (cadastros antigos): 1 card por tipo, com o estado do
     conjunto das unidades dele. */
  var availabilityByRoom = {};
  var availabilityByUnit = {};
  var availabilityByUnitLabel = {};
  /* Vagas por modalidade (18/12/2026): coletivo/privativo separados e
     restante por unidade, da mesma RPC da lista. Null até voltar. */
  var modeAvailability = null;
  function collectiveModeInfo() {
    return modeAvailability && modeAvailability.collective
      ? modeAvailability.collective : null;
  }
  function collectiveRemaining() {
    var c = collectiveModeInfo();
    if (!c || c.remaining == null) return null;
    var n = Number(c.remaining);
    return isFinite(n) ? n : null;
  }
  /* Lotado coletivo para esta compra: sem tarifa vendável ou vagas
     restantes abaixo das pessoas hospedadas. Sem dado, não trava. */
  function collectiveSoldOut() {
    var c = collectiveModeInfo();
    if (!c) return false;
    if (c.sellable === false) return true;
    var rem = collectiveRemaining();
    return rem != null && rem < lodgingPeople();
  }
  function unitModeInfo(entry) {
    if (!entry || !entry.unitId || !modeAvailability ||
        !Array.isArray(modeAvailability.units)) return null;
    for (var i = 0; i < modeAvailability.units.length; i++) {
      var u = modeAvailability.units[i];
      if (u && String(u.unit_id) === String(entry.unitId)) return u;
    }
    return null;
  }
  /* Disponibilidade em cache por abertura da pousada (08/12/2026,
     desempenho): uma RPC por abertura basta — as re-renderizações usam o
     cache e nunca disparam nova RPC. */
  var availabilityInnId = null;
  var availabilityLoaded = false;
  var availabilityLoading = false;
  /* Rótulo da unidade normalizado para exibição e para casar a unidade da
     view com a linha da RPC: o cadastro guarda "Mar alto  2" (dois
     espaços), que na tela vira "Mar alto 2". */
  function normalizeUnitLabel(s) {
    return String(s == null ? '' : s).replace(/\s+/g, ' ').trim();
  }
  async function loadInnAvailability(inn) {
    availabilityByRoom = {};
    availabilityByUnit = {};
    availabilityByUnitLabel = {};
    modeAvailability = null;
    if (!inn || !inn.id) return;
    try {
      var client = window.BC_SALE_STATE ? window.BC_SALE_STATE.getAuthClient() : null;
      if (!client || typeof client.rpc !== 'function') return;
      /* O builder do Supabase é thenable sem .catch: embrulha em
         Promise.resolve para a falha de uma RPC não derrubar a outra. */
      var both = await Promise.all([
        Promise.resolve(client.rpc('bdc2027_lodging_availability_by_registration', { p_registration_id: inn.id }))
          .catch(function () { return { error: true, data: null }; }),
        Promise.resolve(client.rpc('bdc2027_inn_remaining_seats', { p_inn_id: inn.id }))
          .catch(function () { return { error: true, data: null }; })
      ]);
      var res = both[0];
      var modeRes = both[1];
      if (modeRes && !modeRes.error && modeRes.data) {
        modeAvailability = {
          collective: modeRes.data.collective || null,
          private: modeRes.data.private || null,
          units: Array.isArray(modeRes.data.units) ? modeRes.data.units : []
        };
      }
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
        /* Estado por unidade: a chave é o unit_id da RPC. A view traz o
           canonical_unit_id em physical_units (ver unitIdForEntry); o
           casamento por rótulo normalizado (fallback posicional) só vale
           para cadastros antigos sem canonical_unit_id. */
        if (row.unit_id) {
          availabilityByUnit[String(row.unit_id)] = {
            available: row.private_available === true,
            onHold: Number(row.active_holds || 0) > 0,
            blocked: row.blocked === true,
            blockReason: row.block_reason || null,
            seatsTaken: Number(row.seats_taken || 0),
            seatsAvailable: Number(row.seats_available || 0),
            capacity: Number(row.effective_capacity || 0),
            roomId: key,
            unitLabel: normalizeUnitLabel(row.unit_label || ''),
            seen: true
          };
          var labelKey = key + '|' + normalizeUnitLabel(row.unit_label || '');
          if (!availabilityByUnitLabel[labelKey]) availabilityByUnitLabel[labelKey] = String(row.unit_id);
        }
      });
      Object.keys(availabilityByRoom).forEach(function (key) {
        var cur = availabilityByRoom[key];
        cur.blocked = cur.seen && cur.units > 0 && cur.blockedUnits >= cur.units;
      });
    } catch (e) {}
  }
  /* Disponibilidade em segundo plano (08/12/2026, desempenho): a primeira
     exibição NÃO espera a RPC — os quartos nascem sem selo e ganham o selo
     (Reservado / Em reserva / Bloqueado) quando a checagem voltar, com uma
     re-renderização a partir do cache. Sem dado de disponibilidade, o quarto
     segue como disponível (fail-open); a checagem final é no Prosseguir. */
  function requestInnAvailability(inn) {
    if (!inn || !inn.id) return;
    if (availabilityLoaded && availabilityInnId === String(inn.id)) return;
    if (availabilityLoading && availabilityInnId === String(inn.id)) return;
    availabilityLoading = true;
    availabilityInnId = String(inn.id);
    var done = function () {
      availabilityLoading = false;
      availabilityLoaded = true;
      if (currentDetailInn && String(currentDetailInn.id) === String(inn.id)) {
        renderInnDetail({ skipScroll: true });
      }
    };
    try {
      var p = loadInnAvailability(inn);
      if (p && typeof p.then === 'function') p.then(done, done);
      else done();
    } catch (e) { done(); }
  }
  /* Disponibilidade de UMA entrada da grade (uma unidade física, ou o
     quarto inteiro no fallback sem physical_units). Com unit_id, o estado
     é o da linha da RPC daquela unidade; sem unit_id (disponibilidade
     ainda não voltou, ou cadastro antigo), vale o agregado do tipo. */
  function unitAvailability(entry) {
    if (!entry) return null;
    if (entry.unitId) {
      var byUnit = availabilityByUnit[String(entry.unitId)];
      return byUnit && byUnit.seen ? byUnit : null;
    }
    if (!entry.catalogRoomId) return null;
    var cur = availabilityByRoom[String(entry.catalogRoomId)];
    return cur && cur.seen ? cur : null;
  }
  /* unit_id da unidade da view, casado com a linha da RPC: primeiro pelo
     canonical_unit_id que o snapshot já traz; sem ele (cadastros antigos),
     pelo rótulo normalizado ("Mar alto  2" = "Mar alto 2"); sem casamento
     por rótulo, pela posição — a n-ésima unidade do tipo na view é a
     n-ésima linha da RPC daquele tipo (a RPC ordena por sort_order,
     rótulo). */
  function unitIdForEntry(room, unit, unitIndex) {
    if (unit && unit.canonical_unit_id) return String(unit.canonical_unit_id);
    if (!room || !room.catalog_room_id) return null;
    var roomKey = String(room.catalog_room_id);
    var labelKey = roomKey + '|' + normalizeUnitLabel(unit ? (unit.name || unit.label || '') : '');
    if (availabilityByUnitLabel[labelKey]) return availabilityByUnitLabel[labelKey];
    if (unitIndex == null) return null;
    var rows = [];
    Object.keys(availabilityByUnit).forEach(function (uid) {
      var st = availabilityByUnit[uid];
      if (st && String(st.roomId) === roomKey) rows.push(uid);
    });
    /* Ordem estável do casamento posicional: a ordem de inserção das
       linhas da RPC (sort_order) é a ordem em que foram guardadas. */
    return rows[unitIndex] || null;
  }

  /* Entradas da grade (08/12/2026, unidades iguais): 1 entrada por
     UNIDADE FÍSICA, não por tipo de quarto. O quarto "Mar alto" tem 2
     unidades reais ("Mar alto" e "Mar alto  2") e a grade mostra 2 cards
     — antes, rooms_configuration (1 elemento por tipo) rendia 1 card e a
     segunda unidade sumia. Sem physical_units (cadastros antigos), o
     fallback é 1 entrada por tipo, como antes. A tarifa continua por
     quarto/capacidade: o preço não muda por unidade. */
  function buildDetailRoomEntries(rooms) {
    var entries = [];
    (Array.isArray(rooms) ? rooms : []).forEach(function (room) {
      var units = Array.isArray(room.physical_units) ? room.physical_units : [];
      var cap = Number(room.commercial_capacity || 0) || 0;
      if (!units.length) {
        entries.push({ room: room, name: room.name || 'Quarto', capacity: cap, price: null, catalogRoomId: room.catalog_room_id || null, unitId: null, unitLabel: null, unitName: null, unitPhotos: null, unitIndex: null });
        return;
      }
      units.forEach(function (unit, unitIdx) {
        var label = normalizeUnitLabel((unit && (unit.name || unit.label)) || room.name || 'Quarto');
        entries.push({
          room: room, name: room.name || 'Quarto', capacity: cap, price: null, catalogRoomId: room.catalog_room_id || null,
          unitId: unitIdForEntry(room, unit, unitIdx),
          unitLabel: label, unitName: (unit && (unit.name || unit.label)) || null,
          unitPhotos: (unit && Array.isArray(unit.photos)) ? unit.photos : null,
          unitIndex: unitIdx
        });
      });
    });
    return entries;
  }
  /* Nome que o card mostra: o rótulo da unidade ("Mar alto 2") quando há
     unidade, senão o nome do tipo ("Maresias"). */
  function displayRoomName(entry) {
    if (!entry) return 'Quarto';
    return entry.unitLabel || entry.name || 'Quarto';
  }
  /* Chave da entrada para comparar seleção/trava: o unit_id quando há,
     senão tipo + rótulo da unidade. Nunca por identidade de objeto. */
  function entryKey(entry) {
    if (!entry) return null;
    if (entry.unitId) return 'unit:' + String(entry.unitId);
    return 'room:' + String(entry.catalogRoomId || entry.roomId || '') + '|unit:' + normalizeUnitLabel(entry.unitLabel || '');
  }
  function savedLodgingKey() {
    try {
      var saved = window.BC_SALE_STATE ? window.BC_SALE_STATE.getState() : null;
      var lod = saved && saved.lodging;
      if (!lod || !currentDetailInn) return null;
      if (String(lod.innId || lod.publicLodgingId || '') !== String(currentDetailInn.id)) return null;
      if (lod.unitId) return 'unit:' + String(lod.unitId);
      if (!lod.roomId) return null;
      return 'room:' + String(lod.roomId) + '|unit:' + normalizeUnitLabel(lod.unitLabel || '');
    } catch (e) { return null; }
  }

  /* Trava de seleção (07/12/2026; 15 min desde a Decisão 94, 10/12/2026):
     ao escolher o quarto privativo, o site trava a unidade por 15 minutos
     no servidor, para outro cliente ver o quarto como "Em reserva". O dono
     é o token desta sessão do navegador. */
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
  function myRoomLock(entry) {
    if (!entry) return null;
    try {
      var raw = sessionStorage.getItem('bdc2027_room_selection_lock');
      var lock = raw ? JSON.parse(raw) : null;
      if (!lock) return null;
      if (lock.expiresAt && new Date(lock.expiresAt).getTime() < Date.now()) return null;
      /* Com unit_id, a trava é daquela unidade; sem unit_id (cadastro
         antigo), vale o tipo do quarto. */
      if (lock.unitId) {
        if (entry.unitId) return String(lock.unitId) === String(entry.unitId) ? lock : null;
        var roomId = entry.catalogRoomId || entry.roomId;
        return (roomId && lock.roomId && String(lock.roomId) === String(roomId)) ? lock : null;
      }
      var roomId2 = entry.catalogRoomId || entry.roomId;
      if (!roomId2 || String(lock.roomId) !== String(roomId2)) return null;
      return lock;
    } catch (e) { return null; }
  }
  function showDetailLockNote(text) {
    var note = document.getElementById('detail-lock-note');
    if (!note) return;
    note.textContent = text;
    note.hidden = false;
  }
  /* Pop-up automático ao travar o quarto (Decisão 94, 10/12/2026): avisa
     o prazo com CONTAGEM VIVA — "Você tem 14:32 para concluir — depois o
     quarto volta a ficar disponível para venda" — no padrão visual dos
     modais do fluxo (.flow-modal-backdrop / .flow-modal-card), com botão
     Entendi. A contagem lê o registro local da trava a cada segundo
     (expiresAt do sessionStorage): se a trava for liberada ou expirar
     com o pop-up aberto, o texto vira o aviso de expiração. Fechar (X /
     Entendi / fundo / Esc) só fecha o pop-up — não libera a trava. */
  var roomLockNoticeTimer = null;
  var roomLockNoticeEscHandler = null;
  function formatLockMMSS(ms) {
    var s = Math.max(0, Math.ceil(ms / 1000));
    return String(Math.floor(s / 60)).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0');
  }
  function readLocalRoomLockRecord() {
    try {
      var raw = sessionStorage.getItem('bdc2027_room_selection_lock');
      var lock = raw ? JSON.parse(raw) : null;
      return (lock && lock.lockId) ? lock : null;
    } catch (e) { return null; }
  }
  function showRoomLockNotice(entry) {
    var existing = document.getElementById('room-lock-notice-modal');
    if (existing) existing.remove();
    if (roomLockNoticeTimer) { clearInterval(roomLockNoticeTimer); roomLockNoticeTimer = null; }
    if (roomLockNoticeEscHandler) {
      document.removeEventListener('keydown', roomLockNoticeEscHandler);
      roomLockNoticeEscHandler = null;
    }
    var roomLabel = displayRoomName(entry);
    var modal = document.createElement('div');
    modal.id = 'room-lock-notice-modal';
    /* Micro 6 (14/12/2026): classes próprias do pop-up da trava para o
       visual premium escopado não tocar o modal de autenticação. */
    modal.className = 'flow-modal-backdrop room-lock-notice';
    modal.innerHTML =
      '<div class="flow-modal-card room-lock-notice-card" role="dialog" aria-modal="true" aria-labelledby="room-lock-notice-title" aria-describedby="room-lock-notice-desc">' +
        '<button type="button" class="flow-modal-close room-lock-notice-close" id="btn-close-room-lock-notice" aria-label="Fechar">✕</button>' +
        '<span class="room-lock-notice-eyebrow">Quarto reservado para você</span>' +
        '<h2 id="room-lock-notice-title" class="flow-modal-title room-lock-notice-title">' + escHtml(roomLabel) + '</h2>' +
        '<p class="room-lock-countdown"><strong id="room-lock-countdown-time" role="timer" aria-label="Tempo restante">15:00</strong></p>' +
        '<p class="flow-modal-desc room-lock-notice-desc" id="room-lock-notice-desc">Tempo para concluir a compra. Depois, o quarto volta à venda.</p>' +
        '<button type="button" class="btn btn-gold btn-block room-lock-notice-ok" id="btn-room-lock-notice-ok">Entendi</button>' +
      '</div>';
    document.body.appendChild(modal);
    function close() {
      if (roomLockNoticeTimer) { clearInterval(roomLockNoticeTimer); roomLockNoticeTimer = null; }
      if (roomLockNoticeEscHandler) {
        document.removeEventListener('keydown', roomLockNoticeEscHandler);
        roomLockNoticeEscHandler = null;
      }
      if (modal.parentNode) modal.parentNode.removeChild(modal);
    }
    function tick() {
      var timeNode = document.getElementById('room-lock-countdown-time');
      if (!timeNode) { if (roomLockNoticeTimer) { clearInterval(roomLockNoticeTimer); roomLockNoticeTimer = null; } return; }
      var lock = readLocalRoomLockRecord();
      var remaining = lock && lock.expiresAt ? (new Date(lock.expiresAt).getTime() - Date.now()) : 0;
      if (remaining <= 0) {
        timeNode.textContent = '00:00';
        var desc = modal.querySelector('.flow-modal-desc');
        if (desc) desc.textContent = 'O prazo expirou — o quarto voltou a ficar disponível para venda.';
        if (roomLockNoticeTimer) { clearInterval(roomLockNoticeTimer); roomLockNoticeTimer = null; }
        return;
      }
      timeNode.textContent = formatLockMMSS(remaining);
    }
    roomLockNoticeTimer = setInterval(tick, 1000);
    tick();
    roomLockNoticeEscHandler = function (e) { if (e && e.key === 'Escape') close(); };
    document.addEventListener('keydown', roomLockNoticeEscHandler);
    modal.addEventListener('click', function (e) { if (e.target === modal) close(); });
    var closeBtn = modal.querySelector('#btn-close-room-lock-notice');
    if (closeBtn) closeBtn.addEventListener('click', close);
    var okBtn = modal.querySelector('#btn-room-lock-notice-ok');
    if (okBtn) okBtn.addEventListener('click', close);
  }
  async function lockSelectedRoom(entry) {
    var client = window.BC_SALE_STATE.getAuthClient();
    if (!client || typeof client.rpc !== 'function') return;
    var roomId = entry.catalogRoomId || entry.roomId || (entry.room && (entry.room.catalog_room_id || entry.room.id));
    if (!roomId) return;
    try {
      /* Trava a unidade escolhida (p_unit_id, 08/12/2026): sem ele o
         servidor escolheria sozinho uma unidade livre e o navegador não
         saberia qual é. Sem unit_id (disponibilidade ainda não voltou),
         o servidor escolhe — e a resposta traz a unidade travada, que é
         gravada na venda abaixo. */
      var lockArgs = { p_room_id: roomId, p_session_token: getSessionToken() };
      if (entry.unitId) lockArgs.p_unit_id = entry.unitId;
      var result = await client.rpc('bdc2027_lock_room_selection', lockArgs);
      if (result && result.error) return; // fail-open: a checagem final no Prosseguir continua valendo
      var data = result && result.data;
      if (data && data.locked) {
        /* A seleção pode ter mudado enquanto a RPC voava (toggle rápido:
           o cliente desligou o quarto antes da resposta): só grava a
           trava se a unidade ainda for a escolhida — senão a trava
           órfã ficaria no sessionStorage sem quarto selecionado. */
        var stillSelected = false;
        try {
          var cur = window.BC_SALE_STATE ? window.BC_SALE_STATE.getState() : null;
          stillSelected = !!(cur && cur.lodging && entryKey(entry) &&
            (entryKey(entry) === (cur.lodging.unitId ? 'unit:' + String(cur.lodging.unitId) : 'room:' + String(cur.lodging.roomId || '') + '|unit:' + normalizeUnitLabel(cur.lodging.unitLabel || ''))));
        } catch (e) { stillSelected = false; }
        if (stillSelected) {
          try { sessionStorage.setItem('bdc2027_room_selection_lock', JSON.stringify({ lockId: data.lock_id, roomId: roomId, unitId: data.unit_id, expiresAt: data.expires_at })); } catch (e) {}
          /* O servidor travou uma unidade e o navegador ainda não a
             conhecia (trava sem p_unit_id, com a disponibilidade ainda
             por voltar): grava a unidade travada na venda, para o pedido
             e o bloqueio final levarem a mesma unidade que o cliente
             escolheu. Só vale para o card POR UNIDADE (entry.unitLabel):
             no card por tipo (cadastro antigo, sem physical_units) o
             cliente não escolheu unidade nenhuma — a unidade travada
             fica só na trava, e o pedido segue sem unit_id (atribuição
             posterior pelo Admin). */
          if (entry.unitLabel && data.unit_id && (!entry.unitId || String(entry.unitId) !== String(data.unit_id))) {
            entry.unitId = data.unit_id;
            entry.unitLabel = normalizeUnitLabel(data.unit_label || entry.unitLabel || entry.name || '');
            try {
              var lod = window.BC_SALE_STATE ? window.BC_SALE_STATE.getState() : null;
              if (lod && lod.lodging && window.BC_SALE_STATE.setLodging) {
                var merged = {};
                Object.keys(lod.lodging).forEach(function (k) { merged[k] = lod.lodging[k]; });
                merged.unitId = data.unit_id;
                merged.unitLabel = entry.unitLabel;
                window.BC_SALE_STATE.setLodging(merged);
              }
            } catch (e) {}
          }
        } else if (data.lock_id && window.BC_SALE_STATE && typeof window.BC_SALE_STATE.releaseRoomSelectionById === 'function') {
          /* A seleção mudou enquanto a RPC voava (desclicou rápido): a trava
             foi criada no servidor mas ninguém vai usá-la — libera na hora,
             senão o quarto fica órfão por 15 min (09/12/2026). */
          try { window.BC_SALE_STATE.releaseRoomSelectionById(data.lock_id); } catch (e) {}
        }
        /* Trava criada e seleção mantida: avisa o prazo com contagem viva
           (Decisão 94, 10/12/2026). */
        if (stillSelected) showRoomLockNotice(entry);
        return;
      }
      // Outro cliente levou o quarto entre a consulta e o clique: desfaz a
      // seleção e mostra o quarto como indisponível.
      if (window.BC_SALE_STATE.removeLodging) window.BC_SALE_STATE.removeLodging();
      /* O quarto precisa aparecer como indisponível, mas sem rolar a página. */
      if (currentDetailInn) await renderInnDetail({ skipScroll: true });
      showDetailLockNote('Este quarto acabou de ser reservado por outro cliente. Escolha outro quarto.');
    } catch (e) { /* fail-open */ }
  }

  /* Ícone de pin (SVG inline) usado na linha de endereço e no placeholder
     do mapa — sem emoji, no padrão visual do fluxo. */
  var PIN_SVG = '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 21s-7-5.1-7-11a7 7 0 1 1 14 0c0 5.9-7 11-7 11z"/><circle cx="12" cy="10" r="2.5"/></svg>';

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

  /* Link do Google Maps: coluna `maps_url` da tabela
     app_bdc2027_owner_registrations, exposta pela view pública
     app_bdc2027_public_lodging (migration-2026-12-08-public-lodging-maps-url).
     O valor guardado nem sempre é um link de mapa: a Rota do Sol guardou
     uma URL de BUSCA do Google (google.com/search), que o Google recusa
     emoldurar (X-Frame-Options) — e nem um link google.com/maps/place/...
     pode ir direto no iframe, porque a página do Maps também recusa
     framing. Por isso o link é validado antes de embutir e o iframe usa
     sempre o embed sem chave `maps.google.com/maps?q=<consulta>&output=embed`.
     Sem link válido, o card do mapa mostra o placeholder honesto — nunca
     um iframe quebrado e nunca um mapa falso. */
  function innMapsUrl(inn) {
    if (!inn) return '';
    return inn.google_maps_url || inn.maps_url || inn.google_maps_link || '';
  }
  /* Só é link válido o que for link real do Google Maps: host
     google.com/maps, maps.google.com, maps.app.goo.gl ou goo.gl/maps.
     URL de busca (google.com/search), vazio ou qualquer outro valor NÃO
     é link. */
  function isValidMapsLink(link) {
    var s = String(link || '').trim();
    if (!s) return false;
    var u;
    try { u = new URL(s); } catch (e) { return false; }
    if (u.protocol !== 'http:' && u.protocol !== 'https:') return false;
    var host = u.hostname.toLowerCase();
    if (host === 'maps.google.com') return true;
    if (host === 'maps.app.goo.gl') return true;
    if (host === 'goo.gl') return u.pathname.indexOf('/maps') === 0;
    if (host === 'google.com' || host.slice(-11) === '.google.com') {
      return u.pathname.indexOf('/maps') === 0;
    }
    return false;
  }
  /* Consulta do embed, a partir do link válido + do cadastro. As
     COORDENADAS DO DESTINO são a consulta mais precisa e vêm primeiro:
     o ÚLTIMO par 3d<lat>/4d<lng> do bloco /data= (formato do link de
     compartilhamento do Maps). O @lat,lng do caminho é só o CENTRO DA
     TELA de quem copiou o link — nos cadastros reais ele aponta para
     outra pousada (ex.: o link da Praia do Sol traz o @ da Villa Ará e
     o destino no último 3d/4d) — por isso o @ só vale sem 3d/4d e sem
     ?ll=. Sem coordenadas: /maps/place/<Nome>/... → o nome do lugar,
     decodificado (Villa+Ar%C3%A1 → "Villa Ará"); /maps/search/<consulta>
     → a consulta; maps.google.com/maps?q=... → o parâmetro q; link curto
     (maps.app.goo.gl / goo.gl/maps, que não dá para resolver no navegador
     por CORS) ou nada extraível → nome da pousada + Araçatiba. Endereço
     em texto nunca entra na página nem na consulta. */
  function mapsFallbackQuery(inn) {
    var parts = [];
    if (inn && inn.name) parts.push(String(inn.name));
    parts.push('Araçatiba, Ilha Grande');
    return parts.join(', ');
  }
  function decodeMapsSegment(seg) {
    try { return decodeURIComponent(String(seg).replace(/\+/g, ' ')); }
    catch (e) { return String(seg).replace(/\+/g, ' '); }
  }
  function mapsQueryFromLink(link, inn) {
    var s = String(link || '').trim();
    var u;
    try { u = new URL(s); } catch (e) { return ''; }
    var host = u.hostname.toLowerCase();
    if (host === 'maps.app.goo.gl' || host === 'goo.gl') return mapsFallbackQuery(inn);
    /* Destino primeiro: o ÚLTIMO par 3d<lat>!4d<lng> do /data= é o lugar
       do link; pares anteriores são lugares de onde a navegação veio. */
    var pairs = [];
    var pairRe = /3d(-?\d+(?:\.\d+)?)!4d(-?\d+(?:\.\d+)?)/g;
    var pairMatch;
    while ((pairMatch = pairRe.exec(u.pathname)) !== null) pairs.push(pairMatch);
    if (pairs.length) {
      var last = pairs[pairs.length - 1];
      return last[1] + ',' + last[2];
    }
    var ll = null;
    try { ll = u.searchParams.get('ll'); } catch (e) { ll = null; }
    if (ll) return ll;
    /* Sem destino no /data=: @lat,lng (centro da tela) é o que resta. */
    var atMatch = u.pathname.match(/@(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)/);
    if (atMatch) return atMatch[1] + ',' + atMatch[2];
    /* Sem coordenadas: o nome do lugar, decodificado. */
    var placeMatch = u.pathname.match(/\/maps\/place\/([^\/]+)/);
    if (placeMatch && placeMatch[1]) return decodeMapsSegment(placeMatch[1]);
    var searchMatch = u.pathname.match(/\/maps\/search\/([^\/]+)/);
    if (searchMatch && searchMatch[1]) return decodeMapsSegment(searchMatch[1]);
    var q = null;
    try { q = u.searchParams.get('q'); } catch (e) { q = null; }
    if (q) return q;
    return mapsFallbackQuery(inn);
  }
  function mapsEmbedUrl(link, inn) {
    if (!isValidMapsLink(link)) return '';
    var query = mapsQueryFromLink(link, inn);
    if (!query) return '';
    var isCoords = /^-?\d+(?:\.\d+)?,-?\d+(?:\.\d+)?$/.test(query);
    return 'https://maps.google.com/maps?q=' + encodeURIComponent(query) +
      (isCoords ? '&z=16' : '') + '&output=embed';
  }

  /* Quadro inteiro (18/12/2026, print de Max): o iframe nascia com src
     dentro do container ainda is-hidden (display:none) e o Google
     desenhava o mapa no tamanho padrão de iframe escondido — ao exibir,
     só um quadradinho no canto e o resto do quadro escuro. Por isso o
     iframe nasce SEM src (só data-map-src) e o src só entra depois que
     o quadro está visível e com o tamanho final (dois rAF), no card e
     no modal grande. Sem loading=lazy: lazy + escondido era o gatilho. */
  function activateInnMapFrames(root) {
    if (!root || typeof root.querySelectorAll !== 'function') return;
    var frames = root.querySelectorAll('iframe.flow-inn-map-frame[data-map-src]');
    if (!frames.length) return;
    var attempts = 0;
    var activate = function () {
      attempts += 1;
      var pending = false;
      frames.forEach(function (frame) {
        if (frame.getAttribute('src')) return;
        var rect = (typeof frame.getBoundingClientRect === 'function')
          ? frame.getBoundingClientRect() : null;
        if (rect && rect.width < 40) { pending = true; return; }
        frame.setAttribute('src', frame.getAttribute('data-map-src'));
      });
      /* Ainda sem tamanho final: tenta de novo até o quadro existir. */
      if (pending && attempts < 40) setTimeout(activate, 150);
    };
    var started = false;
    var start = function () {
      if (started) return;
      started = true;
      activate();
    };
    if (typeof window.requestAnimationFrame === 'function') {
      window.requestAnimationFrame(function () {
        window.requestAnimationFrame(start);
      });
      /* rAF pode ficar preso (aba em segundo plano, transição): o mapa
         não pode depender só dele para nascer. */
      setTimeout(start, 400);
    } else {
      start();
    }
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

  /* Contatos comerciais (08/12/2026; redes 11/12/2026): a view pública
     expõe whatsapp, contact_email, instagram e social_links
     (facebook/tiktok/website). O banco guarda texto cru — a exibição
     normaliza, sem inventar nada:
     - rede social mostra SÓ o nome ("Instagram"), clicável para o
       perfil — o endereço nunca aparece na tela. O campo aceita o link
       colado (extrai o perfil) ou só o nome/handle (monta o link pela
       base da rede, ex. https://www.instagram.com/<nome>);
     - WhatsApp: só dígitos, DDI 55 se faltar, link wa.me, rótulo
       "WhatsApp";
     - site mostra o domínio, ex. "pousadaacquabella.com.br", clicável;
     - telefone e e-mail: links tel:/mailto: com o valor;
     - links externos abrem em nova aba;
     - nome inválido (ex. "rota do sol", com espaços — dado de teste):
       mostra só o nome da rede, SEM link — nunca inventa um link para
       um perfil que pode não ser o da pousada.
     Só campos realmente preenchidos aparecem. Google Maps NÃO entra aqui
     (já tem o card "Onde fica"). */
  function cleanHandle(raw) {
    var s = String(raw == null ? '' : raw).trim().replace(/^@+/, '').trim();
    if (!s || /\s/.test(s)) return null;
    if (!/^[A-Za-z0-9._]+$/.test(s)) return null;
    return s;
  }
  /* Link da rede (11/12/2026): resolve o valor do campo para um href —
     link colado ou só o nome/handle — ou null quando não dá para montar
     um link confiável. */
  function networkHref(net, value) {
    var s = String(value == null ? '' : value).trim().replace(/^@+/, '').trim();
    if (!s) return null;
    var domRe = new RegExp('^(?:https?://)?(?:www\\.)?' + net.domain.replace(/\./g, '\\.') + '(?:[/?#]|$)', 'i');
    if (domRe.test(s)) {
      var after = s.replace(/^(?:https?:\/\/)?(?:www\.)?/i, '').slice(net.domain.length);
      var path = after.replace(/^\/+/, '').split(/[?#]/)[0];
      var seg = (path.split('/').filter(function (p) { return p; })[0] || '');
      if (seg === 'profile.php' || seg.indexOf('=') !== -1) {
        return /^https?:\/\//i.test(s) ? s : 'https://' + s;
      }
      var handle = cleanHandle(seg);
      if (handle) return net.base + handle;
      return /^https?:\/\//i.test(s) ? s : 'https://' + s;
    }
    if (/^https?:\/\//i.test(s) || /^www\./i.test(s)) {
      return /^https?:\/\//i.test(s) ? s : 'https://' + s;
    }
    var handle = cleanHandle(s);
    if (handle) return net.base + handle;
    return null;
  }
  function whatsappDigits(raw) {
    var d = String(raw == null ? '' : raw).replace(/\D/g, '');
    if (!d) return null;
    if (d.length >= 12 && d.indexOf('55') === 0) return d;
    if (d.length === 10 || d.length === 11) return '55' + d;
    return null;
  }
  function siteDomain(raw) {
    var s = String(raw == null ? '' : raw).trim();
    if (!s) return null;
    var href = s;
    if (!/^[a-z][a-z0-9+.-]*:\/\//i.test(href)) href = 'https://' + href;
    var u;
    try { u = new URL(href); } catch (e) { return null; }
    if (u.protocol !== 'http:' && u.protocol !== 'https:') return null;
    var host = (u.hostname || '').toLowerCase().replace(/^www\./, '');
    return host || null;
  }
  function contactRow(innerHtml) {
    return '<div class="flow-inn-side-contact-row">' + innerHtml + '</div>';
  }
  function externalLink(href, text) {
    return '<a class="flow-inn-side-contact" href="' + escHtml(href) + '" target="_blank" rel="noopener">' + escHtml(text) + '</a>';
  }
  function innContactsHtml(inn) {
    if (!inn) return '';
    var rows = [];
    var social = (inn.social_links && typeof inn.social_links === 'object') ? inn.social_links : {};
    var wa = whatsappDigits(inn.whatsapp);
    if (String(inn.whatsapp || '').trim()) {
      rows.push(contactRow(wa ? externalLink('https://wa.me/' + wa, 'WhatsApp') : '<span class="flow-inn-side-contact">' + escHtml(String(inn.whatsapp).trim()) + '</span>'));
    }
    var email = String(inn.contact_email || '').trim();
    if (email) {
      rows.push(contactRow(/^\S+@\S+\.\S+$/.test(email)
        ? '<a class="flow-inn-side-contact" href="mailto:' + escHtml(email) + '" title="' + escHtml(email) + '">' + escHtml(email) + '</a>'
        : '<span class="flow-inn-side-contact">' + escHtml(email) + '</span>'));
    }
    var networks = [
      { key: 'instagram', label: 'Instagram', base: 'https://www.instagram.com/', domain: 'instagram.com' },
      { key: 'facebook', label: 'Facebook', base: 'https://www.facebook.com/', domain: 'facebook.com' },
      { key: 'tiktok', label: 'TikTok', base: 'https://www.tiktok.com/@', domain: 'tiktok.com' }
    ];
    networks.forEach(function (net) {
      var raw = net.key === 'instagram' ? inn.instagram : social[net.key];
      var value = String(raw == null ? '' : raw).trim();
      if (!value) return;
      var href = networkHref(net, value);
      if (href) {
        rows.push(contactRow(externalLink(href, net.label)));
      } else {
        /* Sem link confiável: mostra só o nome, sem link. */
        rows.push(contactRow('<span class="flow-inn-side-contact">' + escHtml(net.label) + '</span>'));
      }
    });
    var website = String(social.website || '').trim();
    if (website) {
      var domain = siteDomain(website);
      var href = website;
      if (!/^[a-z][a-z0-9+.-]*:\/\//i.test(href)) href = 'https://' + href;
      rows.push(contactRow(domain ? externalLink(href, domain) : '<span class="flow-inn-side-contact">' + escHtml(website) + '</span>'));
    }
    if (!rows.length) return '';
    /* Duas colunas (09/12/2026): metade de cada lado, com um traço
       extra-fino no meio — a lateral fica mais curta no desktop e a
       tela desce menos no mobile. Ímpar: o esquerdo leva um a mais.
       Com 1 contato só, sem divisor órfão: uma coluna, como antes. */
    var listInner;
    if (rows.length === 1) {
      listInner = rows.join('');
    } else {
      var mid = Math.ceil(rows.length / 2);
      listInner =
        '<div class="flow-inn-side-contacts-col">' + rows.slice(0, mid).join('') + '</div>' +
        '<div class="flow-inn-side-contacts-divider" aria-hidden="true"></div>' +
        '<div class="flow-inn-side-contacts-col">' + rows.slice(mid).join('') + '</div>';
    }
    return '<div class="flow-inn-side-contacts"><h3 class="flow-inn-side-contacts-title">Contatos</h3>' +
      '<div class="flow-inn-side-contacts-list' + (rows.length === 1 ? '' : ' flow-inn-side-contacts-list--two-col') + '">' + listInner + '</div></div>';
  }

  /* Check-in / check-out (09/12/2026): a view pública expõe checkin_time
     e checkout_time (tipo `time`, ex. "11:00:00"). Exibe só "HH:MM", sem
     inventar nada: campo vazio (NULL) não mostra nada — nem o item, nem
     um horário padrão. Se só um dos dois existir, mostra só o que existe. */
  function formatInnTime(raw) {
    var s = String(raw == null ? '' : raw).trim();
    if (!s) return '';
    var parts = s.split(':');
    if (parts.length < 2) return '';
    if (!/^\d{1,2}$/.test(parts[0]) || !/^\d{1,2}$/.test(parts[1])) return '';
    var h = Number(parts[0]);
    var m = Number(parts[1]);
    if (h < 0 || h > 23 || m < 0 || m > 59) return '';
    return (h < 10 ? '0' + h : '' + h) + ':' + (m < 10 ? '0' + m : '' + m);
  }
  function innScheduleHtml(inn) {
    if (!inn) return '';
    var ci = formatInnTime(inn.checkin_time);
    var co = formatInnTime(inn.checkout_time);
    if (!ci && !co) return '';
    var items = '';
    if (ci) items += '<div class="flow-inn-side-schedule-item"><span class="flow-inn-side-schedule-label">Check-in</span><span class="flow-inn-side-schedule-time">' + escHtml(ci) + '</span></div>';
    if (co) items += '<div class="flow-inn-side-schedule-item"><span class="flow-inn-side-schedule-label">Check-out</span><span class="flow-inn-side-schedule-time">' + escHtml(co) + '</span></div>';
    return '<div class="flow-inn-side-schedule">' + items + '</div>';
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

  /* Troca de seleção (08/12/2026): antes de ligar o novo item, o anterior
     é desligado — a trava de 15 min do quarto antigo é liberada e a
     hospedagem antiga sai do estado. NÃO é o desclicar completo
     (deselectLodging): trocar de quarto/pousada não é pular a etapa, e o
     adicional Hospedagem do Essencial/Monte continua valendo para o novo
     item. Devolve a promessa da liberação da trava (quando há trava),
     para o quarto novo só ser travado depois que a trava antiga foi
     liberada no servidor. */
  function releasePreviousSelection() {
    var releasePromise = null;
    if (window.BC_SALE_STATE) {
      if (typeof window.BC_SALE_STATE.releaseRoomSelectionLock === 'function') {
        try { releasePromise = window.BC_SALE_STATE.releaseRoomSelectionLock() || null; } catch (e) { releasePromise = null; }
      }
      if (typeof window.BC_SALE_STATE.removeLodging === 'function') {
        try { window.BC_SALE_STATE.removeLodging(); } catch (e) {}
      }
    }
    currentDetailRoom = null;
    return releasePromise;
  }

  /* Há uma hospedagem escolhida (em memória ou salva no estado)? */
  function hasPreviousLodging() {
    if (currentDetailRoom) return true;
    try {
      var saved = window.BC_SALE_STATE ? window.BC_SALE_STATE.getState() : null;
      return !!(saved && saved.lodging);
    } catch (e) { return false; }
  }

  /* Trava o quarto novo só depois que a trava antiga foi liberada (quando
     houve troca): as duas RPCs não podem voar juntas, senão o servidor
     pode recusar a trava nova com a antiga ainda ativa. Sem troca, trava
     direto, como antes. */
  function lockNewRoomAfterRelease(entry, releasePromise) {
    if (releasePromise && typeof releasePromise.then === 'function') {
      releasePromise.then(function () { lockSelectedRoom(entry); }, function () { lockSelectedRoom(entry); });
    } else {
      lockSelectedRoom(entry);
    }
  }

  /* Seleção da pousada (coletivo) — LIGA/DESLIGA (08/12/2026), igual ao
     botão "Selecionar quarto" do privativo. Apertar LIGA o botão ("✓
     Selecionada", amarelo), registra a pousada no resumo e no total e FICA
     na página, esperando o Avançar do rodapé — não navega para a lista.
     Apertar de novo no MESMO botão DESLIGA: tira a pousada do resumo e da
     seleção pelo mesmo caminho de deselectLodging() (tira o adicional
     Hospedagem no Essencial/Monte quando for o caso e atualiza o total).
     No privativo, room carrega o quarto escolhido pelo nome (id do catálogo
     + nome); o pedido precisa do room_id para registrar qual quarto foi
     vendido. */
  function selectInn(inn, priceNum, guestsCount, room) {
    if (!window.BC_SALE_STATE || !inn) return;
    /* Trava do perfil coletivo: sem perfil escolhido não há seleção. */
    if (currentMode === 'coletivo' && !currentProfile) return;
    /* Toggle: esta pousada já é a escolhida? Então desliga. */
    var alreadySelected = false;
    try {
      var saved = window.BC_SALE_STATE.getState();
      alreadySelected = !!(saved && saved.lodging && saved.lodging.mode === 'coletivo' &&
        String(saved.lodging.innId || saved.lodging.publicLodgingId || '') === String(inn.id));
    } catch (e) { alreadySelected = false; }
    if (alreadySelected) { deselectLodging(); return; }
    /* Lotado coletivo não seleciona (18/12/2026); desclicar acima
       continua livre para quem já tinha escolhido. */
    if (currentMode === 'coletivo' && collectiveSoldOut()) return;
    var prevTotal = 0;
    if (window.BC_SALE_STATE && typeof window.BC_SALE_STATE.calculateTotal === 'function') {
      try { prevTotal = window.BC_SALE_STATE.calculateTotal(window.BC_SALE_STATE.getState()); } catch (e) { prevTotal = 0; }
    }
    /* Troca de pousada: outra pousada já estava escolhida? Desliga a
       anterior primeiro (libera a trava, se havia quarto privativo) e só
       depois liga a nova — sem o desclicar completo, que tiraria o
       adicional Hospedagem no Essencial/Monte. */
    if (hasPreviousLodging()) releasePreviousSelection();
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
    /* Fica na página: o botão liga no lugar (sem re-render e sem rolar a
       página) e o Avançar do rodapé leva para os adicionais. */
    updateSummaryBar();
    paintDetailSelection();
    var newTotal = prevTotal;
    if (window.BC_SALE_STATE && typeof window.BC_SALE_STATE.calculateTotal === 'function') {
      try { newTotal = window.BC_SALE_STATE.calculateTotal(window.BC_SALE_STATE.getState()); } catch (e) {}
    }
    animateSummaryBump(newTotal - prevTotal);
  }

  /* Remover a hospedagem escolhida (08/12/2026): o cliente pode desclicar
     da pousada ou do quarto sem trocar por outra opção. removeLodging()
     já libera a trava de seleção do quarto; no Essencial/Monte o adicional
     Hospedagem também sai, como ao pular a etapa. O total é recalculado
     na hora — se o item removido não mudava o preço (extra zero), o total
     não muda e nenhum selo aparece. Fica na página, sem seleção marcada. */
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
    refreshSideTariff();
    var newTotal = prevTotal;
    if (window.BC_SALE_STATE && typeof window.BC_SALE_STATE.calculateTotal === 'function') {
      try { newTotal = window.BC_SALE_STATE.calculateTotal(window.BC_SALE_STATE.getState()); } catch (e) {}
    }
    animateSummaryBump(newTotal - prevTotal);
    /* Sem seleção, atualiza o detalhe no lugar (sem re-render e sem rolar
       a página): os cards e o botão voltam a "Selecionar..." e a lateral
       volta ao convite — o resumo e o total já foram atualizados acima. */
    paintDetailSelection();
  }

  /* Rola até o topo da seção da pousada, com folga do cabeçalho fixo. */
  function scrollToDetailTop() {
    var section = document.querySelector('.flow-inn-page-section');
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

  /* Tela da pousada em largura total (07/12/2026, layout Booking, refeito
     08/12/2026 no formato exato do print): topo com nome + endereço e link
     "visualizar mapa", mosaico + lateral (tarifa e mapa) lado a lado,
     e abaixo os quartos em grade — no privativo a grade É a seleção do
     quarto; no coletivo a grade é informativa e a seleção é a pousada. */
  /* Renderização progressiva (08/12/2026, desempenho): monta e exibe a
     pousada assim que a view responde, SEM esperar a disponibilidade — os
     quartos nascem sem selo e a re-renderização do cache aplica os selos
     quando a RPC voltar (requestInnAvailability). Chamadas de outros pontos
     (toggle, desclicar, trava perdida) usam a disponibilidade em cache e
     nunca disparam nova RPC. opts.skipScroll: a re-renderização da
     disponibilidade não rola a página de novo. */
  function renderInnDetail(opts) {
    var containerEl = document.getElementById('inn-page-container');
    if (!containerEl || !currentDetailInn) return;
    var inn = currentDetailInn;
    requestInnAvailability(inn);
    var skipScroll = !!(opts && opts.skipScroll);
    currentDetailRoom = null;
    var isCollective = (currentMode === 'coletivo');
    var photos = innGalleryPhotos(inn);
    var amenities = innAmenities(inn);
    var rooms = Array.isArray(inn.rooms_configuration) ? inn.rooms_configuration : [];
    /* Entradas da tela, com preço (privativo) e id do catálogo — usadas pela
       seleção, pelo resumo e pela lupa de fotos. Uma entrada por UNIDADE
       FÍSICA (ver buildDetailRoomEntries): quartos com N unidades rendem
       N cards; sem physical_units, 1 card por tipo, como antes. */
    currentDetailRooms = buildDetailRoomEntries(rooms);

    var thumbsHtml = photos.map(function (url, idx) {
      return '<button type="button" class="flow-detail-thumb' + (idx === 0 ? ' is-active' : '') + '" data-photo="' + escHtml(url) + '" aria-label="Ver foto ' + (idx + 1) + '">' +
        '<img src="' + escHtml(url) + '" alt="" loading="lazy"></button>';
    }).join('');

    /* Descrição + comodidades + contatos moram NA LATERAL (compactos,
       antes do card do mapa): abaixo do mosaico ficam só os quartos em
       grade. Ordem da lateral: Descrição → Comodidades → Contatos →
       Maps → Selecionar. */
    /* Check-in / check-out ANTES da descrição (09/12/2026): o bloco só
       existe quando a pousada tem ao menos um dos horários no cadastro. */
    var sideScheduleHtml = innScheduleHtml(inn);

    var sideDescHtml = '<p class="flow-inn-side-desc">' + escHtml(inn.description || 'Pousada oficial parceira do evento Bachatas do Caribe 2027.') + '</p>';

    var sideAmenitiesHtml = amenities.length
      ? '<div class="flow-inn-side-amenities"><h3 class="flow-inn-side-amenities-title">O que a pousada oferece</h3>' +
        '<div class="flow-inn-side-amenities-list">' + amenities.map(function (a) { return '<span class="flow-inn-side-amenity"><span class="flow-inn-side-amenity-dot" aria-hidden="true"></span>' + escHtml(a) + '</span>'; }).join('') + '</div></div>'
      : '';

    /* Contatos comerciais na lateral, logo abaixo de "O que a pousada
       oferece" e antes do card do mapa (nova ordem da lateral: Descrição
       → Comodidades → Contatos → Maps → Selecionar). Só aparece quando
       há ao menos um contato preenchido. */
    var sideContactsHtml = innContactsHtml(inn);

    /* Quartos do privativo (08/12/2026): a grade ABAIXO do mosaico É a
       seleção — cada card carrega todos os detalhes do quarto como foi
       cadastrado na gestão de parceiros (foto, nome, vagas, camas,
       banheiro, comodidades, unidades, preço da tabela por vagas e
       acréscimo) e o próprio botão "Selecionar quarto". A lateral não tem
       mais seletor de quarto. O cliente escolhe o quarto pelo nome: o
       preço é o da tabela para a quantidade de vagas daquele quarto (não
       importa se ele vai sozinho — paga o valor da tabela da capacidade
       do quarto). Cada quarto tem o botão "Selecionar quarto"; ao tocar,
       o acréscimo aparece no resumo lá embaixo; para continuar, o
       Avançar é o da barra fixa do rodapé. Não há botão "Selecionar Pousada" no privativo: o
       que vale é o quarto. Quarto com menos vagas que as pessoas
       hospedadas não pode ser escolhido: não comporta o grupo. No
       coletivo a grade continua só informativa e a seleção é a pousada. */
    var privOptionsHtml = '';
    if (!isCollective && rooms.length) {
      var tiers = normalizePrivateTiers(inn.approved_private_tiers);
      var tierByGuests = {};
      tiers.forEach(function (t) { tierByGuests[t.guests] = t.price; });
      /* Quarto já escolhido (no estado): vale a chave da unidade, não o
         tipo — duas unidades do mesmo tipo são escolhas diferentes. */
      var savedKey = savedLodgingKey();
      var pricedRooms = [];
      var hiddenByFilter = 0;
      privOptionsHtml = currentDetailRooms.map(function (entry, entryIdx) {
        var room = entry.room;
        var cap = entry.capacity;
        var price = cap > 0 && tierByGuests[cap] != null ? Number(tierByGuests[cap]) : null;
        entry.price = price;
        /* Unidade vendida ou em reserva (outro cliente com o bloqueio ativo):
           nasce cinza, sem botão, e o toque não seleciona. O selo é POR
           UNIDADE: uma unidade reservada não bloqueia a outra do mesmo
           tipo. */
        var avail = unitAvailability(entry);
        var isMyLock = !!myRoomLock(entry);
        /* Quarto já escolhido (no estado): vale a escolha, não a
           disponibilidade — a disponibilidade pode contar a MINHA
           própria trava de 15 min como reserva de outro cliente, e o
           quarto escolhido não pode nascer como "Em reserva" nem perder
           a seleção no re-render. A checagem final continua no Prosseguir. */
        var isSelected = !!(savedKey && savedKey === entryKey(entry));
        var roomTaken = !isSelected && !isMyLock && !!(avail && !avail.available);
        var roomBlocked = !!(avail && avail.blocked);
        var roomStatus = roomTaken ? (roomBlocked ? 'Bloqueado' : (avail.onHold ? 'Em reserva' : 'Reservado')) : null;
        entry.unavailable = roomTaken;
        /* Foto da UNIDADE (cada unidade tem as próprias fotos no cadastro);
           sem foto da unidade, vale a foto do tipo; sem ela, a da pousada. */
        var roomPhoto = (entry.unitPhotos && entry.unitPhotos.length) ? resolvePhotoUrl(entry.unitPhotos[0])
          : (Array.isArray(room.photos) && room.photos.length) ? resolvePhotoUrl(room.photos[0]) : photos[0];
        var beds = (Array.isArray(room.beds_configuration) ? room.beds_configuration : []).map(bedLabel).filter(Boolean).join(' · ');
        var meta = [];
        if (beds) meta.push(beds);
        meta.push(room.bathroom_type === 'privativo' ? 'Banheiro privativo' : 'Banheiro ' + (room.bathroom_type || 'privativo'));
        /* "N unidades" só no card por tipo (cadastro antigo, sem
           physical_units): o card por unidade JÁ É uma unidade. */
        if (!entry.unitLabel && room.units_count) meta.push(room.units_count + (Number(room.units_count) === 1 ? ' unidade' : ' unidades'));
        /* Comodidades do quarto como foram cadastradas (não as da pousada). */
        var roomAmenities = (Array.isArray(room.amenities) ? room.amenities : []).map(function (a) { return String(a || '').trim(); }).filter(Boolean);
        var roomAmenitiesHtml = roomAmenities.length
          ? '<span class="flow-room-amenities">' + roomAmenities.map(function (a) { return '<span class="flow-room-amenity"><span class="flow-room-amenity-dot" aria-hidden="true"></span>' + escHtml(a) + '</span>'; }).join('') + '</span>'
          : '';
        var fitsGroup = cap >= lodgingPeople();
        if (price != null) {
          pricedRooms.push({ capacity: cap, price: price });
          if (isSelected) { currentDetailRoom = entry; currentDetailPrice = price; currentDetailGuests = cap; }
        }
        /* Extra do quarto com o crédito de 350 x pessoas com crédito. */
        var extra = price != null ? lodgingExtraFor(price, lodgingCreditPersons()) : 0;
        /* Filtro "Incluso no pacote" (09/12/2026): com o filtro ligado só
           aparecem os quartos qualificados — a mesma regra da lista
           (extra zero E cabe o grupo). O quarto já escolhido continua
           visível, como na lista; quarto vendido/bloqueado que qualifica
           continua aparecendo com o selo (o filtro é de preço, não de
           disponibilidade — igual à lista). */
        if (includedOnly && !isSelected && !roomQualifiesIncluded(entry, price)) {
          hiddenByFilter += 1;
          return '';
        }
        var note = roomTaken
          ? (roomBlocked
            ? (avail.blockReason ? escHtml(avail.blockReason) : 'Indisponível no momento')
            : (avail.onHold ? 'Outro cliente está finalizando a compra. Se não concluir, libera em 15 min.' : 'Quarto já vendido'))
          : price == null
          ? 'Sem tarifa para ' + cap + ' vagas no cadastro'
          : (!fitsGroup ? 'Não comporta ' + lodgingPeople() + (lodgingPeople() === 1 ? ' pessoa' : ' pessoas') + ' (quarto para até ' + cap + ')'
          : '');
        /* Preço editorial só do extra (micro 4, 14/12/2026): a tarifa
           cheia do quarto não aparece no card; sem extra, vale o texto
           coberto (Incluso no pacote / Sem extra). Crédito invisível. */
        var priceHtml = price == null
          ? '<span class="flow-room-option-price"><span class="flow-room-option-price-label">Extra no total</span><span class="flow-room-option-price-val">—</span></span>'
          : extra <= 0
          ? '<span class="flow-room-option-price is-covered"><span class="flow-room-option-price-label">Hospedagem</span><span class="flow-room-option-price-val">' + coveredDisplay().display + '</span></span>'
          : '<span class="flow-room-option-price"><span class="flow-room-option-price-label">Extra no total</span><span class="flow-room-option-price-val">' + formatMoney(extra) + '</span></span>';
        var statusClass = roomBlocked ? ' is-blocked' : (avail && avail.onHold ? ' is-hold' : ' is-reserved');
        return '<article class="flow-room-option' + (isSelected ? ' is-active' : '') + (roomTaken ? ' is-unavailable' : '') + '"' +
          ' data-room-index="' + entryIdx + '"' +
          ' data-unit-id="' + escHtml(entry.unitId || '') + '"' +
          ' aria-pressed="' + (isSelected ? 'true' : 'false') + '">' +
          '<span class="flow-room-option-photo-wrap" data-room-index="' + entryIdx + '" title="Toque para ver as fotos do quarto">' +
            '<img class="flow-room-option-photo" src="' + escHtml(roomPhoto) + '" alt="Foto do quarto ' + escHtml(displayRoomName(entry)) + '" loading="lazy" decoding="async">' +
            '<span class="flow-photo-zoom-badge" aria-hidden="true"><svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="11" cy="11" r="7"/><line x1="16.5" y1="16.5" x2="21" y2="21"/><line x1="8" y1="11" x2="14" y2="11"/><line x1="11" y1="8" x2="11" y2="14"/></svg></span>' +
          '</span>' +
          '<span class="flow-room-option-main">' +
            '<span class="flow-room-option-name">' + escHtml(displayRoomName(entry)) + '</span>' +
            '<span class="flow-room-option-seats"><span class="flow-room-option-seats-dot" aria-hidden="true"></span>' + cap + ' vagas</span>' +
            '<span class="flow-room-option-meta">' + escHtml(meta.join(' · ')) + '</span>' +
          '</span>' +
          roomAmenitiesHtml +
          priceHtml +
          (note ? '<span class="flow-room-option-note">' + note + '</span>' : '') +
          (roomTaken
            ? '<span class="flow-room-option-status' + statusClass + '"><span class="flow-room-option-status-dot" aria-hidden="true"></span>' + roomStatus + '</span>'
            : (price == null || !fitsGroup
            ? ''
            : '<button type="button" class="btn flow-room-select-btn" data-room-index="' + entryIdx + '">' + (isSelected ? '✓ Selecionado' : 'Selecionar quarto') + '</button>')) +
        '</article>';
      }).join('');
      if (!currentDetailRoom) {
        if (pricedRooms.length) { currentDetailPrice = pricedRooms[0].price; currentDetailGuests = pricedRooms[0].capacity; }
        else { currentDetailPrice = 0; currentDetailGuests = 1; }
      }
    }

    var roomsHtml = '';
    if (rooms.length) {
      if (!isCollective) {
        /* Filtro ligado e nenhum quarto qualifica: estado vazio honesto,
           com o caminho para desligar — o mesmo padrão da lista. */
        if (includedOnly && !privOptionsHtml) {
          roomsHtml = '<div class="flow-detail-section"><h3 class="flow-detail-section-title">Quartos da pousada</h3>' +
            '<div class="flow-empty-box">' +
              '<h3 class="flow-empty-title">Nenhum quarto incluso nesta pousada</h3>' +
              '<p class="flow-empty-desc">Veja todos os quartos para continuar.</p>' +
              '<div class="flow-empty-actions">' +
                '<button type="button" class="btn btn-outline flow-show-all-rooms-btn">Ver todos os quartos</button>' +
              '</div>' +
            '</div></div>';
        } else {
          roomsHtml = '<div class="flow-detail-section"><h3 class="flow-detail-section-title">Quartos da pousada</h3>' +
            /* Filtro ligado e quartos escondidos: avisa que a grade está
               filtrada, com o caminho para ver tudo. */
            (includedOnly && hiddenByFilter > 0
              ? '<div class="flow-included-only-note">' +
                '<span>Mostrando só os quartos inclusos no pacote para a sua compra.</span>' +
                '<button type="button" class="btn btn-outline flow-show-all-rooms-btn">Ver todos os quartos</button>' +
                '</div>'
              : '') +
            '<div class="flow-detail-lock-note" id="detail-lock-note" hidden></div>' +
            '<div class="flow-detail-rooms-grid flow-room-options" role="group" aria-label="Quartos disponíveis">' + privOptionsHtml + '</div>' +
          '</div>';
        }
      } else {
      roomsHtml = '<div class="flow-detail-section"><h3 class="flow-detail-section-title">Quartos da pousada</h3>' +
        '<div class="flow-detail-rooms-grid">' +
        currentDetailRooms.map(function (entry, entryIdx) {
          var room = entry.room;
          /* Foto da UNIDADE (cada unidade tem as próprias fotos no cadastro);
             sem foto da unidade, vale a foto do tipo; sem ela, a da pousada. */
          var roomPhoto = (entry.unitPhotos && entry.unitPhotos.length) ? resolvePhotoUrl(entry.unitPhotos[0])
            : (Array.isArray(room.photos) && room.photos.length) ? resolvePhotoUrl(room.photos[0]) : photos[0];
          var beds = (Array.isArray(room.beds_configuration) ? room.beds_configuration : []).map(bedLabel).filter(Boolean).join(' · ');
          var meta = [];
          if (beds) meta.push(beds);
          meta.push(room.bathroom_type === 'privativo' ? 'Banheiro privativo' : 'Banheiro ' + (room.bathroom_type || 'privativo'));
          /* "N unidades" só no card por tipo (cadastro antigo, sem
             physical_units): o card por unidade JÁ É uma unidade. */
          if (!entry.unitLabel && room.units_count) meta.push(room.units_count + (Number(room.units_count) === 1 ? ' unidade' : ' unidades'));
          /* Coletivo premium (micro 5, 14/12/2026): card informativo no
             mesmo padrão do privativo — nome uma vez, vagas ponto +
             texto, comodidades sem chip. Sem botão: a seleção é a
             pousada, no card de tarifa da lateral. */
          var colAmenities = (Array.isArray(room.amenities) ? room.amenities : []).map(function (a) { return String(a || '').trim(); }).filter(Boolean);
          var colAmenitiesHtml = colAmenities.length
            ? '<span class="flow-room-amenities">' + colAmenities.map(function (a) { return '<span class="flow-room-amenity"><span class="flow-room-amenity-dot" aria-hidden="true"></span>' + escHtml(a) + '</span>'; }).join('') + '</span>'
            : '';
          /* Vagas reais da unidade (18/12/2026): restante, nunca a
             capacidade cheia com gente dentro. Bloqueado/travado/
             ocupado desconta no backend; sem dado, capacidade. */
          var colUnit = unitModeInfo(entry);
          var colAvail = unitAvailability(entry);
          var colRemaining = colUnit && colUnit.remaining != null
            ? Number(colUnit.remaining)
            : (colAvail && colAvail.seen
              ? Math.max(0, Number(entry.capacity || 0) - Number(colAvail.seatsTaken || 0))
              : null);
          var colFull = colRemaining != null && colRemaining <= 0;
          var colStatus = colUnit && colUnit.blocked ? 'Bloqueado'
            : colUnit && colUnit.locked ? 'Em reserva'
            : colFull ? 'Lotado' : null;
          var colSeatsHtml = colStatus
            ? '<span class="flow-detail-room-seats is-full"><span class="flow-detail-room-seats-dot" aria-hidden="true"></span>' + colStatus + '</span>'
            : (colRemaining != null
              ? '<span class="flow-detail-room-seats"><span class="flow-detail-room-seats-dot" aria-hidden="true"></span>Restam ' + colRemaining + (colRemaining === 1 ? ' vaga' : ' vagas') + '</span>'
              : (entry.capacity ? '<span class="flow-detail-room-seats"><span class="flow-detail-room-seats-dot" aria-hidden="true"></span>' + entry.capacity + ' vagas</span>' : ''));
          return '<div class="flow-detail-room' + (colFull || colStatus ? ' is-unavailable' : '') + '" data-unit-id="' + escHtml(entry.unitId || '') + '">' +
            '<span class="flow-room-photo-zoom" data-room-index="' + entryIdx + '" title="Toque para ver as fotos do quarto">' +
              '<img class="flow-detail-room-photo" src="' + escHtml(roomPhoto) + '" alt="Foto do quarto ' + escHtml(displayRoomName(entry)) + '" loading="lazy" decoding="async">' +
              '<span class="flow-photo-zoom-badge" aria-hidden="true"><svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="11" cy="11" r="7"/><line x1="16.5" y1="16.5" x2="21" y2="21"/><line x1="8" y1="11" x2="14" y2="11"/><line x1="11" y1="8" x2="11" y2="14"/></svg></span>' +
            '</span>' +
            '<div class="flow-detail-room-info">' +
              '<span class="flow-detail-room-name">' + escHtml(displayRoomName(entry)) + '</span>' +
              colSeatsHtml +
              '<span class="flow-detail-room-meta">' + escHtml(meta.join(' · ')) + '</span>' +
            '</div>' + colAmenitiesHtml + '</div>';
        }).join('') + '</div></div>';
      }
    } else if (!isCollective) {
      roomsHtml = '<div class="flow-detail-section"><h3 class="flow-detail-section-title">Quartos da pousada</h3>' +
        '<div class="flow-detail-unavailable">Sem quartos disponíveis para esta ocupação.</div></div>';
    }

    var selectHtml = '';
    if (isCollective) {
      var colPrice = Number(inn.approved_collective_price || 0);
      var colExtra = extraPriceDisplayFor(colPrice, 'coletivo', lodgingPeople() > 1 ? ' extra no total' : ' extra / pessoa');
      var profileLabel = currentProfile === 'feminino' ? 'Feminino' : currentProfile === 'masculino' ? 'Masculino' : 'Misto';
      currentDetailPrice = colPrice;
      currentDetailGuests = 1;
      /* Esta pousada já é a escolhida? O botão nasce LIGADO (toggle
         coletivo, 08/12/2026): "✓ Selecionada", amarelo. Sem botão
         "Remover hospedagem" no detalhe — deselecionar é o mesmo botão. */
      var isSavedInn = false;
      try {
        var savedStateCol = window.BC_SALE_STATE ? window.BC_SALE_STATE.getState() : null;
        if (savedStateCol && savedStateCol.lodging && String(savedStateCol.lodging.innId || savedStateCol.lodging.publicLodgingId || '') === String(inn.id)) isSavedInn = true;
      } catch (e) {}
      /* Card de tarifa coletivo premium (micro 5, 14/12/2026): preço
         editorial só do extra (crédito invisível), perfil ponto +
         texto sem pílula, selecionar no padrão. Vagas do coletivo
         (18/12/2026): Restam N da modalidade; lotado trava o botão,
         salvo desclicar de quem já escolheu. */
      var colRem = collectiveRemaining();
      var colSoldOut = collectiveSoldOut() && !isSavedInn;
      var colSeatsLine = colSoldOut && !(colRem > 0)
        ? '<div class="flow-detail-seats is-full"><span class="flow-detail-seats-dot" aria-hidden="true"></span>Esgotado</div>'
        : (colRem != null
          ? '<div class="flow-detail-seats' + (colSoldOut ? ' is-full' : '') + '"><span class="flow-detail-seats-dot" aria-hidden="true"></span>Restam ' + colRem + (colRem === 1 ? ' vaga' : ' vagas') + '</div>'
          : '');
      selectHtml =
        '<div class="flow-detail-select flow-detail-select--collective">' +
          '<div class="flow-detail-price">' +
            '<div class="flow-price-subtitle">Tarifa Coletiva</div>' +
            '<div class="flow-price-val' + (colExtra.extra > 0 ? '' : ' is-covered') + '">' + colExtra.display + '<small>' + colExtra.unit + '</small></div>' +
            '<div class="flow-price-info">' + colExtra.info + '</div>' +
            '<div class="flow-detail-tariff">Tarifa da pousada: ' + formatMoney(colPrice) + ' por pessoa</div>' +
            '<div class="flow-detail-profile"><span class="flow-detail-profile-dot" aria-hidden="true"></span>Quarto compartilhado · Perfil ' + profileLabel + '</div>' +
            colSeatsLine +
          '</div>' +
          '<button type="button" class="btn flow-detail-select-btn' + (isSavedInn ? ' is-active' : '') + '" id="btn-detail-select" aria-pressed="' + (isSavedInn ? 'true' : 'false') + '"' + (colPrice > 0 && !colSoldOut ? '' : ' disabled') + '>' + (isSavedInn ? '✓ Selecionada' : colSoldOut ? (colRem > 0 ? 'Lotado' : 'Esgotado') : 'Selecionar Pousada') + '</button>' +
          (colPrice > 0 ? '' : '<div class="flow-detail-unavailable">Sem tarifa homologada para esta ocupação.</div>') +
        '</div>';
    } else {
      /* Tarifa na lateral (08/12/2026): só o resumo da tarifa do quarto
         escolhido — nome, tarifa da tabela e acréscimo — sem seletor de
         quarto aqui. A seleção vive na grade "Quartos da pousada" abaixo
         do mosaico; o Avançar é o da barra fixa do rodapé. Sem botão "Remover" no privativo: desclicar é o toggle
         do botão "Selecionar quarto" do próprio card. */
      var sideVal = '—';
      var sideInfo = 'Nenhum quarto escolhido ainda.';
      if (currentDetailRoom) {
        var sideExtra = extraPriceDisplayFor(currentDetailRoom.price, 'privativo', ' no total');
        sideVal = sideExtra.display + (sideExtra.unit ? '<small>' + sideExtra.unit + '</small>' : '');
        sideInfo = escHtml(displayRoomName(currentDetailRoom)) + ' · ' + (currentDetailRoom.capacity || 0) + ' vagas — tarifa ' + formatMoney(currentDetailRoom.price);
      }
      selectHtml =
        '<div class="flow-detail-select">' +
          '<div class="flow-detail-price">' +
            '<div class="flow-price-subtitle">Tarifa do quarto</div>' +
            '<div class="flow-price-val" id="detail-side-price-val">' + sideVal + '</div>' +
            '<div class="flow-price-info" id="detail-side-price-info">' + sideInfo + '</div>' +
          '</div>' +
        '</div>';
    }

    /* Mosaico (desktop, formato exato do Booking): 1 foto GRANDE à esquerda
       (altura de 2 linhas) + 2 fotos médias empilhadas à direita + faixa de
       3 a 4 miniaturas embaixo — 6 a 7 visíveis no total, de tamanhos
       variados. Os visíveis saem da GALERIA completa (pousada + quartos,
       sem duplicar) — não só das fotos da pousada — e o "+N fotos" na
       última miniatura conta o que falta da galeria. Com menos de 7 fotos
       o mosaico se adapta (mostra o que existe, sem buracos nem placeholders):
       1 foto = só a grande; 2 = lado a lado; 3 = grande + 2 médias, sem faixa;
       4–5 = topo 3 + faixa de 1–2; 6–7 = topo 3 + faixa de 3–4.
       No mobile o mosaico fica escondido e vale a galeria antiga (foto única
       + miniaturas), que continua renderizada logo acima. Clicar em qualquer
       foto abre a galeria da pousada (todas as fotos, no formato real). */
    var allPhotos = innAllPhotos(inn);
    var mosaicVisible = Math.min(allPhotos.length, 7);
    var mosaicRemaining = allPhotos.length - mosaicVisible;
    var mosaicTopCount = Math.min(3, mosaicVisible);
    var mosaicStripCount = Math.max(0, mosaicVisible - 3);
    var mosaicTopHtml = allPhotos.slice(0, mosaicTopCount).map(function (url, idx) {
      var more = (mosaicStripCount === 0 && idx === mosaicTopCount - 1 && mosaicRemaining > 0)
        ? '<span class="flow-mosaic-more">+' + mosaicRemaining + ' fotos</span>' : '';
      return '<button type="button" class="flow-mosaic-tile" data-mosaic-index="' + idx + '" aria-label="Ver foto ' + (idx + 1) + ' de ' + allPhotos.length + '">' +
        '<img src="' + escHtml(url) + '" alt="" loading="lazy">' + more + '</button>';
    }).join('');
    var mosaicStripHtml = allPhotos.slice(3, mosaicVisible).map(function (url, i) {
      var idx = 3 + i;
      var more = (i === mosaicStripCount - 1 && mosaicRemaining > 0)
        ? '<span class="flow-mosaic-more">+' + mosaicRemaining + ' fotos</span>' : '';
      return '<button type="button" class="flow-mosaic-tile flow-mosaic-strip-tile" data-mosaic-index="' + idx + '" aria-label="Ver foto ' + (idx + 1) + ' de ' + allPhotos.length + '">' +
        '<img src="' + escHtml(url) + '" alt="" loading="lazy">' + more + '</button>';
    }).join('');
    var mosaicHtml = '<div class="flow-mosaic flow-mosaic--count-' + mosaicVisible + '" role="group" aria-label="Fotos da pousada">' +
      '<div class="flow-mosaic-top flow-mosaic-top--count-' + mosaicTopCount + '">' + mosaicTopHtml + '</div>' +
      (mosaicStripCount ? '<div class="flow-mosaic-strip" role="group" aria-label="Mais fotos da pousada">' + mosaicStripHtml + '</div>' : '') +
      (inn.is_blue_seal ? '<div class="flow-blue-seal-badge"><span class="flow-blue-seal-dot" aria-hidden="true"></span>Selo Azul Curadoria</div>' : '') +
    '</div>';

    /* Mapa (lateral, SEMPRE visível): com link válido no cadastro, o iframe
       do embed sem chave (maps.google.com/maps?q=<consulta>&output=embed);
       com URL de busca, link curto sem consulta extraível ou sem link, um
       estado honesto de placeholder — pin + texto, sem mapa falso, sem
       iframe quebrado e sem inventar localização. O "visualizar mapa" do
       topo aponta (âncora) para este card. */
    var embedUrl = mapsEmbedUrl(innMapsUrl(inn), inn);
    var mapCardHtml =
      '<h3 class="flow-detail-section-title">Onde fica</h3>' +
      (embedUrl
        ? '<iframe class="flow-inn-map-frame" data-map-src="' + escHtml(embedUrl) + '" title="Mapa da pousada ' + escHtml(inn.name || '') + '" referrerpolicy="no-referrer-when-downgrade" allowfullscreen></iframe>' +
          /* Gatilho do mapa (09/12/2026): o iframe engole o toque (os
             gestos são do próprio mapa), então o botão abaixo dele — e o
             link "visualizar mapa" do topo — abrem o mapa grande num
             modal dentro do site. Sem link válido, não há botão: o
             placeholder honesto continua no lugar. */
          '<button type="button" class="btn flow-inn-map-open-btn">Abrir mapa em tamanho grande</button>'
        : '<div class="flow-inn-map-empty">' +
            '<span class="flow-inn-map-empty-title">' + PIN_SVG + '<strong>Localização no mapa em breve</strong></span>' +
            '<span>O mapa desta pousada ainda não foi cadastrado. Assim que a localização for confirmada, ele aparece aqui.</span>' +
          '</div>');

    /* Mapa já carregado e do mesmo destino sobrevive à re-renderização
       (disponibilidade/toggle): reaproveitar o nó evita recarregar o
       Google e o quadro voltar ao quadradinho do print. */
    var previousMapFrame = null;
    if (embedUrl && typeof containerEl.querySelector === 'function') {
      var oldFrame = containerEl.querySelector('iframe.flow-inn-map-frame[data-map-src]');
      if (oldFrame && oldFrame.getAttribute('data-map-src') === embedUrl &&
          oldFrame.getAttribute('src')) {
        previousMapFrame = oldFrame;
      }
    }

    containerEl.innerHTML =
      '<div class="flow-inn-detail">' +
        '<button type="button" class="flow-detail-back" id="btn-detail-back">← Voltar para as pousadas</button>' +
        /* Topo premium: nome em destaque + localização com pin e link
           "visualizar mapa" (âncora para o card do mapa na lateral). */
        '<div class="flow-detail-head">' +
          '<h2 class="flow-detail-name">' + escHtml(inn.name || 'Pousada Parceira') + '</h2>' +
          '<div class="flow-inn-location">' + PIN_SVG + '<span>Araçatiba, Ilha Grande</span>' +
          ' <a class="flow-inn-map-link" href="#inn-map-card">visualizar mapa</a></div>' +
        '</div>' +
        /* Herói: mosaico + lateral lado a lado no desktop; no mobile a
           lateral empilha abaixo do mosaico, na mesma ordem. Na lateral:
           descrição, comodidades, contatos, mapa e tarifa POR ÚLTIMO. */
        '<div class="flow-inn-hero">' +
          '<div class="flow-inn-hero-media">' +
            '<div class="flow-detail-gallery">' +
              '<img class="flow-detail-main-photo" id="detail-main-photo" src="' + escHtml(photos[0]) + '" alt="Foto da pousada ' + escHtml(inn.name || '') + ' em Araçatiba, Ilha Grande" decoding="async">' +
              (inn.is_blue_seal ? '<div class="flow-blue-seal-badge"><span class="flow-blue-seal-dot" aria-hidden="true"></span>Selo Azul Curadoria</div>' : '') +
            '</div>' +
            (photos.length > 1 ? '<div class="flow-detail-thumbs">' + thumbsHtml + '</div>' : '') +
            mosaicHtml +
          '</div>' +
          '<aside class="flow-detail-side" aria-label="Sobre a pousada, localização e tarifa">' +
            sideScheduleHtml +
            sideDescHtml +
            sideAmenitiesHtml +
            sideContactsHtml +
            '<div class="flow-inn-side-card flow-inn-map-card" id="inn-map-card">' + mapCardHtml + '</div>' +
            '<div class="flow-inn-side-card flow-inn-rate-card">' + selectHtml + '</div>' +
          '</aside>' +
        '</div>' +
        /* Abaixo do mosaico: os quartos em grade — no privativo a grade É
           a seleção (cada card tem o botão "Selecionar quarto"); no
           coletivo a grade é informativa e a seleção é a pousada.
           Descrição e comodidades estão na lateral. */
        '<div class="flow-detail-main">' +
          roomsHtml +
        '</div>' +
      '</div>';

    containerEl.classList.remove('is-hidden');
    if (previousMapFrame && typeof containerEl.querySelector === 'function') {
      var freshFrame = containerEl.querySelector('iframe.flow-inn-map-frame[data-map-src]');
      if (freshFrame && freshFrame.parentNode) {
        freshFrame.parentNode.replaceChild(previousMapFrame, freshFrame);
      }
    }
    /* Só agora, visível e com tamanho final, o mapa recebe o src. */
    activateInnMapFrames(containerEl);
    updateSummaryBar();

    var backBtn = document.getElementById('btn-detail-back');
    if (backBtn) backBtn.addEventListener('click', function () { navigateTo(backToListUrl()); });
    containerEl.querySelectorAll('.flow-detail-thumb').forEach(function (th) {
      th.addEventListener('click', function () {
        containerEl.querySelectorAll('.flow-detail-thumb').forEach(function (t) { t.classList.remove('is-active'); });
        th.classList.add('is-active');
        var main = document.getElementById('detail-main-photo');
        if (main) main.src = th.getAttribute('data-photo');
      });
    });
    /* Foto principal (mobile): abre a galeria na foto em exibição. As
       miniaturas continuam trocando a foto principal, como antes. */
    var mainPhotoEl = document.getElementById('detail-main-photo');
    if (mainPhotoEl) mainPhotoEl.addEventListener('click', function () {
      var idx = photos.indexOf(mainPhotoEl.getAttribute('src') || '');
      openInnGalleryLightbox(idx >= 0 ? idx : 0);
    });
    /* Tile do mosaico (desktop, topo e faixa): abre a galeria da pousada na foto do tile. */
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
    var selectBtn = document.getElementById('btn-detail-select');
    /* Guarda contra dupla ligação: o detalhe re-renderiza no toggle e na
       volta da disponibilidade, e o mesmo botão não pode acumular o clique
       (dois cliques = liga + desliga na mesma tacada). Em produção o botão
       é novo a cada render; a guarda só morde quando o elemento persiste. */
    if (selectBtn && !selectBtn._pousadaSelectBound) {
      selectBtn._pousadaSelectBound = true;
      selectBtn.addEventListener('click', function () {
        if (!currentDetailInn) return;
        selectInn(currentDetailInn, currentDetailPrice, currentDetailGuests);
      });
    }
    /* "Ver todos os quartos" (filtro ligado): desliga o filtro e mostra a
       grade completa, sem sair da pousada. Os botões nascem a cada render,
       então não há dupla ligação aqui. */
    containerEl.querySelectorAll('.flow-show-all-rooms-btn').forEach(function (btn) {
      btn.addEventListener('click', function () { setIncludedOnly(false); });
    });

    /* Mapa e links externos abrem DENTRO do site (09/12/2026): o botão
       "Abrir mapa" e o link "visualizar mapa" abrem o mapa grande num
       modal; os links de contato abrem o modal do destino com o botão
       Abrir. Delegado no container (uma só ligação, guardada como a do
       botão de seleção): os links são <a>, o detalhe re-renderiza na
       volta da disponibilidade e o clique no iframe do mapa não borbulha
       — por isso o gatilho é o botão/link, não o mapa em si. mailto: e
       tel: seguem o comportamento normal (não são página web). O
       target="_blank" dos links continua no HTML como fallback se o JS
       falhar; o interceptor global do soft-nav não é tocado. */
    if (!containerEl._pousadaSiteLinksBound) {
      containerEl._pousadaSiteLinksBound = true;
      containerEl.addEventListener('click', function (ev) {
        var t = ev && ev.target;
        if (!t || typeof t.closest !== 'function') return;
        var mapTarget = t.closest('.flow-inn-map-open-btn') || t.closest('.flow-inn-map-link');
        if (mapTarget) {
          if (ev.preventDefault) ev.preventDefault();
          if (ev.stopPropagation) ev.stopPropagation();
          openInnMapModal();
          return;
        }
        var ext = t.closest('a.flow-inn-side-contact');
        if (!ext) return;
        var href = (typeof ext.getAttribute === 'function') ? ext.getAttribute('href') : '';
        if (!href || href.indexOf('mailto:') === 0 || href.indexOf('tel:') === 0 || href.charAt(0) === '#') return;
        if (ev.preventDefault) ev.preventDefault();
        if (ev.stopPropagation) ev.stopPropagation();
        openExternalLinkModal(href, (ext.textContent || href));
      });
    }

    if (!skipScroll) window.requestAnimationFrame(function () { window.requestAnimationFrame(scrollToDetailTop); });
  }

  /* Seleção no lugar, sem re-render (08/12/2026): o re-render substituía
     todos os nós — o botão clicado sumia e nascia outro — e rolava a
     página para o topo. Aqui só mudam classe e texto do card e do botão:
     no privativo, pelos ids dos quartos; no coletivo, pelo botão da
     lateral, que liga/desliga pelo estado salvo. Resumo e total são
     atualizados por quem chama. */
  function paintDetailSelection() {
    var selectedKey = entryKey(currentDetailRoom) || savedLodgingKey();
    var containerEl = document.getElementById('inn-page-container');
    if (containerEl && typeof containerEl.querySelectorAll === 'function') {
      containerEl.querySelectorAll('.flow-room-option').forEach(function (opt) {
        var idx = Number(opt.getAttribute('data-room-index')) || 0;
        var entry = currentDetailRooms[idx];
        var on = !!(entry && selectedKey && entryKey(entry) === selectedKey);
        if (opt.classList && typeof opt.classList.toggle === 'function') opt.classList.toggle('is-active', on);
        if (typeof opt.setAttribute === 'function') opt.setAttribute('aria-pressed', on ? 'true' : 'false');
      });
      containerEl.querySelectorAll('.flow-room-select-btn').forEach(function (btn) {
        var idx = Number(btn.getAttribute('data-room-index')) || 0;
        var entry = currentDetailRooms[idx];
        var on = !!(entry && selectedKey && entryKey(entry) === selectedKey);
        btn.textContent = on ? '✓ Selecionado' : 'Selecionar quarto';
      });
    }
    var selectBtn = document.getElementById('btn-detail-select');
    if (selectBtn) {
      var innSelected = false;
      try {
        var saved = window.BC_SALE_STATE ? window.BC_SALE_STATE.getState() : null;
        innSelected = !!(saved && saved.lodging && saved.lodging.mode === 'coletivo' && currentDetailInn &&
          String(saved.lodging.innId || saved.lodging.publicLodgingId || '') === String(currentDetailInn.id));
      } catch (e) { innSelected = false; }
      if (selectBtn.classList && typeof selectBtn.classList.toggle === 'function') selectBtn.classList.toggle('is-active', innSelected);
      var paintSoldOut = collectiveSoldOut() && !innSelected;
      selectBtn.disabled = paintSoldOut;
      selectBtn.textContent = innSelected ? '✓ Selecionada'
        : paintSoldOut ? (collectiveRemaining() > 0 ? 'Lotado' : 'Esgotado')
        : 'Selecionar Pousada';
    }
  }

  /* Quarto já escolhido? Compara pela chave da unidade (unit_id, ou tipo +
     rótulo da unidade) + pousada — nunca por identidade de objeto: o
     re-render da disponibilidade reconstrói currentDetailRooms e o objeto
     antigo deixa de ser o mesmo. Duas unidades do mesmo tipo são escolhas
     diferentes: a chave carrega a unidade. */
  function isDetailRoomSelected(entry) {
    if (!entry || !currentDetailInn) return false;
    var key = entryKey(entry);
    if (!key) return false;
    var memKey = entryKey(currentDetailRoom);
    if (memKey && memKey === key) return true;
    var savedKey = savedLodgingKey();
    return !!(savedKey && savedKey === key);
  }

  /* Escolha do quarto privativo — liga/desliga (08/12/2026): tocar no
     botão "Selecionar quarto" (ou no card) marca o quarto, salva a
     hospedagem com o quarto (id do catálogo + nome) e mostra no resumo
     lá embaixo quanto o total subiu — o acréscimo é o valor da tabela
     menos R$ 350 por ingresso da compra. Tocar DE NOVO no mesmo quarto
     desliga: o botão volta a transparente, o quarto sai do resumo e do
     total e a trava de 15 min é liberada. Tocar em OUTRO quarto TROCA:
     o anterior é desligado primeiro (trava liberada) e o novo é ligado,
     com resumo e total atualizados — sem precisar desligar antes. Quarto com menos vagas que os
     ingressos não pode ser escolhido (o botão nem aparece, mas o toque
     no card também é barrado). Depois de escolher, o Avançar da barra
     fixa do rodapé leva para os adicionais. */
  function selectDetailRoom(idx) {
    var entry = currentDetailRooms[idx];
    if (!entry || entry.price == null || !currentDetailInn) return;
    if (entry.unavailable) return;
    if (Number(entry.capacity || 0) > 0 && Number(entry.capacity) < lodgingPeople()) return;
    /* Toggle: o quarto já é o escolhido (em memória ou salvo no estado)?
       Então desliga — sem botão "Remover" no privativo. */
    if (isDetailRoomSelected(entry)) { deselectLodging(); return; }
    var prevTotal = 0;
    if (window.BC_SALE_STATE && typeof window.BC_SALE_STATE.calculateTotal === 'function') {
      try { prevTotal = window.BC_SALE_STATE.calculateTotal(window.BC_SALE_STATE.getState()); } catch (e) { prevTotal = 0; }
    }
    /* Troca de quarto: outro quarto já estava escolhido? Desliga o anterior
       primeiro (libera a trava dele) e só depois liga o novo — sem o
       desclicar completo, que tiraria o adicional Hospedagem no
       Essencial/Monte. O quarto novo só é travado depois que a trava
       antiga foi liberada no servidor. */
    var releasePromise = null;
    if (hasPreviousLodging()) releasePromise = releasePreviousSelection();
    currentDetailRoom = entry;
    currentDetailPrice = entry.price;
    currentDetailGuests = entry.capacity;
    paintDetailSelection();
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
        roomName: entry.name,
        /* Unidade física escolhida: o pedido leva o unit_id (o backend
           valida que pertence ao quarto) e o bloqueio final trava a mesma
           unidade; sem unit_id o pedido continua funcionando (atribuição
           posterior pelo Admin). */
        unitId: entry.unitId || null,
        unitLabel: entry.unitLabel || null
      });
      /* Quarto escolhido: o pedido de ir para a hospedagem (vindo dos
         adicionais) está atendido — limpa a intenção, senão o Avançar dos
         adicionais manda de volta para a hospedagem em vez do resumo. */
      try { sessionStorage.removeItem('bc_add_lodging_intent'); } catch (e) {}
      lockNewRoomAfterRelease(entry, releasePromise);
    }
    updateSummaryBar();
    refreshSideTariff();
    var newTotal = prevTotal;
    if (window.BC_SALE_STATE && typeof window.BC_SALE_STATE.calculateTotal === 'function') {
      try { newTotal = window.BC_SALE_STATE.calculateTotal(window.BC_SALE_STATE.getState()); } catch (e) {}
    }
    animateSummaryBump(newTotal - prevTotal);
  }

  /* Tarifa da lateral (privativo): mostra o quarto escolhido — nome,
     tarifa da tabela e acréscimo — ou o convite para escolher na grade.
     Chamado ao selecionar, sem recarregar o detalhe (o render inicial
     já monta a lateral com o quarto salvo, quando há). */
  function refreshSideTariff() {
    var valEl = document.getElementById('detail-side-price-val');
    var infoEl = document.getElementById('detail-side-price-info');
    if (!valEl && !infoEl) return;
    if (!currentDetailRoom) {
      if (valEl) valEl.textContent = '—';
      if (infoEl) infoEl.textContent = 'Nenhum quarto escolhido ainda.';
      return;
    }
    var extra = extraPriceDisplayFor(currentDetailRoom.price, 'privativo', ' no total');
    if (valEl) valEl.textContent = extra.display + (extra.unit || '');
    if (infoEl) infoEl.textContent = displayRoomName(currentDetailRoom) + ' · ' + (currentDetailRoom.capacity || 0) + ' vagas — tarifa ' + formatMoney(currentDetailRoom.price);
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
    /* Fotos da UNIDADE primeiro (cada unidade tem as próprias fotos);
       sem foto da unidade, as do tipo; sem elas, as da pousada. */
    var photos = ((entry.unitPhotos && entry.unitPhotos.length ? entry.unitPhotos : (Array.isArray(room.photos) ? room.photos : [])).map(resolvePhotoUrl).filter(Boolean));
    if (!photos.length && currentDetailInn) photos = innGalleryPhotos(currentDetailInn);
    if (!photos.length) return;
    openGalleryLightbox(photos, displayRoomName(entry), currentDetailInn ? currentDetailInn.name : '', 0);
  }

  /* Galeria da pousada (mosaico, desktop): todas as fotos cadastradas
     (pousada + quartos, sem duplicar), no formato real (contain, sem
     corte nem esticamento). Reaproveita o lightbox do quarto. */
  function openInnGalleryLightbox(startIdx) {
    if (!currentDetailInn) return;
    openGalleryLightbox(innAllPhotos(currentDetailInn), currentDetailInn.name || 'Pousada', '', startIdx || 0);
  }

  /* Modal dentro do site (09/12/2026): o mesmo .flow-lightbox da galeria
     — backdrop, botão X e Esc (onLightboxKeydown / closeRoomLightbox) —
     mas com conteúdo livre em vez de fotos: o mapa grande ou o aviso de
     link externo. O iframe do Google Maps funciona embutido (é o mesmo
     embed sem chave do card); WhatsApp, Instagram, Facebook e TikTok
     NÃO funcionam embutidos — todos devolvem X-Frame-Options e o iframe
     nasceria em branco — por isso o modal de link externo NÃO tenta
     embutir o destino: mostra a rede, o endereço e um botão "Abrir" para
     o cliente decidir sair. O mailto: não passa por aqui (não é página). */
  function openSiteModal(titleText, cardClass, innerHtml) {
    closeRoomLightbox();
    lightboxPhotos = [];
    lightboxIndex = 0;
    var el = document.createElement('div');
    el.className = 'flow-lightbox';
    el.setAttribute('role', 'dialog');
    el.setAttribute('aria-label', titleText || '');
    el.innerHTML =
      '<div class="flow-lightbox-backdrop" data-lightbox-close></div>' +
      '<div class="flow-lightbox-card ' + (cardClass || '') + '">' +
        '<button type="button" class="flow-lightbox-close" data-lightbox-close aria-label="Fechar">✕</button>' +
        innerHtml +
      '</div>';
    if (document.body && typeof document.body.appendChild === 'function') document.body.appendChild(el);
    lightboxEl = el;
    /* Mapa grande: src só com o modal já na tela e no tamanho final. */
    activateInnMapFrames(el);
    var closeEls = (typeof el.querySelectorAll === 'function') ? el.querySelectorAll('[data-lightbox-close]') : [];
    closeEls.forEach(function (c) { c.addEventListener('click', function () { closeRoomLightbox(); }); });
    if (typeof document.addEventListener === 'function') {
      document.addEventListener('keydown', onLightboxKeydown);
    }
  }

  /* Mapa grande dentro do site: o embed do Google Maps em tamanho grande.
     Sem link válido no cadastro não há mapa para mostrar — o modal diz
     isso honestamente, sem inventar localização. */
  function openInnMapModal() {
    if (!currentDetailInn) return;
    var inn = currentDetailInn;
    var embed = mapsEmbedUrl(innMapsUrl(inn), inn);
    if (!embed) {
      openSiteModal('Mapa — ' + (inn.name || 'Pousada'), 'flow-lightbox-card--map',
        '<div class="flow-lightbox-caption"><strong>Mapa — ' + escHtml(inn.name || 'Pousada') + '</strong></div>' +
        '<div class="flow-inn-map-empty">' +
          '<span class="flow-inn-map-empty-title">' + PIN_SVG + '<strong>Localização no mapa em breve</strong></span>' +
          '<span>O mapa desta pousada ainda não foi cadastrado. Assim que a localização for confirmada, ele aparece aqui.</span>' +
        '</div>');
      return;
    }
    var mapsLink = innMapsUrl(inn);
    openSiteModal('Mapa — ' + (inn.name || 'Pousada'), 'flow-lightbox-card--map',
      '<div class="flow-lightbox-caption"><strong>Mapa — ' + escHtml(inn.name || 'Pousada') + '</strong></div>' +
      '<iframe class="flow-inn-map-frame flow-lightbox-map-frame" data-map-src="' + escHtml(embed) + '" title="Mapa da pousada ' + escHtml(inn.name || '') + '" referrerpolicy="no-referrer-when-downgrade" allowfullscreen></iframe>' +
      (mapsLink
        ? '<div class="flow-lightbox-actions"><a class="flow-lightbox-open-link" href="' + escHtml(mapsLink) + '" target="_blank" rel="noopener">Abrir no Google Maps</a></div>'
        : ''));
  }

  /* Link externo dentro do site: identifica o destino (rótulo + URL) e
     deixa o cliente decidir — "Abrir" sai do site (nova aba, como o
     fallback do link), "Ficar no site" fecha o modal. */
  function openExternalLinkModal(href, label) {
    var safeHref = String(href || '');
    var safeLabel = String(label || safeHref);
    openSiteModal(safeLabel, 'flow-lightbox-card--external',
      '<div class="flow-lightbox-caption"><strong>' + escHtml(safeLabel) + '</strong></div>' +
      '<p class="flow-lightbox-external-note">Este destino abre fora do site. Você continua aqui até decidir abrir.</p>' +
      '<div class="flow-lightbox-external-url">' + escHtml(safeHref) + '</div>' +
      '<div class="flow-lightbox-actions">' +
        '<a class="btn flow-lightbox-open-btn" href="' + escHtml(safeHref) + '" target="_blank" rel="noopener">Abrir</a>' +
        '<button type="button" class="btn flow-lightbox-stay-btn" data-lightbox-close>Ficar no site</button>' +
      '</div>');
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
        if (state.lodging.roomName) {
          lodLabel += ' — ' + state.lodging.roomName;
          /* Unidade diferente do nome do tipo: mostra qual unidade é
             ("Maresia — Mar alto 2"); unidade com o mesmo nome do tipo
             não repete. */
          if (state.lodging.unitLabel && state.lodging.unitLabel !== state.lodging.roomName) lodLabel += ' · ' + state.lodging.unitLabel;
        }
        lodgingStatusEl.textContent = lodLabel + ' (' + (state.lodging.mode === 'privativo' ? 'Privativo' : 'Coletivo') + ')';
        lodgingStatusEl.classList.add('is-selected-lodging');
      } else {
        lodgingStatusEl.innerHTML = '<span class="flow-desktop-text">Nenhuma (Por conta própria)</span><span class="flow-mobile-text">Nenhum</span>';
        lodgingStatusEl.classList.remove('is-selected-lodging');
      }
    }

    /* A barra fixa NÃO tem botão Remover (08/12/2026): no privativo o
       desclicar é o toggle do botão "Selecionar quarto"; no coletivo,
       o botão "Remover hospedagem" do detalhe ou o "Remover" do card. */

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

  function setupNavigationButtons() {
    /* Avançar da barra segue o destino do fluxo (adicionais). */
    var bottomAdvance = document.getElementById('btn-bottom-advance');
    if (bottomAdvance) {
      bottomAdvance.addEventListener('click', function () {
        if (window.BC_SALE_STATE && typeof window.BC_SALE_STATE.saveState === 'function') {
          window.BC_SALE_STATE.saveState({ lodgingStepDone: true });
        }
        navigateTo('./adicionais.html');
      });
    }
  }

  window.BC_INIT_POUSADA = initPousada;

})();
