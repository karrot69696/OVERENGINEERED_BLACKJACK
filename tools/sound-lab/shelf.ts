/** Keeps your audio in this browser, so that closing the page loses nothing. */
import type { Clip } from './audio.ts';

const open = new Promise<IDBDatabase>((done, fail) => {
  const request = indexedDB.open('lastdeal-sound-lab', 1);
  request.onupgradeneeded = () => request.result.createObjectStore('clips');
  request.onsuccess = () => done(request.result);
  request.onerror = () => fail(request.error);
});
open.catch(() => {}); // whoever uses it hears about it

const finished = <T>(request: IDBRequest<T>): Promise<T> =>
  new Promise((done, fail) => {
    request.onsuccess = () => done(request.result);
    request.onerror = () => fail(request.error);
  });
const store = async (mode: IDBTransactionMode): Promise<IDBObjectStore> => (await open).transaction('clips', mode).objectStore('clips');

export async function saved(): Promise<Record<string, Clip>> {
  const clips = await store('readonly');
  const [ids, all] = await Promise.all([finished(clips.getAllKeys()), finished(clips.getAll() as IDBRequest<Clip[]>)]);
  return Object.fromEntries(ids.map((id, i) => [String(id), all[i]!]));
}
export const save = async (id: string, clip: Clip): Promise<unknown> => finished((await store('readwrite')).put(clip, id));
export const forget = async (id: string): Promise<unknown> => finished((await store('readwrite')).delete(id));
