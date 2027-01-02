import { useEffect, useRef, useState } from "react";
const sounds = ["Rain", "Café", "Fireplace"] as const;
type Sound = (typeof sounds)[number];

// A short, locally generated bed of filtered noise. No recordings or network requests.
function makeSound(ctx: AudioContext, mode: Sound) {
  const output = ctx.createGain();
  output.gain.value = 0;
  output.connect(ctx.destination);
  const filter = ctx.createBiquadFilter();
  filter.type = "lowpass";
  filter.frequency.value = mode === "Rain" ? 3200 : mode === "Café" ? 620 : 1100;
  filter.connect(output);
  const buffer = ctx.createBuffer(1, ctx.sampleRate * 6, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  let crackle = 0;
  for (let i = 0; i < data.length; i++) {
    if (mode === "Fireplace" && Math.random() < 0.00015) crackle = 0.9;
    crackle *= 0.997;
    const murmur =
      mode === "Café"
        ? 0.6 +
          0.18 * Math.sin((i * Math.PI * 2) / ctx.sampleRate) +
          0.12 * Math.sin((i * Math.PI) / ctx.sampleRate)
        : 1;
    data[i] = (Math.random() * 2 - 1) * (0.16 * murmur + crackle);
  }
  const source = ctx.createBufferSource();
  source.buffer = buffer;
  source.loop = true;
  source.connect(filter);
  source.start();
  return { output, source };
}
export function useAmbience() {
  const [mode, setMode] = useState<Sound>("Rain"),
    [volume, setVolume] = useState(30),
    [playing, setPlaying] = useState(false),
    [error, setError] = useState(false);
  const ctx = useRef<AudioContext | null>(null);
  const gain = useRef<GainNode | null>(null);
  useEffect(
    () => () => {
      void ctx.current?.close();
    },
    [],
  );
  useEffect(() => {
    const audio = ctx.current;
    if (!playing || !audio) return;
    const { source, output } = makeSound(audio, mode);
    gain.current = output;
    return () => {
      gain.current = null;
      source.stop();
      output.disconnect();
    };
  }, [playing, mode]);
  useEffect(() => {
    function adjust() {
      const node = gain.current;
      if (node) node.gain.setTargetAtTime(document.hidden ? 0 : volume / 100, node.context.currentTime, 0.05);
    }
    adjust();
    document.addEventListener("visibilitychange", adjust);
    return () => document.removeEventListener("visibilitychange", adjust);
  }, [playing, mode, volume]);
  async function toggle() {
    if (playing) {
      setPlaying(false);
      void ctx.current?.suspend();
      return;
    }
    try {
      ctx.current ??= new AudioContext();
      await ctx.current.resume();
      setPlaying(true);
      setError(false);
    } catch {
      setError(true);
    }
  }
  return (
    <section className="ambience">
      <label>
        Ambient sound
        <select value={mode} onChange={(e) => setMode(e.target.value as Sound)}>
          {sounds.map((s) => (
            <option key={s}>{s}</option>
          ))}
        </select>
      </label>
      <div className="cafe-row">
        <input
          aria-label="Sound volume"
          type="range"
          min="0"
          max="100"
          value={volume}
          onChange={(e) => setVolume(Number(e.target.value))}
        />
        <button className="secondary" onClick={toggle}>
          {playing ? "Mute" : "Play"}
        </button>
      </div>
      {error && <p role="alert">Audio is unavailable in this browser.</p>}
    </section>
  );
}
