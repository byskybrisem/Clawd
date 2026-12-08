import ActivityKit
import ExpoModulesCore
import Foundation

// JS adı: "ReactNativeWidgetExtension" (react-native-widget-extension bu adı bekler).
// İçerik JSON string olarak gelir (ClawdAttributes.ContentState alanları).
public class ReactNativeWidgetExtensionModule: Module {
  private var observing = false
  private var observed = Set<String>()

  public func definition() -> ModuleDefinition {
    Name("ReactNativeWidgetExtension")
    Events("onPushToken", "onPushToStartToken")

    OnCreate { self.startObservers() }

    Function("areActivitiesEnabled") { () -> Bool in
      if #available(iOS 16.2, *) { return ActivityAuthorizationInfo().areActivitiesEnabled }
      return false
    }

    // Var olan aktiviteyi günceller; yoksa yenisini başlatır. Dönen değer: aktivite kimliği.
    AsyncFunction("upsertActivity") { (json: String) -> String? in
      guard #available(iOS 16.2, *), let content = Self.decode(json) else { return nil }
      let live = Activity<ClawdAttributes>.activities.filter { $0.activityState == .active }
      if let first = live.first {
        for extra in live.dropFirst() { await extra.end(nil, dismissalPolicy: .immediate) }
        await first.update(.init(state: content, staleDate: nil))
        return first.id
      }
      let attrs = ClawdAttributes(name: "Clawd")
      do {
        // Relay için push token iste; uygulamada Push Notifications yetkisi yoksa push'suz başlat.
        let a = try Activity.request(attributes: attrs, content: .init(state: content, staleDate: nil), pushType: .token)
        self.observeToken(a)
        return a.id
      } catch {
        let a = try? Activity.request(attributes: attrs, content: .init(state: content, staleDate: nil), pushType: nil)
        return a?.id
      }
    }

    AsyncFunction("endAll") { () in
      guard #available(iOS 16.2, *) else { return }
      for a in Activity<ClawdAttributes>.activities { await a.end(nil, dismissalPolicy: .immediate) }
    }

    // Relay adresi/anahtarı: token'lar uygulama arka planda uyandırıldığında da
    // (push-to-start sonrası) JS beklenmeden doğrudan relay'e bildirilsin diye saklanır.
    Function("configureRelay") { (url: String, key: String) in
      UserDefaults.standard.set(url, forKey: "clawd.relayUrl")
      UserDefaults.standard.set(key, forKey: "clawd.relayKey")
    }

    Function("pushTokens") { () -> [String: String] in
      var out: [String: String] = [:]
      let d = UserDefaults.standard
      if let t = d.string(forKey: "clawd.activityToken") { out["activity"] = t }
      if let t = d.string(forKey: "clawd.pushToStartToken") { out["pushToStart"] = t }
      return out
    }
  }

  private static func decode(_ json: String) -> ClawdAttributes.ContentState? {
    guard let data = json.data(using: .utf8) else { return nil }
    return try? JSONDecoder().decode(ClawdAttributes.ContentState.self, from: data)
  }

  private static func hex(_ d: Data) -> String { d.map { String(format: "%02x", $0) }.joined() }

  private func startObservers() {
    guard !observing, #available(iOS 16.2, *) else { return }
    observing = true
    for a in Activity<ClawdAttributes>.activities { observeToken(a) }
    // Relay'in push-to-start ile başlattığı aktiviteler de token'larını buradan bildirir.
    Task { for await a in Activity<ClawdAttributes>.activityUpdates { self.observeToken(a) } }
    if #available(iOS 17.2, *) {
      Task {
        for await data in Activity<ClawdAttributes>.pushToStartTokenUpdates {
          let t = Self.hex(data)
          UserDefaults.standard.set(t, forKey: "clawd.pushToStartToken")
          Self.postToRelay(["pushToStartToken": t])
          self.sendEvent("onPushToStartToken", ["token": t])
        }
      }
    }
  }

  @available(iOS 16.2, *)
  private func observeToken(_ a: Activity<ClawdAttributes>) {
    guard !observed.contains(a.id) else { return }
    observed.insert(a.id)
    Task {
      for await data in a.pushTokenUpdates {
        let t = Self.hex(data)
        UserDefaults.standard.set(t, forKey: "clawd.activityToken")
        Self.postToRelay(["activityToken": t])
        self.sendEvent("onPushToken", ["token": t, "id": a.id])
      }
    }
  }

  private static func postToRelay(_ body: [String: String]) {
    let d = UserDefaults.standard
    guard let base = d.string(forKey: "clawd.relayUrl"), let key = d.string(forKey: "clawd.relayKey"),
          !base.isEmpty, !key.isEmpty, let url = URL(string: base + "/app/register") else { return }
    var req = URLRequest(url: url)
    req.httpMethod = "POST"
    req.setValue("Bearer " + key, forHTTPHeaderField: "Authorization")
    req.setValue("application/json", forHTTPHeaderField: "Content-Type")
    req.httpBody = try? JSONSerialization.data(withJSONObject: body)
    req.timeoutInterval = 20
    URLSession.shared.dataTask(with: req).resume()
  }
}
