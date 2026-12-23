import { createApp } from './app';
import { ensureSchema } from './db/pool';
import { loadEnvFile } from './loadEnv';
import { startStockScheduler } from './services/stockSync/stockScheduler';

loadEnvFile();

const PORT = Number(process.env.PORT) || 3000;

async function main() {
  await ensureSchema();
  const app = createApp();
  app.listen(PORT, () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
  void startStockScheduler();
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
