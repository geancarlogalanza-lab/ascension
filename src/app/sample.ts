import { closeStore } from "@/data/store.ts";

/* Sample data lives in a database of its own, so it can never mix with real records. */

const FLAG = "ascension.sample";
const NAME = "ascension";
const SAMPLE = "ascension-sample";

export const inSample = sessionStorage.getItem(FLAG) === "1";
export const databaseName = inSample ? SAMPLE : NAME;

export function enterSample(): void {
  sessionStorage.setItem(FLAG, "1");
  location.hash = "";
  location.reload();
}

export function leaveSample(): void {
  sessionStorage.removeItem(FLAG);
  for (const key of Object.keys(localStorage)) if (key.startsWith(`${SAMPLE}.`)) localStorage.removeItem(key);
  closeStore();
  const request = indexedDB.deleteDatabase(SAMPLE);
  const done = () => {
    location.hash = "";
    location.reload();
  };
  request.onsuccess = request.onerror = request.onblocked = done;
}
