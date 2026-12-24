import { useEffect, useState } from "react";

export type Loaded<T> =
  | { state: "loading" }
  | { state: "error"; message: string }
  | { state: "ready"; data: T };

/** Runs `load` when `deps` change and reports loading, error or the data. */
export function useLoad<T>(load: () => Promise<T>, deps: unknown[]): Loaded<T> {
  const [result, setResult] = useState<Loaded<T>>({ state: "loading" });

  useEffect(() => {
    let current = true;
    setResult({ state: "loading" });
    load().then(
      (data) => {
        if (current) setResult({ state: "ready", data });
      },
      (error: unknown) => {
        if (current) setResult({ state: "error", message: error instanceof Error ? error.message : String(error) });
      },
    );
    return () => {
      current = false;
    };
  }, deps);

  return result;
}
