import dotenv from 'dotenv';
import { createApp } from './app';
import { resolveEnvFilePath } from './envFilePath';

dotenv.config({ path: resolveEnvFilePath() });

const PORT = Number(process.env.PORT) || 3000;
const app = createApp();

app.listen(PORT, () => {
  console.log(`Server running on http://localhost:${PORT}`);
});
