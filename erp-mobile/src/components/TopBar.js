import { useState } from 'react'
import { StyleSheet, Text, View } from 'react-native'
import Pressable from './Pressable'
import Icon from './Icon'
import DateTimePicker from '@react-native-community/datetimepicker'
import { fonts, useTheme } from '../theme'

function formatDateDMY(d) {
  const dd = String(d.getDate()).padStart(2, '0')
  const mm = String(d.getMonth() + 1).padStart(2, '0')
  const yyyy = d.getFullYear()
  return `${dd}/${mm}/${yyyy}`
}

function formatTime12h(d) {
  let h = d.getHours()
  const m = d.getMinutes()
  const ampm = h >= 12 ? 'PM' : 'AM'
  h = h % 12 || 12
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')} ${ampm}`
}

export default function TopBar({ title = 'Sale', readOnly, onBack, onPrint, invoiceNo, date, onDateChange, time, onTimeChange }) {
  const theme = useTheme()
  const [showDate, setShowDate] = useState(false)
  const [showTime, setShowTime] = useState(false)
  const styles = makeStyles(theme)

  return (
    <View style={styles.topbar}>
      <View style={styles.header}>
        <Pressable style={styles.iconBtn} hitSlop={8} onPress={onBack}>
          <Icon name="chevronLeft" size={23} color={theme.ink} strokeWidth={2.1} />
        </Pressable>
        <View style={styles.titles}>
          <Text style={styles.title}>{title} #{invoiceNo}</Text>
          <Text style={styles.subtitle}>{readOnly ? 'Saved bill' : 'Fill items, then save'}</Text>
        </View>
        <View style={styles.headerActions}>
          {onPrint && (
            <Pressable style={styles.printBtn} hitSlop={8} onPress={onPrint} accessibilityLabel="Bill preview and print">
              <Icon name="print" size={18} color={theme.heroAccent} strokeWidth={2} />
              <Text style={styles.printText}>Bill</Text>
            </Pressable>
          )}
        </View>
      </View>

      <View style={styles.info}>
        <View style={styles.field}>
          <Text style={styles.fieldLabel}>Invoice No.</Text>
          <View style={styles.fieldValueRow}>
            <Text style={styles.fieldValue}>{invoiceNo}</Text>
            <Icon name="chevronDown" size={14} color={theme.inkSoft} style={styles.chevron} />
          </View>
        </View>

        <View style={styles.divider} />

        <View style={styles.field}>
          <Text style={styles.fieldLabel}>Date</Text>
          <Pressable style={styles.fieldValueRow} onPress={() => setShowDate(true)} disabled={readOnly}>
            <Text style={styles.fieldValue}>{formatDateDMY(date)}</Text>
            <Icon name="chevronDown" size={14} color={theme.inkSoft} style={styles.chevron} />
          </Pressable>
        </View>

        <View style={styles.divider} />

        <View style={styles.field}>
          <Text style={styles.fieldLabel}>Time</Text>
          <Pressable style={styles.fieldValueRow} onPress={() => setShowTime(true)} disabled={readOnly}>
            <Text style={styles.fieldValue}>{formatTime12h(time)}</Text>
            <Icon name="chevronDown" size={14} color={theme.inkSoft} style={styles.chevron} />
          </Pressable>
        </View>
      </View>

      {showDate && (
        <DateTimePicker
          value={date}
          mode="date"
          display="default"
          onChange={(event, selected) => {
            setShowDate(false)
            if (event.type === 'set' && selected) onDateChange(selected)
          }}
        />
      )}

      {showTime && (
        <DateTimePicker
          value={time}
          mode="time"
          display="default"
          onChange={(event, selected) => {
            setShowTime(false)
            if (event.type === 'set' && selected) onTimeChange(selected)
          }}
        />
      )}
    </View>
  )
}

function makeStyles(theme) {
  return StyleSheet.create({
    topbar: { backgroundColor: theme.bg },
    header: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 8, paddingTop: 8 },
    titles: { flex: 1 },
    title: { fontFamily: fonts.display, fontSize: 20, color: theme.ink },
    subtitle: { fontSize: 12, color: theme.inkSoft },
    headerActions: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingRight: 8 },
    iconBtn: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center', borderRadius: 22 },
    printBtn: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 40, paddingHorizontal: 14, borderRadius: 999, backgroundColor: theme.hero },
    printText: { color: theme.heroInk, fontSize: 14, fontWeight: '700' },
    iconText: { fontSize: 18, color: theme.ink },
    info: { flexDirection: 'row', alignItems: 'stretch', gap: 8, paddingHorizontal: 16, paddingTop: 6, paddingBottom: 4 },
    field: { gap: 2, backgroundColor: theme.cardBg, borderWidth: 1, borderColor: theme.border, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 6 },
    fieldLabel: { fontSize: 11, color: theme.inkSoft },
    fieldValueRow: { flexDirection: 'row', alignItems: 'center' },
    fieldValue: { fontSize: 15, fontWeight: '700', color: theme.ink },
    chevron: { marginLeft: 4 },
    divider: { width: 0 },
  })
}
