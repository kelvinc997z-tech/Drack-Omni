package com.example

import android.content.Intent
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import com.example.ai.configureAppCheck
import com.example.notifications.FcmPushManager
import com.example.ui.AppRoot
import com.example.ui.notifications.StockAlertNotifier
import com.example.ui.theme.DrackOmniTheme

data class PushDeepLink(
    val target: String,
    val sku: String? = null,
    val seq: Long = System.nanoTime(),
)

class MainActivity : ComponentActivity() {
    private var pendingDeepLink by mutableStateOf<PushDeepLink?>(null)

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        configureAppCheck(this, intent)
        FcmPushManager.initialize(applicationContext)
        extractPushDeepLink(intent)?.let { pendingDeepLink = it }
        enableEdgeToEdge()
        setContent {
            DrackOmniTheme {
                // Native Drack Omni app with built-in demo data; the web version opens from "Lainnya".
                AppRoot(
                    webUrl = getString(R.string.base_url),
                    pendingDeepLink = pendingDeepLink,
                    onConsumeDeepLink = { pendingDeepLink = null },
                )
            }
        }
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        setIntent(intent)
        extractPushDeepLink(intent)?.let { pendingDeepLink = it }
    }

    private fun extractPushDeepLink(intent: Intent?): PushDeepLink? {
        val target = intent?.getStringExtra(StockAlertNotifier.EXTRA_PUSH_NAV_TARGET)?.takeIf { it.isNotBlank() }
            ?: return null
        val sku = intent.getStringExtra(StockAlertNotifier.EXTRA_PUSH_SKU)?.takeIf { it.isNotBlank() }
        return PushDeepLink(target = target, sku = sku)
    }
}
