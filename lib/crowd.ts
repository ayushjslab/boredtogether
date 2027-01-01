// Shared level geometry. Only the server advances the character.
export const crowdLevels = [
 {name:"Moonlit courtyard",hurdle:2,key:4},
 {name:"The garden gate",hurdle:5,key:3},
 {name:"The rooftop passage",hurdle:3,key:5}
] as const;
export const crowdGoal=7;
export type CrowdState={level:number;position:number;key:boolean;escaped:boolean;feedback:string};
export function crowdMove(state:CrowdState,action:number):CrowdState {
 const level=crowdLevels[state.level]??crowdLevels[0];
 const s={...state};if(s.escaped)return s;
 if(action===0||action===1){
  const next=s.position+(action===0?-1:1);
  if(next===level.hurdle)s.feedback="A crate blocks the way. Jump over it!";
  else if(next<0||next>crowdGoal)s.feedback="Pip is at the edge of the courtyard.";
  else {s.position=next;s.feedback=action===0?"Pip stepped left.":"Pip stepped right.";}
 }else if(action===2){
  const direction=s.position<level.hurdle?1:-1;
  if(s.position+direction===level.hurdle){s.position+=2*direction;s.feedback="Nice jump! Pip cleared the crate.";}
  else s.feedback="Pip hopped in place. Save the jump for the crate!";
 }else if(action===3){
  if(s.position===level.key&&!s.key){s.key=true;s.feedback="Got the key! Head for the gate.";}
  else if(s.position===crowdGoal&&s.key){s.escaped=true;s.feedback="The gate opened!";}
  else if(s.position===crowdGoal)s.feedback="The gate is locked. Find the golden key.";
  else s.feedback="Nothing to interact with here.";
 }
 return s;
}
