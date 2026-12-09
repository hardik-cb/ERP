import { StyleSheet, Text, TextInput, View } from 'react-native'
import Pressable from './Pressable'
import { groupIN, ungroup } from '../calc'
import { useTheme } from '../theme'
import useLiveBhav from '../useLiveBhav'

// Bhav (Rs per kg) entry used by the Pase, Metal and Transaction popups: the live
// bhav (Silver 99.99 ask) on top, the field you type in, and a button right of
// it that copies the live bhav into the field. Numbers show Indian commas.
export default function RateField({ value, onChange }) {
  const theme = useTheme()
  const styles = makeStyles(theme)
  const live = useLiveBhav()
  const dot = live.rate ? (live.status === 'live' ? theme.live : theme.naam) : theme.inkSoft
  return (
    <>
      <View style={styles.live}>
        <View style={[styles.dot, { backgroundColor: dot }]} />
        <Text style={styles.liveLabel}>LIVE</Text>
        <Text style={styles.liveValue}>{live.rate ? groupIN(live.rate) : '—'}</Text>
        <Text style={styles.liveNote}>
          {live.rate ? (live.status === 'live' ? 'Silver 99.99' : 'Silver 99.99 · delayed') : 'connecting…'}
        </Text>
      </View>
      <View style={styles.row}>
        <TextInput
          style={styles.input}
          keyboardType="numeric"
          placeholder="Bhav (Rs/kg)"
          placeholderTextColor={theme.inkSoft}
          value={groupIN(value)}
          onChangeText={(t) => onChange(ungroup(t))}
        />
        <Pressable
          style={[styles.copy, !live.rate && styles.copyOff]}
          disabled={!live.rate}
          onPress={() => onChange(String(live.rate))}
        >
          <Text style={styles.copyText}>Use live</Text>
        </Pressable>
      </View>
    </>
  )
}

function makeStyles(theme) {
  return StyleSheet.create({
    live: { flexDirection: 'row', alignItems: 'center', gap: 6 },
    dot: { width: 8, height: 8, borderRadius: 4 },
    liveLabel: { fontSize: 12, color: theme.inkSoft },
    liveValue: { fontSize: 14, fontWeight: '700', color: theme.ink },
    liveNote: { marginLeft: 'auto', fontSize: 11, color: theme.inkSoft },
    row: { flexDirection: 'row', gap: 8, alignItems: 'stretch' },
    input: {
      flex: 1,
      borderWidth: 1,
      borderColor: theme.borderStrong,
      borderRadius: 8,
      paddingVertical: 7,
      paddingHorizontal: 10,
      fontSize: 14,
      color: theme.ink,
    },
    copy: { justifyContent: 'center', borderWidth: 1, borderColor: theme.accent, borderRadius: 8, paddingHorizontal: 12 },
    copyOff: { opacity: 0.4 },
    copyText: { fontSize: 13, fontWeight: '600', color: theme.accent },
  })
}
