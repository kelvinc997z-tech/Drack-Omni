package com.example.ui.components

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.CheckCircle
import androidx.compose.material.icons.rounded.Download
import androidx.compose.material.icons.rounded.FactCheck
import androidx.compose.material.icons.rounded.WarningAmber
import androidx.compose.material3.Button
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.rememberModalBottomSheetState
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import com.example.data.StockAuditEntry
import com.example.data.StockAuditSession

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun StockAuditDetailSheet(
    session: StockAuditSession,
    onExportCsv: (StockAuditSession) -> Unit,
    onDismiss: () -> Unit,
) {
    val sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true)
    val scheme = MaterialTheme.colorScheme
    val success = successColor()
    val warning = warningColor()

    ModalBottomSheet(
        onDismissRequest = onDismiss,
        sheetState = sheetState,
        containerColor = scheme.surface,
        shape = RoundedCornerShape(topStart = 28.dp, topEnd = 28.dp),
    ) {
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .navigationBarsPadding()
                .padding(horizontal = 20.dp)
                .padding(bottom = 20.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp),
        ) {
            Row(
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(12.dp),
            ) {
                IconBubble(Icons.Rounded.FactCheck, size = 44.dp)
                Column(Modifier.weight(1f)) {
                    Text(
                        "Hasil Audit · ${session.warehouseName}",
                        style = MaterialTheme.typography.titleMedium,
                        fontWeight = FontWeight.Bold,
                    )
                    Text(
                        "${dateTime(session.auditedAt)} · ${session.totalSkusChecked} SKU diperiksa",
                        style = MaterialTheme.typography.bodySmall,
                        color = scheme.onSurfaceVariant,
                    )
                }
                PillBadge(
                    label = if (session.appliedToSystem) "Disinkronkan" else "Arsip Audit",
                    tint = if (session.appliedToSystem) scheme.primary else scheme.onSurfaceVariant,
                    container = if (session.appliedToSystem) scheme.primaryContainer else scheme.surfaceVariant,
                )
            }

            if (session.auditorNote.isNotBlank()) {
                Text(
                    "Catatan: ${session.auditorNote}",
                    style = MaterialTheme.typography.bodySmall,
                    color = scheme.onSurfaceVariant,
                    modifier = Modifier
                        .fillMaxWidth()
                        .background(scheme.surfaceVariant, RoundedCornerShape(12.dp))
                        .padding(horizontal = 12.dp, vertical = 8.dp),
                )
            }

            Row(
                horizontalArrangement = Arrangement.spacedBy(8.dp),
                modifier = Modifier.fillMaxWidth(),
            ) {
                AuditSummaryMiniTile(
                    label = "Cocok",
                    value = number(session.matchedCount),
                    color = success,
                    modifier = Modifier.weight(1f),
                )
                AuditSummaryMiniTile(
                    label = "Selisih SKU",
                    value = number(session.discrepancyCount),
                    color = if (session.discrepancyCount == 0) success else warning,
                    modifier = Modifier.weight(1f),
                )
                AuditSummaryMiniTile(
                    label = "Net Selisih",
                    value = formatSignedUnits(session.netVarianceUnits),
                    color = when {
                        session.netVarianceUnits == 0 -> success
                        session.netVarianceUnits > 0 -> scheme.primary
                        else -> scheme.error
                    },
                    modifier = Modifier.weight(1f),
                )
            }

            val valueDeltaLabel = formatSignedRupiah(session.netVarianceValueIdr)
            Surface(
                color = scheme.surfaceVariant,
                shape = RoundedCornerShape(14.dp),
                modifier = Modifier.fillMaxWidth(),
            ) {
                Row(
                    modifier = Modifier.padding(horizontal = 14.dp, vertical = 10.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.SpaceBetween,
                ) {
                    Text(
                        "Dampak nilai persediaan (HPP)",
                        style = MaterialTheme.typography.labelMedium,
                        color = scheme.onSurfaceVariant,
                    )
                    Text(
                        valueDeltaLabel,
                        style = MaterialTheme.typography.titleSmall,
                        fontWeight = FontWeight.Bold,
                        color = when {
                            session.netVarianceValueIdr > 0L -> success
                            session.netVarianceValueIdr < 0L -> scheme.error
                            else -> scheme.onSurface
                        },
                    )
                }
            }

            Text(
                "Perbandingan Fisik vs Sistem (${session.entries.size} SKU)",
                style = MaterialTheme.typography.labelLarge,
                fontWeight = FontWeight.SemiBold,
                color = scheme.onSurface,
            )

            LazyColumn(
                modifier = Modifier
                    .fillMaxWidth()
                    .heightIn(max = 340.dp),
                verticalArrangement = Arrangement.spacedBy(8.dp),
            ) {
                val sortedEntries = session.entries.sortedByDescending { kotlin.math.abs(it.varianceUnits) }
                items(sortedEntries, key = { it.sku }) { entry ->
                    AuditDetailEntryRow(entry)
                }
            }

            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(10.dp),
            ) {
                OutlinedButton(
                    onClick = { onExportCsv(session) },
                    shape = RoundedCornerShape(14.dp),
                    contentPadding = PaddingValues(horizontal = 14.dp),
                    modifier = Modifier
                        .weight(1f)
                        .heightIn(min = 48.dp)
                        .testTag("audit_detail_export_csv_button"),
                ) {
                    Icon(Icons.Rounded.Download, contentDescription = null, modifier = Modifier.size(18.dp))
                    Spacer(Modifier.width(6.dp))
                    Text("Ekspor CSV")
                }
                Button(
                    onClick = onDismiss,
                    shape = RoundedCornerShape(14.dp),
                    modifier = Modifier
                        .weight(1f)
                        .heightIn(min = 48.dp),
                ) {
                    Text("Tutup")
                }
            }
        }
    }
}

@Composable
private fun AuditSummaryMiniTile(
    label: String,
    value: String,
    color: androidx.compose.ui.graphics.Color,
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
private fun AuditDetailEntryRow(entry: StockAuditEntry) {
    val scheme = MaterialTheme.colorScheme
    val success = successColor()
    val warning = warningColor()
    val varianceColor = when {
        entry.varianceUnits > 0 -> scheme.primary
        entry.varianceUnits < 0 -> scheme.error
        else -> success
    }

    Surface(
        shape = RoundedCornerShape(14.dp),
        color = scheme.surface,
        border = BorderStroke(0.5.dp, scheme.outlineVariant),
        modifier = Modifier.fillMaxWidth(),
    ) {
        Column(
            modifier = Modifier.padding(12.dp),
            verticalArrangement = Arrangement.spacedBy(6.dp),
        ) {
            Row(
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(8.dp),
            ) {
                Icon(
                    if (entry.varianceUnits == 0) Icons.Rounded.CheckCircle else Icons.Rounded.WarningAmber,
                    contentDescription = null,
                    tint = if (entry.varianceUnits == 0) success else warning,
                    modifier = Modifier.size(18.dp),
                )
                Column(Modifier.weight(1f)) {
                    Text(
                        entry.productName,
                        style = MaterialTheme.typography.labelLarge,
                        fontWeight = FontWeight.SemiBold,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis,
                    )
                    CodeText(entry.sku)
                }
                Text(
                    formatVarianceBadge(entry.varianceUnits),
                    style = MaterialTheme.typography.labelSmall,
                    fontWeight = FontWeight.Bold,
                    color = varianceColor,
                    modifier = Modifier
                        .clip(RoundedCornerShape(8.dp))
                        .background(varianceColor.copy(alpha = 0.12f))
                        .padding(horizontal = 8.dp, vertical = 4.dp),
                )
            }
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
            ) {
                Text(
                    "Sistem: ${number(entry.systemOnHand)}",
                    style = MaterialTheme.typography.bodySmall,
                    color = scheme.onSurfaceVariant,
                )
                Text(
                    "Fisik: ${number(entry.physicalCount)}",
                    style = MaterialTheme.typography.bodySmall,
                    fontWeight = FontWeight.SemiBold,
                    color = scheme.onSurface,
                )
                Text(
                    formatSignedRupiah(entry.varianceValueIdr),
                    style = MaterialTheme.typography.bodySmall,
                    fontWeight = FontWeight.Medium,
                    color = varianceColor,
                )
            }
            if (entry.note.isNotBlank()) {
                Text(
                    "Catatan: ${entry.note}",
                    style = MaterialTheme.typography.labelSmall,
                    color = scheme.onSurfaceVariant,
                )
            }
        }
    }
}

internal fun formatSignedUnits(delta: Int): String = when {
    delta > 0 -> "+${number(delta)}"
    delta < 0 -> "${number(delta)}"
    else -> "0"
}

internal fun formatVarianceBadge(delta: Int): String = when {
    delta > 0 -> "+${number(delta)} lebih"
    delta < 0 -> "${number(delta)} kurang"
    else -> "Cocok (0)"
}

internal fun formatSignedRupiah(amount: Long): String = when {
    amount > 0L -> "+${rupiah(amount)}"
    amount < 0L -> "-${rupiah(kotlin.math.abs(amount))}"
    else -> rupiah(0L)
}
