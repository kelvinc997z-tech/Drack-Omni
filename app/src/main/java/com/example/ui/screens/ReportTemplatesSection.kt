package com.example.ui.screens

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.BookmarkAdd
import androidx.compose.material.icons.rounded.Bookmarks
import androidx.compose.material.icons.rounded.Close
import androidx.compose.material.icons.rounded.DateRange
import androidx.compose.material.icons.rounded.FilterList
import androidx.compose.material.icons.rounded.RestartAlt
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.DatePickerDialog
import androidx.compose.material3.DateRangePicker
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.FilterChip
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.rememberDateRangePickerState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import com.example.data.ErpState
import com.example.data.OrderStatus
import com.example.data.ReportDatePreset
import com.example.data.ReportTemplate
import com.example.data.Store
import com.example.ui.components.AppCard
import com.example.ui.components.IconBubble
import com.example.ui.components.rupiah
import java.text.SimpleDateFormat
import java.util.Calendar
import java.util.Date
import java.util.Locale

private val shortRangeFmt = SimpleDateFormat("dd MMM yy", Locale.forLanguageTag("id-ID"))

data class FilteredStoreMetrics(
    val store: Store,
    val revenue: Long,
    val orderCount: Int,
)

data class FilteredCategoryMetrics(
    val category: String,
    val revenue: Long,
    val units: Int,
)

data class FilteredReportSummary(
    val rangeLabel: String,
    val totalRevenue: Long,
    val estimatedProfit: Long,
    val totalOrders: Int,
    val totalUnits: Int,
    val perStore: List<FilteredStoreMetrics>,
    val perCategory: List<FilteredCategoryMetrics>,
)

fun computeFilteredReportSummary(
    state: ErpState,
    datePreset: ReportDatePreset,
    customStartMs: Long?,
    customEndMs: Long?,
    selectedCategories: Set<String>,
): FilteredReportSummary {
    val now = System.currentTimeMillis()
    val dayMs = 24L * 3600 * 1000
    val todayStart = Calendar.getInstance().apply {
        timeInMillis = now
        set(Calendar.HOUR_OF_DAY, 0)
        set(Calendar.MINUTE, 0)
        set(Calendar.SECOND, 0)
        set(Calendar.MILLISECOND, 0)
    }.timeInMillis

    val (rangeStart, rangeEnd, rangeLabel) = when (datePreset) {
        ReportDatePreset.TODAY -> Triple(todayStart, now, "Hari Ini")
        ReportDatePreset.CUSTOM -> {
            val s = customStartMs ?: (todayStart - 29 * dayMs)
            val e = (customEndMs?.plus(dayMs - 1)) ?: now
            Triple(s, e, "${shortRangeFmt.format(Date(s))} – ${shortRangeFmt.format(Date(e))}")
        }
        else -> {
            val days = datePreset.daysBack ?: 30
            Triple(now - days.toLong() * dayMs, now, "${days} Hari Terakhir")
        }
    }

    val productBySku = state.products.associateBy { it.sku }
    val validOrders = state.orders.filter {
        it.createdAt in rangeStart..rangeEnd &&
            it.status != OrderStatus.CANCELLED &&
            it.status != OrderStatus.UNPAID
    }

    val storeRev = mutableMapOf<String, Long>()
    val storeOrderIds = mutableMapOf<String, MutableSet<String>>()
    val catRev = mutableMapOf<String, Long>()
    val catUnits = mutableMapOf<String, Int>()

    var totalRevenue = 0L
    var totalCogs = 0L
    var totalUnits = 0
    val matchedOrderIds = mutableSetOf<String>()

    for (order in validOrders) {
        for (item in order.items) {
            val product = item.sku?.let { productBySku[it] }
            val category = product?.category ?: "Lainnya"
            if (selectedCategories.isNotEmpty() && category !in selectedCategories) continue

            val lineRev = item.price * item.qty
            val lineCogs = (product?.cost ?: 0L) * item.qty
            totalRevenue += lineRev
            totalCogs += lineCogs
            totalUnits += item.qty
            matchedOrderIds += order.id

            storeRev[order.storeId] = (storeRev[order.storeId] ?: 0L) + lineRev
            storeOrderIds.getOrPut(order.storeId) { mutableSetOf() }.add(order.id)
            catRev[category] = (catRev[category] ?: 0L) + lineRev
            catUnits[category] = (catUnits[category] ?: 0) + item.qty
        }
    }

    val estimatedFees = (totalRevenue * 0.08).toLong()
    val estimatedProfit = totalRevenue - totalCogs - estimatedFees

    val perStore = state.stores.map { shop ->
        FilteredStoreMetrics(
            store = shop,
            revenue = storeRev[shop.id] ?: 0L,
            orderCount = storeOrderIds[shop.id]?.size ?: 0,
        )
    }

    val perCategory = catRev.entries
        .map { (cat, rev) -> FilteredCategoryMetrics(cat, rev, catUnits[cat] ?: 0) }
        .sortedByDescending { it.revenue }

    return FilteredReportSummary(
        rangeLabel = rangeLabel,
        totalRevenue = totalRevenue,
        estimatedProfit = estimatedProfit,
        totalOrders = matchedOrderIds.size,
        totalUnits = totalUnits,
        perStore = perStore,
        perCategory = perCategory,
    )
}

@OptIn(ExperimentalLayoutApi::class, ExperimentalMaterial3Api::class)
@Composable
fun ReportTemplatesAndFiltersCard(
    templates: List<ReportTemplate>,
    activeTemplateId: String?,
    availableCategories: List<String>,
    selectedPreset: ReportDatePreset,
    customStartMs: Long?,
    customEndMs: Long?,
    selectedCategories: Set<String>,
    onApplyTemplate: (ReportTemplate) -> Unit,
    onDeleteTemplate: (ReportTemplate) -> Unit,
    onSelectPreset: (ReportDatePreset) -> Unit,
    onCustomRangePicked: (Long, Long) -> Unit,
    onToggleCategory: (String?) -> Unit,
    onSaveTemplate: (String) -> Unit,
    onResetFilters: () -> Unit,
) {
    val scheme = MaterialTheme.colorScheme
    var showSaveDialog by remember { mutableStateOf(false) }
    var showDatePicker by remember { mutableStateOf(false) }

    AppCard(
        modifier = Modifier
            .fillMaxWidth()
            .testTag("report_templates_card"),
        spacing = 12.dp,
    ) {
        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(10.dp)) {
            IconBubble(Icons.Rounded.Bookmarks)
            Column(Modifier.weight(1f)) {
                Text(
                    "Template & Filter Laporan",
                    style = MaterialTheme.typography.titleMedium,
                    fontWeight = FontWeight.SemiBold,
                )
                Text(
                    "Simpan kombinasi kategori & rentang tanggal untuk akses cepat",
                    style = MaterialTheme.typography.labelSmall,
                    color = scheme.onSurfaceVariant,
                )
            }
        }

        // Saved Templates Strip
        if (templates.isNotEmpty()) {
            Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                Text(
                    "Template Tersimpan (${templates.size})",
                    style = MaterialTheme.typography.labelMedium,
                    color = scheme.onSurfaceVariant,
                )
                FlowRow(
                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                    verticalArrangement = Arrangement.spacedBy(6.dp),
                ) {
                    templates.forEach { tpl ->
                        val active = tpl.id == activeTemplateId
                        val subLabel = buildString {
                            append(tpl.datePreset.label)
                            if (tpl.categories.isNotEmpty()) {
                                append(" · ${tpl.categories.size} kat")
                            }
                        }
                        Surface(
                            shape = RoundedCornerShape(14.dp),
                            color = if (active) scheme.primaryContainer else scheme.surfaceVariant.copy(alpha = 0.55f),
                            border = BorderStroke(1.dp, if (active) scheme.primary else scheme.outlineVariant),
                            modifier = Modifier
                                .heightIn(min = 48.dp)
                                .clip(RoundedCornerShape(14.dp))
                                .clickable { onApplyTemplate(tpl) }
                                .testTag("report_template_chip_${tpl.id}"),
                        ) {
                            Row(
                                Modifier.padding(start = 12.dp, end = 6.dp, top = 6.dp, bottom = 6.dp),
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(8.dp),
                            ) {
                                Column {
                                    Text(
                                        tpl.name,
                                        style = MaterialTheme.typography.labelMedium,
                                        fontWeight = FontWeight.SemiBold,
                                        color = if (active) scheme.onPrimaryContainer else scheme.onSurface,
                                        maxLines = 1,
                                        overflow = TextOverflow.Ellipsis,
                                    )
                                    Text(
                                        subLabel,
                                        style = MaterialTheme.typography.labelSmall,
                                        color = if (active) scheme.primary else scheme.onSurfaceVariant,
                                    )
                                }
                                Box(
                                    modifier = Modifier
                                        .size(32.dp)
                                        .clip(CircleShape)
                                        .clickable(onClickLabel = "Hapus template ${tpl.name}") {
                                            onDeleteTemplate(tpl)
                                        }
                                        .testTag("delete_report_template_${tpl.id}"),
                                    contentAlignment = Alignment.Center,
                                ) {
                                    Icon(
                                        Icons.Rounded.Close,
                                        contentDescription = "Hapus template",
                                        tint = scheme.onSurfaceVariant,
                                        modifier = Modifier.size(16.dp),
                                    )
                                }
                            }
                        }
                    }
                }
            }
            HorizontalDivider(color = scheme.outlineVariant)
        }

        // Date Range Filter Chips
        Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                Icon(Icons.Rounded.DateRange, contentDescription = null, tint = scheme.primary, modifier = Modifier.size(16.dp))
                Text("Rentang Tanggal", style = MaterialTheme.typography.labelMedium, fontWeight = FontWeight.SemiBold)
            }
            FlowRow(
                horizontalArrangement = Arrangement.spacedBy(6.dp),
                verticalArrangement = Arrangement.spacedBy(4.dp),
            ) {
                ReportDatePreset.entries.forEach { preset ->
                    val chosen = selectedPreset == preset
                    val label = if (preset == ReportDatePreset.CUSTOM && customStartMs != null && customEndMs != null) {
                        "${shortRangeFmt.format(Date(customStartMs))}–${shortRangeFmt.format(Date(customEndMs))}"
                    } else {
                        preset.label
                    }
                    FilterChip(
                        selected = chosen,
                        onClick = {
                            if (preset == ReportDatePreset.CUSTOM) {
                                showDatePicker = true
                            } else {
                                onSelectPreset(preset)
                            }
                        },
                        label = { Text(label) },
                        modifier = Modifier
                            .heightIn(min = 48.dp)
                            .testTag("report_date_chip_${preset.name.lowercase()}"),
                    )
                }
            }
        }

        // Category Filter Chips
        if (availableCategories.isNotEmpty()) {
            Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                    Icon(Icons.Rounded.FilterList, contentDescription = null, tint = scheme.primary, modifier = Modifier.size(16.dp))
                    Text("Kategori Produk", style = MaterialTheme.typography.labelMedium, fontWeight = FontWeight.SemiBold)
                }
                FlowRow(
                    horizontalArrangement = Arrangement.spacedBy(6.dp),
                    verticalArrangement = Arrangement.spacedBy(4.dp),
                ) {
                    FilterChip(
                        selected = selectedCategories.isEmpty(),
                        onClick = { onToggleCategory(null) },
                        label = { Text("Semua Kategori") },
                        modifier = Modifier
                            .heightIn(min = 48.dp)
                            .testTag("report_category_all_chip"),
                    )
                    availableCategories.forEach { cat ->
                        FilterChip(
                            selected = cat in selectedCategories,
                            onClick = { onToggleCategory(cat) },
                            label = { Text(cat) },
                            modifier = Modifier
                                .heightIn(min = 48.dp)
                                .testTag("report_category_chip_${cat.lowercase()}"),
                        )
                    }
                }
            }
        }

        val isModified = selectedPreset != ReportDatePreset.LAST_30_DAYS || selectedCategories.isNotEmpty()
        Row(
            horizontalArrangement = Arrangement.spacedBy(8.dp),
            modifier = Modifier.fillMaxWidth(),
        ) {
            if (isModified) {
                OutlinedButton(
                    onClick = onResetFilters,
                    contentPadding = PaddingValues(horizontal = 14.dp),
                    modifier = Modifier.heightIn(min = 48.dp),
                ) {
                    Icon(Icons.Rounded.RestartAlt, contentDescription = null, modifier = Modifier.size(18.dp))
                    Spacer(Modifier.width(6.dp))
                    Text("Reset")
                }
            }
            Button(
                onClick = { showSaveDialog = true },
                contentPadding = PaddingValues(horizontal = 16.dp),
                modifier = Modifier
                    .weight(1f)
                    .heightIn(min = 48.dp)
                    .testTag("save_report_template_button"),
            ) {
                Icon(Icons.Rounded.BookmarkAdd, contentDescription = null, modifier = Modifier.size(18.dp))
                Spacer(Modifier.width(8.dp))
                Text("Simpan sebagai Template")
            }
        }
    }

    if (showSaveDialog) {
        SaveReportTemplateDialog(
            selectedPreset = selectedPreset,
            customStartMs = customStartMs,
            customEndMs = customEndMs,
            selectedCategories = selectedCategories,
            onDismiss = { showSaveDialog = false },
            onConfirm = { templateName ->
                showSaveDialog = false
                onSaveTemplate(templateName)
            },
        )
    }

    if (showDatePicker) {
        val pickerState = rememberDateRangePickerState(
            initialSelectedStartDateMillis = customStartMs,
            initialSelectedEndDateMillis = customEndMs,
        )
        DatePickerDialog(
            onDismissRequest = { showDatePicker = false },
            confirmButton = {
                TextButton(
                    enabled = pickerState.selectedStartDateMillis != null && pickerState.selectedEndDateMillis != null,
                    onClick = {
                        val s = pickerState.selectedStartDateMillis
                        val e = pickerState.selectedEndDateMillis
                        if (s != null && e != null) {
                            onCustomRangePicked(minOf(s, e), maxOf(s, e))
                        }
                        showDatePicker = false
                    },
                ) {
                    Text("Terapkan")
                }
            },
            dismissButton = {
                TextButton(onClick = { showDatePicker = false }) {
                    Text("Batal")
                }
            },
        ) {
            DateRangePicker(
                state = pickerState,
                title = { Text("Pilih Rentang Tanggal Laporan", modifier = Modifier.padding(16.dp)) },
                modifier = Modifier.height(420.dp),
            )
        }
    }
}

@Composable
private fun SaveReportTemplateDialog(
    selectedPreset: ReportDatePreset,
    customStartMs: Long?,
    customEndMs: Long?,
    selectedCategories: Set<String>,
    onDismiss: () -> Unit,
    onConfirm: (String) -> Unit,
) {
    val defaultSuggestion = buildString {
        if (selectedCategories.isNotEmpty()) {
            append(selectedCategories.take(2).joinToString(" & "))
            append(" · ")
        } else {
            append("Semua Produk · ")
        }
        append(selectedPreset.label)
    }
    var nameInput by remember { mutableStateOf(defaultSuggestion) }
    var errorMsg by remember { mutableStateOf<String?>(null) }

    AlertDialog(
        onDismissRequest = onDismiss,
        title = { Text("Simpan Template Laporan") },
        text = {
            Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                Text(
                    "Simpan filter periode & kategori saat ini agar dapat dipakai ulang dengan satu ketukan.",
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                )
                OutlinedTextField(
                    value = nameInput,
                    onValueChange = { nameInput = it; errorMsg = null },
                    label = { Text("Nama template") },
                    placeholder = { Text("Misal: Mingguan Kaos & Aksesoris") },
                    singleLine = true,
                    shape = RoundedCornerShape(14.dp),
                    modifier = Modifier
                        .fillMaxWidth()
                        .testTag("report_template_name_input"),
                )
                val dateSummary = if (selectedPreset == ReportDatePreset.CUSTOM && customStartMs != null && customEndMs != null) {
                    "${shortRangeFmt.format(Date(customStartMs))} – ${shortRangeFmt.format(Date(customEndMs))}"
                } else {
                    selectedPreset.label
                }
                val catSummary = if (selectedCategories.isEmpty()) "Semua Kategori" else selectedCategories.joinToString(", ")
                Surface(
                    shape = RoundedCornerShape(12.dp),
                    color = MaterialTheme.colorScheme.surfaceVariant.copy(alpha = 0.6f),
                    modifier = Modifier.fillMaxWidth(),
                ) {
                    Column(Modifier.padding(10.dp), verticalArrangement = Arrangement.spacedBy(2.dp)) {
                        Text("Periode: $dateSummary", style = MaterialTheme.typography.labelSmall)
                        Text("Kategori: $catSummary", style = MaterialTheme.typography.labelSmall)
                    }
                }
                errorMsg?.let { err ->
                    Text(err, style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.error)
                }
            }
        },
        confirmButton = {
            Button(
                onClick = {
                    val trimmed = nameInput.trim()
                    if (trimmed.isEmpty()) {
                        errorMsg = "Nama template tidak boleh kosong."
                    } else {
                        onConfirm(trimmed)
                    }
                },
                modifier = Modifier.testTag("confirm_save_report_template_button"),
            ) {
                Text("Simpan Template")
            }
        },
        dismissButton = {
            TextButton(onClick = onDismiss) {
                Text("Batal")
            }
        },
    )
}

@Composable
fun CategoryBreakdownStrip(categories: List<FilteredCategoryMetrics>, totalRevenue: Long) {
    if (categories.isEmpty()) return
    val scheme = MaterialTheme.colorScheme
    Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
        Text(
            "Rincian per Kategori",
            style = MaterialTheme.typography.labelMedium,
            fontWeight = FontWeight.SemiBold,
            color = scheme.onSurfaceVariant,
        )
        categories.forEach { cat ->
            val pct = if (totalRevenue > 0) ((cat.revenue * 100.0) / totalRevenue).toInt() else 0
            Row(
                verticalAlignment = Alignment.CenterVertically,
                modifier = Modifier
                    .fillMaxWidth()
                    .background(scheme.surfaceVariant.copy(alpha = 0.45f), RoundedCornerShape(10.dp))
                    .padding(horizontal = 10.dp, vertical = 7.dp),
            ) {
                Text(
                    cat.category,
                    style = MaterialTheme.typography.labelMedium,
                    fontWeight = FontWeight.Medium,
                    modifier = Modifier.weight(1f),
                )
                Text(
                    "${rupiah(cat.revenue)} · ${cat.units} unit ($pct%)",
                    style = MaterialTheme.typography.labelSmall,
                    fontWeight = FontWeight.SemiBold,
                    color = scheme.primary,
                )
            }
        }
    }
}
