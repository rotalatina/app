/* ============================================================
   INFINITEPAY — ADAPTADOR DA ÚLTIMA ETAPA DO CHECKOUT
   Bachatas do Caribe 2027 — OS 84701
   ------------------------------------------------------------
   Escopo: somente resumo.html (etapa 4 de 4). Nenhuma chave,
   token, valor ou segredo fica neste arquivo. Desde a OS 84719 as
   modalidades vêm das RPCs oficiais; o backend recalcula os valores.

   IMPORTANTE: ENABLED começa como false. Enquanto as Edge Functions
   do contrato não existirem e a calculadora OS 84695 não for
   homologada, o botão mantém o comportamento atual (modal de
   confirmação). Não há cobrança real neste estado.
   ============================================================ */
(function (global, doc) {
  'use strict';

  var ENABLED = false;
  var IN_FLIGHT = false;
  var UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

  var FUNCTIONS = {
    createCharge: 'app_bdc2027_infinitepay_create_charge',
    getStatus: 'app_bdc2027_infinitepay_get_status'
  };

  /* OS 84707: contrato publicado pelo backend. O bloqueio é criado apenas no
     clique final; consulta ao voltar usa a mesma ordem. O unit_id da unidade
     escolhida na pousada vai junto (08/12/2026): sem ele, a atribuição da
     unidade continua sendo do backend/Admin. */
  var HOLD_FUNCTIONS = {
    start: 'bdc2027_start_lodging_hold',
    get: 'bdc2027_get_lodging_hold'
  };

  /* OS 84719: contratos de plano de pagamento já aplicados no backend.
     Todo valor comercial vem destas RPCs; o navegador apenas formatada. */
  var PLAN_FUNCTIONS = {
    preview: 'bdc2027_preview_payment_plan',
    configure: 'bdc2027_configure_payment_plan'
  };
  var CHARGE_FUNCTION = 'app_bdc2027_infinitepay';

  var ORDER_STORAGE_KEY = 'bdc2027_checkout_order';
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
    var addons = [];
    (Array.isArray(st.addons) ? st.addons : []).forEach(function (item) {
      var code = String((item && (item.code || item.key)) || '').trim();
      if (!code) return;
      var qty = Number(item.quantity);
      addons.push({ code: code, quantity: Number.isFinite(qty) ? qty : 1 });
    });

    /* Quantidade de ingressos (escolhida no resumo) e ficha simples dos
       demais participantes. Só nome, celular e e-mail cruzam a fronteira;
       nenhum preço do navegador é enviado — o backend recalcula tudo. */
    var ticketCount = 1;
    if (global.BC_SALE_STATE && typeof global.BC_SALE_STATE.ticketCount === 'function') {
      ticketCount = global.BC_SALE_STATE.ticketCount(st);
    }
    var otherParticipants = [];
    (Array.isArray(st.participants) ? st.participants : []).forEach(function (p) {
      var name = String((p && p.full_name) || '').trim();
      if (!name) return;
      otherParticipants.push({
        full_name: name,
        email: String((p && p.email) || '').trim(),
        phone: String((p && p.phone) || '').trim()
      });
    });

    var lodging = null;
    var lodgingAddonQty = 0;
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
      /* No coletivo, uma vaga por pessoa hospedada (P): no Experience/
         Confort, a quantidade de ingressos; no Essencial/Monte, o maior
         entre ingressos e unidades do adicional Hospedagem. No privativo,
         o quarto é inteiro e a ocupação continua sendo a capacidade. */
      var bookingMode = lod.bookingMode || (lod.mode === 'privativo' ? 'private' : 'shared');
      var lodgingPeople = ticketCount;
      if (global.BC_SALE_STATE) {
        if (typeof global.BC_SALE_STATE.lodgingCoveredPersons === 'function') {
          try { lodgingPeople = global.BC_SALE_STATE.lodgingCoveredPersons(st); } catch (e) {}
        }
        if (typeof global.BC_SALE_STATE.lodgingAddonQty === 'function') {
          try { lodgingAddonQty = global.BC_SALE_STATE.lodgingAddonQty(st) || 0; } catch (e) {}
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

    /* Acompanhantes de quarto da compradora (só quarto privativo): vivem
       só no payload até a confirmação do pagamento — o código do quarto
       só nasce depois. Cards vazios (vaga não usada) não entram. */
    var roomCompanions = [];
    if (lodging && lodging.booking_mode === 'private') {
      (Array.isArray(st.roomCompanions) ? st.roomCompanions : []).forEach(function (c) {
        var name = String((c && c.full_name) || '').trim();
        var email = String((c && c.email) || '').trim();
        if (!name || !email) return;
        roomCompanions.push({
          full_name: name,
          email: email,
          phone: String((c && c.phone) || '').trim()
        });
      });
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
    if (roomCompanions.length) orderPayload.room_companions = roomCompanions;
    if (roomShareCode) orderPayload.room_share_code = roomShareCode;
    return orderPayload;
  }

  /* Dedução do quarto compartilhado exibida no resumo/modal: vem da RPC
     de validação guardada no estado (discount_per_ticket × ingressos).
     Zero sem código validado, com quarto próprio ou quando o pacote mudou
     depois da validação. O total final cobrado vem do servidor. */
  function roomShareDiscount(state) {
    var st = state || {};
    var v = st.roomShareValidated;
    if (!v || !v.code) return 0;
    if (st.lodging && st.lodging.innId) return 0;
    if (v.packageCode && st.packageCode && String(v.packageCode) !== String(st.packageCode)) return 0;
    var per = Number(v.discountPerTicket) || 0;
    if (per <= 0) return 0;
    var n = 1;
    if (global.BC_SALE_STATE && typeof global.BC_SALE_STATE.ticketCount === 'function') {
      try { n = global.BC_SALE_STATE.ticketCount(st); } catch (e) { n = 1; }
    }
    return per * n;
  }

  /* Corpo enviado à criação de cobrança: sem valor, sem e-mail, sem NSU. */
  function buildChargeRequest(orderId) {
    return { orderId: String(orderId || '').trim() };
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
      rc: payload.room_companions || []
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

  function assertReady(payload, user) {
    if (!payload.package_code) throw new Error('Escolha um pacote antes de continuar.');
    if (!user || !user.email) throw new Error('Entre na sua conta para finalizar a compra.');
    if (!payload.buyer.full_name) throw new Error('Informe seu nome completo na sua conta.');

    var seenCodes = {};
    payload.addons.forEach(function (a) {
      if (!a.code) throw new Error('Há um adicional sem código válido no carrinho.');
      if (!Number.isInteger(a.quantity) || a.quantity < 1 || a.quantity > 99) {
        throw new Error('Quantidade inválida para o adicional ' + a.code + '.');
      }
      if (seenCodes[a.code]) throw new Error('O adicional ' + a.code + ' está duplicado no carrinho.');
      seenCodes[a.code] = true;
    });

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
  }

  async function ensureOrder(payload, user) {
    /* Regra de Max (10/12/2026): nada é registrado sem o gateway confirmar
       o pagamento. Enquanto o gateway estiver desligado (ENABLED=false),
       nenhum pedido pode ser criado — nem na prévia do resumo, nem no
       Prosseguir. Quando o gateway for ligado, a criação do pedido tem
       que acontecer DEPOIS da confirmação do pagamento (webhook), e não
       voltar para antes da cobrança. */
    if (!ENABLED) throw new Error(PROVISIONAL_MESSAGE);
    var existing = readCheckout();
    var fingerprint = cartFingerprint(payload, user.id);
    if (existing && existing.orderId && existing.fingerprint === fingerprint) {
      return existing;
    }

    var supa = client();
    if (!supa) throw new Error('Cliente de acesso indisponível.');

    var res = await supa.rpc('bdc2027_place_order', { p_payload: payload });
    if (res.error) throw new Error(res.error.message || 'Não foi possível registrar o pedido.');
    var order = res.data;
    if (!order || !order.order_id) throw new Error('O pedido não retornou um identificador válido.');
    if (order.status !== 'pending_payment') throw new Error('O pedido não está pronto para pagamento.');

    /* price_pending não impede a etapa final: a RPC de bloqueio revalida a
       disponibilidade e devolve PRICE_PENDING quando a tarifa ainda não foi
       homologada. O carrinho permanece intacto para nova tentativa. */
    return writeCheckout({
      orderId: order.order_id,
      code: order.code,
      fingerprint: fingerprint,
      backendTotal: order.total,
      status: order.status,
      pricePending: order.price_pending === true,
      createdAt: new Date().toISOString()
    });
  }

  /* OS 84719: chamada de cobrança pelo contrato real do backend.
     Nenhuma chave secreta é usada: apenas o JWT da sessão e a chave
     publishable pública, já presente na configuração da vitrine. */
  async function requestCharge(orderId, method, installments) {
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
        body: JSON.stringify({
          order_id: String(orderId || '').trim(),
          method: method === 'card' ? 'card' : 'pix',
          installments: Number(installments) || 1
        })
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

  async function requestStatus(orderId) {
    var supa = client();
    if (!supa || !supa.functions || typeof supa.functions.invoke !== 'function') return null;
    var res = await supa.functions.invoke(FUNCTIONS.getStatus, {
      body: buildChargeRequest(orderId)
    });
    if (res.error) return null;
    return res.data || null;
  }

  function statusNode() {
    var modal = doc.getElementById('payment-redirect-modal');
    if (!modal) return null;
    var card = modal.querySelector('.flow-modal-card') || modal;
    var node = doc.getElementById('checkout-payment-status');
    if (!node) {
      node = doc.createElement('div');
      node.id = 'checkout-payment-status';
      node.className = 'flow-alert';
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
    node.className = 'flow-alert' + (isError ? ' flow-alert--error' : (isSuccess ? ' flow-alert--success' : ''));
    node.hidden = false;
  }

  function openModal() {
    var modal = doc.getElementById('payment-redirect-modal');
    if (modal) modal.style.display = 'flex';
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
    if (nameSpan && name) nameSpan.textContent = name;
    if (emailSpan && email) emailSpan.textContent = email;
    if (totalSpan && global.BC_SALE_STATE && typeof global.BC_SALE_STATE.calculateTotal === 'function') {
      try {
        /* Total exibido com a dedução do código validado (o total final
           cobrado vem do servidor — place_order). */
        var shownTotal = global.BC_SALE_STATE.calculateTotal(st) - roomShareDiscount(st);
        totalSpan.textContent = 'R$ ' + shownTotal.toLocaleString('pt-BR');
      } catch (e) {}
    }
  }

  /* ------------------------------------------------------------------
     OS 84719: seletor de modalidade. Nenhum valor é calculado aqui.
     A prévia é sempre buscada via bdc2027_preview_payment_plan.
     ------------------------------------------------------------------ */
  function paymentPanel() {
    var panel = doc.getElementById('checkout-payment-plan');
    if (!panel) {
      panel = doc.createElement('div');
      panel.id = 'checkout-payment-plan';
      panel.className = 'flow-payment-plan';
      panel.setAttribute('role', 'group');
      panel.setAttribute('aria-label', 'Forma de pagamento');
      panel.style.cssText = 'background:#071f2b;border:1.5px solid rgba(63,184,176,0.25);border-radius:20px;padding:1.5rem;box-shadow:0 10px 30px rgba(0,0,0,0.5);margin-bottom:1.5rem;';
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

  function setPreviewText(message, isError) {
    var node = doc.getElementById('checkout-plan-preview');
    if (!node) return;
    node.textContent = message || '';
    node.style.color = isError ? '#FCA5A5' : 'var(--muted)';
  }

  function renderServerPreview(view) {
    var node = doc.getElementById('checkout-plan-preview');
    if (!node || !view) return;
    var deadline = String(view.deadline || '—');
    var iso = /^(\d{4})-(\d{2})-(\d{2})$/.exec(deadline);
    if (iso) deadline = iso[3] + '/' + iso[2] + '/' + iso[1];
    var surcharge = Number(view.surcharge) || 0;
    var rows = [
      ['Valor original', formatMoney(view.base_total)],
      ['Acréscimo', surcharge > 0 ? formatMoney(view.surcharge) + ' (taxa única informada pelo servidor)' : 'Sem acréscimo'],
      ['Total', formatMoney(view.total)],
      ['Quantidade de parcelas', String(view.installments == null ? '—' : view.installments)],
      ['Valor por parcela', formatMoney(view.amount_per_installment)],
      ['Última parcela ajustada', formatMoney(view.last_installment)],
      ['Prazo de quitação', deadline],
      ['Limite máximo', String(view.max_installments == null ? '—' : view.max_installments)]
    ];
    node.innerHTML = '<div style="margin-top:1rem;padding:1rem;border-radius:12px;background:rgba(4,9,21,0.7);border:1px solid rgba(244,196,0,0.25);font-size:0.82rem;color:var(--muted);line-height:1.7;">' +
      '<div style="font-weight:800;color:var(--gold);margin-bottom:0.4rem;">Valores oficiais do servidor</div>' +
      rows.map(function (row) {
        return '<div style="display:flex;justify-content:space-between;gap:1rem;"><span>' + row[0] + '</span><strong style="color:#FFF;text-align:right;">' + row[1] + '</strong></div>';
      }).join('') +
      '</div>';
  }

  function updateInstallmentOptions(key, selected, max) {
    var select = doc.getElementById('checkout-installments');
    var wrap = doc.getElementById('checkout-installments-wrap');
    if (!select || !wrap) return;
    var limit = Number(max);
    if (!Number.isInteger(limit) || limit < 1) limit = key === 'card' ? 12 : 6;
    if (key === 'card' && limit > 12) limit = 12;
    if (key === 'pix-cash') {
      wrap.hidden = true;
      select.innerHTML = '<option value="1">1 parcela (à vista)</option>';
      select.value = '1';
      return;
    }
    wrap.hidden = false;
    var from = key === 'pix-installments' ? 2 : 1;
    if (limit < from) limit = from;
    var html = '';
    for (var i = from; i <= limit; i++) {
      html += '<option value="' + i + '">' + i + 'x</option>';
    }
    select.innerHTML = html;
    var chosen = Number(selected);
    if (!Number.isFinite(chosen) || chosen < from || chosen > limit) chosen = from;
    select.value = String(chosen);
  }

  function renderPaymentSelector() {
    var panel = paymentPanel();
    if (!panel) return;
    var plan = currentPlan();
    var key = planKey(plan);
    var option = function (value, label, description, checked) {
      return '<label style="display:flex;align-items:flex-start;gap:0.75rem;padding:0.75rem;border:1px solid rgba(255,255,255,0.08);border-radius:12px;cursor:pointer;margin-bottom:0.5rem;">' +
        '<input type="radio" name="bdc2027-payment-method" value="' + value + '"' + (checked ? ' checked' : '') + ' style="margin-top:0.2rem;accent-color:#3FB8B0;">' +
        '<span><strong style="display:block;color:#FFF;font-size:0.9rem;">' + label + '</strong>' +
        '<small style="color:var(--muted);font-size:0.75rem;">' + description + '</small></span></label>';
    };
    panel.innerHTML =
      '<h3 style="font-size:1.05rem;font-weight:800;color:#FFF;margin:0 0 0.25rem;">Forma de pagamento</h3>' +
      '<p style="font-size:0.78rem;color:var(--muted);margin:0 0 1rem;">Escolha abaixo. Os valores são consultados no servidor a cada alteração.</p>' +
      option('pix-cash', 'Pix à vista', 'Pagamento integral, sem acréscimo.', key === 'pix-cash') +
      option('pix-installments', 'Pix parcelado — Rota Latina', 'Parcelas independentes com acréscimo único informado pelo servidor; quitação até 11/05/2027.', key === 'pix-installments') +
      option('card', 'Cartão de crédito', 'Até 12x, sem acréscimo de 1%.', key === 'card') +
      '<div id="checkout-installments-wrap" style="margin-top:0.75rem;font-size:0.82rem;color:var(--muted);"' + (key === 'pix-cash' ? ' hidden' : '') + '>' +
        '<label for="checkout-installments">Parcelas </label>' +
        '<select id="checkout-installments" style="background:#040915;color:#FFF;border:1px solid rgba(63,184,176,0.4);border-radius:8px;padding:0.35rem 0.5rem;margin-top:0.35rem;"></select>' +
      '</div>' +
      '<div id="checkout-plan-preview" role="status" aria-live="polite" style="font-size:0.8rem;color:var(--muted);margin-top:0.75rem;">Selecione uma modalidade para consultar os valores oficiais.</div>';

    updateInstallmentOptions(key, plan.installments, key === 'card' ? 12 : 6);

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
        updateInstallmentOptions(nextKey, nextPlan.installments, nextKey === 'card' ? 12 : 6);
        setPreviewText('Consultando valores oficiais no servidor…', false);
        refreshPreview().catch(function (err) {
          setPreviewText((err && err.message) ? err.message : 'Não foi possível consultar o plano de pagamento.', true);
        });
      });
    });

    var select = doc.getElementById('checkout-installments');
    if (select) {
      select.addEventListener('change', function () {
        var current = currentPlan();
        var chosen = Number(select.value);
        savePlan(current.method, chosen);
        setPreviewText('Consultando valores oficiais no servidor…', false);
        refreshPreview().catch(function (err) {
          setPreviewText((err && err.message) ? err.message : 'Não foi possível consultar o plano de pagamento.', true);
        });
      });
    }
  }

  async function refreshPreview(existingOrder) {
    /* Gateway desligado (10/12/2026): sem pedido e sem prévia do servidor —
       só a mensagem provisória. A prévia precisa de um pedido (p_order_id)
       e o pedido só nasce depois da confirmação do pagamento. */
    if (!ENABLED) {
      setPreviewText(PROVISIONAL_MESSAGE, false);
      return null;
    }
    var plan = currentPlan();
    setPreviewText('Consultando valores oficiais no servidor…', false);
    var st = global.BC_SALE_STATE ? global.BC_SALE_STATE.getState() : {};
    var user = global.BC_SALE_STATE && typeof global.BC_SALE_STATE.getCurrentUser === 'function'
      ? await global.BC_SALE_STATE.getCurrentUser()
      : null;
    var payload = buildOrderPayload(st, user);
    assertReady(payload, user);
    var orderRecord = existingOrder || await ensureOrder(payload, user);
    var preview = await callRpc(PLAN_FUNCTIONS.preview, {
      p_order_id: orderRecord.orderId,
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

  async function startCheckout(button, existingOrder) {
    if (!ENABLED || IN_FLIGHT) return false;
    IN_FLIGHT = true;
    setBusy(button, true);
    try {
      var orderRecord = existingOrder;
      if (!orderRecord) {
        var state = global.BC_SALE_STATE ? global.BC_SALE_STATE.getState() : {};
        var user = global.BC_SALE_STATE && typeof global.BC_SALE_STATE.getCurrentUser === 'function'
          ? await global.BC_SALE_STATE.getCurrentUser()
          : null;
        var payload = buildOrderPayload(state, user);
        assertReady(payload, user);
        orderRecord = await ensureOrder(payload, user);
      }

      /* Configuração obrigatória: nenhuma chamada ao gateway acontece se a
         RPC oficial falhar ou não confirmar o plano escolhido. */
      var plan = currentPlan();
      var configured = await callRpc(PLAN_FUNCTIONS.configure, {
        p_order_id: orderRecord.orderId,
        p_method: plan.method,
        p_installments: plan.installments
      });
      if (configured && configured.ok === false) {
        throw new Error((configured.message || configured.error) || 'O servidor não confirmou o plano de pagamento.');
      }

      var charge = await requestCharge(orderRecord.orderId, plan.method, plan.installments);
      var url = chargeUrl(charge);
      if (!url) throw new Error('A cobrança não retornou uma URL segura de checkout.');

      writeCheckout(Object.assign({}, orderRecord, {
        orderNsu: charge.orderNsu || charge.nsu || null,
        reference: charge.reference || charge.gateway_reference || null,
        amountCents: charge.amountCents || null,
        chargeStatus: charge.status || 'awaiting_payment',
        expiresAt: charge.expiresAt || null,
        paid: false
      }));

      /* Redirecionamento não é confirmação: o status pago só vem do backend. */
      global.location.assign(url);
      return true;
    } catch (err) {
      openModal();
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

  async function checkReturnStatus() {
    if (!ENABLED) return false;
    var record = readCheckout();
    if (!record || !record.orderId || record.paid === true) return false;
    var result = await requestStatus(record.orderId);
    if (!result) return false;
    var view = interpretStatus(result);
    writeCheckout(Object.assign({}, record, {
      paid: view.paid,
      lastStatus: result.status || null,
      checkedAt: result.checkedAt || new Date().toISOString()
    }));
    openModal();
    showStatus(view.message, view.isError, view.isSuccess);
    return view.paid;
  }

  /* OS 84707: o clique final cria/renova o bloqueio no servidor. Com ENABLED
    =false não há cobrança nem redirecionamento: exibimos o cronômetro e a
    mensagem provisória exata. Nenhuma escolha do carrinho é alterada. */
  async function confirmFinalStep(button) {
    if (HOLD.busy) return false;
    HOLD.busy = true;
    /* Regra de Max (10/12/2026): com o gateway desligado, o Prosseguir só
       informa que o pagamento online ainda não está liberado — não cria
       pedido, reserva nem bloqueio. A trava de seleção de quarto (10 min)
       continua valendo e expira sozinha. */
    if (!ENABLED) {
      HOLD.busy = false;
      openModal();
      showStatus(PROVISIONAL_MESSAGE, false, false);
      return false;
    }
    if (button) {
      setBusy(button, true);
      button.textContent = 'Reservando hospedagem…';
    }
    openModal();
    setHoldText('checkout-hold-message', 'Verificando disponibilidade da hospedagem no servidor…');
    try {
      var state = global.BC_SALE_STATE ? global.BC_SALE_STATE.getState() : {};
      var user = global.BC_SALE_STATE && typeof global.BC_SALE_STATE.getCurrentUser === 'function'
        ? await global.BC_SALE_STATE.getCurrentUser()
        : null;
      fillBuyerSummary(state, user);
      var payload = buildOrderPayload(state, user);
      assertReady(payload, user);

      var orderRecord = await ensureOrder(payload, user);
      var sessionToken = null;
      try { sessionToken = sessionStorage.getItem('bdc2027_session_token'); } catch (e) {}
      /* A unidade escolhida na pousada vai para o bloqueio (08/12/2026):
         a trava de seleção é daquela unidade, e o hold adota a mesma.
         Sem unit_id (cadastro antigo, ou coletivo), o backend atribui. */
      var holdArgs = { p_order_id: orderRecord.orderId, p_session_token: sessionToken };
      var holdUnitId = (state.lodging && state.lodging.unitId) || null;
      if (!holdUnitId) {
        try {
          var lockRec = JSON.parse(sessionStorage.getItem('bdc2027_room_selection_lock') || 'null');
          if (lockRec && lockRec.unitId) holdUnitId = lockRec.unitId;
        } catch (e) {}
      }
      if (holdUnitId) holdArgs.p_unit_id = String(holdUnitId);
      var view = await callRpc(HOLD_FUNCTIONS.start, holdArgs);
      if (!view) throw new Error('O backend não retornou o estado da reserva.');

      var normalized = Object.assign({}, view, {
        order_id: view.order_id || orderRecord.orderId,
        state: view.available === false
          ? 'draft'
          : (view.already_confirmed ? 'confirmed' : 'active')
      });
      renderHold(normalized);
      if (view.available === false) return false;

      /* O bloqueio real adotou a trava de seleção: ela não vale mais. */
      try { sessionStorage.removeItem('bdc2027_room_selection_lock'); } catch (e) {}

      if (ENABLED) {
        await startCheckout(button, orderRecord);
      }
      return true;
    } catch (err) {
      renderHold({
        state: 'draft',
        order_id: HOLD.orderId,
        available: false,
        reason: 'UNAVAILABLE',
        message: err && err.message ? err.message : 'Não foi possível iniciar a reserva temporária.'
      });
      var note = doc.getElementById('checkout-hold-note');
      if (note) note.hidden = true;
      return false;
    } finally {
      HOLD.busy = false;
      if (button) setBusy(button, false);
    }
  }

  function bindFinalButton() {
    doc.addEventListener('click', function (e) {
      var target = e.target && e.target.closest ? e.target.closest('#btn-proceed-payment') : null;
      if (!target) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      confirmFinalStep(target);
    }, true);
  }

  function bindHoldSync() {
    if (typeof doc.addEventListener !== 'function') return;
    ['visibilitychange', 'focus', 'pageshow'].forEach(function (evt) {
      doc.addEventListener(evt, function () {
        if (doc.visibilityState === 'hidden') return;
        refreshHold(true);
      });
    });
    global.setInterval(function () {
      if (HOLD.lastState === 'active') refreshHold(true);
    }, 15000);
  }

  function init() {
    bindFinalButton();
    bindHoldSync();
    renderPaymentSelector();
    refreshPreview().catch(function (err) {
      setPreviewText((err && err.message) ? err.message : 'Não foi possível consultar o plano de pagamento.', true);
    });
    var record = readHold();
    if (record && record.orderId) {
      HOLD.orderId = record.orderId;
      /* Ao voltar ao resumo, sincroniza em silêncio: o resumo aparece
         primeiro e o modal de pagamento só abre no clique em Prosseguir.
         Antes, o refresh abria o modal na hora e o resumo nem aparecia. */
      refreshHold(true).catch(function () {});
    }
    if (ENABLED) checkReturnStatus();
  }

  if (doc.readyState === 'loading') {
    doc.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }

  global.BC_CHECKOUT_PAYMENT = {
    isEnabled: function () { return ENABLED; },
    buildOrderPayload: buildOrderPayload,
    buildChargeRequest: buildChargeRequest,
    validatePayload: assertReady,
    interpretStatus: interpretStatus,
    functions: FUNCTIONS,
    holdFunctions: HOLD_FUNCTIONS,
    planFunctions: PLAN_FUNCTIONS,
    chargeFunction: CHARGE_FUNCTION,
    refreshPreview: refreshPreview,
    storageKey: ORDER_STORAGE_KEY,
    holdStorageKey: HOLD_STORAGE_KEY,
    provisionalMessage: PROVISIONAL_MESSAGE,
    startHold: confirmFinalStep,
    refreshHold: refreshHold
  };
})(typeof window !== 'undefined' ? window : this, document);
