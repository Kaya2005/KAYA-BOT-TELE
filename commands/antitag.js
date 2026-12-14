
// ==========================================
// KAYA-MD — ANTITAG
// REPLY SYSTEM + DELETE / KICK
// ==========================================

import { getSetting, setSetting } from "../setting.js";
import checkAdminOrOwner from "../setting/checkAdminOrOwner.js";
import { boxMessage, errorBox, successBox } from "../setting/theme.js";
import { getString } from "../setting/language.js";

// Fonction de délai pour éviter le comportement robotique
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
// STATUS
// ==========================================

function buildStatus(ownerId, groupId) {
    const isEnabled = getSetting(ownerId, "antitag", false, groupId);
    const mode = getSetting(ownerId, "antitagMode", "delete", groupId);

    const translatedMode = getString(ownerId, `mode_${mode}`);
    const statusValue = isEnabled
        ? getString(ownerId, 'mode_on')
        : getString(ownerId, 'mode_off');

    return !isEnabled
        ? getString(ownerId, 'antiTagDisabledMsg')
        : `• *${getString(ownerId, 'antiTagStatusLabel')} :* ${statusValue}\n• *${getString(ownerId, 'antiTagModeLabel')} :* ${translatedMode}`;
}

// ==========================================
// REPLY MENU
// ==========================================

async function sendMenu(kaya, mek, from, ownerId, groupId, prefix) {
    const menuContent =
        `1. ON — ${getString(ownerId, 'antiTagDefaultDelete')}\n` +
        `2. DELETE — ${getString(ownerId, 'cmd_delete_desc')}\n` +
        `3. KICK — ${getString(ownerId, 'cmd_kick_desc')}\n` +
        `4. OFF — ${getString(ownerId, 'cmd_off_desc')}\n` +
        `5. STATUS — ${getString(ownerId, 'cmd_status_desc')}\n\n` +
        `*Reply with a number.*`;

    const sent = await kaya.sendMessage(from, {
        text: boxMessage(
            getString(ownerId, 'antiTagMenuTitle'),
            menuContent,
            '🛡️'
        )
    }, { quoted: mek });

    pending.set(sent.key.id, {
        ownerId,
        groupId,
        timestamp: Date.now()
    });

    return sent;
}

// ==========================================
// APPLY ACTION
// ==========================================

async function applyAction(kaya, mek, from, ownerId, groupId, action) {

    // STATUS
    if (action === "status") {
        return await kaya.sendMessage(from, {
            text: boxMessage(
                getString(ownerId, 'antiTagStatusTitle'),
                buildStatus(ownerId, groupId),
                '📊'
            )
        }, { quoted: mek });
    }

    // OFF
    if (action === "off") {
        setSetting(ownerId, "antitag", false, groupId);
        setSetting(ownerId, "antitagMode", "off", groupId);

        return await kaya.sendMessage(from, {
            text: boxMessage(
                'anti-tag',
                getString(ownerId, 'antiTagOffMsg'),
                '❌'
            )
        }, { quoted: mek });
    }

    // ON / DELETE / KICK
    const mode = action === "on" ? "delete" : action;

    setSetting(ownerId, "antitag", true, groupId);
    setSetting(ownerId, "antitagMode", mode, groupId);

    const translatedMode = getString(ownerId, `mode_${mode}`);

    const successContent =
        `${getString(ownerId, 'antiTagEnabledWithMode')}\n` +
        `• *${getString(ownerId, 'antiTagModeLabel')} :* ${translatedMode}`;

    return await kaya.sendMessage(from, {
        text: successBox(successContent)
    }, { quoted: mek });
}

// ==========================================
// MAIN COMMAND
// ==========================================

export default {
    name: "antitag",
    description: "🚫 Anti tagall / mentions",
    category: "Group",
    group: true,
    admin: true,
    botAdmin: true,

    async execute(kaya, mek, from, args, prefix) {
        try {
            const rawAction = args[0]?.toLowerCase();
            const groupId = from.split('@')[0];
            const ownerId = getOwnerId(kaya);

            // MAPPING DES COMMANDES FR / EN
            const actionMap = {
                "on": "on",
                "oui": "on",
                "yes": "on",

                "off": "off",
                "non": "off",
                "no": "off",

                "delete": "delete",
                "supprimer": "delete",

                "kick": "kick",
                "expulser": "kick",

                "status": "status",
                "statut": "status"
            };

            const action = actionMap[rawAction];

            // MENU
            if (!action) {
                return await sendMenu(
                    kaya,
                    mek,
                    from,
                    ownerId,
                    groupId,
                    prefix
                );
            }

            return await applyAction(
                kaya,
                mek,
                from,
                ownerId,
                groupId,
                action
            );

        } catch (err) {
            console.error("❌ ANTITAG ERROR:", err);

            const ownerId = getOwnerId(kaya);

            await kaya.sendMessage(from, {
                text: errorBox(getString(ownerId, 'antiTagError'))
            }, { quoted: mek }).catch(() => {});
        }
    },

    // ==========================================
    // HANDLE REPLY
    // ==========================================

    async handleReply(kaya, mek, from, body, ownerId) {
        try {
            prune();

            const stanzaId = getStanzaId(mek);
            if (!stanzaId) return;

            const data = pending.get(stanzaId);
            if (!data) return;

            const groupId = data.groupId;

            // Vérifier que la réponse vient du même groupe
            if (from !== mek.key?.remoteJid || !from.endsWith('@g.us')) return;
            if (groupId !== from.split('@')[0]) return;

            const choice = body?.trim();

            const actionMap = {
                "1": "on",
                "2": "delete",
                "3": "kick",
                "4": "off",
                "5": "status"
            };

            const action = actionMap[choice];
            if (!action) return;

            // Vérification des permissions
            const sender = mek.sender || mek.key?.participant;
            if (!sender) return;

            const status = await checkAdminOrOwner(kaya, from, sender);

            const actualOwnerId = data.ownerId || ownerId || getOwnerId(kaya);

            if (
                !status?.isAdmin &&
                !status?.isBotOwner &&
                !status?.isOwner
            ) {
                return await kaya.sendMessage(from, {
                    text: errorBox(
                        getString(actualOwnerId, 'adminOnly') ||
                        'Only group administrators can use this menu.'
                    )
                }, { quoted: mek });
            }

            // Le menu reste réutilisable pendant 10 minutes.
            return await applyAction(
                kaya,
                mek,
                from,
                data.ownerId,
                groupId,
                action
            );

        } catch (err) {
            console.error("❌ ANTITAG REPLY ERROR:", err?.message || err);
        }
    },

    // ==========================================
    // DETECTION
    // ==========================================

    async detect(kaya, mek, from, body) {
        try {
            const groupId = from.split('@')[0];
            const ownerId = getOwnerId(kaya);

            const isEnabled = getSetting(ownerId, "antitag", false, groupId);

            if (!isEnabled || mek.key.fromMe) return;

            const mode = getSetting(ownerId, "antitagMode", "delete", groupId);

            const isTagAll =
                /@all/i.test(body) ||
                (mek.message?.extendedTextMessage?.contextInfo?.mentionedJid?.length > 0);

            if (!isTagAll) return;

            const status = await checkAdminOrOwner(kaya, from, mek.sender);

            if (status.isAdmin || status.isBotOwner) return;

            // 1. Suppression du message
            await delay(500);

            await kaya.sendMessage(from, {
                delete: mek.key
            }).catch(() => {});

            // 2. KICK si mode kick
            if (mode === "kick") {
                await delay(1000);

                await kaya.groupParticipantsUpdate(
                    from,
                    [mek.sender],
                    "remove"
                ).catch(() => {});

                await kaya.sendMessage(from, {
                    text: `🚫 @${mek.sender.split('@')[0]} *${getString(ownerId, 'antiTagKickedMsg')}*`,
                    mentions: [mek.sender]
                });
            }

        } catch (err) {
            console.error("❌ ANTITAG DETECT ERROR:", err);
        }
    }
};
