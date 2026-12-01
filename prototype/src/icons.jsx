// Iconițe liniare (stil Lucide), desenate inline ca scena să nu ceară nimic din afară.
const P = {
  user: <><circle cx="12" cy="8" r="4" /><path d="M4 21a8 8 0 0 1 16 0" /></>,
  eye: <><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z" /><circle cx="12" cy="12" r="3" /></>,
  chef: <><path d="M6 13.9A4 4 0 0 1 7.5 6a5 5 0 0 1 9 0A4 4 0 0 1 18 13.9V20H6Z" /><path d="M6 17h12" /></>,
  store: <><path d="M3 9 4.5 4h15L21 9" /><path d="M3 9h18v2a3 3 0 0 1-6 0 3 3 0 0 1-6 0 3 3 0 0 1-6 0Z" /><path d="M5 13v8h14v-8" /><path d="M10 21v-5h4v5" /></>,
  bike: <><circle cx="5.5" cy="17.5" r="3.5" /><circle cx="18.5" cy="17.5" r="3.5" /><path d="M15 6h2l3 11.5M5.5 17.5 9 10h7l-4.5 7.5" /></>,
  crown: <><path d="m2 7 5 5 5-8 5 8 5-5-2 12H4Z" /></>,
  bag: <><path d="M6 7h12l1 14H5Z" /><path d="M9 7a3 3 0 0 1 6 0" /></>,
  gift: <><rect x="3" y="8" width="18" height="5" rx="1" /><path d="M5 13v8h14v-8M12 8v13" /><path d="M12 8S10.5 3 8 3.5 7 8 12 8Zm0 0s1.5-5 4-4.5S17 8 12 8Z" /></>,
  calendar: <><rect x="3" y="5" width="18" height="16" rx="2" /><path d="M3 10h18M8 3v4M16 3v4" /></>,
  star: <><path d="m12 3 2.8 5.7 6.2.9-4.5 4.4 1.1 6.2L12 17.3 6.4 20.2l1.1-6.2L3 9.6l6.2-.9Z" /></>,
  tag: <><path d="M3 12V3h9l9 9-9 9Z" /><circle cx="7.5" cy="7.5" r="1.5" /></>,
  lock: <><rect x="4" y="11" width="16" height="10" rx="2" /><path d="M8 11V7a4 4 0 0 1 8 0v4" /></>,
  box: <><path d="m3 7 9-4 9 4-9 4Z" /><path d="M3 7v10l9 4 9-4V7M12 11v10" /></>,
  route: <><circle cx="6" cy="19" r="2.5" /><circle cx="18" cy="5" r="2.5" /><path d="M8.5 19H17a3.5 3.5 0 0 0 0-7H7a3.5 3.5 0 0 1 0-7h8.5" /></>,
  swap: <><path d="M4 8h14l-3-3M20 16H6l3 3" /></>,
  play: <><circle cx="12" cy="12" r="10" /><path d="m10 8 6 4-6 4Z" fill="currentColor" /></>,
  pause: <><path d="M8 5v14M16 5v14" /></>,
  next: <><path d="m6 5 9 7-9 7Z" /><path d="M18 5v14" /></>,
  restart: <><path d="M3 12a9 9 0 1 0 3-6.7L3 8" /><path d="M3 3v5h5" /></>,
  stop: <><rect x="6" y="6" width="12" height="12" rx="2" /></>,
  back: <><path d="M19 12H5M11 6l-6 6 6 6" /></>,
  chevron: <><path d="m9 6 6 6-6 6" /></>,
  check: <><path d="m5 12 5 5 9-10" /></>,
  x: <><path d="M6 6l12 12M18 6 6 18" /></>,
  compass: <><circle cx="12" cy="12" r="10" /><path d="m15.5 8.5-2 5-5 2 2-5Z" /></>,
};

export default function Icon({ name, size = 20, stroke = 1.8, className }) {
  return (
    <svg
      className={className}
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={stroke}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {P[name] || P.star}
    </svg>
  );
}
