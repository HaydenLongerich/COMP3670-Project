// Every request a browser sends over the socket gets exactly one reply: 200 with the data, or
// an HTTP-style error status with a message to show the player (Lect2 slide 23). Shared by the
// table handlers and the friends handlers.
import type { ErrorStatus, PublicUser, TableAck, TableReply } from '@group22/shared';

/** A request was refused. `status` follows HTTP; the message is shown to the player. */
export class RequestError extends Error {
  constructor(
    readonly status: ErrorStatus,
    message: string,
  ) {
    super(message);
  }
}

/**
 * Run one request and send the reply. Anything other than a RequestError is a bug on our
 * side, so the player gets a plain 500 and the details only go to the server log.
 */
export function reply<T>(user: PublicUser, event: string, ack: unknown, work: () => T): void {
  let result: TableReply<T>;
  try {
    result = { ok: true, status: 200, data: work() };
  } catch (err) {
    if (err instanceof RequestError) {
      result = { ok: false, status: err.status, error: err.message };
    } else {
      console.error(`[${event}] failed:`, err);
      result = { ok: false, status: 500, error: 'Something went wrong on the server.' };
    }
  }
  // A one-line log per request, like a web server's access log.
  const detail = result.ok ? '' : ` ${result.error}`;
  console.log(`[${event.split(':')[0]}] ${user.username} ${event} -> ${result.status}${detail}`);
  // A client that sends no reply callback just doesn't get one (the junk-input tests do this).
  if (typeof ack === 'function') (ack as TableAck<T>)(result);
}
