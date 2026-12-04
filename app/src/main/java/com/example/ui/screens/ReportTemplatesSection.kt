package com.example.ui.screens

import androidx.compose.foundation.BorderStroke
import com.example.ui.components.ControlShape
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
import androidx.compose.material.icons.rounded.Check
import androidx.compose.material.icons.rounded.Close
import androidx.compose.material.icons.rounded.DateRange
import androidx.compose.material.icons.rounded.FilterList
import androidx.compose.material.icons.rounded.KeyboardArrowDown
import androidx.compose.material.icons.rounded.KeyboardArrowUp
import androidx.compose.material.icons.rounded.RestartAlt
import androidx.compose.material.icons.rounded.Warehouse
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.DatePickerDialog
import androidx.compose.material3.DateRangePicker
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.DropdownMenuItem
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
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import com.example.data.ErpState
import com.example.data.OrderStatus
import com.example.data.ReportDatePreset
import com.example.data.ReportTemplate
import com.example.data.Store
import com.example.data.Warehouse
import com.example.ui.components.AppCard
import com.example.ui.components.IconBubble
import com.example.ui.components.rupiah
import java.text.SimpleDateFormat
import java.util.Calendar
import java.util.Date
import java.util.Locale
import java.util.TimeZone

private val shortRangeFmt = SimpleDateFormat("dd MMM yy", Locale.forLanguageTag("id-ID"))
private val dayMonthFmt = SimpleDateFormat("dd MMM", Locale.forLanguageTag("id-ID"))
private val monthYearFmt = SimpleDateFormat("MMM yyyy", Locale.forLanguageTag("id-ID"))

private data class ResolvedDateRange(
    val startMs: Long,
    val endMs: Long,
    val summaryLabel: String,
    val formattedBounds: String,
)

private fun resolveReportDateRange(
    datePreset: ReportDatePreset,
    customStartMs: Long?,
    customEndMs: Long?,
    now: Long = System.currentTimeMillis(),
): ResolvedDateRange {
    val dayMs = 24L * 3600 * 1000
    val todayStart = Calendar.getInstance().apply {
        timeInMillis = now
        set(Calendar.HOUR_OF_DAY, 0)
        set(Calendar.MINUTE, 0)
        set(Calendar.SECOND, 0)
        set(Calendar.MILLISECOND, 0)
    }.timeInMillis

    return when (datePreset) {
        ReportDatePreset.TODAY -> {
            val formatted = shortRangeFmt.format(Date(todayStart))
            ResolvedDateRange(todayStart, now, "Hari Ini", "$formatted – Hari ini")
        }
        ReportDatePreset.THIS_MONTH -> {
            val start = Calendar.getInstance().apply {
                timeInMillis = now
                set(Calendar.DAY_OF_MONTH, 1)
                set(Calendar.HOUR_OF_DAY, 0)
                set(Calendar.MINUTE, 0)
                set(Calendar.SECOND, 0)
                set(Calendar.MILLISECOND, 0)
            }.timeInMillis
            ResolvedDateRange(
                startMs = start,
                endMs = now,
                summaryLabel = "Bulan ini",
                formattedBounds = "${shortRangeFmt.format(Date(start))} – ${shortRangeFmt.format(Date(now))}",
            )
        }
        ReportDatePreset.LAST_MONTH -> {
            val cal = Calendar.getInstance().apply {
                timeInMillis = now
                add(Calendar.MONTH, -1)
                set(Calendar.DAY_OF_MONTH, 1)
                set(Calendar.HOUR_OF_DAY, 0)
                set(Calendar.MINUTE, 0)
                set(Calendar.SECOND, 0)
                set(Calendar.MILLISECOND, 0)
            }
            val start = cal.timeInMillis
            cal.set(Calendar.DAY_OF_MONTH, cal.getActualMaximum(Calendar.DAY_OF_MONTH))
            cal.set(Calendar.HOUR_OF_DAY, 23)
            cal.set(Calendar.MINUTE, 59)
            cal.set(Calendar.SECOND, 59)
            cal.set(Calendar.MILLISECOND, 999)
            val end = cal.timeInMillis
            ResolvedDateRange(
                startMs = start,
                endMs = end,
                summaryLabel = "Bulan lalu (${monthYearFmt.format(Date(start))})",
                formattedBounds = "${shortRangeFmt.format(Date(start))} – ${shortRangeFmt.format(Date(end))}",
            )
        }
        ReportDatePreset.THIS_YEAR -> {
            val cal = Calendar.getInstance().apply {
                timeInMillis = now
                set(Calendar.MONTH, Calendar.JANUARY)
                set(Calendar.DAY_OF_MONTH, 1)
                set(Calendar.HOUR_OF_DAY, 0)
                set(Calendar.MINUTE, 0)
                set(Calendar.SECOND, 0)
                set(Calendar.MILLISECOND, 0)
            }
            val start = cal.timeInMillis
            ResolvedDateRange(
                startMs = start,
                endMs = now,
                summaryLabel = "Tahun ini (${cal.get(Calendar.YEAR)})",
                formattedBounds = "${shortRangeFmt.format(Date(start))} – ${shortRangeFmt.format(Date(now))}",
            )
        }
        ReportDatePreset.CUSTOM -> {
            val s = customStartMs ?: (todayStart - 29 * dayMs)
            val e = (customEndMs?.plus(dayMs - 1)) ?: now
            val formatted = "${shortRangeFmt.format(Date(s))} – ${shortRangeFmt.format(Date(e))}"
            ResolvedDateRange(s, e, formatted, formatted)
        }
        else -> {
            val days = datePreset.daysBack ?: 30
            val s = now - days.toLong() * dayMs
            ResolvedDateRange(
                startMs = s,
                endMs = now,
                summaryLabel = "$days Hari Terakhir",
                formattedBounds = "${shortRangeFmt.format(Date(s))} – ${shortRangeFmt.format(Date(now))}",
            )
        }
    }
}

private fun toUtcPickerDayMillis(localMillis: Long): Long {
    val local = Calendar.getInstance().apply { timeInMillis = localMillis }
    val utc = Calendar.getInstance(TimeZone.getTimeZone("UTC")).apply {
        clear()
        set(local.get(Calendar.YEAR), local.get(Calendar.MONTH), local.get(Calendar.DAY_OF_MONTH))
    }
    return utc.timeInMillis
}

private fun fromUtcPickerDayMillis(utcMillis: Long): Long {
    val utc = Calendar.getInstance(TimeZone.getTimeZone("UTC")).apply { timeInMillis = utcMillis }
    val local = Calendar.getInstance().apply {
        clear()
        set(utc.get(Calendar.YEAR), utc.get(Calendar.MONTH), utc.get(Calendar.DAY_OF_MONTH), 0, 0, 0)
        set(Calendar.MILLISECOND, 0)
    }
    return local.timeInMillis
}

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
    selectedWarehouseId: String? = null,
): FilteredReportSummary {
    val resolved = resolveReportDateRange(
        datePreset = datePreset,
        customStartMs = customStartMs,
        customEndMs = customEndMs,
    )
    val rangeStart = resolved.startMs
    val rangeEnd = resolved.endMs
    val rangeLabel = resolved.summaryLabel

    val productBySku = state.products.associateBy { it.sku }
    val validOrders = state.orders.filter {
        it.createdAt in rangeStart..rangeEnd &&
            it.status != OrderStatus.CANCELLED &&
            it.status != OrderStatus.UNPAID &&
            (selectedWarehouseId == null || it.warehouseId == selectedWarehouseId)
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
    warehouses: List<Warehouse>,
    selectedPreset: ReportDatePreset,
    customStartMs: Long?,
    customEndMs: Long?,
    selectedCategories: Set<String>,
    selectedWarehouseId: String?,
    onApplyTemplate: (ReportTemplate) -> Unit,
    onDeleteTemplate: (ReportTemplate) -> Unit,
    onSelectPreset: (ReportDatePreset) -> Unit,
    onCustomRangePicked: (Long, Long) -> Unit,
    onToggleCategory: (String?) -> Unit,
    onSelectWarehouse: (String?) -> Unit,
    onSaveTemplate: (String) -> Unit,
    onResetFilters: () -> Unit,
) {
    val scheme = MaterialTheme.colorScheme
    var showSaveDialog by remember { mutableStateOf(false) }
    var showDatePicker by remember { mutableStateOf(false) }
    val warehousesById = remember(warehouses) { warehouses.associateBy { it.id } }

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
                    "Filter gudang, kategori & rentang tanggal atau simpan jadi template",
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
                        val whName = tpl.warehouseId?.let { warehousesById[it]?.name }
                        val subLabel = buildString {
                            append(tpl.datePreset.label)
                            if (whName != null) append(" · $whName")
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

        // Date Range Input + "Rentang Preset" Dropdown + Quick Day Chips
        val activeRange = remember(selectedPreset, customStartMs, customEndMs) {
            resolveReportDateRange(selectedPreset, customStartMs, customEndMs)
        }
        Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                Icon(Icons.Rounded.DateRange, contentDescription = null, tint = scheme.primary, modifier = Modifier.size(16.dp))
                Text("Rentang Tanggal", style = MaterialTheme.typography.labelMedium, fontWeight = FontWeight.SemiBold)
            }
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(8.dp),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                val isCustomActive = selectedPreset == ReportDatePreset.CUSTOM
                Surface(
                    shape = RoundedCornerShape(14.dp),
                    color = if (isCustomActive) scheme.primaryContainer.copy(alpha = 0.72f) else scheme.surfaceVariant.copy(alpha = 0.65f),
                    border = BorderStroke(
                        width = if (isCustomActive) 1.dp else 0.5.dp,
                        color = if (isCustomActive) scheme.primary else scheme.outlineVariant,
                    ),
                    modifier = Modifier
                        .weight(1.15f)
                        .heightIn(min = 52.dp)
                        .clip(RoundedCornerShape(14.dp))
                        .clickable(
                            role = Role.Button,
                            onClickLabel = "Pilih rentang tanggal kustom",
                            onClick = { showDatePicker = true },
                        )
                        .semantics { contentDescription = "Input tanggal laporan: ${activeRange.formattedBounds}" }
                        .testTag("report_date_range_input"),
                ) {
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .padding(horizontal = 12.dp, vertical = 8.dp),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(8.dp),
                    ) {
                        Icon(
                            Icons.Rounded.DateRange,
                            contentDescription = null,
                            tint = if (isCustomActive) scheme.primary else scheme.onSurfaceVariant,
                            modifier = Modifier.size(18.dp),
                        )
                        Column(Modifier.weight(1f)) {
                            Text(
                                "Input Tanggal",
                                style = MaterialTheme.typography.labelSmall,
                                color = scheme.onSurfaceVariant,
                                maxLines = 1,
                                overflow = TextOverflow.Ellipsis,
                            )
                            Text(
                                activeRange.formattedBounds,
                                style = MaterialTheme.typography.labelLarge,
                                fontWeight = FontWeight.SemiBold,
                                color = if (isCustomActive) scheme.onPrimaryContainer else scheme.onSurface,
                                maxLines = 1,
                                overflow = TextOverflow.Ellipsis,
                            )
                        }
                    }
                }

                Box(modifier = Modifier.weight(0.85f)) {
                    RangePresetDropdown(
                        selectedPreset = selectedPreset,
                        onSelectPreset = onSelectPreset,
                    )
                }
            }
            val quickDayPresets = remember {
                listOf(
                    ReportDatePreset.TODAY,
                    ReportDatePreset.LAST_7_DAYS,
                    ReportDatePreset.LAST_14_DAYS,
                    ReportDatePreset.LAST_30_DAYS,
                    ReportDatePreset.LAST_90_DAYS,
                )
            }
            FlowRow(
                horizontalArrangement = Arrangement.spacedBy(6.dp),
                verticalArrangement = Arrangement.spacedBy(4.dp),
            ) {
                quickDayPresets.forEach { preset ->
                    val chosen = selectedPreset == preset
                    FilterChip(
                        selected = chosen,
                        onClick = { onSelectPreset(preset) },
                        label = { Text(preset.label) },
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

        // Warehouse Location Dropdown Filter
        if (warehouses.isNotEmpty()) {
            WarehouseFilterDropdown(
                warehouses = warehouses,
                selectedWarehouseId = selectedWarehouseId,
                onSelectWarehouse = onSelectWarehouse,
            )
        }

        val isModified = selectedPreset != ReportDatePreset.LAST_30_DAYS ||
            selectedCategories.isNotEmpty() ||
            selectedWarehouseId != null
        Row(
            horizontalArrangement = Arrangement.spacedBy(8.dp),
            modifier = Modifier.fillMaxWidth(),
        ) {
            if (isModified) {
                OutlinedButton(
                    shape = ControlShape,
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
                shape = ControlShape,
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
        val selectedWarehouse = selectedWarehouseId?.let { warehousesById[it] }
        SaveReportTemplateDialog(
            selectedPreset = selectedPreset,
            customStartMs = customStartMs,
            customEndMs = customEndMs,
            selectedCategories = selectedCategories,
            selectedWarehouse = selectedWarehouse,
            onDismiss = { showSaveDialog = false },
            onConfirm = { templateName ->
                showSaveDialog = false
                onSaveTemplate(templateName)
            },
        )
    }

    if (showDatePicker) {
        val currentBounds = resolveReportDateRange(selectedPreset, customStartMs, customEndMs)
        val initialStartUtc = toUtcPickerDayMillis(
            if (selectedPreset == ReportDatePreset.CUSTOM && customStartMs != null) customStartMs else currentBounds.startMs
        )
        val initialEndUtc = toUtcPickerDayMillis(
            if (selectedPreset == ReportDatePreset.CUSTOM && customEndMs != null) customEndMs else currentBounds.endMs
        )
        val pickerState = rememberDateRangePickerState(
            initialSelectedStartDateMillis = initialStartUtc,
            initialSelectedEndDateMillis = initialEndUtc,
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
                            val localStart = fromUtcPickerDayMillis(minOf(s, e))
                            val localEnd = fromUtcPickerDayMillis(maxOf(s, e))
                            onCustomRangePicked(localStart, localEnd)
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
private fun RangePresetDropdown(
    selectedPreset: ReportDatePreset,
    onSelectPreset: (ReportDatePreset) -> Unit,
) {
    val scheme = MaterialTheme.colorScheme
    var expanded by remember { mutableStateOf(false) }
    val presetOptions = remember {
        listOf(
            ReportDatePreset.THIS_MONTH,
            ReportDatePreset.LAST_MONTH,
            ReportDatePreset.THIS_YEAR,
        )
    }
    val activeCalendarPreset = selectedPreset.takeIf { it in presetOptions }
    val displayLabel = activeCalendarPreset?.label ?: "Pilih preset"

    Box(modifier = Modifier.fillMaxWidth()) {
        Surface(
            shape = RoundedCornerShape(14.dp),
            color = if (activeCalendarPreset != null) scheme.primaryContainer.copy(alpha = 0.72f) else scheme.surfaceVariant.copy(alpha = 0.65f),
            border = BorderStroke(
                width = if (activeCalendarPreset != null || expanded) 1.dp else 0.5.dp,
                color = if (activeCalendarPreset != null || expanded) scheme.primary else scheme.outlineVariant,
            ),
            modifier = Modifier
                .fillMaxWidth()
                .heightIn(min = 52.dp)
                .clip(RoundedCornerShape(14.dp))
                .clickable(
                    role = Role.DropdownList,
                    onClickLabel = "Pilih rentang preset waktu",
                    onClick = { expanded = true },
                )
                .semantics { contentDescription = "Rentang Preset: $displayLabel" }
                .testTag("report_preset_dropdown"),
        ) {
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(horizontal = 12.dp, vertical = 8.dp),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(6.dp),
            ) {
                Column(Modifier.weight(1f)) {
                    Text(
                        "Rentang Preset",
                        style = MaterialTheme.typography.labelSmall,
                        color = scheme.onSurfaceVariant,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis,
                    )
                    Text(
                        displayLabel,
                        style = MaterialTheme.typography.labelLarge,
                        fontWeight = FontWeight.SemiBold,
                        color = if (activeCalendarPreset != null) scheme.onPrimaryContainer else scheme.onSurface,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis,
                    )
                }
                Icon(
                    if (expanded) Icons.Rounded.KeyboardArrowUp else Icons.Rounded.KeyboardArrowDown,
                    contentDescription = if (expanded) "Tutup rentang preset" else "Buka rentang preset",
                    tint = scheme.onSurfaceVariant,
                    modifier = Modifier.size(18.dp),
                )
            }
        }

        DropdownMenu(
            expanded = expanded,
            onDismissRequest = { expanded = false },
            containerColor = scheme.surface,
            modifier = Modifier.testTag("report_preset_dropdown_menu"),
        ) {
            presetOptions.forEach { preset ->
                val chosen = preset == selectedPreset
                val bounds = resolveReportDateRange(preset, null, null)
                val rangePreview = "${dayMonthFmt.format(Date(bounds.startMs))} – ${dayMonthFmt.format(Date(bounds.endMs))}"
                DropdownMenuItem(
                    text = {
                        Column {
                            Text(
                                preset.label,
                                fontWeight = if (chosen) FontWeight.SemiBold else FontWeight.Normal,
                            )
                            Text(
                                rangePreview,
                                style = MaterialTheme.typography.labelSmall,
                                color = scheme.onSurfaceVariant,
                            )
                        }
                    },
                    trailingIcon = {
                        if (chosen) {
                            Icon(Icons.Rounded.Check, contentDescription = "Terpilih", tint = scheme.primary)
                        }
                    },
                    onClick = {
                        onSelectPreset(preset)
                        expanded = false
                    },
                    modifier = Modifier.testTag("report_preset_option_${preset.name.lowercase()}"),
                )
            }
        }
    }
}

@Composable
private fun WarehouseFilterDropdown(
    warehouses: List<Warehouse>,
    selectedWarehouseId: String?,
    onSelectWarehouse: (String?) -> Unit,
) {
    val scheme = MaterialTheme.colorScheme
    var expanded by remember { mutableStateOf(false) }
    val selectedWarehouse = warehouses.firstOrNull { it.id == selectedWarehouseId }
    val selectedLabel = selectedWarehouse?.let { "${it.name} (${it.city})" }
        ?: "Semua Lokasi Gudang (${warehouses.size})"

    Column(verticalArrangement = Arrangement.spacedBy(6.dp), modifier = Modifier.fillMaxWidth()) {
        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp)) {
            Icon(Icons.Rounded.Warehouse, contentDescription = null, tint = scheme.primary, modifier = Modifier.size(16.dp))
            Text("Lokasi Gudang", style = MaterialTheme.typography.labelMedium, fontWeight = FontWeight.SemiBold)
        }
        Box(modifier = Modifier.fillMaxWidth()) {
            Surface(
                shape = RoundedCornerShape(14.dp),
                color = if (selectedWarehouse != null) scheme.primaryContainer.copy(alpha = 0.72f) else scheme.surfaceVariant.copy(alpha = 0.65f),
                border = BorderStroke(
                    width = if (selectedWarehouse != null || expanded) 1.dp else 0.5.dp,
                    color = if (selectedWarehouse != null || expanded) scheme.primary else scheme.outlineVariant,
                ),
                modifier = Modifier
                    .fillMaxWidth()
                    .heightIn(min = 48.dp)
                    .clip(RoundedCornerShape(14.dp))
                    .clickable(
                        role = Role.DropdownList,
                        onClickLabel = "Pilih filter lokasi gudang",
                        onClick = { expanded = true },
                    )
                    .semantics { contentDescription = "Filter lokasi gudang: $selectedLabel" }
                    .testTag("report_warehouse_dropdown"),
            ) {
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(horizontal = 14.dp, vertical = 12.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(10.dp),
                ) {
                    Icon(
                        Icons.Rounded.Warehouse,
                        contentDescription = null,
                        tint = if (selectedWarehouse != null) scheme.primary else scheme.onSurfaceVariant,
                        modifier = Modifier.size(18.dp),
                    )
                    Text(
                        selectedLabel,
                        style = MaterialTheme.typography.bodyMedium,
                        fontWeight = if (selectedWarehouse != null) FontWeight.SemiBold else FontWeight.Medium,
                        color = if (selectedWarehouse != null) scheme.onPrimaryContainer else scheme.onSurface,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis,
                        modifier = Modifier.weight(1f),
                    )
                    Icon(
                        if (expanded) Icons.Rounded.KeyboardArrowUp else Icons.Rounded.KeyboardArrowDown,
                        contentDescription = if (expanded) "Tutup daftar gudang" else "Buka daftar gudang",
                        tint = scheme.onSurfaceVariant,
                        modifier = Modifier.size(20.dp),
                    )
                }
            }

            DropdownMenu(
                expanded = expanded,
                onDismissRequest = { expanded = false },
                containerColor = scheme.surface,
                modifier = Modifier.testTag("report_warehouse_dropdown_menu"),
            ) {
                DropdownMenuItem(
                    text = {
                        Column {
                            Text(
                                "Semua Lokasi Gudang",
                                fontWeight = if (selectedWarehouseId == null) FontWeight.SemiBold else FontWeight.Normal,
                            )
                            Text(
                                "Gabungkan penjualan dari ${warehouses.size} gudang",
                                style = MaterialTheme.typography.labelSmall,
                                color = scheme.onSurfaceVariant,
                            )
                        }
                    },
                    leadingIcon = {
                        Icon(
                            Icons.Rounded.Warehouse,
                            contentDescription = null,
                            tint = if (selectedWarehouseId == null) scheme.primary else scheme.onSurfaceVariant,
                        )
                    },
                    trailingIcon = {
                        if (selectedWarehouseId == null) {
                            Icon(Icons.Rounded.Check, contentDescription = "Terpilih", tint = scheme.primary)
                        }
                    },
                    onClick = {
                        onSelectWarehouse(null)
                        expanded = false
                    },
                    modifier = Modifier.testTag("report_warehouse_option_all"),
                )
                HorizontalDivider(color = scheme.outlineVariant.copy(alpha = 0.6f))
                warehouses.forEach { warehouse ->
                    val chosen = warehouse.id == selectedWarehouseId
                    DropdownMenuItem(
                        text = {
                            Column {
                                Text(
                                    warehouse.name,
                                    fontWeight = if (chosen) FontWeight.SemiBold else FontWeight.Normal,
                                )
                                Text(
                                    warehouse.city,
                                    style = MaterialTheme.typography.labelSmall,
                                    color = scheme.onSurfaceVariant,
                                )
                            }
                        },
                        leadingIcon = {
                            Icon(
                                Icons.Rounded.Warehouse,
                                contentDescription = null,
                                tint = if (chosen) scheme.primary else scheme.onSurfaceVariant,
                            )
                        },
                        trailingIcon = {
                            if (chosen) {
                                Icon(Icons.Rounded.Check, contentDescription = "Terpilih", tint = scheme.primary)
                            }
                        },
                        onClick = {
                            onSelectWarehouse(warehouse.id)
                            expanded = false
                        },
                        modifier = Modifier.testTag("report_warehouse_option_${warehouse.id}"),
                    )
                }
            }
        }
    }
}

@Composable
private fun SaveReportTemplateDialog(
    selectedPreset: ReportDatePreset,
    customStartMs: Long?,
    customEndMs: Long?,
    selectedCategories: Set<String>,
    selectedWarehouse: Warehouse?,
    onDismiss: () -> Unit,
    onConfirm: (String) -> Unit,
) {
    val defaultSuggestion = buildString {
        if (selectedWarehouse != null) {
            append(selectedWarehouse.name)
            append(" · ")
        }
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
                    "Simpan filter gudang, periode & kategori saat ini agar dapat dipakai ulang dengan satu ketukan.",
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                )
                OutlinedTextField(
                    value = nameInput,
                    onValueChange = { nameInput = it; errorMsg = null },
                    label = { Text("Nama template") },
                    placeholder = { Text("Misal: Mingguan Gudang Utama") },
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
                val warehouseSummary = selectedWarehouse?.let { "${it.name} (${it.city})" } ?: "Semua Lokasi Gudang"
                Surface(
                    shape = RoundedCornerShape(12.dp),
                    color = MaterialTheme.colorScheme.surfaceVariant.copy(alpha = 0.6f),
                    modifier = Modifier.fillMaxWidth(),
                ) {
                    Column(Modifier.padding(10.dp), verticalArrangement = Arrangement.spacedBy(2.dp)) {
                        Text("Gudang: $warehouseSummary", style = MaterialTheme.typography.labelSmall)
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
                shape = ControlShape,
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
