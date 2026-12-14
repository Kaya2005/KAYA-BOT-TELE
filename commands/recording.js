
// ==================== recording.js ====================

import { getBotName } from '../setting/botAssets.js';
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

function getAction(rawAction) {
    const actionMap = {
        on: 'on',
        oui: 'on',
        yes: 'on',
        '1': 'on',

        off: 'off',
        non: 'off',
        no: 'off',
        '2': 'off',

        status: 'status',
        statut: 'status',
        etat: 'status'
    };

    return actionMap[rawAction?.trim().toLowerCase()];
}

// ==================== APPLY ACTION ====================

async function applyAction(kaya, mek, from, action, ownerId) {
    if (action === 'on') {
        await setSetting(ownerId, 'recording', true);

        return kaya.sendMessage(from, {
            text: successBox(
                getString(ownerId, 'recordingEnabledMsg')
            )
        }, { quoted: mek });
    }

    if (action === 'off') {
        await setSetting(ownerId, 'recording', false);

        return kaya.sendMessage(from, {
            text: successBox(
                getString(ownerId, 'recordingDisabledMsg')
            )
        }, { quoted: mek });
    }

    if (action === 'status') {
        const status = getSetting(ownerId, 'recording', false);

        const statusText = status
            ? getString(ownerId, 'mode_on')
            : getString(ownerId, 'mode_off');

        const content =
            `${getString(ownerId, 'recordingStatusLabel')} : ${statusText}`;

        return kaya.sendMessage(from, {
            text: boxMessage(
                getString(ownerId, 'recordingMenuTitle'),
                content,
                '📊'
            )
        }, { quoted: mek });
    }
}

// ==================== COMMAND ====================

export default {
    name: 'recording',
    description: 'Enable or disable automatic recording mode',
    category: 'Owner',
    ownerOnly: true,

    async execute(kaya, mek, from, args, prefix) {
        try {
            const ownerId = getOwnerId(kaya);
            const rawAction = args[0]?.toLowerCase();
            const action = getAction(rawAction);

            // ==================== MENU ====================

            if (!rawAction || !action) {
                prune();

                const usageContent =
                    `${usageBox(prefix, 'recording', '<on/off/status>')}\n\n` +
                    `1. 🟢 ON\n` +
                    `2. 🔴 OFF\n\n` +
                    `Reply with 1 or 2.`;

                const sent = await kaya.sendMessage(from, {
                    text: boxMessage(
                        getString(ownerId, 'recordingMenuTitle'),
                        usageContent,
                        '🎙️'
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

            // ==================== DIRECT ACTION ====================

            await applyAction(
                kaya,
                mek,
                from,
                action,
                ownerId
            );

        } catch (err) {
            console.error('❌ recording.js error:', err);

            const ownerId = getOwnerId(kaya);

            return kaya.sendMessage(from, {
                text: errorBox(
                    getString(ownerId, 'recordingError')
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
            const sender = mek.sender || '';

            // ==================== OWNER VERIFICATION ====================

            if (!mek.key?.fromMe) {
                const senderNumber = sender
                    .split('@')[0]
                    .split(':')[0]
                    .replace(/[^0-9]/g, '');

                if (!senderNumber || senderNumber !== ownerId) {
                    return false;
                }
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
            console.error('❌ recording reply error:', err);
            return false;
        }
    }
};
