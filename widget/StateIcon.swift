import SwiftUI

let clawdOrange = Color(red: 0.85, green: 0.47, blue: 0.34)

func clawdStatusColor(_ state: String) -> Color {
  switch state {
  case "working":  return clawdOrange
  case "waiting":  return Color(red: 0.55, green: 0.78, blue: 1.0)
  case "sleeping": return Color(red: 0.62, green: 0.82, blue: 1.0)
  case "missed":   return Color(red: 1.0, green: 0.37, blue: 0.64)
  case "sad":      return Color(red: 0.95, green: 0.38, blue: 0.32)
  case "question": return Color(red: 0.95, green: 0.65, blue: 0.09)
  default:         return clawdOrange
  }
}

/// Blender'da render edilen 3D Clawd karesi (Assets.xcassets).
/// mini = yalnız Clawd (balon/zz yok), dinamik ada compact/minimal için kırpılmış sürüm.
struct ClawdImage: View {
  let state: String
  var mini = false
  var size: CGFloat = 40

  private var known: Bool {
    ["working", "waiting", "sleeping", "missed", "sad", "question"].contains(state)
  }

  var body: some View {
    Image("clawd-\(known ? state : "working")\(mini ? "-mini" : "")")
      .resizable()
      .interpolation(.high)
      .scaledToFit()
      .frame(width: size, height: size)
  }
}

/// Dinamik ada compact için kısa durum kelimesi (kısa tutuldu; adada kesilmesin diye).
func clawdShortWord(_ state: String) -> String {
  switch state {
  case "working":  return "Çalışıyor"
  case "waiting":  return "Bekliyor"
  case "sleeping": return "Uyuyor"
  case "missed":   return "Özledi"
  case "sad":      return "Sorun"
  case "question": return "Soru var"
  default:         return "Clawd"
  }
}

/// Compact'ta Clawd: ada yüksekliğini (~37 pt) dolduran boyut, duruma göre renk parlaması ve poz.
/// Live Activity içinde sürekli animasyon çalışmaz; hareket durumlar arası geçişte (spring) ve duruma özgü pozda.
struct ClawdCompactImage: View {
  let state: String
  var size: CGFloat = 34

  private var pose: (tilt: Double, dy: CGFloat, scale: CGFloat, glow: CGFloat, opacity: Double) {
    switch state {
    case "working":  return (-8, -1.5, 1.06, 6, 1.0)   // öne eğik, zıplamış, güçlü parlama
    case "waiting":  return (4, 0, 1.0, 3, 0.95)
    case "sleeping": return (12, 2, 0.94, 2, 0.8)      // yan yatmış, sönük
    case "missed":   return (-4, 0, 1.02, 4, 1.0)
    case "sad":      return (0, 2.5, 0.96, 3, 0.85)    // çökmüş
    case "question": return (-14, -1, 1.04, 6, 1.0)    // yana dönük, dikkat çekici
    default:         return (0, 0, 1.0, 3, 1.0)
    }
  }

  var body: some View {
    let p = pose
    let c = clawdStatusColor(state)
    ClawdImage(state: state, mini: true, size: size)
      .scaleEffect(p.scale)
      .rotationEffect(.degrees(p.tilt))
      .offset(y: p.dy)
      .opacity(p.opacity)
      .shadow(color: c.opacity(0.9), radius: p.glow)
      .id(state)
      .transition(.scale(scale: 0.6).combined(with: .opacity))
      .animation(.spring(response: 0.4, dampingFraction: 0.55), value: state)
  }
}

/// Çalışırken compact'ta yürüme animasyonu. Live Activity animasyon oynatamadığı için hile:
/// `ClawdWalk.ttf` yazı tipinde her rakam glifi bir yürüme karesidir; saniyede bir kendini yenileyen
/// zamanlayıcı metninin yalnız son hanesi (tek glif genişliğine kırpılmış) görünür => 1 kare/sn, 10 kare döngü.
/// Yazı tipi yüklenemezse sistem yazı tipiyle rakamlar görünür (bkz. README).
struct ClawdWalkView: View {
  var width: CGFloat = 40
  var height: CGFloat = 34

  var body: some View {
    ZStack {
      Text(timerInterval: Date.now...Date.now.addingTimeInterval(8 * 3600), pauseTime: nil, countsDown: false)
        .font(.custom("ClawdWalk", fixedSize: 32))
        .fixedSize()
        .frame(width: width, height: height, alignment: .trailing)
        .clipped()
    }
    .frame(width: width, height: height)
    .shadow(color: clawdOrange.opacity(0.9), radius: 6)
  }
}
