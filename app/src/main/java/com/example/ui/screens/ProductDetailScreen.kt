package com.example.ui.screens

import androidx.activity.compose.BackHandler
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.gestures.detectHorizontalDragGestures
import androidx.compose.foundation.gestures.detectTapGestures
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.IntrinsicSize
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.rounded.ArrowBack
import androidx.compose.material.icons.automirrored.rounded.TrendingDown
import androidx.compose.material.icons.rounded.AddShoppingCart
import androidx.compose.material.icons.rounded.Insights
import androidx.compose.material.icons.rounded.Inventory2
import androidx.compose.material.icons.rounded.Storefront
import androidx.compose.material.icons.rounded.Tune
import androidx.compose.material.icons.rounded.Warehouse
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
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
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.PathEffect
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.StrokeJoin
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.TextMeasurer
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.drawText
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.rememberTextMeasurer
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.example.ai.InventoryForecastUiState
import com.example.ai.ListingSeoTarget
import com.example.ai.ListingSeoTone
import com.example.ai.ListingSeoUiState
import com.example.data.DailyStockPoint
import com.example.data.ErpStore
import com.example.data.Product
import com.example.ui.components.AdjustStockDialog
import com.example.ui.components.AppCard
import com.example.ui.components.ChannelBadge
import com.example.ui.components.CodeText
import com.example.ui.components.IconBubble
import com.example.ui.components.SectionCard
import com.example.ui.components.SoftButton
import com.example.ui.components.StatCard
import com.example.ui.components.dateTime
import com.example.ui.components.number
import com.example.ui.components.rupiah
import com.example.ui.components.screenPadding
import com.example.ui.components.successColor
import com.example.ui.components.warningColor
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import kotlin.math.ceil
import kotlin.math.roundToInt

private val shortDayFormat = SimpleDateFormat("dd MMM", Locale.forLanguageTag("id-ID"))

@Composable
fun ProductDetailScreen(
    store: ErpStore,
    sku: String,
    onBack: () -> Unit,
    onMessage: (String) -> Unit,
    seoState: ListingSeoUiState = ListingSeoUiState.Idle,
    onGenerateSeo: (Product, ListingSeoTarget, ListingSeoTone, String) -> Unit = { _, _, _, _ -> },
    forecastState: InventoryForecastUiState = InventoryForecastUiState.Idle,
    onGenerateForecast: (Product) -> Unit = {},
) {
    BackHandler(onBack = onBack)

    val s = store.state
    val product = s.products.firstOrNull { it.sku == sku }
    if (product == null) {
        onBack()
        return
    }

    val summary = store.stockOf(product.sku)
    val history = remember(s.movements, s.stock, product.sku) { store.stockHistory30Days(product.sku) }
    val listings = s.listings.filter { it.sku == product.sku }
    val movements = s.movements.filter { it.sku == product.sku }.takeLast(10).reversed()
    var activeTab by rememberSaveable(sku) { mutableIntStateOf(0) }
    var showAdjustDialog by remember { mutableStateOf(false) }
    var adjustInitialQtyOverride by remember { mutableStateOf<String?>(null) }

    LaunchedEffect(activeTab, product.sku) {
        if (activeTab == 1 && forecastState is InventoryForecastUiState.Idle) {
            onGenerateForecast(product)
        }
    }

    val totalSold30d = remember(history) { history.sumOf { it.soldUnits } }
    val avgDailySales = totalSold30d / 30f
    val daysOfCover: Int? = if (avgDailySales > 0.01f) (summary.available / avgDailySales).toInt() else null
    val target30d = ceil(avgDailySales * 30.0).toInt() + s.lowStockThreshold
    val recommendedRestock = maxOf(0, target30d - summary.available)

    LazyColumn(
        contentPadding = screenPadding(),
        verticalArrangement = Arrangement.spacedBy(14.dp),
    ) {
        item {
            ProductDetailTopBar(product = product, onBack = onBack)
        }

        item {
            ProductDetailTabRow(
                activeTab = activeTab,
                onSelectTab = { activeTab = it },
            )
        }

        if (activeTab == 1) {
            inventoryForecastContent(
                product = product,
                forecastState = forecastState,
                onGenerateForecast = { onGenerateForecast(product) },
                onApplyRestock = { qty ->
                    adjustInitialQtyOverride = qty.toString()
                    showAdjustDialog = true
                },
            )
        } else {
        item {
            Row(horizontalArrangement = Arrangement.spacedBy(12.dp), modifier = Modifier.height(IntrinsicSize.Min)) {
                StatCard(
                    label = "Stok tersedia",
                    value = number(summary.available),
                    modifier = Modifier.weight(1f).fillMaxHeight(),
                    hint = "Fisik ${summary.onHand} · dipesan ${summary.reserved}",
                    valueColor = when {
                        summary.available == 0 -> MaterialTheme.colorScheme.error
                        summary.available <= s.lowStockThreshold -> warningColor()
                        else -> successColor()
                    },
                    icon = Icons.Rounded.Inventory2
                )
                StatCard(
                    label = "Dikirim ke toko",
                    value = number(store.pushQty(product.sku)),
                    modifier = Modifier.weight(1f).fillMaxHeight(),
                    hint = "${s.stockPushPercent}% dari stok tersedia",
                    icon = Icons.Rounded.Storefront
                )
            }
        }

        item {
            ProductInsightsCard(
                product = product,
                available = summary.available,
                lowStockThreshold = s.lowStockThreshold,
                history = history,
                totalSold30d = totalSold30d,
                avgDailySales = avgDailySales,
                daysOfCover = daysOfCover,
                recommendedRestock = recommendedRestock,
                onRestockClick = { showAdjustDialog = true },
            )
        }

        item {
            val margin = if (product.price == 0L) 0 else ((product.price - product.cost) * 100 / product.price).toInt()
            AppCard(Modifier.fillMaxWidth(), spacing = 10.dp) {
                Text("Harga & margin", style = MaterialTheme.typography.titleSmall, modifier = Modifier.semantics { heading() })
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    DetailMetric("HPP", rupiah(product.cost), Modifier.weight(1f))
                    DetailMetric("Harga jual", rupiah(product.price), Modifier.weight(1f))
                    DetailMetric("Margin", "$margin%", Modifier.weight(0.75f))
                }
            }
        }

        item {
            SectionCard("Stok per gudang", trailing = { IconBubble(Icons.Rounded.Warehouse) }) {
                s.warehouses.forEachIndexed { idx, w ->
                    if (idx > 0) HorizontalDivider(color = MaterialTheme.colorScheme.outlineVariant)
                    val row = s.stock.firstOrNull { it.sku == product.sku && it.warehouseId == w.id }
                    val onHand = row?.onHand ?: 0
                    val reserved = row?.reserved ?: 0
                    val avail = maxOf(0, onHand - reserved)
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Column(Modifier.weight(1f)) {
                            Text(w.name, style = MaterialTheme.typography.bodyMedium, fontWeight = FontWeight.Medium)
                            Text(w.city, style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                        }
                        Column(horizontalAlignment = Alignment.End) {
                            Text("$avail tersedia", style = MaterialTheme.typography.labelLarge, fontWeight = FontWeight.SemiBold)
                            Text("fisik $onHand · dipesan $reserved", style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                        }
                    }
                }
                SoftButton(
                    onClick = { showAdjustDialog = true },
                    modifier = Modifier.fillMaxWidth().testTag("product_detail_adjust_stock_button")
                ) {
                    Icon(Icons.Rounded.Tune, contentDescription = null, modifier = Modifier.size(18.dp))
                    Spacer(Modifier.width(8.dp))
                    Text("Sesuaikan stok")
                }
            }
        }

        item {
            ListingSeoSection(
                store = store,
                product = product,
                seoState = seoState,
                onGenerate = { target, tone, highlights ->
                    onGenerateSeo(product, target, tone, highlights)
                },
                onMessage = onMessage,
            )
        }

        item {
            SectionCard("Listing di marketplace (${listings.size})") {
                if (listings.isEmpty()) {
                    Text(
                        "Belum ada listing terhubung ke SKU ini.",
                        style = MaterialTheme.typography.bodyMedium,
                        color = MaterialTheme.colorScheme.onSurfaceVariant
                    )
                } else {
                    listings.forEachIndexed { idx, l ->
                        if (idx > 0) HorizontalDivider(color = MaterialTheme.colorScheme.outlineVariant)
                        val shop = s.stores.firstOrNull { it.id == l.storeId }
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(2.dp)) {
                                if (shop != null) ChannelBadge(shop.channel)
                                Text(l.title, style = MaterialTheme.typography.bodyMedium)
                                Text(shop?.name ?: "-", style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                            }
                            Spacer(Modifier.width(12.dp))
                            Column(horizontalAlignment = Alignment.End) {
                                Text(rupiah(l.price), style = MaterialTheme.typography.labelLarge)
                                Text("stok ${number(l.stock)}", style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                            }
                        }
                    }
                }
            }
        }

        item {
            SectionCard("Mutasi terakhir") {
                if (movements.isEmpty()) {
                    Text(
                        "Belum ada mutasi stok untuk SKU ini.",
                        style = MaterialTheme.typography.bodyMedium,
                        color = MaterialTheme.colorScheme.onSurfaceVariant
                    )
                } else {
                    movements.forEachIndexed { idx, m ->
                        if (idx > 0) HorizontalDivider(color = MaterialTheme.colorScheme.outlineVariant)
                        val whName = s.warehouses.firstOrNull { it.id == m.warehouseId }?.name ?: m.warehouseId
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            Column(Modifier.weight(1f)) {
                                Text(m.note, style = MaterialTheme.typography.bodySmall, fontWeight = FontWeight.Medium)
                                Text("${dateTime(m.at)} · $whName", style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                            }
                            val deltaColor = if (m.delta >= 0) successColor() else MaterialTheme.colorScheme.error
                            val prefix = if (m.delta >= 0) "+" else "−"
                            Text(
                                "$prefix${kotlin.math.abs(m.delta)}",
                                style = MaterialTheme.typography.labelLarge,
                                fontWeight = FontWeight.SemiBold,
                                color = deltaColor
                            )
                        }
                    }
                }
            }
        }
        }
    }

    if (showAdjustDialog) {
        val defaultQty = adjustInitialQtyOverride ?: if (recommendedRestock > 0 && (summary.available <= s.lowStockThreshold || (daysOfCover != null && daysOfCover <= 14))) recommendedRestock.toString() else ""
        AdjustStockDialog(
            store = store,
            product = product,
            initialMode = ErpStore.AdjustMode.IN,
            initialQty = defaultQty,
            onDismiss = {
                adjustInitialQtyOverride = null
                showAdjustDialog = false
            },
            onDone = { msg ->
                adjustInitialQtyOverride = null
                showAdjustDialog = false
                onMessage(msg)
            }
        )
    }
}

@Composable
private fun ProductDetailTopBar(product: Product, onBack: () -> Unit) {
    Column(Modifier.fillMaxWidth()) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            IconButton(
                onClick = onBack,
                modifier = Modifier
                    .size(48.dp)
                    .background(MaterialTheme.colorScheme.surface, CircleShape)
                    .testTag("product_detail_back_button")
            ) {
                Icon(
                    Icons.AutoMirrored.Rounded.ArrowBack,
                    contentDescription = "Kembali ke produk",
                    tint = MaterialTheme.colorScheme.onSurface
                )
            }
            Spacer(Modifier.width(12.dp))
            Box(
                Modifier
                    .size(44.dp)
                    .background(MaterialTheme.colorScheme.primaryContainer, RoundedCornerShape(14.dp)),
                contentAlignment = Alignment.Center
            ) {
                Text(
                    product.name.split(" ").take(2).joinToString("") { it.take(1) }.uppercase(),
                    color = MaterialTheme.colorScheme.onPrimaryContainer,
                    style = MaterialTheme.typography.titleMedium
                )
            }
            Spacer(Modifier.width(12.dp))
            Column(Modifier.weight(1f)) {
                Text(
                    product.category,
                    style = MaterialTheme.typography.labelMedium,
                    color = MaterialTheme.colorScheme.primary
                )
                CodeText(product.sku)
            }
        }
        Spacer(Modifier.height(12.dp))
        Text(
            product.name,
            style = MaterialTheme.typography.headlineMedium,
            color = MaterialTheme.colorScheme.onBackground,
            modifier = Modifier.semantics { heading() }
        )
    }
}

@Composable
private fun ProductInsightsCard(
    product: Product,
    available: Int,
    lowStockThreshold: Int,
    history: List<DailyStockPoint>,
    totalSold30d: Int,
    avgDailySales: Float,
    daysOfCover: Int?,
    recommendedRestock: Int,
    onRestockClick: () -> Unit,
) {
    val scheme = MaterialTheme.colorScheme
    val warnColor = warningColor()
    val goodColor = successColor()

    val (badgeLabel, badgeColor) = when {
        available == 0 -> "Stok Habis" to scheme.error
        available <= lowStockThreshold || (daysOfCover != null && daysOfCover <= 7) -> "Perlu Restock" to warnColor
        else -> "Stok Aman" to goodColor
    }

    val needsRestock = available <= lowStockThreshold || (daysOfCover != null && daysOfCover <= 14)
    var selectedIdx by remember(product.sku, history.size) { mutableIntStateOf((history.size - 1).coerceAtLeast(0)) }
    val selectedPoint = history.getOrNull(selectedIdx)

    AppCard(
        modifier = Modifier
            .fillMaxWidth()
            .testTag("product_insights_section"),
        spacing = 12.dp,
    ) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            IconBubble(Icons.Rounded.Insights)
            Spacer(Modifier.width(10.dp))
            Column(Modifier.weight(1f)) {
                Text(
                    "Product Insights",
                    style = MaterialTheme.typography.titleMedium,
                    modifier = Modifier.semantics { heading() }
                )
                Text(
                    "Level stok 30 hari terakhir",
                    style = MaterialTheme.typography.labelSmall,
                    color = scheme.onSurfaceVariant
                )
            }
            Text(
                badgeLabel,
                color = badgeColor,
                style = MaterialTheme.typography.labelSmall,
                fontWeight = FontWeight.SemiBold,
                modifier = Modifier
                    .background(badgeColor.copy(alpha = 0.14f), CircleShape)
                    .padding(horizontal = 10.dp, vertical = 4.dp)
            )
        }

        if (selectedPoint != null) {
            val isToday = selectedIdx == history.lastIndex
            val dateLabel = shortDayFormat.format(Date(selectedPoint.dayStartMs)) + if (isToday) " (Hari ini)" else ""
            Row(
                Modifier
                    .fillMaxWidth()
                    .background(scheme.surfaceVariant, RoundedCornerShape(14.dp))
                    .padding(horizontal = 12.dp, vertical = 10.dp),
                verticalAlignment = Alignment.CenterVertically
            ) {
                Column(Modifier.weight(1f)) {
                    Text(dateLabel, style = MaterialTheme.typography.labelMedium, color = scheme.onSurfaceVariant)
                    Text(
                        if (isToday) "Stok fisik ${selectedPoint.onHand} · tersedia ${selectedPoint.available}"
                        else "Stok akhir hari: ${selectedPoint.onHand} unit",
                        style = MaterialTheme.typography.titleSmall,
                        fontWeight = FontWeight.SemiBold
                    )
                }
                Column(horizontalAlignment = Alignment.End) {
                    if (selectedPoint.restockedUnits > 0) {
                        Text(
                            "+${selectedPoint.restockedUnits} masuk",
                            style = MaterialTheme.typography.labelSmall,
                            fontWeight = FontWeight.SemiBold,
                            color = goodColor
                        )
                    }
                    if (selectedPoint.soldUnits > 0) {
                        Text(
                            "−${selectedPoint.soldUnits} terjual",
                            style = MaterialTheme.typography.labelSmall,
                            color = scheme.onSurfaceVariant
                        )
                    }
                    if (selectedPoint.restockedUnits == 0 && selectedPoint.soldUnits == 0) {
                        Text("Tidak ada mutasi", style = MaterialTheme.typography.labelSmall, color = scheme.onSurfaceVariant)
                    }
                }
            }
        }

        StockHistoryChart(
            history = history,
            threshold = lowStockThreshold,
            selectedIndex = selectedIdx,
            onSelectIndex = { selectedIdx = it },
            modifier = Modifier
                .fillMaxWidth()
                .testTag("product_insights_stock_chart")
        )

        Row(horizontalArrangement = Arrangement.spacedBy(14.dp), modifier = Modifier.fillMaxWidth()) {
            ChartLegendItem(color = scheme.primary, label = "Stok harian")
            ChartLegendItem(color = warnColor, label = "Batas aman ($lowStockThreshold)")
            ChartLegendItem(color = goodColor, label = "Restock")
        }

        val avgFormatted = String.format(Locale.forLanguageTag("id-ID"), "%.1f", avgDailySales)
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            DetailMetric("Terjual (30h)", "$totalSold30d unit", Modifier.weight(1f), hint = "$avgFormatted/hari")
            DetailMetric(
                "Estimasi habis",
                daysOfCover?.let { "$it hari" } ?: "> 30 hari",
                Modifier.weight(1f),
                valueColor = when {
                    daysOfCover == null -> goodColor
                    daysOfCover <= 3 -> scheme.error
                    daysOfCover <= 7 -> warnColor
                    else -> scheme.onSurface
                }
            )
            DetailMetric(
                "Saran restock",
                if (needsRestock && recommendedRestock > 0) "+$recommendedRestock unit" else "Cukup",
                Modifier.weight(1f),
                valueColor = if (needsRestock && recommendedRestock > 0) scheme.primary else goodColor
            )
        }

        val insightSummary = when {
            available == 0 ->
                "Stok habis dengan rata-rata penjualan $avgFormatted unit/hari. Segera restock minimal ${maxOf(recommendedRestock, lowStockThreshold)} unit."
            needsRestock && recommendedRestock > 0 ->
                "Dengan rata-rata terjual $avgFormatted unit/hari, stok saat ini diperkirakan bertahan ${daysOfCover ?: 0} hari. Disarankan tambah +$recommendedRestock unit untuk cakupan 30 hari."
            else ->
                "Stok dalam kondisi sehat untuk ${daysOfCover?.let { "$it hari ke depan" } ?: "lebih dari 30 hari"} berdasarkan tren 30 hari terakhir."
        }

        Row(
            Modifier
                .fillMaxWidth()
                .background(
                    if (needsRestock) warnColor.copy(alpha = 0.10f) else scheme.primaryContainer,
                    RoundedCornerShape(14.dp)
                )
                .padding(12.dp),
            verticalAlignment = Alignment.Top
        ) {
            Icon(
                Icons.AutoMirrored.Rounded.TrendingDown,
                contentDescription = null,
                tint = if (needsRestock) warnColor else scheme.onPrimaryContainer,
                modifier = Modifier.size(18.dp)
            )
            Spacer(Modifier.width(8.dp))
            Text(
                insightSummary,
                style = MaterialTheme.typography.bodySmall,
                color = if (needsRestock) scheme.onSurface else scheme.onPrimaryContainer
            )
        }

        if (needsRestock) {
            SoftButton(
                onClick = onRestockClick,
                modifier = Modifier.fillMaxWidth().testTag("product_insights_restock_button")
            ) {
                Icon(Icons.Rounded.AddShoppingCart, contentDescription = null, modifier = Modifier.size(18.dp))
                Spacer(Modifier.width(8.dp))
                Text(if (recommendedRestock > 0) "Restock sekarang (+$recommendedRestock)" else "Tambah stok sekarang")
            }
        }
    }
}

@Composable
private fun StockHistoryChart(
    history: List<DailyStockPoint>,
    threshold: Int,
    selectedIndex: Int,
    onSelectIndex: (Int) -> Unit,
    modifier: Modifier = Modifier,
) {
    if (history.isEmpty()) return

    val scheme = MaterialTheme.colorScheme
    val lineColor = scheme.primary
    val gridColor = scheme.outlineVariant
    val labelColor = scheme.onSurfaceVariant
    val warnColor = warningColor()
    val goodColor = successColor()
    val surfaceColor = scheme.surface
    val textMeasurer = rememberTextMeasurer()

    val maxStock = maxOf(
        threshold + 4,
        history.maxOf { it.onHand },
        10
    )
    // Round y-axis max up to a clean multiple of 5 or 10.
    val step = if (maxStock > 40) 10 else 5
    val niceMax = ((maxStock + step - 1) / step) * step

    val chartDescription = "Grafik level stok 30 hari terakhir, dari ${history.first().onHand} unit menjadi ${history.last().onHand} unit."

    Column(modifier) {
        Canvas(
            modifier = Modifier
                .fillMaxWidth()
                .height(190.dp)
                .semantics { contentDescription = chartDescription }
                .pointerInput(history) {
                    val leftPadPx = 34.dp.toPx()
                    val rightPadPx = 10.dp.toPx()
                    fun pickIndex(x: Float) {
                        val plotW = (size.width - leftPadPx - rightPadPx).coerceAtLeast(1f)
                        val fraction = ((x - leftPadPx) / plotW).coerceIn(0f, 1f)
                        val idx = (fraction * (history.size - 1)).roundToInt().coerceIn(0, history.lastIndex)
                        onSelectIndex(idx)
                    }
                    detectTapGestures { offset -> pickIndex(offset.x) }
                }
                .pointerInput(history) {
                    val leftPadPx = 34.dp.toPx()
                    val rightPadPx = 10.dp.toPx()
                    fun pickIndex(x: Float) {
                        val plotW = (size.width - leftPadPx - rightPadPx).coerceAtLeast(1f)
                        val fraction = ((x - leftPadPx) / plotW).coerceIn(0f, 1f)
                        val idx = (fraction * (history.size - 1)).roundToInt().coerceIn(0, history.lastIndex)
                        onSelectIndex(idx)
                    }
                    detectHorizontalDragGestures { change, _ ->
                        change.consume()
                        pickIndex(change.position.x)
                    }
                }
        ) {
            val leftPad = 34.dp.toPx()
            val rightPad = 10.dp.toPx()
            val topPad = 12.dp.toPx()
            val bottomPad = 24.dp.toPx()
            val plotW = (size.width - leftPad - rightPad).coerceAtLeast(1f)
            val plotH = (size.height - topPad - bottomPad).coerceAtLeast(1f)

            fun xFor(i: Int): Float =
                if (history.size <= 1) leftPad + plotW / 2f
                else leftPad + plotW * i.toFloat() / (history.size - 1).toFloat()

            fun yFor(value: Int): Float =
                topPad + plotH * (1f - (value.toFloat() / niceMax.toFloat()).coerceIn(0f, 1f))

            val axisStyle = TextStyle(color = labelColor, fontSize = 10.sp)

            // Y-axis grid lines & labels
            val ticks = listOf(0, niceMax / 2, niceMax)
            for (t in ticks) {
                val y = yFor(t)
                drawLine(gridColor, Offset(leftPad, y), Offset(leftPad + plotW, y), strokeWidth = 1.dp.toPx())
                drawAxisLabel(textMeasurer, t.toString(), axisStyle, Offset(2.dp.toPx(), y - 7.dp.toPx()))
            }

            // Threshold dashed line
            if (threshold in 1..niceMax) {
                val ty = yFor(threshold)
                drawLine(
                    color = warnColor.copy(alpha = 0.85f),
                    start = Offset(leftPad, ty),
                    end = Offset(leftPad + plotW, ty),
                    strokeWidth = 1.5.dp.toPx(),
                    pathEffect = PathEffect.dashPathEffect(floatArrayOf(10f, 8f))
                )
            }

            val coords = history.mapIndexed { i, p -> Offset(xFor(i), yFor(p.onHand)) }

            // Smooth area + line path
            val linePath = Path().apply {
                moveTo(coords.first().x, coords.first().y)
                for (i in 1 until coords.size) {
                    val prev = coords[i - 1]
                    val curr = coords[i]
                    val midX = (prev.x + curr.x) / 2f
                    cubicTo(midX, prev.y, midX, curr.y, curr.x, curr.y)
                }
            }
            val fillPath = Path().apply {
                addPath(linePath)
                lineTo(coords.last().x, topPad + plotH)
                lineTo(coords.first().x, topPad + plotH)
                close()
            }

            drawPath(
                path = fillPath,
                brush = Brush.verticalGradient(
                    colors = listOf(lineColor.copy(alpha = 0.24f), Color.Transparent),
                    startY = topPad,
                    endY = topPad + plotH
                )
            )
            drawPath(
                path = linePath,
                color = lineColor,
                style = Stroke(width = 2.5.dp.toPx(), cap = StrokeCap.Round, join = StrokeJoin.Round)
            )

            // Restock event markers
            history.forEachIndexed { i, p ->
                if (p.restockedUnits > 0) {
                    val c = coords[i]
                    drawCircle(color = surfaceColor, radius = 4.5.dp.toPx(), center = c)
                    drawCircle(color = goodColor, radius = 3.dp.toPx(), center = c)
                }
            }

            // Selected day vertical guide & dot
            val safeIdx = selectedIndex.coerceIn(0, coords.lastIndex)
            val sel = coords[safeIdx]
            drawLine(
                color = lineColor.copy(alpha = 0.45f),
                start = Offset(sel.x, topPad),
                end = Offset(sel.x, topPad + plotH),
                strokeWidth = 1.2.dp.toPx(),
                pathEffect = PathEffect.dashPathEffect(floatArrayOf(6f, 6f))
            )
            drawCircle(color = surfaceColor, radius = 6.dp.toPx(), center = sel)
            drawCircle(color = lineColor, radius = 4.dp.toPx(), center = sel)

            // X-axis date labels (oldest, mid, today)
            val xIndices = listOf(0, history.size / 2, history.lastIndex).distinct()
            for (idx in xIndices) {
                val text = if (idx == history.lastIndex) "Hari ini" else shortDayFormat.format(Date(history[idx].dayStartMs))
                val measured = textMeasurer.measure(text, axisStyle)
                val rawX = xFor(idx) - measured.size.width / 2f
                val clampedX = rawX.coerceIn(leftPad, (leftPad + plotW - measured.size.width).coerceAtLeast(leftPad))
                drawText(measured, topLeft = Offset(clampedX, topPad + plotH + 6.dp.toPx()))
            }
        }
    }
}

private fun androidx.compose.ui.graphics.drawscope.DrawScope.drawAxisLabel(
    measurer: TextMeasurer,
    text: String,
    style: TextStyle,
    topLeft: Offset,
) {
    val result = measurer.measure(text, style)
    drawText(result, topLeft = topLeft)
}

@Composable
private fun ChartLegendItem(color: Color, label: String) {
    Row(verticalAlignment = Alignment.CenterVertically) {
        Box(
            Modifier
                .size(8.dp)
                .background(color, CircleShape)
        )
        Spacer(Modifier.width(6.dp))
        Text(label, style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
    }
}

@Composable
private fun DetailMetric(
    label: String,
    value: String,
    modifier: Modifier = Modifier,
    hint: String? = null,
    valueColor: Color = MaterialTheme.colorScheme.onSurface,
) {
    Column(
        modifier
            .background(MaterialTheme.colorScheme.surfaceVariant, RoundedCornerShape(14.dp))
            .padding(horizontal = 10.dp, vertical = 8.dp)
    ) {
        Text(label, style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.onSurfaceVariant, maxLines = 1)
        Text(value, style = MaterialTheme.typography.labelLarge, fontWeight = FontWeight.SemiBold, color = valueColor, maxLines = 1)
        if (hint != null) {
            Text(hint, style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.onSurfaceVariant, maxLines = 1)
        }
    }
}
