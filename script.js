(function () {
  /** -------------------------
   * Swiper initialization
   * ------------------------- */
  const swiper = new Swiper('.swiper', {
    loop: false,
    slidesPerView: 1,
    spaceBetween: 16,
    pagination: { el: '.swiper-pagination', clickable: true },
    navigation: { nextEl: '.swiper-button-next', prevEl: '.swiper-button-prev' },
  });

  /** -------------------------
   * State and Utilities
   * ------------------------- */
  let selectedTextEl = null;
  const fontFamilySelect = document.getElementById('fontFamily');
  const fontSizeInput = document.getElementById('fontSize');
  const fontColorInput = document.getElementById('fontColor');
  const addTextBtn = document.getElementById('addTextBtn');
  const deleteTextBtn = document.getElementById('deleteTextBtn');

  function getActiveCanvas() {
    return document.querySelector('.swiper-slide-active .slide-canvas');
  }

  function selectText(el) {
    if (selectedTextEl) selectedTextEl.classList.remove('selected');
    selectedTextEl = el;
    if (el) {
      el.classList.add('selected');
      syncControlsFromSelection();
    }
  }

  function clearSelection() {
    if (selectedTextEl) selectedTextEl.classList.remove('selected');
    selectedTextEl = null;
  }

  function rgbaToHex(color) {
    const match = color.replace(/\s+/g, '').match(/^rgba?\((\d+),(\d+),(\d+).*\)$/);
    return match
      ? `#${(+match[1]).toString(16).padStart(2, '0')}${(+match[2]).toString(16).padStart(2, '0')}${(+match[3]).toString(16).padStart(2, '0')}`
      : null;
  }

  /** -------------------------
   * Controls sync
   * ------------------------- */
  function syncControlsFromSelection() {
    if (!selectedTextEl) return;
    const styles = getComputedStyle(selectedTextEl);
    fontFamilySelect.value = styles.fontFamily;
    fontSizeInput.value = parseInt(styles.fontSize, 10) || 24;
    fontColorInput.value = rgbaToHex(styles.color) || '#000000';
  }

  fontFamilySelect.addEventListener('change', () => {
    if (selectedTextEl) selectedTextEl.style.fontFamily = fontFamilySelect.value;
  });

  fontSizeInput.addEventListener('input', () => {
    if (!selectedTextEl) return;
    const size = Math.max(8, Math.min(200, +fontSizeInput.value || 24));
    selectedTextEl.style.fontSize = `${size}px`;
    constrainWithinCanvas(selectedTextEl);
  });

  fontColorInput.addEventListener('input', () => {
    if (selectedTextEl) selectedTextEl.style.color = fontColorInput.value;
  });

  /** -------------------------
   * Text Item Handling
   * ------------------------- */
  function wireTextItem(el) {
    el.addEventListener('mousedown', onDragStart);
    el.addEventListener('touchstart', onDragStart, { passive: false });

    el.addEventListener('click', (e) => {
      e.stopPropagation();
      selectText(el);
    });

    el.addEventListener('dblclick', (e) => {
      e.stopPropagation();
      selectText(el);
      enterEditMode(el);
    });

    el.addEventListener('blur', () => exitEditMode(el));
  }

  // Apply to existing text items
  document.querySelectorAll('.text-item').forEach(wireTextItem);

  /** -------------------------
   * Add / Delete Text
   * ------------------------- */
  addTextBtn.addEventListener('click', () => {
    const canvas = getActiveCanvas();
    if (!canvas) return;

    const newEl = document.createElement('div');
    newEl.className = 'text-item';
    newEl.contentEditable = 'true';
    newEl.textContent = 'New Text';
    newEl.style.cssText = 'left:50%; top:50%; transform:translate(-50%,-50%);';

    canvas.appendChild(newEl);
    wireTextItem(newEl);
    selectText(newEl);
  });

  function deleteSelectedText() {
    if (!selectedTextEl) return;
    const parent = selectedTextEl.parentElement;
    selectedTextEl.remove();
    selectedTextEl = null;

    const next = parent.querySelector('.text-item');
    if (next) selectText(next);
  }

  deleteTextBtn.addEventListener('click', deleteSelectedText);

  // Delete with keyboard
  document.addEventListener('keydown', (e) => {
    if (!selectedTextEl || selectedTextEl.dataset.editing === 'true') return;
    if (e.key === 'Delete' || e.key === 'Backspace') {
      e.preventDefault();
      deleteSelectedText();
    }
  });

  /** -------------------------
   * Dragging Logic
   * ------------------------- */
  let dragState = null;

  function onDragStart(e) {
    const target = e.currentTarget;
    if (target.dataset.editing === 'true') return;

    if (e.type === 'mousedown') e.preventDefault();
     // Prevent Swiper from hijacking touch/mouse drags originating on text
     if (e.stopPropagation) e.stopPropagation();
     if (typeof swiper !== 'undefined') swiper.allowTouchMove = false;
    selectText(target);

    const point = e.touches ? e.touches[0] : e;
    const canvasRect = target.closest('.slide-canvas').getBoundingClientRect();
    const textRect = target.getBoundingClientRect();

    dragState = {
      target,
      startX: point.clientX,
      startY: point.clientY,
      origLeft: textRect.left - canvasRect.left,
      origTop: textRect.top - canvasRect.top,
      width: textRect.width,
      height: textRect.height,
      canvasRect,
    };

    window.addEventListener('mousemove', onDragMove);
    window.addEventListener('mouseup', onDragEnd);
    window.addEventListener('touchmove', onDragMove, { passive: false });
    window.addEventListener('touchend', onDragEnd);
  }

  function onDragMove(e) {
    if (!dragState) return;
    if (e.cancelable) e.preventDefault();
     if (e.stopPropagation) e.stopPropagation();

    const point = e.touches ? e.touches[0] : e;
    let left = dragState.origLeft + (point.clientX - dragState.startX);
    let top = dragState.origTop + (point.clientY - dragState.startY);

    left = Math.max(0, Math.min(left, dragState.canvasRect.width - dragState.width));
    top = Math.max(0, Math.min(top, dragState.canvasRect.height - dragState.height));

    dragState.target.style.left = `${(left / dragState.canvasRect.width) * 100}%`;
    dragState.target.style.top = `${(top / dragState.canvasRect.height) * 100}%`;
    dragState.target.style.transform = 'translate(0,0)';
  }

  function onDragEnd() {
    if (!dragState) return;
    constrainWithinCanvas(dragState.target);
    dragState = null;

    window.removeEventListener('mousemove', onDragMove);
    window.removeEventListener('mouseup', onDragEnd);
    window.removeEventListener('touchmove', onDragMove);
    window.removeEventListener('touchend', onDragEnd);

      // Re-enable Swiper slide interactions
      if (typeof swiper !== 'undefined') swiper.allowTouchMove = true;
  }

  /** -------------------------
   * Edit Mode + Bounds
   * ------------------------- */
  function enterEditMode(el) {
    el.dataset.editing = 'true';
    el.focus();

    const range = document.createRange();
    range.selectNodeContents(el);
    range.collapse(false);

    const sel = window.getSelection();
    sel.removeAllRanges();
    sel.addRange(range);
  }

  function exitEditMode(el) {
    if (el.dataset.editing === 'true') el.removeAttribute('data-editing');
  }

  function constrainWithinCanvas(el) {
    const canvas = el.closest('.slide-canvas');
    if (!canvas) return;

    const canvasRect = canvas.getBoundingClientRect();
    const textRect = el.getBoundingClientRect();

    let left = Math.max(0, Math.min(textRect.left - canvasRect.left, canvasRect.width - textRect.width));
    let top = Math.max(0, Math.min(textRect.top - canvasRect.top, canvasRect.height - textRect.height));

    el.style.left = `${(left / canvasRect.width) * 100}%`;
    el.style.top = `${(top / canvasRect.height) * 100}%`;
    el.style.transform = 'translate(0,0)';
  }

  /** -------------------------
   * Global Events
   * ------------------------- */
  document.addEventListener('click', (e) => {
    if (e.target.closest('.controls')) return;
    const canvas = getActiveCanvas();
    if (canvas && !canvas.contains(e.target.closest('.text-item'))) {
      clearSelection();
    }
  });

  swiper.on('slideChange', clearSelection);
})();
