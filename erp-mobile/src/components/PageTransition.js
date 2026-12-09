import { useLayoutEffect, useRef } from 'react'
import { Animated, Easing } from 'react-native'
import { pageMove } from '../pageMove'

// Page animation: when the screen changes, the new page slides in a little
// and fades up — from the right when going forward, from the left when going
// back, a plain fade between the bottom tabs. Children are not remounted.
export default function PageTransition({ screen, children }) {
  const anim = useRef(new Animated.Value(1)).current
  const dir = useRef(0)
  const prev = useRef(screen)
  useLayoutEffect(() => {
    const move = pageMove(prev.current, screen)
    prev.current = screen
    if (move == null) return
    dir.current = move
    anim.setValue(0)
    Animated.timing(anim, { toValue: 1, duration: 230, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start()
  }, [screen, anim])
  return (
    <Animated.View
      style={{
        flex: 1,
        opacity: anim.interpolate({ inputRange: [0, 1], outputRange: [0.35, 1] }),
        transform: [{ translateX: anim.interpolate({ inputRange: [0, 1], outputRange: [40 * dir.current, 0] }) }],
      }}
    >
      {children}
    </Animated.View>
  )
}
