package com.example.ai

import android.util.Log
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.example.data.Channel
import com.example.data.ErpStore
import com.example.data.Listing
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

private const val TAG = "SkuMappingAgent"

enum class SkuMatchType(val label: String) {
    EXACT_MATCH("Cocok Persis"),
    VARIANT_MATCH("Cocok Varian"),
    BUNDLE_PRIMARY("Bundling / Paket"),
    REVIEW_NEEDED("Perlu Tinjau"),
}

data class SkuMappingSuggestion(
    val listingId: String,
    val listingTitle: String,
    val listingPrice: Long,
    val channel: Channel?,
    val storeName: String,
    val suggestedSku: String?,
    val suggestedProductName: String?,
    val matchType: SkuMatchType,
    val confidencePct: Int,
    val reason: String,
    val applied: Boolean = false,
)

data class SkuMappingRunLog(
    val id: String,
    val runAt: Long,
    val summary: String,
    val analyzedCount: Int,
    val autoMappedCount: Int,
    val reviewNeededCount: Int,
    val suggestions: List<SkuMappingSuggestion>,
)

sealed interface SkuMappingAgentUiState {
    data object Idle : SkuMappingAgentUiState
    data class Running(val phaseLabel: String) : SkuMappingAgentUiState
    data class Success(val log: SkuMappingRunLog) : SkuMappingAgentUiState
    data class Error(val message: String) : SkuMappingAgentUiState
}

object SkuMappingAgentService {

    private val mappingSchema = Schema.obj(
        properties = mapOf(
            "summary" to Schema.string(description = "Ringkasan singkat Bahasa Indonesia (1-2 kalimat) mengenai hasil analisis & kecocokan SKU."),
            "suggestions" to Schema.array(
                items = Schema.obj(
                    properties = mapOf(
                        "listingId" to Schema.string(description = "ID listing persis seperti pada daftar listing belum ter-mapping."),
                        "suggestedSku" to Schema.string(description = "Kode SKU master persis dari katalog produk yang paling cocok."),
                        "matchType" to Schema.enumeration(
                            values = listOf("EXACT_MATCH", "VARIANT_MATCH", "BUNDLE_PRIMARY", "REVIEW_NEEDED"),
                            description = "Jenis kecocokan antara judul listing dan SKU master."
                        ),
                        "confidencePct" to Schema.integer(description = "Tingkat kepercayaan kecocokan 0 sampai 100."),
                        "reason" to Schema.string(description = "Penjelasan singkat Bahasa Indonesia mengapa SKU tersebut dipilih atau perlu ditinjau."),
                    )
                ),
                description = "Daftar saran mapping untuk setiap listing belum ter-mapping."
            ),
        )
    )

    private val models = LazyJsonModelPair(
        schema = mappingSchema,
        temperature = 0.2f,
        maxOutputTokens = 1200,
    )

    suspend fun evaluateUnmappedListings(store: ErpStore): Pair<String, List<SkuMappingSuggestion>> {
        val state = store.state
        val unmapped = state.listings.filter { it.sku == null }
        if (unmapped.isEmpty()) {
            return "Semua listing marketplace saat ini sudah terhubung ke SKU master." to emptyList()
        }

        val prompt = buildPrompt(store, unmapped)
        val response = try {
            withTimeout(60_000L) {
                models.activeModel().generateContent(prompt)
            }
        } catch (e: TimeoutCancellationException) {
            Log.e(TAG, "SKU mapping inference timed out", e)
            throw IllegalStateException("AI Mapping Agent melewati batas waktu 60 detik. Pastikan model Flash-Lite aktif & coba lagi.", e)
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            Log.e(TAG, "SKU mapping inference failed", e)
            throw IllegalStateException(e.localizedMessage ?: "Gagal menghubungi Gemini AI Logic untuk Mapping SKU.", e)
        }

        val jsonText = response.text ?: throw IllegalStateException("Gemini mengembalikan respons kosong.")
        return parseSuggestions(jsonText, store, unmapped)
    }

    private fun buildPrompt(store: ErpStore, unmapped: List<Listing>): String {
        val state = store.state
        val catalogLines = state.products.joinToString("\n") { p ->
            val avail = store.stockOf(p.sku).available
            "- sku=${p.sku} | nama=${p.name} | kategori=${p.category} | jual=Rp${p.price} | stok=$avail"
        }
        val unmappedLines = unmapped.joinToString("\n") { l ->
            val shop = state.stores.firstOrNull { it.id == l.storeId }
            "- listingId=${l.id} | channel=${shop?.channel?.label ?: "Marketplace"} | toko=${shop?.name ?: l.storeId} | judul=\"${l.title}\" | harga=Rp${l.price} | stok_toko=${l.stock}"
        }

        return buildString {
            appendLine("Anda adalah AI Agent untuk Mapping SKU e-commerce Drack Omni.")
            appendLine("Tugas Anda: cocokkan setiap listing marketplace yang belum ter-mapping ke kode SKU master paling tepat dari katalog agar sinkronisasi stok berjalan akurat.")
            appendLine()
            appendLine("Aturan pencocokan:")
            appendLine("1. Gunakan kode sku PERSIS seperti di katalog produk.")
            appendLine("2. Jika judul listing sangat mirip nama produk dan harga wajar (selisih <15%), berikan matchType EXACT_MATCH atau VARIANT_MATCH dengan confidencePct >= 85.")
            appendLine("3. Jika listing berupa paket/bundling multi-produk (misal [BUNDLING] isi 2), petakan ke SKU komponen utama yang paling relevan dengan matchType BUNDLE_PRIMARY dan confidencePct 65-79 agar seller meninjau alokasi stok bundling.")
            appendLine("4. Berikan alasan singkat Bahasa Indonesia untuk setiap rekomendasi.")
            appendLine()
            appendLine("Katalog SKU Master:")
            appendLine(catalogLines)
            appendLine()
            appendLine("Daftar Listing Belum Ter-mapping:")
            append(unmappedLines)
        }
    }

    private fun parseSuggestions(
        jsonText: String,
        store: ErpStore,
        unmapped: List<Listing>,
    ): Pair<String, List<SkuMappingSuggestion>> {
        val root = JSONObject(jsonText)
        val summary = root.optString("summary").ifBlank {
            "Analisis ${unmapped.size} listing belum ter-mapping selesai."
        }
        val productBySku = store.state.products.associateBy { it.sku }
        val listingById = unmapped.associateBy { it.id }
        val storesById = store.state.stores.associateBy { it.id }

        val arr = root.optJSONArray("suggestions")
        val seenIds = mutableSetOf<String>()
        val suggestions = buildList {
            if (arr != null) {
                for (i in 0 until arr.length()) {
                    val o = arr.optJSONObject(i) ?: continue
                    val listingId = o.optString("listingId")
                    val listing = listingById[listingId] ?: continue
                    if (!seenIds.add(listingId)) continue
                    val rawSku = o.optString("suggestedSku").trim()
                    val matchedProduct = productBySku[rawSku]
                    val matchType = runCatching {
                        SkuMatchType.valueOf(o.optString("matchType", "REVIEW_NEEDED"))
                    }.getOrDefault(SkuMatchType.REVIEW_NEEDED)
                    val confidence = o.optInt("confidencePct", if (matchedProduct != null) 75 else 30).coerceIn(0, 100)
                    val shop = storesById[listing.storeId]
                    add(
                        SkuMappingSuggestion(
                            listingId = listing.id,
                            listingTitle = listing.title,
                            listingPrice = listing.price,
                            channel = shop?.channel,
                            storeName = shop?.name ?: "-",
                            suggestedSku = matchedProduct?.sku,
                            suggestedProductName = matchedProduct?.name,
                            matchType = if (matchedProduct == null) SkuMatchType.REVIEW_NEEDED else matchType,
                            confidencePct = if (matchedProduct == null) 0 else confidence,
                            reason = o.optString("reason").ifBlank { "Rekomendasi pencocokan berbasis judul dan harga." },
                            applied = false,
                        )
                    )
                }
            }
        }
        return summary to suggestions
    }
}

class SkuMappingAgentViewModel : ViewModel() {
    private val _uiState = MutableStateFlow<SkuMappingAgentUiState>(SkuMappingAgentUiState.Idle)
    val uiState: StateFlow<SkuMappingAgentUiState> = _uiState.asStateFlow()

    private val _autoApplyHighConfidence = MutableStateFlow(true)
    val autoApplyHighConfidence: StateFlow<Boolean> = _autoApplyHighConfidence.asStateFlow()

    private val _logs = MutableStateFlow<List<SkuMappingRunLog>>(emptyList())
    val logs: StateFlow<List<SkuMappingRunLog>> = _logs.asStateFlow()

    fun setAutoApplyHighConfidence(enabled: Boolean) {
        _autoApplyHighConfidence.value = enabled
    }

    fun runAgent(
        store: ErpStore,
        onCompleted: (SkuMappingRunLog) -> Unit = {},
    ) {
        if (_uiState.value is SkuMappingAgentUiState.Running) return
        viewModelScope.launch {
            try {
                _uiState.value = SkuMappingAgentUiState.Running("Memindai listing yang belum ter-mapping...")
                val unmapped = store.state.listings.filter { it.sku == null }
                if (unmapped.isEmpty()) {
                    val emptyLog = SkuMappingRunLog(
                        id = "mp_${System.nanoTime()}",
                        runAt = System.currentTimeMillis(),
                        summary = "Semua listing marketplace saat ini sudah terhubung ke SKU master dan tersinkron.",
                        analyzedCount = 0,
                        autoMappedCount = 0,
                        reviewNeededCount = 0,
                        suggestions = emptyList(),
                    )
                    _logs.value = (listOf(emptyLog) + _logs.value).take(15)
                    _uiState.value = SkuMappingAgentUiState.Success(emptyLog)
                    onCompleted(emptyLog)
                    return@launch
                }

                _uiState.value = SkuMappingAgentUiState.Running("AI Agent Gemini mencocokkan ${unmapped.size} listing ke katalog SKU...")
                val (summary, rawSuggestions) = SkuMappingAgentService.evaluateUnmappedListings(store)

                _uiState.value = SkuMappingAgentUiState.Running("Menerapkan mapping terpercaya & sinkronisasi stok...")
                val autoApply = _autoApplyHighConfidence.value
                val toApply = if (autoApply) {
                    rawSuggestions.mapNotNull { s ->
                        val sku = s.suggestedSku
                        if (sku != null && s.confidencePct >= 80 && s.matchType != SkuMatchType.REVIEW_NEEDED) {
                            s.listingId to sku
                        } else null
                    }.toMap()
                } else {
                    emptyMap()
                }

                if (toApply.isNotEmpty()) {
                    store.mapListingsBatch(toApply)
                }

                val finalSuggestions = rawSuggestions.map { s ->
                    s.copy(applied = s.listingId in toApply)
                }
                val autoCount = finalSuggestions.count { it.applied }
                val reviewCount = finalSuggestions.count { !it.applied }

                val log = SkuMappingRunLog(
                    id = "mp_${System.nanoTime()}",
                    runAt = System.currentTimeMillis(),
                    summary = summary,
                    analyzedCount = unmapped.size,
                    autoMappedCount = autoCount,
                    reviewNeededCount = reviewCount,
                    suggestions = finalSuggestions,
                )
                _logs.value = (listOf(log) + _logs.value).take(15)
                _uiState.value = SkuMappingAgentUiState.Success(log)
                onCompleted(log)
            } catch (e: CancellationException) {
                throw e
            } catch (e: Exception) {
                Log.e(TAG, "SKU Mapping agent failed", e)
                _uiState.value = SkuMappingAgentUiState.Error(
                    e.localizedMessage ?: "Gagal menjalankan AI Agent Mapping SKU."
                )
            }
        }
    }

    fun applySingleMapping(store: ErpStore, listingId: String, sku: String): Boolean {
        val ok = store.mapListingToSku(listingId, sku)
        if (!ok) return false
        val productName = store.state.products.firstOrNull { it.sku == sku }?.name
        _logs.value = _logs.value.map { log ->
            val updated = log.suggestions.map { s ->
                if (s.listingId == listingId) {
                    s.copy(
                        suggestedSku = sku,
                        suggestedProductName = productName,
                        applied = true,
                    )
                } else s
            }
            log.copy(suggestions = updated)
        }
        val current = _uiState.value
        if (current is SkuMappingAgentUiState.Success) {
            val matched = _logs.value.firstOrNull { it.id == current.log.id }
            if (matched != null) _uiState.value = SkuMappingAgentUiState.Success(matched)
        }
        return true
    }

    fun applyAllPending(store: ErpStore, logId: String): Int {
        val targetLog = _logs.value.firstOrNull { it.id == logId } ?: return 0
        val pending = targetLog.suggestions
            .filter { !it.applied && it.suggestedSku != null && store.state.listings.any { l -> l.id == it.listingId && l.sku == null } }
            .associate { it.listingId to it.suggestedSku!! }
        if (pending.isEmpty()) return 0
        val count = store.mapListingsBatch(pending)
        if (count > 0) {
            _logs.value = _logs.value.map { log ->
                if (log.id != logId) log
                else log.copy(suggestions = log.suggestions.map { s -> if (s.listingId in pending) s.copy(applied = true) else s })
            }
            val current = _uiState.value
            if (current is SkuMappingAgentUiState.Success && current.log.id == logId) {
                _logs.value.firstOrNull { it.id == logId }?.let { _uiState.value = SkuMappingAgentUiState.Success(it) }
            }
        }
        return count
    }

    fun clearError() {
        if (_uiState.value is SkuMappingAgentUiState.Error) {
            _uiState.value = SkuMappingAgentUiState.Idle
        }
    }
}
