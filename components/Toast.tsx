'use client';

import { createContext, useCallback, useContext, useRef, useState, type ReactNode } from 'react';

const ToastContext = createContext<(message: string) => void>(() => {});
export const useToast = () => useContext(ToastContext);

export function ToastProvider({ children }: { children: ReactNode }) {
  const [message, setMessage] = useState<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  const show = useCallback((m: string) => {
    setMessage(m);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setMessage(null), 3200);
  }, []);

  return (
    <ToastContext.Provider value={show}>
      {children}
      {message && (
        <div
          role="status"
          className="no-print fixed left-1/2 top-4 z-50 w-[calc(100%-2rem)] max-w-[528px] -translate-x-1/2 rounded-2xl bg-tinta px-4 py-3 text-[14px] font-semibold text-white"
        >
          {message}
        </div>
      )}
    </ToastContext.Provider>
  );
}
