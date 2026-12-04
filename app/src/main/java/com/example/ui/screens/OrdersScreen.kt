package com.example.ui.screens

import androidx.compose.animation.AnimatedVisibility
import com.example.ui.components.ControlShape
import androidx.compose.animation.core.Spring
import androidx.compose.animation.core.spring
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.slideInVertically
import androidx.compose.animation.slideOutVertically
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.RowScope
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.selection.toggleable
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.rounded.PlaylistAddCheck
import androidx.compose.material.icons.rounded.AutoAwesome
import androidx.compose.material.icons.rounded.Cancel
import androidx.compose.material.icons.rounded.CheckCircle
import androidx.compose.material.icons.rounded.Checklist
import androidx.compose.material.icons.rounded.ChevronRight
import androidx.compose.material.icons.rounded.Close
import androidx.compose.material.icons.rounded.Description
import androidx.compose.material.icons.rounded.DoneAll
import androidx.compose.material.icons.rounded.Inventory
import androidx.compose.material.icons.rounded.LocalShipping
import androidx.compose.material.icons.rounded.Payments
import androidx.compose.material.icons.rounded.Print
import androidx.compose.material.icons.rounded.Search
import androidx.compose.material.icons.rounded.SwapHoriz
import androidx.compose.material.icons.rounded.Sync
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Checkbox
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.FilledTonalButton
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.rememberModalBottomSheetState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import com.example.ai.AgentUiState
import com.example.ai.OrderAgentService
import com.example.ai.OrderInsightsUiState
import com.example.data.AgentWeekday
import com.example.data.ErpStore
import com.example.data.Order
import com.example.data.OrderStatus
import com.example.ui.components.successColor
import com.example.ui.components.AppCard
import com.example.ui.components.softSurface
import com.example.ui.components.CardShape
import com.example.ui.components.ChannelBadge
import com.example.ui.components.CodeText
import com.example.ui.components.HeaderIconButton
import com.example.ui.components.LocalBottomBarInset
import com.example.ui.components.PillOption
import com.example.ui.components.ScreenHeader
import com.example.ui.components.SearchField
import com.example.ui.components.SegmentedPills
import com.example.ui.components.StatusBadge
import com.example.ui.components.dateTime
import com.example.ui.components.rupiah

private data class BatchTransitionSpec(
    val target: OrderStatus,
    val title: String,
    val description: String,
    val icon: ImageVector,
    val destructive: Boolean = false,
)

private val batchTransitionSpecs = listOf(
    BatchTransitionSpec(
        target = OrderStatus.TO_PROCESS,
        title = "Belum Bayar → Perlu Diproses",
        description = "Konfirmasi pembayaran & reservasi stok gudang",
        icon = Icons.Rounded.Payments,
    ),
    BatchTransitionSpec(
        target = OrderStatus.READY_TO_SHIP,
        title = "Perlu Diproses → Siap Kirim",
        description = "Buat nomor resi otomatis untuk pengemasan",
        icon = Icons.Rounded.Inventory,
    ),
    BatchTransitionSpec(
        target = OrderStatus.SHIPPED,
        title = "Siap Kirim → Dalam Pengiriman",
        description = "Potong stok fisik & catat pergerakan keluar",
        icon = Icons.Rounded.LocalShipping,
    ),
    BatchTransitionSpec(
        target = OrderStatus.COMPLETED,
        title = "Dalam Pengiriman → Selesai",
        description = "Tandai pesanan telah diterima pembeli",
        icon = Icons.Rounded.CheckCircle,
    ),
    BatchTransitionSpec(
        target = OrderStatus.CANCELLED,
        title = "Batalkan Pesanan",
        description = "Lepaskan kembali stok yang telah direservasi",
        icon = Icons.Rounded.Cancel,
        destructive = true,
    ),
)

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun OrdersScreen(
    store: ErpStore,
    status: OrderStatus?,
    onStatusChange: (OrderStatus?) -> Unit,
    onPrint: (List<String>, OrderPrintType) -> Unit,
    onMessage: (String) -> Unit,
    agentState: AgentUiState = AgentUiState.Idle,
    onOpenOrderAgent: () -> Unit = {},
    insightsState: OrderInsightsUiState = OrderInsightsUiState.Idle,
    onAnalyzeInsights: () -> Unit = {},
) {
    val s = store.state
    var activeSubTab by rememberSaveable { mutableIntStateOf(0) }
    var selectedIds by rememberSaveable { mutableStateOf(emptyList<String>()) }
    var showBatchSheet by rememberSaveable { mutableStateOf(false) }
    var searching by rememberSaveable { mutableStateOf(false) }
    var query by rememberSaveable { mutableStateOf("") }

    LaunchedEffect(activeSubTab) {
        if (activeSubTab == 1 && insightsState is OrderInsightsUiState.Idle) {
            onAnalyzeInsights()
        }
    }

    val orders = s.orders.filter { status == null || it.status == status }
    val q = query.trim()
    val shown = if (q.isEmpty()) orders else orders.filter { o ->
        o.externalId.contains(q, true) ||
            o.buyer.contains(q, true) ||
            o.items.any { it.name.contains(q, true) || it.sku?.contains(q, true) == true }
    }
    val visibleCap = shown.take(150)
    val visibleIdSet = orders.map { it.id }.toSet()
    val selectedSet = selectedIds.toSet()
    val visibleSelected = selectedSet.intersect(visibleIdSet)
    val selectedOrders = orders.filter { it.id in visibleSelected }
    val allVisibleSelected = visibleCap.isNotEmpty() && visibleCap.all { it.id in selectedSet }

    val statuses = listOf<OrderStatus?>(null) + OrderStatus.entries
    val pills = statuses.map { st ->
        if (st == null) PillOption("Semua", s.orders.size) else PillOption(st.label, s.orders.count { it.status == st })
    }

    fun executeBatchTransition(target: OrderStatus) {
        val result = store.batchTransition(visibleSelected, target)
        val updatedCount = result.updatedIds.size
        val skippedCount = result.skippedIds.size
        if (updatedCount > 0) {
            selectedIds = selectedIds.filterNot { it in result.updatedIds }
            val actionWord = if (target == OrderStatus.CANCELLED) "dibatalkan" else "diubah ke ${target.label}"
            val suffix = if (skippedCount > 0) " ($skippedCount dilewati)" else ""
            onMessage("$updatedCount pesanan $actionWord$suffix")
        } else {
            onMessage("Tidak ada pesanan terpilih yang dapat diubah ke ${target.label}")
        }
    }

    val showBulkDock = activeSubTab == 0 && visibleSelected.isNotEmpty()
    val bottomClearance = if (showBulkDock) 176.dp else 24.dp

    Box(Modifier.fillMaxSize()) {
        LazyColumn(
            contentPadding = PaddingValues(
                start = 16.dp,
                end = 16.dp,
                top = 8.dp,
                bottom = bottomClearance + LocalBottomBarInset.current
            ),
            verticalArrangement = Arrangement.spacedBy(12.dp),
            modifier = Modifier.fillMaxSize()
        ) {
            item {
                ScreenHeader(
                    title = "Pesanan",
                    subtitle = "Shopee, TikTok Shop & Tokopedia dalam satu tempat",
                    actions = {
                        HeaderIconButton(
                            Icons.Rounded.AutoAwesome,
                            contentDescription = "AI Agent pemroses pesanan 5 hari/minggu",
                            onClick = onOpenOrderAgent,
                            active = s.agentSchedule.enabled || agentState is AgentUiState.Running
                        )
                        HeaderIconButton(
                            Icons.Rounded.Search,
                            contentDescription = if (searching) "Tutup pencarian" else "Cari pesanan",
                            onClick = { searching = !searching; if (!searching) query = "" },
                            active = searching
                        )
                    }
                )
            }
            if (searching && activeSubTab == 0) {
                item { SearchField(query, { query = it }, "No. pesanan, pembeli, produk, SKU") }
            }
            item {
                OrdersSubTabRow(
                    activeSubTab = activeSubTab,
                    orderCount = s.orders.size,
                    onSelectTab = { activeSubTab = it },
                )
            }
            if (activeSubTab == 1) {
                orderInsightsContent(
                    store = store,
                    state = insightsState,
                    onAnalyze = onAnalyzeInsights,
                    onPrint = onPrint,
                )
            } else {
            item {
                OrderAgentBannerCard(
                    store = store,
                    agentState = agentState,
                    onOpenOrderAgent = onOpenOrderAgent,
                )
            }
            item {
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    Text(
                        "${shown.size} pesanan",
                        style = MaterialTheme.typography.labelLarge,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                        modifier = Modifier.weight(1f)
                    )
                    if (visibleCap.isNotEmpty()) {
                        FilledTonalButton(
                            shape = ControlShape,
                            onClick = {
                                val capIds = visibleCap.map { it.id }
                                selectedIds = if (allVisibleSelected) {
                                    selectedIds.filterNot { it in capIds }
                                } else {
                                    (selectedIds + capIds).distinct()
                                }
                            },
                            modifier = Modifier
                                .heightIn(min = 48.dp)
                                .testTag("select_all_orders_button"),
                            contentPadding = PaddingValues(horizontal = 14.dp)
                        ) {
                            Icon(
                                if (allVisibleSelected) Icons.Rounded.DoneAll else Icons.Rounded.Checklist,
                                contentDescription = null,
                                modifier = Modifier.size(18.dp)
                            )
                            Spacer(Modifier.width(6.dp))
                            Text(if (allVisibleSelected) "Batal pilih" else "Pilih semua")
                        }
                    }
                    Button(
                        shape = ControlShape,
                        onClick = { onMessage("${store.pullOrders()} pesanan baru ditarik") },
                        modifier = Modifier.heightIn(min = 48.dp),
                        contentPadding = PaddingValues(horizontal = 16.dp)
                    ) {
                        Icon(Icons.Rounded.Sync, contentDescription = null, modifier = Modifier.size(18.dp))
                        Spacer(Modifier.width(6.dp))
                        Text("Tarik")
                    }
                }
            }
            item {
                SegmentedPills(
                    options = pills,
                    selectedIndex = statuses.indexOf(status).coerceAtLeast(0),
                    onSelect = { i ->
                        onStatusChange(statuses[i])
                        selectedIds = emptyList()
                    }
                )
            }

            if (shown.isEmpty()) {
                item {
                    AppCard(Modifier.fillMaxWidth(), contentPadding = PaddingValues(24.dp)) {
                        Text(
                            if (q.isEmpty()) "Tidak ada pesanan dengan status ini." else "Tidak ada pesanan yang cocok dengan \"$q\".",
                            color = MaterialTheme.colorScheme.onSurfaceVariant
                        )
                    }
                }
            }
            items(visibleCap, key = { it.id }) { o ->
                OrderCard(
                    store = store,
                    order = o,
                    checked = o.id in selectedSet,
                    onCheckedChange = { on ->
                        selectedIds = if (on) (selectedIds + o.id).distinct() else selectedIds.filterNot { it == o.id }
                    }
                )
            }
            }
        }

        AnimatedVisibility(
            visible = showBulkDock,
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
            val orderedIds = shown.filter { it.id in visibleSelected }.map { it.id }
            BulkActionDock(
                store = store,
                selectedOrders = selectedOrders,
                allVisibleSelected = allVisibleSelected,
                onSelectAllToggle = {
                    val capIds = visibleCap.map { it.id }
                    selectedIds = if (allVisibleSelected) {
                        selectedIds.filterNot { it in capIds }
                    } else {
                        (selectedIds + capIds).distinct()
                    }
                },
                onPrimaryTransition = { target -> executeBatchTransition(target) },
                onOpenBatchSheet = { showBatchSheet = true },
                onPrintLabel = { onPrint(orderedIds, OrderPrintType.LABEL) },
                onPrintPicking = { onPrint(orderedIds, OrderPrintType.PICKING_LIST) },
                onPrintPackingSlip = { onPrint(orderedIds, OrderPrintType.PACKING_SLIP) },
                onClear = { selectedIds = emptyList() },
            )
        }
    }

    if (showBatchSheet && selectedOrders.isNotEmpty()) {
        BatchStatusSheet(
            store = store,
            selectedOrders = selectedOrders,
            onDismiss = { showBatchSheet = false },
            onSelectTransition = { target ->
                showBatchSheet = false
                executeBatchTransition(target)
            }
        )
    }
}

@Composable
private fun BulkActionDock(
    store: ErpStore,
    selectedOrders: List<Order>,
    allVisibleSelected: Boolean,
    onSelectAllToggle: () -> Unit,
    onPrimaryTransition: (OrderStatus) -> Unit,
    onOpenBatchSheet: () -> Unit,
    onPrintLabel: () -> Unit,
    onPrintPicking: () -> Unit,
    onPrintPackingSlip: () -> Unit,
    onClear: () -> Unit,
) {
    val scheme = MaterialTheme.colorScheme
    val count = selectedOrders.size
    val statusSummary = remember(selectedOrders) {
        selectedOrders.groupingBy { it.status }
            .eachCount()
            .entries
            .joinToString(" · ") { "${it.value} ${it.key.label}" }
    }
    val primaryTarget = remember(selectedOrders) {
        listOf(
            OrderStatus.READY_TO_SHIP,
            OrderStatus.SHIPPED,
            OrderStatus.COMPLETED,
            OrderStatus.TO_PROCESS,
        ).firstOrNull { target -> selectedOrders.any { store.canBatchTransition(it, target) } }
    }
    val primaryEligibleCount = primaryTarget?.let { target ->
        selectedOrders.count { store.canBatchTransition(it, target) }
    } ?: 0

    Surface(
        shape = CardShape,
        color = scheme.primaryContainer,
        border = BorderStroke(1.dp, scheme.primary.copy(alpha = 0.28f)),
        shadowElevation = 10.dp,
        modifier = Modifier
            .fillMaxWidth()
            .testTag("bulk_action_bar")
    ) {
        Column(Modifier.padding(start = 14.dp, end = 8.dp, top = 10.dp, bottom = 12.dp)) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Column(Modifier.weight(1f)) {
                    Text(
                        "$count pesanan dipilih",
                        style = MaterialTheme.typography.titleSmall,
                        fontWeight = FontWeight.Bold,
                        color = scheme.onPrimaryContainer
                    )
                    if (statusSummary.isNotEmpty()) {
                        Text(
                            statusSummary,
                            style = MaterialTheme.typography.labelSmall,
                            color = scheme.onPrimaryContainer.copy(alpha = 0.8f),
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis
                        )
                    }
                }
                TextButton(
                    onClick = onSelectAllToggle,
                    modifier = Modifier.heightIn(min = 48.dp)
                ) {
                    Text(if (allVisibleSelected) "Hapus" else "Semua")
                }
                IconButton(
                    onClick = onClear,
                    modifier = Modifier
                        .size(48.dp)
                        .testTag("clear_selection_button")
                ) {
                    Icon(
                        Icons.Rounded.Close,
                        contentDescription = "Batalkan pilihan",
                        tint = scheme.onPrimaryContainer
                    )
                }
            }
            Spacer(Modifier.height(6.dp))
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .horizontalScroll(rememberScrollState()),
                horizontalArrangement = Arrangement.spacedBy(8.dp),
                verticalAlignment = Alignment.CenterVertically
            ) {
                if (primaryTarget != null && primaryEligibleCount > 0) {
                    val ctaLabel = when (primaryTarget) {
                        OrderStatus.TO_PROCESS -> "Konfirmasi Bayar ($primaryEligibleCount)"
                        OrderStatus.READY_TO_SHIP -> "Siap Kirim ($primaryEligibleCount)"
                        OrderStatus.SHIPPED -> "Kirim Kurir ($primaryEligibleCount)"
                        OrderStatus.COMPLETED -> "Selesai ($primaryEligibleCount)"
                        else -> "${primaryTarget.label} ($primaryEligibleCount)"
                    }
                    Button(
                        shape = ControlShape,
                        onClick = { onPrimaryTransition(primaryTarget) },
                        modifier = Modifier
                            .heightIn(min = 48.dp)
                            .testTag("bulk_primary_transition_button")
                    ) {
                        Icon(Icons.Rounded.SwapHoriz, contentDescription = null, modifier = Modifier.size(18.dp))
                        Spacer(Modifier.width(6.dp))
                        Text(ctaLabel)
                    }
                }
                PillOutlined(
                    onClick = onOpenBatchSheet,
                    modifier = Modifier.testTag("bulk_status_action_button")
                ) {
                    Icon(Icons.Rounded.SwapHoriz, contentDescription = null, modifier = Modifier.size(16.dp))
                    Spacer(Modifier.width(6.dp))
                    Text("Ubah Status")
                }
                PillOutlined(onPrintLabel, modifier = Modifier.testTag("print_label_button")) {
                    Icon(Icons.Rounded.Print, contentDescription = null, modifier = Modifier.size(16.dp))
                    Spacer(Modifier.width(6.dp))
                    Text("Label")
                }
                PillOutlined(onPrintPicking, modifier = Modifier.testTag("print_picking_list_button")) {
                    Icon(Icons.AutoMirrored.Rounded.PlaylistAddCheck, contentDescription = null, modifier = Modifier.size(16.dp))
                    Spacer(Modifier.width(6.dp))
                    Text("Picking list")
                }
                PillOutlined(onPrintPackingSlip, modifier = Modifier.testTag("print_packing_slip_button")) {
                    Icon(Icons.Rounded.Description, contentDescription = null, modifier = Modifier.size(16.dp))
                    Spacer(Modifier.width(6.dp))
                    Text("Packing slip")
                }
            }
        }
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun BatchStatusSheet(
    store: ErpStore,
    selectedOrders: List<Order>,
    onDismiss: () -> Unit,
    onSelectTransition: (OrderStatus) -> Unit,
) {
    val sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true)
    var confirmCancelCount by remember { mutableStateOf<Int?>(null) }
    val scheme = MaterialTheme.colorScheme

    ModalBottomSheet(
        onDismissRequest = onDismiss,
        sheetState = sheetState,
        containerColor = scheme.surface,
    ) {
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .navigationBarsPadding()
                .padding(start = 20.dp, end = 20.dp, bottom = 24.dp),
            verticalArrangement = Arrangement.spacedBy(10.dp)
        ) {
            Text(
                "Ubah Status Massal",
                style = MaterialTheme.typography.titleLarge,
                fontWeight = FontWeight.SemiBold
            )
            Text(
                "${selectedOrders.size} pesanan dipilih. Hanya pesanan yang memenuhi syarat alur yang akan dipindahkan.",
                style = MaterialTheme.typography.bodySmall,
                color = scheme.onSurfaceVariant
            )
            Spacer(Modifier.height(4.dp))

            val pendingCancel = confirmCancelCount
            if (pendingCancel != null) {
                Surface(
                    shape = RoundedCornerShape(16.dp),
                    color = scheme.errorContainer,
                    border = BorderStroke(1.dp, scheme.error.copy(alpha = 0.4f)),
                    modifier = Modifier.fillMaxWidth()
                ) {
                    Column(
                        Modifier.padding(16.dp),
                        verticalArrangement = Arrangement.spacedBy(12.dp)
                    ) {
                        Text(
                            "Batalkan $pendingCancel pesanan?",
                            style = MaterialTheme.typography.titleMedium,
                            fontWeight = FontWeight.SemiBold,
                            color = scheme.onErrorContainer
                        )
                        Text(
                            "Stok yang telah direservasi untuk pesanan tersebut akan dilepaskan kembali ke stok tersedia.",
                            style = MaterialTheme.typography.bodySmall,
                            color = scheme.onErrorContainer
                        )
                        Row(
                            horizontalArrangement = Arrangement.spacedBy(10.dp),
                            modifier = Modifier.fillMaxWidth()
                        ) {
                            OutlinedButton(
                                shape = ControlShape,
                                onClick = { confirmCancelCount = null },
                                modifier = Modifier
                                    .weight(1f)
                                    .heightIn(min = 48.dp)
                            ) {
                                Text("Kembali")
                            }
                            Button(
                                shape = ControlShape,
                                onClick = { onSelectTransition(OrderStatus.CANCELLED) },
                                colors = ButtonDefaults.buttonColors(
                                    containerColor = scheme.error,
                                    contentColor = scheme.onError
                                ),
                                modifier = Modifier
                                    .weight(1f)
                                    .heightIn(min = 48.dp)
                                    .testTag("confirm_batch_cancel_button")
                            ) {
                                Text("Ya, Batalkan")
                            }
                        }
                    }
                }
            } else {
                batchTransitionSpecs.forEach { spec ->
                    val eligibleCount = selectedOrders.count { store.canBatchTransition(it, spec.target) }
                    val enabled = eligibleCount > 0
                    val accent = if (spec.destructive) scheme.error else scheme.primary
                    Surface(
                        shape = RoundedCornerShape(16.dp),
                        color = if (enabled) scheme.surfaceVariant.copy(alpha = 0.55f) else scheme.surfaceVariant.copy(alpha = 0.25f),
                        border = BorderStroke(
                            1.dp,
                            if (enabled) accent.copy(alpha = 0.25f) else scheme.outlineVariant
                        ),
                        modifier = Modifier
                            .fillMaxWidth()
                            .clip(RoundedCornerShape(16.dp))
                            .clickable(enabled = enabled) {
                                if (spec.destructive) {
                                    confirmCancelCount = eligibleCount
                                } else {
                                    onSelectTransition(spec.target)
                                }
                            }
                            .testTag("batch_transition_${spec.target.name.lowercase()}")
                    ) {
                        Row(
                            modifier = Modifier
                                .fillMaxWidth()
                                .padding(horizontal = 14.dp, vertical = 12.dp),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(12.dp)
                        ) {
                            Box(
                                modifier = Modifier
                                    .size(40.dp)
                                    .background(
                                        if (enabled) accent.copy(alpha = 0.12f) else scheme.surfaceVariant,
                                        CircleShape
                                    ),
                                contentAlignment = Alignment.Center
                            ) {
                                Icon(
                                    spec.icon,
                                    contentDescription = null,
                                    tint = if (enabled) accent else scheme.onSurfaceVariant.copy(alpha = 0.45f),
                                    modifier = Modifier.size(20.dp)
                                )
                            }
                            Column(Modifier.weight(1f)) {
                                Text(
                                    spec.title,
                                    style = MaterialTheme.typography.titleSmall,
                                    fontWeight = FontWeight.SemiBold,
                                    color = if (enabled) scheme.onSurface else scheme.onSurface.copy(alpha = 0.45f)
                                )
                                Text(
                                    spec.description,
                                    style = MaterialTheme.typography.labelSmall,
                                    color = if (enabled) scheme.onSurfaceVariant else scheme.onSurfaceVariant.copy(alpha = 0.5f)
                                )
                            }
                            Text(
                                "$eligibleCount cocok",
                                style = MaterialTheme.typography.labelMedium,
                                fontWeight = FontWeight.SemiBold,
                                color = if (enabled) accent else scheme.onSurfaceVariant.copy(alpha = 0.5f),
                                modifier = Modifier
                                    .background(
                                        if (enabled) accent.copy(alpha = 0.12f) else Color.Transparent,
                                        CircleShape
                                    )
                                    .padding(horizontal = 10.dp, vertical = 5.dp)
                            )
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun PillOutlined(
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
    danger: Boolean = false,
    content: @Composable RowScope.() -> Unit,
) {
    val color = if (danger) MaterialTheme.colorScheme.error else MaterialTheme.colorScheme.primary
    OutlinedButton(
        shape = ControlShape,
        onClick = onClick,
        modifier = modifier.heightIn(min = 48.dp),
        colors = ButtonDefaults.outlinedButtonColors(containerColor = MaterialTheme.colorScheme.surface, contentColor = color),
        border = BorderStroke(1.dp, color.copy(alpha = 0.4f)),
        content = content
    )
}

@Composable
private fun OrderCard(store: ErpStore, order: Order, checked: Boolean, onCheckedChange: (Boolean) -> Unit) {
    val shop = store.storeOf(order)
    val warehouse = store.state.warehouses.firstOrNull { it.id == order.warehouseId }
    val scheme = MaterialTheme.colorScheme
    // Raised soft panel like the web order card; selected = blue outline on the primary-soft fill.
    Box(
        Modifier
            .fillMaxWidth()
            .softSurface(20.dp, fill = if (checked) scheme.primaryContainer else null)
            .then(if (checked) Modifier.border(1.5.dp, scheme.primary, CardShape) else Modifier)
            .toggleable(value = checked, role = Role.Checkbox, onValueChange = onCheckedChange)
            .testTag("order_card_${order.id}")
    ) {
        Column(Modifier.padding(start = 6.dp, end = 16.dp, top = 6.dp, bottom = 16.dp)) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Checkbox(checked = checked, onCheckedChange = null, modifier = Modifier.size(48.dp))
                if (shop != null) ChannelBadge(shop.channel, Modifier.weight(1f)) else Spacer(Modifier.weight(1f))
                StatusBadge(order.status)
            }
            Column(Modifier.padding(start = 12.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                CodeText(order.externalId)
                Text("${shop?.name ?: "-"} · ${dateTime(order.createdAt)}", style = MaterialTheme.typography.labelSmall, color = scheme.onSurfaceVariant)
                Spacer(Modifier.height(4.dp))
                order.items.forEach { item ->
                    Text("${item.name} × ${item.qty}", style = MaterialTheme.typography.bodyMedium, fontWeight = FontWeight.Medium)
                    if (item.sku != null) CodeText(item.sku)
                    else Text("SKU belum di-mapping", color = scheme.error, style = MaterialTheme.typography.labelSmall)
                    if (!item.note.isNullOrBlank()) {
                        Text("Catatan: ${item.note}", color = scheme.primary, style = MaterialTheme.typography.labelSmall)
                    }
                }
                Text("${order.buyer} · ${order.city}", style = MaterialTheme.typography.labelSmall, color = scheme.onSurfaceVariant)
                HorizontalDivider(Modifier.padding(vertical = 6.dp), color = scheme.outlineVariant)
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Column(Modifier.weight(1f)) {
                        Text(order.courier, style = MaterialTheme.typography.labelMedium)
                        CodeText(order.trackingNo ?: "Resi belum ada")
                        Text(warehouse?.name ?: "", style = MaterialTheme.typography.labelSmall, color = scheme.onSurfaceVariant)
                    }
                    Column(horizontalAlignment = Alignment.End) {
                        Text(rupiah(order.total), style = MaterialTheme.typography.titleMedium)
                        Text("ongkir ${rupiah(order.shippingFee)}", style = MaterialTheme.typography.labelSmall, color = scheme.onSurfaceVariant)
                    }
                }
            }
        }
    }
}

@Composable
private fun OrderAgentBannerCard(
    store: ErpStore,
    agentState: AgentUiState,
    onOpenOrderAgent: () -> Unit,
) {
    val scheme = MaterialTheme.colorScheme
    val config = store.state.agentSchedule
    val candidateCount = OrderAgentService.candidateOrders(store.state, config).size
    val isWorkdayToday = OrderAgentService.isScheduledWorkday(config)
    val inHoursToday = OrderAgentService.isWithinOperatingHours(config)
    val running = agentState as? AgentUiState.Running

    val (statusText, statusColor) = when {
        running != null -> "BERJALAN" to scheme.primary
        config.enabled && isWorkdayToday && inHoursToday -> "AUTOPILOT AKTIF" to successColor()
        config.enabled -> "TERJADWAL" to scheme.primary
        else -> "STANDBY" to scheme.onSurfaceVariant
    }

    val bannerBrush = Brush.linearGradient(
        colors = listOf(
            if (config.enabled || running != null) scheme.primaryContainer else scheme.surface,
            if (config.enabled || running != null) scheme.primaryContainer else scheme.surface,
        )
    )

    Surface(
        shape = RoundedCornerShape(18.dp),
        color = Color.Transparent,
        border = BorderStroke(
            1.dp,
            if (config.enabled || running != null) scheme.primary.copy(alpha = 0.35f) else scheme.outlineVariant,
        ),
        modifier = Modifier
            .fillMaxWidth()
            .clip(RoundedCornerShape(18.dp))
            .clickable(onClick = onOpenOrderAgent)
            .testTag("open_order_agent_button"),
    ) {
        Column(
            modifier = Modifier
                .background(bannerBrush)
                .padding(horizontal = 14.dp, vertical = 12.dp),
            verticalArrangement = Arrangement.spacedBy(10.dp),
        ) {
            Row(
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(10.dp),
            ) {
                Box(
                    Modifier
                        .size(40.dp)
                        .background(
                            if (config.enabled || running != null) scheme.primary else scheme.primaryContainer,
                            RoundedCornerShape(12.dp),
                        ),
                    contentAlignment = Alignment.Center,
                ) {
                    if (running != null) {
                        CircularProgressIndicator(
                            modifier = Modifier.size(20.dp),
                            strokeWidth = 2.dp,
                            color = scheme.onPrimary,
                        )
                    } else {
                        Icon(
                            Icons.Rounded.AutoAwesome,
                            contentDescription = null,
                            tint = if (config.enabled) scheme.onPrimary else scheme.primary,
                            modifier = Modifier.size(20.dp),
                        )
                    }
                }
                Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(2.dp)) {
                    Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                        Text(
                            "AI Agent Pemroses Pesanan",
                            style = MaterialTheme.typography.titleSmall,
                            fontWeight = FontWeight.Bold,
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis,
                            modifier = Modifier.weight(1f, fill = false),
                        )
                        Box(
                            Modifier
                                .background(statusColor.copy(alpha = 0.14f), CircleShape)
                                .padding(horizontal = 7.dp, vertical = 2.dp)
                        ) {
                            Text(
                                statusText,
                                style = MaterialTheme.typography.labelSmall,
                                color = statusColor,
                                fontWeight = FontWeight.Bold,
                            )
                        }
                    }
                    Text(
                        when {
                            running != null -> running.phaseLabel
                            config.enabled -> "${config.activeDays.size} hari/minggu · ${config.startHour.toString().padStart(2, '0')}:00–${config.endHour.toString().padStart(2, '0')}:00 · $candidateCount kandidat"
                            else -> "Jadwal ${config.activeDays.size} hari/minggu · $candidateCount kandidat siap diproses"
                        },
                        style = MaterialTheme.typography.labelSmall,
                        color = scheme.onSurfaceVariant,
                    )
                }
                Icon(
                    Icons.Rounded.ChevronRight,
                    contentDescription = "Buka pengaturan AI Agent",
                    tint = scheme.primary,
                    modifier = Modifier.size(20.dp),
                )
            }

            // Compact 7-day workweek visual strip
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(4.dp),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                AgentWeekday.entries.forEach { day ->
                    val active = day in config.activeDays
                    Box(
                        modifier = Modifier
                            .weight(1f)
                            .background(
                                if (active) scheme.primary.copy(alpha = 0.14f) else scheme.surfaceVariant.copy(alpha = 0.5f),
                                RoundedCornerShape(8.dp),
                            )
                            .padding(vertical = 4.dp),
                        contentAlignment = Alignment.Center,
                    ) {
                        Text(
                            day.shortLabel.take(1),
                            style = MaterialTheme.typography.labelSmall,
                            fontWeight = if (active) FontWeight.Bold else FontWeight.Normal,
                            color = if (active) scheme.primary else scheme.onSurfaceVariant.copy(alpha = 0.7f),
                        )
                    }
                }
            }
        }
    }
}

