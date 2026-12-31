import { useCallback, useEffect, useMemo, useState } from 'react';
import { AppState, Pressable, View, useWindowDimensions } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as Haptics from 'expo-haptics';
import { Pet, type PetMood } from '@/pet/Pet';
import { LevelUp } from '@/pet/LevelUp';
import { NeedBubble } from '@/pet/Needs';
import { DecorArt, FoodArt, GardenScene, GiftArt } from '@/pet/art';
import { SkyClock } from '@/ui/ClockStrip';
import { moodLine } from '@/pet/lines';
import { moodOf, levelOf, type Food } from '@/pet/engine';
import { DECOR, STICKERS, canClaimGift, daysTogether, questsFor, skyAt, dayKey, type Gift } from '@/pet/garden';
import { usePet, useStage } from '@/state/pet';
import { useGarden } from '@/state/garden';
import { useSettings } from '@/state/settings';
import { say } from '@/lib/voice';
import { useTheme } from '@/theme/ThemeProvider';
import { shadow, tint } from '@/theme/tokens';
import { Bubble, Button, Card, Pill, ProgressBar, Sheet, StarCount, TAB_SPACE } from '@/ui/kit';
import { Icon, type IconName } from '@/ui/Icon';
import { Text } from '@/ui/Text';
import { useT } from '@/i18n';

const moodNames: Record<string, string> = { happy: 'feeling happy', playful: 'feeling playful', proud: 'feeling proud', hungry: 'a bit hungry', sleepy: 'feeling sleepy', calm: 'feeling calm', missedYou: 'so happy you are here' };
const denMood: Partial<Record<string, PetMood>> = { happy: 'happy', playful: 'happy', missedYou: 'happy', proud: 'flying', hungry: 'alert', sleepy: 'sleepy' };

export const FOODS: { id: Food; name: string; note: string }[] = [
  { id: 'berry', name: 'Moon berry', note: 'A little snack' },
  { id: 'honey', name: 'Honey drop', note: 'Sweet and happy' },
  { id: 'fish', name: 'Star fish', note: 'Very filling' },
  { id: 'moonCake', name: 'Moon cake', note: 'A treat!' },
  { id: 'starTea', name: 'Star tea', note: 'Wakes me up' },
];

function RoundBtn({ icon, label, onPress, dot }: { icon: IconName; label: string; onPress: () => void; dot?: boolean }) {
  const { c, scheme } = useTheme();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} hitSlop={6} style={({ pressed }) => ({ width: 42, height: 42, borderRadius: 21, backgroundColor: c.surface, alignItems: 'center', justifyContent: 'center', transform: [{ scale: pressed ? 0.92 : 1 }], ...shadow(scheme, 0.7) })}>
      <Icon name={icon} size={20} color="gold" />
      {dot ? <View style={{ position: 'absolute', top: 6, right: 6, width: 10, height: 10, borderRadius: 5, backgroundColor: c.danger, borderWidth: 2, borderColor: c.surface }} /> : null}
    </Pressable>
  );
}

export default function Den() {
  const t = useT();
  const { c } = useTheme();
  const insets = useSafeAreaInsets();
  const { width: W, height: H } = useWindowDimensions();
  const { kinName, userName, language } = useSettings();
  const pet = usePet();
  const stage = useStage();
  const g = useGarden();
  const [now, setNow] = useState(Date.now());
  const [snacks, setSnacks] = useState(false);
  const [gift, setGift] = useState<Gift | 'closed' | null>(null);
  const [line, setLine] = useState<string | null>(null);

  const hour = new Date(now).getHours();
  const sky = skyAt(hour);
  const level = levelOf(pet.xp);
  const days = daysTogether(pet.bornAt, now);
  const mood = moodOf(pet, hour, { missed: pet.missed });
  const said = pet.asleep ? t('Zzz… dreaming of moon berries') : line ?? moodLine(language, mood, { user: userName, level }, hour);
  const giftReady = canClaimGift(g.giftDay, now);

  const today = dayKey(now);
  const quests = useMemo(() => questsFor(today), [today]);
  const qs: { progress: Record<string, number> } = g.quests.day === today ? g.quests : { progress: {} };
  const done = quests.filter((q) => (qs.progress[q.id] ?? 0) >= q.target).length;
  const next = quests.find((q) => (qs.progress[q.id] ?? 0) < q.target);

  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => {
      if (s !== 'active') return;
      usePet.getState().open();
      setNow(Date.now());
    });
    const timer = setInterval(() => setNow(Date.now()), 60_000);
    return () => {
      sub.remove();
      clearInterval(timer);
    };
  }, []);

  useFocusEffect(
    useCallback(() => {
      setNow(Date.now());
      useGarden.getState().checkStickers(levelOf(usePet.getState().xp), daysTogether(usePet.getState().bornAt, Date.now()));
    }, []),
  );

  const talk = (s: string) => {
    setLine(s);
    say(s);
  };

  const eat = (f: (typeof FOODS)[number]) => {
    const ok = pet.feed(f.id);
    Haptics.impactAsync(ok ? Haptics.ImpactFeedbackStyle.Medium : Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    talk(ok ? t('Yum, {food}! Thank you!', { food: t(f.name) }) : t("I'm so full I could roll away."));
    if (ok) setSnacks(false);
  };

  const nap = () => {
    if (pet.asleep) {
      pet.wake();
      talk(t('Good morning! I feel brand new.'));
    } else {
      pet.sleep();
      setLine(null);
    }
  };

  const openGift = () => {
    const got = useGarden.getState().claimGift(days);
    if (!got) return;
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    if (got.treat) pet.feed(got.treat);
    setGift(got);
  };

  const petSize = Math.min(250, W * 0.62);
  const petTop = H * 0.4 - petSize / 2;
  const sticker = g.fresh.length ? STICKERS.find((s) => s.id === g.fresh[0]) : null;
  const scarf = g.wearing.includes('starScarf');

  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <GardenScene sky={sky} dim={pet.asleep} />
      <SkyClock sky={sky} />

      {g.placed.map((p) => {
        const d = DECOR.find((x) => x.id === p.id);
        if (!d || d.wear) return null;
        return (
          <View key={p.id} pointerEvents="none" style={{ position: 'absolute', left: p.x * W - 36, top: p.y * H - 36, transform: [{ scaleX: p.flip ? -1 : 1 }] }}>
            <DecorArt id={p.id} size={72} />
          </View>
        );
      })}

      {/* Top bar */}
      <View style={{ position: 'absolute', top: insets.top + 8, left: 16, right: 16, gap: 8 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <View style={{ flex: 1 }}>
            <Text v="titleL" style={{ color: sky === 'day' || sky === 'dawn' ? '#2B2148' : '#FFF6E6' }}>
              {kinName}
            </Text>
            <Text v="bodyS" style={{ color: sky === 'day' || sky === 'dawn' ? '#4A3F6B' : '#D9D0F5' }}>
              {t('Level {n}', { n: level })} · {pet.asleep ? t('napping') : t(moodNames[mood] ?? 'feeling happy')}
            </Text>
          </View>
          <StarCount n={g.stars} onPress={() => router.push('/garden/shop')} />
          <RoundBtn icon="gift" label={t('Daily gift')} dot={giftReady} onPress={() => (giftReady ? setGift('closed') : talk(t('Your next gift is ready tomorrow. I will keep it safe!')))} />
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 10, paddingVertical: 5, borderRadius: 14, backgroundColor: c.glass }}>
            <Icon name="flame" size={14} color="peach" />
            <Text v="tiny">{t('Day {n} together', { n: days })}</Text>
          </View>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <RoundBtn icon="palette" label={t('Decorate the Den')} onPress={() => router.push('/garden/decorate')} />
            <RoundBtn icon="camera" label={t('Photo')} onPress={() => router.push('/garden/photo')} />
          </View>
        </View>
      </View>

      {/* Kin and what Kin says */}
      <View style={{ position: 'absolute', top: Math.max(insets.top + 116, petTop - 96), left: 24, right: 24, alignItems: 'center' }}>
        <Bubble text={said} maxWidth={W - 60} />
      </View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t('Pat {kin}', { kin: kinName })}
        accessibilityHint={t('Hold to talk')}
        style={{ position: 'absolute', top: petTop, left: (W - petSize) / 2 }}
        onPress={() => {
          Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
          if (pet.asleep) return talk(t('Mmm… five more minutes…'));
          pet.pat();
          talk(moodLine(language, mood, { user: userName, level }, hour));
        }}
        onLongPress={() => router.push('/(tabs)/chat')}
      >
        <Pet stage={stage} size={petSize} sleepy={pet.asleep || mood === 'sleepy'} mood={denMood[mood] ?? 'idle'} />
        {scarf && stage !== 'egg' ? (
          <View pointerEvents="none" style={{ position: 'absolute', left: petSize * 0.3, top: petSize * 0.5 }}>
            <DecorArt id="starScarf" size={petSize * 0.4} />
          </View>
        ) : null}
      </Pressable>

      {/* Needs */}
      <View style={{ position: 'absolute', left: 12, top: H * 0.48, gap: 18 }}>
        <NeedBubble icon="bowl" label={t('Tummy')} value={pet.hunger} color="peach" onPress={() => setSnacks(true)} hint={t('Give Kin a snack')} />
        <NeedBubble icon="heart" label={t('Joy')} value={pet.joy} color="gold" onPress={() => router.push('/(tabs)/play')} hint={t('Play a game')} />
      </View>
      <View style={{ position: 'absolute', right: 12, top: H * 0.54, gap: 18 }}>
        <NeedBubble icon={pet.asleep ? 'sun' : 'zap'} label={pet.asleep ? t('Wake') : t('Energy')} value={pet.energy} color="mint" onPress={nap} hint={pet.asleep ? t('Wake Kin up') : t('Tuck Kin in for a nap')} />
      </View>

      {/* New sticker */}
      {sticker ? (
        <Pressable
          accessibilityRole="button"
          onPress={() => {
            useGarden.getState().seeStickers();
            router.push('/garden/stickers');
          }}
          style={{ position: 'absolute', left: 16, right: 16, bottom: TAB_SPACE + 104, flexDirection: 'row', alignItems: 'center', gap: 10, padding: 12, borderRadius: 20, backgroundColor: tint(c.lav) }}
        >
          <Icon name="sparkles" size={20} color="lav" />
          <Text v="bodyBold" style={{ flex: 1 }}>
            {t('New sticker: {name}', { name: t(sticker.name) })}
          </Text>
          <Icon name="chevron" size={18} color="soft" />
        </Pressable>
      ) : null}

      {/* Today's quests */}
      <View style={{ position: 'absolute', left: 16, right: 16, bottom: TAB_SPACE - 8 }}>
        <Card onPress={() => router.push('/garden/quests')} style={{ gap: 8 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center' }}>
            <Text v="titleS" style={{ flex: 1 }}>
              {t("Today's little quests")} {done}/3
            </Text>
            {next ? <Pill icon="star" label={`+${next.stars}`} /> : <Pill icon="check" label={t('All done!')} color="mint" />}
          </View>
          <Text v="bodyS" color="soft" numberOfLines={1}>
            {next ? t(next.title) : t('You finished every quest today. Kin is so proud.')}
          </Text>
          <ProgressBar value={done / 3} color="mint" />
        </Card>
      </View>

      {/* Snacks */}
      <Sheet visible={snacks} onClose={() => setSnacks(false)} title={t('Snack time')}>
        <Text v="bodyS" color="soft">
          {pet.hunger >= 95 ? t("I'm full right now, but thank you!") : t('Pick a snack for {kin}.', { kin: kinName })}
        </Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
          {FOODS.map((f) => (
            <Pressable key={f.id} accessibilityRole="button" accessibilityLabel={t(f.name)} onPress={() => eat(f)} style={({ pressed }) => ({ width: '30%', flexGrow: 1, alignItems: 'center', gap: 4, paddingVertical: 12, borderRadius: 22, backgroundColor: pressed ? tint(c.gold) : c.raised })}>
              <FoodArt id={f.id} size={44} />
              <Text v="bodyBold" style={{ fontSize: 13 }}>
                {t(f.name)}
              </Text>
              <Text v="tiny" color="soft">
                {t(f.note)}
              </Text>
            </Pressable>
          ))}
        </View>
        <Text v="tiny" color="soft" center>
          {t("Snacks are always free. I never get sick and I'm never cross if you're away.")}
        </Text>
      </Sheet>

      {/* Daily gift */}
      <Sheet visible={gift !== null} onClose={() => setGift(null)} title={gift && gift !== 'closed' ? t('A gift from the moon!') : t('Your daily gift')}>
        <View style={{ alignItems: 'center', gap: 10 }}>
          <GiftArt size={140} open={gift !== 'closed'} />
          {gift && gift !== 'closed' ? (
            <>
              <Text v="titleL">+{gift.stars} ⭐</Text>
              {gift.treat ? <Text v="body">{t('…and a {food} for Kin. Yum!', { food: t(FOODS.find((f) => f.id === gift.treat)?.name ?? '') })}</Text> : null}
              {gift.sticker ? <Pill icon="sparkles" label={t('New sticker!')} color="lav" /> : null}
              <Text v="bodyS" color="soft" center>
                {t('A new gift comes every day. Missing a day never takes anything away.')}
              </Text>
            </>
          ) : (
            <Text v="body" center>
              {t('Day {n} together. Tap to open!', { n: days })}
            </Text>
          )}
        </View>
        {gift === 'closed' ? <Button label={t('Open it')} icon="gift" onPress={openGift} /> : <Button label={t('Thank you, Kin')} onPress={() => setGift(null)} />}
      </Sheet>
      <LevelUp />
    </View>
  );
}
