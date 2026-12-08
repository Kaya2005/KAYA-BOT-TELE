// ==================== commands/ai.js ====================
import APIs from '../lib/api.js';
import { usageBox, errorBox } from '../setting/theme.js';
import { getString } from '../setting/language.js';

const { knightChatAI, knightGptAI, fallbackChatAI } = APIs;

export default {
  name: 'ai',
  aliases: ['gpt', 'gemini'],
  description: 'Ask a question to the AI assistant',
  category: 'AI',
  ownerOnly: false,

  async execute(kaya, mek, from, args, prefix) {
    const ownerId = kaya.user?.id
      ? kaya.user.id.split(':')[0].replace(/[^0-9]/g, '')
      : '';

    try {
      const quotedText =
        mek?.message?.extendedTextMessage?.contextInfo?.quotedMessage?.conversation ||
        mek?.message?.extendedTextMessage?.contextInfo?.quotedMessage?.extendedTextMessage?.text ||
        '';

      const rawArgs = Array.isArray(args) ? args.join(' ').trim() : String(args || '').trim();
      const query = rawArgs || quotedText.trim();

      if (!query) {
        return await kaya.sendMessage(
          from,
          { text: usageBox(prefix, 'ai', '<question>') },
          { quoted: mek }
        );
      }

      if (mek?.key) {
        await kaya.sendMessage(from, { react: { text: '🤖', key: mek.key } }).catch(() => {});
      }

      let answer;
      const steps = [
        ['Knight chat', () => knightChatAI(query)],
        ['Knight gpt', () => knightGptAI(query)],
        ['Fallback', () => fallbackChatAI(query)],
      ];

      for (const [name, run] of steps) {
        try {
          answer = await run();
          if (answer) {
            console.log(`[ai] OK via ${name}`);
            break;
          }
        } catch (err) {
          console.log(`[ai] ${name} failed:`, err?.message || err);
        }
      }

      if (!answer) {
        const failedMsg =
          getString?.(ownerId, 'aiFailed') || 'Failed to get AI response. Try again later.';
        return await kaya.sendMessage(
          from,
          { text: errorBox(failedMsg) },
          { quoted: mek }
        );
      }

      return await kaya.sendMessage(
        from,
        { text: answer },
        { quoted: mek }
      );
    } catch (err) {
      console.error('❌ ai.js error:', err);
      const errMsg =
        getString?.(ownerId, 'aiError') || 'An error occurred. Please try again later.';
      return await kaya.sendMessage(
        from,
        { text: errorBox(errMsg) },
        { quoted: mek }
      );
    }
  }
};
