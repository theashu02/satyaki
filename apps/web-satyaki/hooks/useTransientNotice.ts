"use client";

import { useCallback, useEffect, useRef, useState } from "react";

export function useTransientNotice(durationMs = 2600) {
  const [notice, setNotice] = useState<string | null>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const showNotice = useCallback(
    (message: string) => {
      if (timerRef.current) clearTimeout(timerRef.current);
      setNotice(message);
      timerRef.current = setTimeout(() => {
        setNotice(null);
        timerRef.current = null;
      }, durationMs);
    },
    [durationMs],
  );

  useEffect(() => {
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, []);

  return { notice, showNotice };
}
