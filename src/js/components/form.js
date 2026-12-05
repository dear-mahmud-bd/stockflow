import { BusinessError } from '../utils/errors.js';
import { toast } from './toast.js';

export function clearErrors(form) {
  form.querySelectorAll('.field--invalid').forEach((el) => el.classList.remove('field--invalid'));
  form.querySelectorAll('.field__error').forEach((el) => (el.textContent = ''));
  form.querySelectorAll('[aria-invalid]').forEach((el) => el.removeAttribute('aria-invalid'));
}

export function showErrors(form, errors) {
  let firstInput = null;
  Object.entries(errors).forEach(([name, message]) => {
    const field = form.querySelector(`[data-field="${name}"]`);
    if (!field) return;
    field.classList.add('field--invalid');
    field.querySelector('.field__error').textContent = message;
    const input = field.querySelector('input, select');
    input?.setAttribute('aria-invalid', 'true');
    firstInput ??= input;
  });
  firstInput?.focus();
}

export function reportError(err) {
  if (err instanceof BusinessError) {
    toast.error(err.message);
  } else {
    console.error(err);
    toast.error('Something went wrong. Please try again.');
  }
}