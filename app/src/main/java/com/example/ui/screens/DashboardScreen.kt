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
import androidx.compose.foundation.layout.IntrinsicSize
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.rounded.ArrowForward
import androidx.compose.material.icons.automirrored.rounded.TrendingUp
import androidx.compose.material.icons.rounded.AccountBalanceWallet
import androidx.compose.material.icons.rounded.NotificationsActive
import androidx.compose.material.icons.rounded.NotificationsNone
import androidx.compose.material.icons.rounded.Payments
import androidx.compose.material.icons.rounded.ShoppingBag
import androidx.compose.material.icons.rounded.Sync
import androidx.compose.material3.Button
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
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
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.RoundRect
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.drawscope.clipPath
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.foundation.background
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import com.example.ai.PerformanceAnalyticsUiState
import com.example.data.Channel
import com.example.data.ErpStore
import com.example.data.Order
import com.example.data.OrderStatus
import com.example.ui.components.CardShape
import com.example.ui.components.ChannelBadge
import com.example.ui.components.ChannelSalesPieCard
import com.example.ui.components.ChannelSalesSlice
import com.example.ui.components.CodeText
import com.example.ui.components.HeaderIconButton
import com.example.ui.components.ScreenHeader
import com.example.ui.components.SectionCard
import com.example.ui.components.screenPadding
import com.example.ui.components.successColor
import com.example.ui.components.warningColor
import com.example.ui.theme.Primary
import com.example.ui.theme.PrimaryPressed
import com.example.ui.theme.White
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
fun DashboardScreen(
    store: ErpStore,
    onOpenOrders: (OrderStatus) -> Unit,
    onOpenProduct: (String) -> Unit,
    onPulled: (Int) -> Unit,
    analyticsState: PerformanceAnalyticsUiState = PerformanceAnalyticsUiState.Idle,
    onAnalyzePerformance: () -> Unit = {},
    pushUnreadCount: Int = 0,
    onOpenPushCenter: () -> Unit = {},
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
    val last30 = s.orders.filter { it.createdAt >= now - 30 * day && it.isSale() }
    val todaySales = s.orders.filter { it.createdAt >= today && it.isSale() }
    val revenue30 = last30.sumOf { it.subtotal }
    val cost = { o: Order -> o.items.sumOf { i -> (s.products.firstOrNull { it.sku == i.sku }?.cost ?: 0L) * i.qty } }
    val profit30 = revenue30 - last30.sumOf { cost(it) } - last30.sumOf { (it.subtotal * 0.08).toLong() }
    val count = { st: OrderStatus -> s.orders.count { it.status == st } }
    val lowStock = s.products.map { it to store.stockOf(it.sku) }.filter { it.second.available <= s.lowStockThreshold }.sortedBy { it.second.available }

    // Channel contribution share over the last 30 days.
    val channelSalesSlices = Channel.entries.map { ch ->
        val channelOrders = last30.filter { o -> store.storeOf(o)?.channel == ch }
        ChannelSalesSlice(
            channel = ch,
            revenue = channelOrders.sumOf { it.subtotal },
            orderCount = channelOrders.size,
        )
    }

    // Revenue per day per channel, last 14 days.
    val days = (13 downTo 0).map { today - it * day }
    val perDay = days.map { d ->
        Channel.entries.associateWith { ch ->
            s.orders.filter { o -> o.isSale() && o.createdAt in d until d + day && store.storeOf(o)?.channel == ch }.sumOf { it.subtotal }
        }
    }

    val toProcess = count(OrderStatus.TO_PROCESS)
    LazyColumn(
        modifier = Modifier.fillMaxWidth(),
        contentPadding = screenPadding(),
        verticalArrangement = Arrangement.spacedBy(14.dp)
    ) {
        item {
            ScreenHeader(
                title = "Dashboard",
                subtitle = "${s.stores.size} toko terhubung · 30 hari terakhir",
                actions = {
                    HeaderIconButton(
                        Icons.Rounded.NotificationsActive,
                        contentDescription = "Push notification & riwayat alert real-time",
                        onClick = onOpenPushCenter,
                        badge = pushUnreadCount,
                        active = pushUnreadCount > 0,
                    )
                    HeaderIconButton(
                        Icons.Rounded.NotificationsNone,
                        contentDescription = "Notifikasi: $toProcess pesanan perlu diproses",
                        onClick = { onOpenOrders(OrderStatus.TO_PROCESS) },
                        badge = toProcess
                    )
                }
            )
        }
        item {
            DashboardViewTabs(
                activeTab = activeView,
                onSelectTab = { activeView = it },
            )
        }
        if (activeView == 1) {
            dashboardAiPerformanceContent(
                store = store,
                analyticsState = analyticsState,
                onAnalyzePerformance = onAnalyzePerformance,
                onOpenProduct = onOpenProduct,
            )
        } else {
        item {
            Button(
                onClick = { onPulled(store.pullOrders()) },
                shape = RoundedCornerShape(14.dp),
                modifier = Modifier.heightIn(min = 48.dp),
                contentPadding = PaddingValues(horizontal = 20.dp)
            ) {
                Icon(Icons.Rounded.Sync, contentDescription = null, modifier = Modifier.size(18.dp))
                Spacer(Modifier.width(8.dp))
                Text("Tarik pesanan")
            }
        }
        item {
            HeroCard(
                label = "Omzet hari ini",
                value = rupiah(todaySales.sumOf { it.subtotal }),
                hint = "${todaySales.size} pesanan dari ${s.stores.size} toko"
            )
        }
        item {
            SectionCard("Perlu tindakan") {
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    QueueTile("Perlu diproses", toProcess, warningColor(), Modifier.weight(1f)) { onOpenOrders(OrderStatus.TO_PROCESS) }
                    QueueTile("Siap kirim", count(OrderStatus.READY_TO_SHIP), MaterialTheme.colorScheme.primary, Modifier.weight(1f)) { onOpenOrders(OrderStatus.READY_TO_SHIP) }
                    QueueTile("Belum bayar", count(OrderStatus.UNPAID), MaterialTheme.colorScheme.onSurface, Modifier.weight(1f)) { onOpenOrders(OrderStatus.UNPAID) }
                }
            }
        }
        item {
            Row(horizontalArrangement = Arrangement.spacedBy(12.dp), modifier = Modifier.height(IntrinsicSize.Min)) {
                StatCard("Omzet 30 hari", rupiah(revenue30), Modifier.weight(1f).fillMaxHeight(), hint = "${number(last30.size)} pesanan", icon = Icons.AutoMirrored.Rounded.TrendingUp)
                StatCard("Rata-rata pesanan", rupiah(if (last30.isEmpty()) 0 else revenue30 / last30.size), Modifier.weight(1f).fillMaxHeight(), hint = "per pesanan", icon = Icons.Rounded.ShoppingBag)
            }
        }
        item {
            StatCard(
                "Laba kotor 30 hari",
                rupiah(profit30),
                Modifier.fillMaxWidth(),
                hint = "Omzet − HPP − biaya",
                valueColor = successColor(),
                icon = Icons.Rounded.Payments
            )
        }
        item {
            ChannelSalesPieCard(
                slices = channelSalesSlices,
                periodLabel = "30 hari terakhir",
            )
        }
        item {
            SectionCard("Omzet harian per channel (14 hari)") {
                RevenueBars(perDay)
                Row(horizontalArrangement = Arrangement.spacedBy(16.dp)) {
                    Channel.entries.forEach { ch -> ChannelBadge(ch) }
                }
            }
        }
        item {
            SectionCard("Stok menipis (≤ ${s.lowStockThreshold})") {
                if (lowStock.isEmpty()) Text("Semua stok aman.", style = MaterialTheme.typography.bodyMedium)
                lowStock.forEachIndexed { i, (p, st) ->
                    if (i > 0) HorizontalDivider(color = MaterialTheme.colorScheme.outlineVariant)
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .clip(RoundedCornerShape(10.dp))
                            .clickable(onClickLabel = "Lihat insights ${p.name}") { onOpenProduct(p.sku) }
                            .padding(vertical = 4.dp),
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Column(Modifier.weight(1f)) {
                            Text(p.name, style = MaterialTheme.typography.bodyMedium)
                            CodeText(p.sku)
                        }
                        val tone = if (st.available == 0) MaterialTheme.colorScheme.error else warningColor()
                        Text(
                            "${st.available} tersedia",
                            color = tone,
                            style = MaterialTheme.typography.labelMedium,
                            fontWeight = FontWeight.SemiBold,
                            modifier = Modifier
                                .background(tone.copy(alpha = 0.12f), CircleShape)
                                .padding(horizontal = 10.dp, vertical = 4.dp)
                        )
                    }
                }
            }
        }
        }
    }
}

@Composable
private fun HeroCard(label: String, value: String, hint: String) {
    val onHero = White
    Box(
        Modifier
            .fillMaxWidth()
            .clip(CardShape)
            .background(
                Brush.linearGradient(
                    listOf(Color(0xFF0A84FF), Primary, PrimaryPressed)
                )
            )
            .padding(20.dp)
    ) {
        Column {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Text(label, style = MaterialTheme.typography.labelLarge, color = onHero.copy(alpha = 0.92f), modifier = Modifier.weight(1f))
                Box(
                    Modifier
                        .size(36.dp)
                        .background(onHero.copy(alpha = 0.18f), RoundedCornerShape(11.dp)),
                    contentAlignment = Alignment.Center
                ) {
                    Icon(Icons.Rounded.AccountBalanceWallet, contentDescription = null, tint = onHero, modifier = Modifier.size(18.dp))
                }
            }
            Spacer(Modifier.height(8.dp))
            Text(value, style = MaterialTheme.typography.displaySmall, fontWeight = FontWeight.Bold, color = onHero)
            Spacer(Modifier.height(4.dp))
            Text(hint, style = MaterialTheme.typography.bodySmall, color = onHero.copy(alpha = 0.88f))
        }
    }
}

@Composable
private fun QueueTile(label: String, value: Int, color: Color, modifier: Modifier, onClick: () -> Unit) {
    Column(
        modifier
            .clip(RoundedCornerShape(14.dp))
            .background(MaterialTheme.colorScheme.surfaceVariant.copy(alpha = 0.72f))
            .clickable(onClickLabel = "Buka pesanan $label", onClick = onClick)
            .padding(12.dp)
    ) {
        Text(label, style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.onSurfaceVariant, maxLines = 1)
        Spacer(Modifier.height(4.dp))
        Row(verticalAlignment = Alignment.CenterVertically) {
            Text(value.toString(), style = MaterialTheme.typography.headlineSmall, fontWeight = FontWeight.Bold, color = color, modifier = Modifier.weight(1f))
            Icon(
                Icons.AutoMirrored.Rounded.ArrowForward,
                contentDescription = null,
                tint = MaterialTheme.colorScheme.onSurfaceVariant,
                modifier = Modifier.size(16.dp)
            )
        }
    }
}

@Composable
private fun RevenueBars(perDay: List<Map<Channel, Long>>) {
    val max = (perDay.maxOfOrNull { it.values.sum() } ?: 0L).coerceAtLeast(1L)
    val gridColor = MaterialTheme.colorScheme.outlineVariant
    val colors = Channel.entries.associateWith { channelColor(it) }
    Canvas(Modifier.fillMaxWidth().height(150.dp).padding(top = 4.dp)) {
        val n = perDay.size
        val slot = size.width / n
        val barW = slot * 0.5f
        for (g in 0..3) {
            val y = size.height * g / 3f
            drawLine(gridColor, Offset(0f, y), Offset(size.width, y), strokeWidth = 1f)
        }
        val radius = barW / 2.5f
        perDay.forEachIndexed { i, m ->
            val x = i * slot + (slot - barW) / 2
            val total = size.height * m.values.sum() / max
            if (total <= 0f) return@forEachIndexed
            // Stack segments bottom-up, then round only the top of the whole bar.
            clipPath(Path().apply {
                addRoundRect(
                    RoundRect(
                        left = x, top = size.height - total, right = x + barW, bottom = size.height,
                        topLeftCornerRadius = CornerRadius(radius), topRightCornerRadius = CornerRadius(radius)
                    )
                )
            }) {
                var top = size.height
                Channel.entries.forEach { ch ->
                    val h = size.height * (m[ch] ?: 0L) / max
                    if (h > 0f) {
                        top -= h
                        drawRect(colors.getValue(ch), topLeft = Offset(x, top), size = Size(barW, h))
                    }
                }
            }
        }
    }
}
