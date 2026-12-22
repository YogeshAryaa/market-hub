import 'dotenv/config';
const e = process.env;
export const env = {
  nodeEnv: e.NODE_ENV || 'development',
  port: Number(e.PORT || 5000),
  mongoUri: e.MONGODB_URI || 'mongodb://127.0.0.1:27017/marketinghub',
  jwtSecret: e.JWT_SECRET,
  jwtExpires: e.JWT_EXPIRES || '7d',
  encKey: e.ENCRYPTION_KEY,
  webhookSecret: e.WEBHOOK_SECRET || '',
  clientUrl: e.CLIENT_URL || 'http://localhost:5173',
  publicUrl: (e.PUBLIC_URL || `http://localhost:${e.PORT || 5000}`).replace(/\/$/, ''),
  redisUrl: e.REDIS_URL || '',
  sendRatePerMinute: Number(e.SEND_RATE_PER_MINUTE || 30),
  runWorker: e.RUN_WORKER !== 'false',
  ai: {
    providers: (e.AI_PROVIDERS || 'ollama').split(',').map((s) => s.trim()).filter(Boolean),
    ollamaUrl: (e.OLLAMA_URL || 'http://127.0.0.1:11434').replace(/\/$/, ''),
    ollamaModel: e.OLLAMA_MODEL || 'llama3.2',
    baseUrl: (e.AI_BASE_URL || '').replace(/\/$/, ''),
    apiKey: e.AI_API_KEY || '',
    model: e.AI_MODEL || '',
  },
  systemSmtp: { host: e.SYSTEM_SMTP_HOST || '', port: Number(e.SYSTEM_SMTP_PORT || 587), user: e.SYSTEM_SMTP_USER || '', pass: e.SYSTEM_SMTP_PASS || '', from: e.SYSTEM_SMTP_FROM || '' },
};
for (const k of ['jwtSecret', 'encKey']) {
  if (!env[k] || env[k].length < 16) {
    throw new Error(`Missing or too short ${k === 'jwtSecret' ? 'JWT_SECRET' : 'ENCRYPTION_KEY'} in backend/.env (min 16 chars). Copy .env.example to .env and set it.`);
  }
}
