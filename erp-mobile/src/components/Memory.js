import { useEffect, useState } from 'react'
import { ActivityIndicator, Alert, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native'
import KeyboardScreen from './KeyboardScreen'
import { pageTopPadding } from './PageHeader'
import Icon from './Icon'
import { addNote, deleteNote, listNotes } from '../db'
import { printNotes } from '../printer'
import { fmtClock, fmtDMY } from '../txn'
import { fonts, useTheme } from '../theme'

// Memory: the shop's notes. Write in the box and Add; each note can be deleted
// (with a warning); Print sends all notes to the receipt printer.
export default function Memory({ onItems, onLiveBhav }) {
  const theme = useTheme()
  const styles = makeStyles(theme)
  const [notes, setNotes] = useState(null)
  const [text, setText] = useState('')
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const [printStep, setPrintStep] = useState('') // '' | 'finding' | 'printing' | 'done'

  const load = () =>
    listNotes()
      .then(setNotes)
      .catch((e) => setError(String(e?.message || e)))
  useEffect(() => {
    load()
  }, [])

  const add = async () => {
    if (!text.trim()) return setError('Write something first.')
    setError('')
    setSaving(true)
    try {
      await addNote(text)
      setText('')
      await load()
    } catch (e) {
      setError(String(e?.message || e))
    } finally {
      setSaving(false)
    }
  }

  const remove = (note) =>
    Alert.alert(
      'Delete note?',
      `${note.text.length > 120 ? `${note.text.slice(0, 120)}…` : note.text}\n\nWarning: it will be removed from Memory. This cannot be undone.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: () =>
            deleteNote(note.id)
              .then(load)
              .catch((e) => setError(String(e?.message || e))),
        },
      ]
    )

  const printing = printStep === 'finding' || printStep === 'printing'
  const print = async () => {
    try {
      await printNotes(notes, setPrintStep)
      setPrintStep('done')
      setTimeout(() => setPrintStep((s) => (s === 'done' ? '' : s)), 3000)
    } catch (e) {
      setPrintStep('')
      Alert.alert('Could not print', String(e?.message || e))
    }
  }
  const noPrint = printing || !notes?.length

  return (
    <View style={styles.root}>
      <View style={styles.bar}>
        <Text style={styles.bigTitle}>Memory</Text>
        <Pressable style={[styles.printBtn, noPrint && styles.disabled]} disabled={noPrint} onPress={print} accessibilityLabel="Print all notes">
          <Icon name="print" size={17} color={theme.brassBright} strokeWidth={2} />
          <Text style={styles.printBtnText}>{printing ? '…' : printStep === 'done' ? 'Printed' : 'Print all'}</Text>
        </Pressable>
      </View>
      <View style={styles.chips}>
        <View style={[styles.chip, styles.chipOn]}>
          <Text style={[styles.chipText, styles.chipTextOn]}>Notes</Text>
        </View>
        {onItems && (
          <Pressable style={styles.chip} onPress={onItems}>
            <Text style={styles.chipText}>Items</Text>
          </Pressable>
        )}
        {onLiveBhav && (
          <Pressable style={styles.chip} onPress={onLiveBhav}>
            <Text style={styles.chipText}>Live bhav</Text>
          </Pressable>
        )}
      </View>
      {printing && (
        <View style={styles.printBanner}>
          <ActivityIndicator size="small" color={theme.accent} />
          <Text style={styles.printBannerText}>{printStep === 'finding' ? 'Finding printer on this Wi-Fi…' : 'Printing…'}</Text>
        </View>
      )}

      <KeyboardScreen>
        <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
          <TextInput
            style={styles.box}
            placeholder="Write a note…"
            placeholderTextColor={theme.inkSoft}
            value={text}
            onChangeText={setText}
            multiline
            textAlignVertical="top"
          />
          <Pressable style={[styles.addBtn, saving && styles.disabled]} onPress={add} disabled={saving}>
            <Text style={styles.primaryText}>{saving ? 'ADDING…' : 'ADD'}</Text>
          </Pressable>
          {!!error && <Text style={styles.error}>{error}</Text>}

          {notes === null ? (
            <Text style={styles.empty}>Loading…</Text>
          ) : notes.length === 0 ? (
            <Text style={styles.empty}>No notes yet. Write one above and tap Add.</Text>
          ) : (
            notes.map((n) => (
              <View style={styles.card} key={n.id}>
                <Text style={styles.date}>
                  {fmtDMY(n.createdAt)} · {fmtClock(n.createdAt)}
                </Text>
                <Text style={styles.text} selectable>
                  {n.text}
                </Text>
                <View style={styles.actions}>
                  <Pressable style={styles.deleteBtn} onPress={() => remove(n)} hitSlop={6}>
                    <Text style={styles.deleteText}>Delete</Text>
                  </Pressable>
                </View>
              </View>
            ))
          )}
        </ScrollView>
      </KeyboardScreen>
    </View>
  )
}

function makeStyles(theme) {
  return StyleSheet.create({
    root: { flex: 1, backgroundColor: theme.bg, paddingTop: pageTopPadding },
    bigTitle: { flex: 1, fontFamily: fonts.display, fontSize: 25, color: theme.ink },
    printBtnText: { color: theme.heroInk, fontSize: 14, fontWeight: '700' },
    chips: { flexDirection: 'row', gap: 8, paddingHorizontal: 16, paddingBottom: 4 },
    chip: { minHeight: 36, paddingHorizontal: 14, borderRadius: 999, borderWidth: 1, borderColor: theme.border, backgroundColor: theme.cardBg, justifyContent: 'center' },
    chipOn: { backgroundColor: theme.hero, borderColor: theme.hero },
    chipText: { fontSize: 13, color: theme.ink },
    chipTextOn: { color: theme.heroInk, fontWeight: '700' },
    bar: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 16, paddingTop: 14, paddingBottom: 10 },
    barTitle: { flex: 1 },
    printBtn: { flexDirection: 'row', alignItems: 'center', gap: 6, borderRadius: 999, minHeight: 40, paddingHorizontal: 14, backgroundColor: theme.hero },
    primaryText: { fontSize: 13, fontWeight: '700', letterSpacing: 0.5, color: theme.accentInk },
    printBanner: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 16, paddingVertical: 10, backgroundColor: theme.chipBg, borderBottomWidth: 1, borderColor: theme.border },
    printBannerText: { fontSize: 14, color: theme.ink },
    disabled: { opacity: 0.5 },
    body: { padding: 16, gap: 12, paddingBottom: 40 },
    box: {
      minHeight: 96,
      backgroundColor: theme.cardBg,
      borderWidth: 1,
      borderColor: theme.borderStrong,
      borderRadius: 10,
      paddingHorizontal: 14,
      paddingVertical: 10,
      fontSize: 16,
      color: theme.ink,
    },
    addBtn: { backgroundColor: theme.accent, borderRadius: 12, paddingVertical: 14, alignItems: 'center' },
    error: { fontSize: 13, color: theme.danger },
    empty: { textAlign: 'center', color: theme.inkSoft, paddingVertical: 30 },
    card: { backgroundColor: theme.cardBg, borderWidth: 1, borderColor: theme.border, borderRadius: 12, padding: 14, gap: 8 },
    date: { fontSize: 12, color: theme.inkSoft },
    text: { fontSize: 15, color: theme.ink },
    actions: { flexDirection: 'row', justifyContent: 'flex-end', borderTopWidth: 1, borderColor: theme.border, paddingTop: 8 },
    deleteBtn: { borderWidth: 1, borderColor: theme.danger, borderRadius: 10, paddingVertical: 6, paddingHorizontal: 16 },
    deleteText: { fontSize: 13, fontWeight: '700', color: theme.danger },
  })
}
