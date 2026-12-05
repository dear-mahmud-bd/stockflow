const FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';
const SIZES = ['sm', 'md', 'lg'];

const stack = [];
let counter = 0;

function appendContent(target, content) {
  if (content instanceof Node) target.appendChild(content);
  else if (typeof content === 'string') target.innerHTML = content; // caller escapeHtml() korbe
}

function onKeydown(e) {
  const top = stack[stack.length - 1];
  if (!top) return;

  if (e.key === 'Escape') {
    e.preventDefault();
    top.close();
    return;
  }

  if (e.key === 'Tab') {
    const items = [...top.dialog.querySelectorAll(FOCUSABLE)];
    if (items.length === 0) {
      e.preventDefault();
      top.dialog.focus();
      return;
    }
    const first = items[0];
    const last = items[items.length - 1];
    const active = document.activeElement;

    if (e.shiftKey && (active === first || active === top.dialog)) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && active === last) {
      e.preventDefault();
      first.focus();
    }
  }
}

/**
 * @param {object} options
 * @param {string} options.title             plain text (safe, textContent diye boshano hoy)
 * @param {string|Node} options.content      string hole HTML, caller-ke escapeHtml() korte hobe
 * @param {string|Node|null} options.footer
 * @param {'sm'|'md'|'lg'} options.size
 * @param {boolean} options.closeOnBackdrop
 * @param {Function|null} options.onClose
 * @returns {{ el: HTMLElement, body: HTMLElement, close: Function }}
 */
export function openModal({
  title = '',
  content = '',
  footer = null,
  size = 'md',
  closeOnBackdrop = true,
  onClose = null,
} = {}) {
  const safeSize = SIZES.includes(size) ? size : 'md';
  const titleId = `modal-title-${++counter}`;
  const previouslyFocused = document.activeElement;

  const backdrop = document.createElement('div');
  backdrop.className = 'modal-backdrop';
  backdrop.innerHTML = `
    <div class="modal modal--${safeSize}" role="dialog" aria-modal="true" aria-labelledby="${titleId}" tabindex="-1">
      <div class="modal__header">
        <h2 class="modal__title" id="${titleId}"></h2>
        <button type="button" class="icon-btn modal__close" aria-label="Close dialog">
          <i class="bi bi-x-lg"></i>
        </button>
      </div>
      <div class="modal__body"></div>
      <div class="modal__footer"></div>
    </div>`;

  const dialog = backdrop.querySelector('.modal');
  const body = backdrop.querySelector('.modal__body');
  const footerEl = backdrop.querySelector('.modal__footer');

  backdrop.querySelector('.modal__title').textContent = title;
  appendContent(body, content);
  if (footer) appendContent(footerEl, footer);
  else footerEl.remove();

  let closed = false;
  function close() {
    if (closed) return;
    closed = true;

    const idx = stack.findIndex((m) => m.backdrop === backdrop);
    if (idx > -1) stack.splice(idx, 1);
    backdrop.remove();

    if (stack.length === 0) {
      document.removeEventListener('keydown', onKeydown);
      document.body.classList.remove('no-scroll');
    }
    if (previouslyFocused && document.contains(previouslyFocused)) previouslyFocused.focus();
    if (typeof onClose === 'function') onClose();
  }

  // mousedown use korchi, jate text select kore backdrop-e chhere dile modal close na hoy
  backdrop.addEventListener('mousedown', (e) => {
    if (closeOnBackdrop && e.target === backdrop) close();
  });
  backdrop.querySelector('.modal__close').addEventListener('click', close);

  if (stack.length === 0) {
    document.addEventListener('keydown', onKeydown);
    document.body.classList.add('no-scroll');
  }
  stack.push({ backdrop, dialog, close });
  document.body.appendChild(backdrop);

  // Focus priority: [data-autofocus] -> body-r prothom field -> footer button -> dialog nijei
  const target =
    dialog.querySelector('[data-autofocus]') ||
    body.querySelector(FOCUSABLE) ||
    footerEl.querySelector(FOCUSABLE) ||
    dialog;
  target.focus();

  return { el: dialog, body, close };
}