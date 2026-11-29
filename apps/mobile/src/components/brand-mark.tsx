import { StyleSheet, View } from 'react-native';
import Svg, { Circle, Defs, G, LinearGradient, Path, Rect, Stop } from 'react-native-svg';

import { Palette } from '@/constants/theme';

/**
 * The app's mark, "Route F" (PLACEHOLDER(D-02) until the logo is decided): the letter F drawn as a route,
 * from the start ring at its foot to the amber arrow. Same geometry as assets/brand/mark.svg, the app
 * icon and the website. Default: white tile for blue backgrounds; `inverted`: blue-to-aqua tile for white ones.
 */
export function BrandMark({ size = 56, inverted = false }: { size?: number; inverted?: boolean }) {
  const line = inverted ? '#FFFFFF' : Palette.brand600;
  const arrow = inverted ? '#FBBF24' : Palette.sun;
  return (
    <View style={[styles.tile, { width: size, height: size, borderRadius: size * 0.29 }]}>
      <Svg width={size} height={size} viewBox="0 0 48 48">
        <Defs>
          <LinearGradient id="fe-tile" x1="0" y1="0" x2="1" y2="1">
            <Stop offset="0" stopColor="#1640B8" />
            <Stop offset="0.55" stopColor="#1F5BF0" />
            <Stop offset="1" stopColor="#06B6D4" />
          </LinearGradient>
        </Defs>
        <Rect width={48} height={48} rx={14} fill={inverted ? 'url(#fe-tile)' : '#FFFFFF'} />
        <G fill="none" stroke={line} strokeWidth={4.8} strokeLinecap="round" strokeLinejoin="round">
          <Path d="M16.3 31.2V19.6a5.2 5.2 0 0 1 5.2-5.2h5.6" />
          <Path d="M16.3 24.8h8" />
        </G>
        <Path d="M27 9.8 34.4 14.4 27 19z" fill={arrow} stroke={arrow} strokeWidth={2.6} strokeLinejoin="round" />
        <Circle cx={16.3} cy={36} r={3.3} fill="none" stroke={line} strokeWidth={3} />
      </Svg>
    </View>
  );
}

const styles = StyleSheet.create({
  tile: {
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#0A1B4D',
    shadowOpacity: 0.22,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 8 },
    elevation: 6,
  },
});
