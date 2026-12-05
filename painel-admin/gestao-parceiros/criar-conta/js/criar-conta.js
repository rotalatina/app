/* ============================================================
   ACESSO À GESTÃO DE PARCEIROS — Login, Cadastro e Recuperação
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

  function evaluatePasswordStrength(password) {
    var pwd = String(password || '');
    if (!pwd) return { score: 0, label: 'aguardando', color: '#EF4444', percent: 0 };

    var score = 0;
    if (pwd.length >= 8) score += 1;
    if (/[A-Z]/.test(pwd) && /[a-z]/.test(pwd)) score += 1;
    if (/\d/.test(pwd)) score += 1;
    if (/[^A-Za-z0-9]/.test(pwd)) score += 1;

    if (score <= 1) return { score: score, label: 'fraca (use 8+ caracteres, letras e números)', color: '#EF4444', percent: 25 };
    if (score === 2) return { score: score, label: 'média', color: '#F59E0B', percent: 55 };
    if (score === 3) return { score: score, label: 'boa', color: '#0EA5E9', percent: 80 };
    return { score: score, label: 'forte', color: '#10B981', percent: 100 };
  }

  function validateForm(values) {
    var errors = {};
    var name = String(values.fullName || '').trim();
    var email = String(values.email || '').trim();
    var phoneDigits = String(values.phone || '').replace(/\D/g, '');
    var password = String(values.password || '');
    var passwordConfirm = String(values.passwordConfirm || '');

    if (name.length < 3 || name.indexOf(' ') === -1) {
      errors.fullName = 'Informe seu nome completo (nome e sobrenome).';
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      errors.email = 'Informe um e-mail válido.';
    }
    if (phoneDigits.length < 10 || phoneDigits.length > 11) {
      errors.phone = 'Informe um telefone/WhatsApp válido com DDD.';
    }
    if (password.length < 8) {
      errors.password = 'A senha deve ter no mínimo 8 caracteres.';
    }
    if (!passwordConfirm || password !== passwordConfirm) {
      errors.passwordConfirm = 'As senhas não coincidem.';
    }
    if (!values.acceptTerms) {
      errors.acceptTerms = 'É necessário aceitar os Termos de Uso.';
    }
    if (!values.acceptPrivacy) {
      errors.acceptPrivacy = 'É necessário aceitar a Política de Privacidade.';
    }

    return { valid: Object.keys(errors).length === 0, errors: errors };
  }

  function validateLogin(values) {
    var errors = {};
    var email = String(values.email || '').trim();
    var password = String(values.password || '');
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      errors.email = 'Informe um e-mail válido.';
    }
    if (!password) {
      errors.password = 'Informe sua senha.';
    }
    return { valid: Object.keys(errors).length === 0, errors: errors };
  }

  function validateForgot(values) {
    var errors = {};
    var email = String(values.email || '').trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      errors.email = 'Informe um e-mail válido.';
    }
    return { valid: Object.keys(errors).length === 0, errors: errors };
  }

  function initSignupPage() {
    var form = document.getElementById('partner-signup-form');
    if (!form) return;

    // Alternância de visões (login | signup | forgot)
    var tabs = document.querySelectorAll('[data-view]');
    var panels = document.querySelectorAll('[data-view-panel]');
    function switchView(view) {
      panels.forEach(function (p) {
        p.hidden = p.getAttribute('data-view-panel') !== view;
      });
      tabs.forEach(function (t) {
        var active = t.getAttribute('data-view') === view;
        t.classList.toggle('is-active', active);
        t.setAttribute('aria-selected', active ? 'true' : 'false');
      });
    }

    document.querySelectorAll('[data-view], [data-switch-view]').forEach(function (el) {
      el.addEventListener('click', function () {
        var target = el.getAttribute('data-view') || el.getAttribute('data-switch-view');
        if (target) switchView(target);
      });
    });

    var initialHash = (global.location && global.location.hash) || '';
    if (initialHash === '#signup' || initialHash === '#forgot') {
      switchView(initialHash.slice(1));
    }

    var initialSearch = (global.location && global.location.search) || '';
    if (initialSearch && /[?&]reset=success(?:&|$)/i.test(initialSearch)) {
      switchView('login');
      var resetDoneStatus = document.getElementById('login-status');
      if (resetDoneStatus) {
        resetDoneStatus.hidden = false;
        resetDoneStatus.className = 'gp-alert gp-alert-info gp-form-status';
        resetDoneStatus.textContent = 'Senha atualizada com sucesso! Entre com sua nova senha.';
      }
      try {
        if (global.history && typeof global.history.replaceState === 'function') {
          global.history.replaceState(null, '', global.location.pathname);
        }
      } catch (_) {}
    }

    // Toggle de senha compartilhado (login + cadastro)
    document.querySelectorAll('.gp-toggle-pass').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var target = document.getElementById(btn.getAttribute('data-target'));
        if (!target) return;
        var showing = target.type === 'text';
        target.type = showing ? 'password' : 'text';
        btn.textContent = showing ? 'Mostrar' : 'Ocultar';
        btn.setAttribute('aria-pressed', showing ? 'false' : 'true');
      });
    });

    // Login (Supabase Auth)
    var loginForm = document.getElementById('partner-login-form');
    var loginEmail = document.getElementById('login-email');
    var loginPass = document.getElementById('login-password');
    var errLoginEmail = document.getElementById('err-login-email');
    var errLoginPass = document.getElementById('err-login-password');
    var loginStatus = document.getElementById('login-status');
    var loginBtn = document.getElementById('btn-submit-login');

    if (loginForm) {
      loginForm.addEventListener('submit', async function (e) {
        e.preventDefault();
        var res = validateLogin({ email: loginEmail.value, password: loginPass.value });
        errLoginEmail.textContent = res.errors.email || '';
        errLoginPass.textContent = res.errors.password || '';
        loginEmail.setAttribute('aria-invalid', res.errors.email ? 'true' : 'false');
        loginPass.setAttribute('aria-invalid', res.errors.password ? 'true' : 'false');

        if (!res.valid) {
          loginStatus.hidden = false;
          loginStatus.className = 'gp-alert gp-alert-danger gp-form-status';
          loginStatus.textContent = 'Preencha e-mail e senha válidos para continuar.';
          return;
        }

        var client = global.GPAuth && global.GPAuth.getClient();
        if (!client) {
          loginStatus.hidden = false;
          loginStatus.className = 'gp-alert gp-alert-danger gp-form-status';
          loginStatus.textContent = 'Serviço de autenticação indisponível no momento.';
          return;
        }

        var normalizedLoginEmail = loginEmail.value.trim().toLowerCase();
        if (loginBtn) loginBtn.disabled = true;

        // OS 84742: Se houver sessao ativa de outro e-mail, encerra localmente antes de autenticar a nova conta
        try {
          if (typeof client.auth.getSession === 'function') {
            var prevSessRes = await client.auth.getSession();
            var prevUserEmail = prevSessRes && prevSessRes.data && prevSessRes.data.session && prevSessRes.data.session.user && prevSessRes.data.session.user.email;
            if (prevUserEmail && String(prevUserEmail).trim().toLowerCase() !== normalizedLoginEmail) {
              await client.auth.signOut({ scope: 'local' });
              if (global.sessionStorage) global.sessionStorage.clear();
            }
          }
        } catch (_) {}

        var authRes = await client.auth.signInWithPassword({
          email: normalizedLoginEmail,
          password: loginPass.value
        });
        if (loginBtn) loginBtn.disabled = false;

        if (authRes.error) {
          var msg = authRes.error.message || 'Não foi possível entrar.';
          if (/email not confirmed/i.test(msg)) {
            msg = 'Seu e-mail ainda não foi confirmado. Verifique sua caixa de entrada antes de entrar.';
          } else if (/invalid login credentials/i.test(msg)) {
            msg = 'E-mail ou senha inválidos.';
          }
          loginStatus.hidden = false;
          loginStatus.className = 'gp-alert gp-alert-danger gp-form-status';
          loginStatus.textContent = msg;
          return;
        }

        var loggedEmail = authRes.data && authRes.data.user && String(authRes.data.user.email || '').trim().toLowerCase();
        if (!loggedEmail || loggedEmail !== normalizedLoginEmail) {
          try { await client.auth.signOut({ scope: 'local' }); } catch (_) {}
          loginStatus.hidden = false;
          loginStatus.className = 'gp-alert gp-alert-danger gp-form-status';
          loginStatus.textContent = 'A identidade autenticada não corresponde ao e-mail informado. Tente novamente.';
          return;
        }

        try { if (global.sessionStorage) global.sessionStorage.clear(); } catch (_) {}
        global.location.replace('../painel-parceiro/index.html');
      });
    }

    // Recuperação de senha (Supabase Auth)
    var forgotForm = document.getElementById('partner-forgot-form');
    var forgotEmail = document.getElementById('forgot-email');
    var errForgotEmail = document.getElementById('err-forgot-email');
    var forgotStatus = document.getElementById('forgot-status');
    var forgotBtn = document.getElementById('btn-submit-forgot');

    if (forgotForm) {
      forgotForm.addEventListener('submit', async function (e) {
        e.preventDefault();
        var res = validateForgot({ email: forgotEmail.value });
        errForgotEmail.textContent = res.errors.email || '';
        forgotEmail.setAttribute('aria-invalid', res.errors.email ? 'true' : 'false');

        if (!res.valid) {
          forgotStatus.hidden = false;
          forgotStatus.className = 'gp-alert gp-alert-danger gp-form-status';
          forgotStatus.textContent = 'Informe um e-mail válido para solicitar a recuperação.';
          return;
        }

        var client = global.GPAuth && global.GPAuth.getClient();
        if (!client) {
          forgotStatus.hidden = false;
          forgotStatus.className = 'gp-alert gp-alert-danger gp-form-status';
          forgotStatus.textContent = 'Serviço de autenticação indisponível no momento.';
          return;
        }

        if (forgotBtn) forgotBtn.disabled = true;
        var redirectTo = (global.ADMIN_CONFIG && global.ADMIN_CONFIG.PARTNER_RESET_PASSWORD_URL) || 'https://parceiros.rotalatina.com.br/redefinir-senha/';
        var resetRes = await client.auth.resetPasswordForEmail(forgotEmail.value.trim(), { redirectTo: redirectTo });
        if (forgotBtn) forgotBtn.disabled = false;

        if (resetRes.error) {
          forgotStatus.hidden = false;
          forgotStatus.className = 'gp-alert gp-alert-danger gp-form-status';
          forgotStatus.textContent = resetRes.error.message || 'Não foi possível solicitar a recuperação.';
          return;
        }

        forgotStatus.hidden = false;
        forgotStatus.className = 'gp-alert gp-alert-info gp-form-status';
        forgotStatus.textContent = 'Se o e-mail estiver cadastrado, enviaremos um link para redefinir sua senha.';
      });
    }

    // Redefinição de nova senha (quando acessado via link de recuperação)
    var resetForm = document.getElementById('partner-reset-form');
    var resetPass = document.getElementById('reset-password');
    var resetPassConfirm = document.getElementById('reset-password-confirm');
    var errResetPass = document.getElementById('err-reset-password');
    var errResetPassConfirm = document.getElementById('err-reset-password-confirm');
    var resetStatus = document.getElementById('reset-status');
    var resetBtn = document.getElementById('btn-submit-reset');

    if (resetForm) {
      resetForm.addEventListener('submit', async function (e) {
        e.preventDefault();
        var pwd = String(resetPass.value || '');
        var pwd2 = String(resetPassConfirm.value || '');
        errResetPass.textContent = pwd.length < 8 ? 'A senha deve ter no mínimo 8 caracteres.' : '';
        errResetPassConfirm.textContent = (!pwd2 || pwd !== pwd2) ? 'As senhas não coincidem.' : '';
        if (pwd.length < 8 || !pwd2 || pwd !== pwd2) {
          resetStatus.hidden = false;
          resetStatus.className = 'gp-alert gp-alert-danger gp-form-status';
          resetStatus.textContent = 'Corrija os campos de senha antes de salvar.';
          return;
        }
        var client = global.GPAuth && global.GPAuth.getClient();
        if (!client) return;
        if (resetBtn) resetBtn.disabled = true;
        var updRes = await client.auth.updateUser({ password: pwd });
        if (resetBtn) resetBtn.disabled = false;
        if (updRes.error) {
          resetStatus.hidden = false;
          resetStatus.className = 'gp-alert gp-alert-danger gp-form-status';
          resetStatus.textContent = updRes.error.message || 'Erro ao atualizar a senha.';
          return;
        }
        resetStatus.hidden = false;
        resetStatus.className = 'gp-alert gp-alert-info gp-form-status';
        resetStatus.textContent = 'Senha atualizada com sucesso. Redirecionando...';
        global.location.replace('../painel-parceiro/index.html');
      });
    }

    // Restaurar sessão ativa (sem redirecionamento cego que misture contas) ou fluxo de recuperação
    var authClient = global.GPAuth && global.GPAuth.getClient();
    if (authClient && authClient.auth) {
      var hashStr = (global.location && global.location.hash) || '';
      var isRecoveryHash = /type=recovery/i.test(hashStr);
      if (isRecoveryHash) {
        switchView('reset');
      } else if (typeof authClient.auth.getSession === 'function') {
        authClient.auth.getSession().then(async function (sRes) {
          var activeSess = sRes && sRes.data && sRes.data.session;
          if (!activeSess || !activeSess.user) return;
          var activeUser = activeSess.user;
          if (typeof authClient.auth.getUser === 'function') {
            try {
              var uCheck = await authClient.auth.getUser();
              if (uCheck && uCheck.error) {
                await authClient.auth.signOut({ scope: 'local' });
                return;
              }
              if (uCheck && uCheck.data && uCheck.data.user) {
                activeUser = uCheck.data.user;
              }
            } catch (_) {}
          }
          var cardEl = document.querySelector('.gp-form-card');
          if (!cardEl || document.getElementById('gp-active-session-banner')) return;
          var banner = document.createElement('div');
          banner.id = 'gp-active-session-banner';
          banner.className = 'gp-alert gp-alert-info';
          banner.style.cssText = 'margin-bottom:1rem;display:flex;flex-direction:column;gap:0.6rem;';
          var safeEmail = String(activeUser.email || '').replace(/[<>&"]/g, '');
          banner.innerHTML =
            '<div><strong>Sessão ativa:</strong> ' + safeEmail + '</div>' +
            '<div style="display:flex;gap:0.5rem;flex-wrap:wrap;">' +
              '<a class="gp-btn gp-btn-primary gp-btn-sm" href="../painel-parceiro/index.html">Continuar nesta conta</a>' +
              '<button type="button" class="gp-btn gp-btn-ghost gp-btn-sm" id="btn-switch-active-account">Sair e usar outra conta</button>' +
            '</div>';
          cardEl.insertBefore(banner, cardEl.firstChild);
          var switchBtn = document.getElementById('btn-switch-active-account');
          if (switchBtn) {
            switchBtn.addEventListener('click', async function () {
              switchBtn.disabled = true;
              try { await authClient.auth.signOut({ scope: 'local' }); } catch (_) {}
              try {
                if (global.localStorage) global.localStorage.removeItem('sb-bdc2027-partner-auth-token');
                if (global.sessionStorage) global.sessionStorage.clear();
              } catch (_) {}
              if (banner.parentNode) banner.parentNode.removeChild(banner);
            });
          }
        });
      }
      if (typeof authClient.auth.onAuthStateChange === 'function') {
        authClient.auth.onAuthStateChange(function (event) {
          if (event === 'PASSWORD_RECOVERY') {
            switchView('reset');
          }
        });
      }
    }

    // Cadastro
    var nameEl = document.getElementById('partner-name');
    var emailEl = document.getElementById('partner-email');
    var phoneEl = document.getElementById('partner-phone');
    var passEl = document.getElementById('partner-password');
    var confirmEl = document.getElementById('partner-password-confirm');
    var termsEl = document.getElementById('accept-terms');
    var privacyEl = document.getElementById('accept-privacy');
    var statusEl = document.getElementById('form-status');
    var strengthFill = document.getElementById('strength-fill');
    var strengthLabel = document.getElementById('strength-label');

    var errorMap = {
      fullName: { input: nameEl, err: document.getElementById('err-name') },
      email: { input: emailEl, err: document.getElementById('err-email') },
      phone: { input: phoneEl, err: document.getElementById('err-phone') },
      password: { input: passEl, err: document.getElementById('err-password') },
      passwordConfirm: { input: confirmEl, err: document.getElementById('err-password-confirm') },
      acceptTerms: { input: termsEl, err: document.getElementById('err-terms') },
      acceptPrivacy: { input: privacyEl, err: document.getElementById('err-privacy') }
    };

    function getValues() {
      return {
        fullName: nameEl.value,
        email: emailEl.value,
        phone: phoneEl.value,
        password: passEl.value,
        passwordConfirm: confirmEl.value,
        acceptTerms: termsEl.checked,
        acceptPrivacy: privacyEl.checked
      };
    }

    function renderErrors(errors, onlyField) {
      Object.keys(errorMap).forEach(function (key) {
        if (onlyField && key !== onlyField) return;
        var item = errorMap[key];
        var msg = errors[key] || '';
        if (item.err) item.err.textContent = msg;
        if (item.input && item.input.setAttribute) {
          item.input.setAttribute('aria-invalid', msg ? 'true' : 'false');
        }
      });
    }

    phoneEl.addEventListener('input', function () {
      phoneEl.value = formatPhone(phoneEl.value);
      renderErrors(validateForm(getValues()).errors, 'phone');
    });

    passEl.addEventListener('input', function () {
      var st = evaluatePasswordStrength(passEl.value);
      if (strengthFill) {
        strengthFill.style.width = st.percent + '%';
        strengthFill.style.backgroundColor = st.color;
      }
      if (strengthLabel) {
        strengthLabel.textContent = 'Força da senha: ' + st.label;
      }
      var errs = validateForm(getValues()).errors;
      renderErrors(errs, 'password');
      if (confirmEl.value) renderErrors(errs, 'passwordConfirm');
    });

    [
      ['fullName', nameEl, 'input'],
      ['email', emailEl, 'input'],
      ['passwordConfirm', confirmEl, 'input'],
      ['acceptTerms', termsEl, 'change'],
      ['acceptPrivacy', privacyEl, 'change']
    ].forEach(function (pair) {
      pair[1].addEventListener(pair[2], function () {
        renderErrors(validateForm(getValues()).errors, pair[0]);
      });
    });

    form.addEventListener('submit', async function (e) {
      e.preventDefault();
      var result = validateForm(getValues());
      renderErrors(result.errors);

      if (!result.valid) {
        statusEl.hidden = false;
        statusEl.className = 'gp-alert gp-alert-danger gp-form-status';
        statusEl.textContent = 'Revise os campos destacados antes de continuar.';
        return;
      }

      var client = global.GPAuth && global.GPAuth.getClient();
      if (!client) {
        statusEl.hidden = false;
        statusEl.className = 'gp-alert gp-alert-danger gp-form-status';
        statusEl.textContent = 'Serviço de autenticação indisponível no momento.';
        return;
      }

      var submitBtn = document.getElementById('btn-submit-signup');
      var normalizedSignupEmail = emailEl.value.trim().toLowerCase();
      if (submitBtn) submitBtn.disabled = true;

      // OS 84742: Encerra sessao anterior de outro usuario antes de criar nova conta
      try {
        if (typeof client.auth.getSession === 'function') {
          var prevSignUpSess = await client.auth.getSession();
          var prevEmail = prevSignUpSess && prevSignUpSess.data && prevSignUpSess.data.session && prevSignUpSess.data.session.user && prevSignUpSess.data.session.user.email;
          if (prevEmail && String(prevEmail).trim().toLowerCase() !== normalizedSignupEmail) {
            await client.auth.signOut({ scope: 'local' });
            if (global.sessionStorage) global.sessionStorage.clear();
          }
        }
      } catch (_) {}

      var nowIso = new Date().toISOString();
      var signUpRes = await client.auth.signUp({
        email: normalizedSignupEmail,
        password: passEl.value,
        options: {
          data: {
            full_name: nameEl.value.trim(),
            phone: phoneEl.value.trim(),
            portal_origin: 'gestao_parceiros',
            terms_accepted_at: nowIso,
            terms_version: '1.0-preliminar',
            privacy_accepted_at: nowIso,
            privacy_version: '1.0-preliminar'
          }
        }
      });
      if (submitBtn) submitBtn.disabled = false;

      if (signUpRes.error) {
        var signUpErrMsg = signUpRes.error.message || 'Não foi possível criar a conta.';
        if (/already registered|already exists/i.test(signUpErrMsg)) {
          signUpErrMsg = 'Este e-mail já possui uma conta cadastrada. Acesse pela aba "Acessar minha conta" ou use "Esqueci minha senha".';
        }
        statusEl.hidden = false;
        statusEl.className = 'gp-alert gp-alert-danger gp-form-status';
        statusEl.textContent = signUpErrMsg;
        return;
      }

      // Detecta conta ja existente quando o Supabase retorna identities vazio
      var createdUser = signUpRes.data && signUpRes.data.user;
      if (createdUser && Array.isArray(createdUser.identities) && createdUser.identities.length === 0) {
        statusEl.hidden = false;
        statusEl.className = 'gp-alert gp-alert-danger gp-form-status';
        statusEl.textContent = 'Este e-mail já possui uma conta cadastrada. Acesse pela aba "Acessar minha conta" ou use "Esqueci minha senha".';
        return;
      }

      if (signUpRes.data && signUpRes.data.session) {
        var signedUpEmail = createdUser && String(createdUser.email || '').trim().toLowerCase();
        if (signedUpEmail && signedUpEmail !== normalizedSignupEmail) {
          try { await client.auth.signOut({ scope: 'local' }); } catch (_) {}
          statusEl.hidden = false;
          statusEl.className = 'gp-alert gp-alert-danger gp-form-status';
          statusEl.textContent = 'Não foi possível confirmar a identidade da nova conta. Tente novamente.';
          return;
        }
        try { if (global.sessionStorage) global.sessionStorage.clear(); } catch (_) {}
        global.location.replace('../painel-parceiro/index.html');
        return;
      }

      statusEl.hidden = false;
      statusEl.className = 'gp-alert gp-alert-info gp-form-status';
      statusEl.textContent =
        'Conta criada! Verifique seu e-mail para confirmar o cadastro antes de fazer login.';
    });
  }

  if (typeof document !== 'undefined') {
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', initSignupPage);
    } else {
      initSignupPage();
    }
  }

  global.GPPartnerSignup = {
    formatPhone: formatPhone,
    evaluatePasswordStrength: evaluatePasswordStrength,
    validateForm: validateForm,
    validateLogin: validateLogin,
    validateForgot: validateForgot,
    initSignupPage: initSignupPage
  };
})(typeof window !== 'undefined' ? window : globalThis);
