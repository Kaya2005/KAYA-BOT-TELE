// ================= commands/allprefix.js =================
import { getSetting, setSetting } from '../setting.js';
import { getBotName, sendWithBotImage } from '../setting/botAssets.js';
import { boxMessage, errorBox, successBox, usageBox } from '../setting/theme.js';
import { getString } from '../setting/language.js'; // 🌐 Import de la langue

// Le champ "id" est lu par case.js (interactiveResponseMessage -> paramsJson.id)
// puis traité comme un texte tapé : préfixe + commande.
// On utilise le VRAI préfixe du bot (pas celui tapé, qui peut être un symbole
// accepté seulement quand allPrefix est actif).
function getButtonPrefix(botId) {
  if (getSetting(botId, 'noPrefix', false)) return '';
  return getSetting(botId, 'prefix', '.');
}

// Un seul bouton : propose l'action inverse de l'état actuel
function buildButtons(botId, currentState) {
  const p = getButtonPrefix(botId);

  return [{
    name: 'quick_reply',
    buttonParamsJson: JSON.stringify(
      currentState
        ? { display_text: '🔴 Disable', id: `${p}allprefix off` }
        : { display_text: '🟢 Enable', id: `${p}allprefix on` }
    )
  }];
}

export default {
  name: 'allprefix',
  description: 'Enable or disable multi-prefix mode for the bot',
  category: 'System',
  ownerOnly: true,

  async execute(kaya, mek, from, args, prefix) {
    try {
      const botId = kaya.user.id.split(':')[0];

      // Même défaut que case.js (false), sinon l'affichage ne correspond pas au comportement réel
      const currentState = Boolean(getSetting(botId, 'allPrefix', false));
      const botName = getBotName(mek.sender);

      // ================= SHOW STATUS =================
      if (!args[0]) {
        const content =
          `*ʙᴏᴛ :* ${botName}\n\n` +
          `• *${getString(botId, 'allPrefixCurrentMode')} :* ${currentState ? `✅ ${getString(botId, 'allPrefixEnabled')}` : `❌ ${getString(botId, 'allPrefixDisabled')}`}`;

        const text = boxMessage(getString(botId, 'allPrefixStatusTitle'), content, '⚙️');

        try {
          return await kaya.sendMessage(from, {
            text,
            footer: 'Kaya-MD',
            interactiveButtons: buildButtons(botId, currentState)
          }, { quoted: mek });

        } catch (e) {
          // Si le fork Baileys ne gère pas les boutons : ancien affichage texte + image
          console.error('❌ allprefix buttons error:', e?.message || e);

          const fallback =
            `${content}\n\n` +
            `💡 *${getString(botId, 'allPrefixUsage')} :*\n` +
            `  • \`${prefix}allprefix on\`\n` +
            `  • \`${prefix}allprefix off\``;

          const caption = boxMessage(getString(botId, 'allPrefixStatusTitle'), fallback, '⚙️');

          return await sendWithBotImage(kaya, from, mek.sender, { caption });
        }
      }

      // ================= TOGGLE MODE =================
      const option = args[0].toLowerCase();
      let newState;

      if (option === 'on') {
        newState = true;
      } else if (option === 'off') {
        newState = false;
      } else {
        return await kaya.sendMessage(from, {
          text: usageBox(prefix, 'allprefix', '<on/off>')
        }, { quoted: mek });
      }

      setSetting(botId, 'allPrefix', newState);

      const updateContent =
        `*ʙᴏᴛ :* ${botName}\n\n` +
        `• *${getString(botId, 'allPrefixNewMode')} :* ${newState ? `✅ ${getString(botId, 'allPrefixMultiActive')}` : `❌ ${getString(botId, 'allPrefixStrictActive')}`}`;

      const caption = boxMessage(getString(botId, 'allPrefixUpdatedTitle'), updateContent, '✅');

      return await sendWithBotImage(kaya, from, mek.sender, { caption });

    } catch (err) {
      console.error('❌ allprefix.js error:', err);
      const botId = kaya.user?.id ? kaya.user.id.split(':')[0] : '';
      return await kaya.sendMessage(from, {
        text: errorBox(getString(botId, 'allPrefixError'))
      }, { quoted: mek });
    }
  }
};
