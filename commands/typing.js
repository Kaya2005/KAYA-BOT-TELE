// ==================== commands/typing.js ====================
import { getSetting, setSetting } from '../setting.js';
import { usageBox, successBox, errorBox, boxMessage } from '../setting/theme.js';
import { getString } from '../setting/language.js';

// Style des boutons :
//  'toggle' -> 1 seul bouton qui propose l'action inverse (le plus compact)
//  'list'   -> 1 seul bouton "Options" qui ouvre une liste (ON / OFF / STATUS)
const MENU_STYLE = 'toggle';

const actionMap = {
  on: 'on', oui: 'on', yes: 'on', '1': 'on',
  off: 'off', non: 'off', no: 'off', '0': 'off',
  status: 'status', statut: 'status', etat: 'status'
};

// Le champ "id" est lu par case.js (interactiveResponseMessage -> paramsJson.id)
// puis traité comme un texte tapé : il doit contenir le préfixe + la commande.
function quickReply(label, id) {
  return {
    name: 'quick_reply',
    buttonParamsJson: JSON.stringify({ display_text: label, id })
  };
}

function buildButtons(current, prefix) {
  if (MENU_STYLE === 'list') {
    return [{
      name: 'single_select',
      buttonParamsJson: JSON.stringify({
        title: '⌨️ Options',
        sections: [{
          title: 'Typing',
          rows: [
            { id: `${prefix}typing on`, title: '🟢 ON', description: 'Activer le mode typing' },
            { id: `${prefix}typing off`, title: '🔴 OFF', description: 'Désactiver le mode typing' },
            { id: `${prefix}typing status`, title: '📊 STATUS', description: "Voir l'état actuel" }
          ]
        }]
      })
    }];
  }

  // 'toggle' : un seul bouton, selon l'état actuel
  return [
    current
      ? quickReply('🔴 Désactiver', `${prefix}typing off`)
      : quickReply('🟢 Activer', `${prefix}typing on`)
  ];
}

async function sendMenu(kaya, mek, from, ownerId, prefix) {
  const current = Boolean(getSetting(ownerId, 'typing', false));

  const statusText = current
    ? getString(ownerId, 'mode_on')
    : getString(ownerId, 'mode_off');

  const content = `${getString(ownerId, 'typingStatusLabel')} : ${statusText}`;

  try {
    return await kaya.sendMessage(from, {
      text: boxMessage(getString(ownerId, 'typingMenuTitle'), content, '⌨️'),
      footer: 'Kaya-MD',
      interactiveButtons: buildButtons(current, prefix)
    }, { quoted: mek });

  } catch (e) {
    // Si le fork Baileys ne gère pas les boutons : retour au texte simple
    console.error('❌ typing.js buttons error:', e?.message || e);
    return await kaya.sendMessage(from, {
      text: usageBox(prefix, 'typing', '<on/off/status>')
    }, { quoted: mek });
  }
}

export default {
  name: 'typing',
  description: 'Enable or disable automatic typing mode',
  category: 'Owner',
  ownerOnly: true,

  async execute(kaya, mek, from, args, prefix) {
    const ownerId = kaya.user?.id
      ? kaya.user.id.split(':')[0].replace(/[^0-9]/g, '')
      : '';

    try {
      const rawAction = args[0]?.toLowerCase();

      // Sans argument : menu avec bouton(s)
      if (!rawAction) {
        return await sendMenu(kaya, mek, from, ownerId, prefix);
      }

      const action = actionMap[rawAction];

      if (!action) {
        return await kaya.sendMessage(from, {
          text: usageBox(prefix, 'typing', '<on/off/status>')
        }, { quoted: mek });
      }

      if (action === 'on') {
        setSetting(ownerId, 'typing', true);
        return await kaya.sendMessage(from, {
          text: successBox(getString(ownerId, 'typingEnabledMsg'))
        }, { quoted: mek });
      }

      if (action === 'off') {
        setSetting(ownerId, 'typing', false);
        return await kaya.sendMessage(from, {
          text: successBox(getString(ownerId, 'typingDisabledMsg'))
        }, { quoted: mek });
      }

      if (action === 'status') {
        return await sendMenu(kaya, mek, from, ownerId, prefix);
      }

    } catch (err) {
      console.error('❌ typing.js error:', err);
      return await kaya.sendMessage(from, {
        text: errorBox(getString(ownerId, 'typingError'))
      }, { quoted: mek });
    }
  }
};
