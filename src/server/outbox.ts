/**
 * Finished matches, and what people thought of them, on their way to the database. Each stays in the room's own
 * storage until it has arrived, so a database hiccup never loses a result.
 */
import type { FeedbackReport, MatchReport } from './room-core.ts';

export type Report = MatchReport | FeedbackReport;

const PREFIX = 'report:';
/** The wait before the second try. It doubles every time, so all of them together outlast a daily limit. */
export const FIRST_RETRY = 30_000;
export const MAX_TRIES = 13;

interface Parcel {
  report: Report;
  tries: number;
  retryAt: number;
}

/** The part of a Durable Object's key-value storage used here. */
export interface KeyValue {
  put(key: string, value: Parcel): void;
  delete(key: string): unknown;
  list(options: { prefix: string }): Iterable<[string, Parcel]>;
}

export class Outbox {
  readonly #storage: KeyValue;
  readonly #deliver: (report: Report) => Promise<void>;
  readonly #waiting: Map<string, Parcel>;

  constructor(storage: KeyValue, deliver: (report: Report) => Promise<void>) {
    this.#storage = storage;
    this.#deliver = deliver;
    this.#waiting = new Map(storage.list({ prefix: PREFIX }));
  }

  add(report: Report): void {
    this.#put(PREFIX + report.id, { report, tries: 0, retryAt: 0 });
  }

  /** When something should be sent next, or null when everything has arrived. */
  get nextTry(): number | null {
    return this.#waiting.size === 0 ? null : Math.min(...[...this.#waiting.values()].map((p) => p.retryAt));
  }

  async send(now: number): Promise<void> {
    for (const [key, parcel] of [...this.#waiting]) {
      if (parcel.retryAt > now) continue;
      const tries = parcel.tries + 1;
      // The next try is booked before this one starts, so being cut off halfway is the same as failing.
      this.#put(key, { ...parcel, tries, retryAt: now + FIRST_RETRY * 2 ** parcel.tries });
      try {
        await this.#deliver(parcel.report);
      } catch (error) {
        console.error(`${parcel.report.id} was not saved, try ${tries} of ${MAX_TRIES}`, error);
        if (tries < MAX_TRIES) continue;
      }
      this.#waiting.delete(key);
      this.#storage.delete(key);
    }
  }

  #put(key: string, parcel: Parcel): void {
    this.#waiting.set(key, parcel);
    this.#storage.put(key, parcel);
  }
}
