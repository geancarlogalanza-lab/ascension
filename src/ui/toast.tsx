import { signal } from "@preact/signals";
import { useLayoutEffect, useRef } from "preact/hooks";

type Toast = {
  id: number;
  text: string;
  tone: "plain" | "harm";
  action?: { label: string; run: () => void };
  /** What it is about. A newer one about the same thing takes its place, so two never contradict each other. */
  about?: string;
};
type Options = Partial<Pick<Toast, "tone" | "action" | "about">> & { seconds?: number };

const toasts = signal<Toast[]>([]);
let serial = 0;

const drop = (id: number) => {
  toasts.value = toasts.peek().filter((toast) => toast.id !== id);
};

/** Returns a way to take it back before its time is up. */
export function toast(text: string, { tone = "plain", action, about, seconds = action ? 8 : 4 }: Options = {}): () => void {
  const id = ++serial;
  const others = about ? toasts.peek().filter((toast) => toast.about !== about) : toasts.peek();
  toasts.value = [...others.slice(-2), { id, text, tone, action, about }];
  setTimeout(() => drop(id), seconds * 1000);
  return () => drop(id);
}

/** Says why something was not saved, and logs the details for whoever looks into it. */
export function failed(error: unknown): void {
  console.error(error);
  const full = error instanceof DOMException && error.name === "QuotaExceededError";
  toast(full ? "Not saved. This device is out of storage space." : "Not saved. The browser could not write to its storage. Try again.", { tone: "harm", seconds: 8 });
}

export function ToastHost() {
  const host = useRef<HTMLDivElement>(null);
  const list = toasts.value;
  useLayoutEffect(() => {
    const element = host.current!;
    if (!list.length) return;
    // Opening it again moves it above a dialog that opened in the meantime.
    if (element.matches(":popover-open")) element.hidePopover();
    element.showPopover();
  }, [list]);
  return (
    <div ref={host} class="toasts" popover="manual" role="status">
      {list.map((one) => (
        <div key={one.id} class="toast" data-tone={one.tone}>
          <span>{one.text}</span>
          {one.action && (
            <button
              type="button"
              class="btn btn-bare btn-small"
              onClick={() => {
                drop(one.id);
                one.action!.run();
              }}
            >
              {one.action.label}
            </button>
          )}
        </div>
      ))}
    </div>
  );
}
