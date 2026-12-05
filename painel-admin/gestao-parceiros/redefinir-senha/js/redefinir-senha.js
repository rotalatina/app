/* ============================================================
   REDEFINIR SENHA — Integração Supabase Auth (PKCE, OTP & Hash)
   ============================================================ */
(function (global) {
  'use strict';

  var LOGIN_REDIRECT_URL = '../criar-conta/index.html?reset=success';
  var REDIRECT_DELAY_MS = 2200;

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

  function validateReset(password, confirmPassword) {
    var errors = {};
    var pwd = String(password || '');
    var pwd2 = String(confirmPassword || '');

    if (!pwd) {
      errors.password = 'Informe a nova senha.';
    } else if (pwd.length < 8) {
      errors.password = 'A senha deve ter no mínimo 8 caracteres.';
    }

    if (!pwd2) {
      errors.passwordConfirm = 'Confirme a nova senha.';
    } else if (pwd !== pwd2) {
      errors.passwordConfirm = 'As senhas não coincidem.';
    }

    return { valid: Object.keys(errors).length === 0, errors: errors };
  }

  function parseRecoveryHash(hash) {
    var clean = String(hash || '').replace(/^#/, '');
    var params = new URLSearchParams(clean);
    return {
      accessToken: params.get('access_token'),
      refreshToken: params.get('refresh_token'),
      type: params.get('type'),
      error: params.get('error'),
      errorCode: params.get('error_code'),
      errorDescription: params.get('error_description')
    };
  }

  function parseRecoveryParams(search, hash) {
    var searchParams = new URLSearchParams(String(search || '').replace(/^\?/, ''));
    var hashInfo = parseRecoveryHash(hash);
    return {
      code: searchParams.get('code'),
      tokenHash: searchParams.get('token_hash'),
      error: searchParams.get('error') || hashInfo.error,
      errorCode: searchParams.get('error_code') || hashInfo.errorCode,
      errorDescription: searchParams.get('error_description') || hashInfo.errorDescription,
      accessToken: hashInfo.accessToken,
      refreshToken: hashInfo.refreshToken,
      type: hashInfo.type || searchParams.get('type')
    };
  }

  function formatRecoveryError(code, description) {
    var raw = String(code || '') + ' ' + String(description || '');
    if (/expired|otp_expired|invalid|already|used|access_denied/i.test(raw)) {
      return 'Este link de recuperação é inválido, expirou ou já foi utilizado. Solicite um novo link abaixo.';
    }
    return 'Não foi possível validar o link de recuperação. Solicite um novo link abaixo.';
  }

  function formatUpdateError(err) {
    var msg = String((err && err.message) || '');
    if (/same password|different from the old/i.test(msg)) {
      return 'A nova senha deve ser diferente da senha atual.';
    }
    if (/weak|at least|length|characters/i.test(msg)) {
      return 'A senha não atende aos requisitos mínimos de segurança (mínimo 8 caracteres).';
    }
    if (/session|jwt|expired|unauthorized|not authenticated/i.test(msg)) {
      return 'Sua sessão de recuperação expirou. Solicite um novo link de recuperação.';
    }
    return 'Não foi possível atualizar a senha no momento. Tente novamente ou solicite um novo link.';
  }

  function scrubRecoveryUrl() {
    try {
      if (global.history && typeof global.history.replaceState === 'function' && global.location) {
        global.history.replaceState(null, '', global.location.pathname);
      }
    } catch (_) {}
  }

  async function initResetPage() {
    var form = document.getElementById('reset-password-form');
    var loadingBox = document.getElementById('reset-loading-box');
    var invalidBox = document.getElementById('reset-invalid-box');
    var invalidMsg = document.getElementById('reset-invalid-msg');
    var successBox = document.getElementById('reset-success-box');
    if (!form || !invalidBox || !successBox) return;

    var passEl = document.getElementById('new-password');
    var confirmEl = document.getElementById('confirm-new-password');
    var errPass = document.getElementById('err-new-password');
    var errConfirm = document.getElementById('err-confirm-new-password');
    var reqMinLength = document.getElementById('req-min-length');
    var reqMatch = document.getElementById('req-match');
    var statusEl = document.getElementById('reset-form-status');
    var strengthFill = document.getElementById('reset-strength-fill');
    var strengthLabel = document.getElementById('reset-strength-label');
    var saveBtn = document.getElementById('btn-save-new-password');

    var recoveryAuthorized = false;
    var isSubmitting = false;

    function setView(view, message) {
      if (loadingBox) {
        loadingBox.hidden = view !== 'loading';
        loadingBox.style.display = view === 'loading' ? 'flex' : 'none';
      }
      invalidBox.hidden = view !== 'invalid';
      invalidBox.style.display = view === 'invalid' ? 'flex' : 'none';
      if (view === 'invalid' && message && invalidMsg) {
        invalidMsg.textContent = message;
      }
      form.hidden = view !== 'form';
      form.style.display = view === 'form' ? 'block' : 'none';
      successBox.hidden = view !== 'success';
      successBox.style.display = view === 'success' ? 'flex' : 'none';
    }

    // Garante que a mensagem de sucesso comece estritamente oculta
    successBox.hidden = true;
    successBox.style.display = 'none';
    setView('loading');

    function updatePasswordHints() {
      var pwd = passEl ? passEl.value : '';
      var pwd2 = confirmEl ? confirmEl.value : '';
      var st = evaluatePasswordStrength(pwd);
      if (strengthFill) {
        strengthFill.style.width = st.percent + '%';
        strengthFill.style.backgroundColor = st.color;
      }
      if (strengthLabel) {
        strengthLabel.textContent = 'Força da senha: ' + st.label;
      }
      if (reqMinLength) {
        reqMinLength.classList.toggle('is-valid', pwd.length >= 8);
      }
      if (reqMatch) {
        reqMatch.classList.toggle('is-valid', Boolean(pwd) && pwd === pwd2);
      }
    }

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

    if (passEl) {
      passEl.addEventListener('input', function () {
        updatePasswordHints();
        if (errPass && errPass.textContent) {
          var v = validateReset(passEl.value, confirmEl ? confirmEl.value : '');
          errPass.textContent = v.errors.password || '';
          passEl.setAttribute('aria-invalid', v.errors.password ? 'true' : 'false');
        }
      });
    }

    if (confirmEl) {
      confirmEl.addEventListener('input', function () {
        updatePasswordHints();
        if (errConfirm && errConfirm.textContent) {
          var v = validateReset(passEl ? passEl.value : '', confirmEl.value);
          errConfirm.textContent = v.errors.passwordConfirm || '';
          confirmEl.setAttribute('aria-invalid', v.errors.passwordConfirm ? 'true' : 'false');
        }
      });
    }

    var searchStr = (global.location && global.location.search) || '';
    var hashStr = (global.location && global.location.hash) || '';
    var recoveryInfo = parseRecoveryParams(searchStr, hashStr);

    if (recoveryInfo.error) {
      scrubRecoveryUrl();
      setView('invalid', formatRecoveryError(recoveryInfo.errorCode || recoveryInfo.error, recoveryInfo.errorDescription));
      return;
    }

    var client = global.GPAuth && global.GPAuth.getClient();
    if (!client || !client.auth) {
      setView('invalid', 'Serviço de autenticação indisponível no momento.');
      return;
    }

    function authorizeRecovery() {
      recoveryAuthorized = true;
      scrubRecoveryUrl();
      setView('form');
    }

    // Listener oficial para o evento PASSWORD_RECOVERY do Supabase Auth
    if (typeof client.auth.onAuthStateChange === 'function') {
      client.auth.onAuthStateChange(function (event, session) {
        if (event === 'PASSWORD_RECOVERY') {
          if (!session || session.access_token || session.user) {
            authorizeRecovery();
          }
        }
      });
    }

    // 1) Fluxo PKCE (?code=...)
    if (recoveryInfo.code) {
      try {
        if (typeof client.auth.exchangeCodeForSession === 'function') {
          var exchangeRes = await client.auth.exchangeCodeForSession(recoveryInfo.code);
          if (!exchangeRes.error && exchangeRes.data && exchangeRes.data.session) {
            authorizeRecovery();
          } else {
            // Pode já ter sido trocado automaticamente pelo detectSessionInUrl
            var recheckPkce = await client.auth.getSession();
            if (recoveryAuthorized && recheckPkce && recheckPkce.data && recheckPkce.data.session) {
              authorizeRecovery();
            } else if (!recoveryAuthorized) {
              scrubRecoveryUrl();
              setView('invalid', 'Este link de recuperação é inválido, expirou ou já foi utilizado. Solicite um novo link abaixo.');
              return;
            }
          }
        } else {
          setView('invalid', 'Fluxo de validação de código indisponível neste navegador.');
          return;
        }
      } catch (_) {
        if (!recoveryAuthorized) {
          scrubRecoveryUrl();
          setView('invalid', 'Este link de recuperação é inválido, expirou ou já foi utilizado. Solicite um novo link abaixo.');
          return;
        }
      }
    } else if (recoveryInfo.tokenHash && recoveryInfo.type === 'recovery') {
      // 2) Fluxo OTP / token_hash (?token_hash=...&type=recovery)
      try {
        if (typeof client.auth.verifyOtp === 'function') {
          var otpRes = await client.auth.verifyOtp({
            token_hash: recoveryInfo.tokenHash,
            type: 'recovery'
          });
          if (!otpRes.error && otpRes.data && otpRes.data.session) {
            authorizeRecovery();
          } else if (!recoveryAuthorized) {
            scrubRecoveryUrl();
            setView('invalid', 'Este link de recuperação é inválido, expirou ou já foi utilizado. Solicite um novo link abaixo.');
            return;
          }
        } else {
          setView('invalid', 'Validação de token de recuperação indisponível no momento.');
          return;
        }
      } catch (_) {
        if (!recoveryAuthorized) {
          scrubRecoveryUrl();
          setView('invalid', 'Este link de recuperação é inválido, expirou ou já foi utilizado. Solicite um novo link abaixo.');
          return;
        }
      }
    } else if (recoveryInfo.type === 'recovery' && recoveryInfo.accessToken) {
      // 3) Fluxo implícito (#access_token=...&type=recovery)
      try {
        var sessRes = await client.auth.getSession();
        var hasSess = Boolean(sessRes && sessRes.data && sessRes.data.session);
        if (!hasSess && recoveryInfo.refreshToken && typeof client.auth.setSession === 'function') {
          var setRes = await client.auth.setSession({
            access_token: recoveryInfo.accessToken,
            refresh_token: recoveryInfo.refreshToken
          });
          hasSess = Boolean(!setRes.error && setRes.data && setRes.data.session);
        }
        if (hasSess || recoveryAuthorized) {
          authorizeRecovery();
        } else {
          scrubRecoveryUrl();
          setView('invalid', 'Este link de recuperação é inválido, expirou ou já foi utilizado. Solicite um novo link abaixo.');
          return;
        }
      } catch (_) {
        scrubRecoveryUrl();
        setView('invalid', 'Este link de recuperação é inválido, expirou ou já foi utilizado. Solicite um novo link abaixo.');
        return;
      }
    } else {
      // 4) Abertura direta sem parâmetros de recuperação na URL:
      // NÃO aceita sessão comum pré-existente; só libera se o Supabase disparar PASSWORD_RECOVERY
      await new Promise(function (resolve) { setTimeout(resolve, 180); });
      if (!recoveryAuthorized) {
        setView(
          'invalid',
          'Para redefinir sua senha, acesse pelo link enviado para o seu e-mail ou solicite uma nova recuperação em "Esqueci minha senha".'
        );
      }
    }

    form.addEventListener('submit', async function (e) {
      e.preventDefault();
      if (isSubmitting) return;

      if (!recoveryAuthorized) {
        setView('invalid', 'Sua sessão de recuperação não é válida ou expirou. Solicite um novo link abaixo.');
        return;
      }

      var res = validateReset(passEl.value, confirmEl.value);
      if (errPass) errPass.textContent = res.errors.password || '';
      if (errConfirm) errConfirm.textContent = res.errors.passwordConfirm || '';
      passEl.setAttribute('aria-invalid', res.errors.password ? 'true' : 'false');
      confirmEl.setAttribute('aria-invalid', res.errors.passwordConfirm ? 'true' : 'false');

      if (!res.valid) {
        statusEl.hidden = false;
        statusEl.className = 'gp-alert gp-alert-danger gp-form-status';
        statusEl.textContent = 'Corrija os campos destacados antes de salvar.';
        successBox.hidden = true;
        successBox.style.display = 'none';
        return;
      }

      isSubmitting = true;
      var originalBtnText = saveBtn ? saveBtn.textContent : 'Salvar nova senha';
      if (saveBtn) {
        saveBtn.disabled = true;
        saveBtn.textContent = 'Salvando nova senha...';
      }
      statusEl.hidden = true;

      var updRes;
      try {
        updRes = await client.auth.updateUser({ password: passEl.value });
      } catch (err) {
        updRes = { error: err || { message: 'Erro de conexão' } };
      }

      if (updRes.error) {
        isSubmitting = false;
        if (saveBtn) {
          saveBtn.disabled = false;
          saveBtn.textContent = originalBtnText;
        }
        statusEl.hidden = false;
        statusEl.className = 'gp-alert gp-alert-danger gp-form-status';
        statusEl.textContent = formatUpdateError(updRes.error);
        successBox.hidden = true;
        successBox.style.display = 'none';
        return;
      }

      // Limpa campos sensíveis imediatamente após confirmação do Supabase
      passEl.value = '';
      confirmEl.value = '';
      recoveryAuthorized = false;

      // Encerra a sessão temporária de recuperação com segurança
      if (typeof client.auth.signOut === 'function') {
        try {
          await client.auth.signOut({ scope: 'local' });
        } catch (_) {
          try { await client.auth.signOut(); } catch (__) {}
        }
      }
      try {
        if (global.sessionStorage) global.sessionStorage.clear();
      } catch (_) {}

      setView('success');
      setTimeout(function () {
        try {
          if (global.location && typeof global.location.replace === 'function') {
            global.location.replace(LOGIN_REDIRECT_URL);
          }
        } catch (_) {}
      }, REDIRECT_DELAY_MS);
    });
  }

  if (typeof document !== 'undefined') {
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', initResetPage);
    } else {
      initResetPage();
    }
  }

  var api = {
    evaluatePasswordStrength: evaluatePasswordStrength,
    validateReset: validateReset,
    parseRecoveryHash: parseRecoveryHash,
    parseRecoveryParams: parseRecoveryParams,
    formatRecoveryError: formatRecoveryError,
    formatUpdateError: formatUpdateError,
    initResetPage: initResetPage
  };

  global.GPResetPassword = api;
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = { GPResetPassword: api };
  }
})(typeof window !== 'undefined' ? window : globalThis);
