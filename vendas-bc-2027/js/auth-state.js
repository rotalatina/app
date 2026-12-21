/* ============================================================
   ESTADO DA COMPRA E AUTENTICAÇÃO — Bachatas do Caribe 2027
   ------------------------------------------------------------
   Armazena e orquestra o estado da compra no sessionStorage
   (chave canônica: bdc2027_sale_state) e integra o Supabase Auth.
   Garante persistência ao navegar entre etapas, voltar e logar.
   ============================================================ */
(function (global) {
  'use strict';

  var STORAGE_KEY = 'bdc2027_sale_state';

  /* OS 84691 (aditamento) — a guarda única está em catalog.js; aqui ela protege
     o estado da compra contra itens excluídos por UUID, código ou alias,
     inclusive em sessionStorage e em sincronizações posteriores. */
  var CANONICAL_BY_ALIAS = {
    'transporte-rodoviario': 'onibus', onibus: 'onibus',
    'onibus-semi-leito-ida-e-volta': 'onibus',
    'traslado-maritimo': 'flexboat', flexboat: 'flexboat', maritimo: 'flexboat',
    hospedagem: 'hospedagem', refeicoes: 'refeicoes',
    'almoco-e-jantar': 'refeicoes',
    'passeio-escuna': 'escuna', escuna: 'escuna',
    aquaticas: 'agua', 'water-bike-ou-caiaque': 'agua', agua: 'agua'
  };

  function normalizeKey(value) {
    return String(value == null ? '' : value)
      .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
      .toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
  }

  function canonicalKey(addon) {
    if (!addon) return '';
    var candidates = [addon.code, addon.key, addon.name, addon.label].map(normalizeKey).filter(Boolean);
    for (var i = 0; i < candidates.length; i += 1) {
      if (CANONICAL_BY_ALIAS[candidates[i]]) return CANONICAL_BY_ALIAS[candidates[i]];
    }
    return candidates[0] || '';
  }

  function isBlockedByCatalogGuard(addon) {
    var guard = global.BC_CATALOG_GUARD;
    return Boolean(guard && typeof guard.isBlocked === 'function' && guard.isBlocked(addon));
  }

  function isForbiddenAddon(addon) {
    return !addon || !canonicalKey(addon) || isBlockedByCatalogGuard(addon);
  }

  // ---------------------------------------------------------
  // 1. GERENCIAMENTO DE ESTADO NO SESSIONSTORAGE
  // ---------------------------------------------------------
  function defaultState() {
    return {
      packageCode: null,
      packageName: null,
      basePrice: 0,
      step: 'pacote',
      ticketCount: 1, // ingressos no pedido (escolhido no resumo, antes de pagar)
      participants: [], // demais participantes: { full_name, email, phone, bus_boarding } (sem o comprador)
      buyerBusBoarding: null, // embarque do ônibus do comprador: 'SP' | 'RJ' | null (pergunta do resumo)
      lodging: null, // { mode, profile, innId, innName, roomId, roomName, guestsCount, price }
      addons: [],    // unidades extras: { id, code, key, name, label, category, unitPrice, price, quantity, lineTotal, isExtra }
      lodgingStepDone: false, // o cliente já passou pela etapa de hospedagem
      purchaseKind: 'principal', // 'extra' = continuar comprando (17/12/2026)
      extraContext: null, // pedido principal + participante alvo da compra extra
      customer: null,
      updatedAt: new Date().toISOString()
    };
  }

  function pruneForbiddenAddons(parsed) {
    if (!parsed || !Array.isArray(parsed.addons) || parsed.addons.length === 0) return parsed;
    var changed = false;
    var kept = [];
    parsed.addons.forEach(function (item) {
      if (isForbiddenAddon(item)) {
        changed = true;
        return;
      }
      /* Adicional Hospedagem (Max, 12/12/2026): sem seletor de quantidade.
         Quem comprou comprou para as pessoas do pedido: a quantidade é
         sempre a dos ingressos. Pacote com hospedagem inclusa não carrega
         o adicional. Estado antigo com Q livre é normalizado na leitura.
         O adicional Ônibus segue a mesma regra (opção 1, 12/12/2026):
         para as pessoas do pedido; pacote com ônibus incluso
         (Experience/Confort/Essencial) não carrega o adicional. */
      if (isPerPersonAddonKey(canonicalKey(item)) && perPersonAddonIncluded(parsed, canonicalKey(item))) {
        changed = true;
        return;
      }
      /* Compra adicional (18/12/2026): item que o alvo ja tem nao
         volta ao carrinho por estado antigo, e quantidade e 1. */
      if (isExtraPurchase(parsed) && extraAlreadyOwned(parsed, item)) {
        changed = true;
        return;
      }
      var normalized = Object.assign({}, item);
      var key = canonicalKey(item);
      if (normalized.key !== key) {
        normalized.key = key;
        changed = true;
      }
      var unit = Number(normalized.unitPrice != null ? normalized.unitPrice : normalized.price || 0);
      if (!Number.isFinite(unit) || unit < 0) {
        unit = 0;
        changed = true;
      }
      var quantity = Number(normalized.quantity || 1);
      if (!Number.isFinite(quantity) || quantity < 1) {
        quantity = 1;
        changed = true;
      }
      if (isExtraPurchase(parsed) && quantity !== 1) {
        quantity = 1;
        normalized.quantity = quantity;
        changed = true;
      }
      if (isPerPersonAddonKey(key)) {
        var ticketsForAddon = Number(parsed.ticketCount);
        ticketsForAddon = Number.isFinite(ticketsForAddon) && ticketsForAddon >= 1 ? Math.floor(ticketsForAddon) : 1;
        if (quantity !== ticketsForAddon) {
          quantity = ticketsForAddon;
          normalized.quantity = quantity;
          changed = true;
        }
      }
      // OS 84695: a linha guarda somente unidades que o comprador selecionou.
      // A unidade inclusa no pacote nao entra neste array; cada unidade aqui e cobrada.
      var chargeable = quantity;
      var lineTotal = Number((unit * chargeable).toFixed(2));
      if (normalized.chargeableQuantity !== chargeable || normalized.lineTotal !== lineTotal) {
        normalized.chargeableQuantity = chargeable;
        normalized.lineTotal = lineTotal;
        changed = true;
      }
      kept.push(normalized);
    });
    if (changed) {
      parsed.addons = kept;
      try { sessionStorage.setItem(STORAGE_KEY, JSON.stringify(parsed)); } catch (e) {}
    }
    return parsed;
  }

  /* Normaliza os adicionais por pessoa (Hospedagem e Ônibus) num estado
     qualquer: presente = quantidade dos ingressos; ausente continua
     ausente; pacote que já inclui o serviço não carrega o adicional. */
  function normalizeLodgingAddonState(state) {
    if (!state || !Array.isArray(state.addons) || state.addons.length === 0) return state;
    var tickets = Number(state.ticketCount);
    tickets = Number.isFinite(tickets) && tickets >= 1 ? Math.floor(tickets) : 1;
    var changed = false;
    var next = [];
    state.addons.forEach(function (item) {
      if (!isPerPersonAddonKey(canonicalKey(item))) { next.push(item); return; }
      if (perPersonAddonIncluded(state, canonicalKey(item))) { changed = true; return; }
      var unit = Number(item.unitPrice != null ? item.unitPrice : item.price || 0);
      if (!Number.isFinite(unit) || unit < 0) unit = 0;
      if (Number(item.quantity) !== tickets || Number(item.chargeableQuantity) !== tickets ||
          Number(item.lineTotal) !== Number((unit * tickets).toFixed(2))) {
        changed = true;
        next.push(Object.assign({}, item, {
          quantity: tickets,
          chargeableQuantity: tickets,
          lineTotal: Number((unit * tickets).toFixed(2))
        }));
      } else {
        next.push(item);
      }
    });
    if (!changed) return state;
    return Object.assign({}, state, { addons: next });
  }

  function getState() {
    try {
      var raw = sessionStorage.getItem(STORAGE_KEY);
      if (!raw) return defaultState();
      var parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== 'object') return defaultState();
      return pruneForbiddenAddons(parsed);
    } catch (e) {
      return defaultState();
    }
  }

  function saveState(patch) {
    try {
      var current = getState();
      var merged = Object.assign({}, current, patch, {
        updatedAt: new Date().toISOString()
      });
      merged = normalizeLodgingAddonState(merged);
      sessionStorage.setItem(STORAGE_KEY, JSON.stringify(merged));
      return merged;
    } catch (e) {
      console.warn('Erro ao salvar bdc2027_sale_state:', e);
      return getState();
    }
  }

  function clearState() {
    /* Reset / voltar ao início (09/12/2026): só o registro local da trava
       sai — a trava do servidor FICA, como a poltrona de ônibus (decisão
       do Max): abandonar e recomeçar do zero não libera o quarto antes
       dos 15 min. */
    takeRoomSelectionLockRecord();
    try {
      sessionStorage.removeItem(STORAGE_KEY);
    } catch (e) {}
    /* A intenção de ir para a hospedagem (vinda dos adicionais) também sai
       no reset: quem limpa é o Home.render, mas a limpeza é explícita aqui
       para nenhum caminho de reset deixar a intenção para trás. */
    try {
      sessionStorage.removeItem('bc_add_lodging_intent');
    } catch (e) {}
  }

  /* ---------------------------------------------------------
     REGRA DE HOSPEDAGEM — 07/12/2026
     O pacote Experience/Confort já embute R$ 400 por pessoa de
     hospedagem no preço base; o adicional "Hospedagem" (R$ 500)
     dos pacotes Essencial/Monte cobre os mesmos R$ 400. Por isso
     só a diferença acima de R$ 400 entra no total.
     O crédito é de R$ 400 POR PARTICIPANTE do pedido (1 ingresso
     = 1 crédito). No privativo o quarto é precificado pela
     capacidade (vagas), mas o crédito multiplica pelos
     participantes — não pelas vagas: 3 ingressos num quarto de
     R$ 1.400 dão R$ 400 x 3 = R$ 1.050 de crédito (extra R$ 400).
     No coletivo a tarifa é por pessoa e o comprador ocupa 1 vaga
     por ingresso: mesmo cálculo por pessoa. O preço CHEIO da
     pousada fica guardado em lodging.price apenas para exibir e
     conferir.
     REGRA 09/12/2026 (erro gravíssimo): no Essencial/Monte SEM o
     adicional Hospedagem o crédito é ZERO — sem adicional, sem
     hospedagem. O fallback antigo (crédito = nº de ingressos)
     zerava o extra no resumo e deixava a pousada "de graça".
     --------------------------------------------------------- */
  var LODGING_CREDIT_PER_PERSON = 400;
  var LODGING_ADDON_CODE = 'hospedagem';
  var LODGING_ADDON_UNIT_PRICE = 500; // preço do adicional Hospedagem no catálogo oficial
  var PACKAGES_WITH_LODGING = { experience: true, confort: true };
  /* Ônibus (Max, 12/12/2026): Experience/Confort/Essencial incluem o
     ônibus ida e volta; Monte compra o adicional transporte-rodoviario,
     que é para as pessoas do pedido (opção 1, sem quantidade livre),
     igual ao adicional Hospedagem. Quem tem direito ao ônibus responde
     o embarque (SP ou RJ) por pessoa no resumo. */
  var BUS_ADDON_KEY = 'onibus';
  var PACKAGES_WITH_BUS = { experience: true, confort: true, essencial: true };

  function packageIncludesLodging(code) {
    return !!PACKAGES_WITH_LODGING[String(code || '').toLowerCase()];
  }

  function packageIncludesBus(code) {
    return !!PACKAGES_WITH_BUS[String(code || '').toLowerCase()];
  }

  /* Adicionais sem seletor: comprados, valem para as pessoas do pedido
     (quantidade = ingressos). Hospedagem e Ônibus. */
  function isPerPersonAddonKey(key) {
    return key === LODGING_ADDON_CODE || key === BUS_ADDON_KEY;
  }

  /* O pacote já inclui este adicional por pessoa? Então o adicional não
     se compra nem carrega no estado. */
  function isExtraPurchase(state) {
    var st = state || getState();
    return st.purchaseKind === 'extra' && !!(st.extraContext && st.extraContext.parentOrderId && st.extraContext.targetParticipantId);
  }

  /* Item ja na compra do participante alvo (contexto do servidor:
     pacote + principal + extras anteriores). No extra nao se vende
     de novo: cobraria sem credito novo no mesmo voucher. */
  function extraAlreadyOwned(state, addon) {
    if (!isExtraPurchase(state) || !addon) return false;
    var ctx = state.extraContext || {};
    var codes = Array.isArray(ctx.ownedAddonCodes) ? ctx.ownedAddonCodes : [];
    var keys = Array.isArray(ctx.ownedItemKeys) ? ctx.ownedItemKeys : [];
    var code = normalizeKey(addon.code || addon.key || '');
    if (code && codes.some(function (c) { return normalizeKey(c) === code; })) return true;
    var key = canonicalKey(addon);
    return !!key && keys.some(function (k) { return normalizeKey(k) === key; });
  }

  function perPersonAddonIncluded(state, key) {
    if (key === LODGING_ADDON_CODE) {
      return packageIncludesLodging(state && state.packageCode) ||
        (isExtraPurchase(state) && !!(state.extraContext && state.extraContext.hasLodging));
    }
    if (key === BUS_ADDON_KEY) {
      return packageIncludesBus(state && state.packageCode) ||
        (isExtraPurchase(state) && !!(state.extraContext && state.extraContext.hasBus));
    }
    return false;
  }

  /* Quantos ingressos o pedido tem (escolhido no resumo). */
  function ticketCount(state) {
    var st = state || getState();
    var n = Number(st.ticketCount);
    if (!Number.isFinite(n) || n < 1) return 1;
    return Math.floor(n);
  }

  /* Adicional Hospedagem (R$ 500/pessoa, Essencial/Monte): sem seletor
     de quantidade (Max, 12/12/2026). Comprado = para as pessoas do
     pedido, então a quantidade é sempre a dos ingressos. 0 quando o
     adicional não foi comprado (e sempre 0 no pacote com hospedagem
     inclusa, que não compra o adicional). */
  function lodgingAddonQty(state) {
    var st = state || getState();
    if (packageIncludesLodging(st.packageCode)) return 0;
    var list = Array.isArray(st.addons) ? st.addons : [];
    var has = list.some(function (item) { return canonicalKey(item) === LODGING_ADDON_CODE; });
    return has ? ticketCount(st) : 0;
  }

  /* Adicional Ônibus (Monte): sem seletor de quantidade (Max,
     12/12/2026, opção 1). Comprado = para as pessoas do pedido, então
     a quantidade é sempre a dos ingressos. 0 quando não comprado (e
     sempre 0 no pacote com ônibus incluso, que não compra o adicional). */
  function busAddonQty(state) {
    var st = state || getState();
    if (packageIncludesBus(st.packageCode)) return 0;
    var list = Array.isArray(st.addons) ? st.addons : [];
    var has = list.some(function (item) { return canonicalKey(item) === BUS_ADDON_KEY; });
    return has ? ticketCount(st) : 0;
  }

  /* Direito ao ônibus: incluso no pacote ou adicional comprado. Quem
     tem direito responde o embarque (SP/RJ) por pessoa no resumo. */
  function hasBusRight(state) {
    var st = state || getState();
    if (isExtraPurchase(st)) return busAddonQty(st) > 0;
    return packageIncludesBus(st.packageCode) || busAddonQty(st) > 0;
  }

  /* Quantas pessoas o crédito de R$ 400 cobre: no Experience/Confort, os
     ingressos; no Essencial/Monte, as unidades do adicional Hospedagem —
     e ZERO quando o adicional não foi comprado (09/12/2026: sem adicional,
     sem crédito; o fallback para ticketCount deixava a pousada de graça). */
  function lodgingCreditPersons(state) {
    var st = state || getState();
    if (isExtraPurchase(st)) return lodgingAddonQty(st) > 0 ? ticketCount(st) : 0;
    if (packageIncludesLodging(st.packageCode)) return ticketCount(st);
    var q = lodgingAddonQty(st);
    return q > 0 ? q : 0;
  }

  /* Quantas pessoas ficam hospedadas (P): sempre as pessoas do pedido.
     Sem quantidade livre do adicional, não existe vaga coletiva sem
     nome: vagas = ingressos, todos nomeados nas fichas do resumo. */
  function lodgingCoveredPersons(state) {
    var st = state || getState();
    return ticketCount(st);
  }

  /* Valor extra da hospedagem que entra no total (08/12/2026, quantidade
     do adicional Hospedagem):
     Privativo: preço do quarto menos 400 x pessoas com crédito.
     Coletivo: P x tarifa menos 400 x pessoas com crédito.
     Crédito: 400 x ingressos (Experience/Confort, ou Essencial/Monte
     com o adicional comprado para as pessoas do pedido). */
  function lodgingExtraCharge(state) {
    var st = state || getState();
    var lod = st.lodging;
    if (!lod || !lod.innId) return 0;
    var listed = Number(lod.price || 0);
    if (!Number.isFinite(listed) || listed <= 0) return 0;
    var credit = LODGING_CREDIT_PER_PERSON * lodgingCreditPersons(st);
    if (lod.mode === 'privativo') {
      return Math.max(0, listed - credit);
    }
    var people = lodgingCoveredPersons(st);
    return Math.max(0, people * listed - credit);
  }

  function calculateTotal(state) {
    var st = state || getState();
    var base = isExtraPurchase(st) ? 0 : Number(st.basePrice || 0) * ticketCount(st);
    var lodgingCost = lodgingExtraCharge(st);
    var addonsCost = (Array.isArray(st.addons) ? st.addons : []).reduce(function (sum, item) {
      if (isForbiddenAddon(item)) return sum;
      if (isPerPersonAddonKey(canonicalKey(item)) && perPersonAddonIncluded(st, canonicalKey(item))) return sum;
      var unit = Number(item.unitPrice != null ? item.unitPrice : item.price);
      var qty = isPerPersonAddonKey(canonicalKey(item)) ? ticketCount(st) : Number(item.quantity || 1);
      if (!Number.isFinite(qty) || qty < 0) qty = 0;
      var chargeable = qty;
      var line;
      if (Number.isFinite(unit) && unit >= 0) {
        line = unit * chargeable;
      } else {
        line = Number(item.lineTotal);
        if (!Number.isFinite(line)) line = 0;
      }
      return sum + Math.max(0, line);
    }, 0);
    return base + lodgingCost + addonsCost;
  }

  function setPackage(code) {
    var catalog = global.Catalog;
    var formato = catalog && typeof catalog.formato === 'function' ? catalog.formato(code) : null;
    var name = formato ? formato.nome : (code ? code.toUpperCase() : 'Pacote');
    var price = formato ? Number(formato.preco || 0) : 0;

    /* O preço do pacote é a base do fluxo e nunca pode sumir: se o catálogo
       remoto ainda não carregou nesta página (ex.: aba atualizada ou link
       direto), formato vem nulo e o preço seria zerado no Voltar. Nesse caso
       preserva o preço já salvo do mesmo pacote. */
    var currentPkg = getState();
    if ((!formato || !Number.isFinite(price) || price <= 0) &&
        currentPkg.packageCode === code && Number(currentPkg.basePrice) > 0) {
      price = Number(currentPkg.basePrice);
      if (!formato && currentPkg.packageName) name = currentPkg.packageName;
    }

    var isExpOrConfort = (code === 'experience' || code === 'confort');
    var nextStep = isExpOrConfort ? 'hospedagem' : 'adicionais';

    /* Troca de pacote (09/12/2026): nada da venda anterior vaza para o
       pacote novo — adicionais, hospedagem, passagem pela hospedagem e a
       intenção de ir para lá são zerados junto com o pacote e o preço.
       Antes só pacote/preço/step mudavam e o payload do pacote novo
       carregava o adicional Hospedagem (Q) e a pousada do pacote antigo.
       Só limpa quando o pacote MUDA: o re-registro do mesmo pacote
       (acesso direto / aba atualizada sem preço base) preserva a venda. */
    var packageChanged = currentPkg.packageCode !== code;
    var hadLodging = packageChanged && !!(currentPkg.lodging && currentPkg.lodging.innId);
    /* Troca de pacote (09/12/2026): só o registro local da trava sai — a
       trava do servidor fica, como no reset (o quarto foi abandonado). */
    if (hadLodging) takeRoomSelectionLockRecord();
    if (packageChanged) {
      try { sessionStorage.removeItem('bc_add_lodging_intent'); } catch (e) {}
    }

    var patch = {
      packageCode: code,
      packageName: name,
      basePrice: price,
      step: nextStep,
      purchaseKind: 'principal',
      extraContext: null
    };
    if (packageChanged || isExtraPurchase(currentPkg)) {
      patch.addons = [];
      patch.lodging = null;
      patch.lodgingStepDone = false;
      patch.participants = [];
      patch.buyerBusBoarding = null;
      patch.ticketCount = 1;
      patch.roomShareCode = null;
      patch.roomShareValidated = null;
      patch.roomCompanions = [];
      patch.roomDeclaration = null;
    }

    // Troca de pacote limpa a venda anterior (ver acima); o re-registro do
    // mesmo pacote preserva as unidades extras já registradas.
    saveState(patch);

    return isExpOrConfort
      ? 'hospedagem.html?pacote=' + encodeURIComponent(code)
      : 'adicionais.html?pacote=' + encodeURIComponent(code);
  }

  /* Continuar comprando (Max, 17/12/2026): estado novo e limpo para a
     compra adicional do participante alvo. Pacote só como contexto —
     preço base zero, nada da venda anterior vaza. */
  function startExtraPurchase(ctx) {
    var c = ctx || {};
    takeRoomSelectionLockRecord();
    try { sessionStorage.removeItem('bc_add_lodging_intent'); } catch (e) {}
    var current = getState();
    var fresh = defaultState();
    fresh.packageCode = c.package_code || c.packageCode || null;
    fresh.packageName = c.package_name || c.packageName || fresh.packageCode;
    fresh.basePrice = 0;
    fresh.step = 'adicionais';
    fresh.ticketCount = 1;
    fresh.participants = [];
    fresh.buyerBusBoarding = c.bus_boarding || c.busBoarding || null;
    fresh.lodging = null;
    fresh.addons = [];
    fresh.purchaseKind = 'extra';
    fresh.extraContext = {
      parentOrderId: c.parent_order_id || c.parentOrderId || null,
      parentOrderCode: c.parent_order_code || c.parentOrderCode || null,
      targetParticipantId: c.participant_id || c.targetParticipantId || null,
      participantName: c.participant_name || c.participantName || null,
      packageCode: fresh.packageCode,
      packageName: fresh.packageName,
      hasLodging: !!(c.has_lodging || c.hasLodging),
      hasBus: !!(c.has_bus || c.hasBus),
      ownedAddonCodes: Array.isArray(c.owned_addon_codes) ? c.owned_addon_codes.slice()
        : (Array.isArray(c.ownedAddonCodes) ? c.ownedAddonCodes.slice() : []),
      ownedItemKeys: Array.isArray(c.owned_item_keys) ? c.owned_item_keys.slice()
        : (Array.isArray(c.ownedItemKeys) ? c.ownedItemKeys.slice() : []),
      busBoarding: c.bus_boarding || c.busBoarding || null
    };
    fresh.customer = current.customer || null;
    try { sessionStorage.setItem(STORAGE_KEY, JSON.stringify(fresh)); } catch (e) {}
    return fresh;
  }

  /* Guarda de seleção (09/12/2026): no Essencial/Monte, escolher a
     pousada/quarto sem o adicional Hospedagem compra o adicional na hora
     (para as pessoas do pedido) — é a mesma porta de entrada do fluxo
     (selecionar o adicional leva à hospedagem). Sem isso a pousada
     entrava na venda sem o adicional e o resumo a mostrava de graça;
     acesso direto por URL (hospedagem.html?pacote=essencial) caía no
     mesmo buraco. Experience/Confort não compram o adicional (a
     hospedagem já é inclusa). O backend recusa o pedido sem cobertura. */
  function setLodging(lodgingData) {
    var st = getState();
    if (!packageIncludesLodging(st.packageCode) && lodgingAddonQty(st) <= 0) {
      var q = ticketCount(st);
      var list = (Array.isArray(st.addons) ? st.addons.slice() : []);
      list.push(normalizeAddonRecord(
        { code: LODGING_ADDON_CODE, quantity: q },
        { code: LODGING_ADDON_CODE, name: 'Hospedagem', price: LODGING_ADDON_UNIT_PRICE }
      ));
      saveState({ addons: list });
    }
    return saveState({
      lodging: lodgingData,
      step: 'adicionais'
    });
  }

  /* Trava de seleção de quarto (07/12/2026; 15 min desde a Decisão 94,
     10/12/2026): o quarto escolhido na hospedagem fica travado por 15
     minutos no servidor. A trava é liberada quando o cliente desiste do
     quarto (desclicar ou trocar de quarto). A expiração de 15 minutos
     cobre o abandono. */
  var ROOM_LOCK_KEY = 'bdc2027_room_selection_lock';
  var SESSION_TOKEN_KEY = 'bdc2027_session_token';
  /* Tira o registro local da trava e o devolve, sem falar com o servidor.
     Usado no reset e na troca de pacote (09/12/2026, decisão do Max — como
     a poltrona de ônibus, abandonar e recomeçar do zero NÃO libera o quarto
     antes dos 15 min); só o registro local sai, para o quarto voltar a
     aparecer como bloqueado na volta. */
  function takeRoomSelectionLockRecord() {
    var lock = null;
    try {
      var raw = sessionStorage.getItem(ROOM_LOCK_KEY);
      lock = raw ? JSON.parse(raw) : null;
      sessionStorage.removeItem(ROOM_LOCK_KEY);
    } catch (e) {}
    return lock;
  }
  /* Libera a trava de um lock_id no servidor (09/12/2026). Usado pelo
     desclicar e pela troca de quarto — e pela trava órfã (seleção que mudou
     enquanto a RPC de trava voava). */
  function releaseRoomSelectionById(lockId) {
    if (!lockId) return null;
    var token = null;
    try { token = sessionStorage.getItem(SESSION_TOKEN_KEY); } catch (e) {}
    var args = { p_lock_id: lockId, p_session_token: token };
    /* Liberação com keepalive: ao desclicar, a liberação é disparada e o
       cliente pode atualizar a página em seguida — sem keepalive o refresh
       aborta o pedido e a trava fica órfã por 15 min no servidor. O fetch
       direto ao endpoint REST sobrevive ao unload; sem ele, vale a RPC
       normal do cliente. Devolve a promessa (a troca de quarto espera ela
       antes de travar o novo). */
    try {
      var url = global.SUPABASE_URL || 'https://dsiyqphktrpjohzpixyx.supabase.co';
      var key = global.SUPABASE_ANON_KEY || 'sb_publishable_KoLJpHHpQj7aQA5HUw3Zzg_fR64b77F';
      if (typeof fetch === 'function' && url && key) {
        return fetch(String(url).replace(/\/$/, '') + '/rest/v1/rpc/bdc2027_release_room_selection', {
          method: 'POST',
          headers: {
            'apikey': key,
            'Authorization': 'Bearer ' + key,
            'Content-Type': 'application/json'
          },
          body: JSON.stringify(args),
          keepalive: true
        }).then(function () { return null; }, function () { return null; });
      }
    } catch (e) {}
    var client = getAuthClient();
    if (!client || typeof client.rpc !== 'function') return null;
    return client.rpc('bdc2027_release_room_selection', args).catch(function () {});
  }
  function releaseRoomSelectionLock() {
    var lock = takeRoomSelectionLockRecord();
    if (!lock || !lock.lockId) return null;
    /* Devolve a promessa da liberação (08/12/2026): quem troca de quarto
       espera ela resolver antes de travar o quarto novo, para as duas
       RPCs não voarem juntas. Sem trava, devolve null. */
    return releaseRoomSelectionById(lock.lockId);
  }
  /* Lê o registro local da trava sem removê-lo (Decisão 94): o resumo
     usa ele para seguir o tempo restante da trava (um relógio só). */
  function getRoomSelectionLock() {
    try {
      var raw = sessionStorage.getItem(ROOM_LOCK_KEY);
      var lock = raw ? JSON.parse(raw) : null;
      return (lock && lock.lockId) ? lock : null;
    } catch (e) { return null; }
  }
  /* Prorrogação única da trava na tela de pagamento (Decisão 94,
     10/12/2026): +10 min UMA vez por trava, via RPC
     bdc2027_extend_room_selection. O servidor recusa a segunda extensão
     (ALREADY_EXTENDED), a trava expirada e a trava de outro dono — o
     navegador guarda o lockId já estendido (ROOM_LOCK_EXTENDED_KEY) para
     nem tentar de novo ao recarregar o resumo. A extensão NÃO ressuscita
     trava liberada: sem registro local (troca de quarto / remover /
     voltar ao início), não há o que estender. Devolve uma promessa com o
     retorno da RPC (ou { extended: false, reason } sem RPC). */
  var ROOM_LOCK_EXTENDED_KEY = 'bdc2027_room_selection_lock_extended';
  function extendRoomSelectionLock() {
    var lock = getRoomSelectionLock();
    if (!lock || !lock.lockId) return Promise.resolve({ extended: false, reason: 'NO_LOCK' });
    try {
      if (sessionStorage.getItem(ROOM_LOCK_EXTENDED_KEY) === String(lock.lockId)) {
        return Promise.resolve({ extended: false, reason: 'ALREADY_EXTENDED' });
      }
    } catch (e) {}
    var client = getAuthClient();
    if (!client || typeof client.rpc !== 'function') {
      return Promise.resolve({ extended: false, reason: 'NO_CLIENT' });
    }
    var token = null;
    try { token = sessionStorage.getItem(SESSION_TOKEN_KEY); } catch (e) {}
    return client.rpc('bdc2027_extend_room_selection', { p_lock_id: lock.lockId, p_session_token: token })
      .then(function (res) {
        if (res && res.error) return { extended: false, reason: 'ERROR', message: res.error.message || '' };
        var data = (res && res.data) || null;
        if (!data) return { extended: false, reason: 'ERROR' };
        if (data.extended === true && data.expires_at) {
          try {
            sessionStorage.setItem(ROOM_LOCK_KEY, JSON.stringify({
              lockId: lock.lockId, roomId: lock.roomId, unitId: lock.unitId || null,
              expiresAt: data.expires_at
            }));
            sessionStorage.setItem(ROOM_LOCK_EXTENDED_KEY, String(lock.lockId));
          } catch (e) {}
        } else if (data.reason === 'ALREADY_EXTENDED') {
          /* O servidor já registrou a extensão (ex.: recarregou o resumo
             depois de estender): marca local para não tentar de novo. */
          try { sessionStorage.setItem(ROOM_LOCK_EXTENDED_KEY, String(lock.lockId)); } catch (e) {}
        }
        return data;
      })
      .catch(function (err) {
        return { extended: false, reason: 'ERROR', message: (err && err.message) || '' };
      });
  }

  function removeLodging() {
    releaseRoomSelectionLock();
    return saveState({
      lodging: null
    });
  }

  function normalizeAddonRecord(addon, official) {
    var source = official || addon;
    var key = canonicalKey(source) || canonicalKey(addon) || normalizeKey(source.code || addon.code || addon.id);
    var label = source.name || source.label || source.rotulo || addon.name || addon.label || key;
    var unitPrice = Number(source.unitPrice != null ? source.unitPrice : (source.price != null ? source.price : (addon.price != null ? addon.price : addon.avulso || 0)));
    if (!Number.isFinite(unitPrice) || unitPrice < 0) unitPrice = 0;
    var quantity = Number(addon.quantity || 1);
    if (!Number.isFinite(quantity) || quantity < 1) quantity = 1;
    var includedInPackage = addon.includedInPackage === true;
    var chargeable = quantity;

    return {
      id: source.id || addon.id || null,
      code: source.code || addon.code || key,
      key: key,
      name: label,
      label: label,
      category: source.category || addon.category || 'servico',
      unitPrice: unitPrice,
      price: unitPrice,
      quantity: quantity,
      chargeableQuantity: chargeable,
      lineTotal: Number((unitPrice * chargeable).toFixed(2)),
      isExtra: addon.isExtra === true,
      includedInPackage: includedInPackage
    };
  }

  function sameAddon(left, right) {
    if (!left || !right) return false;
    if (left.id && right.id && String(left.id) === String(right.id)) return true;
    return Boolean(canonicalKey(left) && canonicalKey(left) === canonicalKey(right));
  }

  function sanitizeAddonState(state, allowedAddons) {
    var current = state || getState();
    var allowed = Array.isArray(allowedAddons) ? allowedAddons : [];
    if (!Array.isArray(current.addons) || current.addons.length === 0) return current;

    var byId = {};
    var byKey = {};
    allowed.forEach(function (row) {
      if (!row || row.sale_mode === 'incluso' || isBlockedByCatalogGuard(row) || isForbiddenAddon(row)) return;
      var price = Number(row.price);
      if (!Number.isFinite(price) || price < 0) return;
      if (row.id) byId[String(row.id)] = row;
      var key = canonicalKey(row);
      if (key) byKey[key] = row;
    });

    var next = [];
    current.addons.forEach(function (saved) {
      /* Pacote que já inclui o serviço não compra o adicional por pessoa
         (Hospedagem no Experience/Confort; Ônibus no
         Experience/Confort/Essencial). */
      if (isPerPersonAddonKey(canonicalKey(saved)) && perPersonAddonIncluded(current, canonicalKey(saved))) return;
      if (extraAlreadyOwned(current, saved)) return;
      var official = (saved.id && byId[String(saved.id)]) || byKey[canonicalKey(saved)];
      if (!official) return;
      var savedForRecord = isPerPersonAddonKey(canonicalKey(saved))
        ? Object.assign({}, saved, { quantity: ticketCount(current) })
        : (isExtraPurchase(current) ? Object.assign({}, saved, { quantity: 1 }) : saved);
      next.push(normalizeAddonRecord(savedForRecord, official));
    });

    var changed = next.length !== current.addons.length ||
      JSON.stringify(next) !== JSON.stringify(current.addons);
    if (!changed) return current;
    return saveState({ addons: next });
  }

  function toggleAddon(addon) {
    if (isForbiddenAddon(addon)) return getState();
    var current = getState();
    /* Adicional por pessoa já incluso no pacote não se compra. */
    if (isPerPersonAddonKey(canonicalKey(addon)) && perPersonAddonIncluded(current, canonicalKey(addon))) return current;
    var list = Array.isArray(current.addons) ? current.addons.slice() : [];
    var record = isPerPersonAddonKey(canonicalKey(addon))
      ? normalizeAddonRecord(Object.assign({}, addon, { quantity: ticketCount(current) }))
      : normalizeAddonRecord(addon);
    var existingIndex = list.findIndex(function (item) { return sameAddon(item, record); });

    if (existingIndex > -1) {
      list.splice(existingIndex, 1);
    } else {
      list.push(record);
    }

    return saveState({ addons: list });
  }

  /* Remove todas as unidades de um adicional pelo código (ex.: tirar o
     adicional Hospedagem quando o cliente desiste da pousada). */
  function removeAddonByCode(code) {
    var current = getState();
    var list = Array.isArray(current.addons) ? current.addons.slice() : [];
    var target = lookupKey(code);
    var next = list.filter(function (item) { return canonicalKey(item) !== target; });
    if (next.length === list.length) return current;
    return saveState({ addons: next });
  }

  // Unidade extra de item incluso: soma uma unidade por clique e so remove por acao explicita.
  // Nao cria segundo carrinho: tudo permanece em bdc2027_sale_state.addons.
  function adjustAddonQuantity(addon, delta) {
    var step = Number(delta);
    if (!Number.isFinite(step) || step === 0 || isForbiddenAddon(addon)) return getState();
    /* Adicional por pessoa sem seletor (Hospedagem, Ônibus): somar =
       comprar para as pessoas do pedido; tirar = remover o adicional
       inteiro. Já incluso no pacote não se compra. */
    if (isPerPersonAddonKey(canonicalKey(addon))) {
      if (step < 0) return removeAddonByCode(canonicalKey(addon));
      var curAdj = getState();
      if (perPersonAddonIncluded(curAdj, canonicalKey(addon))) return curAdj;
      var listAdj = (Array.isArray(curAdj.addons) ? curAdj.addons : [])
        .filter(function (item) { return canonicalKey(item) !== canonicalKey(addon); });
      listAdj.push(normalizeAddonRecord(Object.assign({}, addon, { quantity: ticketCount(curAdj) })));
      return saveState({ addons: listAdj });
    }

    var current = getState();
    if (extraAlreadyOwned(current, addon)) return current;
    var list = Array.isArray(current.addons) ? current.addons.slice() : [];
    var incoming = normalizeAddonRecord(addon);
    var index = list.findIndex(function (item) { return sameAddon(item, incoming); });
    var existing = index > -1 ? list[index] : null;
    var nextQty = Number(existing ? (existing.quantity || 1) : 0) + step;
    if (isExtraPurchase(current) && nextQty > 1) nextQty = 1;

    if (nextQty <= 0) {
      if (index > -1) list.splice(index, 1);
      return saveState({ addons: list });
    }

    var record = normalizeAddonRecord(Object.assign({}, incoming, {
      quantity: nextQty,
      isExtra: true,
      includedInPackage: true
    }));
    if (index > -1) list[index] = record; else list.push(record);
    return saveState({ addons: list });
  }

  // Controle de quantidade do card: uma unidade por clique, sem alterar a regra de cobrança.
  // Acrescimos preservam a natureza do item (extra de pacote ou servico avulso);
  // reducoes preservam os dados da linha ja registrada e removem a linha ao zerar.
  function changeAddonUnits(addon, delta) {
    var step = Number(delta);
    if (!Number.isFinite(step) || step === 0 || isForbiddenAddon(addon)) return getState();
    /* Adicional por pessoa sem seletor (Hospedagem e Ônibus, Max,
       12/12/2026): não há quantidade livre. Delta positivo compra para
       as pessoas do pedido (quantidade = ingressos); delta negativo
       remove o adicional inteiro. Já incluso no pacote não se compra. */
    if (isPerPersonAddonKey(canonicalKey(addon))) {
      if (step < 0) return removeAddonByCode(canonicalKey(addon));
      var curHosp = getState();
      if (perPersonAddonIncluded(curHosp, canonicalKey(addon))) return curHosp;
      var listHosp = (Array.isArray(curHosp.addons) ? curHosp.addons : [])
        .filter(function (item) { return canonicalKey(item) !== canonicalKey(addon); });
      listHosp.push(normalizeAddonRecord(Object.assign({}, addon, { quantity: ticketCount(curHosp) })));
      return saveState({ addons: listHosp });
    }

    var current = getState();
    var list = Array.isArray(current.addons) ? current.addons.slice() : [];
    var incoming = normalizeAddonRecord(addon);
    var index = list.findIndex(function (item) { return sameAddon(item, incoming); });
    var existing = index > -1 ? list[index] : null;

    if (step < 0) {
      if (!existing) return current;
      var remaining = Number(existing.quantity || 1) + step;
      if (remaining <= 0) {
        list.splice(index, 1);
      } else {
        list[index] = normalizeAddonRecord(Object.assign({}, existing, { quantity: remaining }));
      }
      return saveState({ addons: list });
    }

    if (extraAlreadyOwned(current, addon)) return current;
    var record = normalizeAddonRecord(Object.assign({}, existing || incoming, {
      quantity: isExtraPurchase(current) ? 1
        : (existing ? Number(existing.quantity || 0) : 0) + step,
      isExtra: incoming.isExtra,
      includedInPackage: incoming.includedInPackage
    }));
    if (index > -1) list[index] = record; else list.push(record);
    return saveState({ addons: list });
  }

  function lookupKey(key) {
    var normalized = normalizeKey(key);
    return CANONICAL_BY_ALIAS[normalized] || normalized;
  }

  function getAddonQuantity(key) {
    if (lookupKey(key) === LODGING_ADDON_CODE) return lodgingAddonQty();
    if (lookupKey(key) === BUS_ADDON_KEY) return busAddonQty();
    var current = getState();
    var list = Array.isArray(current.addons) ? current.addons : [];
    var target = lookupKey(key);
    return list.reduce(function (sum, item) {
      return canonicalKey(item) === target ? sum + (Number(item.quantity || 1) || 0) : sum;
    }, 0);
  }

  function getAddonLine(key) {
    var current = getState();
    var list = Array.isArray(current.addons) ? current.addons : [];
    var target = lookupKey(key);
    var found = list.find(function (item) { return canonicalKey(item) === target; });
    if (!found) return null;
    var unit = Number(found.unitPrice != null ? found.unitPrice : found.price || 0);
    var qty = canonicalKey(found) === LODGING_ADDON_CODE ? lodgingAddonQty(current)
      : (canonicalKey(found) === BUS_ADDON_KEY ? busAddonQty(current) : Number(found.quantity || 1));
    var line = Number(found.lineTotal);
    if (!Number.isFinite(line)) line = unit * qty;
    return { quantity: qty, unitPrice: unit, lineTotal: line, isExtra: found.isExtra === true };
  }

  function isAddonSelected(key) {
    var current = getState();
    var list = Array.isArray(current.addons) ? current.addons : [];
    var target = lookupKey(key);
    return list.some(function (item) { return canonicalKey(item) === target; });
  }

  // ---------------------------------------------------------
  // 2. SUPABASE AUTH CLIENT
  // ---------------------------------------------------------
  var supabaseClient = null;
  function getAuthClient() {
    if (supabaseClient) return supabaseClient;
    if (typeof global.supabase !== 'undefined' && global.supabase.createClient) {
      var url = global.SUPABASE_URL || 'https://dsiyqphktrpjohzpixyx.supabase.co';
      var key = global.SUPABASE_ANON_KEY || 'sb_publishable_KoLJpHHpQj7aQA5HUw3Zzg_fR64b77F';
      supabaseClient = global.supabase.createClient(url, key, {
        auth: {
          persistSession: true,
          autoRefreshToken: true,
          detectSessionInUrl: true
        }
      });
    }
    return supabaseClient;
  }

  async function getCurrentSession() {
    var client = getAuthClient();
    if (!client) return null;
    try {
      var res = await client.auth.getSession();
      return res && res.data && res.data.session ? res.data.session : null;
    } catch (e) {
      return null;
    }
  }

  async function getCurrentUser() {
    var session = await getCurrentSession();
    return session ? session.user : null;
  }

  async function signInUser(email, password) {
    var client = getAuthClient();
    if (!client) throw new Error('Cliente Supabase indisponível.');
    var res = await client.auth.signInWithPassword({
      email: email,
      password: password
    });
    if (res.error) throw res.error;
    return res.data;
  }

  async function signUpUser(email, password, fullName, phone) {
    var client = getAuthClient();
    if (!client) throw new Error('Cliente Supabase indisponível.');
    var res = await client.auth.signUp({
      email: email,
      password: password,
      options: {
        data: {
          full_name: fullName,
          phone: phone,
          role: 'buyer'
        }
      }
    });
    if (res.error) throw res.error;
    return res.data;
  }

  // ---------------------------------------------------------
  // 2.5. VERIFICAÇÃO DE PERFIL DE CLIENTE (OS Identidade Compartilhada)
  // ---------------------------------------------------------
  async function checkCustomerProfileExists() {
    var client = getAuthClient();
    if (!client) return { exists: false, error: 'Cliente Supabase indisponível.' };
    try {
      var res = await client.rpc('bdc2027_customer_get_profile');
      if (res.error) {
        // 42501 = conta não é cliente ou conta excluída logicamente
        if (res.error.code === '42501') {
          return { exists: false, reason: res.error.message };
        }
        throw res.error;
      }
      return { exists: true, profile: res.data };
    } catch (err) {
      if (err && err.code === '42501') {
        return { exists: false, reason: err.message };
      }
      return { exists: false, error: err.message || 'Erro ao verificar perfil.' };
    }
  }

  async function createCustomerProfileForExistingUser(profileData) {
    var client = getAuthClient();
    if (!client) throw new Error('Cliente Supabase indisponível.');
    // RPC a ser implementada pelo backend (Kakaroto):
    // bdc2027_customer_create_profile_for_existing_user(p_full_name, p_phone, p_city, p_state, p_emergency_name, p_emergency_phone)
    var res = await client.rpc('bdc2027_customer_create_profile_for_existing_user', {
      p_full_name: profileData.fullName || null,
      p_phone: profileData.phone || null,
      p_city: profileData.city || null,
      p_state: profileData.state || null,
      p_emergency_name: profileData.emergencyName || null,
      p_emergency_phone: profileData.emergencyPhone || null
    });
    if (res.error) throw res.error;
    return res.data;
  }

  async function handleExistingAuthUserFlow(onSuccessCallback) {
    // Perfil de cliente nasce no cadastro (gatilho no banco, 14/12/2026).
    // Conta antiga sem perfil completa sozinha com nome/WhatsApp já
    // dados no cadastro — ninguém cadastra duas vezes.
    var check = await checkCustomerProfileExists();
    if (!check.exists) {
      var user = await getCurrentUser();
      var meta = (user && user.user_metadata) || {};
      var name = String(meta.full_name || '').trim();
      var phone = String(meta.phone || '').trim();
      if (name.length >= 2 && phone.replace(/\D/g, '').length >= 8) {
        try {
          await createCustomerProfileForExistingUser({ fullName: name, phone: phone });
          check = await checkCustomerProfileExists();
        } catch (e) { /* cai no modal pré-preenchido */ }
      }
    }
    if (check.exists) {
      if (typeof onSuccessCallback === 'function') onSuccessCallback();
      return;
    }
    showCreateCustomerProfileModal(onSuccessCallback, check.reason);
  }

  // ---------------------------------------------------------
  // 2.6. MODAL DE CRIAÇÃO DE PERFIL DE CLIENTE (OS Identidade Compartilhada)
  // ---------------------------------------------------------
  function showCreateCustomerProfileModal(onSuccessCallback, reason) {
    var existing = document.getElementById('create-customer-profile-modal');
    if (existing) existing.remove();

    var modal = document.createElement('div');
    modal.id = 'create-customer-profile-modal';
    modal.className = 'flow-modal-backdrop';
    modal.innerHTML =
      '<div class="flow-modal-card" role="dialog" aria-modal="true" aria-labelledby="create-profile-title">' +
        '<button type="button" class="flow-modal-close" id="btn-close-create-profile" aria-label="Fechar modal">✕</button>' +
        '<div class="flow-modal-header">' +
          '<span class="eyebrow">PERFIL DE COMPRADOR</span>' +
          '<h2 id="create-profile-title" class="flow-modal-title">Criar seu Perfil de Comprador</h2>' +
        '</div>' +

        '<div id="create-profile-alert" class="flow-alert" hidden></div>' +

        '<form id="form-create-customer-profile" class="flow-auth-form">' +
          '<div class="flow-field">' +
            '<label class="flow-label" for="cp-full-name">Nome completo *</label>' +
            '<input type="text" id="cp-full-name" class="flow-input" placeholder="Seu nome completo" required autocomplete="name">' +
          '</div>' +
          '<div class="flow-field">' +
            '<label class="flow-label" for="cp-phone">WhatsApp / Telefone *</label>' +
            '<input type="tel" id="cp-phone" class="flow-input" placeholder="(11) 99999-9999" required autocomplete="tel">' +
          '</div>' +
          '<div class="flow-field">' +
            '<label class="flow-label" for="cp-city">Cidade</label>' +
            '<input type="text" id="cp-city" class="flow-input" placeholder="Sua cidade" autocomplete="address-level2">' +
          '</div>' +
          '<div class="flow-field">' +
            '<label class="flow-label" for="cp-state">Estado (UF)</label>' +
            '<input type="text" id="cp-state" class="flow-input" placeholder="RJ" maxlength="2" style="text-transform:uppercase;" autocomplete="address-level1">' +
          '</div>' +
          '<div class="flow-field">' +
            '<label class="flow-label" for="cp-emergency-name">Nome do Contato de Emergência</label>' +
            '<input type="text" id="cp-emergency-name" class="flow-input" placeholder="Nome de um familiar ou amigo(a)" autocomplete="name">' +
          '</div>' +
          '<div class="flow-field">' +
            '<label class="flow-label" for="cp-emergency-phone">Telefone de Emergência</label>' +
            '<input type="tel" id="cp-emergency-phone" class="flow-input" placeholder="(11) 98888-7777" autocomplete="tel">' +
          '</div>' +
          '<button type="submit" class="btn btn-gold btn-block" id="btn-submit-create-profile" style="margin-top:1rem;">Criar Perfil de Comprador</button>' +
        '</form>' +

      '</div>';

    document.body.appendChild(modal);

    getCurrentUser().then(function (user) {
      var meta = (user && user.user_metadata) || {};
      var cpName = document.getElementById('cp-full-name');
      var cpPhone = document.getElementById('cp-phone');
      if (cpName && meta.full_name) cpName.value = String(meta.full_name).trim();
      if (cpPhone && meta.phone) cpPhone.value = String(meta.phone).trim();
    }).catch(function () {});

    var closeBtn = document.getElementById('btn-close-create-profile');
    closeBtn.onclick = function () { modal.remove(); };
    modal.onclick = function (e) { if (e.target === modal) modal.remove(); };

    var alertBox = document.getElementById('create-profile-alert');
    function showAlert(msg, isError) {
      alertBox.textContent = msg;
      alertBox.className = 'flow-alert ' + (isError ? 'flow-alert--error' : 'flow-alert--success');
      alertBox.hidden = false;
    }

    var form = document.getElementById('form-create-customer-profile');
    form.onsubmit = async function (e) {
      e.preventDefault();
      var btn = document.getElementById('btn-submit-create-profile');
      btn.disabled = true;
      btn.textContent = 'Criando perfil...';

      var profileData = {
        fullName: document.getElementById('cp-full-name').value.trim(),
        phone: document.getElementById('cp-phone').value.trim(),
        city: document.getElementById('cp-city').value.trim(),
        state: document.getElementById('cp-state').value.trim().toUpperCase(),
        emergencyName: document.getElementById('cp-emergency-name').value.trim(),
        emergencyPhone: document.getElementById('cp-emergency-phone').value.trim()
      };

      if (!profileData.fullName) {
        showAlert('Informe seu nome completo.', true);
        btn.disabled = false;
        btn.textContent = 'Criar Perfil de Comprador';
        return;
      }
      if (!profileData.phone) {
        showAlert('Informe seu WhatsApp/Telefone.', true);
        btn.disabled = false;
        btn.textContent = 'Criar Perfil de Comprador';
        return;
      }

      try {
        await createCustomerProfileForExistingUser(profileData);
        showAlert('✓ Perfil de comprador criado com sucesso!', false);
        setTimeout(function () {
          modal.remove();
          if (typeof onSuccessCallback === 'function') onSuccessCallback();
        }, 600);
      } catch (err) {
        // Se a RPC não existir ainda (backend não implementado), mostra erro amigável
        var msg = err.message || 'Erro ao criar perfil.';
        if (msg.indexOf('function') !== -1 && msg.indexOf('does not exist') !== -1) {
          msg = 'Funcionalidade em implantação: a criação de perfil para identidade existente requer atualização do backend. Entre em contato com a equipe técnica.';
        }
        showAlert('Erro ao criar perfil: ' + msg, true);
        btn.disabled = false;
        btn.textContent = 'Criar Perfil de Comprador';
      }
    };
  }

  async function signOutUser() {
    var client = getAuthClient();
    if (client) {
      await client.auth.signOut();
    }
  }

  // ---------------------------------------------------------
  // 3. MODAL DE AUTENTICAÇÃO (LOGIN & CADASTRO)
  // ---------------------------------------------------------
  function showAuthModal(onSuccessCallback) {
    var existing = document.getElementById('sale-auth-modal');
    if (existing) existing.remove();

    var modal = document.createElement('div');
    modal.id = 'sale-auth-modal';
    modal.className = 'flow-modal-backdrop';
    modal.innerHTML = 
      '<div class="flow-modal-card" role="dialog" aria-modal="true" aria-labelledby="flow-auth-title">' +
        '<button type="button" class="flow-modal-close" id="btn-close-auth-modal" aria-label="Fechar modal">✕</button>' +
        '<div class="flow-modal-header">' +
          '<span class="eyebrow">CONTA DO COMPRADOR</span>' +
          '<h2 id="flow-auth-title" class="flow-modal-title">Identifique-se para continuar</h2>' +
          '<p class="flow-modal-desc">Sua compra fica salva com segurança na sua conta para emissão dos vouchers oficiais.</p>' +
        '</div>' +

        '<div class="flow-auth-tabs" role="tablist">' +
          '<button type="button" class="flow-auth-tab is-active" id="tab-login" role="tab" aria-selected="true">Já tenho conta</button>' +
          '<button type="button" class="flow-auth-tab" id="tab-signup" role="tab" aria-selected="false">Criar nova conta</button>' +
        '</div>' +

        '<div id="auth-alert-box" class="flow-alert" hidden></div>' +

        '<!-- Formulário de Login -->' +
        '<form id="form-flow-login" class="flow-auth-form">' +
          '<div class="flow-field">' +
            '<label class="flow-label" for="login-email">E-mail</label>' +
            '<input type="email" id="login-email" class="flow-input" placeholder="seu@email.com" required autocomplete="username">' +
          '</div>' +
          '<div class="flow-field">' +
            '<label class="flow-label" for="login-password">Senha</label>' +
            '<input type="password" id="login-password" class="flow-input" placeholder="••••••••" required autocomplete="current-password">' +
          '</div>' +
          '<button type="submit" class="btn btn-gold btn-block" id="btn-submit-login" style="margin-top:1rem;">Entrar e continuar compra</button>' +
        '</form>' +

        '<!-- Formulário de Cadastro -->' +
        '<form id="form-flow-signup" class="flow-auth-form" hidden>' +
          '<div class="flow-field">' +
            '<label class="flow-label" for="signup-name">Nome completo</label>' +
            '<input type="text" id="signup-name" class="flow-input" placeholder="Seu nome" required autocomplete="name">' +
          '</div>' +
          '<div class="flow-field">' +
            '<label class="flow-label" for="signup-email">E-mail</label>' +
            '<input type="email" id="signup-email" class="flow-input" placeholder="seu@email.com" required autocomplete="email">' +
          '</div>' +
          '<div class="flow-field">' +
            '<label class="flow-label" for="signup-phone">WhatsApp / Telefone</label>' +
            '<input type="tel" id="signup-phone" class="flow-input" placeholder="(11) 99999-9999" required autocomplete="tel">' +
          '</div>' +
          '<div class="flow-field">' +
            '<label class="flow-label" for="signup-password">Senha de acesso (mínimo 6 caracteres)</label>' +
            '<input type="password" id="signup-password" class="flow-input" placeholder="••••••••" required minlength="6" autocomplete="new-password">' +
          '</div>' +
          '<button type="submit" class="btn btn-gold btn-block" id="btn-submit-signup" style="margin-top:1rem;">Cadastrar e continuar compra</button>' +
        '</form>' +

        '<div class="flow-modal-footer">' +
          '<p class="flow-security-note">🔒 Seus dados e sua compra são protegidos com criptografia e conexão oficial Supabase.</p>' +
        '</div>' +
      '</div>';

    document.body.appendChild(modal);

    var closeBtn = document.getElementById('btn-close-auth-modal');
    closeBtn.onclick = function () { modal.remove(); };
    modal.onclick = function (e) { if (e.target === modal) modal.remove(); };

    var tabLogin = document.getElementById('tab-login');
    var tabSignup = document.getElementById('tab-signup');
    var formLogin = document.getElementById('form-flow-login');
    var formSignup = document.getElementById('form-flow-signup');
    var alertBox = document.getElementById('auth-alert-box');

    function showAlert(msg, isError) {
      alertBox.textContent = msg;
      alertBox.className = 'flow-alert ' + (isError ? 'flow-alert--error' : 'flow-alert--success');
      alertBox.hidden = false;
    }

    tabLogin.onclick = function () {
      tabLogin.classList.add('is-active');
      tabLogin.setAttribute('aria-selected', 'true');
      tabSignup.classList.remove('is-active');
      tabSignup.setAttribute('aria-selected', 'false');
      formLogin.hidden = false;
      formSignup.hidden = true;
      alertBox.hidden = true;
    };

    tabSignup.onclick = function () {
      tabSignup.classList.add('is-active');
      tabSignup.setAttribute('aria-selected', 'true');
      tabLogin.classList.remove('is-active');
      tabLogin.setAttribute('aria-selected', 'false');
      formLogin.hidden = true;
      formSignup.hidden = false;
      alertBox.hidden = true;
    };

    formLogin.onsubmit = async function (e) {
      e.preventDefault();
      var btn = document.getElementById('btn-submit-login');
      btn.disabled = true;
      btn.textContent = 'Autenticando...';
      var email = document.getElementById('login-email').value.trim();
      var pass = document.getElementById('login-password').value;

      try {
        await signInUser(email, pass);
        showAlert('✓ Login realizado com sucesso!', false);
        setTimeout(function () {
          modal.remove();
          // OS Identidade Compartilhada: após login, verifica se tem perfil de cliente
          handleExistingAuthUserFlow(onSuccessCallback);
        }, 600);
      } catch (err) {
        showAlert('Erro ao entrar: ' + (err.message || 'Verifique e-mail e senha.'), true);
        btn.disabled = false;
        btn.textContent = 'Entrar e continuar compra';
      }
    };

    formSignup.onsubmit = async function (e) {
      e.preventDefault();
      var btn = document.getElementById('btn-submit-signup');
      btn.disabled = true;
      btn.textContent = 'Criando conta...';
      var name = document.getElementById('signup-name').value.trim();
      var email = document.getElementById('signup-email').value.trim();
      var phone = document.getElementById('signup-phone').value.trim();
      var pass = document.getElementById('signup-password').value;
      try {
        var signUpData = await signUpUser(email, pass, name, phone);
        var createdUser = signUpData && signUpData.user;
        if (createdUser && Array.isArray(createdUser.identities) && createdUser.identities.length === 0) {
          showAlert('Este e-mail já está cadastrado. Use a aba "Já tenho conta" ou recupere sua senha para entrar.', true);
          btn.disabled = false;
          btn.textContent = 'Cadastrar e continuar compra';
          return;
        }
        if (signUpData && signUpData.session) {
          showAlert('✓ Conta criada com sucesso! Você já está conectado.', false);
          setTimeout(function () {
            modal.remove();
            if (typeof onSuccessCallback === 'function') onSuccessCallback();
          }, 600);
        } else {
          showAlert('✓ Conta criada! Confirme pelo e-mail que enviamos para ' + email + ' e depois entre para continuar a compra.', false);
          btn.disabled = false;
          btn.textContent = 'Cadastrar e continuar compra';
        }
      } catch (err) {
        var msg = (err && err.message) || 'Tente novamente.';
        if (/already registered|already exists/i.test(msg)) {
          msg = 'Este e-mail já está cadastrado. Use a aba "Já tenho conta" ou recupere sua senha para entrar.';
        }
        showAlert('Erro ao cadastrar: ' + msg, true);
        btn.disabled = false;
        btn.textContent = 'Cadastrar e continuar compra';
      }
    };
  }

  // ---------------------------------------------------------
  // 4. STEPPER E HEADER COMPARTILHADO DO FLUXO
  // ---------------------------------------------------------
  /* Navega para um destino do fluxo via soft-nav quando disponível
     (preserva o áudio do checkout e o histórico nativo). */
  function navigateToBackUrl(url) {
    if (!url) return;
    if (global.BC_SOFT_NAV && typeof global.BC_SOFT_NAV.navigate === 'function') {
      global.BC_SOFT_NAV.navigate(url);
    } else {
      global.location.href = url;
    }
  }

  /* ---------------------------------------------------------
     MODAL DE CONFIRMAÇÃO DO VOLTAR DESTRUTIVO (09/12/2026)
     Só o Voltar da hospedagem zera a venda. "Sim" libera a trava
     do quarto e apaga o estado inteiro; "Não" / X / fundo / Esc
     só fecha o modal, sem tocar no estado nem navegar. Mesmo
     padrão visual do modal de autenticação (.flow-modal-backdrop /
     .flow-modal-card) e mesmo fechamento do modal de ingressos.
     --------------------------------------------------------- */
  var resetConfirmEscHandler = null;
  function showResetConfirmModal(onConfirm) {
    var existing = document.getElementById('sale-reset-confirm-modal');
    if (existing) existing.remove();
    if (resetConfirmEscHandler) {
      document.removeEventListener('keydown', resetConfirmEscHandler);
      resetConfirmEscHandler = null;
    }

    var modal = document.createElement('div');
    modal.id = 'sale-reset-confirm-modal';
    modal.className = 'flow-modal-backdrop';
    modal.innerHTML =
      '<div class="flow-modal-card" role="dialog" aria-modal="true" aria-labelledby="reset-confirm-title">' +
        '<button type="button" class="flow-modal-close" id="btn-close-reset-confirm-modal" aria-label="Fechar">✕</button>' +
        '<h2 id="reset-confirm-title" class="flow-modal-title">Tem certeza que quer voltar?</h2>' +
        '<p class="flow-modal-desc">Se voltar, vai zerar tudo que foi escolhido.</p>' +
        '<div style="display:flex;gap:0.75rem;flex-wrap:wrap;">' +
          '<button type="button" class="btn btn-gold" id="btn-reset-confirm-yes" style="flex:1;">Sim</button>' +
          '<button type="button" class="btn btn-outline" id="btn-reset-confirm-no" style="flex:1;">Não</button>' +
        '</div>' +
      '</div>';

    document.body.appendChild(modal);

    function close() {
      if (resetConfirmEscHandler) {
        document.removeEventListener('keydown', resetConfirmEscHandler);
        resetConfirmEscHandler = null;
      }
      if (modal.parentNode) modal.parentNode.removeChild(modal);
    }
    function onKey(e) { if (e && e.key === 'Escape') close(); }
    resetConfirmEscHandler = onKey;
    document.addEventListener('keydown', onKey);
    modal.addEventListener('click', function (e) { if (e.target === modal) close(); });

    var closeBtn = modal.querySelector('#btn-close-reset-confirm-modal');
    if (closeBtn) closeBtn.addEventListener('click', close);
    var noBtn = modal.querySelector('#btn-reset-confirm-no');
    if (noBtn) noBtn.addEventListener('click', close);
    var yesBtn = modal.querySelector('#btn-reset-confirm-yes');
    if (yesBtn) yesBtn.addEventListener('click', function () {
      close();
      if (typeof onConfirm === 'function') onConfirm();
    });
  }

  /* Voltar destrutivo da hospedagem (09/12/2026): abre o modal; só o
     "Sim" zera a venda (clearState apaga pacote, ingressos, hospedagem,
     adicionais e participantes — e a trava do quarto de 15 min FICA no
     servidor, como a poltrona de ônibus: recomeçar do zero não libera o
     quarto) e volta para o index — o Home.render chama clearState() de
     novo, idempotente e inofensivo. */
  function confirmResetAndGoHome() {
    showResetConfirmModal(function () {
      clearState();
      navigateToBackUrl('./index.html#formatos');
    });
  }

  /* Chip do usuário logado no fluxo (10/12/2026): igual à Minha Conta —
     foto (ou iniciais quando não há foto) + apelido ou primeiro nome do
     cadastro, nunca o início do e-mail; sair é um ícone, não a palavra
     "Sair"; sem moldura em pílula. O perfil vem do mesmo RPC da Minha
     Conta (bdc2027_customer_get_profile). */
  function escHtml(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function flowUserInitials(name) {
    var clean = String(name || '').trim().replace(/\s+/g, ' ');
    if (!clean) return '?';
    var parts = clean.split(' ').filter(function (p) { return p.length > 0; });
    if (!parts.length) return '?';
    var first = parts[0].charAt(0);
    var second = parts.length > 1 ? parts[parts.length - 1].charAt(0) : '';
    return (first + second).toUpperCase();
  }

  var flowUserProfilePromise = null;
  function loadFlowUserProfile() {
    if (flowUserProfilePromise) return flowUserProfilePromise;
    var client = getAuthClient();
    if (!client || typeof client.rpc !== 'function') {
      flowUserProfilePromise = Promise.resolve(null);
      return flowUserProfilePromise;
    }
    flowUserProfilePromise = client.rpc('bdc2027_customer_get_profile').then(function (res) {
      if (res.error || !res.data || !res.data.success) return null;
      var prof = res.data;
      if (prof.avatar_url) return prof;
      if (prof.avatar_path && client.storage) {
        return client.storage.from('customer-avatars').createSignedUrl(String(prof.avatar_path), 3600).then(function (signed) {
          if (signed && !signed.error && signed.data && signed.data.signedUrl) prof.avatar_url = signed.data.signedUrl;
          return prof;
        }).catch(function () { return prof; });
      }
      return prof;
    }).catch(function () { return null; });
    return flowUserProfilePromise;
  }

  function flowUserChipHtml(email, displayName, fullName, avatarUrl) {
    var avatarHtml = avatarUrl
      ? '<img class="flow-user-avatar flow-user-avatar-img" src="' + escHtml(avatarUrl) + '" alt="Foto do perfil">'
      : '<span class="flow-user-avatar" aria-hidden="true">' + escHtml(flowUserInitials(fullName)) + '</span>';
    return (
      '<div class="flow-user-chip" title="' + escHtml(email) + '">' +
        avatarHtml +
        '<span class="flow-user-name">' + escHtml(displayName) + '</span>' +
        '<button type="button" id="btn-flow-signout" class="flow-user-logout-icon" title="Sair da conta" aria-label="Sair da conta">' +
          '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"></path><polyline points="16 17 21 12 16 7"></polyline><line x1="21" y1="12" x2="9" y2="12"></line></svg>' +
        '</button>' +
      '</div>'
    );
  }

  function bindFlowSignout() {
    var logoutBtn = document.getElementById('btn-flow-signout');
    if (logoutBtn) {
      logoutBtn.onclick = async function () {
        await signOutUser();
        location.reload();
      };
    }
  }

  /* Preenche o bloco do usuário no topo do drawer global (mobile): foto +
     nome, com o traço fino do cabeçalho do drawer separando do menu. O
     drawer é injetado pelo nav-global.js depois deste arquivo, então tenta
     de novo por até ~2s quando ele ainda não existe. */
  function fillFlowDrawerUser(displayName, avatarUrl, fullName) {
    var tries = 0;
    (function attempt() {
      var drawerUser = document.getElementById('drawer-user');
      if (!drawerUser) {
        tries += 1;
        if (tries < 10) setTimeout(attempt, 200);
        return;
      }
      var avatarEl = document.getElementById('drawer-user-avatar');
      var nameEl = document.getElementById('drawer-user-name');
      if (avatarEl) {
        if (avatarUrl) {
          avatarEl.innerHTML = '<img src="' + escHtml(avatarUrl) + '" alt="Foto do perfil" style="width:100%;height:100%;object-fit:cover;border-radius:50%;">';
        } else {
          avatarEl.textContent = flowUserInitials(fullName);
        }
      }
      if (nameEl) nameEl.textContent = displayName;
      drawerUser.hidden = false;
      var brand = drawerUser.parentElement ? drawerUser.parentElement.querySelector('.drawer-brand') : null;
      if (brand) brand.style.display = 'none';
    })();
  }

  /* Carrega o perfil uma vez por página e preenche o drawer global; o chip
     do cabeçalho do fluxo usa a mesma promessa dentro de renderFlowHeader.
     Roda no carregamento deste arquivo (vale para a home, que não tem o
     cabeçalho do fluxo mas tem o drawer global no mobile). */
  function initFlowUser() {
    getCurrentUser().then(function (user) {
      if (!user) return;
      var emailPrefix = (user.email || 'Comprador').split('@')[0];
      loadFlowUserProfile().then(function (prof) {
        var displayName = (prof && prof.display_name) || emailPrefix;
        var fullName = (prof && (prof.full_name || prof.display_name)) || emailPrefix;
        var avatarUrl = (prof && prof.avatar_url) || null;
        fillFlowDrawerUser(displayName, avatarUrl, fullName);
      });
    }).catch(function () {});
  }
  initFlowUser();

  function renderFlowHeader(containerId, activeStep, backUrl, options) {
    var opts = options || {};
    var c = document.getElementById(containerId);
    if (!c) return;

    var state = getState();
    var pkgName = state.packageName || 'Pacote';

    var steps = [
      { id: 'pacote', num: '1', title: 'Pacote' },
      { id: 'hospedagem', num: '2', title: 'Hospedagem' },
      { id: 'adicionais', num: '3', title: 'Adicionais' },
      { id: 'resumo', num: '4', title: 'Identificação & Resumo' }
    ];

    var stepIdx = steps.findIndex(function (s) { return s.id === activeStep; });
    if (stepIdx === -1) stepIdx = 0;

    var stepperHtml = steps.map(function (s, i) {
      var isDone = i < stepIdx;
      var isCurrent = i === stepIdx;
      var cls = isCurrent ? 'is-active' : (isDone ? 'is-done' : '');
      return (
        '<div class="flow-step ' + cls + '">' +
          '<span class="flow-step-num">' + (isDone ? '✓' : s.num) + '</span>' +
          '<span class="flow-step-title">' + s.title + '</span>' +
        '</div>'
      );
    }).join('<div class="flow-step-line" aria-hidden="true"></div>');

    c.innerHTML =
      '<header class="flow-header">' +
        '<div class="container flow-header-inner">' +
          '<div class="flow-header-top">' +
            '<div class="flow-header-left">' +
              (backUrl ? '<a href="' + backUrl + '" class="flow-back-btn flow-back-history" aria-label="Voltar"><span class="flow-back-arrow">←</span><span class="flow-back-text"> Voltar</span></a>' : '') +
            '</div>' +
            '<nav class="flow-stepper-wrap" aria-label="Etapas do checkout">' +
              stepperHtml +
            '</nav>' +
            '<div class="flow-header-right">' +
              '<div id="flow-user-badge-wrap"></div>' +
            '</div>' +
          '</div>' +
        '</div>' +
      '</header>';

    if (global.BC_CHECKOUT_AUDIO && typeof global.BC_CHECKOUT_AUDIO.pauseCheckout === 'function') {
      global.BC_CHECKOUT_AUDIO.pauseCheckout(true);
    }

    /* Voltar determinístico (09/12/2026): o destino é o backUrl explícito
       da página (resumo → adicionais, adicionais → hospedagem), nunca
       "uma entrada atrás no histórico" — que na 1ª passagem Essencial/Monte
       caía no index e zerava a venda sem aviso. O estado vive no
       sessionStorage e sobrevive à navegação; nada é apagado aqui. Só a
       hospedagem (options.confirmReset) pede confirmação antes de zerar. */
    var backBtn = c.querySelector('.flow-back-history');
    if (backBtn) {
      backBtn.addEventListener('click', function (e) {
        e.preventDefault();
        if (opts.confirmReset) {
          confirmResetAndGoHome();
          return;
        }
        navigateToBackUrl(backUrl);
      });
    }

    // Chip do usuário logado (10/12/2026): foto + apelido/primeiro nome,
    // sair como ícone, sem pílula — ver helpers acima de renderFlowHeader.
    getCurrentUser().then(function (user) {
      var wrap = document.getElementById('flow-user-badge-wrap');
      if (!wrap) return;
      if (!user) { wrap.innerHTML = ''; return; }
      var email = user.email || 'Comprador';
      var emailPrefix = email.split('@')[0];
      loadFlowUserProfile().then(function (prof) {
        var displayName = (prof && prof.display_name) || emailPrefix;
        var fullName = (prof && (prof.full_name || prof.display_name)) || emailPrefix;
        var avatarUrl = (prof && prof.avatar_url) || null;
        wrap.innerHTML = flowUserChipHtml(email, displayName, fullName, avatarUrl);
        bindFlowSignout();
        fillFlowDrawerUser(displayName, avatarUrl, fullName);
      });
    }).catch(function () {
      var wrap = document.getElementById('flow-user-badge-wrap');
      if (wrap) wrap.innerHTML = '';
    });
  }

  // Intercepta cliques em botões de escolha de pacote para registrar o estado imediatamente
  if (typeof document !== 'undefined') {
    document.addEventListener('click', function (e) {
      var target = e.target && e.target.closest ? e.target.closest('a[href*="pacote="]') : null;
      if (target) {
        var href = target.getAttribute('href') || '';
        var match = href.match(/pacote=([^&#]+)/);
        if (match && match[1]) {
          var code = decodeURIComponent(match[1]);
          /* Voltar/avançar não recalcula o pacote: só registra quando o
             pacote muda; o preço base já salvo é a fonte da verdade. */
          var cur = getState();
          if (!cur.packageCode || cur.packageCode !== code || isExtraPurchase(cur)) setPackage(code);
        }
      }
    });
  }

  // Exportação Global
  global.BC_SALE_STATE = {
    getState: getState,
    saveState: saveState,
    clearState: clearState,
    sanitizeAddonState: sanitizeAddonState,
    calculateTotal: calculateTotal,
    lodgingExtra: lodgingExtraCharge,
    lodgingCoveredPersons: lodgingCoveredPersons,
    lodgingCreditPersons: lodgingCreditPersons,
    lodgingAddonQty: lodgingAddonQty,
    busAddonQty: busAddonQty,
    hasBusRight: hasBusRight,
    ticketCount: ticketCount,
    packageIncludesLodging: packageIncludesLodging,
    packageIncludesBus: packageIncludesBus,
    removeAddonByCode: removeAddonByCode,
    setPackage: setPackage,
    isExtraPurchase: isExtraPurchase,
    extraAlreadyOwned: extraAlreadyOwned,
    startExtraPurchase: startExtraPurchase,
    setLodging: setLodging,
    removeLodging: removeLodging,
    releaseRoomSelectionLock: releaseRoomSelectionLock,
    releaseRoomSelectionById: releaseRoomSelectionById,
    getRoomSelectionLock: getRoomSelectionLock,
    extendRoomSelectionLock: extendRoomSelectionLock,
    toggleAddon: toggleAddon,
    adjustAddonQuantity: adjustAddonQuantity,
    changeAddonUnits: changeAddonUnits,
    getAddonQuantity: getAddonQuantity,
    getAddonLine: getAddonLine,
    isAddonSelected: isAddonSelected,
    getAuthClient: getAuthClient,
    getCurrentSession: getCurrentSession,
    getCurrentUser: getCurrentUser,
    signInUser: signInUser,
    signUpUser: signUpUser,
    signOutUser: signOutUser,
    showAuthModal: showAuthModal,
    renderFlowHeader: renderFlowHeader,
    showResetConfirmModal: showResetConfirmModal,
    confirmResetAndGoHome: confirmResetAndGoHome,
    checkCustomerProfileExists: checkCustomerProfileExists,
    createCustomerProfileForExistingUser: createCustomerProfileForExistingUser,
    handleExistingAuthUserFlow: handleExistingAuthUserFlow,
    showCreateCustomerProfileModal: showCreateCustomerProfileModal
  };

})(typeof window !== 'undefined' ? window : this);
