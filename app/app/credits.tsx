import { Redirect } from 'expo-router';

// Paystack and Flutterwave send people back to kin://credits after paying.
export default function CreditsLink() {
  return <Redirect href="/settings/credits" />;
}
