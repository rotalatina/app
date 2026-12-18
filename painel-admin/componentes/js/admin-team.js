/* Equipe do painel admin: convite, acessos por modulo e revogacao. */
(function (global) {
  'use strict';
  var MODULES = [
    ['pacotes', 'Pacotes'], ['status', 'Status'], ['parceiros', 'Parceiros'],
    ['hospedagem', 'Hospedagens'], ['clientes', 'Clientes'], ['listagem', 'Listagem'],
    ['financeiro', 'Financeiro'], ['simulador', 'Simulador'], ['comunicacoes', 'Comunicações'],
    ['equipe', 'Equipe']
  ];
  var ROLES = [
    ['financeiro', 'Financeiro', ['financeiro', 'simulador', 'clientes']],
    ['comercial', 'Comercial', ['pacotes', 'parceiros', 'hospedagem', 'clientes']],
    ['operacao', 'Operação', ['hospedagem', 'clientes', 'listagem']],
    ['checkin', 'Check-in', ['listagem', 'clientes']],
    ['admin', 'Administrador', MODULES.map(function (m) { return m[0]; })]
  ];
  var state = { items: [], role: 'operacao', editingEmail: '', loading: false, loaded: false, access: null };

  function esc(value) {
    return String(value == null ? '' : value).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function client() { return global.AdminAuth && global.AdminAuth.getClient && global.AdminAuth.getClient(); }
  function feedback(message, error) {
    var el = document.getElementById('team-feedback');
    if (!el) return;
    el.hidden = !message;
    el.textContent = message || '';
    el.classList.toggle('is-error', !!error);
  }
  function moduleLabel(key) {
    var found = MODULES.filter(function (m) { return m[0] === key; })[0];
    return found ? found[1] : key;
  }
  function statusLabel(status) {
    return status === 'active' ? 'Ativo' : status === 'pending' ? 'Aguardando acesso' : 'Revogado';
  }

  function isOwner() {
    return !!(state.access && state.access.is_owner);
  }
  async function requireOwnerExport() {
    if (!isOwner()) throw new Error('Somente o proprietário pode exportar Excel.');
    var supabase = client();
    if (!supabase) throw new Error('Exportação indisponível.');
    var result = await supabase.rpc('bdc2027_admin_require_owner_export');
    if (result.error) throw result.error;
    return true;
  }
  global.AdminOwnerExport = { isOwner: isOwner, require: requireOwnerExport };

  function applyAccess(access) {
    state.access = access || null;
    document.body.classList.toggle('admin-owner', isOwner());
    var modules = access && Array.isArray(access.modules) ? access.modules : [];
    if (access && access.is_admin) modules = MODULES.map(function (m) { return m[0]; });
    document.querySelectorAll('.nav-tab[data-module]').forEach(function (btn) {
      /* Equipe abre para equipe OU financeiro: DJ/Prof/Staff aceita
         os dois; a subaba Acesso segue só de quem tem equipe. */
      var allowed = btn.dataset.tab === 'tab-team'
        ? modules.indexOf('equipe') >= 0 || modules.indexOf('financeiro') >= 0
        : modules.indexOf(btn.dataset.module) >= 0;
      btn.hidden = !allowed;
      btn.setAttribute('aria-disabled', allowed ? 'false' : 'true');
      var acc = btn.closest('.nav-accordion-item');
      if (acc) acc.hidden = !allowed;
      var section = document.getElementById(btn.dataset.tab);
      if (section) section.setAttribute('aria-hidden', allowed ? 'false' : 'true');
    });
    var roleEl = document.querySelector('.user-role');
    if (roleEl && access) {
      var roles = access.roles || [];
      roleEl.textContent = access.is_admin ? 'Administrador' :
        (ROLES.filter(function (r) { return roles.indexOf(r[0]) >= 0; })[0] || ['', 'Equipe'])[1];
    }
    var active = document.querySelector('.nav-tab.active');
    if (active && active.hidden) {
      var first = document.querySelector('.nav-tab[data-module]:not([hidden])');
      if (first) first.click();
    }
    if (global.AdminTeamCost && global.AdminTeamCost.applyAccess) {
      global.AdminTeamCost.applyAccess(access);
    }
    return modules;
  }

  function selectedModules() {
    if (state.role === 'admin') return MODULES.map(function (m) { return m[0]; });
    return Array.prototype.map.call(
      document.querySelectorAll('#team-modules input:checked:not(:disabled)'),
      function (input) { return input.value; });
  }
  function setModules(modules) {
    document.querySelectorAll('#team-modules input').forEach(function (input) {
      input.checked = state.role === 'admin' || modules.indexOf(input.value) >= 0;
      input.disabled = state.role === 'admin' || input.value === 'equipe';
      input.closest('.team-module').classList.toggle('is-selected', input.checked);
    });
  }
  function setRole(role, keepModules) {
    state.role = role;
    document.querySelectorAll('[data-team-role]').forEach(function (btn) {
      var active = btn.dataset.teamRole === role;
      btn.classList.toggle('is-selected', active);
      btn.setAttribute('aria-checked', active ? 'true' : 'false');
    });
    if (!keepModules) {
      var preset = ROLES.filter(function (r) { return r[0] === role; })[0];
      setModules(preset ? preset[2] : []);
    } else setModules(selectedModules());
  }

  function renderForm() {
    var roles = document.getElementById('team-roles');
    var modules = document.getElementById('team-modules');
    if (!roles || !modules || roles.dataset.ready) return;
    roles.dataset.ready = '1';
    roles.innerHTML = ROLES.map(function (role) {
      return '<button type="button" class="team-choice" role="radio" aria-checked="false" data-team-role="' + role[0] + '">' +
        '<span class="team-choice-dot" aria-hidden="true"></span><strong>' + esc(role[1]) + '</strong></button>';
    }).join('');
    modules.innerHTML = MODULES.map(function (mod) {
      return '<label class="team-module"><input type="checkbox" value="' + mod[0] + '">' +
        '<span class="team-module-check" aria-hidden="true">✓</span><strong>' + esc(mod[1]) + '</strong></label>';
    }).join('');
    roles.querySelectorAll('[data-team-role]').forEach(function (btn) {
      btn.addEventListener('click', function () { setRole(btn.dataset.teamRole, false); });
    });
    modules.querySelectorAll('input').forEach(function (input) {
      input.addEventListener('change', function () {
        input.closest('.team-module').classList.toggle('is-selected', input.checked);
      });
    });
    setRole(state.role, false);
  }

  function render() {
    renderForm();
    var content = document.getElementById('team-content');
    if (!content) return;
    var active = state.items.filter(function (i) { return i.status === 'active'; }).length;
    var pending = state.items.filter(function (i) { return i.status === 'pending'; }).length;
    var revoked = state.items.filter(function (i) { return i.status === 'revoked'; }).length;
    var rows = state.items.map(function (item) {
      var actions = '';
      if (!item.is_owner && !item.is_self && item.id) {
        actions += '<button type="button" class="btn btn--secondary btn--sm" data-team-edit="' + esc(item.id) + '">Editar</button>';
        if (item.status !== 'revoked') {
          actions += '<button type="button" class="btn btn--secondary btn--sm" data-team-resend="' + esc(item.id) + '">Reenviar convite</button>';
          actions += '<button type="button" class="btn btn--secondary btn--sm" data-team-revoke="' + esc(item.id) + '">Revogar</button>';
        }
        if (item.status !== 'active') {
          actions += '<button type="button" class="btn btn--secondary btn--sm" data-team-delete="' + esc(item.id) + '">Excluir</button>';
        }
      }
      return '<tr><td class="team-person"><strong>' + esc(item.full_name) + '</strong><small>' + esc(item.email) + '</small></td>' +
        '<td>' + esc(item.role_label) + '</td>' +
        '<td><span class="team-status team-status--' + esc(item.status) + '"><i aria-hidden="true"></i>' + esc(statusLabel(item.status)) + '</span></td>' +
        '<td class="team-access">' + esc((item.modules || []).map(moduleLabel).join(' · ')) + '</td>' +
        '<td><div class="team-actions">' + actions + '</div></td></tr>';
    }).join('');
    content.innerHTML =
      '<div class="team-metrics">' +
        '<div><span>Ativos</span><strong>' + active + '</strong></div>' +
        '<div><span>Aguardando acesso</span><strong>' + pending + '</strong></div>' +
        '<div><span>Revogados</span><strong>' + revoked + '</strong></div>' +
      '</div>' +
      '<div class="team-table-wrap"><table class="team-table"><thead><tr>' +
        '<th>Pessoa</th><th>Função</th><th>Situação</th><th>Acesso</th><th></th>' +
      '</tr></thead><tbody>' + (rows || '<tr><td colspan="5" class="team-empty">Ninguém na equipe ainda.</td></tr>') +
      '</tbody></table></div>';
    bindActions(content);
  }

  function findItem(id) { return state.items.filter(function (i) { return i.id === id; })[0]; }
  function fillForm(item) {
    document.getElementById('team-name').value = item.full_name || '';
    document.getElementById('team-email').value = item.email || '';
    state.editingEmail = item.email || '';
    setRole(item.role || 'operacao', true);
    setModules(item.modules || []);
    document.getElementById('team-submit').textContent = 'Salvar e reenviar convite';
    document.getElementById('team-name').focus();
    document.getElementById('team-form').scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
  function resetForm() {
    var form = document.getElementById('team-form');
    if (form) form.reset();
    state.editingEmail = '';
    document.getElementById('team-submit').textContent = 'Enviar convite';
    setRole('operacao', false);
  }

  async function rpc(name, params) {
    var sb = client();
    if (!sb) throw new Error('Entre novamente para continuar.');
    var result = await sb.rpc(name, params || {});
    if (result.error) throw result.error;
    return result.data;
  }
  async function load(keepFeedback) {
    /* Financeiro sem equipe não carrega o Acesso (subaba oculta). */
    var access = state.access || (global.AdminAuth && global.AdminAuth.adminAccess);
    if (access && !access.is_admin &&
        (access.modules || []).indexOf('equipe') < 0) return;
    if (state.loading) return;
    state.loading = true;
    try {
      var data = await rpc('bdc2027_admin_team_list');
      state.items = (data && data.items) || [];
      state.loaded = true;
      if (!keepFeedback) feedback('');
      render();
    } catch (err) {
      feedback((err && err.message) || 'Não foi possível carregar a equipe.', true);
      render();
    } finally { state.loading = false; }
  }
  async function invite(item, sendEmail) {
    return rpc('bdc2027_admin_team_invite', {
      p_full_name: item.full_name, p_email: item.email, p_role: item.role,
      p_modules: item.modules, p_send_email: sendEmail !== false
    });
  }
  function bindActions(content) {
    content.querySelectorAll('[data-team-edit]').forEach(function (btn) {
      btn.addEventListener('click', function () { fillForm(findItem(btn.dataset.teamEdit)); });
    });
    content.querySelectorAll('[data-team-resend]').forEach(function (btn) {
      btn.addEventListener('click', async function () {
        btn.disabled = true;
        try {
          var item = findItem(btn.dataset.teamResend);
          var result = await invite(item, true);
          feedback(result && result.notification && result.notification.created ? 'Convite enviado.' : 'Convite atualizado.');
          await load(true);
        } catch (err) { feedback(err.message || 'Não foi possível reenviar.', true); btn.disabled = false; }
      });
    });
    content.querySelectorAll('[data-team-revoke]').forEach(function (btn) {
      btn.addEventListener('click', async function () {
        var item = findItem(btn.dataset.teamRevoke);
        var ok = await global.AdminNav.confirmAction({
          title: 'Revogar acesso?', description: item.full_name + ' perde o acesso ao painel.',
          confirmLabel: 'Sim, revogar'
        });
        if (!ok) return;
        btn.disabled = true;
        try { await rpc('bdc2027_admin_team_revoke', { p_invite_id: item.id }); feedback('Acesso revogado.'); await load(true); }
        catch (err) { feedback(err.message || 'Não foi possível revogar.', true); btn.disabled = false; }
      });
    });
    content.querySelectorAll('[data-team-delete]').forEach(function (btn) {
      btn.addEventListener('click', async function () {
        var item = findItem(btn.dataset.teamDelete);
        var ok = await global.AdminNav.confirmAction({
          title: 'Excluir convite?', description: item.full_name + ' sai da lista da equipe.',
          confirmLabel: 'Sim, excluir'
        });
        if (!ok) return;
        btn.disabled = true;
        try { await rpc('bdc2027_admin_team_delete', { p_invite_id: item.id }); feedback('Convite excluído.'); await load(true); }
        catch (err) { feedback(err.message || 'Não foi possível excluir.', true); btn.disabled = false; }
      });
    });
  }

  function init() {
    renderForm();
    var form = document.getElementById('team-form');
    if (form && !form.dataset.ready) {
      form.dataset.ready = '1';
      form.addEventListener('submit', async function (event) {
        event.preventDefault();
        var submit = document.getElementById('team-submit');
        var item = {
          full_name: document.getElementById('team-name').value.trim(),
          email: document.getElementById('team-email').value.trim().toLowerCase(),
          role: state.role, modules: selectedModules()
        };
        if (!item.full_name || !item.email || !item.modules.length) {
          feedback('Preencha nome, e-mail e pelo menos um acesso.', true);
          return;
        }
        submit.disabled = true;
        try {
          var result = await invite(item, true);
          feedback(result && result.status === 'active' ? 'Acesso liberado. Convite enviado.' : 'Convite enviado.');
          resetForm();
          await load(true);
        } catch (err) { feedback(err.message || 'Não foi possível convidar.', true); }
        finally { submit.disabled = false; }
      });
      document.getElementById('team-cancel').addEventListener('click', function () { resetForm(); feedback(''); });
    }
    document.querySelectorAll('.nav-tab[data-tab="tab-team"]').forEach(function (btn) {
      btn.addEventListener('click', function () { load(); });
    });
    if (global.AdminAuth && global.AdminAuth.adminAccess) applyAccess(global.AdminAuth.adminAccess);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();

  global.AdminTeam = { load: load, applyAccess: applyAccess, _state: state, _render: render };
})(typeof window !== 'undefined' ? window : globalThis);
