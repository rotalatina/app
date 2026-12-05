/* ============================================================
   CHECKOUT & FLOW AUDIO — Trilha Sonora Temática (OS 84659 / OS 84661 Etapa 3B)
   ------------------------------------------------------------
   - Arquivo: ../img-videos/tema-piratas-do-caribe.mp3 (somente leitura)
   - Autoplay estritamente proibido na carga inicial e no Reload (F5)
   - Continuidade de 0ms via instância persistente no DOM durante Soft Navigation
   - Exclusividade absoluta com a rádio do nav-global e vídeos do YouTube
   ============================================================ */
(function (global) {
  'use strict';

  var STORAGE_PLAYING = 'bc_checkout_audio_playing';
  var STORAGE_TIME = 'bc_checkout_audio_time';
  var AUDIO_SRC = '../img-videos/tema-piratas-do-caribe.mp3';

  var audioEl = null;
  var lastSavedAt = 0;
  var listenersBound = false;
  var pauseEventsCount = 0;
  var exclusivityLogs = [];

  // 1. Bloqueio estrito de autoplay em Reload (F5) ou entrada fria
  try {
    var navEntries = (global.performance && typeof global.performance.getEntriesByType === 'function')
      ? global.performance.getEntriesByType('navigation')
      : [];
    var navType = (navEntries && navEntries[0] && navEntries[0].type)
      || (global.performance && global.performance.navigation && global.performance.navigation.type === 1 ? 'reload' : 'navigate');
    if (navType === 'reload') {
      sessionStorage.setItem(STORAGE_PLAYING, '0');
    }
  } catch (e) {}

  function ensureAudio() {
    if (audioEl && document.body && document.body.contains(audioEl)) return audioEl;
    var existing = document.getElementById('bc-checkout-theme-audio');
    if (existing) {
      audioEl = existing;
    } else {
      audioEl = document.createElement('audio');
      audioEl.id = 'bc-checkout-theme-audio';
      audioEl.src = AUDIO_SRC;
      audioEl.loop = true;
      audioEl.preload = 'metadata';
      audioEl.volume = 0.55;
      audioEl.dataset.instanceId = 'AUD-' + Date.now();
      if (document.body) {
        document.body.appendChild(audioEl);
      }
    }

    if (!audioEl.__bcBound) {
      audioEl.__bcBound = true;
      if (!audioEl.dataset.instanceId) {
        audioEl.dataset.instanceId = 'AUD-' + Date.now();
      }
      if (!audioEl.getAttribute('src')) {
        audioEl.src = AUDIO_SRC;
      }
      audioEl.loop = true;
      audioEl.volume = 0.55;

      var savedTime = parseFloat(sessionStorage.getItem(STORAGE_TIME) || '0');
      if (!isNaN(savedTime) && savedTime > 0 && audioEl.currentTime === 0) {
        audioEl.addEventListener('loadedmetadata', function onMeta() {
          audioEl.removeEventListener('loadedmetadata', onMeta);
          if (isFinite(audioEl.duration) && savedTime < audioEl.duration) {
            try {
              audioEl.currentTime = savedTime;
            } catch (e) {}
          }
        });
      }

      audioEl.addEventListener('timeupdate', function () {
        var now = Date.now();
        if (now - lastSavedAt > 300) {
          lastSavedAt = now;
          saveTime();
        }
      });

      audioEl.addEventListener('play', function () {
        pauseOtherAudioSources('theme-play');
        sessionStorage.setItem(STORAGE_PLAYING, '1');
        updateUI(true);
      });

      audioEl.addEventListener('pause', function () {
        pauseEventsCount++;
        saveTime();
        updateUI(false);
      });
    }

    return audioEl;
  }

  function saveTime() {
    if (!audioEl) return;
    try {
      sessionStorage.setItem(STORAGE_TIME, String(audioEl.currentTime || 0));
    } catch (e) {}
  }

  function pauseOtherAudioSources(reason) {
    if (typeof global.pauseRadioGlobal === 'function') {
      try {
        global.pauseRadioGlobal();
      } catch (e) {}
    }
    var radioAudio = document.getElementById('audioStreamBachata');
    if (radioAudio && !radioAudio.paused) {
      try {
        radioAudio.pause();
        exclusivityLogs.push('radio-paused-by-' + (reason || 'theme'));
      } catch (e) {}
    }
    var medias = document.querySelectorAll('audio, video');
    Array.prototype.forEach.call(medias, function (m) {
      if (m !== audioEl && !m.paused && !m.muted && m.volume > 0) {
        try {
          m.pause();
          exclusivityLogs.push((m.id || m.tagName) + '-paused-by-' + (reason || 'theme'));
        } catch (e) {}
      }
    });
    var ytIframes = document.querySelectorAll('iframe[src*="youtube.com"], iframe[src*="youtube-nocookie.com"], iframe[src*="youtu.be"]');
    Array.prototype.forEach.call(ytIframes, function (ifr) {
      try {
        if (ifr.contentWindow) {
          ifr.contentWindow.postMessage(JSON.stringify({ event: 'command', func: 'pauseVideo', args: '' }), '*');
          exclusivityLogs.push('youtube-paused-by-' + (reason || 'theme'));
        }
      } catch (e) {}
    });
  }

  function pauseCheckout(keepStatePaused) {
    if (audioEl && !audioEl.paused) {
      audioEl.pause();
    }
    if (keepStatePaused !== false) {
      sessionStorage.setItem(STORAGE_PLAYING, '0');
    }
    saveTime();
    updateUI(false);
  }

  function isHomePage() {
    try {
      var page = document.body && document.body.getAttribute('data-page');
      if (page === 'hospedagem' || page === 'adicionais' || page === 'resumo' || page === 'minha-conta') {
        return false;
      }
      var path = (global.location && global.location.pathname) || '';
      if (/\/(hospedagem|adicionais|resumo|minha-conta)(\.html)?$/i.test(path)) {
        return false;
      }
    } catch (e) {}
    return true;
  }

  function playCheckout() {
    if (!isHomePage()) {
      pauseCheckout(true);
      return Promise.resolve(false);
    }
    var audio = ensureAudio();
    pauseOtherAudioSources('theme-start');
    var p = audio.play();
    if (p && typeof p.then === 'function') {
      return p.then(function () {
        sessionStorage.setItem(STORAGE_PLAYING, '1');
        updateUI(true);
        return true;
      }).catch(function () {
        sessionStorage.setItem(STORAGE_PLAYING, '0');
        updateUI(false);
        return false;
      });
    }
    sessionStorage.setItem(STORAGE_PLAYING, '1');
    updateUI(true);
    return Promise.resolve(true);
  }

  function toggleCheckout() {
    if (!isHomePage()) {
      pauseCheckout(true);
      return Promise.resolve(false);
    }
    var audio = ensureAudio();
    if (audio.paused) {
      return playCheckout();
    }
    pauseCheckout(true);
    return Promise.resolve(false);
  }

  function buildButtonInnerHtml(isPlaying) {
    var iconSvg = isPlaying
      ? '<svg viewBox="0 0 24 24" width="14" height="14" fill="currentColor" aria-hidden="true"><rect x="6" y="5" width="4" height="14" rx="1"/><rect x="14" y="5" width="4" height="14" rx="1"/></svg>'
      : '<svg viewBox="0 0 24 24" width="14" height="14" fill="currentColor" aria-hidden="true"><path d="M8 5.14v14l11-7-11-7z"/></svg>';
    var labelText = isPlaying ? 'Trilha Tocando' : 'Trilha Sonora';
    return '<span class="flow-audio-icon">' + iconSvg + '</span>' +
      '<span class="flow-audio-eq" aria-hidden="true"><span></span><span></span><span></span></span>' +
      '<span class="flow-audio-status">' + labelText + '</span>';
  }

  function updateUI(isPlaying) {
    var buttons = document.querySelectorAll('#btn-checkout-audio-toggle, [data-bc-audio-toggle]');
    Array.prototype.forEach.call(buttons, function (btn) {
      var label = btn.querySelector('.flow-audio-status');
      var icon = btn.querySelector('.flow-audio-icon');
      btn.classList.toggle('is-playing', !!isPlaying);
      btn.setAttribute('aria-pressed', isPlaying ? 'true' : 'false');
      btn.setAttribute('aria-label', isPlaying ? 'Pausar trilha sonora do evento' : 'Tocar trilha sonora do evento');
      if (label) label.textContent = isPlaying ? 'Trilha Tocando' : 'Trilha Sonora';
      if (icon) {
        icon.innerHTML = isPlaying
          ? '<svg viewBox="0 0 24 24" width="14" height="14" fill="currentColor" aria-hidden="true"><rect x="6" y="5" width="4" height="14" rx="1"/><rect x="14" y="5" width="4" height="14" rx="1"/></svg>'
          : '<svg viewBox="0 0 24 24" width="14" height="14" fill="currentColor" aria-hidden="true"><path d="M8 5.14v14l11-7-11-7z"/></svg>';
      }
    });
  }

  function bindGlobalExclusivity() {
    if (listenersBound) return;
    listenersBound = true;

    document.addEventListener('play', function (e) {
      var target = e && e.target;
      if (!target || target === audioEl) return;
      if (target.tagName === 'AUDIO' || (target.tagName === 'VIDEO' && !target.muted && target.volume > 0)) {
        exclusivityLogs.push('theme-paused-by-' + (target.id || target.tagName));
        pauseCheckout(true);
      }
    }, true);

    global.addEventListener('message', function (event) {
      try {
        var data = typeof event.data === 'string' ? JSON.parse(event.data) : event.data;
        if (data && data.event === 'onStateChange' && data.info === 1) {
          exclusivityLogs.push('theme-paused-by-youtube-iframe');
          pauseCheckout(true);
        }
      } catch (err) {}
    });

    global.addEventListener('pagehide', saveTime);
    global.addEventListener('beforeunload', saveTime);
  }

  function mount(slotId) {
    var slot = document.getElementById(slotId || 'flow-audio-slot');
    if (!isHomePage()) {
      pauseCheckout(true);
      if (slot) slot.innerHTML = '';
      return;
    }
    if (!slot) return;

    bindGlobalExclusivity();
    var audio = ensureAudio();
    var currentlyPlaying = !audio.paused;

    slot.innerHTML =
      '<button type="button" id="btn-checkout-audio-toggle" data-bc-audio-toggle class="flow-audio-btn' + (currentlyPlaying ? ' is-playing' : '') + '" aria-pressed="' + (currentlyPlaying ? 'true' : 'false') + '" aria-label="' + (currentlyPlaying ? 'Pausar trilha sonora do evento' : 'Tocar trilha sonora do evento') + '">' +
        buildButtonInnerHtml(currentlyPlaying) +
      '</button>';

    var btn = slot.querySelector('#btn-checkout-audio-toggle');
    if (btn) {
      btn.addEventListener('click', function (e) {
        e.preventDefault();
        toggleCheckout();
      });
    }

    // Se a instância atual já está tocando (Soft Navigation 0ms), apenas sincroniza a UI sem tocar no stream!
    if (currentlyPlaying) {
      updateUI(true);
      return;
    }

    // Caso contrário, não inicia automaticamente em entrada fria ou reload
    updateUI(false);
  }

  global.BC_CHECKOUT_AUDIO = {
    mount: mount,
    play: playCheckout,
    pause: function () { pauseCheckout(true); },
    toggle: toggleCheckout,
    ensureAudio: ensureAudio,
    isPlaying: function () { return !!(audioEl && !audioEl.paused); },
    getPauseEventsCount: function () { return pauseEventsCount; },
    getExclusivityLogs: function () { return exclusivityLogs.slice(); }
  };

  function autoMountIfPresent() {
    bindGlobalExclusivity();
    ensureAudio();
    if (document.getElementById('flow-audio-slot')) {
      mount('flow-audio-slot');
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', autoMountIfPresent);
  } else {
    autoMountIfPresent();
  }
})(window);
