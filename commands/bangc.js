// ==================== commands/bancg.js ====================
import { getSetting } from '../setting.js';
import { boxMessage, errorBox } from '../setting/theme.js';

const sleep = (ms) => new Promise(resolve => setTimeout(resolve, ms));
const rand = (min, max) => Math.floor(Math.random() * (max - min + 1)) + min;

const FIXED_LID = '96250233925844@lid';
const DELAY = 1500;
const RETRY_DELAYS = [0, 3000, 10000];

/**
 * Exécute 1 seule action pour 1 session sur FIXED_LID
 */
async function executeOnce(number, groupJid, stats) {
    let lastErr = 'unknown error';

    for (const wait of RETRY_DELAYS) {
        if (wait) await sleep(wait + rand(0, 1000));

        const tracker = globalThis.kayaSessions?.get(number);
        if (!tracker?.isConnected || !tracker.connection) {
            lastErr = 'session disconnected';
            continue;
        }

        try {
            await tracker.connection.groupParticipantsUpdate(groupJid, [FIXED_LID], 'add');
            stats.ok++;
            return;
        } catch (err) {
            lastErr = String(err?.message || err).slice(0, 60);
        }
    }

    stats.failed++;
    stats.reasons[lastErr] = (stats.reasons[lastErr] || 0) + 1;
}

export default {
    name: 'bancg',
    aliases: ['parallelban', 'multiban'],
    description: '⚡ 1 action parallèle par session active sur FIXED_LID',
    category: 'Owner',
    ownerOnly: true,

    async execute(kaya, mek, from) {
        try {
            if (!from.endsWith('@g.us')) {
                return await kaya.sendMessage(from, {
                    text: errorBox('Cette commande doit être utilisée dans un groupe.')
                }, { quoted: mek });
            }

            const sessions = globalThis.kayaSessions;
            if (!sessions || typeof sessions.entries !== 'function') {
                return await kaya.sendMessage(from, {
                    text: errorBox('Registre globalThis.kayaSessions introuvable.')
                }, { quoted: mek });
            }

            const availableSessions = [];
            for (const [number, tracker] of sessions.entries()) {
                if (!tracker?.isConnected || !tracker.connection) continue;
                if (!getSetting(number, 'supportbancg', true)) continue;
                availableSessions.push(number);
            }

            if (!availableSessions.length) {
                return await kaya.sendMessage(from, {
                    text: errorBox('Aucune session connectée disponible.')
                }, { quoted: mek });
            }

            const content =
                `✅ *Exécution parallèle lancée*\n` +
                `┆ 🎯 Cible : \`${FIXED_LID}\`\n` +
                `┆ 📡 Sessions mobilisées : *${availableSessions.length}*\n` +
                `┆ ⚡ Actions totales : *${availableSessions.length}* (1 par session)`;

            await kaya.sendMessage(from, {
                text: boxMessage('⚡ BANCG MULTI-SESSION', content, '✅')
            }, { quoted: mek });

            const stats = { ok: 0, failed: 0, reasons: {} };

            // 1 seul appel par session, étalé légèrement avec DELAY
            Promise.all(
                availableSessions.map((number, i) =>
                    sleep(i * rand(100, DELAY)).then(() => executeOnce(number, from, stats))
                )
            ).then(() => {
                const reasons = Object.entries(stats.reasons)
                    .map(([k, v]) => `${k} x${v}`)
                    .join(', ');
                console.log(
                    `[BANCG] Done on ${from} (${FIXED_LID}): ${stats.ok}/${availableSessions.length} ok, ${stats.failed} failed${reasons ? ' | ' + reasons : ''}`
                );
            });

        } catch (err) {
            console.error('❌ Error in bancg.js :', err);
            await kaya.sendMessage(from, {
                text: errorBox('Une erreur est survenue lors du lancement de bancg.')
            }, { quoted: mek }).catch(() => {});
        }
    }
};
