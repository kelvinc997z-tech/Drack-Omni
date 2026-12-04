package com.example.ui.components

import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.animateColorAsState
import androidx.compose.animation.animateContentSize
import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.FastOutSlowInEasing
import androidx.compose.animation.core.Spring
import androidx.compose.animation.core.animateIntAsState
import androidx.compose.animation.core.spring
import androidx.compose.animation.core.tween
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.scaleIn
import androidx.compose.animation.scaleOut
import androidx.compose.animation.shrinkHorizontally
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.selection.toggleable
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.NotificationAdd
import androidx.compose.material.icons.rounded.NotificationsActive
import androidx.compose.material.icons.rounded.Tune
import androidx.compose.material.icons.rounded.Warehouse
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Checkbox
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.graphics.lerp
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import com.example.data.Product
import com.example.data.StockAlertSubscription
import com.example.data.StockRow
import com.example.data.StockSummary
import com.example.data.Warehouse
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch

enum class StockStatusFilter(val label: String) {
    ALL("Semua"),
    AVAILABLE("Tersedia"),
    LOW("Menipis"),
    OUT("Habis"),
}

private enum class StockUpdateFeedbackTone {
    INCREASE,
    DECREASE,
    INFO,
}

private data class StockSnapshot(
    val onHand: Int,
    val reserved: Int,
    val available: Int,
    val defaultWarehouseId: String,
    val perWarehouse: Map<String, Pair<Int, Int>>,
)

@Composable
fun rememberAnimatedLong(target: Long, durationMillis: Int = 380): Long {
    var displayValue by remember { mutableStateOf(target) }
    var startValue by remember { mutableStateOf(target) }
    val progress = remember { Animatable(1f) }

    LaunchedEffect(target) {
        if (target == displayValue) return@LaunchedEffect
        startValue = displayValue
        progress.snapTo(0f)
        progress.animateTo(
            targetValue = 1f,
            animationSpec = tween(durationMillis = durationMillis, easing = FastOutSlowInEasing),
        ) {
            displayValue = startValue + ((target - startValue) * value).toLong()
        }
        displayValue = target
    }
    return displayValue
}

@Composable
fun StockProductCard(
    product: Product,
    summary: StockSummary,
    warehouses: List<Warehouse>,
    stockByWarehouse: Map<String, StockRow>,
    pushQty: Int,
    lowStockThreshold: Int,
    subscription: StockAlertSubscription?,
    defaultWarehouse: Warehouse?,
    inSelectMode: Boolean,
    checked: Boolean,
    onCheckedChange: (Boolean) -> Unit,
    onAlertClick: () -> Unit,
    onAdjustClick: () -> Unit,
    modifier: Modifier = Modifier,
) {
    val scheme = MaterialTheme.colorScheme
    val success = successColor()
    val warning = warningColor()

    val currentSnapshot = remember(
        summary.onHand,
        summary.reserved,
        summary.available,
        product.defaultWarehouseId,
        stockByWarehouse,
    ) {
        StockSnapshot(
            onHand = summary.onHand,
            reserved = summary.reserved,
            available = summary.available,
            defaultWarehouseId = product.defaultWarehouseId,
            perWarehouse = stockByWarehouse.mapValues { (_, row) -> row.onHand to row.reserved },
        )
    }

    var previousSnapshot by remember { mutableStateOf<StockSnapshot?>(null) }
    var changedWarehouseIds by remember { mutableStateOf<Set<String>>(emptySet()) }
    var feedbackLabel by remember { mutableStateOf<String?>(null) }
    var feedbackTone by remember { mutableStateOf(StockUpdateFeedbackTone.INFO) }
    var showFeedbackChip by remember { mutableStateOf(false) }

    val highlightProgress = remember { Animatable(0f) }
    val pulseScale = remember { Animatable(1f) }

    LaunchedEffect(currentSnapshot) {
        val prev = previousSnapshot
        previousSnapshot = currentSnapshot
        if (prev == null || prev == currentSnapshot) return@LaunchedEffect

        val deltaAvail = currentSnapshot.available - prev.available
        val deltaOnHand = currentSnapshot.onHand - prev.onHand
        val warehouseChanged = currentSnapshot.defaultWarehouseId != prev.defaultWarehouseId

        val updatedWarehouses = buildSet {
            val allWhIds = (prev.perWarehouse.keys + currentSnapshot.perWarehouse.keys).toSet()
            allWhIds.forEach { whId ->
                if (prev.perWarehouse[whId] != currentSnapshot.perWarehouse[whId]) {
                    add(whId)
                }
            }
            if (warehouseChanged) {
                add(currentSnapshot.defaultWarehouseId)
            }
        }
        changedWarehouseIds = updatedWarehouses

        when {
            deltaAvail > 0 -> {
                feedbackLabel = "+${number(deltaAvail)} unit"
                feedbackTone = StockUpdateFeedbackTone.INCREASE
            }
            deltaAvail < 0 -> {
                feedbackLabel = "${number(deltaAvail)} unit"
                feedbackTone = StockUpdateFeedbackTone.DECREASE
            }
            deltaOnHand > 0 -> {
                feedbackLabel = "+${number(deltaOnHand)} fisik"
                feedbackTone = StockUpdateFeedbackTone.INCREASE
            }
            deltaOnHand < 0 -> {
                feedbackLabel = "${number(deltaOnHand)} fisik"
                feedbackTone = StockUpdateFeedbackTone.DECREASE
            }
            warehouseChanged -> {
                feedbackLabel = "Gudang diubah"
                feedbackTone = StockUpdateFeedbackTone.INFO
            }
            else -> {
                feedbackLabel = "Stok diperbarui"
                feedbackTone = StockUpdateFeedbackTone.INFO
            }
        }

        showFeedbackChip = true
        highlightProgress.snapTo(1f)
        pulseScale.snapTo(1f)

        val scaleJob = launch {
            pulseScale.animateTo(
                targetValue = 1.016f,
                animationSpec = spring(
                    dampingRatio = Spring.DampingRatioMediumBouncy,
                    stiffness = Spring.StiffnessMedium,
                ),
            )
            pulseScale.animateTo(
                targetValue = 1f,
                animationSpec = spring(
                    dampingRatio = Spring.DampingRatioNoBouncy,
                    stiffness = Spring.StiffnessMediumLow,
                ),
            )
        }

        delay(550)
        highlightProgress.animateTo(
            targetValue = 0f,
            animationSpec = tween(durationMillis = 850, easing = FastOutSlowInEasing),
        )
        delay(350)
        scaleJob.join()
        showFeedbackChip = false
        changedWarehouseIds = emptySet()
    }

    val animatedAvailable by animateIntAsState(
        targetValue = summary.available,
        animationSpec = tween(durationMillis = 360, easing = FastOutSlowInEasing),
        label = "available_${product.sku}",
    )
    val animatedPushQty by animateIntAsState(
        targetValue = pushQty,
        animationSpec = tween(durationMillis = 360, easing = FastOutSlowInEasing),
        label = "push_${product.sku}",
    )
    val animatedInventoryValue = rememberAnimatedLong(
        target = summary.onHand.toLong() * product.cost,
        durationMillis = 380,
    )

    val targetAvailColor = when {
        summary.available == 0 -> scheme.error
        summary.available <= lowStockThreshold -> warning
        else -> scheme.onSurface
    }
    val animatedAvailColor by animateColorAsState(
        targetValue = targetAvailColor,
        animationSpec = tween(durationMillis = 280),
        label = "avail_color_${product.sku}",
    )

    val pulseAccent = when (feedbackTone) {
        StockUpdateFeedbackTone.INCREASE -> success
        StockUpdateFeedbackTone.DECREASE -> warning
        StockUpdateFeedbackTone.INFO -> scheme.primary
    }

    val baseContainerColor by animateColorAsState(
        targetValue = if (checked) scheme.primaryContainer else scheme.surface,
        animationSpec = tween(durationMillis = 240),
        label = "card_bg_${product.sku}",
    )
    val baseBorderColor by animateColorAsState(
        targetValue = if (checked) scheme.primary else scheme.outlineVariant,
        animationSpec = tween(durationMillis = 240),
        label = "card_border_${product.sku}",
    )

    val effectiveContainerColor = lerp(
        baseContainerColor,
        lerp(baseContainerColor, pulseAccent, 0.12f),
        highlightProgress.value,
    )
    val effectiveBorderColor = lerp(
        baseBorderColor,
        pulseAccent,
        highlightProgress.value * 0.85f,
    )

    val selectableModifier = if (inSelectMode) {
        Modifier
            .clip(CardShape)
            .toggleable(
                value = checked,
                role = Role.Checkbox,
                onValueChange = onCheckedChange,
            )
    } else {
        Modifier
    }

    AppCard(
        modifier = modifier
            .fillMaxWidth()
            .graphicsLayer {
                scaleX = pulseScale.value
                scaleY = pulseScale.value
            }
            .then(selectableModifier)
            .animateContentSize(
                animationSpec = spring(
                    dampingRatio = Spring.DampingRatioNoBouncy,
                    stiffness = Spring.StiffnessMediumLow,
                )
            )
            .testTag("stock_card_${product.sku}"),
        containerColor = effectiveContainerColor,
        borderColor = effectiveBorderColor,
        spacing = 8.dp,
    ) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            AnimatedVisibility(
                visible = inSelectMode,
                enter = fadeIn(tween(180)) + scaleIn(initialScale = 0.8f),
                exit = fadeOut(tween(150)) + shrinkHorizontally(),
            ) {
                Checkbox(
                    checked = checked,
                    onCheckedChange = null,
                    modifier = Modifier.size(48.dp),
                )
            }
            Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(3.dp)) {
                Text(product.name, style = MaterialTheme.typography.titleSmall)
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(6.dp),
                ) {
                    CodeText(product.sku)
                    if (defaultWarehouse != null) {
                        Row(
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(3.dp),
                            modifier = Modifier
                                .background(scheme.primary.copy(alpha = 0.1f), CircleShape)
                                .padding(horizontal = 7.dp, vertical = 2.dp)
                                .testTag("stock_default_wh_badge_${product.sku}"),
                        ) {
                            Icon(
                                Icons.Rounded.Warehouse,
                                contentDescription = null,
                                tint = scheme.primary,
                                modifier = Modifier.size(12.dp),
                            )
                            Text(
                                defaultWarehouse.name,
                                style = MaterialTheme.typography.labelSmall,
                                color = scheme.primary,
                                fontWeight = FontWeight.SemiBold,
                            )
                        }
                    }
                }
            }
            Column(horizontalAlignment = Alignment.End) {
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(6.dp),
                ) {
                    AnimatedVisibility(
                        visible = showFeedbackChip && feedbackLabel != null,
                        enter = fadeIn(tween(180)) + scaleIn(initialScale = 0.85f),
                        exit = fadeOut(tween(240)) + scaleOut(targetScale = 0.9f),
                    ) {
                        Text(
                            feedbackLabel.orEmpty(),
                            style = MaterialTheme.typography.labelSmall,
                            fontWeight = FontWeight.Bold,
                            color = pulseAccent,
                            modifier = Modifier
                                .background(pulseAccent.copy(alpha = 0.14f), CircleShape)
                                .padding(horizontal = 8.dp, vertical = 3.dp)
                                .testTag("stock_delta_badge_${product.sku}"),
                        )
                    }
                    Text(
                        number(animatedAvailable),
                        style = MaterialTheme.typography.headlineSmall,
                        color = animatedAvailColor,
                    )
                }
                Text(
                    "tersedia",
                    style = MaterialTheme.typography.labelSmall,
                    color = scheme.onSurfaceVariant,
                )
            }
        }

        val whPanelBg by animateColorAsState(
            targetValue = if (checked) scheme.surface.copy(alpha = 0.72f) else scheme.surfaceVariant,
            animationSpec = tween(durationMillis = 220),
            label = "wh_panel_bg_${product.sku}",
        )
        Column(
            Modifier
                .fillMaxWidth()
                .background(whPanelBg, RoundedCornerShape(14.dp))
                .padding(horizontal = 10.dp, vertical = 8.dp),
            verticalArrangement = Arrangement.spacedBy(4.dp),
        ) {
            warehouses.forEach { w ->
                val row = stockByWarehouse[w.id]
                val isDefault = w.id == product.defaultWarehouseId
                val isWarehouseUpdated = w.id in changedWarehouseIds && highlightProgress.value > 0.02f

                val animOnHand by animateIntAsState(
                    targetValue = row?.onHand ?: 0,
                    animationSpec = tween(durationMillis = 340, easing = FastOutSlowInEasing),
                    label = "wh_onhand_${product.sku}_${w.id}",
                )
                val animReserved by animateIntAsState(
                    targetValue = row?.reserved ?: 0,
                    animationSpec = tween(durationMillis = 340, easing = FastOutSlowInEasing),
                    label = "wh_reserved_${product.sku}_${w.id}",
                )
                val rowHighlightBg by animateColorAsState(
                    targetValue = if (isWarehouseUpdated) pulseAccent.copy(alpha = 0.14f) else Color.Transparent,
                    animationSpec = tween(durationMillis = 260),
                    label = "wh_row_bg_${product.sku}_${w.id}",
                )
                val labelColor by animateColorAsState(
                    targetValue = if (isDefault) scheme.primary else scheme.onSurface,
                    animationSpec = tween(durationMillis = 240),
                    label = "wh_label_color_${product.sku}_${w.id}",
                )

                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    modifier = Modifier
                        .fillMaxWidth()
                        .clip(RoundedCornerShape(8.dp))
                        .background(rowHighlightBg)
                        .padding(horizontal = 4.dp, vertical = 2.dp),
                ) {
                    Text(
                        if (isDefault) "${w.name} (Default)" else w.name,
                        style = MaterialTheme.typography.labelMedium,
                        fontWeight = if (isDefault) FontWeight.Bold else FontWeight.Medium,
                        color = labelColor,
                        modifier = Modifier.weight(1f),
                    )
                    Text(
                        "fisik ${number(animOnHand)} · dipesan ${number(animReserved)}",
                        style = MaterialTheme.typography.labelMedium,
                        color = if (isWarehouseUpdated) pulseAccent else scheme.onSurfaceVariant,
                        fontWeight = if (isWarehouseUpdated) FontWeight.SemiBold else FontWeight.Normal,
                    )
                }
            }
        }

        Row(
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(8.dp),
        ) {
            Column(Modifier.weight(1f)) {
                Text(
                    "Ke toko: ${number(animatedPushQty)}",
                    style = MaterialTheme.typography.labelLarge,
                    color = scheme.onSurfaceVariant,
                )
                Text(
                    "Nilai: ${rupiah(animatedInventoryValue)}",
                    style = MaterialTheme.typography.labelSmall,
                    color = scheme.onSurfaceVariant,
                )
            }
            OutlinedButton(
                shape = ControlShape,
                onClick = onAlertClick,
                contentPadding = PaddingValues(horizontal = 12.dp),
                colors = ButtonDefaults.outlinedButtonColors(
                    containerColor = if (subscription != null && subscription.enabled) {
                        scheme.primaryContainer
                    } else {
                        scheme.surface
                    }
                ),
                modifier = Modifier
                    .heightIn(min = 48.dp)
                    .testTag("sku_alert_button_${product.sku}"),
            ) {
                Icon(
                    if (subscription != null && subscription.enabled) {
                        Icons.Rounded.NotificationsActive
                    } else {
                        Icons.Rounded.NotificationAdd
                    },
                    contentDescription = "Langganan alert ${product.name}",
                    modifier = Modifier.size(18.dp),
                )
                Spacer(Modifier.width(4.dp))
                Text(
                    if (subscription != null && subscription.enabled) subscription.channel.label else "Alert"
                )
            }
            SoftButton(onClick = onAdjustClick) {
                Icon(Icons.Rounded.Tune, contentDescription = null, modifier = Modifier.size(18.dp))
                Spacer(Modifier.width(6.dp))
                Text("Sesuaikan")
            }
        }
    }
}
