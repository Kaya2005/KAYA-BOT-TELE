
// ==================== commands/bye.js ====================
// KAYA-MD — BYE
// REPLY SYSTEM
// ====================

import fs from 'fs';
import path from 'path';
import { getContextInfo } from '../setting/contextInfo.js';
import checkAdminOrOwner from '../setting/checkAdminOrOwner.js';
import { getSetting, setSetting } from '../setting.js';

// ==========================================
// SETTINGS
// ==========================================

const byeCache = new Set();
const pending = new Map();
const TTL = 10 * 60 * 1000;

const delayMs = (ms) =>
    new Promise(resolve => setTimeout(resolve, ms));

// ==========================================
// REPLY MANAGER
// ==========================================

function prune() {
    const now = Date.now();

    for (const [key, value] of pending) {
        if (value.expires < now) {
            pending.delete(key);
        }
    }
}

function getStanzaId(mek) {
    return (
        mek?.msg?.contextInfo?.stanzaId ||
        mek?.message?.extendedTextMessage?.contextInfo?.stanzaId ||
        mek?.message?.imageMessage?.contextInfo?.stanzaId ||
        mek?.message?.videoMessage?.contextInfo?.stanzaId ||
        mek?.message?.interactiveResponseMessage?.contextInfo?.stanzaId ||
        mek?.message?.templateButtonReplyMessage?.contextInfo?.stanzaId ||
        mek?.message?.buttonsResponseMessage?.contextInfo?.stanzaId ||
        null
    );
}

// ==========================================
// INITIALIZATION
// ==========================================

async function ensureByeInitialized(ownerId) {
    try {
        const initialized = getSetting(
            ownerId,
            'byeInitialized',
            false
        );

        if (initialized) return;

        await setSetting(ownerId, 'byeInitialized', true);
        await setSetting(ownerId, 'byeAll', 'on');

        console.log(
            `[BYE] Première initialisation pour ${ownerId} : byeAll = ON`
        );

    } catch (e) {
        console.error('[BYE] Initialization error:', e);
    }
}

// ==========================================
// APPLY ACTION
// ==========================================

async function applyAction(kaya, mek, from, action) {
    const ownerId = kaya.user.id.split(':')[0];
    const groupId = from.split('@')[0];

    await ensureByeInitialized(ownerId);

    if (action === 'on') {
        await setSetting(
            ownerId,
            'byeEnabled',
            true,
            groupId
        );

        return kaya.sendMessage(from, {
            text: '✅ Bye message enabled for this group.',
            contextInfo: getContextInfo(mek.sender)
        }, { quoted: mek });
    }

    if (action === 'off') {
        await setSetting(
            ownerId,
            'byeEnabled',
            false,
            groupId
        );

        await setSetting(
            ownerId,
            'byeAll',
            'off'
        );

        return kaya.sendMessage(from, {
            text: '❌ Bye message disabled completely (Local & Global off).',
            contextInfo: getContextInfo(mek.sender)
        }, { quoted: mek });
    }

    if (action === 'all') {
        await setSetting(
            ownerId,
            'byeAll',
            'on'
        );

        return kaya.sendMessage(from, {
            text: '✅ Bye message enabled globally for all your groups.',
            contextInfo: getContextInfo(mek.sender)
        }, { quoted: mek });
    }

    if (action === 'all_off') {
        await setSetting(
            ownerId,
            'byeAll',
            'off'
        );

        return kaya.sendMessage(from, {
            text: '❌ Bye message disabled globally for all your groups.',
            contextInfo: getContextInfo(mek.sender)
        }, { quoted: mek });
    }

    if (action === 'status') {
        const isLocalEnabled = getSetting(
            ownerId,
            'byeEnabled',
            false,
            groupId
        );

        const isAll = getSetting(
            ownerId,
            'byeAll',
            'off'
        );

        const initialized = getSetting(
            ownerId,
            'byeInitialized',
            false
        );

        return kaya.sendMessage(from, {
            text:
`📊 *GOODBYE STATUS*

Local: ${isLocalEnabled ? 'ON' : 'OFF'}
Global (All): ${String(isAll).toUpperCase()}
Initialized: ${initialized ? 'YES' : 'NO'}`,
            contextInfo: getContextInfo(mek.sender)
        }, { quoted: mek });
    }
}

// ==========================================
// COMMAND
// ==========================================

export default {

    name: 'bye',

    alias: [
        'goodbye',
        'aurevoir',
        'leaver'
    ],

    description: 'Manage goodbye messages',

    category: 'Group',

    ownerOnly: true,

    async execute(kaya, mek, from, args, prefix) {
        try {
            const status = await checkAdminOrOwner(
                kaya,
                from,
                mek.sender
            );

            if (!status.isBotOwner) {
                return kaya.sendMessage(from, {
                    text: '❌ Owner Only',
                    contextInfo: getContextInfo(mek.sender)
                }, { quoted: mek });
            }

            const action = args
                .map(a => a.toLowerCase())
                .join(' ');

            // ======================================
            // SHOW REPLY MENU
            // ======================================

            if (!action) {
                const menuContent =
`⚙️ *GOODBYE SETTINGS*

1. 🟢 ON — Enable goodbye messages in this group.
2. 🔴 OFF — Disable goodbye messages.
3. 🌍 ALL ON — Enable goodbye messages in all groups.
4. 🌍 ALL OFF — Disable goodbye messages globally.
5. 📊 STATUS — View current goodbye settings.

💬 *Reply with a number to select an option.*`;

                const sent = await kaya.sendMessage(from, {
                    text: menuContent,
                    contextInfo: getContextInfo(mek.sender)
                }, { quoted: mek });

                if (sent?.key?.id) {
                    prune();

                    pending.set(sent.key.id, {
                        from,
                        requester: mek.sender,
                        expires: Date.now() + TTL
                    });
                }

                return sent;
            }

            // ======================================
            // DIRECT COMMAND
            // ======================================

            const actionMap = {
                on: 'on',
                off: 'off',
                all: 'all',
                'all off': 'all_off',
                status: 'status'
            };

            const selectedAction = actionMap[action];

            if (!selectedAction) {
                return kaya.sendMessage(from, {
                    text:
`⚙️ *GOODBYE SETTINGS*

1. 🟢 ON
2. 🔴 OFF
3. 🌍 ALL ON
4. 🌍 ALL OFF
5. 📊 STATUS

💬 Reply with a number.`
                }, { quoted: mek });
            }

            return await applyAction(
                kaya,
                mek,
                from,
                selectedAction
            );

        } catch (e) {
            console.error('Bye command error:', e);

            return kaya.sendMessage(from, {
                text: '❌ An error occurred while executing Bye.'
            }, { quoted: mek }).catch(() => {});
        }
    },

    // ==========================================
    // HANDLE REPLY
    // ==========================================

    async handleReply(kaya, mek, from, body, ownerId) {
        try {
            const text = String(body || '').trim();

            if (!['1', '2', '3', '4', '5'].includes(text)) {
                return false;
            }

            prune();

            const stanzaId = getStanzaId(mek);
            if (!stanzaId) return false;

            const entry = pending.get(stanzaId);
            if (!entry) return false;

            if (entry.expires < Date.now()) {
                pending.delete(stanzaId);
                return false;
            }

            if (entry.from !== from) return false;

            // ======================================
            // OWNER CHECK
            // ======================================

            const sender = mek.sender;

            const status = await checkAdminOrOwner(
                kaya,
                from,
                sender
            );

            if (!status?.isBotOwner) {
                return true;
            }

            // ======================================
            // APPLY ACTION
            // ======================================

            const actions = {
                '1': 'on',
                '2': 'off',
                '3': 'all',
                '4': 'all_off',
                '5': 'status'
            };

            const action = actions[text];

            // Le menu reste réutilisable pendant 10 minutes.
            return await applyAction(
                kaya,
                mek,
                from,
                action
            );

        } catch (error) {
            console.error('❌ Bye reply error:', error);
            return false;
        }
    },

    // ==========================================
    // PARTICIPANT UPDATE
    // ==========================================

    async participantUpdate(kaya, update) {
        try {
            // Intercepte les départs du groupe
            if (
                update.action !== 'remove' &&
                update.action !== 'leave'
            ) {
                return;
            }

            const from = update.id;

            const groupId = from.split('@')[0];

            const ownerId = kaya.user.id
                .split(':')[0];

            await ensureByeInitialized(ownerId);

            const isAll = getSetting(
                ownerId,
                'byeAll',
                'off'
            );

            let isEnabled = false;

            if (isAll === 'on') {
                isEnabled = true;
            } else {
                isEnabled = getSetting(
                    ownerId,
                    'byeEnabled',
                    false,
                    groupId
                );
            }

            if (!isEnabled) return;

            const metadata = await kaya
                .groupMetadata(from)
                .catch(() => ({}));

            const groupName = metadata.subject || 'this group';

            const memberCount = metadata.participants
                ? metadata.participants.length
                : 0;

            for (const user of update.participants) {
                const userId =
                    typeof user === 'string'
                        ? user
                        : user.id;

                if (!userId) continue;

                if (byeCache.has(userId)) continue;

                byeCache.add(userId);

                setTimeout(() => {
                    byeCache.delete(userId);
                }, 30000);

                const randomDelay =
                    Math.floor(Math.random() * 1000) + 4000;

                await delayMs(randomDelay);

                const userNumber = userId.split('@')[0];
                const userTag = `@${userNumber}`;

                const byeMessage =
`👋 Goodbye from ${groupName} !
▰▰▰▰▰▰▰▰▰▰
➠ ʀᴇᴍᴀɪɴɪɴɢ ᴍᴇᴍʙᴇʀs : ${memberCount}
╭▰▰▰▰▰▰▰◈
┆❏ ᴜsᴇʀ : ${userTag}
╰▰▰▰▰▰▰▰◈
вoт: https://kaya-bot.netlify.app/
`.trim();

                const sendPayload = {
                    mentions: [userId],

                    contextInfo: getContextInfo(
                        ownerId + '@s.whatsapp.net'
                    )
                };

                // Récupérer la photo de profil
                let profilePicUrl = null;

                try {
                    profilePicUrl = await kaya.profilePictureUrl(
                        userId,
                        'image'
                    );
                } catch (err) {
                    // Photo indisponible ou confidentialité activée
                }

                if (profilePicUrl) {
                    sendPayload.image = { url: profilePicUrl };
                    sendPayload.caption = byeMessage;

                } else {
                    // Logo local en remplacement
                    let logoBuffer = null;

                    try {
                        const logoPath = path.join(
                            process.cwd(),
                            'setting',
                            'logo.png'
                        );

                        if (fs.existsSync(logoPath)) {
                            logoBuffer = fs.readFileSync(logoPath);
                        }

                    } catch (logoErr) {
                        console.error(
                            '[BYE] Erreur lecture logo local :',
                            logoErr
                        );
                    }

                    if (logoBuffer) {
                        sendPayload.image = logoBuffer;
                        sendPayload.caption = byeMessage;
                    } else {
                        sendPayload.text = byeMessage;
                    }
                }

                await kaya.sendMessage(from, sendPayload);
            }

        } catch (e) {
            console.error('Bye participantUpdate error:', e);
        }
    }
};
