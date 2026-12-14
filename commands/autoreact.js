
// ==========================================
// KAYA-MD — AUTOREACT
// REPLY SYSTEM
// ==========================================

import { getSetting, setSetting } from '../setting.js';
import { boxMessage, errorBox, successBox } from '../setting/theme.js';
import { getString } from '../setting/language.js';

const RANDOM_EMOJIS = [
    '❤️','😂','🎉','👍','🔥','😮','👏','🎊','🤯','😍',
    '🥰','😎','🤩','💯','✨','🌟','💖','💕','💙','💚',
    '💛','💜','🖤','🤍','🧡','😊','😇','🥳','😋','😜',
    '🤪','🤗','🤭'
];

const getRandomEmoji = () =>
    RANDOM_EMOJIS[Math.floor(Math.random() * RANDOM_EMOJIS.length)];

// ==========================================
// CACHE & DELAY
// ==========================================

const lastReaction = new Map();
const delay = (ms) => new Promise(resolve => setTimeout(resolve, ms));

// ==========================================
// REPLY MANAGER
// ==========================================

const pending = new Map();
const REPLY_TTL = 10 * 60 * 1000;

function prune() {
    const now = Date.now();

    for (const [id, data] of pending.entries()) {
        if (now - data.timestamp > REPLY_TTL) {
            pending.delete(id);
        }
    }
}

function getStanzaId(mek) {
    const msg = mek.message || {};

    return (
        msg.extendedTextMessage?.contextInfo?.stanzaId ||
        msg.imageMessage?.contextInfo?.stanzaId ||
        msg.videoMessage?.contextInfo?.stanzaId ||
        msg.documentMessage?.contextInfo?.stanzaId ||
        msg.stickerMessage?.contextInfo?.stanzaId ||
        msg.ephemeralMessage?.message?.extendedTextMessage?.contextInfo?.stanzaId ||
        msg.viewOnceMessage?.message?.extendedTextMessage?.contextInfo?.stanzaId ||
        msg.viewOnceMessageV2?.message?.extendedTextMessage?.contextInfo?.stanzaId ||
        null
    );
}

// ==========================================
// OWNER
// ==========================================

const getOwnerId = (kaya) =>
    kaya.user?.id
        ? kaya.user.id.split(':')[0].replace(/[^0-9]/g, '')
        : '';

// ==========================================
// STATUS
// ==========================================

function buildStatus(ownerId) {
    const isEnabled = getSetting(ownerId, 'autoreact', false);
    const mode = getSetting(ownerId, 'autoreactMode', 'all');

    const statusValue = isEnabled
        ? `${getString(ownerId, 'mode_on')} ✅`
        : `${getString(ownerId, 'mode_off')} ❌`;

    const translatedMode =
        getString(ownerId, `mode_${mode}`) || mode.toUpperCase();

    return (
        `• *${getString(ownerId, 'autoReactStatusLabel')} :* ${statusValue}\n` +
        `• *${getString(ownerId, 'autoReactModeLabel')} :* ${translatedMode}`
    );
}

// ==========================================
// REPLY MENU
// ==========================================

async function sendMenu(kaya, mek, from, ownerId) {
    const menuContent =
        `1. 🟢 ON — Activate automatic reactions.\n` +
        `   The bot reacts automatically to received messages.\n\n` +

        `2. 🔴 OFF — Disable automatic reactions.\n` +
        `   The bot stops reacting to messages.\n\n` +

        `3. 📊 STATUS — View current settings.\n` +
        `   Displays whether AutoReact is enabled and its mode.\n\n` +

        `4. 👤 PRIVATE — Private chats only.\n` +
        `   The bot reacts only in private conversations.\n\n` +

        `5. 👥 GROUP — Groups only.\n` +
        `   The bot reacts only in group conversations.\n\n` +

        `6. 🌍 ALL — All conversations.\n` +
        `   The bot reacts in private chats and groups.\n\n` +

        `💬 *Reply with the number of your choice.*`;

    const sent = await kaya.sendMessage(from, {
        text: boxMessage(
            getString(ownerId, 'autoReactMenuTitle'),
            menuContent,
            '🎭'
        )
    }, { quoted: mek });

    pending.set(sent.key.id, {
        ownerId,
        requester: mek.sender || mek.key?.participant || mek.key?.remoteJid,
        timestamp: Date.now()
    });

    return sent;
}

// ==========================================
// APPLY ACTION
// ==========================================

async function applyAction(kaya, mek, from, ownerId, action) {

    // ON
    if (action === 'on') {
        setSetting(ownerId, 'autoreact', true);

        return kaya.sendMessage(from, {
            text: successBox(getString(ownerId, 'autoReactEnabledMsg'))
        }, { quoted: mek });
    }

    // OFF
    if (action === 'off') {
        setSetting(ownerId, 'autoreact', false);

        return kaya.sendMessage(from, {
            text: boxMessage(
                'auto-react',
                getString(ownerId, 'autoReactDisabledMsg'),
                '❌'
            )
        }, { quoted: mek });
    }

    // STATUS
    if (action === 'status') {
        return kaya.sendMessage(from, {
            text: boxMessage(
                getString(ownerId, 'autoReactStatusTitle'),
                buildStatus(ownerId),
                '📊'
            )
        }, { quoted: mek });
    }

    // MODE
    if (['private', 'group', 'all'].includes(action)) {
        setSetting(ownerId, 'autoreactMode', action);

        const translatedMode =
            getString(ownerId, `mode_${action}`) || action.toUpperCase();

        return kaya.sendMessage(from, {
            text: successBox(
                `${getString(ownerId, 'autoReactModeSet')}\n*${translatedMode}*`
            )
        }, { quoted: mek });
    }
}

// ==========================================
// MAIN COMMAND
// ==========================================

export default {
    name: 'autoreact',
    category: 'Owner',
    description: 'Configure auto-reaction mode',
    ownerOnly: true,

    async execute(kaya, mek, from, args, prefix) {
        try {
            const ownerId = getOwnerId(kaya);
            const rawAction = args[0]?.toLowerCase();

            // MAPPING FR / EN
            const actionMap = {
                'on': 'on',
                'oui': 'on',
                'yes': 'on',

                'off': 'off',
                'non': 'off',
                'no': 'off',

                'mode': 'mode',

                'status': 'status',
                'statut': 'status'
            };

            const action = actionMap[rawAction];

            // MENU
            if (!action) {
                return await sendMenu(kaya, mek, from, ownerId);
            }

            // MODE DIRECT
            if (action === 'mode') {
                const rawMode = args[1]?.toLowerCase();

                const modeMap = {
                    'private': 'private',
                    'prive': 'private',
                    'privé': 'private',

                    'group': 'group',
                    'groupe': 'group',

                    'all': 'all',
                    'tout': 'all'
                };

                const mode = modeMap[rawMode];

                if (!mode) {
                    return kaya.sendMessage(from, {
                        text: boxMessage(
                            'AUTOREACT MODE',
                            `1. 👤 PRIVATE — Private chats only.\n` +
                            `2. 👥 GROUP — Groups only.\n` +
                            `3. 🌍 ALL — All conversations.\n\n` +
                            `💬 Reply to the main menu or use:\n` +
                            `${prefix}autoreact mode private/group/all`,
                            '🎭'
                        )
                    }, { quoted: mek });
                }

                return await applyAction(kaya, mek, from, ownerId, mode);
            }

            return await applyAction(kaya, mek, from, ownerId, action);

        } catch (err) {
            console.error('❌ autoreact error:', err);

            const ownerId = getOwnerId(kaya);

            await kaya.sendMessage(from, {
                text: errorBox(getString(ownerId, 'autoReactError'))
            }, { quoted: mek }).catch(() => {});
        }
    },

    // ==========================================
    // HANDLE REPLY
    // ==========================================

    async handleReply(kaya, mek, from, body) {
        try {
            prune();

            const stanzaId = getStanzaId(mek);
            if (!stanzaId) return;

            const data = pending.get(stanzaId);
            if (!data) return;

            const sender = mek.sender || mek.key?.participant;

            // Seul le propriétaire qui a ouvert le menu peut répondre
            if (!sender || sender !== data.requester) return;

            const actions = {
                '1': 'on',
                '2': 'off',
                '3': 'status',
                '4': 'private',
                '5': 'group',
                '6': 'all'
            };

            const action = actions[body?.trim()];
            if (!action) return;

            // Le menu reste réutilisable pendant 10 minutes.
            return await applyAction(
                kaya,
                mek,
                from,
                data.ownerId,
                action
            );

        } catch (err) {
            console.error('❌ AutoReact reply error:', err?.message || err);
        }
    },

    // ==========================================
    // LISTEN — AUTOMATIC REACTIONS
    // ==========================================

    async listen(kaya, mek, from) {
        try {
            console.log("📥 [AUTOREACT LOG] Message reçu depuis :", from);

            if (mek.key?.fromMe) {
                console.log("🛑 [AUTOREACT LOG] Message ignoré (provient de moi-même)");
                return;
            }

            const ownerId = getOwnerId(kaya);
            const isEnabled = getSetting(ownerId, 'autoreact', false);

            console.log(
                "⚙️ [AUTOREACT LOG] Statut autoreact :",
                isEnabled,
                "(Owner ID:",
                ownerId,
                ")"
            );

            if (!isEnabled) return;

            // COOLDOWN DE 10 SECONDES PAR CHAT
            const now = Date.now();

            if (lastReaction.has(from) && now - lastReaction.get(from) < 10000) {
                console.log("⏳ [AUTOREACT LOG] Ignoré en raison du cooldown sur :", from);
                return;
            }

            lastReaction.set(from, now);

            const mode = getSetting(ownerId, 'autoreactMode', 'all');
            const isGroup = from.endsWith('@g.us');

            console.log(
                "📊 [AUTOREACT LOG] Mode actuel :",
                mode,
                "| Est un groupe :",
                isGroup
            );

            if (mode === 'private' && isGroup) {
                console.log("🛑 [AUTOREACT LOG] Ignoré (Mode privé actif et chat est un groupe)");
                return;
            }

            if (mode === 'group' && !isGroup) {
                console.log("🛑 [AUTOREACT LOG] Ignoré (Mode groupe actif et chat est privé)");
                return;
            }

            // PETIT DÉLAI ALÉATOIRE
            await delay(Math.floor(Math.random() * 2000) + 1000);

            const emoji = getRandomEmoji();

            await kaya.sendMessage(from, {
                react: {
                    text: emoji,
                    key: mek.key
                }
            });

            console.log(
                "✅ [AUTOREACT LOG] Réaction envoyée avec succès (",
                emoji,
                ") à :",
                from
            );

        } catch (err) {
            console.error('❌ Auto-react listen error:', err);
        }
    }
};
