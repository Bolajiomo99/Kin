import { Redirect } from 'expo-router';

/** The games now live on the Play tab. */
export default function Games() {
  return <Redirect href="/(tabs)/play" />;
}
