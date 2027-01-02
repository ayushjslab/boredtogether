import { useEffect, useState } from "react";
import type { CafeView, Entries, Passport, SendCafe } from "../lib/cafe";
import type { Person } from "../lib/protocol";

export function Board({
  kind,
  entries,
  self,
  people,
  send,
  flash,
}: {
  kind: "book" | "notice";
  entries: Entries;
  self: string;
  people: Person[];
  send: SendCafe;
  flash: (text: string) => void;
}) {
  const [text, setText] = useState(""),
    [chess, setChess] = useState(false);
  const notice = kind === "notice";
  return (
    <>
      <p>
        {notice
          ? "Find company or a chess opponent. Notices expire after three hours."
          : "Leave a note for the next visitor. Entries stay for seven days."}{" "}
        Public · 180 characters
      </p>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          send({ type: "post", kind, text, chess }, () => {
            setText("");
            setChess(false);
          });
        }}
      >
        <textarea
          required
          aria-label={notice ? "Notice" : "Guestbook note"}
          minLength={3}
          maxLength={180}
          rows={2}
          placeholder={notice ? "Who's up for a game?" : "What will you remember about today?"}
          value={text}
          onChange={(e) => setText(e.target.value)}
        />
        {notice && (
          <label>
            <input type="checkbox" checked={chess} onChange={(e) => setChess(e.target.checked)} />
            Invite chess challenges
          </label>
        )}
        <div className="cafe-row">
          <small>{text.length} / 180</small>
          <button disabled={text.trim().length < 3} className="primary">
            {notice ? "Post notice" : "Sign guestbook"}
          </button>
        </div>
      </form>
      {entries.items.map((entry) => (
        <article key={entry.id} className="book-note">
          <div className="cafe-row">
            <strong>{entry.name}</strong>
            <small>
              {new Date(entry.created).toLocaleString([], {
                month: "short",
                day: "numeric",
                hour: "2-digit",
                minute: "2-digit",
              })}
            </small>
          </div>
          <p>{entry.text}</p>
          <div className="cafe-row">
            {entry.chess &&
              entry.guest !== self &&
              (people.some((p) => p.id === entry.guest) ? (
                <button
                  className="secondary"
                  onClick={() => send({ type: "challenge", target: entry.guest, share: false })}
                >
                  Challenge to chess
                </button>
              ) : (
                <small>Guest offline</small>
              ))}
            {entry.guest === self ? (
              <button
                onClick={() => {
                  if (window.confirm("Delete this entry?")) send({ type: "erase", id: entry.id });
                }}
              >
                Delete
              </button>
            ) : (
              <button
                onClick={() => {
                  if (window.confirm("Send this entry to moderators for review?"))
                    send({ type: "report", id: entry.id }, () => flash("Sent for review"));
                }}
              >
                Report
              </button>
            )}
          </div>
        </article>
      ))}
      {!entries.items.length && (
        <p className="empty-notes">{notice ? "No active notices." : "Be the first to sign this week."}</p>
      )}
      {entries.pages > 1 && (
        <div className="cafe-row">
          <button
            disabled={!entries.page}
            onClick={() => send({ type: "page", kind, page: entries.page - 1 })}
          >
            Newer
          </button>
          <small>
            {entries.page + 1} / {entries.pages}
          </small>
          <button
            disabled={entries.page + 1 >= entries.pages}
            onClick={() => send({ type: "page", kind, page: entries.page + 1 })}
          >
            Older
          </button>
        </div>
      )}
    </>
  );
}

export function Daily({
  poll,
  send,
  discuss,
}: {
  poll: CafeView["poll"];
  send: SendCafe;
  discuss: () => void;
}) {
  const total = poll.results?.reduce((a, b) => a + b, 0) ?? 0;
  return (
    <div className="daily">
      <p>One vote per guest. A new question at 00:00 UTC.</p>
      <h3>{poll.question}</h3>
      {poll.options.map((option, i) => {
        const percent = total ? Math.round((100 * poll.results![i]) / total) : 0;
        return (
          <button
            key={option}
            className="secondary wide"
            disabled={!!poll.results}
            onClick={() => send({ type: "vote", day: poll.day, choice: i ? 1 : 0 })}
          >
            <i style={{ width: percent + "%" }} />
            <span>
              {option}
              {poll.choice === i ? " ✓" : ""}
            </span>
            {!!total && <strong>{percent}%</strong>}
          </button>
        );
      })}
      {!!total && (
        <p>
          {total} {total === 1 ? "vote" : "votes"} today
        </p>
      )}
      <button className="primary" onClick={discuss}>
        Discuss in General
      </button>
    </div>
  );
}
function PairDevice() {
  const [code, setCode] = useState(""),
    [error, setError] = useState("");
  useEffect(() => {
    if (!code) return;
    const t = setTimeout(() => setCode(""), 120000);
    return () => clearTimeout(t);
  }, [code]);
  async function generate() {
    try {
      setError("");
      const response = await fetch("/api/session/device", {
        method: "POST",
        cache: "no-store",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "pair" }),
        signal: AbortSignal.timeout(8000),
      });
      if (!response.ok) throw Error();
      setCode((await response.json()).code);
    } catch {
      setError("Couldn't create a code. Please try again.");
    }
  }
  return (
    <details>
      <summary>Use this guest on another device</summary>
      <p>
        Clearing browser data can lose your guest. On a new browser, choose “Use a code from another device”
        when entering. This moves the active session. Encrypted chat keys stay on this device.
      </p>
      <p>Only use this code yourself. Anyone with it can sign in as you for the next two minutes.</p>
      {code ? (
        <input aria-label="One-time code" readOnly value={code} onFocus={(e) => e.target.select()} />
      ) : (
        <button className="secondary" onClick={generate}>
          Create one-time code
        </button>
      )}
      {error && <p role="alert">{error}</p>}
    </details>
  );
}
export function PassportCard({
  passport,
  friends,
  send,
  children,
}: {
  passport: Passport;
  friends?: number;
  send: SendCafe;
  children: React.ReactNode;
}) {
  return (
    <div className="passport">
      <p>Only you can see this. Visits count once per UTC day.</p>
      <dl>
        {[
          ["Days visited", passport.days],
          ["Games started", passport.games],
          ["Current friends", friends ?? "—"],
        ].map(([label, count]) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>{count}</dd>
          </div>
        ))}
      </dl>
      <label>
        Favourite window seat
        <select
          value={passport.favorite ?? ""}
          onChange={(e) =>
            send({ type: "favorite", seat: e.target.value === "" ? null : Number(e.target.value) })
          }
        >
          <option value="">No preference</option>
          {[0, 1, 2, 3, 4, 5].map((i) => (
            <option value={i} key={i}>
              Seat {i + 1}
            </option>
          ))}
        </select>
      </label>
      {children}
      <PairDevice />
      <button
        onClick={() => {
          if (
            window.confirm("Reset visits, games and your favourite seat? Friends and votes stay unchanged.")
          )
            send({ type: "reset" });
        }}
      >
        Reset passport history
      </button>
    </div>
  );
}
