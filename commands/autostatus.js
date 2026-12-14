
// ==================== commands/autostatus.js ====================
// KAYA-MD — AUTOSTATUS
// REPLY SYSTEM
// ====================

import { getSetting, setSetting } from '../setting.js';
import { boxMessage, errorBox, successBox, usageBox } from '../setting/theme.js';
import { getString } from '../setting/language.js';

// ==========================================
// ANTI-BAN
// ==========================================

const userRateLimits = new Map();

const KEY_VIEW = 'autostatus_view';
const KEY_LIKE = 'autostatus_like';
const KEY_EMOJI = 'autostatus_emoji';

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

    const context =
        msg.extendedTextMessage?.contextInfo ||
        msg.imageMessage?.contextInfo ||
        msg.videoMessage?.contextInfo ||
        msg.documentMessage?.contextInfo ||
        msg.stickerMessage?.contextInfo ||
        msg.ephemeralMessage?.message?.extendedTextMessage?.contextInfo ||
        msg.ephemeralMessage?.message?.imageMessage?.contextInfo ||
        msg.viewOnceMessage?.message?.extendedTextMessage?.contextInfo ||
        msg.viewOnceMessage?.message?.imageMessage?.contextInfo ||
        msg.viewOnceMessageV2?.message?.extendedTextMessage?.contextInfo ||
        msg.viewOnceMessageV2?.message?.imageMessage?.contextInfo;

    return context?.stanzaId || null;
}

// ==========================================
// OWNER
// ==========================================

const getOwnerId = (kaya) =>
    kaya.user?.id
        ? kaya.user.id.split(':')[0].replace(/[^0-9]/g, '')
        : '';

// ==========================================
// READ SETTINGS
// ==========================================

const readState = (ownerId) => {
    const view = getSetting(ownerId, KEY_VIEW, false);
    const like = getSetting(ownerId, KEY_LIKE, false);
    const emoji = getSetting(ownerId, KEY_EMOJI, '💚');

    return {
        autoView: typeof view === 'boolean' ? view : false,
        autoLike: typeof like === 'boolean' ? like : false,
        likeEmoji: typeof emoji === 'string' && emoji.trim()
            ? emoji.trim()
            : '💚'
    };
};

// ==========================================
// STATUS
// ==========================================

function buildStatus(ownerId) {
    const state = readState(ownerId);

    return (
        `• *${getString(ownerId, 'autoStatusViewLabel')} :* ${state.autoView ? '🟢 ON' : '🔴 OFF'}\n` +
        `• *${getString(ownerId, 'autoStatusLikeLabel')} :* ${state.autoLike ? '🟢 ON' : '🔴 OFF'}\n` +
        `• *${getString(ownerId, 'autoStatusEmojiLabel')} :* ${state.likeEmoji}`
    );
}

// ==========================================
// REPLY MENU
// ==========================================

async function sendMenu(kaya, mek, from, ownerId) {
    prune();

    const state = readState(ownerId);

    const menuContent =
        `📊 *CURRENT SETTINGS*\n` +
        `• AutoView: ${state.autoView ? '🟢 ON' : '🔴 OFF'}\n` +
        `• AutoLike: ${state.autoLike ? '🟢 ON' : '🔴 OFF'}\n` +
        `• Emoji: ${state.likeEmoji}\n\n` +

        `1. 🟢 ON — Activate AutoView and AutoLike.\n` +
        `   Automatically views and reacts to statuses.\n\n` +

        `2. 🔴 OFF — Disable both functions.\n` +
        `   Stops automatic viewing and reactions.\n\n` +

        `3. 👁️ VIEW ON — Enable AutoView.\n` +
        `   Automatically views received statuses.\n\n` +

        `4. 🚫 VIEW OFF — Disable AutoView.\n` +
        `   Stops automatically viewing statuses.\n\n` +

        `5. ❤️ LIKE ON — Enable AutoLike.\n` +
        `   Automatically reacts to received statuses.\n\n` +

        `6. 💔 LIKE OFF — Disable AutoLike.\n` +
        `   Stops automatic status reactions.\n\n` +

        `7. 📊 STATUS — View your settings.\n` +
        `   Displays the current AutoStatus configuration.\n\n` +

        `8. 🎨 EMOJI — Change reaction emoji.\n` +
        `   Choose the emoji used to react to statuses.\n\n` +

        `💬 *Reply with the number of your choice.*`;

    const sent = await kaya.sendMessage(from, {
        text: boxMessage(
            getString(ownerId, 'autoStatusMenuTitle'),
            menuContent,
            '📊'
        )
    }, { quoted: mek });

    pending.set(sent.key.id, {
        ownerId,
        requester: mek.sender || mek.key?.participant || from,
        timestamp: Date.now()
    });

    return sent;
}

// ==========================================
// APPLY ACTION
// ==========================================

async function applyAction(kaya, mek, from, ownerId, action) {

    if (action === 'on') {
        setSetting(ownerId, KEY_VIEW, true);
        setSetting(ownerId, KEY_LIKE, true);

        const state = readState(ownerId);

        const successContent =
            `${getString(ownerId, 'autoStatusEnabledMsg')}\n` +
            `• *${getString(ownerId, 'autoStatusEmojiLabel')} :* ${state.likeEmoji}`;

        return kaya.sendMessage(from, {
            text: successBox(successContent)
        }, { quoted: mek });
    }

    if (action === 'off') {
        setSetting(ownerId, KEY_VIEW, false);
        setSetting(ownerId, KEY_LIKE, false);

        return kaya.sendMessage(from, {
            text: boxMessage(
                'auto-status',
                getString(ownerId, 'autoStatusDisabledMsg'),
                '❌'
            )
        }, { quoted: mek });
    }

    if (action === 'view_on' || action === 'view_off') {
        const enabled = action === 'view_on';

        setSetting(ownerId, KEY_VIEW, enabled);

        const viewText =
            `${getString(ownerId, 'autoStatusViewMsg')} ` +
            `${enabled ? getString(ownerId, 'mode_on') : getString(ownerId, 'mode_off')}.`;

        return kaya.sendMessage(from, {
            text: boxMessage('auto-status', viewText, '👁️')
        }, { quoted: mek });
    }

    if (action === 'like_on' || action === 'like_off') {
        const enabled = action === 'like_on';

        setSetting(ownerId, KEY_LIKE, enabled);

        const likeText =
            `${getString(ownerId, 'autoStatusLikeMsg')} ` +
            `${enabled ? getString(ownerId, 'mode_on') : getString(ownerId, 'mode_off')}.`;

        return kaya.sendMessage(from, {
            text: boxMessage('auto-status', likeText, '❤️')
        }, { quoted: mek });
    }

    if (action === 'status') {
        return kaya.sendMessage(from, {
            text: boxMessage(
                getString(ownerId, 'autoStatusMenuTitle'),
                buildStatus(ownerId),
                '📊'
            )
        }, { quoted: mek });
    }
}

// ==========================================
// MAIN COMMAND
// ==========================================

export default {
    name: 'autostatus',
    aliases: ['statusauto', 'autostory'],
    description: '🤖 Auto view et auto like des statuts WhatsApp',
    category: 'Owner',
    ownerOnly: true,

    async execute(kaya, mek, from, args, prefix) {
        try {
            const ownerId = getOwnerId(kaya);
            const rawSub = String(args[0] || '').toLowerCase();

            const subMap = {
                on: 'on',
                oui: 'on',
                yes: 'on',
                off: 'off',
                non: 'off',
                no: 'off',
                view: 'view',
                vu: 'view',
                vue: 'view',
                like: 'like',
                jaime: 'like',
                "j'aime": 'like',
                emoji: 'emoji',
                status: 'status',
                statut: 'status'
            };

            const sub = subMap[rawSub] || rawSub;

            if (!rawSub) {
                return await sendMenu(kaya, mek, from, ownerId);
            }

            if (sub === 'on' || sub === 'off' || sub === 'status') {
                return await applyAction(kaya, mek, from, ownerId, sub);
            }

            if (sub === 'view' || sub === 'like') {
                const rawNext = String(args[1] || '').toLowerCase();

                const nextMap = sub === 'view'
                    ? {
                        on: 'view_on',
                        oui: 'view_on',
                        yes: 'view_on',
                        off: 'view_off',
                        non: 'view_off',
                        no: 'view_off'
                    }
                    : {
                        on: 'like_on',
                        oui: 'like_on',
                        yes: 'like_on',
                        off: 'like_off',
                        non: 'like_off',
                        no: 'like_off'
                    };

                const action = nextMap[rawNext];

                if (!action) {
                    return kaya.sendMessage(from, {
                        text: usageBox(prefix, `autostatus ${sub}`, '<on|off>')
                    }, { quoted: mek });
                }

                return await applyAction(kaya, mek, from, ownerId, action);
            }

            if (sub === 'emoji') {
                const emoji = args.slice(1).join(' ').trim();

                if (!emoji) {
                    return kaya.sendMessage(from, {
                        text: usageBox(prefix, 'autostatus emoji', '💚')
                    }, { quoted: mek });
                }

                setSetting(ownerId, KEY_EMOJI, emoji);

                return kaya.sendMessage(from, {
                    text: successBox(
                        `${getString(ownerId, 'autoStatusEmojiSet')} ${emoji}`
                    )
                }, { quoted: mek });
            }

            const emoji = String(args[0] || '').trim();

            if (emoji) {
                setSetting(ownerId, KEY_EMOJI, emoji);

                return kaya.sendMessage(from, {
                    text: successBox(
                        `${getString(ownerId, 'autoStatusEmojiSet')} ${emoji}`
                    )
                }, { quoted: mek });
            }

        } catch (err) {
            console.error('❌ AutoStatus error:', err);

            const ownerId = getOwnerId(kaya);

            await kaya.sendMessage(from, {
                text: errorBox(
                    `${getString(ownerId, 'autoStatusError')} : ${err.message}`
                )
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

            const sender = mek.sender || mek.key?.participant || from;

            if (sender !== data.requester) return;

            const choice = String(body || '').trim();
            const ownerId = data.ownerId;

            // EMOJI PERSONALISÉ
            if (data.awaitingEmoji) {
                const emoji = choice;

                if (!emoji || emoji.length > 30) {
                    return kaya.sendMessage(from, {
                        text: errorBox('Please reply with a valid emoji.')
                    }, { quoted: mek });
                }

                setSetting(ownerId, KEY_EMOJI, emoji);

                // Le menu emoji peut être réutilisé jusqu'à expiration.
                return kaya.sendMessage(from, {
                    text: successBox(
                        `${getString(ownerId, 'autoStatusEmojiSet')} ${emoji}`
                    )
                }, { quoted: mek });
            }

            const actions = {
                '1': 'on',
                '2': 'off',
                '3': 'view_on',
                '4': 'view_off',
                '5': 'like_on',
                '6': 'like_off',
                '7': 'status'
            };

            if (choice === '8') {
                const sent = await kaya.sendMessage(from, {
                    text: boxMessage(
                        'AUTOSTATUS EMOJI',
                        `🎨 Reply to this message with the emoji you want to use.\n\n` +
                        `Example: 💚 ❤️ 🔥 😍\n\n` +
                        `⏳ You have 10 minutes.`,
                        '🎭'
                    )
                }, { quoted: mek });

                pending.set(sent.key.id, {
                    ownerId,
                    requester: data.requester,
                    awaitingEmoji: true,
                    timestamp: Date.now()
                });

                return;
            }

            const action = actions[choice];
            if (!action) return;

            return await applyAction(
                kaya,
                mek,
                from,
                ownerId,
                action
            );

        } catch (err) {
            console.error('❌ AutoStatus reply error:', err?.message || err);
        }
    },

    // ==========================================
    // DETECTION — STATUS
    // ==========================================

    async detect(kaya, mek, from) {
        try {
            if (from !== 'status@broadcast' || mek.key.fromMe) return;

            const ownerId = getOwnerId(kaya);
            const participant = mek.key.participant || mek.participant || '';

            if (!ownerId || !participant) return;

            const state = readState(ownerId);

            if (!state.autoView && !state.autoLike) return;

            // ANTI-BAN ISOLÉ PAR UTILISATEUR
            const now = Date.now();

            if (!userRateLimits.has(ownerId)) {
                userRateLimits.set(ownerId, {
                    lastAction: now,
                    count: 0
                });
            }

            const userLimit = userRateLimits.get(ownerId);

            if (now - userLimit.lastAction > 60000) {
                userLimit.count = 0;
                userLimit.lastAction = now;
            }

            if (userLimit.count >= 30) return;

            userLimit.count++;

            const statusKey = {
                remoteJid: 'status@broadcast',
                id: mek.key.id,
                participant,
                fromMe: false
            };

            // AUTO VIEW
            if (state.autoView) {
                try {
                    await kaya.readMessages([statusKey]);
                } catch {}
            }

            // AUTO LIKE
            if (state.autoLike) {
                try {
                    await kaya.sendMessage('status@broadcast', {
                        react: {
                            text: state.likeEmoji,
                            key: statusKey
                        }
                    }, {
                        statusJidList: [participant]
                    });
                } catch {}
            }

        } catch (e) {
            console.error('❌ AutoStatus detect error:', e?.message || e);
        }
    }
};
