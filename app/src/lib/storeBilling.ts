import { Platform } from 'react-native';
import { initConnection, fetchProducts, requestPurchase, purchaseUpdatedListener, purchaseErrorListener, finishTransaction, getPendingTransactionsIOS, type Purchase } from 'expo-iap';
import { api } from './api';

// Buying credits through the phone's own store: Google Play on the Play Store build, the App Store
// on iPhone. The server checks each purchase with Google or Apple before adding credits.

const ios = Platform.OS === 'ios';
let connected = false;

async function connect() {
  if (!connected) {
    await initConnection();
    connected = true;
  }
}

/** The store's price for each product, written in the person's own currency (e.g. "US$0.99"). */
export async function storePrices(productIds: string[]): Promise<Record<string, string>> {
  await connect();
  const list = ((await fetchProducts({ skus: productIds, type: 'in-app' })) ?? []) as { id: string; displayPrice: string }[];
  return Object.fromEntries(list.map((p) => [p.id, p.displayPrice]));
}

/** Tells the server about a paid purchase, then closes it with the store. Gives the new balance. */
async function redeem(p: Purchase): Promise<number> {
  const token = p.purchaseToken!;
  const r = ios
    ? await api<{ balance: number }>('/credits/apple', { body: { purchase: token } })
    : await api<{ balance: number }>('/credits/play', { body: { productId: p.productId, purchaseToken: token } });
  // The server consumes Play purchases too; finishing here keeps the store's list tidy.
  await finishTransaction({ purchase: p, isConsumable: true }).catch(() => {});
  return r.balance;
}

/** iPhone: anything paid for whose credits never arrived (the internet dropped, say). Gives the new balance, or null. */
export async function redeemWaiting(): Promise<number | null> {
  if (!ios) return null;
  await connect();
  let balance: number | null = null;
  for (const p of await getPendingTransactionsIOS()) if (p.purchaseToken) balance = await redeem(p).catch(() => balance);
  return balance;
}

/** Buys one credit pack. Resolves the new balance, or null if the person backed out. */
export async function buyFromStore(productId: string): Promise<number | null> {
  await connect();
  return new Promise<number | null>((resolve) => {
    let done = false;
    const finish = (v: number | null) => {
      if (done) return;
      done = true;
      okSub.remove();
      errSub.remove();
      resolve(v);
    };
    const okSub = purchaseUpdatedListener(async (p: Purchase) => {
      if (p.productId !== productId || p.purchaseState !== 'purchased' || !p.purchaseToken) return;
      finish(await redeem(p).catch(() => null));
    });
    const errSub = purchaseErrorListener(() => finish(null));
    requestPurchase({ request: ios ? { apple: { sku: productId } } : { google: { skus: [productId] } }, type: 'in-app' }).catch(() => finish(null));
  });
}
