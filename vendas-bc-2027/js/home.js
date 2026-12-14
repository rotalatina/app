/* ============================================================
   PÁGINA 1 — Bachatas do Caribe 2027
   ------------------------------------------------------------
   Render das 21 sessões e das interações.
   Ordem: B01 abertura · B02 contexto · B03 manifesto · B04 ilha ·
   B05 jornada · B06–B13 serviços · B14 galeria · B15 depoimentos ·
   B16 formatos · B17 comparativo · B18 como funciona ·
   B19 FAQ · B20 convite. B21 (rodapé) é o global do nav-global.js.
   ============================================================ */
window.Home = (function () {
  'use strict';

  var C = window.Catalog;

  /* ---------------------------------------------------------
     Utilidades
     --------------------------------------------------------- */
  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  var ROOM_SHARE_CODE_RE = /^BDC-\d{5}$/;
  function normalizeRoomShareCode(value) {
    return String(value == null ? '' : value).trim().toUpperCase();
  }
  /* Lê ?codigo= na URL e guarda no estado (provisório até validar). Um
     código novo substitui o anterior e invalida a validação dele. Com
     quarto próprio escolhido o código não se aplica e é limpo. Mesmo
     padrão de hospedagem.js / resumo.js. */
  function readRoomShareCodeParam(state) {
    var st = state || {};
    /* Com quarto próprio escolhido o código não se aplica: limpa um
       código guardado e nunca guarda o da URL (o backend recusa
       lodging + room_share_code juntos). */
    if (st.lodging && st.lodging.innId) {
      if (window.BC_SALE_STATE && typeof window.BC_SALE_STATE.saveState === 'function' &&
          (st.roomShareCode || st.roomShareValidated)) {
        window.BC_SALE_STATE.saveState({ roomShareCode: null, roomShareValidated: null });
        return window.BC_SALE_STATE.getState();
      }
      return st;
    }
    var code = null;
    try {
      var params = new URLSearchParams(window.location.search || '');
      code = params.get('codigo');
    } catch (e) { code = null; }
    if (!code) return st;
    var norm = normalizeRoomShareCode(code);
    if (!ROOM_SHARE_CODE_RE.test(norm)) return st;
    if (st.roomShareCode === norm) return st;
    if (window.BC_SALE_STATE && typeof window.BC_SALE_STATE.saveState === 'function') {
      window.BC_SALE_STATE.saveState({ roomShareCode: norm, roomShareValidated: null });
      return window.BC_SALE_STATE.getState();
    }
    return st;
  }

  /* Kinetic text: palavra por palavra, com a palavra-chave marcada. */
  function kinetic(texto, destaque) {
    return String(texto).split(' ').map(function (p) {
      var cls = (destaque && p.indexOf(destaque) > -1) ? 'kw kw--destaque' : 'kw';
      return '<span class="' + cls + '">' + esc(p) + '</span>';
    }).join(' ');
  }

  function cabecalho(eyebrow, titulo, lead, extra) {
    return '<header class="sec-head reveal' + (extra ? ' ' + extra : '') + '">' +
      '<span class="eyebrow">' + esc(eyebrow) + '</span>' +
      '<h2 class="sec-title">' + titulo + '</h2>' +
      (lead ? '<p class="sec-lead">' + lead + '</p>' : '') +
      '</header>';
  }

  function mid(caminho) { return window.mid(caminho); }

  /* ---------------------------------------------------------
     ADITAMENTO OS 84677 — ABERTURA CINEMATOGRÁFICA MOBILE
     Vídeo 9:16 como primeira sessão, somente em telas <= 768px.
     O arquivo original de 68,6 MB permanece intacto; a cópia
     compacta com faststart é carregada apenas quando necessário.
     --------------------------------------------------------- */
  var ABERTURA_MOBILE_QUERY = '(max-width: 768px)';
  var ABERTURA_MIDIA = {
    /* Max testou a versão leve em 14/12/2026 e mandou voltar ao
       vídeo original: qualidade manda. Poster primeiro e só no
       mobile continuam valendo. */
    video: 'mobile/video-abertura-mobile-compact.mp4',
    poster: 'mobile/poster-abertura-bachatas.jpg',
    cover: 'BC/fotos/2025/escuna/Bachatas do Caribe-742 (convert.io).jpg'
  };

  function isAberturaMobile() {
    try {
      return !!(window.matchMedia && window.matchMedia(ABERTURA_MOBILE_QUERY).matches);
    } catch (e) {
      return window.innerWidth <= 768;
    }
  }

  function svgAbertura(tipo) {
    var speaker = '<path d="M4 9v6h4l5 4V5L8 9H4z"/>';
    if (tipo === 'volDown') {
      return '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + speaker + '<path d="M17 9h4"/></svg>';
    }
    if (tipo === 'volUp') {
      return '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + speaker + '<path d="M17 9h4"/><path d="M19 7v4"/></svg>';
    }
    if (tipo === 'unmute') {
      return '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + speaker + '<path d="M16.5 9a4 4 0 0 1 0 6"/><path d="M19 6.5a7.5 7.5 0 0 1 0 11"/></svg>';
    }
    return '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + speaker + '<path d="M17 9l4 6"/><path d="M21 9l-4 6"/></svg>';
  }

  function b00AberturaVideo() {
    return '<section class="sec sec--abertura-video" id="abertura-video" aria-label="Abertura cinematográfica" data-abertura-video>' +
      '<video class="abertura-video-media" id="aberturaVideo" playsinline webkit-playsinline preload="none" poster="' + esc(mid(ABERTURA_MIDIA.poster)) + '" data-src="' + esc(mid(ABERTURA_MIDIA.video)) + '" aria-hidden="true" tabindex="-1"></video>' +
      '<div class="abertura-capa" data-abertura-capa aria-hidden="true" hidden><img class="abertura-capa-img" data-src="' + esc(mid(ABERTURA_MIDIA.cover)) + '" alt="" decoding="async"></div>' +
      '<div class="abertura-video-fade" aria-hidden="true"></div>' +
      '<div class="abertura-video-controles" role="group" aria-label="Controles da abertura">' +
        '<button type="button" class="abertura-ctrl" data-abertura-vol="down" aria-label="Diminuir volume">' + svgAbertura('volDown') + '</button>' +
        '<button type="button" class="abertura-ctrl" data-abertura-vol="up" aria-label="Aumentar volume">' + svgAbertura('volUp') + '</button>' +
        '<button type="button" class="abertura-ctrl" data-abertura-mute aria-label="Silenciar" aria-pressed="false">' + svgAbertura('mute') + '</button>' +
      '</div>' +
      '<button type="button" class="abertura-play" data-abertura-play aria-label="Reassistir abertura" hidden>' +
        '<svg viewBox="0 0 24 24" width="38" height="38" fill="currentColor" aria-hidden="true"><path d="M8 5v14l11-7z"/></svg>' +
      '</button>' +
      '</section>';
  }

  function capaCanonica(codigo) {
    var formatos = (window.BC_CATALOG && window.BC_CATALOG.formatos) || [];
    for (var i = 0; i < formatos.length; i++) {
      if (formatos[i].codigo === codigo) return formatos[i].imagem || '';
    }
    return '';
  }

  function icone(caminho, alt) {
    if (!caminho) return '';
    return '<img class="ico" src="' + esc(mid(caminho)) + '" alt="' + esc(alt || '') + '" loading="lazy" decoding="async">';
  }

  /* ---------------------------------------------------------
     B01 — ABERTURA CINEMATOGRÁFICA (a ilha primeiro)
     --------------------------------------------------------- */
    function b01(d) {
    var h = d.hero;
    /* Logo leve local (WebP 22 KB contra PNG de 94 KB); se faltar
       no servidor, onerror volta para o original em img-videos. */
    var logoSrc = './img/logo-bachatas-hero.webp';
    var logoFallback = mid('logos/logo bachatas do caribe (1).png');
    /* Desktop é foto de fundo, sem vídeo (Max, 14/12/2026): o <video>
       do hero baixava desktop/angra.mp4 (7,6 MB) em qualquer tela,
       mesmo com a abertura em vídeo sendo só do mobile. Fora do
       mobile nem o elemento nasce — nada de vídeo para baixar. */
    var heroMidia = isAberturaMobile()
      ? '<video class="hero-video" id="heroVideo" poster="' + esc(mid(h.poster)) + '" muted loop playsinline preload="metadata" aria-hidden="true">' +
        '<source src="' + esc(mid(h.video)) + '" type="video/mp4"></video>'
      : '<img class="hero-video hero-foto" src="' + esc(mid(h.poster)) + '" alt="" fetchpriority="high" decoding="async" aria-hidden="true">';
    return '<section class="sec sec--hero" id="abertura">' +
      '<div class="hero-media">' +
      heroMidia +
      '<div class="hero-veil"></div></div>' +
      '<div class="container hero-inner">' +
      '<div class="hero-logo-stage hero-choreo-lead">' +
        '<img src="' + esc(logoSrc) + '" onerror="this.onerror=null;this.src=\'' + esc(logoFallback) + '\'" alt="Bachatas do Caribe 2027" class="hero-logo-img" width="360" height="360" fetchpriority="high" decoding="async">' +
      '</div>' +
      '<p class="hero-eyebrow hero-choreo-support">Ilha Grande \u2022 Viv\u00eancia exclusiva</p>' +
      '<h1 class="hero-title hero-choreo-support">' +
      '<span class="hero-title-l1">Bachatas do Caribe</span>' +
      '<span class="hero-title-l2"><em>Uma aventura na Ilha Grande</em></span>' +
      '</h1>' +
      '<p class="hero-lead hero-choreo-support-delay">O Bachatas do Caribe reúne viagem, natureza, dança e diversão em uma experiência para viver e guardar na memória.</p>' +
      '<div class="hero-meta hero-choreo-support-delay">' +
      '<p class="hero-meta-date">14 a 16 de Maio de 2027</p>' +
      '<p class="hero-meta-place">Ara\u00e7atiba \u00b7 Ilha Grande \u00b7 Angra dos Reis/RJ</p>' +
      '</div>' +
      '<div class="hero-actions hero-choreo-actions">' +
      '<a class="btn btn-gold hero-cta" href="#formatos">Embarcar nessa aventura</a>' +
      '<div id="flow-audio-slot" class="flow-audio-slot"></div>' +
      '</div>' +
      '</div>' +
      '</section>';
  }

    var ETAPAS_COMO_FUNCIONA = [
    {
      n: '01',
      total: '08',
      id: 'IDFO0Wmc0Yc',
      titulo: 'Ônibus semi-leito',
      categoria: 'Transporte Rodoviário SP & RJ',
      resumo: 'Viagem noturna com ar-condicionado e poltronas reclináveis para descansar e chegar renovado na ilha.',
      pratica: [
        'Saída SP: quinta-feira (13/mai) às 23h30 (Guarulhos e Barra Funda), aprox. 7h com parada no Graal.',
        'Saída RJ: sexta-feira (14/mai) às 06h00 (atrás da Rodoviária Novo Rio), aprox. 3h de viagem.',
        'Destino direto ao píer de embarque marítimo em Angra dos Reis.'
      ],
      papel: 'Ponto de partida da viagem e primeiro momento de integração com a turma.'
    },
    {
      n: '02',
      total: '08',
      id: 'nbchHKv110c',
      titulo: 'Flexboat',
      categoria: 'Travessia Marítima Rápida',
      resumo: 'Travessia ágil e segura pelas águas abrigadas da baía com desembarque direto no píer de Araçatiba.',
      pratica: [
        'Embarque em Angra dos Reis na manhã de sexta-feira (até 10h30).',
        'Aprox. 25 minutos de travessia rápida até a Enseada de Araçatiba.',
        'Desembarque no píer próximo às pousadas parceiras; voucher e documento em mãos.'
      ],
      papel: 'A transição da estrada para o clima acolhedor e a natureza exuberante de Ilha Grande.'
    },
    {
      n: '03',
      total: '08',
      id: 'Ml5tZqA86dM',
      titulo: 'Hospedagem',
      categoria: 'Pousadas Selecionadas na Ilha',
      resumo: 'Pousadas parceiras em Araçatiba com conforto, descanso e café da manhã diário incluso.',
      pratica: [
        'Duas categorias de acomodação: Pousada Partner e Pousada Plus.',
        'Quartos duplos, triplos ou quádruplos conforme formato escolhido.',
        'Localização a poucos passos da praia e dos pontos de encontro do evento.'
      ],
      papel: 'Seu refúgio de descanso e recarga entre as oficinas, passeios e bailes noturnos.'
    },
    {
      n: '04',
      total: '08',
      id: 'zcRlhq2YRxk',
      titulo: 'Almoço e Refeições',
      categoria: 'Gastronomia na Ilha',
      resumo: 'Refeições pensadas para o ritmo do evento, garantindo comodidade sem preocupação com alimentação.',
      pratica: [
        'Café da manhã servido diariamente na própria pousada.',
        'Almoço e jantar contemplados no pacote em restaurantes locais parceiros.',
        'Cardápio prático e saboroso com opções variadas para recarregar as energias.'
      ],
      papel: 'Praticidade total para aproveitar a programação sem filas nem perda de tempo.'
    },
    {
      n: '05',
      total: '08',
      id: 'VNpi7X0qax0',
      titulo: 'Aulas de Bachata',
      categoria: 'Workshops com Professores',
      resumo: 'Aulas práticas do nível iniciante ao avançado, conduzidas por professores convidados em cenários naturais.',
      pratica: [
        'Não precisa levar par e não precisa ter dançado antes.',
        'Oficinas divididas por nível (Iniciante, Intermediário e Avançado).',
        'Metodologia acolhedora com foco em musicalidade, condução e diversão.'
      ],
      papel: 'Evolução na dança, desbloqueio de passos e conexão com todos os participantes.'
    },
    {
      n: '06',
      total: '08',
      id: 'oL-1VMMyVNk',
      titulo: 'Festas e Bailes',
      categoria: 'Noites Dançantes à Beira-Mar',
      resumo: 'Duas grandes noites de baile com DJs dedicados, ritmos caribenhos e pista exclusiva pé na areia.',
      pratica: [
        'Bailes noturnos na sexta-feira e no sábado até a madrugada.',
        'Seleção musical de bachata tradicional, sensual e moderna, além de salsa e ritmos latinos.',
        'Ambiente exclusivo, seguro e intimista para os membros do evento.'
      ],
      papel: 'O ponto alto de celebração onde a música, a dança e a energia da ilha se encontram.'
    },
    {
      n: '07',
      total: '08',
      id: 'jTvW1UBVadM',
      titulo: 'Water Bike & Lazer Náutico',
      categoria: 'Aventura nas Águas Claras',
      resumo: 'Passeio em bicicleta aquática nas águas calmas e cristalinas da enseada de Araçatiba.',
      pratica: [
        'Equipamento estável e fácil de pedalar, sem necessidade de experiência prévia.',
        'Navegação panorâmica pela enseada em contato direto com a vida marinha.',
        'Atividade de lazer ao ar livre disponível durante os horários livres na ilha.'
      ],
      papel: 'Sensação única de liberdade e conexão com o mar transparente de Ilha Grande.'
    },
    {
      n: '08',
      total: '08',
      id: 'SbyVEbKsn74',
      titulo: 'Passeio de Escuna',
      categoria: 'Navegação pelas Enseadas',
      resumo: 'Domingo de navegação exclusiva pelas praias paradisíacas de Ilha Grande com paradas para banho e caipirinha.',
      pratica: [
        'Passeio marítimo no domingo percorrendo praias e enseadas deslumbrantes.',
        'Paradas estratégicas para nadar nas águas transparentes.',
        'Caipirinha inclusa a bordo durante o percurso marítimo.'
      ],
      papel: 'O encerramento memorável da viagem para celebrar as novas amizades e a magia da ilha.'
    }
  ];

  function bComoFunciona(d) {
    /* Título com animação letra por letra (em uma única linha) */
    var tituloTexto = 'Como funciona o evento';
    var tituloAnimado = tituloTexto.split('').map(function (char, idx) {
      if (char === ' ') {
        return '<span class="trilha-title-space">&nbsp;</span>';
      }
      return '<span class="trilha-title-letter" style="--i:' + idx + '">' + esc(char) + '</span>';
    }).join('');

    var rowsHtml = ETAPAS_COMO_FUNCIONA.map(function (etapa, idx) {
      var thumbUrl = 'https://i.ytimg.com/vi/' + etapa.id + '/maxresdefault.jpg';
      var thumbFallback = 'https://i.ytimg.com/vi/' + etapa.id + '/hqdefault.jpg';

      var itensPraticos = etapa.pratica.map(function (p) {
        return '<li><span class="trilha-check" aria-hidden="true">✔</span><span>' + esc(p) + '</span></li>';
      }).join('');

      /* Card de Vídeo (Desktop e Mobile) */
      var videoCardHtml = '<article class="video-cover-card" data-video-id="' + etapa.id + '" data-video-title="' + esc(etapa.titulo) + '" tabindex="0" role="region" aria-label="Etapa ' + etapa.n + ': ' + esc(etapa.titulo) + '">' +
        '<div class="cover-media-wrap" role="button" tabindex="0" aria-label="Assistir: ' + esc(etapa.titulo) + '">' +
          '<div class="trilha-thumb-bg" style="background-image: url(\'' + thumbUrl + '\');" aria-hidden="true"></div>' +
          '<img src="' + thumbUrl + '" alt="Vídeo: ' + esc(etapa.titulo) + '" class="cover-thumb" loading="lazy" decoding="async" onload="if(this.naturalWidth<=120&&this.src.indexOf(\'maxresdefault\')>-1){this.src=this.src.replace(\'maxresdefault\',\'hqdefault\');if(this.previousElementSibling)this.previousElementSibling.style.backgroundImage=\'url(\'+this.src+\')\'}" onerror="this.onerror=null;this.src=\'' + thumbFallback + '\';if(this.previousElementSibling)this.previousElementSibling.style.backgroundImage=\'url(' + thumbFallback + ')\';">' +
          '<div class="cover-glass-overlay"></div>' +
          '<div class="play-action-circle"><span class="play-triangle">▶</span></div>' +
        '</div>' +
        '<!-- Base do Card: Nome no Desktop; Resumo com Sanfona no Mobile -->' +
        '<div class="cover-card-info">' +
          '<span class="cover-meta-badge">ETAPA ' + etapa.n + ' / ' + etapa.total + '</span>' +
          '<h4 class="cover-author">' + esc(etapa.titulo) + '</h4>' +
          '<!-- Conteúdo informativo mobile: Resumo inicial e Sanfona expansível -->' +
          '<div class="cover-card-mobile-body">' +
            '<p class="cover-mobile-desc">' + esc(etapa.resumo) + '</p>' +
            '<button type="button" class="cover-accordion-btn" aria-expanded="false" aria-controls="accordion-content-' + etapa.n + '">' +
              '<span class="accordion-btn-txt">Ver detalhes</span>' +
              '<svg class="accordion-btn-icon" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
                '<polyline points="6 9 12 15 18 9"></polyline>' +
              '</svg>' +
            '</button>' +
            '<div class="cover-accordion-content" id="accordion-content-' + etapa.n + '">' +
              '<div class="cover-accordion-inner">' +
                '<div class="cover-mobile-pratica">' +
                  '<h5 class="cover-mobile-pratica-title">Detalhes práticos confirmados:</h5>' +
                  '<ul class="cover-mobile-pratica-list">' + itensPraticos + '</ul>' +
                '</div>' +
                (etapa.papel ? '<div class="cover-mobile-papel">' +
                  '<span class="cover-mobile-papel-label">O papel desta etapa:</span>' +
                  '<span class="cover-mobile-papel-txt">' + esc(etapa.papel) + '</span>' +
                '</div>' : '') +
              '</div>' +
            '</div>' +
          '</div>' +
        '</div>' +
      '</article>';

      /* Bloco de Resumo Separado (Desktop - Coluna Direita) */
      var summaryCardHtml = '<div class="trilha-summary-card">' +
        '<div class="trilha-summary-inner">' +
          '<div class="trilha-step-pill">' +
            '<span class="trilha-step-num">ETAPA ' + etapa.n + ' / ' + etapa.total + '</span>' +
            '<span class="trilha-step-cat">' + esc(etapa.categoria) + '</span>' +
          '</div>' +
          '<h3 class="trilha-step-title">' + esc(etapa.titulo) + '</h3>' +
          '<p class="trilha-step-desc">' + esc(etapa.resumo) + '</p>' +
          '<div class="trilha-pratica-box">' +
            '<h4 class="trilha-pratica-title">Detalhes práticos confirmados:</h4>' +
            '<ul class="trilha-pratica-list">' + itensPraticos + '</ul>' +
          '</div>' +
          (etapa.papel ? '<div class="trilha-papel-box">' +
            '<span class="trilha-papel-label">O papel desta etapa:</span>' +
            '<span class="trilha-papel-txt">' + esc(etapa.papel) + '</span>' +
          '</div>' : '') +
        '</div>' +
      '</div>';

      /* Composição Fixa: Coluna Esquerda = Vídeo | Faixa Central = Linha do Tempo | Coluna Direita = Resumo */
      return '<div class="trilha-step-row reveal" data-step="' + etapa.n + '" id="etapa-' + etapa.n + '">' +
        '<div class="trilha-col-side trilha-col-video">' + videoCardHtml + '</div>' +
        '<div class="trilha-col-center-buffer" aria-hidden="true"></div>' +
        '<div class="trilha-col-side trilha-col-summary">' + summaryCardHtml + '</div>' +
      '</div>';
    }).join('');

    return '<section class="sec sec--como-funciona" id="como-funciona">' +
      '<div class="container">' +
        '<!-- Cabeçalho Centralizado alinhado ao eixo central da linha do tempo -->' +
        '<header class="sec-head sec-head--trilha reveal">' +
          '<span class="eyebrow trilha-eyebrow">Roteiro passo a passo</span>' +
          '<h2 class="sec-title trilha-animated-title">' + tituloAnimado + '</h2>' +
          '<p class="sec-lead trilha-lead">Oito etapas, do embarque à escuna. Toque num vídeo para assistir.</p>' +
        '</header>' +
        '<!-- Header e Barra de Progresso Exclusivos do Mobile (Ocultos no Desktop) -->' +
        '<div class="trilha-mobile-header" aria-hidden="true">' +
          '<div class="trilha-mobile-step-box">' +
            '<span class="trilha-mobile-badge" id="trilhaMobileBadge">ETAPA 01 / 08</span>' +
            '<span class="trilha-mobile-name" id="trilhaMobileName">Ônibus semi-leito</span>' +
          '</div>' +
          '<div class="trilha-progress-bar"><div class="trilha-progress-fill" id="trilhaProgressFill" style="width: 12.5%;"></div></div>' +
        '</div>' +
        '<!-- Container da Trilha (Desktop e Mobile) -->' +
        '<div class="trilha-container" id="trilhaContainer">' +
          '<!-- Indicador visual sutil de continuidade do carrossel (Exclusivo Mobile) -->' +
          '<div class="trilha-mobile-swipe-cue" id="trilhaSwipeCue" aria-hidden="true">' +
            '<span class="swipe-cue-txt">Deslize para ver mais</span>' +
            '<svg class="swipe-cue-arrow" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">' +
              '<path d="M5 12h14M12 5l7 7-7 7"/>' +
            '</svg>' +
          '</div>' +
          '<!-- Linha central elegante da jornada (Desktop) -->' +
          '<div class="trilha-spine" aria-hidden="true">' +
            '<svg class="trilha-nautical-svg" viewBox="0 0 80 1200" preserveAspectRatio="none" aria-hidden="true">' +
              '<defs><linearGradient id="nauticalRouteGrad" x1="0" y1="0" x2="0" y2="1">' +
                '<stop offset="0%" stop-color="#F4C400" stop-opacity="0.85"/>' +
                '<stop offset="50%" stop-color="#3FB8B0" stop-opacity="0.7"/>' +
                '<stop offset="100%" stop-color="#D4AF37" stop-opacity="0.85"/>' +
              '</linearGradient></defs>' +
              '<path d="M40,18 C52,180 28,360 40,540 C52,720 28,900 40,1182" fill="none" stroke="url(#nauticalRouteGrad)" stroke-width="2.5" stroke-dasharray="6 8" stroke-linecap="round"/>' +
            '</svg>' +
            '<div class="trilha-spine-track"></div>' +
            '<div class="trilha-spine-fill" id="trilhaSpineFill"></div>' +
            '<div class="trilha-spine-beacon" id="trilhaBeacon">' +

              '<div class="beacon-dot">' +
                '<svg viewBox="0 0 24 24" class="beacon-arrow" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round">' +
                  '<path d="M6 9l6 6 6-6"/>' +
                '</svg>' +
              '</div>' +
            '</div>' +
          '</div>' +
          '<!-- Pista / Grid de Etapas -->' +
          '<div class="trilha-track" id="trilhaTrack">' + rowsHtml + '</div>' +
        '</div>' +
      '</div>' +
      '</section>';
  }

  /* ---------------------------------------------------------
     MOSAICO FOTOGRÁFICO EDITORIAL (Mais de 21 fotos 2025/2026)
     Substitui o antigo B10 conforme diretriz
     --------------------------------------------------------- */
  var FOTOS_MOSAICO = [
    'BC/fotos/2025/escuna/Bachatas do Caribe-618 (convert.io).jpg',
    'BC/fotos/2025/escuna/Bachatas do Caribe-655 (convert.io).jpg',
    'BC/fotos/2025/escuna/Bachatas do Caribe-695 (convert.io).jpg',
    'BC/fotos/2025/escuna/Bachatas do Caribe-747 (convert.io).jpg',
    'BC/fotos/2025/escuna/Bachatas do Caribe-788 (convert.io).jpg',
    'BC/fotos/2025/escuna/Bachatas do Caribe-826 (convert.io).jpg',
    'BC/fotos/2025/sabado/Bachatas do Caribe-347 (convert.io).jpg',
    'BC/fotos/2025/sabado/Bachatas do Caribe-495 (convert.io).jpg',
    'BC/fotos/2025/sabado/Bachatas do Caribe-580 (convert.io).jpg',
    'BC/fotos/2025/sexta/Bachatas do Caribe-117 (convert.io).jpg',
    /* Foto 11 da Ala Esquerda: retangular comprida preenchendo o espaço vazio na linha 5 */
    'BC/fotos/2025/sabado/Bachatas do Caribe-383 (convert.io).jpg',
    /* Fotos da Coluna Central Topo */
    'BC/fotos/2025/sexta/Bachatas do Caribe-276 (convert.io).jpg',
    'BC/fotos/2025/sexta/Bachatas do Caribe-326 (convert.io).jpg',
    /* Fotos da Coluna Central Base */
    'BC/fotos/2026/domingo/20260517_100617.jpg',
    'BC/fotos/2026/domingo/20260517_103004.jpg',
    /* Fotos da Ala Direita */
    'BC/fotos/2026/domingo/20260517_140242.jpg',
    'BC/fotos/2026/sabado/20260516_105742.jpg',
    'BC/fotos/2026/sabado/20260516_113219.jpg',
    'BC/fotos/2026/sabado/20260516_123919.jpg',
    /* Foto quadrada preenchendo o espaço vazio na linha 2, coluna 3 do desktop */
    'BC/fotos/2025/sabado/Bachatas do Caribe-506 (convert.io).jpg',
    'BC/fotos/2026/sexta/20260515_140652.jpg',
    'BC/fotos/2026/sexta/20260515_153052.jpg',
    'BC/fotos/2026/sexta/20260515_154526.jpg',
    'BC/fotos/2026/sexta/20260515_162449.jpg',
    'BC/fotos/2026/sexta/20260515_163952.jpg',
    'BC/fotos/2026/sexta/20260515_214038.jpg',
    /* Foto 12 da Ala Direita: quadrada preenchendo o espaço na linha 5 */
    'BC/fotos/2025/escuna/Bachatas do Caribe-620 (convert.io).jpg'
  ];

  /* Mapas de Miniaturas Otimizadas para Mobile e Desktop (Redução de até 95% no payload) */
  var MAP_THUMBS_MOBILE = {
    "BC/fotos/2025/sexta/Bachatas do Caribe-117 (convert.io).jpg": "mobile/mosaico/thumb-d0423470dc.jpg",
    "BC/fotos/2025/sabado/Bachatas do Caribe-442 (convert.io).jpg": "mobile/mosaico/thumb-74d6f3a5e9.jpg",
    "BC/fotos/2025/sexta/Bachatas do Caribe-276 (convert.io).jpg": "mobile/mosaico/thumb-d8efaacba0.jpg",
    "BC/fotos/2025/sexta/Bachatas do Caribe-114 (convert.io).jpg": "mobile/mosaico/thumb-4538741a50.jpg",
    "BC/fotos/2026/domingo/20260517_140242.jpg": "mobile/mosaico/thumb-5abac30eab.jpg",
    "desktop/praia do aventureiro ilha grande.jpg": "mobile/mosaico/thumb-80c5a92ba8.jpg",
    "BC/fotos/2025/sabado/Bachatas do Caribe-506 (convert.io).jpg": "mobile/mosaico/thumb-cccc45ee1a.jpg",
    "BC/fotos/2025/sabado/Bachatas do Caribe-490 (convert.io).jpg": "mobile/mosaico/thumb-f5e54e57a8.jpg",
    "BC/fotos/2026/sexta/20260515_162449.jpg": "mobile/mosaico/thumb-ddd4f65316.jpg",
    "BC/fotos/2026/sexta/20260515_140503.jpg": "mobile/mosaico/thumb-c85ad6a6c1.jpg",
    "BC/fotos/2025/sabado/Bachatas do Caribe-383 (convert.io).jpg": "mobile/mosaico/thumb-0ef17f3cd4.jpg",
    "BC/fotos/2026/sexta/20260515_214038.jpg": "mobile/mosaico/thumb-e76d072f39.jpg",
    "BC/fotos/2025/sexta/Bachatas do Caribe-178 (convert.io).jpg": "mobile/mosaico/thumb-e8aa28d94f.jpg",
    "desktop/ilha-grande-4.jpg": "mobile/mosaico/thumb-73625237a1.jpg",
    "desktop/pexels-9267240.jpg": "mobile/mosaico/thumb-5f5ece924e.jpg",
    "BC/fotos/2026/domingo/20260517_103004.jpg": "mobile/mosaico/thumb-e51adb22ea.jpg",
    "desktop/lagoon.jpg": "mobile/mosaico/thumb-ff941a97cc.jpg",
    "BC/fotos/2025/sabado/Bachatas do Caribe-495 (convert.io).jpg": "mobile/mosaico/thumb-bf93bfdc0e.jpg",
    "BC/fotos/2026/domingo/20260517_100807.jpg": "mobile/mosaico/thumb-7953aabf7b.jpg",
    "desktop/praia pequena.jpg": "mobile/mosaico/thumb-b8852dd974.jpg",
    "BC/fotos/2025/sabado/Bachatas do Caribe-385 (convert.io).jpg": "mobile/mosaico/thumb-05b090cf66.jpg",
    "BC/fotos/2026/sabado/20260516_123919.jpg": "mobile/mosaico/thumb-a6bc37f90c.jpg",
    "BC/fotos/2026/sabado/20260516_105211.jpg": "mobile/mosaico/thumb-756e185ab3.jpg",
    "BC/fotos/2026/sabado/20260516_113219.jpg": "mobile/mosaico/thumb-a53a3d31f8.jpg",
    "BC/fotos/2026/sexta/20260515_140652.jpg": "mobile/mosaico/thumb-fdd4c94cef.jpg",
    "BC/fotos/2025/escuna/Bachatas do Caribe-788 (convert.io).jpg": "mobile/mosaico/thumb-0b75d90f58.jpg",
    "BC/fotos/2026/sexta/20260515_154526.jpg": "mobile/mosaico/thumb-fe31a244f7.jpg",
    "BC/fotos/2026/sexta/20260515_163952.jpg": "mobile/mosaico/thumb-c15786010d.jpg",
    "BC/fotos/2025/escuna/Bachatas do Caribe-620 (convert.io).jpg": "mobile/mosaico/thumb-f06eba0ade.jpg",
    "BC/fotos/2025/escuna/Bachatas do Caribe-618 (convert.io).jpg": "mobile/mosaico/thumb-b649b0c8d0.jpg",
    "BC/fotos/2026/sabado/20260516_105742.jpg": "mobile/mosaico/thumb-760d90a477.jpg",
    "BC/fotos/2025/escuna/Bachatas do Caribe-655 (convert.io).jpg": "mobile/mosaico/thumb-adbfb62e2f.jpg",
    "BC/fotos/2025/escuna/Bachatas do Caribe-747 (convert.io).jpg": "mobile/mosaico/thumb-21b3c91f47.jpg",
    "BC/fotos/2025/escuna/Bachatas do Caribe-695 (convert.io).jpg": "mobile/mosaico/thumb-430b6cf72b.jpg",
    "BC/fotos/2025/sexta/Bachatas do Caribe-326 (convert.io).jpg": "mobile/mosaico/thumb-f4562c1e83.jpg",
    "BC/fotos/2026/sabado/20260516_105001.jpg": "mobile/mosaico/thumb-d93bca153a.jpg",
    "BC/fotos/2025/sabado/Bachatas do Caribe-580 (convert.io).jpg": "mobile/mosaico/thumb-fd1d4b0410.jpg",
    "desktop/aventureiro-ilha-grande.jpg": "mobile/mosaico/thumb-bd0e8a3538.jpg",
    "BC/fotos/2025/escuna/Bachatas do Caribe-826 (convert.io).jpg": "mobile/mosaico/thumb-e3d7ea2982.jpg",
    "BC/fotos/2025/escuna/Bachatas do Caribe-629 (convert.io).jpg": "mobile/mosaico/thumb-71fcdd009e.jpg",
    "BC/fotos/2026/domingo/20260517_100617.jpg": "mobile/mosaico/thumb-9ce8896d87.jpg",
    "BC/fotos/2025/escuna/Bachatas do Caribe-623 (convert.io).jpg": "mobile/mosaico/thumb-00daa2156c.jpg",
    "BC/fotos/2025/sabado/Bachatas do Caribe-347 (convert.io).jpg": "mobile/mosaico/thumb-44b89f608a.jpg",
    "BC/fotos/2026/sexta/20260515_153052.jpg": "mobile/mosaico/thumb-8556e87727.jpg",
    "desktop/vila do abraão.jpg": "mobile/mosaico/thumb-563ea9e4db.jpg"
  };

  var MAP_THUMBS_DESKTOP = {
    "BC/fotos/2025/sexta/Bachatas do Caribe-117 (convert.io).jpg": "desktop/mosaico/desk-d0423470dc.jpg",
    "BC/fotos/2025/sabado/Bachatas do Caribe-442 (convert.io).jpg": "desktop/mosaico/desk-74d6f3a5e9.jpg",
    "BC/fotos/2025/sexta/Bachatas do Caribe-276 (convert.io).jpg": "desktop/mosaico/desk-d8efaacba0.jpg",
    "BC/fotos/2025/sexta/Bachatas do Caribe-114 (convert.io).jpg": "desktop/mosaico/desk-4538741a50.jpg",
    "BC/fotos/2026/domingo/20260517_140242.jpg": "desktop/mosaico/desk-5abac30eab.jpg",
    "desktop/praia do aventureiro ilha grande.jpg": "desktop/mosaico/desk-80c5a92ba8.jpg",
    "BC/fotos/2025/sabado/Bachatas do Caribe-506 (convert.io).jpg": "desktop/mosaico/desk-cccc45ee1a.jpg",
    "BC/fotos/2025/sabado/Bachatas do Caribe-490 (convert.io).jpg": "desktop/mosaico/desk-f5e54e57a8.jpg",
    "BC/fotos/2026/sexta/20260515_162449.jpg": "desktop/mosaico/desk-ddd4f65316.jpg",
    "BC/fotos/2026/sexta/20260515_140503.jpg": "desktop/mosaico/desk-c85ad6a6c1.jpg",
    "BC/fotos/2025/sabado/Bachatas do Caribe-383 (convert.io).jpg": "desktop/mosaico/desk-0ef17f3cd4.jpg",
    "BC/fotos/2026/sexta/20260515_214038.jpg": "desktop/mosaico/desk-e76d072f39.jpg",
    "BC/fotos/2025/sexta/Bachatas do Caribe-178 (convert.io).jpg": "desktop/mosaico/desk-e8aa28d94f.jpg",
    "desktop/ilha-grande-4.jpg": "desktop/mosaico/desk-73625237a1.jpg",
    "desktop/pexels-9267240.jpg": "desktop/mosaico/desk-5f5ece924e.jpg",
    "BC/fotos/2026/domingo/20260517_103004.jpg": "desktop/mosaico/desk-e51adb22ea.jpg",
    "desktop/lagoon.jpg": "desktop/mosaico/desk-ff941a97cc.jpg",
    "BC/fotos/2025/sabado/Bachatas do Caribe-495 (convert.io).jpg": "desktop/mosaico/desk-bf93bfdc0e.jpg",
    "BC/fotos/2026/domingo/20260517_100807.jpg": "desktop/mosaico/desk-7953aabf7b.jpg",
    "desktop/praia pequena.jpg": "desktop/mosaico/desk-b8852dd974.jpg",
    "BC/fotos/2025/sabado/Bachatas do Caribe-385 (convert.io).jpg": "desktop/mosaico/desk-05b090cf66.jpg",
    "BC/fotos/2026/sabado/20260516_123919.jpg": "desktop/mosaico/desk-a6bc37f90c.jpg",
    "BC/fotos/2026/sabado/20260516_105211.jpg": "desktop/mosaico/desk-756e185ab3.jpg",
    "BC/fotos/2026/sabado/20260516_113219.jpg": "desktop/mosaico/desk-a53a3d31f8.jpg",
    "BC/fotos/2026/sexta/20260515_140652.jpg": "desktop/mosaico/desk-fdd4c94cef.jpg",
    "BC/fotos/2025/escuna/Bachatas do Caribe-788 (convert.io).jpg": "desktop/mosaico/desk-0b75d90f58.jpg",
    "BC/fotos/2026/sexta/20260515_154526.jpg": "desktop/mosaico/desk-fe31a244f7.jpg",
    "BC/fotos/2026/sexta/20260515_163952.jpg": "desktop/mosaico/desk-c15786010d.jpg",
    "BC/fotos/2025/escuna/Bachatas do Caribe-620 (convert.io).jpg": "desktop/mosaico/desk-f06eba0ade.jpg",
    "BC/fotos/2025/escuna/Bachatas do Caribe-618 (convert.io).jpg": "desktop/mosaico/desk-b649b0c8d0.jpg",
    "BC/fotos/2026/sabado/20260516_105742.jpg": "desktop/mosaico/desk-760d90a477.jpg",
    "BC/fotos/2025/escuna/Bachatas do Caribe-655 (convert.io).jpg": "desktop/mosaico/desk-adbfb62e2f.jpg",
    "BC/fotos/2025/escuna/Bachatas do Caribe-747 (convert.io).jpg": "desktop/mosaico/desk-21b3c91f47.jpg",
    "BC/fotos/2025/escuna/Bachatas do Caribe-695 (convert.io).jpg": "desktop/mosaico/desk-430b6cf72b.jpg",
    "BC/fotos/2025/sexta/Bachatas do Caribe-326 (convert.io).jpg": "desktop/mosaico/desk-f4562c1e83.jpg",
    "BC/fotos/2026/sabado/20260516_105001.jpg": "desktop/mosaico/desk-d93bca153a.jpg",
    "BC/fotos/2025/sabado/Bachatas do Caribe-580 (convert.io).jpg": "desktop/mosaico/desk-fd1d4b0410.jpg",
    "desktop/aventureiro-ilha-grande.jpg": "desktop/mosaico/desk-bd0e8a3538.jpg",
    "BC/fotos/2025/escuna/Bachatas do Caribe-826 (convert.io).jpg": "desktop/mosaico/desk-e3d7ea2982.jpg",
    "BC/fotos/2025/escuna/Bachatas do Caribe-629 (convert.io).jpg": "desktop/mosaico/desk-71fcdd009e.jpg",
    "BC/fotos/2026/domingo/20260517_100617.jpg": "desktop/mosaico/desk-9ce8896d87.jpg",
    "BC/fotos/2025/escuna/Bachatas do Caribe-623 (convert.io).jpg": "desktop/mosaico/desk-00daa2156c.jpg",
    "BC/fotos/2025/sabado/Bachatas do Caribe-347 (convert.io).jpg": "desktop/mosaico/desk-44b89f608a.jpg",
    "BC/fotos/2026/sexta/20260515_153052.jpg": "desktop/mosaico/desk-8556e87727.jpg",
    "desktop/vila do abraão.jpg": "desktop/mosaico/desk-563ea9e4db.jpg"
  };

  /* Compatibilidade retroativa */
  var MAP_THUMBS = MAP_THUMBS_MOBILE;

  /* Constelação Orgânica 360° de Satélites ao Redor da Esfera (Exclusivo Mobile) */
  var FOTOS_MOSAICO_SATELLITES = [
    { path: 'desktop/praia pequena.jpg', cls: 'mosaico-satellite--top-crown' },
    { path: 'BC/fotos/2025/escuna/Bachatas do Caribe-623 (convert.io).jpg', cls: 'mosaico-satellite--top-left-crown' },
    { path: 'BC/fotos/2026/sexta/20260515_140503.jpg', cls: 'mosaico-satellite--top-right-crown' },
    { path: 'BC/fotos/2025/sabado/Bachatas do Caribe-490 (convert.io).jpg', cls: 'mosaico-satellite--tr-high' },
    { path: 'BC/fotos/2025/sexta/Bachatas do Caribe-114 (convert.io).jpg', cls: 'mosaico-satellite--tr-badge' },
    { path: 'desktop/ilha-grande-4.jpg', cls: 'mosaico-satellite--right-pill' },
    { path: 'BC/fotos/2026/sabado/20260516_105211.jpg', cls: 'mosaico-satellite--br-high' },
    { path: 'BC/fotos/2026/sabado/20260516_105742.jpg', cls: 'mosaico-satellite--br-mid' },
    { path: 'BC/fotos/2026/sexta/20260515_214038.jpg', cls: 'mosaico-satellite--br-low' },
    { path: 'desktop/vila do abraão.jpg', cls: 'mosaico-satellite--bottom-crown' },
    { path: 'BC/fotos/2025/escuna/Bachatas do Caribe-629 (convert.io).jpg', cls: 'mosaico-satellite--bottom-left-crown' },
    { path: 'desktop/aventureiro-ilha-grande.jpg', cls: 'mosaico-satellite--bl-mid' },
    { path: 'BC/fotos/2026/domingo/20260517_100807.jpg', cls: 'mosaico-satellite--bl-badge' },
    { path: 'BC/fotos/2025/sabado/Bachatas do Caribe-442 (convert.io).jpg', cls: 'mosaico-satellite--left-pill' },
    { path: 'BC/fotos/2025/sexta/Bachatas do Caribe-178 (convert.io).jpg', cls: 'mosaico-satellite--tl-badge' },
    { path: 'desktop/pexels-9267240.jpg', cls: 'mosaico-satellite--tl-high' }
  ];

  function bMosaico(d) {
    function fotoItem(path, idx, extraClass) {
      var thumbMob = MAP_THUMBS_MOBILE[path] || path;
      var thumbDesk = MAP_THUMBS_DESKTOP[path] || path;
      /* Mosaico preguiçoso (conserto 3 da lentidão, 14/12/2026): a foto
         nasce sem src/srcset — nada baixa na abertura. Quem liga é o
         observador do init quando a seção chega perto da rolagem. */
      return '<div class="mosaico-item mosaico-item--' + (idx + 1) + (extraClass ? ' ' + extraClass : '') + '" style="--idx:' + idx + '">' +
        '<picture class="mosaico-pic">' +
          '<source media="(max-width: 900px)" data-srcset="' + esc(mid(thumbMob)) + '">' +
          '<img class="mosaico-img" data-src="' + esc(mid(thumbDesk)) + '" alt="Momento real Bachatas do Caribe, foto ' + (idx + 1) + '" loading="lazy" fetchpriority="low" decoding="async">' +
        '</picture>' +
        '<div class="mosaico-glass-shim"></div>' +
      '</div>';
    }

    /* Ala Esquerda: 11 fotos base + 2 fotos extras exclusivas mobile para zerar buracos */
    var leftPhotos = FOTOS_MOSAICO.slice(0, 11).map(function (p, i) { return fotoItem(p, i); }).join('') +
      fotoItem('desktop/lagoon.jpg', 11, 'mosaico-mobile-fill mosaico-item--l12') +
      fotoItem('BC/fotos/2026/sabado/20260516_105001.jpg', 12, 'mosaico-mobile-fill mosaico-item--l13');

    /* Coluna Central Topo e Base */
    var centerTopPhotos = FOTOS_MOSAICO.slice(11, 13).map(function (p, i) { return fotoItem(p, i + 13); }).join('');
    var centerBottomPhotos = FOTOS_MOSAICO.slice(13, 15).map(function (p, i) { return fotoItem(p, i + 15); }).join('');

    /* Constelação de 16 Satélites com Recortes Orgânicos */
    var satellitesHtml = FOTOS_MOSAICO_SATELLITES.map(function (sat, i) {
      return fotoItem(sat.path, i + 17, 'mosaico-satellite ' + sat.cls);
    }).join('');

    /* Ala Direita: 12 fotos base + 1 foto extra exclusiva mobile para zerar buracos */
    var rightPhotos = FOTOS_MOSAICO.slice(15, 27).map(function (p, i) { return fotoItem(p, i + 33); }).join('') +
      fotoItem('desktop/praia do aventureiro ilha grande.jpg', 45, 'mosaico-mobile-fill mosaico-item--r13');

    return '<section class="sec sec--mosaico reveal" id="mosaico" aria-label="Galeria da Experiência">' +
      '<div class="sec-transition-blur sec-transition-blur--top" aria-hidden="true"></div>' +
      '<div class="mosaico-stage">' +
        '<!-- Ala Esquerda de Fotos -->' +
        '<div class="mosaico-flank mosaico-flank--left" id="mosaicoLeft">' + leftPhotos + '</div>' +
        '<!-- Coluna Central com Fotos Topo, Círculo Focal e Fotos Rodapé -->' +
        '<div class="mosaico-center-col" id="mosaicoCenter">' +
          '<div class="mosaico-center-row mosaico-center-row--top">' + centerTopPhotos + '</div>' +
          '<div class="mosaico-focal-wrap">' +
            '<div class="mosaico-circle-card reveal">' +
              '<span class="mosaico-circle-eyebrow">Ilha Grande espera por você</span>' +
              '<h2 class="mosaico-circle-title">Você está mais perto do que imagina.</h2>' +
              '<p class="mosaico-circle-sub">Uma nova aventura, novas conexões e histórias que ainda vamos viver juntos.</p>' +
              '<a class="btn btn-gold btn-sm mosaico-circle-btn" href="#formatos">Ver formatos</a>' +
            '</div>' +
            satellitesHtml +
          '</div>' +
          '<div class="mosaico-center-row mosaico-center-row--bottom">' + centerBottomPhotos + '</div>' +
        '</div>' +
        '<!-- Ala Direita de Fotos -->' +
        '<div class="mosaico-flank mosaico-flank--right" id="mosaicoRight">' + rightPhotos + '</div>' +
      '</div>' +
      '<div class="sec-transition-blur sec-transition-blur--bottom" aria-hidden="true"></div>' +
      '</section>';
  }

  /* ---------------------------------------------------------
     B15 — DEPOIMENTOS (RELATOS REAIS — Fidelidade bc.html)
     --------------------------------------------------------- */
  function b15(d) {
    var cards = d.depoimentos.map(function (t, i) {
      return '<article class="video-cover-card" data-dep-index="' + i + '" onclick="openVideoModal(' + i + ')" role="button" tabindex="0" aria-label="Assistir relato de ' + esc(t.autor) + '">' +
        '<div class="cover-media-wrap">' +
        '<img src="https://i.ytimg.com/vi/' + esc(t.id) + '/maxresdefault.jpg" onerror="this.onerror=null;this.src=this.src.replace(\'maxresdefault\',\'hqdefault\')" onload="if(this.naturalWidth<=120&&this.src.indexOf(\'maxresdefault\')>-1)this.src=this.src.replace(\'maxresdefault\',\'hqdefault\')" alt="Depoimento de ' + esc(t.autor) + '" class="cover-thumb" loading="lazy" decoding="async" fetchpriority="low">' +
        '<div class="cover-glass-overlay"></div>' +
        '<div class="play-action-circle"><span class="play-triangle" aria-hidden="true">▶</span></div>' +
        '</div>' +
        '<div class="cover-card-info">' +
        '<span class="cover-meta-badge">' + esc(t.badge) + '</span>' +
        '<h4 class="cover-author">' + esc(t.autor) + '</h4>' +
        '<p class="cover-quote">“' + esc(t.frase) + '”</p>' +
        '</div></article>';
    }).join('');

    return '<section class="sec sec--depoimentos bc-testimonials-section" id="depoimentos" aria-label="Depoimentos em Vídeo">' +
      '<div class="sec-transition-blur sec-transition-blur--top" aria-hidden="true"></div>' +
      '<div class="container bc-testimonials-container">' +
      '<header class="sec-head reveal">' +
        '<span class="eyebrow">ATO II · A VIVÊNCIA NA ILHA — EXPERIÊNCIAS COMPARTILHADAS</span>' +
        '<h2 class="sec-title dep-title-grad">Quem viveu tem uma história para contar.</h2>' +
        '<p class="sec-lead">Uma viagem é feita de lugares, pessoas e momentos. E ouvir quem já participou pode ajudar você a imaginar o que significa viver o Bachatas do Caribe.</p>' +
      '</header>' +
      '<div class="testimonials-scroller-wrap">' +
      '<div class="testimonials-track" id="testimonialsTrack">' + cards + '</div>' +
      '</div>' +
      '</div>' +
      '<div class="sec-transition-blur sec-transition-blur--bottom" aria-hidden="true"></div>' +
      '<!-- DISPLAY TEATRAL DE VÍDEO (LIGHTBOX MODAL) -->' +
      '<div id="videoTheaterModal" class="video-theater-overlay" onclick="closeVideoModal(event)" role="dialog" aria-modal="true" aria-label="Depoimento em vídeo">' +
      '<div class="theater-dialog" onclick="event.stopPropagation()">' +
      '<button type="button" class="theater-close-btn" id="theaterCloseBtn" onclick="closeVideoModal()" aria-label="Fechar Vídeo">✕</button>' +
      '<button type="button" class="theater-nav-btn theater-prev" id="theaterPrevBtn" onclick="changeTheaterVideo(-1)" aria-label="Vídeo Anterior">‹</button>' +
      '<button type="button" class="theater-nav-btn theater-next" id="theaterNextBtn" onclick="changeTheaterVideo(1)" aria-label="Próximo Vídeo">›</button>' +
      '<div class="theater-video-frame">' +
      '<iframe id="theaterIframe" src="" title="Depoimento em Vídeo" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture" allowfullscreen loading="lazy"></iframe>' +
      '</div>' +
      '<div class="theater-caption">' +
      '<span id="theaterTag" class="theater-tag"></span>' +
      '<h4 id="theaterAuthor" class="theater-title"></h4>' +
      '<p id="theaterQuote" class="theater-text"></p>' +
      '</div></div></div></section>';
  }

  /* ---------------------------------------------------------
     Composição de um formato (reaproveitada no card e no painel)
     --------------------------------------------------------- */
  function composicaoHTML(codigo) {
    var f = C.formato(codigo);
    if (!f) return '';

    var tituloInc = f.tituloInclusoes || 'Sua experiência inclui:';
    var tituloOpc = f.tituloOpcionais || 'Complete sua experiência:';

    var matriz = C.matriz();
    var inclui = matriz.filter(function (l) {
      return l.colunas[codigo] && l.colunas[codigo].estado === 'incluso';
    }).map(function (l) { return l.item.rotulo; });

    var opcionais = matriz.filter(function (l) {
      return l.colunas[codigo] && l.colunas[codigo].estado === 'opcional';
    }).map(function (l) { return l.item.rotulo + (l.colunas[codigo].texto ? ' (' + l.colunas[codigo].texto + ')' : ''); });

    return '<h4>' + esc(tituloInc) + '</h4><ul class="list list--tick">' +
      inclui.map(function (t) { return '<li>' + esc(t) + '</li>'; }).join('') + '</ul>' +
      (opcionais && opcionais.length ? '<h4 class="mt">' + esc(tituloOpc) + '</h4><ul class="list list--plus">' +
        opcionais.map(function (t) { return '<li>' + esc(t) + '</li>'; }).join('') + '</ul>' : '');
  }

  /* Preço só existe com catálogo oficial carregado: na estrutura
     inicial (antes do Supabase responder) o card nasce sem preço —
     nunca o preço editorial do data.js, que pode estar velho. */
  function temPreco(f) {
    return !!(f && f.preco !== null && f.preco !== undefined && isFinite(Number(f.preco)));
  }
  function precoCardHtml(f) {
    if (!temPreco(f)) return '';
    return (f.codigo === 'monte')
      ? '<span class="preco-a-partir">A partir de</span> R$ ' + Number(f.preco).toLocaleString('pt-BR')
      : (esc(C.preco(f)) + (f.precoMinimo ? '' : '<span>/pessoa</span>'));
  }
  function precoCurtoHtml(f) {
    if (!temPreco(f)) return '';
    return (f.codigo === 'monte') ? '<span class="preco-a-partir">A partir de</span> R$ ' + Number(f.preco).toLocaleString('pt-BR') : esc(C.preco(f));
  }

  /* ---------------------------------------------------------
     B16 — OS QUATRO FORMATOS
     --------------------------------------------------------- */
  function b16(d) {
    var cards = d.formatos.map(function (f, i) {
      var link = C.linkPagina2(f.codigo);
      var det = '<div class="pkg-detail" id="pkgdetail-' + f.codigo + '" hidden>' +
        composicaoHTML(f.codigo) +
        '</div>';

      var capaFallback = capaCanonica(f.codigo);
      var fotoCapa = f.imagem || capaFallback;
      var srcCapa = fotoCapa ? mid(fotoCapa) : '';
      var srcFallback = capaFallback ? mid(capaFallback) : '';
      var fallbackAttr = (srcFallback && srcCapa && srcFallback !== srcCapa)
        ? ' data-fallback-src="' + esc(srcFallback) + '" onerror="this.onerror=null;var s=this.getAttribute(\'data-fallback-src\');if(s)this.src=s;"'
        : '';
      var imgHtml = fotoCapa ? '<div class="pkg-card-media">' +
        '<img class="pkg-card-img" src="' + esc(srcCapa) + '" alt="Capa do pacote ' + esc(f.nome) + '"' + fallbackAttr + ' loading="lazy">' +
        '<div class="pkg-media-overlay" aria-hidden="true"></div>' +
        (f.badge ? '<span class="pkg-badge-pill">' + esc(f.badge) + '</span>' : '') +
        '</div>' : '';

      var precoExibido = precoCardHtml(f);

      return '<article class="pkg-card' + (f.destaque ? ' is-destaque' : '') + (f.flexivel ? ' is-flex' : '') + '" data-pkg="' + f.codigo + '" style="--i:' + i + '">' +
        imgHtml +
        '<div class="pkg-card-body">' +
          '<div class="pkg-head">' +
            '<h3 class="pkg-name">' + esc(f.nome) + '</h3>' +
            '<p class="pkg-tagline">' + esc(f.tagline) + '</p>' +
          '</div>' +
          '<div class="pkg-price">' + precoExibido + '</div>' +
          '<button type="button" class="pkg-expand" aria-expanded="false" aria-controls="pkgdetail-' + f.codigo + '" data-pkg-toggle="' + f.codigo + '" aria-label="Expandir inclusões de ' + esc(f.nome) + '">' +
            '<span class="pkg-expand-txt">Ver o que está incluído</span>' +
            '<span class="pkg-expand-ico-wrap" aria-hidden="true"><span class="pkg-expand-ico">+</span></span>' +
          '</button>' +
          det +
          '<div class="pkg-cta-wrap">' +
            '<a class="btn ' + (f.destaque ? 'btn-gold' : 'btn-outline') + ' btn-sm" href="' + esc(link) + '">' +
              (f.flexivel ? 'Montar meu pacote' : 'Escolher ' + esc(f.nome)) +
            '</a>' +
          '</div>' +
        '</div>' +
      '</article>';
    }).join('');

    var leadFormatos = 'Em todos os formatos, a proposta é a mesma: viver três dias em Ilha Grande com aulas de bachata, dois bailes e momentos para aproveitar o destino.';

    return '<section class="sec sec--formatos" id="formatos">' +
      '<div class="sec-transition-blur sec-transition-blur--top" aria-hidden="true"></div>' +
      '<div class="container">' +
      cabecalho('Escolha sua experiência', 'Quatro maneiras de viver o Bachatas do Caribe.', leadFormatos) +
      '<div class="pkg-stack" data-pkg-stack>' + cards + '</div>' +
      '</div>' +
      '<div class="sec-transition-blur sec-transition-blur--bottom" aria-hidden="true"></div>' +
      '</section>';
  }

  /* ---------------------------------------------------------
     B17 — COMPARATIVO
     --------------------------------------------------------- */
  function b17(d) {
    var matriz = C.matriz();

    /* --- Desktop: Tabela limpa e minimalista sem os textos 'INCLUSO' e 'NÃO INCLUSO', apenas ✓ --- */
    var linhas = matriz.map(function (l, idx) {
      var cols = d.formatos.map(function (f) {
        var c = l.colunas[f.codigo] || { estado: 'nao-informado', texto: '—' };
        var isInc = c.estado === 'incluso';
        var isOpc = c.estado === 'opcional';
        var chip = isInc
          ? '<span class="cmp-chip cmp-chip--inc" aria-label="Incluído">✓</span>'
          : (isOpc
              ? '<span class="cmp-chip cmp-chip--opc" aria-label="Incluir">' + (f.codigo === 'monte' || c.texto === 'Incluir' ? 'Incluir' : '+ ' + esc(c.texto)) + '</span>'
              : '<span class="cmp-chip cmp-chip--nao" aria-label="Não incluído">—</span>');

        return '<td class="cmp-col-' + f.codigo + (f.destaque ? ' is-destaque' : '') + '">' + chip + '</td>';
      }).join('');

      return '<tr class="cmp-row' + (idx % 2 === 1 ? ' cmp-row--alt' : '') + '">' +
        '<th scope="row" class="cmp-th-item">' +
          '<span class="cmp-item-title">' + esc(l.item.rotulo) + '</span>' +
        '</th>' + cols +
      '</tr>';
    }).join('');

    var head = d.formatos.map(function (f) {
      var precoHead = precoCurtoHtml(f);
      return '<th scope="col" class="cmp-th-pkg' + (f.destaque ? ' is-destaque' : '') + '" data-pkg="' + f.codigo + '">' +
        (f.badge ? '<span class="cmp-head-badge">' + esc(f.badge) + '</span>' : '') +
        '<span class="cmp-head-name">' + esc(f.nome) + '</span>' +
        '<span class="cmp-head-price">' + precoHead + '</span>' +
        '<a class="cmp-head-cta btn btn-sm ' + (f.destaque ? 'btn-gold' : 'btn-outline') + '" href="' + esc(C.linkPagina2(f.codigo)) + '">' +
          (f.flexivel ? 'Montar meu pacote' : 'Escolher') +
        '</a>' +
      '</th>';
    }).join('');

    var desktopTableHtml = '<div class="cmp-desktop-wrap">' +
      '<table class="cmp-table">' +
        '<thead><tr><th scope="col" class="cmp-th-corner">Serviços e Atividades</th>' + head + '</tr></thead>' +
        '<tbody>' + linhas + '</tbody>' +
      '</table>' +
    '</div>';

    /* --- Mobile: Abas 100% responsivas, limpas e objetivas --- */
    var tabsNavHtml = d.formatos.map(function (f, idx) {
      var ativo = idx === 0;
      return '<button type="button" class="cmp-m-tab' + (ativo ? ' is-active' : '') + (f.destaque ? ' is-destaque' : '') + '" role="tab" aria-selected="' + (ativo ? 'true' : 'false') + '" aria-controls="cmp-m-panel-' + f.codigo + '" data-cmp-tab="' + f.codigo + '">' +
        esc(f.nome) +
      '</button>';
    }).join('');

    var tabsPanelsHtml = d.formatos.map(function (f, idx) {
      var ativo = idx === 0;
      var itensList = matriz.map(function (l) {
        var c = l.colunas[f.codigo] || { estado: 'nao-informado', texto: '—' };
        var isInc = c.estado === 'incluso';
        var isOpc = c.estado === 'opcional';
        var statusBadge = isInc
          ? '<span class="cmp-chip cmp-chip--inc" aria-label="Incluído">✓</span>'
          : (isOpc
              ? '<span class="cmp-chip cmp-chip--opc" aria-label="Incluir">' + (f.codigo === 'monte' || c.texto === 'Incluir' ? 'Incluir' : '+ ' + esc(c.texto)) + '</span>'
              : '<span class="cmp-chip cmp-chip--nao">—</span>');

        return '<li class="cmp-m-item">' +
          '<div class="cmp-m-item-text">' +
            '<span class="cmp-m-item-name">' + esc(l.item.rotulo) + '</span>' +
          '</div>' +
          '<span class="cmp-m-item-status">' + statusBadge + '</span>' +
        '</li>';
      }).join('');

      var precoMobile = precoCurtoHtml(f);

      var headInfoHtml;
      if (f.codigo === 'monte') {
        headInfoHtml = (f.badge ? '<span class="badge cmp-m-monte-badge">' + esc(f.badge) + '</span>' : '') +
          '<h3 class="cmp-m-name cmp-m-monte-name">' + esc(f.nome) + '</h3>' +
          '<div class="cmp-m-price cmp-m-monte-price">' + precoMobile + '</div>' +
          '<p class="cmp-m-tagline">' + esc(f.tagline) + '</p>';
      } else {
        headInfoHtml = (f.badge ? '<span class="badge">' + esc(f.badge) + '</span>' : '') +
          '<div class="cmp-m-panel-title-row">' +
            '<h3 class="cmp-m-name">' + esc(f.nome) + '</h3>' +
            '<div class="cmp-m-price">' + precoMobile + '</div>' +
          '</div>' +
          '<p class="cmp-m-tagline">' + esc(f.tagline) + '</p>';
      }

      return '<div class="cmp-m-panel' + (ativo ? ' is-active' : '') + (f.destaque ? ' is-destaque' : '') + '" id="cmp-m-panel-' + f.codigo + '" role="tabpanel" ' + (ativo ? '' : 'hidden') + '>' +
        '<div class="cmp-m-panel-head' + (f.codigo === 'monte' ? ' cmp-m-panel-head--monte' : '') + '">' +
          headInfoHtml +
          '<a class="btn ' + (f.destaque ? 'btn-gold' : 'btn-outline') + ' btn-sm" href="' + esc(C.linkPagina2(f.codigo)) + '">' +
            (f.flexivel ? 'Montar meu pacote' : 'Escolher ' + esc(f.nome)) +
          '</a>' +
        '</div>' +
        '<ul class="cmp-m-list">' + itensList + '</ul>' +
      '</div>';
    }).join('');

    var mobileWrapHtml = '<div class="cmp-mobile-wrap">' +
      '<div class="cmp-m-tabs-nav" role="tablist" aria-label="Selecione o formato para comparar">' + tabsNavHtml + '</div>' +
      '<div class="cmp-m-panels">' + tabsPanelsHtml + '</div>' +
    '</div>';

    return '<section class="sec sec--comparativo" id="comparativo">' +
      '<div class="sec-transition-blur sec-transition-blur--top" aria-hidden="true"></div>' +
      '<div class="container">' +
      cabecalho('Compare as experiências', 'O que muda entre os formatos?', 'Veja quais serviços já fazem parte de cada formato e quais você pode acrescentar. Assim, fica mais fácil escolher a experiência que combina com seu jeito de viajar.') +
      desktopTableHtml +
      mobileWrapHtml +
      '<p class="cmp-hint">Os serviços com ✓ já fazem parte do pacote. Os adicionais (+) podem ser selecionados na próxima etapa.</p>' +
      '<div class="cmp-global-cta" style="text-align:center;margin-top:2rem;">' +
        '<a class="btn btn-gold reveal" href="' + esc(C.linkPagina2()) + '">Escolher meu formato</a>' +
      '</div>' +
      '</div>' +
      '<div class="sec-transition-blur sec-transition-blur--bottom" aria-hidden="true"></div>' +
      '</section>';
  }

  /* ---------------------------------------------------------
     B19 — PERGUNTAS FREQUENTES
     --------------------------------------------------------- */
  function b19(d) {
    var itens = d.faq.map(function (q, i) {
      return '<details class="faq-item"' + (i === 0 ? ' open' : '') + '>' +
        '<summary><span class="faq-q">' + esc(q.p) + '</span><span class="faq-ico" aria-hidden="true"></span></summary>' +
        '<div class="faq-a"><p>' + q.r + '</p></div>' +
        '</details>';
    }).join('');

    var bgDesktop = mid('BC/fotos/2025/sabado/Bachatas do Caribe-442 (convert.io).jpg');
    var bgMobile = mid('desktop/ilha-grande-6.jpg');

    return '<section class="sec sec--faq" id="faq">' +
      '<div class="faq-bg" aria-hidden="true">' +
        '<picture class="faq-bg-picture">' +
          '<source media="(max-width: 900px)" srcset="' + esc(bgMobile) + '">' +
          '<img src="' + esc(bgDesktop) + '" alt="" class="faq-bg-img" loading="lazy">' +
        '</picture>' +
        '<div class="faq-bg-overlay"></div>' +
      '</div>' +
      '<div class="sec-transition-blur sec-transition-blur--top" aria-hidden="true"></div>' +
      '<div class="container container--narrow faq-content-wrap">' +
      cabecalho('Preparativos e reserva', 'Tudo o que você precisa saber antes de viajar.', '') +
      '<div class="faq">' + itens + '</div>' +
      '<div class="faq-footer" style="text-align:center;margin-top:2rem;">' +
      '<p style="font-weight:600;margin-bottom:1rem;color:var(--c-text-muted,#cbd5e1);">Ainda ficou alguma dúvida? Fale diretamente com a organização.</p>' +
      '<a class="btn btn-ghost btn-sm" href="' + (window.BC_CONFIG ? window.BC_CONFIG.WHATSAPP : '#') + '" target="_blank" rel="noopener noreferrer">Quero falar com a organização pelo WhatsApp</a>' +
      '</div>' +
      '<div class="faq-note-wrap" style="text-align:center;margin-top:1.5rem;width:100%;display:flex;justify-content:center;">' +
      '<p class="note" style="text-align:center;margin:0 auto;">Consulte também os <a href="../termos.html"><strong>Termos de Reserva e Participação</strong></a>.</p>' +
      '</div>' +
      '</div>' +
      '<div class="sec-transition-blur sec-transition-blur--bottom" aria-hidden="true"></div>' +
      '</section>';
  }

  /* ---------------------------------------------------------
     ENCERRAMENTO — MAIS DO QUE UMA VIAGEM
     --------------------------------------------------------- */
  function bEncerramento(d) {
    return '<section class="sec sec--manifesto sec--encerramento" id="encerramento">' +
      '<div class="encerramento-backdrop" aria-hidden="true"></div>' +
      '<div class="container narrow encerramento-layout">' +
        '<div class="encerramento-top">' +
          '<span class="eyebrow encerramento-eyebrow">Mais do que uma viagem</span>' +
          '<h2 class="manifesto">O que você leva da ilha, fica com você por toda a vida.</h2>' +
          '<p class="manifesto-lead manifesto-lead--mobile-only">Você pode chegar pela bachata, pela vontade de conhecer a ilha ou simplesmente pelo desejo de viver algo novo. O importante é estar aberto ao que essa experiência pode proporcionar.</p>' +
        '</div>' +
        '<div class="encerramento-spacer" aria-hidden="true"></div>' +
        '<div class="encerramento-actions">' +
          '<a class="btn btn-gold encerramento-cta" href="#formatos">Fazer minha reserva</a>' +
        '</div>' +
      '</div></section>';
  }

  /* ---------------------------------------------------------
     Montagem completa
     --------------------------------------------------------- */
function shell(d) {
    return (isAberturaMobile() ? b00AberturaVideo() : '') +
      b01(d) +
      bComoFunciona(d) +
      bMosaico(d) +
      b15(d) + b16(d) + b17(d) + b19(d) +
      bEncerramento(d);
  }

  /* ---------------------------------------------------------
     Render
     --------------------------------------------------------- */
  function render(root) {
    if (!root || root.__rendered) return;
    root.__rendered = true;

    /* Voltar para a tela inicial zera a venda (07/12/2026): escolher o pacote
       recomeça do zero; sem isso a hospedagem e os adicionais da compra
       anterior continuavam somando no total. */
    if (window.BC_SALE_STATE && typeof window.BC_SALE_STATE.clearState === 'function') {
      window.BC_SALE_STATE.clearState();
    }
    try { sessionStorage.removeItem('bc_add_lodging_intent'); } catch (e) {}

    /* Código do quarto compartilhado (?codigo=BDC-12345, link do convite):
       lê na entrada e guarda no estado — viaja no sessionStorage pelas
       páginas do fluxo. Captura DEPOIS do clearState() acima: voltar ao
       index zera a venda, e o código do link tem que sobreviver ao reset. */
    readRoomShareCodeParam(window.BC_SALE_STATE ? window.BC_SALE_STATE.getState() : {});

    if (typeof history !== 'undefined' && 'scrollRestoration' in history) {
      history.scrollRestoration = 'manual';
    }

    /* Deep link util: ancora existente e que ainda representa entrada de pagina.
       '#abertura' e a ancora legada da Hero: com a nova 1a sessao de video ela
       aponta para o meio do video (medido em ~731px), por isso volta ao topo. */
    var hashAlvo = window.location.hash;
    var isLegacyHeroHash = (hashAlvo === '#abertura');

    /* Ajuste unico de scroll apos montar o DOM: sem salto visivel,
       sem scrollTo generico em deep link valido e sem depender da
       restauracao nativa do navegador. */
    var scrollAjustado = false;
    function ajustarScroll() {
      if (scrollAjustado) return;
      scrollAjustado = true;
      var deepLinkEl = null;
      if (hashAlvo && !isLegacyHeroHash) {
        try {
          var hashEl = document.querySelector(hashAlvo);
          if (hashEl) deepLinkEl = hashEl;
        } catch (e) {}
      }
      if (deepLinkEl) deepLinkEl.scrollIntoView();
      else {
        window.scrollTo(0, 0);
        if (isLegacyHeroHash) {
          try {
            if (history.replaceState) {
              history.replaceState(history.state, '', location.pathname + location.search);
            }
          } catch (e) {}
          function backToTop() { window.scrollTo(0, 0); }
          if (document.readyState === 'complete') backToTop();
          else window.addEventListener('load', backToTop, { once: true });
          if (window.requestAnimationFrame) window.requestAnimationFrame(backToTop);
        }
      }
    }

    /* 1. ESTRUTURA NA HORA (14/12/2026): hero e seções montam sem
       esperar o Supabase — a página não nasce mais vazia atrás de
       "Preparando a experiência...". A base editorial entra só como
       estrutura: preço, itens e disponibilidade continuam vindo
       exclusivamente do catálogo oficial (fonte única); card nasce
       sem preço e a compra fica travada até o catálogo responder. */
    function dadosEstrutura() {
      var base = window.BC_CATALOG;
      if (!base) return null;
      var d = JSON.parse(JSON.stringify(base));
      (d.formatos || []).forEach(function (f) {
        f.preco = null;
        f.precoRotulo = '';
        f.precoMinimo = false;
      });
      if (d.evento) {
        d.evento.precoEntrada = null;
        d.evento.precoEntradaRotulo = '';
        d.evento.precoEntradaRotuloCurto = '';
      }
      return d;
    }

    var estrutura = dadosEstrutura();
    var estruturaMontada = false;
    if (estrutura) {
      root.classList.add('is-aguardando-catalogo');
      root.innerHTML = shell(estrutura);
      init(root, estrutura);
      estruturaMontada = true;
      ajustarScroll();
    }

    function renderIndisponivel() {
      if (!estruturaMontada) {
        root.innerHTML = '<section class="sec" style="min-height:60vh;display:flex;align-items:center;justify-content:center;text-align:center;padding:2rem;">' +
          '<div><h1 style="color:#FFF;font-size:1.4rem;margin-bottom:0.6rem;">Catálogo indisponível</h1>' +
          '<p style="color:var(--muted,#94A3B8);">Não foi possível carregar as informações oficiais do evento. Tente novamente em instantes.</p></div></section>';
        return;
      }
      /* Estrutura já na tela: só os pacotes avisam, o resto fica. */
      root.classList.remove('is-aguardando-catalogo');
      root.classList.add('is-catalogo-indisponivel');
      var stack = root.querySelector('[data-pkg-stack]');
      if (stack) {
        stack.innerHTML = '<div class="empty-state"><h3>Catálogo indisponível</h3>' +
          '<p>Não foi possível carregar os formatos agora. Tente novamente em instantes.</p></div>';
      }
      var comparativo = root.querySelector('#comparativo');
      if (comparativo) comparativo.hidden = true;
    }

    // 2. CATÁLOGO OFICIAL PREENCHE PREÇOS E INCLUSÕES (sem remontar a página)
    if (!C || !C.carregar) {
      renderIndisponivel();
      return;
    }
    C.carregar().then(function (dadosRemotos) {
      if (!dadosRemotos || !dadosRemotos.formatos || !dadosRemotos.formatos.length) {
        renderIndisponivel();
        return;
      }
      if (!estruturaMontada) {
        root.innerHTML = shell(dadosRemotos);
        init(root, dadosRemotos);
        estruturaMontada = true;
      }
      root.classList.remove('is-aguardando-catalogo');
      ajustarScroll();
        // 1. Atualização cirúrgica de preços e inclusões nos cards B16
        dadosRemotos.formatos.forEach(function (f) {
          var card = root.querySelector('.pkg-card[data-pkg="' + f.codigo + '"]');
          if (card) {
            var nameEl = card.querySelector('.pkg-name');
            if (nameEl && f.nome) {
              nameEl.textContent = f.nome;
            }
            var ctaEl = card.querySelector('.pkg-cta-wrap a');
            if (ctaEl && f.nome) {
              ctaEl.textContent = f.flexivel ? 'Montar meu pacote' : 'Escolher ' + f.nome;
            }
            var expandEl = card.querySelector('.pkg-expand');
            if (expandEl && f.nome) {
              expandEl.setAttribute('aria-label', 'Expandir inclusões de ' + f.nome);
            }
            var coverEl = card.querySelector('.pkg-card-img');
            if (coverEl && f.nome) {
              coverEl.setAttribute('alt', 'Capa do pacote ' + f.nome);
            }
            var mediaEl = card.querySelector('.pkg-card-media');
            var capaFallbackSync = capaCanonica(f.codigo);
            var fallbackSrcSync = capaFallbackSync ? mid(capaFallbackSync) : '';
            var srcRemotaSync = f.imagem ? mid(f.imagem) : '';
            var onerrorSync = 'this.onerror=null;var s=this.getAttribute(\'data-fallback-src\');if(s)this.src=s;';
            if (f.imagem) {
              if (coverEl) {
                if (coverEl.getAttribute('src') !== srcRemotaSync) coverEl.setAttribute('src', srcRemotaSync);
                if (fallbackSrcSync && fallbackSrcSync !== srcRemotaSync) {
                  coverEl.setAttribute('data-fallback-src', fallbackSrcSync);
                  coverEl.setAttribute('onerror', onerrorSync);
                } else {
                  coverEl.removeAttribute && coverEl.removeAttribute('data-fallback-src');
                  coverEl.removeAttribute && coverEl.removeAttribute('onerror');
                }
              } else {
                var novaMedia = document.createElement('div');
                novaMedia.className = 'pkg-card-media';
                var novaImg = document.createElement('img');
                novaImg.className = 'pkg-card-img';
                novaImg.setAttribute('src', srcRemotaSync);
                novaImg.setAttribute('alt', 'Capa do pacote ' + (f.nome || ''));
                if (fallbackSrcSync && fallbackSrcSync !== srcRemotaSync) {
                  novaImg.setAttribute('data-fallback-src', fallbackSrcSync);
                  novaImg.setAttribute('onerror', onerrorSync);
                }
                novaImg.setAttribute('loading', 'lazy');
                novaMedia.appendChild(novaImg);
                var novoOverlay = document.createElement('div');
                novoOverlay.className = 'pkg-media-overlay';
                novoOverlay.setAttribute('aria-hidden', 'true');
                novaMedia.appendChild(novoOverlay);
                if (f.badge) {
                  var novoBadge = document.createElement('span');
                  novoBadge.className = 'pkg-badge-pill';
                  novoBadge.textContent = f.badge;
                  novaMedia.appendChild(novoBadge);
                }
                card.insertBefore(novaMedia, card.firstChild);
              }
            } else if (mediaEl && mediaEl.parentNode) {
              mediaEl.parentNode.removeChild(mediaEl);
            }
            var priceEl = card.querySelector('.pkg-price');
            if (priceEl) {
              var novoPreco = (f.codigo === 'monte')
                ? '<span class="preco-a-partir">A partir de</span> R$ ' + Number(f.preco).toLocaleString('pt-BR')
                : (esc(C.preco(f)) + (f.precoMinimo ? '' : '<span>/pessoa</span>'));
              if (priceEl.innerHTML !== novoPreco) {
                priceEl.innerHTML = novoPreco;
              }
            }
            var detailEl = card.querySelector('#pkgdetail-' + f.codigo);
            if (detailEl) {
              detailEl.innerHTML = composicaoHTML(f.codigo);
            }
          }

          // 2. Atualização cirúrgica de preços no Comparativo Desktop B17
          var thPkg = root.querySelector('.cmp-th-pkg[data-pkg="' + f.codigo + '"]');
          if (thPkg) {
            var thNameEl = thPkg.querySelector('.cmp-head-name');
            if (thNameEl && f.nome) {
              thNameEl.textContent = f.nome;
            }
            var thPriceEl = thPkg.querySelector('.cmp-head-price');
            if (thPriceEl) {
              var precoHead = (f.codigo === 'monte') ? '<span class="preco-a-partir">A partir de</span> R$ ' + Number(f.preco).toLocaleString('pt-BR') : esc(C.preco(f));
              if (thPriceEl.innerHTML !== precoHead) {
                thPriceEl.innerHTML = precoHead;
              }
            }
          }

          // 3. Atualização cirúrgica de preços no Comparativo Mobile B17
          var mPanel = root.querySelector('#cmp-m-panel-' + f.codigo);
          if (mPanel) {
            var mNameEl = mPanel.querySelector('.cmp-m-name');
            if (mNameEl && f.nome) {
              mNameEl.textContent = f.nome;
            }
            var mPriceEl = mPanel.querySelector('.cmp-m-price');
            if (mPriceEl) {
              var precoMobile = (f.codigo === 'monte') ? '<span class="preco-a-partir">A partir de</span> R$ ' + Number(f.preco).toLocaleString('pt-BR') : esc(C.preco(f));
              if (mPriceEl.innerHTML !== precoMobile) {
                mPriceEl.innerHTML = precoMobile;
              }
            }
            var mCtaEl = mPanel.querySelector('.cmp-m-panel-head a.btn');
            if (mCtaEl && f.nome) {
              var novoTextoCta = f.flexivel ? 'Montar meu pacote' : ('Escolher ' + f.nome);
              if (mCtaEl.textContent !== novoTextoCta) mCtaEl.textContent = novoTextoCta;
            }
          }

          // 3b. Nome do pacote nas abas do Comparativo Mobile B17
          var mTab = root.querySelector('.cmp-m-tab[data-cmp-tab="' + f.codigo + '"]');
          if (mTab && f.nome) {
            mTab.textContent = f.nome;
          }
        });

        // 4. Atualização dinâmica das linhas da Tabela Comparativa Desktop B17
        var cmpTbody = root.querySelector('.cmp-table tbody');
        var matriz = C.matriz();
        if (cmpTbody && matriz && matriz.length) {
          var novasLinhas = matriz.map(function (l, idx) {
            var cols = dadosRemotos.formatos.map(function (f) {
              var c = l.colunas[f.codigo] || { estado: 'nao-informado', texto: '—' };
              var isInc = c.estado === 'incluso';
              var isOpc = c.estado === 'opcional';
              var chip = isInc
                ? '<span class="cmp-chip cmp-chip--inc" aria-label="Incluído">✓</span>'
                : (isOpc
                    ? '<span class="cmp-chip cmp-chip--opc" aria-label="Incluir">' + (f.codigo === 'monte' || c.texto === 'Incluir' ? 'Incluir' : '+ ' + esc(c.texto)) + '</span>'
                    : '<span class="cmp-chip cmp-chip--nao" aria-label="Não incluído">—</span>');
              return '<td class="cmp-col-' + f.codigo + (f.destaque ? ' is-destaque' : '') + '">' + chip + '</td>';
            }).join('');

            return '<tr class="cmp-row' + (idx % 2 === 1 ? ' cmp-row--alt' : '') + '">' +
              '<th scope="row" class="cmp-th-item">' +
                '<span class="cmp-item-title">' + esc(l.item.rotulo) + '</span>' +
              '</th>' + cols +
            '</tr>';
          }).join('');
          cmpTbody.innerHTML = novasLinhas;
        }

        // 5. Atualização dinâmica dos itens nos painéis mobile B17
        dadosRemotos.formatos.forEach(function (f) {
          var mList = root.querySelector('#cmp-m-panel-' + f.codigo + ' .cmp-m-list');
          if (mList && matriz && matriz.length) {
            var itensList = matriz.map(function (l) {
              var c = l.colunas[f.codigo] || { estado: 'nao-informado', texto: '—' };
              var isInc = c.estado === 'incluso';
              var isOpc = c.estado === 'opcional';
              var statusBadge = isInc
                ? '<span class="cmp-chip cmp-chip--inc" aria-label="Incluído">✓</span>'
                : (isOpc
                    ? '<span class="cmp-chip cmp-chip--opc" aria-label="Incluir">' + (f.codigo === 'monte' || c.texto === 'Incluir' ? 'Incluir' : '+ ' + esc(c.texto)) + '</span>'
                    : '<span class="cmp-chip cmp-chip--nao">—</span>');
              return '<li class="cmp-m-item">' +
                '<div class="cmp-m-item-text">' +
                  '<span class="cmp-m-item-name">' + esc(l.item.rotulo) + '</span>' +
                '</div>' +
                '<span class="cmp-m-item-status">' + statusBadge + '</span>' +
              '</li>';
            }).join('');
            mList.innerHTML = itensList;
          }
        });
      }).catch(function (e) {
        console.warn('[Home] Erro no catálogo oficial:', e);
        renderIndisponivel();
      });
  }

  /* ---------------------------------------------------------
     Interações
     --------------------------------------------------------- */

  /* ---------------------------------------------------------
     Interação da Trilha Como Funciona
     --------------------------------------------------------- */
  /* ---------------------------------------------------------
     Interação da Trilha Como Funciona
     --------------------------------------------------------- */
      function initComoFunciona(root) {
    var sec = root.querySelector('#como-funciona');
    if (!sec) return;

    /* --- Click to play video inline in cover-media-wrap --- */
    var cards = sec.querySelectorAll('.video-cover-card');
    Array.prototype.forEach.call(cards, function (card) {
      var mediaWrap = card.querySelector('.cover-media-wrap');
      if (!mediaWrap) return;

      function playVideo(e) {
        if (e.target.closest('.cover-close-btn') || e.target.closest('.cover-accordion-btn')) return;
        var id = card.dataset.videoId;
        var title = card.dataset.videoTitle || 'Vídeo';
        if (!id || card.classList.contains('is-playing')) return;

        card.classList.add('is-playing');
        if (window.pauseRadioGlobal) {
          try { window.pauseRadioGlobal(); } catch (err) {}
        }
        if (window.BC_CHECKOUT_AUDIO && typeof window.BC_CHECKOUT_AUDIO.pause === 'function') {
          try { window.BC_CHECKOUT_AUDIO.pause(); } catch (err) {}
        }
        mediaWrap.innerHTML = '<iframe class="trilha-iframe" src="https://www.youtube-nocookie.com/embed/' + encodeURIComponent(id) + '?autoplay=1&rel=0&playsinline=1&enablejsapi=1" title="' + esc(title) + '" frameborder="0" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture" allowfullscreen></iframe>' +
          '<button type="button" class="cover-close-btn" aria-label="Fechar vídeo">✕</button>';

        var closeBtn = mediaWrap.querySelector('.cover-close-btn');
        if (closeBtn) {
          closeBtn.addEventListener('click', function (ev) {
            ev.stopPropagation();
            card.classList.remove('is-playing');
            var thumbUrl = 'https://i.ytimg.com/vi/' + id + '/maxresdefault.jpg';
            var thumbFallback = 'https://i.ytimg.com/vi/' + id + '/hqdefault.jpg';
            mediaWrap.innerHTML = '<div class="trilha-thumb-bg" style="background-image: url(\'' + thumbUrl + '\');" aria-hidden="true"></div>' +
              '<img src="' + thumbUrl + '" alt="Vídeo: ' + esc(title) + '" class="cover-thumb" loading="lazy" decoding="async" onload="if(this.naturalWidth<=120&&this.src.indexOf(\'maxresdefault\')>-1){this.src=this.src.replace(\'maxresdefault\',\'hqdefault\');if(this.previousElementSibling)this.previousElementSibling.style.backgroundImage=\'url(\'+this.src+\')\'}" onerror="this.onerror=null;this.src=\'' + thumbFallback + '\';if(this.previousElementSibling)this.previousElementSibling.style.backgroundImage=\'url(' + thumbFallback + ')\';">' +
              '<div class="cover-glass-overlay"></div>' +
              '<div class="play-action-circle"><span class="play-triangle">▶</span></div>';
          });
        }
      }
      mediaWrap.addEventListener('click', playVideo);
      mediaWrap.addEventListener('keydown', function (e) {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          playVideo(e);
        }
      });
    });

    /* --- Mobile Accordion Toggle for Card Details --- */
    var accordionBtns = sec.querySelectorAll('.cover-accordion-btn');
    Array.prototype.forEach.call(accordionBtns, function (btn) {
      btn.addEventListener('click', function (e) {
        e.stopPropagation();
        var card = btn.closest('.video-cover-card');
        if (!card) return;
        var txt = btn.querySelector('.accordion-btn-txt');
        var isExpanded = card.classList.contains('is-expanded');

        if (isExpanded) {
          card.classList.remove('is-expanded');
          btn.setAttribute('aria-expanded', 'false');
          if (txt) txt.textContent = 'Ver detalhes';
        } else {
          card.classList.add('is-expanded');
          btn.setAttribute('aria-expanded', 'true');
          if (txt) txt.textContent = 'Recolher detalhes';
        }
      });
    });

    /* --- Mobile Carousel Progress & Swipe Cue Dismissal --- */
    var track = sec.querySelector('#trilhaTrack');
    var mobileBadge = sec.querySelector('#trilhaMobileBadge');
    var mobileName = sec.querySelector('#trilhaMobileName');
    var progressFill = sec.querySelector('#trilhaProgressFill');
    var allCards = sec.querySelectorAll('.video-cover-card');
    var swipeCue = sec.querySelector('#trilhaSwipeCue');

    if (track && window.innerWidth <= 900) {
      var dismissSwipeCue = function () {
        if (swipeCue && !swipeCue.classList.contains('is-dismissed')) {
          swipeCue.classList.add('is-dismissed');
        }
      };

      track.addEventListener('scroll', function () {
        dismissSwipeCue();
        var scrollPos = track.scrollLeft;
        var firstCard = allCards[0];
        var cardWidth = firstCard ? firstCard.offsetWidth : 240;
        var activeIndex = Math.min(ETAPAS_COMO_FUNCIONA.length - 1, Math.max(0, Math.round(scrollPos / (cardWidth + 16))));
        var etapa = ETAPAS_COMO_FUNCIONA[activeIndex];
        if (etapa) {
          if (mobileBadge) mobileBadge.textContent = 'ETAPA ' + etapa.n + ' / ' + etapa.total;
          if (mobileName) mobileName.textContent = etapa.titulo;
          if (progressFill) progressFill.style.width = (((activeIndex + 1) / ETAPAS_COMO_FUNCIONA.length) * 100) + '%';
        }
      }, { passive: true });

      track.addEventListener('touchstart', dismissSwipeCue, { passive: true });
      track.addEventListener('pointerdown', dismissSwipeCue, { passive: true });
    }

    /* --- Desktop Spine & Beacon Progress on Scroll --- */
    var container = sec.querySelector('#trilhaContainer') || sec.querySelector('.trilha-container');
    var beacon = sec.querySelector('#trilhaBeacon');
    var spineFill = sec.querySelector('#trilhaSpineFill');
    var rows = sec.querySelectorAll('.trilha-step-row');

    if (container && beacon) {
      function onScroll() {
        if (window.innerWidth <= 900) return;
        var rect = container.getBoundingClientRect();
        var winH = window.innerHeight;
        var startY = winH * 0.65;
        var totalH = rect.height;
        if (totalH <= 0) return;

        var progress = (startY - rect.top) / totalH;
        progress = Math.max(0, Math.min(1, progress));

        if (spineFill) spineFill.style.height = (progress * 100) + '%';
        if (beacon) {
          beacon.style.top = (progress * 100) + '%';
          beacon.style.opacity = (rect.top < winH && rect.bottom > 0) ? '1' : '0.15';
        }

        var activeIndex = -1;
        var minDistance = Infinity;

        Array.prototype.forEach.call(rows, function (row, idx) {
          var rRect = row.getBoundingClientRect();
          var rCenter = rRect.top + rRect.height / 2;
          var dist = Math.abs(rCenter - startY);

          if (rRect.top < winH * 0.65) {
            row.classList.add('is-reached');
          } else {
            row.classList.remove('is-reached');
          }

          if (dist < minDistance) {
            minDistance = dist;
            activeIndex = idx;
          }
        });

        Array.prototype.forEach.call(rows, function (row, idx) {
          if (idx === activeIndex && rect.top < winH * 0.8 && rect.bottom > winH * 0.2) {
            row.classList.add('is-active');
          } else {
            row.classList.remove('is-active');
          }
        });
      }
      window.addEventListener('scroll', onScroll, { passive: true });
      window.addEventListener('resize', onScroll, { passive: true });
      onScroll();
    }
  }

  /* ---------------------------------------------------------
     ABERTURA CINEMATOGRÁFICA MOBILE —(player + exclusividade + transição)
     --------------------------------------------------------- */
  function initAberturaVideo(root) {
    var mq = null;
    try { mq = window.matchMedia ? window.matchMedia(ABERTURA_MOBILE_QUERY) : null; } catch (e) {}
    var section = root.querySelector('[data-abertura-video]');
    var video = null;
    var playBtn = null;
    var muteBtn = null;
    var volDownBtn = null;
    var volUpBtn = null;
    var coverEl = null;
    var dockTimer = null;
    var viewObs = null;
    var logoObs = null;
    var bound = false;
    var started = false;
    var ended = false;
    var fallbackTried = false;
    var posterReady = false;
    var posterLoading = false;
    var posterTimer = null;
    var aberturaVisible = false;
    var prefersMute = false;
    var volume = 0.65;
    var resizeTimer = null;

    function isMobile() {
      if (mq) return mq.matches;
      return window.innerWidth <= 768;
    }

    function syncBodyFlag(on) {
      if (on) document.body.classList.add('tem-abertura-video');
      else document.body.classList.remove('tem-abertura-video');
    }

    /* Capa propria: camada dedicada, independente do poster nativo do video. */
    function showCover(on) {
      if (!coverEl) return;
      if (on) {
        /* A capa só baixa quando o vídeo termina; escondida, ela não
           compete com o poster nem com o próprio vídeo na abertura. */
        var img = coverEl.querySelector('.abertura-capa-img');
        if (img && !img.getAttribute('src') && img.getAttribute('data-src')) {
          img.setAttribute('src', img.getAttribute('data-src'));
        }
        coverEl.removeAttribute('hidden');
      } else coverEl.setAttribute('hidden', '');
    }

    /* Mede o dock de radio em runtime; nunca chuta a altura do rodape.
       Com o dock escondido (fluxo no mobile, incluindo a home), a folga
       é 0 — sem valor, o CSS usaria o fallback de 66px e a abertura
       ficaria com um vão reservado para um dock que não existe. */
    function measureRadioClearance() {
      var dock = document.getElementById('mobileRadioDock');
      if (!section) return;
      if (!dock) { section.style.setProperty('--abertura-radio-clearance', '0px'); return; }
      var cs = window.getComputedStyle ? window.getComputedStyle(dock) : null;
      if (cs && (cs.display === 'none' || cs.visibility === 'hidden')) {
        section.style.setProperty('--abertura-radio-clearance', '0px');
        return;
      }
      var rect = dock.getBoundingClientRect();
      if (!rect.height || !window.innerHeight) return;
      var clearance = Math.max(0, Math.round(window.innerHeight - rect.top));
      section.style.setProperty('--abertura-radio-clearance', clearance + 'px');
    }

    function syncDockClearance() {
      measureRadioClearance();
      if (dockTimer) clearTimeout(dockTimer);
      dockTimer = setTimeout(measureRadioClearance, 350);
    }

    function createSection() {
      var holder = document.createElement('div');
      holder.innerHTML = b00AberturaVideo();
      return holder.firstChild;
    }

    function pauseThemeAndRadio() {
      if (window.BC_CHECKOUT_AUDIO && typeof window.BC_CHECKOUT_AUDIO.pause === 'function') {
        try { window.BC_CHECKOUT_AUDIO.pause(); } catch (e) {}
      }
      if (typeof window.pauseRadioGlobal === 'function') {
        try { window.pauseRadioGlobal(); } catch (e) {}
      }
      try {
        var tracks = document.querySelectorAll('audio, video');
        Array.prototype.forEach.call(tracks, function (track) {
          if (track !== video) {
            try { track.pause(); } catch (e) {}
          }
        });
      } catch (e) {}
    }

    function playMutedFromStart() {
      if (!video || !isMobile() || fallbackTried) return;
      fallbackTried = true;
      try { video.currentTime = 0; } catch (e) {}
      video.muted = true;
      var attempt;
      try { attempt = video.play(); } catch (e) { attempt = Promise.reject(e); }
      if (attempt && typeof attempt.then === 'function') {
        attempt.then(function () { started = true; }).catch(function () {});
      } else {
        started = true;
      }
    }

    function preferredVideoSrc() {
      if (!video) return '';
      return video.getAttribute('data-src');
    }

    /* Poster primeiro: o vídeo (preload="none", sem src) só começa a
       baixar depois que o poster carregou e teve um quadro para
       pintar. Se o poster falhar ou demorar, o teto de 1s libera o
       vídeo do mesmo jeito — abertura nunca fica refém da imagem. */
    function startAfterPoster() {
      if (!video || !isMobile() || ended) return;
      if (posterReady) { startPlayback(); return; }
      if (posterLoading) return;
      posterLoading = true;
      var liberado = false;
      function liberar() {
        if (liberado) return;
        liberado = true;
        posterReady = true;
        posterLoading = false;
        if (posterTimer) { clearTimeout(posterTimer); posterTimer = null; }
        if (!video || !isMobile() || ended || !aberturaVisible) return;
        if (window.requestAnimationFrame) window.requestAnimationFrame(startPlayback);
        else startPlayback();
      }
      posterTimer = setTimeout(liberar, 1000);
      try {
        var img = new Image();
        img.onload = liberar;
        img.onerror = liberar;
        img.src = mid(ABERTURA_MIDIA.poster);
        if (img.complete && img.naturalWidth) liberar();
      } catch (e) { liberar(); }
    }

    function startPlayback() {
      if (!video || !isMobile()) return;
      showCover(false);
      if (!video.getAttribute('src')) {
        video.setAttribute('src', preferredVideoSrc());
      }
      video.preload = 'auto';
      video.volume = volume;
      video.muted = !!prefersMute;
      var attempt;
      try { attempt = video.play(); } catch (e) { attempt = Promise.reject(e); }
      if (attempt && typeof attempt.then === 'function') {
        attempt.then(function () {
          started = true;
          fallbackTried = false;
        }).catch(function (err) {
          if (!video || !isMobile()) return;
          if (err && err.name === 'AbortError') return;
          if (!prefersMute) playMutedFromStart();
        });
      } else {
        started = true;
      }
    }

    function restorePoster() {
      if (!video) return;
      try { video.pause(); } catch (e) {}
      try {
        video.removeAttribute('src');
        video.load();
      } catch (e) {}
    }

    function replay() {
      if (!video) return;
      ended = false;
      fallbackTried = false;
      showCover(false);
      if (playBtn) {
        playBtn.hidden = true;
        playBtn.classList.remove('is-visible');
      }
      try { video.currentTime = 0; } catch (e) {}
      startPlayback();
    }

    function bindVideo() {
      if (bound || !section) return;
      bound = true;
      video = section.querySelector('#aberturaVideo');
      playBtn = section.querySelector('[data-abertura-play]');
      muteBtn = section.querySelector('[data-abertura-mute]');
      volDownBtn = section.querySelector('[data-abertura-vol="down"]');
      volUpBtn = section.querySelector('[data-abertura-vol="up"]');
      coverEl = section.querySelector('[data-abertura-capa]');
      if (!video) return;

      video.volume = volume;

      video.addEventListener('play', function () {
        ended = false;
        showCover(false);
        if (playBtn) {
          playBtn.hidden = true;
          playBtn.classList.remove('is-visible');
        }
        if (!video.muted) pauseThemeAndRadio();
      });

      video.addEventListener('ended', function () {
        ended = true;
        started = true;
        restorePoster();
        showCover(true);
        if (playBtn) {
          playBtn.hidden = false;
          playBtn.classList.add('is-visible');
        }
      });

      video.addEventListener('volumechange', function () {
        volume = video.volume;
        if (!muteBtn) return;
        var muted = !!video.muted;
        muteBtn.innerHTML = svgAbertura(muted ? 'unmute' : 'mute');
        muteBtn.setAttribute('aria-label', muted ? 'Reativar som' : 'Silenciar');
        muteBtn.setAttribute('aria-pressed', muted ? 'true' : 'false');
        muteBtn.classList.toggle('is-muted', muted);
      });

      if (playBtn) playBtn.addEventListener('click', replay);

      if (muteBtn) {
        muteBtn.addEventListener('click', function () {
          prefersMute = !video.muted;
          video.muted = prefersMute;
          if (!prefersMute && video.paused && !ended) startPlayback();
        });
      }

      function changeVolume(delta) {
        volume = Math.min(1, Math.max(0.05, Number((video.volume || 0) + delta).toFixed(2)));
        video.volume = volume;
      }
      if (volDownBtn) volDownBtn.addEventListener('click', function () { changeVolume(-0.1); });
      if (volUpBtn) volUpBtn.addEventListener('click', function () { changeVolume(0.1); });

      if (!window.IntersectionObserver) {
        aberturaVisible = true;
        startAfterPoster();
        return;
      }

      viewObs = new IntersectionObserver(function (entries) {
        entries.forEach(function (entry) {
          aberturaVisible = !!entry.isIntersecting;
          if (entry.isIntersecting) {
            if (!ended && (!started || (video.paused && !video.ended))) startAfterPoster();
          } else if (!ended && video && !video.paused) {
            try { video.pause(); } catch (e) {}
          }
        });
      }, { threshold: 0.12 });
      viewObs.observe(section);
    }

    function armLogoEntrance() {
      var logos = root.querySelectorAll('.hero-logo-stage');
      if (!logos.length) return;
      if (!window.IntersectionObserver) {
        Array.prototype.forEach.call(logos, function (logo) { logo.classList.add('logo-scroll-in'); });
        return;
      }
      if (logoObs) return;
      logoObs = new IntersectionObserver(function (entries) {
        entries.forEach(function (entry) {
          if (!entry.isIntersecting) return;
          entry.target.classList.add('logo-scroll-in');
          logoObs.unobserve(entry.target);
        });
      }, { threshold: 0.12 });
      Array.prototype.forEach.call(logos, function (logo) { logoObs.observe(logo); });
    }

    function activate() {
      if (!section || !section.parentNode) {
        section = createSection();
        root.insertBefore(section, root.firstChild);
      }
      bindVideo();
      syncBodyFlag(true);
      syncDockClearance();
      armLogoEntrance();
    }

    function deactivate() {
      syncBodyFlag(false);
      if (viewObs) {
        viewObs.disconnect();
        viewObs = null;
      }
      if (video) {
        try { video.pause(); } catch (e) {}
        try { video.removeAttribute('src'); video.load(); } catch (e) {}
      }
      if (section && section.parentNode) section.parentNode.removeChild(section);
      section = root.querySelector('[data-abertura-video]') || null;
      video = null;
      playBtn = null;
      muteBtn = null;
      volDownBtn = null;
      volUpBtn = null;
      showCover(false);
      coverEl = null;
      if (dockTimer) {
        clearTimeout(dockTimer);
        dockTimer = null;
      }
      if (posterTimer) {
        clearTimeout(posterTimer);
        posterTimer = null;
      }
      posterLoading = false;
      aberturaVisible = false;
      logoObs = null;
      bound = false;
      started = false;
      ended = false;
      fallbackTried = false;
    }

    function onModeChange() {
      if (isMobile()) activate();
      else deactivate();
    }

    if (mq && mq.addEventListener) mq.addEventListener('change', onModeChange);
    else if (mq && mq.addListener) mq.addListener(onModeChange);
    else window.addEventListener('resize', function () {
      if (resizeTimer) clearTimeout(resizeTimer);
      resizeTimer = setTimeout(onModeChange, 150);
    });

    window.addEventListener('resize', syncDockClearance, { passive: true });

    onModeChange();
  }

  /* ---------------------------------------------------------
     MODAL DE QUANTIDADE DE INGRESSOS (07/12/2026, multi-ingressos)
     A pessoa escolhe o pacote e, antes de ir para a hospedagem ou os
     adicionais, escolhe quantos ingressos quer num modal no centro da
     tela. Sem falar de crédito: só a quantidade e o botão Avançar.
     O pacote selecionado decide o destino; a quantidade já vai gravada
     no estado da compra (sem botão de salvar, cada toque já grava).
     --------------------------------------------------------- */
  var ticketModalEl = null;
  var ticketModalDest = null;
  var ticketModalEscHandler = null;
  var ticketModalMax = 10;

  function ensureTicketModalStyle() {
    if (document.getElementById('ticket-modal-style')) return;
    var st = document.createElement('style');
    st.id = 'ticket-modal-style';
    st.textContent =
      '.tkt-overlay{position:fixed;inset:0;background:rgba(5,22,31,0.88);display:flex;align-items:center;justify-content:center;z-index:9999;padding:1rem;animation:tktFade .18s ease-out;}' +
      '@keyframes tktFade{from{opacity:0}to{opacity:1}}' +
      '.tkt-card{position:relative;width:100%;max-width:440px;background:linear-gradient(180deg,#0A2636,#071F2B);border:1px solid rgba(216,199,161,0.45);border-radius:20px;padding:2.25rem 2rem 1.75rem;text-align:center;box-shadow:0 28px 70px rgba(0,0,0,0.6);animation:tktPop .22s ease-out;}' +
      '@keyframes tktPop{from{opacity:0;transform:translateY(10px)}to{opacity:1;transform:none}}' +
      '.tkt-close{position:absolute;top:1rem;right:1rem;width:44px;height:44px;border-radius:14px;border:1px solid rgba(216,199,161,0.45);background:transparent;color:#D8C7A1;font-size:1rem;line-height:1;cursor:pointer;transition:border-color .18s ease,color .18s ease;}' +
      '.tkt-close:hover{border-color:#F4C400;color:#F4C400;}' +
      '.tkt-icon{width:64px;height:64px;margin:0 auto 1.1rem auto;border-radius:20px;background:rgba(244,196,0,0.08);border:1px solid rgba(216,199,161,0.45);display:flex;align-items:center;justify-content:center;}' +
      '.tkt-eyebrow{font-family:Outfit,sans-serif;font-size:0.7rem;font-weight:700;letter-spacing:0.22em;text-transform:uppercase;color:#D8C7A1;margin:0 0 0.55rem 0;}' +
      '.tkt-title{font-family:"Bricolage Grotesque",Outfit,sans-serif;font-size:1.65rem;font-weight:800;color:#FFF;margin:0 0 0.4rem 0;}' +
      '.tkt-pkg{font-size:0.95rem;color:#D8C7A1;margin:0 0 1.5rem 0;padding-bottom:1.25rem;border-bottom:1px solid rgba(216,199,161,0.28);}' +
      '.tkt-stepper{display:flex;align-items:center;justify-content:center;gap:0.9rem;margin-bottom:1.6rem;}' +
      '.tkt-step{width:52px;height:52px;border-radius:20px;border:1px solid rgba(216,199,161,0.45);background:#0A2636;color:#FFF;font-family:Outfit,sans-serif;font-size:1.5rem;font-weight:700;line-height:1;cursor:pointer;transition:border-color .18s ease,color .18s ease;}' +
      '.tkt-step:hover:not(:disabled){border-color:#F4C400;color:#F4C400;}' +
      '.tkt-step:disabled{opacity:0.3;cursor:default;}' +
      '.tkt-count{min-width:132px;text-align:center;font-family:"Bricolage Grotesque",Outfit,sans-serif;font-size:1.5rem;font-weight:800;color:#F4C400;}' +
      '.tkt-advance{width:100%;min-height:56px;border:0;border-radius:20px;background:#F4C400;color:#071F2B;font-family:Outfit,sans-serif;font-size:1.05rem;font-weight:800;padding:0.95rem 1rem;cursor:pointer;transition:transform .18s ease,box-shadow .18s ease;}' +
      '.tkt-advance:hover{transform:translateY(-1px);box-shadow:0 14px 32px rgba(0,0,0,0.45);}' +
      '.tkt-note{font-size:0.82rem;color:#D8C7A1;margin:0.9rem 0 0 0;}' +
      '.tkt-close:focus-visible,.tkt-step:focus-visible,.tkt-advance:focus-visible{outline:3px solid #F4C400;outline-offset:3px;}' +
      '@media (max-width:480px){.tkt-card{padding:2rem 1.25rem 1.5rem;}.tkt-count{min-width:108px;font-size:1.35rem;}.tkt-title{font-size:1.45rem;}}' +
      '@media (prefers-reduced-motion:reduce){.tkt-overlay,.tkt-card{animation:none;}.tkt-close,.tkt-step,.tkt-advance{transition:none;}}';
    document.head.appendChild(st);
  }

  function currentTicketCount() {
    try {
      var st = window.BC_SALE_STATE ? window.BC_SALE_STATE.getState() : {};
      return window.BC_SALE_STATE && window.BC_SALE_STATE.ticketCount ? window.BC_SALE_STATE.ticketCount(st) : 1;
    } catch (e) { return 1; }
  }

  function paintTicketModal() {
    if (!ticketModalEl) return;
    var n = currentTicketCount();
    var val = ticketModalEl.querySelector('#tkt-count-val');
    var minus = ticketModalEl.querySelector('#tkt-minus');
    var plus = ticketModalEl.querySelector('#tkt-plus');
    var adv = ticketModalEl.querySelector('#tkt-advance');
    if (val) val.textContent = n + (n === 1 ? ' ingresso' : ' ingressos');
    if (minus) minus.disabled = n <= 1;
    if (plus) plus.disabled = n >= ticketModalMax;
    if (adv) adv.textContent = 'Avançar com ' + n + (n === 1 ? ' ingresso' : ' ingressos') + ' →';
  }

  function setTicketCount(next) {
    var n = Math.max(1, Math.min(ticketModalMax, next));
    if (window.BC_SALE_STATE) window.BC_SALE_STATE.saveState({ ticketCount: n });
    paintTicketModal();
  }

  function closeTicketModal() {
    if (ticketModalEl && ticketModalEl.parentNode) ticketModalEl.parentNode.removeChild(ticketModalEl);
    ticketModalEl = null;
    ticketModalDest = null;
    if (ticketModalEscHandler) {
      document.removeEventListener('keydown', ticketModalEscHandler);
      ticketModalEscHandler = null;
    }
  }

  function openTicketModal(codigo, destUrl) {
    if (!window.BC_SALE_STATE) { window.location.href = destUrl; return; }
    closeTicketModal();
    ensureTicketModalStyle();
    ticketModalDest = destUrl;
    var nome = codigo, preco = '';
    try {
      var f = window.Catalog && window.Catalog.formato ? window.Catalog.formato(codigo) : null;
      if (f) {
        nome = f.nome || codigo;
        preco = window.Catalog.preco ? window.Catalog.preco(f) : '';
      }
    } catch (e) {}
    var overlay = document.createElement('div');
    overlay.className = 'tkt-overlay';
    overlay.id = 'tkt-overlay';
    overlay.innerHTML =
      '<div class="tkt-card" role="dialog" aria-modal="true" aria-label="Quantos ingressos?">' +
        '<button type="button" class="tkt-close" id="tkt-close" aria-label="Fechar">✕</button>' +
        '<div class="tkt-icon"><svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="#F4C400" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 9V7a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v2a2.5 2.5 0 0 0 0 5v2a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-2a2.5 2.5 0 0 0 0-5z"/><path d="M13 5v2M13 11v2M13 17v2"/></svg></div>' +
        '<p class="tkt-eyebrow">Sua viagem</p>' +
        '<h2 class="tkt-title">Quantos ingressos?</h2>' +
        '<p class="tkt-pkg">' + esc(nome) + (preco ? ' · ' + esc(preco) + ' por pessoa' : '') + '</p>' +
        '<div class="tkt-stepper">' +
          '<button type="button" class="tkt-step" id="tkt-minus" aria-label="Menos um ingresso">−</button>' +
          '<span class="tkt-count" id="tkt-count-val">1 ingresso</span>' +
          '<button type="button" class="tkt-step" id="tkt-plus" aria-label="Mais um ingresso">+</button>' +
        '</div>' +
        '<button type="button" class="tkt-advance" id="tkt-advance">Avançar com 1 ingresso →</button>' +
        '<p class="tkt-note">O total com os ingressos aparece na próxima tela.</p>' +
      '</div>';
    document.body.appendChild(overlay);
    ticketModalEl = overlay;
    overlay.addEventListener('click', function (e) { if (e.target === overlay) closeTicketModal(); });
    var closeBtn = overlay.querySelector('#tkt-close');
    if (closeBtn) closeBtn.addEventListener('click', closeTicketModal);
    var minusBtn = overlay.querySelector('#tkt-minus');
    var plusBtn = overlay.querySelector('#tkt-plus');
    if (minusBtn) minusBtn.addEventListener('click', function () { setTicketCount(currentTicketCount() - 1); });
    if (plusBtn) plusBtn.addEventListener('click', function () { setTicketCount(currentTicketCount() + 1); });
    var advBtn = overlay.querySelector('#tkt-advance');
    if (advBtn) advBtn.addEventListener('click', function () {
      var dest = ticketModalDest;
      closeTicketModal();
      if (!dest) return;
      if (window.BC_SOFT_NAV && typeof window.BC_SOFT_NAV.navigate === 'function') window.BC_SOFT_NAV.navigate(dest);
      else window.location.href = dest;
    });
    ticketModalEscHandler = function (e) { if (e && e.key === 'Escape') closeTicketModal(); };
    document.addEventListener('keydown', ticketModalEscHandler);
    paintTicketModal();
  }

function init(root, dados) {
    if (window.Reveal && window.Reveal.init) window.Reveal.init(root);
    if (window.BC_CHECKOUT_AUDIO && typeof window.BC_CHECKOUT_AUDIO.mount === 'function') {
      if (document.getElementById('flow-audio-slot')) {
        window.BC_CHECKOUT_AUDIO.mount('flow-audio-slot');
      }
    }
    initAberturaVideo(root);
    initComoFunciona(root);

    /* --- Modal de quantidade de ingressos (07/12/2026, multi-ingressos) ---
       Clicar num pacote abre o modal no centro da tela; só depois de
       escolher a quantidade a pessoa avança para a hospedagem ou os
       adicionais. Links com ?pacote= são as escolhas de pacote (cards,
       comparativo e abas do mobile); âncoras (#formatos) e links externos
       não passam por aqui. O ouvinte é na fase de CAPTURA e para a
       propagação: o soft-nav também escuta o clique no document e, se ele
       rodar primeiro, navega na hora (e no arquivo local, onde o fetch do
       soft-nav falha, ele recarrega a página) e o modal morre antes de
       aparecer. Aqui o clique do pacote nunca chega ao soft-nav; quem
       navega é o botão Avançar do modal, depois que o modal fecha. */
    if (!window.__bcTicketModalBound) {
      window.__bcTicketModalBound = true;
      document.addEventListener('click', function (e) {
        if (e.metaKey || e.ctrlKey || e.shiftKey) return;
        var a = e.target && e.target.closest ? e.target.closest('a[href*="?pacote="]') : null;
        if (!a) return;
        var href = a.getAttribute('href') || '';
        var m = href.match(/[?&]pacote=([^&#]+)/);
        if (!m) return;
        e.preventDefault();
        if (typeof e.stopPropagation === 'function') e.stopPropagation();
        openTicketModal(decodeURIComponent(m[1]), href);
      }, true);
    }

    /* --- Mosaico preguiçoso (conserto 3 da lentidão, 14/12/2026) ---
       Antes: as 45 miniaturas pré-carregavam na abertura (1,09 MB no
       mobile, 2,71 MB no desktop) competindo com hero e vídeo, e as
       fotos ainda nasciam eager. Agora nada do mosaico baixa até a
       seção chegar a 800px da tela; aí src/srcset entram de uma vez,
       antes da animação de entrada (350px), sem buraco visual. */
    var secMosaicoLazy = root.querySelector('#mosaico');
    if (secMosaicoLazy) {
      var loadMosaicoPhotos = function () {
        secMosaicoLazy.querySelectorAll('source[data-srcset]').forEach(function (s) {
          s.srcset = s.getAttribute('data-srcset');
          s.removeAttribute('data-srcset');
        });
        secMosaicoLazy.querySelectorAll('img.mosaico-img[data-src]').forEach(function (img) {
          img.src = img.getAttribute('data-src');
          img.removeAttribute('data-src');
        });
      };
      if (window.IntersectionObserver) {
        var mosaicoObs = new IntersectionObserver(function (entries) {
          if (entries.some(function (e) { return e.isIntersecting; })) {
            mosaicoObs.disconnect();
            loadMosaicoPhotos();
          }
        }, { rootMargin: '800px 0px 800px 0px' });
        mosaicoObs.observe(secMosaicoLazy);
      } else {
        loadMosaicoPhotos();
      }
    }

    /* --- Intersection Observer para ativação de animações de entrada --- */
    if (window.IntersectionObserver) {
      var animObs = new IntersectionObserver(function (entries) {
        entries.forEach(function (entry) {
          if (entry.isIntersecting) {
            entry.target.classList.add('is-visible');
          }
        });
      }, { threshold: 0.05, rootMargin: '350px 0px 350px 0px' });

      var secMosaico = root.querySelector('#mosaico');
      var secDepoimentos = root.querySelector('#depoimentos');
      if (secMosaico) animObs.observe(secMosaico);
      if (secDepoimentos) animObs.observe(secDepoimentos);

      var secHero = root.querySelector('#abertura');
      var heroLogoStage = root.querySelector('.hero-logo-stage');
      if (secHero && heroLogoStage) {
        var heroLogoObs = new IntersectionObserver(function (entries) {
          entries.forEach(function (entry) {
            heroLogoStage.classList.toggle('is-paused', !entry.isIntersecting);
          });
        }, { threshold: 0.01 });
        heroLogoObs.observe(secHero);
      }
    }

    /* --- Parallax e profundidade editorial no Mosaico Fotográfico --- */
    var suave = !(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
    var mosaicoSec = root.querySelector('#mosaico');
    if (mosaicoSec && suave) {
      var leftFlank = mosaicoSec.querySelector('#mosaicoLeft');
      var rightFlank = mosaicoSec.querySelector('#mosaicoRight');
      var centerTop = mosaicoSec.querySelector('.mosaico-center-row--top');
      var centerBottom = mosaicoSec.querySelector('.mosaico-center-row--bottom');

      var handleMosaicoScroll = function () {
        if (window.innerWidth <= 768) return;
        var rect = mosaicoSec.getBoundingClientRect();
        var winH = window.innerHeight;
        if (rect.top < winH && rect.bottom > 0) {
          var progress = (winH - rect.top) / (winH + rect.height);
          var shift = (progress - 0.5) * 36;
          if (leftFlank) leftFlank.style.transform = 'translateY(' + (shift * 0.45).toFixed(1) + 'px)';
          if (rightFlank) rightFlank.style.transform = 'translateY(' + (-shift * 0.45).toFixed(1) + 'px)';
          if (centerTop) centerTop.style.transform = 'translateY(' + (shift * 0.2).toFixed(1) + 'px)';
          if (centerBottom) centerBottom.style.transform = 'translateY(' + (-shift * 0.2).toFixed(1) + 'px)';
        }
      };
      window.addEventListener('scroll', handleMosaicoScroll, { passive: true });
      handleMosaicoScroll();
    }
    root.addEventListener('click', function (e) {
      var a = e.target.closest ? e.target.closest('a[href^="#"]') : null;
      if (!a) return;
      var id = a.getAttribute('href');
      if (!id || id === '#') return;
      var alvo = document.querySelector(id);
      if (!alvo) return;
      e.preventDefault();
      alvo.scrollIntoView({ behavior: suave ? 'smooth' : 'auto', block: 'start' });
      if (history.replaceState) history.replaceState(null, '', id);
    });

    /* --- B16: Controle de expansão de inclusões dos pacotes (+) --- */
    Array.prototype.forEach.call(root.querySelectorAll('[data-pkg-toggle]'), function (btn) {
      btn.addEventListener('click', function (e) {
        e.stopPropagation();
        var cod = btn.dataset.pkgToggle;
        var det = document.getElementById('pkgdetail-' + cod);
        var card = btn.closest('.pkg-card');
        if (!det) return;
        var aberto = btn.getAttribute('aria-expanded') === 'true';
        btn.setAttribute('aria-expanded', aberto ? 'false' : 'true');
        det.hidden = aberto;
        if (card) card.classList.toggle('is-expanded', !aberto);
        var txtEl = btn.querySelector('.pkg-expand-txt');
        var icoEl = btn.querySelector('.pkg-expand-ico');
        if (txtEl) txtEl.textContent = aberto ? 'Ver o que está incluído' : 'Ocultar detalhes';
        if (icoEl) icoEl.textContent = aberto ? '+' : '✕';
      });
    });

    /* --- B17: Abas interativas do comparativo mobile --- */
    Array.prototype.forEach.call(root.querySelectorAll('[data-cmp-tab]'), function (tabBtn) {
      tabBtn.addEventListener('click', function () {
        var cod = tabBtn.dataset.cmpTab;
        var parentWrap = tabBtn.closest('.cmp-mobile-wrap');
        if (!parentWrap) return;

        Array.prototype.forEach.call(parentWrap.querySelectorAll('.cmp-m-tab'), function (t) {
          t.classList.remove('is-active');
          t.setAttribute('aria-selected', 'false');
        });
        tabBtn.classList.add('is-active');
        tabBtn.setAttribute('aria-selected', 'true');

        Array.prototype.forEach.call(parentWrap.querySelectorAll('.cmp-m-panel'), function (p) {
          p.classList.remove('is-active');
          p.hidden = true;
        });

        var targetPanel = parentWrap.querySelector('#cmp-m-panel-' + cod);
        if (targetPanel) {
          targetPanel.classList.add('is-active');
          targetPanel.hidden = false;
        }
      });
    });

    /* --- B15: modal de vídeo teatral + esteira de depoimentos --- */
    var theaterModal = document.getElementById('videoTheaterModal');
    var theaterIframe = document.getElementById('theaterIframe');
    var theaterTag = document.getElementById('theaterTag');
    var theaterAuthor = document.getElementById('theaterAuthor');
    var theaterQuote = document.getElementById('theaterQuote');
    var currentVideoIdx = 0;

    function getDepoimentosList() {
      return (dados && dados.depoimentos) || (window.BC_CATALOG && window.BC_CATALOG.depoimentos) || [];
    }

    function openVideoModal(index) {
      var list = getDepoimentosList();
      if (!list.length) return;
      currentVideoIdx = index;
      var item = list[currentVideoIdx];
      var modal = document.getElementById('videoTheaterModal');
      var iframe = document.getElementById('theaterIframe');
      var tagEl = document.getElementById('theaterTag');
      var authorEl = document.getElementById('theaterAuthor');
      var quoteEl = document.getElementById('theaterQuote');

      if (!item || !modal || !iframe) return;

      iframe.src = 'https://www.youtube.com/embed/' + item.id + '?autoplay=1&rel=0&modestbranding=1&playsinline=1&enablejsapi=1';
      if (tagEl) tagEl.textContent = item.badge || item.tag || '';
      if (authorEl) authorEl.textContent = item.autor || item.author || '';
      if (quoteEl) quoteEl.textContent = '“' + (item.frase || item.quote) + '”';

      modal.classList.add('is-active');
      document.body.classList.add('lb-open');

      if (window.pauseRadioGlobal) {
        try { window.pauseRadioGlobal(); } catch (err) {}
      }
      if (window.BC_CHECKOUT_AUDIO && typeof window.BC_CHECKOUT_AUDIO.pause === 'function') {
        try { window.BC_CHECKOUT_AUDIO.pause(); } catch (err) {}
      }
    }

    function closeVideoModal() {
      var modal = document.getElementById('videoTheaterModal');
      var iframe = document.getElementById('theaterIframe');
      if (iframe) iframe.src = '';
      if (modal) modal.classList.remove('is-active');
      document.body.classList.remove('lb-open');
    }

    function changeTheaterVideo(dir) {
      var list = getDepoimentosList();
      if (!list.length) return;
      currentVideoIdx += dir;
      if (currentVideoIdx < 0) currentVideoIdx = list.length - 1;
      if (currentVideoIdx >= list.length) currentVideoIdx = 0;
      openVideoModal(currentVideoIdx);
    }

    window.openVideoModal = openVideoModal;
    window.closeVideoModal = closeVideoModal;
    window.changeTheaterVideo = changeTheaterVideo;

    if (theaterModal) {
      theaterModal.addEventListener('click', function (e) {
        if (e.target === theaterModal) closeVideoModal();
      });
      var theaterDialog = theaterModal.querySelector('.theater-dialog');
      if (theaterDialog) {
        theaterDialog.addEventListener('click', function (e) {
          e.stopPropagation();
        });
      }
      var closeBtn = document.getElementById('theaterCloseBtn');
      if (closeBtn) {
        closeBtn.addEventListener('click', function (e) {
          e.stopPropagation();
          closeVideoModal();
        });
      }
      var prevBtn = document.getElementById('theaterPrevBtn');
      if (prevBtn) {
        prevBtn.addEventListener('click', function (e) {
          e.stopPropagation();
          changeTheaterVideo(-1);
        });
      }
      var nextBtn = document.getElementById('theaterNextBtn');
      if (nextBtn) {
        nextBtn.addEventListener('click', function (e) {
          e.stopPropagation();
          changeTheaterVideo(1);
        });
      }

      document.addEventListener('keydown', function (e) {
        if (!theaterModal.classList.contains('is-active')) return;
        if (e.key === 'Escape') closeVideoModal();
        if (e.key === 'ArrowLeft') changeTheaterVideo(-1);
        if (e.key === 'ArrowRight') changeTheaterVideo(1);
      });
    }

    /* Arraste livre no Desktop (drag-to-scroll) com PointerEvents e liberação garantida */
    var scroller = root.querySelector('.testimonials-scroller-wrap');
    if (scroller) {
      var isDragging = false;
      var activePointerId = null;
      var startX = 0;
      var scrollLeftStart = 0;
      var hasDragged = false;

      scroller.addEventListener('dragstart', function (e) {
        e.preventDefault();
      });

      function endDrag() {
        if (!isDragging && activePointerId === null) return;
        isDragging = false;
        activePointerId = null;
        scroller.classList.remove('is-dragging');
        if (hasDragged) {
          setTimeout(function () { hasDragged = false; }, 100);
        }
      }

      scroller.addEventListener('pointerdown', function (e) {
        if (e.pointerType === 'mouse' && e.button !== 0) return;
        if (e.pointerType === 'touch') return;
        isDragging = true;
        activePointerId = e.pointerId;
        hasDragged = false;
        startX = e.clientX;
        scrollLeftStart = scroller.scrollLeft;
      });

      window.addEventListener('pointermove', function (e) {
        if (!isDragging || e.pointerId !== activePointerId) return;
        var dx = e.clientX - startX;
        if (Math.abs(dx) > 6) {
          hasDragged = true;
          scroller.classList.add('is-dragging');
        }
        if (hasDragged) {
          e.preventDefault();
          scroller.scrollLeft = scrollLeftStart - (dx * 1.4);
        }
      }, { passive: false });

      window.addEventListener('pointerup', function (e) {
        if (e.pointerId === activePointerId) endDrag();
      });
      window.addEventListener('pointercancel', endDrag);
      window.addEventListener('blur', endDrag);

      var depCards = scroller.querySelectorAll('.video-cover-card');
      Array.prototype.forEach.call(depCards, function (card) {
        card.addEventListener('click', function (e) {
          if (hasDragged) {
            e.stopImmediatePropagation();
            e.preventDefault();
            return;
          }
        }, true);
        card.addEventListener('keydown', function (e) {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            var idx = parseInt(card.getAttribute('data-dep-index'), 10);
            if (!isNaN(idx)) openVideoModal(idx);
          }
        });
      });
    }
  }

  // Execução imediata no primeiro ciclo caso o elemento #app já exista no DOM
  if (typeof document !== 'undefined' && document.body && document.body.dataset.page === 'home') {
    var rootEl = document.getElementById('app');
    if (rootEl && !rootEl.hasChildNodes()) {
      render(rootEl);
    }
  }

  return { render: render, init: init };
})();
