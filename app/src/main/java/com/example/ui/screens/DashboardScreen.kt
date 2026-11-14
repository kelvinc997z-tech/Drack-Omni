package com.example.ui.screens

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.clickable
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
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Button
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.foundation.background
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import com.example.data.Channel
import com.example.data.ErpStore
import com.example.data.Order
import com.example.data.OrderStatus
import com.example.ui.components.SectionCard
import com.example.ui.components.StatCard
import com.example.ui.components.channelColor
import com.example.ui.components.number
import com.example.ui.components.rupiah
import java.util.Calendar

private fun Order.isSale() = status != OrderStatus.CANCELLED && status != OrderStatus.UNPAID

private fun startOfDay(ms: Long): Long = Calendar.getInstance().apply {
    timeInMillis = ms
    set(Calendar.HOUR_OF_DAY, 0); set(Calendar.MINUTE, 0); set(Calendar.SECOND, 0); set(Calendar.MILLISECOND, 0)
}.timeInMillis

@Composable
fun DashboardScreen(store: ErpStore, onOpenOrders: (OrderStatus) -> Unit, onPulled: (Int) -> Unit) {
    val s = store.state
    val now = System.currentTimeMillis()
    val day = 24L * 3600 * 1000
    val today = startOfDay(now)
    val last30 = s.orders.filter { it.createdAt >= now - 30 * day && it.isSale() }
    val todaySales = s.orders.filter { it.createdAt >= today && it.isSale() }
    val revenue30 = last30.sumOf { it.subtotal }
    val cost = { o: Order -> o.items.sumOf { i -> (s.products.firstOrNull { it.sku == i.sku }?.cost ?: 0L) * i.qty } }
    val profit30 = revenue30 - last30.sumOf { cost(it) } - last30.sumOf { (it.subtotal * 0.08).toLong() }
    val count = { st: OrderStatus -> s.orders.count { it.status == st } }
    val lowStock = s.products.map { it to store.stockOf(it.sku) }.filter { it.second.available <= s.lowStockThreshold }.sortedBy { it.second.available }

    // Revenue per day per channel, last 14 days.
    val days = (13 downTo 0).map { today - it * day }
    val perDay = days.map { d ->
        Channel.entries.associateWith { ch ->
            s.orders.filter { o -> o.isSale() && o.createdAt in d until d + day && store.storeOf(o)?.channel == ch }.sumOf { it.subtotal }
        }
    }

    LazyColumn(
        modifier = Modifier.fillMaxWidth(),
        contentPadding = androidx.compose.foundation.layout.PaddingValues(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        item {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Column(Modifier.weight(1f)) {
                    Text("Dashboard", style = MaterialTheme.typography.headlineSmall, fontWeight = FontWeight.Bold)
                    Text("${s.stores.size} toko terhubung · 30 hari terakhir", style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                }
                Button(onClick = { onPulled(store.pullOrders()) }) { Text("Tarik pesanan") }
            }
        }
        item {
            SectionCard("Perlu tindakan") {
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    QueueTile("Perlu diproses", count(OrderStatus.TO_PROCESS), Color(0xFF8A5300), Modifier.weight(1f)) { onOpenOrders(OrderStatus.TO_PROCESS) }
                    QueueTile("Siap kirim", count(OrderStatus.READY_TO_SHIP), MaterialTheme.colorScheme.primary, Modifier.weight(1f)) { onOpenOrders(OrderStatus.READY_TO_SHIP) }
                    QueueTile("Belum bayar", count(OrderStatus.UNPAID), MaterialTheme.colorScheme.onSurfaceVariant, Modifier.weight(1f)) { onOpenOrders(OrderStatus.UNPAID) }
                }
            }
        }
        item {
            Row(horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                StatCard("Omzet hari ini", rupiah(todaySales.sumOf { it.subtotal }), Modifier.weight(1f), hint = "${todaySales.size} pesanan")
                StatCard("Omzet 30 hari", rupiah(revenue30), Modifier.weight(1f), hint = "${number(last30.size)} pesanan")
            }
        }
        item {
            Row(horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                StatCard("Laba kotor 30 hari", rupiah(profit30), Modifier.weight(1f), hint = "Omzet − HPP − biaya", valueColor = Color(0xFF12784A))
                StatCard("Rata-rata pesanan", rupiah(if (last30.isEmpty()) 0 else revenue30 / last30.size), Modifier.weight(1f))
            }
        }
        item {
            SectionCard("Omzet harian per channel (14 hari)") {
                RevenueBars(perDay)
                Row(horizontalArrangement = Arrangement.spacedBy(14.dp)) {
                    Channel.entries.forEach { ch ->
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            Box(Modifier.size(10.dp).background(channelColor(ch), RoundedCornerShape(2.dp)))
                            Spacer(Modifier.width(4.dp))
                            Text(ch.label, style = MaterialTheme.typography.labelSmall)
                        }
                    }
                }
            }
        }
        item {
            SectionCard("Stok menipis (≤ ${s.lowStockThreshold})") {
                if (lowStock.isEmpty()) Text("Semua stok aman.", style = MaterialTheme.typography.bodyMedium)
                lowStock.forEach { (p, st) ->
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Column(Modifier.weight(1f)) {
                            Text(p.name, style = MaterialTheme.typography.bodyMedium)
                            Text(p.sku, style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                        }
                        Text(
                            "${st.available} tersedia",
                            color = if (st.available == 0) MaterialTheme.colorScheme.error else Color(0xFF8A5300),
                            fontWeight = FontWeight.SemiBold
                        )
                    }
                }
            }
        }
    }
}

@Composable
private fun QueueTile(label: String, value: Int, color: Color, modifier: Modifier, onClick: () -> Unit) {
    Column(
        modifier
            .background(MaterialTheme.colorScheme.background, RoundedCornerShape(8.dp))
            .clickable(onClick = onClick)
            .padding(10.dp)
    ) {
        Text(label, style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
        Text(value.toString(), style = MaterialTheme.typography.titleLarge, fontWeight = FontWeight.Bold, color = color)
    }
}

@Composable
private fun RevenueBars(perDay: List<Map<Channel, Long>>) {
    val max = (perDay.maxOfOrNull { it.values.sum() } ?: 0L).coerceAtLeast(1L)
    val gridColor = MaterialTheme.colorScheme.outline.copy(alpha = 0.3f)
    val colors = Channel.entries.associateWith { channelColor(it) }
    Canvas(Modifier.fillMaxWidth().height(150.dp).padding(top = 4.dp)) {
        val n = perDay.size
        val slot = size.width / n
        val barW = slot * 0.62f
        for (g in 0..3) {
            val y = size.height * g / 3f
            drawLine(gridColor, Offset(0f, y), Offset(size.width, y), strokeWidth = 1f)
        }
        perDay.forEachIndexed { i, m ->
            var top = size.height
            Channel.entries.forEach { ch ->
                val h = size.height * (m[ch] ?: 0L) / max
                if (h > 0f) {
                    top -= h
                    drawRoundRect(
                        color = colors.getValue(ch),
                        topLeft = Offset(i * slot + (slot - barW) / 2, top),
                        size = Size(barW, h - 1f),
                        cornerRadius = CornerRadius(2f, 2f)
                    )
                }
            }
        }
    }
}
