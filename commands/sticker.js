// ==================== commands/sticker.js ====================
import { downloadMediaMessage } from '@whiskeysockets/baileys';
import { execFile } from 'child_process';
import { promisify } from 'util';
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import webp from 'node-webpmux';
import { usageBox, errorBox } from '../setting/theme.js';
import { getString } from '../setting/language.js';

let settingMod = {};
try {
  settingMod = await import('../setting.js');
} catch {
  settingMod = {};
}
const settings = settingMod?.default || settingMod || {};

const execFileAsync = promisify(execFile);

function buildExifBuffer(packname = 'Kaya-MD', author = '') {
  const json = {
    'sticker-pack-id': crypto.randomBytes(32).toString('hex'),
    'sticker-pack-name': packname,
    'sticker-pack-publisher': author || packname,
    emojis: ['🤖'],
  };

  const exifAttr = Buffer.from([
    0x49, 0x49, 0x2a, 0x00, 0x08, 0x00, 0x00, 0x00, 0x01, 0x00, 0x41, 0x57,
    0x07, 0x00, 0x00, 0x00, 0x00, 0x00, 0x16, 0x00, 0x00, 0x00,
  ]);
  const jsonBuffer = Buffer.from(JSON.stringify(json), 'utf8');
  const exif = Buffer.concat([exifAttr, jsonBuffer]);
  exif.writeUIntLE(jsonBuffer.length, 14, 4);
  return exif;
}

async function attachExif(webpBuffer, packname, author) {
  const img = new webp.Image();
  await img.load(webpBuffer);
  img.exif = buildExifBuffer(packname, author);
  return await img.save(null);
}

function getTargetMediaMessage(mek, from) {
  const quotedInfo = mek?.message?.extendedTextMessage?.contextInfo;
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

  const mediaMessage =
    targetMessage?.message?.imageMessage ||
    targetMessage?.message?.videoMessage ||
    targetMessage?.message?.documentMessage ||
    null;

  return { targetMessage, mediaMessage };
}

export default {
  name: 'sticker',
  aliases: ['s', 'stick', 'stiker'],
  description: 'Convert an image, GIF, or video into a WhatsApp sticker',
  category: 'Tools',
  ownerOnly: false,

  async execute(kaya, mek, from, args, prefix) {
    const ownerId = kaya.user?.id
      ? kaya.user.id.split(':')[0].replace(/[^0-9]/g, '')
      : '';

    const tmpDir = path.join(process.cwd(), 'tmp');
    const stamp = `${Date.now()}_${crypto.randomBytes(4).toString('hex')}`;
    const tempInput = path.join(tmpDir, `temp_${stamp}`);
    const tempOutput = path.join(tmpDir, `sticker_${stamp}.webp`);
    const createdFiles = [tempInput, tempOutput];

    try {
      const { targetMessage, mediaMessage } = getTargetMediaMessage(mek, from);

      if (!mediaMessage) {
        return await kaya.sendMessage(
          from,
          { text: usageBox(prefix, 'sticker', '<reply to image/video or send with caption>') },
          { quoted: mek }
        );
      }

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
      await fs.promises.writeFile(tempInput, mediaBuffer);

      const isAnimated = Boolean(
        mediaMessage?.mimetype?.includes('gif') ||
          mediaMessage?.mimetype?.includes('video') ||
          Number(mediaMessage?.seconds || 0) > 0
      );

      const vfFilter = isAnimated
        ? 'scale=512:512:force_original_aspect_ratio=decrease,fps=15,pad=512:512:(ow-iw)/2:(oh-ih)/2:color=#00000000'
        : 'scale=512:512:force_original_aspect_ratio=decrease,format=rgba,pad=512:512:(ow-iw)/2:(oh-ih)/2:color=#00000000';

      await execFileAsync('ffmpeg', [
        '-y',
        '-i',
        tempInput,
        '-vf',
        vfFilter,
        '-c:v',
        'libwebp',
        '-preset',
        'default',
        '-loop',
        '0',
        '-vsync',
        '0',
        '-pix_fmt',
        'yuva420p',
        '-quality',
        '75',
        '-compression_level',
        '6',
        tempOutput,
      ]);

      let webpBuffer = await fs.promises.readFile(tempOutput);

      if (isAnimated && webpBuffer.length > 1000 * 1024) {
        const tempOutput2 = path.join(tmpDir, `sticker_fallback_${stamp}.webp`);
        createdFiles.push(tempOutput2);

        const isLargeFile = mediaBuffer.length / 1024 > 5000;
        const duration = isLargeFile ? '2' : '3';
        const fps = isLargeFile ? '8' : '12';
        const quality = isLargeFile ? '30' : '45';
        const bitrate = isLargeFile ? '100k' : '150k';

        await execFileAsync('ffmpeg', [
          '-y',
          '-i',
          tempInput,
          '-t',
          duration,
          '-vf',
          `scale=512:512:force_original_aspect_ratio=decrease,fps=${fps},pad=512:512:(ow-iw)/2:(oh-ih)/2:color=#00000000`,
          '-c:v',
          'libwebp',
          '-preset',
          'default',
          '-loop',
          '0',
          '-vsync',
          '0',
          '-pix_fmt',
          'yuva420p',
          '-quality',
          quality,
          '-compression_level',
          '6',
          '-b:v',
          bitrate,
          '-max_muxing_queue_size',
          '1024',
          tempOutput2,
        ]);

        if (fs.existsSync(tempOutput2)) {
          webpBuffer = await fs.promises.readFile(tempOutput2);
        }
      }

      const customText = Array.isArray(args) ? args.join(' ').trim() : String(args || '').trim();
      const [packPart, authorPart] = customText ? customText.split('|').map((s) => s.trim()) : [];
      const packname = packPart || settings?.packname || settings?.botName || 'Kaya-MD';
      const author = authorPart || settings?.author || '';

      let finalBuffer = await attachExif(webpBuffer, packname, author);

      if (isAnimated && finalBuffer.length > 900 * 1024) {
        const tempOutput3 = path.join(tmpDir, `sticker_small_${stamp}.webp`);
        createdFiles.push(tempOutput3);

        await execFileAsync('ffmpeg', [
          '-y',
          '-i',
          tempInput,
          '-t',
          '2',
          '-vf',
          'scale=320:320:force_original_aspect_ratio=decrease,fps=8,pad=320:320:(ow-iw)/2:(oh-ih)/2:color=#00000000',
          '-c:v',
          'libwebp',
          '-preset',
          'default',
          '-loop',
          '0',
          '-vsync',
          '0',
          '-pix_fmt',
          'yuva420p',
          '-quality',
          '30',
          '-compression_level',
          '6',
          '-b:v',
          '80k',
          '-max_muxing_queue_size',
          '1024',
          tempOutput3,
        ]);

        if (fs.existsSync(tempOutput3)) {
          const smallWebp = await fs.promises.readFile(tempOutput3);
          finalBuffer = await attachExif(smallWebp, packname, author);
        }
      }

      return await kaya.sendMessage(
        from,
        { sticker: finalBuffer },
        { quoted: mek }
      );
    } catch (error) {
      console.error('❌ sticker.js error:', error);
      const errMsg =
        getString?.(ownerId, 'stickerError') ||
        'Failed to create sticker! Try again later.';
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
