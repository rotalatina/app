/* ============================================================
   PAINEL ADMINISTRATIVO — Armazenamento & Sincronização (Store)
   Bachatas do Caribe 2027 (adm.rotalatina.com.br)
   ------------------------------------------------------------
   Implementa a Fonte Única (Opção B):
   - Pacotes: app_bdc2027_packages
   - Serviços Canônicos: app_bdc2027_services
   - Inclusões: app_bdc2027_package_items
   
   ISOLAMENTO E SEGURANÇA:
   1. Modo Preview opera 100% offline em chave isolada do localStorage.
   2. Bloqueio total de escrita (POST, PATCH, PUT, DELETE) ao Supabase no Preview.
   3. Dados de Preview nunca sobrescrevem dados reais do banco nem vice-versa.
   ============================================================ */
(function () {
  'use strict';

  var DEFAULT_PACKAGES = [
    {
      id: '2a0b398d-c2aa-46ab-913d-6bf81c08cd25',
      code: 'experience',
      name: 'Experience',
      tagline: 'A experiência completa e exclusiva',
      description: 'Tudo incluído: transporte, hospedagem com café, todas as aulas e festas, passeio de escuna com almoço e atividades aquáticas.',
      base_price: 1966.00,
      price_prefix: '',
      pricing_mode: 'fixed',
      includes_lodging: true,
      badge: 'Mais completo',
      sort_order: 1,
      is_active: true
    },
    {
      id: '26c69c64-59b1-4b44-940b-4c9259c65d96',
      code: 'confort',
      name: 'Confort',
      tagline: 'Conforto e diversão garantida',
      description: 'Hospedagem, transporte, todas as aulas, festas noturnas e passeio de escuna.',
      base_price: 1571.00,
      price_prefix: '',
      pricing_mode: 'fixed',
      includes_lodging: true,
      badge: 'Mais vendido',
      sort_order: 2,
      is_active: true
    },
    {
      id: '62909246-32ca-44c6-ad7b-0370bbee73bd',
      code: 'essencial',
      name: 'Essencial',
      tagline: 'Para quem já tem onde ficar',
      description: 'Transporte, todas as aulas e festas, mais o passeio de escuna.',
      base_price: 1180.00,
      price_prefix: '',
      pricing_mode: 'fixed',
      includes_lodging: false,
      badge: '',
      sort_order: 3,
      is_active: true
    },
    {
      id: '77e9ff7f-0f3c-44a2-8968-a9344433a706',
      code: 'monte',
      name: 'Monte seu pacote',
      tagline: 'Liberdade total de escolha',
      description: 'Base com aulas e festas obrigatórias; personalize transporte, hospedagem e passeios na próxima etapa.',
      base_price: 650.00,
      price_prefix: 'A partir de',
      pricing_mode: 'build',
      includes_lodging: false,
      badge: 'Personalizável',
      sort_order: 4,
      is_active: true
    }
  ];

  /* OS 84691 — residuo exclusivo do Modo Preview/offline.
     NUNCA usado como fonte do catalogo real: no modo Supabase a lista vem apenas
     da RPC administrativa. Nenhum item excluido e semeado aqui. */
  var DEFAULT_SERVICES = [
    {
      id: '9c018bc5-1bec-4f6e-9bd6-b89605eb583a',
      code: 'transporte-rodoviario',
      name: 'Ônibus',
      description: 'Ônibus com saídas de São Paulo e do Rio de Janeiro',
      category: 'transporte',
      price: 300,
      sort_order: 1,
      is_active: true
    },
    {
      id: '1209c12f-40ae-4194-89a6-e02f0705d70b',
      code: 'traslado-maritimo',
      name: 'Flexboat',
      description: 'Travessia rápida até Araçatiba / Ilha Grande',
      category: 'transporte',
      price: 210,
      sort_order: 2,
      is_active: true
    },
    {
      id: '9b178095-eb9d-43fe-88c5-7faacfcec29f',
      code: 'hospedagem',
      name: 'Hospedagem de sexta a domingo com café da manhã',
      description: 'Pousadas parceiras com café da manhã incluso',
      category: 'hospedagem',
      price: 500,
      sort_order: 3,
      is_active: true
    },
    {
      id: '076e59ff-da96-4978-8243-3430b9fb94b8',
      code: 'passeio-escuna',
      name: 'Passeio de escuna no domingo com caipirinha',
      description: 'Passeio náutico com paradas para banho e caipirinha',
      category: 'passeio',
      price: 180,
      sort_order: 4,
      is_active: true
    },
    {
      id: 'b9d4ecc0-9dbd-4ea1-a622-169123a7524b',
      code: 'refeicoes',
      name: 'Almoço e jantar nos restaurantes indicados',
      description: 'Pacote gastronômico completo nos restaurantes locais',
      category: 'refeicao',
      price: 370,
      sort_order: 5,
      is_active: true
    },
    {
      id: '7dc645dc-7601-42ba-bb25-cdfa0486a4e2',
      code: 'aquaticas',
      name: 'Water Bike e/ou caiaque',
      description: 'Atividades aquáticas pela enseada de Araçatiba',
      category: 'atividade',
      price: 70,
      sort_order: 7,
      is_active: true
    }
  ];

  var DEFAULT_PACKAGE_ITEMS = [
    // Experience (todos os 9)
    { package_code: 'experience', service_code: 'transporte-rodoviario', label: 'Ônibus executivo ida e volta', included: true },
    { package_code: 'experience', service_code: 'traslado-maritimo', label: 'Flexboat para travessia marítima', included: true },
    { package_code: 'experience', service_code: 'hospedagem', label: 'Hospedagem com café da manhã', included: true },
    { package_code: 'experience', service_code: 'aulas-bachata', label: 'Aulas de bachata na sexta e no sábado', included: true },
    { package_code: 'experience', service_code: 'festas-noturnas', label: 'Festas e bailes sociais de sexta e sábado', included: true },
    { package_code: 'experience', service_code: 'passeio-escuna', label: 'Passeio de escuna no domingo com caipirinha', included: true },
    { package_code: 'experience', service_code: 'refeicoes', label: 'Refeições completas (almoço e jantar)', included: true },
    { package_code: 'experience', service_code: 'aquaticas', label: 'Water Bike e/ou caiaque', included: true },

    // Confort (6 itens)
    { package_code: 'confort', service_code: 'transporte-rodoviario', label: 'Ônibus executivo ida e volta', included: true },
    { package_code: 'confort', service_code: 'traslado-maritimo', label: 'Flexboat para travessia marítima', included: true },
    { package_code: 'confort', service_code: 'hospedagem', label: 'Hospedagem com café da manhã', included: true },
    { package_code: 'confort', service_code: 'aulas-bachata', label: 'Aulas de bachata na sexta e no sábado', included: true },
    { package_code: 'confort', service_code: 'festas-noturnas', label: 'Festas e bailes sociais de sexta e sábado', included: true },
    { package_code: 'confort', service_code: 'passeio-escuna', label: 'Passeio de escuna no domingo com caipirinha', included: true },

    // Essencial (5 itens)
    { package_code: 'essencial', service_code: 'transporte-rodoviario', label: 'Ônibus executivo ida e volta', included: true },
    { package_code: 'essencial', service_code: 'traslado-maritimo', label: 'Flexboat para travessia marítima', included: true },
    { package_code: 'essencial', service_code: 'aulas-bachata', label: 'Aulas de bachata na sexta e no sábado', included: true },
    { package_code: 'essencial', service_code: 'festas-noturnas', label: 'Festas e bailes sociais de sexta e sábado', included: true },
    { package_code: 'essencial', service_code: 'passeio-escuna', label: 'Passeio de escuna no domingo com caipirinha', included: true },

    // Monte seu pacote (2 itens)
    { package_code: 'monte', service_code: 'aulas-bachata', label: 'Aulas de bachata na sexta e no sábado', included: true },
    { package_code: 'monte', service_code: 'festas-noturnas', label: 'Festas e bailes sociais de sexta e sábado', included: true }
  ];

  var UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

  var EVENTO_ID_CANONICO = 'de8d6a4f-526d-416b-983d-d3249baa6276';

  /* ==========================================================
     OS 84691 — ADAPTADOR UNICO DE CATALOGO (binding das RPCs)
     Contrato final publicado pelo backend em 29/11/2026.
     Toda escrita editorial, de publicação e exclusão passa por aqui.
     ========================================================== */
  var CATALOG_RPC = {
    getAdmin: 'app_bdc2027_get_catalog_admin',
    create: 'app_bdc2027_create_catalog_item',
    setPublication: 'app_bdc2027_set_catalog_publication',
    editorial: 'app_bdc2027_update_catalog_item',
    exclude: 'app_bdc2027_delete_catalog_item'
  };

  async function callRpc(client, name, params) {
    var result = await client.rpc(name, params);
    if (result && result.error) {
      var error = new Error(result.error.message || 'Falha na RPC ' + name);
      error.code = result.error.code;
      error.details = result.error.details;
      throw error;
    }
    return result && result.data;
  }

  function entityTypeOf(service) {
    return service && service.entity_type === 'package_item' ? 'package_item' : 'addon';
  }

  function createdItemId(result) {
    if (!result) return null;
    if (Array.isArray(result)) return createdItemId(result[0]);
    if (typeof result !== 'object') return null;
    var candidates = [
      result.id, result.entity_id, result.addon_id, result.item_id, result.catalog_item_id,
      result.item && result.item.id,
      result.addon && result.addon.id,
      result.entity && result.entity.id,
      result.record && result.record.id,
      result.result && result.result.id,
      result.data && result.data.id
    ];
    for (var i = 0; i < candidates.length; i += 1) {
      if (typeof candidates[i] === 'string' && UUID_PATTERN.test(candidates[i])) return candidates[i];
    }
    return null;
  }

  function editorialArgs(service, fields) {
    var hasPrice = fields.price !== null && fields.price !== undefined && fields.price !== '';
    return {
      p_event_id: EVENTO_ID_CANONICO,
      p_entity_type: entityTypeOf(service),
      p_entity_id: service.id,
      p_name: fields.name,
      p_description: fields.description || null,
      p_price: hasPrice ? Number(fields.price) : null,
      p_price_pending: fields.price_pending !== undefined
        ? Boolean(fields.price_pending)
        : !hasPrice,
      p_image_url: fields.image_url || null,
      p_category: fields.category || null,
      p_sort_order: Number(fields.sort_order) || 100,
      p_sale_mode: fields.sale_mode === 'incluso' ? 'incluso' : 'avulso'
    };
  }

  var CatalogApi = {
    listAdmin: function (client) {
      return callRpc(client, CATALOG_RPC.getAdmin, { p_event_id: EVENTO_ID_CANONICO });
    },

    /* OS 84693 — criação passa pela RPC oficial; nenhum INSERT direto em addons. */
    create: function (client, fields) {
      return callRpc(client, CATALOG_RPC.create, {
        p_code: fields.code,
        p_name: fields.name,
        p_event_id: EVENTO_ID_CANONICO,
        p_description: fields.description || null,
        p_category: fields.category || 'servico',
        p_price: fields.price,
        p_price_pending: Boolean(fields.price_pending),
        p_image_url: fields.image_url || null,
        p_sort_order: Number(fields.sort_order) || null,
        p_sale_mode: fields.sale_mode === 'incluso' ? 'incluso' : 'avulso',
        p_is_active: Boolean(fields.is_active),
        p_show_on_site: Boolean(fields.show_on_site)
      });
    },

    setPublication: function (client, service, isActive, showOnSite) {
      requireUuid(service.id, 'A publicação do item');
      return callRpc(client, CATALOG_RPC.setPublication, {
        p_event_id: EVENTO_ID_CANONICO,
        p_entity_type: entityTypeOf(service),
        p_entity_id: service.id,
        p_is_active: Boolean(isActive),
        p_show_on_site: Boolean(showOnSite)
      });
    },

    saveEditorial: function (client, service, fields) {
      requireUuid(service.id, 'A edição do item');
      return callRpc(client, CATALOG_RPC.editorial, editorialArgs(service, fields));
    },

    exclude: function (client, service) {
      requireUuid(service.id, 'A exclusão do item');
      return callRpc(client, CATALOG_RPC.exclude, {
        p_event_id: EVENTO_ID_CANONICO,
        p_entity_type: entityTypeOf(service),
        p_entity_id: service.id
      });
    }
  };

  function requireUuid(value, context) {
    if (typeof value !== 'string' || !UUID_PATTERN.test(value)) {
      throw new Error(context + ' exige um UUID válido.');
    }
  }

  function createUuid() {
    if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') return crypto.randomUUID();
    return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, function (char) {
      var random = Math.random() * 16 | 0;
      return (char === 'x' ? random : (random & 3 | 8)).toString(16);
    });
  }

  function addonToService(addon) {
    return Object.assign({}, addon, {
      id: addon.id,
      code: addon.code,
      source: 'addon',
      name: addon.name,
      description: addon.description || '',
      category: addon.category || 'servico',
      price: addon.price === null || addon.price === undefined ? null : Number(addon.price),
      price_pending: addon.price_pending === true,
      sort_order: Number(addon.sort_order) || 0,
      is_active: addon.is_active !== false,
      image_url: addon.image_url || null
    });
  }

  var PACKAGE_ITEM_LABEL_ALIASES = {
    onibus: 'transporte-rodoviario',
    'onibus-executivo-ida-e-volta': 'transporte-rodoviario',
    'onibus-ida-e-volta': 'transporte-rodoviario',
    'traslado-maritimo-de-ida-e-volta': 'traslado-maritimo',
    'flexboat-para-travessia-maritima': 'traslado-maritimo',
    'flexboat-ida-e-volta': 'traslado-maritimo',
    'hospedagem-com-cafe-da-manha': 'hospedagem',
    'hospedagem-de-sexta-a-domingo-com-cafe-da-manha': 'hospedagem',
    'refeicoes-completas-almoco-e-jantar': 'refeicoes',
    'almoco-e-jantar-nos-restaurantes-indicados-incluindo-refeicao-de-domingo': 'refeicoes',
    'passeio-de-escuna-no-domingo-com-caipirinha': 'passeio-escuna',
    'aulas-de-bachata-na-sexta-e-no-sabado': 'aulas-bachata',
    'festas-e-bailes-sociais-de-sexta-e-sabado': 'festas-noturnas',
    'festas-noturnas-na-sexta-e-no-sabado': 'festas-noturnas',
    'water-bike-ou-caiaque': 'aquaticas',
    'water-bike-e-ou-caiaque': 'aquaticas'
  };

  function normalizeCatalogLabel(value) {
    return String(value || '')
      .replace(/\s*\(obrigat[oó]rio\)/i, '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '');
  }

  /* ==========================================================
     ADITAMENTO DA OS 84691 — blocklist estrita dos quatro itens
     removidos por decisão expressa. Fonte única desta regra no painel.
     O item R$ 70,00 (7dc645dc) tem UUID distinto e está protegido:
     nunca entra nesta lista, mesmo que um alias apareça no futuro.
     ========================================================== */
  var PROTECTED_WATER_ITEM_ID = '7dc645dc-7601-42ba-bb25-cdfa0486a4e2';
  var ADITAMENTO_EXCLUDED_IDS = new Set([
    'dee452d2-703c-49de-abfc-9db63ca17c5a',
    'fa28ea58-f4ce-419f-a6bf-89f9945b807a',
    'ef0ff7df-4234-44ec-9406-fba331c7c76f',
    'd05ea996-bbff-4e9d-b303-6007d72fdaab',
    '870a21a8-7cf6-46ec-b9fa-27b6373abdb4'
  ]);
  var ADITAMENTO_EXCLUDED_ALIASES = new Set([
    'novela',
    'novela-23',
    'teste',
    'testando',
    'aquaticas-duo',
    'atividades-aquaticas-em-dupla',
    'aquaticas-duo-water-bike-e-caiaque',
    'water-bike-e-caiaque'
  ]);

  function isAditamentoBlockedService(service) {
    if (!service || String(service.id || '').toLowerCase() === PROTECTED_WATER_ITEM_ID) return false;
    var id = String(service.id || '').toLowerCase();
    if (ADITAMENTO_EXCLUDED_IDS.has(id)) return true;
    var candidates = [service.code, service.key, service.name, service.label, service.rotulo];
    for (var i = 0; i < candidates.length; i += 1) {
      var normalized = normalizeCatalogLabel(candidates[i]);
      if (normalized && ADITAMENTO_EXCLUDED_ALIASES.has(normalized)) return true;
    }
    return false;
  }

  function applyAditamentoPolicy(service) {
    var safe = Object.assign({}, service);
    var blocked = isAditamentoBlockedService(safe);
    safe.blocked_by_policy = blocked;
    if (blocked) {
      safe.is_excluded = true;
      if (!safe.excluded_at) safe.excluded_at = null;
    }
    return safe;
  }

  function packageItemServiceCode(label, services) {
    var normalized = normalizeCatalogLabel(label);
    if (PACKAGE_ITEM_LABEL_ALIASES[normalized]) return PACKAGE_ITEM_LABEL_ALIASES[normalized];
    var matchedService = (services || []).find(function (service) {
      return normalizeCatalogLabel(service.name) === normalized || normalizeCatalogLabel(service.code) === normalized;
    });
    return matchedService ? matchedService.code : normalized;
  }

  function packageItemMatchesService(item, service, services) {
    if (!item || !service) return false;
    if (Array.isArray(service.package_item_ids) && service.package_item_ids.includes(item.id)) return true;
    return item.service_code === service.code || packageItemServiceCode(item.label, services) === service.code;
  }

  function packageItemForPackage(items, packageId, service, services, packageCode) {
    return (items || []).filter(function (item) {
      return (item.package_id === packageId || item.package_code === packageId || (packageCode && item.package_code === packageCode)) && packageItemMatchesService(item, service, services);
    });
  }

  /* OS 84691 — não existe mais bloqueio de edição por UUID, código ou nome.
     A única restrição possível é a histórica (excluded_at), gravada pela RPC
     de exclusão e informada explicitamente na interface. */
  function serviceRowIds(service) {
    if (!service || !Array.isArray(service.package_item_ids)) return [];
    return service.package_item_ids.slice();
  }

  function catalogRowToService(row) {
    var id = row.id || null;
    var entityType = row.entity_type === 'package_item' ? 'package_item' : 'addon';
    var isPackageItem = entityType === 'package_item';
    var blockedByPolicy = isAditamentoBlockedService(row);
    var excluded = Boolean(row.is_excluded === true || row.excluded_at || blockedByPolicy);
    var groupIds = isPackageItem && Array.isArray(row.package_item_ids) ? row.package_item_ids.slice() : [];

    return Object.assign({}, row, {
      id: id,
      code: row.code || normalizeCatalogLabel(row.name || id),
      source: isPackageItem ? 'package_item' : 'addon',
      entity_type: entityType,
      name: row.name || '',
      description: row.description || '',
      category: row.category || (isPackageItem ? 'experiencia' : 'servico'),
      price: row.price === null || row.price === undefined ? null : Number(row.price),
      price_pending: row.price_pending === true,
      sort_order: Number(row.sort_order) || 0,
      /* OS 84691 — o estado salvo no painel é soberano: nada é recalculado aqui. */
      is_active: row.is_active !== false,
      show_on_site: row.show_on_site === true,
      is_excluded: excluded,
      excluded_at: row.excluded_at || null,
      blocked_by_policy: blockedByPolicy,
      sale_mode: row.sale_mode || (isPackageItem ? 'incluso' : 'avulso'),
      package_item_ids: groupIds,
      image_url: row.image_url || null
    });
  }

  /* OS 84691 — publicação PURA: somente is_active e show_on_site.
     "Site" ligado com "Item Ativo" desligado é permitido; a interface avisa
     que o item NÃO está publicado. Nenhuma reconfiguração automática. */
  async function publishCatalogFlags(service, isActive, showOnSite) {
    var client = window.AdminAuth ? window.AdminAuth.getClient() : null;
    var session = window.AdminAuth ? window.AdminAuth.session : null;
    if (!client || !session || !session.user) throw new Error('Sessão não autenticada no Supabase.');
    return CatalogApi.setPublication(client, service, isActive, showOnSite);
  }

  function findCatalogService(identifier, services) {
    return (services || []).find(service => service.id === identifier || service.name === identifier || service.code === identifier) ||
      (services || []).find(service => packageItemServiceCode(identifier, services) === service.code);
  }

  function currentPackageItemRows(store) {
    return store.rawPackageItems && store.rawPackageItems.length ? store.rawPackageItems : (store.packageItems || []);
  }

  function sortServicesBySortOrder(services) {
    return (services || []).sort(function (left, right) {
      return (Number(left.sort_order) || 0) - (Number(right.sort_order) || 0);
    });
  }

  var Store = {
    packages: [],
    services: [],
    packageItems: [],
    rawPackageItems: [],
    deletedServiceIds: [],
    backendStatus: 'verificando', // 'preview' | 'supabase-somente-leitura' | 'supabase-leitura-escrita'
    listeners: [],

    init: function () {
      this.loadFromLocalStorage();
    },

    subscribe: function (fn) {
      if (typeof fn === 'function') {
        this.listeners.push(fn);
      }
    },

    notify: function () {
      var self = this;
      this.listeners.forEach(function (fn) {
        try { fn(self); } catch (e) { console.error('[Store] Erro no listener:', e); }
      });
    },

    getStorageKey: function () {
      var isDemo = window.AdminAuth && window.AdminAuth.isDemo;
      return isDemo ? window.ADMIN_CONFIG.STORAGE_KEY_PREVIEW : window.ADMIN_CONFIG.STORAGE_KEY_MOCK;
    },

    /* Vista administrativa: bloqueados/excluídos são distintos da lista ativa. */
    isServiceBlocked: function (service) {
      return isAditamentoBlockedService(service);
    },

    isServiceExcluded: function (service) {
      return Boolean(service && (
        service.is_excluded === true || service.excluded_at || isAditamentoBlockedService(service)
      ));
    },

    loadFromLocalStorage: function () {
      var keys = [
        window.ADMIN_CONFIG && window.ADMIN_CONFIG.STORAGE_KEY_PREVIEW,
        window.ADMIN_CONFIG && window.ADMIN_CONFIG.STORAGE_KEY_MOCK
      ].filter(Boolean);

      for (var i = 0; i < keys.length; i++) {
        try {
          var raw = localStorage.getItem(keys[i]);
          if (raw) {
            var parsed = JSON.parse(raw);
            if (parsed && Array.isArray(parsed.packages) && parsed.packages.length > 0) {
              this.packages = parsed.packages;
              this.services = Array.isArray(parsed.services)
                ? parsed.services.map(applyAditamentoPolicy)
                : JSON.parse(JSON.stringify(DEFAULT_SERVICES));
              this.packageItems = Array.isArray(parsed.packageItems) ? parsed.packageItems : JSON.parse(JSON.stringify(DEFAULT_PACKAGE_ITEMS));
              this.rawPackageItems = Array.isArray(parsed.rawPackageItems) ? parsed.rawPackageItems : [];
              this.deletedServiceIds = Array.isArray(parsed.deletedServiceIds) ? parsed.deletedServiceIds : [];
              return;
            }
          }
        } catch (e) {}
      }

      this.packages = JSON.parse(JSON.stringify(DEFAULT_PACKAGES));
      this.services = JSON.parse(JSON.stringify(DEFAULT_SERVICES));
      this.packageItems = JSON.parse(JSON.stringify(DEFAULT_PACKAGE_ITEMS));
      this.rawPackageItems = [];
      this.deletedServiceIds = [];
      this.saveToLocalStorage();
    },

    saveToLocalStorage: function () {
      var payload = JSON.stringify({
        packages: this.packages,
        services: this.services,
        packageItems: this.packageItems,
        rawPackageItems: this.rawPackageItems || [],
        deletedServiceIds: this.deletedServiceIds,
        updated_at: new Date().toISOString()
      });
      try {
        if (window.ADMIN_CONFIG && window.ADMIN_CONFIG.STORAGE_KEY_PREVIEW) {
          localStorage.setItem(window.ADMIN_CONFIG.STORAGE_KEY_PREVIEW, payload);
        }
        if (window.ADMIN_CONFIG && window.ADMIN_CONFIG.STORAGE_KEY_MOCK) {
          localStorage.setItem(window.ADMIN_CONFIG.STORAGE_KEY_MOCK, payload);
        }
      } catch (e) {
        console.error('[Store] Falha ao persistir no localStorage:', e);
      }
    },

    loadData: async function () {
      var isDemo = window.AdminAuth && window.AdminAuth.isDemo;

      // 1. Carrega dados persistidos do localStorage primeiro (fonte local segura)
      this.loadFromLocalStorage();
      sortServicesBySortOrder(this.services);

      // Se estiver no Preview, NÃO faz nenhuma consulta ao Supabase!
      if (isDemo) {
        this.backendStatus = 'preview';
        this.updateBadge();
        this.notify();
        return;
      }

      /* OS 84691 — no modo real o cache local nunca é catálogo. A lista
         autoritativa é a RPC administrativa; se ela falhar, nenhum item
         excluído ou obsoleto pode reaparecer por fallback. */
      this.services = [];
      this.packageItems = [];
      this.rawPackageItems = [];

      // 2. Fluxo com Supabase (quando disponível):
      var client = window.AdminAuth ? window.AdminAuth.getClient() : null;
      if (!client) {
        this.backendStatus = 'supabase-somente-leitura';
        this.updateBadge();
        this.notify();
        return;
      }

      var catalogLoaded = false;
      try {
        // OS 84691 — fonte autoritativa única do catálogo administrativo.
        // Nenhuma leitura direta de app_bdc2027_addons.
        var catalogRows = await CatalogApi.listAdmin(client);
        if (!Array.isArray(catalogRows) || catalogRows.length === 0) {
          throw new Error('A RPC administrativa não retornou o catálogo oficial.');
        }
        /* OS 84693 — defesa em profundidade: mesmo que uma leitura antiga,
           cache ou sincronização devolva um excluído, ele nunca entra no
           estado administrativo do painel. A RPC oficial já devolve só os 8. */
        this.services = catalogRows.map(catalogRowToService).filter(function (row) {
          return Boolean(row.id) && !row.is_excluded && !row.excluded_at && !row.blocked_by_policy;
        });
        catalogLoaded = true;

        // Pacotes e vínculos permanecem legíveis; a publicação de adicionais NÃO depende deles.
        const { data: pkgs, error: packagesError } = await client
          .from('app_bdc2027_packages')
          .select('*')
          .order('sort_order', { ascending: true });
        if (packagesError) throw packagesError;

        if (pkgs && pkgs.length) {
          var remotePkgsMap = {};
          pkgs.forEach(p => { remotePkgsMap[p.code] = p; });
          this.packages.forEach(localPkg => {
            var rem = remotePkgsMap[localPkg.code];
            if (rem) {
              if (rem.id) localPkg.id = rem.id;
              localPkg.base_price = Number(rem.base_price);
              if (rem.name) localPkg.name = rem.name;
              if (rem.image_url !== undefined) localPkg.image_url = rem.image_url;
              if (rem.is_active !== undefined) localPkg.is_active = Boolean(rem.is_active);
              if (rem.sort_order !== undefined) localPkg.sort_order = rem.sort_order;
            }
          });
        }

        const { data: rawItems, error: itemsError } = await client
          .from('app_bdc2027_package_items')
          .select('*')
          .order('sort_order', { ascending: true });
        if (itemsError) throw itemsError;

        this.rawPackageItems = (rawItems || []).map(it => {
          var packageCode = this.packages.find(pkg => pkg.id === it.package_id);
          return Object.assign({}, it, {
            package_code: packageCode ? packageCode.code : it.package_id,
            service_code: packageItemServiceCode(it.label, this.services)
          });
        });

        if (this.rawPackageItems.length) {
          var pkgMap = {};
          this.packages.forEach(p => { pkgMap[p.id] = p.code; });
          this.packageItems = this.rawPackageItems.map(it => {
            var pCode = pkgMap[it.package_id] || it.package_id;
            return {
              id: it.id,
              package_id: it.package_id,
              package_code: pCode,
              service_code: packageItemServiceCode(it.label, this.services),
              label: it.label,
              description: it.description || '',
              category: it.category || 'experiencia',
              included: it.included !== false,
              sort_order: it.sort_order || 0
            };
          });
        } else {
          this.packageItems = [];
        }
      } catch (err) {
        console.warn('[Store] Leitura de dados do Supabase:', err);
      }

      sortServicesBySortOrder(this.services);
      this.packageItems.sort(function (left, right) {
        return (Number(left.sort_order) || 0) - (Number(right.sort_order) || 0);
      });
      if (!isDemo && client && catalogLoaded) {
        this.saveToLocalStorage();
      }

      // 3. Determinação precisa do backendStatus:
      this.backendStatus = 'supabase-somente-leitura';
      var session = window.AdminAuth ? window.AdminAuth.session : null;
      if (session && session.user) {
        try {
          const { data: hasPerm, error: permErr } = await client.rpc('bdc2027_has_permission', {
            p_module: 'pacotes',
            p_action: 'edit'
          });
          if (!permErr && hasPerm === true) {
            this.backendStatus = 'supabase-leitura-escrita';
          }
        } catch (e) {
          console.warn('[Store] Não foi possível verificar capacidade de escrita:', e);
          this.backendStatus = 'supabase-somente-leitura';
        }
      }

      this.updateBadge();
      this.notify();
    },

    updateBadge: function () {
      var badge = document.getElementById('backend-status-badge');
      if (!badge) return;

      var isDemo = window.AdminAuth && window.AdminAuth.isDemo;

      if (isDemo) {
        // Preview: texto curto visível, não é dado real
        badge.className = 'status-pill status-pill--preview';
        badge.title = 'Modo Preview — dados locais, nada é gravado';
        badge.setAttribute('aria-label', badge.title);
        badge.innerHTML = '<span class="status-indicator" aria-hidden="true"></span><span class="status-text">Preview</span>';
        return;
      }

      if (this.backendStatus === 'supabase-leitura-escrita') {
        // Saudável: só o ponto verde; detalhe no hover/foco
        badge.className = 'status-pill status-pill--readwrite';
        badge.title = 'Conectado — leitura e escrita funcionando';
        badge.setAttribute('aria-label', badge.title);
        badge.innerHTML = '<span class="status-indicator" aria-hidden="true"></span><span class="status-text">Conectado</span>';
        return;
      }

      // Problema: texto curto visível
      badge.className = 'status-pill status-pill--readonly';
      badge.title = 'Somente leitura — escrita não liberada nesta sessão';
      badge.setAttribute('aria-label', badge.title);
      badge.innerHTML = '<span class="status-indicator" aria-hidden="true"></span><span class="status-text">Somente leitura</span>';
    },

    /* A criação dinâmica permanece bloqueada até autorização explícita. */
    createPackage: async function () {
      throw new Error('A criação de novos pacotes está suspensa.');
    },

    /* Mutações de Pacotes (com bloqueio total de escrita no Preview e gravação real no Supabase) */
    updatePackage: async function (pkgId, updates) {
      updates = updates || {};
      if (updates.image_url !== undefined) {
        var normalizedImage = String(updates.image_url === null ? '' : updates.image_url).trim();
        updates.image_url = normalizedImage ? normalizedImage : null;
      }
      var isDemo = window.AdminAuth && window.AdminAuth.isDemo;
      if (!isDemo) requireUuid(pkgId, 'A edição de pacote');
      var pkg = this.packages.find(p => p.id === pkgId || (isDemo && p.code === pkgId));
      if (!pkg) throw new Error('Pacote não encontrado: ' + pkgId);

      // 1. MODO PREVIEW / DEMO:
      // Opera exclusivamente com persistência local sem enviar nenhuma mutação de rede ao Supabase.
      if (isDemo) {
        Object.assign(pkg, updates);
        this.saveToLocalStorage();
        this.notify();
        return pkg;
      }

      // 2. MODO SUPABASE REAL:
      var client = window.AdminAuth ? window.AdminAuth.getClient() : null;
      var session = window.AdminAuth ? window.AdminAuth.session : null;

      // Exigir sessão autenticada e válida
      if (!client || !session || !session.user) {
        throw new Error('Sessão não autenticada no Supabase. É necessário estar logado como administrador para gravar alterações.');
      }

      // Validação prévia de autorização RLS (pacotes:edit)
      const { data: hasPerm, error: permErr } = await client.rpc('bdc2027_has_permission', {
        p_module: 'pacotes',
        p_action: 'edit'
      });

      if (permErr) {
        throw new Error('Falha ao validar permissão no Supabase: ' + (permErr.message || permErr.details || 'Erro na RPC'));
      }

      if (hasPerm !== true) {
        throw new Error('Permissão negada (RLS): usuário não possui privilégio "pacotes:edit" para alterar pacotes.');
      }

      // O modal comercial só pode editar estes três campos.
      var payload = {};
      if (updates.name !== undefined && String(pkg.name || '').trim() !== String(updates.name || '').trim()) payload.name = String(updates.name).trim();
      if (updates.image_url !== undefined) {
        var nextImage = String(updates.image_url === null ? '' : updates.image_url).trim();
        if (String(pkg.image_url || '').trim() !== nextImage) payload.image_url = nextImage ? nextImage : null;
      }
      if (updates.base_price !== undefined && Number(pkg.base_price) !== Number(updates.base_price)) {
        var nextPrice = Number(updates.base_price);
        if (!Number.isFinite(nextPrice) || nextPrice < 0) throw new Error('Preço base inválido.');
        payload.base_price = nextPrice;
      }

      // Se nenhum campo do schema remoto foi alterado (ex: apenas metadados locais de interface)
      if (Object.keys(payload).length === 0) return pkg;

      // Envia gravação real ao Supabase filtrada pelo UUID oficial
      const { data, error } = await client
        .from('app_bdc2027_packages')
        .update(payload)
        .eq('id', pkgId)
        .select('id,name,base_price,image_url');

      if (error) {
        console.error('[Store] Falha no Supabase ao atualizar pacote:', error);
        throw new Error('Falha ao gravar no Supabase: ' + (error.message || error.details || 'Erro desconhecido'));
      }

      if (!data || data.length !== 1 || data[0].id !== pkgId) {
        throw new Error('Nenhum registro alterado no Supabase. Verifique se o pacote existe e se você possui permissão de escrita (RLS).');
      }

      // Atualiza o estado em memória estritamente com os dados retornados pelo Supabase
      var remotePkg = data[0];
      pkg.base_price = Number(remotePkg.base_price);
      if (remotePkg.name !== undefined) pkg.name = remotePkg.name;
      if (remotePkg.image_url !== undefined) pkg.image_url = remotePkg.image_url;

      // Persiste localmente apenas após a confirmação remota com sucesso
      this.saveToLocalStorage();
      this.notify();
      return pkg;
    },

    reorderPackages: async function (orderedIds) {
      var self = this;
      orderedIds.forEach(function (id, idx) {
        var p = self.packages.find(item => item.id === id || item.code === id);
        if (p) p.sort_order = idx + 1;
      });
      this.packages.sort((a, b) => a.sort_order - b.sort_order);
      this.saveToLocalStorage();

      // PROTEÇÃO ESTRITA: Bloqueio de rede no Preview
      if (window.AdminAuth && window.AdminAuth.isDemo) {
        this.notify();
        return;
      }

      this.notify();
    },

    /* ========================================================
       Simulação & Impacto de Precificação Comercial Inteligente
       (Nota: Preço de pacotes é gerido exclusivamente na aba Pacotes)
       ======================================================== */
    previewServiceImpact: function (price, selectedPackageCodes) {
      var numPrice = parseFloat(price) || 0;
      return {
        price: numPrice,
        impacts: [],
        hasImpact: false
      };
    },

    /* ========================================================
       Mutações de Serviços & Inclusões (Fonte Única com Supabase)
       ======================================================== */
    addService: async function (name, category, sortOrder, includedPkgCodes, price, applyPriceImpact, description, isActive, imageUrl, showOnSite, saleMode) {
      name = (name || '').trim();
      if (!name) throw new Error('Nome do serviço é obrigatório.');
      var isDemo = window.AdminAuth && window.AdminAuth.isDemo;

      var self = this;
      var srvCode = normalizeCatalogLabel(name);
      if (!srvCode) throw new Error('Nome do item inválido.');
      var order = parseInt(sortOrder, 10) || (this.services.length + 1);
      var cat = category || 'experiencia';
      var numPrice = price === null || price === undefined || price === '' ? null : Number(price);
      if (numPrice !== null && (!Number.isFinite(numPrice) || numPrice < 0)) throw new Error('Preço do item inválido.');
      var desc = (description || '').trim();
      /* Destino manda na publicação: item novo sempre nasce publicado
         nos pacotes marcados e/ou em Adicionais. Desativar é ação
         separada e reversível na tabela. */
      var activeState = true;
      var siteState = true;
      if (saleMode === 'incluso' && !(includedPkgCodes || []).length) {
        throw new Error('Escolha um pacote ou Adicionais.');
      }
      if (saleMode !== 'incluso' && (numPrice === null || numPrice <= 0)) {
        throw new Error('Informe o preço em Adicionais.');
      }
      var normalizedImageUrl = imageUrl ? String(imageUrl).trim() : null;

      var newSrv = {
        id: createUuid(),
        code: srvCode,
        name: name,
        description: desc,
        category: cat,
        price: numPrice,
        price_pending: numPrice === null,
        sort_order: order,
        is_active: activeState,
        show_on_site: siteState,
        is_excluded: false,
        source: 'addon',
        entity_type: 'addon',
        sale_mode: saleMode === 'incluso' ? 'incluso' : 'avulso',
        image_url: normalizedImageUrl
      };

      if (isDemo) {
        this.services.push(newSrv);
        (includedPkgCodes || []).forEach(function (pCode) {
          var pkg = self.packages.find(p => p.code === pCode || p.id === pCode);
          self.packageItems.push({
            id: 'it-' + Date.now() + '-' + (pkg ? pkg.code : pCode),
            package_id: pkg ? pkg.id : pCode,
            package_code: pkg ? pkg.code : pCode,
            service_code: srvCode,
            label: name,
            category: cat,
            sort_order: order,
            included: true
          });
        });
        this.saveToLocalStorage();
        this.notify();
        return newSrv;
      }

      var client = window.AdminAuth ? window.AdminAuth.getClient() : null;
      var session = window.AdminAuth ? window.AdminAuth.session : null;
      if (!client || !session || !session.user) throw new Error('Sessão não autenticada no Supabase.');

      /* OS 84693 — criação atômica pela RPC oficial. A RPC grava addon,
         publication, Item Ativo e Site na mesma transação; nenhum INSERT
         direto e nenhuma segunda chamada de publicação. */
      var created = await CatalogApi.create(client, {
        code: srvCode,
        name: name,
        description: desc,
        category: cat,
        price: numPrice,
        price_pending: numPrice === null,
        image_url: normalizedImageUrl,
        sort_order: order,
        sale_mode: saleMode,
        is_active: activeState,
        show_on_site: siteState
      });
      var createdId = createdItemId(created);

      await this.loadData();
      var saved = createdId
        ? this.services.find(function (service) { return service.id === createdId; })
        : null;
      if (!saved) throw new Error('O catálogo oficial não confirmou o item salvo.');

      var inserts = (includedPkgCodes || []).map(function (pCode) {
        var pkg = self.packages.find(p => p.code === pCode || p.id === pCode);
        if (!pkg) return null;
        if (currentPackageItemRows(self).some(item => item.package_id === pkg.id && packageItemMatchesService(item, saved, self.services))) return null;
        return { package_id: pkg.id, label: name, category: cat, sort_order: order, included: true };
      }).filter(Boolean);

      if (inserts.length > 0) {
        var linkRes = await client.from('app_bdc2027_package_items').insert(inserts);
        if (linkRes && linkRes.error) throw new Error('Falha ao adicionar item ao pacote: ' + linkRes.error.message);
        await this.loadData();
        saved = this.services.find(function (service) { return service.id === createdId; }) || saved;
      }
      (includedPkgCodes || []).forEach(function (pCode) {
        if (!self.isServiceIncludedInPackage(pCode, saved.name)) {
          throw new Error('O item foi criado, mas não entrou no pacote escolhido. Abra o item e salve de novo.');
        }
      });

      return saved;
    },

    updateService: async function (serviceIdOrName, updates, includedPkgCodes, applyPriceImpact) {
      var isDemo = window.AdminAuth && window.AdminAuth.isDemo;
      var srv = this.services.find(s => s.id === serviceIdOrName || (isDemo && (s.name === serviceIdOrName || s.code === serviceIdOrName)));
      if (!srv) throw new Error('Serviço não encontrado: ' + serviceIdOrName);

      updates = updates || {};
      var newName = (updates.name !== undefined ? updates.name : srv.name).trim();
      var newCat = updates.category !== undefined ? updates.category : srv.category;
      var newOrder = updates.sort_order !== undefined ? parseInt(updates.sort_order, 10) : srv.sort_order;
      var newDesc = updates.description !== undefined ? updates.description : srv.description;
      var oldPrice = srv.price === null || srv.price === undefined ? null : Number(srv.price);
      var newPrice = updates.price !== undefined
        ? (updates.price === null || updates.price === '' ? null : Number(updates.price))
        : oldPrice;
      if (newPrice !== null && (!Number.isFinite(newPrice) || newPrice < 0)) throw new Error('Preço do item inválido.');
      var oldActive = srv.is_active !== false;
      var oldSite = srv.show_on_site === true;
      /* Salvar pelo modal (includedPkgCodes presente) publica no
         destino escolhido. Sem includedPkgCodes, flags só mudam
         pelas ações separadas Desativar/Reativar. */
      var newActive = Array.isArray(includedPkgCodes)
        ? true
        : (updates.is_active !== undefined ? Boolean(updates.is_active) : oldActive);
      var newSite = Array.isArray(includedPkgCodes)
        ? true
        : (updates.show_on_site !== undefined ? Boolean(updates.show_on_site) : oldSite);
      var flagsChanged = newActive !== oldActive || newSite !== oldSite;
      var newSaleMode = updates.sale_mode !== undefined
        ? (updates.sale_mode === 'incluso' ? 'incluso' : 'avulso')
        : (srv.sale_mode || ((srv.source === 'package_item' || srv.entity_type === 'package_item') ? 'incluso' : 'avulso'));
      if (Array.isArray(includedPkgCodes)) {
        if (includedPkgCodes.length === 0 && newSaleMode === 'incluso') {
          throw new Error('Escolha um pacote ou Adicionais.');
        }
        if (newSaleMode === 'avulso' && (newPrice === null || newPrice <= 0)) {
          throw new Error('Informe o preço em Adicionais.');
        }
      }
      var newImageUrl = updates.image_url !== undefined
        ? (updates.image_url ? String(updates.image_url).trim() : null)
        : (srv.image_url || null);

      /* OS 84691 — Aulas/Festa e qualquer outro item aceitam descrição,
         preço, foto, categoria e modalidade. Sem tratamento sintético. */
      var isGroup = srv.source === 'package_item' || srv.entity_type === 'package_item';

      var self = this;
      var canonicalIds = serviceRowIds(srv);
      var relatedRows = isGroup
        ? currentPackageItemRows(this).filter(item => canonicalIds.includes(item.id))
        : currentPackageItemRows(this).filter(function (item) { return packageItemMatchesService(item, srv, self.services); });

      if (isDemo) {
        srv.name = newName;
        srv.category = newCat;
        srv.sort_order = newOrder;
        srv.description = newDesc;
        srv.price = newPrice;
        srv.price_pending = newPrice === null;
        srv.image_url = newImageUrl;
        srv.is_active = newActive;
        srv.show_on_site = newSite;
        srv.sale_mode = newSaleMode;

        relatedRows.forEach(function (item) {
          item.label = newName;
          item.description = newDesc;
          item.category = newCat;
          item.sort_order = newOrder;
          if (Array.isArray(includedPkgCodes)) item.included = includedPkgCodes.includes(item.package_code) || includedPkgCodes.includes(item.package_id);
        });

        if (Array.isArray(includedPkgCodes)) {
          this.packages.forEach(function (pkg) {
            var shouldInclude = includedPkgCodes.includes(pkg.code) || includedPkgCodes.includes(pkg.id);
            var existing = packageItemForPackage(self.packageItems, pkg.id, srv, self.services, pkg.code);
            existing.forEach(item => { item.included = shouldInclude; item.label = newName; });
            if (shouldInclude && existing.length === 0) {
              self.packageItems.push({
                id: 'it-' + Date.now() + '-' + pkg.code,
                package_id: pkg.id,
                package_code: pkg.code,
                service_code: srv.code,
                label: newName,
                description: newDesc,
                category: newCat,
                sort_order: newOrder,
                included: true
              });
            }
          });
        }

        this.saveToLocalStorage();
        this.notify();
        return srv;
      }

      var client = window.AdminAuth ? window.AdminAuth.getClient() : null;
      var session = window.AdminAuth ? window.AdminAuth.session : null;
      if (!client || !session || !session.user) throw new Error('Sessão não autenticada no Supabase.');

      await CatalogApi.saveEditorial(client, srv, {
        name: newName,
        description: newDesc,
        price: newPrice,
        price_pending: newPrice === null,
        image_url: newImageUrl,
        category: newCat,
        sort_order: newOrder,
        sale_mode: newSaleMode
      });

      if (flagsChanged) {
        await publishCatalogFlags(srv, newActive, newSite);
      }

      var linkUpdates = relatedRows.map(function (item) {
        requireUuid(item.id, 'A associação do item ao pacote');
        var relationPkg = self.packages.find(pkg => pkg.id === item.package_id);
        var shouldInclude = Array.isArray(includedPkgCodes)
          ? Boolean(relationPkg && (includedPkgCodes.includes(relationPkg.code) || includedPkgCodes.includes(relationPkg.id)))
          : item.included !== false;
        return {
          id: item.id,
          payload: { label: newName, description: newDesc, category: newCat, sort_order: newOrder, included: shouldInclude }
        };
      });

      for (var link of linkUpdates) {
        var itemRes = await client.from('app_bdc2027_package_items').update(link.payload).eq('id', link.id);
        if (itemRes && itemRes.error) throw new Error('Falha ao atualizar associação do pacote: ' + itemRes.error.message);
      }

      if (Array.isArray(includedPkgCodes)) {
        var missingLinks = this.packages.filter(function (pkg) {
          var shouldInclude = includedPkgCodes.includes(pkg.code) || includedPkgCodes.includes(pkg.id);
          return shouldInclude && packageItemForPackage(currentPackageItemRows(self), pkg.id, srv, self.services, pkg.code).length === 0;
        }).map(function (pkg) {
          return { package_id: pkg.id, label: newName, description: newDesc, category: newCat, sort_order: newOrder, included: true };
        });
        if (missingLinks.length > 0) {
          var insertLinkRes = await client.from('app_bdc2027_package_items').insert(missingLinks);
          if (insertLinkRes && insertLinkRes.error) throw new Error('Falha ao adicionar item ao pacote: ' + insertLinkRes.error.message);
        }
      }

      await this.loadData();
      if (Array.isArray(includedPkgCodes)) {
        var confirmedSrv = this.services.find(function (service) { return service.id === srv.id; }) || srv;
        includedPkgCodes.forEach(function (pCode) {
          if (!self.isServiceIncludedInPackage(pCode, confirmedSrv.name)) {
            throw new Error('O item não entrou no pacote escolhido. Confira e salve de novo.');
          }
        });
      }
      return this.services.find(function (service) { return service.id === srv.id; }) || srv;
    },

    deactivateService: async function (serviceIdOrName) {
      var srv = this.services.find(s => s.id === serviceIdOrName || s.name === serviceIdOrName || s.code === serviceIdOrName);
      if (!srv) throw new Error('Serviço não encontrado: ' + serviceIdOrName);
      return this.updateService(srv.id, { is_active: false, show_on_site: false });
    },

    reactivateService: async function (serviceIdOrName) {
      var srv = this.services.find(s => s.id === serviceIdOrName || s.name === serviceIdOrName || s.code === serviceIdOrName);
      if (!srv) throw new Error('Serviço não encontrado: ' + serviceIdOrName);
      var self = this;
      var hasPackage = (this.packages || []).some(function (pkg) {
        return self.isServiceIncludedInPackage(pkg.code, srv.name);
      });
      var inAddons = srv.sale_mode !== 'incluso';
      if (!hasPackage && !inAddons) {
        throw new Error('Escolha o destino do item antes de reativar.');
      }
      if (inAddons && (srv.price === null || srv.price === undefined || Number(srv.price) <= 0)) {
        throw new Error('Informe o preço em Adicionais antes de reativar.');
      }
      return this.updateService(srv.id, { is_active: true, show_on_site: true });
    },

    deleteService: async function (serviceIdOrName) {
      var isDemo = window.AdminAuth && window.AdminAuth.isDemo;
      var srv = this.services.find(s => s.id === serviceIdOrName || (isDemo && (s.name === serviceIdOrName || s.code === serviceIdOrName)));
      if (!srv) throw new Error('Serviço não encontrado: ' + serviceIdOrName);

      if (isDemo) {
        this.services = this.services.filter(service => service.id !== srv.id);
        this.packageItems = (this.packageItems || []).filter(item => !packageItemMatchesService(item, srv, this.services));
        this.rawPackageItems = (this.rawPackageItems || []).filter(item => !packageItemMatchesService(item, srv, this.services));
        this.saveToLocalStorage();
        this.notify();
        return;
      }

      // OS 84691 — exclusão lógica por RPC, preservando vínculos históricos.
      // Nenhum DELETE em addons/package_items pelo frontend.
      var client = window.AdminAuth ? window.AdminAuth.getClient() : null;
      var session = window.AdminAuth ? window.AdminAuth.session : null;
      if (!client || !session || !session.user) throw new Error('Sessão não autenticada no Supabase.');

      await CatalogApi.exclude(client, srv);
      await this.loadData();
    },

    /* OS 84693 — restauração não existe no painel. Excluídos são estado
       persistente no banco, preservado apenas para histórico. */

    reorderServices: async function (orderedIds) {
      var self = this;
      var isDemo = window.AdminAuth && window.AdminAuth.isDemo;
      /* A vista ativa é um subconjunto do catálogo: itens excluídos preservam
         sua posição e não participam da reordenação visível. */
      if (!Array.isArray(orderedIds) || orderedIds.length === 0 || orderedIds.some(function (id) {
        return typeof id !== 'string' || !UUID_PATTERN.test(id) || !self.services.some(function (service) { return service.id === id; });
      }) || new Set(orderedIds).size !== orderedIds.length) {
        throw new Error('Reordenação cancelada: todos os itens visíveis precisam ter um UUID válido.');
      }

      if (!isDemo) {
        var client = window.AdminAuth && window.AdminAuth.getClient();
        var session = window.AdminAuth && window.AdminAuth.session;
        if (!client || !session || !session.user) throw new Error('Sessão não autenticada para reordenar o catálogo.');
        var pendingUpdates = [];
        orderedIds.forEach(function (id, idx) {
          var service = self.services.find(item => item.id === id);
          var packageItemIds = service && service.source === 'package_item'
            ? (service.package_item_ids && service.package_item_ids.length ? service.package_item_ids : [id])
            : null;
          var table = packageItemIds ? 'app_bdc2027_package_items' : 'app_bdc2027_addons';
          var targetIds = packageItemIds || [id];
          targetIds.forEach(function (targetId) {
            requireUuid(targetId, 'A identidade persistida do item');
            pendingUpdates.push({ id: targetId, table: table, sort_order: idx + 1 });
          });
        });
        if (new Set(pendingUpdates.map(update => update.table + ':' + update.id)).size !== pendingUpdates.length) {
          throw new Error('Reordenação cancelada: um UUID aparece em mais de um item do catálogo.');
        }
        var results = await Promise.all(pendingUpdates.map(function (operation) {
          return client.from(operation.table)
            .update({ sort_order: operation.sort_order })
            .eq('id', operation.id);
        }));
        var failure = results.find(function (result) { return result && result.error; });
        if (failure) throw new Error('Falha ao salvar ordem do catálogo: ' + failure.error.message);
        await this.loadData();
      }

      // 2. Somente após confirmação do banco (ou em modo Demo/Preview), atualiza estado local
      orderedIds.forEach(function (id, idx) {
        var s = self.services.find(function (item) {
          return item.id === id;
        });
        if (s) {
          s.sort_order = idx + 1;
          var relatedIds = new Set(s.source === 'package_item' ? (s.package_item_ids || [s.id]) : []);
          currentPackageItemRows(self).forEach(function (row) {
            if (relatedIds.has(row.id)) row.sort_order = idx + 1;
          });
          (self.packageItems || []).forEach(function (row) {
            if (relatedIds.has(row.id)) row.sort_order = idx + 1;
          });
        }
      });
      sortServicesBySortOrder(this.services);
      this.saveToLocalStorage();
      this.notify();
    },

    /* ========================================================
       Associação e Gestão Direta de Itens do Pacote
       ======================================================== */
    getPackageItems: function (pkgCodeOrId) {
      var pkg = this.packages.find(p => p.code === pkgCodeOrId || p.id === pkgCodeOrId);
      if (!pkg) return [];

      var pCode = pkg.code;
      var pId = pkg.id;
      var self = this;

      var items = this.packageItems.filter(function (it) {
        return it.package_code === pCode || it.package_id === pId;
      });

      return items.map(function (it) {
        var cleanLabel = (it.label || '').replace(/\s*\(obrigatório\)/i, '').trim();
        var srv = self.services.find(s => packageItemMatchesService(it, s, self.services));
        return {
          id: it.id,
          package_id: it.package_id || pId,
          package_code: it.package_code || pCode,
          service_code: it.service_code || (srv ? srv.code : ''),
          label: cleanLabel,
          category: it.category || (srv ? srv.category : 'experiencia'),
          sort_order: it.sort_order || (srv ? srv.sort_order : 0),
          included: Boolean(it.included),
          price: srv ? srv.price : null,
          description: srv ? srv.description : ''
        };
      }).sort(function (a, b) {
        return a.sort_order - b.sort_order;
      });
    },

    getAvailableServicesForPackage: function (pkgCodeOrId) {
      var pkgItems = this.getPackageItems(pkgCodeOrId);
      var includedCodes = new Set(pkgItems.filter(it => it.included).map(it => it.service_code));

      return this.services.filter(function (srv) {
        return !includedCodes.has(srv.code);
      });
    },

    addItemToPackage: async function (pkgCodeOrId, serviceNameOrCode, applyPriceImpact) {
      var pkg = this.packages.find(p => p.code === pkgCodeOrId || p.id === pkgCodeOrId);
      if (!pkg) throw new Error('Pacote não encontrado: ' + pkgCodeOrId);

      var srv = this.services.find(s => s.name === serviceNameOrCode || s.code === serviceNameOrCode || s.id === serviceNameOrCode);
      if (!srv) throw new Error('Serviço não encontrado: ' + serviceNameOrCode);

      var isDemo = window.AdminAuth && window.AdminAuth.isDemo;

      if (isDemo) {
        var existing = packageItemForPackage(this.packageItems, pkg.id, srv, this.services, pkg.code);
        if (existing.length) {
          existing.forEach(item => { item.included = true; });
        } else {
          this.packageItems.push({
            id: 'it-' + Date.now(),
            package_id: pkg.id,
            package_code: pkg.code,
            service_code: srv.code,
            label: srv.name,
            category: srv.category,
            sort_order: srv.sort_order,
            included: true
          });
        }

        // Preço do pacote nunca é alterado por inclusão de serviço
        this.saveToLocalStorage();
        this.notify();
        return;
      }

      var client = window.AdminAuth ? window.AdminAuth.getClient() : null;
      var session = window.AdminAuth ? window.AdminAuth.session : null;
      if (!client || !session || !session.user) {
        throw new Error('Sessão não autenticada no Supabase.');
      }

      var rawMatches = packageItemForPackage(currentPackageItemRows(this), pkg.id, srv, this.services, pkg.code);
      if (rawMatches.length) {
        for (var existingRow of rawMatches) {
          requireUuid(existingRow.id, 'A associação do item ao pacote');
          var updateRes = await client.from('app_bdc2027_package_items').update({ included: true }).eq('id', existingRow.id);
          if (updateRes && updateRes.error) throw new Error('Falha ao vincular item ao pacote: ' + updateRes.error.message);
        }
      } else {
        var insertRes = await client.from('app_bdc2027_package_items').insert({
          package_id: pkg.id,
          label: srv.name,
          category: srv.category,
          sort_order: srv.sort_order,
          included: true
        });
        if (insertRes && insertRes.error) throw new Error('Falha ao vincular item ao pacote: ' + insertRes.error.message);
      }

      // Preço do pacote nunca é alterado por inclusão de serviço
      await this.loadData();
    },

    removeItemFromPackage: async function (pkgCodeOrId, serviceNameOrCode, removePriceImpact) {
      var pkg = this.packages.find(p => p.code === pkgCodeOrId || p.id === pkgCodeOrId);
      if (!pkg) throw new Error('Pacote não encontrado: ' + pkgCodeOrId);

      var srv = findCatalogService(serviceNameOrCode, this.services);
      if (!srv) throw new Error('Serviço não encontrado: ' + serviceNameOrCode);
      var isDemo = window.AdminAuth && window.AdminAuth.isDemo;

      if (isDemo) {
        packageItemForPackage(this.packageItems, pkg.id, srv, this.services, pkg.code).forEach(item => { item.included = false; });
        // Preço do pacote nunca é alterado por desassociação de serviço
        this.saveToLocalStorage();
        this.notify();
        return;
      }

      var client = window.AdminAuth ? window.AdminAuth.getClient() : null;
      var session = window.AdminAuth ? window.AdminAuth.session : null;
      if (!client || !session || !session.user) {
        throw new Error('Sessão não autenticada no Supabase.');
      }

      var rawMatches = packageItemForPackage(currentPackageItemRows(this), pkg.id, srv, this.services, pkg.code);
      for (var rawMatch of rawMatches) {
        requireUuid(rawMatch.id, 'A associação do item ao pacote');
        var updateRes = await client.from('app_bdc2027_package_items').update({ included: false }).eq('id', rawMatch.id);
        if (updateRes && updateRes.error) throw new Error('Falha ao desassociar item do pacote: ' + updateRes.error.message);
      }

      // Preço do pacote nunca é alterado por desassociação de serviço
      await this.loadData();
    },

    togglePackageItem: async function (pkgCodeOrId, serviceNameOrCode, isIncluded) {
      return this.togglePackageService(pkgCodeOrId, serviceNameOrCode, isIncluded);
    },

    isServiceIncludedInPackage: function (pkgCode, srvIdentifier) {
      var pkg = this.packages.find(p => p.code === pkgCode || p.id === pkgCode);
      var srv = findCatalogService(srvIdentifier, this.services);
      if (!pkg || !srv) return false;
      return packageItemForPackage(this.packageItems, pkg.id, srv, this.services, pkg.code).some(item => Boolean(item.included));
    },

    togglePackageService: async function (pkgCode, srvNameOrCode, isIncluded) {
      var pkg = this.packages.find(p => p.code === pkgCode || p.id === pkgCode);
      if (!pkg) throw new Error('Pacote não encontrado: ' + pkgCode);

      var srv = findCatalogService(srvNameOrCode, this.services);
      if (!srv) throw new Error('Serviço não encontrado: ' + srvNameOrCode);
      var srvName = srv.name;

      var isDemo = window.AdminAuth && window.AdminAuth.isDemo;

      if (isDemo) {
        var existing = packageItemForPackage(this.packageItems, pkg.id, srv, this.services, pkg.code);
        if (existing.length) {
          existing.forEach(item => { item.included = Boolean(isIncluded); });
        } else if (isIncluded) {
          this.packageItems.push({
            id: 'it-' + Date.now(),
            package_code: pkg.code,
            package_id: pkg.id,
            service_code: srv.code,
            label: srvName,
            category: srv.category || 'experiencia',
            sort_order: srv.sort_order || 0,
            included: true
          });
        }
        this.saveToLocalStorage();
        this.notify();
        return;
      }

      var client = window.AdminAuth ? window.AdminAuth.getClient() : null;
      var session = window.AdminAuth ? window.AdminAuth.session : null;
      if (!client || !session || !session.user) {
        throw new Error('Sessão não autenticada no Supabase.');
      }

      var rawMatches = packageItemForPackage(currentPackageItemRows(this), pkg.id, srv, this.services, pkg.code);

      if (rawMatches.length) {
        for (var relation of rawMatches) {
          requireUuid(relation.id, 'A associação do item ao pacote');
          var updateRes = await client.from('app_bdc2027_package_items').update({ included: Boolean(isIncluded) }).eq('id', relation.id);
          if (updateRes && updateRes.error) throw new Error('Falha ao atualizar inclusão no Supabase: ' + updateRes.error.message);
        }
      } else if (isIncluded) {
        var insertRes = await client.from('app_bdc2027_package_items').insert({
          package_id: pkg.id,
          label: srvName,
          category: srv.category || 'experiencia',
          sort_order: srv.sort_order || 0,
          included: true
        });
        if (insertRes && insertRes.error) throw new Error('Falha ao vincular inclusão no Supabase: ' + insertRes.error.message);
      }

      await this.loadData();
    }
  };

  window.AdminStore = Store;
  Store.init();
})();
