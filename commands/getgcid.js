
import { boxMessage, errorBox, successBox } from '../setting/theme.js';

export default {
    name: 'getgcid',
    category: 'Tools',
    description: 'Get WhatsApp group ID from invitation link',
    ownerOnly: true,

    async execute(kaya, mek, from, args, prefix) {
        try {
            const link = (args?.[0] || '').trim();

            if (!link) {
                return await kaya.sendMessage(from, {
                    text: boxMessage(
                        'GET GROUP ID',
                        `Usage:\n${prefix}getgcid <link_group>\n\n` +
                        `Exemple:\n${prefix}getgcid https://chat.whatsapp.com/XXXXXXXX`,
                        '🔎'
                    )
                }, { quoted: mek });
            }

            const match = link.match(
                /(?:https?:\/\/)?(?:www\.)?chat\.whatsapp\.com\/([A-Za-z0-9_-]+)/
            );

            if (!match) {
                return await kaya.sendMessage(from, {
                    text: errorBox('Lien WhatsApp invalide.')
                }, { quoted: mek });
            }

            const inviteCode = match[1];

            if (typeof kaya.groupGetInviteInfo !== 'function') {
                return await kaya.sendMessage(from, {
                    text: errorBox(
                        'Cette version de Baileys ne supporte pas groupGetInviteInfo().'
                    )
                }, { quoted: mek });
            }

            const info = await kaya.groupGetInviteInfo(inviteCode);

            if (!info?.id) {
                return await kaya.sendMessage(from, {
                    text: errorBox(
                        'Impossible de récupérer l’identifiant du groupe.'
                    )
                }, { quoted: mek });
            }

            const groupId = info.id;

            return await kaya.sendMessage(from, {
                text: successBox(
                    `GROUP INFORMATION\n\n` +
                    `🏷️ Nom : ${info.subject || 'Inconnu'}\n` +
                    `🆔 ID : ${groupId}\n\n` +
                    
                )
            }, { quoted: mek });

        } catch (error) {
            console.error('[GETGCID ERROR]', error);

            return await kaya.sendMessage(from, {
                text: errorBox(
                    'Impossible de récupérer les informations du groupe. Vérifie le lien et réessaie.'
                )
            }, { quoted: mek });
        }
    }
};
