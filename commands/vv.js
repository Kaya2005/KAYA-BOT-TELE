// ==================== commands/vv.js ====================
import { downloadContentFromMessage } from '@whiskeysockets/baileys';
import { usageBox, errorBox } from '../setting/theme.js';
import { getString } from '../setting/language.js';

/**
 * Extrait le média (image ou vidéo) depuis :
 * 1. Le message cité (réponse à une photo/vidéo vue unique ou normale)
 * 2. Ou le message courant si applicable
 */
function extractViewOnceMedia(mek) {
  const quoted = mek?.message?.extendedTextMessage?.contextInfo?.quotedMessage;
  const candidateContainers = [quoted, mek?.message].filter(Boolean);

  for (const container of candidateContainers) {
    // Cas 1 : Wrappers explicites View Once (Baileys v6/v7)
    const voInner =
      container?.viewOnceMessage?.message ||
      container?.viewOnceMessageV2?.message ||
      container?.viewOnceMessageV2Extension?.message;

    if (voInner?.imageMessage) {
      return { mediaMsg: voInner.imageMessage, type: 'image' };
    }
    if (voInner?.videoMessage) {
      return { mediaMsg: voInner.videoMessage, type: 'video' };
    }

    // Cas 2 : Flag viewOnce directement sur imageMessage ou videoMessage
    if (container?.imageMessage?.viewOnce) {
      return { mediaMsg: container.imageMessage, type: 'image' };
    }
    if (container?.videoMessage?.viewOnce) {
      return { mediaMsg: container.videoMessage, type: 'video' };
    }

    // Cas 3 : Fallback si l'utilisateur répond à une image/vidéo classique avec .vv
    if (container?.imageMessage) {
      return { mediaMsg: container.imageMessage, type: 'image' };
    }
    if (container?.videoMessage) {
      return { mediaMsg: container.videoMessage, type: 'video' };
    }
  }

  return null;
}

async function streamToBuffer(stream) {
  const chunks = [];
  for await (const chunk of stream) {
    chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
  }
  return Buffer.concat(chunks);
}

export default {
  name: 'vv',
  aliases: ['viewonce', 'vo'],
  description: 'Open and resend a view-once photo or video',
  category: 'Tools',
  ownerOnly: false,

  async execute(kaya, mek, from, args, prefix) {
    const ownerId = kaya.user?.id
      ? kaya.user.id.split(':')[0].replace(/[^0-9]/g, '')
      : '';

    try {
      const extracted = extractViewOnceMedia(mek);

      if (!extracted) {
        return await kaya.sendMessage(from, {
          text: usageBox(prefix, 'vv', '<reply to view-once media>')
        }, { quoted: mek });
      }

      const { mediaMsg, type } = extracted;
      const stream = await downloadContentFromMessage(mediaMsg, type);
      const buffer = await streamToBuffer(stream);

      const originalCaption = mediaMsg.caption?.trim();
      const caption = originalCaption
        ? `🔓 *View Once*\n\n${originalCaption}`
        : '🔓 *View Once*';

      if (type === 'image') {
        return await kaya.sendMessage(from, {
          image: buffer,
          caption
        }, { quoted: mek });
      }

      if (type === 'video') {
        return await kaya.sendMessage(from, {
          video: buffer,
          caption,
          mimetype: mediaMsg.mimetype || 'video/mp4'
        }, { quoted: mek });
      }

    } catch (err) {
      console.error('❌ vv.js error:', err);
      const errMsg = getString
        ? getString(ownerId, 'vvError')
        : 'Impossible de récupérer le média à vue unique.';

      return await kaya.sendMessage(from, {
        text: errorBox(errMsg || 'Impossible de récupérer le média à vue unique.')
      }, { quoted: mek });
    }
  }
};
