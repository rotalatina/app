/* Painel admin — Listagem / Lista de Presença por serviço.
   Fonte única: créditos comprados + resgates canônicos; manual é
   correção do admin e entra na mesma linha do Excel. */
(function (global) {
  'use strict';
  var SERVICES = {
    onibus_rj: 'Ônibus RJ', onibus_sp: 'Ônibus SP', flexboat: 'Flexboat',
    hospedagem: 'Hospedagem', aulas: 'Aulas', baile_sexta: 'Baile sexta',
    baile_sabado: 'Baile sábado', refeicao: 'Refeição', escuna: 'Escuna',
    water_bike: 'Water Bike', equipe: 'Equipe'
  };
  /* Sexto campo: dias do roteiro em que o botão aparece.
     Aulas e Water Bike são flexíveis no catálogo: sexta e sábado.
     Dentro do dia não há corte por horário — almoço de sexta
     esquecido pode ser lido depois, ainda na sexta. */
  var READER_SERVICES = [
    ['onibus_rj_ida', 'Ônibus RJ · ida', 'onibus_ida', 'RJ', 'Ônibus RJ', 'sexta'],
    ['onibus_rj_volta', 'Ônibus RJ · volta', 'onibus_volta', 'RJ', 'Ônibus RJ', 'domingo'],
    ['onibus_sp_ida', 'Ônibus SP · ida', 'onibus_ida', 'SP', 'Ônibus SP', 'sexta'],
    ['onibus_sp_volta', 'Ônibus SP · volta', 'onibus_volta', 'SP', 'Ônibus SP', 'domingo'],
    ['flexboat_ida', 'Flexboat · ida', 'flexboat_ida', '', 'Flexboat', 'sexta'],
    ['flexboat_volta', 'Flexboat · volta', 'flexboat_volta', '', 'Flexboat', 'domingo'],
    ['hospedagem_checkin', 'Check-in na pousada', 'hospedagem_checkin', '', '', 'sexta'],
    ['hospedagem_checkout', 'Check-out na pousada', 'hospedagem_checkout', '', '', 'domingo'],
    ['aula', 'Aulas de bachata', 'aula', '', 'Aulas', 'sexta sabado'],
    ['festa_sexta', 'Baile · sexta', 'festa_sexta', '', 'Baile sexta', 'sexta'],
    ['festa_sabado', 'Baile · sábado', 'festa_sabado', '', 'Baile sábado', 'sabado'],
    ['refeicao_sexta_almoco', 'Almoço · sexta', 'refeicao_sexta_almoco', '', 'Refeição', 'sexta'],
    ['refeicao_sexta_jantar', 'Jantar · sexta', 'refeicao_sexta_jantar', '', 'Refeição', 'sexta'],
    ['refeicao_sabado_almoco', 'Almoço · sábado', 'refeicao_sabado_almoco', '', 'Refeição', 'sabado'],
    ['refeicao_sabado_jantar', 'Jantar · sábado', 'refeicao_sabado_jantar', '', 'Refeição', 'sabado'],
    ['refeicao_domingo_almoco', 'Almoço na escuna · domingo', 'refeicao_domingo_almoco', '', 'Escuna', 'domingo'],
    ['escuna', 'Passeio de escuna · domingo', 'escuna', '', 'Escuna', 'domingo'],
    ['agua', 'Water Bike ou caiaque', 'agua', '', 'Water Bike', 'sexta sabado']
  ];
  var READER_EVENT_DAYS = {
    '2027-05-14': ['sexta', 'Sexta · 14/05/2027'],
    '2027-05-15': ['sabado', 'Sábado · 15/05/2027'],
    '2027-05-16': ['domingo', 'Domingo · 16/05/2027']
  };
  var READER_BY_LIST = {
    onibus_rj: 'onibus_rj_ida', onibus_sp: 'onibus_sp_ida', flexboat: 'flexboat_ida',
    hospedagem: 'hospedagem_checkin', aulas: 'aula', baile_sexta: 'festa_sexta',
    baile_sabado: 'festa_sabado', refeicao: 'refeicao_sexta_almoco',
    escuna: 'escuna', water_bike: 'agua', equipe: 'aula'
  };
  var state = {
    service: 'onibus_rj', rows: [], counts: {}, withoutBoarding: 0,
    loading: false, editingId: null, readerPreview: null,
    readerStream: null, readerTimer: null, readerQueue: [], readerSeen: {},
    readerProcessing: false, readerPaused: false, readerOk: 0, readerErrors: 0,
    voidTarget: null, links: []
  };
  function $(id) { return document.getElementById(id); }
  function esc(v) {
    return String(v == null ? '' : v).replace(/&/g, '&amp;').replace(/</g, '&lt;')
      .replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }
  function client() {
    if (!global.AdminAuth || typeof global.AdminAuth.getClient !== 'function') return null;
    try { return global.AdminAuth.getClient(); } catch (e) { return null; }
  }
  async function rpc(name, params) {
    var c = client();
    if (!c) throw new Error('Sessão indisponível. Entre novamente.');
    var res = await c.rpc(name, params || {});
    if (res && res.error) throw res.error;
    return res ? res.data : null;
  }
  function feedback(msg, isError) {
    var el = $('listing-feedback');
    if (!el) return;
    el.hidden = !msg;
    el.textContent = msg || '';
    el.classList.toggle('customer-feedback--error', !!isError);
    el.classList.toggle('customer-feedback--ok', !isError);
  }
  function formatWhen(value) {
    if (!value) return '';
    var d = new Date(value);
    if (isNaN(d.getTime())) return '';
    return d.toLocaleString('pt-BR', {
      day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit'
    });
  }
  function docLabel(row) {
    if (!row.document_number) return '—';
    var type = row.document_type === 'passaporte' ? 'Passaporte' : 'CPF';
    var num = String(row.document_number);
    if (type === 'CPF') {
      var d = num.replace(/\D/g, '');
      if (d.length === 11) num = d.replace(/(\d{3})(\d{3})(\d{3})(\d{2})/, '$1.$2.$3-$4');
    }
    return type + ' ' + num;
  }
  function presenceLabel(row) {
    return (row.presence || []).map(function (p) {
      return p.label + ': ' + (p.status === 'usado'
        ? 'presente' + (p.used_where ? ' em ' + p.used_where : '') +
          (p.used_at ? ' ' + formatWhen(p.used_at) : '')
        : 'falta');
    }).join('; ');
  }
  function filteredRows() {
    var q = (($('listing-search') || {}).value || '').trim().toLowerCase();
    if (!q) return state.rows;
    return state.rows.filter(function (r) {
      return [r.full_name, r.document_number, r.detail, presenceLabel(r)]
        .join(' ').toLowerCase().indexOf(q) !== -1;
    });
  }
  function renderCounts() {
    document.querySelectorAll('.listing-subtab-btn').forEach(function (b) {
      var key = b.dataset.listingService;
      var count = state.counts[key];
      b.innerHTML = esc(SERVICES[key]) + (count == null ? '' :
        '<span class="listing-subtab-count" aria-hidden="true">' + esc(count) + '</span>');
      b.setAttribute('aria-label', SERVICES[key] + (count == null ? '' : ', ' + count + ' pessoas'));
    });
  }
  async function loadCounts() {
    try {
      var data = await rpc('bdc2027_admin_listing_counts');
      if (data && typeof data === 'object') state.counts = data;
    } catch (e) { /* lista aberta mantém o total dela */ }
    renderCounts();
  }
  function presenceHtml(row) {
    if (row.origin === 'equipe') return esc(row.detail || '—');
    var items = row.presence || [];
    if (!items.length) return esc(row.detail || '—');
    return items.map(function (p) {
      var used = p.status === 'usado';
      var meta = used
        ? [p.used_where, formatWhen(p.used_at)].filter(Boolean).join(' · ')
        : 'Falta';
      var voidBtn = used && p.can_void
        ? '<button type="button" class="listing-void-btn" data-listing-void="' +
          esc(row.id) + '" data-listing-void-service="' + esc(p.service_code) +
          '" data-listing-void-label="' + esc(p.label) + '">Desmarcar</button>'
        : '';
      return '<div class="listing-presence-line' + (used ? ' is-used' : '') + '">' +
        '<span class="listing-presence-dot" aria-hidden="true"></span>' +
        '<span class="listing-presence-main"><span class="listing-presence-label">' +
          esc(p.label) + '</span>' +
          '<span class="listing-presence-meta">' + esc(meta) + '</span></span>' +
        voidBtn + '</div>';
    }).join('');
  }
  function render() {
    var isTeam = state.service === 'equipe';
    $('listing-add').hidden = isTeam;
    $('listing-excel').hidden = isTeam;
    var rows = filteredRows();
    var present = state.rows.reduce(function (sum, r) {
      return sum + Number(r.present_count || 0);
    }, 0);
    var totalCredits = state.rows.reduce(function (sum, r) {
      return sum + Number(r.total_credits || 0);
    }, 0);
    var noDoc = state.rows.filter(function (r) {
      return r.origin !== 'equipe' && !r.document_number;
    }).length;
    state.counts[state.service] = state.rows.length; renderCounts();
    $('listing-metric-total').textContent = state.rows.length;
    $('listing-metric-present').textContent = present;
    $('listing-metric-missing').textContent = Math.max(0, totalCredits - present);
    $('listing-metric-nodoc').textContent = noDoc;
    var warn = $('listing-boarding-warning');
    if (state.withoutBoarding > 0) {
      warn.hidden = false;
      warn.textContent = state.withoutBoarding + ' sem embarque SP/RJ.';
    } else warn.hidden = true;
    var tbody = $('listing-tbody');
    if (state.loading) {
      tbody.innerHTML = '<tr><td colspan="5" class="listing-empty">Carregando…</td></tr>';
      return;
    }
    if (!rows.length) {
      tbody.innerHTML = '<tr><td colspan="5" class="listing-empty">Ninguém nesta lista.</td></tr>';
      return;
    }
    tbody.innerHTML = rows.map(function (r) {
      var actions = '';
      if (r.origin === 'manual') {
        var presentNow = Number(r.present_count || 0) > 0;
        actions =
          '<button type="button" class="btn btn--secondary btn--sm" data-listing-present="' +
            esc(r.id) + '" data-listing-present-value="' + (presentNow ? '0' : '1') + '">' +
            (presentNow ? 'Desmarcar' : 'Presente') + '</button>' +
          '<button type="button" class="btn btn--secondary btn--sm" data-listing-edit="' + esc(r.id) + '">Editar</button>' +
          '<button type="button" class="btn btn--secondary btn--sm" data-listing-delete="' + esc(r.id) + '">Excluir</button>';
      } else if (r.origin === 'automatico') {
        actions = '<button type="button" class="btn btn--secondary btn--sm" data-listing-validate="' +
          esc(r.id) + '">Validar</button>';
      } else {
        actions = '<span class="listing-origin-note">Listagem</span>';
      }
      var originLabel = r.origin === 'manual' ? 'Manual'
        : r.origin === 'equipe' ? 'Equipe' : 'Automático';
      return '<tr><td class="listing-name">' + esc(r.full_name) + '</td>' +
        '<td>' + esc(docLabel(r)) + '</td>' +
        '<td class="listing-presence">' + presenceHtml(r) + '</td>' +
        '<td><span class="listing-origin listing-origin--' + esc(r.origin) + '"><i aria-hidden="true"></i>' +
          originLabel + '</span></td>' +
        '<td class="listing-actions">' + actions + '</td></tr>';
    }).join('');
  }
  async function load() {
    state.loading = true; render();
    try {
      var data = await rpc('bdc2027_admin_listing', { p_service_key: state.service });
      state.rows = (data && data.rows) || [];
      state.withoutBoarding = (data && data.without_boarding) || 0;
      feedback('');
    } catch (e) {
      state.rows = []; state.withoutBoarding = 0;
      feedback((e && e.message) || 'Não foi possível carregar a lista.', true);
    } finally {
      state.loading = false; render();
    }
  }
  function setService(service) {
    state.service = service;
    document.querySelectorAll('.listing-subtab-btn').forEach(function (b) {
      var active = b.dataset.listingService === service;
      b.classList.toggle('active', active);
      b.setAttribute('aria-selected', active ? 'true' : 'false');
    });
    var activeBtn = document.querySelector('.listing-subtab-btn.active');
    if (activeBtn && activeBtn.parentElement) {
      var bar = activeBtn.parentElement;
      var btnRect = activeBtn.getBoundingClientRect();
      var barRect = bar.getBoundingClientRect();
      if (btnRect.left < barRect.left + 16) {
        bar.scrollTo({ left: Math.max(0, bar.scrollLeft + btnRect.left - barRect.left - 16), behavior: 'auto' });
      } else if (btnRect.right > barRect.right - 16) {
        bar.scrollTo({ left: bar.scrollLeft + btnRect.right - barRect.right + 16, behavior: 'auto' });
      }
    }
    load();
  }
  function openModal(row) {
    state.editingId = row ? row.id : null;
    $('listing-modal-title').textContent = row ? 'Editar pessoa' : 'Adicionar pessoa';
    $('listing-manual-name').value = row ? row.full_name : '';
    $('listing-manual-doc').value = row && row.document_number ? row.document_number : '';
    $('listing-manual-detail').value = row && row.detail ? row.detail : '';
    var type = row && row.document_type === 'passaporte' ? 'passaporte' : 'cpf';
    document.querySelectorAll('input[name="listing-doc-type"]').forEach(function (r) { r.checked = r.value === type; });
    $('listing-modal').hidden = false;
    document.body.style.overflow = 'hidden';
    $('listing-manual-name').focus();
  }
  function closeModal() {
    $('listing-modal').hidden = true;
    document.body.style.overflow = '';
    state.editingId = null;
  }
  async function saveManual(event) {
    event.preventDefault();
    var type = (document.querySelector('input[name="listing-doc-type"]:checked') || {}).value || 'cpf';
    var btn = $('listing-manual-save');
    btn.disabled = true;
    try {
      await rpc('bdc2027_admin_listing_manual_save', {
        p_id: state.editingId, p_service_key: state.service,
        p_full_name: $('listing-manual-name').value,
        p_document_type: type,
        p_document_number: $('listing-manual-doc').value,
        p_detail: $('listing-manual-detail').value
      });
      closeModal();
      await load(); loadCounts();
    } catch (e) {
      feedback((e && e.message) || 'Não foi possível salvar.', true);
    } finally { btn.disabled = false; }
  }
  async function deleteManual(id) {
    var row = state.rows.filter(function (r) { return String(r.id) === String(id); })[0];
    var ok = global.AdminNav && global.AdminNav.confirmAction
      ? await global.AdminNav.confirmAction({
          title: 'Tem certeza?',
          description: 'Excluir ' + (row ? row.full_name : 'esta pessoa') + ' da lista manual de ' + SERVICES[state.service] + '?',
          confirmLabel: 'Sim, excluir'
        })
      : false;
    if (!ok) return;
    try {
      await rpc('bdc2027_admin_listing_manual_delete', { p_id: id });
      await load(); loadCounts();
    } catch (e) {
      feedback((e && e.message) || 'Não foi possível excluir.', true);
    }
  }
  async function toggleManualPresence(id, present) {
    try {
      await rpc('bdc2027_admin_listing_manual_presence', {
        p_id: id, p_present: !!present
      });
      await load();
    } catch (e) {
      feedback((e && e.message) || 'Não foi possível marcar presença.', true);
    }
  }
  async function exportExcel() {
    try {
      if (!global.AdminOwnerExport) throw new Error('Exportação indisponível.');
      await global.AdminOwnerExport.require();
    } catch (e) { feedback((e && e.message) || 'Somente o proprietário pode exportar Excel.', true); return; }
    var rows = filteredRows();
    if (!global.BC_XLSX_LITE) { feedback('Excel indisponível nesta tela.', true); return; }
    var columns = [
      { key: 'full_name', label: 'Nome completo' },
      { key: 'document', label: 'CPF ou passaporte' },
      { key: 'detail', label: 'Detalhe' },
      { key: 'presence', label: 'Presença' },
      { key: 'origin_label', label: 'Origem' }
    ];
    var data = rows.map(function (r) {
      return {
        full_name: r.full_name,
        document: r.document_number ? docLabel(r) : '',
        detail: r.detail || '',
        presence: presenceLabel(r),
        origin_label: r.origin === 'manual' ? 'Manual' : 'Automático'
      };
    });
    var file = 'listagem-' + state.service.replace(/_/g, '-') + '-bachatas-do-caribe-2027.xlsx';
    global.BC_XLSX_LITE.downloadXlsx(file, SERVICES[state.service], columns, data);
  }

  /* Leitor QR Code — aba exclusiva, primeiro item do menu. */
  function readerDateKey() {
    var simulated = global.__BDC_READER_DATE__;
    if (!simulated) {
      try {
        simulated = new URLSearchParams(global.location.search).get('reader_date');
      } catch (e) { simulated = null; }
    }
    if (/^\d{4}-\d{2}-\d{2}$/.test(simulated || '')) return simulated;
    try {
      return new Intl.DateTimeFormat('en-CA', {
        timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit', day: '2-digit'
      }).format(new Date());
    } catch (e) {
      var d = new Date();
      return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') +
        '-' + String(d.getDate()).padStart(2, '0');
    }
  }
  function readerDayInfo() {
    var info = READER_EVENT_DAYS[readerDateKey()];
    return info
      ? { key: info[0], label: info[1], eventDay: true }
      : { key: '', label: 'Fora do evento · todos os serviços', eventDay: false };
  }
  function visibleReaderServices() {
    var day = readerDayInfo();
    if (!day.eventDay) return READER_SERVICES.slice();
    return READER_SERVICES.filter(function (s) {
      return (' ' + s[5] + ' ').indexOf(' ' + day.key + ' ') !== -1;
    });
  }
  function readerService() {
    var checked = document.querySelector('input[name="listing-reader-service"]:checked');
    if (!checked) return null;
    return visibleReaderServices().filter(function (s) {
      return s[0] === checked.value;
    })[0] || null;
  }
  function readerFeedback(msg, isError) {
    var el = $('listing-reader-feedback');
    el.hidden = !msg;
    el.textContent = msg || '';
    el.classList.toggle('customer-feedback--error', !!isError);
    el.classList.toggle('customer-feedback--ok', !isError);
  }
  function normalizeReaderCode(value) {
    var raw = String(value || '').trim().toUpperCase();
    var match = raw.match(/\bBDC-\d{6}\b/);
    return match ? match[0] : raw;
  }
  function renderReaderLive(title, detail, kind) {
    var box = $('listing-reader-live');
    if (!box) return;
    if (title) $('listing-reader-live-title').textContent = title;
    if (detail) $('listing-reader-live-detail').textContent = detail;
    $('listing-reader-live-count').textContent =
      state.readerOk + ' registrado' + (state.readerOk === 1 ? '' : 's') + ' · ' +
      state.readerErrors + ' recusado' + (state.readerErrors === 1 ? '' : 's') + ' · ' +
      state.readerQueue.length + ' na fila';
    box.classList.toggle('reader-live--ok', kind === 'ok');
    box.classList.toggle('reader-live--error', kind === 'error');
    box.classList.toggle('reader-live--paused', !!state.readerPaused);
    var pause = $('listing-reader-pause-btn');
    if (pause) pause.textContent = state.readerPaused ? 'Continuar' : 'Pausar';
  }
  function readerSignal(ok) {
    try { if (navigator.vibrate) navigator.vibrate(ok ? 45 : [70, 45, 70]); } catch (e) {}
  }
  async function processReaderQueue() {
    if (state.readerProcessing || state.readerPaused || !state.readerStream) return;
    var item = state.readerQueue.shift();
    if (!item) { renderReaderLive(); return; }
    state.readerProcessing = true;
    renderReaderLive('Registrando…', item.code + ' · ' + item.service[1]);
    try {
      var preview = await rpc('bdc2027_team_preview_voucher', {
        p_credential_code: item.code, p_service_code: item.service[2],
        p_device: 'admin-web-continuous', p_expected_boarding: item.service[3] || null
      });
      if (!preview || !preview.ok) throw new Error((preview && preview.message) || 'Voucher recusado.');
      var data = await rpc('bdc2027_team_confirm_voucher', {
        p_credential_code: item.code, p_service_code: item.service[2],
        p_device: 'admin-web-continuous', p_expected_boarding: item.service[3] || null,
        p_place_label: item.service[4] || null
      });
      if (!data || !data.ok) throw new Error((data && data.message) || 'Confirmação recusada.');
      state.readerOk += 1;
      readerSignal(true);
      var okMsg = 'Registrado: ' + (data.participant_name || preview.participant_name || item.code) +
        ' · ' + (data.service_label || preview.service_label || item.service[1]);
      readerFeedback(okMsg);
      renderReaderLive('✓ ' + okMsg, 'Câmera aberta · próximo QR Code.', 'ok');
      load(); loadCounts();
    } catch (e) {
      state.readerErrors += 1;
      readerSignal(false);
      var errMsg = (e && e.message) || 'Voucher recusado.';
      readerFeedback(item.code + ' · ' + errMsg, true);
      renderReaderLive('✕ ' + errMsg, item.code + ' · câmera aberta · próximo QR Code.', 'error');
    } finally {
      state.readerProcessing = false;
      renderReaderLive();
      processReaderQueue();
    }
  }
  function enqueueReaderCode(rawValue) {
    if (state.readerPaused || !state.readerStream) return false;
    var svc = readerService();
    if (!svc) { requireReaderService(); return false; }
    var code = normalizeReaderCode(rawValue);
    if (!code) return false;
    var key = svc[0] + '|' + code;
    var now = Date.now();
    /* O mesmo QR parado na frente da câmera não entra dezenas de
       vezes: 6s de respiro por código+serviço. A trava definitiva
       contra dupla baixa continua no servidor. */
    if (state.readerSeen[key] && now - state.readerSeen[key] < 6000) return false;
    if (state.readerQueue.some(function (item) { return item.key === key; })) return false;
    state.readerSeen[key] = now;
    state.readerQueue.push({ key: key, code: code, service: svc });
    $('listing-reader-code').value = code;
    renderReaderLive('Na fila: ' + code, svc[1] + ' · câmera continua aberta.');
    processReaderQueue();
    return true;
  }
  function toggleReaderPause() {
    if (!state.readerStream) return;
    state.readerPaused = !state.readerPaused;
    renderReaderLive(state.readerPaused ? 'Leitura pausada' : 'Câmera aberta · lendo um por um',
      state.readerPaused ? 'Toque em Continuar para voltar a ler.' : 'Aponte para o próximo QR Code.');
    if (!state.readerPaused) processReaderQueue();
  }
  function renderReaderServices(selectedKey) {
    var day = readerDayInfo();
    var services = visibleReaderServices();
    var selected = services.some(function (s) { return s[0] === selectedKey; })
      ? selectedKey : '';
    $('listing-reader-day').textContent = day.label;
    $('listing-reader-services-label').textContent =
      day.eventDay ? 'Serviço de hoje' : 'Serviço';
    $('listing-reader-services').innerHTML = services.map(function (s) {
      return '<label class="listing-reader-service">' +
        '<input type="radio" name="listing-reader-service" value="' + esc(s[0]) + '"' +
          (s[0] === selected ? ' checked' : '') + '>' +
        '<span>' + esc(s[1]) + '</span></label>';
    }).join('');
  }
  function clearReaderResult() {
    state.readerPreview = null;
    $('listing-reader-preview').hidden = true;
    $('listing-reader-preview').innerHTML = '';
    $('listing-reader-confirm').hidden = true;
    $('listing-reader-check').hidden = false;
  }
  function resetReader() {
    stopReaderCamera();
    clearReaderResult();
    renderReaderServices('');
    $('listing-reader-code').value = '';
    readerFeedback('');
  }
  function openReader(serviceKey) {
    stopReaderCamera();
    clearReaderResult();
    renderReaderServices(serviceKey || '');
    $('listing-reader-code').value = '';
    readerFeedback('');
    var nav = document.querySelector('.nav-tab[data-tab="tab-reader"]');
    if (nav && !nav.classList.contains('active')) {
      state.suppressReaderReset = true;
      nav.click();
      state.suppressReaderReset = false;
    }
  }
  function closeReaderWarning() {
    $('listing-reader-warning').hidden = true;
  }
  function requireReaderService() {
    if (readerService()) return true;
    $('listing-reader-warning').hidden = false;
    var btn = document.querySelector('[data-reader-warning-close].btn');
    if (btn) btn.focus();
    return false;
  }
  function stopReaderCamera() {
    if (state.readerTimer) { clearInterval(state.readerTimer); state.readerTimer = null; }
    if (state.readerStream) {
      state.readerStream.getTracks().forEach(function (t) { t.stop(); });
      state.readerStream = null;
    }
    state.readerQueue = [];
    state.readerPaused = false;
    var video = $('listing-reader-video');
    if (video) video.srcObject = null;
    $('listing-reader-camera').hidden = true;
    var btn = $('listing-reader-camera-btn'); if (btn) { btn.disabled = false; btn.textContent = 'Fechar câmera'; }
    var action = document.querySelector('.reader-qr-action');
    if (action) action.textContent = 'Toque para ler';
  }
  function closeReader() {
    stopReaderCamera();
    clearReaderResult();
    $('listing-reader-code').value = '';
    readerFeedback('');
  }
  async function checkReader() {
    if (!requireReaderService()) return;
    var svc = readerService();
    var code = $('listing-reader-code').value.trim().toUpperCase();
    if (!code) {
      readerFeedback('Informe ou escaneie o código do voucher.', true);
      $('listing-reader-code').focus();
      return;
    }
    var btn = $('listing-reader-check');
    btn.disabled = true;
    readerFeedback('Conferindo…');
    try {
      var data = await rpc('bdc2027_team_preview_voucher', {
        p_credential_code: code, p_service_code: svc[2],
        p_device: 'admin-web', p_expected_boarding: svc[3] || null
      });
      if (data && data.ok) {
        state.readerPreview = { code: code, service: svc, data: data };
        readerFeedback('');
        var preview = $('listing-reader-preview');
        preview.hidden = false;
        preview.innerHTML =
          '<span class="listing-reader-preview-name">' + esc(data.participant_name || '') + '</span>' +
          '<span class="listing-reader-preview-service">' + esc(data.service_label || svc[1]) + '</span>';
        $('listing-reader-check').hidden = true;
        $('listing-reader-confirm').hidden = false;
        $('listing-reader-confirm').focus();
      } else {
        state.readerPreview = null;
        $('listing-reader-preview').hidden = true;
        readerFeedback((data && data.message) || 'Voucher recusado.', true);
      }
    } catch (e) {
      readerFeedback((e && e.message) || 'Não foi possível conferir.', true);
    } finally { btn.disabled = false; }
  }
  async function confirmReader() {
    if (!state.readerPreview) return;
    var preview = state.readerPreview;
    var btn = $('listing-reader-confirm');
    btn.disabled = true;
    try {
      var data = await rpc('bdc2027_team_confirm_voucher', {
        p_credential_code: preview.code, p_service_code: preview.service[2],
        p_device: 'admin-web', p_expected_boarding: preview.service[3] || null,
        p_place_label: preview.service[4] || null
      });
      if (data && data.ok) {
        clearReaderResult();
        $('listing-reader-code').value = '';
        readerFeedback('Presença confirmada: ' + (data.participant_name || '') + ' · ' +
          (data.service_label || preview.service[1]) + '.');
        load(); loadCounts();
      } else {
        readerFeedback((data && data.message) || 'Confirmação recusada.', true);
      }
    } catch (e) {
      readerFeedback((e && e.message) || 'Não foi possível confirmar.', true);
    } finally { btn.disabled = false; }
  }
  async function toggleReaderCamera() {
    var btn = $('listing-reader-camera-btn');
    if (state.readerStream) { stopReaderCamera(); return; }
    if (!requireReaderService()) return;
    if (!window.isSecureContext || !navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      readerFeedback('Câmera só abre em endereço seguro (https). Digite o código.', true);
      return;
    }
    btn.disabled = true;
    var action = document.querySelector('.reader-qr-action');
    if (action) action.textContent = 'Abrindo câmera…';
    readerFeedback('');
    try {
      var attempts = [
        { video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 960 } }, audio: false },
        { video: { facingMode: 'environment' }, audio: false },
        { video: true, audio: false }
      ];
      var lastError = null;
      for (var i = 0; i < attempts.length && !state.readerStream; i++) {
        try { state.readerStream = await navigator.mediaDevices.getUserMedia(attempts[i]); }
        catch (e) {
          lastError = e;
          if (e && (e.name === 'NotAllowedError' || e.name === 'SecurityError')) break;
        }
      }
      if (!state.readerStream) throw lastError || new Error('camera');
      var video = $('listing-reader-video');
      video.muted = true;
      video.setAttribute('playsinline', '');
      video.srcObject = state.readerStream;
      $('listing-reader-camera').hidden = false;
      btn.textContent = 'Fechar câmera';
      if (action) action.textContent = 'Câmera aberta · lendo um por um';
      renderReaderLive('Câmera aberta · lendo um por um', 'Aponte para o próximo QR Code.');
      await video.play();
      $('listing-reader-camera').scrollIntoView({ block: 'center', behavior: 'smooth' });
      state.readerStream.getVideoTracks().forEach(function (track) {
        track.addEventListener('ended', function () {
          if (state.readerStream) {
            stopReaderCamera();
            readerFeedback('Câmera fechou. Toque em Câmera para abrir de novo.', true);
          }
        });
      });
      var detector = null;
      if ('BarcodeDetector' in global) {
        try { detector = new global.BarcodeDetector({ formats: ['qr_code'] }); }
        catch (e) { detector = null; }
      }
      var canvas = document.createElement('canvas');
      var scanning = false;
      state.readerTimer = setInterval(async function () {
        if (scanning || !video.videoWidth) return;
        scanning = true;
        var value = '';
        try {
          if (detector) {
            var codes = await detector.detect(video);
            if (codes && codes.length) value = codes[0].rawValue || '';
          }
          if (!value && typeof global.jsQR === 'function') {
            var scale = Math.min(1, 960 / video.videoWidth);
            canvas.width = Math.round(video.videoWidth * scale);
            canvas.height = Math.round(video.videoHeight * scale);
            var ctx = canvas.getContext('2d', { willReadFrequently: true });
            ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
            var img = ctx.getImageData(0, 0, canvas.width, canvas.height);
            var found = global.jsQR(img.data, img.width, img.height);
            if (found) value = found.data || '';
          }
        } catch (e) { /* próximo quadro */ }
        scanning = false;
        if (value) enqueueReaderCode(value);
      }, 220);
    } catch (e) {
      stopReaderCamera();
      var name = e && e.name;
      readerFeedback(
        name === 'NotAllowedError' || name === 'SecurityError'
          ? 'Permissão da câmera negada. Libere a câmera no navegador ou digite o código.'
          : name === 'NotFoundError' || name === 'OverconstrainedError'
            ? 'Nenhuma câmera encontrada. Digite o código.'
            : name === 'NotReadableError'
              ? 'Câmera ocupada por outro aplicativo. Feche-o ou digite o código.'
              : 'Câmera indisponível. Digite o código.', true);
    } finally { btn.disabled = false; }
  }

  /* Vínculos estabelecimento x serviço */
  function linksFeedback(msg, isError) {
    var el = $('listing-links-feedback');
    el.hidden = !msg;
    el.textContent = msg || '';
    el.classList.toggle('customer-feedback--error', !!isError);
    el.classList.toggle('customer-feedback--ok', !isError);
  }
  async function openLinks() {
    $('listing-links-modal').hidden = false;
    document.body.style.overflow = 'hidden';
    $('listing-links-list').innerHTML = '<p class="listing-links-empty">Carregando…</p>';
    linksFeedback('');
    try {
      var data = await rpc('bdc2027_admin_establishment_services');
      state.links = (data && data.establishments) || [];
      var canEdit = !!(data && data.can_edit);
      if (!state.links.length) {
        $('listing-links-list').innerHTML = '<p class="listing-links-empty">Nenhum estabelecimento.</p>';
        return;
      }
      $('listing-links-list').innerHTML = state.links.map(function (est) {
        var services = (est.services || []).map(function (s) {
          return '<label class="listing-link-service">' +
            '<input type="checkbox" value="' + esc(s.service_code) + '"' +
              (s.active ? ' checked' : '') + (canEdit ? '' : ' disabled') + '>' +
            '<span>' + esc(s.label) + '</span></label>';
        }).join('');
        return '<section class="listing-link-est" data-link-est="' + esc(est.id) + '">' +
          '<header><strong>' + esc(est.name || 'Estabelecimento') + '</strong>' +
          '<span>' + esc(est.establishment_type || '') + '</span></header>' +
          '<div class="listing-link-services">' + services + '</div>' +
          (canEdit
            ? '<button type="button" class="btn btn--secondary btn--sm" data-link-save="' +
              esc(est.id) + '">Salvar vínculos</button>'
            : '') +
          '</section>';
      }).join('');
    } catch (e) {
      linksFeedback((e && e.message) || 'Não foi possível carregar os vínculos.', true);
    }
  }
  function closeLinks() {
    $('listing-links-modal').hidden = true;
    document.body.style.overflow = '';
  }
  async function saveLinks(estId, btn) {
    var box = document.querySelector('[data-link-est="' + estId + '"]');
    if (!box) return;
    var codes = Array.prototype.map.call(
      box.querySelectorAll('input[type="checkbox"]:checked'),
      function (input) { return input.value; });
    btn.disabled = true;
    try {
      await rpc('bdc2027_admin_establishment_services_save', {
        p_establishment_id: estId, p_service_codes: codes
      });
      linksFeedback('Vínculos salvos.');
    } catch (e) {
      linksFeedback((e && e.message) || 'Não foi possível salvar os vínculos.', true);
    } finally { btn.disabled = false; }
  }

  /* Desmarcar presença */
  function openVoid(participantId, serviceCode, label, name) {
    state.voidTarget = { participantId: participantId, serviceCode: serviceCode };
    $('listing-void-who').textContent = name + ' · ' + label;
    $('listing-void-reason').value = '';
    $('listing-void-feedback').hidden = true;
    $('listing-void-modal').hidden = false;
    document.body.style.overflow = 'hidden';
    $('listing-void-reason').focus();
  }
  function closeVoid() {
    $('listing-void-modal').hidden = true;
    document.body.style.overflow = '';
    state.voidTarget = null;
  }
  async function saveVoid(event) {
    event.preventDefault();
    if (!state.voidTarget) return;
    var btn = $('listing-void-save');
    btn.disabled = true;
    try {
      var data = await rpc('bdc2027_presence_void_redemption', {
        p_participant_id: state.voidTarget.participantId,
        p_service_code: state.voidTarget.serviceCode,
        p_reason: $('listing-void-reason').value
      });
      if (data && data.ok) {
        closeVoid();
        await load(); loadCounts();
      } else {
        var el = $('listing-void-feedback');
        el.hidden = false;
        el.textContent = (data && data.error_message) || 'Não foi possível desmarcar.';
        el.classList.add('customer-feedback--error');
      }
    } catch (e) {
      var el2 = $('listing-void-feedback');
      el2.hidden = false;
      el2.textContent = (e && e.message) || 'Não foi possível desmarcar.';
      el2.classList.add('customer-feedback--error');
    } finally { btn.disabled = false; }
  }

  function init() {
    if (!$('tab-listing') || !$('tab-reader')) return;
    document.querySelectorAll('.listing-subtab-btn').forEach(function (b, i, all) {
      b.addEventListener('click', function () { setService(b.dataset.listingService); });
      b.addEventListener('keydown', function (e) {
        if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
        e.preventDefault();
        var next = all[(i + (e.key === 'ArrowRight' ? 1 : -1) + all.length) % all.length];
        next.focus(); setService(next.dataset.listingService);
      });
    });
    $('listing-search').addEventListener('input', render);
    $('listing-refresh').addEventListener('click', load);
    $('listing-add').addEventListener('click', function () { openModal(null); });
    $('listing-excel').addEventListener('click', exportExcel);
    $('listing-reader-qr').addEventListener('click', toggleReaderCamera);
    $('listing-links').addEventListener('click', openLinks);
    $('listing-reader-cancel').addEventListener('click', closeReader);
    $('listing-reader-check').addEventListener('click', checkReader);
    $('listing-reader-confirm').addEventListener('click', confirmReader);
    $('listing-reader-camera-btn').addEventListener('click', toggleReaderCamera);
    $('listing-reader-pause-btn').addEventListener('click', toggleReaderPause);
    $('listing-reader-code').addEventListener('keydown', function (e) {
      if (e.key === 'Enter') { e.preventDefault(); checkReader(); }
    });
    $('listing-reader-services').addEventListener('change', function () {
      state.readerPreview = null;
      $('listing-reader-preview').hidden = true;
      $('listing-reader-confirm').hidden = true;
      $('listing-reader-check').hidden = false;
      var svc = readerService();
      if (state.readerStream && svc) {
        readerFeedback('Serviço: ' + svc[1] + ' · câmera continua aberta.');
        renderReaderLive('Câmera aberta · ' + svc[1], 'Próximos QR Codes vão para este serviço.');
      } else readerFeedback('');
    });
    $('listing-links-cancel').addEventListener('click', closeLinks);
    $('listing-links-list').addEventListener('click', function (e) {
      var btn = e.target.closest('[data-link-save]');
      if (btn) saveLinks(btn.dataset.linkSave, btn);
    });
    $('listing-void-cancel').addEventListener('click', closeVoid);
    $('listing-void-form').addEventListener('submit', saveVoid);
    $('listing-manual-form').addEventListener('submit', saveManual);
    $('listing-manual-cancel').addEventListener('click', closeModal);
    [$('listing-modal'), $('listing-links-modal'), $('listing-void-modal')]
      .forEach(function (modal) {
        modal.addEventListener('click', function (e) {
          if (e.target !== this) return;
          if (this.id === 'listing-links-modal') closeLinks();
          else if (this.id === 'listing-void-modal') closeVoid();
          else closeModal();
        });
      });
    document.addEventListener('keydown', function (e) {
      if (e.key !== 'Escape') return;
      if (!$('listing-reader-warning').hidden) closeReaderWarning();
      else if (!$('listing-links-modal').hidden) closeLinks();
      else if (!$('listing-void-modal').hidden) closeVoid();
      else if (!$('listing-modal').hidden) closeModal();
    });
    $('listing-tbody').addEventListener('click', function (e) {
      var edit = e.target.closest('[data-listing-edit]');
      var del = e.target.closest('[data-listing-delete]');
      var present = e.target.closest('[data-listing-present]');
      var validate = e.target.closest('[data-listing-validate]');
      var voidBtn = e.target.closest('[data-listing-void]');
      if (edit) {
        var row = state.rows.filter(function (r) { return String(r.id) === edit.dataset.listingEdit; })[0];
        if (row) openModal(row);
      }
      if (del) deleteManual(del.dataset.listingDelete);
      if (present) {
        toggleManualPresence(present.dataset.listingPresent,
          present.dataset.listingPresentValue === '1');
      }
      if (validate) {
        var vrow = state.rows.filter(function (r) {
          return String(r.id) === validate.dataset.listingValidate;
        })[0];
        var firstAvailable = vrow && (vrow.presence || []).filter(function (p) {
          return p.status !== 'usado';
        })[0];
        var readerKey = READER_BY_LIST[state.service];
        if (firstAvailable) {
          var match = READER_SERVICES.filter(function (s) {
            return s[2] === firstAvailable.service_code &&
              (!s[3] || state.service === 'onibus_' + s[3].toLowerCase());
          })[0];
          if (match) readerKey = match[0];
        }
        openReader(readerKey);
      }
      if (voidBtn) {
        var prow = state.rows.filter(function (r) {
          return String(r.id) === voidBtn.dataset.listingVoid;
        })[0];
        openVoid(voidBtn.dataset.listingVoid, voidBtn.dataset.listingVoidService,
          voidBtn.dataset.listingVoidLabel, prow ? prow.full_name : '');
      }
    });
    document.querySelectorAll('[data-reader-warning-close]').forEach(function (b) {
      b.addEventListener('click', closeReaderWarning);
    });
    $('listing-reader-warning').addEventListener('click', function (e) {
      if (e.target === this) closeReaderWarning();
    });
    var readerNav = document.querySelector('.nav-tab[data-tab="tab-reader"]');
    if (readerNav) readerNav.addEventListener('click', function () {
      if (!state.suppressReaderReset) resetReader();
    });
    document.querySelectorAll('.nav-tab[data-tab]').forEach(function (b) {
      if (b.dataset.tab === 'tab-reader') return;
      b.addEventListener('click', function () { stopReaderCamera(); });
    });
    var nav = document.querySelector('.nav-tab[data-tab="tab-listing"]');
    if (nav) nav.addEventListener('click', function () { load(); loadCounts(); });
    resetReader();
    loadCounts();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
  global.AdminListing = {
    load: load, loadCounts: loadCounts, setService: setService,
    openReader: openReader, openLinks: openLinks, resetReader: resetReader,
    _readerDayInfo: readerDayInfo, _visibleReaderServices: visibleReaderServices,
    _state: state, _exportExcel: exportExcel, _presenceLabel: presenceLabel
  };
})(window);
