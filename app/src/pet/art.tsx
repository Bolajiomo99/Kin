// Hand-drawn little pictures for the Moon Garden: the garden itself, Den decor and Kin's snacks.
// Plain SVG, so they stay sharp on every phone and follow day and night.
import { memo } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Circle, Defs, Ellipse, G, LinearGradient, Path, RadialGradient, Rect, Stop } from 'react-native-svg';
import type { DecorId, Sky } from './garden';
import type { Food } from './engine';

const SKIES: Record<Sky, [string, string, string]> = {
  night: ['#120F2A', '#2A1F5E', '#4A2E7A'],
  dusk: ['#3B2A6E', '#B5578A', '#FFB27A'],
  dawn: ['#6A7FD0', '#F6A9B8', '#FFE2B8'],
  day: ['#7CC6F2', '#BFE6FA', '#FFF3DC'],
};
const HILLS: Record<Sky, [string, string, string]> = {
  night: ['#2B3A6B', '#1F5A55', '#16443F'],
  dusk: ['#5A4A8A', '#3F7A5E', '#2F6449'],
  dawn: ['#9CB8D8', '#7FC28E', '#5FAE73'],
  day: ['#A9D8B0', '#7CC68A', '#5DB36F'],
};

// Fixed, so the stars do not jump around between renders.
const STARS = Array.from({ length: 46 }, (_, i) => ({ x: (i * 97) % 360, y: (i * 53) % 400, r: 0.8 + ((i * 7) % 10) / 6, o: 0.35 + ((i * 13) % 10) / 16 }));
const FIREFLIES = [
  [36, 470], [94, 476], [70, 414], [150, 520], [300, 470], [230, 420], [330, 560],
];

/** The whole garden behind Kin. The sky follows the time of day. */
export const GardenScene = memo(function GardenScene({ sky, dim = false }: { sky: Sky; dim?: boolean }) {
  const [a, b, c] = SKIES[sky];
  const [h1, h2, h3] = HILLS[sky];
  const night = sky === 'night' || sky === 'dusk';
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      <Svg width="100%" height="100%" viewBox="0 0 360 780" preserveAspectRatio="xMidYMax slice">
        <Defs>
          <LinearGradient id="sky" x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor={a} />
            <Stop offset="0.55" stopColor={b} />
            <Stop offset="1" stopColor={c} />
          </LinearGradient>
          <RadialGradient id="orb" cx="0.5" cy="0.5" r="0.5">
            <Stop offset="0" stopColor={night ? '#FFE9A8' : '#FFE07A'} stopOpacity={0.55} />
            <Stop offset="1" stopColor={night ? '#FFE9A8' : '#FFE07A'} stopOpacity={0} />
          </RadialGradient>
          <LinearGradient id="ground" x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor={h3} />
            <Stop offset="1" stopColor={night ? '#0E2C2A' : '#4C9E5E'} />
          </LinearGradient>
        </Defs>
        <Rect x="0" y="0" width="360" height="780" fill="url(#sky)" />
        {night ? STARS.map((s, i) => <Circle key={i} cx={s.x} cy={s.y} r={s.r} fill="#FFF6E6" opacity={s.o} />) : null}
        <Circle cx="282" cy="118" r="80" fill="url(#orb)" />
        {night ? (
          <G>
            <Circle cx="282" cy="118" r="32" fill="#FFF1C9" />
            <Circle cx="272" cy="110" r="6" fill="#F2DFA8" />
            <Circle cx="292" cy="128" r="4" fill="#F2DFA8" />
          </G>
        ) : (
          <G>
            <Circle cx="282" cy="118" r="30" fill="#FFD25E" />
            <Path d="M60 160c0-14 12-22 24-18 4-12 22-16 30-4 12-4 22 6 20 16 8 2 10 14 0 16H64c-6 0-8-6-4-10Z" fill="#fff" opacity={0.9} />
            <Path d="M190 230c0-10 9-16 18-13 3-9 16-11 22-3 9-3 16 4 15 12 6 1 7 10 0 12h-52c-4 0-6-5-3-8Z" fill="#fff" opacity={0.8} />
          </G>
        )}
        <Path d="M0 470C70 430 140 440 200 460S310 470 360 440V780H0Z" fill={h1} />
        <Path d="M0 530C90 495 170 505 240 525S330 520 360 505V780H0Z" fill={h2} />
        <Path d="M0 600C100 575 220 580 360 595V780H0Z" fill="url(#ground)" />
        <Rect x="54" y="455" width="22" height="135" rx="8" fill={night ? '#3A2A4A' : '#8A5A3A'} />
        <Circle cx="64" cy="430" r="46" fill={night ? '#2F6B5E' : '#6CC07A'} />
        <Circle cx="30" cy="455" r="30" fill={night ? '#2A5F54' : '#5DB36F'} />
        <Circle cx="100" cy="452" r="32" fill={night ? '#2A5F54' : '#5DB36F'} />
        <Circle cx="66" cy="395" r="30" fill={night ? '#37786A' : '#7CCB88'} />
        {night ? FIREFLIES.map(([x, y], i) => <G key={i}><Circle cx={x} cy={y} r="9" fill="#FFE27A" opacity={0.18} /><Circle cx={x} cy={y} r="2.6" fill="#FFE27A" /></G>) : null}
        <Circle cx="120" cy="610" r="4" fill={night ? '#B69CFF' : '#FF9E8A'} />
        <Circle cx="250" cy="606" r="4" fill={night ? '#7FD0FF' : '#FFC15E'} />
        <Circle cx="310" cy="625" r="3" fill={night ? '#FF9E8A' : '#B69CFF'} />
        <Circle cx="40" cy="640" r="3" fill={night ? '#FFC15E' : '#7FD0FF'} />
        {dim ? <Rect x="0" y="0" width="360" height="780" fill="#0B0820" opacity={0.45} /> : null}
      </Svg>
    </View>
  );
});

/** One piece of Den decor, drawn to fit a square of `size`. */
export function DecorArt({ id, size = 64 }: { id: DecorId; size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 64 64">
      {DECOR_PATHS[id]}
    </Svg>
  );
}

const DECOR_PATHS: Record<DecorId, React.ReactNode> = {
  flowerPot: (
    <G>
      <Path d="M20 40h24l-3 18H23Z" fill="#E9845A" />
      <Rect x="18" y="36" width="28" height="6" rx="3" fill="#F2A07A" />
      <Path d="M32 36V18M32 28c-6-2-10-6-10-10 6 0 10 4 10 10Zm0-4c6-2 10-6 10-10-6 0-10 4-10 10Z" stroke="#4CAF6E" strokeWidth={3} fill="#5DB36F" />
      <Circle cx="32" cy="14" r="6" fill="#B69CFF" />
      <Circle cx="32" cy="14" r="2.5" fill="#FFE27A" />
    </G>
  ),
  fairyLights: (
    <G>
      <Path d="M4 16c14 14 42 14 56 0" stroke="#7A6A9A" strokeWidth={1.5} fill="none" />
      {[10, 20, 32, 44, 54].map((x, i) => (
        <G key={x}>
          <Circle cx={x} cy={i === 2 ? 27 : i % 4 === 0 ? 20 : 25} r="7" fill={['#FFC15E', '#FF9E8A', '#6FE3C1', '#7FD0FF', '#B69CFF'][i]} opacity={0.25} />
          <Circle cx={x} cy={i === 2 ? 27 : i % 4 === 0 ? 20 : 25} r="3.5" fill={['#FFC15E', '#FF9E8A', '#6FE3C1', '#7FD0FF', '#B69CFF'][i]} />
        </G>
      ))}
    </G>
  ),
  mushroomSeat: (
    <G>
      <Rect x="24" y="34" width="16" height="22" rx="6" fill="#FFF0DE" />
      <Path d="M8 36c0-14 11-24 24-24s24 10 24 24Z" fill="#FF7A85" />
      <Circle cx="22" cy="24" r="4" fill="#fff" />
      <Circle cx="38" cy="20" r="3" fill="#fff" />
      <Circle cx="46" cy="30" r="3" fill="#fff" />
    </G>
  ),
  moonLamp: (
    <G>
      <Circle cx="32" cy="24" r="18" fill="#FFE9A8" opacity={0.3} />
      <Circle cx="32" cy="24" r="11" fill="#FFF1C9" />
      <Path d="M36 16a9 9 0 1 0 2 14 7 7 0 1 1-2-14Z" fill="#FFC15E" />
      <Rect x="30" y="35" width="4" height="18" fill="#8A7AA8" />
      <Rect x="22" y="53" width="20" height="5" rx="2.5" fill="#6A5A88" />
    </G>
  ),
  starScarf: (
    <G>
      <Path d="M10 26c10 6 34 6 44 0v8c-10 6-34 6-44 0Z" fill="#B69CFF" />
      <Path d="M40 32l6 22-8-2-2-18Z" fill="#9C82F0" />
      <Path d="M22 29l1.4 2.8 3 .4-2.2 2.1.5 3-2.7-1.4-2.7 1.4.5-3-2.2-2.1 3-.4Z" fill="#FFE27A" />
      <Path d="M34 30l1 2 2.2.3-1.6 1.5.4 2.2-2-1-2 1 .4-2.2-1.6-1.5 2.2-.3Z" fill="#FFE27A" />
    </G>
  ),
  hammock: (
    <G>
      <Rect x="4" y="10" width="4" height="48" rx="2" fill="#8A5A3A" />
      <Rect x="56" y="10" width="4" height="48" rx="2" fill="#8A5A3A" />
      <Path d="M8 22c8 22 40 22 48 0" stroke="#FF9E8A" strokeWidth={8} fill="none" strokeLinecap="round" />
      <Path d="M8 22c8 22 40 22 48 0" stroke="#FFC15E" strokeWidth={2} strokeDasharray="4 4" fill="none" />
    </G>
  ),
  swing: (
    <G>
      <Path d="M6 6h52" stroke="#8A5A3A" strokeWidth={5} strokeLinecap="round" />
      <Path d="M18 6v38M46 6v38" stroke="#C9B08A" strokeWidth={2} />
      <Rect x="12" y="42" width="40" height="7" rx="3.5" fill="#FFC15E" />
    </G>
  ),
  telescope: (
    <G>
      <Path d="M14 30l30-14 4 9-30 14Z" fill="#7FD0FF" />
      <Path d="M44 16l8-4 4 9-8 4Z" fill="#B69CFF" />
      <Path d="M30 34l-10 22M32 34l10 22M31 34v22" stroke="#6A5A88" strokeWidth={3} strokeLinecap="round" />
      <Circle cx="12" cy="36" r="4" fill="#FFC15E" />
    </G>
  ),
};

/** Kin's snacks. */
export function FoodArt({ id, size = 48 }: { id: Food; size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 48 48">
      {FOOD_PATHS[id]}
    </Svg>
  );
}

const FOOD_PATHS: Record<Food, React.ReactNode> = {
  berry: (
    <G>
      <Circle cx="18" cy="28" r="10" fill="#8C6CF0" />
      <Circle cx="30" cy="30" r="10" fill="#B69CFF" />
      <Circle cx="24" cy="20" r="9" fill="#9C82F0" />
      <Path d="M24 11c2-4 6-5 9-4-2 3-5 5-9 4Z" fill="#5DB36F" />
      <Circle cx="27" cy="27" r="2" fill="#fff" opacity={0.7} />
    </G>
  ),
  honey: (
    <G>
      <Path d="M24 6c6 10 12 16 12 24a12 12 0 0 1-24 0c0-8 6-14 12-24Z" fill="#FFC15E" />
      <Ellipse cx="20" cy="28" rx="3" ry="5" fill="#fff" opacity={0.55} />
    </G>
  ),
  fish: (
    <G>
      <Path d="M8 24c6-10 20-12 28-4 0 0 4-4 8-4-2 4-2 12 0 16-4 0-8-4-8-4-8 8-22 6-28-4Z" fill="#7FD0FF" />
      <Circle cx="16" cy="22" r="2.4" fill="#2B2148" />
      <Path d="M22 18l2 3 3 .4-2 2 .5 3-2.5-1.4-2.6 1.4.5-3-2-2 3-.4Z" fill="#FFE27A" />
    </G>
  ),
  moonCake: (
    <G>
      <Ellipse cx="24" cy="32" rx="18" ry="8" fill="#E0851A" />
      <Rect x="6" y="20" width="36" height="12" fill="#F2A23A" />
      <Ellipse cx="24" cy="20" rx="18" ry="8" fill="#FFC15E" />
      <Path d="M28 15a5 5 0 1 0 1 8 4 4 0 1 1-1-8Z" fill="#FFF1C9" />
    </G>
  ),
  starTea: (
    <G>
      <Path d="M8 18h28v12a12 12 0 0 1-12 12h-4A12 12 0 0 1 8 30Z" fill="#6FE3C1" />
      <Path d="M36 22h4a4 4 0 0 1 0 8h-4" stroke="#6FE3C1" strokeWidth={3} fill="none" />
      <Path d="M20 8c-2 2 2 4 0 6M26 8c-2 2 2 4 0 6" stroke="#B9B0DA" strokeWidth={2} fill="none" strokeLinecap="round" />
      <Path d="M22 24l1.5 3 3.3.5-2.4 2.3.6 3.2-3-1.6-3 1.6.6-3.2-2.4-2.3 3.3-.5Z" fill="#FFE27A" />
    </G>
  ),
};

/** The gift box for the daily gift. `open` lifts the lid. */
export function GiftArt({ size = 120, open = false }: { size?: number; open?: boolean }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 120 120">
      <Circle cx="60" cy="66" r="52" fill="#FFC15E" opacity={0.18} />
      <Rect x="22" y="56" width="76" height="50" rx="10" fill="#FF9E8A" />
      <Rect x="54" y="56" width="12" height="50" fill="#FFC15E" />
      <G transform={open ? 'rotate(-18 22 48) translate(-6 -22)' : undefined}>
        <Rect x="16" y="40" width="88" height="20" rx="8" fill="#FF8A73" />
        <Rect x="54" y="40" width="12" height="20" fill="#FFC15E" />
        <Path d="M60 40c-8-16-26-14-22-4 3 6 22 4 22 4Zm0 0c8-16 26-14 22-4-3 6-22 4-22 4Z" fill="#FFC15E" />
      </G>
      {open ? <Path d="M60 22l3 7 7.5 1-5.5 5 1.5 7.5-6.5-3.5-6.5 3.5 1.5-7.5-5.5-5 7.5-1Z" fill="#FFE27A" /> : null}
    </Svg>
  );
}
