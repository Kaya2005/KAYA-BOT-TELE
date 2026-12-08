
// ==================== commands/welcome.js ====================
import fs from 'fs';
import path from 'path';
import { getContextInfo } from '../setting/contextInfo.js';
import checkAdminOrOwner from '../setting/checkAdminOrOwner.js';
import { getSetting, setSetting } from '../setting.js';

// ==================== BOUTONS INTERACTIFS ====================
function buildButtons(prefix) {
    const c = `${prefix}welcome`;

    return [{
        name: 'single_select',
        buttonParamsJson: JSON.stringify({
            title: '👋 Welcome Options',
            sections: [{
                title: 'Choose an action',
                rows: [
                    {
                        id: `${c} on`,
                        title: '🟢 ON',
                        description: 'Activer Welcome pour ce groupe'
                    },
                    {
                        id: `${c} off`,
                        title: '🔴 OFF',
                        description: 'Désactiver Welcome pour ce groupe'
                    },
                    {
                        id: `${c} all`,
                        title: '🌍 ALL ON',
                        description: 'Activer Welcome dans tous les groupes'
                    },
                    {
                        id: `${c} all off`,
                        title: '⛔ ALL OFF',
                        description: 'Désactiver Welcome globalement'
                    },
                    {
                        id: `${c} status`,
                        title: '📊 STATUS',
                        description: 'Voir les paramètres actuels'
                    }
                ]
            }]
        })
    }];
}

const welcomeCache = new Set();

const delayMs = (ms) =>
    new Promise(resolve => setTimeout(resolve, ms));

async function ensureWelcomeInitialized(ownerId) {
    try {
        const initialized = getSetting(
            ownerId,
            'welcomeInitialized',
            false
        );

        // Si déjà initialisé au moins une fois, on ne réactive JAMAIS automatiquement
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
            `[WELCOME] Première initialisation pour ${ownerId} : welcomeAll = ON`
        );

    } catch (e) {
        console.error(
            '[WELCOME] Initialization error:',
            e
        );
    }
}

export default {

    name: 'welcome',

    alias: [
        'bienvenue',
        'wel'
    ],

    description: 'Manage welcome messages',

    category: 'Group',

    ownerOnly: true,

    async execute(
        kaya,
        mek,
        from,
        args,
        prefix
    ) {

        try {

            const status =
                await checkAdminOrOwner(
                    kaya,
                    from,
                    mek.sender
                );

            if (!status.isBotOwner) {

                return kaya.sendMessage(
                    from,
                    {
                        text: '❌ Owner Only',
                        contextInfo:
                            getContextInfo(
                                mek.sender
                            )
                    },
                    {
                        quoted: mek
                    }
                );
            }

            const ownerId =
                kaya.user.id
                    .split(':')[0];

            const groupId =
                from.split('@')[0];

            await ensureWelcomeInitialized(
                ownerId
            );

            const action =
                args
                    .map(a =>
                        a.toLowerCase()
                    )
                    .join(' ');

            if (!action) {

                const menuText =
`⚙️ *WELCOME SETTINGS*

${prefix}welcome on
${prefix}welcome off
${prefix}welcome all
${prefix}welcome all off
${prefix}welcome status`;

                try {
                    return await kaya.sendMessage(
                        from,
                        {
                            text: menuText,
                            footer: 'Kaya-MD',
                            interactiveButtons: buildButtons(prefix),
                            contextInfo:
                                getContextInfo(
                                    mek.sender
                                )
                        },
                        {
                            quoted: mek
                        }
                    );

                } catch (buttonError) {
                    console.error(
                        '❌ welcome buttons error:',
                        buttonError
                    );

                    return kaya.sendMessage(
                        from,
                        {
                            text: menuText,
                            contextInfo:
                                getContextInfo(
                                    mek.sender
                                )
                        },
                        {
                            quoted: mek
                        }
                    );
                }
            }

            if (action === 'on') {

                await setSetting(
                    ownerId,
                    'welcomeEnabled',
                    true,
                    groupId
                );

                return kaya.sendMessage(
                    from,
                    {
                        text:
                            '✅ Welcome enabled for this group.',
                        contextInfo:
                            getContextInfo(
                                mek.sender
                            )
                    },
                    {
                        quoted: mek
                    }
                );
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

                return kaya.sendMessage(
                    from,
                    {
                        text:
                            '❌ Welcome disabled completely (Local & Global off).',
                        contextInfo:
                            getContextInfo(
                                mek.sender
                            )
                    },
                    {
                        quoted: mek
                    }
                );
            }

            if (action === 'all') {

                await setSetting(
                    ownerId,
                    'welcomeAll',
                    'on'
                );

                return kaya.sendMessage(
                    from,
                    {
                        text:
                            '✅ Welcome enabled globally for all your groups.',
                        contextInfo:
                            getContextInfo(
                                mek.sender
                            )
                    },
                    {
                        quoted: mek
                    }
                );
            }

            if (action === 'all off') {

                await setSetting(
                    ownerId,
                    'welcomeAll',
                    'off'
                );

                return kaya.sendMessage(
                    from,
                    {
                        text:
                            '❌ Welcome disabled globally for all your groups.',
                        contextInfo:
                            getContextInfo(
                                mek.sender
                            )
                    },
                    {
                        quoted: mek
                    }
                );
            }

            if (action === 'status') {

                const isLocalEnabled =
                    getSetting(
                        ownerId,
                        'welcomeEnabled',
                        false,
                        groupId
                    );

                const isAll =
                    getSetting(
                        ownerId,
                        'welcomeAll',
                        'off'
                    );

                const initialized =
                    getSetting(
                        ownerId,
                        'welcomeInitialized',
                        false
                    );

                return kaya.sendMessage(
                    from,
                    {
                        text:
`📊 *WELCOME STATUS*

Local: ${isLocalEnabled ? 'ON' : 'OFF'}
Global (All): ${String(isAll).toUpperCase()}
Initialized: ${initialized ? 'YES' : 'NO'}`,
                        contextInfo:
                            getContextInfo(
                                mek.sender
                            )
                    },
                    {
                        quoted: mek
                    }
                );
            }

        } catch (e) {

            console.error(
                'Welcome command error:',
                e
            );
        }
    },

    async participantUpdate(
        kaya,
        update
    ) {

        try {

            if (
                update.action !== 'add' &&
                update.action !== 'invite'
            ) {
                return;
            }

            const from =
                update.id;

            const groupId =
                from.split('@')[0];

            const ownerId =
                kaya.user.id
                    .split(':')[0];

            await ensureWelcomeInitialized(
                ownerId
            );

            const isAll =
                getSetting(
                    ownerId,
                    'welcomeAll',
                    'off'
                );

            let isEnabled = false;

            if (isAll === 'on') {

                isEnabled = true;

            } else {

                isEnabled =
                    getSetting(
                        ownerId,
                        'welcomeEnabled',
                        false,
                        groupId
                    );
            }

            if (!isEnabled) {
                return;
            }

            const metadata =
                await kaya
                    .groupMetadata(from)
                    .catch(() => ({}));

            const groupName =
                metadata.subject ||
                'this group';

            const memberCount =
                metadata.participants
                    ? metadata
                        .participants
                        .length
                    : 0;

            const creationDate =
                metadata.creation
                    ? new Date(
                        metadata.creation *
                        1000
                    ).toLocaleDateString(
                        'en-GB',
                        {
                            timeZone:
                                'Africa/Lubumbashi'
                        }
                    )
                    : 'Unknown';

            for (
                const user
                of update.participants
            ) {

                const userId =
                    typeof user === 'string'
                        ? user
                        : user.id;

                if (!userId) {
                    continue;
                }

                if (
                    welcomeCache.has(
                        userId
                    )
                ) {
                    continue;
                }

                welcomeCache.add(
                    userId
                );

                setTimeout(
                    () => {
                        welcomeCache.delete(
                            userId
                        );
                    },
                    30000
                );

                const randomDelay =
                    Math.floor(
                        Math.random() *
                        1000
                    ) + 4000;

                await delayMs(
                    randomDelay
                );

                const userNumber =
                    userId.split('@')[0];

                const userTag =
                    `@${userNumber}`;

                const welcomeMessage =
`🎉 Welcome to ${groupName} !
▰▰▰▰▰▰▰▰▰▰
➠ ᴄʀᴇᴀᴛɪᴏɴ : ${creationDate}
➠ ᴍᴇᴍʙᴇʀs : ${memberCount}
╭▰▰▰▰▰▰▰◈
┆❏ ᴜsᴇʀɴᴀᴍᴇ : ${userTag}
╰▰▰▰▰▰▰▰◈
вoт: https://t.me/kayatech2
`.trim();

                const sendPayload = {
                    mentions: [
                        userId
                    ],

                    contextInfo:
                        getContextInfo(
                            ownerId +
                            '@s.whatsapp.net'
                        )
                };

                // 1. Essayer de récupérer la photo de profil de la personne
                let profilePicUrl = null;
                try {
                    profilePicUrl = await kaya.profilePictureUrl(userId, 'image');
                } catch (err) {
                    // Ignoré si l'utilisateur n'a pas de photo ou confidentialité activée
                }

                if (profilePicUrl) {
                    sendPayload.image = { url: profilePicUrl };
                    sendPayload.caption = welcomeMessage;
                } else {
                    // 2. Fallback sur le logo local sécurisé si la photo de profil est introuvable
                    let logoBuffer = null;
                    try {
                        const logoPath = path.join(process.cwd(), 'setting', 'logo.png');
                        if (fs.existsSync(logoPath)) {
                            logoBuffer = fs.readFileSync(logoPath);
                        }
                    } catch (logoErr) {
                        console.error('[WELCOME] Erreur lecture logo local :', logoErr);
                    }

                    if (logoBuffer) {
                        sendPayload.image = logoBuffer;
                        sendPayload.caption = welcomeMessage;
                    } else {
                        sendPayload.text = welcomeMessage;
                    }
                }

                // Envoi normal sans reply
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
