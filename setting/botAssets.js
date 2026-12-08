
import fs from 'fs';
import path from 'path';
import { getSetting } from '../setting.js';

// ===================== BOT CORE =====================

export const BOT_VERSION = '4';
export const BOT_SLOGAN = ' `『by ƘƛƳƛ ƁƠƬ』` ';

// Image locale par défaut
const defaultLocalImagePath = path.join(
    process.cwd(),
    'setting',
    'logo.png'
);

const defaultGlobalImage = 'https://files.catbox.moe/73h3u7.png';

export const DEFAULT_BOT_NAME = '𝐊𝐀𝐘𝐀 𝐁𝐎𝐓';

const settingDir = path.join(process.cwd(), 'setting');

if (!fs.existsSync(settingDir)) {
    fs.mkdirSync(settingDir, { recursive: true });
}

/**
 * Nettoie et extrait l'ID unique de l'utilisateur
 */
function cleanId(ownerId) {
    if (!ownerId) return '';

    return String(ownerId)
        .split(':')[0]
        .split('@')[0]
        .replace(/[^0-9]/g, '');
}

/**
 * Retourne le chemin de l'image locale
 */
export function getLocalBotImagePath(ownerId) {
    const cleanOwnerId = cleanId(ownerId);

    if (!cleanOwnerId) {
        return path.join(process.cwd(), 'setting', 'bot.jpg');
    }

    const userDir = path.join(
        '/home/container/Kaya-MD',
        'userall',
        cleanOwnerId
    );

    if (!fs.existsSync(userDir)) {
        fs.mkdirSync(userDir, { recursive: true });
    }

    return path.join(userDir, 'bot.jpg');
}

/**
 * Retourne le nom configuré pour l'utilisateur
 */
export function getBotName(ownerId) {
    const cleanOwnerId = cleanId(ownerId);

    if (!cleanOwnerId) return DEFAULT_BOT_NAME;

    return getSetting(
        cleanOwnerId,
        'botName',
        DEFAULT_BOT_NAME
    );
}

// ===================== PAYLOAD =====================

export function getBotImagePayload(ownerId) {
    const cleanOwnerId = cleanId(ownerId);

    if (cleanOwnerId) {
        const localImage = getLocalBotImagePath(cleanOwnerId);

        // 1. Priorité à l'image locale
        if (fs.existsSync(localImage)) {
            return {
                type: 'buffer',
                value: fs.readFileSync(localImage)
            };
        }

        // 2. Image personnalisée par URL
        const userImageUrl = getSetting(
            cleanOwnerId,
            'userBotImage',
            null
        );

        if (userImageUrl && userImageUrl.startsWith('http')) {
            return {
                type: 'url',
                value: userImageUrl
            };
        }
    }

    // 3. Logo local par défaut
    if (fs.existsSync(defaultLocalImagePath)) {
        return {
            type: 'buffer',
            value: fs.readFileSync(defaultLocalImagePath)
        };
    }

    // 4. Image distante de secours
    return {
        type: 'url',
        value: defaultGlobalImage
    };
}

// ===================== UNIVERSAL IMAGE SENDER =====================

export async function sendWithBotImage(
    kaya,
    chat,
    ownerId,
    content = {},
    options = {}
) {
    const cleanOwnerId = cleanId(ownerId);
    const payload = getBotImagePayload(cleanOwnerId);

    // Envoi avec image locale
    if (payload?.type === 'buffer') {
        try {
            return await kaya.sendMessage(
                chat,
                {
                    image: payload.value,
                    ...content
                },
                options
            );

        } catch (err) {
            console.warn(
                '⚠️ Échec de l’image locale Buffer, tentative avec l’URL fallback'
            );
        }
    }

    // Envoi avec image URL
    if (payload?.type === 'url') {
        try {
            return await kaya.sendMessage(
                chat,
                {
                    image: { url: payload.value },
                    ...content
                },
                options
            );

        } catch (err) {
            console.warn(
                '⚠️ Échec de l’URL d’image, envoi en texte seul'
            );
        }
    }

    // Fallback texte
    if (content.caption) {
        return await kaya.sendMessage(
            chat,
            {
                text: content.caption
            },
            options
        );
    }

    return await kaya.sendMessage(
        chat,
        content,
        options
    );
}

// ===================== MESSAGES =====================

export function connectionMessage(botName = DEFAULT_BOT_NAME) {
    const now = new Date();

    const time = now.toLocaleTimeString('en-GB', {
        hour: '2-digit',
        minute: '2-digit'
    });

    const date = now.toLocaleDateString('en-GB');

    return `
▉ \`${botName}\` ▉
▰▰▰▰▰▰▰▰▰▰▰▰▰
*⏱️ : ${time} • GMT*
*📅 : ${date}*
*🟢 STATUS : CONNECTED*
*🧪 VERSION : v${BOT_VERSION}*
______________________
➠https://t.me/kayatech2
`.trim();
}

export function updateMessage(
    updateData,
    botName = DEFAULT_BOT_NAME
) {
    return `
 \`${botName} UPDATED\`
▰▰▰▰▰▰▰▰▰▰▰▰▰
*📌 Commit :* \`${updateData.commitHash}\`
*💬 Message :* _${updateData.commitMsg}_

*📂 Fichiers modifiés (${updateData.changed?.length || 0}) :*
${updateData.changed && updateData.changed.length
    ? updateData.changed.slice(0, 6).join('\n')
    : '• Fichiers système mis à jour'}

*🟢 STATUS : RUNNING LATEST VERSION*
______________________
➠https://t.me/kayatech2
`.trim();
}
