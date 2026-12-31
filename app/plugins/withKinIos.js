const fs = require('fs');
const path = require('path');
const { withDangerousMod, withInfoPlist, IOSConfig } = require('expo/config-plugins');

// Smile ID's face module has one sum that Xcode gives up on ("unable to type-check this
// expression in reasonable time"). The same sum in small steps builds fine.
const LONG_SUM = /return \(0\.\.<\(side \* side\)\)\.map \{ i in\s*\(0\.299 \* Double\(rgba\[i \* 4\]\)[^\n]*\n\s*\}/;
const SHORT_SUM = `return (0..<(side * side)).map { (i: Int) -> Double in
      let red: Double = 0.299 * Double(rgba[i * 4])
      let green: Double = 0.587 * Double(rgba[i * 4 + 1])
      let blue: Double = 0.114 * Double(rgba[i * 4 + 2])
      return (red + green + blue) / 255
    }`;

function splitLongSum(root) {
  const pkg = path.dirname(require.resolve('@smileid/usesmileid_vision_face/package.json', { paths: [root] }));
  const file = path.join(pkg, 'ios/UseSmileIDVisionFaceModule/UseSmileIDVisionFaceLuma.swift');
  if (!fs.existsSync(file)) return;
  const code = fs.readFileSync(file, 'utf8');
  if (LONG_SUM.test(code)) fs.writeFileSync(file, code.replace(LONG_SUM, () => SHORT_SUM));
}

// iPhone setup: Siri shortcuts go into the app itself (Apple only looks for them there), and
// Kin doesn't ask to play sound in the background because it never does.
module.exports = function withKinIos(config) {
  config = IOSConfig.XcodeProjectFile.withBuildSourceFile(config, {
    filePath: 'KinShortcuts.swift',
    contents: fs.readFileSync(path.join(__dirname, 'ios', 'KinShortcuts.swift'), 'utf8'),
    overwrite: true,
  });
  config = withDangerousMod(config, [
    'ios',
    (c) => {
      splitLongSum(c.modRequest.projectRoot);
      return c;
    },
  ]);
  return withInfoPlist(config, (c) => {
    const modes = (c.modResults.UIBackgroundModes ?? []).filter((m) => m !== 'audio');
    if (modes.length) c.modResults.UIBackgroundModes = modes;
    else delete c.modResults.UIBackgroundModes;
    return c;
  });
};
