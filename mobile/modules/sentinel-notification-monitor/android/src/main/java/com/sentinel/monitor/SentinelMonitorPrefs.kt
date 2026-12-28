package com.sentinel.monitor

import android.content.Context

data class MonitorConfig(
  val enabled: Boolean,
  val paused: Boolean,
  val whatsapp: Boolean,
  val instagram: Boolean,
  val snapchat: Boolean
)

/**
 * SharedPreferences-backed strict opt-in allowlist for notification monitoring.
 * Every flag defaults to false so nothing is ever read without explicit user opt-in.
 */
object SentinelMonitorPrefs {
  private const val PREFS_NAME = "sentinel_monitor_prefs"
  private const val KEY_ENABLED = "enabled"
  private const val KEY_PAUSED = "paused"
  private const val KEY_WHATSAPP = "whatsapp"
  private const val KEY_INSTAGRAM = "instagram"
  private const val KEY_SNAPCHAT = "snapchat"

  private val ALLOWED_PACKAGES: Map<String, String> = mapOf(
    "com.whatsapp" to "whatsapp",
    "com.whatsapp.w4b" to "whatsapp",
    "com.instagram.android" to "instagram",
    "com.snapchat.android" to "snapchat"
  )

  fun load(context: Context): MonitorConfig {
    val prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
    return MonitorConfig(
      enabled = prefs.getBoolean(KEY_ENABLED, false),
      paused = prefs.getBoolean(KEY_PAUSED, false),
      whatsapp = prefs.getBoolean(KEY_WHATSAPP, false),
      instagram = prefs.getBoolean(KEY_INSTAGRAM, false),
      snapchat = prefs.getBoolean(KEY_SNAPCHAT, false)
    )
  }

  fun save(context: Context, config: MonitorConfig) {
    context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE).edit()
      .putBoolean(KEY_ENABLED, config.enabled)
      .putBoolean(KEY_PAUSED, config.paused)
      .putBoolean(KEY_WHATSAPP, config.whatsapp)
      .putBoolean(KEY_INSTAGRAM, config.instagram)
      .putBoolean(KEY_SNAPCHAT, config.snapchat)
      .apply()
  }

  fun resolveAllowedApp(context: Context, packageName: String?): String? {
    if (packageName.isNullOrBlank()) return null
    val cfg = load(context)
    if (!cfg.enabled || cfg.paused) return null
    val appKey = ALLOWED_PACKAGES[packageName] ?: return null
    return when (appKey) {
      "whatsapp" -> if (cfg.whatsapp) appKey else null
      "instagram" -> if (cfg.instagram) appKey else null
      "snapchat" -> if (cfg.snapchat) appKey else null
      else -> null
    }
  }
}
