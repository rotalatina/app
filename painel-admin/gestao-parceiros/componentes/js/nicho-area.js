/* ============================================================
   GESTÃO DE PARCEIROS — Área Pós-Cadastro por Nicho (OS 84748 / OS 84749)
   Compartilhado por: Restaurantes/Bares, Transporte Marítimo e Outros
   Fluxo QR Code em 2 etapas: Leitura/Elegibilidade -> Confirmação
   ============================================================ */
(function (global) {
  'use strict';

  var SERVICE_LABELS = {
    hospedagem_checkin: 'Check-in na pousada',
    hospedagem_checkout: 'Check-out na pousada',
    refeicao_sexta_almoco: 'Almoço · sexta',
    refeicao_sexta_jantar: 'Jantar · sexta',
    refeicao_sabado_almoco: 'Almoço · sábado',
    refeicao_sabado_jantar: 'Jantar · sábado',
    refeicao_domingo_almoco: 'Almoço na escuna · domingo',
    flexboat_ida: 'Flexboat · ida',
    flexboat_volta: 'Flexboat · volta',
    escuna: 'Passeio de escuna · domingo',
    agua: 'Water Bike ou caiaque',
    aula: 'Aulas de bachata',
    festa_sexta: 'Baile · sexta',
    festa_sabado: 'Baile · sábado',
    onibus_ida: 'Ônibus · ida',
    onibus_volta: 'Ônibus · volta'
  };

  var TYPE_LABELS = {
    pousada: 'Pousada / Hospedagem',
    restaurante: 'Restaurante / Bar',
    flexboat: 'Transporte Marítimo',
    outros: 'Outros Comércios'
  };

  var VESSEL_LABELS = {
    flexboat: 'Flexboat',
    escuna: 'Escuna',
    taxiboat: 'Táxi Boat',
    lancha: 'Lancha',
    outros: 'Outra embarcação'
  };

  var STATUS_MAP = {
    draft: { label: 'Rascunho', cls: 'gp-status--review' },
    in_progress: { label: 'Rascunho', cls: 'gp-status--review' },
    submitted: { label: 'Aguardando Análise', cls: 'gp-status--pending' },
    pending: { label: 'Aguardando Análise', cls: 'gp-status--pending' },
    in_review: { label: 'Em Análise', cls: 'gp-status--review' },
    approved: { label: 'Aprovado', cls: 'gp-status--approved' },
    active: { label: 'Ativo', cls: 'gp-status--approved' },
    needs_correction: { label: 'Correção Solicitada', cls: 'gp-status--corrections' },
    rejected: { label: 'Recusado', cls: 'gp-status--rejected' },
    suspended: { label: 'Suspenso', cls: 'gp-status--suspended' }
  };

  function escapeHtml(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function resolveNicheRoute(type, id) {
    if (global.GPPartnerCore && typeof global.GPPartnerCore.resolveEstablishmentHref === 'function') {
      return global.GPPartnerCore.resolveEstablishmentHref({ id: id, establishment_type: type }, '../');
    }
    var safeId = encodeURIComponent(String(id || ''));
    var t = String(type || 'pousada').toLowerCase();
    if (t === 'restaurante') return '../restaurantes/index.html?id=' + safeId;
    if (t === 'flexboat') return '../transporte-maritimo/index.html?id=' + safeId;
    if (t === 'outros') return '../outros-parceiros/index.html?id=' + safeId;
    return '../painel-parceiro/estabelecimento/index.html?id=' + safeId;
  }

  var activeOpenSelectMenu = null;

  function closeActiveSelectMenu() {
    if (!activeOpenSelectMenu) return;
    var cur = activeOpenSelectMenu;
    activeOpenSelectMenu = null;
    if (cur.menu) cur.menu.hidden = true;
    if (cur.trigger) cur.trigger.setAttribute('aria-expanded', 'false');
  }

  function positionSelectMenu(trigger, menu) {
    if (!trigger || !menu || !global.innerWidth || !global.innerHeight) return;
    var rect = trigger.getBoundingClientRect();
    var margin = 12;
    var vw = global.innerWidth;
    var vh = global.innerHeight;

    var desiredWidth = Math.min(Math.max(rect.width, 180), vw - margin * 2);
    var left = rect.left;
    if (left + desiredWidth > vw - margin) {
      left = vw - margin - desiredWidth;
    }
    if (left < margin) left = margin;

    var spaceBelow = vh - rect.bottom - margin;
    var spaceAbove = rect.top - margin;
    var openUp = spaceBelow < 180 && spaceAbove > spaceBelow;
    var maxH = Math.max(110, Math.min(260, (openUp ? spaceAbove : spaceBelow) - 8));

    menu.style.width = desiredWidth + 'px';
    menu.style.left = left + 'px';
    menu.style.maxHeight = maxH + 'px';

    if (openUp) {
      menu.style.top = 'auto';
      menu.style.bottom = (vh - rect.top + 6) + 'px';
      menu.setAttribute('data-placement', 'top');
    } else {
      menu.style.bottom = 'auto';
      menu.style.top = (rect.bottom + 6) + 'px';
      menu.setAttribute('data-placement', 'bottom');
    }
  }

  function syncEnhancedSelect(selectEl) {
    if (!selectEl || !selectEl._gpSelectState) return;
    var st = selectEl._gpSelectState;
    var options = Array.prototype.slice.call(selectEl.options || []);
    var selectedOpt = options[selectEl.selectedIndex] || options[0] || null;
    if (st.triggerText) {
      st.triggerText.textContent = selectedOpt ? selectedOpt.textContent : 'Selecione...';
    }
    if (st.trigger) st.trigger.disabled = Boolean(selectEl.disabled);
    if (st.menu) {
      st.menu.innerHTML = '';
      options.forEach(function (opt) {
        var btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'gp-niche-select-option';
        btn.setAttribute('role', 'option');
        btn.setAttribute('data-value', opt.value);
        btn.setAttribute('aria-selected', opt.value === selectEl.value ? 'true' : 'false');
        btn.disabled = Boolean(opt.disabled);
        btn.textContent = opt.textContent;
        btn.addEventListener('click', function () {
          selectEl.value = opt.value;
          selectEl.dispatchEvent(new Event('change', { bubbles: true }));
          syncEnhancedSelect(selectEl);
          closeActiveSelectMenu();
          if (st.trigger) st.trigger.focus();
        });
        st.menu.appendChild(btn);
      });
    }
  }

  function enhanceSingleSelect(selectEl) {
    if (!selectEl || selectEl._gpSelectState || !selectEl.parentNode || typeof document === 'undefined') return;
    var wrap = document.createElement('div');
    wrap.className = 'gp-niche-select-wrap';
    selectEl.parentNode.insertBefore(wrap, selectEl);
    wrap.appendChild(selectEl);
    selectEl.classList.add('gp-niche-select-native');
    selectEl.setAttribute('tabindex', '-1');
    selectEl.setAttribute('aria-hidden', 'true');

    var trigger = document.createElement('button');
    trigger.type = 'button';
    trigger.className = 'gp-niche-select-trigger';
    trigger.setAttribute('aria-haspopup', 'listbox');
    trigger.setAttribute('aria-expanded', 'false');
    if (selectEl.id) trigger.setAttribute('data-for-select', selectEl.id);

    var triggerText = document.createElement('span');
    triggerText.className = 'gp-niche-select-trigger-text';
    trigger.appendChild(triggerText);

    var chevron = document.createElement('span');
    chevron.className = 'gp-niche-select-chevron';
    chevron.setAttribute('aria-hidden', 'true');
    chevron.innerHTML = '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 7.5L10 12.5L15 7.5"/></svg>';
    trigger.appendChild(chevron);

    var menu = document.createElement('div');
    menu.className = 'gp-niche-select-menu';
    menu.setAttribute('role', 'listbox');
    menu.hidden = true;

    wrap.appendChild(trigger);
    document.body.appendChild(menu);

    selectEl._gpSelectState = { wrap: wrap, trigger: trigger, triggerText: triggerText, menu: menu };
    syncEnhancedSelect(selectEl);

    trigger.addEventListener('click', function (e) {
      e.stopPropagation();
      var isOpen = !menu.hidden;
      closeActiveSelectMenu();
      if (!isOpen) {
        syncEnhancedSelect(selectEl);
        menu.hidden = false;
        trigger.setAttribute('aria-expanded', 'true');
        positionSelectMenu(trigger, menu);
        activeOpenSelectMenu = { trigger: trigger, menu: menu, selectEl: selectEl };
      }
    });

    selectEl.addEventListener('change', function () {
      syncEnhancedSelect(selectEl);
    });
  }

  function enhanceAllNicheSelects() {
    if (typeof document === 'undefined' || !document.querySelectorAll) return;
    document.querySelectorAll('select.gp-input').forEach(enhanceSingleSelect);
    if (!global._gpNicheSelectListenersBound) {
      global._gpNicheSelectListenersBound = true;
      document.addEventListener('click', function (e) {
        if (!activeOpenSelectMenu) return;
        if (activeOpenSelectMenu.menu.contains(e.target) || activeOpenSelectMenu.trigger.contains(e.target)) return;
        closeActiveSelectMenu();
      });
      document.addEventListener('keydown', function (e) {
        if (e.key === 'Escape' && activeOpenSelectMenu) {
          var t = activeOpenSelectMenu.trigger;
          closeActiveSelectMenu();
          if (t) t.focus();
        }
      });
      global.addEventListener('resize', function () {
        if (activeOpenSelectMenu) positionSelectMenu(activeOpenSelectMenu.trigger, activeOpenSelectMenu.menu);
      });
      global.addEventListener('scroll', function () {
        if (activeOpenSelectMenu) positionSelectMenu(activeOpenSelectMenu.trigger, activeOpenSelectMenu.menu);
      }, true);
    }
  }

  function formatDateTimeBr(iso) {
    if (!iso) return '—';
    try {
      return new Date(iso).toLocaleString('pt-BR', {
        timeZone: 'America/Sao_Paulo',
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit'
      });
    } catch (_) {
      return String(iso);
    }
  }

  /* Leitor de parceiros: regras puras compartilhadas pela fila.
     A fila em si fica em cada tela, mas estas decisões precisam ser
     idênticas no nicho e na pousada. */
  function readerNormalizeCode(rawValue) {
    var raw = String(rawValue || '').trim().toUpperCase();
    var match = raw.match(/\bBDC-\d{6}\b/);
    return match ? match[0] : raw.replace(/\s+/g, '');
  }
  function readerSaoPauloParts(date) {
    var d = date instanceof Date ? date : new Date(date || Date.now());
    if (isNaN(d.getTime())) d = new Date();
    try {
      var parts = new Intl.DateTimeFormat('en-US', {
        timeZone: 'America/Sao_Paulo', weekday: 'short',
        hour: '2-digit', hourCycle: 'h23'
      }).formatToParts(d);
      var out = { weekday: '', hour: 0 };
      parts.forEach(function (part) {
        if (part.type === 'weekday') out.weekday = part.value;
        if (part.type === 'hour') out.hour = Number(part.value) || 0;
      });
      return out;
    } catch (_) {
      return { weekday: ['Sun','Mon','Tue','Wed','Thu','Fri','Sat'][d.getDay()], hour: d.getHours() };
    }
  }
  function readerMealServicesForWeekday(weekday) {
    if (weekday === 'Fri') return ['refeicao_sexta_almoco', 'refeicao_sexta_jantar'];
    if (weekday === 'Sat') return ['refeicao_sabado_almoco', 'refeicao_sabado_jantar'];
    if (weekday === 'Sun') return ['refeicao_domingo_almoco'];
    return [];
  }
  function readerIsTransientError(err) {
    if (!err) return false;
    if (err.transient === true || err.uncertain === true) return true;
    var status = Number(err.status || err.statusCode || 0);
    if (status === 408 || status === 429 || status >= 500) return true;
    var code = String(err.code || '');
    if (['57014','08000','08003','08006','57P01','57P02','57P03'].indexOf(code) !== -1) return true;
    var msg = String(err.message || err || '').toLowerCase();
    return /failed to fetch|network|fetch failed|timeout|timed out|tempo esgotado|connection|conexão|offline|temporar|service unavailable|bad gateway|gateway timeout/.test(msg);
  }
  function readerBackoffMs(attempts) {
    var n = Math.max(1, Number(attempts) || 1);
    return Math.min(30000, 2000 * Math.pow(2, Math.min(4, n - 1)));
  }
  function readerPresenceSuppresses(lastSeenAt, now) {
    return Boolean(lastSeenAt && now - lastSeenAt < 2500);
  }
  function readerQueueItemsConflict(a, b) {
    if (!a || !b || a.code !== b.code) return false;
    if (!a.serviceType || !b.serviceType) return true;
    return a.serviceType === b.serviceType;
  }
  function readerValidateConfirmation(item, conf) {
    if (!conf || (conf.status !== 'valid' && conf.status !== 'success')) {
      return { ok: false, reason: 'status' };
    }
    var confirmedCode = readerNormalizeCode(conf.credential_code || '');
    if (!confirmedCode || confirmedCode !== item.code) return { ok: false, reason: 'credential_code' };
    if (!conf.service_type || conf.service_type !== item.chosenService) {
      return { ok: false, reason: 'service_type' };
    }
    var redeemedAt = conf.redeemed_at ? new Date(conf.redeemed_at) : null;
    if (!redeemedAt || isNaN(redeemedAt.getTime())) return { ok: false, reason: 'redeemed_at' };
    return { ok: true, credentialCode: confirmedCode, serviceType: conf.service_type, redeemedAt: conf.redeemed_at };
  }

  function resolvePhotoUrl(client, estId, photoItem) {
    if (global.GPPartnerCore && typeof global.GPPartnerCore.resolvePhotoUrl === 'function') {
      return global.GPPartnerCore.resolvePhotoUrl(client, estId, photoItem);
    }
    if (!photoItem) return '';
    if (global.GPRoomInventory && typeof global.GPRoomInventory.imageUrl === 'function') {
      return global.GPRoomInventory.imageUrl(client, estId, photoItem);
    }
    var val = typeof photoItem === 'string' ? photoItem : (photoItem.value || photoItem.url || photoItem.path || '');
    if (!val) return '';
    if (/^https?:\/\//i.test(val) || val.indexOf('data:') === 0) return val;
    var baseUrl = (global.GPAuth && global.GPAuth.SUPABASE_URL) || 'https://dsiyqphktrpjohzpixyx.supabase.co';
    return baseUrl + '/storage/v1/object/public/event-media/' + val.replace(/^\/+/, '');
  }

  function formatScheduleDay(dayObj, label) {
    if (!dayObj || typeof dayObj !== 'object') return label + ': Não informado';
    if (dayObj.open === false) return label + ': Fechado';
    var parts = [];
    if (dayObj.shift1_start && dayObj.shift1_end) {
      parts.push(dayObj.shift1_start + ' às ' + dayObj.shift1_end);
    }
    if (dayObj.shift2_start && dayObj.shift2_end) {
      parts.push(dayObj.shift2_start + ' às ' + dayObj.shift2_end);
    }
    return label + ': ' + (parts.length ? parts.join(' e ') : 'Aberto');
  }

  function renderHeroAndPhotos(client, est) {
    var rawType = String(est.establishment_type || 'outros').toLowerCase();
    var typeEl = document.getElementById('est-area-type');
    var nameEl = document.getElementById('est-area-name');
    var statusEl = document.getElementById('est-area-status');
    var editBtn = document.getElementById('btn-edit-establishment');

    if (typeEl) typeEl.textContent = TYPE_LABELS[rawType] || 'Estabelecimento';
    if (nameEl) nameEl.textContent = est.display_name || 'Estabelecimento';
    if (statusEl) {
      var stInfo = STATUS_MAP[est.status] || { label: est.status || '—', cls: 'gp-status--pending' };
      statusEl.textContent = stInfo.label;
      statusEl.className = 'gp-status-text ' + stInfo.cls;
    }
    if (editBtn) {
      editBtn.href = '../cadastro-estabelecimento/index.html?id=' + encodeURIComponent(est.id);
    }

    var photos = (global.GPPartnerCore && typeof global.GPPartnerCore.normalizePhotoList === 'function')
      ? global.GPPartnerCore.normalizePhotoList(est.photos)
      : (Array.isArray(est.photos) ? est.photos : []);
    var heroWrap = document.getElementById('est-hero-photo-wrap');
    var heroImg = document.getElementById('est-hero-photo-img');
    var heroGlow = document.getElementById('est-hero-photo-glow');

    if (photos.length > 0 && heroWrap && heroImg) {
      var coverUrl = (global.GPPartnerCore && typeof global.GPPartnerCore.getCoverPhotoUrl === 'function')
        ? global.GPPartnerCore.getCoverPhotoUrl(client, est.id, photos)
        : resolvePhotoUrl(client, est.id, photos[0]);
      if (coverUrl) {
        heroImg.src = coverUrl;
        if (heroGlow) heroGlow.style.backgroundImage = 'url("' + coverUrl.replace(/"/g, '\\"') + '")';
        heroWrap.hidden = false;
      }
    }

    var galleryEl = document.getElementById('est-general-photos-container');
    if (galleryEl) {
      if (!photos.length) {
        galleryEl.innerHTML = '<p class="gp-muted">Nenhuma foto cadastrada.</p>';
      } else {
        galleryEl.innerHTML = photos.map(function (p, idx) {
          var url = resolvePhotoUrl(client, est.id, p);
          if (!url) return '';
          var coverLabel = idx === 0 ? '<span class="gp-niche-cover-label">Capa</span>' : '';
          return (
            '<div class="gp-photo-card">' +
              '<img src="' + escapeHtml(url) + '" alt="Foto ' + (idx + 1) + ' do estabelecimento" loading="lazy" class="gp-photo-img">' +
              coverLabel +
            '</div>'
          );
        }).join('');
      }
    }

    var alertBox = document.getElementById('est-curation-alert-box');
    var curList = document.getElementById('niche-curation-list');
    var notes = est.corrections_message || est.review_notes || est.suspension_reason || '';
    if (/\[\d{4}-\d{2}-\d{2}[^\]]*\]|auditoria automatizada|homologação|\bOS\s*\d+|restaurado para|pós-teste|transição interna|auto-curation/i.test(notes)) notes = '';
    // Status só no cabeçalho; mensagem mora na Caixa de entrada.
    if (alertBox) {
      alertBox.hidden = true;
      alertBox.innerHTML = '';
    }
    if (curList) {
      curList.innerHTML = notes
        ? '<div class="gp-info-box"><span class="gp-niche-label">Último parecer</span><p class="gp-muted gp-niche-text">' + escapeHtml(notes) + '</p></div>'
        : '<p class="gp-muted">Nenhum parecer registrado.</p>';
    }
  }

  function renderNicheOverview(est, niche) {
    var op = est.operational_details || {};
    var social = op.social_links || {};
    var cnpj = est.cnpj || op.cnpj || op.cnpj_clean || (op.legal && (op.legal.cnpj || op.legal.cnpj_clean)) || 'Não informado';
    var cadastur = op.cadastur_status === 'nao_possui' ? 'Não possui' : (op.cadastur || 'Não informado');

    var metricsEl = document.getElementById('niche-metrics-grid');
    var detailsEl = document.getElementById('niche-operational-details');
    var contactEl = document.getElementById('niche-contact-details');

    if (niche === 'restaurante') {
      var cuisine = op.cuisine || 'Não informada';
      var seats = op.capacity ? (op.capacity + ' lugares') : 'Não informada';
      var sched = op.event_schedule || {};
      var friTxt = formatScheduleDay(sched.friday, 'Sexta (14/05)');
      var satTxt = formatScheduleDay(sched.saturday, 'Sábado (15/05)');

      if (metricsEl) {
        metricsEl.innerHTML =
          '<article class="gp-card gp-metric-card"><span class="gp-metric-label">Especialidade</span><strong class="gp-metric-value gp-niche-metric-text">' + escapeHtml(cuisine) + '</strong></article>' +
          '<article class="gp-card gp-metric-card"><span class="gp-metric-label">Capacidade</span><strong class="gp-metric-value gp-metric-success">' + escapeHtml(seats) + '</strong></article>' +
          '<article class="gp-card gp-metric-card"><span class="gp-metric-label">CNPJ / MEI</span><strong class="gp-metric-value gp-niche-metric-text gp-niche-metric-text--sm">' + escapeHtml(cnpj) + '</strong></article>' +
          '<article class="gp-card gp-metric-card"><span class="gp-metric-label">CADASTUR</span><strong class="gp-metric-value gp-niche-metric-text gp-niche-metric-text--sm">' + escapeHtml(cadastur) + '</strong></article>';
      }
      if (detailsEl) {
        detailsEl.innerHTML =
          '<div class="gp-form-grid-2">' +
            '<div class="gp-info-box"><span class="gp-niche-label">Horários no evento</span>' +
              '<div class="gp-niche-lines">' + escapeHtml(friTxt) + '<br>' + escapeHtml(satTxt) + '</div>' +
            '</div>' +
            '<div class="gp-info-box"><span class="gp-niche-label">Descrição</span>' +
              '<p class="gp-muted gp-niche-text">' + escapeHtml(est.description || 'Sem descrição cadastrada.') + '</p>' +
            '</div>' +
          '</div>';
      }
    } else if (niche === 'flexboat') {
      var vType = VESSEL_LABELS[op.vessel_type] || op.vessel_type || 'Não informado';
      var vName = op.vessel_name || 'Não informado';
      var pax = op.passenger_capacity ? (op.passenger_capacity + ' passageiros') : 'Não informada';
      var pier = op.pier || 'Não informado';
      var routes = op.routes || 'Não informadas';
      var tours = op.tours || 'Nenhum passeio informado.';

      if (metricsEl) {
        metricsEl.innerHTML =
          '<article class="gp-card gp-metric-card"><span class="gp-metric-label">Embarcação</span><strong class="gp-metric-value gp-niche-metric-text">' + escapeHtml(vType) + '</strong></article>' +
          '<article class="gp-card gp-metric-card"><span class="gp-metric-label">Nome</span><strong class="gp-metric-value gp-niche-metric-text">' + escapeHtml(vName) + '</strong></article>' +
          '<article class="gp-card gp-metric-card"><span class="gp-metric-label">Capacidade</span><strong class="gp-metric-value gp-metric-success">' + escapeHtml(pax) + '</strong></article>' +
          '<article class="gp-card gp-metric-card"><span class="gp-metric-label">Píer</span><strong class="gp-metric-value gp-niche-metric-text gp-niche-metric-text--sm">' + escapeHtml(pier) + '</strong></article>';
      }
      if (detailsEl) {
        detailsEl.innerHTML =
          '<div class="gp-form-grid-2">' +
            '<div class="gp-info-box"><span class="gp-niche-label">Rotas e travessias</span>' +
              '<p class="gp-niche-text gp-niche-text--strong">' + escapeHtml(routes) + '</p>' +
            '</div>' +
            '<div class="gp-info-box"><span class="gp-niche-label">Passeios e atividades</span>' +
              '<p class="gp-muted gp-niche-text">' + escapeHtml(tours) + '</p>' +
            '</div>' +
          '</div>' +
          '<div class="gp-info-box gp-niche-info-gap"><span class="gp-niche-label">Descrição</span>' +
            '<p class="gp-muted gp-niche-text">' + escapeHtml(est.description || 'Sem descrição cadastrada.') + '</p>' +
          '</div>';
      }
    } else {
      var svcType = op.service_type || 'Não informado';
      var hours = op.hours || 'Não informada';

      if (metricsEl) {
        metricsEl.innerHTML =
          '<article class="gp-card gp-metric-card"><span class="gp-metric-label">Serviço</span><strong class="gp-metric-value gp-niche-metric-text">' + escapeHtml(svcType) + '</strong></article>' +
          '<article class="gp-card gp-metric-card"><span class="gp-metric-label">Disponibilidade</span><strong class="gp-metric-value gp-metric-success gp-niche-metric-text">' + escapeHtml(hours) + '</strong></article>' +
          '<article class="gp-card gp-metric-card"><span class="gp-metric-label">CNPJ / MEI</span><strong class="gp-metric-value gp-niche-metric-text gp-niche-metric-text--sm">' + escapeHtml(cnpj) + '</strong></article>' +
          '<article class="gp-card gp-metric-card"><span class="gp-metric-label">CADASTUR</span><strong class="gp-metric-value gp-niche-metric-text gp-niche-metric-text--sm">' + escapeHtml(cadastur) + '</strong></article>';
      }
      if (detailsEl) {
        detailsEl.innerHTML =
          '<div class="gp-info-box"><span class="gp-niche-label">Descrição</span>' +
            '<p class="gp-muted gp-niche-text">' + escapeHtml(est.description || 'Sem descrição cadastrada.') + '</p>' +
          '</div>';
      }
    }

    if (contactEl) {
      var mapsLink = est.maps_url
        ? '<a href="' + escapeHtml(est.maps_url) + '" target="_blank" rel="noopener noreferrer" class="gp-niche-map-link">Ver no mapa</a>'
        : '';
      var socialItems = [
        est.instagram ? 'Instagram: ' + est.instagram : '',
        social.facebook ? 'Facebook: ' + social.facebook : '',
        social.tiktok ? 'TikTok: ' + social.tiktok : '',
        social.website ? 'Site: ' + social.website : ''
      ].filter(Boolean);

      contactEl.innerHTML =
        '<div class="gp-form-grid-2">' +
          '<div class="gp-info-box"><span class="gp-niche-label">Contatos</span>' +
            '<div class="gp-niche-lines">' +
              'WhatsApp: <strong>' + escapeHtml(est.whatsapp || 'Não informado') + '</strong><br>' +
              'E-mail: <strong>' + escapeHtml(est.contact_email || 'Não informado') + '</strong>' +
              (socialItems.length ? '<br><span class="gp-muted">' + escapeHtml(socialItems.join(' • ')) + '</span>' : '') +
            '</div>' +
          '</div>' +
          '<div class="gp-info-box"><span class="gp-niche-label">Documentação</span>' +
            '<div class="gp-niche-lines">' +
              'CNPJ: <strong>' + escapeHtml(cnpj) + '</strong><br>' +
              'CADASTUR: <strong>' + escapeHtml(cadastur) + '</strong>' +
              (mapsLink ? '<br>' + mapsLink : '') +
            '</div>' +
          '</div>' +
        '</div>';
    }
  }

  async function loadAttendanceHistory(client, estId) {
    var listEl = document.getElementById('niche-history-list');
    var countEl = document.getElementById('niche-history-count');
    if (!listEl) return;

    listEl.innerHTML = '<p class="gp-muted">Carregando histórico…</p>';
    try {
      var res = await client.rpc('bdc2027_partner_list_voucher_redemptions', {
        p_establishment_id: estId,
        p_start_date: null,
        p_end_date: null,
        p_service_type: null,
        p_limit: 100
      });
      if (res.error) throw res.error;
      var rows = Array.isArray(res.data) ? res.data : [];
      if (countEl) countEl.textContent = rows.length + (rows.length === 1 ? ' atendimento' : ' atendimentos');

      if (!rows.length) {
        listEl.innerHTML = '<p class="gp-muted">Nenhum atendimento ainda.</p>';
        return;
      }

      listEl.innerHTML = rows.map(function (r) {
        var svcLabel = SERVICE_LABELS[r.service_type] || r.service_type || 'Serviço';
        var detail = (r.metadata && r.metadata.service_detail) || r.service_detail || '';
        return (
          '<div class="gp-niche-history-row">' +
            '<div class="gp-niche-history-main">' +
              '<div class="gp-niche-history-name">' + escapeHtml(r.participant_name || 'Participante') + '</div>' +
              '<div class="gp-niche-history-service">' + escapeHtml(svcLabel) + (detail ? ' — ' + escapeHtml(detail) : '') + '</div>' +
              '<div class="gp-muted gp-niche-history-meta">Credencial: ' + escapeHtml(r.credential_code || '—') + (r.operator_label ? ' · Operador: ' + escapeHtml(r.operator_label) : '') + '</div>' +
            '</div>' +
            '<div class="gp-niche-history-when">' + escapeHtml(formatDateTimeBr(r.redeemed_at)) + '</div>' +
          '</div>'
        );
      }).join('');
    } catch (err) {
      listEl.innerHTML = '<div class="gp-alert gp-alert-danger"><strong>Histórico indisponível.</strong> ' + escapeHtml((err && err.message) || 'Erro inesperado.') + '</div>';
    }
  }

  async function setupNicheVoucherValidator(client, estId, estType, isScannerOnly) {
    var slotEl = document.getElementById('gp-qr-scanner-slot');
    var serviceSelect = document.getElementById('voucher-service-select');
    var btnValidate = document.getElementById('btn-validate-voucher');
    var btnClear = document.getElementById('btn-clear-voucher');
    var codeInput = document.getElementById('voucher-code-input');
    var previewCard = document.getElementById('voucher-preview-card');
    var feedbackBox = document.getElementById('voucher-feedback-box');
    var btnStartCam = document.getElementById('btn-start-camera');
    var btnStopCam = document.getElementById('btn-stop-camera');
    var camViewfinder = document.getElementById('voucher-camera-viewfinder');
    var camPlaceholder = document.getElementById('voucher-camera-placeholder');
    var videoEl = document.getElementById('voucher-video-stream');
    var fileInput = document.getElementById('voucher-file-input');
    var qrCanvasEl = document.getElementById('voucher-qr-canvas');

    if (slotEl) slotEl.hidden = false;
    if (!btnValidate || !codeInput || !feedbackBox) return;
    if (btnValidate.dataset.readerQueueBound === 'true') return;
    btnValidate.dataset.readerQueueBound = 'true';

    var escapeFn = escapeHtml;
    var formatFn = formatDateTimeBr;
    var normalizeCode = readerNormalizeCode;
    var isTransientError = readerIsTransientError;
    var backoffMs = readerBackoffMs;
    var presenceSuppresses = readerPresenceSuppresses;
    var queueItemsConflict = readerQueueItemsConflict;
    var validateConfirmation = readerValidateConfirmation;
    function labelFn(serviceType, row) {
      return (row && row.service_label && row.service_type === serviceType)
        ? row.service_label
        : (SERVICE_LABELS[serviceType] || serviceType || '');
    }
    function needsDetail() { return estType === 'flexboat' || estType === 'outros'; }
    function serviceRequired() { return estType === 'restaurante'; }
    function noServiceMessage() {
      return 'Hoje não há refeição do evento para este restaurante (horário de São Paulo).';
    }

    /* Restaurante: seletor só com as refeições de hoje em
       America/Sao_Paulo. O catálogo do backend manda nos rótulos e
       em quais refeições existem; sem catálogo (rede), valem as
       refeições conhecidas do dia e o backend confere na leitura. */
    var catalogItems = [];
    var catalogLoaded = false;
    var mealWeekday = '';
    function todayMealServices() {
      return readerMealServicesForWeekday(readerSaoPauloParts(new Date()).weekday);
    }
    function renderRestaurantServices() {
      if (!serviceSelect || estType !== 'restaurante') return;
      var parts = readerSaoPauloParts(new Date());
      mealWeekday = parts.weekday;
      var today = readerMealServicesForWeekday(parts.weekday);
      var source = catalogLoaded
        ? catalogItems.filter(function (item) { return today.indexOf(item.service_type) !== -1; })
        : today.map(function (serviceType) {
            return { service_type: serviceType, label: SERVICE_LABELS[serviceType] || serviceType };
          });
      var previous = serviceSelect.value;
      if (!source.length) {
        serviceSelect.innerHTML = '<option value="">Nenhuma refeição hoje</option>';
        serviceSelect.value = '';
        serviceSelect.disabled = true;
      } else {
        serviceSelect.disabled = false;
        serviceSelect.innerHTML = source.map(function (item) {
          return '<option value="' + escapeHtml(item.service_type) + '">' +
            escapeHtml(item.label || SERVICE_LABELS[item.service_type] || item.service_type) + '</option>';
        }).join('');
        var values = source.map(function (item) { return item.service_type; });
        if (values.indexOf(previous) !== -1) {
          serviceSelect.value = previous;
        } else {
          var dinner = values.filter(function (v) { return /_jantar$/.test(v); })[0];
          serviceSelect.value = (parts.hour >= 15 && dinner) ? dinner : values[0];
        }
      }
      syncEnhancedSelect(serviceSelect);
    }
    function preselectedService() {
      if (estType !== 'restaurante' || !serviceSelect) return null;
      var value = serviceSelect.value || '';
      return todayMealServices().indexOf(value) !== -1 ? value : null;
    }
    renderRestaurantServices();
    if (estType === 'restaurante') {
      global.setInterval(function () {
        if (readerSaoPauloParts(new Date()).weekday !== mealWeekday) renderRestaurantServices();
      }, 30000);
    }
    /* Catálogo em segundo plano: não trava a fila nem a digitação,
       e ao chegar preserva o serviço já escolhido pelo operador. */
    (async function loadCatalog() {
      try {
        var timer = null;
        var data = await Promise.race([
          Promise.resolve().then(function () {
            return client.rpc('bdc2027_voucher_service_catalog', { p_establishment_type: estType });
          }),
          new Promise(function (_, reject) {
            timer = setTimeout(function () { reject(new Error('catalog timeout')); }, 8000);
          })
        ]);
        clearTimeout(timer);
        if (data && !data.error && Array.isArray(data.data)) {
          catalogItems = data.data.map(function (item) {
            if (typeof item === 'string') return { service_type: item, label: SERVICE_LABELS[item] || item };
            return item;
          }).filter(function (item) { return item && item.service_type; });
          catalogItems.forEach(function (item) {
            if (item.label) SERVICE_LABELS[item.service_type] = item.label;
          });
          catalogLoaded = true;
          renderRestaurantServices();
        }
      } catch (_) {}
    })();

    /* ==========================================================
       FILA ÚNICA E PERSISTENTE DO LEITOR
       Câmera, digitação e imagem entram na mesma fila, na ordem
       de leitura. Fechar a câmera ou recarregar não apaga nada:
       a fila mora no localStorage deste estabelecimento e retoma
       sozinha. Ambiguidade fica na cabeça da fila até escolher ou
       cancelar; rede transitória tenta de novo com o mesmo
       p_scan_id/p_scanned_at (backend idempotente por leitura).
       ========================================================== */
    var QUEUE_STORAGE_KEY = 'gp-reader-queue:v1:' + String(estId);
    var RPC_TIMEOUT_MS = 15000;
    var queue = loadQueue();
    var queueProcessing = false;
    var queuePaused = false;
    var queueRetryTimer = null;
    var queueProcessTimer = null;
    var queueOk = 0;
    var queueErrors = 0;
    var storageWarned = false;
    var historyReloadTimer = null;
    var activeStream = null;
    var cameraStarting = false;
    var cameraGeneration = 0;
    var scanTimer = null;
    var barcodeDetector = null;
    var barcodeDetectorFailed = false;
    var presentCodes = {};
    var imageInFlight = false;
    var liveBox = null;
    var btnPauseCam = null;

    if (camViewfinder && !document.getElementById('voucher-live-box')) {
      liveBox = document.createElement('div');
      liveBox.id = 'voucher-live-box';
      liveBox.className = 'gp-reader-live';
      liveBox.setAttribute('role', 'status');
      liveBox.setAttribute('aria-live', 'polite');
      liveBox.innerHTML = '<strong data-live-title>Leitor pronto</strong>' +
        '<span data-live-detail>Abra a câmera ou informe o código.</span>' +
        '<span data-live-count>0 registrados · 0 recusados · 0 na fila</span>';
      camViewfinder.appendChild(liveBox);
      btnPauseCam = document.createElement('button');
      btnPauseCam.type = 'button';
      btnPauseCam.id = 'btn-pause-camera';
      btnPauseCam.className = 'gp-btn gp-btn-ghost gp-btn-pause-camera';
      btnPauseCam.textContent = 'Pausar';
      camViewfinder.appendChild(btnPauseCam);
    } else {
      liveBox = document.getElementById('voucher-live-box');
      btnPauseCam = document.getElementById('btn-pause-camera');
    }

    function newScanId() {
      try {
        if (global.crypto && typeof global.crypto.randomUUID === 'function') return global.crypto.randomUUID();
      } catch (_) {}
      return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, function (c) {
        var r = Math.random() * 16 | 0;
        var v = c === 'x' ? r : (r & 0x3 | 0x8);
        return v.toString(16);
      });
    }
    function sanitizeQueueItem(raw) {
      if (!raw || typeof raw !== 'object') return null;
      var code = normalizeCode(raw.code || '');
      if (!code) return null;
      var scannedAt = raw.scannedAt && !isNaN(new Date(raw.scannedAt).getTime())
        ? new Date(raw.scannedAt).toISOString() : new Date().toISOString();
      var state = ['queued','awaiting_choice','retry_wait','failed'].indexOf(raw.state) !== -1
        ? raw.state : 'queued';
      var preview = raw.preview && typeof raw.preview === 'object' ? raw.preview : null;
      if (state === 'awaiting_choice' && !preview) state = 'queued';
      return {
        scanId: String(raw.scanId || newScanId()),
        code: code,
        serviceType: raw.serviceType || null,
        chosenService: raw.chosenService || null,
        detail: raw.detail || null,
        source: raw.source || 'manual',
        scannedAt: scannedAt,
        state: state,
        attempts: Math.max(0, Number(raw.attempts) || 0),
        nextAttemptAt: Math.max(0, Number(raw.nextAttemptAt) || 0),
        preview: preview,
        lastError: raw.lastError || null,
        failedStage: raw.failedStage || null
      };
    }
    function loadQueue() {
      try {
        var raw = global.localStorage && global.localStorage.getItem(QUEUE_STORAGE_KEY);
        var parsed = raw ? JSON.parse(raw) : [];
        if (!Array.isArray(parsed)) return [];
        var seen = {};
        return parsed.map(sanitizeQueueItem).filter(function (item) {
          if (!item || seen[item.scanId]) return false;
          seen[item.scanId] = true;
          return true;
        }).slice(0, 500);
      } catch (_) {
        return [];
      }
    }
    function persistQueue() {
      try {
        if (!global.localStorage) throw new Error('localStorage indisponível');
        if (queue.length) global.localStorage.setItem(QUEUE_STORAGE_KEY, JSON.stringify(queue));
        else global.localStorage.removeItem(QUEUE_STORAGE_KEY);
        return true;
      } catch (_) {
        if (!storageWarned) {
          storageWarned = true;
          showFeedback('warning', '<strong>Fila só nesta tela.</strong><br>Este aparelho não deixou salvar a fila; não recarregue até ela zerar.');
        }
        return false;
      }
    }
    function headItem() { return queue.length ? queue[0] : null; }
    function removeQueueItem(scanId) {
      queue = queue.filter(function (item) { return item.scanId !== scanId; });
      persistQueue();
    }
    function queueRemainingText() {
      return queue.length ? '<br>' + queue.length + (queue.length === 1 ? ' leitura na fila.' : ' leituras na fila.') : '';
    }
    function showFeedback(kind, html, cancelScanId) {
      if (!feedbackBox) return;
      feedbackBox.hidden = false;
      feedbackBox.className = 'gp-alert gp-alert-' + kind;
      feedbackBox.innerHTML = html + (cancelScanId
        ? ' <button type="button" class="gp-btn gp-btn-ghost gp-btn-sm gp-reader-queue-cancel" data-reader-cancel-queue="' + escapeFn(cancelScanId) + '">Cancelar esta leitura</button>'
        : '');
    }
    function renderLive(title, detail, kind) {
      if (liveBox) {
        var titleEl = liveBox.querySelector('[data-live-title]');
        var detailEl = liveBox.querySelector('[data-live-detail]');
        var countEl = liveBox.querySelector('[data-live-count]');
        if (title && titleEl) titleEl.textContent = title;
        if (detail && detailEl) detailEl.textContent = detail;
        if (countEl) {
          countEl.textContent = queueOk + ' registrado' + (queueOk === 1 ? '' : 's') + ' · ' +
            queueErrors + ' recusado' + (queueErrors === 1 ? '' : 's') + ' · ' +
            queue.length + ' na fila';
        }
        liveBox.classList.toggle('gp-reader-live--ok', kind === 'ok');
        liveBox.classList.toggle('gp-reader-live--error', kind === 'error');
        liveBox.classList.toggle('gp-reader-live--paused', queuePaused || Boolean(headItem() && headItem().state === 'awaiting_choice'));
      }
      if (btnPauseCam) btnPauseCam.textContent = queuePaused ? 'Continuar' : 'Pausar';
    }
    function scanSignal(ok) {
      try { if (navigator.vibrate) navigator.vibrate(ok ? 45 : [70, 45, 70]); } catch (_) {}
    }
    function scheduleHistoryReload() {
            if (isScannerOnly) return;
      if (historyReloadTimer) clearTimeout(historyReloadTimer);
      historyReloadTimer = setTimeout(function () { loadAttendanceHistory(client, estId); }, 700);
    }
    function clearPreviewCard() {
      if (previewCard) {
        previewCard.hidden = true;
        previewCard.innerHTML = '';
        previewCard.dataset.readerScanId = '';
      }
    }
    function rpcWithTimeout(name, params, timeoutMs) {
      var limit = timeoutMs || RPC_TIMEOUT_MS;
      var timer = null;
      var timeout = new Promise(function (_, reject) {
        timer = setTimeout(function () {
          var err = new Error('Tempo esgotado aguardando o servidor.');
          err.transient = true;
          err.code = 'reader_timeout';
          reject(err);
        }, limit);
      });
      var call = Promise.resolve().then(function () { return client.rpc(name, params); });
      return Promise.race([call, timeout]).then(function (res) {
        clearTimeout(timer);
        if (res && res.error) {
          var rpcErr = new Error(res.error.message || res.error.details || 'O servidor recusou a operação.');
          rpcErr.code = res.error.code;
          rpcErr.status = res.error.status || res.status;
          rpcErr.details = res.error.details;
          throw rpcErr;
        }
        return res ? res.data : null;
      }, function (err) {
        clearTimeout(timer);
        throw err;
      });
    }
    function firstRow(data) {
      return Array.isArray(data) ? data[0] : data;
    }
    function uncertainError(message) {
      var err = new Error(message);
      err.transient = true;
      err.uncertain = true;
      return err;
    }
    function sanitizeOptions(row) {
      var opts = row && Array.isArray(row.service_options) ? row.service_options : [];
      return opts.filter(function (o) { return o && o.service_type; }).map(function (o) {
        return {
          service_type: String(o.service_type),
          label: o.label || labelFn(o.service_type),
          available: o.available === true,
          reason: o.reason || null,
          already_redeemed_at: o.already_redeemed_at || null
        };
      });
    }
    function snapshotPreview(row, code) {
      return {
        participant_name: row.participant_name || null,
        credential_code: normalizeCode(row.credential_code || code),
        establishment_name: row.establishment_name || null,
        service_type: row.service_type || null,
        service_label: row.service_label || null,
        service_options: sanitizeOptions(row)
      };
    }
    function renderChoiceCard(item) {
      if (!previewCard || !item || !item.preview) return;
      var preservedRadio = null;
      var preservedDetail = null;
      if (previewCard.dataset.readerScanId === item.scanId && !previewCard.hidden) {
        var currentRadio = previewCard.querySelector('input[name="preview-service-radio"]:checked');
        if (currentRadio) preservedRadio = currentRadio.value;
        var currentDetail = previewCard.querySelector('#voucher-service-detail');
        if (currentDetail) preservedDetail = currentDetail.value;
      }
      var row = item.preview;
      var opts = Array.isArray(row.service_options) ? row.service_options : [];
      var available = opts.filter(function (o) { return o.available === true; });
      var detailNeeded = needsDetail();
      var fixedService = null;
      if (!opts.length && row.service_type) fixedService = row.service_type;
      if (detailNeeded && available.length === 1 && opts.length === 1) fixedService = available[0].service_type;

      var choiceHtml = '';
      if (fixedService) {
        choiceHtml = '<div class="gp-voucher-preview-service">' +
          escapeFn(labelFn(fixedService, row)) + '</div>';
      } else if (opts.length) {
        choiceHtml = '<div class="gp-niche-preview-choice">' +
          '<span class="gp-label gp-niche-preview-choice-label">Atendimento a confirmar</span>' +
          '<div class="gp-niche-preview-options">' +
          opts.map(function (o) {
            var note = o.available
              ? '<span class="gp-niche-option-state gp-niche-option-state--ok">Disponível</span>'
              : '<span class="gp-niche-option-state gp-niche-option-state--off">' +
                escapeFn(o.reason || (o.already_redeemed_at ? 'Já utilizado em ' + formatFn(o.already_redeemed_at) : 'Indisponível')) + '</span>';
            return '<label class="gp-niche-preview-option' + (o.available ? '' : ' is-unavailable') + '">' +
              '<span class="gp-niche-preview-option-main">' +
              '<input type="radio" name="preview-service-radio" value="' + escapeFn(o.service_type) + '"' +
              (o.available ? '' : ' disabled') + '>' +
              '<strong>' + escapeFn(o.label || labelFn(o.service_type)) + '</strong></span>' + note + '</label>';
          }).join('') + '</div></div>';
      }
      var detailHtml = detailNeeded
        ? '<div class="gp-field gp-niche-preview-detail">' +
          '<label class="gp-label" for="voucher-service-detail">Detalhe <span class="gp-label-note">(opcional)</span></label>' +
          '<input type="text" id="voucher-service-detail" class="gp-input" maxlength="160" value="' + escapeFn(item.detail || '') + '" placeholder="Ex.: water bike, caiaque, táxi boat…"></div>'
        : '';
      var behind = queue.length - 1;
      previewCard.hidden = false;
      previewCard.dataset.readerScanId = item.scanId;
      previewCard.innerHTML =
        '<div class="gp-voucher-preview-eyebrow">Escolha para continuar a fila</div>' +
        '<div class="gp-voucher-preview-name">' + escapeFn(row.participant_name || 'Participante') + '</div>' +
        '<div class="gp-voucher-preview-code">Credencial: ' + escapeFn(row.credential_code || item.code) + '</div>' +
        '<div class="gp-voucher-preview-meta">Lido em ' + escapeFn(formatFn(item.scannedAt)) +
        (behind > 0 ? ' · ' + behind + (behind === 1 ? ' leitura aguardando atrás' : ' leituras aguardando atrás') : '') + '</div>' +
        choiceHtml + detailHtml +
        '<div class="gp-voucher-preview-actions">' +
        '<button type="button" class="gp-btn gp-btn-primary" data-reader-confirm-choice' +
        (fixedService ? '' : ' disabled') + '>Confirmar Atendimento</button>' +
        '<button type="button" class="gp-btn gp-btn-ghost" data-reader-cancel-choice>Cancelar leitura</button>' +
        '</div>';
      if (preservedRadio) {
        var radios = previewCard.querySelectorAll('input[name="preview-service-radio"]');
        Array.prototype.forEach.call(radios, function (radio) {
          if (radio.value === preservedRadio && !radio.disabled) radio.checked = true;
        });
        var confirmBtn = previewCard.querySelector('[data-reader-confirm-choice]');
        if (confirmBtn && previewCard.querySelector('input[name="preview-service-radio"]:checked')) {
          confirmBtn.disabled = false;
        }
      }
      if (preservedDetail !== null) {
        var detailEl = previewCard.querySelector('#voucher-service-detail');
        if (detailEl) detailEl.value = preservedDetail;
      }
      renderLive('Escolha o atendimento', item.code + ' · fila aguardando esta escolha.');
    }
    function renderFailedCard(item) {
      if (!previewCard || !item) return;
      var behind = queue.length - 1;
      previewCard.hidden = false;
      previewCard.innerHTML =
        '<div class="gp-voucher-preview-eyebrow">Leitura não concluída</div>' +
        '<div class="gp-voucher-preview-name">' + escapeFn(item.code) + '</div>' +
        '<div class="gp-voucher-preview-service">' +
        escapeFn(labelFn(item.chosenService || item.serviceType) || 'Serviço a definir') + '</div>' +
        '<div class="gp-voucher-preview-meta">Lido em ' + escapeFn(formatFn(item.scannedAt)) +
        (behind > 0 ? ' · ' + behind + (behind === 1 ? ' leitura aguardando atrás' : ' leituras aguardando atrás') : '') + '</div>' +
        '<p class="gp-muted">' + escapeFn(item.lastError || 'O servidor não confirmou esta leitura.') + '</p>' +
        '<div class="gp-voucher-preview-actions">' +
        '<button type="button" class="gp-btn gp-btn-primary" data-reader-retry-failed>Tentar de novo</button>' +
        '<button type="button" class="gp-btn gp-btn-ghost" data-reader-cancel-choice>Cancelar leitura</button>' +
        '</div>';
      renderLive('Leitura aguardando decisão', item.code + ' · tente de novo ou cancele para a fila andar.', 'error');
    }
    function renderHeadCard() {
      var item = headItem();
      if (item && item.state === 'awaiting_choice') { renderChoiceCard(item); return true; }
      if (item && item.state === 'failed') { renderFailedCard(item); return true; }
      clearPreviewCard();
      return false;
    }
    function terminalRefusal(item, row, fallbackMessage) {
      var status = row && row.status;
      var kind = status === 'duplicate' || status === 'already_redeemed' ? 'warning' : 'danger';
      var title = status === 'duplicate' || status === 'already_redeemed'
        ? 'Voucher já utilizado'
        : status === 'wrong_establishment' ? 'Outro estabelecimento'
        : status === 'wrong_category' ? 'Serviço de outro estabelecimento'
        : status === 'unauthorized' ? 'Sem direito a este serviço'
        : 'Voucher recusado';
      removeQueueItem(item.scanId);
      queueErrors += 1;
      scanSignal(false);
      var attempted = item.chosenService || item.serviceType || (row && row.service_type);
      showFeedback(kind,
        '<strong>✕ ' + escapeFn(title) + '</strong>' +
        (row && row.participant_name ? '<br>Participante: <strong>' + escapeFn(row.participant_name) + '</strong>' : '') +
        '<br>Credencial: ' + escapeFn(item.code) +
        (attempted ? '<br>Serviço: ' + escapeFn(labelFn(attempted, row)) : '') +
        '<br>' + escapeFn((row && row.message) || fallbackMessage || 'Não foi possível registrar.') +
        (row && (row.already_redeemed_at || row.redeemed_at)
          ? '<br>Utilizado em: ' + escapeFn(formatFn(row.already_redeemed_at || row.redeemed_at)) : '') +
        (row && row.operator_label ? '<br>Operador: ' + escapeFn(row.operator_label) : '') +
        queueRemainingText());
      renderLive('✕ ' + title, item.code + ' · próximo QR Code.', 'error');
      renderHeadCard();
    }
    function scheduleProcess(delay) {
      if (queueProcessTimer) clearTimeout(queueProcessTimer);
      queueProcessTimer = setTimeout(function () {
        queueProcessTimer = null;
        processQueue();
      }, Math.max(0, delay || 0));
    }
    function scheduleRetry(item) {
      if (queueRetryTimer) clearTimeout(queueRetryTimer);
      var wait = Math.max(0, (item.nextAttemptAt || 0) - Date.now());
      queueRetryTimer = setTimeout(function () {
        queueRetryTimer = null;
        processQueue();
      }, wait);
      return wait;
    }
    async function processQueue() {
      if (queueProcessing) return;
      var item = headItem();
      if (!item) { renderLive(); return; }
      if (item.state === 'awaiting_choice' || item.state === 'failed') {
        renderHeadCard();
        return;
      }
      if (queuePaused) {
        renderLive('Leitura pausada', queue.length + (queue.length === 1 ? ' leitura na fila · toque em Continuar.' : ' leituras na fila · toque em Continuar.'));
        return;
      }
      if (item.state === 'retry_wait' && item.nextAttemptAt > Date.now()) {
        var waitMs = scheduleRetry(item);
        showFeedback('warning',
          '<strong>Sem confirmação ainda.</strong><br>' + escapeFn(item.code) +
          ' continua na fila e tenta de novo em ' + Math.max(1, Math.ceil(waitMs / 1000)) + 's.' +
          queueRemainingText(), item.scanId);
        renderLive('Aguardando nova tentativa', item.code + ' · continua na fila.');
        return;
      }

      queueProcessing = true;
      item.state = 'queued';
      persistQueue();
      renderLive('Registrando…', item.code + (item.chosenService || item.serviceType
        ? ' · ' + labelFn(item.chosenService || item.serviceType) : ''));
      try {
        if (!item.chosenService) {
          var previewData = await rpcWithTimeout('bdc2027_partner_preview_voucher', {
            p_credential_code: item.code,
            p_establishment_id: estId,
            p_service_type: item.serviceType || null,
            p_device: 'web-scanner-queue'
          });
          var row = firstRow(previewData);
          if (!row || !row.status) throw uncertainError('Resposta inválida do servidor ao conferir o voucher.');
          item.preview = snapshotPreview(row, item.code);
          persistQueue();

          if (row.status !== 'ok' && row.status !== 'service_required') {
            if (['duplicate','already_redeemed','already_used','used','wrong_establishment','wrong_category','wrong_service','unauthorized','not_authorized','not_eligible','ineligible','blocked','suspended','denied','refused','service_unavailable','not_found','invalid','expired','cancelled'].indexOf(row.status) !== -1) {
              terminalRefusal(item, row);
              return;
            }
            throw uncertainError(row.message || 'Resposta inesperada do servidor ao conferir o voucher.');
          }

          var opts = item.preview.service_options;
          var available = opts.filter(function (o) { return o.available === true; });
          var chosen = null;
          if (item.serviceType) {
            var requested = opts.filter(function (o) { return o.service_type === item.serviceType; })[0];
            if (requested && !requested.available) {
              terminalRefusal(item, {
                status: requested.already_redeemed_at ? 'already_redeemed' : 'unauthorized',
                participant_name: row.participant_name,
                service_type: item.serviceType,
                message: requested.reason || 'Este serviço não está disponível para esta credencial.',
                already_redeemed_at: requested.already_redeemed_at
              });
              return;
            }
            if (row.service_type && row.service_type !== item.serviceType) {
              terminalRefusal(item, {
                status: 'wrong_category',
                participant_name: row.participant_name,
                service_type: item.serviceType,
                message: 'O servidor devolveu outro serviço; nada foi registrado no serviço trocado.'
              });
              return;
            }
            chosen = item.serviceType;
          } else if (needsDetail()) {
            if (!opts.length && !row.service_type) throw uncertainError('O servidor não informou o atendimento disponível.');
            if (opts.length && !available.length) {
              terminalRefusal(item, {
                status: 'unauthorized', participant_name: row.participant_name,
                message: 'Nenhum atendimento disponível para esta credencial neste estabelecimento.'
              });
              return;
            }
            item.state = 'awaiting_choice';
            persistQueue();
            renderChoiceCard(item);
            showFeedback('warning', '<strong>Escolha o atendimento abaixo.</strong><br>' +
              escapeFn(item.code) + ' fica na fila até confirmar ou cancelar.' + queueRemainingText());
            return;
          } else if (available.length === 1 && (!row.service_type || row.service_type === available[0].service_type)) {
            chosen = available[0].service_type;
          } else if (!opts.length && row.service_type) {
            chosen = row.service_type;
          } else if (opts.length && !available.length) {
            terminalRefusal(item, {
              status: 'unauthorized', participant_name: row.participant_name,
              message: 'Nenhum atendimento disponível para esta credencial neste estabelecimento.'
            });
            return;
          } else {
            item.state = 'awaiting_choice';
            persistQueue();
            renderChoiceCard(item);
            showFeedback('warning', '<strong>Escolha o atendimento abaixo.</strong><br>' +
              escapeFn(item.code) + ' fica na fila até confirmar ou cancelar.' + queueRemainingText());
            return;
          }
          item.chosenService = chosen;
          persistQueue();
        }

        var confirmData = await rpcWithTimeout('bdc2027_partner_confirm_voucher', {
          p_credential_code: item.code,
          p_establishment_id: estId,
          p_service_type: item.chosenService,
          p_device: item.source === 'camera' ? 'web-scanner-continuous' : 'web-scanner',
          p_service_detail: item.detail || null,
          p_scan_id: item.scanId,
          p_scanned_at: item.scannedAt
        });
        var conf = firstRow(confirmData);
        if (!conf || !conf.status) throw uncertainError('Resposta inválida do servidor ao confirmar; a leitura continua na fila.');
        if (conf.status === 'service_required') {
          item.preview = snapshotPreview(conf, item.code);
          if (item.preview.service_options.length) {
            item.chosenService = null;
            item.state = 'awaiting_choice';
            persistQueue();
            renderChoiceCard(item);
            showFeedback('warning', '<strong>Escolha o atendimento abaixo.</strong><br>' +
              escapeFn(item.code) + ' continua na fila.' + queueRemainingText());
          } else {
            item.state = 'failed';
            item.failedStage = 'confirm_service_required';
            item.lastError = conf.message || 'O servidor pediu a escolha do serviço sem listar as opções.';
            persistQueue();
            renderFailedCard(item);
          }
          return;
        }
        if (conf.status !== 'valid' && conf.status !== 'success') {
          if (['duplicate','already_redeemed','already_used','used','wrong_establishment','wrong_category','wrong_service','unauthorized','not_authorized','not_eligible','ineligible','blocked','suspended','denied','refused','service_unavailable','not_found','invalid','expired','cancelled'].indexOf(conf.status) !== -1) {
            terminalRefusal(item, conf);
            return;
          }
          throw uncertainError(conf.message || 'Resposta inesperada do servidor ao confirmar; a leitura continua na fila.');
        }
        var checked = validateConfirmation(item, conf);
        if (!checked.ok) {
          throw uncertainError('O servidor respondeu sucesso sem confirmar código, serviço e horário desta leitura; ela continua na fila para conferir com o mesmo registro.');
        }

        var participantName = conf.participant_name || (item.preview && item.preview.participant_name) || 'Participante';
        var confirmedLabel = conf.service_label || labelFn(checked.serviceType, conf);
        var confirmedDetail = conf.service_detail || '';
        removeQueueItem(item.scanId);
        queueOk += 1;
        scanSignal(true);
        showFeedback('success',
          '<strong>✓ Registrado: ' + escapeFn(participantName) + '</strong>' +
          '<br>Credencial: ' + escapeFn(checked.credentialCode) +
          '<br>Serviço: ' + escapeFn(confirmedLabel) + (confirmedDetail ? ' — ' + escapeFn(confirmedDetail) : '') +
          '<br>Horário: ' + escapeFn(formatFn(checked.redeemedAt)) +
          queueRemainingText());
        renderLive('✓ Registrado: ' + participantName,
          checked.credentialCode + ' · ' + confirmedLabel + ' · próximo QR Code.', 'ok');
        scheduleHistoryReload();
        renderHeadCard();
      } catch (err) {
        var current = headItem();
        if (!current || current.scanId !== item.scanId) return;
        if (isTransientError(err) && !(err.uncertain && item.attempts >= 5)) {
          item.attempts += 1;
          item.state = 'retry_wait';
          item.nextAttemptAt = Date.now() + backoffMs(item.attempts);
          item.lastError = (err && err.message) || 'Falha de comunicação.';
          persistQueue();
          scanSignal(false);
          var waitSec = Math.max(1, Math.ceil((item.nextAttemptAt - Date.now()) / 1000));
          showFeedback('warning',
            '<strong>Ainda não confirmado.</strong><br>' + escapeFn(item.code) +
            ' continua salvo na fila e tenta de novo em ' + waitSec + 's. Não precisa ler de novo.' +
            queueRemainingText(), item.scanId);
          renderLive('Aguardando nova tentativa', item.code + ' · continua na fila.', 'error');
          scheduleRetry(item);
        } else {
          item.state = 'failed';
          item.failedStage = item.chosenService ? 'confirm' : 'preview';
          item.lastError = (err && err.message) || 'Falha de comunicação.';
          persistQueue();
          scanSignal(false);
          showFeedback('danger',
            '<strong>Leitura não concluída.</strong><br>' + escapeFn(item.code) +
            ' continua na fila: tente de novo ou cancele no cartão abaixo.' + queueRemainingText());
          renderFailedCard(item);
          if (typeof global._gpVerifyLiveAccess === 'function' &&
              (String((err && err.code) || '') === '42501' || /permiss|autoriz|revog|desativ/i.test(String((err && err.message) || '')))) {
            global._gpVerifyLiveAccess();
          }
        }
      } finally {
        queueProcessing = false;
        renderLive();
        var next = headItem();
        if (next && next.state === 'queued' && !queuePaused) scheduleProcess(0);
      }
    }
    function enqueueCode(rawValue, source, scannedAt) {
      var code = normalizeCode(rawValue);
      if (!code) {
        showFeedback('danger', '<strong>Informe ou escaneie o código do voucher.</strong>');
        return false;
      }
      var serviceType = preselectedService();
      if (serviceRequired() && !serviceType) {
        showFeedback('warning', '<strong>Nenhum serviço disponível agora.</strong><br>' + noServiceMessage());
        renderLive('Nenhum serviço disponível agora', noServiceMessage(), 'error');
        return false;
      }
      var candidate = { code: code, serviceType: serviceType };
      var duplicate = queue.filter(function (item) { return queueItemsConflict(item, candidate); })[0];
      if (duplicate) {
        showFeedback('warning', '<strong>Já está na fila.</strong><br>' + escapeFn(code) +
          (duplicate.state === 'awaiting_choice' ? ' aguarda a escolha abaixo.' : ' não precisa ler de novo.') +
          queueRemainingText());
        renderHeadCard();
        return false;
      }
      if (queue.length >= 500) {
        showFeedback('danger', '<strong>Fila cheia.</strong><br>Resolva as leituras aguardando antes de ler mais.');
        return false;
      }
      var item = {
        scanId: newScanId(),
        code: code,
        serviceType: serviceType || null,
        chosenService: null,
        detail: null,
        source: source || 'manual',
        scannedAt: scannedAt || new Date().toISOString(),
        state: 'queued',
        attempts: 0,
        nextAttemptAt: 0,
        preview: null,
        lastError: null,
        failedStage: null
      };
      queue.push(item);
      var saved = persistQueue();
      if (codeInput) codeInput.value = code;
      var head = headItem();
      if (head && head.state === 'awaiting_choice' && head.scanId !== item.scanId) {
        showFeedback('info', '<strong>Na fila: ' + escapeFn(code) + '</strong><br>A escolha anterior continua abaixo.' + queueRemainingText());
        renderChoiceCard(head);
      } else if (queuePaused) {
        showFeedback('info', '<strong>Na fila: ' + escapeFn(code) + '</strong><br>Leitura pausada; registra ao continuar.' + queueRemainingText());
      } else if (saved) {
        showFeedback('info', '<strong>Na fila: ' + escapeFn(code) + '</strong>' + queueRemainingText());
      }
      renderLive('Na fila: ' + code, queuePaused ? 'Pausado · registra ao continuar.' : 'Registrando um por um.');
      scheduleProcess(0);
      return true;
    }
    function handleCameraCode(rawValue) {
      var code = normalizeCode(rawValue);
      if (!code) return false;
      var now = Date.now();
      var lastSeen = presentCodes[code] || 0;
      presentCodes[code] = now;
      Object.keys(presentCodes).forEach(function (key) {
        if (now - presentCodes[key] > 30000) delete presentCodes[key];
      });
      /* O mesmo QR parado nunca redispara — nem depois de trocar o
         serviço, nem pausando/continuando. Só volta a valer depois
         de sair do quadro por pelo menos 2,5s. */
      if (presenceSuppresses(lastSeen, now)) return false;
      if (queuePaused) {
        renderLive('Leitura pausada', code + ' no quadro · retire e apresente de novo ao continuar.');
        return false;
      }
      return enqueueCode(code, 'camera', new Date(now).toISOString());
    }
    function cancelQueueItem(scanId, message) {
      var item = queue.filter(function (entry) { return entry.scanId === scanId; })[0];
      if (!item) return;
      if (queueProcessing && headItem() && headItem().scanId === scanId) {
        showFeedback('warning', '<strong>Registrando agora.</strong><br>Aguarde a resposta antes de cancelar ' + escapeFn(item.code) + '.');
        return;
      }
      removeQueueItem(scanId);
      clearPreviewCard();
      showFeedback('info', '<strong>' + escapeFn(message || 'Leitura cancelada.') + '</strong><br>' +
        escapeFn(item.code) + ' saiu da fila.' + queueRemainingText());
      renderLive('Leitura cancelada', item.code + ' · fila continua.');
      renderHeadCard();
      scheduleProcess(0);
    }
    function toggleQueuePause() {
      if (!activeStream) return;
      queuePaused = !queuePaused;
      if (queuePaused) {
        renderLive('Leitura pausada', queueProcessing
          ? 'Termina a leitura atual e para; o restante fica na fila.'
          : 'Toque em Continuar para voltar a ler. A fila fica salva.');
        showFeedback('info', '<strong>Leitura pausada.</strong>' + queueRemainingText());
      } else {
        renderLive('Câmera aberta · lendo um por um', 'Retire o QR do quadro e apresente o próximo.');
        scheduleProcess(0);
      }
    }

    /* ---------- Câmera com guarda de corrida ---------- */
    function stopCameraStream(reason) {
      cameraGeneration += 1;
      if (scanTimer) { clearTimeout(scanTimer); scanTimer = null; }
      if (activeStream) {
        activeStream.getTracks().forEach(function (track) {
          try { track.stop(); } catch (_) {}
        });
        activeStream = null;
      }
      cameraStarting = false;
      queuePaused = false;
      presentCodes = {};
      if (videoEl) {
        try { videoEl.pause(); } catch (_) {}
        videoEl.srcObject = null;
      }
      if (camViewfinder) camViewfinder.hidden = true;
      if (camPlaceholder) camPlaceholder.hidden = false;
      if (btnStartCam) btnStartCam.disabled = false;
      renderLive();
      if (reason === 'track-ended') {
        showFeedback('warning', '<strong>Câmera encerrada.</strong><br>A fila continua salva e registrando.' + queueRemainingText());
      }
      /* Fechar a câmera não apaga nem trava a fila. */
      scheduleProcess(0);
    }
    function decodeWithJsQr(source, sourceWidth, sourceHeight) {
      if (typeof global.jsQR !== 'function' || !sourceWidth || !sourceHeight) return '';
      var canvas = qrCanvasEl || document.createElement('canvas');
      var scale = Math.min(1, 960 / Math.max(sourceWidth, sourceHeight));
      canvas.width = Math.max(1, Math.round(sourceWidth * scale));
      canvas.height = Math.max(1, Math.round(sourceHeight * scale));
      var ctx = canvas.getContext('2d', { willReadFrequently: true });
      if (!ctx) return '';
      ctx.drawImage(source, 0, 0, canvas.width, canvas.height);
      var imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
      var found = global.jsQR(imageData.data, canvas.width, canvas.height, { inversionAttempts: 'attemptBoth' });
      return found && found.data ? String(found.data) : '';
    }
    function scheduleScan(generation, delay) {
      if (generation !== cameraGeneration || !activeStream) return;
      if (scanTimer) clearTimeout(scanTimer);
      scanTimer = setTimeout(function () { scanCameraFrame(generation); }, delay);
    }
    async function scanCameraFrame(generation) {
      if (generation !== cameraGeneration || !activeStream) return;
      if (!videoEl || videoEl.readyState < 2 || !videoEl.videoWidth) {
        scheduleScan(generation, 180);
        return;
      }
      var decoded = '';
      if (barcodeDetector && !barcodeDetectorFailed) {
        try {
          var detectPromise = barcodeDetector.detect(videoEl);
          var codes = await Promise.race([
            detectPromise,
            new Promise(function (_, reject) {
              setTimeout(function () { reject(new Error('detector timeout')); }, 1800);
            })
          ]);
          if (codes && codes.length && codes[0].rawValue) decoded = String(codes[0].rawValue);
        } catch (_) {
          barcodeDetectorFailed = true;
          barcodeDetector = null;
        }
      }
      if (!decoded && generation === cameraGeneration && activeStream) {
        try { decoded = decodeWithJsQr(videoEl, videoEl.videoWidth, videoEl.videoHeight); } catch (_) {}
      }
      if (generation !== cameraGeneration || !activeStream) return;
      if (decoded) handleCameraCode(decoded);
      scheduleScan(generation, decoded ? 180 : 240);
    }
    async function createBarcodeDetector(generation) {
      if (barcodeDetectorFailed || typeof global.BarcodeDetector !== 'function') return;
      try {
        if (typeof global.BarcodeDetector.getSupportedFormats === 'function') {
          var formats = await global.BarcodeDetector.getSupportedFormats();
          if (!formats || formats.indexOf('qr_code') === -1) return;
        }
        if (generation !== cameraGeneration || !activeStream) return;
        barcodeDetector = new global.BarcodeDetector({ formats: ['qr_code'] });
      } catch (_) {
        barcodeDetectorFailed = true;
        barcodeDetector = null;
      }
    }
    async function startCameraScanner() {
      if (activeStream || cameraStarting) return;
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        showFeedback('warning', '<strong>Câmera indisponível neste navegador.</strong><br>Digite o código ou envie a imagem do QR.');
        return;
      }
      if (typeof global.BarcodeDetector !== 'function' && typeof global.jsQR !== 'function') {
        showFeedback('warning', '<strong>Leitor de QR indisponível neste navegador.</strong><br>Digite o código do voucher.');
        return;
      }
      cameraStarting = true;
      var generation = ++cameraGeneration;
      if (btnStartCam) btnStartCam.disabled = true;
      var stream = null;
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } },
          audio: false
        });
        if (generation !== cameraGeneration) {
          stream.getTracks().forEach(function (track) { try { track.stop(); } catch (_) {} });
          return;
        }
        activeStream = stream;
        stream.getTracks().forEach(function (track) {
          var onEnded = function () {
            if (activeStream === stream && generation === cameraGeneration) stopCameraStream('track-ended');
          };
          if (typeof track.addEventListener === 'function') track.addEventListener('ended', onEnded);
          else track.onended = onEnded;
        });
        if (videoEl) {
          videoEl.srcObject = stream;
          await videoEl.play();
        }
        if (generation !== cameraGeneration || activeStream !== stream) return;
        cameraStarting = false;
        queuePaused = false;
        presentCodes = {};
        if (camPlaceholder) camPlaceholder.hidden = true;
        if (camViewfinder) camViewfinder.hidden = false;
        renderLive('Câmera aberta · lendo um por um', 'Aponte para o próximo QR Code.');
        createBarcodeDetector(generation);
        scheduleScan(generation, 80);
        scheduleProcess(0);
      } catch (_) {
        if (stream) stream.getTracks().forEach(function (track) { try { track.stop(); } catch (_) {} });
        if (generation === cameraGeneration) {
          cameraStarting = false;
          activeStream = null;
          if (btnStartCam) btnStartCam.disabled = false;
          if (camViewfinder) camViewfinder.hidden = true;
          if (camPlaceholder) camPlaceholder.hidden = false;
          showFeedback('danger', '<strong>Câmera indisponível.</strong><br>Permissão negada ou aparelho sem câmera. Digite o código ou envie a imagem do QR.');
        }
      }
    }

    /* ---------- Imagem do QR: mesma fila, erro visível ---------- */
    async function handleQrImage(file) {
      if (!file || imageInFlight) return;
      imageInFlight = true;
      var bitmap = null;
      var objectUrl = null;
      try {
        if (file.type && file.type.indexOf('image/') !== 0) throw new Error('O arquivo enviado não é uma imagem.');
        if (file.size && file.size > 20 * 1024 * 1024) throw new Error('Imagem muito grande; envie uma foto menor do QR Code.');
        var source = null;
        var width = 0;
        var height = 0;
        if (typeof global.createImageBitmap === 'function') {
          bitmap = await global.createImageBitmap(file);
          source = bitmap;
          width = bitmap.width;
          height = bitmap.height;
        } else {
          objectUrl = global.URL.createObjectURL(file);
          source = await new Promise(function (resolve, reject) {
            var img = new Image();
            img.onload = function () { resolve(img); };
            img.onerror = function () { reject(new Error('Não foi possível abrir a imagem.')); };
            img.src = objectUrl;
          });
          width = source.naturalWidth || source.width;
          height = source.naturalHeight || source.height;
        }
        var value = '';
        if (typeof global.BarcodeDetector === 'function') {
          try {
            var detector = new global.BarcodeDetector({ formats: ['qr_code'] });
            var codes = await detector.detect(source);
            if (codes && codes.length && codes[0].rawValue) value = String(codes[0].rawValue);
          } catch (_) {}
        }
        if (!value) value = decodeWithJsQr(source, width, height);
        var code = normalizeCode(value);
        if (!code) {
          showFeedback('danger', '<strong>QR Code não encontrado na imagem.</strong><br>Envie uma imagem mais nítida ou digite o código.');
          return;
        }
        enqueueCode(code, 'image', new Date().toISOString());
      } catch (err) {
        showFeedback('danger', '<strong>Não foi possível ler a imagem.</strong><br>' +
          escapeFn((err && err.message) || 'Tente outra imagem ou digite o código.'));
      } finally {
        imageInFlight = false;
        if (bitmap && typeof bitmap.close === 'function') bitmap.close();
        if (objectUrl && global.URL && global.URL.revokeObjectURL) global.URL.revokeObjectURL(objectUrl);
        if (fileInput) fileInput.value = '';
      }
    }

    /* ---------- Controles ---------- */
    if (btnStartCam) btnStartCam.addEventListener('click', startCameraScanner);
    if (btnStopCam) btnStopCam.addEventListener('click', function () { stopCameraStream('manual'); });
    if (btnPauseCam) btnPauseCam.addEventListener('click', toggleQueuePause);
    if (fileInput) {
      fileInput.addEventListener('change', function () {
        handleQrImage(fileInput.files && fileInput.files[0]);
      });
    }
    if (btnValidate && codeInput) {
      btnValidate.addEventListener('click', function () {
        enqueueCode(codeInput.value, 'manual', new Date().toISOString());
      });
      codeInput.addEventListener('keydown', function (event) {
        if (event.key === 'Enter') {
          event.preventDefault();
          enqueueCode(codeInput.value, 'manual', new Date().toISOString());
        }
      });
    }
    if (btnClear && codeInput) {
      btnClear.addEventListener('click', function () {
        /* Limpar só limpa o campo: nunca apaga fila nem a escolha
           aguardando, senão a fila trava sem cartão para resolver. */
        codeInput.value = '';
        if (fileInput) fileInput.value = '';
        var item = headItem();
        if (item && (item.state === 'awaiting_choice' || item.state === 'failed')) {
          renderHeadCard();
          showFeedback('info', '<strong>Campo limpo.</strong><br>' + escapeFn(item.code) +
            ' continua aguardando sua decisão abaixo.' + queueRemainingText());
        } else if (feedbackBox) {
          feedbackBox.hidden = true;
          feedbackBox.innerHTML = '';
        }
        codeInput.focus();
      });
    }
    if (serviceSelect) {
      serviceSelect.addEventListener('change', function () {
        var label = labelFn(serviceSelect.value);
        if (activeStream) {
          showFeedback('info', '<strong>Próximo serviço: ' + escapeFn(label) + '</strong><br>' +
            'O QR que já está no quadro não registra de novo; retire e apresente o próximo.' + queueRemainingText());
          renderLive('Câmera aberta · ' + label, 'Retire o QR atual do quadro e apresente o próximo.');
        } else {
          renderLive();
        }
        /* Trocar o seletor não muda leitura já enfileirada nem o
           cartão de escolha aberto: cada item guarda o seu serviço. */
        renderHeadCard();
      });
    }
    if (previewCard) {
      previewCard.addEventListener('change', function (event) {
        if (!event.target || event.target.name !== 'preview-service-radio') return;
        var confirmBtn = previewCard.querySelector('[data-reader-confirm-choice]');
        if (confirmBtn) confirmBtn.disabled = !event.target.value;
      });
      previewCard.addEventListener('click', function (event) {
        var target = event.target;
        var actionEl = target && typeof target.closest === 'function'
          ? target.closest('[data-reader-confirm-choice],[data-reader-cancel-choice],[data-reader-retry-failed]')
          : null;
        if (!actionEl) return;
        var item = headItem();
        if (!item) return;
        if (actionEl.hasAttribute('data-reader-cancel-choice')) {
          cancelQueueItem(item.scanId, 'Leitura cancelada.');
          return;
        }
        if (actionEl.hasAttribute('data-reader-retry-failed')) {
          if (item.state !== 'failed') return;
          if (item.failedStage === 'confirm_service_required') item.chosenService = null;
          item.state = 'queued';
          item.attempts = 0;
          item.nextAttemptAt = 0;
          item.lastError = null;
          item.failedStage = null;
          persistQueue();
          clearPreviewCard();
          showFeedback('info', '<strong>Tentando de novo: ' + escapeFn(item.code) + '</strong>' + queueRemainingText());
          scheduleProcess(0);
          return;
        }
        if (item.state !== 'awaiting_choice') return;
        var row = item.preview || {};
        var opts = Array.isArray(row.service_options) ? row.service_options : [];
        var available = opts.filter(function (o) { return o.available === true; });
        var radio = previewCard.querySelector('input[name="preview-service-radio"]:checked');
        var chosen = radio && radio.value ? radio.value : null;
        if (!chosen && needsDetail() && available.length === 1 && opts.length === 1) {
          chosen = available[0].service_type;
        }
        if (!chosen && !opts.length && row.service_type) chosen = row.service_type;
        var chosenOption = opts.filter(function (o) { return o.service_type === chosen; })[0];
        if (!chosen || (chosenOption && !chosenOption.available)) {
          showFeedback('warning', '<strong>Escolha um atendimento disponível.</strong><br>' +
            escapeFn(item.code) + ' continua na fila.');
          return;
        }
        var detailInput = previewCard.querySelector('#voucher-service-detail');
        item.chosenService = chosen;
        item.detail = detailInput ? (detailInput.value || '').trim() || null : item.detail;
        item.state = 'queued';
        item.attempts = 0;
        item.nextAttemptAt = 0;
        persistQueue();
        clearPreviewCard();
        showFeedback('info', queuePaused
          ? '<strong>Escolha salva: ' + escapeFn(item.code) + '</strong><br>Registra ao continuar a leitura.' + queueRemainingText()
          : '<strong>Registrando: ' + escapeFn(item.code) + '</strong>' + queueRemainingText());
        scheduleProcess(0);
      });
    }
    if (feedbackBox) {
      feedbackBox.addEventListener('click', function (event) {
        var target = event.target;
        var cancelEl = target && typeof target.closest === 'function'
          ? target.closest('[data-reader-cancel-queue]') : null;
        if (cancelEl) cancelQueueItem(cancelEl.getAttribute('data-reader-cancel-queue'), 'Leitura cancelada.');
      });
    }
    document.addEventListener('visibilitychange', function () {
      if (document.hidden && (activeStream || cameraStarting)) stopCameraStream('hidden');
    });
    global.addEventListener('pagehide', function () {
      persistQueue();
      if (activeStream) {
        activeStream.getTracks().forEach(function (track) { try { track.stop(); } catch (_) {} });
      }
    });
    global.addEventListener('online', function () {
      var item = headItem();
      if (item && item.state === 'retry_wait') {
        item.nextAttemptAt = 0;
        persistQueue();
        scheduleProcess(0);
      }
    });
    global.addEventListener('offline', function () {
      if (queue.length) {
        showFeedback('warning', '<strong>Sem internet.</strong><br>' +
          queue.length + (queue.length === 1 ? ' leitura continua salva na fila.' : ' leituras continuam salvas na fila.'));
      }
    });

    /* Retoma fila de recarregamento/fechamento anterior. */
    if (queue.length) {
      var resumed = headItem();
      if (resumed.state === 'awaiting_choice') {
        renderChoiceCard(resumed);
        showFeedback('warning', '<strong>Fila retomada.</strong><br>Escolha o atendimento de ' +
          escapeFn(resumed.code) + ' para continuar.' + queueRemainingText());
      } else if (resumed.state === 'failed') {
        renderFailedCard(resumed);
        showFeedback('warning', '<strong>Fila retomada.</strong><br>' + escapeFn(resumed.code) +
          ' aguarda tentar de novo ou cancelar.' + queueRemainingText());
      } else {
        showFeedback('info', '<strong>Fila retomada.</strong>' + queueRemainingText());
      }
    }
    renderLive(queue.length ? 'Fila retomada' : 'Leitor pronto',
      queue.length ? queue.length + (queue.length === 1 ? ' leitura aguardando.' : ' leituras aguardando.')
        : 'Abra a câmera ou informe o código.');
    scheduleProcess(0);

  }

  async function setupStaffManagement(client, estId) {
    var btnToggle = document.getElementById('btn-toggle-invite-staff');
    var formBox = document.getElementById('staff-invite-box');
    var btnCancel = document.getElementById('btn-cancel-invite-staff');
    var form = document.getElementById('form-invite-staff');
    var msgEl = document.getElementById('staff-invite-msg');
    var loadingEl = document.getElementById('staff-loading');
    var emptyEl = document.getElementById('staff-empty');
    var listEl = document.getElementById('staff-list');
    var inFlight = false;

    function showMsg(kind, text) {
      if (!msgEl) return;
      msgEl.hidden = false;
      msgEl.className = 'gp-alert gp-alert-' + kind;
      msgEl.textContent = text;
    }

    async function loadList() {
      if (loadingEl) loadingEl.hidden = false;
      if (listEl) listEl.hidden = true;
      if (emptyEl) emptyEl.hidden = true;
      try {
        var res = await client.rpc('bdc2027_partner_staff_list_authorizations', { p_establishment_id: estId });
        if (res.error) throw res.error;
        var items = (res.data && Array.isArray(res.data.authorizations)) ? res.data.authorizations : (Array.isArray(res.data) ? res.data : []);
        if (loadingEl) loadingEl.hidden = true;
        if (!items.length) {
          if (emptyEl) emptyEl.hidden = false;
          return;
        }
        if (listEl) {
          listEl.hidden = false;
          var roleLabelsMap = { scanner: 'Validador de Voucher', manager: 'Gerente' };
          listEl.innerHTML = items.map(function (s) {
            var rolesArr = Array.isArray(s.roles) && s.roles.length
              ? s.roles.map(function (r) { return String(r || '').toLowerCase(); })
              : (s.role ? [String(s.role).toLowerCase()] : ['scanner']);
            var rolesText = rolesArr.map(function (r) {
              return escapeHtml(roleLabelsMap[r] || r);
            }).join(' · ');
            var activeState = s.is_active
              ? '<span class="gp-niche-staff-state gp-niche-staff-state--active">Ativo</span>'
              : '<span class="gp-niche-staff-state gp-niche-staff-state--paused">Pausado</span>';
            var accState = s.account_status === 'linked'
              ? '<span class="gp-niche-staff-state gp-niche-staff-state--linked">Conta vinculada</span>'
              : '<span class="gp-niche-staff-state gp-niche-staff-state--pending">Aguardando 1º acesso</span>';
            var hasScanner = rolesArr.indexOf('scanner') !== -1;
            var hasManager = rolesArr.indexOf('manager') !== -1;
            return (
              '<div class="gp-staff-card gp-staff-auth-card" data-staff-id="' + escapeHtml(s.id) + '">' +
                '<div class="gp-staff-auth-card__info">' +
                  '<div class="gp-staff-auth-card__head">' +
                    '<strong>' + escapeHtml(s.full_name || s.name || s.email || 'Pessoa autorizada') + '</strong> ' +
                    activeState + ' ' + accState +
                  '</div>' +
                  '<div class="gp-muted gp-niche-staff-email">' + escapeHtml(s.email || '') + '</div>' +
                  '<div class="gp-niche-staff-roles">' + rolesText + '</div>' +
                  '<div class="gp-staff-roles-editor" data-roles-editor="' + escapeHtml(s.id) + '" hidden>' +
                    '<div class="gp-niche-label">Funções</div>' +
                    '<label class="gp-niche-role-check">' +
                      '<input type="checkbox" data-edit-role="scanner"' + (hasScanner ? ' checked' : '') + '> Validador de Voucher' +
                    '</label>' +
                    '<label class="gp-niche-role-check">' +
                      '<input type="checkbox" data-edit-role="manager"' + (hasManager ? ' checked' : '') + '> Gerente' +
                    '</label>' +
                    '<div class="gp-niche-editor-actions">' +
                      '<button type="button" class="gp-btn gp-btn-primary" data-save-roles="' + escapeHtml(s.id) + '">Salvar</button>' +
                      '<button type="button" class="gp-btn gp-btn-ghost" data-cancel-roles="' + escapeHtml(s.id) + '">Cancelar</button>' +
                    '</div>' +
                  '</div>' +
                '</div>' +
                '<div class="gp-staff-actions">' +
                  '<button type="button" class="gp-btn gp-btn-ghost" data-open-roles-editor="' + escapeHtml(s.id) + '">Editar funções</button>' +
                  '<button type="button" class="gp-btn gp-btn-ghost" data-toggle-staff="' + escapeHtml(s.id) + '" data-active="' + (s.is_active ? 'true' : 'false') + '">' + (s.is_active ? 'Pausar' : 'Reativar') + '</button>' +
                  '<button type="button" class="gp-btn gp-btn-ghost gp-niche-btn-danger-text" data-remove-staff="' + escapeHtml(s.id) + '">Revogar acesso</button>' +
                '</div>' +
              '</div>'
            );
          }).join('');
        }
      } catch (err) {
        if (loadingEl) loadingEl.hidden = true;
        showMsg('danger', 'Equipe indisponível: ' + ((err && err.message) || 'falha inesperada.'));
      }
    }

    if (btnToggle && formBox) {
      btnToggle.addEventListener('click', function () { formBox.hidden = !formBox.hidden; });
    }
    if (btnCancel && formBox) {
      btnCancel.addEventListener('click', function () { formBox.hidden = true; });
    }
    if (form) {
      form.addEventListener('submit', async function (e) {
        e.preventDefault();
        if (inFlight) return;
        var name = ((document.getElementById('staff-name') || {}).value || '').trim();
        var email = ((document.getElementById('staff-email') || {}).value || '').trim().toLowerCase();
        var checkedBoxes = Array.prototype.slice.call(form.querySelectorAll('input[name="staff-roles"]:checked'));
        var selectedRoles = checkedBoxes.map(function (cb) { return String(cb.value || '').trim().toLowerCase(); }).filter(Boolean);

        if (!name || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
          showMsg('danger', 'Informe nome e e-mail válido.');
          return;
        }
        if (!selectedRoles.length) {
          showMsg('danger', 'Selecione ao menos uma função.');
          return;
        }
        inFlight = true;
        showMsg('info', 'Registrando…');
        try {
          var res = await client.rpc('bdc2027_partner_staff_authorize_roles', {
            p_establishment_id: estId,
            p_email: email,
            p_full_name: name,
            p_roles: selectedRoles
          });
          if (res.error) throw res.error;
          if (!res.data || res.data.success !== true) {
            throw new Error((res.data && res.data.message) || 'O servidor não confirmou a autorização.');
          }
          showMsg('success', res.data.message || 'Autorização registrada.');
          form.reset();
          if (formBox) formBox.hidden = true;
          await loadList();
        } catch (err) {
          showMsg('danger', (err && err.message) || 'Não foi possível autorizar o acesso.');
        } finally {
          inFlight = false;
        }
      });
    }
    if (listEl) {
      listEl.addEventListener('click', async function (e) {
        var openEdBtn = e.target.closest('[data-open-roles-editor]');
        if (openEdBtn) {
          var edId = openEdBtn.getAttribute('data-open-roles-editor');
          var edBox = listEl.querySelector('[data-roles-editor="' + edId + '"]');
          if (edBox) edBox.hidden = !edBox.hidden;
          return;
        }
        var cancelEdBtn = e.target.closest('[data-cancel-roles]');
        if (cancelEdBtn) {
          var cId = cancelEdBtn.getAttribute('data-cancel-roles');
          var cBox = listEl.querySelector('[data-roles-editor="' + cId + '"]');
          if (cBox) cBox.hidden = true;
          return;
        }
        var saveRolesBtn = e.target.closest('[data-save-roles]');
        if (saveRolesBtn) {
          var srId = saveRolesBtn.getAttribute('data-save-roles');
          var srBox = listEl.querySelector('[data-roles-editor="' + srId + '"]');
          var newRoles = srBox
            ? Array.prototype.slice.call(srBox.querySelectorAll('input[data-edit-role]:checked')).map(function (cb) { return cb.getAttribute('data-edit-role'); })
            : [];
          if (!newRoles.length) {
            showMsg('danger', 'Mantenha ao menos uma função, ou exclua para revogar o acesso.');
            return;
          }
          saveRolesBtn.disabled = true;
          try {
            var sRes = await client.rpc('bdc2027_partner_staff_set_roles', {
              p_staff_id: srId,
              p_establishment_id: estId,
              p_roles: newRoles
            });
            if (sRes.error) throw sRes.error;
            if (!sRes.data || sRes.data.success !== true) {
              throw new Error((sRes.data && sRes.data.message) || 'Não foi possível atualizar as funções.');
            }
            showMsg('success', 'Funções atualizadas.');
            await loadList();
          } catch (sErr) {
            showMsg('danger', (sErr && sErr.message) || 'Falha ao atualizar funções.');
          } finally {
            saveRolesBtn.disabled = false;
          }
          return;
        }
        var toggleBtn = e.target.closest('[data-toggle-staff]');
        if (toggleBtn) {
          var id = toggleBtn.getAttribute('data-toggle-staff');
          var nextActive = toggleBtn.getAttribute('data-active') !== 'true';
          toggleBtn.disabled = true;
          try {
            var tRes = await client.rpc('bdc2027_partner_staff_set_active', {
              p_staff_id: id,
              p_establishment_id: estId,
              p_is_active: nextActive,
              p_reason: null
            });
            if (tRes.error) throw tRes.error;
            if (!tRes.data || tRes.data.success !== true) {
              throw new Error((tRes.data && tRes.data.message) || 'Não foi possível atualizar o status.');
            }
            if (typeof global._gpVerifyLiveAccess === 'function') {
              var stillAllowedToggle = await global._gpVerifyLiveAccess();
              if (!stillAllowedToggle) return;
            }
            await loadList();
          } catch (tErr) {
            showMsg('danger', (tErr && tErr.message) || 'Falha ao atualizar status.');
            if (typeof global._gpVerifyLiveAccess === 'function' && (String((tErr && tErr.code) || '') === '42501' || /permiss|autoriz|revog/i.test(String((tErr && tErr.message) || '')))) {
              await global._gpVerifyLiveAccess();
            }
          } finally { toggleBtn.disabled = false; }
          return;
        }
        var rmBtn = e.target.closest('[data-remove-staff]');
        if (rmBtn) {
          var rmId = rmBtn.getAttribute('data-remove-staff');
          var staffConfirm = global.GPPartnerCore && typeof global.GPPartnerCore.confirmAction === 'function'
            ? await global.GPPartnerCore.confirmAction({ title: 'Revogar acesso?', description: 'A pessoa perde o acesso na hora. A conta dela não é excluída; autorização nunca usada sai do sistema.', confirmLabel: 'Sim, revogar' })
            : { confirmed: false };
          if (!staffConfirm.confirmed) return;
          rmBtn.disabled = true;
          try {
            var rRes = await client.rpc('bdc2027_partner_staff_revoke_authorization', {
              p_staff_id: rmId,
              p_establishment_id: estId,
              p_reason: 'Removido pelo responsável no portal'
            });
            if (rRes.error) throw rRes.error;
            if (!rRes.data || rRes.data.success !== true) {
              throw new Error((rRes.data && rRes.data.message) || 'Não foi possível revogar a autorização.');
            }
            if (typeof global._gpVerifyLiveAccess === 'function') {
              var stillAllowedRevoke = await global._gpVerifyLiveAccess();
              if (!stillAllowedRevoke) return;
            }
            showMsg('success', rRes.data.hard_delete ? 'Autorização excluída.' : 'Acesso revogado.');
            await loadList();
          } catch (rErr) {
            showMsg('danger', (rErr && rErr.message) || 'Falha ao revogar autorização.');
            if (typeof global._gpVerifyLiveAccess === 'function' && (String((rErr && rErr.code) || '') === '42501' || /permiss|autoriz|revog/i.test(String((rErr && rErr.message) || '')))) {
              await global._gpVerifyLiveAccess();
            }
          } finally { rmBtn.disabled = false; }
        }
      });
    }

    await loadList();
  }

  function setupTabs() {
    var btns = document.querySelectorAll('.gp-est-tab-btn');
    var panels = document.querySelectorAll('.gp-est-panel');
    btns.forEach(function (btn) {
      btn.addEventListener('click', function () {
        var target = btn.getAttribute('data-tab');
        btns.forEach(function (b) {
          var active = b === btn;
          b.classList.toggle('active', active);
          b.setAttribute('aria-selected', active ? 'true' : 'false');
        });
        panels.forEach(function (p) {
          p.classList.toggle('active', p.id === 'panel-' + target);
        });
      });
    });
  }

  async function initNichePage() {
    var rootEl = document.getElementById('niche-area-root');
    if (!rootEl) return;
    var expectedNiche = String(rootEl.getAttribute('data-niche') || '').toLowerCase();

    var loadingEl = document.getElementById('est-area-loading');
    var notFoundEl = document.getElementById('est-area-not-found');
    var contentEl = document.getElementById('est-area-content');

    var params = new URLSearchParams((global.location && global.location.search) || '');
    var estId = params.get('id');
    if (!estId) {
      if (loadingEl) loadingEl.hidden = true;
      if (notFoundEl) notFoundEl.hidden = false;
      return;
    }

    var client = global.GPAuth && global.GPAuth.getClient();
    if (!client || !client.auth) {
      if (loadingEl) loadingEl.hidden = true;
      if (notFoundEl) notFoundEl.hidden = false;
      return;
    }

    var sessionRes = await client.auth.getSession();
    var session = sessionRes && sessionRes.data && sessionRes.data.session;
    if (!session || !session.user) {
      global.location.replace('../criar-conta/index.html');
      return;
    }

    var core = global.GPPartnerCore;
    var bundle = null;
    if (core && typeof core.loadEstablishmentBundle === 'function') {
      bundle = await core.loadEstablishmentBundle(client, estId);
    }

    if (bundle && !bundle.ok) {
      if (loadingEl) loadingEl.hidden = true;
      if (bundle.denied) {
        core.revokePageImmediately({
          contentEl: contentEl,
          loginUrl: '../criar-conta/index.html',
          dashboardUrl: '../painel-parceiro/index.html',
          reason: bundle.reason || 'revoked_or_inactive'
        });
        return;
      }
      if (notFoundEl) notFoundEl.hidden = false;
      return;
    }

    var found = bundle ? bundle.establishment : null;
    var access = bundle ? bundle.access : null;

    if (!found) {
      var regRes = await client
        .from('app_bdc2027_owner_registrations')
        .select('*')
        .eq('id', estId)
        .maybeSingle();
      found = regRes && regRes.data;
    }
    if (!found) {
      if (loadingEl) loadingEl.hidden = true;
      if (notFoundEl) notFoundEl.hidden = false;
      return;
    }

    // Proteção de rota: redireciona automaticamente se o nicho no banco não corresponder a esta página
    var realType = core && typeof core.normalizeCategory === 'function'
      ? core.normalizeCategory(found.establishment_type || found.type || 'pousada')
      : String(found.establishment_type || 'pousada').toLowerCase();
    if (realType !== expectedNiche) {
      global.location.replace(resolveNicheRoute(realType, found.id));
      return;
    }

    if (!access) {
      try {
        var accRes = await client.rpc('bdc2027_partner_staff_get_access', { p_establishment_id: found.id });
        if (!accRes.error && accRes.data) access = accRes.data;
      } catch (_) {}
    }

    // OS 84752 / OS 84753 / OS 84755: DENY-BY-DEFAULT compartilhado via GPPartnerCore
    var evalAcc = core && typeof core.evaluateAccess === 'function'
      ? core.evaluateAccess(access)
      : (function () {
          var relFallback = access && access.relationship ? String(access.relationship).toLowerCase() : '';
          var hasAcc = Boolean(access && access.has_access === true && (relFallback === 'owner' || relFallback === 'admin' || relFallback === 'staff_active'));
          var ownerOrAdm = Boolean(relFallback === 'owner' || relFallback === 'admin' || (access && (access.is_owner === true || access.is_admin === true)));
          var rArr = (access && Array.isArray(access.roles) && access.roles.length)
            ? access.roles.map(function (r) { return String(r || '').toLowerCase(); })
            : (access && access.role ? [String(access.role).toLowerCase()] : []);
          var canVal = ownerOrAdm || Boolean(access && access.can_validate_vouchers === true);
          var mgrOps = ownerOrAdm || rArr.indexOf('manager') !== -1 || Boolean(access && (access.can_view_reports === true || access.can_checkin_reservation === true));
          return {
            hasAccess: hasAcc,
            accessDeniedReason: (access && access.access_denied_reason) || 'revoked_or_inactive',
            isOwnerOrAdmin: ownerOrAdm,
            roles: rArr,
            canValidateVouchers: canVal,
            canManageTeam: ownerOrAdm,
            canEditEstablishment: ownerOrAdm,
            hasManagerOps: mgrOps,
            isScannerOnly: !ownerOrAdm && canVal && !mgrOps
          };
        })();

    if (!evalAcc.hasAccess) {
      if (loadingEl) loadingEl.hidden = true;
      if (core && typeof core.revokePageImmediately === 'function') {
        core.revokePageImmediately({
          contentEl: contentEl,
          loginUrl: '../criar-conta/index.html',
          dashboardUrl: '../painel-parceiro/index.html',
          reason: evalAcc.accessDeniedReason || 'revoked_or_inactive'
        });
      } else {
        global.location.replace('../painel-parceiro/index.html?access_denied=revoked');
      }
      return;
    }

    var liveAccessVerifier = core && typeof core.setupLiveAccessGuard === 'function'
      ? core.setupLiveAccessGuard({
          client: client,
          establishmentId: found.id,
          contentEl: contentEl,
          loginUrl: '../criar-conta/index.html',
          dashboardUrl: '../painel-parceiro/index.html'
        })
      : null;
    global._gpVerifyLiveAccess = liveAccessVerifier;

    // OS 84752: Regra absoluta — SOMENTE proprietario ou admin autorizado gerencia equipe ou edita cadastro
    var isOwnerOrAdmin = evalAcc.isOwnerOrAdmin;
    var staffRoles = evalAcc.roles;
    var canValidateVouchers = evalAcc.canValidateVouchers;
    var canManageTeam = evalAcc.canManageTeam;
    var canEditEst = evalAcc.canEditEstablishment;
    var isScannerOnly = evalAcc.isScannerOnly;

    if (loadingEl) loadingEl.hidden = true;
    if (contentEl) contentEl.hidden = false;

    setupTabs();
    enhanceAllNicheSelects();
    renderHeroAndPhotos(client, found);
    renderNicheOverview(found, expectedNiche);

    var roleBadge = document.getElementById('est-access-role-badge');
    if (roleBadge && !isOwnerOrAdmin) {
      roleBadge.textContent = access.roles_label || access.role_label || staffRoles.join(' + ');
      roleBadge.hidden = false;
    }

    var editBtn = document.getElementById('btn-edit-establishment');
    var tabVisao = document.getElementById('tab-btn-visao-geral');
    var panelVisao = document.getElementById('panel-visao-geral');
    var tabVal = document.getElementById('tab-btn-validacao');
    var panelVal = document.getElementById('panel-validacao');
    var qrSlot = document.getElementById('gp-qr-scanner-slot');
    var historySec = document.getElementById('niche-history-section');
    var staffSec = document.getElementById('panel-cadastro-equipe');

    // Remove do DOM (nao apenas oculta) controles exclusivos de proprietario/admin para qualquer funcionario
    if (!canEditEst && editBtn) {
      editBtn.remove();
    }
    if (!canManageTeam && staffSec) {
      staffSec.remove();
    }

    if (isScannerOnly) {
      if (tabVisao) tabVisao.remove();
      if (panelVisao) panelVisao.remove();
      if (tabVal) { tabVal.classList.add('active'); tabVal.setAttribute('aria-selected', 'true'); }
      if (panelVal) panelVal.classList.add('active');
      if (historySec) historySec.remove();
      await setupNicheVoucherValidator(client, found.id, realType, true);
      return;
    }

    if (canValidateVouchers) {
      await setupNicheVoucherValidator(client, found.id, realType, false);
    } else if (qrSlot) {
      qrSlot.remove();
    }

    await loadAttendanceHistory(client, found.id);
    if (canManageTeam) {
      await setupStaffManagement(client, found.id);
    }

    var btnRefreshHistory = document.getElementById('btn-refresh-niche-history');
    if (btnRefreshHistory) {
      btnRefreshHistory.addEventListener('click', function () {
        loadAttendanceHistory(client, found.id);
      });
    }
  }

  if (typeof document !== 'undefined') {
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', initNichePage);
    } else {
      initNichePage();
    }
  }

  global.GPNicheArea = {
    SERVICE_LABELS: SERVICE_LABELS,
    resolveNicheRoute: resolveNicheRoute,
    formatScheduleDay: formatScheduleDay,
    setupNicheVoucherValidator: setupNicheVoucherValidator,
    readerCore: {
      normalizeCode: readerNormalizeCode,
      saoPauloParts: readerSaoPauloParts,
      mealServicesForWeekday: readerMealServicesForWeekday,
      isTransientError: readerIsTransientError,
      backoffMs: readerBackoffMs,
      presenceSuppresses: readerPresenceSuppresses,
      queueItemsConflict: readerQueueItemsConflict,
      validateConfirmation: readerValidateConfirmation
    },
    setupStaffManagement: setupStaffManagement,
    enhanceAllNicheSelects: enhanceAllNicheSelects,
    initNichePage: initNichePage
  };
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = { GPNicheArea: global.GPNicheArea };
  }
})(typeof window !== 'undefined' ? window : globalThis);
