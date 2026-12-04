package com.example.ui.screens

import android.app.Activity
import com.example.ui.components.ControlShape
import android.content.Context
import android.content.ContextWrapper
import android.os.Build
import android.print.PrintAttributes
import android.print.PrintManager
import android.text.TextUtils
import android.util.Log
import android.view.ViewGroup
import android.webkit.RenderProcessGoneDetail
import android.webkit.WebView
import android.webkit.WebViewClient
import androidx.activity.compose.BackHandler
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.rounded.ArrowBack
import androidx.compose.material.icons.rounded.LocalShipping
import androidx.compose.material.icons.rounded.Person
import androidx.compose.material.icons.rounded.Print
import androidx.compose.material.icons.rounded.StickyNote2
import androidx.compose.material3.Button
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import com.example.data.ErpState
import com.example.data.ErpStore
import com.example.data.Order
import com.example.ui.components.AppCard
import com.example.ui.components.ChannelBadge
import com.example.ui.components.CodeText
import com.example.ui.components.PillOption
import com.example.ui.components.SegmentedPills
import com.example.ui.components.StatusBadge
import com.example.ui.components.dateTime
import com.example.ui.components.number
import com.example.ui.components.rupiah
import com.example.ui.components.screenPadding

enum class OrderPrintType(val label: String, val shortLabel: String, val subtitle: String) {
    PACKING_SLIP(
        label = "Packing Slip",
        shortLabel = "Packing slip",
        subtitle = "Ringkasan isi pesanan, detail pembeli, dan catatan item",
    ),
    PICKING_LIST(
        label = "Picking List",
        shortLabel = "Picking list",
        subtitle = "Daftar barang urut gudang lalu SKU untuk diambil di rak",
    ),
    LABEL(
        label = "Label Pengiriman",
        shortLabel = "Cetak label",
        subtitle = "Label paket dengan detail penerima, pengirim, dan resi",
    ),
}

private data class PickingLine(
    val warehouseName: String,
    val sku: String,
    val name: String,
    val qty: Int,
    val orderCount: Int,
)

@Composable
fun OrderPrintScreen(
    store: ErpStore,
    orderIds: List<String>,
    printType: OrderPrintType,
    onChangeType: (OrderPrintType) -> Unit,
    onBack: () -> Unit,
    onMessage: (String) -> Unit,
) {
    BackHandler(onBack = onBack)

    val context = LocalContext.current
    val s = store.state
    val idSet = remember(orderIds) { orderIds.toSet() }
    val orders = remember(s.orders, idSet) { s.orders.filter { it.id in idSet } }
    var printWebView by remember { mutableStateOf<WebView?>(null) }

    DisposableEffect(Unit) {
        onDispose {
            printWebView?.let { wv ->
                (wv.parent as? ViewGroup)?.removeView(wv)
                wv.stopLoading()
                wv.destroy()
            }
            printWebView = null
        }
    }

    val pickingLines = remember(orders, s.warehouses, s.products) {
        buildPickingLines(orders, s)
    }

    fun triggerPrint() {
        if (orders.isEmpty()) {
            onMessage("Tidak ada pesanan untuk dicetak")
            return
        }
        val activity = context.findActivity()
        if (activity == null) {
            onMessage("Layanan cetak tidak tersedia")
            return
        }
        val html = buildPrintHtml(printType, orders, pickingLines, s)
        val jobName = "DrackOmni-${printType.label.replace(" ", "")}"

        printWebView?.let { old ->
            (old.parent as? ViewGroup)?.removeView(old)
            old.stopLoading()
            old.destroy()
        }

        val wv = WebView(activity).apply {
            webViewClient = object : WebViewClient() {
                override fun onPageFinished(view: WebView, url: String?) {
                    val printManager = activity.getSystemService(Context.PRINT_SERVICE) as PrintManager
                    printManager.print(
                        jobName,
                        view.createPrintDocumentAdapter(jobName),
                        PrintAttributes.Builder().build()
                    )
                }

                override fun onRenderProcessGone(view: WebView, detail: RenderProcessGoneDetail): Boolean {
                    val crashed = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) detail.didCrash() else true
                    Log.e("OrderPrintScreen", "Print WebView renderer gone (crashed=$crashed)")
                    (view.parent as? ViewGroup)?.removeView(view)
                    view.stopLoading()
                    view.destroy()
                    if (printWebView === view) printWebView = null
                    return true
                }
            }
            loadDataWithBaseURL(null, html, "text/html", "UTF-8", null)
        }
        printWebView = wv
    }

    LazyColumn(
        contentPadding = screenPadding(),
        verticalArrangement = Arrangement.spacedBy(14.dp),
    ) {
        item {
            Column(Modifier.fillMaxWidth()) {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    IconButton(
                        onClick = onBack,
                        modifier = Modifier
                            .size(48.dp)
                            .background(MaterialTheme.colorScheme.surface, CircleShape)
                            .testTag("print_back_button")
                    ) {
                        Icon(
                            Icons.AutoMirrored.Rounded.ArrowBack,
                            contentDescription = "Kembali ke pesanan",
                            tint = MaterialTheme.colorScheme.onSurface
                        )
                    }
                    Spacer(Modifier.width(12.dp))
                    Column(Modifier.weight(1f)) {
                        Text(
                            printType.label,
                            style = MaterialTheme.typography.headlineSmall,
                            modifier = Modifier.semantics { heading() }
                        )
                        Text(
                            "${orders.size} pesanan dipilih",
                            style = MaterialTheme.typography.labelMedium,
                            color = MaterialTheme.colorScheme.onSurfaceVariant
                        )
                    }
                    Button(
                        shape = ControlShape,
                        onClick = ::triggerPrint,
                        enabled = orders.isNotEmpty(),
                        modifier = Modifier
                            .heightIn(min = 48.dp)
                            .testTag("print_execute_button"),
                        contentPadding = PaddingValues(horizontal = 18.dp)
                    ) {
                        Icon(Icons.Rounded.Print, contentDescription = null, modifier = Modifier.size(18.dp))
                        Spacer(Modifier.width(8.dp))
                        Text("Cetak")
                    }
                }
                Spacer(Modifier.height(8.dp))
                Text(
                    printType.subtitle,
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant
                )
            }
        }

        item {
            val types = OrderPrintType.entries
            SegmentedPills(
                options = types.map { PillOption(it.shortLabel) },
                selectedIndex = types.indexOf(printType).coerceAtLeast(0),
                onSelect = { idx -> onChangeType(types[idx]) },
                modifier = Modifier.testTag("print_type_selector")
            )
        }

        if (orders.isEmpty()) {
            item {
                AppCard(Modifier.fillMaxWidth(), contentPadding = PaddingValues(24.dp)) {
                    Text(
                        "Tidak ada pesanan dipilih. Kembali ke halaman Pesanan lalu centang pesanan yang ingin dicetak.",
                        style = MaterialTheme.typography.bodyMedium,
                        color = MaterialTheme.colorScheme.onSurfaceVariant
                    )
                }
            }
        } else {
            when (printType) {
                OrderPrintType.PACKING_SLIP -> {
                    items(orders, key = { it.id }) { order ->
                        PackingSlipPreviewCard(order = order, state = s)
                    }
                }
                OrderPrintType.PICKING_LIST -> {
                    item {
                        PickingListPreviewCard(lines = pickingLines, orderCount = orders.size)
                    }
                }
                OrderPrintType.LABEL -> {
                    items(orders, key = { it.id }) { order ->
                        ShippingLabelPreviewCard(order = order, state = s)
                    }
                }
            }
        }
    }
}

@Composable
private fun PackingSlipPreviewCard(order: Order, state: ErpState) {
    val shop = state.stores.firstOrNull { it.id == order.storeId }
    val warehouse = state.warehouses.firstOrNull { it.id == order.warehouseId }
    val scheme = MaterialTheme.colorScheme
    val totalQty = order.items.sumOf { it.qty }

    AppCard(
        modifier = Modifier
            .fillMaxWidth()
            .testTag("packing_slip_card_${order.id}"),
        spacing = 12.dp
    ) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            Column(Modifier.weight(1f)) {
                Text(
                    "PACKING SLIP",
                    style = MaterialTheme.typography.labelSmall,
                    fontWeight = FontWeight.Bold,
                    color = scheme.primary
                )
                CodeText(order.externalId)
                Text(
                    "${shop?.name ?: "-"} · ${dateTime(order.createdAt)}",
                    style = MaterialTheme.typography.labelSmall,
                    color = scheme.onSurfaceVariant
                )
            }
            Column(horizontalAlignment = Alignment.End, verticalArrangement = Arrangement.spacedBy(4.dp)) {
                if (shop != null) ChannelBadge(shop.channel)
                StatusBadge(order.status)
            }
        }

        HorizontalDivider(color = scheme.outlineVariant)

        // Buyer & Shipping details
        Column(
            Modifier
                .fillMaxWidth()
                .background(scheme.surfaceVariant, RoundedCornerShape(14.dp))
                .padding(12.dp),
            verticalArrangement = Arrangement.spacedBy(10.dp)
        ) {
            Row(verticalAlignment = Alignment.Top) {
                Icon(Icons.Rounded.Person, contentDescription = null, tint = scheme.primary, modifier = Modifier.size(18.dp))
                Spacer(Modifier.width(8.dp))
                Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(2.dp)) {
                    Text("Penerima", style = MaterialTheme.typography.labelSmall, color = scheme.onSurfaceVariant)
                    Text(order.buyer, style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.SemiBold)
                    if (!order.buyerPhone.isNullOrBlank()) {
                        Text(order.buyerPhone, style = MaterialTheme.typography.bodySmall, color = scheme.onSurfaceVariant)
                    }
                    Text(order.buyerAddress ?: order.city, style = MaterialTheme.typography.bodySmall)
                }
            }
            HorizontalDivider(color = scheme.outlineVariant)
            Row(verticalAlignment = Alignment.Top) {
                Icon(Icons.Rounded.LocalShipping, contentDescription = null, tint = scheme.primary, modifier = Modifier.size(18.dp))
                Spacer(Modifier.width(8.dp))
                Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(2.dp)) {
                    Text("Pengiriman & Gudang", style = MaterialTheme.typography.labelSmall, color = scheme.onSurfaceVariant)
                    Text("${order.courier} · ${warehouse?.name ?: order.warehouseId} (${warehouse?.city ?: "-"})", style = MaterialTheme.typography.bodySmall, fontWeight = FontWeight.Medium)
                    CodeText(order.trackingNo ?: "Resi belum tersedia")
                }
            }
        }

        // Order items & specific item notes
        Text("Daftar isi paket ($totalQty unit)", style = MaterialTheme.typography.labelLarge)
        Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
            order.items.forEachIndexed { idx, item ->
                if (idx > 0) HorizontalDivider(color = scheme.outlineVariant)
                Row(verticalAlignment = Alignment.Top) {
                    Box(
                        Modifier
                            .padding(top = 2.dp)
                            .size(18.dp)
                            .border(1.5.dp, scheme.outline, RoundedCornerShape(4.dp))
                    )
                    Spacer(Modifier.width(10.dp))
                    Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(3.dp)) {
                        Text(item.name, style = MaterialTheme.typography.bodyMedium, fontWeight = FontWeight.Medium)
                        CodeText(item.sku ?: "(SKU belum di-mapping)")
                        if (!item.note.isNullOrBlank()) {
                            Row(
                                Modifier
                                    .fillMaxWidth()
                                    .padding(top = 2.dp)
                                    .background(scheme.primaryContainer, RoundedCornerShape(8.dp))
                                    .padding(horizontal = 8.dp, vertical = 5.dp),
                                verticalAlignment = Alignment.CenterVertically
                            ) {
                                Icon(
                                    Icons.Rounded.StickyNote2,
                                    contentDescription = null,
                                    tint = scheme.onPrimaryContainer,
                                    modifier = Modifier.size(14.dp)
                                )
                                Spacer(Modifier.width(6.dp))
                                Text(
                                    "Catatan: ${item.note}",
                                    style = MaterialTheme.typography.labelSmall,
                                    color = scheme.onPrimaryContainer,
                                    fontWeight = FontWeight.Medium
                                )
                            }
                        }
                    }
                    Spacer(Modifier.width(10.dp))
                    Column(horizontalAlignment = Alignment.End) {
                        Text("× ${item.qty}", style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.Bold)
                        Text(rupiah(item.price * item.qty), style = MaterialTheme.typography.labelSmall, color = scheme.onSurfaceVariant)
                    }
                }
            }
        }

        HorizontalDivider(color = scheme.outlineVariant)

        Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
            Row {
                Text("Subtotal produk", style = MaterialTheme.typography.bodySmall, color = scheme.onSurfaceVariant, modifier = Modifier.weight(1f))
                Text(rupiah(order.subtotal), style = MaterialTheme.typography.bodySmall)
            }
            Row {
                Text("Ongkos kirim", style = MaterialTheme.typography.bodySmall, color = scheme.onSurfaceVariant, modifier = Modifier.weight(1f))
                Text(rupiah(order.shippingFee), style = MaterialTheme.typography.bodySmall)
            }
            Row(Modifier.padding(top = 2.dp)) {
                Text("Total", style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.SemiBold, modifier = Modifier.weight(1f))
                Text(rupiah(order.total), style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.Bold)
            }
        }

        Text(
            "Pemeriksaan gudang: [ ] Lengkap & sesuai catatan item",
            style = MaterialTheme.typography.labelSmall,
            color = scheme.onSurfaceVariant
        )
    }
}

@Composable
private fun PickingListPreviewCard(lines: List<PickingLine>, orderCount: Int) {
    val scheme = MaterialTheme.colorScheme
    AppCard(
        modifier = Modifier
            .fillMaxWidth()
            .testTag("picking_list_card"),
        spacing = 10.dp
    ) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            Column(Modifier.weight(1f)) {
                Text("PICKING LIST", style = MaterialTheme.typography.labelSmall, fontWeight = FontWeight.Bold, color = scheme.primary)
                Text("$orderCount pesanan · ${lines.sumOf { it.qty }} total unit", style = MaterialTheme.typography.titleSmall)
            }
            Text(dateTime(System.currentTimeMillis()), style = MaterialTheme.typography.labelSmall, color = scheme.onSurfaceVariant)
        }
        HorizontalDivider(color = scheme.outlineVariant)
        lines.forEachIndexed { idx, line ->
            if (idx > 0) HorizontalDivider(color = scheme.outlineVariant)
            Row(verticalAlignment = Alignment.CenterVertically) {
                Box(
                    Modifier
                        .size(18.dp)
                        .border(1.5.dp, scheme.outline, RoundedCornerShape(4.dp))
                )
                Spacer(Modifier.width(10.dp))
                Column(Modifier.weight(1f)) {
                    Text(line.name, style = MaterialTheme.typography.bodyMedium, fontWeight = FontWeight.Medium)
                    CodeText(line.sku)
                    Text("${line.warehouseName} · ${line.orderCount} pesanan", style = MaterialTheme.typography.labelSmall, color = scheme.onSurfaceVariant)
                }
                Spacer(Modifier.width(12.dp))
                Text("${number(line.qty)}×", style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold)
            }
        }
    }
}

@Composable
private fun ShippingLabelPreviewCard(order: Order, state: ErpState) {
    val shop = state.stores.firstOrNull { it.id == order.storeId }
    val warehouse = state.warehouses.firstOrNull { it.id == order.warehouseId }

    Surface(
        shape = RoundedCornerShape(16.dp),
        color = Color.White,
        border = BorderStroke(1.5.dp, Color(0xFF94A3B8)),
        modifier = Modifier
            .fillMaxWidth()
            .testTag("shipping_label_card_${order.id}")
    ) {
        Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Text(order.courier, style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.Bold, color = Color.Black, modifier = Modifier.weight(1f))
                Text(shop?.channel?.label ?: "", style = MaterialTheme.typography.labelMedium, color = Color.Black)
            }
            HorizontalDivider(color = Color.Black.copy(alpha = 0.25f))
            Column(horizontalAlignment = Alignment.CenterHorizontally, modifier = Modifier.fillMaxWidth()) {
                BarcodeStripes(order.trackingNo ?: order.externalId)
                Spacer(Modifier.height(4.dp))
                Text(
                    order.trackingNo ?: "(resi belum tersedia)",
                    style = MaterialTheme.typography.labelMedium,
                    color = Color.Black
                )
            }
            HorizontalDivider(color = Color.Black.copy(alpha = 0.25f))
            Row(horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                Column(Modifier.weight(1f)) {
                    Text("Penerima", style = MaterialTheme.typography.labelSmall, color = Color.Black.copy(alpha = 0.6f))
                    Text(order.buyer, style = MaterialTheme.typography.labelLarge, fontWeight = FontWeight.SemiBold, color = Color.Black)
                    if (!order.buyerPhone.isNullOrBlank()) {
                        Text(order.buyerPhone, style = MaterialTheme.typography.labelSmall, color = Color.Black)
                    }
                    Text(order.buyerAddress ?: order.city, style = MaterialTheme.typography.labelSmall, color = Color.Black)
                }
                Column(Modifier.weight(1f)) {
                    Text("Pengirim", style = MaterialTheme.typography.labelSmall, color = Color.Black.copy(alpha = 0.6f))
                    Text(shop?.name ?: "-", style = MaterialTheme.typography.labelLarge, fontWeight = FontWeight.SemiBold, color = Color.Black)
                    Text(warehouse?.city ?: "-", style = MaterialTheme.typography.labelSmall, color = Color.Black)
                }
            }
            HorizontalDivider(color = Color.Black.copy(alpha = 0.25f))
            Column(verticalArrangement = Arrangement.spacedBy(2.dp)) {
                Text("No. pesanan: ${order.externalOrderIdLabel()}", style = MaterialTheme.typography.labelSmall, color = Color.Black.copy(alpha = 0.7f))
                order.items.forEach { item ->
                    Text("${item.sku ?: item.name} × ${item.qty}", style = MaterialTheme.typography.labelMedium, color = Color.Black)
                }
            }
        }
    }
}

private fun Order.externalOrderIdLabel(): String = externalId

@Composable
private fun BarcodeStripes(value: String) {
    val bars = remember(value) {
        buildList {
            for (ch in value) {
                val c = ch.code
                add((c % 3) + 1)
                add(((c shr 2) % 2) + 1)
            }
        }
    }
    Canvas(Modifier.fillMaxWidth().height(42.dp)) {
        val totalUnits = bars.sumOf { it + 1 }.coerceAtLeast(1)
        val unitW = size.width / totalUnits.toFloat()
        var x = 0f
        bars.forEachIndexed { idx, w ->
            if (idx % 2 == 0) {
                drawRect(Color.Black, topLeft = Offset(x, 0f), size = Size(w * unitW, size.height))
            }
            x += (w + 1) * unitW
        }
    }
}

private fun buildPickingLines(orders: List<Order>, state: ErpState): List<PickingLine> {
    data class Acc(val warehouse: String, val sku: String, val name: String, var qty: Int, val orderIds: MutableSet<String>)
    val map = LinkedHashMap<String, Acc>()
    for (o in orders) {
        val whName = state.warehouses.firstOrNull { it.id == o.warehouseId }?.name ?: o.warehouseId
        for (it in o.items) {
            val key = "${o.warehouseId}|${it.sku ?: it.name}"
            val prodName = state.products.firstOrNull { p -> p.sku == it.sku }?.name ?: it.name
            val acc = map.getOrPut(key) {
                Acc(whName, it.sku ?: "(belum di-mapping)", prodName, 0, mutableSetOf())
            }
            acc.qty += it.qty
            acc.orderIds += o.externalId
        }
    }
    return map.values
        .map { PickingLine(it.warehouse, it.sku, it.name, it.qty, it.orderIds.size) }
        .sortedWith(compareBy({ it.warehouseName }, { it.sku }))
}

private fun buildPrintHtml(
    type: OrderPrintType,
    orders: List<Order>,
    pickingLines: List<PickingLine>,
    state: ErpState,
): String {
    fun esc(v: String) = TextUtils.htmlEncode(v)

    val body = when (type) {
        OrderPrintType.PACKING_SLIP -> orders.joinToString("") { o ->
            val shop = state.stores.firstOrNull { it.id == o.storeId }
            val wh = state.warehouses.firstOrNull { it.id == o.warehouseId }
            val itemsHtml = o.items.joinToString("") { it ->
                val noteHtml = if (!it.note.isNullOrBlank()) {
                    """<div class="note">Catatan: ${esc(it.note)}</div>"""
                } else ""
                """
                <tr>
                  <td class="chk"><span class="box"></span></td>
                  <td>
                    <div class="item-name">${esc(it.name)}</div>
                    <div class="mono muted">${esc(it.sku ?: "(belum di-mapping)")}</div>
                    $noteHtml
                  </td>
                  <td class="num">${it.qty}</td>
                  <td class="num">${esc(rupiah(it.price * it.qty))}</td>
                </tr>
                """.trimIndent()
            }
            """
            <section class="sheet">
              <header class="head">
                <div>
                  <div class="eyebrow">PACKING SLIP</div>
                  <div class="mono big">${esc(o.externalId)}</div>
                  <div class="muted">${esc(shop?.name ?: "-")} · ${esc(dateTime(o.createdAt))}</div>
                </div>
                <div class="right">
                  <div><strong>${esc(shop?.channel?.label ?: "")}</strong></div>
                  <div class="muted">${esc(o.status.label)}</div>
                </div>
              </header>
              <div class="grid2">
                <div>
                  <div class="label">Penerima</div>
                  <div><strong>${esc(o.buyer)}</strong></div>
                  ${if (!o.buyerPhone.isNullOrBlank()) "<div>${esc(o.buyerPhone)}</div>" else ""}
                  <div>${esc(o.buyerAddress ?: o.city)}</div>
                </div>
                <div>
                  <div class="label">Pengiriman &amp; Gudang</div>
                  <div><strong>${esc(o.courier)}</strong></div>
                  <div class="mono">${esc(o.trackingNo ?: "Resi belum tersedia")}</div>
                  <div>${esc(wh?.name ?: o.warehouseId)} (${esc(wh?.city ?: "-")})</div>
                </div>
              </div>
              <table>
                <thead><tr><th class="chk"></th><th>Produk &amp; catatan</th><th class="num">Qty</th><th class="num">Subtotal</th></tr></thead>
                <tbody>$itemsHtml</tbody>
              </table>
              <div class="totals">
                <div><span>Total unit</span><span>${o.items.sumOf { it.qty }} item</span></div>
                <div><span>Subtotal</span><span>${esc(rupiah(o.subtotal))}</span></div>
                <div><span>Ongkir</span><span>${esc(rupiah(o.shippingFee))}</span></div>
                <div class="grand"><span>Total</span><span>${esc(rupiah(o.total))}</span></div>
              </div>
              <footer class="foot">Dicek oleh: __________________ &nbsp;&nbsp; Tanggal: ______________</footer>
            </section>
            """.trimIndent()
        }

        OrderPrintType.PICKING_LIST -> {
            val rowsHtml = pickingLines.joinToString("") { l ->
                """
                <tr>
                  <td>${esc(l.warehouseName)}</td>
                  <td class="mono">${esc(l.sku)}</td>
                  <td>${esc(l.name)}<div class="muted">${l.orderCount} pesanan</div></td>
                  <td class="num"><strong>${l.qty}</strong></td>
                  <td class="chk"><span class="box"></span></td>
                </tr>
                """.trimIndent()
            }
            """
            <section class="sheet">
              <header class="head">
                <div>
                  <div class="eyebrow">PICKING LIST</div>
                  <div class="big">${orders.size} pesanan</div>
                  <div class="muted">Dicetak ${esc(dateTime(System.currentTimeMillis()))} · urut gudang lalu SKU</div>
                </div>
              </header>
              <table>
                <thead><tr><th>Gudang</th><th>SKU</th><th>Produk</th><th class="num">Qty</th><th class="chk"></th></tr></thead>
                <tbody>$rowsHtml</tbody>
              </table>
            </section>
            """.trimIndent()
        }

        OrderPrintType.LABEL -> orders.joinToString("") { o ->
            val shop = state.stores.firstOrNull { it.id == o.storeId }
            val wh = state.warehouses.firstOrNull { it.id == o.warehouseId }
            val itemsHtml = o.items.joinToString("") { "<div>${esc(it.sku ?: it.name)} × ${it.qty}</div>" }
            """
            <section class="sheet label-card">
              <header class="head">
                <strong>${esc(o.courier)}</strong>
                <span>${esc(shop?.channel?.label ?: "")}</span>
              </header>
              <div class="resi">
                <div class="mono">${esc(o.trackingNo ?: o.externalId)}</div>
                ${if (o.trackingNo == null) "<div class='muted'>(resi belum tersedia)</div>" else ""}
              </div>
              <div class="grid2">
                <div>
                  <div class="label">Penerima</div>
                  <div><strong>${esc(o.buyer)}</strong></div>
                  ${if (!o.buyerPhone.isNullOrBlank()) "<div>${esc(o.buyerPhone)}</div>" else ""}
                  <div>${esc(o.buyerAddress ?: o.city)}</div>
                </div>
                <div>
                  <div class="label">Pengirim</div>
                  <div><strong>${esc(shop?.name ?: "-")}</strong></div>
                  <div>${esc(wh?.city ?: "-")}</div>
                </div>
              </div>
              <div class="items-mini">
                <div class="muted">No. pesanan: <span class="mono">${esc(o.externalId)}</span></div>
                $itemsHtml
              </div>
            </section>
            """.trimIndent()
        }
    }

    return """
        <!doctype html>
        <html lang="id">
        <head>
          <meta charset="utf-8" />
          <style>
            @page { size: A4; margin: 12mm; }
            * { box-sizing: border-box; }
            body { font-family: sans-serif; color: #0f172a; font-size: 12px; margin: 0; }
            .sheet { border: 1px solid #cbd5e1; border-radius: 8px; padding: 14px; margin-bottom: 14px; page-break-inside: avoid; }
            .label-card { border: 2px dashed #64748b; }
            .head { display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 1px solid #cbd5e1; padding-bottom: 8px; margin-bottom: 10px; }
            .eyebrow { font-size: 10px; font-weight: 700; color: #1d4ed8; letter-spacing: 0.06em; }
            .big { font-size: 15px; font-weight: 700; margin: 2px 0; }
            .mono { font-family: monospace; }
            .muted { color: #556274; font-size: 11px; }
            .right { text-align: right; }
            .grid2 { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; padding: 8px 0; border-bottom: 1px solid #e2e8f0; margin-bottom: 10px; }
            .label { font-size: 10px; text-transform: uppercase; color: #556274; margin-bottom: 2px; }
            table { width: 100%; border-collapse: collapse; margin-bottom: 10px; }
            th, td { text-align: left; padding: 6px 4px; border-bottom: 1px solid #e2e8f0; vertical-align: top; }
            th { font-size: 11px; color: #556274; }
            .num { text-align: right; white-space: nowrap; }
            .chk { width: 22px; }
            .box { display: inline-block; width: 13px; height: 13px; border: 1.5px solid #334155; border-radius: 2px; }
            .item-name { font-weight: 600; }
            .note { margin-top: 3px; background: #eff4ff; color: #1e40af; padding: 3px 6px; border-radius: 4px; font-size: 11px; }
            .totals { max-width: 240px; margin-left: auto; }
            .totals > div { display: flex; justify-content: space-between; padding: 2px 0; }
            .totals .grand { font-weight: 700; font-size: 13px; border-top: 1px solid #cbd5e1; padding-top: 4px; margin-top: 3px; }
            .foot { border-top: 1px dashed #cbd5e1; margin-top: 10px; padding-top: 8px; font-size: 11px; color: #556274; }
            .resi { text-align: center; padding: 10px 0; font-size: 14px; font-weight: 700; border-bottom: 1px solid #cbd5e1; }
            .items-mini { font-size: 11px; line-height: 1.45; }
          </style>
        </head>
        <body>$body</body>
        </html>
    """.trimIndent()
}

private tailrec fun Context.findActivity(): Activity? = when (this) {
    is Activity -> this
    is ContextWrapper -> baseContext.findActivity()
    else -> null
}
