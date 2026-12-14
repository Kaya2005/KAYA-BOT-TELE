
// ==========================================
// commands/allprefix.js
// ALL PREFIX - REPLY SYSTEM
// ==========================================

import { getSetting, setSetting } from '../setting.js';
import { getBotName, sendWithBotImage } from '../setting/botAssets.js';
import { boxMessage, errorBox, usageBox } from '../setting/theme.js';
import { getString } from '../setting/language.js';
import checkAdminOrOwner from '../setting/checkAdminOrOwner.js';

// ==========================================
// REPLY MANAGER
// ==========================================

const pending = new Map();
const TTL = 10 * 60 * 1000;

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
// COMMAND
// ==========================================

export default {
    name: 'allprefix',
    description: 'Enable or disable multi-prefix mode.',
    category: 'System',
    ownerOnly: true,

    async execute(kaya, mek, from, args, prefix) {
        try {
            const botId = kaya.user.id.split(':')[0];
            const botName = getBotName(mek.sender);

            const currentState = Boolean(
                getSetting(botId, 'allPrefix', false)
            );

            // ======================================
            // SHOW SETTINGS
            // ======================================

            if (!args[0]) {
                const content =
                    `*BOT :* ${botName}\n\n` +
                    `• *${getString(botId, 'allPrefixCurrentMode')} :* ` +
                    `${currentState
                        ? `✅ ${getString(botId, 'allPrefixEnabled')}`
                        : `❌ ${getString(botId, 'allPrefixDisabled')}`}` +
                    `\n\n` +
                    `*REPLY OPTIONS*\n\n` +
                    `1 ➠ 🟢 Enable\n` +
                    `2 ➠ 🔴 Disable\n\n` +
                    `Reply with 1 or 2.`;

                const caption = boxMessage(
                    getString(botId, 'allPrefixStatusTitle'),
                    content,
                    '⚙️'
                );

                const sent = await sendWithBotImage(
                    kaya,
                    from,
                    botId,
                    { caption },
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

            const option = args[0].toLowerCase();

            let newState;

            if (option === 'on') {
                newState = true;
            } else if (option === 'off') {
                newState = false;
            } else {
                return await kaya.sendMessage(from, {
                    text: usageBox(prefix, 'allprefix', '<on/off>')
                }, { quoted: mek });
            }

            setSetting(botId, 'allPrefix', newState);

            const updateContent =
                `*BOT :* ${botName}\n\n` +
                `• *${getString(botId, 'allPrefixNewMode')} :* ` +
                `${newState
                    ? `✅ ${getString(botId, 'allPrefixMultiActive')}`
                    : `❌ ${getString(botId, 'allPrefixStrictActive')}`}`;

            return await sendWithBotImage(
                kaya,
                from,
                botId,
                {
                    caption: boxMessage(
                        getString(botId, 'allPrefixUpdatedTitle'),
                        updateContent,
                        '✅'
                    )
                },
                { quoted: mek }
            );

        } catch (err) {
            console.error('❌ allprefix.js error:', err);

            const botId = kaya.user?.id
                ? kaya.user.id.split(':')[0]
                : '';

            return await kaya.sendMessage(from, {
                text: errorBox(getString(botId, 'allPrefixError'))
            }, { quoted: mek });
        }
    },

    // ==========================================
    // UNIVERSAL REPLY HANDLER
    // ==========================================

    async handleReply(kaya, mek, from, body, ownerId) {
        try {
            prune();

            const text = (body || '').trim();

            if (!['1', '2'].includes(text)) {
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

            // ======================================
            // OWNER / SUDO CHECK
            // ======================================

            const sender = mek.sender;

            const status = await checkAdminOrOwner(
                kaya,
                from,
                sender
            );

            const sudoList = getSetting(ownerId, 'sudo_list', []);

            const isSudo =
                Array.isArray(sudoList) &&
                sudoList.includes(sender);

            if (!status.isBotOwner && !isSudo) {
                return true;
            }

            // ======================================
            // APPLY SETTINGS
            // ======================================

            const newState = text === '1';

            const currentState = Boolean(
                getSetting(ownerId, 'allPrefix', false)
            );

            // Menu is intentionally NOT deleted here.
            // It remains usable until its TTL expires.

            if (currentState === newState) {
                const sameMessage = newState
                    ? 'Multi-prefix is already enabled.'
                    : 'Multi-prefix is already disabled.';

                await kaya.sendMessage(from, {
                    text: boxMessage('ALL PREFIX', sameMessage, 'ℹ️')
                }, { quoted: mek });

                return true;
            }

            setSetting(ownerId, 'allPrefix', newState);

            const content =
                `*BOT :* ${getBotName(sender)}\n\n` +
                `• *${getString(ownerId, 'allPrefixNewMode')} :* ` +
                `${newState
                    ? `✅ ${getString(ownerId, 'allPrefixMultiActive')}`
                    : `❌ ${getString(ownerId, 'allPrefixStrictActive')}`}`;

            const caption = boxMessage(
                getString(ownerId, 'allPrefixUpdatedTitle'),
                content,
                '✅'
            );

            await sendWithBotImage(
                kaya,
                from,
                ownerId,
                { caption },
                { quoted: mek }
            );

            return true;

        } catch (error) {
            console.error('❌ allprefix reply error:', error);
            return false;
        }
    }
};
