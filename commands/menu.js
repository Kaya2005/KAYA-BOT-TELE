
import fs from 'fs';
import path from 'path';
import { getBotName, sendWithBotImage, BOT_VERSION } from '../setting/botAssets.js';
import { getSetting } from '../setting.js';
import checkAdminOrOwner from '../setting/checkAdminOrOwner.js';
import { toSmallCaps, boxMessage } from '../setting/theme.js';

// ==========================================
// ÉTAT : menus en attente d'une réponse
// clé = id exact du message menu
// ==========================================
const pending = new Map();
const TTL = 10 * 60 * 1000; // 10 minutes

function prune() {
    const now = Date.now();

    for (const [k, v] of pending) {
        if (v.expires < now) pending.delete(k);
    }
}

// Small caps sans accents
const sc = (str) =>
    toSmallCaps(
        String(str).normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    );

// ==========================================
// BLOCS DE TEXTE
// ==========================================

// En-tête
function buildHeader({ name, prefix, totalCmds, botName }) {
    const content = [
        `👤 ${sc('user')} : ${name}`,
        `🔰 ${sc('prefix')} : ${prefix || '-'}`,
        `📚 ${sc('cmds')} : ${totalCmds}`,
        `⚡ ${sc('version')} : v${BOT_VERSION}`
    ].join('\n');

    return boxMessage(botName || 'menu', content, '🤖');
}

// Sommaire numéroté
const num = (n) => String(n);

function buildIndexText({ cats }) {
    const lines = [`${num(0)} ❯ ${sc('all menu')}`];

    cats.forEach((cat, i) => {
        lines.push(`${num(i + 1)} ❯ ${sc(`${cat} menu`)}`);
    });

    return boxMessage('main menu', lines.join('\n'), '🗂️') +
        `\n\n💡 ${sc('reply with the number')}`;
}

// Commandes d'une catégorie
function buildCategoryText({ cat, cmds = [], prefix }) {
    if (!cmds.length) return '';

    const lines = cmds.map(c => `❯ ${prefix}${c.toLowerCase()}`).join('\n');

    return boxMessage(`${cat} menu`, lines, '📂');
}

// ==========================================
// LECTURE DES COMMANDES PAR CATÉGORIE
// ==========================================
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

// ==========================================
// COMMANDE MENU
// ==========================================
export default {
    name: 'menu',
    category: 'General',
    description: 'Display the full list of commands.',

    // ======================================
    // .menu -> envoie le sommaire
    // ======================================
    async execute(kaya, mek, from, args, prefix) {
        try {
            const userId = mek.sender;
            const userNumber = userId.split('@')[0];
            const name = mek.pushName || userNumber;

            const ownerId = kaya.user?.id
                ? kaya.user.id.split(':')[0].replace(/[^0-9]/g, '')
                : userNumber;

            const botName = getBotName(ownerId);

            const categories = await loadCategories();

            const cats = Object.keys(categories).sort(
                (a, b) => categories[b].length - categories[a].length
            );

            const totalCmds = Object.values(categories).reduce(
                (a, b) => a + b.length,
                0
            );

            const caption =
                `${buildHeader({ name, prefix, totalCmds, botName })}\n\n` +
                `${buildIndexText({ cats })}`;

            const sent = await sendWithBotImage(
                kaya,
                from,
                ownerId,
                { caption },
                { quoted: mek }
            );

            // Mémoriser uniquement l'identifiant exact du menu
            prune();

            if (sent?.key?.id) {
                pending.set(sent.key.id, {
                    cats,
                    categories,
                    prefix,
                    totalCmds,
                    botName,
                    from,
                    expires: Date.now() + TTL
                });
            }

        } catch (err) {
            console.error('❌ Erreur dans menu.js :', err);

            await kaya.sendMessage(
                from,
                {
                    text: '⚠️ An error occurred while generating the menu.'
                },
                { quoted: mek }
            );
        }
    },

    // ======================================
    // RÉPONSE AU MENU
    // ======================================
    async handleReply(kaya, mek, from, body, ownerId) {
        try {
            const text = (body || '').trim();

            if (!/^\d{1,3}$/.test(text)) return false;

            // Vérifier que le message est une réponse
            const stanzaId =
                mek.msg?.contextInfo?.stanzaId ||
                mek.message?.extendedTextMessage?.contextInfo?.stanzaId;

            if (!stanzaId) return false;

            // Retrouver uniquement le menu correspondant
            const entry = pending.get(stanzaId);

            if (!entry) return false;

            // Vérifier l'expiration
            if (entry.expires < Date.now()) {
                pending.delete(stanzaId);
                return false;
            }

            // Vérifier la conversation
            if (entry.from !== from) return false;

            // ======================================
            // PERMISSIONS
            // ======================================
            const sender = mek.sender;
            const isGroup = from.endsWith('@g.us');

            if (getSetting(ownerId, `banned_${sender}`, false)) {
                return true;
            }

            if (!mek.key.fromMe) {
                const privateMode = getSetting(ownerId, 'privateMode', false);
                const blockInbox = getSetting(ownerId, 'blockInbox', false);

                if (privateMode || (blockInbox && !isGroup)) {
                    const status = await checkAdminOrOwner(
                        kaya,
                        from,
                        sender
                    );

                    const sudoList = getSetting(ownerId, 'sudo_list', []);

                    const isSudo =
                        Array.isArray(sudoList) &&
                        sudoList.includes(sender);

                    if (!status.isBotOwner && !isSudo) {
                        return true;
                    }
                }
            }

            // ======================================
            // TRAITEMENT DU NUMÉRO
            // ======================================
            const n = parseInt(text, 10);

            const {
                cats,
                categories,
                prefix,
                totalCmds,
                botName
            } = entry;

            const name = mek.pushName || sender.split('@')[0];

            let caption;

            if (n === 0) {
                // Menu complet
                const all = cats
                    .map(cat =>
                        buildCategoryText({
                            cat,
                            cmds: categories[cat],
                            prefix
                        })
                    )
                    .join('\n\n');

                caption =
                    `${buildHeader({
                        name,
                        prefix,
                        totalCmds,
                        botName
                    })}\n\n${all}`;

            } else if (n >= 1 && n <= cats.length) {
                // Menu d'une catégorie
                const cat = cats[n - 1];

                caption =
                    `${buildCategoryText({
                        cat,
                        cmds: categories[cat],
                        prefix
                    })}\n\n↩️ ${sc('reply to the menu with another number')}`;

            } else {
                await kaya.sendMessage(
                    from,
                    {
                        text: `❌ Invalid number. Choose between 0 and ${cats.length}.`
                    },
                    { quoted: mek }
                );

                return true;
            }

            // ======================================
            // ENVOI ET ENREGISTREMENT DU NOUVEAU MENU
            // ======================================
            const sent = await sendWithBotImage(
                kaya,
                from,
                ownerId,
                { caption },
                { quoted: mek }
            );

            // Permettre de répondre aussi au nouveau menu
            if (sent?.key?.id) {
                prune();

                pending.set(sent.key.id, {
                    ...entry,
                    expires: Date.now() + TTL
                });
            }

            return true;

        } catch (error) {
            console.error('❌ Menu reply error:', error);
            return false;
        }
    }
};
