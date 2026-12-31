// Runs after every npm install. Smile ID's face module has one sum that Xcode gives up on
// ("unable to type-check this expression in reasonable time"); the same sum in small steps builds.
// It happens at install, not at build, so builds and updates always agree on the native code.
const fs = require('fs');
const path = require('path');

const file = path.join(
  __dirname,
  '../node_modules/@smileid/usesmileid_vision_face/ios/UseSmileIDVisionFaceModule/UseSmileIDVisionFaceLuma.swift',
);
const LONG_SUM = /return \(0\.\.<\(side \* side\)\)\.map \{ i in\s*\(0\.299 \* Double\(rgba\[i \* 4\]\)[^\n]*\n\s*\}/;
const SHORT_SUM = `return (0..<(side * side)).map { (i: Int) -> Double in
      let red: Double = 0.299 * Double(rgba[i * 4])
      let green: Double = 0.587 * Double(rgba[i * 4 + 1])
      let blue: Double = 0.114 * Double(rgba[i * 4 + 2])
      return (red + green + blue) / 255
    }`;

if (fs.existsSync(file)) {
  const code = fs.readFileSync(file, 'utf8');
  if (LONG_SUM.test(code)) fs.writeFileSync(file, code.replace(LONG_SUM, () => SHORT_SUM));
}
