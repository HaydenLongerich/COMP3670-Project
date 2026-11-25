import { useSyncExternalStore } from 'react';

// Small pop-up messages (bottom right) for notices from the server and refused requests.
export type ToastTone = 'info' | 'good' | 'bad';

interface Toast {
  id: number;
  text: string;
  tone: ToastTone;
}

let toasts: Toast[] = [];
let nextId = 1;
const listeners = new Set<() => void>();
const changed = () => listeners.forEach((listener) => listener());

export function toast(text: string, tone: ToastTone = 'info') {
  const item = { id: nextId++, text, tone };
  toasts = [...toasts, item].slice(-4);
  changed();
  setTimeout(() => {
    toasts = toasts.filter((t) => t.id !== item.id);
    changed();
  }, 5000);
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function Toasts() {
  const items = useSyncExternalStore(subscribe, () => toasts);
  return (
    <div className="toasts" aria-live="polite">
      {items.map((item) => (
        <div key={item.id} className={`toast ${item.tone}`}>
          {item.text}
        </div>
      ))}
    </div>
  );
}
