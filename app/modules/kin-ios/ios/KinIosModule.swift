import AVFoundation
import Contacts
import ExpoModulesCore
import MessageUI
import UIKit

// Kin's iPhone side. Siri shortcuts leave the page they want in UserDefaults (see
// plugins/ios/KinShortcuts.swift) and this module hands it to the app.

public class KinIosModule: Module {
  static let shortcutKey = "kin.pendingShortcut"
  static let shortcutPosted = Notification.Name("KinShortcutPosted")

  private var texter: MessageSheet?
  private var recorder: AVAudioRecorder?
  private var observer: NSObjectProtocol?

  public func definition() -> ModuleDefinition {
    Name("KinIos")

    Events("onShortcut")

    OnStartObserving {
      self.observer = NotificationCenter.default.addObserver(forName: Self.shortcutPosted, object: nil, queue: .main) { [weak self] _ in
        self?.sendEvent("onShortcut", [:])
      }
    }

    OnStopObserving {
      if let observer = self.observer { NotificationCenter.default.removeObserver(observer) }
      self.observer = nil
    }

    /// The page a Siri shortcut asked for, taken once. Old ones (over a minute) are dropped.
    Function("takeShortcut") { () -> String? in
      let store = UserDefaults.standard
      guard let saved = store.dictionary(forKey: Self.shortcutKey) else { return nil }
      store.removeObject(forKey: Self.shortcutKey)
      guard let page = saved["page"] as? String, let at = saved["at"] as? Double else { return nil }
      return Date().timeIntervalSince1970 - at < 60 ? page : nil
    }

    Function("canText") { () -> Bool in
      MFMessageComposeViewController.canSendText()
    }

    /// Opens Apple's message sheet, already written. The person presses send.
    AsyncFunction("composeText") { (numbers: [String], text: String, promise: Promise) in
      guard MFMessageComposeViewController.canSendText() else { return promise.resolve("unavailable") }
      guard self.texter == nil, let top = self.appContext?.utilities?.currentViewController() else { return promise.resolve("failed") }
      let sheet = MessageSheet { [weak self] result in
        self?.texter = nil
        promise.resolve(result)
      }
      self.texter = sheet
      sheet.show(numbers, text, on: top)
    }.runOnQueue(.main)

    /// Up to eight people whose name matches, as [{ name, number }]. Asks for contacts access the first time.
    AsyncFunction("findContact") { (name: String, promise: Promise) in
      let store = CNContactStore()
      store.requestAccess(for: .contacts) { allowed, _ in
        guard allowed else { return promise.reject("ERR_CONTACTS", "not_allowed") }
        let keys = [CNContactFormatter.descriptorForRequiredKeys(for: .fullName), CNContactPhoneNumbersKey as CNKeyDescriptor]
        do {
          let people = try store.unifiedContacts(matching: CNContact.predicateForContacts(matchingName: name), keysToFetch: keys)
          var out: [[String: String]] = []
          for person in people {
            let full = CNContactFormatter.string(from: person, style: .fullName) ?? name
            for phone in person.phoneNumbers where out.count < 8 {
              out.append(["name": full, "number": phone.value.stringValue])
            }
          }
          promise.resolve(out)
        } catch {
          promise.reject("ERR_CONTACTS", error.localizedDescription)
        }
      }
    }

    /// Plain 16 kHz mono 16-bit sound, base64, for the voice check.
    AsyncFunction("recordPcm") { (seconds: Double, promise: Promise) in
      guard self.recorder == nil else { return promise.reject("ERR_RECORD", "busy") }
      let session = AVAudioSession.sharedInstance()
      let file = FileManager.default.temporaryDirectory.appendingPathComponent("kin-\(UUID().uuidString).wav")
      do {
        try session.setCategory(.playAndRecord, mode: .default, options: [.defaultToSpeaker, .allowBluetoothHFP])
        try session.setActive(true)
        let recorder = try AVAudioRecorder(url: file, settings: [
          AVFormatIDKey: kAudioFormatLinearPCM,
          AVSampleRateKey: 16000,
          AVNumberOfChannelsKey: 1,
          AVLinearPCMBitDepthKey: 16,
          AVLinearPCMIsFloatKey: false,
          AVLinearPCMIsBigEndianKey: false,
        ])
        guard recorder.record() else {
          try? session.setCategory(.playback)
          return promise.reject("ERR_RECORD", "no_mic")
        }
        self.recorder = recorder
      } catch {
        try? session.setCategory(.playback)
        return promise.reject("ERR_RECORD", error.localizedDescription)
      }
      DispatchQueue.main.asyncAfter(deadline: .now() + max(1, min(seconds, 20))) {
        self.recorder?.stop()
        self.recorder = nil
        try? session.setCategory(.playback)
        defer { try? FileManager.default.removeItem(at: file) }
        do {
          promise.resolve(try Self.samples(of: file).base64EncodedString())
        } catch {
          promise.reject("ERR_RECORD", error.localizedDescription)
        }
      }
    }.runOnQueue(.main)

    /// Kin talks out of the loudspeaker, even with the silent switch on, and other sound dips meanwhile.
    AsyncFunction("speakLoud") {
      let session = AVAudioSession.sharedInstance()
      try? session.setCategory(.playback, mode: .spokenAudio, options: [.duckOthers])
    }.runOnQueue(.main)
  }

  private static func samples(of url: URL) throws -> Data {
    let file = try AVAudioFile(forReading: url, commonFormat: .pcmFormatInt16, interleaved: true)
    guard let buffer = AVAudioPCMBuffer(pcmFormat: file.processingFormat, frameCapacity: AVAudioFrameCount(file.length)) else { return Data() }
    try file.read(into: buffer)
    guard let channel = buffer.int16ChannelData else { return Data() }
    return Data(bytes: channel[0], count: Int(buffer.frameLength) * MemoryLayout<Int16>.size)
  }
}

private final class MessageSheet: NSObject, MFMessageComposeViewControllerDelegate {
  private let done: (String) -> Void

  init(done: @escaping (String) -> Void) {
    self.done = done
  }

  func show(_ numbers: [String], _ text: String, on top: UIViewController) {
    let sheet = MFMessageComposeViewController()
    sheet.recipients = numbers
    sheet.body = text
    sheet.messageComposeDelegate = self
    top.present(sheet, animated: true)
  }

  func messageComposeViewController(_ controller: MFMessageComposeViewController, didFinishWith result: MessageComposeResult) {
    controller.dismiss(animated: true)
    switch result {
    case .sent: done("sent")
    case .cancelled: done("cancelled")
    default: done("failed")
    }
  }
}
