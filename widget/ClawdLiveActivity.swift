import ActivityKit
import SwiftUI
import WidgetKit

// Geri sayım: sistem saniyede bir kendisi günceller.
private struct Countdown: View {
  let end: Date
  var body: some View {
    Text(timerInterval: Date.now...max(end, Date.now.addingTimeInterval(1)), countsDown: true)
      .monospacedDigit()
      .lineLimit(1)
      .minimumScaleFactor(0.6)
  }
}

private struct TimerRow: View {
  let kind: String
  let end: Date
  let color: Color
  var big = false
  var body: some View {
    HStack(spacing: 6) {
      Text(kind).font(.caption2.weight(.semibold)).foregroundColor(.secondary)
      Countdown(end: end)
        .font(big ? .title3.weight(.semibold) : .callout.weight(.semibold))
        .foregroundColor(color)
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
      let color = clawdStatusColor(s.state)
      let timers = ClawdTimers(s)
      return DynamicIsland {
        DynamicIslandExpandedRegion(.leading) {
          ClawdImage(state: s.state, size: 58)
        }
        DynamicIslandExpandedRegion(.trailing) {
          if let first = timers.expanded.first {
            VStack(alignment: .trailing, spacing: 2) {
              Text(first.kind).font(.caption2.weight(.semibold)).foregroundColor(.secondary)
              Countdown(end: first.end)
                .font(.title2.weight(.semibold))
                .foregroundColor(color)
                .frame(width: 104, alignment: .trailing)
            }
          }
        }
        DynamicIslandExpandedRegion(.center) {
          Text(s.label).font(.headline).foregroundColor(color).lineLimit(1)
        }
        DynamicIslandExpandedRegion(.bottom) {
          if timers.expanded.count > 1 {
            HStack {
              Spacer()
              TimerRow(kind: timers.expanded[1].kind, end: timers.expanded[1].end, color: color)
            }
          }
        }
      } compactLeading: {
        if s.state == "working" {
          ClawdWalkView()
        } else {
          ClawdCompactImage(state: s.state, size: 34)
        }
      } compactTrailing: {
        // Tek bilgi: çalışırken sayaç, aksi halde kısa durum kelimesi.
        if s.state == "working", let c = timers.compact {
          Countdown(end: c.end)
            .font(.caption.weight(.semibold))
            .foregroundColor(color)
            .frame(width: 56, alignment: .trailing)
        } else {
          Text(clawdShortWord(s.state))
            .font(.caption2.weight(.semibold))
            .foregroundColor(color)
            .lineLimit(1)
            .fixedSize()
        }
      } minimal: {
        ClawdImage(state: s.state, mini: true, size: 22)
      }
      .keylineTint(color)
    }
  }
}

private struct LockScreenView: View {
  let state: ClawdAttributes.ContentState
  var body: some View {
    let timers = ClawdTimers(state)
    HStack(spacing: 12) {
      ClawdImage(state: state.state, size: 64)
      VStack(alignment: .leading, spacing: 2) {
        Text("Clawd").font(.caption).foregroundColor(.secondary)
        Text(state.label).font(.title3.weight(.bold)).foregroundColor(clawdStatusColor(state.state))
      }
      Spacer()
      VStack(alignment: .trailing, spacing: 4) {
        ForEach(Array(timers.expanded.enumerated()), id: \.offset) { _, t in
          TimerRow(kind: t.kind, end: t.end, color: .white, big: timers.expanded.count == 1)
        }
      }
    }
    .padding(14)
  }
}
