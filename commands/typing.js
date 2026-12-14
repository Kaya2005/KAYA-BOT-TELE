
 // ==========================================
 // commands/typing.js
 // TYPING - UNIVERSAL REPLY SYSTEM
 // ==========================================

import { getSetting, setSetting } from '../setting.js';
import {
    usageBox,
    successBox,
    errorBox,
    boxMessage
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
        mek?.message?.interactiveResponseMessage?.contextInfo?.stanzaId ||
        mek?.message?.templateButtonReplyMessage?.contextInfo?.stanzaId ||
        mek?.message?.buttonsResponseMessage?.contextInfo?.stanzaId ||
        null
    );
}

// ==================== SETTINGS ====================

function getOwnerId(kaya) {
    return kaya.user?.id
        ? kaya.user.id.split(':')[0].replace(/[^0-9]/g, '')
        : '';
}

// ==================== ACTION MAP ====================

const actionMap = {
    // ON
    on: 'on',
    oui: 'on',
    yes: 'on',
    '1': 'on',

    // OFF
    off: 'off',
    non: 'off',
    no: 'off',
    '0': 'off',
    '2': 'off',

    // STATUS
    status: 'status',
    statut: 'status',
    etat: 'status',
    '3': 'status'
};

function getAction(rawAction) {
    return actionMap[
        String(rawAction || '').trim().toLowerCase()
    ];
}

// ==================== SEND MENU ====================

async function sendMenu(kaya, mek, from, ownerId, prefix) {
    prune();

    const current = Boolean(
        getSetting(ownerId, 'typing', false)
    );

    const statusText = current
        ? getString(ownerId, 'mode_on')
        : getString(ownerId, 'mode_off');

    const content =
        `• TYPING MODE : ${current ? '🟢 ON (ENABLED)' : '🔴 OFF (DISABLED)'}\n\n` +
        `1. 🟢 ON\n` +
        `2. 🔴 OFF\n` +
        `3. 📊 STATUS\n\n` +
        `Reply with 1, 2 or 3.\n\n` +
        `${usageBox(prefix, 'typing', '<on/off/status>')}`;

    const sent = await kaya.sendMessage(from, {
        text: boxMessage(
            getString(ownerId, 'typingMenuTitle'),
            content,
            '⌨️'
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

// ==================== APPLY ACTION ====================

async function applyAction(
    kaya,
    mek,
    from,
    action,
    ownerId,
    prefix
) {
    // ==================== ON ====================

    if (action === 'on') {
        const current = Boolean(
            getSetting(ownerId, 'typing', false)
        );

        if (current) {
            return kaya.sendMessage(from, {
                text: boxMessage(
                    'TYPING',
                    'Typing mode is already enabled.',
                    'ℹ️'
                )
            }, { quoted: mek });
        }

        await setSetting(ownerId, 'typing', true);

        return kaya.sendMessage(from, {
            text: successBox(
                getString(ownerId, 'typingEnabledMsg')
            )
        }, { quoted: mek });
    }

    // ==================== OFF ====================

    if (action === 'off') {
        const current = Boolean(
            getSetting(ownerId, 'typing', false)
        );

        if (!current) {
            return kaya.sendMessage(from, {
                text: boxMessage(
                    'TYPING',
                    'Typing mode is already disabled.',
                    'ℹ️'
                )
            }, { quoted: mek });
        }

        await setSetting(ownerId, 'typing', false);

        return kaya.sendMessage(from, {
            text: successBox(
                getString(ownerId, 'typingDisabledMsg')
            )
        }, { quoted: mek });
    }

    // ==================== STATUS ====================

    if (action === 'status') {
        const current = Boolean(
            getSetting(ownerId, 'typing', false)
        );

        const content =
            `• TYPING MODE : ${current ? '🟢 ON (ENABLED)' : '🔴 OFF (DISABLED)'}`;

        return kaya.sendMessage(from, {
            text: boxMessage(
                'TYPING STATUS',
                content,
                '📊'
            )
        }, { quoted: mek });
    }
}

// ==================== COMMAND ====================

export default {
    name: 'typing',
    description: 'Enable or disable automatic typing mode',
    category: 'Owner',
    ownerOnly: true,

    async execute(kaya, mek, from, args, prefix) {
        const ownerId = getOwnerId(kaya);

        try {
            const rawAction = args[0]?.toLowerCase();

            // ==================== MENU ====================

            if (!rawAction) {
                return await sendMenu(
                    kaya,
                    mek,
                    from,
                    ownerId,
                    prefix
                );
            }

            const action = getAction(rawAction);

            if (!action) {
                return await kaya.sendMessage(from, {
                    text: usageBox(
                        prefix,
                        'typing',
                        '<on/off/status>'
                    )
                }, { quoted: mek });
            }

            // ==================== DIRECT ACTION ====================

            return await applyAction(
                kaya,
                mek,
                from,
                action,
                ownerId,
                prefix
            );

        } catch (err) {
            console.error('❌ typing.js error:', err);

            return await kaya.sendMessage(from, {
                text: errorBox(
                    getString(ownerId, 'typingError')
                )
            }, { quoted: mek });
        }
    },

    // ==================== UNIVERSAL REPLY ====================

    async handleReply(kaya, mek, from, body, ownerId) {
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

            const botOwnerId = getOwnerId(kaya);
            const sender = mek.sender;

            // ==================== OWNER VERIFICATION ====================

            if (!mek.key?.fromMe) {
                if (
                    !sender ||
                    sender.split('@')[0] !== botOwnerId
                ) {
                    return false;
                }
            }

            // ==================== APPLY ACTION ====================

            await applyAction(
                kaya,
                mek,
                from,
                action,
                botOwnerId,
                '.'
            );

            return true;

        } catch (err) {
            console.error('❌ typing reply error:', err);
            return false;
        }
    }
};
