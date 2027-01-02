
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
                        `Usage:\n${prefix}getgcid <group_invite_link>\n\n` +
                        `Example:\n${prefix}getgcid https://chat.whatsapp.com/XXXXXXXX`,
                        '🔎'
                    )
                }, { quoted: mek });
            }

            const match = link.match(
                /(?:https?:\/\/)?(?:www\.)?chat\.whatsapp\.com\/([A-Za-z0-9_-]+)/
            );

            if (!match) {
                return await kaya.sendMessage(from, {
                    text: errorBox('Invalid WhatsApp group invitation link.')
                }, { quoted: mek });
            }

            const inviteCode = match[1];

            if (typeof kaya.groupGetInviteInfo !== 'function') {
                return await kaya.sendMessage(from, {
                    text: errorBox(
                        'Your Baileys version does not support groupGetInviteInfo().'
                    )
                }, { quoted: mek });
            }

            const info = await kaya.groupGetInviteInfo(inviteCode);

            if (!info?.id) {
                return await kaya.sendMessage(from, {
                    text: errorBox(
                        'Unable to retrieve the group ID.'
                    )
                }, { quoted: mek });
            }

            const groupId = info.id;

            return await kaya.sendMessage(from, {
                text: successBox(
                    `GROUP INFORMATION\n\n` +
                    `🏷️ Name: ${info.subject || 'Unknown'}\n` +
                    `🆔 Group ID: ${groupId}\n\n` +
                    `『 KAYA-MD 』`
                )
            }, { quoted: mek });

        } catch (error) {
            console.error('[GETGCID ERROR]', error);

            return await kaya.sendMessage(from, {
                text: errorBox(
                    'Failed to retrieve group information. Check the invitation link and try again.'
                )
            }, { quoted: mek });
        }
    }
};
