/* Segurança da conta do painel: MFA, sessões e auditoria de acesso. */
(function (global) {
  'use strict';
  var state = { overview: null, factors: [], enrollment: null, loading: false };

  function esc(value) {
    return String(value == null ? '' : value).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function auth() { return global.AdminAuth; }
  function feedback(message, error) {
    var el = document.getElementById('admin-security-feedback');
    if (!el) return;
    el.hidden = !message;
    el.textContent = message || '';
    el.classList.toggle('is-error', !!error);
  }
  function when(value) {
    if (!value) return '—';
    var d = new Date(value);
    return isNaN(d) ? '—' : d.toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' });
  }
  function device(ua) {
    ua = String(ua || '');
    if (/Android/i.test(ua)) return 'Android';
    if (/iPhone|iPad/i.test(ua)) return 'iPhone/iPad';
    if (/Windows/i.test(ua)) return 'Windows';
    if (/Macintosh|Mac OS/i.test(ua)) return 'Mac';
    if (/Linux/i.test(ua)) return 'Linux';
    return 'Navegador';
  }
  function actionLabel(action) {
    return {
      admin_login: 'Novo acesso',
      admin_mfa_enrolled: 'Verificação ativada',
      admin_mfa_removed: 'Verificação removida',
      admin_sessions_revoked: 'Outras sessões encerradas',
      admin_all_sessions_revoked: 'Todas as sessões encerradas'
    }[action] || action;
  }
  function verifiedFactor() {
    return state.factors.filter(function (f) { return f.status === 'verified'; })[0] || null;
  }

  function render() {
    var content = document.getElementById('admin-security-content');
    if (!content) return;
    var over = state.overview || {};
    var factor = verifiedFactor();
    var enrolled = !!(factor || over.mfa_enrolled);
    var sessions = over.sessions || [];
    var audit = over.audit || [];
    var html = '';

    html += '<section class="admin-security-section">' +
      '<div class="admin-security-row"><div><span class="team-eyebrow">Conta</span>' +
      '<strong>' + esc(over.email || (auth().user && auth().user.email) || '') + '</strong></div>' +
      '<span class="team-status ' + (enrolled ? 'team-status--active' : 'team-status--pending') + '"><i aria-hidden="true"></i>' +
      (enrolled ? 'Verificação ativa' : 'Verificação desligada') + '</span></div>';

    if (state.enrollment) {
      var totp = state.enrollment.totp || {};
      html += '<div class="admin-security-enroll">' +
        '<p>1. Abra seu aplicativo autenticador e leia o código.</p>' +
        (totp.qr_code ? '<img class="admin-security-qr" alt="Código para ativar a verificação" src="' + esc(totp.qr_code) + '">' : '') +
        (totp.secret ? '<p>Sem câmera, digite esta chave:<br><code>' + esc(totp.secret) + '</code></p>' : '') +
        '<label class="form-label" for="admin-security-enroll-code">2. Código de 6 números' +
        '<input id="admin-security-enroll-code" class="form-input login-mfa-code" inputmode="numeric" autocomplete="one-time-code" maxlength="6" placeholder="000000"></label>' +
        '<div class="admin-security-actions">' +
        '<button type="button" class="btn btn--secondary" id="admin-security-enroll-cancel">Cancelar</button>' +
        '<button type="button" class="btn btn--primary" id="admin-security-enroll-verify">Ativar verificação</button>' +
        '</div></div>';
    } else if (enrolled) {
      html += '<div class="admin-security-actions">' +
        '<button type="button" class="btn btn--secondary" id="admin-security-remove">Remover verificação</button></div>';
    } else {
      html += '<p class="admin-security-help">Depois de ativar, cada novo acesso pede senha e o código do aplicativo.</p>' +
        '<div class="admin-security-actions"><button type="button" class="btn btn--primary" id="admin-security-enroll">Ativar verificação em duas etapas</button></div>';
    }
    html += '</section>';

    html += '<section class="admin-security-section"><div class="admin-security-row">' +
      '<div><span class="team-eyebrow">Sessões</span><strong>' + sessions.length + ' ativa' + (sessions.length === 1 ? '' : 's') + '</strong></div></div>' +
      '<div class="admin-security-list">' +
      (sessions.length ? sessions.map(function (s) {
        return '<div class="admin-security-item"><div><strong>' + esc(device(s.user_agent)) +
          (s.is_current ? ' · esta sessão' : '') + '</strong><small>' +
          esc(when(s.updated_at || s.created_at)) + (s.ip ? ' · ' + esc(s.ip) : '') +
          ' · ' + esc(s.aal === 'aal2' ? 'com código' : 'só senha') + '</small></div></div>';
      }).join('') : '<div class="admin-security-item">Nenhuma sessão encontrada.</div>') +
      '</div><div class="admin-security-actions">' +
      '<button type="button" class="btn btn--secondary" id="admin-security-revoke-others">Encerrar outras sessões</button>' +
      '<button type="button" class="btn btn--secondary" id="admin-security-revoke-all">Encerrar todas</button>' +
      '</div></section>';

    html += '<section class="admin-security-section"><span class="team-eyebrow">Acessos recentes</span>' +
      '<div class="admin-security-list">' +
      (audit.length ? audit.map(function (a) {
        return '<div class="admin-security-item"><div><strong>' + esc(actionLabel(a.action)) + '</strong><small>' +
          esc(a.actor_label || '') + ' · ' + esc(when(a.created_at)) + '</small></div></div>';
      }).join('') : '<div class="admin-security-item">Nenhum acesso registrado ainda.</div>') +
      '</div></section>';

    content.innerHTML = html;
    bind();
  }

  async function load(keepFeedback) {
    if (state.loading) return;
    state.loading = true;
    try {
      var results = await Promise.all([auth().securityOverview(), auth().listMfaFactors()]);
      state.overview = results[0] || {};
      state.factors = results[1] || [];
      if (!keepFeedback) feedback('');
      render();
    } catch (err) {
      feedback((err && err.message) || 'Não foi possível carregar a segurança.', true);
    } finally { state.loading = false; }
  }

  async function confirm(title, description, label) {
    if (global.AdminNav && global.AdminNav.confirmAction) {
      return global.AdminNav.confirmAction({ title: title, description: description, confirmLabel: label });
    }
    return false;
  }

  function bind() {
    var enroll = document.getElementById('admin-security-enroll');
    if (enroll) enroll.addEventListener('click', async function () {
      enroll.disabled = true;
      try {
        state.enrollment = await auth().enrollMfa();
        feedback('');
        render();
        var code = document.getElementById('admin-security-enroll-code');
        if (code) code.focus();
      } catch (err) { feedback(err.message || 'Não foi possível começar.', true); enroll.disabled = false; }
    });
    var cancel = document.getElementById('admin-security-enroll-cancel');
    if (cancel) cancel.addEventListener('click', async function () {
      var id = state.enrollment && state.enrollment.id;
      state.enrollment = null;
      if (id) { try { await auth().getClient().auth.mfa.unenroll({ factorId: id }); } catch (_) {} }
      feedback('');
      await load(true);
    });
    var verify = document.getElementById('admin-security-enroll-verify');
    if (verify) verify.addEventListener('click', async function () {
      verify.disabled = true;
      try {
        await auth().verifyMfaEnrollment(state.enrollment.id,
          document.getElementById('admin-security-enroll-code').value);
        state.enrollment = null;
        feedback('Verificação em duas etapas ativa.');
        await load(true);
      } catch (err) { feedback(err.message || 'Código incorreto.', true); verify.disabled = false; }
    });
    var remove = document.getElementById('admin-security-remove');
    if (remove) remove.addEventListener('click', async function () {
      var factor = verifiedFactor();
      if (!factor) { feedback('Verificação não encontrada.', true); return; }
      var ok = await confirm('Remover verificação?', 'O próximo acesso pedirá só a senha.', 'Sim, remover');
      if (!ok) return;
      remove.disabled = true;
      try {
        await auth().removeMfa(factor.id);
        feedback('Verificação removida.');
        await load(true);
      } catch (err) { feedback(err.message || 'Não foi possível remover.', true); remove.disabled = false; }
    });
    var others = document.getElementById('admin-security-revoke-others');
    if (others) others.addEventListener('click', async function () {
      var ok = await confirm('Encerrar outras sessões?', 'Esta sessão continua aberta.', 'Sim, encerrar');
      if (!ok) return;
      others.disabled = true;
      try {
        await auth().revokeOtherSessions();
        feedback('Outras sessões encerradas.');
        await load(true);
      } catch (err) { feedback(err.message || 'Não foi possível encerrar.', true); others.disabled = false; }
    });
    var all = document.getElementById('admin-security-revoke-all');
    if (all) all.addEventListener('click', async function () {
      var ok = await confirm('Encerrar todas as sessões?', 'Você também sai deste painel.', 'Sim, encerrar todas');
      if (!ok) return;
      all.disabled = true;
      try { await auth().revokeAllSessions(); close(); }
      catch (err) { feedback(err.message || 'Não foi possível encerrar.', true); all.disabled = false; }
    });
  }

  function open() {
    var modal = document.getElementById('admin-security-modal');
    if (!modal || !auth().isAuthenticated()) return;
    modal.hidden = false;
    document.body.classList.add('admin-security-open');
    load();
  }
  function close() {
    var modal = document.getElementById('admin-security-modal');
    if (modal) modal.hidden = true;
    document.body.classList.remove('admin-security-open');
    state.enrollment = null;
  }
  function init() {
    var openBtn = document.getElementById('btn-admin-security');
    var closeBtn = document.getElementById('btn-admin-security-close');
    var modal = document.getElementById('admin-security-modal');
    if (openBtn && !openBtn.dataset.ready) {
      openBtn.dataset.ready = '1';
      openBtn.addEventListener('click', open);
    }
    if (closeBtn && !closeBtn.dataset.ready) {
      closeBtn.dataset.ready = '1';
      closeBtn.addEventListener('click', close);
    }
    if (modal && !modal.dataset.ready) {
      modal.dataset.ready = '1';
      modal.addEventListener('click', function (event) { if (event.target === modal) close(); });
      document.addEventListener('keydown', function (event) {
        if (event.key === 'Escape' && !modal.hidden) close();
      });
    }
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();

  global.AdminSecurity = { open: open, close: close, load: load, _state: state, _render: render };
})(typeof window !== 'undefined' ? window : globalThis);
