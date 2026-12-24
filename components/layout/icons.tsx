const paths = {
  arrow: "M4 12h16m-7-7 7 7-7 7",
  back: "M20 12H4m7-7-7 7 7 7",
  chevron: "m9 6 6 6-6 6",
  run: "M6 4v16l14-8Z",
  check: "m4 12 5 5L20 6",
  shield: "M12 2 3 6v6c0 4 5 8 9 10 4-2 9-6 9-10V6z M8 12l3 3 5-6",
  trace: "M5 3v18M10 5h10M10 12h7M10 19h10M3 5h4M3 12h4M3 19h4",
  compare: "M4 3h6v18H4z M14 3h6v18h-6z",
  report: "M5 2h9l5 5v15H5z M14 2v6h5M9 12h6m-6 5h6",
  download: "M12 3v12m-5-5 5 5 5-5M4 16v4h16v-4",
  stack: "m3 7 9-4 9 4-9 4zM3 12l9 4 9-4M3 17l9 4 9-4",
  warn: "m12 3 10 17H2z M12 9v4m0 3v.4",
  cross: "M6 6l12 12M6 18 18 6",
  clock: "M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M12 7v5l4 2",
  live: "M2 12h5l3-9 4 18 3-9h5",
  target: "M20 12a8 8 0 1 1-16 0 8 8 0 1 1 16 0M12 1v6m0 10v6M1 12h6m10 0h6",
};

export function Icon({ name, size = 17 }: { name: keyof typeof paths; size?: number }) {
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor"
    strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={paths[name]} /></svg>;
}
