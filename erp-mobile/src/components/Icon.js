import Svg, { Circle, Path, Rect } from 'react-native-svg'

// Line icons drawn with SVG (the same shapes as the web app), instead of emoji,
// which Android renders as colourful pictures. Usage: <Icon name="print" color={theme.ink} />
const SHAPES = {
  back: <Path d="M19 12H5M11 18l-6-6 6-6" />,
  print: (
    <>
      <Path d="M6 9V3h12v6" />
      <Rect x="3" y="9" width="18" height="9" rx="2" />
      <Path d="M7 14h10v7H7z" />
    </>
  ),
  share: (
    <>
      <Path d="M4 20v-3a8 8 0 0 1 8-8h8" />
      <Path d="M16 4l4 5-4 5" />
    </>
  ),
  more: (
    <>
      <Circle cx="12" cy="5" r="1.2" />
      <Circle cx="12" cy="12" r="1.2" />
      <Circle cx="12" cy="19" r="1.2" />
    </>
  ),
  search: (
    <>
      <Circle cx="11" cy="11" r="7" />
      <Path d="M20 20l-3.5-3.5" />
    </>
  ),
  package: (
    <>
      <Path d="M21 8l-9-5-9 5v8l9 5 9-5z" />
      <Path d="M3 8l9 5 9-5M12 13v8" />
    </>
  ),
  close: <Path d="M6 6l12 12M18 6L6 18" />,
  download: <Path d="M12 3v12M7 10l5 5 5-5M4 21h16" />,
  chevronDown: <Path d="M6 9l6 6 6-6" />,
  chevronRight: <Path d="M9 6l6 6-6 6" />,
  chevronLeft: <Path d="M15 6l-6 6 6 6" />,
  plus: <Path d="M12 5v14M5 12h14" />,
  // House: the Home tab.
  home: <Path d="M4 11l8-7 8 7M6 9.5V20h4.5v-5h3v5H18V9.5" />,
  receipt: (
    <>
      <Path d="M6 3h12v18l-3-2-3 2-3-2-3 2z" />
      <Path d="M9 8h6M9 12h6" />
    </>
  ),
  ledger: (
    <>
      <Path d="M4 5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2z" />
      <Path d="M4 21V5M9 8h6" />
    </>
  ),
  users: (
    <>
      <Circle cx="9" cy="8" r="3.5" />
      <Path d="M2.5 20c.8-3.5 3.4-5.5 6.5-5.5s5.7 2 6.5 5.5M16 4.5a3.5 3.5 0 0 1 0 7M18 14.6c1.8.7 3 2.5 3.5 5.4" />
    </>
  ),
  dots: (
    <>
      <Circle cx="5" cy="12" r="1.3" />
      <Circle cx="12" cy="12" r="1.3" />
      <Circle cx="19" cy="12" r="1.3" />
    </>
  ),
  arrowIn: <Path d="M12 4v16M6 14l6 6 6-6" />,
  arrowOut: <Path d="M12 20V4M6 10l6-6 6 6" />,
  note: (
    <>
      <Path d="M5 4h14v12l-4 4H5z" />
      <Path d="M15 20v-4h4M8 9h8M8 13h5" />
    </>
  ),
  userPlus: (
    <>
      <Circle cx="10" cy="8" r="3.5" />
      <Path d="M3.5 20c.8-3.5 3.4-5.5 6.5-5.5 1.6 0 3 .5 4.2 1.4M18 14v6M15 17h6" />
    </>
  ),
  box: (
    <>
      <Path d="M4 8l8-5 8 5-8 5z" />
      <Path d="M4 8v8l8 5 8-5V8" />
    </>
  ),
  // Info (circle with an i): party info from the Ledger.
  info: (
    <>
      <Circle cx="12" cy="12" r="8.5" />
      <Path d="M12 11v5M12 7.6v.4" />
    </>
  ),
  // Shopping bag: New purchase.
  bag: (
    <>
      <Path d="M5 8h14l-1 12H6z" />
      <Path d="M9 10V7a3 3 0 0 1 6 0v3" />
    </>
  ),
  calendar: (
    <>
      <Rect x="4" y="5" width="16" height="15" rx="2" />
      <Path d="M4 10h16M9 3v4M15 3v4" />
    </>
  ),
  clock: (
    <>
      <Circle cx="12" cy="12" r="8" />
      <Path d="M12 8v4l3 2" />
    </>
  ),
  trash: <Path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13" />,
  doc: (
    <>
      <Path d="M7 3h7l5 5v13H7z" />
      <Path d="M14 3v5h5M10 13h6M10 17h6" />
    </>
  ),
  bolt: <Path d="M13 3L5 14h6l-1 7 8-11h-6z" />,
  settings: (
    <>
      <Path d="M10.19 5.24L10.24 2.97L13.76 2.97L13.81 5.24L15.50 5.94L17.14 4.37L19.63 6.86L18.06 8.50L18.76 10.19L21.03 10.24L21.03 13.76L18.76 13.81L18.06 15.50L19.63 17.14L17.14 19.63L15.50 18.06L13.81 18.76L13.76 21.03L10.24 21.03L10.19 18.76L8.50 18.06L6.86 19.63L4.37 17.14L5.94 15.50L5.24 13.81L2.97 13.76L2.97 10.24L5.24 10.19L5.94 8.50L4.37 6.86L6.86 4.37L8.50 5.94Z" />
      <Circle cx="12" cy="12" r="3" />
    </>
  ),
  cloud: <Path d="M7 18h10a4 4 0 0 0 .5-8 6 6 0 0 0-11.5 1.5A3.3 3.3 0 0 0 7 18z" />,
}

export default function Icon({ name, size = 22, color = '#000', strokeWidth = 1.8, style }) {
  const filled = name === 'more' || name === 'dots'
  return (
    <Svg
      style={style}
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill={filled ? color : 'none'}
      stroke={color}
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {SHAPES[name]}
    </Svg>
  )
}
