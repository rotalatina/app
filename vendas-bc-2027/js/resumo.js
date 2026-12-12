/* ============================================================
   RESUMO DO PEDIDO E AUTENTICAÇÃO — Bachatas do Caribe 2027
   ------------------------------------------------------------
   Consolidação de pedido, cálculo final e autenticação Supabase
   Auth garantindo integridade de dados e estado do comprador.
   ============================================================ */
(function () {
  'use strict';

  document.addEventListener('DOMContentLoaded', initResumo);

  async function initResumo() {
    var state = window.BC_SALE_STATE ? window.BC_SALE_STATE.getState() : {};

    if (!state.packageCode) {
      /* Pergunta 14 (Max, 11/12/2026): resumo aberto direto pelo link com
         o estado vazio — o ?codigo= se perdia no redirecionamento
         silencioso para o index. Quando há um código em jogo e nenhum
         aplicado, mostra o aviso para colar o código de novo em vez de
         redirecionar; sem código em jogo, redireciona como antes. */
      var lostCode = lostRoomShareCode(state);
      if (lostCode) {
        await enterRoomShareRecovery(state);
        return;
      }
      if (window.BC_SOFT_NAV && typeof window.BC_SOFT_NAV.navigate === 'function') {
        window.BC_SOFT_NAV.navigate('./index.html#formatos');
      } else {
        window.location.href = './index.html#formatos';
      }
      return;
    }

    /* Código do quarto compartilhado (?codigo=BDC-12345, link do convite):
       lê na entrada e guarda no estado — viaja no sessionStorage pelas
       páginas do fluxo. Só vale sem quarto próprio: com hospedagem
       escolhida o código não se aplica (o backend recusa lodging +
       room_share_code juntos). */
    state = readRoomShareCodeParam(state);

    // 1. Renderiza cabeçalho e stepper compartilhado
    if (window.BC_SALE_STATE && window.BC_SALE_STATE.renderFlowHeader) {
      window.BC_SALE_STATE.renderFlowHeader('flow-header-container', 'resumo', './adicionais.html');
    }

    // 2. Renderiza detalhamento completo do pedido
    renderOrderBreakdown(state);

    // 2b. Ficha dos demais participantes (a quantidade de ingressos nasce
    // no index, onde se escolhe o pacote — aqui ela só aparece no resumo)
    renderParticipants(state);

    // 2b2. Ônibus do comprador: embarque SP ou RJ (só quem tem direito
    // ao ônibus; os demais respondem dentro da própria ficha).
    renderBusBoarding(state);

    // 2c. Acompanhantes de quarto (só quarto privativo): quem vai dividir
    // o quarto com a compradora mas compra o ingresso em separado.
    renderRoomCompanions(state);

    // 2c2. Código do quarto compartilhado (acompanhante): campo + validação.
    renderRoomShareCode(state);

    // 2d. Re-render do resumo quando a forma de pagamento muda no painel
    // (o painel é criado por checkout-payment.js, depois deste init).
    bindPaymentPlanRerender();

    // 3. Verifica autenticação do comprador e renderiza o card correspondente
    await checkUserAndRenderAuthCard(state);

    // 3b. Código vindo do link do convite: com o e-mail da conta já
    // conhecido, valida de verdade agora (o resumo exige login).
    await autoValidateRoomShareCode();

    // 4. Modal de confirmação
    var closePayModal = document.getElementById('btn-close-pay-modal');
    if (closePayModal) {
      closePayModal.addEventListener('click', function () {
        var modal = document.getElementById('payment-redirect-modal');
        if (modal) modal.style.display = 'none';
      });
    }

    // 5. Contagem do resumo (Decisão 94): segue o tempo restante da trava
    // do quarto quando há uma; sem trava, 10 min e volta ao index zerando.
    startResumoCountdown();
  }

  /* UM RELÓGIO SÓ (Decisão 94, 10/12/2026): a contagem do resumo segue o
     tempo restante da TRAVA do quarto (expiresAt do registro em
     sessionStorage), e não mais o seu próprio prazo de 10 min desde a
     entrada no resumo. Com quarto privativo travado: ao entrar no resumo
     a trava ganha +10 min UMA vez (extensão no servidor, via
     BC_SALE_STATE.extendRoomSelectionLock) e o relógio passa a contar o
     tempo restante da trava já estendida (15 + 10 = 25 min desde a
     seleção, no máximo). Sem trava (só ingresso, ou coletivo sem unidade
     travada): mantém a regra atual — 10 min desde a entrada no resumo e
     volta ao index zerando tudo ao expirar. Se a trava expirar ENQUANTO
     o cliente está no resumo, NÃO zera a venda: abre o modal de quarto
     expirado/vendido (showRoomLockExpiredModal). O prazo é um deadline,
     não um contador, para não parar em aba em segundo plano. Se o usuário
     sair do resumo (voltar), o intervalo se encerra sozinho ao não achar
     mais o elemento na página; ao voltar ao resumo, recomeça. */
  var RESUMO_TIMEOUT_MS = 10 * 60 * 1000;
  var ROOM_LOCK_KEY = 'bdc2027_room_selection_lock';
  var SESSION_TOKEN_KEY = 'bdc2027_session_token';
  /* Trava expirada no resumo (modal aberto ou fechado pelo X): clicar na
     contagem reabre o modal, para o cliente não ficar preso no 00:00 sem
     caminho. */
  var resumoLockExpired = false;
  var resumoCountdownReopenBound = false;
  function readRoomLockRecord() {
    try {
      var raw = sessionStorage.getItem(ROOM_LOCK_KEY);
      var lock = raw ? JSON.parse(raw) : null;
      return (lock && lock.lockId) ? lock : null;
    } catch (e) { return null; }
  }
  /* A trava é da venda atual? Quarto privativo e mesma unidade (ou mesmo
     tipo, no cadastro antigo sem unidade). Trava de outra venda/quarto
     não comanda o relógio do resumo. */
  function roomLockMatchesSale(lock, state) {
    var lod = state && state.lodging;
    if (!lock || !lod || !lod.innId || lod.mode !== 'privativo') return false;
    if (lock.unitId && lod.unitId) return String(lock.unitId) === String(lod.unitId);
    if (lock.roomId && lod.roomId) return String(lock.roomId) === String(lod.roomId);
    return false;
  }
  function formatResumoMMSS(ms) {
    var s = Math.max(0, Math.ceil(ms / 1000));
    return String(Math.floor(s / 60)).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0');
  }
  function startResumoCountdown() {
    if (typeof window !== 'undefined' && window.__resumoCountdownTimer) {
      clearInterval(window.__resumoCountdownTimer);
      window.__resumoCountdownTimer = null;
    }
    resumoLockExpired = false;
    var state = freshState();
    var lock = readRoomLockRecord();
    var clock = { deadline: Date.now() + RESUMO_TIMEOUT_MS, lockMode: false };
    if (lock && lock.expiresAt && roomLockMatchesSale(lock, state)) {
      var expiresMs = new Date(lock.expiresAt).getTime();
      clock.lockMode = true;
      clock.deadline = expiresMs > Date.now() ? expiresMs : Date.now();
      if (expiresMs > Date.now()) {
        /* +10 min na tela de pagamento, uma vez por trava: a extensão
           atualiza o registro local (e o deadline aqui) quando volta do
           servidor; se falhar, o relógio segue o expiresAt atual. */
        if (window.BC_SALE_STATE && typeof window.BC_SALE_STATE.extendRoomSelectionLock === 'function') {
          try {
            window.BC_SALE_STATE.extendRoomSelectionLock().then(function (res) {
              if (res && res.extended === true && res.expires_at) {
                clock.deadline = new Date(res.expires_at).getTime();
              }
            }).catch(function () {});
          } catch (e) {}
        }
      }
    }
    function tick() {
      var node = document.getElementById('resumo-countdown');
      if (!node) {
        /* Saiu do resumo (voltar/navegação): para o intervalo. */
        if (window.__resumoCountdownTimer) {
          clearInterval(window.__resumoCountdownTimer);
          window.__resumoCountdownTimer = null;
        }
        return;
      }
      if (!resumoCountdownReopenBound) {
        resumoCountdownReopenBound = true;
        node.addEventListener('click', function () {
          if (resumoLockExpired) showRoomLockExpiredModal();
        });
      }
      var remaining = Math.max(0, clock.deadline - Date.now());
      var timeNode = document.getElementById('resumo-countdown-time');
      if (timeNode) timeNode.textContent = formatResumoMMSS(remaining);
      if (remaining <= 0) {
        if (window.__resumoCountdownTimer) {
          clearInterval(window.__resumoCountdownTimer);
          window.__resumoCountdownTimer = null;
        }
        if (clock.lockMode) onRoomLockExpired();
        else resetResumoAndGoHome();
      }
    }
    window.__resumoCountdownTimer = setInterval(tick, 1000);
    tick();
  }

  function onRoomLockExpired() {
    resumoLockExpired = true;
    var node = document.getElementById('resumo-countdown');
    if (node) {
      node.style.cursor = 'pointer';
      node.title = 'Toque para ver as opções do quarto';
    }
    showRoomLockExpiredModal();
  }

  /* Modal automático quando a trava expira no resumo (Decisão 94):
     consulta a disponibilidade ATUAL do quarto antes de decidir a
     mensagem — quarto ainda livre: "O prazo para concluir expirou" +
     "Travar este quarto novamente"; quarto vendido: "Outra pessoa pagou
     por este quarto antes de você". Nos dois casos sugere OUTRO quarto da
     MESMA pousada, mesmo preço/vagas, para escolher ali mesmo — sem
     perder o pacote e os adicionais já escolhidos (só a hospedagem é
     trocada; o resto da venda não é tocado). Fechar o modal (X) só fecha:
     a contagem fica em 00:00 e um toque nela reabre o modal. A
     confirmação final no servidor continua sendo a rede de segurança —
     o modal é a experiência antes do pagamento. */
  var roomLockExpiredModalOpen = false;
  function closeRoomLockExpiredModal() {
    roomLockExpiredModalOpen = false;
    var modal = document.getElementById('resumo-room-lock-modal');
    if (modal && modal.parentNode) modal.parentNode.removeChild(modal);
  }
  function showRoomLockExpiredModal() {
    if (roomLockExpiredModalOpen) return;
    var existing = document.getElementById('resumo-room-lock-modal');
    if (existing) existing.remove();
    roomLockExpiredModalOpen = true;
    var modal = document.createElement('div');
    modal.id = 'resumo-room-lock-modal';
    modal.className = 'flow-modal-backdrop';
    modal.innerHTML =
      '<div class="flow-modal-card" role="dialog" aria-modal="true" aria-labelledby="resumo-room-lock-title">' +
        '<button type="button" class="flow-modal-close" id="btn-close-resumo-room-lock" aria-label="Fechar">✕</button>' +
        '<div id="resumo-room-lock-body">' +
          '<span class="eyebrow">QUARTO RESERVADO</span>' +
          '<h2 id="resumo-room-lock-title" class="flow-modal-title">Verificando o quarto…</h2>' +
          '<p class="flow-modal-desc">Conferindo a disponibilidade do quarto antes de mostrar as opções.</p>' +
        '</div>' +
      '</div>';
    document.body.appendChild(modal);
    var closeBtn = modal.querySelector('#btn-close-resumo-room-lock');
    if (closeBtn) closeBtn.addEventListener('click', closeRoomLockExpiredModal);
    fillRoomLockExpiredModal(modal);
  }
  /* Preço da tarifa por vagas (approved_private_tiers): lista ou mapa. */
  function tierPriceForGuests(tiers, guests) {
    var g = Number(guests);
    if (Array.isArray(tiers)) {
      for (var i = 0; i < tiers.length; i++) {
        var t = tiers[i] || {};
        var tg = Number(t.guests != null ? t.guests : (t.occupancy != null ? t.occupancy : t.key));
        var tp = Number(t.price != null ? t.price : t.value);
        if (tg === g && isFinite(tp) && tp > 0) return tp;
      }
      return null;
    }
    if (tiers && typeof tiers === 'object') {
      var v = tiers[String(g)];
      var p = (v && typeof v === 'object') ? Number(v.price != null ? v.price : v.value) : Number(v);
      return (isFinite(p) && p > 0) ? p : null;
    }
    return null;
  }
  function normalizeUnitLabelResumo(s) {
    return String(s == null ? '' : s).replace(/\s+/g, ' ').trim();
  }
  async function fillRoomLockExpiredModal(modal) {
    var body = modal.querySelector('#resumo-room-lock-body');
    if (!body) return;
    var state = freshState();
    var lod = state.lodging || {};
    var lock = readRoomLockRecord();
    var roomLabel = (lod.roomName || 'Quarto privativo') + (lod.guestsCount ? ' · ' + lod.guestsCount + ' vagas' : '');
    var client = (window.BC_SALE_STATE && typeof window.BC_SALE_STATE.getAuthClient === 'function')
      ? window.BC_SALE_STATE.getAuthClient() : null;
    var originalFree = null; /* null = não foi possível verificar */
    var suggestions = [];
    try {
      if (!client || typeof client.rpc !== 'function') throw new Error('Cliente indisponível.');
      var availRes = await client.rpc('bdc2027_lodging_availability_by_registration', { p_registration_id: lod.innId });
      if (availRes.error || !Array.isArray(availRes.data)) throw new Error('Disponibilidade indisponível.');
      var rows = availRes.data;
      var innRes = await client.from('app_bdc2027_public_lodging')
        .select('id, name, rooms_configuration, approved_private_tiers')
        .eq('id', lod.innId)
        .maybeSingle();
      var inn = (!innRes.error && innRes.data) ? innRes.data : null;
      var roomsCfg = (inn && Array.isArray(inn.rooms_configuration)) ? inn.rooms_configuration : [];
      var roomById = {};
      roomsCfg.forEach(function (r) {
        if (r && r.catalog_room_id) roomById[String(r.catalog_room_id)] = r;
      });
      /* Quarto original: ainda livre? */
      for (var i = 0; i < rows.length; i++) {
        var row = rows[i] || {};
        var isOriginal = lock && lock.unitId
          ? String(row.unit_id || '') === String(lock.unitId)
          : String(row.room_id || '') === String(lod.roomId || '');
        if (isOriginal) {
          originalFree = row.private_available === true && row.blocked !== true;
          break;
        }
      }
      /* Sugestões: mesma pousada, mesmo preço/vagas, livre agora. Outra
         unidade do mesmo tipo vale (mesmo quarto, outra unidade). */
      var origPrice = Number(lod.price || 0);
      var origGuests = Number(lod.guestsCount || 0);
      rows.forEach(function (r) {
        if (!r || r.private_available !== true || r.blocked === true) return;
        if (lock && lock.unitId && String(r.unit_id || '') === String(lock.unitId)) return;
        var cap = Number(r.effective_capacity || 0);
        if (origGuests > 0 && cap !== origGuests) return;
        var price = tierPriceForGuests(inn ? inn.approved_private_tiers : null, cap);
        if (price == null || (origPrice > 0 && price !== origPrice)) return;
        var cfg = roomById[String(r.room_id || '')] || null;
        var unitName = normalizeUnitLabelResumo(r.unit_label || '');
        if (cfg && Array.isArray(cfg.physical_units)) {
          cfg.physical_units.forEach(function (u) {
            if (u && String(u.canonical_unit_id || '') === String(r.unit_id || '')) {
              unitName = normalizeUnitLabelResumo(u.name || u.label || unitName);
            }
          });
        }
        suggestions.push({
          roomId: r.room_id, roomName: (cfg && cfg.name) || (lod.roomName || 'Quarto'),
          unitId: r.unit_id || null, unitLabel: unitName || null,
          capacity: cap, price: price
        });
      });
      suggestions = suggestions.slice(0, 3);
    } catch (e) {
      originalFree = null;
      suggestions = [];
    }
    var soldOut = originalFree === false;
    var title = soldOut
      ? 'Outra pessoa pagou por este quarto antes de você'
      : (originalFree === true
        ? 'O prazo para concluir expirou'
        : 'Não foi possível verificar o quarto agora');
    var desc = soldOut
      ? 'O quarto ' + roomLabel + ' não está mais disponível. Escolha outro quarto da mesma pousada — seu pacote e seus adicionais continuam iguais.'
      : (originalFree === true
        ? 'O quarto ' + roomLabel + ' ainda está livre — o prazo de 15 minutos acabou, mas ninguém levou ele. Trave de novo para continuar com ele, ou escolha outro quarto da mesma pousada.'
        : 'Não deu para conferir se o quarto ' + roomLabel + ' ainda está livre. Tente travar de novo — se outra pessoa já tiver pago, o servidor avisa na hora.');
    var html = '<span class="eyebrow">QUARTO RESERVADO</span>' +
      '<h2 id="resumo-room-lock-title" class="flow-modal-title">' + escapeHtml(title) + '</h2>' +
      '<p class="flow-modal-desc">' + escapeHtml(desc) + '</p>';
    if (suggestions.length) {
      html += '<div style="text-align:left;margin-bottom:1rem;">' +
        '<div style="font-size:0.8rem;font-weight:700;color:var(--muted);margin-bottom:0.5rem;">Outros quartos da mesma pousada — mesmo preço e vagas:</div>' +
        suggestions.map(function (s, idx) {
          return '<button type="button" class="btn btn-outline btn-block" data-suggest-idx="' + idx + '" style="margin-bottom:0.5rem;text-align:left;">' +
            escapeHtml(s.unitLabel || s.roomName) + ' · ' + s.capacity + ' vagas — ' + formatBRL(s.price) + '</button>';
        }).join('') +
      '</div>';
    } else {
      html += '<p class="flow-modal-desc">Nenhum outro quarto com o mesmo preço e vagas está livre nesta pousada agora.</p>';
    }
    if (originalFree === true) {
      html += '<button type="button" class="btn btn-gold btn-block" id="btn-relock-room" style="margin-bottom:0.5rem;">Travar este quarto novamente</button>';
    } else if (originalFree === null) {
      html += '<button type="button" class="btn btn-gold btn-block" id="btn-relock-room" style="margin-bottom:0.5rem;">Tentar travar este quarto novamente</button>';
    }
    html += '<button type="button" class="btn btn-outline btn-block" id="btn-room-lock-continue-no-lodging">Continuar sem este quarto</button>';
    body.innerHTML = html;
    body.querySelectorAll('[data-suggest-idx]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var idx = Number(btn.getAttribute('data-suggest-idx'));
        chooseSuggestedRoom(suggestions[idx], modal);
      });
    });
    var relockBtn = body.querySelector('#btn-relock-room');
    if (relockBtn) relockBtn.addEventListener('click', function () { relockOriginalRoom(modal); });
    var noLodgingBtn = body.querySelector('#btn-room-lock-continue-no-lodging');
    if (noLodgingBtn) noLodgingBtn.addEventListener('click', function () {
      /* Segue sem o quarto: pacote e adicionais continuam; o relógio
         volta à regra sem trava (10 min, zerando ao expirar). A trava
         já expirou, então não há nada para liberar no servidor. */
      if (window.BC_SALE_STATE && typeof window.BC_SALE_STATE.removeLodging === 'function') {
        window.BC_SALE_STATE.removeLodging();
      }
      closeRoomLockExpiredModal();
      renderOrderBreakdown(freshState());
      startResumoCountdown();
    });
  }
  /* Trava o quarto sugerido e troca a hospedagem por ele (pacote e
     adicionais intactos — só lodging muda). Se outro cliente levou o
     quarto no meio do caminho, o servidor recusa a trava e o modal é
     remontado com a disponibilidade atual. */
  async function chooseSuggestedRoom(cand, modal) {
    if (!cand) return;
    var client = (window.BC_SALE_STATE && typeof window.BC_SALE_STATE.getAuthClient === 'function')
      ? window.BC_SALE_STATE.getAuthClient() : null;
    if (!client || typeof client.rpc !== 'function') return;
    var token = null;
    try { token = sessionStorage.getItem(SESSION_TOKEN_KEY); } catch (e) {}
    var args = { p_room_id: cand.roomId, p_session_token: token };
    if (cand.unitId) args.p_unit_id = cand.unitId;
    var res = await client.rpc('bdc2027_lock_room_selection', args);
    if (!res || res.error || !res.data || !res.data.locked) {
      closeRoomLockExpiredModal();
      showRoomLockExpiredModal();
      return;
    }
    var st = freshState();
    var lod = st.lodging || {};
    try {
      sessionStorage.setItem(ROOM_LOCK_KEY, JSON.stringify({
        lockId: res.data.lock_id, roomId: cand.roomId,
        unitId: res.data.unit_id || cand.unitId || null, expiresAt: res.data.expires_at
      }));
    } catch (e) {}
    if (window.BC_SALE_STATE && typeof window.BC_SALE_STATE.setLodging === 'function') {
      window.BC_SALE_STATE.setLodging({
        mode: 'privativo', profile: null, bookingMode: 'private',
        occupancy: cand.capacity, guestsCount: cand.capacity,
        innId: lod.innId, publicLodgingId: lod.publicLodgingId || lod.innId,
        innName: lod.innName, isBlueSeal: !!lod.isBlueSeal,
        price: cand.price, roomId: cand.roomId, roomName: cand.roomName,
        unitId: cand.unitId || res.data.unit_id || null,
        unitLabel: cand.unitLabel || null
      });
    }
    closeRoomLockExpiredModal();
    renderOrderBreakdown(freshState());
    startResumoCountdown();
  }
  /* Trava o quarto original de novo (só quando ele ainda está livre, ou
     quando a verificação falhou): nova trava, novo prazo. Se o servidor
     recusar (alguém pagou no meio do caminho), o modal é remontado com
     a disponibilidade atual. */
  async function relockOriginalRoom(modal) {
    var client = (window.BC_SALE_STATE && typeof window.BC_SALE_STATE.getAuthClient === 'function')
      ? window.BC_SALE_STATE.getAuthClient() : null;
    if (!client || typeof client.rpc !== 'function') return;
    var st = freshState();
    var lod = st.lodging || {};
    var lock = readRoomLockRecord();
    if (!lod.roomId) return;
    var token = null;
    try { token = sessionStorage.getItem(SESSION_TOKEN_KEY); } catch (e) {}
    var args = { p_room_id: lod.roomId, p_session_token: token };
    if (lock && lock.unitId) args.p_unit_id = lock.unitId;
    else if (lod.unitId) args.p_unit_id = lod.unitId;
    var res = await client.rpc('bdc2027_lock_room_selection', args);
    if (!res || res.error || !res.data || !res.data.locked) {
      closeRoomLockExpiredModal();
      showRoomLockExpiredModal();
      return;
    }
    try {
      sessionStorage.setItem(ROOM_LOCK_KEY, JSON.stringify({
        lockId: res.data.lock_id, roomId: lod.roomId,
        unitId: res.data.unit_id || (lock && lock.unitId) || lod.unitId || null,
        expiresAt: res.data.expires_at
      }));
    } catch (e) {}
    closeRoomLockExpiredModal();
    startResumoCountdown();
  }

  function resetResumoAndGoHome() {
    if (window.BC_SALE_STATE && typeof window.BC_SALE_STATE.clearState === 'function') {
      window.BC_SALE_STATE.clearState();
    }
    if (window.BC_SOFT_NAV && typeof window.BC_SOFT_NAV.navigate === 'function') {
      window.BC_SOFT_NAV.navigate('./index.html#formatos');
    } else {
      window.location.href = './index.html#formatos';
    }
  }

  /* Nome do titular para a leitura "Quem vai" (só existe depois do
     login; antes disso o resumo mostra "Você (comprador)"). */
  var buyerNameForRead = '';
  /* E-mail do titular (só existe depois do login): usado para recusar
     e-mail duplicado na ficha de acompanhantes de quarto. */
  var buyerEmailForRead = '';

  /* ---------------------------------------------------------
     QUARTO COMPARTILHADO — código do convite (09/12/2026)
     O código (BDC-12345) identifica o quarto privativo da compradora;
     a validação é só leitura, pela RPC bdc2027_validate_room_code, e o
     total final vem do servidor (place_order). O frontend NUNCA calcula
     a dedução sozinho: o valor exibido vem da RPC. A palavra "crédito"
     nunca aparece — a dedução é uma linha de desconto (decisão 3, §10).
     --------------------------------------------------------- */
  var ROOM_SHARE_CODE_RE = /^BDC-\d{5}$/;
  function normalizeRoomShareCode(value) {
    return String(value == null ? '' : value).trim().toUpperCase();
  }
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
  /* Mensagem do erro da RPC, curta e com o dado que a pessoa precisa:
     quarto cheio diz quantas vagas restam (nunca "completo" havendo
     vaga) e e-mail não declarado nomeia a dona do quarto quando a RPC
     a devolve (decisão de Max, 12/12/2026). */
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
  /* E-mails de todos os participantes do pedido, comprador primeiro:
     é o que a RPC confere, ficha por ficha, contra o cadastro da dona
     do quarto (decisão 4 de Max, 12/12/2026 — só entra quem ela
     cadastrou; um acompanhante declarado não cobre os demais). */
  function participantEmails(state) {
    var st = state || {};
    var n = (window.BC_SALE_STATE && typeof window.BC_SALE_STATE.ticketCount === 'function')
      ? window.BC_SALE_STATE.ticketCount(st) : 1;
    var emails = [String(buyerEmailForRead || '').trim()];
    var parts = Array.isArray(st.participants) ? st.participants : [];
    for (var i = 0; i < n - 1; i++) {
      emails.push(String((parts[i] && parts[i].email) || '').trim());
    }
    return emails;
  }
  /* Quantos participantes a dona cadastrou (status 'declared' da RPC):
     só eles ganham a dedução. Validação antiga, sem a lista por ficha,
     vale só pelo comprador — a reconferência ao abrir o resumo atualiza. */
  function declaredParticipantCount(v) {
    if (!v) return 0;
    if (Array.isArray(v.participants) && v.participants.length) {
      return v.participants.filter(function (p) { return p && p.status === 'declared'; }).length;
    }
    return 1;
  }
  /* Estado de um e-mail na conferência do quarto, ou null sem código
     validado / e-mail ainda não conferido. */
  function roomStatusForEmail(v, email) {
    if (!v || !Array.isArray(v.participants)) return null;
    var alvo = String(email || '').trim().toLowerCase();
    if (!alvo) return null;
    for (var i = 0; i < v.participants.length; i++) {
      var p = v.participants[i] || {};
      if (String(p.email || '').trim().toLowerCase() === alvo) return String(p.status || '');
    }
    return null;
  }
  /* Texto curto + cor do estado na ficha (sem pílula: ponto + texto). */
  function roomStatusLabel(status, buyerName) {
    var dona = buyerName || 'a dona do quarto';
    if (status === 'declared') return { text: '● No quarto de ' + dona, color: '#3FB8B0' };
    if (status === 'not_declared') return { text: '● Não cadastrado por ' + dona, color: '#F87171' };
    if (status === 'already_linked') return { text: '● Já está neste quarto', color: '#FBBF24' };
    if (status === 'other_lodging') return { text: '● Já tem outra hospedagem', color: '#F87171' };
    return null;
  }
  /* Dedução exibida no resumo: discount_per_ticket da RPC × participantes
     DECLARADOS (não × todos os ingressos). Zero sem código validado — e
     zero para Essencial/Monte, porque a RPC devolve discount_per_ticket
     0 para esses pacotes (regra dura). */
  function roomShareDiscount(state) {
    var v = validatedRoomShare(state);
    if (!v) return 0;
    var per = Number(v.discountPerTicket) || 0;
    if (per <= 0) return 0;
    return per * declaredParticipantCount(v);
  }
  /* Total exibido no resumo: o total do fluxo menos a dedução do código
     validado. O total final cobrado vem do servidor (place_order). */
  function displayTotal(state) {
    var st = state || {};
    var total = (window.BC_SALE_STATE && typeof window.BC_SALE_STATE.calculateTotal === 'function')
      ? window.BC_SALE_STATE.calculateTotal(st) : 0;
    return total - roomShareDiscount(st);
  }
  function formatSignedBRL(value) {
    var n = Number(value || 0);
    if (n < 0) {
      return '− R$ ' + Math.abs(n).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    }
    return formatBRL(n);
  }
  /* Lê ?codigo= na URL e guarda no estado (provisório até validar). Um
     código novo substitui o anterior e invalida a validação dele. Com
     quarto próprio escolhido o código não se aplica e é limpo. Mesmo
     padrão de home.js / adicionais.js / hospedagem.js. */
  function readRoomShareCodeParam(state) {
    var st = state || {};
    /* Com quarto próprio escolhido o código não se aplica: limpa um
       código guardado e nunca guarda o da URL (o backend recusa
       lodging + room_share_code juntos). */
    if (st.lodging && st.lodging.innId) {
      if (window.BC_SALE_STATE && typeof window.BC_SALE_STATE.saveState === 'function' &&
          (st.roomShareCode || st.roomShareValidated)) {
        window.BC_SALE_STATE.saveState({ roomShareCode: null, roomShareValidated: null });
        return freshState();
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
      return freshState();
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

  function formatBRL(value) {
    return 'R$ ' + Number(value || 0).toLocaleString('pt-BR');
  }

  /* Forma de pagamento escolhida: lê o estado (prioridade, igual ao
     currentPlan de checkout-payment.js) e o sessionStorage como fallback.
     O padrão Pix à vista é indistinguível de "não escolhido" sem checar a
     presença bruta — por isso o resumo marca quando nada foi escolhido. */
  function readPaymentPlan(state) {
    var method = (state && state.paymentMethod) || null;
    var inst = (state && state.paymentInstallments);
    var raw = null;
    try {
      if (typeof sessionStorage !== 'undefined') {
        raw = JSON.parse(sessionStorage.getItem('bdc2027_checkout_plan') || 'null');
      }
    } catch (e) { raw = null; }
    var explicit = method != null || raw != null;
    if (!method && raw) method = raw.method;
    if (inst == null && raw) inst = raw.installments;
    method = String(method || 'pix').toLowerCase();
    if (method !== 'pix' && method !== 'card') method = 'pix';
    inst = Number(inst);
    if (!Number.isInteger(inst) || inst < 1) inst = 1;
    if (inst > 12) inst = 12;
    var label;
    if (method === 'card') label = 'Cartão de crédito · ' + inst + 'x';
    else if (inst > 1) label = 'Pix parcelado — Rota Latina · ' + inst + 'x';
    else label = 'Pix à vista';
    return { method: method, installments: inst, explicit: explicit, label: label };
  }

  /* Serviços inclusos no pacote, um por linha, a partir da mesma fonte
     dos cartões do index (BC_CATALOG.formatos[].inclusoesFinais, com
     fallback para os ITENS marcados com o código do pacote). Só nomes:
     nenhum preço aqui — o valor do pacote é o subtotal. O crédito de
     hospedagem NUNCA aparece nessas linhas (decisão do Max, 08/12/2026). */
  function packageFormato(code) {
    var cat = (typeof window !== 'undefined' && window.BC_CATALOG) || {};
    var formatos = Array.isArray(cat.formatos) ? cat.formatos : [];
    for (var i = 0; i < formatos.length; i++) {
      if (String(formatos[i].codigo || '') === String(code || '')) return formatos[i];
    }
    return null;
  }
  function packageIncludedLines(code) {
    var fmt = packageFormato(code);
    if (fmt && Array.isArray(fmt.inclusoesFinais) && fmt.inclusoesFinais.length) {
      return fmt.inclusoesFinais.map(function (s) { return String(s || '').replace(/\.\s*$/, ''); }).filter(Boolean);
    }
    var cat = (typeof window !== 'undefined' && window.BC_CATALOG) || {};
    var itens = Array.isArray(cat.itens) ? cat.itens : [];
    return itens.filter(function (it) {
      return Array.isArray(it.incluso) && it.incluso.indexOf(String(code || '')) >= 0;
    }).map(function (it) { return String(it.rotulo || it.curto || ''); }).filter(Boolean);
  }

  /* Bloco compacto "Por dia" (10/12/2026): reagrupa os serviços já
     escolhidos por dia, para o cliente ver o que usa em cada dia.
     A fonte é o catálogo do backend (BC_CATALOG.itens, com a chave
     canônica e os pacotes que incluem cada item) + os adicionais
     escolhidos (state.addons, pelo código) + a hospedagem do estado.
     Nada é fixo por pacote: se o Max mudar um item na sub-aba Itens e
     Serviços, o bloco acompanha. O desdobramento por dia é a mesma tabela
     dos créditos (creditos-por-servico-mapeamento.md). Reversível: basta
     remover o container #review-por-dia e esta função — o resto do resumo
     não muda.
     Correção de Max (11/12/2026): em TODOS os pacotes os bailes E as
     aulas acontecem na sexta e no sábado — as aulas saíram da linha
     flexível ("Pode usar sexta ou sábado") e passaram a aparecer nos
     dois dias, como os bailes. AGENDA ≠ CRÉDITO: o crédito de aula
     continua sendo 1 só no catálogo (app_bdc2027_service_catalog,
     day='flexivel') — o cliente usa a aula num dos dois dias; só a
     exibição da agenda mudou. A linha flexível fica só com a aquática
     (Water bike ou caiaque), 1 crédito, sexta OU sábado. */
  var POR_DIA_ENTRADAS = {
    onibus: [
      { dia: 'sexta', ordem: 1, rotulo: 'Ônibus · ida' },
      { dia: 'domingo', ordem: 4, rotulo: 'Ônibus · volta' }
    ],
    flexboat: [
      { dia: 'sexta', ordem: 2, rotulo: 'Flexboat · ida' },
      { dia: 'domingo', ordem: 5, rotulo: 'Flexboat · volta' }
    ],
    hospedagem: [
      { dia: 'sexta', ordem: 3, rotulo: 'Check-in na pousada' },
      { dia: 'domingo', ordem: 1, rotulo: 'Check-out na pousada' }
    ],
    refeicoes: [
      { dia: 'sexta', ordem: 4, rotulo: 'Almoço' },
      { dia: 'sexta', ordem: 6, rotulo: 'Jantar' },
      { dia: 'sabado', ordem: 1, rotulo: 'Almoço' },
      { dia: 'sabado', ordem: 3, rotulo: 'Jantar' },
      { dia: 'domingo', ordem: 3, rotulo: 'Almoço na escuna' }
    ],
    almocoEscuna: [
      { dia: 'domingo', ordem: 3, rotulo: 'Almoço na escuna' }
    ],
    aulas: [
      { dia: 'sexta', ordem: 5, rotulo: 'Aulas de bachata' },
      { dia: 'sabado', ordem: 2, rotulo: 'Aulas de bachata' }
    ],
    festas: [
      { dia: 'sexta', ordem: 7, rotulo: 'Baile' },
      { dia: 'sabado', ordem: 4, rotulo: 'Baile' }
    ],
    escuna: [
      { dia: 'domingo', ordem: 2, rotulo: 'Passeio de escuna' }
    ],
    agua: [
      { dia: 'flexivel', ordem: 2, rotulo: 'Water bike ou caiaque' }
    ]
  };

  /* Código ou nome do item -> chave canônica (mesma lógica do catálogo).
     Usado só para os adicionais escolhidos e para o fallback das linhas
     do pacote; as inclusões do pacote vêm de BC_CATALOG.itens.chave.
     O nome passa por semAcento, como o slug do catálogo: "Ônibus" e
     "Almoço" têm que casar com /onibus/ e /almoco/. */
  function semAcento(s) {
    return String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  }
  function chaveCanonicaServico(code, name) {
    var c = semAcento(String(code || '').toLowerCase().trim());
    var mapa = {
      'transporte-rodoviario': 'onibus', 'onibus': 'onibus',
      'traslado-maritimo': 'flexboat', 'flexboat': 'flexboat',
      'hospedagem': 'hospedagem',
      'refeicoes': 'refeicoes', 'refeicao': 'refeicoes',
      'passeio-escuna': 'escuna', 'escuna': 'escuna',
      'almoco-escuna': 'almocoEscuna',
      'aquaticas': 'agua', 'agua': 'agua',
      'aulas': 'aulas', 'aula': 'aulas',
      'festas': 'festas', 'festa': 'festas', 'bailes': 'festas', 'baile': 'festas'
    };
    if (mapa[c]) return mapa[c];
    var n = semAcento(String(name || '').toLowerCase());
    if (/onibus/.test(n)) return 'onibus';
    if (/flexboat|traslado/.test(n)) return 'flexboat';
    if (/hospedagem/.test(n)) return 'hospedagem';
    if (/almoco-durante/.test(n)) return 'almocoEscuna';
    if (/refeic|almoco/.test(n)) return 'refeicoes';
    if (/aula/.test(n)) return 'aulas';
    if (/festa|baile/.test(n)) return 'festas';
    if (/escuna/.test(n)) return 'escuna';
    if (/water|caiaque|aquatica/.test(n)) return 'agua';
    return null;
  }

  /* Chaves canônicas dos serviços da compra: inclusões do pacote (do
     catálogo do backend) + adicionais escolhidos + hospedagem do estado. */
  function chavesServicosCompra(state) {
    var chaves = {};
    var cat = (typeof window !== 'undefined' && window.BC_CATALOG) || {};
    var itens = Array.isArray(cat.itens) ? cat.itens : [];
    var achouPacote = false;
    itens.forEach(function (it) {
      if (Array.isArray(it.incluso) && it.incluso.indexOf(String(state.packageCode || '')) >= 0) {
        if (it.chave) { chaves[String(it.chave)] = true; achouPacote = true; }
      }
    });
    if (!achouPacote) {
      /* Fallback: linhas do pacote (rótulos do catálogo) -> chave. */
      var fmt = packageFormato(state.packageCode);
      var linhas = (fmt && Array.isArray(fmt.inclusoes)) ? fmt.inclusoes : [];
      linhas.forEach(function (rotulo) {
        var k = chaveCanonicaServico(null, rotulo);
        if (k) chaves[k] = true;
      });
    }
    var addons = Array.isArray(state.addons) ? state.addons : [];
    addons.forEach(function (item) {
      var k = chaveCanonicaServico(item.code || item.key, item.name || item.label);
      if (k) chaves[k] = true;
    });
    if ((state.lodging && state.lodging.innName) || validatedRoomShare(state)) {
      chaves['hospedagem'] = true;
    }
    return chaves;
  }

  /* Expande as chaves nas entradas por dia, em ordem cronológica dentro
     de cada dia e sem repetir o rótulo no dia. */
  function servicosPorDia(state) {
    var chaves = chavesServicosCompra(state);
    var dias = { sexta: [], sabado: [], domingo: [], flexivel: [] };
    Object.keys(chaves).forEach(function (k) {
      var entradas = POR_DIA_ENTRADAS[k] || [];
      entradas.forEach(function (e) {
        dias[e.dia].push(e);
      });
    });
    Object.keys(dias).forEach(function (d) {
      var vistos = {};
      dias[d] = dias[d]
        .sort(function (a, b) { return (a.ordem || 0) - (b.ordem || 0); })
        .filter(function (e) {
          if (vistos[e.rotulo]) return false;
          vistos[e.rotulo] = true;
          return true;
        })
        .map(function (e) { return e.rotulo; });
    });
    return dias;
  }

  function renderPorDia(state) {
    var el = document.getElementById('review-por-dia');
    if (!el) return;
    var dias = servicosPorDia(state);
    var nomes = { sexta: 'Sexta-feira', sabado: 'Sábado', domingo: 'Domingo' };
    var html = '';
    ['sexta', 'sabado', 'domingo'].forEach(function (d) {
      if (!dias[d].length) return;
      html += '<div style="display:flex;gap:0.75rem;padding:0.35rem 0;border-bottom:1px solid rgba(255,255,255,0.05);font-size:0.88rem;">' +
        '<strong style="color:#FFF;min-width:92px;font-weight:700;">' + nomes[d] + '</strong>' +
        '<span style="color:var(--muted);">' + dias[d].map(escapeHtml).join(' · ') + '</span></div>';
    });
    if (dias.flexivel.length) {
      html += '<div style="padding:0.35rem 0;font-size:0.85rem;color:var(--muted);font-style:italic;">' +
        'Pode usar sexta ou sábado: ' + dias.flexivel.map(escapeHtml).join(' · ') + '</div>';
    }
    if (!html) { el.innerHTML = ''; return; }
    el.innerHTML = '<div style="margin-bottom:0.25rem;">' +
      '<span class="flow-mod-tag">Seu fim de semana, dia a dia</span>' +
      '<div style="margin-top:0.5rem;">' + html + '</div></div>';
  }

  function renderOrderBreakdown(state) {
    /* Sem pacote não há o que detalhar (modo de recuperação, pergunta
       14): deixa os "—"/R$ 0 estáticos da página em vez de escrever
       "Pacote undefined". No fluxo normal o pacote sempre existe aqui. */
    if (!state || !state.packageCode) return;
    var pkgNameEl = document.getElementById('review-pkg-name');
    var pkgPriceEl = document.getElementById('review-pkg-price');
    var pkgDescEl = document.getElementById('review-pkg-desc');
    var pkgLinesEl = document.getElementById('review-pkg-lines');
    var lodgingTitleEl = document.getElementById('review-lodging-title');
    var lodgingDescEl = document.getElementById('review-lodging-desc');
    var lodgingLinesEl = document.getElementById('review-lodging-lines');
    var lodgingPriceEl = document.getElementById('review-lodging-price');
    var addonsListEl = document.getElementById('review-addons-list');
    var subPkgEl = document.getElementById('review-sub-pkg');
    var subLodgingEl = document.getElementById('review-sub-lodging');
    var subAddonsEl = document.getElementById('review-sub-addons');
    var payMethodEl = document.getElementById('review-payment-method');
    var payNoteEl = document.getElementById('review-payment-note');
    var finalTotalEl = document.getElementById('review-final-total');
    var bannerTotalEl = document.getElementById('banner-total-display');

    // Pacote (o preço multiplica pela quantidade de ingressos)
    var ticketCount = (window.BC_SALE_STATE && typeof window.BC_SALE_STATE.ticketCount === 'function')
      ? window.BC_SALE_STATE.ticketCount(state) : 1;
    var pkgSubtotal = Number(state.basePrice || 0) * ticketCount;
    if (pkgNameEl) pkgNameEl.textContent = 'Pacote ' + (state.packageName || state.packageCode) + (ticketCount > 1 ? ' × ' + ticketCount + ' ingressos' : '');
    if (pkgPriceEl) pkgPriceEl.textContent = formatBRL(pkgSubtotal);
    if (subPkgEl) subPkgEl.textContent = formatBRL(pkgSubtotal);
    // Pacote: tudo que vem incluso, um serviço por linha.
    var fmt = packageFormato(state.packageCode);
    if (pkgDescEl && fmt && fmt.tagline) pkgDescEl.textContent = fmt.tagline;
    if (pkgLinesEl) {
      var included = packageIncludedLines(state.packageCode);
      pkgLinesEl.innerHTML = included.map(function (s) {
        return '<div class="review-pkg-line"><span class="review-pkg-check">✓</span><span>' + escapeHtml(s) + '</span><span class="review-pkg-tag">Incluso</span></div>';
      }).join('');
    }

    // Hospedagem: tarifa e extra, um item por linha — o crédito de R$ 350
    // NUNCA aparece para o cliente (decisão do Max, 08/12/2026): só a
    // tarifa e o extra entram no resumo; o crédito vive só no cálculo.
    var detailLine = function (label, value) {
      return '<div class="review-detail-line"><span>' + label + '</span><strong>' + value + '</strong></div>';
    };
    /* Quarto compartilhado validado (acompanhante, sem quarto próprio):
       a seção de hospedagem mostra o quarto da compradora e, só quando
       discount_per_ticket > 0 (Experience/Confort), a linha de desconto
       decidida pelo Max — a palavra "crédito" nunca aparece. */
    var share = validatedRoomShare(state);
    var shareDiscount = roomShareDiscount(state);
    var lodgingExtra = 0;
    if (state.lodging && state.lodging.innName) {
      if (lodgingTitleEl) {
        lodgingTitleEl.textContent = state.lodging.innName + (state.lodging.isBlueSeal ? ' 🛡️' : '');
      }
      lodgingExtra = (window.BC_SALE_STATE && typeof window.BC_SALE_STATE.lodgingExtra === 'function')
        ? window.BC_SALE_STATE.lodgingExtra(state) : Number(state.lodging.price || 0);
      var coveredPersons = (window.BC_SALE_STATE && typeof window.BC_SALE_STATE.lodgingCoveredPersons === 'function')
        ? window.BC_SALE_STATE.lodgingCoveredPersons(state) : ticketCount;
      /* Quem pagou o adicional Hospedagem não lê "incluso/sem
         acréscimo": o extra zero é "sem extra" além do adicional. */
      var paidLodgingAddon = (window.BC_SALE_STATE && typeof window.BC_SALE_STATE.lodgingAddonQty === 'function')
        ? window.BC_SALE_STATE.lodgingAddonQty(state) > 0 : false;
      var fullPrice = Number(state.lodging.price || 0);
      /* Perfil null = o cliente não escolheu (a trava do perfil coletivo
         impede escolher pousada sem perfil); nunca assumir "misto". */
      var profileLabel = state.lodging.profile === 'feminino' ? 'Feminino'
        : state.lodging.profile === 'masculino' ? 'Masculino'
        : state.lodging.profile === 'misto' ? 'Misto' : null;
      if (lodgingDescEl) {
        if (state.lodging.mode === 'privativo') {
          lodgingDescEl.textContent = 'Quarto Privativo Inteiro' + (state.lodging.roomName ? ' — ' + state.lodging.roomName : '') + ' (' + (state.lodging.guestsCount || 1) + ' vagas).';
        } else {
          lodgingDescEl.textContent = 'Quarto Coletivo Compartilhado' +
            (profileLabel ? ' (Perfil ' + profileLabel + ').' : ' (Perfil a escolher).') +
            ' ' + coveredPersons + (coveredPersons > 1 ? ' pessoas hospedadas.' : ' pessoa hospedada.');
        }
        if (lodgingExtra <= 0 && !paidLodgingAddon) lodgingDescEl.textContent += ' Sem acréscimo.';
      }
      if (lodgingLinesEl) {
        var rows = '';
        rows += detailLine('Pousada', escapeHtml(state.lodging.innName));
        rows += detailLine('Quarto', state.lodging.mode === 'privativo' ? 'Privativo' : 'Compartilhado');
        if (state.lodging.mode === 'privativo') {
          if (state.lodging.roomName) rows += detailLine('Nome do quarto', escapeHtml(state.lodging.roomName) + ' (' + (state.lodging.guestsCount || 1) + ' vagas)');
          rows += detailLine('Tarifa da pousada', formatBRL(fullPrice));
        } else {
          rows += detailLine('Vagas', coveredPersons + (coveredPersons > 1 ? ' pessoas' : ' pessoa'));
          if (profileLabel) rows += detailLine('Perfil', profileLabel);
          rows += detailLine('Tarifa da pousada', formatBRL(fullPrice) + ' por pessoa × ' + coveredPersons + (coveredPersons > 1 ? ' pessoas' : ' pessoa'));
        }
        rows += detailLine('Extra da hospedagem', lodgingExtra > 0 ? formatBRL(lodgingExtra) : (paidLodgingAddon ? 'Sem extra' : 'Incluso no pacote'));
        lodgingLinesEl.innerHTML = rows;
      }
      if (lodgingPriceEl) {
        lodgingPriceEl.textContent = formatBRL(lodgingExtra);
      }
    } else if (share) {
      /* Acompanhante com o código validado: sem quarto próprio, a seção
         mostra o quarto compartilhado. A linha de desconto só existe
         quando discount_per_ticket > 0 — Essencial/Monte mostra o quarto
         e nenhuma linha de desconto (total é o preço do ingresso). */
      if (lodgingTitleEl) lodgingTitleEl.textContent = share.innName || 'Hospedagem compartilhada';
      if (lodgingDescEl) {
        lodgingDescEl.textContent = 'Você vai dividir o quarto ' + (share.roomName || '') + ' da pousada ' + (share.innName || '') + ' com ' + (share.buyerName || '') + '.';
      }
      if (lodgingLinesEl) {
        var shareRows = '';
        shareRows += detailLine('Pousada', escapeHtml(share.innName || '—'));
        shareRows += detailLine('Quarto', escapeHtml(share.roomName || '—') +
          (share.unitLabel && share.unitLabel !== share.roomName ? ' · ' + escapeHtml(share.unitLabel) : ''));
        shareRows += detailLine('Dividindo o quarto com', escapeHtml(share.buyerName || '—'));
        if (share.remainingVagas != null && share.roomCapacity) {
          shareRows += detailLine('Vagas', share.remainingVagas + ' vagas restantes de ' + share.roomCapacity);
        }
        var occupantsNames = (Array.isArray(share.occupantsDetail) ? share.occupantsDetail : [])
          .map(function (o) { return String((o && o.full_name) || '').trim(); }).filter(Boolean);
        if (occupantsNames.length) {
          shareRows += detailLine('Já no quarto', occupantsNames.map(escapeHtml).join(', '));
        }
        if (shareDiscount > 0) {
          var declaredN = declaredParticipantCount(share);
          shareRows += detailLine(
            'Hospedagem compartilhada com ' + share.buyerName + ' — Pousada ' + share.innName + ', quarto ' + share.roomName +
              (declaredN < ticketCount ? ' (' + declaredN + ' de ' + ticketCount + ' ingressos)' : ''),
            '− R$ ' + shareDiscount.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
          );
        }
        lodgingLinesEl.innerHTML = shareRows;
      }
      if (lodgingPriceEl) {
        lodgingPriceEl.textContent = shareDiscount > 0 ? formatSignedBRL(-shareDiscount) : 'R$ 0';
      }
    } else {
      if (lodgingTitleEl) lodgingTitleEl.textContent = 'Hospedagem por conta própria';
      if (lodgingDescEl) lodgingDescEl.textContent = 'Você organizará sua hospedagem de forma independente em Araçatiba.';
      if (lodgingLinesEl) lodgingLinesEl.innerHTML = '';
      if (lodgingPriceEl) lodgingPriceEl.textContent = 'R$ 0';
    }
    /* Subtotal da hospedagem: o extra do quarto próprio menos a dedução
       do código validado (negativo quando há desconto — a conta fecha
       como nota fiscal: Pacote + Hospedagem + Adicionais = Total). */
    var lodgingDisplay = lodgingExtra - shareDiscount;
    if (subLodgingEl) subLodgingEl.textContent = formatSignedBRL(lodgingDisplay);

    // Adicionais
    if (addonsListEl) {
      var addons = Array.isArray(state.addons) ? state.addons : [];
      if (addons.length === 0) {
        addonsListEl.innerHTML = '<p style="color:var(--muted);font-size:0.85rem;margin:0.5rem 0;">Nenhum serviço adicional selecionado.</p>';
      } else {
        var hospQty = (window.BC_SALE_STATE && typeof window.BC_SALE_STATE.lodgingAddonQty === 'function')
          ? window.BC_SALE_STATE.lodgingAddonQty(state) : 0;
        var busQty = (window.BC_SALE_STATE && typeof window.BC_SALE_STATE.busAddonQty === 'function')
          ? window.BC_SALE_STATE.busAddonQty(state) : 0;
        addonsListEl.innerHTML = addons.map(function (item) {
          var qty = Number(item.quantity || 1);
          var unit = Number(item.unitPrice != null ? item.unitPrice : item.price || 0);
          var itemTotal = Number(item.lineTotal);
          if (!Number.isFinite(itemTotal)) itemTotal = unit * qty;
          var code = String((item.code || item.key || '')).toLowerCase();
          var isBusAddon = code === 'transporte-rodoviario' || code === 'onibus';
          if (code === 'hospedagem' && hospQty > 0) {
            qty = ticketCount;
            itemTotal = unit * ticketCount;
          }
          if (isBusAddon && busQty > 0) {
            qty = ticketCount;
            itemTotal = unit * ticketCount;
          }
          var isExtra = item.isExtra === true;
          var detail = isExtra && !isBusAddon
            ? '<small class="review-extra-detail">Compra extra · ' + qty + 'x R$ ' +
              unit.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) +
              (item.includedInPackage ? ' · Já incluso no pacote' : '') +
              '</small>'
            : '';
          /* Os adicionais Hospedagem e Ônibus (sem seletor): linguagem
             de pessoas do pedido, sem quantidade livre — e sem falar de
             crédito (o crédito nunca aparece para o cliente). */
          if ((code === 'hospedagem' && hospQty > 0) || (isBusAddon && busQty > 0)) {
            detail += '<small class="review-extra-detail">Para ' + ticketCount +
              (ticketCount > 1 ? ' pessoas do pedido' : ' pessoa do pedido') + '</small>';
          }
          return '<div style="display:flex;justify-content:space-between;align-items:center;padding:0.4rem 0;border-bottom:1px solid rgba(255,255,255,0.05);">' +
            '<div style="font-size:0.88rem;color:#FFF;">' +
              '<strong>' + (item.name || item.label || item.key) + '</strong>' +
              (qty > 1 && code !== 'hospedagem' && !isBusAddon ? ' <small style="color:var(--muted);">(x' + qty + ')</small>' : '') +
              detail +
            '</div>' +
            '<div style="font-size:0.88rem;font-weight:700;color:var(--gold);">' +
              formatBRL(itemTotal) +
            '</div>' +
          '</div>';
        }).join('');
      }
    }

    // Total Geral + subtotais por grupo (o subtotal de adicionais é
    // derivado do total, então Pacote + Hospedagem + Adicionais = Total).
    // O total exibido já desconta o código validado (displayTotal); o
    // total final cobrado vem do servidor (place_order).
    if (window.BC_SALE_STATE) {
      var total = displayTotal(state);
      var formatted = formatBRL(total);
      if (finalTotalEl) finalTotalEl.textContent = formatted;
      if (bannerTotalEl) bannerTotalEl.textContent = formatted;
      if (subAddonsEl) subAddonsEl.textContent = formatBRL(Math.max(0, total - pkgSubtotal - lodgingDisplay));
    }

    // Forma de pagamento (lida do estado/sessionStorage; nunca
    // recalculada aqui — os valores oficiais vivem no painel do servidor).
    var plan = readPaymentPlan(state);
    if (payMethodEl) payMethodEl.textContent = plan.label;
    if (payNoteEl) payNoteEl.textContent = plan.explicit
      ? 'Forma escolhida no painel de pagamento.'
      : 'Padrão do checkout — você pode trocar no painel de pagamento.';

    // Leitura consolidada de quem vai (comprador + demais participantes).
    renderParticipantsRead(state);

    // Bloco compacto "Por dia" (10/12/2026): os mesmos serviços, por dia.
    renderPorDia(state);
  }

  /* "Quem vai": leitura consolidada fora dos inputs — o formulário
     continua sendo a fonte editável; esta lista só resume o que já está
     no estado (e o titular, quando autenticado). */
  function renderParticipantsRead(state) {
    var el = document.getElementById('review-participants-read');
    if (!el) return;
    var n = (window.BC_SALE_STATE && typeof window.BC_SALE_STATE.ticketCount === 'function')
      ? window.BC_SALE_STATE.ticketCount(state) : 1;
    if (n <= 1) { el.innerHTML = ''; return; }
    var parts = Array.isArray(state.participants) ? state.participants : [];
    var share = validatedRoomShare(state);
    var busRight = hasBusRightResumo(state);
    var busSuffix = function (value) {
      var v = busRight ? busBoardingOf(value) : null;
      return v ? ' <span style="color:var(--muted);font-size:0.8rem;font-weight:700;">· Ônibus ' + v + '</span>' : '';
    };
    var statusSpan = function (email) {
      var label = share ? roomStatusLabel(roomStatusForEmail(share, email), share.buyerName) : null;
      return label ? ' <span style="color:' + label.color + ';font-size:0.8rem;font-weight:700;">' + escapeHtml(label.text) + '</span>' : '';
    };
    var rows = '<div class="review-who-title">Quem vai</div>' +
      '<div class="review-who-row"><span>1 · ' + escapeHtml(buyerNameForRead || 'Você (comprador)') + statusSpan(buyerEmailForRead) + busSuffix(state.buyerBusBoarding) + '</span><span class="review-who-tag">Titular</span></div>';
    for (var i = 0; i < n - 1; i++) {
      var name = parts[i] && parts[i].full_name ? String(parts[i].full_name).trim() : '';
      rows += '<div class="review-who-row"><span>' + (i + 2) + ' · ' + (name ? escapeHtml(name) : 'Dados a preencher abaixo') +
        statusSpan(parts[i] && parts[i].email) + busSuffix(parts[i] && parts[i].bus_boarding) + '</span></div>';
    }
    el.innerHTML = rows;
  }

  /* Re-render do resumo quando a forma de pagamento muda: ouve as
     trocas no painel (change borbulha até o document) e observa o painel
     para o caso de o servidor confirmar outro plano via refreshPreview.
     Guardado por typeof MutationObserver — o harness Node não tem. */
  function bindPaymentPlanRerender() {
    if (typeof document === 'undefined' || !document.addEventListener) return;
    document.addEventListener('change', function (ev) {
      var t = ev && ev.target;
      if (!t || typeof t.getAttribute !== 'function') return;
      var isPlan = t.getAttribute('name') === 'bdc2027-payment-method' || t.id === 'checkout-installments';
      if (isPlan) renderOrderBreakdown(freshState());
    });
    if (typeof MutationObserver !== 'function' || !document.body) return;
    var watchPanel = function () {
      var panel = document.getElementById('checkout-payment-plan');
      if (!panel || panel.__resumoObserved) return;
      panel.__resumoObserved = true;
      var scheduled = false;
      var obs = new MutationObserver(function () {
        if (scheduled) return;
        scheduled = true;
        setTimeout(function () { scheduled = false; renderOrderBreakdown(freshState()); }, 50);
      });
      obs.observe(panel, { childList: true, subtree: true, characterData: true });
    };
    if (document.getElementById('checkout-payment-plan')) { watchPanel(); return; }
    var bodyObs = new MutationObserver(function () {
      if (document.getElementById('checkout-payment-plan')) { bodyObs.disconnect(); watchPanel(); }
    });
    bodyObs.observe(document.body, { childList: true, subtree: true });
  }

  function freshState() {
    return window.BC_SALE_STATE ? window.BC_SALE_STATE.getState() : {};
  }

  /* Estado do quarto em cada ficha, atualizado no lugar (sem remontar
     os inputs: não pisca nem perde o que foi digitado). Sem código
     validado, a linha some. */
  function refreshParticipantRoomStatus() {
    var box = document.getElementById('participants-box');
    if (!box || typeof box.querySelector !== 'function') return;
    var st = freshState();
    var share = validatedRoomShare(st);
    var parts = Array.isArray(st.participants) ? st.participants : [];
    var n = (window.BC_SALE_STATE && typeof window.BC_SALE_STATE.ticketCount === 'function')
      ? window.BC_SALE_STATE.ticketCount(st) : 1;
    for (var i = 0; i < n - 1; i++) {
      var el = box.querySelector('[data-part-room-status="' + i + '"]');
      if (!el) continue;
      var label = share
        ? roomStatusLabel(roomStatusForEmail(share, parts[i] && parts[i].email), share.buyerName)
        : null;
      if (label) {
        el.textContent = label.text;
        el.style.color = label.color;
        el.style.display = 'block';
      } else {
        el.textContent = '';
        el.style.display = 'none';
      }
    }
  }

  /* Ficha simples dos demais participantes (nome, celular e e-mail).
     Sem botão de salvar: os dados ficam no estado da compra e só são
     gravados no pedido quando o gateway confirmar o pagamento. */
  function renderParticipants(state) {
    var box = document.getElementById('participants-box');
    if (!box || !window.BC_SALE_STATE) return;
    var n = window.BC_SALE_STATE.ticketCount(state);
    if (n <= 1) { box.innerHTML = ''; return; }
    var parts = Array.isArray(state.participants) ? state.participants : [];
    var busRight = hasBusRightResumo(state);
    var inputStyle = 'width:100%;box-sizing:border-box;background:#040915;border:1px solid rgba(255,255,255,0.15);border-radius:10px;padding:0.7rem 0.9rem;color:#FFF;font-size:0.9rem;outline:none;';
    var labelStyle = 'display:block;font-size:0.78rem;font-weight:700;color:var(--muted);margin:0 0 0.3rem 0;';
    var html = '<span class="flow-mod-tag" style="margin-bottom:0.75rem;">Demais participantes</span>' +
      '<p style="font-size:0.82rem;color:var(--muted);margin:0.25rem 0 1rem 0;">Quem vai com você? Cada um recebe o voucher no e-mail e abre a conta dele no Minha Conta para ver. Os dados só são gravados quando o pagamento for confirmado.</p>';
    for (var i = 0; i < n - 1; i++) {
      var p = parts[i] || { full_name: '', email: '', phone: '' };
      html += '<div data-participant-card="' + i + '" style="background:rgba(4,9,21,0.6);border:1px solid rgba(255,255,255,0.08);border-radius:14px;padding:1rem 1.1rem;margin-bottom:0.9rem;">' +
        '<div style="font-size:0.95rem;font-weight:800;color:#FFF;margin-bottom:0.8rem;">Participante ' + (i + 2) + '</div>' +
        '<div style="margin-bottom:0.7rem;"><label style="' + labelStyle + '">Nome completo</label>' +
        '<input type="text" data-part-field="full_name" data-part-idx="' + i + '" value="' + escapeHtml(p.full_name || '') + '" placeholder="Nome completo" autocomplete="off" style="' + inputStyle + '"></div>' +
        '<div style="display:grid;grid-template-columns:1fr 1fr;gap:0.7rem;">' +
        '<div><label style="' + labelStyle + '">Celular</label>' +
        '<input type="tel" inputmode="numeric" maxlength="11" data-part-field="phone" data-part-idx="' + i + '" value="' + escapeHtml(p.phone || '') + '" placeholder="(00) 00000-0000" autocomplete="off" style="' + inputStyle + '"></div>' +
        '<div><label style="' + labelStyle + '">E-mail</label>' +
        '<input type="email" data-part-field="email" data-part-idx="' + i + '" value="' + escapeHtml(p.email || '') + '" placeholder="email@exemplo.com" autocomplete="off" style="' + inputStyle + '"></div>' +
        '</div>' +
        (busRight ? busBoardingQuestionHtml(busBoardingOf(p.bus_boarding), 'data-bus-boarding-idx="' + i + '"') : '') +
        '<div data-part-room-status="' + i + '" style="display:none;font-size:0.82rem;font-weight:700;margin-top:0.6rem;"></div>' +
        '<div data-part-error="' + i + '" style="display:none;font-size:0.8rem;color:#F87171;margin-top:0.6rem;"></div>' +
        '</div>';
    }
    box.innerHTML = html;
    refreshParticipantRoomStatus();

    /* Um único ouvinte no container (delegação): cada tecla digitada já
       fica no estado da compra, sem botão de salvar. Anexado uma só vez —
       o render roda de novo a cada mudança de quantidade. O celular só
       aceita dígitos, no máximo 11 (DDD + 9 dígitos do WhatsApp): letra
       não entra e número comprido é cortado na hora de digitar. */
    if (!box.__participantsListener) {
      box.__participantsListener = true;
      box.addEventListener('input', function (ev) {
        var input = ev && ev.target;
        if (!input || typeof input.getAttribute !== 'function') return;
        var field = input.getAttribute('data-part-field');
        var idx = Number(input.getAttribute('data-part-idx'));
        if (!field || !Number.isFinite(idx)) return;
        var value = input.value;
        if (field === 'phone') {
          value = String(value || '').replace(/\D/g, '').slice(0, 11);
          if (input.value !== value) input.value = value;
        }
        var st = freshState();
        var arr = Array.isArray(st.participants) ? st.participants.slice() : [];
        while (arr.length <= idx) arr.push({ full_name: '', email: '', phone: '' });
        arr[idx][field] = value;
        window.BC_SALE_STATE.saveState({ participants: arr });
        renderParticipantsRead(freshState());
        /* Trocou o e-mail de uma ficha: a conferência do quarto não
           congela — reconfere o código com os e-mails atuais
           (debounce, sem remontar as fichas). */
        if (field === 'email') scheduleRoomShareRevalidation();
      });
      /* Embarque do ônibus do participante: toque grava no estado e
         remonta as fichas (o selecionado acende; nada pré-marcado). */
      box.addEventListener('click', function (ev) {
        var btn = ev && ev.target;
        if (!btn || typeof btn.getAttribute !== 'function') return;
        var idxAttr = btn.getAttribute('data-bus-boarding-idx');
        var value = busBoardingOf(btn.getAttribute('data-bus-boarding-value'));
        if (idxAttr == null || !value) return;
        var idx = Number(idxAttr);
        if (!Number.isFinite(idx)) return;
        var st = freshState();
        var arr = Array.isArray(st.participants) ? st.participants.slice() : [];
        while (arr.length <= idx) arr.push({ full_name: '', email: '', phone: '' });
        arr[idx] = Object.assign({}, arr[idx], { bus_boarding: value });
        window.BC_SALE_STATE.saveState({ participants: arr });
        renderParticipants(freshState());
        renderParticipantsRead(freshState());
      });
    }
  }

  function escapeHtml(value) {
    return String(value == null ? '' : value)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  function isValidEmail(value) {
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(value || '').trim());
  }

  /* Valida a ficha dos demais participantes antes de ir ao pagamento.
     Lê os campos da tela (valor mais recente) e grava no estado. */
  function validateParticipants() {
    var box = document.getElementById('participants-box');
    if (!box) return true;
    var st = freshState();
    var n = window.BC_SALE_STATE ? window.BC_SALE_STATE.ticketCount(st) : 1;
    if (n <= 1) return true;
    var arr = Array.isArray(st.participants) ? st.participants.slice() : [];
    var ok = true;
    for (var i = 0; i < n - 1; i++) {
      var card = box.querySelector('[data-participant-card="' + i + '"]');
      var errEl = box.querySelector('[data-part-error="' + i + '"]');
      var entry = arr[i] || { full_name: '', email: '', phone: '' };
      if (card) {
        var nameInput = card.querySelector('[data-part-field="full_name"]');
        var phoneInput = card.querySelector('[data-part-field="phone"]');
        var emailInput = card.querySelector('[data-part-field="email"]');
        if (nameInput) entry.full_name = nameInput.value.trim();
        if (phoneInput) entry.phone = phoneInput.value.trim();
        if (emailInput) entry.email = emailInput.value.trim();
      }
      arr[i] = entry;
      var problems = [];
      if (!entry.full_name) problems.push('informe o nome completo');
      var digits = String(entry.phone || '').replace(/\D/g, '').slice(0, 11);
      entry.phone = digits;
      if (digits.length < 8) problems.push('informe um celular válido');
      if (!isValidEmail(entry.email)) problems.push('informe um e-mail válido');
      if (errEl) {
        if (problems.length > 0) {
          errEl.textContent = 'Participante ' + (i + 2) + ': ' + problems.join(', ') + '.';
          errEl.style.display = 'block';
          ok = false;
        } else {
          errEl.textContent = '';
          errEl.style.display = 'none';
        }
      } else if (problems.length > 0) {
        ok = false;
      }
    }
    window.BC_SALE_STATE.saveState({ participants: arr });
    if (!ok) {
      box.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
    return ok;
  }

  /* ÔNIBUS POR PESSOA (Max, 12/12/2026): dois ônibus, um saindo de SP
     e outro do Rio; ida e volta obrigatoriamente do mesmo destino.
     Quem tem direito ao ônibus (incluso no pacote
     Experience/Confort/Essencial ou adicional comprado no Monte)
     responde "Ônibus: embarque SP ou RJ?" — o comprador na caixa
     própria, cada nomeado dentro da própria ficha. Nenhuma opção
     pré-marcada; sem resposta o Prosseguir trava rolando até quem
     falta, no padrão visual da declaração de ocupação (botões com
     ponto, sem pílula). Quem não tem ônibus não vê a pergunta. A
     resposta do comprador vive em state.buyerBusBoarding e a dos
     nomeados em participants[i].bus_boarding; o backend recusa do
     mesmo jeito no quote estrito. */
  function hasBusRightResumo(state) {
    if (window.BC_SALE_STATE && typeof window.BC_SALE_STATE.hasBusRight === 'function') {
      return window.BC_SALE_STATE.hasBusRight(state);
    }
    var code = String((state && state.packageCode) || '').toLowerCase();
    if (code === 'experience' || code === 'confort' || code === 'essencial') return true;
    var addons = (state && Array.isArray(state.addons)) ? state.addons : [];
    return addons.some(function (a) {
      return chaveCanonicaServico(a && (a.code || a.key), a && (a.name || a.label)) === 'onibus';
    });
  }
  function busBoardingOf(value) {
    var v = String(value == null ? '' : value).trim().toUpperCase();
    return (v === 'SP' || v === 'RJ') ? v : null;
  }
  function busBoardingQuestionHtml(selected, idxAttr) {
    var optionBtn = function (value, label) {
      var isSel = selected === value;
      return '<button type="button" ' + idxAttr + ' data-bus-boarding-value="' + value + '" aria-pressed="' + (isSel ? 'true' : 'false') + '" ' +
        'style="flex:1;min-width:150px;text-align:left;cursor:pointer;border-radius:12px;padding:0.85rem 1rem;font-size:0.9rem;font-weight:700;' +
        (isSel
          ? 'background:rgba(244,196,0,0.12);border:1.5px solid #F4C400;color:#FFF;'
          : 'background:rgba(4,9,21,0.6);border:1px solid rgba(255,255,255,0.15);color:var(--muted);') + '">' +
        '<span style="color:' + (isSel ? '#F4C400' : 'rgba(255,255,255,0.35)') + ';">●</span> ' + label + '</button>';
    };
    return '<div style="margin-top:0.9rem;">' +
      '<div style="font-size:0.82rem;font-weight:800;color:#FFF;margin-bottom:0.5rem;">Ônibus: embarque SP ou RJ?</div>' +
      '<div style="display:flex;gap:0.6rem;flex-wrap:wrap;">' +
        optionBtn('SP', 'São Paulo (SP)') +
        optionBtn('RJ', 'Rio de Janeiro (RJ)') +
      '</div></div>';
  }

  /* Caixa do comprador: a pergunta dele, sempre que há direito ao
     ônibus (mesmo com 1 ingresso só). */
  function renderBusBoarding(state) {
    var box = document.getElementById('bus-boarding-box');
    if (!box || !window.BC_SALE_STATE) return;
    if (!hasBusRightResumo(state)) { box.innerHTML = ''; return; }
    var selected = busBoardingOf(state.buyerBusBoarding);
    var n = window.BC_SALE_STATE.ticketCount(state);
    box.innerHTML =
      '<span class="flow-mod-tag" style="margin-bottom:0.75rem;">Ônibus</span>' +
      '<p style="font-size:0.82rem;color:var(--muted);margin:0.25rem 0 1rem 0;">Ida e volta do mesmo destino.' +
        (n > 1 ? ' Cada pessoa responde o seu embarque — o seu é aqui, o dos demais na ficha de cada um.' : '') + '</p>' +
      '<div style="background:rgba(4,9,21,0.6);border:1px solid rgba(255,255,255,0.08);border-radius:14px;padding:1rem 1.1rem;">' +
        '<div style="font-size:0.95rem;font-weight:800;color:#FFF;">Você (comprador)</div>' +
        busBoardingQuestionHtml(selected, 'data-bus-boarding-buyer="1"') +
        '<div data-bus-boarding-error style="display:none;font-size:0.8rem;color:#F87171;margin-top:0.6rem;"></div>' +
      '</div>';
    if (!box.__busBoardingListener) {
      box.__busBoardingListener = true;
      box.addEventListener('click', function (ev) {
        var btn = ev && ev.target;
        if (!btn || typeof btn.getAttribute !== 'function') return;
        if (btn.getAttribute('data-bus-boarding-buyer') == null) return;
        var value = busBoardingOf(btn.getAttribute('data-bus-boarding-value'));
        if (!value) return;
        window.BC_SALE_STATE.saveState({ buyerBusBoarding: value });
        renderBusBoarding(freshState());
        renderParticipantsRead(freshState());
      });
    }
  }

  /* Valida o embarque de todo mundo com direito ao ônibus antes de ir
     ao pagamento, no padrão de validateParticipants(): erro na ficha
     de quem falta e rolagem até ela. */
  function validateBusBoarding() {
    var st = freshState();
    if (!hasBusRightResumo(st)) return true;
    var box = document.getElementById('bus-boarding-box');
    if (!busBoardingOf(st.buyerBusBoarding)) {
      if (box && typeof box.querySelector === 'function') {
        var errEl = box.querySelector('[data-bus-boarding-error]');
        if (errEl) {
          errEl.textContent = 'Escolha o seu embarque do ônibus: SP ou RJ.';
          errEl.style.display = 'block';
        }
      }
      if (box && typeof box.scrollIntoView === 'function') {
        box.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
      return false;
    }
    if (box && typeof box.querySelector === 'function') {
      var okErr = box.querySelector('[data-bus-boarding-error]');
      if (okErr) { okErr.textContent = ''; okErr.style.display = 'none'; }
    }
    var n = window.BC_SALE_STATE ? window.BC_SALE_STATE.ticketCount(st) : 1;
    var parts = Array.isArray(st.participants) ? st.participants : [];
    var pBox = document.getElementById('participants-box');
    for (var i = 0; i < n - 1; i++) {
      if (busBoardingOf(parts[i] && parts[i].bus_boarding)) continue;
      var name = parts[i] && parts[i].full_name ? String(parts[i].full_name).trim() : '';
      if (pBox && typeof pBox.querySelector === 'function') {
        var pErr = pBox.querySelector('[data-part-error="' + i + '"]');
        if (pErr) {
          pErr.textContent = 'Participante ' + (i + 2) + (name ? ' (' + name + ')' : '') +
            ': escolha o embarque do ônibus, SP ou RJ.';
          pErr.style.display = 'block';
        }
        var card = pBox.querySelector('[data-participant-card="' + i + '"]');
        var target = card || pBox;
        if (target && typeof target.scrollIntoView === 'function') {
          target.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }
      }
      return false;
    }
    return true;
  }

  /* DECLARAÇÃO DE OCUPAÇÃO (Max, 12/12/2026): quarto privativo com
     vagas além dos ingressos pergunta "Vai dividir este quarto?" —
     só sim ou não, nenhuma opção pré-marcada. Não = somente a
     compradora, nenhuma ficha. Sim = fichas das vagas, a primeira
     completa obrigatória; ficha começada tem que estar completa e
     ficha vazia além da primeira é vaga não usada. A escolha vive no
     estado (roomDeclaration: null|'solo'|'companions') e viaja no
     payload como room_declaration. guestsCount do privativo é a
     CAPACIDADE do quarto (pousada.js grava a capacidade escolhida;
     o modal de trava expirada grava cand.capacity) — vagas para
     acompanhantes = capacidade − ingressos do pedido. */
  function roomCompanionSlots(state) {
    if (!state || !state.lodging || state.lodging.mode !== 'privativo') return 0;
    var n = (window.BC_SALE_STATE && typeof window.BC_SALE_STATE.ticketCount === 'function')
      ? window.BC_SALE_STATE.ticketCount(state) : 1;
    var vagas = Number(state.lodging.guestsCount || 1);
    return Math.max(0, vagas - n);
  }
  function roomDeclarationOf(state) {
    var d = state && state.roomDeclaration;
    return (d === 'solo' || d === 'companions') ? d : null;
  }

  function renderRoomCompanions(state) {
    var box = document.getElementById('room-companions-box');
    if (!box || !window.BC_SALE_STATE) return;
    var slots = roomCompanionSlots(state);
    if (slots <= 0) {
      box.innerHTML = '';
      var st0 = freshState();
      var patch0 = {};
      if (Array.isArray(st0.roomCompanions) && st0.roomCompanions.length) patch0.roomCompanions = [];
      /* Sem vagas além dos ingressos a declaração não faz sentido. */
      if (st0.roomDeclaration) patch0.roomDeclaration = null;
      if (Object.keys(patch0).length) window.BC_SALE_STATE.saveState(patch0);
      return;
    }
    var arr = Array.isArray(state.roomCompanions) ? state.roomCompanions.slice(0, slots) : [];
    if (Array.isArray(state.roomCompanions) && state.roomCompanions.length > slots) {
      window.BC_SALE_STATE.saveState({ roomCompanions: arr });
    }
    /* Trocou de quarto/pacote/quantidade: a escolha continua valendo
       enquanto houver vagas — só volta a null sem vagas (acima). */
    var declaration = roomDeclarationOf(state);
    var inputStyle = 'width:100%;box-sizing:border-box;background:#040915;border:1px solid rgba(255,255,255,0.15);border-radius:10px;padding:0.7rem 0.9rem;color:#FFF;font-size:0.9rem;outline:none;';
    var labelStyle = 'display:block;font-size:0.78rem;font-weight:700;color:var(--muted);margin:0 0 0.3rem 0;';
    var vagas = Number(state.lodging.guestsCount || 1);
    var roomLabel = state.lodging.roomName
      ? 'Quarto ' + escapeHtml(state.lodging.roomName) + ' (' + vagas + ' vagas)'
      : 'Quarto privativo (' + vagas + ' vagas)';
    var optionBtn = function (value, label) {
      var selected = declaration === value;
      return '<button type="button" data-room-declaration="' + value + '" aria-pressed="' + (selected ? 'true' : 'false') + '" ' +
        'style="flex:1;min-width:200px;text-align:left;cursor:pointer;border-radius:12px;padding:0.85rem 1rem;font-size:0.9rem;font-weight:700;' +
        (selected
          ? 'background:rgba(244,196,0,0.12);border:1.5px solid #F4C400;color:#FFF;'
          : 'background:rgba(4,9,21,0.6);border:1px solid rgba(255,255,255,0.15);color:var(--muted);') + '">' +
        '<span style="color:' + (selected ? '#F4C400' : 'rgba(255,255,255,0.35)') + ';">●</span> ' + label + '</button>';
    };
    var html = '<span class="flow-mod-tag" style="margin-bottom:0.75rem;">Vai dividir este quarto?</span>' +
      '<p style="font-size:0.82rem;color:var(--muted);margin:0.25rem 0 0.9rem 0;">' + roomLabel + ' — você pode indicar até ' + slots + (slots > 1 ? ' acompanhantes' : ' acompanhante') + '.</p>' +
      '<div style="display:flex;gap:0.6rem;flex-wrap:wrap;margin-bottom:0.9rem;">' +
        optionBtn('solo', 'Não, somente eu') +
        optionBtn('companions', 'Sim, vou indicar acompanhantes') +
      '</div>' +
      '<div data-room-declaration-error style="display:none;font-size:0.82rem;color:#F87171;margin-bottom:0.9rem;"></div>';
    if (declaration === 'solo') {
      html += '<p style="font-size:0.82rem;color:var(--muted);margin:0 0 0.9rem 0;">Você pode adicionar acompanhantes depois, na Minha Conta.</p>';
    } else if (declaration === 'companions') {
      html += '<p style="font-size:0.82rem;color:var(--muted);margin:0 0 1rem 0;">Cada acompanhante compra o ingresso em separado e recebe o convite por e-mail.</p>';
      for (var i = 0; i < slots; i++) {
        var c = arr[i] || { full_name: '', email: '', phone: '' };
        html += '<div data-room-companion-card="' + i + '" style="background:rgba(4,9,21,0.6);border:1px solid rgba(255,255,255,0.08);border-radius:14px;padding:1rem 1.1rem;margin-bottom:0.9rem;">' +
          '<div style="font-size:0.95rem;font-weight:800;color:#FFF;margin-bottom:0.8rem;">Acompanhante ' + (i + 1) + (i === 0 ? '' : ' <span style="font-size:0.78rem;font-weight:700;color:var(--muted);">(opcional)</span>') + '</div>' +
          '<div style="margin-bottom:0.7rem;"><label style="' + labelStyle + '">Nome completo</label>' +
          '<input type="text" data-rc-field="full_name" data-rc-idx="' + i + '" value="' + escapeHtml(c.full_name || '') + '" placeholder="Nome completo" autocomplete="off" style="' + inputStyle + '"></div>' +
          '<div style="display:grid;grid-template-columns:1fr 1fr;gap:0.7rem;">' +
          '<div><label style="' + labelStyle + '">Celular</label>' +
          '<input type="tel" inputmode="numeric" maxlength="11" data-rc-field="phone" data-rc-idx="' + i + '" value="' + escapeHtml(c.phone || '') + '" placeholder="(00) 00000-0000" autocomplete="off" style="' + inputStyle + '"></div>' +
          '<div><label style="' + labelStyle + '">E-mail</label>' +
          '<input type="email" data-rc-field="email" data-rc-idx="' + i + '" value="' + escapeHtml(c.email || '') + '" placeholder="email@exemplo.com" autocomplete="off" style="' + inputStyle + '"></div>' +
          '</div>' +
          '<div data-room-companion-error="' + i + '" style="display:none;font-size:0.8rem;color:#F87171;margin-top:0.6rem;"></div>' +
          '</div>';
      }
    }
    box.innerHTML = html;

    /* Um único ouvinte no container (delegação), mesmo padrão da ficha
       de participantes: cada tecla digitada já fica no estado da compra,
       sem botão de salvar. Anexado uma só vez. */
    if (!box.__roomCompanionsListener) {
      box.__roomCompanionsListener = true;
      box.addEventListener('input', function (ev) {
        var input = ev && ev.target;
        if (!input || typeof input.getAttribute !== 'function') return;
        var field = input.getAttribute('data-rc-field');
        var idx = Number(input.getAttribute('data-rc-idx'));
        if (!field || !Number.isFinite(idx)) return;
        var value = input.value;
        if (field === 'phone') {
          value = String(value || '').replace(/\D/g, '').slice(0, 11);
          if (input.value !== value) input.value = value;
        }
        var st = freshState();
        var list = Array.isArray(st.roomCompanions) ? st.roomCompanions.slice() : [];
        while (list.length <= idx) list.push({ full_name: '', email: '', phone: '' });
        list[idx][field] = value;
        window.BC_SALE_STATE.saveState({ roomCompanions: list });
      });
      box.addEventListener('click', function (ev) {
        var t = ev && ev.target;
        if (!t || typeof t.getAttribute !== 'function') return;
        var choice = t.getAttribute('data-room-declaration');
        if (choice !== 'solo' && choice !== 'companions') return;
        window.BC_SALE_STATE.saveState({ roomDeclaration: choice });
        renderRoomCompanions(freshState());
      });
    }
  }

  /* Valida a declaração de ocupação antes de ir ao pagamento, no mesmo
     padrão de validateParticipants(): sem resposta, o Prosseguir trava
     rolando até a pergunta. "Não" libera sem ficha. "Sim" exige a
     primeira ficha completa; ficha começada tem que estar completa e
     ficha vazia além da primeira é vaga não usada. E-mails não podem
     se repetir entre acompanhantes, nem com os participantes do
     pedido, nem com o e-mail da compradora. Lê os campos da tela
     (valor mais recente) e grava no estado. */
  function validateRoomCompanions() {
    var box = document.getElementById('room-companions-box');
    if (!box) return true;
    var st = freshState();
    var slots = roomCompanionSlots(st);
    if (slots <= 0) return true;
    var declaration = roomDeclarationOf(st);
    var declErr = typeof box.querySelector === 'function'
      ? box.querySelector('[data-room-declaration-error]') : null;
    if (!declaration) {
      if (declErr) {
        declErr.textContent = 'Responda: vai dividir este quarto?';
        declErr.style.display = 'block';
      }
      if (typeof box.scrollIntoView === 'function') box.scrollIntoView({ behavior: 'smooth', block: 'start' });
      return false;
    }
    if (declErr) { declErr.textContent = ''; declErr.style.display = 'none'; }
    if (declaration === 'solo') return true;
    var n = window.BC_SALE_STATE ? window.BC_SALE_STATE.ticketCount(st) : 1;
    var vagas = Number(st.lodging.guestsCount || 1);
    var arr = Array.isArray(st.roomCompanions) ? st.roomCompanions.slice() : [];
    var participantEmails = {};
    var parts = Array.isArray(st.participants) ? st.participants : [];
    for (var k = 0; k < parts.length; k++) {
      if (parts[k] && parts[k].email) participantEmails[String(parts[k].email).trim().toLowerCase()] = true;
    }
    var buyerEmail = String(buyerEmailForRead || '').trim().toLowerCase();
    var seen = {};
    var filled = 0;
    var complete = 0;
    var ok = true;
    for (var i = 0; i < slots; i++) {
      var card = box.querySelector('[data-room-companion-card="' + i + '"]');
      var errEl = box.querySelector('[data-room-companion-error="' + i + '"]');
      var entry = arr[i] || { full_name: '', email: '', phone: '' };
      if (card) {
        var nameInput = card.querySelector('[data-rc-field="full_name"]');
        var phoneInput = card.querySelector('[data-rc-field="phone"]');
        var emailInput = card.querySelector('[data-rc-field="email"]');
        if (nameInput) entry.full_name = nameInput.value.trim();
        if (phoneInput) entry.phone = phoneInput.value.trim();
        if (emailInput) entry.email = emailInput.value.trim();
      }
      arr[i] = entry;
      var problems = [];
      var hasAny = Boolean(entry.full_name || entry.phone || entry.email);
      if (hasAny || i === 0) {
        if (hasAny) filled++;
        if (!entry.full_name) problems.push('informe o nome completo');
        var digits = String(entry.phone || '').replace(/\D/g, '').slice(0, 11);
        entry.phone = digits;
        if (digits.length < 8) problems.push('informe um celular válido');
        var emailNorm = String(entry.email || '').trim().toLowerCase();
        if (!isValidEmail(entry.email)) {
          problems.push('informe um e-mail válido');
        } else if (seen[emailNorm]) {
          problems.push('e-mail já usado por outro acompanhante');
        } else if (participantEmails[emailNorm]) {
          problems.push('e-mail já usado por um participante do pedido');
        } else if (buyerEmail && emailNorm === buyerEmail) {
          problems.push('e-mail igual ao da compradora');
        }
        if (emailNorm) seen[emailNorm] = true;
        if (filled + n > vagas) problems.push('o quarto só tem ' + vagas + ' vagas');
        if (hasAny && problems.length === 0) complete++;
      }
      if (errEl) {
        if (problems.length > 0) {
          errEl.textContent = (i === 0 && !hasAny)
            ? 'Indique pelo menos 1 acompanhante.'
            : 'Acompanhante ' + (i + 1) + ': ' + problems.join(', ') + '.';
          errEl.style.display = 'block';
          ok = false;
        } else {
          errEl.textContent = '';
          errEl.style.display = 'none';
        }
      } else if (problems.length > 0) {
        ok = false;
      }
    }
    if (complete < 1) ok = false;
    window.BC_SALE_STATE.saveState({ roomCompanions: arr });
    if (!ok) {
      box.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
    return ok;
  }

  /* ---------------------------------------------------------
     MODO DE RECUPERAÇÃO DO CÓDIGO (pergunta 14, Max 11/12/2026)
     Resumo aberto direto pelo link com o estado vazio: o ?codigo=
     se perdia no redirecionamento silencioso para o index. Quando há
     um código em jogo (?codigo= na URL ou provisório guardado) e
     nenhum código aplicado, o resumo fica na tela com um aviso
     pedindo para colar o código de novo, usando o MESMO campo e a
     MESMA validação de sempre. Sem código em jogo, o resumo
     redireciona para o index como antes; com o código já aplicado
     ou no fluxo normal, nada muda.
     A validação no servidor exige o pacote (a RPC devolve
     PACKAGE_NOT_FOUND sem ele), então neste modo o Validar só
     guarda o código e manda escolher o pacote — a validação de
     verdade acontece no resumo, com o pacote escolhido (mesmo
     caminho do autoValidate). Por isso o autoValidate também não
     roda sem pacote (ver abaixo).
     --------------------------------------------------------- */
  var roomShareRecoveryMode = false;

  /* Há um código perdido? Devolve o código (URL primeiro, depois o
     provisório guardado) ou null. Código já aplicado não é perdido. */
  function lostRoomShareCode(state) {
    if (validatedRoomShare(state)) return null;
    var st = state || {};
    try {
      var params = new URLSearchParams(window.location.search || '');
      var urlCode = normalizeRoomShareCode(params.get('codigo'));
      if (ROOM_SHARE_CODE_RE.test(urlCode)) return urlCode;
    } catch (e) {}
    var saved = normalizeRoomShareCode(st.roomShareCode);
    if (ROOM_SHARE_CODE_RE.test(saved)) return saved;
    return null;
  }

  /* Volta para a escolha do pacote levando o código junto (mesmo
     padrão de adicionais.js: index.html?codigo=...#formatos). */
  function goToPackagePicker() {
    var st = freshState();
    var url = './index.html#formatos';
    var code = String(st.roomShareCode || '');
    if (ROOM_SHARE_CODE_RE.test(code)) url = './index.html?codigo=' + encodeURIComponent(code) + '#formatos';
    if (window.BC_SOFT_NAV && typeof window.BC_SOFT_NAV.navigate === 'function') {
      window.BC_SOFT_NAV.navigate(url);
    } else {
      window.location.href = url;
    }
  }

  async function enterRoomShareRecovery(state) {
    roomShareRecoveryMode = true;
    /* Guarda o código da URL como provisório (a mesma leitura do fluxo
       normal): o campo já nasce preenchido e o código viaja para o index. */
    readRoomShareCodeParam(state);
    if (window.BC_SALE_STATE && window.BC_SALE_STATE.renderFlowHeader) {
      window.BC_SALE_STATE.renderFlowHeader('flow-header-container', 'resumo', './adicionais.html');
    }
    /* Sem pedido não há contagem nem pagamento: esconde a contagem
       (o relógio de 10 min devolveria ao index) e o painel de pagamento
       (montado sozinho por checkout-payment.js, outro script). */
    var countdown = document.getElementById('resumo-countdown');
    if (countdown) countdown.style.display = 'none';
    renderRoomShareCode(freshState());
    await checkUserAndRenderAuthCard(freshState());
    setTimeout(function () {
      var panel = document.getElementById('checkout-payment-plan');
      if (panel) panel.style.display = 'none';
    }, 0);
    var box = document.getElementById('room-share-code-box');
    if (box && typeof box.scrollIntoView === 'function') box.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  /* ---------------------------------------------------------
     CAMPO DO CÓDIGO DO QUARTO COMPARTILHADO (acompanhante)
     O código já vem preenchido quando ele veio pelo link do convite
     (?codigo=) ou foi digitado na hospedagem. Validar exige login: o
     e-mail da conta é o que a RPC confere na lista declarada
     (validação estrita, decisão 2, §10). Sem login, o código fica
     guardado como provisório e a validação acontece depois do login.
     --------------------------------------------------------- */
  var roomShareNotice = null; // { kind: 'error'|'info', text }
  var roomShareValidating = false;
  var roomShareValidationSeq = 0;
  var roomShareRevalidateTimer = null;

  function packageIncludesLodgingResumo(state) {
    var st = state || {};
    if (window.BC_SALE_STATE && typeof window.BC_SALE_STATE.packageIncludesLodging === 'function') {
      try { return !!window.BC_SALE_STATE.packageIncludesLodging(st.packageCode); } catch (e) { return false; }
    }
    return (st.packageCode === 'experience' || st.packageCode === 'confort');
  }
  /* A validação guardada ainda vale para o pedido atual? E-mail de
     ficha, quantidade, pacote ou conta mudados = conferência velha. */
  function roomShareValidationStale(state) {
    var st = state || freshState();
    var v = validatedRoomShare(st);
    if (!v) return false;
    var snap = v.validatedFor;
    if (!snap) return true;
    var n = (window.BC_SALE_STATE && typeof window.BC_SALE_STATE.ticketCount === 'function')
      ? window.BC_SALE_STATE.ticketCount(st) : 1;
    if (String(snap.packageCode || '') !== String(st.packageCode || '')) return true;
    if (Number(snap.ticketCount) !== n) return true;
    if (String(snap.buyerEmail || '').toLowerCase() !== String(buyerEmailForRead || '').toLowerCase()) return true;
    var now = participantEmails(st).map(function (e) { return e.toLowerCase(); });
    var before = (Array.isArray(snap.emails) ? snap.emails : []).map(function (e) { return String(e || '').toLowerCase(); });
    return JSON.stringify(now) !== JSON.stringify(before);
  }
  /* Reconferência com debounce (troca de e-mail numa ficha): só quando
     já há código validado — código digitado e não validado continua
     esperando o clique em Validar (a trava do Prosseguir avisa). */
  function scheduleRoomShareRevalidation() {
    var st = freshState();
    if (!validatedRoomShare(st) || !buyerEmailForRead) return;
    if (roomShareRevalidateTimer) clearTimeout(roomShareRevalidateTimer);
    roomShareRevalidateTimer = setTimeout(function () {
      roomShareRevalidateTimer = null;
      var fresh = freshState();
      var v = validatedRoomShare(fresh);
      if (v && v.code && buyerEmailForRead) runRoomShareValidation(v.code);
    }, 600);
  }

  function renderRoomShareCode(state) {
    var box = document.getElementById('room-share-code-box');
    if (!box) return;
    var st = state || freshState();
    /* Quarto próprio escolhido: o código não se aplica. */
    if (st.lodging && st.lodging.innId) { box.innerHTML = ''; return; }
    var v = validatedRoomShare(st);
    var code = String(st.roomShareCode || '');
    var inputStyle = 'flex:1;min-width:180px;box-sizing:border-box;background:#040915;border:1px solid rgba(255,255,255,0.15);border-radius:10px;padding:0.7rem 0.9rem;color:#FFF;font-size:0.9rem;outline:none;text-transform:uppercase;';
    var html = '';
    /* Pergunta 14: o aviso vive junto do campo (é re-renderizado com
       ele) e o botão volta para a escolha do pacote levando o código. */
    if (roomShareRecoveryMode) {
      html += '<div id="room-share-recovery-notice" role="alert" style="background:rgba(4,9,21,0.7);border:1.5px solid rgba(244,196,0,0.5);border-radius:14px;padding:1rem 1.1rem;margin-bottom:1rem;">' +
        '<div style="font-size:1rem;font-weight:800;color:#FFF;margin-bottom:0.4rem;">Você chegou direto ao resumo</div>' +
        '<p style="font-size:0.85rem;color:var(--muted);line-height:1.55;margin:0 0 0.9rem 0;">A sua escolha não veio junto e o código do quarto compartilhado se perdeu no caminho. Cole o código do convite no campo abaixo — ele fica guardado e vale quando você escolher o pacote.</p>' +
        '<button type="button" data-room-share-action="choose-package" class="btn btn-gold" style="padding:0.7rem 1.2rem;">Escolher meu pacote</button>' +
      '</div>';
    }
    html += '<span class="flow-mod-tag" style="margin-bottom:0.75rem;">Quarto compartilhado</span>';
    if (!v && !roomShareRecoveryMode) {
      /* Obrigatoriedade visível antes do clique: pacote com hospedagem
         incluída e sem quarto próprio só fecha com o código validado. */
      html += packageIncludesLodgingResumo(st)
        ? '<p style="font-size:0.82rem;color:#FBBF24;font-weight:700;margin:0.25rem 0 1rem 0;">Código necessário para fechar sem quarto próprio.</p>'
        : '<p style="font-size:0.82rem;color:var(--muted);margin:0.25rem 0 1rem 0;">Tem um código? Valide para entrar no quarto.</p>';
    }
    if (v && v.code) {
      var n = (window.BC_SALE_STATE && typeof window.BC_SALE_STATE.ticketCount === 'function')
        ? window.BC_SALE_STATE.ticketCount(st) : 1;
      var declaredN = declaredParticipantCount(v);
      var occupantsNames = (Array.isArray(v.occupantsDetail) ? v.occupantsDetail : [])
        .map(function (o) { return String((o && o.full_name) || '').trim(); }).filter(Boolean);
      var buyerLabel = roomStatusLabel(roomStatusForEmail(v, buyerEmailForRead) || 'declared', v.buyerName);
      html += '<div style="background:rgba(4,9,21,0.6);border:1px solid rgba(63,184,176,0.4);border-radius:14px;padding:1rem 1.1rem;margin-bottom:0.9rem;">' +
        '<div style="font-size:0.95rem;font-weight:800;color:#FFF;margin-bottom:0.4rem;">✓ Você vai dividir o quarto ' + escapeHtml(v.roomName || '') +
          (v.unitLabel && v.unitLabel !== v.roomName ? ' · ' + escapeHtml(v.unitLabel) : '') +
          ' da pousada ' + escapeHtml(v.innName || '') + ' com ' + escapeHtml(v.buyerName || '') + '.</div>' +
        (buyerLabel
          ? '<div style="font-size:0.82rem;font-weight:700;color:' + buyerLabel.color + ';margin-bottom:0.4rem;">' + escapeHtml(buyerLabel.text) + '</div>'
          : '') +
        (v.remainingVagas != null && v.roomCapacity
          ? '<div style="font-size:0.85rem;color:#FFF;font-weight:700;margin-bottom:0.3rem;">' + v.remainingVagas + ' vagas restantes de ' + v.roomCapacity + '</div>'
          : (v.remainingVagas != null
            ? '<div style="font-size:0.85rem;color:#FFF;font-weight:700;margin-bottom:0.3rem;">' + v.remainingVagas + (Number(v.remainingVagas) === 1 ? ' vaga restante' : ' vagas restantes') + '</div>'
            : '')) +
        (occupantsNames.length
          ? '<div style="font-size:0.82rem;color:var(--muted);margin-bottom:0.3rem;">Já no quarto: ' + occupantsNames.map(escapeHtml).join(', ') + '</div>'
          : (v.occupants != null && Number(v.occupants) > 0
            ? '<div style="font-size:0.82rem;color:var(--muted);margin-bottom:0.3rem;">Já no quarto: ' + v.occupants + (Number(v.occupants) === 1 ? ' pessoa' : ' pessoas') + '</div>'
            : '')) +
        '<div style="font-size:0.82rem;color:var(--muted);line-height:1.5;">' +
          (Number(v.discountPerTicket) > 0
            ? (declaredN >= n
              ? 'O desconto de R$ 350,00 por ingresso já está aplicado no total abaixo.'
              : 'Desconto aplicado para ' + declaredN + ' de ' + n + ' ingressos — só quem ' + escapeHtml(v.buyerName || 'a dona do quarto') + ' cadastrou.')
            : 'O total é o preço do ingresso — este pacote não tem desconto para quarto compartilhado.') +
        '</div>' +
        '<div data-room-share-checking style="display:none;font-size:0.82rem;color:#FBBF24;margin-top:0.5rem;">Conferindo o código…</div>' +
        '<div style="margin-top:0.8rem;"><button type="button" data-room-share-action="clear" class="btn btn-outline btn-sm" style="border-color:rgba(255,255,255,0.15);color:var(--muted);">Trocar código</button></div>' +
      '</div>';
    } else {
      html += '<div style="display:flex;gap:0.6rem;flex-wrap:wrap;align-items:center;">' +
        '<input type="text" id="room-share-code-input" value="' + escapeHtml(code) + '" placeholder="BDC-12345" autocomplete="off" spellcheck="false" style="' + inputStyle + '">' +
        '<button type="button" data-room-share-action="validate" class="btn btn-gold" style="padding:0.7rem 1.2rem;">Validar</button>' +
      '</div>';
      if (code && !buyerEmailForRead) {
        html += '<p style="font-size:0.82rem;color:#FBBF24;margin:0.75rem 0 0 0;">Código ' + escapeHtml(code) + ' guardado. Entre na sua conta para validar — o código só vale comprando com o mesmo e-mail que a compradora registrou para você.</p>';
      } else if (ROOM_SHARE_CODE_RE.test(code)) {
        html += '<p style="font-size:0.82rem;color:#FBBF24;font-weight:700;margin:0.75rem 0 0 0;">Código ainda não validado.</p>';
      }
    }
    if (roomShareNotice) {
      var color = roomShareNotice.kind === 'info' ? '#FBBF24' : '#F87171';
      html += '<div style="font-size:0.82rem;color:' + color + ';margin-top:0.75rem;line-height:1.5;">' + escapeHtml(roomShareNotice.text) + '</div>';
    }
    box.innerHTML = html;

    /* Um único ouvinte no container (delegação), mesmo padrão das fichas:
       cada tecla já guarda o código provisório no estado; o Validar chama
       a RPC. Anexado uma só vez — o render roda de novo a cada validação. */
    if (!box.__roomShareListener) {
      box.__roomShareListener = true;
      box.addEventListener('input', function (ev) {
        var input = ev && ev.target;
        if (!input || input.id !== 'room-share-code-input') return;
        var value = normalizeRoomShareCode(input.value);
        var st2 = freshState();
        if (value === String(st2.roomShareCode || '')) return;
        window.BC_SALE_STATE.saveState({ roomShareCode: value || null, roomShareValidated: null });
        refreshParticipantRoomStatus();
      });
      box.addEventListener('click', function (ev) {
        var t = ev && ev.target;
        if (!t || typeof t.getAttribute !== 'function') return;
        var action = t.getAttribute('data-room-share-action');
        if (action === 'validate') { validateRoomShareFromBox(); }
        else if (action === 'choose-package') { goToPackagePicker(); }
        else if (action === 'clear') {
          window.BC_SALE_STATE.saveState({ roomShareCode: null, roomShareValidated: null });
          roomShareNotice = null;
          var fresh = freshState();
          renderRoomShareCode(fresh);
          renderOrderBreakdown(fresh);
          refreshParticipantRoomStatus();
        }
      });
    }
  }

  async function runRoomShareValidation(code) {
    var st = freshState();
    var n = (window.BC_SALE_STATE && typeof window.BC_SALE_STATE.ticketCount === 'function')
      ? window.BC_SALE_STATE.ticketCount(st) : 1;
    var emails = participantEmails(st);
    var seq = ++roomShareValidationSeq;
    roomShareValidating = true;
    var checking = document.querySelector ? document.querySelector('[data-room-share-checking]') : null;
    if (checking) checking.style.display = 'block';
    try {
      var data = await callValidateRoomCode(code, buyerEmailForRead, st.packageCode, n, emails);
      if (seq !== roomShareValidationSeq) return; /* resposta velha */
      if (data && data.ok) {
        window.BC_SALE_STATE.saveState({
          roomShareCode: code,
          roomShareValidated: {
            code: code,
            email: buyerEmailForRead,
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
              ticketCount: n, buyerEmail: buyerEmailForRead
            }
          }
        });
        roomShareNotice = null;
      } else {
        window.BC_SALE_STATE.saveState({ roomShareCode: code, roomShareValidated: null });
        roomShareNotice = { kind: 'error', text: roomShareErrorMessage(data && data.error_code, data) };
      }
    } catch (e) {
      if (seq !== roomShareValidationSeq) return;
      roomShareNotice = { kind: 'error', text: 'Não foi possível validar o código agora. Tente novamente.' };
    } finally {
      if (seq === roomShareValidationSeq) roomShareValidating = false;
    }
    var fresh = freshState();
    renderRoomShareCode(fresh);
    renderOrderBreakdown(fresh);
    refreshParticipantRoomStatus();
  }

  async function validateRoomShareFromBox() {
    var input = document.getElementById('room-share-code-input');
    var code = normalizeRoomShareCode(input ? input.value : freshState().roomShareCode);
    if (!ROOM_SHARE_CODE_RE.test(code)) {
      roomShareNotice = { kind: 'error', text: 'Informe um código válido (formato BDC-12345).' };
      renderRoomShareCode(freshState());
      return;
    }
    /* Sem pacote ainda (resumo aberto direto, pergunta 14): a RPC exige
       o pacote e devolveria PACKAGE_NOT_FOUND — não chama o servidor.
       Guarda o código (provisório, como sem login) e manda escolher o
       pacote; a validação acontece no resumo, com o pacote escolhido. */
    if (!freshState().packageCode) {
      window.BC_SALE_STATE.saveState({ roomShareCode: code });
      roomShareNotice = { kind: 'info', text: 'Código ' + code + ' guardado. Agora escolha seu pacote para validar o desconto — a validação acontece no resumo.' };
      renderRoomShareCode(freshState());
      return;
    }
    if (!buyerEmailForRead) {
      window.BC_SALE_STATE.saveState({ roomShareCode: code });
      roomShareNotice = { kind: 'error', text: 'Entre na sua conta para validar o código — o código só vale comprando com o mesmo e-mail que a compradora registrou para você.' };
      renderRoomShareCode(freshState());
      return;
    }
    await runRoomShareValidation(code);
  }

  /* Código guardado (link do convite, hospedagem ou validação antiga):
     ao abrir o resumo logado, reconfere de verdade com os e-mails
     atuais — a validação não congela entre páginas. Sem login ou sem
     pacote, fica provisório (pergunta 14). */
  async function autoValidateRoomShareCode() {
    var st = freshState();
    var code = String(st.roomShareCode || '');
    if (!code || !ROOM_SHARE_CODE_RE.test(code)) return;
    if (st.lodging && st.lodging.innId) return;
    if (!st.packageCode) return;
    if (!buyerEmailForRead) return;
    await runRoomShareValidation(code);
  }

  /* Trava do código no Prosseguir (Max, 12/12/2026):
     - validado e atual: libera só com todo participante dentro do
       quarto (declarado ou já vinculado) e e-mails distintos;
     - validado mas velho (e-mail/quantidade/pacote/conta mudaram):
       reconfere e trava até a resposta;
     - código digitado em formato válido e não validado: trava em
       qualquer pacote — nunca ignora em silêncio;
     - Experience/Confort sem quarto próprio e sem código: não fecha.
     Essencial/Monte sem código fecha (hospedagem por conta própria). */
  function validateRoomShareGate() {
    var st = freshState();
    if (st.lodging && st.lodging.innId) return true;
    if (!st.packageCode) return true;
    var box = document.getElementById('room-share-code-box');
    var scrollToBox = function () {
      if (box && typeof box.scrollIntoView === 'function') box.scrollIntoView({ behavior: 'smooth', block: 'start' });
    };
    var v = validatedRoomShare(st);
    if (v && v.code) {
      if (roomShareValidating || roomShareValidationStale(st)) {
        if (!roomShareValidating && buyerEmailForRead) runRoomShareValidation(v.code);
        roomShareNotice = { kind: 'info', text: 'Conferindo o código com os e-mails atuais…' };
        renderRoomShareCode(st);
        scrollToBox();
        return false;
      }
      var emails = participantEmails(st);
      var seen = {};
      var partsBox = document.getElementById('participants-box');
      var failOnFicha = function (idx, text) {
        if (idx >= 0 && partsBox && typeof partsBox.querySelector === 'function') {
          var errEl = partsBox.querySelector('[data-part-error="' + idx + '"]');
          if (errEl) { errEl.textContent = text; errEl.style.display = 'block'; }
          var card = partsBox.querySelector('[data-participant-card="' + idx + '"]');
          if (card && typeof card.scrollIntoView === 'function') {
            card.scrollIntoView({ behavior: 'smooth', block: 'center' });
            return;
          }
        }
        roomShareNotice = { kind: 'error', text: text };
        renderRoomShareCode(st);
        scrollToBox();
      };
      for (var i = 0; i < emails.length; i++) {
        var norm = String(emails[i] || '').trim().toLowerCase();
        if (!norm) continue;
        if (seen[norm]) {
          failOnFicha(i - 1, 'E-mail repetido: cada participante precisa do próprio e-mail.');
          return false;
        }
        seen[norm] = true;
        var status = roomStatusForEmail(v, norm);
        if (status === 'not_declared') {
          failOnFicha(i - 1, i === 0
            ? 'Este código não é para o seu e-mail. Peça para ' + (v.buyerName || 'a dona do quarto') + ' te cadastrar na Minha Conta.'
            : 'Não cadastrado por ' + (v.buyerName || 'a dona do quarto') + '. Peça para ela cadastrar este e-mail na Minha Conta.');
          return false;
        }
        if (status === 'other_lodging') {
          failOnFicha(i - 1, 'Este e-mail já tem outra hospedagem confirmada.');
          return false;
        }
        if (status === 'already_linked') {
          failOnFicha(i - 1, i === 0
            ? 'Este código já foi usado por você para este quarto.'
            : 'Este e-mail já está vinculado a este quarto. Tire esta pessoa do pedido para concluir.');
          return false;
        }
      }
      return true;
    }
    var typed = normalizeRoomShareCode(st.roomShareCode);
    if (ROOM_SHARE_CODE_RE.test(typed)) {
      roomShareNotice = {
        kind: 'error',
        text: 'Valide o código do quarto compartilhado para concluir — ou apague o código para continuar sem ele.'
      };
      renderRoomShareCode(st);
      scrollToBox();
      return false;
    }
    if (!packageIncludesLodgingResumo(st)) return true;
    roomShareNotice = {
      kind: 'error',
      text: 'Para concluir sem escolher um quarto, informe e valide o código do quarto compartilhado — ou volte e escolha a sua hospedagem.'
    };
    renderRoomShareCode(st);
    scrollToBox();
    return false;
  }

  async function checkUserAndRenderAuthCard(state) {
    var container = document.getElementById('auth-state-container');
    if (!container) return;

    var user = null;
    if (window.BC_SALE_STATE && window.BC_SALE_STATE.getCurrentUser) {
      user = await window.BC_SALE_STATE.getCurrentUser();
    }

    if (user) {
      // Usuário Autenticado
      var email = user.email || 'Comprador';
      var metadata = user.user_metadata || {};
      var fullName = metadata.full_name || email.split('@')[0];
      var phone = metadata.phone || 'Não informado';
      buyerNameForRead = fullName;
      buyerEmailForRead = email;
      /* Troca de conta: a validação do código era do e-mail anterior — o
         código volta a provisório e é validado de novo para este e-mail
         (autoValidateRoomShareCode roda logo depois, no init). */
      var stAuth = freshState();
      var vAuth = stAuth.roomShareValidated;
      if (vAuth && vAuth.code && String(vAuth.email || '').toLowerCase() !== String(email).toLowerCase()) {
        window.BC_SALE_STATE.saveState({ roomShareValidated: null });
        roomShareNotice = null;
        renderRoomShareCode(freshState());
        renderOrderBreakdown(freshState());
      }
      renderParticipantsRead(freshState());
      refreshParticipantRoomStatus();
      renderRoomShareCode(freshState());

      container.innerHTML = 
        '<div style="background:#071f2b;border:1.5px solid rgba(63,184,176,0.4);border-radius:20px;padding:1.75rem;box-shadow:0 10px 30px rgba(0,0,0,0.5);">' +
          '<div style="display:flex;align-items:center;gap:0.75rem;margin-bottom:1rem;">' +
            '<div style="width:40px;height:40px;border-radius:50%;background:rgba(63,184,176,0.2);display:flex;align-items:center;justify-content:center;font-size:1.2rem;color:var(--turq);">👤</div>' +
            '<div>' +
              '<span class="flow-mod-tag" style="background:rgba(63,184,176,0.2);color:var(--turq);">✓ Titular Autenticado</span>' +
              '<h3 style="font-size:1.1rem;font-weight:800;color:#FFF;margin:0.2rem 0;">' + fullName + '</h3>' +
            '</div>' +
          '</div>' +
          '<div style="font-size:0.85rem;color:var(--muted);line-height:1.6;margin-bottom:1.25rem;">' +
            '<div><strong>E-mail:</strong> ' + email + '</div>' +
            '<div><strong>Telefone:</strong> ' + phone + '</div>' +
          '</div>' +
          '<p style="font-size:0.8rem;color:#94A3B8;margin-bottom:1.5rem;line-height:1.4;">' +
            'Seus ingressos, credenciais e vouchers oficiais do evento serão emitidos para esta conta.' +
          '</p>' +
          '<button type="button" class="btn btn-gold btn-block" id="btn-proceed-payment" style="font-size:1rem;padding:0.9rem;">' +
            'Prosseguir para Pagamento Seguro →' +
          '</button>' +
          '<button type="button" class="btn btn-outline btn-block btn-sm" id="btn-switch-account" style="margin-top:0.75rem;border-color:rgba(255,255,255,0.15);color:var(--muted);">' +
            'Trocar de Conta / Sair' +
          '</button>' +
        '</div>';

      var btnProceed = document.getElementById('btn-proceed-payment');
      if (btnProceed) {
        btnProceed.addEventListener('click', function () {
          if (!validateParticipants()) return;
          if (!validateBusBoarding()) return;
          if (!validateRoomCompanions()) return;
          if (!validateRoomShareGate()) return;
          /* Caminho morto com o gateway desligado: o clique é
             interceptado por checkout-payment.js em fase de captura,
             então este handler nunca roda quando aquele módulo
             carregou. Se ele NÃO carregou, este handler rodaria — e
             nunca pode afirmar registro: sem gateway ligado, não abrir
             o modal "Reserva Pronta para Pagamento!" (correção de Max,
             11/12/2026 — nada é registrado antes do pagamento). */
          if (!window.BC_CHECKOUT_PAYMENT || typeof window.BC_CHECKOUT_PAYMENT.isEnabled !== 'function' || !window.BC_CHECKOUT_PAYMENT.isEnabled()) return;
          var modal = document.getElementById('payment-redirect-modal');
          var nameSpan = document.getElementById('modal-buyer-name');
          var emailSpan = document.getElementById('modal-buyer-email');
          var totalSpan = document.getElementById('modal-buyer-total');

          if (nameSpan) nameSpan.textContent = fullName;
          if (emailSpan) emailSpan.textContent = email;
          if (totalSpan) {
            totalSpan.textContent = formatBRL(displayTotal(window.BC_SALE_STATE ? window.BC_SALE_STATE.getState() : {}));
          }

          if (modal) modal.style.display = 'flex';
        });
      }

      var btnSwitch = document.getElementById('btn-switch-account');
      if (btnSwitch) {
        btnSwitch.addEventListener('click', async function () {
          if (window.BC_SALE_STATE && window.BC_SALE_STATE.signOutUser) {
            await window.BC_SALE_STATE.signOutUser();
            await checkUserAndRenderAuthCard(state);
            // Atualiza badge no header
            var wrap = document.getElementById('flow-user-badge-wrap');
            if (wrap) wrap.innerHTML = '';
          }
        });
      }
    } else {
      // Usuário Não Autenticado
      buyerNameForRead = '';
      buyerEmailForRead = '';
      /* Sem login não há validação válida: o código volta a provisório
         (fica guardado) e é validado de novo depois do login. */
      var stOut = freshState();
      if (stOut.roomShareValidated) {
        window.BC_SALE_STATE.saveState({ roomShareValidated: null });
        roomShareNotice = null;
        renderRoomShareCode(freshState());
        renderOrderBreakdown(freshState());
        refreshParticipantRoomStatus();
      }
      container.innerHTML = 
        '<div style="background:#071f2b;border:1.5px solid rgba(244,196,0,0.4);border-radius:20px;padding:1.75rem;box-shadow:0 10px 30px rgba(0,0,0,0.5);text-align:center;">' +
          '<div style="width:48px;height:48px;border-radius:50%;background:rgba(244,196,0,0.15);display:flex;align-items:center;justify-content:center;font-size:1.5rem;color:var(--gold);margin:0 auto 1rem auto;">🔐</div>' +
          '<h3 style="font-size:1.15rem;font-weight:800;color:#FFF;margin:0 0 0.5rem 0;">Identifique-se para Concluir</h3>' +
          '<p style="font-size:0.85rem;color:var(--muted);line-height:1.5;margin-bottom:1.5rem;">' +
            'Para vincular sua titularidade, emitir os vouchers oficiais e prosseguir com segurança, faça login ou cadastre-se em instantes.' +
          '</p>' +
          '<button type="button" class="btn btn-gold btn-block" id="btn-open-auth-modal" style="font-size:0.95rem;padding:0.85rem;">' +
            'Entrar ou Criar Minha Conta para Finalizar' +
          '</button>' +
          '<p style="font-size:0.75rem;color:var(--muted);margin-top:0.75rem;">' +
            'Seu carrinho de compras não será perdido.' +
          '</p>' +
        '</div>';

      var btnOpenAuth = document.getElementById('btn-open-auth-modal');
      if (btnOpenAuth) {
        btnOpenAuth.addEventListener('click', function () {
          if (window.BC_SALE_STATE && window.BC_SALE_STATE.showAuthModal) {
            window.BC_SALE_STATE.showAuthModal(async function () {
              await checkUserAndRenderAuthCard(state);
              /* Login feito agora: com o e-mail da conta conhecido, o
                 código provisório (link do convite) é validado de verdade. */
              await autoValidateRoomShareCode();
              renderRoomShareCode(freshState());
            });
          }
        });
      }
    }
  }

  window.BC_INIT_RESUMO = initResumo;

  /* Validações da ficha do resumo expostas para o checkout: o clique no
     Prosseguir é interceptado por checkout-payment.js em fase de captura
     (stopImmediatePropagation), então o handler do botão daqui nunca roda
     no caminho do gateway. Quem chama é o confirmFinalStep, antes de
     montar o payload — mesma mensagem de erro no card, mesma rolagem
     até a ficha (correção da auditoria de nomes, 12/12/2026). */
  window.BC_RESUMO_VALIDATE = {
    participants: validateParticipants,
    busBoarding: validateBusBoarding,
    roomCompanions: validateRoomCompanions,
    roomShareGate: validateRoomShareGate
  };

})();
