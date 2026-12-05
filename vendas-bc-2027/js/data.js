/* ============================================================
   CATÁLOGO — Bachatas do Caribe 2027
   ------------------------------------------------------------
   Fonte de verdade dos dados comerciais e de conteúdo da Página 1.
   Nenhum preço é escrito no HTML: tudo aqui é consumido por JS.

   Quando o contrato de leitura do Supabase entrar, esta camada
   passa a ser reidratada pelo catálogo remoto (ver js/catalog.js),
   com o mesmo formato de dados. Nada mais precisa mudar.
   ============================================================ */
(function () {
  'use strict';

  /* ---------------------------------------------------------
     EVENTO
     --------------------------------------------------------- */
  var EVENTO = {
    nome: 'Bachatas do Caribe 2027',
    datas: '14 a 16 de maio de 2027',
    dataCurta: '14–16 MAIO 2027',
    local: 'Araçatiba, Ilha Grande, Angra dos Reis/RJ',
    localCurto: 'Araçatiba · Ilha Grande · Angra dos Reis · RJ',
    localSimples: 'Araçatiba · Ilha Grande · RJ',
    etiquetaHero: 'O Paraíso te chama',
    etiquetaConvite: '14–16 DE MAIO DE 2027 · ARAÇATIBA · ILHA GRANDE · RJ',
    manifesto: 'O que você leva da vida e da ilha, foi o quanto você viveu cada momento',
    manifestoEyebrow: 'MAIS DO QUE UMA VIAGEM',
    manifestoLinha1: 'O que você leva da vida e da ilha,',
    manifestoLinha2: 'foi o quanto você viveu cada momento',
    manifestoDestaque: 'viveu',
    manifestoLead: 'Você pode chegar pela bachata, pela vontade de conhecer a ilha ou simplesmente pelo desejo de viver algo novo. O importante é estar aberto ao que essa experiência pode proporcionar.',
    manifestoPills: [
      'A ilha aproxima.',
      'A música conecta.',
      'As histórias ficam.'
    ],
    precoEntrada: 650,
    precoEntradaRotulo: 'A partir de R$ 650 por pessoa',
    precoEntradaRotuloCurto: 'Formatos a partir de R$ 650'
  };

  /* ---------------------------------------------------------
     COMPONENTES DO CATÁLOGO
     Cada item tem: chave, rótulo, descrição, o que o formato
     inclui, se é exclusivo, se é opcional e o valor avulso.
     'incluso' = array de códigos de formato que incluem o item.
     --------------------------------------------------------- */
  var ITENS = [
    {
      chave: 'onibus', rotulo: 'Ônibus de ida e volta', curto: 'Ônibus',
      descricao: 'O transporte rodoviário de ida e volta conecta o grupo à experiência, com saídas de São Paulo e do Rio de Janeiro.',
      incluso: ['experience', 'confort', 'essencial'],
      opcional: true, avulso: 300, avulsoRotulo: 'R$ 300',
      icone: 'logos/onibus.png'
    },
    {
      chave: 'flexboat', rotulo: 'Flexboat de ida e volta', curto: 'Flexboat',
      descricao: 'A travessia marítima leva o grupo até Araçatiba e marca a entrada em um cenário completamente diferente da rotina.',
      incluso: ['experience', 'confort', 'essencial'],
      opcional: false, avulso: null, avulsoRotulo: null, comercializavel: false,
      icone: 'logos/iate.png'
    },
    {
      chave: 'hospedagem', rotulo: 'Hospedagem com café da manhã', curto: 'Hospedagem',
      descricao: 'Pousadas com tarifas homologadas pela curadoria do festival. O café da manhã está incluído.',
      incluso: ['experience', 'confort'],
      opcional: false, avulso: null, avulsoRotulo: null,
      icone: 'logos/logo-rota-latina-emblema.png'
    },
    {
      chave: 'refeicoes', rotulo: 'Pacote de refeições: almoço e jantar', curto: 'Refeições',
      descricao: 'O pacote de refeições contempla almoço e jantar durante a experiência. O café da manhã já está incluído na hospedagem.',
      incluso: ['experience'],
      opcional: true, avulso: 370, avulsoRotulo: 'R$ 370',
      icone: 'logos/icone Bachatas do Caribe.png'
    },
    {
      chave: 'aulas', rotulo: 'Aulas de bachata', curto: 'Aulas',
      descricao: 'Aulas de bachata do zero ao avançado, em workshop que permite aprender, praticar e compartilhar.',
      incluso: ['experience', 'confort', 'essencial', 'monte'],
      opcional: false, avulso: null,
      icone: null
    },
    {
      chave: 'festas', rotulo: 'Festas de sexta e sábado', curto: 'Bailes',
      descricao: 'Música, dança e convivência durante as duas noites do evento.',
      incluso: ['experience', 'confort', 'essencial', 'monte'],
      opcional: false, avulso: null,
      icone: null
    },
    {
      chave: 'escuna', rotulo: 'Passeio de escuna com caipirinha', curto: 'Escuna',
      descricao: 'O passeio de domingo pelo mar, com caipirinha a bordo e paradas para banho.',
      incluso: ['experience', 'confort', 'essencial'],
      opcional: false, avulso: null, avulsoRotulo: null, comercializavel: false,
      icone: null
    },
    {
      chave: 'almocoEscuna', rotulo: 'Almoço durante o passeio de escuna', curto: 'Almoço na escuna',
      descricao: 'Almoço servido durante o passeio de domingo, incluído com exclusividade no Experience.',
      incluso: ['experience'],
      opcional: false, avulso: null, avulsoRotulo: null, comercializavel: false,
      icone: null
    },
    {
      chave: 'agua', rotulo: 'Water Bike ou caiaque', curto: 'Atividades aquáticas',
      descricao: 'Opções para aproveitar o cenário de Araçatiba sobre a água, conforme disponibilidade.',
      incluso: ['experience'],
      opcional: true, avulso: 70, avulsoRotulo: 'R$ 70 cada · R$ 140 ambas',
      icone: null
    }
  ];

  /* ---------------------------------------------------------
     FORMATOS
     --------------------------------------------------------- */
  var FORMATOS = [
    {
      codigo: 'experience', nome: 'Experience', preco: 1967,
      imagem: 'BC/fotos/2025/escuna/Bachatas do Caribe-742 (convert.io).jpg',
      tagline: 'A experiência mais completa do evento.',
      badge: 'A experiência mais completa', destaque: true, ordem: 1,
      descricao: 'Para quem quer aproveitar a viagem com o máximo de serviços já reunidos em um só formato. Hospedagem, refeições, transporte, aulas, bailes e experiências no mar fazem parte dessa escolha.',
      tituloInclusoes: 'Sua experiência inclui:',
      inclusoesFinais: [
        'Ônibus de ida e volta.',
        'Flexboat de ida e volta.',
        'Hospedagem de sexta a domingo com café da manhã.',
        'Aulas de bachata.',
        'Festas de sexta e sábado.',
        'Pacote de refeições: almoço e jantar.',
        'Passeio de escuna com caipirinha.',
        'Almoço durante o passeio de escuna.',
        'Uma opção de atividade aquática: Water Bike ou caiaque.'
      ]
    },
    {
      codigo: 'confort', nome: 'Confort', preco: 1571,
      imagem: 'BC/fotos/2025/escuna/Bachatas do Caribe-796 (convert.io).jpg',
      tagline: 'Conforto e praticidade para curtir.',
      badge: null, destaque: false, ordem: 2,
      descricao: 'Para quem quer viajar com transporte, hospedagem e café da manhã já organizados, aproveitar as aulas, os dois bailes e o passeio de escuna, deixando refeições e atividades aquáticas como escolhas adicionais.',
      tituloInclusoes: 'Sua experiência inclui:',
      inclusoesFinais: [
        'Ônibus de ida e volta.',
        'Flexboat de ida e volta.',
        'Hospedagem com café da manhã.',
        'Aulas de bachata.',
        'Festas de sexta e sábado.',
        'Passeio de escuna com caipirinha.'
      ],
      tituloOpcionais: 'Complete sua experiência:',
      opcionaisFinais: [
        'Pacote de refeições: almoço e jantar.',
        'Opção de atividade aquática: Water Bike ou caiaque.'
      ]
    },
    {
      codigo: 'essencial', nome: 'Essencial', preco: 1180,
      imagem: 'BC/fotos/2025/escuna/Bachatas do Caribe-665 (convert.io).jpg',
      tagline: 'O essencial para viver o evento.',
      badge: null, destaque: false, ordem: 3,
      descricao: 'Para quem prefere cuidar da própria hospedagem e alimentação, mas quer garantir os principais momentos do evento: transporte, travessia, aulas, bailes e passeio de escuna.',
      tituloInclusoes: 'Sua experiência inclui:',
      inclusoesFinais: [
        'Ônibus de ida e volta.',
        'Flexboat de ida e volta.',
        'Aulas de bachata.',
        'Festas de sexta e sábado.',
        'Passeio de escuna com caipirinha.'
      ],
      tituloOpcionais: 'Acrescente o que desejar:',
      opcionaisFinais: [
        'Hospedagem com café da manhã.',
        'Pacote de refeições: almoço e jantar.',
        'Opção de atividade aquática: Water Bike ou caiaque.'
      ]
    },
    {
      codigo: 'monte', nome: 'Monte seu pacote', preco: 650,
      imagem: 'BC/fotos/2025/sabado/Bachatas do Caribe-416 (convert.io).jpg',
      precoRotulo: 'A partir de R$ 650', precoMinimo: true,
      tagline: 'Você monta a sua experiência.',
      badge: 'Mais liberdade para escolher', destaque: false, ordem: 4, flexivel: true,
      descricao: 'Prefere decidir cada detalhe da viagem? Comece pela base do evento, com as aulas de bachata e os dois bailes, e escolha os serviços adicionais de acordo com o que deseja viver na ilha.',
      tituloInclusoes: 'Sua base inclui:',
      inclusoesFinais: [
        'Aulas de bachata.',
        'Festas de sexta e sábado.'
      ],
      tituloOpcionais: 'Você pode acrescentar:',
      opcionaisFinais: [
        'Ônibus de ida e volta.',
        'Flexboat de ida e volta.',
        'Hospedagem com café da manhã.',
        'Pacote de refeições: almoço e jantar.',
        'Passeio de escuna com caipirinha.',
        'Opção de atividade aquática: Water Bike ou caiaque.'
      ]
    }
  ];

  /* ---------------------------------------------------------
     JORNADA — três dias de experiência
     --------------------------------------------------------- */
  var JORNADA = [
    {
      dia: 'Sexta-feira', rotulo: 'A chegada',
      titulo: 'O começo de tudo.',
      resumo: 'A viagem começa com o encontro do grupo e a chegada a Araçatiba. É hora de conhecer o lugar, se acomodar, aproveitar a ilha e entrar no clima do fim de semana.',
      itens: [
        'Chegada e acolhimento do grupo.',
        'Hospedagem e reconhecimento do local.',
        'Almoço.',
        'Aulas de bachata.',
        'Pizza, convivência e festa à noite.'
      ],
      midia: 'BC/fotos/2024/bc ilha grande/bachatas do caribe primeira edicao (1).jpg',
      midiaAlt: 'Grupo de participantes do Bachatas do Caribe se conhecendo'
    },
    {
      dia: 'Sábado', rotulo: 'A ilha no seu ritmo',
      titulo: 'Um dia para aproveitar cada possibilidade.',
      resumo: 'Entre as aulas, as praias e o tempo livre, você escolhe como aproveitar o dia. Quando a noite chega, a música reúne novamente o grupo para mais um baile.',
      itens: [
        'Aulas de bachata.',
        'Tempo livre.',
        'Praias e atividades aquáticas.',
        'Festa à noite.'
      ],
      midia: 'BC/fotos/2026/sabado/20260516_104926.jpg',
      midiaAlt: 'Aula de bachata em grupo no pavilhão de madeira'
    },
    {
      dia: 'Domingo', rotulo: 'O mar como despedida',
      titulo: 'Um último dia para guardar na memória.',
      resumo: 'O domingo reserva um dos momentos especiais da viagem: o passeio de escuna. Um dia para navegar, conhecer as paisagens da região, aproveitar as paradas e compartilhar os últimos momentos dessa experiência.',
      itens: [
        'Passeio de escuna.',
        'Lagoa Verde e praias.',
        'Almoço.',
        'Retorno e despedidas.'
      ],
      midia: 'BC/fotos/2025/escuna/Bachatas do Caribe-618 (convert.io).jpg',
      midiaAlt: 'Veleiro de escuna ancorado ao largo da ilha'
    }
  ];

  /* ---------------------------------------------------------
     SERVIÇOS — os oito blocos de experiência
     --------------------------------------------------------- */
  var SERVICOS = [
    {
      chave: 'onibus', bloco: 'transporte', eyebrow: 'A VIAGEM COMEÇA ANTES DA ILHA',
      titulo: 'Você não precisa organizar essa viagem sozinho.',
      texto: 'O transporte rodoviário de ida e volta conecta o grupo à experiência, com saídas de São Paulo e do Rio de Janeiro.\n\nÉ uma maneira prática de iniciar a viagem, encontrar outros participantes e seguir em direção a Ilha Grande.',
      preco: null, precoRotulo: null,
      item: 'onibus', icone: 'logos/onibus.png',
      midia: 'desktop/aracatiba.mp4', midiaTipo: 'video',
      midiaAlt: 'Chegada de barco à praia de Araçatiba',
      tags: ['Saída de São Paulo.', 'Saída do Rio de Janeiro.', 'Transporte incluído nos formatos Experience, Confort e Essencial.'],
      cta: 'Ver as opções de pacote',
      honesto: 'Não há fotografia de ônibus no acervo. A rota é mostrada esquematicamente.',
      legendaMapa: 'Rota esquemática até Araçatiba.'
    },
    {
      chave: 'flexboat', bloco: 'flexboat', eyebrow: 'A TRAVESSIA',
      titulo: 'É quando o continente fica para trás e a ilha se aproxima.',
      texto: 'Depois do trajeto rodoviário, chega o momento de seguir pelo mar. A travessia de flexboat leva o grupo até Araçatiba e marca a entrada em um cenário completamente diferente da rotina.\n\nA paisagem muda, o ritmo desacelera e a experiência começa a ganhar forma.',
      preco: null, precoRotulo: null,
      item: 'flexboat', icone: 'logos/iate.png',
      midia: 'desktop/aracatiba.mp4', midiaTipo: 'video',
      midiaAlt: 'A vila de Araçatiba à beira-mar, vista do mar',
      cta: 'Incluir a travessia no meu pacote',
      cards: [
        { n: '01', titulo: 'A travessia', texto: 'Ônibus e estrada ficam para trás. É hora de seguir pelo mar em direção a Araçatiba.' },
        { n: '02', titulo: 'A chegada', texto: 'A primeira aproximação da ilha, as paisagens de Angra e a chegada ao destino que será nosso ponto de encontro durante o evento.' },
        { n: '03', titulo: 'O início da experiência', texto: 'Chegada a Araçatiba, acomodação e tempo para conhecer o entorno e aproveitar o primeiro dia.' }
      ],
      honesto: 'Não há fotografia de flexboat no acervo. Usamos a chegada real à vila como imagem da travessia.'
    },
    {
      chave: 'hospedagem', bloco: 'hospedagem', eyebrow: 'ONDE VOCÊ VAI FICAR',
      titulo: 'Seu descanso também faz parte da experiência.',
      texto: 'Depois de um dia de passeios, praia e dança, ter um lugar confortável para descansar faz toda a diferença.<br><br>O Bachatas do Caribe trabalha com duas categorias de hospedagem parceira: Partner e Plus. Os formatos Experience e Confort incluem hospedagem, com café da manhã.',
      preco: null, precoRotulo: null,
      item: 'hospedagem', icone: 'logos/logo-rota-latina-emblema.png',
      midia: 'desktop/vila do abraão.jpg', midiaTipo: 'image',
      midiaAlt: 'Rua da vila do Abraão com a igreja e as casas coloridas',
      tags: ['Pousadas Partner', 'Pousadas Plus', 'Café da manhã incluído'],
      cardPartner: 'Uma categoria de hospedagem com subsídio da Rota Latina incluído no pacote, respeitando as condições e regras de acomodação.',
      cardPlus: 'Uma categoria com outras opções de hospedagem. A Rota Latina repassa o subsídio do pacote e o hóspede assume a diferença, conforme a acomodação escolhida.',
      informacaoImportante: 'O subsídio da organização é aplicado no pacote e varia conforme a acomodação. As tarifas finais dependem da pousada, do quarto e da ocupação.',
      precoAvulsoRotulo: null,
      avisoTarifaPendente: 'As tarifas e opções de quartos estão em confirmação com as pousadas parceiras. Os valores definitivos serão apresentados assim que forem validados.',
      ctaPendente: 'Opções de hospedagem em confirmação',
      ctaLiberado: 'Consultar opções de hospedagem',
      honesto: 'Não há fotografia de quarto no acervo. Mostramos o entorno real da vila.'
    },
    {
      chave: 'refeicoes', bloco: 'alimentacao', eyebrow: 'SABORES DA VIAGEM',
      titulo: 'Mais tempo aproveitando a ilha. Menos coisas para organizar.',
      texto: 'Uma viagem fica ainda melhor quando você pode aproveitar o dia sem precisar planejar cada refeição.<br><br>O pacote de refeições do Bachatas do Caribe contempla almoço e jantar durante a experiência. O café da manhã já está incluído na hospedagem.',
      preco: null, precoRotulo: null,
      item: 'refeicoes', icone: null,
      midia: 'desktop/desktop-drone-restaurante-ilha-grande.mp4', midiaTipo: 'video',
      midiaAlt: 'Vista aérea da praia e da estrutura de restaurantes da ilha',
      cta: 'Quero incluir as refeições',
      momentos: [
        { n: '01', t: 'Café da manhã', d: 'Comece o dia com o café da manhã oferecido pela pousada, quando sua hospedagem estiver incluída.', state: 'hospedagem' },
        { n: '02', t: 'Almoço', d: 'Uma das refeições contempladas no pacote completo de alimentação.', state: 'incluso' },
        { n: '03', t: 'Jantar', d: 'Mais praticidade para aproveitar os momentos da viagem.', state: 'incluso' }
      ],
      honesto: 'Sem cardápio ou horários — só o que está confirmado.'
    },
    {
      chave: 'aulas', bloco: 'aulas', eyebrow: 'A DANÇA FAZ PARTE DO ENCONTRO',
      titulo: 'Nunca dançou bachata? Você também tem lugar aqui.',
      texto: 'Não importa se você está dando os primeiros passos ou se já tem experiência na dança.<br><br>As aulas de bachata vão do zero ao avançado, em uma proposta de workshop que permite aprender, praticar e compartilhar a dança durante o evento.<br><br>Você não precisa chegar sabendo dançar. E não precisa trazer um par. A experiência também é uma oportunidade de conhecer pessoas e se conectar por meio da música.',
      preco: null, precoRotulo: null,
      item: 'aulas', icone: null,
      midia: 'BC/fotos/2025/sabado/Bachatas do Caribe-384 (convert.io).jpg', midiaTipo: 'image',
      midiaAlt: 'Aula de bachata ao ar livre com o grupo em roda',
      niveis: [
        { n: '01', t: 'Do zero', d: 'para quem quer descobrir a bachata e começar a dançar.' },
        { n: '02', t: 'Iniciante', d: 'para desenvolver os primeiros movimentos e ganhar confiança.' },
        { n: '03', t: 'Intermediário', d: 'para ampliar o repertório e desenvolver a dança.' },
        { n: '04', t: 'Avançado', d: 'para quem já dança e deseja aprofundar sua experiência.' }
      ],
      fraseDestaque: 'A dança é um convite. Você não precisa saber tudo para começar.',
      cta: 'Conheça também as noites de baile'
    },
    {
      chave: 'festas', bloco: 'festas', eyebrow: 'QUANDO O DIA TERMINA, A MÚSICA CONTINUA',
      titulo: 'A ilha muda de ritmo quando chega a noite.',
      texto: 'Depois de aproveitar as praias, os passeios e as atividades do dia, chega a hora de encontrar o grupo novamente.<br><br>As noites de sexta e sábado são dedicadas à música, à dança e à convivência. A bachata tem seu espaço, mas a proposta é reunir pessoas que gostam de música, movimento e bons momentos.<br><br>Mesmo que você não dance, pode aproveitar o ambiente, conhecer gente nova e fazer parte da experiência.',
      preco: null, precoRotulo: null,
      item: 'festas', icone: null,
      midia: 'BC/fotos/2026/sabado/20260516_213711.jpg', midiaTipo: 'image',
      midiaAlt: 'Salão de festa com bandeiras e pista cheia',
      destaques: ['Baile de sexta-feira.', 'Baile de sábado.', 'Música e convivência durante as noites do evento.'],
      radioTitulo: 'Entre no clima do Caribe.',
      radioTexto: 'Conheça os ritmos disponíveis na rádio Rota Latina. Escolha o que deseja ouvir e entre no clima da viagem.',
      radioBtn: 'Ouvir rádio',
      cta: 'Veja os momentos das edições anteriores'
    },
    {
      chave: 'escuna', bloco: 'escuna', eyebrow: 'UM DOMINGO NO MAR',
      titulo: 'Imagine terminar a viagem navegando por esse cenário.',
      texto: 'O passeio de escuna é um dos grandes momentos do domingo. É a oportunidade de conhecer paisagens de Ilha Grande por outro ângulo, navegar pelas enseadas, aproveitar as paradas para banho e compartilhar o dia com o grupo.<br><br>Com caipirinha a bordo, o passeio transforma a despedida da viagem em mais uma experiência para guardar.',
      preco: null, precoRotulo: null,
      item: 'escuna', icone: null,
      midia: 'desktop/lagoa azul.mp4', midiaTipo: 'video',
      midiaAlt: 'Barcas ancoradas na água turquesa da Lagoa Azul',
      destaque: 'Passeio de escuna com caipirinha.',
      extras: [
        { titulo: 'Escuna', texto: 'O passeio está incluído em Experience, Confort e Essencial.' },
        { titulo: 'Almoço na escuna', texto: 'O almoço durante o passeio está incluído no Experience. Não anunciar esse almoço como adicional avulso.' }
      ],
      cta: 'Quero incluir o passeio'
    },
    {
      chave: 'agua', bloco: 'agua', eyebrow: 'MAIS FORMAS DE APROVEITAR O MAR',
      titulo: 'Aproveite a água no seu próprio ritmo.',
      texto: 'Para quem gosta de explorar o mar de um jeito diferente, Water Bike e caiaque são opções de atividade para aproveitar o cenário de Araçatiba e viver a ilha também sobre a água.<br><br>Você pode escolher uma das modalidades ou combinar as duas, conforme a disponibilidade.',
      preco: null, precoRotulo: null,
      item: 'agua', icone: null,
      midia: 'desktop/praia do aventureiro.mp4', midiaTipo: 'video',
      midiaAlt: 'Praia de águas turquesa com embarcações',
      opcoes: [
        { t: 'Water Bike', p: 'Atividade individual sobre a água' },
        { t: 'Caiaque', p: 'Passeio para explorar a enseada' },
        { t: 'As duas modalidades', p: 'Combine as atividades durante a viagem' }
      ],
      observacao: 'Atividades sujeitas à disponibilidade e confirmação no momento da contratação.',
      cta: 'Ver opções para minha viagem'
    }
  ];

  /* ---------------------------------------------------------
     GALERIA — momentos reais
     --------------------------------------------------------- */
  var GALERIA = [
    { src: 'desktop/ilha-grande-4.jpg', alt: 'Vista aérea da baía de Ilha Grande com ilhotas e barcos ancorados', grupo: 'Praias' },
    { src: 'BC/fotos/2026/sabado/20260516_104926.jpg', alt: 'Aula de bachata em grupo no pavilhão de madeira', grupo: 'Aulas' },
    { src: 'BC/fotos/2025/escuna/Bachatas do Caribe-618 (convert.io).jpg', alt: 'Veleiro de escuna ancorado com o grupo a bordo', grupo: 'Passeios' },
    { src: 'BC/fotos/2026/sabado/20260516_213711.jpg', alt: 'Salão de festa com bandeiras e pista cheia', grupo: 'Festas' },
    { src: 'BC/fotos/2025/sabado/Bachatas do Caribe-384 (convert.io).jpg', alt: 'Aula de bachata ao ar livre com o grupo em roda', grupo: 'Aulas' },
    { src: 'BC/fotos/2024/angra em maio/IMG-20240504-WA0101.jpg', alt: 'Grupo de participantes na água turquesa de Angra dos Reis', grupo: 'Encontros' },
    { src: 'desktop/lagoon.jpg', alt: 'Enseada de águas turquesa com barco ancorado entre as pedras', grupo: 'Praias' },
    { src: 'desktop/vila do abraão.jpg', alt: 'Rua da vila do Abraão com a igreja e as casas coloridas', grupo: 'A ilha' },
    { src: 'BC/fotos/2026/domingo/20260517_100617.jpg', alt: 'Pista de festa com DJ e cadeiras à beira do mar', grupo: 'Festas' },
    { src: 'BC/fotos/2024/bc ilha grande/bachatas do caribe primeira edicao (1).jpg', alt: 'Grupo de amigos do Bachatas do Caribe na primeira edição', grupo: 'Encontros' },
    { src: 'desktop/praia do aventureiro ilha grande.jpg', alt: 'Praia do Aventureiro com palmeiras e barcos ancorados', grupo: 'Praias' },
    { src: 'BC/fotos/2026/sexta/20260515_203234.jpg', alt: 'Participante sorrindo durante as atividades do evento', grupo: 'A ilha' }
  ];

  /* ---------------------------------------------------------
     DEPOIMENTOS — vídeos reais da Rota Latina (Referência bc.html)
     --------------------------------------------------------- */
  var DEPOIMENTOS = [
    { id: 'VFhbQc-IHVE', badge: '1ª VEZ NO BC', autor: 'Letícia', frase: 'Cheguei sem saber nenhum passo e saí bailando.' },
    { id: 'gwHfTcGaTPI', badge: '3ª EDIÇÃO', autor: 'Gisleine', frase: 'Faz parte do meu roteiro anual de amizade e troca.' },
    { id: 'alyxbp3KQfg', badge: 'VIBE DE PRAIA', autor: 'Araçatiba Ao Vivo', frase: 'Momentos de pura aventura e celebração na praia.' },
    { id: 'LN0WAwLGNQE', badge: 'TRADIÇÃO BC', autor: 'Aniversariantes', frase: 'A comemoração coletiva com acolhimento e pista cheia.' },
    { id: 'YprHxUjg5v4', badge: 'MÚSICA & VIBE', autor: 'DJ Demon', frase: 'A sensação única de dançar bachata num barco pirata.' },
    { id: 'da9OnVte3N0', badge: 'EMOÇÃO & AMIZADE', autor: 'Rose Maravilha', frase: 'Não tem o que tirar nem pôr. Tudo na medida exata.' },
    { id: 'QC1D5GzM8FE', badge: 'ANIVERSÁRIO VIP', autor: 'Ilza', frase: 'Trouxe minha família e foi a melhor celebração.' },
    { id: 'ioFSaKaz7kA', badge: 'PROFESSORES (BSB)', autor: 'Marcus & Maísa', frase: 'A ideia de dançar num lugar paradisíaco faz toda a diferença.' },
    { id: 'KgOdzFLbuDE', badge: 'SUPERAÇÃO', autor: 'Bianca', frase: 'Não sabia o que era e confesso que amei de verdade.' },
    { id: 'cqVTBAy2-3w', badge: 'EQUIPE & FOTO', autor: 'Fotoman', frase: 'Pessoas muito calorosas, parece uma verdadeira família.' },
    { id: 'xFtgyJ9IkS4', badge: 'PROFESSORES CONVIDADOS', autor: 'Raphael & Karinny', frase: 'Desapega do celular: aqui a gente confraterniza e dança junto.' },
    { id: 'HJtbq2OnmF4', badge: 'CONEXÃO REAL', autor: 'Mônica', frase: 'A dança tem esse encanto de unir pessoas de vários lugares.' },
    { id: '4iWmXpuAyxs', badge: 'VIVÊNCIA PÉ NA AREIA', autor: 'Ilza em Araçatiba', frase: 'Me diverti demais com as aulas e com as pessoas queridas.' },
    { id: 'FyyO5UWinN8', badge: 'INTERNACIONAL', autor: 'Prof. Cami', frase: 'Lleno de clases, barco, paseos y fiesta: todo un sueño.' },
    { id: 'TNFNH6epDho', badge: 'ENERGIA COLETIVA', autor: 'Comunidade BC', frase: 'A sintonia dos grupos dançando com os pés na água.' },
    { id: 'E6JKmZY2uV4', badge: 'DESTINO MÁGICO', autor: 'Vivência na Ilha', frase: 'Um roteiro pensado do início ao fim para renovar o corpo e a mente.' },
    { id: 'Z4MCDRxAAUw', badge: 'NOITES TEMÁTICAS', autor: 'Social no Deck', frase: 'A luz das estrelas, música caribenha e a melhor resenha.' },
    { id: '9eYBfUELdl8', badge: 'CONVÉS FLUTUANTE', autor: 'Escuna Exclusiva', frase: 'Mergulhos mornos na Lagoa Azul e baile sobre o mar.' },
    { id: 'kqWGLJgyDy4', badge: 'PRÁTICA & GINGA', autor: 'Workshops Livres', frase: 'Didática leve que faz qualquer pessoa destravar no baile.' },
    { id: 'QbhcizgeON4', badge: 'INTEGRAÇÃO', autor: 'Amizade & Troca', frase: 'Viajei sem conhecer ninguém e voltei com um grupo de amigos.' },
    { id: 'S6Kf6YfRb60', badge: 'MEMÓRIAS BC', autor: 'Celebração Rota Latina', frase: 'Uma viagem inesquecível que já virou parada obrigatória todo ano.' }
  ];

  /* ---------------------------------------------------------
     PERGUNTAS FREQUENTES — FAQ oficial aprovado
     --------------------------------------------------------- */
  var FAQ = [
    {
      p: 'Preciso saber dançar bachata?',
      r: 'Não! As aulas vão do zero ao avançado. Você pode participar mesmo que nunca tenha dançado. A proposta é aprender, experimentar e aproveitar a dança junto com o grupo.'
    },
    {
      p: 'Posso ir sozinho?',
      r: 'Sim. Você não precisa viajar acompanhado para participar. O evento reúne pessoas que compartilham o interesse por viagens, música, dança e novas experiências.'
    },
    {
      p: 'Preciso levar par para as aulas?',
      r: 'Não. Não é necessário levar um par. A proposta das aulas é coletiva e aberta aos participantes.'
    },
    {
      p: 'Como funciona a hospedagem?',
      r: 'Trabalhamos com duas categorias de hospedagem parceira: Partner e Plus. A Rota Latina oferece subsídio para a hospedagem do pacote, conforme a categoria e as regras de acomodação. A tarifa final depende do quarto e da ocupação. O café da manhã está incluído na hospedagem. As tarifas definitivas serão apresentadas após a confirmação das pousadas.'
    },
    {
      p: 'Como funciona o transporte?',
      r: 'A viagem tem duas etapas: ônibus rodoviário de ida e volta, com saídas de São Paulo e do Rio de Janeiro, e travessia de flexboat até Araçatiba. Ambos fazem parte dos formatos Experience, Confort e Essencial, e podem ser adicionados conforme a sua escolha.'
    },
    {
      p: 'O que está incluído em cada formato?',
      r: 'Depende da sua escolha.<br><br>• <b>Experience:</b> ônibus, flexboat, hospedagem com café da manhã, pacote de refeições, aulas, dois bailes, passeio de escuna com caipirinha, almoço na escuna e uma opção de atividade aquática.<br>• <b>Confort:</b> ônibus, flexboat, hospedagem com café da manhã, aulas, dois bailes e passeio de escuna com caipirinha.<br>• <b>Essencial:</b> ônibus, flexboat, aulas, dois bailes e passeio de escuna com caipirinha.<br>• <b>Monte seu pacote:</b> começa com aulas e dois bailes. Os demais serviços são escolhidos na próxima etapa.'
    },
    {
      p: 'Como funciona o pagamento?',
      r: 'A escolha dos serviços acontece na Página 2. Antes de finalizar, você poderá conferir a composição e o valor apresentado pelo sistema. As formas e condições de pagamento serão aquelas efetivamente disponibilizadas na etapa de finalização.'
    },
    {
      p: 'Como posso confirmar se estou comprando pelos canais oficiais?',
      r: 'Utilize os canais oficiais da Rota Latina apresentados neste site. Se tiver qualquer dúvida antes de concluir a compra, entre em contato com a organização pelo WhatsApp oficial.'
    },
    {
      p: 'Como acompanho minha compra?',
      r: 'Após a confirmação, a organização utilizará os dados de contato informados no cadastro para orientar você sobre os próximos passos. Em caso de dúvidas, utilize o canal oficial de atendimento.'
    }
  ];

  /* ---------------------------------------------------------
     MÍDIA DA ABERTURA
     --------------------------------------------------------- */
  var HERO = {
    video: 'desktop/angra.mp4',
    poster: 'desktop/ilha-grande-4.jpg',
    alt: 'Vista aérea da baía turquesa de Ilha Grande com barcos ancorados'
  };

  /* ---------------------------------------------------------
     ISO (A ILHA) — scrub + colagem
     --------------------------------------------------------- */
  var ILHA = {
    video: 'desktop/angra-2.mp4',
    fotos: [
      { src: 'desktop/ilha-grande-4.jpg', alt: 'Vista aérea da baía com ilhotas e barcos', profundidade: 1 },
      { src: 'desktop/lagoon.jpg', alt: 'Enseada de águas turquesa entre pedras', profundidade: 2 },
      { src: 'desktop/praia do aventureiro ilha grande.jpg', alt: 'Praia do Aventureiro com palmeiras e barcos', profundidade: 3 },
      { src: 'desktop/vila do abraão.jpg', alt: 'Vila do Abraão com a igreja e as casas coloridas', profundidade: 4 }
    ]
  };

  /* ---------------------------------------------------------
     CONVITE FINAL
     --------------------------------------------------------- */
  var CONVITE = {
    imagem: 'BC/fotos/2024/bc ilha grande/bachatas do caribe primeira edicao (1).jpg',
    alt: 'Grupo de amigos do Bachatas do Caribe na primeira edição'
  };

  window.BC_CATALOG = {
    evento: EVENTO,
    itens: ITENS,
    formatos: FORMATOS,
    jornada: JORNADA,
    servicos: SERVICOS,
    galeria: GALERIA,
    depoimentos: DEPOIMENTOS,
    faq: FAQ,
    hero: HERO,
    ilha: ILHA,
    convite: CONVITE
  };
})();
