import { nowInstant } from "@/data/clock.ts";
import { toBackup, toCsv } from "@/data/backup.ts";
import { sources, today } from "@/data/store.ts";
import { toast } from "@/ui/toast.tsx";
import { keep, kept } from "./keep.ts";

function download(file: File): void {
  const url = URL.createObjectURL(file);
  const link = document.createElement("a");
  link.href = url;
  link.download = file.name;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

const backupFile = () => new File([toBackup(sources.peek(), nowInstant())], `ascension-backup-${today.peek()}.json`, { type: "application/json" });

/** When the last backup was made on this device, or null. */
export function lastBackup(): string | null {
  const at = kept("backup");
  return typeof at === "string" && !Number.isNaN(Date.parse(at)) ? at : null;
}

export function saveBackup(): void {
  download(backupFile());
  keep("backup", nowInstant());
}

export function saveSpreadsheet(): void {
  download(new File([toCsv(sources.peek())], `ascension-workouts-${today.peek()}.csv`, { type: "text/csv" }));
  toast("Spreadsheet saved to your downloads.");
}

/** Phones can hand a file straight to another app. Only some browsers allow it for this kind of file. */
export const canSend = (): boolean => {
  try {
    return matchMedia("(pointer: coarse)").matches && navigator.canShare?.({ files: [new File(["{}"], "ascension.json", { type: "application/json" })] }) === true;
  } catch {
    return false;
  }
};

/** Resolves to false when the player closed the share menu. */
export async function sendBackup(): Promise<boolean> {
  try {
    await navigator.share({ files: [backupFile()] });
  } catch (error) {
    if (error instanceof DOMException && error.name === "AbortError") return false;
    throw error;
  }
  keep("backup", nowInstant());
  return true;
}
