// Stroke icons used across the redesigned screens (no emoji).
const Svg = ({ size = 20, children, strokeWidth = 1.9, color = 'currentColor' }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke={color}
    strokeWidth={strokeWidth}
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    {children}
  </svg>
)

export const IconBack = (p) => (
  <Svg {...p} strokeWidth={2}>
    <path d="M15 6l-6 6 6 6" />
  </Svg>
)
export const IconSearch = (p) => (
  <Svg {...p}>
    <circle cx="11" cy="11" r="7" />
    <path d="M20 20l-3.5-3.5" />
  </Svg>
)
export const IconPrint = (p) => (
  <Svg {...p}>
    <path d="M6 9V3h12v6" />
    <rect x="3" y="9" width="18" height="8" rx="2" />
    <path d="M7 14h10v7H7z" />
  </Svg>
)
export const IconDownload = (p) => (
  <Svg {...p}>
    <path d="M12 3v12M7 10l5 5 5-5M4 21h16" />
  </Svg>
)
export const IconShare = (p) => (
  <Svg {...p}>
    <circle cx="18" cy="5" r="2.5" />
    <circle cx="6" cy="12" r="2.5" />
    <circle cx="18" cy="19" r="2.5" />
    <path d="M8.2 10.8l7.6-4.4M8.2 13.2l7.6 4.4" />
  </Svg>
)
export const IconPlus = (p) => (
  <Svg {...p} strokeWidth={2.2}>
    <path d="M12 5v14M5 12h14" />
  </Svg>
)
export const IconClose = (p) => (
  <Svg {...p} strokeWidth={2}>
    <path d="M6 6l12 12M18 6L6 18" />
  </Svg>
)
export const IconMore = (p) => (
  <Svg {...p}>
    <circle cx="5" cy="12" r="1.3" />
    <circle cx="12" cy="12" r="1.3" />
    <circle cx="19" cy="12" r="1.3" />
  </Svg>
)
export const IconReceipt = (p) => (
  <Svg {...p}>
    <path d="M6 3h12v18l-3-2-3 2-3-2-3 2z" />
    <path d="M9 8h6M9 12h6" />
  </Svg>
)
export const IconLedger = (p) => (
  <Svg {...p}>
    <path d="M4 5a2 2 0 012-2h13v16H6a2 2 0 00-2 2z" />
    <path d="M4 21V5M9 8h6" />
  </Svg>
)
export const IconPeople = (p) => (
  <Svg {...p}>
    <circle cx="9" cy="8" r="3.5" />
    <path d="M2.5 20c.8-3.5 3.4-5.5 6.5-5.5s5.7 2 6.5 5.5M16 4.5a3.5 3.5 0 010 7M18 14.6c1.8.7 3 2.5 3.5 5.4" />
  </Svg>
)
export const IconIn = (p) => (
  <Svg {...p} strokeWidth={2.1}>
    <path d="M12 4v16M6 14l6 6 6-6" />
  </Svg>
)
export const IconOut = (p) => (
  <Svg {...p} strokeWidth={2.1}>
    <path d="M12 20V4M6 10l6-6 6 6" />
  </Svg>
)
export const IconSettings = (p) => (
  <Svg {...p}>
    <path d="M10.19 5.24L10.24 2.97L13.76 2.97L13.81 5.24L15.50 5.94L17.14 4.37L19.63 6.86L18.06 8.50L18.76 10.19L21.03 10.24L21.03 13.76L18.76 13.81L18.06 15.50L19.63 17.14L17.14 19.63L15.50 18.06L13.81 18.76L13.76 21.03L10.24 21.03L10.19 18.76L8.50 18.06L6.86 19.63L4.37 17.14L5.94 15.50L5.24 13.81L2.97 13.76L2.97 10.24L5.24 10.19L5.94 8.50L4.37 6.86L6.86 4.37L8.50 5.94Z" />
    <circle cx="12" cy="12" r="3" />
  </Svg>
)
export const IconNote = (p) => (
  <Svg {...p}>
    <path d="M5 4h14v12l-4 4H5z" />
    <path d="M15 20v-4h4M8 9h8M8 13h5" />
  </Svg>
)
export const IconAddPerson = (p) => (
  <Svg {...p}>
    <circle cx="10" cy="8" r="3.5" />
    <path d="M3.5 20c.8-3.5 3.4-5.5 6.5-5.5 1.6 0 3 .5 4.2 1.4M18 14v6M15 17h6" />
  </Svg>
)
export const IconBox = (p) => (
  <Svg {...p}>
    <path d="M4 8l8-5 8 5-8 5z" />
    <path d="M4 8v8l8 5 8-5V8" />
  </Svg>
)
export const IconDoc = (p) => (
  <Svg {...p}>
    <path d="M7 3h7l5 5v13H7z" />
    <path d="M14 3v5h5M10 13h6M10 17h6" />
  </Svg>
)
export const IconChevron = (p) => (
  <Svg {...p} strokeWidth={2}>
    <path d="M9 6l6 6-6 6" />
  </Svg>
)
export const IconCalendar = (p) => (
  <Svg {...p} strokeWidth={2}>
    <rect x="4" y="5" width="16" height="15" rx="2" />
    <path d="M4 10h16M9 3v4M15 3v4" />
  </Svg>
)
export const IconTrash = (p) => (
  <Svg {...p}>
    <path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13" />
  </Svg>
)

// Shopping bag: New purchase.
export const IconBag = (p) => (
  <Svg {...p}>
    <path d="M5 8h14l-1 12H6z" />
    <path d="M9 10V7a3 3 0 0 1 6 0v3" />
  </Svg>
)

// Info (circle with an i): party info from the Ledger.
export const IconInfo = (p) => (
  <Svg {...p}>
    <circle cx="12" cy="12" r="8.5" />
    <path d="M12 11v5M12 7.6v.4" />
  </Svg>
)

// House: the Home tab.
export const IconHome = (p) => (
  <Svg {...p}>
    <path d="M4 11l8-7 8 7M6 9.5V20h4.5v-5h3v5H18V9.5" />
  </Svg>
)
