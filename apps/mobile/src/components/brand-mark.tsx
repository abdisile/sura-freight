import { StyleSheet, View } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';

import { Palette } from '@/constants/theme';

/**
 * The app's mark: a rounded tile with the truck from assets/brand/mark.svg (PLACEHOLDER(D-02) until a
 * logo is chosen; the same drawing as the app icon and the website header).
 */
export function BrandMark({ size = 56, inverted = false }: { size?: number; inverted?: boolean }) {
  const glyph = inverted ? '#FFFFFF' : Palette.brand600;
  return (
    <View
      style={[
        styles.tile,
        { width: size, height: size, borderRadius: size * 0.3, backgroundColor: inverted ? Palette.brand600 : '#FFFFFF' },
      ]}
    >
      <Svg width={size * 0.6} height={size * 0.6} viewBox="0 0 24 24" fill="none">
        <Path d="M3 7h11v9H3zM14 10h4l3 3v3h-7z" stroke={glyph} strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" />
        <Circle cx={7} cy={17.5} r={1.8} fill={glyph} />
        <Circle cx={17} cy={17.5} r={1.8} fill={glyph} />
      </Svg>
    </View>
  );
}

const styles = StyleSheet.create({
  tile: {
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOpacity: 0.18,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 8 },
    elevation: 6,
  },
});
