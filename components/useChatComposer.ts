import { useEffect, useRef, useState, type RefObject } from "react";
import type { RoomConnection } from "../lib/room-client";

export function useChatComposer(
  socket: RefObject<RoomConnection | null>,
  flash: (message: string) => void
) {
  const [draft, setDraft] = useState("");
  const [reply, setReply] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const pending = useRef(false);
  const revision = useRef(0);
  const lastTyping = useRef(0);
  const typingTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  useEffect(() => () => clearTimeout(typingTimer.current), []);

  function typing(value: string) {
    revision.current++;
    setDraft(value.slice(0, 500));
    clearTimeout(typingTimer.current);
    const connection = socket.current;
    if (!connection?.connected) return;
    if (!value) {
      lastTyping.current = 0;
      connection.volatile.emit("chat:typing", false);
      return;
    }
    if (Date.now() - lastTyping.current >= 2000) {
      lastTyping.current = Date.now();
      connection.volatile.emit("chat:typing", true);
    }
    typingTimer.current = setTimeout(() => {
      lastTyping.current = 0;
      connection.volatile.emit("chat:typing", false);
    }, 2500);
  }

  function send() {
    const text = draft.trim();
    const connection = socket.current;
    if (!text || pending.current || !connection?.connected) return;
    const sentRevision = revision.current;
    pending.current = true;
    setSending(true);
    connection.emit("chat:send", { text, replyTo: reply ?? undefined }, result => {
      if (socket.current !== connection) return;
      pending.current = false;
      setSending(false);
      if (!result.ok) {
        flash(result.error || "Could not send your message");
        return;
      }
      // The guest may already be writing the next message when this reply arrives.
      if (revision.current === sentRevision) {
        clearTimeout(typingTimer.current);
        lastTyping.current = 0;
        setDraft("");
        connection.volatile.emit("chat:typing", false);
      }
      setReply(current => current === reply ? null : current);
    });
  }

  return { draft, reply, setReply, sending, send, typing };
}
