
import axios from 'axios';

// ==========================================
// AMÉLIORATION DU PROMPT
// ==========================================

function enhancePrompt(prompt) {
    const qualityEnhancers = [
        'high quality',
        'detailed',
        'masterpiece',
        'best quality',
        'ultra realistic',
        '4k',
        'highly detailed',
        'professional photography',
        'cinematic lighting',
        'sharp focus'
    ];

    const shuffled = [...qualityEnhancers]
        .sort(() => Math.random() - 0.5);

    const numEnhancers = Math.floor(Math.random() * 2) + 3;

    return `${prompt}, ${shuffled.slice(0, numEnhancers).join(', ')}`;
}

// ==========================================
// EXTRACTION DU PROMPT
// ==========================================

function getImagePrompt(mek, args, prefix) {
    const rawText =
        mek.message?.conversation ||
        mek.message?.extendedTextMessage?.text ||
        '';

    if (rawText) {
        const escapedPrefix = String(prefix || '.')
            .replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

        const commandRegex = new RegExp(
            `^\\s*${escapedPrefix}imagine\\b`,
            'i'
        );

        return rawText.replace(commandRegex, '').trim();
    }

    return Array.isArray(args)
        ? args.join(' ').trim()
        : String(args || '').trim();
}

// ==========================================
// IMAGINE COMMAND
// ==========================================

export default {
    name: 'imagine',
    aliases: ['aiimage', 'draw'],
    category: 'AI',
    description: 'Generate AI images.',

    async execute(kaya, mek, from, args, prefix) {
        try {
            const imagePrompt = getImagePrompt(mek, args, prefix);

            if (!imagePrompt) {
                return await kaya.sendMessage(
                    from,
                    {
                        text: `Example: ${prefix}imagine a beautiful sunset`
                    },
                    { quoted: mek }
                );
            }

            const enhancedPrompt = enhancePrompt(imagePrompt);

            const response = await axios.get(
                `https://shizoapi.onrender.com/api/ai/imagine?apikey=shizo&query=${encodeURIComponent(enhancedPrompt)}`,
                {
                    responseType: 'arraybuffer',
                    timeout: 120000
                }
            );

            const imageBuffer = Buffer.from(response.data);

            if (!imageBuffer.length) {
                throw new Error('Empty image response');
            }

            // Envoyer uniquement l'image
            await kaya.sendMessage(
                from,
                {
                    image: imageBuffer
                },
                { quoted: mek }
            );

        } catch (error) {
            console.error('❌ Imagine error:', error);

            await kaya.sendMessage(
                from,
                {
                    text: '❌ Image generation failed.'
                },
                { quoted: mek }
            );
        }
    }
};
