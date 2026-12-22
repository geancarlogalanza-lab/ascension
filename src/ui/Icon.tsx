/* One set, one hand: 24 px grid, 1.6 px line, square ends and mitred corners, cut like stone. */
const PATHS = {
  spire: "M8 21V10.5L12 3l4 7.5V21M5.5 21h13M8 14.5h8M12 21v-3",
  log: "M6 3.5h12v17H6zM9 8.5h6M9 12h6M9 15.5h3",
  relic: "M5 21V11q0-5 7-8.5Q19 6 19 11v10zM12 9.5l2.6 3.8L12 17l-2.6-3.7z",
  peak: "M2.5 20.5l7-12 4 6 2.2-3.2 5.8 9.2zM9.5 8.5V3l4.5 1.9-4.5 2",
  blades: "M4 3.5l12.5 13M20 3.5L7.5 16.5M13.6 18.9l5.4-5.4M10.4 18.9L5 13.5M16.8 16.7l3.7 3.8M7.2 16.7l-3.7 3.8",
  slits: "M4.5 20.5V15L6.2 12.6 8 15v5.5zM10.2 20.5v-9L12 9l1.8 2.5v9zM16 20.5v-14L17.8 4l1.7 2.5v14z",
  hood: "M12 2.8c3.2 2.7 4.8 5.6 4.8 8.6v2.4l4.2 2.7v4H3v-4l4.2-2.7v-2.4c0-3 1.6-5.9 4.8-8.6zM12 8c1.4 1.5 2.1 2.9 2.1 4.2a2.1 2.1 0 0 1-4.2 0c0-1.3.7-2.7 2.1-4.2z",
  helm: "M12 3l7 3.5V12c0 4-2.5 7-7 9-4.5-2-7-5-7-9V6.5zM8.5 10.5h7M12 10.5V16",
  levers: "M4 7.5h8.5M17 7.5h3M4 16.5h3M11.5 16.5H20M14.75 4.75v5.5M9.25 13.75v5.5",
  plus: "M12 5v14M5 12h14",
  minus: "M5 12h14",
  close: "M6 6l12 12M18 6L6 18",
  check: "M5 12.5l4.5 4.5L19 7",
  left: "M14.5 5.5L8 12l6.5 6.5",
  right: "M9.5 5.5L16 12l-6.5 6.5",
  down: "M5.5 9L12 15.5 18.5 9",
  edit: "M4 20l1-4.5L16 4.5 19.5 8l-11 11zM13.5 7L17 10.5",
  trash: "M5 7h14M9 7V4h6v3M7 7l1 13h8l1-13M10.5 11v5.5M13.5 11v5.5",
  search: "M10.5 4a6.5 6.5 0 1 0 0 13 6.5 6.5 0 0 0 0-13zM15.3 15.3L20.5 20.5",
  calendar: "M4.5 5.5h15v15h-15zM4.5 10.5h15M8.5 3v5M15.5 3v5",
  moon: "M19.8 14.6A8.2 8.2 0 0 1 9.4 4.2a8.2 8.2 0 1 0 10.4 10.4z",
  flame: "M12 3c.8 3.8 5.8 5.7 5.8 11.2A5.7 5.7 0 0 1 12 20.5a5.7 5.7 0 0 1-5.8-6.3c0-2.4 1.4-3.9 2.4-5 .3 1.4.9 2.2 1.8 2.6C10.2 8.7 10.7 5.5 12 3z",
  lock: "M6 11h12v9H6zM8.5 11V7.5a3.5 3.5 0 0 1 7 0V11",
  info: "M12 3.5a8.5 8.5 0 1 0 0 17 8.5 8.5 0 0 0 0-17zM12 11v5.5M12 7.2v1.6",
  download: "M12 4v11M7.5 10.5L12 15l4.5-4.5M5 20h14",
  upload: "M12 15.5V4.5M7.5 9L12 4.5 16.5 9M5 20h14",
  undo: "M8.5 5l-4 4 4 4M4.5 9H14a5.5 5.5 0 0 1 0 11H9",
  copy: "M8.5 8.5h10v11.5h-10zM5.5 15.5V4H15",
  star: "M12 3.5l2.5 5.6 6 .7-4.5 4.1 1.2 6L12 16.9l-5.2 3 1.2-6-4.5-4.1 6-.7z",
  diamond: "M12 3.5L18 12l-6 8.5L6 12z",
  hourglass: "M6.5 3.5h11M6.5 20.5h11M8 3.5c0 5 3.4 5.5 4 8.5-.6 3-4 3.5-4 8.5M16 3.5c0 5-3.4 5.5-4 8.5.6 3 4 3.5 4 8.5",
  warning: "M12 4l9 16H3zM12 10v5M12 16.8v1.4",
  frost: "M12 3v18M4.2 7.5l15.6 9M19.8 7.5l-15.6 9M9.5 4.5L12 7l2.5-2.5M9.5 19.5L12 17l2.5 2.5",
  more: "M4 12h3M10.5 12h3M17 12h3",
  lamp: "M8 21h8M12 21v-4M7 17h10L15.5 7h-7zM12 3v4M10 12h4",
  sound: "M4 9.5v5h3.5L12 18.5v-13L7.5 9.5zM15.5 9a4.5 4.5 0 0 1 0 6M18 6.5a8 8 0 0 1 0 11",
  table: "M4 5h16v14H4zM4 10h16M4 14.5h16M10 5v14",
  box: "M4 8.5l8-4.5 8 4.5v8L12 21l-8-4.5zM4 8.5l8 4.5 8-4.5M12 13v8",
  chart: "M4 4v16h16M8 15l3.5-4.5 3 2.5L20 6.5",
} as const;

export type IconName = keyof typeof PATHS;

export function Icon({ name, size = 22, class: extra = "" }: { name: IconName; size?: number; class?: string }) {
  return (
    <svg class={`icon ${extra}`} width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-miterlimit="8" aria-hidden="true">
      <path d={PATHS[name]} />
    </svg>
  );
}
