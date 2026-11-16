package com.example.notifications

import android.content.Context
import android.util.Log
import com.example.data.Order
import com.example.data.Store
import com.example.ui.components.rupiah
import com.example.ui.notifications.StockAlertNotifier
import com.google.firebase.messaging.FirebaseMessaging
import kotlinx.coroutines.flow.MutableSharedFlow
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharedFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asSharedFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import org.json.JSONArray
import org.json.JSONObject

enum class FcmConnectionStatus(val label: String) {
    INITIALIZING("Menghubungkan FCM..."),
    CONNECTED("FCM Terhubung"),
    UNAVAILABLE("FCM Menunggu Layanan"),
}

enum class PushAlertCategory(val label: String, val topicName: String) {
    LOW_STOCK("Stok Menipis", "low_stock_warnings"),
    NEW_ORDER("Pesanan Baru", "new_order_arrivals"),
}

enum class PushSource(val label: String) {
    FCM_CLOUD("FCM Cloud"),
    REALTIME_MONITOR("Monitor Real-Time"),
}

data class PushNotificationRecord(
    val id: String,
    val category: PushAlertCategory,
    val title: String,
    val body: String,
    val receivedAt: Long,
    val source: PushSource,
    val sku: String? = null,
    val orderExternalId: String? = null,
    val channelLabel: String? = null,
    val unread: Boolean = true,
)

data class FcmPushUiState(
    val status: FcmConnectionStatus = FcmConnectionStatus.INITIALIZING,
    val fcmToken: String? = null,
    val lowStockTopicEnabled: Boolean = true,
    val newOrderTopicEnabled: Boolean = true,
    val lastTokenSyncAt: Long? = null,
    val statusDetail: String = "Menyiapkan Firebase Cloud Messaging...",
    val history: List<PushNotificationRecord> = emptyList(),
) {
    val unreadCount: Int get() = history.count { it.unread }
}

object FcmPushManager {
    private const val TAG = "DrackFcm"
    private const val PREFS = "drack_fcm_prefs_v1"
    private const val KEY_TOKEN = "fcm_token"
    private const val KEY_TOKEN_SYNC_AT = "fcm_token_sync_at"
    private const val KEY_TOPIC_LOW_STOCK = "topic_low_stock_enabled"
    private const val KEY_TOPIC_NEW_ORDER = "topic_new_order_enabled"
    private const val KEY_HISTORY_JSON = "push_history_json"
    private const val MAX_HISTORY = 40

    @Volatile
    private var initialized = false

    private val _uiState = MutableStateFlow(FcmPushUiState())
    val uiState: StateFlow<FcmPushUiState> = _uiState.asStateFlow()

    private val _liveEvents = MutableSharedFlow<PushNotificationRecord>(extraBufferCapacity = 32)
    val liveEvents: SharedFlow<PushNotificationRecord> = _liveEvents.asSharedFlow()

    fun initialize(context: Context) {
        val appContext = context.applicationContext
        if (!initialized) {
            synchronized(this) {
                if (!initialized) {
                    loadFromPrefs(appContext)
                    initialized = true
                }
            }
        }
        StockAlertNotifier.ensureChannels(appContext)
        refreshToken(appContext)
    }

    private fun ensureLoaded(context: Context) {
        if (!initialized) {
            synchronized(this) {
                if (!initialized) {
                    loadFromPrefs(context.applicationContext)
                    initialized = true
                }
            }
        }
    }

    fun refreshToken(context: Context) {
        val appContext = context.applicationContext
        ensureLoaded(appContext)
        _uiState.update {
            it.copy(
                status = if (it.fcmToken != null) FcmConnectionStatus.CONNECTED else FcmConnectionStatus.INITIALIZING,
                statusDetail = if (it.fcmToken != null) {
                    "Token FCM aktif & siap menerima push"
                } else {
                    "Mengambil token registrasi FCM..."
                },
            )
        }

        runCatching {
            FirebaseMessaging.getInstance().token.addOnCompleteListener { task ->
                if (task.isSuccessful) {
                    val token = task.result?.takeIf { it.isNotBlank() }
                    if (token != null) {
                        onTokenRefreshed(appContext, token)
                    } else {
                        _uiState.update {
                            it.copy(
                                status = FcmConnectionStatus.UNAVAILABLE,
                                statusDetail = "Token FCM kosong; pastikan Google Play Services aktif",
                            )
                        }
                    }
                } else {
                    val err = task.exception?.localizedMessage ?: "Gagal mengambil token FCM"
                    Log.w(TAG, "FCM token fetch failed: $err")
                    _uiState.update {
                        it.copy(
                            status = if (it.fcmToken != null) FcmConnectionStatus.CONNECTED else FcmConnectionStatus.UNAVAILABLE,
                            statusDetail = if (it.fcmToken != null) {
                                "Menggunakan token tersimpan ($err)"
                            } else {
                                "Layanan FCM belum tersedia di perangkat ini ($err)"
                            },
                        )
                    }
                }
            }
        }.onFailure { err ->
            Log.w(TAG, "FirebaseMessaging unavailable: ${err.localizedMessage}")
            _uiState.update {
                it.copy(
                    status = FcmConnectionStatus.UNAVAILABLE,
                    statusDetail = "Firebase Messaging belum siap: ${err.localizedMessage ?: "Periksa google-services.json"}",
                )
            }
        }
    }

    fun onTokenRefreshed(context: Context, token: String) {
        val appContext = context.applicationContext
        ensureLoaded(appContext)
        val now = System.currentTimeMillis()
        appContext.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit()
            .putString(KEY_TOKEN, token)
            .putLong(KEY_TOKEN_SYNC_AT, now)
            .apply()

        _uiState.update {
            it.copy(
                status = FcmConnectionStatus.CONNECTED,
                fcmToken = token,
                lastTokenSyncAt = now,
                statusDetail = "Terhubung ke Firebase Cloud Messaging · Topik disinkronkan",
            )
        }
        syncTopics(appContext)
    }

    fun setTopicEnabled(context: Context, category: PushAlertCategory, enabled: Boolean) {
        val appContext = context.applicationContext
        ensureLoaded(appContext)
        val prefs = appContext.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
        val key = when (category) {
            PushAlertCategory.LOW_STOCK -> KEY_TOPIC_LOW_STOCK
            PushAlertCategory.NEW_ORDER -> KEY_TOPIC_NEW_ORDER
        }
        prefs.edit().putBoolean(key, enabled).apply()

        _uiState.update { state ->
            when (category) {
                PushAlertCategory.LOW_STOCK -> state.copy(lowStockTopicEnabled = enabled)
                PushAlertCategory.NEW_ORDER -> state.copy(newOrderTopicEnabled = enabled)
            }
        }
        applyTopicSubscription(category.topicName, enabled)
    }

    private fun syncTopics(context: Context) {
        val state = _uiState.value
        applyTopicSubscription(PushAlertCategory.LOW_STOCK.topicName, state.lowStockTopicEnabled)
        applyTopicSubscription(PushAlertCategory.NEW_ORDER.topicName, state.newOrderTopicEnabled)
    }

    private fun applyTopicSubscription(topic: String, subscribe: Boolean) {
        runCatching {
            val fcm = FirebaseMessaging.getInstance()
            if (subscribe) {
                fcm.subscribeToTopic(topic)
            } else {
                fcm.unsubscribeFromTopic(topic)
            }
        }.onFailure { err ->
            Log.w(TAG, "Topic sync ($topic -> $subscribe) skipped: ${err.localizedMessage}")
        }
    }

    /**
     * Parses incoming FCM RemoteMessage data/notification payloads (for both low-stock warnings
     * and new order arrivals), persists history, emits live in-app floating notification events,
     * and fires a high-priority heads-up system notification.
     */
    fun handleRemotePayload(
        context: Context,
        data: Map<String, String>,
        notificationTitle: String? = null,
        notificationBody: String? = null,
        source: PushSource = PushSource.FCM_CLOUD,
        bypassTopicFilter: Boolean = false,
    ): PushNotificationRecord? {
        val appContext = context.applicationContext
        ensureLoaded(appContext)

        val rawType = data["type"]?.trim()?.lowercase().orEmpty()
        val sku = data["sku"]?.trim()?.takeIf { it.isNotEmpty() }
        val orderExternalId = data["externalId"]?.trim()?.takeIf { it.isNotEmpty() }
            ?: data["orderId"]?.trim()?.takeIf { it.isNotEmpty() }

        val category = when {
            rawType in setOf("low_stock", "low_stock_warning", "stock_warning", "stock") -> PushAlertCategory.LOW_STOCK
            rawType in setOf("new_order", "order_arrival", "order") -> PushAlertCategory.NEW_ORDER
            sku != null && orderExternalId == null -> PushAlertCategory.LOW_STOCK
            else -> PushAlertCategory.NEW_ORDER
        }

        val state = _uiState.value
        if (!bypassTopicFilter) {
            if (category == PushAlertCategory.LOW_STOCK && !state.lowStockTopicEnabled) return null
            if (category == PushAlertCategory.NEW_ORDER && !state.newOrderTopicEnabled) return null
        }

        val channelLabel = data["channel"]?.trim()?.takeIf { it.isNotEmpty() }
        val productName = data["productName"]?.trim()?.takeIf { it.isNotEmpty() } ?: sku ?: "Produk"
        val available = data["available"]?.toIntOrNull()
        val threshold = data["threshold"]?.toIntOrNull()
        val buyer = data["buyer"]?.trim()?.takeIf { it.isNotEmpty() }
        val totalIdr = data["total"]?.toLongOrNull()

        val title = notificationTitle?.takeIf { it.isNotBlank() } ?: when (category) {
            PushAlertCategory.LOW_STOCK -> "Stok Menipis: $productName"
            PushAlertCategory.NEW_ORDER -> buildString {
                append("Pesanan Baru Masuk")
                if (!channelLabel.isNullOrBlank()) append(" · $channelLabel")
            }
        }

        val body = notificationBody?.takeIf { it.isNotBlank() } ?: when (category) {
            PushAlertCategory.LOW_STOCK -> buildString {
                if (sku != null) append("SKU $sku ")
                if (available != null && threshold != null) {
                    append("tersisa $available unit (batas ≤ $threshold). Segera jadwalkan restock.")
                } else if (available != null) {
                    append("tersisa $available unit. Periksa ketersediaan gudang.")
                } else {
                    append("mencapai batas stok minimum. Segera tinjau inventaris.")
                }
            }
            PushAlertCategory.NEW_ORDER -> buildString {
                if (orderExternalId != null) append("#$orderExternalId ")
                if (buyer != null) append("dari $buyer ")
                if (totalIdr != null && totalIdr > 0) append("senilai ${rupiah(totalIdr)}. ")
                append("Siap diproses sekarang.")
            }
        }

        val record = PushNotificationRecord(
            id = "fcm_${System.nanoTime()}",
            category = category,
            title = title,
            body = body,
            receivedAt = System.currentTimeMillis(),
            source = source,
            sku = sku,
            orderExternalId = orderExternalId,
            channelLabel = channelLabel,
            unread = true,
        )

        recordAndNotify(appContext, record)
        return record
    }

    fun notifyOrderArrivalRealtime(
        context: Context,
        newOrders: List<Order>,
        storesById: Map<String, Store>,
    ) {
        if (newOrders.isEmpty()) return
        val appContext = context.applicationContext
        ensureLoaded(appContext)
        if (!_uiState.value.newOrderTopicEnabled) return

        val first = newOrders.first()
        val channelLabel = storesById[first.storeId]?.channel?.label ?: "Marketplace"
        val title = if (newOrders.size == 1) {
            "Pesanan Baru · $channelLabel"
        } else {
            "${newOrders.size} Pesanan Baru Masuk"
        }
        val body = if (newOrders.size == 1) {
            "#${first.externalId} dari ${first.buyer} (${rupiah(first.total)}). Ketuk untuk memproses pesanan."
        } else {
            val totalSum = newOrders.sumOf { it.total }
            "Terbaru #${first.externalId} (${first.buyer}) & ${newOrders.size - 1} lainnya · Total ${rupiah(totalSum)}."
        }

        val record = PushNotificationRecord(
            id = "ord_${System.nanoTime()}",
            category = PushAlertCategory.NEW_ORDER,
            title = title,
            body = body,
            receivedAt = System.currentTimeMillis(),
            source = PushSource.REALTIME_MONITOR,
            orderExternalId = first.externalId,
            channelLabel = channelLabel,
            unread = true,
        )
        recordAndNotify(appContext, record)
    }

    fun notifyLowStockRealtime(
        context: Context,
        productName: String,
        sku: String,
        available: Int,
        threshold: Int,
        postSystemNotification: Boolean = true,
    ) {
        val appContext = context.applicationContext
        ensureLoaded(appContext)
        if (!_uiState.value.lowStockTopicEnabled) return

        val record = PushNotificationRecord(
            id = "stk_${System.nanoTime()}",
            category = PushAlertCategory.LOW_STOCK,
            title = "Stok Menipis: $productName",
            body = "SKU $sku tersisa $available unit (batas ≤ $threshold). Segera lakukan restock.",
            receivedAt = System.currentTimeMillis(),
            source = PushSource.REALTIME_MONITOR,
            sku = sku,
            unread = true,
        )
        recordAndNotify(appContext, record, postSystemNotification = postSystemNotification)
    }

    private fun recordAndNotify(
        appContext: Context,
        record: PushNotificationRecord,
        postSystemNotification: Boolean = true,
    ) {
        _uiState.update { state ->
            val updated = (listOf(record) + state.history).take(MAX_HISTORY)
            saveHistory(appContext, updated)
            state.copy(history = updated)
        }
        _liveEvents.tryEmit(record)

        if (postSystemNotification) {
            StockAlertNotifier.showPushAlertNotification(
                context = appContext,
                isLowStock = record.category == PushAlertCategory.LOW_STOCK,
                notificationKey = record.sku ?: record.orderExternalId ?: record.id,
                title = record.title,
                body = record.body,
                sku = record.sku,
            )
        }
    }

    fun markAllRead(context: Context) {
        val appContext = context.applicationContext
        ensureLoaded(appContext)
        _uiState.update { state ->
            val updated = state.history.map { it.copy(unread = false) }
            saveHistory(appContext, updated)
            state.copy(history = updated)
        }
    }

    fun markRead(context: Context, recordId: String) {
        val appContext = context.applicationContext
        ensureLoaded(appContext)
        _uiState.update { state ->
            val updated = state.history.map { if (it.id == recordId) it.copy(unread = false) else it }
            saveHistory(appContext, updated)
            state.copy(history = updated)
        }
    }

    fun clearHistory(context: Context) {
        val appContext = context.applicationContext
        ensureLoaded(appContext)
        _uiState.update { state ->
            saveHistory(appContext, emptyList())
            state.copy(history = emptyList())
        }
    }

    private fun loadFromPrefs(appContext: Context) {
        val prefs = appContext.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
        val token = prefs.getString(KEY_TOKEN, null)
        val syncAt = prefs.getLong(KEY_TOKEN_SYNC_AT, 0L).takeIf { it > 0L }
        val lowStockEnabled = prefs.getBoolean(KEY_TOPIC_LOW_STOCK, true)
        val newOrderEnabled = prefs.getBoolean(KEY_TOPIC_NEW_ORDER, true)
        val history = parseHistory(prefs.getString(KEY_HISTORY_JSON, null))
        _uiState.value = FcmPushUiState(
            status = if (token != null) FcmConnectionStatus.CONNECTED else FcmConnectionStatus.INITIALIZING,
            fcmToken = token,
            lowStockTopicEnabled = lowStockEnabled,
            newOrderTopicEnabled = newOrderEnabled,
            lastTokenSyncAt = syncAt,
            statusDetail = if (token != null) {
                "Terhubung ke Firebase Cloud Messaging"
            } else {
                "Menyiapkan Firebase Cloud Messaging..."
            },
            history = history,
        )
    }

    private fun saveHistory(appContext: Context, items: List<PushNotificationRecord>) {
        val arr = JSONArray()
        items.forEach { rec ->
            arr.put(
                JSONObject().apply {
                    put("id", rec.id)
                    put("category", rec.category.name)
                    put("title", rec.title)
                    put("body", rec.body)
                    put("receivedAt", rec.receivedAt)
                    put("source", rec.source.name)
                    if (rec.sku != null) put("sku", rec.sku)
                    if (rec.orderExternalId != null) put("orderExternalId", rec.orderExternalId)
                    if (rec.channelLabel != null) put("channelLabel", rec.channelLabel)
                    put("unread", rec.unread)
                }
            )
        }
        appContext.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit()
            .putString(KEY_HISTORY_JSON, arr.toString())
            .apply()
    }

    private fun parseHistory(raw: String?): List<PushNotificationRecord> {
        if (raw.isNullOrBlank()) return emptyList()
        return runCatching {
            val arr = JSONArray(raw)
            buildList {
                for (i in 0 until arr.length()) {
                    val obj = arr.optJSONObject(i) ?: continue
                    val category = runCatching {
                        PushAlertCategory.valueOf(obj.optString("category"))
                    }.getOrDefault(PushAlertCategory.NEW_ORDER)
                    val source = runCatching {
                        PushSource.valueOf(obj.optString("source"))
                    }.getOrDefault(PushSource.FCM_CLOUD)
                    add(
                        PushNotificationRecord(
                            id = obj.optString("id"),
                            category = category,
                            title = obj.optString("title"),
                            body = obj.optString("body"),
                            receivedAt = obj.optLong("receivedAt"),
                            source = source,
                            sku = obj.optString("sku").takeIf { it.isNotBlank() },
                            orderExternalId = obj.optString("orderExternalId").takeIf { it.isNotBlank() },
                            channelLabel = obj.optString("channelLabel").takeIf { it.isNotBlank() },
                            unread = obj.optBoolean("unread", false),
                        )
                    )
                }
            }
        }.getOrDefault(emptyList())
    }
}
