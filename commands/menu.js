// ==================== commands/menu.js ====================
import fs from 'fs';
import path from 'path';
import { getContextInfo } from '../setting/contextInfo.js';
import { getBotName, sendWithBotImage, BOT_VERSION } from '../setting/botAssets.js';
import { getSetting } from '../setting.js';
import checkAdminOrOwner from '../setting/checkAdminOrOwner.js';

// ==========================================
// ÉTAT : menus en attente d'une réponse (numéro)
// clé = id du message menu (ou "chat:<jid>" si l'id est inconnu)
//   ->  { cats, categories, prefix, totalCmds, expires }
// ==========================================
const pending = new Map();
const TTL = 10 * 60 * 1000; // 10 minutes

const keyOfChat = (from) => `chat:${from}`;

function prune() {
    const now = Date.now();
    for (const [k, v] of pending) {
        if (v.expires < now) pending.delete(k);
    }
}

// Table de conversion pour transformer le texte standard en sᴍᴀʟʟ ᴄᴀᴘs stylisés
function toSmallCaps(str) {
    const map = {
        'a': 'ᴀ', 'b': 'ʙ', 'c': 'ᴄ', 'd': 'ᴅ', 'e': 'ᴇ', 'f': 'ғ', 'g': 'ɢ',
        'h': 'ʜ', 'i': 'ɪ', 'j': 'ᴊ', 'k': 'ᴋ', 'l': 'ʟ', 'm': 'ᴍ', 'n': 'ɴ',
        'o': 'ᴏ', 'p': 'ᴘ', 'q': 'ǫ', 'r': 'ʀ', 's': 's', 't': 'ᴛ', 'u': 'ᴜ',
        'v': 'ᴠ', 'w': 'ᴡ', 'x': 'x', 'y': 'ʏ', 'z': 'ᴢ'
    };
    return str.toLowerCase().split('').map(char => map[char] || char).join('');
}

// 🎨 En-tête avec l'owner, le préfixe, le nombre de commandes et la version
function buildHeader({ user, prefix, totalCmds }) {
    return `
> ╭────↯
> │ ➠ *𝙾𝚆𝙽𝙴𝚁:* ${user}
> │ ➠ *𝙿𝚁𝙴𝙵𝙸𝚇:* ${prefix || 'Sans préfixe'}
> │ ➠ *𝙲𝙼𝙳𝚂:* ${totalCmds}
> │ ➠ *𝚅𝙴𝚁𝚂𝙸𝙾𝙽:* v${BOT_VERSION}
> ╰────↯
`.trim();
}

// 📋 Liste des commandes d'UNE catégorie (ton style d'origine)
function buildMenuCategoryText({ cat, cmds = [], prefix }) {
    if (!cmds.length) return '';

    const formattedCatName = toSmallCaps(`${cat} MENU`);

    return `
         ${formattedCatName}
╭──────────◈
${cmds.map(c => `┆ ◈ ${prefix}${c.toLowerCase()}`).join('\n')}
╰──────────◈
`.trim();
}

// 🔢 Sommaire numéroté des catégories
function buildIndexText({ cats, categories }) {
    const lines = [`┆ ◈ 0 ┆ ${toSmallCaps('ALL MENU')}`];

    cats.forEach((cat, i) => {
        lines.push(
            `┆ ◈ ${i + 1} ┆ ${toSmallCaps(`${cat} MENU`)} (${categories[cat].length})`
        );
    });

    return `
         ${toSmallCaps('MAIN MENU')}
╭──────────◈
${lines.join('\n')}
╰──────────◈

> 💡 ${toSmallCaps('Réponds avec le numéro')}
`.trim();
}

// 📂 Lecture des commandes par catégorie
async function loadCategories() {
    const commandsDir = path.join(process.cwd(), 'commands');
    const categories = {};

    if (!fs.existsSync(commandsDir)) return categories;

    const files = fs.readdirSync(commandsDir).filter(f => f.endsWith('.js'));

    for (const file of files) {
        try {
            const cmd = await import(`file://${path.join(commandsDir, file)}`);
            const command = cmd.default || cmd;

            if (!command?.name) continue;

            const cat = (command.category || 'General').toUpperCase();
            if (!categories[cat]) categories[cat] = [];

            if (!categories[cat].includes(command.name.toLowerCase())) {
                categories[cat].push(command.name.toLowerCase());
            }
        } catch (e) {
            console.error(`Erreur lors du chargement de ${file} dans menu.js :`, e);
        }
    }

    return categories;
}

export default {
    name: 'menu',
    category: 'General',
    description: 'Affiche la liste complète des commandes.',

    // ======================================
    // COMMANDE : .menu  -> envoie le sommaire
    // ======================================
    async execute(kaya, mek, from, args, prefix) {
        try {
            const userId = mek.sender;
            const userNumber = userId.split('@')[0];
            const userMention = `@${userNumber}`;

            const ownerId = kaya.user?.id
                ? kaya.user.id.split(':')[0].replace(/[^0-9]/g, '')
                : userNumber;

            const categories = await loadCategories();

            const cats = Object.keys(categories).sort(
                (a, b) => categories[b].length - categories[a].length
            );

            const totalCmds = Object.values(categories).reduce((a, b) => a + b.length, 0);

            const finalMenuText = `
${buildHeader({ user: userMention, prefix, totalCmds })}

${buildIndexText({ cats, categories })}
`.trim();

            const baseContext = getContextInfo(mek.sender);

            const sent = await sendWithBotImage(
                kaya,
                from,
                ownerId,
                {
                    caption: finalMenuText,
                    contextInfo: { ...baseContext, mentionedJid: [userId] }
                },
                { quoted: mek }
            );

            // On mémorise ce menu pour traiter la réponse "1", "2", ...
            prune();
            const entry = { cats, categories, prefix, totalCmds, expires: Date.now() + TTL };

            if (sent?.key?.id) {
                pending.set(sent.key.id, entry);
            } else {
                pending.set(keyOfChat(from), entry); // repli : id du message inconnu
            }

        } catch (err) {
            console.error('❌ Erreur dans menu.js :', err);
            await kaya.sendMessage(from, { text: '⚠️ Une erreur est survenue lors de la génération du menu.' }, { quoted: mek });
        }
    },

    // ======================================
    // RÉPONSE AU MENU (appelée par case.js)
    // retourne true si le message a été traité
    // ======================================
    async handleReply(kaya, mek, from, body, ownerId) {
        const text = (body || '').trim();
        if (!/^\d{1,3}$/.test(text)) return false;

        // Doit être une réponse (reply) à un message
        const stanzaId =
            mek.msg?.contextInfo?.stanzaId ||
            mek.message?.extendedTextMessage?.contextInfo?.stanzaId;

        if (!stanzaId) return false;

        // On retrouve le menu par l'id du message auquel on répond
        const entry = pending.get(stanzaId) || pending.get(keyOfChat(from));
        if (!entry || entry.expires < Date.now()) return false;

        // ----- Permissions : tout le monde si le bot est public -----
        const sender = mek.sender;
        const isGroup = from.endsWith('@g.us');

        if (getSetting(ownerId, `banned_${sender}`, false)) return true;

        if (!mek.key.fromMe) {
            const privateMode = getSetting(ownerId, 'privateMode', false);
            const blockInbox = getSetting(ownerId, 'blockInbox', false);

            if (privateMode || (blockInbox && !isGroup)) {
                const status = await checkAdminOrOwner(kaya, from, sender);
                const sudoList = getSetting(ownerId, 'sudo_list', []);
                const isSudo = Array.isArray(sudoList) && sudoList.includes(sender);

                if (!status.isBotOwner && !isSudo) return true; // ignoré en silence
            }
        }

        const n = parseInt(text, 10);
        const { cats, categories, prefix, totalCmds } = entry;

        const userId = mek.sender;
        const userMention = `@${userId.split('@')[0]}`;
        const baseContext = getContextInfo(userId);
        const contextInfo = { ...baseContext, mentionedJid: [userId] };

        let body_;

        if (n === 0) {
            // Menu complet
            const all = cats
                .map(cat => buildMenuCategoryText({ cat, cmds: categories[cat], prefix }))
                .join('\n\n');

            body_ = `${buildHeader({ user: userMention, prefix, totalCmds })}\n\n${all}`;

        } else if (n >= 1 && n <= cats.length) {
            const cat = cats[n - 1];

            body_ = `${buildMenuCategoryText({ cat, cmds: categories[cat], prefix })}\n\n> ↩️ ${toSmallCaps('Réponds au menu avec un autre numéro')}`;

        } else {
            await kaya.sendMessage(
                from,
                { text: `❌ Numéro invalide. Choisis entre 0 et ${cats.length}.` },
                { quoted: mek }
            );
            return true;
        }

        await sendWithBotImage(
            kaya,
            from,
            ownerId,
            { caption: body_, contextInfo },
            { quoted: mek }
        );

        return true;
    }
};
