package com.example.ai

import android.util.Log
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.example.data.ErpStore
import com.example.data.OrderStatus
import com.google.firebase.Firebase
import com.google.firebase.ai.ai
import com.google.firebase.ai.type.Schema
import com.google.firebase.ai.type.generationConfig
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.TimeoutCancellationException
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.launch
import kotlinx.coroutines.withTimeout
import org.json.JSONObject

private const val TAG = "PerfAnalytics"

data class MarginOpportunity(
    val title: String,
    val focusTarget: String,
    val currentMetric: String,
    val actionPlan: String,
    val expectedImpact: String,
)

data class SlowMovingSkuInsight(
    val sku: String,
    val productName: String,
    val availableUnits: Int,
    val soldLast30Days: Int,
    val tiedCapitalIdr: Long,
    val recommendation: String,
)

data class PerformanceAnalyticsResult(
    val generatedAt: Long,
    val executiveSummary: String,
    val overallMarginLabel: String,
    val potentialGainLabel: String,
    val marginOpportunities: List<MarginOpportunity>,
    val slowMovingItems: List<SlowMovingSkuInsight>,
    val totalRevenue30d: Long,
    val estimatedGrossProfit30d: Long,
)

sealed interface PerformanceAnalyticsUiState {
    data object Idle : PerformanceAnalyticsUiState
    data object Loading : PerformanceAnalyticsUiState
    data class Success(val data: PerformanceAnalyticsResult) : PerformanceAnalyticsUiState
    data class Error(val message: String) : PerformanceAnalyticsUiState
}

object PerformanceAnalyticsService {

    private val analyticsSchema = Schema.obj(
        properties = mapOf(
            "executiveSummary" to Schema.string(description = "Ringkasan eksekutif 2-3 kalimat mengenai kesehatan margin profit 30 hari dan perputaran stok."),
            "overallMarginLabel" to Schema.string(description = "Label singkat margin bersih/kotor saat ini, misal 'Margin Kotor 42%'."),
            "potentialGainLabel" to Schema.string(description = "Estimasi potensi peningkatan, misal '+4-6% potensi margin'."),
            "marginOpportunities" to Schema.array(
                items = Schema.obj(
                    properties = mapOf(
                        "title" to Schema.string(description = "Judul strategi peningkatan margin profit."),
                        "focusTarget" to Schema.string(description = "Nama SKU, kategori, atau channel toko yang disasar."),
                        "currentMetric" to Schema.string(description = "Metrik saat ini, misal 'Margin 29% · 18 terjual'."),
                        "actionPlan" to Schema.string(description = "Langkah konkret (penyesuaian harga, bundel, optimasi channel/fee)."),
                        "expectedImpact" to Schema.string(description = "Perkiraan dampak finansial atau margin."),
                    )
                ),
                description = "3 sampai 4 rekomendasi actionable untuk meningkatkan margin profit."
            ),
            "slowMovingSkus" to Schema.array(
                items = Schema.obj(
                    properties = mapOf(
                        "sku" to Schema.string(description = "Kode SKU persis seperti pada input."),
                        "recommendation" to Schema.string(description = "Saran spesifik (bundling promo, diskon bertahap, atau tunda restock) untuk membebaskan modal."),
                    )
                ),
                description = "2 sampai 4 SKU dengan perputaran lambat (stok tinggi dibanding penjualan 30 hari)."
            ),
        )
    )

    private val model by lazy {
        Firebase.ai.generativeModel(
            modelName = "gemini-3.8-flash",
            generationConfig = generationConfig {
                responseMimeType = "application/json"
                responseSchema = analyticsSchema
            }
        )
    }

    suspend fun analyze(store: ErpStore): PerformanceAnalyticsResult {
        val state = store.state
        val now = System.currentTimeMillis()
        val dayMs = 24L * 3600 * 1000
        val sales30 = state.orders.filter {
            it.createdAt >= now - 30L * dayMs &&
                it.status != OrderStatus.CANCELLED &&
                it.status != OrderStatus.UNPAID
        }

        val productBySku = state.products.associateBy { it.sku }
        val totalRevenue = sales30.sumOf { it.subtotal }
        val totalCogs = sales30.sumOf { o ->
            o.items.sumOf { item -> (item.sku?.let { productBySku[it]?.cost } ?: 0L) * item.qty }
        }
        val estimatedFees = sales30.sumOf { (it.subtotal * 0.08).toLong() }
        val grossProfit = totalRevenue - totalCogs - estimatedFees

        val soldQtyBySku = mutableMapOf<String, Int>()
        val revBySku = mutableMapOf<String, Long>()
        for (o in sales30) {
            for (item in o.items) {
                val sku = item.sku ?: continue
                soldQtyBySku[sku] = (soldQtyBySku[sku] ?: 0) + item.qty
                revBySku[sku] = (revBySku[sku] ?: 0L) + (item.price * item.qty)
            }
        }

        val skuMetrics = state.products.map { p ->
            val sold = soldQtyBySku[p.sku] ?: 0
            val rev = revBySku[p.sku] ?: 0L
            val avail = store.stockOf(p.sku).available
            val onHand = store.stockOf(p.sku).onHand
            val unitMarginPct = if (p.price > 0) ((p.price - p.cost) * 100.0 / p.price).toInt() else 0
            val tiedCapital = onHand.toLong() * p.cost
            SkuMetricRow(p.sku, p.name, p.category, p.cost, p.price, unitMarginPct, sold, rev, avail, onHand, tiedCapital)
        }

        val prompt = buildPrompt(store, sales30.size, totalRevenue, grossProfit, skuMetrics)
        val response = try {
            withTimeout(60_000L) {
                model.generateContent(prompt)
            }
        } catch (e: TimeoutCancellationException) {
            Log.e(TAG, "Performance analytics timed out", e)
            throw IllegalStateException("Analisis performa Gemini melewati batas waktu 60 detik. Silakan coba lagi.", e)
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            Log.e(TAG, "Performance analytics failed", e)
            throw IllegalStateException(e.localizedMessage ?: "Gagal menganalisis performa penjualan via Gemini.", e)
        }

        val jsonText = response.text ?: throw IllegalStateException("Gemini mengembalikan respons kosong.")
        return parseResult(jsonText, skuMetrics, totalRevenue, grossProfit)
    }

    private data class SkuMetricRow(
        val sku: String,
        val name: String,
        val category: String,
        val cost: Long,
        val price: Long,
        val unitMarginPct: Int,
        val sold30d: Int,
        val revenue30d: Long,
        val available: Int,
        val onHand: Int,
        val tiedCapital: Long,
    )

    private fun buildPrompt(
        store: ErpStore,
        orderCount: Int,
        totalRevenue: Long,
        grossProfit: Long,
        skuMetrics: List<SkuMetricRow>,
    ): String {
        val state = store.state
        val storeBreakdown = state.stores.joinToString("\n") { shop ->
            val now = System.currentTimeMillis()
            val since = now - 30L * 24 * 3600 * 1000
            val shopOrders = state.orders.filter {
                it.storeId == shop.id && it.createdAt >= since &&
                    it.status != OrderStatus.CANCELLED && it.status != OrderStatus.UNPAID
            }
            val rev = shopOrders.sumOf { it.subtotal }
            "- ${shop.name} (${shop.channel.label}): ${shopOrders.size} pesanan, omzet Rp$rev"
        }

        val skuLines = skuMetrics.joinToString("\n") { m ->
            val ratio = if (m.sold30d > 0) String.format(java.util.Locale.US, "%.1f bln stok", m.available.toDouble() / m.sold30d) else "0 terjual"
            "- ${m.sku} | ${m.name} (${m.category}) | HPP=Rp${m.cost} | Jual=Rp${m.price} | Margin=${m.unitMarginPct}% | Terjual30h=${m.sold30d} | Omzet30h=Rp${m.revenue30d} | StokTersedia=${m.available} | ModalTertahan=Rp${m.tiedCapital} ($ratio)"
        }

        return buildString {
            appendLine("Anda adalah analis keuangan & inventaris ritel e-commerce untuk Drack Omni. Analisis data penjualan 30 hari terakhir dan kondisi stok untuk menemukan peluang peningkatan margin profit dan SKU lambat bergerak (slow-moving).")
            appendLine("Gunakan Bahasa Indonesia yang ringkas, berbasis angka dari data input, dan actionable.")
            appendLine()
            appendLine("Ringkasan 30 hari:")
            appendLine("- Total pesanan valid: $orderCount")
            appendLine("- Total omzet: Rp$totalRevenue")
            appendLine("- Laba kotor estimasi (setelah HPP & ~8% biaya marketplace): Rp$grossProfit")
            appendLine("- Persentase stok push ke marketplace: ${state.stockPushPercent}%")
            appendLine()
            appendLine("Performa per toko:")
            appendLine(storeBreakdown)
            appendLine()
            appendLine("Data performa & inventaris per SKU:")
            appendLine(skuLines)
            appendLine()
            appendLine("Instruksi:")
            appendLine("1. Pada marginOpportunities, berikan 3-4 rekomendasi strategis (penyesuaian harga pada SKU margin tipis/laris, bundling margin tinggi, atau optimasi alokasi channel).")
            appendLine("2. Pada slowMovingSkus, identifikasi 2-4 SKU dengan kode SKU PERSIS dari daftar di atas yang memiliki rasio stok tersedia tinggi dibanding penjualan 30 hari atau modal tertahan besar, beserta saran taktis spesifik.")
        }
    }

    private fun parseResult(
        jsonText: String,
        skuMetrics: List<SkuMetricRow>,
        totalRevenue: Long,
        grossProfit: Long,
    ): PerformanceAnalyticsResult {
        val root = JSONObject(jsonText)
        val bySku = skuMetrics.associateBy { it.sku }

        val marginArr = root.optJSONArray("marginOpportunities")
        val opportunities = buildList {
            if (marginArr != null) {
                for (i in 0 until marginArr.length()) {
                    val o = marginArr.optJSONObject(i) ?: continue
                    add(
                        MarginOpportunity(
                            title = o.optString("title"),
                            focusTarget = o.optString("focusTarget"),
                            currentMetric = o.optString("currentMetric"),
                            actionPlan = o.optString("actionPlan"),
                            expectedImpact = o.optString("expectedImpact"),
                        )
                    )
                }
            }
        }

        val slowArr = root.optJSONArray("slowMovingSkus")
        val seenSkus = mutableSetOf<String>()
        val slowItems = buildList {
            if (slowArr != null) {
                for (i in 0 until slowArr.length()) {
                    val item = slowArr.optJSONObject(i) ?: continue
                    val sku = item.optString("sku")
                    val metric = bySku[sku] ?: continue
                    if (!seenSkus.add(sku)) continue
                    add(
                        SlowMovingSkuInsight(
                            sku = metric.sku,
                            productName = metric.name,
                            availableUnits = metric.available,
                            soldLast30Days = metric.sold30d,
                            tiedCapitalIdr = metric.tiedCapital,
                            recommendation = item.optString("recommendation"),
                        )
                    )
                }
            }
        }

        val actualMarginPct = if (totalRevenue > 0) (grossProfit * 100.0 / totalRevenue).toInt() else 0
        return PerformanceAnalyticsResult(
            generatedAt = System.currentTimeMillis(),
            executiveSummary = root.optString("executiveSummary").ifBlank { "Analisis performa penjualan 30 hari selesai." },
            overallMarginLabel = root.optString("overallMarginLabel").ifBlank { "Margin Kotor $actualMarginPct%" },
            potentialGainLabel = root.optString("potentialGainLabel").ifBlank { "Peluang Optimasi" },
            marginOpportunities = opportunities,
            slowMovingItems = slowItems,
            totalRevenue30d = totalRevenue,
            estimatedGrossProfit30d = grossProfit,
        )
    }
}

class PerformanceAnalyticsViewModel : ViewModel() {
    private val _uiState = MutableStateFlow<PerformanceAnalyticsUiState>(PerformanceAnalyticsUiState.Idle)
    val uiState: StateFlow<PerformanceAnalyticsUiState> = _uiState.asStateFlow()

    fun analyzePerformance(store: ErpStore) {
        if (_uiState.value is PerformanceAnalyticsUiState.Loading) return
        viewModelScope.launch {
            _uiState.value = PerformanceAnalyticsUiState.Loading
            try {
                val result = PerformanceAnalyticsService.analyze(store)
                _uiState.value = PerformanceAnalyticsUiState.Success(result)
            } catch (e: CancellationException) {
                throw e
            } catch (e: Exception) {
                Log.e(TAG, "Failed to analyze performance", e)
                _uiState.value = PerformanceAnalyticsUiState.Error(
                    e.localizedMessage ?: "Gagal memuat AI Performance Analytics."
                )
            }
        }
    }
}
