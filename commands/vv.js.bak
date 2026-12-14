
// ==================== commands/vv.js ====================

import { downloadContentFromMessage } from '@whiskeysockets/baileys';
import { usageBox, errorBox } from '../setting/theme.js';
import { getString } from '../setting/language.js';

// ==================== MESSAGE WRAPPERS ====================

const WRAPPER_KEYS = [
    'ephemeralMessage',
    'viewOnceMessage',
    'viewOnceMessageV2',
    'viewOnceMessageV2Extension',
    'documentWithCaptionMessage'
];

// ==================== UNWRAP MESSAGE ====================

function unwrapMessage(message) {
    let current = message;
    let depth = 0;

    while (current && depth < 15) {
        depth++;

        let found = false;

        for (const key of WRAPPER_KEYS) {
            if (current[key]?.message) {
                current = current[key].message;
                found = true;
                break;
            }
        }

        if (!found) break;
    }

    return current;
}

// ==================== FIND QUOTED MESSAGE ====================

function findContextInfo(object, depth = 0, visited = new Set()) {
    if (!object || typeof object !== 'object' || depth > 10) {
        return null;
    }

    if (visited.has(object)) return null;
    visited.add(object);

    if (object.contextInfo?.quotedMessage) {
        return object.contextInfo;
    }

    for (const key of WRAPPER_KEYS) {
        const nested = object[key]?.message;

        if (nested) {
            const result = findContextInfo(
                nested,
                depth + 1,
                visited
            );

            if (result) return result;
        }
    }

    return null;
}

function getQuotedMessage(mek) {
    // Message brut transmis par Baileys
    const contextInfo =
        findContextInfo(mek?.message) ||
        findContextInfo(mek?.msg);

    if (contextInfo?.quotedMessage) {
        return contextInfo.quotedMessage;
    }

    // Compatibilité avec le sérialiseur smsg()
    if (mek?.msg?.contextInfo?.quotedMessage) {
        return mek.msg.contextInfo.quotedMessage;
    }

    if (mek?.quoted) {
        return mek.quoted;
    }

    return null;
}

// ==================== EXTRACT MEDIA ====================

function extractMedia(message, depth = 0, visited = new Set()) {
    if (
        !message ||
        typeof message !== 'object' ||
        depth > 15 ||
        visited.has(message)
    ) {
        return null;
    }

    visited.add(message);

    const container = unwrapMessage(message);

    if (!container) return null;

    // Recherche image
    if (container.imageMessage) {
        return {
            mediaMsg: container.imageMessage,
            type: 'image'
        };
    }

    // Recherche vidéo
    if (container.videoMessage) {
        return {
            mediaMsg: container.videoMessage,
            type: 'video'
        };
    }

    // Recherche dans les wrappers
    for (const key of WRAPPER_KEYS) {
        const nested = container[key]?.message;

        if (nested) {
            const result = extractMedia(
                nested,
                depth + 1,
                visited
            );

            if (result) return result;
        }
    }

    return null;
}

// ==================== EXTRACT VIEW ONCE MEDIA ====================

function extractViewOnceMedia(mek) {
    const quoted = getQuotedMessage(mek);

    if (!quoted) return null;

    return extractMedia(quoted);
}

// ==================== STREAM TO BUFFER ====================

async function streamToBuffer(stream) {
    const chunks = [];

    for await (const chunk of stream) {
        chunks.push(
            Buffer.isBuffer(chunk)
                ? chunk
                : Buffer.from(chunk)
        );
    }

    return Buffer.concat(chunks);
}

// ==================== COMMAND ====================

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
            // ==========================
            // GET QUOTED MEDIA
            // ==========================

            const extracted = extractViewOnceMedia(mek);

            if (!extracted) {
                return await kaya.sendMessage(from, {
                    text: usageBox(
                        prefix,
                        'vv',
                        '<reply to view-once media>'
                    )
                }, { quoted: mek });
            }

            const { mediaMsg, type } = extracted;

            // ==========================
            // CHECK MEDIA DATA
            // ==========================

            if (
                !mediaMsg ||
                !mediaMsg.mediaKey ||
                (!mediaMsg.url && !mediaMsg.directPath)
            ) {
                console.error(
                    '[VV DEBUG] Media structure:',
                    JSON.stringify({
                        type,
                        hasUrl: Boolean(mediaMsg?.url),
                        hasDirectPath: Boolean(mediaMsg?.directPath),
                        hasMediaKey: Boolean(mediaMsg?.mediaKey),
                        mimetype: mediaMsg?.mimetype
                    }, null, 2)
                );

                throw new Error(
                    'View-once media is incomplete or unavailable'
                );
            }

            // ==========================
            // DOWNLOAD MEDIA
            // ==========================

            const stream = await downloadContentFromMessage(
                mediaMsg,
                type
            );

            const buffer = await streamToBuffer(stream);

            if (!buffer || buffer.length === 0) {
                throw new Error('Downloaded media is empty');
            }

            // ==========================
            // CAPTION
            // ==========================

            const originalCaption = mediaMsg.caption?.trim();

            const caption = originalCaption
                ? `🔓 *View Once*\n\n${originalCaption}`
                : '🔓 *View Once*';

            // ==========================
            // RESEND IMAGE
            // ==========================

            if (type === 'image') {
                return await kaya.sendMessage(from, {
                    image: buffer,
                    caption
                }, { quoted: mek });
            }

            // ==========================
            // RESEND VIDEO
            // ==========================

            if (type === 'video') {
                return await kaya.sendMessage(from, {
                    video: buffer,
                    caption,
                    mimetype: mediaMsg.mimetype || 'video/mp4'
                }, { quoted: mek });
            }

        } catch (err) {
            console.error('❌ vv.js error:', err);

            let errMsg = 'Unable to retrieve the view-once media.';

            try {
                const translated = getString(ownerId, 'vvError');

                if (translated && translated !== 'vvError') {
                    errMsg = translated;
                }
            } catch {
                // Default error message
            }

            return await kaya.sendMessage(from, {
                text: errorBox(errMsg)
            }, { quoted: mek });
        }
    }
};
