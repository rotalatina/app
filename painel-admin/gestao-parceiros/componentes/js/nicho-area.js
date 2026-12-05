/* ============================================================
   GESTÃO DE PARCEIROS — Área Pós-Cadastro por Nicho (OS 84748 / OS 84749)
   Compartilhado por: Restaurantes/Bares, Transporte Marítimo e Outros
   Fluxo QR Code em 2 etapas: Leitura/Elegibilidade -> Confirmação
   ============================================================ */
(function (global) {
  'use strict';

  var SERVICE_LABELS = {
    hospedagem_checkin: 'Hospedagem — Check-in Pousada',
    hospedagem_checkout: 'Hospedagem — Check-out Pousada',
    refeicao_almoco: 'Refeição — Almoço',
    refeicao_jantar: 'Refeição — Jantar',
    traslado_flexboat: 'Traslado Marítimo / Flexboat',
    passeio_escuna: 'Passeio Oficial de Escuna',
    atividade_aquatica: 'Atividade Aquática / Embarcação',
    servico_outros: 'Atendimento / Benefício Parceiro'
  };

  var TYPE_LABELS = {
    pousada: 'Pousada / Hospedagem',
    restaurante: 'Restaurante / Bar',
    flexboat: 'Transporte Marítimo e Atividades Aquáticas',
    outros: 'Outros Comércios e Serviços'
  };

  var VESSEL_LABELS = {
    flexboat: 'Flexboat / Bote inflável rígido',
    escuna: 'Escuna',
    taxiboat: 'Taxi Boat',
    lancha: 'Lancha Rápida',
    outros: 'Outro tipo de embarcação / atividade aquática'
  };

  var STATUS_MAP = {
    draft: { label: 'Rascunho', cls: 'gp-status--review' },
    in_progress: { label: 'Rascunho', cls: 'gp-status--review' },
    submitted: { label: 'Aguardando Análise', cls: 'gp-status--pending' },
    pending: { label: 'Aguardando Análise', cls: 'gp-status--pending' },
    in_review: { label: 'Em Análise', cls: 'gp-status--review' },
    approved: { label: 'Aprovado', cls: 'gp-status--approved' },
    active: { label: 'Ativo', cls: 'gp-status--approved' },
    needs_correction: { label: 'Correção Solicitada', cls: 'gp-status--rejected' },
    rejected: { label: 'Recusado', cls: 'gp-status--rejected' },
    suspended: { label: 'Suspenso', cls: 'gp-status--rejected' }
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
    return label + ': ' + (parts.length ? parts.join(' e ') : 'Aberto (horário não detalhado)');
  }

  function renderHeroAndPhotos(client, est) {
    var rawType = String(est.establishment_type || 'outros').toLowerCase();
    var typeEl = document.getElementById('est-area-type');
    var nameEl = document.getElementById('est-area-name');
    var statusEl = document.getElementById('est-area-status');
    var locEl = document.getElementById('est-area-location');
    var editBtn = document.getElementById('btn-edit-establishment');

    if (typeEl) typeEl.textContent = TYPE_LABELS[rawType] || 'Estabelecimento';
    if (nameEl) nameEl.textContent = est.display_name || 'Estabelecimento';
    if (statusEl) {
      var stInfo = STATUS_MAP[est.status] || { label: est.status || '—', cls: 'gp-status--pending' };
      statusEl.textContent = stInfo.label;
      statusEl.className = 'gp-status-pill ' + stInfo.cls;
    }
    if (locEl) {
      var locParts = [est.address, est.city, est.state].filter(Boolean);
      locEl.textContent = '📍 ' + (locParts.length ? locParts.join(' • ') : 'Ilha Grande, Angra dos Reis - RJ');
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
        galleryEl.innerHTML = '<p class="gp-muted">Nenhuma foto geral cadastrada até o momento.</p>';
      } else {
        galleryEl.innerHTML = photos.map(function (p, idx) {
          var url = resolvePhotoUrl(client, est.id, p);
          if (!url) return '';
          var badge = idx === 0 ? '<span class="gp-photo-cover-badge" style="position:absolute;top:8px;left:8px;background:rgba(15,23,42,0.85);color:#F4C400;padding:2px 8px;border-radius:999px;font-size:0.72rem;font-weight:700;">Capa Principal</span>' : '';
          return (
            '<div class="gp-photo-card" style="position:relative;border-radius:10px;overflow:hidden;border:1px solid rgba(255,255,255,0.08);aspect-ratio:4/3;background:#0F172A;">' +
              '<img src="' + escapeHtml(url) + '" alt="Foto ' + (idx + 1) + ' do estabelecimento" loading="lazy" style="width:100%;height:100%;object-fit:cover;display:block;">' +
              badge +
            '</div>'
          );
        }).join('');
      }
    }

    var alertBox = document.getElementById('est-curation-alert-box');
    var curList = document.getElementById('niche-curation-list');
    var notes = est.corrections_message || est.review_notes || est.suspension_reason || '';
    if (alertBox && notes && (est.status === 'needs_correction' || est.status === 'rejected' || est.status === 'suspended')) {
      alertBox.hidden = false;
      alertBox.innerHTML =
        '<div class="gp-alert gp-alert-danger">' +
          '<strong>Atenção da Curadoria:</strong> ' + escapeHtml(notes) +
        '</div>';
    }
    if (curList) {
      curList.innerHTML = notes
        ? '<div class="gp-info-box"><strong style="color:#F8FAFC;">Último parecer registrado:</strong><p class="gp-muted" style="margin:0.35rem 0 0 0;">' + escapeHtml(notes) + '</p></div>'
        : '<p class="gp-muted">Nenhum parecer ou pendência registrada pela curadoria até o momento.</p>';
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
          '<article class="gp-card gp-metric-card"><span class="gp-metric-label">Especialidade / Culinária</span><strong class="gp-metric-value" style="font-size:1.05rem;margin-top:0.35rem;">' + escapeHtml(cuisine) + '</strong></article>' +
          '<article class="gp-card gp-metric-card"><span class="gp-metric-label">Capacidade</span><strong class="gp-metric-value gp-metric-success">' + escapeHtml(seats) + '</strong></article>' +
          '<article class="gp-card gp-metric-card"><span class="gp-metric-label">CNPJ / MEI</span><strong class="gp-metric-value" style="font-size:0.95rem;margin-top:0.35rem;">' + escapeHtml(cnpj) + '</strong></article>' +
          '<article class="gp-card gp-metric-card"><span class="gp-metric-label">CADASTUR</span><strong class="gp-metric-value" style="font-size:0.95rem;margin-top:0.35rem;">' + escapeHtml(cadastur) + '</strong></article>';
      }
      if (detailsEl) {
        detailsEl.innerHTML =
          '<div class="gp-form-grid-2">' +
            '<div class="gp-info-box"><span style="font-size:0.78rem;color:#94A3B8;text-transform:uppercase;font-weight:700;">Horários de Atendimento no Evento</span>' +
              '<div style="margin-top:0.4rem;font-size:0.92rem;color:#F8FAFC;line-height:1.6;">' + escapeHtml(friTxt) + '<br>' + escapeHtml(satTxt) + '</div>' +
            '</div>' +
            '<div class="gp-info-box"><span style="font-size:0.78rem;color:#94A3B8;text-transform:uppercase;font-weight:700;">Descrição do Restaurante / Bar</span>' +
              '<p class="gp-muted" style="margin:0.4rem 0 0 0;font-size:0.9rem;line-height:1.5;">' + escapeHtml(est.description || 'Sem descrição cadastrada.') + '</p>' +
            '</div>' +
          '</div>';
      }
    } else if (niche === 'flexboat') {
      var vType = VESSEL_LABELS[op.vessel_type] || op.vessel_type || 'Não informado';
      var vName = op.vessel_name || 'Não informado';
      var pax = op.passenger_capacity ? (op.passenger_capacity + ' passageiros') : 'Não informada';
      var pier = op.pier || 'Não informado';
      var routes = op.routes || 'Não informadas';
      var tours = op.tours || 'Nenhum passeio opcional informado.';

      if (metricsEl) {
        metricsEl.innerHTML =
          '<article class="gp-card gp-metric-card"><span class="gp-metric-label">Tipo de Embarcação</span><strong class="gp-metric-value" style="font-size:1.05rem;margin-top:0.35rem;">' + escapeHtml(vType) + '</strong></article>' +
          '<article class="gp-card gp-metric-card"><span class="gp-metric-label">Nome da Embarcação</span><strong class="gp-metric-value" style="font-size:1.05rem;margin-top:0.35rem;">' + escapeHtml(vName) + '</strong></article>' +
          '<article class="gp-card gp-metric-card"><span class="gp-metric-label">Capacidade</span><strong class="gp-metric-value gp-metric-success">' + escapeHtml(pax) + '</strong></article>' +
          '<article class="gp-card gp-metric-card"><span class="gp-metric-label">Píer / Embarque</span><strong class="gp-metric-value" style="font-size:0.95rem;margin-top:0.35rem;">' + escapeHtml(pier) + '</strong></article>';
      }
      if (detailsEl) {
        detailsEl.innerHTML =
          '<div class="gp-form-grid-2">' +
            '<div class="gp-info-box"><span style="font-size:0.78rem;color:#94A3B8;text-transform:uppercase;font-weight:700;">Rotas e Travessias Atendidas</span>' +
              '<p style="margin:0.4rem 0 0 0;font-size:0.92rem;color:#F8FAFC;line-height:1.5;">' + escapeHtml(routes) + '</p>' +
            '</div>' +
            '<div class="gp-info-box"><span style="font-size:0.78rem;color:#94A3B8;text-transform:uppercase;font-weight:700;">Passeios e Atividades Opcionais</span>' +
              '<p class="gp-muted" style="margin:0.4rem 0 0 0;font-size:0.9rem;line-height:1.5;">' + escapeHtml(tours) + '</p>' +
            '</div>' +
          '</div>' +
          '<div class="gp-info-box" style="margin-top:1rem;"><span style="font-size:0.78rem;color:#94A3B8;text-transform:uppercase;font-weight:700;">Descrição</span>' +
            '<p class="gp-muted" style="margin:0.4rem 0 0 0;font-size:0.9rem;line-height:1.5;">' + escapeHtml(est.description || 'Sem descrição cadastrada.') + '</p>' +
          '</div>';
      }
    } else {
      var svcType = op.service_type || 'Não informado';
      var hours = op.hours || 'Não informada';

      if (metricsEl) {
        metricsEl.innerHTML =
          '<article class="gp-card gp-metric-card"><span class="gp-metric-label">Tipo de Serviço</span><strong class="gp-metric-value" style="font-size:1.05rem;margin-top:0.35rem;">' + escapeHtml(svcType) + '</strong></article>' +
          '<article class="gp-card gp-metric-card"><span class="gp-metric-label">Disponibilidade no Evento</span><strong class="gp-metric-value gp-metric-success" style="font-size:1rem;margin-top:0.35rem;">' + escapeHtml(hours) + '</strong></article>' +
          '<article class="gp-card gp-metric-card"><span class="gp-metric-label">CNPJ / MEI</span><strong class="gp-metric-value" style="font-size:0.95rem;margin-top:0.35rem;">' + escapeHtml(cnpj) + '</strong></article>' +
          '<article class="gp-card gp-metric-card"><span class="gp-metric-label">CADASTUR</span><strong class="gp-metric-value" style="font-size:0.95rem;margin-top:0.35rem;">' + escapeHtml(cadastur) + '</strong></article>';
      }
      if (detailsEl) {
        detailsEl.innerHTML =
          '<div class="gp-info-box"><span style="font-size:0.78rem;color:#94A3B8;text-transform:uppercase;font-weight:700;">Descrição do Comércio / Serviço</span>' +
            '<p class="gp-muted" style="margin:0.4rem 0 0 0;font-size:0.92rem;line-height:1.55;">' + escapeHtml(est.description || 'Sem descrição cadastrada.') + '</p>' +
          '</div>';
      }
    }

    if (contactEl) {
      var mapsLink = est.maps_url
        ? '<a href="' + escapeHtml(est.maps_url) + '" target="_blank" rel="noopener noreferrer" style="color:#38BDF8;">Abrir no Google Maps ↗</a>'
        : 'Não informado';
      var socialItems = [
        est.instagram ? 'Instagram: ' + est.instagram : '',
        social.facebook ? 'Facebook: ' + social.facebook : '',
        social.tiktok ? 'TikTok: ' + social.tiktok : '',
        social.website ? 'Site: ' + social.website : ''
      ].filter(Boolean);

      contactEl.innerHTML =
        '<div class="gp-form-grid-2">' +
          '<div class="gp-info-box"><span style="font-size:0.78rem;color:#94A3B8;text-transform:uppercase;font-weight:700;">Contatos Comerciais</span>' +
            '<div style="margin-top:0.4rem;font-size:0.9rem;color:#F8FAFC;line-height:1.6;">' +
              'WhatsApp: <strong>' + escapeHtml(est.whatsapp || 'Não informado') + '</strong><br>' +
              'E-mail: <strong>' + escapeHtml(est.contact_email || 'Não informado') + '</strong>' +
              (socialItems.length ? '<br><span class="gp-muted">' + escapeHtml(socialItems.join(' • ')) + '</span>' : '') +
            '</div>' +
          '</div>' +
          '<div class="gp-info-box"><span style="font-size:0.78rem;color:#94A3B8;text-transform:uppercase;font-weight:700;">Localização & Documentação</span>' +
            '<div style="margin-top:0.4rem;font-size:0.9rem;color:#F8FAFC;line-height:1.6;">' +
              'Endereço: <strong>' + escapeHtml([est.address, est.city, est.state].filter(Boolean).join(' — ') || 'Não informado') + '</strong><br>' +
              'Mapa: ' + mapsLink + '<br>' +
              '<span class="gp-muted">CNPJ: ' + escapeHtml(cnpj) + ' • CADASTUR: ' + escapeHtml(cadastur) + '</span>' +
            '</div>' +
          '</div>' +
        '</div>';
    }
  }

  async function loadAttendanceHistory(client, estId) {
    var listEl = document.getElementById('niche-history-list');
    var countEl = document.getElementById('niche-history-count');
    if (!listEl) return;

    listEl.innerHTML = '<p class="gp-muted">Carregando histórico de atendimentos...</p>';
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
        listEl.innerHTML = '<p class="gp-muted">Nenhum atendimento/voucher confirmado para este estabelecimento até o momento.</p>';
        return;
      }

      listEl.innerHTML = rows.map(function (r) {
        var svcLabel = SERVICE_LABELS[r.service_type] || r.service_type || 'Serviço';
        var detail = (r.metadata && r.metadata.service_detail) || r.service_detail || '';
        return (
          '<div class="gp-info-box" style="display:flex;justify-content:space-between;align-items:flex-start;gap:0.75rem;flex-wrap:wrap;margin-bottom:0.65rem;">' +
            '<div>' +
              '<div style="font-weight:700;color:#F8FAFC;">' + escapeHtml(r.participant_name || 'Participante') + '</div>' +
              '<div style="font-size:0.85rem;color:#38BDF8;margin-top:0.15rem;">' + escapeHtml(svcLabel) + (detail ? ' — ' + escapeHtml(detail) : '') + '</div>' +
              '<div class="gp-muted" style="font-size:0.78rem;margin-top:0.15rem;">Credencial: ' + escapeHtml(r.credential_code || '—') + (r.operator_label ? ' • Operador: ' + escapeHtml(r.operator_label) : '') + '</div>' +
            '</div>' +
            '<div style="text-align:right;font-size:0.8rem;color:#CBD5E1;">' + escapeHtml(formatDateTimeBr(r.redeemed_at)) + '</div>' +
          '</div>'
        );
      }).join('');
    } catch (err) {
      listEl.innerHTML = '<div class="gp-alert gp-alert-danger">Não foi possível carregar o histórico de atendimentos: ' + escapeHtml((err && err.message) || 'erro inesperado') + '</div>';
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

    function clearPreview() {
      pendingPreview = null;
      if (previewCard) {
        previewCard.hidden = true;
        previewCard.innerHTML = '';
      }
    }

    function stopCameraStream() {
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
        try {
          activeStream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
          if (videoEl) {
            videoEl.srcObject = activeStream;
            await videoEl.play();
          }
          if (camPlaceholder) camPlaceholder.hidden = true;
          if (camViewfinder) camViewfinder.hidden = false;

          if ('BarcodeDetector' in global) {
            var detector = new global.BarcodeDetector({ formats: ['qr_code'] });
            scanTimer = setInterval(async function () {
              if (!videoEl || videoEl.readyState < 2) return;
              try {
                var codes = await detector.detect(videoEl);
                if (codes && codes.length && codes[0].rawValue) {
                  if (codeInput) codeInput.value = String(codes[0].rawValue).trim().toUpperCase();
                  stopCameraStream();
                  if (btnValidate) btnValidate.click();
                }
              } catch (_) {}
            }, 450);
          }
        } catch (_) {
          if (feedbackBox) {
            feedbackBox.hidden = false;
            feedbackBox.className = 'gp-alert gp-alert-danger';
            feedbackBox.textContent = 'Permissão de câmera negada ou indisponível. Digite o código manualmente ou envie a imagem do QR.';
          }
        }
      });
    }

    if (btnStopCam) btnStopCam.addEventListener('click', stopCameraStream);

    if (fileInput && 'BarcodeDetector' in global) {
      fileInput.addEventListener('change', async function () {
        var file = fileInput.files && fileInput.files[0];
        if (!file) return;
        try {
          var bmp = await createImageBitmap(file);
          var det = new global.BarcodeDetector({ formats: ['qr_code'] });
          var codes = await det.detect(bmp);
          if (codes && codes.length && codes[0].rawValue && codeInput) {
            codeInput.value = String(codes[0].rawValue).trim().toUpperCase();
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
        stopCameraStream();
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
          '<div style="margin-top:0.85rem;">' +
            '<label class="gp-label" style="margin-bottom:0.4rem;display:block;">Selecione o atendimento a confirmar *</label>' +
            '<div id="preview-service-options" style="display:flex;flex-direction:column;gap:0.45rem;">' +
              opts.map(function (o, idx) {
                var isAvail = o.available === true;
                var checked = isAvail && (!resolvedService ? (availableOpts[0] && availableOpts[0].service_type === o.service_type) : resolvedService === o.service_type);
                var statusNote = isAvail
                  ? '<span style="color:#34D399;font-size:0.76rem;font-weight:700;">Disponível</span>'
                  : '<span style="color:#F59E0B;font-size:0.76rem;">' + escapeHtml(o.reason || (o.already_redeemed_at ? 'Já utilizado' : 'Indisponível')) + '</span>';
                return (
                  '<label style="display:flex;align-items:center;justify-content:space-between;gap:0.5rem;padding:0.6rem 0.75rem;border-radius:8px;border:1px solid rgba(255,255,255,0.12);background:' + (isAvail ? 'rgba(15,23,42,0.75)' : 'rgba(15,23,42,0.35)') + ';opacity:' + (isAvail ? '1' : '0.6') + ';cursor:' + (isAvail ? 'pointer' : 'not-allowed') + ';">' +
                    '<span style="display:flex;align-items:center;gap:0.5rem;">' +
                      '<input type="radio" name="preview-service-radio" value="' + escapeHtml(o.service_type) + '"' + (checked ? ' checked' : '') + (isAvail ? '' : ' disabled') + '>' +
                      '<strong style="color:#F8FAFC;font-size:0.88rem;">' + escapeHtml(o.label || SERVICE_LABELS[o.service_type] || o.service_type) + '</strong>' +
                    '</span>' +
                    statusNote +
                  '</label>'
                );
              }).join('') +
            '</div>' +
          '</div>';
      } else if (resolvedLabel) {
        serviceChoiceHtml =
          '<div style="margin-top:0.5rem;font-size:0.9rem;color:#38BDF8;">Atendimento identificado: <strong>' + escapeHtml(resolvedLabel) + '</strong></div>';
      }

      var detailPlaceholder = estType === 'flexboat'
        ? 'Ex.: Water bike, Caiaque, Táxi boat, Lancha, Flexboat...'
        : (estType === 'outros' ? 'Ex.: Descrição breve do atendimento (opcional)' : 'Observação opcional');

      var showDetailInput = estType === 'flexboat' || estType === 'outros';
      var detailHtml = showDetailInput
        ? '<div class="gp-field" style="margin-top:0.85rem;">' +
            '<label class="gp-label" for="voucher-service-detail">Detalhe do atendimento (opcional)</label>' +
            '<input type="text" id="voucher-service-detail" class="gp-input" maxlength="160" placeholder="' + escapeHtml(detailPlaceholder) + '">' +
          '</div>'
        : '';

      previewCard.hidden = false;
      previewCard.innerHTML =
        '<div class="gp-info-box" style="margin-top:1rem;border:1px solid rgba(52,211,153,0.45);background:rgba(6,78,59,0.22);padding:1rem;border-radius:10px;">' +
          '<div style="font-size:0.75rem;text-transform:uppercase;letter-spacing:0.06em;color:#34D399;font-weight:800;">✓ Participante Elegível — Aguardando Confirmação</div>' +
          '<div style="font-size:1.1rem;font-weight:800;color:#F8FAFC;margin-top:0.25rem;">' + escapeHtml(pName) + '</div>' +
          '<div class="gp-muted" style="font-size:0.8rem;">Credencial: ' + escapeHtml(row.credential_code || code) + '</div>' +
          serviceChoiceHtml +
          detailHtml +
          '<div style="display:flex;gap:0.65rem;flex-wrap:wrap;margin-top:1rem;">' +
            '<button type="button" id="btn-confirm-voucher-exec" class="gp-btn gp-btn-primary">✓ Confirmar Atendimento</button>' +
            '<button type="button" id="btn-cancel-voucher-preview" class="gp-btn gp-btn-ghost">Cancelar</button>' +
          '</div>' +
        '</div>';

      pendingPreview = {
        code: row.credential_code || code,
        defaultService: resolvedService
      };

      var btnCancelPrev = document.getElementById('btn-cancel-voucher-preview');
      if (btnCancelPrev) {
        btnCancelPrev.addEventListener('click', function () {
          clearPreview();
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
          btnConfirm.textContent = 'Confirmando...';
          if (feedbackBox) {
            feedbackBox.hidden = false;
            feedbackBox.className = 'gp-alert gp-alert-info';
            feedbackBox.textContent = 'Registrando confirmação do atendimento...';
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
                  '<strong>✓ ATENDIMENTO CONFIRMADO E REGISTRADO!</strong><br>' +
                  'Participante: <strong>' + escapeHtml(cpName) + '</strong><br>' +
                  'Serviço: ' + escapeHtml(cLabel) + (confRow.service_detail ? ' — ' + escapeHtml(confRow.service_detail) : '') + '<br>' +
                  '<span class="gp-muted" style="font-size:0.8125rem;">Horário: ' + escapeHtml(formatDateTimeBr(confRow.redeemed_at || new Date().toISOString())) + '</span>';
              }
              if (!isScannerOnly) loadAttendanceHistory(client, estId);
            } else if (cst === 'duplicate' || cst === 'already_redeemed') {
              clearPreview();
              if (feedbackBox) {
                feedbackBox.hidden = false;
                feedbackBox.className = 'gp-alert gp-alert-warning';
                feedbackBox.innerHTML =
                  '<strong>⚠ VOUCHER JÁ UTILIZADO ANTERIORMENTE!</strong><br>' +
                  escapeHtml(cmsg) +
                  (confRow.redeemed_at ? '<br>Registrado em: ' + escapeHtml(formatDateTimeBr(confRow.redeemed_at)) : '') +
                  (confRow.operator_label ? '<br>Operador: ' + escapeHtml(confRow.operator_label) : '');
              }
            } else if (cst === 'wrong_category') {
              clearPreview();
              if (feedbackBox) {
                feedbackBox.hidden = false;
                feedbackBox.className = 'gp-alert gp-alert-danger';
                feedbackBox.innerHTML = '<strong>✕ SERVIÇO INCOMPATÍVEL COM ESTE ESTABELECIMENTO</strong><br>' + escapeHtml(cmsg || 'Este serviço pertence a outro nicho.');
              }
            } else {
              if (feedbackBox) {
                feedbackBox.hidden = false;
                feedbackBox.className = 'gp-alert gp-alert-danger';
                feedbackBox.innerHTML = '<strong>✕ CONFIRMAÇÃO RECUSADA</strong><br>' + escapeHtml(cmsg || 'Não foi possível confirmar o atendimento.');
              }
            }
          } catch (confErr) {
            if (feedbackBox) {
              feedbackBox.hidden = false;
              feedbackBox.className = 'gp-alert gp-alert-danger';
              feedbackBox.textContent = 'Erro ao confirmar atendimento: ' + ((confErr && confErr.message) || 'Falha de comunicação.');
            }
          } finally {
            confirmInFlight = false;
            if (btnConfirm) {
              btnConfirm.disabled = false;
              btnConfirm.textContent = '✓ Confirmar Atendimento';
            }
          }
        });
      }
    }

    if (!btnValidate || !codeInput || !feedbackBox) return;

    btnValidate.addEventListener('click', async function () {
      var code = (codeInput.value || '').trim().toUpperCase();
      var preSelectedService = (estType === 'restaurante' && serviceSelect && serviceSelect.value) ? serviceSelect.value : null;

      clearPreview();

      if (!code) {
        feedbackBox.hidden = false;
        feedbackBox.className = 'gp-alert gp-alert-danger';
        feedbackBox.textContent = 'Por favor, informe ou escaneie o código do voucher.';
        codeInput.focus();
        return;
      }

      btnValidate.disabled = true;
      feedbackBox.hidden = false;
      feedbackBox.className = 'gp-alert gp-alert-info';
      feedbackBox.textContent = 'Verificando elegibilidade do voucher...';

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
          feedbackBox.textContent = 'Resposta inválida ao consultar voucher.';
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
            '<strong>⚠ VOUCHER JÁ UTILIZADO ANTERIORMENTE!</strong><br>' +
            (row.participant_name ? 'Participante: <strong>' + escapeHtml(row.participant_name) + '</strong><br>' : '') +
            escapeHtml(msg) +
            (row.already_redeemed_at ? '<br>Utilizado em: ' + escapeHtml(formatDateTimeBr(row.already_redeemed_at)) : '') +
            (row.operator_label ? '<br>Operador: ' + escapeHtml(row.operator_label) : '');
        } else if (st === 'unauthorized') {
          feedbackBox.className = 'gp-alert gp-alert-danger';
          feedbackBox.innerHTML =
            '<strong>✕ SEM DIREITO A ESTE BENEFÍCIO</strong><br>' +
            (row.participant_name ? 'Participante: <strong>' + escapeHtml(row.participant_name) + '</strong><br>' : '') +
            escapeHtml(msg || 'O pacote/adicional do participante não inclui este serviço.');
        } else if (st === 'wrong_category') {
          feedbackBox.className = 'gp-alert gp-alert-danger';
          feedbackBox.innerHTML = '<strong>✕ SERVIÇO INCOMPATÍVEL COM ESTE ESTABELECIMENTO</strong><br>' + escapeHtml(msg || 'Este serviço pertence a outro nicho.');
        } else {
          feedbackBox.className = 'gp-alert gp-alert-danger';
          feedbackBox.innerHTML = '<strong>✕ VOUCHER INVÁLIDO OU RECUSADO</strong><br>' + escapeHtml(msg || 'Não foi possível validar o voucher.');
        }
      } catch (err) {
        feedbackBox.className = 'gp-alert gp-alert-danger';
        feedbackBox.textContent = 'Erro ao consultar voucher: ' + ((err && err.message) || 'Falha de comunicação.');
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
          var roleLabelsMap = { scanner: 'Validador de Voucher', manager: 'Gerente Operacional' };
          listEl.innerHTML = items.map(function (s) {
            var rolesArr = Array.isArray(s.roles) && s.roles.length
              ? s.roles.map(function (r) { return String(r || '').toLowerCase(); })
              : (s.role ? [String(s.role).toLowerCase()] : ['scanner']);
            var roleBadgesHtml = rolesArr.map(function (r) {
              return '<span class="gp-staff-badge" style="background:rgba(56,189,248,0.16);color:#38BDF8;border:1px solid rgba(56,189,248,0.35);">' + escapeHtml(roleLabelsMap[r] || r) + '</span>';
            }).join(' ');
            var activeBadge = s.is_active
              ? '<span class="gp-staff-badge gp-staff-badge--active">Ativo</span>'
              : '<span class="gp-staff-badge gp-staff-badge--paused">Pausado</span>';
            var accBadge = s.account_status === 'linked'
              ? '<span class="gp-staff-badge gp-staff-badge--linked">Conta vinculada</span>'
              : '<span class="gp-staff-badge gp-staff-badge--pending">Aguardando 1º acesso</span>';
            var hasScanner = rolesArr.indexOf('scanner') !== -1;
            var hasManager = rolesArr.indexOf('manager') !== -1;
            return (
              '<div class="gp-staff-card gp-staff-auth-card" data-staff-id="' + escapeHtml(s.id) + '">' +
                '<div class="gp-staff-auth-card__info">' +
                  '<div class="gp-staff-auth-card__head" style="display:flex;flex-wrap:wrap;align-items:center;gap:0.4rem;">' +
                    '<strong>' + escapeHtml(s.full_name || s.name || s.email || 'Colaborador') + '</strong> ' +
                    activeBadge + ' ' + accBadge +
                  '</div>' +
                  '<div class="gp-muted" style="font-size:0.82rem;margin-top:0.2rem;">' + escapeHtml(s.email || '') + '</div>' +
                  '<div style="display:flex;flex-wrap:wrap;gap:0.35rem;margin-top:0.4rem;">' + roleBadgesHtml + '</div>' +
                  '<div class="gp-staff-roles-editor" data-roles-editor="' + escapeHtml(s.id) + '" hidden style="margin-top:0.65rem;padding:0.65rem;border-radius:8px;background:rgba(15,23,42,0.85);border:1px solid rgba(56,189,248,0.3);">' +
                    '<div style="font-size:0.78rem;font-weight:700;color:#94A3B8;margin-bottom:0.4rem;">Funções atribuídas (marque uma ou mais):</div>' +
                    '<label style="display:flex;align-items:center;gap:0.45rem;font-size:0.84rem;color:#F8FAFC;margin-bottom:0.3rem;cursor:pointer;">' +
                      '<input type="checkbox" data-edit-role="scanner"' + (hasScanner ? ' checked' : '') + '> Validador de Voucher (Scanner)' +
                    '</label>' +
                    '<label style="display:flex;align-items:center;gap:0.45rem;font-size:0.84rem;color:#F8FAFC;margin-bottom:0.5rem;cursor:pointer;">' +
                      '<input type="checkbox" data-edit-role="manager"' + (hasManager ? ' checked' : '') + '> Gerente Operacional' +
                    '</label>' +
                    '<div style="display:flex;gap:0.45rem;flex-wrap:wrap;">' +
                      '<button type="button" class="gp-btn gp-btn-primary gp-btn-sm" data-save-roles="' + escapeHtml(s.id) + '">Salvar funções</button>' +
                      '<button type="button" class="gp-btn gp-btn-ghost gp-btn-sm" data-cancel-roles="' + escapeHtml(s.id) + '">Cancelar</button>' +
                    '</div>' +
                  '</div>' +
                '</div>' +
                '<div class="gp-staff-actions">' +
                  '<button type="button" class="gp-btn gp-btn-ghost gp-btn-sm" data-open-roles-editor="' + escapeHtml(s.id) + '">Editar funções</button>' +
                  '<button type="button" class="gp-btn gp-btn-ghost gp-btn-sm" data-toggle-staff="' + escapeHtml(s.id) + '" data-active="' + (s.is_active ? 'true' : 'false') + '">' + (s.is_active ? 'Pausar' : 'Reativar') + '</button>' +
                  '<button type="button" class="gp-btn gp-btn-ghost gp-btn-sm" style="color:#ef4444;" data-remove-staff="' + escapeHtml(s.id) + '">Excluir</button>' +
                '</div>' +
              '</div>'
            );
          }).join('');
        }
      } catch (err) {
        if (loadingEl) loadingEl.hidden = true;
        showMsg('danger', 'Erro ao carregar equipe: ' + ((err && err.message) || 'falha inesperada.'));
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
          showMsg('danger', 'Informe nome completo e e-mail válido.');
          return;
        }
        if (!selectedRoles.length) {
          showMsg('danger', 'Selecione pelo menos uma função para autorizar.');
          return;
        }
        inFlight = true;
        showMsg('info', 'Registrando autorização...');
        try {
          var res = await client.rpc('bdc2027_partner_staff_authorize_roles', {
            p_establishment_id: estId,
            p_email: email,
            p_full_name: name,
            p_roles: selectedRoles
          });
          if (res.error) throw res.error;
          if (!res.data || res.data.success !== true) {
            throw new Error((res.data && res.data.message) || 'O servidor não confirmou o cadastro da autorização.');
          }
          showMsg('success', res.data.message || 'Autorização registrada/atualizada com sucesso (vínculo único por e-mail).');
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
            showMsg('danger', 'Mantenha ao menos uma função marcada ou clique em "Excluir" para revogar completamente o acesso.');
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
            showMsg('success', 'Funções do colaborador atualizadas com sucesso.');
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
          if (!global.confirm('Deseja revogar o acesso deste colaborador? A conta de login dele não será excluída.')) return;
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
            showMsg('success', 'Autorização revogada com sucesso.');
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
      roleBadge.textContent = 'Funções: ' + (access.roles_label || access.role_label || staffRoles.join(' + '));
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
