import test from "node:test";
import assert from "node:assert/strict";
import { availableNickname,nicknameKey } from "../lib/nicknames";
import { nicknameSchema, sessionSchema } from "../lib/validation";
import { newGuest } from "../server/guest";

test("nickname accepts international names, refuses invalid and reserved names, and gives blank entry a random name",()=>{
 for(const name of ["Alex","O’Connor","अमित","Zoë","李明"," sleepy cat ", "Miso"])assert.ok(nicknameSchema.safeParse(name).success,name);
 for(const name of ["x", "<script>", "Admin", "Ａｄｍｉｎ", "x@x.com", "a".repeat(21)])assert.equal(nicknameSchema.safeParse(name).success,false,name);
 assert.equal(sessionSchema.safeParse({age:true,rules:true}).success,true);
 assert.equal(sessionSchema.safeParse({age:true,rules:true,name:""}).success,true);
 assert.equal(sessionSchema.safeParse({age:false,rules:true,name:"Alex"}).success,false);
 assert.match(newGuest(undefined,n=>n).name,/^[A-Za-z]+ \d{3}$/);
 assert.equal(newGuest("Alex",n=>n).name,"Alex");
});

test("simultaneous guest names have unique case-insensitive suffixes and never exceed the input limit",()=>{
 const taken:string[]=[];
 for(let i=0;i<40;i++)taken.push(availableNickname(i%2?"Alex":"alex",taken));
 assert.equal(new Set(taken.map(nicknameKey)).size,40);
 assert.equal(availableNickname("ALEX",["Alex","alex 2"]),"ALEX 3");
 assert.equal(availableNickname("alex",[]),"alex");
 assert.equal(availableNickname("Élise",["E\u0301LISE"]),"Élise 2");
 const long="a".repeat(20),suffix=availableNickname(long,[long]);
 assert.ok(suffix.length<=20);assert.ok(nicknameSchema.safeParse(suffix).success);
});
