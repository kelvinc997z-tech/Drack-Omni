package com.example.ui

import androidx.activity.compose.BackHandler
import androidx.compose.animation.animateColorAsState
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.selection.selectable
import androidx.compose.foundation.selection.selectableGroup
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.rounded.ReceiptLong
import androidx.compose.material.icons.rounded.GridView
import androidx.compose.material.icons.rounded.Inventory2
import androidx.compose.material.icons.rounded.MoreHoriz
import androidx.compose.material.icons.rounded.Sell
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.role
import androidx.compose.ui.semantics.selected
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewmodel.compose.viewModel
import com.example.ai.InventoryForecastUiState
import com.example.ai.InventoryForecastViewModel
import com.example.ai.ListingSeoViewModel
import com.example.ai.OrderAgentService
import com.example.ai.OrderAgentViewModel
import com.example.ai.OrderInsightsViewModel
import com.example.ai.PerformanceAnalyticsViewModel
import com.example.ai.SkuMappingAgentViewModel
import com.example.data.AlertAndAgentStorage
import com.example.data.ErpStore
import com.example.data.OrderStatus
import com.example.ui.components.FloatingNotificationHost
import com.example.ui.components.FloatingNotificationTone
import com.example.ui.components.LocalBottomBarInset
import com.example.ui.components.OrderAgentSheet
import com.example.ui.components.SkuMappingAgentSheet
import com.example.ui.components.isDarkTheme
import com.example.ui.components.rememberFloatingNotificationController
import com.example.ui.notifications.StockAlertNotifier
import com.example.ui.screens.DashboardScreen
import com.example.ui.screens.LoginScreen
import com.example.ui.screens.MoreScreen
import com.example.ui.screens.OrderPrintScreen
import com.example.ui.screens.OrderPrintType
import com.example.ui.screens.OrdersScreen
import com.example.ui.screens.ProductDetailScreen
import com.example.ui.screens.ProductsScreen
import com.example.ui.screens.StockScreen
import com.example.ui.theme.NavActive
import com.example.ui.theme.NavBar
import com.example.ui.theme.NavBarDarkTheme
import com.example.ui.theme.NavIcon
import com.example.ui.theme.White
import com.example.ui.web.WebAppScreen

private enum class Tab(val label: String, val icon: ImageVector) {
    DASHBOARD("Dashboard", Icons.Rounded.GridView),
    ORDERS("Pesanan", Icons.AutoMirrored.Rounded.ReceiptLong),
    STOCK("Stok", Icons.Rounded.Inventory2),
    PRODUCTS("Produk", Icons.Rounded.Sell),
    MORE("Lainnya", Icons.Rounded.MoreHoriz),
}

private val BarHeight = 68.dp
private val BarBottomMargin = 14.dp

@Composable
fun AppRoot(webUrl: String, initialEmail: String? = null) {
    val context = LocalContext.current.applicationContext
    val store = remember { ErpStore(automationStorage = AlertAndAgentStorage(context)) }
    val agentViewModel: OrderAgentViewModel = viewModel()
    val agentState by agentViewModel.uiState.collectAsStateWithLifecycle()
    val insightsViewModel: OrderInsightsViewModel = viewModel()
    val insightsState by insightsViewModel.uiState.collectAsStateWithLifecycle()
    val analyticsViewModel: PerformanceAnalyticsViewModel = viewModel()
    val analyticsState by analyticsViewModel.uiState.collectAsStateWithLifecycle()
    val seoViewModel: ListingSeoViewModel = viewModel()
    val seoStatesBySku by seoViewModel.statesBySku.collectAsStateWithLifecycle()
    val forecastViewModel: InventoryForecastViewModel = viewModel()
    val forecastStatesBySku by forecastViewModel.statesBySku.collectAsStateWithLifecycle()
    val skuMappingViewModel: SkuMappingAgentViewModel = viewModel()
    val skuMappingState by skuMappingViewModel.uiState.collectAsStateWithLifecycle()
    val skuMappingAutoApply by skuMappingViewModel.autoApplyHighConfidence.collectAsStateWithLifecycle()
    val skuMappingLogs by skuMappingViewModel.logs.collectAsStateWithLifecycle()
    val skuMappingBatchProgress by skuMappingViewModel.batchProgress.collectAsStateWithLifecycle()
    val skuSingleLoadingIds by skuMappingViewModel.singleLoadingIds.collectAsStateWithLifecycle()
    val skuSuggestionsByListingId by skuMappingViewModel.suggestionsByListingId.collectAsStateWithLifecycle()
    val skuSingleErrorsByListingId by skuMappingViewModel.singleErrorsByListingId.collectAsStateWithLifecycle()

    var userEmail by rememberSaveable { mutableStateOf(initialEmail) }
    var tab by rememberSaveable { mutableStateOf(Tab.DASHBOARD) }
    var orderFilter by rememberSaveable { mutableStateOf<OrderStatus?>(OrderStatus.TO_PROCESS) }
    var selectedProductSku by rememberSaveable { mutableStateOf<String?>(null) }
    var printOrderIds by rememberSaveable { mutableStateOf<List<String>?>(null) }
    var printType by rememberSaveable { mutableStateOf(OrderPrintType.PACKING_SLIP) }
    var showWeb by rememberSaveable { mutableStateOf(false) }
    var showOrderAgentSheet by rememberSaveable { mutableStateOf(false) }
    var showSkuMappingSheet by rememberSaveable { mutableStateOf(false) }
    var notifiedLowSkus by rememberSaveable { mutableStateOf(emptyList<String>()) }
    val floatingNotification = rememberFloatingNotificationController()
    val message: (String) -> Unit = { text -> floatingNotification.show(text) }

    val s = store.state

    // Evaluate subscribed SKU alerts even when not logged into the dashboard or on other tabs.
    LaunchedEffect(s.stock, s.alertSubscriptions) {
        store.evaluateSubscribedAlerts { dispatch ->
            StockAlertNotifier.showLowStockNotification(context, dispatch)
        }
    }

    // Run scheduled 5-day-a-week AI order processing when within active workday & hours.
    LaunchedEffect(
        s.agentSchedule.enabled,
        s.agentSchedule.activeDays,
        s.agentSchedule.startHour,
        s.agentSchedule.endHour,
        s.orders.size,
    ) {
        if (OrderAgentService.shouldRunScheduledCycle(s.agentSchedule)) {
            agentViewModel.runAgent(store = store, triggeredBySchedule = true) { log ->
                StockAlertNotifier.showAgentRunNotification(context, log.summary, log.processedCount)
                if (userEmail != null && log.processedCount > 0) {
                    message("AI Agent terjadwal: ${log.processedCount} pesanan diproses langsung")
                }
            }
        }
    }

    val email = userEmail
    if (email == null) {
        LoginScreen(onLogin = { userEmail = it })
        return
    }

    if (showWeb) {
        WebAppScreen(baseUrl = webUrl, startPath = "/dashboard", onExit = { showWeb = false })
        return
    }

    val showingSecondary = selectedProductSku != null || printOrderIds != null
    BackHandler(enabled = !showingSecondary && tab != Tab.DASHBOARD) { tab = Tab.DASHBOARD }

    val currentLowStock = s.products
        .map { it to store.stockOf(it.sku) }
        .filter { it.second.available <= s.lowStockThreshold }
        .sortedBy { it.second.available }
    val currentLowSkuIds = currentLowStock.map { it.first.sku }.toSet()

    LaunchedEffect(tab, showingSecondary, currentLowSkuIds, s.lowStockThreshold) {
        val stillLow = notifiedLowSkus.filter { it in currentLowSkuIds }
        if (stillLow != notifiedLowSkus) {
            notifiedLowSkus = stillLow
        }
        val stillLowSet = stillLow.toSet()
        if (tab == Tab.DASHBOARD && !showingSecondary) {
            val newlyLow = currentLowStock.filter { it.first.sku !in stillLowSet }
            if (newlyLow.isNotEmpty()) {
                notifiedLowSkus = (stillLowSet + newlyLow.map { it.first.sku }).toList()
                val preview = newlyLow.take(2).joinToString(", ") { (p, st) ->
                    "${p.name} (${st.available})"
                }
                val extra = if (newlyLow.size > 2) " +${newlyLow.size - 2} lainnya" else ""
                val alertText = "Stok menipis (≤ ${s.lowStockThreshold}): $preview$extra"
                val firstLowSku = newlyLow.first().first.sku
                floatingNotification.show(
                    message = alertText,
                    tone = FloatingNotificationTone.WARNING,
                    actionLabel = "Lihat",
                    durationMs = 6000L,
                    onAction = { selectedProductSku = firstLowSku },
                )
            }
        }
    }

    val toProcess = s.orders.count { it.status == OrderStatus.TO_PROCESS }
    Surface(color = MaterialTheme.colorScheme.background, modifier = Modifier.fillMaxSize()) {
        Box(Modifier.fillMaxSize()) {
            // Content scrolls under the floating bar; screens add LocalBottomBarInset to their bottom padding.
            CompositionLocalProvider(LocalBottomBarInset provides if (!showingSecondary) BarHeight + BarBottomMargin else 0.dp) {
                Box(Modifier.fillMaxSize().statusBarsPadding()) {
                    val activePrintIds = printOrderIds
                    val detailSku = selectedProductSku
                    if (activePrintIds != null) {
                        OrderPrintScreen(
                            store = store,
                            orderIds = activePrintIds,
                            printType = printType,
                            onChangeType = { printType = it },
                            onBack = { printOrderIds = null },
                            onMessage = message
                        )
                    } else if (detailSku != null) {
                        ProductDetailScreen(
                            store = store,
                            sku = detailSku,
                            onBack = { selectedProductSku = null },
                            onMessage = message,
                            seoState = seoStatesBySku[detailSku] ?: com.example.ai.ListingSeoUiState.Idle,
                            onGenerateSeo = { product, target, tone, highlights ->
                                seoViewModel.generate(store, product, target, tone, highlights)
                            },
                            forecastState = forecastStatesBySku[detailSku] ?: InventoryForecastUiState.Idle,
                            onGenerateForecast = { product ->
                                forecastViewModel.generateForecast(store, product)
                            },
                        )
                    } else {
                        when (tab) {
                            Tab.DASHBOARD -> DashboardScreen(
                                store = store,
                                onOpenOrders = { st -> orderFilter = st; tab = Tab.ORDERS },
                                onOpenProduct = { sku -> selectedProductSku = sku },
                                onPulled = { n -> message("$n pesanan baru ditarik dari marketplace") },
                                analyticsState = analyticsState,
                                onAnalyzePerformance = { analyticsViewModel.analyzePerformance(store) },
                            )
                            Tab.ORDERS -> OrdersScreen(
                                store = store,
                                status = orderFilter,
                                onStatusChange = { orderFilter = it },
                                onPrint = { ids, type ->
                                    printOrderIds = ids
                                    printType = type
                                },
                                onMessage = message,
                                agentState = agentState,
                                onOpenOrderAgent = { showOrderAgentSheet = true },
                                insightsState = insightsState,
                                onAnalyzeInsights = { insightsViewModel.generateInsights(store) },
                            )
                            Tab.STOCK -> StockScreen(store, userEmailHint = email, onMessage = message)
                            Tab.PRODUCTS -> ProductsScreen(
                                store = store,
                                onSelectProduct = { sku -> selectedProductSku = sku },
                                onOpenSkuMappingAgent = { showSkuMappingSheet = true },
                                autoApplyHighConfidence = skuMappingAutoApply,
                                onToggleAutoApply = { skuMappingViewModel.setAutoApplyHighConfidence(it) },
                                batchProgress = skuMappingBatchProgress,
                                singleLoadingIds = skuSingleLoadingIds,
                                suggestionsByListingId = skuSuggestionsByListingId,
                                singleErrorsByListingId = skuSingleErrorsByListingId,
                                onSuggestSingleMapping = { listing ->
                                    skuMappingViewModel.suggestMappingForListing(
                                        store = store,
                                        listing = listing,
                                        onCompleted = { sug ->
                                            message("Saran AI untuk \"${listing.title}\": ${sug.suggestedSku ?: "Perlu tinjau"} (${sug.confidencePct}%)")
                                        },
                                        onError = { err -> message(err) },
                                    )
                                },
                                onRunBatchMapping = {
                                    skuMappingViewModel.runAgent(store) { log ->
                                        if (log.autoMappedCount > 0) {
                                            message("AI Mapping: ${log.autoMappedCount} listing otomatis terhubung & stok tersinkron")
                                        } else {
                                            message(log.summary)
                                        }
                                    }
                                },
                                onApplyListingMapping = { listingId, sku ->
                                    if (skuMappingViewModel.applySingleMapping(store, listingId, sku)) {
                                        message("Listing terhubung ke SKU $sku & stok tersinkron")
                                    }
                                },
                                onMessage = message,
                            )
                            Tab.MORE -> MoreScreen(
                                store = store,
                                userEmail = email,
                                webUrl = webUrl,
                                onOpenWeb = { showWeb = true },
                                onLogout = {
                                    userEmail = null
                                    selectedProductSku = null
                                    printOrderIds = null
                                    showOrderAgentSheet = false
                                    showSkuMappingSheet = false
                                    notifiedLowSkus = emptyList()
                                    tab = Tab.DASHBOARD
                                },
                                onMessage = message,
                                analyticsState = analyticsState,
                                onAnalyzePerformance = { analyticsViewModel.analyzePerformance(store) },
                                onOpenProduct = { sku -> selectedProductSku = sku },
                            )
                        }
                    }
                }
            }
            FloatingNotificationHost(
                controller = floatingNotification,
                modifier = Modifier.align(Alignment.TopCenter),
            )
            if (!showingSecondary) {
                FloatingNavBar(
                    selected = tab,
                    ordersBadge = toProcess,
                    onSelect = { tab = it },
                    modifier = Modifier.align(Alignment.BottomCenter)
                )
            }
        }
    }

    if (showOrderAgentSheet) {
        OrderAgentSheet(
            store = store,
            agentState = agentState,
            onRunNow = {
                agentViewModel.runAgent(store = store, triggeredBySchedule = false) { log ->
                    if (log.processedCount > 0) {
                        StockAlertNotifier.showAgentRunNotification(context, log.summary, log.processedCount)
                        message("AI Agent memproses ${log.processedCount} pesanan langsung")
                    }
                }
            },
            onDismiss = {
                agentViewModel.clearError()
                showOrderAgentSheet = false
            },
            onMessage = message
        )
    }

    if (showSkuMappingSheet) {
        SkuMappingAgentSheet(
            store = store,
            agentState = skuMappingState,
            autoApplyHighConfidence = skuMappingAutoApply,
            logs = skuMappingLogs,
            batchProgress = skuMappingBatchProgress,
            onToggleAutoApply = { skuMappingViewModel.setAutoApplyHighConfidence(it) },
            onRunNow = {
                skuMappingViewModel.runAgent(store) { log ->
                    if (log.autoMappedCount > 0) {
                        message("AI Mapping: ${log.autoMappedCount} listing otomatis terhubung & stok tersinkron")
                    }
                }
            },
            onApplySingle = { listingId, sku ->
                if (skuMappingViewModel.applySingleMapping(store, listingId, sku)) {
                    message("Listing terhubung ke SKU $sku & stok tersinkron")
                }
            },
            onApplyAllPending = { logId ->
                val count = skuMappingViewModel.applyAllPending(store, logId)
                if (count > 0) {
                    message("$count listing berhasil di-mapping & stok tersinkron")
                }
            },
            onDismiss = {
                skuMappingViewModel.clearError()
                showSkuMappingSheet = false
            },
        )
    }
}

@Composable
private fun FloatingNavBar(selected: Tab, ordersBadge: Int, onSelect: (Tab) -> Unit, modifier: Modifier = Modifier) {
    val barColor = if (isDarkTheme()) NavBarDarkTheme else NavBar
    Surface(
        color = barColor,
        shape = CircleShape,
        shadowElevation = 10.dp,
        modifier = modifier
            .navigationBarsPadding()
            .padding(start = 20.dp, end = 20.dp, bottom = BarBottomMargin)
            .widthIn(max = 480.dp)
            .fillMaxWidth()
            .height(BarHeight)
    ) {
        Row(
            Modifier.padding(horizontal = 8.dp).selectableGroup(),
            horizontalArrangement = Arrangement.SpaceEvenly,
            verticalAlignment = Alignment.CenterVertically
        ) {
            Tab.entries.forEach { t ->
                NavItem(
                    tab = t,
                    selected = t == selected,
                    badge = if (t == Tab.ORDERS) ordersBadge else 0,
                    onClick = { onSelect(t) }
                )
            }
        }
    }
}

@Composable
private fun NavItem(tab: Tab, selected: Boolean, badge: Int, onClick: () -> Unit) {
    val bg by animateColorAsState(if (selected) NavActive else Color.Transparent, label = "navBg")
    val description = if (badge > 0) "${tab.label}, $badge perlu diproses" else tab.label
    Box(
        Modifier
            .size(52.dp)
            .background(bg, CircleShape)
            .selectable(selected = selected, role = Role.Tab, onClick = onClick)
            .semantics { contentDescription = description; this.selected = selected; role = Role.Tab },
        contentAlignment = Alignment.Center
    ) {
        Icon(tab.icon, contentDescription = null, tint = if (selected) White else NavIcon, modifier = Modifier.size(24.dp))
        if (badge > 0) {
            Text(
                if (badge > 99) "99+" else badge.toString(),
                color = White,
                style = MaterialTheme.typography.labelSmall,
                fontWeight = FontWeight.Bold,
                modifier = Modifier
                    .align(Alignment.TopEnd)
                    .padding(top = 4.dp, end = 2.dp)
                    .background(Color(0xFFDC2626), CircleShape)
                    .padding(horizontal = 5.dp, vertical = 0.dp)
                    .clearAndSetSemantics { }
            )
        }
    }
}
