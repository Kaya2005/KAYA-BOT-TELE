
// ==========================================
// KAYA-MD — ANTISTATUS
// REPLY SYSTEM + DELETE / KICK
// ==========================================

import { getSetting, setSetting } from '../setting.js';
import { boxMessage, errorBox, successBox } from '../setting/theme.js';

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
// DETECT GROUP STATUS MENTION
// ==========================================

function isGroupStatusMention(mek) {
    const seen = new Set();

    const scan = (obj, depth = 0) => {
        if (!obj || typeof obj !== 'object' || depth > 4 || seen.has(obj)) {
            return false;
        }

        seen.add(obj);

        for (const k of Object.keys(obj)) {
            if (/statusmention|groupstatus/i.test(k)) {
                return true;
            }

            if (scan(obj[k], depth + 1)) return true;
        }

        return false;
    };

    return scan(mek.message);
}

// ==========================================
// STATUS
// ==========================================

function buildStatus(ownerId, groupId) {
    const enabled = getSetting(
        ownerId,
        'antistatus',
        false,
        groupId
    );

    const mode = getSetting(
        ownerId,
        'antistatusMode',
        'delete',
        groupId
    );

    return enabled
        ? `• *Status:* ✅ Enabled\n• *Mode:* ${mode === 'kick' ? 'Delete + Remove' : 'Delete'}`
        : '• *Status:* ❌ Disabled';
}

// ==========================================
// REPLY MENU
// ==========================================

async function sendMenu(kaya, mek, from, ownerId, groupId) {
    try {
        const sent = await kaya.sendMessage(from, {
            text: boxMessage(
                'KAYA BOT ANTI STATUS',
                `${buildStatus(ownerId, groupId)}\n\n` +
                `*Reply with a number:*\n\n` +
                `1. ON — Delete mentions\n` +
                `2. KICK — Delete + Remove\n` +
                `3. OFF — Disable protection\n` +
                `4. STATUS — View status`,
                '🛡️'
            )
        }, { quoted: mek });

        pending.set(sent.key.id, {
            ownerId,
            groupId,
            timestamp: Date.now()
        });

        return sent;

    } catch (err) {
        console.error('Antistatus menu error:', err?.message || err);
    }
}

// ==========================================
// MAIN COMMAND
// ==========================================

export default {
    name: 'antistatus',
    description: 'Deletes statuses that mention the group',
    category: 'Group',
    group: true,
    admin: true,
    botAdmin: true,

    async execute(kaya, mek, from, args, prefix) {
        try {
            const ownerId = getOwnerId(kaya);
            const groupId = from.split('@')[0];

            const actionMap = {
                on: 'delete',
                yes: 'delete',
                delete: 'delete',
                oui: 'delete',
                supprimer: 'delete',

                kick: 'kick',
                expulser: 'kick',

                off: 'off',
                no: 'off',
                non: 'off',

                status: 'status',
                statut: 'status'
            };

            const action = actionMap[args[0]?.toLowerCase()];

            // STATUS
            if (action === 'status') {
                return await kaya.sendMessage(from, {
                    text: boxMessage(
                        'ANTI STATUS STATUS',
                        buildStatus(ownerId, groupId),
                        '📊'
                    )
                }, { quoted: mek });
            }

            // OFF
            if (action === 'off') {
                setSetting(ownerId, 'antistatus', false, groupId);

                return await kaya.sendMessage(from, {
                    text: boxMessage(
                        'KAYA ANTI STATUS',
                        'Protection disabled.',
                        '❌'
                    )
                }, { quoted: mek });
            }

            // ON / KICK
            if (action === 'delete' || action === 'kick') {
                const mode = action === 'kick' ? 'kick' : 'delete';

                setSetting(ownerId, 'antistatus', true, groupId);
                setSetting(ownerId, 'antistatusMode', mode, groupId);

                return await kaya.sendMessage(from, {
                    text: successBox(
                        `Anti status mention enabled.\n\n• Mode: *${mode === 'kick' ? 'Delete + Remove' : 'Delete'}*`
                    )
                }, { quoted: mek });
            }

            // MENU
            return await sendMenu(
                kaya,
                mek,
                from,
                ownerId,
                groupId
            );

        } catch (err) {
            console.error('Antistatus error:', err);

            await kaya.sendMessage(from, {
                text: errorBox('Antistatus error.')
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

            const choice = body?.trim();

            const actions = {
                '1': 'delete',
                '2': 'kick',
                '3': 'off',
                '4': 'status'
            };

            const action = actions[choice];

            if (!action) return;

            const ownerId = data.ownerId;
            const groupId = data.groupId;

            // STATUS
            if (action === 'status') {
                return await kaya.sendMessage(from, {
                    text: boxMessage(
                        'ANTI STATUS STATUS',
                        buildStatus(ownerId, groupId),
                        '📊'
                    )
                }, { quoted: mek });
            }

            // OFF
            if (action === 'off') {
                setSetting(ownerId, 'antistatus', false, groupId);

                return await kaya.sendMessage(from, {
                    text: boxMessage(
                        'KAYA ANTI STATUS',
                        'Protection disabled.',
                        '❌'
                    )
                }, { quoted: mek });
            }

            // ON / KICK
            if (action === 'delete' || action === 'kick') {
                const mode = action === 'kick' ? 'kick' : 'delete';

                setSetting(ownerId, 'antistatus', true, groupId);
                setSetting(ownerId, 'antistatusMode', mode, groupId);

                return await kaya.sendMessage(from, {
                    text: successBox(
                        `Anti status mention enabled.\n\n• Mode: *${mode === 'kick' ? 'Delete + Remove' : 'Delete'}*`
                    )
                }, { quoted: mek });
            }

        } catch (err) {
            console.error('Antistatus reply error:', err?.message || err);
        }
    },

    // ==========================================
    // DETECTION
    // ==========================================

    async detect(kaya, mek, from, body) {
        try {
            if (!from.endsWith('@g.us') || mek.key?.fromMe) return;

            const ownerId = getOwnerId(kaya);
            const groupId = from.split('@')[0];

            if (!getSetting(ownerId, 'antistatus', false, groupId)) {
                return;
            }

            if (!isGroupStatusMention(mek)) return;

            const sender = mek.sender || mek.key?.participant;

            if (!sender) return;

            // Check administrators
            const metadata = await kaya.groupMetadata(from).catch(() => null);

            const participant = metadata?.participants.find(
                p =>
                    p.id === sender ||
                    p.phoneNumber === sender ||
                    p.lid === sender
            );

            if (participant?.admin || participant?.isAdmin) return;

            await delay(500);

            // Delete offending message
            await kaya.sendMessage(from, {
                delete: mek.key
            }).catch(() => {});

            // Kick mode
            const mode = getSetting(
                ownerId,
                'antistatusMode',
                'delete',
                groupId
            );

            if (mode === 'kick') {
                await delay(1000);

                await kaya.groupParticipantsUpdate(
                    from,
                    [sender],
                    'remove'
                ).catch(() => {});

                await kaya.sendMessage(from, {
                    text: `🚫 @${sender.split('@')[0]} *removed for mentioning the group in a status.*`,
                    mentions: [sender]
                }).catch(() => {});
            }

        } catch (err) {
            console.error(
                'AntiStatus detect error:',
                err?.message || err
            );
        }
    }
};
