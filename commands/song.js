// ==================== commands/song.js ====================
import axios from 'axios';
import yts from 'yt-search';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { toAudio } from '../lib/converter.js';
import APIs from '../lib/api.js';
import { usageBox, errorBox } from '../setting/theme.js';
import { getString } from '../setting/language.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const {
  UA,
  sleep,
  isIpLockedCdn,
  knightSongDownload,
  hectorSongDownload,
  princeSongDownload,
  prexzySongDownload,
  getEliteProTechDownloadByUrl,
  getYupraDownloadByUrl,
  getOkatsuDownloadByUrl,
  getIzumiDownloadByUrl,
} = APIs;

function extractYouTubeId(input) {
  const text = String(input || '').trim();
  const m =
    text.match(/(?:youtube\.com\/(?:watch\?.*?v=|embed\/|shorts\/|live\/)|youtu\.be\/)([a-zA-Z0-9_-]{11})/i) ||
    text.match(/^([a-zA-Z0-9_-]{11})$/);
  return m?.[1] || null;
}

async function resolveVideoInfo(text) {
  if (/youtube\.com|youtu\.be/i.test(text)) {
    const videoId = extractYouTubeId(text);
    if (videoId) {
      try {
        const info = await yts({ videoId });
        if (info?.videoId || info?.url) {
          return {
            url: info.url || `https://www.youtube.com/watch?v=${videoId}`,
            title: info.title || 'YouTube Audio',
            thumbnail: info.thumbnail || info.image || null,
            timestamp: info.timestamp || info.duration?.timestamp || '—',
          };
        }
      } catch (err) {
        console.log('[song] yts videoId lookup failed:', err?.message || err);
      }
    }
    return {
      url: text.trim(),
      title: 'YouTube Audio',
      thumbnail: null,
      timestamp: '—',
    };
  }

  const search = await yts(text);
  if (!search?.videos?.length) return null;
  return search.videos[0];
}

async function fetchAudioBuffer(audioUrl, headers, attempts = 3) {
  let lastError;
  for (let attempt = 1; attempt <= attempts; attempt++) {
    try {
      const res = await axios.get(audioUrl, {
        responseType: 'arraybuffer',
        timeout: 120000,
        maxContentLength: Infinity,
        maxBodyLength: Infinity,
        decompress: true,
        validateStatus: (s) => s >= 200 && s < 400,
        headers,
      });
      const buf = Buffer.from(res.data);
      if (buf.length > 0) return buf;
      throw new Error('Empty audio buffer');
    } catch (err) {
      lastError = err;
      const status = err.response?.status;
      if (status === 403 || status === 451) throw err;
      console.log(`[song] file fetch ${attempt}/${attempts}:`, status || err.code || err.message);
      if (attempt < attempts) await sleep(1200 * attempt);
    }
  }
  throw lastError || new Error('Failed to fetch audio file');
}

function detectAudioFormat(buf) {
  if (!buf || buf.length < 12) return null;
  if (buf.toString('ascii', 4, 8) === 'ftyp') return { name: 'M4A/MP4', ext: 'm4a' };
  if (buf.toString('ascii', 0, 3) === 'ID3' || (buf[0] === 0xff && (buf[1] & 0xe0) === 0xe0)) {
    return { name: 'MP3', ext: 'mp3' };
  }
  if (buf.toString('ascii', 0, 4) === 'OggS') return { name: 'OGG/Opus', ext: 'ogg' };
  if (buf.toString('ascii', 0, 4) === 'RIFF') return { name: 'WAV', ext: 'wav' };
  if (buf.readUInt32BE(0) === 0x1a45dfa3) return { name: 'WebM', ext: 'webm' };
  return null;
}

function cleanupTempAudioFiles() {
  try {
    const tempDir = path.join(__dirname, '../temp');
    if (!fs.existsSync(tempDir)) return;
    const now = Date.now();
    for (const file of fs.readdirSync(tempDir)) {
      if (!(file.endsWith('.mp3') || file.endsWith('.m4a') || /^\d+\.(mp3|m4a)$/.test(file))) continue;
      const filePath = path.join(tempDir, file);
      try {
        if (now - fs.statSync(filePath).mtimeMs > 10000) fs.unlinkSync(filePath);
      } catch {}
    }
  } catch {}
}

export default {
  name: 'song',
  aliases: ['play', 'mp3', 'ytmp3'],
  description: 'Download a song from YouTube by name or link',
  category: 'Downloader',
  ownerOnly: false,

  async execute(kaya, mek, from, args, prefix) {
    const ownerId = kaya.user?.id
      ? kaya.user.id.split(':')[0].replace(/[^0-9]/g, '')
      : '';

    try {
      const query = Array.isArray(args) ? args.join(' ').trim() : String(args || '').trim();

      if (!query) {
        return await kaya.sendMessage(
          from,
          { text: usageBox(prefix, 'song', '<song name or YouTube link>') },
          { quoted: mek }
        );
      }

      const video = await resolveVideoInfo(query);
      if (!video?.url) {
        const noResultMsg = getString?.(ownerId, 'songNoResults') || 'No results found.';
        return await kaya.sendMessage(
          from,
          { text: errorBox(noResultMsg) },
          { quoted: mek }
        );
      }

      const title = video.title || 'YouTube Audio';
      const duration = video.timestamp || '—';
      const caption = `🎵 Downloading: *${title}*\n⏱ Duration: ${duration}`;

      if (video.thumbnail && /^https?:\/\//i.test(video.thumbnail)) {
        await kaya.sendMessage(
          from,
          { image: { url: video.thumbnail }, caption },
          { quoted: mek }
        );
      } else {
        await kaya.sendMessage(
          from,
          { text: caption },
          { quoted: mek }
        );
      }

      let audioData;
      let audioBuffer;

      const apiMethods = [
        { name: 'Knight API', method: () => knightSongDownload(video.url) },
        { name: 'Hector', method: () => hectorSongDownload(video.url) },
        { name: 'Prince API', method: () => princeSongDownload(video.url) },
        { name: 'Prexzy', method: () => prexzySongDownload(video.url) },
        { name: 'EliteProTech', method: () => getEliteProTechDownloadByUrl(video.url) },
        { name: 'Yupra', method: () => getYupraDownloadByUrl(video.url) },
        { name: 'Okatsu', method: () => getOkatsuDownloadByUrl(video.url) },
        { name: 'Izumi', method: () => getIzumiDownloadByUrl(video.url) },
      ];

      for (const apiMethod of apiMethods) {
        try {
          audioData = await apiMethod.method();
          const audioUrl =
            audioData?.download ||
            audioData?.audio ||
            audioData?.downloadUrl ||
            audioData?.dl ||
            audioData?.url;

          if (!audioUrl) {
            console.log(`[song] ${apiMethod.name} returned no download URL, trying next...`);
            continue;
          }
          if (isIpLockedCdn(audioUrl)) {
            console.log(`[song] ${apiMethod.name} gave IP-locked CDN URL, trying next...`);
            continue;
          }

          const headers = {
            'User-Agent': UA,
            Accept: '*/*',
            'Accept-Encoding': 'identity',
          };
          if (audioData.referer) headers.Referer = audioData.referer;

          try {
            audioBuffer = await fetchAudioBuffer(audioUrl, headers);
            if (!audioBuffer?.length || !detectAudioFormat(audioBuffer)) {
              console.log(`[song] ${apiMethod.name} returned non-audio, trying next...`);
              audioBuffer = null;
              continue;
            }
            console.log(`[song] OK via ${apiMethod.name} (${audioBuffer.length} bytes)`);
            break;
          } catch (downloadErr) {
            console.log(
              `[song] Download failed from ${apiMethod.name}:`,
              downloadErr?.response?.status || downloadErr?.code || downloadErr?.message
            );
          }
        } catch (apiErr) {
          console.log(`[song] ${apiMethod.name} API failed:`, apiErr?.message || apiErr);
        }
      }

      if (!audioBuffer?.length) {
        throw new Error('All download sources failed. The content may be unavailable or blocked.');
      }

      const detected = detectAudioFormat(audioBuffer);
      let finalBuffer = audioBuffer;
      const finalExtension = 'mp3';

      if (detected.ext !== 'mp3') {
        finalBuffer = await toAudio(audioBuffer, detected.ext);
        if (!finalBuffer?.length) {
          throw new Error(`Failed to convert ${detected.name} to MP3`);
        }
      }

      const safeTitle = (audioData?.title || title).replace(/[^\w\s-]/g, '').trim() || 'song';

      await kaya.sendMessage(
        from,
        {
          audio: finalBuffer,
          mimetype: 'audio/mpeg',
          fileName: `${safeTitle}.${finalExtension}`,
          ptt: false,
        },
        { quoted: mek }
      );

      cleanupTempAudioFiles();
    } catch (err) {
      console.error('❌ song.js error:', err);

      let errorMessage =
        getString?.(ownerId, 'songError') || 'Failed to download song.';

      if (err?.message?.includes('All download sources failed')) {
        errorMessage =
          getString?.(ownerId, 'songAllFailed') ||
          'All download sources failed. The content may be unavailable or blocked.';
      } else if (err?.message?.includes('blocked') || err?.response?.status === 451) {
        errorMessage =
          getString?.(ownerId, 'songBlocked') ||
          'Download blocked or unavailable in your region.';
      }

      return await kaya.sendMessage(
        from,
        { text: errorBox(errorMessage) },
        { quoted: mek }
      );
    }
  }
};
