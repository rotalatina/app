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

    // Pacote
    if (pkgNameEl) pkgNameEl.textContent = 'Pacote ' + (state.packageName || state.packageCode);
    if (pkgPriceEl) pkgPriceEl.textContent = 'R$ ' + Number(state.basePrice || 0).toLocaleString('pt-BR');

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
          var modal = document.getElementById('payment-redirect-modal');
          var nameSpan = document.getElementById('modal-buyer-name');
          var emailSpan = document.getElementById('modal-buyer-email');
          var totalSpan = document.getElementById('modal-buyer-total');

          if (nameSpan) nameSpan.textContent = fullName;
          if (emailSpan) emailSpan.textContent = email;
          if (totalSpan && window.BC_SALE_STATE) {
            totalSpan.textContent = 'R$ ' + window.BC_SALE_STATE.calculateTotal(state).toLocaleString('pt-BR');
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
