/* ============================================================
   PAINEL ADMINISTRATIVO — Autenticação, MFA e sessão
   Bachatas do Caribe 2027
   ============================================================ */
(function () {
  'use strict';

  var client = null;
  var IDLE_LIMIT_MS = 60 * 60 * 1000;

  var Auth = {
    user: null,
    session: null,
    // Compatibilidade com módulos antigos: Preview não existe mais.
    isDemo: false,
    isInitialized: false,
    isAuthorizedAdmin: false,
    adminAccess: null,
    unauthorizedMessage: null,
    mfaRequired: false,
    mfaEnrolled: false,
    mfaFactorId: null,
    _idleTimer: null,
    _idleBound: false,
    _loginRecordedFor: null,

    _clearLegacyLocalSession: function () {
      try {
        if (window.ADMIN_CONFIG && window.ADMIN_CONFIG.STORAGE_KEY_SESSION) {
          localStorage.removeItem(window.ADMIN_CONFIG.STORAGE_KEY_SESSION);
        }
      } catch (_) {}
    },

    _findTotpFactor: async function () {
      if (!client || !client.auth.mfa) return null;
      var result = await client.auth.mfa.listFactors();
      if (result.error) throw result.error;
      var factors = (result.data && (result.data.totp || result.data.all)) || [];
      var verified = factors.filter(function (f) { return f.status === 'verified'; })[0];
      return verified || factors[0] || null;
    },

    _recordLogin: async function () {
      var sessionId = this.session && this.session.access_token
        ? String(this.session.access_token).slice(-24) : '';
      if (!client || !this.isAuthorizedAdmin || this._loginRecordedFor === sessionId) return;
      this._loginRecordedFor = sessionId;
      try { await client.rpc('bdc2027_admin_record_login'); }
      catch (_) { /* alerta/auditoria nunca trava o acesso autorizado */ }
    },

    verifyAdminAccess: async function () {
      this.isAuthorizedAdmin = false;
      this.adminAccess = null;
      this.unauthorizedMessage = null;
      this.mfaRequired = false;
      this.mfaEnrolled = false;

      if (!client || !this.session || !this.user) return false;
      try {
        const { data, error } = await client.rpc('bdc2027_admin_get_my_access');
        if (error || !data) {
          this.unauthorizedMessage = 'Não foi possível confirmar sua permissão. Acesso negado.';
          return false;
        }
        this.adminAccess = data;
        this.mfaEnrolled = data.mfa_enrolled === true;
        this.mfaRequired = data.mfa_required === true;
        if (this.mfaRequired) {
          var factor = await this._findTotpFactor();
          this.mfaFactorId = factor && factor.id;
          this.unauthorizedMessage = null;
          return false;
        }
        if (data.authenticated === true && data.authorized === true) {
          this.isAuthorizedAdmin = true;
          this.unauthorizedMessage = null;
          await this._recordLogin();
          this._startIdleTimer();
          return true;
        }
        var emailLabel = data.email || (this.user && this.user.email) || 'esta conta';
        this.unauthorizedMessage =
          'Acesso não autorizado: ' + emailLabel + ' não possui permissão ativa no painel.';
        return false;
      } catch (e) {
        console.warn('[Auth] Falha ao validar acesso:', e);
        this.unauthorizedMessage = 'Não foi possível validar sua autorização. Acesso negado.';
        return false;
      }
    },

    init: async function () {
      this._clearLegacyLocalSession();
      if (window.supabase && window.supabase.createClient) {
        client = window.supabase.createClient(
          window.ADMIN_CONFIG.SUPABASE_URL,
          window.ADMIN_CONFIG.SUPABASE_ANON_KEY,
          { auth: {
              storageKey: 'sb-bdc2027-admin-auth-token',
              persistSession: true,
              autoRefreshToken: true,
              detectSessionInUrl: true
          } }
        );
        window.sbClient = client;
        try {
          const { data } = await client.auth.getSession();
          if (data && data.session) {
            this.session = data.session;
            this.user = data.session.user;
            await this.verifyAdminAccess();
          }
        } catch (e) { console.warn('[Auth] Erro ao recuperar sessão:', e); }

        client.auth.onAuthStateChange(async (event, session) => {
          this.session = session;
          this.user = session ? session.user : null;
          if (session && session.user) {
            if (event !== 'TOKEN_REFRESHED' || !this.isAuthorizedAdmin) {
              await this.verifyAdminAccess();
            }
          } else {
            this.isAuthorizedAdmin = false;
            this.adminAccess = null;
            this.mfaRequired = false;
            this._stopIdleTimer();
          }
          this.notifyUI();
        });
      } else {
        console.warn('[Auth] Supabase SDK não disponível.');
      }

      var unauthLogoutBtn = document.getElementById('btn-admin-unauthorized-logout');
      if (unauthLogoutBtn && !unauthLogoutBtn.dataset.bound) {
        unauthLogoutBtn.dataset.bound = 'true';
        unauthLogoutBtn.addEventListener('click', () => this.logout());
      }
      this.isInitialized = true;
      this.notifyUI();
      return this.isAuthenticated();
    },

    getClient: function () { return client; },
    isAuthenticated: function () {
      return Boolean(this.user && this.isAuthorizedAdmin === true && !this.mfaRequired);
    },

    login: async function (email, password) {
      if (!email || !password) throw new Error('Informe e-mail e senha.');
      if (!client) throw new Error('Cliente Supabase não inicializado.');
      this.unauthorizedMessage = null;
      const { data, error } = await client.auth.signInWithPassword({
        email: email.trim().toLowerCase(), password: password
      });
      if (error) throw error;
      this.session = data.session;
      this.user = data.user;
      var allowed = await this.verifyAdminAccess();
      if (this.mfaRequired) {
        this.notifyUI();
        return { success: false, mfaRequired: true, user: data.user };
      }
      if (!allowed) {
        var deniedMsg = this.unauthorizedMessage || 'Acesso não autorizado.';
        try { await client.auth.signOut({ scope: 'local' }); } catch (_) {}
        this._clearLocalAuth();
        this.unauthorizedMessage = deniedMsg;
        this.notifyUI();
        throw new Error(deniedMsg);
      }
      this.notifyUI();
      return { success: true, user: data.user, adminAccess: this.adminAccess };
    },

    verifyMfa: async function (code) {
      var clean = String(code || '').replace(/\D/g, '');
      if (clean.length !== 6) throw new Error('Digite o código de 6 números.');
      if (!client || !this.session) throw new Error('Entre novamente para continuar.');
      var factorId = this.mfaFactorId;
      if (!factorId) {
        var factor = await this._findTotpFactor();
        factorId = factor && factor.id;
      }
      if (!factorId) throw new Error('Verificação em duas etapas não encontrada.');
      var challenge = await client.auth.mfa.challenge({ factorId: factorId });
      if (challenge.error) throw challenge.error;
      var verified = await client.auth.mfa.verify({
        factorId: factorId, challengeId: challenge.data.id, code: clean
      });
      if (verified.error) throw new Error('Código incorreto. Tente o código atual do aplicativo.');
      var current = await client.auth.getSession();
      if (current.data && current.data.session) {
        this.session = current.data.session;
        this.user = current.data.session.user;
      }
      var allowed = await this.verifyAdminAccess();
      if (!allowed) throw new Error(this.unauthorizedMessage || 'Acesso não autorizado.');
      this.notifyUI();
      return { success: true, user: this.user, adminAccess: this.adminAccess };
    },

    securityOverview: async function () {
      if (!client) throw new Error('Entre novamente para continuar.');
      var result = await client.rpc('bdc2027_admin_security_overview');
      if (result.error) throw result.error;
      return result.data;
    },

    listMfaFactors: async function () {
      if (!client) return [];
      var result = await client.auth.mfa.listFactors();
      if (result.error) throw result.error;
      return (result.data && (result.data.totp || result.data.all)) || [];
    },

    enrollMfa: async function () {
      if (!client || !this.isAuthenticated()) throw new Error('Entre no painel para ativar.');
      var factors = await this.listMfaFactors();
      if (factors.some(function (f) { return f.status === 'verified'; })) {
        throw new Error('A verificação em duas etapas já está ativa.');
      }
      for (var i = 0; i < factors.length; i++) {
        try { await client.auth.mfa.unenroll({ factorId: factors[i].id }); } catch (_) {}
      }
      var result = await client.auth.mfa.enroll({
        factorType: 'totp', friendlyName: 'Rota Latina Admin'
      });
      if (result.error) throw result.error;
      return result.data;
    },

    verifyMfaEnrollment: async function (factorId, code) {
      var clean = String(code || '').replace(/\D/g, '');
      if (!factorId || clean.length !== 6) throw new Error('Digite o código de 6 números.');
      var challenge = await client.auth.mfa.challenge({ factorId: factorId });
      if (challenge.error) throw challenge.error;
      var verified = await client.auth.mfa.verify({
        factorId: factorId, challengeId: challenge.data.id, code: clean
      });
      if (verified.error) throw new Error('Código incorreto. Tente o código atual do aplicativo.');
      var current = await client.auth.getSession();
      if (current.data && current.data.session) {
        this.session = current.data.session;
        this.user = current.data.session.user;
      }
      await this.verifyAdminAccess();
      try { await client.rpc('bdc2027_admin_record_security_event', { p_action: 'admin_mfa_enrolled' }); } catch (_) {}
      this.notifyUI();
      return true;
    },

    removeMfa: async function (factorId) {
      if (!client || !factorId) throw new Error('Verificação não encontrada.');
      var result = await client.auth.mfa.unenroll({ factorId: factorId });
      if (result.error) throw result.error;
      this.mfaEnrolled = false;
      this.mfaFactorId = null;
      try { await client.rpc('bdc2027_admin_record_security_event', { p_action: 'admin_mfa_removed' }); } catch (_) {}
      await this.verifyAdminAccess();
      this.notifyUI();
      return true;
    },

    revokeOtherSessions: async function () {
      if (!client) throw new Error('Entre novamente para continuar.');
      var result = await client.auth.signOut({ scope: 'others' });
      if (result.error) throw result.error;
      try { await client.rpc('bdc2027_admin_record_security_event', { p_action: 'admin_sessions_revoked' }); } catch (_) {}
      return true;
    },

    revokeAllSessions: async function () {
      if (!client) throw new Error('Entre novamente para continuar.');
      try { await client.rpc('bdc2027_admin_record_security_event', { p_action: 'admin_all_sessions_revoked' }); } catch (_) {}
      var result = await client.auth.signOut({ scope: 'global' });
      if (result.error) throw result.error;
      this._clearLocalAuth();
      this.notifyUI();
      return true;
    },

    _clearLocalAuth: function () {
      this.user = null;
      this.session = null;
      this.isAuthorizedAdmin = false;
      this.adminAccess = null;
      this.mfaRequired = false;
      this.mfaEnrolled = false;
      this.mfaFactorId = null;
      this._loginRecordedFor = null;
      this._stopIdleTimer();
      try {
        this._clearLegacyLocalSession();
        localStorage.removeItem('sb-bdc2027-admin-auth-token');
        sessionStorage.clear();
      } catch (_) {}
    },

    logout: async function () {
      try { if (client) await client.auth.signOut({ scope: 'local' }); }
      catch (e) { console.warn('[Auth] Erro ao sair:', e); }
      this._clearLocalAuth();
      this.unauthorizedMessage = null;
      this.notifyUI();
    },

    _startIdleTimer: function () {
      if (!this._idleBound) {
        this._idleBound = true;
        ['pointerdown', 'keydown', 'touchstart'].forEach(function (name) {
          document.addEventListener(name, function () {
            if (Auth.isAuthenticated()) Auth._startIdleTimer();
          }, { passive: true });
        });
      }
      this._stopIdleTimer();
      if (!this.isAuthenticated()) return;
      this._idleTimer = window.setTimeout(async function () {
        await Auth.logout();
        Auth.unauthorizedMessage = 'Sessão encerrada por inatividade. Entre novamente.';
        Auth.notifyUI();
      }, IDLE_LIMIT_MS);
    },
    _stopIdleTimer: function () {
      if (this._idleTimer) window.clearTimeout(this._idleTimer);
      this._idleTimer = null;
    },

    notifyUI: function () {
      var isAuth = this.isAuthenticated();
      var loginView = document.getElementById('view-login');
      var appView = document.getElementById('view-app');
      var userBadge = document.getElementById('header-user-email');
      var unauthBox = document.getElementById('admin-unauthorized-notice');
      var unauthText = document.getElementById('admin-unauthorized-text');
      var unauthBtn = document.getElementById('btn-admin-unauthorized-logout');
      var loginForm = document.getElementById('form-login');
      var mfaForm = document.getElementById('form-login-mfa');

      if (loginForm) loginForm.hidden = this.mfaRequired;
      if (mfaForm) {
        mfaForm.hidden = !this.mfaRequired;
        if (this.mfaRequired) {
          var code = document.getElementById('login-mfa-code');
          if (code && document.activeElement !== code) window.setTimeout(function () { code.focus(); }, 30);
        }
      }
      if (unauthBox && unauthText) {
        if (!isAuth && !this.mfaRequired && this.unauthorizedMessage) {
          unauthText.textContent = this.unauthorizedMessage;
          unauthBox.hidden = false;
          if (unauthBtn) unauthBtn.hidden = !Boolean(this.session && this.user);
        } else {
          unauthText.textContent = '';
          unauthBox.hidden = true;
        }
      }
      if (loginView && appView) {
        if (isAuth) {
          loginView.classList.add('hidden');
          appView.classList.remove('hidden');
          if (userBadge) userBadge.textContent = (this.user && this.user.email) || 'Administrador';
          if (window.AdminTeam && window.AdminTeam.applyAccess) {
            window.AdminTeam.applyAccess(this.adminAccess);
          }
          var modules = (this.adminAccess && this.adminAccess.modules) || [];
          if (window.AdminStore && window.AdminStore.loadData &&
              (this.adminAccess.is_admin || modules.indexOf('pacotes') >= 0)) {
            window.AdminStore.loadData();
          }
          if (window.AdminPartners && window.AdminPartners.loadFromSupabase &&
              (this.adminAccess.is_admin || modules.indexOf('parceiros') >= 0)) {
            window.AdminPartners.loadFromSupabase();
          }
        } else {
          loginView.classList.remove('hidden');
          appView.classList.add('hidden');
        }
      }
    }
  };

  window.AdminAuth = Auth;
})();
