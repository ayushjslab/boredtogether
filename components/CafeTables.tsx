import { useEffect, useRef, useState, type ReactNode } from "react";
import { X, Flag, LogOut, Send, LockKeyhole } from "lucide-react";
import type { CafeView, SendCafe, TableView } from "../lib/cafe";
import type { Person } from "../lib/protocol";
import { TranslatedText } from "./TranslatedText";
import { PixelAvatar } from "./Pixel";

export const titles = {
  tables: "Café tables",
  guest: "Guest profile",
  book: "Guestbook",
  notice: "Noticeboard",
  poll: "Daily question",
  passport: "My café passport",
  cat: "Mochi",
};
export type Panel =
  | { page: "book" | "notice" | "poll" | "passport" | "cat" }
  | { page: "tables"; table?: number }
  | { page: "guest"; id: string };
export function CafeDialog({
  title,
  close,
  notice,
  children,
}: {
  title: string;
  close: () => void;
  notice: string;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current!;
    dialog.showModal();
    return () => dialog.close();
  }, []);
  return (
    <dialog
      className="cafe-dialog"
      aria-label={title}
      ref={ref}
      onCancel={close}
      onClick={(event) => {
        if (event.target === ref.current) close();
      }}
    >
      <div>
        <header>
          <h2>{title}</h2>
          <button aria-label="Close" onClick={close}>
            <X size={20} />
          </button>
        </header>
        {notice && <p role="status">{notice}</p>}
        {children}
      </div>
    </dialog>
  );
}
function Host({ table, token, send }: { table: TableView; token: string; send: SendCafe }) {
  const [name, setName] = useState(table.name),
    [closed, setClosed] = useState(table.closed);
  return (
    <form
      className="host"
      onSubmit={(e) => {
        e.preventDefault();
        send({ type: "configure", token, name, closed });
      }}
    >
      <input
        aria-label="Conversation name"
        value={name}
        maxLength={32}
        placeholder="Conversation name (optional)"
        onChange={(e) => setName(e.target.value)}
      />
      <label>
        <input type="checkbox" checked={closed} onChange={(e) => setClosed(e.target.checked)} />
        Close to new guests
      </label>
      <button className="secondary" disabled={table.closed === closed && name === table.name}>
        Save
      </button>
    </form>
  );
}
export function TableList({
  cafe,
  focus,
  people,
  self,
  send,
  chat,
  joined,
  profile,
}: {
  cafe: CafeView;
  focus?: number;
  people: Person[];
  self: string;
  send: SendCafe;
  chat: () => void;
  joined: (table: number) => void;
  profile: (id: string) => void;
}) {
  return (
    <>
      <p>Four seats per table. Anyone who joins can read the recent table chat. The first guest hosts.</p>
      {[...cafe.tables]
        .sort((a, b) => Number(b.id === focus) - Number(a.id === focus))
        .map((t) => {
          const here = cafe.seat?.table === t.id,
            full = t.occupants.length === 4;
          return (
            <article key={t.id} className="table-listing" data-focused={focus === t.id}>
              <div className="cafe-row">
                <strong>
                  Table 0{t.id}
                  {t.name && " · " + t.name}
                </strong>
                <small>
                  {t.closed && <LockKeyhole size={13} />} {t.occupants.length}/4
                </small>
              </div>
              <div className="guests">
                {!t.occupants.length && <small>Empty</small>}
                {t.occupants.map((id) => {
                  const p = people.find((p) => p.id === id);
                  return p ? (
                    <button key={id} onClick={() => profile(id)}>
                      <PixelAvatar avatar={p.avatar} size={22} />
                      {id === self ? "You" : p.name}
                    </button>
                  ) : (
                    <small key={id}>Reconnecting…</small>
                  );
                })}
              </div>
              {here && cafe.seat ? (
                <>
                  <div className="cafe-row">
                    <button className="primary" onClick={chat}>
                      Table chat
                    </button>
                    <button
                      className="secondary"
                      onClick={() => send({ type: "stand", token: cafe.seat!.token })}
                    >
                      Leave table
                    </button>
                  </div>
                  {t.occupants[0] === self && (
                    <Host key={cafe.seat.token} table={t} token={cafe.seat.token} send={send} />
                  )}
                </>
              ) : (
                <button
                  className="secondary"
                  disabled={full || t.closed || t.unavailable}
                  onClick={() => send({ type: "sit", table: t.id }, () => joined(t.id))}
                >
                  {full
                    ? "Full"
                    : t.closed
                      ? "Closed"
                      : t.unavailable
                        ? "Unavailable"
                        : cafe.seat
                          ? "Switch to table " + t.id
                          : "Join table " + t.id}
                </button>
              )}
            </article>
          );
        })}
    </>
  );
}
export function TableChat({
  seat,
  table,
  send,
  self,
  translation,
  profile,
  manage,
  flash,
  connected,
}: {
  seat: NonNullable<CafeView["seat"]>;
  table: TableView;
  send: SendCafe;
  self: string;
  translation: boolean;
  profile: (id: string) => void;
  manage: () => void;
  flash: (text: string) => void;
  connected: boolean;
}) {
  const [text, setText] = useState("");
  const log = useRef<HTMLDivElement>(null),
    sticky = useRef(true);
  useEffect(() => {
    const el = log.current;
    if (el && sticky.current) el.scrollTop = el.scrollHeight;
  }, [seat.messages.at(-1)?.id]);
  return (
    <>
      <div className="cafe-row table-title">
        <button onClick={manage}>
          Table {table.id} · {table.occupants.length}/4 {table.closed ? "· Closed" : "· Open"} ▾
        </button>
        <button onClick={() => send({ type: "stand", token: seat.token })}>
          <LogOut size={16} /> Leave
        </button>
      </div>
      <div
        className="table-log"
        role="log"
        aria-label="Table messages"
        ref={log}
        onScroll={(e) => {
          const el = e.currentTarget;
          sticky.current = el.scrollHeight - el.clientHeight - el.scrollTop < 55;
        }}
      >
        <h3>{table.name || "At table " + table.id}</h3>
        <p>
          Only seated guests can read this chat, including new arrivals. Messages clear when everyone leaves.
        </p>
        {seat.messages.map((m) => (
          <article key={m.id}>
            <div className="cafe-row">
              <button onClick={() => profile(m.author.id)}>
                <PixelAvatar avatar={m.author.avatar} size={23} />
                {m.author.name}
              </button>
              <small>
                {new Date(m.created).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
              </small>
              {m.author.id !== self && (
                <button
                  aria-label={"Report message by " + m.author.name}
                  onClick={() => send({ type: "flag", id: m.id }, () => flash("Reported to moderators"))}
                >
                  <Flag size={15} />
                </button>
              )}
            </div>
            <TranslatedText text={m.text} privateText enabled={translation && m.author.id !== self} />
          </article>
        ))}
      </div>
      <form
        className="chat-form"
        onSubmit={(e) => {
          e.preventDefault();
          if (text.trim())
            send({ type: "say", token: seat.token, text }, () => {
              sticky.current = true;
              setText((v) => (v === text ? "" : v));
            });
        }}
      >
        <div className="compose">
          <input
            maxLength={500}
            aria-label="Table message"
            value={text}
            placeholder={"Message table " + table.id + "…"}
            onChange={(e) => setText(e.target.value)}
          />
          <button className="primary" aria-label="Send to table" disabled={!text.trim() || !connected}>
            <Send size={17} />
          </button>
        </div>
      </form>
    </>
  );
}
