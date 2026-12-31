const fs = require('fs');
const path = require('path');
const { withInfoPlist, IOSConfig } = require('expo/config-plugins');

// iPhone setup: Siri shortcuts go into the app itself (Apple only looks for them there), and
// Kin doesn't ask to play sound in the background because it never does.
module.exports = function withKinIos(config) {
  config = IOSConfig.XcodeProjectFile.withBuildSourceFile(config, {
    filePath: 'KinShortcuts.swift',
    contents: fs.readFileSync(path.join(__dirname, 'ios', 'KinShortcuts.swift'), 'utf8'),
    overwrite: true,
  });
  return withInfoPlist(config, (c) => {
    const modes = (c.modResults.UIBackgroundModes ?? []).filter((m) => m !== 'audio');
    if (modes.length) c.modResults.UIBackgroundModes = modes;
    else delete c.modResults.UIBackgroundModes;
    return c;
  });
};
