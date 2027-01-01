"use client";
import { useEffect, useState } from "react";
import { z } from "zod";

const count = z.number().int().nonnegative();
const schemas = {
  status: z.object({ online: count, capacity: count.optional(), full: z.boolean().optional(), canJoin: z.boolean().optional() }),
  gallery: z.object({ days: z.array(z.string().regex(/^\d{4}-\d{2}-\d{2}$/)) }),
  stats: z.object({
    visitors: count, contributions: count, activities: count, seconds: count,
    countries: z.array(z.object({ code: z.string().regex(/^[A-Z]{2}$/), visitors: count }))
  })
};

type Endpoint = keyof typeof schemas;
type Data<K extends Endpoint> = z.infer<(typeof schemas)[K]>;

export function usePublicData<K extends Endpoint>(endpoint: K, refreshMs?: number) {
  const [data, setData] = useState<Data<K> | null>(null);
  const [error, setError] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout>;
    async function load() {
      const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(8000)]);
      try {
        const response = await fetch("/api/" + endpoint, { cache: "no-store", signal });
        if (!response.ok) throw new Error("Request failed");
        const result = schemas[endpoint].parse(await response.json());
        if (!controller.signal.aborted) {
          setData(result as Data<K>);
          setError(false);
        }
      } catch {
        if (controller.signal.aborted) return;
        setError(true);
        setData(null);
      }
      if (!controller.signal.aborted && refreshMs) timer = setTimeout(load, refreshMs);
    }
    void load();
    return () => {
      controller.abort();
      clearTimeout(timer);
    };
  }, [endpoint, refreshMs, attempt]);

  function retry() {
    setError(false);
    setAttempt(n => n + 1);
  }
  return { data, error, retry };
}
