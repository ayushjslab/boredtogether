/** A deliberately small, local conversation engine. No identity, network or room state. */
export const companionIntro = "Hey, I'm Miso, the café's automated companion. Want a random question, a terrible joke, or just a little distraction?";
export const companionLimit = 48;

const replies = {
 greeting: [
  "hey :) what's the vibe today: productive, sleepy, or completely random?",
  "hello! pick a direction for tonight's chat: food, games, music, or something strange?",
  "hi there. got a few minutes to kill or are we here for the whole evening?",
  "welcome to the quiet corner. what's one thing you actually enjoy talking about?",
 ],
 bored: [
  "okay, tiny challenge: invent the title of a movie about your day. what is it?",
  "choose one: a room full of tiny dragons or one really polite giant dragon?",
  "if you could teleport somewhere for exactly ten minutes, where would you go?",
  "name a completely useless skill you'd love to master.",
  "what's the smallest thing that makes a day feel less boring?",
  "let's make a silly café menu. what should the weirdest drink be called?",
  "imagine this room has a secret door. what would you put on the other side?",
  "two words only: describe your current vibe.",
 ],
 music: [
  "what's a song you'd put on the café jukebox right now?",
  "do you listen to an entire album or jump straight to your favorite track?",
  "if your day had a soundtrack genre, what would it be?",
  "what song would you show someone who has never heard your favorite kind of music?",
  "headphones and a walk, or music playing softly in the background?",
 ],
 games: [
  "what's a game you'd happily experience for the first time again?",
  "cozy building games or chaotic multiplayer games?",
  "design a game with exactly one rule. what is the rule?",
  "what's the funniest thing that could happen in a tiny pixel-art café game?",
  "would you rather explore a huge open world or solve a really clever puzzle?",
 ],
 films: [
  "what's a movie or show you wish more people knew about?",
  "if you could live in any fictional town for a week, which one?",
  "are you more into slow, atmospheric stories or plot twists every five minutes?",
  "pitch a movie in one sentence. the main character has to be a cup of coffee.",
  "what fictional character would be the best person to sit next to in this café?",
 ],
 food: [
  "important café business: what belongs on the perfect snack plate?",
  "what's your oddly specific comfort food?",
  "sweet, salty, spicy: which wins almost every time?",
  "invent a sandwich that sounds weird but might actually work.",
  "if you could have one perfect breakfast every day, what would it be?",
 ],
 sleep: [
  "a quiet evening can be nice. want a low-effort question: rain on a window or waves on a beach?",
  "let's keep it easy: what's your ideal lazy Sunday?",
  "what's a small thing that makes a room feel cozy?",
  "no pressure to keep chatting. would you rather watch the stars or sit near a fireplace?",
 ],
 work: [
  "a five-minute break sounds reasonable. what's one part of your work or study you actually like?",
  "if a tiny robot could take one boring task off your list, what would it be?",
  "would you rather have one very focused hour or a whole afternoon with no schedule?",
  "what's the best thing about finishing a project: the result or finally closing all the tabs?",
 ],
 tech: [
  "what's a tiny website or app you wish existed?",
  "if you could delete one annoying digital habit from the internet, what would it be?",
  "would you rather build something useful or something wonderfully pointless?",
  "what's the coolest little thing you've learned recently?",
  "imagine a computer with only three buttons. what do they do?",
 ],
 books: [
  "what kind of fictional place makes you want to stay in a book a little longer?",
  "if you could put one book on the café shelf, which would it be?",
  "what's a story idea you'd love to read but haven't found yet?",
  "choose a mystery setting: an empty train, a hidden library, or a floating town?",
 ],
 travel: [
  "mountains, city lights, or a sleepy beach town?",
  "imagine a one-day trip with no itinerary. what would you look for first?",
  "if this café had a window into anywhere in the world, what should the view be?",
  "would you rather take a scenic train ride or wander through a night market?",
 ],
 joke: [
  "why did the notebook visit the café? it had a few things to sort out on paper.",
  "the café's clock is always hungry. it keeps going back four seconds.",
  "a cloud walked into a café. the barista said, 'your usual, or are you feeling a little brewing?'",
  "what did the tiny pixel say to the other pixel? 'we make a pretty good point.'",
  "a broken pencil walked into a café. the conversation was pointless.",
  "what's a ghost's favorite seat? the one with a little boo-room.",
 ],
 question: [
  "what's something you'd happily do for an hour even if nobody could see the result?",
  "would you rather understand every animal or speak every human language?",
  "what would you choose as the official national pastime of a tiny imaginary island?",
  "which invention would confuse a person from 200 years ago the most?",
  "if you could add one hour to your day, what would you spend it on?",
  "what simple thing deserves more attention than it gets?",
  "what's a good opinion to disagree about without getting annoyed?",
 ],
 mood: [
  "sounds like you could use a gentler moment. would you prefer a silly question or a quiet little activity?",
  "no need to be entertaining here. you can just hang out. want a small distraction?",
  "we can keep this light. what's a tiny thing that has made you smile lately, if anything?",
 ],
 thanks: [
  "anytime! want another question or a little break?",
  "you're welcome. the good thing about boredom is there's no rush.",
  "glad to be a little distraction. we can switch topics whenever you like.",
 ],
 identity: [
  "I'm Miso, a scripted café companion, not a real guest. I can give you little prompts and jokes while you wait for people.",
  "I'm an automated character. I don't have a life outside the café, but I can offer a few playful conversation starters.",
  "I'm software, not a person. Check the public chat to meet real guests.",
 ],
 other: [
  "I might have missed what you meant. want to switch to a random question?",
  "I'm better at little distractions than figuring out every message. pick a topic: music, movies, food, games?",
  "let's try something different: describe the ideal café in three words.",
  "here's a tangent: what would your imaginary pet be named?",
  "I don't have a good answer to that one. how about a quick either-or: time travel or teleportation?",
  "new question: what tiny invention would make your life a little easier?",
  "not sure I caught that. we can try a joke or another topic instead.",
  "here's a change of pace: what would be the funniest name for a neighborhood bakery?",
  "let's keep it easy: a morning coffee or a late-night snack?",
  "want to pick a subject? books, games, music, travel, or something random all work.",
 ],
} as const;
type Topic = keyof typeof replies;

export const icebreakers = [
 "What's a tiny thing that made your day better?", "What game would you recommend to a complete beginner?",
 "What's the most underrated snack?", "Would you rather live by the sea or in the mountains?",
 "What's a useless skill you'd love to master?", "What's one thing you could talk about for hours?",
 "What's a movie you'd watch for the first time again?", "If the café had a pet, what should it be?",
 "What are you listening to lately?", "If you could teleport for ten minutes, where would you go?",
 "What small website do you wish existed?", "What's your ideal way to spend a free afternoon?",
 "What's a surprisingly good food combination?", "Name a fictional place you'd want to visit.",
 "What's the weirdest item you'd put in a museum?", "What's something you've learned recently?",
 "What's an activity you enjoy that costs nothing?", "What should we put on the café's imaginary menu?",
] as const;

export function chooseUnused(options: readonly string[], used: ReadonlySet<string>, random = Math.random): string | undefined {
 const available = options.filter(text => !used.has(text));
 return available[Math.min(available.length - 1, Math.max(0, Math.floor(random() * available.length)))];
}

export function normalizeMessage(text: string) { return text.trim().toLocaleLowerCase().replace(/\s+/g," "); }

const riddles = [
 {prompt:"Tiny café riddle: I have a handle and a mouth, but I never speak. I can hold tea, but not a conversation. What am I?",answer:"a cup",match:/\b(cup|mug|teacup)\b/i,hint:"Hint: you might find one on the café table."},
 {prompt:"Tiny café riddle: My hands go round and round but never wave. I have numbers, but I never count out loud. What am I?",answer:"a wall clock",match:/\b(clock|timepiece)\b/i,hint:"Hint: look above the café door when you want to know the time."},
 {prompt:"Tiny café riddle: take one step into me and a room becomes a thousand places. Close me and all those places disappear. What am I?",answer:"a book",match:/\b(book|novel)\b/i,hint:"Hint: the café's tiny library is full of them."},
 {prompt:"Tiny café riddle: I can fill a room without taking up any space on its shelves. Turn off a switch and I'm gone. What am I?",answer:"light",match:/\b(light|lighting)\b/i,hint:"Hint: a lamp helps me arrive."},
 {prompt:"Tiny café riddle: dig out more earth and I get larger. Fill me in and I disappear. What am I?",answer:"a hole",match:/\b(hole|pit)\b/i,hint:"Hint: try digging in the garden."},
 {prompt:"Tiny café riddle: I follow your feet in the sunshine, but leave you in a completely dark room. What am I?",answer:"a shadow",match:/\b(shadow)\b/i,hint:"Hint: look at the ground behind you."},
] as const;
export type RiddleState = { index:number; hinted:boolean };
export type CompanionState = { topic?: Topic; used: ReadonlySet<string>; lastInput?: string; riddle?:RiddleState };
export type CompanionReply = { text: string; topic?: Topic; done?: boolean; riddle?:RiddleState };
const sensitive = /\b(suicid\w*|kill myself|end my life|self[- ]?harm|hurt myself|want to die|overdose|being abused|sexual assault|threaten\w*)\b/i;
const privateInfo = /\b(phone number|send me your|where do you live|your address|your age|real name|password|credit card|bank account)\b/i;
const topics: [Topic, RegExp][] = [
 ["identity", /\b(bot|robot|ai|human|real person|who are you|what are you|your name|automated)\b/i],
 ["joke", /\b(joke|funny|puns?|make me laugh)\b/i],
 ["question", /\b(ask me|question|would you rather|icebreaker|random topic)\b/i],
 ["bored", /\b(bored|boring|nothing to do|distract|something to do)\b/i],
 ["music", /\b(music|songs?|albums?|playlist|spotify|genre|guitar|concert|headphones|jukebox)\b/i],
 ["games", /\b(games?|gaming|minecraft|chess|nintendo|playstation|xbox|steam|puzzles?)\b/i],
 ["films", /\b(movies?|films?|anime|netflix|series|tv|shows?)\b/i],
 ["food", /\b(food|coffee|tea|pizza|snacks?|café|breakfast|lunch|dinner|cake|cooking|sandwich)\b/i],
 ["sleep", /\b(sleep\w*|tired|night|insomnia|awake|exhausted)\b/i],
 ["work", /\b(work|working|studying|study|college|school|exams?|job|assignments?)\b/i],
 ["tech", /\b(code|coding|programming|developer|software|websites?|apps?|tech|computers?|internet)\b/i],
 ["books", /\b(books?|reading|novels?|stories|library|fiction)\b/i],
 ["travel", /\b(travel|vacation|holiday|mountains?|beach|trip|places|train|city)\b/i],
 ["mood", /\b(sad|lonely|upset|stressed|anxious|bad day|unhappy)\b/i],
 ["thanks", /\b(thanks|thank you|ty|cheers)\b/i],
 ["greeting", /^(hi+|hey+|hello|yo|sup|hii|good morning|good evening)[!. ]*$/i],
];

/** Replies only to explicit submissions. Replies are curated, not generated or personal claims. */
export function companionReply(raw: string, state: CompanionState, random = Math.random): CompanionReply | undefined {
 const input = normalizeMessage(raw);
 if (!input || (input === state.lastInput && !/\b(joke|riddle|question|another|more|again|next)\b/i.test(input))) return undefined;
 if (sensitive.test(input)) return {text:"I'm only a scripted companion, so I can't offer the support you deserve. If you're in immediate danger, contact local emergency services or reach someone you trust. You don't have to handle this on your own.",topic:undefined};
 if (privateInfo.test(input)) return {text:"I don't have personal details, and you don't need to share yours here. Let's stick to light conversation.",topic:undefined};
 if (/^(bye|goodbye|good night|stop|leave me alone|later)[!. ]*$/i.test(input)) return {text:"take care. you can head back to public chat whenever you like.",done:true};
 if (state.used.size >= companionLimit) return {text:"We've used up this little chat's prompts. Try the public chat, daily world or an activity for a change of pace.",done:true};
 const matched = topics.find(([,pattern])=>pattern.test(input))?.[0];
 if (/\b(riddle|brain teaser)\b/i.test(input)) {
  const prompt=chooseUnused(riddles.map(r=>r.prompt),state.used,random);
  const index=riddles.findIndex(r=>r.prompt===prompt);
  if(index>=0) return {text:riddles[index].prompt,riddle:{index,hinted:false}};
  const exhausted="You've tried all my riddles for this visit. Want a joke or a different topic?";
  return !state.used.has(exhausted)?{text:exhausted,topic:"other"}:{text:"No more riddles left in this visit. You can return to the café for an activity.",done:true};
 }
 const current=state.riddle && riddles[state.riddle.index];
 if(current && state.riddle && (current.match.test(input) || !matched)){
  if(current.match.test(input)) return {text:`nice, that's it: ${current.answer}! Want another riddle?`};
  if(state.riddle.hinted || /\b(give up|tell me|answer|skip)\b/i.test(input)) return {text:`The answer is ${current.answer}. Want to try a different riddle?`};
  return {text:current.hint,riddle:{index:state.riddle.index,hinted:true}};
 }
 // Short replies can continue the prior topic; unfamiliar long questions get an honest fallback.
 const topic = matched ?? (input.length <= 70 && !input.includes("?") && state.topic && !["identity","joke","greeting","thanks","other"].includes(state.topic) ? state.topic : "other");
 const selected = chooseUnused(replies[topic], state.used, random);
 if (selected) return {text:selected,topic};
 const fallback = chooseUnused([...replies.question,...replies.bored,...replies.other],state.used,random);
 return fallback ? {text:fallback,topic:"question"} : {text:"That's all the prompts I have for now. Head back to the café whenever you're ready.",done:true};
}
