const ICONS = {
  success: 'bi-check-circle-fill',
  error: 'bi-x-circle-fill',
  warning: 'bi-exclamation-triangle-fill',
  info: 'bi-info-circle-fill',
};
const MAX_VISIBLE = 4;

let container = null;

function getContainer() {
  if (!container) {
    container = document.createElement('div');
    container.className = 'toast-container';
    document.body.appendChild(container);
  }
  return container;
}

function show(type, message, duration) {
  const root = getContainer();
  while (root.children.length >= MAX_VISIBLE) root.firstElementChild.remove();

  const el = document.createElement('div');
  el.className = `toast toast--${type}`;
  el.setAttribute('role', type === 'error' ? 'alert' : 'status');

  const icon = document.createElement('i');
  icon.className = `toast__icon bi ${ICONS[type]}`;

  const text = document.createElement('span');
  text.className = 'toast__text';
  text.textContent = message;

  const closeBtn = document.createElement('button');
  closeBtn.type = 'button';
  closeBtn.className = 'toast__close';
  closeBtn.setAttribute('aria-label', 'Dismiss notification');
  closeBtn.innerHTML = '<i class="bi bi-x-lg"></i>';

  el.append(icon, text, closeBtn);
  root.appendChild(el);

  let timer = null;
  let dismissed = false;
  const dismiss = () => {
    if (dismissed) return;
    dismissed = true;
    clearTimeout(timer);
    el.classList.add('toast--leaving');
    setTimeout(() => el.remove(), 200);
  };

  closeBtn.addEventListener('click', dismiss);
  if (duration > 0) timer = setTimeout(dismiss, duration);
  return dismiss;
}

export const toast = {
  success: (message, duration = 3500) => show('success', message, duration),
  error: (message, duration = 5000) => show('error', message, duration),
  warning: (message, duration = 4500) => show('warning', message, duration),
  info: (message, duration = 3500) => show('info', message, duration),
};