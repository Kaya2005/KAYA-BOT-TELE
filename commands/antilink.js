
// ==========================================
// commands/antilink.js
// ANTILINK - REPLY SYSTEM
// ==========================================

import { getSetting, setSetting } from '../setting.js';
import {
    boxMessage,
    errorBox,
    successBox,
    usageBox
} from '../setting/theme.js';
import { getString } from '../setting/language.js';
import checkAdminOrOwner from '../setting/checkAdminOrOwner.js';

// ==========================================
// DELAY
// ==========================================

const delay = (ms) => new Promise(resolve => setTimeout(resolve, ms));

// ==========================================
// REPLY MANAGER
// ==========================================

const pending = new Map();
const TTL = 10 * 60 * 1000;

// Remove expired reply sessions.
function prune() {
    const now = Date.now();

    for (const [key, value] of pending) {
        if (value.expires < now) {
            pending.delete(key);
        }
    }
}

// Get the ID of the quoted menu message.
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
// ACTION MAPPING
// ==========================================

const actionMap = {
    on: 'on',
    oui: 'on',
    yes: 'on',

    off: 'off',
    non: 'off',
    no: 'off',

    delete: 'delete',
    supprimer: 'delete',

    warn: 'warn',
    avertir: 'warn',

    kick: 'kick',
    expulser: 'kick',

    status: 'status',
    statut: 'status'
};

// ==========================================
// STATUS MANAGER
// ==========================================

function getAntiLinkStatus(ownerId, groupId) {
    const isEnabled = getSetting(
        ownerId,
        'antilink',
        false,
        groupId
    );

    const mode = getSetting(
        ownerId,
        'antiLinkMode',
        'warn',
        groupId
    );

    return {
        isEnabled,
        mode
    };
}

// ==========================================
// COMMAND
// ==========================================

export default {
    name: 'antilink',
    description: 'Protects groups against unwanted links.',
    category: 'Group',
    group: true,
    admin: true,
    botAdmin: true,

    async execute(kaya, mek, from, args, prefix) {
        try {
            const groupId = from.split('@')[0];

            const ownerId = kaya.user?.id
                ? kaya.user.id.split(':')[0].replace(/[^0-9]/g, '')
                : '';

            const { isEnabled, mode } = getAntiLinkStatus(
                ownerId,
                groupId
            );

            // ======================================
            // SHOW SETTINGS
            // ======================================

            if (!args[0]) {
                const content =
                    `• *STATUS :* ${isEnabled ? '🟢 Enabled' : '🔴 Disabled'}\n` +
                    `• *MODE :* ${isEnabled ? mode.toUpperCase() : 'None'}\n\n` +
                    `*REPLY OPTIONS*\n\n` +
                    `1 ➠ 🟢 Enable (WARN)\n` +
                    `2 ➠ 🗑️ DELETE\n` +
                    `3 ➠ ⚠️ WARN\n` +
                    `4 ➠ 🚪 KICK\n` +
                    `5 ➠ 🔴 Disable\n` +
                    `6 ➠ 📊 Refresh status\n\n` +
                    `Reply with a number to select an option.`;

                const caption = boxMessage(
                    getString(ownerId, 'antiLinkMenuTitle'),
                    content,
                    '🔗'
                );

                const sent = await kaya.sendMessage(
                    from,
                    { text: caption },
                    { quoted: mek }
                );

                if (sent?.key?.id) {
                    prune();

                    pending.set(sent.key.id, {
                        from,
                        expires: Date.now() + TTL
                    });
                }

                return sent;
            }

            // ======================================
            // DIRECT COMMAND
            // ======================================

            const rawAction = args[0].toLowerCase();
            const action = actionMap[rawAction];

            if (!action) {
                return await kaya.sendMessage(from, {
                    text: usageBox(
                        prefix,
                        'antilink',
                        '<on/off/delete/warn/kick/status>'
                    )
                }, { quoted: mek });
            }

            // ======================================
            // STATUS
            // ======================================

            if (action === 'status') {
                const content =
                    `• *STATUS :* ${isEnabled ? '🟢 Enabled' : '🔴 Disabled'}\n` +
                    `• *MODE :* ${isEnabled ? mode.toUpperCase() : 'None'}`;

                return await kaya.sendMessage(from, {
                    text: boxMessage(
                        'ANTILINK STATUS',
                        content,
                        '📊'
                    )
                }, { quoted: mek });
            }

            // ======================================
            // DISABLE
            // ======================================

            if (action === 'off') {
                setSetting(ownerId, 'antilink', false, groupId);

                return await kaya.sendMessage(from, {
                    text: boxMessage(
                        'ANTI-LINK',
                        getString(ownerId, 'antiLinkOffMsg'),
                        '❌'
                    )
                }, { quoted: mek });
            }

            // ======================================
            // ENABLE / CHANGE MODE
            // ======================================

            const newMode = action === 'on' ? 'warn' : action;

            setSetting(ownerId, 'antilink', true, groupId);
            setSetting(ownerId, 'antiLinkMode', newMode, groupId);

            const translatedMode = getString(
                ownerId,
                `mode_${newMode}`
            );

            const successContent =
                `${getString(ownerId, 'antiLinkEnabledWithMode')}\n` +
                `*${translatedMode}*`;

            return await kaya.sendMessage(from, {
                text: successBox(successContent)
            }, { quoted: mek });

        } catch (err) {
            console.error('❌ antilink.js error:', err);

            const ownerId = kaya.user?.id
                ? kaya.user.id.split(':')[0].replace(/[^0-9]/g, '')
                : '';

            return await kaya.sendMessage(from, {
                text: errorBox(
                    getString(ownerId, 'antiLinkError')
                )
            }, { quoted: mek }).catch(() => {});
        }
    },

    // ==========================================
    // UNIVERSAL REPLY HANDLER
    // ==========================================

    async handleReply(kaya, mek, from, body, ownerId) {
        try {
            const text = (body || '').trim();

            if (!['1', '2', '3', '4', '5', '6'].includes(text)) {
                return false;
            }

            prune();

            const stanzaId = getStanzaId(mek);

            if (!stanzaId) {
                return false;
            }

            const entry = pending.get(stanzaId);

            if (!entry) {
                return false;
            }

            if (entry.expires < Date.now()) {
                pending.delete(stanzaId);
                return false;
            }

            if (entry.from !== from) {
                return false;
            }

            // ======================================
            // ADMIN / OWNER CHECK
            // ======================================

            const sender = mek.sender;

            const status = await checkAdminOrOwner(
                kaya,
                from,
                sender
            );

            const metadata = await kaya.groupMetadata(from).catch(() => null);

            const participant = metadata?.participants?.find(
                p => p.id === sender
            );

            const sudoList = getSetting(ownerId, 'sudo_list', []);

            const isSudo =
                Array.isArray(sudoList) &&
                sudoList.includes(sender);

            const isAuthorized =
                status?.isBotOwner ||
                participant?.admin ||
                participant?.isSuperAdmin ||
                isSudo;

            if (!isAuthorized) {
                return true;
            }

            // ======================================
            // APPLY SELECTED OPTION
            // ======================================

            const groupId = from.split('@')[0];

            const { isEnabled, mode } = getAntiLinkStatus(
                ownerId,
                groupId
            );

            // Menu remains reusable for 10 minutes.

            // Enable WARN mode.
            if (text === '1' || text === '3') {
                const newMode = 'warn';

                if (isEnabled && mode === newMode) {
                    await kaya.sendMessage(from, {
                        text: boxMessage(
                            'ANTILINK',
                            'AntiLink is already enabled in WARN mode.',
                            'ℹ️'
                        )
                    }, { quoted: mek });

                    return true;
                }

                setSetting(ownerId, 'antilink', true, groupId);
                setSetting(ownerId, 'antiLinkMode', newMode, groupId);

                await kaya.sendMessage(from, {
                    text: successBox(
                        `${getString(ownerId, 'antiLinkEnabledWithMode')}\n` +
                        `*${getString(ownerId, 'mode_warn')}*`
                    )
                }, { quoted: mek });

                return true;
            }

            // Enable DELETE mode.
            if (text === '2') {
                if (isEnabled && mode === 'delete') {
                    await kaya.sendMessage(from, {
                        text: boxMessage(
                            'ANTILINK',
                            'AntiLink is already enabled in DELETE mode.',
                            'ℹ️'
                        )
                    }, { quoted: mek });

                    return true;
                }

                setSetting(ownerId, 'antilink', true, groupId);
                setSetting(ownerId, 'antiLinkMode', 'delete', groupId);

                await kaya.sendMessage(from, {
                    text: successBox(
                        `${getString(ownerId, 'antiLinkEnabledWithMode')}\n` +
                        `*${getString(ownerId, 'mode_delete')}*`
                    )
                }, { quoted: mek });

                return true;
            }

            // Enable KICK mode.
            if (text === '4') {
                if (isEnabled && mode === 'kick') {
                    await kaya.sendMessage(from, {
                        text: boxMessage(
                            'ANTILINK',
                            'AntiLink is already enabled in KICK mode.',
                            'ℹ️'
                        )
                    }, { quoted: mek });

                    return true;
                }

                setSetting(ownerId, 'antilink', true, groupId);
                setSetting(ownerId, 'antiLinkMode', 'kick', groupId);

                await kaya.sendMessage(from, {
                    text: successBox(
                        `${getString(ownerId, 'antiLinkEnabledWithMode')}\n` +
                        `*${getString(ownerId, 'mode_kick')}*`
                    )
                }, { quoted: mek });

                return true;
            }

            // Disable AntiLink.
            if (text === '5') {
                if (!isEnabled) {
                    await kaya.sendMessage(from, {
                        text: boxMessage(
                            'ANTILINK',
                            'AntiLink is already disabled.',
                            'ℹ️'
                        )
                    }, { quoted: mek });

                    return true;
                }

                setSetting(ownerId, 'antilink', false, groupId);

                await kaya.sendMessage(from, {
                    text: boxMessage(
                        'ANTI-LINK',
                        getString(ownerId, 'antiLinkOffMsg'),
                        '❌'
                    )
                }, { quoted: mek });

                return true;
            }

            // Refresh status.
            if (text === '6') {
                const {
                    isEnabled: enabled,
                    mode: currentMode
                } = getAntiLinkStatus(ownerId, groupId);

                const content =
                    `• *STATUS :* ${enabled ? '🟢 Enabled' : '🔴 Disabled'}\n` +
                    `• *MODE :* ${enabled ? currentMode.toUpperCase() : 'None'}`;

                await kaya.sendMessage(from, {
                    text: boxMessage(
                        'ANTILINK STATUS',
                        content,
                        '📊'
                    )
                }, { quoted: mek });

                return true;
            }

            return false;

        } catch (error) {
            console.error('❌ antilink reply error:', error);
            return false;
        }
    },

    // ==========================================
    // ANTILINK DETECTION
    // ==========================================

    async detect(kaya, mek, from, body) {
        try {
            const groupId = from.split('@')[0];

            const ownerId = kaya.user?.id
                ? kaya.user.id.split(':')[0].replace(/[^0-9]/g, '')
                : '';

            const isEnabled = getSetting(
                ownerId,
                'antilink',
                false,
                groupId
            );

            if (!isEnabled || mek.key?.fromMe) return;

            const mode = getSetting(
                ownerId,
                'antiLinkMode',
                'warn',
                groupId
            );

            // Detect common website and WhatsApp invitation links.
            const linkRegex = /(https?:\/\/|www\.|chat\.whatsapp\.com|wa\.me)/i;

            if (!linkRegex.test(body || '')) return;

            const metadata = await kaya.groupMetadata(from).catch(() => null);

            const sender = mek.sender || mek.key?.participant;

            const participant = metadata?.participants?.find(
                p => p.id === sender ||
                     p.phoneNumber === sender ||
                     p.lid === sender
            );

            // Group admins are exempt from AntiLink actions.
            if (participant?.admin || participant?.isSuperAdmin) return;

            // ======================================
            // DELETE LINK
            // ======================================

            await delay(500);

            await kaya.sendMessage(from, {
                delete: mek.key
            }).catch(() => {});

            // ======================================
            // KICK MODE
            // ======================================

            if (mode === 'kick') {
                await delay(1000);

                await kaya.groupParticipantsUpdate(
                    from,
                    [sender],
                    'remove'
                );

            // ======================================
            // WARN MODE
            // ======================================

            } else if (mode === 'warn') {
                const currentWarns = getSetting(
                    ownerId,
                    `warn_${sender}`,
                    0,
                    groupId
                );

                const newWarns = Number(currentWarns) + 1;

                setSetting(
                    ownerId,
                    `warn_${sender}`,
                    newWarns,
                    groupId
                );

                // Remove the user after four warnings.
                if (newWarns >= 4) {
                    await delay(1000);

                    await kaya.groupParticipantsUpdate(
                        from,
                        [sender],
                        'remove'
                    );

                    await kaya.sendMessage(from, {
                        text: `🚫 @${sender.split('@')[0]} *${getString(ownerId, 'antiLinkWarnKickMsg')}*`,
                        mentions: [sender]
                    });

                    setSetting(
                        ownerId,
                        `warn_${sender}`,
                        0,
                        groupId
                    );

                } else {
                    await kaya.sendMessage(from, {
                        text:
                            `⚠️ *${getString(ownerId, 'antiLinkAlertTitle')}*\n` +
                            `• *${getString(ownerId, 'antiLinkUserLabel')} :* @${sender.split('@')[0]}\n` +
                            `• *${getString(ownerId, 'antiLinkWarnLabel')} :* ${newWarns}/4`,
                        mentions: [sender]
                    });
                }
            }

        } catch (err) {
            console.error('❌ AntiLink detection error:', err);
        }
    }
};
