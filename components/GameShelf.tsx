"use client";
import type { ActivityType, RoomState } from "../lib/protocol";
import { objectSvg } from "../lib/world-art";
const image=(svg:string)=>"data:image/svg+xml;charset=utf-8,"+encodeURIComponent(svg);
export const games: {id:ActivityType;name:string;description:string;duration:string;icon:string;tone:string}[]=[
 {id:"memory-garden",name:"Memory Garden",description:"Find all the matching pairs",duration:"75 sec",icon:"▧",tone:"mint"},
 {id:"signal-hunt",name:"Firefly Hunt",description:"Follow signals to find fireflies",duration:"90 sec",icon:"✦",tone:"gold"},
 {id:"cafe-quiz",name:"Café Brainbreak",description:"Five puzzles, one team",duration:"75 sec",icon:"?",tone:"violet"},
 {id:"crowd-control",name:"Crowd Control",description:"Get Pip to the gate",duration:"75 sec",icon:"↗",tone:"rose"},
 {id:"collective-world",name:"Collective World",description:"Create a little village",duration:"90 sec",icon:"✿",tone:"mint"},
 {id:"mystery-button",name:"The Mystery Button",description:"Reveal a surprise",duration:"35 sec",icon:"●",tone:"gold"},
 {id:"room-mystery",name:"Room vs Mystery",description:"Solve the clues",duration:"2 min",icon:"◈",tone:"violet"},
 {id:"great-divide",name:"The Great Divide",description:"Pick a side, start a debate",duration:"45 sec",icon:"◐",tone:"rose"}
];
const tileArt:Partial<Record<ActivityType,Parameters<typeof objectSvg>[0]>>={"memory-garden":"mushroom","collective-world":"house","signal-hunt":"lantern","crowd-control":"creature"};
export function GameShelf({room,now,connected,onChoose}:{room:RoomState|null;now:number;connected:boolean;onChoose:(id:ActivityType)=>void}){
 const solo=room?.people.length===1, cooldown=Math.max(0,Math.ceil(((room?.bored.cooldownUntil??now)-now)/1000));
 const disabled=!room||!connected||!!room.activity||cooldown>0;
 return <div className="game-shelf">
  <div className="shelf-heading"><div><h3>Play something</h3><p>{solo?"Pick a game to play on your own.":"Vote for a game. The room decides what to play next."}</p></div>{cooldown>0&&<small className="cooldown-label">Ready in {cooldown}s</small>}</div>
  <div className="game-shelf-grid">
   {games.map(game=>{const votes=room?.bored.preferences?.[game.id]??0,selected=room?.bored.preferred===game.id,art=tileArt[game.id];
    return <button key={game.id} className={"shelf-game "+game.tone+(selected?" is-chosen":"")} disabled={disabled} aria-pressed={selected} aria-label={(solo?"Play ":selected?"Withdraw vote for ":"Vote for ")+game.name} onClick={()=>onChoose(game.id)}>
     <span className="shelf-game-icon" aria-hidden>{art?<img alt="" src={image(objectSvg(art))}/>:game.icon}</span>
     <span className="shelf-game-text"><strong>{game.name}</strong><span>{game.description}</span><small>{game.duration}{votes>0?" · "+votes+" vote"+(votes===1?"":"s"):""}</small></span>
     <span className="shelf-action" aria-hidden>{selected?"✓":solo?"▶":"+"}</span>
    </button>;})}
  </div>
 </div>;
}
