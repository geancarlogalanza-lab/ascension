import { computed, signal } from "@preact/signals";
import { createContext, type ComponentChildren } from "preact";
import { useContext, useLayoutEffect, useRef } from "preact/hooks";
import { Icon } from "./Icon.tsx";

/*
  Sheets are native dialogs, so focus stays inside, Escape and the back gesture close them, and the
  page behind cannot be reached. Any code can open one.
*/

/** On a computer "tall" and "side" both stand at the right edge. On a phone only "tall" fills the screen. */
type SheetOptions = { kind?: "center" | "tall" | "side" | "wide" | "full"; label: string };
type OpenSheet = SheetOptions & { id: number; view: () => ComponentChildren };

type Control = {
  close: () => void;
  /** Asked before closing. Return false to stay open. */
  guard: (check: (() => boolean | Promise<boolean>) | null) => void;
};

const sheets = signal<OpenSheet[]>([]);
const SheetContext = createContext<Control>({ close: () => {}, guard: () => {} });
let serial = 0;

export function openSheet(view: () => ComponentChildren, options: SheetOptions): void {
  sheets.value = [...sheets.peek(), { ...options, id: ++serial, view }];
}
export const useSheet = (): Control => useContext(SheetContext);
export const anySheetOpen = (): boolean => sheets.peek().length > 0;
export const sheetsOpen = computed(() => sheets.value.length > 0);

export function SheetHost() {
  return (
    <>
      {sheets.value.map((sheet) => (
        <SheetView key={sheet.id} sheet={sheet} />
      ))}
    </>
  );
}

function SheetView({ sheet }: { sheet: OpenSheet }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const check = useRef<(() => boolean | Promise<boolean>) | null>(null);
  const leaving = useRef(false);

  const remove = () => {
    sheets.value = sheets.peek().filter((one) => one.id !== sheet.id);
  };
  const leave = () => {
    const element = dialog.current;
    if (leaving.current || !element) return;
    leaving.current = true;
    delete element.dataset.shown;
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      if (element.open) element.close();
      remove();
    };
    element.addEventListener("transitionend", (event) => event.target === element && event.propertyName === "opacity" && finish());
    setTimeout(finish, 380);
  };
  const close = async () => {
    if (check.current && !(await check.current())) return;
    leave();
  };
  const control = useRef<Control>({ close: leave, guard: (next) => (check.current = next) });

  useLayoutEffect(() => {
    const element = dialog.current!;
    element.showModal();
    // Reading the layout once gives the opening transition a place to start from.
    void element.offsetHeight;
    element.dataset.shown = "";
    const target = element.querySelector<HTMLElement>(matchMedia("(pointer: fine)").matches ? "[data-focus]" : "h2");
    (target ?? element).focus({ preventScroll: true });
  }, []);

  return (
    <dialog
      ref={dialog}
      class={`sheet ${sheet.kind && sheet.kind !== "center" ? `sheet-${sheet.kind}` : ""}`}
      aria-label={sheet.label}
      tabIndex={-1}
      onCancel={(event) => {
        if (event.target !== dialog.current) return;
        event.preventDefault();
        void close();
      }}
      onClose={(event) => {
        if (event.target === dialog.current && !leaving.current) remove();
      }}
      onPointerDown={(event) => {
        if (event.target === dialog.current && sheet.kind !== "full") void close();
      }}
    >
      <SheetContext.Provider value={{ ...control.current, close: () => void close() }}>{sheet.view()}</SheetContext.Provider>
    </dialog>
  );
}

/** The usual inside of a sheet: a title, content that scrolls, and actions that stay in reach. */
export function SheetFrame({ title, children, foot, actions }: { title: string; children: ComponentChildren; foot?: ComponentChildren; actions?: ComponentChildren }) {
  const { close } = useSheet();
  return (
    <div class="sheet-frame">
      <header class="sheet-head">
        <h2 class="display" tabIndex={-1}>
          {title}
        </h2>
        {actions}
        <button type="button" class="btn btn-bare btn-icon" onClick={close} aria-label="Close">
          <Icon name="close" />
        </button>
      </header>
      <div class="sheet-body">{children}</div>
      {foot && <footer class="sheet-foot">{foot}</footer>}
    </div>
  );
}

type ConfirmOptions = { title: string; body: ComponentChildren; confirm: string; cancel?: string; harm?: boolean };

export function confirm(options: ConfirmOptions): Promise<boolean> {
  return new Promise((resolve) => {
    let answer = false;
    const Body = () => {
      const sheet = useSheet();
      useLayoutEffect(() => () => resolve(answer), []);
      return (
        <SheetFrame
          title={options.title}
          foot={
            <>
              <button
                type="button"
                class={`btn ${options.harm ? "btn-stone btn-harm" : "btn-lit"}`}
                onClick={() => {
                  answer = true;
                  sheet.close();
                }}
              >
                {options.confirm}
              </button>
              <button type="button" class="btn btn-bare" data-focus onClick={sheet.close}>
                {options.cancel ?? "Cancel"}
              </button>
            </>
          }
        >
          {options.body}
        </SheetFrame>
      );
    };
    openSheet(() => <Body />, { label: options.title });
  });
}
