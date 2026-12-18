/* Arrastar para rolar no desktop (Max, 17/12/2026).
   Mãozinha nas áreas horizontais do admin sem trocar o clique simples
   nem o toque do mobile. */
(function () {
  'use strict';

  var SELECTOR = [
    '.subtabs-bar',
    '.partners-subtabs',
    '.lodging-subtabs',
    '.listing-subtabs',
    '.finance-subtabs',
    '.simulator-subtabs',
    '.matrix-container',
    '.partners-table-wrap',
    '.allocations-table-wrap',
    '.sold-table-wrap',
    '.allocation-table-wrap',
    '.listing-table-wrap',
    '.finance-table-wrap',
    '.team-subtabs',
    '.team-cost-table-wrap',
    '.lodging-receipt-table-wrap',
    'div[style*="overflow-x"]'
  ].join(',');

  var finePointer = window.matchMedia && window.matchMedia('(hover: hover) and (pointer: fine)');
  var drag = null;
  var suppressNextClick = false;
  var suppressTimer = null;

  function isFinePointer(event) {
    return event.pointerType === 'mouse' && (!finePointer || finePointer.matches);
  }

  function scrollAreaFrom(target) {
    if (!target || target.nodeType !== 1) return null;
    var area = target.closest(SELECTOR);
    while (area && area.scrollWidth <= area.clientWidth + 1) {
      area = area.parentElement && area.parentElement.closest(SELECTOR);
    }
    if (area) return area;
    /* Rede de segurança: qualquer ancestral que realmente role na
       horizontal, mesmo se uma tabela nova nascer sem a classe da casa. */
    var node = target;
    while (node && node !== document.body) {
      if (node.scrollWidth > node.clientWidth + 1) {
        var overflowX = window.getComputedStyle(node).overflowX;
        if (overflowX === 'auto' || overflowX === 'scroll') return node;
      }
      node = node.parentElement;
    }
    return null;
  }

  function isFormControl(target) {
    return !!(target && target.closest &&
      target.closest('input, textarea, select, option, [contenteditable="true"], [contenteditable=""]'));
  }

  function finishDrag() {
    if (!drag) return;
    drag.area.classList.remove('adm-drag-scroll--dragging');
    document.documentElement.classList.remove('adm-drag-scroll--active');
    drag = null;
  }

  document.addEventListener('pointerdown', function (event) {
    if (!isFinePointer(event) || event.button !== 0 || event.isPrimary === false) return;
    if (isFormControl(event.target)) return;

    var area = scrollAreaFrom(event.target);
    if (!area) return;

    drag = {
      area: area,
      pointerId: event.pointerId,
      startX: event.clientX,
      startScrollLeft: area.scrollLeft,
      moved: false
    };
  }, true);

  document.addEventListener('pointermove', function (event) {
    if (!drag || event.pointerId !== drag.pointerId || !isFinePointer(event)) return;

    var dx = event.clientX - drag.startX;
    if (!drag.moved && Math.abs(dx) < 3) return;

    if (!drag.moved) {
      drag.moved = true;
      /* Capturar só depois que virou arrasto: capturar no clique simples
         desviaria o clique do botão para a área da tabela. */
      if (drag.area.setPointerCapture) {
        try { drag.area.setPointerCapture(event.pointerId); } catch (e) {}
      }
      drag.area.classList.add('adm-drag-scroll--dragging');
      document.documentElement.classList.add('adm-drag-scroll--active');
      if (window.getSelection) window.getSelection().removeAllRanges();
    }

    drag.area.scrollLeft = drag.startScrollLeft - dx;
    event.preventDefault();
  }, true);

  function endPointer(event) {
    if (!drag || event.pointerId !== drag.pointerId) return;
    if (drag.moved) {
      suppressNextClick = true;
      window.clearTimeout(suppressTimer);
      suppressTimer = window.setTimeout(function () { suppressNextClick = false; }, 350);
      event.preventDefault();
    }
    finishDrag();
  }

  /* Arrastar a tabela nunca vira arrastar texto, imagem ou botão. */
  document.addEventListener('dragstart', function (event) {
    if (drag && drag.moved) event.preventDefault();
  }, true);

  document.addEventListener('pointerup', endPointer, true);
  document.addEventListener('pointercancel', endPointer, true);
  window.addEventListener('blur', finishDrag);

  /* Só o clique nascido do arrasto é barrado. Clique parado continua
     abrindo subaba, botão, link e modal normalmente. */
  document.addEventListener('click', function (event) {
    if (!suppressNextClick) return;
    suppressNextClick = false;
    window.clearTimeout(suppressTimer);
    event.preventDefault();
    event.stopPropagation();
    event.stopImmediatePropagation();
  }, true);
})();
