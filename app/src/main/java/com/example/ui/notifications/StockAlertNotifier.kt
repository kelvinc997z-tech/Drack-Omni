package com.example.ui.notifications

import android.Manifest
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import androidx.core.content.ContextCompat
import com.example.MainActivity
import com.example.data.AlertChannel
import com.example.data.StockAlertDispatch

object StockAlertNotifier {
    private const val CHANNEL_LOW_STOCK = "low_stock_alerts_v2"
    private const val CHANNEL_AGENT = "order_agent_updates_v2"

    fun hasNotificationPermission(context: Context): Boolean =
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            ContextCompat.checkSelfPermission(
                context,
                Manifest.permission.POST_NOTIFICATIONS
            ) == PackageManager.PERMISSION_GRANTED
        } else {
            true
        }

    fun ensureChannels(context: Context) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return
        val nm = context.getSystemService(Context.NOTIFICATION_SERVICE) as? NotificationManager ?: return
        if (nm.getNotificationChannel(CHANNEL_LOW_STOCK) == null) {
            nm.createNotificationChannel(
                NotificationChannel(
                    CHANNEL_LOW_STOCK,
                    "Peringatan Stok Menipis",
                    NotificationManager.IMPORTANCE_HIGH
                ).apply {
                    description = "Notifikasi mengambang saat SKU langganan mencapai batas stok minimum."
                }
            )
        }
        if (nm.getNotificationChannel(CHANNEL_AGENT) == null) {
            nm.createNotificationChannel(
                NotificationChannel(
                    CHANNEL_AGENT,
                    "AI Agent Pemroses Pesanan",
                    NotificationManager.IMPORTANCE_HIGH
                ).apply {
                    description = "Notifikasi mengambang ringkasan eksekusi otomatis pesanan oleh AI Agent."
                }
            )
        }
    }

    fun showLowStockNotification(context: Context, dispatch: StockAlertDispatch): Boolean {
        if (!hasNotificationPermission(context)) return false
        ensureChannels(context)

        val openAppIntent = PendingIntent.getActivity(
            context,
            dispatch.sku.hashCode(),
            Intent(context, MainActivity::class.java).apply {
                flags = Intent.FLAG_ACTIVITY_SINGLE_TOP or Intent.FLAG_ACTIVITY_CLEAR_TOP
            },
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )

        val channelTarget = when (dispatch.channel) {
            AlertChannel.EMAIL -> "Email: ${dispatch.email}"
            AlertChannel.SMS -> "SMS: ${dispatch.phone}"
            AlertChannel.BOTH -> "Email (${dispatch.email}) & SMS (${dispatch.phone})"
        }
        val bodyText = "SKU ${dispatch.sku} tersisa ${dispatch.available} unit (batas ≤ ${dispatch.threshold}). Langganan: $channelTarget"

        val builder = NotificationCompat.Builder(context, CHANNEL_LOW_STOCK)
            .setSmallIcon(android.R.drawable.ic_dialog_alert)
            .setContentTitle("Stok Menipis: ${dispatch.productName}")
            .setContentText("Sisa ${dispatch.available} unit (≤ ${dispatch.threshold}) · $channelTarget")
            .setStyle(NotificationCompat.BigTextStyle().bigText(bodyText))
            .setPriority(NotificationCompat.PRIORITY_HIGH)
            .setDefaults(NotificationCompat.DEFAULT_ALL)
            .setCategory(NotificationCompat.CATEGORY_STATUS)
            .setAutoCancel(true)
            .setContentIntent(openAppIntent)

        if (dispatch.channel != AlertChannel.SMS && dispatch.email.isNotBlank()) {
            val emailPi = PendingIntent.getActivity(
                context,
                (dispatch.id + "_email").hashCode(),
                buildEmailIntent(dispatch),
                PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
            )
            builder.addAction(android.R.drawable.ic_dialog_email, "Kirim Email", emailPi)
        }
        if (dispatch.channel != AlertChannel.EMAIL && dispatch.phone.isNotBlank()) {
            val smsPi = PendingIntent.getActivity(
                context,
                (dispatch.id + "_sms").hashCode(),
                buildSmsIntent(dispatch),
                PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
            )
            builder.addAction(android.R.drawable.sym_action_chat, "Kirim SMS", smsPi)
        }

        return runCatching {
            NotificationManagerCompat.from(context).notify(dispatch.sku.hashCode(), builder.build())
            true
        }.getOrDefault(false)
    }

    fun showAgentRunNotification(context: Context, summary: String, processedCount: Int) {
        if (!hasNotificationPermission(context)) return
        ensureChannels(context)

        val openAppIntent = PendingIntent.getActivity(
            context,
            9001,
            Intent(context, MainActivity::class.java).apply {
                flags = Intent.FLAG_ACTIVITY_SINGLE_TOP or Intent.FLAG_ACTIVITY_CLEAR_TOP
            },
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )

        val builder = NotificationCompat.Builder(context, CHANNEL_AGENT)
            .setSmallIcon(android.R.drawable.ic_popup_sync)
            .setContentTitle("AI Agent: $processedCount pesanan diproses")
            .setContentText(summary)
            .setStyle(NotificationCompat.BigTextStyle().bigText(summary))
            .setPriority(NotificationCompat.PRIORITY_HIGH)
            .setDefaults(NotificationCompat.DEFAULT_ALL)
            .setCategory(NotificationCompat.CATEGORY_STATUS)
            .setAutoCancel(true)
            .setContentIntent(openAppIntent)

        runCatching {
            NotificationManagerCompat.from(context).notify(9001, builder.build())
        }
    }

    fun buildEmailIntent(dispatch: StockAlertDispatch): Intent {
        val subject = "[Drack Omni] Peringatan Stok Menipis: ${dispatch.productName} (${dispatch.sku})"
        val body = buildString {
            appendLine("Halo Tim Gudang,")
            appendLine()
            appendLine("SKU berikut telah mencapai batas stok minimum:")
            appendLine("- Produk: ${dispatch.productName}")
            appendLine("- SKU: ${dispatch.sku}")
            appendLine("- Stok Tersedia: ${dispatch.available} unit")
            appendLine("- Batas Alert: ≤ ${dispatch.threshold} unit")
            appendLine()
            append("Mohon segera lakukan pengecekan dan restock melalui Drack Omni.")
        }
        val uri = Uri.parse(
            "mailto:${Uri.encode(dispatch.email)}?subject=${Uri.encode(subject)}&body=${Uri.encode(body)}"
        )
        return Intent(Intent.ACTION_SENDTO, uri)
    }

    fun buildSmsIntent(dispatch: StockAlertDispatch): Intent {
        val smsBody =
            "[Drack Omni] Stok ${dispatch.sku} (${dispatch.productName}) tersisa ${dispatch.available} unit (batas <= ${dispatch.threshold}). Segera restock."
        return Intent(Intent.ACTION_SENDTO, Uri.parse("smsto:${Uri.encode(dispatch.phone)}")).apply {
            putExtra("sms_body", smsBody)
        }
    }
}
