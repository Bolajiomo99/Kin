import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { router } from 'expo-router';
import { hasSession } from '@/lib/api';
import { isPlayBuild } from '@/lib/flavor';
import { useCredits, type Pack } from '@/state/credits';
import { Button, Card, Header, Label, Row, Screen } from '@/ui/kit';
import { Text } from '@/ui/Text';
import { useT } from '@/i18n';

const naira = (n: number) => `₦${n.toLocaleString('en-NG')}`;

export default function Credits() {
  const t = useT();
  const c = useCredits();
  const [note, setNote] = useState<string | null>(null);
  const signedIn = hasSession();

  useEffect(() => {
    c.refresh();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const buy = async (p: Pack) => {
    setNote(null);
    const ok = await c.buy(p);
    setNote(ok ? `Yay! ${p.credits.toLocaleString()} credits added.` : "That didn't go through. You weren't charged for credits you didn't get.");
  };

  const store = isPlayBuild() ? c.play : c.paystack;

  return (
    <Screen>
      <Header title={t('Kin credits')} />
      <Text color="textSecondary">
        {t('Credits let me give you full, smart answers without your own Claude key. Without them I still answer quick questions for free from Wikipedia and the web.')}
      </Text>

      <Card style={{ gap: 6 }}>
        <Text v="display">{c.balance.toLocaleString()}</Text>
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
          {c.packs.map((p) => {
            const bonus = p.credits > p.naira ? ` · ${Math.round((p.credits / p.naira - 1) * 100)}% bonus` : '';
            return (
              <Card key={p.id} style={{ gap: 10 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                  <View style={{ flex: 1 }}>
                    <Text v="titleM">{p.credits.toLocaleString()} credits</Text>
                    <Text v="bodyS" color="textSecondary">
                      {isPlayBuild() ? t('Google Play') : naira(p.naira)}
                      {bonus}
                    </Text>
                  </View>
                  <View style={{ minWidth: 120 }}>
                    <Button label={c.buying === p.id ? t('Opening…') : isPlayBuild() ? t('Buy') : `Pay ${naira(p.naira)}`} disabled={!!c.buying} onPress={() => buy(p)} />
                  </View>
                </View>
              </Card>
            );
          })}
          {note ? <Text center>{note}</Text> : null}
          <Text v="bodyS" color="textSecondary">
            {isPlayBuild() ? t('Paid securely through Google Play.') : t('Paid securely with Paystack: card, bank transfer or USSD.')} Credits don't expire.
          </Text>
        </>
      )}

      <Card>
        <Row icon="key" title={t('Use my own Claude key instead')} sub={t('No credits needed, you pay Anthropic directly')} right="chev" onPress={() => router.push('/settings/key')} />
      </Card>
    </Screen>
  );
}
