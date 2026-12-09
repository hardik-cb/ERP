import { Platform, StatusBar, StyleSheet, Text, View } from 'react-native'
import Pressable from './Pressable'
import Icon from './Icon'
import { fonts, useTheme } from '../theme'

// Sub-screen header: back chevron + title (and an optional subtitle) on the page background.
export default function PageHeader({ title, subtitle, onBack }) {
  const theme = useTheme()
  const styles = makeStyles(theme)
  return (
    <View style={styles.header}>
      <Pressable style={styles.back} hitSlop={6} onPress={onBack} accessibilityRole="button" accessibilityLabel="Back">
        <Icon name="chevronLeft" size={23} color={theme.ink} strokeWidth={2.1} />
      </Pressable>
      <View style={styles.titles}>
        <Text style={styles.title} numberOfLines={1}>
          {title}
        </Text>
        {!!subtitle && (
          <Text style={styles.subtitle} numberOfLines={1}>
            {subtitle}
          </Text>
        )}
      </View>
    </View>
  )
}

function makeStyles(theme) {
  return StyleSheet.create({
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      paddingHorizontal: 8,
      paddingVertical: 8,
      backgroundColor: theme.bg,
    },
    back: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
    titles: { flex: 1 },
    title: { fontFamily: fonts.display, fontSize: 20, color: theme.ink },
    subtitle: { fontSize: 12, color: theme.inkSoft },
  })
}

// Screens that use PageHeader sit below the Android status bar.
export const pageTopPadding = Platform.OS === 'android' ? StatusBar.currentHeight : 0
