/* ============================================================
   DEFINIÇÃO ÚNICA E COMPARTILHADA DOS QUATRO FORMULÁRIOS (OS Nº 26)
   Fonte única da verdade para Gestão de Parceiros e Painel Administrativo.
   Mesmos componentes, campos, validações, regras condicionais e fotos.
   ============================================================ */
(function (global) {
  'use strict';

  var FORM_TEMPLATE = "<form id=\"establishment-form\" class=\"gp-card gp-est-card\" novalidate>\n  <input type=\"hidden\" id=\"est-type\" name=\"type\" value=\"pousada\">\n  <input type=\"hidden\" id=\"est-record-id\" name=\"recordId\" value=\"\">\n\n  <!-- ETAPA 1: Categoria de Atuação -->\n  <h2>\n    1. Categoria de Atuação\n    <span class=\"gp-tooltip-trigger\" tabindex=\"0\" data-tooltip=\"Segmento principal do cadastro.\"><svg width=\"13\" height=\"13\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2.2\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\"><circle cx=\"12\" cy=\"12\" r=\"10\"></circle><line x1=\"12\" y1=\"16\" x2=\"12\" y2=\"12\"></line><line x1=\"12\" y1=\"8\" x2=\"12.01\" y2=\"8\"></line></svg></span>\n  </h2>\n  <div class=\"gp-field\">\n    <label class=\"gp-label\" for=\"est-type-select\">Segmento do estabelecimento *</label>\n    <select class=\"gp-input\" id=\"est-type-select\" name=\"typeSelect\" required>\n      <option value=\"pousada\" selected>Pousada / Hospedagem</option>\n      <option value=\"restaurante\">Restaurante / Bar</option>\n      <option value=\"flexboat\">Transporte Marítimo</option>\n      <option value=\"outros\">Outros Serviços e Apoio</option>\n    </select>\n  </div>\n\n  <!-- ETAPA 2: Identificação e Responsável -->\n  <h2>2. Identificação e Responsável</h2>\n  <div class=\"gp-form-grid-2\">\n    <div class=\"gp-field\">\n      <label class=\"gp-label\" for=\"est-name\">Nome do estabelecimento *</label>\n      <input class=\"gp-input\" type=\"text\" id=\"est-name\" name=\"name\" placeholder=\"Ex.: Pousada Canto da Ilha\" required>\n    </div>\n    <div class=\"gp-field\">\n      <label class=\"gp-label\" for=\"est-cnpj\">CNPJ / MEI *</label>\n      <input class=\"gp-input\" type=\"text\" inputmode=\"text\" id=\"est-cnpj\" name=\"cnpj\" placeholder=\"00.000.000/0000-00 ou AA.AAA.AAA/AAAA-00\" maxlength=\"18\" autocapitalize=\"characters\" autocomplete=\"off\" autocorrect=\"off\" spellcheck=\"false\" required>\n    </div>\n  </div>\n\n  <!-- CADASTUR Universal -->\n  <div class=\"gp-field\" id=\"field-cadastur\">\n    <label class=\"gp-label\" for=\"est-cadastur\">\n      CADASTUR\n      <span class=\"gp-tooltip-trigger\" tabindex=\"0\" data-tooltip=\"Registro no Ministério do Turismo. Sem registro, marque 'Não possuo'.\"><svg width=\"13\" height=\"13\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2.2\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\"><circle cx=\"12\" cy=\"12\" r=\"10\"></circle><line x1=\"12\" y1=\"16\" x2=\"12\" y2=\"12\"></line><line x1=\"12\" y1=\"8\" x2=\"12.01\" y2=\"8\"></line></svg></span>\n    </label>\n    <div class=\"gp-form-grid-2\">\n      <input class=\"gp-input\" type=\"text\" inputmode=\"numeric\" maxlength=\"14\" id=\"est-cadastur\" name=\"cadastur\" placeholder=\"Ex.: 19000000000100 (14 números)\">\n      <select class=\"gp-input\" id=\"est-cadastur-status\" name=\"cadasturStatus\">\n          <option value=\"\">Selecione</option>\n        <option value=\"ativo\">Situação: Ativo / Regular</option>\n        <option value=\"inativo\">Situação: Em regularização</option>\n        <option value=\"nao_possui\">Não possuo CADASTUR</option>\n      </select>\n    </div>\n    <label class=\"gp-checkbox-label\">\n      <input type=\"checkbox\" id=\"est-cadastur-none\" name=\"cadasturNone\"> Não possuo CADASTUR\n    </label>\n  </div>\n\n  <div class=\"gp-form-grid-2\">\n    <div class=\"gp-field\">\n      <label class=\"gp-label\" for=\"est-owner-name\">Responsável legal (da conta)</label>\n      <input class=\"gp-input\" type=\"text\" id=\"est-owner-name\" readonly>\n    </div>\n  <div class=\"gp-field\">\n    <label class=\"gp-label\" for=\"est-responsible-role\">Função do responsável</label>\n    <input class=\"gp-input\" type=\"text\" id=\"est-responsible-role\" name=\"responsibleRole\" readonly>\n  </div>\n    <div class=\"gp-field\">\n      <label class=\"gp-label\" for=\"est-owner-phone\">Telefone pessoal do responsável</label>\n      <input class=\"gp-input\" type=\"text\" id=\"est-owner-phone\" readonly>\n    </div>\n  </div>\n\n  <div class=\"gp-field\">\n    <label class=\"gp-label\" for=\"est-description\">Apresentação do estabelecimento *</label>\n    <textarea class=\"gp-input\" id=\"est-description\" name=\"description\" rows=\"3\" placeholder=\"Diferenciais, ambiente e capacidade.\" required></textarea>\n  </div>\n\n  <!-- ETAPA 3: Contato Comercial e Redes Sociais -->\n  <h2>\n    3. Contato Comercial e Redes Sociais\n    <span class=\"gp-tooltip-trigger\" tabindex=\"0\" data-tooltip=\"Contatos exibidos aos participantes.\"><svg width=\"13\" height=\"13\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2.2\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\"><circle cx=\"12\" cy=\"12\" r=\"10\"></circle><line x1=\"12\" y1=\"16\" x2=\"12\" y2=\"12\"></line><line x1=\"12\" y1=\"8\" x2=\"12.01\" y2=\"8\"></line></svg></span>\n  </h2>\n  <div class=\"gp-contact-grid-top\">\n    <div class=\"gp-field\">\n      <label class=\"gp-label\" for=\"est-biz-phone\">\n        WhatsApp Comercial *\n        <span class=\"gp-tooltip-trigger\" tabindex=\"0\" data-tooltip=\"Recebe mensagens dos participantes.\"><svg width=\"13\" height=\"13\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2.2\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\"><circle cx=\"12\" cy=\"12\" r=\"10\"></circle><line x1=\"12\" y1=\"16\" x2=\"12\" y2=\"12\"></line><line x1=\"12\" y1=\"8\" x2=\"12.01\" y2=\"8\"></line></svg></span>\n      </label>\n      <input class=\"gp-input\" type=\"tel\" id=\"est-biz-phone\" name=\"bizPhone\" placeholder=\"(24) 99999-9999\" required>\n    </div>\n    <div class=\"gp-field\">\n      <label class=\"gp-label\" for=\"est-biz-email\">E-mail Comercial</label>\n      <input class=\"gp-input\" type=\"email\" id=\"est-biz-email\" name=\"bizEmail\" placeholder=\"reservas@estabelecimento.com.br\">\n    </div>\n    <div class=\"gp-field\">\n      <label class=\"gp-label\" for=\"est-maps\">\n        Link do Google Maps <span class=\"gp-label-optional\">(opcional)</span>\n        <span class=\"gp-tooltip-trigger\" tabindex=\"0\" data-tooltip=\"Opcional. Cole um link válido do Google Maps.\"><svg width=\"13\" height=\"13\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2.2\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\"><circle cx=\"12\" cy=\"12\" r=\"10\"></circle><line x1=\"12\" y1=\"16\" x2=\"12\" y2=\"12\"></line><line x1=\"12\" y1=\"8\" x2=\"12.01\" y2=\"8\"></line></svg></span>\n      </label>\n      <input class=\"gp-input\" type=\"url\" id=\"est-maps\" name=\"mapsUrl\" placeholder=\"https://maps.app.goo.gl/...\">\n    </div>\n  </div>\n  <div class=\"gp-contact-grid-bottom\">\n    <div class=\"gp-field\">\n      <label class=\"gp-label\" for=\"est-social-instagram\">Instagram Comercial</label>\n      <input class=\"gp-input\" type=\"text\" id=\"est-social-instagram\" name=\"instagram\" placeholder=\"@seuperfil ou link\">\n    </div>\n    <div class=\"gp-field\">\n      <label class=\"gp-label\" for=\"est-social-facebook\">Facebook</label>\n      <input class=\"gp-input\" type=\"text\" id=\"est-social-facebook\" name=\"facebook\" placeholder=\"https://facebook.com/...\">\n    </div>\n    <div class=\"gp-field\">\n      <label class=\"gp-label\" for=\"est-social-tiktok\">TikTok</label>\n      <input class=\"gp-input\" type=\"text\" id=\"est-social-tiktok\" name=\"tiktok\" placeholder=\"@seuperfil\">\n    </div>\n    <div class=\"gp-field\">\n      <label class=\"gp-label\" for=\"est-social-website\">Site Oficial <span class=\"gp-label-optional\">(opcional)</span></label>\n      <input class=\"gp-input\" type=\"url\" id=\"est-social-website\" name=\"website\" placeholder=\"seusite.com.br ou https://seusite.com.br\">\n    </div>\n  </div>\n\n  <!-- SEÇÃO EXCLUSIVA: POUSADAS E HOSPEDAGENS -->\n  <section id=\"section-pousada-rooms\" class=\"gp-rooms-section\" aria-labelledby=\"rooms-title\">\n    \n    <!-- ETAPA 4: Endereço e Localização (Ilha Grande) -->\n    <h2>4. Endereço</h2>\n    <div class=\"gp-address-grid\">\n      <div class=\"gp-address-row-cep\">\n        <div class=\"gp-field\">\n          <label class=\"gp-label\" for=\"est-cep-select\">\n            CEP de Araçatiba\n            <span class=\"gp-tooltip-trigger\" tabindex=\"0\" data-tooltip=\"Caminho da pousada em Araçatiba.\"><svg width=\"13\" height=\"13\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2.2\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\"><circle cx=\"12\" cy=\"12\" r=\"10\"></circle><line x1=\"12\" y1=\"16\" x2=\"12\" y2=\"12\"></line><line x1=\"12\" y1=\"8\" x2=\"12.01\" y2=\"8\"></line></svg></span>\n          </label>\n          <select class=\"gp-input\" id=\"est-cep-select\">\n            <option value=\"23968-677\">Caminho da Praia (CEP 23968-677)</option>\n            <option value=\"23968-675\">Caminho do Meio (CEP 23968-675)</option>\n            <option value=\"23968-673\">Caminho do Canto (CEP 23968-673)</option>\n            <option value=\"23968-674\">Caminho do Sol (CEP 23968-674)</option>\n            <option value=\"23968-676\">Caminho da Cachoeira (CEP 23968-676)</option>\n            <option value=\"23968-970\">Araçatiba Geral (CEP 23968-970)</option>\n            <option value=\"custom\">Outro CEP...</option>\n          </select>\n        </div>\n        <div class=\"gp-field\">\n          <label class=\"gp-label\" for=\"est-address-cep\">CEP *</label>\n          <input class=\"gp-input\" type=\"text\" id=\"est-address-cep\" name=\"cep\" value=\"23968-677\" required>\n        </div>\n      </div>\n      <div class=\"gp-address-row-street\">\n        <div class=\"gp-field\">\n          <label class=\"gp-label\" for=\"est-address-street\">Logradouro *</label>\n          <input class=\"gp-input\" type=\"text\" id=\"est-address-street\" name=\"street\" value=\"Praia de Araçatiba, S/N\" required>\n        </div>\n        <div class=\"gp-field\">\n          <label class=\"gp-label\" for=\"est-address-neighborhood\">Bairro / Localidade *</label>\n          <input class=\"gp-input\" type=\"text\" id=\"est-address-neighborhood\" name=\"neighborhood\" value=\"Araçatiba - Ilha Grande\" required>\n        </div>\n      </div>\n      <div class=\"gp-address-row-city\">\n        <div class=\"gp-field\">\n          <label class=\"gp-label\" for=\"est-address-city\">Cidade *</label>\n          <input class=\"gp-input\" type=\"text\" id=\"est-address-city\" name=\"city\" value=\"Angra dos Reis\" required>\n        </div>\n        <div class=\"gp-field\">\n          <label class=\"gp-label\" for=\"est-address-state\">Estado *</label>\n          <input class=\"gp-input\" type=\"text\" id=\"est-address-state\" name=\"state\" value=\"RJ\" maxlength=\"2\" required>\n        </div>\n      </div>\n    </div>\n\n    <!-- ETAPA 5: Escolha a forma de reservas (Obrigatório) -->\n    <h2>\n      5. Escolha a forma de reservas\n      <span class=\"gp-tooltip-trigger\" tabindex=\"0\" data-tooltip=\"Como os quartos serão vendidos.\"><svg width=\"13\" height=\"13\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2.2\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\"><circle cx=\"12\" cy=\"12\" r=\"10\"></circle><line x1=\"12\" y1=\"16\" x2=\"12\" y2=\"12\"></line><line x1=\"12\" y1=\"8\" x2=\"12.01\" y2=\"8\"></line></svg></span>\n    </h2>\n    <p class=\"gp-muted gp-section-lead\">Como sua pousada vende hospedagem?</p>\n    <input type=\"hidden\" id=\"est-hospitality-system\" name=\"hospitalitySystem\" value=\"hibrido\">\n\n    <div class=\"gp-system-accordion\" role=\"radiogroup\" aria-label=\"Escolha a forma de reservas\">\n      <!-- Opção A: Híbrido (Recomendado) -->\n      <div class=\"gp-system-accordion-item is-selected\" data-system-opt=\"hibrido\" tabindex=\"0\" role=\"radio\" aria-checked=\"true\">\n        <div class=\"gp-system-accordion-header\">\n          <div class=\"gp-system-accordion-title-wrap\">\n            <span class=\"gp-system-card-title\">HÍBRIDO — RECOMENDADO</span>\n            <span class=\"gp-system-mode\">Coletivo & Privativo</span>\n          </div>\n          <p class=\"gp-system-short-desc\">Vagas compartilhadas e quartos inteiros.</p>\n          <div class=\"gp-system-actions-row\">\n            <button type=\"button\" class=\"gp-btn gp-btn-choose-system is-active\" data-system-target=\"hibrido\">Escolher esta opção</button>\n            <button type=\"button\" class=\"gp-btn gp-btn-ghost gp-system-toggle-details\" aria-expanded=\"false\" title=\"Ver detalhes\">Como funciona ▾</button>\n          </div>\n        </div>\n        <div class=\"gp-system-accordion-body\" hidden>\n          <div class=\"gp-system-detail-content\">\n            <p><strong>Os dois jeitos ao mesmo tempo.</strong> É o que mais lota.</p>\n            <ul class=\"gp-help-list\">\n              <li>Casal ou grupo quer o quarto só para si? Compra o <strong>quarto inteiro</strong>, pelo preço da tabela.</li>\n              <li>Participante sozinho quer pagar menos? Compra só a <strong>vaga dele</strong>, pela tarifa coletiva.</li>\n              <li>Exemplo: quarto para 4 pode fechar por <strong>R$ 1.400</strong> ou vender <strong>4 vagas de R$ 350</strong>.</li>\n              <li>Quarto vendido fechado sai das vagas. Vaga vendida ocupa lugar na pousada.</li>\n              <li>O sistema conta as vagas dos dois jeitos. Nada vende duas vezes.</li>\n            </ul>\n            <p>Você atende os dois públicos. Por isso é o recomendado.</p>\n          </div>\n        </div>\n      </div>\n\n      <!-- Opção B: Somente Privativo -->\n      <div class=\"gp-system-accordion-item\" data-system-opt=\"privativo\" tabindex=\"0\" role=\"radio\" aria-checked=\"false\">\n        <div class=\"gp-system-accordion-header\">\n          <div class=\"gp-system-accordion-title-wrap\">\n            <span class=\"gp-system-card-title\">SOMENTE PRIVATIVO</span>\n            <span class=\"gp-system-mode\">Quartos Inteiros</span>\n          </div>\n          <p class=\"gp-system-short-desc\">Só o quarto inteiro.</p>\n          <div class=\"gp-system-actions-row\">\n            <button type=\"button\" class=\"gp-btn gp-btn-choose-system\" data-system-target=\"privativo\">Escolher esta opção</button>\n            <button type=\"button\" class=\"gp-btn gp-btn-ghost gp-system-toggle-details\" aria-expanded=\"false\" title=\"Ver detalhes\">Como funciona ▾</button>\n          </div>\n        </div>\n        <div class=\"gp-system-accordion-body\" hidden>\n          <div class=\"gp-system-detail-content\">\n            <p><strong>Só o quarto inteiro.</strong> Sem vagas avulsas.</p>\n            <ul class=\"gp-help-list\">\n              <li>O preço é o da tabela <strong>“Quarto para N pessoas”</strong>, pelo tamanho do quarto.</li>\n              <li>Exemplo: quarto para 4 fecha por <strong>R$ 1.400</strong>, mesmo com 1 pessoa só.</li>\n              <li>Quem compra fica com o quarto só para si ou para o grupo dele.</li>\n              <li>Participante sozinho sem grupo não tem como comprar só uma vaga.</li>\n            </ul>\n            <p>Bom para quem só quer grupo fechado. Pode lotar menos.</p>\n          </div>\n        </div>\n      </div>\n\n      <!-- Opção C: Somente Coletivo -->\n      <div class=\"gp-system-accordion-item\" data-system-opt=\"coletivo\" tabindex=\"0\" role=\"radio\" aria-checked=\"false\">\n        <div class=\"gp-system-accordion-header\">\n          <div class=\"gp-system-accordion-title-wrap\">\n            <span class=\"gp-system-card-title\">SOMENTE COLETIVO</span>\n            <span class=\"gp-system-mode\">Por Pessoa</span>\n          </div>\n          <p class=\"gp-system-short-desc\">Só vagas por pessoa.</p>\n          <div class=\"gp-system-actions-row\">\n            <button type=\"button\" class=\"gp-btn gp-btn-choose-system\" data-system-target=\"coletivo\">Escolher esta opção</button>\n            <button type=\"button\" class=\"gp-btn gp-btn-ghost gp-system-toggle-details\" aria-expanded=\"false\" title=\"Ver detalhes\">Como funciona ▾</button>\n          </div>\n        </div>\n        <div class=\"gp-system-accordion-body\" hidden>\n          <div class=\"gp-system-detail-content\">\n            <p><strong>Só vagas por pessoa.</strong> Sem quarto fechado.</p>\n            <ul class=\"gp-help-list\">\n              <li>Cada hóspede paga a <strong>tarifa coletiva</strong> e divide o quarto.</li>\n              <li>Exemplo: tarifa de <strong>R$ 350</strong> — quarto para 4 lotado rende <strong>R$ 1.400</strong>.</li>\n              <li>Você recebe por vaga ocupada. Vaga vazia não rende.</li>\n              <li>Casal ou grupo que quer privacidade não tem como fechar o quarto.</li>\n            </ul>\n            <p>Bom para encher vaga a vaga. Pode lotar menos.</p>\n          </div>\n        </div>\n      </div>\n    </div>\n\n    <!-- ETAPA 6: Horários de Check-in e Check-out -->\n    <h2>6. Horários de Check-in e Check-out</h2>\n    <div class=\"gp-event-schedule-box\">\n      <div class=\"gp-event-schedule-header\">\n        <h4>Horários do evento · 14 a 16/05/2027</h4>\n      </div>\n\n      <!-- Caixa Sanfonada: Recomendação Especial de Horários -->\n      <div class=\"gp-accordion-box gp-schedule-accordion\" id=\"accordion-schedule\">\n        <div class=\"gp-accordion-header\">\n          <span class=\"gp-accordion-title\"><strong>Horários recomendados</strong></span>\n          <button type=\"button\" class=\"gp-accordion-trigger\" aria-expanded=\"false\" aria-controls=\"schedule-recommendation-content\">\n            <span class=\"gp-trigger-text\">Por que estes horários</span>\n            <span class=\"gp-accordion-icon\" aria-hidden=\"true\">▾</span>\n          </button>\n        </div>\n        <div class=\"gp-accordion-content\" id=\"schedule-recommendation-content\">\n          <p><strong>É um evento</strong>, e o grupo anda junto.</p>\n          <ul class=\"gp-help-list\">\n            <li><strong>Sexta, 14/05:</strong> o grupo chega à ilha por volta das <strong>10h30</strong>. As atividades começam às <strong>14h</strong>.</li>\n            <li>Por isso o check-in a partir das <strong>11h</strong>: o hóspede se acomoda antes de tudo começar.</li>\n            <li><strong>Domingo, 16/05:</strong> é o único dia do passeio de escuna. O grupo volta por volta das <strong>14h45</strong>.</li>\n            <li>Por isso o check-out até as <strong>16h</strong>: dá tempo de voltar, pegar as malas e sair sem correria.</li>\n          </ul>\n          <p><em>Recomendado, não obrigatório. O hóspede vê os horários antes de reservar.</em></p>\n        </div>\n      </div>\n\n      <div class=\"gp-form-grid-2 gp-schedule-grid-2\">\n        <div class=\"gp-field\">\n          <label class=\"gp-label\" for=\"est-checkin\">\n            Check-in (14/05/27) *\n            <span class=\"gp-tooltip-trigger\" tabindex=\"0\" data-tooltip=\"Recomendado: 11:00.\"><svg width=\"13\" height=\"13\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2.2\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\"><circle cx=\"12\" cy=\"12\" r=\"10\"></circle><line x1=\"12\" y1=\"16\" x2=\"12\" y2=\"12\"></line><line x1=\"12\" y1=\"8\" x2=\"12.01\" y2=\"8\"></line></svg></span>\n          </label>\n          <input class=\"gp-input\" type=\"time\" id=\"est-checkin\" name=\"checkinTime\" value=\"11:00\" required>\n        </div>\n        <div class=\"gp-field\">\n          <label class=\"gp-label\" for=\"est-checkout\">\n            Check-out (16/05/27) *\n            <span class=\"gp-tooltip-trigger\" tabindex=\"0\" data-tooltip=\"Recomendado: 16:00.\"><svg width=\"13\" height=\"13\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2.2\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\"><circle cx=\"12\" cy=\"12\" r=\"10\"></circle><line x1=\"12\" y1=\"16\" x2=\"12\" y2=\"12\"></line><line x1=\"12\" y1=\"8\" x2=\"12.01\" y2=\"8\"></line></svg></span>\n          </label>\n          <input class=\"gp-input\" type=\"time\" id=\"est-checkout\" name=\"checkoutTime\" value=\"16:00\" required>\n        </div>\n      </div>\n      <div id=\"schedule-recommendation-status\" class=\"gp-schedule-status gp-schedule-status--recommended\">\n        Horários recomendados: 11h / 16h\n      </div>\n    </div>\n\n    <!-- ETAPA 7: Tabela Geral de Preços (Dinâmica conforme Sistema de Hospedagem) -->\n    <h2>\n      7. Preços propostos\n      <span class=\"gp-tooltip-trigger\" tabindex=\"0\" data-tooltip=\"Pacote do evento, 14 a 16/05/2027. Passa por análise.\"><svg width=\"13\" height=\"13\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2.2\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\"><circle cx=\"12\" cy=\"12\" r=\"10\"></circle><line x1=\"12\" y1=\"16\" x2=\"12\" y2=\"12\"></line><line x1=\"12\" y1=\"8\" x2=\"12.01\" y2=\"8\"></line></svg></span>\n    </h2>\n\n    <!-- Caixa Sanfonada: Texto Explicativo Geral da Tabela de Preços -->\n    <div class=\"gp-accordion-box\" id=\"accordion-pricing-intro\">\n      <button type=\"button\" class=\"gp-accordion-trigger\" aria-expanded=\"false\" aria-controls=\"pricing-intro-content\">\n        <span class=\"gp-trigger-text\">Como preencher</span>\n        <span class=\"gp-accordion-icon\" aria-hidden=\"true\">▾</span>\n      </button>\n      <div class=\"gp-accordion-content\" id=\"pricing-intro-content\">\n        <p>Valores do evento inteiro: duas diárias, 14 a 16/05. Passam por análise antes de publicar.</p>\n      </div>\n    </div>\n\n    <!-- Recomendação Especial de Precificação — Baixa Temporada (Caixa Sanfonada Independente) -->\n    <div class=\"gp-season-box gp-accordion-box\" id=\"accordion-season\">\n      <div class=\"gp-season-header\">\n        <button type=\"button\" class=\"gp-accordion-trigger gp-season-trigger\" aria-expanded=\"false\" aria-controls=\"season-recommendation-content\">\n          <span class=\"gp-trigger-text\">Baixa temporada: preço competitivo</span>\n          <span class=\"gp-accordion-icon\" aria-hidden=\"true\">▾</span>\n        </button>\n      </div>\n      <div class=\"gp-season-content gp-accordion-content\" id=\"season-recommendation-content\">\n        <p>Maio é baixa temporada na Ilha Grande. O participante compara preço, conforto e localização.</p>\n        <p>Tarifa competitiva aumenta suas reservas.</p>\n      </div>\n    </div>\n\n    <div class=\"gp-pricing-container\">\n      <!-- Preço Coletivo por Pessoa (Híbrido e Somente Coletivo) -->\n      <div id=\"box-pricing-collective\" class=\"gp-pricing-box\">\n        <h4>Tarifa Coletiva por Pessoa</h4>\n        <!-- Caixa Sanfonada: Subtítulo Tarifa Coletiva -->\n        <div class=\"gp-accordion-box gp-accordion-sub\" id=\"accordion-pricing-collective-sub\">\n          <button type=\"button\" class=\"gp-accordion-trigger gp-sub-trigger\" aria-expanded=\"false\" aria-controls=\"pricing-collective-sub-content\">\n            <span class=\"gp-trigger-text\">Como funciona a tarifa coletiva</span>\n            <span class=\"gp-accordion-icon\" aria-hidden=\"true\">▾</span>\n          </button>\n          <div class=\"gp-accordion-content\" id=\"pricing-collective-sub-content\">\n            <p><strong>Aqui o preço é por pessoa</strong>, de sexta a domingo.</p>\n            <ul class=\"gp-help-list\">\n              <li>Exemplo: se você colocar <strong>R$ 350</strong>, cada hóspede paga R$ 350 e divide o quarto com outros participantes do evento.</li>\n              <li>Duas pessoas no coletivo pagam R$ 350 cada uma.</li>\n              <li>Quem quer o quarto só para si ou para o seu grupo usa a tabela privativa, logo abaixo.</li>\n            </ul>\n          </div>\n        </div>\n        <div class=\"gp-field gp-collective-field\">\n          <label class=\"gp-label\" for=\"est-price-collective\">Tarifa Coletiva (R$) *</label>\n          <div class=\"gp-price-input-wrap\">\n            <span class=\"gp-price-prefix\">R$</span>\n            <input class=\"gp-input\" type=\"number\" id=\"est-price-collective\" name=\"priceCollective\" min=\"0\" step=\"0.01\" value=\"350.00\" placeholder=\"350,00\">\n          </div>\n          <p class=\"gp-collective-suggestion-box\">\n            <strong>Sugestão: R$ 350,00 por pessoa.</strong>\n            <span>Baixa temporada. Pode alterar.</span>\n          </p>\n        </div>\n      </div>\n\n      <!-- Tabela Geral Privativa por Ocupação (Híbrido e Somente Privativo) -->\n      <div id=\"box-pricing-private\" class=\"gp-pricing-box\">\n        <h4>Privativo · quarto inteiro</h4>\n\n        <!-- Pergunta Obrigatória e Visível Antes dos Campos -->\n        <p class=\"gp-pricing-mandatory-question\">\n          <strong>Quanto custa o quarto inteiro, por ocupação?</strong>\n        </p>\n        <p class=\"gp-private-slogan\" aria-label=\"Preços competitivos de baixa temporada têm mais chances de lotar o seu espaço.\"><span class=\"gp-slogan-letters\" aria-hidden=\"true\">Preços competitivos de baixa temporada têm mais chances de lotar o seu espaço.</span></p>\n\n        <!-- Caixa Sanfonada: Subtítulo Preços Privativos -->\n        <div class=\"gp-accordion-box gp-accordion-sub\" id=\"accordion-pricing-private-sub\">\n          <button type=\"button\" class=\"gp-accordion-trigger gp-sub-trigger\" aria-expanded=\"false\" aria-controls=\"pricing-private-sub-content\">\n            <span class=\"gp-trigger-text\">Como funciona a tabela privativa</span>\n            <span class=\"gp-accordion-icon\" aria-hidden=\"true\">▾</span>\n          </button>\n          <div class=\"gp-accordion-content\" id=\"pricing-private-sub-content\">\n            <p><strong>Aqui o preço é do quarto inteiro</strong>, não por pessoa. Pense pelo <strong>tamanho do quarto</strong>:</p>\n            <ul class=\"gp-help-list\">\n              <li>Quarto que só cabe <strong>1 pessoa</strong> → vale o valor de <strong>“Quarto para 1 pessoa”</strong>.</li>\n              <li>Quarto duplo ou de casal, para <strong>2 pessoas</strong> → vale o valor de <strong>“Quarto para 2 pessoas”</strong>.</li>\n              <li>Quarto para <strong>4 pessoas</strong> → vale o valor de <strong>“Quarto para 4 pessoas”</strong>. E assim por diante.</li>\n            </ul>\n            <p>Exemplo: <strong>uma pessoa sozinha</strong> num quarto para 4 paga o preço do <strong>quarto para 4</strong>.</p>\n            <p>Ela está comprando o quarto inteiro e tirando as 4 vagas de venda.</p>\n            <p><strong>Preço competitivo lota.</strong> Quarto para 4 a <strong>R$ 1.200</strong> atrai mais que <strong>R$ 1.400</strong> (4 × R$ 350).</p>\n            <p>É <strong>baixa temporada</strong>. Quarto fechado rende mais que quarto vazio.</p>\n            <p>Preencha só os tamanhos de quarto que você tem.</p>\n            <p>Tamanho em branco: quartos dele não são vendidos no privativo.</p>\n          </div>\n        </div>\n        <div class=\"gp-pricing-grid-inputs\">\n          <div class=\"gp-pricing-item\">\n            <label for=\"est-price-priv-1\">Quarto para 1 pessoa</label>\n            <div class=\"gp-price-input-wrap\">\n              <span class=\"gp-price-prefix\">R$</span>\n              <input class=\"gp-input\" type=\"number\" id=\"est-price-priv-1\" name=\"pricePriv1\" min=\"0\" step=\"0.01\" placeholder=\"Ex.: 850,00\">\n            </div>\n          </div>\n          <div class=\"gp-pricing-item\">\n            <label for=\"est-price-priv-2\">Quarto para 2 pessoas</label>\n            <div class=\"gp-price-input-wrap\">\n              <span class=\"gp-price-prefix\">R$</span>\n              <input class=\"gp-input\" type=\"number\" id=\"est-price-priv-2\" name=\"pricePriv2\" min=\"0\" step=\"0.01\" placeholder=\"Ex.: 950,00\">\n            </div>\n          </div>\n          <div class=\"gp-pricing-item\">\n            <label for=\"est-price-priv-3\">Quarto para 3 pessoas</label>\n            <div class=\"gp-price-input-wrap\">\n              <span class=\"gp-price-prefix\">R$</span>\n              <input class=\"gp-input\" type=\"number\" id=\"est-price-priv-3\" name=\"pricePriv3\" min=\"0\" step=\"0.01\" placeholder=\"Ex.: 1.180,00\">\n            </div>\n          </div>\n          <div class=\"gp-pricing-item\">\n            <label for=\"est-price-priv-4\">Quarto para 4 pessoas</label>\n            <div class=\"gp-price-input-wrap\">\n              <span class=\"gp-price-prefix\">R$</span>\n              <input class=\"gp-input\" type=\"number\" id=\"est-price-priv-4\" name=\"pricePriv4\" min=\"0\" step=\"0.01\" placeholder=\"Ex.: 1.400,00\">\n            </div>\n          </div>\n          <div class=\"gp-pricing-item\">\n            <label for=\"est-price-priv-5\">Quarto para 5 pessoas</label>\n            <div class=\"gp-price-input-wrap\">\n              <span class=\"gp-price-prefix\">R$</span>\n              <input class=\"gp-input\" type=\"number\" id=\"est-price-priv-5\" name=\"pricePriv5\" min=\"0\" step=\"0.01\" placeholder=\"Ex.: 1.650,00\">\n            </div>\n          </div>\n          <div class=\"gp-pricing-item\">\n            <label for=\"est-price-priv-6\">Quarto para 6 pessoas</label>\n            <div class=\"gp-price-input-wrap\">\n              <span class=\"gp-price-prefix\">R$</span>\n              <input class=\"gp-input\" type=\"number\" id=\"est-price-priv-6\" name=\"pricePriv6\" min=\"0\" step=\"0.01\" placeholder=\"Ex.: 1.900,00\">\n            </div>\n          </div>\n        </div>\n      </div>\n    </div>\n\n    <!-- Comodidades Gerais da Propriedade -->\n    <div class=\"gp-field\">\n      <label class=\"gp-label\" for=\"est-amenities\">Comodidades gerais da propriedade</label>\n      <input class=\"gp-input\" type=\"text\" id=\"est-amenities\" name=\"amenities\" placeholder=\"Ex.: Wi-Fi, café da manhã, piscina\">\n    </div>\n\n    <!-- ETAPA 8: Acomodações e Quartos -->\n    <div class=\"gp-rooms-header-block\">\n      <div class=\"gp-rooms-head\">\n        <h3 id=\"rooms-title\">8. Acomodações e Quartos</h3>\n        <button type=\"button\" class=\"gp-btn gp-btn-add-room-pulse\" id=\"btn-add-room\">+ Adicionar tipo de quarto</button>\n      </div>\n      <!-- Caixa Sanfonada: Subtítulo Acomodações -->\n      <div class=\"gp-accordion-box gp-accordion-sub\" id=\"accordion-rooms-desc\">\n        <button type=\"button\" class=\"gp-accordion-trigger gp-sub-trigger\" aria-expanded=\"false\" aria-controls=\"rooms-desc-content\">\n          <span class=\"gp-trigger-text\">Como cadastrar os quartos</span>\n          <span class=\"gp-accordion-icon\" aria-hidden=\"true\">▾</span>\n        </button>\n        <div class=\"gp-accordion-content\" id=\"rooms-desc-content\">\n          <p>Tipos de quarto e camas reais. As unidades são criadas pela quantidade.</p>\n        </div>\n      </div>\n    </div>\n    <div id=\"rooms-list\" class=\"gp-rooms-list\"></div>\n    <div class=\"gp-rooms-bottom-actions\">\n      <button type=\"button\" class=\"gp-btn gp-btn-add-room-pulse\" id=\"btn-add-room-bottom\">+ Adicionar outro tipo de quarto</button>\n    </div>\n  </section>\n\n  <!-- SEÇÃO EXCLUSIVA: RESTAURANTES E GASTRONOMIA -->\n  <section id=\"section-restaurante-ops\" class=\"gp-ops-section\" hidden>\n    <h2>4. Operação do Restaurante / Bar</h2>\n    <div class=\"gp-form-grid-2\">\n      <div class=\"gp-field\">\n        <label class=\"gp-label\" for=\"rest-cuisine\">Especialidade / Culinária *</label>\n        <input class=\"gp-input\" type=\"text\" id=\"rest-cuisine\" name=\"cuisine\" placeholder=\"Ex.: Frutos do mar, Caiçara, Massas, Petiscos\">\n      </div>\n      <div class=\"gp-field\">\n        <label class=\"gp-label\" for=\"rest-capacity\">Capacidade de lugares sentados</label>\n        <input class=\"gp-input\" type=\"number\" id=\"rest-capacity\" name=\"restaurantCapacity\" min=\"1\" placeholder=\"Ex.: 60\">\n      </div>\n    </div>\n\n    <h3>Horários no evento</h3>\n    <p class=\"gp-muted gp-section-lead\">Turnos de funcionamento no festival.</p>\n\n    <!-- Sexta-feira 14/05 -->\n    <div class=\"gp-schedule-day\">\n      <div class=\"gp-schedule-day-header\">\n        <span class=\"gp-schedule-day-title\">Sexta-feira (14/05/2027)</span>\n        <label class=\"gp-checkbox-label\">\n          <input type=\"checkbox\" id=\"rest-fri-open\" checked> Aberto neste dia\n        </label>\n      </div>\n      <div class=\"gp-restaurant-shifts-grid\" id=\"rest-fri-hours\">\n        <div class=\"gp-restaurant-shift-card\">\n          <span class=\"gp-restaurant-shift-title\">Turno 1 (Principal)</span>\n          <div class=\"gp-restaurant-shift-inputs\">\n            <input class=\"gp-input\" type=\"time\" id=\"rest-fri-start1\" value=\"12:00\">\n            <span class=\"gp-restaurant-shift-sep\">às</span>\n            <input class=\"gp-input\" type=\"time\" id=\"rest-fri-end1\" value=\"16:00\">\n          </div>\n        </div>\n        <div class=\"gp-restaurant-shift-card\">\n          <span class=\"gp-restaurant-shift-title\">Turno 2 (Opcional)</span>\n          <div class=\"gp-restaurant-shift-inputs\">\n            <input class=\"gp-input\" type=\"time\" id=\"rest-fri-start2\" value=\"19:00\">\n            <span class=\"gp-restaurant-shift-sep\">às</span>\n            <input class=\"gp-input\" type=\"time\" id=\"rest-fri-end2\" value=\"23:30\">\n          </div>\n        </div>\n      </div>\n    </div>\n\n    <!-- Sábado 15/05 -->\n    <div class=\"gp-schedule-day\">\n      <div class=\"gp-schedule-day-header\">\n        <span class=\"gp-schedule-day-title\">Sábado (15/05/2027)</span>\n        <label class=\"gp-checkbox-label\">\n          <input type=\"checkbox\" id=\"rest-sat-open\" checked> Aberto neste dia\n        </label>\n      </div>\n      <div class=\"gp-restaurant-shifts-grid\" id=\"rest-sat-hours\">\n        <div class=\"gp-restaurant-shift-card\">\n          <span class=\"gp-restaurant-shift-title\">Turno 1 (Principal)</span>\n          <div class=\"gp-restaurant-shift-inputs\">\n            <input class=\"gp-input\" type=\"time\" id=\"rest-sat-start1\" value=\"12:00\">\n            <span class=\"gp-restaurant-shift-sep\">às</span>\n            <input class=\"gp-input\" type=\"time\" id=\"rest-sat-end1\" value=\"16:00\">\n          </div>\n        </div>\n        <div class=\"gp-restaurant-shift-card\">\n          <span class=\"gp-restaurant-shift-title\">Turno 2 (Opcional)</span>\n          <div class=\"gp-restaurant-shift-inputs\">\n            <input class=\"gp-input\" type=\"time\" id=\"rest-sat-start2\" value=\"19:00\">\n            <span class=\"gp-restaurant-shift-sep\">às</span>\n            <input class=\"gp-input\" type=\"time\" id=\"rest-sat-end2\" value=\"23:30\">\n          </div>\n        </div>\n      </div>\n    </div>\n  </section>\n\n  <!-- SEÇÃO EXCLUSIVA: TRANSPORTE MARÍTIMO -->\n  <section id=\"section-flexboat-ops\" class=\"gp-ops-section\" hidden>\n    <h2>4. Detalhes do Transporte Marítimo</h2>\n    <div class=\"gp-form-grid-2\">\n      <div class=\"gp-field\">\n        <label class=\"gp-label\" for=\"flex-vessel-type\">Tipo de Embarcação *</label>\n        <select class=\"gp-input\" id=\"flex-vessel-type\" name=\"vesselType\">\n          <option value=\"flexboat\">Flexboat / Bote inflável rígido</option>\n          <option value=\"escuna\">Escuna</option>\n          <option value=\"taxiboat\">Taxi Boat</option>\n          <option value=\"lancha\">Lancha Rápida</option>\n          <option value=\"outros\">Outro tipo de embarcação</option>\n        </select>\n      </div>\n      <div class=\"gp-field\">\n        <label class=\"gp-label\" for=\"flex-vessel-name\">Nome da Embarcação *</label>\n        <input class=\"gp-input\" type=\"text\" id=\"flex-vessel-name\" name=\"vesselName\" placeholder=\"Ex.: Flexboat Mar Azul II\">\n      </div>\n      <div class=\"gp-field\">\n        <label class=\"gp-label\" for=\"flex-capacity\">Capacidade de passageiros *</label>\n        <input class=\"gp-input\" type=\"number\" id=\"flex-capacity\" name=\"passengerCapacity\" min=\"1\" placeholder=\"Ex.: 32\">\n      </div>\n      <div class=\"gp-field\">\n        <label class=\"gp-label\" for=\"flex-pier\">Píer / Local de embarque principal *</label>\n        <input class=\"gp-input\" type=\"text\" id=\"flex-pier\" name=\"pier\" placeholder=\"Ex.: Píer de Conceição de Jacareí / Píer de Araçatiba\">\n      </div>\n    </div>\n\n    <div class=\"gp-field\">\n      <label class=\"gp-label\" for=\"flex-routes\">\n        Rotas e Travessias Atendidas *\n        <span class=\"gp-tooltip-trigger\" tabindex=\"0\" data-tooltip=\"Ex.: Conceição de Jacareí ↔ Araçatiba.\"><svg width=\"13\" height=\"13\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2.2\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\"><circle cx=\"12\" cy=\"12\" r=\"10\"></circle><line x1=\"12\" y1=\"16\" x2=\"12\" y2=\"12\"></line><line x1=\"12\" y1=\"8\" x2=\"12.01\" y2=\"8\"></line></svg></span>\n      </label>\n      <input class=\"gp-input\" type=\"text\" id=\"flex-routes\" name=\"routes\" placeholder=\"Ex.: Conceição de Jacareí ↔ Praia de Araçatiba\">\n    </div>\n\n    <!-- Passeios opcionais -->\n    <div class=\"gp-field\">\n      <label class=\"gp-label\" for=\"flex-tours\">Passeios turísticos oferecidos (opcional)</label>\n      <input class=\"gp-input\" type=\"text\" id=\"flex-tours\" name=\"tours\" placeholder=\"Ex.: Lagoa Verde, Gruta do Acaiá\">\n    </div>\n  </section>\n\n  <!-- SEÇÃO EXCLUSIVA: OUTROS SERVIÇOS -->\n  <section id=\"section-outros-ops\" class=\"gp-ops-section\" hidden>\n    <h2>4. Detalhes do Serviço</h2>\n    <div class=\"gp-form-grid-2\">\n      <div class=\"gp-field\">\n        <label class=\"gp-label\" for=\"outros-service-type\">Tipo de serviço oferecido *</label>\n        <input class=\"gp-input\" type=\"text\" id=\"outros-service-type\" name=\"serviceType\" placeholder=\"Ex.: Fotografia, Massoterapia, Stand-up paddle, Receptivo\">\n      </div>\n      <div class=\"gp-field\">\n        <label class=\"gp-label\" for=\"outros-hours\">Disponibilidade durante o evento</label>\n        <input class=\"gp-input\" type=\"text\" id=\"outros-hours\" name=\"otherHours\" placeholder=\"Ex.: Sexta a Domingo, das 08h às 18h\">\n      </div>\n    </div>\n  </section>\n\n  <!-- ETAPA FOTOS GERAIS DA POUSADA / ESTABELECIMENTO -->\n  <section class=\"gp-photos-section\" aria-labelledby=\"photos-title\">\n    <h2 id=\"photos-title\">Fotos do estabelecimento</h2>\n\n    <!-- Caixa Sanfonada: Orientações de Fotos Gerais -->\n    <div class=\"gp-accordion-box gp-accordion-sub\" id=\"accordion-photos-desc\">\n      <button type=\"button\" class=\"gp-accordion-trigger gp-sub-trigger\" aria-expanded=\"false\" aria-controls=\"photos-desc-content\">\n        <span class=\"gp-trigger-text\">Quais fotos enviar</span>\n        <span class=\"gp-accordion-icon\" aria-hidden=\"true\">▾</span>\n      </button>\n      <div class=\"gp-accordion-content\" id=\"photos-desc-content\">\n        <p>Fachada, recepção, áreas comuns e vista. Foto de quarto vai no quarto, acima.</p>\n        <p class=\"gp-photos-category-hint\">A primeira foto é a capa.</p>\n      </div>\n    </div>\n\n    <div class=\"gp-field\">\n      <label class=\"gp-label\" for=\"est-photos-input\">Imagens (máx. 5MB cada)</label>\n      <input class=\"gp-input\" type=\"file\" id=\"est-photos-input\" accept=\"image/jpeg,image/png,image/webp\" multiple>\n    </div>\n    <div id=\"est-photos-preview\" class=\"gp-photos-preview\"></div>\n  </section>\n\n  <!-- PAINEL DE RESUMO AUTOMÁTICO DO CADASTRO (DINÂMICO) -->\n  <section id=\"gp-summary-panel\" class=\"gp-summary-panel\" aria-label=\"Resumo do Cadastro da Pousada\">\n    <div class=\"gp-summary-header\">\n      <div class=\"gp-summary-title-wrap\">\n        <h3 class=\"gp-summary-title\">Resumo da pousada</h3>\n      </div>\n      <span class=\"gp-summary-live\">Tempo Real</span>\n    </div>\n    <div class=\"gp-summary-grid\">\n      <div class=\"gp-summary-card\">\n        <span class=\"gp-summary-card-label\">Tipos de Acomodação</span>\n        <strong class=\"gp-summary-card-value\" id=\"summary-room-types\">0 tipos</strong>\n      </div>\n      <div class=\"gp-summary-card\">\n        <span class=\"gp-summary-card-label\">Unidades</span>\n        <strong class=\"gp-summary-card-value\" id=\"summary-total-units\">0 unidades</strong>\n      </div>\n      <div class=\"gp-summary-card\">\n        <span class=\"gp-summary-card-label\">Capacidade total</span>\n        <strong class=\"gp-summary-card-value\" id=\"summary-total-capacity\">0 hóspedes</strong>\n      </div>\n      <div class=\"gp-summary-card\">\n        <span class=\"gp-summary-card-label\">Forma de Reservas</span>\n        <strong class=\"gp-summary-card-value\" id=\"summary-system-selected\">Híbrido</strong>\n      </div>\n    </div>\n    \n    <div class=\"gp-summary-pricing-row\">\n      <div class=\"gp-summary-pricing-col gp-summary-collective-col\">\n        <div class=\"gp-summary-subheading\">Tarifa Coletiva (por pessoa)</div>\n        <div class=\"gp-summary-collective-val\" id=\"summary-collective-rate\">R$ 350,00</div>\n      </div>\n      <div class=\"gp-summary-pricing-col gp-summary-private-col\">\n        <div class=\"gp-summary-subheading\">Privativo por ocupação</div>\n        <div class=\"gp-summary-priv-table\" id=\"summary-private-rates\">\n          <!-- Taxas de 1 a 6 hóspedes, geradas pelo JS -->\n        </div>\n      </div>\n    </div>\n  </section>\n\n  <div id=\"est-form-status\" class=\"gp-alert gp-form-status\" role=\"status\" aria-live=\"polite\" hidden></div>\n\n\n      <section class=\"gp-partner-terms\" id=\"partner-terms-block\" aria-labelledby=\"partner-terms-title\">\n        <span class=\"gp-partner-terms-eyebrow\">Compromisso com o evento</span>\n        <h2 id=\"partner-terms-title\">Termos de Compromisso do Parceiro</h2>\n        <p>Sem comissão. Pagamento ao parceiro faltando 1 dia para o evento. Preço, disponibilidade e reserva confirmada devem ser honrados. Erro ou má-fé pode suspender o cadastro e gerar ressarcimento do prejuízo comprovado.</p>\n        <p class=\"gp-partner-terms-status\" id=\"partner-terms-acceptance-status\" role=\"status\" hidden></p>\n        <label class=\"gp-partner-terms-check\">\n          <input type=\"checkbox\" id=\"partner-terms-accept\" required>\n          <span id=\"partner-terms-check-label\">Li e aceito os Termos de Compromisso do Parceiro, versão 1.2, e declaro que posso representar este estabelecimento. *</span>\n        </label>\n        <a class=\"gp-partner-terms-link\" id=\"partner-terms-link\" href=\"../termos-compromisso-parceiro/index.html\" target=\"_blank\" rel=\"noopener\">Ler os Termos de Compromisso</a>\n      </section>\n\n  <!-- Barra de Ações: Salvar Rascunho & Enviar -->\n  <div class=\"gp-form-actions\">\n    <button type=\"button\" class=\"gp-btn gp-btn-ghost\" id=\"btn-save-draft\">\n      Salvar rascunho\n    </button>\n    <button type=\"submit\" class=\"gp-btn gp-btn-primary\" id=\"btn-submit-est\">\n      Enviar para análise\n    </button>\n  </div>\n</form>";

  var ALLOWED_MIME = ['image/jpeg', 'image/png', 'image/webp'];
  var MAX_PHOTO_BYTES = 5 * 1024 * 1024;

  function validatePhotoFile(file) {
    if (!file) return { valid: false, error: 'Arquivo inválido.' };
    if (ALLOWED_MIME.indexOf(file.type) === -1) {
      return { valid: false, error: 'Formato não suportado. Use JPG, PNG ou WebP.' };
    }
    if (file.size > MAX_PHOTO_BYTES) {
      return { valid: false, error: 'Arquivo excede o limite de 5MB.' };
    }
    return { valid: true };
  }

  function resolvePhotoUrl(client, photoRef) {
    if (!photoRef) return '';
    if (typeof photoRef === 'object' && photoRef !== null) {
      if (photoRef.url) return photoRef.url;
      if (photoRef.value != null) photoRef = photoRef.value;
      else if (photoRef.path) photoRef = photoRef.path;
      else if (photoRef.name) photoRef = photoRef.name;
    }
    if (typeof photoRef === 'string') {
      if (photoRef.startsWith('http://') || photoRef.startsWith('https://') || photoRef.startsWith('blob:') || photoRef.startsWith('data:')) {
        return photoRef;
      }
      if (photoRef.startsWith('estabelecimentos/')) {
        if (client && client.storage) {
          try {
            var pub = client.storage.from('event-media').getPublicUrl(photoRef);
            if (pub && pub.data && pub.data.publicUrl) return pub.data.publicUrl;
          } catch (e) {}
        }
        return 'https://dsiyqphktrpjohzpixyx.supabase.co/storage/v1/object/public/event-media/' + photoRef;
      }
      return photoRef;
    }
    return '';
  }

  async function resolveSignedPhotoUrl(client, photoRef, expiresIn) {
    if (!photoRef) return '';
    if (typeof photoRef === 'object' && photoRef !== null) {
      if (photoRef.signedUrl) return photoRef.signedUrl;
      if (photoRef.url) return photoRef.url;
      if (photoRef.value != null) photoRef = photoRef.value;
      else if (photoRef.path) photoRef = photoRef.path;
    }
    if (typeof photoRef === 'string') {
      if (photoRef.startsWith('http://') || photoRef.startsWith('https://') || photoRef.startsWith('blob:') || photoRef.startsWith('data:')) {
        return photoRef;
      }
      if (photoRef.startsWith('estabelecimentos/')) {
        expiresIn = expiresIn || 3600;
        if (client && client.storage) {
          try {
            var res = await client.storage.from('event-media').createSignedUrl(photoRef, expiresIn);
            if (res && res.data && res.data.signedUrl) return res.data.signedUrl;
          } catch (e) {
            console.warn('Erro ao gerar signed URL para foto:', e);
          }
        }
        return resolvePhotoUrl(client, photoRef);
      }
      return photoRef;
    }
    return '';
  }

  async function uploadPhotoToStorage(client, registrationId, file) {
    if (!client || !client.storage) {
      console.warn('Storage client não disponível.');
      return null;
    }
    var sanitized = file.name.replace(/[^a-zA-Z0-9._-]/g, '_');
    var storagePath = 'estabelecimentos/' + registrationId + '/' + Date.now() + '_' + sanitized;
    var res = await client.storage.from('event-media').upload(storagePath, file, {
      upsert: true,
      contentType: file.type || 'image/jpeg'
    });
    if (res.error) {
      console.error('Erro no upload para Supabase Storage:', res.error);
      throw res.error;
    }
    var pub = client.storage.from('event-media').getPublicUrl(storagePath);
    var publicUrl = (pub && pub.data && pub.data.publicUrl) ? pub.data.publicUrl : '';
    return {
      path: storagePath,
      url: publicUrl,
      name: sanitized
    };
  }

  var activeDragContext = null;

  function bindDragEvents(thumb, array, index, category, renderCallback) {
    thumb.addEventListener('dragstart', function (e) {
      activeDragContext = { category: category, fromIndex: index, array: array };
      try {
        e.dataTransfer.setData('text/plain', JSON.stringify({ category: category, index: index }));
        e.dataTransfer.effectAllowed = 'move';
      } catch (err) {}
      thumb.classList.add('is-dragging');
    });

    thumb.addEventListener('dragover', function (e) {
      if (activeDragContext && activeDragContext.category === category) {
        e.preventDefault();
        try { e.dataTransfer.dropEffect = 'move'; } catch (err) {}
        thumb.classList.add('is-drop-target');
      }
    });

    thumb.addEventListener('dragleave', function () {
      thumb.classList.remove('is-drop-target');
    });

    thumb.addEventListener('drop', function (e) {
      e.preventDefault();
      thumb.classList.remove('is-drop-target');
      if (activeDragContext && activeDragContext.category === category) {
        var fromIndex = activeDragContext.fromIndex;
        var toIndex = index;
        if (fromIndex !== toIndex && fromIndex >= 0 && toIndex >= 0 && fromIndex < array.length && toIndex < array.length) {
          var moved = array.splice(fromIndex, 1)[0];
          array.splice(toIndex, 0, moved);
          activeDragContext = null;
          renderCallback();
        }
      }
    });

    thumb.addEventListener('dragend', function () {
      thumb.classList.remove('is-dragging');
      var parent = thumb.parentElement;
      if (parent) {
        parent.querySelectorAll('.is-drop-target').forEach(function (el) {
          el.classList.remove('is-drop-target');
        });
      }
      activeDragContext = null;
    });
  }

  function bindPointerEvents(thumb, array, index, category, container, renderCallback) {
    var isPointerDragging = false;
    var startX = 0;
    var startY = 0;

    thumb.addEventListener('pointerdown', function (e) {
      if (e.pointerType !== 'touch') return;
      if (e.target.closest('button')) return;

      startX = e.clientX;
      startY = e.clientY;
      isPointerDragging = false;

      function onPointerMove(moveEvent) {
        var dx = moveEvent.clientX - startX;
        var dy = moveEvent.clientY - startY;
        if (!isPointerDragging && (Math.abs(dx) > 12 || Math.abs(dy) > 12)) {
          isPointerDragging = true;
          thumb.classList.add('is-dragging');
          if (thumb.setPointerCapture) {
            try { thumb.setPointerCapture(e.pointerId); } catch (err) {}
          }
        }

        if (isPointerDragging) {
          moveEvent.preventDefault();
          var targetEl = document.elementFromPoint(moveEvent.clientX, moveEvent.clientY);
          var targetThumb = targetEl ? targetEl.closest('[data-category="' + category + '"]') : null;
          container.querySelectorAll('[data-category="' + category + '"]').forEach(function (el) {
            if (el === targetThumb && el !== thumb) {
              el.classList.add('is-drop-target');
            } else {
              el.classList.remove('is-drop-target');
            }
          });
        }
      }

      function onPointerUp(upEvent) {
        thumb.removeEventListener('pointermove', onPointerMove);
        thumb.removeEventListener('pointerup', onPointerUp);
        thumb.removeEventListener('pointercancel', onPointerUp);

        if (isPointerDragging) {
          thumb.classList.remove('is-dragging');
          if (thumb.releasePointerCapture) {
            try { thumb.releasePointerCapture(e.pointerId); } catch (err) {}
          }

          var targetEl = document.elementFromPoint(upEvent.clientX, upEvent.clientY);
          var targetThumb = targetEl ? targetEl.closest('[data-category="' + category + '"]') : null;
          container.querySelectorAll('.is-drop-target').forEach(function (el) {
            el.classList.remove('is-drop-target');
          });

          if (targetThumb && targetThumb !== thumb) {
            var toIdx = parseInt(targetThumb.dataset.index, 10);
            if (!isNaN(toIdx) && toIdx !== index && toIdx >= 0 && toIdx < array.length) {
              var moved = array.splice(index, 1)[0];
              array.splice(toIdx, 0, moved);
              renderCallback();
            }
          }
        }
      }

      thumb.addEventListener('pointermove', onPointerMove);
      thumb.addEventListener('pointerup', onPointerUp);
      thumb.addEventListener('pointercancel', onPointerUp);
    });
  }

  function closeAllCustomSelects(exceptWrapper) {
    if (typeof document === 'undefined') return;
    var openWrappers = document.querySelectorAll('.gp-custom-select-wrapper.is-open');
    openWrappers.forEach(function (w) {
      if (exceptWrapper && w === exceptWrapper) return;
      w.classList.remove('is-open');
      w.classList.remove('is-dropup');
      var tr = w.querySelector('.gp-custom-select-trigger');
      if (tr) tr.setAttribute('aria-expanded', 'false');
      var items = w.querySelectorAll('.gp-custom-select-option');
      items.forEach(function (it) { it.classList.remove('is-focused'); });
    });
  }

  if (typeof document !== 'undefined') {
    document.addEventListener('click', function (e) {
      if (!e.target.closest || !e.target.closest('.gp-custom-select-wrapper')) {
        closeAllCustomSelects();
      }
    });

    window.addEventListener('resize', function () {
      closeAllCustomSelects();
    }, { passive: true });
  }

  function initCustomSelect(selectEl) {
    if (!selectEl || typeof document === 'undefined') return;
    if (selectEl.dataset && selectEl.dataset.customized === 'true') return;
    if (selectEl.parentNode && selectEl.parentNode.classList && selectEl.parentNode.classList.contains('gp-custom-select-wrapper')) return;

    var parent = selectEl.parentNode;
    if (!parent) return;

    selectEl.dataset.customized = 'true';

    // 1. Criar Wrapper Contenedor
    var wrapper = document.createElement('div');
    wrapper.className = 'gp-custom-select-wrapper';
    if (selectEl.id) {
      wrapper.classList.add('gp-wrapper-' + selectEl.id);
    }
    if (selectEl.classList.contains('gp-room-units-select')) {
      wrapper.classList.add('gp-wrapper-room-units-select');
    }

    // Inserir wrapper no DOM e mover o select para dentro dele
    parent.insertBefore(wrapper, selectEl);
    wrapper.appendChild(selectEl);

    // 2. Ocultar o select nativo com segurança acessível
    selectEl.classList.add('gp-custom-select-native');
    selectEl.setAttribute('tabindex', '-1');
    selectEl.setAttribute('aria-hidden', 'true');

    // 3. Criar o Gatilho Visível (Trigger Button)
    var trigger = document.createElement('button');
    trigger.type = 'button';
    trigger.className = 'gp-custom-select-trigger';
    trigger.setAttribute('aria-haspopup', 'listbox');
    trigger.setAttribute('aria-expanded', 'false');

    var triggerText = document.createElement('span');
    triggerText.className = 'gp-custom-select-trigger-text';

    var arrow = document.createElement('span');
    arrow.className = 'gp-custom-select-arrow';
    arrow.setAttribute('aria-hidden', 'true');
    arrow.innerHTML = '▾';

    trigger.appendChild(triggerText);
    trigger.appendChild(arrow);
    wrapper.appendChild(trigger);

    // 4. Criar o Menu Dropdown Aberto (Quinas 8px nos 4 cantos e rolagem)
    var menu = document.createElement('div');
    menu.className = 'gp-custom-select-menu';
    menu.setAttribute('role', 'listbox');
    menu.setAttribute('tabindex', '-1');
    wrapper.appendChild(menu);

    var focusedIndex = -1;

    // Renderiza as opções do menu customizado a partir dos <option> nativos
    function renderCustomOptions() {
      menu.innerHTML = '';
      var options = selectEl.options || [];
      var selectedIndex = selectEl.selectedIndex >= 0 ? selectEl.selectedIndex : 0;
      var selectedOpt = options[selectedIndex] || null;
      triggerText.textContent = selectedOpt ? selectedOpt.text : 'Selecione...';

      for (var i = 0; i < options.length; i++) {
        (function (opt, idx) {
          var item = document.createElement('div');
          item.className = 'gp-custom-select-option';
          item.setAttribute('role', 'option');
          item.setAttribute('data-value', opt.value);

          var isSelected = (opt.selected || selectEl.value === opt.value);
          if (isSelected) {
            item.classList.add('is-selected');
            item.setAttribute('aria-selected', 'true');
          } else {
            item.setAttribute('aria-selected', 'false');
          }

          var labelSpan = document.createElement('span');
          labelSpan.className = 'gp-custom-select-option-label';
          labelSpan.textContent = opt.text;
          item.appendChild(labelSpan);

          if (isSelected) {
            var checkIcon = document.createElement('span');
            checkIcon.className = 'gp-custom-select-option-check';
            checkIcon.textContent = '✓';
            item.appendChild(checkIcon);
          }

          item.addEventListener('click', function (e) {
            e.stopPropagation();
            selectValue(opt.value);
          });

          menu.appendChild(item);
        })(options[i], i);
      }
    }

    // Sincroniza o texto do trigger e o item ativo a partir do select nativo
    function syncFromNative() {
      var options = selectEl.options || [];
      var selectedIndex = selectEl.selectedIndex >= 0 ? selectEl.selectedIndex : 0;
      var selectedOpt = options[selectedIndex] || null;
      triggerText.textContent = selectedOpt ? selectedOpt.text : 'Selecione...';

      var items = menu.querySelectorAll('.gp-custom-select-option');
      items.forEach(function (it) {
        var isThis = it.getAttribute('data-value') === selectEl.value;
        it.classList.toggle('is-selected', isThis);
        it.setAttribute('aria-selected', isThis ? 'true' : 'false');
        var chk = it.querySelector('.gp-custom-select-option-check');
        if (isThis) {
          if (!chk) {
            var newChk = document.createElement('span');
            newChk.className = 'gp-custom-select-option-check';
            newChk.textContent = '✓';
            it.appendChild(newChk);
          }
        } else if (chk) {
          chk.remove();
        }
      });
    }

    // Posicionamento inteligente (detecta falta de espaço abaixo e abre para cima)
    function adjustPosition() {
      var rect = wrapper.getBoundingClientRect();
      var menuHeight = menu.offsetHeight || 220;
      var windowHeight = window.innerHeight || (document.documentElement && document.documentElement.clientHeight) || 600;
      var spaceBelow = windowHeight - rect.bottom;
      var spaceAbove = rect.top;

      if (spaceBelow < menuHeight && spaceAbove > spaceBelow) {
        wrapper.classList.add('is-dropup');
      } else {
        wrapper.classList.remove('is-dropup');
      }
    }

    function openDropdown() {
      closeAllCustomSelects(wrapper);
      renderCustomOptions();
      wrapper.classList.add('is-open');
      trigger.setAttribute('aria-expanded', 'true');
      adjustPosition();
      focusedIndex = -1;

      var selItem = menu.querySelector('.gp-custom-select-option.is-selected');
      if (selItem && selItem.scrollIntoView) {
        selItem.scrollIntoView({ block: 'nearest' });
      }
    }

    function closeDropdown() {
      wrapper.classList.remove('is-open');
      wrapper.classList.remove('is-dropup');
      trigger.setAttribute('aria-expanded', 'false');
      focusedIndex = -1;
      var items = menu.querySelectorAll('.gp-custom-select-option');
      items.forEach(function (it) { it.classList.remove('is-focused'); });
    }

    function toggleDropdown() {
      if (wrapper.classList.contains('is-open')) {
        closeDropdown();
      } else {
        openDropdown();
      }
    }

    function selectValue(val) {
      if (selectEl.value !== val) {
        selectEl.value = val;
      }
      syncFromNative();
      selectEl.dispatchEvent(new Event('change', { bubbles: true }));
      selectEl.dispatchEvent(new Event('input', { bubbles: true }));
      closeDropdown();
      trigger.focus();
    }

    // Clique no gatilho
    trigger.addEventListener('click', function (e) {
      e.stopPropagation();
      toggleDropdown();
    });

    // Foco direcionado ao gatilho se o label associado for clicado
    selectEl.addEventListener('focus', function () {
      trigger.focus();
    });

    // Navegação completa por teclado (Acessibilidade)
    trigger.addEventListener('keydown', function (e) {
      var items = menu.querySelectorAll('.gp-custom-select-option');
      if (e.key === 'ArrowDown' || e.key === 'Down') {
        e.preventDefault();
        if (!wrapper.classList.contains('is-open')) {
          openDropdown();
        }
        focusedIndex = Math.min(items.length - 1, focusedIndex + 1);
        highlightFocused(items);
      } else if (e.key === 'ArrowUp' || e.key === 'Up') {
        e.preventDefault();
        if (!wrapper.classList.contains('is-open')) {
          openDropdown();
        }
        focusedIndex = Math.max(0, focusedIndex - 1);
        highlightFocused(items);
      } else if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        if (wrapper.classList.contains('is-open')) {
          if (focusedIndex >= 0 && items[focusedIndex]) {
            selectValue(items[focusedIndex].getAttribute('data-value'));
          } else {
            closeDropdown();
          }
        } else {
          openDropdown();
        }
      } else if (e.key === 'Escape' || e.key === 'Esc') {
        if (wrapper.classList.contains('is-open')) {
          e.preventDefault();
          closeDropdown();
        }
      } else if (e.key === 'Tab') {
        if (wrapper.classList.contains('is-open')) {
          closeDropdown();
        }
      }
    });

    function highlightFocused(items) {
      items.forEach(function (it, idx) {
        if (idx === focusedIndex) {
          it.classList.add('is-focused');
          if (it.scrollIntoView) it.scrollIntoView({ block: 'nearest' });
        } else {
          it.classList.remove('is-focused');
        }
      });
    }

    // Interceptação reativa do setter 'value' para sincronização automática
    try {
      if (typeof HTMLSelectElement !== 'undefined') {
        var protoDesc = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value');
        if (protoDesc && protoDesc.set) {
          Object.defineProperty(selectEl, 'value', {
            get: function () {
              return protoDesc.get.call(this);
            },
            set: function (newVal) {
              protoDesc.set.call(this, newVal);
              syncFromNative();
            },
            configurable: true
          });
        }
      }
    } catch (eDesc) {
      // fallback silencioso
    }

    selectEl.addEventListener('change', function () {
      syncFromNative();
    });

    selectEl._syncCustomSelect = syncFromNative;
    selectEl._renderCustomSelect = renderCustomOptions;

    renderCustomOptions();
  }

  function initAllCustomSelects(container) {
    if (typeof document === 'undefined') return;
    var root = container || document;
    var selectors = [
      '#est-type-select',
      '#est-cadastur-status',
      '#est-cep-select',
      '#flex-vessel-type',
      '.gp-room-capacity-select',
      '.gp-room-bath-select',
      '.gp-room-units-select',
      '.gp-bed-type-select'
    ];
    var list = root.querySelectorAll(selectors.join(', '));
    list.forEach(function (s) {
      initCustomSelect(s);
    });
  }

  var SharedEstablishmentForm = {
    getHtml: function (options) {
      options = options || {};
      var isStaff = Boolean(options.isStaff || options.context === 'admin');
      var formHtml = FORM_TEMPLATE;
      if (isStaff) {
        formHtml = formHtml.replace(
          '<button type="submit" class="gp-btn gp-btn-primary" id="btn-submit-est">\n          Enviar para análise\n        </button>',
          '<button type="submit" class="gp-btn gp-btn-primary" id="btn-submit-est">Salvar Alterações Administrativas</button>'
        );
      }
      return formHtml;
    },

    render: function (targetContainer, options) {
      if (!targetContainer) return null;
      if (typeof targetContainer === 'string') {
        targetContainer = document.querySelector(targetContainer);
      }
      if (!targetContainer) return null;

      targetContainer.innerHTML = this.getHtml(options);
      var form = targetContainer.querySelector('#establishment-form');
      return form;
    },

    resolvePhotoUrl: resolvePhotoUrl,
    resolveStorageUrl: resolvePhotoUrl,
    resolveSignedPhotoUrl: resolveSignedPhotoUrl,
    uploadPhotoToStorage: uploadPhotoToStorage,
    validatePhotoFile: validatePhotoFile,

    init: function (container, options) {
      if (!container) return null;
      if (typeof container === 'string') {
        container = document.querySelector(container);
      }
      if (!container) return null;

      var form = container.querySelector('#establishment-form') || container;
      options = options || {};
      var client = options.supabaseClient || (global.AdminAuth && typeof global.AdminAuth.getClient === 'function' ? global.AdminAuth.getClient() : null);
      var isStaff = Boolean(options.isStaff || options.context === 'admin');
      initAllCustomSelects(form);

      // Setinhas de explicação (sanfonas): o admin monta esta ficha pelo
      // SharedEstablishmentForm e nunca chamava o initAccordions da página
      // do parceiro, então a setinha não abria na ficha do admin.
      // Delegação única no documento, idempotente.
      if (document.documentElement.dataset.gpAccordionsBound !== 'true') {
        document.documentElement.dataset.gpAccordionsBound = 'true';
        document.addEventListener('click', function (e) {
          var trigger = e.target.closest ? e.target.closest('.gp-accordion-trigger') : null;
          if (!trigger) return;
          var box = trigger.closest('.gp-accordion-box');
          if (!box) return;
          e.preventDefault();
          var isOpen = box.classList.toggle('is-open');
          trigger.setAttribute('aria-expanded', isOpen ? 'true' : 'false');
          var content = box.querySelector('.gp-accordion-content');
          if (content) content.hidden = !isOpen;
          var icon = trigger.querySelector('.gp-accordion-icon');
          if (icon) icon.textContent = isOpen ? '▴' : '▾';
        });
      }

      // Decisão de Max (11/12/2026, pergunta 8 do jogo): a função do
      // responsável é editável na ficha do admin. No formulário do
      // parceiro o campo continua somente leitura (readonly do template).
      var roleInput = form.querySelector('#est-responsible-role');
      if (roleInput && isStaff) {
        roleInput.removeAttribute('readonly');
        roleInput.placeholder = 'Ex.: Proprietário';
      }

      var PARTNER_TERMS_VERSION = '1.2';
      var partnerTermsStatus = null;
      var termsCheckbox = form.querySelector('#partner-terms-accept');
      var termsLabel = form.querySelector('#partner-terms-check-label');
      var termsLink = form.querySelector('#partner-terms-link');
      var termsStatusEl = form.querySelector('#partner-terms-acceptance-status');
      if (isStaff && termsLabel) {
        termsLabel.textContent = 'Aceite dos Termos de Compromisso do Parceiro registrado pelo próprio parceiro.';
      }
      if (isStaff && termsLink) termsLink.href = 'gestao-parceiros/termos-compromisso-parceiro/index.html';
      function renderPartnerTermsStatus(data) {
        partnerTermsStatus = data || null;
        if (!termsStatusEl) return;
        if (!data || !data.accepted) {
          termsStatusEl.hidden = false;
          termsStatusEl.textContent = isStaff
            ? 'O parceiro ainda não aceitou os Termos. O aceite é feito por ele na gestão de parceiros.'
            : 'Aceite da versão ' + PARTNER_TERMS_VERSION + ' ainda não registrado.';
          if (termsCheckbox) { termsCheckbox.checked = false; termsCheckbox.disabled = isStaff; }
          return;
        }
        var when = data.accepted_at ? new Date(data.accepted_at).toLocaleString('pt-BR') : '';
        var who = data.responsible_name || data.accepted_email || 'responsável';
        var origin = data.origin === 'admin_attestation' ? ' · confirmação registrada no painel admin' : '';
        var outdated = data.needs_new_acceptance || (data.current_version && data.terms_version !== data.current_version);
        termsStatusEl.hidden = false;
        termsStatusEl.textContent = 'Termos v' + data.terms_version + ' aceitos em ' + when + ' por ' + who + origin + '.'
          + (outdated ? ' A versão atual é a v' + (data.current_version || PARTNER_TERMS_VERSION) + ': o parceiro aceita a nova versão no próximo envio; este envio segue pelo aceite da época.' : '');
        if (termsCheckbox) {
          // Admin nunca aceita pelo parceiro: caixinha só reflete o aceite real.
          // Parceiro com aceite antigo marca de novo para aceitar a versão atual.
          termsCheckbox.checked = isStaff || !outdated;
          termsCheckbox.disabled = isStaff || !outdated;
        }
      }
      async function loadPartnerTermsStatus(registrationId) {
        if (!registrationId || !client || typeof client.rpc !== 'function') return null;
        try {
          var res = await client.rpc('bdc2027_partner_terms_status', { p_registration_id: registrationId });
          if (!res.error && res.data) { renderPartnerTermsStatus(res.data); return res.data; }
        } catch (_) {}
        return null;
      }
      async function ensurePartnerTermsAccepted(registrationId) {
        var okStatus = function (d) { return d && d.accepted && (isStaff || !d.needs_new_acceptance); };
        if (okStatus(partnerTermsStatus)) return partnerTermsStatus;
        var loaded = await loadPartnerTermsStatus(registrationId);
        if (okStatus(loaded)) return loaded;
        if (isStaff) {
          throw new Error('O parceiro ainda não aceitou os Termos de Compromisso. O aceite precisa ser feito por ele na gestão de parceiros.');
        }
        if (!termsCheckbox || !termsCheckbox.checked) {
          if (termsCheckbox && typeof termsCheckbox.focus === 'function') termsCheckbox.focus();
          throw new Error('Marque a caixinha dos Termos de Compromisso do Parceiro para salvar ou aprovar.');
        }
        var res = await client.rpc('bdc2027_partner_terms_accept', {
          p_registration_id: registrationId,
          p_version: PARTNER_TERMS_VERSION,
          p_origin: isStaff ? 'admin_attestation' : 'partner',
          p_responsible_name: ((form.querySelector('#est-owner-name') || {}).value || '').trim() || null,
          p_responsible_role: (((form.querySelector('#est-responsible-role') || document.getElementById('est-responsible-role')) || {}).value || '').trim() || null,
          p_user_agent: (global.navigator && global.navigator.userAgent) || null
        });
        if (res.error || !res.data || res.data.ok !== true) {
          throw (res.error || new Error('Não foi possível registrar o aceite dos termos.'));
        }
        renderPartnerTermsStatus(Object.assign({}, res.data, { accepted: true }));
        return partnerTermsStatus;
      }

      // Estado local deste formulário
      var roomCounter = 0;
      var generalPhotos = []; // pode conter strings (paths/urls), referências originais ou File objects
      var originalRegistration = options.registrationData || null;
      var originalOperationalDetails = {};
      var originalRooms = [];
      var roomsList = form.querySelector('#rooms-list');
      var typeSelect = form.querySelector('#est-type-select');
      var hiddenType = form.querySelector('#est-type');

      // 1. Troca de categoria
      function updateCategoryView(type) {
        var validTypes = ['pousada', 'restaurante', 'flexboat', 'outros'];
        var activeType = validTypes.indexOf(type) !== -1 ? type : 'pousada';
        if (typeSelect) typeSelect.value = activeType;
        if (hiddenType) hiddenType.value = activeType;

        var secMap = {
          pousada: form.querySelector('#section-pousada-rooms'),
          restaurante: form.querySelector('#section-restaurante-ops'),
          flexboat: form.querySelector('#section-flexboat-ops'),
          outros: form.querySelector('#section-outros-ops')
        };

        validTypes.forEach(function (t) {
          var sec = secMap[t];
          if (sec) {
            sec.hidden = (t !== activeType);
            if (t === activeType) {
              sec.classList.add('is-active');
            } else {
              sec.classList.remove('is-active');
            }
          }
        });

        var summarySec = form.querySelector('#gp-summary-panel');
        if (summarySec) {
          summarySec.style.display = (activeType === 'pousada') ? 'block' : 'none';
        }

        var fieldCadastur = form.querySelector('#field-cadastur');
        if (fieldCadastur) {
          var labelTxt = fieldCadastur.querySelector('.gp-label');
          if (activeType === 'pousada' || activeType === 'flexboat') {
            if (labelTxt) labelTxt.innerHTML = 'CADASTUR * <span class="gp-tooltip-trigger" tabindex="0" data-tooltip="Obrigatório para Hospedagem e Transporte Turístico."><svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10"></circle><line x1="12" y1="16" x2="12" y2="12"></line><line x1="12" y1="8" x2="12.01" y2="8"></line></svg></span>';
          } else {
            if (labelTxt) labelTxt.innerHTML = 'CADASTUR <span class="gp-tooltip-trigger" tabindex="0" data-tooltip="Recomendado para prestadores de serviços turísticos."><svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10"></circle><line x1="12" y1="16" x2="12" y2="12"></line><line x1="12" y1="8" x2="12.01" y2="8"></line></svg></span>';
          }
        }
      }

      if (typeSelect) {
        typeSelect.addEventListener('change', function () {
          updateCategoryView(typeSelect.value);
        });
      }

      // 2. Sistema de Hospedagem (Pousada)
      var systemInput = form.querySelector('#est-hospitality-system');
      var boxPricingCollective = form.querySelector('#box-pricing-collective');
      var boxPricingPrivate = form.querySelector('#box-pricing-private');

      function applyHospitalitySystem(selectedSystem) {
        var sys = selectedSystem == null ? '' : selectedSystem;
        if (systemInput) systemInput.value = sys;

        form.querySelectorAll('[data-system-opt]').forEach(function (card) {
          var isThis = card.getAttribute('data-system-opt') === sys;
          card.classList.toggle('is-selected', isThis);
          card.setAttribute('aria-checked', isThis ? 'true' : 'false');
          var chooseBtn = card.querySelector('.gp-btn-choose-system');
          if (chooseBtn) {
            chooseBtn.classList.toggle('is-active', isThis);
          }
        });

        if (boxPricingCollective && boxPricingPrivate) {
          if (sys === 'hibrido') {
            boxPricingCollective.hidden = false;
            boxPricingPrivate.hidden = false;
          } else if (sys === 'privativo') {
            boxPricingCollective.hidden = true;
            boxPricingPrivate.hidden = false;
          } else if (sys === 'coletivo') {
            boxPricingCollective.hidden = false;
            boxPricingPrivate.hidden = true;
          }
        }
        updateSummaryPanel();
      }

      form.querySelectorAll('[data-system-opt]').forEach(function (card) {
        card.addEventListener('click', function () {
          var chosen = card.getAttribute('data-system-opt');
          applyHospitalitySystem(chosen);
        });
      });

      // 3. Horários e Badges
      var checkinInput = form.querySelector('#est-checkin');
      var checkoutInput = form.querySelector('#est-checkout');
      var scheduleBadge = form.querySelector('#badge-recommended-schedule');

      function updateScheduleBadge() {
        if (!checkinInput || !checkoutInput || !scheduleBadge) return;
        var isRec = (checkinInput.value === '11:00' && checkoutInput.value === '16:00');
        scheduleBadge.hidden = !isRec;
      }

      if (checkinInput && checkoutInput) {
        checkinInput.addEventListener('change', updateScheduleBadge);
        checkoutInput.addEventListener('change', updateScheduleBadge);
      }

      // 4. Fotos Gerais do Estabelecimento
      var photosInput = form.querySelector('#est-photos-input');
      var photosPreview = form.querySelector('#est-photos-preview');

      function renderGeneralPhotos() {
        if (!photosPreview) return;
        photosPreview.innerHTML = '';
        generalPhotos.forEach(function (item, idx) {
          var thumb = document.createElement('div');
          thumb.className = 'gp-photo-thumb' + (idx === 0 ? ' is-cover' : '');
          thumb.setAttribute('draggable', 'true');
          thumb.dataset.index = String(idx);
          thumb.dataset.category = 'general_photos';
          var url = resolvePhotoUrl(client, item);

          thumb.innerHTML =
            '<img src="' + url + '" alt="Foto ' + (idx + 1) + ' do estabelecimento" draggable="false">' +
            '<span class="gp-photo-order-badge" title="Posição ' + (idx + 1) + '">#' + (idx + 1) + '</span>' +
            (idx === 0
              ? '<span class="gp-photo-cover-tag">Capa Principal</span>'
              : '<button type="button" class="gp-photo-btn-make-cover" title="Definir como Capa Principal">★ Capa</button>'
            ) +
            '<div class="gp-photo-order-controls">' +
              (idx > 0 ? '<button type="button" class="gp-photo-order-btn gp-photo-btn-prev" title="Mover para esquerda / antes" aria-label="Mover foto para trás">◀</button>' : '') +
              (idx < generalPhotos.length - 1 ? '<button type="button" class="gp-photo-order-btn gp-photo-btn-next" title="Mover para direita / depois" aria-label="Mover foto para frente">▶</button>' : '') +
            '</div>' +
            '<button type="button" class="gp-photo-remove" aria-label="Remover foto" title="Remover foto">✕</button>';

          thumb.querySelector('.gp-photo-remove').addEventListener('click', function (e) {
            e.stopPropagation();
            generalPhotos.splice(idx, 1);
            renderGeneralPhotos();
          });

          var makeCoverBtn = thumb.querySelector('.gp-photo-btn-make-cover');
          if (makeCoverBtn) {
            makeCoverBtn.addEventListener('click', function (e) {
              e.stopPropagation();
              var moved = generalPhotos.splice(idx, 1)[0];
              generalPhotos.unshift(moved);
              renderGeneralPhotos();
            });
          }

          var prevBtn = thumb.querySelector('.gp-photo-btn-prev');
          if (prevBtn) {
            prevBtn.addEventListener('click', function (e) {
              e.stopPropagation();
              var temp = generalPhotos[idx];
              generalPhotos[idx] = generalPhotos[idx - 1];
              generalPhotos[idx - 1] = temp;
              renderGeneralPhotos();
            });
          }

          var nextBtn = thumb.querySelector('.gp-photo-btn-next');
          if (nextBtn) {
            nextBtn.addEventListener('click', function (e) {
              e.stopPropagation();
              var temp = generalPhotos[idx];
              generalPhotos[idx] = generalPhotos[idx + 1];
              generalPhotos[idx + 1] = temp;
              renderGeneralPhotos();
            });
          }

          bindDragEvents(thumb, generalPhotos, idx, 'general_photos', renderGeneralPhotos);
          bindPointerEvents(thumb, generalPhotos, idx, 'general_photos', photosPreview, renderGeneralPhotos);

          photosPreview.appendChild(thumb);
        });
      }

      if (photosInput) {
        photosInput.addEventListener('change', function () {
          Array.from(photosInput.files || []).forEach(function (file) {
            var check = validatePhotoFile(file);
            if (!check.valid) return;
            generalPhotos.push(file);
          });
          renderGeneralPhotos();
        });
      }

      // 5. Gestão de Quartos e Acomodações
      function createRoomCard(index, initialData) {
        var data = initialData || {};
        var isNewRoom = !initialData || Object.keys(initialData).length === 0;
        var originalRoom = (global.FormFieldContract && typeof global.FormFieldContract.clone === 'function')
          ? global.FormFieldContract.clone(data)
          : JSON.parse(JSON.stringify(data));
        var group = document.createElement('div');
        group.className = 'gp-room-type-group gp-room-item has-no-children';
        group.dataset.roomIndex = String(index);

        var parentCard = document.createElement('div');
        parentCard.className = 'gp-room-parent-card';

        var childrenContainer = document.createElement('div');
        childrenContainer.className = 'gp-room-children-container gp-physical-units-list';

        var curCap = parseInt(data.commercial_capacity || data.capacity || 2, 10);
        var capOptionsHtml = '';
        for (var c = 1; c <= 6; c++) {
          capOptionsHtml += '<option value="' + c + '"' + (c === curCap ? ' selected' : '') + '>' + c + (c === 1 ? ' hóspede' : ' hóspedes') + '</option>';
        }
        if (curCap > 6) {
          capOptionsHtml += '<option value="' + curCap + '" selected>' + curCap + ' hóspedes</option>';
        }

        var selectOptionsHtml = '';
        for (var o = 1; o <= 50; o++) {
          selectOptionsHtml += '<option value="' + o + '">' + o + '</option>';
        }

        parentCard.innerHTML =
          '<div class="gp-room-item-head">' +
            '<strong class="gp-room-heading">' + (data.name || 'Nova acomodação') + '</strong>' +
            '<div class="gp-room-actions-head">' +
              '<button type="button" class="gp-btn gp-btn-ghost gp-btn-remove-room" style="color:#FCA5A5;">Remover tipo</button>' +
            '</div>' +
          '</div>' +
          '<div class="gp-form-grid-name-cap">' +
            '<div class="gp-field">' +
              '<label class="gp-label">Nome do quarto *</label>' +
              '<input class="gp-input gp-room-name-input" type="text" name="roomName[]" value="' + (data.name || '') + '" placeholder="Ex.: Suíte Frente Mar, Quarto Standard" required>' +
            '</div>' +
            '<div class="gp-field">' +
              '<label class="gp-label">' +
                '<span>Capacidade *</span>' +
                '<span class="gp-tooltip-trigger" tabindex="0" data-tooltip="Quantas pessoas cabem confortavelmente em 1 quarto deste tipo?"><svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10"></circle><line x1="12" y1="16" x2="12" y2="12"></line><line x1="12" y1="8" x2="12.01" y2="8"></line></svg></span>' +
              '</label>' +
              '<select class="gp-input gp-room-capacity-select gp-room-capacity-input" name="roomCapacity[]" required>' +
                capOptionsHtml +
              '</select>' +
            '</div>' +
          '</div>' +
          '<div class="gp-field" style="margin-top:0.65rem;">' +
            '<label class="gp-label">Banheiro</label>' +
            '<select class="gp-input gp-room-bath-select" name="roomBath[]">' +
              '<option value="privativo"' + ((data.bathroom_type === 'private' || data.bathroom_type === 'privativo' || !data.bathroom_type) ? ' selected' : '') + '>Privativo</option>' +
              '<option value="compartilhado"' + ((data.bathroom_type === 'shared' || data.bathroom_type === 'compartilhado') ? ' selected' : '') + '>Compartilhado</option>' +
            '</select>' +
          '</div>' +
          '<div class="gp-field gp-beds-builder" style="margin-top:0.65rem;">' +
            '<div class="gp-beds-section-head" style="display:flex;justify-content:flex-start;margin-bottom:0.4rem;">' +
              '<button type="button" class="gp-btn gp-btn-ghost gp-btn-add-bed" style="padding:0.25rem 0.65rem;font-size:0.82rem;color:var(--cyan-primary);border:1px solid rgba(56,189,248,0.3);border-radius:4px;">+ Adicionar cama</button>' +
            '</div>' +
            '<div class="gp-beds-list"></div>' +
          '</div>' +
          '<div class="gp-field" style="margin-top:0.65rem;">' +
            '<label class="gp-label">Comodidades do Quarto</label>' +
            '<div class="gp-amenities-grid">' +
              '<label class="gp-amenity-checkbox"><input type="checkbox" name="roomAmenity_ac_' + index + '" value="Ar-condicionado"> Ar-condicionado</label>' +
              '<label class="gp-amenity-checkbox"><input type="checkbox" name="roomAmenity_frigobar_' + index + '" value="Frigobar"> Frigobar</label>' +
              '<label class="gp-amenity-checkbox"><input type="checkbox" name="roomAmenity_wifi_' + index + '" value="Wi-Fi"> Wi-Fi</label>' +
              '<label class="gp-amenity-checkbox"><input type="checkbox" name="roomAmenity_varanda_' + index + '" value="Varanda com rede"> Varanda com rede</label>' +
              '<label class="gp-amenity-checkbox"><input type="checkbox" name="roomAmenity_vista_' + index + '" value="Vista para o mar"> Vista para o mar</label>' +
              '<label class="gp-amenity-checkbox"><input type="checkbox" name="roomAmenity_ventilador_' + index + '" value="Ventilador de teto"> Ventilador</label>' +
              '<label class="gp-amenity-checkbox"><input type="checkbox" name="roomAmenity_tv_' + index + '" value="TV / Smart TV"> TV</label>' +
              '<label class="gp-amenity-checkbox"><input type="checkbox" name="roomAmenity_roupa_' + index + '" value="Roupa de cama e banho"> Roupa de cama/banho</label>' +
            '</div>' +
            '<input class="gp-input gp-room-extra-amenities" type="text" name="roomAmenities[]" value="' + (data.extra_amenities || data.other_amenities || '') + '" placeholder="Outras comodidades (ex.: cafeteira, secador de cabelo...)" style="margin-top:0.5rem;">' +
          '</div>' +
          '<div class="gp-room-photos-box">' +
            '<div class="gp-room-photos-head" style="display:flex;flex-direction:column;align-items:flex-start;gap:0.25rem;width:100%;margin-bottom:0.35rem;">' +
              '<label class="gp-label" style="margin:0;font-size:0.86rem;font-weight:700;">Fotos do quarto.</label>' +
            '</div>' +
            '<input class="gp-input gp-room-photos-input" type="file" accept="image/jpeg,image/png,image/webp" multiple>' +
            '<div class="gp-room-photos-grid" style="display:flex;flex-wrap:wrap;gap:0.5rem;margin-top:0.5rem;"></div>' +
          '</div>' +
          '<div class="gp-room-units-section" style="margin-top:0.65rem; padding-top:0.65rem; border-top:1px dashed rgba(255,255,255,0.15);">' +
            '<div class="gp-field gp-room-units-control-box">' +
              '<label class="gp-label gp-room-units-question-label" style="font-weight:700; color:var(--text-primary); display:block; width:100%;">' +
                'Quantas unidades iguais existem? ' +
                '<span class="gp-tooltip-trigger" tabindex="0" data-tooltip="O Quarto 1 é esta acomodação principal. Adicione unidades caso possua quartos idênticos."><svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10"></circle><line x1="12" y1="16" x2="12" y2="12"></line><line x1="12" y1="8" x2="12.01" y2="8"></line></svg></span>' +
              '</label>' +
              '<div class="gp-room-units-actions-bar" style="display:flex;align-items:center;gap:0.5rem;margin-top:0.4rem;">' +
                '<select class="gp-input gp-room-units-select" style="max-width:85px;">' +
                  selectOptionsHtml +
                '</select>' +
                '<button type="button" class="gp-btn gp-btn-primary gp-btn-add-units">+ Acrescentar 1 unidade</button>' +
              '</div>' +
              '<div class="gp-units-status-row" style="margin-top:0.4rem;font-size:0.84rem;color:var(--text-secondary);">' +
                '<span>Unidades deste tipo: <strong class="gp-units-total-val" style="color:var(--cyan-primary);">1</strong> (<span class="gp-parent-tag">Quarto 1</span> + <span class="gp-children-count-val">0</span> unidades adicionais)</span>' +
              '</div>' +
              '<input type="hidden" class="gp-room-units-input" name="roomUnits[]" value="1">' +
            '</div>' +
          '</div>';

        // Quartos filhos (unidades físicas), preservando IDs canônicos e aliases.
        var children = [];
        var originalPhysicalUnits = Array.isArray(data.physical_units) ? data.physical_units.slice() : [];
        if (originalPhysicalUnits.length > 1) {
          for (var pu = 1; pu < originalPhysicalUnits.length; pu++) {
            var rawChild = originalPhysicalUnits[pu] || {};
            children.push(Object.assign({}, rawChild, {
              unit_id: rawChild.unit_id || rawChild.canonical_unit_id || rawChild.id || ('unit_' + Date.now() + '_c' + (pu + 1)),
              canonical_unit_id: rawChild.canonical_unit_id || rawChild.id || rawChild.unit_id || null,
              unit_index: rawChild.unit_index || rawChild.sort_order || pu + 1,
              unit_code: rawChild.unit_code || rawChild.code || String(pu + 1),
              code: rawChild.code || rawChild.unit_code || String(pu + 1),
              name: rawChild.name || rawChild.unit_label || rawChild.label || ((data.name || 'Acomodação') + ' - Quarto ' + (pu + 1)),
              unit_label: rawChild.unit_label || rawChild.label || rawChild.name || '',
              label: rawChild.label || rawChild.unit_label || rawChild.name || '',
              is_parent: false,
              status: rawChild.unit_status || rawChild.status || 'active',
              unit_status: rawChild.unit_status || rawChild.status || 'active',
              photos: Array.isArray(rawChild.photos) ? rawChild.photos.slice() : []
            }));
          }
        } else {
          var initialUnitsCount = parseInt(data.units_count || data.units || 1, 10);
          for (var cu = 2; cu <= initialUnitsCount; cu++) {
            children.push({
              unit_id: 'unit_' + Date.now() + '_' + Math.random().toString(36).substring(2, 7) + '_' + cu,
              unit_index: cu,
              unit_code: String(cu),
              name: (data.name || 'Acomodação') + ' - Quarto ' + cu,
              is_parent: false,
              status: 'available',
              photos: []
            });
          }
        }

        var unitsSelect = parentCard.querySelector('.gp-room-units-select');
        var addUnitsBtn = parentCard.querySelector('.gp-btn-add-units');
        var hiddenUnitsInput = parentCard.querySelector('.gp-room-units-input');
        var totalValEl = parentCard.querySelector('.gp-units-total-val');
        var childrenValEl = parentCard.querySelector('.gp-children-count-val');

        function renderChildrenUI() {
          var total = 1 + children.length;
          if (hiddenUnitsInput) hiddenUnitsInput.value = String(total);
          if (totalValEl) totalValEl.textContent = String(total);
          if (childrenValEl) childrenValEl.textContent = String(children.length);

          if (children.length === 0) {
            group.classList.remove('has-children');
            group.classList.add('has-no-children');
            childrenContainer.style.display = 'none';
            childrenContainer.innerHTML = '';
          } else {
            group.classList.remove('has-no-children');
            group.classList.add('has-children');
            childrenContainer.style.display = '';
            childrenContainer.innerHTML = '';

            children.forEach(function (child, cIdx) {
              var unitNum = cIdx + 2;
              var childCard = document.createElement('div');
              childCard.className = 'gp-unit-card gp-room-child-card';
              childCard.dataset.unitId = child.unit_id;

              childCard.innerHTML =
                '<div class="gp-unit-card-head">' +
                  '<div class="gp-unit-card-title">' +
                    '<span class="gp-unit-icon">🚪</span>' +
                    '<strong>Quarto ' + unitNum + ' — Fotos</strong>' +
                  '</div>' +
                  '<div class="gp-unit-card-actions">' +
                    '<span class="gp-unit-badge-status">' + (child.status === 'reserved' ? 'Reservado' : 'Disponível') + '</span>' +
                    '<button type="button" class="gp-btn-delete-unit" title="Excluir Quarto ' + unitNum + '" aria-label="Excluir Quarto ' + unitNum + '">' +
                      '<span class="gp-btn-delete-icon" aria-hidden="true">🗑️</span> Excluir' +
                    '</button>' +
                  '</div>' +
                '</div>' +
                '<div class="gp-unit-card-body">' +
                  '<p class="gp-child-card-desc">Fotos individuais desta unidade adicional:</p>' +
                  '<input class="gp-input gp-unit-photos-input" type="file" accept="image/jpeg,image/png,image/webp" multiple title="Selecione fotos reais deste quarto">' +
                  '<div class="gp-unit-photos-grid" style="display:flex;flex-wrap:wrap;gap:0.5rem;margin-top:0.5rem;"></div>' +
                '</div>';

              var deleteUnitBtn = childCard.querySelector('.gp-btn-delete-unit');
              if (deleteUnitBtn) {
                deleteUnitBtn.addEventListener('click', async function () {
                  if (child.status === 'reserved' || child.has_reservations || (child.reserved_count && child.reserved_count > 0)) {
                    if (typeof window.showToast === 'function') window.showToast('Unidade com reserva não pode ser excluída.', 'error');
                    return;
                  }
                  var confirmed = window.AdminNav && typeof window.AdminNav.confirmAction === 'function'
                    ? await window.AdminNav.confirmAction({
                        title: 'Excluir unidade?',
                        description: 'Só esta unidade sai ao salvar. Unidade com reserva ou histórico é recusada pelo servidor.',
                        confirmLabel: 'Sim, excluir'
                      })
                    : false;
                  if (!confirmed) return;
                  children.splice(cIdx, 1);
                  var baseName = (parentCard.querySelector('.gp-room-name-input') || {}).value || 'Acomodação';
                  children.forEach(function (ch, newI) {
                    var newNum = newI + 2;
                    ch.unit_index = newNum;
                    ch.unit_code = String(newNum);
                    ch.name = baseName + ' - Quarto ' + newNum;
                  });
                  renderChildrenUI();
                  updateSummaryPanel();
                });
              }

              var unitPhotosGrid = childCard.querySelector('.gp-unit-photos-grid');
              var unitPhotosInput = childCard.querySelector('.gp-unit-photos-input');

              if (!Array.isArray(child.photos)) {
                child.photos = [];
              }

              function renderChildPhotos() {
                if (!unitPhotosGrid) return;
                unitPhotosGrid.innerHTML = '';
                child.photos.forEach(function (pItem, pIdx) {
                  var thumb = document.createElement('div');
                  thumb.className = 'gp-unit-photo-thumb';
                  thumb.setAttribute('draggable', 'true');
                  thumb.dataset.index = String(pIdx);
                  thumb.dataset.category = 'unit_photos_' + child.unit_id;
                  var src = resolvePhotoUrl(client, pItem);
                  thumb.innerHTML =
                    '<img src="' + src + '" alt="Foto do Quarto ' + unitNum + '" draggable="false">' +
                    '<span class="gp-photo-order-badge" title="Posição ' + (pIdx + 1) + '">#' + (pIdx + 1) + '</span>' +
                    '<div class="gp-photo-order-controls">' +
                      (pIdx > 0 ? '<button type="button" class="gp-photo-order-btn gp-photo-btn-prev" title="Mover para esquerda / antes" aria-label="Mover foto para trás">◀</button>' : '') +
                      (pIdx < child.photos.length - 1 ? '<button type="button" class="gp-photo-order-btn gp-photo-btn-next" title="Mover para direita / depois" aria-label="Mover foto para frente">▶</button>' : '') +
                    '</div>' +
                    '<button type="button" class="gp-unit-photo-remove" title="Remover foto" aria-label="Remover foto">✕</button>';

                  thumb.querySelector('.gp-unit-photo-remove').addEventListener('click', function (e) {
                    e.stopPropagation();
                    child.photos.splice(pIdx, 1);
                    renderChildPhotos();
                  });

                  var prevBtn = thumb.querySelector('.gp-photo-btn-prev');
                  if (prevBtn) {
                    prevBtn.addEventListener('click', function (e) {
                      e.stopPropagation();
                      var temp = child.photos[pIdx];
                      child.photos[pIdx] = child.photos[pIdx - 1];
                      child.photos[pIdx - 1] = temp;
                      renderChildPhotos();
                    });
                  }

                  var nextBtn = thumb.querySelector('.gp-photo-btn-next');
                  if (nextBtn) {
                    nextBtn.addEventListener('click', function (e) {
                      e.stopPropagation();
                      var temp = child.photos[pIdx];
                      child.photos[pIdx] = child.photos[pIdx + 1];
                      child.photos[pIdx + 1] = temp;
                      renderChildPhotos();
                    });
                  }

                  bindDragEvents(thumb, child.photos, pIdx, 'unit_photos_' + child.unit_id, renderChildPhotos);
                  bindPointerEvents(thumb, child.photos, pIdx, 'unit_photos_' + child.unit_id, unitPhotosGrid, renderChildPhotos);

                  unitPhotosGrid.appendChild(thumb);
                });
              }
              renderChildPhotos();

              if (unitPhotosInput) {
                unitPhotosInput.addEventListener('change', function () {
                  Array.from(unitPhotosInput.files || []).forEach(function (file) {
                    var check = validatePhotoFile(file);
                    if (check.valid) {
                      child.photos.push(file);
                    }
                  });
                  renderChildPhotos();
                });
              }

              childrenContainer.appendChild(childCard);
            });
          }
        }
        renderChildrenUI();

        if (unitsSelect && addUnitsBtn) {
          unitsSelect.addEventListener('change', function () {
            var qty = unitsSelect.value;
            addUnitsBtn.textContent = '+ Acrescentar ' + qty + (qty === '1' ? ' unidade' : ' unidades');
          });

          addUnitsBtn.addEventListener('click', function () {
            var addCount = parseInt(unitsSelect.value, 10) || 1;
            var baseName = (parentCard.querySelector('.gp-room-name-input') || {}).value || 'Acomodação';
            for (var i = 1; i <= addCount; i++) {
              var newNum = children.length + 2;
              var newId = 'unit_' + Date.now() + '_' + Math.random().toString(36).substring(2, 7) + '_' + newNum;
              children.push({
                unit_id: newId,
                unit_index: newNum,
                unit_code: String(newNum),
                name: baseName + ' - Quarto ' + newNum,
                is_parent: false,
                status: 'available',
                photos: []
              });
            }
            renderChildrenUI();
            updateSummaryPanel();
          });
        }

        // Fotos do Quarto Pai
        var roomPhotos = Array.isArray(data.photos) ? data.photos.slice() : [];
        var roomPhotosInput = parentCard.querySelector('.gp-room-photos-input');
        var roomPhotosGrid = parentCard.querySelector('.gp-room-photos-grid');

        function renderRoomPhotos() {
          if (!roomPhotosGrid) return;
          roomPhotosGrid.innerHTML = '';
          roomPhotos.forEach(function (photoItem, pIdx) {
            var thumb = document.createElement('div');
            thumb.className = 'gp-room-photo-thumb';
            thumb.setAttribute('draggable', 'true');
            thumb.dataset.index = String(pIdx);
            thumb.dataset.category = 'room_photos_' + index;
            var src = resolvePhotoUrl(client, photoItem);
            thumb.innerHTML =
              '<img src="' + src + '" alt="Foto do quarto" draggable="false">' +
              '<span class="gp-photo-order-badge" title="Posição ' + (pIdx + 1) + '">#' + (pIdx + 1) + '</span>' +
              '<div class="gp-photo-order-controls">' +
                (pIdx > 0 ? '<button type="button" class="gp-photo-order-btn gp-photo-btn-prev" title="Mover para esquerda / antes" aria-label="Mover foto para trás">◀</button>' : '') +
                (pIdx < roomPhotos.length - 1 ? '<button type="button" class="gp-photo-order-btn gp-photo-btn-next" title="Mover para direita / depois" aria-label="Mover foto para frente">▶</button>' : '') +
              '</div>' +
              '<button type="button" class="gp-room-photo-remove" title="Remover foto" aria-label="Remover foto">✕</button>';

            thumb.querySelector('.gp-room-photo-remove').addEventListener('click', function (e) {
              e.stopPropagation();
              roomPhotos.splice(pIdx, 1);
              renderRoomPhotos();
            });

            var prevBtn = thumb.querySelector('.gp-photo-btn-prev');
            if (prevBtn) {
              prevBtn.addEventListener('click', function (e) {
                e.stopPropagation();
                var temp = roomPhotos[pIdx];
                roomPhotos[pIdx] = roomPhotos[pIdx - 1];
                roomPhotos[pIdx - 1] = temp;
                renderRoomPhotos();
              });
            }

            var nextBtn = thumb.querySelector('.gp-photo-btn-next');
            if (nextBtn) {
              nextBtn.addEventListener('click', function (e) {
                e.stopPropagation();
                var temp = roomPhotos[pIdx];
                roomPhotos[pIdx] = roomPhotos[pIdx + 1];
                roomPhotos[pIdx + 1] = temp;
                renderRoomPhotos();
              });
            }

            bindDragEvents(thumb, roomPhotos, pIdx, 'room_photos_' + index, renderRoomPhotos);
            bindPointerEvents(thumb, roomPhotos, pIdx, 'room_photos_' + index, roomPhotosGrid, renderRoomPhotos);

            roomPhotosGrid.appendChild(thumb);
          });
        }
        renderRoomPhotos();

        if (roomPhotosInput) {
          roomPhotosInput.addEventListener('change', function () {
            Array.from(roomPhotosInput.files || []).forEach(function (file) {
              var check = validatePhotoFile(file);
              if (!check.valid) return;
              roomPhotos.push(file);
            });
            renderRoomPhotos();
          });
        }

        // Checkboxes de comodidades: nunca inventar comodidades já salvas.
        var amenitiesArr = Array.isArray(data.amenities) ? data.amenities : [];

        parentCard.querySelectorAll('.gp-amenities-grid input[type="checkbox"]').forEach(function (chk) {
          if (amenitiesArr.indexOf(chk.value) !== -1) {
            chk.checked = true;
          }
        });

        // Camas
        var bedsList = parentCard.querySelector('.gp-beds-list');
        var addBedBtn = parentCard.querySelector('.gp-btn-add-bed');

        function addBedRow(bedData) {
          var b = bedData || {};
          var row = document.createElement('div');
          row.className = 'gp-bed-row';
          row.style.cssText = 'display:flex;align-items:center;gap:0.5rem;margin-top:0.4rem;';
          var selType = b.bed_type || b.bed_code || b.type || b.code || 'casal';
          // Legado queen/king (opções retiradas): mostra como casal (2 pessoas).
          if (selType === 'queen' || selType === 'king') selType = 'casal';
          // Legado outros (opção retirada): mapeia pela capacidade salva
          // do quarto (2+ -> casal, 1 -> solteiro), sem inventar quantidade.
          if (selType === 'outros') {
            var savedCap = parseInt(data.commercial_capacity || data.capacity || 0, 10) || 0;
            selType = savedCap >= 2 ? 'casal' : 'solteiro';
          }

          row.innerHTML =
            '<select class="gp-input gp-bed-type-select" style="flex:1;">' +
              '<option value="casal"' + (selType === 'casal' ? ' selected' : '') + '>Cama de Casal (2 pessoas)</option>' +
              '<option value="solteiro"' + (selType === 'solteiro' ? ' selected' : '') + '>Cama de Solteiro (1 pessoa)</option>' +
              '<option value="beliche"' + (selType === 'beliche' ? ' selected' : '') + '>Beliche (2 pessoas)</option>' +
              '<option value="sofa_cama"' + (selType === 'sofa_cama' ? ' selected' : '') + '>Sofá-cama (1 pessoa)</option>' +
              '<option value="colchao_adicional"' + (selType === 'colchao_adicional' ? ' selected' : '') + '>Colchão adicional (1 pessoa)</option>' +
            '</select>' +
            '<button type="button" class="gp-btn gp-btn-ghost gp-btn-remove-bed" style="color:#FCA5A5;padding:0.25rem 0.5rem;">✕</button>';

          row.querySelector('.gp-btn-remove-bed').addEventListener('click', function () {
            if (bedsList.querySelectorAll('.gp-bed-row').length > 1) {
              row.parentNode.removeChild(row);
              markExistingErrorsOnOpen();
            }
          });
          bedsList.appendChild(row);
          initAllCustomSelects(row);
        }

        // Cada registro salvo é UMA linha/cama, mesmo com quantity > 1
        // antigo: não inventar linhas — se não fechar com a capacidade,
        // o erro abre em vermelho (ex.: 1 casal, capacidade 6).
        var initialBeds = Array.isArray(data.beds_configuration) && data.beds_configuration.length > 0
          ? data.beds_configuration
          : (Array.isArray(data.beds) ? data.beds : []);
        if (initialBeds.length > 0) {
          initialBeds.forEach(addBedRow);
        } else if (isNewRoom) {
          addBedRow({ bed_type: 'casal' });
        }

        if (addBedBtn) {
          addBedBtn.addEventListener('click', function () {
            addBedRow({ bed_type: 'solteiro' });
            markExistingErrorsOnOpen();
          });
        }

        // Remover tipo de quarto
        var removeTypeBtn = parentCard.querySelector('.gp-btn-remove-room');
        if (removeTypeBtn) {
          removeTypeBtn.addEventListener('click', function () {
            if (form.querySelectorAll('.gp-room-type-group').length > 1) {
              group.parentNode.removeChild(group);
              updateSummaryPanel();
            }
          });
        }

        // Métodos de extração no próprio elemento
        group._getRoomData = function () {
          var rName = (parentCard.querySelector('.gp-room-name-input') || {}).value || '';
          var rUnits = parseInt((hiddenUnitsInput || {}).value || '1', 10);
          var rCap = parseInt((parentCard.querySelector('.gp-room-capacity-select') || {}).value || '2', 10);
          var rBath = (parentCard.querySelector('.gp-room-bath-select') || {}).value || 'privativo';
          var rExtraAmen = (parentCard.querySelector('.gp-room-extra-amenities') || {}).value || '';

          var bedConfigs = [];
          bedsList.querySelectorAll('.gp-bed-row').forEach(function (bRow) {
            var bType = (bRow.querySelector('.gp-bed-type-select') || {}).value || 'casal';
            bedConfigs.push({ bed_type: bType, quantity: 1 });
          });

          var checkedAmenities = [];
          parentCard.querySelectorAll('.gp-amenities-grid input[type="checkbox"]:checked').forEach(function (chk) {
            checkedAmenities.push(chk.value);
          });
          if (rExtraAmen) checkedAmenities.push(rExtraAmen);

          var originalParent = originalPhysicalUnits.length > 0 ? (originalPhysicalUnits[0] || {}) : {};
          var originalParentName = originalParent.name || originalParent.unit_label || originalParent.label || '';
          var physicalUnits = [];
          physicalUnits.push(Object.assign({}, originalParent, {
            unit_id: originalParent.unit_id || originalParent.id || originalParent.canonical_unit_id || ('unit_' + index + '_p1'),
            id: originalParent.id || originalParent.canonical_unit_id || originalParent.unit_id || null,
            canonical_unit_id: originalParent.canonical_unit_id || originalParent.id || originalParent.unit_id || null,
            unit_index: 1,
            unit_code: originalParent.unit_code || originalParent.code || '1',
            code: originalParent.code || originalParent.unit_code || '1',
            name: originalParentName || ((rName || 'Acomodação') + ' - Quarto 1 (Principal)'),
            unit_label: originalParent.unit_label || originalParent.label || originalParentName || '',
            label: originalParent.label || originalParent.unit_label || originalParentName || '',
            is_parent: true,
            status: originalParent.unit_status || originalParent.status || 'active',
            unit_status: originalParent.unit_status || originalParent.status || 'active',
            photos: roomPhotos
          }));

          children.forEach(function (ch) {
            physicalUnits.push(ch);
          });

          return Object.assign({}, originalRoom, {
            name: rName || 'Acomodação',
            units_count: rUnits,
            commercial_capacity: rCap,
            bathroom_type: rBath,
            amenities: checkedAmenities,
            other_amenities: rExtraAmen,
            extra_amenities: rExtraAmen,
            beds_configuration: bedConfigs,
            beds: bedConfigs,
            photos: roomPhotos,
            physical_units: physicalUnits
          });
        };

        group.appendChild(parentCard);
        group.appendChild(childrenContainer);
        return group;
      }

      // Adicionar nova acomodação
      function addNewRoomType() {
        if (!roomsList) return;
        roomCounter += 1;
        var newCard = createRoomCard(roomCounter, {});
        roomsList.appendChild(newCard);
        initAllCustomSelects(newCard);
        updateSummaryPanel();
        var nameInp = newCard.querySelector('.gp-room-name-input');
        if (nameInp) nameInp.focus();
      }

      var addRoomBtn = form.querySelector('#btn-add-room');
      var addRoomBtnBottom = form.querySelector('#btn-add-room-bottom');
      if (addRoomBtn) addRoomBtn.addEventListener('click', addNewRoomType);
      if (addRoomBtnBottom) addRoomBtnBottom.addEventListener('click', addNewRoomType);

      // 6. Atualização do Resumo Geral da Pousada
      function updateSummaryPanel() {
        var summaryTypes = form.querySelector('#summary-room-types');
        var summaryUnits = form.querySelector('#summary-total-units');
        var summaryCap = form.querySelector('#summary-total-capacity');
        var summarySys = form.querySelector('#summary-system-selected');
        var summaryCollective = form.querySelector('#summary-collective-rate');
        var summaryPrivTable = form.querySelector('#summary-private-rates');

        var groups = form.querySelectorAll('.gp-room-type-group');
        var totalTypes = groups.length;
        var totalUnits = 0;
        var totalCap = 0;

        groups.forEach(function (grp) {
          if (typeof grp._getRoomData === 'function') {
            var rd = grp._getRoomData();
            totalUnits += rd.units_count;
            totalCap += (rd.units_count * rd.commercial_capacity);
          }
        });

        if (summaryTypes) summaryTypes.textContent = totalTypes + (totalTypes === 1 ? ' tipo' : ' tipos');
        if (summaryUnits) summaryUnits.textContent = totalUnits + (totalUnits === 1 ? ' unidade' : ' unidades');
        if (summaryCap) summaryCap.textContent = totalCap + (totalCap === 1 ? ' hóspede' : ' hóspedes');

        var sys = (systemInput || {}).value || '';
        if (summarySys) {
          summarySys.textContent = !sys ? 'Sem valor cadastrado' : (sys === 'hibrido' ? 'Híbrido' : (sys === 'privativo' ? 'Somente Privativo' : (sys === 'coletivo' ? 'Somente Coletivo' : sys)));
        }

        var colPrice = parseFloat((form.querySelector('#est-price-collective') || {}).value || '');
        if (summaryCollective) {
          summaryCollective.textContent = !isNaN(colPrice) && (form.querySelector('#est-price-collective') || {}).value !== '' ? 'R$ ' + colPrice.toFixed(2) : 'Sem valor cadastrado';
        }

        if (summaryPrivTable) {
          summaryPrivTable.innerHTML = '';
          for (var t = 1; t <= 6; t++) {
            var privVal = parseFloat((form.querySelector('#est-price-priv-' + t) || {}).value || '0');
            var badge = document.createElement('span');
            badge.className = 'gp-priv-rate-badge';
            badge.style.cssText = 'display:inline-block;margin:0.2rem;padding:0.25rem 0.5rem;background:rgba(255,255,255,0.08);border-radius:4px;font-size:0.8rem;';
            badge.textContent = t + ' hósp: ' + (!isNaN(privVal) && (form.querySelector('#est-price-priv-' + t) || {}).value !== '' ? 'R$ ' + privVal.toFixed(2) : 'Sem valor');
            summaryPrivTable.appendChild(badge);
          }
        }
      }

      // 7. População de Dados (caso registrationData seja fornecido)
      function populateData(data) {
        if (!data) return;
        var contract = global.FormFieldContract || null;
        var clone = contract && contract.clone ? contract.clone : function (v) { return v == null ? v : JSON.parse(JSON.stringify(v)); };
        var setVal = function (id, v) {
          var el = form.querySelector('#' + id);
          if (!el) return;
          el.value = v == null ? '' : String(v);
          if (typeof el._syncCustomSelect === 'function') el._syncCustomSelect();
        };

        originalRegistration = clone(data);
        options.registrationData = originalRegistration;
        var op = data.operational_details || {};
        if (typeof op === 'string') {
          try { op = JSON.parse(op); } catch (e) { op = {}; }
        }
        originalOperationalDetails = clone(op && typeof op === 'object' && !Array.isArray(op) ? op : {});
        var opRooms = Array.isArray(originalOperationalDetails.rooms) ? originalOperationalDetails.rooms : [];

        updateCategoryView(data.establishment_type || data.type || 'pousada');
        if (contract && typeof contract.applyToForm === 'function') contract.applyToForm(form, data);

        setVal('est-record-id', data.id || data.registration_id || '');
        setVal('est-name', data.display_name || data.name || '');
        var cepSelect = form.querySelector('#est-cep-select');
        if (cepSelect) {
          var cepEl = form.querySelector('#est-address-cep');
          var currentCep = cepEl ? cepEl.value : '';
          var foundCep = false;
          Array.from(cepSelect.options).forEach(function (opt) {
            opt.selected = opt.value === currentCep;
            if (opt.selected) foundCep = true;
          });
          if (!foundCep) cepSelect.value = currentCep ? 'custom' : '';
          if (typeof cepSelect._syncCustomSelect === 'function') cepSelect._syncCustomSelect();
        }

        updateScheduleBadge();
        applyHospitalitySystem(originalOperationalDetails.hospitality_system || '');

        var loadedPhotos = contract && typeof contract.normalizePhotoList === 'function'
          ? contract.normalizePhotoList(data.photos)
          : (Array.isArray(data.photos) ? data.photos.slice() : []);
        generalPhotos = loadedPhotos;
        renderGeneralPhotos();

        var ownedRooms = Array.isArray(data.rooms) ? data.rooms : [];
        var savedRooms = opRooms.length > 0 ? opRooms : [];
        var roomUnits = Array.isArray(data.room_units) ? data.room_units : [];
        var loadedRooms = ownedRooms.length > 0 ? ownedRooms : savedRooms;
        if (global.GPRoomInventory && typeof global.GPRoomInventory.mergeRooms === 'function' && (ownedRooms.length > 0 || savedRooms.length > 0 || roomUnits.length > 0)) {
          try { loadedRooms = global.GPRoomInventory.mergeRooms(ownedRooms, savedRooms, roomUnits); } catch (_) { loadedRooms = ownedRooms.length > 0 ? ownedRooms : savedRooms; }
        }
        originalRooms = clone(Array.isArray(loadedRooms) ? loadedRooms : []);

        if (roomsList) {
          roomsList.innerHTML = '';
          roomCounter = 0;
          if (originalRooms.length > 0) {
            originalRooms.forEach(function (rData) {
              roomCounter += 1;
              var populatedCard = createRoomCard(roomCounter, clone(rData));
              roomsList.appendChild(populatedCard);
              initAllCustomSelects(populatedCard);
            });
          } else {
            roomCounter += 1;
            var emptyCard = createRoomCard(roomCounter, {});
            roomsList.appendChild(emptyCard);
            initAllCustomSelects(emptyCard);
          }
        }

        var additionalEl = form.querySelector('#est-additional-data-content');
        if (additionalEl && contract && typeof contract.getAdditionalData === 'function') {
          additionalEl.textContent = JSON.stringify(contract.getAdditionalData(data).extraOperationalDetails || {}, null, 2);
        }
        updateSummaryPanel();
        markExistingErrorsOnOpen();
      }

      // Validação completa do cadastro (auditoria 23/12, bloco 1):
      // cadastro existente com erro já abre em vermelho com resumo
      // clicável, e salvar/aprovar (não-rascunho) é barrado com erro.
      // Rascunho nunca passa por aqui como trava.
      function validateEstablishmentForm() {
        // Limpa marcas da rodada anterior para o vermelho acompanhar a correção.
        form.querySelectorAll('.gp-room-error-banner, .gp-field-error-msg, .gp-form-error-summary').forEach(function (el) { el.remove(); });
        form.querySelectorAll('.gp-room-logic-invalid, .gp-room-invalid, .gp-beds-invalid, .gp-photo-box-invalid').forEach(function (el) {
          el.classList.remove('gp-room-logic-invalid', 'gp-room-invalid', 'gp-beds-invalid', 'gp-photo-box-invalid');
        });
        form.querySelectorAll('.gp-is-invalid').forEach(function (el) { el.classList.remove('gp-is-invalid'); el.removeAttribute('aria-invalid'); });
        var foundErrors = [];
        var BED_SLEEPS = { solteiro: 1, casal: 2, queen: 2, king: 2, beliche: 2, sofa_cama: 1, colchao_adicional: 1, outros: 1 };
        function fieldError(el, message) {
          if (!el) return;
          el.classList.add('gp-is-invalid');
          el.setAttribute('aria-invalid', 'true');
          var next = el.nextElementSibling;
          if (next && next.classList.contains('gp-field-error-msg')) next.remove();
          var err = document.createElement('div');
          err.className = 'gp-field-error-msg';
          err.setAttribute('role', 'alert');
          err.textContent = message;
          if (el.parentNode) el.parentNode.insertBefore(err, el.nextSibling);
        }

        function el(id) { return form.querySelector('#' + id); }
        function val(id) { var e = el(id); return e ? String(e.value || '').trim() : ''; }
        function req(id, label, message) {
          if (!val(id)) { fieldError(el(id), message || 'Campo obrigatório.'); foundErrors.push({ el: el(id), message: label + ': ' + (message || 'campo obrigatório.') }); return false; }
          return true;
        }
        function bad(id, label, message) { fieldError(el(id), message); foundErrors.push({ el: el(id), message: label + ': ' + message }); }
        function money(id) { var v = val(id); if (v === '') return null; if (v.indexOf(',') !== -1) v = v.replace(/\./g, '').replace(',', '.'); var n = parseFloat(v); return isNaN(n) ? NaN : n; }
        function validCnpj(raw) {
          var clean = String(raw || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
          if (!/^[A-Z0-9]{12}[0-9]{2}$/.test(clean) || /^(\d)\1{13}$/.test(clean)) return false;
          var w1 = [5,4,3,2,9,8,7,6,5,4,3,2], w2 = [6,5,4,3,2,9,8,7,6,5,4,3,2], sum = 0, i, r, dv;
          for (i = 0; i < 12; i++) sum += (clean.charCodeAt(i) - 48) * w1[i];
          r = sum % 11; dv = r < 2 ? 0 : 11 - r;
          if (parseInt(clean.charAt(12), 10) !== dv) return false;
          sum = 0;
          for (i = 0; i < 12; i++) sum += (clean.charCodeAt(i) - 48) * w2[i];
          sum += dv * w2[12]; r = sum % 11;
          return parseInt(clean.charAt(13), 10) === (r < 2 ? 0 : 11 - r);
        }
        function shiftCheck(dayLabel, openId, s1, e1, s2, e2) {
          var openEl = el(openId);
          if (openEl && !openEl.checked) return;
          var a = val(s1), b = val(e1), c = val(s2), d = val(e2);
          if (!a || !b) { bad(!a ? s1 : e1, dayLabel, 'Informe início e fim do turno.'); return; }
          if (b <= a) { bad(e1, dayLabel, 'Fim do turno deve ser depois do início.'); return; }
          if ((c && !d) || (!c && d)) { bad(!c ? s2 : e2, dayLabel, 'Informe início e fim do 2º turno.'); return; }
          if (c && d) {
            if (d <= c) bad(e2, dayLabel, 'Fim do 2º turno deve ser depois do início.');
            else if (c < b) bad(s2, dayLabel, 'Turnos sobrepostos: o 2º turno começa antes de o 1º terminar.');
          }
        }
        var estType = val('est-type') || val('est-type-select') || 'pousada';
        req('est-name', 'Nome do estabelecimento');
        if (req('est-cnpj', 'CNPJ / MEI') && !validCnpj(val('est-cnpj'))) bad('est-cnpj', 'CNPJ / MEI', 'CNPJ inválido. Confira as 14 posições.');
        req('est-description', 'Apresentação do estabelecimento');
        if (req('est-biz-phone', 'WhatsApp Comercial')) {
          var phoneDigits = val('est-biz-phone').replace(/\D/g, '');
          if (phoneDigits.length < 10 || phoneDigits.length > 11) bad('est-biz-phone', 'WhatsApp Comercial', 'Informe DDD + número válido.');
        }
        if (req('est-biz-email', 'E-mail Comercial') && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(val('est-biz-email'))) bad('est-biz-email', 'E-mail Comercial', 'Informe um endereço de e-mail válido.');
        if (estType === 'pousada') {
          req('est-address-street', 'Logradouro');
          req('est-address-neighborhood', 'Bairro / Localidade');
          req('est-address-city', 'Cidade');
          if (req('est-address-state', 'Estado (UF)') && !/^[A-Za-z]{2}$/.test(val('est-address-state'))) bad('est-address-state', 'Estado (UF)', 'Informe a UF com 2 letras.');
          if (el('est-address-cep') && val('est-address-cep').replace(/\D/g, '').length !== 8) bad('est-address-cep', 'CEP', 'Informe os 8 dígitos do CEP.');
          var ci = val('est-checkin'), co = val('est-checkout');
          if (!ci) bad('est-checkin', 'Check-in', 'Campo obrigatório.');
          if (!co) bad('est-checkout', 'Check-out', 'Campo obrigatório.');
          if (ci && co && ci >= co) bad('est-checkout', 'Check-out', 'Horário invertido: check-out deve ser depois do check-in.');
          var sys = val('est-hospitality-system');
          if (['coletivo', 'privativo', 'hibrido'].indexOf(sys) === -1) {
            var sysBox = form.querySelector('.gp-system-accordion') || el('est-hospitality-system');
            foundErrors.push({ el: sysBox, message: 'Forma de reservas: escolha coletivo, privativo ou híbrido.' });
          } else {
            if (sys !== 'privativo') {
              var col = money('est-price-collective');
              if (col == null || !(col > 0)) bad('est-price-collective', 'Tarifa Coletiva', 'Informe uma tarifa maior que zero.');
            }
            if (sys !== 'coletivo') {
              var anyPriv = false;
              for (var t = 1; t <= 6; t++) {
                var pv = money('est-price-priv-' + t);
                if (pv != null) {
                  if (!(pv > 0)) bad('est-price-priv-' + t, 'Preço privativo (' + t + ' pessoa' + (t > 1 ? 's' : '') + ')', 'Preço deve ser maior que zero.');
                  else anyPriv = true;
                }
              }
              if (!anyPriv) bad('est-price-priv-1', 'Preços privativos', 'Informe pelo menos um preço privativo maior que zero.');
            }
          }
          if (form.querySelectorAll('.gp-room-item').length === 0) {
            var roomsSec = form.querySelector('#section-pousada-rooms') || form.querySelector('#rooms-list');
            if (roomsSec) roomsSec.classList.add('gp-photo-box-invalid');
            foundErrors.push({ el: roomsSec, message: 'Pousada sem quartos: adicione pelo menos um tipo de quarto.' });
          }
        } else if (estType === 'restaurante') {
          req('rest-cuisine', 'Especialidade / Culinária');
          var rc = parseInt(val('rest-capacity'), 10);
          if (!(rc > 0)) bad('rest-capacity', 'Capacidade de lugares sentados', 'Informe uma capacidade maior que zero.');
          shiftCheck('Sexta-feira', 'rest-fri-open', 'rest-fri-start1', 'rest-fri-end1', 'rest-fri-start2', 'rest-fri-end2');
          shiftCheck('Sábado', 'rest-sat-open', 'rest-sat-start1', 'rest-sat-end1', 'rest-sat-start2', 'rest-sat-end2');
        } else if (estType === 'flexboat') {
          req('flex-vessel-type', 'Tipo de Embarcação');
          req('flex-vessel-name', 'Nome da Embarcação');
          var fc = parseInt(val('flex-capacity'), 10);
          if (!(fc > 0)) bad('flex-capacity', 'Capacidade de passageiros', 'Informe uma capacidade maior que zero.');
          req('flex-pier', 'Píer / Local de embarque');
          req('flex-routes', 'Rotas e Travessias Atendidas');
        } else if (estType === 'outros') {
          req('outros-service-type', 'Tipo de serviço oferecido');
        }
        var extInput = form.querySelector('#est-photos-input');
        if (generalPhotos.length < 3 || generalPhotos.length > 12) {
          fieldError(extInput, generalPhotos.length < 3
            ? 'Envie pelo menos 3 fotos externas do estabelecimento (fachada, entrada e área comum). Agora: ' + generalPhotos.length + '.'
            : 'Fotos externas: máximo 12. Agora: ' + generalPhotos.length + '. Remova o excesso.');
          var extSec = extInput ? extInput.closest('.gp-photos-section') : null;
          if (extSec) extSec.classList.add('gp-photo-box-invalid');
          foundErrors.push({ el: extSec || extInput, message: generalPhotos.length < 3
            ? 'Fotos externas faltando: envie pelo menos 3 (agora: ' + generalPhotos.length + ').'
            : 'Fotos externas acima do máximo de 12 (agora: ' + generalPhotos.length + ').' });
        }
        form.querySelectorAll('.gp-room-item').forEach(function (roomEl) {
          var capEl = roomEl.querySelector('.gp-room-capacity-select') || roomEl.querySelector('.gp-room-capacity-input');
          var roomNameCheck = roomEl.querySelector('.gp-room-name-input');
          if (roomNameCheck && !String(roomNameCheck.value || '').trim()) {
            fieldError(roomNameCheck, 'Informe o nome desta acomodação.');
            foundErrors.push({ el: roomNameCheck, message: 'Quarto sem nome: informe o nome da acomodação.' });
          }
          var unitsEl = roomEl.querySelector('.gp-room-units-input') || roomEl.querySelector('.gp-room-units-select');
          if (unitsEl && !(parseInt(unitsEl.value, 10) > 0)) {
            fieldError(unitsEl, 'Informe quantas unidades deste quarto existem (maior que zero).');
            foundErrors.push({ el: unitsEl, message: 'Quarto "' + ((roomNameCheck && roomNameCheck.value) || 'sem nome') + '": quantidade de unidades deve ser maior que zero.' });
          }
          var cap = parseInt((capEl || {}).value || '0', 10) || 0;
          var sleeps = 0, beds = 0;
          roomEl.querySelectorAll('.gp-bed-row').forEach(function (row) {
            var sel = row.querySelector('.gp-bed-type-select');
            if (sel && BED_SLEEPS[sel.value]) { sleeps += BED_SLEEPS[sel.value]; beds += 1; }
          });
          if (cap <= 0 || beds === 0 || sleeps !== cap) {
            roomEl.classList.add('gp-room-logic-invalid', 'gp-room-invalid');
            if (capEl) { capEl.classList.add('gp-is-invalid'); capEl.setAttribute('aria-invalid', 'true'); }
            var bedsBox = roomEl.querySelector('.gp-beds-builder');
            if (bedsBox) bedsBox.classList.add('gp-beds-invalid');
            roomEl.querySelectorAll('.gp-bed-type-select').forEach(function (sel) { sel.classList.add('gp-is-invalid'); sel.setAttribute('aria-invalid', 'true'); });
            var banner = roomEl.querySelector('.gp-room-error-banner');
            if (banner) banner.remove();
            banner = document.createElement('div');
            banner.className = 'gp-room-error-banner';
            banner.setAttribute('role', 'alert');
            banner.textContent = cap <= 0
              ? 'Informe a capacidade do quarto (maior que zero) e as camas.'
              : (beds === 0
                ? 'Adicione camas: a capacidade é ' + cap + ' e não há cama cadastrada.'
                : 'Não fecha: capacidade ' + cap + ', camas para ' + sleeps + '. Corrija para finalizar.');
            roomEl.insertBefore(banner, roomEl.firstChild);
            var roomNameEl = roomEl.querySelector('.gp-room-name-input');
            foundErrors.push({ el: roomEl, message: 'Quarto "' + ((roomNameEl && roomNameEl.value) || 'sem nome') + '": ' + banner.textContent });
          }
          var roomThumbs = roomEl.querySelectorAll('.gp-room-photo-thumb, .gp-unit-photo-thumb');
          if (roomThumbs.length > 8) {
            roomEl.classList.add('gp-room-invalid');
            var pBanner = document.createElement('div');
            pBanner.className = 'gp-room-error-banner';
            pBanner.setAttribute('role', 'alert');
            pBanner.textContent = 'Máximo de 8 fotos por quarto. Agora: ' + roomThumbs.length + '. Remova o excesso.';
            roomEl.insertBefore(pBanner, roomEl.firstChild);
            foundErrors.push({ el: roomEl, message: pBanner.textContent });
          }
        });
        if (foundErrors.length > 0) {
          var summary = document.createElement('div');
          summary.className = 'gp-form-error-summary';
          summary.setAttribute('role', 'alert');
          var title = document.createElement('div');
          title.textContent = 'Corrija para finalizar (' + foundErrors.length + (foundErrors.length === 1 ? ' erro' : ' erros') + '):';
          summary.appendChild(title);
          foundErrors.forEach(function (item) {
            var btn = document.createElement('button');
            btn.type = 'button';
            btn.textContent = '• ' + item.message;
            btn.addEventListener('click', function () {
              if (item.el) item.el.scrollIntoView({ behavior: 'smooth', block: 'center' });
            });
            summary.appendChild(btn);
          });
          form.insertBefore(summary, form.firstChild);
        }
        return foundErrors;
      }
      function markExistingErrorsOnOpen() { return validateEstablishmentForm(); }

      // Vermelho ao vivo: mexer em capacidade ou tipo de cama
      // revalida na hora (some quando fecha, aparece quando quebra).
      if (!form.dataset.gpLogicWatchBound) {
        form.dataset.gpLogicWatchBound = 'true';
        var revalidate = function (e) {
          if (e.target.closest && (e.target.closest('.gp-room-capacity-select, .gp-bed-type-select') || e.target.classList.contains('gp-is-invalid'))) {
            markExistingErrorsOnOpen();
          }
        };
        form.addEventListener('change', revalidate);
        form.addEventListener('input', revalidate);
      }

      if (options.registrationData) {
        populateData(options.registrationData);
        form.querySelectorAll("select").forEach(function (sel) { if (typeof sel._syncCustomSelect === "function") sel._syncCustomSelect(); });
        initAllCustomSelects(form);
        loadPartnerTermsStatus((options.registrationData && (options.registrationData.id || options.registrationData.registration_id)) || (form.querySelector('#est-record-id') || {}).value);
      } else if (roomsList && roomsList.children.length === 0) {
        roomCounter += 1;
        var emptyCard = createRoomCard(roomCounter, {});
            roomsList.appendChild(emptyCard);
            initAllCustomSelects(emptyCard);
        updateSummaryPanel();
      }

      // 8. Rotina de Salvamento com Upload Real para Supabase Storage
      async function saveFormAction(isDraft) {
        var statusAlert = form.querySelector('#est-form-status');
        var submitBtn = form.querySelector('#btn-submit-est');
        if (submitBtn) submitBtn.disabled = true;

        // Salvar/aprovar com erro é barrado antes de qualquer gravação;
        // rascunho salva sempre. O resumo clicável já está no topo.
        if (!isDraft) {
          var validationErrors = validateEstablishmentForm();
          if (validationErrors.length > 0) {
            if (statusAlert) {
              statusAlert.hidden = false;
              statusAlert.className = 'gp-alert gp-alert-danger gp-form-status';
              statusAlert.textContent = 'Não salvou: corrija os ' + validationErrors.length + ' campos destacados em vermelho (resumo no topo do formulário).';
            }
            var summaryEl = form.querySelector('.gp-form-error-summary');
            if (summaryEl) summaryEl.scrollIntoView({ behavior: 'smooth', block: 'start' });
            if (submitBtn) submitBtn.disabled = false;
            var verr = new Error('Cadastro com ' + validationErrors.length + ' erro(s) de validação: ' + validationErrors.map(function (e) { return e.message; }).join(' '));
            verr.code = 'VALIDATION_ERRORS';
            verr.validationErrors = validationErrors;
            throw verr;
          }
        }

        if (statusAlert) {
          statusAlert.hidden = false;
          statusAlert.className = 'gp-alert gp-alert-info gp-form-status';
          statusAlert.textContent = 'Processando upload de imagens e salvamento no Supabase...';
        }

        try {
          var contract = global.FormFieldContract || null;
          var clone = contract && contract.clone ? contract.clone : function (v) { return v == null ? v : JSON.parse(JSON.stringify(v)); };
          var numberOrNull = contract && contract.numberOrNull ? contract.numberOrNull : function (v) { if (v == null || v === '') return null; var n = Number(v); return isNaN(n) ? null : n; };
          var original = contract && contract.normalizedRegistration ? contract.normalizedRegistration(originalRegistration || options.registrationData || {}) : (originalRegistration || options.registrationData || {});
          var originalOp = clone(originalOperationalDetails && Object.keys(originalOperationalDetails).length > 0 ? originalOperationalDetails : (original.operational_details || {}));
          if (typeof originalOp === 'string') { try { originalOp = JSON.parse(originalOp); } catch (_) { originalOp = {}; } }

          var recordId = (form.querySelector('#est-record-id') || {}).value || original.id || original.registration_id || null;
          var estType = (form.querySelector('#est-type') || {}).value || original.establishment_type || original.type || 'pousada';
          var estName = ((form.querySelector('#est-name') || {}).value || '').trim();
          var desc = ((form.querySelector('#est-description') || {}).value || '').trim();
          var cnpj = ((form.querySelector('#est-cnpj') || {}).value || '').trim();
          var cadastur = ((form.querySelector('#est-cadastur') || {}).value || '').trim();
          var cadasturSt = ((form.querySelector('#est-cadastur-status') || {}).value || '');
          var responsibleName = ((form.querySelector('#est-owner-name') || {}).value || original.responsible_name || '').trim();
          var responsibleRole = (((form.querySelector('#est-responsible-role') || document.getElementById('est-responsible-role')) || {}).value || '').trim();
          var bizPhone = ((form.querySelector('#est-biz-phone') || {}).value || '').trim();
          var bizEmail = ((form.querySelector('#est-biz-email') || {}).value || '').trim();
          var instagram = ((form.querySelector('#est-social-instagram') || {}).value || '').trim();
          var website = ((form.querySelector('#est-social-website') || {}).value || '').trim();
          var facebook = ((form.querySelector('#est-social-facebook') || {}).value || '').trim();
          var tiktok = ((form.querySelector('#est-social-tiktok') || {}).value || '').trim();
          var mapsUrl = ((form.querySelector('#est-maps') || {}).value || '').trim();
          var street = ((form.querySelector('#est-address-street') || {}).value || '').trim();
          var neighborhood = ((form.querySelector('#est-address-neighborhood') || {}).value || '').trim();
          var city = ((form.querySelector('#est-address-city') || {}).value || '').trim();
          var state = ((form.querySelector('#est-address-state') || {}).value || '').trim();
          var cep = ((form.querySelector('#est-address-cep') || {}).value || '').trim();
          var checkinTime = ((form.querySelector('#est-checkin') || {}).value || '').trim();
          var checkoutTime = ((form.querySelector('#est-checkout') || {}).value || '').trim();

          // Campos desconhecidos e estruturas internas não são apagados.
          var opDetails = clone(originalOp && typeof originalOp === 'object' && !Array.isArray(originalOp) ? originalOp : {});
          var originalSocial = clone(opDetails.social_links || {});
          var originalLegal = clone(opDetails.legal || {});
          var originalEvent = clone(opDetails.event_schedule || {});
          opDetails.social_links = Object.assign({}, originalSocial, { instagram: instagram, facebook: facebook, tiktok: tiktok, website: website });
          opDetails.legal = Object.assign({}, originalLegal, { cnpj: cnpj, cadastur: cadastur, cnpj_clean: cnpj.replace(/[^0-9A-Za-z]/g, '').toUpperCase() });
          opDetails.cnpj = cnpj;
          opDetails.cnpj_clean = cnpj.replace(/[^0-9A-Za-z]/g, '').toUpperCase();
          opDetails.cadastur = cadastur;
          opDetails.cadastur_status = cadasturSt;
          opDetails.cadastur_none = Boolean((form.querySelector('#est-cadastur-none') || {}).checked);
          opDetails.instagram = instagram;
          opDetails.facebook = facebook;
          opDetails.tiktok = tiktok;
          opDetails.website = website;
          opDetails.maps_url = mapsUrl;
          opDetails.google_maps_url = mapsUrl;
          opDetails.cep = cep;
          opDetails.neighborhood = neighborhood;
          opDetails.address = street;
          opDetails.city = city;
          opDetails.state = state;
          opDetails.whatsapp = bizPhone;
          opDetails.contact_email = bizEmail;
          opDetails.responsible_name = responsibleName;
          opDetails.checkin_time = checkinTime;
          opDetails.checkout_time = checkoutTime;

          if (estType === 'pousada') {
            var systemValue = (form.querySelector('#est-hospitality-system') || {}).value || '';
            if (systemValue || opDetails.hospitality_system != null) opDetails.hospitality_system = systemValue;
            opDetails.pricing_collective = numberOrNull((form.querySelector('#est-price-collective') || {}).value);
            opDetails.pricing_private_tiers = {};
            for (var t = 1; t <= 6; t++) {
              var tierValue = numberOrNull((form.querySelector('#est-price-priv-' + t) || {}).value);
              if (tierValue != null) opDetails.pricing_private_tiers[String(t)] = tierValue;
            }
            opDetails.general_amenities = ((form.querySelector('#est-amenities') || {}).value || '').trim();
            opDetails.is_recommended_schedule = checkinTime === '11:00' && checkoutTime === '16:00';
          } else if (estType === 'restaurante') {
            opDetails.cuisine = ((form.querySelector('#rest-cuisine') || {}).value || '').trim();
            opDetails.capacity = numberOrNull((form.querySelector('#rest-capacity') || {}).value);
            var schedule = Object.assign({}, originalEvent, {
              friday: Object.assign({}, originalEvent.friday || {}, {
                open: Boolean((form.querySelector('#rest-fri-open') || {}).checked),
                shift1_start: ((form.querySelector('#rest-fri-start1') || {}).value || '').trim(),
                shift1_end: ((form.querySelector('#rest-fri-end1') || {}).value || '').trim(),
                shift2_start: ((form.querySelector('#rest-fri-start2') || {}).value || '').trim(),
                shift2_end: ((form.querySelector('#rest-fri-end2') || {}).value || '').trim()
              }),
              saturday: Object.assign({}, originalEvent.saturday || {}, {
                open: Boolean((form.querySelector('#rest-sat-open') || {}).checked),
                shift1_start: ((form.querySelector('#rest-sat-start1') || {}).value || '').trim(),
                shift1_end: ((form.querySelector('#rest-sat-end1') || {}).value || '').trim(),
                shift2_start: ((form.querySelector('#rest-sat-start2') || {}).value || '').trim(),
                shift2_end: ((form.querySelector('#rest-sat-end2') || {}).value || '').trim()
              })
            });
            var scheduleHasValue = Object.keys(originalEvent).length > 0 ||
              schedule.friday.open || schedule.saturday.open ||
              schedule.friday.shift1_start || schedule.friday.shift1_end || schedule.friday.shift2_start || schedule.friday.shift2_end ||
              schedule.saturday.shift1_start || schedule.saturday.shift1_end || schedule.saturday.shift2_start || schedule.saturday.shift2_end;
            if (scheduleHasValue) opDetails.event_schedule = schedule;
          } else if (estType === 'flexboat') {
            opDetails.vessel_type = ((form.querySelector('#flex-vessel-type') || {}).value || '').trim();
            opDetails.vessel_name = ((form.querySelector('#flex-vessel-name') || {}).value || '').trim();
            opDetails.passenger_capacity = numberOrNull((form.querySelector('#flex-capacity') || {}).value);
            opDetails.pier = ((form.querySelector('#flex-pier') || {}).value || '').trim();
            opDetails.routes = ((form.querySelector('#flex-routes') || {}).value || '').trim();
            opDetails.tours = ((form.querySelector('#flex-tours') || {}).value || '').trim();
          } else if (estType === 'outros') {
            opDetails.service_type = ((form.querySelector('#outros-service-type') || {}).value || '').trim();
            opDetails.hours = ((form.querySelector('#outros-hours') || {}).value || '').trim();
          }

          var targetId = recordId || null;
          if (!client) throw new Error('Conexão autenticada obrigatória para salvar.');
          if (!targetId) throw new Error('Estabelecimento sem identificador não pode ser atualizado por este formulário administrativo.');
          if (!isDraft) await ensurePartnerTermsAccepted(targetId);

          function isUploadFile(item) {
            return Boolean(global.File && item instanceof global.File && item.name && item.size && !item.value && !item.path && !item.url);
          }

          async function preparePhoto(item) {
            if (item == null) return null;
            if (isUploadFile(item)) {
              var uploaded = await uploadPhotoToStorage(client, targetId, item);
              return uploaded && uploaded.path ? uploaded.path : null;
            }
            if (typeof item === 'string') return item;
            if (typeof item === 'object') return clone(item);
            return null;
          }

          async function preparePhotoList(list) {
            var out = [];
            for (var i = 0; i < (list || []).length; i++) {
              var prepared = await preparePhoto(list[i]);
              if (prepared != null) out.push(prepared);
            }
            return out;
          }

          var finalGeneralPhotos = await preparePhotoList(generalPhotos);
          var roomsData = [];
          var allPhysicalUnits = [];

          // Somente pousadas leem/persistem inventário; não criar quartos em outras categorias.
          if (estType === 'pousada') {
            var roomGroups = form.querySelectorAll('.gp-room-type-group');
            for (var r = 0; r < roomGroups.length; r++) {
              var grp = roomGroups[r];
              if (typeof grp._getRoomData !== 'function') continue;
              var rData = grp._getRoomData();
              rData.photos = await preparePhotoList(rData.photos);
              if (Array.isArray(rData.physical_units)) {
                for (var puIdx = 0; puIdx < rData.physical_units.length; puIdx++) {
                  var pUnit = rData.physical_units[puIdx];
                  if (puIdx === 0) pUnit.photos = rData.photos.slice();
                  else pUnit.photos = await preparePhotoList(Array.isArray(pUnit.photos) ? pUnit.photos : []);
                }
              }
              roomsData.push(rData);
              if (Array.isArray(rData.physical_units)) rData.physical_units.forEach(function (pu) { allPhysicalUnits.push(pu); });
            }
            opDetails.rooms = roomsData;
            opDetails.physical_units = allPhysicalUnits;
          }

          var basePayload = {
            display_name: estName,
            establishment_type: estType,
            description: desc,
            responsible_name: responsibleName,
            responsible_role: responsibleRole || null,
            address: street,
            city: city,
            state: state,
            whatsapp: bizPhone,
            contact_email: bizEmail,
            instagram: instagram,
            maps_url: mapsUrl,
            checkin_time: checkinTime || null,
            checkout_time: checkoutTime || null,
            operational_details: opDetails,
            photos: finalGeneralPhotos
          };
          var storagePayload = clone(basePayload);

          // Admin usa somente a RPC oficial; nenhum fallback direto destrutivo.
          var payload = clone(basePayload);
          if (isStaff) {
            Object.assign(payload, {
              website: website,
              facebook: facebook,
              tiktok: tiktok,
              google_maps_url: mapsUrl,
              cep: cep,
              neighborhood: neighborhood,
              cnpj: cnpj,
              cadastur: cadastur,
              social_links: opDetails.social_links,
              event_schedule: opDetails.event_schedule || originalEvent
            });
          }

          if (isStaff) {
            var adminRes = await client.rpc('bdc2027_owner_admin_update', { p_registration_id: targetId, p_payload: payload });
            if (!adminRes || adminRes.error || !adminRes.data || adminRes.data.ok === false) throw (adminRes && adminRes.error) || new Error('Falha ao salvar pela RPC bdc2027_owner_admin_update.');
          } else {
            var updateRes = await client.from('app_bdc2027_owner_registrations').update(storagePayload).eq('id', targetId).select().single();
            if (updateRes.error) throw updateRes.error;
            if (!updateRes.data) throw new Error('Falha ao confirmar gravação.');
          }

          if (estType === 'pousada' && roomsData.length > 0) {
            var roomsToInsert = roomsData.map(function (rm, idx) {
              return Object.assign({}, rm, { registration_id: targetId, sort_order: idx + 1 });
            });
            var rpcRes = await client.rpc('bdc2027_save_owner_rooms', { p_registration_id: targetId, p_rooms: roomsToInsert });
            if (!rpcRes || rpcRes.error || !rpcRes.data || rpcRes.data.success !== true) throw (rpcRes && rpcRes.error) || new Error('Falha ao salvar quartos via bdc2027_save_owner_rooms.');
          }

          // Atualiza o estado original somente após todas as gravações.
          originalRegistration = Object.assign({}, originalRegistration || {}, clone(basePayload));
          originalOperationalDetails = clone(opDetails);
          options.registrationData = originalRegistration;

          if (statusAlert) {
            statusAlert.hidden = false;
            statusAlert.className = 'gp-alert gp-alert-success gp-form-status';
            statusAlert.textContent = 'Estabelecimento e fotos sincronizados com sucesso!';
          }

          if (typeof options.onSaveSuccess === 'function') await options.onSaveSuccess(payload);
          return { ok: true, payload: payload };
        } catch (err) {
          console.error('Falha ao salvar formulário compartilhado:', err);
          if (statusAlert) {
            statusAlert.hidden = false;
            statusAlert.className = 'gp-alert gp-alert-danger gp-form-status';
            statusAlert.textContent = 'Erro ao salvar: ' + (err.message || 'Falha de comunicação.');
          }
          throw err;
        } finally {
          if (submitBtn) submitBtn.disabled = false;
        }
      }

      form.addEventListener('submit', function (e) {
        e.preventDefault();
        saveFormAction(false);
      });

      var draftBtn = form.querySelector('#btn-save-draft');
      if (draftBtn) {
        draftBtn.addEventListener('click', function (e) {
          e.preventDefault();
          saveFormAction(true);
        });
      }

      var instance = {
        populate: populateData,
        save: saveFormAction,
        validate: validateEstablishmentForm,
        createRoomCard: createRoomCard,
        updateCategoryView: updateCategoryView,
        ensurePartnerTermsAccepted: ensurePartnerTermsAccepted,
        loadPartnerTermsStatus: loadPartnerTermsStatus,
        getPartnerTermsStatus: function () { return partnerTermsStatus; }
      };
      if (container) container.__formInstance = instance;
      if (form) form.__formInstance = instance;

      return instance;
    },

    populateFromRegistration: function (container, data, client) {
      if (!container) return null;
      if (typeof container === 'string') container = document.querySelector(container);
      if (!container) return null;
      if (container.__formInstance && typeof container.__formInstance.populate === 'function') {
        container.__formInstance.populate(data);
        return container.__formInstance;
      }
      var instance = this.init(container, { registrationData: data, supabaseClient: client });
      container.__formInstance = instance;
      return instance;
    }
  };

  global.SharedEstablishmentForm = SharedEstablishmentForm;
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = { SharedEstablishmentForm: SharedEstablishmentForm };
  }
})(typeof window !== 'undefined' ? window : globalThis);
