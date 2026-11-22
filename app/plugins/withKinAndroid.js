// Adds what Kin needs to the Android manifest.
// Both builds: lock-screen wake-up for "Hey Kin" and the deep link scheme.
// Full build only: calls and SMS. Full+ adds the phone helper (Accessibility) and notification access.
const { withAndroidManifest, AndroidConfig } = require('expo/config-plugins');

const FULL_PERMISSIONS = ['android.permission.CALL_PHONE', 'android.permission.SEND_SMS', 'android.permission.READ_CONTACTS', 'android.permission.READ_PHONE_STATE', 'android.permission.USE_FULL_SCREEN_INTENT'];

function addMeta(app, name, value) {
  app['meta-data'] = (app['meta-data'] || []).filter((m) => m.$['android:name'] !== name);
  app['meta-data'].push({ $: { 'android:name': name, 'android:value': value } });
}

function addService(app, service) {
  app.service = (app.service || []).filter((s) => s.$['android:name'] !== service.$['android:name']);
  app.service.push(service);
}

module.exports = function withKinAndroid(config, { flavor = 'play', helper = false, scheme = 'kin' } = {}) {
  return withAndroidManifest(config, (cfg) => {
    const manifest = cfg.modResults;
    const app = AndroidConfig.Manifest.getMainApplicationOrThrow(manifest);
    addMeta(app, 'kin.flavor', flavor);
    addMeta(app, 'kin.scheme', scheme);
    addMeta(app, 'kin.helper', String(!!helper));

    const main = AndroidConfig.Manifest.getMainActivityOrThrow(manifest);
    main.$['android:showWhenLocked'] = 'true';
    main.$['android:turnScreenOn'] = 'true';
    main.$['android:launchMode'] = 'singleTask';

    if (flavor === 'full') {
      const root = manifest.manifest;
      root['uses-permission'] = root['uses-permission'] || [];
      for (const p of FULL_PERMISSIONS) {
        if (!root['uses-permission'].some((x) => x.$['android:name'] === p)) root['uses-permission'].push({ $: { 'android:name': p } });
      }
    }
    // Play Protect blocks browser installs of apps with these two services, so only Full+ has them.
    if (flavor === 'full' && helper) {
      addService(app, {
        $: {
          'android:name': 'com.bolaji.kin.overlay.KinAccessibilityService',
          'android:exported': 'false',
          'android:label': 'Kin phone helper',
          'android:permission': 'android.permission.BIND_ACCESSIBILITY_SERVICE',
        },
        'intent-filter': [{ action: [{ $: { 'android:name': 'android.accessibilityservice.AccessibilityService' } }] }],
        'meta-data': [{ $: { 'android:name': 'android.accessibilityservice', 'android:resource': '@xml/kin_accessibility' } }],
      });
      addService(app, {
        $: {
          'android:name': 'com.bolaji.kin.overlay.KinNotificationListener',
          'android:exported': 'false',
          'android:label': 'Kin',
          'android:permission': 'android.permission.BIND_NOTIFICATION_LISTENER_SERVICE',
        },
        'intent-filter': [{ action: [{ $: { 'android:name': 'android.service.notification.NotificationListenerService' } }] }],
      });
    }
    return cfg;
  });
};
