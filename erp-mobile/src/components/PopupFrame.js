import { KeyboardAvoidingView, Modal, Pressable, ScrollView, StyleSheet } from 'react-native'
import { useTheme } from '../theme'

// Frame shared by every popup. The app runs edge-to-edge, where Android does
// not shrink the screen for the keyboard, so the popup is lifted above the
// keyboard here (KeyboardAvoidingView) and its contents scroll when the space
// left is smaller than the card; the field being typed in stays in view.
export default function PopupFrame({ visible = true, onClose, maxWidth = 340, contentStyle, children }) {
  const theme = useTheme()
  const styles = makeStyles(theme)
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose} statusBarTranslucent navigationBarTranslucent>
      <KeyboardAvoidingView behavior="padding" style={styles.flex}>
        <Pressable style={styles.backdrop} onPress={onClose}>
          <Pressable style={[styles.card, { maxWidth }]} onPress={() => {}}>
            <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={[styles.content, contentStyle]}>
              {children}
            </ScrollView>
          </Pressable>
        </Pressable>
      </KeyboardAvoidingView>
    </Modal>
  )
}

function makeStyles(theme) {
  return StyleSheet.create({
    flex: { flex: 1 },
    backdrop: {
      flex: 1,
      backgroundColor: 'rgba(0,0,0,0.4)',
      alignItems: 'center',
      justifyContent: 'center',
      paddingHorizontal: 20,
      paddingVertical: 32,
    },
    card: {
      width: '100%',
      maxHeight: '100%',
      flexShrink: 1,
      backgroundColor: theme.cardBg,
      borderWidth: 1,
      borderColor: theme.border,
      borderRadius: 16,
    },
    content: { padding: 16, gap: 8 },
  })
}
