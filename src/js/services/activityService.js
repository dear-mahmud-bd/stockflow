import { db } from '../store/db.js';
import { uid } from '../utils/id.js';

const MAX_ENTRIES = 1000; // localStorage quota-r jonno cap

export const activityService = {
  log(type, description) {
    const entry = { id: uid('act'), type, description, at: new Date().toISOString() };
    const entries = db.activity.all();
    entries.push(entry);
    db.activity.save(entries.slice(-MAX_ENTRIES));
    return entry;
  },

  // Newest first
  getAll() {
    return db.activity.all().reverse();
  },

  getRecent(limit = 5) {
    return this.getAll().slice(0, limit);
  },
};