// src/js/views/ordersView.js
import { stateHtml } from '../utils/dom.js';

export const ordersView = {
  title: 'Orders',
  render(outlet) {
    outlet.innerHTML = stateHtml({ icon: 'bi-receipt', title: 'Orders', text: 'Coming soon' });
  },
};