import { Linking, Platform } from 'react-native';
import * as Notifications from 'expo-notifications';
import { requestRecordingPermissionsAsync, getRecordingPermissionsAsync } from 'expo-audio';
import { KinOverlay } from '../../modules/kin-overlay';

export type PermId = 'notify' | 'mic' | 'overlay';

/** iPhones don't let apps float over others, so there is nothing to ask for. */
export const permIds: PermId[] = Platform.OS === 'ios' ? ['notify', 'mic'] : ['notify', 'mic', 'overlay'];

export async function hasPerm(id: PermId): Promise<boolean> {
  if (id === 'notify') return (await Notifications.getPermissionsAsync()).granted;
  if (id === 'mic') return (await getRecordingPermissionsAsync()).granted;
  return KinOverlay?.canDrawOverlays() ?? false;
}

export async function askPerm(id: PermId): Promise<boolean> {
  if (id === 'notify') return (await Notifications.requestPermissionsAsync()).granted;
  if (id === 'mic') return (await requestRecordingPermissionsAsync()).granted;
  if (Platform.OS === 'android') {
    if (KinOverlay) KinOverlay.openOverlaySettings();
    else await Linking.openSettings();
  }
  return false;
}
