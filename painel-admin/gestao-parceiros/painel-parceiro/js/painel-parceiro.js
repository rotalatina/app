/* ============================================================
   DASHBOARD DO PARCEIRO — Sessão, Métricas Reais, Cards Clicáveis
   ============================================================ */
(function (global) {
  'use strict';

  function computeMetrics(establishments) {
    var list = Array.isArray(establishments) ? establishments : [];
    var total = 0;
    var approved = 0;
    var pending = 0;
    var rejected = 0;

    list.forEach(function (item) {
      var op = (item && item.operational_details) || {};
      if (typeof op === 'string') { try { op = JSON.parse(op); } catch (_) { op = {}; } }
      // Itens na Lixeira não entram no cômputo da dashboard ativa
      if (op.soft_delete || (item && item.is_trash)) {
        return;
      }
      total += 1;
      var st = String((item && item.status) || '').toLowerCase();
      if (st === 'approved' || st === 'aprovado') {
        approved += 1;
      } else if (st === 'draft' || st === 'pending' || st === 'pendente' || st === 'submitted' || st === 'in_review' || st === 'awaiting_corrections') {
        pending += 1;
      } else if (st === 'rejected' || st === 'suspended' || st === 'rejeitado' || st === 'suspenso' || st === 'archived') {
        rejected += 1;
      }
    });

    return { total: total, approved: approved, pending: pending, rejected: rejected };
  }

  function filterEstablishments(list, query, type, status) {
    var q = String(query || '').trim().toLowerCase();
    var t = String(type || '').toLowerCase();
    var s = String(status || '').toLowerCase();

    return (Array.isArray(list) ? list : []).filter(function (item) {
      var op = (item && item.operational_details) || {};
      if (typeof op === 'string') { try { op = JSON.parse(op); } catch (_) { op = {}; } }
      // Itens na Lixeira são excluídos da listagem principal
      if (op.soft_delete || (item && item.is_trash)) {
        return false;
      }

      var name = String((item && (item.display_name || item.name)) || '').toLowerCase();
      var itemType = String((item && (item.establishment_type || item.type)) || '').toLowerCase();
      var itemStatus = String((item && item.status) || '').toLowerCase();

      if (q && name.indexOf(q) === -1) return false;
      if (t && itemType !== t) return false;
      if (s) {
        if (s === 'approved' && itemStatus !== 'approved' && itemStatus !== 'aprovado') return false;
        if (s === 'pending' && itemStatus !== 'draft' && itemStatus !== 'pending' && itemStatus !== 'submitted' && itemStatus !== 'in_review' && itemStatus !== 'awaiting_corrections') return false;
        if (s === 'rejected' && itemStatus !== 'rejected' && itemStatus !== 'suspended' && itemStatus !== 'archived') return false;
      }
      return true;
    });
  }

  function partitionEstablishments(list) {
    var active = [];
    var trash = [];
    (Array.isArray(list) ? list : []).forEach(function (item) {
      var op = (item && item.operational_details) || {};
      if (typeof op === 'string') { try { op = JSON.parse(op); } catch (_) { op = {}; } }
      if (op.soft_delete || (item && item.is_trash)) {
        trash.push(item);
      } else {
        active.push(item);
      }
    });
    return { active: active, trash: trash };
  }

  var TYPE_LABELS = {
    pousada: 'Pousada / Hospedagem',
    restaurante: 'Restaurante / Bar',
    flexboat: 'Transporte Marítimo',
    outros: 'Serviços'
  };

  var STATUS_MAP = {
    draft: { label: 'Rascunho', cls: 'gp-status--review' },
    approved: { label: 'Aprovado', cls: 'gp-status--approved' },
    submitted: { label: 'Aguardando Análise', cls: 'gp-status--submitted' },
    in_review: { label: 'Em Análise', cls: 'gp-status--review' },
    awaiting_corrections: { label: 'Correções Solicitadas', cls: 'gp-status--corrections' },
    rejected: { label: 'Rejeitado', cls: 'gp-status--rejected' },
    suspended: { label: 'Suspenso', cls: 'gp-status--suspended' },
    archived: { label: 'Arquivado', cls: 'gp-status--archived' }
  };

  function getFallbackIcon(type) {
    if (type === 'restaurante') return '🍽️';
    if (type === 'flexboat') return '⛵';
    if (type === 'outros') return '⭐';
    return '🏨';
  }

  function renderEstablishments(listEl, emptyEl, items) {
    if (!listEl || !emptyEl) return;
    if (!items.length) {
      listEl.hidden = true;
      listEl.innerHTML = '';
      emptyEl.hidden = false;
      return;
    }
    emptyEl.hidden = true;
    listEl.hidden = false;

    listEl.innerHTML = items.map(function (est) {
      var id = encodeURIComponent(est.id || '');
      var name = est.display_name || est.name || 'Sem nome';
      var rawType = est.establishment_type || est.type || 'pousada';
      var typeLabel = TYPE_LABELS[rawType] || rawType;
      var rawStatus = String(est.status || 'submitted').toLowerCase();
      var statusInfo = (global.GPPartnerCore && typeof global.GPPartnerCore.getStatusInfo === 'function')
        ? global.GPPartnerCore.getStatusInfo(rawStatus)
        : (STATUS_MAP[rawStatus] || { label: est.status || 'Pendente', cls: 'gp-status--pending' });

      var photoUrl = null;
      if (global.GPPartnerCore && typeof global.GPPartnerCore.getCoverPhotoUrl === 'function') {
        photoUrl = global.GPPartnerCore.getCoverPhotoUrl(null, est.id, est.photos) || null;
      } else {
        if (Array.isArray(est.photos) && est.photos.length > 0) {
          var firstPhoto = est.photos[0];
          photoUrl = typeof firstPhoto === 'string' ? firstPhoto : (firstPhoto && (firstPhoto.value || firstPhoto.url || firstPhoto.path)) || null;
        } else if (typeof est.photos === 'string' && est.photos) {
          photoUrl = est.photos;
        }
        if (photoUrl && typeof photoUrl === 'string' && !photoUrl.startsWith('http') && !photoUrl.startsWith('/') && !photoUrl.startsWith('blob:')) {
          photoUrl = 'https://dsiyqphktrpjohzpixyx.supabase.co/storage/v1/object/public/event-media/' + photoUrl.replace(/^\/+/, '');
        }
      }

      var coverHtml = '';
      if (photoUrl && (photoUrl.startsWith('http') || photoUrl.startsWith('/') || photoUrl.startsWith('blob:'))) {
        coverHtml = '<img src="' + photoUrl + '" alt="' + name + '" class="gp-est-card-img" loading="lazy">';
      } else {
        var icon = getFallbackIcon(rawType);
        coverHtml =
          '<div class="gp-est-card-placeholder" aria-hidden="true">' +
            '<span class="gp-est-card-fallback-icon">' + icon + '</span>' +
          '</div>';
      }

      var city = est.city || 'Araçatiba, Ilha Grande';
      var state = est.state ? ' — ' + est.state : '';
      var locationText = city + state;

      var decisionReason = est.corrections_message || est.review_notes || est.suspension_reason || (est.curation && est.curation.decision_reason) || '';
      var decisionDate = est.updated_at ? new Date(est.updated_at).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '';

      var curationFeedbackHtml = '';
      if (rawStatus === 'awaiting_corrections') {
        curationFeedbackHtml =
          '<div class="gp-curation-alert gp-curation-alert--corrections" style="margin-top:0.75rem;padding:0.75rem;border-radius:6px;background:rgba(245,158,11,0.12);border:1px solid rgba(245,158,11,0.35);font-size:0.84rem;color:#FDE68A;">' +
            '<div style="font-weight:700;display:flex;align-items:center;gap:0.35rem;color:#FBBF24;">' +
              '⚠️ Ação Necessária: Correções Solicitadas' +
              (decisionDate ? '<span style="font-size:0.75rem;font-weight:normal;opacity:0.8;margin-left:auto;">' + decisionDate + '</span>' : '') +
            '</div>' +
            (est.corrections_message ? '<div style="margin-top:0.4rem;color:#FFFBEB;"><strong>Mensagem da Curadoria:</strong> ' + est.corrections_message + '</div>' : '') +
            (est.review_notes && est.review_notes !== est.corrections_message ? '<div style="margin-top:0.25rem;font-size:0.78rem;opacity:0.9;"><strong>Parecer:</strong> ' + est.review_notes + '</div>' : '') +
            '<div style="margin-top:0.5rem;font-size:0.78rem;color:#FDE68A;text-decoration:underline;">Clique no card para abrir o formulário e enviar os ajustes solicitados.</div>' +
          '</div>';
      } else if (rawStatus === 'approved') {
        curationFeedbackHtml =
          '<div class="gp-curation-alert gp-curation-alert--approved" style="margin-top:0.75rem;padding:0.6rem 0.75rem;border-radius:6px;background:rgba(16,185,129,0.1);border:1px solid rgba(16,185,129,0.3);font-size:0.82rem;color:#A7F3D0;">' +
            '<div style="font-weight:700;color:#34D399;display:flex;align-items:center;gap:0.35rem;">' +
              '✓ Cadastro Aprovado pela Curadoria' +
              (decisionDate ? '<span style="font-size:0.75rem;font-weight:normal;opacity:0.8;margin-left:auto;">' + decisionDate + '</span>' : '') +
            '</div>' +
            (decisionReason ? '<div style="margin-top:0.25rem;color:#ECFDF5;font-size:0.8rem;">' + decisionReason + '</div>' : '') +
          '</div>';
      } else if (rawStatus === 'rejected') {
        curationFeedbackHtml =
          '<div class="gp-curation-alert gp-curation-alert--rejected" style="margin-top:0.75rem;padding:0.75rem;border-radius:6px;background:rgba(239,68,68,0.1);border:1px solid rgba(239,68,68,0.3);font-size:0.82rem;color:#FECACA;">' +
            '<div style="font-weight:700;color:#F87171;display:flex;align-items:center;gap:0.35rem;">' +
              '✕ Proposta Rejeitada' +
              (decisionDate ? '<span style="font-size:0.75rem;font-weight:normal;opacity:0.8;margin-left:auto;">' + decisionDate + '</span>' : '') +
            '</div>' +
            (decisionReason ? '<div style="margin-top:0.25rem;color:#FEF2F2;"><strong>Motivo:</strong> ' + decisionReason + '</div>' : '') +
          '</div>';
      } else if (rawStatus === 'suspended') {
        curationFeedbackHtml =
          '<div class="gp-curation-alert gp-curation-alert--suspended" style="margin-top:0.75rem;padding:0.75rem;border-radius:6px;background:rgba(100,116,139,0.15);border:1px solid rgba(100,116,139,0.35);font-size:0.82rem;color:#E2E8F0;">' +
            '<div style="font-weight:700;color:#CBD5E1;display:flex;align-items:center;gap:0.35rem;">' +
              '⏸ Cadastro Suspenso' +
              (decisionDate ? '<span style="font-size:0.75rem;font-weight:normal;opacity:0.8;margin-left:auto;">' + decisionDate + '</span>' : '') +
            '</div>' +
            (decisionReason ? '<div style="margin-top:0.25rem;"><strong>Motivo:</strong> ' + decisionReason + '</div>' : '') +
          '</div>';
      }

      var isCollaboratorOnly = !(est.partner_is_owner === true || est.is_admin_view === true);
      var canEditEst = Boolean(est.can_edit_establishment === true && (est.partner_is_owner === true || est.is_admin_view === true));
      var canDeleteEst = Boolean(est.can_delete_establishment === true && est.partner_is_owner === true);
      var estRoles = Array.isArray(est.partner_roles) && est.partner_roles.length
        ? est.partner_roles.map(function (r) { return String(r || '').toLowerCase(); })
        : (est.partner_role ? [String(est.partner_role).toLowerCase()] : []);
      var isScannerOnlyCard = isCollaboratorOnly && estRoles.length === 1 && estRoles[0] === 'scanner';
      var roleLabelDisplay = est.partner_roles_label || est.partner_role_label || '';
      var rolePillHtml = isCollaboratorOnly && roleLabelDisplay
        ? '<span class="gp-status-pill" style="background:rgba(56,189,248,0.16);color:#38BDF8;border:1px solid rgba(56,189,248,0.35);font-size:0.74rem;">Funções: ' + roleLabelDisplay + '</span>'
        : '';
      var isDraftCard = rawStatus === 'draft' || rawStatus === 'in_progress';
      var cardPrimaryHref = resolveEstablishmentHref(est);
      var primaryActionLabel = isDraftCard
        ? 'Continuar rascunho →'
        : (isScannerOnlyCard ? 'Abrir Leitor de Voucher →' : 'Acessar Área →');

      return (
        '<div class="gp-est-item gp-est-card">' +
          '<a href="' + cardPrimaryHref + '" class="gp-est-card-link-wrap" style="text-decoration:none;color:inherit;display:block;">' +
            '<div class="gp-est-card-cover">' +
              coverHtml +
              '<span class="gp-est-card-badge-type">' + typeLabel + '</span>' +
            '</div>' +
            '<div class="gp-est-card-content">' +
              '<div class="gp-est-card-header">' +
                '<h3 class="gp-est-card-name">' + name + '</h3>' +
                (isScannerOnlyCard ? '' : '<span class="gp-status-pill ' + statusInfo.cls + '">' + statusInfo.label + '</span>') +
              '</div>' +
              '<p class="gp-est-card-meta">📍 ' + locationText + (rolePillHtml ? ' ' + rolePillHtml : '') + '</p>' +
              (isScannerOnlyCard ? '' : curationFeedbackHtml) +
            '</div>' +
          '</a>' +
          '<div class="gp-est-card-actions" style="display:flex;gap:0.5rem;flex-wrap:wrap;margin-top:0.75rem;padding:0.75rem 1rem;border-top:1px solid rgba(255,255,255,0.08);background:rgba(0,0,0,0.15);border-radius:0 0 8px 8px;">' +
            '<a href="' + cardPrimaryHref + '" class="gp-btn gp-btn-primary gp-btn-sm" style="flex:1;min-width:140px;text-align:center;">' + primaryActionLabel + '</a>' +
            (canEditEst && !isDraftCard ? '<a href="../cadastro-estabelecimento/index.html?id=' + id + '" class="gp-btn gp-btn-ghost gp-btn-sm">Editar</a>' : '') +
            (canDeleteEst ? '<button type="button" class="gp-btn gp-btn-danger-outline gp-btn-sm gp-btn-trash-est" data-est-id="' + id + '" data-est-name="' + name.replace(/"/g, '&quot;') + '" title="Mover este estabelecimento para a Lixeira">🗑️ Excluir</button>' : '') +
          '</div>' +
        '</div>'
      );
    }).join('');
  }

  function renderTrash(listEl, emptyEl, items) {
    if (!listEl || !emptyEl) return;
    if (!items || !items.length) {
      listEl.hidden = true;
      listEl.innerHTML = '';
      emptyEl.hidden = false;
      return;
    }
    emptyEl.hidden = true;
    listEl.hidden = false;

    listEl.innerHTML = items.map(function (est) {
      var id = est.id || '';
      var name = est.display_name || est.name || 'Sem nome';
      var rawType = est.establishment_type || est.type || 'pousada';
      var typeLabel = TYPE_LABELS[rawType] || rawType;
      var op = est.operational_details || {};
      if (typeof op === 'string') { try { op = JSON.parse(op); } catch (_) { op = {}; } }
      var softDel = op.soft_delete || {};

      var deletedAt = softDel.deleted_at || est.updated_at || est.created_at;
      var deletedDateFormatted = deletedAt
        ? new Date(deletedAt).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })
        : 'Recente';

      var expiresAt = softDel.expires_at || (deletedAt ? new Date(new Date(deletedAt).getTime() + 5 * 24 * 60 * 60 * 1000).toISOString() : null);
      var diffMs = expiresAt ? new Date(expiresAt).getTime() - Date.now() : 0;
      var isExpired = diffMs <= 0;

      var countdownHtml = '';
      if (isExpired) {
        countdownHtml = '<span class="gp-trash-countdown-badge gp-trash-countdown-badge--expired">Prazo expirado — Em arquivamento permanente</span>';
      } else {
        var days = Math.floor(diffMs / (24 * 60 * 60 * 1000));
        var hours = Math.floor((diffMs % (24 * 60 * 60 * 1000)) / (60 * 60 * 1000));
        var mins = Math.floor((diffMs % (60 * 60 * 1000)) / (60 * 1000));
        if (days >= 1) {
          countdownHtml = '<span class="gp-trash-countdown-badge gp-trash-countdown-badge--warning">⏱️ Expira em ' + days + ' dia' + (days > 1 ? 's' : '') + (hours > 0 ? ', ' + hours + 'h' : '') + '</span>';
        } else {
          countdownHtml = '<span class="gp-trash-countdown-badge gp-trash-countdown-badge--danger">⚠️ Expira em ' + hours + 'h ' + mins + 'min</span>';
        }
      }

      return (
        '<article class="gp-trash-card" data-est-id="' + id + '">' +
          '<div class="gp-trash-card-head">' +
            '<div>' +
              '<h3 class="gp-trash-card-title">' + name + '</h3>' +
              '<span class="gp-trash-card-id" title="ID do Estabelecimento">ID: ' + id + '</span>' +
            '</div>' +
            '<span class="gp-status-pill gp-status--archived">🗑️ Na Lixeira</span>' +
          '</div>' +
          '<div class="gp-trash-meta-grid">' +
            '<div><strong>Tipo:</strong> ' + typeLabel + '</div>' +
            '<div><strong>Excluído em:</strong> ' + deletedDateFormatted + '</div>' +
            '<div><strong>Prazo Restante:</strong> ' + countdownHtml + '</div>' +
          '</div>' +
          '<div class="gp-trash-card-actions">' +
            (isExpired
              ? '<button type="button" class="gp-btn gp-btn-ghost gp-btn-sm" disabled title="O prazo de 5 dias expirou. Este cadastro não pode mais ser restaurado pelo parceiro.">Prazo expirado</button>'
              : '<button type="button" class="gp-btn gp-btn-primary gp-btn-sm gp-btn-restore-est" data-est-id="' + id + '" data-est-name="' + name.replace(/"/g, '&quot;') + '">♻️ Recuperar cadastro</button>'
            ) +
          '</div>' +
        '</article>'
      );
    }).join('');
  }

  function showToast(msg, type) {
    if (typeof document === 'undefined') return;
    var toast = document.createElement('div');
    toast.className = 'gp-toast gp-toast--' + (type || 'info');
    toast.textContent = msg;
    toast.style.cssText =
      'position:fixed;bottom:24px;right:24px;z-index:99999;padding:12px 20px;border-radius:8px;' +
      'color:#FFF;font-size:0.9rem;font-weight:600;box-shadow:0 10px 15px -3px rgba(0,0,0,0.5);' +
      'transition:opacity 0.25s ease, transform 0.25s ease;transform:translateY(10px);opacity:0;' +
      (type === 'error' ? 'background:#EF4444;border:1px solid #DC2626;' :
       type === 'success' ? 'background:#10B981;border:1px solid #059669;' :
       'background:#1E293B;border:1px solid #38BDF8;');
    document.body.appendChild(toast);
    setTimeout(function () {
      toast.style.transform = 'translateY(0)';
      toast.style.opacity = '1';
    }, 10);
    setTimeout(function () {
      toast.style.transform = 'translateY(10px)';
      toast.style.opacity = '0';
      setTimeout(function () {
        if (toast.parentNode) toast.parentNode.removeChild(toast);
      }, 300);
    }, 4500);
  }

  function isTechnicalLog(str) {
    if (!str || typeof str !== 'string') return true;
    var s = str.trim();
    if (!s) return true;
    if (/\[\d{4}-\d{2}-\d{2}[^\]]*\]/.test(s)) return true;
    if (/auditoria automatizada/i.test(s)) return true;
    if (/homologação/i.test(s)) return true;
    if (/OS\s*\d+/i.test(s)) return true;
    if (/restaurado para/i.test(s)) return true;
    if (/pós-teste/i.test(s)) return true;
    if (/transição interna/i.test(s)) return true;
    if (/auto-curation/i.test(s)) return true;
    return false;
  }

  function extractInboxMessages(establishments) {
    var messages = [];
    (Array.isArray(establishments) ? establishments : []).forEach(function (est) {
      var op = est.operational_details || {};
      if (typeof op === 'string') {
        try { op = JSON.parse(op); } catch (e) { op = {}; }
      }
      var curation = op.curation || {};
      var history = Array.isArray(curation.history) ? curation.history : [];

      history.forEach(function (h, idx) {
        var isMsg = h.type === 'admin_message' || h.event_type === 'admin_message' || h.action === 'message' || h.action === 'notice';
        var isAwaiting = h.action === 'awaiting_corrections';
        var isUnread = h.read === false;

        var cleanReason = '';
        if (h.reason && !isTechnicalLog(h.reason)) {
          cleanReason = h.reason;
        } else if (h.decision_reason && !isTechnicalLog(h.decision_reason)) {
          cleanReason = h.decision_reason;
        } else if (h.review_notes && !isTechnicalLog(h.review_notes)) {
          cleanReason = h.review_notes;
        }

        var correctionsMsg = h.corrections_message || h.message || h.text || '';
        if (isTechnicalLog(correctionsMsg)) {
          correctionsMsg = '';
        }

        messages.push({
          id: h.id || ('msg-' + est.id + '-' + idx),
          rawItem: h,
          establishment: est,
          establishmentId: est.id,
          establishmentName: est.display_name || est.name || 'Estabelecimento',
          action: h.action || (isMsg ? 'message' : 'notice'),
          type: h.type || (isMsg ? 'admin_message' : 'status_update'),
          senderLabel: h.sender_label || h.sender || 'Curadoria Oficial',
          reason: cleanReason,
          correctionsMessage: correctionsMsg,
          date: h.decided_at || h.created_at || est.updated_at || est.created_at,
          read: h.read !== false,
          isUnread: isUnread,
          isActionRequired: isAwaiting || (isMsg && isUnread)
        });
      });

      if (est.corrections_message && !isTechnicalLog(est.corrections_message) && !history.some(function (h) { return (h.corrections_message || h.text || h.message) === est.corrections_message; })) {
        messages.push({
          id: 'msg-cur-' + est.id,
          establishment: est,
          establishmentId: est.id,
          establishmentName: est.display_name || est.name || 'Estabelecimento',
          action: est.status === 'awaiting_corrections' ? 'awaiting_corrections' : 'notice',
          type: 'admin_message',
          senderLabel: 'Curadoria Oficial',
          reason: (est.review_notes && !isTechnicalLog(est.review_notes)) ? est.review_notes : '',
          correctionsMessage: est.corrections_message,
          date: est.updated_at || est.created_at,
          read: false,
          isUnread: true,
          isActionRequired: true
        });
      } else if (est.review_notes && !isTechnicalLog(est.review_notes) && !history.length && !messages.length) {
        messages.push({
          id: 'msg-notes-' + est.id,
          establishment: est,
          establishmentId: est.id,
          establishmentName: est.display_name || est.name || 'Estabelecimento',
          action: est.status || 'notice',
          type: 'admin_message',
          senderLabel: 'Curadoria Oficial',
          reason: est.review_notes,
          correctionsMessage: '',
          date: est.updated_at || est.created_at,
          read: false,
          isUnread: true,
          isActionRequired: est.status === 'awaiting_corrections'
        });
      }
    });

    messages.sort(function (a, b) {
      return new Date(b.date || 0) - new Date(a.date || 0);
    });

    return messages;
  }

  // Hospedagens vendidas, Fase 3a (10/12/2026) — 1º aviso "vendeu" ao dono.
  // A Caixa de Entrada e o sino passam a ler também a fila de
  // notificações (app_bdc2027_notifications), onde o gatilho
  // bdc2027_notify_lodging_event enfileira 'lodging_sold_to_owner'
  // quando a reserva é confirmada. O aviso NÃO revela o nome nem o
  // e-mail de quem comprou (Decisões 9/10): só pousada, quarto,
  // unidade, datas e pedido. Os nomes só aparecem para a pousada
  // depois do 2º aviso manual do Max. Não depende do provedor de
  // e-mail: o painel lê a fila direto; o e-mail sai quando o
  // provedor ligar. O "lido" fica no aparelho (localStorage), como
  // o sino do admin.
  var LODGING_SOLD_READ_KEY = 'gp_partner_read_lodging_notifs';

  function getReadLodgingSoldIds() {
    try {
      var raw = global.localStorage && global.localStorage.getItem(LODGING_SOLD_READ_KEY);
      var parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch (e) {
      return [];
    }
  }

  function markLodgingSoldAsRead(notificationId) {
    try {
      var ids = getReadLodgingSoldIds();
      if (ids.indexOf(String(notificationId)) === -1) {
        ids.push(String(notificationId));
        global.localStorage.setItem(LODGING_SOLD_READ_KEY, JSON.stringify(ids));
      }
    } catch (e) {}
  }

  async function loadLodgingSoldNotifications(client, establishments) {
    if (!client || !Array.isArray(establishments) || !establishments.length) return [];
    var innIds = establishments.map(function (e) { return e && e.inn_id; }).filter(function (id) { return !!id; });
    if (!innIds.length) return [];
    try {
      var res = await client
        .from('app_bdc2027_notifications')
        .select('id, event_type, subject, body, variables, order_id, registration_id, inn_id, created_at, status')
        .eq('event_type', 'lodging_sold_to_owner')
        .in('inn_id', innIds)
        .order('created_at', { ascending: false })
        .limit(50);
      if (res.error || !Array.isArray(res.data)) return [];
      return res.data;
    } catch (e) {
      return [];
    }
  }

  function extractLodgingSoldMessages(notifications, establishments) {
    var readIds = getReadLodgingSoldIds();
    var estByReg = {};
    var estByInn = {};
    (Array.isArray(establishments) ? establishments : []).forEach(function (est) {
      if (est.id) estByReg[String(est.id)] = est;
      if (est.inn_id) estByInn[String(est.inn_id)] = est;
    });
    return (Array.isArray(notifications) ? notifications : []).map(function (n) {
      var est = (n.registration_id && estByReg[String(n.registration_id)]) ||
        (n.inn_id && estByInn[String(n.inn_id)]) || null;
      var isRead = readIds.indexOf(String(n.id)) !== -1;
      return {
        id: 'lodging-sold-' + n.id,
        notificationId: n.id,
        rawItem: null,
        establishment: est,
        establishmentId: est ? est.id : (n.registration_id || null),
        establishmentName: est ? (est.display_name || est.name || 'Pousada') : 'Pousada',
        action: 'lodging_sold',
        type: 'lodging_sold',
        senderLabel: 'Rota Latina',
        reason: '',
        correctionsMessage: n.body || n.subject || 'Um quarto foi vendido.',
        date: n.created_at,
        read: isRead,
        isUnread: !isRead,
        // Conta no selo do sino até ser lido, como as mensagens da
        // curadoria não lidas — é informativo, não é uma ação.
        isActionRequired: !isRead
      };
    });
  }

  function renderInbox(inboxEl, emptyEl, messages) {
    if (!inboxEl || !emptyEl) return;
    if (!messages.length) {
      inboxEl.hidden = true;
      inboxEl.innerHTML = '';
      emptyEl.hidden = false;
      return;
    }

    emptyEl.hidden = true;
    inboxEl.hidden = false;

    var actionBadgeMap = {
      approved: { label: '✓ Aprovado', cls: 'gp-inbox-badge--approved' },
      awaiting_corrections: { label: '⚠️ Correções Solicitadas', cls: 'gp-inbox-badge--corrections' },
      rejected: { label: '✕ Proposta Rejeitada', cls: 'gp-inbox-badge--rejected' },
      suspended: { label: '⏸ Cadastro Suspenso', cls: 'gp-inbox-badge--suspended' },
      notice: { label: 'Comunicado da Curadoria', cls: 'gp-inbox-badge--notice' },
      message: { label: 'Comunicado da Curadoria', cls: 'gp-inbox-badge--notice' },
      admin_message: { label: 'Comunicado da Curadoria', cls: 'gp-inbox-badge--notice' },
      lodging_sold: { label: 'Quarto vendido', cls: 'gp-inbox-badge--approved' }
    };

    inboxEl.innerHTML = messages.map(function (msg) {
      var badge = actionBadgeMap[msg.action] || actionBadgeMap.notice;
      var dateFormatted = msg.date
        ? new Date(msg.date).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' })
        : 'Recente';

      var msgContent = msg.correctionsMessage || '';
      var officialParecer = (msg.reason && !isTechnicalLog(msg.reason) && msg.reason !== msg.correctionsMessage)
        ? msg.reason
        : '';

      var msgHtml = '';
      if (msgContent) {
        msgHtml =
          '<div class="gp-inbox-msg-block">' +
            '<span class="gp-inbox-label">Mensagem:</span>' +
            '<div class="gp-inbox-text">' + msgContent + '</div>' +
          '</div>';
      }

      var parecerHtml = '';
      if (officialParecer) {
        parecerHtml =
          '<div class="gp-inbox-parecer-block">' +
            '<span class="gp-inbox-label">Parecer da Curadoria:</span>' +
            '<div class="gp-inbox-text">' + officialParecer + '</div>' +
          '</div>';
      }

      var estId = encodeURIComponent(msg.establishmentId || '');

      return (
        '<article class="gp-inbox-card" data-msg-id="' + msg.id + '">' +
          '<header class="gp-inbox-card-header">' +
            '<div class="gp-inbox-card-heading">' +
              '<span class="gp-inbox-badge ' + badge.cls + '">' + badge.label + '</span>' +
              '<h3 class="gp-inbox-est-name">' + msg.establishmentName + '</h3>' +
            '</div>' +
            '<time class="gp-inbox-date" datetime="' + (msg.date || '') + '">' + dateFormatted + '</time>' +
          '</header>' +
          msgHtml +
          parecerHtml +
          '<footer class="gp-inbox-card-footer">' +
            (msg.type !== 'lodging_sold' && msg.isActionRequired && msg.establishment && msg.establishment.can_edit_establishment === true && (msg.establishment.partner_is_owner === true || msg.establishment.is_admin_view === true)
              ? '<a href="../cadastro-estabelecimento/index.html?id=' + estId + '" class="gp-btn gp-btn-primary gp-btn-sm gp-inbox-action-primary">✏️ Abrir Cadastro e Reenviar Correções</a>'
              : ''
            ) +
            (msg.establishmentId
              ? '<a href="' + resolveEstablishmentHref(msg.establishment || { id: msg.establishmentId }) + '" class="gp-btn gp-btn-ghost gp-btn-sm gp-inbox-action-secondary">Ver Área do Estabelecimento →</a>'
              : ''
            ) +
          '</footer>' +
        '</article>'
      );
    }).join('');
  }

  function resolveEstablishmentHref(est) {
    if (global.GPPartnerCore && typeof global.GPPartnerCore.resolveEstablishmentHref === 'function') {
      var href = global.GPPartnerCore.resolveEstablishmentHref(est, '../');
      return href.replace(/^\.\.\/painel-parceiro\//, '');
    }
    var safeId = encodeURIComponent((est && est.id) || '');
    var st = String((est && est.status) || '').toLowerCase();
    if (st === 'draft' || st === 'in_progress') {
      return '../cadastro-estabelecimento/index.html?id=' + safeId;
    }
    var niche = String((est && (est.establishment_type || est.type)) || 'pousada').toLowerCase();
    if (niche === 'restaurante') return '../restaurantes/index.html?id=' + safeId;
    if (niche === 'flexboat') return '../transporte-maritimo/index.html?id=' + safeId;
    if (niche === 'outros') return '../outros-parceiros/index.html?id=' + safeId;
    return 'estabelecimento/index.html?id=' + safeId;
  }

  async function initDashboard() {
    var loadingEl = document.getElementById('dash-loading');
    var contentEl = document.getElementById('dash-content');
    if (!loadingEl || !contentEl) return;

    var client = global.GPAuth && global.GPAuth.getClient();
    if (!client) {
      loadingEl.textContent = 'Erro ao inicializar cliente de autenticação.';
      return;
    }

    var sessionRes = await client.auth.getSession();
    var session = sessionRes && sessionRes.data && sessionRes.data.session;
    if (!session || !session.user) {
      global.location.replace('../criar-conta/index.html');
      return;
    }

    var user = session.user;
    if (typeof client.auth.getUser === 'function') {
      try {
        var freshUserRes = await client.auth.getUser();
        if (freshUserRes && freshUserRes.error) {
          try { await client.auth.signOut({ scope: 'local' }); } catch (_) {}
          global.location.replace('../criar-conta/index.html');
          return;
        }
        if (freshUserRes && freshUserRes.data && freshUserRes.data.user) {
          user = freshUserRes.data.user;
        }
      } catch (_) {}
    }
    var meta = user.user_metadata || {};
    var ownerName = String(meta.full_name || '').trim() || 'Parceiro';

    var greetingEl = document.getElementById('dash-greeting');
    var emailEl = document.getElementById('dash-email');
    if (greetingEl) greetingEl.textContent = 'Olá, ' + ownerName;
    if (emailEl) emailEl.textContent = user.email || '—';

    function normalizeEstItem(item) {
      var op = (global.GPPartnerCore && typeof global.GPPartnerCore.parseOperationalDetails === 'function')
        ? global.GPPartnerCore.parseOperationalDetails(item.operational_details)
        : (function () {
            var rawOp = item.operational_details || {};
            if (typeof rawOp === 'string') {
              try { rawOp = JSON.parse(rawOp); } catch (e) { rawOp = {}; }
            }
            return rawOp;
          })();
      var normalizedPhotos = (global.GPPartnerCore && typeof global.GPPartnerCore.normalizePhotoList === 'function')
        ? global.GPPartnerCore.normalizePhotoList(item.photos)
        : (Array.isArray(item.photos) ? item.photos : []);
      var curation = op.curation || {};
      return {
        id: item.id,
        inn_id: item.inn_id || null,
        name: item.display_name || 'Sem nome',
        display_name: item.display_name || 'Sem nome',
        type: item.establishment_type || 'pousada',
        establishment_type: item.establishment_type || 'pousada',
        status: item.status || 'submitted',
        city: item.city || '',
        state: item.state || '',
        photos: normalizedPhotos,
        created_at: item.created_at,
        updated_at: item.updated_at,
        corrections_message: item.corrections_message || curation.corrections_message || '',
        review_notes: item.review_notes || curation.decision_reason || '',
        suspension_reason: item.suspension_reason || '',
        operational_details: op,
        curation: curation,
        partner_is_owner: item.partner_is_owner === true,
        is_admin_view: Boolean(item.is_admin_view),
        partner_role: item.partner_role || null,
        partner_role_label: item.partner_role_label || null,
        partner_roles: Array.isArray(item.partner_roles) ? item.partner_roles : (item.partner_role ? [item.partner_role] : []),
        partner_roles_label: item.partner_roles_label || item.partner_role_label || null,
        permissions: item.permissions || null,
        can_manage_team: item.can_manage_team === true,
        can_validate_vouchers: item.can_validate_vouchers === true,
        can_edit_establishment: item.can_edit_establishment === true,
        can_delete_establishment: item.can_delete_establishment === true
      };
    }

    // OS 84753: Banner de aviso quando redirecionado por revogação ou falta de autorização
    function renderAccessDeniedBanner() {
      if (typeof document === 'undefined' || !global.location) return;
      var qParams = new URLSearchParams(global.location.search || '');
      var deniedReason = String(qParams.get('access_denied') || '').toLowerCase();
      if (!deniedReason) return;
      var existing = document.getElementById('gp-access-denied-banner');
      if (existing) existing.remove();
      var banner = document.createElement('div');
      banner.id = 'gp-access-denied-banner';
      banner.setAttribute('role', 'alert');
      banner.style.cssText =
        'margin:0 0 1.25rem 0;padding:1rem 1.25rem;border-radius:10px;' +
        'background:rgba(239,68,68,0.14);border:1px solid rgba(239,68,68,0.45);' +
        'color:#FEE2E2;font-size:0.92rem;line-height:1.45;display:flex;align-items:flex-start;justify-content:space-between;gap:1rem;';
      var msgHtml = deniedReason === 'revoked'
        ? '<div><strong style="color:#FCA5A5;display:block;margin-bottom:0.25rem;">Acesso ao estabelecimento revogado ou desativado</strong>Sua autorização para este estabelecimento não está mais ativa. Sua conta global continua preservada, mas o acesso delegado só pode ser restabelecido mediante uma nova autorização válida do proprietário.</div>'
        : '<div><strong style="color:#FCA5A5;display:block;margin-bottom:0.25rem;">Acesso não autorizado</strong>Você não possui permissão administrativa ou vínculo ativo para executar esta operação.</div>';
      banner.innerHTML = msgHtml + '<button type="button" aria-label="Fechar aviso" style="background:transparent;border:none;color:#FCA5A5;font-size:1.1rem;cursor:pointer;padding:0.15rem 0.4rem;">✕</button>';
      var closeBtn = banner.querySelector('button');
      if (closeBtn) {
        closeBtn.addEventListener('click', function () { banner.remove(); });
      }
      contentEl.insertBefore(banner, contentEl.firstChild);
    }
    renderAccessDeniedBanner();

    async function fetchLatestDashboardContext() {
      var freshList = [];
      var freshCtx = null;
      var okRpc = false;
      try {
        var entryRes = await client.rpc('bdc2027_partner_get_my_entry_context');
        if (entryRes && !entryRes.error && entryRes.data && entryRes.data.success !== false) {
          freshCtx = entryRes.data;
          if (Array.isArray(freshCtx.establishments)) {
            freshList = freshCtx.establishments.map(normalizeEstItem);
            okRpc = true;
          }
          if (freshCtx.account_prefill && freshCtx.account_prefill.full_name && ownerName === 'Parceiro') {
            ownerName = String(freshCtx.account_prefill.full_name).trim();
            if (greetingEl) greetingEl.textContent = 'Olá, ' + ownerName;
          }
          if (freshCtx.link_result && freshCtx.link_result.linked_count > 0) {
            var nLinkedCtx = freshCtx.link_result.linked_count;
            showToast('Seu acesso foi vinculado automaticamente a ' + nLinkedCtx + (nLinkedCtx === 1 ? ' estabelecimento.' : ' estabelecimentos.'), 'success');
          }
        }
      } catch (entryErr) {
        console.warn('Fallback para listagem de estabelecimentos:', entryErr && entryErr.message);
      }

      if (!okRpc) {
        try {
          var rpcEstRes = await client.rpc('bdc2027_partner_staff_list_my_establishments');
          if (rpcEstRes && !rpcEstRes.error && rpcEstRes.data) {
            var rpcPayload = rpcEstRes.data;
            var rpcList = Array.isArray(rpcPayload)
              ? rpcPayload
              : (Array.isArray(rpcPayload.establishments) ? rpcPayload.establishments : null);
            if (Array.isArray(rpcList)) {
              freshList = rpcList.map(normalizeEstItem);
              okRpc = true;
              if (rpcPayload.link_result && rpcPayload.link_result.linked_count > 0) {
                var nLinked = rpcPayload.link_result.linked_count;
                showToast('Seu acesso foi vinculado automaticamente a ' + nLinked + (nLinked === 1 ? ' estabelecimento.' : ' estabelecimentos.'), 'success');
              }
            }
          }
        } catch (rpcErr) {
          console.warn('Falha ao consultar estabelecimentos via RPC:', rpcErr && rpcErr.message);
        }
      }

      return { establishments: freshList, entryContext: freshCtx, loadedViaRpc: okRpc };
    }

    var initialCtx = await fetchLatestDashboardContext();
    var establishments = initialCtx.establishments;
    var entryContext = initialCtx.entryContext;
    var loadedViaRpc = initialCtx.loadedViaRpc;

    var activeEstablishments = [];
    var trashEstablishments = [];

    function updatePartition() {
      var p = partitionEstablishments(establishments);
      activeEstablishments = p.active;
      trashEstablishments = p.trash;
    }
    updatePartition();

    // OS 84741 / OS 84744: Controle de tela por access_mode real do backend
    var accessMode = entryContext && entryContext.access_mode ? String(entryContext.access_mode) : null;
    var hasOwnedOrAdmin = entryContext
      ? Boolean(entryContext.is_admin || Number(entryContext.owned_count || 0) > 0)
      : establishments.some(function (it) { return it && (it.partner_is_owner === true || it.is_admin_view === true); });
    var isNewPartnerDashboard = accessMode === 'new_partner' || (!entryContext && establishments.length === 0);
    var isCollaboratorDashboard = !isNewPartnerDashboard && (Boolean(entryContext && entryContext.is_staff_only) || (establishments.length > 0 && !hasOwnedOrAdmin));
    var isScannerOnlyDashboard = (accessMode === 'staff_scanner' || Boolean(entryContext && entryContext.is_scanner_only)) ||
      (isCollaboratorDashboard && establishments.length > 0 && establishments.every(function (it) {
        var rArr = Array.isArray(it && it.partner_roles) && it.partner_roles.length
          ? it.partner_roles.map(function (r) { return String(r || '').toLowerCase(); })
          : [String((it && it.partner_role) || '').toLowerCase()];
        return rArr.length === 1 && rArr[0] === 'scanner';
      }));

    // OS 84751: Funcionário exclusivo (can_create_establishment === false ou is_staff_only) NUNCA vê "Criar novo cadastro"
    if ((entryContext && (entryContext.can_create_establishment === false || entryContext.is_staff_only === true)) || isCollaboratorDashboard) {
      document.querySelectorAll('a[href*="cadastro-estabelecimento"], #btn-new-establishment, #btn-empty-new-establishment').forEach(function (lnk) {
        lnk.hidden = true;
        lnk.style.display = 'none';
      });
    }

    if (isNewPartnerDashboard) {
      document.querySelectorAll('#gp-portal-nav a[href*="#caixa-entrada"], #gp-portal-nav a[href*="#lixeira"]').forEach(function (lnk) {
        lnk.style.display = 'none';
      });
      var npInboxLink = document.getElementById('sidebar-inbox-link');
      if (npInboxLink) npInboxLink.style.display = 'none';
      var npTrashLink = document.getElementById('sidebar-trash-link');
      if (npTrashLink) npTrashLink.style.display = 'none';
      var npBellWrap = document.getElementById('partner-bell-container');
      if (npBellWrap) npBellWrap.style.display = 'none';
      var npMetrics = document.querySelector('.gp-metrics-grid');
      if (npMetrics) npMetrics.hidden = true;
      var npFilters = document.querySelector('.gp-filters-bar');
      if (npFilters) npFilters.hidden = true;
      var npInboxSec = document.getElementById('caixa-entrada');
      if (npInboxSec) npInboxSec.hidden = true;
      var npTrashSec = document.getElementById('lixeira');
      if (npTrashSec) npTrashSec.hidden = true;

      var npEyebrow = document.querySelector('.gp-dash-hero .gp-eyebrow');
      if (npEyebrow) npEyebrow.textContent = 'PORTAL DOS PARCEIROS — NOVO PARCEIRO';
      var npHeroBtn = document.getElementById('btn-new-establishment');
      if (npHeroBtn) npHeroBtn.textContent = 'Cadastrar meu estabelecimento';
      var npSecTitle = document.getElementById('est-section-title');
      if (npSecTitle) npSecTitle.textContent = 'Bem-vindo ao Portal dos Parceiros';
      var npEmptyEl = document.getElementById('establishments-empty');
      if (npEmptyEl) {
        var npH3 = npEmptyEl.querySelector('h3');
        var npP = npEmptyEl.querySelector('p');
        var npCta = document.getElementById('btn-empty-new-establishment');
        if (npH3) npH3.textContent = 'Comece cadastrando seu estabelecimento';
        if (npP) npP.textContent = 'Sua conta já está autenticada. Inicie o cadastro do seu estabelecimento para enviar à curadoria Rota Latina — Bachatas do Caribe 2027.';
        if (npCta) npCta.textContent = 'Cadastrar meu estabelecimento';
      }
    }

    if (isCollaboratorDashboard) {
      if (!entryContext || entryContext.can_create_establishment === false) {
        document.querySelectorAll('a[href*="cadastro-estabelecimento"]').forEach(function (lnk) {
          lnk.hidden = true;
          lnk.style.display = 'none';
        });
      }
      var trashLinkEl = document.getElementById('sidebar-trash-link');
      if (trashLinkEl) trashLinkEl.style.display = 'none';
      var trashSectionEl = document.getElementById('lixeira');
      if (trashSectionEl) trashSectionEl.hidden = true;
    }

    if (isScannerOnlyDashboard) {
      document.querySelectorAll('#gp-portal-nav a[href*="#caixa-entrada"], #gp-portal-nav a[href*="#lixeira"]').forEach(function (lnk) {
        lnk.style.display = 'none';
      });
      var inboxLinkEl = document.getElementById('sidebar-inbox-link');
      if (inboxLinkEl) inboxLinkEl.style.display = 'none';
      var bellWrapEl = document.getElementById('partner-bell-container');
      if (bellWrapEl) bellWrapEl.style.display = 'none';
      var metricsGridEl = document.querySelector('.gp-metrics-grid');
      if (metricsGridEl) metricsGridEl.hidden = true;
      var filtersBarEl = document.querySelector('.gp-filters-bar');
      if (filtersBarEl) filtersBarEl.hidden = true;
      var inboxSectionEl = document.getElementById('caixa-entrada');
      if (inboxSectionEl) inboxSectionEl.hidden = true;
      var estSectionTitleEl = document.getElementById('est-section-title');
      if (estSectionTitleEl) estSectionTitleEl.textContent = 'Validação de Vouchers';
      var heroEyebrowEl = document.querySelector('.gp-dash-hero .gp-eyebrow');
      if (heroEyebrowEl) heroEyebrowEl.textContent = 'ÁREA DO VALIDADOR DE VOUCHER';
    }

    function updateMetricsUI() {
      var metrics = computeMetrics(activeEstablishments);
      var totalEl = document.getElementById('metric-total');
      var approvedEl = document.getElementById('metric-approved');
      var pendingEl = document.getElementById('metric-pending');
      var rejectedEl = document.getElementById('metric-rejected');
      if (totalEl) totalEl.textContent = String(metrics.total);
      if (approvedEl) approvedEl.textContent = String(metrics.approved);
      if (pendingEl) pendingEl.textContent = String(metrics.pending);
      if (rejectedEl) rejectedEl.textContent = String(metrics.rejected);
    }
    updateMetricsUI();

    var listEl = document.getElementById('establishments-list');
    var emptyEl = document.getElementById('establishments-empty');
    var searchEl = document.getElementById('est-search');
    var typeEl = document.getElementById('est-filter-type');
    var statusEl = document.getElementById('est-filter-status');

    function applyFilters() {
      var filtered = filterEstablishments(
        activeEstablishments,
        searchEl ? searchEl.value : '',
        typeEl ? typeEl.value : '',
        statusEl ? statusEl.value : ''
      );
      renderEstablishments(listEl, emptyEl, filtered);
    }

    function enhanceDashboardSelect(selectEl) {
      if (!selectEl || selectEl.dataset.dashEnhanced === 'true') return;
      var parent = selectEl.parentNode;
      if (!parent) return;
      selectEl.dataset.dashEnhanced = 'true';

      var wrap = document.createElement('div');
      wrap.className = 'gp-dash-cselect';
      parent.insertBefore(wrap, selectEl);
      wrap.appendChild(selectEl);
      selectEl.classList.add('gp-dash-cselect-native');
      selectEl.setAttribute('tabindex', '-1');
      selectEl.setAttribute('aria-hidden', 'true');

      var trigger = document.createElement('button');
      trigger.type = 'button';
      trigger.className = 'gp-dash-cselect-trigger';
      trigger.setAttribute('aria-haspopup', 'listbox');
      trigger.setAttribute('aria-expanded', 'false');

      var labelSpan = document.createElement('span');
      labelSpan.className = 'gp-dash-cselect-label';
      var arrowSpan = document.createElement('span');
      arrowSpan.className = 'gp-dash-cselect-arrow';
      arrowSpan.setAttribute('aria-hidden', 'true');
      arrowSpan.textContent = '▾';
      trigger.appendChild(labelSpan);
      trigger.appendChild(arrowSpan);

      var menu = document.createElement('div');
      menu.className = 'gp-dash-cselect-menu';
      menu.setAttribute('role', 'listbox');

      wrap.appendChild(trigger);
      wrap.appendChild(menu);

      function syncOptions() {
        var opts = Array.prototype.slice.call(selectEl.options || []);
        var selectedOpt = opts[selectEl.selectedIndex] || opts[0];
        labelSpan.textContent = selectedOpt ? selectedOpt.textContent : '';
        menu.innerHTML = '';
        opts.forEach(function (opt) {
          var btn = document.createElement('button');
          btn.type = 'button';
          btn.className = 'gp-dash-cselect-option' + (opt.value === selectEl.value ? ' is-selected' : '');
          btn.setAttribute('role', 'option');
          btn.setAttribute('aria-selected', opt.value === selectEl.value ? 'true' : 'false');
          btn.textContent = opt.textContent;
          btn.addEventListener('click', function () {
            selectEl.value = opt.value;
            wrap.classList.remove('is-open');
            trigger.setAttribute('aria-expanded', 'false');
            syncOptions();
            selectEl.dispatchEvent(new Event('input', { bubbles: true }));
            selectEl.dispatchEvent(new Event('change', { bubbles: true }));
          });
          menu.appendChild(btn);
        });
      }

      trigger.addEventListener('click', function (e) {
        e.stopPropagation();
        var wasOpen = wrap.classList.contains('is-open');
        document.querySelectorAll('.gp-dash-cselect.is-open').forEach(function (el) {
          el.classList.remove('is-open');
          var t = el.querySelector('.gp-dash-cselect-trigger');
          if (t) t.setAttribute('aria-expanded', 'false');
        });
        if (!wasOpen) {
          wrap.classList.add('is-open');
          trigger.setAttribute('aria-expanded', 'true');
        }
      });

      syncOptions();
    }

    if (typeof document !== 'undefined' && !document.documentElement.dataset.dashCselectBound) {
      document.documentElement.dataset.dashCselectBound = 'true';
      document.addEventListener('click', function (e) {
        if (!e.target.closest || !e.target.closest('.gp-dash-cselect')) {
          document.querySelectorAll('.gp-dash-cselect.is-open').forEach(function (el) {
            el.classList.remove('is-open');
            var t = el.querySelector('.gp-dash-cselect-trigger');
            if (t) t.setAttribute('aria-expanded', 'false');
          });
        }
      });
    }

    enhanceDashboardSelect(typeEl);
    enhanceDashboardSelect(statusEl);

    [searchEl, typeEl, statusEl].forEach(function (el) {
      if (el) el.addEventListener('input', applyFilters);
    });
    applyFilters();

    // Renderiza Seção Lixeira (OS 84626)
    var trashListEl = document.getElementById('trash-list');
    var trashEmptyEl = document.getElementById('trash-empty');
    var trashCountBadge = document.getElementById('trash-count-badge');
    var sidebarTrashBadge = document.getElementById('sidebar-trash-badge');
    var navTrashBadge = document.getElementById('nav-trash-badge');

    function updateTrashUI() {
      renderTrash(trashListEl, trashEmptyEl, trashEstablishments);
      var count = trashEstablishments.length;
      if (trashCountBadge) {
        trashCountBadge.textContent = count + (count === 1 ? ' item' : ' itens');
        trashCountBadge.style.display = count > 0 ? 'inline-block' : 'none';
      }
      if (sidebarTrashBadge) {
        sidebarTrashBadge.textContent = String(count);
        sidebarTrashBadge.style.display = count > 0 ? 'inline-flex' : 'none';
      }
      if (navTrashBadge) {
        navTrashBadge.textContent = String(count);
        navTrashBadge.style.display = count > 0 ? 'inline-block' : 'none';
      }
    }
    updateTrashUI();

    // Renderiza Caixa de Entrada & Pareceres da Curadoria (Persistida)
    var inboxEl = document.getElementById('inbox-list');
    var inboxEmptyEl = document.getElementById('inbox-empty');
    var inboxCountBadge = document.getElementById('inbox-count-badge');
    var sidebarInboxBadge = document.getElementById('sidebar-inbox-badge');
      var partnerBellBadge = document.getElementById('partner-bell-badge');
    var navInboxBadge = document.getElementById('nav-inbox-badge');

  function setupPartnerBell(client, establishments, inboxMessages) {
    var bellBtn = document.getElementById('btn-partner-bell');
    var bellDropdown = document.getElementById('partner-bell-dropdown');
    var bellDropdownList = document.getElementById('partner-bell-dropdown-list');
    var bellBadge = document.getElementById('partner-bell-badge');

    if (!bellBtn || !bellDropdown) return;

    function renderBellDropdown() {
      if (!bellDropdownList) return;
      if (!inboxMessages || !inboxMessages.length) {
        bellDropdownList.innerHTML = '<div style="padding:1rem;text-align:center;color:#94A3B8;font-size:0.85rem;">Nenhuma notificação recebida até o momento.</div>';
        return;
      }

      bellDropdownList.innerHTML = inboxMessages.slice(0, 10).map(function (msg, idx) {
        var unreadMark = !msg.read ? '<span style="width:8px;height:8px;border-radius:50%;background:#EF4444;display:inline-block;" title="Não lida"></span>' : '';
        var dt = msg.date
          ? new Date(msg.date).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })
          : 'Recente';
        var txt = msg.correctionsMessage || (!isTechnicalLog(msg.reason) ? msg.reason : '') || 'Comunicado da curadoria';

        return (
          '<div class="partner-bell-item" data-msg-idx="' + idx + '" style="padding:0.65rem;border-radius:8px;background:' + (!msg.read ? 'rgba(56,189,248,0.1)' : 'rgba(255,255,255,0.03)') + ';border:1px solid ' + (!msg.read ? 'rgba(56,189,248,0.3)' : 'rgba(255,255,255,0.06)') + ';cursor:pointer;transition:background 0.15s ease;">' +
            '<div style="display:flex;justify-content:space-between;align-items:center;gap:0.35rem;font-size:0.75rem;color:#94A3B8;">' +
              '<span style="font-weight:700;color:#38BDF8;display:flex;align-items:center;gap:0.35rem;">' + unreadMark + (msg.senderLabel || 'Curadoria Oficial') + '</span>' +
              '<span>' + dt + '</span>' +
            '</div>' +
            '<div style="font-size:0.82rem;font-weight:600;color:#F8FAFC;margin-top:0.25rem;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">' + msg.establishmentName + '</div>' +
            '<div style="font-size:0.78rem;color:#CBD5E1;margin-top:0.2rem;line-height:1.3;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;">' + txt + '</div>' +
          '</div>'
        );
      }).join('');

      bellDropdownList.querySelectorAll('.partner-bell-item').forEach(function (el) {
        el.addEventListener('click', async function () {
          var idx = parseInt(el.getAttribute('data-msg-idx'), 10);
          var targetMsg = inboxMessages[idx];
          if (!targetMsg) return;

          if (!targetMsg.read && targetMsg.type === 'lodging_sold' && targetMsg.notificationId) {
            // Hospedagens vendidas, Fase 3a: o "lido" do aviso de quarto
            // vendido fica no aparelho (localStorage), como o sino do
            // admin — a fila não tem coluna de lido.
            markLodgingSoldAsRead(targetMsg.notificationId);
            targetMsg.read = true;
            targetMsg.isUnread = false;
            targetMsg.isActionRequired = false;
            var soldPendingCount = inboxMessages.filter(function (m) { return m.isActionRequired; }).length;
            if (bellBadge) {
              if (soldPendingCount > 0) {
                bellBadge.textContent = soldPendingCount > 9 ? '9+' : soldPendingCount;
                bellBadge.style.display = 'inline-block';
              } else {
                bellBadge.style.display = 'none';
              }
            }
            renderBellDropdown();
          }

          if (!targetMsg.read && targetMsg.rawItem && targetMsg.establishment) {
            targetMsg.rawItem.read = true;
            targetMsg.rawItem.read_at = new Date().toISOString();
            targetMsg.read = true;
            targetMsg.isActionRequired = targetMsg.action === 'awaiting_corrections';

            var est = targetMsg.establishment;
            var op = est.operational_details || {};
            if (typeof op === 'string') {
              try { op = JSON.parse(op); } catch(e) { op = {}; }
            }
            op.curation = op.curation || {};
            var history = Array.isArray(op.curation.history) ? op.curation.history : [];
            var match = history.find(function(h) { return h.id === targetMsg.rawItem.id; });
            if (match) {
              match.read = true;
              match.read_at = targetMsg.rawItem.read_at;
            } else {
              targetMsg.rawItem.read = true;
              targetMsg.rawItem.read_at = targetMsg.rawItem.read_at;
            }
            est.operational_details = op;

            if (client) {
              try {
                var updatePayload = { operational_details: op };
                client.from('app_bdc2027_owner_registrations').update(updatePayload).eq('id', est.id).then(function () {}).catch(function (err) {
                  console.warn('Falha ao persistir leitura:', err);
                });
              } catch (err) {
                console.warn('Falha ao persistir leitura:', err);
              }
            }

            var pendingCount = inboxMessages.filter(function (m) { return m.isActionRequired; }).length;
            if (bellBadge) {
              if (pendingCount > 0) {
                bellBadge.textContent = pendingCount > 9 ? '9+' : pendingCount;
                bellBadge.style.display = 'inline-block';
              } else {
                bellBadge.style.display = 'none';
              }
            }
            renderBellDropdown();
          }

          if (targetMsg.establishmentId) {
            window.location.href = resolveEstablishmentHref(targetMsg.establishment || { id: targetMsg.establishmentId });
          }
        });
      });
    }

    bellBtn.addEventListener('click', function (e) {
      e.stopPropagation();
      var isHidden = bellDropdown.style.display === 'none' || !bellDropdown.style.display;
      bellDropdown.style.display = isHidden ? 'block' : 'none';
      bellBtn.setAttribute('aria-expanded', isHidden ? 'true' : 'false');
      if (isHidden) {
        renderBellDropdown();
      }
    });

    document.addEventListener('click', function (e) {
      if (!bellDropdown.contains(e.target) && !bellBtn.contains(e.target)) {
        bellDropdown.style.display = 'none';
        bellBtn.setAttribute('aria-expanded', 'false');
      }
    });

    renderBellDropdown();
  }

    var inboxMessages = extractInboxMessages(establishments);
    // Hospedagens vendidas, Fase 3a: junta o 1º aviso "vendeu" da fila
    // de notificações aos pareceres da curadoria, ordenado por data.
    var lodgingSoldNotifs = await loadLodgingSoldNotifications(client, establishments);
    inboxMessages = inboxMessages.concat(extractLodgingSoldMessages(lodgingSoldNotifs, establishments));
    inboxMessages.sort(function (a, b) { return new Date(b.date || 0) - new Date(a.date || 0); });
    renderInbox(inboxEl, inboxEmptyEl, inboxMessages);
    setupPartnerBell(client, establishments, inboxMessages);

    var pendingCount = inboxMessages.filter(function (m) { return m.isActionRequired; }).length;
    if (inboxCountBadge) {
      if (pendingCount > 0) {
        inboxCountBadge.textContent = pendingCount + (pendingCount === 1 ? ' ação necessária' : ' ações necessárias');
        inboxCountBadge.style.display = 'inline-block';
      } else {
        inboxCountBadge.style.display = 'none';
      }
    }
    if (partnerBellBadge) {
      if (pendingCount > 0) {
        partnerBellBadge.textContent = pendingCount > 9 ? '9+' : pendingCount;
        partnerBellBadge.style.display = 'inline-block';
      } else {
        partnerBellBadge.style.display = 'none';
      }
    }
    if (sidebarInboxBadge) {
      if (pendingCount > 0) {
        sidebarInboxBadge.textContent = String(pendingCount);
        sidebarInboxBadge.style.display = 'inline-block';
      } else {
        sidebarInboxBadge.style.display = 'none';
      }
    }
    if (navInboxBadge) {
      if (pendingCount > 0) {
        navInboxBadge.textContent = String(pendingCount);
        navInboxBadge.style.display = 'inline-block';
      } else {
        navInboxBadge.style.display = 'none';
      }
    }

    // ============================================================
    // OS 84626 (FASE 2) — Lixeira: Modal de Exclusão & Recuperação
    // ============================================================
    var modalTrash = document.getElementById('modal-confirm-trash');
    var modalTrashNameEl = document.getElementById('modal-trash-est-name');
    var btnConfirmTrash = document.getElementById('btn-confirm-trash-action');
    var btnCancelTrash = document.getElementById('btn-cancel-trash');
    var btnCloseTrash = document.getElementById('btn-close-trash-modal');

    var pendingTrashId = null;

    function openTrashModal(id, name) {
      pendingTrashId = id;
      if (modalTrashNameEl) modalTrashNameEl.textContent = '"' + name + '"';
      if (modalTrash) {
        modalTrash.hidden = false;
        if (btnCancelTrash) btnCancelTrash.focus();
      }
    }

    function closeTrashModal() {
      pendingTrashId = null;
      if (modalTrash) modalTrash.hidden = true;
      if (btnConfirmTrash) {
        btnConfirmTrash.disabled = false;
        btnConfirmTrash.textContent = 'Mover para a Lixeira';
      }
    }

    if (btnCancelTrash) btnCancelTrash.addEventListener('click', closeTrashModal);
    if (btnCloseTrash) btnCloseTrash.addEventListener('click', closeTrashModal);
    var backdrop = modalTrash && modalTrash.querySelector('.gp-modal-backdrop');
    if (backdrop) backdrop.addEventListener('click', closeTrashModal);

    // Delegação de clique para "🗑️ Excluir" nos cards (OS 84753: bloqueio deny-by-default)
    document.addEventListener('click', function (e) {
      var trashBtn = e.target.closest && e.target.closest('.gp-btn-trash-est');
      if (trashBtn) {
        e.preventDefault();
        e.stopPropagation();
        var estId = trashBtn.getAttribute('data-est-id');
        var targetEstCheck = establishments.find(function (it) { return String(it.id) === String(estId); });
        if (!targetEstCheck || targetEstCheck.can_delete_establishment !== true || targetEstCheck.partner_is_owner !== true) {
          showToast('Você não tem permissão para excluir este estabelecimento.', 'error');
          refreshDashboardContext();
          return;
        }
        var estName = trashBtn.getAttribute('data-est-name') || 'este estabelecimento';
        openTrashModal(estId, estName);
      }
    });

    // Confirmação de exclusão para a Lixeira (Chama RPC de soft delete)
    if (btnConfirmTrash) {
      btnConfirmTrash.addEventListener('click', async function () {
        if (!pendingTrashId) return;
        var estId = pendingTrashId;
        var targetEst = establishments.find(function (e) { return String(e.id) === String(estId); });
        if (!targetEst || targetEst.can_delete_establishment !== true || targetEst.partner_is_owner !== true) {
          closeTrashModal();
          showToast('Operação bloqueada: apenas o proprietário pode excluir este estabelecimento.', 'error');
          await refreshDashboardContext();
          return;
        }
        btnConfirmTrash.disabled = true;
        btnConfirmTrash.textContent = 'Movendo...';

        try {
          var estName = (targetEst && (targetEst.display_name || targetEst.name)) || 'Estabelecimento';

          var rpcRes = await client.rpc('bdc2027_partner_soft_delete_establishment', {
            p_establishment_id: estId
          });

          if (rpcRes && rpcRes.error) {
            console.error('RPC soft delete falhou:', rpcRes.error);
            showToast('Erro ao mover para a lixeira: ' + (rpcRes.error.message || 'Falha no servidor'), 'error');
            btnConfirmTrash.disabled = false;
            btnConfirmTrash.textContent = 'Mover para a Lixeira';
            if (String(rpcRes.error.code || '') === '42501' || /permiss|autoriz|revog|propriet/i.test(String(rpcRes.error.message || ''))) {
              closeTrashModal();
              await refreshDashboardContext();
            }
            return;
          }

          // Atualiza estado em memória
          if (targetEst) {
            targetEst.status = 'archived';
            targetEst.is_trash = true;
            targetEst.operational_details = targetEst.operational_details || {};
            if (typeof targetEst.operational_details === 'string') {
              try { targetEst.operational_details = JSON.parse(targetEst.operational_details); } catch (_) { targetEst.operational_details = {}; }
            }
            targetEst.operational_details.soft_delete = targetEst.operational_details.soft_delete || {
              deleted_at: new Date().toISOString(),
              expires_at: new Date(Date.now() + 5 * 24 * 60 * 60 * 1000).toISOString(),
              deleted_by: user.id,
              previous_status: 'submitted'
            };
          }

          updatePartition();
          applyFilters();
          updateMetricsUI();
          updateTrashUI();

          closeTrashModal();
          showToast('Estabelecimento "' + estName + '" movido para a Lixeira. Você tem até 5 dias para recuperá-lo.', 'info');
        } catch (err) {
          console.error('Erro ao mover para a lixeira:', err);
          showToast('Erro ao mover para a lixeira: ' + (err.message || err), 'error');
          btnConfirmTrash.disabled = false;
          btnConfirmTrash.textContent = 'Mover para a Lixeira';
        }
      });
    }

    // Delegação de clique para "♻️ Recuperar cadastro" na Lixeira
    document.addEventListener('click', async function (e) {
      var restoreBtn = e.target.closest && e.target.closest('.gp-btn-restore-est');
      if (restoreBtn) {
        e.preventDefault();
        e.stopPropagation();
        var estId = restoreBtn.getAttribute('data-est-id');
        var estName = restoreBtn.getAttribute('data-est-name') || 'Estabelecimento';
        restoreBtn.disabled = true;
        restoreBtn.textContent = 'Recuperando...';

        try {
          var targetEst = establishments.find(function (it) { return String(it.id) === String(estId); });
          if (!targetEst || targetEst.can_delete_establishment !== true || targetEst.partner_is_owner !== true) {
            showToast('Operação bloqueada: apenas o proprietário pode recuperar este estabelecimento.', 'error');
            await refreshDashboardContext();
            return;
          }

          var rpcRes = await client.rpc('bdc2027_partner_restore_establishment', {
            p_establishment_id: estId
          });

          if (rpcRes && rpcRes.error) {
            if (rpcRes.error.message && (rpcRes.error.message.includes('ERR_TRASH_EXPIRED') || rpcRes.error.message.includes('expirou'))) {
              showToast('Não foi possível recuperar: o prazo de 5 dias expirou.', 'error');
              return;
            }
            console.error('RPC restore falhou:', rpcRes.error);
            showToast('Erro ao recuperar: ' + (rpcRes.error.message || 'Falha no servidor'), 'error');
            if (String(rpcRes.error.code || '') === '42501' || /permiss|autoriz|revog|propriet/i.test(String(rpcRes.error.message || ''))) {
              await refreshDashboardContext();
            }
            return;
          }

          // Atualiza estado em memória (status='submitted', retira soft_delete)
          if (targetEst) {
            targetEst.status = 'submitted';
            targetEst.is_trash = false;
            if (targetEst.operational_details) {
              if (typeof targetEst.operational_details === 'string') {
                try { targetEst.operational_details = JSON.parse(targetEst.operational_details); } catch (_) { targetEst.operational_details = {}; }
              }
              delete targetEst.operational_details.soft_delete;
            }
          }

          updatePartition();
          applyFilters();
          updateMetricsUI();
          updateTrashUI();

          showToast('Estabelecimento "' + estName + '" recuperado com sucesso! Situação: Aguardando Análise.', 'success');
        } catch (err) {
          console.error('Erro ao recuperar estabelecimento:', err);
          showToast('Erro ao recuperar: ' + (err.message || err), 'error');
        } finally {
          restoreBtn.disabled = false;
          restoreBtn.textContent = '♻️ Recuperar cadastro';
        }
      }
    });

    // OS 84753: Sincronização contínua da dashboard com o backend (remove cards/ações revogados)
    var dashRefreshInFlight = false;
    async function refreshDashboardContext() {
      if (dashRefreshInFlight) return;
      dashRefreshInFlight = true;
      try {
        var sRes = await client.auth.getSession();
        var curSess = sRes && sRes.data && sRes.data.session;
        if (!curSess || !curSess.user) {
          global.location.replace('../criar-conta/index.html');
          return;
        }
        var latest = await fetchLatestDashboardContext();
        if (!latest.loadedViaRpc) return;
        establishments = latest.establishments;
        entryContext = latest.entryContext;
        updatePartition();
        updateMetricsUI();
        applyFilters();
        updateTrashUI();
        inboxMessages = extractInboxMessages(establishments);
        var refreshNotifs = await loadLodgingSoldNotifications(client, establishments);
        inboxMessages = inboxMessages.concat(extractLodgingSoldMessages(refreshNotifs, establishments));
        inboxMessages.sort(function (a, b) { return new Date(b.date || 0) - new Date(a.date || 0); });
        renderInbox(inboxEl, inboxEmptyEl, inboxMessages);
      } catch (_) {
      } finally {
        dashRefreshInFlight = false;
      }
    }

    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', function () {
        if (!document.hidden) refreshDashboardContext();
      });
    }
    if (typeof global.addEventListener === 'function') {
      global.addEventListener('focus', function () { refreshDashboardContext(); });
      global.addEventListener('pageshow', function (ev) {
        if (ev && ev.persisted) refreshDashboardContext();
      });
    }
    if (client.auth && typeof client.auth.onAuthStateChange === 'function') {
      client.auth.onAuthStateChange(function (event) {
        if (event === 'SIGNED_OUT') {
          if (contentEl) { contentEl.hidden = true; contentEl.innerHTML = ''; }
          global.location.replace('../criar-conta/index.html');
        }
      });
    }

    // Hash navigation para #lixeira (OS 84753: bloqueado para colaboradores sem propriedade)
    function handleHashRoute() {
      var hash = global.location.hash || '';
      var trashSection = document.getElementById('lixeira');
      var sidebarTrashLink = document.getElementById('sidebar-trash-link');
      if (trashSection) {
        if (!hasOwnedOrAdmin || isCollaboratorDashboard) {
          trashSection.hidden = true;
          return;
        }
        if (hash === '#lixeira') {
          trashSection.hidden = false;
          trashSection.scrollIntoView({ behavior: 'smooth', block: 'start' });
          if (sidebarTrashLink) sidebarTrashLink.classList.add('is-active');
        } else {
          if (trashEstablishments.length > 0) {
            trashSection.hidden = false;
          }
        }
      }
    }
    global.addEventListener('hashchange', handleHashRoute);
    handleHashRoute();

    loadingEl.hidden = true;
    contentEl.hidden = false;
  }

  if (typeof document !== 'undefined') {
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', initDashboard);
    } else {
      initDashboard();
    }
  }

  var api = {
    computeMetrics: computeMetrics,
    filterEstablishments: filterEstablishments,
    renderEstablishments: renderEstablishments,
    renderTrash: renderTrash,
    partitionEstablishments: partitionEstablishments,
    extractInboxMessages: extractInboxMessages,
    renderInbox: renderInbox,
    showToast: showToast,
    initDashboard: initDashboard
  };

  global.GPDashboard = api;
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = { GPDashboard: api };
  }
})(typeof window !== 'undefined' ? window : globalThis);
