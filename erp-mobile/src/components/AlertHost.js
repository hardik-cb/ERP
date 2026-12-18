import { useEffect, useState } from 'react'
import { Modal, Pressable as RNPressable, ScrollView, StyleSheet, Text, View } from 'react-native'
import Pressable from './Pressable'
import { setAlertHost } from '../alert'
import { fonts, useTheme } from '../theme'

// Draws every Alert.alert (src/alert.js) as a card like the web's ConfirmHost:
// title, message, and the buttons side by side (stacked when there are three).
// Button styles: 'cancel' = outlined, 'destructive' = red, otherwise the primary
// colour. Tapping outside or Android's back button counts as the cancel button,
// unless the alert was opened with { cancelable: false }.
export default function AlertHost() {
  const theme = useTheme()
  const styles = makeStyles(theme)
  const [queue, setQueue] = useState([])

  useEffect(() => {
    setAlertHost((req) => setQueue((q) => [...q, req]))
    return () => setAlertHost(null)
  }, [])

  const req = queue[0]
  if (!req) return null

  const buttons = req.buttons && req.buttons.length ? req.buttons : [{ text: 'OK' }]
  // Closes this alert first, then runs the button's action (which may open another).
  const answer = (button) => {
    setQueue((q) => q.slice(1))
    if (button?.onPress) setTimeout(button.onPress, 0)
    else if (!button && req.options.onDismiss) setTimeout(req.options.onDismiss, 0)
  }
  const dismiss = () => {
    if (req.options.cancelable === false) return
    const cancel = buttons.find((b) => b.style === 'cancel')
    answer(cancel || null)
  }
  const stacked = buttons.length > 2

  return (
    <Modal visible transparent animationType="fade" onRequestClose={dismiss} statusBarTranslucent navigationBarTranslucent>
      <RNPressable style={styles.backdrop} onPress={dismiss}>
        <RNPressable style={styles.card} onPress={() => {}}>
          <ScrollView style={styles.scroll} contentContainerStyle={styles.body}>
            {!!req.title && <Text style={styles.title}>{req.title}</Text>}
            {!!req.message && <Text style={styles.message}>{req.message}</Text>}
          </ScrollView>
          <View style={[styles.actions, stacked && styles.actionsStacked]}>
            {buttons.map((b, i) => {
              const kind = b.style === 'cancel' ? 'ghost' : b.style === 'destructive' ? 'danger' : 'primary'
              return (
                <Pressable key={i} style={[styles.btn, !stacked && styles.btnFlex, styles[kind]]} onPress={() => answer(b)}>
                  <Text style={[styles.btnText, styles[`${kind}Text`]]} numberOfLines={2}>
                    {b.text ?? 'OK'}
                  </Text>
                </Pressable>
              )
            })}
          </View>
        </RNPressable>
      </RNPressable>
    </Modal>
  )
}

function makeStyles(theme) {
  return StyleSheet.create({
    backdrop: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 20, backgroundColor: 'rgba(22, 24, 29, 0.55)' },
    card: {
      width: '100%',
      maxWidth: 380,
      maxHeight: '85%',
      padding: 20,
      borderRadius: 18,
      backgroundColor: theme.cardBg,
      borderWidth: 1,
      borderColor: theme.border,
      gap: 10,
      elevation: 12,
    },
    scroll: { flexGrow: 0 },
    body: { gap: 10 },
    title: { fontFamily: fonts.display, fontSize: 18, color: theme.ink },
    message: { fontSize: 14, lineHeight: 20, color: theme.inkSoft },
    actions: { flexDirection: 'row', gap: 10, marginTop: 8 },
    actionsStacked: { flexDirection: 'column' },
    btn: { minHeight: 46, borderRadius: 12, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 12 },
    btnFlex: { flex: 1 },
    btnText: { fontSize: 14, fontWeight: '700', textAlign: 'center' },
    ghost: { borderWidth: 1, borderColor: theme.borderStrong, backgroundColor: theme.cardBg },
    ghostText: { color: theme.ink },
    danger: { backgroundColor: theme.danger },
    dangerText: { color: '#FFFFFF' },
    primary: { backgroundColor: theme.accent },
    primaryText: { color: theme.accentInk },
  })
}
