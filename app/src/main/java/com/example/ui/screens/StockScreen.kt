package com.example.ui.screens

import android.net.Uri
import androidx.activity.compose.BackHandler
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.animation.AnimatedContent
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.animateColorAsState
import androidx.compose.animation.core.FastOutSlowInEasing
import androidx.compose.animation.core.Spring
import androidx.compose.animation.core.animateIntAsState
import androidx.compose.animation.core.spring
import androidx.compose.animation.core.tween
import androidx.compose.animation.expandVertically
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.shrinkVertically
import androidx.compose.animation.slideInVertically
import androidx.compose.animation.slideOutVertically
import androidx.compose.animation.togetherWith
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
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.selection.selectable
import androidx.compose.foundation.selection.selectableGroup
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.Checklist
import androidx.compose.material.icons.rounded.Close
import androidx.compose.material.icons.rounded.DoneAll
import androidx.compose.material.icons.rounded.Download
import androidx.compose.material.icons.rounded.FactCheck
import androidx.compose.material.icons.rounded.Inventory2
import androidx.compose.material.icons.rounded.NotificationsActive
import androidx.compose.material.icons.rounded.Payments
import androidx.compose.material.icons.rounded.Search
import androidx.compose.material.icons.rounded.Sync
import androidx.compose.material.icons.rounded.Warehouse
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.FilledTonalButton
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateMapOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import com.example.data.ErpStore
import com.example.data.Product
import com.example.data.StockAuditSession
import com.example.ui.components.AdjustStockDialog
import com.example.ui.components.AppCard
import com.example.ui.components.BulkWarehouseDialog
import com.example.ui.components.CardShape
import com.example.ui.components.HeaderIconButton
import com.example.ui.components.LocalBottomBarInset
import com.example.ui.components.PillOption
import com.example.ui.components.ScreenHeader
import com.example.ui.components.SearchField
import com.example.ui.components.SegmentedPills
import com.example.ui.components.StatCard
import com.example.ui.components.StockAlertSubscribeSheet
import com.example.ui.components.StockAlertsOverviewSheet
import com.example.ui.components.StockAuditDetailSheet
import com.example.ui.components.StockProductCard
import com.example.ui.components.StockStatusFilter
import com.example.ui.components.isDarkTheme
import com.example.ui.components.number
import com.example.ui.components.rememberAnimatedLong
import com.example.ui.components.rupiah
import com.example.ui.components.successColor
import com.example.ui.components.warningColor
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext

@Composable
fun StockScreen(
    store: ErpStore,
    userEmailHint: String = "",
    onMessage: (String) -> Unit,
) {
    val s = store.state
    var activeTab by rememberSaveable { mutableIntStateOf(0) }
    var adjusting by remember { mutableStateOf<Product?>(null) }
    var alertingProduct by remember { mutableStateOf<Product?>(null) }
    var showAlertsOverview by rememberSaveable { mutableStateOf(false) }
    var selectionMode by rememberSaveable { mutableStateOf(false) }
    var selectedSkus by rememberSaveable { mutableStateOf(emptyList<String>()) }
    var showBulkWarehouseDialog by rememberSaveable { mutableStateOf(false) }

    // Periodic Stock Audit state
    var auditWarehouseId by rememberSaveable {
        mutableStateOf(s.warehouses.firstOrNull()?.id ?: "wh_jkt")
    }
    val auditInputsByKey = remember { mutableStateMapOf<String, String>() }
    val auditNotesByKey = remember { mutableStateMapOf<String, String>() }
    var auditorNote by rememberSaveable { mutableStateOf("") }
    var applyAuditToSystem by rememberSaveable { mutableStateOf(true) }
    var auditSearchQuery by rememberSaveable { mutableStateOf("") }
    var auditFilter by rememberSaveable { mutableStateOf(AuditFilterMode.ALL) }
    var viewingAuditSession by remember { mutableStateOf<StockAuditSession?>(null) }

    val totalUnits = s.stock.sumOf { it.onHand }
    val value = s.products.sumOf { p -> store.stockOf(p.sku).onHand * p.cost }
    val outOfSync = s.listings.count { it.sku != null && it.stock != store.pushQty(it.sku) }

    val animatedTotalUnits by animateIntAsState(
        targetValue = totalUnits,
        animationSpec = tween(durationMillis = 360, easing = FastOutSlowInEasing),
        label = "stock_total_units",
    )
    val animatedInventoryValue = rememberAnimatedLong(target = value, durationMillis = 380)
    val animatedOutOfSync by animateIntAsState(
        targetValue = outOfSync,
        animationSpec = tween(durationMillis = 360, easing = FastOutSlowInEasing),
        label = "stock_out_of_sync",
    )

    var searching by rememberSaveable { mutableStateOf(false) }
    var query by rememberSaveable { mutableStateOf("") }
    var statusFilter by rememberSaveable { mutableStateOf(StockStatusFilter.ALL) }
    val q = query.trim()

    val stockBySkuWarehouse = remember(s.stock) {
        s.stock.groupBy { it.sku }.mapValues { (_, entries) ->
            entries.associateBy { it.warehouseId }
        }
    }

    val queryMatchedProducts = remember(s.products, q) {
        if (q.isEmpty()) s.products
        else s.products.filter {
            it.name.contains(q, true) || it.sku.contains(q, true) || it.category.contains(q, true)
        }
    }

    val availableCount = queryMatchedProducts.count { store.stockOf(it.sku).available > s.lowStockThreshold }
    val lowCount = queryMatchedProducts.count {
        val avail = store.stockOf(it.sku).available
        avail in 1..s.lowStockThreshold
    }
    val outCount = queryMatchedProducts.count { store.stockOf(it.sku).available == 0 }

    val products = queryMatchedProducts.filter { p ->
        val avail = store.stockOf(p.sku).available
        when (statusFilter) {
            StockStatusFilter.ALL -> true
            StockStatusFilter.AVAILABLE -> avail > s.lowStockThreshold
            StockStatusFilter.LOW -> avail in 1..s.lowStockThreshold
            StockStatusFilter.OUT -> avail == 0
        }
    }

    val selectedSet = selectedSkus.toSet()
    val allShownSelected = products.isNotEmpty() && products.all { it.sku in selectedSet }
    val selectedProducts = s.products.filter { it.sku in selectedSet }
    val inSelectMode = activeTab == 0 && (selectionMode || selectedSkus.isNotEmpty())
    val warehouseById = remember(s.warehouses) { s.warehouses.associateBy { it.id } }

    BackHandler(enabled = inSelectMode) {
        selectionMode = false
        selectedSkus = emptyList()
    }

    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    var pendingExportSkus by rememberSaveable { mutableStateOf<List<String>?>(null) }
    var pendingAuditExportSession by remember { mutableStateOf<StockAuditSession?>(null) }

    val createCsvLauncher = rememberLauncherForActivityResult(
        contract = ActivityResultContracts.CreateDocument("text/csv")
    ) { uri: Uri? ->
        val skus = pendingExportSkus
        val auditSession = pendingAuditExportSession
        pendingExportSkus = null
        pendingAuditExportSession = null
        if (uri == null) return@rememberLauncherForActivityResult

        val csvContent: String?
        val successMessage: String?
        if (auditSession != null) {
            csvContent = store.exportStockAuditCsv(auditSession)
            successMessage = "Laporan audit ${auditSession.warehouseName} (${auditSession.entries.size} SKU) diekspor ke CSV"
        } else if (skus != null) {
            val exportProducts = s.products.filter { it.sku in skus }
            csvContent = store.exportInventoryCsv(exportProducts)
            successMessage = "Data stok (${exportProducts.size} SKU) berhasil diekspor ke CSV"
        } else {
            csvContent = null
            successMessage = null
        }
        if (csvContent == null || successMessage == null) return@rememberLauncherForActivityResult

        scope.launch {
            val result = withContext(Dispatchers.IO) {
                runCatching {
                    context.contentResolver.openOutputStream(uri)?.use { out ->
                        out.write(csvContent.toByteArray(Charsets.UTF_8))
                        out.flush()
                    } ?: error("Tidak dapat membuka file tujuan")
                }
            }
            if (result.isSuccess) {
                onMessage(successMessage)
            } else {
                onMessage("Gagal mengekspor CSV: ${result.exceptionOrNull()?.localizedMessage ?: "Kesalahan tidak diketahui"}")
            }
        }
    }

    val launchAuditCsvExport: (StockAuditSession) -> Unit = { session ->
        val stamp = SimpleDateFormat("yyyyMMdd_HHmm", Locale.US).format(Date())
        pendingExportSkus = null
        pendingAuditExportSession = session
        createCsvLauncher.launch("drack_omni_audit_${session.warehouseId}_$stamp.csv")
    }

    val isAuditDue = s.auditSchedule.enabled && s.auditSchedule.nextDueAt <= System.currentTimeMillis()
    val currentWarehouseInputs = s.products.associate { p ->
        p.sku to auditInputsByKey["$auditWarehouseId|${p.sku}"].orEmpty()
    }
    val currentWarehouseNotes = s.products.associate { p ->
        p.sku to auditNotesByKey["$auditWarehouseId|${p.sku}"].orEmpty()
    }

    val bottomClearance = if (activeTab == 0 && selectedProducts.isNotEmpty()) 104.dp else 24.dp

    Box(Modifier.fillMaxSize()) {
        LazyColumn(
            contentPadding = PaddingValues(
                start = 16.dp,
                end = 16.dp,
                top = 8.dp,
                bottom = bottomClearance + LocalBottomBarInset.current
            ),
            verticalArrangement = Arrangement.spacedBy(12.dp),
            modifier = Modifier.fillMaxSize(),
        ) {
            item(key = "stock_header") {
                val activeSubs = s.alertSubscriptions.count { it.enabled }
                Column(Modifier.fillMaxWidth()) {
                    ScreenHeader(
                        title = "Stok & Gudang",
                        subtitle = if (activeTab == 0) {
                            "Stok di marketplace = ${s.stockPushPercent}% × (fisik − dipesan). Pilih banyak SKU untuk ubah gudang default sekaligus."
                        } else {
                            "Audit stok berkala untuk mencocokkan opname fisik dengan stok sistem secara langsung."
                        },
                        actions = {
                            if (activeTab == 0) {
                                Box(Modifier.testTag("stock_toggle_select_mode_button")) {
                                    HeaderIconButton(
                                        Icons.Rounded.Checklist,
                                        contentDescription = if (inSelectMode) "Keluar mode pilih massal" else "Pilih SKU untuk ubah gudang massal",
                                        onClick = {
                                            if (inSelectMode) {
                                                selectionMode = false
                                                selectedSkus = emptyList()
                                            } else {
                                                selectionMode = true
                                            }
                                        },
                                        active = inSelectMode,
                                    )
                                }
                            }
                            HeaderIconButton(
                                Icons.Rounded.NotificationsActive,
                                contentDescription = "Kelola langganan alert stok Email & SMS",
                                onClick = { showAlertsOverview = true },
                                badge = activeSubs,
                                active = activeSubs > 0
                            )
                            if (activeTab == 0) {
                                HeaderIconButton(
                                    Icons.Rounded.Search,
                                    contentDescription = if (searching) "Tutup pencarian" else "Cari produk",
                                    onClick = { searching = !searching; if (!searching) query = "" },
                                    active = searching
                                )
                            }
                        }
                    )
                    AnimatedVisibility(
                        visible = activeTab == 0 && searching,
                        enter = expandVertically(
                            animationSpec = spring(
                                dampingRatio = Spring.DampingRatioNoBouncy,
                                stiffness = Spring.StiffnessMediumLow,
                            )
                        ) + fadeIn(tween(220)),
                        exit = shrinkVertically(
                            animationSpec = spring(
                                dampingRatio = Spring.DampingRatioNoBouncy,
                                stiffness = Spring.StiffnessMedium,
                            )
                        ) + fadeOut(tween(160)),
                    ) {
                        SearchField(
                            query,
                            { query = it },
                            "Nama produk, kategori, atau SKU",
                            modifier = Modifier.padding(top = 12.dp),
                        )
                    }
                    Spacer(Modifier.height(12.dp))
                    StockSectionTabs(
                        activeTab = activeTab,
                        auditDue = isAuditDue,
                        onSelectTab = { nextTab ->
                            activeTab = nextTab
                            if (nextTab != 0) {
                                selectionMode = false
                                selectedSkus = emptyList()
                            }
                        },
                    )
                }
            }

            if (activeTab == 1) {
                stockAuditContent(
                    store = store,
                    warehouses = s.warehouses,
                    selectedWarehouseId = auditWarehouseId,
                    onSelectWarehouse = { auditWarehouseId = it },
                    stockBySkuWarehouse = stockBySkuWarehouse,
                    physicalInputs = currentWarehouseInputs,
                    itemNotes = currentWarehouseNotes,
                    auditorNote = auditorNote,
                    onAuditorNoteChange = { auditorNote = it },
                    applyToSystem = applyAuditToSystem,
                    onToggleApplyToSystem = { applyAuditToSystem = it },
                    auditSearchQuery = auditSearchQuery,
                    onAuditSearchQueryChange = { auditSearchQuery = it },
                    auditFilter = auditFilter,
                    onAuditFilterChange = { auditFilter = it },
                    onSetPhysicalInput = { sku, raw ->
                        val key = "$auditWarehouseId|$sku"
                        if (raw.isEmpty()) auditInputsByKey.remove(key) else auditInputsByKey[key] = raw
                    },
                    onSetItemNote = { sku, note ->
                        val key = "$auditWarehouseId|$sku"
                        if (note.isEmpty()) auditNotesByKey.remove(key) else auditNotesByKey[key] = note
                    },
                    onFillRemainingFromSystem = {
                        var filled = 0
                        s.products.forEach { product ->
                            val key = "$auditWarehouseId|${product.sku}"
                            if (auditInputsByKey[key].isNullOrBlank()) {
                                val sysOnHand = stockBySkuWarehouse[product.sku]?.get(auditWarehouseId)?.onHand ?: 0
                                auditInputsByKey[key] = sysOnHand.toString()
                                filled++
                            }
                        }
                        if (filled > 0) {
                            onMessage("$filled SKU diisi sesuai jumlah sistem")
                        } else {
                            onMessage("Semua SKU di gudang ini sudah memiliki angka opname")
                        }
                    },
                    onResetAllCounts = {
                        s.products.forEach { product ->
                            val key = "$auditWarehouseId|${product.sku}"
                            auditInputsByKey.remove(key)
                            auditNotesByKey.remove(key)
                        }
                        onMessage("Input opname untuk gudang aktif direset")
                    },
                    onExportLiveCsv = launchAuditCsvExport,
                    onSubmitAudit = { entries ->
                        val res = store.submitStockAudit(
                            warehouseId = auditWarehouseId,
                            entries = entries,
                            auditorNote = auditorNote,
                            applyToSystem = applyAuditToSystem,
                        )
                        res.onSuccess { session ->
                            s.products.forEach { product ->
                                val key = "$auditWarehouseId|${product.sku}"
                                auditInputsByKey.remove(key)
                                auditNotesByKey.remove(key)
                            }
                            auditorNote = ""
                            val actionLabel = if (session.appliedToSystem) {
                                "disimpan & stok sistem disinkronkan"
                            } else {
                                "disimpan sebagai arsip laporan"
                            }
                            onMessage(
                                "Audit ${session.warehouseName} $actionLabel (${session.matchedCount} cocok, ${session.discrepancyCount} selisih)"
                            )
                        }.onFailure { err ->
                            onMessage(err.localizedMessage ?: "Gagal menyimpan audit stok")
                        }
                    },
                    onOpenHistorySession = { session ->
                        viewingAuditSession = session
                    },
                )
            } else {
                item(key = "stock_kpi_row") {
                    Row(horizontalArrangement = Arrangement.spacedBy(12.dp), modifier = Modifier.height(IntrinsicSize.Min)) {
                        StatCard("Total unit", number(animatedTotalUnits), Modifier.weight(1f).fillMaxHeight(), icon = Icons.Rounded.Inventory2)
                        StatCard("Nilai persediaan", rupiah(animatedInventoryValue), Modifier.weight(1f).fillMaxHeight(), icon = Icons.Rounded.Payments)
                    }
                }
                item(key = "stock_sync_stat") {
                    StatCard(
                        "Listing belum sinkron",
                        animatedOutOfSync.toString(),
                        Modifier.fillMaxWidth(),
                        hint = "Disinkronkan otomatis setiap ada pesanan atau penyesuaian stok",
                        valueColor = if (outOfSync == 0) successColor() else warningColor(),
                        icon = Icons.Rounded.Sync
                    )
                }
                item(key = "stock_status_filter_bar") {
                    val filters = StockStatusFilter.entries
                    val pillOptions = listOf(
                        PillOption(StockStatusFilter.ALL.label, queryMatchedProducts.size),
                        PillOption(StockStatusFilter.AVAILABLE.label, availableCount),
                        PillOption(StockStatusFilter.LOW.label, lowCount),
                        PillOption(StockStatusFilter.OUT.label, outCount),
                    )
                    SegmentedPills(
                        options = pillOptions,
                        selectedIndex = filters.indexOf(statusFilter).coerceAtLeast(0),
                        onSelect = { idx -> statusFilter = filters[idx] },
                        modifier = Modifier
                            .fillMaxWidth()
                            .testTag("stock_status_filter_pills"),
                    )
                }
                item(key = "stock_toolbar") {
                    val activeSubs = s.alertSubscriptions.count { it.enabled }
                    Column(verticalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.fillMaxWidth()) {
                        Row(
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(8.dp),
                            modifier = Modifier.fillMaxWidth()
                        ) {
                            AnimatedContent(
                                targetState = products.size,
                                transitionSpec = {
                                    (fadeIn(tween(200)) + slideInVertically { -it / 3 }) togetherWith
                                        (fadeOut(tween(150)) + slideOutVertically { it / 3 })
                                },
                                label = "stock_count_transition",
                                modifier = Modifier.weight(1f),
                            ) { count ->
                                Text(
                                    "$count SKU ditampilkan",
                                    style = MaterialTheme.typography.labelLarge,
                                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                                )
                            }
                            if (products.isNotEmpty()) {
                                FilledTonalButton(
                                    onClick = {
                                        val shownSkus = products.map { it.sku }
                                        if (allShownSelected) {
                                            selectedSkus = selectedSkus.filterNot { it in shownSkus }
                                            if (selectedSkus.isEmpty()) selectionMode = false
                                        } else {
                                            selectionMode = true
                                            selectedSkus = (selectedSkus + shownSkus).distinct()
                                        }
                                    },
                                    contentPadding = PaddingValues(horizontal = 12.dp),
                                    modifier = Modifier
                                        .heightIn(min = 48.dp)
                                        .testTag("stock_select_all_button"),
                                ) {
                                    Icon(
                                        if (allShownSelected) Icons.Rounded.DoneAll else Icons.Rounded.Checklist,
                                        contentDescription = null,
                                        modifier = Modifier.size(18.dp),
                                    )
                                    Spacer(Modifier.width(6.dp))
                                    Text(if (allShownSelected) "Batal pilih" else "Pilih semua")
                                }
                            }
                        }
                        Row(
                            horizontalArrangement = Arrangement.spacedBy(8.dp),
                            modifier = Modifier.fillMaxWidth(),
                        ) {
                            OutlinedButton(
                                onClick = { showAlertsOverview = true },
                                colors = ButtonDefaults.outlinedButtonColors(
                                    containerColor = if (activeSubs > 0) MaterialTheme.colorScheme.primaryContainer else MaterialTheme.colorScheme.surface
                                ),
                                contentPadding = PaddingValues(horizontal = 12.dp),
                                modifier = Modifier
                                    .weight(1f)
                                    .heightIn(min = 48.dp)
                                    .testTag("manage_stock_alerts_button")
                            ) {
                                Icon(Icons.Rounded.NotificationsActive, contentDescription = null, modifier = Modifier.size(18.dp))
                                Spacer(Modifier.width(6.dp))
                                Text(if (activeSubs > 0) "Alert ($activeSubs)" else "Alert Stok")
                            }
                            OutlinedButton(
                                onClick = {
                                    val stamp = SimpleDateFormat("yyyyMMdd_HHmm", Locale.US).format(Date())
                                    pendingAuditExportSession = null
                                    pendingExportSkus = products.map { it.sku }
                                    createCsvLauncher.launch("drack_omni_stok_$stamp.csv")
                                },
                                enabled = products.isNotEmpty(),
                                colors = ButtonDefaults.outlinedButtonColors(containerColor = MaterialTheme.colorScheme.surface),
                                contentPadding = PaddingValues(horizontal = 14.dp),
                                modifier = Modifier
                                    .weight(1f)
                                    .heightIn(min = 48.dp)
                                    .testTag("export_csv_button")
                            ) {
                                Icon(Icons.Rounded.Download, contentDescription = null, modifier = Modifier.size(18.dp))
                                Spacer(Modifier.width(6.dp))
                                Text("Export CSV")
                            }
                        }
                    }
                }
                if (products.isEmpty()) {
                    item(key = "stock_empty_state") {
                        AppCard(
                            Modifier
                                .fillMaxWidth()
                                .animateItem(
                                    fadeInSpec = spring(stiffness = Spring.StiffnessMediumLow),
                                    placementSpec = spring(
                                        dampingRatio = Spring.DampingRatioNoBouncy,
                                        stiffness = Spring.StiffnessMediumLow,
                                    ),
                                    fadeOutSpec = spring(stiffness = Spring.StiffnessMedium),
                                )
                        ) {
                            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                                Text(
                                    when {
                                        q.isNotEmpty() && statusFilter != StockStatusFilter.ALL ->
                                            "Tidak ada SKU \"${statusFilter.label.lowercase()}\" yang cocok dengan \"$q\"."
                                        q.isNotEmpty() ->
                                            "Tidak ada produk yang cocok dengan \"$q\"."
                                        else ->
                                            "Tidak ada SKU pada filter \"${statusFilter.label}\"."
                                    },
                                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                                )
                                if (q.isNotEmpty() || statusFilter != StockStatusFilter.ALL) {
                                    TextButton(
                                        onClick = {
                                            query = ""
                                            statusFilter = StockStatusFilter.ALL
                                        },
                                        modifier = Modifier
                                            .heightIn(min = 48.dp)
                                            .testTag("stock_reset_filter_button"),
                                    ) {
                                        Text("Reset filter")
                                    }
                                }
                            }
                        }
                    }
                }
                items(products, key = { it.sku }) { p ->
                    val st = store.stockOf(p.sku)
                    val checked = p.sku in selectedSet
                    val defaultWh = warehouseById[p.defaultWarehouseId] ?: s.warehouses.firstOrNull()
                    val whStock = stockBySkuWarehouse[p.sku].orEmpty()

                    StockProductCard(
                        product = p,
                        summary = st,
                        warehouses = s.warehouses,
                        stockByWarehouse = whStock,
                        pushQty = store.pushQty(p.sku),
                        lowStockThreshold = s.lowStockThreshold,
                        subscription = store.subscriptionFor(p.sku),
                        defaultWarehouse = defaultWh,
                        inSelectMode = inSelectMode,
                        checked = checked,
                        onCheckedChange = { on ->
                            selectedSkus = if (on) {
                                (selectedSkus + p.sku).distinct()
                            } else {
                                selectedSkus.filterNot { it == p.sku }
                            }
                        },
                        onAlertClick = { alertingProduct = p },
                        onAdjustClick = { adjusting = p },
                        modifier = Modifier.animateItem(
                            fadeInSpec = spring(
                                dampingRatio = Spring.DampingRatioNoBouncy,
                                stiffness = Spring.StiffnessMediumLow,
                            ),
                            placementSpec = spring(
                                dampingRatio = Spring.DampingRatioLowBouncy,
                                stiffness = Spring.StiffnessMediumLow,
                            ),
                            fadeOutSpec = spring(
                                dampingRatio = Spring.DampingRatioNoBouncy,
                                stiffness = Spring.StiffnessMedium,
                            ),
                        ),
                    )
                }
            }
        }

        AnimatedVisibility(
            visible = activeTab == 0 && selectedProducts.isNotEmpty(),
            enter = slideInVertically(
                animationSpec = spring(stiffness = Spring.StiffnessMediumLow),
                initialOffsetY = { it / 2 }
            ) + fadeIn(),
            exit = slideOutVertically(
                animationSpec = spring(stiffness = Spring.StiffnessMedium),
                targetOffsetY = { it / 2 }
            ) + fadeOut(),
            modifier = Modifier
                .align(Alignment.BottomCenter)
                .padding(start = 12.dp, end = 12.dp, bottom = LocalBottomBarInset.current + 8.dp)
        ) {
            BulkStockWarehouseDock(
                selectedProducts = selectedProducts,
                allShownSelected = allShownSelected,
                onSelectAllToggle = {
                    val shownSkus = products.map { it.sku }
                    selectedSkus = if (allShownSelected) {
                        selectedSkus.filterNot { it in shownSkus }
                    } else {
                        (selectedSkus + shownSkus).distinct()
                    }
                },
                onOpenBulkWarehouse = { showBulkWarehouseDialog = true },
                onClear = {
                    selectedSkus = emptyList()
                    selectionMode = false
                },
            )
        }
    }

    if (showBulkWarehouseDialog && selectedProducts.isNotEmpty()) {
        BulkWarehouseDialog(
            store = store,
            selectedProducts = selectedProducts,
            onDismiss = { showBulkWarehouseDialog = false },
            onApplied = { warehouseName, changedCount, totalSelected ->
                showBulkWarehouseDialog = false
                selectedSkus = emptyList()
                selectionMode = false
                val msg = if (changedCount > 0) {
                    "Gudang default $changedCount dari $totalSelected SKU diubah ke $warehouseName"
                } else {
                    "Semua $totalSelected SKU terpilih sudah menggunakan $warehouseName sebagai default"
                }
                onMessage(msg)
            },
        )
    }

    adjusting?.let { p ->
        AdjustStockDialog(
            store = store,
            product = p,
            onDismiss = { adjusting = null },
            onDone = { msg -> adjusting = null; onMessage(msg) }
        )
    }

    alertingProduct?.let { p ->
        StockAlertSubscribeSheet(
            store = store,
            product = p,
            userEmailHint = userEmailHint,
            onDismiss = { alertingProduct = null },
            onSaved = { msg -> alertingProduct = null; onMessage(msg) }
        )
    }

    if (showAlertsOverview) {
        StockAlertsOverviewSheet(
            store = store,
            onDismiss = { showAlertsOverview = false },
            onEditSubscription = { product ->
                showAlertsOverview = false
                alertingProduct = product
            },
            onMessage = onMessage
        )
    }

    viewingAuditSession?.let { session ->
        StockAuditDetailSheet(
            session = session,
            onExportCsv = launchAuditCsvExport,
            onDismiss = { viewingAuditSession = null },
        )
    }
}

@Composable
private fun StockSectionTabs(
    activeTab: Int,
    auditDue: Boolean,
    onSelectTab: (Int) -> Unit,
) {
    val scheme = MaterialTheme.colorScheme
    val dark = isDarkTheme()
    val trackColor = if (dark) scheme.surfaceVariant else Color(0xFFE5E5EA)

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
        StockSectionTabItem(
            label = "Daftar Stok",
            icon = Icons.Rounded.Inventory2,
            selected = activeTab == 0,
            showDueBadge = false,
            onClick = { onSelectTab(0) },
            modifier = Modifier
                .weight(1f)
                .testTag("stock_tab_inventory"),
        )
        StockSectionTabItem(
            label = "Audit Berkala",
            icon = Icons.Rounded.FactCheck,
            selected = activeTab == 1,
            showDueBadge = auditDue,
            onClick = { onSelectTab(1) },
            modifier = Modifier
                .weight(1f)
                .testTag("stock_tab_audit"),
        )
    }
}

@Composable
private fun StockSectionTabItem(
    label: String,
    icon: ImageVector,
    selected: Boolean,
    showDueBadge: Boolean,
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
) {
    val scheme = MaterialTheme.colorScheme
    val dark = isDarkTheme()
    val thumbColor = if (dark) Color(0xFF3A3A3C) else scheme.surface
    val bgColor by animateColorAsState(
        targetValue = if (selected) thumbColor else Color.Transparent,
        label = "stock_tab_bg_$label",
    )

    Surface(
        color = bgColor,
        shape = RoundedCornerShape(11.dp),
        shadowElevation = if (selected) 2.dp else 0.dp,
        modifier = modifier
            .heightIn(min = 48.dp)
            .clip(RoundedCornerShape(11.dp))
            .selectable(selected = selected, role = Role.Tab, onClick = onClick),
    ) {
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .padding(horizontal = 10.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.Center,
        ) {
            Icon(
                icon,
                contentDescription = null,
                tint = if (selected) scheme.primary else scheme.onSurfaceVariant,
                modifier = Modifier.size(16.dp),
            )
            Spacer(Modifier.width(6.dp))
            Text(
                label,
                style = MaterialTheme.typography.labelLarge,
                fontWeight = if (selected) FontWeight.SemiBold else FontWeight.Medium,
                color = if (selected) scheme.onSurface else scheme.onSurfaceVariant,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis,
            )
            if (showDueBadge) {
                Spacer(Modifier.width(6.dp))
                Box(
                    modifier = Modifier
                        .size(8.dp)
                        .background(warningColor(), CircleShape)
                )
            }
        }
    }
}

@Composable
private fun BulkStockWarehouseDock(
    selectedProducts: List<Product>,
    allShownSelected: Boolean,
    onSelectAllToggle: () -> Unit,
    onOpenBulkWarehouse: () -> Unit,
    onClear: () -> Unit,
) {
    val scheme = MaterialTheme.colorScheme
    Surface(
        shape = CardShape,
        color = scheme.primaryContainer,
        border = BorderStroke(1.dp, scheme.primary.copy(alpha = 0.28f)),
        shadowElevation = 10.dp,
        modifier = Modifier
            .fillMaxWidth()
            .testTag("bulk_stock_action_bar"),
    ) {
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .padding(start = 14.dp, end = 8.dp, top = 10.dp, bottom = 10.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(6.dp),
        ) {
            Column(Modifier.weight(1f)) {
                Text(
                    "${selectedProducts.size} SKU dipilih",
                    style = MaterialTheme.typography.titleSmall,
                    fontWeight = FontWeight.Bold,
                    color = scheme.onPrimaryContainer,
                )
                Text(
                    selectedProducts.take(2).joinToString(", ") { it.sku } +
                        if (selectedProducts.size > 2) " +${selectedProducts.size - 2} lainnya" else "",
                    style = MaterialTheme.typography.labelSmall,
                    color = scheme.onPrimaryContainer.copy(alpha = 0.8f),
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis,
                )
            }
            TextButton(
                onClick = onSelectAllToggle,
                modifier = Modifier.heightIn(min = 48.dp),
            ) {
                Text(if (allShownSelected) "Hapus" else "Semua")
            }
            Button(
                onClick = onOpenBulkWarehouse,
                contentPadding = PaddingValues(horizontal = 14.dp),
                modifier = Modifier
                    .heightIn(min = 48.dp)
                    .testTag("open_bulk_warehouse_dialog_button"),
            ) {
                Icon(Icons.Rounded.Warehouse, contentDescription = null, modifier = Modifier.size(18.dp))
                Spacer(Modifier.width(6.dp))
                Text("Ubah Gudang")
            }
            IconButton(
                onClick = onClear,
                modifier = Modifier.size(48.dp),
            ) {
                Icon(Icons.Rounded.Close, contentDescription = "Batalkan pilihan", tint = scheme.onPrimaryContainer)
            }
        }
    }
}
