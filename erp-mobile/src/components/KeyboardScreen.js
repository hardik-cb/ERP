import { KeyboardAvoidingView, StyleSheet } from 'react-native'

// Wraps a scrolling form screen. The app runs edge-to-edge, where Android does
// not shrink the screen for the keyboard, so this pads the bottom by the
// keyboard's height; the ScrollView inside then keeps the focused field visible.
export default function KeyboardScreen({ children }) {
  return (
    <KeyboardAvoidingView behavior="padding" style={styles.flex}>
      {children}
    </KeyboardAvoidingView>
  )
}

const styles = StyleSheet.create({ flex: { flex: 1 } })
