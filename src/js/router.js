import { stateHtml } from './utils/dom.js';

export function startRouter({ routes, outlet, titleEl, fallback = '#/dashboard' }) {
  const navLinks = document.querySelectorAll('.nav__link');

  function resolve() {
    const hash = location.hash || fallback;
    const route = routes[hash];

    // Unknown URL hole dashboard-e pathai
    if (!route) {
      location.replace(fallback);
      return;
    }

    titleEl.textContent = route.title;
    document.title = `${route.title} · StockFlow`;
    navLinks.forEach((link) => {
      link.classList.toggle('active', link.getAttribute('href') === hash);
    });

    outlet.innerHTML = '';
    try {
      route.render(outlet);
    } catch (err) {
      console.error(`[router] failed to render ${hash}`, err);
      outlet.innerHTML = stateHtml({
        icon: 'bi-exclamation-triangle',
        title: 'Something went wrong',
        text: 'This page failed to load. Please refresh and try again.',
      });
    }
    window.scrollTo(0, 0);
  }

  window.addEventListener('hashchange', resolve);
  resolve();
}