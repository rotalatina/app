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

    // 2b. Quantidade de ingressos e ficha dos demais participantes
    renderTicketCount(state);
    renderParticipants(state);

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

  function renderOrderBreakdown(state) {
    var pkgNameEl = document.getElementById('review-pkg-name');
    var pkgPriceEl = document.getElementById('review-pkg-price');
    var lodgingTitleEl = document.getElementById('review-lodging-title');
    var lodgingDescEl = document.getElementById('review-lodging-desc');
    var lodgingPriceEl = document.getElementById('review-lodging-price');
    var addonsListEl = document.getElementById('review-addons-list');
    var finalTotalEl = document.getElementById('review-final-total');
    var bannerTotalEl = document.getElementById('banner-total-display');

    // Pacote (o preço multiplica pela quantidade de ingressos)
    var ticketCount = (window.BC_SALE_STATE && typeof window.BC_SALE_STATE.ticketCount === 'function')
      ? window.BC_SALE_STATE.ticketCount(state) : 1;
    if (pkgNameEl) pkgNameEl.textContent = 'Pacote ' + (state.packageName || state.packageCode) + (ticketCount > 1 ? ' × ' + ticketCount + ' ingressos' : '');
    if (pkgPriceEl) pkgPriceEl.textContent = 'R$ ' + (Number(state.basePrice || 0) * ticketCount).toLocaleString('pt-BR');

    // Hospedagem
    if (state.lodging && state.lodging.innName) {
      if (lodgingTitleEl) {
        lodgingTitleEl.textContent = state.lodging.innName + (state.lodging.isBlueSeal ? ' 🛡️' : '');
      }
      /* Extra da hospedagem acima do crédito de R$ 350 por pessoa; zero quando a tarifa está coberta. */
      var lodgingExtra = (window.BC_SALE_STATE && typeof window.BC_SALE_STATE.lodgingExtra === 'function')
        ? window.BC_SALE_STATE.lodgingExtra(state) : Number(state.lodging.price || 0);
      if (lodgingDescEl) {
        if (state.lodging.mode === 'privativo') {
          lodgingDescEl.textContent = 'Quarto Privativo Inteiro' + (state.lodging.roomName ? ' — ' + state.lodging.roomName : '') + ' (' + (state.lodging.guestsCount || 1) + ' vagas).';
          if (ticketCount > 1) lodgingDescEl.textContent += ' Crédito de R$ 350 × ' + ticketCount + ' participantes.';
        } else {
          lodgingDescEl.textContent = 'Quarto Coletivo Compartilhado (Perfil ' + (state.lodging.profile || 'misto') + ').';
        }
        if (lodgingExtra <= 0) lodgingDescEl.textContent += ' Sem acréscimo.';
      }
      if (lodgingPriceEl) {
        lodgingPriceEl.textContent = 'R$ ' + Number(lodgingExtra || 0).toLocaleString('pt-BR');
      }
    } else {
      if (lodgingTitleEl) lodgingTitleEl.textContent = 'Hospedagem por conta própria';
      if (lodgingDescEl) lodgingDescEl.textContent = 'Você organizará sua hospedagem de forma independente em Araçatiba.';
      if (lodgingPriceEl) lodgingPriceEl.textContent = 'R$ 0';
    }

    // Adicionais
    if (addonsListEl) {
      var addons = Array.isArray(state.addons) ? state.addons : [];
      if (addons.length === 0) {
        addonsListEl.innerHTML = '<p style="color:var(--muted);font-size:0.85rem;margin:0.5rem 0;">Nenhum serviço adicional selecionado.</p>';
      } else {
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
          return '<div style="display:flex;justify-content:space-between;align-items:center;padding:0.4rem 0;border-bottom:1px solid rgba(255,255,255,0.05);">' +
            '<div style="font-size:0.88rem;color:#FFF;">' +
              '<strong>' + (item.name || item.label || item.key) + '</strong>' +
              (qty > 1 ? ' <small style="color:var(--muted);">(x' + qty + ')</small>' : '') +
              detail +
            '</div>' +
            '<div style="font-size:0.88rem;font-weight:700;color:var(--gold);">' +
              'R$ ' + itemTotal.toLocaleString('pt-BR') +
            '</div>' +
          '</div>';
        }).join('');
      }
    }

    // Total Geral
    if (window.BC_SALE_STATE) {
      var total = window.BC_SALE_STATE.calculateTotal(state);
      var formatted = 'R$ ' + total.toLocaleString('pt-BR');
      if (finalTotalEl) finalTotalEl.textContent = formatted;
      if (bannerTotalEl) bannerTotalEl.textContent = formatted;
    }
  }

  /* Quantidade máxima de ingressos por compra: no privativo, a capacidade
     do quarto escolhido; no coletivo ou sem hospedagem, 10 por compra. */
  function maxTickets(state) {
    var lod = state && state.lodging;
    if (lod && lod.innId && lod.mode === 'privativo') {
      var cap = Number(lod.guestsCount || lod.occupancy || 0);
      if (Number.isFinite(cap) && cap >= 1) return Math.floor(cap);
    }
    return 10;
  }

  function freshState() {
    return window.BC_SALE_STATE ? window.BC_SALE_STATE.getState() : {};
  }

  function rerenderAll() {
    var st = freshState();
    renderOrderBreakdown(st);
    renderTicketCount(st);
    renderParticipants(st);
  }

  /* Seletor de quantidade de ingressos (página final, antes de pagar).
     Sem botão de salvar: a quantidade fica no estado da compra e só vai
     para o pedido quando o pagamento for confirmado. */
  function renderTicketCount(state) {
    var box = document.getElementById('ticket-count-box');
    if (!box || !window.BC_SALE_STATE) return;
    var n = window.BC_SALE_STATE.ticketCount(state);
    var max = maxTickets(state);
    if (n > max) n = max;
    var lod = state.lodging || {};
    var hint = '';
    if (lod.innId && lod.mode === 'privativo') {
      hint = 'O quarto comporta até ' + max + (max === 1 ? ' pessoa.' : ' pessoas.') + ' O crédito de hospedagem é R$ 350 por ingresso.';
    } else if (lod.innId) {
      hint = 'Cada ingresso é uma vaga no quarto coletivo, com os seus R$ 350 de crédito.';
    } else {
      hint = 'Cada ingresso inclui a entrada no evento; a hospedagem é por conta própria.';
    }
    box.innerHTML =
      '<div style="display:flex;justify-content:space-between;align-items:center;gap:1rem;">' +
        '<div>' +
          '<span class="flow-mod-tag">Ingressos</span>' +
          '<h3 style="font-size:1.15rem;font-weight:800;color:#FFF;margin:0.25rem 0;">Quantos ingressos?</h3>' +
          '<p style="font-size:0.82rem;color:var(--muted);margin:0;">' + hint + '</p>' +
        '</div>' +
        '<div style="display:flex;align-items:center;gap:0.6rem;flex-shrink:0;">' +
          '<button type="button" id="ticket-minus" aria-label="Menos um ingresso" style="width:40px;height:40px;border-radius:12px;border:1px solid rgba(255,255,255,0.2);background:rgba(4,9,21,0.6);color:#FFF;font-size:1.3rem;font-weight:800;cursor:pointer;"' + (n <= 1 ? ' disabled' : '') + '>−</button>' +
          '<span id="ticket-count-val" style="min-width:86px;text-align:center;font-size:1.15rem;font-weight:800;color:var(--gold);">' + n + (n === 1 ? ' ingresso' : ' ingressos') + '</span>' +
          '<button type="button" id="ticket-plus" aria-label="Mais um ingresso" style="width:40px;height:40px;border-radius:12px;border:1px solid rgba(255,255,255,0.2);background:rgba(4,9,21,0.6);color:#FFF;font-size:1.3rem;font-weight:800;cursor:pointer;"' + (n >= max ? ' disabled' : '') + '>+</button>' +
        '</div>' +
      '</div>';

    var minus = document.getElementById('ticket-minus');
    var plus = document.getElementById('ticket-plus');
    function setCount(next) {
      var st = freshState();
      var capped = Math.max(1, Math.min(maxTickets(st), next));
      var parts = Array.isArray(st.participants) ? st.participants.slice(0, Math.max(0, capped - 1)) : [];
      while (parts.length < Math.max(0, capped - 1)) parts.push({ full_name: '', email: '', phone: '' });
      window.BC_SALE_STATE.saveState({ ticketCount: capped, participants: parts });
      rerenderAll();
    }
    if (minus) minus.addEventListener('click', function () { setCount(n - 1); });
    if (plus) plus.addEventListener('click', function () { setCount(n + 1); });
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
        '<input type="tel" data-part-field="phone" data-part-idx="' + i + '" value="' + escapeHtml(p.phone || '') + '" placeholder="(00) 00000-0000" autocomplete="off" style="' + inputStyle + '"></div>' +
        '<div><label style="' + labelStyle + '">E-mail</label>' +
        '<input type="email" data-part-field="email" data-part-idx="' + i + '" value="' + escapeHtml(p.email || '') + '" placeholder="email@exemplo.com" autocomplete="off" style="' + inputStyle + '"></div>' +
        '</div>' +
        '<div data-part-error="' + i + '" style="display:none;font-size:0.8rem;color:#F87171;margin-top:0.6rem;"></div>' +
        '</div>';
    }
    box.innerHTML = html;

    /* Um único ouvinte no container (delegação): cada tecla digitada já
       fica no estado da compra, sem botão de salvar. Anexado uma só vez —
       o render roda de novo a cada mudança de quantidade. */
    if (!box.__participantsListener) {
      box.__participantsListener = true;
      box.addEventListener('input', function (ev) {
        var input = ev && ev.target;
        if (!input || typeof input.getAttribute !== 'function') return;
        var field = input.getAttribute('data-part-field');
        var idx = Number(input.getAttribute('data-part-idx'));
        if (!field || !Number.isFinite(idx)) return;
        var st = freshState();
        var arr = Array.isArray(st.participants) ? st.participants.slice() : [];
        while (arr.length <= idx) arr.push({ full_name: '', email: '', phone: '' });
        arr[idx][field] = input.value;
        window.BC_SALE_STATE.saveState({ participants: arr });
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
      var digits = String(entry.phone || '').replace(/\D/g, '');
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
