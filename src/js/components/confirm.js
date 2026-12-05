import { openModal } from './modal.js';

function makeButton(label, className) {
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = `btn ${className}`;
  btn.textContent = label;
  return btn;
}

/**
 * @returns {Promise<boolean>} user confirm korle true, na hole false
 */
export function confirmDialog({
  title = 'Are you sure?',
  message = '',
  confirmText = 'Confirm',
  cancelText = 'Cancel',
  variant = 'danger',
} = {}) {
  return new Promise((resolve) => {
    const isDanger = variant !== 'primary';
    const icon = isDanger ? 'bi-exclamation-triangle-fill' : 'bi-question-circle-fill';
    const kind = isDanger ? 'danger' : 'primary';

    const content = document.createElement('div');
    content.className = 'confirm';

    const iconEl = document.createElement('div');
    iconEl.className = `confirm__icon confirm__icon--${kind}`;
    iconEl.innerHTML = `<i class="bi ${icon}"></i>`;

    const text = document.createElement('p');
    text.className = 'confirm__message';
    text.textContent = message;

    content.append(iconEl, text);

    const cancelBtn = makeButton(cancelText, 'btn--secondary');
    const confirmBtn = makeButton(confirmText, isDanger ? 'btn--danger' : 'btn--primary');
    (isDanger ? cancelBtn : confirmBtn).setAttribute('data-autofocus', '');

    const footer = document.createDocumentFragment();
    footer.append(cancelBtn, confirmBtn);

    let confirmed = false;
    const modal = openModal({
      title,
      content,
      footer,
      size: 'sm',
      onClose: () => resolve(confirmed),
    });

    cancelBtn.addEventListener('click', () => modal.close());
    confirmBtn.addEventListener('click', () => {
      confirmed = true;
      modal.close();
    });
  });
}