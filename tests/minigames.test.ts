import test from "node:test";
import assert from "node:assert/strict";
import {ActivityEngine} from "../server/activities";
import {createMiniGame,miniAction,miniView,miniTick,miniLeave,miniResult,GAME_ROUND_MS} from "../server/mini-games";
test("game preferences share one vote per guest, expire, withdraw and start exactly one chosen game",()=>{
 const e=new ActivityEngine(100,100),people=new Set(["a","b","c","d","e","f"]);
 assert.equal(e.choose("a","memory-garden",people,3,0),true);
 assert.equal(e.choose("a","signal-hunt",people,3,1),true);
 assert.equal(e.voteCount(),1);assert.deepEqual(e.preferenceCounts(),{"signal-hunt":1});
 assert.equal(e.choose("a","signal-hunt",people,3,2),true);assert.equal(e.voteCount(),0);
 e.choose("a","memory-garden",people,3,3);e.prune(people,104);assert.deepEqual(e.preferenceCounts(),{});
 e.choose("a","memory-garden",people,3,105);e.leave("a");assert.equal(e.voteCount(),0);
 e.choose("a","cafe-quiz",people,3,106);e.choose("b","cafe-quiz",people,3,107);e.choose("c","signal-hunt",people,3,108);
 assert.equal(e.current?.type,"cafe-quiz");assert.deepEqual(e.preferenceCounts(),{});assert.equal(e.voteCount(),0);
 assert.equal(e.choose("d","memory-garden",people,3,109),false);
});
test("memory game hides the board, blocks invalid and stale actions, matches pairs and finishes once",()=>{
 const e=new ActivityEngine(100);e.start("memory-garden",0);const r=e.current!,g=r.mini!;
 assert.equal(g.type,"memory-garden");if(g.type!=="memory-garden")return;
 const initial=miniView(g,"a");assert.equal(initial.type,"memory-garden");if(initial.type!=="memory-garden")return;
 assert.ok(initial.cards.every(c=>c===null));assert.equal(new Set(g.cards).size,6);
 const a={activityId:r.id,option:0,round:0};
 assert.equal(e.action("a",a,r.starts),false);e.join("a");e.join("b");
 assert.equal(e.action("a",{...a,activityId:"stale"},r.starts),false);
 assert.equal(e.action("a",{...a,option:12},r.starts),false);
 assert.ok(e.action("a",a,r.starts));assert.equal(e.action("a",a,r.starts+400),false);
 const match=g.cards.findIndex((v,i)=>v===g.cards[0]&&i!==0);
 assert.equal(e.action("b",{...a,option:match},r.starts+100),false);
 assert.ok(e.action("b",{...a,option:match},r.starts+400));
 assert.equal(g.matched.size,2);assert.equal(g.attempts,1);
 assert.equal(e.action("a",a,r.starts+800),false);
 let now=r.starts+1000;
 for(let i=0;i<g.cards.length;i++){if(g.matched.has(i))continue;
  const mate=g.cards.findIndex((v,j)=>v===g.cards[i]&&j!==i);
  assert.ok(e.action("a",{activityId:r.id,option:i,round:g.attempts},now+=400));
  assert.ok(e.action("b",{activityId:r.id,option:mate,round:g.attempts},now+=400));}
 assert.match(e.tick(now)!.result,/All 6 pairs/);assert.equal(e.tick(now+1),null);
});
test("memory mismatch locks cards temporarily before concealing them again",()=>{
 const g=createMiniGame("memory-garden",0);if(g.type!=="memory-garden")throw new Error();
 const mismatch=g.cards.findIndex(c=>c!==g.cards[0]);
 assert.ok(miniAction(g,"a",0,0,0));assert.ok(miniAction(g,"b",mismatch,0,400));
 assert.equal(g.open.length,2);assert.equal(miniAction(g,"a",1,1,900),false);
 miniTick(g,1600);assert.equal(g.open.length,0);assert.equal(g.matched.size,0);
});
test("firefly targets stay private, duplicate and stale searches fail, and correct guesses advance the round",()=>{
 const g=createMiniGame("signal-hunt",0);if(g.type!=="signal-hunt")throw new Error();
 assert.equal(Object.hasOwn(miniView(g,"a"),"target"),false);
 const n=(g.target+1)%25;assert.ok(miniAction(g,"a",n,0,0));
 assert.equal(miniAction(g,"b",n,0,800),false);assert.equal(g.tries,1);
 assert.ok(miniAction(g,"b",g.target,0,800));assert.equal(g.found,1);assert.equal(g.round,1);assert.equal(g.guesses.size,0);
 assert.equal(miniAction(g,"a",g.target,0,1600),false);
 assert.ok(miniAction(g,"a",g.target,1,1600));assert.ok(miniAction(g,"b",g.target,2,2400));
 assert.equal(miniTick(g,2400),true);assert.match(miniResult(g),/All 3 fireflies/);
});
test("quiz conceals answers, replaces votes, handles ties and disconnects, and completes all five rounds",()=>{
 const g=createMiniGame("cafe-quiz",0);if(g.type!=="cafe-quiz")throw new Error();
 const q=g.questions[0],wrong=(q.correct+1)%4,v=miniView(g,"a");
 assert.equal(v.type,"cafe-quiz");if(v.type!=="cafe-quiz")return;
 assert.equal(v.correct,undefined);assert.equal(v.explanation,undefined);
 assert.ok(miniAction(g,"a",wrong,0,100));assert.ok(miniAction(g,"a",q.correct,0,200));
 assert.equal(g.votes.size,1);assert.ok(miniAction(g,"b",wrong,0,300));assert.ok(miniAction(g,"c",q.correct,0,400));miniLeave(g,"c");
 miniTick(g,11000);assert.equal(g.score,0);assert.equal(g.winning,undefined);assert.equal(miniAction(g,"a",q.correct,0,11001),false);
 miniTick(g,GAME_ROUND_MS);assert.equal(g.index,1);
 assert.equal(miniAction(g,"a",0,0,GAME_ROUND_MS),false);
 for(let i=1;i<5;i++){assert.ok(miniAction(g,"a",g.questions[i].correct,i,i*GAME_ROUND_MS+1));miniTick(g,(i+1)*GAME_ROUND_MS);}
 assert.equal(g.score,4);assert.equal(g.total,6);assert.equal(miniTick(g,5*GAME_ROUND_MS),true);
});
