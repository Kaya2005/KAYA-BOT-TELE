// ==================== commands/emojimix.js ====================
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

const TENOR_KEY = 'AIzaSyAyimkuYQYF_FXVALexPuGQctUWRURdCYQ';

// ==================== EXIF ====================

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

// ==================== TENOR (EMOJI KITCHEN) ====================

async function fetchMixUrl(emoji1, emoji2) {
  const url =
    'https://tenor.googleapis.com/v2/featured' +
    `?key=${TENOR_KEY}` +
    '&contentfilter=high' +
    '&media_filter=png_transparent' +
    '&component=proactive' +
    '&collection=emoji_kitchen_v5' +
    `&q=${encodeURIComponent(emoji1)}_${encodeURIComponent(emoji2)}`;

  const response = await fetch(url);
  if (!response.ok) return null;

  const data = await response.json();
  return data?.results?.[0]?.url || null;
}

// ==================== COMMAND ====================

export default {
  name: 'emojimix',
  aliases: ['emix', 'mixemoji'],
  description: 'Mix two emojis into a sticker',
  category: 'Tools',
  ownerOnly: false,

  async execute(kaya, mek, from, args, prefix) {
    const ownerId = kaya.user?.id
      ? kaya.user.id.split(':')[0].replace(/[^0-9]/g, '')
      : '';

    const tmpDir = path.join(process.cwd(), 'tmp');
    const stamp = `${Date.now()}_${crypto.randomBytes(4).toString('hex')}`;
    const tempInput = path.join(tmpDir, `emojimix_${stamp}.png`);
    const tempOutput = path.join(tmpDir, `emojimix_${stamp}.webp`);
    const createdFiles = [tempInput, tempOutput];

    try {
      const input = Array.isArray(args) ? args.join(' ') : String(args || '');

      // ==========================
      // PARSE EMOJIS
      // ==========================

      if (!input.includes('+')) {
        return await kaya.sendMessage(
          from,
          { text: usageBox(prefix, 'emojimix', '😎+🥰') },
          { quoted: mek }
        );
      }

      const [emoji1, emoji2] = input.split('+').map((e) => e.trim());

      if (!emoji1 || !emoji2) {
        return await kaya.sendMessage(
          from,
          { text: usageBox(prefix, 'emojimix', '😎+🥰') },
          { quoted: mek }
        );
      }

      // ==========================
      // GET IMAGE (essaie les deux ordres)
      // ==========================

      let imageUrl = await fetchMixUrl(emoji1, emoji2);
      if (!imageUrl) imageUrl = await fetchMixUrl(emoji2, emoji1);

      if (!imageUrl) {
        return await kaya.sendMessage(
          from,
          { text: errorBox('These emojis cannot be mixed! Try different ones.') },
          { quoted: mek }
        );
      }

      // ==========================
      // DOWNLOAD
      // ==========================

      const imageResponse = await fetch(imageUrl);
      if (!imageResponse.ok) throw new Error('Failed to download emoji image');

      const imageBuffer = Buffer.from(await imageResponse.arrayBuffer());

      await fs.promises.mkdir(tmpDir, { recursive: true });
      await fs.promises.writeFile(tempInput, imageBuffer);

      // ==========================
      // CONVERT TO WEBP
      // ==========================

      await execFileAsync('ffmpeg', [
        '-y',
        '-i',
        tempInput,
        '-vf',
        'scale=512:512:force_original_aspect_ratio=decrease,format=rgba,pad=512:512:(ow-iw)/2:(oh-ih)/2:color=#00000000',
        tempOutput,
      ]);

      const webpBuffer = await fs.promises.readFile(tempOutput);

      const packname = settings?.packname || settings?.botName || 'Kaya-MD';
      const author = settings?.author || '';

      const finalBuffer = await attachExif(webpBuffer, packname, author);

      // ==========================
      // SEND
      // ==========================

      return await kaya.sendMessage(
        from,
        { sticker: finalBuffer },
        { quoted: mek }
      );
    } catch (error) {
      console.error('❌ emojimix.js error:', error);

      const errMsg =
        getString?.(ownerId, 'emojimixError') ||
        "Failed to mix emojis! Make sure you're using valid emojis.";

      return await kaya.sendMessage(
        from,
        { text: errorBox(errMsg === 'emojimixError' ? "Failed to mix emojis! Make sure you're using valid emojis." : errMsg) },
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
