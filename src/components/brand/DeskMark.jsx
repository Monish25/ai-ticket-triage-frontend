// The Help Desk mark: a pear ticket with its stub perforated in a dashed line (what the AI
// drafts) and a tick on the body (what a person decides).
export default function DeskMark({ className }) {
  return (
    <svg viewBox="0 0 32 32" className={className} aria-hidden="true" focusable="false">
      <defs>
        <mask id="desk-mark-notches">
          <rect width="32" height="32" fill="white" />
          <circle cx="3" cy="16" r="3.2" fill="black" />
          <circle cx="29" cy="16" r="3.2" fill="black" />
        </mask>
      </defs>
      <g mask="url(#desk-mark-notches)">
        <rect x="3" y="7" width="26" height="18" rx="4.5" className="fill-accent stroke-ink" strokeWidth="1.75" />
      </g>
      <line x1="11.5" y1="9.5" x2="11.5" y2="22.5" className="stroke-ink" strokeWidth="1.5" strokeDasharray="2 2" strokeLinecap="round" />
      <path d="M15.5 16.2l2.6 2.6 5.2-5.6" fill="none" className="stroke-ink" strokeWidth="2.25" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
