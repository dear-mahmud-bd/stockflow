import { STORAGE_KEYS } from '../config/constants.js';
import { storage } from '../store/storage.js';
import { stateHtml } from '../utils/dom.js';

export const dashboardView = {
  title: 'Dashboard',
  render(outlet) {
    const products = storage.get(STORAGE_KEYS.products, []);
    outlet.innerHTML = stateHtml({
      icon: 'bi-grid-1x2',
      title: 'Dashboard',
      text: `${products.length} products loaded from localStorage`,
    });
  },
};