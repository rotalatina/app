(function () {
  // URL real deste arquivo (capturada durante a execução do script).
  const NAV_SCRIPT_SRC = (document.currentScript && document.currentScript.src) || '';


  // ========================================================
  // 0. CAMINHO DA APLICAÇÃO DE VENDAS (vendas-bc-2027)
  // ========================================================
  // Este nav-global.js vive na raiz do site, mas é carregado por dois
  // contextos diferentes:
  //   - páginas institucionais na raiz  -> <script src="nav-global.js">
  //   - aplicação de vendas (vendas-bc-2027/) -> <script src="../nav-global.js">
  // O item "Escolher meu pacote" precisa abrir o index.html da aplicação de
  // vendas nos dois casos. Por isso o prefixo relativo é derivado da URL real
  // do próprio script (a raiz do site), e não fixado no texto.
  function resolveVendasAppHref() {
    const alvo = 'vendas-bc-2027/index.html';
    try {
      if (NAV_SCRIPT_SRC) {
        const rootPath = new URL('.', new URL(NAV_SCRIPT_SRC, window.location.href)).pathname;
        const pageDir = new URL(window.location.href).pathname.replace(/[^/]*$/, '');
        if (pageDir.startsWith(rootPath)) {
          const niveis = pageDir.slice(rootPath.length).split('/').filter(Boolean).length;
          return '../'.repeat(niveis) + alvo;
        }
      }
    } catch (e) {
      // ignora e usa o fallback abaixo
    }
    // Fallback: deduz pelo caminho da própria página.
    return /\/vendas-bc-2027\//.test(window.location.pathname)
      ? 'index.html'
      : alvo;
  }

  function resolveMinhaContaHref() {
    const alvo = 'vendas-bc-2027/minha-conta.html';
    try {
      if (NAV_SCRIPT_SRC) {
        const rootPath = new URL('.', new URL(NAV_SCRIPT_SRC, window.location.href)).pathname;
        const pageDir = new URL(window.location.href).pathname.replace(/[^/]*$/, '');
        if (pageDir.startsWith(rootPath)) {
          const niveis = pageDir.slice(rootPath.length).split('/').filter(Boolean).length;
          return '../'.repeat(niveis) + alvo;
        }
      }
    } catch (e) {
      // ignora e usa o fallback abaixo
    }
    return /\/vendas-bc-2027\//.test(window.location.pathname)
      ? 'minha-conta.html'
      : alvo;
  }


  // ========================================================
  // 1. BANDEIRAS VETORIAIS
  // ========================================================
  const FLAG_DO = `<svg class="flag-svg" viewBox="0 0 32 22" width="18" height="12" style="border-radius:2px; vertical-align:middle; display:inline-block; box-shadow: 0 0 2px rgba(0,0,0,0.5);"><rect width="32" height="22" fill="#fff"/><rect width="14" height="9" fill="#002F6C"/><rect x="18" width="14" height="9" fill="#CE1126"/><rect y="13" width="14" height="9" fill="#CE1126"/><rect x="18" y="13" width="14" height="9" fill="#002F6C"/><circle cx="16" cy="11" r="2" fill="#006b3f"/></svg>`;
  const FLAG_BR = `<svg class="flag-svg" viewBox="0 0 32 22" width="18" height="12" style="border-radius:2px; vertical-align:middle; display:inline-block; box-shadow: 0 0 2px rgba(0,0,0,0.5);"><rect width="32" height="22" fill="#009c3b"/><polygon points="16,2 30,11 16,20 2,11" fill="#ffdf00"/><circle cx="16" cy="11" r="5" fill="#002776"/><path d="M12,12 Q16,8 20,11" stroke="#fff" stroke-width="1" fill="none"/></svg>`;
  const FLAG_CU = `<svg class="flag-svg" viewBox="0 0 32 22" width="18" height="12" style="border-radius:2px; vertical-align:middle; display:inline-block; box-shadow: 0 0 2px rgba(0,0,0,0.5);"><rect width="32" height="22" fill="#002590"/><rect y="4.4" width="32" height="4.4" fill="#fff"/><rect y="13.2" width="32" height="4.4" fill="#fff"/><polygon points="0,0 15,11 0,22" fill="#cb1515"/><polygon points="5,11 6.2,12 5.8,10.6 7,9.7 5.5,9.7 5,8.4 4.5,9.7 3,9.7 4.2,10.6 3.8,12" fill="#fff"/></svg>`;


  // ========================================================
  // 2. LISTA OFICIAL DE ESTAÇÕES
  // ========================================================
  const RADIO_STATIONS = [
    { id: 'bachata', name: `Bachata ${FLAG_DO}`, url: 'https://radio.dominiserver.com/proxy/topbachata?mp=/stream' },
    { id: 'reggaeton', name: 'Reggaeton 🔥', url: 'https://latinareggaeton.ice.infomaniak.ch/latinareggaeton.mp3' },
    { id: 'bachata-fusion', name: 'Bachata Fusion 💃', url: 'https://stream-177.surfernetwork.com/vwcq5n2rruhvv?zt=eyJhbGciOiJIUzI1NiJ9.eyJzdHJlYW0iOiJ2d2NxNW4ycnJ1aHZ2IiwiaG9zdCI6InN0cmVhbS0xNzcuc3VyZmVybmV0d29yay5jb20iLCJqdGkiOiJLZXR5OFZmSlJoQ2Nmb3N4aUNGNmhnIiwiaWF0IjoxNzg4NjIzMjExLCJleHAiOjE3ODg2MjMyNzF9.dJ57JxC-YnCfqMfntjlW2LzXPKW9ySVE9SLl7owH1y8' },
    { id: 'samba', name: `Samba 🎸 ${FLAG_BR}`, url: 'https://servidor33-3.brlogic.com:8020/live' },
    { id: 'pagode-samba', name: `Pagode 🎶 ${FLAG_BR}`, url: 'https://srv1.braudio.com.br:7308/;stream' },
    { id: 'merengue', name: `Merengue ${FLAG_DO}`, url: 'https://radio.dominiserver.com/proxy/topmerengueradio?mp=/stream' },
    { id: 'salsa', name: `Salsa ${FLAG_DO} ${FLAG_CU}`, url: 'https://radio.dominiserver.com/proxy/topsalsaradio?mp=/stream' },
    { id: 'sertanejo-vanera', name: `Sertanejo e Vanera 🤠 ${FLAG_BR}`, url: 'https://stm2.streaminghd.net.br:7318/stream' },
    { id: 'forro-eletronico', name: `Forró eletrônico ⚡ ${FLAG_BR}`, url: 'https://cast.mgtradio.net/radio/8050/aac' }
  ];


  let currentStationIndex = 0;


  function resolveAudioUrl(url) {
    if (url.includes('zeno.fm/radio/')) {
      const slug = url.split('zeno.fm/radio/')[1].replace(/\/$/, '');
      if (slug) return `https://stream.zeno.fm/${slug}`;
    }
    return url;
  }


  // ========================================================
  // 3. ESTILOS GLOBAIS
  // ========================================================
  const styles = `
    :root {
      --rl-blue: #0B1B4F;
      --rl-white: #FFFFFF;
      --rl-yellow: #F4C400;
    }


    /* CABECALHO PREMIUM (14/12/2026): petroleo opaco, fio areia,
       fontes oficiais, sem pilula generica. Classes e IDs de sempre. */
    .capsule-header-wrapper {
      position: fixed;
      top: 14px;
      left: 0 !important;
      right: 0 !important;
      width: 100% !important;
      box-sizing: border-box !important;
      display: flex !important;
      justify-content: center !important;
      align-items: center !important;
      z-index: 9999;
      padding: 0 14px;
      margin: 0 auto !important;
      pointer-events: none;
      font-family: 'Outfit', system-ui, sans-serif;
    }
    .capsule-header {
      pointer-events: auto;
      width: min(1120px, 96%) !important;
      background: linear-gradient(180deg, #0A2636 0%, #071F2B 100%);
      border: 1px solid rgba(216, 199, 161, 0.38);
      box-shadow: 0 18px 44px rgba(2, 10, 16, 0.5);
      border-radius: 20px;
      padding: 10px 22px !important;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 22px !important;
      margin: 0 auto !important;
      box-sizing: border-box;
    }
    .capsule-brand {
      display: flex; align-items: center; gap: 12px;
      text-decoration: none; flex-shrink: 0;
    }
    .capsule-brand:focus-visible, .nav-item-link:focus-visible,
    .dropdown-link:focus-visible, .radio-toggle-btn:focus-visible,
    .radio-tuner-btn:focus-visible, .drawer-toggle-btn:focus-visible {
      outline: 2px solid var(--rl-yellow); outline-offset: 3px;
    }
    .capsule-logo {
      width: 42px; height: 42px; border-radius: 50%;
      overflow: hidden; border: 1px solid rgba(216, 199, 161, 0.65);
      background: #071F2B; flex-shrink: 0; box-sizing: border-box;
    }
    .capsule-logo img { width: 100%; height: 100%; object-fit: cover; display: block; }
    .capsule-title {
      color: #FFFFFF;
      font-family: 'Bricolage Grotesque', 'Outfit', sans-serif;
      font-size: 1.02rem; font-weight: 800; letter-spacing: 0.05em;
      display: flex; align-items: baseline; gap: 8px; white-space: nowrap;
    }
    .capsule-sub-badge {
      color: var(--rl-yellow);
      font-family: 'Outfit', sans-serif;
      font-size: 0.66rem; font-weight: 800; letter-spacing: 0.22em;
    }
    .capsule-sub-badge::before {
      content: ""; display: inline-block; width: 5px; height: 5px;
      border-radius: 50%; background: var(--rl-yellow);
      margin-right: 8px; vertical-align: 2px;
    }

    /* NAVEGACAO DESKTOP editorial */
    .capsule-nav { display: flex; align-items: center; gap: 28px; }
    .nav-item-link {
      position: relative; color: #E8E2D4; text-decoration: none;
      font-size: 0.86rem; font-weight: 700; letter-spacing: 0.08em;
      text-transform: uppercase; transition: color 0.2s ease;
      display: inline-flex; align-items: center; gap: 6px; white-space: nowrap;
      padding: 8px 0;
    }
    .nav-item-link::after {
      content: ""; position: absolute; left: 0; right: 100%; bottom: 2px;
      height: 2px; background: var(--rl-yellow);
      transition: right 0.28s cubic-bezier(0.16, 1, 0.3, 1);
    }
    .nav-item-link:hover, .nav-item-link.active { color: #FFFFFF; }
    .nav-item-link:hover::after, .nav-item-link.active::after { right: 0; }
    .nav-item-link.active { color: var(--rl-yellow); }
    .nav-arrow { color: rgba(216, 199, 161, 0.8); font-size: 0.7rem; }
    /* COMPRAR INGRESSO (Max, 14/12/2026): atalho direto para o fluxo,
       amarelo editorial com sublinhado permanente, sem pilula. */
    .nav-cta-link { color: var(--rl-yellow); font-weight: 800; }
    .nav-cta-link::after { right: 0; }
    .nav-cta-link:hover, .nav-cta-link:focus-visible { color: #FFFFFF; }
    .nav-cta-arrow { font-size: 0.82rem; transition: transform 0.2s ease; }
    .nav-cta-link:hover .nav-cta-arrow { transform: translateX(3px); }
    .capsule-cta-mobile { display: none; }
    .nav-dropdown-wrapper {
      position: relative; display: inline-flex; align-items: center; padding: 12px 0;
    }
    .nav-dropdown-card {
      position: absolute; top: 100%; left: 50%;
      transform: translateX(-50%) translateY(6px);
      background: linear-gradient(180deg, #0A2636 0%, #071F2B 100%);
      border: 1px solid rgba(216, 199, 161, 0.35);
      border-radius: 20px; padding: 8px 20px; min-width: 264px;
      box-shadow: 0 24px 56px rgba(2, 10, 16, 0.55);
      opacity: 0; visibility: hidden; pointer-events: none;
      transition: opacity 0.22s ease, transform 0.22s ease, visibility 0.22s ease;
      display: flex; flex-direction: column; z-index: 10000; box-sizing: border-box;
    }
    .nav-dropdown-card::before {
      content: ""; position: absolute; top: -18px; left: 0;
      width: 100%; height: 18px; background: transparent;
    }
    .nav-dropdown-wrapper:hover .nav-dropdown-card,
    .nav-dropdown-wrapper.is-open .nav-dropdown-card {
      opacity: 1 !important; visibility: visible !important;
      pointer-events: auto !important;
      transform: translateX(-50%) translateY(0) !important;
    }
    .dropdown-link {
      text-decoration: none; padding: 11px 0;
      display: flex; flex-direction: column; gap: 2px;
      border-bottom: 1px solid rgba(246, 241, 230, 0.12);
    }
    .dropdown-link:last-child { border-bottom: 0; }
    .dd-title {
      color: #FFFFFF; font-family: 'Bricolage Grotesque', 'Outfit', sans-serif;
      font-size: 0.92rem; font-weight: 800; transition: color 0.2s ease;
    }
    .dd-sub { color: rgba(246, 241, 230, 0.6); font-size: 0.74rem; }
    .dropdown-link:hover .dd-title, .dropdown-link:focus-visible .dd-title { color: var(--rl-yellow); }
    .dropdown-divider { display: none; }

    /* RADIO INTEGRADO: sem caixa dentro de caixa, fio areia separa */
    .capsule-radio-box {
      display: inline-flex; align-items: center; gap: 12px;
      border-left: 1px solid rgba(216, 199, 161, 0.35);
      padding-left: 22px; user-select: none; flex-shrink: 0;
    }
    .radio-live-status { display: flex; align-items: center; }
    .live-blink-dot {
      width: 7px; height: 7px; background: #EF4444; border-radius: 50%;
      box-shadow: 0 0 8px rgba(239, 68, 68, 0.8);
      animation: pulseLive 1.8s infinite ease-in-out; flex-shrink: 0;
    }
    @keyframes pulseLive {
      0%, 100% { opacity: 1; }
      50% { opacity: 0.4; }
    }
    .radio-info-text { display: flex; flex-direction: column; line-height: 1.2; cursor: pointer; }
    .radio-station-title {
      color: #FFFFFF; font-family: 'Bricolage Grotesque', 'Outfit', sans-serif;
      font-size: 0.88rem; font-weight: 800; white-space: nowrap;
      max-width: 150px; overflow: hidden; text-overflow: ellipsis;
      display: flex; align-items: center; gap: 4px;
    }
    .radio-hint-sub {
      color: rgba(216, 199, 161, 0.85); font-size: 0.62rem; font-weight: 700;
      letter-spacing: 0.2em; text-transform: uppercase;
    }
    .equalizer-bars { display: flex; align-items: flex-end; gap: 2px; height: 12px; }
    .equalizer-bars .bar { width: 3px; height: 3px; background: rgba(216, 199, 161, 0.7); border-radius: 2px; }
    .is-playing .bar { background: var(--rl-yellow); }
    .is-playing .bar-1 { animation: soundBars 0.7s infinite ease-in-out 0.1s; }
    .is-playing .bar-2 { animation: soundBars 0.7s infinite ease-in-out 0.3s; }
    .is-playing .bar-3 { animation: soundBars 0.7s infinite ease-in-out 0.2s; }
    .is-playing .bar-4 { animation: soundBars 0.7s infinite ease-in-out 0.4s; }
    @keyframes soundBars { 0%, 100% { height: 3px; } 50% { height: 12px; } }
    .radio-toggle-btn {
      width: 38px; height: 38px; border-radius: 50%;
      background: var(--rl-yellow); border: none; color: #071F2B;
      font-size: 0.78rem; font-weight: 900; display: flex;
      align-items: center; justify-content: center; cursor: pointer;
      transition: transform 0.2s ease; flex-shrink: 0;
    }
    .radio-toggle-btn:hover { transform: scale(1.06); }
    .radio-tuner-btn {
      background: transparent; border: 0; padding: 8px 0; cursor: pointer;
      color: #E8E2D4; position: relative;
    }
    .radio-tuner-btn::after {
      content: ""; position: absolute; left: 0; right: 100%; bottom: 4px;
      height: 2px; background: var(--rl-yellow);
      transition: right 0.28s cubic-bezier(0.16, 1, 0.3, 1);
    }
    .radio-tuner-btn:hover { color: #FFFFFF; }
    .radio-tuner-btn:hover::after { right: 0; }
    .tuner-btn-text {
      font-family: 'Outfit', sans-serif; font-size: 0.74rem;
      font-weight: 800; letter-spacing: 0.14em; text-transform: uppercase;
    }
    .drawer-toggle-btn {
      display: none; width: 46px; height: 46px; border-radius: 14px;
      background: transparent; border: 1px solid rgba(216, 199, 161, 0.45);
      color: #F6F1E6; align-items: center; justify-content: center;
      cursor: pointer; flex-shrink: 0; transition: border-color 0.2s ease, color 0.2s ease;
    }
    .drawer-toggle-btn:hover { border-color: var(--rl-yellow); color: var(--rl-yellow); }
    @media (prefers-reduced-motion: reduce) {
      .live-blink-dot, .is-playing .bar { animation: none; }
      .nav-item-link::after, .radio-tuner-btn::after, .nav-dropdown-card, .nav-cta-arrow, .drawer-cta-comprar, .drawer-cta-arrow { transition: none; }
    }


    /* MODAL DA RADIO (padrao unico editorial, 14/12/2026) */
    .tuner-modal-backdrop {
      position: fixed; inset: 0; background: rgba(2, 5, 12, 0.72);
      z-index: 100000; opacity: 0; visibility: hidden; pointer-events: none;
      display: flex; align-items: center; justify-content: center; transition: opacity 0.28s ease, visibility 0.28s ease;
      padding: 16px; box-sizing: border-box;
      font-family: 'Outfit', system-ui, sans-serif;
    }
    .tuner-modal-backdrop.is-open { opacity: 1; visibility: visible; pointer-events: auto; }
    .tuner-modal-card {
      width: min(520px, 100%); background: linear-gradient(180deg, #0A2636 0%, #071F2B 55%, #05161F 100%);
      border: 1px solid rgba(246, 241, 230, 0.22); border-radius: 20px; padding: 26px 28px calc(22px + env(safe-area-inset-bottom, 0px));
      box-shadow: 0 24px 60px rgba(0, 0, 0, 0.55); display: flex; flex-direction: column; max-height: 85vh; max-height: 85dvh; box-sizing: border-box;
      transform: translateY(10px); transition: transform 0.3s cubic-bezier(0.16, 1, 0.3, 1);
    }
    .tuner-modal-backdrop.is-open .tuner-modal-card { transform: translateY(0); }
    .tuner-header { display: flex; align-items: flex-start; justify-content: space-between; gap: 14px; border-bottom: 1px solid rgba(246, 241, 230, 0.16); padding-bottom: 18px; margin-bottom: 6px; }
    .tuner-eyebrow { color: rgba(246, 241, 230, 0.55); font-size: 0.66rem; font-weight: 700; letter-spacing: 0.22em; text-transform: uppercase; display: flex; align-items: center; gap: 8px; margin-bottom: 6px; }
    .tuner-title { color: #FFFFFF; font-family: 'Bricolage Grotesque', 'Outfit', sans-serif; font-size: 1.25rem; font-weight: 800; line-height: 1.15; }
    .tuner-title span { color: var(--rl-yellow); }
    .tuner-close-btn { width: 44px; height: 44px; flex-shrink: 0; border-radius: 50%; background: transparent; border: 1px solid rgba(246, 241, 230, 0.28); color: #F6F1E6; font-size: 0.95rem; cursor: pointer; display: flex; align-items: center; justify-content: center; transition: border-color 0.2s ease, color 0.2s ease; }
    .tuner-close-btn:hover { border-color: var(--rl-yellow); color: var(--rl-yellow); }
    .tuner-stations-list { display: flex; flex-direction: column; overflow-y: auto; scrollbar-width: none; }
    .tuner-stations-list::-webkit-scrollbar { display: none; }
    .station-btn { background: transparent; border: 0; border-bottom: 1px solid rgba(246, 241, 230, 0.12); border-radius: 0; padding: 0 2px; min-height: 56px; display: flex; align-items: center; justify-content: space-between; gap: 12px; cursor: pointer; color: #E8E2D4; font-family: 'Outfit', sans-serif; font-size: 0.95rem; font-weight: 600; text-align: left; box-sizing: border-box; transition: color 0.2s ease; }
    .station-btn:hover, .station-btn:focus-visible { color: #FFFFFF; }
    .station-btn .station-state { color: rgba(246, 241, 230, 0.55); font-size: 0.72rem; font-weight: 700; letter-spacing: 0.1em; text-transform: uppercase; white-space: nowrap; display: flex; align-items: center; gap: 7px; }
    .station-btn.is-active { color: var(--rl-yellow); font-weight: 800; }
    .station-btn.is-active .station-state { color: var(--rl-yellow); }
    .station-btn.is-active .station-state::before { content: ""; width: 7px; height: 7px; border-radius: 50%; background: var(--rl-yellow); flex-shrink: 0; }
    .tuner-modal-backdrop button:focus-visible { outline: 2px solid var(--rl-yellow); outline-offset: 3px; }
    @media (prefers-reduced-motion: reduce) {
      .tuner-modal-card, .tuner-modal-backdrop, .drawer-subgroup, .drawer-chevron { transition: none; }
    }


    /* ========================================================
       DRAWER LATERAL (padrao unico editorial, 14/12/2026)
       Petroleo opaco, fio areia, Bricolage nos titulos e
       Outfit no resto. Sem pilula, sem emoji, sem explicacao.
       ======================================================== */
    .drawer-overlay {
      position: fixed; inset: 0; background: rgba(2, 5, 12, 0.72);
      z-index: 10000; opacity: 0; visibility: hidden; pointer-events: none;
      transition: opacity 0.3s ease, visibility 0.3s ease;
      font-family: 'Outfit', system-ui, sans-serif;
    }
    .drawer-overlay.is-open { opacity: 1; visibility: visible; pointer-events: auto; }
    .drawer-content {
      position: fixed; top: 0; right: 0; width: min(364px, 88vw);
      height: 100vh; height: 100dvh;
      background: linear-gradient(180deg, #0A2636 0%, #071F2B 55%, #05161F 100%);
      border-left: 1px solid rgba(246, 241, 230, 0.22);
      box-shadow: -24px 0 60px rgba(0, 0, 0, 0.55);
      z-index: 10001; transform: translateX(102%);
      transition: transform 0.34s cubic-bezier(0.16, 1, 0.3, 1);
      display: flex; flex-direction: column; box-sizing: border-box;
      padding: calc(26px + env(safe-area-inset-top, 0px)) 28px calc(22px + env(safe-area-inset-bottom, 0px));
    }
    .drawer-overlay.is-open .drawer-content { transform: translateX(0); }
    .drawer-header { display: flex; align-items: center; justify-content: space-between; gap: 14px; padding-bottom: 22px; border-bottom: 1px solid rgba(246, 241, 230, 0.16); margin-bottom: 8px; }
    .drawer-brand { color: #FFFFFF; font-family: 'Bricolage Grotesque', 'Outfit', sans-serif; font-size: 0.98rem; font-weight: 800; letter-spacing: 0.04em; }
    .drawer-brand span { color: var(--rl-yellow); }
    .drawer-user { display: flex; align-items: center; gap: 12px; min-width: 0; }
    .drawer-user[hidden] { display: none; }
    .drawer-user-avatar { width: 42px; height: 42px; aspect-ratio: 1 / 1; border-radius: 50%; border: 2px solid var(--rl-yellow); background: #0A2636; color: #FFFFFF; display: flex; align-items: center; justify-content: center; font-size: 0.82rem; font-weight: 800; flex-shrink: 0; overflow: hidden; box-sizing: border-box; }
    .drawer-user-avatar img { width: 100%; height: 100%; object-fit: cover; display: block; }
    .drawer-user-name { color: #FFFFFF; font-family: 'Bricolage Grotesque', 'Outfit', sans-serif; font-size: 0.95rem; font-weight: 800; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .drawer-close-btn { width: 44px; height: 44px; flex-shrink: 0; border-radius: 50%; background: transparent; border: 1px solid rgba(246, 241, 230, 0.28); color: #F6F1E6; font-size: 0.95rem; cursor: pointer; display: flex; align-items: center; justify-content: center; transition: border-color 0.2s ease, color 0.2s ease; }
    .drawer-close-btn:hover { border-color: var(--rl-yellow); color: var(--rl-yellow); }
    .drawer-scroll-body { flex: 1; overflow-y: auto; display: flex; flex-direction: column; scrollbar-width: none; }
    .drawer-scroll-body::-webkit-scrollbar { display: none; }

    .drawer-nav-list { list-style: none; padding: 0; margin: 0; display: flex; flex-direction: column; }
    .drawer-link { color: #FFFFFF; text-decoration: none; font-family: 'Bricolage Grotesque', 'Outfit', sans-serif; font-size: 1.08rem; font-weight: 800; line-height: 1.2; min-height: 52px; width: 100%; background: transparent; border: 0; border-bottom: 1px solid rgba(246, 241, 230, 0.12); padding: 0; text-align: left; cursor: pointer; display: flex; align-items: center; gap: 14px; box-sizing: border-box; }
    .drawer-link .drawer-index { color: rgba(246, 241, 230, 0.55); font-family: 'Outfit', sans-serif; font-size: 0.68rem; font-weight: 700; letter-spacing: 0.18em; }
    .drawer-link.is-highlight { color: var(--rl-yellow); }
    .drawer-chevron { margin-left: auto; color: rgba(246, 241, 230, 0.6); font-size: 0.85rem; transition: transform 0.3s ease, color 0.2s ease; }
    .drawer-group-item.is-open .drawer-chevron { transform: rotate(180deg); color: var(--rl-yellow); }
    .drawer-subgroup { display: grid; grid-template-rows: 0fr; transition: grid-template-rows 0.34s cubic-bezier(0.16, 1, 0.3, 1); }
    .drawer-group-item.is-open .drawer-subgroup { grid-template-rows: 1fr; }
    .drawer-subgroup-inner { overflow: hidden; min-height: 0; display: flex; flex-direction: column; margin: 0 0 0 30px; padding-left: 18px; border-left: 1px solid rgba(246, 241, 230, 0.22); }
    .drawer-group-item.is-open .drawer-subgroup-inner { margin: 6px 0 10px 30px; }
    .drawer-sublink { color: #E8E2D4; text-decoration: none; font-size: 0.92rem; font-weight: 600; min-height: 44px; display: flex; align-items: center; justify-content: space-between; gap: 12px; box-sizing: border-box; transition: color 0.2s ease; }
    .drawer-sublink::after { content: "→"; color: rgba(246, 241, 230, 0.4); font-size: 0.95rem; transition: color 0.2s ease, transform 0.2s ease; }
    .drawer-sublink:hover, .drawer-sublink:focus-visible { color: #FFFFFF; }
    .drawer-sublink:hover::after, .drawer-sublink:focus-visible::after { color: var(--rl-yellow); transform: translateX(3px); }
    .drawer-sublink.is-cta { color: var(--rl-yellow); font-weight: 800; }
    /* COMPRAR INGRESSO no drawer: acao principal amarela raio 16,
       no topo da lista, sem pilula. */
    .drawer-cta-comprar { min-height: 56px; display: flex; align-items: center; justify-content: space-between; gap: 12px; background: var(--rl-yellow); color: #071F2B; text-decoration: none; font-family: 'Bricolage Grotesque', 'Outfit', sans-serif; font-size: 1rem; font-weight: 800; border-radius: 16px; padding: 0 18px; margin: 14px 0 8px; box-sizing: border-box; transition: background 0.2s ease; }
    .drawer-cta-comprar:hover, .drawer-cta-comprar:focus-visible { background: #FFD23F; }
    .drawer-cta-comprar .drawer-cta-arrow { font-size: 1rem; transition: transform 0.2s ease; }
    .drawer-cta-comprar:hover .drawer-cta-arrow { transform: translateX(3px); }

    .drawer-actions-stack { display: flex; flex-direction: column; margin-top: 14px; border-top: 1px solid rgba(246, 241, 230, 0.16); }
    .drawer-action-pill { min-height: 56px; display: flex; align-items: center; justify-content: space-between; gap: 12px; text-decoration: none; border-bottom: 1px solid rgba(246, 241, 230, 0.12); box-sizing: border-box; }
    .pill-left { display: flex; align-items: center; gap: 10px; min-width: 0; }
    .pill-title { color: #FFFFFF; font-size: 0.92rem; font-weight: 700; }
    .pill-badge { color: rgba(246, 241, 230, 0.65); font-size: 0.78rem; font-weight: 700; letter-spacing: 0.08em; text-transform: uppercase; white-space: nowrap; }
    .pill-arrow { color: rgba(246, 241, 230, 0.55); font-size: 1rem; }

    .drawer-contact-wrap { margin-top: 22px; }
    .drawer-whatsapp-btn { min-height: 56px; border: 1px solid rgba(246, 241, 230, 0.35); border-radius: 16px; color: #FFFFFF; text-decoration: none; font-size: 0.92rem; font-weight: 800; display: flex; align-items: center; justify-content: center; gap: 10px; box-sizing: border-box; transition: border-color 0.2s ease, color 0.2s ease; }
    .drawer-whatsapp-btn:hover { border-color: var(--rl-yellow); color: var(--rl-yellow); }

    .drawer-social-bar { display: flex; flex-direction: column; gap: 12px; margin-top: 26px; }
    .social-bar-label { color: rgba(246, 241, 230, 0.55); font-size: 0.66rem; font-weight: 700; letter-spacing: 0.22em; text-transform: uppercase; }
    .social-icons-row { display: flex; align-items: center; gap: 6px; }
    .social-circle-btn { width: 46px; height: 46px; border-radius: 50%; display: flex; align-items: center; justify-content: center; text-decoration: none; color: #E8E2D4; transition: color 0.2s ease; }
    .social-circle-btn:hover { color: var(--rl-yellow); }
    .drawer-footer { padding-top: 18px; margin-top: 18px; border-top: 1px solid rgba(246, 241, 230, 0.14); color: rgba(246, 241, 230, 0.5); font-size: 0.68rem; font-weight: 700; letter-spacing: 0.18em; text-transform: uppercase; }

    .drawer-overlay a:focus-visible, .drawer-overlay button:focus-visible { outline: 2px solid var(--rl-yellow); outline-offset: 3px; }
    @keyframes drawerItemIn { from { opacity: 0; transform: translateX(14px); } to { opacity: 1; transform: translateX(0); } }
    .drawer-overlay.is-open .drawer-nav-list > li,
    .drawer-overlay.is-open .drawer-actions-stack,
    .drawer-overlay.is-open .drawer-contact-wrap,
    .drawer-overlay.is-open .drawer-social-bar { animation: drawerItemIn 0.45s cubic-bezier(0.16, 1, 0.3, 1) both; }
    .drawer-overlay.is-open .drawer-nav-list > li:nth-child(2) { animation-delay: 0.06s; }
    .drawer-overlay.is-open .drawer-actions-stack { animation-delay: 0.12s; }
    .drawer-overlay.is-open .drawer-contact-wrap { animation-delay: 0.18s; }
    .drawer-overlay.is-open .drawer-social-bar { animation-delay: 0.24s; }
    @media (prefers-reduced-motion: reduce) {
      .drawer-content, .drawer-overlay { transition: none; }
      .drawer-overlay.is-open .drawer-nav-list > li,
      .drawer-overlay.is-open .drawer-actions-stack,
      .drawer-overlay.is-open .drawer-contact-wrap,
      .drawer-overlay.is-open .drawer-social-bar { animation: none; }
    }


    /* ========================================================
       RODAPÉ GLOBAL UNIVERSAL (TODAS AS PÁGINAS)
       ======================================================== */
    .site-global-footer {
      background: #02050D !important;
      border-top: 1px solid rgba(255, 255, 255, 0.08);
      padding: 60px 0 30px 0;
      width: 100%;
      box-sizing: border-box;
      position: relative;
      z-index: 50;
    }
    .footer-inner-container { width: min(1240px, 92%); margin: 0 auto; box-sizing: border-box; }
    .footer-main-grid { display: grid; grid-template-columns: 1.3fr 0.9fr 1.1fr 1.3fr; gap: 32px; margin-bottom: 40px; }
    .footer-brand-title { color: #FFFFFF; font-size: 1.15rem; font-weight: 900; margin-bottom: 12px; display: flex; align-items: center; gap: 8px; }
    .footer-brand-badge { background: var(--rl-yellow); color: var(--rl-blue); font-size: 0.65rem; font-weight: 900; padding: 2px 6px; border-radius: 4px; }
    .footer-brand-desc { color: #94A3B8; font-size: 0.85rem; line-height: 1.6; max-width: 300px; margin: 0; }
    .footer-col-header { color: #FFFFFF; font-size: 0.86rem; font-weight: 800; text-transform: uppercase; letter-spacing: 0.8px; margin: 0 0 16px 0; }
    .footer-links-list { list-style: none; padding: 0; margin: 0; display: flex; flex-direction: column; gap: 10px; }
    .footer-links-list a { color: #94A3B8; text-decoration: none; font-size: 0.84rem; font-weight: 600; }
    .footer-links-list a:hover { color: var(--rl-yellow); }
    .footer-social-links { display: flex; flex-direction: column; gap: 10px; }
    .footer-social-item { display: inline-flex; align-items: center; gap: 10px; color: #CBD5E1; text-decoration: none; font-size: 0.84rem; font-weight: 700; }
    .footer-social-item.yt:hover { color: #FF4D4D; }
    .footer-social-item.ig:hover { color: #FF6699; }
    .footer-social-item.wpp:hover { color: #25D366; }
    .footer-bottom-copy { border-top: 1px solid rgba(255, 255, 255, 0.06); padding-top: 24px; text-align: center; }
    .footer-bottom-copy p { color: #64748B; font-size: 0.76rem; margin: 0; }


    @media (max-width: 992px) {
      #radioBoxDesktop { display: none !important; }
      .capsule-nav { display: none !important; }
      .drawer-toggle-btn { display: flex !important; }
      .capsule-header-wrapper { top: 10px !important; padding: 0 12px !important; }
      .capsule-header { width: 100% !important; padding: 9px 10px 9px 16px !important; border-radius: 20px !important; }
      .capsule-cta-mobile { display: inline-flex; align-items: center; gap: 5px; margin-left: auto; color: var(--rl-yellow); text-decoration: none; font-size: 0.78rem; font-weight: 800; letter-spacing: 0.05em; text-transform: uppercase; white-space: nowrap; padding: 12px 2px 10px; border-bottom: 2px solid var(--rl-yellow); box-sizing: border-box; }
      .capsule-cta-mobile:focus-visible { outline: 2px solid var(--rl-yellow); outline-offset: 3px; }
      .tuner-modal-backdrop { align-items: flex-end !important; padding: 0 !important; }
      .tuner-modal-card { width: 100% !important; border-radius: 20px 20px 0 0 !important; border-left: 0 !important; border-right: 0 !important; border-bottom: 0 !important; }
      .footer-main-grid { grid-template-columns: 1fr !important; gap: 28px !important; }
      .site-global-footer { padding: 45px 0 30px 0 !important; }
    }
    @media (min-width: 993px) and (max-width: 1150px) {
      .capsule-header { gap: 14px !important; padding: 10px 16px !important; }
      .capsule-nav { gap: 18px; }
      .nav-item-link { font-size: 0.8rem; }
      .capsule-radio-box { padding-left: 14px; gap: 8px; }
      .radio-station-title { max-width: 92px; }
    }
    @media (max-width: 480px) {
      .capsule-header { gap: 12px !important; padding: 8px 8px 8px 14px !important; }
      .capsule-brand { gap: 10px; }
      .capsule-logo { width: 38px; height: 38px; }
      .capsule-title { font-size: 0.94rem; }
      .capsule-sub-badge { display: none; }
      .capsule-cta-mobile { font-size: 0.72rem; letter-spacing: 0.03em; }
    }
  `;


  // Fontes oficiais do evento (ordem de Max, 14/12/2026): o nav garante
  // Bricolage Grotesque + Outfit em toda pagina que ele alcanca.
  if (!document.querySelector('link[href*="Bricolage+Grotesque"]')) {
    const fontLink = document.createElement("link");
    fontLink.rel = "stylesheet";
    fontLink.href = "https://fonts.googleapis.com/css2?family=Bricolage+Grotesque:opsz,wght@12..96,700;12..96,800&family=Outfit:wght@400;500;600;700;800&display=swap";
    document.head.appendChild(fontLink);
  }

  const styleSheet = document.createElement("style");
  styleSheet.type = "text/css";
  styleSheet.innerText = styles;
  document.head.appendChild(styleSheet);


  // ========================================================
  // 4. HTML INJETADO
  // ========================================================
  const initialStation = RADIO_STATIONS[0];
  // Caminho (relativo ao site) da aplicação de vendas.
  const VENDAS_APP_HREF = resolveVendasAppHref();
  const MINHA_CONTA_HREF = resolveMinhaContaHref();
  // COMPRAR INGRESSO (Max, 14/12/2026): atalho do cabecalho direto para
  // onde comeca o fluxo de compras (pacotes). Dentro do fluxo ele nao
  // nasce, para nao duplicar de forma confusa quem ja esta comprando.
  const COMPRAR_INGRESSO_HREF = VENDAS_APP_HREF + '#formatos';
  const NO_FLUXO_DE_VENDAS = /\/vendas-bc-2027\//.test(window.location.pathname);


  const headerHTML = `
    <header class="capsule-header-wrapper">
      <div class="capsule-header">
        <a href="index.html" class="capsule-brand">
          <div class="capsule-logo">
            <img src="./img-videos/logos/logo-rota-latina-emblema.png" onerror="this.onerror=null;this.src='./img/logo.png';" alt="Rota Latina">
          </div>
          <div class="capsule-title">ROTA LATINA <span class="capsule-sub-badge">BC</span></div>
        </a>


        <nav class="capsule-nav">
          <a href="index.html" class="nav-item-link active">Início</a>
          <div class="nav-dropdown-wrapper">
            <a href="bc.html" class="nav-item-link dropdown-trigger" onclick="window.goToBcHero(event)">
              Bachatas do Caribe <span class="nav-arrow">▾</span>
            </a>
            <div class="nav-dropdown-card">
              <a href="bc.html" class="dropdown-link" onclick="window.goToBcHero(event)">
                <span class="dd-title">Próxima Edição</span>
                <small class="dd-sub">Lista VIP e detalhes</small>
              </a>
              <div class="dropdown-divider"></div>
              <a href="galeria-bc.html" class="dropdown-link">
                <span class="dd-title">Galeria de Edições</span>
                <small class="dd-sub">Fotos dos nossos eventos</small>
              </a>
              <div class="dropdown-divider"></div>
              <a href="bc.html#depoimentos" class="dropdown-link">
                <span class="dd-title">Depoimentos</span>
                <small class="dd-sub">Experiências de quem já viveu</small>
              </a>
              <div class="dropdown-divider"></div>
              <a href="${VENDAS_APP_HREF}" class="dropdown-link">
                <span class="dd-title">Escolher meu pacote</span>
                <small class="dd-sub">Garanta seu acesso à edição 2027</small>
              </a>
              <div class="dropdown-divider"></div>
              <a href="${MINHA_CONTA_HREF}" class="dropdown-link">
                <span class="dd-title">Minha Conta</span>
                <small class="dd-sub">Pedidos, hospedagem, vouchers e perfil</small>
              </a>
              <div class="dropdown-divider"></div>
              <a href="termos.html" class="dropdown-link">
                <span class="dd-title">Termos</span>
                <small class="dd-sub">Regras e condições de participação</small>
              </a>
            </div>
          </div>
          ${NO_FLUXO_DE_VENDAS ? '' : `<a href="${COMPRAR_INGRESSO_HREF}" class="nav-item-link nav-cta-link">Comprar Ingresso <span class="nav-cta-arrow" aria-hidden="true">→</span></a>`}
        </nav>


        <div class="capsule-radio-box" id="radioBoxDesktop">
          <div class="radio-live-status"><span class="live-blink-dot"></span></div>
          <div class="radio-info-text" onclick="window.toggleTunerModal(true)" title="Trocar de ritmo">
            <strong class="radio-station-title" id="radioCurrentTitleDesktop">${initialStation.name}</strong>
            <small class="radio-hint-sub">Ao Vivo</small>
          </div>
          <div class="equalizer-bars">
            <span class="bar bar-1"></span><span class="bar bar-2"></span><span class="bar bar-3"></span><span class="bar bar-4"></span>
          </div>
          <button type="button" class="radio-toggle-btn" id="btnRadioDesktop" onclick="window.toggleRadioHeader()" aria-label="Tocar rádio">
            <span id="radioIconDesktop">▶</span>
          </button>
          <button type="button" class="radio-tuner-btn" onclick="window.toggleTunerModal(true)">
            <span class="tuner-btn-text">Ritmos</span>
          </button>
        </div>


        ${NO_FLUXO_DE_VENDAS ? '' : `<a href="${COMPRAR_INGRESSO_HREF}" class="capsule-cta-mobile">Comprar Ingresso <span aria-hidden="true">→</span></a>`}
        <button type="button" class="drawer-toggle-btn" onclick="window.toggleDrawer(true)" aria-label="Abrir Menu">
          <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
            <line x1="3" y1="12" x2="21" y2="12"></line>
            <line x1="3" y1="6" x2="21" y2="6"></line>
            <line x1="3" y1="18" x2="21" y2="18"></line>
          </svg>
        </button>
      </div>
    </header>


    <audio id="audioStreamBachata" preload="none">
      <source id="audioSourceDynamic" src="${resolveAudioUrl(initialStation.url)}" type="audio/mpeg">
    </audio>


    <div class="tuner-modal-backdrop" id="tunerModal" onclick="window.toggleTunerModal(false)">
      <div class="tuner-modal-card" onclick="event.stopPropagation()">
        <div class="tuner-header">
          <div>
            <div class="tuner-eyebrow"><span class="live-blink-dot"></span>Rádio ao vivo</div>
            <div class="tuner-title">Sintonizador <span>Rota Latina</span></div>
          </div>
          <button type="button" class="tuner-close-btn" onclick="window.toggleTunerModal(false)" aria-label="Fechar rádio">✕</button>
        </div>
        <div class="tuner-stations-list" id="stationsContainer"></div>
      </div>
    </div>


    <!-- DRAWER LATERAL PREMIUM (MOBILE) -->
    <div class="drawer-overlay" id="drawerOverlay" onclick="window.toggleDrawer(false)">
      <div class="drawer-content" onclick="event.stopPropagation()">
        <div class="drawer-header">
          <div class="drawer-brand">ROTA LATINA <span>BC</span></div>
          <div class="drawer-user" id="drawer-user" hidden>
            <div class="drawer-user-avatar" id="drawer-user-avatar"></div>
            <span class="drawer-user-name" id="drawer-user-name"></span>
          </div>
          <button type="button" class="drawer-close-btn" onclick="window.toggleDrawer(false)" aria-label="Fechar Menu">✕</button>
        </div>
        <div class="drawer-scroll-body">
          ${NO_FLUXO_DE_VENDAS ? '' : `<a href="${COMPRAR_INGRESSO_HREF}" class="drawer-cta-comprar"><span>Comprar Ingresso</span><span class="drawer-cta-arrow" aria-hidden="true">→</span></a>`}
          <ul class="drawer-nav-list">
            <li><a href="index.html" class="drawer-link"><span class="drawer-index">01</span>Início</a></li>
            <li class="drawer-group-item">
              <button type="button" class="drawer-link is-highlight" id="drawerBcToggle" aria-expanded="false" aria-controls="drawer-bc-subgroup" onclick="window.toggleDrawerBc(this)">
                <span class="drawer-index">02</span><span>Bachatas do Caribe</span><span class="drawer-chevron" aria-hidden="true">▾</span>
              </button>
              <div class="drawer-subgroup" id="drawer-bc-subgroup"><div class="drawer-subgroup-inner">
                <a href="bc.html" class="drawer-sublink" onclick="window.toggleDrawer(false); window.goToBcHero(event);">Próxima Edição</a>
                <a href="galeria-bc.html" class="drawer-sublink">Galeria de Edições</a>
                <a href="bc.html#depoimentos" class="drawer-sublink">Depoimentos</a>
                <a href="${VENDAS_APP_HREF}" class="drawer-sublink is-cta">Escolher meu pacote</a>
                <a href="${MINHA_CONTA_HREF}" class="drawer-sublink">Minha Conta</a>
                <a href="termos.html" class="drawer-sublink">Termos</a>
              </div></div>
            </li>
          </ul>


          <div class="drawer-actions-stack">
            <a href="javascript:void(0)" onclick="window.toggleDrawer(false); window.toggleTunerModal(true);" class="drawer-action-pill">
              <div class="pill-left">
                <span class="live-blink-dot"></span>
                <span class="pill-title">Rádio Ao Vivo</span>
              </div>
              <span class="pill-badge">9 ritmos</span>
            </a>
            <a href="https://media.rotalatina.com.br/home.html" target="_blank" rel="noopener noreferrer" class="drawer-action-pill">
              <div class="pill-left">
                <span class="pill-title">Donos de Hospedagens</span>
              </div>
              <span class="pill-arrow">→</span>
            </a>
          </div>


          <div class="drawer-contact-wrap">
            <a href="https://wa.me/5511994098125" target="_blank" rel="noopener noreferrer" class="drawer-whatsapp-btn">
              <span>Falar no WhatsApp</span>
            </a>
          </div>


          <div class="drawer-social-bar">
            <span class="social-bar-label">Canais Oficiais</span>
            <div class="social-icons-row">
              <a href="https://www.youtube.com/@RotaLatina" target="_blank" rel="noopener noreferrer" class="social-circle-btn yt" aria-label="YouTube">
                <svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor"><path d="M23.498 6.186a3.016 3.016 0 0 0-2.122-2.136C19.505 3.545 12 3.545 12 3.545s-7.505 0-9.377.505A3.017 3.017 0 0 0 .502 6.186C0 8.07 0 12 0 12s0 3.93.502 5.814a3.016 3.016 0 0 0 2.122 2.136c1.871.505 9.376.505 9.376.505s7.505 0 9.377-.505a3.015 3.015 0 0 0 2.122-2.136C24 15.93 24 12 24 12s0-3.93-.502-5.814zM9.545 15.568V8.432L15.818 12l-6.273 3.568z"/></svg>
              </a>
              <a href="https://www.instagram.com/rotalatina_/" target="_blank" rel="noopener noreferrer" class="social-circle-btn ig" aria-label="Instagram">
                <svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor"><path d="M12 2.163c3.204 0 3.584.012 4.85.07 3.252.148 4.771 1.691 4.919 4.919.058 1.265.069 1.645.069 4.849 0 3.205-.012 3.584-.069 4.849-.149 3.225-1.664 4.771-4.919 4.919-1.266.058-1.644.07-4.85.07-3.204 0-3.584-.012-4.849-.07-3.26-.149-4.771-1.699-4.919-4.92-.058-1.265-.07-1.644-.07-4.849 0-3.204.013-3.583.07-4.849.149-3.227 1.664-4.771 4.919-4.919 1.266-.057 1.645-.069 4.849-.069zm0-2.163c-3.259 0-3.667.014-4.947.072-4.358.2-6.78 2.618-6.98 6.98-.059 1.281-.073 1.689-.073 4.948 0 3.259.014 3.668.072 4.948.2 4.358 2.618 6.78 6.98 6.98 1.281.058 1.689.072 4.948.072 3.259 0 3.668-.014 4.948-.072 4.354-.2 6.782-2.618 6.979-6.98.059-1.28.073-1.689.073-4.948 0-3.259-.014-3.667-.072-4.947-.196-4.354-2.617-6.78-6.979-6.98-1.281-.059-1.69-.073-4.949-.073zm0 5.838c-3.403 0-6.162 2.759-6.162 6.162s2.759 6.163 6.162 6.163 6.162-2.759 6.162-6.163c0-3.403-2.759-6.162-6.162-6.162zm0 10.162c-2.209 0-4-1.79-4-4 0-2.209 1.79-4 4-4s4 1.791 4 4c0 2.21-1.791 4-4 4zm6.406-11.845c-.796 0-1.441.645-1.441 1.44s.645 1.44 1.441 1.44c.795 0 1.439-.645 1.439-1.44s-.644-1.44-1.439-1.44z"/></svg>
              </a>
              <a href="https://chat.whatsapp.com/HamnGsaa0mFFVhT6rxstJC?s=cl&p=a&mlu=4&ilr=4" target="_blank" rel="noopener noreferrer" class="social-circle-btn wpp" aria-label="WhatsApp VIP">
                <svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor"><path d="M.057 24l1.687-6.163c-1.041-1.804-1.588-3.849-1.587-5.946.003-6.556 5.338-11.891 11.893-11.891 3.181.001 6.167 1.24 8.413 3.488 2.245 2.248 3.481 5.236 3.48 8.414-.003 6.557-5.338 11.892-11.893 11.892-1.99-.001-3.951-.5-5.688-1.448l-6.305 1.654zm6.597-3.807c1.676.995 3.276 1.591 5.392 1.592 5.448 0 9.886-4.434 9.889-9.885.002-5.462-4.415-9.89-9.881-9.892-5.452 0-9.887 4.434-9.889 9.884-.001 2.225.651 3.891 1.746 5.634l-.999 3.648 3.742-.981zm11.387-5.464c-.074-.124-.272-.198-.57-.347-.297-.149-1.758-.868-2.031-.967-.272-.099-.47-.149-.669.149-.198.297-.768.967-.941 1.165-.173.198-.347.223-.644.074-.297-.149-1.255-.462-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.297-.347.446-.521.151-.172.2-.296.3-.495.099-.198.05-.372-.025-.521-.075-.148-.669-1.611-.916-2.206-.242-.579-.487-.501-.669-.51l-.57-.01c-.198 0-.52.074-.792.372s-1.04 1.016-1.04 2.479 1.065 2.876 1.213 3.074c.149.198 2.095 3.2 5.076 4.487.709.306 1.263.489 1.694.626.712.226 1.36.194 1.872.118.571-.085 1.758-.719 2.006-1.413.248-.695.248-1.29.173-1.414z"/></svg>
              </a>
            </div>
          </div>
        </div>
        <div class="drawer-footer">Bachatas do Caribe • Rota Latina</div>
      </div>
    </div>
  `;


  document.body.insertAdjacentHTML('afterbegin', headerHTML);


  // ========================================================
  // 5. LÓGICA DO PLAYER E NAVEGAÇÃO
  // ========================================================
  const audio = document.getElementById('audioStreamBachata');
  const boxDesktop = document.getElementById('radioBoxDesktop');

  const titleDesktop = document.getElementById('radioCurrentTitleDesktop');
  const iconDesktop = document.getElementById('radioIconDesktop');
  const stationsContainer = document.getElementById('stationsContainer');


  function updatePlayerUI(isPlaying) {
    const symbol = isPlaying ? '⏸' : '▶';
    if (iconDesktop) iconDesktop.innerText = symbol;
    if (isPlaying) {
      if (boxDesktop) boxDesktop.classList.add('is-playing');
    } else {
      if (boxDesktop) boxDesktop.classList.remove('is-playing');
    }
  }


  function renderStationsUI() {
    stationsContainer.innerHTML = '';
    RADIO_STATIONS.forEach((st, idx) => {
      const isSelected = idx === currentStationIndex;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `station-btn ${isSelected ? 'is-active' : ''}`;
      btn.onclick = () => window.switchStation(idx);
      const cleanName = st.name.replace(/[\u{1F1E6}-\u{1F1FF}]|⚡/gu, '').replace(/\s+/g, ' ').trim();
      btn.innerHTML = `<span>${cleanName}</span><span class="station-state">${isSelected ? 'No ar' : 'Ouvir'}</span>`;
      stationsContainer.appendChild(btn);
    });
  }
  renderStationsUI();


  window.switchStation = function (idx) {
    currentStationIndex = idx;
    const st = RADIO_STATIONS[idx];
    if (titleDesktop) titleDesktop.innerHTML = st.name;
    renderStationsUI();
    audio.src = resolveAudioUrl(st.url);
    audio.load();
    audio.play().then(() => updatePlayerUI(true)).catch(e => console.log(e));
    window.toggleTunerModal(false);
  };


  window.toggleRadioHeader = function () {
    if (!audio) return;
    if (audio.paused) {
      if (!audio.src || audio.src === '' || audio.src === window.location.href) {
        audio.src = resolveAudioUrl(RADIO_STATIONS[currentStationIndex].url);
      }
      audio.load();
      audio.play().then(() => updatePlayerUI(true)).catch(e => console.log(e));
    } else {
      window.pauseRadioGlobal();
    }
  };


  window.pauseRadioGlobal = function () {
    if (!audio) return;
    audio.pause();
    updatePlayerUI(false);
  };


  window.toggleTunerModal = function (open) {
    const modal = document.getElementById('tunerModal');
    if (!modal) return;
    if (open) { renderStationsUI(); modal.classList.add('is-open'); }
    else { modal.classList.remove('is-open'); }
  };


  window.toggleDrawer = function (open) {
    const overlay = document.getElementById('drawerOverlay');
    if (!overlay) return;
    if (open) overlay.classList.add('is-open');
    else overlay.classList.remove('is-open');
  };

  window.toggleDrawerBc = function (btn) {
    const item = btn.closest('.drawer-group-item');
    if (!item) return;
    const open = item.classList.toggle('is-open');
    btn.setAttribute('aria-expanded', open ? 'true' : 'false');
  };


  window.goToBcHero = function(e) {
    const currentPath = window.location.pathname.split('?')[0].split('#')[0];
    const isAlreadyOnBc = /(?:^|\/)bc\.html$/i.test(currentPath) || currentPath.endsWith('/bc');
    if (isAlreadyOnBc) {
      if (e) e.preventDefault();
      window.scrollTo({ top: 0, behavior: 'smooth' });
      if (history.pushState) history.pushState(null, null, 'bc.html');
    } else {
      window.location.href = 'bc.html';
    }
    const dd = document.querySelector('.nav-dropdown-wrapper');
    if (dd) dd.classList.remove('is-open');
  };


  const ddWrapper = document.querySelector('.nav-dropdown-wrapper');
  if (ddWrapper) {
    document.addEventListener('click', function (e) {
      if (!ddWrapper.contains(e.target)) ddWrapper.classList.remove('is-open');
    });
  }


  // AUTO-PAUSE EM VÍDEOS
  document.addEventListener('play', function (e) {
    if (e.target && e.target.tagName === 'VIDEO' && !e.target.muted && e.target.volume > 0) {
      window.pauseRadioGlobal();
    }
  }, true);


  window.addEventListener('message', function (event) {
    try {
      const data = typeof event.data === 'string' ? JSON.parse(event.data) : event.data;
      if (data && data.event === 'onStateChange' && data.info === 1) window.pauseRadioGlobal();
    } catch (err) {}
  });


  function hookYouTubeIframes() {
    const iframes = document.querySelectorAll('iframe[src*="youtube.com"], iframe[src*="youtu.be"]');
    iframes.forEach((iframe) => {
      let src = iframe.getAttribute('src');
      if (src && !src.includes('enablejsapi=1')) {
        const delimiter = src.includes('?') ? '&' : '?';
        iframe.setAttribute('src', src + delimiter + 'enablejsapi=1');
      }
    });
  }
  const observer = new MutationObserver(hookYouTubeIframes);
  observer.observe(document.body, { childList: true, subtree: true });
  hookYouTubeIframes();


  // ========================================================
  // 6. INJEÇÃO DO RODAPÉ GLOBAL UNIVERSAL
  // ========================================================
  const footerHTML = `
    <footer class="site-global-footer">
      <div class="footer-inner-container">
        <div class="footer-main-grid">
          <div class="footer-col-brand">
            <div class="footer-brand-title">ROTA LATINA <span class="footer-brand-badge">BC</span></div>
            <p class="footer-brand-desc">Turismo de experiência, vivências paradisíacas e a paixão pela autêntica dança dominicana.</p>
          </div>
          <div class="footer-col-nav">
            <h4 class="footer-col-header">Navegação</h4>
            <ul class="footer-links-list">
              <li><a href="index.html">Início</a></li>
              <li><a href="bc.html">Bachatas do Caribe (VIP)</a></li>
              <li><a href="galeria-bc.html">Galeria de Edições</a></li>
              <li><a href="bc.html#depoimentos">Depoimentos Reais</a></li>
            </ul>
          </div>
          <div class="footer-col-parcerias">
            <h4 class="footer-col-header">Parcerias</h4>
            <ul class="footer-links-list">
              <li><a href="https://media.rotalatina.com.br/home.html" target="_blank" rel="noopener noreferrer" style="color: var(--rl-yellow); font-weight: 700;">🏨 Donos de Hospedagens</a></li>
              <li><a href="https://wa.me/5511994098125" target="_blank" rel="noopener noreferrer">💬 WhatsApp Comercial</a></li>
              <li style="color: #64748B; font-size: 0.78rem;">Ilha Grande • Angra dos Reis / RJ</li>
            </ul>
          </div>
          <div class="footer-col-social">
            <h4 class="footer-col-header">Canais Oficiais</h4>
            <div class="footer-social-links">
              <a href="https://www.youtube.com/@RotaLatina" target="_blank" rel="noopener noreferrer" class="footer-social-item yt">
                <svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor"><path d="M23.498 6.186a3.016 3.016 0 0 0-2.122-2.136C19.505 3.545 12 3.545 12 3.545s-7.505 0-9.377.505A3.017 3.017 0 0 0 .502 6.186C0 8.07 0 12 0 12s0 3.93.502 5.814a3.016 3.016 0 0 0 2.122 2.136c1.871.505 9.376.505 9.376.505s7.505 0 9.377-.505a3.015 3.015 0 0 0 2.122-2.136C24 15.93 24 12 24 12s0-3.93-.502-5.814zM9.545 15.568V8.432L15.818 12l-6.273 3.568z"/></svg>
                <span>YouTube Oficial</span>
              </a>
              <a href="https://www.instagram.com/rotalatina_/" target="_blank" rel="noopener noreferrer" class="footer-social-item ig">
                <svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor"><path d="M12 2.163c3.204 0 3.584.012 4.85.07 3.252.148 4.771 1.691 4.919 4.919.058 1.265.069 1.645.069 4.849 0 3.205-.012 3.584-.069 4.849-.149 3.225-1.664 4.771-4.919 4.919-1.266.058-1.644.07-4.85.07-3.204 0-3.584-.012-4.849-.07-3.26-.149-4.771-1.699-4.919-4.92-.058-1.265-.07-1.644-.07-4.849 0-3.204.013-3.583.07-4.849.149-3.227 1.664-4.771 4.919-4.919 1.266-.057 1.645-.069 4.849-.069zm0-2.163c-3.259 0-3.667.014-4.947.072-4.358.2-6.78 2.618-6.98 6.98-.059 1.281-.073 1.689-.073 4.948 0 3.259.014 3.668.072 4.948.2 4.358 2.618 6.78 6.98 6.98 1.281.058 1.689.072 4.948.072 3.259 0 3.668-.014 4.948-.072 4.354-.2 6.782-2.618 6.979-6.98.059-1.28.073-1.689.073-4.948 0-3.259-.014-3.667-.072-4.947-.196-4.354-2.617-6.78-6.979-6.98-1.281-.059-1.69-.073-4.949-.073zm0 5.838c-3.403 0-6.162 2.759-6.162 6.162s2.759 6.163 6.162 6.163 6.162-2.759 6.162-6.163c0-3.403-2.759-6.162-6.162-6.162zm0 10.162c-2.209 0-4-1.79-4-4 0-2.209 1.79-4 4-4s4 1.791 4 4c0 2.21-1.791 4-4 4zm6.406-11.845c-.796 0-1.441.645-1.441 1.44s.645 1.44 1.441 1.44c.795 0 1.439-.645 1.439-1.44s-.644-1.44-1.439-1.44z"/></svg>
                <span>@rotalatina_</span>
              </a>
              <a href="https://chat.whatsapp.com/HamnGsaa0mFFVhT6rxstJC?s=cl&p=a&mlu=4&ilr=4" target="_blank" rel="noopener noreferrer" class="footer-social-item wpp">
                <svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor"><path d="M.057 24l1.687-6.163c-1.041-1.804-1.588-3.849-1.587-5.946.003-6.556 5.338-11.891 11.893-11.891 3.181.001 6.167 1.24 8.413 3.488 2.245 2.248 3.481 5.236 3.48 8.414-.003 6.557-5.338 11.892-11.893 11.892-1.99-.001-3.951-.5-5.688-1.448l-6.305 1.654zm6.597-3.807c1.676.995 3.276 1.591 5.392 1.592 5.448 0 9.886-4.434 9.889-9.885.002-5.462-4.415-9.89-9.881-9.892-5.452 0-9.887 4.434-9.889 9.884-.001 2.225.651 3.891 1.746 5.634l-.999 3.648 3.742-.981zm11.387-5.464c-.074-.124-.272-.198-.57-.347-.297-.149-1.758-.868-2.031-.967-.272-.099-.47-.149-.669.149-.198.297-.768.967-.941 1.165-.173.198-.347.223-.644.074-.297-.149-1.255-.462-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.297-.347.446-.521.151-.172.2-.296.3-.495.099-.198.05-.372-.025-.521-.075-.148-.669-1.611-.916-2.206-.242-.579-.487-.501-.669-.51l-.57-.01c-.198 0-.52.074-.792.372s-1.04 1.016-1.04 2.479 1.065 2.876 1.213 3.074c.149.198 2.095 3.2 5.076 4.487.709.306 1.263.489 1.694.626.712.226 1.36.194 1.872.118.571-.085 1.758-.719 2.006-1.413.248-.695.248-1.29.173-1.414z"/></svg>
                <span>Grupo VIP WhatsApp</span>
              </a>
            </div>
          </div>
        </div>
        <div class="footer-bottom-copy">
          <p>&copy; 2026 Rota Latina • Bachatas do Caribe. Todos os direitos reservados.</p>
        </div>
      </div>
    </footer>
  `;


  // RENDERIZAÇÃO BLINDADA DO RODAPÉ GLOBAL
  function renderGlobalFooter() {
    // Remove rodapés duplicados antigos
    document.querySelectorAll('.site-footer, .site-global-footer').forEach(el => el.remove());
    // Garante inserção no final do body
    if (document.body) {
      document.body.insertAdjacentHTML('beforeend', footerHTML);
    }
  }


  // ========================================================
  // 7. CURSOR ESCUNA COM PIRATA (so paginas da raiz)
  // Movido do index em 14/12/2026: mesmo desenho fluido aprovado,
  // so desktop com ponteiro fino, reduced-motion respeitado.
  // Correcao de Max: nunca no fluxo de vendas (vendas-bc-2027)
  // nem na Minha Conta - trava por caminho, CSS incluso.
  // ========================================================
  const cursorNaRaiz = !/\/vendas-bc-2027\//.test(window.location.pathname);
  const cursorStyles = `
    /* ================= CURSOR ESCUNA ================= */
    @media (hover: hover) and (pointer: fine) {
      body, a, button, [role="button"], input, select, textarea {
        cursor: none;
      }

      .custom-cursor-escuna {
        position: fixed;
        top: 0;
        left: 0;
        width: 46px;
        height: 46px;
        pointer-events: none;
        z-index: 999999;
        opacity: 0;
        transform-origin: 45px 30px;
        will-change: transform;
        filter: drop-shadow(0 5px 9px rgba(4, 9, 21, 0.5));
        transition: opacity 0.25s ease;
      }

      .custom-cursor-escuna.is-visible { opacity: 1; }

      .custom-cursor-escuna svg {
        width: 100%;
        height: 100%;
        display: block;
        overflow: visible;
      }

      .custom-cursor-escuna .escuna-bob {
        transform-origin: 50% 78%;
        animation: escunaBob 2.6s ease-in-out infinite;
      }

      @keyframes escunaBob {
        0%, 100% { transform: translateY(0) rotate(-1.2deg); }
        50% { transform: translateY(-1.6px) rotate(1.2deg); }
      }

      .custom-cursor-escuna.is-hovering {
        filter: drop-shadow(0 0 13px rgba(244, 196, 0, 0.95)) brightness(1.08);
      }

      .escuna-wake {
        position: fixed;
        pointer-events: none;
        z-index: 999998;
        border-radius: 50%;
        background: radial-gradient(circle, rgba(255,255,255,0.95) 0%, rgba(216,199,161,0.55) 55%, rgba(216,199,161,0) 100%);
        transform: translate(-50%, -50%);
        animation: escunaWakeFade 0.7s ease-out forwards;
      }

      @keyframes escunaWakeFade {
        0% { opacity: 0.85; }
        100% {
          opacity: 0;
          transform: translate(calc(-50% + var(--drift-x, 0px)), calc(-50% + var(--drift-y, 0px))) scale(2.6);
        }
      }
    }

    @media (hover: none), (pointer: coarse) {
      .custom-cursor-escuna, .escuna-wake { display: none; }
    }

    @media (prefers-reduced-motion: reduce) {
      .custom-cursor-escuna .escuna-bob { animation: none; }
      .escuna-wake { display: none; }
    }
  `;
  if (cursorNaRaiz) {
    const cursorStyleSheet = document.createElement('style');
    cursorStyleSheet.innerText = cursorStyles;
    document.head.appendChild(cursorStyleSheet);
  }

  const cursorHTML = `
  <div class="custom-cursor-escuna" id="cursorEscuna" aria-hidden="true">
    <svg viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg">
      <g class="escuna-bob">
        <!-- bandeira -->
        <path d="M32 3 L44 6.5 L32 10 Z" fill="#F4C400"/>
        <!-- mastros -->
        <path d="M32 3 V40" stroke="#5B3A24" stroke-width="2.4" stroke-linecap="round"/>
        <path d="M18 14 V40" stroke="#5B3A24" stroke-width="2" stroke-linecap="round"/>
        <!-- velas -->
        <path d="M34 12 C42 16 45 24 43 33 L34 33 Z" fill="#F3E9D2"/>
        <path d="M30 12 C23 16 20 24 22 33 L30 33 Z" fill="#E7D9BC"/>
        <path d="M20 18 C25 21 27 27 26 34 L20 34 Z" fill="#F3E9D2"/>
        <!-- pirata -->
        <circle cx="40" cy="34" r="4.6" fill="#E8B48C"/>
        <path d="M34.5 32.5 C36 28.5 44 28.5 45.5 32.5 C42 30.8 38 30.8 34.5 32.5 Z" fill="#071F2B"/>
        <circle cx="41.8" cy="34.2" r="1.5" fill="#071F2B"/>
        <path d="M36 39 C37 36.5 43 36.5 44 39 L44.6 44 L35.4 44 Z" fill="#0A2636"/>
        <path d="M40 37.5 L40 44" stroke="#F4C400" stroke-width="1.6"/>
        <!-- casco -->
        <path d="M6 42 L58 42 L51 54 C44 58 20 58 13 54 Z" fill="#071F2B"/>
        <path d="M6 42 L58 42 L56 46 L8 46 Z" fill="#F4C400"/>
        <circle cx="24" cy="51" r="2" fill="#D8C7A1"/>
        <circle cx="34" cy="52" r="2" fill="#D8C7A1"/>
        <circle cx="44" cy="51" r="2" fill="#D8C7A1"/>
        <!-- proa: ponto exato do clique -->
        <path d="M58 42 L63 38 L57 47 Z" fill="#5B3A24"/>
      </g>
    </svg>
  </div>
  `;

(function() {
  if (!cursorNaRaiz) return;
  if (!window.matchMedia('(hover: hover) and (pointer: fine)').matches) return;

  if (document.getElementById('cursorEscuna')) return;
  document.body.insertAdjacentHTML('beforeend', cursorHTML);
  const escuna = document.getElementById('cursorEscuna');
  if (!escuna) return;

  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  let mouseX = -100, mouseY = -100;
  let currentX = -100, currentY = -100;
  let velX = 0, velY = 0;
  let facingAngle = 0, targetFacingAngle = 0;
  let tilt = 0, scale = 1, targetScale = 1;
  let lastTrail = 0, wakeCount = 0, raf = null, lastFrame = 0, started = false;

  // Amortecimento exponencial independente da taxa de quadros:
  // o mesmo movimento a 60Hz ou 120Hz, sem salto ao mudar de direcao.
  function damp(current, target, rate, dt) {
    return current + (target - current) * (1 - Math.exp(-rate * dt));
  }

  function startLoop() {
    if (!raf) {
      lastFrame = performance.now();
      raf = requestAnimationFrame(loop);
    }
  }

  window.addEventListener('mousemove', (e) => {
    mouseX = e.clientX;
    mouseY = e.clientY;
    if (!started) {
      // Primeiro movimento: nasce no mouse, sem voar pela tela.
      currentX = mouseX;
      currentY = mouseY;
      started = true;
    }
    escuna.classList.add('is-visible');
    startLoop();
  }, { passive: true });

  document.addEventListener('mouseleave', () => escuna.classList.remove('is-visible'));

  function createWake(x, y, angleDeg) {
    const p = document.createElement('div');
    p.className = 'escuna-wake';
    const size = Math.random() * 4 + 5;
    const dir = Math.cos(angleDeg * Math.PI / 180);
    p.style.width = size + 'px';
    p.style.height = size + 'px';
    p.style.left = (x - dir * 30) + 'px';
    p.style.top = (y + 14) + 'px';
    p.style.setProperty('--drift-x', (-dir * (Math.random() * 16 + 10)) + 'px');
    p.style.setProperty('--drift-y', ((Math.random() - 0.5) * 10) + 'px');
    wakeCount++;
    document.body.appendChild(p);
    setTimeout(() => { p.remove(); wakeCount--; }, 700);
  }

  function loop(now) {
    const dt = Math.min(Math.max((now - lastFrame) / 1000, 0.001), 0.05);
    lastFrame = now;

    const prevX = currentX;
    const prevY = currentY;
    if (reduced) {
      currentX = mouseX;
      currentY = mouseY;
    } else {
      currentX = damp(currentX, mouseX, 30, dt);
      currentY = damp(currentY, mouseY, 30, dt);
    }

    // Velocidade suavizada (px/s): decide virada e inclinacao sem tremida.
    const instVelX = (currentX - prevX) / dt;
    const instVelY = (currentY - prevY) / dt;
    velX = damp(velX, instVelX, 14, dt);
    velY = damp(velY, instVelY, 14, dt);

    // Histerese: so vira com movimento horizontal claro; parado, mantem o rumo.
    if (velX > 90) targetFacingAngle = 0;
    else if (velX < -90) targetFacingAngle = 180;

    // Virada interpolada (rotateY): o barco gira como quem manobra,
    // em vez de espelhar de uma vez com scaleX.
    facingAngle = reduced
      ? targetFacingAngle
      : damp(facingAngle, targetFacingAngle, 11, dt);

    const targetTilt = reduced ? 0 : Math.max(Math.min(velX * 0.006, 7), -7);
    tilt = damp(tilt, targetTilt, 10, dt);
    scale = damp(scale, targetScale, 14, dt);

    // Proa da escuna no ponto exato do mouse (transform-origin 45px 30px).
    escuna.style.transform =
      'translate3d(' + (currentX - 45) + 'px,' + (currentY - 30) + 'px,0)' +
      ' rotate(' + tilt + 'deg)' +
      ' rotateY(' + facingAngle + 'deg)' +
      ' scale(' + scale + ')';

    // Rastro leve, gerado pelo movimento ja suavizado.
    if (!reduced && now - lastTrail > 42 && wakeCount < 18 &&
        Math.hypot(velX, velY) > 160) {
      createWake(currentX, currentY, facingAngle);
      lastTrail = now;
    }

    const settled =
      Math.abs(mouseX - currentX) < 0.15 &&
      Math.abs(mouseY - currentY) < 0.15 &&
      Math.abs(targetFacingAngle - facingAngle) < 0.4 &&
      Math.abs(targetTilt - tilt) < 0.05 &&
      Math.abs(targetScale - scale) < 0.005 &&
      Math.hypot(velX, velY) < 12;

    if (!settled) {
      raf = requestAnimationFrame(loop);
    } else {
      currentX = mouseX;
      currentY = mouseY;
      facingAngle = targetFacingAngle;
      tilt = targetTilt;
      scale = targetScale;
      raf = null;
    }
  }

  const clickables = 'a, button, [role="button"], input, select, textarea, .capsule-radio-box, .pillar-card, .teaser-item';
  document.addEventListener('mouseover', (e) => {
    if (e.target.closest(clickables)) { escuna.classList.add('is-hovering'); targetScale = 1.18; startLoop(); }
  });
  document.addEventListener('mouseout', (e) => {
    if (e.target.closest(clickables)) { escuna.classList.remove('is-hovering'); targetScale = 1; startLoop(); }
  });
  window.addEventListener('mousedown', () => { targetScale = 0.92; startLoop(); });
  window.addEventListener('mouseup', () => {
    targetScale = escuna.classList.contains('is-hovering') ? 1.18 : 1;
    startLoop();
  });
})();

  if (document.readyState === 'loading') {
    window.addEventListener('DOMContentLoaded', renderGlobalFooter);
  } else {
    renderGlobalFooter();
  }
})();