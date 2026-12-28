package com.sentinel.monitor

import android.app.Notification
import android.service.notification.NotificationListenerService
import android.service.notification.StatusBarNotification
import java.util.ArrayDeque

/**
 * Opt-in NotificationListenerService strictly scoped to user-enabled WhatsApp,
 * Instagram, and Snapchat message notifications.
 */
class SentinelNotificationListenerService : NotificationListenerService() {

  override fun onNotificationPosted(sbn: StatusBarNotification?) {
    if (sbn == null) return
    val notification = sbn.notification ?: return

    // Skip group summaries and ongoing/foreground service banners
    if ((notification.flags and Notification.FLAG_GROUP_SUMMARY) != 0) return
    if ((notification.flags and Notification.FLAG_ONGOING_EVENT) != 0) return

    val appKey = SentinelMonitorPrefs.resolveAllowedApp(applicationContext, sbn.packageName)
      ?: return

    val extras = notification.extras ?: return
    val title = extras.getCharSequence(Notification.EXTRA_TITLE)?.toString()?.trim().orEmpty()
    val bigText = extras.getCharSequence(Notification.EXTRA_BIG_TEXT)?.toString()?.trim()
    val text = if (!bigText.isNullOrEmpty()) {
      bigText
    } else {
      extras.getCharSequence(Notification.EXTRA_TEXT)?.toString()?.trim().orEmpty()
    }

    if (text.isEmpty()) return

    val event: Map<String, Any> = mapOf(
      "id" to "${sbn.key}:${sbn.postTime}",
      "app" to appKey,
      "packageName" to sbn.packageName,
      "contact" to if (title.isNotEmpty()) title else "Unknown sender",
      "text" to text,
      "timestamp" to sbn.postTime
    )

    val listener = activeListener
    if (listener != null) {
      listener(event)
    } else {
      synchronized(bufferLock) {
        if (eventBuffer.size >= MAX_BUFFERED_EVENTS) {
          eventBuffer.removeFirst()
        }
        eventBuffer.addLast(event)
      }
    }
  }

  companion object {
    private const val MAX_BUFFERED_EVENTS = 25
    private val bufferLock = Any()
    private val eventBuffer = ArrayDeque<Map<String, Any>>(MAX_BUFFERED_EVENTS)

    @Volatile
    var activeListener: ((Map<String, Any>) -> Unit)? = null

    fun drainBuffer(): List<Map<String, Any>> {
      synchronized(bufferLock) {
        val out = eventBuffer.toList()
        eventBuffer.clear()
        return out
      }
    }

    fun clearBuffer() {
      synchronized(bufferLock) {
        eventBuffer.clear()
      }
    }
  }
}
