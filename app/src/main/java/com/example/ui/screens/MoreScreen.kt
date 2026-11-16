package com.example.ui.screens

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.rounded.Logout
import androidx.compose.material.icons.automirrored.rounded.OpenInNew
import androidx.compose.material.icons.rounded.AutoAwesome
import androidx.compose.material.icons.rounded.BarChart
import androidx.compose.material.icons.rounded.CloudDone
import androidx.compose.material.icons.rounded.CloudOff
import androidx.compose.material.icons.rounded.CloudSync
import androidx.compose.material.icons.rounded.Language
import androidx.compose.material.icons.rounded.NotificationsActive
import androidx.compose.material.icons.rounded.PersonOutline
import androidx.compose.material.icons.rounded.RestartAlt
import androidx.compose.material.icons.rounded.Sync
import androidx.compose.material3.Icon
import androidx.compose.ui.draw.clip
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.material3.Button
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Slider
import androidx.compose.material3.Text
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
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.foundation.clickable
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.rounded.Speed
import androidx.compose.material3.RadioButton
import androidx.compose.material3.Surface
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.example.ai.AiModelConfig
import com.example.ai.AiSpeedProfile
import com.example.ai.PerformanceAnalyticsUiState
import com.example.data.ErpStore
import com.example.data.ReportDatePreset
import com.example.data.firebase.CloudSyncUiState
import com.example.notifications.FcmPushManager
import com.example.ui.components.ChannelBadge
import com.example.ui.components.IconBubble
import com.example.ui.components.ScreenHeader
import com.example.ui.components.SectionCard
import com.example.ui.components.SoftButton
import com.example.ui.components.channelColor
import com.example.ui.components.screenPadding
import com.example.ui.components.number
import com.example.ui.components.rupiah
import com.example.ui.components.successColor
import kotlin.math.roundToInt

@Composable
fun MoreScreen(
    store: ErpStore,
    userEmail: String,
    userDisplayName: String = "",
    cloudSyncState: CloudSyncUiState = CloudSyncUiState.Connecting,
    webUrl: String,
    onOpenWeb: () -> Unit,
    onLogout: () -> Unit,
    onMessage: (String) -> Unit,
    analyticsState: PerformanceAnalyticsUiState = PerformanceAnalyticsUiState.Idle,
    onAnalyzePerformance: () -> Unit = {},
    onOpenProduct: (String) -> Unit = {},
    onOpenPushCenter: () -> Unit = {},
) {
    val s = store.state
    var activeSubTab by rememberSaveable { mutableIntStateOf(0) }
    var selectedPreset by rememberSaveable { mutableStateOf(ReportDatePreset.LAST_30_DAYS) }
    var customStartMs by rememberSaveable { mutableStateOf<Long?>(null) }
    var customEndMs by rememberSaveable { mutableStateOf<Long?>(null) }
    var selectedCategoriesList by rememberSaveable { mutableStateOf(emptyList<String>()) }
    var selectedWarehouseId by rememberSaveable { mutableStateOf<String?>(null) }
    var activeTemplateId by rememberSaveable { mutableStateOf<String?>(null) }

    val selectedCategories = selectedCategoriesList.toSet()
    val availableCategories = remember(s.products) {
        s.products.map { it.category }.filter { it.isNotBlank() }.distinct().sorted()
    }
    val selectedWarehouse = remember(s.warehouses, selectedWarehouseId) {
        s.warehouses.firstOrNull { it.id == selectedWarehouseId }
    }

    LaunchedEffect(activeSubTab) {
        if (activeSubTab == 1 && analyticsState is PerformanceAnalyticsUiState.Idle) {
            onAnalyzePerformance()
        }
    }

    val reportSummary = remember(
        s.orders,
        s.products,
        s.stores,
        selectedPreset,
        customStartMs,
        customEndMs,
        selectedCategories,
        selectedWarehouseId,
    ) {
        computeFilteredReportSummary(
            state = s,
            datePreset = selectedPreset,
            customStartMs = customStartMs,
            customEndMs = customEndMs,
            selectedCategories = selectedCategories,
            selectedWarehouseId = selectedWarehouseId,
        )
    }
    val maxRevenue = (reportSummary.perStore.maxOfOrNull { it.revenue } ?: 0L).coerceAtLeast(1L)

    LazyColumn(contentPadding = screenPadding(), verticalArrangement = Arrangement.spacedBy(14.dp)) {
        item { ScreenHeader(title = "Laporan & Lainnya", subtitle = "Template laporan kustom, filter gudang/kategori/tanggal, analitik AI & akun") }

        item {
            ReportsSubTabRow(
                activeSubTab = activeSubTab,
                onSelectTab = { activeSubTab = it },
            )
        }

        if (activeSubTab == 1) {
            performanceAnalyticsContent(
                store = store,
                state = analyticsState,
                onAnalyze = onAnalyzePerformance,
                onOpenProduct = onOpenProduct,
            )
        } else {
        item {
            ReportTemplatesAndFiltersCard(
                templates = s.reportTemplates,
                activeTemplateId = activeTemplateId,
                availableCategories = availableCategories,
                warehouses = s.warehouses,
                selectedPreset = selectedPreset,
                customStartMs = customStartMs,
                customEndMs = customEndMs,
                selectedCategories = selectedCategories,
                selectedWarehouseId = selectedWarehouseId,
                onApplyTemplate = { tpl ->
                    selectedPreset = tpl.datePreset
                    customStartMs = tpl.customStartMs
                    customEndMs = tpl.customEndMs
                    selectedCategoriesList = tpl.categories.toList()
                    selectedWarehouseId = tpl.warehouseId
                    activeTemplateId = tpl.id
                    onMessage("Template \"${tpl.name}\" diterapkan")
                },
                onDeleteTemplate = { tpl ->
                    store.deleteReportTemplate(tpl.id)
                    if (activeTemplateId == tpl.id) activeTemplateId = null
                    onMessage("Template \"${tpl.name}\" dihapus")
                },
                onSelectPreset = { preset ->
                    selectedPreset = preset
                    if (preset != ReportDatePreset.CUSTOM) {
                        customStartMs = null
                        customEndMs = null
                    }
                    activeTemplateId = null
                },
                onCustomRangePicked = { startMs, endMs ->
                    customStartMs = startMs
                    customEndMs = endMs
                    selectedPreset = ReportDatePreset.CUSTOM
                    activeTemplateId = null
                },
                onToggleCategory = { cat ->
                    selectedCategoriesList = if (cat == null) {
                        emptyList()
                    } else if (cat in selectedCategories) {
                        selectedCategoriesList - cat
                    } else {
                        selectedCategoriesList + cat
                    }
                    activeTemplateId = null
                },
                onSelectWarehouse = { whId ->
                    selectedWarehouseId = whId
                    activeTemplateId = null
                },
                onSaveTemplate = { name ->
                    val created = store.saveReportTemplate(
                        name = name,
                        datePreset = selectedPreset,
                        customStartMs = customStartMs,
                        customEndMs = customEndMs,
                        categories = selectedCategories,
                        warehouseId = selectedWarehouseId,
                    )
                    activeTemplateId = created.id
                    onMessage("Template \"${created.name}\" tersimpan")
                },
                onResetFilters = {
                    selectedPreset = ReportDatePreset.LAST_30_DAYS
                    customStartMs = null
                    customEndMs = null
                    selectedCategoriesList = emptyList()
                    selectedWarehouseId = null
                    activeTemplateId = null
                },
            )
        }

        item {
            val whTitle = selectedWarehouse?.let { "${it.name} (${it.city})" } ?: "Semua gudang"
            val catTitle = if (selectedCategories.isEmpty()) "Semua kategori" else selectedCategories.joinToString(", ")
            SectionCard(
                "Laporan per toko (${reportSummary.rangeLabel})",
                trailing = { IconBubble(Icons.Rounded.BarChart) },
            ) {
                Text(
                    "Filter aktif: $whTitle · $catTitle · ${number(reportSummary.totalOrders)} pesanan (${number(reportSummary.totalUnits)} unit)",
                    style = MaterialTheme.typography.labelSmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                )
                Row(
                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                    modifier = Modifier.fillMaxWidth(),
                ) {
                    Column(
                        Modifier
                            .weight(1f)
                            .background(MaterialTheme.colorScheme.surfaceVariant.copy(alpha = 0.6f), androidx.compose.foundation.shape.RoundedCornerShape(12.dp))
                            .padding(horizontal = 10.dp, vertical = 8.dp),
                    ) {
                        Text("Total Omzet", style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                        Text(rupiah(reportSummary.totalRevenue), style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.Bold)
                    }
                    Column(
                        Modifier
                            .weight(1f)
                            .background(successColor().copy(alpha = 0.1f), androidx.compose.foundation.shape.RoundedCornerShape(12.dp))
                            .padding(horizontal = 10.dp, vertical = 8.dp),
                    ) {
                        Text("Est. Laba Kotor", style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                        Text(rupiah(reportSummary.estimatedProfit), style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.Bold, color = successColor())
                    }
                }
                reportSummary.perStore.forEach { metric ->
                    Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            Column(Modifier.weight(1f)) {
                                ChannelBadge(metric.store.channel)
                                Text(metric.store.name, style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                            }
                            Column(horizontalAlignment = Alignment.End) {
                                Text(rupiah(metric.revenue), style = MaterialTheme.typography.labelLarge)
                                Text("${number(metric.orderCount)} pesanan", style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                            }
                        }
                        Box(
                            Modifier
                                .fillMaxWidth()
                                .height(6.dp)
                                .clip(CircleShape)
                                .background(MaterialTheme.colorScheme.surfaceVariant)
                        ) {
                            Box(
                                Modifier
                                    .fillMaxWidth(metric.revenue.toFloat() / maxRevenue)
                                    .fillMaxHeight()
                                    .clip(CircleShape)
                                    .background(channelColor(metric.store.channel))
                            )
                        }
                    }
                }
                if (reportSummary.perCategory.isNotEmpty()) {
                    HorizontalDivider(color = MaterialTheme.colorScheme.outlineVariant)
                    CategoryBreakdownStrip(
                        categories = reportSummary.perCategory,
                        totalRevenue = reportSummary.totalRevenue,
                    )
                }
                SoftButton(onClick = { activeSubTab = 1 }, modifier = Modifier.fillMaxWidth()) {
                    Icon(Icons.Rounded.AutoAwesome, contentDescription = null, modifier = Modifier.size(18.dp))
                    Spacer(Modifier.width(8.dp))
                    Text("Buka AI Performance Analytics")
                }
            }
        }

        item {
            SectionCard("Sinkronisasi stok", trailing = { IconBubble(Icons.Rounded.Sync) }) {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Text("Stok yang ditampilkan di marketplace", style = MaterialTheme.typography.bodyMedium, modifier = Modifier.weight(1f))
                    Text(
                        "${s.stockPushPercent}%",
                        style = MaterialTheme.typography.titleMedium,
                        color = MaterialTheme.colorScheme.primary
                    )
                }
                Slider(
                    value = s.stockPushPercent.toFloat(),
                    onValueChange = { store.setStockPushPercent((it / 5f).roundToInt() * 5) },
                    valueRange = 0f..100f,
                    modifier = Modifier.semantics { contentDescription = "Stok yang ditampilkan di marketplace: ${s.stockPushPercent}%" }
                )
                Text(
                    "Contoh 90%: sisakan 10% sebagai cadangan supaya tidak oversell saat banyak pesanan masuk bersamaan.",
                    style = MaterialTheme.typography.labelSmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant
                )
            }
        }

        item {
            val fcmState by FcmPushManager.uiState.collectAsStateWithLifecycle()
            val activeTopicsCount = (if (fcmState.lowStockTopicEnabled) 1 else 0) +
                (if (fcmState.newOrderTopicEnabled) 1 else 0)
            SectionCard("Notifikasi Push (FCM)", trailing = { IconBubble(Icons.Rounded.NotificationsActive) }) {
                Text(
                    "${fcmState.status.label} · $activeTopicsCount/2 topik aktif" +
                        if (fcmState.unreadCount > 0) " · ${fcmState.unreadCount} belum dibaca" else "",
                    style = MaterialTheme.typography.bodyMedium,
                    fontWeight = FontWeight.Medium,
                )
                Text(
                    "Kelola token Firebase Cloud Messaging, langganan topik stok menipis & pesanan baru, serta uji notifikasi push real-time.",
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                )
                SoftButton(onClick = onOpenPushCenter, modifier = Modifier.fillMaxWidth()) {
                    Icon(Icons.Rounded.NotificationsActive, contentDescription = null, modifier = Modifier.size(18.dp))
                    Spacer(Modifier.width(8.dp))
                    Text("Kelola Push Notification (FCM)")
                }
            }
        }

        item {
            val activeAiProfile by AiModelConfig.profile.collectAsStateWithLifecycle()
            val scheme = MaterialTheme.colorScheme
            SectionCard("Model Gemini AI", trailing = { IconBubble(Icons.Rounded.Speed) }) {
                Text(
                    "Pilih kecepatan model untuk AI Agent, Insights, SEO & Peramalan. Default menggunakan Flash-Lite agar respons jauh di bawah 60 detik.",
                    style = MaterialTheme.typography.bodySmall,
                    color = scheme.onSurfaceVariant,
                )
                AiSpeedProfile.entries.forEach { prof ->
                    val selected = prof == activeAiProfile
                    Surface(
                        shape = RoundedCornerShape(14.dp),
                        color = if (selected) scheme.primaryContainer.copy(alpha = 0.65f) else scheme.surfaceVariant.copy(alpha = 0.45f),
                        border = BorderStroke(
                            1.dp,
                            if (selected) scheme.primary else scheme.outlineVariant,
                        ),
                        modifier = Modifier
                            .fillMaxWidth()
                            .clip(RoundedCornerShape(14.dp))
                            .clickable {
                                AiModelConfig.setProfile(prof)
                                onMessage("Model AI disetel ke ${prof.modelName}")
                            },
                    ) {
                        Row(
                            Modifier.padding(horizontal = 12.dp, vertical = 10.dp),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(8.dp),
                        ) {
                            RadioButton(selected = selected, onClick = null)
                            Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(2.dp)) {
                                Text(
                                    "${prof.shortLabel} · ${prof.modelName}",
                                    style = MaterialTheme.typography.labelLarge,
                                    fontWeight = FontWeight.SemiBold,
                                )
                                Text(
                                    prof.description,
                                    style = MaterialTheme.typography.labelSmall,
                                    color = scheme.onSurfaceVariant,
                                )
                            }
                        }
                    }
                }
            }
        }

        item {
            SectionCard("Versi web", trailing = { IconBubble(Icons.Rounded.Language) }) {
                Text(
                    "Buka Drack Omni versi web ($webUrl) di dalam aplikasi. Memerlukan website yang sudah online.",
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant
                )
                SoftButton(onClick = onOpenWeb, modifier = Modifier.fillMaxWidth()) {
                    Icon(Icons.AutoMirrored.Rounded.OpenInNew, contentDescription = null, modifier = Modifier.size(18.dp))
                    Spacer(Modifier.width(8.dp))
                    Text("Buka versi web")
                }
            }
        }

        item {
            val scheme = MaterialTheme.colorScheme
            SectionCard("Akun & Cloud Firestore", trailing = { IconBubble(Icons.Rounded.PersonOutline) }) {
                if (userDisplayName.isNotBlank()) {
                    Text(userDisplayName, style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.SemiBold)
                }
                Text("Masuk via Google sebagai $userEmail", style = MaterialTheme.typography.bodyMedium)
                val (syncIcon, syncLabel, syncTint) = when (cloudSyncState) {
                    is CloudSyncUiState.Connecting -> Triple(
                        Icons.Rounded.CloudSync,
                        "Menghubungkan ke Cloud Firestore...",
                        scheme.primary,
                    )
                    is CloudSyncUiState.Synced -> Triple(
                        Icons.Rounded.CloudDone,
                        "Cloud Firestore aktif · Tersinkronisasi per akun Google",
                        successColor(),
                    )
                    is CloudSyncUiState.Error -> Triple(
                        Icons.Rounded.CloudOff,
                        "Sinkronisasi cloud tertunda: ${cloudSyncState.message}",
                        scheme.error,
                    )
                }
                Surface(
                    shape = RoundedCornerShape(12.dp),
                    color = syncTint.copy(alpha = 0.1f),
                    border = BorderStroke(0.5.dp, syncTint.copy(alpha = 0.3f)),
                    modifier = Modifier.fillMaxWidth(),
                ) {
                    Row(
                        Modifier.padding(horizontal = 12.dp, vertical = 10.dp),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(8.dp),
                    ) {
                        Icon(syncIcon, contentDescription = null, tint = syncTint, modifier = Modifier.size(18.dp))
                        Text(syncLabel, style = MaterialTheme.typography.labelMedium, color = syncTint)
                    }
                }
                OutlinedButton(
                    onClick = { store.reset(); onMessage("Data demo direset") },
                    modifier = Modifier.fillMaxWidth().heightIn(min = 48.dp),
                    border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant)
                ) {
                    Icon(Icons.Rounded.RestartAlt, contentDescription = null, modifier = Modifier.size(18.dp))
                    Spacer(Modifier.width(8.dp))
                    Text("Reset data demo")
                }
                Button(onClick = onLogout, modifier = Modifier.fillMaxWidth().heightIn(min = 48.dp)) {
                    Icon(Icons.AutoMirrored.Rounded.Logout, contentDescription = null, modifier = Modifier.size(18.dp))
                    Spacer(Modifier.width(8.dp))
                    Text("Keluar")
                }
            }
        }
        }
    }
}
