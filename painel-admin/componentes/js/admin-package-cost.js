/* Custo por pacote — Repasses; fixo dividido pelas vagas vendáveis. */
(function () {
  'use strict';
  var data = null;
  function $(id) { return document.getElementById(id); }
  function esc(v) { return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) {
    return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function money(v) { return v == null ? '—' : Number(v).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' }); }
  function client() { return window.AdminAuth && window.AdminAuth.getClient ? window.AdminAuth.getClient() : null; }
  async function rpc(name, params) {
    var c = client(); if (!c) throw new Error('Entre novamente.');
    var r = await c.rpc(name, params || {});
    if (r.error) throw new Error(r.error.message || 'Não foi possível carregar.');
    return r.data;
  }
  function render(hostId) {
    var host = $(hostId || 'package-cost-content'); if (!host || !data) return;
    var prefix = host.id === 'package-cost-content' ? 'pkgcost' : 'pkgcost-sim';
    var cap = data.capacity || {};
    var total = Number(cap.bus_sp_seats || 0) + Number(cap.bus_rj_seats || 0);
    var html = '<div class="pkgcost-cap">' +
      '<label>Ônibus SP<input id="' + prefix + '-sp" type="number" min="0" step="1" value="' + esc(cap.bus_sp_seats) + '"></label>' +
      '<label>Ônibus RJ<input id="' + prefix + '-rj" type="number" min="0" step="1" value="' + esc(cap.bus_rj_seats) + '"></label>' +
      '<label>Equipe<input id="' + prefix + '-team" type="number" min="0" step="1" value="' + esc(cap.team_seats) + '"></label>' +
      '<div class="pkgcost-formula"><strong>' + total + ' − ' + esc(cap.team_seats) + ' = ' + esc(cap.sellable_seats) + ' vagas</strong>' +
      '<small>Fixo ÷ ' + esc(cap.sellable_seats) + '</small></div>' +
      '<button type="button" class="btn btn--primary pkgcost-save" id="' + prefix + '-save">Salvar</button></div>' +
      '<div id="' + prefix + '-feedback" class="pkgcost-feedback" role="status"></div><div class="pkgcost-grid">';
    (data.packages || []).forEach(function (p) {
      html += '<article class="pkgcost-card"><header><h3>' + esc(p.name) + '</h3>' +
        (p.partial ? '<span class="pkgcost-partial">Parcial</span>' : '') + '</header><div class="pkgcost-rows">';
      (p.services || []).forEach(function (s) {
        html += '<div class="pkgcost-row"><span>' + esc(s.label) + '<small>' + esc(s.basis) + '</small></span><strong>' + money(s.cost) + '</strong></div>';
      });
      html += '</div><footer>' +
        '<div><span>Custo</span><strong>' + money(p.total_cost) + '</strong></div>' +
        '<div><span>Preço</span><strong>' + money(p.price) + '</strong></div>' +
        '<div class="pkgcost-sobra"><span>Sobra</span><strong>' + money(p.sobra) + '</strong></div>' +
        '</footer></article>';
    });
    host.innerHTML = html + '</div>';
    $(prefix + '-save').addEventListener('click', function () { save(host.id, prefix); });
  }
  async function save(hostId, prefix) {
    var fb = $(prefix + '-feedback');
    try {
      data = await rpc('bdc2027_admin_package_cost_capacity_save', {
        p_sp: Number($(prefix + '-sp').value), p_rj: Number($(prefix + '-rj').value),
        p_team: Number($(prefix + '-team').value) });
      render(hostId);
    } catch (e) { if (fb) fb.textContent = e.message; }
  }
  async function load(hostId) {
    var host = $(hostId || 'package-cost-content'); if (!host) return;
    host.innerHTML = '<div class="finance-empty">Carregando…</div>';
    try { data = await rpc('bdc2027_admin_package_costs'); render(host.id); }
    catch (e) { host.innerHTML = '<div class="finance-empty">' + esc(e.message) + '</div>'; }
  }
  window.AdminPackageCost = { load: load, _render: function (d, hostId) { data = d; render(hostId); } };
})();
