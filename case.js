// ==========================================
// FICHIER : case.js telegram
// Aligné sur la version web
// Traitement séquentiel des commandes
// UNIVERSAL REPLY SYSTEM
// ==========================================

import { getContentType } from "@whiskeysockets/baileys";
import fs from "fs";
import path from "path";
import { pathToFileURL } from "url";
import chalk from "chalk";
import decodeJid from "./setting/decodeJid.js";
import checkAdminOrOwner from "./setting/checkAdminOrOwner.js";
import { getSetting } from "./setting.js";
import { isBlacklisted } from "./lib/blacklist.js";
import { getString } from "./setting/language.js";

// ==========================================
// ANTI DELETE
// ==========================================

import { storeMessage } from "./commands/antidelete.js";

// ==========================================
// PATH
// ==========================================

const __dirname = path.resolve();

// ==========================================
// COMMANDES
// ==========================================

export const commands = new Map();
const commandsPath = path.join(__dirname, "commands");

// ==========================================
// TRACKERS
// ==========================================

const presenceTracker = new Map();
const cooldownTracker = new Map();
const chatbotCooldownTracker = new Map();

// Nettoyage périodique des trackers (évite les fuites mémoire)
setInterval(() => {
    const limit = Date.now() - 60 * 60 * 1000;

    for (const map of [
        presenceTracker,
        cooldownTracker,
        chatbotCooldownTracker
    ]) {
        for (const [key, time] of map) {
            if (time < limit) map.delete(key);
        }
    }
}, 10 * 60 * 1000).unref();

// ==========================================
// LISTE DES UTILITAIRES (anti-*)
// ==========================================

const UTILITIES = [
    "antibot",
    "antilink",
    "antitag",
    "antispam",
    "antistatus",
    "antigroupstatus",
    "antibadword",
    "antiflood",
    "antiporn",
    "antimention"
];

// ==========================================
// CHARGEMENT COMMANDES
// ==========================================

if (fs.existsSync(commandsPath)) {
    const commandFiles = fs
        .readdirSync(commandsPath)
        .filter(file => file.endsWith(".js"));

    for (const file of commandFiles) {
        try {
            const fileUrl = pathToFileURL(
                path.join(commandsPath, file)
            ).href;

            const cmdModule = await import(fileUrl);
            const cmd = cmdModule.default || cmdModule;

            if (cmd?.name) {
                commands.set(cmd.name.toLowerCase(), cmd);
            }

            const cmdAliases = cmd?.aliases || cmd?.alias;

            if (Array.isArray(cmdAliases)) {
                cmdAliases.forEach(alias => {
                    if (alias) {
                        commands.set(alias.toLowerCase(), cmd);
                    }
                });
            }

        } catch (error) {
            console.error(
                chalk.red(`[ERREUR] Impossible de charger ${file}:`),
                error
            );
        }
    }
}

// ==========================================
// HOOKS
// ==========================================

const HOOKS = [
    ...new Set(commands.values())
].filter(c => typeof c.hook === "function");

// ==========================================
// COMMANDES AVEC REPLY
// ==========================================

const REPLY_COMMANDS = [
    ...new Set(commands.values())
].filter(c => typeof c.handleReply === "function");

console.log(
    chalk.green(
        `[REPLY SYSTEM] ${REPLY_COMMANDS.length} commande(s) avec handleReply chargée(s).`
    )
);

// ==========================================
// EXTRACTION TEXTE / BOUTONS
// ==========================================

function extractMessageBody(message) {
    if (!message) {
        return {
            body: "",
            isButtonResponse: false,
            type: null
        };
    }

    const type = getContentType(message);

    const isButtonResponse = [
        "interactiveResponseMessage",
        "templateButtonReplyMessage",
        "buttonsResponseMessage"
    ].includes(type);

    let body = "";

    switch (type) {
        case "interactiveResponseMessage": {
            const paramsJson =
                message?.interactiveResponseMessage
                    ?.nativeFlowResponseMessage?.paramsJson;

            if (paramsJson) {
                try {
                    const parsed = JSON.parse(paramsJson);

                    body =
                        parsed.id ||
                        parsed.selectedId ||
                        parsed.command ||
                        "";

                } catch {
                    body = "";
                }
            }

            break;
        }

        case "templateButtonReplyMessage":
            body =
                message?.templateButtonReplyMessage?.selectedId || "";
            break;

        case "buttonsResponseMessage":
            body =
                message?.buttonsResponseMessage?.selectedButtonId || "";
            break;

        case "conversation":
            body = message?.conversation || "";
            break;

        case "extendedTextMessage":
            body = message?.extendedTextMessage?.text || "";
            break;

        case "imageMessage":
            body = message?.imageMessage?.caption || "";
            break;

        case "videoMessage":
            body = message?.videoMessage?.caption || "";
            break;

        default:
            body = "";
    }

    return {
        body,
        isButtonResponse,
        type
    };
}

// ==========================================
// EXTRACTION DU MESSAGE AUQUEL ON RÉPOND
// ==========================================

function getReplyStanzaId(mek) {
    return (
        mek?.msg?.contextInfo?.stanzaId ||
        mek?.message?.extendedTextMessage?.contextInfo?.stanzaId ||
        mek?.message?.imageMessage?.contextInfo?.stanzaId ||
        mek?.message?.videoMessage?.contextInfo?.stanzaId ||
        mek?.message?.documentMessage?.contextInfo?.stanzaId ||
        mek?.message?.audioMessage?.contextInfo?.stanzaId ||
        mek?.message?.interactiveResponseMessage?.contextInfo?.stanzaId ||
        mek?.message?.templateButtonReplyMessage?.contextInfo?.stanzaId ||
        mek?.message?.buttonsResponseMessage?.contextInfo?.stanzaId ||
        null
    );
}

// ==========================================
// UNIVERSAL REPLY HANDLER
// ==========================================

async function handleUniversalReply(
    kaya,
    mek,
    from,
    body,
    ownerId
) {
    if (!body || !body.trim()) {
        return false;
    }

    const stanzaId = getReplyStanzaId(mek);

    // Une réponse doit être liée à un message précis
    if (!stanzaId) {
        return false;
    }

    if (!REPLY_COMMANDS.length) {
        return false;
    }

    for (const replyCmd of REPLY_COMMANDS) {
        try {
            const handled = await replyCmd.handleReply(
                kaya,
                mek,
                from,
                body,
                ownerId
            );

            if (handled === true) {
                console.log(
                    chalk.green(
                        `[REPLY] Réponse traitée par ${replyCmd.name}`
                    )
                );

                return true;
            }

        } catch (error) {
            console.error(
                chalk.red(`[REPLY ERROR - ${replyCmd.name}]:`),
                error?.stack || error
            );
        }
    }

    return false;
}

// ==========================================
// HANDLER PRINCIPAL
// ==========================================

export default async function caseHandler(
    kaya,
    mek,
    chatUpdate,
    store = null
) {
    try {

        // ==========================================
        // VALIDATION
        // ==========================================

        const isNewsletter =
            mek?.key?.remoteJid?.endsWith("@newsletter");

        if (
            !mek ||
            !mek.key ||
            !mek.key.id ||
            mek.key.id.startsWith("BAE5") ||
            (!mek.message && !isNewsletter)
        ) {
            return;
        }

        const sender = mek.sender;
        const from = mek.key.remoteJid;

        if (!from) {
            return;
        }

        // ==========================================
        // POSTS DE CHAÎNES : NEWSLETTER
        // ==========================================

        if (isNewsletter) {
            const autoReactCh = commands.get("autoreactch");

            if (
                autoReactCh &&
                typeof autoReactCh.listen === "function"
            ) {
                await autoReactCh
                    .listen(kaya, mek, from)
                    .catch(() => {});
            }

            const autoChannel = commands.get("autochannel");

            if (
                autoChannel &&
                typeof autoChannel.listen === "function"
            ) {
                await autoChannel
                    .listen(kaya, mek, from)
                    .catch(() => {});
            }

            if (!mek.message) {
                return;
            }
        }

        const isGroup = from.endsWith("@g.us");

        const ownerId = kaya.user?.id
            ? kaya.user.id.split(":")[0]
            : "";

        const groupId = from.split("@")[0];

        // ==========================================
        // ANTI DELETE
        // ==========================================

        if (
            getSetting(
                ownerId,
                "antidelete",
                false,
                isGroup ? groupId : null
            )
        ) {
            try {
                storeMessage(kaya, mek);
            } catch (error) {
                console.error("[ANTIDELETE STORE ERROR]:", error);
            }
        }

        // ==========================================
        // STATUS
        // ==========================================

        if (from === "status@broadcast") {
            const autostatus = commands.get("autostatus");

            if (
                autostatus &&
                typeof autostatus.detect === "function"
            ) {
                await autostatus
                    .detect(kaya, mek, from)
                    .catch(() => {});
            }

            return;
        }

        // ==========================================
        // EXTRACTION TEXTE & RÉPONSES BOUTONS
        // ==========================================

        const {
            body,
            isButtonResponse,
            type
        } = extractMessageBody(mek.message);

        // ==========================================
        // HOOKS
        // ==========================================

        if (
            isGroup ||
            from.endsWith("@s.whatsapp.net") ||
            from.endsWith("@lid")
        ) {
            for (const h of HOOKS) {
                try {
                    await h.hook(kaya, mek, from, body, ownerId);

                } catch (error) {
                    console.error(
                        `[HOOK ERROR - ${h.name}]:`,
                        error?.message || error
                    );
                }
            }
        }

        // ==========================================
        // DÉTECTION COMMANDE
        // ==========================================

        let isCommand = false;
        let commandName = "";
        let prefix = "";
        let args = [];

        const userPrefix = getSetting(ownerId, "prefix", ".");

        const isAllPrefixEnabled = Boolean(
            getSetting(ownerId, "allPrefix", false)
        );

        const noPrefixEnabled = Boolean(
            getSetting(ownerId, "noPrefix", false)
        );

        if (body) {
            const trimmedBody = body.trim();

            if (trimmedBody) {
                const splitArgs = trimmedBody.split(/\s+/);

                const firstWord =
                    splitArgs[0]?.toLowerCase() || "";

                // NO PREFIX (ou clic de bouton : l'id est le nom de la commande)
                if (noPrefixEnabled || isButtonResponse) {
                    if (commands.has(firstWord)) {
                        prefix = isButtonResponse
                            ? (userPrefix || ".")
                            : "";

                        args = splitArgs;
                        commandName = firstWord;
                        isCommand = true;
                    }
                }

                // PRÉFIXE NORMAL
                if (
                    !isCommand &&
                    userPrefix &&
                    trimmedBody.startsWith(userPrefix)
                ) {
                    prefix = userPrefix;

                    const commandText = trimmedBody
                        .slice(userPrefix.length)
                        .trim();

                    args = commandText
                        ? commandText.split(/\s+/)
                        : [];

                    const rawCmd = args[0]?.toLowerCase();

                    if (rawCmd && commands.has(rawCmd)) {
                        commandName = rawCmd;
                        isCommand = true;
                    }
                }

                // MULTI PREFIX
                if (
                    !isCommand &&
                    isAllPrefixEnabled &&
                    /^[\p{Extended_Pictographic}\p{S}\p{P}]/u.test(trimmedBody)
                ) {
                    const match = trimmedBody.match(
                        /^[\p{Extended_Pictographic}\p{S}\p{P}]/u
                    );

                    if (match) {
                        prefix = match[0];

                        const commandText = trimmedBody
                            .slice(prefix.length)
                            .trim();

                        args = commandText
                            ? commandText.split(/\s+/)
                            : [];

                        const rawCmd = args[0]?.toLowerCase();

                        if (rawCmd && commands.has(rawCmd)) {
                            commandName = rawCmd;
                            isCommand = true;
                        }
                    }
                }
            }
        }

        // ==========================================
        // UNIVERSAL REPLY HANDLER
        // ==========================================

        if (!isCommand && body) {
            const handled = await handleUniversalReply(
                kaya,
                mek,
                from,
                body,
                ownerId
            );

            if (handled) {
                return;
            }
        }

        // ==========================================
        // UTILITAIRES ACTIFS
        // ==========================================

        let hasActiveUtility = false;

        for (const utilName of UTILITIES) {
            if (
                getSetting(
                    ownerId,
                    utilName,
                    false,
                    isGroup ? groupId : null
                )
            ) {
                hasActiveUtility = true;
                break;
            }
        }

        // ==========================================
        // AUTO REACT / CHATBOT / PRÉSENCE
        // ==========================================

        const isAutoReactActive = Boolean(
            getSetting(ownerId, "autoreact", false)
        );

        const chatbotMode = getSetting(
            ownerId,
            "chatbot_mode",
            "off"
        );

        const isChatbotActive = chatbotMode !== "off";

        const isTypingActive = Boolean(
            getSetting(ownerId, "typing", false)
        );

        const isRecordingActive = Boolean(
            getSetting(ownerId, "recording", false)
        );

        // ==========================================
        // MESSAGE SANS TRAITEMENT
        // ==========================================

        if (
            !isCommand &&
            !hasActiveUtility &&
            !isAutoReactActive &&
            !isChatbotActive &&
            !isTypingActive &&
            !isRecordingActive &&
            !isNewsletter
        ) {
            return;
        }

        // ==========================================
        // CHATBOT
        // ==========================================

        if (!isCommand && isChatbotActive) {
            const isMedia = [
                "imageMessage",
                "videoMessage",
                "stickerMessage",
                "documentMessage",
                "audioMessage"
            ].includes(type);

            if (!isMedia && body) {
                const chatbotModule = commands.get("chatbot");

                if (
                    chatbotModule &&
                    typeof chatbotModule.listen === "function"
                ) {
                    const chatbotKey = `${ownerId}:${from}`;

                    const lastChatbotMessage =
                        chatbotCooldownTracker.get(chatbotKey) || 0;

                    if (Date.now() - lastChatbotMessage >= 4000) {
                        chatbotCooldownTracker.set(
                            chatbotKey,
                            Date.now()
                        );

                        try {
                            await chatbotModule.listen(
                                kaya,
                                mek,
                                from,
                                body,
                                ownerId
                            );

                        } catch (error) {
                            console.error(
                                "[CHATBOT ERROR]:",
                                error?.message || error
                            );
                        }
                    }
                }
            }
        }

        // ==========================================
        // PRÉSENCE (Typing / Recording)
        // ==========================================

        const lastPresence = presenceTracker.get(from) || 0;

        if (
            Math.random() > 0.4 &&
            Date.now() - lastPresence > 30000
        ) {
            let presenceSent = false;

            if (isTypingActive) {
                await kaya
                    .sendPresenceUpdate("composing", from)
                    .catch(() => {});

                presenceSent = true;
            }

            if (isRecordingActive) {
                await kaya
                    .sendPresenceUpdate("recording", from)
                    .catch(() => {});

                presenceSent = true;
            }

            if (presenceSent) {
                presenceTracker.set(from, Date.now());
            }
        }

        // ==========================================
        // AUTO REACT
        // ==========================================

        if (isAutoReactActive) {
            const autoReact = commands.get("autoreact");

            if (
                autoReact &&
                typeof autoReact.listen === "function"
            ) {
                await autoReact
                    .listen(kaya, mek, from)
                    .catch(() => {});
            }
        }

        // ==========================================
        // UTILITAIRES
        // ==========================================

        if (hasActiveUtility) {
            await executeUtilities(
                kaya,
                mek,
                from,
                body,
                ownerId,
                groupId,
                isGroup
            );
        }

        // ==========================================
        // PAS UNE COMMANDE
        // ==========================================

        if (!isCommand) {
            return;
        }

        // ==========================================
        // OWNER / SUDO
        // ==========================================

        const status = await checkAdminOrOwner(kaya, from, sender);

        const sudoList = getSetting(ownerId, "sudo_list", []);

        const isSudo =
            Array.isArray(sudoList) &&
            sudoList.includes(sender);

        // ==========================================
        // MODE PRIVÉ
        // ==========================================

        if (!mek.key.fromMe) {
            const privateMode = getSetting(
                ownerId,
                "privateMode",
                false
            );

            const blockInbox = getSetting(
                ownerId,
                "blockInbox",
                false
            );

            const lowerBody = body.toLowerCase();

            const isPairCommand =
                lowerBody.startsWith(`${userPrefix}pair`) ||
                lowerBody.startsWith("pair");

            if (!isPairCommand) {
                if (privateMode || (blockInbox && !isGroup)) {
                    if (!status.isBotOwner && !isSudo) {
                        return;
                    }
                }
            }
        }

        // ==========================================
        // UTILISATEUR BANNI / BLACKLIST
        // ==========================================

        if (
            getSetting(ownerId, `banned_${sender}`, false) ||
            isBlacklisted(sender) ||
            isBlacklisted(mek.key?.participantAlt)
        ) {
            return;
        }

        // ==========================================
        // RÉCUPÉRATION COMMANDE
        // ==========================================

        const rawCommand = args.shift();

        if (!rawCommand) {
            return;
        }

        const command = rawCommand.toLowerCase();

        const cmd = commands.get(command);

        if (!cmd) {
            return;
        }

        // ==========================================
        // OWNER ONLY
        // ==========================================

        if (
            cmd.ownerOnly &&
            !status.isBotOwner &&
            !isSudo
        ) {
            return await kaya.sendMessage(
                from,
                { text: getString(ownerId, "ownerOnly") },
                { quoted: mek }
            );
        }

        // ==========================================
        // GROUP ONLY
        // ==========================================

        if (cmd.group && !isGroup) {
            return await kaya.sendMessage(
                from,
                { text: getString(ownerId, "groupOnly") },
                { quoted: mek }
            );
        }

        // ==========================================
        // ADMIN ONLY
        // ==========================================

        if (cmd.admin && !status.isAdmin) {
            return await kaya.sendMessage(
                from,
                { text: getString(ownerId, "adminOnly") },
                { quoted: mek }
            );
        }

        // ==========================================
        // ANTI FLOOD
        // (plus court pour un clic de bouton : 1 s au lieu de 3 s)
        // ==========================================

        const cooldownMs = isButtonResponse ? 1000 : 3000;

        const lastCommandTime = cooldownTracker.get(sender) || 0;

        if (Date.now() - lastCommandTime < cooldownMs) {
            console.log(
                chalk.yellow(
                    `[ANTI-FLOOD] Commande ${command} ignorée pour ${sender}`
                )
            );

            return;
        }

        cooldownTracker.set(sender, Date.now());

        // ==========================================
        // BOT ADMIN
        // ==========================================

        if (cmd.botAdmin) {
            const metadata = await kaya
                .groupMetadata(from)
                .catch(() => null);

            if (!metadata) {
                return await kaya.sendMessage(
                    from,
                    { text: getString(ownerId, "errorOccurred") },
                    { quoted: mek }
                );
            }

            const botNumber = decodeJid(kaya.user.id).split("@")[0];

            const botData = metadata.participants.find(
                participant => {
                    const participantNumber = (
                        participant.phoneNumber ||
                        decodeJid(participant.id)
                    ).split("@")[0];

                    return participantNumber === botNumber;
                }
            );

            if (!botData || botData.admin === null) {
                return await kaya.sendMessage(
                    from,
                    { text: getString(ownerId, "botAdmin") },
                    { quoted: mek }
                );
            }
        }

        // ==========================================
        // LOG & STATS
        // ==========================================

        globalThis.kayaStats ??= {
            commands: 0,
            byName: {},
            since: Date.now()
        };

        globalThis.kayaStats.commands++;

        globalThis.kayaStats.byName[command] =
            (globalThis.kayaStats.byName[command] || 0) + 1;

        console.log(
            chalk.black(chalk.bgWhite("[ CMD ]")),
            chalk.green(command),
            isButtonResponse ? chalk.magenta("(BTN)") : "",
            "from",
            chalk.blue(mek.pushName || from)
        );

        // ==========================================
        // EXÉCUTION COMMANDE
        // ==========================================

        try {
            // Proxy propre à CETTE commande : force le reply (quoted: mek)
            // si non spécifié, sans modifier kaya.sendMessage globalement
            const kayaCmd = new Proxy(kaya, {
                get(target, prop) {
                    if (prop === "sendMessage") {
                        return (jid, content, options = {}) =>
                            target.sendMessage(
                                jid,
                                content,
                                options.quoted
                                    ? options
                                    : { ...options, quoted: mek }
                            );
                    }

                    const value = Reflect.get(target, prop, target);

                    return typeof value === "function"
                        ? value.bind(target)
                        : value;
                }
            });

            if (typeof cmd.execute === "function") {
                await cmd.execute(kayaCmd, mek, from, args, prefix);

            } else if (typeof cmd.run === "function") {
                await cmd.run(kayaCmd, mek, args, prefix);
            }

        } catch (cmdErr) {
            console.error(
                chalk.red(`[ERREUR COMMANDE] (${command}):`),
                cmdErr.stack || cmdErr
            );

            await kaya
                .sendMessage(
                    from,
                    { text: getString(ownerId, "errorOccurred") },
                    { quoted: mek }
                )
                .catch(() => {});
        }

    } catch (err) {
        console.error(
            chalk.red("[ERROR case.js]:"),
            err.stack || err
        );
    }
}

// ==========================================
// EXÉCUTION DES UTILITAIRES
// ==========================================

async function executeUtilities(
    kaya,
    mek,
    from,
    body,
    ownerId,
    groupId,
    isGroup
) {
    for (const name of UTILITIES) {
        const isEnabled = getSetting(
            ownerId,
            name,
            false,
            isGroup ? groupId : null
        );

        if (!isEnabled) {
            continue;
        }

        const util = commands.get(name);

        if (util && typeof util.detect === "function") {
            try {
                await util.detect(kaya, mek, from, body);

            } catch (error) {
                console.error(
                    `[UTILITY ERROR - ${name}]:`,
                    error
                );
            }
        }
    }
}
