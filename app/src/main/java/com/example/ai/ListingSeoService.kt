package com.example.ai

import android.util.Log
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.example.data.Channel
import com.example.data.ErpStore
import com.example.data.Product
import com.google.firebase.Firebase
import com.google.firebase.ai.ai
import com.google.firebase.ai.type.Schema
import com.google.firebase.ai.type.generationConfig
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.TimeoutCancellationException
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import kotlinx.coroutines.withTimeout
import org.json.JSONObject

private const val TAG = "ListingSeoService"

enum class ListingSeoTone(val label: String, val instruction: String) {
    CONVERSION("Konversi Tinggi", "Fokus pada manfaat utama, urgensi pembelian, kepercayaan kualitas, dan ajakan beli yang kuat."),
    SPECIFICATION("Detail & Spesifikasi", "Tekankan detail material, ukuran, kompatibilitas, cara pemakaian, dan kejelasan spesifikasi teknis."),
    TIKTOK_HOOK("Ringkas & Hook", "Gunakan pembuka kalimat yang menarik perhatian cepat, poin ringkas padat, dan cocok untuk pembeli impulse."),
}

enum class ListingSeoTarget(val label: String, val channel: Channel?) {
    UNIVERSAL("Semua Channel", null),
    SHOPEE("Shopee", Channel.SHOPEE),
    TOKOPEDIA("Tokopedia", Channel.TOKOPEDIA),
    TIKTOK("TikTok Shop", Channel.TIKTOK),
}

data class ListingSeoResult(
    val generatedAt: Long,
    val targetLabel: String,
    val toneLabel: String,
    val primaryTitle: String,
    val alternateTitles: List<String>,
    val seoDescription: String,
    val searchKeywords: List<String>,
    val seoRationale: String,
)

sealed interface ListingSeoUiState {
    data object Idle : ListingSeoUiState
    data object Loading : ListingSeoUiState
    data class Success(val data: ListingSeoResult) : ListingSeoUiState
    data class Error(val message: String) : ListingSeoUiState
}

object ListingSeoService {

    private val seoSchema = Schema.obj(
        properties = mapOf(
            "primaryTitle" to Schema.string(description = "Judul produk SEO paling optimal (60-100 karakter, kata kunci utama di depan, tanpa spam simbol)."),
            "alternateTitles" to Schema.array(
                items = Schema.string(),
                description = "2 alternatif variasi judul SEO dengan sudut pandang kata kunci berbeda."
            ),
            "seoDescription" to Schema.string(description = "Deskripsi listing marketplace lengkap dan mudah dipindai: paragraf pembuka hook, poin keunggulan, spesifikasi/material, panduan pengiriman, dan CTA."),
            "searchKeywords" to Schema.array(
                items = Schema.string(),
                description = "5 sampai 8 kata kunci pencarian marketplace bervolume tinggi dalam Bahasa Indonesia."
            ),
            "seoRationale" to Schema.string(description = "Penjelasan singkat 1-2 kalimat mengapa struktur judul dan kata kunci ini meningkatkan peringkat pencarian & CTR."),
        )
    )

    private val model by lazy {
        Firebase.ai.generativeModel(
            modelName = "gemini-3.8-flash",
            generationConfig = generationConfig {
                responseMimeType = "application/json"
                responseSchema = seoSchema
            }
        )
    }

    suspend fun generateListingCopy(
        store: ErpStore,
        product: Product,
        target: ListingSeoTarget,
        tone: ListingSeoTone,
        highlights: String,
    ): ListingSeoResult {
        val prompt = buildPrompt(store, product, target, tone, highlights)
        val response = try {
            withTimeout(60_000L) {
                model.generateContent(prompt)
            }
        } catch (e: TimeoutCancellationException) {
            Log.e(TAG, "SEO generation timed out", e)
            throw IllegalStateException("Pembuatan listing SEO Gemini melewati batas waktu 60 detik. Silakan coba lagi.", e)
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            Log.e(TAG, "SEO generation failed", e)
            throw IllegalStateException(e.localizedMessage ?: "Gagal membuat judul & deskripsi SEO via Gemini.", e)
        }

        val jsonText = response.text ?: throw IllegalStateException("Gemini mengembalikan respons kosong.")
        return parseResult(jsonText, target, tone, product)
    }

    private fun buildPrompt(
        store: ErpStore,
        product: Product,
        target: ListingSeoTarget,
        tone: ListingSeoTone,
        highlights: String,
    ): String {
        val state = store.state
        val summary = store.stockOf(product.sku)
        val warehouseCities = state.stock
            .filter { it.sku == product.sku && it.onHand > it.reserved }
            .mapNotNull { row -> state.warehouses.firstOrNull { it.id == row.warehouseId }?.city }
            .distinct()
            .ifEmpty { state.warehouses.map { it.city }.distinct() }
        val existingListings = state.listings
            .filter { it.sku == product.sku }
            .joinToString("\n") { l ->
                val ch = state.stores.firstOrNull { it.id == l.storeId }?.channel?.label ?: "Store"
                "- [$ch] ${l.title}"
            }

        val channelGuideline = when (target) {
            ListingSeoTarget.SHOPEE -> "Optimalkan untuk algoritma pencarian Shopee (kata kunci inti di 35 karakter pertama, panjang judul 70-100 karakter, bebas emoji berlebihan)."
            ListingSeoTarget.TOKOPEDIA -> "Optimalkan untuk Tokopedia SEO (struktur [Jenis Produk] + [Merek/Seri] + [Varian/Material] + [Keunggulan Utama], maks 70-95 karakter)."
            ListingSeoTarget.TIKTOK -> "Optimalkan untuk TikTok Shop (singkat jelas 55-80 karakter agar tidak terpotong di feed video, langsung menonjolkan value produk)."
            ListingSeoTarget.UNIVERSAL -> "Optimalkan agar kompatibel di Shopee, Tokopedia, dan TikTok Shop sekaligus (65-95 karakter)."
        }

        return buildString {
            appendLine("Anda adalah spesialis SEO & copywriting e-commerce Indonesia untuk Drack Omni.")
            appendLine("Buat judul dan deskripsi listing baru yang ramah SEO, alami dibaca pembeli, dan berkonversi tinggi dalam Bahasa Indonesia.")
            appendLine()
            appendLine("Data produk:")
            appendLine("- SKU: ${product.sku}")
            appendLine("- Nama produk: ${product.name}")
            appendLine("- Kategori: ${product.category}")
            appendLine("- Harga jual: Rp${product.price}")
            appendLine("- Stok tersedia siap kirim: ${summary.available} unit dari kota gudang: ${warehouseCities.joinToString(", ")}")
            if (highlights.isNotBlank()) {
                appendLine("- Keunggulan / kata kunci tambahan dari seller: ${highlights.trim()}")
            }
            if (existingListings.isNotBlank()) {
                appendLine("- Judul listing yang sudah ada saat ini (buat versi baru yang lebih teroptimasi dan tidak identik):")
                appendLine(existingListings)
            }
            appendLine()
            appendLine("Target & Gaya Penulisan:")
            appendLine("- Target marketplace: ${target.label} -> $channelGuideline")
            appendLine("- Gaya bahasa: ${tone.label} -> ${tone.instruction}")
            appendLine("- Format deskripsi gunakan baris baru (\\n) dan poin strip (-) yang rapi agar siap langsung ditempel ke marketplace.")
        }
    }

    private fun parseResult(
        jsonText: String,
        target: ListingSeoTarget,
        tone: ListingSeoTone,
        product: Product,
    ): ListingSeoResult {
        val root = JSONObject(jsonText)
        val primaryTitle = root.optString("primaryTitle").trim().ifBlank { product.name }
        val altArr = root.optJSONArray("alternateTitles")
        val alternates = buildList {
            if (altArr != null) {
                for (i in 0 until altArr.length()) {
                    val t = altArr.optString(i).trim()
                    if (t.isNotBlank() && !t.equals(primaryTitle, ignoreCase = true)) add(t)
                }
            }
        }.distinct().take(3)

        val kwArr = root.optJSONArray("searchKeywords")
        val keywords = buildList {
            if (kwArr != null) {
                for (i in 0 until kwArr.length()) {
                    val k = kwArr.optString(i).trim()
                    if (k.isNotBlank()) add(k)
                }
            }
        }.distinct().take(8)

        return ListingSeoResult(
            generatedAt = System.currentTimeMillis(),
            targetLabel = target.label,
            toneLabel = tone.label,
            primaryTitle = primaryTitle,
            alternateTitles = alternates,
            seoDescription = root.optString("seoDescription").trim(),
            searchKeywords = keywords,
            seoRationale = root.optString("seoRationale").trim(),
        )
    }
}

class ListingSeoViewModel : ViewModel() {
    private val _statesBySku = MutableStateFlow<Map<String, ListingSeoUiState>>(emptyMap())
    val statesBySku: StateFlow<Map<String, ListingSeoUiState>> = _statesBySku.asStateFlow()

    fun generate(
        store: ErpStore,
        product: Product,
        target: ListingSeoTarget,
        tone: ListingSeoTone,
        highlights: String,
    ) {
        val sku = product.sku
        if (_statesBySku.value[sku] is ListingSeoUiState.Loading) return
        viewModelScope.launch {
            _statesBySku.update { it + (sku to ListingSeoUiState.Loading) }
            try {
                val result = ListingSeoService.generateListingCopy(store, product, target, tone, highlights)
                _statesBySku.update { it + (sku to ListingSeoUiState.Success(result)) }
            } catch (e: CancellationException) {
                throw e
            } catch (e: Exception) {
                Log.e(TAG, "Failed to generate listing SEO", e)
                _statesBySku.update {
                    it + (sku to ListingSeoUiState.Error(e.localizedMessage ?: "Gagal membuat SEO listing via Gemini."))
                }
            }
        }
    }
}
