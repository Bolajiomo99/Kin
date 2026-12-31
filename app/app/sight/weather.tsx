import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator } from 'react-native';
import { whyNot, here, leaving, sightApi, useTell } from '@/lib/sight';
import { Button, Header, Screen, SightAnswer, Text } from '@/ui/sight/kit';
import { useT } from '@/i18n';

// Today's weather, said out loud, with warnings for heavy rain, floods or great heat.

export default function WeatherScreen() {
  const t = useT();
  const [text, tell] = useTell();
  const [busy, setBusy] = useState(true);

  const load = useCallback(async () => {
    setBusy(true);
    try {
      const pt = await here();
      const w = await sightApi.weather(pt?.lat, pt?.lon);
      // Without a location the forecast is for Lagos, and saying so matters outside Lagos.
      tell([pt ? '' : t('I do not know where you are, so this is for Lagos.'), w.speech, ...w.alerts.map((a) => a.text)].filter(Boolean).join(' '));
    } catch (e) {
      tell(whyNot(e));
    } finally {
      setBusy(false);
    }
  }, [t, tell]);

  useEffect(() => {
    load();
    return leaving;
  }, [load]);

  return (
    <Screen>
      <Header title={t('Weather')} />
      {busy ? <ActivityIndicator size="large" /> : <SightAnswer text={text} />}
      <Button v="secondary" icon="sun" label={t('Check again')} onPress={load} />
      <Text v="bodyS" color="muted">{t('Forecast from MET Norway and Open-Meteo')}</Text>
    </Screen>
  );
}
