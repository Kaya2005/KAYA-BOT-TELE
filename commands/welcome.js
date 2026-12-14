
// ==================== commands/welcome.js ====================

import fs from 'fs';
import path from 'path';
import { getContextInfo } from '../setting/contextInfo.js';
import checkAdminOrOwner from '../setting/checkAdminOrOwner.js';
import { getSetting, setSetting } from '../setting.js';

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

// ==================== CACHE ====================

const welcomeCache = new Set();

const delayMs = ms =>
    new Promise(resolve => setTimeout(resolve, ms));

// ==================== SETTINGS ====================

function getOwnerId(kaya) {
    return kaya.user?.id
        ? kaya.user.id.split(':')[0]
        : '';
}

async function ensureWelcomeInitialized(ownerId) {
    try {
        const initialized = getSetting(
            ownerId,
            'welcomeInitialized',
            false
        );

        if (initialized) {
            return;
        }

        await setSetting(
            ownerId,
            'welcomeInitialized',
            true
        );

        await setSetting(
            ownerId,
            'welcomeAll',
            'on'
        );

        console.log(
            `[WELCOME] First initialization for ${ownerId}: welcomeAll = ON`
        );

    } catch (e) {
        console.error(
            '[WELCOME] Initialization error:',
            e
        );
    }
}

// ==================== ACTIONS ====================

function getAction(rawAction) {
    const actionMap = {
        on: 'on',
        yes: 'on',
        oui: 'on',
        '1': 'on',

        off: 'off',
        no: 'off',
        non: 'off',
        '2': 'off',

        all: 'all',
        '3': 'all',

        'all off': 'alloff',
        '4': 'alloff',

        status: 'status',
        '5': 'status'
    };

    return actionMap[rawAction?.toLowerCase()];
}

async function applyAction(kaya, mek, from, action, ownerId) {
    const groupId = from.split('@')[0];

    const contextInfo = getContextInfo(
        mek.sender
    );

    if (action === 'on') {
        await setSetting(
            ownerId,
            'welcomeEnabled',
            true,
            groupId
        );

        return kaya.sendMessage(from, {
            text: '✅ Welcome enabled for this group.',
            contextInfo
        }, { quoted: mek });
    }

    if (action === 'off') {
        await setSetting(
            ownerId,
            'welcomeEnabled',
            false,
            groupId
        );

        await setSetting(
            ownerId,
            'welcomeAll',
            'off'
        );

        return kaya.sendMessage(from, {
            text: '❌ Welcome disabled completely (Local & Global off).',
            contextInfo
        }, { quoted: mek });
    }

    if (action === 'all') {
        await setSetting(
            ownerId,
            'welcomeAll',
            'on'
        );

        return kaya.sendMessage(from, {
            text: '✅ Welcome enabled globally for all your groups.',
            contextInfo
        }, { quoted: mek });
    }

    if (action === 'alloff') {
        await setSetting(
            ownerId,
            'welcomeAll',
            'off'
        );

        return kaya.sendMessage(from, {
            text: '❌ Welcome disabled globally for all your groups.',
            contextInfo
        }, { quoted: mek });
    }

    if (action === 'status') {
        const isLocalEnabled = getSetting(
            ownerId,
            'welcomeEnabled',
            false,
            groupId
        );

        const isAll = getSetting(
            ownerId,
            'welcomeAll',
            'off'
        );

        const initialized = getSetting(
            ownerId,
            'welcomeInitialized',
            false
        );

        return kaya.sendMessage(from, {
            text:
`📊 *WELCOME STATUS*

Local: ${isLocalEnabled ? 'ON' : 'OFF'}
Global (All): ${String(isAll).toUpperCase()}
Initialized: ${initialized ? 'YES' : 'NO'}`,
            contextInfo
        }, { quoted: mek });
    }
}

// ==================== COMMAND ====================

export default {

    name: 'welcome',

    alias: [
        'bienvenue',
        'wel'
    ],

    description: 'Manage welcome messages',

    category: 'Group',

    ownerOnly: true,

    async execute(kaya, mek, from, args, prefix) {
        try {
            const status = await checkAdminOrOwner(
                kaya,
                from,
                mek.sender
            );

            if (!status.isBotOwner) {
                return kaya.sendMessage(from, {
                    text: '❌ Owner Only',
                    contextInfo: getContextInfo(mek.sender)
                }, { quoted: mek });
            }

            const ownerId = getOwnerId(kaya);

            await ensureWelcomeInitialized(ownerId);

            const rawAction = args
                .map(a => a.toLowerCase())
                .join(' ');

            const action = getAction(rawAction);

            // ==================== MENU ====================

            if (!rawAction || !action) {
                prune();

                const menuText =
`⚙️ *WELCOME SETTINGS*

1. 🟢 ON
2. 🔴 OFF
3. 🌍 ALL ON
4. ⛔ ALL OFF
5. 📊 STATUS

Reply with 1, 2, 3, 4 or 5.

*Direct commands:*
${prefix}welcome on
${prefix}welcome off
${prefix}welcome all
${prefix}welcome all off
${prefix}welcome status`;

                const sent = await kaya.sendMessage(from, {
                    text: menuText,
                    contextInfo: getContextInfo(mek.sender)
                }, { quoted: mek });

                if (sent?.key?.id) {
                    pending.set(sent.key.id, {
                        from,
                        expires: Date.now() + TTL
                    });
                }

                return;
            }

            // ==================== DIRECT ACTION ====================

            await applyAction(
                kaya,
                mek,
                from,
                action,
                ownerId
            );

        } catch (e) {
            console.error(
                'Welcome command error:',
                e
            );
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

            if (entry.from !== from) {
                return false;
            }

            const action = getAction(body.trim());

            if (!action) {
                return false;
            }

            const status = await checkAdminOrOwner(
                kaya,
                from,
                mek.sender
            );

            if (!status.isBotOwner) {
                return false;
            }

            const ownerId = getOwnerId(kaya);

            await ensureWelcomeInitialized(ownerId);

            await applyAction(
                kaya,
                mek,
                from,
                action,
                ownerId
            );

            return true;

        } catch (e) {
            console.error(
                'Welcome reply error:',
                e
            );

            return false;
        }
    },

    // ==================== PARTICIPANT UPDATE ====================

    async participantUpdate(kaya, update) {
        try {
            if (
                update.action !== 'add' &&
                update.action !== 'invite'
            ) {
                return;
            }

            const from = update.id;

            const groupId = from.split('@')[0];

            const ownerId = getOwnerId(kaya);

            await ensureWelcomeInitialized(ownerId);

            const isAll = getSetting(
                ownerId,
                'welcomeAll',
                'off'
            );

            let isEnabled = false;

            if (isAll === 'on') {
                isEnabled = true;
            } else {
                isEnabled = getSetting(
                    ownerId,
                    'welcomeEnabled',
                    false,
                    groupId
                );
            }

            if (!isEnabled) {
                return;
            }

            const metadata = await kaya
                .groupMetadata(from)
                .catch(() => ({}));

            const groupName =
                metadata.subject || 'this group';

            const memberCount = metadata.participants
                ? metadata.participants.length
                : 0;

            const creationDate = metadata.creation
                ? new Date(
                    metadata.creation * 1000
                ).toLocaleDateString(
                    'en-GB',
                    {
                        timeZone: 'Africa/Lubumbashi'
                    }
                )
                : 'Unknown';

            for (const user of update.participants) {
                const userId = typeof user === 'string'
                    ? user
                    : user.id;

                if (!userId) {
                    continue;
                }

                if (welcomeCache.has(userId)) {
                    continue;
                }

                welcomeCache.add(userId);

                setTimeout(() => {
                    welcomeCache.delete(userId);
                }, 30000);

                const randomDelay =
                    Math.floor(Math.random() * 1000) + 4000;

                await delayMs(randomDelay);

                const userNumber = userId.split('@')[0];

                const userTag = `@${userNumber}`;

                const welcomeMessage =
`🎉 Welcome to ${groupName} !
▰▰▰▰▰▰▰▰▰▰
➠ ᴄʀᴇᴀᴛɪᴏɴ : ${creationDate}
➠ ᴍᴇᴍʙᴇʀs : ${memberCount}
╭▰▰▰▰▰▰▰◈
┆❏ ᴜsᴇʀɴᴀᴍᴇ : ${userTag}
╰▰▰▰▰▰▰▰◈
вoт: https://kaya-bot.netlify.app/
`.trim();

                const sendPayload = {
                    mentions: [userId],

                    contextInfo: getContextInfo(
                        ownerId + '@s.whatsapp.net'
                    )
                };

                // Try to get the user's profile picture
                let profilePicUrl = null;

                try {
                    profilePicUrl = await kaya.profilePictureUrl(
                        userId,
                        'image'
                    );
                } catch (err) {
                    // Ignore if the user has no profile picture
                }

                if (profilePicUrl) {
                    sendPayload.image = {
                        url: profilePicUrl
                    };

                    sendPayload.caption = welcomeMessage;

                } else {
                    // Fallback to the local logo
                    let logoBuffer = null;

                    try {
                        const logoPath = path.join(
                            process.cwd(),
                            'setting',
                            'logo.png'
                        );

                        if (fs.existsSync(logoPath)) {
                            logoBuffer = fs.readFileSync(logoPath);
                        }

                    } catch (logoErr) {
                        console.error(
                            '[WELCOME] Local logo read error:',
                            logoErr
                        );
                    }

                    if (logoBuffer) {
                        sendPayload.image = logoBuffer;
                        sendPayload.caption = welcomeMessage;
                    } else {
                        sendPayload.text = welcomeMessage;
                    }
                }

                // Send welcome message
                await kaya.sendMessage(
                    from,
                    sendPayload
                );
            }

        } catch (e) {
            console.error(
                'Welcome participantUpdate error:',
                e
            );
        }
    }
};
