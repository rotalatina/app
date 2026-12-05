/* ============================================================
   OS 84735 - ACEITACAO SEGURA DE CONVITE DE COLABORADOR
   ============================================================ */
(function (global) {
  'use strict';

  var EDGE_FN = 'app_bdc2027_partner_staff_manage';
  var inviteToken = '';
  var previewData = null;
  var needsPasswordSetup = false;
  var acceptInFlight = false;

  function getEndpoint() {
    var base = (global.GPAuth && global.GPAuth.SUPABASE_URL) || 'https://dsiyqphktrpjohzpixyx.supabase.co';
    return base.replace(/\/+$/, '') + '/functions/v1/' + EDGE_FN;
  }

  function formatDateBR(iso) {
    if (!iso) return '—';
    try {
      return new Date(iso).toLocaleString('pt-BR', {
        day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit'
      });
    } catch (e) {
      return String(iso);
    }
  }

  function setFeedback(message, tone) {
    var box = document.getElementById('accept-feedback');
    if (!box) return;
    if (!message) {
      box.hidden = true;
      box.textContent = '';
      return;
    }
    box.hidden = false;
    box.className = 'gp-alert ' + (tone === 'success' ? 'gp-alert-success' : tone === 'info' ? 'gp-alert-info' : 'gp-alert-danger');
    box.textContent = message;
  }

  function showInvalid(title, message) {
    var loading = document.getElementById('accept-loading');
    var invalid = document.getElementById('accept-invalid');
    var content = document.getElementById('accept-content');
    if (loading) loading.hidden = true;
    if (content) content.hidden = true;
    if (invalid) {
      invalid.hidden = false;
      var t = document.getElementById('accept-invalid-title');
      var m = document.getElementById('accept-invalid-msg');
      if (t) t.textContent = title || 'Convite indisponível';
      if (m) m.textContent = message || 'Este link de convite não é mais válido.';
    }
  }

  async function callStaffEdge(payload, accessToken) {
    var anonKey = (global.GPAuth && global.GPAuth.SUPABASE_ANON_KEY) || '';
    var headers = { 'Content-Type': 'application/json' };
    if (anonKey) headers['apikey'] = anonKey;
    if (accessToken) headers['Authorization'] = 'Bearer ' + accessToken;

    var res;
    try {
      res = await fetch(getEndpoint(), {
        method: 'POST',
        headers: headers,
        body: JSON.stringify(payload)
      });
    } catch (netErr) {
      throw new Error('Não foi possível conectar ao servidor de convites. Verifique sua conexão.');
    }

    var data = null;
    try { data = await res.json(); } catch (e) { data = null; }

    if (!res.ok) {
      var msg = (data && (data.error || data.message)) || ('Falha ao processar solicitação (HTTP ' + res.status + ').');
      var err = new Error(msg);
      err.status = res.status;
      err.data = data;
      throw err;
    }
    return { status: res.status, data: data || {} };
  }

  function parseAuthCallback() {
    var hashRaw = String(window.location.hash || '').replace(/^#/, '');
    var hashParams = new URLSearchParams(hashRaw);
    var queryParams = new URLSearchParams(window.location.search || '');
    return {
      accessToken: hashParams.get('access_token') || '',
      refreshToken: hashParams.get('refresh_token') || '',
      code: queryParams.get('code') || '',
      tokenHash: queryParams.get('token_hash') || hashParams.get('token_hash') || '',
      type: hashParams.get('type') || queryParams.get('type') || '',
      error: hashParams.get('error') || queryParams.get('error') || '',
      errorDescription: hashParams.get('error_description') || queryParams.get('error_description') || ''
    };
  }

  function cleanAuthParamsFromUrl() {
    if (!window.history || typeof window.history.replaceState !== 'function') return;
    var cleanParams = new URLSearchParams();
    if (inviteToken) cleanParams.set('token', inviteToken);
    var searchStr = cleanParams.toString();
    window.history.replaceState(null, '', window.location.pathname + (searchStr ? '?' + searchStr : ''));
  }

  async function renderStepForSession(client) {
    var setPassForm = document.getElementById('form-set-password');
    var authBox = document.getElementById('accept-auth-box');
    var confirmBox = document.getElementById('accept-confirm-box');
    var sessionEmailEl = document.getElementById('accept-session-email');

    var sRes = await client.auth.getSession();
    var session = sRes && sRes.data && sRes.data.session;

    if (!session || !session.access_token) {
      if (setPassForm) setPassForm.hidden = true;
      if (confirmBox) confirmBox.hidden = true;
      if (authBox) authBox.hidden = false;
      return;
    }

    if (needsPasswordSetup) {
      if (authBox) authBox.hidden = true;
      if (confirmBox) confirmBox.hidden = true;
      if (setPassForm) setPassForm.hidden = false;
      return;
    }

    if (authBox) authBox.hidden = true;
    if (setPassForm) setPassForm.hidden = true;
    if (confirmBox) confirmBox.hidden = false;
    if (sessionEmailEl) {
      sessionEmailEl.textContent = (session.user && session.user.email) || 'Conta autenticada';
    }
  }

  async function executeAccept(client, triggerBtn) {
    if (acceptInFlight) return;
    acceptInFlight = true;
    var origText = triggerBtn ? triggerBtn.textContent : '';
    if (triggerBtn) {
      triggerBtn.disabled = true;
      triggerBtn.textContent = 'Ativando acesso...';
    }
    setFeedback('Confirmando convite e ativando permissões...', 'info');

    try {
      var sRes = await client.auth.getSession();
      var tokenJwt = sRes && sRes.data && sRes.data.session && sRes.data.session.access_token;
      if (!tokenJwt) {
        throw new Error('Sessão não autenticada. Entre com o e-mail convidado para aceitar.');
      }

      var res = await callStaffEdge({ action: 'accept', token: inviteToken }, tokenJwt);
      var data = res && res.data;
      if (!data || data.success !== true || data.status !== 'active' || !data.establishment_id) {
        throw new Error((data && (data.error || data.message)) || 'Não foi possível confirmar a ativação do convite.');
      }

      // Consultar permissoes efetivas (conforme contrato) antes de redirecionar
      try {
        await callStaffEdge({ action: 'get_access', establishment_id: data.establishment_id }, tokenJwt);
      } catch (accErr) {}

      setFeedback('Convite aceito e acesso ativado! Redirecionando para o Portal de Parceiros...', 'success');
      var target = '../painel-parceiro/estabelecimento/index.html?id=' + encodeURIComponent(data.establishment_id);
      setTimeout(function () {
        window.location.href = target;
      }, 900);
    } catch (err) {
      setFeedback((err && err.message) || 'Não foi possível concluir a aceitação do convite.', 'error');
      if (triggerBtn) {
        triggerBtn.disabled = false;
        triggerBtn.textContent = origText;
      }
      acceptInFlight = false;
    }
  }

  function bindAuthUI(client) {
    var tabLogin = document.getElementById('tab-auth-login');
    var tabSignup = document.getElementById('tab-auth-signup');
    var formLogin = document.getElementById('form-accept-login');
    var formSignup = document.getElementById('form-accept-signup');
    var formSetPass = document.getElementById('form-set-password');
    var btnConfirm = document.getElementById('btn-confirm-accept');
    var btnSwitch = document.getElementById('btn-switch-account');

    if (tabLogin && tabSignup && formLogin && formSignup) {
      tabLogin.addEventListener('click', function () {
        tabLogin.classList.add('is-active');
        tabSignup.classList.remove('is-active');
        tabLogin.setAttribute('aria-selected', 'true');
        tabSignup.setAttribute('aria-selected', 'false');
        formLogin.hidden = false;
        formSignup.hidden = true;
        setFeedback('', '');
      });
      tabSignup.addEventListener('click', function () {
        tabSignup.classList.add('is-active');
        tabLogin.classList.remove('is-active');
        tabSignup.setAttribute('aria-selected', 'true');
        tabLogin.setAttribute('aria-selected', 'false');
        formSignup.hidden = false;
        formLogin.hidden = true;
        setFeedback('', '');
      });
    }

    if (formLogin) {
      formLogin.addEventListener('submit', async function (e) {
        e.preventDefault();
        var email = String((document.getElementById('login-email') || {}).value || '').trim().toLowerCase();
        var password = String((document.getElementById('login-password') || {}).value || '');
        var btn = document.getElementById('btn-accept-login');
        if (btn) btn.disabled = true;
        setFeedback('Entrando...', 'info');
        try {
          var res = await client.auth.signInWithPassword({ email: email, password: password });
          if (res.error) throw res.error;
          setFeedback('', '');
          await renderStepForSession(client);
        } catch (err) {
          setFeedback((err && err.message) || 'E-mail ou senha inválidos.', 'error');
        } finally {
          if (btn) btn.disabled = false;
        }
      });
    }

    if (formSignup) {
      formSignup.addEventListener('submit', async function (e) {
        e.preventDefault();
        var email = String((document.getElementById('signup-email') || {}).value || '').trim().toLowerCase();
        var pass = String((document.getElementById('signup-password') || {}).value || '');
        var confirm = String((document.getElementById('signup-password-confirm') || {}).value || '');
        var btn = document.getElementById('btn-accept-signup');
        if (pass.length < 8) {
          setFeedback('A senha deve ter no mínimo 8 caracteres.', 'error');
          return;
        }
        if (pass !== confirm) {
          setFeedback('As senhas digitadas não conferem.', 'error');
          return;
        }
        if (btn) btn.disabled = true;
        setFeedback('Criando conta...', 'info');
        try {
          var res = await client.auth.signUp({
            email: email,
            password: pass,
            options: {
              data: { full_name: (previewData && previewData.full_name) || '' },
              emailRedirectTo: window.location.href
            }
          });
          if (res.error) throw res.error;
          if (res.data && res.data.session) {
            setFeedback('', '');
            await renderStepForSession(client);
          } else {
            setFeedback('Conta criada! Confirme seu e-mail pelo link enviado e volte a esta página para aceitar o convite.', 'success');
          }
        } catch (err) {
          setFeedback((err && err.message) || 'Não foi possível criar a conta.', 'error');
        } finally {
          if (btn) btn.disabled = false;
        }
      });
    }

    if (formSetPass) {
      formSetPass.addEventListener('submit', async function (e) {
        e.preventDefault();
        var pass = String((document.getElementById('new-pass') || {}).value || '');
        var confirm = String((document.getElementById('new-pass-confirm') || {}).value || '');
        var btn = document.getElementById('btn-set-password');
        if (pass.length < 8) {
          setFeedback('A senha deve ter no mínimo 8 caracteres.', 'error');
          return;
        }
        if (pass !== confirm) {
          setFeedback('As senhas digitadas não conferem.', 'error');
          return;
        }
        if (btn) btn.disabled = true;
        setFeedback('Salvando senha...', 'info');
        try {
          var upd = await client.auth.updateUser({ password: pass });
          if (upd.error) throw upd.error;
          needsPasswordSetup = false;
          await executeAccept(client, btn);
        } catch (err) {
          setFeedback((err && err.message) || 'Não foi possível salvar a senha.', 'error');
          if (btn) btn.disabled = false;
        }
      });
    }

    if (btnConfirm) {
      btnConfirm.addEventListener('click', function () {
        executeAccept(client, btnConfirm);
      });
    }

    if (btnSwitch) {
      btnSwitch.addEventListener('click', async function () {
        await client.auth.signOut();
        needsPasswordSetup = false;
        setFeedback('', '');
        await renderStepForSession(client);
      });
    }
  }

  async function init() {
    var params = new URLSearchParams(window.location.search || '');
    inviteToken = String(params.get('token') || '').trim();
    if (!inviteToken) {
      showInvalid('Link incompleto', 'O link de convite não contém um token válido. Solicite um novo convite ao estabelecimento.');
      return;
    }

    var client = global.GPAuth && global.GPAuth.getClient();
    if (!client) {
      showInvalid('Erro de inicialização', 'Não foi possível inicializar a autenticação do portal.');
      return;
    }

    // 1. Validar preview do convite (acao publica, sem Authorization)
    try {
      var prevRes = await callStaffEdge({ action: 'get_invite_preview', token: inviteToken }, null);
      previewData = prevRes && prevRes.data;
    } catch (err) {
      showInvalid('Convite inválido', (err && err.message) || 'Não foi possível validar este convite.');
      return;
    }

    if (!previewData || previewData.valid !== true) {
      showInvalid('Convite indisponível', (previewData && previewData.message) || 'Este convite não está mais válido ou já foi utilizado.');
      return;
    }

    // Preencher resumo do convite
    var estEl = document.getElementById('inv-est-name');
    var roleEl = document.getElementById('inv-role-label');
    var nameEl = document.getElementById('inv-guest-name');
    var emailEl = document.getElementById('inv-email-hint');
    var expEl = document.getElementById('inv-expires-at');
    if (estEl) estEl.textContent = previewData.establishment_name || 'Estabelecimento';
    if (roleEl) roleEl.textContent = previewData.role_label || previewData.role || 'Colaborador';
    if (nameEl) nameEl.textContent = previewData.full_name || '—';
    if (emailEl) emailEl.textContent = previewData.email_hint || '—';
    if (expEl) expEl.textContent = formatDateBR(previewData.expires_at);

    // 2. Reaproveitar o mesmo tratamento de sessao do fluxo de recuperacao (redefinir-senha.js):
    // suporta erro de retorno Auth, PKCE (?code=...), token_hash (verifyOtp) e hash (#access_token=...)
    var authCb = parseAuthCallback();

    if (typeof client.auth.onAuthStateChange === 'function') {
      client.auth.onAuthStateChange(function (event) {
        if (event === 'SIGNED_IN' || event === 'USER_UPDATED' || event === 'TOKEN_REFRESHED') {
          renderStepForSession(client);
        }
      });
    }

    if (authCb.error) {
      setFeedback(authCb.errorDescription || 'O link de autenticação expirou ou já foi utilizado. Você ainda pode entrar ou criar sua conta abaixo.', 'error');
      cleanAuthParamsFromUrl();
    } else if (authCb.accessToken && authCb.refreshToken) {
      try {
        var setRes = await client.auth.setSession({
          access_token: authCb.accessToken,
          refresh_token: authCb.refreshToken
        });
        if (!setRes.error && authCb.type === 'invite') {
          needsPasswordSetup = true;
        }
      } catch (e) {}
      cleanAuthParamsFromUrl();
    } else if (authCb.code) {
      try {
        var existingSess = await client.auth.getSession();
        if (!(existingSess && existingSess.data && existingSess.data.session) && typeof client.auth.exchangeCodeForSession === 'function') {
          var exRes = await client.auth.exchangeCodeForSession(authCb.code);
          if (!exRes.error && authCb.type === 'invite') {
            needsPasswordSetup = true;
          }
        } else if (authCb.type === 'invite') {
          needsPasswordSetup = true;
        }
      } catch (e) {}
      cleanAuthParamsFromUrl();
    } else if (authCb.tokenHash && authCb.type && typeof client.auth.verifyOtp === 'function') {
      try {
        var otpRes = await client.auth.verifyOtp({
          token_hash: authCb.tokenHash,
          type: authCb.type
        });
        if (!otpRes.error && authCb.type === 'invite') {
          needsPasswordSetup = true;
        }
      } catch (e) {}
      cleanAuthParamsFromUrl();
    }

    var loading = document.getElementById('accept-loading');
    var content = document.getElementById('accept-content');
    if (loading) loading.hidden = true;
    if (content) content.hidden = false;

    bindAuthUI(client);
    await renderStepForSession(client);
  }

  document.addEventListener('DOMContentLoaded', init);
})(typeof window !== 'undefined' ? window : globalThis);
