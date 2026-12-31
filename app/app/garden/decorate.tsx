import { useRef, useState } from 'react';
import { PanResponder, Pressable, ScrollView, View, useWindowDimensions } from 'react-native';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as Haptics from 'expo-haptics';
import { DecorArt, GardenScene } from '@/pet/art';
import { SkyClock } from '@/ui/ClockStrip';
import { Pet } from '@/pet/Pet';
import { DECOR, skyAt, type DecorId, type Placed } from '@/pet/garden';
import { useGarden } from '@/state/garden';
import { useStage } from '@/state/pet';
import { useTheme } from '@/theme/ThemeProvider';
import { shadow, tint } from '@/theme/tokens';
import { Button, Chip } from '@/ui/kit';
import { Text } from '@/ui/Text';
import { useT } from '@/i18n';

/** One thing in the Den you can drag around with a finger. */
function Draggable({ p, W, H, selected, onSelect, onDrop }: { p: Placed; W: number; H: number; selected: boolean; onSelect: () => void; onDrop: (x: number, y: number) => void }) {
  const { c } = useTheme();
  const [drag, setDrag] = useState({ dx: 0, dy: 0 });
  const pan = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onPanResponderGrant: () => {
        Haptics.selectionAsync().catch(() => {});
        onSelect();
      },
      onPanResponderMove: (_, g) => setDrag({ dx: g.dx, dy: g.dy }),
      onPanResponderRelease: (_, g) => {
        setDrag({ dx: 0, dy: 0 });
        onDrop((p.x * W + g.dx) / W, (p.y * H + g.dy) / H);
      },
    }),
  ).current;
  return (
    <View {...pan.panHandlers} style={{ position: 'absolute', left: p.x * W - 40 + drag.dx, top: p.y * H - 40 + drag.dy, width: 80, height: 80, alignItems: 'center', justifyContent: 'center', borderRadius: 22, borderWidth: selected ? 2 : 0, borderColor: c.gold, borderStyle: 'dashed', transform: [{ scaleX: p.flip ? -1 : 1 }] }}>
      <DecorArt id={p.id} size={72} />
    </View>
  );
}

export default function Decorate() {
  const t = useT();
  const { c, scheme } = useTheme();
  const insets = useSafeAreaInsets();
  const { width: W, height: H } = useWindowDimensions();
  const stage = useStage();
  const g = useGarden();
  const [sel, setSel] = useState<DecorId | null>(null);
  const moved = useRef(false);
  const things = DECOR.filter((d) => g.owned.includes(d.id) && !d.wear);
  const wearables = DECOR.filter((d) => g.owned.includes(d.id) && d.wear);

  const touched = () => {
    if (moved.current) return;
    moved.current = true;
    g.record('decorate');
  };

  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <GardenScene sky={skyAt(new Date().getHours())} />
      <SkyClock sky={skyAt(new Date().getHours())} />
      <View pointerEvents="none" style={{ position: 'absolute', top: H * 0.4 - 100, left: W / 2 - 100 }}>
        <Pet stage={stage} size={200} still />
      </View>
      {g.placed.map((p) => (
        <Draggable
          key={p.id}
          p={p}
          W={W}
          H={H}
          selected={sel === p.id}
          onSelect={() => setSel(p.id)}
          onDrop={(x, y) => {
            g.place(p.id, x, y);
            touched();
          }}
        />
      ))}

      <View style={{ position: 'absolute', top: insets.top + 8, left: 16, right: 16, flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        <View style={{ flex: 1, padding: 12, borderRadius: 20, backgroundColor: c.glass }}>
          <Text v="titleM">{t('Decorate')}</Text>
          <Text v="bodyS" color="soft">
            {t('Drag things around the garden')}
          </Text>
        </View>
        <Button small label={t('Done')} onPress={() => router.back()} />
      </View>

      {sel ? (
        <View style={{ position: 'absolute', top: insets.top + 96, alignSelf: 'center', flexDirection: 'row', gap: 8 }}>
          <Chip icon="flip" label={t('Flip')} on onPress={() => { g.flip(sel); touched(); }} />
          <Chip icon="x" label={t('Put away')} onPress={() => { g.putAway(sel); setSel(null); touched(); }} />
        </View>
      ) : null}

      <View style={{ position: 'absolute', left: 0, right: 0, bottom: 0, paddingBottom: insets.bottom + 16, paddingTop: 14, borderTopLeftRadius: 30, borderTopRightRadius: 30, backgroundColor: c.surface, gap: 10, ...shadow(scheme, 1.5) }}>
        <Text v="titleS" style={{ paddingHorizontal: 20 }}>
          {t('Your things')}
        </Text>
        {things.length || wearables.length ? (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 16, gap: 10 }}>
            {[...things, ...wearables].map((d) => {
              const out = d.wear ? g.wearing.includes(d.id) : g.placed.some((p) => p.id === d.id);
              return (
                <Pressable
                  key={d.id}
                  accessibilityRole="button"
                  accessibilityLabel={t(d.name)}
                  onPress={() => {
                    touched();
                    if (d.wear) return g.toggleWear(d.id);
                    if (out) setSel(d.id);
                    else {
                      g.place(d.id, 0.5, 0.75);
                      setSel(d.id);
                    }
                  }}
                  style={{ width: 84, alignItems: 'center', gap: 4, paddingVertical: 10, borderRadius: 20, backgroundColor: out ? tint(c.gold) : c.raised, borderWidth: out ? 2 : 0, borderColor: c.gold }}
                >
                  <DecorArt id={d.id} size={48} />
                  <Text v="tiny" center numberOfLines={1}>
                    {d.wear ? (out ? t('Wearing') : t('Wear')) : t(d.name)}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>
        ) : (
          <View style={{ paddingHorizontal: 20, gap: 10 }}>
            <Text v="bodyS" color="soft">
              {t('Nothing here yet. Get cosy things from the Den shop with moon stars.')}
            </Text>
            <Button v="soft" label={t('Open the shop')} icon="gift" onPress={() => router.replace('/garden/shop')} />
          </View>
        )}
      </View>
    </View>
  );
}
