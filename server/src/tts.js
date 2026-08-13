import { execFile } from 'child_process';
import fs from 'fs';
import os from 'os';
import path from 'path';

import { MsEdgeTTS, OUTPUT_FORMAT } from 'msedge-tts';

let ffmpegPath = null;

try {
  ffmpegPath = (await import('ffmpeg-static')).default;
} catch {}

const instances = new Map();

export const RU_VOICES = [
  'ru-RU-DariyaNeural',
  'ru-RU-DmitryNeural'
];

export async function ttsToBuffer(text, voice) {
  try {
    let tts = instances.get(voice);

    if (!tts) {
      tts = new MsEdgeTTS();

      await tts.setMetadata(
        voice,
        OUTPUT_FORMAT.AUDIO_24KHZ_48KBITRATE_MONO_MP3
      );

      instances.set(voice, tts);
    }

    // Пакет кладёт audio.mp3 ВНУТРЬ переданной папки — даём ему временную папку
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'tts_'));
    const file = path.join(dir, 'audio.mp3');

    await tts.toFile(dir, text, {
            pitch: '+8Hz',
            rate: '+5%'
        });
    // подождём, пока файл допишется
    for (let i = 0; i < 20 && !fs.existsSync(file); i++) {
      await new Promise((r) => setTimeout(r, 500));
    }

    if (!fs.existsSync(file)) {
      throw new Error('файл озвучки не создан');
    }

    const buffer = fs.readFileSync(file);

    fs.rmSync(dir, { recursive: true, force: true });

    if (buffer.length === 0) throw new Error('пустой аудио-файл');

    console.log('[tts] готово, байт:', buffer.length);

    return buffer;
  } catch (error) {
    console.error('[tts] Ошибка:', error.message);
    return null;
  }
}

export function mp3ToOgg(buffer, prosody = {}) {
  return new Promise((resolve, reject) => {
    if (!ffmpegPath) return reject(new Error('ffmpeg не найден'));

    const rate = Number(prosody.rate) || 1;
    const pitch = Number(prosody.pitch) || 1;

    const filters = [];

    if (rate !== 1) {
      filters.push(`atempo=${Math.min(2, Math.max(0.5, rate))}`);
    }

    if (pitch !== 1) {
      filters.push(
        `asetrate=${Math.round(24000 * pitch)},aresample=24000`
      );
    }

    const stamp = Date.now();
    const inFile = path.join(os.tmpdir(), `tts_${stamp}.mp3`);
    const outFile = path.join(os.tmpdir(), `tts_${stamp}.ogg`);

    fs.writeFileSync(inFile, buffer);

    const args = ['-i', inFile];

    if (filters.length > 0) args.push('-af', filters.join(','));

    args.push('-c:a', 'libopus', '-b:a', '32k', outFile);

    execFile(ffmpegPath, args, { timeout: 20000 }, (err) => {
      fs.rmSync(inFile, { force: true });

      if (err) {
        fs.rmSync(outFile, { force: true });
        return reject(err);
      }

      const ogg = fs.readFileSync(outFile);
      fs.rmSync(outFile, { force: true });
      resolve(ogg);
    });
  });
}