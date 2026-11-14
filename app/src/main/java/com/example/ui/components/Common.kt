package com.example.ui.components

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.example.data.Channel
import com.example.data.OrderStatus
import java.text.NumberFormat
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

private val idLocale: Locale = Locale.forLanguageTag("id-ID")
private val rupiahFormat = NumberFormat.getCurrencyInstance(idLocale).apply { maximumFractionDigits = 0 }
private val numberFormat = NumberFormat.getIntegerInstance(idLocale)

fun rupiah(v: Long): String = rupiahFormat.format(v)
fun number(v: Int): String = numberFormat.format(v)
fun dateTime(ms: Long): String = SimpleDateFormat("dd MMM, HH:mm", idLocale).format(Date(ms))

/** Channel mark color; TikTok's near-black becomes light in dark mode so it stays visible. */
@Composable
fun channelColor(channel: Channel): Color =
    if (channel == Channel.TIKTOK && MaterialTheme.colorScheme.background.luminanceIsDark()) Color(0xFFE6E8EC)
    else Color(channel.color)

@Composable
fun ChannelBadge(channel: Channel, modifier: Modifier = Modifier) {
    Row(modifier = modifier, verticalAlignment = Alignment.CenterVertically) {
        Box(
            Modifier
                .size(10.dp)
                .background(channelColor(channel), RoundedCornerShape(2.dp))
        )
        Spacer(Modifier.width(6.dp))
        Text(channel.label, style = MaterialTheme.typography.labelMedium, color = MaterialTheme.colorScheme.onSurface)
    }
}

/** Status colors follow the web app (components/ui-client.tsx STATUS_TONE). */
@Composable
fun StatusBadge(status: OrderStatus) {
    val dark = MaterialTheme.colorScheme.background.luminanceIsDark()
    val (bg, fg) = when (status) {
        OrderStatus.UNPAID -> if (dark) Color(0xFF252C3B) to Color(0xFFC9CFD9) else Color(0xFFE6E9EF) to Color(0xFF3A4352)
        OrderStatus.TO_PROCESS -> if (dark) Color(0xFF382A0F) to Color(0xFFEDB052) else Color(0xFFFCEFD8) to Color(0xFF8A5300)
        OrderStatus.READY_TO_SHIP -> if (dark) Color(0xFF1F2A52) to Color(0xFF8EA1F0) else Color(0xFFE8ECFA) to Color(0xFF2B44A8)
        OrderStatus.SHIPPED -> if (dark) Color(0xFF0E2C38) to Color(0xFF5BC0E3) else Color(0xFFE1F1F7) to Color(0xFF0D6A8A)
        OrderStatus.COMPLETED -> if (dark) Color(0xFF10301F) to Color(0xFF4CC587) else Color(0xFFE2F3E9) to Color(0xFF12784A)
        OrderStatus.CANCELLED -> if (dark) Color(0xFF3D1815) to Color(0xFFF28B80) else Color(0xFFFCEBE9) to Color(0xFFB42318)
    }
    Text(
        status.label,
        color = fg,
        style = MaterialTheme.typography.labelSmall,
        fontWeight = FontWeight.SemiBold,
        modifier = Modifier
            .background(bg, RoundedCornerShape(4.dp))
            .padding(horizontal = 8.dp, vertical = 3.dp)
    )
}

private fun Color.luminanceIsDark(): Boolean = (0.299f * red + 0.587f * green + 0.114f * blue) < 0.5f

@Composable
fun StatCard(label: String, value: String, modifier: Modifier = Modifier, hint: String? = null, valueColor: Color? = null) {
    Card(
        modifier = modifier,
        shape = RoundedCornerShape(10.dp),
        colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface),
        elevation = CardDefaults.cardElevation(defaultElevation = 1.dp)
    ) {
        Column(Modifier.padding(14.dp)) {
            Text(label, style = MaterialTheme.typography.labelMedium, color = MaterialTheme.colorScheme.onSurfaceVariant)
            Spacer(Modifier.height(4.dp))
            Text(
                value,
                style = MaterialTheme.typography.titleLarge,
                fontWeight = FontWeight.Bold,
                color = valueColor ?: MaterialTheme.colorScheme.onSurface
            )
            if (hint != null) {
                Spacer(Modifier.height(2.dp))
                Text(hint, style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
            }
        }
    }
}

@Composable
fun SectionCard(title: String, modifier: Modifier = Modifier, content: @Composable () -> Unit) {
    Card(
        modifier = modifier.fillMaxWidth(),
        shape = RoundedCornerShape(10.dp),
        colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface),
        elevation = CardDefaults.cardElevation(defaultElevation = 1.dp)
    ) {
        Column(Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
            Text(title, style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.SemiBold)
            content()
        }
    }
}

/** Identifiers (order no., SKU, resi) in monospace, like the web app's .code style. */
@Composable
fun CodeText(text: String, modifier: Modifier = Modifier) {
    Text(
        text,
        modifier = modifier,
        fontFamily = FontFamily.Monospace,
        fontSize = 12.sp,
        color = MaterialTheme.colorScheme.onSurfaceVariant
    )
}
