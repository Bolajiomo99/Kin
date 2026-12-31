import XCTest

// Opens the real Kin app on a simulator, sets it up the way a new person would, then visits the
// pages one by one. Each page leaves a picture, the list of what VoiceOver finds on it, and
// Apple's own accessibility findings in /tmp/kin-walk. A page that crashes Kin fails the run.

final class WalkTests: XCTestCase {
  let kin = XCUIApplication(bundleIdentifier: "com.bolaji.kin")
  let springboard = XCUIApplication(bundleIdentifier: "com.apple.springboard")
  let out = URL(fileURLWithPath: "/tmp/kin-walk")

  override func setUpWithError() throws {
    continueAfterFailure = true
    try FileManager.default.createDirectory(at: out, withIntermediateDirectories: true)
  }

  func shot(_ name: String) {
    try? XCUIScreen.main.screenshot().pngRepresentation.write(to: out.appendingPathComponent("\(name).png"))
  }

  /// What VoiceOver can land on, one line each: kind, what it says, state, size.
  func words(_ name: String, in app: XCUIApplication? = nil) {
    guard let top = try? (app ?? kin).snapshot() else { return }
    var lines: [String] = []
    func walk(_ e: XCUIElementSnapshot) {
      let kinds: [XCUIElement.ElementType: String] = [.button: "button", .staticText: "text", .switch: "switch", .image: "image", .textField: "field", .textView: "field", .link: "link", .radioButton: "radio", .tab: "tab", .other: "other", .progressIndicator: "progress"]
      let kind = kinds[e.elementType] ?? "kind \(e.elementType.rawValue)"
      if !e.label.isEmpty || e.elementType == .button || e.elementType == .textField {
        lines.append("\(kind) | \(e.label.isEmpty ? "(NO WORDS)" : e.label) | \(e.value.map { "\($0)" } ?? "") | \(e.isSelected ? "selected" : "") \(e.isEnabled ? "" : "off") | \(Int(e.frame.width))x\(Int(e.frame.height))")
      }
      e.children.forEach(walk)
    }
    walk(top)
    try? lines.joined(separator: "\n").write(to: out.appendingPathComponent("\(name).txt"), atomically: true, encoding: .utf8)
  }

  func audit(_ name: String) {
    var found: [String] = []
    try? kin.performAccessibilityAudit(for: [.contrast, .elementDetection, .hitRegion, .sufficientElementDescription, .dynamicType, .textClipped, .trait]) { issue in
      found.append("\(issue.compactDescription) | \(issue.element?.label ?? "?")")
      return true
    }
    try? found.joined(separator: "\n").write(to: out.appendingPathComponent("\(name).audit.txt"), atomically: true, encoding: .utf8)
  }

  func tap(_ label: String, wait: TimeInterval = 10, file: StaticString = #filePath, line: UInt = #line) {
    let e = kin.descendants(matching: .any).matching(NSPredicate(format: "label BEGINSWITH %@", label)).firstMatch
    XCTAssertTrue(e.waitForExistence(timeout: wait), "\(label) is not on the page", file: file, line: line)
    if e.exists { e.tap() }
  }

  /// Says yes to Apple's own permission boxes.
  func allowAll(_ seconds: TimeInterval = 2) {
    let end = Date().addingTimeInterval(seconds)
    while Date() < end {
      for label in ["Allow While Using App", "Allow", "OK", "Continue", "Open"] {
        let b = springboard.alerts.buttons[label]
        if b.exists { b.tap() }
      }
      usleep(300_000)
    }
  }

  /// A busy simulator sometimes gives up on the first try before Kin has even started.
  func start() {
    XCTExpectFailure("The simulator can be too slow the first time", options: .nonStrict()) { kin.launch() }
    if kin.state != .runningForeground { kin.launch() }
    XCTAssertTrue(kin.wait(for: .runningForeground, timeout: 60), "Kin did not open")
  }

  func setUpKin() {
    start()
    sleep(4)
    shot("kin-00-hello")
    tap("Let's begin", wait: 40)
    sleep(1)
    shot("kin-01-mode")
    words("kin-01-mode")
    tap("Next")
    let name = kin.textFields.firstMatch
    if name.waitForExistence(timeout: 8) {
      name.tap()
      name.typeText("Ada")
    }
    shot("kin-02-name")
    tap("Next")
    sleep(1)
    tap("Next")
    shot("kin-03-key")
    tap("Do this later")
    sleep(1)
    shot("kin-04-permissions")
    words("kin-04-permissions")
    for _ in 0..<2 {
      let allow = kin.buttons.matching(NSPredicate(format: "label BEGINSWITH %@", "Allow:")).firstMatch
      if allow.exists {
        allow.tap()
        allowAll()
      }
    }
    tap("Next")
    for _ in 0..<3 { tap("Tap the egg") }
    sleep(1)
    shot("kin-05-hatched")
    tap("Let's go")
    sleep(3)
    allowAll(1)
    closePopUps()
  }

  /// Kin Sight's own set-up: hold a button to open it straight away, type the name, say yes to the boxes.
  func setUpSight() {
    start()
    sleep(4)
    hold("I can’t see well", wait: 40)
    sleep(2)
    shot("sight-01-set-up")
    words("sight-01-set-up")
    let name = kin.textFields.firstMatch
    XCTAssertTrue(name.waitForExistence(timeout: 10), "Kin Sight does not ask for a name")
    name.tap()
    name.typeText("Ada\n")
    hold("This is my name")
    sleep(4) // the keyboard has to be gone, or the touch lands where the button used to be
    tap("I am ready")
    sleep(1)
    shot("sight-02-asking")
    allowAll(25)
    shot("sight-02-allowed")
    words("sight-02-allowed")
    hold("Skip for now", wait: 40)
    sleep(3)
    allowAll(1)
  }

  func hold(_ label: String, wait: TimeInterval = 10) {
    let e = kin.descendants(matching: .any).matching(NSPredicate(format: "label BEGINSWITH %@", label)).firstMatch
    XCTAssertTrue(e.waitForExistence(timeout: wait), "\(label) is not on the page")
    if e.exists { e.press(forDuration: 0.9) }
  }

  /// "Kin grew!" and friends sit over everything until they are answered.
  func closePopUps() {
    let yay = kin.buttons["Yay!"].firstMatch
    if yay.waitForExistence(timeout: 1) { yay.tap(); sleep(1) }
  }

  func visit(_ path: String, as name: String, check: Bool) {
    kin.open(URL(string: "kin://\(path)")!)
    allowAll(2)
    closePopUps()
    shot(name)
    words(name)
    if check { audit(name) }
    XCTAssertEqual(kin.state, .runningForeground, "Kin closed on \(path)")
    XCTAssertFalse(kin.staticTexts["Something went wrong on this screen"].exists, "\(path) broke")
  }

  func testKin() {
    setUpKin()
    shot("kin-06-den")
    words("kin-06-den")
    let pages = ["play", "tasks", "me", "garden/shop", "garden/decorate", "games/catch", "games/match", "assistant/social", "assistant/email", "assistant/calendar", "assistant/routines", "helper", "jobs", "laptop", "settings", "settings/overlay", "settings/credits", "settings/privacy", "settings/voice", "settings/about", "voice/setup", "chat"]
    for (i, p) in pages.enumerated() { visit(p, as: String(format: "kin-%02d-", i + 10) + p.replacingOccurrences(of: "/", with: "-"), check: false) }

    // A free answer from the chat, then listening.
    tap("What can you do?")
    sleep(6)
    shot("kin-40-chat-answer")
    kin.open(URL(string: "kin://chat?voice=1")!)
    allowAll(5)
    shot("kin-41-listening")
    words("kin-41-listening")

    // The fox in the Dynamic Island and on the Lock Screen.
    kin.open(URL(string: "kin://settings/overlay")!)
    sleep(2)
    let island = kin.switches["Sit in the Dynamic Island"].firstMatch
    for _ in 0..<6 where !(island.exists && island.frame.maxY < kin.frame.maxY - 60) { kin.swipeUp(velocity: .slow) }
    XCTAssertTrue(island.exists, "No Dynamic Island switch")
    if island.exists { island.tap() }
    allowAll(2)
    sleep(2)
    shot("kin-42-island-on")
    XCUIDevice.shared.press(.home)
    sleep(10) // the first drawing of the fox takes a while on a fresh simulator
    shot("kin-43-island")
    words("kin-43-island", in: springboard)
    kin.activate()
    for (i, ask) in ["Remind me to drink water", "What's on my plate"].enumerated() {
      kin.open(URL(string: "kin://chat")!)
      allowAll(1)
      let field = kin.textFields.firstMatch.exists ? kin.textFields.firstMatch : kin.textViews.firstMatch
      if field.exists { field.tap(); field.typeText(ask + (i == 0 ? " at 3pm" : " today")); tap("Send") }
      sleep(4)
      shot("kin-5\(i)-chore")
      words("kin-5\(i)-chore")
    }
  }

  func testKinSight() {
    setUpSight()
    shot("sight-06-home")
    words("sight-06-home")
    audit("sight-06-home")
    let pages = ["sight/look?mode=read", "sight/look?mode=money", "sight/money", "sight/more", "sight/people", "sight/scam", "sight/settings", "sight/shop", "sight/today", "sight/walk", "sight/weather", "sight/diary", "sight/check", "sight/form", "sight/learn", "sight/light", "sight/pills", "sight/places", "sight/business", "sight/volunteer", "sight/games", "sight/jobs", "sight/money-care", "sight/office", "sight/things", "chat?voice=1", "voice/setup", "sight/sos"]
    for (i, p) in pages.enumerated() {
      visit(p, as: String(format: "sight-%02d-", i + 10) + p.replacingOccurrences(of: "/", with: "-").replacingOccurrences(of: "?mode=", with: "-").replacingOccurrences(of: "?voice=1", with: "-listening"), check: true)
    }
  }

  /// The real path a person takes with Siri: Apple's Shortcuts app lists Kin's actions and runs one.
  func testShortcuts() {
    setUpKin()
    XCUIDevice.shared.press(.home)
    let app = XCUIApplication(bundleIdentifier: "com.apple.shortcuts")
    // A fresh simulator can take a minute to open Apple's own apps the first time.
    XCTExpectFailure("Shortcuts can be slow to open the first time", options: .nonStrict()) { app.launch() }
    app.activate()
    XCTAssertTrue(app.wait(for: .runningForeground, timeout: 90), "Shortcuts did not open")
    sleep(5)
    for label in ["Continue", "Get Started", "OK"] where app.buttons[label].exists { app.buttons[label].tap() }
    shot("siri-01-shortcuts")
    words("siri-01-shortcuts", in: app)
    for action in ["Talk to Kin", "Kin helper", "Read with Kin", "Check money with Kin"] {
      XCTAssertTrue(app.staticTexts[action].waitForExistence(timeout: 20), "Shortcuts does not list \(action)")
    }
    // The round picture button above the words is what runs it.
    let read = app.buttons["text.viewfinder"].firstMatch
    if read.exists { read.tap() }
    if !kin.wait(for: .runningForeground, timeout: 10), read.exists {
      shot("siri-02-after-tap")
      read.press(forDuration: 0.15)
    }
    allowAll(6)
    shot("siri-03-opened")
    words("siri-03-opened")
    XCTAssertEqual(kin.state, .runningForeground, "The shortcut did not open Kin")
  }
}
