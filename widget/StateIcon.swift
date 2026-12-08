import SwiftUI

let clawdOrange = Color(red: 0.85, green: 0.47, blue: 0.34)

func clawdStatusColor(_ state: String) -> Color {
  switch state {
  case "working":  return clawdOrange
  case "missed":   return Color(red: 1.0, green: 0.37, blue: 0.64)
  case "question": return .yellow
  default:         return .cyan   // waiting
  }
}

// GEÇİCİ yer tutucu: basit piksel Clawd. Faz 2'de vektör Clawd ile değiştirilecek.
// (src/ClawdPlaceholder.tsx ile aynı 10x10 birim çizim)
struct ClawdPlaceholder: View {
  var color: Color = clawdOrange
  var body: some View {
    GeometryReader { g in
      let u = min(g.size.width, g.size.height) / 10
      ZStack(alignment: .topLeading) {
        block(1, 1, 8, 6, color, u)
        block(0, 3, 1, 2, color, u)
        block(9, 3, 1, 2, color, u)
        block(2, 7, 1, 2.5, color, u)
        block(4, 7, 1, 2.5, color, u)
        block(5, 7, 1, 2.5, color, u)
        block(7, 7, 1, 2.5, color, u)
        block(3, 3, 1, 1.6, .black, u)
        block(6, 3, 1, 1.6, .black, u)
      }
      .frame(width: u * 10, height: u * 10, alignment: .topLeading)
    }
  }

  private func block(_ x: CGFloat, _ y: CGFloat, _ w: CGFloat, _ h: CGFloat, _ c: Color, _ u: CGFloat) -> some View {
    RoundedRectangle(cornerRadius: u * 0.3)
      .fill(c)
      .frame(width: w * u, height: h * u)
      .offset(x: x * u, y: y * u)
  }
}

// Duruma göre ikon: Çalışıyor = Clawd, Özledi = kalp, Soru var = ünlem, Bekliyor = kum saati.
struct StateIcon: View {
  let state: String
  var size: CGFloat = 20

  var body: some View {
    Group {
      switch state {
      case "question":
        Image(systemName: "exclamationmark.circle.fill").resizable().scaledToFit()
      case "missed":
        Image(systemName: "heart.fill").resizable().scaledToFit()
      case "waiting":
        Image(systemName: "hourglass").resizable().scaledToFit()
      default:
        ClawdPlaceholder()
      }
    }
    .foregroundColor(clawdStatusColor(state))
    .frame(width: size, height: size)
  }
}
