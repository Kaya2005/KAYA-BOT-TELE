
// ==========================================
// KAYA-MD — ANTISTATUS
// Interactive Buttons + Delete / Kick
// ==========================================

import { getSetting, setSetting } from '../setting.js';
import { boxMessage, errorBox, successBox } from '../setting/theme.js';

const delay = (ms) => new Promise(resolve => setTimeout(resolve, ms));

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
// BUTTONS
// ==========================================

function buildButtons(prefix) {
    const c = `${prefix}antistatus`;

    return [{
        name: 'single_select',
        buttonParamsJson: JSON.stringify({
            title: '🛡️ AntiStatus Options',
            sections: [
                {
                    title: 'Protection Mode',
                    rows: [
                        {
                            id: `${c} on`,
                            title: '🟢 ON',
                            description: 'Delete group status mentions'
                        },
                        {
                            id: `${c} kick`,
                            title: '🚪 KICK',
                            description: 'Delete + remove sender'
                        },
                        {
                            id: `${c} off`,
                            title: '🔴 OFF',
                            description: 'Disable protection'
                        }
                    ]
                },
                {
                    title: 'Information',
                    rows: [
                        {
                            id: `${c} status`,
                            title: '📊 STATUS',
                            description: 'View protection status'
                        }
                    ]
                }
            ]
        })
    }];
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
// MENU
// ==========================================

async function sendMenu(kaya, mek, from, ownerId, groupId, prefix) {
    try {
        return await kaya.sendMessage(from, {
            text: boxMessage(
                'KAYA ANTI STATUS',
                buildStatus(ownerId, groupId),
                '🛡️'
            ),
            footer: 'Kaya-MD',
            interactiveButtons: buildButtons(prefix)
        }, { quoted: mek });

    } catch (err) {
        console.error('Antistatus buttons error:', err?.message || err);

        const menu =
            `• ${prefix}antistatus on\n` +
            `• ${prefix}antistatus kick\n` +
            `• ${prefix}antistatus off\n` +
            `• ${prefix}antistatus status`;

        return await kaya.sendMessage(from, {
            text: boxMessage('KAYA ANTI STATUS', menu, '🛡️')
        }, { quoted: mek });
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
                groupId,
                prefix
            );

        } catch (err) {
            console.error('Antistatus error:', err);

            await kaya.sendMessage(from, {
                text: errorBox('Antistatus error.')
            }, { quoted: mek }).catch(() => {});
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

            // Check administrators and bot owner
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
