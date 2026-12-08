
// ==========================================
// KAYA-MD — ANTISPAM
// Interactive buttons + Delete / Warn / Kick
// ==========================================

import { getSetting, setSetting } from '../setting.js';
import checkAdminOrOwner from '../setting/checkAdminOrOwner.js';
import { boxMessage, errorBox, successBox } from '../setting/theme.js';

const delay = (ms) => new Promise(resolve => setTimeout(resolve, ms));

const MESSAGE_LIMIT = 8;
const TIME_WINDOW = 5000;
const MAX_WARNINGS = 3;

const MODE_LABEL = {
    delete: 'Delete messages',
    warn: 'Delete + Warn',
    kick: 'Delete + Remove'
};

const getOwnerId = (kaya) =>
    kaya.user?.id
        ? kaya.user.id.split(':')[0].replace(/[^0-9]/g, '')
        : '';

// ==========================================
// BUTTONS
// ==========================================

function buildButtons(prefix) {
    const c = `${prefix}antispam`;

    return [{
        name: 'single_select',
        buttonParamsJson: JSON.stringify({
            title: '🛡️ Antispam Options',
            sections: [
                {
                    title: 'Protection Mode',
                    rows: [
                        {
                            id: `${c} on`,
                            title: '🟢 DELETE',
                            description: 'Delete spam messages'
                        },
                        {
                            id: `${c} warn`,
                            title: '⚠️ WARN',
                            description: `Delete + warnings, remove at ${MAX_WARNINGS}`
                        },
                        {
                            id: `${c} kick`,
                            title: '🚪 KICK',
                            description: 'Delete + immediately remove sender'
                        },
                        {
                            id: `${c} off`,
                            title: '🔴 OFF',
                            description: 'Disable antispam'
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
                        },
                        {
                            id: `${c} reset`,
                            title: '🔄 RESET',
                            description: 'Reset all group warnings'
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
    const config = getSetting(
        ownerId,
        'antispam',
        { enabled: false, mode: 'delete' },
        groupId
    );

    let content =
        `• *Status:* ${config.enabled ? '✅ Enabled' : '❌ Disabled'}\n` +
        `• *Mode:* ${MODE_LABEL[config.mode] || 'Delete'}\n` +
        `• *Limit:* ${MESSAGE_LIMIT} messages\n` +
        `• *Interval:* ${TIME_WINDOW / 1000} seconds\n` +
        `• *Max warnings:* ${MAX_WARNINGS}`;

    return content;
}

// ==========================================
// MENU
// ==========================================

async function sendMenu(kaya, mek, from, ownerId, groupId, prefix) {
    const content = buildStatus(ownerId, groupId);

    try {
        return await kaya.sendMessage(from, {
            text: boxMessage('KAYA ANTISPAM', content, '🛡️'),
            footer: 'Kaya-MD',
            interactiveButtons: buildButtons(prefix)
        }, { quoted: mek });

    } catch (err) {
        console.error('Antispam buttons error:', err?.message || err);

        const menu =
            `• ${prefix}antispam on\n` +
            `• ${prefix}antispam warn\n` +
            `• ${prefix}antispam kick\n` +
            `• ${prefix}antispam off\n` +
            `• ${prefix}antispam status\n` +
            `• ${prefix}antispam reset`;

        return await kaya.sendMessage(from, {
            text: boxMessage('KAYA ANTISPAM', menu, '🛡️')
        }, { quoted: mek });
    }
}

// ==========================================
// COMMAND
// ==========================================

export default {
    name: 'antispam',
    description: 'Protects group against spam and message flooding',
    category: 'Group',
    group: true,
    admin: true,
    botAdmin: true,

    async execute(kaya, mek, from, args, prefix) {
        try {
            const ownerId = getOwnerId(kaya);
            const groupId = from.split('@')[0];
            const action = args[0]?.toLowerCase();

            if (['on', 'delete', 'warn', 'kick'].includes(action)) {
                const mode = action === 'on' || action === 'delete'
                    ? 'delete'
                    : action;

                setSetting(ownerId, 'antispam', {
                    enabled: true,
                    mode
                }, groupId);

                return await kaya.sendMessage(from, {
                    text: successBox(
                        `Antispam enabled successfully.\n\n• Mode: *${MODE_LABEL[mode]}*\n• Limit: *${MESSAGE_LIMIT} messages / ${TIME_WINDOW / 1000}s*`
                    )
                }, { quoted: mek });
            }

            if (action === 'off') {
                setSetting(ownerId, 'antispam', {
                    enabled: false,
                    mode: 'delete'
                }, groupId);

                return await kaya.sendMessage(from, {
                    text: boxMessage(
                        'KAYA ANTISPAM',
                        'Protection disabled.',
                        '❌'
                    )
                }, { quoted: mek });
            }

            if (action === 'status') {
                return await kaya.sendMessage(from, {
                    text: boxMessage(
                        'ANTISPAM STATUS',
                        buildStatus(ownerId, groupId),
                        '📊'
                    )
                }, { quoted: mek });
            }

            if (action === 'reset') {
                const key = `${from}`;

                if (global.spamWarnings) {
                    global.spamWarnings[key] = {};
                }

                return await kaya.sendMessage(from, {
                    text: successBox('All antispam warnings have been reset.')
                }, { quoted: mek });
            }

            await sendMenu(
                kaya,
                mek,
                from,
                ownerId,
                groupId,
                prefix
            );

        } catch (err) {
            console.error('Antispam command error:', err);

            await kaya.sendMessage(from, {
                text: errorBox('Antispam error.')
            }, { quoted: mek }).catch(() => {});
        }
    },

    // ==========================================
    // SPAM DETECTION
    // ==========================================

    async detect(kaya, mek, from) {
        try {
            if (!from.endsWith('@g.us')) return;
            if (mek.key?.fromMe) return;

            const ownerId = getOwnerId(kaya);
            const groupId = from.split('@')[0];

            const config = getSetting(
                ownerId,
                'antispam',
                { enabled: false, mode: 'delete' },
                groupId
            );

            if (!config.enabled) return;

            const sender = mek.sender || mek.key?.participant;
            if (!sender) return;

            // Ignore admins and bot owner
            const status = await checkAdminOrOwner(kaya, from, sender);

            if (status.isAdmin || status.isBotOwner) return;

            global.spamTracker ??= {};
            global.spamWarnings ??= {};

            global.spamTracker[from] ??= {};
            global.spamTracker[from][sender] ??= [];

            global.spamWarnings[from] ??= {};

            const now = Date.now();

            // Count messages within the time window
            const tracker = global.spamTracker[from][sender];

            tracker.push(now);

            global.spamTracker[from][sender] = tracker.filter(
                time => now - time <= TIME_WINDOW
            );

            if (global.spamTracker[from][sender].length < MESSAGE_LIMIT) {
                return;
            }

            // Reset tracker immediately to avoid repeated triggers
            global.spamTracker[from][sender] = [];

            // Delete triggering message
            await delay(300);

            await kaya.sendMessage(from, {
                delete: mek.key
            }).catch(() => {});

            const mode = config.mode || 'delete';

            // DELETE MODE
            if (mode === 'delete') {
                return;
            }

            // KICK MODE
            if (mode === 'kick') {
                await delay(1000);

                await kaya.groupParticipantsUpdate(
                    from,
                    [sender],
                    'remove'
                ).catch(() => {});

                await kaya.sendMessage(from, {
                    text: `🚫 @${sender.split('@')[0]} *removed for spamming.*`,
                    mentions: [sender]
                }).catch(() => {});

                return;
            }

            // WARN MODE
            if (mode === 'warn') {
                const warnings = (global.spamWarnings[from][sender] || 0) + 1;

                global.spamWarnings[from][sender] = warnings;

                if (warnings >= MAX_WARNINGS) {
                    global.spamWarnings[from][sender] = 0;

                    await delay(1000);

                    await kaya.groupParticipantsUpdate(
                        from,
                        [sender],
                        'remove'
                    ).catch(() => {});

                    await kaya.sendMessage(from, {
                        text:
                            `🚫 *SPAMMER REMOVED*\n\n` +
                            `• User: @${sender.split('@')[0]}\n` +
                            `• Reason: Maximum warnings reached.`,
                        mentions: [sender]
                    }).catch(() => {});

                } else {
                    await kaya.sendMessage(from, {
                        text:
                            `⚠️ *ANTISPAM WARNING*\n\n` +
                            `• User: @${sender.split('@')[0]}\n` +
                            `• Warning: ${warnings}/${MAX_WARNINGS}\n` +
                            `• Stop sending too many messages.`,
                        mentions: [sender]
                    }).catch(() => {});
                }
            }

        } catch (err) {
            console.error('Antispam detect error:', err?.message || err);
        }
    }
};
