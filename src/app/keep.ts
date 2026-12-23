import { databaseName } from "./sample.ts";

/*
  Small things that are not records, such as an unfinished form. They sit in local storage, one set
  per database, and the app works the same without them.
*/

type Name = "draft" | "notices" | "backup" | "avatar";
const key = (name: Name) => `${databaseName}.${name}`;

export function keep(name: Name, value: unknown): void {
  try {
    localStorage.setItem(key(name), JSON.stringify(value));
  } catch {
    // Storage is full or blocked. Nothing depends on it.
  }
}

export function kept(name: Name): unknown {
  try {
    return JSON.parse(localStorage.getItem(key(name)) ?? "null");
  } catch {
    return null;
  }
}

export function forget(...names: Name[]): void {
  try {
    for (const name of names) localStorage.removeItem(key(name));
  } catch {
    // The same as above.
  }
}
