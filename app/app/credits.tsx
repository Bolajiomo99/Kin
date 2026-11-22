import { Redirect } from 'expo-router';

// Paystack sends people back to kin://credits after paying.
export default function CreditsLink() {
  return <Redirect href="/settings/credits" />;
}
