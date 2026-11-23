import { View } from 'react-native';
import { KinOverlay } from '../../modules/kin-overlay';
import { hasPhoneHelper } from '@/lib/flavor';
import { Card, Label, Row } from '@/ui/kit';
import { Text } from '@/ui/Text';
import { useT } from '@/i18n';

type Tr = ReturnType<typeof useT>;

// WhatsApp and the other chat and social apps Kin works with, and how far it can go with each
// in this build. Nothing here signs in to those apps: Kin works through the phone itself.

const CHATS = ['WhatsApp', 'Telegram', 'SMS', 'Messenger'];
const SOCIALS = ['YouTube', 'Instagram', 'Facebook', 'X', 'TikTok', 'LinkedIn', 'Snapchat'];

export type SocialLevel = 'helper' | 'helperOff' | 'full' | 'play';

export function socialLevel(): SocialLevel {
  const full = KinOverlay?.isFullBuild() ?? false;
  if (!full) return 'play';
  if (!hasPhoneHelper()) return 'full';
  return KinOverlay?.isNotificationAccessOn() && KinOverlay?.isAccessibilityOn() ? 'helper' : 'helperOff';
}

function chatSub(app: string, level: SocialLevel, t: Tr): string {
  if (level === 'helper') return t('Reads new messages and replies for you. I ask before sending.');
  if (level === 'helperOff') return t('Turn on message access below so I can read and reply');
  if (level === 'full' && app === 'SMS') return t('I can text for you. I ask before sending.');
  return t('I write it and open {app} ready. You press send.', { app });
}

function socialSub(app: string, level: SocialLevel, t: Tr): string {
  if (level === 'helper')
    return app === 'YouTube'
      ? t("I post for you, save videos with {app}'s own download button, and reply. Always with your OK.", { app })
      : t("I post for you, save posts with {app}'s own download button, and reply. Always with your OK.", { app });
  return app === 'YouTube' ? t('I write the post or reply and open {app} with it, and save videos you like', { app }) : t('I write the post or reply and open {app} with it, and save posts you like', { app });
}

export function SocialApps({ compact = false }: { compact?: boolean }) {
  const t = useT();
  const level = socialLevel();
  const ready = level === 'helper';
  return (
    <View style={{ gap: 10 }}>
      <Label>{t('CHATS')}</Label>
      <Card style={{ gap: 4 }}>
        {CHATS.map((a) => (
          <Row key={a} icon="message" iconColor={ready ? 'success' : 'gold'} title={a === 'SMS' ? t('SMS') : a} sub={chatSub(a, level, t)} />
        ))}
      </Card>
      {compact ? null : (
        <>
          <Label>{t('SOCIAL APPS')}</Label>
          <Card style={{ gap: 4 }}>
            {SOCIALS.map((a) => (
              <Row key={a} icon="share" title={a} sub={socialSub(a, level, t)} />
            ))}
          </Card>
        </>
      )}
    </View>
  );
}

/** What each version of Kin can do with messages, so people know which one to get. */
export function BuildCompare() {
  const t = useT();
  const level = socialLevel();
  const here = level === 'play' ? 'Google Play' : level === 'full' ? 'Kin Full' : 'Kin Full+';
  return (
    <Card tint="moon" style={{ gap: 6 }}>
      <Text v="titleS">{t('Which Kin does what')}</Text>
      <Text v="bodyS">{t('• Google Play: I write messages and posts and open the app ready to send.')}</Text>
      <Text v="bodyS">{t('• Kin Full: the same, plus I can call and text for you.')}</Text>
      <Text v="bodyS">{t('• Kin Full+: I also read your WhatsApp, Telegram and other messages, tell you what you missed, reply, post and save videos by tapping through the apps for you. I always ask before sending or posting.')}</Text>
      <Text v="bodyS" color="textSecondary">
        {t('You have {build}. Kin Full and Full+ are on kinmi.me.', { build: here })}
      </Text>
    </Card>
  );
}
