package com.example.ui.screens

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.rounded.Logout
import androidx.compose.material.icons.automirrored.rounded.OpenInNew
import androidx.compose.material.icons.rounded.BarChart
import androidx.compose.material.icons.rounded.Language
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
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Slider
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import com.example.data.ErpStore
import com.example.data.OrderStatus
import com.example.ui.components.ChannelBadge
import com.example.ui.components.IconBubble
import com.example.ui.components.ScreenHeader
import com.example.ui.components.SectionCard
import com.example.ui.components.SoftButton
import com.example.ui.components.channelColor
import com.example.ui.components.screenPadding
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
    val perStore = s.stores.map { shop ->
        shop to s.orders.filter {
            it.storeId == shop.id && it.createdAt >= since && it.status != OrderStatus.CANCELLED && it.status != OrderStatus.UNPAID
        }
    }
    val maxRevenue = (perStore.maxOfOrNull { (_, o) -> o.sumOf { it.subtotal } } ?: 0L).coerceAtLeast(1L)

    LazyColumn(contentPadding = screenPadding(), verticalArrangement = Arrangement.spacedBy(14.dp)) {
        item { ScreenHeader(title = "Lainnya", subtitle = "Laporan, sinkronisasi stok, dan akun") }

        item {
            SectionCard("Laporan per toko (30 hari)", trailing = { IconBubble(Icons.Rounded.BarChart) }) {
                perStore.forEach { (shop, sales) ->
                    val revenue = sales.sumOf { it.subtotal }
                    Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            Column(Modifier.weight(1f)) {
                                ChannelBadge(shop.channel)
                                Text(shop.name, style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                            }
                            Column(horizontalAlignment = Alignment.End) {
                                Text(rupiah(revenue), style = MaterialTheme.typography.labelLarge)
                                Text("${number(sales.size)} pesanan", style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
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
                                    .fillMaxWidth(revenue.toFloat() / maxRevenue)
                                    .fillMaxHeight()
                                    .clip(CircleShape)
                                    .background(channelColor(shop.channel))
                            )
                        }
                    }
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
            SectionCard("Akun", trailing = { IconBubble(Icons.Rounded.PersonOutline) }) {
                Text("Masuk sebagai $userEmail", style = MaterialTheme.typography.bodyMedium)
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
