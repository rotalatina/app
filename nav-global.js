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


    /* CÁPSULA DO TOPO */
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
    }


    .capsule-header {
      pointer-events: auto;
      width: min(1060px, 94%) !important;
      background: rgba(11, 27, 79, 0.88);
      backdrop-filter: blur(20px) saturate(130%);
      -webkit-backdrop-filter: blur(20px) saturate(130%);
      border: 1px solid rgba(226, 232, 240, 0.35);
      border-bottom: 2.5px solid var(--rl-yellow);
      box-shadow: 0 16px 36px rgba(0, 0, 0, 0.55), 0 0 16px rgba(244, 196, 0, 0.12);
      border-radius: 60px;
      padding: 8px 18px !important;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 16px !important;
      margin: 10px auto 0 auto !important;
      transition: all 0.3s ease;
    }


    .capsule-brand {
      display: flex;
      align-items: center;
      gap: 10px;
      text-decoration: none;
      flex-shrink: 0;
    }


    .capsule-logo {
      width: 38px;
      height: 38px;
      border-radius: 50%;
      overflow: hidden;
      border: 2px solid var(--rl-yellow);
      background: #061238;
      box-shadow: 0 0 10px rgba(244, 196, 0, 0.4);
      flex-shrink: 0;
    }


    .capsule-logo img {
      width: 100%;
      height: 100%;
      object-fit: cover;
    }


    .capsule-title {
      color: #FFFFFF;
      font-size: 0.94rem;
      font-weight: 900;
      letter-spacing: 0.5px;
      display: flex;
      align-items: center;
      gap: 6px;
      white-space: nowrap;
    }


    .capsule-sub-badge {
      background: var(--rl-yellow);
      color: var(--rl-blue);
      font-size: 0.60rem;
      font-weight: 900;
      padding: 2px 6px;
      border-radius: 6px;
    }


    /* NAVEGAÇÃO DESKTOP */
    .capsule-nav {
      display: flex;
      align-items: center;
      gap: 20px;
    }


    .nav-item-link {
      color: rgba(255, 255, 255, 0.85);
      text-decoration: none;
      font-size: 0.78rem;
      font-weight: 700;
      letter-spacing: 0.8px;
      text-transform: uppercase;
      transition: color 0.2s ease;
      display: inline-flex;
      align-items: center;
      gap: 4px;
      white-space: nowrap;
    }


    .nav-item-link:hover, .nav-item-link.active {
      color: var(--rl-yellow);
    }


    .nav-dropdown-wrapper {
      position: relative;
      display: inline-flex;
      align-items: center;
      padding: 14px 0;
    }


    .nav-dropdown-card {
      position: absolute;
      top: 100%;
      left: 50%;
      transform: translateX(-50%) translateY(6px);
      background: rgba(6, 18, 50, 0.96);
      backdrop-filter: blur(20px);
      -webkit-backdrop-filter: blur(20px);
      border: 1px solid rgba(255, 255, 255, 0.18);
      border-top: 2px solid var(--rl-yellow);
      border-radius: 16px;
      padding: 10px;
      min-width: 230px;
      box-shadow: 0 18px 40px rgba(0, 0, 0, 0.7);
      opacity: 0;
      visibility: hidden;
      pointer-events: none;
      transition: opacity 0.2s ease, transform 0.2s ease, visibility 0.2s ease;
      display: flex;
      flex-direction: column;
      gap: 4px;
      z-index: 10000;
    }


    .nav-dropdown-card::before {
      content: "";
      position: absolute;
      top: -18px;
      left: 0;
      width: 100%;
      height: 18px;
      background: transparent;
    }


    .nav-dropdown-wrapper:hover .nav-dropdown-card,
    .nav-dropdown-wrapper.is-open .nav-dropdown-card {
      opacity: 1 !important;
      visibility: visible !important;
      pointer-events: auto !important;
      transform: translateX(-50%) translateY(0) !important;
    }


    .dropdown-link {
      text-decoration: none;
      padding: 8px 12px;
      border-radius: 10px;
      display: flex;
      flex-direction: column;
      transition: background 0.2s ease;
    }


    .dropdown-link:hover {
      background: rgba(244, 196, 0, 0.12);
    }


    .dd-title { color: #FFFFFF; font-size: 0.82rem; font-weight: 800; }
    .dd-sub { color: #94A3B8; font-size: 0.68rem; margin-top: 2px; }
    .dropdown-link:hover .dd-title { color: var(--rl-yellow); }
    .dropdown-divider { height: 1px; background: rgba(255, 255, 255, 0.08); margin: 4px 6px; }


    /* PLAYER DE RÁDIO DESKTOP */
    .capsule-radio-box {
      display: inline-flex;
      align-items: center;
      gap: 8px;
      background: rgba(6, 18, 50, 0.78);
      border: 1px solid rgba(244, 196, 0, 0.35);
      padding: 4px 10px;
      border-radius: 40px;
      user-select: none;
      transition: all 0.25s ease;
      flex-shrink: 0;
    }


    .capsule-radio-box:hover, .capsule-radio-box.is-playing {
      border-color: var(--rl-yellow);
      box-shadow: 0 0 12px rgba(244, 196, 0, 0.25);
    }


    .radio-live-status { display: flex; align-items: center; gap: 5px; }
    .live-blink-dot {
      width: 7px;
      height: 7px;
      background: #EF4444;
      border-radius: 50%;
      box-shadow: 0 0 8px #EF4444;
      animation: pulseLive 1.4s infinite ease-in-out;
    }


    @keyframes pulseLive {
      0%, 100% { opacity: 1; transform: scale(1); }
      50% { opacity: 0.35; transform: scale(0.85); }
    }


    .radio-info-text { display: flex; flex-direction: column; line-height: 1.15; cursor: pointer; }
    .radio-station-title {
      color: #FFFFFF;
      font-size: 0.78rem;
      font-weight: 800;
      white-space: nowrap;
      max-width: 140px;
      overflow: hidden;
      text-overflow: ellipsis;
      display: flex;
      align-items: center;
      gap: 4px;
    }
    .radio-hint-sub { color: var(--rl-yellow); font-size: 0.62rem; font-weight: 700; letter-spacing: 0.3px; }


    .equalizer-bars { display: flex; align-items: flex-end; gap: 2px; height: 12px; padding: 0 2px; }
    .equalizer-bars .bar { width: 3px; height: 3px; background: var(--rl-yellow); border-radius: 2px; }
    .is-playing .bar-1 { animation: soundBars 0.7s infinite ease-in-out 0.1s; }
    .is-playing .bar-2 { animation: soundBars 0.7s infinite ease-in-out 0.3s; }
    .is-playing .bar-3 { animation: soundBars 0.7s infinite ease-in-out 0.2s; }
    .is-playing .bar-4 { animation: soundBars 0.7s infinite ease-in-out 0.4s; }


    @keyframes soundBars { 0%, 100% { height: 3px; } 50% { height: 12px; } }


    .radio-toggle-btn {
      width: 28px;
      height: 28px;
      border-radius: 50%;
      background: var(--rl-yellow);
      border: none;
      color: var(--rl-blue);
      font-size: 0.72rem;
      font-weight: 900;
      display: flex;
      align-items: center;
      justify-content: center;
      cursor: pointer;
      transition: transform 0.2s ease;
    }
    .radio-toggle-btn:hover { transform: scale(1.08); }


    .radio-tuner-btn {
      display: inline-flex;
      align-items: center;
      gap: 4px;
      background: rgba(244, 196, 0, 0.12);
      border: 1px solid rgba(244, 196, 0, 0.45);
      color: var(--rl-yellow);
      border-radius: 20px;
      padding: 4px 9px;
      cursor: pointer;
    }
    .tuner-btn-text { font-size: 0.68rem; font-weight: 900; letter-spacing: 0.4px; }


    .drawer-toggle-btn {
      display: none;
      width: 36px;
      height: 36px;
      border-radius: 50%;
      background: rgba(255, 255, 255, 0.08);
      border: 1.5px solid rgba(244, 196, 0, 0.4);
      color: var(--rl-yellow);
      align-items: center;
      justify-content: center;
      cursor: pointer;
    }


    /* MINI PLAYER RODAPÉ (MOBILE) */
    .mobile-bottom-player {
      display: none;
      position: fixed;
      bottom: 12px;
      left: 50%;
      transform: translateX(-50%);
      width: calc(100% - 24px);
      max-width: 440px;
      background: rgba(255, 255, 255, 0.12) !important;
      backdrop-filter: blur(25px) saturate(180%) !important;
      -webkit-backdrop-filter: blur(25px) saturate(180%) !important;
      border: 1px solid rgba(255, 255, 255, 0.28) !important;
      border-bottom: 1px solid rgba(244, 196, 0, 0.5) !important;
      border-radius: 50px;
      box-shadow: 0 12px 30px rgba(0, 0, 0, 0.45) !important;
      padding: 7px 14px;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
      z-index: 9998;
      box-sizing: border-box;
    }
    .mobile-player-left { display: flex; align-items: center; gap: 10px; flex: 1; min-width: 0; cursor: pointer; }
    .mobile-station-info { display: flex; flex-direction: column; min-width: 0; }
    .mobile-station-title { color: #FFFFFF; font-size: 0.82rem; font-weight: 800; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; display: flex; align-items: center; gap: 5px; }
    .mobile-station-sub { color: var(--rl-yellow); font-size: 0.64rem; font-weight: 700; }
    .mobile-player-right { display: flex; align-items: center; gap: 8px; flex-shrink: 0; }
    .mobile-play-btn { width: 38px; height: 38px; border-radius: 50%; background: var(--rl-yellow); border: none; color: var(--rl-blue); font-size: 0.88rem; font-weight: 900; display: flex; align-items: center; justify-content: center; cursor: pointer; }
    .mobile-ritmos-btn { background: rgba(244, 196, 0, 0.15); border: 1px solid rgba(244, 196, 0, 0.5); color: var(--rl-yellow); font-size: 0.68rem; font-weight: 900; padding: 6px 10px; border-radius: 20px; cursor: pointer; }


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
      .mobile-bottom-player { display: flex !important; }
      .mobile-bottom-player.is-hidden-checkout { display: none !important; }
      .capsule-header-wrapper { top: 10px !important; padding: 0 12px !important; }
      .capsule-header { width: 100% !important; padding: 8px 16px !important; border-radius: 40px !important; }
      .tuner-modal-backdrop { align-items: flex-end !important; padding: 0 !important; }
      .tuner-modal-card { width: 100% !important; border-radius: 20px 20px 0 0 !important; border-left: 0 !important; border-right: 0 !important; border-bottom: 0 !important; }
      .footer-main-grid { grid-template-columns: 1fr !important; gap: 28px !important; }
      .site-global-footer { padding: 45px 0 85px 0 !important; }
      /* Home no fluxo (08/12/2026): com o dock escondido no mobile, o
         rodapé da escolha de pacote não reserva os 85px do dock — volta
         ao padding inferior base (30px). Só na home: nas demais páginas
         do fluxo a barra fixa de resumo ocupa o rodapé. */
      body[data-page="home"] .site-global-footer { padding: 45px 0 30px 0 !important; }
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
                <span class="dd-title">🌴 Próxima Edição</span>
                <small class="dd-sub">Lista VIP e detalhes</small>
              </a>
              <div class="dropdown-divider"></div>
              <a href="galeria-bc.html" class="dropdown-link">
                <span class="dd-title">📸 Galeria de Edições</span>
                <small class="dd-sub">Fotos dos nossos eventos</small>
              </a>
              <div class="dropdown-divider"></div>
              <a href="bc.html#depoimentos" class="dropdown-link">
                <span class="dd-title">💬 Depoimentos</span>
                <small class="dd-sub">Experiências de quem já viveu</small>
              </a>
              <div class="dropdown-divider"></div>
              <a href="${VENDAS_APP_HREF}" class="dropdown-link">
                <span class="dd-title">🎟️ Escolher meu pacote</span>
                <small class="dd-sub">Garanta seu acesso à edição 2027</small>
              </a>
              <div class="dropdown-divider"></div>
              <a href="${MINHA_CONTA_HREF}" class="dropdown-link">
                <span class="dd-title">👤 Minha Conta</span>
                <small class="dd-sub">Pedidos, hospedagem, vouchers e perfil</small>
              </a>
              <div class="dropdown-divider"></div>
              <a href="termos.html" class="dropdown-link">
                <span class="dd-title">📄 Termos</span>
                <small class="dd-sub">Regras e condições de participação</small>
              </a>
            </div>
          </div>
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
            <span class="tuner-btn-text">RITMOS</span>
          </button>
        </div>


        <button type="button" class="drawer-toggle-btn" onclick="window.toggleDrawer(true)" aria-label="Abrir Menu">
          <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
            <line x1="3" y1="12" x2="21" y2="12"></line>
            <line x1="3" y1="6" x2="21" y2="6"></line>
            <line x1="3" y1="18" x2="21" y2="18"></line>
          </svg>
        </button>
      </div>
    </header>


    <div class="mobile-bottom-player" id="mobileRadioDock">
      <div class="mobile-player-left" onclick="window.toggleTunerModal(true)">
        <div class="radio-live-status"><span class="live-blink-dot"></span></div>
        <div class="mobile-station-info">
          <span class="mobile-station-title" id="radioCurrentTitleMobile">${initialStation.name}</span>
          <small class="mobile-station-sub">Ao Vivo • Toque para trocar ▾</small>
        </div>
      </div>
      <div class="mobile-player-right">
        <button type="button" class="mobile-ritmos-btn" onclick="window.toggleTunerModal(true)">RITMOS</button>
        <button type="button" class="mobile-play-btn" id="btnRadioMobile" onclick="window.toggleRadioHeader()" aria-label="Tocar rádio">
          <span id="radioIconMobile">▶</span>
        </button>
      </div>
    </div>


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
  const boxMobile = document.getElementById('mobileRadioDock');

  function isCheckoutFlowPage() {
    try {
      const page = document.body && document.body.getAttribute('data-page');
      if (page === 'hospedagem' || page === 'adicionais' || page === 'resumo' || page === 'pousada' || page === 'home') return true;
      const path = (window.location && window.location.pathname) || '';
      return /\/(hospedagem|adicionais|resumo|pousada|home)(\.html)?$/i.test(path);
    } catch (e) {
      return false;
    }
  }

  function syncMobileRadioDockVisibility() {
    if (!boxMobile) return;
    boxMobile.classList.toggle('is-hidden-checkout', isCheckoutFlowPage());
  }
  window.syncMobileRadioDockVisibility = syncMobileRadioDockVisibility;

  syncMobileRadioDockVisibility();
  window.addEventListener('popstate', syncMobileRadioDockVisibility);
  window.addEventListener('hashchange', syncMobileRadioDockVisibility);
  if (typeof MutationObserver !== 'undefined' && document.body) {
    new MutationObserver(syncMobileRadioDockVisibility).observe(document.body, {
      attributes: true,
      attributeFilter: ['data-page']
    });
  }
  const titleDesktop = document.getElementById('radioCurrentTitleDesktop');
  const titleMobile = document.getElementById('radioCurrentTitleMobile');
  const iconDesktop = document.getElementById('radioIconDesktop');
  const iconMobile = document.getElementById('radioIconMobile');
  const stationsContainer = document.getElementById('stationsContainer');


  function updatePlayerUI(isPlaying) {
    const symbol = isPlaying ? '⏸' : '▶';
    if (iconDesktop) iconDesktop.innerText = symbol;
    if (iconMobile) iconMobile.innerText = symbol;
    if (isPlaying) {
      if (boxDesktop) boxDesktop.classList.add('is-playing');
      if (boxMobile) boxMobile.classList.add('is-playing');
    } else {
      if (boxDesktop) boxDesktop.classList.remove('is-playing');
      if (boxMobile) boxMobile.classList.remove('is-playing');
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
    if (titleMobile) titleMobile.innerHTML = st.name;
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

  if (document.readyState === 'loading') {
    window.addEventListener('DOMContentLoaded', renderGlobalFooter);
  } else {
    renderGlobalFooter();
  }
})();