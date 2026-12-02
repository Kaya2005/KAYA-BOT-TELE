// commands/vv.js
// Reply to a view-once photo / video / voice note with .vv to get it as normal media
import { downloadContentFromMessage, getContentType } from '@whiskeysockets/baileys';
import { errorBox } from '../setting/theme.js';

const getOwnerId = (kaya) =>
    kaya.user?.id ? kaya.user.id.split(':')[0].replace(/[^0-9]/g, '') : '';

// Remove the wrappers WhatsApp puts around messages (view once, ephemeral...)
function unwrap(m) {
    for (let i = 0; i < 5; i++) {
        const inner =
            m?.ephemeralMessage?.message ||
            m?.viewOnceMessage?.message ||
            m?.viewOnceMessageV2?.message ||
            m?.viewOnceMessageV2Extension?.message ||
            m?.documentWithCaptionMessage?.message;
        if (!inner) break;
        m = inner;
    }
    return m;
}

// The message the user replied to
function getQuoted(mek) {
    const m = unwrap(mek.message);
    const type = getContentType(m);
    const ctx = m?.[type]?.contextInfo;
    return unwrap(ctx?.quotedMessage);
}

function findMedia(q) {
    if (q?.imageMessage) return { kind: 'image', msg: q.imageMessage };
    if (q?.videoMessage) return { kind: 'video', msg: q.videoMessage };
    if (q?.audioMessage) return { kind: 'audio', msg: q.audioMessage };
    return null;
}

async function download(msg, kind) {
    const stream = await downloadContentFromMessage(msg, kind);
    const chunks = [];
    for await (const chunk of stream) chunks.push(chunk);
    return Buffer.concat(chunks);
}

export default {
    name: 'vv',
    aliases: ['viewonce', 'readviewonce', 'rvo'],
    description: '👁️ Open a view-once photo, video or voice note',
    category: 'Tools',
    ownerOnly: true,

    async execute(kaya, mek, from, args, prefix) {
        try {
            const quoted = getQuoted(mek);
            const media = findMedia(quoted);

            if (!media) {
                return await kaya.sendMessage(from, {
                    text: errorBox(`Reply to a view-once photo, video or voice note with ${prefix}vv\n\nTo receive it in your private chat: ${prefix}vv me`)
                }, { quoted: mek });
            }

            // ".vv me" sends the result to your own private chat instead of the current chat
            const toMe = ['me', 'dm', 'pv'].includes(args[0]?.toLowerCase());
            const target = toMe ? `${getOwnerId(kaya)}@s.whatsapp.net` : from;

            const buffer = await download(media.msg, media.kind);

            if (!buffer.length) {
                return await kaya.sendMessage(from, {
                    text: errorBox('Could not download this media (it may have expired).')
                }, { quoted: mek });
            }

            const caption = media.msg.caption || '';

            if (media.kind === 'image') {
                await kaya.sendMessage(target, { image: buffer, caption }, { quoted: mek });
            } else if (media.kind === 'video') {
                await kaya.sendMessage(target, { video: buffer, caption }, { quoted: mek });
            } else {
                await kaya.sendMessage(target, {
                    audio: buffer,
                    mimetype: media.msg.mimetype || 'audio/ogg; codecs=opus',
                    ptt: Boolean(media.msg.ptt)
                }, { quoted: mek });
            }

        } catch (err) {
            console.error('❌ VV error:', err?.message || err);
            await kaya.sendMessage(from, {
                text: errorBox(`Could not open this media.\n${err?.message || ''}`.trim())
            }, { quoted: mek }).catch(() => {});
        }
    }
};
