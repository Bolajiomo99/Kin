import { useEffect, useState } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { here, sightApi, speak } from '@/lib/sight';
import { Button, Header, Screen } from '@/ui/sight/kit';
import { SightAnswer } from '@/ui/sight/kit';
import { useT } from '@/i18n';

// Today's weather, said out loud, with warnings for heavy rain, floods or great heat.

export default function WeatherScreen() {
  const t = useT();
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(true);

  const load = async () => {
    setBusy(true);
    try {
      const pt = await here();
      const w = await sightApi.weather(pt?.lat, pt?.lon);
      const all = [w.speech, ...w.alerts.map((a) => a.text)].join(' ');
      setText(all);
      speak(all);
    } catch {
      const line = "I couldn't get the weather. Check the internet and try again.";
      setText(line);
      speak(line);
    } finally {
      setBusy(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  return (
    <Screen>
      <Header title={t('Weather')} />
      <View style={{ gap: 12 }}>
        {busy ? <ActivityIndicator size="large" /> : <SightAnswer text={text} />}
        <Button v="secondary" icon="sun" label={t('Check again')} onPress={load} />
      </View>
    </Screen>
  );
}
