import dotenv from 'dotenv';
import { createApp } from './app';
import { ensureSchema } from './db/pool';
import { resolveEnvFilePath } from './envFilePath';

dotenv.config({ path: resolveEnvFilePath() });

const PORT = Number(process.env.PORT) || 3000;

async function main() {
  await ensureSchema();
  const app = createApp();
  app.listen(PORT, () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
