// ==========================================
// PAIRING FILE - pair.js bot telegram
// Aligné sur la version web
// ==========================================

import {
    default as makeWASocket,
    jidDecode,
    DisconnectReason,
    useMultiFileAuthState,
    Browsers,
    getContentType,
    fetchLatestBaileysVersion
} from "@whiskeysockets/baileys";

import { Boom } from "@hapi/boom";
import fs from "fs";
import path from "path";
import pino from "pino";
import { fileURLToPath } from "url";

// ==========================================
// HANDLER PRINCIPAL
// ==========================================

import handler from "./case.js";

import {
    connectionMessage,
    updateMessage,
    getBotName,
    sendWithBotImage
} from "./setting/botAssets.js";

import { getContextInfo } from "./setting/contextInfo.js";

import { getSetting, setSetting } from "./setting.js";

// ==========================================
// SEND QUEUE
// ==========================================

import {
    sendLimited,
    destroySendQueue
} from "./utils/kayaUtils.js";

// ==========================================
// MODE ONLINE
// ==========================================

import { startAlwaysOnline } from "./commands/online.js";

// ==========================================
// ANTI DELETE
// ==========================================

import { handleAntiDelete } from "./commands/antidelete.js";

// ==========================================
// PATHS
// ==========================================

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const BASE_DIR = fs.existsSync("/home/container/Kaya-MD")
    ? "/home/container/Kaya-MD"
    : process.cwd();

const PAIRING_DIR = path.join(
    BASE_DIR,
    "richstore",
    "pairing"
);

if (!fs.existsSync(PAIRING_DIR)) {
    fs.mkdirSync(PAIRING_DIR, { recursive: true });
}

// ==========================================
// VERSION WHATSAPP (mise en cache 1h)
// ==========================================

let cachedVersion = null;
let cachedVersionAt = 0;

async function getWaVersion() {
    const now = Date.now();

    if (cachedVersion && now - cachedVersionAt < 60 * 60 * 1000) {
        return cachedVersion;
    }

    try {
        const { version } = await fetchLatestBaileysVersion();

        cachedVersion = version;
        cachedVersionAt = now;

        return version;

    } catch (err) {
        console.error(
            "[VERSION] ⚠️ Impossible de récupérer la version WhatsApp:",
            err.message
        );

        return cachedVersion || undefined;
    }
}

// ==========================================
// PAIRING REQUESTS (TELEGRAM)
// ==========================================

const processingRequests = new Set();

export function watchPairingRequests() {
    setInterval(() => {
        if (!fs.existsSync(PAIRING_DIR)) return;

        const files = fs.readdirSync(PAIRING_DIR);

        for (const file of files) {
            if (!file.startsWith("request_")) continue;

            try {
                const filePath = path.join(PAIRING_DIR, file);

                const data = JSON.parse(
                    fs.readFileSync(filePath, "utf-8")
                );

                const teleId = file
                    .replace("request_", "")
                    .replace(".json", "");

                const cleanNumber = (data.jid || "")
                    .replace(/[^0-9]/g, "");

                const requestKey = `${teleId}_${cleanNumber}`;

                if (processingRequests.has(requestKey)) {
                    fs.unlinkSync(filePath);
                    continue;
                }

                console.log(
                    `[WATCHER] 📥 Demande de pairing détectée pour : ${data.jid}`
                );

                fs.unlinkSync(filePath);

                processingRequests.add(requestKey);

                startpairing(
                    data.jid,
                    teleId,
                    data.name || "Client WhatsApp"
                )
                    .catch(error => {
                        console.error(
                            `[WATCHER] ❌ Erreur startpairing pour ${data.jid}:`,
                            error
                        );
                    })
                    .finally(() => {
                        processingRequests.delete(requestKey);
                    });

            } catch (error) {
                console.error(
                    "[WATCHER] ❌ Erreur traitement demande:",
                    error
                );
            }
        }
    }, 5000);
}

// ==========================================
// RESTAURATION DES SESSIONS (par lots de 5)
// ==========================================

export async function restoreSessions() {
    if (!fs.existsSync(PAIRING_DIR)) return;

    const folders = fs.readdirSync(PAIRING_DIR);

    const validFolders = [];

    for (const folder of folders) {
        if (
            folder.startsWith("request_") ||
            folder.startsWith("pairing_") ||
            folder.endsWith(".json")
        ) {
            continue;
        }

        const sessionPath = path.join(PAIRING_DIR, folder);

        if (!fs.lstatSync(sessionPath).isDirectory()) continue;

        const credsPath = path.join(sessionPath, "creds.json");

        if (!fs.existsSync(credsPath)) continue;

        // Ignorer et supprimer les sessions jamais appairées
        try {
            const creds = JSON.parse(
                fs.readFileSync(credsPath, "utf-8")
            );

            if (!creds.me) {
                console.log(
                    `[RESTORE] 🧹 Session non appairée supprimée : ${folder}`
                );

                deleteFolderRecursive(sessionPath);

                continue;
            }

        } catch {
            continue;
        }

        let teleId = "default";
        let userName = "Client WhatsApp";

        const metaPath = path.join(sessionPath, "metadata.json");

        if (fs.existsSync(metaPath)) {
            try {
                const meta = JSON.parse(
                    fs.readFileSync(metaPath, "utf-8")
                );

                teleId = meta.teleId || "default";
                userName = meta.userName || "Client WhatsApp";

            } catch {}
        }

        validFolders.push({
            folder,
            teleId,
            userName
        });
    }

    const batchSize = 5;

    for (let i = 0; i < validFolders.length; i += batchSize) {
        const batch = validFolders.slice(i, i + batchSize);

        await Promise.all(
            batch.map(async ({ folder, teleId, userName }) => {
                console.log(
                    `[RESTORE] 🔄 Restauration de la session : ${folder} (TeleID: ${teleId})`
                );

                try {
                    await startpairing(folder, teleId, userName);

                } catch (error) {
                    console.error(
                        `[RESTORE] ❌ Erreur restauration ${folder}:`,
                        error.message
                    );
                }
            })
        );

        await new Promise(resolve => setTimeout(resolve, 500));
    }
}

// ==========================================
// TRACKER
// ==========================================

const rentbotTracker = new Map();

// Registre des sessions (utilisé par autochannel)
globalThis.kayaSessions = rentbotTracker;

const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

// ==========================================
// SUPPRESSION DOSSIER
// ==========================================

function deleteFolderRecursive(folderPath) {
    if (!fs.existsSync(folderPath)) return;

    fs.readdirSync(folderPath).forEach(file => {
        const curPath = path.join(folderPath, file);

        if (fs.lstatSync(curPath).isDirectory()) {
            deleteFolderRecursive(curPath);
        } else {
            fs.unlinkSync(curPath);
        }
    });

    fs.rmdirSync(folderPath);
}

// ==========================================
// FERMETURE PROPRE D'UNE CONNEXION
// ==========================================

function closeConnection(conn) {
    if (!conn) return;

    try {
        destroySendQueue(conn);
    } catch {}

    try {
        conn.ev.removeAllListeners("connection.update");
        conn.ev.removeAllListeners("creds.update");
        conn.ev.removeAllListeners("messages.upsert");
        conn.ev.removeAllListeners("messages.update");
        conn.ev.removeAllListeners("group-participants.update");
    } catch {}

    try {
        conn.ws?.close();
    } catch {}

    try {
        conn.end();
    } catch {}
}

// ==========================================
// FICHIERS DE PAIRING (numéro + teleId)
// ==========================================

function removePairingFiles(number, teleId) {
    const files = [
        path.join(PAIRING_DIR, `pairing_${number}.json`)
    ];

    if (teleId && teleId !== "default") {
        files.push(
            path.join(PAIRING_DIR, `pairing_${teleId}.json`)
        );
    }

    for (const f of files) {
        try {
            if (fs.existsSync(f)) fs.unlinkSync(f);
        } catch {}
    }
}

// ==========================================
// CLEANUP SESSION COMPLÈTE (déconnexion)
// ==========================================

export function forceCleanupSession(
    number,
    teleId = "default"
) {
    console.log(
        `[CLEANUP] 🧹 Nettoyage de la session pour : ${number}`
    );

    const cleanNumber = number.replace(/[^0-9]/g, "");

    const sessionPath = path.join(PAIRING_DIR, cleanNumber);

    if (rentbotTracker.has(cleanNumber)) {
        const tracker = rentbotTracker.get(cleanNumber);

        closeConnection(tracker.connection);

        rentbotTracker.delete(cleanNumber);
    }

    if (fs.existsSync(sessionPath)) {
        deleteFolderRecursive(sessionPath);
    }

    removePairingFiles(cleanNumber, teleId);

    const configDir = path.join(
        BASE_DIR,
        "userall",
        cleanNumber
    );

    if (fs.existsSync(configDir)) {
        deleteFolderRecursive(configDir);
    }
}

// ==========================================
// CLEANUP SESSION NON APPAIRÉE
// (ne touche pas à userall)
// ==========================================

function cleanupUnpairedSession(
    number,
    teleId,
    kaya,
    sessionPath
) {
    closeConnection(kaya);

    rentbotTracker.delete(number);

    try {
        deleteFolderRecursive(sessionPath);
    } catch {}

    removePairingFiles(number, teleId);
}

// ==========================================
// MESSAGE CONNEXION / UPDATE
// ==========================================

async function sendConnectionOrUpdateMessage(
    kaya,
    ownerCleanId,
    statusFile
) {
    const botName = getBotName(ownerCleanId);

    let messageText = "";

    if (fs.existsSync(statusFile)) {
        try {
            const updateData = JSON.parse(
                fs.readFileSync(statusFile, "utf-8")
            );

            fs.unlinkSync(statusFile);

            messageText = updateMessage(updateData, botName);

        } catch (err) {
            console.error(
                "❌ Erreur lecture update_status.json:",
                err.message
            );

            if (fs.existsSync(statusFile)) {
                fs.unlinkSync(statusFile);
            }
        }
    }

    if (!messageText) {
        messageText = connectionMessage(botName);
    }

    await sendWithBotImage(
        kaya,
        ownerCleanId + "@s.whatsapp.net",
        ownerCleanId,
        {
            caption: messageText,
            contextInfo: getContextInfo(ownerCleanId)
        }
    );
}

// ==========================================
// START PAIRING
// ==========================================

export default async function startpairing(
    nexusDevNumber,
    teleId = "default",
    userName = "Client WhatsApp",
    attempt = 0
) {
    const number = nexusDevNumber.replace(/[^0-9]/g, "");

    if (!number || number.length < 9) {
        console.error(
            `[PAIRING] ❌ Numéro invalide : ${nexusDevNumber}`
        );

        throw new Error(
            "Numéro invalide (minimum 9 chiffres requis)"
        );
    }

    const instanceId = Math.random()
        .toString(36)
        .substring(2, 6)
        .toUpperCase();

    const logPrefix = `[${number} | ID:${instanceId}]`;

    if (rentbotTracker.has(number)) {
        const oldTracker = rentbotTracker.get(number);

        closeConnection(oldTracker.connection);

        rentbotTracker.delete(number);
    }

    let isReady = false;
    let pairingCodeRequested = false;

    const tracker = {
        connection: null,
        isConnected: false,
        status: "starting"
    };

    rentbotTracker.set(number, tracker);

    const sessionPath = path.join(PAIRING_DIR, number);

    if (!fs.existsSync(sessionPath)) {
        fs.mkdirSync(sessionPath, { recursive: true });
    }

    const metadataPath = path.join(sessionPath, "metadata.json");

    if (fs.existsSync(metadataPath)) {
        try {
            const existingMeta = JSON.parse(
                fs.readFileSync(metadataPath, "utf-8")
            );

            if (
                teleId === "default" &&
                existingMeta.teleId &&
                existingMeta.teleId !== "default"
            ) {
                teleId = existingMeta.teleId;
            }

            if (
                userName === "Client WhatsApp" &&
                existingMeta.userName &&
                existingMeta.userName !== "Client WhatsApp"
            ) {
                userName = existingMeta.userName;
            }

        } catch {}
    }

    fs.writeFileSync(
        metadataPath,
        JSON.stringify(
            {
                number: nexusDevNumber,
                teleId,
                userName,
                timestamp: new Date().toISOString()
            },
            null,
            2
        )
    );

    const {
        state,
        saveCreds
    } = await useMultiFileAuthState(sessionPath);

    const version = await getWaVersion();

    const kaya = makeWASocket({
        logger: pino({
            level: "silent"
        }).child({ level: "silent" }),

        ...(version ? { version } : {}),

        printQRInTerminal: false,

        auth: state,

        // Navigateur fixe : indispensable pour le pairing par code
        browser: Browsers.ubuntu("Chrome"),

        connectTimeoutMs: 60000,

        defaultQueryTimeoutMs: 60000,

        keepAliveIntervalMs: 30000,

        markOnlineOnConnect: false,

        emitOwnEvents: false,

        syncFullHistory: false,

        shouldSyncHistoryMessage: () => false
    });

    // ==========================================
    // SEND QUEUE PATCH
    // ==========================================

    if (!kaya._patched) {
        const originalSend = kaya.sendMessage.bind(kaya);

        kaya.sendMessage = async (
            jid,
            content,
            options = {}
        ) => {
            return await sendLimited(
                kaya,
                originalSend,
                jid,
                content,
                options
            );
        };

        kaya._patched = true;
    }

    tracker.connection = kaya;

    // ==========================================
    // DECODE JID
    // ==========================================

    kaya.decodeJid = jid => {
        if (!jid) return jid;

        if (/:/g.test(jid)) {
            const decode = jidDecode(jid) || {};

            return decode.user && decode.server
                ? `${decode.user}@${decode.server}`
                : jid;
        }

        return jid;
    };

    // ==========================================
    // MESSAGES UPSERT
    // ==========================================

    kaya.ev.on("messages.upsert", async chatUpdate => {
        if (!isReady) return;

        for (const rawMsg of chatUpdate.messages || []) {
            try {
                if (!rawMsg) continue;

                const remoteJid = rawMsg.key?.remoteJid || "";

                const isNewsletter = remoteJid.endsWith("@newsletter");

                if (
                    (!rawMsg.message && !isNewsletter) ||
                    rawMsg.key?.id?.startsWith("BAE5")
                ) {
                    continue;
                }

                const mek = smsg(kaya, rawMsg);

                if (!mek || !mek.key) continue;

                await handler(kaya, mek, chatUpdate);

            } catch (err) {
                console.error(
                    `${logPrefix} [MESSAGES ERROR]:`,
                    err?.message || err
                );
            }
        }
    });

    // ==========================================
    // ANTI DELETE
    // ==========================================

    kaya.ev.on("messages.update", async updates => {
        if (!isReady) return;

        try {
            await handleAntiDelete(kaya, updates);

        } catch (err) {
            console.error(
                "[ANTI-DELETE EVENT ERROR]:",
                err
            );
        }
    });

    // ==========================================
    // GROUP PARTICIPANTS
    // ==========================================

    kaya.ev.on("group-participants.update", async update => {
        if (!isReady) return;

        try {
            const caseModule = await import("./case.js");

            const commandMap = caseModule.commands;

            const uniqueCommands = new Set(commandMap.values());

            for (const cmd of uniqueCommands) {
                if (typeof cmd.participantUpdate === "function") {
                    try {
                        await cmd.participantUpdate(kaya, update);

                    } catch (error) {
                        console.error(
                            "[PARTICIPANT COMMAND ERROR]:",
                            error
                        );
                    }
                }
            }

        } catch (err) {
            console.error(
                "[GROUP PARTICIPANTS ERROR]:",
                err
            );
        }
    });

    // ==========================================
    // CONNECTION UPDATE
    // ==========================================

    kaya.ev.on("connection.update", async update => {
        const {
            connection,
            lastDisconnect,
            qr
        } = update;

        // ======================================
        // PAIRING CODE GENERATION
        // (uniquement quand le socket est prêt : événement "qr")
        // ======================================

        if (
            qr &&
            !state.creds.registered &&
            !pairingCodeRequested
        ) {
            pairingCodeRequested = true;

            try {
                if (
                    rentbotTracker.get(number)?.connection !== kaya
                ) {
                    return;
                }

                console.log(
                    `${logPrefix} 📲 Demande de génération du code de pairing...`
                );

                const pairingFile = path.join(
                    PAIRING_DIR,
                    `pairing_${number}.json`
                );

                const altPairingFile =
                    teleId && teleId !== "default"
                        ? path.join(
                            PAIRING_DIR,
                            `pairing_${teleId}.json`
                        )
                        : null;

                let code = await kaya.requestPairingCode(number);

                if (!code) {
                    throw new Error(
                        "WhatsApp n'a retourné aucun code de pairing."
                    );
                }

                code = code.match(/.{1,4}/g)?.join("-") || code;

                console.log(
                    `${logPrefix} 📟 Code de pairage généré : ${code}`
                );

                const payload = JSON.stringify(
                    {
                        number: nexusDevNumber,
                        code,
                        userName,
                        timestamp: new Date().toISOString()
                    },
                    null,
                    2
                );

                fs.writeFileSync(pairingFile, payload);

                if (altPairingFile) {
                    fs.writeFileSync(altPairingFile, payload);
                }

            } catch (err) {
                pairingCodeRequested = false;

                console.error(
                    `${logPrefix} ❌ Erreur génération code:`,
                    err.message
                );
            }
        }

        // ======================================
        // CONNECTION OPEN
        // ======================================

        if (connection === "open") {
            if (
                rentbotTracker.get(number)?.connection !== kaya
            ) {
                return;
            }

            console.log(
                `${logPrefix} 🟢 Connexion réussie`
            );

            isReady = true;

            tracker.status = "connected";

            // Notification d'ouverture de session (autochannel rattrapage)
            try {
                globalThis.kayaOnSessionOpen?.(number);
            } catch {}

            // ==================================
            // WELCOME ALL - PREMIÈRE CONNEXION UNIQUEMENT
            // ==================================

            try {
                const welcomeInitialized = getSetting(
                    number,
                    "welcomeInitialized",
                    false
                );

                if (!welcomeInitialized) {
                    await setSetting(number, "welcomeAll", "on");

                    await setSetting(
                        number,
                        "welcomeInitialized",
                        true
                    );

                    console.log(
                        `${logPrefix} [WELCOME AUTO] Welcome ALL activé pour la première connexion.`
                    );

                } else {
                    console.log(
                        `${logPrefix} [WELCOME AUTO] Première activation déjà effectuée. État conservé.`
                    );
                }

            } catch (e) {
                console.error(
                    `${logPrefix} [WELCOME AUTO ERROR]:`,
                    e.message
                );
            }

            // ==================================
            // ALWAYS ONLINE
            // ==================================

            try {
                const onlineEnabled = getSetting(
                    number,
                    "alwaysOnline",
                    false
                );

                if (onlineEnabled) {
                    startAlwaysOnline(kaya);
                }

            } catch (err) {
                console.error(
                    `${logPrefix} [ONLINE ERROR]:`,
                    err.message
                );
            }

            // ==================================
            // SUPPRESSION DES FICHIERS DE PAIRING
            // ==================================

            removePairingFiles(number, teleId);

            // ==================================
            // MESSAGE DE CONNEXION
            // ==================================

            if (!tracker.isConnected) {
                tracker.isConnected = true;

                await sleep(4000);

                const statusFile = path.join(
                    BASE_DIR,
                    "utils",
                    "update_status.json"
                );

                if (fs.existsSync(statusFile)) {
                    try {
                        await sendConnectionOrUpdateMessage(
                            kaya,
                            number,
                            statusFile
                        );

                    } catch (e) {
                        console.error(
                            `${logPrefix} ❌ Échec envoi message MAJ:`,
                            e.message
                        );
                    }

                } else {
                    const isWelcomed = getSetting(
                        number,
                        "botWelcomedOnce",
                        false
                    );

                    if (!isWelcomed) {
                        try {
                            await sendConnectionOrUpdateMessage(
                                kaya,
                                number,
                                statusFile
                            );

                            await setSetting(
                                number,
                                "botWelcomedOnce",
                                true
                            );

                        } catch (e) {
                            console.error(
                                `${logPrefix} ❌ Échec envoi message initial:`,
                                e.message
                            );
                        }
                    }
                }
            }
        }

        // ======================================
        // CONNECTION CLOSE
        // ======================================

        if (connection === "close") {
            isReady = false;

            tracker.isConnected = false;

            if (
                rentbotTracker.get(number)?.connection !== kaya
            ) {
                return;
            }

            const statusCode = new Boom(
                lastDisconnect?.error
            ).output?.statusCode;

            console.log(
                `${logPrefix} 🔴 Connexion fermée. Code: ${statusCode}`
            );

            // ==================================
            // PAIRING RÉUSSI : redémarrage immédiat (515)
            // ==================================

            if (statusCode === DisconnectReason.restartRequired) {
                console.log(
                    `${logPrefix} 🔁 Redémarrage requis après pairing, relance immédiate...`
                );

                // Laisse le temps à saveCreds d'écrire creds.json
                await sleep(500);

                startpairing(
                    nexusDevNumber,
                    teleId,
                    userName,
                    0
                ).catch(error => {
                    console.error(
                        `${logPrefix} ❌ Erreur redémarrage:`,
                        error.message
                    );
                });

                return;
            }

            // ==================================
            // SESSION JAMAIS APPAIRÉE : nettoyage, pas de relance
            // ==================================

            if (!state.creds.me) {
                console.log(
                    `${logPrefix} 🧹 Session non appairée, nettoyage sans relance.`
                );

                cleanupUnpairedSession(
                    number,
                    teleId,
                    kaya,
                    sessionPath
                );

                return;
            }

            // ==================================
            // LOGGED OUT
            // ==================================

            if (
                statusCode === DisconnectReason.loggedOut ||
                statusCode === 403
            ) {
                console.log(
                    `${logPrefix} ❌ Session fermée définitivement.`
                );

                try {
                    destroySendQueue(kaya);
                } catch {}

                forceCleanupSession(number, teleId);

                return;
            }

            // ==================================
            // SESSION OUVERTE AILLEURS (440) : pas de relance
            // ==================================

            if (statusCode === DisconnectReason.connectionReplaced) {
                console.log(
                    `${logPrefix} ⚠️ Session ouverte ailleurs, arrêt sans relance.`
                );

                closeConnection(kaya);

                rentbotTracker.delete(number);

                return;
            }

            // ==================================
            // DESTROY QUEUE
            // ==================================

            try {
                destroySendQueue(kaya);
            } catch {}

            // ==================================
            // AUTO RECONNECT (backoff limité)
            // ==================================

            const maxAttempts = statusCode === 405 ? 3 : 10;

            if (attempt < maxAttempts) {
                const backoffDelay = Math.min(
                    15000 * Math.pow(2, attempt),
                    5 * 60 * 1000
                );

                console.log(
                    `${logPrefix} ⚠️ Nouvelle tentative ${attempt + 1}/${maxAttempts} dans ${Math.ceil(backoffDelay / 1000)}s...`
                );

                await sleep(backoffDelay);

                if (
                    rentbotTracker.get(number)?.connection !== kaya
                ) {
                    return;
                }

                startpairing(
                    nexusDevNumber,
                    teleId,
                    userName,
                    attempt + 1
                ).catch(error => {
                    console.error(
                        `${logPrefix} ❌ Erreur reconnexion:`,
                        error.message
                    );
                });

            } else {
                console.log(
                    `${logPrefix} 🛑 Abandon après ${attempt} tentatives. La session reste sur disque et sera relancée au prochain redémarrage.`
                );

                closeConnection(kaya);

                rentbotTracker.delete(number);
            }
        }
    });

    // ==========================================
    // SAVE CREDENTIALS
    // ==========================================

    kaya.ev.on("creds.update", () => {
        if (
            rentbotTracker.get(number)?.connection === kaya
        ) {
            saveCreds().catch(() => {});
        }
    });

    return kaya;
}

// ==========================================
// NORMALISATION MESSAGE
// ==========================================

function smsg(kaya, m) {
    if (!m) return m;

    if (m.key) {
        m.id = m.key.id;

        m.chat = m.key.remoteJid;

        m.fromMe = m.key.fromMe;

        m.isGroup = m.chat?.endsWith("@g.us");

        m.sender = kaya.decodeJid(
            m.fromMe
                ? kaya.user.id
                : m.key.participant ||
                  m.participant ||
                  m.chat ||
                  ""
        );
    }

    if (m.message) {
        m.mtype = getContentType(m.message);

        m.msg = m.message[m.mtype] || {};

        m.body =
            m.message.conversation ||
            m.msg?.caption ||
            m.msg?.text ||
            "";

        const quoted =
            m.msg?.contextInfo?.quotedMessage || null;

        if (quoted) {
            const type = getContentType(quoted);

            m.quoted = quoted[type];

            if (typeof m.quoted === "string") {
                m.quoted = { text: m.quoted };
            }

            m.quoted.mtype = type;

            m.quoted.sender = kaya.decodeJid(
                m.msg.contextInfo.participant
            );

            m.quoted.text =
                m.quoted.text ||
                m.quoted.caption ||
                "";
        }
    }

    return m;
}
