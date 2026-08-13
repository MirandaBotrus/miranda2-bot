import { downloadMediaMessage } from '@whiskeysockets/baileys';

import { isOwnerSender } from '../groupUtils.js';
import { updateData } from '../storage.js';

function streamToBuffer(stream) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    stream.on('data', (c) => chunks.push(c));
    stream.on('end', () => resolve(Buffer.concat(chunks)));
    stream.on('error', reject);
  });
}

export default {
  id: 'botself',
  name: 'Бот: аватар и имя',
  description:
    'Создатель: авабота (ответом на картинку) и имябота текст.',
  category: 'Сервис',
  defaultEnabled: true,

  menu: [
    { cmd: 'авабота', desc: 'поставить аватар (ответом на картинку)', creator: true },
    { cmd: 'имябота текст', desc: 'сменить имя бота', creator: true }
  ],

  async execute(ctx) {
    const { sock, bot, message, command, args, senderJid, api } = ctx;

    if (!isOwnerSender(senderJid)) return;

    // ---------- АВАТАР ----------
    if (command === 'авабота') {
      const ctxInfo =
        message.message?.extendedTextMessage?.contextInfo;

      const quoted = ctxInfo?.quotedMessage;

      const mediaMessage = quoted || message.message;

      if (!mediaMessage?.imageMessage) {
        return api.reply(
          message,
          'Ответь этой командой на изображение.'
        );
      }

      try {
        const pseudo = quoted
          ? {
              key: {
                remoteJid: message.key.remoteJid,
                fromMe: false,
                id: ctxInfo.stanzaId,
                participant: ctxInfo.participant
              },
              message: quoted
            }
          : message;

        const media = await downloadMediaMessage(pseudo);

        const buffer = Buffer.isBuffer(media)
          ? media
          : await streamToBuffer(media);

        await sock.updateProfilePicture(sock.user.id, buffer);

        await api.reply(message, '✅ Аватарка обновлена.');
      } catch (error) {
        await api.reply(message, `❌ Не удалось: ${error.message}`);
      }

      return;
    }

    // ---------- ИМЯ ----------
    if (command === 'имябота') {
      const name = args.join(' ').trim();

      if (!name) {
        return api.reply(message, 'Укажи имя: имябота Миранда');
      }

      try {
        await sock.updateProfileName(name);

        updateData((data) => {
          const b = data.bots.find((x) => x.id === bot.id);
          if (b) b.name = name;
        });

        await api.reply(message, `✅ Теперь меня зовут «${name}».`);
      } catch (error) {
        await api.reply(message, `❌ Не удалось: ${error.message}`);
      }
    }
  }
};