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

    // Leitor sempre habilitado para todos os nichos (OS 84749)
    if (slotEl) slotEl.hidden = false;

    // Carrega catálogo oficial de rótulos/serviços do backend
    var catalogItems = [];
    try {
      var catRes = await client.rpc('bdc2027_voucher_service_catalog', {
        p_establishment_type: estType
      });
      if (!catRes.error && Array.isArray(catRes.data)) {
        catalogItems = catRes.data;
        catalogItems.forEach(function (item) {
          if (item && item.service_type && item.label) {
            SERVICE_LABELS[item.service_type] = item.label;
          }
        });
      }
    } catch (_) {}

    // Para Restaurante, popula o seletor de refeição (Almoço / Jantar).
    // Para Transporte Marítimo (flexboat) e Outros, NÃO exige seletor prévio!
    if (serviceSelect && estType === 'restaurante' && catalogItems.length) {
      serviceSelect.innerHTML = catalogItems.map(function (item) {
        return '<option value="' + escapeHtml(item.service_type) + '">' + escapeHtml(item.label || SERVICE_LABELS[item.service_type] || item.service_type) + '</option>';
      }).join('');
      syncEnhancedSelect(serviceSelect);
    }

    var activeStream = null;
    var scanTimer = null;
    var pendingPreview = null;
    var confirmInFlight = false;
    var scanQueue = [];
    var scanSeen = {};
    var scanProcessing = false;
    var scanPaused = false;
    var scanWaitingChoice = false;
    var scanOk = 0;
    var scanErrors = 0;
    var historyReloadTimer = null;
    var liveBox = null;
    var btnPauseCam = null;
    if (camViewfinder && !document.getElementById('voucher-live-box')) {
      liveBox = document.createElement('div');
      liveBox.id = 'voucher-live-box';
      liveBox.className = 'gp-reader-live';
      liveBox.setAttribute('role', 'status');
      liveBox.setAttribute('aria-live', 'polite');
      liveBox.innerHTML = '<strong data-live-title>Câmera aberta · lendo um por um</strong>' +
        '<span data-live-detail>Aponte para o próximo QR Code.</span>' +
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

    function clearPreview() {
      pendingPreview = null;
      if (previewCard) {
        previewCard.hidden = true;
        previewCard.innerHTML = '';
      }
    }

    function normalizeScanCode(rawValue) {
      var raw = String(rawValue || '').trim().toUpperCase();
      var match = raw.match(/\bBDC-\d{6}\b/);
      return match ? match[0] : raw;
    }
    function renderScanLive(title, detail, kind) {
      if (!liveBox) return;
      if (title) liveBox.querySelector('[data-live-title]').textContent = title;
      if (detail) liveBox.querySelector('[data-live-detail]').textContent = detail;
      liveBox.querySelector('[data-live-count]').textContent =
        scanOk + ' registrado' + (scanOk === 1 ? '' : 's') + ' · ' +
        scanErrors + ' recusado' + (scanErrors === 1 ? '' : 's') + ' · ' +
        scanQueue.length + ' na fila';
      liveBox.classList.toggle('gp-reader-live--ok', kind === 'ok');
      liveBox.classList.toggle('gp-reader-live--error', kind === 'error');
      liveBox.classList.toggle('gp-reader-live--paused', scanPaused || scanWaitingChoice);
      if (btnPauseCam) btnPauseCam.textContent = scanPaused ? 'Continuar' : 'Pausar';
    }
    function scanSignal(ok) {
      try { if (navigator.vibrate) navigator.vibrate(ok ? 45 : [70, 45, 70]); } catch (_) {}
    }
    function scheduleHistoryReload() {
      if (isScannerOnly) return;
      if (historyReloadTimer) clearTimeout(historyReloadTimer);
      historyReloadTimer = setTimeout(function () { loadAttendanceHistory(client, estId); }, 700);
    }
    function showScanFeedback(kind, html) {
      if (!feedbackBox) return;
      feedbackBox.hidden = false;
      feedbackBox.className = 'gp-alert gp-alert-' + kind;
      feedbackBox.innerHTML = html;
    }
    async function processScanQueue() {
      if (scanProcessing || scanPaused || scanWaitingChoice || !activeStream) return;
      var item = scanQueue.shift();
      if (!item) { renderScanLive(); return; }
      scanProcessing = true;
      renderScanLive('Registrando…', item.code);
      try {
        var prevRes = await client.rpc('bdc2027_partner_preview_voucher', {
          p_credential_code: item.code, p_establishment_id: estId,
          p_service_type: item.serviceType, p_device: 'web-scanner-continuous'
        });
        if (prevRes.error) throw prevRes.error;
        var row = Array.isArray(prevRes.data) ? prevRes.data[0] : prevRes.data;
        if (!row) throw new Error('Resposta inválida do servidor.');
        if (row.status !== 'ok' && row.status !== 'service_required') {
          scanErrors += 1; scanSignal(false);
          showScanFeedback(row.status === 'duplicate' || row.status === 'already_redeemed' ? 'warning' : 'danger',
            '<strong>✕ ' + escapeHtml(row.message || 'Voucher recusado.') + '</strong>' +
            (row.participant_name ? '<br>' + escapeHtml(row.participant_name) : '') +
            (row.already_redeemed_at ? '<br>Utilizado em: ' + escapeHtml(formatDateTimeBr(row.already_redeemed_at)) : ''));
          renderScanLive('✕ ' + (row.message || 'Voucher recusado.'),
            item.code + ' · câmera aberta · próximo QR Code.', 'error');
          return;
        }
        var opts = Array.isArray(row.service_options) ? row.service_options : [];
        var available = opts.filter(function (o) { return o && o.available === true; });
        var chosen = item.serviceType || row.service_type ||
          (available.length === 1 ? available[0].service_type : null);
        if (!chosen) {
          /* Só pausa a fila quando o serviço é ambíguo; câmera segue
             aberta e os próximos códigos continuam entrando na fila. */
          scanWaitingChoice = true;
          renderPreviewConfirmationCard(row, item.code);
          showScanFeedback('warning', '<strong>Escolha o atendimento abaixo.</strong><br>Câmera continua aberta.');
          renderScanLive('Escolha o atendimento', item.code + ' · fila pausada só para este código.');
          return;
        }
        var confRes = await client.rpc('bdc2027_partner_confirm_voucher', {
          p_credential_code: item.code, p_establishment_id: estId,
          p_service_type: chosen, p_device: 'web-scanner-continuous',
          p_service_detail: null
        });
        if (confRes.error) throw confRes.error;
        var conf = Array.isArray(confRes.data) ? confRes.data[0] : confRes.data;
        if (!conf || (conf.status !== 'valid' && conf.status !== 'success')) {
          scanErrors += 1; scanSignal(false);
          showScanFeedback(conf && (conf.status === 'duplicate' || conf.status === 'already_redeemed') ? 'warning' : 'danger',
            '<strong>✕ ' + escapeHtml((conf && conf.message) || 'Confirmação recusada.') + '</strong>');
          renderScanLive('✕ ' + ((conf && conf.message) || 'Confirmação recusada.'),
            item.code + ' · câmera aberta · próximo QR Code.', 'error');
          return;
        }
        scanOk += 1; scanSignal(true);
        var name = conf.participant_name || row.participant_name || item.code;
        var label = conf.service_label || SERVICE_LABELS[conf.service_type] || chosen;
        showScanFeedback('success', '<strong>✓ Registrado: ' + escapeHtml(name) + '</strong><br>' +
          escapeHtml(label) + ' · câmera continua aberta.');
        renderScanLive('✓ Registrado: ' + name, 'Câmera aberta · próximo QR Code.', 'ok');
        scheduleHistoryReload();
      } catch (err) {
        scanErrors += 1; scanSignal(false);
        showScanFeedback('danger', '<strong>✕ Não registrado</strong><br>' +
          escapeHtml(item.code) + ' · ' + escapeHtml((err && err.message) || 'Falha de comunicação.'));
        renderScanLive('✕ Não registrado', item.code + ' · câmera aberta · próximo QR Code.', 'error');
      } finally {
        scanProcessing = false;
        renderScanLive();
        processScanQueue();
      }
    }
    function enqueueScanCode(rawValue) {
      if (scanPaused || !activeStream) return false;
      var code = normalizeScanCode(rawValue);
      if (!code) return false;
      var serviceType = (estType === 'restaurante' && serviceSelect && serviceSelect.value)
        ? serviceSelect.value : null;
      var key = (serviceType || 'auto') + '|' + code;
      var now = Date.now();
      if (scanSeen[key] && now - scanSeen[key] < 6000) return false;
      if (scanQueue.some(function (item) { return item.key === key; })) return false;
      scanSeen[key] = now;
      scanQueue.push({ key: key, code: code, serviceType: serviceType });
      if (codeInput) codeInput.value = code;
      renderScanLive('Na fila: ' + code, 'Câmera continua aberta.');
      processScanQueue();
      return true;
    }
    function toggleScanPause() {
      if (!activeStream) return;
      scanPaused = !scanPaused;
      renderScanLive(scanPaused ? 'Leitura pausada' : 'Câmera aberta · lendo um por um',
        scanPaused ? 'Toque em Continuar para voltar a ler.' : 'Aponte para o próximo QR Code.');
      if (!scanPaused) processScanQueue();
    }
    function resumeAfterChoice(ok) {
      if (!scanWaitingChoice) return;
      scanWaitingChoice = false;
      if (ok) { scanOk += 1; scanSignal(true); scheduleHistoryReload(); }
      renderScanLive(ok ? '✓ Registrado' : 'Câmera aberta · lendo um por um',
        'Aponte para o próximo QR Code.', ok ? 'ok' : '');
      processScanQueue();
    }
    function stopCameraStream() {
      scanQueue = [];
      scanPaused = false;
      scanWaitingChoice = false;
      if (scanTimer) { clearInterval(scanTimer); scanTimer = null; }
      if (activeStream) {
        activeStream.getTracks().forEach(function (t) { t.stop(); });
        activeStream = null;
      }
      if (videoEl) videoEl.srcObject = null;
      if (camViewfinder) camViewfinder.hidden = true;
      if (camPlaceholder) camPlaceholder.hidden = false;
    }

    if (btnStartCam && navigator.mediaDevices && navigator.mediaDevices.getUserMedia) {
      btnStartCam.addEventListener('click', async function () {
        if (activeStream) return;
        try {
          activeStream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
          if (videoEl) {
            videoEl.srcObject = activeStream;
            await videoEl.play();
          }
          if (camPlaceholder) camPlaceholder.hidden = true;
          if (camViewfinder) camViewfinder.hidden = false;
          renderScanLive('Câmera aberta · lendo um por um', 'Aponte para o próximo QR Code.');

          var detector = null;
          if ('BarcodeDetector' in global) {
            try { detector = new global.BarcodeDetector({ formats: ['qr_code'] }); }
            catch (_) { detector = null; }
          }
          var scanCanvas = document.createElement('canvas');
          var scanningFrame = false;
          scanTimer = setInterval(async function () {
            if (scanningFrame || !videoEl || videoEl.readyState < 2 || !videoEl.videoWidth) return;
            scanningFrame = true;
            var value = '';
            try {
              if (detector) {
                var codes = await detector.detect(videoEl);
                if (codes && codes.length && codes[0].rawValue) value = codes[0].rawValue;
              }
              if (!value && typeof global.jsQR === 'function') {
                var scale = Math.min(1, 960 / videoEl.videoWidth);
                scanCanvas.width = Math.round(videoEl.videoWidth * scale);
                scanCanvas.height = Math.round(videoEl.videoHeight * scale);
                var ctx = scanCanvas.getContext('2d', { willReadFrequently: true });
                ctx.drawImage(videoEl, 0, 0, scanCanvas.width, scanCanvas.height);
                var img = ctx.getImageData(0, 0, scanCanvas.width, scanCanvas.height);
                var found = global.jsQR(img.data, img.width, img.height);
                if (found) value = found.data || '';
              }
            } catch (_) {}
            scanningFrame = false;
            if (value) enqueueScanCode(value);
          }, 220);
        } catch (_) {
          if (feedbackBox) {
            feedbackBox.hidden = false;
            feedbackBox.className = 'gp-alert gp-alert-danger';
            feedbackBox.textContent = 'Câmera indisponível. Digite o código ou envie a imagem do QR.';
          }
        }
      });
    }

    if (serviceSelect) {
      serviceSelect.addEventListener('change', function () {
        if (!activeStream) return;
        var label = serviceSelect.options[serviceSelect.selectedIndex]
          ? serviceSelect.options[serviceSelect.selectedIndex].textContent : serviceSelect.value;
        showScanFeedback('info', '<strong>Serviço: ' + escapeHtml(label) + '</strong><br>Câmera continua aberta.');
        renderScanLive('Câmera aberta · ' + label, 'Próximos QR Codes vão para este serviço.');
      });
    }
    if (btnStopCam) btnStopCam.addEventListener('click', stopCameraStream);
    if (btnPauseCam) btnPauseCam.addEventListener('click', toggleScanPause);

    if (fileInput) {
      fileInput.addEventListener('change', async function () {
        var file = fileInput.files && fileInput.files[0];
        if (!file) return;
        try {
          var bmp = await createImageBitmap(file);
          var value = '';
          if ('BarcodeDetector' in global) {
            try {
              var det = new global.BarcodeDetector({ formats: ['qr_code'] });
              var codes = await det.detect(bmp);
              if (codes && codes.length && codes[0].rawValue) value = codes[0].rawValue;
            } catch (_) {}
          }
          if (!value && typeof global.jsQR === 'function') {
            var canvas = document.createElement('canvas');
            canvas.width = bmp.width;
            canvas.height = bmp.height;
            var ctx = canvas.getContext('2d', { willReadFrequently: true });
            ctx.drawImage(bmp, 0, 0);
            var img = ctx.getImageData(0, 0, canvas.width, canvas.height);
            var found = global.jsQR(img.data, img.width, img.height);
            if (found) value = found.data || '';
          }
          if (value && codeInput) {
            codeInput.value = String(value).trim().toUpperCase();
          }
        } catch (_) {}
      });
    }

    if (btnClear && codeInput && feedbackBox) {
      btnClear.addEventListener('click', function () {
        codeInput.value = '';
        feedbackBox.hidden = true;
        feedbackBox.textContent = '';
        clearPreview();
      });
    }

    function renderPreviewConfirmationCard(row, code) {
      if (!previewCard) return;
      var pName = row.participant_name || 'Participante';
      var opts = Array.isArray(row.service_options) ? row.service_options : [];
      var availableOpts = opts.filter(function (o) { return o && o.available === true; });
      var resolvedService = row.service_type || (availableOpts.length === 1 ? availableOpts[0].service_type : '');
      var resolvedLabel = row.service_label || (resolvedService ? (SERVICE_LABELS[resolvedService] || resolvedService) : '');

      var serviceChoiceHtml = '';
      if (row.status === 'service_required' && opts.length > 0) {
        serviceChoiceHtml =
          '<div class="gp-niche-preview-choice">' +
            '<span class="gp-label gp-niche-preview-choice-label">Atendimento a confirmar</span>' +
            '<div id="preview-service-options" class="gp-niche-preview-options">' +
              opts.map(function (o, idx) {
                var isAvail = o.available === true;
                var checked = isAvail && (!resolvedService ? (availableOpts[0] && availableOpts[0].service_type === o.service_type) : resolvedService === o.service_type);
                var statusNote = isAvail
                  ? '<span class="gp-niche-option-state gp-niche-option-state--ok">Disponível</span>'
                  : '<span class="gp-niche-option-state gp-niche-option-state--off">' + escapeHtml(o.reason || (o.already_redeemed_at ? 'Já utilizado' : 'Indisponível')) + '</span>';
                return (
                  '<label class="gp-niche-preview-option' + (isAvail ? '' : ' is-unavailable') + '">' +
                    '<span class="gp-niche-preview-option-main">' +
                      '<input type="radio" name="preview-service-radio" value="' + escapeHtml(o.service_type) + '"' + (checked ? ' checked' : '') + (isAvail ? '' : ' disabled') + '>' +
                      '<strong>' + escapeHtml(o.label || SERVICE_LABELS[o.service_type] || o.service_type) + '</strong>' +
                    '</span>' +
                    statusNote +
                  '</label>'
                );
              }).join('') +
            '</div>' +
          '</div>';
      } else if (resolvedLabel) {
        serviceChoiceHtml =
          '<div class="gp-voucher-preview-service">' + escapeHtml(resolvedLabel) + '</div>';
      }

      var detailPlaceholder = estType === 'flexboat'
        ? 'Ex.: Water bike, caiaque, táxi boat…'
        : (estType === 'outros' ? 'Ex.: descrição breve' : 'Observação opcional');

      var showDetailInput = estType === 'flexboat' || estType === 'outros';
      var detailHtml = showDetailInput
        ? '<div class="gp-field gp-niche-preview-detail">' +
            '<label class="gp-label" for="voucher-service-detail">Detalhe <span class="gp-label-note">(opcional)</span></label>' +
            '<input type="text" id="voucher-service-detail" class="gp-input" maxlength="160" placeholder="' + escapeHtml(detailPlaceholder) + '">' +
          '</div>'
        : '';

      previewCard.hidden = false;
      previewCard.innerHTML =
        '<div class="gp-voucher-preview-eyebrow">Participante elegível</div>' +
        '<div class="gp-voucher-preview-name">' + escapeHtml(pName) + '</div>' +
        '<div class="gp-voucher-preview-code">Credencial: ' + escapeHtml(row.credential_code || code) + '</div>' +
        serviceChoiceHtml +
        detailHtml +
        '<div class="gp-voucher-preview-actions">' +
          '<button type="button" id="btn-confirm-voucher-exec" class="gp-btn gp-btn-primary">Confirmar Atendimento</button>' +
          '<button type="button" id="btn-cancel-voucher-preview" class="gp-btn gp-btn-ghost">Cancelar</button>' +
        '</div>';

      pendingPreview = {
        code: row.credential_code || code,
        defaultService: resolvedService
      };

      var btnCancelPrev = document.getElementById('btn-cancel-voucher-preview');
      if (btnCancelPrev) {
        btnCancelPrev.addEventListener('click', function () {
          clearPreview();
          resumeAfterChoice(false);
        });
      }

      var btnConfirm = document.getElementById('btn-confirm-voucher-exec');
      if (btnConfirm) {
        btnConfirm.addEventListener('click', async function () {
          if (confirmInFlight || !pendingPreview) return;
          var selectedRadio = previewCard.querySelector('input[name="preview-service-radio"]:checked');
          var chosenService = (selectedRadio && selectedRadio.value) || pendingPreview.defaultService || null;
          var detailInput = document.getElementById('voucher-service-detail');
          var serviceDetail = detailInput ? (detailInput.value || '').trim() : null;

          confirmInFlight = true;
          btnConfirm.disabled = true;
          btnConfirm.textContent = 'Confirmando…';
          if (feedbackBox) {
            feedbackBox.hidden = false;
            feedbackBox.className = 'gp-alert gp-alert-info';
            feedbackBox.textContent = 'Registrando…';
          }

          try {
            var confRes = await client.rpc('bdc2027_partner_confirm_voucher', {
              p_credential_code: pendingPreview.code,
              p_establishment_id: estId,
              p_service_type: chosenService,
              p_device: 'web-scanner',
              p_service_detail: serviceDetail || null
            });
            if (confRes.error) throw confRes.error;
            var confRow = Array.isArray(confRes.data) ? confRes.data[0] : confRes.data;
            if (!confRow) throw new Error('Resposta inválida ao confirmar atendimento.');

            var cst = confRow.status;
            var cmsg = confRow.message || '';
            var cpName = confRow.participant_name || pName;
            var cLabel = confRow.service_label || SERVICE_LABELS[confRow.service_type] || confRow.service_type || 'Atendimento';

            if (cst === 'valid' || cst === 'success') {
              clearPreview();
              if (codeInput) codeInput.value = '';
              if (feedbackBox) {
                feedbackBox.hidden = false;
                feedbackBox.className = 'gp-alert gp-alert-success';
                feedbackBox.innerHTML =
                  '<strong>Atendimento confirmado</strong><br>' +
                  'Participante: <strong>' + escapeHtml(cpName) + '</strong><br>' +
                  'Serviço: ' + escapeHtml(cLabel) + (confRow.service_detail ? ' — ' + escapeHtml(confRow.service_detail) : '') + '<br>' +
                  '<span class="gp-niche-feedback-when">' + escapeHtml(formatDateTimeBr(confRow.redeemed_at || new Date().toISOString())) + '</span>';
              }
              if (!isScannerOnly) loadAttendanceHistory(client, estId);
              resumeAfterChoice(true);
            } else if (cst === 'duplicate' || cst === 'already_redeemed') {
              clearPreview();
              if (feedbackBox) {
                feedbackBox.hidden = false;
                feedbackBox.className = 'gp-alert gp-alert-warning';
                feedbackBox.innerHTML =
                  '<strong>Voucher já utilizado</strong><br>' +
                  escapeHtml(cmsg) +
                  (confRow.redeemed_at ? '<br>Registrado em: ' + escapeHtml(formatDateTimeBr(confRow.redeemed_at)) : '') +
                  (confRow.operator_label ? '<br>Operador: ' + escapeHtml(confRow.operator_label) : '');
              }
            } else if (cst === 'wrong_category') {
              clearPreview();
              if (feedbackBox) {
                feedbackBox.hidden = false;
                feedbackBox.className = 'gp-alert gp-alert-danger';
                feedbackBox.innerHTML = '<strong>Serviço de outro estabelecimento</strong><br>' + escapeHtml(cmsg || 'Este serviço pertence a outro estabelecimento.');
              }
            } else {
              if (feedbackBox) {
                feedbackBox.hidden = false;
                feedbackBox.className = 'gp-alert gp-alert-danger';
                feedbackBox.innerHTML = '<strong>Confirmação recusada</strong><br>' + escapeHtml(cmsg || 'Não foi possível confirmar o atendimento.');
              }
              resumeAfterChoice(false);
            }
          } catch (confErr) {
            if (feedbackBox) {
              feedbackBox.hidden = false;
              feedbackBox.className = 'gp-alert gp-alert-danger';
              feedbackBox.textContent = 'Erro ao confirmar: ' + ((confErr && confErr.message) || 'Falha de comunicação.');
            }
          } finally {
            confirmInFlight = false;
            if (btnConfirm) {
              btnConfirm.disabled = false;
              btnConfirm.textContent = 'Confirmar Atendimento';
            }
          }
        });
      }
    }

    if (!btnValidate || !codeInput || !feedbackBox) return;

    btnValidate.addEventListener('click', async function () {
      if (activeStream && enqueueScanCode(codeInput.value)) return;
      var code = (codeInput.value || '').trim().toUpperCase();
      var preSelectedService = (estType === 'restaurante' && serviceSelect && serviceSelect.value) ? serviceSelect.value : null;

      clearPreview();

      if (!code) {
        feedbackBox.hidden = false;
        feedbackBox.className = 'gp-alert gp-alert-danger';
        feedbackBox.textContent = 'Informe ou escaneie o código do voucher.';
        codeInput.focus();
        return;
      }

      btnValidate.disabled = true;
      feedbackBox.hidden = false;
      feedbackBox.className = 'gp-alert gp-alert-info';
      feedbackBox.textContent = 'Conferindo voucher…';

      try {
        var prevRes = await client.rpc('bdc2027_partner_preview_voucher', {
          p_credential_code: code,
          p_establishment_id: estId,
          p_service_type: preSelectedService,
          p_device: 'web-scanner'
        });
        if (prevRes.error) throw prevRes.error;
        var row = Array.isArray(prevRes.data) ? prevRes.data[0] : prevRes.data;
        if (!row) {
          feedbackBox.className = 'gp-alert gp-alert-danger';
          feedbackBox.textContent = 'Resposta inválida do servidor.';
          return;
        }

        var st = row.status;
        var msg = row.message || '';

        if (st === 'ok' || st === 'service_required') {
          feedbackBox.hidden = true;
          renderPreviewConfirmationCard(row, code);
        } else if (st === 'duplicate' || st === 'already_redeemed') {
          feedbackBox.className = 'gp-alert gp-alert-warning';
          feedbackBox.innerHTML =
            '<strong>Voucher já utilizado</strong><br>' +
            (row.participant_name ? 'Participante: <strong>' + escapeHtml(row.participant_name) + '</strong><br>' : '') +
            escapeHtml(msg) +
            (row.already_redeemed_at ? '<br>Utilizado em: ' + escapeHtml(formatDateTimeBr(row.already_redeemed_at)) : '') +
            (row.operator_label ? '<br>Operador: ' + escapeHtml(row.operator_label) : '');
        } else if (st === 'unauthorized') {
          feedbackBox.className = 'gp-alert gp-alert-danger';
          feedbackBox.innerHTML =
            '<strong>Sem direito a este benefício</strong><br>' +
            (row.participant_name ? 'Participante: <strong>' + escapeHtml(row.participant_name) + '</strong><br>' : '') +
            escapeHtml(msg || 'O pacote/adicional do participante não inclui este serviço.');
        } else if (st === 'wrong_category') {
          feedbackBox.className = 'gp-alert gp-alert-danger';
          feedbackBox.innerHTML = '<strong>Serviço de outro estabelecimento</strong><br>' + escapeHtml(msg || 'Este serviço pertence a outro estabelecimento.');
        } else {
          feedbackBox.className = 'gp-alert gp-alert-danger';
          feedbackBox.innerHTML = '<strong>Voucher recusado</strong><br>' + escapeHtml(msg || 'Não foi possível validar o voucher.');
        }
      } catch (err) {
        feedbackBox.className = 'gp-alert gp-alert-danger';
        feedbackBox.textContent = 'Erro ao conferir: ' + ((err && err.message) || 'Falha de comunicação.');
        if (typeof global._gpVerifyLiveAccess === 'function' && (String((err && err.code) || '') === '42501' || /permiss|autoriz|revog|desativ/i.test(String((err && err.message) || '')))) {
          await global._gpVerifyLiveAccess();
        }
      } finally {
        btnValidate.disabled = false;
      }
    });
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
    setupStaffManagement: setupStaffManagement,
    enhanceAllNicheSelects: enhanceAllNicheSelects,
    initNichePage: initNichePage
  };
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = { GPNicheArea: global.GPNicheArea };
  }
})(typeof window !== 'undefined' ? window : globalThis);
