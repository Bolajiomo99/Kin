import { HStack, Image, Spacer, Text, VStack } from '@expo/ui/swift-ui';
import { accessibilityElement, accessibilityLabel, containerBackground, font, foregroundStyle, frame, lineLimit, minimumScaleFactor, resizable, widgetURL } from '@expo/ui/swift-ui/modifiers';
import { createWidget, type WidgetEnvironment } from 'expo-widgets';

// The fox on the iPhone's Home Screen and Lock Screen. iPhones don't let an app float over others,
// so this is where Kin lives when the app is closed. Tapping it opens Kin already listening.

export type KinWidgetProps = {
  /** file:// picture in the shared widgets folder, or empty before Kin was first opened. */
  art: string;
  small: string;
  name: string;
  line: string;
  hint: string;
  url: string;
};

// Runs on its own inside the widget: everything it needs is a prop or written inside.
const KinWidgetView = (props: KinWidgetProps, env: WidgetEnvironment) => {
  'widget';
  const family = env.widgetFamily;
  const link = widgetURL(props.url);
  const label = accessibilityLabel(`${props.name}. ${props.line} ${props.hint}`);
  const one = accessibilityElement('ignore');
  if (family === 'accessoryCircular') {
    return (
      <VStack modifiers={[containerBackground('#00000000', 'widget'), link, one, label]}>
        <Image systemName="mic.fill" size={22} />
        <Text modifiers={[font({ size: 11, weight: 'bold' }), lineLimit(1), minimumScaleFactor(0.6)]}>{props.name}</Text>
      </VStack>
    );
  }
  if (family === 'accessoryRectangular') {
    return (
      <HStack spacing={8} modifiers={[containerBackground('#00000000', 'widget'), link, one, label]}>
        <Image systemName="mic.fill" size={20} />
        <VStack alignment="leading">
          <Text modifiers={[font({ size: 14, weight: 'bold' }), lineLimit(1)]}>{props.name}</Text>
          <Text modifiers={[font({ size: 12 }), lineLimit(2)]}>{props.hint}</Text>
        </VStack>
        <Spacer />
      </HStack>
    );
  }
  const wide = family === 'systemMedium';
  const side = wide ? 118 : 84;
  const fox = props.art ? <Image uiImage={props.art} modifiers={[resizable(), frame({ width: side, height: side })]} /> : <Image systemName="sparkles" size={40} color="#F5B547" />;
  const words = (
    <VStack alignment={wide ? 'leading' : 'center'} spacing={3}>
      <Text modifiers={[font({ size: wide ? 18 : 14, weight: 'bold', design: 'rounded' }), foregroundStyle('#FFF4D6'), lineLimit(2), minimumScaleFactor(0.7)]}>{props.line}</Text>
      <Text modifiers={[font({ size: 12, weight: 'semibold', design: 'rounded' }), foregroundStyle('#F5B547'), lineLimit(1), minimumScaleFactor(0.7)]}>{props.hint}</Text>
    </VStack>
  );
  if (wide) {
    return (
      <HStack spacing={12} modifiers={[containerBackground('#2B2466', 'widget'), link, one, label]}>
        {fox}
        {words}
        <Spacer />
      </HStack>
    );
  }
  return (
    <VStack spacing={4} modifiers={[containerBackground('#2B2466', 'widget'), link, one, label]}>
      {fox}
      {words}
    </VStack>
  );
};

export default createWidget<KinWidgetProps>('KinWidget', KinWidgetView, {
  art: '',
  small: '',
  name: 'Kin',
  line: 'I am right here.',
  hint: 'Tap to talk',
  url: 'kin://chat?voice=1',
});
