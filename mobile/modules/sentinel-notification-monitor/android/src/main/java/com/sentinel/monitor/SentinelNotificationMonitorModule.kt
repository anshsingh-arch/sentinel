package com.sentinel.monitor

import android.content.Intent
import android.provider.Settings
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

class SentinelNotificationMonitorModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("SentinelNotificationMonitor")

    Events("onNotificationMessage")

    OnStartObserving {
      SentinelNotificationListenerService.activeListener = { payload ->
        sendEvent("onNotificationMessage", payload)
      }
    }

    OnStopObserving {
      SentinelNotificationListenerService.activeListener = null
    }

    Function("isPermissionGranted") {
      val context = appContext.reactContext ?: return@Function false
      val flat = Settings.Secure.getString(
        context.contentResolver,
        "enabled_notification_listeners"
      ) ?: return@Function false
      flat.split(":").any { entry ->
        entry.contains(context.packageName) &&
          entry.contains("SentinelNotificationListenerService")
      }
    }

    Function("openNotificationListenerSettings") {
      val activity = appContext.currentActivity
      val context = activity ?: appContext.reactContext ?: return@Function false
      val intent = Intent(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS).apply {
        addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
      }
      context.startActivity(intent)
      true
    }

    Function("setConfig") { raw: Map<String, Any?> ->
      val context = appContext.reactContext ?: return@Function null
      val enabled = raw["enabled"] as? Boolean ?: false
      val config = MonitorConfig(
        enabled = enabled,
        paused = raw["paused"] as? Boolean ?: false,
        whatsapp = raw["whatsapp"] as? Boolean ?: false,
        instagram = raw["instagram"] as? Boolean ?: false,
        snapchat = raw["snapchat"] as? Boolean ?: false
      )
      SentinelMonitorPrefs.save(context, config)
      if (!enabled) {
        SentinelNotificationListenerService.clearBuffer()
      }
      null
    }

    Function("getConfig") {
      val context = appContext.reactContext ?: return@Function mapOf(
        "enabled" to false,
        "paused" to false,
        "whatsapp" to false,
        "instagram" to false,
        "snapchat" to false
      )
      val cfg = SentinelMonitorPrefs.load(context)
      mapOf(
        "enabled" to cfg.enabled,
        "paused" to cfg.paused,
        "whatsapp" to cfg.whatsapp,
        "instagram" to cfg.instagram,
        "snapchat" to cfg.snapchat
      )
    }

    Function("drainBufferedEvents") {
      SentinelNotificationListenerService.drainBuffer()
    }
  }
}
