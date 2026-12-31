import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { router } from 'expo-router';
import { hasSession } from '@/lib/api';
import { creditStore } from '@/lib/flavor';
import { currencies, formatMoney, priceCurrency } from '@/lib/money';
import { useCredits, type Pack } from '@/state/credits';
import { useSettings } from '@/state/settings';
import { Button, Card, Chip, Header, Label, Pill, Row, Screen } from '@/ui/kit';
import { Icon } from '@/ui/Icon';
import { useTheme } from '@/theme/ThemeProvider';
import { Text } from '@/ui/Text';
import { formatLocale, useT } from '@/i18n';

export default function Credits() {
  const t = useT();
  const c = useCredits();
  const { c: col } = useTheme();
  const { language, priceCurrency: picked, set } = useSettings();
  const [note, setNote] = useState<string | null>(null);
  const [choosing, setChoosing] = useState(false);
  const signedIn = hasSession();
  const kind = creditStore();
  const inStore = kind !== 'paystack';
  const ios = kind === 'apple';
  const num = (n: number) => n.toLocaleString(formatLocale[language]);

  useEffect(() => {
    c.refresh();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [picked]);

  const buy = async (p: Pack) => {
    setNote(null);
    const ok = await c.buy(p);
    setNote(ok ? t('Yay! {n} credits added.', { n: num(p.credits) }) : t("That didn't go through. You weren't charged for credits you didn't get."));
  };

  // What you pay, in the currency it is charged in (naira unless the owner has switched yours on).
  const pay = (p: Pack) => formatMoney(p.price ?? { currency: 'NGN', amount: p.naira });
  const packs = ios ? c.packs.filter((p) => p.storePrice) : c.packs;
  const converted = c.packs.some((p) => p.local);
  // The App Store only sells packs once Apple has approved them, so wait until it knows their price.
  const store = ios ? !!c.apple && c.packs.some((p) => p.storePrice) : c[kind];

  return (
    <Screen>
      <Header title={t('Kin credits')} />
      <Text color="soft">
        {t('Credits let me give you full, smart answers without your own Claude key. Without them I still answer quick questions for free from Wikipedia and the web.')}
      </Text>

      <Card tint="lav" style={{ gap: 6, alignItems: 'center', paddingVertical: 22 }}>
        <Icon name="sparkles" size={28} color="lav" />
        <Text v="display">{num(c.balance)}</Text>
        <Text v="bodyS" color="textSecondary">
          {t('credits left · a normal question uses about 40 to 100')}
        </Text>
      </Card>

      {!signedIn ? (
        <Card style={{ gap: 10 }}>
          <Text>{t('Make an account first so your credits stay safe, even if you change phones.')}</Text>
          <Button label={t('Create an account')} onPress={() => router.push('/account/sign-up')} />
        </Card>
      ) : !c.ready || !store ? (
        <Card>
          <Text color="textSecondary">{c.loaded ? t('Credits are almost ready. Check back soon!') : t('Loading…')}</Text>
        </Card>
      ) : (
        <>
          <Label>{t('BUY CREDITS')}</Label>
          {packs.map((p, i) => {
            const best = i === packs.length - 1 && packs.length > 1;
            const bonus = p.credits > p.naira ? t('{pct}% bonus', { pct: Math.round((p.credits / p.naira - 1) * 100) }) : null;
            // The phone's store shows its own price in the person's currency. Paystack shows what is charged,
            // plus the same amount in their currency when it's charged in another one.
            const priceLine = inStore ? p.storePrice ?? 'Google Play' : p.local ? t('about {local} · you pay {pay}', { local: formatMoney(p.local), pay: pay(p) }) : pay(p);
            return (
              <Card key={p.id} style={[{ gap: 10 }, best && { borderWidth: 2, borderColor: col.gold }]}>
                {best ? <Pill icon="star" label={t('Best value')} /> : null}
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                  <View style={{ flex: 1 }}>
                    <Text v="titleM">{t('{n} credits', { n: num(p.credits) })}</Text>
                    <Text v="bodyS" color="textSecondary">
                      {[priceLine, bonus].filter(Boolean).join(' · ')}
                    </Text>
                  </View>
                  <View style={{ minWidth: 120 }}>
                    <Button label={c.buying === p.id ? t('Opening…') : inStore ? (p.storePrice ?? t('Buy')) : t('Pay {price}', { price: pay(p) })} disabled={!!c.buying} onPress={() => buy(p)} />
                  </View>
                </View>
              </Card>
            );
          })}
          {note ? <Text center>{note}</Text> : null}
          <Text v="bodyS" color="textSecondary">
            {ios ? t('Paid securely through the App Store, in your own currency.') : inStore ? t('Paid securely through Google Play, in your own currency.') : t('Paid securely with Paystack: card, bank transfer or USSD.')} {t("Credits never expire and can't be refunded, so anything you don't use stays for later.")}
          </Text>
          {!inStore && converted ? (
            <Text v="bodyS" color="textSecondary">
              {t('Prices in your currency are a guide, using today’s exchange rate. Paystack charges the amount after "you pay", and your bank changes it into your money, so your statement can differ a little.')}
            </Text>
          ) : null}
          {!inStore ? (
            <Card style={{ gap: 8 }}>
              <Row icon="globe" title={t('Show prices in')} sub={picked ? picked : t('My phone’s currency ({cur})', { cur: priceCurrency() })} right="chev" onPress={() => setChoosing(!choosing)} />
              {choosing ? (
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                  <Chip label={t('My phone’s currency')} on={!picked} onPress={() => (set({ priceCurrency: null }), setChoosing(false))} />
                  {currencies.map((cur) => (
                    <Chip key={cur} label={cur} on={picked === cur} onPress={() => (set({ priceCurrency: cur }), setChoosing(false))} />
                  ))}
                </View>
              ) : null}
            </Card>
          ) : null}
        </>
      )}

      <Card>
        <Row icon="key" title={t('Use my own Claude key instead')} sub={ios ? t('For people who already have one') : t('No credits needed, you pay Anthropic directly')} right="chev" onPress={() => router.push('/settings/key')} />
      </Card>
    </Screen>
  );
}
