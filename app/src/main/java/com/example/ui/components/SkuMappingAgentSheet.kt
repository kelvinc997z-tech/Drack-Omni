package com.example.ui.components

import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.core.Spring
import androidx.compose.animation.core.spring
import androidx.compose.animation.expandVertically
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.shrinkVertically
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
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
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.AutoAwesome
import androidx.compose.material.icons.rounded.Bolt
import androidx.compose.material.icons.rounded.Check
import androidx.compose.material.icons.rounded.CheckCircle
import androidx.compose.material.icons.rounded.ErrorOutline
import androidx.compose.material.icons.rounded.Link
import androidx.compose.material.icons.rounded.PlayArrow
import androidx.compose.material.icons.rounded.SwapHoriz
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Surface
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.rememberModalBottomSheetState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import com.example.ai.BatchMappingProgress
import com.example.ai.SkuMappingAgentUiState
import com.example.ai.SkuMappingRunLog
import com.example.ai.SkuMappingSuggestion
import com.example.ai.SkuMatchType
import com.example.data.ErpStore
import com.example.data.Product

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun SkuMappingAgentSheet(
    store: ErpStore,
    agentState: SkuMappingAgentUiState,
    autoApplyHighConfidence: Boolean,
    logs: List<SkuMappingRunLog>,
    batchProgress: BatchMappingProgress? = null,
    onToggleAutoApply: (Boolean) -> Unit,
    onRunNow: () -> Unit,
    onApplySingle: (listingId: String, sku: String) -> Unit,
    onApplyAllPending: (logId: String) -> Unit,
    onDismiss: () -> Unit,
) {
    val scheme = MaterialTheme.colorScheme
    val unmappedListings = store.state.listings.filter { it.sku == null }
    val totalListings = store.state.listings.size
    val mappedCount = totalListings - unmappedListings.size
    val latestLog = logs.firstOrNull()
    val running = agentState as? SkuMappingAgentUiState.Running

    var pickingForSuggestion by remember { mutableStateOf<SkuMappingSuggestion?>(null) }

    ModalBottomSheet(
        onDismissRequest = onDismiss,
        sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true),
        containerColor = scheme.background,
    ) {
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .navigationBarsPadding()
                .verticalScroll(rememberScrollState())
                .padding(start = 16.dp, end = 16.dp, bottom = 24.dp),
            verticalArrangement = Arrangement.spacedBy(14.dp),
        ) {
            // Hero Header Card
            val heroBrush = Brush.linearGradient(
                colors = listOf(scheme.primaryContainer, scheme.primaryContainer)
            )
            Surface(
                shape = RoundedCornerShape(18.dp),
                color = Color.Transparent,
                border = BorderStroke(1.dp, scheme.primary.copy(alpha = 0.3f)),
                modifier = Modifier.fillMaxWidth(),
            ) {
                Column(
                    modifier = Modifier
                        .background(heroBrush)
                        .padding(16.dp),
                    verticalArrangement = Arrangement.spacedBy(12.dp),
                ) {
                    Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                        Box(
                            Modifier
                                .size(46.dp)
                                .background(scheme.primary, RoundedCornerShape(14.dp)),
                            contentAlignment = Alignment.Center,
                        ) {
                            Icon(Icons.Rounded.Link, contentDescription = null, tint = scheme.onPrimary, modifier = Modifier.size(24.dp))
                        }
                        Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(2.dp)) {
                            Text(
                                "AI Agent Mapping SKU",
                                style = MaterialTheme.typography.titleMedium,
                                fontWeight = FontWeight.Bold,
                            )
                            Text(
                                "Cocokkan listing marketplace ke SKU master via Gemini AI",
                                style = MaterialTheme.typography.labelSmall,
                                color = scheme.onSurfaceVariant,
                            )
                        }
                    }

                    Row(
                        horizontalArrangement = Arrangement.spacedBy(8.dp),
                        modifier = Modifier.fillMaxWidth().height(IntrinsicSize.Min),
                    ) {
                        MappingStatChip(
                            label = "Belum Mapping",
                            value = "${unmappedListings.size} listing",
                            valueColor = if (unmappedListings.isNotEmpty()) scheme.error else successColor(),
                            modifier = Modifier.weight(1f).fillMaxHeight(),
                        )
                        MappingStatChip(
                            label = "Sudah Tersinkron",
                            value = "$mappedCount / $totalListings",
                            valueColor = successColor(),
                            modifier = Modifier.weight(1f).fillMaxHeight(),
                        )
                    }

                    // Auto-apply toggle row
                    Surface(
                        shape = RoundedCornerShape(14.dp),
                        color = scheme.surface.copy(alpha = 0.85f),
                        border = BorderStroke(1.dp, scheme.outlineVariant.copy(alpha = 0.7f)),
                        modifier = Modifier.fillMaxWidth(),
                    ) {
                        Row(
                            Modifier.padding(horizontal = 12.dp, vertical = 8.dp),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(10.dp),
                        ) {
                            Column(Modifier.weight(1f)) {
                                Text(
                                    "Auto-apply kecocokan tinggi (≥ 80%)",
                                    style = MaterialTheme.typography.labelLarge,
                                    fontWeight = FontWeight.SemiBold,
                                )
                                Text(
                                    "Langsung hubungkan & sinkronkan stok untuk kecocokan pasti.",
                                    style = MaterialTheme.typography.labelSmall,
                                    color = scheme.onSurfaceVariant,
                                )
                            }
                            Switch(
                                checked = autoApplyHighConfidence,
                                onCheckedChange = onToggleAutoApply,
                                modifier = Modifier.testTag("sku_agent_auto_apply_switch"),
                            )
                        }
                    }

                    Button(
                        onClick = onRunNow,
                        enabled = running == null,
                        contentPadding = PaddingValues(horizontal = 20.dp, vertical = 14.dp),
                        shape = RoundedCornerShape(16.dp),
                        modifier = Modifier
                            .fillMaxWidth()
                            .heightIn(min = 52.dp)
                            .testTag("run_sku_mapping_agent_button"),
                    ) {
                        if (running != null) {
                            CircularProgressIndicator(
                                modifier = Modifier.size(18.dp),
                                strokeWidth = 2.dp,
                                color = scheme.onPrimary,
                            )
                            Spacer(Modifier.width(10.dp))
                            Text(running.phaseLabel, maxLines = 1, overflow = TextOverflow.Ellipsis)
                        } else {
                            Icon(Icons.Rounded.PlayArrow, contentDescription = null, modifier = Modifier.size(20.dp))
                            Spacer(Modifier.width(8.dp))
                            Text(
                                if (unmappedListings.isEmpty()) "Verifikasi Ulang Semua Listing"
                                else "Jalankan AI Mapping (${unmappedListings.size} listing)",
                                fontWeight = FontWeight.SemiBold,
                            )
                        }
                    }
                }
            }

            AnimatedVisibility(
                visible = running != null || batchProgress != null,
                enter = expandVertically(spring(stiffness = Spring.StiffnessMediumLow)) + fadeIn(),
                exit = shrinkVertically(spring(stiffness = Spring.StiffnessMedium)) + fadeOut(),
            ) {
                MappingProgressStepper(
                    phaseLabel = running?.phaseLabel.orEmpty(),
                    batchProgress = batchProgress,
                )
            }

            if (agentState is SkuMappingAgentUiState.Error) {
                Surface(
                    shape = RoundedCornerShape(16.dp),
                    color = scheme.errorContainer,
                    border = BorderStroke(1.dp, scheme.error.copy(alpha = 0.4f)),
                    modifier = Modifier.fillMaxWidth(),
                ) {
                    Row(
                        Modifier.padding(14.dp),
                        horizontalArrangement = Arrangement.spacedBy(10.dp),
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        Icon(Icons.Rounded.ErrorOutline, contentDescription = null, tint = scheme.error)
                        Text(agentState.message, style = MaterialTheme.typography.bodySmall, color = scheme.onErrorContainer)
                    }
                }
            }

            // Show current unmapped queue if no run yet
            if (latestLog == null) {
                AppCard(Modifier.fillMaxWidth(), spacing = 10.dp) {
                    if (unmappedListings.isEmpty()) {
                        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                            Icon(Icons.Rounded.CheckCircle, contentDescription = null, tint = successColor())
                            Text(
                                "Semua listing marketplace sudah ter-mapping ke SKU master.",
                                style = MaterialTheme.typography.bodyMedium,
                                fontWeight = FontWeight.Medium,
                            )
                        }
                    } else {
                        Text(
                            "Antrean Belum Ter-mapping (${unmappedListings.size})",
                            style = MaterialTheme.typography.titleSmall,
                            fontWeight = FontWeight.SemiBold,
                        )
                        unmappedListings.forEach { l ->
                            val shop = store.state.stores.firstOrNull { it.id == l.storeId }
                            Surface(
                                shape = RoundedCornerShape(12.dp),
                                color = scheme.surfaceVariant.copy(alpha = 0.5f),
                                modifier = Modifier.fillMaxWidth(),
                            ) {
                                Row(
                                    Modifier.padding(horizontal = 12.dp, vertical = 10.dp),
                                    verticalAlignment = Alignment.CenterVertically,
                                ) {
                                    Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(3.dp)) {
                                        if (shop != null) ChannelBadge(shop.channel)
                                        Text(l.title, style = MaterialTheme.typography.bodySmall, fontWeight = FontWeight.Medium)
                                        Text("${rupiah(l.price)} · stok listing ${l.stock}", style = MaterialTheme.typography.labelSmall, color = scheme.onSurfaceVariant)
                                    }
                                }
                            }
                        }
                    }
                }
            } else {
                // Latest AI Agent Mapping Results
                val pendingApply = latestLog.suggestions.filter {
                    !it.applied && it.suggestedSku != null &&
                        store.state.listings.any { l -> l.id == it.listingId && l.sku == null }
                }

                AppCard(
                    modifier = Modifier.fillMaxWidth(),
                    borderColor = scheme.primary.copy(alpha = 0.35f),
                    spacing = 10.dp,
                ) {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Text(
                            "Hasil AI Agent Mapping",
                            style = MaterialTheme.typography.titleSmall,
                            fontWeight = FontWeight.Bold,
                            modifier = Modifier.weight(1f),
                        )
                        Text(dateTime(latestLog.runAt), style = MaterialTheme.typography.labelSmall, color = scheme.onSurfaceVariant)
                    }
                    Text(latestLog.summary, style = MaterialTheme.typography.bodySmall)
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        MappingBadgePill("${latestLog.autoMappedCount} auto-mapped", successColor())
                        if (pendingApply.isNotEmpty()) {
                            MappingBadgePill("${pendingApply.size} perlu tinjau", warningColor())
                        }
                    }

                    if (pendingApply.size > 1) {
                        SoftButton(
                            onClick = { onApplyAllPending(latestLog.id) },
                            modifier = Modifier
                                .fillMaxWidth()
                                .testTag("apply_all_sku_mappings_button"),
                        ) {
                            Icon(Icons.Rounded.Bolt, contentDescription = null, modifier = Modifier.size(18.dp))
                            Spacer(Modifier.width(8.dp))
                            Text("Terapkan Semua Saran (${pendingApply.size})")
                        }
                    }

                    latestLog.suggestions.forEach { sug ->
                        val currentlyMappedSku = store.state.listings.firstOrNull { it.id == sug.listingId }?.sku
                        val isApplied = sug.applied || currentlyMappedSku != null
                        val confColor = when {
                            sug.confidencePct >= 80 -> successColor()
                            sug.confidencePct >= 60 -> warningColor()
                            else -> scheme.error
                        }
                        Surface(
                            shape = RoundedCornerShape(14.dp),
                            color = scheme.surfaceVariant.copy(alpha = 0.45f),
                            border = BorderStroke(
                                1.dp,
                                if (isApplied) successColor().copy(alpha = 0.35f) else scheme.outlineVariant,
                            ),
                            modifier = Modifier
                                .fillMaxWidth()
                                .testTag("sku_mapping_suggestion_${sug.listingId}"),
                        ) {
                            Column(Modifier.padding(12.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                                Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                    sug.channel?.let { ChannelBadge(it) }
                                    Spacer(Modifier.weight(1f))
                                    MappingBadgePill("${sug.confidencePct}% · ${sug.matchType.label}", confColor)
                                }
                                Text(sug.listingTitle, style = MaterialTheme.typography.bodyMedium, fontWeight = FontWeight.SemiBold)
                                Text(
                                    "${sug.storeName} · ${rupiah(sug.listingPrice)}",
                                    style = MaterialTheme.typography.labelSmall,
                                    color = scheme.onSurfaceVariant,
                                )

                                Surface(
                                    shape = RoundedCornerShape(10.dp),
                                    color = scheme.surface,
                                    border = BorderStroke(1.dp, scheme.outlineVariant),
                                    modifier = Modifier.fillMaxWidth(),
                                ) {
                                    Row(
                                        Modifier.padding(horizontal = 10.dp, vertical = 8.dp),
                                        verticalAlignment = Alignment.CenterVertically,
                                        horizontalArrangement = Arrangement.spacedBy(8.dp),
                                    ) {
                                        Icon(Icons.Rounded.AutoAwesome, contentDescription = null, tint = scheme.primary, modifier = Modifier.size(16.dp))
                                        Column(Modifier.weight(1f)) {
                                            CodeText(currentlyMappedSku ?: sug.suggestedSku ?: "Belum cocok")
                                            Text(
                                                sug.suggestedProductName ?: "Pilih SKU manual dari katalog",
                                                style = MaterialTheme.typography.labelSmall,
                                                color = scheme.onSurfaceVariant,
                                            )
                                        }
                                        if (isApplied) {
                                            MappingBadgePill("Tersinkron", successColor())
                                        }
                                    }
                                }

                                Text(sug.reason, style = MaterialTheme.typography.labelSmall, color = scheme.onSurfaceVariant)

                                if (!isApplied) {
                                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.fillMaxWidth()) {
                                        OutlinedButton(
                                            shape = ControlShape,
                                            onClick = { pickingForSuggestion = sug },
                                            modifier = Modifier
                                                .weight(1f)
                                                .heightIn(min = 48.dp),
                                        ) {
                                            Icon(Icons.Rounded.SwapHoriz, contentDescription = null, modifier = Modifier.size(16.dp))
                                            Spacer(Modifier.width(6.dp))
                                            Text("Pilih SKU")
                                        }
                                        val targetSku = sug.suggestedSku
                                        if (targetSku != null) {
                                            Button(
                                                shape = ControlShape,
                                                onClick = { onApplySingle(sug.listingId, targetSku) },
                                                modifier = Modifier
                                                    .weight(1f)
                                                    .heightIn(min = 48.dp)
                                                    .testTag("apply_sku_mapping_${sug.listingId}"),
                                            ) {
                                                Icon(Icons.Rounded.Check, contentDescription = null, modifier = Modifier.size(16.dp))
                                                Spacer(Modifier.width(6.dp))
                                                Text("Terapkan")
                                            }
                                        }
                                    }
                                }
                            }
                        }
                    }
                }
            }
        }
    }

    val activePicker = pickingForSuggestion
    if (activePicker != null) {
        MasterSkuPickerDialog(
            products = store.state.products,
            listingTitle = activePicker.listingTitle,
            currentSuggestion = activePicker.suggestedSku,
            onDismiss = { pickingForSuggestion = null },
            onSelectSku = { chosenSku ->
                onApplySingle(activePicker.listingId, chosenSku)
                pickingForSuggestion = null
            },
        )
    }
}

@Composable
private fun MasterSkuPickerDialog(
    products: List<Product>,
    listingTitle: String,
    currentSuggestion: String?,
    onDismiss: () -> Unit,
    onSelectSku: (String) -> Unit,
) {
    val scheme = MaterialTheme.colorScheme
    AlertDialog(
        onDismissRequest = onDismiss,
        title = { Text("Pilih SKU Master") },
        text = {
            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .heightIn(max = 360.dp)
                    .verticalScroll(rememberScrollState()),
                verticalArrangement = Arrangement.spacedBy(6.dp),
            ) {
                Text(
                    "Listing: $listingTitle",
                    style = MaterialTheme.typography.labelMedium,
                    color = scheme.primary,
                )
                HorizontalDivider(Modifier.padding(vertical = 4.dp), color = scheme.outlineVariant)
                products.forEach { p ->
                    val isSuggested = p.sku == currentSuggestion
                    Row(
                        verticalAlignment = Alignment.CenterVertically,
                        modifier = Modifier
                            .fillMaxWidth()
                            .clip(RoundedCornerShape(10.dp))
                            .background(if (isSuggested) scheme.primaryContainer.copy(alpha = 0.55f) else scheme.surfaceVariant.copy(alpha = 0.4f))
                            .clickable { onSelectSku(p.sku) }
                            .padding(horizontal = 10.dp, vertical = 9.dp),
                    ) {
                        Column(Modifier.weight(1f)) {
                            Text(p.name, style = MaterialTheme.typography.bodySmall, fontWeight = FontWeight.SemiBold)
                            CodeText(p.sku)
                        }
                        if (isSuggested) {
                            MappingBadgePill("Saran AI", scheme.primary)
                        }
                    }
                }
            }
        },
        confirmButton = {
            TextButton(onClick = onDismiss) { Text("Tutup") }
        },
    )
}

@Composable
private fun MappingStatChip(
    label: String,
    value: String,
    valueColor: Color,
    modifier: Modifier = Modifier,
) {
    val scheme = MaterialTheme.colorScheme
    Column(
        modifier = modifier
            .background(scheme.surface.copy(alpha = 0.85f), RoundedCornerShape(14.dp))
            .border(1.dp, scheme.outlineVariant.copy(alpha = 0.65f), RoundedCornerShape(14.dp))
            .padding(horizontal = 10.dp, vertical = 8.dp),
        verticalArrangement = Arrangement.spacedBy(2.dp),
    ) {
        Text(label, style = MaterialTheme.typography.labelSmall, color = scheme.onSurfaceVariant)
        Text(value, style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.Bold, color = valueColor)
    }
}

@Composable
private fun MappingProgressStepper(
    phaseLabel: String,
    batchProgress: BatchMappingProgress? = null,
) {
    val scheme = MaterialTheme.colorScheme
    val stepIndex = when {
        phaseLabel.contains("Menerapkan", ignoreCase = true) ||
            (batchProgress != null && batchProgress.processedCount >= batchProgress.totalCount) -> 2
        phaseLabel.contains("Memproses", ignoreCase = true) || batchProgress != null -> 1
        else -> 0
    }
    val progressValue = if (batchProgress != null && batchProgress.totalCount > 0) {
        (batchProgress.processedCount.toFloat() / batchProgress.totalCount.toFloat()).coerceIn(0.08f, 1f)
    } else {
        (stepIndex + 1) / 3f
    }
    val steps = listOf("Pindai Listing", "Cocokkan SKU", "Sinkron Stok")
    Surface(
        shape = RoundedCornerShape(16.dp),
        color = scheme.surface,
        border = BorderStroke(1.dp, scheme.primary.copy(alpha = 0.3f)),
        modifier = Modifier.fillMaxWidth(),
    ) {
        Column(Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
            if (batchProgress != null) {
                Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
                    Text(
                        batchProgress.currentListingTitle ?: "Menyelesaikan...",
                        style = MaterialTheme.typography.labelSmall,
                        color = scheme.primary,
                        fontWeight = FontWeight.SemiBold,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis,
                        modifier = Modifier.weight(1f),
                    )
                    Spacer(Modifier.width(8.dp))
                    Text(
                        "${batchProgress.processedCount}/${batchProgress.totalCount}",
                        style = MaterialTheme.typography.labelSmall,
                        fontWeight = FontWeight.Bold,
                    )
                }
            }
            LinearProgressIndicator(
                progress = { progressValue },
                modifier = Modifier
                    .fillMaxWidth()
                    .height(5.dp)
                    .clip(CircleShape),
            )
            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                steps.forEachIndexed { idx, title ->
                    val done = idx < stepIndex
                    val active = idx == stepIndex
                    Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(4.dp)) {
                        Box(
                            Modifier
                                .size(18.dp)
                                .background(
                                    when {
                                        done -> successColor()
                                        active -> scheme.primary
                                        else -> scheme.surfaceVariant
                                    },
                                    CircleShape,
                                ),
                            contentAlignment = Alignment.Center,
                        ) {
                            if (done) {
                                Icon(Icons.Rounded.Check, contentDescription = null, tint = Color.White, modifier = Modifier.size(12.dp))
                            } else {
                                Text(
                                    "${idx + 1}",
                                    style = MaterialTheme.typography.labelSmall,
                                    color = if (active) scheme.onPrimary else scheme.onSurfaceVariant,
                                )
                            }
                        }
                        Text(
                            title,
                            style = MaterialTheme.typography.labelSmall,
                            fontWeight = if (active) FontWeight.Bold else FontWeight.Medium,
                            color = when {
                                done -> successColor()
                                active -> scheme.primary
                                else -> scheme.onSurfaceVariant
                            },
                        )
                    }
                }
            }
        }
    }
}

@Composable
private fun MappingBadgePill(label: String, color: Color) {
    Box(
        Modifier
            .background(color.copy(alpha = 0.14f), CircleShape)
            .padding(horizontal = 8.dp, vertical = 3.dp)
    ) {
        Text(label, style = MaterialTheme.typography.labelSmall, color = color, fontWeight = FontWeight.SemiBold)
    }
}
