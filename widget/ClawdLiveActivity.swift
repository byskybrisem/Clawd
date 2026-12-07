import ActivityKit
import SwiftUI
import WidgetKit

private func clawdStatusColor(_ state: String) -> Color {
  switch state {
  case "working":  return Color(red: 0.85, green: 0.47, blue: 0.34)  // Claude turuncusu
  case "missed":   return .pink
  case "question": return .yellow
  default:         return .cyan                                       // waiting
  }
}

// Limit yenilenmesine geri sayım; saat yoksa/geçmişse hiçbir şey göstermez.
private struct ResetTimer: View {
  let date: Date?
  var body: some View {
    if let date, date > Date() {
      Text(timerInterval: Date()...date, countsDown: true)
        .monospacedDigit()
        .multilineTextAlignment(.trailing)
    }
  }
}

struct ClawdLiveActivity: Widget {
  var body: some WidgetConfiguration {
    ActivityConfiguration(for: ClawdAttributes.self) { context in
      LockScreenView(state: context.state)
        .activityBackgroundTint(.black.opacity(0.85))
        .activitySystemActionForegroundColor(.white)
    } dynamicIsland: { context in
      let s = context.state
      return DynamicIsland {
        DynamicIslandExpandedRegion(.leading) {
          Text(s.emoji).font(.largeTitle)
        }
        DynamicIslandExpandedRegion(.trailing) {
          ResetTimer(date: s.resetDate)
            .font(.title3.weight(.semibold))
            .foregroundColor(clawdStatusColor(s.state))
            .frame(maxWidth: 90, alignment: .trailing)
        }
        DynamicIslandExpandedRegion(.center) {
          Text("Clawd").font(.caption).foregroundColor(.secondary)
        }
        DynamicIslandExpandedRegion(.bottom) {
          Text(s.label)
            .font(.headline)
            .foregroundColor(clawdStatusColor(s.state))
        }
      } compactLeading: {
        Text(s.emoji)
      } compactTrailing: {
        if let d = s.resetDate, d > Date() {
          Text(timerInterval: Date()...d, countsDown: true)
            .monospacedDigit()
            .frame(width: 44)
            .foregroundColor(clawdStatusColor(s.state))
        } else {
          Text(s.label).font(.caption2).foregroundColor(clawdStatusColor(s.state))
        }
      } minimal: {
        Text(s.emoji)
      }
      .keylineTint(clawdStatusColor(s.state))
    }
  }
}

private struct LockScreenView: View {
  let state: ClawdAttributes.ContentState
  var body: some View {
    HStack(spacing: 14) {
      Text(state.emoji).font(.system(size: 40))
      VStack(alignment: .leading, spacing: 2) {
        Text("Clawd").font(.caption).foregroundColor(.secondary)
        Text(state.label)
          .font(.title2.weight(.bold))
          .foregroundColor(clawdStatusColor(state.state))
      }
      Spacer()
      if state.resetDate != nil {
        VStack(alignment: .trailing, spacing: 2) {
          Text("Limit yenilenmesi").font(.caption2).foregroundColor(.secondary)
          ResetTimer(date: state.resetDate)
            .font(.title3.weight(.semibold))
            .foregroundColor(.white)
        }
      }
    }
    .padding(16)
  }
}
