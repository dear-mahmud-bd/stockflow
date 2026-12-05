import { stateHtml } from '../utils/dom.js';

export const productsView = {
  title: 'Products',
  render(outlet) {
    outlet.innerHTML = stateHtml({ icon: 'bi-box', title: 'Products', text: 'Coming soon' });
  },
};