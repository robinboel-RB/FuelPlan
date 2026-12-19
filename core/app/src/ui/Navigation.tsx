export const pages = {
  home: ["Home", "M3 10 12 3l9 7v10H15v-6H9v6H3Z"],
  history: ["Historiek", "M3 11a9 9 0 1 1 2 7M3 5v6h6M12 7v5l4 2"],
  log: ["Horloges", "M7 6l1-4h8l1 4M7 18l1 4h8l1-4M20 10v3M5 10q0-4 4-4h6q4 0 4 4v4q0 4-4 4H9q-4 0-4-4ZM12 9v3l2 1"],
  settings: ["Profiel", "M16 7a4 4 0 1 1-8 0 4 4 0 1 1 8 0M4 21a8 7 0 0 1 16 0Z"],
  simulation: ["Simulatie", "M5 4v16l11-8ZM20 5v14"],
} as const;
export type Page = keyof typeof pages;

export function Navigation({ current }: { current: Page }) {
  return <header className="fp-header">
    <h1 className="fp-brand">
      <svg aria-hidden="true" width="34" height="32" viewBox="0 0 34 32">
        <path fill="#67e8f9" d="M1 29 11 3h22l-2.5 6H16l-1.5 4H27l-2.5 6H12L8 29Z"/>
        <path fill="#60a5fa" d="m13 29 2.5-6H22l-2.5 6Z"/>
      </svg>
      Fuel<span>Plan</span>
    </h1>
    <nav aria-label="Hoofdnavigatie" className="fp-nav">
      {Object.entries(pages).map(([id, [name, icon]]) =>
        <a key={id} href={"#" + id} aria-current={current === id ? "page" : undefined}>
          <svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none"
            stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
            <path d={icon}/>
          </svg>{name}
        </a>)}
    </nav>
  </header>;
}

// Elevation contours are decorative. The actual timing diagram appears below the controls.
export function Trail() {
  return <svg aria-hidden="true" viewBox="0 0 260 110" className="fp-trail" fill="none">
    {Array.from({ length: 21 }, (_, i) =>
      <path key={i} d="M-15 104Q26 74 55 78C101 84 86 19 144 26S181 76 212 51S229 10 296 1"
        transform={"translate(" + (i * 1.2) + " " + (i * 4 - 24) + ")"}
        stroke="#67e8f9" strokeOpacity={0.12 + i * .01} strokeWidth=".8"/>)}
    <path d="M26 98C45 65 113 91 112 65S159 43 171 56S224 79 221 28"
      stroke="#67e8f9" strokeWidth="2.5" strokeLinecap="round"/>
    <circle cx="26" cy="98" r="4" fill="#67e8f9"/>
    <circle cx="221" cy="28" r="9" fill="#67e8f9" opacity=".22"/>
    <circle cx="221" cy="28" r="5" fill="#0c1c2b" stroke="#9df4ff" strokeWidth="2.5"/>
  </svg>;
}
