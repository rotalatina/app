/* ============================================================
   INFINITEPAY — ADAPTADOR DA ÚLTIMA ETAPA DO CHECKOUT
   Bachatas do Caribe 2027 — OS 84701
   ------------------------------------------------------------
   Escopo: somente resumo.html (etapa 4 de 4). Nenhuma chave,
   token, valor ou segredo fica neste arquivo. Desde a OS 84719 as
   modalidades vêm das RPCs oficiais; o backend recalcula os valores.

   IMPORTANTE: ENABLED começa como false. Enquanto as Edge Functions
   do contrato não existirem e a calculadora OS 84695 não for
   homologada, o Prosseguir NÃO abre o modal nem cobra nada: só mostra
   a mensagem provisória na página (correção de Max, 11/12/2026 — o
   modal "Reserva Pronta para Pagamento!" afirmava um pedido registrado
   que não existia). Não há cobrança real neste estado.

   FLUXO PÓS-PAGAMENTO (Decisões 67–78, 10–11/12/2026): NADA é
   registrado antes do gateway confirmar o pagamento — pedido, reserva,
   participantes, preferências e parcelas só nascem depois da
   confirmação, pela Edge Function (service role) via
   bdc2027_confirm_order_from_payment. O resumo só mostra a prévia do
   plano (bdc2027_preview_payment_plan_for_cart, sem pedido) e o
   Prosseguir só cria a cobrança (Edge Function ?action=charge com NSU
   + payload + plano) e redireciona para o gateway. O retorno do
   gateway vai para a Minha Conta (Decisão 75), não para o resumo.

   PARA VIRAR ENABLED = true AINDA FALTA (fora deste arquivo):
   1) Edge Function app_bdc2027_infinitepay publicada no Supabase com
      ?action=charge e ?action=status, seguindo o contrato do desenho;
   2) handle do InfinitePay configurado no servidor (settings
      infinitepay_handle) + Checkout Integrado habilitado no app
      InfinitePay;
   3) fluxo publicado na Hostinger (a redirect_url da Minha Conta
      precisa existir no ar);
   4) prova ponta a ponta com pagamento real (Pix e cartão).
   Só depois disso o gateway pode ser ligado. NÃO ligar antes.
   LIBERADO PARA TESTE em 11/12/2026 por decisão expressa de Max
   (a prova ponta a ponta): itens 1 e 2 prontos; item 3 (Hostinger)
   pendente — o retorno vai dar 404, mas pedido/voucher nascem no
   banco pelo webhook e a Minha Conta local mostra o voucher.
   ============================================================ */
(function (global, doc) {
  'use strict';

  var ENABLED = true; // liberado para teste por decisão de Max em 11/12/2026 (prova ponta a ponta)
  var IN_FLIGHT = false;
  /* Tempo mínimo da transição antes de sair para a InfinitePay
     (Max, 14/12/2026): a pessoa precisa ler que a próxima tela,
     preta, é da InfinitePay — mesmo se o link voltar instantâneo. */
  var TRANSITION_MIN_MS = 3500;
  var transitionOpenedAt = 0;
  var UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

  /* Decisão 68: UMA função só, com o nome certo —
     app_bdc2027_infinitepay (grafia certa do InfinitePay), com
     ?action=charge e ?action=status. Os slugs antigos
     app_bdc2027_infinitepay_create_charge / _get_status não existem. */
  var FUNCTIONS = {
    charge: 'app_bdc2027_infinitepay',
    getStatus: 'app_bdc2027_infinitepay'
  };

  /* O hold pré-pagamento não existe mais no fluxo pós-pagamento: não há
     pedido nem hold antes do pagamento. A única trava pré-pagamento é a
     trava de seleção de quarto (10 min), que viaja na cobrança e é
     adotada na confirmação. As constantes abaixo ficam só como
     referência histórica — nenhuma chamada a elas é feita. */
  var HOLD_FUNCTIONS = {
    start: 'bdc2027_start_lodging_hold',
    get: 'bdc2027_get_lodging_hold'
  };

  /* OS 84719: contratos de plano de pagamento já aplicados no backend.
     Todo valor comercial vem destas RPCs; o navegador apenas formata.
     A prévia agora é SEM pedido (Decisão 74):
     bdc2027_preview_payment_plan_for_cart(p_payload, p_method,
     p_installments) — a variante antiga (bdc2027_preview_payment_plan)
     exigia p_order_id e só funcionava depois de criar o pedido. */
  var PLAN_FUNCTIONS = {
    preview: 'bdc2027_preview_payment_plan_for_cart'
  };
  var CHARGE_FUNCTION = 'app_bdc2027_infinitepay';

  /* ORDER_STORAGE_KEY: NÃO guarda mais orderId ANTES do pagamento (não
     há pedido). Depois da confirmação, o pedido confirmado pode ser
     guardado aqui (ver startCheckout). O NSU é a chave de idempotência
     da cobrança (Decisão 73) e vive em NSU_STORAGE_KEY. */
  var ORDER_STORAGE_KEY = 'bdc2027_checkout_order';
  var NSU_STORAGE_KEY = 'bdc2027_checkout_nsu';
  var HOLD_STORAGE_KEY = 'bdc2027_lodging_hold';
  var PLAN_STORAGE_KEY = 'bdc2027_checkout_plan';
  var PROVISIONAL_MESSAGE = 'Pagamento online temporariamente indisponível. Estamos finalizando a liberação.';
  var HOLD = { busy: false, timer: null, seconds: 0, expiresAt: null, orderId: null, lastState: null };
  var STATUS_LABEL = {
    awaiting_payment: 'Aguardando confirmação do pagamento. Você também pode consultar em Minha Conta.',
    paid: 'Pagamento confirmado. Seus vouchers serão emitidos em Minha Conta.',
    payment_failed: 'O pagamento não foi autorizado. Você pode tentar novamente.',
    canceled: 'Esta cobrança foi cancelada.',
    expired: 'Esta cobrança expirou.',
    error: 'Não foi possível consultar o status agora. Tente novamente em instantes.'
  };

  function client() {
    return global.BC_SALE_STATE && typeof global.BC_SALE_STATE.getAuthClient === 'function'
      ? global.BC_SALE_STATE.getAuthClient()
      : null;
  }

  function profileToSharing(profile) {
    var p = String(profile || '').toLowerCase();
    if (p === 'feminino') return 'female';
    if (p === 'masculino') return 'male';
    return 'mixed';
  }

  /* Payload da RPC de registro definitivo. O backend ignora preços vindos
     do navegador: ele recalcula tudo a partir do catálogo oficial. */
  function buildOrderPayload(state, user) {
    var st = state || {};
    var plan = currentPlan();
    var meta = (user && user.user_metadata) || {};
    var buyer = {
      full_name: String(meta.full_name || (user && user.email) || '').trim(),
      email: String((user && user.email) || '').trim(),
      phone: String(meta.phone || '').trim(),
      cpf: String(meta.cpf || '').trim(),
      city: String(meta.city || '').trim(),
      state: String(meta.state || '').trim()
    };

    /* OS 84703: o carrinho guarda uma linha por adicional com a quantidade
       escolhida. Somente code e quantity cruzam a fronteira; nenhum preço do
       navegador é enviado ao registro do pedido. */
    /* Quantidade de ingressos (escolhida no resumo) e ficha simples dos
       demais participantes. Só nome, celular e e-mail cruzam a fronteira;
       nenhum preço do navegador é enviado — o backend recalcula tudo. */
    var ticketCount = 1;
    if (global.BC_SALE_STATE && typeof global.BC_SALE_STATE.ticketCount === 'function') {
      ticketCount = global.BC_SALE_STATE.ticketCount(st);
    }
    var isExtra = !!(global.BC_SALE_STATE && typeof global.BC_SALE_STATE.isExtraPurchase === 'function' &&
      global.BC_SALE_STATE.isExtraPurchase(st));
    if (isExtra) ticketCount = 1;
    var pkgIncludesLodgingPayload = (st.packageCode === 'experience' || st.packageCode === 'confort');
    if (global.BC_SALE_STATE && typeof global.BC_SALE_STATE.packageIncludesLodging === 'function') {
      try { pkgIncludesLodgingPayload = global.BC_SALE_STATE.packageIncludesLodging(st.packageCode); } catch (e) {}
    }
    var pkgIncludesBusPayload = (st.packageCode === 'experience' || st.packageCode === 'confort' || st.packageCode === 'essencial');
    if (global.BC_SALE_STATE && typeof global.BC_SALE_STATE.packageIncludesBus === 'function') {
      try { pkgIncludesBusPayload = global.BC_SALE_STATE.packageIncludesBus(st.packageCode); } catch (e) {}
    }

    var addons = [];
    var hasLodgingAddon = false;
    var hasBusAddon = false;
    (Array.isArray(st.addons) ? st.addons : []).forEach(function (item) {
      var code = String((item && (item.code || item.key)) || '').trim();
      if (!code) return;
      /* Adicional Hospedagem sem seletor (Max, 12/12/2026): comprado =
         para as pessoas do pedido. A quantidade que cruza a fronteira é
         sempre a dos ingressos; pacote com hospedagem inclusa não leva
         o adicional. */
      if (code.toLowerCase() === 'hospedagem') {
        if (pkgIncludesLodgingPayload || hasLodgingAddon) return;
        hasLodgingAddon = true;
        addons.push({ code: code, quantity: ticketCount });
        return;
      }
      /* Adicional Ônibus sem seletor (Max, 12/12/2026, opção 1): mesma
         regra — para as pessoas do pedido; pacote com ônibus incluso
         não leva o adicional. */
      if (code.toLowerCase() === 'transporte-rodoviario' || code.toLowerCase() === 'onibus') {
        if (pkgIncludesBusPayload || hasBusAddon) return;
        hasBusAddon = true;
        addons.push({ code: 'transporte-rodoviario', quantity: ticketCount });
        return;
      }
      var qty = Number(item.quantity);
      addons.push({ code: code, quantity: Number.isFinite(qty) ? qty : 1 });
    });
    /* Direito ao ônibus: incluso no pacote ou adicional comprado. Quem
       tem direito leva o embarque (SP/RJ) de cada pessoa no payload —
       comprador em buyer.bus_boarding, nomeados na própria ficha. Sem
       direito, nenhuma resposta viaja. */
    var hasBusRightPayload = isExtra ? hasBusAddon : (pkgIncludesBusPayload || hasBusAddon);
    var busBoardingOf = function (value) {
      var v = String(value == null ? '' : value).trim().toUpperCase();
      return (v === 'SP' || v === 'RJ') ? v : null;
    };
    if (hasBusRightPayload && busBoardingOf(st.buyerBusBoarding)) {
      buyer.bus_boarding = busBoardingOf(st.buyerBusBoarding);
    }
    var otherParticipants = [];
    (isExtra ? [] : (Array.isArray(st.participants) ? st.participants : [])).forEach(function (p) {
      var name = String((p && p.full_name) || '').trim();
      if (!name) return;
      var entry = {
        full_name: name,
        email: String((p && p.email) || '').trim(),
        phone: String((p && p.phone) || '').trim()
      };
      if (hasBusRightPayload && busBoardingOf(p && p.bus_boarding)) {
        entry.bus_boarding = busBoardingOf(p.bus_boarding);
      }
      otherParticipants.push(entry);
    });

    var lodging = null;
    /* lodging_addon_qty acompanha o adicional comprado, com ou sem
       pousada escolhida: adicional + código do quarto (sem pousada)
       continua levando a quantidade das pessoas do pedido — antes ela
       ia 0 e o quote recusava a divergência com a lista de adicionais. */
    var lodgingAddonQty = hasLodgingAddon ? ticketCount : 0;
    if (st.lodging && st.lodging.innId) {
      var lod = st.lodging;
      var pref = lod.profile ? [{
        participant_index: 1,
        /* share_preference e desired_sharing_mode têm domínios diferentes
           no banco: o primeiro aceita só 'sharing'|'private'|'couple'|
           'friends_family'|'any'; o segundo, 'female'|'male'|'mixed'.
           No coletivo o cliente compartilha o quarto, então o primeiro
           é sempre 'sharing' e o segundo leva o perfil escolhido. */
        share_preference: 'sharing',
        desired_sharing_mode: profileToSharing(lod.profile)
      }] : [];
      var occupancy = Math.max(1, Number(lod.occupancy != null ? lod.occupancy : lod.guestsCount) || 1);
      /* No coletivo, uma vaga por pessoa do pedido (vagas = ingressos,
         todos nomeados). No privativo, o quarto é inteiro e a ocupação
         continua sendo a capacidade. */
      var bookingMode = lod.bookingMode || (lod.mode === 'privativo' ? 'private' : 'shared');
      var lodgingPeople = ticketCount;
      if (global.BC_SALE_STATE) {
        if (typeof global.BC_SALE_STATE.lodgingCoveredPersons === 'function') {
          try { lodgingPeople = global.BC_SALE_STATE.lodgingCoveredPersons(st); } catch (e) {}
        }
      }
      if (bookingMode === 'shared') {
        occupancy = lodgingPeople;
      }
      /* O identificador canônico da escolha é public_lodging.id (= inscrição
         aprovada), gravado por hospedagem.js em innId/publicLodgingId.
         No privativo, room_id é o quarto escolhido pelo nome (id do catálogo):
         sem ele o backend recusa o pedido quando dois quartos servem para a
         mesma ocupação. expected_sale_total confere o valor da tela com a
         tarifa homologada — se divergir, o pedido é recusado em vez de
         cobrar um valor diferente do que o cliente viu. */
      lodging = {
        inn_id: String(lod.publicLodgingId || lod.innId),
        booking_mode: bookingMode,
        occupancy: occupancy,
        seats: bookingMode === 'shared' ? occupancy : Math.max(1, Number(lod.guestsCount || occupancy) || 1),
        sharing_mode: profileToSharing(lod.profile),
        preferences: pref
      };
      if (lod.roomId) {
        lodging.room_id = String(lod.roomId);
        if (Number(lod.price) > 0) lodging.expected_sale_total = Number(lod.price);
      }
      /* Unidade física escolhida na pousada (08/12/2026): o backend valida
         que pertence ao quarto; sem unit_id o pedido continua funcionando
         (atribuição posterior pelo Admin). */
      if (lod.unitId) {
        lodging.unit_id = String(lod.unitId);
      }
    }

    /* Declaração de ocupação (Max, 12/12/2026): quarto privativo com
       vagas além dos ingressos exige a resposta sim/não do resumo.
       "Não" (solo) não leva acompanhante nenhum; "Sim" (companions)
       leva só as fichas completas, e count é o número delas. Sem
       resposta ainda (prévia de preços), nenhum dos dois viaja — quem
       trava é a validação do resumo + assertReady no Prosseguir. */
    var roomCompanions = [];
    var roomDeclaration = null;
    if (lodging && lodging.booking_mode === 'private') {
      var roomSlots = Math.max(0, Number(lodging.seats || 0) - ticketCount);
      if (roomSlots > 0 && (st.roomDeclaration === 'solo' || st.roomDeclaration === 'companions')) {
        if (st.roomDeclaration === 'companions') {
          (Array.isArray(st.roomCompanions) ? st.roomCompanions : []).forEach(function (c) {
            var name = String((c && c.full_name) || '').trim();
            var email = String((c && c.email) || '').trim();
            var phone = String((c && c.phone) || '').replace(/\D/g, '');
            if (!name || !email || phone.length < 8) return;
            roomCompanions.push({ full_name: name, email: email, phone: phone });
          });
        }
        roomDeclaration = { mode: st.roomDeclaration, count: roomCompanions.length };
      }
    }
    /* Código do quarto compartilhado (acompanhante): só quando validado
       no resumo e SEM hospedagem própria — o backend recusa lodging +
       room_share_code juntos. O adicional Hospedagem do Essencial/Monte
       permanece como hoje (nada é removido). */
    var roomShareCode = null;
    var validated = st.roomShareValidated;
    if (!lodging && validated && validated.code &&
        String(st.roomShareCode || '') === String(validated.code) &&
        (!validated.packageCode || String(validated.packageCode) === String(st.packageCode))) {
      roomShareCode = String(validated.code);
    }

    var orderPayload = {
      package_code: st.packageCode || null,
      participant_count: ticketCount,
      lodging_addon_qty: lodgingAddonQty,
      participants: otherParticipants,
      buyer_is_passenger: true,
      buyer: buyer,
      addons: addons,
      lodging: lodging,
      installments: plan.installments,
      payment_method: plan.method
    };
    if (roomDeclaration) orderPayload.room_declaration = roomDeclaration;
    if (!isExtra && roomCompanions.length) orderPayload.room_companions = roomCompanions;
    if (!isExtra && roomShareCode) orderPayload.room_share_code = roomShareCode;
    if (isExtra) {
      orderPayload.purchase_kind = 'extra';
      orderPayload.parent_order_id = st.extraContext.parentOrderId;
      orderPayload.target_participant_id = st.extraContext.targetParticipantId;
      orderPayload.participants = [];
      if (lodging && lodging.booking_mode === 'private' && Number(lodging.seats || 0) > 1) {
        orderPayload.room_declaration = { mode: 'solo', count: 0 };
      }
    }
    return orderPayload;
  }

  /* Dedução do quarto compartilhado exibida no resumo/modal: vem da RPC
     de validação guardada no estado (discount_per_ticket × participantes
     DECLARADOS pela dona do quarto, não × todos os ingressos). Zero sem
     código validado, com quarto próprio ou quando o pacote mudou depois
     da validação. O total final cobrado vem do servidor. */
  function roomShareDiscount(state) {
    var st = state || {};
    var v = st.roomShareValidated;
    if (!v || !v.code) return 0;
    if (st.lodging && st.lodging.innId) return 0;
    if (v.packageCode && st.packageCode && String(v.packageCode) !== String(st.packageCode)) return 0;
    var per = Number(v.discountPerTicket) || 0;
    if (per <= 0) return 0;
    var declared = (Array.isArray(v.participants) && v.participants.length)
      ? v.participants.filter(function (p) { return p && p.status === 'declared'; }).length
      : 1;
    return per * declared;
  }

  /* NSU da cobrança (Decisão 73): gerado NO FRONTEND no Prosseguir,
     guardado em sessionStorage e enviado como order_nsu. É a chave de
     idempotência — o InfinitePay não documenta idempotência, então a
     trava vive do nosso lado: não criar dois links para o mesmo NSU. */
  function generateNsu() {
    try {
      if (global.crypto && typeof global.crypto.randomUUID === 'function') {
        return global.crypto.randomUUID();
      }
    } catch (e) {}
    return 'nsu-' + Date.now().toString(36) + '-' +
      Math.random().toString(36).slice(2, 10) + '-' +
      Math.random().toString(36).slice(2, 10);
  }

  function readCheckoutNsu() {
    try { return global.sessionStorage.getItem(NSU_STORAGE_KEY) || null; } catch (e) { return null; }
  }

  function writeCheckoutNsu(nsu) {
    try { global.sessionStorage.setItem(NSU_STORAGE_KEY, String(nsu || '')); } catch (e) {}
    return nsu;
  }

  /* Corpo da cobrança de NOVO pedido (?action=charge).
     O valor é calculado NO SERVIDOR — o navegador nunca envia valor:
     envia o payload completo (o mesmo buildOrderPayload(), sem preços)
     + a escolha do plano. Pix parcelado (Decisão 82): a 1ª cobrança
     leva pix_quantity: 1 (o valor é o da 1ª parcela, calculado no
     servidor); o N total do plano (2–6x) vai em payment.installments. */
  function buildChargeBody(args) {
    var a = args || {};
    var plan = a.payment || currentPlan();
    var payment = {
      method: plan.method === 'card' ? 'card' : 'pix',
      installments: Number(plan.installments) || 1
    };
    if (payment.method === 'pix' && payment.installments > 1) payment.pix_quantity = 1;
    var body = {
      nsu: String(a.nsu || '').trim(),
      payload: a.payload || null,
      payment: payment
    };
    if (a.session_token) body.session_token = a.session_token;
    if (a.lock) body.lock = a.lock;
    return body;
  }

  /* Corpo da consulta de status (?action=status). O status agora é por
     NSU e vive na Minha Conta — o resumo não consulta mais retorno. */
  function buildStatusBody(nsu, extra) {
    var body = { nsu: String(nsu || '').trim() };
    var x = extra || {};
    if (x.transaction_nsu) body.transaction_nsu = String(x.transaction_nsu);
    if (x.slug) body.slug = String(x.slug);
    return body;
  }

  /* Legado: o corpo antigo { orderId } não existe mais no contrato.
     Mantido só para não quebrar chamadores externos — sempre lança. */
  function buildChargeRequest(orderId) {
    throw new Error('buildChargeRequest(orderId) foi removido: a cobrança agora usa buildChargeBody({ nsu, payload, payment, session_token, lock }).');
  }

  function cartFingerprint(payload, userId) {
    return JSON.stringify({
      u: userId || null,
      p: payload.package_code,
      a: payload.addons,
      l: payload.lodging,
      n: payload.participant_count,
      q: payload.lodging_addon_qty || 0,
      c: payload.room_share_code || null,
      pk: payload.purchase_kind || 'principal',
      po: payload.parent_order_id || null,
      tp: payload.target_participant_id || null,
      rc: payload.room_companions || [],
      /* Embarque do ônibus (Max, 12/12/2026): trocar SP por RJ muda o
         carrinho — sem isto a cobrança antiga seria reaproveitada com
         a resposta velha. */
      bb: (payload.buyer && payload.buyer.bus_boarding) || null,
      pb: (payload.participants || []).map(function (p) { return (p && p.bus_boarding) || null; })
    });
  }

  function readCheckout() {
    try {
      var raw = global.sessionStorage.getItem(ORDER_STORAGE_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch (e) {
      return null;
    }
  }

  function writeCheckout(record) {
    try {
      global.sessionStorage.setItem(ORDER_STORAGE_KEY, JSON.stringify(record));
    } catch (e) {}
    return record;
  }

  function readHold() {
    try {
      var raw = global.sessionStorage.getItem(HOLD_STORAGE_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch (e) {
      return null;
    }
  }

  function writeHold(record) {
    try {
      global.sessionStorage.setItem(HOLD_STORAGE_KEY, JSON.stringify(record));
    } catch (e) {}
    return record;
  }

  /* A escolha da modalidade sobrevive a recarregamento sem inventar valores.
     O backend continua sendo a única fonte de limites e valores. */
  function currentPlan() {
    var st = global.BC_SALE_STATE && typeof global.BC_SALE_STATE.getState === 'function'
      ? global.BC_SALE_STATE.getState()
      : null;
    var raw = null;
    try {
      raw = JSON.parse(global.sessionStorage.getItem(PLAN_STORAGE_KEY) || 'null');
    } catch (e) {
      raw = null;
    }
    var method = String((st && st.paymentMethod) || (raw && raw.method) || 'pix').toLowerCase();
    if (method !== 'pix' && method !== 'card') method = 'pix';
    var installments = Number((st && st.paymentInstallments) != null
      ? st.paymentInstallments
      : ((raw && raw.installments) != null ? raw.installments : 1));
    if (!Number.isInteger(installments) || installments < 1) installments = 1;
    if (installments > 12) installments = 12;
    return { method: method, installments: installments };
  }

  function savePlan(method, installments) {
    var plan = {
      method: String(method || 'pix').toLowerCase() === 'card' ? 'card' : 'pix',
      installments: Number(installments) || 1
    };
    if (!Number.isInteger(plan.installments) || plan.installments < 1) plan.installments = 1;
    if (plan.installments > 12) plan.installments = 12;
    if (global.BC_SALE_STATE && typeof global.BC_SALE_STATE.saveState === 'function') {
      global.BC_SALE_STATE.saveState({
        paymentMethod: plan.method,
        paymentInstallments: plan.installments
      });
    }
    try {
      global.sessionStorage.setItem(PLAN_STORAGE_KEY, JSON.stringify(plan));
    } catch (e) {}
    return plan;
  }

  function formatMoney(value) {
    var n = Number(value);
    if (!Number.isFinite(n)) return '—';
    return n.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
  }

  async function callRpc(name, params) {
    var supa = client();
    if (!supa || typeof supa.rpc !== 'function') throw new Error('Cliente de acesso indisponível.');
    var res = await supa.rpc(name, params);
    if (res && res.error) throw new Error(res.error.message || 'Não foi possível consultar a hospedagem.');
    return (res && res.data) || null;
  }

  function holdMessage(reason, fallback) {
    var messages = {
      STARTED: 'Sua hospedagem está reservada enquanto você finaliza.',
      ALREADY_ACTIVE: 'Sua reserva temporária ainda está ativa.',
      ALREADY_CONFIRMED: 'Esta reserva já foi confirmada no sistema oficial.',
      PRICE_PENDING: 'A hospedagem ainda aguarda precificação oficial. Escolha outra hospedagem ou tente mais tarde; o restante da compra foi preservado.',
      NO_LODGING: 'Este pedido não possui hospedagem associada.',
      ORDER_NOT_OPEN: 'Este pedido não está aberto para pagamento.',
      NO_PRIVATE_UNIT: 'Não há unidade privativa disponível neste momento. Suas demais escolhas foram preservadas.',
      UNIT_NOT_AVAILABLE: 'A unidade informada não está disponível. Suas demais escolhas foram preservadas.',
      CAPACITY: 'A capacidade da modalidade coletiva foi reduzida. Suas demais escolhas foram preservadas.',
      UNAVAILABLE: 'Não foi possível manter a hospedagem neste instante. Suas demais escolhas foram preservadas.',
      EXPIRED: 'O prazo do bloqueio terminou. Você pode tentar novamente sem reiniciar a compra.',
      RELEASED: 'O bloqueio foi liberado pela equipe. Você pode tentar novamente.',
      LATE_PAYMENT_ADMIN_REVIEW: 'Pagamento registrado após o prazo da reserva. A confirmação depende de revisão administrativa; não considere a reserva confirmada antes da consulta oficial.'
    };
    return messages[reason] || fallback || 'Não foi possível reservar a hospedagem agora. Tente novamente.';
  }

  /* opts.preview: a prévia de preços é só preço e roda com o payload
     real, mesmo incompleto (declaração ainda sem resposta, fichas em
     branco) — presença da declaração e e-mails distintos só travam no
     Prosseguir. Coerência do que já veio trava sempre. */
  function assertReady(payload, user, opts) {
    var preview = !!(opts && opts.preview);
    if (!payload.package_code) throw new Error('Escolha um pacote antes de continuar.');
    if (!user || !user.email) throw new Error('Entre na sua conta para finalizar a compra.');
    if (!payload.buyer.full_name) throw new Error('Informe seu nome completo na sua conta.');
    var isExtraPayload = payload.purchase_kind === 'extra';
    if (isExtraPayload) {
      if (!payload.parent_order_id || !payload.target_participant_id) {
        throw new Error('Continuar comprando é só para quem já comprou o pacote.');
      }
      if (!Array.isArray(payload.addons) || !payload.addons.length) {
        throw new Error('Escolha um adicional para continuar comprando.');
      }
      if (payload.participants && payload.participants.length) {
        throw new Error('Compra adicional não cria participante novo.');
      }
      if (payload.room_share_code || (payload.room_companions && payload.room_companions.length)) {
        throw new Error('Código e acompanhantes de quarto não entram na compra adicional.');
      }
    }

    var seenCodes = {};
    payload.addons.forEach(function (a) {
      if (!a.code) throw new Error('Há um adicional sem código válido no carrinho.');
      if (!Number.isInteger(a.quantity) || a.quantity < 1 || a.quantity > 99) {
        throw new Error('Quantidade inválida para o adicional ' + a.code + '.');
      }
      if (seenCodes[a.code]) throw new Error('O adicional ' + a.code + ' está duplicado no carrinho.');
      seenCodes[a.code] = true;
    });

    /* Adicional Hospedagem: quantidade = pessoas do pedido, sempre.
       Divergência (quantidade livre antiga ou payload montado à mão)
       não fecha — nem com pousada, nem com código do quarto. */
    var hospAddonLine = payload.addons.filter(function (a) {
      return String(a.code || '').toLowerCase() === 'hospedagem';
    })[0] || null;
    var pkgIncludesLodgingCheck = (payload.package_code === 'experience' || payload.package_code === 'confort');
    if (hospAddonLine && pkgIncludesLodgingCheck) {
      throw new Error('Este pacote já inclui hospedagem; o adicional Hospedagem não se aplica.');
    }
    if (hospAddonLine && hospAddonLine.quantity !== Number(payload.participant_count || 1)) {
      throw new Error('O adicional Hospedagem é para as pessoas do pedido.');
    }
    if (Number(payload.lodging_addon_qty || 0) !== (hospAddonLine ? hospAddonLine.quantity : 0)) {
      throw new Error('O adicional Hospedagem é para as pessoas do pedido.');
    }

    /* Adicional Ônibus: quantidade = pessoas do pedido, sempre (opção
       1). Pacote com ônibus incluso não leva o adicional. Quem tem
       direito ao ônibus responde o embarque (SP/RJ) por pessoa — na
       prévia só-preço não trava; no Prosseguir, trava. */
    var busAddonLine = payload.addons.filter(function (a) {
      return String(a.code || '').toLowerCase() === 'transporte-rodoviario';
    })[0] || null;
    var pkgIncludesBusCheck = (payload.package_code === 'experience' ||
      payload.package_code === 'confort' || payload.package_code === 'essencial');
    if (busAddonLine && pkgIncludesBusCheck) {
      throw new Error('Este pacote já inclui ônibus; o adicional Ônibus não se aplica.');
    }
    if (busAddonLine && busAddonLine.quantity !== Number(payload.participant_count || 1)) {
      throw new Error('O adicional Ônibus é para as pessoas do pedido.');
    }
    if (!preview && (isExtraPayload ? !!busAddonLine : (pkgIncludesBusCheck || busAddonLine))) {
      var boardingOk = function (value) {
        var v = String(value == null ? '' : value).trim().toUpperCase();
        return v === 'SP' || v === 'RJ';
      };
      if (!boardingOk(payload.buyer && payload.buyer.bus_boarding)) {
        throw new Error('Escolha o seu embarque do ônibus: SP ou RJ.');
      }
      var namedParts = payload.participants || [];
      if (!isExtraPayload && namedParts.length !== Number(payload.participant_count || 1) - 1) {
        throw new Error('Informe nome e embarque do ônibus (SP ou RJ) de cada participante.');
      }
      for (var bi = 0; bi < namedParts.length; bi++) {
        if (!boardingOk(namedParts[bi] && namedParts[bi].bus_boarding)) {
          throw new Error('Escolha o embarque do ônibus de ' +
            ((namedParts[bi] && namedParts[bi].full_name) || ('Participante ' + (bi + 2))) + ': SP ou RJ.');
        }
      }
    }

    if (payload.lodging) {
      /* Guarda (09/12/2026): no Essencial/Monte a hospedagem só chega ao
         pedido com o adicional Hospedagem comprado (Q>0). Sem ele, nem o
         resumo nem o pedido podem carregar a pousada — o backend recusa
         do mesmo jeito, mas aqui o cliente vê o erro antes de registrar
         o pedido. Experience/Confort incluem a hospedagem no pacote. */
      var pkgIncludesLodging = false;
      if (global.BC_SALE_STATE && typeof global.BC_SALE_STATE.packageIncludesLodging === 'function') {
        try { pkgIncludesLodging = global.BC_SALE_STATE.packageIncludesLodging(payload.package_code); } catch (e) {}
      } else {
        pkgIncludesLodging = (payload.package_code === 'experience' || payload.package_code === 'confort');
      }
      if (!pkgIncludesLodging && !(payload.lodging_addon_qty > 0)) {
        throw new Error('Para escolher hospedagem neste pacote, compre o adicional Hospedagem.');
      }
      if (!UUID_RE.test(payload.lodging.inn_id)) {
        throw new Error('A pousada escolhida não é válida. Refaça a escolha da hospedagem.');
      }
      if (payload.lodging.room_id && !UUID_RE.test(payload.lodging.room_id)) {
        throw new Error('O quarto informado para a hospedagem não é válido.');
      }
      if (payload.lodging.unit_id && !UUID_RE.test(payload.lodging.unit_id)) {
        throw new Error('A unidade informada para a hospedagem não é válida.');
      }
      if (payload.lodging.booking_mode !== 'shared' && payload.lodging.booking_mode !== 'private') {
        throw new Error('A modalidade da hospedagem não é válida.');
      }
    }

    /* Quarto compartilhado (09/12/2026): o código do acompanhante nunca
       viaja junto com uma hospedagem própria — o backend recusa os dois
       juntos. Os acompanhantes de quarto só valem com quarto privativo. */
    if (payload.room_share_code && payload.lodging) {
      throw new Error('O código do quarto compartilhado não pode ser usado junto com uma hospedagem própria.');
    }
    if (payload.room_companions && payload.room_companions.length &&
        (!payload.lodging || payload.lodging.booking_mode !== 'private')) {
      throw new Error('Os acompanhantes de quarto só valem com quarto privativo.');
    }

    /* Declaração de ocupação (Max, 12/12/2026): quarto privativo com
       vagas além dos ingressos só fecha com a resposta sim/não, e a
       resposta tem que bater com os acompanhantes do payload. */
    var decl = payload.room_declaration || null;
    var companionsCount = (payload.room_companions || []).length;
    if (decl) {
      if (!payload.lodging || payload.lodging.booking_mode !== 'private') {
        throw new Error('A declaração de ocupação só vale com quarto privativo.');
      }
      if (decl.mode !== 'solo' && decl.mode !== 'companions') {
        throw new Error('Responda se vai dividir o quarto para continuar.');
      }
      if (!Number.isInteger(decl.count) || decl.count < 0) {
        throw new Error('A declaração de ocupação está incompleta.');
      }
      if (decl.mode === 'solo' && (decl.count !== 0 || companionsCount !== 0)) {
        throw new Error('Declaração "somente eu" não leva acompanhantes.');
      }
      if (decl.mode === 'companions' && (decl.count < 1 || decl.count !== companionsCount)) {
        throw new Error('Indique pelo menos 1 acompanhante do quarto.');
      }
    } else if (!preview && payload.lodging && payload.lodging.booking_mode === 'private' &&
        Number(payload.lodging.seats || 0) > Number(payload.participant_count || 1)) {
      throw new Error('Responda se vai dividir o quarto para continuar.');
    }

    /* Código do quarto: e-mails distintos entre os participantes —
       repetir o próprio e-mail na ficha do outro furaria a conferência
       por e-mail da dona do quarto. */
    if (!preview && payload.room_share_code) {
      var seenEmails = {};
      var allEmails = [payload.buyer.email].concat(
        (payload.participants || []).map(function (p) { return p && p.email; }));
      for (var ei = 0; ei < allEmails.length; ei++) {
        var norm = String(allEmails[ei] || '').trim().toLowerCase();
        if (!norm) continue;
        if (seenEmails[norm]) {
          throw new Error('E-mail repetido: cada participante precisa do próprio e-mail.');
        }
        seenEmails[norm] = true;
      }
    }
  }

  async function ensureOrder(payload, user) {
    /* REMOVIDO do caminho do resumo e do Prosseguir (Decisão 70/78):
       nada é registrado antes do gateway confirmar o pagamento. O
       pedido só nasce depois da confirmação, pela Edge Function
       (service role) via bdc2027_confirm_order_from_payment — o
       frontend NUNCA chama bdc2027_place_order no caminho do
       resumo/Prosseguir. Este stub existe só para falhar alto se algum
       código antigo ainda tentar criar pedido por aqui. */
    throw new Error('A criação do pedido só acontece depois da confirmação do pagamento. Nenhum pedido foi criado.');
  }

  /* OS 84719: chamada de cobrança pelo contrato real do backend.
     Nenhuma chave secreta é usada: apenas o JWT da sessão e a chave
     publishable pública, já presente na configuração da vitrine.
     Corpo novo (Decisão 68/73): { nsu, payload, payment, session_token,
     lock } — sem order_id (não há pedido antes do pagamento). */
  async function requestCharge(chargeBody) {
    var body = chargeBody && chargeBody.nsu ? chargeBody : null;
    if (!body) throw new Error('A cobrança precisa de NSU, payload e plano de pagamento.');
    if (!body.nsu) throw new Error('A cobrança precisa de um NSU (order_nsu).');
    if (!body.payload) throw new Error('A cobrança precisa do payload completo do carrinho.');
    var supa = client();
    if (!supa || !supa.auth || typeof supa.auth.getSession !== 'function') {
      throw new Error('Cliente de acesso indisponível para iniciar a cobrança.');
    }
    var sessionRes = await supa.auth.getSession();
    var token = sessionRes && sessionRes.data && sessionRes.data.session
      ? sessionRes.data.session.access_token
      : null;
    if (!token) throw new Error('Entre na sua conta para iniciar a cobrança.');

    var base = String(global.SUPABASE_URL || '').replace(/\/$/, '');
    if (!base) throw new Error('Endereço do serviço de pagamento indisponível.');
    var url = base + '/functions/v1/' + CHARGE_FUNCTION + '?action=charge';
    var response;
    try {
      response = await fetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          apikey: String(global.SUPABASE_ANON_KEY || ''),
          Authorization: 'Bearer ' + token
        },
        body: JSON.stringify(body)
      });
    } catch (e) {
      throw new Error('Não foi possível contatar o serviço de pagamento. Tente novamente.');
    }
    var text = await response.text();
    var data = null;
    try { data = text ? JSON.parse(text) : null; } catch (e) { data = null; }
    if (!response.ok || (data && data.error)) {
      if (data && data.code === 'INTEGRATION_NOT_CONFIGURED') {
        throw new Error('A cobrança online ainda está aguardando configuração oficial. Nenhuma cobrança foi criada.');
      }
      throw new Error((data && data.error) || 'O serviço de pagamento recusou a cobrança. Nenhuma cobrança foi confirmada.');
    }
    return data || {};
  }

  function chargeUrl(charge) {
    var gateway = charge && charge.gateway ? charge.gateway : {};
    var candidates = [
      charge && charge.checkoutUrl,
      charge && charge.checkout_url,
      charge && charge.url,
      gateway.checkoutUrl,
      gateway.checkout_url,
      gateway.url,
      gateway.link
    ];
    for (var i = 0; i < candidates.length; i++) {
      var value = String(candidates[i] || '');
      if (value.indexOf('https://') === 0) return value;
    }
    return null;
  }

  /* Consulta de status POR NSU (?action=status) — helper para a Minha
     Conta usar no retorno do gateway (Decisão 75). O status só vale
     quando vem do servidor (paid: true); os parâmetros da URL nunca
     liberam o pedido sozinhos. */
  async function requestStatus(nsu, extra) {
    if (!nsu) return null;
    var supa = client();
    if (!supa || !supa.auth || typeof supa.auth.getSession !== 'function') return null;
    var sessionRes = await supa.auth.getSession();
    var token = sessionRes && sessionRes.data && sessionRes.data.session
      ? sessionRes.data.session.access_token
      : null;
    if (!token) return null;
    var base = String(global.SUPABASE_URL || '').replace(/\/$/, '');
    if (!base) return null;
    try {
      var response = await fetch(base + '/functions/v1/' + CHARGE_FUNCTION + '?action=status', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          apikey: String(global.SUPABASE_ANON_KEY || ''),
          Authorization: 'Bearer ' + token
        },
        body: JSON.stringify(buildStatusBody(nsu, extra))
      });
      var text = await response.text();
      var data = null;
      try { data = text ? JSON.parse(text) : null; } catch (e) { data = null; }
      if (!response.ok) return null;
      return data || null;
    } catch (e) {
      return null;
    }
  }

  function statusNode() {
    var modal = doc.getElementById('payment-redirect-modal');
    if (!modal) return null;
    var card = modal.querySelector('.flow-modal-card') || modal;
    var node = doc.getElementById('checkout-payment-status');
    if (!node) {
      node = doc.createElement('div');
      node.id = 'checkout-payment-status';
      node.className = 'flow-alert rp-status';
      node.setAttribute('role', 'status');
      node.setAttribute('aria-live', 'polite');
      node.hidden = true;
      var target = doc.getElementById('btn-close-pay-modal');
      card.insertBefore(node, target || null);
    }
    return node;
  }

  function showStatus(message, isError, isSuccess) {
    var node = statusNode();
    if (!node) return;
    node.textContent = message;
    node.className = 'flow-alert rp-status' + (isError ? ' flow-alert--error rp-status--error' : (isSuccess ? ' flow-alert--success rp-status--success' : ''));
    node.hidden = false;
  }

  function openModal() {
    var modal = doc.getElementById('payment-redirect-modal');
    if (modal) {
      modal.classList.remove('is-hidden');
      modal.style.display = 'flex';
      transitionOpenedAt = Date.now();
    }
    /* Preenche o resumo do comprador no modal (nome, e-mail e total): o
       clique no Prosseguir é interceptado aqui em fase de captura, então o
       preenchimento do resumo.js nunca roda — sem isso o modal fica com
       "—" e "R$ 0" mesmo com a venda certa no estado. */
    try {
      var st = global.BC_SALE_STATE ? global.BC_SALE_STATE.getState() : {};
      fillBuyerSummary(st, null);
      if (global.BC_SALE_STATE && typeof global.BC_SALE_STATE.getCurrentUser === 'function') {
        global.BC_SALE_STATE.getCurrentUser().then(function (u) {
          try { fillBuyerSummary(global.BC_SALE_STATE.getState(), u); } catch (e) {}
        }).catch(function () {});
      }
    } catch (e) {}
  }

  /* Durante a transição não há Fechar: fechar a tela não cancela a
     geração do link nem o redirecionamento, então o botão só volta
     se algo falhar e a pessoa continuar no nosso site. */
  function setTransitionCloseVisible(visible) {
    var close = doc.getElementById('btn-close-pay-modal');
    if (!close) return;
    close.hidden = !visible;
    close.disabled = !visible;
  }

  function waitForModalPaint() {
    return new Promise(function (resolve) {
      var done = false;
      function finish() { if (!done) { done = true; resolve(); } }
      if (typeof global.requestAnimationFrame === 'function') {
        global.requestAnimationFrame(function () {
          global.requestAnimationFrame(finish);
        });
      }
      global.setTimeout(finish, 120);
    });
  }

  async function waitForTransitionReadTime() {
    if (!transitionOpenedAt) return;
    var remaining = TRANSITION_MIN_MS - (Date.now() - transitionOpenedAt);
    if (remaining > 0) {
      await new Promise(function (resolve) { global.setTimeout(resolve, remaining); });
    }
  }

  /* Preenche Titular / E-mail / Total do Pedido no modal de pagamento.
     Com user null, só o total é preenchido (o nome/e-mail chegam depois,
     quando a sessão resolve); nunca apaga um valor já preenchido. */
  function fillBuyerSummary(state, user) {
    var st = state || {};
    var meta = (user && user.user_metadata) || {};
    var name = String(meta.full_name || '').trim() ||
      (user && user.email ? String(user.email).split('@')[0] : '');
    var email = user && user.email ? String(user.email).trim() : '';
    var nameSpan = doc.getElementById('modal-buyer-name');
    var emailSpan = doc.getElementById('modal-buyer-email');
    var totalSpan = doc.getElementById('modal-buyer-total');
    /* Resumo da viagem na transição (14/12/2026): pacote × ingressos e
       hospedagem escolhida, só leitura do estado — nada é registrado. */
    var pkgSpan = doc.getElementById('modal-trip-package');
    var lodSpan = doc.getElementById('modal-trip-lodging');
    if (pkgSpan && (st.packageName || st.packageCode)) {
      var n = (global.BC_SALE_STATE && typeof global.BC_SALE_STATE.ticketCount === 'function')
        ? global.BC_SALE_STATE.ticketCount(st) : 1;
      var extraModal = !!(global.BC_SALE_STATE && typeof global.BC_SALE_STATE.isExtraPurchase === 'function' &&
        global.BC_SALE_STATE.isExtraPurchase(st));
      var pkgRowLabel = pkgSpan.parentElement ? pkgSpan.parentElement.querySelector('span') : null;
      if (pkgRowLabel) pkgRowLabel.textContent = extraModal ? 'Para' : 'Pacote';
      pkgSpan.textContent = extraModal
        ? ((st.extraContext && st.extraContext.participantName) || st.packageName || st.packageCode)
        : ('Pacote ' + (st.packageName || st.packageCode) + (n > 1 ? ' × ' + n + ' ingressos' : ''));
    }
    if (lodSpan) {
      var lod = st.lodging || {};
      if (lod.innName) {
        lodSpan.textContent = lod.innName + (lod.mode === 'privativo' ? ' · Privativo' : ' · Compartilhado');
      } else if (st.roomShareValidated || st.roomShareCode) {
        lodSpan.textContent = 'Quarto compartilhado';
      } else {
        lodSpan.textContent = 'Por conta própria';
      }
    }
    if (nameSpan && name) nameSpan.textContent = name;
    if (emailSpan && email) emailSpan.textContent = email;
    if (totalSpan && global.BC_SALE_STATE && typeof global.BC_SALE_STATE.calculateTotal === 'function') {
      try {
        /* Total exibido com a dedução do código validado (o total final
           cobrado vem do servidor — confirmado só depois do pagamento). */
        var shownTotal = global.BC_SALE_STATE.calculateTotal(st) - roomShareDiscount(st);
        totalSpan.textContent = 'R$ ' + shownTotal.toLocaleString('pt-BR');
      } catch (e) {}
    }
  }

  /* ------------------------------------------------------------------
     OS 84719: seletor de modalidade. Nenhum valor é calculado aqui.
     A prévia é sempre buscada via bdc2027_preview_payment_plan_for_cart
     (sem pedido).
     ------------------------------------------------------------------ */
  function paymentPanel() {
    var panel = doc.getElementById('checkout-payment-plan');
    if (!panel) {
      panel = doc.createElement('div');
      panel.id = 'checkout-payment-plan';
      panel.className = 'flow-payment-plan';
      panel.setAttribute('role', 'group');
      panel.setAttribute('aria-label', 'Forma de pagamento');
      var anchor = doc.getElementById('auth-state-container');
      if (anchor && anchor.parentNode) anchor.parentNode.insertBefore(panel, anchor);
      else if (anchor) anchor.insertAdjacentElement('beforebegin', panel);
    }
    return panel;
  }

  function planKey(plan) {
    if (plan.method === 'card') return 'card';
    return plan.installments > 1 ? 'pix-installments' : 'pix-cash';
  }

  /* A prévia já foi renderizada com valores do servidor
     (renderServerPreview)? A mensagem provisória do Prosseguir
     desligado não pode apagar os valores: quando já renderizada, ela
     aparece como aviso acima dos valores (11/12/2026). */
  var PREVIEW_RENDERED = false;

  function setPreviewText(message, isError) {
    var node = doc.getElementById('checkout-plan-preview');
    if (!node) return;
    PREVIEW_RENDERED = false;
    node.textContent = message || '';
    node.classList.toggle('is-error', !!isError);
  }

  /* Aviso da mensagem provisória sem apagar a prévia (11/12/2026):
     com valores já renderizados, a provisória aparece acima deles;
     sem valores (prévia ainda não carregou ou falhou), cai no texto
     simples da área. Não inventa texto: é o PROVISIONAL_MESSAGE. */
  function showProvisionalNotice() {
    var node = doc.getElementById('checkout-plan-preview');
    if (!node) return;
    if (!PREVIEW_RENDERED) {
      setPreviewText(PROVISIONAL_MESSAGE, false);
      return;
    }
    var notice = doc.getElementById('checkout-plan-provisional');
    if (!notice) {
      notice = doc.createElement('div');
      notice.id = 'checkout-plan-provisional';
      notice.className = 'flow-alert rp-status rp-status--notice';
      notice.setAttribute('role', 'status');
      node.insertBefore(notice, node.firstChild || null);
    }
    notice.textContent = PROVISIONAL_MESSAGE;
    notice.hidden = false;
  }

  function renderServerPreview(view) {
    var node = doc.getElementById('checkout-plan-preview');
    if (!node || !view) return;
    PREVIEW_RENDERED = true;
    /* Correção de Max (11/12/2026): no cartão, a caixa com o valor das
       parcelas some. Os juros e o valor de cada parcela do cartão são
       os que a InfinitePay mostra na tela de pagamento — a prévia
       divide o total sem juros e mentiria o valor. Só Pix à vista e
       Pix parcelado mostram valores; no cartão aparece só o aviso. */
    if (view.method === 'card') {
      node.innerHTML = '<div class="rp-preview">' +
        '<div class="rp-preview-title"><span class="rp-dot" aria-hidden="true"></span>Cartão de crédito</div>' +
        '<p class="rp-preview-note">Parcelas e juros na tela da InfinitePay, ao pagar.</p>' +
        '</div>';
      return;
    }
    var deadline = String(view.deadline || '—');
    var iso = /^(\d{4})-(\d{2})-(\d{2})$/.exec(deadline);
    if (iso) deadline = iso[3] + '/' + iso[2] + '/' + iso[1];
    var surcharge = Number(view.surcharge) || 0;
    var rows = [
      ['Valor original', formatMoney(view.base_total)],
      ['Acréscimo', surcharge > 0 ? formatMoney(view.surcharge) + ' (taxa única)' : 'Sem acréscimo'],
      ['Total', formatMoney(view.total)],
      ['Quantidade de parcelas', String(view.installments == null ? '—' : view.installments)],
      ['Valor por parcela', formatMoney(view.amount_per_installment)],
      ['Última parcela ajustada', formatMoney(view.last_installment)],
      ['Prazo de quitação', deadline],
      ['Limite máximo', String(view.max_installments == null ? '—' : view.max_installments)]
    ];
    /* Pix parcelado (Decisão 82): a 1ª parcela é o que o cliente paga
       agora — o link do gateway é criado com esse valor, não com o
       total. Só aparece quando o servidor devolve o campo. */
    if (view.first_installment_amount != null && Number(view.installments) > 1) {
      rows.splice(5, 0, ['1ª parcela (você paga agora)', formatMoney(view.first_installment_amount)]);
    }
    node.innerHTML = '<div class="rp-preview">' +
      '<div class="rp-preview-title"><span class="rp-dot" aria-hidden="true"></span>Valores oficiais do servidor</div>' +
      '<div class="rp-rows">' +
      rows.map(function (row) {
        var total = row[0] === 'Total' ? ' rp-row--total' : '';
        return '<div class="rp-row' + total + '"><span>' + row[0] + '</span><strong>' + row[1] + '</strong></div>';
      }).join('') +
      '</div></div>';
  }

  /* Sanfona de parcelas (micro 8, 14/12/2026): substitui o dropdown
     nativo, que vazava no mobile. O id checkout-installments fica na
     lista e a escolha dispara change borbulhando — é o evento que o
     resumo escuta para redesenhar o total. Valores e limites iguais. */
  function closeInstallments() {
    var list = doc.getElementById('checkout-installments');
    var toggle = doc.getElementById('checkout-installments-toggle');
    if (list) list.hidden = true;
    if (toggle) toggle.setAttribute('aria-expanded', 'false');
  }

  function updateInstallmentOptions(key, selected, max) {
    var list = doc.getElementById('checkout-installments');
    var wrap = doc.getElementById('checkout-installments-wrap');
    var value = doc.getElementById('checkout-installments-value');
    if (!list || !wrap) return;
    var limit = Number(max);
    if (!Number.isInteger(limit) || limit < 1) limit = key === 'card' ? 12 : 6;
    if (key === 'card' && limit > 12) limit = 12;
    var from = key === 'pix-installments' ? 2 : 1;
    if (key === 'pix-cash') {
      wrap.hidden = true;
      list.innerHTML = '';
      list.value = '1';
      if (value) value.textContent = '1x';
      closeInstallments();
      return;
    }
    wrap.hidden = false;
    if (limit < from) limit = from;
    var chosen = Number(selected);
    if (!Number.isFinite(chosen) || chosen < from || chosen > limit) chosen = from;
    var html = '';
    for (var i = from; i <= limit; i++) {
      var active = i === chosen;
      html += '<button type="button" class="rp-installment-option' + (active ? ' is-selected' : '') +
        '" role="option" aria-selected="' + (active ? 'true' : 'false') +
        '" data-installments="' + i + '"><span class="rp-installment-dot" aria-hidden="true"></span>' +
        i + 'x</button>';
    }
    list.innerHTML = html;
    list.value = String(chosen);
    if (value) value.textContent = chosen + 'x';
    closeInstallments();
    if (typeof list.querySelectorAll === 'function') {
      Array.prototype.forEach.call(list.querySelectorAll('.rp-installment-option'), function (option) {
        option.addEventListener('click', function () {
          var current = currentPlan();
          var next = Number(option.getAttribute('data-installments'));
          if (!Number.isFinite(next) || next < 1) return;
          savePlan(current.method, next);
          updateInstallmentOptions(planKey(current), next, key === 'card' ? 12 : 6);
          if (typeof list.dispatchEvent === 'function' && typeof Event === 'function') {
            list.dispatchEvent(new Event('change', { bubbles: true }));
          }
          setPreviewText('Consultando valores oficiais no servidor…', false);
          refreshPreview().catch(function (err) {
            setPreviewText((err && err.message) ? err.message : 'Não foi possível consultar o plano de pagamento.', true);
          });
        });
      });
    }
  }

  function renderPaymentSelector() {
    var panel = paymentPanel();
    if (!panel) return;
    var plan = currentPlan();
    var key = planKey(plan);
    var option = function (value, label, description, checked) {
      return '<label class="rp-option' + (checked ? ' is-selected' : '') + '">' +
        '<input class="rp-radio" type="radio" name="bdc2027-payment-method" value="' + value + '"' + (checked ? ' checked' : '') + '>' +
        '<span class="rp-option-text"><strong>' + label + '</strong>' +
        '<small>' + description + '</small></span></label>';
    };
    panel.innerHTML =
      '<p class="rp-eyebrow"><span class="rp-dot" aria-hidden="true"></span>Pagamento</p>' +
      '<h3 class="rp-title">Forma de pagamento</h3>' +
      '<p class="rp-note">Valores consultados no servidor a cada alteração.</p>' +
      '<div class="rp-options">' +
      option('pix-cash', 'Pix à vista', 'Pagamento integral, sem acréscimo.', key === 'pix-cash') +
      option('pix-installments', 'Pix parcelado — Rota Latina', 'Acréscimo único de 1%. Quitação até 11/05/2027.', key === 'pix-installments') +
      option('card', 'Cartão de crédito', 'Até 12x, sem acréscimo de 1%.', key === 'card') +
      '</div>' +
      '<div id="checkout-installments-wrap" class="rp-installments"' + (key === 'pix-cash' ? ' hidden' : '') + '>' +
        '<button type="button" id="checkout-installments-toggle" class="rp-installments-toggle" aria-expanded="false" aria-controls="checkout-installments">' +
          '<span class="rp-installments-label">Parcelas</span>' +
          '<strong id="checkout-installments-value">' + (plan.installments || 1) + 'x</strong>' +
          '<span class="rp-chevron" aria-hidden="true"></span>' +
        '</button>' +
        '<div id="checkout-installments" class="rp-installments-list" role="listbox" aria-label="Quantidade de parcelas" hidden></div>' +
      '</div>' +
      '<div id="checkout-plan-preview" class="rp-preview-area" role="status" aria-live="polite">Selecione uma modalidade para consultar os valores oficiais.</div>';

    updateInstallmentOptions(key, plan.installments, key === 'card' ? 12 : 6);

    var toggle = doc.getElementById('checkout-installments-toggle');
    if (toggle) {
      toggle.addEventListener('click', function () {
        var list = doc.getElementById('checkout-installments');
        if (!list) return;
        var open = list.hidden;
        list.hidden = !open;
        toggle.setAttribute('aria-expanded', open ? 'true' : 'false');
      });
    }

    var radios = panel.querySelectorAll('input[name="bdc2027-payment-method"]');
    Array.prototype.forEach.call(radios, function (radio) {
      radio.addEventListener('change', function () {
        if (!radio.checked) return;
        var nextKey = radio.value;
        var nextPlan = nextKey === 'pix-cash'
          ? { method: 'pix', installments: 1 }
          : (nextKey === 'card'
            ? { method: 'card', installments: 1 }
            : { method: 'pix', installments: 2 });
        savePlan(nextPlan.method, nextPlan.installments);
        Array.prototype.forEach.call(panel.querySelectorAll('.rp-option'), function (label) {
          var input = label.querySelector('input[name="bdc2027-payment-method"]');
          label.classList.toggle('is-selected', !!(input && input.checked));
        });
        updateInstallmentOptions(nextKey, nextPlan.installments, nextKey === 'card' ? 12 : 6);
        setPreviewText('Consultando valores oficiais no servidor…', false);
        refreshPreview().catch(function (err) {
          setPreviewText((err && err.message) ? err.message : 'Não foi possível consultar o plano de pagamento.', true);
        });
      });
    });
  }

  async function refreshPreview(existingOrder) {
    /* Prévia SEM pedido (Decisão 74): bdc2027_preview_payment_plan_for_cart
       recebe o payload do carrinho — nenhum pedido é criado no
       carregamento do resumo. O parâmetro existingOrder não é mais
       usado (mantido só para não quebrar chamadores antigos).
       Correção de Max (11/12/2026): a prévia é cálculo puro do servidor
       e NÃO depende do gateway ligado — por isso ela é chamada e
       renderizada mesmo com ENABLED=false. O que o gateway desligado
       bloqueia é só a ação de pagar (confirmFinalStep); a mensagem
       provisória não apaga a prévia. Antes, o retorno cedo com a
       provisória escondia todos os valores (o Max via o seletor 2x sem
       nenhum valor por parcela). */
    var plan = currentPlan();
    setPreviewText('Consultando valores oficiais no servidor…', false);
    var st = global.BC_SALE_STATE ? global.BC_SALE_STATE.getState() : {};
    var user = global.BC_SALE_STATE && typeof global.BC_SALE_STATE.getCurrentUser === 'function'
      ? await global.BC_SALE_STATE.getCurrentUser()
      : null;
    var payload = buildOrderPayload(st, user);
    assertReady(payload, user, { preview: true });
    /* A prévia confere disponibilidade no servidor (18/12/2026): o
       token da sessão identifica a própria trava de seleção, que não
       pode recusar o preço do quarto travado para esta pessoa. */
    try {
      var previewToken = sessionStorage.getItem('bdc2027_session_token');
      if (previewToken) payload.session_token = previewToken;
    } catch (e) {}
    /* Prévia é só preço no servidor (Max, 12/12/2026): vai o payload
       real, mesmo incompleto — ficha em branco continua em branco e
       declaração sem resposta continua ausente. Nada de preencher vaga
       sem nome com os dados do comprador: a recusa de verdade acontece
       no Prosseguir (validação do resumo + quote no servidor). */
    var preview = await callRpc(PLAN_FUNCTIONS.preview, {
      p_payload: payload,
      p_method: plan.method,
      p_installments: plan.installments
    });
    if (!preview || preview.base_total == null || preview.total == null) {
      throw new Error('O servidor não retornou uma prévia válida do plano de pagamento.');
    }
    var confirmed = savePlan(preview.method || plan.method, preview.installments || plan.installments);
    renderServerPreview(preview);
    updateInstallmentOptions(planKey(confirmed), confirmed.installments, preview.max_installments);
    return preview;
  }

  function holdPanel() {
    var modal = doc.getElementById('payment-redirect-modal');
    if (!modal) return null;
    var card = modal.querySelector('.flow-modal-card') || modal;
    var panel = doc.getElementById('checkout-hold-panel');
    if (!panel) {
      panel = doc.createElement('div');
      panel.id = 'checkout-hold-panel';
      panel.className = 'checkout-hold-panel';
      panel.setAttribute('role', 'status');
      panel.setAttribute('aria-live', 'polite');
      panel.innerHTML =
        '<div class="checkout-hold-head">' +
          '<span class="checkout-hold-kicker">RESERVA TEMPORÁRIA</span>' +
          '<span id="checkout-hold-state" class="checkout-hold-state">—</span>' +
        '</div>' +
        '<div class="checkout-hold-timer" id="checkout-hold-timer" aria-label="Tempo restante">--:--</div>' +
        '<div class="checkout-hold-track"><div id="checkout-hold-bar" class="checkout-hold-bar"></div></div>' +
        '<p id="checkout-hold-message" class="checkout-hold-message"></p>' +
        '<p id="checkout-hold-note" class="checkout-hold-note" hidden></p>' +
        '<button type="button" id="checkout-hold-retry" class="btn btn-outline btn-block btn-sm checkout-hold-retry" hidden>Tentar novamente</button>';
      var target = doc.getElementById('checkout-payment-status') || doc.getElementById('btn-close-pay-modal');
      card.insertBefore(panel, target || null);
    }
    return panel;
  }

  function setHoldText(id, text) {
    var node = doc.getElementById(id);
    if (node) node.textContent = text || '';
  }

  function formatTimer(seconds) {
    var n = Math.max(0, Math.floor(Number(seconds) || 0));
    var m = Math.floor(n / 60);
    var s = n % 60;
    return String(m).padStart(2, '0') + ':' + String(s).padStart(2, '0');
  }

  function clearHoldTimer() {
    if (HOLD.timer) {
      global.clearInterval(HOLD.timer);
      HOLD.timer = null;
    }
  }

  function startHoldTimer(seconds) {
    clearHoldTimer();
    HOLD.seconds = Math.max(0, Math.floor(Number(seconds) || 0));
    setHoldText('checkout-hold-timer', formatTimer(HOLD.seconds));
    HOLD.timer = global.setInterval(function () {
      if (HOLD.seconds > 0) HOLD.seconds -= 1;
      setHoldText('checkout-hold-timer', formatTimer(HOLD.seconds));
      /* O relógio local é apenas visual: ao zerar, o backend decide. */
      if (HOLD.seconds <= 0) refreshHold(true);
    }, 1000);
  }

  function renderHold(view) {
    var panel = holdPanel();
    if (!panel || !view) return;
    var state = String(view.state || HOLD.lastState || 'draft');
    HOLD.lastState = state;
    HOLD.orderId = view.order_id || HOLD.orderId;
    HOLD.expiresAt = view.expires_at || null;

    var label = {
      draft: 'Aguardando confirmação',
      active: 'Reserva ativa',
      expired: 'Prazo encerrado',
      released: 'Reserva liberada',
      confirmed: 'Reserva confirmada',
      checked_in: 'Check-in realizado',
      checked_out: 'Check-out realizado'
    }[state] || state;
    var badge = doc.getElementById('checkout-hold-state');
    if (badge) {
      badge.textContent = label;
      badge.className = 'checkout-hold-state checkout-hold-state--' + state;
    }

    var seconds = Number(view.seconds_remaining || 0);
    var total = Number(view.hold_minutes || 10) * 60;
    var bar = doc.getElementById('checkout-hold-bar');
    if (bar) {
      var ratio = state === 'active' ? Math.max(0, Math.min(1, seconds / total)) : (state === 'draft' ? 1 : 0);
      bar.style.width = (ratio * 100).toFixed(2) + '%';
      bar.className = 'checkout-hold-bar checkout-hold-bar--' + state;
    }

    var reason = view.reason || (state === 'active' ? 'STARTED' : state.toUpperCase());
    setHoldText('checkout-hold-message', holdMessage(reason, view.message));

    if (state === 'active') {
      startHoldTimer(seconds);
    } else {
      clearHoldTimer();
      setHoldText('checkout-hold-timer', state === 'draft' ? '--:--' : '00:00');
    }

    var note = doc.getElementById('checkout-hold-note');
    if (note) {
      if (state === 'active' && !ENABLED) {
        note.textContent = PROVISIONAL_MESSAGE;
        note.hidden = false;
      } else {
        note.hidden = true;
      }
    }

    var retry = doc.getElementById('checkout-hold-retry');
    if (retry) {
      var canRetry = state === 'expired' || state === 'released' || view.available === false;
      retry.hidden = !canRetry;
      retry.onclick = canRetry ? function () { confirmFinalStep(null); } : null;
    }

    var unitNote = doc.getElementById('checkout-hold-unit-note');
    if (unitNote) unitNote.remove();
    if (view.unit_assignment_pending && state !== 'draft') {
      unitNote = doc.createElement('p');
      unitNote.id = 'checkout-hold-unit-note';
      unitNote.className = 'checkout-hold-note';
      unitNote.textContent = 'A unidade física será atribuída manualmente pela Administração. Nenhum quarto foi escolhido pelo navegador.';
      var msg = doc.getElementById('checkout-hold-message');
      if (msg && msg.parentNode) msg.parentNode.insertBefore(unitNote, msg.nextSibling);
    }

    writeHold({
      orderId: HOLD.orderId,
      state: state,
      reservationId: view.reservation_id || null,
      expiresAt: HOLD.expiresAt,
      secondsRemaining: seconds,
      bookingMode: view.booking_mode || null,
      checkedAt: new Date().toISOString()
    });
  }

  async function refreshHold(silent) {
    var record = readHold();
    var orderId = HOLD.orderId || (record && record.orderId);
    if (!orderId) return null;
    try {
      var view = await callRpc(HOLD_FUNCTIONS.get, { p_order_id: orderId });
      if (!view) return null;
      renderHold(view);
      if (!silent) openModal();
      return view;
    } catch (err) {
      if (!silent) {
        openModal();
        showStatus(err && err.message ? err.message : 'Não foi possível consultar a reserva.', true, false);
      }
      return null;
    }
  }

  function setBusy(button, busy) {
    if (!button) return;
    button.disabled = busy;
    if (busy) {
      button.setAttribute('data-checkout-label', button.textContent);
      button.textContent = 'Gerando cobrança segura…';
    } else {
      var original = button.getAttribute('data-checkout-label');
      button.textContent = original || 'Prosseguir para Pagamento Seguro →';
      button.removeAttribute('data-checkout-label');
    }
  }

  /* Cria a cobrança e redireciona para o gateway. Recebe o corpo já
     montado por confirmFinalStep ({ nsu, payload, payment,
     session_token, lock }) — sem order_id, sem pedido criado. */
  async function startCheckout(button, chargeBody) {
    if (!ENABLED || IN_FLIGHT) return false;
    if (!chargeBody || !chargeBody.nsu) return false;
    IN_FLIGHT = true;
    setBusy(button, true);
    try {
      var charge = await requestCharge(chargeBody);
      var url = chargeUrl(charge);
      if (!url) throw new Error('A cobrança não retornou uma URL segura de checkout.');

      /* Guarda SÓ o NSU + o estado da cobrança (não há pedido ainda).
         Depois da confirmação, o pedido confirmado pode ser guardado
         aqui com orderId/orderCode — nunca antes. */
      writeCheckoutNsu(chargeBody.nsu);
      writeCheckout({
        nsu: chargeBody.nsu,
        orderNsu: charge.nsu || charge.orderNsu || chargeBody.nsu,
        reference: charge.reference || charge.gateway_reference || null,
        amountCents: charge.amountCents || null,
        chargeStatus: charge.status || 'awaiting_payment',
        expiresAt: charge.expiresAt || null,
        paid: false,
        createdAt: new Date().toISOString()
      });

      /* A transição fica tempo suficiente para ser lida antes da
         tela preta da InfinitePay. Redirecionamento não é
         confirmação: o status pago só vem do backend. */
      await waitForTransitionReadTime();
      global.location.assign(url);
      return true;
    } catch (err) {
      openModal();
      setTransitionCloseVisible(true);
      showStatus(err && err.message ? err.message : 'Não foi possível iniciar o pagamento.', true, false);
      return false;
    } finally {
      IN_FLIGHT = false;
      setBusy(button, false);
    }
  }

  /* Texto devolvido pelo backend. O retorno da URL nunca é confirmação. */
  function interpretStatus(result) {
    if (!result) return { paid: false, message: STATUS_LABEL.error, isError: true };
    var paid = result.paid === true;
    var status = String(result.status || '');
    return {
      paid: paid,
      message: paid ? STATUS_LABEL.paid : (STATUS_LABEL[status] || STATUS_LABEL.awaiting_payment),
      isError: status === 'error' || status === 'payment_failed',
      isSuccess: paid
    };
  }

  /* O retorno do gateway NÃO volta mais para o resumo (Decisão 75):
     vai para a Minha Conta, com order_nsu na URL. O checkReturnStatus
     antigo (que consultava app_bdc2027_infinitepay_get_status com
     orderId) foi removido — o status agora é por NSU e vive na Minha
     Conta (cliente-area.js), via requestStatus(nsu). */

  /* OS 84707 (reescrito 11/12/2026 — fluxo pós-pagamento): o clique
     final NÃO cria pedido nem hold. Ele valida o carrinho, gera o NSU,
     monta a cobrança ({ nsu, payload, payment, session_token, lock }) e
     redireciona para o gateway. O pedido só nasce depois que o gateway
     confirmar (Edge Function, service role). Com ENABLED=false não há
     cobrança nem redirecionamento: só a mensagem provisória, na página
     (sem abrir o modal). A trava
     de seleção de quarto (10 min) continua valendo e expira sozinha. */
  async function confirmFinalStep(button) {
    if (HOLD.busy) return false;
    /* Ficha dos participantes (auditoria de nomes, 12/12/2026): este
       clique é interceptado em fase de captura (bindFinalButton), então
       o handler do botão no resumo.js — onde a validação morava — nunca
       roda no caminho do gateway. Sem esta chamada, comprar N ingressos
       sem nomear ninguém passava e o pedido nascia com 1 participante
       para N ingressos. A validação é a mesma do resumo (erro no card +
       rolagem até a ficha) e roda antes de montar o payload; o backend
       recusa do mesmo jeito no quote, como segunda trava. */
    var validate = global.BC_RESUMO_VALIDATE;
    if (validate) {
      if (typeof validate.participants === 'function' && !validate.participants()) return false;
      if (typeof validate.busBoarding === 'function' && !validate.busBoarding()) return false;
      if (typeof validate.roomCompanions === 'function' && !validate.roomCompanions()) return false;
      if (typeof validate.roomShareGate === 'function' && !validate.roomShareGate()) return false;
    }
    HOLD.busy = true;
    if (!ENABLED) {
      HOLD.busy = false;
      /* Gateway desligado (regra dura, 10/12/2026: nada é registrado
         antes da confirmação do pagamento): NÃO abrir o modal
         "Reserva Pronta para Pagamento!" — ele afirmaria que o pedido
         foi registrado ("vinculados com sucesso") sem nenhum pagamento
         ter acontecido. A mensagem provisória fica na página, no
         painel de pagamento: como aviso acima dos valores da prévia
         (sem apagá-los — correção de Max, 11/12/2026), com rolagem
         até ele, para deixar claro. O modal só abre no caminho
         com o gateway ligado (redirecionamento real ao pagamento). */
      showProvisionalNotice();
      var panel = paymentPanel();
      if (panel && typeof panel.scrollIntoView === 'function') {
        try { panel.scrollIntoView({ behavior: 'smooth', block: 'center' }); } catch (e) {}
      }
      return false;
    }
    if (button) {
      setBusy(button, true);
      button.textContent = 'Gerando cobrança segura…';
    }
    /* Transição neutra (Max, 14/12/2026): abre já no clique válido,
       antes de gerar o link, para a pessoa saber que será
       direcionada à tela preta da InfinitePay. Ela NÃO afirma
       registro nem pagamento: nada é registrado antes da confirmação
       do gateway. O redirect espera o tempo mínimo de leitura. */
    openModal();
    setTransitionCloseVisible(false);
    try {
      await waitForModalPaint();
      var state = global.BC_SALE_STATE ? global.BC_SALE_STATE.getState() : {};
      var user = global.BC_SALE_STATE && typeof global.BC_SALE_STATE.getCurrentUser === 'function'
        ? await global.BC_SALE_STATE.getCurrentUser()
        : null;
      fillBuyerSummary(state, user);
      var payload = buildOrderPayload(state, user);
      assertReady(payload, user);

      /* NSU da cobrança (Decisão 73): gerado aqui, guardado em
         sessionStorage e enviado como order_nsu — chave de
         idempotência. Reutiliza o NSU guardado se o carrinho não
         mudou desde a última tentativa, para não criar dois links. */
      var nsu = readCheckoutNsu();
      var fingerprint = cartFingerprint(payload, user && user.id);
      var stored = readCheckout();
      if (!nsu || !stored || stored.fingerprint !== fingerprint) {
        nsu = generateNsu();
      }
      writeCheckoutNsu(nsu);
      writeCheckout({ nsu: nsu, fingerprint: fingerprint, chargeStatus: 'awaiting_payment', paid: false, createdAt: new Date().toISOString() });

      /* Token da sessão + registro da trava de seleção de quarto: a
         confirmação adota a trava. A unidade escolhida na pousada vai
         dentro do lock. */
      var sessionToken = null;
      try { sessionToken = sessionStorage.getItem('bdc2027_session_token'); } catch (e) {}
      if (sessionToken) payload.session_token = sessionToken;
      var lock = null;
      try { lock = JSON.parse(sessionStorage.getItem('bdc2027_room_selection_lock') || 'null'); } catch (e) { lock = null; }
      if (lock && state.lodging && state.lodging.unitId && !lock.unitId) lock.unitId = state.lodging.unitId;
      if (lock && state.lodging && state.lodging.unitId && !lock.unit_id) lock.unit_id = state.lodging.unitId;

      var plan = currentPlan();
      var chargeBody = buildChargeBody({
        nsu: nsu,
        payload: payload,
        payment: plan,
        session_token: sessionToken,
        lock: lock
      });

      await startCheckout(button, chargeBody);
      return true;
    } catch (err) {
      openModal();
      setTransitionCloseVisible(true);
      showStatus(err && err.message ? err.message : 'Não foi possível iniciar o pagamento.', true, false);
      return false;
    } finally {
      HOLD.busy = false;
      if (button) setBusy(button, false);
    }
  }

  var finalButtonBound = false;
  function bindFinalButton() {
    /* Idempotente: a soft-nav re-inicializa o pagamento a cada entrada
       no resumo (o DOM é trocado); sem esta trava, cada entrada
       somaria um listener e o clique dispararia N cobranças. */
    if (finalButtonBound) return;
    finalButtonBound = true;
    doc.addEventListener('click', function (e) {
      var target = e.target && e.target.closest ? e.target.closest('#btn-proceed-payment') : null;
      if (!target) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      confirmFinalStep(target);
    }, true);
  }

  function bindHoldSync() {
    /* DESATIVADO (11/12/2026 — fluxo pós-pagamento): o polling do hold
       pré-pagamento não faz mais sentido — não há pedido nem hold antes
       do pagamento. A trava de seleção de quarto continua sendo gerida
       por hospedagem.js/auth-state.js e expira sozinha. Função mantida
       como no-op para não quebrar chamadores; não faz polling nenhum. */
    return;
  }

  function init() {
    bindFinalButton();
    bindHoldSync();
    renderPaymentSelector();
    refreshPreview().catch(function (err) {
      setPreviewText((err && err.message) ? err.message : 'Não foi possível consultar o plano de pagamento.', true);
    });
    /* Sem verificação de retorno aqui: o retorno do gateway vai para a
       Minha Conta (Decisão 75), com order_nsu na URL — não para o
       resumo. Sem restauração de hold: não há hold pré-pagamento. */
  }

  if (doc.readyState === 'loading') {
    doc.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }

  global.BC_CHECKOUT_PAYMENT = {
    /* Re-init para a soft-nav: o painel é remontado no DOM novo a
       cada entrada no resumo; bindFinalButton é idempotente. */
    init: init,
    isEnabled: function () { return ENABLED; },
    buildOrderPayload: buildOrderPayload,
    cartFingerprint: cartFingerprint,
    buildChargeRequest: buildChargeRequest,
    buildChargeBody: buildChargeBody,
    buildStatusBody: buildStatusBody,
    generateNsu: generateNsu,
    validatePayload: assertReady,
    interpretStatus: interpretStatus,
    functions: FUNCTIONS,
    holdFunctions: HOLD_FUNCTIONS,
    planFunctions: PLAN_FUNCTIONS,
    chargeFunction: CHARGE_FUNCTION,
    refreshPreview: refreshPreview,
    requestStatus: requestStatus,
    requestCharge: requestCharge,
    storageKey: ORDER_STORAGE_KEY,
    nsuStorageKey: NSU_STORAGE_KEY,
    holdStorageKey: HOLD_STORAGE_KEY,
    provisionalMessage: PROVISIONAL_MESSAGE,
    transitionMinMs: TRANSITION_MIN_MS,
    startHold: confirmFinalStep,
    refreshHold: refreshHold
  };
})(typeof window !== 'undefined' ? window : this, document);
