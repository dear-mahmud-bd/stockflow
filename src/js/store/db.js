import { STORAGE_KEYS } from '../config/constants.js';
import { BusinessError } from '../utils/errors.js';
import { storage } from './storage.js';

function collection(key) {
  return {
    all: () => storage.get(key, []),
    save(items) {
      if (!storage.set(key, items)) {
        throw new BusinessError('Could not save data. Browser storage may be full or disabled.');
      }
    },
  };
}

export const db = Object.freeze({
  products: collection(STORAGE_KEYS.products),
  orders: collection(STORAGE_KEYS.orders),
  stockLog: collection(STORAGE_KEYS.stockLog),
  activity: collection(STORAGE_KEYS.activity),
});