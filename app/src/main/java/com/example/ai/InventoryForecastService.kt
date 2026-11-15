package com.example.ai

import android.util.Log
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.example.data.ErpStore
import com.example.data.Product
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
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import kotlinx.coroutines.withTimeout
import org.json.JSONObject
import kotlin.math.ceil
import kotlin.math.roundToInt

private const val TAG = "InventoryForecast"

data class InventoryForecastResult(
    val generatedAt: Long,
    val headline: String,
    val velocitySummary: String,
    val predictedDailyRate: Double,
    val historical30dSold: Int,
    val currentAvailable: Int,
    val lowStockThreshold: Int,
    val daysUntilReorderPoint: Int,
    val suggestedRestockDateLabel: String,
    val stockoutDateLabel: String,
    val suggestedRestockQty: Int,
    val confidenceLabel: String,
    val actionSteps: List<String>,
    val forecastDatesMs: List<Long>,
    val projectedWithoutRestock: List<Int>,
    val projectedWithRestock: List<Int>,
)

sealed interface InventoryForecastUiState {
    data object Idle : InventoryForecastUiState
    data object Loading : InventoryForecastUiState
    data class Success(val data: InventoryForecastResult) : InventoryForecastUiState
    data class Error(val message: String) : InventoryForecastUiState
}

object InventoryForecastService {

    private val forecastDateFmt = SimpleDateFormat("dd MMM yyyy", Locale.forLanguageTag("id-ID"))

    private val forecastSchema = Schema.obj(
        properties = mapOf(
            "headline" to Schema.string(description = "Judul singkat urgensi restock, misal 'Restock Disarankan dalam 5 Hari' atau 'Stok Cukup 24 Hari ke Depan'."),
            "velocitySummary" to Schema.string(description = "Ringkasan 2 kalimat tentang kecepatan penjualan harian (sales velocity) dan tren naik/turun 30 hari terakhir."),
            "predictedDailyRate" to Schema.double(description = "Estimasi laju penjualan harian ke depan (unit per hari, misal 1.4 atau 2.8)."),
            "daysUntilReorderPoint" to Schema.integer(description = "Jumlah hari dari sekarang (0 sampai 30) kapan sebaiknya melakukan restock sebelum stok menyentuh batas aman."),
            "suggestedRestockQty" to Schema.integer(description = "Jumlah unit restock optimal yang disarankan untuk menutup kebutuhan ~30 hari plus buffer aman."),
            "confidenceLabel" to Schema.enumeration(
                values = listOf("Tinggi", "Sedang", "Rendah"),
                description = "Tingkat keyakinan prediksi berdasarkan konsistensi data penjualan."
            ),
            "actionSteps" to Schema.array(
                items = Schema.string(),
                description = "2 sampai 4 langkah taktis pengadaan / distribusi gudang untuk SKU ini dalam Bahasa Indonesia."
            ),
        )
    )

    private val model by lazy {
        Firebase.ai.generativeModel(
            modelName = "gemini-3.8-flash",
            generationConfig = generationConfig {
                responseMimeType = "application/json"
                responseSchema = forecastSchema
            }
        )
    }

    suspend fun forecast(store: ErpStore, product: Product): InventoryForecastResult {
        val state = store.state
        val now = System.currentTimeMillis()
        val history = store.stockHistory30Days(product.sku, now)
        val summary = store.stockOf(product.sku)
        val totalSold30d = history.sumOf { it.soldUnits }

        val prompt = buildPrompt(store, product, summary.available, summary.reserved, totalSold30d, history)
        val response = try {
            withTimeout(60_000L) {
                model.generateContent(prompt)
            }
        } catch (e: TimeoutCancellationException) {
            Log.e(TAG, "Inventory forecasting timed out", e)
            throw IllegalStateException("Peramalan inventaris Gemini melewati batas waktu 60 detik. Silakan coba lagi.", e)
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            Log.e(TAG, "Inventory forecasting failed", e)
            throw IllegalStateException(e.localizedMessage ?: "Gagal menghasilkan Inventory Forecasting via Gemini.", e)
        }

        val jsonText = response.text ?: throw IllegalStateException("Gemini mengembalikan respons kosong.")
        return parseResult(
            jsonText = jsonText,
            now = now,
            currentAvailable = summary.available,
            lowStockThreshold = state.lowStockThreshold,
            historical30dSold = totalSold30d,
        )
    }

    private fun buildPrompt(
        store: ErpStore,
        product: Product,
        available: Int,
        reserved: Int,
        totalSold30d: Int,
        history: List<com.example.data.DailyStockPoint>,
    ): String {
        val last7Sold = history.takeLast(7).sumOf { it.soldUnits }
        val prior23Sold = (totalSold30d - last7Sold).coerceAtLeast(0)
        val avg30 = totalSold30d / 30.0
        val avg7 = last7Sold / 7.0
        val threshold = store.state.lowStockThreshold

        val warehouseBreakdown = store.state.warehouses.joinToString(", ") { w ->
            val row = store.state.stock.firstOrNull { it.sku == product.sku && it.warehouseId == w.id }
            val avail = maxOf(0, (row?.onHand ?: 0) - (row?.reserved ?: 0))
            "${w.name}=${avail} tersedia"
        }

        val recentDailySeries = history.takeLast(14).joinToString(", ") { pt ->
            "stok=${pt.onHand}/keluar=${pt.soldUnits}"
        }

        return buildString {
            appendLine("Anda adalah perencana rantai pasok & permintaan inventaris untuk Drack Omni. Analisis kecepatan penjualan (sales velocity) dan tentukan proyeksi tanggal restock optimal.")
            appendLine("Gunakan Bahasa Indonesia yang jelas, analitis, dan praktis.")
            appendLine()
            appendLine("Data SKU:")
            appendLine("- SKU: ${product.sku} (${product.name}, Kategori: ${product.category})")
            appendLine("- Harga modal (HPP): Rp${product.cost} | Harga jual: Rp${product.price}")
            appendLine("- Stok tersedia saat ini: $available unit (dipesan: $reserved unit)")
            appendLine("- Batas stok aman (low-stock threshold): $threshold unit")
            appendLine("- Distribusi gudang: $warehouseBreakdown")
            appendLine("- Total terjual 30 hari terakhir: $totalSold30d unit (rata-rata ${String.format(Locale.US, "%.2f", avg30)} unit/hari)")
            appendLine("- Total terjual 7 hari terakhir: $last7Sold unit (rata-rata ${String.format(Locale.US, "%.2f", avg7)} unit/hari; 23 hari sebelumnya: $prior23Sold unit)")
            appendLine("- Jejak 14 hari terakhir: $recentDailySeries")
            appendLine()
            appendLine("Instruksi:")
            appendLine("1. Perhitungkan apakah kecepatan penjualan 7 hari terakhir lebih cepat atau lebih lambat dibanding rata-rata 30 hari.")
            appendLine("2. Berikan predictedDailyRate yang realistis (> 0, minimal 0.1 bila ada aktivitas) untuk 30 hari ke depan.")
            appendLine("3. Tentukan daysUntilReorderPoint (0..30): berapa hari dari hari ini pesanan restock harus dilakukan dengan asumsi lead-time supplier ~3 hari agar stok tidak menembus batas aman ($threshold unit).")
            appendLine("4. Berikan suggestedRestockQty yang logis (kelipatan rapi 5 atau 10 unit) dan 2-4 actionSteps konkret.")
        }
    }

    private fun parseResult(
        jsonText: String,
        now: Long,
        currentAvailable: Int,
        lowStockThreshold: Int,
        historical30dSold: Int,
    ): InventoryForecastResult {
        val root = JSONObject(jsonText)
        val rawRate = root.optDouble("predictedDailyRate", (historical30dSold / 30.0).coerceAtLeast(0.2))
        val dailyRate = if (rawRate.isNaN() || rawRate <= 0.0) {
            (historical30dSold / 30.0).coerceAtLeast(0.2)
        } else {
            rawRate.coerceIn(0.1, 500.0)
        }

        val fallbackDaysToSafe = if (currentAvailable <= lowStockThreshold) 0
        else ((currentAvailable - lowStockThreshold) / dailyRate).toInt().coerceIn(0, 30)

        val reorderDays = root.optInt("daysUntilReorderPoint", fallbackDaysToSafe).coerceIn(0, 30)
        val suggestedQty = root.optInt(
            "suggestedRestockQty",
            maxOf(lowStockThreshold * 2, ceil(dailyRate * 30.0).toInt() + lowStockThreshold - currentAvailable)
        ).coerceAtLeast(5)

        val dayMs = 24L * 3600 * 1000
        val forecastDates = (0..30).map { offset -> now + offset * dayMs }

        val withoutRestock = (0..30).map { day ->
            maxOf(0, (currentAvailable - dailyRate * day).roundToInt())
        }
        val withRestock = (0..30).map { day ->
            val burned = dailyRate * day
            val added = if (day >= reorderDays) suggestedQty else 0
            maxOf(0, (currentAvailable + added - burned).roundToInt())
        }

        val stockoutDayOffset = ceil(currentAvailable / dailyRate).toInt().coerceAtLeast(0)
        val stockoutLabel = when {
            currentAvailable <= 0 -> "Sudah habis"
            stockoutDayOffset > 45 -> "> 45 hari lagi"
            else -> forecastDateFmt.format(Date(now + stockoutDayOffset * dayMs))
        }
        val restockDateLabel = if (reorderDays == 0) {
            "Hari ini (${forecastDateFmt.format(Date(now))})"
        } else {
            forecastDateFmt.format(Date(now + reorderDays * dayMs))
        }

        val stepsArr = root.optJSONArray("actionSteps")
        val steps = buildList {
            if (stepsArr != null) {
                for (i in 0 until stepsArr.length()) {
                    val s = stepsArr.optString(i).trim()
                    if (s.isNotBlank()) add(s)
                }
            }
        }

        return InventoryForecastResult(
            generatedAt = now,
            headline = root.optString("headline").ifBlank {
                if (reorderDays <= 3) "Segera Jadwalkan Restock" else "Jadwal Restock dalam $reorderDays Hari"
            },
            velocitySummary = root.optString("velocitySummary").ifBlank {
                "Kecepatan penjualan diperkirakan ${String.format(Locale.US, "%.1f", dailyRate)} unit/hari berdasarkan data 30 hari terakhir."
            },
            predictedDailyRate = dailyRate,
            historical30dSold = historical30dSold,
            currentAvailable = currentAvailable,
            lowStockThreshold = lowStockThreshold,
            daysUntilReorderPoint = reorderDays,
            suggestedRestockDateLabel = restockDateLabel,
            stockoutDateLabel = stockoutLabel,
            suggestedRestockQty = suggestedQty,
            confidenceLabel = root.optString("confidenceLabel").ifBlank { "Sedang" },
            actionSteps = steps,
            forecastDatesMs = forecastDates,
            projectedWithoutRestock = withoutRestock,
            projectedWithRestock = withRestock,
        )
    }
}

class InventoryForecastViewModel : ViewModel() {
    private val _statesBySku = MutableStateFlow<Map<String, InventoryForecastUiState>>(emptyMap())
    val statesBySku: StateFlow<Map<String, InventoryForecastUiState>> = _statesBySku.asStateFlow()

    fun generateForecast(store: ErpStore, product: Product) {
        val sku = product.sku
        if (_statesBySku.value[sku] is InventoryForecastUiState.Loading) return
        viewModelScope.launch {
            _statesBySku.update { it + (sku to InventoryForecastUiState.Loading) }
            try {
                val result = InventoryForecastService.forecast(store, product)
                _statesBySku.update { it + (sku to InventoryForecastUiState.Success(result)) }
            } catch (e: CancellationException) {
                throw e
            } catch (e: Exception) {
                Log.e(TAG, "Failed to generate inventory forecast", e)
                _statesBySku.update {
                    it + (sku to InventoryForecastUiState.Error(
                        e.localizedMessage ?: "Gagal memuat peramalan stok via Gemini."
                    ))
                }
            }
        }
    }
}
