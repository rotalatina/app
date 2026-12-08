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
      if (window.BC_SOFT_NAV && typeof window.BC_SOFT_NAV.navigate === 'function') {
        window.BC_SOFT_NAV.navigate('./index.html#formatos');
      } else {
        window.location.href = './index.html#formatos';
      }
      return;
    }

    // 1. Renderiza cabeçalho e stepper compartilhado
    if (window.BC_SALE_STATE && window.BC_SALE_STATE.renderFlowHeader) {
      window.BC_SALE_STATE.renderFlowHeader('flow-header-container', 'resumo', './adicionais.html');
    }

    // 2. Renderiza detalhamento completo do pedido
    renderOrderBreakdown(state);

    // 2b. Ficha dos demais participantes (a quantidade de ingressos nasce
    // no index, onde se escolhe o pacote — aqui ela só aparece no resumo)
    renderParticipants(state);

    // 2c. Re-render do resumo quando a forma de pagamento muda no painel
    // (o painel é criado por checkout-payment.js, depois deste init).
    bindPaymentPlanRerender();

    // 3. Verifica autenticação do comprador e renderiza o card correspondente
    await checkUserAndRenderAuthCard(state);

    // 4. Modal de confirmação
    var closePayModal = document.getElementById('btn-close-pay-modal');
    if (closePayModal) {
      closePayModal.addEventListener('click', function () {
        var modal = document.getElementById('payment-redirect-modal');
        if (modal) modal.style.display = 'none';
      });
    }
  }

  /* Nome do titular para a leitura "Quem vai" (só existe depois do
     login; antes disso o resumo mostra "Você (comprador)"). */
  var buyerNameForRead = '';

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

  function renderOrderBreakdown(state) {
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
    var lodgingExtra = 0;
    if (state.lodging && state.lodging.innName) {
      if (lodgingTitleEl) {
        lodgingTitleEl.textContent = state.lodging.innName + (state.lodging.isBlueSeal ? ' 🛡️' : '');
      }
      lodgingExtra = (window.BC_SALE_STATE && typeof window.BC_SALE_STATE.lodgingExtra === 'function')
        ? window.BC_SALE_STATE.lodgingExtra(state) : Number(state.lodging.price || 0);
      var coveredPersons = (window.BC_SALE_STATE && typeof window.BC_SALE_STATE.lodgingCoveredPersons === 'function')
        ? window.BC_SALE_STATE.lodgingCoveredPersons(state) : ticketCount;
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
        if (lodgingExtra <= 0) lodgingDescEl.textContent += ' Sem acréscimo.';
      }
      if (lodgingLinesEl) {
        var line = function (label, value) {
          return '<div class="review-detail-line"><span>' + label + '</span><strong>' + value + '</strong></div>';
        };
        var rows = '';
        rows += line('Pousada', escapeHtml(state.lodging.innName));
        rows += line('Quarto', state.lodging.mode === 'privativo' ? 'Privativo' : 'Compartilhado');
        if (state.lodging.mode === 'privativo') {
          if (state.lodging.roomName) rows += line('Nome do quarto', escapeHtml(state.lodging.roomName) + ' (' + (state.lodging.guestsCount || 1) + ' vagas)');
          rows += line('Tarifa da pousada', formatBRL(fullPrice));
        } else {
          rows += line('Vagas', coveredPersons + (coveredPersons > 1 ? ' pessoas' : ' pessoa'));
          if (profileLabel) rows += line('Perfil', profileLabel);
          rows += line('Tarifa da pousada', formatBRL(fullPrice) + ' por pessoa × ' + coveredPersons + (coveredPersons > 1 ? ' pessoas' : ' pessoa'));
        }
        rows += line('Extra da hospedagem', lodgingExtra > 0 ? formatBRL(lodgingExtra) : 'Incluso no pacote');
        lodgingLinesEl.innerHTML = rows;
      }
      if (lodgingPriceEl) {
        lodgingPriceEl.textContent = formatBRL(lodgingExtra);
      }
    } else {
      if (lodgingTitleEl) lodgingTitleEl.textContent = 'Hospedagem por conta própria';
      if (lodgingDescEl) lodgingDescEl.textContent = 'Você organizará sua hospedagem de forma independente em Araçatiba.';
      if (lodgingLinesEl) lodgingLinesEl.innerHTML = '';
      if (lodgingPriceEl) lodgingPriceEl.textContent = 'R$ 0';
    }
    if (subLodgingEl) subLodgingEl.textContent = formatBRL(lodgingExtra);

    // Adicionais
    if (addonsListEl) {
      var addons = Array.isArray(state.addons) ? state.addons : [];
      if (addons.length === 0) {
        addonsListEl.innerHTML = '<p style="color:var(--muted);font-size:0.85rem;margin:0.5rem 0;">Nenhum serviço adicional selecionado.</p>';
      } else {
        var hospQty = (window.BC_SALE_STATE && typeof window.BC_SALE_STATE.lodgingAddonQty === 'function')
          ? window.BC_SALE_STATE.lodgingAddonQty(state) : 0;
        var hospCovered = (window.BC_SALE_STATE && typeof window.BC_SALE_STATE.lodgingCoveredPersons === 'function')
          ? window.BC_SALE_STATE.lodgingCoveredPersons(state) : ticketCount;
        addonsListEl.innerHTML = addons.map(function (item) {
          var qty = Number(item.quantity || 1);
          var unit = Number(item.unitPrice != null ? item.unitPrice : item.price || 0);
          var itemTotal = Number(item.lineTotal);
          if (!Number.isFinite(itemTotal)) itemTotal = unit * qty;
          var isExtra = item.isExtra === true;
          var detail = isExtra
            ? '<small class="review-extra-detail">Compra extra · ' + qty + 'x R$ ' +
              unit.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) +
              (item.includedInPackage ? ' · Já incluso no pacote' : '') +
              '</small>'
            : '';
          /* O adicional Hospedagem (Essencial/Monte): mostra a quantidade Q
             e as pessoas hospedadas — sem falar de crédito (o crédito
             nunca aparece para o cliente; decisão do Max, 08/12/2026). */
          var code = String((item.code || item.key || '')).toLowerCase();
          if (code === 'hospedagem' && hospQty > 0) {
            detail += '<small class="review-extra-detail">' + hospQty + ' unidade' + (hospQty > 1 ? 's' : '') +
              ' · ' + hospCovered + (hospCovered > 1 ? ' pessoas hospedadas' : ' pessoa hospedada') + '</small>';
          }
          return '<div style="display:flex;justify-content:space-between;align-items:center;padding:0.4rem 0;border-bottom:1px solid rgba(255,255,255,0.05);">' +
            '<div style="font-size:0.88rem;color:#FFF;">' +
              '<strong>' + (item.name || item.label || item.key) + '</strong>' +
              (qty > 1 ? ' <small style="color:var(--muted);">(x' + qty + ')</small>' : '') +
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
    if (window.BC_SALE_STATE) {
      var total = window.BC_SALE_STATE.calculateTotal(state);
      var formatted = formatBRL(total);
      if (finalTotalEl) finalTotalEl.textContent = formatted;
      if (bannerTotalEl) bannerTotalEl.textContent = formatted;
      if (subAddonsEl) subAddonsEl.textContent = formatBRL(Math.max(0, total - pkgSubtotal - lodgingExtra));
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
    var rows = '<div class="review-who-title">Quem vai</div>' +
      '<div class="review-who-row"><span>1 · ' + escapeHtml(buyerNameForRead || 'Você (comprador)') + '</span><span class="review-who-tag">Titular</span></div>';
    for (var i = 0; i < n - 1; i++) {
      var name = parts[i] && parts[i].full_name ? String(parts[i].full_name).trim() : '';
      rows += '<div class="review-who-row"><span>' + (i + 2) + ' · ' + (name ? escapeHtml(name) : 'Dados a preencher abaixo') + '</span></div>';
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

  /* Ficha simples dos demais participantes (nome, celular e e-mail).
     Sem botão de salvar: os dados ficam no estado da compra e só são
     gravados no pedido quando o gateway confirmar o pagamento. */
  function renderParticipants(state) {
    var box = document.getElementById('participants-box');
    if (!box || !window.BC_SALE_STATE) return;
    var n = window.BC_SALE_STATE.ticketCount(state);
    if (n <= 1) { box.innerHTML = ''; return; }
    var parts = Array.isArray(state.participants) ? state.participants : [];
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
        '<div data-part-error="' + i + '" style="display:none;font-size:0.8rem;color:#F87171;margin-top:0.6rem;"></div>' +
        '</div>';
    }
    box.innerHTML = html;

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
      renderParticipantsRead(freshState());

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
          var modal = document.getElementById('payment-redirect-modal');
          var nameSpan = document.getElementById('modal-buyer-name');
          var emailSpan = document.getElementById('modal-buyer-email');
          var totalSpan = document.getElementById('modal-buyer-total');

          if (nameSpan) nameSpan.textContent = fullName;
          if (emailSpan) emailSpan.textContent = email;
          if (totalSpan && window.BC_SALE_STATE) {
            totalSpan.textContent = 'R$ ' + window.BC_SALE_STATE.calculateTotal(window.BC_SALE_STATE.getState()).toLocaleString('pt-BR');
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
            });
          }
        });
      }
    }
  }

  window.BC_INIT_RESUMO = initResumo;

})();
