package com.example.ai

import android.util.Log
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.example.data.ErpStore
import com.example.data.Order
import com.example.data.OrderStatus
import com.google.firebase.Firebase
import com.google.firebase.ai.ai
import com.google.firebase.ai.type.Schema
import com.google.firebase.ai.type.generationConfig
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.TimeoutCancellationException
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.launch
import kotlinx.coroutines.withTimeout
import org.json.JSONObject

private const val TAG = "OrderInsights"

data class PatternHighlight(
    val title: String,
    val detail: String,
    val metricBadge: String,
)

data class PickingWave(
    val sequenceNumber: Int,
    val waveTitle: String,
    val warehouseName: String,
    val courierFocus: String,
    val strategyReason: String,
    val skuPickSummary: List<String>,
    val orderIds: List<String>,
)

data class OrderInsightsResult(
    val generatedAt: Long,
    val headline: String,
    val patternSummary: String,
    val estimatedTimeSaved: String,
    val highlights: List<PatternHighlight>,
    val pickingWaves: List<PickingWave>,
    val packingTips: List<String>,
    val analyzedOrderCount: Int,
)

sealed interface OrderInsightsUiState {
    data object Idle : OrderInsightsUiState
    data object Loading : OrderInsightsUiState
    data class Success(val data: OrderInsightsResult) : OrderInsightsUiState
    data class Error(val message: String) : OrderInsightsUiState
}

object OrderInsightsService {

    private val insightsSchema = Schema.obj(
        properties = mapOf(
            "headline" to Schema.string(description = "Judul singkat Bahasa Indonesia untuk wawasan pola pesanan hari ini."),
            "patternSummary" to Schema.string(description = "Ringkasan 2-3 kalimat mengenai pola channel, kurir, SKU dominan, dan kondisi stok hari ini."),
            "estimatedTimeSaved" to Schema.string(description = "Estimasi penghematan waktu picking/packing, misalnya '~35 menit' atau '~40% lebih cepat'."),
            "highlights" to Schema.array(
                items = Schema.obj(
                    properties = mapOf(
                        "title" to Schema.string(description = "Judul pola singkat."),
                        "detail" to Schema.string(description = "Penjelasan singkat dampak ke operasional."),
                        "metricBadge" to Schema.string(description = "Angka/label ringkas seperti '14 pesanan' atau 'SPX Express'."),
                    )
                ),
                description = "3 sampai 4 temuan pola utama dari pesanan saat ini."
            ),
            "pickingWaves" to Schema.array(
                items = Schema.obj(
                    properties = mapOf(
                        "sequenceNumber" to Schema.integer(description = "Urutan gelombang 1, 2, 3, dst."),
                        "waveTitle" to Schema.string(description = "Nama gelombang picking/packing yang jelas."),
                        "warehouseName" to Schema.string(description = "Nama gudang utama untuk gelombang ini."),
                        "courierFocus" to Schema.string(description = "Kurir prioritas untuk batch ini (misal 'J&T Express / SPX' atau 'GoSend Instan')."),
                        "strategyReason" to Schema.string(description = "Alasan mengapa gelombang ini ditempatkan di urutan ini."),
                        "skuPickSummary" to Schema.array(
                            items = Schema.string(),
                            description = "Daftar ringkas SKU & total unit yang harus diambil dari rak pada gelombang ini."
                        ),
                        "orderIds" to Schema.array(
                            items = Schema.string(),
                            description = "Daftar orderId persis dari input yang masuk ke gelombang ini."
                        ),
                    )
                ),
                description = "2 sampai 4 gelombang urutan picking & packing optimal untuk antrean aktif hari ini."
            ),
            "packingTips" to Schema.array(
                items = Schema.string(),
                description = "2 sampai 4 tips packing praktis berdasarkan catatan pembeli, bundling multi-item, atau risiko stok."
            ),
        )
    )

    private val models = LazyJsonModelPair(
        schema = insightsSchema,
        temperature = 0.25f,
        maxOutputTokens = 1600,
    )

    suspend fun analyze(store: ErpStore): OrderInsightsResult {
        val state = store.state
        val recentOrders = state.orders.take(120)
        val activeQueue = state.orders
            .filter { it.status == OrderStatus.TO_PROCESS || it.status == OrderStatus.READY_TO_SHIP }
            .sortedBy { it.createdAt }
            .take(25)

        val prompt = buildPrompt(store, recentOrders, activeQueue)
        val response = try {
            withTimeout(60_000L) {
                models.activeModel().generateContent(prompt)
            }
        } catch (e: TimeoutCancellationException) {
            Log.e(TAG, "Order insights timed out", e)
            throw IllegalStateException("Analisis Gemini melewati batas waktu 60 detik. Pastikan model Flash-Lite aktif & coba lagi.", e)
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            Log.e(TAG, "Order insights generation failed", e)
            throw IllegalStateException(e.localizedMessage ?: "Gagal menganalisis pola pesanan via Gemini.", e)
        }

        val jsonText = response.text ?: throw IllegalStateException("Gemini mengembalikan respons kosong.")
        return parseResult(jsonText, activeQueue, recentOrders.size)
    }

    private fun buildPrompt(
        store: ErpStore,
        recentOrders: List<Order>,
        activeQueue: List<Order>,
    ): String {
        val state = store.state
        val byChannel = recentOrders.groupingBy { store.storeOf(it)?.channel?.label ?: "Lainnya" }.eachCount()
        val byCourier = activeQueue.groupingBy { it.courier }.eachCount()
        val byWarehouse = activeQueue.groupingBy { order ->
            state.warehouses.firstOrNull { it.id == order.warehouseId }?.name ?: order.warehouseId
        }.eachCount()

        val topSkus = activeQueue
            .flatMap { it.items }
            .filter { it.sku != null }
            .groupBy { it.sku!! }
            .mapValues { (_, items) -> items.sumOf { it.qty } }
            .entries
            .sortedByDescending { it.value }
            .take(8)
            .joinToString(", ") { "${it.key}=${it.value}" }

        val timeFmt = SimpleDateFormat("dd/MM HH:mm", Locale.forLanguageTag("id-ID"))
        val queueLines = activeQueue.joinToString("\n") { o ->
            val whName = state.warehouses.firstOrNull { it.id == o.warehouseId }?.name ?: o.warehouseId
            val itemsDesc = o.items.joinToString("; ") { item ->
                val notePart = item.note?.let { "[$it]" } ?: ""
                "${item.sku ?: "UNMAPPED"} x${item.qty}$notePart"
            }
            "${o.id}|${o.externalId}|${o.status.label}|$whName|${o.courier}|${timeFmt.format(Date(o.createdAt))}|[$itemsDesc]"
        }

        return buildString {
            appendLine("Pakar logistik Drack Omni: analisis pola pesanan & susun 2-3 gelombang picking optimal (Bahasa Indonesia singkat).")
            appendLine("Ringkasan ${recentOrders.size} pesanan: channel=$byChannel | aktif=${activeQueue.size} | kurir=$byCourier | gudang=$byWarehouse | topSKU=$topSkus")
            appendLine("Aturan: gunakan orderId persis dari daftar di bawah; cakupi semua orderId aktif.")
            if (activeQueue.isEmpty()) {
                appendLine("Antrean aktif kosong; berikan ringkasan historis & saran persiapan.")
            } else {
                appendLine("Antrean aktif:")
                append(queueLines)
            }
        }
    }

    private fun parseResult(
        jsonText: String,
        activeQueue: List<Order>,
        analyzedCount: Int,
    ): OrderInsightsResult {
        val root = JSONObject(jsonText)
        val validOrderIds = activeQueue.map { it.id }.toSet()

        val highlightsArr = root.optJSONArray("highlights")
        val highlights = buildList {
            if (highlightsArr != null) {
                for (i in 0 until highlightsArr.length()) {
                    val h = highlightsArr.optJSONObject(i) ?: continue
                    add(
                        PatternHighlight(
                            title = h.optString("title"),
                            detail = h.optString("detail"),
                            metricBadge = h.optString("metricBadge"),
                        )
                    )
                }
            }
        }

        val wavesArr = root.optJSONArray("pickingWaves")
        val waves = buildList {
            if (wavesArr != null) {
                for (i in 0 until wavesArr.length()) {
                    val w = wavesArr.optJSONObject(i) ?: continue
                    val skusArr = w.optJSONArray("skuPickSummary")
                    val skus = buildList {
                        if (skusArr != null) {
                            for (j in 0 until skusArr.length()) add(skusArr.optString(j))
                        }
                    }
                    val idsArr = w.optJSONArray("orderIds")
                    val orderIds = buildList {
                        if (idsArr != null) {
                            for (j in 0 until idsArr.length()) {
                                val id = idsArr.optString(j)
                                if (id in validOrderIds) add(id)
                            }
                        }
                    }.distinct()

                    add(
                        PickingWave(
                            sequenceNumber = w.optInt("sequenceNumber", i + 1),
                            waveTitle = w.optString("waveTitle", "Gelombang ${i + 1}"),
                            warehouseName = w.optString("warehouseName", "Gudang Utama"),
                            courierFocus = w.optString("courierFocus", "Semua kurir"),
                            strategyReason = w.optString("strategyReason"),
                            skuPickSummary = skus,
                            orderIds = orderIds,
                        )
                    )
                }
            }
        }.sortedBy { it.sequenceNumber }

        val tipsArr = root.optJSONArray("packingTips")
        val tips = buildList {
            if (tipsArr != null) {
                for (i in 0 until tipsArr.length()) {
                    val tip = tipsArr.optString(i)
                    if (tip.isNotBlank()) add(tip)
                }
            }
        }

        return OrderInsightsResult(
            generatedAt = System.currentTimeMillis(),
            headline = root.optString("headline").ifBlank { "Analisis Pola Pesanan Hari Ini" },
            patternSummary = root.optString("patternSummary"),
            estimatedTimeSaved = root.optString("estimatedTimeSaved").ifBlank { "Teroptimasi" },
            highlights = highlights,
            pickingWaves = waves,
            packingTips = tips,
            analyzedOrderCount = analyzedCount,
        )
    }
}

class OrderInsightsViewModel : ViewModel() {
    private val _uiState = MutableStateFlow<OrderInsightsUiState>(OrderInsightsUiState.Idle)
    val uiState: StateFlow<OrderInsightsUiState> = _uiState.asStateFlow()

    fun generateInsights(store: ErpStore) {
        if (_uiState.value is OrderInsightsUiState.Loading) return
        viewModelScope.launch {
            _uiState.value = OrderInsightsUiState.Loading
            try {
                val result = OrderInsightsService.analyze(store)
                _uiState.value = OrderInsightsUiState.Success(result)
            } catch (e: CancellationException) {
                throw e
            } catch (e: Exception) {
                Log.e(TAG, "Failed to generate AI order insights", e)
                _uiState.value = OrderInsightsUiState.Error(
                    e.localizedMessage ?: "Gagal memuat AI Order Insights."
                )
            }
        }
    }
}
