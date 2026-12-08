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
