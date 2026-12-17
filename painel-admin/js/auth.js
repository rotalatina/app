/* ============================================================
   PAINEL ADMINISTRATIVO — Módulo de Autenticação Supabase
   Bachatas do Caribe 2027 (adm.rotalatina.com.br)
   ============================================================ */
(function () {
  'use strict';

  var client = null;

  var Auth = {
    user: null,
    session: null,
    isDemo: false,
    isInitialized: false,
    isAuthorizedAdmin: false,
    adminAccess: null,
    unauthorizedMessage: null,

    verifyAdminAccess: async function () {
      this.isAuthorizedAdmin = false;
      this.adminAccess = null;
      this.unauthorizedMessage = null;

      if (this.isDemo) {
        return true;
      }
      if (!client || !this.session || !this.user) {
        return false;
      }

      try {
        const { data, error } = await client.rpc('bdc2027_admin_get_my_access');
        if (error || !data) {
          this.isAuthorizedAdmin = false;
          this.unauthorizedMessage = 'Não foi possível confirmar sua permissão administrativa. Acesso negado.';
          return false;
        }

        this.adminAccess = data;
        if (data.authenticated === true && data.authorized === true) {
          this.isAuthorizedAdmin = true;
          this.unauthorizedMessage = null;
          return true;
        }

        var emailLabel = (data.email || (this.user && this.user.email) || 'esta conta');
        this.isAuthorizedAdmin = false;
        this.unauthorizedMessage =
          'Acesso não autorizado: ' + emailLabel + ' não possui permissão administrativa ativa. ' +
          'O painel administrativo é exclusivo para usuários convidados e autorizados pela administração.';
        return false;
      } catch (e) {
        console.warn('[Auth] Falha ao validar acesso administrativo:', e);
        this.isAuthorizedAdmin = false;
        this.unauthorizedMessage = 'Não foi possível validar sua autorização administrativa. Acesso negado.';
        return false;
      }
    },

    init: async function () {
      if (window.supabase && window.supabase.createClient) {
        client = window.supabase.createClient(
          window.ADMIN_CONFIG.SUPABASE_URL,
          window.ADMIN_CONFIG.SUPABASE_ANON_KEY,
          {
            auth: {
              storageKey: 'sb-bdc2027-admin-auth-token',
              persistSession: true,
              autoRefreshToken: true,
              detectSessionInUrl: true
            }
          }
        );
        window.sbClient = client;

        try {
          const { data } = await client.auth.getSession();
          if (data && data.session) {
            this.session = data.session;
            this.user = data.session.user;
            await this.verifyAdminAccess();
          }
        } catch (e) {
          console.warn('[Auth] Erro ao recuperar sessão inicial:', e);
        }

        client.auth.onAuthStateChange(async (event, session) => {
          if (!this.isDemo) {
            this.session = session;
            this.user = session ? session.user : null;
            if (session && session.user) {
              await this.verifyAdminAccess();
            } else {
              this.isAuthorizedAdmin = false;
              this.adminAccess = null;
            }
            this.notifyUI();
          }
        });
      } else {
        console.warn('[Auth] Supabase SDK não disponível via CDN.');
      }

      // Verifica flag local apenas para Modo Preview (demo); no modo real exige sessão Supabase + autorização admin
      try {
        var local = localStorage.getItem(window.ADMIN_CONFIG.STORAGE_KEY_SESSION);
        if (local) {
          var parsed = JSON.parse(local);
          if (parsed && parsed.isDemo === true) {
            this.user = parsed;
            this.isDemo = true;
          } else if (!this.session || !this.session.user || !this.isAuthorizedAdmin) {
            localStorage.removeItem(window.ADMIN_CONFIG.STORAGE_KEY_SESSION);
            if (!this.session || !this.session.user) {
              this.user = null;
            }
          }
        }
      } catch (e) {}

      var unauthLogoutBtn = document.getElementById('btn-admin-unauthorized-logout');
      if (unauthLogoutBtn && !unauthLogoutBtn.dataset.bound) {
        unauthLogoutBtn.dataset.bound = 'true';
        unauthLogoutBtn.addEventListener('click', () => {
          this.logout();
        });
      }

      this.isInitialized = true;
      this.notifyUI();
      return this.isAuthenticated();
    },

    getClient: function () {
      return client;
    },

    isAuthenticated: function () {
      if (this.isDemo) return Boolean(this.user);
      return Boolean(this.user && this.isAuthorizedAdmin === true);
    },

    login: async function (email, password) {
      if (!email || !password) {
        throw new Error('Informe o e-mail e a senha de administrador.');
      }

      if (client) {
        this.unauthorizedMessage = null;
        const { data, error } = await client.auth.signInWithPassword({
          email: email.trim().toLowerCase(),
          password: password
        });

        if (error) {
          throw error;
        }

        this.session = data.session;
        this.user = data.user;
        this.isDemo = false;

        var isAllowed = await this.verifyAdminAccess();
        if (!isAllowed) {
          var deniedMsg = this.unauthorizedMessage || 'Acesso não autorizado: esta conta não possui permissão administrativa ativa.';
          try { await client.auth.signOut({ scope: 'local' }); } catch (_) {}
          try {
            localStorage.removeItem(window.ADMIN_CONFIG.STORAGE_KEY_SESSION);
            localStorage.removeItem('sb-bdc2027-admin-auth-token');
          } catch (_) {}
          this.session = null;
          this.user = null;
          this.isAuthorizedAdmin = false;
          this.unauthorizedMessage = deniedMsg;
          this.notifyUI();
          throw new Error(deniedMsg);
        }

        localStorage.setItem(window.ADMIN_CONFIG.STORAGE_KEY_SESSION, JSON.stringify({
          email: data.user.email,
          id: data.user.id,
          isDemo: false,
          authenticated_at: new Date().toISOString()
        }));
        this.notifyUI();
        return { success: true, user: data.user, adminAccess: this.adminAccess };
      } else {
        throw new Error('Cliente Supabase não inicializado.');
      }
    },

    loginDemo: function () {
      this.user = {
        email: 'rotalatina86@gmail.com (Modo Preview)',
        id: 'demo-admin-uid'
      };
      this.isDemo = true;
      this.isAuthorizedAdmin = true;
      this.adminAccess = { authenticated: true, authorized: true, is_admin: true, roles: ['admin'], modules: ['pacotes','status','parceiros','hospedagem','clientes','listagem','financeiro','simulador','comunicacoes','equipe'], permissions: {} };
      this.unauthorizedMessage = null;
      localStorage.setItem(window.ADMIN_CONFIG.STORAGE_KEY_SESSION, JSON.stringify({
        email: 'rotalatina86@gmail.com (Modo Preview)',
        id: 'demo-admin-uid',
        isDemo: true,
        authenticated_at: new Date().toISOString()
      }));
      this.notifyUI();
      return { success: true, user: this.user };
    },

    logout: async function () {
      try {
        if (client && !this.isDemo) {
          await client.auth.signOut({ scope: 'local' });
        }
      } catch (e) {
        console.warn('[Auth] Erro ao deslogar:', e);
      }
      this.user = null;
      this.session = null;
      this.isDemo = false;
      this.isAuthorizedAdmin = false;
      this.adminAccess = null;
      this.unauthorizedMessage = null;
      try {
        localStorage.removeItem(window.ADMIN_CONFIG.STORAGE_KEY_SESSION);
        localStorage.removeItem('sb-bdc2027-admin-auth-token');
        sessionStorage.clear();
      } catch (_) {}
      this.notifyUI();
    },

    notifyUI: function () {
      var isAuth = this.isAuthenticated();
      var loginView = document.getElementById('view-login');
      var appView = document.getElementById('view-app');
      var userBadge = document.getElementById('header-user-email');
      var unauthBox = document.getElementById('admin-unauthorized-notice');
      var unauthText = document.getElementById('admin-unauthorized-text');
      var unauthBtn = document.getElementById('btn-admin-unauthorized-logout');

      if (unauthBox && unauthText) {
        if (!isAuth && this.unauthorizedMessage) {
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
          if (userBadge) {
            userBadge.textContent = (this.user && this.user.email) ? this.user.email : 'rotalatina86@gmail.com';
          }
          if (window.AdminTeam && window.AdminTeam.applyAccess) {
            window.AdminTeam.applyAccess(this.adminAccess);
          }
          if (window.AdminStore && window.AdminStore.loadData && (this.isDemo || !this.adminAccess || this.adminAccess.is_admin || (this.adminAccess.modules || []).indexOf('pacotes') >= 0)) {
            window.AdminStore.loadData();
          }
          if (window.AdminPartners && window.AdminPartners.loadFromSupabase && (this.isDemo || !this.adminAccess || this.adminAccess.is_admin || (this.adminAccess.modules || []).indexOf('parceiros') >= 0)) {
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
