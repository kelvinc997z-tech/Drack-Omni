package com.example.ui.screens

import android.net.Uri
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.IntrinsicSize
import androidx.compose.foundation.layout.PaddingValues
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
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.Download
import androidx.compose.material.icons.rounded.Inventory2
import androidx.compose.material.icons.rounded.NotificationAdd
import androidx.compose.material.icons.rounded.NotificationsActive
import androidx.compose.material.icons.rounded.Payments
import androidx.compose.material.icons.rounded.Search
import androidx.compose.material.icons.rounded.Sync
import androidx.compose.material.icons.rounded.Tune
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.unit.dp
import com.example.data.ErpStore
import com.example.data.Product
import com.example.ui.components.AdjustStockDialog
import com.example.ui.components.AppCard
import com.example.ui.components.CodeText
import com.example.ui.components.HeaderIconButton
import com.example.ui.components.ScreenHeader
import com.example.ui.components.SearchField
import com.example.ui.components.SoftButton
import com.example.ui.components.StatCard
import com.example.ui.components.StockAlertSubscribeSheet
import com.example.ui.components.StockAlertsOverviewSheet
import com.example.ui.components.number
import com.example.ui.components.rupiah
import com.example.ui.components.screenPadding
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
    var adjusting by remember { mutableStateOf<Product?>(null) }
    var alertingProduct by remember { mutableStateOf<Product?>(null) }
    var showAlertsOverview by rememberSaveable { mutableStateOf(false) }
    val totalUnits = s.stock.sumOf { it.onHand }
    val value = s.products.sumOf { p -> store.stockOf(p.sku).onHand * p.cost }
    val outOfSync = s.listings.count { it.sku != null && it.stock != store.pushQty(it.sku) }

    var searching by rememberSaveable { mutableStateOf(false) }
    var query by rememberSaveable { mutableStateOf("") }
    val q = query.trim()
    val products = if (q.isEmpty()) s.products else s.products.filter { it.name.contains(q, true) || it.sku.contains(q, true) }

    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    var pendingExportSkus by rememberSaveable { mutableStateOf<List<String>?>(null) }
    val createCsvLauncher = rememberLauncherForActivityResult(
        contract = ActivityResultContracts.CreateDocument("text/csv")
    ) { uri: Uri? ->
        val skus = pendingExportSkus
        pendingExportSkus = null
        if (uri == null || skus == null) return@rememberLauncherForActivityResult
        val exportProducts = s.products.filter { it.sku in skus }
        val csv = store.exportInventoryCsv(exportProducts)
        scope.launch {
            val result = withContext(Dispatchers.IO) {
                runCatching {
                    context.contentResolver.openOutputStream(uri)?.use { out ->
                        out.write(csv.toByteArray(Charsets.UTF_8))
                        out.flush()
                    } ?: error("Tidak dapat membuka file tujuan")
                }
            }
            if (result.isSuccess) {
                onMessage("Data stok (${exportProducts.size} SKU) berhasil diekspor ke CSV")
            } else {
                onMessage("Gagal mengekspor CSV: ${result.exceptionOrNull()?.localizedMessage ?: "Kesalahan tidak diketahui"}")
            }
        }
    }

    LazyColumn(contentPadding = screenPadding(), verticalArrangement = Arrangement.spacedBy(12.dp)) {
        item {
            val activeSubs = s.alertSubscriptions.count { it.enabled }
            ScreenHeader(
                title = "Stok & Gudang",
                subtitle = "Stok di marketplace = ${s.stockPushPercent}% × (fisik − dipesan), otomatis tersinkron ke semua listing.",
                actions = {
                    HeaderIconButton(
                        Icons.Rounded.NotificationsActive,
                        contentDescription = "Kelola langganan alert stok Email & SMS",
                        onClick = { showAlertsOverview = true },
                        badge = activeSubs,
                        active = activeSubs > 0
                    )
                    HeaderIconButton(
                        Icons.Rounded.Search,
                        contentDescription = if (searching) "Tutup pencarian" else "Cari produk",
                        onClick = { searching = !searching; if (!searching) query = "" },
                        active = searching
                    )
                }
            )
        }
        if (searching) {
            item { SearchField(query, { query = it }, "Nama produk atau SKU") }
        }
        item {
            Row(horizontalArrangement = Arrangement.spacedBy(12.dp), modifier = Modifier.height(IntrinsicSize.Min)) {
                StatCard("Total unit", number(totalUnits), Modifier.weight(1f).fillMaxHeight(), icon = Icons.Rounded.Inventory2)
                StatCard("Nilai persediaan", rupiah(value), Modifier.weight(1f).fillMaxHeight(), icon = Icons.Rounded.Payments)
            }
        }
        item {
            StatCard(
                "Listing belum sinkron",
                outOfSync.toString(),
                Modifier.fillMaxWidth(),
                hint = "Disinkronkan otomatis setiap ada pesanan atau penyesuaian stok",
                valueColor = if (outOfSync == 0) successColor() else warningColor(),
                icon = Icons.Rounded.Sync
            )
        }
        item {
            val activeSubs = s.alertSubscriptions.count { it.enabled }
            Row(
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(8.dp),
                modifier = Modifier.fillMaxWidth()
            ) {
                Text(
                    "${products.size} SKU ditampilkan",
                    style = MaterialTheme.typography.labelLarge,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                    modifier = Modifier.weight(1f)
                )
                OutlinedButton(
                    onClick = { showAlertsOverview = true },
                    colors = ButtonDefaults.outlinedButtonColors(
                        containerColor = if (activeSubs > 0) MaterialTheme.colorScheme.primaryContainer else MaterialTheme.colorScheme.surface
                    ),
                    contentPadding = PaddingValues(horizontal = 12.dp),
                    modifier = Modifier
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
                        pendingExportSkus = products.map { it.sku }
                        createCsvLauncher.launch("drack_omni_stok_$stamp.csv")
                    },
                    enabled = products.isNotEmpty(),
                    colors = ButtonDefaults.outlinedButtonColors(containerColor = MaterialTheme.colorScheme.surface),
                    contentPadding = PaddingValues(horizontal = 14.dp),
                    modifier = Modifier
                        .heightIn(min = 48.dp)
                        .testTag("export_csv_button")
                ) {
                    Icon(Icons.Rounded.Download, contentDescription = null, modifier = Modifier.size(18.dp))
                    Spacer(Modifier.width(6.dp))
                    Text("Export CSV")
                }
            }
        }
        if (products.isEmpty()) {
            item {
                AppCard(Modifier.fillMaxWidth()) {
                    Text("Tidak ada produk yang cocok dengan \"$q\".", color = MaterialTheme.colorScheme.onSurfaceVariant)
                }
            }
        }
        items(products, key = { it.sku }) { p ->
            val st = store.stockOf(p.sku)
            AppCard(Modifier.fillMaxWidth(), spacing = 8.dp) {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Column(Modifier.weight(1f)) {
                        Text(p.name, style = MaterialTheme.typography.titleSmall)
                        CodeText(p.sku)
                    }
                    Column(horizontalAlignment = Alignment.End) {
                        Text(
                            "${st.available}",
                            style = MaterialTheme.typography.headlineSmall,
                            color = when {
                                st.available == 0 -> MaterialTheme.colorScheme.error
                                st.available <= s.lowStockThreshold -> warningColor()
                                else -> MaterialTheme.colorScheme.onSurface
                            }
                        )
                        Text("tersedia", style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                    }
                }
                Column(
                    Modifier
                        .fillMaxWidth()
                        .background(MaterialTheme.colorScheme.surfaceVariant, RoundedCornerShape(14.dp))
                        .padding(horizontal = 12.dp, vertical = 10.dp),
                    verticalArrangement = Arrangement.spacedBy(4.dp)
                ) {
                    s.warehouses.forEach { w ->
                        val row = s.stock.firstOrNull { it.sku == p.sku && it.warehouseId == w.id }
                        Row {
                            Text(w.name, style = MaterialTheme.typography.labelMedium, modifier = Modifier.weight(1f))
                            Text(
                                "fisik ${row?.onHand ?: 0} · dipesan ${row?.reserved ?: 0}",
                                style = MaterialTheme.typography.labelMedium,
                                color = MaterialTheme.colorScheme.onSurfaceVariant
                            )
                        }
                    }
                }
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    val sub = store.subscriptionFor(p.sku)
                    Column(Modifier.weight(1f)) {
                        Text(
                            "Ke toko: ${store.pushQty(p.sku)}",
                            style = MaterialTheme.typography.labelLarge,
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                        )
                        Text(
                            "Nilai: ${rupiah(st.onHand.toLong() * p.cost)}",
                            style = MaterialTheme.typography.labelSmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                        )
                    }
                    OutlinedButton(
                        onClick = { alertingProduct = p },
                        contentPadding = PaddingValues(horizontal = 12.dp),
                        colors = ButtonDefaults.outlinedButtonColors(
                            containerColor = if (sub != null && sub.enabled) MaterialTheme.colorScheme.primaryContainer else MaterialTheme.colorScheme.surface
                        ),
                        modifier = Modifier
                            .heightIn(min = 48.dp)
                            .testTag("sku_alert_button_${p.sku}")
                    ) {
                        Icon(
                            if (sub != null && sub.enabled) Icons.Rounded.NotificationsActive else Icons.Rounded.NotificationAdd,
                            contentDescription = "Langganan alert ${p.name}",
                            modifier = Modifier.size(18.dp)
                        )
                        Spacer(Modifier.width(4.dp))
                        Text(
                            if (sub != null && sub.enabled) sub.channel.label else "Alert"
                        )
                    }
                    SoftButton(onClick = { adjusting = p }) {
                        Icon(Icons.Rounded.Tune, contentDescription = null, modifier = Modifier.size(18.dp))
                        Spacer(Modifier.width(6.dp))
                        Text("Sesuaikan")
                    }
                }
            }
        }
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
}
