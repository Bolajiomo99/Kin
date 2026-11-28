import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { STICKERS, type StickerDef } from '@/pet/garden';
import { useGarden } from '@/state/garden';
import { useTheme } from '@/theme/ThemeProvider';
import { tint, type Accent } from '@/theme/tokens';
import { Bubble, Card, Header, Screen, Sheet } from '@/ui/kit';
import { Icon, type IconName } from '@/ui/Icon';
import { Text } from '@/ui/Text';
import { useT } from '@/i18n';

const COLORS: Accent[] = ['gold', 'peach', 'mint', 'lav', 'sky'];

export default function Stickers() {
  const t = useT();
  const { c } = useTheme();
  const have = useGarden((s) => s.stickers);
  const seen = useGarden((s) => s.seeStickers);
  const [pick, setPick] = useState<StickerDef | null>(null);
  useEffect(() => seen(), [seen]);

  return (
    <Screen>
      <Header title={t('Sticker book')} right={<Text v="bodyBold" color="soft">{have.length}/{STICKERS.length}</Text>} />
      <Bubble text={t('Every sticker is a little memory of us. Tap one to see how to get it.')} />
      <Card style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12, justifyContent: 'center', paddingVertical: 18 }}>
        {STICKERS.map((s, i) => {
          const got = have.includes(s.id);
          const color = COLORS[i % COLORS.length];
          return (
            <View key={s.id} accessible accessibilityLabel={got ? t(s.name) : t('Locked: {hint}', { hint: t(s.hint) })} onTouchEnd={() => setPick(s)} style={{ width: 88, alignItems: 'center', gap: 6 }}>
              <View style={{ width: 72, height: 72, borderRadius: 36, alignItems: 'center', justifyContent: 'center', backgroundColor: got ? tint(c[color]) : c.raised, borderWidth: got ? 3 : 2, borderColor: got ? c[color] : c.line, borderStyle: got ? 'solid' : 'dashed', transform: [{ rotate: `${((i * 37) % 14) - 7}deg` }] }}>
                <Icon name={(got ? s.icon : 'lock') as IconName} size={30} color={got ? color : 'soft'} />
              </View>
              <Text v="tiny" center color={got ? 'text' : 'soft'} numberOfLines={2}>
                {got ? t(s.name) : '???'}
              </Text>
            </View>
          );
        })}
      </Card>
      <Sheet visible={!!pick} onClose={() => setPick(null)} title={pick ? (have.includes(pick.id) ? t(pick.name) : t('Still a secret')) : ''}>
        {pick ? (
          <Text v="body" color="soft">
            {have.includes(pick.id) ? t('You earned this one: {hint}.', { hint: t(pick.hint) }) : t('How to get it: {hint}.', { hint: t(pick.hint) })}
          </Text>
        ) : null}
      </Sheet>
    </Screen>
  );
}
