import { useSyncExternalStore } from 'react';
import { socket } from '../socket';

// Round-trip time, estimated the way TCP does it (Lect4 slides 33-34):
//   EstimatedRTT = (1 - α) · EstimatedRTT + α · SampleRTT      α = 0.125
//   DevRTT       = (1 - β) · DevRTT + β · |SampleRTT - EstimatedRTT|   β = 0.25
//   TimeoutInterval = EstimatedRTT + 4 · DevRTT
// One SampleRTT every 2 seconds, from the server's system:ping reply.
const ALPHA = 0.125;
const BETA = 0.25;
const PING_EVERY_MS = 2000;

export interface RttStats {
  /** Latest measurement, in ms. */
  sample: number | null;
  estimated: number | null;
  deviation: number | null;
  /** How long to wait for a reply before calling it slow. */
  timeout: number | null;
}

let stats: RttStats = { sample: null, estimated: null, deviation: null, timeout: null };
const listeners = new Set<() => void>();
let timer: ReturnType<typeof setInterval> | null = null;

function update(sample: number) {
  if (stats.estimated === null || stats.deviation === null) {
    // First sample: start with EstimatedRTT = sample and DevRTT = sample / 2 (RFC 6298).
    stats = { sample, estimated: sample, deviation: sample / 2, timeout: sample * 3 };
  } else {
    const estimated = (1 - ALPHA) * stats.estimated + ALPHA * sample;
    const deviation = (1 - BETA) * stats.deviation + BETA * Math.abs(sample - estimated);
    stats = { sample, estimated, deviation, timeout: estimated + 4 * deviation };
  }
  listeners.forEach((listener) => listener());
}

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

/** The current TimeoutInterval (at least 1 s), for spotting slow replies. */
export function slowReplyAfterMs(): number {
  return Math.max(1000, stats.timeout ?? 1000);
}
