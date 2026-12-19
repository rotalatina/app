/* Web Push do painel admin (19/12/2026): botão no sino para ativar
   as notificações neste aparelho; clique na notificação abre a aba
   certa (deep link ?push_tab=... ou postMessage do service worker). */
(function (global) {
  'use strict';

  var config = null;
  var registration = null;
  var busy = false;

  function client() {
    return global.AdminAuth && typeof global.AdminAuth.getClient === 'function'
      ? global.AdminAuth.getClient() : null;
  }
  function supported() {
    return 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
  }
  function b64urlToBytes(s) {
    var b64 = s.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - s.length % 4) % 4);
    var bin = atob(b64); var out = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }
  function toast(msg, type) {
    if (typeof global.showToast === 'function') global.showToast(msg, type || 'info');
  }

  function navigate(params) {
    var tab = params.get('push_tab');
    if (!tab) return;
    var tries = 0;
    (function attempt() {
      var btn = document.querySelector('.nav-tab[data-tab="' + tab + '"]');
      var authed = global.AdminAuth && global.AdminAuth.isAuthenticated && global.AdminAuth.isAuthenticated();
      if (!btn || !authed) {
        if (++tries < 40) setTimeout(attempt, 500);
        return;
      }
      if (!btn.classList.contains('active')) btn.click();
      var sub = params.get('push_subtab');
      if (sub) {
        var subBtn = document.querySelector('[data-lodging-subtab="' + sub + '"]');
        if (subBtn) subBtn.click();
      }
      var fin = params.get('push_finance');
      if (fin) {
        var finBtn = document.querySelector('[data-finance-view="' + fin + '"]');
        if (finBtn) finBtn.click();
      }
      var est = params.get('push_est');
      if (est) {
        var estSub = document.querySelector('.nav-subtab[data-nav-target*="subtab-partner-establishments"]');
        if (estSub) estSub.click();
        var open = function () {
          if (global.AdminPartners && typeof global.AdminPartners.openEstablishmentModal === 'function') {
            global.AdminPartners.openEstablishmentModal(est);
          }
        };
        if (global.AdminPartners && typeof global.AdminPartners.loadFromSupabase === 'function') {
          global.AdminPartners.loadFromSupabase().then(open).catch(open);
        } else open();
      }
    })();
  }

  function handleUrl(url) {
    try { navigate(new URL(url, location.href).searchParams); } catch (e) { /* link inválido não quebra */ }
  }

  function renderRow(state, detail) {
    var row = document.getElementById('admin-push-row');
    if (!row) return;
    var label = {
      unsupported: 'Notificações no celular: abra o painel instalado na tela inicial para ativar.',
      denied: 'Notificações bloqueadas neste aparelho. Libere nas configurações do navegador.',
      off: 'Receber venda, parceiro e suspensão neste aparelho',
      on: 'Notificações ativas neste aparelho',
      busy: 'Ativando…'
    }[state] || detail || '';
    row.innerHTML =
      '<span class="admin-push-label">' + label + '</span>' +
      (state === 'off' ? '<button type="button" id="btn-admin-push-on" class="admin-push-btn">Ativar</button>' : '') +
      (state === 'on'
        ? '<button type="button" id="btn-admin-push-test" class="admin-push-btn">Testar</button>' +
          '<button type="button" id="btn-admin-push-off" class="admin-push-btn admin-push-btn--ghost">Desativar</button>'
        : '');
    var on = document.getElementById('btn-admin-push-on');
    if (on) on.onclick = function (e) { e.stopPropagation(); subscribe(); };
    var off = document.getElementById('btn-admin-push-off');
    if (off) off.onclick = function (e) { e.stopPropagation(); unsubscribe(); };
    var test = document.getElementById('btn-admin-push-test');
    if (test) test.onclick = function (e) { e.stopPropagation(); sendTest(); };
  }

  async function refresh() {
    if (!config || !config.allowed) return;
    if (!supported()) { renderRow('unsupported'); return; }
    if (Notification.permission === 'denied') { renderRow('denied'); return; }
    try {
      registration = registration || await navigator.serviceWorker.ready;
      var sub = await registration.pushManager.getSubscription();
      renderRow(sub ? 'on' : 'off');
    } catch (e) { renderRow('off'); }
  }

  async function subscribe() {
    if (busy || !config) return;
    busy = true; renderRow('busy');
    try {
      var permission = await Notification.requestPermission();
      if (permission !== 'granted') { renderRow(permission === 'denied' ? 'denied' : 'off'); return; }
      registration = registration || await navigator.serviceWorker.ready;
      var sub = await registration.pushManager.getSubscription();
      if (!sub) {
        sub = await registration.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: b64urlToBytes(config.vapid_public_key)
        });
      }
      var json = sub.toJSON();
      var res = await client().rpc('bdc2027_admin_push_subscribe', {
        p_endpoint: json.endpoint,
        p_p256dh: json.keys && json.keys.p256dh,
        p_auth: json.keys && json.keys.auth,
        p_user_agent: navigator.userAgent
      });
      if (res.error) throw res.error;
      toast('Notificações ativadas neste aparelho.', 'success');
      renderRow('on');
      sendTest();
    } catch (e) {
      console.warn('[AdminPush] ativar falhou', e);
      toast('Não foi possível ativar as notificações neste aparelho.', 'error');
      renderRow('off');
    } finally { busy = false; }
  }

  async function unsubscribe() {
    if (busy) return;
    busy = true;
    try {
      registration = registration || await navigator.serviceWorker.ready;
      var sub = await registration.pushManager.getSubscription();
      if (sub) {
        await client().rpc('bdc2027_admin_push_unsubscribe', { p_endpoint: sub.endpoint });
        await sub.unsubscribe();
      }
      toast('Notificações desativadas neste aparelho.', 'info');
    } catch (e) {
      console.warn('[AdminPush] desativar falhou', e);
    } finally { busy = false; refresh(); }
  }

  async function sendTest() {
    try {
      var res = await client().rpc('bdc2027_admin_push_test');
      if (res.error) throw res.error;
      toast('Notificação de teste enviada.', 'success');
    } catch (e) {
      console.warn('[AdminPush] teste falhou', e);
      toast('Não foi possível enviar o teste.', 'error');
    }
  }

  async function init() {
    handleUrl(location.href);
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.addEventListener('message', function (event) {
        if (event.data && event.data.type === 'admin-push-navigate') handleUrl(event.data.url);
      });
      try {
        registration = await navigator.serviceWorker.register('sw.js', { scope: './' });
      } catch (e) {
        console.warn('[AdminPush] service worker não registrou', e);
        return;
      }
    }
    // Espera login/MFA: a RPC só libera para o proprietário.
    var tries = 0;
    (function waitAuth() {
      var c = client();
      var authed = global.AdminAuth && global.AdminAuth.isAuthenticated && global.AdminAuth.isAuthenticated();
      if (!c || !authed) {
        if (++tries < 120) setTimeout(waitAuth, 1000);
        return;
      }
      c.rpc('bdc2027_admin_push_config').then(function (res) {
        if (res.error || !res.data || !res.data.allowed) return;
        config = res.data;
        var head = document.querySelector('.admin-notifications-head');
        if (head && !document.getElementById('admin-push-row')) {
          var row = document.createElement('div');
          row.id = 'admin-push-row';
          row.className = 'admin-push-row';
          head.insertAdjacentElement('afterend', row);
        }
        refresh();
      }).catch(function () { /* push nunca quebra o painel */ });
    })();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();

  global.AdminPush = { refresh: refresh, subscribe: subscribe, unsubscribe: unsubscribe };
})(typeof window !== 'undefined' ? window : globalThis);
