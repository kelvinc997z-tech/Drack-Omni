package com.example.ui.components

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.selection.selectable
import androidx.compose.foundation.selection.selectableGroup
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.Warehouse
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.RadioButton
import androidx.compose.material3.Surface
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
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import com.example.data.ErpStore
import com.example.data.Product

@Composable
fun BulkWarehouseDialog(
    store: ErpStore,
    selectedProducts: List<Product>,
    onDismiss: () -> Unit,
    onApplied: (warehouseName: String, updatedCount: Int, totalSelected: Int) -> Unit,
) {
    val scheme = MaterialTheme.colorScheme
    val warehouses = store.state.warehouses
    val stockRows = store.state.stock
    var chosenWarehouseId by remember {
        mutableStateOf(
            selectedProducts.firstOrNull()?.defaultWarehouseId
                ?.takeIf { id -> warehouses.any { it.id == id } }
                ?: warehouses.firstOrNull()?.id.orEmpty()
        )
    }

    AlertDialog(
        onDismissRequest = onDismiss,
        shape = RoundedCornerShape(24.dp),
        containerColor = scheme.surface,
        title = {
            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                Box(
                    Modifier
                        .size(36.dp)
                        .background(scheme.primaryContainer, CircleShape),
                    contentAlignment = Alignment.Center,
                ) {
                    Icon(
                        Icons.Rounded.Warehouse,
                        contentDescription = null,
                        tint = scheme.onPrimaryContainer,
                        modifier = Modifier.size(18.dp),
                    )
                }
                Column {
                    Text(
                        "Ubah Gudang Default",
                        style = MaterialTheme.typography.titleMedium,
                        fontWeight = FontWeight.Bold,
                    )
                    Text(
                        "${selectedProducts.size} produk SKU dipilih",
                        style = MaterialTheme.typography.labelSmall,
                        color = scheme.onSurfaceVariant,
                    )
                }
            }
        },
        text = {
            Column(
                Modifier
                    .fillMaxWidth()
                    .heightIn(max = 380.dp)
                    .verticalScroll(rememberScrollState()),
                verticalArrangement = Arrangement.spacedBy(10.dp),
            ) {
                Surface(
                    shape = RoundedCornerShape(12.dp),
                    color = scheme.surfaceVariant.copy(alpha = 0.55f),
                    modifier = Modifier.fillMaxWidth(),
                ) {
                    Column(Modifier.padding(10.dp), verticalArrangement = Arrangement.spacedBy(3.dp)) {
                        Text(
                            selectedProducts.take(3).joinToString(", ") { it.sku } +
                                if (selectedProducts.size > 3) " +${selectedProducts.size - 3} SKU lainnya" else "",
                            style = MaterialTheme.typography.labelMedium,
                            fontWeight = FontWeight.SemiBold,
                            maxLines = 2,
                            overflow = TextOverflow.Ellipsis,
                        )
                        Text(
                            "Gudang default menjadi prioritas pemenuhan pesanan masuk dan penyesuaian stok.",
                            style = MaterialTheme.typography.labelSmall,
                            color = scheme.onSurfaceVariant,
                        )
                    }
                }

                Text("Pilih gudang default baru", style = MaterialTheme.typography.labelLarge, fontWeight = FontWeight.SemiBold)

                Column(Modifier.selectableGroup(), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    warehouses.forEach { w ->
                        val selected = chosenWarehouseId == w.id
                        val totalAvailInWh = selectedProducts.sumOf { p ->
                            val r = stockRows.firstOrNull { it.sku == p.sku && it.warehouseId == w.id }
                            maxOf(0, (r?.onHand ?: 0) - (r?.reserved ?: 0))
                        }
                        val alreadyCount = selectedProducts.count { it.defaultWarehouseId == w.id }

                        Surface(
                            shape = RoundedCornerShape(14.dp),
                            color = if (selected) scheme.primaryContainer else scheme.surfaceVariant.copy(alpha = 0.5f),
                            border = BorderStroke(
                                1.dp,
                                if (selected) scheme.primary else scheme.outlineVariant,
                            ),
                            modifier = Modifier
                                .fillMaxWidth()
                                .clip(RoundedCornerShape(14.dp))
                                .selectable(selected = selected, role = Role.RadioButton) {
                                    chosenWarehouseId = w.id
                                }
                                .testTag("bulk_warehouse_option_${w.id}"),
                        ) {
                            Row(
                                Modifier
                                    .fillMaxWidth()
                                    .padding(horizontal = 10.dp, vertical = 10.dp),
                                verticalAlignment = Alignment.CenterVertically,
                            ) {
                                RadioButton(selected = selected, onClick = null)
                                Spacer(Modifier.width(8.dp))
                                Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(2.dp)) {
                                    Text(
                                        "${w.name} (${w.city})",
                                        style = MaterialTheme.typography.bodyMedium,
                                        fontWeight = FontWeight.SemiBold,
                                    )
                                    Text(
                                        "Total stok tersedia: $totalAvailInWh unit · Saat ini default untuk $alreadyCount SKU",
                                        style = MaterialTheme.typography.labelSmall,
                                        color = scheme.onSurfaceVariant,
                                    )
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
                onClick = {
                    val targetWh = warehouses.firstOrNull { it.id == chosenWarehouseId } ?: return@Button
                    val skus = selectedProducts.map { it.sku }.toSet()
                    val changed = store.bulkUpdateDefaultWarehouse(skus, targetWh.id)
                    onApplied(targetWh.name, changed, skus.size)
                },
                enabled = chosenWarehouseId.isNotBlank(),
                modifier = Modifier
                    .heightIn(min = 48.dp)
                    .testTag("apply_bulk_warehouse_button"),
            ) {
                Text("Terapkan (${selectedProducts.size} SKU)")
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
