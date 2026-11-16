package com.example.data.firebase

import android.util.Log
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.example.data.AlertChannel
import com.example.data.AuditScheduleFrequency
import com.example.data.ErpStore
import com.example.data.ReportDatePreset
import com.example.data.ReportTemplate
import com.example.data.StockAlertSubscription
import com.example.data.StockAuditEntry
import com.example.data.StockAuditSchedule
import com.example.data.StockAuditSession
import com.example.data.StockRow
import com.google.firebase.firestore.FirebaseFirestoreException
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.catch
import kotlinx.coroutines.launch

sealed interface CloudSyncUiState {
    data object Connecting : CloudSyncUiState
    data class Synced(val lastSyncedAtMs: Long) : CloudSyncUiState
    data class Error(val message: String) : CloudSyncUiState
}

interface ErpCloudSink {
    fun syncWorkspace(store: ErpStore)
    fun syncReportTemplateSaved(template: ReportTemplate)
    fun syncReportTemplateDeleted(templateId: String)
    fun syncStockAuditCreated(session: StockAuditSession)
    fun syncAlertSubscriptionUpserted(subscription: StockAlertSubscription)
    fun syncAlertSubscriptionDeleted(sku: String)
    fun syncProductWarehouses(updates: Map<String, String>)
    fun syncStockLevels(rows: List<StockRow>)
    fun syncListingMappings(mappings: Map<String, String>)
}

class ErpCloudSyncViewModel(
    private val repository: ErpFirestoreRepository,
    private val currentUserId: String,
    private val userDisplayName: String,
    private val userEmail: String,
    private val store: ErpStore,
) : ViewModel(), ErpCloudSink {

    private val _syncState = MutableStateFlow<CloudSyncUiState>(CloudSyncUiState.Connecting)
    val syncState: StateFlow<CloudSyncUiState> = _syncState.asStateFlow()

    init {
        store.attachCloudSink(this)
        bootstrapWorkspaceIfMissing()
        startObservers()
    }

    override fun onCleared() {
        super.onCleared()
        store.attachCloudSink(null)
    }

    private fun bootstrapWorkspaceIfMissing() {
        viewModelScope.launch {
            repository.getWorkspace(currentUserId).onSuccess { existing ->
                if (existing == null) {
                    val s = store.state
                    repository.upsertWorkspace(
                        UserWorkspaceDoc(
                            userId = currentUserId,
                            displayName = userDisplayName.ifBlank { "Pemilik Bisnis" },
                            email = userEmail,
                            stockPushPercent = s.stockPushPercent.toLong(),
                            lowStockThreshold = s.lowStockThreshold.toLong(),
                            defaultAlertEmail = s.defaultAlertEmail,
                            defaultAlertPhone = s.defaultAlertPhone,
                            auditScheduleEnabled = s.auditSchedule.enabled,
                            auditFrequency = s.auditSchedule.frequency.name,
                            auditNextDueAtMs = s.auditSchedule.nextDueAt,
                            auditLastCompletedAtMs = s.auditSchedule.lastCompletedAt,
                        )
                    )
                }
            }.onFailure { err ->
                reportStreamError(err, "Gagal memuat profil workspace cloud")
            }
        }
    }

    private fun startObservers() {
        viewModelScope.launch {
            repository.observeWorkspace(currentUserId)
                .catch { error -> reportStreamError(error, "Sinkronisasi workspace terganggu") }
                .collect { doc ->
                    if (doc != null) {
                        val freq = runCatching { AuditScheduleFrequency.valueOf(doc.auditFrequency) }
                            .getOrDefault(AuditScheduleFrequency.MONTHLY)
                        store.applyCloudWorkspace(
                            stockPushPercent = doc.stockPushPercent.toInt(),
                            lowStockThreshold = doc.lowStockThreshold.toInt(),
                            defaultAlertEmail = doc.defaultAlertEmail,
                            defaultAlertPhone = doc.defaultAlertPhone,
                            auditSchedule = StockAuditSchedule(
                                enabled = doc.auditScheduleEnabled,
                                frequency = freq,
                                lastCompletedAt = doc.auditLastCompletedAtMs,
                                nextDueAt = doc.auditNextDueAtMs.takeIf { it > 0L } ?: System.currentTimeMillis(),
                            ),
                        )
                    }
                    _syncState.value = CloudSyncUiState.Synced(System.currentTimeMillis())
                }
        }

        viewModelScope.launch {
            repository.observeReportTemplates(currentUserId)
                .catch { error -> reportStreamError(error, "Gagal menyinkronkan template laporan") }
                .collect { docs ->
                    if (docs.isNotEmpty()) {
                        val templates = docs.map { d ->
                            val preset = runCatching { ReportDatePreset.valueOf(d.datePreset) }
                                .getOrDefault(ReportDatePreset.LAST_30_DAYS)
                            ReportTemplate(
                                id = d.id,
                                name = d.name,
                                datePreset = preset,
                                customStartMs = d.customStartMs,
                                customEndMs = d.customEndMs,
                                categories = d.categories.toSet(),
                                warehouseId = d.warehouseId?.takeIf { it.isNotBlank() },
                                createdAt = d.createdAtMs,
                            )
                        }
                        store.applyCloudReportTemplates(templates)
                    }
                    _syncState.value = CloudSyncUiState.Synced(System.currentTimeMillis())
                }
        }

        viewModelScope.launch {
            repository.observeStockAudits(currentUserId)
                .catch { error -> reportStreamError(error, "Gagal menyinkronkan riwayat audit stok") }
                .collect { docs ->
                    if (docs.isNotEmpty()) {
                        val sessions = docs.map { d ->
                            StockAuditSession(
                                id = d.id,
                                warehouseId = d.warehouseId,
                                warehouseName = d.warehouseName,
                                auditedAt = d.auditedAtMs,
                                auditorNote = d.auditorNote,
                                appliedToSystem = d.appliedToSystem,
                                entries = d.entries.map { e ->
                                    StockAuditEntry(
                                        sku = e.sku,
                                        productName = e.productName,
                                        warehouseId = e.warehouseId,
                                        systemOnHand = e.systemOnHand.toInt(),
                                        reservedQty = e.reservedQty.toInt(),
                                        physicalCount = e.physicalCount.toInt(),
                                        unitCost = e.unitCost,
                                        note = e.note,
                                    )
                                },
                            )
                        }
                        store.applyCloudStockAudits(sessions)
                    }
                    _syncState.value = CloudSyncUiState.Synced(System.currentTimeMillis())
                }
        }

        viewModelScope.launch {
            repository.observeAlertSubscriptions(currentUserId)
                .catch { error -> reportStreamError(error, "Gagal menyinkronkan langganan peringatan stok") }
                .collect { docs ->
                    if (docs.isNotEmpty()) {
                        val subs = docs.map { d ->
                            val ch = runCatching { AlertChannel.valueOf(d.channel) }
                                .getOrDefault(AlertChannel.EMAIL)
                            StockAlertSubscription(
                                sku = d.sku,
                                channel = ch,
                                email = d.email,
                                phone = d.phone,
                                threshold = d.threshold.toInt(),
                                enabled = d.enabled,
                            )
                        }
                        store.applyCloudAlertSubscriptions(subs)
                    }
                    _syncState.value = CloudSyncUiState.Synced(System.currentTimeMillis())
                }
        }

        viewModelScope.launch {
            repository.observeProductWarehouses(currentUserId)
                .catch { error -> reportStreamError(error, "Gagal menyinkronkan gudang default produk") }
                .collect { docs ->
                    if (docs.isNotEmpty()) {
                        store.applyCloudProductWarehouses(docs.associate { it.sku to it.defaultWarehouseId })
                    }
                    _syncState.value = CloudSyncUiState.Synced(System.currentTimeMillis())
                }
        }

        viewModelScope.launch {
            repository.observeStockLevels(currentUserId)
                .catch { error -> reportStreamError(error, "Gagal menyinkronkan stok gudang") }
                .collect { docs ->
                    if (docs.isNotEmpty()) {
                        val rows = docs.map { d ->
                            StockRow(
                                sku = d.sku,
                                warehouseId = d.warehouseId,
                                onHand = d.onHand.toInt(),
                                reserved = d.reserved.toInt(),
                            )
                        }
                        store.applyCloudStockLevels(rows)
                    }
                    _syncState.value = CloudSyncUiState.Synced(System.currentTimeMillis())
                }
        }

        viewModelScope.launch {
            repository.observeListingMappings(currentUserId)
                .catch { error -> reportStreamError(error, "Gagal menyinkronkan mapping SKU listing") }
                .collect { docs ->
                    if (docs.isNotEmpty()) {
                        store.applyCloudListingMappings(docs.associate { it.listingId to it.sku })
                    }
                    _syncState.value = CloudSyncUiState.Synced(System.currentTimeMillis())
                }
        }
    }

    override fun syncWorkspace(store: ErpStore) {
        val s = store.state
        viewModelScope.launch {
            repository.upsertWorkspace(
                UserWorkspaceDoc(
                    userId = currentUserId,
                    displayName = userDisplayName.ifBlank { "Pemilik Bisnis" },
                    email = userEmail,
                    stockPushPercent = s.stockPushPercent.toLong(),
                    lowStockThreshold = s.lowStockThreshold.toLong(),
                    defaultAlertEmail = s.defaultAlertEmail,
                    defaultAlertPhone = s.defaultAlertPhone,
                    auditScheduleEnabled = s.auditSchedule.enabled,
                    auditFrequency = s.auditSchedule.frequency.name,
                    auditNextDueAtMs = s.auditSchedule.nextDueAt,
                    auditLastCompletedAtMs = s.auditSchedule.lastCompletedAt,
                )
            ).onSuccess {
                _syncState.value = CloudSyncUiState.Synced(System.currentTimeMillis())
            }.onFailure { err ->
                reportStreamError(err, "Gagal menyimpan pengaturan workspace ke cloud")
            }
        }
    }

    override fun syncReportTemplateSaved(template: ReportTemplate) {
        viewModelScope.launch {
            repository.saveReportTemplate(
                templateId = template.id,
                doc = ReportTemplateDoc(
                    userId = currentUserId,
                    name = template.name,
                    datePreset = template.datePreset.name,
                    customStartMs = template.customStartMs,
                    customEndMs = template.customEndMs,
                    categories = template.categories.toList().take(30),
                    warehouseId = template.warehouseId,
                    createdAtMs = template.createdAt,
                )
            ).onSuccess {
                _syncState.value = CloudSyncUiState.Synced(System.currentTimeMillis())
            }.onFailure { err ->
                reportStreamError(err, "Gagal menyimpan template laporan ke cloud")
            }
        }
    }

    override fun syncReportTemplateDeleted(templateId: String) {
        viewModelScope.launch {
            repository.deleteReportTemplate(templateId)
                .onSuccess { _syncState.value = CloudSyncUiState.Synced(System.currentTimeMillis()) }
                .onFailure { err -> reportStreamError(err, "Gagal menghapus template laporan di cloud") }
        }
    }

    override fun syncStockAuditCreated(session: StockAuditSession) {
        viewModelScope.launch {
            repository.createStockAuditSession(
                auditId = session.id,
                doc = StockAuditSessionDoc(
                    userId = currentUserId,
                    warehouseId = session.warehouseId,
                    warehouseName = session.warehouseName,
                    auditedAtMs = session.auditedAt,
                    auditorNote = session.auditorNote.take(300),
                    appliedToSystem = session.appliedToSystem,
                    entries = session.entries.take(100).map { e ->
                        StockAuditEntryDoc(
                            sku = e.sku,
                            productName = e.productName,
                            warehouseId = e.warehouseId,
                            systemOnHand = e.systemOnHand.toLong(),
                            reservedQty = e.reservedQty.toLong(),
                            physicalCount = e.physicalCount.toLong(),
                            unitCost = e.unitCost,
                            note = e.note.take(200),
                        )
                    },
                )
            ).onSuccess {
                _syncState.value = CloudSyncUiState.Synced(System.currentTimeMillis())
            }.onFailure { err ->
                reportStreamError(err, "Gagal menyimpan hasil audit stok ke cloud")
            }
        }
    }

    override fun syncAlertSubscriptionUpserted(subscription: StockAlertSubscription) {
        viewModelScope.launch {
            repository.upsertAlertSubscription(
                AlertSubscriptionDoc(
                    userId = currentUserId,
                    sku = subscription.sku,
                    channel = subscription.channel.name,
                    email = subscription.email,
                    phone = subscription.phone,
                    threshold = subscription.threshold.toLong(),
                    enabled = subscription.enabled,
                )
            ).onSuccess {
                _syncState.value = CloudSyncUiState.Synced(System.currentTimeMillis())
            }.onFailure { err ->
                reportStreamError(err, "Gagal menyimpan langganan alert ke cloud")
            }
        }
    }

    override fun syncAlertSubscriptionDeleted(sku: String) {
        viewModelScope.launch {
            repository.deleteAlertSubscription(sku)
                .onSuccess { _syncState.value = CloudSyncUiState.Synced(System.currentTimeMillis()) }
                .onFailure { err -> reportStreamError(err, "Gagal menghapus langganan alert di cloud") }
        }
    }

    override fun syncProductWarehouses(updates: Map<String, String>) {
        viewModelScope.launch {
            repository.upsertProductWarehousesBatch(updates)
                .onSuccess { _syncState.value = CloudSyncUiState.Synced(System.currentTimeMillis()) }
                .onFailure { err -> reportStreamError(err, "Gagal menyimpan gudang default ke cloud") }
        }
    }

    override fun syncStockLevels(rows: List<StockRow>) {
        viewModelScope.launch {
            val docs = rows.map { row ->
                StockLevelDoc(
                    userId = currentUserId,
                    sku = row.sku,
                    warehouseId = row.warehouseId,
                    onHand = row.onHand.toLong(),
                    reserved = row.reserved.toLong(),
                )
            }
            repository.upsertStockLevelsBatch(docs)
                .onSuccess { _syncState.value = CloudSyncUiState.Synced(System.currentTimeMillis()) }
                .onFailure { err -> reportStreamError(err, "Gagal menyinkronkan jumlah stok ke cloud") }
        }
    }

    override fun syncListingMappings(mappings: Map<String, String>) {
        viewModelScope.launch {
            repository.upsertListingMappingsBatch(mappings)
                .onSuccess { _syncState.value = CloudSyncUiState.Synced(System.currentTimeMillis()) }
                .onFailure { err -> reportStreamError(err, "Gagal menyinkronkan mapping SKU ke cloud") }
        }
    }

    private fun reportStreamError(error: Throwable, fallbackMessage: String) {
        val firestoreError = generateSequence(error) { it.cause }
            .filterIsInstance<FirebaseFirestoreException>()
            .firstOrNull()
        if (firestoreError == null && error is CancellationException) throw error
        val rootError = firestoreError ?: error
        Log.w(TAG, fallbackMessage, rootError)
        _syncState.value = CloudSyncUiState.Error(rootError.localizedMessage ?: fallbackMessage)
    }

    private companion object {
        const val TAG = "ErpCloudSyncVM"
    }
}
