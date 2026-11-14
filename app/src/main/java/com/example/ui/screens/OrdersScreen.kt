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
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Button
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.Checkbox
import androidx.compose.material3.FilterChip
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
import com.example.ui.components.ChannelBadge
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

    Column(Modifier.fillMaxSize()) {
        Row(Modifier.padding(start = 16.dp, end = 16.dp, top = 16.dp), verticalAlignment = Alignment.CenterVertically) {
            Column(Modifier.weight(1f)) {
                Text("Pesanan", style = MaterialTheme.typography.headlineSmall, fontWeight = FontWeight.Bold)
                Text("Shopee, TikTok Shop & Tokopedia dalam satu tempat", style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
            }
            Button(onClick = { onMessage("${store.pullOrders()} pesanan baru ditarik") }) { Text("Tarik pesanan") }
        }
        Row(
            Modifier
                .horizontalScroll(rememberScrollState())
                .padding(horizontal = 16.dp, vertical = 8.dp),
            horizontalArrangement = Arrangement.spacedBy(8.dp)
        ) {
            FilterChip(selected = status == null, onClick = { onStatusChange(null) }, label = { Text("Semua ${s.orders.size}") })
            OrderStatus.entries.forEach { st ->
                FilterChip(
                    selected = status == st,
                    onClick = { onStatusChange(st); selected = emptySet() },
                    label = { Text("${st.label} ${s.orders.count { it.status == st }}") }
                )
            }
        }

        if (visibleSelected.isNotEmpty()) {
            BulkBar(
                count = visibleSelected.size,
                onArrange = { onMessage("${store.arrangeShipment(visibleSelected)} pesanan siap kirim"); selected = emptySet() },
                onHandOver = { onMessage("${store.handToCourier(visibleSelected)} pesanan diserahkan ke kurir"); selected = emptySet() },
                onComplete = { onMessage("${store.complete(visibleSelected)} pesanan selesai"); selected = emptySet() },
                onCancel = { onMessage("${store.cancel(visibleSelected)} pesanan dibatalkan"); selected = emptySet() },
                onClear = { selected = emptySet() },
            )
        }

        if (orders.isEmpty()) {
            Text(
                "Tidak ada pesanan dengan status ini.",
                modifier = Modifier.padding(24.dp),
                color = MaterialTheme.colorScheme.onSurfaceVariant
            )
        }
        LazyColumn(
            contentPadding = PaddingValues(start = 16.dp, end = 16.dp, bottom = 16.dp),
            verticalArrangement = Arrangement.spacedBy(8.dp)
        ) {
            items(orders.take(150), key = { it.id }) { o ->
                OrderCard(
                    store = store,
                    order = o,
                    checked = o.id in selected,
                    onCheckedChange = { on -> selected = if (on) selected + o.id else selected - o.id }
                )
            }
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
    Surface(
        color = MaterialTheme.colorScheme.primaryContainer,
        shape = RoundedCornerShape(10.dp),
        modifier = Modifier.fillMaxWidth().padding(horizontal = 16.dp, vertical = 4.dp)
    ) {
        Column(Modifier.padding(10.dp)) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Text("$count dipilih", fontWeight = FontWeight.SemiBold, modifier = Modifier.weight(1f))
                TextButton(onClick = onClear) { Text("Batal pilih") }
            }
            Row(Modifier.horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                Button(onClick = onArrange) { Text("Atur pengiriman") }
                OutlinedButton(onClick = onHandOver) { Text("Sudah diserahkan ke kurir") }
                OutlinedButton(onClick = onComplete) { Text("Tandai selesai") }
                OutlinedButton(onClick = onCancel) { Text("Batalkan") }
            }
        }
    }
}

@Composable
private fun OrderCard(store: ErpStore, order: Order, checked: Boolean, onCheckedChange: (Boolean) -> Unit) {
    val shop = store.storeOf(order)
    val warehouse = store.state.warehouses.firstOrNull { it.id == order.warehouseId }
    Card(
        shape = RoundedCornerShape(10.dp),
        colors = CardDefaults.cardColors(
            containerColor = if (checked) MaterialTheme.colorScheme.primaryContainer else MaterialTheme.colorScheme.surface
        ),
        elevation = CardDefaults.cardElevation(defaultElevation = 1.dp)
    ) {
        Row(Modifier.padding(start = 4.dp, end = 12.dp, top = 8.dp, bottom = 12.dp)) {
            Checkbox(checked = checked, onCheckedChange = onCheckedChange)
            Column(Modifier.weight(1f).padding(top = 10.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    if (shop != null) ChannelBadge(shop.channel, Modifier.weight(1f)) else Spacer(Modifier.weight(1f))
                    StatusBadge(order.status)
                }
                CodeText(order.externalId)
                Text("${shop?.name ?: "-"} · ${dateTime(order.createdAt)}", style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                Spacer(Modifier.height(2.dp))
                order.items.forEach { item ->
                    Text("${item.name} × ${item.qty}", style = MaterialTheme.typography.bodyMedium)
                    if (item.sku != null) CodeText(item.sku)
                    else Text("SKU belum di-mapping", color = MaterialTheme.colorScheme.error, style = MaterialTheme.typography.labelSmall)
                }
                Text("${order.buyer} · ${order.city}", style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Column(Modifier.weight(1f)) {
                        Text(order.courier, style = MaterialTheme.typography.labelMedium)
                        CodeText(order.trackingNo ?: "Resi belum ada")
                        Text(warehouse?.name ?: "", style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                    }
                    Column(horizontalAlignment = Alignment.End) {
                        Text(rupiah(order.total), fontWeight = FontWeight.Bold)
                        Text("ongkir ${rupiah(order.shippingFee)}", style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                    }
                }
            }
        }
    }
}
