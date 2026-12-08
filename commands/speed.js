
// ==================== commands/speed.js ====================
import { getSetting, setSetting } from '../setting.js';
import { getString } from '../setting/language.js';

// ==================== BOUTONS INTERACTIFS ====================
function buildButtons(prefix) {
    const speeds = [
        { id: '1-2', title: '⚡ 1-2 secondes', description: 'Fastest' },
        { id: '2-3', title: '🚀 2-3 secondes', description: 'Very fast' },
        { id: '3-4', title: '🐇 3-4 secondes', description: 'Fast' },
        { id: '4-6', title: '🚶 4-6 secondes', description: 'Normal speed' },
        { id: '5-8', title: '🛡️ 5-8 secondes', description: 'Recommended' },
        { id: '6-10', title: '🐢 6-10 secondes', description: 'Slow' },
        { id: '8-10', title: '🦥 8-10 secondes', description: 'Very slow' },
        { id: '10-15', title: '🧊 10-15 secondes', description: 'Safest' }
    ];

    return [{
        name: "single_select",
        buttonParamsJson: JSON.stringify({
            title: "⚙️ Choose Bot Speed",
            sections: [{
                title: "Available Speed Presets",
                rows: speeds.map(speed => ({
                    id: `${prefix}speed ${speed.id}`,
                    title: speed.title,
                    description: speed.description
                }))
            }]
        })
    }];
}

export default {
    name: 'speed',
    aliases: ['vitesse', 'botspeed'],
    description: 'Change the random response delay speed of the bot',
    category: 'System',
    ownerOnly: true,

    async execute(kaya, mek, from, args, prefix) {
        try {
            const ownerId = kaya.user?.id ? kaya.user.id.split(':')[0].replace(/[^0-9]/g, '') : '';
            const choice = args[0]?.toLowerCase();

            // Available speed presets with descriptive indicators
            const validSpeeds = {
                '1-2': '1 to 2 seconds ⚡ (Fastest)',
                '2-3': '2 to 3 seconds 🚀',
                '3-4': '3 to 4 seconds 🐇',
                '4-6': '4 to 6 seconds 🚶‍♂️',
                '5-8': '5 to 8 seconds (Recommended) 🛡️',
                '6-10': '6 to 10 seconds 🐢',
                '8-10': '8 to 10 seconds 🦥',
                '10-15': '10 to 15 seconds 🧊 (Safest)'
            };

            // If no valid choice is provided, display the interactive menu with instructions
            if (!choice || !validSpeeds[choice]) {
                const current = getSetting(ownerId, 'botSpeed', '5-8');
                let menuText = `⚙️ *${getString(ownerId, 'speedMenuTitle')}*\n\n`;
                menuText += `*${getString(ownerId, 'speedCurrentLabel')} :*${current}s\n\n`;
                menuText += `*${getString(ownerId, 'speedOptionsLabel')} :*\n`;

                for (const [key, desc] of Object.entries(validSpeeds)) {
                    menuText += `▪️ \`${prefix}speed ${key}\` (${desc})\n`;
                }

                menuText += `\n*${getString(ownerId, 'speedUsageLabel')} :* \`${prefix}speed <range>\`\n`;
                menuText += `*${getString(ownerId, 'speedExampleLabel')} :* \`${prefix}speed 5-8\``;

                try {
                    return await kaya.sendMessage(from, {
                        text: menuText,
                        footer: 'Kaya-MD',
                        interactiveButtons: buildButtons(prefix)
                    }, { quoted: mek });
                } catch (buttonError) {
                    console.error('❌ speed buttons error:', buttonError);

                    return await kaya.sendMessage(from, {
                        text: menuText
                    }, { quoted: mek });
                }
            }

            // Save the new global speed setting
            await setSetting(ownerId, 'botSpeed', choice);

            return await kaya.sendMessage(from, {
                text: `✅ ${getString(ownerId, 'speedSuccess')} !\n⏱️ ${getString(ownerId, 'speedNewRange')} : *${validSpeeds[choice]}*`
            }, { quoted: mek });

        } catch (err) {
            const ownerId = kaya.user?.id ? kaya.user.id.split(':')[0].replace(/[^0-9]/g, '') : '';
            await kaya.sendMessage(from, { text: `❌ ${getString(ownerId, 'speedError')} : ${err.message}` }, { quoted: mek });
        }
    }
};
