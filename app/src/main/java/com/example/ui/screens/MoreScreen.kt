package com.example.ui.screens

import android.content.ActivityNotFoundException
import android.content.Intent
import androidx.activity.compose.BackHandler
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyListScope
import androidx.compose.foundation.selection.selectable
import androidx.compose.foundation.selection.selectableGroup
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.rounded.ArrowBack
import androidx.compose.material.icons.automirrored.rounded.KeyboardArrowRight
import androidx.compose.material.icons.automirrored.rounded.Logout
import androidx.compose.material.icons.automirrored.rounded.OpenInNew
import androidx.compose.material.icons.rounded.AutoAwesome
import androidx.compose.material.icons.rounded.BarChart
import androidx.compose.material.icons.rounded.CloudDone
import androidx.compose.material.icons.rounded.CloudOff
import androidx.compose.material.icons.rounded.CloudSync
import androidx.compose.material.icons.rounded.Language
import androidx.compose.material.icons.rounded.Link
import androidx.compose.material.icons.rounded.NotificationsActive
import androidx.compose.material.icons.rounded.RestartAlt
import androidx.compose.material.icons.rounded.SmartToy
import androidx.compose.material.icons.rounded.Speed
import androidx.compose.material3.Button
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.RadioButton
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
import androidx.compose.ui.draw.clip
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.core.net.toUri
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.example.BuildConfig
import com.example.R
import com.example.ai.AiModelConfig
import com.example.ai.AiSpeedProfile
import com.example.ai.PerformanceAnalyticsUiState
import com.example.data.ErpStore
import com.example.data.ReportDatePreset
import com.example.data.firebase.CloudSyncUiState
import com.example.notifications.FcmPushManager
import com.example.ui.components.AppCard
import com.example.ui.components.ChannelBadge
import com.example.ui.components.ControlShape
import com.example.ui.components.Eyebrow
import com.example.ui.components.IconBubble
import com.example.ui.components.PillOption
import com.example.ui.components.ScreenHeader
import com.example.ui.components.SectionCard
import com.example.ui.components.SegmentedPills
import com.example.ui.components.SoftButton
import com.example.ui.components.channelColor
import com.example.ui.components.number
import com.example.ui.components.rupiah
import com.example.ui.components.screenPadding
import com.example.ui.components.softWell
import com.example.ui.components.successColor
import com.example.ui.theme.Drack
import com.example.ui.theme.ThemeMode
import com.example.ui.theme.ThemePreference
import java.util.Calendar
import kotlin.math.roundToInt

/** Pages inside Lainnya. The menu itself is the null page. */
private enum class MorePage(val title: String, val subtitle: String) {
    REPORTS("Laporan penjualan", "Omzet dan laba per toko, dengan filter tanggal, gudang dan kategori"),
    AI_MODEL("Model Gemini", "Kecepatan model untuk agent, insight, SEO dan ramalan stok"),
}

/** Features the web app has and this app does not (web/components/sidebar.tsx NAV_HUBS). */
private val WebOnlyFeatures = listOf(
    "Agent pesanan AI dengan persetujuan per langkah",
    "Pemasok, purchase order dan hutang pemasok",
    "Pelanggan, penawaran, faktur dan piutang",
    "Absensi, karyawan dan gaji tim",
    "Batch dan kedaluwarsa (FEFO)",
    "Produksi (BoM) dan dropship",
    "Label barcode dan rak gudang",
    "Scan packing, wave picking dan retur",
    "Kasir (POS)",
    "Pencairan, pengeluaran dan laba rugi",
    "Toko terhubung dan pengguna dengan peran",
)

/**
 * Lainnya: the hubs that do not fit the bottom bar (Laporan, AI, Pengaturan), the account, the
 * web version and Tentang, like the web's phone menu sheet.
 */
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
    onOpenOrderAgent: () -> Unit = {},
    onOpenSkuMapping: () -> Unit = {},
) {
    var page by rememberSaveable { mutableStateOf<MorePage?>(null) }
    var reportTab by rememberSaveable { mutableIntStateOf(0) }
    BackHandler(enabled = page != null) { page = null }

    when (page) {
        MorePage.REPORTS -> ReportsPage(
            store = store,
            activeSubTab = reportTab,
            onSelectTab = { reportTab = it },
            analyticsState = analyticsState,
            onAnalyzePerformance = onAnalyzePerformance,
            onOpenProduct = onOpenProduct,
            onMessage = onMessage,
            onBack = { page = null },
        )
        MorePage.AI_MODEL -> LazyColumn(contentPadding = screenPadding(), verticalArrangement = Arrangement.spacedBy(20.dp)) {
            item { SubPageHeader(MorePage.AI_MODEL, onBack = { page = null }) }
            item { AiModelCard(onMessage) }
        }
        null -> LazyColumn(contentPadding = screenPadding(), verticalArrangement = Arrangement.spacedBy(20.dp)) {
            item { ScreenHeader(title = "Lainnya", subtitle = "Laporan, AI, pengaturan, akun dan versi web") }
            item {
                SectionCard("Laporan & keuangan", trailing = { IconBubble(Icons.Rounded.BarChart) }) {
                    MenuRow(
                        icon = Icons.Rounded.BarChart,
                        title = "Laporan penjualan",
                        note = "Omzet dan laba per toko, template filter",
                        onClick = { reportTab = 0; page = MorePage.REPORTS },
                    )
                    MenuRow(
                        icon = Icons.Rounded.AutoAwesome,
                        title = "Analitik performa AI",
                        note = "Perputaran SKU dan peluang margin",
                        onClick = { reportTab = 1; page = MorePage.REPORTS },
                    )
                }
            }
            item {
                val activeAiProfile by AiModelConfig.profile.collectAsStateWithLifecycle()
                SectionCard("AI", trailing = { IconBubble(Icons.Rounded.SmartToy) }) {
                    MenuRow(Icons.Rounded.SmartToy, "Agent pesanan", "Proses antrean Perlu diproses sesuai jadwal", onOpenOrderAgent)
                    MenuRow(Icons.Rounded.Link, "Mapping SKU", "Hubungkan listing marketplace ke SKU master", onOpenSkuMapping)
                    MenuRow(Icons.Rounded.Speed, "Model Gemini", activeAiProfile.shortLabel) { page = MorePage.AI_MODEL }
                }
            }
            item { SettingsCard(store, onOpenPushCenter) }
            item { AccountCard(store, userEmail, userDisplayName, cloudSyncState, onLogout, onMessage) }
            item { WebVersionCard(webUrl, onOpenWeb, onMessage) }
            item { AboutCard() }
        }
    }
}

@Composable
private fun SubPageHeader(page: MorePage, onBack: () -> Unit) {
    Column(Modifier.fillMaxWidth()) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            IconButton(onClick = onBack, modifier = Modifier.size(48.dp)) {
                Icon(Icons.AutoMirrored.Rounded.ArrowBack, contentDescription = "Kembali ke Lainnya")
            }
            Text("Lainnya", style = MaterialTheme.typography.labelLarge, color = MaterialTheme.colorScheme.primary)
        }
        Spacer(Modifier.height(8.dp))
        Text(page.title, style = MaterialTheme.typography.headlineMedium, modifier = Modifier.semantics { heading() })
        Spacer(Modifier.height(4.dp))
        Text(page.subtitle, style = MaterialTheme.typography.bodyMedium, color = MaterialTheme.colorScheme.onSurfaceVariant)
    }
}

/** A tappable row inside a menu tile: icon, title, one-line note and a chevron. 56dp tall. */
@Composable
private fun MenuRow(
    icon: androidx.compose.ui.graphics.vector.ImageVector,
    title: String,
    note: String,
    onClick: () -> Unit,
) {
    Row(
        Modifier
            .fillMaxWidth()
            .heightIn(min = 56.dp)
            .clip(RoundedCornerShape(12.dp))
            .clickable(onClickLabel = "Buka $title", onClick = onClick)
            .padding(vertical = 6.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Icon(icon, contentDescription = null, tint = MaterialTheme.colorScheme.primary, modifier = Modifier.size(20.dp))
        Spacer(Modifier.width(14.dp))
        Column(Modifier.weight(1f)) {
            Text(title, style = MaterialTheme.typography.titleSmall)
            Text(note, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
        }
        Icon(
            Icons.AutoMirrored.Rounded.KeyboardArrowRight,
            contentDescription = null,
            tint = MaterialTheme.colorScheme.onSurfaceVariant,
            modifier = Modifier.size(20.dp),
        )
    }
}

@Composable
private fun SettingsCard(store: ErpStore, onOpenPushCenter: () -> Unit) {
    val s = store.state
    val fcmState by FcmPushManager.uiState.collectAsStateWithLifecycle()
    val activeTopicsCount = (if (fcmState.lowStockTopicEnabled) 1 else 0) + (if (fcmState.newOrderTopicEnabled) 1 else 0)
    SectionCard("Pengaturan") {
        Text("Tampilan", style = MaterialTheme.typography.titleSmall)
        val modes = ThemeMode.entries
        SegmentedPills(
            options = modes.map { PillOption(it.label) },
            selectedIndex = modes.indexOf(ThemePreference.mode),
            onSelect = { ThemePreference.update(modes[it]) },
        )
        HorizontalDivider(color = MaterialTheme.colorScheme.outlineVariant)
        Row(verticalAlignment = Alignment.CenterVertically) {
            Text("Stok yang ditampilkan di marketplace", style = MaterialTheme.typography.titleSmall, modifier = Modifier.weight(1f))
            Text("${s.stockPushPercent}%", style = MaterialTheme.typography.titleMedium, color = MaterialTheme.colorScheme.primary)
        }
        Slider(
            value = s.stockPushPercent.toFloat(),
            onValueChange = { store.setStockPushPercent((it / 5f).roundToInt() * 5) },
            valueRange = 0f..100f,
            modifier = Modifier.semantics { contentDescription = "Stok yang ditampilkan di marketplace: ${s.stockPushPercent}%" }
        )
        Text(
            "Stok tayang = (stok fisik − stok dipesan) × ${s.stockPushPercent}%. Sisanya jadi cadangan supaya tidak oversell saat banyak pesanan masuk bersamaan.",
            style = MaterialTheme.typography.bodySmall,
            color = MaterialTheme.colorScheme.onSurfaceVariant
        )
        HorizontalDivider(color = MaterialTheme.colorScheme.outlineVariant)
        MenuRow(
            icon = Icons.Rounded.NotificationsActive,
            title = "Notifikasi push",
            note = "${fcmState.status.label} · $activeTopicsCount dari 2 topik aktif" +
                if (fcmState.unreadCount > 0) " · ${fcmState.unreadCount} belum dibaca" else "",
            onClick = onOpenPushCenter,
        )
    }
}

@Composable
private fun AccountCard(
    store: ErpStore,
    userEmail: String,
    userDisplayName: String,
    cloudSyncState: CloudSyncUiState,
    onLogout: () -> Unit,
    onMessage: (String) -> Unit,
) {
    val scheme = MaterialTheme.colorScheme
    val c = Drack.colors
    SectionCard("Akun") {
        if (userDisplayName.isNotBlank()) {
            Text(userDisplayName, style = MaterialTheme.typography.titleSmall)
        }
        Text("Masuk dengan Google sebagai $userEmail", style = MaterialTheme.typography.bodyMedium)
        val (syncIcon, syncLabel, syncTint) = when (cloudSyncState) {
            is CloudSyncUiState.Connecting -> Triple(Icons.Rounded.CloudSync, "Menghubungkan ke Cloud Firestore", scheme.primary)
            is CloudSyncUiState.Synced -> Triple(Icons.Rounded.CloudDone, "Tersinkron ke Cloud Firestore per akun Google", successColor())
            is CloudSyncUiState.Error -> Triple(Icons.Rounded.CloudOff, "Sinkronisasi tertunda: ${cloudSyncState.message}", c.danger)
        }
        Row(
            Modifier
                .fillMaxWidth()
                .softWell(12.dp)
                .padding(horizontal = 12.dp, vertical = 10.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(8.dp),
        ) {
            Icon(syncIcon, contentDescription = null, tint = syncTint, modifier = Modifier.size(18.dp))
            Text(syncLabel, style = MaterialTheme.typography.labelMedium, color = syncTint)
        }
        Button(onClick = onLogout, shape = ControlShape, modifier = Modifier.fillMaxWidth().heightIn(min = 48.dp)) {
            Icon(Icons.AutoMirrored.Rounded.Logout, contentDescription = null, modifier = Modifier.size(18.dp))
            Spacer(Modifier.width(8.dp))
            Text("Keluar")
        }
        HorizontalDivider(color = scheme.outlineVariant)
        OutlinedButton(
            onClick = { store.reset(); onMessage("Data demo direset") },
            shape = ControlShape,
            modifier = Modifier.fillMaxWidth().heightIn(min = 48.dp),
            border = BorderStroke(1.dp, c.danger.copy(alpha = 0.7f)),
        ) {
            Icon(Icons.Rounded.RestartAlt, contentDescription = null, tint = c.danger, modifier = Modifier.size(18.dp))
            Spacer(Modifier.width(8.dp))
            Text("Reset data demo", color = c.danger)
        }
        Text(
            "Mengembalikan pesanan dan stok ke data contoh. Template laporan, alert dan jadwal agent tetap tersimpan.",
            style = MaterialTheme.typography.bodySmall,
            color = scheme.onSurfaceVariant,
        )
    }
}

@Composable
private fun WebVersionCard(webUrl: String, onOpenWeb: () -> Unit, onMessage: (String) -> Unit) {
    val context = LocalContext.current
    val host = remember(webUrl) { webUrl.toUri().host ?: webUrl }
    val openError = androidx.compose.ui.res.stringResource(R.string.error_open_link)
    SectionCard("Versi web", trailing = { IconBubble(Icons.Rounded.Language) }) {
        Text(
            "Fitur yang belum ada di aplikasi ini tersedia di $host. Data contoh di aplikasi tidak ikut ke versi web.",
            style = MaterialTheme.typography.bodyMedium,
        )
        Button(onClick = onOpenWeb, shape = ControlShape, modifier = Modifier.fillMaxWidth().heightIn(min = 48.dp)) {
            Icon(Icons.Rounded.Language, contentDescription = null, modifier = Modifier.size(18.dp))
            Spacer(Modifier.width(8.dp))
            Text("Buka versi web")
        }
        SoftButton(
            onClick = {
                try {
                    context.startActivity(Intent(Intent.ACTION_VIEW, webUrl.toUri()))
                } catch (_: ActivityNotFoundException) {
                    onMessage(openError)
                }
            },
            modifier = Modifier.fillMaxWidth(),
        ) {
            Icon(Icons.AutoMirrored.Rounded.OpenInNew, contentDescription = null, modifier = Modifier.size(18.dp))
            Spacer(Modifier.width(8.dp))
            Text("Buka di browser")
        }
        Spacer(Modifier.height(2.dp))
        Eyebrow("Hanya di versi web")
        Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
            WebOnlyFeatures.forEach { feature ->
                Row(verticalAlignment = Alignment.Top) {
                    Box(
                        Modifier
                            .padding(top = 8.dp)
                            .size(5.dp)
                            .background(MaterialTheme.colorScheme.primary, RoundedCornerShape(1.dp))
                    )
                    Spacer(Modifier.width(10.dp))
                    Text(feature, style = MaterialTheme.typography.bodyMedium)
                }
            }
        }
    }
}

@Composable
private fun AboutCard() {
    val year = remember { Calendar.getInstance().get(Calendar.YEAR) }
    SectionCard("Tentang") {
        Text("Drack Omni untuk Android, versi ${BuildConfig.VERSION_NAME}", style = MaterialTheme.typography.bodyMedium)
        Text(
            "ERP omnichannel untuk penjual Shopee, TikTok Shop dan Tokopedia. Aplikasi ini memakai data contoh bawaan.",
            style = MaterialTheme.typography.bodySmall,
            color = MaterialTheme.colorScheme.onSurfaceVariant,
        )
        Text(
            "Huruf Titillium Web dan Atkinson Hyperlegible Mono, lisensi SIL Open Font License 1.1.",
            style = MaterialTheme.typography.bodySmall,
            color = MaterialTheme.colorScheme.onSurfaceVariant,
        )
        HorizontalDivider(color = MaterialTheme.colorScheme.outlineVariant)
        Text("© $year PT Drack Things Indonesia", style = MaterialTheme.typography.labelLarge)
    }
}

@Composable
private fun AiModelCard(onMessage: (String) -> Unit) {
    val activeAiProfile by AiModelConfig.profile.collectAsStateWithLifecycle()
    val scheme = MaterialTheme.colorScheme
    SectionCard("Pilih model", trailing = { IconBubble(Icons.Rounded.Speed) }) {
        Text(
            "Berlaku untuk agent pesanan, insight, SEO listing dan ramalan stok. Flash-Lite paling cepat dan jadi bawaan.",
            style = MaterialTheme.typography.bodySmall,
            color = scheme.onSurfaceVariant,
        )
        Column(Modifier.selectableGroup(), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            AiSpeedProfile.entries.forEach { prof ->
                val selected = prof == activeAiProfile
                val face = if (selected) Modifier.softWell(12.dp, border = scheme.primary) else Modifier.softWell(12.dp, border = scheme.outlineVariant, fill = Drack.colors.base)
                Row(
                    Modifier
                        .fillMaxWidth()
                        .then(face)
                        .selectable(selected = selected, role = Role.RadioButton) {
                            AiModelConfig.setProfile(prof)
                            onMessage("Model AI: ${prof.modelName}")
                        }
                        .padding(horizontal = 12.dp, vertical = 10.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                ) {
                    RadioButton(selected = selected, onClick = null)
                    Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(2.dp)) {
                        Text("${prof.shortLabel} · ${prof.modelName}", style = MaterialTheme.typography.labelLarge)
                        Text(prof.description, style = MaterialTheme.typography.bodySmall, color = scheme.onSurfaceVariant)
                    }
                }
            }
        }
    }
}

@Composable
private fun ReportsPage(
    store: ErpStore,
    activeSubTab: Int,
    onSelectTab: (Int) -> Unit,
    analyticsState: PerformanceAnalyticsUiState,
    onAnalyzePerformance: () -> Unit,
    onOpenProduct: (String) -> Unit,
    onMessage: (String) -> Unit,
    onBack: () -> Unit,
) {
    val s = store.state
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
        s.orders, s.products, s.stores, selectedPreset, customStartMs, customEndMs, selectedCategories, selectedWarehouseId,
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

    LazyColumn(contentPadding = screenPadding(), verticalArrangement = Arrangement.spacedBy(20.dp)) {
        item { SubPageHeader(MorePage.REPORTS, onBack) }
        item { ReportsSubTabRow(activeSubTab = activeSubTab, onSelectTab = onSelectTab) }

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
                        selectedCategoriesList = when {
                            cat == null -> emptyList()
                            cat in selectedCategories -> selectedCategoriesList - cat
                            else -> selectedCategoriesList + cat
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
            reportPerStore(
                summary = reportSummary,
                warehouseLabel = selectedWarehouse?.let { "${it.name} (${it.city})" } ?: "Semua gudang",
                categoryLabel = if (selectedCategories.isEmpty()) "Semua kategori" else selectedCategories.joinToString(", "),
                maxRevenue = maxRevenue,
                onOpenAnalytics = { onSelectTab(1) },
            )
        }
    }
}

private fun LazyListScope.reportPerStore(
    summary: FilteredReportSummary,
    warehouseLabel: String,
    categoryLabel: String,
    maxRevenue: Long,
    onOpenAnalytics: () -> Unit,
) {
    item {
        SectionCard("Laporan per toko (${summary.rangeLabel})", trailing = { IconBubble(Icons.Rounded.BarChart) }) {
            Text(
                "Filter: $warehouseLabel · $categoryLabel · ${number(summary.totalOrders)} pesanan (${number(summary.totalUnits)} unit)",
                style = MaterialTheme.typography.bodySmall,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
            )
            Row(horizontalArrangement = Arrangement.spacedBy(12.dp), modifier = Modifier.fillMaxWidth()) {
                AppCard(Modifier.weight(1f), contentPadding = androidx.compose.foundation.layout.PaddingValues(12.dp), spacing = 2.dp) {
                    Eyebrow("Omzet")
                    Text(rupiah(summary.totalRevenue), style = MaterialTheme.typography.titleMedium)
                }
                AppCard(Modifier.weight(1f), contentPadding = androidx.compose.foundation.layout.PaddingValues(12.dp), spacing = 2.dp) {
                    Eyebrow("Estimasi laba kotor")
                    Text(rupiah(summary.estimatedProfit), style = MaterialTheme.typography.titleMedium, color = successColor())
                }
            }
            summary.perStore.forEach { metric ->
                Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Column(Modifier.weight(1f)) {
                            ChannelBadge(metric.store.channel)
                            Text(metric.store.name, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                        }
                        Column(horizontalAlignment = Alignment.End) {
                            Text(rupiah(metric.revenue), style = MaterialTheme.typography.labelLarge)
                            Text("${number(metric.orderCount)} pesanan", style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                        }
                    }
                    Box(
                        Modifier
                            .fillMaxWidth()
                            .height(8.dp)
                            .softWell(4.dp)
                    ) {
                        Box(
                            Modifier
                                .fillMaxWidth(metric.revenue.toFloat() / maxRevenue)
                                .fillMaxHeight()
                                .clip(RoundedCornerShape(4.dp))
                                .background(channelColor(metric.store.channel))
                        )
                    }
                }
            }
            if (summary.perCategory.isNotEmpty()) {
                HorizontalDivider(color = MaterialTheme.colorScheme.outlineVariant)
                CategoryBreakdownStrip(categories = summary.perCategory, totalRevenue = summary.totalRevenue)
            }
            SoftButton(onClick = onOpenAnalytics, modifier = Modifier.fillMaxWidth()) {
                Icon(Icons.Rounded.AutoAwesome, contentDescription = null, modifier = Modifier.size(18.dp))
                Spacer(Modifier.width(8.dp))
                Text("Buka analitik performa AI")
            }
        }
    }
}
