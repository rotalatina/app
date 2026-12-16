/* ============================================================
   CAMADA DE CATÁLOGO — Bachatas do Caribe 2027
   ------------------------------------------------------------
   Estado: 'idle' | 'loading' | 'ready' | 'empty' | 'error'
   Origem: 'supabase' | 'indisponivel'

   Consome exclusivamente a view pública oficial
   public.app_bdc2027_vw_addons_public para os itens autorizados.
   window.BC_CATALOG é usado apenas como base editorial local;
   nunca como fonte de publicação, preço ou disponibilidade.
   ============================================================ */
(function () {
  'use strict';

  var Catalog = {
    estado: 'idle',
    dados: null,
    origem: 'supabase',
    erro: null
  };

  /* ==========================================================
     ADITAMENTO DA OS 84691 — guarda única da vitrine.
     Bloqueia apenas os quatro itens removidos por decisão expressa,
     por UUID, código ou alias, em seed, fallback, cache e sincronização.
     O item de R$ 70,00 tem UUID próprio e nunca é bloqueado.
     ========================================================== */
  var PROTECTED_WATER_ITEM_ID = '7dc645dc-7601-42ba-bb25-cdfa0486a4e2';
  var BLOCKED_IDS = {
    'dee452d2-703c-49de-abfc-9db63ca17c5a': true,
    'fa28ea58-f4ce-419f-a6bf-89f9945b807a': true,
    'ef0ff7df-4234-44ec-9406-fba331c7c76f': true,
    'd05ea996-bbff-4e9d-b303-6007d72fdaab': true,
    /* OS 84693 — quinto excluído decidido antes da OS 84691. */
    '870a21a8-7cf6-46ec-b9fa-27b6373abdb4': true
  };
  var BLOCKED_ALIASES = {
    novela: true,
    'novela-23': true,
    teste: true,
    testando: true,
    'aquaticas-duo': true,
    'atividades-aquaticas-em-dupla': true,
    'aquaticas-duo-water-bike-e-caiaque': true,
    'water-bike-e-caiaque': true
  };

  function normalizeGuardLabel(value) {
    return String(value == null ? '' : value)
      .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
      .toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
  }

  function isBlockedCatalogItem(item) {
    if (!item) return false;
    var id = String(item.id || item.publicacaoId || '').toLowerCase();
    if (id === PROTECTED_WATER_ITEM_ID) return false;
    if (id && BLOCKED_IDS[id]) return true;
    var candidates = [item.code, item.chave, item.key, item.name, item.label, item.rotulo];
    for (var i = 0; i < candidates.length; i += 1) {
      var normalized = normalizeGuardLabel(candidates[i]);
      if (normalized && BLOCKED_ALIASES[normalized]) return true;
    }
    return false;
  }

  var CatalogGuard = {
    isProtected: function (item) {
      return Boolean(item && String(item.id || item.publicacaoId || '').toLowerCase() === PROTECTED_WATER_ITEM_ID);
    },
    isBlocked: isBlockedCatalogItem,
    filter: function (items) {
      return Array.isArray(items) ? items.filter(function (item) { return !isBlockedCatalogItem(item); }) : [];
    }
  };
  window.BC_CATALOG_GUARD = CatalogGuard;

  // Seed editorial nunca publica os itens bloqueados, mesmo fora do catálogo remoto.
  if (window.BC_CATALOG && Array.isArray(window.BC_CATALOG.itens)) {
    window.BC_CATALOG.itens = CatalogGuard.filter(window.BC_CATALOG.itens);
  }

  /* ---------------------------------------------------------
     Normalização — adapta o retorno remoto mantendo o modelo
     esperado pelo render da Página 1.
     --------------------------------------------------------- */
  function imagemDoPacote(imageUrl, baseF) {
    var capaEstatica = baseF && baseF.imagem ? baseF.imagem : null;
    if (imageUrl === undefined || imageUrl === null) return capaEstatica;
    var valor = String(imageUrl).trim();
    // '' significa remoção explícita da foto; null/undefined volta à capa canônica.
    if (!valor) return '';
    // Caminhos legados /assets/... não existem no checkout: preserva a capa aprovada.
    if (/^\/assets\//i.test(valor)) return capaEstatica;
    return imageUrl;
  }

  function hidratarRemoto(events, pkgs, addons, sched, inns) {
    if (!pkgs || !pkgs.length) return null;
    addons = CatalogGuard.filter(addons);

    /* Base editorial (textos institucionais, mídias, manifesto, faq) */
    var base = window.BC_CATALOG ? JSON.parse(JSON.stringify(window.BC_CATALOG)) : {
      evento: {}, itens: [], formatos: [], jornada: [], servicos: [],
      galeria: [], depoimentos: [], faq: [], hero: {}, ilha: {}, convite: {}
    };

    /* 1. Evento */
    if (events && events[0]) {
      var ev = events[0];
      base.evento.nome = ev.name || base.evento.nome;
      base.evento.local = (ev.location_name ? ev.location_name + ', ' : '') + (ev.city ? ev.city + '/' + ev.state : '');
    }

    /* 2. Formatos comerciais oficiais do Supabase */
    base.formatos = pkgs.map(function (p) {
      var isMonte = p.code === 'monte';
      var precoRotulo = (p.pricing_mode === 'starting_at' || isMonte)
        ? 'A partir de R$ ' + Number(p.base_price).toLocaleString('pt-BR') + ' por pessoa'
        : 'R$ ' + Number(p.base_price).toLocaleString('pt-BR');

      /* Localiza o formato estático equivalente para manter títulos e textos editoriais aprovados */
      var baseF = null;
      for (var bf = 0; bf < (base.formatos || []).length; bf++) {
        if (base.formatos[bf].codigo === p.code) { baseF = base.formatos[bf]; break; }
      }

      return {
        codigo: p.code,
        nome: p.name || (baseF ? baseF.nome : ''),
        preco: Number(p.base_price),
        precoRotulo: precoRotulo,
        precoMinimo: isMonte || p.pricing_mode === 'starting_at',
        tagline: (baseF && baseF.tagline) ? baseF.tagline : (p.tagline || ''),
        badge: (baseF && baseF.badge) ? baseF.badge : (p.badge || null),
        destaque: p.code === 'experience',
        ordem: p.sort_order || 0,
        flexivel: isMonte,
        descricao: (baseF && baseF.descricao) ? baseF.descricao : (p.description || ''),
        imagem: imagemDoPacote(p.image_url, baseF),
        tituloInclusoes: baseF ? baseF.tituloInclusoes : 'Sua experiência inclui:',
        inclusoesFinais: null,
        tituloOpcionais: baseF ? baseF.tituloOpcionais : null,
        opcionaisFinais: null,
        inclusoes: (p.app_bdc2027_package_items || []).filter(function (it) {
          return it.included !== false && !CatalogGuard.isBlocked({ id: it.id, code: it.service_code, label: it.label });
        }).sort(function (a, b) {
          return (a.sort_order || 0) - (b.sort_order || 0);
        }).map(function (it) { return it.label; })
      };
    });

    /* Preço de entrada do evento */
    var monte = base.formatos.filter(function (f) { return f.codigo === 'monte'; })[0];
    if (monte) {
      base.evento.precoEntrada = monte.preco;
      base.evento.precoEntradaRotulo = 'A partir de R$ ' + Number(monte.preco).toLocaleString('pt-BR') + ' por pessoa';
      base.evento.precoEntradaRotuloCurto = 'Formatos a partir de R$ ' + Number(monte.preco).toLocaleString('pt-BR');
    }

    /* 3. Itens autorizados = view pública oficial (fonte única) */
    var addonMap = {};
    var addonByKey = {};
    var addonKeyByCode = {
      'transporte-rodoviario': 'onibus',
      onibus: 'onibus',
      'traslado-maritimo': 'flexboat',
      flexboat: 'flexboat',
      hospedagem: 'hospedagem',
      refeicoes: 'refeicoes',
      'passeio-escuna': 'escuna',
      escuna: 'escuna',
      'almoco-escuna': 'almocoEscuna',
      aquaticas: 'agua'
    };
    var addonKeyByName = {};

    function normalizarRotulo(rotulo) {
      return String(rotulo || '').replace(/\s*\(obrigatório\)/i, '').trim();
    }
    function slug(rotulo) {
      return normalizarRotulo(rotulo).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
    }
    function mapearChaveCanonica(rotulo) {
      var normalized = slug(rotulo);
      if (addonKeyByName[normalized]) return addonKeyByName[normalized];
      var s = normalized;
      if (/rodoviario|onibus/.test(s)) return 'onibus';
      if (/maritimo|flexboat|traslado/.test(s)) return 'flexboat';
      if (/hospedagem/.test(s)) return 'hospedagem';
      if (/refeicao|almoco-e-jantar/.test(s) && !/escuna/.test(s)) return 'refeicoes';
      if (/aula/.test(s)) return 'aulas';
      if (/festa|baile/.test(s)) return 'festas';
      if (/passeio-de-escuna/.test(s) && !/almoco-durante/.test(s)) return 'escuna';
      if (/almoco-durante/.test(s)) return 'almocoEscuna';
      if (/water-bike|caiaque|aquatica/.test(s)) return 'agua';
      return normalized;
    }
    function chaveAddon(addon) {
      return addonKeyByCode[addon.code] || addonKeyByName[slug(addon.name)] || mapearChaveCanonica(addon.name || addon.code);
    }

    (addons || []).forEach(function (addon) {
      addonMap[addon.code] = addon;
      var key = chaveAddon(addon);
      addonByKey[key] = addon;
      if (addon.code) addonKeyByCode[addon.code] = key;
      if (addon.name) addonKeyByName[slug(addon.name)] = key;
    });

    /* 4. package_items apenas complementam inclusão visual; nunca determinam publicação. */
    var inclusionByKey = {};
    pkgs.forEach(function (pkg) {
      (pkg.app_bdc2027_package_items || []).forEach(function (item) {
        if (item.included === false) return;
        if (CatalogGuard.isBlocked({ id: item.id, code: item.service_code, label: item.label })) return;
        var key = mapearChaveCanonica(item.label);
        if (!inclusionByKey[key]) inclusionByKey[key] = [];
        if (inclusionByKey[key].indexOf(pkg.code) === -1) inclusionByKey[key].push(pkg.code);
      });
    });

    var baseItemByKey = {};
    (base.itens || []).forEach(function (item) { baseItemByKey[item.chave] = item; });
    var customCounter = 100;
    var itensPublicados = (addons || []).map(function (addon) {
      var key = chaveAddon(addon);
      var baseItem = baseItemByKey[key] || {};
      var isIncluso = addon.sale_mode === 'incluso';
      /* Destino: preço guardado não vende item só de pacote.
         Opcional/comercializável só quando Adicionais está ligado
         (sale_mode avulso) e há preço positivo. */
      var hasPrice = !isIncluso && addon.price_pending !== true && addon.price !== null && addon.price !== undefined && Number.isFinite(Number(addon.price)) && Number(addon.price) > 0;
      var preco = hasPrice ? Number(addon.price) : null;
      var clone = Object.assign({}, baseItem, {
        chave: key,
        rotulo: addon.name || baseItem.rotulo || key,
        curto: baseItem.curto || addon.name || key,
        descricao: addon.description || baseItem.descricao || '',
        categoria: addon.category || baseItem.categoria || 'servico',
        ordem: (addon.sort_order !== null && addon.sort_order !== undefined) ? Number(addon.sort_order) : (baseItem.ordem || ++customCounter),
        incluso: (inclusionByKey[key] || []).slice(),
        opcional: hasPrice,
        avulso: preco,
        avulsoRotulo: preco !== null ? 'R$ ' + preco.toLocaleString('pt-BR') : null,
        icone: addon.image_url || baseItem.icone || null,
        imagem: addon.image_url || baseItem.imagem || null,
        sale_mode: addon.sale_mode || 'avulso',
        publicacaoId: addon.id || null,
        comercializavel: hasPrice
      });
      /* OS 84691 — sem exceções por código/categoria: publicação e
         comercialização vêm dos campos salvos no painel. */
      return clone;
    });
    itensPublicados.sort(function (left, right) { return Number(left.ordem || 0) - Number(right.ordem || 0); });
    base.itens = CatalogGuard.filter(itensPublicados);

    var rotuloPublicadoPorChave = {};
    itensPublicados.forEach(function (item) { rotuloPublicadoPorChave[item.chave] = item.rotulo; });
    base.formatos.forEach(function (format) {
      var pkg = pkgs.find(function (candidate) { return candidate.code === format.codigo; });
      var seen = {};
      format.inclusoes = (((pkg && pkg.app_bdc2027_package_items) || []))
        .filter(function (item) {
          return item.included !== false && !CatalogGuard.isBlocked({ id: item.id, code: item.service_code, label: item.label });
        })
        .sort(function (a, b) { return (a.sort_order || 0) - (b.sort_order || 0); })
        .map(function (item) {
          var key = mapearChaveCanonica(item.label);
          if (seen[key] || !rotuloPublicadoPorChave[key]) return null;
          seen[key] = true;
          return rotuloPublicadoPorChave[key];
        }).filter(Boolean);
    });

    /* 5. Serviços sincronizados com a view oficial */
    function precoServico(key) {
      var addon = addonByKey[key];
      if (!addon || addon.price_pending === true || addon.price === null || addon.price === undefined) return null;
      var valor = Number(addon.price);
      return Number.isFinite(valor) ? 'R$ ' + valor.toLocaleString('pt-BR') : null;
    }
    [['onibus', 0], ['flexboat', 1], ['refeicoes', 3], ['escuna', 6]].forEach(function (pair) {
      var preco = precoServico(pair[0]);
      if (preco && base.servicos[pair[1]]) base.servicos[pair[1]].preco = preco;
    });
    if (base.servicos[2]) {
      base.servicos[2].tarifaPendente = true;
      base.servicos[2].pousadasExemplo = (inns || []).every(function (inn) { return inn.is_placeholder; });
    }

    return base;
  }

  /* ---------------------------------------------------------
     Leitura remota direta no REST do Supabase
     --------------------------------------------------------- */
  function buscarRemoto() {
    var url = window.SUPABASE_URL;
    var key = window.SUPABASE_ANON_KEY;
    if (!url || !key) return Promise.resolve(null);

    var baseUrl = url.replace(/\/+$/, '') + '/rest/v1';
    var headers = {
      'apikey': key,
      'Authorization': 'Bearer ' + key,
      'Accept': 'application/json'
    };

    var controller = ('AbortController' in window) ? new AbortController() : null;
    var timer = controller ? setTimeout(function () { controller.abort(); }, 8000) : null;
    var opts = { method: 'GET', headers: headers };
    if (controller) opts.signal = controller.signal;

    function req(caminho) {
      return fetch(baseUrl + caminho, opts).then(function (r) {
        if (!r.ok) throw new Error('HTTP ' + r.status + ' em ' + caminho);
        return r.json();
      });
    }

    return Promise.all([
      req('/app_bdc2027_events?slug=eq.bachatas-do-caribe-2027'),
      req('/app_bdc2027_packages?select=*,app_bdc2027_package_items(*)&order=sort_order'),
      req('/app_bdc2027_vw_addons_public?select=*&order=sort_order.asc'),
      req('/app_bdc2027_schedule_items?is_public=eq.true'),
      req('/app_bdc2027_inns?select=id,is_placeholder')
    ]).then(function (res) {
      if (timer) clearTimeout(timer);
      var events = res[0];
      var pkgs = res[1];
      var addons = res[2];
      var sched = res[3];
      var inns = res[4];

      // View vazia é um estado válido (todos os itens com Site desligado):
      // os pacotes continuam públicos, sem fallback e sem itens ocultos.
      if (!pkgs || !pkgs.length || !Array.isArray(addons)) {
        Catalog.estado = 'empty';
        return null;
      }
      return hidratarRemoto(events, pkgs, addons, sched, inns);
    }).catch(function (e) {
      if (timer) clearTimeout(timer);
      throw e;
    });
  }

  /* ---------------------------------------------------------
     API pública
     --------------------------------------------------------- */
  Catalog.carregar = function () {
    Catalog.estado = 'loading';
    Catalog.erro = null;
    return buscarRemoto()
      .then(function (remoto) {
        if (!remoto) {
          Catalog.dados = null;
          Catalog.origem = 'indisponivel';
          Catalog.estado = 'empty';
          return null;
        }
        Catalog.dados = remoto;
        Catalog.origem = 'supabase';
        Catalog.estado = 'ready';
        return Catalog.dados;
      })
      .catch(function (e) {
        Catalog.erro = (e && e.message) ? e.message : 'Falha de conexão';
        Catalog.dados = null;
        Catalog.origem = 'indisponivel';
        Catalog.estado = 'error';
        return null;
      });
  };

  /* --- Acesso a dados: somente o retorno oficial já hidratado --- */
  function getDados() {
    return Catalog.dados || null;
  }

  Catalog.formato = function (codigo) {
    var d = getDados();
    if (!d || !d.formatos) return null;
    for (var i = 0; i < d.formatos.length; i++) {
      if (d.formatos[i].codigo === codigo) return d.formatos[i];
    }
    return null;
  };

  Catalog.item = function (chave) {
    var d = getDados();
    if (!d || !d.itens) return null;
    for (var i = 0; i < d.itens.length; i++) {
      if (d.itens[i].chave === chave && !CatalogGuard.isBlocked(d.itens[i])) return d.itens[i];
    }
    return null;
  };

  Catalog.incluso = function (chave, codigoFormato) {
    var item = Catalog.item(chave);
    if (!item || !item.incluso) return false;
    return item.incluso.indexOf(codigoFormato) > -1;
  };

  /* Matriz do comparativo — deriva dos dados reais */
  Catalog.matriz = function () {
    var d = getDados();
    if (!d || !d.itens || !d.formatos) return [];
    return CatalogGuard.filter(d.itens).map(function (item) {
      var linha = { item: item, colunas: {} };
      d.formatos.forEach(function (f) {
        if (f.codigo === 'monte') {
          if (item.incluso && item.incluso.indexOf('monte') > -1) {
            linha.colunas[f.codigo] = { estado: 'incluso', texto: 'Incluído' };
          } else if (item.avulso || item.opcional) {
            linha.colunas[f.codigo] = { estado: 'opcional', texto: 'Incluir' };
          } else {
            linha.colunas[f.codigo] = { estado: 'nao-informado', texto: '—' };
          }
        } else if (item.incluso && item.incluso.indexOf(f.codigo) > -1) {
          linha.colunas[f.codigo] = { estado: 'incluso', texto: 'Incluído' };
        } else {
          linha.colunas[f.codigo] = { estado: 'nao-incluso', texto: '—' };
        }
      });
      return linha;
    });
  };

  Catalog.preco = function (formato) {
    if (!formato) return '';
    if (formato.precoRotulo) return formato.precoRotulo;
    return 'R$ ' + Number(formato.preco || 0).toLocaleString('pt-BR');
  };

  Catalog.linkPagina2 = function (codigo) {
    if (!codigo) return 'index.html#formatos';
    if (codigo === 'experience' || codigo === 'confort') {
      return 'hospedagem.html?pacote=' + encodeURIComponent(codigo);
    }
    return 'adicionais.html?pacote=' + encodeURIComponent(codigo);
  };

  window.Catalog = Catalog;
})();
