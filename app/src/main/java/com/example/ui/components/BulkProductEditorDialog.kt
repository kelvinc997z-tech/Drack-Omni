package com.example.ui.components

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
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
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.Category
import androidx.compose.material.icons.rounded.Check
import androidx.compose.material.icons.rounded.EditNote
import androidx.compose.material.icons.rounded.Payments
import androidx.compose.material.icons.rounded.Sell
import androidx.compose.material3.Button
import androidx.compose.material3.Checkbox
import androidx.compose.material3.FilterChip
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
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
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.window.Dialog
import androidx.compose.ui.window.DialogProperties
import com.example.data.ErpStore
import com.example.data.Product

private enum class PriceEditMode(val label: String) {
    FIXED("Nominal (Rp)"),
    PERCENT("Persentase (+/- %)"),
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
fun BulkProductEditorDialog(
    store: ErpStore,
    selectedProducts: List<Product>,
    onDismiss: () -> Unit,
    onApplied: (Int) -> Unit,
) {
    val scheme = MaterialTheme.colorScheme
    val existingCategories = remember(store.state.products) {
        store.state.products.map { it.category }.filter { it.isNotBlank() }.distinct().sorted()
    }

    var editCategory by remember { mutableStateOf(false) }
    var categoryInput by remember { mutableStateOf(existingCategories.firstOrNull().orEmpty()) }

    var editCost by remember { mutableStateOf(false) }
    var costMode by remember { mutableStateOf(PriceEditMode.FIXED) }
    var costInput by remember { mutableStateOf("") }

    var editPrice by remember { mutableStateOf(false) }
    var priceMode by remember { mutableStateOf(PriceEditMode.FIXED) }
    var priceInput by remember { mutableStateOf("") }
    var syncListingPrices by remember { mutableStateOf(true) }

    var validationError by remember { mutableStateOf<String?>(null) }

    fun parseRule(enabled: Boolean, mode: PriceEditMode, raw: String): Pair<ErpStore.BulkPriceRule?, String?> {
        if (!enabled) return null to null
        val cleaned = raw.trim().replace(",", ".")
        if (cleaned.isEmpty()) return null to "Masukkan nilai atau nonaktifkan perubahan bidang tersebut."
        return when (mode) {
            PriceEditMode.FIXED -> {
                val value = cleaned.filter { it.isDigit() }.toLongOrNull()
                if (value == null || value < 0L) null to "Nominal harus berupa angka valid."
                else ErpStore.BulkPriceRule.SetFixed(value) to null
            }
            PriceEditMode.PERCENT -> {
                val pct = cleaned.toDoubleOrNull()
                if (pct == null || pct < -99.0 || pct > 500.0) {
                    null to "Persentase harus antara -99% hingga +500%."
                } else {
                    ErpStore.BulkPriceRule.AdjustPercent(pct) to null
                }
            }
        }
    }

    val (costRulePreview, costErrPreview) = parseRule(editCost, costMode, costInput)
    val (priceRulePreview, priceErrPreview) = parseRule(editPrice, priceMode, priceInput)

    Dialog(
        onDismissRequest = onDismiss,
        properties = DialogProperties(usePlatformDefaultWidth = false),
    ) {
        Surface(
            shape = RoundedCornerShape(24.dp),
            color = scheme.surface,
            tonalElevation = 6.dp,
            border = BorderStroke(1.dp, scheme.outlineVariant),
            modifier = Modifier
                .fillMaxWidth()
                .padding(horizontal = 16.dp, vertical = 24.dp)
                .widthIn(max = 560.dp)
                .testTag("bulk_product_editor_dialog"),
        ) {
            Column(modifier = Modifier.fillMaxWidth()) {
                // Header
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(start = 20.dp, end = 20.dp, top = 20.dp, bottom = 12.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(12.dp),
                ) {
                    IconBubble(Icons.Rounded.EditNote)
                    Column(Modifier.weight(1f)) {
                        Text(
                            "Edit Massal Produk",
                            style = MaterialTheme.typography.titleLarge,
                            fontWeight = FontWeight.SemiBold,
                        )
                        Text(
                            "${selectedProducts.size} produk dipilih",
                            style = MaterialTheme.typography.labelMedium,
                            color = scheme.primary,
                        )
                    }
                }

                // Selected SKUs strip
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .horizontalScroll(rememberScrollState())
                        .padding(horizontal = 20.dp),
                    horizontalArrangement = Arrangement.spacedBy(6.dp),
                ) {
                    selectedProducts.forEach { p ->
                        Box(
                            Modifier
                                .background(scheme.surfaceVariant, CircleShape)
                                .padding(horizontal = 10.dp, vertical = 4.dp)
                        ) {
                            Text(
                                "${p.sku} · ${p.name}",
                                style = MaterialTheme.typography.labelSmall,
                                maxLines = 1,
                                overflow = TextOverflow.Ellipsis,
                            )
                        }
                    }
                }

                HorizontalDivider(Modifier.padding(top = 12.dp), color = scheme.outlineVariant)

                // Scrollable Form Body
                Column(
                    modifier = Modifier
                        .weight(1f, fill = false)
                        .verticalScroll(rememberScrollState())
                        .padding(horizontal = 20.dp, vertical = 14.dp),
                    verticalArrangement = Arrangement.spacedBy(12.dp),
                ) {
                    // 1. Category Section
                    BulkFieldSectionCard(
                        icon = Icons.Rounded.Category,
                        title = "Kategori Produk",
                        subtitle = "Pindahkan semua produk terpilih ke satu kategori",
                        enabled = editCategory,
                        onToggle = {
                            editCategory = it
                            validationError = null
                        },
                        switchTag = "bulk_edit_category_switch",
                    ) {
                        if (existingCategories.isNotEmpty()) {
                            FlowRow(
                                horizontalArrangement = Arrangement.spacedBy(6.dp),
                                verticalArrangement = Arrangement.spacedBy(4.dp),
                            ) {
                                existingCategories.forEach { cat ->
                                    FilterChip(
                                        selected = categoryInput.equals(cat, ignoreCase = true),
                                        onClick = { categoryInput = cat; validationError = null },
                                        label = { Text(cat) },
                                        modifier = Modifier.heightIn(min = 48.dp),
                                    )
                                }
                            }
                        }
                        OutlinedTextField(
                            value = categoryInput,
                            onValueChange = { categoryInput = it; validationError = null },
                            label = { Text("Nama kategori") },
                            placeholder = { Text("Contoh: Apparel, Aksesoris, Elektronik") },
                            singleLine = true,
                            shape = RoundedCornerShape(14.dp),
                            modifier = Modifier
                                .fillMaxWidth()
                                .testTag("bulk_category_input"),
                        )
                    }

                    // 2. Cost (HPP) Section
                    BulkFieldSectionCard(
                        icon = Icons.Rounded.Payments,
                        title = "HPP / Harga Modal (Cost)",
                        subtitle = "Tetapkan nominal baru atau sesuaikan berdasarkan %",
                        enabled = editCost,
                        onToggle = {
                            editCost = it
                            validationError = null
                        },
                        switchTag = "bulk_edit_cost_switch",
                    ) {
                        PriceModeSelector(
                            selected = costMode,
                            onSelect = { costMode = it; costInput = ""; validationError = null },
                        )
                        OutlinedTextField(
                            value = costInput,
                            onValueChange = { costInput = it; validationError = null },
                            label = {
                                Text(
                                    if (costMode == PriceEditMode.FIXED) "HPP baru (Rp)"
                                    else "Penyesuaian HPP (% contoh: 10 atau -5)"
                                )
                            },
                            placeholder = {
                                Text(if (costMode == PriceEditMode.FIXED) "45000" else "-10")
                            },
                            keyboardOptions = KeyboardOptions(
                                keyboardType = if (costMode == PriceEditMode.FIXED) KeyboardType.Number else KeyboardType.Text
                            ),
                            singleLine = true,
                            shape = RoundedCornerShape(14.dp),
                            modifier = Modifier
                                .fillMaxWidth()
                                .testTag("bulk_cost_input"),
                        )
                    }

                    // 3. Selling Price Section
                    BulkFieldSectionCard(
                        icon = Icons.Rounded.Sell,
                        title = "Harga Jual",
                        subtitle = "Opsional: ubah harga jual & sinkronkan ke listing",
                        enabled = editPrice,
                        onToggle = {
                            editPrice = it
                            validationError = null
                        },
                        switchTag = "bulk_edit_price_switch",
                    ) {
                        PriceModeSelector(
                            selected = priceMode,
                            onSelect = { priceMode = it; priceInput = ""; validationError = null },
                        )
                        OutlinedTextField(
                            value = priceInput,
                            onValueChange = { priceInput = it; validationError = null },
                            label = {
                                Text(
                                    if (priceMode == PriceEditMode.FIXED) "Harga jual baru (Rp)"
                                    else "Penyesuaian harga (% contoh: 15 atau -10)"
                                )
                            },
                            placeholder = {
                                Text(if (priceMode == PriceEditMode.FIXED) "99000" else "10")
                            },
                            keyboardOptions = KeyboardOptions(
                                keyboardType = if (priceMode == PriceEditMode.FIXED) KeyboardType.Number else KeyboardType.Text
                            ),
                            singleLine = true,
                            shape = RoundedCornerShape(14.dp),
                            modifier = Modifier
                                .fillMaxWidth()
                                .testTag("bulk_price_input"),
                        )
                        Row(
                            verticalAlignment = Alignment.CenterVertically,
                            modifier = Modifier
                                .fillMaxWidth()
                                .clip(RoundedCornerShape(10.dp))
                                .clickable { syncListingPrices = !syncListingPrices }
                                .padding(vertical = 2.dp),
                        ) {
                            Checkbox(
                                checked = syncListingPrices,
                                onCheckedChange = { syncListingPrices = it },
                                modifier = Modifier.size(48.dp),
                            )
                            Text(
                                "Perbarui juga harga pada listing marketplace terkait",
                                style = MaterialTheme.typography.labelMedium,
                            )
                        }
                    }

                    // Live Preview Card when at least one field is enabled & valid
                    val hasAnyChange = editCategory || editCost || editPrice
                    if (hasAnyChange && costErrPreview == null && priceErrPreview == null) {
                        Surface(
                            shape = RoundedCornerShape(14.dp),
                            color = scheme.primaryContainer.copy(alpha = 0.45f),
                            border = BorderStroke(1.dp, scheme.primary.copy(alpha = 0.25f)),
                            modifier = Modifier.fillMaxWidth(),
                        ) {
                            Column(Modifier.padding(12.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                                Text(
                                    "Pratinjau Perubahan (${selectedProducts.size} produk)",
                                    style = MaterialTheme.typography.labelMedium,
                                    fontWeight = FontWeight.SemiBold,
                                    color = scheme.primary,
                                )
                                selectedProducts.take(2).forEach { p ->
                                    val nextCat = if (editCategory && categoryInput.isNotBlank()) categoryInput.trim() else p.category
                                    val nextCost = previewApply(p.cost, costRulePreview)
                                    val nextPrice = previewApply(p.price, priceRulePreview)
                                    val margin = if (nextPrice > 0) ((nextPrice - nextCost) * 100 / nextPrice).toInt() else 0
                                    Text(
                                        "• ${p.name}: $nextCat · HPP ${rupiah(nextCost)} · Jual ${rupiah(nextPrice)} (Margin $margin%)",
                                        style = MaterialTheme.typography.labelSmall,
                                        color = scheme.onPrimaryContainer,
                                    )
                                }
                                if (selectedProducts.size > 2) {
                                    Text(
                                        "+${selectedProducts.size - 2} produk lainnya akan ikut diperbarui.",
                                        style = MaterialTheme.typography.labelSmall,
                                        color = scheme.onPrimaryContainer.copy(alpha = 0.8f),
                                    )
                                }
                            }
                        }
                    }

                    validationError?.let { err ->
                        Text(err, style = MaterialTheme.typography.labelMedium, color = scheme.error)
                    }
                }

                HorizontalDivider(color = scheme.outlineVariant)

                // Footer Actions
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(horizontal = 20.dp, vertical = 14.dp),
                    horizontalArrangement = Arrangement.End,
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    TextButton(
                        onClick = onDismiss,
                        modifier = Modifier.heightIn(min = 48.dp),
                    ) {
                        Text("Batal")
                    }
                    Spacer(Modifier.width(8.dp))
                    Button(
                        shape = ControlShape,
                        onClick = {
                            if (!editCategory && !editCost && !editPrice) {
                                validationError = "Aktifkan minimal satu bidang (Kategori, HPP, atau Harga Jual) untuk diubah."
                                return@Button
                            }
                            val nextCategory = if (editCategory) {
                                val trimmed = categoryInput.trim()
                                if (trimmed.isEmpty()) {
                                    validationError = "Nama kategori tidak boleh kosong."
                                    return@Button
                                }
                                trimmed
                            } else null

                            val (costRule, costErr) = parseRule(editCost, costMode, costInput)
                            if (costErr != null) {
                                validationError = "HPP: $costErr"
                                return@Button
                            }

                            val (priceRule, priceErr) = parseRule(editPrice, priceMode, priceInput)
                            if (priceErr != null) {
                                validationError = "Harga Jual: $priceErr"
                                return@Button
                            }

                            val changed = store.bulkUpdateProducts(
                                skus = selectedProducts.map { it.sku }.toSet(),
                                category = nextCategory,
                                costRule = costRule,
                                priceRule = priceRule,
                                syncListingPrices = editPrice && syncListingPrices,
                            )
                            onApplied(changed)
                        },
                        contentPadding = PaddingValues(horizontal = 20.dp, vertical = 12.dp),
                        modifier = Modifier
                            .heightIn(min = 48.dp)
                            .testTag("apply_bulk_product_edit_button"),
                    ) {
                        Icon(Icons.Rounded.Check, contentDescription = null, modifier = Modifier.size(18.dp))
                        Spacer(Modifier.width(6.dp))
                        Text("Terapkan (${selectedProducts.size})")
                    }
                }
            }
        }
    }
}

private fun previewApply(current: Long, rule: ErpStore.BulkPriceRule?): Long = when (rule) {
    null -> current
    is ErpStore.BulkPriceRule.SetFixed -> rule.amountIdr.coerceAtLeast(0L)
    is ErpStore.BulkPriceRule.AdjustPercent -> (current * (1.0 + rule.percent / 100.0)).toLong().coerceAtLeast(0L)
}

@Composable
private fun BulkFieldSectionCard(
    icon: ImageVector,
    title: String,
    subtitle: String,
    enabled: Boolean,
    onToggle: (Boolean) -> Unit,
    switchTag: String,
    content: @Composable () -> Unit,
) {
    val scheme = MaterialTheme.colorScheme
    Surface(
        shape = RoundedCornerShape(16.dp),
        color = if (enabled) scheme.surfaceVariant.copy(alpha = 0.45f) else scheme.surfaceVariant.copy(alpha = 0.22f),
        border = BorderStroke(1.dp, if (enabled) scheme.primary.copy(alpha = 0.35f) else scheme.outlineVariant),
        modifier = Modifier.fillMaxWidth(),
    ) {
        Column(Modifier.padding(12.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                Box(
                    Modifier
                        .size(34.dp)
                        .background((if (enabled) scheme.primary else scheme.onSurfaceVariant).copy(alpha = 0.12f), CircleShape),
                    contentAlignment = Alignment.Center,
                ) {
                    Icon(
                        icon,
                        contentDescription = null,
                        tint = if (enabled) scheme.primary else scheme.onSurfaceVariant,
                        modifier = Modifier.size(18.dp),
                    )
                }
                Column(Modifier.weight(1f)) {
                    Text(title, style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.SemiBold)
                    Text(subtitle, style = MaterialTheme.typography.labelSmall, color = scheme.onSurfaceVariant)
                }
                Switch(
                    checked = enabled,
                    onCheckedChange = onToggle,
                    modifier = Modifier.testTag(switchTag),
                )
            }
            if (enabled) {
                content()
            }
        }
    }
}

@Composable
private fun PriceModeSelector(
    selected: PriceEditMode,
    onSelect: (PriceEditMode) -> Unit,
) {
    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
        PriceEditMode.entries.forEach { mode ->
            FilterChip(
                selected = selected == mode,
                onClick = { onSelect(mode) },
                label = { Text(mode.label) },
                modifier = Modifier.heightIn(min = 48.dp),
            )
        }
    }
}
