import test from "node:test";
import assert from "node:assert/strict";
import { findMentionedGuests } from "../lib/mentions";

const people=[
 {id:"a",name:"Alex"},{id:"b",name:"Alex 2"},{id:"c",name:"NightTraveller"},
 {id:"d",name:"Ana-María"},{id:"e",name:"小雪"},{id:"f",name:"alex"}
];
test("mentions match complete online names, spaces and unicode without matching emails or partial names",()=>{
 assert.deepEqual(findMentionedGuests("hey @NightTraveller, @Alex 2 and @小雪!",people),["c","b","e"]);
 assert.deepEqual(findMentionedGuests("email hello@NightTraveller or @NightTraveller99",people),[]);
 assert.deepEqual(findMentionedGuests("Hey @ANA-MARÍA!",people),["d"]);
 assert.deepEqual(findMentionedGuests("@Alex hello",people),[]);
 assert.deepEqual(findMentionedGuests("@Alex hello",people,["f"]),["f"]);
 assert.deepEqual(findMentionedGuests("@Alex 2 hello",people,["a"]),["b"]);
 assert.deepEqual(findMentionedGuests("@NightTraveller @NightTraveller",people),["c"]);
});
