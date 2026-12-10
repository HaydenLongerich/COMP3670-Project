import { useSyncExternalStore } from 'react';
import { socket } from '../socket';

const ALPHA = 0.125;
const BETA = 0.25;
const PING_EVERY_MS = 2000;

export interface RttStats {
  sample: number | null;
  estimated: number | null;
  deviation: number | null;
  timeout: number | null;
}

let stats: RttStats = { sample: null, estimated: null, deviation: null, timeout: null };
const listeners = new Set<() => void>();
let timer: ReturnType<typeof setInterval> | null = null;

function update(sample: number) {
  if (stats.estimated === null || stats.deviation === null) {
    stats = { sample, estimated: sample, deviation: sample / 2, timeout: sample * 3 };
  } else {
    const estimated = (1 - ALPHA) * stats.estimated + ALPHA * sample;
    const deviation = (1 - BETA) * stats.deviation + BETA * Math.abs(sample - estimated);
    stats = { sample, estimated, deviation, timeout: estimated + 4 * deviation };
  }
  listeners.forEach((listener) => listener());
}

//ping server
function ping() {
  if (!socket.connected) return;
  const sent = performance.now();
  socket.emit('system:ping', Date.now(), () => update(performance.now() - sent));
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  if (!timer) {
    ping();
    timer = setInterval(ping, PING_EVERY_MS);
  }
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0 && timer) {
      clearInterval(timer);
      timer = null;
    }
  };
}

export function useRtt(): RttStats {
  return useSyncExternalStore(subscribe, () => stats);
}

export function slowReplyAfterMs(): number {
  return Math.max(1000, stats.timeout ?? 1000);
}
