# Activity extension guide

Activities are defined in `server/activities.ts`. Each definition has a title, description, minimum participant count, duration and options. The current definitions support two or more participants for group starts and explicit solo play for a single guest. No maximum is set beyond room capacity.

The engine owns start and end times, participant membership, votes, placements and results. It announces a start three seconds ahead, completes once, holds the result for twelve seconds and applies the configured cooldown. The server chooses the next activity in rotation when boredom votes reach the threshold. Votes expire after 60 seconds and are removed on disconnect.

To add an activity:

1. Extend `ActivityType` and the definitions map.
2. Initialize its state in `start` and validate allowed actions in `action`. Never trust client totals or timestamps.
3. Implement timed transitions and the result in `tick`. Ensure completion happens once and cleanup removes state.
4. Expose only safe public fields through `view`. Keep answers and hidden effects on the server until reveal.
5. Add the UI and tests for timing, duplicate actions, disconnects and results.

The mystery library and debate questions are authored locally. No paid AI calls are required. A scheduled event uses an existing activity type and is skipped if the room is too small or an activity is already active.
