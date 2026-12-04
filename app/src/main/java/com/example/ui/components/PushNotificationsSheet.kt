package com.example.ui.components

import android.Manifest
import android.os.Build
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
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.Campaign
import androidx.compose.material.icons.rounded.CheckCircle
import androidx.compose.material.icons.rounded.ContentCopy
import androidx.compose.material.icons.rounded.DeleteSweep
import androidx.compose.material.icons.rounded.DoneAll
import androidx.compose.material.icons.rounded.Inventory2
import androidx.compose.material.icons.rounded.NotificationsActive
import androidx.compose.material.icons.rounded.NotificationsOff
import androidx.compose.material.icons.rounded.Refresh
import androidx.compose.material.icons.rounded.ShoppingBag
import androidx.compose.material.icons.rounded.WarningAmber
import androidx.compose.material3.Button
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.FilledTonalButton
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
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
import androidx.compose.ui.platform.LocalClipboardManager
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.example.data.ErpStore
import com.example.notifications.FcmConnectionStatus
import com.example.notifications.FcmPushManager
import com.example.notifications.PushAlertCategory
import com.example.notifications.PushNotificationRecord
import com.example.notifications.PushSource
import com.example.ui.notifications.StockAlertNotifier

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun PushNotificationsSheet(
    store: ErpStore,
    onDismiss: () -> Unit,
    onNavigateToOrders: () -> Unit,
    onNavigateToStock: (sku: String?) -> Unit,
    onMessage: (String) -> Unit,
) {
    val context = LocalContext.current
    @Suppress("DEPRECATION")
    val clipboard = LocalClipboardManager.current
    val scheme = MaterialTheme.colorScheme
    val fcmState by FcmPushManager.uiState.collectAsStateWithLifecycle()

    var hasPerm by remember {
        mutableStateOf(StockAlertNotifier.hasNotificationPermission(context))
    }
    val permissionLauncher = rememberLauncherForActivityResult(
        contract = ActivityResultContracts.RequestPermission(),
    ) { granted ->
        hasPerm = granted
        if (granted) {
            StockAlertNotifier.ensureChannels(context)
            onMessage("Izin notifikasi perangkat diaktifkan")
        } else {
            onMessage("Izin notifikasi sistem belum diizinkan")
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
                .padding(start = 20.dp, end = 20.dp, bottom = 24.dp)
                .testTag("push_notifications_sheet"),
            verticalArrangement = Arrangement.spacedBy(12.dp),
        ) {
            Row(
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(12.dp),
            ) {
                IconBubble(Icons.Rounded.NotificationsActive)
                Column(Modifier.weight(1f)) {
                    Text(
                        "Push Notification (FCM)",
                        style = MaterialTheme.typography.titleLarge,
                        fontWeight = FontWeight.SemiBold,
                    )
                    Text(
                        "Peringatan real-time stok menipis & pesanan baru masuk via Firebase Cloud Messaging.",
                        style = MaterialTheme.typography.bodySmall,
                        color = scheme.onSurfaceVariant,
                    )
                }
            }

            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU && !hasPerm) {
                Surface(
                    shape = RoundedCornerShape(16.dp),
                    color = warningColor().copy(alpha = 0.12f),
                    border = BorderStroke(1.dp, warningColor().copy(alpha = 0.35f)),
                    modifier = Modifier.fillMaxWidth(),
                ) {
                    Column(Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        Row(
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(8.dp),
                        ) {
                            Icon(
                                Icons.Rounded.NotificationsOff,
                                contentDescription = null,
                                tint = warningColor(),
                                modifier = Modifier.size(20.dp),
                            )
                            Text(
                                "Izin Notifikasi Android Belum Aktif",
                                style = MaterialTheme.typography.titleSmall,
                                fontWeight = FontWeight.SemiBold,
                            )
                        }
                        Text(
                            "Aktifkan izin notifikasi agar push notification FCM dapat muncul di bilah sistem.",
                            style = MaterialTheme.typography.bodySmall,
                            color = scheme.onSurfaceVariant,
                        )
                        Button(
                            shape = ControlShape,
                            onClick = { permissionLauncher.launch(Manifest.permission.POST_NOTIFICATIONS) },
                            modifier = Modifier
                                .fillMaxWidth()
                                .heightIn(min = 48.dp)
                                .testTag("request_notification_permission_button"),
                        ) {
                            Text("Aktifkan Izin Notifikasi")
                        }
                    }
                }
            }

            // FCM Status & Registration Token Card
            val isConnected = fcmState.status == FcmConnectionStatus.CONNECTED
            val statusColor = when (fcmState.status) {
                FcmConnectionStatus.CONNECTED -> successColor()
                FcmConnectionStatus.INITIALIZING -> scheme.primary
                FcmConnectionStatus.UNAVAILABLE -> warningColor()
            }
            Surface(
                shape = RoundedCornerShape(16.dp),
                color = scheme.surfaceVariant.copy(alpha = 0.55f),
                border = BorderStroke(1.dp, scheme.outlineVariant),
                modifier = Modifier.fillMaxWidth(),
            ) {
                Column(Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Row(
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(8.dp),
                    ) {
                        Box(
                            Modifier
                                .size(10.dp)
                                .background(statusColor, CircleShape)
                        )
                        Text(
                            fcmState.status.label,
                            style = MaterialTheme.typography.titleSmall,
                            fontWeight = FontWeight.SemiBold,
                            modifier = Modifier.weight(1f),
                        )
                        IconButton(
                            onClick = {
                                FcmPushManager.refreshToken(context)
                                onMessage("Menyegarkan token registrasi FCM...")
                            },
                            modifier = Modifier
                                .size(48.dp)
                                .testTag("refresh_fcm_token_button"),
                        ) {
                            Icon(
                                Icons.Rounded.Refresh,
                                contentDescription = "Segarkan token FCM",
                                tint = scheme.primary,
                            )
                        }
                    }
                    Text(
                        fcmState.statusDetail,
                        style = MaterialTheme.typography.labelSmall,
                        color = scheme.onSurfaceVariant,
                    )
                    val token = fcmState.fcmToken
                    if (!token.isNullOrBlank()) {
                        Surface(
                            shape = RoundedCornerShape(10.dp),
                            color = scheme.surface,
                            border = BorderStroke(1.dp, scheme.outlineVariant),
                            modifier = Modifier.fillMaxWidth(),
                        ) {
                            Row(
                                Modifier.padding(start = 10.dp, end = 4.dp, top = 6.dp, bottom = 6.dp),
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(6.dp),
                            ) {
                                Column(Modifier.weight(1f)) {
                                    Text(
                                        "Token Perangkat FCM",
                                        style = MaterialTheme.typography.labelSmall,
                                        color = scheme.onSurfaceVariant,
                                    )
                                    Text(
                                        token,
                                        style = MaterialTheme.typography.labelSmall,
                                        maxLines = 1,
                                        overflow = TextOverflow.Ellipsis,
                                    )
                                }
                                IconButton(
                                    onClick = {
                                        clipboard.setText(AnnotatedString(token))
                                        onMessage("Token FCM disalin ke clipboard")
                                    },
                                    modifier = Modifier
                                        .size(48.dp)
                                        .testTag("copy_fcm_token_button"),
                                ) {
                                    Icon(
                                        Icons.Rounded.ContentCopy,
                                        contentDescription = "Salin token FCM",
                                        modifier = Modifier.size(18.dp),
                                    )
                                }
                            }
                        }
                    } else if (!isConnected) {
                        Text(
                            "Pastikan Cloud Messaging aktif di Firebase Console untuk project ini agar server dapat mengirim remote push ke topik atau token perangkat.",
                            style = MaterialTheme.typography.labelSmall,
                            color = scheme.onSurfaceVariant,
                        )
                    }
                }
            }

            // Topic Subscriptions
            Text("Langganan Topik FCM Real-Time", style = MaterialTheme.typography.labelLarge)
            TopicToggleRow(
                icon = Icons.Rounded.WarningAmber,
                title = "Peringatan Stok Menipis",
                subtitle = "Topik FCM: ${PushAlertCategory.LOW_STOCK.topicName}",
                checked = fcmState.lowStockTopicEnabled,
                onCheckedChange = { enabled ->
                    FcmPushManager.setTopicEnabled(context, PushAlertCategory.LOW_STOCK, enabled)
                    onMessage(
                        if (enabled) "Berlangganan topik stok menipis"
                        else "Berhenti berlangganan topik stok menipis"
                    )
                },
                testTag = "fcm_topic_low_stock_switch",
            )
            TopicToggleRow(
                icon = Icons.Rounded.ShoppingBag,
                title = "Pesanan Baru Masuk",
                subtitle = "Topik FCM: ${PushAlertCategory.NEW_ORDER.topicName}",
                checked = fcmState.newOrderTopicEnabled,
                onCheckedChange = { enabled ->
                    FcmPushManager.setTopicEnabled(context, PushAlertCategory.NEW_ORDER, enabled)
                    onMessage(
                        if (enabled) "Berlangganan topik pesanan baru"
                        else "Berhenti berlangganan topik pesanan baru"
                    )
                },
                testTag = "fcm_topic_new_order_switch",
            )

            // Quick End-to-End Test Triggers
            Row(
                horizontalArrangement = Arrangement.spacedBy(8.dp),
                modifier = Modifier.fillMaxWidth(),
            ) {
                FilledTonalButton(
                    shape = ControlShape,
                    onClick = {
                        val sample = store.state.products
                            .minByOrNull { store.stockOf(it.sku).available }
                        val sku = sample?.sku ?: "TSH-BLK-L"
                        val name = sample?.name ?: "Kaos Polos Hitam L"
                        val avail = sample?.let { store.stockOf(it.sku).available } ?: 3
                        FcmPushManager.handleRemotePayload(
                            context = context,
                            data = mapOf(
                                "type" to "low_stock",
                                "sku" to sku,
                                "productName" to name,
                                "available" to avail.toString(),
                                "threshold" to store.state.lowStockThreshold.toString(),
                            ),
                            source = PushSource.FCM_CLOUD,
                            bypassTopicFilter = true,
                        )
                    },
                    contentPadding = PaddingValues(horizontal = 10.dp),
                    modifier = Modifier
                        .weight(1f)
                        .heightIn(min = 48.dp)
                        .testTag("test_fcm_low_stock_button"),
                ) {
                    Icon(Icons.Rounded.Inventory2, contentDescription = null, modifier = Modifier.size(16.dp))
                    Spacer(Modifier.width(6.dp))
                    Text("Tes Stok Menipis", maxLines = 1, overflow = TextOverflow.Ellipsis)
                }
                FilledTonalButton(
                    shape = ControlShape,
                    onClick = {
                        val firstStore = store.state.stores.firstOrNull()
                        val sampleOrder = store.state.orders.firstOrNull()
                        FcmPushManager.handleRemotePayload(
                            context = context,
                            data = mapOf(
                                "type" to "new_order",
                                "externalId" to (sampleOrder?.externalId ?: "SP-994821"),
                                "channel" to (firstStore?.channel?.label ?: "Shopee"),
                                "buyer" to (sampleOrder?.buyer ?: "Nadia Putri"),
                                "total" to (sampleOrder?.total?.toString() ?: "249000"),
                            ),
                            source = PushSource.FCM_CLOUD,
                            bypassTopicFilter = true,
                        )
                    },
                    contentPadding = PaddingValues(horizontal = 10.dp),
                    modifier = Modifier
                        .weight(1f)
                        .heightIn(min = 48.dp)
                        .testTag("test_fcm_new_order_button"),
                ) {
                    Icon(Icons.Rounded.Campaign, contentDescription = null, modifier = Modifier.size(16.dp))
                    Spacer(Modifier.width(6.dp))
                    Text("Tes Pesanan Baru", maxLines = 1, overflow = TextOverflow.Ellipsis)
                }
            }

            // Real-Time Push History Feed
            Row(
                verticalAlignment = Alignment.CenterVertically,
                modifier = Modifier.fillMaxWidth(),
            ) {
                Text(
                    "Riwayat Push (${fcmState.history.size})",
                    style = MaterialTheme.typography.labelLarge,
                    modifier = Modifier.weight(1f),
                )
                if (fcmState.unreadCount > 0) {
                    TextButton(
                        onClick = { FcmPushManager.markAllRead(context) },
                        modifier = Modifier.heightIn(min = 48.dp),
                    ) {
                        Icon(Icons.Rounded.DoneAll, contentDescription = null, modifier = Modifier.size(16.dp))
                        Spacer(Modifier.width(4.dp))
                        Text("Tandai dibaca")
                    }
                }
                if (fcmState.history.isNotEmpty()) {
                    OutlinedButton(
                        shape = ControlShape,
                        onClick = { FcmPushManager.clearHistory(context) },
                        contentPadding = PaddingValues(horizontal = 10.dp),
                        modifier = Modifier.heightIn(min = 48.dp),
                    ) {
                        Icon(Icons.Rounded.DeleteSweep, contentDescription = null, modifier = Modifier.size(16.dp))
                        Spacer(Modifier.width(4.dp))
                        Text("Hapus")
                    }
                }
            }

            if (fcmState.history.isEmpty()) {
                AppCard(Modifier.fillMaxWidth()) {
                    Text(
                        "Belum ada notifikasi push yang diterima.",
                        style = MaterialTheme.typography.bodyMedium,
                    )
                    Text(
                        "Peringatan stok menipis, pesanan baru yang ditarik, maupun pesan Firebase Cloud Messaging akan muncul secara real-time di sini.",
                        style = MaterialTheme.typography.labelSmall,
                        color = scheme.onSurfaceVariant,
                    )
                }
            } else {
                fcmState.history.forEach { rec ->
                    PushHistoryCard(
                        record = rec,
                        onClick = {
                            FcmPushManager.markRead(context, rec.id)
                            if (rec.category == PushAlertCategory.LOW_STOCK) {
                                onNavigateToStock(rec.sku)
                            } else {
                                onNavigateToOrders()
                            }
                        },
                    )
                }
            }
            Spacer(Modifier.height(4.dp))
        }
    }
}

@Composable
private fun TopicToggleRow(
    icon: androidx.compose.ui.graphics.vector.ImageVector,
    title: String,
    subtitle: String,
    checked: Boolean,
    onCheckedChange: (Boolean) -> Unit,
    testTag: String,
) {
    val scheme = MaterialTheme.colorScheme
    Surface(
        shape = RoundedCornerShape(14.dp),
        color = scheme.surfaceVariant.copy(alpha = 0.45f),
        border = BorderStroke(1.dp, scheme.outlineVariant),
        modifier = Modifier.fillMaxWidth(),
    ) {
        Row(
            Modifier
                .fillMaxWidth()
                .padding(horizontal = 14.dp, vertical = 10.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(10.dp),
        ) {
            Icon(
                icon,
                contentDescription = null,
                tint = if (checked) scheme.primary else scheme.onSurfaceVariant,
                modifier = Modifier.size(20.dp),
            )
            Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(2.dp)) {
                Text(title, style = MaterialTheme.typography.titleSmall)
                Text(subtitle, style = MaterialTheme.typography.labelSmall, color = scheme.onSurfaceVariant)
            }
            Switch(
                checked = checked,
                onCheckedChange = onCheckedChange,
                modifier = Modifier.testTag(testTag),
            )
        }
    }
}

@Composable
private fun PushHistoryCard(
    record: PushNotificationRecord,
    onClick: () -> Unit,
) {
    val scheme = MaterialTheme.colorScheme
    val isLowStock = record.category == PushAlertCategory.LOW_STOCK
    val accent = if (isLowStock) warningColor() else scheme.primary

    Surface(
        shape = RoundedCornerShape(16.dp),
        color = if (record.unread) accent.copy(alpha = 0.08f) else scheme.surfaceVariant.copy(alpha = 0.45f),
        border = BorderStroke(
            1.dp,
            if (record.unread) accent.copy(alpha = 0.45f) else scheme.outlineVariant,
        ),
        modifier = Modifier
            .fillMaxWidth()
            .clip(RoundedCornerShape(16.dp))
            .clickable(onClick = onClick)
            .testTag("push_history_card_${record.id}"),
    ) {
        Row(
            Modifier.padding(14.dp),
            verticalAlignment = Alignment.Top,
            horizontalArrangement = Arrangement.spacedBy(10.dp),
        ) {
            Box(
                Modifier
                    .size(36.dp)
                    .background(accent.copy(alpha = 0.14f), CircleShape),
                contentAlignment = Alignment.Center,
            ) {
                Icon(
                    if (isLowStock) Icons.Rounded.WarningAmber else Icons.Rounded.ShoppingBag,
                    contentDescription = null,
                    tint = accent,
                    modifier = Modifier.size(18.dp),
                )
            }
            Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(3.dp)) {
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(6.dp),
                ) {
                    Text(
                        record.title,
                        style = MaterialTheme.typography.titleSmall,
                        fontWeight = if (record.unread) FontWeight.Bold else FontWeight.SemiBold,
                        modifier = Modifier.weight(1f),
                    )
                    if (record.unread) {
                        Box(
                            Modifier
                                .size(8.dp)
                                .background(accent, CircleShape)
                        )
                    } else {
                        Icon(
                            Icons.Rounded.CheckCircle,
                            contentDescription = "Sudah dibaca",
                            tint = scheme.onSurfaceVariant.copy(alpha = 0.6f),
                            modifier = Modifier.size(14.dp),
                        )
                    }
                }
                Text(
                    record.body,
                    style = MaterialTheme.typography.bodySmall,
                    color = scheme.onSurfaceVariant,
                )
                Text(
                    "${record.source.label} · ${dateTime(record.receivedAt)}",
                    style = MaterialTheme.typography.labelSmall,
                    color = scheme.onSurfaceVariant,
                )
            }
        }
    }
}
