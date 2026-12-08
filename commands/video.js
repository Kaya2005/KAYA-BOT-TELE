// ==================== commands/video.js ====================
import yts from 'yt-search';
import APIs from '../lib/api.js';
import { fetchWhatsAppVideo } from '../lib/waVideo.js';
import { usageBox, errorBox } from '../setting/theme.js';
import { getString } from '../setting/language.js';

let settingMod = {};
try {
  settingMod = await import('../setting.js');
} catch {
  settingMod = {};
}
const settings = settingMod?.default || settingMod || {};

function isYouTubeUrl(text) {
  return /youtube\.com|youtu\.be/i.test(String(text || ''));
}

function extractUrl(text) {
  const match = String(text || '').match(/https?:\/\/[^\s]+/i);
  return match ? match[0].replace(/[)>\].,;!?]+$/, '') : String(text || '').trim();
}

function formatInfo(video) {
  const views = Number(video?.views || 0).toLocaleString('en-US');
  return `🎬 *${video?.title || 'YouTube Video'}*\n⏱ Duration: ${video?.timestamp || '—'}\n👀 Views: ${views}`;
}

async function resolveVideo(videoUrl) {
  const steps = [
    ['Knight', () => APIs.knightVideoDownload(videoUrl)],
    ['Prince', () => APIs.princeVideoDownload(videoUrl)],
    ['Hector', () => APIs.hectorVideoDownload(videoUrl)],
    ['EliteProTech', () => APIs.getEliteProTechVideoByUrl(videoUrl)],
    ['Yupra', () => APIs.getYupraVideoByUrl(videoUrl)],
    ['Okatsu', () => APIs.getOkatsuVideoByUrl(videoUrl)],
  ];

  let lastError;
  for (const [name, run] of steps) {
    try {
      const result = await run();
      const download = result?.download || result?.dl_url || result?.dl;
      if (!download || !/^https?:\/\//i.test(download)) {
        throw new Error('No download URL');
      }
      console.log(`[video] OK via ${name}`);
      return {
        title: result?.title || 'Video',
        download,
        sourceUrl: result?.sourceUrl || videoUrl,
      };
    } catch (err) {
      lastError = err;
      console.log(`[video] ${name} failed:`, err?.message || err);
    }
  }
  throw lastError || new Error('All download sources failed');
}

export default {
  name: 'video',
  aliases: ['ytmp4', 'ytv', 'ytvid'],
  description: 'Download a YouTube video by name or link',
  category: 'Downloader',
  ownerOnly: false,

  async execute(kaya, mek, from, args, prefix) {
    const ownerId = kaya.user?.id
      ? kaya.user.id.split(':')[0].replace(/[^0-9]/g, '')
      : '';

    try {
      const quotedText =
        mek?.message?.extendedTextMessage?.contextInfo?.quotedMessage?.conversation ||
        mek?.message?.extendedTextMessage?.contextInfo?.quotedMessage?.extendedTextMessage?.text ||
        '';

      const query =
        (Array.isArray(args) ? args.join(' ').trim() : String(args || '').trim()) ||
        quotedText.trim();

      if (!query) {
        return await kaya.sendMessage(
          from,
          { text: usageBox(prefix, 'video', '<name or YouTube URL>') },
          { quoted: mek }
        );
      }

      let preview;
      let videoUrl;

      if (isYouTubeUrl(query)) {
        videoUrl = extractUrl(query);
        const ytId =
          (videoUrl.match(/(?:youtu\.be\/|v=|shorts\/|live\/|embed\/)([a-zA-Z0-9_-]{11})/i) || [])[1];
        preview = {
          title: 'YouTube Video',
          thumbnail: ytId ? `https://i.ytimg.com/vi/${ytId}/sddefault.jpg` : null,
        };
      } else {
        const search = await yts(query);
        preview = search?.videos?.[0];
        if (!preview) {
          const noResultMsg = getString?.(ownerId, 'videoNoResults') || 'No results found.';
          return await kaya.sendMessage(
            from,
            { text: errorBox(noResultMsg) },
            { quoted: mek }
          );
        }
        videoUrl = preview.url;
      }

      if (preview?.thumbnail) {
        try {
          await kaya.sendMessage(
            from,
            {
              image: { url: preview.thumbnail },
              caption: `${formatInfo(preview)}\n\nDownloading...`,
            },
            { quoted: mek }
          );
        } catch {
          await kaya.sendMessage(
            from,
            { text: `${formatInfo(preview)}\n\nDownloading...` },
            { quoted: mek }
          );
        }
      }

      const dl = await resolveVideo(videoUrl);
      const video = await fetchWhatsAppVideo(dl.download);
      const botName = settings?.botName || 'Kaya-MD';
      const title = dl?.title || preview?.title || 'Video';
      const fileName = `${title.replace(/[^\w\s-]/g, '').trim() || 'video'}.mp4`;

      return await kaya.sendMessage(
        from,
        {
          video,
          mimetype: 'video/mp4',
          fileName,
          caption: `*${title}*\n\n> *_Downloaded by ${botName}_*`,
        },
        { quoted: mek }
      );
    } catch (err) {
      console.error('❌ video.js error:', err);
      const template = getString?.(ownerId, 'videoError') || 'Download failed: {error}';
      const errMsg = template.replace('{error}', err?.message || 'Unknown error');
      return await kaya.sendMessage(
        from,
        { text: errorBox(errMsg) },
        { quoted: mek }
      );
    }
  }
};
