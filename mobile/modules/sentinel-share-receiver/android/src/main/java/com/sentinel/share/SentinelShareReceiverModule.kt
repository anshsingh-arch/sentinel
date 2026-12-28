package com.sentinel.share

import android.content.Intent
import android.net.Uri
import android.os.Build
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.io.File
import java.io.FileOutputStream

private const val MAX_SHARED_IMAGE_BYTES = 5L * 1024L * 1024L

class SentinelShareReceiverModule : Module() {
  @Volatile
  private var pendingShare: Map<String, Any?>? = null

  override fun definition() = ModuleDefinition {
    Name("SentinelShareReceiver")

    Events("onShareReceived")

    OnCreate {
      appContext.currentActivity?.intent?.let { intent ->
        extractShare(intent)?.let { payload ->
          pendingShare = payload
        }
      }
    }

    OnNewIntent { intent ->
      extractShare(intent)?.let { payload ->
        pendingShare = payload
        sendEvent("onShareReceived", payload)
      }
    }

    Function("getInitialShare") {
      pendingShare
    }

    Function("clearInitialShare") {
      pendingShare = null
      null
    }
  }

  private fun extractShare(intent: Intent): Map<String, Any?>? {
    val action = intent.action ?: return null
    val mimeType = intent.type.orEmpty()

    if (action == Intent.ACTION_SEND) {
      if (mimeType.startsWith("text/")) {
        val text = intent.getStringExtra(Intent.EXTRA_TEXT)?.trim()
        if (!text.isNullOrEmpty()) {
          return mapOf("text" to text, "mimeType" to mimeType)
        }
      }
      if (mimeType.startsWith("image/")) {
        val uri = readStreamUri(intent) ?: return null
        val cached = copyUriToCache(uri, mimeType) ?: return null
        return mapOf("imageUri" to cached, "mimeType" to mimeType)
      }
    }

    if (action == Intent.ACTION_SEND_MULTIPLE && mimeType.startsWith("image/")) {
      val uris = readStreamUriList(intent)
      val first = uris.firstOrNull() ?: return null
      val cached = copyUriToCache(first, mimeType) ?: return null
      return mapOf("imageUri" to cached, "mimeType" to mimeType)
    }

    return null
  }

  @Suppress("DEPRECATION")
  private fun readStreamUri(intent: Intent): Uri? {
    return if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
      intent.getParcelableExtra(Intent.EXTRA_STREAM, Uri::class.java)
    } else {
      intent.getParcelableExtra(Intent.EXTRA_STREAM)
    }
  }

  @Suppress("DEPRECATION")
  private fun readStreamUriList(intent: Intent): List<Uri> {
    return if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
      intent.getParcelableArrayListExtra(Intent.EXTRA_STREAM, Uri::class.java).orEmpty()
    } else {
      intent.getParcelableArrayListExtra<Uri>(Intent.EXTRA_STREAM).orEmpty()
    }
  }

  private fun copyUriToCache(uri: Uri, mimeType: String): String? {
    val context = appContext.reactContext ?: return null
    val ext = when {
      mimeType.contains("png") -> "png"
      mimeType.contains("webp") -> "webp"
      else -> "jpg"
    }
    val outFile = File(context.cacheDir, "sentinel_shared_${System.currentTimeMillis()}.$ext")
    return try {
      context.contentResolver.openInputStream(uri)?.use { input ->
        FileOutputStream(outFile).use { output ->
          val buffer = ByteArray(8192)
          var total = 0L
          while (true) {
            val read = input.read(buffer)
            if (read == -1) break
            total += read
            if (total > MAX_SHARED_IMAGE_BYTES) {
              outFile.delete()
              return null
            }
            output.write(buffer, 0, read)
          }
        }
      } ?: return null
      Uri.fromFile(outFile).toString()
    } catch (_: Exception) {
      outFile.delete()
      null
    }
  }
}
