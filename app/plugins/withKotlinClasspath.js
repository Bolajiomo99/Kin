// Two small fixes so the Smile ID face check builds on the newer Expo template.
//
// 1. Smile ID pins the Kotlin compiler by finding a plain kotlin-gradle-plugin
//    classpath line in android/build.gradle. The template writes that line with a
//    findProperty() check, which Smile ID can't find, so turn it back first.
// 2. Expo keeps AGP 9's built-in Kotlin switched off (android.builtInKotlin=false).
//    @smileid/kamera only applies the kotlin-android plugin on AGP 8, so on AGP 9
//    with built-in Kotlin off it has no Kotlin at all and its kotlin {} block fails.
//    Give it the plugin as soon as it becomes an Android library.
// 3. @smileid/usesmileid_bridge uses the namespace com.usesmileid.bridge, and so
//    does the com.usesmileid:bridge library it pulls in, which stops the manifest
//    merge. It has no resources or manifest of its own, so give it its own name.
const { withProjectBuildGradle } = require('expo/config-plugins');

const CONDITIONAL = /classpath\(\s*kotlinVersion\s*\?[^\n]*kotlin-gradle-plugin[^\n]*\)/;
const MARK = '// kin: smileid build fixes';
const KAMERA_KOTLIN = `
${MARK}
subprojects { p ->
  if (p.name == 'smileid_kamera' && findProperty('android.builtInKotlin') != 'true') {
    p.plugins.withId('com.android.library') {
      p.apply plugin: 'org.jetbrains.kotlin.android'
    }
  }
  if (p.name == 'smileid-usesmileid_bridge') {
    p.plugins.withId('com.android.library') {
      p.extensions.getByName('androidComponents').finalizeDsl { ext ->
        ext.namespace = 'com.usesmileid.bridge.rn'
      }
    }
  }
}
`;

module.exports = function withKotlinClasspath(config) {
  return withProjectBuildGradle(config, (cfg) => {
    let text = cfg.modResults.contents.replace(CONDITIONAL, "classpath('org.jetbrains.kotlin:kotlin-gradle-plugin')");
    if (!text.includes(MARK)) text += KAMERA_KOTLIN;
    cfg.modResults.contents = text;
    return cfg;
  });
};
