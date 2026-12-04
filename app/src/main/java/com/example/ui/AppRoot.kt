package com.example.ui

import androidx.activity.compose.BackHandler
import androidx.compose.animation.animateColorAsState
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.asPaddingValues
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.navigationBars
import androidx.compose.foundation.layout.offset
import androidx.compose.material.icons.rounded.Menu
import androidx.compose.material.icons.rounded.SpaceDashboard
import androidx.compose.material.icons.rounded.Warehouse
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.RectangleShape
import com.example.ui.components.CountTag
import com.example.ui.components.LocalUserInitials
import com.example.ui.components.cappedSp
import com.example.ui.theme.Drack
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.selection.selectable
import androidx.compose.foundation.selection.selectableGroup
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.rounded.ReceiptLong
import androidx.compose.material.icons.rounded.Inventory2
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.role
import androidx.compose.ui.semantics.selected
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.credentials.CredentialManager
import androidx.lifecycle.ViewModelProvider.AndroidViewModelFactory.Companion.APPLICATION_KEY
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewmodel.compose.viewModel
import androidx.lifecycle.viewmodel.initializer
import androidx.lifecycle.viewmodel.viewModelFactory
import com.example.PushDeepLink
import com.example.R
import com.example.ai.InventoryForecastUiState
import com.example.ai.InventoryForecastViewModel
import com.example.ai.ListingSeoViewModel
import com.example.ai.OrderAgentService
import com.example.ai.OrderAgentViewModel
import com.example.ai.OrderInsightsViewModel
import com.example.ai.PerformanceAnalyticsViewModel
import com.example.ai.SkuMappingAgentViewModel
import com.example.auth.authStateFlow
import com.example.auth.signOutFromGoogle
import com.example.data.AlertAndAgentStorage
import com.example.data.ErpStore
import com.example.data.OrderStatus
import com.example.data.firebase.ErpCloudSyncViewModel
import com.example.data.firebase.ErpFirestoreRepository
import com.example.notifications.FcmPushManager
import com.example.notifications.PushAlertCategory
import com.example.ui.components.FloatingNotificationHost
import com.example.ui.components.FloatingNotificationTone
import com.example.ui.components.LocalBottomBarInset
import com.example.ui.components.OrderAgentSheet
import com.example.ui.components.PushNotificationsSheet
import com.example.ui.components.SkuMappingAgentSheet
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
import com.example.ui.web.WebAppScreen
import com.google.firebase.auth.FirebaseAuth
import com.google.firebase.auth.FirebaseUser
import com.google.firebase.firestore.FirebaseFirestore

/**
 * Hubs as on the web (web/components/sidebar.tsx NAV_HUBS): the four daily hubs in the bottom bar,
 * and "Lainnya" for Laporan, AI, Pengaturan, the web version and Tentang.
 */
private enum class Tab(val label: String, val icon: ImageVector) {
    DASHBOARD("Dashboard", Icons.Rounded.SpaceDashboard),
    ORDERS("Pesanan", Icons.AutoMirrored.Rounded.ReceiptLong),
    STOCK("Stok", Icons.Rounded.Warehouse),
    CATALOG("Katalog", Icons.Rounded.Inventory2),
    MORE("Lainnya", Icons.Rounded.Menu),
}

private val BarHeight = 60.dp

private fun initialsOf(name: String): String =
    name.split(' ', '.', '_').filter { it.isNotBlank() }.take(2).joinToString("") { it.first().uppercase() }.ifBlank { "DO" }

@Composable
fun AppRoot(
    webUrl: String,
    pendingDeepLink: PushDeepLink? = null,
    onConsumeDeepLink: () -> Unit = {},
) {
    val auth = remember { FirebaseAuth.getInstance() }
    val currentUser by auth.authStateFlow().collectAsStateWithLifecycle(initialValue = auth.currentUser)

    val user = currentUser
    if (user == null) {
        // Strict Auth Gate: no feature ViewModels, ErpStore sync, or Firestore listeners run while unauthenticated.
        LoginScreen(onAuthSuccess = {})
        return
    }

    val uid = user.uid
    key(uid) {
        AuthenticatedAppContent(
            currentUser = user,
            webUrl = webUrl,
            pendingDeepLink = pendingDeepLink,
            onConsumeDeepLink = onConsumeDeepLink,
        )
    }
}

@Composable
private fun AuthenticatedAppContent(
    currentUser: FirebaseUser,
    webUrl: String,
    pendingDeepLink: PushDeepLink?,
    onConsumeDeepLink: () -> Unit,
) {
    val activityContext = LocalContext.current
    val appContext = activityContext.applicationContext
    val authScope = rememberCoroutineScope()
    val credentialManager = remember(activityContext) { CredentialManager.create(activityContext) }

    val uid = currentUser.uid
    val email = currentUser.email?.takeIf { it.isNotBlank() } ?: "user@drack.site"
    val displayName = currentUser.displayName?.takeIf { it.isNotBlank() } ?: email.substringBefore('@')

    val store = remember(uid) { ErpStore(automationStorage = AlertAndAgentStorage(appContext)) }
    val cloudSyncViewModel: ErpCloudSyncViewModel = viewModel(
        key = uid,
        factory = viewModelFactory {
            initializer {
                val app = checkNotNull(this[APPLICATION_KEY]) {
                    "APPLICATION_KEY missing from CreationExtras"
                }
                val databaseId = app.getString(R.string.firestore_database_id)
                val db = FirebaseFirestore.getInstance(databaseId)
                ErpCloudSyncViewModel(
                    repository = ErpFirestoreRepository(db = db, auth = FirebaseAuth.getInstance()),
                    currentUserId = uid,
                    userDisplayName = displayName,
                    userEmail = email,
                    store = store,
                )
            }
        }
    )
    val cloudSyncState by cloudSyncViewModel.syncState.collectAsStateWithLifecycle()

    val agentViewModel: OrderAgentViewModel = viewModel(key = "agent_$uid")
    val agentState by agentViewModel.uiState.collectAsStateWithLifecycle()
    val insightsViewModel: OrderInsightsViewModel = viewModel(key = "insights_$uid")
    val insightsState by insightsViewModel.uiState.collectAsStateWithLifecycle()
    val analyticsViewModel: PerformanceAnalyticsViewModel = viewModel(key = "analytics_$uid")
    val analyticsState by analyticsViewModel.uiState.collectAsStateWithLifecycle()
    val seoViewModel: ListingSeoViewModel = viewModel(key = "seo_$uid")
    val seoStatesBySku by seoViewModel.statesBySku.collectAsStateWithLifecycle()
    val forecastViewModel: InventoryForecastViewModel = viewModel(key = "forecast_$uid")
    val forecastStatesBySku by forecastViewModel.statesBySku.collectAsStateWithLifecycle()
    val skuMappingViewModel: SkuMappingAgentViewModel = viewModel(key = "mapping_$uid")
    val skuMappingState by skuMappingViewModel.uiState.collectAsStateWithLifecycle()
    val skuMappingAutoApply by skuMappingViewModel.autoApplyHighConfidence.collectAsStateWithLifecycle()
    val skuMappingLogs by skuMappingViewModel.logs.collectAsStateWithLifecycle()
    val skuMappingBatchProgress by skuMappingViewModel.batchProgress.collectAsStateWithLifecycle()
    val skuSingleLoadingIds by skuMappingViewModel.singleLoadingIds.collectAsStateWithLifecycle()
    val skuSuggestionsByListingId by skuMappingViewModel.suggestionsByListingId.collectAsStateWithLifecycle()
    val skuSingleErrorsByListingId by skuMappingViewModel.singleErrorsByListingId.collectAsStateWithLifecycle()

    var tab by rememberSaveable(uid) { mutableStateOf(Tab.DASHBOARD) }
    var orderFilter by rememberSaveable(uid) { mutableStateOf<OrderStatus?>(OrderStatus.TO_PROCESS) }
    var selectedProductSku by rememberSaveable(uid) { mutableStateOf<String?>(null) }
    var printOrderIds by rememberSaveable(uid) { mutableStateOf<List<String>?>(null) }
    var printType by rememberSaveable(uid) { mutableStateOf(OrderPrintType.PACKING_SLIP) }
    var showWeb by rememberSaveable(uid) { mutableStateOf(false) }
    var showOrderAgentSheet by rememberSaveable(uid) { mutableStateOf(false) }
    var showSkuMappingSheet by rememberSaveable(uid) { mutableStateOf(false) }
    var showPushCenterSheet by rememberSaveable(uid) { mutableStateOf(false) }
    var notifiedLowSkus by rememberSaveable(uid) { mutableStateOf(emptyList<String>()) }
    val floatingNotification = rememberFloatingNotificationController()
    val message: (String) -> Unit = { text -> floatingNotification.show(text) }

    val fcmState by FcmPushManager.uiState.collectAsStateWithLifecycle()
    val s = store.state

    LaunchedEffect(Unit) {
        FcmPushManager.initialize(appContext)
    }

    // Show immediate floating in-app alert whenever an FCM or real-time push event arrives.
    LaunchedEffect(Unit) {
        FcmPushManager.liveEvents.collect { event ->
            val isLowStock = event.category == PushAlertCategory.LOW_STOCK
            floatingNotification.show(
                message = "${event.title} — ${event.body}",
                tone = if (isLowStock) FloatingNotificationTone.WARNING else FloatingNotificationTone.INFO,
                actionLabel = if (isLowStock) "Lihat SKU" else "Pesanan",
                durationMs = 5500L,
                onAction = {
                    FcmPushManager.markRead(appContext, event.id)
                    if (isLowStock) {
                        val sku = event.sku
                        if (!sku.isNullOrBlank() && store.state.products.any { it.sku == sku }) {
                            selectedProductSku = sku
                        } else {
                            selectedProductSku = null
                            tab = Tab.STOCK
                        }
                    } else {
                        selectedProductSku = null
                        printOrderIds = null
                        orderFilter = OrderStatus.TO_PROCESS
                        tab = Tab.ORDERS
                    }
                },
            )
        }
    }

    // Detect newly arrived marketplace orders and trigger real-time push alerts.
    var knownOrderIds by remember { mutableStateOf(s.orders.map { it.id }.toSet()) }
    LaunchedEffect(s.orders) {
        val currentIds = s.orders.map { it.id }.toSet()
        val arrived = s.orders.filter { it.id !in knownOrderIds }
        if (arrived.isNotEmpty() && knownOrderIds.isNotEmpty()) {
            FcmPushManager.notifyOrderArrivalRealtime(
                context = appContext,
                newOrders = arrived,
                storesById = s.stores.associateBy { it.id },
            )
        }
        knownOrderIds = currentIds
    }

    // Handle deep links when user taps a push notification in Android system shade.
    LaunchedEffect(pendingDeepLink, uid) {
        val link = pendingDeepLink ?: return@LaunchedEffect
        when (link.target) {
            StockAlertNotifier.NAV_TARGET_ORDERS -> {
                selectedProductSku = null
                printOrderIds = null
                orderFilter = OrderStatus.TO_PROCESS
                tab = Tab.ORDERS
            }
            StockAlertNotifier.NAV_TARGET_STOCK -> {
                printOrderIds = null
                val sku = link.sku
                if (!sku.isNullOrBlank() && s.products.any { it.sku == sku }) {
                    selectedProductSku = sku
                } else {
                    selectedProductSku = null
                    tab = Tab.STOCK
                }
            }
        }
        onConsumeDeepLink()
    }

    // Evaluate subscribed SKU alerts while signed in.
    LaunchedEffect(s.stock, s.alertSubscriptions) {
        store.evaluateSubscribedAlerts { dispatch ->
            val notified = StockAlertNotifier.showLowStockNotification(appContext, dispatch)
            FcmPushManager.notifyLowStockRealtime(
                context = appContext,
                productName = dispatch.productName,
                sku = dispatch.sku,
                available = dispatch.available,
                threshold = dispatch.threshold,
                postSystemNotification = !notified,
            )
            notified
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
                StockAlertNotifier.showAgentRunNotification(appContext, log.summary, log.processedCount)
                if (log.processedCount > 0) {
                    message("AI Agent terjadwal: ${log.processedCount} pesanan diproses langsung")
                }
            }
        }
    }

    if (showWeb) {
        WebAppScreen(baseUrl = webUrl, startPath = "/", onExit = { showWeb = false })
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
    val unmappedListings = s.listings.count { it.sku == null }
    val navInset = WindowInsets.navigationBars.asPaddingValues().calculateBottomPadding()
    Surface(color = MaterialTheme.colorScheme.background, modifier = Modifier.fillMaxSize()) {
        Box(Modifier.fillMaxSize()) {
            CompositionLocalProvider(
                LocalBottomBarInset provides if (!showingSecondary) BarHeight + navInset else 0.dp,
                LocalUserInitials provides initialsOf(displayName),
            ) {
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
                                onPulled = { n ->
                                    if (n == 0) {
                                        message("Belum ada pesanan baru dari marketplace")
                                    }
                                },
                                analyticsState = analyticsState,
                                onAnalyzePerformance = { analyticsViewModel.analyzePerformance(store) },
                                pushUnreadCount = fcmState.unreadCount,
                                onOpenPushCenter = { showPushCenterSheet = true },
                                onOpenListings = { tab = Tab.CATALOG },
                                onOpenStock = { tab = Tab.STOCK },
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
                            Tab.CATALOG -> ProductsScreen(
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
                                onApplyBulkSingleSkuMapping = { listingIds, sku ->
                                    val count = skuMappingViewModel.applyBatchSingleSkuMapping(store, listingIds, sku)
                                    if (count > 0) {
                                        message("$count listing berhasil di-mapping ke SKU $sku & stok tersinkron")
                                    }
                                },
                                onMessage = message,
                            )
                            Tab.MORE -> MoreScreen(
                                store = store,
                                userEmail = email,
                                userDisplayName = displayName,
                                cloudSyncState = cloudSyncState,
                                webUrl = webUrl,
                                onOpenWeb = { showWeb = true },
                                onLogout = {
                                    signOutFromGoogle(
                                        credentialManager = credentialManager,
                                        scope = authScope,
                                    )
                                },
                                onMessage = message,
                                analyticsState = analyticsState,
                                onAnalyzePerformance = { analyticsViewModel.analyzePerformance(store) },
                                onOpenProduct = { sku -> selectedProductSku = sku },
                                onOpenPushCenter = { showPushCenterSheet = true },
                                onOpenOrderAgent = { showOrderAgentSheet = true },
                                onOpenSkuMapping = { showSkuMappingSheet = true },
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
                SoftBottomBar(
                    selected = tab,
                    ordersCount = toProcess,
                    catalogCount = unmappedListings,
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
                        StockAlertNotifier.showAgentRunNotification(appContext, log.summary, log.processedCount)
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

    if (showPushCenterSheet) {
        PushNotificationsSheet(
            store = store,
            onDismiss = { showPushCenterSheet = false },
            onNavigateToOrders = {
                showPushCenterSheet = false
                selectedProductSku = null
                printOrderIds = null
                orderFilter = OrderStatus.TO_PROCESS
                tab = Tab.ORDERS
            },
            onNavigateToStock = { sku ->
                showPushCenterSheet = false
                printOrderIds = null
                if (!sku.isNullOrBlank() && store.state.products.any { it.sku == sku }) {
                    selectedProductSku = sku
                } else {
                    selectedProductSku = null
                    tab = Tab.STOCK
                }
            },
            onMessage = message,
        )
    }
}

/**
 * Phone bottom bar like the web's MobileNav: on the soft base with a faint upward shadow; the
 * current hub is blue and bold with a 2dp bar on its top edge. Counts sit on Pesanan (to process)
 * and Katalog (listings not mapped) as square tags.
 */
@Composable
private fun SoftBottomBar(
    selected: Tab,
    ordersCount: Int,
    catalogCount: Int,
    onSelect: (Tab) -> Unit,
    modifier: Modifier = Modifier,
) {
    val c = Drack.colors
    Column(
        modifier
            .fillMaxWidth()
            .drawBehind {
                val h = 12.dp.toPx()
                drawRect(
                    Brush.verticalGradient(listOf(Color.Transparent, c.softShade.copy(alpha = 0.55f)), startY = -h, endY = 0f),
                    topLeft = Offset(0f, -h),
                    size = Size(size.width, h),
                )
            }
            .background(c.base)
            .border(width = 1.dp, color = c.softEdge, shape = RectangleShape)
            .navigationBarsPadding()
    ) {
        Row(
            Modifier
                .fillMaxWidth()
                .height(BarHeight)
                .selectableGroup(),
            verticalAlignment = Alignment.CenterVertically
        ) {
            Tab.entries.forEach { t ->
                val count = when (t) {
                    Tab.ORDERS -> ordersCount
                    Tab.CATALOG -> catalogCount
                    else -> 0
                }
                NavItem(
                    tab = t,
                    selected = t == selected,
                    count = count,
                    onClick = { onSelect(t) },
                    modifier = Modifier.weight(1f),
                )
            }
        }
    }
}

@Composable
private fun NavItem(
    tab: Tab,
    selected: Boolean,
    count: Int,
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
) {
    val scheme = MaterialTheme.colorScheme
    val c = Drack.colors
    val tint by animateColorAsState(
        targetValue = if (selected) scheme.primary else scheme.onSurfaceVariant,
        label = "navTint",
    )
    val countNote = when (tab) {
        Tab.ORDERS -> "perlu diproses"
        Tab.CATALOG -> "listing belum di-mapping"
        else -> ""
    }
    val description = if (count > 0) "${tab.label}, $count $countNote" else tab.label
    Box(
        modifier
            .fillMaxHeight()
            .selectable(selected = selected, role = Role.Tab, onClick = onClick)
            .semantics { contentDescription = description; this.selected = selected; role = Role.Tab },
        contentAlignment = Alignment.Center
    ) {
        if (selected) {
            Box(
                Modifier
                    .align(Alignment.TopCenter)
                    .padding(horizontal = 12.dp)
                    .fillMaxWidth()
                    .height(2.dp)
                    .background(scheme.primary)
            )
        }
        Column(
            horizontalAlignment = Alignment.CenterHorizontally,
            verticalArrangement = Arrangement.spacedBy(2.dp),
        ) {
            Box {
                Icon(tab.icon, contentDescription = null, tint = tint, modifier = Modifier.size(22.dp))
                if (count > 0) {
                    val bg = if (tab == Tab.ORDERS) c.warning else scheme.error
                    CountTag(
                        count,
                        container = bg,
                        content = scheme.onError,
                        modifier = Modifier
                            .align(Alignment.TopStart)
                            .offset(x = 14.dp, y = (-6).dp)
                    )
                }
            }
            Text(
                tab.label,
                color = tint,
                fontSize = cappedSp(12f),
                lineHeight = 14.sp,
                fontWeight = if (selected) FontWeight.SemiBold else FontWeight.Medium,
                maxLines = 1,
                modifier = Modifier.clearAndSetSemantics { },
            )
        }
    }
}
