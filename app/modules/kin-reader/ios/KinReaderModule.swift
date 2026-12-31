import ExpoModulesCore
import ImageIO
import Vision

/// Reads the words in a photo with Apple's own reader. The picture never leaves the phone.
public class KinReaderModule: Module {
  public func definition() -> ModuleDefinition {
    Name("KinReader")

    AsyncFunction("readText") { (uri: URL) -> [String: Any] in
      let request = VNRecognizeTextRequest()
      request.recognitionLevel = .accurate
      request.usesLanguageCorrection = true
      // The handler needs telling which way up the photo was taken.
      var way = CGImagePropertyOrientation.up
      if let source = CGImageSourceCreateWithURL(uri as CFURL, nil),
        let notes = CGImageSourceCopyPropertiesAtIndex(source, 0, nil) as? [CFString: Any],
        let raw = notes[kCGImagePropertyOrientation] as? UInt32,
        let found = CGImagePropertyOrientation(rawValue: raw) {
        way = found
      }
      try VNImageRequestHandler(url: uri, orientation: way, options: [:]).perform([request])
      let lines = (request.results ?? []).compactMap { $0.topCandidates(1).first?.string }
      return ["text": lines.joined(separator: "\n"), "lines": lines.count]
    }
  }
}
