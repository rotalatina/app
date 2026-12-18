/* ============================================================
   ÁREA DO CLIENTE & MINHA CONTA — Bachatas do Caribe 2027
   ------------------------------------------------------------
   Controlador Frontend / UX para os 6 Módulos da Minha Conta:
   1. Visão Geral (Resumo da Conta & Ações Rápidas)
   2. Minhas Compras (Pedidos, Parcelas e Histórico)
   3. Minha Hospedagem (Acomodação, Regras e Solicitações de Troca)
   4. Participantes (Hóspedes vinculados via RLS)
   5. Meus Vouchers (Credencial Oficial & QR Code com Trava Financeira)
   6. Meu Perfil (Dados Cadastrais, Edição e Logout Seguro)

   Consome estritamente as RPCs oficiais e RLS nativo do Supabase.
   Zero chaves privilegiadas de backend • Zero DDL • Anti-IDOR via auth.uid()
   ============================================================ */

(function (global) {
  'use strict';

  // -----------------------------------------------------------
  // 1. SUPABASE CLIENT & STATE
  // -----------------------------------------------------------
  function getClient() {
    if (global.BC_SALE_STATE && typeof global.BC_SALE_STATE.getAuthClient === 'function') {
      return global.BC_SALE_STATE.getAuthClient();
    }
    if (typeof global.supabase !== 'undefined' && global.supabase.createClient) {
      var url = global.SUPABASE_URL || 'https://dsiyqphktrpjohzpixyx.supabase.co';
      var key = global.SUPABASE_ANON_KEY || 'sb_publishable_KoLJpHHpQj7aQA5HUw3Zzg_fR64b77F';
      return global.supabase.createClient(url, key, {
        auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true }
      });
    }
    return null;
  }

  /* OS 84719: planos de pagamento e intenções vêm das RPCs oficiais.
     A geração de link só acontece depois da autorização de cobranças reais. */
  var PAYMENT_FUNCTIONS = {
    getPlan: 'bdc2027_get_my_payment_plan',
    requestPayment: 'bdc2027_request_installment_payment'
  };
  var GATEWAY_CHARGE_FUNCTION = 'app_bdc2027_infinitepay';
  /* Decisão 68/77: UMA função só, com o nome certo
     (app_bdc2027_infinitepay), ?action=charge e ?action=status. O slug
     antigo estava errado nas funções separadas; aqui o slug já era o
     certo — o que estava errado era o corpo (sem NSU, sem kind) e o
     fato de a resposta ser descartada sem redirecionar.
     GATEWAY_CHARGES_ENABLED liberado para teste em 11/12/2026 por
     decisão expressa de Max (a prova ponta a ponta): Edge Function
     publicada + handle configurado; Checkout Integrado e fluxo
     publicado na Hostinger ainda pendentes — o retorno vai dar 404,
     mas o pagamento confirma pelo webhook. */
  var GATEWAY_CHARGES_ENABLED = true; // liberado para teste por decisão de Max em 11/12/2026
  var PAYMENT_ACTION_BUSY = false;
  /* Retorno do gateway (Decisão 75): quando o cliente volta do
     pagamento para a Minha Conta, a URL traz order_nsu (+ slug,
     transaction_nsu, capture_method). Enquanto o status não confirmar,
     a Minha Conta mostra "aguardando confirmação" — nunca uma conta
     vazia e nunca libera o pedido só pelos parâmetros da URL. */
  var GATEWAY_RETURN_STORAGE_KEY = 'bdc2027_pending_gateway_nsu';
  var GATEWAY_STATUS_POLL_MS = 5000;
  var GATEWAY_STATUS_MAX_ATTEMPTS = 24;

  var state = {
    user: null,
    profile: null,
    orders: [],
    extraTargets: [],
    paymentPlans: {},
    reservations: [],
    exchanges: [],
    participants: [],
    credential: null,
    messages: [],
    unreadMessages: 0,
    registration: null,
    registrationEligible: false,
    registrationEligibilityReason: null,
    registrationState: null,
    registrationOrder: null,
    registrationOwnTicketPurchase: false,
    registrationPrefill: null,
    registrationLoaded: false,
    adminPreviewChecked: false,
    adminPreviewAllowed: false,
    adminPreviewActive: false,
    homologDraft: null,
    accountBlocked: false,
    activeTab: 'overview',
    avatarUrl: null,
    avatarRemoved: false,
    coverUrl: null,
    displayName: null,
    nickname: null,
    drawerOpen: false,
    // Quarto compartilhado (09/12/2026): dados de bdc2027_my_room_shares().
    // null até a RPC responder; a RPC pode ainda não existir no banco —
    // nesse caso o Minha Conta continua idêntico a hoje (seções só aparecem
    // quando há dados). O valor interno de hospedagem nunca é exibido.
    roomShares: null,
    roomSharesLoaded: false,
    ordersLoaded: false,
    voucherCreds: [],
    voucherReady: false,
    vouchersLoaded: false,
    // Retorno do gateway (Decisão 75): { nsu, slug, transaction_nsu,
    // status: 'awaiting'|'paid'|'failed'|'timeout', attempts } ou null.
    gatewayReturn: null,
    gatewayReturnChecked: false
  };

  // OS Ficha: URL real dos termos do evento (raiz do projeto: termos.html).
  var REGISTRATION_TERMS_URL = '../termos.html';
  var REGISTRATION_TERMS_VERSION = 'BDC2027-v1';
  var PHONE_COUNTRIES = [
    { code: 'BR', name: 'Brasil', ddi: '+55', flag: '🇧🇷', area: true, digits: [10, 11] },
    { code: 'AR', name: 'Argentina', ddi: '+54', flag: '🇦🇷', area: false, digits: [10, 12] },
    { code: 'CL', name: 'Chile', ddi: '+56', flag: '🇨🇱', area: false, digits: [9, 9] },
    { code: 'CO', name: 'Colômbia', ddi: '+57', flag: '🇨🇴', area: false, digits: [10, 10] },
    { code: 'UY', name: 'Uruguai', ddi: '+598', flag: '🇺🇾', area: false, digits: [8, 8] },
    { code: 'PY', name: 'Paraguai', ddi: '+595', flag: '🇵🇾', area: false, digits: [9, 9] },
    { code: 'PE', name: 'Peru', ddi: '+51', flag: '🇵🇪', area: false, digits: [9, 9] },
    { code: 'BO', name: 'Bolívia', ddi: '+591', flag: '🇧🇴', area: false, digits: [8, 8] },
    { code: 'EC', name: 'Equador', ddi: '+593', flag: '🇪🇨', area: false, digits: [9, 9] },
    { code: 'VE', name: 'Venezuela', ddi: '+58', flag: '🇻🇪', area: false, digits: [10, 10] },
    { code: 'MX', name: 'México', ddi: '+52', flag: '🇲🇽', area: false, digits: [10, 10] },
    { code: 'CR', name: 'Costa Rica', ddi: '+506', flag: '🇨🇷', area: false, digits: [8, 8] },
    { code: 'PA', name: 'Panamá', ddi: '+507', flag: '🇵🇦', area: false, digits: [8, 8] },
    { code: 'DO', name: 'República Dominicana', ddi: '+1809', flag: '🇩🇴', area: false, digits: [7, 10] },
    { code: 'US', name: 'Estados Unidos', ddi: '+1', flag: '🇺🇸', area: true, digits: [10, 10] },
    { code: 'CA', name: 'Canadá', ddi: '+1', flag: '🇨🇦', area: true, digits: [10, 10] },
    { code: 'PT', name: 'Portugal', ddi: '+351', flag: '🇵🇹', area: false, digits: [9, 9] },
    { code: 'ES', name: 'Espanha', ddi: '+34', flag: '🇪🇸', area: false, digits: [9, 9] },
    { code: 'FR', name: 'França', ddi: '+33', flag: '🇫🇷', area: false, digits: [9, 9] },
    { code: 'IT', name: 'Itália', ddi: '+39', flag: '🇮🇹', area: false, digits: [9, 10] },
    { code: 'DE', name: 'Alemanha', ddi: '+49', flag: '🇩🇪', area: false, digits: [10, 11] },
    { code: 'GB', name: 'Reino Unido', ddi: '+44', flag: '🇬🇧', area: false, digits: [10, 10] },
    { code: 'CH', name: 'Suíça', ddi: '+41', flag: '🇨🇭', area: false, digits: [9, 9] },
    { code: 'NL', name: 'Países Baixos', ddi: '+31', flag: '🇳🇱', area: false, digits: [9, 9] },
    { code: 'BE', name: 'Bélgica', ddi: '+32', flag: '🇧🇪', area: false, digits: [9, 9] },
    { code: 'IE', name: 'Irlanda', ddi: '+353', flag: '🇮🇪', area: false, digits: [9, 9] },
    { code: 'SE', name: 'Suécia', ddi: '+46', flag: '🇸🇪', area: false, digits: [9, 10] },
    { code: 'PL', name: 'Polônia', ddi: '+48', flag: '🇵🇱', area: false, digits: [9, 9] },
    { code: 'AU', name: 'Austrália', ddi: '+61', flag: '🇦🇺', area: false, digits: [9, 9] },
    { code: 'JP', name: 'Japão', ddi: '+81', flag: '🇯🇵', area: false, digits: [10, 10] },
    { code: 'OTHER', name: 'Outro país', ddi: '+', flag: '🌍', area: false, digits: [6, 15] }
  ];

  var EMERGENCY_RELATIONS = [
    'Mãe',
    'Pai',
    'Cônjuge / Parceiro(a)',
    'Irmão / Irmã',
    'Filho(a)',
    'Familiar',
    'Amigo(a)',
    'Outro'
  ];

  function renderCountryFlagSvg(code) {
    var c = String(code || 'OTHER').toUpperCase();
    var body = '';
    if (c === 'BR') {
      body = '<rect width="24" height="16" fill="#009B3A"/><polygon points="12,2 21.5,8 12,14 2.5,8" fill="#FFDF00"/><circle cx="12" cy="8" r="3.4" fill="#002776"/><path d="M9.1 7.6c1.9-.6 4-.3 5.8.7" stroke="#FFF" stroke-width="0.9" fill="none"/>';
    } else if (c === 'AR') {
      body = '<rect width="24" height="16" fill="#75AADB"/><rect y="5.3" width="24" height="5.4" fill="#FFF"/><circle cx="12" cy="8" r="1.7" fill="#F4B400"/>';
    } else if (c === 'CL') {
      body = '<rect width="24" height="8" fill="#FFF"/><rect y="8" width="24" height="8" fill="#D52B1E"/><rect width="8.5" height="8" fill="#0039A6"/><circle cx="4.25" cy="4" r="1.6" fill="#FFF"/>';
    } else if (c === 'CO') {
      body = '<rect width="24" height="8" fill="#FCD116"/><rect y="8" width="24" height="4" fill="#003893"/><rect y="12" width="24" height="4" fill="#CE1126"/>';
    } else if (c === 'UY') {
      body = '<rect width="24" height="16" fill="#FFF"/><rect y="2" width="24" height="2" fill="#0038A8"/><rect y="6" width="24" height="2" fill="#0038A8"/><rect y="10" width="24" height="2" fill="#0038A8"/><rect y="14" width="24" height="2" fill="#0038A8"/><rect width="9" height="8" fill="#FFF"/><circle cx="4.5" cy="4" r="2.2" fill="#FCD116"/>';
    } else if (c === 'PY') {
      body = '<rect width="24" height="5.3" fill="#D52B1E"/><rect y="5.3" width="24" height="5.4" fill="#FFF"/><rect y="10.7" width="24" height="5.3" fill="#0038A8"/><circle cx="12" cy="8" r="1.5" fill="#F4C400"/>';
    } else if (c === 'PE') {
      body = '<rect width="8" height="16" fill="#D91023"/><rect x="8" width="8" height="16" fill="#FFF"/><rect x="16" width="8" height="16" fill="#D91023"/>';
    } else if (c === 'BO') {
      body = '<rect width="24" height="5.3" fill="#D52B1E"/><rect y="5.3" width="24" height="5.4" fill="#F9E300"/><rect y="10.7" width="24" height="5.3" fill="#007934"/>';
    } else if (c === 'EC') {
      body = '<rect width="24" height="8" fill="#FFD100"/><rect y="8" width="24" height="4" fill="#0033A0"/><rect y="12" width="24" height="4" fill="#EF3340"/><circle cx="12" cy="8" r="1.6" fill="#8B5A2B"/>';
    } else if (c === 'VE') {
      body = '<rect width="24" height="5.3" fill="#FFCC00"/><rect y="5.3" width="24" height="5.4" fill="#00247D"/><rect y="10.7" width="24" height="5.3" fill="#CF142B"/><circle cx="12" cy="8" r="1.1" fill="#FFF"/>';
    } else if (c === 'MX') {
      body = '<rect width="8" height="16" fill="#006847"/><rect x="8" width="8" height="16" fill="#FFF"/><rect x="16" width="8" height="16" fill="#CE1126"/><circle cx="12" cy="8" r="1.8" fill="#8B5A2B"/>';
    } else if (c === 'CR') {
      body = '<rect width="24" height="16" fill="#002B7F"/><rect y="3" width="24" height="10" fill="#FFF"/><rect y="5.3" width="24" height="5.4" fill="#CE1126"/>';
    } else if (c === 'PA') {
      body = '<rect width="24" height="16" fill="#FFF"/><rect x="12" width="12" height="8" fill="#D21034"/><rect y="8" width="12" height="8" fill="#005293"/><circle cx="6" cy="4" r="1.5" fill="#005293"/><circle cx="18" cy="12" r="1.5" fill="#D21034"/>';
    } else if (c === 'DO') {
      body = '<rect width="12" height="8" fill="#002D62"/><rect x="12" width="12" height="8" fill="#CE1126"/><rect y="8" width="12" height="8" fill="#CE1126"/><rect x="12" y="8" width="12" height="8" fill="#002D62"/><rect x="10.5" width="3" height="16" fill="#FFF"/><rect y="6.5" width="24" height="3" fill="#FFF"/>';
    } else if (c === 'US') {
      body = '<rect width="24" height="16" fill="#B22234"/><rect y="2.3" width="24" height="1.8" fill="#FFF"/><rect y="5.8" width="24" height="1.8" fill="#FFF"/><rect y="9.3" width="24" height="1.8" fill="#FFF"/><rect y="12.8" width="24" height="1.8" fill="#FFF"/><rect width="10.5" height="8.5" fill="#3C3B6E"/>';
    } else if (c === 'CA') {
      body = '<rect width="6" height="16" fill="#D80621"/><rect x="6" width="12" height="16" fill="#FFF"/><rect x="18" width="6" height="16" fill="#D80621"/><polygon points="12,4 14.2,8.8 12,11.8 9.8,8.8" fill="#D80621"/>';
    } else if (c === 'PT') {
      body = '<rect width="9.5" height="16" fill="#006600"/><rect x="9.5" width="14.5" height="16" fill="#FF0000"/><circle cx="9.5" cy="8" r="2.7" fill="#FFDF00"/>';
    } else if (c === 'ES') {
      body = '<rect width="24" height="4" fill="#AA151B"/><rect y="4" width="24" height="8" fill="#F1BF00"/><rect y="12" width="24" height="4" fill="#AA151B"/>';
    } else if (c === 'FR') {
      body = '<rect width="8" height="16" fill="#002395"/><rect x="8" width="8" height="16" fill="#FFF"/><rect x="16" width="8" height="16" fill="#ED2939"/>';
    } else if (c === 'IT') {
      body = '<rect width="8" height="16" fill="#009246"/><rect x="8" width="8" height="16" fill="#FFF"/><rect x="16" width="8" height="16" fill="#CE2B37"/>';
    } else if (c === 'DE') {
      body = '<rect width="24" height="5.3" fill="#000"/><rect y="5.3" width="24" height="5.4" fill="#DD0000"/><rect y="10.7" width="24" height="5.3" fill="#FFCE00"/>';
    } else if (c === 'GB') {
      body = '<rect width="24" height="16" fill="#012169"/><path d="M0,0 L24,16 M24,0 L0,16" stroke="#FFF" stroke-width="2.6"/><path d="M0,0 L24,16 M24,0 L0,16" stroke="#C8102E" stroke-width="1.2"/><rect x="10" width="4" height="16" fill="#FFF"/><rect y="6" width="24" height="4" fill="#FFF"/><rect x="10.8" width="2.4" height="16" fill="#C8102E"/><rect y="6.8" width="24" height="2.4" fill="#C8102E"/>';
    } else if (c === 'CH') {
      body = '<rect width="24" height="16" fill="#D52B1E"/><rect x="10.3" y="3.5" width="3.4" height="9" fill="#FFF"/><rect x="7.5" y="6.3" width="9" height="3.4" fill="#FFF"/>';
    } else if (c === 'NL') {
      body = '<rect width="24" height="5.3" fill="#AE1C28"/><rect y="5.3" width="24" height="5.4" fill="#FFF"/><rect y="10.7" width="24" height="5.3" fill="#21468B"/>';
    } else if (c === 'BE') {
      body = '<rect width="8" height="16" fill="#000"/><rect x="8" width="8" height="16" fill="#FDDA24"/><rect x="16" width="8" height="16" fill="#EF3340"/>';
    } else if (c === 'IE') {
      body = '<rect width="8" height="16" fill="#169B62"/><rect x="8" width="8" height="16" fill="#FFF"/><rect x="16" width="8" height="16" fill="#FF883E"/>';
    } else if (c === 'SE') {
      body = '<rect width="24" height="16" fill="#006AA7"/><rect x="6.5" width="3" height="16" fill="#FECC00"/><rect y="6.5" width="24" height="3" fill="#FECC00"/>';
    } else if (c === 'PL') {
      body = '<rect width="24" height="8" fill="#FFF"/><rect y="8" width="24" height="8" fill="#DC143C"/>';
    } else if (c === 'AU') {
      body = '<rect width="24" height="16" fill="#00008B"/><rect width="11" height="8" fill="#012169"/><rect x="4.5" width="2" height="8" fill="#FFF"/><rect y="3" width="11" height="2" fill="#FFF"/><rect x="5" width="1" height="8" fill="#C8102E"/><rect y="3.5" width="11" height="1" fill="#C8102E"/><circle cx="18" cy="11" r="1.4" fill="#FFF"/><circle cx="19" cy="5" r="1" fill="#FFF"/>';
    } else if (c === 'JP') {
      body = '<rect width="24" height="16" fill="#FFF"/><circle cx="12" cy="8" r="4.4" fill="#BC002D"/>';
    } else {
      body = '<rect width="24" height="16" fill="#0a2636"/><circle cx="12" cy="8" r="5.2" fill="none" stroke="#F4C400" stroke-width="1.2"/><ellipse cx="12" cy="8" rx="2.4" ry="5.2" fill="none" stroke="#F4C400" stroke-width="1"/><line x1="6.8" y1="8" x2="17.2" y2="8" stroke="#F4C400" stroke-width="1"/>';
    }
    return '<svg class="ca-flag-svg" viewBox="0 0 24 16" aria-hidden="true">' + body + '</svg>';
  }

  function normalizeSearchText(str) {
    return String(str || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  }

  // -----------------------------------------------------------
  // 2. UTILITÁRIOS, FORMATAÇÃO E TOASTS
  // -----------------------------------------------------------
  function showToast(message, type) {
    var container = document.getElementById('ca-toast-container');
    if (!container) {
      container = document.createElement('div');
      container.id = 'ca-toast-container';
      container.className = 'ca-toast-container';
      document.body.appendChild(container);
    }
    var toast = document.createElement('div');
    toast.className = 'ca-toast ca-toast--' + (type || 'info');
    var icon = type === 'success' ? '✓' : (type === 'error' ? '✕' : 'ℹ');
    toast.innerHTML = '<span>' + icon + '</span><span>' + escapeHtml(message) + '</span>';
    container.appendChild(toast);
    setTimeout(function () {
      toast.style.opacity = '0';
      toast.style.transform = 'translateY(10px)';
      toast.style.transition = 'all 0.3s ease';
      setTimeout(function () { toast.remove(); }, 300);
    }, 4500);
  }

  function formatBRL(val) {
    var n = Number(val) || 0;
    return n.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
  }

  /* Correção 11/12/2026: data só com dia (YYYY-MM-DD, como due_date das
     parcelas) NÃO pode passar por new Date() — meia-noite UTC vira o dia
     anterior em -03 (11/05 virava 10/05 na tela). Data sem hora é exibida
     como está; com hora, segue o caminho normal. */
  function formatDateBR(dateStr) {
    if (!dateStr) return '—';
    try {
      var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(dateStr).trim());
      if (m) return m[3] + '/' + m[2] + '/' + m[1];
      var d = new Date(dateStr);
      if (isNaN(d.getTime())) return dateStr;
      return d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric' });
    } catch (e) {
      return dateStr;
    }
  }

  function formatDateTimeBR(dateStr) {
    if (!dateStr) return '—';
    try {
      var d = new Date(dateStr);
      if (isNaN(d.getTime())) return dateStr;
      return d.toLocaleString('pt-BR', {
        day: '2-digit', month: '2-digit', year: 'numeric',
        hour: '2-digit', minute: '2-digit'
      });
    } catch (e) {
      return dateStr;
    }
  }

  function digitsOnly(value) {
    return String(value || '').replace(/\D/g, '');
  }

  function sanitizePhoneNumber(value) {
    return digitsOnly(value).slice(0, 15);
  }

  function normalizeDdi(value) {
    var digits = digitsOnly(value).slice(0, 4);
    return digits ? '+' + digits : '+55';
  }

  function findPhoneCountry(ddi) {
    var normalized = normalizeDdi(ddi);
    for (var i = 0; i < PHONE_COUNTRIES.length; i++) {
      if (PHONE_COUNTRIES[i].ddi !== '+' && PHONE_COUNTRIES[i].ddi === normalized) return PHONE_COUNTRIES[i];
    }
    return PHONE_COUNTRIES[PHONE_COUNTRIES.length - 1];
  }

  function formatCpf(value) {
    var d = digitsOnly(value).slice(0, 11);
    if (d.length <= 3) return d;
    if (d.length <= 6) return d.slice(0, 3) + '.' + d.slice(3);
    if (d.length <= 9) return d.slice(0, 3) + '.' + d.slice(3, 6) + '.' + d.slice(6);
    return d.slice(0, 3) + '.' + d.slice(3, 6) + '.' + d.slice(6, 9) + '-' + d.slice(9);
  }

  function isValidCpf(value) {
    var cpf = digitsOnly(value);
    if (!/^\d{11}$/.test(cpf)) return false;
    if (/^(\d)\1{10}$/.test(cpf)) return false;
    var sum = 0, rest, i;
    for (i = 1; i <= 9; i++) sum += parseInt(cpf.substring(i - 1, i), 10) * (11 - i);
    rest = (sum * 10) % 11;
    if (rest === 10 || rest === 11) rest = 0;
    if (rest !== parseInt(cpf.substring(9, 10), 10)) return false;
    sum = 0;
    for (i = 1; i <= 10; i++) sum += parseInt(cpf.substring(i - 1, i), 10) * (12 - i);
    rest = (sum * 10) % 11;
    if (rest === 10 || rest === 11) rest = 0;
    return rest === parseInt(cpf.substring(10, 11), 10);
  }

  function ageFromBirthDate(value) {
    if (!value) return null;
    var parts = String(value).split('-');
    if (parts.length !== 3) return null;
    var y = parseInt(parts[0], 10), m = parseInt(parts[1], 10) - 1, d = parseInt(parts[2], 10);
    if (!y || m < 0 || !d) return null;
    var birth = new Date(Date.UTC(y, m, d));
    if (isNaN(birth.getTime())) return null;
    var now = new Date();
    var age = now.getUTCFullYear() - birth.getUTCFullYear();
    var mm = now.getUTCMonth() - birth.getUTCMonth();
    if (mm < 0 || (mm === 0 && now.getUTCDate() < birth.getUTCDate())) age--;
    return age;
  }

  function isFutureDate(value) {
    if (!value) return false;
    var date = new Date(String(value) + 'T00:00:00Z');
    if (isNaN(date.getTime())) return false;
    var today = new Date();
    var todayUtc = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate()));
    return date.getTime() > todayUtc.getTime();
  }

  function escapeHtml(str) {
    if (str == null) return '';
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#039;');
  }

/* Hospedagem coletivo (Micro 5/7, 18/12/2026): estado real da
     reserva, sem quarto inventado. Antes de alocar: pousada + perfil
     + aguardando alocacao. Depois: pousada + quarto, uma vez.
     Codigo do quarto e voucher so apos a quitacao (o servidor ja
     retem; aqui e a mesma regra na tela). */
  function lodgingProfileLabel(profile) {
    var p = String(profile || '').toLowerCase();
    if (p === 'female' || p === 'feminino') return 'Feminino';
    if (p === 'male' || p === 'masculino') return 'Masculino';
    if (p === 'mixed' || p === 'misto') return 'Misto';
    return '';
  }

  function lodgingAllocated(res) {
    return !!(res && res.unit_assigned && res.unit_label);
  }

  function lodgingPaymentState(res) {
    if (!res) return '';
    if (res.payment_state) return String(res.payment_state);
    var st = String(res.viewer_order_status || res.order_status || '').toLowerCase();
    if (st === 'confirmed') return 'quitado';
    if (st === 'suspended') return 'suspenso';
    if (st === 'partially_paid') return 'aguardando_quitacao';
    return res.status === 'confirmed' || res.status === 'checked_in' ? 'quitado' : 'aguardando_quitacao';
  }

  /* Linha curta de estado: ponto + texto, sem pilula e sem
     explicacao. Ex.: "Aguardando quitacao · Aguardando alocacao ·
     Coletivo · Perfil Feminino". */
  function lodgingStateParts(res) {
    var parts = [];
    var pay = lodgingPaymentState(res);
    if (pay === 'suspenso') parts.push('Suspenso');
    else if (pay === 'aguardando_quitacao') parts.push('Aguardando quitação');
    if (!lodgingAllocated(res)) parts.push('Aguardando alocação');
    if (!parts.length) parts.push('Hospedagem confirmada');
    parts.push(res && res.booking_mode === 'private' ? 'Privativo' : 'Coletivo');
    var profile = lodgingProfileLabel(res && (res.profile || res.sharing_mode));
    if (profile && (!res || res.booking_mode !== 'private')) parts.push('Perfil ' + profile);
    return parts;
  }

  function lodgingStateClass(res) {
    var pay = lodgingPaymentState(res);
    if (pay === 'suspenso') return 'is-cancel';
    if (pay === 'aguardando_quitacao' || !lodgingAllocated(res)) return 'is-wait';
    return 'is-ok';
  }

  /* Quarto uma vez, so depois de alocar. Antes: nada. */
  function lodgingRoomLine(res) {
    if (!lodgingAllocated(res)) return '';
    var unit = String(res.unit_label);
    return /^quarto\b/i.test(unit) ? unit : 'Quarto ' + unit;
  }

  function lodgingPhotoUrl(res) {
    var raw = '';
    if (lodgingAllocated(res) && Array.isArray(res.room_photos) && res.room_photos.length) {
      raw = String(res.room_photos[0] || '');
    } else if (res && Array.isArray(res.inn_photos) && res.inn_photos.length) {
      var first = res.inn_photos[0];
      raw = typeof first === 'string' ? first : String((first && (first.url || first.path)) || '');
    }
    if (!raw) return '';
    return /^https?:\/\//.test(raw) ? raw
      : 'https://dsiyqphktrpjohzpixyx.supabase.co/storage/v1/object/public/event-media/' + raw.replace(/^\/+/, '');
  }

  // QR real (10/12/2026): a biblioteca qrcode-generator, vendada em
  // js/qrcode.js, desenha o QR a partir do código CURTO. O QR codifica
  // só o curto (ex.: BDC-482913); o sistema confere no longo interno.
  // O QR falso anterior (desenho pseudoaleatório a partir de um hash)
  // não era lido por nenhum leitor e foi removido. Sem a biblioteca
  // carregada, não há QR — nunca um desenho inventado.
  function generateQrSvg(shortCode) {
    var code = String(shortCode || '').trim().toUpperCase();
    if (!code) return '';
    if (typeof window.qrcode !== 'function') {
      console.warn('Biblioteca de QR (qrcode.js) não carregada.');
      return '';
    }
    try {
      var qr = window.qrcode(0, 'M');
      qr.addData(code);
      qr.make();
      var svg = qr.createSvgTag({ cellSize: 4, margin: 4, alt: 'QR code da credencial ' + code });
      return svg.replace('<svg ', '<svg class="ca-qr-svg" ');
    } catch (e) {
      console.warn('Falha ao gerar o QR:', e);
      return '';
    }
  }

  // -----------------------------------------------------------
  // 3. INICIALIZAÇÃO DA SESSÃO E VERIFICAÇÃO DE AUTENTICAÇÃO
  // -----------------------------------------------------------
  async function initCustomerArea() {
    /* Catálogo vivo (16/12/2026): voucher/compras leem BC_CATALOG; sem
       carregar, item novo do painel não aparecia aqui. */
    if (window.Catalog && typeof window.Catalog.carregar === 'function') {
      try { await window.Catalog.carregar(); } catch (e) {}
    }
    var client = getClient();
    if (!client) {
      showUnauthScreen('Serviço de autenticação temporariamente indisponível.');
      return;
    }

    if (!state.authListenerAttached && client.auth && typeof client.auth.onAuthStateChange === 'function') {
      state.authListenerAttached = true;
      client.auth.onAuthStateChange(function (event) {
        if (event === 'PASSWORD_RECOVERY') {
          openPasswordUpdateModal({ recovery: true });
        }
      });
    }

    try {
      var rawToken = null;
      try {
        rawToken = localStorage.getItem('sb-dsiyqphktrpjohzpixyx-auth-token');
      } catch (e) {}

      var sessionRes = await client.auth.getSession();
      var session = sessionRes && sessionRes.data ? sessionRes.data.session : null;

      if (!session || !session.user || !rawToken) {
        showUnauthScreen();
        return;
      }

      state.user = session.user;
      renderHeaderUser();

      if (window.location.hash && window.location.hash.indexOf('type=recovery') !== -1) {
        openPasswordUpdateModal({ recovery: true });
      }

      // Perfil de cliente nasce no cadastro (gatilho no banco, 14/12/2026).
      // Conta antiga sem perfil completa sozinha com nome/WhatsApp já
      // dados no cadastro — ninguém cadastra duas vezes. A tela de
      // completar só sobra para quem não tem esses dados guardados.
      var hasCustomerProfile = await checkCustomerProfile();
      if (!hasCustomerProfile) {
        hasCustomerProfile = await ensureCustomerProfileFromSignupData();
      }
      if (!hasCustomerProfile) {
        showCreateCustomerProfileScreen();
        return;
      }

      // Participantes pendentes (08/12/2026): quem comprou ingresso para
      // outra pessoa e ela já tinha conta — ou criou depois — tem o voucher
      // ligado aqui, uma vez por sessão. O gatilho de signup só cobre quem
      // cria a conta depois da compra; o resto precisa deste resgate.
      // Falha aqui nunca trava o Minha Conta.
      try {
        if (!sessionStorage.getItem('bdc2027_claim_participants_done')) {
          sessionStorage.setItem('bdc2027_claim_participants_done', '1');
          await client.rpc('bdc2027_claim_my_pending_participants');
        }
      } catch (e) {
        console.warn('Resgate de participantes pendentes indisponível:', e);
      }

      // Retorno do gateway (Decisão 75): se a URL traz order_nsu, marca
      // o estado "aguardando confirmação" ANTES de carregar os dados,
      // para a Minha Conta nunca parecer vazia enquanto o webhook não
      // confirma. Não bloqueia o carregamento.
      try { handleGatewayReturn(); } catch (e) { console.warn('Retorno do gateway indisponível:', e); }

      // Carrega dados de todos os módulos em paralelo
      await Promise.all([
        loadProfile(),
        loadOrders(),
        loadReservations(),
        loadExchanges(),
        loadParticipants(),
        loadVouchers(),
        loadMessages(),
        loadRegistration(),
        loadRoomShares()
      ]);

      if (state.accountBlocked) return;

      renderOverview();
      if (window.location.hash === '#compras') switchTab('orders');
      setupTabs();
      setupProfileForm();
      setupDrawer();
      setupNotificationBell();
      setupMessagesLiveUpdates();
      initHeroVideo();
    } catch (err) { 
      console.error('Erro na inicialização da área do cliente:', err);
      showToast('Erro ao carregar os dados da sua conta: ' + (err.message || 'Tente novamente'), 'error');
    }
  }

  async function checkCustomerProfile() {
    var client = getClient();
    if (!client) return false;
    try {
      var res = await client.rpc('bdc2027_customer_get_profile');
      if (res.error) {
        if (res.error.code === '42501') {
          return false;
        }
        throw res.error;
      }
      return true;
    } catch (err) {
      if (err && err.code === '42501') {
        return false;
      }
      return false;
    }
  }

  // Conta antiga sem perfil de cliente: cria com o nome/WhatsApp que a
  // pessoa já deu no cadastro (metadata do Auth), sem pedir de novo.
  // Sem esses dados, devolve false e a tela de completar aparece.
  async function ensureCustomerProfileFromSignupData() {
    var client = getClient();
    var meta = (state.user && state.user.user_metadata) || {};
    var name = String(meta.full_name || '').trim();
    var phone = String(meta.phone || '').trim();
    if (!client || name.length < 2 || phone.replace(/\D/g, '').length < 8) return false;
    try {
      var res = await client.rpc('bdc2027_customer_create_profile_for_existing_user', {
        p_full_name: name,
        p_phone: phone
      });
      if (res.error) return false;
      return await checkCustomerProfile();
    } catch (e) {
      return false;
    }
  }

  function showUnauthScreen(customMsg) {
    var main = document.getElementById('ca-main-content');
    var hero = document.getElementById('ca-hero-section');
    var navTabs = document.getElementById('ca-tabs-bar');
    var mobTabs = document.getElementById('ca-mobile-tabs-bar');
    var bottomNav = document.getElementById('ca-bottom-nav');
    var notifBell = document.getElementById('ca-notif-bell');
    var sidebar = document.getElementById('ca-sidebar');
    var wrapper = document.querySelector('.ca-dashboard-grid');
    if (hero) hero.style.display = 'none';
    if (navTabs) navTabs.style.display = 'none';
    if (mobTabs) mobTabs.style.display = 'none';
    if (bottomNav) bottomNav.style.display = 'none';
    if (notifBell) notifBell.hidden = true;
    if (sidebar) sidebar.style.display = 'none';
    if (wrapper) wrapper.style.gridTemplateColumns = '1fr';

    if (main) {
      main.innerHTML =
        '<div class="ca-card ca-auth-panel" id="ca-auth-panel">' +
          '<div class="ca-auth-head">' +
            '<span class="ca-eyebrow">PORTAL DO COMPRADOR • BACHATAS DO CARIBE 2027</span>' +
            '<h2 class="ca-card-title ca-auth-title">Acesse sua Conta</h2>' +
            '<p class="ca-auth-desc">' +
              escapeHtml(customMsg || 'Entre com seu e-mail e senha, crie seu cadastro rápido ou recupere seu acesso para acompanhar compras, hospedagem e vouchers.') +
            '</p>' +
          '</div>' +

          '<div class="flow-auth-tabs" role="tablist">' +
            '<button type="button" class="flow-auth-tab is-active" id="ca-auth-tab-login" role="tab" aria-selected="true">Entrar</button>' +
            '<button type="button" class="flow-auth-tab" id="ca-auth-tab-signup" role="tab" aria-selected="false">Criar Conta</button>' +
            '<button type="button" class="flow-auth-tab" id="ca-auth-tab-recovery" role="tab" aria-selected="false">Recuperar Senha</button>' +
          '</div>' +

          '<div id="ca-auth-alert" class="flow-alert ca-auth-alert" hidden></div>' +

          '<form id="form-ca-login" class="flow-auth-form">' +
            '<div class="ca-field ca-auth-field">' +
              '<label class="ca-label" for="ca-login-email">E-mail</label>' +
              '<input type="email" id="ca-login-email" class="ca-input" placeholder="seu@email.com" required autocomplete="username">' +
            '</div>' +
            '<div class="ca-field ca-auth-field ca-auth-field--last">' +
              '<label class="ca-label" for="ca-login-password">Senha</label>' +
              '<input type="password" id="ca-login-password" class="ca-input" placeholder="••••••••" required autocomplete="current-password">' +
            '</div>' +
            '<button type="submit" class="btn-ca btn-ca-gold ca-auth-submit" id="btn-ca-login-submit">Entrar na Minha Conta</button>' +
            '<div class="ca-auth-forgot">' +
              '<button type="button" class="ca-auth-forgot-link" id="btn-ca-forgot-link">Esqueci minha senha</button>' +
            '</div>' +
          '</form>' +

          '<form id="form-ca-signup" class="flow-auth-form" hidden>' +
            '<div class="ca-field ca-auth-field">' +
              '<label class="ca-label" for="ca-signup-name">Nome completo</label>' +
              '<input type="text" id="ca-signup-name" class="ca-input" placeholder="Seu nome" required autocomplete="name">' +
            '</div>' +
            '<div class="ca-field ca-auth-field">' +
              '<label class="ca-label" for="ca-signup-email">E-mail</label>' +
              '<input type="email" id="ca-signup-email" class="ca-input" placeholder="seu@email.com" required autocomplete="email">' +
            '</div>' +
            '<div class="ca-field ca-auth-field">' +
              '<label class="ca-label" for="ca-signup-phone">WhatsApp / Telefone</label>' +
              '<input type="tel" id="ca-signup-phone" class="ca-input" placeholder="(11) 99999-9999" required autocomplete="tel">' +
            '</div>' +
            '<div class="ca-field ca-auth-field ca-auth-field--last">' +
              '<label class="ca-label" for="ca-signup-password">Senha (mínimo 6 caracteres)</label>' +
              '<input type="password" id="ca-signup-password" class="ca-input" placeholder="••••••••" required minlength="6" autocomplete="new-password">' +
            '</div>' +
            '<button type="submit" class="btn-ca btn-ca-gold ca-auth-submit" id="btn-ca-signup-submit">Criar Conta e Acessar</button>' +
          '</form>' +

          '<form id="form-ca-recovery" class="flow-auth-form" hidden>' +
            '<div class="ca-field ca-auth-field ca-auth-field--last">' +
              '<label class="ca-label" for="ca-recovery-email">E-mail cadastrado</label>' +
              '<input type="email" id="ca-recovery-email" class="ca-input" placeholder="seu@email.com" required autocomplete="email">' +
            '</div>' +
            '<button type="submit" class="btn-ca btn-ca-turq ca-auth-submit" id="btn-ca-recovery-submit">Enviar Link de Recuperação</button>' +
          '</form>' +

          '<div class="ca-auth-foot">' +
            '<a href="./index.html" class="ca-nav-link ca-auth-back-link">← Voltar para a vitrine oficial</a>' +
          '</div>' +
        '</div>';

      var alertBox = document.getElementById('ca-auth-alert');
      var tabLogin = document.getElementById('ca-auth-tab-login');
      var tabSignup = document.getElementById('ca-auth-tab-signup');
      var tabRecovery = document.getElementById('ca-auth-tab-recovery');
      var formLogin = document.getElementById('form-ca-login');
      var formSignup = document.getElementById('form-ca-signup');
      var formRecovery = document.getElementById('form-ca-recovery');

      function showAuthAlert(msg, isError) {
        if (!alertBox) return;
        alertBox.textContent = msg;
        alertBox.className = 'flow-alert ' + (isError ? 'flow-alert--error' : 'flow-alert--success');
        alertBox.hidden = false;
      }

      function switchAuthTab(mode) {
        if (alertBox) alertBox.hidden = true;
        var map = {
          login: { tab: tabLogin, form: formLogin },
          signup: { tab: tabSignup, form: formSignup },
          recovery: { tab: tabRecovery, form: formRecovery }
        };
        Object.keys(map).forEach(function (k) {
          var active = (k === mode);
          if (map[k].tab) {
            map[k].tab.classList.toggle('is-active', active);
            map[k].tab.setAttribute('aria-selected', active ? 'true' : 'false');
          }
          if (map[k].form) map[k].form.hidden = !active;
        });
      }

      if (tabLogin) tabLogin.onclick = function () { switchAuthTab('login'); };
      if (tabSignup) tabSignup.onclick = function () { switchAuthTab('signup'); };
      if (tabRecovery) tabRecovery.onclick = function () { switchAuthTab('recovery'); };
      var forgotLink = document.getElementById('btn-ca-forgot-link');
      if (forgotLink) forgotLink.onclick = function () {
        switchAuthTab('recovery');
        var loginEmail = document.getElementById('ca-login-email');
        var recoveryEmail = document.getElementById('ca-recovery-email');
        if (loginEmail && recoveryEmail && loginEmail.value.trim()) recoveryEmail.value = loginEmail.value.trim();
        if (recoveryEmail) recoveryEmail.focus();
      };

      // Convite por e-mail (14/12/2026): o link do participant_invite
      // chega como ?cadastro=1&email=...&nome=... e abre direto na aba
      // Criar Conta, com e-mail (e nome) preenchidos. Sem os parametros,
      // a tela abre no Entrar como sempre - login normal intacto.
      try {
        var inviteParams = new URLSearchParams(window.location.search || '');
        if (inviteParams.get('cadastro') === '1') {
          var inviteEmail = String(inviteParams.get('email') || '').trim().toLowerCase();
          var inviteName = String(inviteParams.get('nome') || '').trim();
          switchAuthTab('signup');
          var signupEmailInput = document.getElementById('ca-signup-email');
          var signupNameInput = document.getElementById('ca-signup-name');
          var loginEmailInput = document.getElementById('ca-login-email');
          if (inviteEmail && signupEmailInput) signupEmailInput.value = inviteEmail;
          if (inviteEmail && loginEmailInput) loginEmailInput.value = inviteEmail;
          if (inviteName && signupNameInput) signupNameInput.value = inviteName;
          showAuthAlert('Seu voucher está reservado para este e-mail. Crie sua conta com ele e o voucher aparece na sua Minha Conta. Se já tiver conta, use a aba Entrar.', false);
        }
      } catch (e) { /* link sem parametros: fluxo normal */ }

      if (formLogin) {
        formLogin.onsubmit = async function (e) {
          e.preventDefault();
          var btn = document.getElementById('btn-ca-login-submit');
          btn.disabled = true;
          btn.textContent = 'Autenticando...';
          try {
            var email = document.getElementById('ca-login-email').value.trim();
            var pass = document.getElementById('ca-login-password').value;
            if (global.BC_SALE_STATE && typeof global.BC_SALE_STATE.signInUser === 'function') {
              await global.BC_SALE_STATE.signInUser(email, pass);
            } else {
              var res = await getClient().auth.signInWithPassword({ email: email, password: pass });
              if (res.error) throw res.error;
            }
            showAuthAlert('✓ Login realizado! Carregando seu painel...', false);
            setTimeout(function () { location.reload(); }, 450);
          } catch (err) {
            showAuthAlert('Erro ao entrar: ' + (err.message || 'Verifique e-mail e senha.'), true);
            btn.disabled = false;
            btn.textContent = 'Entrar na Minha Conta';
          }
        };
      }

      if (formSignup) {
        formSignup.onsubmit = async function (e) {
          e.preventDefault();
          var btn = document.getElementById('btn-ca-signup-submit');
          btn.disabled = true;
          btn.textContent = 'Criando conta...';
          var name = document.getElementById('ca-signup-name').value.trim();
          var email = document.getElementById('ca-signup-email').value.trim();
          var phone = document.getElementById('ca-signup-phone').value.trim();
          var pass = document.getElementById('ca-signup-password').value;
          try {
            var signUpData = null;
            if (global.BC_SALE_STATE && typeof global.BC_SALE_STATE.signUpUser === 'function') {
              signUpData = await global.BC_SALE_STATE.signUpUser(email, pass, name, phone);
            } else {
              var client = getClient();
              if (!client) throw new Error('Cliente Supabase indisponível.');
              var res = await client.auth.signUp({
                email: email,
                password: pass,
                options: { data: { full_name: name, phone: phone, role: 'buyer' } }
              });
              if (res.error) throw res.error;
              signUpData = res.data;
            }
            var createdUser = signUpData && signUpData.user;
            if (createdUser && Array.isArray(createdUser.identities) && createdUser.identities.length === 0) {
              showAuthAlert('Este e-mail já está cadastrado. Use a aba "Entrar" ou "Esqueci minha senha" para acessar.', true);
              btn.disabled = false;
              btn.textContent = 'Criar Conta e Acessar';
              return;
            }
            if (signUpData && signUpData.session) {
              showAuthAlert('✓ Cadastro realizado! Carregando sua conta...', false);
              setTimeout(function () { location.reload(); }, 450);
            } else {
              showAuthAlert('✓ Conta criada! Confirme pelo e-mail que enviamos para ' + email + ' e depois entre na sua conta.', false);
              btn.disabled = false;
              btn.textContent = 'Criar Conta e Acessar';
            }
          } catch (err) {
            var msg = (err && err.message) || 'Tente novamente.';
            if (/already registered|already exists/i.test(msg)) {
              msg = 'Este e-mail já está cadastrado. Use a aba "Entrar" ou "Esqueci minha senha" para acessar.';
            }
            showAuthAlert('Erro ao cadastrar: ' + msg, true);
            btn.disabled = false;
            btn.textContent = 'Criar Conta e Acessar';
          }
        };
      }

      if (formRecovery) {
        formRecovery.onsubmit = async function (e) {
          e.preventDefault();
          var btn = document.getElementById('btn-ca-recovery-submit');
          btn.disabled = true;
          btn.textContent = 'Enviando...';
          try {
            var email = document.getElementById('ca-recovery-email').value.trim();
            var redirectTo = window.location.origin + window.location.pathname.replace(/[^/]*$/, 'minha-conta.html');
            var res = await getClient().auth.resetPasswordForEmail(email, { redirectTo: redirectTo });
            if (res.error) throw res.error;
            showAuthAlert('✓ Enviamos um link de recuperação para ' + email + '. Verifique sua caixa de entrada.', false);
          } catch (err) {
            showAuthAlert('Erro ao enviar recuperação: ' + (err.message || 'Tente novamente.'), true);
          } finally {
            btn.disabled = false;
            btn.textContent = 'Enviar Link de Recuperação';
          }
        };
      }
    }
  }

  // -----------------------------------------------------------
  // 3.1. TELA DE CRIAÇÃO DE PERFIL DE CLIENTE (OS Identidade Compartilhada)
  // -----------------------------------------------------------
  function showCreateCustomerProfileScreen() {
    var main = document.getElementById('ca-main-content');
    var hero = document.getElementById('ca-hero-section');
    var navTabs = document.getElementById('ca-tabs-bar');
    var bottomNav = document.getElementById('ca-bottom-nav');
    var sidebar = document.getElementById('ca-sidebar');
    var wrapper = document.querySelector('.ca-dashboard-grid');
    if (hero) hero.style.display = 'none';
    if (navTabs) navTabs.style.display = 'none';
    if (bottomNav) bottomNav.style.display = 'none';
    if (sidebar) sidebar.style.display = 'none';
    if (wrapper) wrapper.style.gridTemplateColumns = '1fr';

    if (!main) return;
    main.innerHTML =
      '<div class="ca-card ca-auth-panel ca-create-profile-panel" id="ca-create-profile-panel">' +
        '<div class="ca-auth-head">' +
          '<span class="ca-eyebrow">PORTAL DO COMPRADOR • BACHATAS DO CARIBE 2027</span>' +
          '<h2 class="ca-card-title ca-auth-title">Complete seu Perfil de Comprador</h2>' +
        '</div>' +

        '<div id="cp-auth-alert" class="flow-alert ca-auth-alert" hidden></div>' +

        '<form id="form-create-customer-profile" class="flow-auth-form">' +
          '<div class="ca-field ca-auth-field">' +
            '<label class="ca-label" for="cp-full-name">Nome completo *</label>' +
            '<input type="text" id="cp-full-name" class="ca-input" placeholder="Seu nome completo" required autocomplete="name">' +
          '</div>' +
          '<div class="ca-field ca-auth-field">' +
            '<label class="ca-label" for="cp-phone">WhatsApp / Telefone *</label>' +
            '<input type="tel" id="cp-phone" class="ca-input" placeholder="(11) 99999-9999" required autocomplete="tel">' +
          '</div>' +
          '<div class="ca-field ca-auth-field">' +
            '<label class="ca-label" for="cp-city">Cidade</label>' +
            '<input type="text" id="cp-city" class="ca-input" placeholder="Sua cidade" autocomplete="address-level2">' +
          '</div>' +
          '<div class="ca-field ca-auth-field">' +
            '<label class="ca-label" for="cp-state">Estado (UF)</label>' +
            '<input type="text" id="cp-state" class="ca-input ca-input-uppercase" placeholder="RJ" maxlength="2" autocomplete="address-level1">' +
          '</div>' +
          '<div class="ca-field ca-auth-field">' +
            '<label class="ca-label" for="cp-emergency-name">Nome do Contato de Emergência</label>' +
            '<input type="text" id="cp-emergency-name" class="ca-input" placeholder="Nome de um familiar ou amigo(a)" autocomplete="name">' +
          '</div>' +
          '<div class="ca-field ca-auth-field ca-auth-field--last">' +
            '<label class="ca-label" for="cp-emergency-phone">Telefone de Emergência</label>' +
            '<input type="tel" id="cp-emergency-phone" class="ca-input" placeholder="(11) 98888-7777" autocomplete="tel">' +
          '</div>' +
          '<button type="submit" class="btn-ca btn-ca-gold ca-auth-submit" id="btn-cp-submit">Criar Perfil de Comprador</button>' +
        '</form>' +

        '<div class="ca-auth-foot ca-create-profile-foot">' +
          '<button type="button" class="btn-ca btn-ca-outline btn-ca-sm" id="btn-cp-logout">Sair da conta</button>' +
          ' <a href="./index.html" class="ca-nav-link">← Voltar à vitrine</a>' +
        '</div>' +
      '</div>';

    var signupMeta = (state.user && state.user.user_metadata) || {};
    var cpName = document.getElementById('cp-full-name');
    var cpPhone = document.getElementById('cp-phone');
    if (cpName && signupMeta.full_name) cpName.value = String(signupMeta.full_name).trim();
    if (cpPhone && signupMeta.phone) cpPhone.value = String(signupMeta.phone).trim();

    var alertBox = document.getElementById('cp-auth-alert');
    function showAlert(msg, isError) {
      if (!alertBox) return;
      alertBox.textContent = msg;
      alertBox.className = 'flow-alert ' + (isError ? 'flow-alert--error' : 'flow-alert--success');
      alertBox.hidden = false;
    }

    var form = document.getElementById('form-create-customer-profile');
    form.onsubmit = async function (e) {
      e.preventDefault();
      var btn = document.getElementById('btn-cp-submit');
      btn.disabled = true;
      btn.textContent = 'Criando perfil...';

      var profileData = {
        fullName: document.getElementById('cp-full-name').value.trim(),
        phone: document.getElementById('cp-phone').value.trim(),
        city: document.getElementById('cp-city').value.trim(),
        state: document.getElementById('cp-state').value.trim().toUpperCase(),
        emergencyName: document.getElementById('cp-emergency-name').value.trim(),
        emergencyPhone: document.getElementById('cp-emergency-phone').value.trim()
      };

      if (!profileData.fullName) {
        showAlert('Informe seu nome completo.', true);
        btn.disabled = false;
        btn.textContent = 'Criar Perfil de Comprador';
        return;
      }
      if (!profileData.phone) {
        showAlert('Informe seu WhatsApp/Telefone.', true);
        btn.disabled = false;
        btn.textContent = 'Criar Perfil de Comprador';
        return;
      }

      var client = getClient();
      if (!client) {
        showAlert('Serviço indisponível. Tente novamente.', true);
        btn.disabled = false;
        btn.textContent = 'Criar Perfil de Comprador';
        return;
      }

      try {
        // RPC a ser implementada pelo backend (Kakaroto)
        var res = await client.rpc('bdc2027_customer_create_profile_for_existing_user', {
          p_full_name: profileData.fullName || null,
          p_phone: profileData.phone || null,
          p_city: profileData.city || null,
          p_state: profileData.state || null,
          p_emergency_name: profileData.emergencyName || null,
          p_emergency_phone: profileData.emergencyPhone || null
        });
        if (res.error) throw res.error;
        showAlert('✓ Perfil de comprador criado com sucesso! Carregando seu painel...', false);
        setTimeout(function () { location.reload(); }, 600);
      } catch (err) {
        var msg = err.message || 'Erro ao criar perfil.';
        if (msg.indexOf('function') !== -1 && msg.indexOf('does not exist') !== -1) {
          msg = 'Funcionalidade em implantação: a criação de perfil para identidade existente requer atualização do backend. Entre em contato com a equipe técnica.';
        }
        showAlert('Erro ao criar perfil: ' + msg, true);
        btn.disabled = false;
        btn.textContent = 'Criar Perfil de Comprador';
      }
    };

    var logoutBtn = document.getElementById('btn-cp-logout');
    if (logoutBtn) {
      logoutBtn.onclick = doLogout;
    }
  }

  function displayInitials(name) {
    var clean = String(name || '').trim();
    if (!clean) return '?';
    var parts = clean.split(/\s+/).filter(function (p) { return p.length > 0; });
    if (!parts.length) return '?';
    var first = parts[0].charAt(0);
    var second = parts.length > 1 ? parts[parts.length - 1].charAt(0) : '';
    return (first + second).toUpperCase();
  }

  // Rótulo embaixo do nome (decisão de Max, 14/12/2026): sem compra,
  // nada. "Participante Oficial" só com fato no backend, derivado das
  // fontes que a Minha Conta já carrega — pedido confirmado/parcial
  // (state.orders, já filtrado em loadOrders) ou credencial vinculada
  // não cancelada (state.voucherCreds, de bdc2027_my_credential; cobre
  // quem outra pessoa comprou e vinculou). Sem nova consulta.
  function isOfficialParticipant() {
    if (Array.isArray(state.orders) && state.orders.length > 0) return true;
    if (Array.isArray(state.voucherCreds)) {
      return state.voucherCreds.some(function (c) {
        return c && c.credential_state !== 'cancelled';
      });
    }
    return false;
  }

  function renderParticipantRole() {
    var sRole = document.getElementById('ca-sidebar-user-role');
    if (!sRole) return;
    if (isOfficialParticipant()) {
      sRole.textContent = 'Participante Oficial';
      sRole.hidden = false;
    } else {
      sRole.textContent = '';
      sRole.hidden = true;
    }
  }

  function renderHeaderUser() {
    var wrap = document.getElementById('ca-user-pill-wrap');
    if (wrap && state.user) {
      var email = state.user.email || 'Cliente';
      var shortName = state.nickname || (state.profile && state.profile.full_name) || email.split('@')[0];
      var fullName = (state.profile && state.profile.full_name) || shortName;
      var firstName = state.nickname ? state.nickname : shortName.split(' ')[0];
      var avatarHtml = state.avatarUrl 
        ? '<img class="ca-user-avatar ca-user-avatar-img" src="' + escapeHtml(state.avatarUrl) + '" alt="Foto do perfil">'
        : '<span class="ca-user-avatar">' + escapeHtml(displayInitials(fullName)) + '</span>';
      wrap.innerHTML = 
        '<div class="ca-user-pill">' +
          avatarHtml +
          '<span style="font-weight:700;">' + escapeHtml(firstName) + '</span>' +
          '<button type="button" class="ca-btn-logout" id="btn-ca-logout" title="Sair da conta">Sair</button>' +
        '</div>';

      var btnOut = document.getElementById('btn-ca-logout');
      if (btnOut) {
        btnOut.onclick = doLogout;
      }

      var notifBell = document.getElementById('ca-notif-bell');
      if (notifBell) {
        notifBell.hidden = false;
      }
    }

    // Sidebar desktop
    var sName = document.getElementById('ca-sidebar-user-name');
    if (sName && state.user) {
      var displayName = state.nickname || (state.profile && state.profile.full_name) || state.user.email.split('@')[0];
      var fullName = (state.profile && state.profile.full_name) || displayName;
      sName.textContent = displayName;
      var sAvatar = document.getElementById('ca-sidebar-avatar');
      if (sAvatar) {
        if (state.avatarUrl) {
          sAvatar.innerHTML = '<img class="ca-sidebar-avatar-img" src="' + escapeHtml(state.avatarUrl) + '" alt="Foto do perfil">';
        } else {
          sAvatar.textContent = displayInitials(fullName);
        }
      }
    }
    renderParticipantRole();

    var btnSideOut = document.getElementById('btn-ca-logout-sidebar');
    if (btnSideOut) {
      btnSideOut.onclick = doLogout;
    }

    var btnProfileLogout = document.getElementById('btn-ca-logout-profile');
    if (btnProfileLogout) {
      btnProfileLogout.onclick = doLogout;
    }

    // Drawer mobile - update avatar and nickname
    updateDrawerUser();
  }

  function updateDrawerUser() {
    var drawerAvatar = document.getElementById('ca-drawer-avatar');
    var drawerName = document.getElementById('ca-drawer-name');
    var drawerNickname = document.getElementById('ca-drawer-nickname');
    if (!drawerAvatar || !drawerName) return;

    var fullName = (state.profile && state.profile.full_name) || (state.user ? state.user.email.split('@')[0] : 'Participante');
    var displayName = state.nickname || fullName;

    if (state.avatarUrl) {
      drawerAvatar.innerHTML = '<img src="' + escapeHtml(state.avatarUrl) + '" alt="Foto do perfil" style="width:100%;height:100%;object-fit:cover;border-radius:50%;">';
    } else {
      drawerAvatar.textContent = displayInitials(fullName);
    }

    drawerName.textContent = displayName;
    if (drawerNickname) {
      drawerNickname.textContent = state.nickname ? fullName : '';
      drawerNickname.style.display = state.nickname ? 'block' : 'none';
    }
  }

  async function doLogout() {
    teardownMessagesLiveUpdates();
    var client = getClient();
    if (client) {
      try {
        await client.auth.signOut();
      } catch (e) {}
    }
    try {
      localStorage.removeItem('sb-dsiyqphktrpjohzpixyx-auth-token');
    } catch (e) {}
    location.reload();
  }

  // -----------------------------------------------------------
  // 4. MÓDULO 1: VISÃO GERAL (DASHBOARD UNIFICADO)
  // -----------------------------------------------------------

  /* -----------------------------------------------------------
     SUA ROTA (13/12/2026): a Visão Geral vira roteiro de bordo.
     Contagem viva até a chegada (14/05/2027, 10h30, horário de
     Brasília) e próximo passo derivado SÓ do estado real já
     carregado do backend — nada inventado, conta nova zerada.
     ----------------------------------------------------------- */
  var ROUTE_EVENT_AT = new Date('2027-05-14T10:30:00-03:00').getTime();
  var routeCountdownTimer = null;

  function routeCountdownParts(now) {
    var diff = Math.max(0, ROUTE_EVENT_AT - now);
    return {
      days: Math.floor(diff / 86400000),
      hours: Math.floor((diff % 86400000) / 3600000),
      minutes: Math.floor((diff % 3600000) / 60000),
      arrived: now >= ROUTE_EVENT_AT
    };
  }

  /* Progresso da rota (0 a 1): da compra real até a chegada.
     Antes da compra (ou sem compra) o barquinho fica no porto;
     no dia do evento ele atraca em Araçatiba. */
  function routeProgress(now, createdAt) {
    if (!isFinite(createdAt) || now <= createdAt) return 0;
    if (now >= ROUTE_EVENT_AT) return 1;
    if (ROUTE_EVENT_AT <= createdAt) return 1;
    return Math.max(0, Math.min(1, (now - createdAt) / (ROUTE_EVENT_AT - createdAt)));
  }

  /* Posiciona a escuna sobre o caminho pontilhado do SVG. */
  function positionRouteBoat(progress) {
    var path = document.getElementById('ca-route-path');
    var done = document.getElementById('ca-route-path-done');
    var boat = document.getElementById('ca-route-boat');
    var marker = document.getElementById('ca-route-marker');
    if (!path || !boat || typeof path.getTotalLength !== 'function') return;
    var len = path.getTotalLength();
    var at = Math.max(0, Math.min(1, progress)) * len;
    var point = path.getPointAtLength(at);
    var ahead = path.getPointAtLength(Math.min(len, at + 2));
    var angle = Math.atan2(ahead.y - point.y, ahead.x - point.x) * 180 / Math.PI;
    angle = Math.max(-12, Math.min(12, angle * 0.35));
    boat.setAttribute('transform', 'translate(' + point.x.toFixed(1) + ' ' + point.y.toFixed(1) + ') rotate(' + angle.toFixed(1) + ')');
    if (done) done.style.strokeDasharray = at.toFixed(1) + ' ' + len.toFixed(1);
    if (marker) {
      marker.setAttribute('x', Math.max(72, Math.min(560, point.x)).toFixed(1));
      marker.setAttribute('y', Math.max(24, point.y - 46).toFixed(1));
    }
  }

  function routeNextStep() {
    if (state.gatewayReturn && state.gatewayReturn.status === 'awaiting') {
      return { label: 'Acompanhar o pagamento', tab: 'orders' };
    }
    if (!state.orders.length) {
      return { label: 'Explorar pacotes', href: './index.html#formatos' };
    }
    var nextDue = null;
    Object.keys(state.paymentPlans || {}).forEach(function (orderId) {
      var plan = state.paymentPlans[orderId];
      var installments = (plan && Array.isArray(plan.installments)) ? plan.installments : [];
      installments.forEach(function (inst) {
        if (inst && inst.status === 'pending' && inst.payable !== false) {
          var due = inst.due_date ? String(inst.due_date) : '';
          if (!nextDue || (due && due < nextDue)) nextDue = due || nextDue;
        }
      });
    });
    var hasPartial = state.orders.some(function (o) { return o.status === 'partially_paid' || o.status === 'suspended'; });
    if (nextDue !== null || hasPartial) {
      return {
        label: 'Quitar a próxima parcela' + (nextDue ? ' · venc. ' + formatDateBR(nextDue) : ''),
        tab: 'orders'
      };
    }
    if (state.registrationEligible && state.registrationState === 'pending_submission') {
      return { label: 'Preencher a Ficha', tab: 'registration' };
    }
    var credReady = state.credential &&
      (state.credential.credential_state === 'ready' || state.credential.state === 'ready');
    if (credReady) return { label: 'Ver seu voucher', tab: 'vouchers' };
    return { label: 'Ver suas compras', tab: 'orders' };
  }

  function renderRoute(userName) {
    var headline = document.getElementById('ca-route-headline');
    if (!headline) return;
    var firstName = String(userName || '').trim().split(/\s+/)[0] || '';

    function tick() {
      var parts = routeCountdownParts(Date.now());
      var d = document.getElementById('ca-route-days');
      var h = document.getElementById('ca-route-hours');
      var m = document.getElementById('ca-route-minutes');
      if (d) d.textContent = parts.days;
      if (h) h.textContent = String(parts.hours).padStart(2, '0');
      if (m) m.textContent = String(parts.minutes).padStart(2, '0');
      if (parts.arrived) {
        headline.textContent = 'Você chegou a Araçatiba.';
      } else if (state.orders.length) {
        headline.innerHTML = 'Faltam <em>' + parts.days + (parts.days === 1 ? ' dia' : ' dias') +
          '</em> para zarpar' + (firstName ? ', ' + escapeHtml(firstName) : '') + '.';
      } else {
        headline.innerHTML = '<em>Araçatiba</em> te espera.';
      }
      var first = state.orders.length ? state.orders[0] : null;
      var boughtAt = first && first.created_at ? new Date(first.created_at).getTime() : NaN;
      positionRouteBoat(routeProgress(Date.now(), boughtAt));
    }
    tick();
    if (!routeCountdownTimer) {
      routeCountdownTimer = setInterval(tick, 30000);
    }

    var originNote = document.getElementById('ca-route-origin-note');
    var firstOrder = state.orders.length ? state.orders[0] : null;
    var createdAt = firstOrder && firstOrder.created_at ? new Date(firstOrder.created_at).getTime() : NaN;
    if (originNote) {
      originNote.textContent = isFinite(createdAt)
        ? 'compra em ' + formatDateBR(firstOrder.created_at)
        : 'sua conta';
    }

    var nextBtn = document.getElementById('ca-route-next-step');
    if (nextBtn) {
      var step = routeNextStep();
      nextBtn.textContent = step.label;
      nextBtn.onclick = function () {
        if (step.href) { window.location.href = step.href; return; }
        if (window.CUSTOMER_AREA && typeof window.CUSTOMER_AREA.switchTab === 'function') {
          window.CUSTOMER_AREA.switchTab(step.tab);
        }
      };
    }
  }

  function renderOverview() {
    var greeting = document.getElementById('ca-hero-greeting');
    var overviewGreeting = document.getElementById('ca-overview-greeting');
    var userName = (state.profile && state.profile.full_name) || (state.user ? state.user.email.split('@')[0] : 'Participante');
    
    if (greeting) greeting.textContent = 'Olá, ' + userName + '!';
    renderRoute(userName);

    // Atualiza contadores
    var mOrders = document.getElementById('metric-orders-count');
    var mRes = document.getElementById('metric-reservations-count');
    var mPart = document.getElementById('metric-participants-count');
    var mVouch = document.getElementById('metric-vouchers-count');

    if (mOrders) mOrders.textContent = state.orders.length;
    if (mRes) mRes.textContent = state.reservations.length;
    if (mPart) mPart.textContent = state.participants.length;
    if (mVouch) {
      var isReady = state.credential && (state.credential.credential_state === 'ready' || state.credential.state === 'ready');
      mVouch.textContent = isReady ? '1' : (state.orders.length > 0 ? 'Pendente' : '0');
    }

    // Status do evento na visão geral
    var statusWrap = document.getElementById('ca-overview-status-wrap');
    if (statusWrap) {
      /* Cartao-postal da hospedagem (Micro 5/7): a pousada aparece
         desde a venda (comprador, participante, acompanhante e Pix
         parcelado/suspenso). Antes de alocar: pousada + perfil +
         aguardando alocacao, sem nome do tipo como quarto. Depois:
         pousada + quarto, uma vez. Foto do quarto so alocado; antes,
         foto real da pousada quando o backend tem. */
      var firstRes = state.reservations.length > 0 ? state.reservations[0] : null;
      if (firstRes) {
        var res = firstRes;
        var photoUrl = lodgingPhotoUrl(res);
        var roomLine = lodgingRoomLine(res);
        statusWrap.innerHTML =
          '<article class="ca-postcard">' +
            (photoUrl
              ? '<div class="ca-postcard-photo"><img src="' + escapeHtml(photoUrl) + '" alt="" loading="lazy"></div>'
              : '') +
            '<div class="ca-postcard-body">' +
              '<p class="ca-postcard-status ' + lodgingStateClass(res) + '"><span class="ca-postcard-dot" aria-hidden="true"></span>' +
                escapeHtml(lodgingStateParts(res).join(' · ')) + '</p>' +
              '<h3 class="ca-postcard-inn">' + escapeHtml(res.inn_name || 'Pousada') + '</h3>' +
              '<p class="ca-postcard-room">' + escapeHtml(roomLine ? roomLine + ' · Araçatiba' : 'Araçatiba, Ilha Grande') + '</p>' +
              '<div class="ca-postcard-times">' +
                '<div><span>Check-in</span><strong>' + escapeHtml(formatDateBR(res.check_in_date)) + '</strong><small>sex · a partir das ' + escapeHtml(String(res.check_in_time || '11:00').replace(':00', 'h')) + '</small></div>' +
                '<div><span>Check-out</span><strong>' + escapeHtml(formatDateBR(res.check_out_date)) + '</strong><small>dom · até as ' + escapeHtml(String(res.check_out_time || '16:00').replace(':00', 'h')) + '</small></div>' +
              '</div>' +
              '<button type="button" class="ca-postcard-btn" onclick="window.CUSTOMER_AREA.switchTab(\'lodging\')">Ver hospedagem <span aria-hidden="true">→</span></button>' +
            '</div>' +
          '</article>';
      } else if (state.orders.length > 0) {
        statusWrap.innerHTML =
          '<div class="ca-status-card ca-status-card--pending">' +
            '<div class="ca-status-card-body">' +
              '<div class="ca-status-eyebrow ca-status-eyebrow--gold">Pagamento em andamento</div>' +
              '<div class="ca-status-title">Seu pedido está a caminho</div>' +
              '<div class="ca-status-desc">Aguardando validação do pagamento.' +
                '<details class="ca-info"><summary class="ca-info-btn" aria-label="Mais detalhes sobre a validação do pedido">i</summary>' +
                '<span class="ca-info-tip">Assim que a operadora financeira validar seu pagamento, sua acomodação e voucher serão ativados.</span></details>' +
              '</div>' +
            '</div>' +
            '<button type="button" class="btn-ca btn-ca-gold btn-ca-sm ca-status-card-btn" onclick="window.CUSTOMER_AREA.switchTab(\'orders\')">Ver Compras →</button>' +
          '</div>';
      } else {
        statusWrap.innerHTML =
          '<div class="ca-status-card ca-status-card--empty">' +
            '<div class="ca-status-card-body">' +
              '<div class="ca-status-eyebrow">Ainda sem pacote</div>' +
              '<div class="ca-status-title">Garanta sua vaga no Bachatas do Caribe 2027</div>' +
              '<div class="ca-status-desc">14 a 16 de maio de 2027 · Araçatiba, Ilha Grande.</div>' +
            '</div>' +
            '<a href="./index.html#formatos" class="btn-ca btn-ca-gold btn-ca-sm ca-status-card-btn">Explorar Pacotes →</a>' +
          '</div>';
      }
    }
  }

  // -----------------------------------------------------------
  // 5. MÓDULO 2: MINHAS COMPRAS (RPC bdc2027_customer_get_orders)
  // -----------------------------------------------------------
  async function loadOrders() {
    var client = getClient();
    var listContainer = document.getElementById('ca-orders-list');
    var badgeCount = document.getElementById('tab-badge-orders');
    try {
      var res = await client.rpc('bdc2027_customer_get_orders');
      if (res && res.error) throw new Error(res.error.message || 'Não foi possível consultar seus pedidos.');
      if (res.data && res.data.success) {
        var allOrders = res.data.orders || [];
        // Pedidos que aparecem: confirmados + parcialmente pagos
        // (Decisão 83: bdc2027_customer_get_orders já devolve
        // partially_paid; o filtro do frontend precisa deixar passar,
        // senão o cliente que pagou a 1ª parcela do Pix não vê o plano
        // nem o botão de pagar as próximas). Na Minha Conta só aparece
        // o que foi comprado de verdade — nunca histórico de tentativas.
        var completedOrders = allOrders.filter(function (o) {
          var status = String(o.status || '').toLowerCase();
          return status === 'confirmed' || status === 'paid' || status === 'partially_paid' || status === 'suspended';
        });
        state.orders = completedOrders;
        await loadExtraTargets();
        if (badgeCount) badgeCount.textContent = completedOrders.length;
        state.ordersLoaded = true;
        renderParticipantRole();
        updateRegistrationBadge();
        renderOrdersList(completedOrders);
        await loadPaymentPlans(completedOrders);
      }
    } catch (err) {
      console.error('Erro ao carregar compras:', err);
      if (listContainer) {
        listContainer.innerHTML = '<div class="ca-mc-orders-error" role="alert"><span class="ca-mc-status is-cancel"><i></i>Compras</span><h3>Não foi possível carregar.</h3><button type="button" onclick="window.CUSTOMER_AREA.retryOrders()">Tentar de novo</button></div>';
      }
    }
  }

  /* Continuar comprando (Max, 17/12/2026): alvos elegíveis vêm do
     servidor — comprador compra para as pessoas do pedido principal,
     participante vinculado só para si. Sem compra, lista vazia. */
  async function loadExtraTargets() {
    var client = getClient();
    try {
      var res = await client.rpc('bdc2027_my_extra_purchase_context');
      if (res && res.error) throw new Error(res.error.message || 'indisponível');
      state.extraTargets = (res.data && Array.isArray(res.data.targets)) ? res.data.targets : [];
    } catch (err) {
      state.extraTargets = [];
    }
    return state.extraTargets;
  }

  function extraTargetsForOrder(order) {
    return (state.extraTargets || []).filter(function (t) {
      return String(t.parent_order_id || '') === String(order.order_id || '');
    });
  }

  function startExtraPurchase(target) {
    if (!target || !window.BC_SALE_STATE || typeof window.BC_SALE_STATE.startExtraPurchase !== 'function') return;
    window.BC_SALE_STATE.startExtraPurchase(target);
    window.location.href = './adicionais.html?pacote=' + encodeURIComponent(target.package_code || '');
  }

  function continueBuying(parentOrderId) {
    var listed = {};
    (state.orders || []).forEach(function (o) { listed[String(o.order_id || '')] = true; });
    var targets = (state.extraTargets || []).filter(function (t) {
      if (!parentOrderId) return true;
      if (parentOrderId === 'orphan') return !listed[String(t.parent_order_id || '')];
      return String(t.parent_order_id || '') === String(parentOrderId);
    });
    if (!targets.length) return;
    if (targets.length === 1) { startExtraPurchase(targets[0]); return; }
    closeExtraTargetModal();
    var backdrop = document.createElement('div');
    backdrop.id = 'ca-extra-target-modal';
    backdrop.className = 'ca-modal-backdrop ca-extra-modal';
    backdrop.innerHTML =
      '<div class="ca-modal-card ca-extra-card" role="dialog" aria-modal="true" aria-labelledby="ca-extra-title">' +
        '<button type="button" class="ca-modal-close" aria-label="Fechar">×</button>' +
        '<span class="ca-extra-eyebrow">Continuar comprando</span>' +
        '<h3 class="ca-modal-title" id="ca-extra-title">Para quem?</h3>' +
        '<div class="ca-extra-choices">' +
          targets.map(function (t, i) {
            return '<button type="button" class="ca-extra-choice" data-extra-idx="' + i + '">' +
              '<span class="ca-extra-radio" aria-hidden="true"></span>' +
              '<span><b>' + escapeHtml(t.participant_name || 'Participante') + '</b>' +
              '<small>Pacote ' + escapeHtml(t.package_name || t.package_code || '') + '</small></span>' +
            '</button>';
          }).join('') +
        '</div>' +
      '</div>';
    document.body.appendChild(backdrop);
    backdrop.querySelector('.ca-modal-close').addEventListener('click', closeExtraTargetModal);
    backdrop.addEventListener('click', function (ev) { if (ev.target === backdrop) closeExtraTargetModal(); });
    backdrop.querySelectorAll('[data-extra-idx]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        startExtraPurchase(targets[Number(btn.getAttribute('data-extra-idx'))]);
      });
    });
    var first = backdrop.querySelector('.ca-extra-choice');
    if (first) first.focus();
  }

  function closeExtraTargetModal() {
    var el = document.getElementById('ca-extra-target-modal');
    if (el && el.parentNode) el.parentNode.removeChild(el);
  }

  function continueBuyingHtml(order) {
    var targets = !order ? (state.extraTargets || [])
      : (String(order.order_id) === 'orphan'
        ? (state.extraTargets || []).filter(function (t) {
            return !(state.orders || []).some(function (o) { return String(o.order_id || '') === String(t.parent_order_id || ''); });
          })
        : extraTargetsForOrder(order));
    if (!targets.length) return '';
    var arg = order ? "'" + escapeHtml(String(order.order_id)) + "'" : 'null';
    return '<div class="ca-mc-continue">' +
      '<button type="button" class="ca-mc-continue-btn" onclick="window.CUSTOMER_AREA.continueBuying(' + arg + ')">' +
        'Continuar comprando <span aria-hidden="true">→</span></button></div>';
  }

  async function loadPaymentPlans(orders) {
    var client = getClient();
    if (!client || typeof client.rpc !== 'function' || !orders || !orders.length) return;
    await Promise.all(orders.map(async function (order) {
      var orderId = order.order_id;
      if (!orderId) return;
      try {
        var res = await client.rpc(PAYMENT_FUNCTIONS.getPlan, { p_order_id: orderId });
        if (res && res.error) throw new Error(res.error.message || 'Não foi possível consultar o plano de pagamento.');
        state.paymentPlans[orderId] = res.data || null;
      } catch (err) {
        state.paymentPlans[orderId] = { error: err && err.message ? err.message : 'Não foi possível consultar o plano de pagamento.' };
      }
    }));
    renderOrdersList(state.orders);
  }

  function statusLabel(value) {
    var labels = {
      paid: 'Paga',
      pending: 'Pendente',
      overdue: 'Em atraso',
      refunded: 'Estornada',
      cancelled: 'Cancelada'
    };
    return labels[String(value || '').toLowerCase()] || String(value || 'Pendente');
  }

  /* Semântica CORRIGIDA (Decisão 82): para Pix, o que viaja na cobrança
     é a QUANTIDADE / as sequences — nunca `installments = sequence`
     (o número da parcela não é o número de parcelas da cobrança).
     Cartão: installments = nº total do plano (o gateway parcela).
     Pix: sequences = as próximas sequences pendentes a pagar. */
  function chargeDescriptor(plan, intent) {
    var configured = plan && plan.plan ? String(plan.plan.method || '').toLowerCase() : '';
    if (configured === 'card') {
      var count = Number(plan.plan.installments);
      if (!Number.isInteger(count) || count < 1 || count > 12) count = 1;
      return { method: 'card', installments: count };
    }
    var sequences = [];
    if (Array.isArray(intent)) {
      sequences = intent.map(function (it) { return Number(it && it.sequence); })
        .filter(function (n) { return Number.isInteger(n) && n >= 1; });
    } else {
      var sequence = Number(intent && intent.sequence);
      if (Number.isInteger(sequence) && sequence >= 1) sequences = [sequence];
    }
    if (!sequences.length) sequences = [1];
    return { method: 'pix', sequences: sequences };
  }

  /* Próximas parcelas pendentes do plano, em ordem de sequence. */
  function pendingInstallmentSequences(plan) {
    var list = (plan && Array.isArray(plan.installments)) ? plan.installments : [];
    return list
      .filter(function (inst) { return inst && inst.status === 'pending' && inst.payable !== false; })
      .map(function (inst) { return Number(inst.sequence); })
      .filter(function (n) { return Number.isInteger(n) && n >= 1; })
      .sort(function (a, b) { return a - b; });
  }

  /* Seletor de quantidade (Decisão 79/82): o cliente escolhe quantas
     parcelas pagar de uma vez — as N próximas pendentes. quantity <= 0
     ou maior que as que faltam = todas as que faltam. */
  function selectInstallmentSequences(plan, quantity) {
    var pending = pendingInstallmentSequences(plan);
    var q = Number(quantity);
    if (!Number.isInteger(q) || q < 1) return pending.slice();
    return pending.slice(0, q);
  }

  /* Corpo da cobrança de parcela posterior (?action=charge, Decisão 77):
     { nsu (novo, gerado na hora), kind: 'installment', order_id,
     sequences: [as N próximas pendentes] }. O valor (soma dessas
     parcelas) é calculado NO SERVIDOR. */
  function buildInstallmentChargeBody(orderId, sequences, nsu) {
    return {
      nsu: String(nsu || '').trim(),
      kind: 'installment',
      order_id: String(orderId || '').trim(),
      sequences: (Array.isArray(sequences) ? sequences : []).map(function (n) { return Number(n); })
    };
  }

  function generateInstallmentNsu() {
    try {
      if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
        return crypto.randomUUID();
      }
    } catch (e) {}
    return 'nsu-' + Date.now().toString(36) + '-' +
      Math.random().toString(36).slice(2, 10) + '-' +
      Math.random().toString(36).slice(2, 10);
  }

  function installmentChargeUrl(charge) {
    var gateway = charge && charge.gateway ? charge.gateway : {};
    var candidates = [
      charge && charge.checkoutUrl,
      charge && charge.checkout_url,
      charge && charge.url,
      gateway.checkoutUrl,
      gateway.checkout_url,
      gateway.url,
      gateway.link
    ];
    for (var i = 0; i < candidates.length; i++) {
      var value = String(candidates[i] || '');
      if (value.indexOf('https://') === 0) return value;
    }
    return null;
  }

  function paymentMethodLabel(plan, installments) {
    var method = String((plan && plan.plan && plan.plan.method) || '').toLowerCase();
    var count = installments.length || Number(plan && plan.plan && plan.plan.installments) || 1;
    if (method === 'card') return 'Cartão' + (count > 1 ? ' em ' + count + 'x' : '');
    if (method === 'pix') return count > 1 ? 'Pix parcelado' : 'Pix à vista';
    return count > 1 ? 'Parcelado' : 'Pagamento único';
  }

  function mergedInstallments(order, plan) {
    var bySequence = {};
    [order && order.installments, plan && plan.installments].forEach(function (list) {
      (Array.isArray(list) ? list : []).forEach(function (inst) {
        if (!inst) return;
        var sequence = Number(inst.sequence || 1);
        bySequence[sequence] = Object.assign({}, bySequence[sequence] || {}, inst, { sequence: sequence });
      });
    });
    return Object.keys(bySequence).map(function (key) { return bySequence[key]; })
      .sort(function (a, b) { return a.sequence - b.sequence; });
  }

  function paymentTimelineHtml(order, plan, installments) {
    if (!installments.length) return '';
    var nextSequence = null;
    installments.forEach(function (inst) {
      var status = String(inst.status || '').toLowerCase();
      if (nextSequence === null && (status === 'pending' || status === 'overdue')) nextSequence = inst.sequence;
    });
    var rows = installments.map(function (inst) {
      var status = String(inst.status || '').toLowerCase();
      var isPaid = status === 'paid';
      var isNext = inst.sequence === nextSequence;
      var stateClass = isPaid ? 'is-done' : (status === 'overdue' ? 'is-overdue' : (isNext ? 'is-now' : (status === 'cancelled' || status === 'refunded' ? 'is-muted' : '')));
      var suffix = isPaid ? ' · paga' : (status === 'overdue' ? ' · em atraso' : (isNext ? ' · próxima' : (status === 'cancelled' ? ' · cancelada' : (status === 'refunded' ? ' · estornada' : ''))));
      var paidDate = inst.paid_at || inst.paid_date || inst.payment_date;
      var detail = isPaid
        ? (paidDate ? formatDateBR(paidDate) : 'Pago')
        : (inst.due_date ? 'Vence ' + formatDateBR(inst.due_date) : statusLabel(inst.status));
      return '<div class="ca-mc-step ' + stateClass + '">' +
        '<span class="ca-mc-step-dot" aria-hidden="true"></span>' +
        '<div><b>Parcela ' + inst.sequence + ' de ' + installments.length + suffix + '</b>' +
        '<small>' + escapeHtml(detail) + '</small></div>' +
        '<span class="ca-mc-price">' + formatBRL(inst.amount) + '</span></div>';
    }).join('');
    return '<section class="ca-mc-timeline" aria-label="Pagamento"><h4>Pagamento</h4>' + rows + '</section>';
  }

  function togglePayQuantity(orderId, forceOpen) {
    var root = document.querySelector('[data-pay-qty-root="' + String(orderId) + '"]');
    if (!root) return false;
    var trigger = root.querySelector('.ca-mc-pay-qty-trigger');
    var list = root.querySelector('.ca-mc-pay-qty-list');
    var open = typeof forceOpen === 'boolean' ? forceOpen : list.hidden;
    list.hidden = !open;
    trigger.setAttribute('aria-expanded', open ? 'true' : 'false');
    root.classList.toggle('is-open', open);
    if (open) {
      var selected = list.querySelector('[aria-selected="true"]') || list.querySelector('.ca-mc-pay-qty-option');
      if (selected) selected.focus();
    }
    return open;
  }

  function choosePayQuantity(orderId, quantity, amount) {
    var root = document.querySelector('[data-pay-qty-root="' + String(orderId) + '"]');
    if (!root) return;
    var input = document.getElementById('ca-pay-qty-' + String(orderId));
    if (input) input.value = String(quantity);
    var label = root.querySelector('.ca-mc-pay-qty-value');
    if (label) label.textContent = quantity + (quantity === 1 ? ' parcela' : ' parcelas');
    root.querySelectorAll('.ca-mc-pay-qty-option').forEach(function (option) {
      var selected = Number(option.getAttribute('data-qty')) === Number(quantity);
      option.setAttribute('aria-selected', selected ? 'true' : 'false');
      option.classList.toggle('is-selected', selected);
    });
    var payButton = document.querySelector('[data-pay-selected="' + String(orderId) + '"]');
    if (payButton) payButton.textContent = 'Pagar ' + formatBRL(amount);
    togglePayQuantity(orderId, false);
    var trigger = root.querySelector('.ca-mc-pay-qty-trigger');
    if (trigger) trigger.focus();
  }

  function payQuantityKeydown(event, orderId) {
    var root = document.querySelector('[data-pay-qty-root="' + String(orderId) + '"]');
    if (!root) return;
    var options = Array.prototype.slice.call(root.querySelectorAll('.ca-mc-pay-qty-option'));
    var current = options.indexOf(document.activeElement);
    if (event.key === 'Escape') {
      event.preventDefault();
      togglePayQuantity(orderId, false);
      root.querySelector('.ca-mc-pay-qty-trigger').focus();
    } else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      var next = current < 0 ? 0 : (current + (event.key === 'ArrowDown' ? 1 : -1) + options.length) % options.length;
      if (options[next]) options[next].focus();
    }
  }

  function paymentPlanBlock(order) {
    var plan = state.paymentPlans[order.order_id];
    var installments = mergedInstallments(order, plan && !plan.error ? plan : null);
    if (!plan) {
      return '<div class="ca-mc-payment">' + paymentTimelineHtml(order, null, installments) +
        '<p class="ca-mc-payment-state" role="status">Consultando pagamento…</p></div>';
    }
    if (plan.error) {
      return '<div class="ca-mc-payment">' + paymentTimelineHtml(order, null, installments) +
        '<div class="ca-mc-payment-error" role="alert"><span>Não foi possível consultar o pagamento.</span>' +
        '<button type="button" onclick="window.CUSTOMER_AREA.retryOrders()">Tentar de novo</button></div></div>';
    }

    var pending = installments.filter(function (inst) {
      var st = String(inst.status || '').toLowerCase();
      return (st === 'pending' || st === 'failed') && inst.payable !== false;
    });
    var paidTotal = plan.paid_total != null ? Number(plan.paid_total)
      : installments.filter(function (i) { return i.status === 'paid'; })
          .reduce(function (sum, i) { return sum + Number(i.amount || 0); }, 0);
    var balance = plan.balance != null ? Number(plan.balance)
      : pending.reduce(function (sum, i) { return sum + Number(i.amount || 0); }, 0);
    var deadline = plan.deadline || (pending.length ? pending[pending.length - 1].due_date : null);
    var fourthFact = balance > 0
      ? '<div class="ca-mc-fact"><span>Quitar até</span><strong>' + (deadline ? formatDateBR(deadline) : '—') + '</strong></div>'
      : '<div class="ca-mc-fact"><span>Voucher</span><strong>Liberado</strong></div>';
    var facts = '<div class="ca-mc-facts">' +
      '<div class="ca-mc-fact"><span>Forma</span><strong>' + escapeHtml(paymentMethodLabel(plan, installments)) + '</strong></div>' +
      '<div class="ca-mc-fact"><span>Pago</span><strong>' + formatBRL(paidTotal) + '</strong></div>' +
      '<div class="ca-mc-fact"><span>Falta</span><strong' + (balance > 0 ? ' class="is-gold"' : '') + '>' + formatBRL(balance) + '</strong></div>' +
      fourthFact + '</div>';

    var actions = '';
    if (pending.length) {
      var running = 0;
      var amounts = pending.map(function (inst) { running += Number(inst.amount || 0); return running; });
      var options = amounts.map(function (amount, index) {
        var quantity = index + 1;
        return '<button type="button" role="option" aria-selected="' + (quantity === 1 ? 'true' : 'false') + '"' +
          ' class="ca-mc-pay-qty-option' + (quantity === 1 ? ' is-selected' : '') + '" data-qty="' + quantity + '"' +
          ' onclick="window.CUSTOMER_AREA.choosePayQuantity(\'' + order.order_id + '\',' + quantity + ',' + amount + ')"' +
          ' onkeydown="window.CUSTOMER_AREA.payQuantityKeydown(event,\'' + order.order_id + '\')">' +
          '<span>' + quantity + (quantity === 1 ? ' parcela' : ' parcelas') + '</span><strong>' + formatBRL(amount) + '</strong></button>';
      }).join('');
      actions = '<div class="ca-mc-pay-actions">' +
        '<div class="ca-mc-pay-field"><span id="ca-pay-qty-label-' + escapeHtml(String(order.order_id)) + '">Pagar agora</span>' +
          '<div class="ca-mc-pay-qty" data-pay-qty-root="' + escapeHtml(String(order.order_id)) + '">' +
            '<input type="hidden" id="ca-pay-qty-' + escapeHtml(String(order.order_id)) + '" value="1">' +
            '<button type="button" class="ca-mc-pay-qty-trigger" aria-haspopup="listbox" aria-expanded="false"' +
              ' aria-labelledby="ca-pay-qty-label-' + escapeHtml(String(order.order_id)) + '"' +
              ' onclick="window.CUSTOMER_AREA.togglePayQuantity(\'' + order.order_id + '\')"' +
              ' onkeydown="if(event.key===\'ArrowDown\'){event.preventDefault();window.CUSTOMER_AREA.togglePayQuantity(\'' + order.order_id + '\',true);}' +
              'else if(event.key===\'Escape\'){window.CUSTOMER_AREA.togglePayQuantity(\'' + order.order_id + '\',false);}"> ' +
              '<span class="ca-mc-pay-qty-value">1 parcela</span><span aria-hidden="true">⌄</span></button>' +
            '<div class="ca-mc-pay-qty-list" role="listbox" hidden>' + options + '</div>' +
          '</div></div>' +
        '<button type="button" class="ca-mc-pay-btn ca-pay-action" data-pay-selected="' + escapeHtml(String(order.order_id)) + '"' +
          ' onclick="window.CUSTOMER_AREA.requestInstallmentPayment(\'' + order.order_id + '\', Number(document.getElementById(\'ca-pay-qty-' + escapeHtml(String(order.order_id)) + '\').value), false)">Pagar ' + formatBRL(amounts[0]) + '</button>' +
        (pending.length > 1
          ? '<button type="button" class="ca-mc-pay-text ca-pay-action" onclick="window.CUSTOMER_AREA.requestInstallmentPayment(\'' + order.order_id + '\', null, true)">Quitar tudo · ' + formatBRL(balance) + '</button>'
          : '') +
      '</div>';
    }

    var suspended = order.status === 'suspended';
    return '<div class="ca-mc-payment">' +
      (suspended ? '<p class="ca-mc-payment-state is-suspended" role="alert">Venda suspensa · quite para liberar o voucher.</p>' : '') +
      facts + paymentTimelineHtml(order, plan, installments) + actions + '</div>';
  }

  /* Cobra as próximas parcelas de um pedido existente (Decisão 77).
     Corpo novo: { nsu (novo, gerado na hora), kind: 'installment',
     order_id, sequences }. A resposta NÃO é descartada: o chamador
     redireciona o cliente para a URL devolvida. */
  async function invokeInstallmentCharge(orderId, sequences) {
    var client = getClient();
    if (!client || !client.auth || typeof client.auth.getSession !== 'function') {
      throw new Error('Cliente de acesso indisponível para gerar a cobrança.');
    }
    var sessionRes = await client.auth.getSession();
    var token = sessionRes && sessionRes.data && sessionRes.data.session
      ? sessionRes.data.session.access_token
      : null;
    if (!token) throw new Error('Entre na sua conta para gerar a cobrança.');

    var base = String(global.SUPABASE_URL || '').replace(/\/$/, '');
    if (!base) throw new Error('Endereço do serviço de pagamento indisponível.');
    var nsu = generateInstallmentNsu();
    var response;
    try {
      response = await fetch(base + '/functions/v1/' + GATEWAY_CHARGE_FUNCTION + '?action=charge', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          apikey: String(global.SUPABASE_ANON_KEY || ''),
          Authorization: 'Bearer ' + token
        },
        body: JSON.stringify(buildInstallmentChargeBody(orderId, sequences, nsu))
      });
    } catch (err) {
      throw new Error('Não foi possível contatar o serviço de pagamento. Tente novamente.');
    }
    var text = await response.text();
    var data = null;
    try { data = text ? JSON.parse(text) : null; } catch (err) { data = null; }
    if (!response.ok || (data && data.error)) {
      if (data && data.code === 'INTEGRATION_NOT_CONFIGURED') {
        throw new Error('A cobrança online ainda está aguardando configuração oficial. Nenhuma cobrança foi criada.');
      }
      throw new Error((data && data.error) || 'O serviço de pagamento recusou a cobrança. Nenhuma cobrança foi confirmada.');
    }
    return data || {};
  }

  /* Paga as próximas parcelas por QUANTIDADE (Decisão 79/82).
     Assinatura nova: requestInstallmentPayment(orderId, quantity, payAll)
     — quantity = quantas das próximas pendentes pagar de uma vez;
     payAll = true quita o saldo integral (todas as que faltam).
     Gera UM link com a soma dessas parcelas e REDIRECIONA o cliente
     para o gateway (antes a resposta era descartada e nada abria). */
  async function requestInstallmentPayment(orderId, quantity, payAll) {
    if (PAYMENT_ACTION_BUSY) return false;
    PAYMENT_ACTION_BUSY = true;
    var buttons = document.querySelectorAll('.ca-pay-action');
    Array.prototype.forEach.call(buttons, function (btn) { btn.disabled = true; });
    try {
      var plan = state.paymentPlans[orderId] || null;
      var sequences = selectInstallmentSequences(plan, payAll === true ? null : quantity);
      if (!sequences.length) throw new Error('Não há parcelas pendentes para pagar neste pedido.');

      var client = getClient();
      if (!client || typeof client.rpc !== 'function') throw new Error('Cliente de acesso indisponível.');
      /* Intenção registrada por parcela (a RPC aceita uma sequence por
         vez); a cobrança única leva todas as sequences juntas. */
      var references = [];
      for (var s = 0; s < sequences.length; s++) {
        var res = await client.rpc(PAYMENT_FUNCTIONS.requestPayment, {
          p_order_id: orderId,
          p_sequence: sequences[s],
          p_pay_all: false
        });
        if (res && res.error) throw new Error(res.error.message || 'Não foi possível solicitar o pagamento.');
        var result = res.data || {};
        var intents = Array.isArray(result.intents) ? result.intents : [];
        intents.forEach(function (intent) {
          references.push(intent.reference || ('parcela ' + intent.sequence));
        });
      }
      if (!references.length) {
        references = sequences.map(function (n) { return 'parcela ' + n; });
      }

      if (!GATEWAY_CHARGES_ENABLED) {
        showToast('Solicitação registrada (' + references.join(', ') + '). A geração do link aguarda autorização para cobranças reais; nenhuma cobrança foi criada.', 'info');
        await loadPaymentPlans(state.orders);
        return false;
      }

      var charge = await invokeInstallmentCharge(orderId, sequences);
      var url = installmentChargeUrl(charge);
      if (!url) throw new Error('A cobrança não retornou uma URL segura de pagamento.');
      try {
        sessionStorage.setItem(GATEWAY_RETURN_STORAGE_KEY, String(charge.nsu || charge.orderNsu || ''));
      } catch (e) {}
      /* Redirecionamento não é confirmação: o status pago só vem do
         backend — o retorno do gateway volta para cá (Decisão 75). */
      global.location.assign(url);
      return true;
    } catch (err) {
      showToast((err && err.message) ? err.message : 'Não foi possível solicitar o pagamento.', 'error');
      return false;
    } finally {
      PAYMENT_ACTION_BUSY = false;
      Array.prototype.forEach.call(buttons, function (btn) { btn.disabled = false; });
    }
  }

  // -----------------------------------------------------------
  // 4B. RETORNO DO GATEWAY NA MINHA CONTA (Decisão 75)
  // O gateway devolve o cliente para cá (redirect_url) com order_nsu,
  // slug, capture_method e transaction_nsu na URL. Enquanto o webhook
  // não confirmar, a Minha Conta mostra "aguardando confirmação" —
  // nunca uma conta vazia. Os parâmetros da URL NUNCA liberam o
  // pedido sozinhos: só o paid: true do ?action=status (servidor).
  // -----------------------------------------------------------
  function parseGatewayReturnParams(search) {
    var query = String(search || '');
    if (query.charAt(0) === '?') query = query.slice(1);
    if (!query) return null;
    var params = {};
    query.split('&').forEach(function (pair) {
      var eq = pair.indexOf('=');
      if (eq < 0) return;
      var key = decodeURIComponent(pair.slice(0, eq).replace(/\+/g, ' '));
      var value = decodeURIComponent(pair.slice(eq + 1).replace(/\+/g, ' '));
      params[key] = value;
    });
    var nsu = String(params.order_nsu || params.nsu || '').trim();
    if (!nsu) return null;
    return {
      nsu: nsu,
      slug: String(params.slug || '').trim() || null,
      transaction_nsu: String(params.transaction_nsu || '').trim() || null,
      capture_method: String(params.capture_method || '').trim() || null
    };
  }

  async function requestGatewayStatus(nsu, extra) {
    if (!nsu) return null;
    var client = getClient();
    if (!client || !client.auth || typeof client.auth.getSession !== 'function') return null;
    var sessionRes = await client.auth.getSession();
    var token = sessionRes && sessionRes.data && sessionRes.data.session
      ? sessionRes.data.session.access_token
      : null;
    if (!token) return null;
    var base = String(global.SUPABASE_URL || '').replace(/\/$/, '');
    if (!base) return null;
    var body = { nsu: String(nsu) };
    if (extra) {
      if (extra.transaction_nsu) body.transaction_nsu = extra.transaction_nsu;
      if (extra.slug) body.slug = extra.slug;
    }
    try {
      var response = await fetch(base + '/functions/v1/' + GATEWAY_CHARGE_FUNCTION + '?action=status', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          apikey: String(global.SUPABASE_ANON_KEY || ''),
          Authorization: 'Bearer ' + token
        },
        body: JSON.stringify(body)
      });
      var text = await response.text();
      var data = null;
      try { data = text ? JSON.parse(text) : null; } catch (e) { data = null; }
      if (!response.ok) return null;
      return data || null;
    } catch (e) {
      return null;
    }
  }

  function gatewayReturnBannerHtml() {
    var ret = state.gatewayReturn;
    if (!ret || ret.status === 'paid') return '';
    var message = ret.status === 'failed'
      ? 'Pagamento não confirmado. Tente de novo pelo resumo.'
      : (ret.status === 'timeout' ? 'Ainda aguardando confirmação.' : 'Aguardando confirmação do pagamento.');
    return '<div class="ca-card ca-mc-banner" role="status" aria-live="polite">' +
      '<span class="ca-mc-status is-wait"><i></i>Pagamento</span>' +
      '<p>' + escapeHtml(message) + '</p></div>';
  }

  function clearGatewayReturnParams() {
    try {
      var url = new URL(window.location.href);
      ['order_nsu', 'nsu', 'slug', 'transaction_nsu', 'capture_method', 'receipt_url'].forEach(function (k) {
        url.searchParams.delete(k);
      });
      window.history.replaceState({}, '', url.pathname + url.search + url.hash);
    } catch (e) {}
    try { sessionStorage.removeItem(GATEWAY_RETURN_STORAGE_KEY); } catch (e) {}
  }

  async function pollGatewayReturn() {
    var ret = state.gatewayReturn;
    if (!ret || ret.status !== 'awaiting') return;
    for (var attempt = 0; attempt < GATEWAY_STATUS_MAX_ATTEMPTS; attempt++) {
      await new Promise(function (resolve) { setTimeout(resolve, GATEWAY_STATUS_POLL_MS); });
      ret = state.gatewayReturn;
      if (!ret || ret.status !== 'awaiting') return;
      ret.attempts = (ret.attempts || 0) + 1;
      var result = await requestGatewayStatus(ret.nsu, ret);
      if (result && result.paid === true) {
        ret.status = 'paid';
        state.gatewayReturn = ret;
        clearGatewayReturnParams();
        showToast('Pagamento confirmado! Seu pedido e seu voucher já estão disponíveis.', 'success');
        await Promise.all([loadOrders(), loadVouchers()]);
        renderOverview();
        return;
      }
      if (result && (result.status === 'payment_failed' || result.status === 'failed' || result.status === 'canceled')) {
        ret.status = 'failed';
        state.gatewayReturn = ret;
        if (state.ordersLoaded) renderOrdersList(state.orders);
        if (state.vouchersLoaded) renderVouchers(state.voucherCreds, state.voucherReady);
        return;
      }
      /* Sem resposta ou ainda não pago: continua consultando. */
    }
    ret = state.gatewayReturn;
    if (ret && ret.status === 'awaiting') {
      ret.status = 'timeout';
      state.gatewayReturn = ret;
      if (state.ordersLoaded) renderOrdersList(state.orders);
      if (state.vouchersLoaded) renderVouchers(state.voucherCreds, state.voucherReady);
    }
  }

  function handleGatewayReturn() {
    var fromUrl = null;
    try { fromUrl = parseGatewayReturnParams(window.location.search); } catch (e) { fromUrl = null; }
    var storedNsu = null;
    try { storedNsu = sessionStorage.getItem(GATEWAY_RETURN_STORAGE_KEY) || null; } catch (e) {}
    var found = fromUrl || (storedNsu ? { nsu: storedNsu, slug: null, transaction_nsu: null, capture_method: null } : null);
    if (!found) return;
    state.gatewayReturn = {
      nsu: found.nsu,
      slug: found.slug,
      transaction_nsu: found.transaction_nsu,
      capture_method: found.capture_method,
      status: 'awaiting',
      attempts: 0
    };
    state.gatewayReturnChecked = true;
    try { sessionStorage.setItem(GATEWAY_RETURN_STORAGE_KEY, String(found.nsu)); } catch (e) {}
    /* Primeira consulta imediata; se ainda não confirmou, o polling
       continua em intervalos curtos até confirmar ou até o limite. */
    requestGatewayStatus(found.nsu, found).then(function (result) {
      var ret = state.gatewayReturn;
      if (!ret || ret.status !== 'awaiting') return;
      if (result && result.paid === true) {
        ret.status = 'paid';
        state.gatewayReturn = ret;
        clearGatewayReturnParams();
        showToast('Pagamento confirmado! Seu pedido e seu voucher já estão disponíveis.', 'success');
        Promise.all([loadOrders(), loadVouchers()]).then(function () { renderOverview(); });
        return;
      }
      pollGatewayReturn();
    }).catch(function () {
      pollGatewayReturn();
    });
  }


  /* Vazio de quem nao comprou (Max, 14/12/2026): mosaico de
     tres fotos reais da escuna com a placa "YOU SHOULD BE
     HERE!", frase unica. Caminho a partir da Minha Conta
     (vendas-bc-2027/ -> ../img-videos/). */
  function emptyPhotoHtml(photos) {
    var imgs = photos.map(function (photo) {
      return '<img class="ca-photo-empty-img" src="' + photo + '" alt="" loading="lazy">';
    }).join('');
    return '<a class="ca-photo-empty-link" href="./index.html#formatos" ' +
        'aria-label="Você deveria estar aqui! Ver pacotes">' +
      '<section class="ca-photo-empty">' +
        '<div class="ca-photo-empty-grid" aria-hidden="true">' + imgs + '</div>' +
        '<div class="ca-photo-empty-shade" aria-hidden="true"></div>' +
        '<div class="ca-photo-empty-body">' +
          '<h3 class="ca-photo-empty-title">Você deveria estar aqui!</h3>' +
          '<span class="ca-photo-empty-rule" aria-hidden="true"></span>' +
          '<span class="ca-photo-empty-line">Ver pacotes ' +
            '<span class="ca-photo-empty-arrow" aria-hidden="true">→</span></span>' +
        '</div>' +
      '</section>' +
    '</a>';
  }

  function renderOrdersList(orders) {
    var c = document.getElementById('ca-orders-list');
    if (!c) return;

    if (!orders || orders.length === 0) {
      c.innerHTML =
        gatewayReturnBannerHtml() +
        continueBuyingHtml(null) +
        emptyPhotoHtml(['../img-videos/BC/fotos/2026/domingo/20260517_100807.jpg', '../img-videos/BC/fotos/2025/escuna/Bachatas%20do%20Caribe-669%20%28convert.io%29.jpg', '../img-videos/BC/fotos/2026/domingo/20260517_102553.jpg']);
      return;
    }

    var listedParents = {};
    orders.forEach(function (o) { listedParents[String(o.order_id || '')] = true; });
    var orphanTargets = (state.extraTargets || []).filter(function (t) {
      return !listedParents[String(t.parent_order_id || '')];
    });
    var orphanHtml = orphanTargets.length
      ? '<article class="ca-card ca-mc-card ca-mc-continue-card">' +
          '<span class="ca-mc-status is-ok"><i></i>Pacote confirmado</span>' +
          '<h3 class="ca-mc-order-name">Adicionais</h3>' +
          continueBuyingHtml({ order_id: 'orphan' }) + '</article>'
      : '';
    c.innerHTML = gatewayReturnBannerHtml() + orphanHtml + orders.map(function (order) {
      var isCompleted = order.status === 'confirmed' || order.status === 'paid';
      var isPartial = order.status === 'partially_paid';
      var isSuspended = order.status === 'suspended';
      var statusClass = isCompleted ? 'ok' : (isSuspended ? 'cancel' : (isPartial ? 'wait' : (order.status === 'cancelled' ? 'cancel' : 'wait')));
      var statusLabel = isCompleted ? 'Quitado' : (isSuspended ? 'Suspenso' : (isPartial ? 'Aguardando quitação' : (order.status === 'cancelled' ? 'Cancelado' : 'Aguardando pagamento')));

      // Nome do pacote em destaque: vem do item de pacote do pedido
      // ("Pacote Confort" / "Confort - 1 participante" viram "Confort").
      var isExtraOrder = String(order.purchase_kind || '') === 'extra';
      var packageItem = (order.items || []).filter(function (it) { return it.item_type === 'package' && it.description; })[0];
      var packageName = isExtraOrder ? 'Compra adicional' : (packageItem
        ? String(packageItem.description).replace(/^Pacote\s+/i, '').replace(/\s*-\s*\d+\s+participantes?$/i, '').trim()
        : 'Sua compra');
      var extraParticipant = isExtraOrder
        ? ((order.items || []).map(function (it) { return it.participant_name; }).filter(Boolean)[0] || '')
        : '';

      var itemsHtml = (order.items || []).map(function (it) {
        var qty = it.quantity || 1;
        var meta = it.item_type === 'package'
          ? qty + (qty === 1 ? ' ingresso' : ' ingressos') + ' · 14 a 16/05/2027'
          : (qty > 1 ? qty + ' unidades' : '');
        var price = Number(it.line_total) === 0 ? 'Sem extra' : formatBRL(it.line_total);
        return (
          '<div class="ca-mc-row">' +
            '<div><b>' + escapeHtml(it.description || 'Item da compra') + '</b>' +
            (meta ? '<small>' + escapeHtml(meta) + '</small>' : '') + '</div>' +
            '<span class="ca-mc-price">' + price + '</span>' +
          '</div>'
        );
      }).join('');

      return (
        '<article class="ca-card ca-mc-card">' +
          '<div class="ca-mc-order-top">' +
            '<div>' +
              '<span class="ca-mc-status is-' + statusClass + '"><i></i>' + statusLabel + '</span>' +
              '<h3 class="ca-mc-order-name">' + escapeHtml(packageName) + '</h3>' +
              '<div class="ca-mc-meta">Pedido ' + escapeHtml(order.order_code || 'BDC') + ' · ' + formatDateBR(order.created_at) + (extraParticipant ? ' · ' + escapeHtml(extraParticipant) : (order.buyer_name ? ' · ' + escapeHtml(order.buyer_name) : '')) + '</div>' +
            '</div>' +
            '<div class="ca-mc-total"><span>Total</span><strong>' + formatBRL(order.total) + '</strong></div>' +
          '</div>' +
          (itemsHtml ? '<div class="ca-mc-items">' + itemsHtml + '</div>' : '') +
          paymentPlanBlock(order) +
          roomShareSummaryHtml(order) +
          (isExtraOrder || isSuspended ? '' : continueBuyingHtml(order)) +
        '</article>'
      );
    }).join('');
  }

  // -----------------------------------------------------------
  // 5B. QUARTO COMPARTILHADO — MINHA CONTA (§6.5 do design)
  // Compradora: código para compartilhar (apos a quitacao) e
  // acompanhantes com estado. Acompanhante: o voucher
  // mostra a pousada e o quarto da compradora (ver renderVouchers).
  // Fonte única: bdc2027_my_room_shares(). Sem dados, nada é exibido.
  // -----------------------------------------------------------
  async function loadRoomShares() {
    var client = getClient();
    try {
      if (!client || typeof client.rpc !== 'function') return;
      var res = await client.rpc('bdc2027_my_room_shares');
      if (res && res.error) throw new Error(res.error.message || 'RPC indisponível.');
      var data = (res && res.data) || {};
      state.roomShares = {
        as_buyer: Array.isArray(data.as_buyer) ? data.as_buyer : [],
        as_companion: Array.isArray(data.as_companion) ? data.as_companion : []
      };
    } catch (err) {
      // RPC em construção em paralelo ou sem quarto compartilhado: o Minha
      // Conta segue idêntico a hoje; nada é exibido e nada trava.
      console.warn('Quarto compartilhado indisponível:', err);
      state.roomShares = { as_buyer: [], as_companion: [] };
    }
    state.roomSharesLoaded = true;
    // Os módulos de compras e vouchers podem já ter renderizado antes da
    // RPC responder; redesenha só o que já estava carregado.
    if (state.ordersLoaded) renderOrdersList(state.orders);
    if (state.vouchersLoaded) renderVouchers(state.voucherCreds, state.voucherReady);
    renderReservationsList(state.reservations || []);
    renderOverview();
    renderItinerary();
  }

  /* Casa do codigo do quarto (13/12/2026) + Micro 5/7: codigo e
     acompanhantes moram na aba Hospedagem; Compras mantem so o resumo
     curto. O casamento e por reservation_id/order_id, nunca pelo
     nome da pousada/quarto. Codigo so apos a quitacao: antes, o
     servidor nem entrega o codigo e a tela mostra o estado curto. */
  function roomShareForOrder(order) {
    if (!state.roomShares || !Array.isArray(state.roomShares.as_buyer)) return null;
    var orderId = String(order && order.order_id || '');
    if (!orderId) return null;
    for (var i = 0; i < state.roomShares.as_buyer.length; i++) {
      if (String(state.roomShares.as_buyer[i].order_id || '') === orderId) {
        return state.roomShares.as_buyer[i];
      }
    }
    return null;
  }

  function roomShareForReservation(res) {
    if (!state.roomShares || !Array.isArray(state.roomShares.as_buyer)) return null;
    var reservationId = String(res && res.reservation_id || '');
    if (!reservationId) return null;
    var list = state.roomShares.as_buyer;
    for (var i = 0; i < list.length; i++) {
      if (String(list[i].reservation_id || '') === reservationId) return list[i];
    }
    return null;
  }

  function roomShareCodeAvailable(share) {
    return !!(share && share.code_available && share.code);
  }

  function roomShareSummaryHtml(order) {
    var share = roomShareForOrder(order);
    if (!share) return '';
    var count = (share.companions || []).length;
    var countLabel = count === 0 ? 'Nenhum acompanhante declarado'
      : (count === 1 ? '1 acompanhante' : count + ' acompanhantes');
    var available = roomShareCodeAvailable(share);
    return (
      '<div class="ca-mc-room-summary">' +
        '<div><span class="ca-mc-room-summary-label">Código do quarto</span>' +
        (available
          ? '<strong class="ca-mc-room-summary-code">' + escapeHtml(share.code) + '</strong>'
          : '<strong class="ca-mc-room-summary-code is-held">' +
            (share.payment_state === 'suspenso' ? 'Suspenso' : 'Libera na quitação') + '</strong>') +
        '<small>' + escapeHtml(countLabel) + '</small></div>' +
        '<button type="button" class="ca-mc-room-summary-btn" onclick="window.CUSTOMER_AREA.switchTab(\'lodging\')">Ver na Hospedagem <span aria-hidden="true">→</span></button>' +
      '</div>'
    );
  }

  function roomShareBuyerHtml(share) {
    if (!share) return '';
    var available = roomShareCodeAvailable(share);

    var companionsHtml = (share.companions || []).map(function (cp) {
      var isLinked = String(cp.status || '').toLowerCase() === 'linked';
      var statusLabel = isLinked ? 'Vinculado' : 'Aguardando compra';
      var statusClass = isLinked ? 'is-ok' : 'is-wait';
      var inputId = 'rs-email-' + String(cp.id || '').replace(/[^A-Za-z0-9_-]/g, '');
      var fixHtml = '';
      if (!isLinked && cp.id) {
        fixHtml =
          '<div class="ca-lodg-comp-fix">' +
            '<input type="email" id="' + inputId + '" class="ca-input ca-lodg-input" value="' + escapeHtml(cp.email || '') + '" placeholder="E-mail do acompanhante" aria-label="E-mail de ' + escapeHtml(cp.full_name || 'acompanhante') + '">' +
            '<button type="button" class="ca-lodg-text-btn" onclick="window.CUSTOMER_AREA.updateRoomCompanionEmail(\'' + escapeHtml(cp.id) + '\')">Salvar e-mail</button>' +
          '</div>' +
          '<div id="rs-msg-' + escapeHtml(cp.id) + '" class="ca-lodg-msg" role="status"></div>' +
          '<p class="ca-lodg-note">' + (available
            ? 'Se o e-mail estiver errado, o acompanhante não consegue usar o código. Corrija aqui.'
            : 'Se o e-mail estiver errado, corrija aqui.') + '</p>';
      } else if (isLinked && cp.linked_order_code) {
        fixHtml = '<p class="ca-lodg-note">Pedido vinculado: ' + escapeHtml(cp.linked_order_code) + '</p>';
      }
      return (
        '<div class="ca-lodg-comp">' +
          '<div class="ca-lodg-comp-row">' +
            '<div><b>' + escapeHtml(cp.full_name || 'Acompanhante') + '</b>' +
            '<small>' + escapeHtml(cp.email || '—') + (cp.phone ? ' · ' + escapeHtml(cp.phone) : '') + '</small></div>' +
            '<span class="ca-lodg-dot ' + statusClass + '"><i></i>' + statusLabel + '</span>' +
          '</div>' + fixHtml +
        '</div>'
      );
    }).join('');

    var shareTitle = String(share.booking_mode || '').toLowerCase() === 'shared' ? 'Coletivo' : 'Privativo';
    var shareCancelled = String(share.order_status || '').toLowerCase() === 'cancelled';

    var declaration = (share.declaration && typeof share.declaration === 'object') ? share.declaration : null;
    var declarationMode = declaration ? String(declaration.mode || '').toLowerCase() : '';
    var companionsCount = (share.companions || []).length;
    var declarationLabel = 'Não declarado';
    var declarationClass = 'is-wait';
    if (companionsCount > 0 || declarationMode === 'companions') {
      declarationLabel = 'Acompanhantes declarados';
      declarationClass = 'is-ok';
    } else if (declarationMode === 'solo') {
      declarationLabel = 'Somente você';
      declarationClass = 'is-muted';
    }

    var remainingVagas = (share.remaining_vagas == null || isNaN(Number(share.remaining_vagas))) ? null : Number(share.remaining_vagas);
    var roomCapacity = (share.room_capacity == null || isNaN(Number(share.room_capacity))) ? null : Number(share.room_capacity);
    var vagasHtml = (share.allocation_state === 'alocado' && remainingVagas != null)
      ? '<span class="ca-lodg-vagas">' + (remainingVagas === 1 ? '1 vaga restante' : remainingVagas + ' vagas restantes') +
        (roomCapacity != null ? ' de ' + roomCapacity : '') + '</span>'
      : '';

    var declarationRemaining = (share.declaration_remaining == null || isNaN(Number(share.declaration_remaining)))
      ? remainingVagas : Number(share.declaration_remaining);
    var addFormHtml = '';
    if (available && !shareCancelled && declarationRemaining != null && declarationRemaining > 0) {
      var addKey = String(share.reservation_id || share.order_code || '').replace(/[^A-Za-z0-9_-]/g, '');
      addFormHtml =
        '<div class="ca-lodg-add">' +
          '<h4 class="ca-lodg-sec-title">Adicionar acompanhante</h4>' +
          '<div class="ca-lodg-add-fields">' +
            '<input type="text" id="rs-add-name-' + addKey + '" class="ca-input ca-lodg-input" placeholder="Nome completo" aria-label="Nome do acompanhante" autocomplete="name">' +
            '<input type="tel" id="rs-add-phone-' + addKey + '" class="ca-input ca-lodg-input" placeholder="Celular" aria-label="Celular do acompanhante" autocomplete="tel">' +
            '<input type="email" id="rs-add-email-' + addKey + '" class="ca-input ca-lodg-input" placeholder="E-mail" aria-label="E-mail do acompanhante" autocomplete="email">' +
          '</div>' +
          '<button type="button" id="rs-add-btn-' + addKey + '" class="ca-lodg-cta" onclick="window.CUSTOMER_AREA.addRoomCompanion(\'' + escapeHtml(share.code) + '\', \'' + addKey + '\')">Adicionar acompanhante</button>' +
          '<span id="rs-add-msg-' + addKey + '" class="ca-lodg-msg" role="status"></span>' +
        '</div>';
    }
    var codeHtml = available
      ? '<div class="ca-lodg-code">' +
          '<div><span>Código do quarto · ' + shareTitle + '</span>' +
          '<strong>' + escapeHtml(share.code) + '</strong></div>' +
          '<button type="button" class="ca-lodg-copy" onclick="window.CUSTOMER_AREA.copyRoomShareCode(\'' + escapeHtml(share.code) + '\')">Copiar código</button>' +
        '</div>' +
        '<p class="ca-lodg-note">Compartilhe com quem vai dividir o quarto. Sem o código, o quarto não é validado para o acompanhante.</p>'
      : '<div class="ca-lodg-code is-held">' +
          '<div><span>Código do quarto · ' + shareTitle + '</span>' +
          '<strong>' + (shareCancelled ? 'Cancelado'
            : (share.payment_state === 'suspenso' ? 'Suspenso · libera na quitação' : 'Libera na quitação')) + '</strong></div>' +
        '</div>';
    return (
      '<div class="ca-lodg-share">' +
        codeHtml +
        '<div class="ca-lodg-sec">' +
          '<h4 class="ca-lodg-sec-title">Quem divide com você</h4>' +
          '<div class="ca-lodg-decl"><span class="ca-lodg-dot ' + declarationClass + '"><i></i>' + declarationLabel + '</span>' + vagasHtml + '</div>' +
          (companionsHtml || (declarationMode === 'solo' ? '' : '<p class="ca-lodg-note">Nenhum acompanhante declarado neste quarto.</p>')) +
        '</div>' +
        addFormHtml +
      '</div>'
    );
  }

  function roomShareCompanionBanner() {
    if (!state.roomShares || !Array.isArray(state.roomShares.as_companion) || !state.roomShares.as_companion.length) return '';
    var itemsHtml = state.roomShares.as_companion.map(function (s) {
      var isLinked = String(s.status || '').toLowerCase() === 'linked';
      var roomBit = s.allocation_state === 'alocado' && s.unit_label
        ? (/^quarto\b/i.test(s.unit_label) ? s.unit_label : 'Quarto ' + s.unit_label)
        : 'Aguardando alocação';
      var profile = lodgingProfileLabel(s.profile);
      return (
        '<div class="ca-vch-shared-row">' +
          '<div><strong>' + escapeHtml(s.inn_name || 'Pousada') + ' · ' + escapeHtml(roomBit) + '</strong>' +
          '<span>Você divide este quarto com ' + escapeHtml(s.buyer_name || 'a compradora') +
            (profile ? ' · Perfil ' + escapeHtml(profile) : '') +
            (s.order_code ? ' · Pedido ' + escapeHtml(s.order_code) : '') + '.</span></div>' +
          (isLinked ? '<p class="ca-vch-status is-ok"><i aria-hidden="true"></i>Vínculo confirmado</p>' : '') +
        '</div>'
      );
    }).join('');
    return (
      '<section class="ca-vch-card ca-vch-shared">' +
        '<span class="ca-vch-eyebrow">Quarto compartilhado</span>' +
        '<h3 class="ca-vch-claim-title">Sua hospedagem é o quarto da compradora</h3>' +
        itemsHtml +
        '<p class="ca-vch-note">No check-in, apresente o seu próprio voucher.</p>' +
      '</section>'
    );
  }

  function companionShareForCredential(cred) {
    if (!state.roomShares || !Array.isArray(state.roomShares.as_companion)) return null;
    var list = state.roomShares.as_companion;
    for (var i = 0; i < list.length; i++) {
      if (cred && cred.participant_id && list[i].my_participant_id &&
          String(list[i].my_participant_id) === String(cred.participant_id)) return list[i];
      if (cred && cred.order_id && list[i].order_id &&
          String(list[i].order_id) === String(cred.order_id)) return list[i];
    }
    return null;
  }

  function copyRoomShareCode(code) {
    if (!code) return;
    function done() { showToast('Código do quarto copiado.', 'success'); }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(code).then(done, function () {
        fallbackCopy(code);
        done();
      });
    } else {
      fallbackCopy(code);
      done();
    }
  }

  function fallbackCopy(text) {
    try {
      var ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      ta.remove();
    } catch (e) {}
  }

  // §6.5 do design: correção do e-mail de um acompanhante ainda aguardando.
  // Só 'invited' tem o controle na tela; vinculado não tem correção.
  async function updateRoomCompanionEmail(companionId) {
    var inputId = 'rs-email-' + String(companionId || '').replace(/[^A-Za-z0-9_-]/g, '');
    var msgEl = document.getElementById('rs-msg-' + companionId);
    var input = document.getElementById(inputId);
    var email = input ? String(input.value || '').trim().toLowerCase() : '';
    function say(text, isError) {
      if (msgEl) {
        msgEl.textContent = text;
        msgEl.className = 'ca-voucher-claim-msg ' + (isError ? 'is-error' : 'is-ok');
      }
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      say('Informe um e-mail válido.', true);
      return;
    }
    var client = getClient();
    if (!client || typeof client.rpc !== 'function') {
      say('Não foi possível corrigir agora. Tente novamente mais tarde.', true);
      return;
    }
    try {
      var res = await client.rpc('bdc2027_update_room_companion_email', {
        p_companion_id: companionId,
        p_email: email
      });
      if (res && res.error) throw new Error(res.error.message || 'Não foi possível corrigir o e-mail.');
      var data = (res && res.data) || {};
      if (data.ok === false) {
        say(roomCompanionEmailErrorMessage(data.error_code), true);
        return;
      }
      if (data.ok !== true) throw new Error('Resposta inesperada do servidor.');
      say('E-mail corrigido. O acompanhante já pode usar o código com este e-mail.', false);
      showToast('E-mail do acompanhante corrigido.', 'success');
      await loadRoomShares();
    } catch (err) {
      console.warn('Correção de e-mail do acompanhante falhou:', err);
      say('Não foi possível corrigir o e-mail agora. Tente novamente mais tarde.', true);
    }
  }

  function roomCompanionEmailErrorMessage(errorCode) {
    var code = String(errorCode || '').toUpperCase();
    if (code.indexOf('DUPLICATE') !== -1 || code.indexOf('EMAIL') !== -1 && code.indexOf('EXISTS') !== -1) {
      return 'Este e-mail já está na lista deste quarto. Use outro e-mail.';
    }
    if (code.indexOf('LINKED') !== -1 || code.indexOf('ALREADY') !== -1) {
      return 'Este acompanhante já vinculou o quarto — o e-mail não pode mais ser corrigido.';
    }
    if (code.indexOf('NOT_INVITED') !== -1 || code.indexOf('INVALID_STATUS') !== -1 || code.indexOf('NOT_FOUND') !== -1) {
      return 'Só é possível corrigir o e-mail enquanto o acompanhante está aguardando.';
    }
    if (code.indexOf('NOT_OWNER') !== -1 || code.indexOf('FORBIDDEN') !== -1) {
      return 'Só a compradora do quarto pode corrigir este e-mail.';
    }
    return 'Não foi possível corrigir o e-mail. Confira o e-mail e tente de novo.';
  }

  // Decisão 2 (12/12/2026): adicionar acompanhante depois, na Minha
  // Conta. Capacidade, e-mail único, convite e auditoria são do
  // servidor (bdc2027_add_room_companion); aqui só a conferência básica
  // dos campos e a mensagem curta de cada recusa.
  async function addRoomCompanion(code, key) {
    var safeKey = String(key || '').replace(/[^A-Za-z0-9_-]/g, '');
    var nameInput = document.getElementById('rs-add-name-' + safeKey);
    var phoneInput = document.getElementById('rs-add-phone-' + safeKey);
    var emailInput = document.getElementById('rs-add-email-' + safeKey);
    var btn = document.getElementById('rs-add-btn-' + safeKey);
    var msgEl = document.getElementById('rs-add-msg-' + safeKey);
    var fullName = nameInput ? String(nameInput.value || '').trim() : '';
    var phone = phoneInput ? String(phoneInput.value || '').trim() : '';
    var email = emailInput ? String(emailInput.value || '').trim().toLowerCase() : '';
    function say(text, isError) {
      if (msgEl) {
        msgEl.textContent = text;
        msgEl.className = 'ca-voucher-claim-msg ' + (isError ? 'is-error' : 'is-ok');
      }
    }
    if (!fullName) { say('Informe o nome do acompanhante.', true); return; }
    if (phone.replace(/\D/g, '').length < 8) { say('Informe o celular do acompanhante.', true); return; }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { say('Informe um e-mail válido.', true); return; }
    var client = getClient();
    if (!client || typeof client.rpc !== 'function') {
      say('Não foi possível adicionar agora. Tente novamente mais tarde.', true);
      return;
    }
    if (btn) { btn.disabled = true; btn.textContent = 'Adicionando…'; }
    try {
      var res = await client.rpc('bdc2027_add_room_companion', {
        p_code: code,
        p_full_name: fullName,
        p_phone: phone,
        p_email: email
      });
      if (res && res.error) throw new Error(res.error.message || 'Não foi possível adicionar o acompanhante.');
      var data = (res && res.data) || {};
      if (data.ok === false) {
        var errorText = addRoomCompanionErrorMessage(data.error_code, data.remaining_vagas);
        say(errorText, true);
        if (btn) { btn.disabled = false; btn.textContent = 'Adicionar acompanhante'; }
        // Quarto lotou no servidor: recarrega o cartão para vagas e
        // formulário mostrarem o estado real (o aviso fica no toast).
        if (String(data.error_code || '').toUpperCase() === 'ROOM_FULL') {
          showToast(errorText, 'error');
          await loadRoomShares();
        }
        return;
      }
      if (data.ok !== true) throw new Error('Resposta inesperada do servidor.');
      if (nameInput) nameInput.value = '';
      if (phoneInput) phoneInput.value = '';
      if (emailInput) emailInput.value = '';
      say('Acompanhante adicionado. Convite enviado.', false);
      showToast('Acompanhante adicionado. Convite enviado.', 'success');
      // Mesma fonte do cartão: lista, declaração e vagas atualizadas.
      await loadRoomShares();
    } catch (err) {
      console.warn('Adicionar acompanhante falhou:', err);
      say('Não foi possível adicionar agora. Tente novamente mais tarde.', true);
      if (btn) { btn.disabled = false; btn.textContent = 'Adicionar acompanhante'; }
    }
  }

  function addRoomCompanionErrorMessage(errorCode, remainingVagas) {
    var code = String(errorCode || '').toUpperCase();
    if (code === 'NOT_OWNER') return 'Só a compradora do quarto pode adicionar acompanhantes.';
    if (code === 'CODE_NOT_FOUND') return 'Código do quarto não encontrado.';
    if (code === 'RESERVATION_NOT_CONFIRMED') return 'A reserva ainda não está confirmada.';
    if (code === 'INVALID_INPUT') return 'Confira nome, celular e e-mail e tente de novo.';
    if (code === 'EMAIL_DUPLICATE') return 'Este e-mail já está neste quarto.';
    if (code === 'ROOM_FULL') {
      var remaining = (remainingVagas == null || isNaN(Number(remainingVagas))) ? null : Number(remainingVagas);
      if (remaining != null && remaining > 0) {
        return remaining === 1 ? 'Resta 1 vaga neste quarto.' : 'Restam ' + remaining + ' vagas neste quarto.';
      }
      return 'Este quarto já está completo.';
    }
    return 'Não foi possível adicionar o acompanhante. Tente de novo.';
  }

  // -----------------------------------------------------------
  // 6. MÓDULO 3: MINHA HOSPEDAGEM & RESERVAS (RPCs 3, 5, 6, 7)
  // -----------------------------------------------------------
  async function loadReservations() {
    var client = getClient();
    var listContainer = document.getElementById('ca-reservations-list');
    var badgeCount = document.getElementById('tab-badge-reservations');
    var badgeLodging = document.getElementById('tab-badge-lodging');
    try {
      var res = await client.rpc('bdc2027_customer_get_reservations');
      if (res && res.error) throw new Error(res.error.message || 'Erro ao carregar reservas.');
      if (!res.data || !res.data.success) throw new Error('Erro ao carregar reservas.');
      state.reservations = res.data.reservations || [];
      if (badgeCount) badgeCount.textContent = state.reservations.length;
      if (badgeLodging) badgeLodging.textContent = state.reservations.length;
      renderReservationsList(state.reservations);
      renderOverview();
      renderItinerary();
    } catch (err) {
      console.error('Erro ao carregar reservas:', err);
      if (listContainer) {
        /* Erro (micro 4): padrao unico, sem emoji/inline/jargao. */
        listContainer.innerHTML =
          '<section class="ca-lodg-empty is-error" role="alert">' +
            '<p class="ca-lodg-dot is-wait"><i></i>Não foi possível carregar</p>' +
            '<h3>Sua hospedagem não abriu agora.</h3>' +
            '<p>Confira sua conexão e tente de novo em instantes.</p>' +
            '<button type="button" class="ca-lodg-empty-cta" onclick="window.CUSTOMER_AREA.loadReservations()">Tentar novamente</button>' +
          '</section>';
      }
    }
  }

  function renderReservationsList(reservations) {
    var c = document.getElementById('ca-reservations-list');
    if (!c) return;

    if (!reservations || reservations.length === 0) {
      /* Vazio (micro 4): padrao unico, sem emoji. */
      c.innerHTML = emptyPhotoHtml(['../img-videos/BC/fotos/2025/escuna/Bachatas%20do%20Caribe-815%20%28convert.io%29.jpg', '../img-videos/BC/fotos/2025/escuna/Bachatas%20do%20Caribe-846%20%28convert.io%29.jpg', '../img-videos/BC/fotos/2026/domingo/20260517_104000.jpg']);
      return;
    }

    c.innerHTML = reservations.map(function (res) {
      /* Cartao-postal premium + Micro 5/7: antes de alocar, pousada
         + perfil + aguardando alocacao (e aguardando quitacao ou
         suspenso no Pix parcelado), sem nome do tipo como quarto e
         sem foto do tipo. Depois de alocar, pousada + quarto uma
         vez. Sem endereco, status ponto + texto, sem pilula. */
      var statusClass = lodgingStateClass(res);
      var statusLabel = lodgingStateParts(res).join(' · ');
      var photoUrl = lodgingPhotoUrl(res);
      var roomLine = lodgingRoomLine(res);
      function shortDay(dateStr) {
        var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(dateStr || ''));
        if (!m) return formatDateBR(dateStr);
        var days = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];
        var d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
        return days[d.getUTCDay()] + ' ' + m[3] + '/' + m[2];
      }
      function shortHour(timeStr, fallback) {
        var t = String(timeStr || fallback);
        return t.replace(/:00$/, 'h').replace(/^(\d{1,2}):(\d{2})$/, '$1h$2');
      }

      var payState = lodgingPaymentState(res);
      var guestStatus = payState === 'suspenso' ? 'Suspenso'
        : (payState === 'aguardando_quitacao' ? 'Aguardando quitação' : 'Confirmado');
      var guestStatusClass = payState === 'suspenso' ? 'is-cancel'
        : (payState === 'aguardando_quitacao' ? 'is-wait' : 'is-ok');
      var guestsHtml = (res.guests || []).map(function (g) {
        var guestRole = (g.isHolder || g.is_holder) ? 'Titular da reserva'
          : (g.is_companion ? 'Acompanhante do quarto' : 'Na reserva');
        return (
          '<div class="ca-lodg-guest-row">' +
            '<div><b>' + escapeHtml(g.full_name || g.name || 'Hóspede') + '</b>' +
            '<small>' + guestRole + '</small></div>' +
            '<span class="ca-lodg-dot ' + guestStatusClass + '"><i></i>' + guestStatus + '</span>' +
          '</div>'
        );
      }).join('');

      var exchangeBannerHtml = '';
      if (res.active_exchange) {
        var ex = res.active_exchange;
        var exStatusClass = ex.state === 'approved' ? 'approved' : (ex.state === 'executed' ? 'executed' : (ex.state === 'rejected' ? 'rejected' : 'pending'));
        var exStatusLabel = ex.state === 'approved' ? 'Solicitação aprovada · aguardando execução' :
                            (ex.state === 'executed' ? 'Troca de quarto concluída' :
                            (ex.state === 'rejected' ? 'Solicitação não aprovada' : 'Solicitação de troca em análise'));
        exchangeBannerHtml =
          '<section class="ca-lodg-exchange ca-lodg-exchange--' + exStatusClass + '" aria-label="Solicitação de troca de quarto">' +
            '<p class="ca-lodg-dot ' + (ex.state === 'executed' || ex.state === 'approved' ? 'is-ok' : (ex.state === 'rejected' ? 'is-cancel' : 'is-wait')) + '"><i></i>' + exStatusLabel + '</p>' +
            '<p class="ca-lodg-exchange-meta">Destino solicitado: ' + escapeHtml(ex.to_unit_label || 'A definir pela pousada') + (ex.reason ? ' · Motivo: ' + escapeHtml(ex.reason) : '') + '</p>' +
            (ex.can_cancel ? (
              '<button type="button" class="ca-lodg-text-btn ca-lodg-exchange-cancel" onclick="window.CUSTOMER_AREA.cancelExchange(\'' + ex.exchange_id + '\')">' +
                'Cancelar solicitação' +
              '</button>'
            ) : '') +
          '</section>';
      }

      return (
        '<article class="ca-card ca-lodg-post" id="res-card-' + escapeHtml(res.reservation_id) + '">' +
          (photoUrl
            ? '<div class="ca-lodg-photo"><img src="' + escapeHtml(photoUrl) + '" alt="" loading="lazy"></div>'
            : '<div class="ca-lodg-band" aria-hidden="true"><span>Araçatiba · Ilha Grande</span></div>') +
          '<div class="ca-lodg-body">' +
            '<p class="ca-lodg-status ' + statusClass + '"><i></i>' + escapeHtml(statusLabel) + '</p>' +
            '<h3 class="ca-lodg-inn">' + escapeHtml(res.inn_name || 'Pousada') + '</h3>' +
            '<p class="ca-lodg-room">' + escapeHtml(roomLine ? roomLine + ' · Araçatiba' : 'Araçatiba, Ilha Grande') + '</p>' +
            (res.preference_partner_with
              ? '<p class="ca-lodg-desc">Preferência · com ' + escapeHtml(res.preference_partner_with) + '</p>' : '') +
            (lodgingAllocated(res) && res.room_description
              ? '<p class="ca-lodg-desc">' + escapeHtml(res.room_description) + '</p>' : '') +
            '<div class="ca-lodg-times">' +
              '<div><span>Check-in</span><strong>' + escapeHtml(shortDay(res.check_in_date)) + '</strong><small>a partir das ' + escapeHtml(shortHour(res.check_in_time, '11:00')) + '<br>chegada 10h30, aulas 14h</small></div>' +
              '<div><span>Check-out</span><strong>' + escapeHtml(shortDay(res.check_out_date)) + '</strong><small>até as ' + escapeHtml(shortHour(res.check_out_time, '16:00')) + '<br>escuna volta 14h45</small></div>' +
            '</div>' +
            (res.viewer_role === 'buyer' ? roomShareBuyerHtml(roomShareForReservation(res)) : '') +
            '<section class="ca-lodg-sec ca-lodg-guests" aria-label="Hóspedes da reserva">' +
              '<h4 class="ca-lodg-sec-title">' + (lodgingAllocated(res) ? 'Quem fica neste quarto' : 'Quem está nesta hospedagem') + '</h4>' +
              '<div class="ca-guest-list">' + (guestsHtml || '<p class="ca-lodg-note">Nenhum hóspede registrado ainda.</p>') + '</div>' +
            '</section>' +
            exchangeBannerHtml +
          '</div>' +
        '</article>'
      );
    }).join('');
  }

  // RPC 6: bdc2027_customer_list_room_exchanges
  async function loadExchanges() {
    var listContainer = document.getElementById('ca-exchanges-list');
    if (!listContainer) return;
    var client = getClient();
    var badgeCount = document.getElementById('tab-badge-exchanges');
    try {
      var res = await client.rpc('bdc2027_customer_list_room_exchanges');
      if (res.data && res.data.success) {
        state.exchanges = res.data.exchanges || [];
        if (badgeCount) badgeCount.textContent = state.exchanges.length;
        renderExchangesList(state.exchanges);
      }
    } catch (err) {
      console.warn('Erro ao carregar solicitações de troca:', err);
    }
  }

  function renderExchangesList(exchanges) {
    var c = document.getElementById('ca-exchanges-list');
    if (!c) return;

    if (!exchanges || exchanges.length === 0) {
      c.innerHTML =
        '<section class="ca-lodg-empty">' +
          '<span class="ca-lodg-empty-eyebrow">Troca de quarto</span>' +
          '<h3>Nenhuma solicitação de troca</h3>' +
          '<p>Você não possui solicitações de mudança de acomodação registradas.</p>' +
        '</section>';
      return;
    }

    c.innerHTML = exchanges.map(function (ex) {
      var statusMap = {
        pending: { label: 'Em análise pela pousada', cls: 'is-wait' },
        approved: { label: 'Aprovada — aguardando execução', cls: 'is-ok' },
        executed: { label: 'Troca executada', cls: 'is-ok' },
        rejected: { label: 'Recusada pela pousada', cls: 'is-cancel' },
        cancelled: { label: 'Cancelada', cls: 'is-cancel' }
      };
      var st = statusMap[ex.state] || { label: ex.state, cls: 'is-cancel' };

      return (
        '<article class="ca-card ca-lodg-exchange-card">' +
          '<p class="ca-lodg-dot ' + st.cls + '"><i></i>' + escapeHtml(st.label) + '</p>' +
          '<h3>' + escapeHtml(ex.inn_name || 'Pousada') + '</h3>' +
          '<p class="ca-lodg-exchange-meta">Solicitado em ' + formatDateBR(ex.requested_at) + '</p>' +
          '<div class="ca-lodg-exchange-route">' +
            '<div><span>Quarto atual</span><strong>' + escapeHtml(ex.from_unit_label || 'Unidade atual') + '</strong></div>' +
            '<div><span>Destino solicitado</span><strong>' + escapeHtml(ex.to_unit_label || 'A definir pela pousada') + '</strong></div>' +
          '</div>' +
          (ex.reason ? '<p class="ca-lodg-exchange-meta">Motivo: ' + escapeHtml(ex.reason) + '</p>' : '') +
          (ex.request_notes ? '<p class="ca-lodg-exchange-meta">Observações: ' + escapeHtml(ex.request_notes) + '</p>' : '') +
          (ex.can_cancel ? (
            '<button type="button" class="ca-lodg-text-btn ca-lodg-exchange-cancel" onclick="window.CUSTOMER_AREA.cancelExchange(\'' + ex.exchange_id + '\')">' +
              'Cancelar solicitação' +
            '</button>'
          ) : '') +
        '</article>'
      );
    }).join('');
  }

  // RPC 5: bdc2027_customer_request_room_exchange
  function openExchangeModal(reservationId, innName, currentUnitLabel) {
    var existing = document.getElementById('ca-exchange-modal');
    if (existing) existing.remove();

    var modal = document.createElement('div');
    modal.id = 'ca-exchange-modal';
    modal.className = 'ca-modal-backdrop';
    modal.innerHTML = 
      '<div class="ca-modal-card" role="dialog" aria-modal="true" aria-labelledby="ca-ex-title">' +
        '<button type="button" class="ca-modal-close" id="btn-close-ex-modal">✕</button>' +
        '<div class="ca-lodg-modal-eyebrow">Sua hospedagem</div>' +
        '<h2 id="ca-ex-title" class="ca-lodg-modal-title">Trocar de quarto</h2>' +
        '<div class="ca-modal-desc">' +
          'A solicitação vai para análise da pousada <strong>' + escapeHtml(innName) + '</strong> e da coordenação do festival.' +
          '<details class="ca-info"><summary class="ca-info-btn" aria-label="Mais detalhes sobre a troca de acomodação">i</summary>' +
          '<span class="ca-info-tip">Ela não altera seu quarto imediatamente nem garante a vaga até que seja avaliada e aprovada pela pousada.</span></details>' +
        '</div>' +

        '<form id="form-customer-exchange">' +
          '<div class="ca-field ca-modal-field">' +
            '<label class="ca-label">Unidade Atual</label>' +
            '<input type="text" class="ca-input" value="' + escapeHtml(currentUnitLabel) + '" readonly>' +
          '</div>' +

          '<div class="ca-field ca-modal-field">' +
            '<label class="ca-label" for="ex-reason">Motivo da Solicitação *</label>' +
            '<select id="ex-reason" class="ca-select" required>' +
              '<option value="">Selecione o motivo...</option>' +
              '<option value="Preferência por andar térreo / mobilidade">Preferência por andar térreo / mobilidade</option>' +
              '<option value="Preferência por quarto mais silencioso">Preferência por quarto mais silencioso</option>' +
              '<option value="Preferência por cama de casal">Preferência por cama de casal</option>' +
              '<option value="Ficar próximo(a) de amigos/grupo">Ficar próximo(a) de amigos/grupo</option>' +
              '<option value="Outro motivo">Outro motivo</option>' +
            '</select>' +
          '</div>' +

          '<div class="ca-field ca-modal-field ca-modal-field--last">' +
            '<label class="ca-label" for="ex-notes">Observações Complementares (Opcional)</label>' +
            '<textarea id="ex-notes" class="ca-textarea" rows="3" placeholder="Detalhes que ajudem a pousada a compreender sua solicitação..."></textarea>' +
          '</div>' +

          '<div class="ca-modal-note">' +
            'A troca não é imediata nem garantida.' +
            '<details class="ca-info"><summary class="ca-info-btn" aria-label="Mais detalhes sobre a análise da troca">i</summary>' +
            '<span class="ca-info-tip">A pousada analisará a viabilidade conforme a capacidade do quarto e a disponibilidade no evento (14/05 a 16/05/2027). Caso aprovada, a atualização refletirá na sua conta.</span></details>' +
          '</div>' +

          '<div class="ca-modal-actions">' +
            '<button type="button" class="btn-ca btn-ca-outline" id="btn-cancel-ex-modal">Cancelar</button>' +
            '<button type="submit" class="btn-ca btn-ca-gold" id="btn-submit-ex">Enviar Solicitação</button>' +
          '</div>' +
        '</form>' +
      '</div>';

    document.body.appendChild(modal);

    var closeBtn = document.getElementById('btn-close-ex-modal');
    var cancelBtn = document.getElementById('btn-cancel-ex-modal');
    closeBtn.onclick = function () { modal.remove(); };
    cancelBtn.onclick = function () { modal.remove(); };
    modal.onclick = function (e) { if (e.target === modal) modal.remove(); };

    var form = document.getElementById('form-customer-exchange');
    form.onsubmit = async function (e) {
      e.preventDefault();
      var btnSubmit = document.getElementById('btn-submit-ex');
      btnSubmit.disabled = true;
      btnSubmit.textContent = 'Enviando...';

      var reason = document.getElementById('ex-reason').value;
      var notes = document.getElementById('ex-notes').value.trim();

      var client = getClient();
      try {
        var res = await client.rpc('bdc2027_customer_request_room_exchange', {
          p_reservation_id: reservationId,
          p_target_unit_id: null,
          p_reason: reason,
          p_notes: notes || null
        });

        if (res.error) throw res.error;

        modal.remove();
        showToast('Solicitação de troca enviada.', 'success');
        await Promise.all([loadReservations(), loadExchanges()]);
      } catch (err) {
        showToast('Não foi possível enviar a solicitação: ' + (err.message || 'Erro desconhecido'), 'error');
        btnSubmit.disabled = false;
        btnSubmit.textContent = 'Enviar Solicitação';
      }
    };
  }

  // RPC 7: bdc2027_customer_cancel_room_exchange
  async function cancelExchange(exchangeId) {
    if (!confirm('Deseja realmente cancelar esta solicitação de troca?')) return;
    var client = getClient();
    try {
      var res = await client.rpc('bdc2027_customer_cancel_room_exchange', {
        p_exchange_id: exchangeId,
        p_notes: 'Cancelado pelo próprio cliente na Área do Cliente'
      });
      if (res.error) throw res.error;
      showToast('Solicitação de troca cancelada.', 'info');
      await Promise.all([loadReservations(), loadExchanges()]);
    } catch (err) {
      showToast('Erro ao cancelar solicitação: ' + (err.message || 'Tente novamente'), 'error');
    }
  }

  // -----------------------------------------------------------
  // 7. MÓDULO 4: PARTICIPANTES (RPC COM TRAVA DE PRIVACIDADE)
  // 13/12/2026 — regra de Max: privativo mostra os dados de quem o
  // dono cadastrou; coletivo (mesma pousada, com quarto) só nome,
  // nível da dança, cidade e participações anteriores. Sem foto.
  // A trava é do servidor
  // (bdc2027_my_accommodation_participants): CPF inteiro e código
  // curto/longo do voucher não descem mais para o navegador.
  // -----------------------------------------------------------
  async function loadParticipants() {
    var client = getClient();
    var badgeCount = document.getElementById('tab-badge-participants');
    var metricCount = document.getElementById('metric-participants-count');

    try {
      var res = await client.rpc('bdc2027_my_accommodation_participants');
      if (res.error) throw res.error;
      var data = res.data || {};
      if (data.ok === false) throw new Error(data.error_code || 'PARTICIPANTS_UNAVAILABLE');

      var priv = Array.isArray(data.private) ? data.private : [];
      var coll = Array.isArray(data.collective) ? data.collective : [];
      priv.forEach(function (p) { p.scope = 'private'; });
      coll.forEach(function (p) { p.scope = 'collective'; });

      state.participants = priv.concat(coll);
      if (badgeCount) badgeCount.textContent = state.participants.length;
      if (metricCount) metricCount.textContent = state.participants.length;
      renderParticipantsList(state.participants);
    } catch (err) {
      // Sem fallback com dado de reserva: se a RPC da trava falhar, a
      // aba fica vazia em vez de mostrar dado fora da regra.
      console.warn('Erro ao carregar participantes:', err);
      state.participants = [];
      if (badgeCount) badgeCount.textContent = '0';
      if (metricCount) metricCount.textContent = '0';
      renderParticipantsError();
    }
  }

  /* Mural (micro 2 + 3, 13/12/2026): padrao unico premium.
     Privativo em linhas editoriais com os dados de quem o dono
     cadastrou; coletivo so foto/iniciais, nome, nivel,
     participacoes anteriores e cidade/UF.
     Sem pilula, emoji, vidro ou frase longa. */
  function participantAvatarHtml(p, index) {
    var tone = index % 2 === 1 ? ' is-turq' : '';
    var path = p.avatar_path ? String(p.avatar_path) : '';
    return '<span class="ca-part-avatar' + tone + '" aria-hidden="true">' +
      '<span class="ca-part-initials">' + escapeHtml(displayInitials(p.full_name || 'Participante')) + '</span>' +
      (path ? '<img class="ca-part-avatar-img" alt="" hidden data-part-avatar="' + escapeHtml(path) + '">' : '') +
    '</span>';
  }

  function participantPreviousEditionsLabel(p) {
    var labels = {
      primeira_edicao: 'Primeira vez',
      '1_vez': 'Já participou 1 vez',
      '2_vezes': 'Já participou 2 vezes',
      '3_vezes': 'Já participou 3 vezes'
    };
    return labels[p.previous_editions] || '';
  }

  function participantLevelCityHtml(p) {
    var city = [p.city, p.state].filter(Boolean).join(', ');
    var previous = participantPreviousEditionsLabel(p);
    var parts = [];
    if (p.dance_level) parts.push('<strong>' + escapeHtml(p.dance_level) + '</strong>');
    if (previous) parts.push(escapeHtml(previous));
    if (city) parts.push(escapeHtml(city));
    if (!parts.length) return '';
    return '<p class="ca-part-meta">' + parts.join(' <span aria-hidden="true">·</span> ') + '</p>';
  }

  function participantSectionHead(title, statusLabel, statusClass, count) {
    return '<div class="ca-part-sec-head">' +
      '<h3>' + escapeHtml(title) + '</h3>' +
      '<p class="ca-part-status ' + statusClass + '"><i></i>' + escapeHtml(statusLabel) +
        ' <span aria-hidden="true">·</span> ' + count + (count === 1 ? ' pessoa' : ' pessoas') + '</p>' +
    '</div>';
  }

  function renderParticipantsError() {
    var c = document.getElementById('ca-participants-list');
    if (!c) return;
    c.innerHTML =
      '<section class="ca-part-empty is-error" role="alert">' +
        '<p class="ca-part-status is-wait"><i></i>Não foi possível carregar</p>' +
        '<h3>O mural não abriu agora.</h3>' +
        '<p>Confira sua conexão e tente de novo em instantes.</p>' +
        '<button type="button" class="ca-part-cta" onclick="window.CUSTOMER_AREA.loadParticipants()">Tentar novamente</button>' +
      '</section>';
  }

  function hydrateParticipantAvatars(container) {
    var imgs = container.querySelectorAll('img[data-part-avatar]');
    if (!imgs.length) return;
    var client = getClient();
    imgs.forEach(function (img) {
      var path = img.getAttribute('data-part-avatar') || '';
      img.addEventListener('load', function () { img.hidden = false; });
      img.addEventListener('error', function () { img.remove(); });
      if (/^https?:\/\//.test(path)) { img.src = path; return; }
      if (!client || !client.storage) return;
      client.storage.from('customer-avatars').createSignedUrl(path, 3600)
        .then(function (signed) {
          if (signed && !signed.error && signed.data && signed.data.signedUrl) {
            img.src = signed.data.signedUrl;
          } else {
            img.remove();
          }
        })
        .catch(function () { img.remove(); });
    });
  }

  function renderParticipantsList(participants) {
    var c = document.getElementById('ca-participants-list');
    if (!c) return;

    var list = Array.isArray(participants) ? participants : [];
    var priv = list.filter(function (p) { return p.scope !== 'collective'; });
    var coll = list.filter(function (p) { return p.scope === 'collective'; });

    if (!priv.length && !coll.length) {
      c.innerHTML = emptyPhotoHtml(['../img-videos/BC/fotos/2026/domingo/20260517_102415.jpg', '../img-videos/BC/fotos/2025/escuna/Bachatas%20do%20Caribe-832%20%28convert.io%29.jpg', '../img-videos/BC/fotos/2026/domingo/20260517_102715.jpg']);
      return;
    }

    var html = '';

    if (priv.length) {
      html += '<section class="ca-part-sec">' +
        participantSectionHead('Seu quarto', 'Privativo', 'is-ok', priv.length) +
        '<div class="ca-part-card">' +
        priv.map(function (p, index) {
          var name = p.full_name || 'Participante';
          var roleLabel = p.is_self || p.role === 'self' ? 'Você'
            : (p.role === 'companion' ? 'Acompanhante' : 'Participante');
          var roleNote = p.is_self || p.role === 'self' ? 'titular da reserva'
            : (p.role === 'companion' ? 'cadastrado por você' : 'no seu pedido');
          var lodging = p.inn_name
            ? (p.inn_name + (p.room_name ? ' · ' + p.room_name : ''))
            : '';
          var facts = [];
          if (p.email) facts.push(['E-mail', p.email]);
          if (p.phone) facts.push(['Celular', p.phone]);
          if (p.cpf_masked) facts.push(['CPF', p.cpf_masked]);
          if (p.bus_boarding === 'SP' || p.bus_boarding === 'RJ') {
            facts.push(['Ônibus', 'Embarque ' + p.bus_boarding]);
          }
          if (lodging) facts.push(['Hospedagem', lodging]);

          return '<article class="ca-part-row">' +
            participantAvatarHtml(p, index) +
            '<div class="ca-part-main">' +
              '<h4 class="ca-part-name">' + escapeHtml(name) + '</h4>' +
              participantLevelCityHtml(p) +
              '<p class="ca-part-role-mobile">' + escapeHtml(roleLabel) + ' · ' + escapeHtml(roleNote) + '</p>' +
              (facts.length
                ? '<dl class="ca-part-facts">' + facts.map(function (fact) {
                    return '<div><dt>' + escapeHtml(fact[0]) + '</dt><dd>' + escapeHtml(fact[1]) + '</dd></div>';
                  }).join('') + '</dl>'
                : '') +
            '</div>' +
            '<p class="ca-part-role"><strong>' + escapeHtml(roleLabel) + '</strong><span>' + escapeHtml(roleNote) + '</span></p>' +
          '</article>';
        }).join('') +
        '</div></section>';
    }

    if (coll.length) {
      /* Coletivo: so nome, nivel, participacoes anteriores e
         cidade/UF (+ foto). Nenhuma linha de contato aqui. */
      html += '<section class="ca-part-sec">' +
        participantSectionHead('Quem mais fica na pousada', 'Coletivo', 'is-wait', coll.length) +
        '<div class="ca-part-card"><div class="ca-part-grid">' +
        coll.map(function (p, index) {
          return '<article class="ca-part-row is-collective">' +
            participantAvatarHtml({ full_name: p.full_name }, index) +
            '<div class="ca-part-main">' +
              '<h4 class="ca-part-name">' + escapeHtml(p.full_name || 'Participante') + '</h4>' +
              participantLevelCityHtml(p) +
            '</div>' +
          '</article>';
        }).join('') +
        '</div></div></section>';
    }

    c.innerHTML = html;
    hydrateParticipantAvatars(c);
  }

  // -----------------------------------------------------------
  // 8. MÓDULO 5: MEUS VOUCHERS (RPC bdc2027_my_credential COM TRAVA FINANCEIRA)
  // -----------------------------------------------------------
  async function loadVouchers() {
    var client = getClient();
    var badgeCount = document.getElementById('tab-badge-vouchers');
    var metricCount = document.getElementById('metric-vouchers-count');

    try {
      var res = await client.rpc('bdc2027_my_credential');
      if (res && res.error) throw new Error(res.error.message || 'Falha ao consultar a credencial.');
      state.voucherError = false;
      var raw = (res && res.data) ? res.data : null;
      var list = Array.isArray(raw) ? raw : (raw ? [raw] : []);
      var readyList = list.filter(function (c) {
        return c && c.credential_state === 'ready';
      });
      var primaryCred = readyList[0] || list[0] || null;
      state.credential = primaryCred;

      var isReady = readyList.length > 0;
      if (badgeCount) badgeCount.textContent = String(readyList.length);
      if (metricCount) metricCount.textContent = isReady ? String(readyList.length) : (state.orders.length > 0 ? 'Pendente' : '0');

      state.voucherCreds = list;
      state.voucherReady = isReady;
      state.vouchersLoaded = true;
      renderParticipantRole();
      updateRegistrationBadge();
      renderVouchers(list, isReady);
      renderItinerary();
    } catch (err) {
      console.warn('Consulta à credencial oficial:', err);
      state.voucherError = true;
      state.voucherCreds = [];
      state.voucherReady = false;
      state.vouchersLoaded = true;
      renderVouchers([], false);
      renderItinerary();
    }
  }

  // -----------------------------------------------------------
  // VOUCHER REAL (10/12/2026) — cartão aprovado, QR real do código
  // curto, detalhes da compra e créditos por serviço abaixo do cartão.
  // O voucher aparece sempre que a credencial está pronta (paga); não
  // há mais trava por janela do evento na tela — a RPC já não filtra
  // por data, e é o scanner que recusa a leitura fora do evento.
  // Só aparece na tela o que existe no backend: pacote, inclusões e
  // créditos vêm do pedido e do catálogo; o almoço de domingo é um
  // crédito só ("Almoço na escuna"), como o backend devolve.
  // -----------------------------------------------------------

  // Pedido do voucher (só existe para o comprador; o acompanhante não
  // tem o pedido do comprador em state.orders).
  function voucherOrder(cred) {
    if (!cred || !Array.isArray(state.orders)) return null;
    for (var i = 0; i < state.orders.length; i++) {
      var o = state.orders[i];
      if (!o) continue;
      if (cred.order_id && o.order_id && String(o.order_id) === String(cred.order_id)) return o;
      if (cred.order_code && o.order_code && String(o.order_code) === String(cred.order_code)) return o;
    }
    return null;
  }

  // Chaves canônicas dos itens inclusos (dos créditos do backend).
  function voucherCreditItemKeys(cred) {
    var out = [];
    var credits = (cred && Array.isArray(cred.credits)) ? cred.credits : [];
    credits.forEach(function (c) {
      if (c && c.item_key && out.indexOf(c.item_key) === -1) out.push(c.item_key);
    });
    return out;
  }

  // Nome do pacote do voucher. Primeiro o pedido (comprador); sem pedido
  // (acompanhante), deriva dos créditos pelo catálogo: o pacote é o de
  // maior conjunto de itens inclusos contido nos créditos. Os pacotes
  // são aninhados (Monte ⊂ Essencial ⊂ Confort ⊂ Experience), então o
  // maior subconjunto é o pacote certo mesmo com adicionais.
  function voucherPackageName(cred) {
    var order = voucherOrder(cred);
    if (order && Array.isArray(order.items)) {
      for (var i = 0; i < order.items.length; i++) {
        var it = order.items[i];
        if (it && it.item_type === 'package' && it.description) return String(it.description);
      }
    }
    var keys = voucherCreditItemKeys(cred);
    if (!keys.length || !window.BC_CATALOG || !Array.isArray(window.BC_CATALOG.itens) || !Array.isArray(window.BC_CATALOG.formatos)) return '';
    var best = null;
    var bestCount = 0;
    window.BC_CATALOG.formatos.forEach(function (fmt) {
      if (!fmt || !fmt.codigo) return;
      var included = window.BC_CATALOG.itens.filter(function (item) {
        return item && item.incluso && item.incluso.indexOf(fmt.codigo) !== -1;
      }).map(function (item) { return item.chave; });
      if (!included.length) return;
      var allIn = included.every(function (k) { return keys.indexOf(k) !== -1; });
      if (allIn && included.length > bestCount) { best = fmt; bestCount = included.length; }
    });
    return best ? (best.nome || best.codigo) : '';
  }

  // Quantidade de ingressos do pedido (só para o comprador).
  function voucherTicketCount(cred) {
    var order = voucherOrder(cred);
    if (!order) return null;
    if (typeof order.participants_count === 'number' && order.participants_count > 0) return order.participants_count;
    if (Array.isArray(order.items)) {
      for (var i = 0; i < order.items.length; i++) {
        var it = order.items[i];
        if (it && it.item_type === 'package' && it.quantity) return Number(it.quantity);
      }
    }
    return null;
  }

  // Rótulos reais das inclusões, do catálogo ao vivo. Sem catálogo, usa
  // os rótulos do cadastro (fallback só para não ficar vazio).
  var VOUCHER_ITEM_LABELS = {
    onibus: 'Ônibus Semi-Leito (ida e volta)',
    flexboat: 'Flexboat (ida e volta)',
    hospedagem: 'Hospedagem',
    refeicoes: 'Almoço e jantar',
    escuna: 'Passeio de escuna',
    agua: 'Water bike OU caiaque',
    aulas: 'Aulas de bachata (sexta e no sábado)',
    festas: 'Bailes (sexta e no sábado)'
  };

  function voucherInclusionLabels(cred) {
    var keys = voucherCreditItemKeys(cred);
    var catalog = (window.BC_CATALOG && Array.isArray(window.BC_CATALOG.itens)) ? window.BC_CATALOG.itens : [];
    var byKey = {};
    catalog.forEach(function (item) { if (item && item.chave) byKey[item.chave] = item.rotulo || item.label || item.chave; });
    // Ordem do catálogo quando disponível; senão, a ordem dos créditos.
    var ordered = [];
    catalog.forEach(function (item) {
      if (item && item.chave && keys.indexOf(item.chave) !== -1 && ordered.indexOf(item.chave) === -1) ordered.push(item.chave);
    });
    keys.forEach(function (k) { if (ordered.indexOf(k) === -1) ordered.push(k); });
    return ordered.map(function (k) { return byKey[k] || VOUCHER_ITEM_LABELS[k] || k; });
  }

  // Hospedagem do voucher (Micro 5/7): casa por participant_id/
  // order_id com a reserva da pessoa (comprador, participante ou
  // acompanhante), nunca por nome nem pela unica reserva da lista.
  // Antes de alocar: pousada + modo + perfil + aguardando alocacao.
  // Depois: quarto uma vez.
  function voucherLodging(cred) {
    var res = null;
    if (Array.isArray(state.reservations)) {
      for (var i = 0; i < state.reservations.length; i++) {
        var r = state.reservations[i];
        if (!r) continue;
        if (cred && cred.participant_id && r.my_participant_id &&
            String(r.my_participant_id) === String(cred.participant_id)) { res = r; break; }
        if (cred && cred.order_id && r.viewer_order_id &&
            String(r.viewer_order_id) === String(cred.order_id)) { res = r; break; }
        if (cred && cred.order_id && r.order_id && r.viewer_role !== 'companion' &&
            String(r.order_id) === String(cred.order_id)) { res = r; break; }
      }
    }
    if (res) {
      return {
        inn: res.inn_name || '',
        mode: res.booking_mode === 'private' ? 'Privativo' : 'Coletivo',
        unit: lodgingAllocated(res) ? lodgingRoomLine(res) : '',
        allocated: lodgingAllocated(res),
        profile: lodgingProfileLabel(res.profile || res.sharing_mode),
        checkIn: res.check_in_date || '',
        checkOut: res.check_out_date || '',
        sharedWith: ''
      };
    }
    var share = companionShareForCredential(cred);
    if (share) {
      return {
        inn: share.inn_name || '',
        mode: share.booking_mode === 'shared' ? 'Coletivo' : 'Privativo',
        unit: share.allocation_state === 'alocado' && share.unit_label
          ? (/^quarto\b/i.test(share.unit_label) ? share.unit_label : 'Quarto ' + share.unit_label)
          : '',
        allocated: share.allocation_state === 'alocado',
        profile: lodgingProfileLabel(share.profile),
        checkIn: '',
        checkOut: '',
        sharedWith: share.buyer_name || 'a compradora'
      };
    }
    return null;
  }

  // Créditos agrupados por dia, na ordem do fim de semana. O almoço de
  // domingo vem uma só vez do backend ("Almoço na escuna"); aqui só
  // agrupamos, sem duplicar nem inventar.
  var VOUCHER_DAY_ORDER = ['sexta', 'sabado', 'domingo', 'flexivel'];
  var VOUCHER_DAY_LABELS = {
    sexta: 'Sexta-feira',
    sabado: 'Sábado',
    domingo: 'Domingo',
    flexivel: 'Pode usar sexta ou sábado'
  };

  function groupVoucherCredits(credits) {
    var groups = { sexta: [], sabado: [], domingo: [], flexivel: [] };
    (Array.isArray(credits) ? credits : []).forEach(function (c) {
      var day = (c && c.day) || 'flexivel';
      if (!groups[day]) groups[day] = [];
      groups[day].push(c);
    });
    return VOUCHER_DAY_ORDER.filter(function (d) { return groups[d].length > 0; }).map(function (d) {
      return { day: d, label: VOUCHER_DAY_LABELS[d] || d, credits: groups[d] };
    });
  }

  function renderVoucherCreditsHtml(credits) {
    var groups = groupVoucherCredits(credits);
    if (!groups.length) return '';
    return (
      '<section class="ca-voucher-credits">' +
        '<div class="ca-vch-sec-head">' +
          '<div><span class="ca-vch-eyebrow">Seu fim de semana</span>' +
          '<h3 class="ca-vch-sec-title">Créditos por serviço</h3></div>' +
        '</div>' +
        '<p class="ca-voucher-credits-note">Um crédito, um uso. Usou, risca.</p>' +
        groups.map(function (g) {
          return (
            '<div class="ca-voucher-credit-day">' +
              '<div class="ca-voucher-credit-day-label">' + escapeHtml(g.label) + '</div>' +
              '<ul class="ca-voucher-credit-list">' +
                g.credits.map(function (c) {
                  var used = c && c.status === 'usado';
                  var label = escapeHtml((c && c.label) || '');
                  var when = used && c.used_at ? ' <span class="ca-voucher-credit-used-at">Usado em ' + escapeHtml(formatDateBR(c.used_at)) + '</span>' : '';
                  var stateLabel = used ? 'Usado' : 'Disponível';
                  return (
                    '<li class="ca-voucher-credit' + (used ? ' is-used' : '') + '">' +
                      '<span class="ca-voucher-credit-label">' + (used ? '<s>' + label + '</s>' : label) + '</span>' +
                      '<span class="ca-voucher-credit-state"><i aria-hidden="true"></i>' + stateLabel + '</span>' +
                      when +
                    '</li>'
                  );
                }).join('') +
              '</ul>' +
            '</div>'
          );
        }).join('') +
      '</section>'
    );
  }

  function renderVoucherDetailsHtml(cred) {
    var orderCode = cred.order_code || '';
    var pkgName = voucherPackageName(cred);
    var tickets = voucherTicketCount(cred);
    var inclusions = voucherInclusionLabels(cred);
    var lodging = voucherLodging(cred);
    var hasLodgingCredit = voucherCreditItemKeys(cred).indexOf('hospedagem') !== -1;
    var statusLabel = cred.credential_state === 'ready' ? 'Credencial pronta'
      : (cred.credential_state === 'cancelled' ? 'Cancelada' : 'Aguardando pagamento');
    var statusClass = cred.credential_state === 'ready' ? 'is-ok'
      : (cred.credential_state === 'cancelled' ? 'is-cancel' : 'is-wait');

    var lodgingHtml = '';
    if (lodging) {
      lodgingHtml =
        '<div class="ca-voucher-details-block">' +
          '<h4 class="ca-voucher-details-title">Hospedagem</h4>' +
          '<dl class="ca-voucher-dl">' +
            '<div><dt>Pousada</dt><dd>' + escapeHtml(lodging.inn || 'Pousada oficial') + '</dd></div>' +
            '<div><dt>Modo</dt><dd>' + escapeHtml(lodging.mode) + '</dd></div>' +
            (lodging.allocated && lodging.unit
              ? '<div><dt>Quarto</dt><dd>' + escapeHtml(lodging.unit) + '</dd></div>'
              : '<div><dt>Quarto</dt><dd>Aguardando alocação</dd></div>') +
            (lodging.mode === 'Coletivo' && lodging.profile ? '<div><dt>Perfil</dt><dd>' + escapeHtml(lodging.profile) + '</dd></div>' : '') +
            (lodging.checkIn ? '<div><dt>Check-in</dt><dd>' + escapeHtml(formatDateBR(lodging.checkIn)) + '</dd></div>' : '') +
            (lodging.checkOut ? '<div><dt>Check-out</dt><dd>' + escapeHtml(formatDateBR(lodging.checkOut)) + '</dd></div>' : '') +
          '</dl>' +
          (lodging.sharedWith ? '<p class="ca-voucher-note">Quarto compartilhado com ' + escapeHtml(lodging.sharedWith) + '.</p>' : '') +
        '</div>';
    } else if (hasLodgingCredit) {
      lodgingHtml =
        '<div class="ca-voucher-details-block">' +
          '<h4 class="ca-voucher-details-title">Hospedagem</h4>' +
          '<p class="ca-voucher-note">Hospedagem incluída. Os detalhes estão na aba Hospedagem.</p>' +
        '</div>';
    } else {
      lodgingHtml =
        '<div class="ca-voucher-details-block">' +
          '<h4 class="ca-voucher-details-title">Hospedagem</h4>' +
          '<p class="ca-voucher-note">Sem hospedagem incluída.</p>' +
        '</div>';
    }

    var inclusionsHtml = '';
    if (inclusions.length) {
      inclusionsHtml =
        '<div class="ca-voucher-details-block">' +
          '<h4 class="ca-voucher-details-title">Serviços inclusos' + (pkgName ? ' no pacote ' + escapeHtml(pkgName) : '') + '</h4>' +
          '<ul class="ca-voucher-inclusions">' +
            inclusions.map(function (label) {
              return '<li><span class="ca-voucher-check" aria-hidden="true"><svg viewBox="0 0 12 12" fill="none"><path d="M2 6.2 4.8 9 10 3" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg></span><span>' + escapeHtml(label) + '</span></li>';
            }).join('') +
          '</ul>' +
        '</div>';
    }

    return (
      '<section class="ca-voucher-details">' +
        '<div class="ca-vch-sec-head">' +
          '<div><span class="ca-vch-eyebrow">O que você garantiu</span>' +
          '<h3 class="ca-vch-sec-title">Detalhes da compra</h3></div>' +
        '</div>' +
        '<div class="ca-voucher-details-block">' +
          '<dl class="ca-voucher-dl">' +
            '<div><dt>Pedido</dt><dd>' + escapeHtml(orderCode || '—') + '</dd></div>' +
            (pkgName ? '<div><dt>Pacote</dt><dd>' + escapeHtml(pkgName) + (tickets ? ' × ' + tickets + (tickets === 1 ? ' ingresso' : ' ingressos') : '') + '</dd></div>' : '') +
            (cred.bus_boarding === 'SP' || cred.bus_boarding === 'RJ'
              ? '<div><dt>Ônibus</dt><dd>Embarque ' + escapeHtml(cred.bus_boarding) + ' (ida e volta)</dd></div>' : '') +
            '<div><dt>Status</dt><dd><span class="ca-vch-status ' + statusClass + '"><i aria-hidden="true"></i>' + statusLabel + '</span></dd></div>' +
          '</dl>' +
        '</div>' +
        lodgingHtml +
        inclusionsHtml +
      '</section>'
    );
  }

  // Resgate por código curto (camada de proteção, 10/12/2026): só
  // funciona logado e só na conta do e-mail cadastrado pelo comprador.
  // Reserva discreta no fim da aba (micro 6, 14/12/2026): quem comprou
  // ja ve o voucher sozinho pelo vinculo do e-mail; isto e para quem
  // teve o ingresso comprado por outra pessoa e ainda nao apareceu.
  function renderVoucherClaimHtml() {
    if (!state.user) {
      return (
        '<section class="ca-vch-card ca-voucher-claim ca-voucher-claim--discreet">' +
          '<span class="ca-vch-eyebrow">Ingresso comprado por outra pessoa?</span>' +
          '<h3 class="ca-vch-claim-title">Entre para resgatar pelo código</h3>' +
          '<p class="ca-vch-note">Se outra pessoa comprou seu ingresso e ele ainda não apareceu, entre com o e-mail cadastrado para você e use o código do voucher.</p>' +
          '<button type="button" class="ca-vch-cta" id="ca-voucher-claim-login-btn">Entrar na Minha Conta</button>' +
        '</section>'
      );
    }
    return (
      '<section class="ca-vch-card ca-voucher-claim ca-voucher-claim--discreet">' +
        '<span class="ca-vch-eyebrow">Ingresso comprado por outra pessoa?</span>' +
        '<h3 class="ca-vch-claim-title">Resgatar pelo código</h3>' +
        '<p class="ca-vch-note">Só se o voucher ainda não apareceu: digite o código que você recebeu. Ele só funciona nesta conta, no e-mail cadastrado para você.</p>' +
        '<form id="ca-voucher-claim-form" class="ca-voucher-claim-form" novalidate>' +
          '<label class="ca-label ca-vch-label" for="ca-voucher-claim-code">Código do voucher</label>' +
          '<div class="ca-voucher-claim-row">' +
            '<input type="text" id="ca-voucher-claim-code" class="ca-input ca-voucher-claim-input" placeholder="BDC-000000" autocomplete="off" maxlength="12">' +
            '<button type="submit" class="ca-vch-cta ca-vch-cta--inline" id="ca-voucher-claim-submit">Enviar</button>' +
          '</div>' +
          '<div id="ca-voucher-claim-msg" class="ca-voucher-claim-msg" role="status" aria-live="polite"></div>' +
        '</form>' +
      '</section>'
    );
  }

  function bindVoucherClaimForm() {
    var loginBtn = document.getElementById('ca-voucher-claim-login-btn');
    if (loginBtn) {
      loginBtn.addEventListener('click', function () { showUnauthScreen(); });
      return;
    }
    var form = document.getElementById('ca-voucher-claim-form');
    if (!form) return;
    form.addEventListener('submit', function (ev) {
      ev.preventDefault();
      var input = document.getElementById('ca-voucher-claim-code');
      claimVoucherByCode(input ? input.value : '');
    });
  }

  async function claimVoucherByCode(code) {
    var msgEl = document.getElementById('ca-voucher-claim-msg');
    var submitBtn = document.getElementById('ca-voucher-claim-submit');
    function say(text, isError) {
      if (!msgEl) return;
      msgEl.textContent = text;
      msgEl.className = 'ca-voucher-claim-msg ' + (isError ? 'is-error' : 'is-ok');
    }
    if (!state.user) {
      say('Para usar um código, entre na sua conta primeiro.', true);
      return;
    }
    var clean = String(code || '').trim().toUpperCase();
    if (!clean) {
      say('Digite o código curto que você recebeu.', true);
      return;
    }
    if (submitBtn) submitBtn.disabled = true;
    say('Conferindo o código…', false);
    try {
      var client = getClient();
      var res = await client.rpc('bdc2027_claim_voucher_by_code', { p_short_code: clean });
      if (res && res.error) {
        if (res.error.code === '42501') {
          say('Para usar um código, entre na sua conta primeiro.', true);
          return;
        }
        throw new Error(res.error.message || 'Não foi possível conferir o código.');
      }
      var data = (res && res.data) || {};
      if (data.ok === true) {
        say('Voucher vinculado à sua conta. Ele aparece aqui na aba.', false);
        showToast('Voucher resgatado.', 'success');
        await loadVouchers();
        return;
      }
      say('Código inválido ou não pertence a esta conta.', true);
    } catch (err) {
      console.warn('Resgate do voucher falhou:', err);
      say('Código inválido ou não pertence a esta conta.', true);
    } finally {
      if (submitBtn) submitBtn.disabled = false;
    }
  }

  /* Imprimir / salvar em PDF: marca so o ingresso clicado para a
     camada @media print (cores forcadas, uma pagina, sem a moldura
     da conta). Sem a marca, Ctrl+P continua imprimindo a aba ativa. */
  function printVoucher(btn) {
    var entry = btn && btn.closest ? btn.closest('.ca-vch-entry') : null;
    if (!entry || typeof window === 'undefined' || !window.print) {
      if (typeof window !== 'undefined' && window.print) window.print();
      return;
    }
    document.body.classList.add('ca-printing-voucher');
    entry.classList.add('ca-print-target');
    var cleaned = false;
    function cleanup() {
      if (cleaned) return;
      cleaned = true;
      document.body.classList.remove('ca-printing-voucher');
      entry.classList.remove('ca-print-target');
      window.removeEventListener('afterprint', cleanup);
    }
    window.addEventListener('afterprint', cleanup);
    window.print();
    /* afterprint nem sempre dispara (ex.: PDF no mobile) */
    setTimeout(cleanup, 60000);
  }

  /* Roteiro do fim de semana (17/12/2026, ordem de Max em
     18/12/2026): só créditos reais da pessoa, embarque e
     hospedagem já carregados. Sexta: check-in → almoço → aulas
     → baile. Sábado: aulas de manhã → almoço → tarde livre →
     baile à noite. Jantar real fica entre as aulas/a tarde
     livre e o baile. Domingo preservado: escuna → almoço →
     check-out → flexboat → ônibus. AGENDA ≠ CRÉDITO: a aula é
     1 crédito flexível no backend, mas acontece sexta E sábado,
     então aparece nos dois dias com o mesmo estado (usou, risca
     nos dois). "Tarde livre" não é serviço nem crédito: só marca
     o tempo livre do sábado de quem tem crédito real no sábado,
     sem Disponível/Usado. Horário detalhado de cada serviço é
     janeiro/2027; aqui só check-in a partir das 11h e check-out
     até as 16h, como já decidido. */
  function itineraryIsAula(c) {
    var code = String((c && (c.code || c.service_code)) || '');
    return code === 'aula' || code === 'aulas' || (c && c.item_key) === 'aulas';
  }

  function itineraryCreditOrder(c, dayKey) {
    var code = String((c && (c.code || c.service_code)) || '');
    var key = String((c && c.item_key) || '');
    var label = String((c && c.label) || '').toLowerCase();
    if (c && c._itinFree) return 30;
    if (dayKey === 'sabado') {
      if (itineraryIsAula(c)) return 10;
      if (code === 'refeicao_sabado_almoco' || (key === 'refeicoes' && label.indexOf('jantar') === -1)) return 20;
      if (code === 'refeicao_sabado_jantar' || (key === 'refeicoes' && label.indexOf('jantar') !== -1)) return 40;
      if (code === 'festa_sabado' || key === 'festas') return 50;
      return 90;
    }
    if (dayKey === 'domingo') {
      var sunday = {
        escuna: 10, refeicao_domingo_almoco: 20, hospedagem_checkout: 30,
        flexboat_volta: 40, onibus_volta: 50
      };
      if (sunday[code] != null) return sunday[code];
      if (key === 'escuna') return 10;
      if (key === 'refeicoes') return 20;
      if (key === 'hospedagem') return 30;
      if (key === 'flexboat') return 40;
      if (key === 'onibus') return 50;
      return 90;
    }
    if (dayKey === 'sexta') {
      if (code === 'onibus_ida' || (key === 'onibus' && label.indexOf('volta') === -1)) return 10;
      if (code === 'flexboat_ida' || (key === 'flexboat' && label.indexOf('volta') === -1)) return 20;
      if (code === 'hospedagem_checkin' || key === 'hospedagem') return 30;
      if (code === 'refeicao_sexta_almoco' || (key === 'refeicoes' && label.indexOf('jantar') === -1)) return 40;
      if (itineraryIsAula(c)) return 50;
      if (code === 'refeicao_sexta_jantar' || (key === 'refeicoes' && label.indexOf('jantar') !== -1)) return 60;
      if (code === 'festa_sexta' || key === 'festas') return 70;
      return 90;
    }
    if (key === 'agua' || code === 'agua') return 20;
    return 90;
  }

  /* Expande o crédito flexível de aula para sexta e sábado e
     insere a tarde livre do sábado (sem crédito) quando o
     sábado tem crédito real. Crédito de aula já com dia próprio
     (se o backend um dia separar) não duplica. */
  function itineraryEntries(credits) {
    var entries = [];
    (Array.isArray(credits) ? credits : []).forEach(function (cr) {
      var day = (cr && cr.day) || 'flexivel';
      if (itineraryIsAula(cr) && day === 'flexivel') {
        ['sexta', 'sabado'].forEach(function (d) {
          var copy = {};
          Object.keys(cr).forEach(function (k) { copy[k] = cr[k]; });
          copy._itinDay = d;
          entries.push(copy);
        });
      } else {
        var one = {};
        Object.keys(cr || {}).forEach(function (k) { one[k] = cr[k]; });
        one._itinDay = day;
        entries.push(one);
      }
    });
    var hasSaturday = entries.some(function (e) { return e._itinDay === 'sabado'; });
    if (hasSaturday) {
      entries.push({ _itinDay: 'sabado', _itinFree: true, label: 'Tarde livre' });
    }
    return entries;
  }

  function itineraryCreditDetail(cred, c, dayKey) {
    var code = String((c && (c.code || c.service_code)) || '');
    var key = String((c && c.item_key) || '');
    var label = String((c && c.label) || '').toLowerCase();
    if (c && c._itinFree) return '';
    if (itineraryIsAula(c) && dayKey === 'sabado') return 'Manhã';
    if ((code === 'festa_sabado' || key === 'festas') && dayKey === 'sabado') return 'Noite';
    if (key === 'onibus' && code !== 'onibus_volta' && label.indexOf('volta') === -1 &&
        (cred.bus_boarding === 'SP' || cred.bus_boarding === 'RJ')) {
      return 'Embarque ' + cred.bus_boarding;
    }
    if (key === 'hospedagem') {
      var lodging = voucherLodging(cred);
      var isOut = code.indexOf('checkout') !== -1 || label.indexOf('out') !== -1;
      var bits = [];
      if (lodging && lodging.inn) bits.push(lodging.inn);
      if (lodging && lodging.allocated && lodging.unit) bits.push(lodging.unit);
      else if (lodging) bits.push('Aguardando alocação');
      if (lodging && lodging.profile) bits.push('Perfil ' + lodging.profile);
      bits.push(isOut ? 'até as 16h' : 'a partir das 11h');
      return bits.join(' · ');
    }
    return '';
  }

  function renderItinerary() {
    var c = document.getElementById('ca-itinerary-list');
    if (!c) return;
    var list = (state.voucherCreds || []).filter(function (cred) {
      return cred && cred.credential_state !== 'cancelled';
    });
    if (state.voucherError) {
      c.innerHTML = '<section class="ca-itin-state"><p class="ca-itin-status is-cancel"><i aria-hidden="true"></i>Não foi possível carregar</p>' +
        '<h3>Seu roteiro não abriu agora.</h3><button type="button" class="ca-itin-retry" id="ca-itinerary-retry">Tentar novamente</button></section>';
      var retry = document.getElementById('ca-itinerary-retry');
      if (retry) retry.addEventListener('click', function () { loadVouchers(); loadReservations(); });
      return;
    }
    if (!list.length) {
      c.innerHTML = state.orders.length
        ? '<section class="ca-itin-state"><p class="ca-itin-status is-wait"><i aria-hidden="true"></i>Aguardando quitação</p><h3>Seu roteiro libera na quitação.</h3></section>'
        : emptyPhotoHtml(['../img-videos/BC/fotos/2026/domingo/20260517_101537.jpg', '../img-videos/BC/fotos/2025/escuna/Bachatas%20do%20Caribe-830%20%28convert.io%29.jpg', '../img-videos/BC/fotos/2026/domingo/20260517_103113.jpg']);
      return;
    }
    var days = [
      { key: 'sexta', name: 'Sexta', date: '14/05' },
      { key: 'sabado', name: 'Sábado', date: '15/05' },
      { key: 'domingo', name: 'Domingo', date: '16/05' },
      { key: 'flexivel', name: 'Sexta ou sábado', date: 'Você escolhe' }
    ];
    c.innerHTML = list.map(function (cred) {
      var credits = Array.isArray(cred.credits) ? cred.credits.slice() : [];
      var pending = cred.credential_state !== 'ready';
      var head = list.length > 1 || pending
        ? '<div class="ca-itin-person"><h3>' + escapeHtml(cred.participant_name || cred.full_name || 'Participante') + '</h3>' +
          (pending ? '<p class="ca-itin-status is-wait"><i aria-hidden="true"></i>Aguardando quitação</p>' : '') + '</div>'
        : '';
      if (!credits.length) {
        return '<section class="ca-itin-entry">' + head +
          '<div class="ca-itin-state"><p class="ca-itin-status is-wait"><i aria-hidden="true"></i>Aguardando quitação</p><h3>Seu roteiro libera na quitação.</h3></div></section>';
      }
      var entries = itineraryEntries(credits);
      var cards = days.map(function (day) {
        var items = entries.filter(function (cr) { return cr._itinDay === day.key; })
          .sort(function (a, b) { return itineraryCreditOrder(a, day.key) - itineraryCreditOrder(b, day.key); });
        if (!items.length) return '';
        return '<article class="ca-itin-day' + (day.key === 'flexivel' ? ' is-flex' : '') + '">' +
          '<header><span>' + escapeHtml(day.date) + '</span><h3>' + escapeHtml(day.name) + '</h3></header>' +
          '<ol class="ca-itin-list">' + items.map(function (cr) {
            var free = !!cr._itinFree;
            var used = !free && cr && cr.status === 'usado';
            var detail = itineraryCreditDetail(cred, cr, day.key);
            return '<li class="ca-itin-item' + (used ? ' is-used' : '') + (free ? ' is-free' : '') + '">' +
              '<span class="ca-itin-dot" aria-hidden="true"></span>' +
              '<span class="ca-itin-copy"><strong>' + (used ? '<s>' + escapeHtml(cr.label || '') + '</s>' : escapeHtml(cr.label || '')) + '</strong>' +
              (detail ? '<small>' + escapeHtml(detail) + '</small>' : '') + '</span>' +
              (free ? '<span class="ca-itin-state-label" aria-hidden="true"></span>'
                : '<span class="ca-itin-state-label"><i aria-hidden="true"></i>' + (used ? 'Usado' : 'Disponível') + '</span>') + '</li>';
          }).join('') + '</ol></article>';
      }).join('');
      return '<section class="ca-itin-entry">' + head + '<div class="ca-itin-grid">' + cards + '</div></section>';
    }).join('');
  }

  function renderVouchers(creds, isReady) {
    var c = document.getElementById('ca-vouchers-container');
    if (!c) return;

    var list = Array.isArray(creds) ? creds : (creds ? [creds] : []);
    var readyCreds = list.filter(function (cr) { return cr && cr.credential_state === 'ready'; });
    var pendingCreds = list.filter(function (cr) { return cr && cr.credential_state !== 'ready'; });

    // Quarto compartilhado (§6.5): o acompanhante não tem reserva própria —
    // a pousada e o quarto do voucher dele são os da compradora.
    var companionBanner = roomShareCompanionBanner();

    var html = companionBanner;

    /* Retorno do gateway (Decisão 75): NSU pendente = "aguardando
       confirmação do pagamento", nunca "Aguardando quitação
       financeira" sem contexto e nunca uma aba vazia. */
    if (state.gatewayReturn && state.gatewayReturn.status === 'awaiting') {
      html += gatewayReturnBannerHtml();
    }

    if (readyCreds.length > 0) {
      html += readyCreds.map(function (cred) {
        var shortCode = String(cred.short_code || '').toUpperCase();
        var participantName = cred.participant_name || cred.full_name || (state.profile && state.profile.full_name) || 'Participante Titular';
        var pkgName = voucherPackageName(cred);
        var qrSvg = shortCode ? generateQrSvg(shortCode) : '';
        var detailsHtml = renderVoucherDetailsHtml(cred);
        var singleCompanion = companionShareForCredential(cred);
        var creditsHtml = (Array.isArray(cred.credits) && cred.credits.length)
          ? renderVoucherCreditsHtml(cred.credits) : '';

        return (
          '<div class="ca-vch-entry">' +
          '<article class="ca-voucher-card ca-vch-ticket">' +
            '<div class="ca-vch-ticket-top">' +
              '<p class="ca-vch-status is-ok"><i aria-hidden="true"></i>Credencial pronta</p>' +
              '<span class="ca-vch-ticket-place">Araçatiba · Ilha Grande</span>' +
            '</div>' +
            '<div class="ca-voucher-grid">' +
              '<div class="ca-voucher-main">' +
                '<div class="ca-voucher-logo">' +
                  '<img class="ca-voucher-logo-img" src="./img/logo-bachatas-do-caribe.png" alt="Logo oficial do Bachatas do Caribe — caveira com bandana vermelha e espadas cruzadas sobre pergaminho, com o slogan Navegando em águas misteriosas" width="1393" height="464">' +
                '</div>' +
                '<span class="ca-vch-label">Participante</span>' +
                '<h3 class="ca-voucher-name">' + escapeHtml(participantName) + '</h3>' +
                '<dl class="ca-vch-facts">' +
                  '<div><dt>Evento</dt><dd>Bachatas do Caribe 2027</dd></div>' +
                  (pkgName ? '<div><dt>Pacote</dt><dd>' + escapeHtml(pkgName) + '</dd></div>' : '') +
                  '<div><dt>Datas</dt><dd>14–16/05/2027</dd></div>' +
                  '<div><dt>Local</dt><dd>Araçatiba, Ilha Grande</dd></div>' +
                '</dl>' +
                (singleCompanion
                  ? '<p class="ca-voucher-shared">Quarto compartilhado com <strong>' + escapeHtml(singleCompanion.buyer_name || 'a compradora') + '</strong>.</p>'
                  : '') +
                '<div class="ca-voucher-footer">' +
                  '<p class="ca-voucher-phrase">Apresente este voucher na entrada do evento.</p>' +
                  (cred.order_code ? '<p class="ca-voucher-order">Pedido ' + escapeHtml(cred.order_code) + '</p>' : '') +
                '</div>' +
                '<div class="ca-voucher-actions">' +
                  '<button type="button" class="ca-vch-print" onclick="window.CUSTOMER_AREA.printVoucher(this)">Imprimir / salvar em PDF</button>' +
                '</div>' +
              '</div>' +
              '<div class="ca-qr-box">' +
                (qrSvg || '<div class="ca-voucher-qr-missing">QR indisponível no momento. Recarregue a página.</div>') +
                '<div class="ca-qr-code-label">Código da credencial</div>' +
                '<div class="ca-voucher-shortcode">' + escapeHtml(shortCode) + '</div>' +
                '<div class="ca-voucher-qr-hint">Mostre o QR na entrada ou digite o código.</div>' +
              '</div>' +
            '</div>' +
          '</article>' +
          detailsHtml +
          creditsHtml +
          '</div>'
        );
      }).join('');
    }

    if (pendingCreds.length > 0) {
      html += pendingCreds.map(function (cred) {
        var cancelled = cred.credential_state === 'cancelled';
        var stateLabel = cancelled ? 'Cancelada' : 'Aguardando quitação';
        var stateClass = cancelled ? 'is-cancel' : 'is-wait';
        var reasonText = (state.gatewayReturn && state.gatewayReturn.status === 'awaiting')
          ? 'Aguardando confirmação do pagamento. Assim que confirmar, o voucher aparece aqui.'
          : ((cred && cred.eligibility_reason)
            ? cred.eligibility_reason
            : 'Assim que o pagamento for confirmado, o voucher e os créditos aparecem aqui.');
        return (
          '<section class="ca-vch-card ca-vch-pending">' +
            '<div class="ca-vch-pending-head">' +
              '<div>' +
                '<span class="ca-vch-eyebrow">Bachatas do Caribe 2027</span>' +
                '<h3 class="ca-vch-pending-name">' + escapeHtml(cred.participant_name || 'Participante') + '</h3>' +
                (cred.order_code ? '<p class="ca-vch-note">Pedido ' + escapeHtml(cred.order_code) + ' · 14–16/05/2027</p>' : '') +
              '</div>' +
              '<p class="ca-vch-status ' + stateClass + '"><i aria-hidden="true"></i>' + stateLabel + '</p>' +
            '</div>' +
            '<p class="ca-vch-note">' + escapeHtml(reasonText) + '</p>' +
            '<p class="ca-vch-note ca-vch-note--strong">O QR libera na quitação.</p>' +
          '</section>'
        );
      }).join('');
    }

    if (readyCreds.length === 0 && pendingCreds.length === 0) {
      if (state.voucherError) {
        html +=
          '<section class="ca-vch-card ca-vch-empty">' +
            '<p class="ca-vch-status is-cancel"><i aria-hidden="true"></i>Não foi possível carregar</p>' +
            '<h3 class="ca-vch-empty-title">Seu voucher não abriu agora.</h3>' +
            '<p class="ca-vch-note">Tente de novo em instantes.</p>' +
            '<button type="button" class="ca-vch-cta" id="ca-voucher-retry">Tentar novamente</button>' +
          '</section>';
      } else {
        var hasOrders = state.orders.length > 0;
        var awaiting = state.gatewayReturn && state.gatewayReturn.status === 'awaiting';
        if (!hasOrders && !awaiting) {
          html += emptyPhotoHtml(['../img-videos/BC/fotos/2026/domingo/20260517_103653.jpg', '../img-videos/BC/fotos/2025/escuna/Bachatas%20do%20Caribe-707%20%28convert.io%29.jpg', '../img-videos/BC/fotos/2026/domingo/20260517_103620.jpg']);
        } else {
          html +=
            '<section class="ca-vch-card ca-vch-empty">' +
              '<span class="ca-vch-eyebrow">Araçatiba · Ilha Grande</span>' +
              '<h3 class="ca-vch-empty-title">Seu voucher está a caminho.</h3>' +
              '<p class="ca-vch-note">' +
                (awaiting
                  ? 'Aguardando confirmação do pagamento. Assim que confirmar, o voucher aparece aqui.'
                  : 'Aguardando quitação. Assim que o pagamento for confirmado, o voucher aparece aqui.') +
              '</p>' +
            '</section>';
        }
      }
    }

    // Resgate por código: reserva discreta, sempre no fim da aba.
    html += renderVoucherClaimHtml();
    c.innerHTML = html;
    bindVoucherClaimForm();
    var retryBtn = document.getElementById('ca-voucher-retry');
    if (retryBtn) retryBtn.addEventListener('click', function () { loadVouchers(); });
  }

  // -----------------------------------------------------------
  // 9. MÓDULO 6: MEU PERFIL (RPCs 1 e 8)
  // -----------------------------------------------------------
  async function refreshAvatarFromStorage(prof) {
    var path = (prof && prof.avatar_path) ? String(prof.avatar_path) : '';
    if (!path) return;
    var client = getClient();
    if (!client || !client.storage) return;
    try {
      var signed = await client.storage.from('customer-avatars').createSignedUrl(path, 3600);
      if (!signed || signed.error || !signed.data || !signed.data.signedUrl) return;
      // Evita cache do navegador/CDN quando a foto é trocada mantendo o mesmo caminho.
      var signedUrl = signed.data.signedUrl + (signed.data.signedUrl.indexOf('?') >= 0 ? '&' : '?') + 'v=' + Date.now();
      state.avatarUrl = signedUrl;
      renderHeaderUser();
    } catch (e) {}
  }

  // Foto de capa (13/12/2026): com capa, ela entra no lugar do
  // video do hero; sem capa (ou ao remover), o video volta.
  function applyHeroCover(url) {
    state.coverUrl = url || null;
    var cover = document.getElementById('ca-hero-cover');
    var video = document.getElementById('ca-hero-video');
    var hero = document.getElementById('ca-hero-section');
    if (url) {
      if (cover) { cover.src = url; cover.hidden = false; }
      if (hero) hero.classList.add('has-cover');
      if (video) { try { video.pause(); } catch (e) {} }
    } else {
      if (cover) { cover.hidden = true; cover.removeAttribute('src'); }
      if (hero) hero.classList.remove('has-cover');
      initHeroVideo();
      if (video && video.getAttribute('src')) {
        var p = video.play();
        if (p && typeof p.catch === 'function') p.catch(function () {});
      }
    }
    updateCoverUI(url);
  }

  function updateCoverUI(url) {
    var add = document.getElementById('prof-cover-add');
    var remove = document.getElementById('prof-cover-remove');
    if (remove) remove.hidden = !url;
    if (add) {
      var label = url ? 'Trocar foto de capa' : 'Adicionar foto de capa';
      add.title = label;
      add.setAttribute('aria-label', label);
    }
  }

  async function refreshCoverFromStorage(prof) {
    var path = (prof && prof.cover_path) ? String(prof.cover_path) : '';
    if (!path) { applyHeroCover(null); return; }
    var client = getClient();
    if (!client || !client.storage) return;
    try {
      var signed = await client.storage.from('customer-avatars').createSignedUrl(path, 3600);
      if (!signed || signed.error || !signed.data || !signed.data.signedUrl) return;
      var signedUrl = signed.data.signedUrl + (signed.data.signedUrl.indexOf('?') >= 0 ? '&' : '?') + 'v=' + Date.now();
      applyHeroCover(signedUrl);
    } catch (e) {}
  }

  async function loadProfile() {
    var client = getClient();
    try {
      var res = await client.rpc('bdc2027_customer_get_profile');
      if (res.error) {
        if (res.error.code === '42501') {
          showAccountBlocked(res.error.message);
          return;
        }
        throw res.error;
      }
      if (res.data && res.data.success) {
        state.profile = res.data;
        state.displayName = res.data.display_name || res.data.nickname || null;
        if (typeof res.data.unread_messages_count === 'number') {
          state.unreadMessages = res.data.unread_messages_count;
          updateMessagesBadge();
        }
        updateProfileUI(res.data);
        await refreshAvatarFromStorage(res.data);
        await refreshCoverFromStorage(res.data);
      }
    } catch (err) {
      if (err && err.code === '42501') {
        showAccountBlocked(err.message);
        return;
      }
      console.warn('Erro ao carregar perfil:', err);
    }
  }

  // -----------------------------------------------------------
  // 9.1 MÓDULO 6: MENSAGENS OFICIAIS DA EQUIPE (OS 84761-B)
  // -----------------------------------------------------------
  var messagesRealtimeChannel = null;
  var messagesPollTimer = null;
  var messagesFocusBound = false;

  function updateMessagesBadge() {
    var count = Number(state.unreadMessages) || 0;
    var displayCount = count > 99 ? '99+' : String(count);

    var badge = document.getElementById('tab-badge-messages');
    if (badge) {
      badge.textContent = displayCount;
      badge.hidden = count <= 0;
    }

    var bell = document.getElementById('ca-notif-bell');
    var bellBadge = document.getElementById('ca-notif-badge');
    if (bellBadge) {
      bellBadge.textContent = displayCount;
      bellBadge.hidden = count <= 0;
    }
    if (bell) {
      bell.classList.toggle('has-unread', count > 0);
      bell.setAttribute(
        'aria-label',
        count > 0
          ? (count === 1 ? '1 mensagem não lida — abrir Mensagens' : count + ' mensagens não lidas — abrir Mensagens')
          : 'Notificações de mensagens — nenhuma não lida'
      );
      bell.title = count > 0 ? (count + ' mensagem(ns) não lida(s)') : 'Mensagens';
    }

    var mobBadge = document.getElementById('ca-mobile-badge-messages');
    if (mobBadge) {
      mobBadge.textContent = displayCount;
      mobBadge.hidden = count <= 0;
    }

    var bottomBadge = document.getElementById('ca-bottom-badge-messages');
    if (bottomBadge) {
      bottomBadge.textContent = displayCount;
      bottomBadge.hidden = count <= 0;
    }
  }

  function setupNotificationBell() {
    var bell = document.getElementById('ca-notif-bell');
    if (!bell) return;
    bell.hidden = !state.user;
    bell.onclick = function () {
      switchTab('messages');
      loadMessages();
    };
    updateMessagesBadge();
  }

  function teardownMessagesLiveUpdates() {
    if (messagesPollTimer) {
      clearInterval(messagesPollTimer);
      messagesPollTimer = null;
    }
    if (messagesRealtimeChannel) {
      try {
        var client = getClient();
        if (client && typeof client.removeChannel === 'function') {
          client.removeChannel(messagesRealtimeChannel);
        } else if (typeof messagesRealtimeChannel.unsubscribe === 'function') {
          messagesRealtimeChannel.unsubscribe();
        }
      } catch (e) {}
      messagesRealtimeChannel = null;
    }
  }

  function setupMessagesLiveUpdates() {
    teardownMessagesLiveUpdates();
    if (!state.user || !state.user.id) return;
    var client = getClient();

    // 1. Tempo real via Supabase Realtime quando suportado
    if (client && typeof client.channel === 'function') {
      try {
        messagesRealtimeChannel = client
          .channel('ca-customer-messages-' + state.user.id)
          .on(
            'postgres_changes',
            {
              event: '*',
              schema: 'public',
              table: 'app_bdc2027_customer_messages',
              filter: 'recipient_user_id=eq.' + state.user.id
            },
            function () {
              loadMessages();
            }
          )
          .subscribe();
      } catch (e) {
        messagesRealtimeChannel = null;
      }
    }

    // 2. Fallback seguro por visibilidade/foco e atualização periódica leve (30s)
    if (!messagesFocusBound) {
      messagesFocusBound = true;
      document.addEventListener('visibilitychange', function () {
        if (document.visibilityState === 'visible' && state.user && !state.accountBlocked) {
          loadMessages();
        }
      });
    }
    messagesPollTimer = setInterval(function () {
      if (document.visibilityState === 'visible' && state.user && !state.accountBlocked) {
        loadMessages();
      }
    }, 30000);
  }

  function initHeroVideo() {
    var video = document.getElementById('ca-hero-video');
    if (!video) return;
    var prefersReduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    var saveData = navigator.connection && navigator.connection.saveData;
    if (prefersReduced || saveData) {
      video.pause();
      return;
    }
    var src = video.getAttribute('data-src');
    if (!src) return;
    var startLoad = function () {
      if (video.getAttribute('src')) return;
      video.addEventListener('loadeddata', function () {
        video.classList.add('is-ready');
      }, { once: true });
      video.addEventListener('playing', function () {
        video.classList.add('is-ready');
      }, { once: true });
      video.addEventListener('error', function () {
        video.classList.remove('is-ready');
      }, { once: true });
      video.setAttribute('src', src);
      try {
        video.load();
        var playPromise = video.play();
        if (playPromise && typeof playPromise.catch === 'function') {
          playPromise.catch(function () {});
        }
      } catch (e) {}
    };
    if (typeof window.requestAnimationFrame === 'function') {
      window.requestAnimationFrame(function () { setTimeout(startLoad, 60); });
    } else {
      setTimeout(startLoad, 60);
    }
  }

  function renderMessages() {
    var container = document.getElementById('ca-messages-container');
    if (!container) return;

    var items = Array.isArray(state.messages) ? state.messages : [];
    var unread = items.filter(function (msg) { return !msg.read_at; }).length;
    state.unreadMessages = unread;
    updateMessagesBadge();

    if (!items.length) {
      container.innerHTML = emptyPhotoHtml(['../img-videos/BC/fotos/2026/domingo/20260517_101537.jpg', '../img-videos/BC/fotos/2025/escuna/Bachatas%20do%20Caribe-830%20%28convert.io%29.jpg', '../img-videos/BC/fotos/2026/domingo/20260517_103113.jpg']);
      return;
    }

    var rows = items.map(function (msg) {
      var isUnread = !msg.read_at;
      var sender = msg.sender_label || 'Equipe Rota Latina';
      return '<article class="ca-msg-row' + (isUnread ? ' is-unread' : '') + '" data-message-id="' + escapeHtml(msg.id) + '">' +
        '<header class="ca-msg-row-head">' +
          '<span class="ca-msg-status ' + (isUnread ? 'is-unread' : 'is-read') + '"><i aria-hidden="true"></i>' + (isUnread ? 'Não lida' : 'Lida') + '</span>' +
          '<time class="ca-msg-date" datetime="' + escapeHtml(msg.created_at || '') + '">' + formatDateTimeBR(msg.created_at) + '</time>' +
        '</header>' +
        '<span class="ca-msg-sender">' + escapeHtml(sender) + '</span>' +
        (msg.subject ? '<h3 class="ca-msg-subject">' + escapeHtml(msg.subject) + '</h3>' : '') +
        '<p class="ca-msg-body">' + escapeHtml(msg.body).replace(/\n/g, '<br>') + '</p>' +
        '<footer class="ca-msg-row-foot">' +
          (isUnread
            ? '<button type="button" class="ca-msg-read-btn" data-mark-read="' + escapeHtml(msg.id) + '">Marcar como lida</button>'
            : '<span class="ca-msg-read-note">Lida em ' + formatDateTimeBR(msg.read_at) + '</span>') +
        '</footer>' +
      '</article>';
    }).join('');

    container.innerHTML =
      '<div class="ca-msg-summary">' +
        '<span class="ca-msg-status ' + (unread > 0 ? 'is-unread' : 'is-read') + '"><i aria-hidden="true"></i>' +
          (unread > 0
            ? unread + (unread === 1 ? ' mensagem não lida' : ' mensagens não lidas')
            : 'Tudo lido') +
        '</span>' +
        '<button type="button" class="ca-msg-refresh" id="btn-ca-messages-refresh">Atualizar</button>' +
      '</div>' +
      '<div class="ca-msg-card ca-msg-list">' + rows + '</div>';

    container.querySelectorAll('[data-mark-read]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        markMessageRead(btn.getAttribute('data-mark-read'), btn);
      });
    });

    var refresh = document.getElementById('btn-ca-messages-refresh');
    if (refresh) refresh.addEventListener('click', loadMessages);
  }

  async function loadMessages() {
    var client = getClient();
    if (!client) return;
    try {
      var res = await client.rpc('bdc2027_customer_list_messages');
      if (res.error) {
        if (res.error.code === '42501') {
          showAccountBlocked(res.error.message);
          return;
        }
        throw res.error;
      }
      var data = res.data || {};
      state.messages = Array.isArray(data.items) ? data.items : [];
      state.unreadMessages = typeof data.unread_count === 'number'
        ? data.unread_count
        : state.messages.filter(function (msg) { return !msg.read_at; }).length;
      renderMessages();
    } catch (err) {
      if (err && err.code === '42501') {
        showAccountBlocked(err.message);
        return;
      }
      var container = document.getElementById('ca-messages-container');
      if (container) {
        container.innerHTML =
          '<div class="ca-msg-empty ca-msg-error">' +
            '<span class="ca-msg-status is-error"><i aria-hidden="true"></i>Não foi possível carregar</span>' +
            '<h3>Suas mensagens não abriram agora.</h3>' +
            '<p>Tente de novo em instantes.</p>' +
            '<button type="button" class="ca-msg-cta" id="btn-ca-messages-retry">Tentar novamente</button>' +
          '</div>';
        var retry = document.getElementById('btn-ca-messages-retry');
        if (retry) retry.addEventListener('click', loadMessages);
      }
    }
  }

  async function markMessageRead(messageId, button) {
    if (!messageId) return;
    var client = getClient();
    if (!client) return;
    if (button) { button.disabled = true; button.textContent = 'Marcando...'; }
    try {
      var res = await client.rpc('bdc2027_customer_mark_message_read', { p_message_id: messageId });
      if (res.error) throw res.error;
      var readAt = res.data && res.data.read_at ? res.data.read_at : new Date().toISOString();
      state.messages = state.messages.map(function (msg) {
        if (msg.id === messageId) {
          var copy = Object.assign({}, msg);
          copy.read_at = readAt;
          return copy;
        }
        return msg;
      });
      renderMessages();
    } catch (err) {
      showToast('Não foi possível marcar a mensagem como lida: ' + ((err && err.message) || 'tente novamente'), 'error');
      if (button) { button.disabled = false; button.textContent = 'Marcar como lida'; }
    }
  }

  function showAccountBlocked(customMsg) {
    if (state.accountBlocked) return;
    state.accountBlocked = true;
    var main = document.getElementById('ca-main-content');
    var hero = document.getElementById('ca-hero-section');
    var sidebar = document.getElementById('ca-sidebar');
    var bottomNav = document.getElementById('ca-bottom-nav');
    var wrapper = document.querySelector('.ca-dashboard-grid');
    if (hero) hero.style.display = 'none';
    if (sidebar) sidebar.style.display = 'none';
    if (bottomNav) bottomNav.style.display = 'none';
    if (wrapper) wrapper.style.gridTemplateColumns = '1fr';
    if (!main) return;
    main.innerHTML =
      '<div class="ca-card ca-account-blocked" role="alert">' +
        '<span class="ca-eyebrow">ACESSO SUSPENSO</span>' +
        '<h2>Acesso à conta indisponível</h2>' +
        '<p>' + escapeHtml(customMsg || 'Esta conta foi desativada pela equipe Rota Latina.') + '</p>' +
        '<p>Se você acredita que isso é um engano, entre em contato com a equipe oficial pelo WhatsApp de atendimento.</p>' +
        '<div class="ca-account-blocked-actions">' +
          '<button type="button" class="btn-ca btn-ca-outline" id="btn-ca-blocked-logout">Encerrar sessão</button>' +
          '<a href="./index.html" class="btn-ca btn-ca-gold">Voltar à vitrine</a>' +
        '</div>' +
      '</div>';
    var btn = document.getElementById('btn-ca-blocked-logout');
    if (btn) btn.addEventListener('click', doLogout);
  }

  // -----------------------------------------------------------
  // 9.2 MÓDULO 7: FICHA DE INSCRIÇÃO (OS Ficha)
  // -----------------------------------------------------------
  // OS Homologação: visualização da ficha para conta administrativa,
  // apenas em host local e com papel confirmado pelo backend. Não grava nada.
  function isLocalHomologationHost() {
    var h = String(window.location.hostname || '').toLowerCase();
    var proto = String(window.location.protocol || '').toLowerCase();
    var localHost = h === 'localhost' || h === '127.0.0.1' || h === '::1' || h === '[::1]';
    var blockedProd = h === 'rotalatina.com.br' || h === 'www.rotalatina.com.br' || /\.rotalatina\.com\.br$/i.test(h);
    return !blockedProd && (localHost || proto === 'file:');
  }

  async function ensureAdminPreviewAccess(client) {
    if (state.adminPreviewChecked) return;
    state.adminPreviewChecked = true;
    if (!client || !isLocalHomologationHost()) return;
    try {
      var res = await client.rpc('bdc2027_has_role', { allowed: ['admin', 'coordenador'] });
      state.adminPreviewAllowed = !res.error && res.data === true;
    } catch (e) {
      state.adminPreviewAllowed = false;
    }
    if (!state.adminPreviewAllowed) {
      console.info('[BC HOMOLOG] Visualização administrativa indisponível: papel admin/coordenador não confirmado pelo backend.');
    }
  }

  function homologationBannerHtml() {
    return '<div class="ca-reg-alert ca-reg-alert--warn" role="status">' +
      '<strong>MODO HOMOLOGAÇÃO LOCAL — CONTA ADMINISTRATIVA</strong><br>' +
      'Ficha exibida sem compra apenas para testar interface, máscaras, validações e responsividade. ' +
      'Nenhum dado será gravado: não há compra, pagamento, voucher nem inscrição real. ' +
      'Este ambiente usa o Supabase de produção, então o salvamento permanece bloqueado.' +
    '</div>';
  }

  function showHomologationResult(payload) {
    var container = document.getElementById('ca-registration-container');
    if (!container) return;
    state.homologDraft = payload;
    function line(label, value) {
      return '<div class="ca-reg-summary-row">' +
        '<span class="ca-reg-summary-label">' + escapeHtml(label) + '</span>' +
        '<span class="ca-reg-summary-value">' + escapeHtml(value || '—') + '</span>' +
      '</div>';
    }
    var phone = payload.phone_ddi + (payload.phone_area_code || '') + payload.phone_number;
    var emergencyPhone = payload.emergency_phone_ddi + (payload.emergency_phone_area_code || '') + payload.emergency_phone_number;
    container.innerHTML =
      '<div class="ca-card ca-reg-card">' +
        homologationBannerHtml() +
        '<div class="ca-reg-head"><div>' +
          '<span class="ca-reg-status is-sent"><i aria-hidden="true"></i>Validação concluída (não gravado)</span>' +
          '<p class="ca-reg-head-note">Resumo local do preenchimento. Nada foi enviado ao servidor.</p>' +
        '</div></div>' +
        '<div class="ca-reg-section"><h3 class="ca-reg-section-title">Identificação</h3>' +
          line('Nome completo', payload.full_name) +
          line('E-mail da conta', (state.user && state.user.email) || '') +
          line('Telefone / WhatsApp', phone) +
          line('Documento', (payload.document_type === 'cpf' ? 'CPF ' : 'Passaporte ') + payload.document_number) +
          line('Data de nascimento', payload.birth_date) +
          line('Cidade / Estado / País', [payload.residence_city, payload.residence_state, payload.residence_country].join(' / ')) +
        '</div>' +
        '<div class="ca-reg-section"><h3 class="ca-reg-section-title">Contato de emergência</h3>' +
          line('Nome', payload.emergency_contact_name) +
          line('Relação', payload.emergency_contact_relation) +
          line('Telefone', emergencyPhone) +
        '</div>' +
        '<div class="ca-reg-section"><h3 class="ca-reg-section-title">Experiência e autorizações</h3>' +
          line('Nível de dança', payload.dance_level) +
          line('Participações anteriores', payload.previous_editions) +
          line('Indicação', payload.referred ? ('Sim — ' + (payload.referred_by_name || '')) : 'Não') +
          line('Já comprou o ingresso', payload.has_purchased_ticket ? 'Sim' : 'Não') +
          line('Termos aceitos', payload.terms_accepted ? ('Sim (' + payload.terms_version + ')') : 'Não') +
          line('Uso de imagem', payload.image_authorization ? 'Autorizado' : 'Não autorizado') +
        '</div>' +
        '<div class="ca-reg-actions">' +
          '<button type="button" class="ca-reg-text-btn" onclick="window.CUSTOMER_AREA.renderRegistration()">Voltar e editar</button>' +
          '<span class="ca-reg-homolog-note">Modo homologação: nada foi salvo no banco.</span>' +
        '</div>' +
      '</div>';
    showToast('Preenchimento validado localmente. Nenhum dado foi gravado.', 'success');
  }

  function registrationStatusLabel(stateName) {
    if (stateName === 'submitted') return { cls: 'is-pending', label: 'Enviada' };
    if (stateName === 'reviewed') return { cls: 'is-sent', label: 'Revisada pela equipe' };
    return { cls: 'is-unavailable', label: 'Pendente de preenchimento' };
  }

  function updateRegistrationBadge() {
    var badge = document.getElementById('tab-badge-registration');
    if (!badge) return;
    // Ficha aberta como pré-cadastro (decisão de Max, 14/12/2026):
    // sem compra/vínculo não há cobrança. O "!" só aparece para quem
    // tem fato no backend (mesma fonte do rótulo) e ainda não preencheu.
    var show = isOfficialParticipant() && state.registrationEligible && state.registrationState === 'pending_submission';
    badge.hidden = !show;
    badge.textContent = show ? '!' : '';
  }

  function phoneCountryOptions(selectedDdi, selectedCode) {
    var selected = normalizeDdi(selectedDdi || '+55');
    var matched = selectedCode
      ? PHONE_COUNTRIES.find(function (item) { return item.code === selectedCode; })
      : findPhoneCountry(selected);
    if (!matched) matched = findPhoneCountry(selected);
    return PHONE_COUNTRIES.map(function (c) {
      var isSel = matched.code === c.code;
      var optVal = c.code === 'OTHER' ? (matched.code === 'OTHER' ? selected : '+') : c.ddi;
      return '<option value="' + escapeHtml(optVal) + '" data-country="' + escapeHtml(c.code) + '"' + (isSel ? ' selected' : '') + '>' +
        escapeHtml(c.name + ' (' + (c.ddi === '+' ? '+' : c.ddi) + ')') + '</option>';
    }).join('');
  }

  function renderPhoneField(prefix, label, ddi, areaCode, number) {
    var selectedDdi = normalizeDdi(ddi || '+55');
    var country = findPhoneCountry(selectedDdi);
    var isOther = country.code === 'OTHER';
    var showArea = !!country.area;
    var areaVal = areaCode ? String(areaCode) : '';
    var numVal = number ? String(number) : '';
    var rowCls = 'ca-reg-phone-row' + (isOther ? ' is-custom-ddi' : (!showArea ? ' is-no-area' : ''));
    return '<div class="ca-field ca-reg-phone-field" data-phone-prefix="' + escapeHtml(prefix) + '">' +
      '<label class="ca-label" for="' + escapeHtml(prefix) + '-ddi-trigger">' + escapeHtml(label) + '</label>' +
      '<div class="' + rowCls + '" data-phone-row="' + escapeHtml(prefix) + '">' +
        '<div class="ca-reg-phone-ddi-wrap">' +
          '<select id="' + escapeHtml(prefix) + '-ddi" class="ca-sr-select ca-reg-ddi" data-phone-ddi="' + escapeHtml(prefix) + '" data-cselect="phone" data-cselect-title="Selecionar país / DDI" tabindex="-1" aria-hidden="true">' + phoneCountryOptions(selectedDdi, country.code) + '</select>' +
        '</div>' +
        '<div class="ca-reg-phone-custom-ddi-wrap" data-phone-custom-ddi-wrap="' + escapeHtml(prefix) + '"' + (isOther ? '' : ' hidden') + '>' +
          '<input type="text" id="' + escapeHtml(prefix) + '-custom-ddi" class="ca-input ca-reg-custom-ddi" inputmode="numeric" maxlength="5" placeholder="+DDI" value="' + escapeHtml(isOther ? selectedDdi : '') + '" aria-label="Código DDI internacional">' +
        '</div>' +
        '<div class="ca-reg-phone-area-wrap" data-phone-area-wrap="' + escapeHtml(prefix) + '"' + (showArea ? '' : ' hidden') + '>' +
          '<input type="text" id="' + escapeHtml(prefix) + '-area" class="ca-input ca-reg-area" inputmode="numeric" pattern="[0-9]*" maxlength="3" placeholder="DDD" value="' + escapeHtml(areaVal) + '" aria-label="Código de área">' +
        '</div>' +
        '<div class="ca-reg-phone-num-wrap">' +
          '<input type="text" id="' + escapeHtml(prefix) + '-number" class="ca-input ca-reg-number" inputmode="numeric" pattern="[0-9]*" maxlength="15" placeholder="Número" value="' + escapeHtml(numVal) + '" aria-label="Número de telefone">' +
        '</div>' +
      '</div>' +
      '<p class="ca-reg-hint">Selecione o país/DDI. Digite apenas números; não inclua o DDI no número.</p>' +
    '</div>';
  }

  function collectPhone(prefix) {
    var ddiEl = document.querySelector('[data-phone-ddi="' + prefix + '"]');
    var customDdiEl = document.getElementById(prefix + '-custom-ddi');
    var areaEl = document.getElementById(prefix + '-area');
    var numEl = document.getElementById(prefix + '-number');
    var selectedOpt = ddiEl && ddiEl.options && ddiEl.selectedIndex >= 0 ? ddiEl.options[ddiEl.selectedIndex] : null;
    var isOther = selectedOpt && selectedOpt.getAttribute('data-country') === 'OTHER';
    var rawDdi = isOther && customDdiEl ? customDdiEl.value : (ddiEl ? ddiEl.value : '+55');
    var ddi = isOther ? (digitsOnly(rawDdi) ? '+' + digitsOnly(rawDdi).slice(0, 4) : '+') : normalizeDdi(rawDdi);
    var area = digitsOnly(areaEl ? areaEl.value : '').slice(0, 3);
    var number = digitsOnly(numEl ? numEl.value : '').slice(0, 15);
    return { ddi: ddi, area: area, number: number };
  }

  function syncPhoneField(prefix) {
    var ddiEl = document.querySelector('[data-phone-ddi="' + prefix + '"]');
    var rowEl = document.querySelector('[data-phone-row="' + prefix + '"]');
    var customDdiWrap = document.querySelector('[data-phone-custom-ddi-wrap="' + prefix + '"]');
    var customDdiEl = document.getElementById(prefix + '-custom-ddi');
    var areaWrap = document.querySelector('[data-phone-area-wrap="' + prefix + '"]');
    var areaEl = document.getElementById(prefix + '-area');
    var numEl = document.getElementById(prefix + '-number');
    if (!ddiEl) return;
    var selectedOpt = ddiEl.options && ddiEl.selectedIndex >= 0 ? ddiEl.options[ddiEl.selectedIndex] : null;
    var code = selectedOpt ? selectedOpt.getAttribute('data-country') : '';
    var country = PHONE_COUNTRIES.find(function (c) { return c.code === code; }) || findPhoneCountry(ddiEl.value);
    var isOther = country.code === 'OTHER';
    var showArea = !!country.area;
    if (customDdiWrap) customDdiWrap.hidden = !isOther;
    if (areaWrap) areaWrap.hidden = !showArea;
    if (rowEl) {
      rowEl.classList.toggle('is-no-area', !showArea && !isOther);
      rowEl.classList.toggle('is-custom-ddi', isOther);
    }
    if (!showArea && areaEl) areaEl.value = '';
    if (areaEl) areaEl.value = digitsOnly(areaEl.value).slice(0, 3);
    if (numEl) numEl.value = digitsOnly(numEl.value).slice(0, 15);
    if (customDdiEl) {
      var cd = digitsOnly(customDdiEl.value).slice(0, 4);
      customDdiEl.value = cd ? '+' + cd : '';
      if (isOther && selectedOpt) selectedOpt.value = cd ? '+' + cd : '+';
    }
  }

  function validatePhone(prefix, label) {
    var p = collectPhone(prefix);
    var country = findPhoneCountry(p.ddi);
    if (!/^\+\d{1,4}$/.test(p.ddi)) return label + ': DDI inválido.';
    if (country.area) {
      if (!/^\d{2,3}$/.test(p.area)) return label + ': informe o código de área (DDD) com 2 ou 3 dígitos.';
    }
    var digits = p.number;
    var min = country.digits ? country.digits[0] : 6;
    var max = country.digits ? country.digits[1] : 15;
    if (country.area) {
      var total = (p.area + digits).length;
      if (total < min || total > max) return label + ': informe o número com DDD válido para ' + country.name + '.';
    } else {
      if (digits.length < min || digits.length > max) return label + ': informe o número válido para ' + country.name + '.';
    }
    if (/[^\d]/.test(digits)) return label + ': use apenas números.';
    return null;
  }

  function renderRegistrationBlocked(reason) {
    var title = 'Ficha indisponível no momento';
    var shortMsg = 'A ficha libera após a compra confirmada.';
    var msg = 'A ficha de inscrição fica disponível apenas para contas com compra concluída e confirmada.';
    if (reason === 'pending_order_only') {
      title = 'Aguardando confirmação da compra';
      shortMsg = 'Há pedido(s) pendente(s) aguardando confirmação.';
      msg = 'Identificamos pedido(s) pendente(s), mas a ficha só é liberada após a confirmação da compra. Assim que o pagamento for confirmado, você poderá preencher sua ficha aqui.';
    }
    return '<div class="ca-reg-card ca-reg-state-card">' +
      '<span class="ca-reg-state-eyebrow">Sua ficha</span>' +
      '<span class="ca-reg-status is-unavailable"><i aria-hidden="true"></i>Aguardando compra confirmada</span>' +
      '<h3 class="ca-reg-state-title">' + escapeHtml(title) + '</h3>' +
      '<div class="ca-reg-state-text">' + escapeHtml(shortMsg) +
        '<details class="ca-info"><summary class="ca-info-btn" aria-label="Mais detalhes sobre a liberação da ficha">i</summary>' +
        '<span class="ca-info-tip">' + escapeHtml(msg) + '</span></details>' +
      '</div>' +
      '<div class="ca-reg-state-actions">' +
        '<button type="button" class="ca-reg-cta" onclick="window.CUSTOMER_AREA.switchTab(\'orders\')">Ver minhas compras</button>' +
      '</div>' +
    '</div>';
  }

  function renderRegistration() {
    var container = document.getElementById('ca-registration-container');
    if (!container) return;
    updateRegistrationBadge();

    if (!state.registrationLoaded) {
      container.innerHTML = '<div class="ca-reg-card ca-reg-loading" aria-hidden="true"><div class="ca-skeleton ca-reg-skeleton-name"></div><div class="ca-skeleton ca-reg-skeleton-row"></div><div class="ca-skeleton ca-reg-skeleton-row"></div></div>';
      return;
    }
    var isPreview = !!state.adminPreviewActive && !state.registrationEligible;
    if (!state.registrationEligible && !isPreview) {
      container.innerHTML = renderRegistrationBlocked(state.registrationEligibilityReason);
      return;
    }

    var form = (isPreview && state.homologDraft) ? state.homologDraft : (state.registration || {});
    var prefill = state.registrationPrefill || {};
    var profile = state.profile || {};
    var fullName = form.full_name || prefill.full_name || profile.full_name || '';
    var email = form.account_email || prefill.account_email || profile.email || (state.user ? state.user.email : '') || '';
    var emailMissing = !String(email || '').trim();
    var phoneDdi = form.phone_ddi || '+55';
    var phoneArea = form.phone_area_code || '';
    var phoneNumber = form.phone_number || '';
    if (!phoneNumber && prefill.phone_raw) {
      var rawDigits = digitsOnly(prefill.phone_raw);
      if (rawDigits.indexOf('55') === 0 && rawDigits.length >= 12) { phoneDdi = '+55'; phoneArea = rawDigits.slice(2, 4); phoneNumber = rawDigits.slice(4); }
      else { phoneNumber = rawDigits.slice(-11); }
    }
    var docType = form.document_type || 'cpf';
    var docNumber = form.document_number || '';
    var docDisplay = docType === 'cpf' ? formatCpf(docNumber) : docNumber;
    var status = isPreview ? { cls: 'is-sent', label: 'Homologação (não gravado)' } : registrationStatusLabel(state.registrationState);
    var termsUrl = REGISTRATION_TERMS_URL;
    var termsMissing = !termsUrl;
    var canEdit = true;
    // 18/12/2026 (Max): compra propria confirmada pelo gateway ja vem
    // Sim e nao desmarca na ficha. Sem compra propria (ex.: outra pessoa
    // comprou), a resposta continua manual. Correcao do admin fica.
    var ownTicketPurchase = !isPreview && !!state.registrationOwnTicketPurchase;
    var ticketAdminOverride = form.has_purchased_ticket_source === 'admin' && form.has_purchased_ticket === false;
    var hasTicketValue = (ownTicketPurchase && !ticketAdminOverride) ? true : form.has_purchased_ticket;
    var hasTicketLocked = ownTicketPurchase && !ticketAdminOverride;

    var html = '';
    html += '<div class="ca-card ca-reg-card">';
    if (isPreview) html += homologationBannerHtml();
    html +=   '<div class="ca-reg-head">';
    html +=     '<div>';
    html +=       '<span class="ca-reg-status ' + status.cls + '"><i aria-hidden="true"></i>' + escapeHtml(status.label) + '</span>';
    html +=       '<div class="ca-reg-head-note">' + (isPreview
      ? 'Preencha e valide os campos. O botão final apenas confere o preenchimento local e mostra um resumo; nada é enviado ao servidor.'
      : 'Preencha todos os campos obrigatórios.' +
        '<details class="ca-info"><summary class="ca-info-btn" aria-label="Mais detalhes sobre a ficha">i</summary>' +
        '<span class="ca-info-tip">A autorização de uso de imagem é opcional e não condiciona sua participação.</span></details>') + '</div>';
    html +=     '</div>';
    if (!isPreview && state.registrationOrder && state.registrationOrder.code) {
      html += '<div class="ca-reg-order-ref">Pedido: <strong>' + escapeHtml(state.registrationOrder.code) + '</strong></div>';
    }
    html +=   '</div>';
    var regSectionsDone = [
      !!(fullName && phoneNumber && docNumber && form.birth_date && (form.residence_city || profile.city)),
      !!(form.emergency_contact_name && form.emergency_contact_relation && form.emergency_phone_number),
      !!(form.dance_level && form.previous_editions && form.referred !== null && form.referred !== undefined && hasTicketValue !== null && hasTicketValue !== undefined),
      !!form.terms_accepted
    ];
    var regDoneCount = regSectionsDone.filter(Boolean).length;
    html += '<div class="ca-reg-progress" aria-label="Progresso da ficha: ' + regDoneCount + ' de 4 partes preenchidas">' +
      '<span class="ca-reg-progress-label">' + regDoneCount + ' de 4 partes preenchidas</span>' +
      '<span class="ca-reg-progress-track" aria-hidden="true">' +
        regSectionsDone.map(function (done) { return '<i class="' + (done ? 'is-done' : '') + '"></i>'; }).join('') +
      '</span></div>';

    if (emailMissing) {
      html += '<div class="ca-reg-alert ca-reg-alert--error">Não foi possível carregar o e-mail da conta autenticada. A ficha não pode ser enviada sem e-mail vinculado à conta. Atualize seu perfil ou entre em contato com a equipe.</div>';
    }
    if (termsMissing) {
      html += '<div class="ca-reg-alert ca-reg-alert--warn">O link oficial dos termos do evento não está configurado nesta versão. Para evitar informação incorreta, o envio fica bloqueado até a confirmação da URL real dos termos.</div>';
    }

    html +=   '<form id="form-ca-registration" novalidate>';
    html +=     '<div class="ca-reg-section">';
    html +=       '<span class="ca-reg-section-eyebrow">Parte 1 de 4</span><h3 class="ca-reg-section-title">Identificação</h3><p class="ca-reg-section-note">Como está no seu documento. Ex.: Maria Silva, São Paulo/SP.</p>';
    html +=       '<div class="ca-form-grid">';
    html +=         '<div class="ca-field"><label class="ca-label" for="reg-full-name">Nome completo *</label><input type="text" id="reg-full-name" class="ca-input" value="' + escapeHtml(fullName) + '" autocomplete="name" required></div>';
    html +=         '<div class="ca-field"><label class="ca-label" for="reg-email">E-mail da conta *</label><input type="email" id="reg-email" class="ca-input" value="' + escapeHtml(email) + '" readonly title="E-mail vinculado à conta autenticada."><p class="ca-reg-hint">Vinculado à sua conta autenticada.</p></div>';
    html +=         renderPhoneField('reg-phone', 'Telefone / WhatsApp *', phoneDdi, phoneArea, phoneNumber);
    html +=         '<div class="ca-field"><label class="ca-label" for="reg-doc-type-trigger">Tipo de documento *</label><select id="reg-doc-type" class="ca-sr-select" data-cselect="default" data-cselect-title="Tipo de documento" tabindex="-1" aria-hidden="true"><option value="cpf"' + (docType === 'cpf' ? ' selected' : '') + '>CPF</option><option value="passport"' + (docType === 'passport' ? ' selected' : '') + '>Passaporte</option></select></div>';
    html +=         '<div class="ca-field"><label class="ca-label" for="reg-doc-number">Número do documento *</label><input type="text" id="reg-doc-number" class="ca-input" value="' + escapeHtml(docDisplay) + '" inputmode="' + (docType === 'cpf' ? 'numeric' : 'text') + '" maxlength="' + (docType === 'cpf' ? '14' : '32') + '" placeholder="' + (docType === 'cpf' ? '000.000.000-00' : 'Número do passaporte') + '" required><p class="ca-reg-hint" id="reg-doc-hint">' + (docType === 'cpf' ? 'CPF com validação. Apenas números.' : 'Passaporte sem máscara de CPF.') + '</p></div>';
    html +=         '<div class="ca-field"><label class="ca-label" for="reg-birth-date">Data de nascimento *</label><input type="date" id="reg-birth-date" class="ca-input" value="' + escapeHtml(form.birth_date || '') + '" required><p class="ca-reg-hint">É necessário ter 18 anos ou mais na data do evento/inscrição.</p></div>';
    html +=         '<div class="ca-field"><label class="ca-label" for="reg-city">Cidade *</label><input type="text" id="reg-city" class="ca-input" value="' + escapeHtml(form.residence_city || profile.city || '') + '" required></div>';
    html +=         '<div class="ca-field"><label class="ca-label" for="reg-state">Estado / Província *</label><input type="text" id="reg-state" class="ca-input" value="' + escapeHtml(form.residence_state || profile.state || '') + '" required></div>';
    html +=         '<div class="ca-field"><label class="ca-label" for="reg-country">País *</label><input type="text" id="reg-country" class="ca-input" value="' + escapeHtml(form.residence_country || 'Brasil') + '" required></div>';
    html +=       '</div>';
    html +=     '</div>';

    var savedRelation = String(form.emergency_contact_relation || '').trim();
    var matchedRelation = EMERGENCY_RELATIONS.find(function (r) {
      return r !== 'Outro' && normalizeSearchText(r) === normalizeSearchText(savedRelation);
    });
    var relationSelectVal = matchedRelation ? matchedRelation : (savedRelation ? 'Outro' : '');
    var showCustomRelation = relationSelectVal === 'Outro';

    html +=     '<div class="ca-reg-section">';
    html +=       '<span class="ca-reg-section-eyebrow">Parte 2 de 4</span><h3 class="ca-reg-section-title">Contato de emergência</h3><p class="ca-reg-section-note">Quem a equipe procura se algo acontecer. Ex.: sua mãe, com celular dela.</p>';
    html +=       '<div class="ca-form-grid">';
    html +=         '<div class="ca-field"><label class="ca-label" for="reg-emergency-name">Nome do contato *</label><input type="text" id="reg-emergency-name" class="ca-input" value="' + escapeHtml(form.emergency_contact_name || profile.emergency_name || '') + '" required></div>';
    html +=         '<div class="ca-field"><label class="ca-label" for="reg-emergency-relation-select-trigger">Relação / parentesco *</label>' +
                      '<select id="reg-emergency-relation-select" class="ca-sr-select" data-cselect="default" data-cselect-title="Relação com contato de emergência" tabindex="-1" aria-hidden="true">' +
                        '<option value="">Selecione...</option>' +
                        EMERGENCY_RELATIONS.map(function (rel) {
                          return '<option value="' + escapeHtml(rel) + '"' + (relationSelectVal === rel ? ' selected' : '') + '>' + escapeHtml(rel === 'Outro' ? 'Outro (especificar)' : rel) + '</option>';
                        }).join('') +
                      '</select>' +
                      '<div class="ca-reg-custom-relation-wrap" id="reg-emergency-relation-custom-wrap"' + (showCustomRelation ? '' : ' hidden') + '>' +
                        '<input type="text" id="reg-emergency-relation" class="ca-input" value="' + escapeHtml(savedRelation) + '" placeholder="Ex.: tia, primo, colega" aria-label="Especificar relação com contato de emergência" required>' +
                      '</div>' +
                    '</div>';
    html +=         renderPhoneField('reg-emergency-phone', 'Telefone de emergência *', form.emergency_phone_ddi || '+55', form.emergency_phone_area_code || '', form.emergency_phone_number || '');
    html +=       '</div>';
    html +=     '</div>';

    var prev = form.previous_editions || '';
    html +=     '<div class="ca-reg-section">';
    html +=       '<span class="ca-reg-section-eyebrow">Parte 3 de 4</span><h3 class="ca-reg-section-title">Experiência no evento</h3><p class="ca-reg-section-note">Seu nível, suas participações anteriores e sua cidade aparecem para quem divide a pousada com você.</p>';
    html +=       '<div class="ca-form-grid">';
    html +=         '<div class="ca-field"><label class="ca-label" for="reg-dance-level-trigger">Nível de dança *</label><select id="reg-dance-level" class="ca-sr-select" data-cselect="default" data-cselect-title="Nível de dança" tabindex="-1" aria-hidden="true" required>' +
                    '<option value="">Selecione...</option>' +
                    ['Iniciante','Intermediário','Avançado','Profissional/Instrutor'].map(function (opt) {
                      return '<option value="' + escapeHtml(opt) + '"' + (form.dance_level === opt ? ' selected' : '') + '>' + escapeHtml(opt) + '</option>';
                    }).join('') +
                  '</select></div>';
    html +=         '<div class="ca-field"><label class="ca-label" for="reg-previous-editions-trigger">Participações anteriores *</label><select id="reg-previous-editions" class="ca-sr-select" data-cselect="default" data-cselect-title="Participações anteriores" tabindex="-1" aria-hidden="true" required>' +
                    '<option value="">Selecione...</option>' +
                    '<option value="primeira_edicao"' + (prev === 'primeira_edicao' ? ' selected' : '') + '>É a minha primeira edição</option>' +
                    '<option value="1_vez"' + (prev === '1_vez' ? ' selected' : '') + '>Já participei 1 vez</option>' +
                    '<option value="2_vezes"' + (prev === '2_vezes' ? ' selected' : '') + '>Já participei 2 vezes</option>' +
                    '<option value="3_vezes"' + (prev === '3_vezes' ? ' selected' : '') + '>Já participei 3 vezes</option>' +
                  '</select></div>';
    html +=         '<div class="ca-field ca-field--full"><span class="ca-label">Você recebeu indicação de alguém? *</span><div class="ca-reg-radio-row">' +
                    '<label class="ca-reg-radio' + (form.referred === true ? ' is-checked' : '') + '"><input type="radio" name="reg-referred" value="yes"' + (form.referred === true ? ' checked' : '') + '> Sim</label>' +
                    '<label class="ca-reg-radio' + (form.referred === false ? ' is-checked' : '') + '"><input type="radio" name="reg-referred" value="no"' + (form.referred === false ? ' checked' : '') + '> Não</label>' +
                  '</div></div>';
    html +=         '<div class="ca-field ca-field--full" id="reg-referred-by-wrap"' + (form.referred === true ? '' : ' hidden') + '><label class="ca-label" for="reg-referred-by-name">Nome de quem indicou *</label><input type="text" id="reg-referred-by-name" class="ca-input" value="' + escapeHtml(form.referred_by_name || '') + '" placeholder="Informe o nome de quem indicou"></div>';
    html +=         '<div class="ca-field ca-field--full"><span class="ca-label">Você já comprou o seu ingresso? *</span><div class="ca-reg-radio-row">' +
                    '<label class="ca-reg-radio' + (hasTicketValue === true ? ' is-checked' : '') + (hasTicketLocked ? ' is-locked' : '') + '"><input type="radio" name="reg-has-ticket" value="yes"' + (hasTicketValue === true ? ' checked' : '') + (hasTicketLocked ? ' disabled' : '') + '> Sim</label>' +
                    '<label class="ca-reg-radio' + (hasTicketValue === false ? ' is-checked' : '') + (hasTicketLocked ? ' is-locked' : '') + '"><input type="radio" name="reg-has-ticket" value="no"' + (hasTicketValue === false ? ' checked' : '') + (hasTicketLocked ? ' disabled' : '') + '> Não</label>' +
                  '</div></div>';
    html +=       '</div>';
    html +=     '</div>';

    html +=     '<div class="ca-reg-section">';
    html +=       '<span class="ca-reg-section-eyebrow">Parte 4 de 4</span><h3 class="ca-reg-section-title">Autorizações</h3><p class="ca-reg-section-note">Termos são obrigatórios. Uso de imagem é opcional.</p>';
    html +=       '<div class="ca-reg-checks">';
    html +=         '<label class="ca-reg-check">';
    html +=           '<input type="checkbox" id="reg-terms-accepted"' + (form.terms_accepted ? ' checked' : '') + (termsMissing ? ' disabled' : '') + ' required>';
    html +=           '<span>Li e aceito os termos do evento * ' +
                      (termsUrl ? '<a href="' + escapeHtml(termsUrl) + '" target="_blank" rel="noopener noreferrer" class="ca-reg-link">Ler termos</a>' : '<span class="ca-reg-link-missing">(link oficial pendente de confirmação)</span>') +
                    '</span>';
    html +=         '</label>';
    html +=         '<label class="ca-reg-check">';
    html +=           '<input type="checkbox" id="reg-image-authorization"' + (form.image_authorization ? ' checked' : '') + '>';
    html +=           '<span>Autorizo o uso da minha imagem em fotos e vídeos do evento para divulgação institucional. <strong>(Opcional)</strong></span>';
    html +=         '</label>';
    html +=       '</div>';
    if (form.terms_accepted_at) {
      html += '<p class="ca-reg-hint">Aceite dos termos registrado em ' + escapeHtml(formatDateTimeBR(form.terms_accepted_at)) + ' (versão ' + escapeHtml(form.terms_version || REGISTRATION_TERMS_VERSION) + ').</p>';
    }
    html +=     '</div>';

    html +=     '<div class="ca-reg-actions">';
    html +=       '<p id="ca-registration-feedback" class="ca-reg-feedback" aria-live="polite"></p>';
    html +=       '<button type="submit" class="ca-reg-save" id="btn-save-registration"' + ((emailMissing || termsMissing) ? ' disabled' : '') + '>' + (isPreview ? 'Validar preenchimento (sem gravar)' : 'Salvar ficha de inscrição') + '</button>';
    html +=     '</div>';
    html +=   '</form>';
    html += '</div>';

    container.innerHTML = html;
    bindRegistrationForm();
  }

  var activeCustomSelect = null;

  function closeActiveCustomSelect(restoreFocus) {
    if (!activeCustomSelect) return;
    var current = activeCustomSelect;
    activeCustomSelect = null;
    if (current.wrap) current.wrap.classList.remove('is-open');
    if (current.trigger) current.trigger.setAttribute('aria-expanded', 'false');
    if (current.backdrop && current.backdrop.parentNode) current.backdrop.parentNode.removeChild(current.backdrop);
    if (current.portal && current.portal.parentNode) current.portal.parentNode.removeChild(current.portal);
    if (current.onCleanup) current.onCleanup();
    if (restoreFocus && current.trigger && typeof current.trigger.focus === 'function') {
      current.trigger.focus();
    }
  }

  function enhanceRegistrationSelects(form) {
    closeActiveCustomSelect(false);
    var chevronSvg = '<svg class="ca-cselect-chevron" viewBox="0 0 20 20" fill="none" aria-hidden="true"><path d="M5.5 7.5L10 12L14.5 7.5" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>';
    var checkSvg = '<svg class="ca-cselect-check" viewBox="0 0 20 20" fill="none" aria-hidden="true"><path d="M4.5 10.5L8.2 14.2L15.8 6.4" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>';
    var searchSvg = '<svg class="ca-cselect-search-icon" viewBox="0 0 20 20" fill="none" aria-hidden="true"><circle cx="9" cy="9" r="5.8" stroke="currentColor" stroke-width="1.8"/><path d="M13.5 13.5L17 17" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>';

    form.querySelectorAll('select[data-cselect]').forEach(function (selectEl) {
      var mode = selectEl.getAttribute('data-cselect') || 'default';
      var isPhone = mode === 'phone';
      var title = selectEl.getAttribute('data-cselect-title') || 'Selecionar opção';
      var triggerId = (selectEl.id || ('cselect-' + Math.random().toString(36).slice(2, 7))) + '-trigger';
      var listboxId = triggerId + '-listbox';

      var wrap = document.createElement('div');
      wrap.className = 'ca-cselect' + (isPhone ? ' ca-cselect--phone' : '');
      selectEl.parentNode.insertBefore(wrap, selectEl);
      wrap.appendChild(selectEl);

      var trigger = document.createElement('button');
      trigger.type = 'button';
      trigger.id = triggerId;
      trigger.className = 'ca-cselect-trigger';
      trigger.setAttribute('role', 'combobox');
      trigger.setAttribute('aria-haspopup', 'listbox');
      trigger.setAttribute('aria-expanded', 'false');
      trigger.setAttribute('aria-controls', listboxId);
      trigger.setAttribute('aria-label', title);

      var valueSpan = document.createElement('span');
      valueSpan.className = 'ca-cselect-value';
      trigger.appendChild(valueSpan);
      trigger.insertAdjacentHTML('beforeend', chevronSvg);
      wrap.appendChild(trigger);

      function getOptionItems() {
        var items = [];
        for (var i = 0; i < selectEl.options.length; i++) {
          var opt = selectEl.options[i];
          var countryCode = opt.getAttribute('data-country') || '';
          var countryObj = isPhone ? PHONE_COUNTRIES.find(function (c) { return c.code === countryCode; }) : null;
          items.push({
            index: i,
            value: opt.value,
            text: opt.textContent || '',
            country: countryObj,
            searchKey: normalizeSearchText(
              countryObj
                ? (countryObj.name + ' ' + countryObj.code + ' ' + countryObj.ddi + ' ' + digitsOnly(countryObj.ddi))
                : opt.textContent
            )
          });
        }
        return items;
      }

      function renderTrigger() {
        var idx = selectEl.selectedIndex >= 0 ? selectEl.selectedIndex : 0;
        var opt = selectEl.options[idx];
        if (isPhone) {
          var code = opt ? opt.getAttribute('data-country') : 'BR';
          var country = PHONE_COUNTRIES.find(function (c) { return c.code === code; }) || PHONE_COUNTRIES[0];
          var ddiText = country.code === 'OTHER' ? 'Outro' : country.ddi;
          valueSpan.className = 'ca-cselect-value';
          valueSpan.innerHTML = renderCountryFlagSvg(country.code) + '<span class="ca-ddi-code">' + escapeHtml(ddiText) + '</span>';
          trigger.setAttribute('aria-label', title + ': ' + country.name + ' ' + country.ddi);
        } else {
          var txt = opt ? opt.textContent : 'Selecione...';
          var isPlaceholder = !opt || !opt.value;
          valueSpan.className = 'ca-cselect-value' + (isPlaceholder ? ' is-placeholder' : '');
          valueSpan.textContent = txt;
          trigger.setAttribute('aria-label', title + ': ' + txt);
        }
      }

      function openMenu() {
        if (activeCustomSelect && activeCustomSelect.trigger === trigger) {
          closeActiveCustomSelect(true);
          return;
        }
        closeActiveCustomSelect(false);

        var panel = document.createElement('div');
        panel.className = 'ca-cselect-accordion' + (isPhone ? ' ca-cselect-accordion--phone' : '');

        var searchInput = null;
        if (isPhone) {
          var searchWrap = document.createElement('div');
          searchWrap.className = 'ca-cselect-search-wrap';
          searchWrap.innerHTML = '<div class="ca-cselect-search-box">' + searchSvg +
            '<input type="search" class="ca-cselect-search" placeholder="Buscar país, sigla ou DDI (+55)..." autocomplete="off" aria-label="Buscar país ou DDI"></div>';
          panel.appendChild(searchWrap);
          searchInput = searchWrap.querySelector('input');
        }

        var list = document.createElement('ul');
        list.id = listboxId;
        list.className = 'ca-cselect-list';
        list.setAttribute('role', 'listbox');
        list.setAttribute('aria-label', title);
        panel.appendChild(list);

        // Monta o painel diretamente no fluxo da ficha (efeito sanfona, sem tela separada)
        var phoneFieldHost = isPhone ? wrap.closest('.ca-reg-phone-field') : null;
        var phoneRow = phoneFieldHost ? phoneFieldHost.querySelector('.ca-reg-phone-row') : null;
        if (phoneFieldHost && phoneRow && phoneRow.nextSibling) {
          phoneFieldHost.insertBefore(panel, phoneRow.nextSibling);
        } else if (phoneFieldHost) {
          phoneFieldHost.appendChild(panel);
        } else {
          wrap.appendChild(panel);
        }

        var allItems = getOptionItems();
        var filtered = allItems.slice();
        var activeIdx = Math.max(0, filtered.findIndex(function (it) { return it.index === selectEl.selectedIndex; }));

        function commitSelection(item) {
          selectEl.selectedIndex = item.index;
          renderTrigger();
          selectEl.dispatchEvent(new Event('change', { bubbles: true }));
          closeActiveCustomSelect(true);
        }

        function renderOptions() {
          list.innerHTML = '';
          if (!filtered.length) {
            var empty = document.createElement('li');
            empty.className = 'ca-cselect-empty';
            empty.textContent = isPhone ? 'Nenhum país encontrado.' : 'Nenhuma opção encontrada.';
            list.appendChild(empty);
            return;
          }
          if (activeIdx >= filtered.length) activeIdx = 0;
          if (activeIdx < 0) activeIdx = 0;

          filtered.forEach(function (item, idx) {
            var isSel = item.index === selectEl.selectedIndex;
            var li = document.createElement('li');
            li.setAttribute('role', 'presentation');
            var btn = document.createElement('button');
            btn.type = 'button';
            btn.className = 'ca-cselect-option' + (isSel ? ' is-selected' : '') + (idx === activeIdx ? ' is-active' : '');
            btn.setAttribute('role', 'option');
            btn.setAttribute('aria-selected', isSel ? 'true' : 'false');
            btn.setAttribute('data-opt-idx', String(idx));

            if (isPhone && item.country) {
              btn.innerHTML = '<span class="ca-cselect-option-main">' +
                  renderCountryFlagSvg(item.country.code) +
                  '<span class="ca-cselect-option-label">' + escapeHtml(item.country.name) + '</span>' +
                '</span>' +
                '<span class="ca-cselect-option-meta">' +
                  '<span>' + escapeHtml(item.country.ddi) + '</span>' +
                  (isSel ? checkSvg : '') +
                '</span>';
            } else {
              btn.innerHTML = '<span class="ca-cselect-option-main">' +
                  '<span class="ca-cselect-option-label">' + escapeHtml(item.text) + '</span>' +
                '</span>' +
                (isSel ? checkSvg : '');
            }

            btn.addEventListener('click', function () { commitSelection(item); });
            btn.addEventListener('mouseenter', function () { activeIdx = idx; updateActiveVisual(); });
            li.appendChild(btn);
            list.appendChild(li);
          });
        }

        function updateActiveVisual() {
          var btns = list.querySelectorAll('.ca-cselect-option');
          btns.forEach(function (b, idx) {
            b.classList.toggle('is-active', idx === activeIdx);
          });
          var cur = btns[activeIdx];
          if (cur && typeof cur.scrollIntoView === 'function') {
            cur.scrollIntoView({ block: 'nearest' });
          }
        }

        function handleKeyDown(e) {
          if (e.key === 'Escape') {
            e.preventDefault();
            closeActiveCustomSelect(true);
            return;
          }
          if (e.key === 'Tab') {
            closeActiveCustomSelect(false);
            return;
          }
          if (!filtered.length) return;
          if (e.key === 'ArrowDown') {
            e.preventDefault();
            activeIdx = (activeIdx + 1) % filtered.length;
            updateActiveVisual();
          } else if (e.key === 'ArrowUp') {
            e.preventDefault();
            activeIdx = (activeIdx - 1 + filtered.length) % filtered.length;
            updateActiveVisual();
          } else if (e.key === 'Home') {
            e.preventDefault();
            activeIdx = 0;
            updateActiveVisual();
          } else if (e.key === 'End') {
            e.preventDefault();
            activeIdx = filtered.length - 1;
            updateActiveVisual();
          } else if (e.key === 'Enter' || (e.key === ' ' && document.activeElement !== searchInput)) {
            e.preventDefault();
            if (filtered[activeIdx]) commitSelection(filtered[activeIdx]);
          }
        }

        function handleOutsidePointer(e) {
          if (panel.contains(e.target) || trigger.contains(e.target)) return;
          closeActiveCustomSelect(false);
        }

        renderOptions();

        wrap.classList.add('is-open');
        trigger.setAttribute('aria-expanded', 'true');
        requestAnimationFrame(function () {
          panel.classList.add('is-visible');
          var selectedBtn = list.querySelector('.ca-cselect-option.is-selected');
          if (selectedBtn && typeof selectedBtn.scrollIntoView === 'function') {
            selectedBtn.scrollIntoView({ block: 'nearest' });
          }
          if (searchInput && window.innerWidth > 768) {
            searchInput.focus();
          }
        });

        document.addEventListener('keydown', handleKeyDown);
        document.addEventListener('pointerdown', handleOutsidePointer, true);

        if (searchInput) {
          searchInput.addEventListener('input', function () {
            var q = normalizeSearchText(searchInput.value.trim());
            filtered = q
              ? allItems.filter(function (it) { return it.searchKey.indexOf(q) !== -1; })
              : allItems.slice();
            activeIdx = 0;
            renderOptions();
          });
        }

        activeCustomSelect = {
          wrap: wrap,
          trigger: trigger,
          portal: panel,
          onCleanup: function () {
            document.removeEventListener('keydown', handleKeyDown);
            document.removeEventListener('pointerdown', handleOutsidePointer, true);
          }
        };
      }

      trigger.addEventListener('click', openMenu);
      trigger.addEventListener('keydown', function (e) {
        if (e.key === 'ArrowDown' || e.key === 'ArrowUp' || e.key === 'Enter' || e.key === ' ') {
          if (!activeCustomSelect || activeCustomSelect.trigger !== trigger) {
            e.preventDefault();
            openMenu();
          }
        }
      });

      selectEl.addEventListener('change', renderTrigger);
      renderTrigger();
    });
  }

  function enhanceBirthDatePicker(form) {
    var input = form.querySelector('#reg-birth-date');
    if (!input || input.dataset.dpEnhanced === '1') return;
    input.dataset.dpEnhanced = '1';

    var MONTHS = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'];
    var MONTHS_SHORT = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'];
    var WEEKDAYS = ['D', 'S', 'T', 'Q', 'Q', 'S', 'S'];

    var today = new Date();
    var maxDate = new Date(today.getFullYear() - 18, today.getMonth(), today.getDate());
    var minYear = 1920;
    var maxYear = maxDate.getFullYear();

    function pad2(n) { return n < 10 ? '0' + n : String(n); }
    function toIso(y, m, d) { return y + '-' + pad2(m + 1) + '-' + pad2(d); }
    function parseIso(str) {
      if (!str || !/^\d{4}-\d{2}-\d{2}$/.test(str)) return null;
      var parts = str.split('-').map(Number);
      var dt = new Date(parts[0], parts[1] - 1, parts[2]);
      if (dt.getFullYear() !== parts[0] || dt.getMonth() !== parts[1] - 1 || dt.getDate() !== parts[2]) return null;
      return dt;
    }
    function formatBr(dt) {
      return pad2(dt.getDate()) + '/' + pad2(dt.getMonth() + 1) + '/' + dt.getFullYear();
    }
    function isDisabledDate(y, m, d) {
      var candidate = new Date(y, m, d);
      if (candidate > maxDate) return true;
      if (y < minYear) return true;
      return false;
    }

    var calSvg = '<svg class="ca-dp-icon" viewBox="0 0 20 20" fill="none" aria-hidden="true"><rect x="3" y="4.5" width="14" height="12.5" rx="2.2" stroke="currentColor" stroke-width="1.6"/><path d="M6.5 2.8V5.6M13.5 2.8V5.6M3 8.2H17" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>';
    var chevronSvg = '<svg class="ca-cselect-chevron" viewBox="0 0 20 20" fill="none" aria-hidden="true"><path d="M5.5 7.5L10 12L14.5 7.5" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>';

    var wrap = document.createElement('div');
    wrap.className = 'ca-datepicker';
    input.parentNode.insertBefore(wrap, input);
    input.classList.add('ca-sr-select');
    input.setAttribute('tabindex', '-1');
    input.setAttribute('aria-hidden', 'true');
    wrap.appendChild(input);

    var trigger = document.createElement('button');
    trigger.type = 'button';
    trigger.id = 'reg-birth-date-trigger';
    trigger.className = 'ca-cselect-trigger ca-dp-trigger';
    trigger.setAttribute('aria-haspopup', 'dialog');
    trigger.setAttribute('aria-expanded', 'false');

    var valueSpan = document.createElement('span');
    valueSpan.className = 'ca-cselect-value';
    trigger.appendChild(valueSpan);
    trigger.insertAdjacentHTML('beforeend', chevronSvg);
    wrap.appendChild(trigger);

    var fieldLabel = wrap.parentNode ? wrap.parentNode.querySelector('label[for="reg-birth-date"]') : null;
    if (fieldLabel) fieldLabel.setAttribute('for', 'reg-birth-date-trigger');

    function renderTrigger() {
      var parsed = parseIso(input.value);
      if (parsed) {
        valueSpan.className = 'ca-cselect-value';
        valueSpan.innerHTML = calSvg + '<span>' + escapeHtml(formatBr(parsed)) + '</span>';
        trigger.setAttribute('aria-label', 'Data de nascimento: ' + formatBr(parsed));
      } else {
        valueSpan.className = 'ca-cselect-value is-placeholder';
        valueSpan.innerHTML = calSvg + '<span>Selecione a data de nascimento</span>';
        trigger.setAttribute('aria-label', 'Selecionar data de nascimento');
      }
    }

    function openPicker() {
      if (activeCustomSelect && activeCustomSelect.trigger === trigger) {
        closeActiveCustomSelect(true);
        return;
      }
      closeActiveCustomSelect(false);

      var selected = parseIso(input.value);
      var viewYear = selected ? selected.getFullYear() : Math.min(maxYear, Math.max(minYear, today.getFullYear() - 30));
      var viewMonth = selected ? selected.getMonth() : today.getMonth();
      var mode = 'days'; // 'days' | 'months' | 'years'
      var yearPageStart = Math.floor(viewYear / 12) * 12;

      var panel = document.createElement('div');
      panel.className = 'ca-datepicker-panel';
      panel.setAttribute('role', 'dialog');
      panel.setAttribute('aria-label', 'Calendário de data de nascimento');

      function clampMonth() {
        if (viewYear > maxYear) { viewYear = maxYear; viewMonth = Math.min(viewMonth, maxDate.getMonth()); }
        if (viewYear === maxYear && viewMonth > maxDate.getMonth()) viewMonth = maxDate.getMonth();
        if (viewYear < minYear) { viewYear = minYear; viewMonth = 0; }
      }

      function renderPanel() {
        clampMonth();
        panel.innerHTML = '';

        var head = document.createElement('div');
        head.className = 'ca-dp-head';

        var prevBtn = document.createElement('button');
        prevBtn.type = 'button';
        prevBtn.className = 'ca-dp-nav';
        prevBtn.setAttribute('aria-label', mode === 'years' ? 'Anos anteriores' : 'Mês anterior');
        prevBtn.innerHTML = '&#8249;';

        var nextBtn = document.createElement('button');
        nextBtn.type = 'button';
        nextBtn.className = 'ca-dp-nav';
        nextBtn.setAttribute('aria-label', mode === 'years' ? 'Próximos anos' : 'Próximo mês');
        nextBtn.innerHTML = '&#8250;';

        var titleGroup = document.createElement('div');
        titleGroup.className = 'ca-dp-title-group';

        var monthBtn = document.createElement('button');
        monthBtn.type = 'button';
        monthBtn.className = 'ca-dp-pill' + (mode === 'months' ? ' is-active' : '');
        monthBtn.textContent = MONTHS[viewMonth];
        monthBtn.addEventListener('click', function () {
          mode = (mode === 'months') ? 'days' : 'months';
          renderPanel();
        });

        var yearBtn = document.createElement('button');
        yearBtn.type = 'button';
        yearBtn.className = 'ca-dp-pill' + (mode === 'years' ? ' is-active' : '');
        yearBtn.textContent = String(viewYear);
        yearBtn.addEventListener('click', function () {
          mode = (mode === 'years') ? 'days' : 'years';
          yearPageStart = Math.floor(viewYear / 12) * 12;
          renderPanel();
        });

        titleGroup.appendChild(monthBtn);
        titleGroup.appendChild(yearBtn);

        if (mode === 'years') {
          prevBtn.disabled = yearPageStart <= minYear;
          nextBtn.disabled = yearPageStart + 11 >= maxYear;
          prevBtn.addEventListener('click', function () { yearPageStart = Math.max(minYear, yearPageStart - 12); renderPanel(); });
          nextBtn.addEventListener('click', function () { yearPageStart = Math.min(maxYear - 11, yearPageStart + 12); renderPanel(); });
        } else if (mode === 'months') {
          prevBtn.disabled = viewYear <= minYear;
          nextBtn.disabled = viewYear >= maxYear;
          prevBtn.addEventListener('click', function () { viewYear = Math.max(minYear, viewYear - 1); renderPanel(); });
          nextBtn.addEventListener('click', function () { viewYear = Math.min(maxYear, viewYear + 1); renderPanel(); });
        } else {
          prevBtn.disabled = viewYear === minYear && viewMonth === 0;
          nextBtn.disabled = viewYear === maxYear && viewMonth >= maxDate.getMonth();
          prevBtn.addEventListener('click', function () {
            viewMonth -= 1;
            if (viewMonth < 0) { viewMonth = 11; viewYear -= 1; }
            renderPanel();
          });
          nextBtn.addEventListener('click', function () {
            viewMonth += 1;
            if (viewMonth > 11) { viewMonth = 0; viewYear += 1; }
            renderPanel();
          });
        }

        head.appendChild(prevBtn);
        head.appendChild(titleGroup);
        head.appendChild(nextBtn);
        panel.appendChild(head);

        if (mode === 'years') {
          var yGrid = document.createElement('div');
          yGrid.className = 'ca-dp-grid-3';
          for (var y = yearPageStart; y < yearPageStart + 12; y++) {
            (function (yr) {
              var b = document.createElement('button');
              b.type = 'button';
              b.className = 'ca-dp-cell' + (yr === viewYear ? ' is-selected' : '');
              b.textContent = String(yr);
              b.disabled = yr < minYear || yr > maxYear;
              b.addEventListener('click', function () {
                viewYear = yr;
                mode = 'months';
                renderPanel();
              });
              yGrid.appendChild(b);
            })(y);
          }
          panel.appendChild(yGrid);
        } else if (mode === 'months') {
          var mGrid = document.createElement('div');
          mGrid.className = 'ca-dp-grid-3';
          MONTHS_SHORT.forEach(function (label, mIdx) {
            var b = document.createElement('button');
            b.type = 'button';
            b.className = 'ca-dp-cell' + (mIdx === viewMonth ? ' is-selected' : '');
            b.textContent = label;
            b.disabled = viewYear === maxYear && mIdx > maxDate.getMonth();
            b.addEventListener('click', function () {
              viewMonth = mIdx;
              mode = 'days';
              renderPanel();
            });
            mGrid.appendChild(b);
          });
          panel.appendChild(mGrid);
        } else {
          var wkRow = document.createElement('div');
          wkRow.className = 'ca-dp-weekdays';
          WEEKDAYS.forEach(function (w) {
            var s = document.createElement('span');
            s.textContent = w;
            wkRow.appendChild(s);
          });
          panel.appendChild(wkRow);

          var dGrid = document.createElement('div');
          dGrid.className = 'ca-dp-days';
          var firstDay = new Date(viewYear, viewMonth, 1).getDay();
          var daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();

          for (var pad = 0; pad < firstDay; pad++) {
            var blank = document.createElement('span');
            blank.className = 'ca-dp-blank';
            dGrid.appendChild(blank);
          }

          for (var day = 1; day <= daysInMonth; day++) {
            (function (dNum) {
              var b = document.createElement('button');
              b.type = 'button';
              var dis = isDisabledDate(viewYear, viewMonth, dNum);
              var isSel = selected && selected.getFullYear() === viewYear && selected.getMonth() === viewMonth && selected.getDate() === dNum;
              b.className = 'ca-dp-day' + (isSel ? ' is-selected' : '');
              b.textContent = String(dNum);
              b.disabled = dis;
              b.addEventListener('click', function () {
                input.value = toIso(viewYear, viewMonth, dNum);
                input.dispatchEvent(new Event('input', { bubbles: true }));
                input.dispatchEvent(new Event('change', { bubbles: true }));
                renderTrigger();
                closeActiveCustomSelect(true);
              });
              dGrid.appendChild(b);
            })(day);
          }
          panel.appendChild(dGrid);
        }

        var foot = document.createElement('div');
        foot.className = 'ca-dp-foot';
        foot.innerHTML = '<span class="ca-dp-foot-note">Mínimo 18 anos</span>' +
          '<button type="button" class="ca-dp-close-btn">Fechar</button>';
        foot.querySelector('.ca-dp-close-btn').addEventListener('click', function () {
          closeActiveCustomSelect(true);
        });
        panel.appendChild(foot);
      }

      function handleKeyDown(e) {
        if (e.key === 'Escape') {
          e.preventDefault();
          closeActiveCustomSelect(true);
        }
      }

      function handleOutsidePointer(e) {
        if (panel.contains(e.target) || trigger.contains(e.target)) return;
        closeActiveCustomSelect(false);
      }

      renderPanel();
      wrap.appendChild(panel);
      wrap.classList.add('is-open');
      trigger.setAttribute('aria-expanded', 'true');
      requestAnimationFrame(function () {
        panel.classList.add('is-visible');
      });

      document.addEventListener('keydown', handleKeyDown);
      document.addEventListener('pointerdown', handleOutsidePointer, true);

      activeCustomSelect = {
        wrap: wrap,
        trigger: trigger,
        portal: panel,
        onCleanup: function () {
          document.removeEventListener('keydown', handleKeyDown);
          document.removeEventListener('pointerdown', handleOutsidePointer, true);
        }
      };
    }

    trigger.addEventListener('click', openPicker);
    trigger.addEventListener('keydown', function (e) {
      if (e.key === 'ArrowDown' || e.key === 'Enter' || e.key === ' ') {
        if (!activeCustomSelect || activeCustomSelect.trigger !== trigger) {
          e.preventDefault();
          openPicker();
        }
      }
    });

    input.addEventListener('change', renderTrigger);
    renderTrigger();
  }

  function bindRegistrationForm() {
    var form = document.getElementById('form-ca-registration');
    if (!form) return;
    enhanceRegistrationSelects(form);
    enhanceBirthDatePicker(form);
    form.querySelectorAll('[data-phone-ddi]').forEach(function (sel) {
      sel.addEventListener('change', function () { syncPhoneField(sel.getAttribute('data-phone-ddi')); });
    });
    form.querySelectorAll('.ca-reg-custom-ddi').forEach(function (input) {
      input.addEventListener('input', function () {
        var digits = digitsOnly(this.value).slice(0, 4);
        this.value = digits ? '+' + digits : '';
        var prefix = this.id.replace(/-custom-ddi$/, '');
        var sel = document.querySelector('[data-phone-ddi="' + prefix + '"]');
        if (sel && sel.selectedIndex >= 0) {
          var opt = sel.options[sel.selectedIndex];
          if (opt && opt.getAttribute('data-country') === 'OTHER') opt.value = digits ? '+' + digits : '+';
        }
      });
    });
    form.querySelectorAll('.ca-reg-area, .ca-reg-number').forEach(function (input) {
      input.addEventListener('input', function () {
        this.value = digitsOnly(this.value).slice(0, this.classList.contains('ca-reg-area') ? 3 : 15);
      });
    });
    var relSelect = document.getElementById('reg-emergency-relation-select');
    var relCustomWrap = document.getElementById('reg-emergency-relation-custom-wrap');
    var relInput = document.getElementById('reg-emergency-relation');
    if (relSelect && relInput) {
      relSelect.addEventListener('change', function () {
        var v = relSelect.value;
        if (v === 'Outro') {
          if (relCustomWrap) relCustomWrap.hidden = false;
          if (EMERGENCY_RELATIONS.indexOf(relInput.value) !== -1) relInput.value = '';
          relInput.focus();
        } else {
          if (relCustomWrap) relCustomWrap.hidden = true;
          relInput.value = v;
        }
      });
    }
    var docType = document.getElementById('reg-doc-type');
    var docNum = document.getElementById('reg-doc-number');
    var docHint = document.getElementById('reg-doc-hint');
    if (docType && docNum) {
      docType.addEventListener('change', function () {
        var isCpf = docType.value === 'cpf';
        docNum.value = isCpf ? formatCpf(docNum.value) : digitsOnly(docNum.value) ? docNum.value : docNum.value.replace(/[^A-Za-z0-9\-]/g, '');
        docNum.setAttribute('inputmode', isCpf ? 'numeric' : 'text');
        docNum.setAttribute('maxlength', isCpf ? '14' : '32');
        docNum.placeholder = isCpf ? '000.000.000-00' : 'Número do passaporte';
        if (docHint) docHint.textContent = isCpf ? 'CPF com validação. Apenas números.' : 'Passaporte sem máscara de CPF.';
      });
      docNum.addEventListener('input', function () {
        if (docType.value === 'cpf') {
          var pos = docNum.selectionStart;
          var oldLen = docNum.value.length;
          docNum.value = formatCpf(docNum.value);
          var newLen = docNum.value.length;
          try { docNum.setSelectionRange(pos + (newLen - oldLen), pos + (newLen - oldLen)); } catch (e) {}
        } else {
          docNum.value = docNum.value.replace(/[^A-Za-z0-9\-]/g, '').slice(0, 32);
        }
      });
    }
    form.querySelectorAll('input[name="reg-referred"]').forEach(function (radio) {
      radio.addEventListener('change', function () {
        form.querySelectorAll('.ca-reg-radio').forEach(function (lbl) {
          var inp = lbl.querySelector('input[type="radio"]');
          lbl.classList.toggle('is-checked', !!(inp && inp.checked));
        });
        var wrap = document.getElementById('reg-referred-by-wrap');
        var yes = form.querySelector('input[name="reg-referred"]:checked');
        var show = yes && yes.value === 'yes';
        if (wrap) wrap.hidden = !show;
        var byName = document.getElementById('reg-referred-by-name');
        if (!show && byName) byName.value = '';
      });
    });
    form.querySelectorAll('input[name="reg-has-ticket"]').forEach(function (radio) {
      radio.addEventListener('change', function () {
        form.querySelectorAll('input[name="reg-has-ticket"]').forEach(function (r) {
          var lbl = r.closest('label');
          if (lbl) lbl.classList.toggle('is-checked', !!r.checked);
        });
      });
    });
    form.addEventListener('submit', saveRegistration);
  }

  function setRegistrationFeedback(message, type) {
    var el = document.getElementById('ca-registration-feedback');
    if (!el) return;
    el.textContent = message || '';
    el.className = 'ca-reg-feedback' + (type ? ' is-' + type : '');
  }

  function validateRegistrationForm() {
    var errors = [];
    var fullName = (document.getElementById('reg-full-name') || {}).value || '';
    var email = (document.getElementById('reg-email') || {}).value || '';
    var docType = (document.getElementById('reg-doc-type') || {}).value || '';
    var docNumber = (document.getElementById('reg-doc-number') || {}).value || '';
    var birthDate = (document.getElementById('reg-birth-date') || {}).value || '';
    var city = (document.getElementById('reg-city') || {}).value || '';
    var st = (document.getElementById('reg-state') || {}).value || '';
    var country = (document.getElementById('reg-country') || {}).value || '';
    var emergencyName = (document.getElementById('reg-emergency-name') || {}).value || '';
    var emergencyRelation = (document.getElementById('reg-emergency-relation') || {}).value || '';
    var danceLevel = (document.getElementById('reg-dance-level') || {}).value || '';
    var previousEditions = (document.getElementById('reg-previous-editions') || {}).value || '';
    var referredEl = document.querySelector('input[name="reg-referred"]:checked');
    var hasTicketEl = document.querySelector('input[name="reg-has-ticket"]:checked');
    var referredByName = (document.getElementById('reg-referred-by-name') || {}).value || '';
    var termsAccepted = !!(document.getElementById('reg-terms-accepted') && document.getElementById('reg-terms-accepted').checked);
    var imageAuthorization = !!(document.getElementById('reg-image-authorization') && document.getElementById('reg-image-authorization').checked);

    if (!fullName.trim()) errors.push('Informe o nome completo.');
    if (!String(email).trim()) errors.push('E-mail da conta autenticada não disponível.');
    var phoneErr = validatePhone('reg-phone', 'Telefone/WhatsApp');
    if (phoneErr) errors.push(phoneErr);
    if (!['cpf', 'passport'].includes(docType)) errors.push('Selecione o tipo de documento.');
    if (docType === 'cpf') {
      if (!isValidCpf(docNumber)) errors.push('CPF inválido. Confira os dígitos.');
    } else {
      var pass = String(docNumber).replace(/[^A-Za-z0-9\-]/g, '').trim();
      if (pass.length < 5) errors.push('Informe um passaporte válido.');
    }
    if (!birthDate) errors.push('Informe a data de nascimento.');
    if (birthDate && isFutureDate(birthDate)) errors.push('Data de nascimento não pode ser futura.');
    var age = ageFromBirthDate(birthDate);
    if (age !== null && age < 18) errors.push('A inscrição é permitida apenas para maiores de 18 anos.');
    if (!city.trim()) errors.push('Informe a cidade.');
    if (!st.trim()) errors.push('Informe o estado/província.');
    if (!country.trim()) errors.push('Informe o país.');
    if (!emergencyName.trim()) errors.push('Informe o nome do contato de emergência.');
    if (!emergencyRelation.trim()) errors.push('Informe a relação do contato de emergência.');
    var emPhoneErr = validatePhone('reg-emergency-phone', 'Telefone de emergência');
    if (emPhoneErr) errors.push(emPhoneErr);
    if (!danceLevel.trim()) errors.push('Selecione o nível de dança.');
    if (!previousEditions) errors.push('Selecione as participações anteriores.');
    if (!referredEl) errors.push('Informe se você recebeu indicação.');
    if (!hasTicketEl) errors.push('Informe se você já comprou o seu ingresso.');
    var hasTicket = hasTicketEl ? hasTicketEl.value === 'yes' : false;
    var referred = referredEl ? referredEl.value === 'yes' : false;
    if (referred && !referredByName.trim()) errors.push('Informe o nome de quem indicou.');
    if (!termsAccepted) errors.push('É necessário aceitar os termos do evento.');
    if (!REGISTRATION_TERMS_URL) errors.push('Link oficial dos termos não configurado. O envio está bloqueado até confirmação da URL real.');

    return {
      ok: errors.length === 0,
      errors: errors,
      payload: {
        full_name: fullName.trim(),
        phone_ddi: collectPhone('reg-phone').ddi,
        phone_area_code: collectPhone('reg-phone').area,
        phone_number: collectPhone('reg-phone').number,
        document_type: docType,
        document_number: docType === 'cpf' ? digitsOnly(docNumber) : String(docNumber).replace(/[^A-Za-z0-9\-]/g, '').trim(),
        birth_date: birthDate,
        residence_city: city.trim(),
        residence_state: st.trim(),
        residence_country: country.trim(),
        emergency_contact_name: emergencyName.trim(),
        emergency_contact_relation: emergencyRelation.trim(),
        emergency_phone_ddi: collectPhone('reg-emergency-phone').ddi,
        emergency_phone_area_code: collectPhone('reg-emergency-phone').area,
        emergency_phone_number: collectPhone('reg-emergency-phone').number,
        dance_level: danceLevel.trim(),
        previous_editions: previousEditions,
        referred: referred,
        referred_by_name: referred ? referredByName.trim() : null,
        has_purchased_ticket: hasTicket,
        terms_accepted: true,
        terms_version: REGISTRATION_TERMS_VERSION,
        image_authorization: !!imageAuthorization
      }
    };
  }

  async function loadRegistration() {
    var client = getClient();
    var container = document.getElementById('ca-registration-container');
    if (!client) return;
    await ensureAdminPreviewAccess(client);
    try {
      var res = await client.rpc('bdc2027_customer_get_registration_form');
      if (res.error) {
        if (res.error.code === '42501') {
          var msg = res.error.message || '';
          if (/conta.*desativad|suspens/i.test(msg)) { showAccountBlocked(msg); return; }
          state.registrationEligible = false;
          state.registrationEligibilityReason = 'no_confirmed_order';
          state.registrationState = 'blocked_no_confirmed_order';
          state.registration = null;
          state.registrationLoaded = true;
          state.adminPreviewActive = state.adminPreviewAllowed;
          renderRegistration();
          return;
        }
        throw res.error;
      }
      var data = res.data || {};
      if (!data.success) throw new Error(data.message || 'Não foi possível carregar a ficha.');
      state.registrationEligible = !!data.eligible;
      state.registrationEligibilityReason = data.eligibility_reason || null;
      state.registrationState = data.state || null;
      state.registrationOrder = data.order || null;
      state.registrationOwnTicketPurchase = !!data.own_ticket_purchase;
      state.registrationPrefill = data.prefill || null;
      state.registration = data.form || null;
      state.registrationLoaded = true;
      state.adminPreviewActive = state.adminPreviewAllowed && !state.registrationEligible;
      renderRegistration();
    } catch (err) {
      if (err && err.code === '42501') { showAccountBlocked(err.message); return; }
      if (state.adminPreviewAllowed) {
        state.registrationEligible = false;
        state.registrationLoaded = true;
        state.adminPreviewActive = true;
        renderRegistration();
        return;
      }
      if (container) {
        container.innerHTML = '<div class="ca-reg-card ca-reg-state-card"><span class="ca-reg-state-eyebrow">Sua ficha</span><span class="ca-reg-status is-error"><i aria-hidden="true"></i>Não foi possível carregar</span><h3 class="ca-reg-state-title">Sua ficha não abriu agora.</h3><p class="ca-reg-state-text">Confira sua conexão e tente de novo.</p><div class="ca-reg-state-actions"><button type="button" class="ca-reg-cta" onclick="window.CUSTOMER_AREA.loadRegistration()">Tentar novamente</button></div></div>';
      }
    }
  }

  async function saveRegistration(event) {
    if (event) event.preventDefault();
    if (!state.registrationEligible && state.adminPreviewActive) {
      var previewValidation = validateRegistrationForm();
      if (!previewValidation.ok) {
        setRegistrationFeedback(previewValidation.errors[0], 'error');
        showToast(previewValidation.errors[0], 'error');
        return;
      }
      showHomologationResult(previewValidation.payload);
      return;
    }
    var client = getClient();
    if (!client) return;
    if (!state.registrationEligible) { setRegistrationFeedback('Ficha indisponível: é necessária compra concluída e confirmada.', 'error'); return; }
    var validation = validateRegistrationForm();
    if (!validation.ok) {
      setRegistrationFeedback(validation.errors[0], 'error');
      showToast(validation.errors[0], 'error');
      return;
    }
    var btn = document.getElementById('btn-save-registration');
    if (btn) { btn.disabled = true; btn.textContent = 'Salvando...'; }
    setRegistrationFeedback('Salvando sua ficha...', 'info');
    try {
      var res = await client.rpc('bdc2027_customer_save_registration_form', { p_payload: validation.payload });
      if (res.error) {
        if (res.error.code === '42501') { showAccountBlocked(res.error.message); return; }
        throw res.error;
      }
      var data = res.data || {};
      if (!data.success) throw new Error(data.message || 'Não foi possível salvar a ficha.');
      state.registration = data.form || state.registration;
      state.registrationState = data.state || state.registrationState;
      state.registrationEligible = data.eligible !== false;
      state.registrationOrder = data.order || state.registrationOrder;
      if (typeof data.own_ticket_purchase === 'boolean') state.registrationOwnTicketPurchase = data.own_ticket_purchase;
      state.registrationPrefill = data.prefill || state.registrationPrefill;
      state.registrationLoaded = true;
      renderRegistration();
      var fb = document.getElementById('ca-registration-feedback');
      if (fb) { fb.textContent = ''; fb.className = 'ca-reg-feedback'; }
    } catch (err) {
      if (err && err.code === '42501') { showAccountBlocked(err.message); return; }
      var msg = (err && err.message) || 'Não foi possível salvar a ficha.';
      setRegistrationFeedback(msg, 'error');
      showToast('Erro ao salvar ficha: ' + msg, 'error');
      var btn2 = document.getElementById('btn-save-registration');
      if (btn2) { btn2.disabled = false; btn2.textContent = 'Salvar ficha de inscrição'; }
    }
  }

  function setProfileFeedback(message, kind) {
    var fb = document.getElementById('ca-profile-feedback');
    if (!fb) return;
    fb.hidden = !message;
    fb.textContent = message || '';
    fb.className = 'ca-prof-feedback' + (kind ? ' is-' + kind : '');
  }

  function updateProfileUI(prof) {

    var greeting = document.getElementById('ca-hero-greeting');
    if (greeting) {
      var name = prof.display_name || prof.nickname || prof.full_name || state.user.email.split('@')[0];
      greeting.textContent = 'Olá, ' + name + '!';
    }

    // Avatar (so o lapis, no hero, so na aba Perfil)
    state.avatarUrl = prof.avatar_url || null;
    renderHeaderUser(); // atualiza header e drawer

    // Foto de capa: com capa o hero troca o video pela foto.
    applyHeroCover(prof.cover_url || null);

    // Nickname
    var fNickname = document.getElementById('prof-nickname');
    if (fNickname) fNickname.value = prof.nickname || '';
    state.nickname = prof.nickname || null;
    renderHeaderUser(); // atualiza header e drawer

    var fName = document.getElementById('prof-name');
    if (fName) fName.value = prof.full_name || '';
    var fEmail = document.getElementById('prof-email');
    if (fEmail) fEmail.value = prof.email || state.user.email || '';
    var fPhone = document.getElementById('prof-phone');
    if (fPhone) fPhone.value = prof.phone || '';
  }

  // -----------------------------------------------------------
  // 9.0 EDITOR DE RECORTE DA FOTO DE PERFIL (OS Foto Interativa)
  // -----------------------------------------------------------
  var AVATAR_EDITOR_MAX_SOURCE_BYTES = 20 * 1024 * 1024;
  var AVATAR_EDITOR_OUTPUT_SIZE = 512;
  var AVATAR_EDITOR_MAX_STORED_BYTES = 2 * 1024 * 1024;
  var AVATAR_EDITOR_MIN_ZOOM = 1;
  var AVATAR_EDITOR_MAX_ZOOM = 4;

  function isSupportedAvatarImage(file) {
    if (!file) return false;
    if (file.type) {
      return file.type === 'image/jpeg' || file.type === 'image/png' || file.type === 'image/webp';
    }
    return /\.(jpe?g|png|webp)$/i.test(file.name || '');
  }

  function openAvatarCropEditor(file) { openPhotoCropEditor(file, 'avatar'); }
  function openCoverCropEditor(file) { openPhotoCropEditor(file, 'cover'); }

  function openPhotoCropEditor(file, kind) {
    var isCover = kind === 'cover';
    if (!file || !isSupportedAvatarImage(file)) {
      showToast('Selecione uma imagem JPG, PNG ou WebP.', 'error');
      return;
    }
    if (file.size > AVATAR_EDITOR_MAX_SOURCE_BYTES) {
      showToast('A imagem deve ter no máximo 20 MB.', 'error');
      return;
    }
    if (document.getElementById('ca-avatar-editor-overlay')) return;

    var objectUrl = URL.createObjectURL(file);
    var overlay = document.createElement('div');
    overlay.id = 'ca-avatar-editor-overlay';
    overlay.className = 'ca-avatar-editor-overlay' + (isCover ? ' is-cover' : '');
    overlay.innerHTML =
      '<div class="ca-avatar-editor-card" role="dialog" aria-modal="true" aria-labelledby="ca-avatar-editor-title" aria-describedby="ca-avatar-editor-desc">' +
        '<button type="button" class="ca-avatar-editor-close" id="ca-avatar-editor-close" aria-label="Fechar editor de foto">&times;</button>' +
        '<div class="ca-avatar-editor-head">' +
          '<span class="ca-prof-modal-eyebrow">' + (isCover ? 'Foto de capa' : 'Foto do perfil') + '</span>' +
          '<h3 class="ca-avatar-editor-title" id="ca-avatar-editor-title">' + (isCover ? 'Ajuste sua capa' : 'Ajuste sua foto') + '</h3>' +
          '<p class="ca-avatar-editor-desc" id="ca-avatar-editor-desc">' + (isCover ? 'Arraste para posicionar e use o zoom. É assim que a capa vai aparecer no topo da sua conta.' : 'Arraste para posicionar, use o zoom e enquadre o rosto dentro do círculo. No celular, use dois dedos para aproximar.') + '</p>' +
        '</div>' +
        '<div class="ca-avatar-editor-stage-wrap">' +
          '<div class="ca-avatar-editor-stage' + (isCover ? ' is-cover' : '') + '" id="ca-avatar-editor-stage" tabindex="0" role="application" aria-label="' + (isCover ? 'Área de ajuste da capa em faixa larga.' : 'Área de recorte circular.') + ' Arraste com o mouse ou o dedo e use as setas do teclado para ajustar a posição.">' +
            '<img class="ca-avatar-editor-img" id="ca-avatar-editor-img" alt="Pré-visualização do recorte da foto" draggable="false">' +
          '</div>' +
        '</div>' +
        '<div class="ca-avatar-editor-zoom-row">' +
          '<label class="ca-avatar-editor-zoom-label" for="ca-avatar-editor-zoom">Zoom</label>' +
          '<input type="range" id="ca-avatar-editor-zoom" class="ca-avatar-editor-zoom" min="100" max="400" step="1" value="100" aria-label="Nível de zoom da foto">' +
          '<output class="ca-avatar-editor-zoom-value" id="ca-avatar-editor-zoom-value" for="ca-avatar-editor-zoom">100%</output>' +
        '</div>' +
        '<div class="ca-avatar-editor-actions">' +
          '<button type="button" class="btn-ca btn-ca-outline" id="ca-avatar-editor-reset">Restaurar</button>' +
          '<button type="button" class="btn-ca btn-ca-gold" id="ca-avatar-editor-apply">' + (isCover ? 'Salvar capa' : 'Salvar foto') + '</button>' +
        '</div>' +
      '</div>';
    document.body.appendChild(overlay);

    var card = overlay.querySelector('.ca-avatar-editor-card');
    var stage = overlay.querySelector('#ca-avatar-editor-stage');
    var imgEl = overlay.querySelector('#ca-avatar-editor-img');
    var zoomInput = overlay.querySelector('#ca-avatar-editor-zoom');
    var zoomValue = overlay.querySelector('#ca-avatar-editor-zoom-value');
    var applyBtn = overlay.querySelector('#ca-avatar-editor-apply');
    var resetBtn = overlay.querySelector('#ca-avatar-editor-reset');
    var closeBtn = overlay.querySelector('#ca-avatar-editor-close');

    var previousBodyOverflow = document.body.style.overflow;
    var previousActiveElement = document.activeElement;
    document.body.style.overflow = 'hidden';

    var naturalW = 0;
    var naturalH = 0;
    var stageW = 0;
    var stageH = 0;
    var baseScale = 1;
    var zoom = AVATAR_EDITOR_MIN_ZOOM;
    var offset = { x: 0, y: 0 };
    var pointers = new Map();
    var pinch = { dist: 0, mid: null };
    var closed = false;

    function closeEditor() {
      if (closed) return;
      closed = true;
      document.removeEventListener('keydown', onDocumentKeyDown);
      window.removeEventListener('resize', handleResize);
      try { URL.revokeObjectURL(objectUrl); } catch (e) {}
      if (overlay.parentNode) overlay.parentNode.removeChild(overlay);
      document.body.style.overflow = previousBodyOverflow;
      if (previousActiveElement && typeof previousActiveElement.focus === 'function' && document.contains(previousActiveElement)) {
        try { previousActiveElement.focus(); } catch (e) {}
      }
    }

    function getFocusable() {
      return Array.prototype.slice
        .call(overlay.querySelectorAll('button:not([disabled]), input:not([disabled]), [tabindex="0"]'))
        .filter(function (el) { return el === stage || el.offsetParent !== null; });
    }

    function onDocumentKeyDown(e) {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        closeEditor();
        return;
      }
      if (e.key !== 'Tab') return;
      var focusables = getFocusable();
      if (!focusables.length) return;
      var first = focusables[0];
      var last = focusables[focusables.length - 1];
      if (e.shiftKey) {
        if (document.activeElement === first || !overlay.contains(document.activeElement)) {
          e.preventDefault();
          last.focus();
        }
      } else if (document.activeElement === last || !overlay.contains(document.activeElement)) {
        e.preventDefault();
        first.focus();
      }
    }

    function measure() {
      var rect = stage.getBoundingClientRect();
      stageW = rect.width || 240;
      stageH = rect.height || stageW;
      if (!naturalW || !naturalH) return;
      baseScale = Math.max(stageW / naturalW, stageH / naturalH);
    }

    function clampOffset() {
      var width = naturalW * baseScale * zoom;
      var height = naturalH * baseScale * zoom;
      var maxX = Math.max(0, (width - stageW) / 2);
      var maxY = Math.max(0, (height - stageH) / 2);
      offset.x = Math.min(maxX, Math.max(-maxX, offset.x));
      offset.y = Math.min(maxY, Math.max(-maxY, offset.y));
    }

    function render() {
      if (!naturalW || !naturalH) return;
      var width = naturalW * baseScale * zoom;
      var height = naturalH * baseScale * zoom;
      imgEl.style.width = width + 'px';
      imgEl.style.height = height + 'px';
      imgEl.style.left = ((stageW - width) / 2 + offset.x) + 'px';
      imgEl.style.top = ((stageH - height) / 2 + offset.y) + 'px';
      var percent = Math.round(zoom * 100);
      zoomInput.value = String(percent);
      zoomValue.textContent = percent + '%';
    }

    function applyZoom(nextZoom, anchor) {
      nextZoom = Math.min(AVATAR_EDITOR_MAX_ZOOM, Math.max(AVATAR_EDITOR_MIN_ZOOM, nextZoom));
      if (!naturalW || !naturalH) {
        zoom = nextZoom;
        return;
      }
      var factor = nextZoom / zoom;
      var ax = anchor ? anchor.x : 0;
      var ay = anchor ? anchor.y : 0;
      offset.x = ax - factor * (ax - offset.x);
      offset.y = ay - factor * (ay - offset.y);
      zoom = nextZoom;
      clampOffset();
      render();
    }

    function resetFraming() {
      zoom = AVATAR_EDITOR_MIN_ZOOM;
      offset.x = 0;
      offset.y = 0;
      clampOffset();
      render();
    }

    function pointFromEvent(e) {
      var rect = stage.getBoundingClientRect();
      return {
        x: e.clientX - rect.left - rect.width / 2,
        y: e.clientY - rect.top - rect.height / 2
      };
    }

    function handleResize() {
      measure();
      clampOffset();
      render();
    }

    function startPinch() {
      var points = Array.from(pointers.values());
      pinch.dist = Math.hypot(points[0].x - points[1].x, points[0].y - points[1].y);
      pinch.mid = {
        x: (points[0].x + points[1].x) / 2,
        y: (points[0].y + points[1].y) / 2
      };
    }

    function buildCroppedFile(callback) {
      var scale = baseScale * zoom;
      var sourceW = stageW / scale;
      var sourceH = stageH / scale;
      var sourceX = -((stageW - naturalW * scale) / 2 + offset.x) / scale;
      var sourceY = -((stageH - naturalH * scale) / 2 + offset.y) / scale;
      sourceX = Math.min(Math.max(0, sourceX), Math.max(0, naturalW - sourceW));
      sourceY = Math.min(Math.max(0, sourceY), Math.max(0, naturalH - sourceH));
      var outW = isCover ? 1600 : AVATAR_EDITOR_OUTPUT_SIZE;
      var outH = isCover ? Math.max(1, Math.round(1600 * stageH / stageW)) : AVATAR_EDITOR_OUTPUT_SIZE;

      var canvas = document.createElement('canvas');
      canvas.width = outW;
      canvas.height = outH;
      var ctx = canvas.getContext('2d');
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.clearRect(0, 0, outW, outH);
      ctx.save();
      if (!isCover) {
        ctx.beginPath();
        ctx.arc(outW / 2, outH / 2, outW / 2, 0, Math.PI * 2);
        ctx.closePath();
        ctx.clip();
      }
      ctx.drawImage(imgEl, sourceX, sourceY, sourceW, sourceH, 0, 0, outW, outH);
      ctx.restore();

      if (isCover) {
        canvas.toBlob(function (blob) {
          if (!blob) { callback(new Error('Não foi possível gerar a capa ajustada.')); return; }
          callback(null, new File([blob], 'cover.jpg', { type: 'image/jpeg' }));
        }, 'image/jpeg', 0.88);
        return;
      }
      canvas.toBlob(function (blob) {
        if (!blob) {
          callback(new Error('Não foi possível gerar a imagem ajustada.'));
          return;
        }
        if (blob.size > AVATAR_EDITOR_MAX_STORED_BYTES) {
          canvas.toBlob(function (jpegBlob) {
            if (!jpegBlob) {
              callback(new Error('Não foi possível gerar a imagem ajustada.'));
              return;
            }
            callback(null, new File([jpegBlob], 'avatar.jpg', { type: 'image/jpeg' }));
          }, 'image/jpeg', 0.9);
          return;
        }
        callback(null, new File([blob], 'avatar.png', { type: 'image/png' }));
      }, 'image/png');
    }

    async function saveCroppedAvatar(croppedFile) {
      var client = getClient();
      if (!client || !state.user || !state.user.id) {
        throw new Error('Sessão expirada. Entre novamente para salvar a foto.');
      }
      var nicknameInput = document.getElementById('prof-nickname');
      var phoneInput = document.getElementById('prof-phone');
      var typedNickname = nicknameInput ? nicknameInput.value.replace(/\s+/g, ' ').trim() : '';
      var typedPhone = phoneInput ? phoneInput.value.trim() : '';
      var storedNickname = (state.profile && state.profile.nickname) || '';
      var storedPhone = (state.profile && state.profile.phone) || '';
      var nickname = typedNickname || storedNickname;
      var phone = typedPhone || storedPhone;
      if (phone && phone.replace(/\D/g, '').length < 8) {
        throw new Error('Telefone/WhatsApp inválido. Confira o número antes de salvar a foto.');
      }

      var filePath = state.user.id + '/avatar';
      var uploadRes = await client.storage
        .from('customer-avatars')
        .upload(filePath, croppedFile, { upsert: true, contentType: croppedFile.type || 'image/png' });
      if (uploadRes && uploadRes.error) throw uploadRes.error;

      var pubRes = client.storage.from('customer-avatars').getPublicUrl(filePath);
      var publicUrl = (pubRes && pubRes.data && pubRes.data.publicUrl)
        ? pubRes.data.publicUrl + (pubRes.data.publicUrl.indexOf('?') >= 0 ? '&' : '?') + 'v=' + Date.now()
        : null;

      var res = await client.rpc('bdc2027_customer_update_basic_profile', {
        p_full_name: (state.profile && state.profile.full_name) || null,
        p_nickname: nickname || '',
        p_phone: phone || '',
        p_avatar_path: filePath,
        p_avatar_url: publicUrl,
        p_remove_avatar: false
      });
      if (res.error) throw res.error;

      state.profile = Object.assign({}, state.profile || {}, {
        avatar_path: filePath,
        avatar_url: publicUrl,
        nickname: nickname || null,
        phone: phone || null
      });
      state.avatarRemoved = false;
      await loadProfile();
    }

    applyBtn.addEventListener('click', function () {
      if (applyBtn.disabled) return;
      applyBtn.disabled = true;
      applyBtn.textContent = 'Salvando...';
      buildCroppedFile(async function (err, croppedFile) {
        if (err) {
          showToast(err.message, 'error');
          applyBtn.disabled = false;
          applyBtn.textContent = isCover ? 'Salvar capa' : 'Salvar foto';
          return;
        }
        try {
          if (isCover) {
            await saveCoverPhoto(croppedFile);
          } else {
            await saveCroppedAvatar(croppedFile);
          }
          closeEditor();
        } catch (saveErr) {
          showToast('Erro ao salvar ' + (isCover ? 'a capa' : 'a foto') + ': ' + (saveErr && saveErr.message ? saveErr.message : 'tente novamente'), 'error');
          if (isCover) setProfileFeedback('Não foi possível salvar a capa. Tente novamente.', 'error');
          applyBtn.disabled = false;
          applyBtn.textContent = isCover ? 'Salvar capa' : 'Salvar foto';
        }
      });
    });

    resetBtn.addEventListener('click', function () {
      resetFraming();
      stage.focus();
    });

    closeBtn.addEventListener('click', closeEditor);

    overlay.addEventListener('mousedown', function (e) {
      if (e.target === overlay) closeEditor();
    });

    stage.addEventListener('pointerdown', function (e) {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      stage.focus();
      try { stage.setPointerCapture(e.pointerId); } catch (err) {}
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      stage.classList.add('is-dragging');
      if (pointers.size === 2) startPinch();
      e.preventDefault();
    });

    stage.addEventListener('pointermove', function (e) {
      var previous = pointers.get(e.pointerId);
      if (!previous) return;
      var next = { x: e.clientX, y: e.clientY };
      pointers.set(e.pointerId, next);
      if (pointers.size === 1) {
        offset.x += next.x - previous.x;
        offset.y += next.y - previous.y;
        clampOffset();
        render();
      } else if (pointers.size === 2) {
        var points = Array.from(pointers.values());
        var distance = Math.hypot(points[0].x - points[1].x, points[0].y - points[1].y);
        var mid = { x: (points[0].x + points[1].x) / 2, y: (points[0].y + points[1].y) / 2 };
        if (pinch.dist > 0 && distance > 0) {
          if (pinch.mid) {
            offset.x += mid.x - pinch.mid.x;
            offset.y += mid.y - pinch.mid.y;
          }
          var rect = stage.getBoundingClientRect();
          applyZoom(zoom * (distance / pinch.dist), {
            x: mid.x - rect.left - rect.width / 2,
            y: mid.y - rect.top - rect.height / 2
          });
        }
        pinch.dist = distance;
        pinch.mid = mid;
      }
      e.preventDefault();
    });

    function endPointer(e) {
      if (!pointers.has(e.pointerId)) return;
      pointers.delete(e.pointerId);
      if (pointers.size < 2) {
        pinch.dist = 0;
        pinch.mid = null;
      }
      if (pointers.size === 0) stage.classList.remove('is-dragging');
    }
    stage.addEventListener('pointerup', endPointer);
    stage.addEventListener('pointercancel', endPointer);

    stage.addEventListener('wheel', function (e) {
      e.preventDefault();
      applyZoom(zoom * (e.deltaY < 0 ? 1.1 : 1 / 1.1), pointFromEvent(e));
    }, { passive: false });

    zoomInput.addEventListener('input', function () {
      applyZoom(Number(zoomInput.value) / 100, { x: 0, y: 0 });
    });

    stage.addEventListener('keydown', function (e) {
      var step = e.shiftKey ? 24 : 8;
      var handled = true;
      switch (e.key) {
        case 'ArrowLeft': offset.x -= step; break;
        case 'ArrowRight': offset.x += step; break;
        case 'ArrowUp': offset.y -= step; break;
        case 'ArrowDown': offset.y += step; break;
        case '+':
        case '=': applyZoom(zoom + 0.1, { x: 0, y: 0 }); break;
        case '-':
        case '_': applyZoom(zoom - 0.1, { x: 0, y: 0 }); break;
        default: handled = false;
      }
      if (handled) {
        e.preventDefault();
        clampOffset();
        render();
      }
    });

    document.addEventListener('keydown', onDocumentKeyDown);
    window.addEventListener('resize', handleResize);

    imgEl.onload = function () {
      naturalW = imgEl.naturalWidth || 0;
      naturalH = imgEl.naturalHeight || 0;
      if (!naturalW || !naturalH) {
        showToast('Não foi possível ler esta imagem. Tente outro arquivo.', 'error');
        closeEditor();
        return;
      }
      measure();
      resetFraming();
      stage.focus();
    };
    imgEl.onerror = function () {
      showToast('Não foi possível abrir esta imagem. Tente outro arquivo.', 'error');
      closeEditor();
    };
    imgEl.src = objectUrl;
  }

  // Foto de capa: comprime no cliente (max 1600px de largura,
  // JPEG) e salva no mesmo bucket da foto de perfil, caminho
  // <uid>/cover. O bucket aceita ate 2 MB.
  function compressCoverImage(file) {
    return new Promise(function (resolve, reject) {
      var url = URL.createObjectURL(file);
      var img = new Image();
      img.onload = function () {
        URL.revokeObjectURL(url);
        var maxW = 1600;
        var scale = Math.min(1, maxW / (img.naturalWidth || maxW));
        var canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
        canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
        var ctx = canvas.getContext('2d');
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        canvas.toBlob(function (blob) {
          if (!blob) { reject(new Error('Não foi possível processar a foto de capa.')); return; }
          resolve(new File([blob], 'cover.jpg', { type: 'image/jpeg' }));
        }, 'image/jpeg', 0.85);
      };
      img.onerror = function () {
        URL.revokeObjectURL(url);
        reject(new Error('Não foi possível abrir esta imagem. Tente outro arquivo.'));
      };
      img.src = url;
    });
  }

  async function saveCoverPhoto(file) {
    var client = getClient();
    if (!client || !state.user || !state.user.id) {
      throw new Error('Sessão expirada. Entre novamente para salvar a capa.');
    }
    var compressed = await compressCoverImage(file);
    var filePath = state.user.id + '/cover';
    var uploadRes = await client.storage
      .from('customer-avatars')
      .upload(filePath, compressed, { upsert: true, contentType: 'image/jpeg' });
    if (uploadRes && uploadRes.error) throw uploadRes.error;
    var pubRes = client.storage.from('customer-avatars').getPublicUrl(filePath);
    var publicUrl = (pubRes && pubRes.data && pubRes.data.publicUrl)
      ? pubRes.data.publicUrl + (pubRes.data.publicUrl.indexOf('?') >= 0 ? '&' : '?') + 'v=' + Date.now()
      : null;
    var res = await client.rpc('bdc2027_customer_update_cover', {
      p_cover_path: filePath,
      p_cover_url: publicUrl,
      p_remove_cover: false
    });
    if (res.error) throw res.error;
    state.profile = Object.assign({}, state.profile || {}, {
      cover_path: filePath,
      cover_url: publicUrl
    });
    applyHeroCover(publicUrl);
  }

  async function removeCoverPhoto() {
    var client = getClient();
    if (!client || !state.user || !state.user.id) {
      throw new Error('Sessão expirada. Entre novamente.');
    }
    var res = await client.rpc('bdc2027_customer_update_cover', {
      p_cover_path: null,
      p_cover_url: null,
      p_remove_cover: true
    });
    if (res.error) throw res.error;
    try {
      await client.storage.from('customer-avatars').remove([state.user.id + '/cover']);
    } catch (e) {}
    state.profile = Object.assign({}, state.profile || {}, {
      cover_path: null,
      cover_url: null
    });
    applyHeroCover(null);
  }

  function setupProfileForm() {
    var form = document.getElementById('form-ca-profile');
    if (!form) return;

    // Photo upload
    var avatarInput = document.getElementById('prof-avatar-input');

    if (avatarInput) {
      avatarInput.onchange = function (e) {
        var file = e.target.files && e.target.files[0];
        // Permite escolher o mesmo arquivo novamente depois de fechar o editor.
        e.target.value = '';
        if (!file) return;
        // Abre o editor circular; o arquivo só é processado após a confirmação.
        openAvatarCropEditor(file);
      };
    }

    // Capa: lapis no hero (so na aba Perfil) abre os arquivos
    // e o ajuste; remover volta o video.
    var coverInput = document.getElementById('prof-cover-input');
    var coverRemoveBtn = document.getElementById('prof-cover-remove');
    var coverAddLabel = document.getElementById('prof-cover-add');
    if (coverInput) {
      coverInput.onchange = function (e) {
        var file = e.target.files && e.target.files[0];
        e.target.value = '';
        if (!file) return;
        if (!isSupportedAvatarImage(file)) {
          showToast('Selecione uma imagem JPG, PNG ou WebP.', 'error');
          return;
        }
        if (file.size > AVATAR_EDITOR_MAX_SOURCE_BYTES) {
          showToast('A imagem deve ter no máximo 20 MB.', 'error');
          return;
        }
        openCoverCropEditor(file);
      };
    }
    if (coverRemoveBtn) {
      coverRemoveBtn.onclick = async function () {
        coverRemoveBtn.disabled = true;
        try {
          await removeCoverPhoto();
        } catch (err) {
          showToast('Erro ao remover a capa: ' + (err && err.message ? err.message : 'tente novamente'), 'error');
          setProfileFeedback('Não foi possível remover a capa. Tente novamente.', 'error');
        } finally {
          coverRemoveBtn.disabled = false;
        }
      };
    }

    form.onsubmit = async function (e) {
      e.preventDefault();
      var btn = document.getElementById('btn-save-profile');
      btn.disabled = true;
      btn.textContent = 'Salvando...';

      var phone = document.getElementById('prof-phone').value.trim();
      var nickname = document.getElementById('prof-nickname').value.trim();

      var client = getClient();
      try {
        // Upload da foto se houver nova
        var avatarPathToSave = (state.profile && state.profile.avatar_path) ? String(state.profile.avatar_path) : null;
        var avatarUrlToSave = (state.profile && state.profile.avatar_url) ? String(state.profile.avatar_url) : null;
        var removeAvatar = state.avatarRemoved === true;

        // A foto é recortada e enviada pelo editor (openAvatarCropEditor/saveCroppedAvatar)
        // antes deste submit; aqui apenas preservamos ou removemos o avatar atual.

        var fullNameInput = document.getElementById('prof-name');
        var fullNameToSave = fullNameInput ? fullNameInput.value.trim() : '';
        if (!fullNameToSave && state.profile && state.profile.full_name) fullNameToSave = state.profile.full_name;

        var res = await client.rpc('bdc2027_customer_update_basic_profile', {
          p_full_name: fullNameToSave || null,
          p_nickname: nickname,
          p_phone: phone,
          p_avatar_path: removeAvatar ? null : avatarPathToSave,
          p_avatar_url: removeAvatar ? null : avatarUrlToSave,
          p_remove_avatar: removeAvatar
        });

        if (res.error) throw res.error;
        state.avatarRemoved = false;

        setProfileFeedback('', '');
        await loadProfile();
      } catch (err) {
        showToast('Erro ao atualizar perfil: ' + (err.message || 'Tente novamente'), 'error');
        setProfileFeedback('Não foi possível salvar o perfil. Confira os dados e tente novamente.', 'error');
      } finally {
        btn.disabled = false;
        btn.textContent = 'Salvar alterações';
      }
    };

    var btnPwd = document.getElementById('btn-ca-change-password');
    if (btnPwd) {
      btnPwd.onclick = function () {
        openPasswordUpdateModal();
      };
    }
  }

  function openPasswordUpdateModal(options) {
    var recoveryMode = !!(options && options.recovery);
    var existing = document.getElementById('ca-password-modal-overlay');
    if (existing) existing.remove();

    var userEmail = (state.user && state.user.email) || '';
    var modal = document.createElement('div');
    modal.id = 'ca-password-modal-overlay';
    modal.className = 'ca-modal-overlay';
    modal.innerHTML =
      '<div class="ca-modal-card ca-modal-card--password" role="dialog" aria-modal="true" aria-labelledby="ca-pwd-modal-title">' +
        '<button type="button" class="ca-modal-close" id="btn-close-pwd-modal" aria-label="Fechar modal">✕</button>' +
        '<span class="ca-prof-modal-eyebrow">Segurança da conta</span>' +
        '<h3 id="ca-pwd-modal-title" class="ca-modal-title">' + (recoveryMode ? 'Definir nova senha' : 'Alterar senha') + '</h3>' +
        '<p class="ca-modal-desc">' + (recoveryMode
          ? 'Você chegou pelo link de recuperação. Defina a nova senha da sua conta.'
          : 'Primeiro confirme sua senha atual. Depois defina a nova.') + '</p>' +
        '<div id="ca-pwd-alert" class="ca-pwd-alert" role="alert" hidden></div>' +
        '<form id="form-ca-update-password">' +
          (recoveryMode ? '' :
          '<div class="ca-field ca-modal-field" id="ca-current-password-field">' +
            '<label class="ca-label" for="ca-current-password">Senha atual</label>' +
            '<input type="password" id="ca-current-password" class="ca-input" placeholder="••••••••" required autocomplete="current-password">' +
          '</div>') +
          '<div class="ca-field ca-modal-field">' +
            '<label class="ca-label" for="ca-new-password">Nova senha (mínimo 6 caracteres)</label>' +
            '<input type="password" id="ca-new-password" class="ca-input" minlength="6" placeholder="••••••••" required autocomplete="new-password"' + (recoveryMode ? '' : ' disabled') + '>' +
          '</div>' +
          '<div class="ca-field ca-modal-field ca-modal-field--last">' +
            '<label class="ca-label" for="ca-confirm-password">Confirmar nova senha</label>' +
            '<input type="password" id="ca-confirm-password" class="ca-input" minlength="6" placeholder="••••••••" required autocomplete="new-password"' + (recoveryMode ? '' : ' disabled') + '>' +
          '</div>' +
          '<div class="ca-modal-actions ca-modal-actions--password">' +
            (recoveryMode ? '' : '<button type="button" class="ca-prof-modal-outline" id="btn-ca-verify-current-password">Confirmar senha atual</button>') +
            '<button type="submit" class="ca-prof-modal-save" id="btn-ca-save-new-password"' + (recoveryMode ? '' : ' disabled') + '>Salvar nova senha</button>' +
          '</div>' +
        '</form>' +
      '</div>';

    document.body.appendChild(modal);

    var alertBox = document.getElementById('ca-pwd-alert');
    function showPwdAlert(msg, isError) {
      if (!alertBox) return;
      alertBox.textContent = msg;
      alertBox.className = 'ca-pwd-alert ' + (isError ? 'ca-pwd-alert--error' : 'ca-pwd-alert--success');
      alertBox.hidden = false;
    }
    function closeModal() {
      modal.remove();
      // Link de recuperacao nao fica na URL: recarregar nao reabre o modal.
      if (recoveryMode && window.location.hash && window.location.hash.indexOf('type=recovery') !== -1) {
        try { history.replaceState(null, '', window.location.pathname + window.location.search); } catch (e) {}
      }
    }
    document.getElementById('btn-close-pwd-modal').onclick = closeModal;
    modal.onclick = function (e) { if (e.target === modal) closeModal(); };

    var currentVerified = recoveryMode;
    var btnVerify = document.getElementById('btn-ca-verify-current-password');
    if (btnVerify) {
      btnVerify.onclick = async function () {
        var current = document.getElementById('ca-current-password').value;
        if (!current) {
          showPwdAlert('Digite sua senha atual para continuar.', true);
          document.getElementById('ca-current-password').focus();
          return;
        }
        if (!userEmail) {
          showPwdAlert('E-mail da conta indisponível. Entre novamente e tente outra vez.', true);
          return;
        }
        btnVerify.disabled = true;
        btnVerify.textContent = 'Conferindo...';
        try {
          var res = await getClient().auth.signInWithPassword({ email: userEmail, password: current });
          if (res.error) throw res.error;
          currentVerified = true;
          document.getElementById('ca-current-password').disabled = true;
          document.getElementById('ca-new-password').disabled = false;
          document.getElementById('ca-confirm-password').disabled = false;
          document.getElementById('btn-ca-save-new-password').disabled = false;
          btnVerify.textContent = 'Senha atual confirmada';
          showPwdAlert('Senha atual confirmada. Agora defina a nova senha.', false);
          document.getElementById('ca-new-password').focus();
        } catch (err) {
          currentVerified = false;
          showPwdAlert('Senha atual incorreta. Confira e tente de novo.', true);
          btnVerify.disabled = false;
          btnVerify.textContent = 'Confirmar senha atual';
          document.getElementById('ca-current-password').focus();
          document.getElementById('ca-current-password').select();
        }
      };
      document.getElementById('ca-current-password').addEventListener('keydown', function (e) {
        if (e.key === 'Enter') { e.preventDefault(); btnVerify.click(); }
      });
    }

    var formPwd = document.getElementById('form-ca-update-password');
    if (formPwd) {
      formPwd.onsubmit = async function (e) {
        e.preventDefault();
        if (!currentVerified) {
          showPwdAlert('Confirme sua senha atual antes de definir a nova.', true);
          return;
        }
        var p1 = document.getElementById('ca-new-password').value;
        var p2 = document.getElementById('ca-confirm-password').value;
        if (p1.length < 6) {
          showPwdAlert('A nova senha precisa de pelo menos 6 caracteres.', true);
          return;
        }
        if (p1 !== p2) {
          showPwdAlert('As senhas digitadas não coincidem.', true);
          return;
        }
        var btnSave = document.getElementById('btn-ca-save-new-password');
        btnSave.disabled = true;
        btnSave.textContent = 'Atualizando...';
        try {
          var res = await getClient().auth.updateUser({ password: p1 });
          if (res.error) throw res.error;
          closeModal();
        } catch (err) {
          showPwdAlert('Não foi possível atualizar a senha: ' + (err.message || 'tente novamente.'), true);
          btnSave.disabled = false;
          btnSave.textContent = 'Salvar nova senha';
        }
      };
    }
    var firstInput = document.getElementById(recoveryMode ? 'ca-new-password' : 'ca-current-password');
    if (firstInput) firstInput.focus();
  }

  // -----------------------------------------------------------
  // 10. GERENCIAMENTO DAS ABAS E NAVEGAÇÃO LATERAL (6 MÓDULOS)
  // -----------------------------------------------------------
  function syncMobileNavBadges() {
    document.querySelectorAll('#ca-bottom-nav [data-nav-badge]').forEach(function (badge) {
      var tab = badge.getAttribute('data-nav-badge');
      var source = document.getElementById('tab-badge-' + tab);
      if (!source) return;
      var value = String(source.textContent || '').trim();
      badge.textContent = value;
      badge.hidden = source.hidden || !value || value === '0';
    });
  }

  function setupTabs() {
    var buttons = document.querySelectorAll('.ca-tab-btn, .ca-nav-item, .ca-mobile-tab');
    buttons.forEach(function (btn) {
      btn.onclick = function () {
        var targetTab = btn.getAttribute('data-tab');
        switchTab(targetTab);
      };
    });

    // Navegacao mobile unica (17/12/2026): a barra inferior e a
    // unica troca de aba ate 1023px. Setas andam entre as abas e
    // os badges espelham a mesma fonte da sidebar do desktop.
    var bottomNav = document.getElementById('ca-bottom-nav');
    if (bottomNav) {
      bottomNav.addEventListener('keydown', function (event) {
        if (['ArrowLeft', 'ArrowRight', 'Home', 'End'].indexOf(event.key) === -1) return;
        var tabs = Array.prototype.slice.call(bottomNav.querySelectorAll('.ca-bottom-tab'));
        var index = tabs.indexOf(document.activeElement);
        if (index === -1) return;
        event.preventDefault();
        var next = event.key === 'Home' ? 0
          : event.key === 'End' ? tabs.length - 1
          : (index + (event.key === 'ArrowRight' ? 1 : -1) + tabs.length) % tabs.length;
        tabs[next].focus();
        switchTab(tabs[next].getAttribute('data-tab'));
      });
    }
    syncMobileNavBadges();
    if (window.MutationObserver) {
      var badgeObserver = new MutationObserver(syncMobileNavBadges);
      document.querySelectorAll('.ca-sidebar .ca-tab-badge').forEach(function (badge) {
        badgeObserver.observe(badge, { childList: true, characterData: true, subtree: true, attributes: true, attributeFilter: ['hidden'] });
      });
    }
  }

  function switchTab(tabId) {
    if (!tabId) return;
    state.activeTab = tabId;
    // Lapis de capa/foto: so com a aba Perfil ativa. A cada
    // entrada, animacao unica (nao continua) mostra onde estao.
    document.body.classList.toggle('ca-profile-tab-active', tabId === 'profile');
    if (tabId === 'profile') {
      document.querySelectorAll('.ca-photo-tool-pencil').forEach(function (tool) {
        tool.classList.remove('is-pulsing');
        void tool.offsetWidth;
        tool.classList.add('is-pulsing');
      });
    }

    // Sincroniza botões da sidebar, drawer, barra horizontal mobile e abas tradicionais
    document.querySelectorAll('.ca-tab-btn, .ca-nav-item, .ca-mobile-tab').forEach(function (b) {
      var bTab = b.getAttribute('data-tab');
      var isActive = (bTab === tabId) || 
                     (tabId === 'lodging' && (bTab === 'reservations' || bTab === 'lodging')) ||
                     (tabId === 'reservations' && (bTab === 'reservations' || bTab === 'lodging'));
      b.classList.toggle('is-active', isActive);
      b.setAttribute('aria-selected', isActive ? 'true' : 'false');
    });

    // Sincroniza painéis
    document.querySelectorAll('.ca-tab-pane').forEach(function (pane) {
      var pId = pane.id;
      var isTarget = (pId === 'tab-pane-' + tabId) ||
                     (tabId === 'lodging' && (pId === 'tab-pane-lodging' || pId === 'tab-pane-reservations')) ||
                     (tabId === 'reservations' && (pId === 'tab-pane-reservations' || pId === 'tab-pane-lodging'));
      pane.classList.toggle('is-active', isTarget);
    });

    if (tabId === 'messages') {
      if (state.messages.length) {
        renderMessages();
      } else {
        loadMessages();
      }
    }
    if (tabId === 'registration') {
      if (state.registrationLoaded) {
        renderRegistration();
      } else {
        loadRegistration();
      }
    }

    // Centraliza a aba ativa so DENTRO da barra inferior.
    // scrollIntoView aqui arrastava
    // a pagina junto e a tela descia sozinha (Max, 14/12/2026).
    var bottomScroller = document.getElementById('ca-bottom-nav');
    if (bottomScroller) {
      var centerActiveTab = function () {
        var active = bottomScroller.querySelector('.ca-mobile-tab.is-active');
        if (!active) return;
        var left = active.offsetLeft - (bottomScroller.clientWidth - active.clientWidth) / 2;
        bottomScroller.scrollLeft = Math.max(0, left);
      };
      centerActiveTab();
      if (window.requestAnimationFrame) window.requestAnimationFrame(centerActiveTab);
      setTimeout(centerActiveTab, 60);
    }

    // Fecha drawer no mobile após selecionar item
    if (window.innerWidth < 1024) {
      closeDrawer();
    }

    // Padrao no topo (Max, 14/12/2026): tocar em qualquer aba,
    // em qualquer tela, a pagina fica no topo — nao desce
    // sozinha para o conteudo. Assim a animacao dos lapis do
    // Perfil aparece inteira. Depois do closeDrawer, para o
    // foco restaurado no botao do drawer nao rolar a pagina.
    window.scrollTo(0, 0);
  }

  // -----------------------------------------------------------
  // 10.1. DRAWER MOBILE
  // -----------------------------------------------------------
  function openDrawer() {
    var drawer = document.getElementById('ca-drawer');
    var toggle = document.getElementById('ca-menu-toggle');
    if (drawer) {
      drawer.classList.add('is-open');
      drawer.setAttribute('aria-hidden', 'false');
      state.drawerOpen = true;
    }
    if (toggle) {
      toggle.setAttribute('aria-expanded', 'true');
    }
    document.body.style.overflow = 'hidden';
    var closeBtn = document.getElementById('ca-drawer-close');
    if (closeBtn && typeof closeBtn.focus === 'function') closeBtn.focus();
  }

  function closeDrawer() {
    var wasOpen = state.drawerOpen;
    var drawer = document.getElementById('ca-drawer');
    var toggle = document.getElementById('ca-menu-toggle');
    if (drawer) {
      drawer.classList.remove('is-open');
      drawer.setAttribute('aria-hidden', 'true');
      state.drawerOpen = false;
    }
    if (toggle) {
      toggle.setAttribute('aria-expanded', 'false');
      if (wasOpen && typeof toggle.focus === 'function') toggle.focus();
    }
    document.body.style.overflow = '';
  }

  function setupDrawer() {
    var toggle = document.getElementById('ca-menu-toggle');
    var closeBtn = document.getElementById('ca-drawer-close');
    var backdrop = document.getElementById('ca-drawer-backdrop');
    var logoutBtn = document.getElementById('ca-drawer-logout');

    if (toggle) {
      toggle.onclick = function () {
        if (state.drawerOpen) closeDrawer(); else openDrawer();
      };
    }
    if (closeBtn) {
      closeBtn.onclick = closeDrawer;
    }
    if (backdrop) {
      backdrop.onclick = closeDrawer;
    }
    if (logoutBtn) {
      logoutBtn.onclick = function () {
        closeDrawer();
        doLogout();
      };
    }

    // Teclado: ESC fecha e Tab mantém o foco dentro do drawer
    document.addEventListener('keydown', function (e) {
      if (!state.drawerOpen) return;
      if (e.key === 'Escape') {
        closeDrawer();
        return;
      }
      if (e.key !== 'Tab') return;
      var panel = document.getElementById('ca-drawer-panel');
      if (!panel) return;
      var focusable = panel.querySelectorAll('button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])');
      if (!focusable.length) return;
      var first = focusable[0];
      var last = focusable[focusable.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    });
  }

  // -----------------------------------------------------------
  // 11. EXPOSIÇÃO GLOBAL
  // -----------------------------------------------------------
  global.CUSTOMER_AREA = {
    init: initCustomerArea,
    openExchangeModal: openExchangeModal,
    cancelExchange: cancelExchange,
    switchTab: switchTab,
    logout: doLogout,
    loadPaymentPlans: loadPaymentPlans,
    requestInstallmentPayment: requestInstallmentPayment,
    togglePayQuantity: togglePayQuantity,
    choosePayQuantity: choosePayQuantity,
    payQuantityKeydown: payQuantityKeydown,
    retryOrders: loadOrders,
    continueBuying: continueBuying,
    closeExtraTargetModal: closeExtraTargetModal,
    loadMessages: loadMessages,
    markMessageRead: markMessageRead,
    loadRegistration: loadRegistration,
    saveRegistration: saveRegistration,
    renderRegistration: renderRegistration,
    openDrawer: openDrawer,
    closeDrawer: closeDrawer,
    updateDrawerUser: updateDrawerUser,
    loadReservations: loadReservations,
    loadParticipants: loadParticipants,
    loadVouchers: loadVouchers,
    printVoucher: printVoucher,
    loadRoomShares: loadRoomShares,
    updateRoomCompanionEmail: updateRoomCompanionEmail,
    addRoomCompanion: addRoomCompanion,
    copyRoomShareCode: copyRoomShareCode,
    chargeDescriptor: chargeDescriptor,
    pendingInstallmentSequences: pendingInstallmentSequences,
    selectInstallmentSequences: selectInstallmentSequences,
    buildInstallmentChargeBody: buildInstallmentChargeBody,
    parseGatewayReturnParams: parseGatewayReturnParams,
    handleGatewayReturn: handleGatewayReturn,
    gatewayChargeFunction: GATEWAY_CHARGE_FUNCTION,
    gatewayChargesEnabled: function () { return GATEWAY_CHARGES_ENABLED; }
  };

  if (typeof document !== 'undefined') {
    document.addEventListener('DOMContentLoaded', function () {
      initCustomerArea();
    });
  }

})(typeof window !== 'undefined' ? window : this);
