package com.example.ai

import android.util.Log
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.example.data.Channel
import com.example.data.ErpStore
import com.example.data.Listing
import com.google.firebase.ai.type.Schema
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.TimeoutCancellationException
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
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

enum class ListingProcessingStatus {
    QUEUED,
    PROCESSING,
    DONE,
    ERROR,
}

data class BatchMappingProgress(
    val processedCount: Int,
    val totalCount: Int,
    val currentListingId: String?,
    val currentListingTitle: String?,
    val statusByListing: Map<String, ListingProcessingStatus>,
)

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

    private val singleMappingSchema = Schema.obj(
        properties = mapOf(
            "suggestedSku" to Schema.string(description = "Kode SKU master persis dari katalog produk yang paling cocok dengan judul & atribut listing."),
            "matchType" to Schema.enumeration(
                values = listOf("EXACT_MATCH", "VARIANT_MATCH", "BUNDLE_PRIMARY", "REVIEW_NEEDED"),
                description = "Jenis kecocokan antara judul/atribut listing dan SKU master."
            ),
            "confidencePct" to Schema.integer(description = "Tingkat kepercayaan kecocokan 0 sampai 100."),
            "reason" to Schema.string(description = "Alasan singkat Bahasa Indonesia (maks 18 kata) membandingkan judul, harga, dan atribut varian/bundling."),
        )
    )

    private val models = LazyJsonModelPair(
        schema = mappingSchema,
        temperature = 0.2f,
        maxOutputTokens = 1200,
    )

    private val singleModels = LazyJsonModelPair(
        schema = singleMappingSchema,
        temperature = 0.2f,
        maxOutputTokens = 512,
    )

    suspend fun evaluateSingleListing(store: ErpStore, listing: Listing): SkuMappingSuggestion {
        val prompt = buildSinglePrompt(store, listing)
        val response = try {
            withTimeout(60_000L) {
                singleModels.activeModel().generateContent(prompt)
            }
        } catch (e: TimeoutCancellationException) {
            Log.e(TAG, "Single SKU suggestion timed out for ${listing.id}", e)
            throw IllegalStateException("Permintaan ke Gemini melewati batas waktu 60 detik. Pastikan model Flash-Lite aktif & coba lagi.", e)
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            Log.e(TAG, "Single SKU suggestion failed for ${listing.id}", e)
            throw IllegalStateException(e.localizedMessage ?: "Gagal meminta saran mapping SKU ke Gemini.", e)
        }

        val jsonText = response.text ?: throw IllegalStateException("Gemini mengembalikan respons kosong.")
        return parseSingleSuggestion(jsonText, store, listing)
    }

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

    private fun buildSinglePrompt(store: ErpStore, listing: Listing): String {
        val state = store.state
        val shop = state.stores.firstOrNull { it.id == listing.storeId }
        val catalogLines = state.products.joinToString("\n") { p ->
            val avail = store.stockOf(p.sku).available
            "${p.sku}|${p.name}|${p.category}|Rp${p.price}|stok=$avail"
        }

        return buildString {
            appendLine("AI Mapping SKU Drack Omni. Bandingkan judul, harga, channel & atribut listing terhadap katalog master:")
            appendLine("Listing: id=${listing.id} | channel=${shop?.channel?.label ?: "Marketplace"} | toko=${shop?.name ?: listing.storeId} | judul=\"${listing.title}\" | harga=Rp${listing.price} | stok_toko=${listing.stock}")
            appendLine("Aturan: pilih suggestedSku PERSIS dari katalog; EXACT_MATCH/VARIANT_MATCH (confidence>=85) bila judul & harga cocok; BUNDLE_PRIMARY (65-79) bila bundling multi-item; REVIEW_NEEDED jika ragu.")
            appendLine("Katalog SKU Master:")
            append(catalogLines)
        }
    }

    private fun buildPrompt(store: ErpStore, unmapped: List<Listing>): String {
        val state = store.state
        val catalogLines = state.products.joinToString("\n") { p ->
            val avail = store.stockOf(p.sku).available
            "${p.sku}|${p.name}|${p.category}|Rp${p.price}|stok=$avail"
        }
        val unmappedLines = unmapped.joinToString("\n") { l ->
            val shop = state.stores.firstOrNull { it.id == l.storeId }
            "${l.id}|${shop?.channel?.label ?: "Marketplace"}|${shop?.name ?: l.storeId}|\"${l.title}\"|Rp${l.price}|stok=${l.stock}"
        }

        return buildString {
            appendLine("AI Agent Mapping SKU Drack Omni: cocokkan listing belum ter-mapping ke kode SKU master katalog berdasarkan judul, harga & atribut.")
            appendLine("Aturan: gunakan kode sku PERSIS; EXACT_MATCH/VARIANT_MATCH (>=85) bila mirip & selisih harga wajar; BUNDLE_PRIMARY (65-79) bila paket bundling; alasan singkat Bahasa Indonesia.")
            appendLine("Katalog SKU Master:")
            appendLine(catalogLines)
            appendLine("Listing Belum Ter-mapping:")
            append(unmappedLines)
        }
    }

    private fun parseSingleSuggestion(
        jsonText: String,
        store: ErpStore,
        listing: Listing,
    ): SkuMappingSuggestion {
        val root = JSONObject(jsonText)
        val productBySku = store.state.products.associateBy { it.sku }
        val rawSku = root.optString("suggestedSku").trim()
        val matchedProduct = productBySku[rawSku]
        val matchType = runCatching {
            SkuMatchType.valueOf(root.optString("matchType", "REVIEW_NEEDED"))
        }.getOrDefault(SkuMatchType.REVIEW_NEEDED)
        val confidence = root.optInt("confidencePct", if (matchedProduct != null) 75 else 30).coerceIn(0, 100)
        val shop = store.state.stores.firstOrNull { it.id == listing.storeId }
        return SkuMappingSuggestion(
            listingId = listing.id,
            listingTitle = listing.title,
            listingPrice = listing.price,
            channel = shop?.channel,
            storeName = shop?.name ?: "-",
            suggestedSku = matchedProduct?.sku,
            suggestedProductName = matchedProduct?.name,
            matchType = if (matchedProduct == null) SkuMatchType.REVIEW_NEEDED else matchType,
            confidencePct = if (matchedProduct == null) 0 else confidence,
            reason = root.optString("reason").ifBlank { "Rekomendasi berbasis kesamaan judul, harga, dan atribut katalog." },
            applied = false,
        )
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

    private val _batchProgress = MutableStateFlow<BatchMappingProgress?>(null)
    val batchProgress: StateFlow<BatchMappingProgress?> = _batchProgress.asStateFlow()

    private val _singleLoadingIds = MutableStateFlow<Set<String>>(emptySet())
    val singleLoadingIds: StateFlow<Set<String>> = _singleLoadingIds.asStateFlow()

    private val _suggestionsByListingId = MutableStateFlow<Map<String, SkuMappingSuggestion>>(emptyMap())
    val suggestionsByListingId: StateFlow<Map<String, SkuMappingSuggestion>> = _suggestionsByListingId.asStateFlow()

    private val _singleErrorsByListingId = MutableStateFlow<Map<String, String>>(emptyMap())
    val singleErrorsByListingId: StateFlow<Map<String, String>> = _singleErrorsByListingId.asStateFlow()

    fun setAutoApplyHighConfidence(enabled: Boolean) {
        _autoApplyHighConfidence.value = enabled
    }

    fun suggestMappingForListing(
        store: ErpStore,
        listing: Listing,
        onCompleted: (SkuMappingSuggestion) -> Unit = {},
        onError: (String) -> Unit = {},
    ) {
        if (listing.id in _singleLoadingIds.value || _batchProgress.value != null) return
        viewModelScope.launch {
            _singleLoadingIds.update { it + listing.id }
            _singleErrorsByListingId.update { it - listing.id }
            try {
                val suggestion = SkuMappingAgentService.evaluateSingleListing(store, listing)
                _suggestionsByListingId.update { it + (listing.id to suggestion) }
                onCompleted(suggestion)
            } catch (e: CancellationException) {
                throw e
            } catch (e: Exception) {
                val msg = e.localizedMessage ?: "Gagal menyarankan mapping SKU via Gemini."
                Log.e(TAG, "Single listing suggestion failed", e)
                _singleErrorsByListingId.update { it + (listing.id to msg) }
                onError(msg)
            } finally {
                _singleLoadingIds.update { it - listing.id }
            }
        }
    }

    fun runAgent(
        store: ErpStore,
        onCompleted: (SkuMappingRunLog) -> Unit = {},
    ) {
        if (_uiState.value is SkuMappingAgentUiState.Running || _batchProgress.value != null) return
        viewModelScope.launch {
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

            val autoApply = _autoApplyHighConfidence.value
            val statusMap = unmapped.associate { it.id to ListingProcessingStatus.QUEUED }.toMutableMap()
            _batchProgress.value = BatchMappingProgress(
                processedCount = 0,
                totalCount = unmapped.size,
                currentListingId = unmapped.first().id,
                currentListingTitle = unmapped.first().title,
                statusByListing = statusMap.toMap(),
            )
            _singleErrorsByListingId.update { current -> current - unmapped.map { it.id }.toSet() }

            val collectedSuggestions = mutableListOf<SkuMappingSuggestion>()
            var lastError: String? = null

            try {
                unmapped.forEachIndexed { index, listing ->
                    statusMap[listing.id] = ListingProcessingStatus.PROCESSING
                    _batchProgress.value = BatchMappingProgress(
                        processedCount = index,
                        totalCount = unmapped.size,
                        currentListingId = listing.id,
                        currentListingTitle = listing.title,
                        statusByListing = statusMap.toMap(),
                    )
                    _uiState.value = SkuMappingAgentUiState.Running(
                        "Memproses ${index + 1}/${unmapped.size}: ${listing.title}"
                    )

                    try {
                        val raw = SkuMappingAgentService.evaluateSingleListing(store, listing)
                        val sku = raw.suggestedSku
                        val shouldApply = autoApply &&
                            sku != null &&
                            raw.confidencePct >= 80 &&
                            raw.matchType != SkuMatchType.REVIEW_NEEDED

                        val finalSuggestion = if (shouldApply && store.mapListingToSku(listing.id, sku!!)) {
                            raw.copy(applied = true)
                        } else {
                            raw
                        }

                        collectedSuggestions += finalSuggestion
                        _suggestionsByListingId.update { it + (listing.id to finalSuggestion) }
                        statusMap[listing.id] = ListingProcessingStatus.DONE
                    } catch (e: CancellationException) {
                        throw e
                    } catch (e: Exception) {
                        val errMsg = e.localizedMessage ?: "Gagal memproses listing."
                        lastError = errMsg
                        Log.e(TAG, "Batch item failed for ${listing.id}", e)
                        statusMap[listing.id] = ListingProcessingStatus.ERROR
                        _singleErrorsByListingId.update { it + (listing.id to errMsg) }
                    }

                    _batchProgress.value = BatchMappingProgress(
                        processedCount = index + 1,
                        totalCount = unmapped.size,
                        currentListingId = if (index + 1 < unmapped.size) unmapped[index + 1].id else null,
                        currentListingTitle = if (index + 1 < unmapped.size) unmapped[index + 1].title else null,
                        statusByListing = statusMap.toMap(),
                    )
                }

                if (collectedSuggestions.isEmpty() && lastError != null) {
                    _uiState.value = SkuMappingAgentUiState.Error(lastError!!)
                } else {
                    val autoCount = collectedSuggestions.count { it.applied }
                    val reviewCount = collectedSuggestions.count { !it.applied }
                    val failCount = statusMap.values.count { it == ListingProcessingStatus.ERROR }
                    val summary = buildString {
                        append("Selesai memindai ${unmapped.size} listing: $autoCount auto-mapped, $reviewCount siap ditinjau")
                        if (failCount > 0) append(", $failCount gagal")
                        append(".")
                    }
                    val log = SkuMappingRunLog(
                        id = "mp_${System.nanoTime()}",
                        runAt = System.currentTimeMillis(),
                        summary = summary,
                        analyzedCount = unmapped.size,
                        autoMappedCount = autoCount,
                        reviewNeededCount = reviewCount,
                        suggestions = collectedSuggestions,
                    )
                    _logs.value = (listOf(log) + _logs.value).take(15)
                    _uiState.value = SkuMappingAgentUiState.Success(log)
                    onCompleted(log)
                }
            } finally {
                _batchProgress.value = null
            }
        }
    }

    fun applySingleMapping(store: ErpStore, listingId: String, sku: String): Boolean {
        val ok = store.mapListingToSku(listingId, sku)
        if (!ok) return false
        val productName = store.state.products.firstOrNull { it.sku == sku }?.name
        val listing = store.state.listings.firstOrNull { it.id == listingId }
        val shop = listing?.let { l -> store.state.stores.firstOrNull { it.id == l.storeId } }

        _suggestionsByListingId.update { current ->
            val existing = current[listingId]
            val updated = existing?.copy(
                suggestedSku = sku,
                suggestedProductName = productName,
                applied = true,
            ) ?: if (listing != null) {
                SkuMappingSuggestion(
                    listingId = listingId,
                    listingTitle = listing.title,
                    listingPrice = listing.price,
                    channel = shop?.channel,
                    storeName = shop?.name ?: "-",
                    suggestedSku = sku,
                    suggestedProductName = productName,
                    matchType = SkuMatchType.EXACT_MATCH,
                    confidencePct = 100,
                    reason = "Diterapkan secara manual ke SKU master.",
                    applied = true,
                )
            } else null
            if (updated != null) current + (listingId to updated) else current
        }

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

    fun applyBatchSingleSkuMapping(store: ErpStore, listingIds: Set<String>, sku: String): Int {
        if (listingIds.isEmpty()) return 0
        val count = store.mapListingsBatch(listingIds.associateWith { sku })
        if (count <= 0) return 0

        val productName = store.state.products.firstOrNull { it.sku == sku }?.name
        val storesById = store.state.stores.associateBy { it.id }
        val listingsById = store.state.listings.associateBy { it.id }

        _suggestionsByListingId.update { current ->
            val next = current.toMutableMap()
            listingIds.forEach { id ->
                val existing = next[id]
                val listing = listingsById[id]
                val shop = listing?.let { storesById[it.storeId] }
                next[id] = existing?.copy(
                    suggestedSku = sku,
                    suggestedProductName = productName,
                    applied = true,
                ) ?: if (listing != null) {
                    SkuMappingSuggestion(
                        listingId = id,
                        listingTitle = listing.title,
                        listingPrice = listing.price,
                        channel = shop?.channel,
                        storeName = shop?.name ?: "-",
                        suggestedSku = sku,
                        suggestedProductName = productName,
                        matchType = SkuMatchType.EXACT_MATCH,
                        confidencePct = 100,
                        reason = "Di-mapping massal ke SKU master.",
                        applied = true,
                    )
                } else return@forEach
            }
            next
        }

        _logs.value = _logs.value.map { log ->
            val updated = log.suggestions.map { s ->
                if (s.listingId in listingIds) {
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
            _logs.value.firstOrNull { it.id == current.log.id }?.let { _uiState.value = SkuMappingAgentUiState.Success(it) }
        }
        return count
    }

    fun applyAllPending(store: ErpStore, logId: String): Int {
        val targetLog = _logs.value.firstOrNull { it.id == logId } ?: return 0
        val pending = targetLog.suggestions
            .filter { !it.applied && it.suggestedSku != null && store.state.listings.any { l -> l.id == it.listingId && l.sku == null } }
            .associate { it.listingId to it.suggestedSku!! }
        if (pending.isEmpty()) return 0
        val count = store.mapListingsBatch(pending)
        if (count > 0) {
            _suggestionsByListingId.update { current ->
                current.mapValues { (id, sug) ->
                    if (id in pending) sug.copy(applied = true) else sug
                }
            }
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
