
import { generateWAMessageFromContent } from '@whiskeysockets/baileys';
import crypto from 'node:crypto';

// ==========================================
// KAYA BOT V4 - KAYA LUDO V2
// 4 JOUEURS - CPU - PIONS 3D - DÉ 3D
// ==========================================

const LUDO_HTML = String.raw`<!DOCTYPE html>
<html lang="fr">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no">
<title>KAYA LUDO</title>

<style>
*{box-sizing:border-box;-webkit-tap-highlight-color:transparent}

body{
 margin:0;padding:9px 7px 15px;
 background:#100d0a;color:#fff;
 font-family:Arial,sans-serif;text-align:center
}

.shell{
 max-width:480px;margin:auto;padding:10px;
 background:linear-gradient(145deg,#302315,#1b140d);
 border:2px solid #72532c;border-radius:18px;
 box-shadow:0 5px 25px #0009
}

.logo{
 font-size:21px;font-weight:900;
 letter-spacing:2px;color:#f5d58a
}

.sub{
 font-size:9px;color:#b9a17c;
 margin:4px 0 10px
}

.panel{
 background:#241b11;border:1px solid #72532c;
 border-radius:12px;padding:10px;margin-bottom:8px
}

h3{font-size:14px;margin:4px 0 12px;color:#f5d58a}

button{
 border:1px solid #80613b;border-radius:9px;
 padding:11px 9px;font-size:11px;font-weight:800;
 color:#fff;background:#302416;cursor:pointer
}

button:active{transform:scale(.96)}

button.selected{
 background:#f4d477;color:#30200c;
 border-color:#ffe8a5
}

#menuOptions{display:grid;gap:7px}
#menuOptions button{width:100%;min-height:39px}

#startBtn{
 width:100%;margin-top:10px;
 background:linear-gradient(90deg,#29d89a,#24c8d4);
 color:#10251e;border:0;font-size:13px
}

.hint{
 font-size:10px;color:#b9aa91;
 line-height:1.5;margin:10px 3px 2px
}

#game{display:none}

#score{
 display:flex;justify-content:center;
 gap:7px;flex-wrap:wrap;margin:0 0 8px
}

.score{
 border:1px solid #71532f;border-radius:20px;
 padding:7px 10px;font-size:10px;font-weight:bold;
 background:#302416;color:#e8d5ad;
 display:inline-flex;align-items:center;gap:6px;
 transition:all .25s ease
}

.score .dot{
 width:10px;height:10px;border-radius:50%;
 display:inline-block;border:1px solid #ffffff88
}

.score.active{
 background:#f5d477;color:#2c1d0b;
 border-color:#fff0b8;
 transform:scale(1.06);
 box-shadow:0 0 14px #f5d47788;
 animation:playerPulse 1.5s infinite
}

@keyframes playerPulse{
 50%{box-shadow:0 0 20px #f5d477bb}
}

#status{
 font-size:11px;color:#f5d477;
 min-height:20px;line-height:1.5;
 font-weight:bold
}

#boardWrap{
 position:relative;width:100%;margin:7px auto;
 padding:5px;background:#080706;
 border:2px solid #9b753f;
 border-radius:11px;
 box-shadow:0 4px 12px #0008;
 transition:box-shadow .3s
}

#boardWrap.turn-active{
 box-shadow:0 0 16px #f5d47766,0 4px 12px #0008
}

#board{
 display:block;width:100%;height:auto;
 touch-action:manipulation
}

/* ==========================================
   DÉ 3D
========================================== */

#diceArea{
 display:flex;align-items:center;
 justify-content:center;gap:13px;
 margin:12px 0 9px;min-height:78px
}

#dice{
 width:76px;height:76px;
 flex:none;display:flex;
 align-items:center;justify-content:center;
 perspective:700px;background:transparent;
 border:0;box-shadow:none;
 cursor:pointer;touch-action:manipulation
}

.cube{
 position:relative;
 width:58px;height:58px;
 transform-style:preserve-3d;
 transform:rotateX(-18deg) rotateY(-25deg);
 transition:transform .3s
}

.diceFace{
 position:absolute;
 inset:0;
 display:grid;
 grid-template-columns:repeat(3,1fr);
 grid-template-rows:repeat(3,1fr);
 align-items:center;justify-items:center;
 padding:5px;
 border-radius:10px;
 background:linear-gradient(145deg,#fff,#dedede);
 border:1px solid #aaa;
 box-shadow:inset -3px -3px 5px #aaa;
 backface-visibility:hidden
}

.diceFace.front{transform:translateZ(29px)}
.diceFace.back{transform:rotateY(180deg) translateZ(29px)}
.diceFace.right{transform:rotateY(90deg) translateZ(29px)}
.diceFace.left{transform:rotateY(-90deg) translateZ(29px)}
.diceFace.top{transform:rotateX(90deg) translateZ(29px)}
.diceFace.bottom{transform:rotateX(-90deg) translateZ(29px)}

.diceDot{
 width:9px;height:9px;
 border-radius:50%;
 background:radial-gradient(circle at 30% 25%,#777,#111 75%);
 box-shadow:inset 1px 1px 2px #0008,0 1px 1px #fff
}

#dice.ready .cube{
 animation:diceIdle 2s infinite ease-in-out
}

#dice.rolling .cube{
 animation:diceRoll .18s infinite linear
}

#dice.locked .cube{opacity:.65}

@keyframes diceIdle{
 50%{transform:rotateX(-25deg) rotateY(-38deg) translateY(-3px)}
}

@keyframes diceRoll{
 0%{transform:rotateX(0deg) rotateY(0deg) rotateZ(0deg) translateY(0)}
 25%{transform:rotateX(100deg) rotateY(90deg) rotateZ(30deg) translateY(-9px)}
 50%{transform:rotateX(190deg) rotateY(180deg) rotateZ(-25deg) translateY(0)}
 75%{transform:rotateX(280deg) rotateY(270deg) rotateZ(20deg) translateY(-8px)}
 100%{transform:rotateX(360deg) rotateY(360deg) rotateZ(0deg) translateY(0)}
}

#diceText{
 text-align:left;font-size:10px;
 color:#d5c3a2;line-height:1.7
}

#diceText b{color:#ffe39a}

/* ==========================================
   COMMANDES
========================================== */

.actions{
 display:flex;gap:7px;margin-top:8px
}

.actions button{flex:1}

.footer{
 font-size:9px;color:#a18c6b;margin-top:9px
}

</style>
</head>

<body>

<div class="shell">

 <div class="logo">🎲 KAYA LUDO 🎲</div>
 <div class="sub">『 BY KAYA BOT V4 』</div>

 <div id="menu" class="panel">

  <h3>COMMENT VOULEZ-VOUS JOUER ?</h3>

  <div id="menuOptions">
   <button class="selected" data-mode="cpu1">👤 Vous vs 1 Ordinateur</button>
   <button data-mode="cpu3">🤖 Vous vs 3 Ordinateurs</button>
   <button data-mode="p2">👥 2 joueurs - un téléphone</button>
   <button data-mode="p4">👥 4 joueurs - un téléphone</button>
  </div>

  <button id="startBtn">▶ Commencer la partie</button>

  <div class="hint">
   Faites un 6 pour sortir un pion de votre base.<br>
   Capturez vos adversaires et amenez vos 4 pions au centre avec un jet exact !
  </div>

 </div>

 <div id="game">

  <div class="panel">
   <div id="score"></div>
   <div id="status">La partie commence !</div>
  </div>

  <div id="boardWrap">
   <canvas id="board" width="600" height="600"></canvas>
  </div>

  <div id="diceArea">

   <div id="dice" class="ready">
    <div class="cube" id="cube"></div>
   </div>

   <div id="diceText">
    <b>VOTRE TOUR</b><br>
    Touchez le dé pour lancer 🎲
   </div>

  </div>

  <div class="actions">
   <button id="newGame">↻ Recommencer</button>
   <button id="backMenu">☰ Menu</button>
  </div>

  <div class="footer">
   Touchez un pion surligné pour le déplacer.
  </div>

 </div>

</div>

<script>
(() => {
'use strict';

// ==========================================
// INITIALISATION
// ==========================================

const canvas=document.getElementById('board');
const ctx=canvas.getContext('2d');

const diceEl=document.getElementById('dice');
const cubeEl=document.getElementById('cube');
const statusEl=document.getElementById('status');
const diceText=document.getElementById('diceText');
const scoreEl=document.getElementById('score');
const boardWrap=document.getElementById('boardWrap');

const COLORS=['#e83b48','#32b96d','#f2c735','#368fe0'];
const DARK=['#a51f2d','#167b43','#a17c12','#185ca5'];
const GLOW=['#e83b4866','#32b96d66','#f2c73566','#368fe066'];

const NAMES=['ROUGE','VERT','JAUNE','BLEU'];
const START=[0,13,26,39];

const SAFE=[0,8,13,21,26,34,39,47];
const STARS=[8,21,34,47];

const DICE_PATTERNS={
 1:[4],
 2:[0,8],
 3:[0,4,8],
 4:[0,2,6,8],
 5:[0,2,4,6,8],
 6:[0,2,3,5,6,8]
};

const TRACK=[
 [1,6],[2,6],[3,6],[4,6],[5,6],
 [6,5],[6,4],[6,3],[6,2],[6,1],[6,0],
 [7,0],[8,0],
 [8,1],[8,2],[8,3],[8,4],[8,5],
 [9,6],[10,6],[11,6],[12,6],[13,6],[14,6],
 [14,7],[14,8],
 [13,8],[12,8],[11,8],[10,8],[9,8],
 [8,9],[8,10],[8,11],[8,12],[8,13],[8,14],
 [7,14],[6,14],
 [6,13],[6,12],[6,11],[6,10],[6,9],
 [5,8],[4,8],[3,8],[2,8],[1,8],[0,8],
 [0,7],[0,6]
];

const LANES=[
 [[1,7],[2,7],[3,7],[4,7],[5,7],[6,7]],
 [[7,1],[7,2],[7,3],[7,4],[7,5],[7,6]],
 [[13,7],[12,7],[11,7],[10,7],[9,7],[8,7]],
 [[7,13],[7,12],[7,11],[7,10],[7,9],[7,8]]
];

// Positions identiques dans chaque base.
// Les coordonnées de chaque maison sont ajoutées séparément.

const BASES=[
 [[1.5,1.5],[4.5,1.5],[1.5,4.5],[4.5,4.5]],
 [[1.5,1.5],[4.5,1.5],[1.5,4.5],[4.5,4.5]],
 [[1.5,1.5],[4.5,1.5],[1.5,4.5],[4.5,4.5]],
 [[1.5,1.5],[4.5,1.5],[1.5,4.5],[4.5,4.5]]
];

const PAD=15;
const UNIT=(600-PAD*2)/15;

// ==========================================
// ÉTAT DU JEU
// ==========================================

let players=[];
let current=0;
let dice=0;
let sixStreak=0;
let valid=[];
let selectedMode='cpu1';
let rolling=false;
let over=false;

let rollTimer=null;
let cpuTimer=null;
let noMoveTimer=null;

// ==========================================
// OUTILS
// ==========================================

function cellCenter(x,y){
 return {
  x:PAD+(x+.5)*UNIT,
  y:PAD+(y+.5)*UNIT
 };
}

function rectCell(x,y,w,h,color){
 ctx.fillStyle=color;
 ctx.fillRect(
  PAD+x*UNIT,
  PAD+y*UNIT,
  w*UNIT,
  h*UNIT
 );
}

function rounded(x,y,w,h,r,color){
 ctx.fillStyle=color;
 ctx.beginPath();
 ctx.roundRect(x,y,w,h,r);
 ctx.fill();
}

function stopTimers(){
 clearInterval(rollTimer);
 clearTimeout(cpuTimer);
 clearTimeout(noMoveTimer);

 rollTimer=null;
 cpuTimer=null;
 noMoveTimer=null;
}

// ==========================================
// DÉ 3D
// ==========================================

const FACE_NAMES=['front','back','right','left','top','bottom'];

function createDiceFace(value,faceName){
 const face=document.createElement('div');

 face.className='diceFace '+faceName;

 const positions=DICE_PATTERNS[value];

 for(let i=0;i<9;i++){
  const dot=document.createElement('span');

  if(positions.includes(i)){
   dot.className='diceDot';
  }

  face.appendChild(dot);
 }

 return face;
}

function renderDice(value){
 cubeEl.innerHTML='';

 // Les six faces du véritable cube.
 const faceValues=[
  value,
  value===1?6:1,
  3,
  4,
  5,
  2
 ];

 FACE_NAMES.forEach((name,index)=>{
  cubeEl.appendChild(
   createDiceFace(faceValues[index],name)
  );
 });
}

function applyDiceColor(colorIndex){
 const c=COLORS[colorIndex]||COLORS[0];
 const d=DARK[colorIndex]||DARK[0];
 const g=GLOW[colorIndex]||GLOW[0];

 diceEl.style.setProperty('--dice-color',c);
 diceEl.style.setProperty('--dice-dark',d);
 diceEl.style.setProperty('--dice-glow',g);
}

// ==========================================
// JOUEURS
// ==========================================

function createPlayers(mode){

 let colors;

 if(mode==='cpu1'||mode==='p2'){
  colors=[0,2];
 }else{
  colors=[0,1,2,3];
 }

 players=colors.map((color,i)=>({
  color,
  cpu:mode==='cpu1'?i===1:
      mode==='cpu3'?i>0:false,
  pawns:[-1,-1,-1,-1],
  finished:0
 }));
}

// ==========================================
// DÉMARRER
// ==========================================

function startGame(){
 stopTimers();

 createPlayers(selectedMode);

 document.getElementById('menu').style.display='none';
 document.getElementById('game').style.display='block';

 resetGame();
}

function resetGame(){
 stopTimers();

 players.forEach(p=>{
  p.pawns=[-1,-1,-1,-1];
  p.finished=0;
 });

 current=0;
 dice=0;
 sixStreak=0;
 valid=[];
 rolling=false;
 over=false;

 renderDice(1);

 diceEl.className='ready';

 statusEl.textContent='La partie commence !';

 diceText.innerHTML=
  '<b>VOTRE TOUR</b><br>Touchez le dé pour lancer 🎲';

 update();
 cpuTurn();
}

function backMenu(){
 stopTimers();

 document.getElementById('game').style.display='none';
 document.getElementById('menu').style.display='block';
}

// ==========================================
// BASES
// ==========================================

function getBaseOffset(color){
 return {
  x:color===0||color===3?0:9,
  y:color===0||color===1?0:9
 };
}

function drawBase(color,x,y){

 const isActive=players[current]&&
  players[current].color===color;

 if(isActive){
  ctx.save();
  ctx.shadowColor=COLORS[color];
  ctx.shadowBlur=18;
 }

 rectCell(x,y,6,6,COLORS[color]);

 if(isActive){
  ctx.restore();

  ctx.save();
  ctx.strokeStyle='#fff3a0';
  ctx.lineWidth=3;

  ctx.strokeRect(
   PAD+x*UNIT+2,
   PAD+y*UNIT+2,
   6*UNIT-4,
   6*UNIT-4
  );

  ctx.restore();
 }

 const bx=PAD+(x+1)*UNIT;
 const by=PAD+(y+1)*UNIT;
 const size=UNIT*4;

 rounded(bx,by,size,size,12,'#fff8e9');

 BASES[color].forEach(pos=>{
  const px=PAD+(x+pos[0])*UNIT;
  const py=PAD+(y+pos[1])*UNIT;

  ctx.fillStyle='#e9e3d8';

  ctx.beginPath();
  ctx.arc(px,py,UNIT*.39,0,Math.PI*2);
  ctx.fill();

  ctx.strokeStyle=DARK[color];
  ctx.lineWidth=3;
  ctx.stroke();
 });
}

// ==========================================
// CASES
// ==========================================

function drawCell(x,y,color='#fff',stroke='#c7c0b3'){
 const c=cellCenter(x,y);
 const s=UNIT*.92;

 ctx.fillStyle=color;
 ctx.strokeStyle=stroke;
 ctx.lineWidth=1.5;

 ctx.fillRect(c.x-s/2,c.y-s/2,s,s);
 ctx.strokeRect(c.x-s/2,c.y-s/2,s,s);
}

function drawStar(cx,cy,radius){
 ctx.save();
 ctx.fillStyle='#8c7f68';
 ctx.beginPath();

 for(let i=0;i<10;i++){
  const r=i%2===0?radius:radius*.45;
  const angle=(i*Math.PI)/5-Math.PI/2;

  const x=cx+Math.cos(angle)*r;
  const y=cy+Math.sin(angle)*r;

  if(i===0)ctx.moveTo(x,y);
  else ctx.lineTo(x,y);
 }

 ctx.closePath();
 ctx.fill();
 ctx.restore();
}

// ==========================================
// COORDONNÉES DES PIONS
// ==========================================

function pawnBaseCoord(player,index){
 const p=players[player];
 const pos=BASES[p.color][index];
 const offset=getBaseOffset(p.color);

 return {
  x:PAD+(offset.x+pos[0])*UNIT,
  y:PAD+(offset.y+pos[1])*UNIT
 };
}

function pawnCellKey(player,index){
 const p=players[player];
 const step=p.pawns[index];

 if(step===-1){
  return 'base-'+player+'-'+index;
 }

 if(step>=52){
  const lanePos=LANES[p.color][step-52];

  return 'lane-'+lanePos[0]+'-'+lanePos[1];
 }

 const trackPos=TRACK[(START[p.color]+step)%52];

 return 'track-'+trackPos[0]+'-'+trackPos[1];
}

// ==========================================
// POSITION DE TOUS LES PIONS
// ==========================================

function getAllPawnRenderItems(){

 const groups=new Map();

 players.forEach((p,pi)=>{
  p.pawns.forEach((step,index)=>{

   if(step===57)return;

   const key=pawnCellKey(pi,index);

   if(!groups.has(key)){
    groups.set(key,[]);
   }

   groups.get(key).push({
    pi,index,step,color:p.color
   });
  });
 });

 const items=[];

 groups.forEach(group=>{
  const count=group.length;

  group.forEach((item,idx)=>{

   let x,y,scale=1;

   if(item.step===-1){

    const basePos=pawnBaseCoord(item.pi,item.index);

    x=basePos.x;
    y=basePos.y;

   }else{

    const target=item.step>=52
     ?LANES[item.color][item.step-52]
     :TRACK[(START[item.color]+item.step)%52];

    const cellPos=cellCenter(target[0],target[1]);

    if(count===1){
     x=cellPos.x;
     y=cellPos.y;
    }else{
     const angle=(idx/count)*Math.PI*2-Math.PI/2;
     const radius=UNIT*.18;

     x=cellPos.x+Math.cos(angle)*radius;
     y=cellPos.y+Math.sin(angle)*radius;

     scale=count>=3?.72:.85;
    }
   }

   items.push({
    ...item,
    x,y,scale,
    highlight:item.pi===current&&valid.includes(item.index)
   });
  });
 });

 return items;
}

// ==========================================
// DESSIN DES PIONS 3D
// ==========================================

function drawPawn(x,y,color,highlight=false,scale=1){

 ctx.save();

 const s=scale;
 const r=UNIT*.30*s;

 // Ombre au sol
 ctx.fillStyle='#0008';

 ctx.beginPath();
 ctx.ellipse(
  x,y+UNIT*.24*s,
  r*1.15,r*.42,
  0,0,Math.PI*2
 );
 ctx.fill();

 // Pied du pion
 ctx.fillStyle=DARK[color];

 ctx.beginPath();
 ctx.ellipse(
  x,y+UNIT*.19*s,
  r*.95,r*.42,
  0,0,Math.PI*2
 );
 ctx.fill();

 // Corps avec dégradé
 const gradient=ctx.createLinearGradient(
  x-r,y-UNIT*.2*s,
  x+r,y+UNIT*.2*s
 );

 gradient.addColorStop(0,'#ffffffcc');
 gradient.addColorStop(.18,COLORS[color]);
 gradient.addColorStop(.75,COLORS[color]);
 gradient.addColorStop(1,DARK[color]);

 ctx.fillStyle=gradient;
 ctx.beginPath();

 ctx.moveTo(x-r*.75,y+UNIT*.15*s);

 ctx.bezierCurveTo(
  x-r*.9,y+UNIT*.02*s,
  x-r*.5,y-UNIT*.08*s,
  x-r*.52,y-UNIT*.20*s
 );

 ctx.bezierCurveTo(
  x-r*.55,y-UNIT*.32*s,
  x-r*.30,y-UNIT*.40*s,
  x,y-UNIT*.40*s
 );

 ctx.bezierCurveTo(
  x+r*.30,y-UNIT*.40*s,
  x+r*.55,y-UNIT*.32*s,
  x+r*.52,y-UNIT*.20*s
 );

 ctx.bezierCurveTo(
  x+r*.5,y-UNIT*.08*s,
  x+r*.9,y+.02*UNIT*s,
  x+r*.75,y+UNIT*.15*s
 );

 ctx.closePath();
 ctx.fill();

 ctx.strokeStyle='#ffffffcc';
 ctx.lineWidth=1.5*s;
 ctx.stroke();

 // Sommet arrondi
 const top=ctx.createRadialGradient(
  x-r*.25,y-UNIT*.34*s,1,
  x,y-UNIT*.34*s,r*.55
 );

 top.addColorStop(0,'#ffffff');
 top.addColorStop(.25,COLORS[color]);
 top.addColorStop(1,DARK[color]);

 ctx.fillStyle=top;

 ctx.beginPath();
 ctx.arc(
  x,y-UNIT*.34*s,
  r*.55,0,Math.PI*2
 );
 ctx.fill();

 ctx.strokeStyle='#ffffffcc';
 ctx.lineWidth=1.3*s;
 ctx.stroke();

 // Reflet
 ctx.fillStyle='#ffffff66';

 ctx.beginPath();
 ctx.ellipse(
  x-r*.32,y-UNIT*.08*s,
  r*.13,r*.24,
  -.2,0,Math.PI*2
 );
 ctx.fill();

 // Sélection lumineuse
 if(highlight){

  ctx.shadowColor=COLORS[color];
  ctx.shadowBlur=15;

  ctx.strokeStyle='#fff3a0';
  ctx.lineWidth=3*s;

  ctx.beginPath();
  ctx.arc(
   x,y-UNIT*.10*s,
   r*1.4,0,Math.PI*2
  );
  ctx.stroke();

  ctx.shadowBlur=0;

  // Flèche au-dessus du pion
  ctx.fillStyle='#fff3a0';

  ctx.beginPath();
  ctx.moveTo(x,y-UNIT*.85*s);
  ctx.lineTo(x-UNIT*.13*s,y-UNIT*.62*s);
  ctx.lineTo(x+UNIT*.13*s,y-UNIT*.62*s);
  ctx.closePath();
  ctx.fill();
 }

 ctx.restore();
}

// ==========================================
// DESSIN DU PLATEAU
// ==========================================

function drawBoard(){

 ctx.clearRect(0,0,600,600);

 ctx.fillStyle='#f5efdf';
 ctx.fillRect(0,0,600,600);

 // Les quatre maisons
 drawBase(0,0,0);
 drawBase(1,9,0);
 drawBase(2,9,9);
 drawBase(3,0,9);

 // Circuit principal
 TRACK.forEach((pos,i)=>{

  drawCell(
   pos[0],pos[1],
   SAFE.includes(i)?'#e9e3d5':'#fff'
  );

  if(START.includes(i)){

   const c=cellCenter(pos[0],pos[1]);

   ctx.fillStyle=COLORS[START.indexOf(i)];

   ctx.beginPath();
   ctx.arc(c.x,c.y,UNIT*.28,0,Math.PI*2);
   ctx.fill();

  }else if(STARS.includes(i)){

   const c=cellCenter(pos[0],pos[1]);
   drawStar(c.x,c.y,UNIT*.24);
  }
 });

 // Couloirs d'arrivée
 LANES.forEach((lane,color)=>{
  lane.forEach((pos,i)=>{

   drawCell(pos[0],pos[1],COLORS[color]);

   if(i===5){
    const c=cellCenter(pos[0],pos[1]);

    ctx.fillStyle='#fff';

    ctx.beginPath();
    ctx.arc(c.x,c.y,UNIT*.13,0,Math.PI*2);
    ctx.fill();
   }
  });
 });

 // Centre du Ludo
 const c=cellCenter(7,7);
 const half=UNIT*1.5;

 const triangles=[
  {
   p:[[c.x-half,c.y-half],[c.x,c.y],[c.x-half,c.y+half]],
   color:COLORS[0]
  },
  {
   p:[[c.x-half,c.y-half],[c.x+half,c.y-half],[c.x,c.y]],
   color:COLORS[1]
  },
  {
   p:[[c.x+half,c.y-half],[c.x+half,c.y+half],[c.x,c.y]],
   color:COLORS[2]
  },
  {
   p:[[c.x+half,c.y+half],[c.x-half,c.y+half],[c.x,c.y]],
   color:COLORS[3]
  }
 ];

 triangles.forEach(t=>{
  ctx.beginPath();

  ctx.moveTo(t.p[0][0],t.p[0][1]);
  ctx.lineTo(t.p[1][0],t.p[1][1]);
  ctx.lineTo(t.p[2][0],t.p[2][1]);

  ctx.closePath();

  ctx.fillStyle=t.color;
  ctx.fill();

  ctx.strokeStyle='#fff';
  ctx.lineWidth=2;
  ctx.stroke();
 });

 // Tous les pions
 const items=getAllPawnRenderItems();

 // Dessiner les pions non sélectionnés avant les pions actifs
 items.sort((a,b)=>
  Number(a.highlight)-Number(b.highlight)
 );

 items.forEach(item=>{
  drawPawn(
   item.x,
   item.y,
   item.color,
   item.highlight,
   item.scale
  );
 });
}

// ==========================================
// ACTUALISATION DE L'INTERFACE
// ==========================================

function update(){

 const activePlayer=players[current];

 applyDiceColor(activePlayer?activePlayer.color:0);

 scoreEl.innerHTML='';

 players.forEach((p,i)=>{

  const el=document.createElement('div');

  el.className='score'+(i===current?' active':'');

  const dot=document.createElement('span');

  dot.className='dot';
  dot.style.background=COLORS[p.color];

  el.appendChild(dot);

  const label=
   (p.cpu?NAMES[p.color]+' CPU':NAMES[p.color])+
   ' '+p.finished+'/4';

  el.appendChild(document.createTextNode(label));

  scoreEl.appendChild(el);
 });

 if(over||rolling||(activePlayer&&activePlayer.cpu)||dice!==0){
  diceEl.className=rolling?'rolling':'locked';
 }else{
  diceEl.className='ready';
 }

 boardWrap.classList.toggle('turn-active',!over);

 drawBoard();
}

// ==========================================
// COUPS POSSIBLES
// ==========================================

function getValidMoves(player,value){

 const p=players[player];
 const result=[];

 p.pawns.forEach((step,index)=>{

  if(step===57)return;

  if(step===-1){

   if(value===6)result.push(index);

  }else if(step+value<=57){

   result.push(index);
  }
 });

 return result;
}

// ==========================================
// RÉSULTAT DU DÉ
// ==========================================

function finishDiceRoll(finalValue){

 dice=finalValue;

 renderDice(dice);

 rolling=false;

 if(dice===6){
  sixStreak++;
 }else{
  sixStreak=0;
 }

 // Trois 6 consécutifs
 if(sixStreak>=3){

  const p=players[current];

  valid=[];

  statusEl.textContent=
   '⚠️ Trois 6 d’affilée ! Tour annulé pour '+
   NAMES[p.color]+'.';

  diceText.innerHTML=
   '<b>TROIS 6 !</b><br>Changement de joueur...';

  update();

  noMoveTimer=setTimeout(()=>{
   dice=0;
   sixStreak=0;
   nextTurn(false);
  },1150);

  return;
 }

 resolveRoll();
}

// ==========================================
// LANCER DU DÉ HUMAIN
// ==========================================

function rollDice(){

 if(over||rolling||players[current].cpu||dice!==0)return;

 rolling=true;

 diceEl.className='rolling';

 statusEl.textContent='Lancer du dé...';

 diceText.innerHTML=
  '<b>LANCER EN COURS...</b><br>Patientez';

 let count=0;

 rollTimer=setInterval(()=>{

  renderDice(1+Math.floor(Math.random()*6));

  count++;

  if(count>=12){

   clearInterval(rollTimer);
   rollTimer=null;

   finishDiceRoll(1+Math.floor(Math.random()*6));
  }

 },75);
}

// ==========================================
// LANCER DU DÉ CPU
// ==========================================

function cpuRoll(){

 if(over||!players[current].cpu||dice!==0)return;

 rolling=true;

 diceEl.className='rolling';

 statusEl.textContent=
  NAMES[players[current].color]+' lance le dé...';

 let count=0;

 rollTimer=setInterval(()=>{

  renderDice(1+Math.floor(Math.random()*6));

  count++;

  if(count>=10){

   clearInterval(rollTimer);
   rollTimer=null;

   finishDiceRoll(1+Math.floor(Math.random()*6));
  }

 },75);
}

// ==========================================
// ANALYSE DU LANCER
// ==========================================

function resolveRoll(){

 valid=getValidMoves(current,dice);

 const p=players[current];

 statusEl.textContent=
  (p.cpu?NAMES[p.color]+' CPU':'Vous')+
  ' avez obtenu '+dice+'.';

 if(valid.length===0){

  diceText.innerHTML=
   '<b>AUCUN COUP POSSIBLE</b><br>Passage du tour...';

  const extra=dice===6&&sixStreak<3;

  update();

  noMoveTimer=setTimeout(()=>{

   dice=0;
   nextTurn(extra);

  },1100);

  return;
 }

 diceText.innerHTML=
  '<b>'+(p.cpu?'ORDINATEUR':'À VOUS DE JOUER')+
  '</b><br>Choisissez un pion surligné';

 update();

 if(p.cpu)cpuChoose();
}

// ==========================================
// CAPTURE
// ==========================================

function captureAt(player,step){

 if(step<0||step>=52)return false;

 const p=players[player];

 const absolute=(START[p.color]+step)%52;

 if(SAFE.includes(absolute))return false;

 let captured=false;

 players.forEach((op,oi)=>{

  if(oi===player)return;

  op.pawns.forEach((other,index)=>{

   if(other<0||other>=52)return;

   const otherAbsolute=
    (START[op.color]+other)%52;

   if(otherAbsolute===absolute){

    op.pawns[index]=-1;
    captured=true;
   }
  });
 });

 return captured;
}

// ==========================================
// DÉPLACER UN PION
// ==========================================

function movePawn(index){

 if(over||!valid.includes(index))return;

 const p=players[current];

 const old=p.pawns[index];

 const next=old===-1?0:old+dice;

 if(next>57)return;

 p.pawns[index]=next;

 let captured=false;

 if(next<52){
  captured=captureAt(current,next);
 }

 if(next===57){
  p.finished++;
 }

 const won=p.finished===4;

 const extra=
  (dice===6&&sixStreak<3)||
  next===57||
  captured;

 dice=0;
 valid=[];

 // Victoire
 if(won){

  over=true;
  sixStreak=0;

  stopTimers();

  statusEl.textContent=
   '🏆 '+(p.cpu?NAMES[p.color]+' CPU':'VOUS')+
   ' AVEZ GAGNÉ !';

  diceText.innerHTML=
   '<b>PARTIE TERMINÉE</b><br>Bravo !';

  diceEl.className='locked';

  update();

  return;
 }

 if(captured){
  statusEl.textContent='💥 Pion adverse capturé !';
 }else if(next===57){
  statusEl.textContent='⭐ Un pion est arrivé au centre !';
 }

 update();

 cpuTimer=setTimeout(()=>{
  nextTurn(extra);
 },captured||next===57?700:350);
}

// ==========================================
// CHANGER DE JOUEUR
// ==========================================

function nextTurn(extra){

 if(over)return;

 if(!extra){

  current=(current+1)%players.length;
  sixStreak=0;
 }

 dice=0;
 valid=[];

 renderDice(1);

 const p=players[current];

 statusEl.textContent=
  (extra?'Rejouez ! ':'Tour : ')+
  (p.cpu?NAMES[p.color]+' CPU':NAMES[p.color]);

 diceText.innerHTML=p.cpu
  ?'<b>TOUR ORDINATEUR</b><br>Joue automatiquement...'
  :'<b>VOTRE TOUR</b><br>Touchez le dé pour lancer 🎲';

 update();

 cpuTurn();
}

// ==========================================
// TOUR CPU
// ==========================================

function cpuTurn(){

 if(over||!(players[current]&&players[current].cpu))return;

 cpuTimer=setTimeout(()=>{

  if(!over&&players[current].cpu&&dice===0){
   cpuRoll();
  }

 },700);
}

// ==========================================
// CHOIX DU CPU
// ==========================================

function cpuChoose(){

 if(!players[current].cpu||!valid.length)return;

 cpuTimer=setTimeout(()=>{

  if(over)return;

  const p=players[current];

  let choice=valid[0];

  // Priorité à la capture
  const captureMove=valid.find(i=>{

   const step=p.pawns[i];

   if(step===-1||step+dice>=52)return false;

   const abs=(START[p.color]+step+dice)%52;

   if(SAFE.includes(abs))return false;

   return players.some((op,oi)=>
    oi!==current&&
    op.pawns.some(o=>
     o>=0&&o<52&&
     (START[op.color]+o)%52===abs
    )
   );
  });

  // Sortir un pion si on obtient 6
  const home=valid.find(i=>p.pawns[i]===-1);

  if(captureMove!==undefined){

   choice=captureMove;

  }else if(dice===6&&home!==undefined){

   choice=home;

  }else{

   choice=valid.reduce((best,i)=>
    p.pawns[i]>p.pawns[best]?i:best,
    valid[0]
   );
  }

  movePawn(choice);

 },650);
}

// ==========================================
// CLIQUER SUR LE PLATEAU
// ==========================================

function handleBoardTap(event){

 if(over||players[current].cpu||!valid.length)return;

 const rect=canvas.getBoundingClientRect();

 const x=(event.clientX-rect.left)*600/rect.width;
 const y=(event.clientY-rect.top)*600/rect.height;

 const items=getAllPawnRenderItems()
  .filter(item=>item.highlight);

 for(const item of items){

  if(Math.hypot(x-item.x,y-item.y)<UNIT*.65){

   movePawn(item.index);
   return;
  }
 }
}

// ==========================================
// ÉVÉNEMENTS
// ==========================================

document.querySelectorAll('[data-mode]').forEach(button=>{

 button.addEventListener('click',()=>{

  selectedMode=button.dataset.mode;

  document.querySelectorAll('[data-mode]').forEach(b=>{
   b.classList.toggle('selected',b===button);
  });

 });
});

document.getElementById('startBtn')
 .addEventListener('click',startGame);

document.getElementById('newGame')
 .addEventListener('click',resetGame);

document.getElementById('backMenu')
 .addEventListener('click',backMenu);

diceEl.addEventListener('click',rollDice);

canvas.addEventListener('click',handleBoardTap);

// ==========================================
// INITIALISATION
// ==========================================

renderDice(1);
drawBoard();

})();
</script>

</body>
</html>`;

// ==========================================
// WHATSAPP HTML SENDER
// ==========================================

async function sendLudoHTML(sock,jid,html){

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
 name:'ludo',
 aliases:['ludogame'],
 description:'Play classic Ludo',
 category:'Games',

 async execute(kaya,mek,from,args,prefix){

  try{

   await sendLudoHTML(kaya,from,LUDO_HTML);

  }catch(error){

   console.error('[KAYA LUDO ERROR]',error);

   await kaya.sendMessage(from,{
    text:'❌ Unable to start Ludo.'
   },{quoted:mek});
  }
 }
};
