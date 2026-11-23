import { initConnection, fetchProducts, requestPurchase, purchaseUpdatedListener, purchaseErrorListener, finishTransaction, type Purchase } from 'expo-iap';
import { api } from './api';

// Google Play Billing for the Play Store build. The server checks each purchase with Google before adding credits.

let connected = false;

async function connect() {
  if (!connected) {
    await initConnection();
    connected = true;
  }
}

/** Google Play's price for each product, written in the person's own currency (e.g. "US$0.99"). */
export async function playPrices(productIds: string[]): Promise<Record<string, string>> {
  await connect();
  const list = ((await fetchProducts({ skus: productIds, type: 'in-app' })) ?? []) as { id: string; displayPrice: string }[];
  return Object.fromEntries(list.map((p) => [p.id, p.displayPrice]));
}

/** Buys one credit pack. Resolves the new balance, or null if the person backed out. */
export async function buyWithPlay(productId: string): Promise<number | null> {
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
      try {
        const r = await api<{ balance: number }>('/credits/play', { body: { productId, purchaseToken: p.purchaseToken } });
        // The server consumes it too; finishing here keeps the Play library tidy.
        await finishTransaction({ purchase: p, isConsumable: true }).catch(() => {});
        finish(r.balance);
      } catch {
        finish(null);
      }
    });
    const errSub = purchaseErrorListener(() => finish(null));
    requestPurchase({ request: { google: { skus: [productId] } }, type: 'in-app' }).catch(() => finish(null));
  });
}
