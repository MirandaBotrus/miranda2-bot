import { execFile } from 'child_process';
import fs from 'fs';
import os from 'os';
import path from 'path';

import { config } from './config.js';

let ffmpegPath = null;

try {
  ffmpegPath = (await import('ffmpeg-static')).default;
} catch {}

function streamToBuffer(stream) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    stream.on('data', (c) => chunks.push(c));
    stream.on('end', () => resolve(Buffer.concat(chunks)));
    stream.on('error', reject);
  });
}

function convertToWav(buffer) {
  return new Promise((resolve, reject) => {
    const stamp = Date.now();
    const inFile = path.join(os.tmpdir(), `stt_${stamp}.ogg`);
    const outFile = path.join(os.tmpdir(), `stt_${stamp}.wav`);

    fs.writeFileSync(inFile, buffer);

    execFile(
      ffmpegPath,
      ['-i', inFile, '-ac', '1', '-ar', '16000', outFile],
      { timeout: 20000 },
      (err) => {
        fs.rmSync(inFile, { force: true });

        if (err) {
          fs.rmSync(outFile, { force: true });
          return reject(err);
        }

        const wav = fs.readFileSync(outFile);
        fs.rmSync(outFile, { force: true });
        resolve(wav);
      }
    );
  });
}

export async function transcribeAudio(media, provider) {
  try {
    // Baileys может отдать Buffer или stream — приводим к Buffer
    const buffer = Buffer.isBuffer(media)
      ? media
      : await streamToBuffer(media);

    if (provider === 'gemini' && config.geminiApiKey) {
      return await gemini(buffer);
    }

    if (provider === 'groq' && config.groqApiKey) {
      return await groq(buffer);
    }

    if (config.groqApiKey) return await groq(buffer);
    if (config.geminiApiKey) return await gemini(buffer);

    return null;
  } catch (error) {
    console.error('[stt]', error.message);
    return null;
  }
}

async function groq(buffer) {
  let fileBuffer = buffer;
  let name = 'voice.ogg';
  let type = 'audio/ogg';

  // ogg/opus WhatsApp → WAV (Whisper любит wav)
  if (ffmpegPath) {
    try {
      fileBuffer = await convertToWav(buffer);
      name = 'voice.wav';
      type = 'audio/wav';
    } catch (e) {
      console.error('[stt] ffmpeg ошибка:', e.message);
    }
  }

  const form = new FormData();

  form.append('file', new Blob([fileBuffer], { type }), name);
  form.append('model', 'whisper-large-v3');
  form.append('language', 'ru');
    form.append('prompt', 'Миранда бот WhatsApp голосовое сообщение');

  const res = await fetch(
    'https://api.groq.com/openai/v1/audio/transcriptions',
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${config.groqApiKey}`
      },
      body: form
    }
  );

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Groq STT ${res.status}: ${errText.slice(0, 300)}`);
  }

  const data = await res.json();
  return (data.text || '').trim();
}

async function gemini(buffer) {
  const base64 = buffer.toString('base64');

  const res = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${config.geminiApiKey}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [
          {
            parts: [
              {
                inline_data: {
                  mime_type: 'audio/ogg',
                  data: base64
                }
              },
              {
                text:
                  'Точно расшифруй голосовое сообщение на русском. Верни только текст расшифровки, без комментариев.'
              }
            ]
          }
        ]
      })
    }
  );

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Gemini STT ${res.status}: ${errText.slice(0, 300)}`);
  }

  const data = await res.json();

  return (
    data.candidates?.[0]?.content?.parts?.[0]?.text || ''
  ).trim();
}