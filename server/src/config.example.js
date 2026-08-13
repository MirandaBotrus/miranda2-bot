import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export const config = {
  port: Number(process.env.PORT || 3000),
  clientUrl: process.env.CLIENT_URL || 'http://localhost:5173',
  ownerPassword: process.env.OWNER_PASSWORD || 'CHANGE_ME',
  tokenSecret: process.env.TOKEN_SECRET || 'dev-secret-change-me',
  ownerPhone: (process.env.OWNER_PHONE || '').replace(/\D/g, ''),
  groqApiKey: process.env.GROQ_API_KEY || '',
  geminiApiKey: process.env.GEMINI_API_KEY || '',
    edenApiKey: process.env.EDEN_API_KEY || '',
  dataFile:
    process.env.DATA_FILE ||
    path.resolve(__dirname, '../data/data.json'),

  sessionsDir:
    process.env.SESSIONS_DIR ||
    path.resolve(__dirname, '../sessions')
};