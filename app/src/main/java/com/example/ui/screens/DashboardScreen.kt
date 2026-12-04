package com.example.ui.screens

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.rounded.KeyboardArrowRight
import androidx.compose.material.icons.rounded.AccountBalanceWallet
import androidx.compose.material.icons.automirrored.rounded.Assignment
import androidx.compose.material.icons.rounded.BarChart
import androidx.compose.material.icons.rounded.Inventory2
import androidx.compose.material.icons.rounded.NotificationsActive
import androidx.compose.material.icons.rounded.NotificationsNone
import androidx.compose.material.icons.rounded.Payments
import androidx.compose.material.icons.rounded.Receipt
import androidx.compose.material.icons.rounded.ShoppingBag
import androidx.compose.material.icons.rounded.Sync
import androidx.compose.material3.Button
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.PathEffect
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.example.ai.PerformanceAnalyticsUiState
import com.example.data.Channel
import com.example.data.ErpStore
import com.example.data.Order
import com.example.data.OrderStatus
import com.example.ui.components.AccentTile
import com.example.ui.components.AppCard
import com.example.ui.components.ChannelSalesPieCard
import com.example.ui.components.ChannelSalesSlice
import com.example.ui.components.CodeText
import com.example.ui.components.ControlShape
import com.example.ui.components.Eyebrow
import com.example.ui.components.FitText
import com.example.ui.components.HeaderIconButton
import com.example.ui.components.IconBubble
import com.example.ui.components.ScreenHeader
import com.example.ui.components.SectionCard
import com.example.ui.components.StatCard
import com.example.ui.components.Tone
import com.example.ui.components.ToneBadge
import com.example.ui.components.TwoUp
import com.example.ui.components.number
import com.example.ui.components.rupiah
import com.example.ui.components.screenPadding
import com.example.ui.theme.AccentChart
import com.example.ui.theme.Drack
import com.example.ui.theme.OnAccent
import com.example.ui.theme.OnAccentMuted
import java.text.SimpleDateFormat
import java.util.Calendar
import java.util.Date
import java.util.Locale
import kotlin.math.abs
import kotlin.math.roundToInt

private fun Order.isSale() = status != OrderStatus.CANCELLED && status != OrderStatus.UNPAID

private fun startOfDay(ms: Long): Long = Calendar.getInstance().apply {
    timeInMillis = ms
    set(Calendar.HOUR_OF_DAY, 0); set(Calendar.MINUTE, 0); set(Calendar.SECOND, 0); set(Calendar.MILLISECOND, 0)
}.timeInMillis

private val idLocale: Locale = Locale.forLanguageTag("id-ID")

/** Change against a named period, or says there is nothing to compare with (web `Delta`). */
private fun delta(now: Long, prev: Long, period: String): String {
    if (prev <= 0L) return "Belum ada data $period"
    val pct = (now - prev) * 100.0 / prev
    val arrow = if (pct >= 0) "▲" else "▼"
    return "$arrow ${abs(pct).roundToInt()}% dari $period"
}

private data class Period(val revenue: Long, val profit: Long, val orders: Int, val units: Int) {
    val aov: Long get() = if (orders == 0) 0 else revenue / orders
}

private data class QueueItem(val label: String, val note: String, val count: Int, val tone: Tone, val onClick: () -> Unit)

/**
 * Dashboard as a bento report, like the web (web/app/(app)/dashboard/page.tsx): the blue revenue
 * tile with the daily chart, the work queue, four figure tiles, then channel share and low stock.
 */
@Composable
fun DashboardScreen(
    store: ErpStore,
    onOpenOrders: (OrderStatus) -> Unit,
    onOpenProduct: (String) -> Unit,
    onPulled: (Int) -> Unit,
    analyticsState: PerformanceAnalyticsUiState = PerformanceAnalyticsUiState.Idle,
    onAnalyzePerformance: () -> Unit = {},
    pushUnreadCount: Int = 0,
    onOpenPushCenter: () -> Unit = {},
    onOpenListings: () -> Unit = {},
    onOpenStock: () -> Unit = {},
) {
    val s = store.state
    var activeView by rememberSaveable { mutableIntStateOf(0) }
    LaunchedEffect(activeView) {
        if (activeView == 1 && analyticsState is PerformanceAnalyticsUiState.Idle) {
            onAnalyzePerformance()
        }
    }

    val now = System.currentTimeMillis()
    val day = 24L * 3600 * 1000
    val today = startOfDay(now)
    val costOf = { o: Order -> o.items.sumOf { i -> (s.products.firstOrNull { it.sku == i.sku }?.cost ?: 0L) * i.qty } }
    fun period(from: Long, to: Long): Period {
        val sales = s.orders.filter { it.isSale() && it.createdAt >= from && it.createdAt < to }
        val revenue = sales.sumOf { it.subtotal }
        val profit = revenue - sales.sumOf { costOf(it) } - sales.sumOf { (it.subtotal * 0.08).toLong() }
        return Period(revenue, profit, sales.size, sales.sumOf { o -> o.items.sumOf { it.qty } })
    }
    val p30 = period(now - 30 * day, Long.MAX_VALUE)
    val pPrev = period(now - 60 * day, now - 30 * day)
    val pToday = period(today, Long.MAX_VALUE)
    val pYesterday = period(today - day, today)

    val count = { st: OrderStatus -> s.orders.count { it.status == st } }
    val lowStock = s.products.map { it to store.stockOf(it.sku) }.filter { it.second.available <= s.lowStockThreshold }.sortedBy { it.second.available }
    val unmapped = s.listings.count { it.sku == null }
    val toProcess = count(OrderStatus.TO_PROCESS)

    val last30 = s.orders.filter { it.createdAt >= now - 30 * day && it.isSale() }
    val channelSalesSlices = Channel.entries.map { ch ->
        val channelOrders = last30.filter { o -> store.storeOf(o)?.channel == ch }
        ChannelSalesSlice(channel = ch, revenue = channelOrders.sumOf { it.subtotal }, orderCount = channelOrders.size)
    }
    val days = (29 downTo 0).map { today - it * day }
    val perDay = days.map { d -> s.orders.filter { o -> o.isSale() && o.createdAt in d until d + day }.sumOf { it.subtotal } }

    val queue = listOf(
        QueueItem("Perlu diproses", "Atur pengiriman sebelum batas kirim", toProcess, Tone.WARNING) { onOpenOrders(OrderStatus.TO_PROCESS) },
        QueueItem("Siap kirim", "Menunggu diserahkan ke kurir", count(OrderStatus.READY_TO_SHIP), Tone.PRIMARY) { onOpenOrders(OrderStatus.READY_TO_SHIP) },
        QueueItem("Belum dibayar", "Belum bisa diproses", count(OrderStatus.UNPAID), Tone.NEUTRAL) { onOpenOrders(OrderStatus.UNPAID) },
        QueueItem("Listing belum di-mapping", "Stok listing ini tidak ikut sinkron", unmapped, Tone.DANGER) { onOpenListings() },
        QueueItem("Stok menipis (≤ ${s.lowStockThreshold})", "SKU perlu restock", lowStock.size, Tone.WARNING) { onOpenStock() },
    )

    LazyColumn(
        modifier = Modifier.fillMaxWidth(),
        contentPadding = screenPadding(),
        verticalArrangement = Arrangement.spacedBy(20.dp)
    ) {
        item {
            val asOf = SimpleDateFormat("EEEE, d MMMM yyyy 'pukul' HH.mm", idLocale).format(Date(now))
            ScreenHeader(
                title = "Dashboard",
                subtitle = "Per $asOf · ${s.stores.size} toko terhubung",
                actions = {
                    HeaderIconButton(
                        Icons.Rounded.NotificationsActive,
                        contentDescription = "Notifikasi push: $pushUnreadCount belum dibaca",
                        onClick = onOpenPushCenter,
                        badge = pushUnreadCount,
                        active = pushUnreadCount > 0,
                    )
                    HeaderIconButton(
                        Icons.Rounded.NotificationsNone,
                        contentDescription = "Pesanan: $toProcess perlu diproses",
                        onClick = { onOpenOrders(OrderStatus.TO_PROCESS) },
                        badge = toProcess
                    )
                }
            )
        }
        item {
            Button(
                onClick = { onPulled(store.pullOrders()) },
                shape = ControlShape,
                modifier = Modifier.fillMaxWidth().heightIn(min = 48.dp),
                contentPadding = PaddingValues(horizontal = 20.dp)
            ) {
                Icon(Icons.Rounded.Sync, contentDescription = null, modifier = Modifier.size(18.dp))
                Spacer(Modifier.width(8.dp))
                Text("Tarik pesanan terbaru")
            }
        }
        item { DashboardViewTabs(activeTab = activeView, onSelectTab = { activeView = it }) }
        if (activeView == 1) {
            dashboardAiPerformanceContent(
                store = store,
                analyticsState = analyticsState,
                onAnalyzePerformance = onAnalyzePerformance,
                onOpenProduct = onOpenProduct,
            )
        } else {
            item { RevenueTile(p30, pPrev, perDay, days) }
            item { WorkQueueTile(queue) }
            item {
                Column(verticalArrangement = Arrangement.spacedBy(16.dp)) {
                    TwoUp(
                        { m -> StatCard("Omzet hari ini", rupiah(pToday.revenue), m, hint = delta(pToday.revenue, pYesterday.revenue, "kemarin"), icon = Icons.Rounded.AccountBalanceWallet) },
                        { m -> StatCard("Laba kotor 30 hari", rupiah(p30.profit), m, hint = delta(p30.profit, pPrev.profit, "30 hari sebelumnya"), valueColor = if (p30.profit < 0) Drack.colors.danger else null, icon = Icons.Rounded.Payments) },
                    )
                    TwoUp(
                        { m -> StatCard("Pesanan 30 hari", number(p30.orders), m, hint = delta(p30.orders.toLong(), pPrev.orders.toLong(), "30 hari sebelumnya"), icon = Icons.Rounded.ShoppingBag) },
                        { m -> StatCard("Rata-rata per pesanan", rupiah(p30.aov), m, hint = "${number(p30.units)} unit terjual", icon = Icons.Rounded.Receipt) },
                    )
                    Text(
                        "Omzet = subtotal pesanan yang sudah dibayar dan tidak dibatalkan, sebelum ongkir. Laba kotor = omzet − biaya platform (perkiraan 8%) − HPP.",
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                    )
                }
            }
            item { ChannelSalesPieCard(slices = channelSalesSlices, periodLabel = "30 hari terakhir") }
            item {
                SectionCard("Stok menipis (≤ ${s.lowStockThreshold})", trailing = { IconBubble(Icons.Rounded.Inventory2) }) {
                    if (lowStock.isEmpty()) {
                        Text("Semua stok di atas batas. Tidak ada SKU dengan stok tersedia ${s.lowStockThreshold} atau kurang.", style = MaterialTheme.typography.bodyMedium)
                    }
                    lowStock.forEachIndexed { i, (p, st) ->
                        if (i > 0) HorizontalDivider(color = MaterialTheme.colorScheme.outlineVariant)
                        Row(
                            modifier = Modifier
                                .fillMaxWidth()
                                .heightIn(min = 48.dp)
                                .clip(ControlShape)
                                .clickable(onClickLabel = "Buka ${p.name}") { onOpenProduct(p.sku) }
                                .padding(vertical = 4.dp),
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Column(Modifier.weight(1f)) {
                                Text(p.name, style = MaterialTheme.typography.bodyMedium)
                                CodeText(p.sku)
                            }
                            ToneBadge("${st.available} tersedia", if (st.available == 0) Tone.DANGER else Tone.WARNING)
                        }
                    }
                }
            }
        }
    }
}

/** The one accent tile on the Dashboard: 30-day revenue, change, and the daily chart. */
@Composable
private fun RevenueTile(p30: Period, pPrev: Period, perDay: List<Long>, days: List<Long>) {
    AccentTile(Modifier.fillMaxWidth()) {
        Column {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Column(Modifier.weight(1f)) {
                    Text("Omzet harian", style = MaterialTheme.typography.titleLarge, color = OnAccent, modifier = Modifier.semantics { heading() })
                    Text("30 hari terakhir, dalam rupiah", style = MaterialTheme.typography.bodySmall, color = OnAccentMuted)
                }
                IconBubble(Icons.Rounded.BarChart)
            }
            Spacer(Modifier.height(16.dp))
            Eyebrow("Omzet 30 hari", color = OnAccentMuted)
            FitText(
                rupiah(p30.revenue),
                style = MaterialTheme.typography.displayLarge.copy(fontSize = 40.sp, lineHeight = 44.sp),
                color = OnAccent,
                minSize = 22.sp,
            )
            Text(delta(p30.revenue, pPrev.revenue, "30 hari sebelumnya"), style = MaterialTheme.typography.bodySmall, color = OnAccentMuted)
            Spacer(Modifier.height(16.dp))
            RevenueChart(perDay, days)
            Spacer(Modifier.height(8.dp))
            Text(
                "Sumber: pesanan per tanggal pesanan, tanpa Belum Bayar dan Dibatalkan.",
                style = MaterialTheme.typography.bodySmall,
                color = OnAccentMuted,
            )
        }
    }
}

/** One blue series, a dashed average line and an outlined bar for today (web RevenueChart). */
@Composable
private fun RevenueChart(perDay: List<Long>, days: List<Long>) {
    val max = (perDay.maxOrNull() ?: 0L).coerceAtLeast(1L)
    val avg = if (perDay.isEmpty()) 0L else perDay.sum() / perDay.size
    val peakIndex = perDay.indices.maxByOrNull { perDay[it] } ?: 0
    val dayFormat = SimpleDateFormat("d MMM", idLocale)
    val summary = "Grafik omzet harian 30 hari. Rata-rata ${rupiah(avg)} per hari, tertinggi ${rupiah(perDay.getOrElse(peakIndex) { 0 })} " +
        "pada ${dayFormat.format(Date(days.getOrElse(peakIndex) { 0 }))}, hari ini ${rupiah(perDay.lastOrNull() ?: 0)}."
    Column(Modifier.semantics(mergeDescendants = true) { contentDescription = summary }) {
        Canvas(Modifier.fillMaxWidth().height(132.dp)) {
            val n = perDay.size
            if (n == 0) return@Canvas
            val slot = size.width / n
            val barW = slot * 0.62f
            val baseline = size.height
            perDay.forEachIndexed { i, v ->
                val h = (size.height * v / max).coerceAtLeast(if (v > 0) 2f else 0f)
                val x = i * slot + (slot - barW) / 2
                val isToday = i == n - 1
                if (isToday) {
                    drawRoundRect(
                        OnAccent,
                        topLeft = Offset(x, baseline - h.coerceAtLeast(3f)),
                        size = Size(barW, h.coerceAtLeast(3f)),
                        cornerRadius = CornerRadius(2.dp.toPx()),
                        style = Stroke(width = 1.5.dp.toPx()),
                    )
                } else {
                    drawRoundRect(
                        AccentChart,
                        topLeft = Offset(x, baseline - h),
                        size = Size(barW, h),
                        cornerRadius = CornerRadius(2.dp.toPx()),
                    )
                }
            }
            val avgY = baseline - size.height * avg / max
            drawLine(
                OnAccent.copy(alpha = 0.8f),
                Offset(0f, avgY),
                Offset(size.width, avgY),
                strokeWidth = 1.dp.toPx(),
                pathEffect = PathEffect.dashPathEffect(floatArrayOf(6.dp.toPx(), 4.dp.toPx())),
            )
            drawLine(Color.White.copy(alpha = 0.6f), Offset(0f, baseline), Offset(size.width, baseline), strokeWidth = 1.dp.toPx())
        }
        Spacer(Modifier.height(6.dp))
        Row(Modifier.fillMaxWidth()) {
            Text(dayFormat.format(Date(days.firstOrNull() ?: 0)), style = MaterialTheme.typography.labelSmall, color = OnAccentMuted, modifier = Modifier.weight(1f))
            Text("Garis putus: rata-rata · Garis tepi: hari ini", style = MaterialTheme.typography.labelSmall, color = OnAccentMuted)
        }
    }
}

/** Antrian kerja: what needs doing now, each row opens the matching list. */
@Composable
private fun WorkQueueTile(items: List<QueueItem>) {
    val scheme = MaterialTheme.colorScheme
    val c = Drack.colors
    AppCard(Modifier.fillMaxWidth(), spacing = 10.dp) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            Column(Modifier.weight(1f)) {
                Text("Antrian kerja", style = MaterialTheme.typography.titleLarge, modifier = Modifier.semantics { heading() })
                Text("Pekerjaan yang menunggu tindakan, saat ini", style = MaterialTheme.typography.bodySmall, color = scheme.onSurfaceVariant)
            }
            IconBubble(Icons.AutoMirrored.Rounded.Assignment)
        }
        Spacer(Modifier.height(2.dp))
        items.forEach { q ->
            val tone = when {
                q.count == 0 -> scheme.onSurfaceVariant
                q.tone == Tone.WARNING -> c.warning
                q.tone == Tone.DANGER -> c.danger
                q.tone == Tone.PRIMARY -> scheme.primary
                else -> scheme.onSurface
            }
            Row(
                Modifier
                    .fillMaxWidth()
                    .heightIn(min = 64.dp)
                    .clip(ControlShape)
                    .border(1.dp, scheme.outlineVariant, ControlShape)
                    .clickable(onClickLabel = "Buka ${q.label}", onClick = q.onClick)
                    .padding(horizontal = 14.dp, vertical = 10.dp),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Column(Modifier.weight(1f)) {
                    Text(q.label, style = MaterialTheme.typography.titleSmall)
                    Text(if (q.count > 0) q.note else "Tidak ada", style = MaterialTheme.typography.bodySmall, color = scheme.onSurfaceVariant)
                }
                Spacer(Modifier.width(8.dp))
                Text(number(q.count), fontSize = 28.sp, lineHeight = 30.sp, fontWeight = FontWeight.SemiBold, color = tone)
                Icon(Icons.AutoMirrored.Rounded.KeyboardArrowRight, contentDescription = null, tint = scheme.onSurfaceVariant, modifier = Modifier.size(18.dp))
            }
        }
    }
}
