package com.example.ui.screens

import androidx.compose.animation.animateColorAsState
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.gestures.detectHorizontalDragGestures
import androidx.compose.foundation.gestures.detectTapGestures
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.IntrinsicSize
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyListScope
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.selection.selectable
import androidx.compose.foundation.selection.selectableGroup
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.rounded.TrendingDown
import androidx.compose.material.icons.automirrored.rounded.TrendingUp
import androidx.compose.material.icons.rounded.AutoAwesome
import androidx.compose.material.icons.rounded.ChevronRight
import androidx.compose.material.icons.rounded.Dashboard
import androidx.compose.material.icons.rounded.ErrorOutline
import androidx.compose.material.icons.rounded.Inventory2
import androidx.compose.material.icons.rounded.Payments
import androidx.compose.material.icons.rounded.Refresh
import androidx.compose.material.icons.rounded.ShoppingBag
import androidx.compose.material3.Button
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.FilterChip
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.PathEffect
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.StrokeJoin
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.drawText
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.rememberTextMeasurer
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.example.ai.MarginOpportunity
import com.example.ai.PerformanceAnalyticsUiState
import com.example.ai.SlowMovingSkuInsight
import com.example.data.Channel
import com.example.data.ErpStore
import com.example.data.Order
import com.example.data.OrderStatus
import com.example.ui.components.AppCard
import com.example.ui.components.ChannelBadge
import com.example.ui.components.CodeText
import com.example.ui.components.IconBubble
import com.example.ui.components.channelColor
import com.example.ui.components.dateTime
import com.example.ui.components.isDarkTheme
import com.example.ui.components.number
import com.example.ui.components.rupiah
import com.example.ui.components.successColor
import com.example.ui.components.warningColor
import java.text.SimpleDateFormat
import java.util.Calendar
import java.util.Date
import java.util.Locale
import kotlin.math.roundToInt

private val chartDateFormat = SimpleDateFormat("dd MMM", Locale.forLanguageTag("id-ID"))

private enum class GrowthChartMetric(val label: String) {
    REVENUE("Omzet"),
    PROFIT("Laba"),
    ORDERS("Pesanan"),
}

private data class DailyGrowthPoint(
    val dayStartMs: Long,
    val revenue: Long,
    val profit: Long,
    val orderCount: Int,
)

private fun Order.isValidSale(): Boolean =
    status != OrderStatus.CANCELLED && status != OrderStatus.UNPAID

private fun dayStartMs(ms: Long): Long = Calendar.getInstance().apply {
    timeInMillis = ms
    set(Calendar.HOUR_OF_DAY, 0)
    set(Calendar.MINUTE, 0)
    set(Calendar.SECOND, 0)
    set(Calendar.MILLISECOND, 0)
}.timeInMillis

@Composable
fun DashboardViewTabs(
    activeTab: Int,
    onSelectTab: (Int) -> Unit,
) {
    val scheme = MaterialTheme.colorScheme
    val dark = isDarkTheme()
    val trackColor = if (dark) scheme.surfaceVariant else Color(0xFFE5E5EA)
    val activeThumbColor = if (dark) Color(0xFF3A3A3C) else scheme.surface

    val overviewSelected = activeTab == 0
    val overviewBg by animateColorAsState(
        targetValue = if (overviewSelected) activeThumbColor else Color.Transparent,
        label = "dash_tab_0",
    )
    val aiSelected = activeTab == 1
    val aiBg by animateColorAsState(
        targetValue = if (aiSelected) activeThumbColor else Color.Transparent,
        label = "dash_tab_1",
    )

    Row(
        modifier = Modifier
            .fillMaxWidth()
            .clip(RoundedCornerShape(14.dp))
            .background(trackColor)
            .border(0.5.dp, scheme.outlineVariant.copy(alpha = 0.5f), RoundedCornerShape(14.dp))
            .padding(3.dp)
            .selectableGroup(),
        horizontalArrangement = Arrangement.spacedBy(3.dp),
    ) {
        Surface(
            color = overviewBg,
            shape = RoundedCornerShape(11.dp),
            shadowElevation = if (overviewSelected) 2.dp else 0.dp,
            modifier = Modifier.weight(1f),
        ) {
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .heightIn(min = 48.dp)
                    .clip(RoundedCornerShape(11.dp))
                    .selectable(selected = overviewSelected, role = Role.Tab, onClick = { onSelectTab(0) })
                    .padding(horizontal = 10.dp)
                    .testTag("dashboard_overview_tab"),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.Center,
            ) {
                Icon(
                    Icons.Rounded.Dashboard,
                    contentDescription = null,
                    tint = if (overviewSelected) scheme.primary else scheme.onSurfaceVariant,
                    modifier = Modifier.size(16.dp),
                )
                Spacer(Modifier.width(6.dp))
                Text(
                    "Ringkasan",
                    style = MaterialTheme.typography.labelLarge,
                    fontWeight = if (overviewSelected) FontWeight.SemiBold else FontWeight.Medium,
                    color = if (overviewSelected) scheme.onSurface else scheme.onSurfaceVariant,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis,
                )
            }
        }

        Surface(
            color = aiBg,
            shape = RoundedCornerShape(11.dp),
            shadowElevation = if (aiSelected) 2.dp else 0.dp,
            modifier = Modifier.weight(1f),
        ) {
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .heightIn(min = 48.dp)
                    .clip(RoundedCornerShape(11.dp))
                    .selectable(selected = aiSelected, role = Role.Tab, onClick = { onSelectTab(1) })
                    .padding(horizontal = 10.dp)
                    .testTag("dashboard_ai_performance_tab"),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.Center,
            ) {
                Icon(
                    Icons.Rounded.AutoAwesome,
                    contentDescription = null,
                    tint = scheme.primary,
                    modifier = Modifier.size(16.dp),
                )
                Spacer(Modifier.width(6.dp))
                Text(
                    "AI Performance",
                    style = MaterialTheme.typography.labelLarge,
                    fontWeight = if (aiSelected) FontWeight.SemiBold else FontWeight.Medium,
                    color = if (aiSelected) scheme.onSurface else scheme.onSurfaceVariant,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis,
                )
            }
        }
    }
}

fun LazyListScope.dashboardAiPerformanceContent(
    store: ErpStore,
    analyticsState: PerformanceAnalyticsUiState,
    onAnalyzePerformance: () -> Unit,
    onOpenProduct: (String) -> Unit,
) {
    val s = store.state
    val dayMs = 24L * 3600 * 1000
    val today = dayStartMs(System.currentTimeMillis())
    val costBySku = s.products.associate { it.sku to it.cost }

    val dailyPoints = (29 downTo 0).map { offset ->
        val start = today - offset * dayMs
        val end = start + dayMs
        val dayOrders = s.orders.filter { it.isValidSale() && it.createdAt in start until end }
        val rev = dayOrders.sumOf { it.subtotal }
        val cogs = dayOrders.sumOf { o -> o.items.sumOf { i -> (i.sku?.let { costBySku[it] } ?: 0L) * i.qty } }
        val fees = dayOrders.sumOf { (it.subtotal * 0.08).toLong() }
        DailyGrowthPoint(
            dayStartMs = start,
            revenue = rev,
            profit = rev - cogs - fees,
            orderCount = dayOrders.size,
        )
    }

    val prev15 = dailyPoints.take(15)
    val recent15 = dailyPoints.drop(15)

    val revenue30 = dailyPoints.sumOf { it.revenue }
    val profit30 = dailyPoints.sumOf { it.profit }
    val orders30 = dailyPoints.sumOf { it.orderCount }
    val marginPct = if (revenue30 > 0) ((profit30 * 100.0) / revenue30).roundToInt() else 0

    val revDeltaPct = growthDeltaPct(prev15.sumOf { it.revenue }, recent15.sumOf { it.revenue })
    val profitDeltaPct = growthDeltaPct(prev15.sumOf { it.profit }, recent15.sumOf { it.profit })
    val ordersDeltaPct = growthDeltaPct(prev15.sumOf { it.orderCount.toLong() }, recent15.sumOf { it.orderCount.toLong() })

    val recent30Orders = s.orders.filter { it.isValidSale() && it.createdAt >= today - 29 * dayMs }
    val channelTotals = Channel.entries.map { ch ->
        val chOrders = recent30Orders.filter { store.storeOf(it)?.channel == ch }
        Triple(ch, chOrders.sumOf { it.subtotal }, chOrders.size)
    }.sortedByDescending { it.second }

    // 1. Key Growth Metrics (30 Days + 15d vs prior 15d trend)
    item {
        Row(
            horizontalArrangement = Arrangement.spacedBy(10.dp),
            modifier = Modifier
                .fillMaxWidth()
                .height(IntrinsicSize.Min)
                .testTag("ai_perf_growth_metrics"),
        ) {
            GrowthKpiCard(
                label = "Omzet 30h",
                value = rupiah(revenue30),
                deltaPct = revDeltaPct,
                hint = "15h akhir vs awal",
                icon = Icons.AutoMirrored.Rounded.TrendingUp,
                modifier = Modifier.weight(1f).fillMaxHeight(),
            )
            GrowthKpiCard(
                label = "Laba Kotor",
                value = rupiah(profit30),
                deltaPct = profitDeltaPct,
                hint = "Margin $marginPct%",
                icon = Icons.Rounded.Payments,
                modifier = Modifier.weight(1f).fillMaxHeight(),
            )
        }
    }

    item {
        val avgOrderValue = if (orders30 > 0) revenue30 / orders30 else 0L
        Row(
            horizontalArrangement = Arrangement.spacedBy(10.dp),
            modifier = Modifier.fillMaxWidth().height(IntrinsicSize.Min),
        ) {
            GrowthKpiCard(
                label = "Volume Order (30h)",
                value = "${number(orders30)} order",
                deltaPct = ordersDeltaPct,
                hint = String.format(Locale.forLanguageTag("id-ID"), "%.1f/hari", orders30 / 30f),
                icon = Icons.Rounded.ShoppingBag,
                modifier = Modifier.weight(1f).fillMaxHeight(),
            )
            GrowthKpiCard(
                label = "Rata-rata Order",
                value = rupiah(avgOrderValue),
                deltaPct = null,
                hint = "Nilai keranjang",
                icon = Icons.Rounded.AutoAwesome,
                modifier = Modifier.weight(1f).fillMaxHeight(),
            )
        }
    }

    // 2. Interactive 30-Day Performance Trend Chart (Area + 7-day Moving Average Overlay)
    item {
        PerformanceTrend30DayCard(dailyPoints = dailyPoints)
    }

    // 3. 30-Day Channel Contribution Breakdown
    item {
        val maxChRev = (channelTotals.maxOfOrNull { it.second } ?: 0L).coerceAtLeast(1L)
        AppCard(Modifier.fillMaxWidth(), spacing = 10.dp) {
            Text(
                "Kontribusi Pertumbuhan Channel (30 Hari)",
                style = MaterialTheme.typography.titleSmall,
                fontWeight = FontWeight.SemiBold,
            )
            channelTotals.forEach { (ch, rev, cnt) ->
                val sharePct = if (revenue30 > 0) ((rev * 100.0) / revenue30).roundToInt() else 0
                Column(verticalArrangement = Arrangement.spacedBy(5.dp)) {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        ChannelBadge(ch, modifier = Modifier.weight(1f))
                        Text(
                            "${rupiah(rev)} · $sharePct% ($cnt)",
                            style = MaterialTheme.typography.labelMedium,
                            fontWeight = FontWeight.SemiBold,
                        )
                    }
                    Box(
                        Modifier
                            .fillMaxWidth()
                            .height(7.dp)
                            .clip(CircleShape)
                            .background(MaterialTheme.colorScheme.surfaceVariant)
                    ) {
                        Box(
                            Modifier
                                .fillMaxWidth((rev.toFloat() / maxChRev).coerceIn(0f, 1f))
                                .fillMaxHeight()
                                .clip(CircleShape)
                                .background(channelColor(ch))
                        )
                    }
                }
            }
        }
    }

    // 4. Gemini AI Insights Header + Trigger
    item {
        val scheme = MaterialTheme.colorScheme
        AppCard(
            modifier = Modifier
                .fillMaxWidth()
                .testTag("dashboard_ai_insights_card"),
            containerColor = scheme.primaryContainer.copy(alpha = 0.65f),
            borderColor = scheme.primary.copy(alpha = 0.3f),
            spacing = 12.dp,
        ) {
            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                IconBubble(Icons.Rounded.AutoAwesome)
                Column(Modifier.weight(1f)) {
                    Text(
                        "Wawasan Pertumbuhan Gemini AI",
                        style = MaterialTheme.typography.titleMedium,
                        fontWeight = FontWeight.SemiBold,
                        color = scheme.onPrimaryContainer,
                    )
                    Text(
                        "Analisis tren 30 hari, peluang margin & deteksi slow-moving SKU",
                        style = MaterialTheme.typography.labelSmall,
                        color = scheme.onPrimaryContainer.copy(alpha = 0.85f),
                    )
                }
            }
            Button(
                onClick = onAnalyzePerformance,
                enabled = analyticsState !is PerformanceAnalyticsUiState.Loading,
                contentPadding = PaddingValues(horizontal = 18.dp, vertical = 12.dp),
                modifier = Modifier
                    .fillMaxWidth()
                    .heightIn(min = 48.dp)
                    .testTag("dashboard_refresh_ai_analytics_button"),
            ) {
                if (analyticsState is PerformanceAnalyticsUiState.Loading) {
                    CircularProgressIndicator(
                        modifier = Modifier.size(18.dp),
                        strokeWidth = 2.dp,
                        color = scheme.onPrimary,
                    )
                    Spacer(Modifier.width(10.dp))
                    Text("Gemini sedang menganalisis tren 30 hari...")
                } else {
                    Icon(
                        if (analyticsState is PerformanceAnalyticsUiState.Success) Icons.Rounded.Refresh else Icons.Rounded.AutoAwesome,
                        contentDescription = null,
                        modifier = Modifier.size(18.dp),
                    )
                    Spacer(Modifier.width(8.dp))
                    Text(
                        if (analyticsState is PerformanceAnalyticsUiState.Success) "Perbarui Wawasan AI"
                        else "Analisis Pertumbuhan dengan Gemini"
                    )
                }
            }
        }
    }

    when (analyticsState) {
        PerformanceAnalyticsUiState.Idle -> {
            item {
                AppCard(Modifier.fillMaxWidth(), contentPadding = PaddingValues(18.dp)) {
                    Text(
                        "Ketuk tombol di atas agar Gemini menganalisis tren 30 hari dan merangkum peluang profit terbaik.",
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                    )
                }
            }
        }

        PerformanceAnalyticsUiState.Loading -> {
            item {
                AppCard(Modifier.fillMaxWidth(), contentPadding = PaddingValues(20.dp), spacing = 6.dp) {
                    Text("Menyusun ringkasan eksekutif & strategi margin...", style = MaterialTheme.typography.titleSmall)
                    Text(
                        "Memproses data pesanan 30 hari & posisi inventaris melalui Firebase AI Logic.",
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                    )
                }
            }
        }

        is PerformanceAnalyticsUiState.Error -> {
            item {
                val scheme = MaterialTheme.colorScheme
                Surface(
                    shape = RoundedCornerShape(18.dp),
                    color = scheme.errorContainer,
                    border = BorderStroke(1.dp, scheme.error.copy(alpha = 0.4f)),
                    modifier = Modifier.fillMaxWidth(),
                ) {
                    Row(
                        Modifier.padding(14.dp),
                        horizontalArrangement = Arrangement.spacedBy(10.dp),
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        Icon(Icons.Rounded.ErrorOutline, contentDescription = null, tint = scheme.error)
                        Text(analyticsState.message, style = MaterialTheme.typography.bodySmall, color = scheme.onErrorContainer)
                    }
                }
            }
        }

        is PerformanceAnalyticsUiState.Success -> {
            val data = analyticsState.data
            item {
                AppCard(Modifier.fillMaxWidth(), spacing = 10.dp) {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Text(
                            "Ringkasan Eksekutif Gemini",
                            style = MaterialTheme.typography.titleSmall,
                            fontWeight = FontWeight.SemiBold,
                            modifier = Modifier.weight(1f),
                        )
                        Text(
                            dateTime(data.generatedAt),
                            style = MaterialTheme.typography.labelSmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                        )
                    }
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        GrowthPill(data.overallMarginLabel, MaterialTheme.colorScheme.primary)
                        GrowthPill(data.potentialGainLabel, successColor())
                    }
                    Text(data.executiveSummary, style = MaterialTheme.typography.bodySmall)
                }
            }

            if (data.marginOpportunities.isNotEmpty()) {
                item {
                    Text(
                        "Prioritas Aksi Pertumbuhan & Margin",
                        style = MaterialTheme.typography.titleSmall,
                        fontWeight = FontWeight.SemiBold,
                        modifier = Modifier.padding(top = 2.dp),
                    )
                }
                items(data.marginOpportunities) { opp ->
                    DashboardOpportunityCard(opp)
                }
            }

            if (data.slowMovingItems.isNotEmpty()) {
                item {
                    Text(
                        "SKU Perlu Dorongan Penjualan",
                        style = MaterialTheme.typography.titleSmall,
                        fontWeight = FontWeight.SemiBold,
                        modifier = Modifier.padding(top = 2.dp),
                    )
                }
                items(data.slowMovingItems, key = { "dash_${it.sku}" }) { skuInsight ->
                    DashboardSlowSkuCard(skuInsight, onOpenProduct)
                }
            }
        }
    }
}

private fun growthDeltaPct(previous: Long, current: Long): Int? {
    if (previous <= 0L && current <= 0L) return 0
    if (previous <= 0L) return 100
    return (((current - previous) * 100.0) / previous).roundToInt()
}

@Composable
private fun GrowthKpiCard(
    label: String,
    value: String,
    deltaPct: Int?,
    hint: String,
    icon: androidx.compose.ui.graphics.vector.ImageVector,
    modifier: Modifier = Modifier,
) {
    val scheme = MaterialTheme.colorScheme
    AppCard(modifier = modifier, spacing = 8.dp) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            Text(
                label,
                style = MaterialTheme.typography.labelMedium,
                color = scheme.onSurfaceVariant,
                modifier = Modifier.weight(1f),
                maxLines = 1,
                overflow = TextOverflow.Ellipsis,
            )
            Icon(icon, contentDescription = null, tint = scheme.primary, modifier = Modifier.size(16.dp))
        }
        Text(
            value,
            style = MaterialTheme.typography.titleMedium,
            fontWeight = FontWeight.Bold,
            maxLines = 1,
            overflow = TextOverflow.Ellipsis,
        )
        Row(
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(6.dp),
        ) {
            if (deltaPct != null) {
                val up = deltaPct >= 0
                val deltaColor = if (up) successColor() else scheme.error
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(2.dp),
                    modifier = Modifier
                        .background(deltaColor.copy(alpha = 0.12f), CircleShape)
                        .padding(horizontal = 7.dp, vertical = 2.dp),
                ) {
                    Icon(
                        if (up) Icons.AutoMirrored.Rounded.TrendingUp else Icons.AutoMirrored.Rounded.TrendingDown,
                        contentDescription = null,
                        tint = deltaColor,
                        modifier = Modifier.size(12.dp),
                    )
                    Text(
                        "${if (up) "+" else ""}$deltaPct%",
                        style = MaterialTheme.typography.labelSmall,
                        color = deltaColor,
                        fontWeight = FontWeight.Bold,
                    )
                }
            }
            Text(
                hint,
                style = MaterialTheme.typography.labelSmall,
                color = scheme.onSurfaceVariant,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis,
            )
        }
    }
}

@Composable
private fun PerformanceTrend30DayCard(dailyPoints: List<DailyGrowthPoint>) {
    val scheme = MaterialTheme.colorScheme
    var selectedMetric by rememberSaveable { mutableStateOf(GrowthChartMetric.REVENUE) }
    var selectedIdx by remember(dailyPoints.size) { mutableIntStateOf((dailyPoints.size - 1).coerceAtLeast(0)) }

    val values = remember(dailyPoints, selectedMetric) {
        dailyPoints.map { pt ->
            when (selectedMetric) {
                GrowthChartMetric.REVENUE -> pt.revenue.toFloat()
                GrowthChartMetric.PROFIT -> pt.profit.toFloat().coerceAtLeast(0f)
                GrowthChartMetric.ORDERS -> pt.orderCount.toFloat()
            }
        }
    }

    // 7-day rolling moving average
    val movingAvg = remember(values) {
        values.indices.map { i ->
            val from = (i - 6).coerceAtLeast(0)
            val slice = values.subList(from, i + 1)
            slice.sum() / slice.size.toFloat()
        }
    }

    val selectedPoint = dailyPoints.getOrNull(selectedIdx)
    val selectedAvg = movingAvg.getOrNull(selectedIdx) ?: 0f

    AppCard(
        modifier = Modifier
            .fillMaxWidth()
            .testTag("dashboard_30day_trend_chart"),
        spacing = 10.dp,
    ) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            Column(Modifier.weight(1f)) {
                Text(
                    "Tren Performa 30 Hari",
                    style = MaterialTheme.typography.titleSmall,
                    fontWeight = FontWeight.SemiBold,
                )
                Text(
                    "Garis utama vs rata-rata bergerak 7 hari",
                    style = MaterialTheme.typography.labelSmall,
                    color = scheme.onSurfaceVariant,
                )
            }
        }

        Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
            GrowthChartMetric.entries.forEach { metric ->
                FilterChip(
                    selected = selectedMetric == metric,
                    onClick = { selectedMetric = metric },
                    label = { Text(metric.label) },
                    modifier = Modifier.heightIn(min = 44.dp),
                )
            }
        }

        if (selectedPoint != null) {
            val isToday = selectedIdx == dailyPoints.lastIndex
            val dateStr = chartDateFormat.format(Date(selectedPoint.dayStartMs)) + if (isToday) " (Hari ini)" else ""
            val formattedVal = when (selectedMetric) {
                GrowthChartMetric.REVENUE -> rupiah(selectedPoint.revenue)
                GrowthChartMetric.PROFIT -> rupiah(selectedPoint.profit)
                GrowthChartMetric.ORDERS -> "${selectedPoint.orderCount} pesanan"
            }
            val formattedAvg = when (selectedMetric) {
                GrowthChartMetric.REVENUE, GrowthChartMetric.PROFIT -> rupiah(selectedAvg.toLong())
                GrowthChartMetric.ORDERS -> String.format(Locale.forLanguageTag("id-ID"), "%.1f/hari", selectedAvg)
            }
            Row(
                Modifier
                    .fillMaxWidth()
                    .background(scheme.surfaceVariant.copy(alpha = 0.65f), RoundedCornerShape(14.dp))
                    .padding(horizontal = 12.dp, vertical = 10.dp),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Column(Modifier.weight(1f)) {
                    Text(dateStr, style = MaterialTheme.typography.labelSmall, color = scheme.onSurfaceVariant)
                    Text(formattedVal, style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.Bold)
                }
                Column(horizontalAlignment = Alignment.End) {
                    Text("MA 7 Hari", style = MaterialTheme.typography.labelSmall, color = scheme.onSurfaceVariant)
                    Text(
                        formattedAvg,
                        style = MaterialTheme.typography.labelMedium,
                        fontWeight = FontWeight.SemiBold,
                        color = warningColor(),
                    )
                }
            }
        }

        TrendCanvasChart(
            dates = dailyPoints.map { it.dayStartMs },
            values = values,
            movingAvg = movingAvg,
            selectedIndex = selectedIdx,
            onSelectIndex = { selectedIdx = it },
            metric = selectedMetric,
        )

        Row(horizontalArrangement = Arrangement.spacedBy(16.dp)) {
            LegendDot(color = scheme.primary, label = "${selectedMetric.label} harian")
            LegendDot(color = warningColor(), label = "Tren rata-rata 7h")
        }
    }
}

@Composable
private fun TrendCanvasChart(
    dates: List<Long>,
    values: List<Float>,
    movingAvg: List<Float>,
    selectedIndex: Int,
    onSelectIndex: (Int) -> Unit,
    metric: GrowthChartMetric,
) {
    if (values.isEmpty()) return
    val scheme = MaterialTheme.colorScheme
    val lineColor = scheme.primary
    val avgColor = warningColor()
    val gridColor = scheme.outlineVariant
    val labelColor = scheme.onSurfaceVariant
    val surfaceColor = scheme.surface
    val textMeasurer = rememberTextMeasurer()

    val rawMax = maxOf(values.maxOrNull() ?: 1f, movingAvg.maxOrNull() ?: 1f, 1f)
    val niceMax = rawMax * 1.15f

    Canvas(
        modifier = Modifier
            .fillMaxWidth()
            .height(186.dp)
            .semantics { contentDescription = "Grafik tren performa 30 hari terakhir untuk ${metric.label}" }
            .pointerInput(values.size) {
                val leftPadPx = 42.dp.toPx()
                val rightPadPx = 10.dp.toPx()
                fun pick(x: Float) {
                    val plotW = (size.width - leftPadPx - rightPadPx).coerceAtLeast(1f)
                    val frac = ((x - leftPadPx) / plotW).coerceIn(0f, 1f)
                    onSelectIndex((frac * (values.size - 1)).roundToInt().coerceIn(0, values.lastIndex))
                }
                detectTapGestures { offset -> pick(offset.x) }
            }
            .pointerInput(values.size) {
                val leftPadPx = 42.dp.toPx()
                val rightPadPx = 10.dp.toPx()
                fun pick(x: Float) {
                    val plotW = (size.width - leftPadPx - rightPadPx).coerceAtLeast(1f)
                    val frac = ((x - leftPadPx) / plotW).coerceIn(0f, 1f)
                    onSelectIndex((frac * (values.size - 1)).roundToInt().coerceIn(0, values.lastIndex))
                }
                detectHorizontalDragGestures { change, _ ->
                    change.consume()
                    pick(change.position.x)
                }
            }
    ) {
        val leftPad = 42.dp.toPx()
        val rightPad = 10.dp.toPx()
        val topPad = 12.dp.toPx()
        val bottomPad = 24.dp.toPx()
        val plotW = (size.width - leftPad - rightPad).coerceAtLeast(1f)
        val plotH = (size.height - topPad - bottomPad).coerceAtLeast(1f)

        fun xFor(i: Int): Float =
            if (values.size <= 1) leftPad + plotW / 2f
            else leftPad + plotW * i.toFloat() / (values.size - 1).toFloat()

        fun yFor(v: Float): Float =
            topPad + plotH * (1f - (v / niceMax).coerceIn(0f, 1f))

        val axisStyle = TextStyle(color = labelColor, fontSize = 10.sp)

        val ticks = listOf(0f, niceMax / 2f, niceMax)
        for (t in ticks) {
            val y = yFor(t)
            drawLine(gridColor, Offset(leftPad, y), Offset(leftPad + plotW, y), strokeWidth = 1.dp.toPx())
            val label = formatAxisValue(t, metric)
            drawText(textMeasurer.measure(label, axisStyle), topLeft = Offset(2.dp.toPx(), y - 7.dp.toPx()))
        }

        val coords = values.mapIndexed { i, v -> Offset(xFor(i), yFor(v)) }
        val linePath = Path().apply {
            moveTo(coords.first().x, coords.first().y)
            for (i in 1 until coords.size) {
                val prev = coords[i - 1]
                val curr = coords[i]
                val midX = (prev.x + curr.x) / 2f
                cubicTo(midX, prev.y, midX, curr.y, curr.x, curr.y)
            }
        }
        val fillPath = Path().apply {
            addPath(linePath)
            lineTo(coords.last().x, topPad + plotH)
            lineTo(coords.first().x, topPad + plotH)
            close()
        }

        drawPath(
            path = fillPath,
            brush = Brush.verticalGradient(
                colors = listOf(lineColor.copy(alpha = 0.24f), Color.Transparent),
                startY = topPad,
                endY = topPad + plotH,
            )
        )
        drawPath(
            path = linePath,
            color = lineColor,
            style = Stroke(width = 2.5.dp.toPx(), cap = StrokeCap.Round, join = StrokeJoin.Round),
        )

        // 7-day moving average dashed curve
        val avgCoords = movingAvg.mapIndexed { i, v -> Offset(xFor(i), yFor(v)) }
        val avgPath = Path().apply {
            moveTo(avgCoords.first().x, avgCoords.first().y)
            for (i in 1 until avgCoords.size) {
                val prev = avgCoords[i - 1]
                val curr = avgCoords[i]
                val midX = (prev.x + curr.x) / 2f
                cubicTo(midX, prev.y, midX, curr.y, curr.x, curr.y)
            }
        }
        drawPath(
            path = avgPath,
            color = avgColor,
            style = Stroke(
                width = 2.dp.toPx(),
                cap = StrokeCap.Round,
                pathEffect = PathEffect.dashPathEffect(floatArrayOf(10f, 8f)),
            ),
        )

        // Selected crosshair & node
        val safeIdx = selectedIndex.coerceIn(0, coords.lastIndex)
        val sel = coords[safeIdx]
        drawLine(
            color = lineColor.copy(alpha = 0.45f),
            start = Offset(sel.x, topPad),
            end = Offset(sel.x, topPad + plotH),
            strokeWidth = 1.2.dp.toPx(),
            pathEffect = PathEffect.dashPathEffect(floatArrayOf(6f, 6f)),
        )
        drawCircle(color = surfaceColor, radius = 6.dp.toPx(), center = sel)
        drawCircle(color = lineColor, radius = 4.dp.toPx(), center = sel)

        val xIndices = listOf(0, values.size / 2, values.lastIndex).distinct()
        for (idx in xIndices) {
            val txt = if (idx == values.lastIndex) "Hari ini" else chartDateFormat.format(Date(dates[idx]))
            val measured = textMeasurer.measure(txt, axisStyle)
            val rawX = xFor(idx) - measured.size.width / 2f
            val clampedX = rawX.coerceIn(leftPad, (leftPad + plotW - measured.size.width).coerceAtLeast(leftPad))
            drawText(measured, topLeft = Offset(clampedX, topPad + plotH + 6.dp.toPx()))
        }
    }
}

private fun formatAxisValue(v: Float, metric: GrowthChartMetric): String = when (metric) {
    GrowthChartMetric.ORDERS -> v.roundToInt().toString()
    GrowthChartMetric.REVENUE, GrowthChartMetric.PROFIT -> when {
        v >= 1_000_000f -> String.format(Locale.US, "%.1fjt", v / 1_000_000f)
        v >= 1_000f -> "${(v / 1_000f).roundToInt()}rb"
        else -> v.roundToInt().toString()
    }
}

@Composable
private fun LegendDot(color: Color, label: String) {
    Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp)) {
        Box(Modifier.size(8.dp).background(color, CircleShape))
        Text(label, style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
    }
}

@Composable
private fun GrowthPill(text: String, color: Color) {
    Box(
        Modifier
            .background(color.copy(alpha = 0.12f), CircleShape)
            .padding(horizontal = 9.dp, vertical = 4.dp)
    ) {
        Text(text, style = MaterialTheme.typography.labelSmall, color = color, fontWeight = FontWeight.SemiBold)
    }
}

@Composable
private fun DashboardOpportunityCard(opp: MarginOpportunity) {
    val scheme = MaterialTheme.colorScheme
    AppCard(Modifier.fillMaxWidth(), spacing = 8.dp) {
        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            Column(Modifier.weight(1f)) {
                Text(opp.title, style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.SemiBold)
                Text(opp.focusTarget, style = MaterialTheme.typography.labelSmall, color = scheme.primary)
            }
            GrowthPill(opp.currentMetric, scheme.primary)
        }
        Text(opp.actionPlan, style = MaterialTheme.typography.bodySmall)
        Surface(
            shape = RoundedCornerShape(10.dp),
            color = successColor().copy(alpha = 0.12f),
            modifier = Modifier.fillMaxWidth(),
        ) {
            Text(
                "Estimasi dampak: ${opp.expectedImpact}",
                style = MaterialTheme.typography.labelSmall,
                fontWeight = FontWeight.SemiBold,
                color = successColor(),
                modifier = Modifier.padding(horizontal = 10.dp, vertical = 6.dp),
            )
        }
    }
}

@Composable
private fun DashboardSlowSkuCard(
    item: SlowMovingSkuInsight,
    onOpenProduct: (String) -> Unit,
) {
    val scheme = MaterialTheme.colorScheme
    AppCard(
        modifier = Modifier
            .fillMaxWidth()
            .clip(RoundedCornerShape(20.dp))
            .clickable(onClickLabel = "Buka detail ${item.productName}") { onOpenProduct(item.sku) }
            .testTag("dashboard_slow_sku_${item.sku}"),
        spacing = 8.dp,
    ) {
        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(10.dp)) {
            IconBubble(Icons.Rounded.Inventory2, tint = warningColor())
            Column(Modifier.weight(1f)) {
                Text(item.productName, style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.SemiBold)
                CodeText(item.sku)
            }
            Icon(Icons.Rounded.ChevronRight, contentDescription = null, tint = scheme.onSurfaceVariant)
        }
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            GrowthPill("${item.availableUnits} tersedia", warningColor())
            GrowthPill("${item.soldLast30Days} terjual / 30h", scheme.onSurfaceVariant)
            GrowthPill("Modal ${rupiah(item.tiedCapitalIdr)}", scheme.primary)
        }
        Text(item.recommendation, style = MaterialTheme.typography.bodySmall)
    }
}
