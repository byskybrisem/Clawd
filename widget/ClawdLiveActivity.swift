import ActivityKit
import SwiftUI
import WidgetKit

// Limit yenilenmesine geri sayım (sistem saniyede bir kendisi günceller).
private struct ResetTimer: View {
  let date: Date
  var body: some View {
    Text(timerInterval: Date.now...max(date, Date.now.addingTimeInterval(1)), countsDown: true)
      .monospacedDigit()
      .lineLimit(1)
      .minimumScaleFactor(0.6)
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
      let color = clawdStatusColor(s.state)
      return DynamicIsland {
        DynamicIslandExpandedRegion(.leading) {
          StateIcon(state: s.state, size: 36)
        }
        DynamicIslandExpandedRegion(.trailing) {
          if let d = s.resetDate {
            ResetTimer(date: d)
              .font(.title3.weight(.semibold))
              .foregroundColor(color)
              .frame(width: 84, alignment: .trailing)
          }
        }
        DynamicIslandExpandedRegion(.center) {
          Text(s.label)
            .font(.headline)
            .foregroundColor(color)
        }
        DynamicIslandExpandedRegion(.bottom) {
          Text(s.resetDate != nil ? "Limit yenilenmesine kalan süre" : "Clawd")
            .font(.caption)
            .foregroundColor(.secondary)
        }
      } compactLeading: {
        StateIcon(state: s.state, size: 18)
      } compactTrailing: {
        if let d = s.resetDate {
          ResetTimer(date: d)
            .font(.caption2.weight(.semibold))
            .foregroundColor(color)
            .frame(width: 48)
        } else {
          Text(s.label)
            .font(.caption2)
            .foregroundColor(color)
            .lineLimit(1)
            .minimumScaleFactor(0.6)
            .frame(width: 48)
        }
      } minimal: {
        StateIcon(state: s.state, size: 16)
      }
      .keylineTint(color)
    }
  }
}

private struct LockScreenView: View {
  let state: ClawdAttributes.ContentState
  var body: some View {
    HStack(spacing: 14) {
      StateIcon(state: state.state, size: 44)
      VStack(alignment: .leading, spacing: 2) {
        Text("Clawd").font(.caption).foregroundColor(.secondary)
        Text(state.label)
          .font(.title2.weight(.bold))
          .foregroundColor(clawdStatusColor(state.state))
      }
      Spacer()
      if let d = state.resetDate {
        VStack(alignment: .trailing, spacing: 2) {
          Text("Limit yenilenmesi").font(.caption2).foregroundColor(.secondary)
          ResetTimer(date: d)
            .font(.title3.weight(.semibold))
            .foregroundColor(.white)
        }
      }
    }
    .padding(16)
  }
}
