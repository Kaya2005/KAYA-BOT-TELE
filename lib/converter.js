// ==================== lib/converter.js ====================
import fs from 'fs';
import path from 'path';
import { spawn } from 'child_process';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

/**
 * Exécute ffmpeg sur un buffer et retourne le buffer converti
 * @param {Buffer} buffer
 * @param {string[]} args
 * @param {string} ext
 * @param {string} ext2
 * @returns {Promise<Buffer>}
 */
function ffmpeg(buffer, args = [], ext = '', ext2 = '') {
  return new Promise(async (resolve, reject) => {
    try {
      const tempDir = path.join(__dirname, '../temp');
      if (!fs.existsSync(tempDir)) {
        fs.mkdirSync(tempDir, { recursive: true });
      }
      const tmp = path.join(tempDir, `${Date.now()}.${ext}`);
      const out = `${tmp}.${ext2}`;
      await fs.promises.writeFile(tmp, buffer);

      spawn('ffmpeg', ['-y', '-i', tmp, ...args, out])
        .on('error', reject)
        .on('close', async (code) => {
          try {
            await fs.promises.unlink(tmp).catch(() => {});
            if (code !== 0) {
              await fs.promises.unlink(out).catch(() => {});
              return reject(new Error(`ffmpeg exited with code ${code}`));
            }
            const result = await fs.promises.readFile(out);
            await fs.promises.unlink(out).catch(() => {});
            resolve(result);
          } catch (e) {
            reject(e);
          }
        });
    } catch (e) {
      reject(e);
    }
  });
}

/**
 * Convert Audio to Playable WhatsApp Audio (MP3)
 * @param {Buffer} buffer Audio Buffer
 * @param {string} ext File Extension
 */
function toAudio(buffer, ext) {
  return ffmpeg(
    buffer,
    ['-vn', '-ac', '2', '-b:a', '128k', '-ar', '44100', '-f', 'mp3'],
    ext,
    'mp3'
  );
}

/**
 * Convert Audio to Playable WhatsApp PTT (Opus)
 * @param {Buffer} buffer Audio Buffer
 * @param {string} ext File Extension
 */
function toPTT(buffer, ext) {
  return ffmpeg(
    buffer,
    ['-vn', '-c:a', 'libopus', '-b:a', '128k', '-vbr', 'on', '-compression_level', '10'],
    ext,
    'opus'
  );
}

/**
 * Convert Video to Playable WhatsApp Video (MP4)
 * @param {Buffer} buffer Video Buffer
 * @param {string} ext File Extension
 */
function toVideo(buffer, ext) {
  return ffmpeg(
    buffer,
    ['-c:v', 'libx264', '-c:a', 'aac', '-ab', '128k', '-ar', '44100', '-crf', '32', '-preset', 'slow'],
    ext,
    'mp4'
  );
}

export { toAudio, toPTT, toVideo, ffmpeg };
export default { toAudio, toPTT, toVideo, ffmpeg };
