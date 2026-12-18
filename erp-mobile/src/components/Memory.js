import { useEffect, useState } from 'react'
import { ActivityIndicator, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native'
import Pressable from './Pressable'
import { pageTopPadding } from './PageHeader'
import PopupFrame from './PopupFrame'
import Icon from './Icon'
import { addNote, deleteNote, listNotes, updateNote } from '../db'
import { printNotes } from '../printer'
import { fmtClock, fmtDMY } from '../txn'
import { fonts, useTheme } from '../theme'
import { applyMultiply, findMultiply } from '../noteMath'
import Alert from '../alert'

// Memory: the shop's notes. "+ Add" (top) opens a popup to write a note and
// Save; each note shows when it was last updated and has Edit (same popup),
// Print (that note on the receipt printer) and Delete (with a warning).
export default function Memory({ onItems, onLiveBhav, onSettings }) {
  const theme = useTheme()
  const styles = makeStyles(theme)
  const [notes, setNotes] = useState(null)
  const [editing, setEditing] = useState(null) // null | { id?, text } — the popup
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const [printing, setPrinting] = useState(null) // { id, step: 'finding' | 'printing' }
  // caret in the note box, and the selection we push after "Multiply"
  const [caret, setCaret] = useState(null)
  const [forcedSel, setForcedSel] = useState(null)
  const hit = editing ? findMultiply(editing.text, caret) : null
  const multiply = () => {
    const next = applyMultiply(editing.text, hit)
    setEditing((e) => ({ ...e, text: next.text }))
    setCaret(next.caret)
    setForcedSel({ start: next.caret, end: next.caret })
    setTimeout(() => setForcedSel(null), 120) // let the user move the caret again
  }

  const load = () =>
    listNotes()
      .then(setNotes)
      .catch((e) => setError(String(e?.message || e)))
  useEffect(() => {
    load()
  }, [])

  const save = async () => {
    if (!editing.text.trim()) return setError('Write something first.')
    setError('')
    setSaving(true)
    try {
      if (editing.id) await updateNote(editing.id, editing.text)
      else await addNote(editing.text)
      setEditing(null)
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

  const print = async (note) => {
    try {
      await printNotes([note], (step) => setPrinting({ id: note.id, step }))
    } catch (e) {
      Alert.alert('Could not print', String(e?.message || e))
    } finally {
      setPrinting(null)
    }
  }

  return (
    <View style={styles.root}>
      <View style={styles.bar}>
        <Text style={styles.bigTitle}>Memory</Text>
        <Pressable
          style={styles.headBtn}
          onPress={() => {
            setError('')
            setCaret(null)
            setEditing({ text: '' })
          }}
          accessibilityLabel="Add a note"
        >
          <Icon name="plus" size={17} color={theme.heroAccent} strokeWidth={2.4} />
          <Text style={styles.headBtnText}>Add</Text>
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
        {onSettings && (
          <Pressable style={styles.chip} onPress={onSettings}>
            <Text style={styles.chipText}>Settings</Text>
          </Pressable>
        )}
      </View>
      {printing && (
        <View style={styles.printBanner}>
          <ActivityIndicator size="small" color={theme.accent} />
          <Text style={styles.printBannerText}>{printing.step === 'finding' ? 'Finding printer on this Wi-Fi…' : 'Printing…'}</Text>
        </View>
      )}

      <ScrollView contentContainerStyle={styles.body}>
        {!!error && !editing && <Text style={styles.error}>{error}</Text>}
        {notes === null ? (
          <Text style={styles.empty}>Loading…</Text>
        ) : notes.length === 0 ? (
          <Text style={styles.empty}>No notes yet. Tap + Add to write one.</Text>
        ) : (
          notes.map((n) => (
            <View style={styles.card} key={n.id}>
              <Text style={styles.date}>
                {fmtDMY(n.updatedAt)} · {fmtClock(n.updatedAt)}
              </Text>
              <Text style={styles.text} selectable>
                {n.text}
              </Text>
              <View style={styles.actions}>
                <Pressable
                  style={styles.actBtn}
                  onPress={() => {
                    setError('')
                    setCaret(null)
                    setEditing({ id: n.id, text: n.text })
                  }}
                  hitSlop={6}
                >
                  <Text style={styles.actText}>Edit</Text>
                </Pressable>
                <Pressable style={[styles.actBtn, printing && styles.disabled]} disabled={!!printing} onPress={() => print(n)} hitSlop={6}>
                  <Icon name="print" size={15} color={theme.ink} strokeWidth={2} />
                  <Text style={styles.actText}>{printing?.id === n.id ? '…' : 'Print'}</Text>
                </Pressable>
                <Pressable style={styles.deleteBtn} onPress={() => remove(n)} hitSlop={6}>
                  <Text style={styles.deleteText}>Delete</Text>
                </Pressable>
              </View>
            </View>
          ))
        )}
      </ScrollView>

      {editing && (
        <PopupFrame onClose={() => !saving && setEditing(null)} maxWidth={420} contentStyle={{ gap: 12 }}>
          <Text style={styles.popTitle}>{editing.id ? 'Edit note' : 'New note'}</Text>
          {/* "<number>*<number>" under the caret is highlighted; the Multiply chip
              writes "12,000 * 3 = 36,000" and moves to a new line. */}
          <View>
            {hit && (
              <Pressable style={styles.tip} onPress={multiply} accessibilityLabel={`Multiply ${hit.label}`}>
                <Text style={styles.tipText}>
                  Multiply <Text style={styles.tipSum}>{hit.label}</Text>
                </Text>
              </Pressable>
            )}
            <TextInput
              style={styles.box}
              placeholder="Write a note…"
              placeholderTextColor={theme.inkSoft}
              onChangeText={(text) => {
                setForcedSel(null)
                setEditing((e) => ({ ...e, text }))
              }}
              onSelectionChange={(e) => {
                const { start, end } = e.nativeEvent.selection
                setCaret(start === end ? start : null)
              }}
              selection={forcedSel || undefined}
              multiline
              autoFocus
              textAlignVertical="top"
            >
              {hit ? (
                <Text>
                  {editing.text.slice(0, hit.start)}
                  <Text style={styles.mark}>{editing.text.slice(hit.start, hit.end)}</Text>
                  {editing.text.slice(hit.end)}
                </Text>
              ) : (
                <Text>{editing.text}</Text>
              )}
            </TextInput>
          </View>
          {!!error && <Text style={styles.error}>{error}</Text>}
          <View style={styles.popActions}>
            <Pressable style={styles.cancelBtn} onPress={() => setEditing(null)} disabled={saving}>
              <Text style={styles.cancelText}>Cancel</Text>
            </Pressable>
            <Pressable style={[styles.saveBtn, saving && styles.disabled]} onPress={save} disabled={saving}>
              <Text style={styles.primaryText}>{saving ? 'SAVING…' : 'SAVE'}</Text>
            </Pressable>
          </View>
        </PopupFrame>
      )}
    </View>
  )
}

function makeStyles(theme) {
  return StyleSheet.create({
    root: { flex: 1, backgroundColor: theme.bg, paddingTop: pageTopPadding },
    bigTitle: { flex: 1, fontFamily: fonts.display, fontSize: 25, color: theme.ink },
    headBtn: { flexDirection: 'row', alignItems: 'center', gap: 6, borderRadius: 999, minHeight: 40, paddingHorizontal: 16, backgroundColor: theme.hero },
    headBtnText: { color: theme.heroInk, fontSize: 14, fontWeight: '700' },
    popTitle: { fontFamily: fonts.display, fontSize: 19, color: theme.ink },
    popActions: { flexDirection: 'row', gap: 10 },
    cancelBtn: { borderWidth: 1, borderColor: theme.borderStrong, borderRadius: 12, paddingVertical: 13, paddingHorizontal: 18, alignItems: 'center' },
    cancelText: { fontSize: 14, fontWeight: '700', color: theme.ink },
    saveBtn: { flex: 1, backgroundColor: theme.accent, borderRadius: 12, paddingVertical: 13, alignItems: 'center' },
    actBtn: { flexDirection: 'row', alignItems: 'center', gap: 5, borderWidth: 1, borderColor: theme.borderStrong, borderRadius: 10, paddingVertical: 6, paddingHorizontal: 14 },
    actText: { fontSize: 13, fontWeight: '700', color: theme.ink },
    chips: { flexDirection: 'row', gap: 8, paddingHorizontal: 16, paddingBottom: 4 },
    chip: { minHeight: 36, paddingHorizontal: 14, borderRadius: 999, borderWidth: 1, borderColor: theme.border, backgroundColor: theme.cardBg, justifyContent: 'center' },
    chipOn: { backgroundColor: theme.hero, borderColor: theme.hero },
    chipText: { fontSize: 13, color: theme.ink },
    chipTextOn: { color: theme.heroInk, fontWeight: '700' },
    bar: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 16, paddingTop: 14, paddingBottom: 10 },
    barTitle: { flex: 1 },
    primaryText: { fontSize: 13, fontWeight: '700', letterSpacing: 0.5, color: theme.accentInk },
    printBanner: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 16, paddingVertical: 10, backgroundColor: theme.chipBg, borderBottomWidth: 1, borderColor: theme.border },
    printBannerText: { fontSize: 14, color: theme.ink },
    disabled: { opacity: 0.5 },
    body: { padding: 16, gap: 12, paddingBottom: 40 },
    box: {
      minHeight: 140,
      backgroundColor: theme.cardBg,
      borderWidth: 1,
      borderColor: theme.borderStrong,
      borderRadius: 10,
      paddingHorizontal: 14,
      paddingVertical: 10,
      fontSize: 16,
      color: theme.ink,
    },
    error: { fontSize: 13, color: theme.danger },
    mark: { backgroundColor: theme.hero, color: theme.heroInk },
    tip: { alignSelf: 'flex-start', backgroundColor: theme.ink, borderRadius: 8, paddingVertical: 6, paddingHorizontal: 12, marginBottom: 6 },
    tipText: { color: theme.bg, fontSize: 13, fontWeight: '700' },
    tipSum: { fontWeight: '400' },
    empty: { textAlign: 'center', color: theme.inkSoft, paddingVertical: 30 },
    card: { backgroundColor: theme.cardBg, borderWidth: 1, borderColor: theme.border, borderRadius: 12, padding: 14, gap: 8 },
    date: { fontSize: 12, color: theme.inkSoft },
    text: { fontSize: 15, color: theme.ink },
    actions: { flexDirection: 'row', justifyContent: 'flex-end', gap: 8, borderTopWidth: 1, borderColor: theme.border, paddingTop: 8 },
    deleteBtn: { borderWidth: 1, borderColor: theme.danger, borderRadius: 10, paddingVertical: 6, paddingHorizontal: 16 },
    deleteText: { fontSize: 13, fontWeight: '700', color: theme.danger },
  })
}
