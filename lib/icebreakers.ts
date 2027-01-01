/** Curated conversation-starter drafts, selected only on request. */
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
