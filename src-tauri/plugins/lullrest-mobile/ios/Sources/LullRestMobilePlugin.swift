import SwiftRs
import Tauri
import UIKit
import UserNotifications

class LullRestMobilePlugin: Plugin {
  private var eventChannel: Channel?

  @objc public func registerEventChannel(_ invoke: Invoke) throws {
    struct Args: Decodable {
      let channel: Channel
    }
    let args = try invoke.parseArgs(Args.self)
    self.eventChannel = args.channel
    invoke.resolve()
  }

  @objc public func syncLiveCapsule(_ invoke: Invoke) throws {
    // TODO(iOS): Wire ActivityKit Live Activity / Dynamic Island here when building on macOS/Xcode.
    invoke.resolve()
  }

  @objc public func syncSystemOverlay(_ invoke: Invoke) throws {
    // iOS sandboxing disallows cross-app overlays; in-app OverlayStage handles foreground breaks.
    invoke.resolve()
  }

  @objc public func sendBreakNotification(_ invoke: Invoke) throws {
    // TODO(iOS): Post immediate UNUserNotificationCenter alert when backgrounded.
    invoke.resolve()
  }

  @objc public func cancelBreakNotification(_ invoke: Invoke) throws {
    UNUserNotificationCenter.current().removeAllDeliveredNotifications()
    invoke.resolve()
  }

  @objc public func scheduleUpcomingReminders(_ invoke: Invoke) throws {
    // TODO(iOS): Schedule UNNotificationRequest timeline from Rust ScheduledReminder payloads.
    invoke.resolve()
  }

  @objc public func getPermissions(_ invoke: Invoke) throws {
    UNUserNotificationCenter.current().getNotificationSettings { settings in
      let granted = settings.authorizationStatus == .authorized || settings.authorizationStatus == .provisional
      let isTablet = UIDevice.current.userInterfaceIdiom == .pad
      invoke.resolve([
        "notificationsGranted": granted,
        "overlayGranted": false,
        "batteryOptimizationIgnored": true,
        "sdkInt": 0,
        "isTablet": isTablet,
        "supportsLiveCapsule": !isTablet,
        "manufacturer": "apple"
      ])
    }
  }

  @objc public func requestPermission(_ invoke: Invoke) throws {
    struct Args: Decodable {
      let kind: String
    }
    let args = try invoke.parseArgs(Args.self)
    if args.kind == "notifications" {
      UNUserNotificationCenter.current().requestAuthorization(options: [.alert, .sound]) { _, _ in
        invoke.resolve()
      }
      return
    }
    invoke.resolve()
  }

  @objc public func setSystemBarsTheme(_ invoke: Invoke) throws {
    invoke.resolve()
  }

  @objc public func pollSensors(_ invoke: Invoke) throws {
    let isLocked = !UIApplication.shared.isProtectedDataAvailable
    invoke.resolve([
      "screenLocked": isLocked,
      "systemDnd": false,
      "inCall": false
    ])
  }
}

@_cdecl("init_plugin_lullrest_mobile")
func initPlugin() -> Plugin {
  return LullRestMobilePlugin()
}
