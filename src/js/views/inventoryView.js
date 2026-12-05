// src/js/views/inventoryView.js
import { stateHtml } from '../utils/dom.js';

export const inventoryView = {
  title: 'Inventory',
  render(outlet) {
    outlet.innerHTML = stateHtml({ icon: 'bi-boxes', title: 'Inventory', text: 'Coming soon' });
  },
};