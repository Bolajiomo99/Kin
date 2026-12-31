import { HStack, Image, Spacer, Text, VStack } from '@expo/ui/swift-ui';
import { activityBackgroundTint, font, foregroundStyle, frame, lineLimit, padding, resizable } from '@expo/ui/swift-ui/modifiers';
import { createLiveActivity, type LiveActivityEnvironment } from 'expo-widgets';

// Kin on the Lock Screen and in the Dynamic Island while you use other apps: the closest an iPhone
// allows to the floating fox. iOS ends it by itself after about eight hours.

export type KinLiveProps = { art: string; small: string; name: string; line: string; hint: string };

const KinLiveView = (props: KinLiveProps, _env: LiveActivityEnvironment) => {
  'widget';
  const face = (side: number, uri: string) => (uri ? <Image uiImage={uri} modifiers={[resizable(), frame({ width: side, height: side })]} /> : <Image systemName="sparkles" size={side * 0.7} color="#F5B547" />);
  return {
    banner: (
      <HStack spacing={12} modifiers={[padding({ all: 14 }), activityBackgroundTint('#2B2466')]}>
        {face(56, props.small)}
        <VStack alignment="leading" spacing={2}>
          <Text modifiers={[font({ size: 16, weight: 'bold', design: 'rounded' }), foregroundStyle('#FFF4D6'), lineLimit(2)]}>{props.line}</Text>
          <Text modifiers={[font({ size: 13, weight: 'semibold', design: 'rounded' }), foregroundStyle('#F5B547'), lineLimit(1)]}>{props.hint}</Text>
        </VStack>
        <Spacer />
        <Image systemName="mic.fill" size={20} color="#F5B547" />
      </HStack>
    ),
    compactLeading: face(24, props.small),
    compactTrailing: <Image systemName="mic.fill" size={14} color="#F5B547" />,
    minimal: face(22, props.small),
    expandedLeading: face(48, props.small),
    expandedCenter: <Text modifiers={[font({ size: 16, weight: 'bold', design: 'rounded' }), lineLimit(2)]}>{props.line}</Text>,
    expandedTrailing: <Image systemName="mic.fill" size={22} color="#F5B547" />,
    expandedBottom: <Text modifiers={[font({ size: 13, design: 'rounded' }), foregroundStyle('#F5B547')]}>{props.hint}</Text>,
  };
};

export default createLiveActivity<KinLiveProps>('KinLive', KinLiveView);
