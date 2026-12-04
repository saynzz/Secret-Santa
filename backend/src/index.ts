import { buildApp } from './app.js';
import { config } from './config.js';
import { runMigrations } from './db/migrate.js';
import { startCron } from './services/cron.js';
import { startTelegramPolling } from './services/telegram.js';

await runMigrations();

const app = await buildApp();
await app.listen({ port: config.PORT, host: '0.0.0.0' });

const log = (m: string) => app.log.info(m);
startCron(log);
startTelegramPolling(log);
