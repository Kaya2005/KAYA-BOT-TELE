
import sharp from 'sharp';

// ==========================================
// KAYA LUDO — GRAPHICAL EDITION
// ==========================================

const games = new Map();

const SIZE = 900;
const CELL = 60;
const OFFSET = 30;

const COLORS = [
    { name: 'RED', label: 'ROUGE', hex: '#ed3737', light: '#ff7777', start: 0 },
    { name: 'GREEN', label: 'VERT', hex: '#25a95b', light: '#70dc91', start: 13 },
    { name: 'YELLOW', label: 'JAUNE', hex: '#f2c52f', light: '#ffe47a', start: 26 },
    { name: 'BLUE', label: 'BLEU', hex: '#2689e8', light: '#75bdff', start: 39 }
];

const TRACK = [];

for (let c = 1; c <= 13; c++) TRACK.push([c, 1]);
for (let r = 2; r <= 13; r++) TRACK.push([13, r]);
for (let c = 12; c >= 1; c--) TRACK.push([c, 13]);
for (let r = 12; r >= 2; r--) TRACK.push([1, r]);

const SAFE = new Set([0, 8, 13, 21, 26, 34, 39, 47]);

const HOME_LANES = [
    [[7, 2], [7, 3], [7, 4], [7, 5], [7, 6], [7, 7]],
    [[12, 7], [11, 7], [10, 7], [9, 7], [8, 7], [7, 7]],
    [[7, 12], [7, 11], [7, 10], [7, 9], [7, 8], [7, 7]],
    [[2, 7], [3, 7], [4, 7], [5, 7], [6, 7], [7, 7]]
];

const TTL = 60 * 60 * 1000;

// ==========================================
// HELPERS
// ==========================================

function playerId(mek, from) {
    return mek?.sender ||
        mek?.key?.participant ||
        from;
}

function playerName(mek) {
    return mek?.pushName || 'Joueur';
}

function randomDice() {
    return Math.floor(Math.random() * 6) + 1;
}

function escapeXml(value) {
    return String(value)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');
}

function getGame(from) {
    const game = games.get(from);

    if (game && Date.now() - game.updatedAt > TTL) {
        games.delete(from);
        return null;
    }

    return game;
}

function createPlayer(id, name, colorIndex, bot = false) {
    return {
        id,
        name,
        colorIndex,
        color: COLORS[colorIndex],
        bot,
        pawns: [-1, -1, -1, -1],
        sixCount: 0
    };
}

function getCurrent(game) {
    return game.players[game.turn];
}

function globalPosition(player, progress) {
    return (player.color.start + progress) % 52;
}

function getLegalMoves(player, dice) {
    const result = [];

    player.pawns.forEach((progress, index) => {
        if (progress === 58) return;

        if (progress === -1 && dice === 6) {
            result.push(index);
            return;
        }

        if (progress >= 0 && progress + dice <= 58) {
            result.push(index);
        }
    });

    return result;
}

function nextTurn(game) {
    game.turn = (game.turn + 1) % game.players.length;
    game.dice = null;
    game.moves = [];
}

function getWinner(game) {
    return game.players.find(p =>
        p.pawns.every(position => position === 58)
    );
}

// ==========================================
// BOARD DRAWING
// ==========================================

function rect(x, y, w, h, fill, radius = 0, stroke = 'none') {
    return `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${radius}" fill="${fill}" stroke="${stroke}" stroke-width="3"/>`;
}

function circle(x, y, radius, fill, stroke = '#ffffff') {
    return `<circle cx="${x}" cy="${y}" r="${radius}" fill="${fill}" stroke="${stroke}" stroke-width="4"/>`;
}

function cell(x, y, fill) {
    const px = OFFSET + x * CELL;
    const py = OFFSET + y * CELL;

    return rect(px, py, CELL, CELL, fill, 0, '#b8a77c');
}

function pawnPosition(player, progress) {

    if (progress === -1) return null;

    if (progress === 58) {
        return [7, 7];
    }

    if (progress >= 52) {
        return HOME_LANES[player.colorIndex][progress - 52];
    }

    return TRACK[globalPosition(player, progress)];
}

function renderBoard(game) {

    let svg = `
    <svg xmlns="http://www.w3.org/2000/svg"
         width="${SIZE}" height="${SIZE}"
         viewBox="0 0 ${SIZE} ${SIZE}">

    <defs>
      <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stop-color="#342616"/>
        <stop offset="1" stop-color="#100c08"/>
      </linearGradient>
      <linearGradient id="gold" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#8e7138"/>
        <stop offset="1" stop-color="#403018"/>
      </linearGradient>
    </defs>

    ${rect(0, 0, SIZE, SIZE, 'url(#bg)', 35)}
    ${rect(18, 18, 864, 864, '#17130d', 28, '#9b793b')}
    <text x="450" y="75" fill="#f4d68b"
      font-size="39" font-weight="bold"
      text-anchor="middle">🎲 LUDO 🎲</text>
    `;

    // Player scores
    game.players.forEach((player, index) => {
        const x = 95 + index * 180;

        const finished = player.pawns.filter(p => p === 58).length;

        svg += `
        ${rect(x, 95, 155, 48, '#302414', 22, player.color.hex)}
        ${circle(x + 20, 119, 9, player.color.hex)}
        <text x="${x + 40}" y="127" fill="#ffe7a6"
          font-size="19" font-weight="bold">${escapeXml(player.bot ? 'CPU' : 'YOU')} ${finished}/4</text>
        `;
    });

    // Four home areas
    const homes = [
        { x: 1, y: 1, color: COLORS[0] },
        { x: 8, y: 1, color: COLORS[1] },
        { x: 8, y: 8, color: COLORS[2] },
        { x: 1, y: 8, color: COLORS[3] }
    ];

    homes.forEach(home => {

        const x = OFFSET + home.x * CELL;
        const y = OFFSET + home.y * CELL;

        svg += rect(
            x, y, CELL * 6, CELL * 6,
            home.color.hex, 10, '#e4c982'
        );

        svg += rect(
            x + 35, y + 35,
            CELL * 6 - 70,
            CELL * 6 - 70,
            '#f4e8c6', 20, '#d8c69a'
        );

        const positions = [
            [x + 100, y + 100],
            [x + 260, y + 100],
            [x + 100, y + 260],
            [x + 260, y + 260]
        ];

        positions.forEach((pos, i) => {
            const player = game.players.find(
                p => p.colorIndex === home.color.start / 13
            );

            const occupied = player?.pawns[i] === -1;

            svg += circle(
                pos[0], pos[1], 31,
                occupied ? home.color.light : '#dfd1ae',
                '#ffffff'
            );
        });
    });

    // Track cells
    TRACK.forEach(([x, y], index) => {

        const playerIndex = Math.floor(index / 13);
        const fill = SAFE.has(index)
            ? '#d9c18a'
            : '#f7edcf';

        svg += cell(x, y, fill);

        if (index % 13 === 0) {
            svg += circle(
                OFFSET + x * CELL + 30,
                OFFSET + y * CELL + 30,
                14,
                COLORS[playerIndex].hex
            );
        }
    });

    // Home lanes
    HOME_LANES.forEach((lane, index) => {
        lane.forEach(([x, y]) => {
            svg += cell(x, y, COLORS[index].light);
        });
    });

    // Center
    svg += `
      <polygon points="450,390 510,450 450,510 390,450"
        fill="#f0d58c" stroke="#ffffff" stroke-width="4"/>
      <text x="450" y="458" font-size="25"
        text-anchor="middle" fill="#362716"
        font-weight="bold">K</text>
    `;

    // Pawns
    game.players.forEach(player => {

        player.pawns.forEach((progress, index) => {

            const pos = pawnPosition(player, progress);

            if (!pos) return;

            const x = OFFSET + pos[0] * CELL + 30;
            const y = OFFSET + pos[1] * CELL + 30;

            const shift = index % 2 === 0 ? -9 : 9;
            const shiftY = index < 2 ? -9 : 9;

            svg += `
            <circle cx="${x + shift}" cy="${y + shiftY}"
              r="19" fill="${player.color.hex}"
              stroke="#ffffff" stroke-width="4"/>
            <text x="${x + shift}" y="${y + shiftY + 7}"
              fill="#ffffff" font-size="17"
              font-weight="bold" text-anchor="middle">${index + 1}</text>
            `;
        });
    });

    // Current player
    const current = getCurrent(game);

    svg += `
      <text x="450" y="850" fill="#f5d68d"
        font-size="25" text-anchor="middle">
        TURN: ${escapeXml(current.name)}
      </text>
    </svg>
    `;

    return Buffer.from(svg);
}

async function renderGameImage(game) {
    const svg = renderBoard(game);

    return sharp(svg)
        .png()
        .toBuffer();
}

// ==========================================
// SEND GRAPHICAL GAME
// ==========================================

function buttons(actions) {
    return [{
        name: 'single_select',
        buttonParamsJson: JSON.stringify({
            title: '🎲 LUDO OPTIONS',
            sections: [{
                title: 'Choose your action',
                rows: actions.map(item => ({
                    id: item.id,
                    title: item.title,
                    description: item.description || 'KAYA LUDO'
                }))
            }]
        })
    }];
}

async function sendMenu(kaya, mek, from, prefix) {

    const text = `
🎲 *LUDO*

━━━━━━━━━━━━━━━━━━
*HOW DO YOU WANT TO PLAY?*

🤖 You vs 1 Computer
🤖 You vs 3 Computers

👥 2 Players - One Phone
👥 4 Players - One Phone

━━━━━━━━━━━━━━━━━━
▶ Start game
`;

    return kaya.sendMessage(
        from,
        {
            text,
            footer: 'KAYA LUDO',
            interactiveButtons: buttons([
                {
                    id: `${prefix}ludo new 1`,
                    title: '🤖 You vs 1 Computer'
                },
                {
                    id: `${prefix}ludo new 3`,
                    title: '🤖 You vs 3 Computers'
                },
                {
                    id: `${prefix}ludo new 2p`,
                    title: '👥 2 Players - One Phone'
                },
                {
                    id: `${prefix}ludo new 4p`,
                    title: '👥 4 Players - One Phone'
                },
                {
                    id: `${prefix}ludo start`,
                    title: '▶ Start game'
                }
            ])
        },
        { quoted: mek }
    );
}

async function sendBoard(kaya, mek, from, game, prefix, message = '') {

    const image = await renderGameImage(game);

    const current = getCurrent(game);

    const finished = current.pawns.filter(p => p === 58).length;

    let caption =
        `🎲 *LUDO*\n` +
        `━━━━━━━━━━━━━━━━━━\n` +
        `${message ? message + '\n' : ''}` +
        `👤 Tour : ${current.color.label} — ${current.name}\n` +
        `🏆 Pions terminés : ${finished}/4\n`;

    let actions = [];

    if (game.status === 'finished') {
        caption += `\n🏆 Gagnant : *${game.winner.name}*`;

        actions = [{
            id: `${prefix}ludo menu`,
            title: '🏠 Menu'
        }];
    } else if (game.dice === null) {
        actions = [{
            id: `${prefix}ludo roll`,
            title: '🎲 TAP THE DICE',
            description: 'Lancer le dé'
        }];
    } else {
        actions = game.moves.map(index => ({
            id: `${prefix}ludo move ${index + 1}`,
            title: `♟️ Move pawn ${index + 1}`
        }));
    }

    actions.push({
        id: `${prefix}ludo menu`,
        title: '🏠 Menu'
    });

    return kaya.sendMessage(
        from,
        {
            image,
            caption,
            footer: 'KAYA LUDO',
            interactiveButtons: buttons(actions)
        },
        { quoted: mek }
    );
}

// ==========================================
// GAME LOGIC
// ==========================================

function movePawn(game, player, index, dice) {

    const old = player.pawns[index];

    const next = old === -1 ? 0 : old + dice;

    player.pawns[index] = next;

    const captured = [];

    if (next >= 0 && next <= 51) {

        const position = globalPosition(player, next);

        if (!SAFE.has(position)) {

            for (const enemy of game.players) {

                if (enemy.id === player.id) continue;

                enemy.pawns.forEach((enemyPosition, enemyIndex) => {

                    if (
                        enemyPosition >= 0 &&
                        enemyPosition <= 51 &&
                        globalPosition(enemy, enemyPosition) === position
                    ) {
                        enemy.pawns[enemyIndex] = -1;
                        captured.push(enemy.name);
                    }
                });
            }
        }
    }

    return captured;
}

function botMove(game) {

    let safety = 0;

    while (
        game.status === 'playing' &&
        getCurrent(game).bot &&
        safety++ < 12
    ) {

        const bot = getCurrent(game);
        const dice = randomDice();

        if (dice === 6) {
            bot.sixCount++;
        } else {
            bot.sixCount = 0;
        }

        if (bot.sixCount >= 3) {
            bot.sixCount = 0;
            nextTurn(game);
            continue;
        }

        const moves = getLegalMoves(bot, dice);

        if (!moves.length) {
            if (dice !== 6) nextTurn(game);
            continue;
        }

        const index = moves[
            Math.floor(Math.random() * moves.length)
        ];

        movePawn(game, bot, index, dice);

        if (getWinner(game)) {
            game.status = 'finished';
            game.winner = getWinner(game);
            return;
        }

        if (dice !== 6) nextTurn(game);
    }
}

// ==========================================
// COMMAND
// ==========================================

export default {
    name: 'ludo',
    aliases: ['ludogame'],
    description: 'Graphical interactive Ludo game',
    category: 'Games',

    async execute(kaya, mek, from, args, prefix) {

        try {

            const id = playerId(mek, from);
            const name = playerName(mek);
            const action = String(args[0] || '').toLowerCase();

            let game = getGame(from);

            if (!action || action === 'menu') {
                return sendMenu(kaya, mek, from, prefix);
            }

            // NEW GAME
            if (action === 'new') {

                const mode = args[1];

                if (!['1', '3', '2p', '4p'].includes(mode)) {
                    return sendMenu(kaya, mek, from, prefix);
                }

                const playerCount = mode === '1' ? 2 :
                    mode === '3' ? 4 :
                    mode === '2p' ? 2 : 4;

                game = {
                    status: 'playing',
                    mode,
                    players: [],
                    turn: 0,
                    dice: null,
                    moves: [],
                    winner: null,
                    updatedAt: Date.now()
                };

                game.players.push(
                    createPlayer(id, name, 0)
                );

                if (mode === '1' || mode === '3') {

                    for (let i = 1; i < playerCount; i++) {
                        game.players.push(
                            createPlayer(
                                `CPU_${i}`,
                                `CPU ${i}`,
                                i,
                                true
                            )
                        );
                    }
                } else {

                    for (let i = 1; i < playerCount; i++) {
                        game.players.push(
                            createPlayer(
                                `LOCAL_${i}`,
                                `PLAYER ${i + 1}`,
                                i
                            )
                        );
                    }
                }

                games.set(from, game);

                return sendBoard(
                    kaya,
                    mek,
                    from,
                    game,
                    prefix,
                    '🎮 NEW GAME STARTED!'
                );
            }

            if (!game) {
                return sendMenu(kaya, mek, from, prefix);
            }

            game.updatedAt = Date.now();

            if (action === 'start') {
                return sendBoard(kaya, mek, from, game, prefix, '▶ GAME STARTED');
            }

            if (action === 'roll') {

                const current = getCurrent(game);

                if (current.bot || current.id !== id) {
                    return kaya.sendMessage(
                        from,
                        { text: '❌ Ce n’est pas ton tour.' },
                        { quoted: mek }
                    );
                }

                if (game.dice !== null) {
                    return sendBoard(kaya, mek, from, game, prefix);
                }

                const dice = randomDice();

                if (dice === 6) {
                    current.sixCount++;
                } else {
                    current.sixCount = 0;
                }

                if (current.sixCount >= 3) {
                    current.sixCount = 0;
                    nextTurn(game);

                    return sendBoard(
                        kaya, mek, from, game, prefix,
                        '❌ THREE SIXES! TURN LOST.'
                    );
                }

                game.dice = dice;
                game.moves = getLegalMoves(current, dice);

                if (!game.moves.length) {

                    game.dice = null;

                    if (dice !== 6) nextTurn(game);

                    if (game.mode === '1' || game.mode === '3') {
                        botMove(game);
                    }

                    return sendBoard(
                        kaya, mek, from, game, prefix,
                        `🎲 YOU GOT ${dice}. NO VALID MOVE.`
                    );
                }

                return sendBoard(
                    kaya, mek, from, game, prefix,
                    `🎲 YOU GOT ${dice}! CHOOSE A PAWN.`
                );
            }

            if (action === 'move') {

                const current = getCurrent(game);

                if (current.bot || current.id !== id) {
                    return kaya.sendMessage(
                        from,
                        { text: '❌ Ce n’est pas ton tour.' },
                        { quoted: mek }
                    );
                }

                const index = Number(args[1]) - 1;

                if (
                    game.dice === null ||
                    !game.moves.includes(index)
                ) {
                    return sendBoard(
                        kaya, mek, from, game, prefix,
                        '❌ INVALID PAWN.'
                    );
                }

                const dice = game.dice;

                const captured =
                    movePawn(game, current, index, dice);

                let message =
                    `♟️ ${current.name} MOVED PAWN ${index + 1}.`;

                if (captured.length) {
                    message += `\n💥 CAPTURE: ${captured.join(', ')}`;
                }

                if (current.pawns.every(p => p === 58)) {
                    game.status = 'finished';
                    game.winner = current;

                    return sendBoard(
                        kaya, mek, from, game, prefix,
                        `🏆 ${current.name.toUpperCase()} WINS!`
                    );
                }

                game.dice = null;
                game.moves = [];

                if (dice !== 6) {
                    nextTurn(game);
                }

                if (game.mode === '1' || game.mode === '3') {
                    botMove(game);
                }

                return sendBoard(
                    kaya, mek, from, game, prefix,
                    message
                );
            }

            if (action === 'status') {
                return sendBoard(kaya, mek, from, game, prefix);
            }

            if (action === 'newgame') {
                games.delete(from);
                return sendMenu(kaya, mek, from, prefix);
            }

            return sendMenu(kaya, mek, from, prefix);

        } catch (error) {

            console.error('[KAYA LUDO ERROR]', error);

            return kaya.sendMessage(
                from,
                {
                    text: '❌ Impossible de charger le jeu Ludo. Vérifie que Sharp est installé.'
                },
                { quoted: mek }
            );
        }
    }
};
