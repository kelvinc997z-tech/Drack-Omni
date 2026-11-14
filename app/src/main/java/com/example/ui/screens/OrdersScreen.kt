package com.example.ui.screens

import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.material3.Button
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.layout.RowScope
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.selection.toggleable
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.Search
import androidx.compose.material.icons.rounded.Sync
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.semantics.Role
import androidx.compose.material3.Checkbox
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Surface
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
import androidx.compose.ui.unit.dp
import com.example.data.ErpStore
import com.example.data.Order
import com.example.data.OrderStatus
import com.example.ui.components.AppCard
import com.example.ui.components.CardShape
import com.example.ui.components.ChannelBadge
import com.example.ui.components.HeaderIconButton
import com.example.ui.components.PillOption
import com.example.ui.components.ScreenHeader
import com.example.ui.components.SearchField
import com.example.ui.components.SegmentedPills
import com.example.ui.components.screenPadding
import com.example.ui.components.CodeText
import com.example.ui.components.StatusBadge
import com.example.ui.components.dateTime
import com.example.ui.components.rupiah

@Composable
fun OrdersScreen(
    store: ErpStore,
    status: OrderStatus?,
    onStatusChange: (OrderStatus?) -> Unit,
    onMessage: (String) -> Unit,
) {
    val s = store.state
    var selected by remember { mutableStateOf(setOf<String>()) }
    val orders = s.orders.filter { status == null || it.status == status }
    val visibleSelected = selected.filter { id -> orders.any { it.id == id } }.toSet()

    var searching by rememberSaveable { mutableStateOf(false) }
    var query by rememberSaveable { mutableStateOf("") }
    val q = query.trim()
    val shown = if (q.isEmpty()) orders else orders.filter { o ->
        o.externalId.contains(q, true) || o.buyer.contains(q, true) || o.items.any { it.name.contains(q, true) || it.sku?.contains(q, true) == true }
    }
    val statuses = listOf<OrderStatus?>(null) + OrderStatus.entries
    val pills = statuses.map { st ->
        if (st == null) PillOption("Semua", s.orders.size) else PillOption(st.label, s.orders.count { it.status == st })
    }

    LazyColumn(
        contentPadding = screenPadding(),
        verticalArrangement = Arrangement.spacedBy(12.dp),
        modifier = Modifier.fillMaxSize()
    ) {
        item {
            ScreenHeader(
                title = "Pesanan",
                subtitle = "Shopee, TikTok Shop & Tokopedia dalam satu tempat",
                actions = {
                    HeaderIconButton(
                        Icons.Rounded.Search,
                        contentDescription = if (searching) "Tutup pencarian" else "Cari pesanan",
                        onClick = { searching = !searching; if (!searching) query = "" },
                        active = searching
                    )
                }
            )
        }
        if (searching) {
            item { SearchField(query, { query = it }, "No. pesanan, pembeli, produk, SKU") }
        }
        item {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Text(
                    "${shown.size} pesanan",
                    style = MaterialTheme.typography.labelLarge,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                    modifier = Modifier.weight(1f)
                )
                Button(
                    onClick = { onMessage("${store.pullOrders()} pesanan baru ditarik") },
                    modifier = Modifier.heightIn(min = 48.dp),
                    contentPadding = PaddingValues(horizontal = 20.dp)
                ) {
                    Icon(Icons.Rounded.Sync, contentDescription = null, modifier = Modifier.size(18.dp))
                    Spacer(Modifier.width(8.dp))
                    Text("Tarik pesanan")
                }
            }
        }
        item {
            SegmentedPills(
                options = pills,
                selectedIndex = statuses.indexOf(status).coerceAtLeast(0),
                onSelect = { i -> onStatusChange(statuses[i]); selected = emptySet() }
            )
        }

        if (visibleSelected.isNotEmpty()) {
            item {
                BulkBar(
                    count = visibleSelected.size,
                    onArrange = { onMessage("${store.arrangeShipment(visibleSelected)} pesanan siap kirim"); selected = emptySet() },
                    onHandOver = { onMessage("${store.handToCourier(visibleSelected)} pesanan diserahkan ke kurir"); selected = emptySet() },
                    onComplete = { onMessage("${store.complete(visibleSelected)} pesanan selesai"); selected = emptySet() },
                    onCancel = { onMessage("${store.cancel(visibleSelected)} pesanan dibatalkan"); selected = emptySet() },
                    onClear = { selected = emptySet() },
                )
            }
        }

        if (shown.isEmpty()) {
            item {
                AppCard(Modifier.fillMaxWidth(), contentPadding = PaddingValues(24.dp)) {
                    Text(
                        if (q.isEmpty()) "Tidak ada pesanan dengan status ini." else "Tidak ada pesanan yang cocok dengan \"$q\".",
                        color = MaterialTheme.colorScheme.onSurfaceVariant
                    )
                }
            }
        }
        items(shown.take(150), key = { it.id }) { o ->
            OrderCard(
                store = store,
                order = o,
                checked = o.id in selected,
                onCheckedChange = { on -> selected = if (on) selected + o.id else selected - o.id }
            )
        }
    }
}

@Composable
private fun BulkBar(
    count: Int,
    onArrange: () -> Unit,
    onHandOver: () -> Unit,
    onComplete: () -> Unit,
    onCancel: () -> Unit,
    onClear: () -> Unit,
) {
    AppCard(
        modifier = Modifier.fillMaxWidth(),
        containerColor = MaterialTheme.colorScheme.primaryContainer,
        borderColor = MaterialTheme.colorScheme.primary.copy(alpha = 0.25f),
        contentPadding = PaddingValues(14.dp)
    ) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            Text(
                "$count dipilih",
                style = MaterialTheme.typography.titleSmall,
                color = MaterialTheme.colorScheme.onPrimaryContainer,
                modifier = Modifier.weight(1f)
            )
            TextButton(onClick = onClear, modifier = Modifier.heightIn(min = 48.dp)) { Text("Batal pilih") }
        }
        Row(Modifier.horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            Button(onClick = onArrange, modifier = Modifier.heightIn(min = 48.dp)) { Text("Atur pengiriman") }
            PillOutlined(onHandOver) { Text("Sudah diserahkan ke kurir") }
            PillOutlined(onComplete) { Text("Tandai selesai") }
            PillOutlined(onCancel, danger = true) { Text("Batalkan") }
        }
    }
}

@Composable
private fun PillOutlined(onClick: () -> Unit, danger: Boolean = false, content: @Composable RowScope.() -> Unit) {
    val color = if (danger) MaterialTheme.colorScheme.error else MaterialTheme.colorScheme.primary
    OutlinedButton(
        onClick = onClick,
        modifier = Modifier.heightIn(min = 48.dp),
        colors = ButtonDefaults.outlinedButtonColors(containerColor = MaterialTheme.colorScheme.surface, contentColor = color),
        border = BorderStroke(1.dp, color.copy(alpha = 0.4f)),
        content = content
    )
}

@Composable
private fun OrderCard(store: ErpStore, order: Order, checked: Boolean, onCheckedChange: (Boolean) -> Unit) {
    val shop = store.storeOf(order)
    val warehouse = store.state.warehouses.firstOrNull { it.id == order.warehouseId }
    val scheme = MaterialTheme.colorScheme
    Surface(
        shape = CardShape,
        color = if (checked) scheme.primaryContainer else scheme.surface,
        border = BorderStroke(if (checked) 1.5.dp else 1.dp, if (checked) scheme.primary else scheme.outlineVariant),
        modifier = Modifier
            .fillMaxWidth()
            .toggleable(value = checked, role = Role.Checkbox, onValueChange = onCheckedChange)
    ) {
        Column(Modifier.padding(start = 6.dp, end = 16.dp, top = 6.dp, bottom = 16.dp)) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Checkbox(checked = checked, onCheckedChange = null, modifier = Modifier.size(48.dp))
                if (shop != null) ChannelBadge(shop.channel, Modifier.weight(1f)) else Spacer(Modifier.weight(1f))
                StatusBadge(order.status)
            }
            Column(Modifier.padding(start = 12.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                CodeText(order.externalId)
                Text("${shop?.name ?: "-"} · ${dateTime(order.createdAt)}", style = MaterialTheme.typography.labelSmall, color = scheme.onSurfaceVariant)
                Spacer(Modifier.height(4.dp))
                order.items.forEach { item ->
                    Text("${item.name} × ${item.qty}", style = MaterialTheme.typography.bodyMedium, fontWeight = FontWeight.Medium)
                    if (item.sku != null) CodeText(item.sku)
                    else Text("SKU belum di-mapping", color = scheme.error, style = MaterialTheme.typography.labelSmall)
                }
                Text("${order.buyer} · ${order.city}", style = MaterialTheme.typography.labelSmall, color = scheme.onSurfaceVariant)
                HorizontalDivider(Modifier.padding(vertical = 6.dp), color = scheme.outlineVariant)
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Column(Modifier.weight(1f)) {
                        Text(order.courier, style = MaterialTheme.typography.labelMedium)
                        CodeText(order.trackingNo ?: "Resi belum ada")
                        Text(warehouse?.name ?: "", style = MaterialTheme.typography.labelSmall, color = scheme.onSurfaceVariant)
                    }
                    Column(horizontalAlignment = Alignment.End) {
                        Text(rupiah(order.total), style = MaterialTheme.typography.titleMedium)
                        Text("ongkir ${rupiah(order.shippingFee)}", style = MaterialTheme.typography.labelSmall, color = scheme.onSurfaceVariant)
                    }
                }
            }
        }
    }
}
