"use client";
import type { Activity, MiniGameView } from "../lib/protocol";
import { objectSvg, objectName } from "../lib/world-art";
const image=(svg:string)=>"data:image/svg+xml;charset=utf-8,"+encodeURIComponent(svg);
type Props={activity:Activity;now:number;connected:boolean;onAction:(option:number,round:number)=>void};
export function MiniGame({activity,now,connected,onAction}:Props){
 const g=activity.mini;if(!g)return null;
 const disabled=!connected||!activity.joined||now<activity.starts||!!activity.result;
 if(g.type==="memory-garden"){
  return <div className="mini-game">
   <div className="game-scoreline"><strong>{g.matched.length/2} / 6 pairs</strong><span>{g.attempts} {g.attempts===1?"try":"tries"}</span></div>
   <progress aria-label="Pairs found" value={g.matched.length} max={12}/>
   <div className="memory-board">{g.cards.map((card,i)=>{
    const matched=g.matched.includes(i),visible=card!==null;
    return <button key={i} className={"memory-card "+(matched?"matched":visible?"flipped":"hidden-card")} aria-label={matched?"Matched "+objectName(card!):visible?objectName(card!):"Flip card "+(i+1)} disabled={disabled||g.locked||visible} onClick={()=>onAction(i,g.attempts)}>{visible?<img alt="" src={image(objectSvg(card!))}/>:<span aria-hidden>✳</span>}{matched&&<small aria-hidden>✓</small>}</button>;
   })}</div>
   {!activity.result&&<p className="mini-hint" aria-live="polite">{g.locked?"Not quite — remember where those cards were!":g.open.length===1?"Find the matching card.":"Flip any two cards to find a match."}</p>}
  </div>;
 }
 if(g.type==="signal-hunt"){
  const guessMap=new Map(g.guesses.map(v=>[v.index,v.distance]));
  return <div className="mini-game">
   <div className="game-scoreline"><strong>✦ {g.found} / 3 fireflies</strong><span>{24-g.tries} searches left</span></div>
   <progress aria-label="Fireflies found" value={g.found} max={3}/>
   <div className="signal-board">{Array.from({length:25},(_,i)=>{
    const distance=guessMap.get(i),tone=distance===undefined?"unknown":distance===0?"found":distance===1?"hot":distance<=3?"warm":"cold";
    const label=distance===undefined?"Unsearched":distance===0?"Found":distance===1?"Hot":distance<=3?"Warm":"Cold";
    return <button key={i} className={"signal-tile "+tone} disabled={disabled||distance!==undefined||now<g.nextAt} aria-label={`${label} tile, row ${1+Math.floor(i/5)}, column ${1+i%5}`} onClick={()=>onAction(i,g.round)}><span aria-hidden>{distance===undefined?"·":distance===0?"✦":distance}</span></button>;
   })}</div>
   <div className="signal-legend"><span><i className="hot"/>1 step</span><span><i className="warm"/>2–3 steps</span><span><i className="cold"/>4+ steps</span></div>
   {!activity.result&&<p className="mini-hint" aria-live="polite">{g.feedback}</p>}
  </div>;
 }
 return <QuizGame g={g} disabled={disabled} now={now} onAction={onAction}/>;
}
function QuizGame({g,now,disabled,onAction}:{g:Extract<MiniGameView,{type:"cafe-quiz"}>;now:number;disabled:boolean;onAction:Props["onAction"]}){
 return <div className="mini-game quiz-game">
  <div className="game-scoreline"><strong>Puzzle {g.round+1} / 5</strong><span>★ {g.score} correct</span></div>
  <div className="quiz-question"><span>{Math.max(0,Math.ceil((g.roundEnds-now)/1000))}s {g.revealed?"to next":"to vote"}</span><h4>{g.question}</h4></div>
  <div className="quiz-choices">{g.choices.map((choice,i)=><button className={(g.selected===i?"is-picked ":"")+(g.revealed&&g.correct===i?"is-correct":g.revealed&&g.winning===i?"is-wrong":"")} disabled={disabled||g.revealed||now>=g.roundEnds} aria-pressed={g.selected===i} key={i} onClick={()=>onAction(i,g.round)}><span>{String.fromCharCode(65+i)}</span>{choice}{g.revealed&&g.correct===i&&<b>✓</b>}</button>)}</div>
  <p className="mini-hint" aria-live="polite">{g.revealed?`${g.winning===g.correct?"Correct! ":""}${g.explanation}`:g.selected!==undefined?`Vote recorded · ${g.voteCount} vote${g.voteCount===1?"":"s"} so far.`:"Choose an answer before time is up. Votes stay hidden until the reveal."}</p>
 </div>;
}
