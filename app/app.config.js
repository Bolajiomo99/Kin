// Two builds from one codebase:
//   KIN_FLAVOR=play  -> Google Play (com.bolaji.kin)
//   KIN_FLAVOR=full  -> Full APK from the website (com.bolaji.kin.full): calls and SMS
//   + KIN_HELPER=1   -> Full+ : also the phone helper and notification reading
// The iPhone build has one flavor (com.bolaji.kin); see plugins/withKinIos.js.
module.exports = ({ config }) => {
  const flavor = process.env.KIN_FLAVOR === 'full' ? 'full' : 'play';
  // Full+ adds the phone helper and notification reading (see lib/flavor.ts).
  const helper = flavor === 'full' && process.env.KIN_HELPER === '1';
  const apiUrl = process.env.KIN_API_URL || config.extra.apiUrl;
  return {
    ...config,
    // Says which native build an update can run on. It follows the native code itself, so an update
    // can never land on an app that is missing something it needs. scripts/publish-updates.mjs sets
    // KIN_RUNTIME after checking that the native side really is the same.
    runtimeVersion: process.env.KIN_RUNTIME || { policy: 'fingerprint' },
    android: {
      ...config.android,
      package: flavor === 'full' ? 'com.bolaji.kin.full' : config.android.package,
    },
    plugins: [...config.plugins, ['./plugins/withKinAndroid', { flavor, helper, scheme: config.scheme }], './plugins/withKotlinClasspath', './plugins/withKinIos'],
    extra: { ...config.extra, apiUrl, flavor, helper },
  };
};
