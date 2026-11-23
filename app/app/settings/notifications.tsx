import { useSettings } from '@/state/settings';
import { Card, Header, Label, Row, Screen } from '@/ui/kit';
import { useT } from '@/i18n';

export default function NotificationSettings() {
  const t = useT();
  const { notify, set } = useSettings();
  const n = (p: Partial<typeof notify>) => set({ notify: { ...notify, ...p } });
  return (
    <Screen>
      <Header title={t('Notifications')} />
      <Label>{t('HOW I TELL YOU')}</Label>
      <Card style={{ gap: 4 }}>
        <Row icon="volume" title={t('Say it out loud')} value={notify.speak} onToggle={(v) => n({ speak: v })} />
        <Row icon="chat" title={t('Speech bubble on screen')} value={notify.bubble} onToggle={(v) => n({ bubble: v })} />
        <Row icon="bell" title={t('Phone notifications')} value={notify.push} onToggle={(v) => n({ push: v })} />
      </Card>
      <Label>{t('WHAT I TELL YOU')}</Label>
      <Card style={{ gap: 4 }}>
        <Row icon="mail" title={t('Important email')} value={notify.email} onToggle={(v) => n({ email: v })} />
        <Row icon="calendar" title={t('Upcoming events')} value={notify.events} onToggle={(v) => n({ events: v })} />
        <Row icon="check" title={t('When I finish a job')} value={notify.done} onToggle={(v) => n({ done: v })} />
        <Row icon="shield" title={t('When I need your OK')} sub={t('Always on, so nothing happens without you')} value={true} />
        <Row icon="bowl" title={t("When I'm hungry")} sub={t('Gentle, never naggy')} value={notify.hungry} onToggle={(v) => n({ hungry: v })} />
        <Row icon="star" title={t('Level ups')} value={notify.levels} onToggle={(v) => n({ levels: v })} />
      </Card>
    </Screen>
  );
}
