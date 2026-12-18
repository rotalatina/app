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
    readerStream: null, readerTimer: null, readerQueue: [], readerPending: [],
    readerCounters: {}, readerBlocked: {}, readerSeen: {},
    readerProcessing: false, readerProcessingId: null, readerPaused: false,
    readerOk: 0, readerErrors: 0, readerSelectedServiceKey: '',
    readerGraceServiceKey: '', readerDayKey: null, readerPreviewToken: 0,
    readerChecking: false, readerCameraOpening: false, readerCameraGen: 0,
    readerDetectorMuteUntil: 0, readerDetectorTimeouts: 0,
    readerPresentCode: '', readerPresentHandled: false,
    readerLastFrameCodeAt: 0, readerRetryTimer: null, readerStorageOk: true,
    loadToken: 0, countsToken: 0, loadTimer: null, countsTimer: null,
    rowsService: null,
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
    var token = ++state.countsToken;
    try {
      var data = await rpcTimeout('bdc2027_admin_listing_counts', {}, 10000);
      if (token !== state.countsToken) return;
      if (data && typeof data === 'object') state.counts = data;
    } catch (e) { /* rede: mantém os contadores que já estavam */ }
    if (token === state.countsToken) renderCounts();
  }
  function scheduleCounts(delay) {
    if (state.countsTimer) clearTimeout(state.countsTimer);
    state.countsTimer = setTimeout(function () {
      state.countsTimer = null; loadCounts();
    }, delay == null ? 350 : delay);
  }
  function scheduleLoad(delay) {
    if (state.loadTimer) clearTimeout(state.loadTimer);
    state.loadTimer = setTimeout(function () {
      state.loadTimer = null; load();
    }, delay == null ? 350 : delay);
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
    if (state.rowsService === state.service) {
      state.counts[state.service] = state.rows.length;
    }
    renderCounts();
    var rowsCurrent = state.rowsService === state.service;
    $('listing-metric-total').textContent = rowsCurrent ? state.rows.length : '…';
    $('listing-metric-present').textContent = rowsCurrent ? present : '…';
    $('listing-metric-missing').textContent =
      rowsCurrent ? Math.max(0, totalCredits - present) : '…';
    $('listing-metric-nodoc').textContent = rowsCurrent ? noDoc : '…';
    var warn = $('listing-boarding-warning');
    if (state.rowsService === state.service && state.withoutBoarding > 0) {
      warn.hidden = false;
      warn.textContent = state.withoutBoarding + ' sem embarque SP/RJ.';
    } else warn.hidden = true;
    var tbody = $('listing-tbody');
    if (!rowsCurrent || (state.loading && !state.rows.length)) {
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
    var token = ++state.loadToken;
    var service = state.service;
    state.loading = true; render();
    try {
      var data = await rpcTimeout('bdc2027_admin_listing',
        { p_service_key: service }, 15000);
      if (token !== state.loadToken) return; /* resposta velha não volta */
      state.rows = (data && data.rows) || [];
      state.rowsService = service;
      state.withoutBoarding = (data && data.without_boarding) || 0;
      feedback('');
    } catch (e) {
      if (token !== state.loadToken) return;
      var kept = state.rowsService === service && state.rows.length;
      if (!kept && state.rowsService !== service) {
        state.rows = []; state.rowsService = service; state.withoutBoarding = 0;
      }
      feedback(((e && e.message) || 'Não foi possível carregar a lista.') +
        (kept ? ' Lista anterior mantida.' : ''), true);
    } finally {
      if (token === state.loadToken) { state.loading = false; render(); }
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
    scheduleLoad(120);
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

  /* Leitor QR Code — aba exclusiva, primeiro item do menu.
     Fila persistente: leitura só sai da fila com resposta definitiva
     do servidor (registrado ou recusado). Fechar câmera, trocar de
     aba, limpar o código ou recarregar a página não apaga a fila
     nem para o processamento. Confirm é idempotente por p_scan_id
     e o dia vale pela leitura (p_scanned_at), não pela chegada. */
  var READER_QUEUE_KEY = 'bdc2027_admin_reader_queue_v1';
  var READER_RESPIRO_MS = 6000;
  var READER_EXIT_MS = 900;
  var READER_PREVIEW_TTL_MS = 120000;
  function readerRetryBaseMs() {
    var v = Number(global.__BDC_READER_RETRY_BASE_MS__);
    return v > 0 ? v : 1000;
  }
  function readerRpcTimeoutMs() {
    var v = Number(global.__BDC_READER_RPC_TIMEOUT_MS__);
    return v > 0 ? v : 12000;
  }
  function rpcTimeout(name, params, ms) {
    var limit = ms || readerRpcTimeoutMs();
    return Promise.race([
      rpc(name, params),
      new Promise(function (resolve, reject) {
        setTimeout(function () {
          var e = new Error('Tempo esgotado aguardando o servidor.');
          e.code = 'BDC_TIMEOUT'; e.transient = true;
          reject(e);
        }, limit);
      })
    ]);
  }
  /* Transitório = vale tentar de novo com o mesmo scan_id.
     Recusa definitiva chega como ok:false; erro lançado só é
     definitivo quando é regra de negócio conhecida. */
  function isTransientError(e) {
    if (!e) return true;
    if (e.transient) return true;
    var code = String(e.code || '');
    var status = Number(e.status || e.statusCode || 0);
    var msg = String(e.message || e || '');
    if (code === 'BDC_TIMEOUT' || code === 'PGRST202' ||
        /^PGRST00[0-3]$/.test(code) ||
        /^(57014|53300|08000|08003|08006|57P03)$/.test(code)) return true;
    if (status === 401 || status === 408 || status === 429 || status >= 500) return true;
    if (/failed to fetch|networkerror|load failed|network request failed|tempo esgotado|sessão indisponível|fetch/i.test(msg)) return true;
    if (/já (foi )?usado|já registrado|sem crédito|não (tem|possui) (crédito|ingresso)|código (inválid|não encontrado)|voucher (inválid|não encontrado|recusad)|embarque (diferente|incorreto|não corresponde)|serviço (incorreto|não corresponde)|não corresponde ao serviço/i.test(msg)) return false;
    if (status >= 400 && status < 500) return false;
    if (/^(22|23|42)/.test(code)) return false;
    return true;
  }
  function newScanId() {
    try {
      if (global.crypto && typeof global.crypto.randomUUID === 'function') {
        return global.crypto.randomUUID();
      }
    } catch (e) {}
    var bytes = new Array(16);
    try {
      var buf = new Uint8Array(16);
      global.crypto.getRandomValues(buf);
      bytes = Array.prototype.slice.call(buf);
    } catch (e) {
      for (var i = 0; i < 16; i++) bytes[i] = Math.floor(Math.random() * 256);
    }
    bytes[6] = (bytes[6] & 0x0f) | 0x40;
    bytes[8] = (bytes[8] & 0x3f) | 0x80;
    var hex = bytes.map(function (b) { return ('0' + b.toString(16)).slice(-2); }).join('');
    return hex.slice(0, 8) + '-' + hex.slice(8, 12) + '-' + hex.slice(12, 16) +
      '-' + hex.slice(16, 20) + '-' + hex.slice(20);
  }
  function readerSimulatedDate() {
    var simulated = global.__BDC_READER_DATE__;
    if (!simulated) {
      try {
        simulated = new URLSearchParams(global.location.search).get('reader_date');
      } catch (e) { simulated = null; }
    }
    return /^\d{4}-\d{2}-\d{2}$/.test(simulated || '') ? simulated : '';
  }
  function spDateKey(date) {
    try {
      return new Intl.DateTimeFormat('en-CA', {
        timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit', day: '2-digit'
      }).format(date);
    } catch (e) {
      return date.getFullYear() + '-' + String(date.getMonth() + 1).padStart(2, '0') +
        '-' + String(date.getDate()).padStart(2, '0');
    }
  }
  function readerDateKey() {
    return readerSimulatedDate() || spDateKey(new Date());
  }
  /* Instante da leitura. Em simulação (reader_date), a leitura vale
     na data simulada com a hora atual de São Paulo — e a tela avisa
     o tempo todo que é simulação. */
  function scannedAtNow() {
    var sim = readerSimulatedDate();
    if (!sim) return new Date().toISOString();
    var time = '12:00:00';
    try {
      time = new Intl.DateTimeFormat('en-GB', {
        timeZone: 'America/Sao_Paulo', hour: '2-digit', minute: '2-digit',
        second: '2-digit', hour12: false
      }).format(new Date());
    } catch (e) {}
    var d = new Date(sim + 'T' + time + '-03:00');
    return isNaN(d.getTime()) ? new Date().toISOString() : d.toISOString();
  }
  function readerDayInfo() {
    var info = READER_EVENT_DAYS[readerDateKey()];
    return info
      ? { key: info[0], label: info[1], eventDay: true }
      : { key: '', label: 'Fora do evento · todos os serviços', eventDay: false };
  }
  function serviceByKey(key) {
    return READER_SERVICES.filter(function (s) { return s[0] === key; })[0] || null;
  }
  function dayReaderServices() {
    var day = readerDayInfo();
    if (!day.eventDay) return READER_SERVICES.slice();
    return READER_SERVICES.filter(function (s) {
      return (' ' + s[5] + ' ').indexOf(' ' + day.key + ' ') !== -1;
    });
  }
  /* Serviço anterior (virada do dia) ou escolhido na Listagem
     continua visível e selecionável até o operador trocar. */
  function visibleReaderServices() {
    var services = dayReaderServices();
    var grace = serviceByKey(state.readerGraceServiceKey);
    if (grace && !services.some(function (s) { return s[0] === grace[0]; })) {
      services.push(grace);
    }
    return services;
  }
  function isGraceService(key) {
    return !!key && key === state.readerGraceServiceKey &&
      !dayReaderServices().some(function (s) { return s[0] === key; });
  }
  function readerService() {
    var svc = serviceByKey(state.readerSelectedServiceKey);
    if (svc) return svc;
    var checked = document.querySelector('input[name="listing-reader-service"]:checked');
    return checked ? serviceByKey(checked.value) : null;
  }
  function normalizeReaderCode(value, allowBare) {
    var raw = String(value || '').trim().toUpperCase();
    var match = raw.match(/BDC[\s-]?(\d{6})/);
    if (match) return 'BDC-' + match[1];
    if (allowBare) {
      var bare = raw.match(/^(\d{6})$/);
      if (bare) return 'BDC-' + bare[1];
    }
    return raw.replace(/\s+/g, '');
  }
  function readerFeedback(msg, isError) {
    var el = $('listing-reader-feedback');
    if (!el) return;
    el.hidden = !msg;
    el.textContent = msg || '';
    el.classList.toggle('customer-feedback--error', !!isError);
    el.classList.toggle('customer-feedback--ok', !isError);
  }
  function counterBucket(dayKey, create) {
    var bucket = state.readerCounters[dayKey];
    if (!bucket && create) {
      bucket = { ok: 0, errors: 0, byService: {} };
      state.readerCounters[dayKey] = bucket;
    }
    return bucket || { ok: 0, errors: 0, byService: {} };
  }
  function syncReaderCounters() {
    var bucket = counterBucket(readerDateKey(), false);
    state.readerOk = bucket.ok || 0;
    state.readerErrors = bucket.errors || 0;
  }
  function persistReader() {
    try {
      global.localStorage.setItem(READER_QUEUE_KEY, JSON.stringify({
        v: 1,
        queue: state.readerQueue,
        pending: state.readerPending,
        counters: state.readerCounters,
        selectedServiceKey: state.readerSelectedServiceKey || '',
        graceServiceKey: state.readerGraceServiceKey || '',
        selectedDayKey: state.readerDayKey || readerDateKey()
      }));
      state.readerStorageOk = true;
    } catch (e) {
      state.readerStorageOk = false;
    }
  }
  function validQueueItem(item) {
    return item && typeof item === 'object' && item.scanId && item.code &&
      serviceByKey(item.serviceKey) && item.scannedAt;
  }
  function restoreReader() {
    var raw = null;
    try { raw = global.localStorage.getItem(READER_QUEUE_KEY); } catch (e) {}
    state.readerDayKey = readerDateKey();
    if (!raw) return;
    try {
      var data = JSON.parse(raw);
      var seenScan = {}, seenPair = {};
      state.readerQueue = (data.queue || []).filter(function (item) {
        if (!validQueueItem(item)) return false;
        var pair = item.code + '|' + item.serviceKey;
        if (seenScan[item.scanId] || seenPair[pair]) return false;
        seenScan[item.scanId] = true; seenPair[pair] = true;
        item.attempts = Number(item.attempts) || 0;
        item.nextAttemptAt = Number(item.nextAttemptAt) || 0;
        var svc = serviceByKey(item.serviceKey);
        item.serviceLabel = svc[1]; item.serviceCode = svc[2];
        item.boarding = svc[3] || null; item.placeLabel = svc[1];
        return true;
      });
      var seenPending = {};
      state.readerPending = (data.pending || []).filter(function (p) {
        if (!p || !p.code || !p.scannedAt || seenPending[p.code]) return false;
        seenPending[p.code] = true;
        return true;
      });
      state.readerCounters = (data.counters && typeof data.counters === 'object')
        ? data.counters : {};
      state.readerSelectedServiceKey = serviceByKey(data.selectedServiceKey)
        ? data.selectedServiceKey : '';
      state.readerGraceServiceKey = serviceByKey(data.graceServiceKey)
        ? data.graceServiceKey : '';
      /* Recarregou em outro dia com serviço escolhido: o serviço
         anterior vira grace, não some. */
      if (state.readerSelectedServiceKey &&
          !dayReaderServices().some(function (s) {
            return s[0] === state.readerSelectedServiceKey;
          })) {
        state.readerGraceServiceKey = state.readerSelectedServiceKey;
      }
      state.readerQueue.forEach(function (item) {
        state.readerBlocked[item.code + '|' + item.serviceKey] =
          { until: Infinity, requireExit: false };
      });
    } catch (e) { /* fila ilegível não trava o leitor */ }
    syncReaderCounters();
  }
  function queueByServiceText() {
    var groups = {}, order = [];
    state.readerQueue.forEach(function (item) {
      if (!groups[item.serviceLabel]) { groups[item.serviceLabel] = 0; order.push(item.serviceLabel); }
      groups[item.serviceLabel] += 1;
    });
    return order.map(function (label) { return label + ' ' + groups[label]; }).join(' · ');
  }
  function readerServiceLine() {
    var svc = readerService();
    if (!svc) return 'Sem serviço · escolha abaixo';
    return 'Serviço: ' + svc[1] + (isGraceService(svc[0]) ? ' · outro dia' : '');
  }
  function renderReaderLive(title, detail, kind) {
    syncReaderCounters();
    var countText = state.readerOk + ' registrado' + (state.readerOk === 1 ? '' : 's') +
      ' · ' + state.readerErrors + ' recusado' + (state.readerErrors === 1 ? '' : 's') +
      ' · ' + state.readerQueue.length + ' na fila' +
      (state.readerPending.length
        ? ' · ' + state.readerPending.length + ' aguardando serviço' : '');
    var box = $('listing-reader-live');
    if (box) {
      if (title) $('listing-reader-live-title').textContent = title;
      if (detail) $('listing-reader-live-detail').textContent = detail;
      var svcEl = $('listing-reader-live-service');
      if (svcEl) {
        svcEl.textContent = (state.readerPaused ? 'Pausado · ' : '') + readerServiceLine();
      }
      $('listing-reader-live-count').textContent = countText;
      box.classList.toggle('reader-live--ok', kind === 'ok');
      box.classList.toggle('reader-live--error', kind === 'error');
      box.classList.toggle('reader-live--paused', !!state.readerPaused);
    }
    var pause = $('listing-reader-pause-btn');
    if (pause) {
      pause.textContent = state.readerPaused ? 'Continuar' : 'Pausar';
      pause.setAttribute('aria-pressed', state.readerPaused ? 'true' : 'false');
    }
    renderReaderStatus(countText);
  }
  function renderReaderStatus(countText) {
    var bar = $('listing-reader-status');
    if (!bar) return;
    syncReaderCounters();
    if (!countText) {
      countText = state.readerOk + ' registrados · ' + state.readerErrors +
        ' recusados · ' + state.readerQueue.length + ' na fila';
    }
    var parts = [];
    if (state.readerPaused) parts.push('Pausado · não está lendo');
    parts.push(readerServiceLine());
    var detail = countText;
    var grouped = queueByServiceText();
    if (grouped) detail += ' · ' + grouped;
    var retrying = state.readerQueue.filter(function (i) { return i.attempts > 0; }).length;
    if (retrying) detail += ' · tentando de novo: ' + retrying;
    if (global.navigator && global.navigator.onLine === false && state.readerQueue.length) {
      detail += ' · sem rede, fila guardada neste aparelho';
    }
    if (!state.readerStorageOk) detail += ' · atenção: fila não salvou neste aparelho';
    if (state.readerPending.length) {
      detail += ' · aguardando serviço: ' + state.readerPending.slice(0, 3)
        .map(function (p) { return p.code; }).join(', ') +
        (state.readerPending.length > 3 ? ' +' + (state.readerPending.length - 3) : '');
    }
    var mainEl = $('listing-reader-status-main');
    var detailEl = $('listing-reader-status-detail');
    if (!mainEl || !detailEl) return;
    mainEl.textContent = parts.join(' · ');
    detailEl.textContent = detail;
    var bucket = counterBucket(readerDateKey(), false);
    detailEl.title = Object.keys(bucket.byService || {}).map(function (key) {
      var svc = serviceByKey(key);
      var per = bucket.byService[key];
      return (svc ? svc[1] : key) + ': ' + per.ok + ' registrados, ' +
        per.errors + ' recusados';
    }).join('\n');
    var discard = $('listing-reader-pending-discard');
    if (discard) discard.hidden = !state.readerPending.length;
    bar.classList.toggle('reader-status--paused', !!state.readerPaused);
    bar.classList.toggle('reader-status--pending', !!state.readerPending.length);
    var sim = $('listing-reader-simulation');
    if (sim) {
      var simDate = readerSimulatedDate();
      sim.hidden = !simDate;
      if (simDate) {
        var p = simDate.split('-');
        sim.textContent = 'Data simulada: ' + p[2] + '/' + p[1] + '/' + p[0] +
          ' (reader_date) · não é o dia real';
      }
    }
  }
  function readerSignal(ok) {
    try { if (navigator.vibrate) navigator.vibrate(ok ? 45 : [70, 45, 70]); } catch (e) {}
  }
  function blockedEntry(code, serviceKey) {
    var key = code + '|' + serviceKey;
    var entry = state.readerBlocked[key];
    if (!entry) return null;
    if (!entry.requireExit && entry.until !== Infinity && Date.now() >= entry.until) {
      delete state.readerBlocked[key];
      return null;
    }
    return entry;
  }
  function findQueued(code, serviceKey) {
    return state.readerQueue.filter(function (item) {
      return item.code === code && item.serviceKey === serviceKey;
    })[0] || null;
  }
  function enqueueReaderItem(code, svc, source, scannedAt) {
    var existing = findQueued(code, svc[0]);
    if (existing) return { item: existing, duplicate: true };
    var item = {
      scanId: newScanId(),
      code: code,
      serviceKey: svc[0],
      serviceLabel: svc[1],
      serviceCode: svc[2],
      boarding: svc[3] || null,
      placeLabel: svc[1],
      scannedAt: scannedAt || scannedAtNow(),
      source: source || 'qr',
      attempts: 0,
      nextAttemptAt: 0
    };
    state.readerPending = state.readerPending.filter(function (p) { return p.code !== code; });
    state.readerQueue.push(item);
    state.readerBlocked[code + '|' + svc[0]] = { until: Infinity, requireExit: false };
    persistReader();
    renderReaderLive('Na fila: ' + code, svc[1] + ' · registrando em seguida.');
    processReaderQueue();
    return { item: item, duplicate: false };
  }
  function addReaderPending(code, source, scannedAt) {
    if (state.readerPending.some(function (p) { return p.code === code; })) {
      return { duplicate: true };
    }
    if (state.readerQueue.some(function (i) { return i.code === code; })) {
      return { duplicate: true, queued: true };
    }
    state.readerPending.push({
      code: code, scannedAt: scannedAt || scannedAtNow(), source: source || 'qr'
    });
    persistReader();
    readerFeedback(code + ' aguardando serviço. Escolha o serviço para registrar.', true);
    renderReaderLive('Aguardando serviço: ' + code,
      'Escolha o serviço abaixo para registrar esta leitura.', 'error');
    return { duplicate: false };
  }
  /* Entrada única da leitura (QR ou manual). Sem serviço, a leitura
     fica pendente de escolha — nunca é descartada. */
  function enqueueReaderCode(rawValue, source) {
    var code = normalizeReaderCode(rawValue, source === 'manual');
    if (!code) return false;
    var svc = readerService();
    if (!svc) {
      var pending = addReaderPending(code, source);
      if (pending.duplicate && source === 'manual') {
        readerFeedback(code + ' já está aguardando serviço.', true);
      }
      return true;
    }
    if (findQueued(code, svc[0])) {
      if (source === 'manual') {
        readerFeedback(code + ' já está na fila de ' + svc[1] + '.', true);
      }
      renderReaderLive();
      return true;
    }
    if (blockedEntry(code, svc[0])) {
      if (source === 'manual') {
        readerFeedback(code + ' já foi processado há pouco em ' + svc[1] + '.', true);
      }
      return true;
    }
    var result = enqueueReaderItem(code, svc, source);
    if (source === 'manual' && !result.duplicate) {
      readerFeedback('Na fila: ' + code + ' · ' + svc[1] + '.');
    }
    return true;
  }
  function applyPendingToService(svc) {
    if (!svc || !state.readerPending.length) return 0;
    var pending = state.readerPending.slice();
    state.readerPending = [];
    var added = 0;
    pending.forEach(function (p) {
      if (findQueued(p.code, svc[0]) || blockedEntry(p.code, svc[0])) return;
      enqueueReaderItem(p.code, svc, p.source, p.scannedAt);
      added += 1;
    });
    persistReader();
    if (added) {
      readerFeedback(added + (added === 1 ? ' leitura pendente foi' : ' leituras pendentes foram') +
        ' para a fila de ' + svc[1] + '.');
    }
    renderReaderLive();
    return added;
  }
  function scheduleReaderRetry() {
    if (state.readerRetryTimer) { clearTimeout(state.readerRetryTimer); state.readerRetryTimer = null; }
    if (!state.readerQueue.length) return;
    var now = Date.now();
    var earliest = Math.min.apply(null, state.readerQueue.map(function (i) {
      return i.nextAttemptAt || 0;
    }));
    var delay = Math.max(50, Math.min(earliest - now, 30000));
    state.readerRetryTimer = setTimeout(function () {
      state.readerRetryTimer = null;
      processReaderQueue();
    }, delay);
  }
  function concludeReaderItem(item, ok, message, participantName, serviceLabel) {
    var stillQueued = state.readerQueue.some(function (i) { return i.scanId === item.scanId; });
    state.readerQueue = state.readerQueue.filter(function (i) { return i.scanId !== item.scanId; });
    /* Outra aba já concluiu este scan_id: não conta duas vezes. */
    if (stillQueued) {
      var dayKey = spDateKey(new Date(item.scannedAt));
      var bucket = counterBucket(dayKey, true);
      if (ok) bucket.ok += 1; else bucket.errors += 1;
      var per = bucket.byService[item.serviceKey] ||
        (bucket.byService[item.serviceKey] = { ok: 0, errors: 0 });
      if (ok) per.ok += 1; else per.errors += 1;
    }
    state.readerBlocked[item.code + '|' + item.serviceKey] = {
      until: Date.now() + READER_RESPIRO_MS,
      requireExit: state.readerPresentCode === item.code
    };
    persistReader();
    readerSignal(ok);
    if (ok) {
      var okMsg = 'Registrado: ' + (participantName || item.code) + ' · ' +
        (serviceLabel || item.serviceLabel);
      readerFeedback(okMsg);
      renderReaderLive('✓ ' + okMsg,
        state.readerStream ? 'Câmera aberta · próximo QR Code.' : 'Fila continua registrando.', 'ok');
      scheduleLoad(600); scheduleCounts(600);
    } else {
      readerFeedback(item.code + ' · ' + message, true);
      renderReaderLive('✕ ' + message,
        item.code + ' · ' + item.serviceLabel +
        (state.readerStream ? ' · câmera aberta · próximo QR Code.' : ''), 'error');
    }
  }
  /* Processa independente de câmera, pausa e aba. Item só sai da
     fila com resposta definitiva; transitório volta com backoff e
     não conta como recusado. Confirm direto (sem preview): depois
     de um timeout, o preview diria "já usado" e esconderia o
     sucesso idempotente do mesmo scan_id. */
  async function processReaderQueue() {
    if (state.readerProcessing) return;
    var now = Date.now();
    var item = state.readerQueue.filter(function (i) {
      return (i.nextAttemptAt || 0) <= now;
    })[0];
    if (!item) { scheduleReaderRetry(); renderReaderLive(); return; }
    state.readerProcessing = true;
    state.readerProcessingId = item.scanId;
    renderReaderLive('Registrando…', item.code + ' · ' + item.serviceLabel);
    try {
      var data = await rpcTimeout('bdc2027_team_confirm_voucher', {
        p_credential_code: item.code,
        p_service_code: item.serviceCode,
        p_device: item.source === 'manual' ? 'admin-web' : 'admin-web-continuous',
        p_expected_boarding: item.boarding || null,
        p_place_label: item.placeLabel,
        p_scan_id: item.scanId,
        p_scanned_at: item.scannedAt
      });
      if (data && data.ok) {
        concludeReaderItem(item, true, '', data.participant_name, data.service_label);
      } else {
        concludeReaderItem(item, false,
          (data && data.message) || 'Confirmação recusada.');
      }
    } catch (e) {
      if (isTransientError(e)) {
        item.attempts = (item.attempts || 0) + 1;
        var backoff = Math.min(readerRetryBaseMs() * Math.pow(2, item.attempts - 1), 30000);
        item.nextAttemptAt = Date.now() + backoff;
        persistReader();
        renderReaderLive('Sem resposta do servidor · fila guardada',
          item.code + ' · ' + item.serviceLabel + ' · tentando de novo em ' +
          Math.max(1, Math.round(backoff / 1000)) + 's · ' +
          state.readerQueue.length + ' na fila', 'error');
        readerFeedback(
          e && (Number(e.status) === 401 || /sessão|jwt|token/i.test(e.message || ''))
            ? 'Sessão expirada. Entre de novo: ' + item.code + ' ficou guardado na fila.'
            : e && e.code === 'PGRST202'
              ? 'Servidor ainda não aceita esta leitura. ' + item.code +
                ' ficou guardado na fila, tentando de novo.'
              : 'Sem rede ou servidor lento. ' + item.code +
                ' ficou na fila e tenta de novo sozinho.', true);
      } else {
        concludeReaderItem(item, false, (e && e.message) || 'Voucher recusado.');
      }
    } finally {
      state.readerProcessing = false;
      state.readerProcessingId = null;
      scheduleReaderRetry();
      renderReaderLive();
      processReaderQueue();
    }
  }
  function toggleReaderPause() {
    if (!state.readerStream) return;
    state.readerPaused = !state.readerPaused;
    try { if (navigator.vibrate) navigator.vibrate(state.readerPaused ? [30, 40, 30] : 45); } catch (e) {}
    if (state.readerPaused) {
      renderReaderLive('Pausado · não está lendo',
        'A fila continua registrando. Toque em Continuar para voltar a ler.', 'error');
      readerFeedback('Leitura pausada. A fila continua registrando.', true);
    } else {
      renderReaderLive('Câmera aberta · lendo um por um', 'Aponte para o próximo QR Code.');
      readerFeedback('');
    }
    var action = document.querySelector('.reader-qr-action');
    if (action) {
      action.textContent = state.readerPaused ? 'Pausado' : 'Câmera aberta · lendo um por um';
    }
    /* Pausa trava a leitura nova, nunca o processamento da fila. */
    processReaderQueue();
  }
  function renderReaderServices(selectedKey) {
    var day = readerDayInfo();
    var services = visibleReaderServices();
    var selected = selectedKey != null ? selectedKey : state.readerSelectedServiceKey;
    if (!services.some(function (s) { return s[0] === selected; })) selected = '';
    state.readerSelectedServiceKey = selected;
    $('listing-reader-day').textContent = day.label +
      (readerSimulatedDate() ? ' · data simulada' : '');
    $('listing-reader-services-label').textContent =
      day.eventDay ? 'Serviço de hoje' : 'Serviço';
    $('listing-reader-services').innerHTML = services.map(function (s) {
      var grace = isGraceService(s[0]);
      return '<label class="listing-reader-service' + (grace ? ' listing-reader-service--grace' : '') + '">' +
        '<input type="radio" name="listing-reader-service" value="' + esc(s[0]) + '"' +
          (s[0] === selected ? ' checked' : '') + '>' +
        '<span>' + esc(s[1]) + (grace ? '<small>outro dia · até trocar</small>' : '') + '</span></label>';
    }).join('');
    renderReaderLive();
  }
  function selectReaderService(key, options) {
    options = options || {};
    var svc = serviceByKey(key);
    if (!svc) return;
    var isToday = dayReaderServices().some(function (s) { return s[0] === key; });
    if (isToday && !options.keepGrace) state.readerGraceServiceKey = '';
    if (!isToday) state.readerGraceServiceKey = key;
    state.readerSelectedServiceKey = key;
    invalidateReaderPreview();
    persistReader();
    var radio = document.querySelector(
      'input[name="listing-reader-service"][value="' + key + '"]');
    var visibleKeys = visibleReaderServices().map(function (x) { return x[0]; }).join(',');
    var domKeys = Array.prototype.map.call(
      document.querySelectorAll('input[name="listing-reader-service"]'),
      function (x) { return x.value; }).join(',');
    if (radio && visibleKeys === domKeys) {
      radio.checked = true;
      renderReaderLive();
    } else {
      renderReaderServices(key);
    }
    var applied = applyPendingToService(svc);
    if (!applied) {
      readerFeedback(state.readerStream
        ? 'Serviço: ' + svc[1] + ' · câmera continua aberta.'
        : '');
      renderReaderLive(state.readerStream
        ? (state.readerPaused ? 'Pausado · não está lendo' : 'Câmera aberta · ' + svc[1])
        : undefined,
        state.readerStream ? 'Próximos QR Codes vão para este serviço.' : undefined);
    }
  }
  /* Virada do dia com a tela aberta: serviços de hoje entram, o
     serviço anterior fica como grace até trocar, fila e câmera
     não são tocadas. */
  function checkReaderDay() {
    var today = readerDateKey();
    if (state.readerDayKey === today) { renderReaderStatus(); return false; }
    var selected = state.readerSelectedServiceKey;
    state.readerDayKey = today;
    if (selected && !dayReaderServices().some(function (s) { return s[0] === selected; })) {
      state.readerGraceServiceKey = selected;
    }
    invalidateReaderPreview();
    renderReaderServices(selected);
    persistReader();
    readerFeedback(selected && isGraceService(selected)
      ? 'Virou o dia. ' + serviceByKey(selected)[1] +
        ' continua valendo até você trocar o serviço.'
      : 'Virou o dia. Serviços de hoje na tela.');
    renderReaderLive();
    processReaderQueue();
    return true;
  }
  function invalidateReaderPreview() {
    state.readerPreviewToken += 1;
    state.readerPreview = null;
    var preview = $('listing-reader-preview');
    if (preview) { preview.hidden = true; preview.innerHTML = ''; }
    var confirm = $('listing-reader-confirm');
    var check = $('listing-reader-check');
    if (confirm) confirm.hidden = true;
    if (check) check.hidden = false;
  }
  function clearReaderResult() { invalidateReaderPreview(); }
  /* Entrar na aba não apaga nada: seleção, fila, contadores e
     câmera ficam como estavam. */
  function resetReader() {
    checkReaderDay();
    renderReaderServices(state.readerSelectedServiceKey);
    renderReaderLive();
    processReaderQueue();
  }
  function openReader(serviceKey, options) {
    options = options || {};
    checkReaderDay();
    if (serviceKey && serviceByKey(serviceKey)) {
      selectReaderService(serviceKey);
    } else {
      renderReaderServices(state.readerSelectedServiceKey);
    }
    if (options.code) {
      $('listing-reader-code').value = normalizeReaderCode(options.code, true);
      invalidateReaderPreview();
    }
    if (options.message) readerFeedback(options.message);
    var nav = document.querySelector('.nav-tab[data-tab="tab-reader"]');
    if (nav && !nav.classList.contains('active')) {
      state.suppressReaderReset = true;
      nav.click();
      state.suppressReaderReset = false;
    }
    renderReaderLive();
    processReaderQueue();
    var codeInput = $('listing-reader-code');
    if (codeInput && !state.readerStream) codeInput.focus();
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
  /* Fechar a câmera só fecha a câmera: fila, pendentes, seleção e
     contadores ficam, e o processamento continua. */
  function stopReaderCamera() {
    state.readerCameraGen += 1;
    if (state.readerTimer) { clearInterval(state.readerTimer); state.readerTimer = null; }
    if (state.readerStream) {
      state.readerStream.getTracks().forEach(function (t) { t.stop(); });
      state.readerStream = null;
    }
    state.readerPaused = false;
    state.readerPresentCode = '';
    state.readerPresentHandled = false;
    var video = $('listing-reader-video');
    if (video) video.srcObject = null;
    var camera = $('listing-reader-camera');
    if (camera) camera.hidden = true;
    var btn = $('listing-reader-camera-btn');
    if (btn) { btn.disabled = false; btn.textContent = 'Abrir câmera'; }
    var qr = $('listing-reader-qr');
    if (qr) qr.disabled = false;
    var action = document.querySelector('.reader-qr-action');
    if (action) action.textContent = 'Toque para ler';
    renderReaderLive();
    processReaderQueue();
  }
  /* Limpar limpa só o código digitado e a conferência. */
  function closeReader() {
    invalidateReaderPreview();
    $('listing-reader-code').value = '';
    readerFeedback('');
    renderReaderLive();
    $('listing-reader-code').focus();
  }
  function previewIsValid(code, svc) {
    var p = state.readerPreview;
    return !!p && p.code === code && svc && p.serviceKey === svc[0] &&
      Date.now() - p.at < READER_PREVIEW_TTL_MS;
  }
  async function checkReader() {
    if (state.readerChecking) return;
    var code = normalizeReaderCode($('listing-reader-code').value, true);
    if (!code) {
      readerFeedback('Informe ou escaneie o código do voucher.', true);
      $('listing-reader-code').focus();
      return;
    }
    $('listing-reader-code').value = code;
    /* Câmera aberta, pausa ou sem serviço: mesma fila da leitura,
       sem caminho paralelo de conferência. */
    if (state.readerStream || state.readerPaused || !readerService()) {
      enqueueReaderCode(code, 'manual');
      $('listing-reader-code').value = '';
      invalidateReaderPreview();
      return;
    }
    var svc = readerService();
    if (findQueued(code, svc[0]) || blockedEntry(code, svc[0])) {
      enqueueReaderCode(code, 'manual');
      return;
    }
    state.readerChecking = true;
    var token = ++state.readerPreviewToken;
    var btn = $('listing-reader-check');
    btn.disabled = true;
    readerFeedback('Conferindo…');
    try {
      var data = await rpcTimeout('bdc2027_team_preview_voucher', {
        p_credential_code: code, p_service_code: svc[2],
        p_device: 'admin-web', p_expected_boarding: svc[3] || null
      });
      /* Resposta velha (código/serviço mudou no meio) não vale. */
      if (token !== state.readerPreviewToken) return;
      if (normalizeReaderCode($('listing-reader-code').value, true) !== code ||
          !readerService() || readerService()[0] !== svc[0]) return;
      if (data && data.ok) {
        state.readerPreview = {
          code: code, serviceKey: svc[0], service: svc, data: data, at: Date.now()
        };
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
        invalidateReaderPreview();
        var dayKey = readerDateKey();
        var bucket = counterBucket(dayKey, true);
        bucket.errors += 1;
        var per = bucket.byService[svc[0]] ||
          (bucket.byService[svc[0]] = { ok: 0, errors: 0 });
        per.errors += 1;
        state.readerBlocked[code + '|' + svc[0]] = {
          until: Date.now() + READER_RESPIRO_MS, requireExit: false
        };
        persistReader();
        readerSignal(false);
        readerFeedback((data && data.message) || 'Voucher recusado.', true);
        renderReaderLive();
      }
    } catch (e) {
      if (token !== state.readerPreviewToken) return;
      if (isTransientError(e)) {
        /* Sem rede na conferência não perde a leitura: vai para a
           fila e o confirm decide com retry. */
        enqueueReaderCode(code, 'manual');
        $('listing-reader-code').value = '';
        invalidateReaderPreview();
      } else {
        readerFeedback((e && e.message) || 'Não foi possível conferir.', true);
      }
    } finally {
      state.readerChecking = false;
      btn.disabled = false;
    }
  }
  /* Confirmar sempre entra na mesma fila (com o código e o serviço
     atuais, nunca os de uma conferência vencida). */
  function confirmReader() {
    var code = normalizeReaderCode($('listing-reader-code').value, true) ||
      (state.readerPreview && state.readerPreview.code) || '';
    if (!code) return;
    var btn = $('listing-reader-confirm');
    btn.disabled = true;
    enqueueReaderCode(code, 'manual');
    invalidateReaderPreview();
    $('listing-reader-code').value = '';
    btn.disabled = false;
  }
  function readerEnter() {
    if (state.readerChecking) return;
    var code = normalizeReaderCode($('listing-reader-code').value, true);
    var svc = readerService();
    if (code && svc && state.readerPreview &&
        state.readerPreview.code === code &&
        state.readerPreview.serviceKey === svc[0]) {
      /* Conferência válida ou vencida: confirmar vai para a fila. */
      confirmReader();
      return;
    }
    checkReader();
  }
  function noteQrExit(code) {
    Object.keys(state.readerBlocked).forEach(function (key) {
      if (key.indexOf(code + '|') === 0 && state.readerBlocked[key].requireExit) {
        state.readerBlocked[key].requireExit = false;
      }
    });
  }
  /* QR parado na frente da câmera é uma apresentação só: entra uma
     vez, e só volta a entrar depois de sair do quadro e passar o
     respiro da conclusão. Trocar o serviço com o QR na frente não
     registra a mesma pessoa no serviço novo. */
  function handleQrFrame(rawValue, frameServiceKey) {
    var code = normalizeReaderCode(rawValue, false);
    if (!code) return;
    var now = Date.now();
    if (state.readerPresentCode && state.readerPresentCode !== code) {
      noteQrExit(state.readerPresentCode);
      state.readerPresentHandled = false;
    }
    var samePresentation = state.readerPresentCode === code &&
      now - state.readerLastFrameCodeAt < READER_EXIT_MS + 600;
    state.readerPresentCode = code;
    state.readerLastFrameCodeAt = now;
    if (samePresentation && state.readerPresentHandled) return;
    if (state.readerPaused) {
      state.readerPresentHandled = false;
      var titleEl = $('listing-reader-live-title');
      if (!titleEl || titleEl.textContent !== 'Pausado · QR na frente') {
        renderReaderLive('Pausado · QR na frente',
          code + ' não entrou. Toque em Continuar para ler.', 'error');
      }
      return;
    }
    var svc = readerService();
    if (svc && frameServiceKey && svc[0] !== frameServiceKey) {
      state.readerPresentHandled = true;
      return;
    }
    state.readerPresentHandled = true;
    $('listing-reader-code').value = code;
    enqueueReaderCode(code, 'qr');
  }
  function handleQrEmptyFrame() {
    if (state.readerPresentCode &&
        Date.now() - state.readerLastFrameCodeAt > READER_EXIT_MS) {
      noteQrExit(state.readerPresentCode);
      state.readerPresentCode = '';
      state.readerPresentHandled = false;
    }
  }
  async function openReaderCamera() {
    if (state.readerStream) {
      var cam = $('listing-reader-camera');
      if (cam) cam.scrollIntoView({ block: 'center', behavior: 'smooth' });
      return;
    }
    if (state.readerCameraOpening) return;
    checkReaderDay();
    if (!window.isSecureContext || !navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      readerFeedback('Câmera só abre em endereço seguro (https). Digite o código.', true);
      return;
    }
    state.readerCameraOpening = true;
    var gen = ++state.readerCameraGen;
    var btn = $('listing-reader-camera-btn');
    var qrBtn = $('listing-reader-qr');
    btn.disabled = true;
    if (qrBtn) qrBtn.disabled = true;
    var action = document.querySelector('.reader-qr-action');
    if (action) action.textContent = 'Abrindo câmera…';
    readerFeedback('');
    try {
      var attempts = [
        { video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 960 } }, audio: false },
        { video: { facingMode: 'environment' }, audio: false },
        { video: true, audio: false }
      ];
      var stream = null, lastError = null;
      for (var i = 0; i < attempts.length && !stream; i++) {
        try {
          var timedOut = false;
          var gum = navigator.mediaDevices.getUserMedia(attempts[i]);
          gum.then(function (late) {
            if (timedOut) late.getTracks().forEach(function (t) { t.stop(); });
          }, function () {});
          stream = await Promise.race([
            gum,
            new Promise(function (resolve, reject) {
              setTimeout(function () {
                timedOut = true;
                var e = new Error('camera-timeout'); e.name = 'TimeoutError';
                reject(e);
              }, 10000);
            })
          ]);
        } catch (e) {
          lastError = e;
          if (e && (e.name === 'NotAllowedError' || e.name === 'SecurityError')) break;
        }
        if (gen !== state.readerCameraGen && stream) {
          stream.getTracks().forEach(function (t) { t.stop(); });
          stream = null;
          return;
        }
      }
      if (!stream) throw lastError || new Error('camera');
      state.readerStream = stream;
      state.readerPaused = false;
      var video = $('listing-reader-video');
      video.muted = true;
      video.setAttribute('muted', '');
      video.setAttribute('playsinline', '');
      video.srcObject = stream;
      $('listing-reader-camera').hidden = false;
      btn.textContent = 'Fechar câmera';
      if (action) action.textContent = 'Câmera aberta · lendo um por um';
      renderReaderLive('Câmera aberta · lendo um por um',
        readerService()
          ? 'Aponte para o próximo QR Code.'
          : 'Sem serviço: a leitura fica aguardando a escolha abaixo.');
      await video.play();
      if (gen !== state.readerCameraGen) return;
      $('listing-reader-camera').scrollIntoView({ block: 'center', behavior: 'smooth' });
      stream.getVideoTracks().forEach(function (track) {
        track.addEventListener('ended', function () {
          if (state.readerStream === stream && gen === state.readerCameraGen) {
            stopReaderCamera();
            readerFeedback('Câmera fechou. A fila continua registrando.', true);
          }
        });
      });
      var detector = null;
      if ('BarcodeDetector' in global) {
        try { detector = new global.BarcodeDetector({ formats: ['qr_code'] }); }
        catch (e) { detector = null; }
      }
      if (!detector && typeof global.jsQR !== 'function') {
        stopReaderCamera();
        readerFeedback('Este navegador não lê QR Code. Digite o código.', true);
        return;
      }
      var canvas = document.createElement('canvas');
      var scanning = false;
      state.readerTimer = setInterval(async function () {
        if (scanning || gen !== state.readerCameraGen || !state.readerStream) return;
        if (!video.videoWidth) return;
        scanning = true;
        var frameServiceKey = readerService() ? readerService()[0] : '';
        var value = '';
        var frameOk = false;
        try {
          if (detector && Date.now() >= state.readerDetectorMuteUntil) {
            try {
              var codes = await Promise.race([
                detector.detect(video),
                new Promise(function (resolve, reject) {
                  setTimeout(function () { reject(new Error('detector-timeout')); }, 1500);
                })
              ]);
              frameOk = true;
              if (codes && codes.length) value = codes[0].rawValue || '';
            } catch (e) {
              /* Detector travado fica mudo um tempo e o jsQR assume,
                 em vez de congelar a leitura para sempre. */
              state.readerDetectorTimeouts += 1;
              state.readerDetectorMuteUntil = Date.now() +
                Math.min(5000 * state.readerDetectorTimeouts, 30000);
            }
          }
          if (!value && typeof global.jsQR === 'function') {
            var scale = Math.min(1, 960 / video.videoWidth);
            canvas.width = Math.round(video.videoWidth * scale);
            canvas.height = Math.round(video.videoHeight * scale);
            var ctx = canvas.getContext('2d', { willReadFrequently: true });
            ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
            var img = ctx.getImageData(0, 0, canvas.width, canvas.height);
            var found = global.jsQR(img.data, img.width, img.height);
            frameOk = true;
            if (found) value = found.data || '';
          }
        } catch (e) { /* próximo quadro */ }
        scanning = false;
        if (gen !== state.readerCameraGen || !state.readerStream) return;
        if (value) handleQrFrame(value, frameServiceKey);
        else if (frameOk) handleQrEmptyFrame();
      }, 220);
    } catch (e) {
      if (gen === state.readerCameraGen) {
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
      }
    } finally {
      state.readerCameraOpening = false;
      btn.disabled = false;
      if (qrBtn) qrBtn.disabled = false;
      if (!state.readerStream && action &&
          action.textContent === 'Abrindo câmera…') {
        action.textContent = 'Toque para ler';
      }
    }
  }
  function toggleReaderCamera() {
    if (state.readerCameraOpening) return;
    if (state.readerStream) { stopReaderCamera(); return; }
    openReaderCamera();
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
    $('listing-refresh').addEventListener('click', function () { scheduleLoad(150); scheduleCounts(150); });
    $('listing-add').addEventListener('click', function () { openModal(null); });
    $('listing-excel').addEventListener('click', exportExcel);
    $('listing-reader-qr').addEventListener('click', openReaderCamera);
    $('listing-links').addEventListener('click', openLinks);
    $('listing-reader-cancel').addEventListener('click', closeReader);
    $('listing-reader-check').addEventListener('click', checkReader);
    $('listing-reader-confirm').addEventListener('click', confirmReader);
    $('listing-reader-camera-btn').addEventListener('click', toggleReaderCamera);
    $('listing-reader-pause-btn').addEventListener('click', toggleReaderPause);
    $('listing-reader-code').addEventListener('keydown', function (e) {
      if (e.key === 'Enter') { e.preventDefault(); readerEnter(); }
    });
    $('listing-reader-code').addEventListener('input', function () {
      var code = normalizeReaderCode(this.value, true);
      if (state.readerPreview && state.readerPreview.code !== code) {
        invalidateReaderPreview();
      }
    });
    var discardPending = $('listing-reader-pending-discard');
    if (discardPending) discardPending.addEventListener('click', function () {
      state.readerPending = [];
      persistReader();
      readerFeedback('Leituras aguardando serviço descartadas.');
      renderReaderLive();
    });
    $('listing-reader-services').addEventListener('change', function (e) {
      if (e.target && e.target.name === 'listing-reader-service') {
        selectReaderService(e.target.value);
      }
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
        var vcode = vrow && (vrow.credential_code || vrow.voucher_code ||
          vrow.code || vrow.short_code ||
          (firstAvailable && (firstAvailable.credential_code ||
            firstAvailable.voucher_code || firstAvailable.code)));
        var vsvc = serviceByKey(readerKey);
        openReader(readerKey, {
          code: vcode || '',
          message: 'Validando ' + (vrow ? vrow.full_name : '') +
            (vsvc ? ' · ' + vsvc[1] : '') +
            (vcode ? ' · confira e confirme.' : ' · leia ou digite o código.')
        });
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
    if (nav) nav.addEventListener('click', function () { scheduleLoad(0); scheduleCounts(0); });
    restoreReader();
    resetReader();
    loadCounts();
    /* Reload retoma a fila de onde parou. */
    processReaderQueue();
    setInterval(checkReaderDay, 15000);
    global.addEventListener('online', function () {
      state.readerQueue.forEach(function (i) { i.nextAttemptAt = 0; });
      persistReader(); renderReaderLive(); processReaderQueue();
    });
    global.addEventListener('offline', function () { renderReaderLive(); });
    document.addEventListener('visibilitychange', function () {
      if (document.visibilityState === 'visible') {
        checkReaderDay(); processReaderQueue();
      } else persistReader();
    });
    global.addEventListener('pagehide', persistReader);
    global.addEventListener('storage', function (e) {
      if (e.key !== READER_QUEUE_KEY || !e.newValue) return;
      /* Outra aba mexeu na fila: adota o estado dela sem perder o
         item que esta aba está processando agora. */
      var processingId = state.readerProcessingId;
      var mine = state.readerQueue.filter(function (i) {
        return i.scanId === processingId;
      })[0];
      restoreReader();
      if (mine && !state.readerQueue.some(function (i) {
        return i.scanId === processingId;
      }) && state.readerProcessing) {
        /* outra aba concluiu: não recoloca, conclusão local não conta */
      }
      renderReaderLive();
      processReaderQueue();
    });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
  global.AdminListing = {
    load: load, loadCounts: loadCounts, setService: setService,
    openReader: openReader, openLinks: openLinks, resetReader: resetReader,
    _readerDayInfo: readerDayInfo, _visibleReaderServices: visibleReaderServices,
    _enqueueReaderCode: enqueueReaderCode, _processReaderQueue: processReaderQueue,
    _normalizeReaderCode: normalizeReaderCode, _checkReaderDay: checkReaderDay,
    _selectReaderService: selectReaderService, _stopReaderCamera: stopReaderCamera,
    _readerService: readerService, _isTransientError: isTransientError,
    _state: state, _exportExcel: exportExcel, _presenceLabel: presenceLabel
  };
})(window);
