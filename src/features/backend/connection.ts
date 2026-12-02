import { useEffect, useState } from "react";

export function notConnected<Args extends unknown[], Result>(area: string) {
  return async (...args: Args): Promise<Result> => {
    void args;
    throw new Error(`${area} is unavailable until the backend is connected.`);
  };
}

export function messageFor(error: unknown) {
  return error instanceof Error ? error.message : "The request failed. Please try again.";
}

export function useBackendRead<T>(load: () => Promise<T>, enabled = true) {
  const [data, setData] = useState<T>();
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!enabled) return;
    let active = true;
    load().then(
      (result) => {
        if (active) { setData(result); setLoading(false); }
      },
      (failure: unknown) => {
        if (active) { setError(messageFor(failure)); setLoading(false); }
      },
    );
    return () => { active = false; };
  }, [load, attempt, enabled]);

  function reload() {
    setError("");
    setLoading(true);
    setAttempt((value) => value + 1);
  }

  return { data, error, loading, reload, setData };
}
