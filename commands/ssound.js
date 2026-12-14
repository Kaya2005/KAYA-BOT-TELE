// ==================== commands/ssound.js ====================
// Crée un sticker WhatsApp avec du son (sound sticker).
// Nécessite : npm install wa-sound-sticker  |  Baileys 7.x  |  ffmpeg + ffprobe

import { downloadMediaMessage, proto } from '@whiskeysockets/baileys';
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { usageBox, errorBox } from '../setting/theme.js';
import { getString } from '../setting/language.js';

let settingMod = {};
try {
  settingMod = await import('../setting.js');
} catch {
  settingMod = {};
}
const settings = settingMod?.default || settingMod || {};

// Durée max (secondes) pour les vidéos. Ajuste si besoin.
const MAX_SECONDS = 30;

// ==================== TARGET MEDIA ====================

function getTargetMediaMessage(mek, from) {
  const quotedInfo =
    mek?.message?.extendedTextMessage?.contextInfo ||
    mek?.message?.imageMessage?.contextInfo ||
    mek?.message?.videoMessage?.contextInfo;

  let targetMessage = mek;

  if (quotedInfo?.quotedMessage) {
    targetMessage = {
      key: {
        remoteJid: from,
        id: quotedInfo.stanzaId,
        participant: quotedInfo.participant,
      },
      message: quotedInfo.quotedMessage,
    };
  }

  const msg = targetMessage?.message;

  const imageMessage = msg?.imageMessage || null;
  const videoMessage = msg?.videoMessage || null;
  const mediaMessage = imageMessage || videoMessage;

  return {
    targetMessage,
    mediaMessage,
    kind: videoMessage ? 'video' : imageMessage ? 'image' : null,
  };
}

// ==================== COMMAND ====================

export default {
  name: 'ssound',
  aliases: ['soundsticker', 'stickersound', 'sonsticker'],
  description: 'Create a WhatsApp sticker with sound from a video (or image + audio link)',
  category: 'Tools',
  ownerOnly: false,

  async execute(kaya, mek, from, args, prefix) {
    const ownerId = kaya.user?.id
      ? kaya.user.id.split(':')[0].replace(/[^0-9]/g, '')
      : '';

    const tmpDir = path.join(process.cwd(), 'tmp');
    const stamp = `${Date.now()}_${crypto.randomBytes(4).toString('hex')}`;
    const createdFiles = [];

    try {
      // ==========================
      // LOAD LIBRARY
      // ==========================

      let lib;
      try {
        lib = await import('wa-sound-sticker');
      } catch {
        return await kaya.sendMessage(
          from,
          {
            text: errorBox(
              'Missing dependency. Run: npm install wa-sound-sticker (Baileys 7.x, ffmpeg and ffprobe required).'
            ),
          },
          { quoted: mek }
        );
      }

      const { sendSoundSticker, installSoundStickerCodec } = lib;

      try {
        installSoundStickerCodec?.(proto);
      } catch {
        // Already installed or not needed
      }

      // ==========================
      // GET MEDIA
      // ==========================

      const { targetMessage, mediaMessage, kind } = getTargetMediaMessage(mek, from);

      if (!mediaMessage || !kind) {
        return await kaya.sendMessage(
          from,
          {
            text: usageBox(
              prefix,
              'ssound',
              '<reply to a video> [audio link] [pack|author]'
            ),
          },
          { quoted: mek }
        );
      }

      if (kind === 'video' && Number(mediaMessage.seconds || 0) > MAX_SECONDS) {
        return await kaya.sendMessage(
          from,
          { text: errorBox(`Video too long. Maximum: ${MAX_SECONDS} seconds.`) },
          { quoted: mek }
        );
      }

      // ==========================
      // PARSE ARGUMENTS
      // ==========================

      const argList = Array.isArray(args)
        ? args.map(String)
        : String(args || '').split(/\s+/).filter(Boolean);

      let audioUrl = null;
      if (argList[0] && /^https?:\/\//i.test(argList[0])) {
        audioUrl = argList.shift();
      }

      // Une image seule n'a pas de son : il faut un lien audio
      if (kind === 'image' && !audioUrl) {
        return await kaya.sendMessage(
          from,
          {
            text: errorBox(
              `An image has no sound. Reply to a video, or add an audio link: ${prefix}ssound <audio link>`
            ),
          },
          { quoted: mek }
        );
      }

      const customText = argList.join(' ').trim();
      const [packPart, authorPart] = customText
        ? customText.split('|').map((s) => s.trim())
        : [];

      const packName = packPart || settings?.packname || settings?.botName || 'Kaya-MD';
      const publisher = authorPart || settings?.author || packName;

      // ==========================
      // DOWNLOAD MEDIA
      // ==========================

      const mediaBuffer = await downloadMediaMessage(
        targetMessage,
        'buffer',
        {},
        {
          logger: undefined,
          reuploadRequest: kaya.updateMediaMessage,
        }
      );

      if (!mediaBuffer?.length) {
        const dlFailMsg =
          getString?.(ownerId, 'stickerDownloadFailed') ||
          'Failed to download media. Please try again.';
        return await kaya.sendMessage(
          from,
          { text: errorBox(dlFailMsg) },
          { quoted: mek }
        );
      }

      await fs.promises.mkdir(tmpDir, { recursive: true });

      const ext = kind === 'video' ? 'mp4' : 'jpg';
      const tempInput = path.join(tmpDir, `ssound_${stamp}.${ext}`);
      createdFiles.push(tempInput);
      await fs.promises.writeFile(tempInput, mediaBuffer);

      // ==========================
      // BUILD & SEND SOUND STICKER
      // ==========================

      const options = {
        filePath: tempInput,
        packName,
        publisher,
        emojis: ['🔊'],
        fit: 'cover',
      };

      if (audioUrl) {
        options.audioUrl = audioUrl;
      } else {
        options.useVideoAudio = true;
      }

      await sendSoundSticker(kaya, from, options);
    } catch (error) {
      console.error('❌ ssound.js error:', error);

      let errMsg = 'Failed to create the sound sticker. Make sure the video has sound and is short.';

      try {
        const translated = getString?.(ownerId, 'stickerError');
        if (translated && translated !== 'stickerError') {
          errMsg = translated;
        }
      } catch {
        // Default error message
      }

      return await kaya.sendMessage(
        from,
        { text: errorBox(errMsg) },
        { quoted: mek }
      );
    } finally {
      for (const file of createdFiles) {
        try {
          if (fs.existsSync(file)) await fs.promises.unlink(file);
        } catch {}
      }
    }
  },
};
