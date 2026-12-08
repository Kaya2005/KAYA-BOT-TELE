// ==================== commands/twitter.js ====================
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

const TWITTER_PATTERNS = [
  /https?:\/\/(?:www\.|m\.|mobile\.)?(?:twitter|x)\.com\//i,
];

function extractUrl(text) {
  const match = String(text || '').match(/https?:\/\/[^\s]+/i);
  return match ? match[0].replace(/[)>\].,;!?]+$/, '') : '';
}

function buildCaption(quality) {
  const bot = String(settings?.botName || 'Kaya-MD').toUpperCase();
  let text = `*DOWNLOADED BY ${bot}*`;
  if (quality) text += `\n\n📹 Quality: ${quality}`;
  return text;
}

async function resolveMedia(url) {
  try {
    return await APIs.getTwitterElite(url);
  } catch (err) {
    console.log('[twitter] Elite failed:', err?.message || err);
  }
  return await APIs.getTwitterPrince(url);
}

function pickBestVideo(videos) {
  if (!videos?.length) return null;
  const scored = videos.map((v) => {
    const label = String(v.quality || v.label || '');
    const match = label.match(/(\d{3,4})p/i);
    return {
      url: v.url,
      quality: label || 'best',
      score: match ? parseInt(match[1], 10) : 0,
    };
  });
  scored.sort((a, b) => b.score - a.score);
  return scored[0];
}

async function sendVideo(kaya, from, mek, videoUrl, quality) {
  const cap = buildCaption(quality);
  try {
    return await kaya.sendMessage(
      from,
      { video: { url: videoUrl }, mimetype: 'video/mp4', caption: cap },
      { quoted: mek }
    );
  } catch {
    const res = await axios.get(videoUrl, {
      responseType: 'arraybuffer',
      timeout: 60000,
      maxContentLength: 100 * 1024 * 1024,
      headers: {
        'User-Agent': APIs.UA,
        Accept: 'video/mp4,video/*,*/*',
        Referer: 'https://x.com/',
      },
    });
    return await kaya.sendMessage(
      from,
      { video: Buffer.from(res.data), mimetype: 'video/mp4', caption: cap },
      { quoted: mek }
    );
  }
}

async function sendImage(kaya, from, mek, imageUrl) {
  const cap = buildCaption();
  try {
    return await kaya.sendMessage(
      from,
      { image: { url: imageUrl }, caption: cap },
      { quoted: mek }
    );
  } catch {
    const res = await axios.get(imageUrl, {
      responseType: 'arraybuffer',
      timeout: 30000,
      headers: { 'User-Agent': APIs.UA, Referer: 'https://x.com/' },
    });
    return await kaya.sendMessage(
      from,
      { image: Buffer.from(res.data), caption: cap },
      { quoted: mek }
    );
  }
}

async function sendAudio(kaya, from, mek, audioUrl) {
  const cap = buildCaption('128kbps MP3');
  try {
    return await kaya.sendMessage(
      from,
      { audio: { url: audioUrl }, mimetype: 'audio/mpeg', caption: cap },
      { quoted: messageOrMek(mek) }
    );
  } catch {
    const res = await axios.get(audioUrl, {
      responseType: 'arraybuffer',
      timeout: 60000,
      maxContentLength: 50 * 1024 * 1024,
      headers: { 'User-Agent': APIs.UA },
    });
    return await kaya.sendMessage(
      from,
      {
        document: Buffer.from(res.data),
        mimetype: 'audio/mpeg',
        fileName: 'twitter_audio.mp3',
        caption: cap,
      },
      { quoted: mek }
    );
  }
}

function messageOrMek(mek) {
  return mek;
}

export default {
  name: 'twitter',
  aliases: ['x', 'xdl', 'tw'],
  description: 'Download media from a Twitter / X post',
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
          { text: usageBox(prefix, 'twitter', '<x.com or twitter.com url>') },
          { quoted: mek }
        );
      }

      if (!TWITTER_PATTERNS.some((p) => p.test(url))) {
        const invalidMsg =
          getString?.(ownerId, 'twitterInvalidUrl') ||
          'Invalid link. Use an x.com or twitter.com post URL.';
        return await kaya.sendMessage(
          from,
          { text: errorBox(invalidMsg) },
          { quoted: mek }
        );
      }

      if (mek?.key) {
        await kaya.sendMessage(from, { react: { text: '🔄', key: mek.key } }).catch(() => {});
      }

      const media = await resolveMedia(url);
      const best = pickBestVideo(media?.videos);

      if (best) {
        return await sendVideo(kaya, from, mek, best.url, best.quality);
      }
      if (media?.thumbnail) {
        return await sendImage(kaya, from, mek, media.thumbnail);
      }
      if (media?.mp3Url) {
        return await sendAudio(kaya, from, mek, media.mp3Url);
      }

      const noMediaMsg =
        getString?.(ownerId, 'twitterNoMedia') ||
        'No downloadable media found for this post.';
      return await kaya.sendMessage(
        from,
        { text: errorBox(noMediaMsg) },
        { quoted: mek }
      );
    } catch (err) {
      console.error('❌ twitter.js error:', err);
      const errMsg =
        getString?.(ownerId, 'twitterError') ||
        'Failed to download from Twitter / X. Try another link.';
      return await kaya.sendMessage(
        from,
        { text: errorBox(errMsg) },
        { quoted: mek }
      );
    }
  }
};
