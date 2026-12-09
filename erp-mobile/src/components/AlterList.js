import { useMemo, useState } from 'react'
import { FlatList, StyleSheet, Text, TextInput, View } from 'react-native'
import Pressable from './Pressable'
import Icon from './Icon'
import { pageTopPadding } from './PageHeader'
import { fonts, useTheme } from '../theme'

const initials = (name) =>
  String(name)
    .split(/\s+/)
    .filter((w) => /[A-Za-z0-9ऀ-ॿ]/.test(w))
    .slice(0, 2)
    .map((w) => w[0].toUpperCase())
    .join('') || '?'

// Parties tab: Parties / Items switch, search, the full list and an Add button.
// rows: [{ id, name, description, right: [{ text, tone }] }] — tone is a theme
// colour name (naam, jama, inkSoft, ink).
export default function AlterList({ segment, onSwitch, title, searchPlaceholder, rows, loaded, addLabel, emptyText, onAdd, onOpen }) {
  const theme = useTheme()
  const styles = makeStyles(theme)
  const [query, setQuery] = useState('')

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase()
    return q ? rows.filter((r) => r.name.toLowerCase().includes(q)) : rows
  }, [rows, query])

  return (
    <View style={styles.root}>
      <View style={styles.header}>
        <Text style={styles.title}>{title}</Text>
        <Pressable style={styles.addBtn} onPress={onAdd}>
          <Icon name="plus" size={16} color={theme.heroAccent} strokeWidth={2.4} />
          <Text style={styles.addText}>{addLabel}</Text>
        </Pressable>
      </View>
      <View style={styles.controls}>
        <View style={styles.segment} accessibilityRole="tablist">
          {[
            ['parties', 'Parties'],
            ['items', 'Items'],
          ].map(([key, label]) => (
            <Pressable
              key={key}
              style={[styles.segBtn, segment === key && styles.segOn]}
              onPress={() => segment !== key && onSwitch()}
              accessibilityRole="tab"
              accessibilityState={{ selected: segment === key }}
            >
              <Text style={[styles.segText, segment === key && styles.segTextOn]}>
                {label}
                {segment === key && loaded ? ` · ${rows.length}` : ''}
              </Text>
            </Pressable>
          ))}
        </View>
        <View style={styles.searchBox}>
          <Icon name="search" size={18} color={theme.inkSoft} />
          <TextInput style={styles.search} placeholder={searchPlaceholder} placeholderTextColor={theme.inkSoft} value={query} onChangeText={setQuery} />
        </View>
      </View>
      <FlatList
        data={shown}
        keyExtractor={(r) => r.id}
        contentContainerStyle={styles.list}
        keyboardShouldPersistTaps="handled"
        ListEmptyComponent={loaded ? <Text style={styles.empty}>{rows.length === 0 ? emptyText : 'No match.'}</Text> : null}
        renderItem={({ item: r, index }) => (
          <Pressable style={[styles.row, index === 0 && styles.rowFirst, index === shown.length - 1 && styles.rowLast]} onPress={() => onOpen(r)}>
            <View style={styles.avatar}>
              <Text style={styles.avatarText}>{initials(r.name)}</Text>
            </View>
            <View style={styles.flex}>
              <Text style={styles.name} numberOfLines={1}>
                {r.name}
              </Text>
              {!!r.description && (
                <Text style={styles.sub} numberOfLines={1}>
                  {r.description}
                </Text>
              )}
            </View>
            <View style={styles.right}>
              {(r.right || []).map((m, i) => (
                <Text key={i} style={[i === 0 ? styles.rightMain : styles.rightSub, { color: theme[m.tone] || theme.inkSoft }]}>
                  {m.text}
                </Text>
              ))}
            </View>
          </Pressable>
        )}
      />
    </View>
  )
}

function makeStyles(theme) {
  return StyleSheet.create({
    root: { flex: 1, backgroundColor: theme.bg, paddingTop: pageTopPadding },
    flex: { flex: 1 },
    header: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 16, paddingTop: 14, paddingBottom: 10 },
    title: { flex: 1, fontFamily: fonts.display, fontSize: 25, color: theme.ink },
    addBtn: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 40, paddingHorizontal: 14, borderRadius: 999, backgroundColor: theme.hero },
    addText: { color: theme.heroInk, fontSize: 14, fontWeight: '700' },
    controls: { paddingHorizontal: 16, gap: 10 },
    segment: { flexDirection: 'row', backgroundColor: theme.border, borderRadius: 12, padding: 3 },
    segBtn: { flex: 1, minHeight: 38, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
    segOn: { backgroundColor: theme.cardBg, elevation: 1 },
    segText: { fontSize: 14, color: theme.inkSoft },
    segTextOn: { color: theme.ink, fontWeight: '700' },
    searchBox: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: theme.cardBg, borderWidth: 1, borderColor: theme.border, borderRadius: 14, paddingHorizontal: 14, minHeight: 46 },
    search: { flex: 1, fontSize: 15, color: theme.ink, paddingVertical: 8 },
    list: { padding: 16, paddingTop: 12, paddingBottom: 24 },
    empty: { textAlign: 'center', color: theme.inkSoft, paddingVertical: 48 },
    row: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: theme.cardBg, paddingHorizontal: 14, paddingVertical: 12, borderTopWidth: 1, borderColor: theme.bg },
    rowFirst: { borderTopLeftRadius: 16, borderTopRightRadius: 16, borderTopWidth: 0 },
    rowLast: { borderBottomLeftRadius: 16, borderBottomRightRadius: 16 },
    avatar: { width: 40, height: 40, borderRadius: 20, backgroundColor: theme.brassSoft, alignItems: 'center', justifyContent: 'center' },
    avatarText: { fontSize: 13, fontWeight: '800', color: theme.brass },
    name: { fontSize: 15, fontWeight: '700', color: theme.ink },
    sub: { fontSize: 12, color: theme.inkSoft, marginTop: 1 },
    right: { alignItems: 'flex-end', gap: 1 },
    rightMain: { fontSize: 14, fontWeight: '700' },
    rightSub: { fontSize: 12 },
  })
}
