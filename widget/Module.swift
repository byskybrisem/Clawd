import ExpoModulesCore
import ActivityKit

// JS adı: "ReactNativeWidgetExtension" (react-native-widget-extension bu adı bekler).
public class ReactNativeWidgetExtensionModule: Module {
  public func definition() -> ModuleDefinition {
    Name("ReactNativeWidgetExtension")

    Function("areActivitiesEnabled") { () -> Bool in
      if #available(iOS 16.2, *) {
        return ActivityAuthorizationInfo().areActivitiesEnabled
      }
      return false
    }

    Function("startActivity") { (name: String, state: String, label: String, resetAt: Double) -> String? in
      guard #available(iOS 16.2, *) else { return nil }
      let content = ClawdAttributes.ContentState(state: state, label: label, resetAt: resetAt)
      do {
        let activity = try Activity.request(
          attributes: ClawdAttributes(name: name),
          content: .init(state: content, staleDate: nil),
          pushType: nil
        )
        return activity.id
      } catch {
        return nil
      }
    }

    AsyncFunction("updateActivity") { (id: String, state: String, label: String, resetAt: Double) -> Bool in
      guard #available(iOS 16.2, *) else { return false }
      let content = ClawdAttributes.ContentState(state: state, label: label, resetAt: resetAt)
      guard let activity = Activity<ClawdAttributes>.activities.first(where: { $0.id == id }),
            activity.activityState == .active else { return false }
      await activity.update(.init(state: content, staleDate: nil))
      return true
    }

    AsyncFunction("endActivity") { (id: String) in
      guard #available(iOS 16.2, *) else { return }
      for activity in Activity<ClawdAttributes>.activities where activity.id == id {
        await activity.end(nil, dismissalPolicy: .immediate)
      }
    }
  }
}
