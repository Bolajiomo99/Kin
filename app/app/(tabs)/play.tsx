import { Pressable, View } from 'react-native';
import { router } from 'expo-router';
import { Image } from 'expo-image';
import { useGarden } from '@/state/garden';
import { usePet } from '@/state/pet';
import { useTheme } from '@/theme/ThemeProvider';
import { shadow, tint } from '@/theme/tokens';
import { Card, IconBox, Pill, Screen, StarCount } from '@/ui/kit';
import { Icon, type IconName } from '@/ui/Icon';
import { Text } from '@/ui/Text';
import { useT } from '@/i18n';

const kinFlying = require('../../assets/pet/flying.webp');

function GameCard({ icon, color, title, sub, best, onPress }: { icon: IconName; color: 'sky' | 'lav' | 'mint'; title: string; sub: string; best?: string; onPress: () => void }) {
  return (
    <Card onPress={onPress} style={{ flex: 1, gap: 10 }}>
      <IconBox name={icon} color={color} size={46} />
      <Text v="titleS">{title}</Text>
      <Text v="bodyS" color="soft" numberOfLines={2}>
        {sub}
      </Text>
      {best ? <Pill icon="trophy" label={best} color={color} /> : null}
    </Card>
  );
}

function Shortcut({ icon, color, label, onPress, badge }: { icon: IconName; color: 'gold' | 'peach' | 'mint' | 'lav' | 'sky'; label: string; onPress: () => void; badge?: string }) {
  const { c, scheme } = useTheme();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={({ pressed }) => ({ flex: 1, alignItems: 'center', gap: 6, paddingVertical: 14, borderRadius: 22, backgroundColor: c.surface, transform: [{ scale: pressed ? 0.96 : 1 }], ...shadow(scheme) })}>
      <View style={{ width: 44, height: 44, borderRadius: 15, backgroundColor: tint(c[color]), alignItems: 'center', justifyContent: 'center' }}>
        <Icon name={icon} size={22} color={color} />
      </View>
      <Text v="tiny">{label}</Text>
      {badge ? (
        <View style={{ position: 'absolute', top: 8, right: 10, minWidth: 18, height: 18, borderRadius: 9, paddingHorizontal: 4, backgroundColor: c.danger, alignItems: 'center', justifyContent: 'center' }}>
          <Text v="tiny" style={{ color: '#fff', fontSize: 10 }}>
            {badge}
          </Text>
        </View>
      ) : null}
    </Pressable>
  );
}

export default function Play() {
  const t = useT();
  const { c, scheme } = useTheme();
  const g = useGarden();
  const energy = usePet((s) => s.energy);
  return (
    <Screen tabs>
      <View style={{ flexDirection: 'row', alignItems: 'center' }}>
        <Text v="titleL" style={{ flex: 1 }}>
          {t('Play')}
        </Text>
        <StarCount n={g.stars} onPress={() => router.push('/garden/shop')} />
      </View>
      <Text v="body" color="soft">
        {energy < 35 ? t('Kin is a little sleepy. One game, then maybe a nap?') : t('Playing makes Kin happy and gives you moon stars.')}
      </Text>

      <Pressable accessibilityRole="button" accessibilityLabel={t('Moon Flight')} onPress={() => router.push('/games/flight')} style={({ pressed }) => ({ borderRadius: 30, overflow: 'hidden', transform: [{ scale: pressed ? 0.98 : 1 }], ...shadow(scheme, 1.2) })}>
        <View style={{ backgroundColor: '#3B2A8A', padding: 20, minHeight: 190, justifyContent: 'flex-end' }}>
          <View style={{ position: 'absolute', top: -40, right: -30, width: 200, height: 200, borderRadius: 100, backgroundColor: 'rgba(255,193,94,0.18)' }} />
          <View style={{ position: 'absolute', top: 18, right: 30, width: 46, height: 46, borderRadius: 23, backgroundColor: '#FFF1C9' }} />
          <View style={{ position: 'absolute', bottom: 0, left: 0, right: 0, height: 50, backgroundColor: '#2F6B5E', borderTopLeftRadius: 120, borderTopRightRadius: 160 }} />
          <Image source={kinFlying} style={{ position: 'absolute', right: 10, top: 30, width: 150, height: 150 }} contentFit="contain" />
          <Pill icon="sparkles" label={t('New game')} />
          <Text v="titleL" style={{ color: '#FFF6E6', marginTop: 6 }}>
            {t('Moon Flight')}
          </Text>
          <Text v="bodyS" style={{ color: '#D9D0F5', maxWidth: '60%' }}>
            {t('Tap to flap between the clouds')}
          </Text>
          <View style={{ flexDirection: 'row', gap: 8, marginTop: 10 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: c.gold, paddingHorizontal: 14, paddingVertical: 8, borderRadius: 18 }}>
              <Icon name="play" size={14} color="onGold" />
              <Text v="bodyBold" color="onGold" style={{ fontSize: 13 }}>
                {t('Play')}
              </Text>
            </View>
            {g.best.flight ? <Pill icon="trophy" label={t('Best: {best}', { best: g.best.flight })} /> : null}
          </View>
        </View>
      </Pressable>

      <View style={{ flexDirection: 'row', gap: 12 }}>
        <GameCard icon="moon" color="sky" title={t('Catch the moons')} sub={t('Tap the glowing moons before they fade')} best={g.best.catch ? t('Best: {best}', { best: g.best.catch }) : undefined} onPress={() => router.push('/games/catch')} />
        <GameCard icon="star" color="lav" title={t('Star match')} sub={t('Find the matching pairs')} onPress={() => router.push('/games/match')} />
      </View>

      <Text v="titleS" style={{ marginTop: 6 }}>
        {t('Your garden')}
      </Text>
      <View style={{ flexDirection: 'row', gap: 10 }}>
        <Shortcut icon="check" color="mint" label={t('Quests')} onPress={() => router.push('/garden/quests')} />
        <Shortcut icon="sparkles" color="lav" label={t('Stickers')} badge={g.fresh.length ? String(g.fresh.length) : undefined} onPress={() => router.push('/garden/stickers')} />
        <Shortcut icon="gift" color="gold" label={t('Shop')} onPress={() => router.push('/garden/shop')} />
      </View>
      <View style={{ flexDirection: 'row', gap: 10 }}>
        <Shortcut icon="palette" color="peach" label={t('Decorate')} onPress={() => router.push('/garden/decorate')} />
        <Shortcut icon="book" color="sky" label={t("Kin's diary")} onPress={() => router.push('/garden/diary')} />
        <Shortcut icon="camera" color="gold" label={t('Photo')} onPress={() => router.push('/garden/photo')} />
      </View>
    </Screen>
  );
}
