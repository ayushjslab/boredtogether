import assert from "node:assert/strict";
import { test } from "node:test";
import { chooseUnused, companionReply, companionLimit, icebreakers, normalizeMessage, type CompanionState } from "../lib/companion";

test("Miso selects topical, unused replies and ignores repeated submissions",()=>{
 let state:CompanionState={used:new Set()};
 const first=companionReply("I love music",state,()=>0)!;
 assert.equal(first.topic,"music");assert.match(first.text,/song|music|jukebox/i);
 state={used:new Set([first.text]),topic:first.topic,lastInput:normalizeMessage("I love music")};
 assert.equal(companionReply("  I LOVE   MUSIC  ",state),undefined);
 const next=companionReply("indie",state,()=>0)!;
 assert.equal(next.topic,"music");assert.notEqual(next.text,first.text);
 const unknown=companionReply("Can you explain quantum mechanics?",state,()=>0)!;
 assert.equal(unknown.topic,"other");
 assert.match(companionReply("are you a bot",state,()=>0)!.text,/scripted|automated|software/i);
 assert.match(companionReply("what is your address?",state,()=>0)!.text,/personal details/);
 assert.equal(companionReply("bye",state)!.done,true);
 const joke=companionReply("tell me a joke",{used:new Set()},()=>0)!;
 const anotherJoke=companionReply("tell me a joke",{used:new Set([joke.text]),lastInput:"tell me a joke"},()=>0)!;
 assert.notEqual(anotherJoke.text,joke.text);
});

test("Miso never repeats ordinary replies, even when a topic runs out",()=>{
 let state:CompanionState={used:new Set()};const seen=new Set<string>();
 for(let i=0;i<companionLimit;i++){
  const response=companionReply(`I'm bored ${i}`,state,()=>0)!;
  if(response.done) break;
  assert.ok(!seen.has(response.text),`duplicate: ${response.text}`);seen.add(response.text);
  state={used:new Set(seen),topic:response.topic,lastInput:`i'm bored ${i}`};
 }
 assert.ok(seen.size>=25);
 assert.equal(companionReply("more please", {used:new Set(Array.from({length:companionLimit},(_,i)=>String(i)))})!.done,true);
});

test("icebreaker suggestions do not repeat or recycle automatically",()=>{
 const used=new Set<string>();for(let i=0;i<icebreakers.length;i++){
  const selected=chooseUnused(icebreakers,used,()=>0)!;assert.ok(!used.has(selected));used.add(selected);
 }
 assert.equal(chooseUnused(icebreakers,used,()=>0),undefined);
 assert.equal(chooseUnused([],used),undefined);
});

test("riddles retain context, give one clue, then resolve and don't repeat",()=>{
 const start=companionReply("give me a riddle",{used:new Set()},()=>0)!;
 assert.ok(start.riddle);const used=new Set([start.text]);
 const hint=companionReply("a spoon",{used,riddle:start.riddle},()=>0)!;
 assert.match(hint.text,/Hint/);assert.equal(hint.riddle?.hinted,true);
 used.add(hint.text);
 const correct=companionReply("a mug",{used,riddle:hint.riddle},()=>0)!;
 assert.match(correct.text,/that's it/);assert.equal(correct.riddle,undefined);
 const reveal=companionReply("skip",{used,riddle:hint.riddle},()=>0)!;
 assert.match(reveal.text,/answer is a cup/);
 const another=companionReply("another riddle",{used},()=>0)!;
 assert.notEqual(another.text,start.text);assert.ok(another.riddle);
});
