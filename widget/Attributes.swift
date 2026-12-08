import ActivityKit
import Foundation

// Hem ana uygulama (Module.swift) hem widget extension tarafından kullanılır.
public struct ClawdAttributes: ActivityAttributes {
  public struct ContentState: Codable, Hashable {
    public var state: String      // working | missed | question | waiting
    public var label: String      // Çalışıyor, Özledi, Soru var, Bekliyor
    public var emoji: String
    public var resetAt: Double    // limit yenilenme zamanı (epoch sn), 0 = yok

    public init(state: String, label: String, emoji: String, resetAt: Double) {
      self.state = state
      self.label = label
      self.emoji = emoji
      self.resetAt = resetAt
    }

    public var resetDate: Date? { resetAt > 0 ? Date(timeIntervalSince1970: resetAt) : nil }
  }

  public var name: String
  public init(name: String) { self.name = name }
}
