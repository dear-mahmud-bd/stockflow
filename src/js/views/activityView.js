// src/js/views/activityView.js
import { stateHtml } from '../utils/dom.js';

export const activityView = {
  title: 'Activity Log',
  render(outlet) {
    outlet.innerHTML = stateHtml({ icon: 'bi-clock-history', title: 'Activity Log', text: 'Coming soon' });
  },
};