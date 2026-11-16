package com.example.ui.screens

import androidx.compose.animation.animateColorAsState
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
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
import androidx.compose.material.icons.automirrored.rounded.TrendingUp
import androidx.compose.material.icons.rounded.AutoAwesome
import androidx.compose.material.icons.rounded.ChevronRight
import androidx.compose.material.icons.rounded.ErrorOutline
import androidx.compose.material.icons.rounded.Inventory2
import androidx.compose.material.icons.rounded.Payments
import androidx.compose.material.icons.rounded.Refresh
import androidx.compose.material3.Button
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import com.example.ai.MarginOpportunity
import com.example.ai.PerformanceAnalyticsUiState
import com.example.ai.SlowMovingSkuInsight
import com.example.data.ErpStore
import com.example.data.OrderStatus
import com.example.ui.components.AppCard
import com.example.ui.components.CodeText
import com.example.ui.components.IconBubble
import com.example.ui.components.StatCard
import com.example.ui.components.dateTime
import com.example.ui.components.isDarkTheme
import com.example.ui.components.rupiah
import com.example.ui.components.successColor
import com.example.ui.components.warningColor

@Composable
fun ReportsSubTabRow(
    activeSubTab: Int,
    onSelectTab: (Int) -> Unit,
) {
    val scheme = MaterialTheme.colorScheme
    val dark = isDarkTheme()
    val trackColor = if (dark) scheme.surfaceVariant else Color(0xFFE5E5EA)
    val activeThumbColor = if (dark) Color(0xFF3A3A3C) else scheme.surface

    val overviewSelected = activeSubTab == 0
    val overviewBg by animateColorAsState(
        targetValue = if (overviewSelected) activeThumbColor else Color.Transparent,
        label = "reports_tab_0",
    )
    val aiSelected = activeSubTab == 1
    val aiBg by animateColorAsState(
        targetValue = if (aiSelected) activeThumbColor else Color.Transparent,
        label = "reports_tab_1",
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
                    .testTag("reports_overview_tab"),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.Center,
            ) {
                Text(
                    "Laporan & Akun",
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
                    .testTag("reports_ai_analytics_tab"),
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
                    "AI Analytics",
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

fun LazyListScope.performanceAnalyticsContent(
    store: ErpStore,
    state: PerformanceAnalyticsUiState,
    onAnalyze: () -> Unit,
    onOpenProduct: (String) -> Unit,
) {
    val s = store.state
    val since = System.currentTimeMillis() - 30L * 24 * 3600 * 1000
    val sales30 = s.orders.filter {
        it.createdAt >= since && it.status != OrderStatus.CANCELLED && it.status != OrderStatus.UNPAID
    }
    val productCostBySku = s.products.associate { it.sku to it.cost }
    val revenue30 = sales30.sumOf { it.subtotal }
    val cogs30 = sales30.sumOf { o -> o.items.sumOf { (it.sku?.let { sku -> productCostBySku[sku] } ?: 0L) * it.qty } }
    val fees30 = sales30.sumOf { (it.subtotal * 0.08).toLong() }
    val profit30 = revenue30 - cogs30 - fees30
    val marginPct = if (revenue30 > 0) ((profit30 * 100.0) / revenue30).toInt() else 0

    item {
        AppCard(
            modifier = Modifier.fillMaxWidth(),
            containerColor = MaterialTheme.colorScheme.primaryContainer.copy(alpha = 0.6f),
            borderColor = MaterialTheme.colorScheme.primary.copy(alpha = 0.3f),
            spacing = 12.dp,
        ) {
            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                IconBubble(Icons.Rounded.AutoAwesome)
                Column(Modifier.weight(1f)) {
                    Text(
                        "AI Performance Analytics",
                        style = MaterialTheme.typography.titleMedium,
                        fontWeight = FontWeight.SemiBold,
                        color = MaterialTheme.colorScheme.onPrimaryContainer,
                    )
                    Text(
                        "Evaluasi margin profit 30 hari & deteksi stok lambat bergerak via Gemini",
                        style = MaterialTheme.typography.labelSmall,
                        color = MaterialTheme.colorScheme.onPrimaryContainer.copy(alpha = 0.85f),
                    )
                }
            }
            Button(
                onClick = onAnalyze,
                enabled = state !is PerformanceAnalyticsUiState.Loading,
                contentPadding = PaddingValues(horizontal = 18.dp, vertical = 12.dp),
                modifier = Modifier
                    .fillMaxWidth()
                    .heightIn(min = 48.dp)
                    .testTag("generate_performance_analytics_button"),
            ) {
                if (state is PerformanceAnalyticsUiState.Loading) {
                    CircularProgressIndicator(
                        modifier = Modifier.size(18.dp),
                        strokeWidth = 2.dp,
                        color = MaterialTheme.colorScheme.onPrimary,
                    )
                    Spacer(Modifier.width(10.dp))
                    Text("Gemini sedang menganalisis penjualan & stok...")
                } else {
                    Icon(
                        if (state is PerformanceAnalyticsUiState.Success) Icons.Rounded.Refresh else Icons.Rounded.AutoAwesome,
                        contentDescription = null,
                        modifier = Modifier.size(18.dp),
                    )
                    Spacer(Modifier.width(8.dp))
                    Text(
                        if (state is PerformanceAnalyticsUiState.Success) "Perbarui Analisis AI"
                        else "Analisis Margin & Stok Lambat"
                    )
                }
            }
        }
    }

    item {
        Row(horizontalArrangement = Arrangement.spacedBy(12.dp), modifier = Modifier.height(IntrinsicSize.Min)) {
            StatCard(
                "Omzet 30 hari",
                rupiah(revenue30),
                Modifier.weight(1f).fillMaxHeight(),
                hint = "${sales30.size} pesanan valid",
                icon = Icons.AutoMirrored.Rounded.TrendingUp,
            )
            StatCard(
                "Laba kotor ($marginPct%)",
                rupiah(profit30),
                Modifier.weight(1f).fillMaxHeight(),
                hint = "Setelah HPP & biaya ~8%",
                valueColor = successColor(),
                icon = Icons.Rounded.Payments,
            )
        }
    }

    when (state) {
        PerformanceAnalyticsUiState.Idle -> {
            item {
                AppCard(Modifier.fillMaxWidth(), contentPadding = PaddingValues(20.dp)) {
                    Text(
                        "Ketuk tombol di atas untuk meminta Gemini mengidentifikasi peluang peningkatan margin dan SKU berisiko dead-stock.",
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                    )
                }
            }
        }

        PerformanceAnalyticsUiState.Loading -> {
            item {
                AppCard(Modifier.fillMaxWidth(), contentPadding = PaddingValues(24.dp), spacing = 8.dp) {
                    Text("Menghitung rasio perputaran SKU & margin...", style = MaterialTheme.typography.titleSmall)
                    Text(
                        "Menyusun rekomendasi strategis lewat Firebase AI Logic (Gemini).",
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                    )
                }
            }
        }

        is PerformanceAnalyticsUiState.Error -> {
            item {
                Surface(
                    shape = RoundedCornerShape(18.dp),
                    color = MaterialTheme.colorScheme.errorContainer,
                    border = BorderStroke(1.dp, MaterialTheme.colorScheme.error.copy(alpha = 0.4f)),
                    modifier = Modifier.fillMaxWidth(),
                ) {
                    Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            Icon(Icons.Rounded.ErrorOutline, contentDescription = null, tint = MaterialTheme.colorScheme.error)
                            Text(
                                "Gagal memuat AI Performance Analytics",
                                style = MaterialTheme.typography.titleSmall,
                                fontWeight = FontWeight.SemiBold,
                                color = MaterialTheme.colorScheme.onErrorContainer,
                            )
                        }
                        Text(
                            state.message,
                            style = MaterialTheme.typography.bodySmall,
                            color = MaterialTheme.colorScheme.onErrorContainer,
                        )
                    }
                }
            }
        }

        is PerformanceAnalyticsUiState.Success -> {
            val data = state.data
            item {
                AppCard(Modifier.fillMaxWidth(), spacing = 10.dp) {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Text(
                            "Ringkasan Analitik Gemini",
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
                        MetricPill(data.overallMarginLabel, MaterialTheme.colorScheme.primary)
                        MetricPill(data.potentialGainLabel, successColor())
                    }
                    Text(data.executiveSummary, style = MaterialTheme.typography.bodySmall)
                }
            }

            if (data.marginOpportunities.isNotEmpty()) {
                item {
                    Text(
                        "Peluang Peningkatan Margin Profit",
                        style = MaterialTheme.typography.titleSmall,
                        fontWeight = FontWeight.SemiBold,
                        modifier = Modifier.padding(top = 4.dp),
                    )
                }
                items(data.marginOpportunities) { opp ->
                    MarginOpportunityCard(opp)
                }
            }

            if (data.slowMovingItems.isNotEmpty()) {
                item {
                    Text(
                        "Inventaris Lambat Bergerak (Slow-Moving)",
                        style = MaterialTheme.typography.titleSmall,
                        fontWeight = FontWeight.SemiBold,
                        modifier = Modifier.padding(top = 4.dp),
                    )
                }
                items(data.slowMovingItems, key = { it.sku }) { itemInsight ->
                    SlowMovingCard(itemInsight, onOpenProduct)
                }
            }
        }
    }
}

@Composable
private fun MarginOpportunityCard(opp: MarginOpportunity) {
    val scheme = MaterialTheme.colorScheme
    AppCard(Modifier.fillMaxWidth(), spacing = 8.dp) {
        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            Column(Modifier.weight(1f)) {
                Text(opp.title, style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.SemiBold)
                Text(opp.focusTarget, style = MaterialTheme.typography.labelSmall, color = scheme.primary)
            }
            MetricPill(opp.currentMetric, scheme.primary)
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
private fun SlowMovingCard(
    item: SlowMovingSkuInsight,
    onOpenProduct: (String) -> Unit,
) {
    val scheme = MaterialTheme.colorScheme
    AppCard(
        modifier = Modifier
            .fillMaxWidth()
            .clip(RoundedCornerShape(20.dp))
            .clickable(onClickLabel = "Buka detail ${item.productName}") { onOpenProduct(item.sku) }
            .testTag("slow_moving_sku_${item.sku}"),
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
            MetricPill("${item.availableUnits} tersedia", warningColor())
            MetricPill("${item.soldLast30Days} terjual / 30h", scheme.onSurfaceVariant)
            MetricPill("Modal ${rupiah(item.tiedCapitalIdr)}", scheme.primary)
        }
        Text(item.recommendation, style = MaterialTheme.typography.bodySmall)
    }
}

@Composable
private fun MetricPill(text: String, color: Color) {
    Box(
        Modifier
            .background(color.copy(alpha = 0.12f), CircleShape)
            .padding(horizontal = 9.dp, vertical = 4.dp)
    ) {
        Text(text, style = MaterialTheme.typography.labelSmall, color = color, fontWeight = FontWeight.SemiBold)
    }
}
