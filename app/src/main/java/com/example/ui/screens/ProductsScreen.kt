package com.example.ui.screens

import android.net.Uri
import androidx.activity.compose.BackHandler
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.core.Spring
import androidx.compose.animation.core.spring
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.slideInVertically
import androidx.compose.animation.slideOutVertically
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.selection.toggleable
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.rounded.KeyboardArrowRight
import androidx.compose.material.icons.rounded.AutoAwesome
import androidx.compose.material.icons.rounded.Checklist
import androidx.compose.material.icons.rounded.Close
import androidx.compose.material.icons.rounded.DoneAll
import androidx.compose.material.icons.rounded.Download
import androidx.compose.material.icons.rounded.EditNote
import androidx.compose.material.icons.rounded.Link
import androidx.compose.material.icons.rounded.LinkOff
import androidx.compose.material.icons.rounded.Search
import androidx.compose.material.icons.rounded.Sell
import androidx.compose.material.icons.rounded.Storefront
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Checkbox
import androidx.compose.material3.FilledTonalButton
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import com.example.ai.BatchMappingProgress
import com.example.ai.SkuMappingSuggestion
import com.example.data.ErpStore
import com.example.data.Listing
import com.example.data.Product
import com.example.ui.components.AppCard
import com.example.ui.components.BulkProductEditorDialog
import com.example.ui.components.CardShape
import com.example.ui.components.ChannelBadge
import com.example.ui.components.CodeText
import com.example.ui.components.HeaderIconButton
import com.example.ui.components.LocalBottomBarInset
import com.example.ui.components.ScreenHeader
import com.example.ui.components.SearchField
import com.example.ui.components.isDarkTheme
import com.example.ui.components.rupiah
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext

@Composable
fun ProductsScreen(
    store: ErpStore,
    onSelectProduct: (String) -> Unit,
    onOpenSkuMappingAgent: () -> Unit = {},
    autoApplyHighConfidence: Boolean = true,
    onToggleAutoApply: (Boolean) -> Unit = {},
    batchProgress: BatchMappingProgress? = null,
    singleLoadingIds: Set<String> = emptySet(),
    suggestionsByListingId: Map<String, SkuMappingSuggestion> = emptyMap(),
    singleErrorsByListingId: Map<String, String> = emptyMap(),
    onSuggestSingleMapping: (Listing) -> Unit = {},
    onRunBatchMapping: () -> Unit = {},
    onApplyListingMapping: (listingId: String, sku: String) -> Unit = { _, _ -> },
    onApplyBulkSingleSkuMapping: (listingIds: Set<String>, sku: String) -> Unit = { _, _ -> },
    onMessage: (String) -> Unit = {},
) {
    val s = store.state
    val unmapped = s.listings.filter { it.sku == null }
    var activeSubTab by rememberSaveable { mutableIntStateOf(0) }
    var listingFilter by rememberSaveable { mutableStateOf(ListingFilterTab.ALL) }
    var searching by rememberSaveable { mutableStateOf(false) }
    var query by rememberSaveable { mutableStateOf("") }
    var selectionMode by rememberSaveable { mutableStateOf(false) }
    var selectedSkus by rememberSaveable { mutableStateOf(emptyList<String>()) }
    var showBulkEditor by rememberSaveable { mutableStateOf(false) }
    var listingSelectionMode by rememberSaveable { mutableStateOf(false) }
    var selectedUnmappedListingIds by rememberSaveable { mutableStateOf(emptyList<String>()) }
    var showBulkSingleSkuDialog by rememberSaveable { mutableStateOf(false) }
    var manualPickerListing by remember { mutableStateOf<Listing?>(null) }

    val q = query.trim()
    val products = if (q.isEmpty()) s.products else s.products.filter {
        it.name.contains(q, true) || it.sku.contains(q, true) || it.category.contains(q, true)
    }
    val filteredListings = remember(s.listings, s.stores, q, listingFilter) {
        s.listings
            .filter { l ->
                when (listingFilter) {
                    ListingFilterTab.ALL -> true
                    ListingFilterTab.UNMAPPED -> l.sku == null
                    ListingFilterTab.MAPPED -> l.sku != null
                }
            }
            .filter { l ->
                if (q.isEmpty()) true else {
                    val shopName = s.stores.firstOrNull { it.id == l.storeId }?.name.orEmpty()
                    l.title.contains(q, true) ||
                        (l.sku?.contains(q, true) == true) ||
                        shopName.contains(q, true)
                }
            }
            .sortedBy { if (it.sku == null) 0 else 1 }
    }

    val selectedSet = selectedSkus.toSet()
    val allShownSelected = products.isNotEmpty() && products.all { it.sku in selectedSet }
    val selectedProducts = s.products.filter { it.sku in selectedSet }
    val inSelectMode = activeSubTab == 0 && (selectionMode || selectedSkus.isNotEmpty())

    val unmappedIdsSet = unmapped.map { it.id }.toSet()
    val activeSelectedListingIds = selectedUnmappedListingIds.filter { it in unmappedIdsSet }.toSet()
    val selectedUnmappedListings = unmapped.filter { it.id in activeSelectedListingIds }
    val inListingSelectMode = activeSubTab == 1 && (listingSelectionMode || activeSelectedListingIds.isNotEmpty())
    val visibleUnmappedIds = filteredListings.filter { it.sku == null }.map { it.id }
    val allVisibleUnmappedSelected = visibleUnmappedIds.isNotEmpty() && visibleUnmappedIds.all { it in activeSelectedListingIds }

    BackHandler(enabled = inSelectMode || inListingSelectMode) {
        if (inSelectMode) {
            selectionMode = false
            selectedSkus = emptyList()
        }
        if (inListingSelectMode) {
            listingSelectionMode = false
            selectedUnmappedListingIds = emptyList()
        }
    }

    val bottomClearance = if ((activeSubTab == 0 && selectedProducts.isNotEmpty()) || (activeSubTab == 1 && selectedUnmappedListings.isNotEmpty())) 104.dp else 24.dp
    val storeById = remember(s.stores) { s.stores.associateBy { it.id } }
    val productBySku = remember(s.products) { s.products.associateBy { it.sku } }

    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    var pendingExportSkus by rememberSaveable { mutableStateOf<List<String>?>(null) }
    val createProductCsvLauncher = rememberLauncherForActivityResult(
        contract = ActivityResultContracts.CreateDocument("text/csv")
    ) { uri: Uri? ->
        val skus = pendingExportSkus
        pendingExportSkus = null
        if (uri == null || skus == null) return@rememberLauncherForActivityResult
        val exportProducts = s.products.filter { it.sku in skus }
        val csv = store.exportProductCatalogCsv(exportProducts)
        scope.launch {
            val result = withContext(Dispatchers.IO) {
                runCatching {
                    context.contentResolver.openOutputStream(uri)?.use { out ->
                        out.write(csv.toByteArray(Charsets.UTF_8))
                        out.flush()
                    } ?: error("Tidak dapat membuka file tujuan")
                }
            }
            if (result.isSuccess) {
                onMessage("Katalog ${exportProducts.size} produk (stok & margin) berhasil diekspor ke CSV")
            } else {
                onMessage("Gagal mengekspor CSV produk: ${result.exceptionOrNull()?.localizedMessage ?: "Kesalahan tidak diketahui"}")
            }
        }
    }

    Box(Modifier.fillMaxSize()) {
        LazyColumn(
            contentPadding = PaddingValues(
                start = 16.dp,
                end = 16.dp,
                top = 8.dp,
                bottom = bottomClearance + LocalBottomBarInset.current
            ),
            verticalArrangement = Arrangement.spacedBy(12.dp),
            modifier = Modifier.fillMaxSize(),
        ) {
            item {
                ScreenHeader(
                    title = if (activeSubTab == 1) "Listing Marketplace" else "Produk & Listing",
                    subtitle = if (activeSubTab == 1) {
                        "Cocokkan listing marketplace yang belum ter-mapping ke SKU master secara satuan atau massal."
                    } else {
                        "Satu SKU induk → banyak listing di banyak toko. Ketuk produk untuk lihat insights atau pilih banyak untuk edit massal."
                    },
                    actions = {
                        Box(Modifier.testTag("products_sku_agent_icon_button")) {
                            HeaderIconButton(
                                Icons.Rounded.Link,
                                contentDescription = "AI Agent Mapping SKU",
                                onClick = onOpenSkuMappingAgent,
                                active = unmapped.isNotEmpty(),
                                badge = unmapped.size,
                            )
                        }
                        if (activeSubTab == 0 || unmapped.isNotEmpty()) {
                            Box(Modifier.testTag("products_toggle_select_mode_button")) {
                                HeaderIconButton(
                                    Icons.Rounded.Checklist,
                                    contentDescription = if (inSelectMode || inListingSelectMode) "Keluar mode pilih massal" else "Pilih beberapa item",
                                    onClick = {
                                        if (activeSubTab == 0) {
                                            if (inSelectMode) {
                                                selectionMode = false
                                                selectedSkus = emptyList()
                                            } else {
                                                selectionMode = true
                                            }
                                        } else {
                                            if (inListingSelectMode) {
                                                listingSelectionMode = false
                                                selectedUnmappedListingIds = emptyList()
                                            } else {
                                                listingSelectionMode = true
                                            }
                                        }
                                    },
                                    active = inSelectMode || inListingSelectMode,
                                )
                            }
                        }
                        HeaderIconButton(
                            Icons.Rounded.Search,
                            contentDescription = if (searching) "Tutup pencarian" else "Cari produk atau listing",
                            onClick = { searching = !searching; if (!searching) query = "" },
                            active = searching
                        )
                    }
                )
            }

            item {
                ProductsSectionTabs(
                    activeTab = activeSubTab,
                    productCount = s.products.size,
                    listingCount = s.listings.size,
                    unmappedCount = unmapped.size,
                    onSelectTab = {
                        activeSubTab = it
                        if (it == 1) {
                            selectionMode = false
                            selectedSkus = emptyList()
                        } else {
                            listingSelectionMode = false
                            selectedUnmappedListingIds = emptyList()
                        }
                    },
                )
            }

            if (searching) {
                item {
                    SearchField(
                        query,
                        { query = it },
                        if (activeSubTab == 1) "Judul listing, toko, atau SKU" else "Nama produk, kategori, atau SKU"
                    )
                }
            }

            if (activeSubTab == 1) {
                item {
                    ListingMarketplaceBulkHeader(
                        totalCount = s.listings.size,
                        unmappedCount = unmapped.size,
                        mappedCount = s.listings.size - unmapped.size,
                        activeFilter = listingFilter,
                        autoApplyHighConfidence = autoApplyHighConfidence,
                        batchProgress = batchProgress,
                        selectionMode = inListingSelectMode,
                        selectedCount = activeSelectedListingIds.size,
                        allUnmappedSelected = allVisibleUnmappedSelected,
                        onSelectFilter = { listingFilter = it },
                        onToggleAutoApply = onToggleAutoApply,
                        onToggleSelectionMode = {
                            if (inListingSelectMode) {
                                listingSelectionMode = false
                                selectedUnmappedListingIds = emptyList()
                            } else {
                                listingSelectionMode = true
                            }
                        },
                        onSelectAllUnmappedToggle = {
                            if (allVisibleUnmappedSelected) {
                                selectedUnmappedListingIds = selectedUnmappedListingIds.filterNot { it in visibleUnmappedIds }
                                if (selectedUnmappedListingIds.isEmpty()) listingSelectionMode = false
                            } else {
                                listingSelectionMode = true
                                selectedUnmappedListingIds = (selectedUnmappedListingIds + visibleUnmappedIds).distinct()
                            }
                        },
                        onRunBatchMapping = onRunBatchMapping,
                        onOpenAgentHistory = onOpenSkuMappingAgent,
                    )
                }

                if (filteredListings.isEmpty()) {
                    item {
                        AppCard(Modifier.fillMaxWidth()) {
                            Text(
                                if (q.isNotBlank()) "Tidak ada listing marketplace yang cocok dengan \"$q\"."
                                else "Tidak ada listing pada filter ini.",
                                color = MaterialTheme.colorScheme.onSurfaceVariant,
                            )
                        }
                    }
                } else {
                    items(filteredListings, key = { it.id }) { listing ->
                        val shop = storeById[listing.storeId]
                        val linked = listing.sku?.let { productBySku[it] }
                        ListingMarketplaceCard(
                            listing = listing,
                            shop = shop,
                            linkedProduct = linked,
                            suggestion = suggestionsByListingId[listing.id],
                            isSingleLoading = listing.id in singleLoadingIds,
                            batchStatus = batchProgress?.statusByListing?.get(listing.id),
                            singleError = singleErrorsByListingId[listing.id],
                            selectionMode = inListingSelectMode,
                            selected = listing.id in activeSelectedListingIds,
                            onToggleSelect = { on ->
                                selectedUnmappedListingIds = if (on) {
                                    (selectedUnmappedListingIds + listing.id).distinct()
                                } else {
                                    selectedUnmappedListingIds.filterNot { it == listing.id }
                                }
                            },
                            onSuggestMapping = { onSuggestSingleMapping(listing) },
                            onApplySuggestion = { sku -> onApplyListingMapping(listing.id, sku) },
                            onPickManualSku = { manualPickerListing = listing },
                        )
                    }
                }
            } else {
                item {
                    Column(verticalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.fillMaxWidth()) {
                        Text(
                            "${products.size} produk ditampilkan · katalog, stok & margin",
                            style = MaterialTheme.typography.labelLarge,
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                        )
                        Row(
                            horizontalArrangement = Arrangement.spacedBy(8.dp),
                            modifier = Modifier.fillMaxWidth(),
                        ) {
                            OutlinedButton(
                                onClick = {
                                    val stamp = SimpleDateFormat("yyyyMMdd_HHmm", Locale.US).format(Date())
                                    pendingExportSkus = products.map { it.sku }
                                    createProductCsvLauncher.launch("drack_omni_produk_$stamp.csv")
                                },
                                enabled = products.isNotEmpty(),
                                colors = ButtonDefaults.outlinedButtonColors(containerColor = MaterialTheme.colorScheme.surface),
                                contentPadding = PaddingValues(horizontal = 14.dp),
                                modifier = Modifier
                                    .weight(1f)
                                    .heightIn(min = 48.dp)
                                    .testTag("export_products_csv_button"),
                            ) {
                                Icon(Icons.Rounded.Download, contentDescription = null, modifier = Modifier.size(18.dp))
                                Spacer(Modifier.width(6.dp))
                                Text("Export CSV")
                            }
                            if (products.isNotEmpty()) {
                                FilledTonalButton(
                                    onClick = {
                                        val shownSkus = products.map { it.sku }
                                        if (allShownSelected) {
                                            selectedSkus = selectedSkus.filterNot { it in shownSkus }
                                            if (selectedSkus.isEmpty()) selectionMode = false
                                        } else {
                                            selectionMode = true
                                            selectedSkus = (selectedSkus + shownSkus).distinct()
                                        }
                                    },
                                    contentPadding = PaddingValues(horizontal = 14.dp),
                                    modifier = Modifier
                                        .weight(1f)
                                        .heightIn(min = 48.dp)
                                        .testTag("products_select_all_button"),
                                ) {
                                    Icon(
                                        if (allShownSelected) Icons.Rounded.DoneAll else Icons.Rounded.Checklist,
                                        contentDescription = null,
                                        modifier = Modifier.size(18.dp),
                                    )
                                    Spacer(Modifier.width(6.dp))
                                    Text(if (allShownSelected) "Batal pilih" else "Pilih semua")
                                }
                            }
                        }
                    }
                }

                item {
                    val scheme = MaterialTheme.colorScheme
                    AppCard(
                        modifier = Modifier.fillMaxWidth(),
                        containerColor = scheme.primaryContainer.copy(alpha = 0.55f),
                        borderColor = scheme.primary.copy(alpha = 0.28f),
                        spacing = 10.dp,
                    ) {
                        Row(
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(10.dp),
                        ) {
                            Box(
                                Modifier
                                    .size(40.dp)
                                    .background(scheme.primary, RoundedCornerShape(12.dp)),
                                contentAlignment = Alignment.Center,
                            ) {
                                Icon(
                                    Icons.Rounded.AutoAwesome,
                                    contentDescription = null,
                                    tint = scheme.onPrimary,
                                    modifier = Modifier.size(20.dp),
                                )
                            }
                            Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(2.dp)) {
                                Text(
                                    "AI Agent Mapping SKU",
                                    style = MaterialTheme.typography.titleSmall,
                                    fontWeight = FontWeight.Bold,
                                )
                                Text(
                                    if (unmapped.isNotEmpty()) {
                                        "${unmapped.size} listing marketplace menunggu pencocokan ke SKU master"
                                    } else {
                                        "Semua ${s.listings.size} listing sudah terhubung & tersinkron ke SKU master"
                                    },
                                    style = MaterialTheme.typography.labelSmall,
                                    color = scheme.onSurfaceVariant,
                                )
                            }
                            Button(
                                onClick = { activeSubTab = 1 },
                                contentPadding = PaddingValues(horizontal = 14.dp),
                                modifier = Modifier
                                    .heightIn(min = 48.dp)
                                    .testTag("open_sku_mapping_agent_button"),
                            ) {
                                Text(if (unmapped.isNotEmpty()) "Listing (${unmapped.size})" else "Kelola")
                            }
                        }
                    }
                }

                if (unmapped.isNotEmpty()) {
                    item {
                        AppCard(
                            Modifier.fillMaxWidth(),
                            containerColor = MaterialTheme.colorScheme.errorContainer,
                            borderColor = MaterialTheme.colorScheme.error.copy(alpha = 0.3f),
                            spacing = 8.dp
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
                                Text(
                                    "• ${l.title} (${shop?.channel?.label ?: "-"})",
                                    style = MaterialTheme.typography.bodySmall,
                                    color = MaterialTheme.colorScheme.onErrorContainer
                                )
                            }
                            Text(
                                "Stok listing ini tidak ikut tersinkron sampai di-mapping.",
                                style = MaterialTheme.typography.labelSmall,
                                color = MaterialTheme.colorScheme.onErrorContainer
                            )
                            Button(
                                onClick = onOpenSkuMappingAgent,
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .heightIn(min = 48.dp)
                                    .testTag("error_card_sku_agent_button"),
                            ) {
                                Icon(Icons.Rounded.AutoAwesome, contentDescription = null, modifier = Modifier.size(18.dp))
                                Spacer(Modifier.width(8.dp))
                                Text("Jalankan AI Mapping SKU (${unmapped.size})")
                            }
                        }
                    }
                }

                if (products.isEmpty()) {
                    item {
                        AppCard(Modifier.fillMaxWidth()) {
                            Text(
                                "Tidak ada produk yang cocok dengan \"$q\".",
                                color = MaterialTheme.colorScheme.onSurfaceVariant
                            )
                        }
                    }
                }

                items(products, key = { it.sku }) { p ->
                    val listings = s.listings.filter { it.sku == p.sku }
                    val checked = p.sku in selectedSet
                    val scheme = MaterialTheme.colorScheme

                    val cardModifier = if (inSelectMode) {
                        Modifier
                            .fillMaxWidth()
                            .clip(CardShape)
                            .toggleable(
                                value = checked,
                                role = Role.Checkbox,
                                onValueChange = { on ->
                                    selectedSkus = if (on) (selectedSkus + p.sku).distinct() else selectedSkus.filterNot { it == p.sku }
                                }
                            )
                    } else {
                        Modifier
                            .fillMaxWidth()
                            .clip(CardShape)
                            .clickable(onClickLabel = "Lihat detail & insights ${p.name}") { onSelectProduct(p.sku) }
                    }

                    AppCard(
                        modifier = cardModifier.testTag("product_card_${p.sku}"),
                        containerColor = if (checked) scheme.primaryContainer else scheme.surface,
                        borderColor = if (checked) scheme.primary else scheme.outlineVariant,
                        spacing = 12.dp
                    ) {
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            if (inSelectMode) {
                                Checkbox(
                                    checked = checked,
                                    onCheckedChange = null,
                                    modifier = Modifier.size(48.dp)
                                )
                            } else {
                                Box(
                                    Modifier
                                        .size(48.dp)
                                        .background(scheme.primaryContainer, RoundedCornerShape(14.dp)),
                                    contentAlignment = Alignment.Center
                                ) {
                                    Text(
                                        p.name.split(" ").take(2).joinToString("") { it.take(1) }.uppercase(),
                                        color = scheme.onPrimaryContainer,
                                        style = MaterialTheme.typography.titleMedium
                                    )
                                }
                                Spacer(Modifier.width(12.dp))
                            }
                            Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(2.dp)) {
                                Text(p.name, style = MaterialTheme.typography.titleSmall)
                                Row(
                                    verticalAlignment = Alignment.CenterVertically,
                                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                                ) {
                                    CodeText(p.sku)
                                    Box(
                                        Modifier
                                            .background(scheme.primary.copy(alpha = 0.1f), CircleShape)
                                            .padding(horizontal = 8.dp, vertical = 2.dp)
                                    ) {
                                        Text(
                                            p.category,
                                            style = MaterialTheme.typography.labelSmall,
                                            color = scheme.primary,
                                            fontWeight = FontWeight.Medium,
                                        )
                                    }
                                }
                            }
                            if (!inSelectMode) {
                                Icon(
                                    Icons.AutoMirrored.Rounded.KeyboardArrowRight,
                                    contentDescription = null,
                                    tint = scheme.onSurfaceVariant
                                )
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

        AnimatedVisibility(
            visible = inSelectMode && selectedProducts.isNotEmpty(),
            enter = slideInVertically(
                animationSpec = spring(stiffness = Spring.StiffnessMediumLow),
                initialOffsetY = { it / 2 }
            ) + fadeIn(),
            exit = slideOutVertically(
                animationSpec = spring(stiffness = Spring.StiffnessMedium),
                targetOffsetY = { it / 2 }
            ) + fadeOut(),
            modifier = Modifier
                .align(Alignment.BottomCenter)
                .padding(start = 12.dp, end = 12.dp, bottom = LocalBottomBarInset.current + 8.dp)
        ) {
            BulkProductActionDock(
                selectedProducts = selectedProducts,
                allShownSelected = allShownSelected,
                onSelectAllToggle = {
                    val shownSkus = products.map { it.sku }
                    selectedSkus = if (allShownSelected) {
                        selectedSkus.filterNot { it in shownSkus }
                    } else {
                        (selectedSkus + shownSkus).distinct()
                    }
                },
                onOpenBulkEditor = { showBulkEditor = true },
                onClear = {
                    selectedSkus = emptyList()
                    selectionMode = false
                },
            )
        }
        AnimatedVisibility(
            visible = activeSubTab == 1 && selectedUnmappedListings.isNotEmpty(),
            enter = slideInVertically(
                animationSpec = spring(stiffness = Spring.StiffnessMediumLow),
                initialOffsetY = { it / 2 }
            ) + fadeIn(),
            exit = slideOutVertically(
                animationSpec = spring(stiffness = Spring.StiffnessMedium),
                targetOffsetY = { it / 2 }
            ) + fadeOut(),
            modifier = Modifier
                .align(Alignment.BottomCenter)
                .padding(start = 12.dp, end = 12.dp, bottom = LocalBottomBarInset.current + 8.dp)
        ) {
            BulkListingMappingDock(
                selectedListings = selectedUnmappedListings,
                allUnmappedSelected = allVisibleUnmappedSelected,
                onSelectAllToggle = {
                    selectedUnmappedListingIds = if (allVisibleUnmappedSelected) {
                        selectedUnmappedListingIds.filterNot { it in visibleUnmappedIds }
                    } else {
                        (selectedUnmappedListingIds + visibleUnmappedIds).distinct()
                    }
                },
                onOpenSkuPicker = { showBulkSingleSkuDialog = true },
                onClear = {
                    selectedUnmappedListingIds = emptyList()
                    listingSelectionMode = false
                },
            )
        }
    }

    if (showBulkSingleSkuDialog && selectedUnmappedListings.isNotEmpty()) {
        val availableBySku = s.products.associate { it.sku to store.stockOf(it.sku).available }
        BulkListingToSingleSkuDialog(
            products = s.products,
            selectedListings = selectedUnmappedListings,
            availableBySku = availableBySku,
            onDismiss = { showBulkSingleSkuDialog = false },
            onConfirmMap = { chosenSku ->
                onApplyBulkSingleSkuMapping(selectedUnmappedListings.map { it.id }.toSet(), chosenSku)
                showBulkSingleSkuDialog = false
                selectedUnmappedListingIds = emptyList()
                listingSelectionMode = false
            },
        )
    }

    val picking = manualPickerListing
    if (picking != null) {
        MasterListingSkuPickerDialog(
            products = s.products,
            listingTitle = picking.title,
            currentSuggestion = suggestionsByListingId[picking.id]?.suggestedSku,
            onDismiss = { manualPickerListing = null },
            onSelectSku = { chosenSku ->
                onApplyListingMapping(picking.id, chosenSku)
                manualPickerListing = null
            },
        )
    }

    if (showBulkEditor && selectedProducts.isNotEmpty()) {
        BulkProductEditorDialog(
            store = store,
            selectedProducts = selectedProducts,
            onDismiss = { showBulkEditor = false },
            onApplied = { count ->
                showBulkEditor = false
                selectedSkus = emptyList()
                selectionMode = false
                onMessage("$count produk berhasil diperbarui secara massal")
            },
        )
    }
}

@Composable
private fun ProductsSectionTabs(
    activeTab: Int,
    productCount: Int,
    listingCount: Int,
    unmappedCount: Int,
    onSelectTab: (Int) -> Unit,
) {
    val scheme = MaterialTheme.colorScheme
    val dark = isDarkTheme()
    val trackColor = if (dark) scheme.surfaceVariant else androidx.compose.ui.graphics.Color(0xFFE5E5EA)
    Surface(
        shape = RoundedCornerShape(14.dp),
        color = trackColor,
        border = BorderStroke(0.5.dp, scheme.outlineVariant.copy(alpha = 0.5f)),
        modifier = Modifier.fillMaxWidth(),
    ) {
        Row(
            Modifier
                .fillMaxWidth()
                .padding(3.dp),
            horizontalArrangement = Arrangement.spacedBy(3.dp),
        ) {
            ProductsSectionTabItem(
                label = "Produk SKU ($productCount)",
                icon = Icons.Rounded.Sell,
                selected = activeTab == 0,
                badge = 0,
                onClick = { onSelectTab(0) },
                modifier = Modifier
                    .weight(1f)
                    .testTag("products_tab_sku"),
            )
            ProductsSectionTabItem(
                label = "Listing ($listingCount)",
                icon = Icons.Rounded.Storefront,
                selected = activeTab == 1,
                badge = unmappedCount,
                onClick = { onSelectTab(1) },
                modifier = Modifier
                    .weight(1f)
                    .testTag("products_tab_listings"),
            )
        }
    }
}

@Composable
private fun ProductsSectionTabItem(
    label: String,
    icon: ImageVector,
    selected: Boolean,
    badge: Int,
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
) {
    val scheme = MaterialTheme.colorScheme
    val dark = isDarkTheme()
    val thumbColor = if (dark) androidx.compose.ui.graphics.Color(0xFF3A3A3C) else scheme.surface
    Surface(
        shape = RoundedCornerShape(11.dp),
        color = if (selected) thumbColor else scheme.surface.copy(alpha = 0f),
        shadowElevation = if (selected) 2.dp else 0.dp,
        modifier = modifier
            .heightIn(min = 48.dp)
            .clip(RoundedCornerShape(11.dp))
            .clickable(onClick = onClick),
    ) {
        Row(
            Modifier
                .fillMaxWidth()
                .padding(horizontal = 10.dp, vertical = 10.dp),
            horizontalArrangement = Arrangement.Center,
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Icon(
                icon,
                contentDescription = null,
                tint = if (selected) scheme.primary else scheme.onSurfaceVariant,
                modifier = Modifier.size(16.dp),
            )
            Spacer(Modifier.width(6.dp))
            Text(
                label,
                style = MaterialTheme.typography.labelLarge,
                fontWeight = if (selected) FontWeight.Bold else FontWeight.Medium,
                color = if (selected) scheme.primary else scheme.onSurfaceVariant,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis,
            )
            if (badge > 0) {
                Spacer(Modifier.width(6.dp))
                Box(
                    Modifier
                        .background(scheme.error, CircleShape)
                        .padding(horizontal = 6.dp, vertical = 1.dp)
                ) {
                    Text(
                        badge.toString(),
                        style = MaterialTheme.typography.labelSmall,
                        color = scheme.onError,
                        fontWeight = FontWeight.Bold,
                    )
                }
            }
        }
    }
}

@Composable
private fun BulkProductActionDock(
    selectedProducts: List<Product>,
    allShownSelected: Boolean,
    onSelectAllToggle: () -> Unit,
    onOpenBulkEditor: () -> Unit,
    onClear: () -> Unit,
) {
    val scheme = MaterialTheme.colorScheme
    Surface(
        shape = CardShape,
        color = scheme.primaryContainer,
        border = BorderStroke(1.dp, scheme.primary.copy(alpha = 0.28f)),
        shadowElevation = 10.dp,
        modifier = Modifier
            .fillMaxWidth()
            .testTag("bulk_product_action_bar"),
    ) {
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .padding(start = 14.dp, end = 8.dp, top = 10.dp, bottom = 10.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(6.dp),
        ) {
            Column(Modifier.weight(1f)) {
                Text(
                    "${selectedProducts.size} produk dipilih",
                    style = MaterialTheme.typography.titleSmall,
                    fontWeight = FontWeight.Bold,
                    color = scheme.onPrimaryContainer,
                )
                Text(
                    selectedProducts.take(2).joinToString(", ") { it.sku } +
                        if (selectedProducts.size > 2) " +${selectedProducts.size - 2} lainnya" else "",
                    style = MaterialTheme.typography.labelSmall,
                    color = scheme.onPrimaryContainer.copy(alpha = 0.8f),
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis,
                )
            }
            TextButton(
                onClick = onSelectAllToggle,
                modifier = Modifier.heightIn(min = 48.dp),
            ) {
                Text(if (allShownSelected) "Hapus" else "Semua")
            }
            Button(
                onClick = onOpenBulkEditor,
                contentPadding = PaddingValues(horizontal = 14.dp),
                modifier = Modifier
                    .heightIn(min = 48.dp)
                    .testTag("open_bulk_product_editor_button"),
            ) {
                Icon(Icons.Rounded.EditNote, contentDescription = null, modifier = Modifier.size(18.dp))
                Spacer(Modifier.width(6.dp))
                Text("Edit Massal")
            }
            IconButton(
                onClick = onClear,
                modifier = Modifier.size(48.dp),
            ) {
                Icon(Icons.Rounded.Close, contentDescription = "Batalkan pilihan", tint = scheme.onPrimaryContainer)
            }
        }
    }
}

@Composable
private fun BulkListingMappingDock(
    selectedListings: List<Listing>,
    allUnmappedSelected: Boolean,
    onSelectAllToggle: () -> Unit,
    onOpenSkuPicker: () -> Unit,
    onClear: () -> Unit,
) {
    val scheme = MaterialTheme.colorScheme
    Surface(
        shape = CardShape,
        color = scheme.primaryContainer,
        border = BorderStroke(1.dp, scheme.primary.copy(alpha = 0.28f)),
        shadowElevation = 10.dp,
        modifier = Modifier
            .fillMaxWidth()
            .testTag("bulk_listing_action_bar"),
    ) {
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .padding(start = 14.dp, end = 8.dp, top = 10.dp, bottom = 10.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(6.dp),
        ) {
            Column(Modifier.weight(1f)) {
                Text(
                    "${selectedListings.size} listing dipilih",
                    style = MaterialTheme.typography.titleSmall,
                    fontWeight = FontWeight.Bold,
                    color = scheme.onPrimaryContainer,
                )
                Text(
                    selectedListings.take(2).joinToString(", ") { it.title } +
                        if (selectedListings.size > 2) " +${selectedListings.size - 2} lainnya" else "",
                    style = MaterialTheme.typography.labelSmall,
                    color = scheme.onPrimaryContainer.copy(alpha = 0.8f),
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis,
                )
            }
            TextButton(
                onClick = onSelectAllToggle,
                modifier = Modifier.heightIn(min = 48.dp),
            ) {
                Text(if (allUnmappedSelected) "Hapus" else "Semua")
            }
            Button(
                onClick = onOpenSkuPicker,
                contentPadding = PaddingValues(horizontal = 14.dp),
                modifier = Modifier
                    .heightIn(min = 48.dp)
                    .testTag("open_bulk_sku_mapping_picker_button"),
            ) {
                Icon(Icons.Rounded.Link, contentDescription = null, modifier = Modifier.size(18.dp))
                Spacer(Modifier.width(6.dp))
                Text("Map ke SKU")
            }
            IconButton(
                onClick = onClear,
                modifier = Modifier.size(48.dp),
            ) {
                Icon(Icons.Rounded.Close, contentDescription = "Batalkan pilihan listing", tint = scheme.onPrimaryContainer)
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
