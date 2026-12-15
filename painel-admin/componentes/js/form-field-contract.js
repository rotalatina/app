/* ============================================================
   CONTRATO CENTRAL DE CAMPOS — Painel Admin / Gestão de Parceiros
   Fonte única para categoria, origem, formato, destino, leitura,
   gravação e preservação. Novos campos/categorias usam register*.
   Não acessa Supabase e não cria dados.
   ============================================================ */
(function (global) {
  'use strict';

  var VERSION = '1.0.0';
  var CATEGORIES = [
    { key: 'pousada', label: 'Pousada / Hospedagem' },
    { key: 'restaurante', label: 'Restaurante / Bar' },
    { key: 'flexboat', label: 'Transporte Marítimo' },
    { key: 'outros', label: 'Outros Serviços e Apoio' }
  ];

  // Colunas reais de app_bdc2027_owner_registrations (auditoria OS 84758).
  var REGISTRATION_COLUMNS = [
    'id', 'event_id', 'inn_id', 'invite_id', 'status', 'current_step',
    'display_name', 'description', 'whatsapp', 'contact_email', 'instagram',
    'maps_url', 'service_capacity', 'responsible_name', 'responsible_role',
    'amenities', 'other_amenities', 'checkin_time', 'checkout_time',
    'checkout_16_answer', 'checkout_16_note', 'version', 'submitted_at',
    'approved_at', 'approved_by', 'rejected_at', 'rejected_by',
    'corrections_requested_at', 'corrections_message', 'review_notes',
    'created_at', 'updated_at', 'catalog_applied_at', 'owner_user_id',
    'owner_person_id', 'supplier_id', 'establishment_type', 'address', 'city',
    'state', 'photos', 'operational_details', 'suspended_at', 'suspended_by',
    'suspension_reason', 'archived_at', 'archived_by'
  ];

  var FIELDS = [];
  var FIELD_INDEX = Object.create(null);
  var SOURCE_ALIASES = Object.create(null);

  function clone(value) {
    if (value == null) return value;
    if (typeof value !== 'object') return value;
    try { return JSON.parse(JSON.stringify(value)); } catch (_) { return Array.isArray(value) ? value.slice() : Object.assign({}, value); }
  }

  function isObject(value) {
    return value != null && typeof value === 'object' && !Array.isArray(value);
  }

  function parseOperationalDetails(raw) {
    if (!raw) return {};
    if (isObject(raw)) return clone(raw);
    if (typeof raw === 'string') {
      try {
        var parsed = JSON.parse(raw);
        return isObject(parsed) ? parsed : {};
      } catch (_) { return {}; }
    }
    return {};
  }

  function hasOwn(obj, key) {
    return Object.prototype.hasOwnProperty.call(obj || {}, key);
  }

  function readPath(obj, path) {
    if (!obj || !path) return { present: false, value: undefined };
    var parts = String(path).split('.');
    var cur = obj;
    for (var i = 0; i < parts.length; i++) {
      if (cur == null) return { present: false, value: undefined };
      if (typeof cur === 'string' && parts[i] === 'operational_details') {
        cur = parseOperationalDetails(cur);
      } else if (typeof cur === 'string') {
        return { present: false, value: undefined };
      }
      if (!hasOwn(cur, parts[i])) return { present: false, value: undefined };
      cur = cur[parts[i]];
    }
    return { present: true, value: cur };
  }

  function normalizedRegistration(data) {
    var root = isObject(data) ? clone(data) : {};
    if (isObject(root.registration)) {
      root = Object.assign({}, clone(root.registration), root, { registration: clone(root.registration) });
    }
    root.operational_details = parseOperationalDetails(root.operational_details);
    if (isObject(root.operational_details)) {
      root.operational_details = clone(root.operational_details);
    }
    return root;
  }

  function registerField(field) {
    if (!field || !field.id) throw new Error('Campo sem id.');
    var normalized = Object.assign({
      key: field.id,
      category: 'shared',
      source: { kind: 'unknown', table: null, paths: [] },
      format: 'string',
      adminSelector: '#' + field.id,
      control: true,
      readOnly: false,
      required: false,
      preserveEmpty: true,
      readRules: { preserveUnknown: true, emptyIsNotMissing: true },
      writeRules: { destination: 'operational_details', key: field.key || field.id, preserveOriginalWhenAbsent: true }
    }, clone(field));
    normalized.source = Object.assign({ kind: 'unknown', table: null, paths: [] }, clone(field.source || {}));
    if (typeof normalized.source.paths === 'string') normalized.source.paths = [normalized.source.paths];
    if (!Array.isArray(normalized.source.paths)) normalized.source.paths = [];
    normalized.adminSelector = normalized.adminSelector || ('#' + normalized.id);
    normalized.writeRules = Object.assign({ destination: 'operational_details', key: normalized.key || normalized.id, preserveOriginalWhenAbsent: true }, clone(field.writeRules || {}));

    if (FIELD_INDEX[normalized.id]) {
      var oldIndex = FIELDS.findIndex(function (f) { return f.id === normalized.id; });
      if (oldIndex !== -1) FIELDS.splice(oldIndex, 1);
    }
    FIELDS.push(normalized);
    FIELD_INDEX[normalized.id] = normalized;
    (normalized.source.aliases || []).forEach(function (alias) {
      SOURCE_ALIASES[alias] = normalized.key || normalized.id;
    });
    return normalized;
  }

  function registerCategory(category) {
    if (!category || !category.key) throw new Error('Categoria sem key.');
    var normalized = Object.assign({}, clone(category));
    var existing = CATEGORIES.findIndex(function (c) { return c.key === normalized.key; });
    if (existing === -1) CATEGORIES.push(normalized); else CATEGORIES[existing] = Object.assign({}, CATEGORIES[existing], normalized);
    return normalized;
  }

  function addField(id, key, category, paths, format, destination, selector, extra) {
    var opts = clone(extra || {});
    var source = Object.assign({ kind: 'database', table: 'app_bdc2027_owner_registrations', paths: paths || [] }, clone(opts.source || {}));
    delete opts.source;
    return registerField(Object.assign({
      id: id,
      key: key || id,
      category: category || 'shared',
      source: source,
      format: format || 'string',
      adminSelector: selector || ('#' + id),
      writeRules: { destination: destination || 'operational_details', key: key || id }
    }, opts));
  }

  function resolveValue(data, fieldOrKey) {
    var field = typeof fieldOrKey === 'string' ? FIELD_INDEX[fieldOrKey] : fieldOrKey;
    var root = normalizedRegistration(data);
    var op = root.operational_details || {};
    var paths = [];

    if (field) {
      paths = ((field.source && field.source.paths) || []).slice();
      ((field.source && field.source.aliases) || []).forEach(function (alias) { paths.push(alias); });
    } else if (typeof fieldOrKey === 'string') {
      paths = [fieldOrKey];
    }

    // Caminhos explícitos primeiro; aliases e operational_details depois.
    for (var i = 0; i < paths.length; i++) {
      var hit = readPath(root, paths[i]);
      if (hit.present) return hit;
      if (paths[i].indexOf('operational_details.') !== 0) {
        hit = readPath(op, paths[i]);
        if (hit.present) return hit;
      }
      hit = readPath(root, 'operational_details.' + paths[i]);
      if (hit.present) return hit;
    }

    if (field && field.key) {
      var key = field.key;
      var direct = readPath(root, key);
      if (direct.present) return direct;
      var nested = readPath(op, key);
      if (nested.present) return nested;
    }
    return { present: false, value: undefined };
  }

  function valueForInput(field, value) {
    if (value == null) return '';
    if (field && field.format === 'time') return String(value).slice(0, 5);
    if (Array.isArray(value) || isObject(value)) return JSON.stringify(value);
    if (value === false) return 'false';
    if (value === true) return 'true';
    return String(value);
  }

  function ensureSelectOption(el, value) {
    if (!el || el.tagName !== 'SELECT' || value === '') return;
    var exists = Array.prototype.some.call(el.options || [], function (opt) { return opt.value === value; });
    if (!exists && typeof document !== 'undefined') {
      var opt = document.createElement('option');
      opt.value = value;
      opt.textContent = value;
      el.appendChild(opt);
    }
  }

  function setFormValue(form, field, hit) {
    if (!form || !field || !field.control || !field.adminSelector) return false;
    var el = form.querySelector(field.adminSelector);
    if (!el || el.tagName === 'INPUT' && el.type === 'file') return false;
    var present = hit && hit.present;
    var value = present ? hit.value : null;

    if (el.type === 'checkbox') {
      el.checked = value === true || value === 'true' || value === '1' || value === 1;
      el.dataset.valueState = present ? (el.checked ? 'filled' : 'empty') : 'missing';
    } else {
      var text = valueForInput(field, value);
      ensureSelectOption(el, text);
      el.value = text;
      el.dataset.valueState = present ? (text === '' ? 'empty' : 'filled') : 'missing';
    }

    if (typeof el._syncCustomSelect === 'function') el._syncCustomSelect();
    updateValueNote(el, el.dataset.valueState);
    return true;
  }

  function updateValueNote(el, state) {
    if (!el || el.type === 'hidden' || el.type === 'file' || el.tagName === 'SELECT' && !el.options.length) return;
    var holder = el.parentElement;
    if (!holder) return;
    var note = holder.querySelector(':scope > .gp-field-value-note');
    var shouldShow = state === 'missing' || state === 'empty';
    if (!shouldShow) {
      if (note) note.remove();
      return;
    }
    if (!note) {
      note = el.ownerDocument.createElement('span');
      note.className = 'gp-field-value-note';
      note.style.display = 'block';
      note.style.fontSize = '0.75rem';
      note.style.marginTop = '0.2rem';
      note.style.color = 'var(--text-muted, #64748B)';
      holder.appendChild(note);
    }
    note.textContent = state === 'missing' ? 'Sem valor cadastrado' : 'Campo vazio no cadastro';
  }

  function applyToForm(form, data) {
    var root = normalizedRegistration(data);
    FIELDS.forEach(function (field) {
      if (!field.control || field.readOnly === 'preserve') return;
      setFormValue(form, field, resolveValue(root, field));
    });
    return root;
  }

  function merge(target, source) {
    var out = isObject(target) ? clone(target) : {};
    if (!isObject(source)) return out;
    Object.keys(source).forEach(function (key) {
      if (isObject(source[key]) && isObject(out[key])) out[key] = merge(out[key], source[key]);
      else out[key] = clone(source[key]);
    });
    return out;
  }

  function numberOrNull(value) {
    if (value == null || value === '') return null;
    var n = Number(value);
    return isNaN(n) ? null : n;
  }

  function normalizePhoto(photo) {
    if (photo == null) return null;
    if (typeof photo === 'string') return photo;
    if (!isObject(photo)) return null;
    var out = clone(photo);
    if (out.value == null && out.url != null) out.value = out.url;
    if (out.value == null && out.path != null) out.value = out.path;
    if (out.type == null && out.value != null) out.type = /^https?:\/\//i.test(String(out.value)) ? 'external' : 'storage';
    return out;
  }

  function normalizePhotoList(raw) {
    var list = raw;
    if (typeof raw === 'string' && raw.trim().charAt(0) === '[') {
      try { list = JSON.parse(raw); } catch (_) { list = []; }
    } else if (typeof raw === 'string' && raw.trim()) list = [raw];
    if (!Array.isArray(list)) list = [];
    return list.map(normalizePhoto).filter(function (p) { return p != null; });
  }

  // Saída adicional somente leitura; campos conhecidos não são duplicados.
  function getAdditionalData(data) {
    var root = normalizedRegistration(data);
    var op = clone(root.operational_details || {});
    var mapped = Object.create(null);
    FIELDS.forEach(function (f) { mapped[f.key] = true; });
    REGISTRATION_COLUMNS.forEach(function (k) { mapped[k] = true; });
    var extraOp = {};
    ['pricing_private_tiers', 'physical_units', 'social_links', 'event_schedule', 'rooms'].forEach(function (key) { mapped[key] = true; });
    ['is_recommended_schedule', 'google_maps_url', 'cnpj_clean', 'curation', 'legal'].forEach(function (key) { mapped[key] = false; });
    Object.keys(op).forEach(function (key) {
      if (mapped[key] !== true) extraOp[key] = op[key];
    });
    return { extraOperationalDetails: extraOp, registrationColumns: REGISTRATION_COLUMNS.slice() };
  }

  // Campos UI atuais; novos formulários podem registrar campos sem alterar o mecanismo.
  addField('est-type', 'establishment_type', 'shared', ['establishment_type', 'type'], 'string', 'column', '#est-type', { control: false });
  addField('est-type-select', 'establishment_type', 'shared', ['establishment_type', 'type'], 'string', 'column', '#est-type-select', { control: true });
  addField('est-record-id', 'id', 'shared', ['id', 'registration_id'], 'string', 'column', '#est-record-id', { control: true, readOnly: true });
  addField('est-name', 'display_name', 'shared', ['display_name', 'name'], 'string', 'column', '#est-name');
  addField('est-cnpj', 'cnpj', 'shared', ['cnpj', 'operational_details.cnpj', 'operational_details.cnpj_clean', 'operational_details.legal.cnpj', 'operational_details.legal.cnpj_clean', 'legal.document_number', 'legal.cnpj'], 'string', 'operational_details', '#est-cnpj', { writeRules: { destination: 'operational_details', key: 'cnpj', nestedKeys: ['legal.cnpj', 'cnpj_clean', 'legal.cnpj_clean'] } });
  addField('est-cadastur', 'cadastur', 'shared', ['cadastur', 'operational_details.cadastur', 'operational_details.legal.cadastur', 'legal.cadastur'], 'string', 'operational_details', '#est-cadastur', { writeRules: { destination: 'operational_details', key: 'cadastur', nestedKeys: ['legal.cadastur'] } });
  addField('est-cadastur-status', 'cadastur_status', 'shared', ['cadastur_status', 'operational_details.cadastur_status', 'operational_details.legal.cadastur_status', 'legal.cadastur_status'], 'string', 'operational_details', '#est-cadastur-status');
  addField('est-cadastur-none', 'cadastur_none', 'shared', ['cadastur_none', 'operational_details.cadastur_none'], 'boolean', 'operational_details', '#est-cadastur-none', { format: 'boolean' });
  addField('est-owner-name', 'responsible_name', 'shared', ['responsible_name', 'operational_details.legal.responsible_name', 'operational_details.legal.legal_responsible_name', 'legal.legal_responsible_name', 'legal.responsible_name'], 'string', 'column', '#est-owner-name', { readOnly: true });
  addField('est-owner-phone', 'owner_phone', 'shared', ['owner_account.phone', 'owner_account.whatsapp', 'operational_details.legal.phone', 'legal.phone', 'legal.personal_phone'], 'string', 'none', '#est-owner-phone', { readOnly: true, writeRules: { destination: 'none' } });
  addField('est-responsible-role', 'responsible_role', 'shared', ['responsible_role', 'operational_details.legal.responsible_role'], 'string', 'column', '#est-responsible-role');
  addField('est-description', 'description', 'shared', ['description'], 'string', 'column', '#est-description');
  addField('est-biz-phone', 'whatsapp', 'shared', ['whatsapp', 'operational_details.whatsapp'], 'string', 'column', '#est-biz-phone');
  addField('est-biz-email', 'contact_email', 'shared', ['contact_email', 'operational_details.contact_email'], 'string', 'column', '#est-biz-email');
  addField('est-maps', 'maps_url', 'shared', ['maps_url', 'google_maps_url', 'operational_details.maps_url', 'operational_details.google_maps_url'], 'string', 'column', '#est-maps', { source: { aliases: ['google_maps_url'] } });
  addField('est-social-instagram', 'instagram', 'shared', ['instagram', 'operational_details.instagram', 'operational_details.social_links.instagram'], 'string', 'column', '#est-social-instagram', { writeRules: { destination: 'column', key: 'instagram', nestedKeys: ['operational_details.social_links.instagram'] } });
  addField('est-social-facebook', 'facebook', 'shared', ['facebook', 'operational_details.facebook', 'operational_details.social_links.facebook'], 'string', 'operational_details', '#est-social-facebook', { writeRules: { destination: 'operational_details', key: 'social_links.facebook', nestedKeys: ['facebook'] } });
  addField('est-social-tiktok', 'tiktok', 'shared', ['tiktok', 'operational_details.tiktok', 'operational_details.social_links.tiktok'], 'string', 'operational_details', '#est-social-tiktok', { writeRules: { destination: 'operational_details', key: 'social_links.tiktok', nestedKeys: ['tiktok'] } });
  addField('est-social-website', 'website', 'shared', ['website', 'operational_details.website', 'operational_details.social_links.website'], 'string', 'operational_details', '#est-social-website', { writeRules: { destination: 'operational_details', key: 'social_links.website', nestedKeys: ['website'] } });
  addField('est-address-street', 'address', 'shared', ['address', 'street', 'logradouro', 'operational_details.address'], 'string', 'column', '#est-address-street', { source: { aliases: ['street'] } });
  addField('est-address-neighborhood', 'neighborhood', 'shared', ['neighborhood', 'bairro', 'operational_details.neighborhood', 'operational_details.address_neighborhood'], 'string', 'operational_details', '#est-address-neighborhood', { source: { aliases: ['bairro'] } });
  addField('est-address-city', 'city', 'shared', ['city', 'operational_details.city'], 'string', 'column', '#est-address-city');
  addField('est-address-state', 'state', 'shared', ['state', 'operational_details.state'], 'string', 'column', '#est-address-state');
  addField('est-address-cep', 'cep', 'shared', ['cep', 'zip_code', 'address_cep', 'postal_code', 'operational_details.cep', 'operational_details.zip_code', 'operational_details.address_cep', 'operational_details.postal_code'], 'string', 'operational_details', '#est-address-cep', { source: { aliases: ['zip_code', 'address_cep', 'postal_code'] } });
  addField('est-checkin', 'checkin_time', 'pousada', ['checkin_time', 'operational_details.checkin_time'], 'time', 'column', '#est-checkin', { format: 'time' });
  addField('est-checkout', 'checkout_time', 'pousada', ['checkout_time', 'operational_details.checkout_time'], 'time', 'column', '#est-checkout', { format: 'time' });

  addField('est-hospitality-system', 'hospitality_system', 'pousada', ['operational_details.hospitality_system', 'hospitality_system'], 'string', 'operational_details', '#est-hospitality-system');
  addField('est-price-collective', 'pricing_collective', 'pousada', ['operational_details.pricing_collective', 'pricing_collective'], 'number', 'operational_details', '#est-price-collective', { format: 'number' });
  addField('est-amenities', 'general_amenities', 'pousada', ['operational_details.general_amenities', 'general_amenities', 'amenities', 'other_amenities'], 'string', 'operational_details', '#est-amenities');
  for (var tier = 1; tier <= 6; tier++) {
    addField('est-price-priv-' + tier, 'pricing_private_tier_' + tier, 'pousada', ['operational_details.pricing_private_tiers.' + tier], 'number', 'operational_details', '#est-price-priv-' + tier, { format: 'number' });
  }

  addField('rest-cuisine', 'cuisine', 'restaurante', ['operational_details.cuisine', 'cuisine'], 'string', 'operational_details', '#rest-cuisine');
  addField('rest-capacity', 'capacity', 'restaurante', ['operational_details.capacity', 'service_capacity', 'operational_details.service_capacity'], 'number', 'operational_details', '#rest-capacity', { format: 'number' });

  var scheduleDays = [
    { id: 'rest-fri', day: 'friday' },
    { id: 'rest-sat', day: 'saturday' }
  ];
  scheduleDays.forEach(function (d) {
    addField(d.id + '-open', d.day + '_open', 'restaurante', ['operational_details.event_schedule.' + d.day + '.open'], 'boolean', 'operational_details', '#' + d.id + '-open', { format: 'boolean' });
    var shiftFields = [
      { key: 'shift1_start', suffix: 'start1' },
      { key: 'shift1_end', suffix: 'end1' },
      { key: 'shift2_start', suffix: 'start2' },
      { key: 'shift2_end', suffix: 'end2' }
    ];
    shiftFields.forEach(function (s) {
      addField(d.id + '-' + s.suffix, d.day + '_' + s.key, 'restaurante', ['operational_details.event_schedule.' + d.day + '.' + s.key], 'time', 'operational_details', '#' + d.id + '-' + s.suffix, { format: 'time' });
    });
  });

  addField('flex-vessel-type', 'vessel_type', 'flexboat', ['operational_details.vessel_type', 'operational_details.flex_type', 'operational_details.flex_vessel_type', 'vessel_type'], 'string', 'operational_details', '#flex-vessel-type', { source: { aliases: ['flex-type', 'flex-vessel-type'] } });
  addField('flex-vessel-name', 'vessel_name', 'flexboat', ['operational_details.vessel_name', 'operational_details.flex_name', 'operational_details.flex_vessel_name', 'vessel_name'], 'string', 'operational_details', '#flex-vessel-name', { source: { aliases: ['flex-name', 'flex-vessel-name'] } });
  addField('flex-capacity', 'passenger_capacity', 'flexboat', ['operational_details.passenger_capacity', 'operational_details.capacity', 'passenger_capacity', 'service_capacity'], 'number', 'operational_details', '#flex-capacity', { format: 'number' });
  addField('flex-pier', 'pier', 'flexboat', ['operational_details.pier', 'pier'], 'string', 'operational_details', '#flex-pier');
  addField('flex-routes', 'routes', 'flexboat', ['operational_details.routes', 'routes'], 'string', 'operational_details', '#flex-routes');
  addField('flex-tours', 'tours', 'flexboat', ['operational_details.tours', 'tours'], 'string', 'operational_details', '#flex-tours');
  addField('outros-service-type', 'service_type', 'outros', ['operational_details.service_type', 'operational_details.outros_type', 'service_type'], 'string', 'operational_details', '#outros-service-type', { source: { aliases: ['outros-type', 'outros-service-type'] } });
  addField('outros-hours', 'hours', 'outros', ['operational_details.hours', 'operational_details.other_hours', 'hours'], 'string', 'operational_details', '#outros-hours', { source: { aliases: ['other_hours', 'otherHours'] } });

  global.FormFieldContract = {
    VERSION: VERSION,
    CATEGORIES: CATEGORIES,
    REGISTRATION_COLUMNS: REGISTRATION_COLUMNS,
    FIELDS: FIELDS,
    registerField: registerField,
    registerCategory: registerCategory,
    getField: function (id) { return FIELD_INDEX[id] || null; },
    listFields: function (category) { return FIELDS.filter(function (f) { return !category || f.category === 'shared' || f.category === category; }).slice(); },
    clone: clone,
    merge: merge,
    parseOperationalDetails: parseOperationalDetails,
    normalizedRegistration: normalizedRegistration,
    resolveValue: resolveValue,
    setFormValue: setFormValue,
    applyToForm: applyToForm,
    valueForInput: valueForInput,
    numberOrNull: numberOrNull,
    normalizePhoto: normalizePhoto,
    normalizePhotoList: normalizePhotoList,
    getAdditionalData: getAdditionalData,
    auditInventory: function () {
      return {
        version: VERSION,
        categories: CATEGORIES.slice(),
        fieldCount: FIELDS.length,
        registrationColumnCount: REGISTRATION_COLUMNS.length,
        fields: FIELDS.map(clone),
        registrationColumns: REGISTRATION_COLUMNS.slice()
      };
    }
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = { FormFieldContract: global.FormFieldContract };
})(typeof window !== 'undefined' ? window : globalThis);
