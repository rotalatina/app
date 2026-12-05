/* ============================================================
   MINHA CONTA — Edição de Perfil e Metadados Legais
   ============================================================ */
(function (global) {
  'use strict';

  function formatPhone(value) {
    var digits = String(value || '').replace(/\D/g, '').slice(0, 11);
    if (digits.length === 0) return '';
    if (digits.length <= 2) return '(' + digits;
    if (digits.length <= 6) return '(' + digits.slice(0, 2) + ') ' + digits.slice(2);
    if (digits.length <= 10) {
      return '(' + digits.slice(0, 2) + ') ' + digits.slice(2, 6) + '-' + digits.slice(6);
    }
    return '(' + digits.slice(0, 2) + ') ' + digits.slice(2, 7) + '-' + digits.slice(7);
  }

  function validateProfile(values) {
    var errors = {};
    var name = String(values.fullName || '').trim();
    var phoneDigits = String(values.phone || '').replace(/\D/g, '');
    if (name.length < 3 || name.indexOf(' ') === -1) {
      errors.fullName = 'Informe seu nome completo (nome e sobrenome).';
    }
    if (phoneDigits.length < 10 || phoneDigits.length > 11) {
      errors.phone = 'Informe um telefone/WhatsApp válido com DDD.';
    }
    return { valid: Object.keys(errors).length === 0, errors: errors };
  }

  function formatAcceptance(isoDate, version) {
    if (!isoDate && !version) return 'Não registrado';
    var dateStr = isoDate ? new Date(isoDate).toLocaleDateString('pt-BR') : 'Data não informada';
    return version ? dateStr + ' (versão ' + version + ')' : dateStr;
  }

  async function initMinhaConta() {
    var loadingEl = document.getElementById('account-loading');
    var contentEl = document.getElementById('account-content');
    if (!loadingEl || !contentEl) return;

    var client = global.GPAuth && global.GPAuth.getClient();
    if (!client) {
      loadingEl.textContent = 'Erro ao inicializar cliente de autenticação.';
      return;
    }

    var emailEl = document.getElementById('account-email-display');
    var nameEl = document.getElementById('account-name');
    var phoneEl = document.getElementById('account-phone');
    var metaTermsEl = document.getElementById('meta-terms');
    var metaPrivacyEl = document.getElementById('meta-privacy');
    var errName = document.getElementById('err-account-name');
    var errPhone = document.getElementById('err-account-phone');
    var statusEl = document.getElementById('account-status');
    var form = document.getElementById('account-profile-form');

    // OS 84742: Zera campos antes de carregar identidade real do servidor (sem reutilizar cache/autofill)
    if (emailEl) emailEl.textContent = '—';
    if (nameEl) nameEl.value = '';
    if (phoneEl) phoneEl.value = '';

    var sessionRes = await client.auth.getSession();
    var session = sessionRes && sessionRes.data && sessionRes.data.session;
    if (!session || !session.user) {
      global.location.replace('../../criar-conta/index.html');
      return;
    }

    // Valida identidade real pelo servidor (auth.uid() da sessao atual)
    var user = session.user;
    if (typeof client.auth.getUser === 'function') {
      var freshUserRes = await client.auth.getUser();
      if (freshUserRes && freshUserRes.error) {
        try { await client.auth.signOut({ scope: 'local' }); } catch (_) {}
        global.location.replace('../../criar-conta/index.html');
        return;
      }
      if (freshUserRes && freshUserRes.data && freshUserRes.data.user) {
        user = freshUserRes.data.user;
      }
    }

    function applyUserToForm(u) {
      var uMeta = (u && u.user_metadata) || {};
      if (emailEl) emailEl.textContent = (u && u.email) || '—';
      if (nameEl) nameEl.value = String(uMeta.full_name || '').trim();
      if (phoneEl) phoneEl.value = formatPhone(uMeta.phone || '');
      if (metaTermsEl) metaTermsEl.textContent = formatAcceptance(uMeta.terms_accepted_at, uMeta.terms_version);
      if (metaPrivacyEl) metaPrivacyEl.textContent = formatAcceptance(uMeta.privacy_accepted_at, uMeta.privacy_version);
    }

    applyUserToForm(user);

    // OS 84741/84742: Oculta atalhos administrativos no menu superior para perfil somente scanner
    try {
      if (typeof client.rpc === 'function') {
        var myEstRes = await client.rpc('bdc2027_partner_staff_list_my_establishments');
        var myEstData = myEstRes && !myEstRes.error ? myEstRes.data : null;
        var myEstArr = Array.isArray(myEstData)
          ? myEstData
          : (myEstData && Array.isArray(myEstData.establishments) ? myEstData.establishments : []);
        var hasOwned = myEstArr.some(function (it) { return it && (it.partner_is_owner === true || it.is_admin_view === true); });
        var isScannerOnly = myEstArr.length > 0 && !hasOwned && myEstArr.every(function (it) {
          return it && String(it.partner_role || '').toLowerCase() === 'scanner';
        });
        if (isScannerOnly) {
          document.querySelectorAll('#gp-portal-nav a[href*="#caixa-entrada"], #gp-portal-nav a[href*="#lixeira"]').forEach(function (lnk) {
            lnk.style.display = 'none';
          });
        }
      }
    } catch (_) {}

    loadingEl.hidden = true;
    contentEl.hidden = false;

    phoneEl.addEventListener('input', function () {
      phoneEl.value = formatPhone(phoneEl.value);
    });

    form.addEventListener('submit', async function (e) {
      e.preventDefault();
      var res = validateProfile({ fullName: nameEl.value, phone: phoneEl.value });
      errName.textContent = res.errors.fullName || '';
      errPhone.textContent = res.errors.phone || '';
      nameEl.setAttribute('aria-invalid', res.errors.fullName ? 'true' : 'false');
      phoneEl.setAttribute('aria-invalid', res.errors.phone ? 'true' : 'false');

      if (!res.valid) {
        statusEl.hidden = false;
        statusEl.className = 'gp-alert gp-alert-danger gp-form-status';
        statusEl.textContent = 'Revise os campos destacados antes de salvar.';
        return;
      }

      var saveBtn = document.getElementById('btn-save-profile');
      saveBtn.disabled = true;
      var updateRes = await client.auth.updateUser({
        data: {
          full_name: nameEl.value.trim(),
          phone: phoneEl.value.trim()
        }
      });
      saveBtn.disabled = false;

      if (updateRes.error) {
        statusEl.hidden = false;
        statusEl.className = 'gp-alert gp-alert-danger gp-form-status';
        statusEl.textContent = updateRes.error.message || 'Não foi possível atualizar os dados.';
        return;
      }

      if (updateRes.data && updateRes.data.user) {
        applyUserToForm(updateRes.data.user);
      } else if (typeof client.auth.getUser === 'function') {
        var refreshed = await client.auth.getUser();
        if (refreshed && refreshed.data && refreshed.data.user) {
          applyUserToForm(refreshed.data.user);
        }
      }

      statusEl.hidden = false;
      statusEl.className = 'gp-alert gp-alert-info gp-form-status';
      statusEl.textContent = 'Dados da conta atualizados com sucesso.';
    });
  }

  if (typeof document !== 'undefined') {
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', initMinhaConta);
    } else {
      initMinhaConta();
    }
  }

  global.GPAccount = {
    formatPhone: formatPhone,
    validateProfile: validateProfile,
    formatAcceptance: formatAcceptance,
    initMinhaConta: initMinhaConta
  };
})(typeof window !== 'undefined' ? window : globalThis);
