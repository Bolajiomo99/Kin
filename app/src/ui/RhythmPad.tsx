import { useRef, useState } from 'react';
import { Pressable, View } from 'react-native';
import { useSightColors } from '@/ui/sight/garden';
import { alpha } from '@/theme/tokens';
import { buzz } from '@/lib/sight';
import { Button } from './sight/kit';
import { Text } from './sight/kit';

/**
 * A big pad for a secret tap rhythm (like knocking a tune). Nobody nearby can hear or
 * see a PIN this way. Gives back the gaps between taps in milliseconds.
 */
export function RhythmPad({ label, onDone }: { label: string; onDone: (gaps: number[]) => void }) {
  const c = useSightColors();
  const taps = useRef<number[]>([]);
  const [count, setCount] = useState(0);
  return (
    <View style={{ gap: 10 }}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={label}
        onPressIn={() => {
          taps.current.push(Date.now());
          setCount(taps.current.length);
          buzz();
        }}
        style={{ height: 200, borderRadius: 28, alignItems: 'center', justifyContent: 'center', backgroundColor: alpha(c.moon, 0.16), borderWidth: 2, borderColor: c.moon }}
      >
        <Text v="titleM">{label}</Text>
        <Text color="textSecondary">{count ? `${count} taps` : ''}</Text>
      </Pressable>
      <View style={{ flexDirection: 'row', gap: 10 }}>
        <View style={{ flex: 1 }}>
          <Button
            v="ghost"
            label="Start again"
            onPress={() => {
              taps.current = [];
              setCount(0);
            }}
          />
        </View>
        <View style={{ flex: 1 }}>
          <Button
            label="Done"
            disabled={count < 3}
            onPress={() => {
              const t = taps.current;
              const gaps = t.slice(1).map((x, i) => x - t[i]);
              taps.current = [];
              setCount(0);
              onDone(gaps);
            }}
          />
        </View>
      </View>
    </View>
  );
}
