package com.example.ui

import androidx.activity.compose.BackHandler
import androidx.compose.animation.animateColorAsState
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.selection.selectable
import androidx.compose.foundation.selection.selectableGroup
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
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
import androidx.compose.runtime.key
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
import com.example.ui.theme.NavBar
import com.example.ui.theme.NavBarDarkTheme
import com.example.ui.theme.NavIcon
import com.example.ui.theme.White
import com.example.ui.web.WebAppScreen
import com.google.firebase.auth.FirebaseAuth
import com.google.firebase.auth.FirebaseUser
import com.google.firebase.firestore.FirebaseFirestore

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
                                onPulled = { n ->
                                    if (n == 0) {
                                        message("Belum ada pesanan baru dari marketplace")
                                    }
                                },
                                analyticsState = analyticsState,
                                onAnalyzePerformance = { analyticsViewModel.analyzePerformance(store) },
                                pushUnreadCount = fcmState.unreadCount,
                                onOpenPushCenter = { showPushCenterSheet = true },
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

@Composable
private fun FloatingNavBar(selected: Tab, ordersBadge: Int, onSelect: (Tab) -> Unit, modifier: Modifier = Modifier) {
    val dark = isDarkTheme()
    val barColor = if (dark) NavBarDarkTheme else NavBar
    val scheme = MaterialTheme.colorScheme
    Surface(
        color = barColor,
        shape = RoundedCornerShape(32.dp),
        border = BorderStroke(0.5.dp, scheme.outlineVariant.copy(alpha = 0.85f)),
        shadowElevation = 14.dp,
        modifier = modifier
            .navigationBarsPadding()
            .padding(start = 16.dp, end = 16.dp, bottom = BarBottomMargin)
            .widthIn(max = 500.dp)
            .fillMaxWidth()
            .height(BarHeight)
    ) {
        Row(
            Modifier
                .fillMaxSize()
                .padding(horizontal = 6.dp)
                .selectableGroup(),
            horizontalArrangement = Arrangement.spacedBy(2.dp),
            verticalAlignment = Alignment.CenterVertically
        ) {
            Tab.entries.forEach { t ->
                NavItem(
                    tab = t,
                    selected = t == selected,
                    badge = if (t == Tab.ORDERS) ordersBadge else 0,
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
    badge: Int,
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
) {
    val scheme = MaterialTheme.colorScheme
    val pillColor by animateColorAsState(
        targetValue = if (selected) scheme.primary.copy(alpha = 0.12f) else Color.Transparent,
        label = "navBg",
    )
    val tintColor by animateColorAsState(
        targetValue = if (selected) scheme.primary else NavIcon,
        label = "navTint",
    )
    val description = if (badge > 0) "${tab.label}, $badge perlu diproses" else tab.label
    Box(
        modifier
            .heightIn(min = 52.dp)
            .clip(RoundedCornerShape(24.dp))
            .background(pillColor)
            .selectable(selected = selected, role = Role.Tab, onClick = onClick)
            .semantics { contentDescription = description; this.selected = selected; role = Role.Tab }
            .padding(vertical = 6.dp),
        contentAlignment = Alignment.Center
    ) {
        Column(
            horizontalAlignment = Alignment.CenterHorizontally,
            verticalArrangement = Arrangement.spacedBy(2.dp),
        ) {
            Icon(tab.icon, contentDescription = null, tint = tintColor, modifier = Modifier.size(21.dp))
            Text(
                tab.label,
                color = tintColor,
                fontSize = 10.sp,
                lineHeight = 12.sp,
                fontWeight = if (selected) FontWeight.SemiBold else FontWeight.Medium,
                maxLines = 1,
            )
        }
        if (badge > 0) {
            Text(
                if (badge > 99) "99+" else badge.toString(),
                color = White,
                style = MaterialTheme.typography.labelSmall,
                fontWeight = FontWeight.Bold,
                modifier = Modifier
                    .align(Alignment.TopEnd)
                    .padding(top = 2.dp, end = 6.dp)
                    .background(scheme.error, CircleShape)
                    .padding(horizontal = 5.dp, vertical = 0.dp)
                    .clearAndSetSemantics { }
            )
        }
    }
}
