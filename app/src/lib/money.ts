import { getLocales } from 'expo-localization';
import { formatLocale } from '@/i18n';
import { useSettings } from '@/state/settings';
import type { Money } from '@/state/credits';

// Prices in the person's own money. The phone knows which currency its region uses;
// people can also pick one themselves in the credits screen (handy when travelling).

/** ISO currency code to show prices in, like "USD", "CNY", "SAR" or "NGN". */
export function priceCurrency(): string {
  const picked = useSettings.getState().priceCurrency;
  if (picked) return picked;
  return (getLocales()[0]?.currencyCode ?? 'NGN').toUpperCase();
}

/** "₦1,000", "US$0.63", "¥4.50", "‏0.63 ر.س.‏": written the way the app's language writes money. */
export function formatMoney(m: Money): string {
  const lang = useSettings.getState().language;
  try {
    return new Intl.NumberFormat(formatLocale[lang], { style: 'currency', currency: m.currency, maximumFractionDigits: m.amount >= 100 ? 0 : 2 }).format(m.amount);
  } catch {
    return `${m.currency} ${m.amount.toLocaleString()}`;
  }
}

/** Currencies people can choose from, most-asked first. */
export const currencies = ['NGN', 'USD', 'EUR', 'GBP', 'CNY', 'SAR', 'AED', 'EGP', 'GHS', 'KES', 'ZAR', 'XOF', 'CAD', 'AUD', 'INR', 'JPY', 'BRL', 'TRY'];
