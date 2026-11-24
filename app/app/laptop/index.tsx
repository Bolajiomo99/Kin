import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { Image } from 'expo-image';
import * as Haptics from 'expo-haptics';
import { useLaptop, fileSource, pushClipboard, type Job, type LinkItem } from '@/lib/laptop';
import { laptopWish } from '@/lib/laptopWish';
import { hasSession } from '@/lib/api';
import { useListen } from '@/lib/listen';
import { say } from '@/lib/voice';
import { useSettings } from '@/state/settings';
import { Button, Card, Chip, Header, Input, Label, Row, Screen, Steps, Toggle } from '@/ui/kit';
import { Icon, type IconName } from '@/ui/Icon';
import { Text } from '@/ui/Text';
import { useT } from '@/i18n';

const ago = (iso: string | null) => {
  if (!iso) return '';
  const m = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
  return m < 1 ? 'just now' : m < 60 ? `${m} min ago` : m < 1440 ? `${Math.round(m / 60)} h ago` : `${Math.round(m / 1440)} days ago`;
};

const QUICK: { icon: IconName; label: string; job: Job }[] = [
  { icon: 'play', label: 'Play / pause', job: { do: 'media', key: 'play_pause' } },
  { icon: 'chevron', label: 'Next', job: { do: 'media', key: 'next' } },
  { icon: 'volume', label: 'Louder', job: { do: 'media', key: 'volume_up' } },
  { icon: 'volume', label: 'Quieter', job: { do: 'media', key: 'volume_down' } },
  { icon: 'camera', label: 'Screenshot', job: { do: 'screenshot' } },
  { icon: 'zap', label: 'Battery', job: { do: 'status' } },
  { icon: 'bell', label: 'Ring it', job: { do: 'ring' } },
  { icon: 'lock', label: 'Lock', job: { do: 'lock' } },
  { icon: 'moon', label: 'Sleep', job: { do: 'sleep' } },
];

export default function LaptopScreen() {
  const t = useT();
  const sight = useSettings((s) => s.mode === 'sight');
  const { laptops, items, current, clipSync, code, refresh, pair, pick, job, setClipSync, wake, unlink } = useLaptop();
  const [wish, setWish] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [findQ, setFindQ] = useState('');
  const laptop = laptops.find((l) => l.id === current) ?? null;

  const tell = (text: string) => {
    setMsg(text);
    if (sight) say(text);
  };

  useFocusEffect(
    useCallback(() => {
      refresh().catch(() => {});
      const id = setInterval(() => refresh().catch(() => {}), 4000);
      return () => clearInterval(id);
    }, [refresh]),
  );

  // A new laptop linked while the code was showing.
  useEffect(() => {
    if (code && laptops.length) useLaptop.setState({ code: null });
  }, [laptops.length]);

  const sendJob = async (j: Job, label?: string) => {
    if (!laptop) return;
    Haptics.selectionAsync().catch(() => {});
    try {
      const r = await job(j);
      tell(r.note ?? t('Sent: {what}', { what: label ?? j.do }));
    } catch (e) {
      tell((e as Error).message === 'refused' ? t("I won't do that on the laptop.") : t("I couldn't reach the laptop. Check your internet."));
    }
  };

  const confirm = (q: string, then: () => void) => {
    if (sight) say(`${q} Tap yes or no.`);
    Alert.alert(q, undefined, [{ text: t('No'), style: 'cancel' }, { text: t('Yes'), style: 'destructive', onPress: then }]);
  };

  const doWish = async (text: string) => {
    if (!text.trim() || !laptop) return;
    setBusy(true);
    try {
      const r = await laptopWish(text);
      if (!r.ok && r.needsYes) confirm(r.say, () => sendJob(r.needsYes!));
      else tell(r.ok ? (r.note ?? r.say) : r.say);
      setWish('');
    } catch {
      tell(t('I need a Claude key or Kin credits to understand that. The buttons below still work.'));
    } finally {
      setBusy(false);
    }
  };
  const listen = useListen(doWish);

  if (!hasSession()) {
    return (
      <Screen>
        <Header title={t('Your laptop')} />
        <Card style={{ gap: 10 }}>
          <Text>{t('Sign in to Kin first, so your phone and laptop can find each other.')}</Text>
          <Button label={t('Sign in')} onPress={() => router.push('/account/sign-in')} />
        </Card>
      </Screen>
    );
  }

  if (!laptops.length) {
    return (
      <Screen>
        <Header title={t('Your laptop')} />
        <Text color="textSecondary">{t('Put Kin on your laptop and I can do things there when you ask from your phone, keep your clipboard in step and pass files across.')}</Text>
        <Steps items={[t('On the laptop, open kinmi.me and download Kin for Windows, Mac or Linux.'), t('Install it. A little fox appears in the corner.'), t('Click the fox and type the code below.')]} />
        {code && code.until > Date.now() ? (
          <Card tint="moon" style={{ alignItems: 'center', gap: 6, paddingVertical: 20 }}>
            <Text v="bodyS" color="textSecondary">
              {t('Your code (works for 10 minutes)')}
            </Text>
            <Text v="display" accessibilityLabel={code.code.split('').join(' ')} style={{ letterSpacing: 6 }}>
              {`${code.code.slice(0, 3)} ${code.code.slice(3)}`}
            </Text>
            <ActivityIndicator />
            <Text v="bodyS" color="textSecondary">
              {t('Waiting for your laptop…')}
            </Text>
          </Card>
        ) : (
          <Button
            label={t('Link a laptop')}
            icon="laptop"
            onPress={async () => {
              try {
                const c = await pair();
                if (sight) say(`${t('Your code is')} ${c.split('').join(' ')}`);
              } catch {
                setMsg(t("I couldn't get a code. Check your internet."));
              }
            }}
          />
        )}
        {msg ? <Text color="warning">{msg}</Text> : null}
      </Screen>
    );
  }

  return (
    <Screen>
      <Header title={t('Your laptop')} right={<Pressable accessibilityLabel={t('Link another laptop')} onPress={() => pair().catch(() => {})}><Icon name="plus" /></Pressable>} />

      {laptops.length > 1 ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {laptops.map((l) => (
            <Chip key={l.id} label={l.name} on={l.id === current} icon="laptop" onPress={() => pick(l.id)} />
          ))}
        </View>
      ) : null}

      {laptop ? (
        <Card tint={laptop.online ? 'success' : 'warning'} style={{ gap: 8 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <Icon name="laptop" color={laptop.online ? 'success' : 'warning'} />
            <View style={{ flex: 1 }}>
              <Text v="titleS">{laptop.name}</Text>
              <Text v="bodyS" color="textSecondary">
                {laptop.online ? t('Awake and ready') : t('Asleep, off or offline · seen {when}', { when: t(ago(laptop.lastSeen) || 'never') })}
              </Text>
            </View>
          </View>
          {!laptop.online ? (
            <>
              <Text v="bodyS" color="textSecondary">
                {t('Jobs wait 15 minutes and clipboard, links and files wait a day, then arrive when it wakes.')}
              </Text>
              {laptop.canWake ? (
                <Button
                  v="secondary"
                  icon="power"
                  label={t('Wake it up (same Wi-Fi)')}
                  onPress={async () => tell((await wake()) ? t('I sent the wake-up signal. Give it a few seconds.') : t("I couldn't send the wake-up signal from here."))}
                />
              ) : null}
            </>
          ) : null}
        </Card>
      ) : null}
      {code && code.until > Date.now() ? (
        <Card tint="moon" style={{ alignItems: 'center' }}>
          <Text v="bodyS" color="textSecondary">{t('Code for another laptop')}</Text>
          <Text v="display" style={{ letterSpacing: 6 }}>{`${code.code.slice(0, 3)} ${code.code.slice(3)}`}</Text>
        </Card>
      ) : null}

      <Label>{t('TELL MY LAPTOP')}</Label>
      <Input value={wish} onChangeText={setWish} placeholder={t('e.g. open YouTube and play lo-fi')} icon="sparkles" onSubmitEditing={() => doWish(wish)} returnKeyType="send" />
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <View style={{ flex: 1 }}>
          <Button label={busy ? t('Working…') : t('Do it')} disabled={busy || !wish.trim()} onPress={() => doWish(wish)} />
        </View>
        <View style={{ flex: 1 }}>
          <Button v="secondary" icon="mic" label={listen.listening ? t('Listening…') : t('Say it')} onPress={() => (listen.listening ? listen.stop() : listen.start())} />
        </View>
      </View>
      {listen.partial ? <Text color="textSecondary">{listen.partial}</Text> : null}
      {msg ? (
        <Card tint="moon">
          <Text v="bodyS" accessibilityLiveRegion="polite">
            {msg}
          </Text>
        </Card>
      ) : null}

      <Label>{t('QUICK')}</Label>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {QUICK.map((q) => (
          <Chip key={q.label} icon={q.icon} label={t(q.label)} onPress={() => sendJob(q.job, t(q.label))} />
        ))}
        <Chip icon="power" label={t('Shut down')} onPress={() => confirm(t('Shut down the laptop?'), () => sendJob({ do: 'shutdown', confirmed: true }, t('Shut down')))} />
        <Chip icon="undo" label={t('Restart')} onPress={() => confirm(t('Restart the laptop?'), () => sendJob({ do: 'restart', confirmed: true }, t('Restart')))} />
      </View>

      <Label>{t('FIND A FILE ON IT')}</Label>
      <Input value={findQ} onChangeText={setFindQ} placeholder={t('e.g. CV, invoice, photo')} icon="search" returnKeyType="search" onSubmitEditing={() => findQ.trim() && sendJob({ do: 'find_files', query: findQ.trim() }, t('Find {q}', { q: findQ }))} />

      <Label>{t('CLIPBOARD')}</Label>
      <Card style={{ gap: 4 }}>
        <Row icon="copy" title={t('Clipboard sync')} sub={t('Copy on one, paste on the other')} right={<Toggle value={clipSync} onChange={(v) => { setClipSync(v); if (v) pushClipboard(true).catch(() => {}); }} />} />
        <Row icon="send" title={t('Send my clipboard now')} right="chev" onPress={async () => tell((await pushClipboard(true).catch(() => false)) ? t('Sent to the laptop.') : t('Your clipboard is empty.'))} />
      </Card>

      <Label>{t('RECENT')}</Label>
      {items.filter((i) => i.kind !== 'clip').slice(0, 15).map((i) => (
        <ItemCard key={i.id} item={i} onSendFile={(p, name) => sendJob({ do: 'send_file', path: p }, t('Send {name}', { name }))} />
      ))}
      {!items.length ? <Text color="textSecondary">{t('Nothing yet.')}</Text> : null}

      {laptop ? (
        <Button v="ghost" label={t('Unlink {name}', { name: laptop.name })} onPress={() => confirm(t('Unlink {name}?', { name: laptop.name }), () => unlink(laptop.id))} />
      ) : null}
    </Screen>
  );
}

function ItemCard({ item, onSendFile }: { item: LinkItem; onSendFile: (path: string, name: string) => void }) {
  const t = useT();
  const fromLaptop = item.from !== 'phone';
  const title =
    item.kind === 'job'
      ? item.body.do === 'screen_task'
        ? String(item.body.goal)
        : String(item.body.do).replace('_', ' ')
      : item.kind === 'file'
        ? String(item.body.name)
        : String(item.body.text ?? '').slice(0, 120);
  const state = item.kind === 'job' ? { queued: t('waiting'), taken: t('started'), working: t('working'), done: t('done'), failed: t("didn't work"), refused: t("didn't run"), expired: t('dropped'), seen: '' }[item.state] : fromLaptop ? t('from the laptop') : t('to the laptop');
  const files: { path: string; name: string }[] = item.body.data?.files ?? [];
  const isImage = item.kind === 'file' && String(item.body.type ?? '').startsWith('image/');
  return (
    <Card style={{ gap: 6 }}>
      <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
        <Icon name={item.kind === 'file' ? 'file' : item.kind === 'link' ? 'globe' : item.kind === 'job' ? 'laptop' : 'copy'} size={18} color="textSecondary" />
        <Text v="bodyS" style={{ flex: 1 }} numberOfLines={2}>
          {title}
        </Text>
        <Text v="label" color={item.state === 'failed' || item.state === 'refused' ? 'danger' : 'textSecondary'}>
          {state ?? ''}
        </Text>
      </View>
      {item.result ? <Text v="bodyS" color="textSecondary">{item.result}</Text> : null}
      {isImage ? <Image source={fileSource(item.id)} style={{ width: '100%', aspectRatio: 16 / 10, borderRadius: 12 }} contentFit="contain" accessibilityLabel={t('Picture of the laptop screen')} /> : null}
      {files.slice(0, 8).map((f) => (
        <Row key={f.path} icon="file" title={f.name} sub={t('Send to my phone')} right="chev" onPress={() => onSendFile(f.path, f.name)} />
      ))}
    </Card>
  );
}
