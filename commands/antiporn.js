
// ==========================================
// commands/antiporn.js
// ==========================================

import { downloadContentFromMessage } from '@whiskeysockets/baileys';
import { getSetting, setSetting } from '../setting.js';
import { boxMessage, errorBox, successBox } from '../setting/theme.js';
import { classifyImage } from '../lib/nsfw.js';
import { extractFrames } from '../lib/frames.js';
import checkAdminOrOwner from '../setting/checkAdminOrOwner.js';

const delay = (ms) => new Promise(resolve => setTimeout(resolve, ms));

const THRESHOLD = 0.6;
const MAX_WARNINGS = 3;

const MAX_SIZE = {
    sticker: 2 * 1024 * 1024,
    image: 8 * 1024 * 1024,
    video: 20 * 1024 * 1024
};

const ALL_TYPES = ['sticker', 'image', 'video'];

const TYPE_ALIASES = {
    sticker: 'sticker',
    stickers: 'sticker',
    image: 'image',
    images: 'image',
    photo: 'image',
    photos: 'image',
    video: 'video',
    videos: 'video',
    gif: 'video',
    gifs: 'video'
};

const MODE_LABEL = {
    delete: '🗑️ Delete',
    warn: '⚠️ Delete + Warn',
    kick: '🚪 Delete + Remove'
};

const resultCache = new Map();
const lastEvent = {};

// ------------------------------------------------------------------
// Reply system
// ------------------------------------------------------------------

const pending = new Map();
const TTL = 10 * 60 * 1000;

// Remove expired menus
function prune() {
    const now = Date.now();

    for (const [id, data] of pending) {
        if (data.expires <= now) pending.delete(id);
    }
}

// Get quoted message ID
function getStanzaId(mek) {
    return (
        mek?.msg?.contextInfo?.stanzaId ||
        mek?.message?.extendedTextMessage?.contextInfo?.stanzaId ||
        mek?.message?.imageMessage?.contextInfo?.stanzaId ||
        mek?.message?.videoMessage?.contextInfo?.stanzaId ||
        mek?.message?.documentMessage?.contextInfo?.stanzaId ||
        mek?.message?.stickerMessage?.contextInfo?.stanzaId ||
        mek?.message?.ephemeralMessage?.message?.extendedTextMessage?.contextInfo?.stanzaId ||
        mek?.message?.viewOnceMessage?.message?.imageMessage?.contextInfo?.stanzaId ||
        mek?.message?.viewOnceMessageV2?.message?.imageMessage?.contextInfo?.stanzaId
    );
}

// Get bot owner ID
const getOwnerId = (kaya) =>
    kaya.user?.id
        ? kaya.user.id.split(':')[0].replace(/[^0-9]/g, '')
        : '';

// Save last detection event
const note = (groupId, text) => {
    lastEvent[groupId] = {
        time: Date.now(),
        text
    };
};

// ------------------------------------------------------------------
// Status
// ------------------------------------------------------------------

function buildStatusContent(ownerId, groupId) {
    const enabled = getSetting(ownerId, 'antiporn', false, groupId);
    const mode = getSetting(ownerId, 'antipornMode', 'delete', groupId);
    const strict = getSetting(ownerId, 'antipornStrict', false, groupId);
    const types = getSetting(ownerId, 'antipornTypes', ALL_TYPES, groupId);

    let content = enabled
        ? `• 📊 *Status:* 🟢 Enabled\n` +
          `• ⚙️ *Mode:* ${MODE_LABEL[mode] || mode}\n` +
          `• 📦 *Checked:* ${types.join(', ')}\n` +
          `• 🔞 *Strict:* ${strict ? '🟢 ON' : '🔴 OFF'}`
        : '• 📊 *Status:* 🔴 Disabled';

    const last = lastEvent[groupId];

    content += last
        ? `\n• 🔍 *Last check:* ${last.text} (${Math.round((Date.now() - last.time) / 1000)}s ago)`
        : '\n• 🔍 *Last check:* No activity since restart';

    return content;
}

// ------------------------------------------------------------------
// Reply menus
// ------------------------------------------------------------------

async function sendReplyMenu(kaya, mek, from, menuType, content) {
    prune();

    const sent = await kaya.sendMessage(from, {
        text: boxMessage('ANTI PORN', content, '🛡️')
    }, { quoted: mek });

    if (sent?.key?.id) {
        pending.set(sent.key.id, {
            from,
            menuType,
            expires: Date.now() + TTL
        });
    }

    return sent;
}

// Main menu
async function sendMenu(kaya, mek, from, ownerId, groupId) {
    const status = buildStatusContent(ownerId, groupId);

    const menu =
        `${status}\n\n` +
        `📌 *Reply with a number:*\n\n` +
        `1. 🟢 ON — Delete detected content.\n` +
        `2. ⚠️ WARN — Delete and warn the user.\n` +
        `3. 🚪 KICK — Delete and remove the user.\n` +
        `4. 🔴 OFF — Disable protection.\n` +
        `5. 🔞 STRICT — Manage strict detection.\n` +
        `6. 📦 TYPES — Choose media to check.\n\n` +
        `🧪 *Test:* Reply to media with *.antiporn test*.`;

    return sendReplyMenu(kaya, mek, from, 'main', menu);
}

// Strict submenu
async function sendStrictMenu(kaya, mek, from) {
    const menu =
        `🔞 *STRICT MODE*\n\n` +
        `1. 🟢 ON — Also detect sexy content.\n` +
        `2. 🔴 OFF — Detect porn and hentai only.\n\n` +
        `📌 Reply with a number.`;

    return sendReplyMenu(kaya, mek, from, 'strict', menu);
}

// Media types submenu
async function sendTypesMenu(kaya, mek, from) {
    const menu =
        `📦 *CHECKED MEDIA TYPES*\n\n` +
        `1. 🌐 ALL — Stickers, images and videos.\n` +
        `2. 🏷️ STICKERS — Check stickers only.\n` +
        `3. 🖼️ IMAGES + VIDEOS — Check images and videos.\n\n` +
        `📌 Reply with a number.`;

    return sendReplyMenu(kaya, mek, from, 'types', menu);
}

// ------------------------------------------------------------------
// Message helpers
// ------------------------------------------------------------------

function unwrap(m) {
    for (let i = 0; i < 4; i++) {
        const inner =
            m?.ephemeralMessage?.message ||
            m?.viewOnceMessage?.message ||
            m?.viewOnceMessageV2?.message ||
            m?.viewOnceMessageV2Extension?.message ||
            m?.documentWithCaptionMessage?.message;

        if (!inner) break;
        m = inner;
    }

    return m;
}

// Identify supported media
function getMedia(mek) {
    const m = unwrap(mek.message);

    if (!m) return null;

    if (m.stickerMessage) {
        return {
            kind: 'sticker',
            msg: m.stickerMessage,
            dlType: 'sticker'
        };
    }

    if (m.imageMessage) {
        return {
            kind: 'image',
            msg: m.imageMessage,
            dlType: 'image'
        };
    }

    if (m.videoMessage) {
        return {
            kind: 'video',
            msg: m.videoMessage,
            dlType: 'video'
        };
    }

    if (
        m.documentMessage &&
        /^image\//.test(m.documentMessage.mimetype || '')
    ) {
        return {
            kind: 'image',
            msg: m.documentMessage,
            dlType: 'document'
        };
    }

    return null;
}

// Download media into a buffer
async function download(msg, dlType) {
    const stream = await downloadContentFromMessage(msg, dlType);

    let buffer = Buffer.alloc(0);

    for await (const chunk of stream) {
        buffer = Buffer.concat([buffer, chunk]);
    }

    return buffer;
}

// Merge scores from multiple frames
function mergeScores(list) {
    const out = {
        Porn: 0,
        Hentai: 0,
        Sexy: 0,
        Neutral: 0,
        Drawing: 0
    };

    for (const s of list) {
        for (const k of Object.keys(out)) {
            out[k] = Math.max(out[k], s[k] || 0);
        }
    }

    return out;
}

// ------------------------------------------------------------------
// Media analysis
// ------------------------------------------------------------------

async function analyse(media, isBad) {
    const { kind, msg, dlType } = media;

    if (kind !== 'video') {
        const buffer = await download(msg, dlType);

        return buffer.length
            ? await classifyImage(buffer)
            : null;
    }

    const all = [];

    // Check video thumbnail first
    if (msg.jpegThumbnail?.length) {
        const s = await classifyImage(Buffer.from(msg.jpegThumbnail));

        all.push(s);

        if (isBad(s)) return mergeScores(all);
    }

    // Download and analyse video frames
    const buffer = await download(msg, 'video');

    if (buffer.length) {
        const frames = await extractFrames(buffer, msg.seconds);

        for (const frame of frames) {
            const s = await classifyImage(frame);

            all.push(s);

            if (isBad(s)) break;
        }
    }

    return all.length ? mergeScores(all) : null;
}

// ------------------------------------------------------------------
// Apply reply selection
// ------------------------------------------------------------------

async function applyMainSelection(
    kaya,
    mek,
    from,
    ownerId,
    groupId,
    choice
) {
    switch (choice) {
        case '1': {
            setSetting(ownerId, 'antiporn', true, groupId);
            setSetting(ownerId, 'antipornMode', 'delete', groupId);

            return kaya.sendMessage(from, {
                text: successBox('🛡️ Anti porn enabled\n🗑️ *Delete mode*')
            }, { quoted: mek });
        }

        case '2': {
            setSetting(ownerId, 'antiporn', true, groupId);
            setSetting(ownerId, 'antipornMode', 'warn', groupId);

            return kaya.sendMessage(from, {
                text: successBox(
                    `🛡️ Anti porn enabled\n⚠️ *Delete + Warn*\n🚫 Remove after ${MAX_WARNINGS} warnings.`
                )
            }, { quoted: mek });
        }

        case '3': {
            setSetting(ownerId, 'antiporn', true, groupId);
            setSetting(ownerId, 'antipornMode', 'kick', groupId);

            return kaya.sendMessage(from, {
                text: successBox('🛡️ Anti porn enabled\n🚪 *Delete + Remove*')
            }, { quoted: mek });
        }

        case '4': {
            setSetting(ownerId, 'antiporn', false, groupId);

            return kaya.sendMessage(from, {
                text: boxMessage('ANTI PORN', '🔴 Protection disabled.', '❌')
            }, { quoted: mek });
        }

        case '5':
            return sendStrictMenu(kaya, mek, from);

        case '6':
            return sendTypesMenu(kaya, mek, from);

        default:
            return false;
    }
}

// Apply strict mode selection
async function applyStrictSelection(
    kaya,
    mek,
    from,
    ownerId,
    groupId,
    choice
) {
    if (!['1', '2'].includes(choice)) return false;

    const enabled = choice === '1';

    setSetting(ownerId, 'antipornStrict', enabled, groupId);

    return kaya.sendMessage(from, {
        text: boxMessage(
            'ANTI PORN',
            `${enabled ? '🟢' : '🔴'} Strict mode: *${enabled ? 'ON' : 'OFF'}*`,
            '🔞'
        )
    }, { quoted: mek });
}

// Apply media type selection
async function applyTypesSelection(
    kaya,
    mek,
    from,
    ownerId,
    groupId,
    choice
) {
    const typesMap = {
        '1': ALL_TYPES,
        '2': ['sticker'],
        '3': ['image', 'video']
    };

    const types = typesMap[choice];

    if (!types) return false;

    setSetting(ownerId, 'antipornTypes', types, groupId);

    const labels = {
        '1': '🌐 All media',
        '2': '🏷️ Stickers only',
        '3': '🖼️ Images and videos'
    };

    return kaya.sendMessage(from, {
        text: boxMessage(
            'ANTI PORN',
            `📦 Checked content: *${labels[choice]}*`,
            '⚙️'
        )
    }, { quoted: mek });
}

// ------------------------------------------------------------------
// Main command
// ------------------------------------------------------------------

export default {
    name: 'antiporn',
    aliases: ['antinsfw', 'antistickerporn'],
    description: 'Deletes pornographic stickers, images and videos in the group',
    category: 'Group',
    group: true,
    admin: true,
    botAdmin: true,

    async execute(kaya, mek, from, args, prefix) {
        try {
            const ownerId = getOwnerId(kaya);
            const groupId = from.split('@')[0];
            const action = args[0]?.toLowerCase();

            // Direct mode commands
            if (['on', 'delete', 'warn', 'kick'].includes(action)) {
                const mode = action === 'on' ? 'delete' : action;

                setSetting(ownerId, 'antiporn', true, groupId);
                setSetting(ownerId, 'antipornMode', mode, groupId);

                return kaya.sendMessage(from, {
                    text: successBox(
                        `🛡️ Anti porn enabled\n${MODE_LABEL[mode]}`
                    )
                }, { quoted: mek });
            }

            // Disable protection
            if (action === 'off') {
                setSetting(ownerId, 'antiporn', false, groupId);

                return kaya.sendMessage(from, {
                    text: boxMessage('ANTI PORN', '🔴 Protection disabled.', '❌')
                }, { quoted: mek });
            }

            // Configure checked media types
            if (action === 'types') {
                const list = [...new Set(
                    args.slice(1)
                        .map(a => TYPE_ALIASES[a.toLowerCase()])
                        .filter(Boolean)
                )];

                if (!list.length) {
                    return kaya.sendMessage(from, {
                        text: errorBox(
                            `⚠️ Usage: ${prefix}antiporn types sticker image video`
                        )
                    }, { quoted: mek });
                }

                setSetting(ownerId, 'antipornTypes', list, groupId);

                return kaya.sendMessage(from, {
                    text: boxMessage(
                        'ANTI PORN',
                        `📦 Checked content: *${list.join(', ')}*`,
                        '⚙️'
                    )
                }, { quoted: mek });
            }

            // Configure strict mode
            if (action === 'strict') {
                const value = args[1]?.toLowerCase();

                if (!['on', 'off'].includes(value)) {
                    return kaya.sendMessage(from, {
                        text: errorBox(
                            `⚠️ Usage: ${prefix}antiporn strict on|off`
                        )
                    }, { quoted: mek });
                }

                setSetting(
                    ownerId,
                    'antipornStrict',
                    value === 'on',
                    groupId
                );

                return kaya.sendMessage(from, {
                    text: boxMessage(
                        'ANTI PORN',
                        `${value === 'on' ? '🟢' : '🔴'} Strict mode: *${value.toUpperCase()}*`,
                        '⚙️'
                    )
                }, { quoted: mek });
            }

            // Test a quoted image, sticker or video
            if (action === 'test') {
                const q = mek.quoted;

                const kindMap = {
                    stickerMessage: 'sticker',
                    imageMessage: 'image',
                    videoMessage: 'video'
                };

                const kind = kindMap[q?.mtype];

                if (!kind) {
                    return kaya.sendMessage(from, {
                        text: errorBox(
                            `⚠️ Reply to an image, sticker or video with ${prefix}antiporn test`
                        )
                    }, { quoted: mek });
                }

                try {
                    const scores = await analyse(
                        {
                            kind,
                            msg: q,
                            dlType: kind
                        },
                        () => false
                    );

                    if (!scores) {
                        throw new Error('Could not read this file');
                    }

                    const pct = (n) => `${Math.round((n || 0) * 100)}%`;

                    const result =
                        `🔞 *Porn:* ${pct(scores.Porn)}\n` +
                        `🎭 *Hentai:* ${pct(scores.Hentai)}\n` +
                        `💋 *Sexy:* ${pct(scores.Sexy)}\n` +
                        `😇 *Neutral:* ${pct(scores.Neutral)}\n` +
                        `🎨 *Drawing:* ${pct(scores.Drawing)}\n\n` +
                        `📊 *Limit:* ${Math.round(THRESHOLD * 100)}% (Porn + Hentai)`;

                    return kaya.sendMessage(from, {
                        text: boxMessage('ANTI PORN TEST', result, '🧪')
                    }, { quoted: mek });

                } catch (e) {
                    return kaya.sendMessage(from, {
                        text: errorBox(`❌ Analysis failed:\n${e?.message || e}`)
                    }, { quoted: mek });
                }
            }

            // Show numbered menu
            return sendMenu(kaya, mek, from, ownerId, groupId);

        } catch (err) {
            console.error('❌ Antiporn error:', err);

            return kaya.sendMessage(from, {
                text: errorBox('❌ Antiporn error.')
            }, { quoted: mek }).catch(() => {});
        }
    },

    // ------------------------------------------------------------------
    // Universal reply handler
    // ------------------------------------------------------------------

    async handleReply(kaya, mek, from, body, ownerId) {
        try {
            prune();

            const stanzaId = getStanzaId(mek);

            if (!stanzaId) return false;

            const data = pending.get(stanzaId);

            if (!data) return false;

            if (data.expires <= Date.now()) {
                pending.delete(stanzaId);
                return false;
            }

            if (data.from !== from) return false;

            const choice = String(body || '').trim();

            const validChoices = {
                main: ['1', '2', '3', '4', '5', '6'],
                strict: ['1', '2'],
                types: ['1', '2', '3']
            };

            if (!validChoices[data.menuType]?.includes(choice)) {
                return false;
            }

            // Check user permissions
            const sender =
                mek.sender ||
                mek.key?.participant ||
                mek.key?.remoteJid;

            const status = await checkAdminOrOwner(kaya, from, sender);

            const metadata = await kaya.groupMetadata(from).catch(() => null);

            const participant = metadata?.participants?.find(p =>
                p.id === sender ||
                p.phoneNumber === sender ||
                p.lid === sender
            );

            const sudoList = getSetting(ownerId, 'sudo_list', []);
            const isSudo =
                Array.isArray(sudoList) && sudoList.includes(sender);

            const authorized =
                status?.isBotOwner ||
                participant?.admin ||
                participant?.isSuperAdmin ||
                isSudo;

            if (!authorized) {
                return kaya.sendMessage(from, {
                    text: errorBox(
                        '⛔ Only group admins, bot owner or sudo users can use this menu.'
                    )
                }, { quoted: mek });
            }

            // IMPORTANT:
            // Do not delete the menu after a successful selection.
            // The same menu can be reused until its 10-minute expiration.

            const groupId = from.split('@')[0];
            const actualOwnerId = ownerId || getOwnerId(kaya);

            if (data.menuType === 'main') {
                return applyMainSelection(
                    kaya,
                    mek,
                    from,
                    actualOwnerId,
                    groupId,
                    choice
                );
            }

            if (data.menuType === 'strict') {
                return applyStrictSelection(
                    kaya,
                    mek,
                    from,
                    actualOwnerId,
                    groupId,
                    choice
                );
            }

            if (data.menuType === 'types') {
                return applyTypesSelection(
                    kaya,
                    mek,
                    from,
                    actualOwnerId,
                    groupId,
                    choice
                );
            }

            return false;

        } catch (err) {
            console.error('❌ Antiporn reply error:', err);
            return false;
        }
    },

    // ------------------------------------------------------------------
    // NSFW detection
    // ------------------------------------------------------------------

    async detect(kaya, mek, from, body) {
        let noteGroup = null;

        try {
            if (!from.endsWith('@g.us') || mek.key?.fromMe) return;

            const media = getMedia(mek);

            if (!media) return;

            const ownerId = getOwnerId(kaya);
            const groupId = from.split('@')[0];

            if (!getSetting(ownerId, 'antiporn', false, groupId)) return;

            noteGroup = groupId;

            note(groupId, `${media.kind} received`);

            const types = getSetting(
                ownerId,
                'antipornTypes',
                ALL_TYPES,
                groupId
            );

            if (!types.includes(media.kind)) return;

            if (Number(media.msg.fileLength || 0) > MAX_SIZE[media.kind]) {
                if (media.kind !== 'video') return;
            }

            const strict = getSetting(
                ownerId,
                'antipornStrict',
                false,
                groupId
            );

            const scoreOf = (s) =>
                s.Porn + s.Hentai + (strict ? s.Sexy : 0);

            const isBad = (s) => scoreOf(s) >= THRESHOLD;

            // Reuse cached results for identical media
            const sha = media.msg.fileSha256
                ? Buffer.from(media.msg.fileSha256).toString('base64')
                : null;

            let scores = sha ? resultCache.get(sha) : null;

            if (!scores) {
                scores = await analyse(media, isBad);

                if (!scores) return;

                if (sha) {
                    resultCache.set(sha, scores);

                    if (resultCache.size > 500) {
                        resultCache.delete(
                            resultCache.keys().next().value
                        );
                    }
                }
            }

            note(
                groupId,
                `${media.kind} analysed, score ${scoreOf(scores).toFixed(2)}`
            );

            if (!isBad(scores)) return;

            const sender = mek.sender || mek.key.participant;

            // Exempt group administrators
            const metadata = await kaya.groupMetadata(from).catch(() => null);

            const participant = metadata?.participants?.find(p =>
                p.id === sender ||
                p.phoneNumber === sender ||
                p.lid === sender
            );

            if (participant?.admin || participant?.isSuperAdmin) return;

            note(
                groupId,
                `${media.kind} DELETED, score ${scoreOf(scores).toFixed(2)}`
            );

            await delay(300);

            await kaya.sendMessage(from, {
                delete: mek.key
            }).catch(() => {});

            const mode = getSetting(
                ownerId,
                'antipornMode',
                'delete',
                groupId
            );

            // Remove the sender immediately
            if (mode === 'kick') {
                await delay(1000);

                await kaya.groupParticipantsUpdate(
                    from,
                    [sender],
                    'remove'
                ).catch(() => {});

                return;
            }

            // Warn the sender and remove after maximum warnings
            if (mode === 'warn') {
                const key = `pornwarn_${sender}`;

                const warns =
                    Number(getSetting(ownerId, key, 0, groupId)) + 1;

                if (warns >= MAX_WARNINGS) {
                    setSetting(ownerId, key, 0, groupId);

                    await delay(1000);

                    await kaya.groupParticipantsUpdate(
                        from,
                        [sender],
                        'remove'
                    ).catch(() => {});

                    await kaya.sendMessage(from, {
                        text: `🚫 @${sender.split('@')[0]} *removed: pornographic content.*`,
                        mentions: [sender]
                    });

                } else {
                    setSetting(ownerId, key, warns, groupId);

                    await kaya.sendMessage(from, {
                        text:
                            `⚠️ *PORNOGRAPHIC CONTENT REMOVED*\n` +
                            `👤 *User:* @${sender.split('@')[0]}\n` +
                            `📊 *Warnings:* ${warns}/${MAX_WARNINGS}`,
                        mentions: [sender]
                    });
                }
            }

        } catch (err) {
            // Never crash the bot because of media analysis
            console.error(
                '❌ AntiPorn detect error:',
                err?.message || err
            );

            if (noteGroup) {
                note(noteGroup, `❌ ERROR: ${err?.message || err}`);
            }
        }
    }
};
