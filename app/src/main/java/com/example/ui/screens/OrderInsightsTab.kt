package com.example.ui.screens

import androidx.compose.foundation.BorderStroke
import com.example.ui.components.ControlShape
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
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
import androidx.compose.foundation.lazy.LazyListScope
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.selection.selectable
import androidx.compose.foundation.selection.selectableGroup
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.rounded.PlaylistAddCheck
import androidx.compose.material.icons.rounded.AutoAwesome
import androidx.compose.material.icons.rounded.CheckCircle
import androidx.compose.material.icons.rounded.Description
import androidx.compose.material.icons.rounded.ErrorOutline
import androidx.compose.material.icons.rounded.LocalShipping
import androidx.compose.material.icons.rounded.Refresh
import androidx.compose.material.icons.rounded.Warehouse
import androidx.compose.material3.Button
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import com.example.ai.OrderInsightsUiState
import com.example.ai.PickingWave
import com.example.data.ErpStore
import com.example.data.OrderStatus
import com.example.ui.components.AppCard
import com.example.ui.components.IconBubble
import com.example.ui.components.dateTime
import com.example.ui.components.successColor

fun LazyListScope.orderInsightsContent(
    store: ErpStore,
    state: OrderInsightsUiState,
    onAnalyze: () -> Unit,
    onPrint: (List<String>, OrderPrintType) -> Unit,
) {
    val activeQueue = store.state.orders.filter {
        it.status == OrderStatus.TO_PROCESS || it.status == OrderStatus.READY_TO_SHIP
    }
    val toProcessCount = activeQueue.count { it.status == OrderStatus.TO_PROCESS }
    val readyCount = activeQueue.count { it.status == OrderStatus.READY_TO_SHIP }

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
                        "AI Order Insights",
                        style = MaterialTheme.typography.titleMedium,
                        fontWeight = FontWeight.SemiBold,
                        color = MaterialTheme.colorScheme.onPrimaryContainer,
                    )
                    Text(
                        "Analisis pola pesanan & urutan picking/packing optimal hari ini ($toProcessCount perlu diproses · $readyCount siap kirim)",
                        style = MaterialTheme.typography.labelSmall,
                        color = MaterialTheme.colorScheme.onPrimaryContainer.copy(alpha = 0.85f),
                    )
                }
            }
            Button(
                shape = ControlShape,
                onClick = onAnalyze,
                enabled = state !is OrderInsightsUiState.Loading,
                contentPadding = PaddingValues(horizontal = 18.dp, vertical = 12.dp),
                modifier = Modifier
                    .fillMaxWidth()
                    .heightIn(min = 48.dp)
                    .testTag("generate_order_insights_button"),
            ) {
                if (state is OrderInsightsUiState.Loading) {
                    CircularProgressIndicator(
                        modifier = Modifier.size(18.dp),
                        strokeWidth = 2.dp,
                        color = MaterialTheme.colorScheme.onPrimary,
                    )
                    Spacer(Modifier.width(10.dp))
                    Text("Gemini sedang menganalisis pola pesanan...")
                } else {
                    Icon(
                        if (state is OrderInsightsUiState.Success) Icons.Rounded.Refresh else Icons.Rounded.AutoAwesome,
                        contentDescription = null,
                        modifier = Modifier.size(18.dp),
                    )
                    Spacer(Modifier.width(8.dp))
                    Text(
                        if (state is OrderInsightsUiState.Success) "Perbarui Analisis AI"
                        else "Analisis & Buat Urutan Picking"
                    )
                }
            }
        }
    }

    when (state) {
        OrderInsightsUiState.Idle -> {
            item {
                AppCard(Modifier.fillMaxWidth(), contentPadding = PaddingValues(20.dp)) {
                    Text(
                        "Ketuk tombol di atas untuk meminta Gemini menganalisis distribusi kurir, konsentrasi SKU, catatan item khusus, dan menyusun gelombang picking paling efisien hari ini.",
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                    )
                }
            }
        }

        OrderInsightsUiState.Loading -> {
            item {
                AppCard(Modifier.fillMaxWidth(), contentPadding = PaddingValues(24.dp), spacing = 8.dp) {
                    Text("Mengelompokkan kurir, gudang & SKU prioritas...", style = MaterialTheme.typography.titleSmall)
                    Text(
                        "Menyusun urutan gelombang picking & packing melalui Firebase AI Logic (Gemini).",
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                    )
                }
            }
        }

        is OrderInsightsUiState.Error -> {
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
                                "Gagal memuat AI Order Insights",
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

        is OrderInsightsUiState.Success -> {
            val data = state.data
            item {
                AppCard(Modifier.fillMaxWidth(), spacing = 10.dp) {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Column(Modifier.weight(1f)) {
                            Text(data.headline, style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.SemiBold)
                            Text(
                                "Dianalisis ${dateTime(data.generatedAt)} · ${data.analyzedOrderCount} pesanan",
                                style = MaterialTheme.typography.labelSmall,
                                color = MaterialTheme.colorScheme.onSurfaceVariant,
                            )
                        }
                        Box(
                            Modifier
                                .background(successColor().copy(alpha = 0.14f), CircleShape)
                                .padding(horizontal = 10.dp, vertical = 5.dp)
                        ) {
                            Text(
                                data.estimatedTimeSaved,
                                style = MaterialTheme.typography.labelSmall,
                                fontWeight = FontWeight.Bold,
                                color = successColor(),
                            )
                        }
                    }
                    Text(data.patternSummary, style = MaterialTheme.typography.bodySmall)
                    if (data.highlights.isNotEmpty()) {
                        HorizontalDivider(color = MaterialTheme.colorScheme.outlineVariant)
                        data.highlights.forEach { h ->
                            Row(
                                verticalAlignment = Alignment.Top,
                                horizontalArrangement = Arrangement.spacedBy(10.dp),
                                modifier = Modifier.fillMaxWidth(),
                            ) {
                                Box(
                                    Modifier
                                        .background(MaterialTheme.colorScheme.primaryContainer, CircleShape)
                                        .padding(horizontal = 8.dp, vertical = 3.dp)
                                ) {
                                    Text(
                                        h.metricBadge,
                                        style = MaterialTheme.typography.labelSmall,
                                        fontWeight = FontWeight.SemiBold,
                                        color = MaterialTheme.colorScheme.onPrimaryContainer,
                                    )
                                }
                                Column(Modifier.weight(1f)) {
                                    Text(h.title, style = MaterialTheme.typography.labelLarge, fontWeight = FontWeight.SemiBold)
                                    Text(h.detail, style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                                }
                            }
                        }
                    }
                }
            }

            if (data.pickingWaves.isNotEmpty()) {
                item {
                    Text(
                        "Urutan Optimal Picking & Packing Hari Ini",
                        style = MaterialTheme.typography.titleSmall,
                        fontWeight = FontWeight.SemiBold,
                        modifier = Modifier.padding(top = 4.dp),
                    )
                }
                items(data.pickingWaves, key = { "${it.sequenceNumber}_${it.waveTitle}" }) { wave ->
                    PickingWaveCard(wave = wave, onPrint = onPrint)
                }
            }

            if (data.packingTips.isNotEmpty()) {
                item {
                    AppCard(Modifier.fillMaxWidth(), spacing = 8.dp) {
                        Text("Catatan & Tips Packing", style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.SemiBold)
                        data.packingTips.forEach { tip ->
                            Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.Top) {
                                Icon(
                                    Icons.Rounded.CheckCircle,
                                    contentDescription = null,
                                    tint = successColor(),
                                    modifier = Modifier.size(16.dp).padding(top = 2.dp),
                                )
                                Text(tip, style = MaterialTheme.typography.bodySmall)
                            }
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun PickingWaveCard(
    wave: PickingWave,
    onPrint: (List<String>, OrderPrintType) -> Unit,
) {
    val scheme = MaterialTheme.colorScheme
    AppCard(
        modifier = Modifier
            .fillMaxWidth()
            .testTag("picking_wave_${wave.sequenceNumber}"),
        spacing = 10.dp,
    ) {
        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(10.dp)) {
            Box(
                modifier = Modifier
                    .size(32.dp)
                    .background(scheme.primary, CircleShape),
                contentAlignment = Alignment.Center,
            ) {
                Text(
                    "${wave.sequenceNumber}",
                    style = MaterialTheme.typography.labelLarge,
                    fontWeight = FontWeight.Bold,
                    color = scheme.onPrimary,
                )
            }
            Column(Modifier.weight(1f)) {
                Text(wave.waveTitle, style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.SemiBold)
                Text(
                    "${wave.orderIds.size} pesanan dalam gelombang ini",
                    style = MaterialTheme.typography.labelSmall,
                    color = scheme.primary,
                    fontWeight = FontWeight.SemiBold,
                )
            }
        }

        Row(horizontalArrangement = Arrangement.spacedBy(12.dp)) {
            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(4.dp)) {
                Icon(Icons.Rounded.Warehouse, contentDescription = null, tint = scheme.onSurfaceVariant, modifier = Modifier.size(15.dp))
                Text(wave.warehouseName, style = MaterialTheme.typography.labelSmall, color = scheme.onSurfaceVariant)
            }
            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(4.dp)) {
                Icon(Icons.Rounded.LocalShipping, contentDescription = null, tint = scheme.onSurfaceVariant, modifier = Modifier.size(15.dp))
                Text(wave.courierFocus, style = MaterialTheme.typography.labelSmall, color = scheme.onSurfaceVariant)
            }
        }

        if (wave.strategyReason.isNotBlank()) {
            Text(wave.strategyReason, style = MaterialTheme.typography.bodySmall)
        }

        if (wave.skuPickSummary.isNotEmpty()) {
            Column(
                Modifier
                    .fillMaxWidth()
                    .background(scheme.surfaceVariant.copy(alpha = 0.6f), RoundedCornerShape(12.dp))
                    .padding(10.dp),
                verticalArrangement = Arrangement.spacedBy(4.dp),
            ) {
                Text("Daftar Ambil SKU:", style = MaterialTheme.typography.labelSmall, fontWeight = FontWeight.SemiBold)
                wave.skuPickSummary.forEach { skuLine ->
                    Text("• $skuLine", style = MaterialTheme.typography.labelSmall, color = scheme.onSurfaceVariant)
                }
            }
        }

        if (wave.orderIds.isNotEmpty()) {
            Spacer(Modifier.height(2.dp))
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.fillMaxWidth()) {
                OutlinedButton(
                    shape = ControlShape,
                    onClick = { onPrint(wave.orderIds, OrderPrintType.PICKING_LIST) },
                    contentPadding = PaddingValues(horizontal = 12.dp),
                    modifier = Modifier
                        .weight(1f)
                        .heightIn(min = 48.dp)
                        .testTag("wave_print_picking_${wave.sequenceNumber}"),
                ) {
                    Icon(Icons.AutoMirrored.Rounded.PlaylistAddCheck, contentDescription = null, modifier = Modifier.size(16.dp))
                    Spacer(Modifier.width(6.dp))
                    Text("Picking List")
                }
                OutlinedButton(
                    shape = ControlShape,
                    onClick = { onPrint(wave.orderIds, OrderPrintType.PACKING_SLIP) },
                    contentPadding = PaddingValues(horizontal = 12.dp),
                    modifier = Modifier
                        .weight(1f)
                        .heightIn(min = 48.dp)
                        .testTag("wave_print_packing_${wave.sequenceNumber}"),
                ) {
                    Icon(Icons.Rounded.Description, contentDescription = null, modifier = Modifier.size(16.dp))
                    Spacer(Modifier.width(6.dp))
                    Text("Packing Slip")
                }
            }
        }
    }
}

@Composable
fun OrdersSubTabRow(
    activeSubTab: Int,
    orderCount: Int,
    onSelectTab: (Int) -> Unit,
) {
    val scheme = MaterialTheme.colorScheme
    Row(
        modifier = Modifier
            .fillMaxWidth()
            .clip(CircleShape)
            .background(scheme.surface)
            .border(1.dp, scheme.outlineVariant, CircleShape)
            .padding(4.dp)
            .selectableGroup(),
        horizontalArrangement = Arrangement.spacedBy(4.dp),
    ) {
        val listSelected = activeSubTab == 0
        Row(
            modifier = Modifier
                .weight(1f)
                .heightIn(min = 44.dp)
                .clip(CircleShape)
                .background(if (listSelected) scheme.primary else Color.Transparent)
                .selectable(selected = listSelected, role = Role.Tab, onClick = { onSelectTab(0) })
                .padding(horizontal = 12.dp)
                .testTag("orders_list_tab"),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.Center,
        ) {
            Text(
                "Daftar ($orderCount)",
                style = MaterialTheme.typography.labelLarge,
                color = if (listSelected) scheme.onPrimary else scheme.onSurfaceVariant,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis,
            )
        }

        val insightsSelected = activeSubTab == 1
        Row(
            modifier = Modifier
                .weight(1f)
                .heightIn(min = 44.dp)
                .clip(CircleShape)
                .background(if (insightsSelected) scheme.primary else Color.Transparent)
                .selectable(selected = insightsSelected, role = Role.Tab, onClick = { onSelectTab(1) })
                .padding(horizontal = 12.dp)
                .testTag("orders_ai_insights_tab"),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.Center,
        ) {
            Icon(
                Icons.Rounded.AutoAwesome,
                contentDescription = null,
                tint = if (insightsSelected) scheme.onPrimary else scheme.primary,
                modifier = Modifier.size(16.dp),
            )
            Spacer(Modifier.width(6.dp))
            Text(
                "AI Order Insights",
                style = MaterialTheme.typography.labelLarge,
                color = if (insightsSelected) scheme.onPrimary else scheme.onSurfaceVariant,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis,
            )
        }
    }
}
