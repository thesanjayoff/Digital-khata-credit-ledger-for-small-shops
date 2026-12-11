import type { SVGProps } from 'react';

export type IconName =
  | 'home' | 'users' | 'bell' | 'chart' | 'settings' | 'plus' | 'search' | 'phone' | 'whatsapp'
  | 'mic' | 'share' | 'download' | 'upload' | 'lock' | 'unlock' | 'eye' | 'eyeOff' | 'chevronLeft'
  | 'chevronRight' | 'chevronDown' | 'close' | 'check' | 'alert' | 'trash' | 'edit' | 'cash' | 'upi'
  | 'qr' | 'calendar' | 'clock' | 'book' | 'truck' | 'receipt' | 'backup' | 'shield' | 'wifi'
  | 'wifiOff' | 'more' | 'arrowUp' | 'arrowDown' | 'filter' | 'sort' | 'undo' | 'copy' | 'print'
  | 'message' | 'user' | 'userPlus' | 'sparkle' | 'volume' | 'pin' | 'cloud' | 'device' | 'info'
  | 'list' | 'grid' | 'link' | 'external' | 'pause' | 'play' | 'trend' | 'wallet' | 'archive' | 'ban';

const paths: Record<IconName, JSX.Element> = {
  home: <><path d="M3 10.5 12 3l9 7.5" /><path d="M5 9.5V21h14V9.5" /><path d="M9.5 21v-6h5v6" /></>,
  users: <><circle cx="9" cy="8" r="3.4" /><path d="M3 21v-1.8c0-2.7 2.7-4.7 6-4.7s6 2 6 4.7V21" /><path d="M16 5.2a3.2 3.2 0 0 1 0 6.1" /><path d="M18 14.6c2 .5 3.4 2.1 3.4 4.4V21" /></>,
  bell: <><path d="M6 9a6 6 0 0 1 12 0c0 4 1.4 5.4 2 6H4c.6-.6 2-2 2-6Z" /><path d="M9.6 20a2.6 2.6 0 0 0 4.8 0" /></>,
  chart: <><path d="M4 20V10" /><path d="M10 20V4" /><path d="M16 20v-7" /><path d="M22 20H2" /></>,
  settings: <><circle cx="12" cy="12" r="3.2" /><path d="M19.4 15a1.8 1.8 0 0 0 .4 2l.1.1-2.5 2.5-.1-.1a1.8 1.8 0 0 0-2-.4 1.8 1.8 0 0 0-1.1 1.7V21h-3.6v-.2a1.8 1.8 0 0 0-1.1-1.7 1.8 1.8 0 0 0-2 .4l-.1.1-2.5-2.5.1-.1a1.8 1.8 0 0 0 .4-2 1.8 1.8 0 0 0-1.7-1.1H3v-3.6h.2A1.8 1.8 0 0 0 4.9 9a1.8 1.8 0 0 0-.4-2l-.1-.1 2.5-2.5.1.1a1.8 1.8 0 0 0 2 .4A1.8 1.8 0 0 0 10.1 3V3h3.6v.2a1.8 1.8 0 0 0 1.1 1.7 1.8 1.8 0 0 0 2-.4l.1-.1 2.5 2.5-.1.1a1.8 1.8 0 0 0-.4 2A1.8 1.8 0 0 0 20.6 10h.4v3.6h-.2a1.8 1.8 0 0 0-1.4 1.4Z" /></>,
  plus: <><path d="M12 5v14" /><path d="M5 12h14" /></>,
  search: <><circle cx="10.5" cy="10.5" r="6.5" /><path d="m16 16 5 5" /></>,
  phone: <path d="M7 3h3l1.6 4-2 1.4a13 13 0 0 0 6 6l1.4-2 4 1.6v3a2 2 0 0 1-2.2 2A18 18 0 0 1 5 5.2 2 2 0 0 1 7 3Z" />,
  whatsapp: <><path d="M20.5 11.8A8.5 8.5 0 0 1 7.2 19L3 20.2l1.2-4.1a8.5 8.5 0 1 1 16.3-4.3Z" /><path d="M9 8.4c.2-.4.4-.4.7-.4h.4c.2 0 .4 0 .5.4l.7 1.6c.1.2 0 .4-.1.6l-.5.6c-.1.2-.2.3 0 .5.5.9 1.3 1.6 2.2 2.1.2.1.4.1.5-.1l.7-.8c.2-.2.4-.2.6-.1l1.6.8c.2.1.4.3.3.5-.2 1-.9 1.8-2 1.9-1 .1-2-.2-3.5-1.1a10 10 0 0 1-3-3c-.8-1.3-.8-2.4-.6-3.2Z" /></>,
  mic: <><rect x="9" y="3" width="6" height="11" rx="3" /><path d="M5 11a7 7 0 0 0 14 0" /><path d="M12 18v3" /><path d="M9 21h6" /></>,
  share: <><circle cx="18" cy="5" r="2.7" /><circle cx="6" cy="12" r="2.7" /><circle cx="18" cy="19" r="2.7" /><path d="m8.4 10.7 7.2-4.2" /><path d="m8.4 13.3 7.2 4.2" /></>,
  download: <><path d="M12 3v12" /><path d="m7 10 5 5 5-5" /><path d="M4 21h16" /></>,
  upload: <><path d="M12 15V3" /><path d="m7 8 5-5 5 5" /><path d="M4 21h16" /></>,
  lock: <><rect x="4.5" y="10" width="15" height="11" rx="2.4" /><path d="M8 10V7a4 4 0 0 1 8 0v3" /><path d="M12 14v3" /></>,
  unlock: <><rect x="4.5" y="10" width="15" height="11" rx="2.4" /><path d="M8 10V7a4 4 0 0 1 7.4-2" /><path d="M12 14v3" /></>,
  eye: <><path d="M2 12s3.5-6 10-6 10 6 10 6-3.5 6-10 6-10-6-10-6Z" /><circle cx="12" cy="12" r="2.8" /></>,
  eyeOff: <><path d="M4 4l16 16" /><path d="M9.9 5.2A10.7 10.7 0 0 1 12 5c6.5 0 10 7 10 7a17 17 0 0 1-2.6 3.4" /><path d="M6.5 7.3A16.4 16.4 0 0 0 2 12s3.5 7 10 7a10 10 0 0 0 3.3-.5" /><path d="M10.2 10.3a2.6 2.6 0 0 0 3.5 3.5" /></>,
  chevronLeft: <path d="m14.5 5-6 7 6 7" />,
  chevronRight: <path d="m9.5 5 6 7-6 7" />,
  chevronDown: <path d="m5 9.5 7 6 7-6" />,
  close: <><path d="m5 5 14 14" /><path d="M19 5 5 19" /></>,
  check: <path d="m4.5 12.5 5 5L20 6" />,
  alert: <><path d="M12 3 2.5 20h19L12 3Z" /><path d="M12 9v5" /><path d="M12 17.5v.1" /></>,
  trash: <><path d="M4 7h16" /><path d="M9 7V4h6v3" /><path d="m6 7 1 14h10l1-14" /><path d="M10 11v6" /><path d="M14 11v6" /></>,
  edit: <><path d="M4 20h4L20 8l-4-4L4 16v4Z" /><path d="m13.5 6.5 4 4" /></>,
  cash: <><rect x="2.5" y="6" width="19" height="12" rx="2" /><circle cx="12" cy="12" r="3" /><path d="M6 9v.1M18 15v.1" /></>,
  upi: <><path d="M3 12h18" /><path d="m7 7-5 5 5 5" /><path d="m17 7 5 5-5 5" /></>,
  qr: <><rect x="3" y="3" width="7" height="7" /><rect x="14" y="3" width="7" height="7" /><rect x="3" y="14" width="7" height="7" /><path d="M14 14h3v3h-3zM20 14v2M14 20h2M19 19h2v2h-2z" /></>,
  calendar: <><rect x="3" y="5" width="18" height="16" rx="2" /><path d="M7 3v4M17 3v4M3 10h18" /><path d="M7 14h.1M12 14h.1M17 14h.1M7 18h.1M12 18h.1" /></>,
  clock: <><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3.5 2" /></>,
  book: <><path d="M4 4.5A2.5 2.5 0 0 1 6.5 2H20v17H6.5A2.5 2.5 0 0 0 4 21.5v-17Z" /><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20" /></>,
  truck: <><path d="M3 6h11v11H3z" /><path d="M14 10h4l3 3v4h-7" /><circle cx="7" cy="19" r="2" /><circle cx="18" cy="19" r="2" /></>,
  receipt: <><path d="M5 3h14v19l-2.3-1.5L14.4 22 12 20.5 9.6 22l-2.3-1.5L5 22V3Z" /><path d="M8 8h8M8 12h8M8 16h5" /></>,
  backup: <><path d="M12 3v11" /><path d="m7 9 5 5 5-5" /><path d="M4 15v5h16v-5" /><path d="M4 15h4M16 15h4" /></>,
  shield: <><path d="M12 2.5 20 6v6c0 5-3.4 8-8 9.5C7.4 20 4 17 4 12V6l8-3.5Z" /><path d="m8.5 12 2.4 2.4L16 9.5" /></>,
  wifi: <><path d="M3 9a15 15 0 0 1 18 0" /><path d="M6 12.5a10.5 10.5 0 0 1 12 0" /><path d="M9 16a5.5 5.5 0 0 1 6 0" /><path d="M12 20h.1" /></>,
  wifiOff: <><path d="M3 3l18 18" /><path d="M3 9a15 15 0 0 1 6-3.4" /><path d="M15.5 6a15 15 0 0 1 5.5 3" /><path d="M6 12.5a10.5 10.5 0 0 1 5-2.4" /><path d="M15 12a10.5 10.5 0 0 1 3 1" /><path d="M9 16a5.5 5.5 0 0 1 6 0" /><path d="M12 20h.1" /></>,
  more: <><circle cx="5" cy="12" r="1.4" /><circle cx="12" cy="12" r="1.4" /><circle cx="19" cy="12" r="1.4" /></>,
  arrowUp: <><path d="M12 20V4" /><path d="m5 11 7-7 7 7" /></>,
  arrowDown: <><path d="M12 4v16" /><path d="m5 13 7 7 7-7" /></>,
  filter: <path d="M3 5h18l-7 8v6l-4 2v-8L3 5Z" />,
  sort: <><path d="M7 4v16" /><path d="m3 8 4-4 4 4" /><path d="M17 20V4" /><path d="m13 16 4 4 4-4" /></>,
  undo: <><path d="M9 7 4 12l5 5" /><path d="M4 12h9a7 7 0 0 1 7 7" /></>,
  copy: <><rect x="8" y="8" width="12" height="12" rx="2" /><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2" /></>,
  print: <><path d="M6 9V3h12v6" /><rect x="3" y="9" width="18" height="8" rx="2" /><path d="M6 14h12v7H6z" /></>,
  message: <path d="M21 11.5a8.5 8.5 0 0 1-12.5 7.5L3 21l1.8-5A8.5 8.5 0 1 1 21 11.5Z" />,
  user: <><circle cx="12" cy="8" r="4" /><path d="M4 21v-1.5c0-3.3 3.6-6 8-6s8 2.7 8 6V21" /></>,
  userPlus: <><circle cx="9.5" cy="8" r="3.8" /><path d="M2.5 21v-1.6c0-3 3.1-5.4 7-5.4 1.2 0 2.3.2 3.3.6" /><path d="M18 13v7M14.5 16.5h7" /></>,
  sparkle: <><path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8L12 3Z" /><path d="M19 16l.8 2.2L22 19l-2.2.8L19 22l-.8-2.2L16 19l2.2-.8L19 16Z" /></>,
  volume: <><path d="M4 9v6h4l5 4V5L8 9H4Z" /><path d="M17 8a5.5 5.5 0 0 1 0 8" /><path d="M19.5 5.5a9 9 0 0 1 0 13" /></>,
  pin: <><path d="M12 21s7-6.2 7-12a7 7 0 1 0-14 0c0 5.8 7 12 7 12Z" /><circle cx="12" cy="9" r="2.5" /></>,
  cloud: <path d="M7 18a4.5 4.5 0 0 1-.5-9A6 6 0 0 1 18 8a4 4 0 0 1 1 7.9" />,
  device: <><rect x="7" y="2.5" width="10" height="19" rx="2.2" /><path d="M11 18.5h2" /></>,
  info: <><circle cx="12" cy="12" r="9" /><path d="M12 11v5" /><path d="M12 8h.1" /></>,
  list: <><path d="M8 6h13M8 12h13M8 18h13" /><path d="M3 6h.1M3 12h.1M3 18h.1" /></>,
  grid: <><rect x="3" y="3" width="7" height="7" /><rect x="14" y="3" width="7" height="7" /><rect x="3" y="14" width="7" height="7" /><rect x="14" y="14" width="7" height="7" /></>,
  link: <><path d="M10 13a5 5 0 0 0 7 0l2-2a5 5 0 0 0-7-7l-1 1" /><path d="M14 11a5 5 0 0 0-7 0l-2 2a5 5 0 0 0 7 7l1-1" /></>,
  external: <><path d="M14 4h6v6" /><path d="M20 4 10 14" /><path d="M19 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1h5" /></>,
  pause: <><path d="M8 5v14M16 5v14" /></>,
  play: <path d="m7 4 13 8-13 8V4Z" />,
  trend: <><path d="m3 17 6-6 4 4 8-8" /><path d="M15 7h6v6" /></>,
  wallet: <><rect x="3" y="6" width="18" height="14" rx="2.5" /><path d="M3 10h18" /><path d="M16 15h.1" /></>,
  archive: <><rect x="3" y="4" width="18" height="5" rx="1.4" /><path d="M5 9v11h14V9" /><path d="M10 13h4" /></>,
  ban: <><circle cx="12" cy="12" r="9" /><path d="m5.6 5.6 12.8 12.8" /></>
};

export function Icon({ name, size = 22, ...props }: { name: IconName; size?: number } & SVGProps<SVGSVGElement>) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
      {...props}
    >
      {paths[name]}
    </svg>
  );
}
