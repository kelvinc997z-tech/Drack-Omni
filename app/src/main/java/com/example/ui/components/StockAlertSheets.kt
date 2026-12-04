package com.example.ui.components

import android.Manifest
import android.os.Build
import android.util.Patterns
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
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
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.DeleteOutline
import androidx.compose.material.icons.rounded.Email
import androidx.compose.material.icons.rounded.Info
import androidx.compose.material.icons.rounded.NotificationsActive
import androidx.compose.material.icons.rounded.Sms
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.FilterChip
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Surface
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.rememberModalBottomSheetState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import com.example.data.AlertChannel
import com.example.data.ErpStore
import com.example.data.Product
import com.example.data.StockAlertSubscription
import com.example.ui.notifications.StockAlertNotifier

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun StockAlertSubscribeSheet(
    store: ErpStore,
    product: Product,
    userEmailHint: String,
    onDismiss: () -> Unit,
    onSaved: (String) -> Unit,
) {
    val context = LocalContext.current
    val existing = store.subscriptionFor(product.sku)
    val stock = store.stockOf(product.sku)
    val scheme = MaterialTheme.colorScheme

    var enabled by remember(product.sku) { mutableStateOf(existing?.enabled ?: true) }
    var channel by remember(product.sku) { mutableStateOf(existing?.channel ?: AlertChannel.EMAIL) }
    var email by remember(product.sku) {
        mutableStateOf(
            existing?.email?.ifBlank { null }
                ?: store.state.defaultAlertEmail.ifBlank { null }
                ?: userEmailHint
        )
    }
    var phone by remember(product.sku) {
        mutableStateOf(
            existing?.phone?.ifBlank { null }
                ?: store.state.defaultAlertPhone
        )
    }
    var thresholdText by remember(product.sku) {
        mutableStateOf((existing?.threshold ?: store.state.lowStockThreshold).toString())
    }
    var error by remember(product.sku) { mutableStateOf<String?>(null) }

    val notificationPermLauncher = rememberLauncherForActivityResult(
        contract = ActivityResultContracts.RequestPermission()
    ) { granted ->
        if (!granted) {
            onSaved("Langganan alert ${product.sku} disimpan (izin notifikasi perangkat belum aktif)")
        } else {
            onSaved("Langganan alert ${product.sku} via ${channel.label} aktif")
        }
    }

    ModalBottomSheet(
        onDismissRequest = onDismiss,
        sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true),
        containerColor = scheme.surface,
    ) {
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .navigationBarsPadding()
                .verticalScroll(rememberScrollState())
                .padding(start = 20.dp, end = 20.dp, bottom = 24.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp)
        ) {
            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                IconBubble(Icons.Rounded.NotificationsActive)
                Column(Modifier.weight(1f)) {
                    Text("Langganan Alert Stok", style = MaterialTheme.typography.titleLarge, fontWeight = FontWeight.SemiBold)
                    Text("${product.name} · ${product.sku}", style = MaterialTheme.typography.labelMedium, color = scheme.onSurfaceVariant)
                }
            }

            Surface(
                shape = RoundedCornerShape(14.dp),
                color = scheme.surfaceVariant.copy(alpha = 0.55f),
                modifier = Modifier.fillMaxWidth()
            ) {
                Row(
                    Modifier.padding(horizontal = 14.dp, vertical = 10.dp),
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Text("Stok tersedia saat ini", style = MaterialTheme.typography.bodySmall, modifier = Modifier.weight(1f))
                    Text(
                        "${stock.available} unit",
                        style = MaterialTheme.typography.titleSmall,
                        fontWeight = FontWeight.Bold,
                        color = if (stock.available <= store.state.lowStockThreshold) warningColor() else scheme.onSurface
                    )
                }
            }

            Row(
                verticalAlignment = Alignment.CenterVertically,
                modifier = Modifier.fillMaxWidth()
            ) {
                Column(Modifier.weight(1f)) {
                    Text("Aktifkan pemantauan SKU", style = MaterialTheme.typography.titleSmall)
                    Text("Aktif meski sedang keluar dari dashboard", style = MaterialTheme.typography.labelSmall, color = scheme.onSurfaceVariant)
                }
                Switch(
                    checked = enabled,
                    onCheckedChange = { enabled = it },
                    modifier = Modifier.testTag("alert_enabled_switch")
                )
            }

            Text("Saluran peringatan", style = MaterialTheme.typography.labelLarge)
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                AlertChannel.entries.forEach { ch ->
                    FilterChip(
                        selected = channel == ch,
                        onClick = { channel = ch; error = null },
                        label = { Text(ch.label) },
                        modifier = Modifier
                            .heightIn(min = 48.dp)
                            .testTag("alert_channel_${ch.name.lowercase()}")
                    )
                }
            }

            if (channel == AlertChannel.EMAIL || channel == AlertChannel.BOTH) {
                OutlinedTextField(
                    value = email,
                    onValueChange = { email = it; error = null },
                    label = { Text("Alamat Email penerima") },
                    placeholder = { Text("gudang@tokoanda.com") },
                    singleLine = true,
                    keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Email),
                    leadingIcon = { Icon(Icons.Rounded.Email, contentDescription = null) },
                    modifier = Modifier
                        .fillMaxWidth()
                        .testTag("alert_email_input")
                )
            }

            if (channel == AlertChannel.SMS || channel == AlertChannel.BOTH) {
                OutlinedTextField(
                    value = phone,
                    onValueChange = { phone = it; error = null },
                    label = { Text("Nomor HP (SMS)") },
                    placeholder = { Text("0812-3456-7890") },
                    singleLine = true,
                    keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Phone),
                    leadingIcon = { Icon(Icons.Rounded.Sms, contentDescription = null) },
                    modifier = Modifier
                        .fillMaxWidth()
                        .testTag("alert_phone_input")
                )
            }

            OutlinedTextField(
                value = thresholdText,
                onValueChange = { thresholdText = it.filter(Char::isDigit); error = null },
                label = { Text("Batas minimum stok tersedia (unit)") },
                supportingText = { Text("Default global: ${store.state.lowStockThreshold} unit") },
                singleLine = true,
                keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number),
                modifier = Modifier
                    .fillMaxWidth()
                    .testTag("alert_threshold_input")
            )

            Surface(
                shape = RoundedCornerShape(14.dp),
                color = scheme.primaryContainer.copy(alpha = 0.7f),
                modifier = Modifier.fillMaxWidth()
            ) {
                Row(Modifier.padding(12.dp), horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                    Icon(Icons.Rounded.Info, contentDescription = null, tint = scheme.onPrimaryContainer, modifier = Modifier.size(18.dp))
                    Text(
                        "Langganan disimpan di perangkat sehingga notifikasi sistem tetap memicu di luar dashboard/saat logout dengan tombol kirim cepat ke aplikasi Email & SMS.",
                        style = MaterialTheme.typography.labelSmall,
                        color = scheme.onPrimaryContainer
                    )
                }
            }

            error?.let {
                Text(it, color = scheme.error, style = MaterialTheme.typography.bodySmall)
            }

            Row(horizontalArrangement = Arrangement.spacedBy(10.dp), modifier = Modifier.fillMaxWidth()) {
                if (existing != null) {
                    OutlinedButton(
                        shape = ControlShape,
                        onClick = {
                            store.removeAlertSubscription(product.sku)
                            onSaved("Langganan alert ${product.sku} dihapus")
                        },
                        colors = ButtonDefaults.outlinedButtonColors(contentColor = scheme.error),
                        border = BorderStroke(1.dp, scheme.error.copy(alpha = 0.4f)),
                        modifier = Modifier.heightIn(min = 48.dp)
                    ) {
                        Icon(Icons.Rounded.DeleteOutline, contentDescription = null, modifier = Modifier.size(18.dp))
                        Spacer(Modifier.width(4.dp))
                        Text("Hapus")
                    }
                }
                Button(
                    shape = ControlShape,
                    onClick = {
                        val trimmedEmail = email.trim()
                        val trimmedPhone = phone.trim()
                        val digitsPhone = trimmedPhone.filter(Char::isDigit)
                        val threshold = thresholdText.toIntOrNull()
                        val needsEmail = channel == AlertChannel.EMAIL || channel == AlertChannel.BOTH
                        val needsSms = channel == AlertChannel.SMS || channel == AlertChannel.BOTH
                        error = when {
                            needsEmail && (trimmedEmail.isEmpty() || !Patterns.EMAIL_ADDRESS.matcher(trimmedEmail).matches()) ->
                                "Masukkan alamat email yang valid"
                            needsSms && digitsPhone.length < 9 ->
                                "Masukkan nomor HP SMS minimal 9 digit"
                            threshold == null || threshold < 0 ->
                                "Masukkan batas minimum stok yang valid (>= 0)"
                            else -> null
                        }
                        if (error == null && threshold != null) {
                            store.upsertAlertSubscription(
                                sku = product.sku,
                                channel = channel,
                                email = trimmedEmail,
                                phone = trimmedPhone,
                                threshold = threshold,
                                enabled = enabled,
                            )
                            if (enabled && Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU && !StockAlertNotifier.hasNotificationPermission(context)) {
                                notificationPermLauncher.launch(Manifest.permission.POST_NOTIFICATIONS)
                            } else {
                                onSaved(
                                    if (enabled) "Langganan alert ${product.sku} via ${channel.label} aktif"
                                    else "Langganan alert ${product.sku} dijeda"
                                )
                            }
                        }
                    },
                    modifier = Modifier
                        .weight(1f)
                        .heightIn(min = 48.dp)
                        .testTag("save_alert_subscription_button")
                ) {
                    Text("Simpan Langganan")
                }
            }
        }
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun StockAlertsOverviewSheet(
    store: ErpStore,
    onDismiss: () -> Unit,
    onEditSubscription: (Product) -> Unit,
    onMessage: (String) -> Unit,
) {
    val context = LocalContext.current
    val scheme = MaterialTheme.colorScheme
    val subs = store.state.alertSubscriptions
    val dispatches = store.state.alertDispatches
    var tabIndex by remember { mutableIntStateOf(if (dispatches.isNotEmpty() && subs.isEmpty()) 1 else 0) }

    ModalBottomSheet(
        onDismissRequest = onDismiss,
        sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true),
        containerColor = scheme.surface,
    ) {
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .navigationBarsPadding()
                .verticalScroll(rememberScrollState())
                .padding(start = 20.dp, end = 20.dp, bottom = 24.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp)
        ) {
            Text("Kelola Alert Stok (Email & SMS)", style = MaterialTheme.typography.titleLarge, fontWeight = FontWeight.SemiBold)
            Text(
                "Pantau SKU tertentu secara otomatis meskipun Anda sedang logout atau berada di luar Dashboard.",
                style = MaterialTheme.typography.bodySmall,
                color = scheme.onSurfaceVariant
            )

            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                FilterChip(
                    selected = tabIndex == 0,
                    onClick = { tabIndex = 0 },
                    label = { Text("Langganan (${subs.size})") },
                    modifier = Modifier.heightIn(min = 48.dp)
                )
                FilterChip(
                    selected = tabIndex == 1,
                    onClick = { tabIndex = 1 },
                    label = { Text("Riwayat Alert (${dispatches.size})") },
                    modifier = Modifier.heightIn(min = 48.dp)
                )
            }

            if (tabIndex == 0) {
                if (subs.isEmpty()) {
                    AppCard(Modifier.fillMaxWidth()) {
                        Text("Belum ada SKU yang berlangganan alert.", style = MaterialTheme.typography.bodyMedium)
                        Text(
                            "Ketuk tombol lonceng pada kartu produk di halaman Stok untuk berlangganan notifikasi Email atau SMS.",
                            style = MaterialTheme.typography.labelSmall,
                            color = scheme.onSurfaceVariant
                        )
                    }
                } else {
                    subs.forEach { sub ->
                        SubscriptionItemCard(store = store, sub = sub) {
                            val product = store.state.products.firstOrNull { it.sku == sub.sku }
                            if (product != null) {
                                onEditSubscription(product)
                            }
                        }
                    }
                }
            } else {
                if (dispatches.isEmpty()) {
                    AppCard(Modifier.fillMaxWidth()) {
                        Text("Belum ada peringatan stok menipis yang terpicu.", style = MaterialTheme.typography.bodyMedium)
                        Text(
                            "Saat stok SKU langganan turun ke ≤ batas minimum, peringatan tercatat di sini beserta notifikasi perangkat.",
                            style = MaterialTheme.typography.labelSmall,
                            color = scheme.onSurfaceVariant
                        )
                    }
                } else {
                    dispatches.forEach { dispatch ->
                        Surface(
                            shape = RoundedCornerShape(16.dp),
                            color = scheme.surfaceVariant.copy(alpha = 0.5f),
                            border = BorderStroke(1.dp, scheme.outlineVariant),
                            modifier = Modifier.fillMaxWidth()
                        ) {
                            Column(Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                                Row(verticalAlignment = Alignment.CenterVertically) {
                                    Text(
                                        dispatch.productName,
                                        style = MaterialTheme.typography.titleSmall,
                                        modifier = Modifier.weight(1f)
                                    )
                                    Text(
                                        "${dispatch.available} / ≤${dispatch.threshold}",
                                        style = MaterialTheme.typography.labelMedium,
                                        fontWeight = FontWeight.Bold,
                                        color = warningColor()
                                    )
                                }
                                CodeText("${dispatch.sku} · ${dateTime(dispatch.triggeredAt)}")
                                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                    if (dispatch.channel != AlertChannel.SMS && dispatch.email.isNotBlank()) {
                                        OutlinedButton(
                                            shape = ControlShape,
                                            onClick = {
                                                runCatching {
                                                    context.startActivity(StockAlertNotifier.buildEmailIntent(dispatch))
                                                }.onFailure {
                                                    onMessage("Tidak ada aplikasi Email terpasang")
                                                }
                                            },
                                            modifier = Modifier.heightIn(min = 48.dp)
                                        ) {
                                            Icon(Icons.Rounded.Email, contentDescription = null, modifier = Modifier.size(16.dp))
                                            Spacer(Modifier.width(6.dp))
                                            Text("Kirim Email")
                                        }
                                    }
                                    if (dispatch.channel != AlertChannel.EMAIL && dispatch.phone.isNotBlank()) {
                                        OutlinedButton(
                                            shape = ControlShape,
                                            onClick = {
                                                runCatching {
                                                    context.startActivity(StockAlertNotifier.buildSmsIntent(dispatch))
                                                }.onFailure {
                                                    onMessage("Tidak ada aplikasi SMS terpasang")
                                                }
                                            },
                                            modifier = Modifier.heightIn(min = 48.dp)
                                        ) {
                                            Icon(Icons.Rounded.Sms, contentDescription = null, modifier = Modifier.size(16.dp))
                                            Spacer(Modifier.width(6.dp))
                                            Text("Kirim SMS")
                                        }
                                    }
                                }
                            }
                        }
                    }
                }
            }
            Spacer(Modifier.height(4.dp))
        }
    }
}

@Composable
private fun SubscriptionItemCard(
    store: ErpStore,
    sub: StockAlertSubscription,
    onClick: () -> Unit,
) {
    val scheme = MaterialTheme.colorScheme
    val product = store.state.products.firstOrNull { it.sku == sub.sku }
    val avail = store.stockOf(sub.sku).available
    val recipient = buildList {
        if (sub.channel != AlertChannel.SMS && sub.email.isNotBlank()) add(sub.email)
        if (sub.channel != AlertChannel.EMAIL && sub.phone.isNotBlank()) add(sub.phone)
    }.joinToString(" · ")

    Surface(
        shape = RoundedCornerShape(16.dp),
        color = scheme.surfaceVariant.copy(alpha = 0.5f),
        border = BorderStroke(1.dp, scheme.outlineVariant),
        modifier = Modifier
            .fillMaxWidth()
            .clip(RoundedCornerShape(16.dp))
            .clickable(onClick = onClick)
    ) {
        Row(
            Modifier.padding(14.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(12.dp)
        ) {
            Box(
                Modifier
                    .size(38.dp)
                    .background(
                        if (sub.enabled) scheme.primaryContainer else scheme.surfaceVariant,
                        CircleShape
                    ),
                contentAlignment = Alignment.Center
            ) {
                Icon(
                    Icons.Rounded.NotificationsActive,
                    contentDescription = null,
                    tint = if (sub.enabled) scheme.primary else scheme.onSurfaceVariant,
                    modifier = Modifier.size(18.dp)
                )
            }
            Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(2.dp)) {
                Text(product?.name ?: sub.sku, style = MaterialTheme.typography.titleSmall)
                Text(
                    "${sub.channel.label} · Batas ≤ ${sub.threshold} · Stok: $avail",
                    style = MaterialTheme.typography.labelSmall,
                    color = if (avail <= sub.threshold) warningColor() else scheme.onSurfaceVariant
                )
                if (recipient.isNotBlank()) {
                    Text(recipient, style = MaterialTheme.typography.labelSmall, color = scheme.onSurfaceVariant)
                }
            }
            TextButton(onClick = onClick, modifier = Modifier.heightIn(min = 48.dp)) {
                Text("Ubah")
            }
        }
    }
}
