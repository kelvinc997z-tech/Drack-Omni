package com.example.ui.screens

import androidx.compose.foundation.BorderStroke
import com.example.ui.components.ControlShape
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.border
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
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyListScope
import androidx.compose.foundation.selection.selectable
import androidx.compose.foundation.selection.selectableGroup
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.rounded.TrendingUp
import androidx.compose.material.icons.rounded.AddShoppingCart
import androidx.compose.material.icons.rounded.AutoAwesome
import androidx.compose.material.icons.rounded.CalendarMonth
import androidx.compose.material.icons.rounded.CheckCircle
import androidx.compose.material.icons.rounded.ErrorOutline
import androidx.compose.material.icons.rounded.Inventory2
import androidx.compose.material.icons.rounded.Refresh
import androidx.compose.material.icons.rounded.Speed
import androidx.compose.material.icons.rounded.Timeline
import androidx.compose.material3.Button
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.remember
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
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.drawText
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.rememberTextMeasurer
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.example.ai.InventoryForecastResult
import com.example.ai.InventoryForecastUiState
import com.example.data.Product
import com.example.ui.components.AppCard
import com.example.ui.components.IconBubble
import com.example.ui.components.SoftButton
import com.example.ui.components.StatCard
import com.example.ui.components.dateTime
import com.example.ui.components.successColor
import com.example.ui.components.warningColor
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import kotlin.math.roundToInt

private val forecastAxisDateFmt = SimpleDateFormat("dd MMM", Locale.forLanguageTag("id-ID"))

@Composable
fun ProductDetailTabRow(
    activeTab: Int,
    onSelectTab: (Int) -> Unit,
) {
    val scheme = MaterialTheme.colorScheme
    Row(
        modifier = Modifier
            .fillMaxWidth()
            .clip(CircleShape)
            .background(scheme.surface)
            .border(1.dp, scheme.outlineVariant, CircleShape)
            .padding(4.dp)
            .selectableGroup(),
        horizontalArrangement = Arrangement.spacedBy(4.dp),
    ) {
        val overviewSelected = activeTab == 0
        Row(
            modifier = Modifier
                .weight(1f)
                .heightIn(min = 44.dp)
                .clip(CircleShape)
                .background(if (overviewSelected) scheme.primary else Color.Transparent)
                .selectable(selected = overviewSelected, role = Role.Tab, onClick = { onSelectTab(0) })
                .padding(horizontal = 10.dp)
                .testTag("product_detail_overview_tab"),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.Center,
        ) {
            Icon(
                Icons.Rounded.Inventory2,
                contentDescription = null,
                tint = if (overviewSelected) scheme.onPrimary else scheme.onSurfaceVariant,
                modifier = Modifier.size(16.dp),
            )
            Spacer(Modifier.width(6.dp))
            Text(
                "Detail & SEO",
                style = MaterialTheme.typography.labelLarge,
                color = if (overviewSelected) scheme.onPrimary else scheme.onSurfaceVariant,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis,
            )
        }

        val forecastSelected = activeTab == 1
        Row(
            modifier = Modifier
                .weight(1f)
                .heightIn(min = 44.dp)
                .clip(CircleShape)
                .background(if (forecastSelected) scheme.primary else Color.Transparent)
                .selectable(selected = forecastSelected, role = Role.Tab, onClick = { onSelectTab(1) })
                .padding(horizontal = 10.dp)
                .testTag("product_detail_forecast_tab"),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.Center,
        ) {
            Icon(
                Icons.Rounded.Timeline,
                contentDescription = null,
                tint = if (forecastSelected) scheme.onPrimary else scheme.primary,
                modifier = Modifier.size(16.dp),
            )
            Spacer(Modifier.width(6.dp))
            Text(
                "Forecasting",
                style = MaterialTheme.typography.labelLarge,
                color = if (forecastSelected) scheme.onPrimary else scheme.onSurfaceVariant,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis,
            )
        }
    }
}

fun LazyListScope.inventoryForecastContent(
    product: Product,
    forecastState: InventoryForecastUiState,
    onGenerateForecast: () -> Unit,
    onApplyRestock: (Int) -> Unit,
) {
    item {
        val scheme = MaterialTheme.colorScheme
        AppCard(
            modifier = Modifier
                .fillMaxWidth()
                .testTag("inventory_forecast_header_card"),
            containerColor = scheme.primaryContainer.copy(alpha = 0.6f),
            borderColor = scheme.primary.copy(alpha = 0.3f),
            spacing = 12.dp,
        ) {
            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                IconBubble(Icons.Rounded.AutoAwesome)
                Column(Modifier.weight(1f)) {
                    Text(
                        "AI Inventory Forecasting",
                        style = MaterialTheme.typography.titleMedium,
                        fontWeight = FontWeight.SemiBold,
                        color = scheme.onPrimaryContainer,
                    )
                    Text(
                        "Proyeksi kecepatan penjualan & jadwal restock 30 hari ke depan untuk ${product.sku}",
                        style = MaterialTheme.typography.labelSmall,
                        color = scheme.onPrimaryContainer.copy(alpha = 0.85f),
                    )
                }
            }
            Button(
                shape = ControlShape,
                onClick = onGenerateForecast,
                enabled = forecastState !is InventoryForecastUiState.Loading,
                contentPadding = PaddingValues(horizontal = 18.dp, vertical = 12.dp),
                modifier = Modifier
                    .fillMaxWidth()
                    .heightIn(min = 48.dp)
                    .testTag("generate_inventory_forecast_button"),
            ) {
                if (forecastState is InventoryForecastUiState.Loading) {
                    CircularProgressIndicator(
                        modifier = Modifier.size(18.dp),
                        strokeWidth = 2.dp,
                        color = scheme.onPrimary,
                    )
                    Spacer(Modifier.width(10.dp))
                    Text("Gemini memprediksi sales velocity...")
                } else {
                    Icon(
                        if (forecastState is InventoryForecastUiState.Success) Icons.Rounded.Refresh else Icons.Rounded.AutoAwesome,
                        contentDescription = null,
                        modifier = Modifier.size(18.dp),
                    )
                    Spacer(Modifier.width(8.dp))
                    Text(
                        if (forecastState is InventoryForecastUiState.Success) "Perbarui Prediksi Restock"
                        else "Hitung Proyeksi & Tanggal Restock"
                    )
                }
            }
        }
    }

    when (forecastState) {
        InventoryForecastUiState.Idle -> {
            item {
                AppCard(Modifier.fillMaxWidth(), contentPadding = PaddingValues(20.dp)) {
                    Text(
                        "Ketuk tombol di atas untuk memproyeksikan kurva stok 30 hari ke depan dan tanggal restock optimal dari Gemini.",
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                    )
                }
            }
        }

        InventoryForecastUiState.Loading -> {
            item {
                AppCard(Modifier.fillMaxWidth(), contentPadding = PaddingValues(24.dp), spacing = 8.dp) {
                    Text("Menganalisis laju penjualan 30 hari...", style = MaterialTheme.typography.titleSmall)
                    Text(
                        "Menghitung reorder point, estimasi kehabisan stok, dan saran kuantitas restock via Gemini.",
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                    )
                }
            }
        }

        is InventoryForecastUiState.Error -> {
            item {
                val scheme = MaterialTheme.colorScheme
                Surface(
                    shape = RoundedCornerShape(18.dp),
                    color = scheme.errorContainer,
                    border = BorderStroke(1.dp, scheme.error.copy(alpha = 0.4f)),
                    modifier = Modifier.fillMaxWidth(),
                ) {
                    Row(Modifier.padding(14.dp), horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                        Icon(Icons.Rounded.ErrorOutline, contentDescription = null, tint = scheme.error)
                        Text(forecastState.message, style = MaterialTheme.typography.bodySmall, color = scheme.onErrorContainer)
                    }
                }
            }
        }

        is InventoryForecastUiState.Success -> {
            val data = forecastState.data

            item {
                val rateFormatted = String.format(Locale.forLanguageTag("id-ID"), "%.1f", data.predictedDailyRate)
                Row(horizontalArrangement = Arrangement.spacedBy(12.dp), modifier = Modifier.height(IntrinsicSize.Min)) {
                    StatCard(
                        label = "Kecepatan jual",
                        value = "$rateFormatted/hari",
                        modifier = Modifier.weight(1f).fillMaxHeight(),
                        hint = "${data.historical30dSold} terjual (30h)",
                        icon = Icons.Rounded.Speed,
                    )
                    StatCard(
                        label = "Saran restock",
                        value = data.suggestedRestockDateLabel,
                        modifier = Modifier.weight(1f).fillMaxHeight(),
                        hint = if (data.daysUntilReorderPoint == 0) "Segera hari ini" else "Dalam ${data.daysUntilReorderPoint} hari",
                        valueColor = if (data.daysUntilReorderPoint <= 5) warningColor() else MaterialTheme.colorScheme.primary,
                        icon = Icons.Rounded.CalendarMonth,
                    )
                }
            }

            item {
                Row(horizontalArrangement = Arrangement.spacedBy(12.dp), modifier = Modifier.height(IntrinsicSize.Min)) {
                    StatCard(
                        label = "Jumlah PO saran",
                        value = "+${data.suggestedRestockQty} unit",
                        modifier = Modifier.weight(1f).fillMaxHeight(),
                        hint = "Keyakinan: ${data.confidenceLabel}",
                        valueColor = successColor(),
                        icon = Icons.AutoMirrored.Rounded.TrendingUp,
                    )
                    StatCard(
                        label = "Est. habis tanpa PO",
                        value = data.stockoutDateLabel,
                        modifier = Modifier.weight(1f).fillMaxHeight(),
                        hint = "Batas aman ≤ ${data.lowStockThreshold}",
                        valueColor = MaterialTheme.colorScheme.error,
                        icon = Icons.Rounded.Inventory2,
                    )
                }
            }

            item {
                ForecastLineChartCard(data = data)
            }

            item {
                AppCard(Modifier.fillMaxWidth(), spacing = 10.dp) {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Text(
                            data.headline,
                            style = MaterialTheme.typography.titleSmall,
                            fontWeight = FontWeight.SemiBold,
                            modifier = Modifier.weight(1f),
                        )
                        Text(
                            dateTime(data.generatedAt),
                            style = MaterialTheme.typography.labelSmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                        )
                    }
                    Text(data.velocitySummary, style = MaterialTheme.typography.bodySmall)
                    if (data.actionSteps.isNotEmpty()) {
                        Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                            data.actionSteps.forEach { step ->
                                Row(
                                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                                    verticalAlignment = Alignment.Top,
                                ) {
                                    Icon(
                                        Icons.Rounded.CheckCircle,
                                        contentDescription = null,
                                        tint = successColor(),
                                        modifier = Modifier.size(16.dp),
                                    )
                                    Text(step, style = MaterialTheme.typography.bodySmall)
                                }
                            }
                        }
                    }
                    SoftButton(
                        onClick = { onApplyRestock(data.suggestedRestockQty) },
                        modifier = Modifier
                            .fillMaxWidth()
                            .testTag("forecast_apply_restock_button"),
                    ) {
                        Icon(Icons.Rounded.AddShoppingCart, contentDescription = null, modifier = Modifier.size(18.dp))
                        Spacer(Modifier.width(8.dp))
                        Text("Jadwalkan / Tambah Stok (+${data.suggestedRestockQty} unit)")
                    }
                }
            }
        }
    }
}

@Composable
private fun ForecastLineChartCard(data: InventoryForecastResult) {
    val scheme = MaterialTheme.colorScheme
    var selectedIdx by remember(data.generatedAt) {
        mutableIntStateOf(data.daysUntilReorderPoint.coerceIn(0, data.forecastDatesMs.lastIndex))
    }

    val selectedDateMs = data.forecastDatesMs.getOrNull(selectedIdx) ?: data.generatedAt
    val withRestockVal = data.projectedWithRestock.getOrNull(selectedIdx) ?: 0
    val withoutRestockVal = data.projectedWithoutRestock.getOrNull(selectedIdx) ?: 0

    AppCard(
        modifier = Modifier
            .fillMaxWidth()
            .testTag("inventory_forecast_line_chart"),
        spacing = 10.dp,
    ) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            Column(Modifier.weight(1f)) {
                Text(
                    "Proyeksi Stok 30 Hari ke Depan",
                    style = MaterialTheme.typography.titleSmall,
                    fontWeight = FontWeight.SemiBold,
                )
                Text(
                    "Sentuh atau geser grafik untuk simulasi tanggal restock",
                    style = MaterialTheme.typography.labelSmall,
                    color = scheme.onSurfaceVariant,
                )
            }
        }

        Row(
            Modifier
                .fillMaxWidth()
                .background(scheme.surfaceVariant.copy(alpha = 0.65f), RoundedCornerShape(14.dp))
                .padding(horizontal = 12.dp, vertical = 10.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Column(Modifier.weight(1f)) {
                val dayTag = when (selectedIdx) {
                    0 -> "Hari ini"
                    data.daysUntilReorderPoint -> "${forecastAxisDateFmt.format(Date(selectedDateMs))} · Tgl Restock"
                    else -> "${forecastAxisDateFmt.format(Date(selectedDateMs))} (+$selectedIdx hr)"
                }
                Text(dayTag, style = MaterialTheme.typography.labelSmall, color = scheme.onSurfaceVariant)
                Text(
                    "Dengan restock: $withRestockVal unit",
                    style = MaterialTheme.typography.titleSmall,
                    fontWeight = FontWeight.Bold,
                    color = scheme.primary,
                )
            }
            Column(horizontalAlignment = Alignment.End) {
                Text("Tanpa restock", style = MaterialTheme.typography.labelSmall, color = scheme.onSurfaceVariant)
                Text(
                    "$withoutRestockVal unit",
                    style = MaterialTheme.typography.labelLarge,
                    fontWeight = FontWeight.SemiBold,
                    color = if (withoutRestockVal <= data.lowStockThreshold) scheme.error else warningColor(),
                )
            }
        }

        ForecastLineCanvasChart(
            datesMs = data.forecastDatesMs,
            withoutRestock = data.projectedWithoutRestock,
            withRestock = data.projectedWithRestock,
            threshold = data.lowStockThreshold,
            reorderDayIdx = data.daysUntilReorderPoint,
            selectedIndex = selectedIdx,
            onSelectIndex = { selectedIdx = it },
        )

        Row(horizontalArrangement = Arrangement.spacedBy(12.dp)) {
            ForecastLegend(scheme.primary, "Dengan restock")
            ForecastLegend(warningColor(), "Tanpa restock")
            ForecastLegend(successColor(), "Batas aman (${data.lowStockThreshold})")
        }
    }
}

@Composable
private fun ForecastLineCanvasChart(
    datesMs: List<Long>,
    withoutRestock: List<Int>,
    withRestock: List<Int>,
    threshold: Int,
    reorderDayIdx: Int,
    selectedIndex: Int,
    onSelectIndex: (Int) -> Unit,
) {
    if (datesMs.isEmpty() || withRestock.isEmpty()) return
    val scheme = MaterialTheme.colorScheme
    val restockColor = scheme.primary
    val dropColor = warningColor()
    val safeColor = successColor()
    val gridColor = scheme.outlineVariant
    val labelColor = scheme.onSurfaceVariant
    val surfaceColor = scheme.surface
    val textMeasurer = rememberTextMeasurer()

    val maxStock = maxOf(
        threshold + 5,
        withRestock.maxOrNull() ?: 10,
        withoutRestock.maxOrNull() ?: 10,
        10,
    )
    val step = if (maxStock > 50) 20 else if (maxStock > 20) 10 else 5
    val niceMax = ((maxStock + step - 1) / step) * step

    Canvas(
        modifier = Modifier
            .fillMaxWidth()
            .height(200.dp)
            .semantics { contentDescription = "Grafik garis proyeksi stok 30 hari dengan dan tanpa restock." }
            .pointerInput(datesMs.size) {
                val leftPadPx = 36.dp.toPx()
                val rightPadPx = 10.dp.toPx()
                fun pick(x: Float) {
                    val plotW = (size.width - leftPadPx - rightPadPx).coerceAtLeast(1f)
                    val frac = ((x - leftPadPx) / plotW).coerceIn(0f, 1f)
                    onSelectIndex((frac * (datesMs.size - 1)).roundToInt().coerceIn(0, datesMs.lastIndex))
                }
                detectTapGestures { offset -> pick(offset.x) }
            }
            .pointerInput(datesMs.size) {
                val leftPadPx = 36.dp.toPx()
                val rightPadPx = 10.dp.toPx()
                fun pick(x: Float) {
                    val plotW = (size.width - leftPadPx - rightPadPx).coerceAtLeast(1f)
                    val frac = ((x - leftPadPx) / plotW).coerceIn(0f, 1f)
                    onSelectIndex((frac * (datesMs.size - 1)).roundToInt().coerceIn(0, datesMs.lastIndex))
                }
                detectHorizontalDragGestures { change, _ ->
                    change.consume()
                    pick(change.position.x)
                }
            }
    ) {
        val leftPad = 36.dp.toPx()
        val rightPad = 10.dp.toPx()
        val topPad = 14.dp.toPx()
        val bottomPad = 24.dp.toPx()
        val plotW = (size.width - leftPad - rightPad).coerceAtLeast(1f)
        val plotH = (size.height - topPad - bottomPad).coerceAtLeast(1f)

        fun xFor(i: Int): Float =
            if (datesMs.size <= 1) leftPad + plotW / 2f
            else leftPad + plotW * i.toFloat() / (datesMs.size - 1).toFloat()

        fun yFor(v: Int): Float =
            topPad + plotH * (1f - (v.toFloat() / niceMax.toFloat()).coerceIn(0f, 1f))

        val axisStyle = TextStyle(color = labelColor, fontSize = 10.sp)

        for (t in listOf(0, niceMax / 2, niceMax)) {
            val y = yFor(t)
            drawLine(gridColor, Offset(leftPad, y), Offset(leftPad + plotW, y), strokeWidth = 1.dp.toPx())
            drawText(textMeasurer.measure(t.toString(), axisStyle), topLeft = Offset(2.dp.toPx(), y - 7.dp.toPx()))
        }

        // Low-stock threshold guide line
        if (threshold in 1..niceMax) {
            val ty = yFor(threshold)
            drawLine(
                color = safeColor.copy(alpha = 0.85f),
                start = Offset(leftPad, ty),
                end = Offset(leftPad + plotW, ty),
                strokeWidth = 1.4.dp.toPx(),
                pathEffect = PathEffect.dashPathEffect(floatArrayOf(8f, 6f)),
            )
        }

        // Without-restock dashed curve
        val dropCoords = withoutRestock.mapIndexed { i, v -> Offset(xFor(i), yFor(v)) }
        val dropPath = Path().apply {
            moveTo(dropCoords.first().x, dropCoords.first().y)
            for (i in 1 until dropCoords.size) {
                lineTo(dropCoords[i].x, dropCoords[i].y)
            }
        }
        drawPath(
            path = dropPath,
            color = dropColor,
            style = Stroke(
                width = 2.dp.toPx(),
                cap = StrokeCap.Round,
                pathEffect = PathEffect.dashPathEffect(floatArrayOf(12f, 8f)),
            ),
        )

        // With-restock line + area fill
        val restockCoords = withRestock.mapIndexed { i, v -> Offset(xFor(i), yFor(v)) }
        val restockPath = Path().apply {
            moveTo(restockCoords.first().x, restockCoords.first().y)
            for (i in 1 until restockCoords.size) {
                lineTo(restockCoords[i].x, restockCoords[i].y)
            }
        }
        val restockFill = Path().apply {
            addPath(restockPath)
            lineTo(restockCoords.last().x, topPad + plotH)
            lineTo(restockCoords.first().x, topPad + plotH)
            close()
        }
        drawPath(
            path = restockFill,
            brush = Brush.verticalGradient(
                colors = listOf(restockColor.copy(alpha = 0.20f), Color.Transparent),
                startY = topPad,
                endY = topPad + plotH,
            )
        )
        drawPath(
            path = restockPath,
            color = restockColor,
            style = Stroke(width = 2.5.dp.toPx(), cap = StrokeCap.Round, join = StrokeJoin.Round),
        )

        // Reorder point marker pin
        val reorderSafe = reorderDayIdx.coerceIn(0, restockCoords.lastIndex)
        val reorderPt = restockCoords[reorderSafe]
        drawCircle(color = surfaceColor, radius = 6.dp.toPx(), center = reorderPt)
        drawCircle(color = safeColor, radius = 4.dp.toPx(), center = reorderPt)

        // Active scrubbed day guide
        val safeSel = selectedIndex.coerceIn(0, restockCoords.lastIndex)
        val sel = restockCoords[safeSel]
        drawLine(
            color = restockColor.copy(alpha = 0.45f),
            start = Offset(sel.x, topPad),
            end = Offset(sel.x, topPad + plotH),
            strokeWidth = 1.2.dp.toPx(),
            pathEffect = PathEffect.dashPathEffect(floatArrayOf(6f, 6f)),
        )
        drawCircle(color = surfaceColor, radius = 6.dp.toPx(), center = sel)
        drawCircle(color = restockColor, radius = 4.dp.toPx(), center = sel)

        val xIndices = listOf(0, datesMs.size / 2, datesMs.lastIndex).distinct()
        for (idx in xIndices) {
            val lbl = if (idx == 0) "Hari ini" else forecastAxisDateFmt.format(Date(datesMs[idx]))
            val measured = textMeasurer.measure(lbl, axisStyle)
            val rawX = xFor(idx) - measured.size.width / 2f
            val clampedX = rawX.coerceIn(leftPad, (leftPad + plotW - measured.size.width).coerceAtLeast(leftPad))
            drawText(measured, topLeft = Offset(clampedX, topPad + plotH + 6.dp.toPx()))
        }
    }
}

@Composable
private fun ForecastLegend(color: Color, label: String) {
    Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(5.dp)) {
        Box(Modifier.size(8.dp).background(color, CircleShape))
        Text(label, style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
    }
}
