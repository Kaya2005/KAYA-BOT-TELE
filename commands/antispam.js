
// ==========================================
// KAYA-MD — ANTISPAM
// REPLY SYSTEM + DELETE / WARN / KICK
// ==========================================

import { getSetting, setSetting } from '../setting.js';
import checkAdminOrOwner from '../setting/checkAdminOrOwner.js';
import { boxMessage, errorBox, successBox } from '../setting/theme.js';

const delay = (ms) => new Promise(resolve => setTimeout(resolve, ms));

const MESSAGE_LIMIT = 8;
const TIME_WINDOW = 5000;
const MAX_WARNINGS = 3;

// ==========================================
// REPLY MANAGER
// ==========================================

const pending = new Map();
const TTL = 10 * 60 * 1000;

// Remove expired reply sessions.
function prune() {
    const now = Date.now();

    for (const [id, data] of pending) {
        if (data.expires <= now) {
            pending.delete(id);
        }
    }
}

// Get quoted menu message ID.
function getStanzaId(mek) {
    return (
        mek?.msg?.contextInfo?.stanzaId ||
        mek?.message?.extendedTextMessage?.contextInfo?.stanzaId ||
        mek?.message?.imageMessage?.contextInfo?.stanzaId ||
        mek?.message?.videoMessage?.contextInfo?.stanzaId ||
        mek?.message?.interactiveResponseMessage?.contextInfo?.stanzaId ||
        mek?.message?.templateButtonReplyMessage?.contextInfo?.stanzaId ||
        mek?.message?.buttonsResponseMessage?.contextInfo?.stanzaId ||
        mek?.message?.ephemeralMessage?.message?.extendedTextMessage?.contextInfo?.stanzaId ||
        null
    );
}

// ==========================================
// CONFIGURATION
// ==========================================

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
// STATUS
// ==========================================

function getConfig(ownerId, groupId) {
    return getSetting(
        ownerId,
        'antispam',
        { enabled: false, mode: 'delete' },
        groupId
    );
}

function buildStatus(ownerId, groupId) {
    const config = getConfig(ownerId, groupId);

    return (
        `• *Status:* ${config.enabled ? '✅ Enabled' : '❌ Disabled'}\n` +
        `• *Mode:* ${MODE_LABEL[config.mode] || 'Delete messages'}\n` +
        `• *Limit:* ${MESSAGE_LIMIT} messages\n` +
        `• *Interval:* ${TIME_WINDOW / 1000} seconds\n` +
        `• *Max warnings:* ${MAX_WARNINGS}`
    );
}

// ==========================================
// REPLY MENU
// ==========================================

async function sendMenu(kaya, mek, from, ownerId, groupId) {
    prune();

    const content =
        `${buildStatus(ownerId, groupId)}\n\n` +
        `📌 *REPLY OPTIONS*\n\n` +
        `1 ➠ 🗑️ DELETE\n` +
        `2 ➠ ⚠️ WARN\n` +
        `3 ➠ 🚪 KICK\n` +
        `4 ➠ 🔴 OFF\n` +
        `5 ➠ 📊 STATUS\n` +
        `6 ➠ 🔄 RESET WARNINGS\n\n` +
        `Reply with a number to select an option.`;

    const sent = await kaya.sendMessage(from, {
        text: boxMessage('KAYA ANTISPAM', content, '🛡️')
    }, { quoted: mek });

    if (sent?.key?.id) {
        pending.set(sent.key.id, {
            from,
            expires: Date.now() + TTL
        });
    }

    return sent;
}

// ==========================================
// APPLY REPLY SELECTION
// ==========================================

async function applySelection(
    kaya,
    mek,
    from,
    ownerId,
    groupId,
    choice
) {
    // DELETE MODE
    if (choice === '1') {
        setSetting(ownerId, 'antispam', {
            enabled: true,
            mode: 'delete'
        }, groupId);

        return kaya.sendMessage(from, {
            text: successBox(
                `Antispam enabled successfully.\n\n` +
                `• Mode: *${MODE_LABEL.delete}*\n` +
                `• Limit: *${MESSAGE_LIMIT} messages / ${TIME_WINDOW / 1000}s*`
            )
        }, { quoted: mek });
    }

    // WARN MODE
    if (choice === '2') {
        setSetting(ownerId, 'antispam', {
            enabled: true,
            mode: 'warn'
        }, groupId);

        return kaya.sendMessage(from, {
            text: successBox(
                `Antispam enabled successfully.\n\n` +
                `• Mode: *${MODE_LABEL.warn}*\n` +
                `• Limit: *${MESSAGE_LIMIT} messages / ${TIME_WINDOW / 1000}s*\n` +
                `• Remove after: *${MAX_WARNINGS} warnings*`
            )
        }, { quoted: mek });
    }

    // KICK MODE
    if (choice === '3') {
        setSetting(ownerId, 'antispam', {
            enabled: true,
            mode: 'kick'
        }, groupId);

        return kaya.sendMessage(from, {
            text: successBox(
                `Antispam enabled successfully.\n\n` +
                `• Mode: *${MODE_LABEL.kick}*\n` +
                `• Limit: *${MESSAGE_LIMIT} messages / ${TIME_WINDOW / 1000}s*`
            )
        }, { quoted: mek });
    }

    // DISABLE
    if (choice === '4') {
        setSetting(ownerId, 'antispam', {
            enabled: false,
            mode: 'delete'
        }, groupId);

        return kaya.sendMessage(from, {
            text: boxMessage(
                'KAYA ANTISPAM',
                'Protection disabled.',
                '❌'
            )
        }, { quoted: mek });
    }

    // STATUS
    if (choice === '5') {
        return kaya.sendMessage(from, {
            text: boxMessage(
                'ANTISPAM STATUS',
                buildStatus(ownerId, groupId),
                '📊'
            )
        }, { quoted: mek });
    }

    // RESET WARNINGS
    if (choice === '6') {
        global.spamWarnings ??= {};
        global.spamWarnings[from] = {};

        return kaya.sendMessage(from, {
            text: successBox(
                'All antispam warnings have been reset.'
            )
        }, { quoted: mek });
    }

    return false;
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

            // ======================================
            // DIRECT COMMANDS
            // ======================================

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
                        `Antispam enabled successfully.\n\n` +
                        `• Mode: *${MODE_LABEL[mode]}*\n` +
                        `• Limit: *${MESSAGE_LIMIT} messages / ${TIME_WINDOW / 1000}s*`
                    )
                }, { quoted: mek });
            }

            // Disable protection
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

            // Display status
            if (action === 'status') {
                return await kaya.sendMessage(from, {
                    text: boxMessage(
                        'ANTISPAM STATUS',
                        buildStatus(ownerId, groupId),
                        '📊'
                    )
                }, { quoted: mek });
            }

            // Reset warnings
            if (action === 'reset') {
                global.spamWarnings ??= {};
                global.spamWarnings[from] = {};

                return await kaya.sendMessage(from, {
                    text: successBox(
                        'All antispam warnings have been reset.'
                    )
                }, { quoted: mek });
            }

            // Show reply menu
            return await sendMenu(
                kaya,
                mek,
                from,
                ownerId,
                groupId
            );

        } catch (err) {
            console.error('Antispam command error:', err);

            return await kaya.sendMessage(from, {
                text: errorBox('Antispam error.')
            }, { quoted: mek }).catch(() => {});
        }
    },

    // ==========================================
    // UNIVERSAL REPLY HANDLER
    // ==========================================

    async handleReply(kaya, mek, from, body, ownerId) {
        try {
            prune();

            const choice = String(body || '').trim();

            // Only accept the six menu options.
            if (!['1', '2', '3', '4', '5', '6'].includes(choice)) {
                return false;
            }

            const stanzaId = getStanzaId(mek);

            if (!stanzaId) {
                return false;
            }

            const entry = pending.get(stanzaId);

            if (!entry) {
                return false;
            }

            if (entry.expires <= Date.now()) {
                pending.delete(stanzaId);
                return false;
            }

            if (entry.from !== from) {
                return false;
            }

            // ======================================
            // ADMIN / OWNER CHECK
            // ======================================

            const sender =
                mek.sender ||
                mek.key?.participant ||
                mek.key?.remoteJid;

            const status = await checkAdminOrOwner(
                kaya,
                from,
                sender
            );

            const metadata = await kaya.groupMetadata(from).catch(() => null);

            const participant = metadata?.participants?.find(p =>
                p.id === sender ||
                p.phoneNumber === sender ||
                p.lid === sender
            );

            const sudoList = getSetting(ownerId, 'sudo_list', []);

            const isSudo =
                Array.isArray(sudoList) &&
                sudoList.includes(sender);

            const isAuthorized =
                status?.isBotOwner ||
                status?.isAdmin ||
                participant?.admin ||
                participant?.isSuperAdmin ||
                isSudo;

            if (!isAuthorized) {
                return kaya.sendMessage(from, {
                    text: errorBox(
                        '⛔ Only group admins, bot owner or sudo users can use this menu.'
                    )
                }, { quoted: mek });
            }

            // IMPORTANT:
            // Do not delete the menu after a successful selection.
            // The same menu remains usable for 10 minutes.

            const groupId = from.split('@')[0];
            const actualOwnerId = ownerId || getOwnerId(kaya);

            return await applySelection(
                kaya,
                mek,
                from,
                actualOwnerId,
                groupId,
                choice
            );

        } catch (err) {
            console.error('Antispam reply error:', err);
            return false;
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

            const config = getConfig(ownerId, groupId);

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

            // ======================================
            // DELETE MODE
            // ======================================

            if (mode === 'delete') {
                return;
            }

            // ======================================
            // KICK MODE
            // ======================================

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

            // ======================================
            // WARN MODE
            // ======================================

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
