package com.example.ui.screens

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.material3.Button
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Slider
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import com.example.data.ErpStore
import com.example.data.OrderStatus
import com.example.ui.components.ChannelBadge
import com.example.ui.components.SectionCard
import com.example.ui.components.number
import com.example.ui.components.rupiah
import kotlin.math.roundToInt

@Composable
fun MoreScreen(
    store: ErpStore,
    userEmail: String,
    webUrl: String,
    onOpenWeb: () -> Unit,
    onLogout: () -> Unit,
    onMessage: (String) -> Unit,
) {
    val s = store.state
    val since = System.currentTimeMillis() - 30L * 24 * 3600 * 1000
    LazyColumn(contentPadding = PaddingValues(16.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
        item { Text("Lainnya", style = MaterialTheme.typography.headlineSmall, fontWeight = FontWeight.Bold) }

        item {
            SectionCard("Laporan per toko (30 hari)") {
                s.stores.forEach { shop ->
                    val sales = s.orders.filter {
                        it.storeId == shop.id && it.createdAt >= since && it.status != OrderStatus.CANCELLED && it.status != OrderStatus.UNPAID
                    }
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Column(Modifier.weight(1f)) {
                            ChannelBadge(shop.channel)
                            Text(shop.name, style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                        }
                        Column(horizontalAlignment = Alignment.End) {
                            Text(rupiah(sales.sumOf { it.subtotal }), fontWeight = FontWeight.SemiBold)
                            Text("${number(sales.size)} pesanan", style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                        }
                    }
                }
            }
        }

        item {
            SectionCard("Sinkronisasi stok") {
                Text("Stok yang ditampilkan di marketplace: ${s.stockPushPercent}%", style = MaterialTheme.typography.bodyMedium)
                Slider(
                    value = s.stockPushPercent.toFloat(),
                    onValueChange = { store.setStockPushPercent((it / 5f).roundToInt() * 5) },
                    valueRange = 0f..100f
                )
                Text(
                    "Contoh 90%: sisakan 10% sebagai cadangan supaya tidak oversell saat banyak pesanan masuk bersamaan.",
                    style = MaterialTheme.typography.labelSmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant
                )
            }
        }

        item {
            SectionCard("Versi web") {
                Text(
                    "Buka Drack Omni versi web ($webUrl) di dalam aplikasi. Memerlukan website yang sudah online.",
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant
                )
                OutlinedButton(onClick = onOpenWeb, modifier = Modifier.fillMaxWidth().heightIn(min = 48.dp)) { Text("Buka versi web") }
            }
        }

        item {
            SectionCard("Akun") {
                Text("Masuk sebagai $userEmail", style = MaterialTheme.typography.bodyMedium)
                OutlinedButton(
                    onClick = { store.reset(); onMessage("Data demo direset") },
                    modifier = Modifier.fillMaxWidth().heightIn(min = 48.dp)
                ) { Text("Reset data demo") }
                Button(onClick = onLogout, modifier = Modifier.fillMaxWidth().heightIn(min = 48.dp)) { Text("Keluar") }
            }
        }
    }
}
