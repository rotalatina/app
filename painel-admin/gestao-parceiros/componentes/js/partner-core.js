/* ============================================================
   GESTÃO DE PARCEIROS — Núcleo Compartilhado (OS 84755)
   Fonte única de verdade no frontend para:
   - Categorias, rotas e abertura padronizada de cards
   - Carregamento canônico via Supabase (sem localStorage/sessionStorage/user_metadata)
   - Fotos, foto principal (photos[0]) e ordenação
   - Controle de permissões e guarda contínua fail-closed (OS 84751/84752/84753)
   - Normalização de payloads de salvamento
   ============================================================ */
(function (global) {
  'use strict';

  var DEFAULT_SUPABASE_URL = 'https://dsiyqphktrpjohzpixyx.supabase.co';

  var CATEGORIES = {
    pousada: {
      key: 'pousada',
      label: 'Pousada / Hospedagem',
      shortLabel: 'Pousada',
      icon: '🏨',
      routeFromRoot: 'painel-parceiro/estabelecimento/index.html'
    },
    restaurante: {
      key: 'restaurante',
      label: 'Restaurante / Bar',
      shortLabel: 'Restaurante',
      icon: '🍽️',
      routeFromRoot: 'restaurantes/index.html'
    },
    flexboat: {
      key: 'flexboat',
      label: 'Transporte Marítimo',
      fullLabel: 'Transporte Marítimo e Atividades Aquáticas',
      shortLabel: 'Transporte Marítimo',
      icon: '⛵',
      routeFromRoot: 'transporte-maritimo/index.html'
    },
    outros: {
      key: 'outros',
      label: 'Serviços',
      fullLabel: 'Outros Comércios e Serviços',
      shortLabel: 'Outros Parceiros',
      icon: '⭐',
      routeFromRoot: 'outros-parceiros/index.html'
    }
  };

  var STATUS_MAP = {
    draft: { label: 'Rascunho', cls: 'gp-status--review' },
    in_progress: { label: 'Rascunho', cls: 'gp-status--review' },
    submitted: { label: 'Aguardando Análise', cls: 'gp-status--submitted' },
    pending: { label: 'Aguardando Análise', cls: 'gp-status--pending' },
    in_review: { label: 'Em Análise', cls: 'gp-status--review' },
    approved: { label: 'Aprovado', cls: 'gp-status--approved' },
    active: { label: 'Ativo', cls: 'gp-status--approved' },
    awaiting_corrections: { label: 'Correções Solicitadas', cls: 'gp-status--corrections' },
    needs_correction: { label: 'Correções Solicitadas', cls: 'gp-status--corrections' },
    rejected: { label: 'Rejeitado', cls: 'gp-status--rejected' },
    suspended: { label: 'Suspenso', cls: 'gp-status--suspended' },
    archived: { label: 'Arquivado', cls: 'gp-status--archived' }
  };

  function normalizeCategory(rawType) {
    var t = String(rawType || 'pousada').trim().toLowerCase();
    if (CATEGORIES[t]) return t;
    if (t === 'hospedagem' || t === 'hotel' || t === 'inn') return 'pousada';
    if (t === 'restaurantes' || t === 'bar') return 'restaurante';
    if (t === 'transporte' || t === 'transporte_maritimo' || t === 'transporte-maritimo' || t === 'escuna' || t === 'embarcacao') return 'flexboat';
    if (t === 'servicos' || t === 'outro' || t === 'outros_parceiros') return 'outros';
    return 'pousada';
  }

  function getCategoryConfig(rawType) {
    return CATEGORIES[normalizeCategory(rawType)] || CATEGORIES.pousada;
  }

  function getStatusInfo(rawStatus) {
    var key = String(rawStatus || 'submitted').trim().toLowerCase();
    return STATUS_MAP[key] || { label: rawStatus || 'Pendente', cls: 'gp-status--pending' };
  }

  function parseOperationalDetails(raw) {
    if (!raw) return {};
    if (typeof raw === 'object' && !Array.isArray(raw)) return Object.assign({}, raw);
    if (typeof raw === 'string') {
      try {
        var parsed = JSON.parse(raw);
        return (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) ? parsed : {};
      } catch (_) {
        return {};
      }
    }
    return {};
  }

  function normalizeBasePrefix(basePrefix) {
    if (!basePrefix) return '';
    return basePrefix.endsWith('/') ? basePrefix : (basePrefix + '/');
  }

  function resolveEstablishmentHref(est, basePrefix) {
    var prefix = normalizeBasePrefix(basePrefix);
    var safeId = encodeURIComponent(String((est && est.id) || ''));
    var st = String((est && est.status) || '').trim().toLowerCase();
    if (st === 'draft' || st === 'in_progress') {
      return prefix + 'cadastro-estabelecimento/index.html?id=' + safeId;
    }
    var cfg = getCategoryConfig(est && (est.establishment_type || est.type));
    return prefix + cfg.routeFromRoot + '?id=' + safeId;
  }

  function resolveEditHref(estId, basePrefix) {
    var prefix = normalizeBasePrefix(basePrefix);
    return prefix + 'cadastro-estabelecimento/index.html?id=' + encodeURIComponent(String(estId || ''));
  }

  function getEstablishmentIdFromUrl(searchStr) {
    var src = typeof searchStr === 'string'
      ? searchStr
      : ((global.location && global.location.search) || '');
    var params = new URLSearchParams(src);
    var id = params.get('id');
    return id ? String(id).trim() : null;
  }

  function resolveOperationalInnId(est, fallbackEstId) {
    if (est && est.inn_id) return String(est.inn_id);
    if (est && est.id) return String(est.id);
    return fallbackEstId ? String(fallbackEstId) : null;
  }

  function getSupabaseUrl() {
    return (global.GPAuth && global.GPAuth.SUPABASE_URL) || DEFAULT_SUPABASE_URL;
  }

  function normalizePhotoList(rawPhotos) {
    if (Array.isArray(rawPhotos)) {
      return rawPhotos.filter(function (item) {
        if (!item) return false;
        if (typeof item === 'string') return item.trim().length > 0;
        if (typeof item === 'object') {
          var v = item.value || item.url || item.path || '';
          return String(v).trim().length > 0;
        }
        return false;
      });
    }
    if (typeof rawPhotos === 'string' && rawPhotos.trim()) {
      var trimmed = rawPhotos.trim();
      if (trimmed.charAt(0) === '[') {
        try {
          var parsed = JSON.parse(trimmed);
          return normalizePhotoList(parsed);
        } catch (_) {
          return [];
        }
      }
      return [trimmed];
    }
    return [];
  }

  function resolvePhotoUrl(client, estId, photoItem) {
    if (!photoItem) return '';
    if (global.GPRoomInventory && typeof global.GPRoomInventory.imageUrl === 'function') {
      var invUrl = global.GPRoomInventory.imageUrl(client, estId, photoItem);
      if (invUrl) return invUrl;
    }
    var val = typeof photoItem === 'string'
      ? photoItem
      : (photoItem.value || photoItem.url || photoItem.path || '');
    val = String(val || '').trim();
    if (!val) return '';
    if (/^https?:\/\//i.test(val) || val.indexOf('data:') === 0 || val.indexOf('blob:') === 0 || val.charAt(0) === '/') {
      return val;
    }
    return getSupabaseUrl() + '/storage/v1/object/public/event-media/' + val.replace(/^\/+/, '');
  }

  function getCoverPhotoItem(rawPhotos) {
    var list = normalizePhotoList(rawPhotos);
    if (!list.length) return null;
    for (var i = 0; i < list.length; i++) {
      var item = list[i];
      if (item && typeof item === 'object' && (item.is_cover === true || item.is_main === true)) {
        return item;
      }
    }
    return list[0];
  }

  function getCoverPhotoUrl(client, estId, rawPhotos) {
    var cover = getCoverPhotoItem(rawPhotos);
    return cover ? resolvePhotoUrl(client, estId, cover) : '';
  }

  function evaluateAccess(access) {
    var rel = access && access.relationship ? String(access.relationship).toLowerCase() : '';
    var hasAccess = Boolean(
      access &&
      access.has_access === true &&
      (rel === 'owner' || rel === 'admin' || rel === 'staff_active')
    );
    var isOwner = Boolean(hasAccess && (rel === 'owner' || access.is_owner === true));
    var isAdmin = Boolean(hasAccess && (rel === 'admin' || access.is_admin === true));
    var isOwnerOrAdmin = Boolean(isOwner || isAdmin);
    var roles = (access && Array.isArray(access.roles) && access.roles.length)
      ? access.roles.map(function (r) { return String(r || '').toLowerCase(); })
      : (access && access.role ? [String(access.role).toLowerCase()] : []);
    var canValidateVouchers = hasAccess && (isOwnerOrAdmin || Boolean(access && access.can_validate_vouchers === true) || roles.indexOf('scanner') !== -1);
    var hasManagerOps = hasAccess && (
      isOwnerOrAdmin ||
      roles.indexOf('manager') !== -1 ||
      Boolean(access && (access.can_checkin_reservation === true || access.can_view_reports === true))
    );
    var isScannerOnly = hasAccess && !isOwnerOrAdmin && canValidateVouchers && !hasManagerOps;
    var canManageTeam = hasAccess && isOwnerOrAdmin;
    var canEditEstablishment = hasAccess && isOwnerOrAdmin && (access.can_edit_establishment !== false);
    var canDeleteEstablishment = hasAccess && isOwner && (access.can_delete_establishment !== false);

    return {
      raw: access || null,
      relationship: rel,
      hasAccess: hasAccess,
      accessDeniedReason: (access && access.access_denied_reason) || (hasAccess ? null : 'revoked_or_inactive'),
      isOwner: isOwner,
      isAdmin: isAdmin,
      isOwnerOrAdmin: isOwnerOrAdmin,
      roles: roles,
      rolesLabel: (access && (access.roles_label || access.role_label)) || roles.join(' + '),
      canValidateVouchers: canValidateVouchers,
      hasManagerOps: hasManagerOps,
      isScannerOnly: isScannerOnly,
      canManageTeam: canManageTeam,
      canEditEstablishment: canEditEstablishment,
      canDeleteEstablishment: canDeleteEstablishment
    };
  }

  function revokePageImmediately(options) {
    var opts = options || {};
    var contentEl = opts.contentEl || (typeof document !== 'undefined' ? document.getElementById('est-area-content') : null);
    if (contentEl) {
      contentEl.hidden = true;
      contentEl.innerHTML = '';
    }
    var r = String(opts.reason || '').toLowerCase();
    if (r === 'unauthenticated' || r === 'signed_out') {
      if (global.location && typeof global.location.replace === 'function') {
        global.location.replace(opts.loginUrl || '../criar-conta/index.html');
      }
      return;
    }
    var q = r === 'revoked_or_inactive' ? 'revoked' : 'unauthorized';
    if (global.location && typeof global.location.replace === 'function') {
      global.location.replace((opts.dashboardUrl || '../painel-parceiro/index.html') + '?access_denied=' + q);
    }
  }

  function setupLiveAccessGuard(options) {
    var opts = options || {};
    var client = opts.client;
    var estId = opts.establishmentId;
    var checkInFlight = false;

    async function verifyLiveAccess() {
      if (checkInFlight || !client || !estId) return true;
      checkInFlight = true;
      try {
        var sRes = await client.auth.getSession();
        var curSess = sRes && sRes.data && sRes.data.session;
        if (!curSess || !curSess.user) {
          revokePageImmediately({
            contentEl: opts.contentEl,
            loginUrl: opts.loginUrl,
            dashboardUrl: opts.dashboardUrl,
            reason: 'unauthenticated'
          });
          return false;
        }
        var accRes = await client.rpc('bdc2027_partner_staff_get_access', {
          p_establishment_id: estId
        });
        var acc = accRes && !accRes.error ? accRes.data : null;
        var evaluated = evaluateAccess(acc);
        if (!evaluated.hasAccess) {
          revokePageImmediately({
            contentEl: opts.contentEl,
            loginUrl: opts.loginUrl,
            dashboardUrl: opts.dashboardUrl,
            reason: evaluated.accessDeniedReason || 'revoked_or_inactive'
          });
          return false;
        }
        return true;
      } catch (_) {
        return true;
      } finally {
        checkInFlight = false;
      }
    }

    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', function () {
        if (!document.hidden) verifyLiveAccess();
      });
    }
    if (typeof global.addEventListener === 'function') {
      global.addEventListener('focus', function () { verifyLiveAccess(); });
      global.addEventListener('pageshow', function (ev) {
        if (ev && ev.persisted) verifyLiveAccess();
      });
    }
    if (typeof global.setInterval === 'function') {
      global.setInterval(function () {
        if (typeof document === 'undefined' || !document.hidden) verifyLiveAccess();
      }, 20000);
    }
    if (client && client.auth && typeof client.auth.onAuthStateChange === 'function') {
      client.auth.onAuthStateChange(function (event) {
        if (event === 'SIGNED_OUT') {
          revokePageImmediately({
            contentEl: opts.contentEl,
            loginUrl: opts.loginUrl,
            dashboardUrl: opts.dashboardUrl,
            reason: 'signed_out'
          });
        }
      });
    }

    return verifyLiveAccess;
  }

  function normalizeRoomUnitList(roomUnits) {
    return (Array.isArray(roomUnits) ? roomUnits : []).map(function (u) {
      if (!u || typeof u !== 'object') return u;
      var canonicalId = u.canonical_unit_id || u.id || null;
      var label = u.unit_label || u.label || u.name || '';
      var code = u.unit_code || u.code || '';
      var st = u.unit_status || u.status || 'active';
      return Object.assign({}, u, {
        id: u.id || canonicalId,
        canonical_unit_id: canonicalId,
        label: u.label || label,
        unit_label: u.unit_label || label,
        name: u.name || label,
        code: u.code || code,
        unit_code: u.unit_code || code,
        status: u.status || st,
        unit_status: u.unit_status || st
      });
    });
  }

  function mergeBundleRoomsIntoEstablishment(est, ownerRooms, roomUnits) {
    if (!est || typeof est !== 'object') return est;
    var normalizedEst = Object.assign({}, est);
    normalizedEst.photos = normalizePhotoList(est.photos);
    var op = parseOperationalDetails(est.operational_details);
    var cat = normalizeCategory(est.establishment_type || est.type);

    if (cat === 'pousada') {
      var oRooms = Array.isArray(ownerRooms) ? ownerRooms : [];
      var opRooms = Array.isArray(op.rooms) ? op.rooms : [];
      var units = normalizeRoomUnitList(roomUnits);
      var mergedRooms = null;

      if (global.GPRoomInventory && typeof global.GPRoomInventory.mergeRooms === 'function' && (oRooms.length > 0 || units.length > 0)) {
        try {
          mergedRooms = global.GPRoomInventory.mergeRooms(oRooms, opRooms, units);
        } catch (_) {
          mergedRooms = null;
        }
      }

      if (Array.isArray(mergedRooms) && mergedRooms.length > 0) {
        op.rooms = mergedRooms;
      } else if (opRooms.length > 0) {
        op.rooms = opRooms;
      } else if (oRooms.length > 0) {
        op.rooms = oRooms;
      }
    }

    normalizedEst.operational_details = op;
    return normalizedEst;
  }

  function isRpcMissingError(err) {
    if (!err) return false;
    var code = String(err.code || '').toUpperCase();
    var msg = String(err.message || '').toLowerCase();
    return code === 'PGRST202' || code === '42883' || msg.indexOf('could not find the function') !== -1 || msg.indexOf('does not exist') !== -1;
  }

  function isPermissionDeniedError(err) {
    if (!err) return false;
    var code = String(err.code || '').toUpperCase();
    var msg = String(err.message || '').toLowerCase();
    return code === '42501' || msg.indexOf('permiss') !== -1 || msg.indexOf('revog') !== -1 || msg.indexOf('autoriz') !== -1 || msg.indexOf('forbidden') !== -1;
  }

  async function loadEstablishmentBundle(client, estId) {
    if (!client || !estId) {
      return { ok: false, notFound: true, denied: false, reason: 'missing_id' };
    }

    // 1. Tenta RPC canônica (OS 84755): fonte única no banco validada por auth.uid()
    try {
      var rpcRes = await client.rpc('bdc2027_partner_get_establishment_bundle', {
        p_establishment_id: estId
      });

      if (!rpcRes.error && rpcRes.data && typeof rpcRes.data === 'object') {
        var payload = rpcRes.data;
        if (payload.ok === false || payload.success === false) {
          var deniedFlag = Boolean(payload.denied === true || payload.access_denied_reason || (payload.access && payload.access.has_access === false));
          return {
            ok: false,
            denied: deniedFlag,
            notFound: !deniedFlag,
            reason: payload.access_denied_reason || payload.error || 'access_denied',
            access: payload.access || null
          };
        }

        var accessObj = payload.access || null;
        var evaluated = evaluateAccess(accessObj);
        if (!evaluated.hasAccess) {
          return {
            ok: false,
            denied: true,
            notFound: false,
            reason: evaluated.accessDeniedReason || 'revoked_or_inactive',
            access: accessObj
          };
        }

        var rawEst = payload.establishment || null;
        if (!rawEst) {
          return { ok: false, denied: false, notFound: true, reason: 'not_found', access: accessObj };
        }

        var ownerRooms = Array.isArray(payload.owner_rooms) ? payload.owner_rooms : [];
        var roomUnits = Array.isArray(payload.room_units) ? payload.room_units : [];
        var mergedEst = mergeBundleRoomsIntoEstablishment(rawEst, ownerRooms, roomUnits);

        return {
          ok: true,
          source: 'canonical_rpc',
          establishment: mergedEst,
          access: accessObj,
          evaluatedAccess: evaluated,
          owner_rooms: ownerRooms,
          room_units: roomUnits
        };
      }

      if (rpcRes.error) {
        if (isPermissionDeniedError(rpcRes.error)) {
          return {
            ok: false,
            denied: true,
            notFound: false,
            reason: 'revoked_or_inactive',
            error: rpcRes.error
          };
        }
        if (!isRpcMissingError(rpcRes.error)) {
          // Erro inesperado na RPC canônica: tenta fallback de leitura segura abaixo apenas se não for 42501
          console.warn('[GPPartnerCore] Fallback após erro na RPC canônica:', rpcRes.error.message || rpcRes.error);
        }
      }
    } catch (rpcEx) {
      if (isPermissionDeniedError(rpcEx)) {
        return { ok: false, denied: true, notFound: false, reason: 'revoked_or_inactive', error: rpcEx };
      }
    }

    // 2. Fallback direto ao Supabase (zero localStorage / zero sessionStorage / zero user_metadata)
    var accRes = await client.rpc('bdc2027_partner_staff_get_access', {
      p_establishment_id: estId
    });
    var fallbackAccess = accRes && !accRes.error ? accRes.data : null;
    var fallbackEval = evaluateAccess(fallbackAccess);
    if (!fallbackEval.hasAccess) {
      return {
        ok: false,
        denied: true,
        notFound: false,
        reason: fallbackEval.accessDeniedReason || 'revoked_or_inactive',
        access: fallbackAccess
      };
    }

    var regRes = await client
      .from('app_bdc2027_owner_registrations')
      .select('*')
      .eq('id', estId)
      .maybeSingle();

    if (regRes.error || !regRes.data) {
      return {
        ok: false,
        denied: false,
        notFound: true,
        reason: (regRes.error && regRes.error.message) || 'not_found',
        access: fallbackAccess
      };
    }

    var est = regRes.data;
    var fbOwnerRooms = [];
    var fbRoomUnits = [];

    if (normalizeCategory(est.establishment_type || est.type) === 'pousada') {
      try {
        var rQ = await client
          .from('app_bdc2027_owner_rooms')
          .select('*')
          .eq('registration_id', est.id)
          .order('sort_order', { ascending: true });
        if (!rQ.error && Array.isArray(rQ.data)) {
          fbOwnerRooms = rQ.data;
        }
      } catch (_) {}

      try {
        var targetInnId = resolveOperationalInnId(est, est.id);
        var invRes = await client.rpc('bdc2027_partner_get_lodging_reservations', {
          p_inn_id: targetInnId
        });
        if (!invRes.error && invRes.data && Array.isArray(invRes.data.units)) {
          fbRoomUnits = invRes.data.units;
        }
      } catch (_) {}
    }

    var normalizedFallbackEst = mergeBundleRoomsIntoEstablishment(est, fbOwnerRooms, fbRoomUnits);
    return {
      ok: true,
      source: 'direct_supabase',
      establishment: normalizedFallbackEst,
      access: fallbackAccess,
      evaluatedAccess: fallbackEval,
      owner_rooms: fbOwnerRooms,
      room_units: fbRoomUnits
    };
  }

  function consolidateBedsConfiguration(beds) {
    if (!Array.isArray(beds)) return [];
    var map = {};
    var order = [];
    beds.forEach(function (b) {
      if (!b || typeof b !== 'object') return;
      var type = String(b.bed_type || '').trim().toLowerCase();
      var qty = parseInt(b.quantity, 10);
      if (!type || isNaN(qty) || qty < 1) return;
      if (!map[type]) {
        map[type] = 0;
        order.push(type);
      }
      map[type] += qty;
    });
    return order.map(function (t) {
      return { bed_type: t, quantity: map[t] };
    });
  }

  function setPageState(els, state, errorMsg) {
    if (!els) return;
    if (els.loading) els.loading.hidden = state !== 'loading';
    if (els.notFound) {
      els.notFound.hidden = state !== 'not_found' && state !== 'error';
      if (state === 'error' && errorMsg && els.notFoundMessage) {
        els.notFoundMessage.textContent = errorMsg;
      }
    }
    if (els.content) els.content.hidden = state !== 'ready';
  }


  function confirmAction(options) {
    options = options || {};
    return new Promise(function (resolve) {
      if (typeof document === 'undefined') { resolve({ confirmed: false, reason: '' }); return; }
      var previousFocus = document.activeElement;
      var overlay = document.createElement('div');
      overlay.className = 'gp-confirm-overlay';
      overlay.setAttribute('role', 'dialog');
      overlay.setAttribute('aria-modal', 'true');
      overlay.setAttribute('aria-labelledby', 'gp-confirm-title');
      overlay.innerHTML =
        '<div class="gp-confirm-card">' +
          '<h3 id="gp-confirm-title"></h3>' +
          '<p class="gp-confirm-desc"></p>' +
          (options.requireReason
            ? '<label class="gp-confirm-reason-label">Motivo<input class="gp-input gp-confirm-reason" type="text" placeholder="Mínimo 5 caracteres"></label>'
            : '') +
          '<p class="gp-confirm-error" role="alert" hidden></p>' +
          '<div class="gp-confirm-actions">' +
            '<button type="button" class="gp-btn gp-btn-ghost gp-confirm-cancel">Cancelar</button>' +
            '<button type="button" class="gp-btn gp-btn-danger gp-confirm-ok"></button>' +
          '</div>' +
        '</div>';
      overlay.querySelector('#gp-confirm-title').textContent = options.title || 'Tem certeza?';
      overlay.querySelector('.gp-confirm-desc').textContent = options.description || '';
      overlay.querySelector('.gp-confirm-ok').textContent = options.confirmLabel || 'Sim, excluir';
      document.body.appendChild(overlay);
      document.body.style.overflow = 'hidden';

      var cancelBtn = overlay.querySelector('.gp-confirm-cancel');
      var okBtn = overlay.querySelector('.gp-confirm-ok');
      var reasonInput = overlay.querySelector('.gp-confirm-reason');
      var errorEl = overlay.querySelector('.gp-confirm-error');

      function cleanup(confirmed) {
        var reason = reasonInput ? reasonInput.value.trim() : '';
        overlay.remove();
        document.body.style.overflow = '';
        document.removeEventListener('keydown', onKey, true);
        if (previousFocus && typeof previousFocus.focus === 'function') previousFocus.focus();
        resolve({ confirmed: confirmed, reason: reason });
      }
      function onKey(e) {
        if (e.key === 'Escape') { e.preventDefault(); cleanup(false); }
      }
      cancelBtn.addEventListener('click', function () { cleanup(false); });
      okBtn.addEventListener('click', function () {
        if (options.requireReason && (!reasonInput || reasonInput.value.trim().length < 5)) {
          if (errorEl) { errorEl.hidden = false; errorEl.textContent = 'Informe o motivo (mínimo 5 caracteres).'; }
          if (reasonInput) reasonInput.focus();
          return;
        }
        cleanup(true);
      });
      overlay.addEventListener('click', function (e) { if (e.target === overlay) cleanup(false); });
      document.addEventListener('keydown', onKey, true);
      cancelBtn.focus();
    });
  }

  global.GPPartnerCore = {
    VERSION: '1.0.0',
    CATEGORIES: CATEGORIES,
    STATUS_MAP: STATUS_MAP,
    normalizeCategory: normalizeCategory,
    getCategoryConfig: getCategoryConfig,
    getStatusInfo: getStatusInfo,
    parseOperationalDetails: parseOperationalDetails,
    resolveEstablishmentHref: resolveEstablishmentHref,
    resolveEditHref: resolveEditHref,
    getEstablishmentIdFromUrl: getEstablishmentIdFromUrl,
    resolveOperationalInnId: resolveOperationalInnId,
    normalizePhotoList: normalizePhotoList,
    resolvePhotoUrl: resolvePhotoUrl,
    getCoverPhotoItem: getCoverPhotoItem,
    getCoverPhotoUrl: getCoverPhotoUrl,
    evaluateAccess: evaluateAccess,
    revokePageImmediately: revokePageImmediately,
    setupLiveAccessGuard: setupLiveAccessGuard,
    mergeBundleRoomsIntoEstablishment: mergeBundleRoomsIntoEstablishment,
    loadEstablishmentBundle: loadEstablishmentBundle,
    consolidateBedsConfiguration: consolidateBedsConfiguration,
    setPageState: setPageState,
    confirmAction: confirmAction
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = { GPPartnerCore: global.GPPartnerCore };
  }
})(typeof window !== 'undefined' ? window : globalThis);
