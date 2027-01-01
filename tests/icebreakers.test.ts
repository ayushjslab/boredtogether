import assert from "node:assert/strict";
import { test } from "node:test";
import { chooseUnused, icebreakers } from "../lib/icebreakers";

test("icebreaker suggestions do not repeat or recycle automatically",()=>{
 const used=new Set<string>();for(let i=0;i<icebreakers.length;i++){
  const selected=chooseUnused(icebreakers,used,()=>0)!;assert.ok(!used.has(selected));used.add(selected);
 }
 assert.equal(chooseUnused(icebreakers,used,()=>0),undefined);
 assert.equal(chooseUnused([],used),undefined);
});
