package com.example.ui.screens

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material3.AlertDialog
import androidx.compose.foundation.background
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.foundation.layout.IntrinsicSize
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.selection.selectable
import androidx.compose.foundation.selection.selectableGroup
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.Inventory2
import androidx.compose.material.icons.rounded.Payments
import androidx.compose.material.icons.rounded.Search
import androidx.compose.material.icons.rounded.Sync
import androidx.compose.material.icons.rounded.Tune
import androidx.compose.material3.Button
import androidx.compose.material3.Icon
import androidx.compose.material3.RadioButton
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.draw.clip
import androidx.compose.ui.semantics.Role
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import com.example.data.ErpStore
import com.example.data.Product
import com.example.ui.components.AppCard
import com.example.ui.components.CodeText
import com.example.ui.components.HeaderIconButton
import com.example.ui.components.ScreenHeader
import com.example.ui.components.SearchField
import com.example.ui.components.SoftButton
import com.example.ui.components.screenPadding
import com.example.ui.components.successColor
import com.example.ui.components.warningColor
import com.example.ui.components.StatCard
import com.example.ui.components.number
import com.example.ui.components.rupiah

@Composable
fun StockScreen(store: ErpStore, onMessage: (String) -> Unit) {
    val s = store.state
    var adjusting by remember { mutableStateOf<Product?>(null) }
    val totalUnits = s.stock.sumOf { it.onHand }
    val value = s.products.sumOf { p -> store.stockOf(p.sku).onHand * p.cost }
    val outOfSync = s.listings.count { it.sku != null && it.stock != store.pushQty(it.sku) }

    var searching by rememberSaveable { mutableStateOf(false) }
    var query by rememberSaveable { mutableStateOf("") }
    val q = query.trim()
    val products = if (q.isEmpty()) s.products else s.products.filter { it.name.contains(q, true) || it.sku.contains(q, true) }

    LazyColumn(contentPadding = screenPadding(), verticalArrangement = Arrangement.spacedBy(12.dp)) {
        item {
            ScreenHeader(
                title = "Stok & Gudang",
                subtitle = "Stok di marketplace = ${s.stockPushPercent}% × (fisik − dipesan), otomatis tersinkron ke semua listing.",
                actions = {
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
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Text(
                        "Ke toko: ${store.pushQty(p.sku)}",
                        style = MaterialTheme.typography.labelLarge,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                        modifier = Modifier.weight(1f)
                    )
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
        AdjustDialog(
            store = store,
            product = p,
            onDismiss = { adjusting = null },
            onDone = { msg -> adjusting = null; onMessage(msg) }
        )
    }
}

@Composable
private fun AdjustDialog(store: ErpStore, product: Product, onDismiss: () -> Unit, onDone: (String) -> Unit) {
    var warehouseId by remember { mutableStateOf(store.state.warehouses.first().id) }
    var mode by remember { mutableStateOf(ErpStore.AdjustMode.IN) }
    var qtyText by remember { mutableStateOf("") }
    var error by remember { mutableStateOf<String?>(null) }

    AlertDialog(
        onDismissRequest = onDismiss,
        title = { Text("Penyesuaian stok") },
        text = {
            Column(Modifier.verticalScroll(rememberScrollState()), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                Text(product.name, fontWeight = FontWeight.SemiBold)
                Text("Gudang", style = MaterialTheme.typography.labelMedium)
                Column(Modifier.selectableGroup(), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                    store.state.warehouses.forEach { w ->
                        ChoiceRow(w.name, warehouseId == w.id) { warehouseId = w.id }
                    }
                }
                Text("Jenis", style = MaterialTheme.typography.labelMedium)
                Column(Modifier.selectableGroup(), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                    ErpStore.AdjustMode.entries.forEach { m ->
                        ChoiceRow(m.label, mode == m) { mode = m }
                    }
                }
                OutlinedTextField(
                    value = qtyText,
                    onValueChange = { qtyText = it.filter(Char::isDigit); error = null },
                    label = { Text("Jumlah") },
                    singleLine = true,
                    shape = RoundedCornerShape(14.dp),
                    keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number),
                    modifier = Modifier.fillMaxWidth()
                )
                error?.let { Text(it, color = MaterialTheme.colorScheme.error, style = MaterialTheme.typography.bodySmall) }
            }
        },
        shape = RoundedCornerShape(24.dp),
        containerColor = MaterialTheme.colorScheme.surface,
        confirmButton = {
            Button(onClick = {
                val qty = qtyText.toIntOrNull()
                if (qty == null) { error = "Isi jumlah"; return@Button }
                val err = store.adjustStock(product.sku, warehouseId, mode, qty)
                if (err != null) error = err else onDone("Stok diperbarui & disinkronkan")
            }) { Text("Simpan & sinkronkan") }
        },
        dismissButton = { TextButton(onClick = onDismiss) { Text("Batal") } }
    )
}

@Composable
private fun ChoiceRow(label: String, on: Boolean, onClick: () -> Unit) {
    Row(
        Modifier
            .fillMaxWidth()
            .heightIn(min = 48.dp)
            .clip(RoundedCornerShape(14.dp))
            .background(if (on) MaterialTheme.colorScheme.primaryContainer else MaterialTheme.colorScheme.surfaceVariant)
            .selectable(selected = on, role = Role.RadioButton, onClick = onClick)
            .padding(horizontal = 8.dp),
        verticalAlignment = Alignment.CenterVertically
    ) {
        RadioButton(selected = on, onClick = null, modifier = Modifier.padding(end = 8.dp))
        Text(label, style = MaterialTheme.typography.bodyMedium)
    }
}
