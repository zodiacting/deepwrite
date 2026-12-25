import { shallowReactive } from "vue";
import type { LongFileId } from "@maomaoxiezuo/contracts";
import type { LongEditorRecoveryRecord as Copy } from "./useLongEditorRecovery";

/** A divergent copy must not occupy the live autosave slot when the author
 * continues on the current version. Keep it until saved or explicitly removed. */
export function longRecoveryAlternatives(
  storageFor: () => Storage | null,
  parse: (raw: string, book: string, file: LongFileId) => Copy | null,
  warn: (key: string) => void,
  removeObserved: (slot: string) => void
) {
  const copies = shallowReactive(new Map<string, Copy[]>());
  const protectedSlots = new Set<string>();

  function read(
    storage: Storage,
    slot: string,
    book: string,
    file: LongFileId
  ) {
    const raw = storage.getItem(`${slot}:alternatives`);
    if (!raw) return [];
    const records: unknown = JSON.parse(raw);
    if (!Array.isArray(records)) throw new Error("Invalid recovery copies");
    return records.flatMap(
      (entry) => parse(JSON.stringify(entry), book, file) ?? []
    );
  }

  function save(storage: Storage, slot: string, next: Copy[]) {
    const key = `${slot}:alternatives`;
    if (next.length) storage.setItem(key, JSON.stringify(next));
    else storage.removeItem(key);
    copies.set(slot, next);
  }

  function reconcile(
    slot: string,
    book: string,
    file: LongFileId,
    disk: string,
    live: Copy | null
  ) {
    const storage = storageFor();
    const conflict =
      live && live.content !== disk && live.savedContent !== disk ? live : null;
    let next = copies.get(slot) ?? [];
    try {
      if (!storage) return;
      const stored = read(storage, slot, book, file);
      next = stored.filter((copy) => copy.content !== disk);
      if (conflict && !next.some((copy) => copy.content === conflict.content))
        next.unshift(conflict);
      if (
        next.length !== stored.length ||
        next.some((copy, i) => copy !== stored[i])
      )
        save(storage, slot, next);
      else if (next.length) copies.set(slot, next);
      else copies.delete(slot);
      // Never remove the original until the divergent edit has durable storage.
      protectedSlots.delete(slot);
      if (conflict) removeObserved(slot);
    } catch {
      if (conflict) {
        protectedSlots.add(slot);
        if (!next.some((copy) => copy.content === conflict.content))
          next = [conflict, ...next];
      }
      copies.set(slot, next);
      warn(slot);
    }
  }

  function discard(slot: string, copy: Copy) {
    try {
      const storage = storageFor();
      if (!storage) throw new Error("No storage");
      const next = read(storage, slot, copy.bookId, copy.fileId).filter(
        (item) =>
          item.timestamp !== copy.timestamp || item.content !== copy.content
      );
      if (protectedSlots.has(slot)) {
        const live = parse(
          storage.getItem(slot) ?? "",
          copy.bookId,
          copy.fileId
        );
        if (
          live?.timestamp === copy.timestamp &&
          live.content === copy.content
        ) {
          storage.removeItem(slot);
          protectedSlots.delete(slot);
        } else return;
      }
      save(storage, slot, next);
    } catch {
      warn(slot);
    }
  }
  return { copies, protectedSlots, reconcile, discard };
}
