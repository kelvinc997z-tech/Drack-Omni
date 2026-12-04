package com.example.ui.screens

import android.content.ClipData
import com.example.ui.components.ControlShape
import android.content.ClipboardManager
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.AddBusiness
import androidx.compose.material.icons.rounded.AutoAwesome
import androidx.compose.material.icons.rounded.Check
import androidx.compose.material.icons.rounded.ContentCopy
import androidx.compose.material.icons.rounded.ErrorOutline
import androidx.compose.material.icons.rounded.Refresh
import androidx.compose.material.icons.rounded.TipsAndUpdates
import androidx.compose.material3.Button
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.FilterChip
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import com.example.ai.ListingSeoResult
import com.example.ai.ListingSeoTarget
import com.example.ai.ListingSeoTone
import com.example.ai.ListingSeoUiState
import com.example.data.ErpStore
import com.example.data.Product
import com.example.ui.components.AppCard
import com.example.ui.components.IconBubble
import com.example.ui.components.SoftButton
import com.example.ui.components.channelColor
import com.example.ui.components.dateTime
import com.example.ui.components.successColor

@OptIn(ExperimentalLayoutApi::class)
@Composable
fun ListingSeoSection(
    store: ErpStore,
    product: Product,
    seoState: ListingSeoUiState,
    onGenerate: (ListingSeoTarget, ListingSeoTone, String) -> Unit,
    onMessage: (String) -> Unit,
) {
    val scheme = MaterialTheme.colorScheme
    val context = LocalContext.current

    var selectedTarget by rememberSaveable(product.sku) { mutableStateOf(ListingSeoTarget.SHOPEE) }
    var selectedTone by rememberSaveable(product.sku) { mutableStateOf(ListingSeoTone.CONVERSION) }
    var highlights by rememberSaveable(product.sku) { mutableStateOf("") }

    fun copyToClipboard(label: String, value: String) {
        val cm = context.getSystemService(ClipboardManager::class.java)
        cm?.setPrimaryClip(ClipData.newPlainText(label, value))
        onMessage("$label disalin ke clipboard")
    }

    AppCard(
        modifier = Modifier
            .fillMaxWidth()
            .testTag("product_seo_section"),
        containerColor = scheme.surface,
        borderColor = scheme.primary.copy(alpha = 0.22f),
        spacing = 12.dp,
    ) {
        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(10.dp)) {
            IconBubble(Icons.Rounded.AutoAwesome)
            Column(Modifier.weight(1f)) {
                Text(
                    "AI Listing SEO Studio",
                    style = MaterialTheme.typography.titleMedium,
                    fontWeight = FontWeight.SemiBold,
                    modifier = Modifier.semantics { heading() }
                )
                Text(
                    "Buat judul & deskripsi listing baru ramah SEO via Gemini",
                    style = MaterialTheme.typography.labelSmall,
                    color = scheme.onSurfaceVariant
                )
            }
        }

        Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
            Text("Target Marketplace", style = MaterialTheme.typography.labelMedium, color = scheme.onSurfaceVariant)
            FlowRow(
                horizontalArrangement = Arrangement.spacedBy(6.dp),
                verticalArrangement = Arrangement.spacedBy(4.dp)
            ) {
                ListingSeoTarget.entries.forEach { target ->
                    FilterChip(
                        selected = selectedTarget == target,
                        onClick = { selectedTarget = target },
                        label = { Text(target.label) },
                        modifier = Modifier.heightIn(min = 48.dp)
                    )
                }
            }
        }

        Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
            Text("Gaya Copywriting", style = MaterialTheme.typography.labelMedium, color = scheme.onSurfaceVariant)
            FlowRow(
                horizontalArrangement = Arrangement.spacedBy(6.dp),
                verticalArrangement = Arrangement.spacedBy(4.dp)
            ) {
                ListingSeoTone.entries.forEach { tone ->
                    FilterChip(
                        selected = selectedTone == tone,
                        onClick = { selectedTone = tone },
                        label = { Text(tone.label) },
                        modifier = Modifier.heightIn(min = 48.dp)
                    )
                }
            }
        }

        OutlinedTextField(
            value = highlights,
            onValueChange = { highlights = it },
            label = { Text("Keunggulan / kata kunci tambahan (opsional)") },
            placeholder = { Text("Misal: Bahan katun 24s, garansi tukar ukuran, kirim hari ini") },
            singleLine = false,
            maxLines = 3,
            shape = RoundedCornerShape(14.dp),
            modifier = Modifier
                .fillMaxWidth()
                .testTag("seo_highlights_input")
        )

        val isLoading = seoState is ListingSeoUiState.Loading
        Button(
            shape = ControlShape,
            onClick = { onGenerate(selectedTarget, selectedTone, highlights) },
            enabled = !isLoading,
            contentPadding = PaddingValues(horizontal = 18.dp, vertical = 12.dp),
            modifier = Modifier
                .fillMaxWidth()
                .heightIn(min = 48.dp)
                .testTag("generate_seo_listing_button")
        ) {
            if (isLoading) {
                CircularProgressIndicator(
                    modifier = Modifier.size(18.dp),
                    strokeWidth = 2.dp,
                    color = scheme.onPrimary
                )
                Spacer(Modifier.width(10.dp))
                Text("Gemini menyusun judul & deskripsi SEO...")
            } else {
                Icon(
                    if (seoState is ListingSeoUiState.Success) Icons.Rounded.Refresh else Icons.Rounded.AutoAwesome,
                    contentDescription = null,
                    modifier = Modifier.size(18.dp)
                )
                Spacer(Modifier.width(8.dp))
                Text(
                    if (seoState is ListingSeoUiState.Success) "Generate Ulang Copy SEO"
                    else "Generate Judul & Deskripsi SEO"
                )
            }
        }

        when (seoState) {
            ListingSeoUiState.Idle -> Unit
            ListingSeoUiState.Loading -> {
                Surface(
                    shape = RoundedCornerShape(14.dp),
                    color = scheme.primaryContainer.copy(alpha = 0.45f),
                    modifier = Modifier.fillMaxWidth()
                ) {
                    Text(
                        "Menganalisis kategori ${product.category}, katalog existing, dan kata kunci pencarian ${selectedTarget.label}...",
                        style = MaterialTheme.typography.bodySmall,
                        color = scheme.onPrimaryContainer,
                        modifier = Modifier.padding(12.dp)
                    )
                }
            }

            is ListingSeoUiState.Error -> {
                Surface(
                    shape = RoundedCornerShape(14.dp),
                    color = scheme.errorContainer,
                    border = BorderStroke(1.dp, scheme.error.copy(alpha = 0.4f)),
                    modifier = Modifier.fillMaxWidth()
                ) {
                    Row(Modifier.padding(12.dp), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        Icon(Icons.Rounded.ErrorOutline, contentDescription = null, tint = scheme.error)
                        Text(seoState.message, style = MaterialTheme.typography.bodySmall, color = scheme.onErrorContainer)
                    }
                }
            }

            is ListingSeoUiState.Success -> {
                SeoResultView(
                    store = store,
                    product = product,
                    result = seoState.data,
                    preferredChannel = selectedTarget.channel,
                    onCopy = ::copyToClipboard,
                    onMessage = onMessage,
                )
            }
        }
    }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun SeoResultView(
    store: ErpStore,
    product: Product,
    result: ListingSeoResult,
    preferredChannel: com.example.data.Channel?,
    onCopy: (String, String) -> Unit,
    onMessage: (String) -> Unit,
) {
    val scheme = MaterialTheme.colorScheme
    val titles = remember(result) { listOf(result.primaryTitle) + result.alternateTitles }
    var selectedTitleIndex by remember(result.generatedAt) { mutableIntStateOf(0) }
    val activeTitle = titles.getOrElse(selectedTitleIndex) { result.primaryTitle }

    val matchingStoreId = remember(store.state.stores, preferredChannel) {
        store.state.stores.firstOrNull { it.channel == preferredChannel }?.id
            ?: store.state.stores.firstOrNull()?.id
            ?: ""
    }
    var targetStoreId by remember(result.generatedAt, preferredChannel) { mutableStateOf(matchingStoreId) }

    HorizontalDivider(color = scheme.outlineVariant)

    Row(verticalAlignment = Alignment.CenterVertically) {
        Text(
            "Hasil Optimasi SEO · ${result.targetLabel}",
            style = MaterialTheme.typography.labelMedium,
            fontWeight = FontWeight.SemiBold,
            color = scheme.primary,
            modifier = Modifier.weight(1f)
        )
        Text(
            dateTime(result.generatedAt),
            style = MaterialTheme.typography.labelSmall,
            color = scheme.onSurfaceVariant
        )
    }

    // Active SEO Title Card
    Surface(
        shape = RoundedCornerShape(14.dp),
        color = scheme.primaryContainer.copy(alpha = 0.45f),
        border = BorderStroke(1.dp, scheme.primary.copy(alpha = 0.25f)),
        modifier = Modifier.fillMaxWidth()
    ) {
        Column(Modifier.padding(12.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Text(
                    "Judul Produk SEO",
                    style = MaterialTheme.typography.labelMedium,
                    fontWeight = FontWeight.SemiBold,
                    modifier = Modifier.weight(1f)
                )
                Box(
                    Modifier
                        .background(successColor().copy(alpha = 0.14f), CircleShape)
                        .padding(horizontal = 8.dp, vertical = 3.dp)
                ) {
                    Text(
                        "${activeTitle.length} karakter",
                        style = MaterialTheme.typography.labelSmall,
                        color = successColor(),
                        fontWeight = FontWeight.SemiBold
                    )
                }
            }
            Text(
                activeTitle,
                style = MaterialTheme.typography.titleSmall,
                fontWeight = FontWeight.SemiBold,
                modifier = Modifier.testTag("seo_generated_title_text")
            )
            if (titles.size > 1) {
                Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                    Text(
                        "Pilih variasi judul:",
                        style = MaterialTheme.typography.labelSmall,
                        color = scheme.onSurfaceVariant
                    )
                    titles.forEachIndexed { idx, candidate ->
                        val isChosen = idx == selectedTitleIndex
                        Row(
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(8.dp),
                            modifier = Modifier
                                .fillMaxWidth()
                                .clip(RoundedCornerShape(10.dp))
                                .background(if (isChosen) scheme.surface else scheme.surface.copy(alpha = 0.55f))
                                .border(
                                    1.dp,
                                    if (isChosen) scheme.primary else scheme.outlineVariant,
                                    RoundedCornerShape(10.dp)
                                )
                                .clickable { selectedTitleIndex = idx }
                                .padding(horizontal = 10.dp, vertical = 8.dp)
                        ) {
                            if (isChosen) {
                                Icon(Icons.Rounded.Check, contentDescription = null, tint = scheme.primary, modifier = Modifier.size(16.dp))
                            }
                            Text(
                                if (idx == 0) "Utama: $candidate" else "Alternatif ${idx}: $candidate",
                                style = MaterialTheme.typography.labelSmall,
                                color = if (isChosen) scheme.primary else scheme.onSurface,
                                fontWeight = if (isChosen) FontWeight.SemiBold else FontWeight.Normal
                            )
                        }
                    }
                }
            }
            OutlinedButton(
                shape = ControlShape,
                onClick = { onCopy("Judul SEO", activeTitle) },
                modifier = Modifier
                    .fillMaxWidth()
                    .heightIn(min = 48.dp)
                    .testTag("copy_seo_title_button")
            ) {
                Icon(Icons.Rounded.ContentCopy, contentDescription = null, modifier = Modifier.size(16.dp))
                Spacer(Modifier.width(8.dp))
                Text("Salin Judul")
            }
        }
    }

    // Search Keywords
    if (result.searchKeywords.isNotEmpty()) {
        Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
            Text("Kata Kunci Pencarian Tinggi", style = MaterialTheme.typography.labelMedium, color = scheme.onSurfaceVariant)
            FlowRow(
                horizontalArrangement = Arrangement.spacedBy(6.dp),
                verticalArrangement = Arrangement.spacedBy(6.dp)
            ) {
                result.searchKeywords.forEach { kw ->
                    Box(
                        Modifier
                            .background(scheme.surfaceVariant, CircleShape)
                            .padding(horizontal = 10.dp, vertical = 5.dp)
                    ) {
                        Text(kw, style = MaterialTheme.typography.labelSmall, fontWeight = FontWeight.Medium)
                    }
                }
            }
        }
    }

    // SEO Description Card
    Surface(
        shape = RoundedCornerShape(14.dp),
        color = scheme.surfaceVariant.copy(alpha = 0.5f),
        border = BorderStroke(1.dp, scheme.outlineVariant),
        modifier = Modifier.fillMaxWidth()
    ) {
        Column(Modifier.padding(12.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            Text("Deskripsi Listing SEO", style = MaterialTheme.typography.labelMedium, fontWeight = FontWeight.SemiBold)
            Text(
                result.seoDescription,
                style = MaterialTheme.typography.bodySmall,
                modifier = Modifier.testTag("seo_generated_description_text")
            )
            OutlinedButton(
                shape = ControlShape,
                onClick = { onCopy("Deskripsi SEO", result.seoDescription) },
                modifier = Modifier
                    .fillMaxWidth()
                    .heightIn(min = 48.dp)
                    .testTag("copy_seo_desc_button")
            ) {
                Icon(Icons.Rounded.ContentCopy, contentDescription = null, modifier = Modifier.size(16.dp))
                Spacer(Modifier.width(8.dp))
                Text("Salin Deskripsi")
            }
        }
    }

    if (result.seoRationale.isNotBlank()) {
        Row(
            Modifier
                .fillMaxWidth()
                .background(scheme.primaryContainer.copy(alpha = 0.35f), RoundedCornerShape(12.dp))
                .padding(10.dp),
            horizontalArrangement = Arrangement.spacedBy(8.dp),
            verticalAlignment = Alignment.Top
        ) {
            Icon(Icons.Rounded.TipsAndUpdates, contentDescription = null, tint = scheme.primary, modifier = Modifier.size(18.dp))
            Text(result.seoRationale, style = MaterialTheme.typography.labelSmall, color = scheme.onSurface)
        }
    }

    // Create New Listing directly using the generated SEO Title
    if (store.state.stores.isNotEmpty()) {
        Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
            Text(
                "Terbitkan ke Listing Baru",
                style = MaterialTheme.typography.labelMedium,
                fontWeight = FontWeight.SemiBold
            )
            FlowRow(
                horizontalArrangement = Arrangement.spacedBy(6.dp),
                verticalArrangement = Arrangement.spacedBy(4.dp)
            ) {
                store.state.stores.forEach { shop ->
                    val chosen = targetStoreId == shop.id
                    FilterChip(
                        selected = chosen,
                        onClick = { targetStoreId = shop.id },
                        leadingIcon = {
                            Box(
                                Modifier
                                    .size(8.dp)
                                    .background(channelColor(shop.channel), CircleShape)
                            )
                        },
                        label = { Text(shop.name) },
                        modifier = Modifier.heightIn(min = 48.dp)
                    )
                }
            }
            SoftButton(
                onClick = {
                    val shop = store.state.stores.firstOrNull { it.id == targetStoreId }
                    if (shop != null) {
                        store.createListing(
                            storeId = shop.id,
                            sku = product.sku,
                            title = activeTitle,
                            price = product.price,
                        )
                        onMessage("Listing SEO baru ditambahkan ke ${shop.name}")
                    }
                },
                modifier = Modifier
                    .fillMaxWidth()
                    .testTag("create_seo_listing_button")
            ) {
                Icon(Icons.Rounded.AddBusiness, contentDescription = null, modifier = Modifier.size(18.dp))
                Spacer(Modifier.width(8.dp))
                Text("Buat Listing Baru dengan Judul Ini")
            }
        }
    }
}
