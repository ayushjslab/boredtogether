import { tableX, type CafeView } from "../lib/cafe";
import type { Person } from "../lib/protocol";
import { PixelAvatar } from "./Pixel";
import { useEffect, useRef } from "react";
const stars = [
  [53, 22],
  [84, 43],
  [129, 17],
  [162, 54],
  [204, 28],
  [246, 16],
  [288, 41],
  [334, 22],
  [365, 52],
  [416, 15],
  [469, 38],
  [505, 18],
  [554, 46],
  [603, 24],
];
export function CafeScene({
  people,
  self,
  cafe,
  table,
  profile,
  mochi,
  onMove,
  environment = "night",
}: {
  people: Person[];
  mochi: () => void;
  cafe?: CafeView;
  table: (id: number) => void;
  profile: (id: string) => void;
  self: string;
  onMove: (x: number, y: number) => void;
  environment?: "day" | "night" | "sunset";
}) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (
        !ref.current?.getClientRects().length ||
        (e.target as HTMLElement)?.closest("input,textarea,select,button,dialog")
      )
        return;
      const p = people.find((v) => v.id === self);
      if (!p) return;
      const delta: Record<string, [number, number]> = {
        ArrowLeft: [-0.035, 0],
        ArrowRight: [0.035, 0],
        ArrowUp: [0, -0.035],
        ArrowDown: [0, 0.035],
        a: [-0.035, 0],
        d: [0.035, 0],
        w: [0, -0.035],
        s: [0, 0.035],
      };
      if (delta[e.key]) {
        e.preventDefault();
        const [dx, dy] = delta[e.key];
        onMove(Math.min(0.96, Math.max(0.04, p.x + dx)), Math.min(0.92, Math.max(0.48, p.y + dy)));
      }
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [people, self, onMove]);
  return (
    <div
      className="cafe-scene"
      data-light={environment}
      ref={ref}
      onClick={(e) => {
        if (!ref.current || (e.target as HTMLElement).closest("button")) return;
        const r = ref.current.getBoundingClientRect();
        const x = (e.clientX - r.left) / r.width,
          y = (e.clientY - r.top) / r.height;
        if (y >= 0.48) onMove(Math.min(0.96, Math.max(0.04, x)), Math.min(0.92, Math.max(0.48, y)));
      }}
    >
      <img
        className="cafe-art"
        src="/lounge.webp"
        draggable={false}
        alt="A pixel art café with six window seats overlooking the city"
      />
      {environment === "night" && (
        <div className="night-sky" aria-hidden>
          {stars.map(([x, y]) => (
            <i key={x} style={{ left: 10 + x / 8 + "%", top: 11 + y / 2.4 + "%" }} />
          ))}
        </div>
      )}
      {cafe && (
        <button className="mochi" onClick={mochi} aria-label="Meet Mochi" data-reacting={!!cafe.cat}>
          <svg viewBox="0 0 50 22" aria-hidden="true" shapeRendering="crispEdges">
            <g className="tail">
              <path fill="#8b3929" d="M33 18h10v-3h3V9h-4v3h-9z" />
              <path fill="#ffc174" d="M34 16h8v-2h2v-3h-2v2h-8z" />
            </g>
            <path className="eyes" fill="#652537" d="M6 14h2v2H6zm9 0h2v2h-2z" />
          </svg>
          <span>{cafe.cat?.text ?? "♡"}</span>
        </button>
      )}
      {cafe?.tables.map((t) => (
        <button
          key={t.id}
          className="wood-table"
          data-occupied={!!t.occupants.length}
          style={{ left: tableX(t.id) * 100 + "%" }}
          onClick={() => table(t.id)}
          aria-label={
            "Table " + t.id + ", " + t.occupants.length + " of 4 seats taken" + (t.closed ? ", closed" : "")
          }
        >
          <svg viewBox="0 0 52 30" shapeRendering="crispEdges" aria-hidden="true">
            <path fill="#522638" opacity=".48" d="M2 24h48v4H2z" />
            <path fill="#442336" d="M6 2h40v3h4v4h2v7h-4v2h-4v9h-6v-9H14v9H8v-9H4v-2H0V9h2V5h4z" />
            <path fill="#994543" d="M2 10h48v5h-6v1H8v-1H2zM9 18h3v7H9zM39 18h3v7h-3z" />
            <path fill="#df8250" d="M7 4h38v2h3v3h2v3H2V9h2V6h3z" />
            <path fill="#ffbc73" d="M7 4h38v1H7zM3 11h46v2H3zM5 7h9v1H5zM31 8h11v1H31z" />
          </svg>
          <span>
            {t.id}
            {t.closed ? " · ×" : t.occupants.length ? " · " + t.occupants.length + "/4" : ""}
          </span>
        </button>
      ))}
      {people.map((p) => (
        <button
          key={p.id}
          aria-label={"View " + p.name}
          onClick={() => profile(p.id)}
          className="scene-person"
          data-seated={cafe?.tables.some((t) => t.occupants.includes(p.id))}
          style={{ left: p.x * 100 + "%", top: p.y * 100 + "%" }}
        >
          <span className={"person-name" + (p.id === self ? " is-self" : "")}>
            {p.id === self ? "You · " : ""}
            {p.name}
          </span>
          <PixelAvatar avatar={p.avatar} size={42} />
          {p.mood && <span className="person-mood">{p.mood}</span>}
        </button>
      ))}
    </div>
  );
}
