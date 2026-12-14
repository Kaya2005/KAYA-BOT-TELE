
import { generateWAMessageFromContent } from '@whiskeysockets/baileys';
import crypto from 'node:crypto';
import fs from 'node:fs';
import { createRequire } from 'node:module';

// ==========================================
// KAYA BOT V4 - KAYA CHESS V3
// Moteur officiel : chess.js
// ==========================================

const require = createRequire(import.meta.url);
const CHESS_ENGINE_PATH = require.resolve('chess.js');
const CHESS_ENGINE = fs.readFileSync(CHESS_ENGINE_PATH, 'utf8');

const CHESS_HTML = String.raw`<!DOCTYPE html>
<html lang="fr">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no">
<title>KAYA CHESS</title>

<style>
*{
 box-sizing:border-box;
 -webkit-tap-highlight-color:transparent
}

body{
 margin:0;
 padding:5px 5px 12px;
 background:#101522;
 color:white;
 font-family:Arial,sans-serif;
 text-align:center
}

.header{
 padding:3px 0 7px
}

.logo{
 font-size:21px;
 font-weight:900;
 letter-spacing:3px;
 color:#ffd166
}

.sub{
 font-size:9px;
 color:#8491a8;
 margin-top:3px
}

.panel{
 background:#1c2639;
 border:1px solid #34425b;
 border-radius:13px;
 padding:8px;
 margin-bottom:7px
}

h3{
 font-size:13px;
 margin:4px 0 10px
}

button{
 border:0;
 border-radius:10px;
 padding:11px 13px;
 font-weight:800;
 font-size:11px;
 color:white;
 background:#34435e;
 margin:3px;
 cursor:pointer
}

button:active{
 transform:scale(.96)
}

.gold{
 background:#f2b52d;
 color:#252018
}

#menuButtons{
 display:grid;
 grid-template-columns:1fr 1fr;
 gap:5px
}

#menuButtons button{
 min-height:45px
}

.hint{
 font-size:10px;
 line-height:1.5;
 color:#9ba8bd;
 margin:9px 3px 2px
}

#game{
 display:none
}

/* ==========================================
   JOUEURS ET STATUT
========================================== */

#players{
 display:flex;
 justify-content:space-between;
 gap:7px;
 align-items:center;
 margin-bottom:5px
}

.player{
 flex:1;
 background:#303c52;
 padding:8px 5px;
 border-radius:8px;
 font-size:11px;
 font-weight:bold;
 border:2px solid transparent
}

.player.active{
 border-color:#ffd166;
 background:#3b4860
}

#status{
 font-size:11px;
 color:#f3d68d;
 min-height:16px;
 line-height:1.4;
 margin-top:3px
}

#thinking{
 font-size:10px;
 color:#9ba8bd;
 min-height:12px;
 margin-top:2px
}

/* ==========================================
   ÉCHIQUIER
========================================== */

#boardWrap{
 width:100%;
 max-width:560px;
 margin:5px auto 8px;
 padding:4px;
 background:#d8c19c;
 border-radius:13px;
 box-shadow:0 4px 14px #0005
}

#board{
 display:grid;
 grid-template-columns:repeat(8,1fr);
 width:100%;
 aspect-ratio:1/1;
 overflow:hidden;
 border-radius:6px;
 user-select:none
}

.square{
 position:relative;
 display:flex;
 align-items:center;
 justify-content:center;
 aspect-ratio:1/1;
 cursor:pointer;
 overflow:hidden
}

.light{
 background:#f0d9b5
}

.dark{
 background:#b58863
}

.square.selected{
 background:#e9d34b!important
}

.square.last{
 box-shadow:inset 0 0 0 3px #e8cf4a
}

.square.check{
 background:#e65b5b!important
}

/* PIÈCES PLUS GRANDES */

.piece{
 display:flex;
 align-items:center;
 justify-content:center;
 width:100%;
 height:100%;
 line-height:1;
 font-family:"DejaVu Sans","Segoe UI Symbol",serif;
 font-size:clamp(36px,11.5vw,68px);
 font-weight:normal;
 pointer-events:none;
 transform:scale(1.04);
 filter:drop-shadow(0 2px 1px #0005)
}

.whitePiece{
 color:#fffdf4;
 text-shadow:
 1px 1px 1px #242424,
 -1px -1px 1px #555,
 0 2px 3px #0007
}

.blackPiece{
 color:#171717;
 text-shadow:
 1px 1px 1px #eee,
 -1px -1px 1px #777,
 0 2px 3px #0005
}

.dot{
 position:absolute;
 width:25%;
 height:25%;
 border-radius:50%;
 background:#16653499;
 pointer-events:none
}

.capture{
 position:absolute;
 inset:3px;
 border:3px solid #16653499;
 border-radius:50%;
 pointer-events:none
}

.coord{
 position:absolute;
 font-size:9px;
 font-weight:bold;
 bottom:1px;
 left:2px;
 color:#57432e;
 opacity:.8;
 pointer-events:none
}

/* ==========================================
   PROMOTION
========================================== */

#promotion{
 display:none;
 gap:5px;
 justify-content:center;
 flex-wrap:wrap;
 margin:7px 0;
 padding:9px;
 background:#26334a;
 border-radius:11px
}

#promotion button{
 font-size:30px;
 min-width:50px;
 padding:7px
}

#promotionText{
 width:100%;
 font-size:11px;
 color:#ffd166
}

/* ==========================================
   OPTIONS
========================================== */

#optionsToggle{
 width:100%;
 max-width:560px;
 margin:0 auto 6px;
 padding:12px;
 background:#303c52;
 font-size:12px
}

#optionsPanel{
 display:none;
 max-width:560px;
 margin:0 auto 8px;
 text-align:left;
 background:#1c2639;
 border:1px solid #34425b;
 border-radius:13px;
 padding:11px
}

.optionTitle{
 color:#ffd166;
 font-size:12px;
 font-weight:bold;
 margin-bottom:10px
}

.optionLabel{
 display:block;
 font-size:11px;
 color:#aebbd0;
 margin:10px 0 5px
}

#language{
 width:100%;
 padding:11px;
 background:#303c52;
 color:white;
 border:1px solid #465675;
 border-radius:9px;
 font-size:12px;
 outline:none
}

.optionActions{
 display:grid;
 grid-template-columns:1fr 1fr;
 gap:5px;
 margin-top:10px
}

.optionActions button{
 width:100%;
 margin:0;
 min-height:42px
}

#moves{
 text-align:left;
 font-size:11px;
 color:#ffd166;
 line-height:1.8;
 max-height:150px;
 overflow:auto;
 white-space:pre-wrap;
 background:#151e2e;
 padding:9px;
 border-radius:9px
}

#historyTitle{
 font-size:11px;
 font-weight:bold;
 color:#ffd166;
 margin:12px 0 7px
}

.footer{
 font-size:9px;
 color:#8794a9;
 margin-top:5px
}

@media(min-width:600px){
 .piece{
  font-size:clamp(45px,7vw,68px)
 }
}
</style>
</head>

<body>

<div class="header">
 <div class="logo">♟ KAYA CHESS</div>
 <div class="sub">『by KAYA BOT V4』</div>
</div>

<div id="menu" class="panel">
 <h3 data-i18n="chooseMode">CHOISIS TON MODE DE JEU</h3>

 <div id="menuButtons">
  <button class="gold" id="cpuMode" data-i18n="cpu">🤖 CONTRE CPU</button>
  <button id="pvpMode" data-i18n="pvp">👥 2 JOUEURS</button>
 </div>

 <div class="hint" data-i18n="instructions">
  Touche une pièce puis sa destination pour la déplacer.<br>
  Les coups impossibles sont automatiquement refusés.
 </div>
</div>

<div id="game">

 <div class="panel">
  <div id="players">
   <div class="player active" id="whitePlayer" data-i18n="white">♔ BLANCS</div>
   <div class="player" id="blackPlayer" data-i18n="black">♚ NOIRS</div>
  </div>

  <div id="status">Les Blancs commencent.</div>
  <div id="thinking"></div>
 </div>

 <div id="boardWrap">
  <div id="board"></div>
 </div>

 <div id="promotion">
  <div id="promotionText" data-i18n="promotion">CHOISIS TA PIÈCE</div>
  <button data-promotion="q">♕</button>
  <button data-promotion="r">♖</button>
  <button data-promotion="b">♗</button>
  <button data-promotion="n">♘</button>
 </div>

 <button id="optionsToggle" data-i18n="options">
  ⚙️ OPTIONS
 </button>

 <div id="optionsPanel">

  <div class="optionTitle" data-i18n="settings">
   ⚙️ PARAMÈTRES DU JEU
  </div>

  <label class="optionLabel" for="language" data-i18n="language">
   🌐 LANGUE
  </label>

  <select id="language">
   <option value="fr">🇫🇷 Français</option>
   <option value="en">🇬🇧 English</option>
  </select>

  <div id="historyTitle" data-i18n="history">
   📜 HISTORIQUE DES COUPS
  </div>

  <div id="moves">Aucun coup joué.</div>

  <div class="optionActions">
   <button id="undo" data-i18n="undo">↩️ ANNULER</button>
   <button id="restart" data-i18n="restart">🔄 RECOMMENCER</button>
   <button id="menuBack" data-i18n="backMenu">☰ MENU</button>
   <button id="closeOptions" data-i18n="close">✖ FERMER</button>
  </div>

 </div>

 <div class="footer" data-i18n="footer">
  KAYA CHESS V3 • RÈGLES OFFICIELLES
 </div>
</div>

<!-- CHESS_ENGINE -->

<script>
(() => {
'use strict';

// ==========================================
// TRADUCTIONS
// ==========================================

const LANGUAGES={
 fr:{
  chooseMode:'CHOISIS TON MODE DE JEU',
  cpu:'🤖 CONTRE CPU',
  pvp:'👥 2 JOUEURS',
  instructions:'Touche une pièce puis sa destination pour la déplacer.<br>Les coups impossibles sont automatiquement refusés.',
  white:'♔ BLANCS',
  black:'♚ NOIRS',
  promotion:'CHOISIS TA PIÈCE',
  options:'⚙️ OPTIONS',
  settings:'⚙️ PARAMÈTRES DU JEU',
  language:'🌐 LANGUE',
  history:'📜 HISTORIQUE DES COUPS',
  undo:'↩️ ANNULER',
  restart:'🔄 RECOMMENCER',
  backMenu:'☰ MENU',
  close:'✖ FERMER',
  empty:'Aucun coup joué.',
  whiteTurn:'Les Blancs jouent.',
  blackTurn:'Les Noirs jouent.',
  cpuThinking:'🤖 Le CPU réfléchit...',
  check:' ⚠️ ÉCHEC !',
  checkmate:'🏆 ÉCHEC ET MAT ! ',
  win:' gagnent.',
  drawStalemate:'🤝 PARTIE NULLE : PAT !',
  drawRepeat:'🤝 PARTIE NULLE : RÉPÉTITION !',
  drawMaterial:'🤝 PARTIE NULLE : MATÉRIEL INSUFFISANT !',
  draw:'🤝 PARTIE NULLE !',
  finished:'Partie terminée.',
  noMoves:'Aucun coup légal possible.',
  repeated:'Position répétée trois fois.',
  insufficient:'Impossible de mater avec le matériel restant.',
  startWhite:'Les Blancs commencent.',
  footer:'KAYA CHESS V3 • RÈGLES OFFICIELLES'
 },

 en:{
  chooseMode:'CHOOSE YOUR GAME MODE',
  cpu:'🤖 VS COMPUTER',
  pvp:'👥 2 PLAYERS',
  instructions:'Tap a piece, then tap its destination to move it.<br>Illegal moves are automatically rejected.',
  white:'♔ WHITE',
  black:'♚ BLACK',
  promotion:'CHOOSE YOUR PIECE',
  options:'⚙️ OPTIONS',
  settings:'⚙️ GAME SETTINGS',
  language:'🌐 LANGUAGE',
  history:'📜 MOVE HISTORY',
  undo:'↩️ UNDO',
  restart:'🔄 RESTART',
  backMenu:'☰ MENU',
  close:'✖ CLOSE',
  empty:'No moves played.',
  whiteTurn:'White to move.',
  blackTurn:'Black to move.',
  cpuThinking:'🤖 Computer is thinking...',
  check:' ⚠️ CHECK!',
  checkmate:'🏆 CHECKMATE! ',
  win:' win.',
  drawStalemate:'🤝 DRAW: STALEMATE!',
  drawRepeat:'🤝 DRAW: THREEFOLD REPETITION!',
  drawMaterial:'🤝 DRAW: INSUFFICIENT MATERIAL!',
  draw:'🤝 DRAW!',
  finished:'Game over.',
  noMoves:'No legal moves available.',
  repeated:'Position repeated three times.',
  insufficient:'There is insufficient material to checkmate.',
  startWhite:'White starts.',
  footer:'KAYA CHESS V3 • OFFICIAL RULES'
 }
};

let currentLanguage='fr';

function t(key){
 return LANGUAGES[currentLanguage][key]||
 LANGUAGES.fr[key]||key;
}

function setLanguage(language){
 currentLanguage=LANGUAGES[language]?language:'fr';

 document.documentElement.lang=currentLanguage;

 document.querySelectorAll('[data-i18n]').forEach(element=>{
  const key=element.dataset.i18n;

  if(key==='instructions'){
   element.innerHTML=t(key);
  }else{
   element.textContent=t(key);
  }
 });

 render();
}

// ==========================================
// INITIALISATION DU MOTEUR
// ==========================================

const Chess=ChessLibrary.Chess;
const chess=new Chess();

const boardEl=document.getElementById('board');
const statusEl=document.getElementById('status');
const movesEl=document.getElementById('moves');
const thinkingEl=document.getElementById('thinking');
const promotionEl=document.getElementById('promotion');

const GLYPHS={
 wk:'♔',wq:'♕',wr:'♖',wb:'♗',wn:'♘',wp:'♙',
 bk:'♚',bq:'♛',br:'♜',bb:'♝',bn:'♞',bp:'♟'
};

let mode='pvp';
let selected=null;
let targets=[];
let pendingPromotion=null;
let cpuTimer=null;
let lastMove=null;
let gameEnded=false;

// ==========================================
// MENU ET OPTIONS
// ==========================================

function startGame(type){
 mode=type;

 document.getElementById('menu').style.display='none';
 document.getElementById('game').style.display='block';

 document.getElementById('optionsPanel').style.display='none';

 restartGame();
}

function backMenu(){
 clearTimeout(cpuTimer);

 document.getElementById('game').style.display='none';
 document.getElementById('menu').style.display='block';
}

function toggleOptions(){
 const panel=document.getElementById('optionsPanel');

 panel.style.display=
  panel.style.display==='block'?'none':'block';
}

// ==========================================
// RECOMMENCER
// ==========================================

function restartGame(){
 clearTimeout(cpuTimer);

 chess.reset();

 selected=null;
 targets=[];
 pendingPromotion=null;
 lastMove=null;
 gameEnded=false;

 promotionEl.style.display='none';
 thinkingEl.textContent='';

 render();
}

// ==========================================
// COORDONNÉES
// ==========================================

function squareName(row,col){
 return 'abcdefgh'[col]+(8-row);
}

// ==========================================
// AFFICHAGE DU PLATEAU
// ==========================================

function render(){
 boardEl.innerHTML='';

 const position=chess.board();
 const turn=chess.turn();
 const history=chess.history({verbose:true});

 lastMove=history.length?history[history.length-1]:null;

 const checkedKing=chess.isCheck()
  ?findKingSquare(turn)
  :null;

 for(let row=0;row<8;row++){
  for(let col=0;col<8;col++){

   const name=squareName(row,col);
   const piece=position[row][col];

   const square=document.createElement('div');

   square.className='square '+(
    (row+col)%2?'dark':'light'
   );

   if(selected===name){
    square.classList.add('selected');
   }

   if(lastMove&&(
    lastMove.from===name||lastMove.to===name
   )){
    square.classList.add('last');
   }

   if(checkedKing===name){
    square.classList.add('check');
   }

   const target=targets.find(m=>m.to===name);

   if(target){
    const mark=document.createElement('div');
    mark.className=piece?'capture':'dot';
    square.appendChild(mark);
   }

   if(piece){
    const span=document.createElement('span');

    span.className='piece '+(
     piece.color==='w'?'whitePiece':'blackPiece'
    );

    span.textContent=GLYPHS[piece.color+piece.type];
    square.appendChild(span);
   }

   if(col===0||row===7){
    const coord=document.createElement('span');
    coord.className='coord';

    coord.textContent=
     col===0?8-row:'abcdefgh'[col];

    square.appendChild(coord);
   }

   square.addEventListener('click',()=>{
    clickSquare(name);
   });

   boardEl.appendChild(square);
  }
 }

 document.getElementById('whitePlayer')
  .classList.toggle('active',turn==='w'&&!gameEnded);

 document.getElementById('blackPlayer')
  .classList.toggle('active',turn==='b'&&!gameEnded);

 updateHistory();
 updateStatus();
}

function findKingSquare(color){
 const position=chess.board();

 for(let r=0;r<8;r++){
  for(let c=0;c<8;c++){
   const p=position[r][c];

   if(p&&p.type==='k'&&p.color===color){
    return squareName(r,c);
   }
  }
 }

 return null;
}

// ==========================================
// COUPS LÉGAUX
// ==========================================

function legalMovesFrom(square){
 return chess.moves({
  square,
  verbose:true
 });
}

function clickSquare(square){
 if(gameEnded||pendingPromotion)return;

 if(mode==='cpu'&&chess.turn()==='b')return;

 const piece=chess.get(square);

 if(selected){

  const possible=targets.filter(m=>m.to===square);

  if(possible.length){

   if(possible.some(m=>m.promotion)){
    pendingPromotion={
     from:selected,
     to:square
    };

    promotionEl.style.display='flex';
    return;
   }

   makeMove(selected,square);
   return;
  }
 }

 if(piece&&piece.color===chess.turn()){
  selected=square;
  targets=legalMovesFrom(square);
 }else{
  selected=null;
  targets=[];
 }

 render();
}

// ==========================================
// PROMOTION
// ==========================================

promotionEl.querySelectorAll('[data-promotion]').forEach(button=>{
 button.addEventListener('click',()=>{
  if(!pendingPromotion)return;

  const type=button.dataset.promotion;
  const move=pendingPromotion;

  pendingPromotion=null;
  promotionEl.style.display='none';

  makeMove(move.from,move.to,type);
 });
});

// ==========================================
// JOUER UN COUP
// ==========================================

function makeMove(from,to,promotion){
 try{
  const result=chess.move({
   from,
   to,
   ...(promotion?{promotion}: {})
  });

  if(!result)return;

  selected=null;
  targets=[];
  pendingPromotion=null;
  promotionEl.style.display='none';

  render();

  if(!chess.isGameOver()&&mode==='cpu'&&chess.turn()==='b'){
   thinkingEl.textContent=t('cpuThinking');
   cpuTimer=setTimeout(cpuMove,650);
  }

 }catch(error){
  console.error('[KAYA CHESS MOVE]',error);

  selected=null;
  targets=[];
  render();
 }
}

// ==========================================
// IA
// ==========================================

function cpuMove(){
 if(gameEnded||mode!=='cpu'||chess.turn()!=='b')return;

 const moves=chess.moves({verbose:true});

 if(!moves.length){
  render();
  return;
 }

 const values={
  p:100,
  n:320,
  b:330,
  r:500,
  q:900,
  k:20000
 };

 function evaluate(move){
  let score=0;

  if(move.captured){
   score+=values[move.captured]||0;
   score-=(values[move.piece]||0)*0.05;
  }

  if(move.promotion){
   score+=values[move.promotion]||0;
  }

  const file=move.to.charCodeAt(0)-97;
  const rank=Number(move.to[1])-1;

  const centerDistance=
   Math.abs(3.5-file)+Math.abs(3.5-rank);

  score+=(7-centerDistance)*2;

  return score;
 }

 moves.sort((a,b)=>evaluate(b)-evaluate(a));

 const top=moves.slice(0,Math.min(4,moves.length));
 const chosen=top[Math.floor(Math.random()*top.length)];

 try{
  chess.move({
   from:chosen.from,
   to:chosen.to,
   promotion:chosen.promotion||'q'
  });
 }catch(error){
  console.error('[KAYA CHESS CPU]',error);
 }

 thinkingEl.textContent='';
 selected=null;
 targets=[];
 render();
}

// ==========================================
// ÉTAT DE LA PARTIE
// ==========================================

function updateStatus(){
 const turn=chess.turn();

 if(chess.isCheckmate()){
  gameEnded=true;

  const winner=turn==='w'
   ?t('black')
   :t('white');

  statusEl.textContent=t('checkmate')+winner+t('win');
  thinkingEl.textContent=t('finished');
  return;
 }

 if(chess.isStalemate()){
  gameEnded=true;
  statusEl.textContent=t('drawStalemate');
  thinkingEl.textContent=t('noMoves');
  return;
 }

 if(chess.isThreefoldRepetition()){
  gameEnded=true;
  statusEl.textContent=t('drawRepeat');
  thinkingEl.textContent=t('repeated');
  return;
 }

 if(chess.isInsufficientMaterial()){
  gameEnded=true;
  statusEl.textContent=t('drawMaterial');
  thinkingEl.textContent=t('insufficient');
  return;
 }

 if(chess.isDraw()){
  gameEnded=true;
  statusEl.textContent=t('draw');
  thinkingEl.textContent=t('finished');
  return;
 }

 statusEl.textContent=
  (turn==='w'?'♔ ':'♚ ')+
  (turn==='w'?t('whiteTurn'):t('blackTurn'))+
  (chess.isCheck()?t('check'):'');

 if(mode==='cpu'&&turn==='b'){
  thinkingEl.textContent=t('cpuThinking');
 }else{
  thinkingEl.textContent='';
 }
}

// ==========================================
// HISTORIQUE
// ==========================================

function updateHistory(){
 const history=chess.history();

 if(!history.length){
  movesEl.textContent=t('empty');
  return;
 }

 const lines=[];

 for(let i=0;i<history.length;i+=2){
  const number=Math.floor(i/2)+1;
  const white=history[i]||'';
  const black=history[i+1]||'';

  lines.push(number+'. '+white+'   '+black);
 }

 movesEl.textContent=lines.join('\n');
 movesEl.scrollTop=movesEl.scrollHeight;
}

// ==========================================
// ANNULER UN COUP
// ==========================================

function undo(){
 clearTimeout(cpuTimer);
 thinkingEl.textContent='';

 if(!chess.history().length)return;

 if(mode==='cpu'){

  if(chess.turn()==='b'){
   chess.undo();
  }else{
   chess.undo();

   if(chess.history().length){
    chess.undo();
   }
  }

 }else{
  chess.undo();
 }

 selected=null;
 targets=[];
 pendingPromotion=null;
 gameEnded=false;

 promotionEl.style.display='none';

 render();
}

// ==========================================
// ÉVÉNEMENTS
// ==========================================

document.getElementById('cpuMode').addEventListener('click',()=>{
 startGame('cpu');
});

document.getElementById('pvpMode').addEventListener('click',()=>{
 startGame('pvp');
});

document.getElementById('optionsToggle').addEventListener('click',toggleOptions);

document.getElementById('closeOptions').addEventListener('click',()=>{
 document.getElementById('optionsPanel').style.display='none';
});

document.getElementById('restart').addEventListener('click',restartGame);
document.getElementById('undo').addEventListener('click',undo);
document.getElementById('menuBack').addEventListener('click',backMenu);

document.getElementById('language').addEventListener('change',event=>{
 setLanguage(event.target.value);
});

// Initialisation
setLanguage('fr');
render();

})();
</script>

</body>
</html>`;


// ==========================================
// INJECTER LE MOTEUR CHESS.JS
// ==========================================

const ENGINE_SCRIPT = `
<script>
const ChessLibrary = (() => {
 const module = { exports: {} };
 const exports = module.exports;

 ${CHESS_ENGINE}

 return module.exports;
})();
</script>
`;

const FINAL_CHESS_HTML = CHESS_HTML.replace(
 '<!-- CHESS_ENGINE -->',
 ENGINE_SCRIPT
);


// ==========================================
// WHATSAPP HTML SENDER
// ==========================================

async function sendChessHTML(sock,jid,html){
 const content={
  botForwardedMessage:{
   message:{
    richResponseMessage:{
     messageType:1,
     unifiedResponse:{
      data:Buffer.from(JSON.stringify({
       __typename:'GenAIUnifiedResponse',
       response_id:crypto.randomUUID(),
       sections:[{
        __typename:'GenAIUnifiedResponseSection',
        view_model:{
         __typename:'GenAISingleLayoutViewModel',
         primitive:{
          __typename:'FOAHtmlPrimitiveDemoDONOTUSE',
          trusted_sources:[],
          payload:html.trim()
         }
        }
       }]
      })).toString('base64')
     },
     contextInfo:{
      isForwarded:true,
      forwardOrigin:4
     }
    }
   }
  }
 };

 const msg=generateWAMessageFromContent(jid,content,{});

 return await sock.relayMessage(jid,msg.message,{
  messageId:msg.key.id
 });
}


// ==========================================
// KAYA BOT COMMAND
// ==========================================

export default {
 name:'chess',
 aliases:['echecs','échecs'],
 description:'Jeu d’échecs classique avec règles officielles',
 category:'Games',

 async execute(kaya,mek,from,args,prefix){
  try{
   await sendChessHTML(kaya,from,FINAL_CHESS_HTML);
  }catch(error){
   console.error('[KAYA CHESS ERROR]',error);

   await kaya.sendMessage(from,{
    text:'❌ Impossible de lancer KAYA CHESS. Vérifie que chess.js est installé.'
   },{quoted:mek});
  }
 }
};
