import AppIntents
import Foundation

// "Hey Siri, talk to Kin" and friends. iPhones don't let an app listen for its own name in the
// background, so Siri does the listening and opens Kin on the right page. The same actions show up
// in the Shortcuts app, Spotlight, the Action button, Back Tap and Vocal Shortcuts.

enum KinPage {
  static func open(_ page: String) {
    UserDefaults.standard.set(["page": page, "at": Date().timeIntervalSince1970], forKey: "kin.pendingShortcut")
    NotificationCenter.default.post(name: Notification.Name("KinShortcutPosted"), object: nil)
  }
}

struct TalkToKin: AppIntent {
  static var title: LocalizedStringResource = "Talk to Kin"
  static var description = IntentDescription("Opens Kin and starts listening.")
  static var openAppWhenRun = true

  @MainActor func perform() async throws -> some IntentResult {
    KinPage.open("talk")
    return .result()
  }
}

struct KinHelper: AppIntent {
  static var title: LocalizedStringResource = "Kin helper"
  static var description = IntentDescription("Translate, explain, draft a reply or read out what you copied.")
  static var openAppWhenRun = true

  @MainActor func perform() async throws -> some IntentResult {
    KinPage.open("helper")
    return .result()
  }
}

struct ReadWithKin: AppIntent {
  static var title: LocalizedStringResource = "Read with Kin"
  static var description = IntentDescription("Opens Kin's camera and reads what is in front of it out loud.")
  static var openAppWhenRun = true

  @MainActor func perform() async throws -> some IntentResult {
    KinPage.open("read")
    return .result()
  }
}

struct CheckMoneyWithKin: AppIntent {
  static var title: LocalizedStringResource = "Check money with Kin"
  static var description = IntentDescription("Opens Kin's camera and says which naira notes you are holding.")
  static var openAppWhenRun = true

  @MainActor func perform() async throws -> some IntentResult {
    KinPage.open("money")
    return .result()
  }
}

struct SosWithKin: AppIntent {
  static var title: LocalizedStringResource = "Kin SOS"
  static var description = IntentDescription("Starts Kin Sight's SOS countdown to tell your people where you are.")
  static var openAppWhenRun = true

  @MainActor func perform() async throws -> some IntentResult {
    KinPage.open("sos")
    return .result()
  }
}

struct KinShortcuts: AppShortcutsProvider {
  static var appShortcuts: [AppShortcut] {
    AppShortcut(
      intent: TalkToKin(),
      phrases: ["Talk to \(.applicationName)", "Hey \(.applicationName)", "Ask \(.applicationName)", "Open \(.applicationName) and listen"],
      shortTitle: "Talk to Kin",
      systemImageName: "mic.fill"
    )
    AppShortcut(
      intent: KinHelper(),
      phrases: ["\(.applicationName) helper", "\(.applicationName) help me with this"],
      shortTitle: "Kin helper",
      systemImageName: "sparkles"
    )
    AppShortcut(
      intent: ReadWithKin(),
      phrases: ["Read this with \(.applicationName)", "\(.applicationName) read this"],
      shortTitle: "Read with Kin",
      systemImageName: "text.viewfinder"
    )
    AppShortcut(
      intent: CheckMoneyWithKin(),
      phrases: ["Check my money with \(.applicationName)", "\(.applicationName) check this money"],
      shortTitle: "Check money with Kin",
      systemImageName: "banknote"
    )
    AppShortcut(
      intent: SosWithKin(),
      phrases: ["\(.applicationName) SOS", "\(.applicationName) emergency", "Get help with \(.applicationName)"],
      shortTitle: "Kin SOS",
      systemImageName: "sos"
    )
  }
}
