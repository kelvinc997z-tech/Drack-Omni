package com.example.data.firebase

import com.google.firebase.Timestamp
import com.google.firebase.firestore.DocumentId
import com.google.firebase.firestore.FieldValue
import com.google.firebase.firestore.IgnoreExtraProperties
import com.google.firebase.firestore.ServerTimestamp

@IgnoreExtraProperties
data class UserWorkspaceDoc(
    @DocumentId val id: String = "",
    val userId: String = "",
    val displayName: String = "",
    val email: String = "",
    val stockPushPercent: Long = 100L,
    val lowStockThreshold: Long = 10L,
    val defaultAlertEmail: String = "",
    val defaultAlertPhone: String = "",
    val auditScheduleEnabled: Boolean = true,
    val auditFrequency: String = "MONTHLY",
    val auditNextDueAtMs: Long = 0L,
    val auditLastCompletedAtMs: Long? = null,
    @ServerTimestamp val createdAt: Timestamp? = null,
    @ServerTimestamp val updatedAt: Timestamp? = null,
) {
    fun toCreateMap(): Map<String, Any> = buildMap {
        put("userId", userId)
        put("displayName", displayName)
        put("email", email)
        put("stockPushPercent", stockPushPercent)
        put("lowStockThreshold", lowStockThreshold)
        put("defaultAlertEmail", defaultAlertEmail)
        put("defaultAlertPhone", defaultAlertPhone)
        put("auditScheduleEnabled", auditScheduleEnabled)
        put("auditFrequency", auditFrequency)
        put("auditNextDueAtMs", auditNextDueAtMs)
        auditLastCompletedAtMs?.let { put("auditLastCompletedAtMs", it) }
        put("createdAt", FieldValue.serverTimestamp())
        put("updatedAt", FieldValue.serverTimestamp())
    }

    fun toUpdateMap(): Map<String, Any> = buildMap {
        put("displayName", displayName)
        put("email", email)
        put("stockPushPercent", stockPushPercent)
        put("lowStockThreshold", lowStockThreshold)
        put("defaultAlertEmail", defaultAlertEmail)
        put("defaultAlertPhone", defaultAlertPhone)
        put("auditScheduleEnabled", auditScheduleEnabled)
        put("auditFrequency", auditFrequency)
        put("auditNextDueAtMs", auditNextDueAtMs)
        auditLastCompletedAtMs?.let { put("auditLastCompletedAtMs", it) }
        put("updatedAt", FieldValue.serverTimestamp())
    }
}

@IgnoreExtraProperties
data class ReportTemplateDoc(
    @DocumentId val id: String = "",
    val userId: String = "",
    val name: String = "",
    val datePreset: String = "LAST_30_DAYS",
    val customStartMs: Long? = null,
    val customEndMs: Long? = null,
    val categories: List<String> = emptyList(),
    val warehouseId: String? = null,
    val createdAtMs: Long = 0L,
    @ServerTimestamp val createdAt: Timestamp? = null,
    @ServerTimestamp val updatedAt: Timestamp? = null,
) {
    fun toCreateMap(): Map<String, Any> = buildMap {
        put("userId", userId)
        put("name", name)
        put("datePreset", datePreset)
        customStartMs?.let { put("customStartMs", it) }
        customEndMs?.let { put("customEndMs", it) }
        put("categories", categories)
        warehouseId?.takeIf { it.isNotBlank() }?.let { put("warehouseId", it) }
        put("createdAtMs", createdAtMs)
        put("createdAt", FieldValue.serverTimestamp())
        put("updatedAt", FieldValue.serverTimestamp())
    }

    fun toUpdateMap(): Map<String, Any> = buildMap {
        put("name", name)
        put("datePreset", datePreset)
        customStartMs?.let { put("customStartMs", it) }
        customEndMs?.let { put("customEndMs", it) }
        put("categories", categories)
        warehouseId?.takeIf { it.isNotBlank() }?.let { put("warehouseId", it) }
        put("updatedAt", FieldValue.serverTimestamp())
    }
}

@IgnoreExtraProperties
data class StockAuditEntryDoc(
    val sku: String = "",
    val productName: String = "",
    val warehouseId: String = "",
    val systemOnHand: Long = 0L,
    val reservedQty: Long = 0L,
    val physicalCount: Long = 0L,
    val unitCost: Long = 0L,
    val note: String = "",
) {
    fun toMap(): Map<String, Any> = mapOf(
        "sku" to sku,
        "productName" to productName,
        "warehouseId" to warehouseId,
        "systemOnHand" to systemOnHand,
        "reservedQty" to reservedQty,
        "physicalCount" to physicalCount,
        "unitCost" to unitCost,
        "note" to note,
    )
}

@IgnoreExtraProperties
data class StockAuditSessionDoc(
    @DocumentId val id: String = "",
    val userId: String = "",
    val warehouseId: String = "",
    val warehouseName: String = "",
    val auditedAtMs: Long = 0L,
    val auditorNote: String = "",
    val appliedToSystem: Boolean = true,
    val entries: List<StockAuditEntryDoc> = emptyList(),
    @ServerTimestamp val createdAt: Timestamp? = null,
    @ServerTimestamp val updatedAt: Timestamp? = null,
) {
    fun toCreateMap(): Map<String, Any> = mapOf(
        "userId" to userId,
        "warehouseId" to warehouseId,
        "warehouseName" to warehouseName,
        "auditedAtMs" to auditedAtMs,
        "auditorNote" to auditorNote,
        "appliedToSystem" to appliedToSystem,
        "entries" to entries.take(100).map { it.toMap() },
        "createdAt" to FieldValue.serverTimestamp(),
        "updatedAt" to FieldValue.serverTimestamp(),
    )
}

@IgnoreExtraProperties
data class AlertSubscriptionDoc(
    @DocumentId val id: String = "",
    val userId: String = "",
    val sku: String = "",
    val channel: String = "EMAIL",
    val email: String = "",
    val phone: String = "",
    val threshold: Long = 10L,
    val enabled: Boolean = true,
    @ServerTimestamp val createdAt: Timestamp? = null,
    @ServerTimestamp val updatedAt: Timestamp? = null,
) {
    fun toCreateMap(): Map<String, Any> = mapOf(
        "userId" to userId,
        "sku" to sku,
        "channel" to channel,
        "email" to email,
        "phone" to phone,
        "threshold" to threshold,
        "enabled" to enabled,
        "createdAt" to FieldValue.serverTimestamp(),
        "updatedAt" to FieldValue.serverTimestamp(),
    )

    fun toUpdateMap(): Map<String, Any> = mapOf(
        "channel" to channel,
        "email" to email,
        "phone" to phone,
        "threshold" to threshold,
        "enabled" to enabled,
        "updatedAt" to FieldValue.serverTimestamp(),
    )
}

@IgnoreExtraProperties
data class ProductWarehouseOverrideDoc(
    @DocumentId val id: String = "",
    val userId: String = "",
    val sku: String = "",
    val defaultWarehouseId: String = "",
    @ServerTimestamp val createdAt: Timestamp? = null,
    @ServerTimestamp val updatedAt: Timestamp? = null,
) {
    fun toCreateMap(): Map<String, Any> = mapOf(
        "userId" to userId,
        "sku" to sku,
        "defaultWarehouseId" to defaultWarehouseId,
        "createdAt" to FieldValue.serverTimestamp(),
        "updatedAt" to FieldValue.serverTimestamp(),
    )

    fun toUpdateMap(): Map<String, Any> = mapOf(
        "defaultWarehouseId" to defaultWarehouseId,
        "updatedAt" to FieldValue.serverTimestamp(),
    )
}

@IgnoreExtraProperties
data class StockLevelDoc(
    @DocumentId val id: String = "",
    val userId: String = "",
    val sku: String = "",
    val warehouseId: String = "",
    val onHand: Long = 0L,
    val reserved: Long = 0L,
    @ServerTimestamp val createdAt: Timestamp? = null,
    @ServerTimestamp val updatedAt: Timestamp? = null,
) {
    fun toCreateMap(): Map<String, Any> = mapOf(
        "userId" to userId,
        "sku" to sku,
        "warehouseId" to warehouseId,
        "onHand" to onHand,
        "reserved" to reserved,
        "createdAt" to FieldValue.serverTimestamp(),
        "updatedAt" to FieldValue.serverTimestamp(),
    )

    fun toUpdateMap(): Map<String, Any> = mapOf(
        "onHand" to onHand,
        "reserved" to reserved,
        "updatedAt" to FieldValue.serverTimestamp(),
    )
}

@IgnoreExtraProperties
data class ListingMappingDoc(
    @DocumentId val id: String = "",
    val userId: String = "",
    val listingId: String = "",
    val sku: String = "",
    @ServerTimestamp val createdAt: Timestamp? = null,
    @ServerTimestamp val updatedAt: Timestamp? = null,
) {
    fun toCreateMap(): Map<String, Any> = mapOf(
        "userId" to userId,
        "listingId" to listingId,
        "sku" to sku,
        "createdAt" to FieldValue.serverTimestamp(),
        "updatedAt" to FieldValue.serverTimestamp(),
    )

    fun toUpdateMap(): Map<String, Any> = mapOf(
        "sku" to sku,
        "updatedAt" to FieldValue.serverTimestamp(),
    )
}
