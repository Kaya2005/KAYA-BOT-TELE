// ==================== commands/fb.js ====================
import axios from 'axios';
import APIs from '../lib/api.js';
import { usageBox, errorBox } from '../setting/theme.js';
import { getString } from '../setting/language.js';

let settingMod = {};
try {
  settingMod = await import('../setting.js');
} catch {
  settingMod = {};
}
const settings = settingMod?.default || settingMod || {};

const processedMessages = new Set();

const FB_PATTERNS = [
  /https?:\/\/(?:www\.|m\.|web\.)?facebook\.com\//i,
  /https?:\/\/(?:www\.|m\.|web\.)?fb\.com\//i,
  /https?:\/\/fb\.watch\//i,
];

function extractUrl(text) {
  const match = String(text || '').match(/https?:\/\/[^\s]+/i);
  return match ? match[0].replace(/[)>\].,;!?]+$/, '') : '';
}

async function hanggtsFacebookDownload(url) {
  const { data } = await axios.get('https://api.hanggts.xyz/download/facebook', {
    params: { url },
    timeout: 30000,
    headers: { Accept: '*/*', 'User-Agent': APIs.UA },
    validateStatus: (s) => s >= 200 && s < 500,
  });

  let download =
    data?.result?.media?.video_hd ||
    data?.result?.media?.video_sd ||
    data?.result?.url ||
    data?.result?.download ||
    data?.result?.video ||
    data?.data?.url ||
    data?.data?.download ||
    data?.url ||
    data?.download ||
    null;

  if (typeof data?.result === 'string' && data.result.startsWith('http')) {
    download = data.result;
  }
  if (!download || !/^https?:\/\//i.test(download)) {
    throw new Error('Hanggts returned no video');
  }

  return {
    title: data?.result?.info?.title || data?.result?.title || data?.title || 'Facebook Video',
    download,
  };
}

async function resolveFacebook(url) {
  try {
    return await APIs.knightFacebookDownload(url);
  } catch (err) {
    console.log('[fb] Knight failed:', err?.message || err);
  }
  return await hanggtsFacebookDownload(url);
}

async function sendVideo(kaya, from, mek, videoUrl, title) {
  const bot = String(settings?.botName || 'Kaya-MD').toUpperCase();
  const caption = title
    ? `*DOWNLOADED BY ${bot}*\n\n📝 ${title}`
    : `*DOWNLOADED BY ${bot}*`;

  try {
    return await kaya.sendMessage(
      from,
      { video: { url: videoUrl }, mimetype: 'video/mp4', caption },
      { quoted: mek }
    );
  } catch {
    const { data } = await axios.get(videoUrl, {
      responseType: 'arraybuffer',
      timeout: 120000,
      maxContentLength: 100 * 1024 * 1024,
      headers: {
        'User-Agent': APIs.UA,
        Accept: 'video/mp4,video/*,*/*',
        Referer: 'https://www.facebook.com/',
      },
    });
    return await kaya.sendMessage(
      from,
      { video: Buffer.from(data), mimetype: 'video/mp4', caption },
      { quoted: mek }
    );
  }
}

export default {
  name: 'fb',
  aliases: ['facebook', 'fbdl', 'fbreel'],
  description: 'Download a Facebook video or reel',
  category: 'Downloader',
  ownerOnly: false,

  async execute(kaya, mek, from, args, prefix) {
    const ownerId = kaya.user?.id
      ? kaya.user.id.split(':')[0].replace(/[^0-9]/g, '')
      : '';

    try {
      const msgId = mek?.key?.id;
      if (msgId) {
        if (processedMessages.has(msgId)) return;
        processedMessages.add(msgId);
        setTimeout(() => processedMessages.delete(msgId), 5 * 60 * 1000);
      }

      const quotedText =
        mek?.message?.extendedTextMessage?.contextInfo?.quotedMessage?.conversation ||
        mek?.message?.extendedTextMessage?.contextInfo?.quotedMessage?.extendedTextMessage?.text ||
        '';

      const rawInput = Array.isArray(args) ? args.join(' ').trim() : String(args || '').trim();
      const url = extractUrl(rawInput || quotedText);

      if (!url) {
        return await kaya.sendMessage(
          from,
          { text: usageBox(prefix, 'fb', '<facebook url>') },
          { quoted: mek }
        );
      }

      if (!FB_PATTERNS.some((p) => p.test(url))) {
        const invalidMsg =
          getString?.(ownerId, 'fbInvalidUrl') || 'That is not a valid Facebook link.';
        return await kaya.sendMessage(
          from,
          { text: errorBox(invalidMsg) },
          { quoted: mek }
        );
      }

      if (mek?.key) {
        await kaya.sendMessage(from, { react: { text: '🔄', key: mek.key } }).catch(() => {});
      }

      const dl = await resolveFacebook(url);
      if (!dl?.download || !/^https?:\/\//i.test(dl.download)) {
        throw new Error('Invalid download response');
      }

      return await sendVideo(kaya, from, mek, dl.download, dl.title);
    } catch (err) {
      console.error('❌ fb.js error:', err);
      const errMsg =
        getString?.(ownerId, 'fbError') ||
        'Failed to download Facebook video. Try another link.';
      return await kaya.sendMessage(
        from,
        { text: errorBox(errMsg) },
        { quoted: mek }
      );
    }
  }
};
