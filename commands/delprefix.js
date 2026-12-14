
// ==================== commands/delprefix.js ====================

import { getSetting, setSetting } from '../setting.js';
import {
    boxMessage,
    errorBox,
    successBox,
    usageBox
} from '../setting/theme.js';
import { getString } from '../setting/language.js';

// ==================== REPLY SYSTEM ====================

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
        mek?.message?.documentMessage?.contextInfo?.stanzaId ||
        mek?.message?.audioMessage?.contextInfo?.stanzaId ||
        mek?.message?.stickerMessage?.contextInfo?.stanzaId ||
        mek?.message?.interactiveResponseMessage?.contextInfo?.stanzaId ||
        mek?.message?.templateButtonReplyMessage?.contextInfo?.stanzaId ||
        mek?.message?.buttonsResponseMessage?.contextInfo?.stanzaId ||
        null
    );
}

// ==================== OWNER ====================

function getOwnerId(kaya) {
    return kaya.user?.id
        ? kaya.user.id.split(':')[0].replace(/[^0-9]/g, '')
        : '';
}

function isBotOwner(kaya, mek, ownerId) {
    if (mek.key?.fromMe === true) return true;

    const sender = mek.sender || '';

    const senderNumber = sender
        .split('@')[0]
        .split(':')[0]
        .replace(/[^0-9]/g, '');

    return Boolean(ownerId && senderNumber === ownerId);
}

// ==================== ACTION MAP ====================

function getAction(rawAction) {
    const actionMap = {
        on: 'on',
        oui: 'on',
        yes: 'on',
        '1': 'on',

        off: 'off',
        non: 'off',
        no: 'off',
        '2': 'off'
    };

    return actionMap[rawAction?.trim().toLowerCase()];
}

// ==================== APPLY ACTION ====================

async function applyAction(kaya, mek, from, action, ownerId) {
    if (action === 'on') {
        await setSetting(ownerId, 'noPrefix', true);

        const successContent =
            `${getString(ownerId, 'delPrefixEnabledMsg')}\n` +
            `${getString(ownerId, 'delPrefixEnabledSub')}`;

        return kaya.sendMessage(from, {
            text: successBox(successContent)
        }, { quoted: mek });
    }

    if (action === 'off') {
        await setSetting(ownerId, 'noPrefix', false);

        const currentPrefix = getSetting(ownerId, 'prefix', '.');

        const successContent =
            `${getString(ownerId, 'delPrefixDisabledMsg')}\n` +
            `${getString(ownerId, 'delPrefixDisabledSub').replace('{prefix}', currentPrefix)}`;

        return kaya.sendMessage(from, {
            text: successBox(successContent)
        }, { quoted: mek });
    }
}

// ==================== COMMAND ====================

export default {
    name: 'delprefix',
    aliases: ['prefixmode', 'noprefix'],
    description: 'Enable or disable prefix requirement',
    category: 'System',
    ownerOnly: true,

    async execute(kaya, mek, from, args, prefix) {
        const ownerId = getOwnerId(kaya);

        try {
            const rawAction = args[0]?.toLowerCase();
            const action = getAction(rawAction);

            // ==================== MENU ====================

            if (!rawAction) {
                prune();

                const currentPrefix = getSetting(ownerId, 'prefix', '.');
                const noPrefix = getSetting(ownerId, 'noPrefix', false);

                const menuContent =
                    `• *${getString(ownerId, 'delPrefixCurrentLabel')} :* \`${currentPrefix}\`\n` +
                    `• *${getString(ownerId, 'delPrefixModeLabel')} :* ${noPrefix ? getString(ownerId, 'mode_on') : getString(ownerId, 'mode_off')}\n\n` +
                    `1. 🟢 ON\n` +
                    `2. 🔴 OFF\n\n` +
                    `Reply with 1 or 2.\n\n` +
                    `• \`${prefix}delprefix on / oui\`\n` +
                    `• \`${prefix}delprefix off / non\``;

                const sent = await kaya.sendMessage(from, {
                    text: boxMessage(
                        getString(ownerId, 'delPrefixMenuTitle'),
                        menuContent,
                        '⚙️'
                    )
                }, { quoted: mek });

                if (sent?.key?.id) {
                    pending.set(sent.key.id, {
                        from,
                        expires: Date.now() + TTL
                    });
                }

                return sent;
            }

            // ==================== INVALID ACTION ====================

            if (!action) {
                return await kaya.sendMessage(from, {
                    text: usageBox(prefix, 'delprefix', '<on|off>')
                }, { quoted: mek });
            }

            // ==================== DIRECT ACTION ====================

            return await applyAction(
                kaya,
                mek,
                from,
                action,
                ownerId
            );

        } catch (err) {
            console.error('Error in delprefix.js:', err);

            return await kaya.sendMessage(from, {
                text: errorBox(
                    `${getString(ownerId, 'delPrefixError')} : ${err.message}`
                )
            }, { quoted: mek });
        }
    },

    // ==================== HANDLE REPLY ====================

    async handleReply(kaya, mek, from, body) {
        try {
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

            const action = getAction(body);

            if (!action) return false;

            const ownerId = getOwnerId(kaya);

            if (!isBotOwner(kaya, mek, ownerId)) {
                return false;
            }

            await applyAction(
                kaya,
                mek,
                from,
                action,
                ownerId
            );

            pending.delete(stanzaId);

            return true;

        } catch (err) {
            console.error('❌ delprefix reply error:', err);
            return false;
        }
    }
};
