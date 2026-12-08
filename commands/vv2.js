// ==================== commands/vv2.js ====================
import { downloadContentFromMessage } from '@whiskeysockets/baileys';
import { usageBox, errorBox, successBox } from '../setting/theme.js';
import { getString } from '../setting/language.js';

function resolveDmJid(mek, from) {
  const key = mek?.key || {};
  const ctx =
    mek?.message?.extendedTextMessage?.contextInfo ||
    mek?.message?.imageMessage?.contextInfo ||
    mek?.message?.videoMessage?.contextInfo ||
    mek?.message?.buttonsResponseMessage?.contextInfo ||
    mek?.message?.listResponseMessage?.contextInfo;

  let jid =
    ctx?.participant ||
    key.participant ||
    (!String(from || '').endsWith('@g.us') ? from : '') ||
    key.remoteJid ||
    '';

  if (String(jid).endsWith('@g.us')) {
    jid = key.participant || '';
  }

  return String(jid).replace(/:\d+@/, '@');
}

function getQuotedContext(mek) {
  return (
    mek?.message?.extendedTextMessage?.contextInfo ||
    mek?.message?.imageMessage?.contextInfo ||
    mek?.message?.videoMessage?.contextInfo ||
    mek?.message?.buttonsResponseMessage?.contextInfo ||
    mek?.message?.listResponseMessage?.contextInfo ||
    null
  );
}

function extractViewOncePayload(quotedMsg) {
  if (!quotedMsg) return { hasViewOnce: false, actualMsg: null, mtype: null };

  const hasViewOnce =
    !!quotedMsg.viewOnceMessageV2 ||
    !!quotedMsg.viewOnceMessageV2Extension ||
    !!quotedMsg.viewOnceMessage ||
    !!quotedMsg.viewOnce ||
    !!quotedMsg?.imageMessage?.viewOnce ||
    !!quotedMsg?.videoMessage?.viewOnce ||
    !!quotedMsg?.audioMessage?.viewOnce;

  if (!hasViewOnce) {
    return { hasViewOnce: false, actualMsg: null, mtype: null };
  }

  let actualMsg = null;
  let mtype = null;

  if (quotedMsg.viewOnceMessageV2Extension?.message) {
    actualMsg = quotedMsg.viewOnceMessageV2Extension.message;
    mtype = Object.keys(actualMsg)[0];
  } else if (quotedMsg.viewOnceMessageV2?.message) {
    actualMsg = quotedMsg.viewOnceMessageV2.message;
    mtype = Object.keys(actualMsg)[0];
  } else if (quotedMsg.viewOnceMessage?.message) {
    actualMsg = quotedMsg.viewOnceMessage.message;
    mtype = Object.keys(actualMsg)[0];
  } else if (quotedMsg.imageMessage?.viewOnce) {
    actualMsg = { imageMessage: quotedMsg.imageMessage };
    mtype = 'imageMessage';
  } else if (quotedMsg.videoMessage?.viewOnce) {
    actualMsg = { videoMessage: quotedMsg.videoMessage };
    mtype = 'videoMessage';
  } else if (quotedMsg.audioMessage?.viewOnce) {
    actualMsg = { audioMessage: quotedMsg.audioMessage };
    mtype = 'audioMessage';
  }

  return { hasViewOnce: true, actualMsg, mtype };
}

async function streamToBuffer(stream) {
  const chunks = [];
  for await (const chunk of stream) {
    chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
  }
  return Buffer.concat(chunks);
}

export default {
  name: 'vv2',
  aliases: ['vvo', 'viewoncedm'],
  description: 'Open a view-once message and send it to your DM',
  category: 'Tools',
  ownerOnly: false,

  async execute(kaya, mek, from, args, prefix) {
    const ownerId = kaya.user?.id
      ? kaya.user.id.split(':')[0].replace(/[^0-9]/g, '')
      : '';

    try {
      const ctx = getQuotedContext(mek);

      if (!ctx?.quotedMessage) {
        return await kaya.sendMessage(
          from,
          { text: usageBox(prefix, 'vv2', '<reply to view-once message>') },
          { quoted: mek }
        );
      }

      const { hasViewOnce, actualMsg, mtype } = extractViewOncePayload(ctx.quotedMessage);

      if (!hasViewOnce) {
        const notVoMsg =
          getString?.(ownerId, 'vvNotViewOnce') || 'This is not a view-once message!';
        return await kaya.sendMessage(
          from,
          { text: errorBox(notVoMsg) },
          { quoted: mek }
        );
      }

      if (!actualMsg || !mtype || !actualMsg[mtype]) {
        const unsupportedMsg =
          getString?.(ownerId, 'vvUnsupported') || 'Unsupported view-once message type.';
        return await kaya.sendMessage(
          from,
          { text: errorBox(unsupportedMsg) },
          { quoted: mek }
        );
      }

      const dest = resolveDmJid(mek, from);
      if (!dest || dest.endsWith('@g.us') || dest.endsWith('@broadcast')) {
        const noDmMsg =
          getString?.(ownerId, 'vvNoDm') || 'Could not find your DM.';
        return await kaya.sendMessage(
          from,
          { text: errorBox(noDmMsg) },
          { quoted: mek }
        );
      }

      const downloadType =
        mtype === 'imageMessage' ? 'image' : mtype === 'videoMessage' ? 'video' : 'audio';

      const mediaStream = await downloadContentFromMessage(actualMsg[mtype], downloadType);
      const buffer = await streamToBuffer(mediaStream);

      const caption = actualMsg[mtype]?.caption || '';
      const payload = /video/.test(mtype)
        ? { video: buffer, caption, mimetype: actualMsg[mtype]?.mimetype || 'video/mp4' }
        : /image/.test(mtype)
          ? { image: buffer, caption, mimetype: actualMsg[mtype]?.mimetype || 'image/jpeg' }
          : { audio: buffer, ptt: true, mimetype: actualMsg[mtype]?.mimetype || 'audio/ogg; codecs=opus' };

      await kaya.sendMessage(dest, payload);

      if (dest !== from) {
        const sentMsg =
          getString?.(ownerId, 'vvSentDm') || 'Sent to your DM.';
        return await kaya.sendMessage(
          from,
          { text: successBox(sentMsg) },
          { quoted: mek }
        );
      }
    } catch (error) {
      console.error('❌ vv2.js error:', error);
      const errMsg =
        getString?.(ownerId, 'vvError') ||
        `Error processing view-once message: ${error?.message || 'Unknown error'}`;
      return await kaya.sendMessage(
        from,
        { text: errorBox(errMsg) },
        { quoted: mek }
      );
    }
  }
};
