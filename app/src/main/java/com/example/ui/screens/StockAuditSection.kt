package com.example.ui.screens

import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.animateColorAsState
import androidx.compose.animation.animateContentSize
import androidx.compose.animation.core.FastOutSlowInEasing
import androidx.compose.animation.core.Spring
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.animateIntAsState
import androidx.compose.animation.core.spring
import androidx.compose.animation.core.tween
import androidx.compose.animation.expandVertically
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.shrinkVertically
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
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
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.rounded.KeyboardArrowRight
import androidx.compose.material.icons.rounded.Add
import androidx.compose.material.icons.rounded.AutoFixHigh
import androidx.compose.material.icons.rounded.Check
import androidx.compose.material.icons.rounded.CheckCircle
import androidx.compose.material.icons.rounded.CompareArrows
import androidx.compose.material.icons.rounded.Download
import androidx.compose.material.icons.rounded.EditNote
import androidx.compose.material.icons.rounded.EventRepeat
import androidx.compose.material.icons.rounded.History
import androidx.compose.material.icons.rounded.Remove
import androidx.compose.material.icons.rounded.RestartAlt
import androidx.compose.material.icons.rounded.Save
import androidx.compose.material.icons.rounded.WarningAmber
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.FilledTonalButton
import androidx.compose.material3.FilledTonalIconButton
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButtonDefaults
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.OutlinedTextFieldDefaults
import androidx.compose.material3.Surface
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import com.example.data.AuditScheduleFrequency
import com.example.data.ErpStore
import com.example.data.Product
import com.example.data.StockAuditEntry
import com.example.data.StockAuditSchedule
import com.example.data.StockAuditSession
import com.example.data.StockRow
import com.example.data.Warehouse
import com.example.ui.components.AppCard
import com.example.ui.components.CardShape
import com.example.ui.components.CodeText
import com.example.ui.components.IconBubble
import com.example.ui.components.PillBadge
import com.example.ui.components.PillOption
import com.example.ui.components.SearchField
import com.example.ui.components.SegmentedPills
import com.example.ui.components.dateTime
import com.example.ui.components.formatSignedRupiah
import com.example.ui.components.formatSignedUnits
import com.example.ui.components.formatVarianceBadge
import com.example.ui.components.longDate
import com.example.ui.components.number
import com.example.ui.components.rememberAnimatedLong
import com.example.ui.components.rupiah
import com.example.ui.components.successColor
import com.example.ui.components.warningColor

enum class AuditFilterMode(val label: String) {
    ALL("Semua"),
    VARIANCE("Selisih"),
    MATCHED("Cocok"),
    UNCOUNTED("Belum"),
}

data class AuditComparisonSnapshot(
    val entries: List<StockAuditEntry>,
    val countedCount: Int,
    val totalCount: Int,
    val matchedCount: Int,
    val surplusCount: Int,
    val shortageCount: Int,
    val netVarianceUnits: Int,
    val netVarianceValueIdr: Long,
    val invalidReservedSkus: List<StockAuditEntry>,
)

fun LazyListScope.stockAuditContent(
    store: ErpStore,
    warehouses: List<Warehouse>,
    selectedWarehouseId: String,
    onSelectWarehouse: (String) -> Unit,
    stockBySkuWarehouse: Map<String, Map<String, StockRow>>,
    physicalInputs: Map<String, String>,
    itemNotes: Map<String, String>,
    auditorNote: String,
    onAuditorNoteChange: (String) -> Unit,
    applyToSystem: Boolean,
    onToggleApplyToSystem: (Boolean) -> Unit,
    auditSearchQuery: String,
    onAuditSearchQueryChange: (String) -> Unit,
    auditFilter: AuditFilterMode,
    onAuditFilterChange: (AuditFilterMode) -> Unit,
    onSetPhysicalInput: (sku: String, rawValue: String) -> Unit,
    onSetItemNote: (sku: String, note: String) -> Unit,
    onFillRemainingFromSystem: () -> Unit,
    onResetAllCounts: () -> Unit,
    onExportLiveCsv: (StockAuditSession) -> Unit,
    onSubmitAudit: (List<StockAuditEntry>) -> Unit,
    onOpenHistorySession: (StockAuditSession) -> Unit,
) {
    val s = store.state
    val activeWarehouse = warehouses.firstOrNull { it.id == selectedWarehouseId } ?: warehouses.first()

    val comparisonEntries = s.products.mapNotNull { product ->
        val parsedCount = physicalInputs[product.sku]?.trim()?.toIntOrNull() ?: return@mapNotNull null
        val row = stockBySkuWarehouse[product.sku]?.get(activeWarehouse.id)
        StockAuditEntry(
            sku = product.sku,
            productName = product.name,
            warehouseId = activeWarehouse.id,
            systemOnHand = row?.onHand ?: 0,
            reservedQty = row?.reserved ?: 0,
            physicalCount = parsedCount,
            unitCost = product.cost,
            note = itemNotes[product.sku].orEmpty().trim(),
        )
    }

    val invalidReserved = if (applyToSystem) {
        comparisonEntries.filter { it.physicalCount < it.reservedQty }
    } else {
        emptyList()
    }

    val summary = AuditComparisonSnapshot(
        entries = comparisonEntries,
        countedCount = comparisonEntries.size,
        totalCount = s.products.size,
        matchedCount = comparisonEntries.count { it.varianceUnits == 0 },
        surplusCount = comparisonEntries.count { it.varianceUnits > 0 },
        shortageCount = comparisonEntries.count { it.varianceUnits < 0 },
        netVarianceUnits = comparisonEntries.sumOf { it.varianceUnits },
        netVarianceValueIdr = comparisonEntries.sumOf { it.varianceValueIdr },
        invalidReservedSkus = invalidReserved,
    )

    val q = auditSearchQuery.trim()
    val queryMatchedProducts = if (q.isEmpty()) {
        s.products
    } else {
        s.products.filter {
            it.name.contains(q, ignoreCase = true) ||
                it.sku.contains(q, ignoreCase = true) ||
                it.category.contains(q, ignoreCase = true)
        }
    }

    val varianceFilterCount = queryMatchedProducts.count { p ->
        val raw = physicalInputs[p.sku]?.trim()?.toIntOrNull()
        val sys = stockBySkuWarehouse[p.sku]?.get(activeWarehouse.id)?.onHand ?: 0
        raw != null && raw != sys
    }
    val matchedFilterCount = queryMatchedProducts.count { p ->
        val raw = physicalInputs[p.sku]?.trim()?.toIntOrNull()
        val sys = stockBySkuWarehouse[p.sku]?.get(activeWarehouse.id)?.onHand ?: 0
        raw != null && raw == sys
    }
    val uncountedFilterCount = queryMatchedProducts.count { p ->
        physicalInputs[p.sku]?.trim()?.toIntOrNull() == null
    }

    val filteredProducts = queryMatchedProducts.filter { p ->
        val raw = physicalInputs[p.sku]?.trim()?.toIntOrNull()
        val sys = stockBySkuWarehouse[p.sku]?.get(activeWarehouse.id)?.onHand ?: 0
        when (auditFilter) {
            AuditFilterMode.ALL -> true
            AuditFilterMode.VARIANCE -> raw != null && raw != sys
            AuditFilterMode.MATCHED -> raw != null && raw == sys
            AuditFilterMode.UNCOUNTED -> raw == null
        }
    }

    item(key = "audit_schedule_card") {
        AuditScheduleCard(
            schedule = s.auditSchedule,
            onToggleEnabled = { enabled ->
                store.updateAuditSchedule { it.copy(enabled = enabled) }
            },
            onSelectFrequency = { freq ->
                store.updateAuditSchedule { it.copy(frequency = freq) }
            },
        )
    }

    item(key = "audit_warehouse_controls") {
        AppCard(
            modifier = Modifier.fillMaxWidth(),
            spacing = 10.dp,
        ) {
            Row(
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(10.dp),
            ) {
                IconBubble(Icons.Rounded.CompareArrows, size = 38.dp)
                Column(Modifier.weight(1f)) {
                    Text(
                        "Sesi Opname Fisik Langsung",
                        style = MaterialTheme.typography.titleSmall,
                        fontWeight = FontWeight.Bold,
                    )
                    Text(
                        "Catat jumlah fisik tiap SKU untuk membandingkan langsung dengan stok sistem di ${activeWarehouse.name}.",
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                    )
                }
            }
            val whIndex = warehouses.indexOfFirst { it.id == activeWarehouse.id }.coerceAtLeast(0)
            SegmentedPills(
                options = warehouses.map { PillOption(it.name) },
                selectedIndex = whIndex,
                onSelect = { idx -> onSelectWarehouse(warehouses[idx].id) },
                modifier = Modifier
                    .fillMaxWidth()
                    .testTag("audit_warehouse_selector"),
            )
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(8.dp),
            ) {
                FilledTonalButton(
                    onClick = onFillRemainingFromSystem,
                    shape = RoundedCornerShape(14.dp),
                    contentPadding = PaddingValues(horizontal = 12.dp),
                    modifier = Modifier
                        .weight(1f)
                        .heightIn(min = 48.dp)
                        .testTag("audit_fill_from_system_button"),
                ) {
                    Icon(Icons.Rounded.AutoFixHigh, contentDescription = null, modifier = Modifier.size(18.dp))
                    Spacer(Modifier.width(6.dp))
                    Text(
                        if (summary.countedCount > 0) "Samakan Sisa" else "Isi = Sistem",
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis,
                    )
                }
                OutlinedButton(
                    onClick = onResetAllCounts,
                    enabled = summary.countedCount > 0,
                    shape = RoundedCornerShape(14.dp),
                    contentPadding = PaddingValues(horizontal = 12.dp),
                    modifier = Modifier
                        .heightIn(min = 48.dp)
                        .testTag("audit_reset_counts_button"),
                ) {
                    Icon(Icons.Rounded.RestartAlt, contentDescription = null, modifier = Modifier.size(18.dp))
                    Spacer(Modifier.width(6.dp))
                    Text("Reset")
                }
            }
        }
    }

    item(key = "audit_live_summary_card") {
        LiveAuditSummaryCard(
            warehouse = activeWarehouse,
            snapshot = summary,
            auditorNote = auditorNote,
            onAuditorNoteChange = onAuditorNoteChange,
            applyToSystem = applyToSystem,
            onToggleApplyToSystem = onToggleApplyToSystem,
            onExportCsv = {
                val draftSession = StockAuditSession(
                    id = "draft_${System.currentTimeMillis()}",
                    warehouseId = activeWarehouse.id,
                    warehouseName = activeWarehouse.name,
                    auditedAt = System.currentTimeMillis(),
                    auditorNote = auditorNote.ifBlank { "Perbandingan opname langsung" },
                    appliedToSystem = applyToSystem,
                    entries = summary.entries,
                )
                onExportLiveCsv(draftSession)
            },
            onSubmit = { onSubmitAudit(summary.entries) },
        )
    }

    item(key = "audit_search_and_filter") {
        Column(verticalArrangement = Arrangement.spacedBy(10.dp), modifier = Modifier.fillMaxWidth()) {
            SearchField(
                value = auditSearchQuery,
                onValueChange = onAuditSearchQueryChange,
                placeholder = "Cari SKU atau nama produk untuk opname",
            )
            val filterEntries = AuditFilterMode.entries
            SegmentedPills(
                options = listOf(
                    PillOption(AuditFilterMode.ALL.label, queryMatchedProducts.size),
                    PillOption(AuditFilterMode.VARIANCE.label, varianceFilterCount),
                    PillOption(AuditFilterMode.MATCHED.label, matchedFilterCount),
                    PillOption(AuditFilterMode.UNCOUNTED.label, uncountedFilterCount),
                ),
                selectedIndex = filterEntries.indexOf(auditFilter).coerceAtLeast(0),
                onSelect = { idx -> onAuditFilterChange(filterEntries[idx]) },
                modifier = Modifier
                    .fillMaxWidth()
                    .testTag("audit_filter_pills"),
            )
        }
    }

    if (filteredProducts.isEmpty()) {
        item(key = "audit_empty_filter") {
            AppCard(Modifier.fillMaxWidth()) {
                Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                    Text(
                        "Tidak ada SKU pada filter \"${auditFilter.label}\".",
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                    )
                    if (auditSearchQuery.isNotBlank() || auditFilter != AuditFilterMode.ALL) {
                        TextButton(
                            onClick = {
                                onAuditSearchQueryChange("")
                                onAuditFilterChange(AuditFilterMode.ALL)
                            },
                            modifier = Modifier.heightIn(min = 48.dp),
                        ) {
                            Text("Tampilkan semua SKU")
                        }
                    }
                }
            }
        }
    }

    items(filteredProducts, key = { "audit_${activeWarehouse.id}_${it.sku}" }) { product ->
        val row = stockBySkuWarehouse[product.sku]?.get(activeWarehouse.id)
        val systemOnHand = row?.onHand ?: 0
        val reservedQty = row?.reserved ?: 0
        AuditOpnameRowCard(
            product = product,
            systemOnHand = systemOnHand,
            reservedQty = reservedQty,
            rawInput = physicalInputs[product.sku].orEmpty(),
            note = itemNotes[product.sku].orEmpty(),
            applyToSystem = applyToSystem,
            onRawInputChange = { onSetPhysicalInput(product.sku, it) },
            onNoteChange = { onSetItemNote(product.sku, it) },
            modifier = Modifier.animateItem(
                fadeInSpec = spring(stiffness = Spring.StiffnessMediumLow),
                placementSpec = spring(
                    dampingRatio = Spring.DampingRatioNoBouncy,
                    stiffness = Spring.StiffnessMediumLow,
                ),
                fadeOutSpec = spring(stiffness = Spring.StiffnessMedium),
            ),
        )
    }

    item(key = "audit_history_header") {
        Spacer(Modifier.height(6.dp))
        Row(
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(8.dp),
            modifier = Modifier.fillMaxWidth(),
        ) {
            Icon(
                Icons.Rounded.History,
                contentDescription = null,
                tint = MaterialTheme.colorScheme.primary,
                modifier = Modifier.size(18.dp),
            )
            Text(
                "Riwayat Audit Berkala (${s.auditHistory.size})",
                style = MaterialTheme.typography.titleSmall,
                fontWeight = FontWeight.Bold,
                modifier = Modifier.weight(1f),
            )
        }
    }

    if (s.auditHistory.isEmpty()) {
        item(key = "audit_history_empty") {
            AppCard(Modifier.fillMaxWidth()) {
                Text(
                    "Belum ada riwayat audit stok berkala yang tersimpan.",
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                )
            }
        }
    } else {
        items(s.auditHistory, key = { "history_${it.id}" }) { session ->
            AuditHistoryRowCard(
                session = session,
                onClick = { onOpenHistorySession(session) },
            )
        }
    }
}

@Composable
private fun AuditScheduleCard(
    schedule: StockAuditSchedule,
    onToggleEnabled: (Boolean) -> Unit,
    onSelectFrequency: (AuditScheduleFrequency) -> Unit,
) {
    val scheme = MaterialTheme.colorScheme
    val success = successColor()
    val warning = warningColor()
    val now = System.currentTimeMillis()
    val isDue = schedule.enabled && schedule.nextDueAt <= now

    AppCard(
        modifier = Modifier
            .fillMaxWidth()
            .testTag("audit_schedule_card"),
        spacing = 10.dp,
    ) {
        Row(
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(10.dp),
        ) {
            IconBubble(
                icon = Icons.Rounded.EventRepeat,
                containerColor = if (isDue) warning.copy(alpha = 0.14f) else scheme.primaryContainer,
                tint = if (isDue) warning else scheme.primary,
                size = 40.dp,
            )
            Column(Modifier.weight(1f)) {
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(6.dp),
                ) {
                    Text(
                        "Jadwal Audit Berkala",
                        style = MaterialTheme.typography.titleSmall,
                        fontWeight = FontWeight.Bold,
                    )
                    PillBadge(
                        label = when {
                            !schedule.enabled -> "Nonaktif"
                            isDue -> "Jatuh tempo"
                            else -> "Terjadwal"
                        },
                        tint = when {
                            !schedule.enabled -> scheme.onSurfaceVariant
                            isDue -> warning
                            else -> success
                        },
                        container = when {
                            !schedule.enabled -> scheme.surfaceVariant
                            isDue -> warning.copy(alpha = 0.14f)
                            else -> success.copy(alpha = 0.14f)
                        },
                    )
                }
                Text(
                    buildString {
                        schedule.lastCompletedAt?.let {
                            append("Terakhir: ${longDate(it)} · ")
                        }
                        append("Berikutnya: ${longDate(schedule.nextDueAt)}")
                    },
                    style = MaterialTheme.typography.bodySmall,
                    color = scheme.onSurfaceVariant,
                )
            }
            Switch(
                checked = schedule.enabled,
                onCheckedChange = onToggleEnabled,
                modifier = Modifier.testTag("audit_schedule_switch"),
            )
        }

        val freqs = AuditScheduleFrequency.entries
        SegmentedPills(
            options = freqs.map { PillOption(it.label) },
            selectedIndex = freqs.indexOf(schedule.frequency).coerceAtLeast(0),
            onSelect = { idx -> onSelectFrequency(freqs[idx]) },
            modifier = Modifier
                .fillMaxWidth()
                .testTag("audit_frequency_pills"),
        )
    }
}

@Composable
private fun LiveAuditSummaryCard(
    warehouse: Warehouse,
    snapshot: AuditComparisonSnapshot,
    auditorNote: String,
    onAuditorNoteChange: (String) -> Unit,
    applyToSystem: Boolean,
    onToggleApplyToSystem: (Boolean) -> Unit,
    onExportCsv: () -> Unit,
    onSubmit: () -> Unit,
) {
    val scheme = MaterialTheme.colorScheme
    val success = successColor()
    val warning = warningColor()

    val animMatched by animateIntAsState(snapshot.matchedCount, label = "aud_matched")
    val animSurplus by animateIntAsState(snapshot.surplusCount, label = "aud_surplus")
    val animShortage by animateIntAsState(snapshot.shortageCount, label = "aud_shortage")
    val animNetUnits by animateIntAsState(snapshot.netVarianceUnits, label = "aud_net_units")
    val animNetValue = rememberAnimatedLong(snapshot.netVarianceValueIdr, durationMillis = 320)

    val progressFraction by animateFloatAsState(
        targetValue = if (snapshot.totalCount == 0) 0f else snapshot.countedCount.toFloat() / snapshot.totalCount.toFloat(),
        animationSpec = tween(320, easing = FastOutSlowInEasing),
        label = "aud_progress",
    )

    val netColor = when {
        snapshot.countedCount == 0 -> scheme.onSurfaceVariant
        snapshot.netVarianceUnits > 0 -> scheme.primary
        snapshot.netVarianceUnits < 0 -> scheme.error
        else -> success
    }

    AppCard(
        modifier = Modifier
            .fillMaxWidth()
            .testTag("audit_live_summary_card"),
        spacing = 10.dp,
    ) {
        Row(
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.SpaceBetween,
            modifier = Modifier.fillMaxWidth(),
        ) {
            Column(Modifier.weight(1f)) {
                Text(
                    "Perbandingan Langsung · ${warehouse.name}",
                    style = MaterialTheme.typography.titleSmall,
                    fontWeight = FontWeight.Bold,
                )
                Text(
                    "Progres opname: ${snapshot.countedCount} dari ${snapshot.totalCount} SKU terhitung",
                    style = MaterialTheme.typography.bodySmall,
                    color = scheme.onSurfaceVariant,
                )
            }
            Text(
                "${(progressFraction * 100).toInt()}%",
                style = MaterialTheme.typography.titleMedium,
                fontWeight = FontWeight.Bold,
                color = scheme.primary,
            )
        }

        LinearProgressIndicator(
            progress = { progressFraction },
            color = scheme.primary,
            trackColor = scheme.surfaceVariant,
            strokeCap = StrokeCap.Round,
            modifier = Modifier
                .fillMaxWidth()
                .height(7.dp)
                .clip(CircleShape),
        )

        Row(
            horizontalArrangement = Arrangement.spacedBy(8.dp),
            modifier = Modifier.fillMaxWidth(),
        ) {
            ComparisonPillTile("Cocok", number(animMatched), success, Modifier.weight(1f))
            ComparisonPillTile("Lebih (+)", number(animSurplus), scheme.primary, Modifier.weight(1f))
            ComparisonPillTile("Kurang (−)", number(animShortage), if (animShortage > 0) scheme.error else scheme.onSurfaceVariant, Modifier.weight(1f))
        }

        Row(
            modifier = Modifier
                .fillMaxWidth()
                .background(scheme.surfaceVariant, RoundedCornerShape(14.dp))
                .padding(horizontal = 12.dp, vertical = 10.dp),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Column {
                Text("Total selisih unit", style = MaterialTheme.typography.labelSmall, color = scheme.onSurfaceVariant)
                Text(
                    formatSignedUnits(animNetUnits) + " unit",
                    style = MaterialTheme.typography.titleSmall,
                    fontWeight = FontWeight.Bold,
                    color = netColor,
                )
            }
            Column(horizontalAlignment = Alignment.End) {
                Text("Dampak nilai HPP", style = MaterialTheme.typography.labelSmall, color = scheme.onSurfaceVariant)
                Text(
                    formatSignedRupiah(animNetValue),
                    style = MaterialTheme.typography.titleSmall,
                    fontWeight = FontWeight.Bold,
                    color = netColor,
                )
            }
        }

        Row(
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(10.dp),
            modifier = Modifier.fillMaxWidth(),
        ) {
            Column(Modifier.weight(1f)) {
                Text(
                    "Terapkan hasil opname ke stok sistem",
                    style = MaterialTheme.typography.labelLarge,
                    fontWeight = FontWeight.SemiBold,
                )
                Text(
                    if (applyToSystem) {
                        "Stok gudang & kuantitas marketplace langsung diperbarui saat disimpan."
                    } else {
                        "Hanya menyimpan laporan perbandingan audit tanpa mengubah stok sistem."
                    },
                    style = MaterialTheme.typography.labelSmall,
                    color = scheme.onSurfaceVariant,
                )
            }
            Switch(
                checked = applyToSystem,
                onCheckedChange = onToggleApplyToSystem,
                modifier = Modifier.testTag("audit_apply_to_system_switch"),
            )
        }

        OutlinedTextField(
            value = auditorNote,
            onValueChange = onAuditorNoteChange,
            label = { Text("Catatan sesi audit (opsional)") },
            placeholder = { Text("Misal: Opname bulanan rak A-D") },
            singleLine = true,
            shape = RoundedCornerShape(14.dp),
            modifier = Modifier
                .fillMaxWidth()
                .testTag("audit_session_note_input"),
        )

        if (snapshot.invalidReservedSkus.isNotEmpty()) {
            val sample = snapshot.invalidReservedSkus.first()
            Row(
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(8.dp),
                modifier = Modifier
                    .fillMaxWidth()
                    .background(scheme.error.copy(alpha = 0.12f), RoundedCornerShape(12.dp))
                    .padding(horizontal = 12.dp, vertical = 8.dp),
            ) {
                Icon(Icons.Rounded.WarningAmber, contentDescription = null, tint = scheme.error, modifier = Modifier.size(18.dp))
                Text(
                    "${snapshot.invalidReservedSkus.size} SKU memiliki opname fisik di bawah stok dipesan (contoh: ${sample.sku}, min ${sample.reservedQty}).",
                    style = MaterialTheme.typography.labelSmall,
                    color = scheme.error,
                    fontWeight = FontWeight.Medium,
                )
            }
        }

        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.spacedBy(8.dp),
        ) {
            OutlinedButton(
                onClick = onExportCsv,
                enabled = snapshot.countedCount > 0,
                shape = RoundedCornerShape(14.dp),
                contentPadding = PaddingValues(horizontal = 12.dp),
                modifier = Modifier
                    .heightIn(min = 48.dp)
                    .testTag("audit_export_live_csv_button"),
            ) {
                Icon(Icons.Rounded.Download, contentDescription = null, modifier = Modifier.size(18.dp))
                Spacer(Modifier.width(6.dp))
                Text("CSV")
            }
            Button(
                onClick = onSubmit,
                enabled = snapshot.countedCount > 0 && snapshot.invalidReservedSkus.isEmpty(),
                shape = RoundedCornerShape(14.dp),
                contentPadding = PaddingValues(horizontal = 14.dp),
                modifier = Modifier
                    .weight(1f)
                    .heightIn(min = 48.dp)
                    .testTag("submit_stock_audit_button"),
            ) {
                Icon(Icons.Rounded.Save, contentDescription = null, modifier = Modifier.size(18.dp))
                Spacer(Modifier.width(6.dp))
                Text(
                    if (applyToSystem) {
                        "Simpan & Sinkronkan (${snapshot.countedCount})"
                    } else {
                        "Simpan Arsip (${snapshot.countedCount})"
                    },
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis,
                )
            }
        }
    }
}

@Composable
private fun ComparisonPillTile(
    label: String,
    value: String,
    color: Color,
    modifier: Modifier = Modifier,
) {
    val scheme = MaterialTheme.colorScheme
    Column(
        modifier = modifier
            .background(scheme.surfaceVariant, RoundedCornerShape(14.dp))
            .padding(horizontal = 10.dp, vertical = 8.dp),
        verticalArrangement = Arrangement.spacedBy(2.dp),
    ) {
        Text(label, style = MaterialTheme.typography.labelSmall, color = scheme.onSurfaceVariant)
        Text(value, style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold, color = color)
    }
}

@Composable
private fun AuditOpnameRowCard(
    product: Product,
    systemOnHand: Int,
    reservedQty: Int,
    rawInput: String,
    note: String,
    applyToSystem: Boolean,
    onRawInputChange: (String) -> Unit,
    onNoteChange: (String) -> Unit,
    modifier: Modifier = Modifier,
) {
    val scheme = MaterialTheme.colorScheme
    val success = successColor()
    val warning = warningColor()
    val physicalCount = rawInput.trim().toIntOrNull()
    val variance = physicalCount?.let { it - systemOnHand }
    val varianceValueIdr = variance?.let { it.toLong() * product.cost }
    val belowReserved = applyToSystem && physicalCount != null && physicalCount < reservedQty
    var showNoteField by remember(product.sku) { mutableStateOf(note.isNotBlank()) }

    val badgeColor = when {
        belowReserved -> scheme.error
        variance == null -> scheme.onSurfaceVariant
        variance == 0 -> success
        variance > 0 -> scheme.primary
        else -> warning
    }
    val badgeBg = when {
        belowReserved -> scheme.error.copy(alpha = 0.14f)
        variance == null -> scheme.surfaceVariant
        variance == 0 -> success.copy(alpha = 0.14f)
        variance > 0 -> scheme.primary.copy(alpha = 0.12f)
        else -> warning.copy(alpha = 0.14f)
    }
    val borderColor by animateColorAsState(
        targetValue = when {
            belowReserved -> scheme.error.copy(alpha = 0.7f)
            variance != null && variance != 0 -> badgeColor.copy(alpha = 0.55f)
            variance == 0 -> success.copy(alpha = 0.45f)
            else -> scheme.outlineVariant
        },
        animationSpec = tween(220),
        label = "aud_row_border_${product.sku}",
    )

    AppCard(
        modifier = modifier
            .fillMaxWidth()
            .animateContentSize(
                animationSpec = spring(
                    dampingRatio = Spring.DampingRatioNoBouncy,
                    stiffness = Spring.StiffnessMediumLow,
                )
            )
            .testTag("audit_row_${product.sku}"),
        borderColor = borderColor,
        spacing = 8.dp,
    ) {
        Row(
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(8.dp),
        ) {
            Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(2.dp)) {
                Text(
                    product.name,
                    style = MaterialTheme.typography.titleSmall,
                    fontWeight = FontWeight.SemiBold,
                )
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(6.dp),
                ) {
                    CodeText(product.sku)
                    Text(
                        product.category,
                        style = MaterialTheme.typography.labelSmall,
                        color = scheme.onSurfaceVariant,
                    )
                }
            }
            PillBadge(
                label = when {
                    belowReserved -> "Min dipesan $reservedQty"
                    variance == null -> "Belum dihitung"
                    else -> formatVarianceBadge(variance)
                },
                tint = badgeColor,
                container = badgeBg,
            )
        }

        Row(
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(8.dp),
            modifier = Modifier
                .fillMaxWidth()
                .background(scheme.surfaceVariant, RoundedCornerShape(14.dp))
                .padding(horizontal = 10.dp, vertical = 8.dp),
        ) {
            Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(2.dp)) {
                Text(
                    "STOK SISTEM",
                    style = MaterialTheme.typography.labelSmall,
                    color = scheme.onSurfaceVariant,
                    fontWeight = FontWeight.SemiBold,
                )
                Text(
                    "${number(systemOnHand)} unit",
                    style = MaterialTheme.typography.titleSmall,
                    fontWeight = FontWeight.Bold,
                )
                Text(
                    if (reservedQty > 0) "Dipesan: ${number(reservedQty)}" else "Tidak ada reservasi",
                    style = MaterialTheme.typography.labelSmall,
                    color = if (reservedQty > 0) warning else scheme.onSurfaceVariant,
                )
            }

            Row(
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(4.dp),
            ) {
                FilledTonalIconButton(
                    onClick = {
                        val current = physicalCount ?: systemOnHand
                        onRawInputChange((current - 1).coerceAtLeast(0).toString())
                    },
                    colors = IconButtonDefaults.filledTonalIconButtonColors(
                        containerColor = scheme.surface,
                        contentColor = scheme.onSurface,
                    ),
                    modifier = Modifier
                        .size(48.dp)
                        .testTag("audit_dec_${product.sku}"),
                ) {
                    Icon(Icons.Rounded.Remove, contentDescription = "Kurangi hitungan fisik ${product.name}", modifier = Modifier.size(18.dp))
                }

                OutlinedTextField(
                    value = rawInput,
                    onValueChange = { input ->
                        onRawInputChange(input.filter(Char::isDigit).take(5))
                    },
                    placeholder = { Text(systemOnHand.toString(), textAlign = TextAlign.Center, modifier = Modifier.fillMaxWidth()) },
                    singleLine = true,
                    textStyle = MaterialTheme.typography.titleSmall.copy(
                        fontWeight = FontWeight.Bold,
                        textAlign = TextAlign.Center,
                    ),
                    keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number),
                    shape = RoundedCornerShape(12.dp),
                    colors = OutlinedTextFieldDefaults.colors(
                        focusedContainerColor = scheme.surface,
                        unfocusedContainerColor = scheme.surface,
                    ),
                    modifier = Modifier
                        .width(74.dp)
                        .testTag("audit_physical_input_${product.sku}"),
                )

                FilledTonalIconButton(
                    onClick = {
                        val current = physicalCount ?: systemOnHand
                        onRawInputChange((current + 1).toString())
                    },
                    colors = IconButtonDefaults.filledTonalIconButtonColors(
                        containerColor = scheme.surface,
                        contentColor = scheme.onSurface,
                    ),
                    modifier = Modifier
                        .size(48.dp)
                        .testTag("audit_inc_${product.sku}"),
                ) {
                    Icon(Icons.Rounded.Add, contentDescription = "Tambah hitungan fisik ${product.name}", modifier = Modifier.size(18.dp))
                }
            }
        }

        Row(
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(8.dp),
            modifier = Modifier.fillMaxWidth(),
        ) {
            if (variance != null && varianceValueIdr != null) {
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(6.dp),
                    modifier = Modifier.weight(1f),
                ) {
                    Icon(
                        if (variance == 0 && !belowReserved) Icons.Rounded.CheckCircle else Icons.Rounded.WarningAmber,
                        contentDescription = null,
                        tint = badgeColor,
                        modifier = Modifier.size(16.dp),
                    )
                    Text(
                        when {
                            belowReserved -> "Fisik ($physicalCount) < dipesan ($reservedQty)"
                            variance == 0 -> "Sesuai data sistem"
                            else -> "Selisih ${formatSignedUnits(variance)} unit · ${formatSignedRupiah(varianceValueIdr)}"
                        },
                        style = MaterialTheme.typography.labelMedium,
                        fontWeight = FontWeight.SemiBold,
                        color = badgeColor,
                    )
                }
            } else {
                Text(
                    "HPP satuan ${rupiah(product.cost)}",
                    style = MaterialTheme.typography.labelSmall,
                    color = scheme.onSurfaceVariant,
                    modifier = Modifier.weight(1f),
                )
            }

            if (physicalCount != systemOnHand) {
                FilledTonalButton(
                    onClick = { onRawInputChange(systemOnHand.toString()) },
                    shape = RoundedCornerShape(12.dp),
                    contentPadding = PaddingValues(horizontal = 10.dp),
                    colors = ButtonDefaults.filledTonalButtonColors(
                        containerColor = scheme.primary.copy(alpha = 0.12f),
                        contentColor = scheme.primary,
                    ),
                    modifier = Modifier
                        .heightIn(min = 48.dp)
                        .testTag("audit_match_btn_${product.sku}"),
                ) {
                    Icon(Icons.Rounded.Check, contentDescription = null, modifier = Modifier.size(16.dp))
                    Spacer(Modifier.width(4.dp))
                    Text("Cocokkan")
                }
            }

            TextButton(
                onClick = { showNoteField = !showNoteField },
                contentPadding = PaddingValues(horizontal = 10.dp),
                modifier = Modifier.heightIn(min = 48.dp),
            ) {
                Icon(Icons.Rounded.EditNote, contentDescription = null, modifier = Modifier.size(18.dp))
                Spacer(Modifier.width(4.dp))
                Text(if (showNoteField) "Tutup" else "Catatan")
            }
        }

        AnimatedVisibility(
            visible = showNoteField,
            enter = expandVertically(tween(200)) + fadeIn(),
            exit = shrinkVertically(tween(150)) + fadeOut(),
        ) {
            OutlinedTextField(
                value = note,
                onValueChange = onNoteChange,
                label = { Text("Catatan selisih SKU") },
                placeholder = { Text("Misal: Barang rusak, salah rak, retur belum input") },
                singleLine = true,
                shape = RoundedCornerShape(12.dp),
                modifier = Modifier
                    .fillMaxWidth()
                    .testTag("audit_note_input_${product.sku}"),
            )
        }
    }
}

@Composable
private fun AuditHistoryRowCard(
    session: StockAuditSession,
    onClick: () -> Unit,
) {
    val scheme = MaterialTheme.colorScheme
    val success = successColor()
    val warning = warningColor()

    AppCard(
        modifier = Modifier
            .fillMaxWidth()
            .clip(CardShape)
            .clickable(onClick = onClick)
            .testTag("audit_history_card_${session.id}"),
        spacing = 6.dp,
    ) {
        Row(
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(10.dp),
        ) {
            Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(3.dp)) {
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(6.dp),
                ) {
                    Text(
                        session.warehouseName,
                        style = MaterialTheme.typography.titleSmall,
                        fontWeight = FontWeight.Bold,
                    )
                    PillBadge(
                        label = if (session.appliedToSystem) "Disinkronkan" else "Arsip",
                        tint = if (session.appliedToSystem) scheme.primary else scheme.onSurfaceVariant,
                        container = if (session.appliedToSystem) scheme.primaryContainer else scheme.surfaceVariant,
                    )
                }
                Text(
                    "${dateTime(session.auditedAt)} · ${session.auditorNote}",
                    style = MaterialTheme.typography.bodySmall,
                    color = scheme.onSurfaceVariant,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis,
                )
            }
            Icon(
                Icons.AutoMirrored.Rounded.KeyboardArrowRight,
                contentDescription = "Lihat detail audit ${session.warehouseName}",
                tint = scheme.onSurfaceVariant,
            )
        }
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .background(scheme.surfaceVariant, RoundedCornerShape(12.dp))
                .padding(horizontal = 10.dp, vertical = 7.dp),
            horizontalArrangement = Arrangement.SpaceBetween,
        ) {
            Text(
                "${session.totalSkusChecked} SKU · ${session.matchedCount} cocok",
                style = MaterialTheme.typography.labelSmall,
                color = success,
                fontWeight = FontWeight.SemiBold,
            )
            Text(
                "${session.discrepancyCount} selisih (${formatSignedUnits(session.netVarianceUnits)})",
                style = MaterialTheme.typography.labelSmall,
                color = if (session.discrepancyCount == 0) success else warning,
                fontWeight = FontWeight.SemiBold,
            )
            Text(
                formatSignedRupiah(session.netVarianceValueIdr),
                style = MaterialTheme.typography.labelSmall,
                color = if (session.netVarianceValueIdr < 0L) scheme.error else scheme.onSurface,
                fontWeight = FontWeight.Bold,
            )
        }
    }
}
