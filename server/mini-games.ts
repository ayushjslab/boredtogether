import { randomInt } from "node:crypto";
import type { MiniGameView, MiniGameType } from "../lib/protocol";

function shuffle<T>(items:readonly T[]):T[] {const a=[...items];for(let i=a.length-1;i>0;i--){const j=randomInt(i+1);[a[i],a[j]]=[a[j],a[i]];}return a;}
export const GAME_ROUND_MS=15000, QUIZ_REVEAL_MS=4000, MEMORY_DELAY_MS=1200, SIGNAL_DELAY_MS=800;
const symbols=["tree","house","pond","lantern","mushroom","creature","flower","campfire"] as const;
type Symbol = typeof symbols[number];
type Memory = {type:"memory-garden";cards:Symbol[];open:number[];matched:Set<number>;unlockAt:number;attempts:number;lastFlip:number;};
type Signal = {type:"signal-hunt";target:number;round:number;guesses:Map<number,number>;nextAt:number;found:number;tries:number;feedback:string;};
type QuizQuestion={question:string;choices:string[];correct:number;explanation:string};
const quizQuestions:QuizQuestion[]=[
 {question:"Which word becomes shorter when you add two letters?",choices:["Short","Tall","Long","Wide"],correct:0,explanation:"Add 'er' to short, and it becomes shorter."},
 {question:"What can fill a room without taking up space?",choices:["Light","A chair","Water","Sand"],correct:0,explanation:"Light fills a room without occupying physical volume."},
 {question:"You have 3 cups. You take 2 away. How many do you have?",choices:["1","2","3","0"],correct:1,explanation:"You took two cups, so you have two."},
 {question:"What has many keys but cannot open a lock?",choices:["A piano","A suitcase","A map","A clock"],correct:0,explanation:"A piano has keys for playing notes."},
 {question:"What is the next number: 2, 6, 12, 20, 30, ...?",choices:["36","40","42","44"],correct:2,explanation:"Each number is n × (n + 1). The next one is 6 × 7."},
 {question:"Which can you keep after giving it to someone?",choices:["A promise","A coin","A postcard","A sandwich"],correct:0,explanation:"You can keep a promise after giving your word."},
 {question:"How many corners does a triangle have?",choices:["2","3","4","6"],correct:1,explanation:"A triangle has three vertices."},
 {question:"A clock reads 3:00. What angle separates its hands?",choices:["45°","60°","90°","180°"],correct:2,explanation:"Three of twelve hour marks make one quarter of a circle."},
 {question:"Which letter appears twice in 'coffee' but not at all in 'tea'?",choices:["C","F","T","A"],correct:1,explanation:"Coffee has two Fs; tea has none."},
 {question:"Which weighs more: a kilogram of feathers or a kilogram of rice?",choices:["Feathers","Rice","Same weight","Depends on colour"],correct:2,explanation:"Both weigh exactly one kilogram."},
 {question:"Which of these is an anagram of LISTEN?",choices:["SILENT","ENLISTED","LITTLE","LINES"],correct:0,explanation:"SILENT rearranges all six letters of LISTEN."},
 {question:"If you overtake the runner in second place, where are you?",choices:["First","Second","Third","Last"],correct:1,explanation:"You take the place of the runner you overtook."},
 {question:"What can travel around the world while staying in a corner?",choices:["A stamp","A bicycle","A suitcase","A cloud"],correct:0,explanation:"A postage stamp stays in the corner of an envelope."},
 {question:"Which number is closest to 100: 88, 97, 105, or 110?",choices:["88","97","105","110"],correct:1,explanation:"97 is only three away from 100."},
 {question:"What do you break before you use it?",choices:["An egg","A book","A spoon","A notebook"],correct:0,explanation:"You crack an egg before using it in most recipes."},
 {question:"Which of these words has its letters in alphabetical order?",choices:["Almost","Coffee","Garden","Moon"],correct:0,explanation:"A, L, M, O, S, T appear in alphabetical order."},
 {question:"What number completes the pattern 1, 1, 2, 3, 5, 8, ...?",choices:["10","11","13","16"],correct:2,explanation:"Add the two previous numbers in the sequence."},
 {question:"Which object has a face and two hands but no arms?",choices:["A clock","A mirror","A kettle","A camera"],correct:0,explanation:"An analogue clock has a face and hands."},
 {question:"If every other tile in a row of nine is purple, starting with purple, how many are purple?",choices:["4","5","6","9"],correct:1,explanation:"Tiles 1, 3, 5, 7 and 9 are purple."},
 {question:"What has a head and a tail but no body?",choices:["A coin","A fox","A comet","A kite"],correct:0,explanation:"Coins have heads and tails."},
 {question:"What is next: J, F, M, A, M, J, J, ...?",choices:["A","S","M","D"],correct:0,explanation:"These are the first letters of the months; August is next."},
 {question:"Three friends share 18 biscuits equally. How many does each get?",choices:["3","6","8","9"],correct:1,explanation:"18 divided by 3 equals 6."},
 {question:"Which word can mean both a question and something you search for?",choices:["Query","Pillow","Lantern","Cup"],correct:0,explanation:"A query can be a question or a search request."},
 {question:"What gets wetter as it dries something else?",choices:["A towel","A fan","A candle","A window"],correct:0,explanation:"A towel absorbs water as it dries something."},
];
// Shuffle each question's choices as well as the question order.
type Quiz = {type:"cafe-quiz";questions:QuizQuestion[];index:number;roundStart:number;votes:Map<string,number>;score:number;revealed:boolean;winning?:number;total:number};
export type MiniGame=Memory|Signal|Quiz;
export function createMiniGame(type:MiniGameType,starts:number):MiniGame {
 if(type==="memory-garden"){const chosen=shuffle(symbols).slice(0,6);return {type,cards:shuffle([...chosen,...chosen]),open:[],matched:new Set(),unlockAt:0,attempts:0,lastFlip:-Infinity};}
 if(type==="signal-hunt")return {type,target:randomInt(25),round:0,guesses:new Map(),nextAt:starts,found:0,tries:0,feedback:"A firefly is hidden somewhere in the garden. Choose a tile to detect its signal."};
 const questions=shuffle(quizQuestions).slice(0,5).map(q=>{const order=shuffle(q.choices.map((_,i)=>i));return {...q,choices:order.map(i=>q.choices[i]),correct:order.indexOf(q.correct)};});
 return {type,questions,index:0,roundStart:starts,votes:new Map(),score:0,revealed:false,total:0};
}
export function miniTick(g:MiniGame,now:number):boolean {
 if(g.type==="memory-garden"){
  if(g.open.length===2&&now>=g.unlockAt)g.open=[];
  return g.matched.size===g.cards.length;
 }
 if(g.type==="signal-hunt"){return g.found>=3||g.tries>=24;}
 // Each round has a hidden answer and a brief reveal. Late actions cannot
 // accidentally carry the previous round's vote into a new round.
 while(g.index<g.questions.length&&now>=g.roundStart+GAME_ROUND_MS-QUIZ_REVEAL_MS){
  if(!g.revealed){
   const q=g.questions[g.index],counts=q.choices.map((_,i)=>[...g.votes.values()].filter(v=>v===i).length);
   const max=Math.max(...counts),leaders=counts.flatMap((n,i)=>n===max&&n>0?[i]:[]);
   g.winning=leaders.length===1?leaders[0]:undefined;g.total+=g.votes.size;
   if(g.winning===q.correct)g.score++;
   g.revealed=true;
  }
  if(now<g.roundStart+GAME_ROUND_MS)break;
  if(g.index===g.questions.length-1)return true;
  g.index++;g.roundStart+=GAME_ROUND_MS;g.revealed=false;g.votes.clear();g.winning=undefined;
 }
 return false;
}
export function miniAction(g:MiniGame,id:string,option:number,round:number|undefined,now:number):boolean {
 if(miniTick(g,now)||!Number.isInteger(option))return false;
 if(g.type==="memory-garden"){
  if(option<0||option>=g.cards.length||g.open.includes(option)||g.matched.has(option)||g.open.length===2||now-g.lastFlip<300||round!==g.attempts)return false;
  g.lastFlip=now;g.open.push(option);
  if(g.open.length===2){g.attempts++;const [a,b]=g.open;if(g.cards[a]===g.cards[b]){g.matched.add(a);g.matched.add(b);g.open=[];}else g.unlockAt=now+MEMORY_DELAY_MS;}
  return true;
 }
 if(g.type==="signal-hunt"){
  if(option<0||option>=25||round!==g.round||now<g.nextAt||g.guesses.has(option))return false;
  g.nextAt=now+SIGNAL_DELAY_MS;g.tries++;
  const distance=Math.abs(option%5-g.target%5)+Math.abs(Math.floor(option/5)-Math.floor(g.target/5));
  g.guesses.set(option,distance);
  if(distance===0){g.found++;g.feedback="You found a firefly!";if(g.found<3&&g.tries<24){let next=randomInt(24);if(next>=g.target)next++;g.target=next;g.round++;g.guesses.clear();g.feedback="Firefly "+g.found+" found! Search for the next one.";}}
  else g.feedback=distance<=1?"Glowing hot! One step away.":distance<=3?"Warm glow. Look nearby.":"A faint signal. Try farther away.";
  return true;
 }
 if(round!==g.index||g.revealed||option<0||option>=g.questions[g.index].choices.length)return false;
 g.votes.set(id,option);return true;
}
export function miniView(g:MiniGame,id:string):MiniGameView {
 if(g.type==="memory-garden")return {type:g.type,cards:g.cards.map((c,i)=>g.open.includes(i)||g.matched.has(i)?c:null),matched:[...g.matched],open:[...g.open],attempts:g.attempts,locked:g.open.length===2};
 if(g.type==="signal-hunt")return {type:g.type,round:g.round,found:g.found,tries:g.tries,guesses:[...g.guesses].map(([index,distance])=>({index,distance})),feedback:g.feedback,nextAt:g.nextAt};
 const q=g.questions[g.index];
 return {type:g.type,round:g.index,roundEnds:g.roundStart+(g.revealed?GAME_ROUND_MS:GAME_ROUND_MS-QUIZ_REVEAL_MS),question:q.question,choices:q.choices,score:g.score,selected:g.votes.get(id),voteCount:g.votes.size,revealed:g.revealed,correct:g.revealed?q.correct:undefined,winning:g.revealed?g.winning:undefined,explanation:g.revealed?q.explanation:undefined};
}
export function miniResult(g:MiniGame):string {
 if(g.type==="memory-garden")return g.matched.size===g.cards.length?`All 6 pairs found in ${g.attempts} tries! Great teamwork.`:`The room matched ${g.matched.size/2} of 6 pairs.`;
 if(g.type==="signal-hunt")return g.found===3?`All 3 fireflies rescued in ${g.tries} searches!`:`The room found ${g.found} of 3 fireflies.`;
 return `The room solved ${g.score} of 5 puzzles with ${g.total} total votes.`;
}
export function miniLeave(g:MiniGame,id:string){if(g.type==="cafe-quiz"&&!g.revealed)g.votes.delete(id);}
