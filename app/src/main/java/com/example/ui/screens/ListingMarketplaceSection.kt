package com.example.ui.screens

import androidx.compose.animation.AnimatedVisibility
import com.example.ui.components.ControlShape
import androidx.compose.animation.core.Spring
import androidx.compose.animation.core.spring
import androidx.compose.animation.expandVertically
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.shrinkVertically
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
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
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.foundation.selection.selectable
import androidx.compose.foundation.selection.selectableGroup
import androidx.compose.foundation.selection.toggleable
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.AutoAwesome
import androidx.compose.material.icons.rounded.Check
import androidx.compose.material.icons.rounded.CheckCircle
import androidx.compose.material.icons.rounded.Checklist
import androidx.compose.material.icons.rounded.DoneAll
import androidx.compose.material.icons.rounded.ErrorOutline
import androidx.compose.material.icons.rounded.History
import androidx.compose.material.icons.rounded.Link
import androidx.compose.material.icons.rounded.LinkOff
import androidx.compose.material.icons.rounded.PlayArrow
import androidx.compose.material.icons.rounded.SwapHoriz
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.Checkbox
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.FilterChip
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.RadioButton
import androidx.compose.material3.Surface
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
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
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import com.example.ai.BatchMappingProgress
import com.example.ai.ListingProcessingStatus
import com.example.ai.SkuMappingSuggestion
import com.example.data.Listing
import com.example.data.Product
import com.example.data.Store
import com.example.ui.components.AppCard
import com.example.ui.components.ChannelBadge
import com.example.ui.components.CodeText
import com.example.ui.components.rupiah
import com.example.ui.components.successColor
import com.example.ui.components.warningColor

enum class ListingFilterTab(val label: String) {
    ALL("Semua"),
    UNMAPPED("Belum Mapping"),
    MAPPED("Tersinkron"),
}

@Composable
fun ListingMarketplaceBulkHeader(
    totalCount: Int,
    unmappedCount: Int,
    mappedCount: Int,
    activeFilter: ListingFilterTab,
    autoApplyHighConfidence: Boolean,
    batchProgress: BatchMappingProgress?,
    selectionMode: Boolean,
    selectedCount: Int,
    allUnmappedSelected: Boolean,
    onSelectFilter: (ListingFilterTab) -> Unit,
    onToggleAutoApply: (Boolean) -> Unit,
    onToggleSelectionMode: () -> Unit,
    onSelectAllUnmappedToggle: () -> Unit,
    onRunBatchMapping: () -> Unit,
    onOpenAgentHistory: () -> Unit,
) {
    val scheme = MaterialTheme.colorScheme
    val isBatchRunning = batchProgress != null
    val heroBrush = Brush.linearGradient(
        colors = listOf(scheme.primaryContainer, scheme.primaryContainer)
    )

    Surface(
        shape = RoundedCornerShape(18.dp),
        color = Color.Transparent,
        border = BorderStroke(1.dp, scheme.primary.copy(alpha = 0.3f)),
        modifier = Modifier
            .fillMaxWidth()
            .testTag("listing_marketplace_bulk_header"),
    ) {
        Column(
            modifier = Modifier
                .background(heroBrush)
                .padding(16.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp),
        ) {
            Row(
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(10.dp),
            ) {
                Box(
                    Modifier
                        .size(42.dp)
                        .background(scheme.primary, RoundedCornerShape(13.dp)),
                    contentAlignment = Alignment.Center,
                ) {
                    Icon(
                        Icons.Rounded.AutoAwesome,
                        contentDescription = null,
                        tint = scheme.onPrimary,
                        modifier = Modifier.size(22.dp),
                    )
                }
                Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(2.dp)) {
                    Text(
                        "Listing Marketplace · Aksi Massal AI",
                        style = MaterialTheme.typography.titleSmall,
                        fontWeight = FontWeight.Bold,
                    )
                    Text(
                        "$unmappedCount belum mapping · $mappedCount/$totalCount tersinkron ke SKU",
                        style = MaterialTheme.typography.labelSmall,
                        color = scheme.onSurfaceVariant,
                    )
                }
                OutlinedButton(
                    shape = ControlShape,
                    onClick = onOpenAgentHistory,
                    contentPadding = PaddingValues(horizontal = 10.dp),
                    modifier = Modifier.heightIn(min = 48.dp),
                ) {
                    Icon(Icons.Rounded.History, contentDescription = null, modifier = Modifier.size(16.dp))
                    Spacer(Modifier.width(4.dp))
                    Text("Log")
                }
            }

            // Auto-apply switch
            Surface(
                shape = RoundedCornerShape(14.dp),
                color = scheme.surface.copy(alpha = 0.85f),
                border = BorderStroke(1.dp, scheme.outlineVariant.copy(alpha = 0.7f)),
                modifier = Modifier.fillMaxWidth(),
            ) {
                Row(
                    Modifier.padding(horizontal = 12.dp, vertical = 6.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(10.dp),
                ) {
                    Column(Modifier.weight(1f)) {
                        Text(
                            "Auto-apply kecocokan tinggi (≥ 80%)",
                            style = MaterialTheme.typography.labelMedium,
                            fontWeight = FontWeight.SemiBold,
                        )
                        Text(
                            "Otomatis hubungkan SKU jika AI yakin ≥ 80%.",
                            style = MaterialTheme.typography.labelSmall,
                            color = scheme.onSurfaceVariant,
                        )
                    }
                    Switch(
                        checked = autoApplyHighConfidence,
                        onCheckedChange = onToggleAutoApply,
                        enabled = !isBatchRunning,
                    )
                }
            }

            // Bulk actions: AI batch suggestion + Manual Multi-Select to Single SKU
            Column(verticalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.fillMaxWidth()) {
                Button(
                    onClick = onRunBatchMapping,
                    enabled = unmappedCount > 0 && !isBatchRunning,
                    contentPadding = PaddingValues(horizontal = 16.dp, vertical = 12.dp),
                    shape = RoundedCornerShape(14.dp),
                    modifier = Modifier
                        .fillMaxWidth()
                        .heightIn(min = 48.dp)
                        .testTag("bulk_suggest_mapping_button"),
                ) {
                    if (isBatchRunning && batchProgress != null) {
                        CircularProgressIndicator(
                            modifier = Modifier.size(18.dp),
                            strokeWidth = 2.dp,
                            color = scheme.onPrimary,
                        )
                        Spacer(Modifier.width(10.dp))
                        Text(
                            "Memproses ${batchProgress.processedCount}/${batchProgress.totalCount} listing...",
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis,
                        )
                    } else {
                        Icon(Icons.Rounded.PlayArrow, contentDescription = null, modifier = Modifier.size(20.dp))
                        Spacer(Modifier.width(8.dp))
                        Text(
                            if (unmappedCount > 0) "Suggest Mapping Semua ($unmappedCount listing)"
                            else "Semua Listing Sudah Ter-mapping",
                            fontWeight = FontWeight.SemiBold,
                        )
                    }
                }

                if (unmappedCount > 0) {
                    Row(
                        horizontalArrangement = Arrangement.spacedBy(8.dp),
                        modifier = Modifier.fillMaxWidth(),
                    ) {
                        OutlinedButton(
                            shape = ControlShape,
                            onClick = onToggleSelectionMode,
                            enabled = !isBatchRunning,
                            contentPadding = PaddingValues(horizontal = 12.dp),
                            modifier = Modifier
                                .weight(1f)
                                .heightIn(min = 48.dp)
                                .testTag("listing_toggle_select_mode_button"),
                        ) {
                            Icon(Icons.Rounded.Checklist, contentDescription = null, modifier = Modifier.size(18.dp))
                            Spacer(Modifier.width(6.dp))
                            Text(
                                if (selectionMode || selectedCount > 0) "Keluar Pilih ($selectedCount)"
                                else "Pilih & Map ke 1 SKU",
                                maxLines = 1,
                                overflow = TextOverflow.Ellipsis,
                            )
                        }
                        OutlinedButton(
                            shape = ControlShape,
                            onClick = onSelectAllUnmappedToggle,
                            enabled = !isBatchRunning,
                            contentPadding = PaddingValues(horizontal = 12.dp),
                            modifier = Modifier
                                .heightIn(min = 48.dp)
                                .testTag("listing_select_all_unmapped_button"),
                        ) {
                            Icon(Icons.Rounded.DoneAll, contentDescription = null, modifier = Modifier.size(18.dp))
                            Spacer(Modifier.width(6.dp))
                            Text(if (allUnmappedSelected) "Batal Semua" else "Pilih Semua")
                        }
                    }
                }
            }

            // Live progressive indicator as each unmapped listing is processed
            AnimatedVisibility(
                visible = batchProgress != null,
                enter = expandVertically(spring(stiffness = Spring.StiffnessMediumLow)) + fadeIn(),
                exit = shrinkVertically(spring(stiffness = Spring.StiffnessMedium)) + fadeOut(),
            ) {
                val prog = batchProgress ?: return@AnimatedVisibility
                val fraction = if (prog.totalCount > 0) {
                    prog.processedCount.toFloat() / prog.totalCount.toFloat()
                } else 0f
                val pct = (fraction * 100).toInt()
                val doneCount = prog.statusByListing.values.count { it == ListingProcessingStatus.DONE }
                val errCount = prog.statusByListing.values.count { it == ListingProcessingStatus.ERROR }

                Surface(
                    shape = RoundedCornerShape(14.dp),
                    color = scheme.surface,
                    border = BorderStroke(1.dp, scheme.primary.copy(alpha = 0.35f)),
                    modifier = Modifier
                        .fillMaxWidth()
                        .testTag("bulk_mapping_progress_panel"),
                ) {
                    Column(Modifier.padding(12.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            Text(
                                "Progres AI Mapping ($pct%)",
                                style = MaterialTheme.typography.labelLarge,
                                fontWeight = FontWeight.Bold,
                                color = scheme.primary,
                                modifier = Modifier.weight(1f),
                            )
                            Text(
                                "${prog.processedCount} / ${prog.totalCount} listing",
                                style = MaterialTheme.typography.labelMedium,
                                fontWeight = FontWeight.SemiBold,
                            )
                        }
                        LinearProgressIndicator(
                            progress = { fraction.coerceIn(0.06f, 1f) },
                            modifier = Modifier
                                .fillMaxWidth()
                                .height(6.dp)
                                .clip(CircleShape)
                                .testTag("bulk_mapping_progress_bar"),
                        )
                        prog.currentListingTitle?.let { activeTitle ->
                            Text(
                                "Sedang menganalisis: $activeTitle",
                                style = MaterialTheme.typography.labelSmall,
                                color = scheme.onSurfaceVariant,
                                maxLines = 1,
                                overflow = TextOverflow.Ellipsis,
                            )
                        }
                        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            ListingStatusPill("$doneCount selesai", successColor())
                            if (errCount > 0) {
                                ListingStatusPill("$errCount gagal", scheme.error)
                            }
                        }
                    }
                }
            }

            // Filter chips row
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .horizontalScroll(rememberScrollState()),
                horizontalArrangement = Arrangement.spacedBy(8.dp),
            ) {
                ListingFilterTab.entries.forEach { tab ->
                    val label = when (tab) {
                        ListingFilterTab.ALL -> "${tab.label} ($totalCount)"
                        ListingFilterTab.UNMAPPED -> "${tab.label} ($unmappedCount)"
                        ListingFilterTab.MAPPED -> "${tab.label} ($mappedCount)"
                    }
                    FilterChip(
                        selected = tab == activeFilter,
                        onClick = { onSelectFilter(tab) },
                        label = { Text(label) },
                        modifier = Modifier.testTag("listing_filter_chip_${tab.name}"),
                    )
                }
            }
        }
    }
}

@Composable
fun ListingMarketplaceCard(
    listing: Listing,
    shop: Store?,
    linkedProduct: Product?,
    suggestion: SkuMappingSuggestion?,
    isSingleLoading: Boolean,
    batchStatus: ListingProcessingStatus?,
    singleError: String?,
    selectionMode: Boolean = false,
    selected: Boolean = false,
    onToggleSelect: (Boolean) -> Unit = {},
    onSuggestMapping: () -> Unit,
    onApplySuggestion: (String) -> Unit,
    onPickManualSku: () -> Unit,
) {
    val scheme = MaterialTheme.colorScheme
    val isMapped = listing.sku != null
    val isProcessingNow = isSingleLoading || batchStatus == ListingProcessingStatus.PROCESSING
    val selectableCard = !isMapped && selectionMode

    val cardModifier = if (selectableCard) {
        Modifier
            .fillMaxWidth()
            .clip(RoundedCornerShape(20.dp))
            .toggleable(
                value = selected,
                role = Role.Checkbox,
                onValueChange = onToggleSelect,
            )
            .testTag("marketplace_listing_card_${listing.id}")
    } else {
        Modifier
            .fillMaxWidth()
            .testTag("marketplace_listing_card_${listing.id}")
    }

    AppCard(
        modifier = cardModifier,
        containerColor = if (selected && !isMapped) scheme.primaryContainer else scheme.surface,
        borderColor = when {
            selected && !isMapped -> scheme.primary
            isProcessingNow -> scheme.primary
            !isMapped -> scheme.error.copy(alpha = 0.35f)
            else -> scheme.outlineVariant
        },
        spacing = 10.dp,
    ) {
        Row(
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(8.dp),
        ) {
            if (!isMapped && selectionMode) {
                Checkbox(
                    checked = selected,
                    onCheckedChange = null,
                    modifier = Modifier
                        .size(48.dp)
                        .testTag("listing_checkbox_${listing.id}"),
                )
            }
            shop?.let { ChannelBadge(it.channel) }
            Text(
                shop?.name ?: listing.storeId,
                style = MaterialTheme.typography.labelSmall,
                color = scheme.onSurfaceVariant,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis,
                modifier = Modifier.weight(1f),
            )
            when {
                isProcessingNow -> ListingStatusPill("Menganalisis...", scheme.primary)
                batchStatus == ListingProcessingStatus.QUEUED -> ListingStatusPill("Antrean", warningColor())
                isMapped -> ListingStatusPill("Tersinkron", successColor())
                else -> ListingStatusPill("Belum Mapping", scheme.error)
            }
        }

        Text(
            listing.title,
            style = MaterialTheme.typography.titleSmall,
            fontWeight = FontWeight.SemiBold,
        )

        Row(
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(12.dp),
        ) {
            Text(
                "Harga: ${rupiah(listing.price)}",
                style = MaterialTheme.typography.labelMedium,
                color = scheme.onSurface,
            )
            Text(
                "Stok toko: ${listing.stock}",
                style = MaterialTheme.typography.labelMedium,
                color = scheme.onSurfaceVariant,
            )
        }

        if (isMapped && listing.sku != null) {
            Surface(
                shape = RoundedCornerShape(12.dp),
                color = successColor().copy(alpha = 0.08f),
                border = BorderStroke(1.dp, successColor().copy(alpha = 0.25f)),
                modifier = Modifier.fillMaxWidth(),
            ) {
                Row(
                    Modifier.padding(horizontal = 10.dp, vertical = 8.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                ) {
                    Icon(Icons.Rounded.Link, contentDescription = null, tint = successColor(), modifier = Modifier.size(16.dp))
                    Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(2.dp)) {
                        CodeText(listing.sku)
                        Text(
                            linkedProduct?.name ?: "SKU Master terhubung",
                            style = MaterialTheme.typography.labelSmall,
                            color = scheme.onSurfaceVariant,
                        )
                    }
                    Icon(Icons.Rounded.CheckCircle, contentDescription = null, tint = successColor(), modifier = Modifier.size(18.dp))
                }
            }
        } else {
            if (isProcessingNow) {
                LinearProgressIndicator(
                    modifier = Modifier
                        .fillMaxWidth()
                        .height(4.dp)
                        .clip(CircleShape)
                        .testTag("listing_progress_${listing.id}"),
                )
            }

            if (singleError != null) {
                Surface(
                    shape = RoundedCornerShape(12.dp),
                    color = scheme.errorContainer,
                    modifier = Modifier.fillMaxWidth(),
                ) {
                    Row(
                        Modifier.padding(10.dp),
                        horizontalArrangement = Arrangement.spacedBy(8.dp),
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        Icon(Icons.Rounded.ErrorOutline, contentDescription = null, tint = scheme.error, modifier = Modifier.size(16.dp))
                        Text(singleError, style = MaterialTheme.typography.labelSmall, color = scheme.onErrorContainer)
                    }
                }
            }

            if (suggestion != null) {
                val confColor = when {
                    suggestion.confidencePct >= 80 -> successColor()
                    suggestion.confidencePct >= 60 -> warningColor()
                    else -> scheme.error
                }
                Surface(
                    shape = RoundedCornerShape(14.dp),
                    color = scheme.primaryContainer.copy(alpha = 0.32f),
                    border = BorderStroke(1.dp, scheme.primary.copy(alpha = 0.35f)),
                    modifier = Modifier
                        .fillMaxWidth()
                        .testTag("inline_sku_suggestion_${listing.id}"),
                ) {
                    Column(Modifier.padding(12.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        Row(
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(8.dp),
                        ) {
                            Icon(Icons.Rounded.AutoAwesome, contentDescription = null, tint = scheme.primary, modifier = Modifier.size(16.dp))
                            Text(
                                "Saran Mapping Gemini",
                                style = MaterialTheme.typography.labelMedium,
                                fontWeight = FontWeight.Bold,
                                color = scheme.primary,
                                modifier = Modifier.weight(1f),
                            )
                            ListingStatusPill("${suggestion.confidencePct}% · ${suggestion.matchType.label}", confColor)
                        }
                        Column(verticalArrangement = Arrangement.spacedBy(2.dp)) {
                            CodeText(suggestion.suggestedSku ?: "Belum cocok")
                            Text(
                                suggestion.suggestedProductName ?: "Pilih SKU manual dari katalog",
                                style = MaterialTheme.typography.bodySmall,
                                fontWeight = FontWeight.SemiBold,
                            )
                        }
                        Text(
                            suggestion.reason,
                            style = MaterialTheme.typography.labelSmall,
                            color = scheme.onSurfaceVariant,
                        )
                        Row(
                            horizontalArrangement = Arrangement.spacedBy(8.dp),
                            modifier = Modifier.fillMaxWidth(),
                        ) {
                            OutlinedButton(
                                shape = ControlShape,
                                onClick = onPickManualSku,
                                modifier = Modifier
                                    .weight(1f)
                                    .heightIn(min = 48.dp),
                            ) {
                                Icon(Icons.Rounded.SwapHoriz, contentDescription = null, modifier = Modifier.size(16.dp))
                                Spacer(Modifier.width(6.dp))
                                Text("Pilih SKU")
                            }
                            val targetSku = suggestion.suggestedSku
                            if (targetSku != null) {
                                Button(
                                    shape = ControlShape,
                                    onClick = { onApplySuggestion(targetSku) },
                                    modifier = Modifier
                                        .weight(1f)
                                        .heightIn(min = 48.dp)
                                        .testTag("apply_inline_mapping_${listing.id}"),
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

            Row(
                horizontalArrangement = Arrangement.spacedBy(8.dp),
                modifier = Modifier.fillMaxWidth(),
            ) {
                Button(
                    shape = ControlShape,
                    onClick = onSuggestMapping,
                    enabled = !isProcessingNow && batchStatus != ListingProcessingStatus.QUEUED,
                    contentPadding = PaddingValues(horizontal = 12.dp),
                    modifier = Modifier
                        .weight(1f)
                        .heightIn(min = 48.dp)
                        .testTag("suggest_mapping_button_${listing.id}"),
                ) {
                    if (isProcessingNow) {
                        CircularProgressIndicator(
                            modifier = Modifier.size(16.dp),
                            strokeWidth = 2.dp,
                            color = scheme.onPrimary,
                        )
                        Spacer(Modifier.width(8.dp))
                        Text("Menganalisis...")
                    } else {
                        Icon(Icons.Rounded.AutoAwesome, contentDescription = null, modifier = Modifier.size(18.dp))
                        Spacer(Modifier.width(8.dp))
                        Text(if (suggestion == null) "Suggest Mapping" else "Analisis Ulang")
                    }
                }
                if (suggestion == null) {
                    OutlinedButton(
                        shape = ControlShape,
                        onClick = onPickManualSku,
                        enabled = !isProcessingNow,
                        contentPadding = PaddingValues(horizontal = 12.dp),
                        modifier = Modifier.heightIn(min = 48.dp),
                    ) {
                        Icon(Icons.Rounded.LinkOff, contentDescription = null, modifier = Modifier.size(16.dp))
                        Spacer(Modifier.width(6.dp))
                        Text("Manual")
                    }
                }
            }
        }
    }
}

@Composable
fun MasterListingSkuPickerDialog(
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
                            .background(
                                if (isSuggested) scheme.primaryContainer.copy(alpha = 0.55f)
                                else scheme.surfaceVariant.copy(alpha = 0.4f)
                            )
                            .clickable { onSelectSku(p.sku) }
                            .padding(horizontal = 10.dp, vertical = 9.dp),
                    ) {
                        Column(Modifier.weight(1f)) {
                            Text(p.name, style = MaterialTheme.typography.bodySmall, fontWeight = FontWeight.SemiBold)
                            CodeText(p.sku)
                        }
                        if (isSuggested) {
                            ListingStatusPill("Saran AI", scheme.primary)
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
fun BulkListingToSingleSkuDialog(
    products: List<Product>,
    selectedListings: List<Listing>,
    availableBySku: Map<String, Int>,
    onDismiss: () -> Unit,
    onConfirmMap: (targetSku: String) -> Unit,
) {
    val scheme = MaterialTheme.colorScheme
    var searchQuery by remember { mutableStateOf("") }
    var chosenSku by remember(products) { mutableStateOf(products.firstOrNull()?.sku.orEmpty()) }
    val filteredProducts = remember(products, searchQuery) {
        val q = searchQuery.trim()
        if (q.isEmpty()) products
        else products.filter {
            it.name.contains(q, true) || it.sku.contains(q, true) || it.category.contains(q, true)
        }
    }

    AlertDialog(
        onDismissRequest = onDismiss,
        shape = RoundedCornerShape(24.dp),
        containerColor = scheme.surface,
        title = {
            Column(verticalArrangement = Arrangement.spacedBy(2.dp)) {
                Text(
                    "Map Massal ke Satu SKU",
                    style = MaterialTheme.typography.titleMedium,
                    fontWeight = FontWeight.Bold,
                )
                Text(
                    "${selectedListings.size} listing belum mapping dipilih",
                    style = MaterialTheme.typography.labelSmall,
                    color = scheme.primary,
                )
            }
        },
        text = {
            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .heightIn(max = 420.dp),
                verticalArrangement = Arrangement.spacedBy(10.dp),
            ) {
                Surface(
                    shape = RoundedCornerShape(12.dp),
                    color = scheme.surfaceVariant.copy(alpha = 0.5f),
                    modifier = Modifier.fillMaxWidth(),
                ) {
                    Column(Modifier.padding(10.dp), verticalArrangement = Arrangement.spacedBy(2.dp)) {
                        Text(
                            selectedListings.take(2).joinToString(" • ") { it.title } +
                                if (selectedListings.size > 2) " (+${selectedListings.size - 2} lainnya)" else "",
                            style = MaterialTheme.typography.labelSmall,
                            fontWeight = FontWeight.Medium,
                            maxLines = 2,
                            overflow = TextOverflow.Ellipsis,
                        )
                    }
                }

                OutlinedTextField(
                    value = searchQuery,
                    onValueChange = { searchQuery = it },
                    label = { Text("Cari SKU atau nama produk") },
                    singleLine = true,
                    shape = RoundedCornerShape(12.dp),
                    modifier = Modifier.fillMaxWidth(),
                )

                Column(
                    modifier = Modifier
                        .fillMaxWidth()
                        .weight(1f, fill = false)
                        .heightIn(max = 260.dp)
                        .verticalScroll(rememberScrollState())
                        .selectableGroup(),
                    verticalArrangement = Arrangement.spacedBy(6.dp),
                ) {
                    if (filteredProducts.isEmpty()) {
                        Text(
                            "Tidak ada SKU master yang cocok.",
                            style = MaterialTheme.typography.bodySmall,
                            color = scheme.onSurfaceVariant,
                        )
                    } else {
                        filteredProducts.forEach { p ->
                            val isSelected = chosenSku == p.sku
                            val avail = availableBySku[p.sku] ?: 0
                            Surface(
                                shape = RoundedCornerShape(12.dp),
                                color = if (isSelected) scheme.primaryContainer else scheme.surfaceVariant.copy(alpha = 0.45f),
                                border = BorderStroke(
                                    1.dp,
                                    if (isSelected) scheme.primary else scheme.outlineVariant.copy(alpha = 0.6f),
                                ),
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .clip(RoundedCornerShape(12.dp))
                                    .selectable(selected = isSelected, role = Role.RadioButton) {
                                        chosenSku = p.sku
                                    }
                                    .testTag("bulk_target_sku_option_${p.sku}"),
                            ) {
                                Row(
                                    Modifier.padding(horizontal = 10.dp, vertical = 8.dp),
                                    verticalAlignment = Alignment.CenterVertically,
                                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                                ) {
                                    RadioButton(selected = isSelected, onClick = null)
                                    Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(2.dp)) {
                                        Text(p.name, style = MaterialTheme.typography.bodySmall, fontWeight = FontWeight.SemiBold)
                                        Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
                                            CodeText(p.sku)
                                            Text(
                                                "stok $avail · ${rupiah(p.price)}",
                                                style = MaterialTheme.typography.labelSmall,
                                                color = scheme.onSurfaceVariant,
                                            )
                                        }
                                    }
                                }
                            }
                        }
                    }
                }
            }
        },
        confirmButton = {
            Button(
                shape = ControlShape,
                onClick = { if (chosenSku.isNotBlank()) onConfirmMap(chosenSku) },
                enabled = chosenSku.isNotBlank(),
                modifier = Modifier
                    .heightIn(min = 48.dp)
                    .testTag("confirm_bulk_sku_mapping_button"),
            ) {
                Text("Map (${selectedListings.size} Listing)")
            }
        },
        dismissButton = {
            TextButton(
                onClick = onDismiss,
                modifier = Modifier.heightIn(min = 48.dp),
            ) { Text("Batal") }
        },
    )
}

@Composable
private fun ListingStatusPill(label: String, color: Color) {
    Box(
        Modifier
            .background(color.copy(alpha = 0.14f), CircleShape)
            .padding(horizontal = 8.dp, vertical = 3.dp)
    ) {
        Text(
            label,
            style = MaterialTheme.typography.labelSmall,
            color = color,
            fontWeight = FontWeight.SemiBold,
            maxLines = 1,
        )
    }
}
