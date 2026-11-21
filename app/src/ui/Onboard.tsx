import { type ReactNode } from 'react';
import { View } from 'react-native';
import { Dots, Header, Screen } from './kit';
import { Text } from './Text';

export const ONBOARD_STEPS = 6;

/** Frame shared by every onboarding step: back arrow, title, body, dots and buttons at the bottom. */
export function Onboard({ step, title, body, children, footer, back = true }: { step: number; title: string; body?: string; children?: ReactNode; footer: ReactNode; back?: boolean }) {
  return (
    <Screen
      footer={
        <>
          <Dots count={ONBOARD_STEPS} active={step} />
          {footer}
        </>
      }
    >
      {back ? <Header /> : <View style={{ height: 24 }} />}
      <View style={{ gap: 8 }}>
        <Text v="display">{title}</Text>
        {body ? (
          <Text v="body" color="textSecondary">
            {body}
          </Text>
        ) : null}
      </View>
      {children}
    </Screen>
  );
}
