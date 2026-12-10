import type { ErrorStatus, PublicUser, TableAck, TableReply } from '@group22/shared';

export class RequestError extends Error {
  constructor(
    readonly status: ErrorStatus,
    message: string,
  ) {
    super(message);
  }
}

//socket replies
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
  const detail = result.ok ? '' : ` ${result.error}`;
  console.log(`[${event.split(':')[0]}] ${user.username} ${event} -> ${result.status}${detail}`);
  if (typeof ack === 'function') (ack as TableAck<T>)(result);
}
