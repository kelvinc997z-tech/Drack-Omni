package com.example.ui.screens

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.LinkOff
import androidx.compose.material.icons.rounded.Search
import androidx.compose.material3.Icon
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import com.example.data.ErpStore
import com.example.ui.components.AppCard
import com.example.ui.components.ChannelBadge
import com.example.ui.components.HeaderIconButton
import com.example.ui.components.ScreenHeader
import com.example.ui.components.SearchField
import com.example.ui.components.screenPadding
import com.example.ui.components.CodeText
import com.example.ui.components.rupiah

@Composable
fun ProductsScreen(store: ErpStore) {
    val s = store.state
    val unmapped = s.listings.filter { it.sku == null }
    var searching by rememberSaveable { mutableStateOf(false) }
    var query by rememberSaveable { mutableStateOf("") }
    val q = query.trim()
    val products = if (q.isEmpty()) s.products else s.products.filter { it.name.contains(q, true) || it.sku.contains(q, true) }

    LazyColumn(contentPadding = screenPadding(), verticalArrangement = Arrangement.spacedBy(12.dp)) {
        item {
            ScreenHeader(
                title = "Produk & Listing",
                subtitle = "Satu SKU induk → banyak listing di banyak toko.",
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
        if (unmapped.isNotEmpty()) {
            item {
                AppCard(
                    Modifier.fillMaxWidth(),
                    containerColor = MaterialTheme.colorScheme.errorContainer,
                    borderColor = MaterialTheme.colorScheme.error.copy(alpha = 0.3f),
                    spacing = 6.dp
                ) {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Icon(
                            Icons.Rounded.LinkOff,
                            contentDescription = null,
                            tint = MaterialTheme.colorScheme.onErrorContainer,
                            modifier = Modifier.size(20.dp)
                        )
                        Spacer(Modifier.width(8.dp))
                        Text(
                            "${unmapped.size} listing belum di-mapping ke SKU",
                            style = MaterialTheme.typography.titleSmall,
                            color = MaterialTheme.colorScheme.onErrorContainer
                        )
                    }
                    unmapped.forEach { l ->
                        val shop = s.stores.firstOrNull { it.id == l.storeId }
                        Text("• ${l.title} (${shop?.channel?.label ?: "-"})", style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onErrorContainer)
                    }
                    Text("Stok listing ini tidak ikut tersinkron sampai di-mapping.", style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.onErrorContainer)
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
            val listings = s.listings.filter { it.sku == p.sku }
            AppCard(Modifier.fillMaxWidth(), spacing = 12.dp) {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Box(
                        Modifier.size(48.dp).background(MaterialTheme.colorScheme.primaryContainer, RoundedCornerShape(14.dp)),
                        contentAlignment = Alignment.Center
                    ) {
                        Text(
                            p.name.split(" ").take(2).joinToString("") { it.take(1) }.uppercase(),
                            color = MaterialTheme.colorScheme.onPrimaryContainer,
                            style = MaterialTheme.typography.titleMedium
                        )
                    }
                    Spacer(Modifier.width(12.dp))
                    Column(Modifier.weight(1f)) {
                        Text(p.name, style = MaterialTheme.typography.titleSmall)
                        CodeText(p.sku)
                    }
                }
                val margin = if (p.price == 0L) 0 else ((p.price - p.cost) * 100 / p.price).toInt()
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    Metric("HPP", rupiah(p.cost), Modifier.weight(1f))
                    Metric("Jual", rupiah(p.price), Modifier.weight(1f))
                    Metric("Margin", "$margin%", Modifier.weight(0.7f))
                }
                if (listings.isNotEmpty()) {
                    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        listings.forEach { l ->
                            val shop = s.stores.firstOrNull { it.id == l.storeId } ?: return@forEach
                            Row(verticalAlignment = Alignment.CenterVertically) {
                                ChannelBadge(shop.channel, Modifier.weight(1f))
                                Text("${rupiah(l.price)} · stok ${l.stock}", style = MaterialTheme.typography.labelMedium)
                            }
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun Metric(label: String, value: String, modifier: Modifier = Modifier) {
    Column(
        modifier
            .background(MaterialTheme.colorScheme.surfaceVariant, RoundedCornerShape(14.dp))
            .padding(horizontal = 10.dp, vertical = 8.dp)
    ) {
        Text(label, style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
        Text(value, style = MaterialTheme.typography.labelLarge, maxLines = 1)
    }
}
