# Inside the café

## Tables

Tap one of the four wooden tables or open **Tables**. Each has four places. The first person hosts, can set a public conversation name, and can close or reopen the table. When the host leaves, the next person takes over. Switching tables checks the destination first. Window seats are separate and never reserved by a preference.

When seated, switch between your table, General, the separately gated 18+ channel and Friends. Opening a public chat keeps your seat. Leave the table before walking away or choosing a window seat. The guest list and table names are public. Keep names and board entries suitable for General.

The room server issues each seated guest a unique membership token. It verifies that token against the current connection and table before accepting messages or configuration changes. A guest can read the current history only while seated. New arrivals can read it too. Close the table before sharing a conversation with a fixed group. This is server-readable group chat. For encrypted one-to-one chat, use Friends.

Table history retains the most recent 40 messages for at most one hour. The last explicit departure clears the conversation, title and closed flag immediately. A disconnected seat has 30 seconds to reconnect before automatic departure. A room restart clears live tables. A reported message is separately retained for moderation.

## Friends and returning guests

Open a guest's profile from the scene, roster, chat or online friends list to wave, add them, join an available table, challenge them or block them. Friendship requires acceptance. A returning friend's notification opens the same profile. Blocking ends the friendship, prevents invitations and shared seating, and removes watch access.

A signed cookie remembers your guest. A device-bound signing key can recover a lost cookie in the original browser. Before changing devices, open **Passport**, then **Use this guest on another device**. Create a one-time code and enter it on the new browser's welcome form within two minutes. Keep the code secret. Creating another code replaces the last one. Joining from a second browser pauses the previous live connection. The old browser's cookie remains valid.

Only your guest identity transfers. Encrypted chat keys remain on the original device. If every signed-in browser and the original device key are lost, there is no account recovery by name. In-app browser storage may be temporary.

## Chess

The café shares one board. Choose **Play chess** to take White. The second guest plays Black. A waiting seat expires after three minutes. Direct invitations and rematch requests last a minute. They do not reserve the board. Both players must independently enable spectators for a match to be listed. An observer must also choose **Watch game** before the server sends a board. Spectators cannot move pieces. There is no spectator chat feed into the game.

The original shared ten-minute clock continues through disconnects. Moves pause for up to 60 seconds while a player reconnects. The server validates moves with chess.js, resolves checkmate, automatic draws, resignation and disconnects, and marks timeouts unfinished. A result remains for up to 30 seconds or until the next game. Live boards and invitations reset on server restart. The rules library supplies no computer opponent.

## Notes, questions and atmosphere

- The guestbook lasts seven days. Notices last three hours and can invite a chess challenge. Both share the latest 100 approved entries, paged four at a time per category. Entries contain 3–180 characters on one line. Each guest has four posting attempts per hour across both boards, with a minute between posts of the same kind. Reports hide an entry pending moderator review at /admin. Guests can delete their own published entries.
- A curated question rotates at midnight UTC. Each guest can vote once per day. The server withholds totals until that guest votes. Resetting a passport does not grant another vote. The General button opens the conversation without posting anything.
- Tap the heart above Mochi for a shared reaction. Guests can interact once per six seconds. The shared reaction lasts 3.5 seconds. Reduced-motion preferences disable the decorative motion.
- Sunrise starts at 06:00 UTC, sunset at 15:00 and night at 20:00. Optional one-hour highlights open the daily question at midnight, chess on Friday at 18:00 and the guestbook on Sunday at 12:00 UTC. All use the same room. There are no tournament brackets or automated players.
- Passport shows days visited and games started since the feature was enabled, the current accepted friend count, a suggested window seat, and local sound controls. Visits count once per UTC day. Resetting clears the counters and seat preference. It preserves friendships, votes, service analytics and moderation records. Ambient audio is synthesized on the device and starts muted.

## Maintenance

The old group game engine, world contributions and legacy note submission remain disabled. Existing historical data is preserved. See [deployment](deployment.md), [Cloudflare](cloudflare.md) and [security](security.md).
