const currencyWhole = new Intl.NumberFormat('en-BD', {
  style: 'currency',
  currency: 'BDT',
  minimumFractionDigits: 0,
  maximumFractionDigits: 0,
});
const currencyFull = new Intl.NumberFormat('en-BD', { style: 'currency', currency: 'BDT' });
const numberFmt = new Intl.NumberFormat('en-US');
const dateTimeFmt = new Intl.DateTimeFormat('en-GB', { dateStyle: 'medium', timeStyle: 'short' });
const dateFmt = new Intl.DateTimeFormat('en-GB', { dateStyle: 'medium' });

export const formatCurrency = (v) => (Number.isInteger(v) ? currencyWhole.format(v) : currencyFull.format(v));
export const formatNumber = (v) => numberFmt.format(v);
export const formatDateTime = (iso) => dateTimeFmt.format(new Date(iso));
export const formatDate = (iso) => dateFmt.format(new Date(iso));