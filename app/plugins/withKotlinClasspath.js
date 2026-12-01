// The Smile ID plugin pins the Kotlin compiler by finding a plain
// kotlin-gradle-plugin classpath line in android/build.gradle. The newer Expo
// template writes that line with a findProperty() check, which Smile ID can't
// find, so the build stops. Turn it back into the plain line first.
const { withProjectBuildGradle } = require('expo/config-plugins');

const CONDITIONAL = /classpath\(\s*kotlinVersion\s*\?[^\n]*kotlin-gradle-plugin[^\n]*\)/;

module.exports = function withKotlinClasspath(config) {
  return withProjectBuildGradle(config, (cfg) => {
    cfg.modResults.contents = cfg.modResults.contents.replace(
      CONDITIONAL,
      "classpath('org.jetbrains.kotlin:kotlin-gradle-plugin')",
    );
    return cfg;
  });
};
