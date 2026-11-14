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
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.FilterChip
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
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
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import com.example.data.ErpStore
import com.example.data.Product
import com.example.ui.components.CodeText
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

    LazyColumn(contentPadding = PaddingValues(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
        item {
            Text("Stok & Gudang", style = MaterialTheme.typography.headlineSmall, fontWeight = FontWeight.Bold)
            Text(
                "Stok di marketplace = ${s.stockPushPercent}% × (fisik − dipesan), otomatis tersinkron ke semua listing.",
                style = MaterialTheme.typography.bodySmall,
                color = MaterialTheme.colorScheme.onSurfaceVariant
            )
        }
        item {
            Row(horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                StatCard("Total unit", number(totalUnits), Modifier.weight(1f))
                StatCard("Nilai persediaan", rupiah(value), Modifier.weight(1f))
            }
        }
        item {
            StatCard(
                "Listing belum sinkron",
                outOfSync.toString(),
                Modifier.fillMaxWidth(),
                hint = "Disinkronkan otomatis setiap ada pesanan atau penyesuaian stok",
                valueColor = if (outOfSync == 0) Color(0xFF12784A) else Color(0xFF8A5300)
            )
        }
        items(s.products, key = { it.sku }) { p ->
            val st = store.stockOf(p.sku)
            Card(
                shape = RoundedCornerShape(10.dp),
                colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface),
                elevation = CardDefaults.cardElevation(defaultElevation = 1.dp)
            ) {
                Column(Modifier.padding(12.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Column(Modifier.weight(1f)) {
                            Text(p.name, fontWeight = FontWeight.SemiBold)
                            CodeText(p.sku)
                        }
                        Column(horizontalAlignment = Alignment.End) {
                            Text(
                                "${st.available}",
                                style = MaterialTheme.typography.titleLarge,
                                fontWeight = FontWeight.Bold,
                                color = when {
                                    st.available == 0 -> MaterialTheme.colorScheme.error
                                    st.available <= s.lowStockThreshold -> Color(0xFF8A5300)
                                    else -> MaterialTheme.colorScheme.onSurface
                                }
                            )
                            Text("tersedia", style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                        }
                    }
                    s.warehouses.forEach { w ->
                        val row = s.stock.firstOrNull { it.sku == p.sku && it.warehouseId == w.id }
                        Text(
                            "${w.name}: fisik ${row?.onHand ?: 0} · dipesan ${row?.reserved ?: 0}",
                            style = MaterialTheme.typography.labelMedium,
                            color = MaterialTheme.colorScheme.onSurfaceVariant
                        )
                    }
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Text("Ke toko: ${store.pushQty(p.sku)}", style = MaterialTheme.typography.labelMedium, modifier = Modifier.weight(1f))
                        OutlinedButton(onClick = { adjusting = p }) { Text("Sesuaikan") }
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
            Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                Text(product.name, fontWeight = FontWeight.SemiBold)
                Text("Gudang", style = MaterialTheme.typography.labelMedium)
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    store.state.warehouses.forEach { w ->
                        FilterChip(selected = warehouseId == w.id, onClick = { warehouseId = w.id }, label = { Text(w.name) })
                    }
                }
                Text("Jenis", style = MaterialTheme.typography.labelMedium)
                Column {
                    ErpStore.AdjustMode.entries.forEach { m ->
                        FilterChip(selected = mode == m, onClick = { mode = m }, label = { Text(m.label) })
                    }
                }
                OutlinedTextField(
                    value = qtyText,
                    onValueChange = { qtyText = it.filter(Char::isDigit); error = null },
                    label = { Text("Jumlah") },
                    singleLine = true,
                    keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number),
                    modifier = Modifier.fillMaxWidth()
                )
                error?.let { Text(it, color = MaterialTheme.colorScheme.error, style = MaterialTheme.typography.bodySmall) }
            }
        },
        confirmButton = {
            TextButton(onClick = {
                val qty = qtyText.toIntOrNull()
                if (qty == null) { error = "Isi jumlah"; return@TextButton }
                val err = store.adjustStock(product.sku, warehouseId, mode, qty)
                if (err != null) error = err else onDone("Stok diperbarui & disinkronkan")
            }) { Text("Simpan & sinkronkan") }
        },
        dismissButton = { TextButton(onClick = onDismiss) { Text("Batal") } }
    )
}
