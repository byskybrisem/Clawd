import ActivityKit
import Foundation

// Hem ana uygulama (Module.swift) hem widget extension hem de relay (APNs content-state) bu yapıyı kullanır.
// APNs JSON'u varsayılan Codable çözümlemesiyle okunur: anahtar adları aynen bu alanlardır.
public struct ClawdAttributes: ActivityAttributes {
  public struct ContentState: Codable, Hashable {
    public var state: String           // working | waiting | sleeping | missed | sad | question
    public var label: String           // Çalışıyor, Bekliyor, Uyuyor, Özledi, Bir sorun var, Soru var
    public var fiveEnd: Double         // 5 saatlik pencerenin bitişi (epoch sn), 0 = pencere yok
    public var weekEnd: Double         // haftalık limitin bitişi (epoch sn), 0 = ayarlanmamış
    public var mode: String            // auto | five | week
    public var weekThresholdH: Double  // otomatik modda haftalık sayacın görüneceği eşik (saat)

    public init(state: String, label: String, fiveEnd: Double, weekEnd: Double, mode: String, weekThresholdH: Double) {
      self.state = state
      self.label = label
      self.fiveEnd = fiveEnd
      self.weekEnd = weekEnd
      self.mode = mode
      self.weekThresholdH = weekThresholdH
    }
  }

  public var name: String
  public init(name: String) { self.name = name }
}

/// Hangi sayaç nerede gösterilir? (src/limits.ts `pickTimers` ile aynı kural)
public struct ClawdTimers {
  public var compact: (kind: String, end: Date)?
  public var expanded: [(kind: String, end: Date)]

  public init(_ s: ClawdAttributes.ContentState, now: Date = Date()) {
    let t = now.timeIntervalSince1970
    let fiveOn = s.fiveEnd > t
    let weekSet = s.weekEnd > t
    let five: (String, Date)? = fiveOn ? ("5 sa", Date(timeIntervalSince1970: s.fiveEnd)) : nil
    let week: (String, Date)? = weekSet ? ("Hafta", Date(timeIntervalSince1970: s.weekEnd)) : nil
    switch s.mode {
    case "five":
      compact = five.map { (kind: $0.0, end: $0.1) }
      expanded = five.map { [(kind: $0.0, end: $0.1)] } ?? []
    case "week":
      compact = week.map { (kind: $0.0, end: $0.1) }
      expanded = week.map { [(kind: $0.0, end: $0.1)] } ?? []
    default: // auto: 5 saatlik aktifse o; haftalık yalnızca eşiğin altına düşünce
      let weekVisible = weekSet && (s.weekEnd - t) < s.weekThresholdH * 3600
      var list: [(kind: String, end: Date)] = []
      if let f = five { list.append((kind: f.0, end: f.1)) }
      if weekVisible, let w = week { list.append((kind: w.0, end: w.1)) }
      // ikisi birden gerekiyorsa: compact'ta 5 saatlik, expanded'da haftalık öne çıkar
      compact = list.first
      expanded = list.count == 2 ? [list[1], list[0]] : list
    }
  }
}
