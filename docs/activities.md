# Activity extension guide

Activities are defined in `server/activities.ts`. Each definition has a title, description, minimum participant count, duration and options. The current definitions support two or more participants for group starts and explicit solo play for a single guest. No maximum is set beyond room capacity.

The engine owns start and end times, participant membership, votes, placements and results. It announces a start three seconds ahead, completes once, holds the result for twelve seconds and applies the configured cooldown. When boredom votes reach the threshold, the server starts the most-selected game from the game shelf (random tie-break); without preferences it chooses the next activity in rotation. A guest can change their preference or withdraw before a start. Votes expire after 60 seconds and are removed on disconnect.

To add an activity:

1. Extend `ActivityType` and the definitions map.
2. Initialize its state in `start` and validate allowed actions in `action`. Never trust client totals or timestamps.
3. Implement timed transitions and the result in `tick`. Ensure completion happens once and cleanup removes state.
4. Expose only safe public fields through `view`. Keep answers and hidden effects on the server until reveal.
5. Add the UI and tests for timing, duplicate actions, disconnects and results.

The mystery library and debate questions are authored locally. No paid AI calls are required. A scheduled event uses an existing activity type and is skipped if the room is too small or an activity is already active.

The game shelf provides eight experiences with solo support. Memory Garden, Firefly Hunt, and Café Brainbreak are implemented in `server/mini-games.ts`; their typed client projections hide card faces, targets, and answers. Mini-game actions include the active instance ID and round/attempt revision; unauthorized, out-of-bounds, stale, duplicate, and too-fast actions are rejected. Brainbreak has a shuffled 24-question library, five 15-second rounds and a brief answer reveal. A tied or absent vote earns no point.
