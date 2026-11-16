package com.example.ui.components

import androidx.compose.animation.animateColorAsState
import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.FastOutSlowInEasing
import androidx.compose.animation.core.Spring
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.spring
import androidx.compose.animation.core.tween
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.gestures.detectTapGestures
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.PieChart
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
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import com.example.data.Channel
import java.util.Locale
import kotlin.math.PI
import kotlin.math.atan2
import kotlin.math.cos
import kotlin.math.hypot
import kotlin.math.sin

data class ChannelSalesSlice(
    val channel: Channel,
    val revenue: Long,
    val orderCount: Int,
)

private enum class PieMetricMode(val label: String) {
    REVENUE("Porsi Omzet"),
    ORDERS("Jumlah Pesanan"),
}

@Composable
fun ChannelSalesPieCard(
    slices: List<ChannelSalesSlice>,
    periodLabel: String = "30 hari terakhir",
    modifier: Modifier = Modifier,
) {
    val scheme = MaterialTheme.colorScheme
    var metricIndex by rememberSaveable { mutableIntStateOf(0) }
    val metric = PieMetricMode.entries[metricIndex.coerceIn(0, PieMetricMode.entries.lastIndex)]
    var selectedChannelName by rememberSaveable { mutableStateOf<String?>(null) }
    val selectedChannel = selectedChannelName?.let { name -> Channel.entries.firstOrNull { it.name == name } }

    val orderedSlices = remember(slices, metric) {
        slices.sortedByDescending {
            if (metric == PieMetricMode.REVENUE) it.revenue else it.orderCount.toLong()
        }
    }
    val totalValue = remember(orderedSlices, metric) {
        orderedSlices.sumOf { if (metric == PieMetricMode.REVENUE) it.revenue else it.orderCount.toLong() }
    }
    val topChannel = remember(orderedSlices, totalValue) {
        if (totalValue > 0L) orderedSlices.firstOrNull()?.channel else null
    }

    val channelColors = Channel.entries.associateWith { channelColor(it) }

    val sweepProgress = remember { Animatable(0f) }
    LaunchedEffect(slices, metricIndex) {
        sweepProgress.snapTo(0f)
        sweepProgress.animateTo(
            targetValue = 1f,
            animationSpec = tween(durationMillis = 650, easing = FastOutSlowInEasing),
        )
    }

    val idLocale = remember { Locale.forLanguageTag("id-ID") }

    AppCard(
        modifier = modifier
            .fillMaxWidth()
            .testTag("dashboard_channel_pie_card"),
        spacing = 14.dp,
    ) {
        Row(
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(10.dp),
            modifier = Modifier.fillMaxWidth(),
        ) {
            IconBubble(Icons.Rounded.PieChart, size = 38.dp)
            Column(Modifier.weight(1f)) {
                Text(
                    "Porsi Penjualan per Channel",
                    style = MaterialTheme.typography.titleSmall,
                    fontWeight = FontWeight.Bold,
                )
                Text(
                    "$periodLabel · ketuk irisan atau channel untuk rincian",
                    style = MaterialTheme.typography.bodySmall,
                    color = scheme.onSurfaceVariant,
                )
            }
        }

        SegmentedPills(
            options = PieMetricMode.entries.map { PillOption(it.label) },
            selectedIndex = metricIndex,
            onSelect = { idx ->
                metricIndex = idx
                selectedChannelName = null
            },
            modifier = Modifier
                .fillMaxWidth()
                .testTag("dashboard_pie_metric_toggle"),
        )

        val selectedSlice = selectedChannel?.let { ch -> orderedSlices.firstOrNull { it.channel == ch } }
        val activeFraction = if (totalValue > 0L && selectedSlice != null) {
            val valLong = if (metric == PieMetricMode.REVENUE) selectedSlice.revenue else selectedSlice.orderCount.toLong()
            valLong.toFloat() / totalValue.toFloat()
        } else {
            1f
        }

        val pieDescription = buildString {
            append("Grafik pie porsi penjualan channel: ")
            if (totalValue <= 0L) {
                append("belum ada penjualan")
            } else {
                orderedSlices.forEachIndexed { idx, s ->
                    val valLong = if (metric == PieMetricMode.REVENUE) s.revenue else s.orderCount.toLong()
                    val pct = (valLong.toDouble() / totalValue.toDouble()) * 100.0
                    if (idx > 0) append(", ")
                    append("${s.channel.label} ${String.format(idLocale, "%.1f", pct)} persen")
                }
            }
        }

        BoxWithConstraints(modifier = Modifier.fillMaxWidth()) {
            val isWide = maxWidth >= 520.dp
            val chartContent: @Composable () -> Unit = {
                Box(
                    contentAlignment = Alignment.Center,
                    modifier = Modifier
                        .size(216.dp)
                        .semantics { contentDescription = pieDescription }
                        .testTag("dashboard_channel_pie_canvas"),
                ) {
                    val gapDegrees = if (orderedSlices.count {
                            (if (metric == PieMetricMode.REVENUE) it.revenue else it.orderCount.toLong()) > 0L
                        } > 1
                    ) 2.5f else 0f

                    val computedAngles = remember(orderedSlices, totalValue, metric, gapDegrees) {
                        if (totalValue <= 0L) {
                            emptyList()
                        } else {
                            val activeSlices = orderedSlices.filter {
                                (if (metric == PieMetricMode.REVENUE) it.revenue else it.orderCount.toLong()) > 0L
                            }
                            val totalGap = gapDegrees * activeSlices.size
                            val usableAngle = (360f - totalGap).coerceAtLeast(1f)
                            var cursor = -90f
                            activeSlices.map { slice ->
                                val rawVal = if (metric == PieMetricMode.REVENUE) slice.revenue else slice.orderCount.toLong()
                                val sweep = usableAngle * (rawVal.toFloat() / totalValue.toFloat())
                                val start = cursor + gapDegrees / 2f
                                cursor += sweep + gapDegrees
                                Triple(slice, start, sweep)
                            }
                        }
                    }

                    val animScales = Channel.entries.associateWith { ch ->
                        animateFloatAsState(
                            targetValue = when {
                                selectedChannel == null -> 1f
                                selectedChannel == ch -> 1.07f
                                else -> 0.96f
                            },
                            animationSpec = spring(
                                dampingRatio = Spring.DampingRatioMediumBouncy,
                                stiffness = Spring.StiffnessMedium,
                            ),
                            label = "pie_scale_${ch.name}",
                        ).value
                    }
                    val animAlphas = Channel.entries.associateWith { ch ->
                        animateFloatAsState(
                            targetValue = if (selectedChannel == null || selectedChannel == ch) 1f else 0.34f,
                            animationSpec = tween(220),
                            label = "pie_alpha_${ch.name}",
                        ).value
                    }

                    val emptyTrackColor = scheme.surfaceVariant

                    Canvas(
                        modifier = Modifier
                            .size(216.dp)
                            .pointerInput(computedAngles) {
                                detectTapGestures { offset ->
                                    if (computedAngles.isEmpty()) return@detectTapGestures
                                    val cx = size.width / 2f
                                    val cy = size.height / 2f
                                    val dx = offset.x - cx
                                    val dy = offset.y - cy
                                    val dist = hypot(dx, dy)
                                    val maxR = minOf(cx, cy)
                                    val innerR = maxR * 0.42f
                                    if (dist < innerR || dist > maxR) {
                                        selectedChannelName = null
                                        return@detectTapGestures
                                    }
                                    var angle = Math.toDegrees(atan2(dy.toDouble(), dx.toDouble())).toFloat()
                                    if (angle < -90f) angle += 360f
                                    val hit = computedAngles.firstOrNull { (_, start, sweep) ->
                                        val normStart = if (start < -90f) start + 360f else start
                                        angle >= normStart && angle <= normStart + sweep
                                    }
                                    if (hit != null) {
                                        val tapped = hit.first.channel
                                        selectedChannelName = if (selectedChannel == tapped) null else tapped.name
                                    } else {
                                        selectedChannelName = null
                                    }
                                }
                            }
                    ) {
                        val minDim = minOf(size.width, size.height)
                        val strokeW = minDim * 0.21f
                        val baseDiameter = minDim - strokeW - 18.dp.toPx()
                        val center = Offset(size.width / 2f, size.height / 2f)

                        if (computedAngles.isEmpty()) {
                            drawArc(
                                color = emptyTrackColor,
                                startAngle = 0f,
                                sweepAngle = 360f,
                                useCenter = false,
                                topLeft = Offset(center.x - baseDiameter / 2f, center.y - baseDiameter / 2f),
                                size = Size(baseDiameter, baseDiameter),
                                style = Stroke(width = strokeW),
                            )
                        } else {
                            computedAngles.forEach { (slice, startAngle, fullSweep) ->
                                val sweep = fullSweep * sweepProgress.value
                                if (sweep <= 0.1f) return@forEach
                                val ch = slice.channel
                                val scale = animScales[ch] ?: 1f
                                val alpha = animAlphas[ch] ?: 1f
                                val sliceStroke = if (selectedChannel == ch) strokeW * 1.12f else strokeW
                                val diameter = baseDiameter * scale
                                val midRad = ((startAngle + fullSweep / 2f) * PI / 180.0)
                                val popOffsetPx = if (selectedChannel == ch) 4.dp.toPx() else 0f
                                val offsetCenter = Offset(
                                    center.x + (cos(midRad) * popOffsetPx).toFloat(),
                                    center.y + (sin(midRad) * popOffsetPx).toFloat(),
                                )
                                drawArc(
                                    color = channelColors.getValue(ch).copy(alpha = alpha),
                                    startAngle = startAngle,
                                    sweepAngle = sweep,
                                    useCenter = false,
                                    topLeft = Offset(
                                        offsetCenter.x - diameter / 2f,
                                        offsetCenter.y - diameter / 2f,
                                    ),
                                    size = Size(diameter, diameter),
                                    style = Stroke(width = sliceStroke, cap = StrokeCap.Butt),
                                )
                            }
                        }
                    }

                    // Center summary readout inside donut hole
                    Column(
                        horizontalAlignment = Alignment.CenterHorizontally,
                        verticalArrangement = Arrangement.spacedBy(2.dp),
                        modifier = Modifier
                            .width(106.dp)
                            .clip(CircleShape)
                            .clickable(
                                enabled = selectedChannel != null,
                                onClickLabel = "Tampilkan total semua channel",
                            ) { selectedChannelName = null }
                            .padding(horizontal = 4.dp, vertical = 6.dp),
                    ) {
                        if (totalValue <= 0L) {
                            Text(
                                "0%",
                                style = MaterialTheme.typography.titleLarge,
                                fontWeight = FontWeight.Bold,
                                color = scheme.onSurfaceVariant,
                            )
                            Text(
                                "Belum ada data",
                                style = MaterialTheme.typography.labelSmall,
                                color = scheme.onSurfaceVariant,
                                textAlign = TextAlign.Center,
                            )
                        } else if (selectedSlice != null) {
                            Text(
                                selectedSlice.channel.label,
                                style = MaterialTheme.typography.labelSmall,
                                fontWeight = FontWeight.SemiBold,
                                color = channelColors.getValue(selectedSlice.channel),
                                maxLines = 1,
                                overflow = TextOverflow.Ellipsis,
                            )
                            Text(
                                "${String.format(idLocale, "%.1f", activeFraction * 100f)}%",
                                style = MaterialTheme.typography.titleLarge,
                                fontWeight = FontWeight.Bold,
                                color = scheme.onSurface,
                            )
                            Text(
                                if (metric == PieMetricMode.REVENUE) {
                                    compactRupiah(selectedSlice.revenue)
                                } else {
                                    "${number(selectedSlice.orderCount)} pesanan"
                                },
                                style = MaterialTheme.typography.labelSmall,
                                color = scheme.onSurfaceVariant,
                                maxLines = 1,
                            )
                        } else {
                            Text(
                                if (metric == PieMetricMode.REVENUE) "Total Omzet" else "Total Pesanan",
                                style = MaterialTheme.typography.labelSmall,
                                color = scheme.onSurfaceVariant,
                                textAlign = TextAlign.Center,
                            )
                            Text(
                                if (metric == PieMetricMode.REVENUE) compactRupiah(totalValue) else number(totalValue.toInt()),
                                style = MaterialTheme.typography.titleLarge,
                                fontWeight = FontWeight.Bold,
                                color = scheme.onSurface,
                                maxLines = 1,
                            )
                            Text(
                                "${orderedSlices.size} marketplace",
                                style = MaterialTheme.typography.labelSmall,
                                color = scheme.primary,
                                fontWeight = FontWeight.Medium,
                            )
                        }
                    }
                }
            }

            val breakdownContent: @Composable (Modifier) -> Unit = { mod ->
                Column(
                    modifier = mod,
                    verticalArrangement = Arrangement.spacedBy(8.dp),
                ) {
                    orderedSlices.forEach { slice ->
                        val valLong = if (metric == PieMetricMode.REVENUE) slice.revenue else slice.orderCount.toLong()
                        val fraction = if (totalValue > 0L) valLong.toFloat() / totalValue.toFloat() else 0f
                        ChannelContributionRow(
                            slice = slice,
                            metric = metric,
                            fraction = fraction,
                            color = channelColors.getValue(slice.channel),
                            selected = selectedChannel == slice.channel,
                            isTop = topChannel == slice.channel,
                            locale = idLocale,
                            onClick = {
                                selectedChannelName = if (selectedChannel == slice.channel) null else slice.channel.name
                            },
                        )
                    }
                }
            }

            if (isWide) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(16.dp),
                ) {
                    chartContent()
                    breakdownContent(Modifier.weight(1f))
                }
            } else {
                Column(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalAlignment = Alignment.CenterHorizontally,
                    verticalArrangement = Arrangement.spacedBy(12.dp),
                ) {
                    chartContent()
                    breakdownContent(Modifier.fillMaxWidth())
                }
            }
        }
    }
}

@Composable
private fun ChannelContributionRow(
    slice: ChannelSalesSlice,
    metric: PieMetricMode,
    fraction: Float,
    color: Color,
    selected: Boolean,
    isTop: Boolean,
    locale: Locale,
    onClick: () -> Unit,
) {
    val scheme = MaterialTheme.colorScheme
    val rowBg by animateColorAsState(
        targetValue = if (selected) scheme.primaryContainer else scheme.surfaceVariant.copy(alpha = 0.68f),
        animationSpec = tween(200),
        label = "pie_row_bg_${slice.channel.name}",
    )
    val borderColor by animateColorAsState(
        targetValue = if (selected) scheme.primary.copy(alpha = 0.65f) else Color.Transparent,
        animationSpec = tween(200),
        label = "pie_row_border_${slice.channel.name}",
    )
    val pctLabel = "${String.format(locale, "%.1f", fraction * 100f)}%"

    Column(
        modifier = Modifier
            .fillMaxWidth()
            .heightIn(min = 48.dp)
            .clip(RoundedCornerShape(14.dp))
            .background(rowBg)
            .border(1.dp, borderColor, RoundedCornerShape(14.dp))
            .clickable(onClickLabel = "Sorot ${slice.channel.label}", onClick = onClick)
            .padding(horizontal = 12.dp, vertical = 10.dp)
            .testTag("dashboard_pie_channel_${slice.channel.name}"),
        verticalArrangement = Arrangement.spacedBy(6.dp),
    ) {
        Row(
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(8.dp),
        ) {
            Box(
                Modifier
                    .size(10.dp)
                    .background(color, CircleShape)
            )
            Text(
                slice.channel.label,
                style = MaterialTheme.typography.labelLarge,
                fontWeight = FontWeight.SemiBold,
                color = scheme.onSurface,
                modifier = Modifier.weight(1f),
                maxLines = 1,
                overflow = TextOverflow.Ellipsis,
            )
            if (isTop) {
                PillBadge(
                    label = "Teratas",
                    tint = scheme.primary,
                    container = scheme.primary.copy(alpha = 0.12f),
                )
            }
            Text(
                pctLabel,
                style = MaterialTheme.typography.labelLarge,
                fontWeight = FontWeight.Bold,
                color = color,
            )
        }

        Box(
            modifier = Modifier
                .fillMaxWidth()
                .height(6.dp)
                .clip(CircleShape)
                .background(scheme.surface.copy(alpha = 0.85f))
        ) {
            Box(
                modifier = Modifier
                    .fillMaxWidth(fraction.coerceIn(0f, 1f))
                    .height(6.dp)
                    .clip(CircleShape)
                    .background(color)
            )
        }

        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.SpaceBetween,
        ) {
            Text(
                rupiah(slice.revenue),
                style = MaterialTheme.typography.bodySmall,
                fontWeight = if (metric == PieMetricMode.REVENUE) FontWeight.SemiBold else FontWeight.Normal,
                color = scheme.onSurface,
            )
            Text(
                "${number(slice.orderCount)} pesanan",
                style = MaterialTheme.typography.bodySmall,
                fontWeight = if (metric == PieMetricMode.ORDERS) FontWeight.SemiBold else FontWeight.Normal,
                color = scheme.onSurfaceVariant,
            )
        }
    }
}

private fun compactRupiah(value: Long): String = when {
    value >= 1_000_000_000L -> String.format(Locale.forLanguageTag("id-ID"), "Rp%.1fM", value / 1_000_000_000.0)
    value >= 1_000_000L -> String.format(Locale.forLanguageTag("id-ID"), "Rp%.1fjt", value / 1_000_000.0)
    value >= 1_000L -> String.format(Locale.forLanguageTag("id-ID"), "Rp%.0frb", value / 1_000.0)
    else -> rupiah(value)
}
