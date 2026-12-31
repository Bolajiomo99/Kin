import { buildApp } from './app.ts';
import { loadConfig, paystackMode, sightServices } from './config.ts';
import { memoryStore, pgStore } from './store.ts';

const config = loadConfig();
const store = config.databaseUrl ? await pgStore(config.databaseUrl) : memoryStore();
if (!config.databaseUrl) console.warn('No DATABASE_URL, using memory. Fine for trying it out, everything is lost on restart.');

const app = await buildApp({ config, store });
await app.listen({ port: config.port, host: '0.0.0.0' });
console.log(`Paystack: ${paystackMode(config.credits.paystackSecret)}. Kin Sight sends: ${config.credits.paystackSecret && config.sight.sendMoney ? 'on' : 'off'}.`);
console.log(sightServices(config.sight));

for (const sig of ['SIGTERM', 'SIGINT'] as const) process.on(sig, () => app.close().then(() => process.exit(0)));
