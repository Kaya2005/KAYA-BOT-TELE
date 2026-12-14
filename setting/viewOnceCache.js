// ==================== setting/viewOnceCache.js ====================
// Garde en mémoire les médias "vue unique" dès leur réception,
// avant que WhatsApp ne retire les clés de téléchargement.

const cache = new Map();
const MAX_ENTRIES = 300;

const WRAPPERS = [
    'ephemeralMessage',
    'viewOnceMessage',
    'viewOnceMessageV2',
    'viewOnceMessageV2Extension',
    'documentWithCaptionMessage'
];

export function cacheViewOnce(m) {
    try {
        let msg = m?.message;
        let isViewOnce = false;

        for (let i = 0; msg && i < 10; i++) {
            const key = WRAPPERS.find(k => msg[k]?.message);
            if (!key) break;
            if (key.startsWith('viewOnce')) isViewOnce = true;
            msg = msg[key].message;
        }

        if (!msg) return;

        let media = null;
        let type = null;

        if (msg.imageMessage) {
            media = msg.imageMessage;
            type = 'image';
        } else if (msg.videoMessage) {
            media = msg.videoMessage;
            type = 'video';
        }

        if (!media) return;
        if (!(isViewOnce || media.viewOnce)) return;
        if (!media.mediaKey) return;

        const id = m?.key?.id;
        if (!id) return;

        cache.set(id, { mediaMsg: media, type });

        // Limite la taille du cache (supprime le plus ancien)
        if (cache.size > MAX_ENTRIES) {
            cache.delete(cache.keys().next().value);
        }
    } catch {
        // Ne jamais bloquer le traitement des messages
    }
}

export function getViewOnce(id) {
    return id ? cache.get(id) || null : null;
}
