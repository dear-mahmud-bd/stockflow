export function initShell() {
  const sidebar = document.getElementById('sidebar');
  const overlay = document.getElementById('overlay');
  const menuBtn = document.getElementById('menuBtn');

  const open = () => {
    sidebar.classList.add('open');
    overlay.classList.add('show');
  };
  const close = () => {
    sidebar.classList.remove('open');
    overlay.classList.remove('show');
  };

  menuBtn.addEventListener('click', open);
  overlay.addEventListener('click', close);
  document.querySelectorAll('.nav__link').forEach((l) => l.addEventListener('click', close));
  document.addEventListener('keydown', (e) => e.key === 'Escape' && close());
}