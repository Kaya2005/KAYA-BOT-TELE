
// ==========================================
// commands/antibot.js
// ANTIBOT - REPLY SYSTEM
// ==========================================

import { getSetting, setSetting } from '../setting.js';
import { boxMessage, errorBox, successBox, usageBox } from '../setting/theme.js';
import { getString } from '../setting/language.js';

// ==========================================
// DELAY FUNCTION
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
// STATUS MANAGER
// ==========================================

function getAntiBotStatus(ownerId, groupId) {
    const isEnabled = getSetting(ownerId, 'antibot', false, groupId);
    const mode = getSetting(ownerId, 'antibotMode', 'warn', groupId);

    return {
        isEnabled,
        mode
    };
}

// ==========================================
// COMMAND
// ==========================================

export default {
    name: 'antibot',
    description: 'Protects groups against automated spam bots.',
    category: 'Group',
    admin: true,
    botAdmin: true,
    group: true,

    async execute(kaya, mek, from, args, prefix) {
        try {
            const groupId = from.split('@')[0];

            const ownerId = kaya.user?.id
                ? kaya.user.id.split(':')[0].replace(/[^0-9]/g, '')
                : '';

            const { isEnabled, mode } = getAntiBotStatus(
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
                    'ANTIBOT SETTINGS',
                    content,
                    '🛡️'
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

            const action = args[0].toLowerCase();

            if (!['on', 'off', 'delete', 'warn', 'kick', 'status'].includes(action)) {
                return await kaya.sendMessage(from, {
                    text: usageBox(prefix, 'antibot', '<on/off/delete/warn/kick/status>')
                }, { quoted: mek });
            }

            if (action === 'status') {
                const content =
                    `• *STATUS :* ${isEnabled ? '🟢 Enabled' : '🔴 Disabled'}\n` +
                    `• *MODE :* ${isEnabled ? mode.toUpperCase() : 'None'}`;

                return await kaya.sendMessage(from, {
                    text: boxMessage('ANTIBOT STATUS', content, '📊')
                }, { quoted: mek });
            }

            if (action === 'off') {
                setSetting(ownerId, 'antibot', false, groupId);

                return await kaya.sendMessage(from, {
                    text: boxMessage(
                        'ANTIBOT',
                        getString(ownerId, 'antiBotOffMsg'),
                        '❌'
                    )
                }, { quoted: mek });
            }

            const newMode = action === 'on' ? 'warn' : action;

            setSetting(ownerId, 'antibot', true, groupId);
            setSetting(ownerId, 'antibotMode', newMode, groupId);

            const translatedMode = getString(
                ownerId,
                `mode_${newMode}`
            );

            const successContent =
                `${getString(ownerId, 'antiBotEnabledWithMode')}\n` +
                `*${translatedMode}*`;

            return await kaya.sendMessage(from, {
                text: successBox(successContent)
            }, { quoted: mek });

        } catch (err) {
            console.error('❌ antibot.js error:', err);

            const ownerId = kaya.user?.id
                ? kaya.user.id.split(':')[0].replace(/[^0-9]/g, '')
                : '';

            return await kaya.sendMessage(from, {
                text: errorBox(getString(ownerId, 'antiBotError'))
            }, { quoted: mek }).catch(() => {});
        }
    },

    // ==========================================
    // UNIVERSAL REPLY HANDLER
    // ==========================================

    async handleReply(kaya, mek, from, body, ownerId) {
        try {
            prune();

            const text = (body || '').trim();

            if (!['1', '2', '3', '4', '5', '6'].includes(text)) {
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

            if (entry.expires < Date.now()) {
                pending.delete(stanzaId);
                return false;
            }

            if (entry.from !== from) {
                return false;
            }

            const groupId = from.split('@')[0];

            const { isEnabled, mode } = getAntiBotStatus(
                ownerId,
                groupId
            );

            // Menu remains usable until TTL expires.

            // ENABLE WARN
            if (text === '1' || text === '3') {
                const newMode = 'warn';

                if (isEnabled && mode === newMode) {
                    await kaya.sendMessage(from, {
                        text: boxMessage(
                            'ANTIBOT',
                            'AntiBot is already enabled in WARN mode.',
                            'ℹ️'
                        )
                    }, { quoted: mek });

                    return true;
                }

                setSetting(ownerId, 'antibot', true, groupId);
                setSetting(ownerId, 'antibotMode', newMode, groupId);

                await kaya.sendMessage(from, {
                    text: successBox(
                        `${getString(ownerId, 'antiBotEnabledWithMode')}\n` +
                        `*${getString(ownerId, 'mode_warn')}*`
                    )
                }, { quoted: mek });

                return true;
            }

            // ENABLE DELETE
            if (text === '2') {
                if (isEnabled && mode === 'delete') {
                    await kaya.sendMessage(from, {
                        text: boxMessage(
                            'ANTIBOT',
                            'AntiBot is already enabled in DELETE mode.',
                            'ℹ️'
                        )
                    }, { quoted: mek });

                    return true;
                }

                setSetting(ownerId, 'antibot', true, groupId);
                setSetting(ownerId, 'antibotMode', 'delete', groupId);

                await kaya.sendMessage(from, {
                    text: successBox(
                        `${getString(ownerId, 'antiBotEnabledWithMode')}\n` +
                        `*${getString(ownerId, 'mode_delete')}*`
                    )
                }, { quoted: mek });

                return true;
            }

            // ENABLE KICK
            if (text === '4') {
                if (isEnabled && mode === 'kick') {
                    await kaya.sendMessage(from, {
                        text: boxMessage(
                            'ANTIBOT',
                            'AntiBot is already enabled in KICK mode.',
                            'ℹ️'
                        )
                    }, { quoted: mek });

                    return true;
                }

                setSetting(ownerId, 'antibot', true, groupId);
                setSetting(ownerId, 'antibotMode', 'kick', groupId);

                await kaya.sendMessage(from, {
                    text: successBox(
                        `${getString(ownerId, 'antiBotEnabledWithMode')}\n` +
                        `*${getString(ownerId, 'mode_kick')}*`
                    )
                }, { quoted: mek });

                return true;
            }

            // DISABLE
            if (text === '5') {
                if (!isEnabled) {
                    await kaya.sendMessage(from, {
                        text: boxMessage(
                            'ANTIBOT',
                            'AntiBot is already disabled.',
                            'ℹ️'
                        )
                    }, { quoted: mek });

                    return true;
                }

                setSetting(ownerId, 'antibot', false, groupId);

                await kaya.sendMessage(from, {
                    text: boxMessage(
                        'ANTIBOT',
                        getString(ownerId, 'antiBotOffMsg'),
                        '❌'
                    )
                }, { quoted: mek });

                return true;
            }

            // REFRESH STATUS
            if (text === '6') {
                const { isEnabled: enabled, mode: currentMode } =
                    getAntiBotStatus(ownerId, groupId);

                const content =
                    `• *STATUS :* ${enabled ? '🟢 Enabled' : '🔴 Disabled'}\n` +
                    `• *MODE :* ${enabled ? currentMode.toUpperCase() : 'None'}`;

                await kaya.sendMessage(from, {
                    text: boxMessage(
                        'ANTIBOT STATUS',
                        content,
                        '📊'
                    )
                }, { quoted: mek });

                return true;
            }

            return false;

        } catch (error) {
            console.error('❌ antibot reply error:', error);
            return false;
        }
    },

    // ==========================================
    // ANTIBOT DETECTION
    // ==========================================

    async detect(kaya, mek, from) {
        try {
            const groupId = from.split('@')[0];

            const ownerId = kaya.user?.id
                ? kaya.user.id.split(':')[0].replace(/[^0-9]/g, '')
                : '';

            const isEnabled = getSetting(
                ownerId,
                'antibot',
                false,
                groupId
            );

            const mode = getSetting(
                ownerId,
                'antibotMode',
                'warn',
                groupId
            );

            const sender = mek.sender;

            if (mek.key.fromMe || !sender || !isEnabled) return;

            const isBotId = /^(3EB0|4EB0|5EB0|6EB0|7EB0)/.test(
                mek.key.id || ''
            );

            const isProtocol =
                mek.message?.protocolMessage ||
                mek.message?.reactionMessage;

            if (isBotId || isProtocol) {

                // DELETE DETECTED MESSAGE
                await delay(500);

                await kaya.sendMessage(from, {
                    delete: mek.key
                }).catch(() => {});

                const metadata = await kaya.groupMetadata(from).catch(() => null);

                const participant = metadata?.participants?.find(
                    p => p.id === sender
                );

                // ADMINS EXEMPT
                if (participant?.admin || participant?.isSuperAdmin) return;

                // ======================================
                // KICK MODE
                // ======================================

                if (mode === 'kick') {
                    await delay(1200);

                    await kaya.groupParticipantsUpdate(
                        from,
                        [sender],
                        'remove'
                    ).catch(() => {});

                    await kaya.sendMessage(from, {
                        text: `🚫 @${sender.split('@')[0]} *${getString(ownerId, 'antiBotKickedMsg')}*`,
                        mentions: [sender]
                    });

                // ======================================
                // WARN MODE
                // ======================================

                } else if (mode === 'warn') {
                    const currentWarns = getSetting(
                        ownerId,
                        `warn_bot_${sender}`,
                        0,
                        groupId
                    );

                    const newWarns = currentWarns + 1;

                    setSetting(
                        ownerId,
                        `warn_bot_${sender}`,
                        newWarns,
                        groupId
                    );

                    // REMOVE AFTER FOUR WARNINGS
                    if (newWarns >= 4) {
                        await delay(1200);

                        await kaya.groupParticipantsUpdate(
                            from,
                            [sender],
                            'remove'
                        ).catch(() => {});

                        await kaya.sendMessage(from, {
                            text: `🚫 @${sender.split('@')[0]} *${getString(ownerId, 'antiBotWarnKickMsg')}*`,
                            mentions: [sender]
                        });

                        setSetting(
                            ownerId,
                            `warn_bot_${sender}`,
                            0,
                            groupId
                        );

                    } else {
                        await kaya.sendMessage(from, {
                            text:
                                `⚠️ *${getString(ownerId, 'antiBotAlertTitle')}*\n` +
                                `• *${getString(ownerId, 'antiBotUserLabel')} :* @${sender.split('@')[0]}\n` +
                                `• *${getString(ownerId, 'antiBotWarnLabel')} :* ${newWarns}/4`,
                            mentions: [sender]
                        });
                    }
                }
            }

        } catch (err) {
            console.error('❌ AntiBot detection error:', err);
        }
    }
};
