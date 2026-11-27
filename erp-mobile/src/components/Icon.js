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
}

export default function Icon({ name, size = 22, color = '#000', strokeWidth = 1.8, style }) {
  const filled = name === 'more'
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
