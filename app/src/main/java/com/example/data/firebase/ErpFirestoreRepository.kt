package com.example.data.firebase

import android.content.Context
import com.example.R
import com.google.firebase.auth.FirebaseAuth
import com.google.firebase.firestore.DocumentSnapshot
import com.google.firebase.firestore.FirebaseFirestore
import com.google.firebase.firestore.FirebaseFirestoreException
import com.google.firebase.firestore.snapshots
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.catch
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.tasks.await

class ErpFirestoreRepository(
    private val db: FirebaseFirestore,
    private val auth: FirebaseAuth = FirebaseAuth.getInstance(),
) {
    constructor(context: Context) : this(
        db = FirebaseFirestore.getInstance(
            context.applicationContext.getString(R.string.firestore_database_id)
        ),
        auth = FirebaseAuth.getInstance(),
    )

    private fun requireUserId(): String =
        auth.currentUser?.uid
            ?: throw IllegalStateException("User must be signed in with Google before accessing Firestore.")

    private fun userDocRef(uid: String) = db.collection("users").document(uid)

    fun observeWorkspace(userId: String): Flow<UserWorkspaceDoc?> {
        val docRef = userDocRef(userId)
        return docRef.snapshots()
            .map { snapshot ->
                if (!snapshot.exists()) null
                else snapshot.toObject(UserWorkspaceDoc::class.java, DocumentSnapshot.ServerTimestampBehavior.ESTIMATE)
            }
            .catch { error ->
                logStreamErrorIfStillSignedIn(error, OperationType.GET, docRef.path, userId)
                throw error
            }
    }

    fun observeReportTemplates(userId: String): Flow<List<ReportTemplateDoc>> {
        val colRef = userDocRef(userId).collection("report_templates")
        return colRef.snapshots()
            .map { snapshot ->
                snapshot.toObjects(ReportTemplateDoc::class.java, DocumentSnapshot.ServerTimestampBehavior.ESTIMATE)
                    .sortedByDescending { it.createdAtMs }
            }
            .catch { error ->
                logStreamErrorIfStillSignedIn(error, OperationType.LIST, colRef.path, userId)
                throw error
            }
    }

    fun observeStockAudits(userId: String): Flow<List<StockAuditSessionDoc>> {
        val colRef = userDocRef(userId).collection("stock_audits")
        return colRef.snapshots()
            .map { snapshot ->
                snapshot.toObjects(StockAuditSessionDoc::class.java, DocumentSnapshot.ServerTimestampBehavior.ESTIMATE)
                    .sortedByDescending { it.auditedAtMs }
            }
            .catch { error ->
                logStreamErrorIfStillSignedIn(error, OperationType.LIST, colRef.path, userId)
                throw error
            }
    }

    fun observeAlertSubscriptions(userId: String): Flow<List<AlertSubscriptionDoc>> {
        val colRef = userDocRef(userId).collection("alert_subscriptions")
        return colRef.snapshots()
            .map { snapshot ->
                snapshot.toObjects(AlertSubscriptionDoc::class.java, DocumentSnapshot.ServerTimestampBehavior.ESTIMATE)
            }
            .catch { error ->
                logStreamErrorIfStillSignedIn(error, OperationType.LIST, colRef.path, userId)
                throw error
            }
    }

    fun observeProductWarehouses(userId: String): Flow<List<ProductWarehouseOverrideDoc>> {
        val colRef = userDocRef(userId).collection("product_warehouses")
        return colRef.snapshots()
            .map { snapshot ->
                snapshot.toObjects(ProductWarehouseOverrideDoc::class.java, DocumentSnapshot.ServerTimestampBehavior.ESTIMATE)
            }
            .catch { error ->
                logStreamErrorIfStillSignedIn(error, OperationType.LIST, colRef.path, userId)
                throw error
            }
    }

    fun observeStockLevels(userId: String): Flow<List<StockLevelDoc>> {
        val colRef = userDocRef(userId).collection("stock_levels")
        return colRef.snapshots()
            .map { snapshot ->
                snapshot.toObjects(StockLevelDoc::class.java, DocumentSnapshot.ServerTimestampBehavior.ESTIMATE)
            }
            .catch { error ->
                logStreamErrorIfStillSignedIn(error, OperationType.LIST, colRef.path, userId)
                throw error
            }
    }

    fun observeListingMappings(userId: String): Flow<List<ListingMappingDoc>> {
        val colRef = userDocRef(userId).collection("listing_mappings")
        return colRef.snapshots()
            .map { snapshot ->
                snapshot.toObjects(ListingMappingDoc::class.java, DocumentSnapshot.ServerTimestampBehavior.ESTIMATE)
            }
            .catch { error ->
                logStreamErrorIfStillSignedIn(error, OperationType.LIST, colRef.path, userId)
                throw error
            }
    }

    suspend fun getWorkspace(targetUid: String = requireUserId()): Result<UserWorkspaceDoc?> = runCatching {
        val docRef = userDocRef(targetUid)
        try {
            val snap = docRef.get().await()
            if (!snap.exists()) null
            else snap.toObject(UserWorkspaceDoc::class.java, DocumentSnapshot.ServerTimestampBehavior.ESTIMATE)
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            handleFirestoreError(e, OperationType.GET, docRef.path, auth)
            throw e
        }
    }

    suspend fun upsertWorkspace(doc: UserWorkspaceDoc): Result<Unit> = runCatching {
        val uid = requireUserId()
        val docRef = userDocRef(uid)
        val scoped = doc.copy(
            userId = uid,
            displayName = doc.displayName.trim().ifBlank { "Pemilik Bisnis" }.take(100),
            email = doc.email.trim().take(200),
        )
        try {
            val existing = docRef.get().await()
            if (existing.exists()) {
                docRef.update(scoped.toUpdateMap()).await()
            } else {
                docRef.set(scoped.toCreateMap()).await()
            }
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            handleFirestoreError(e, OperationType.WRITE, docRef.path, auth)
            throw e
        }
    }

    suspend fun saveReportTemplate(templateId: String, doc: ReportTemplateDoc): Result<String> = runCatching {
        val uid = requireUserId()
        val docRef = userDocRef(uid).collection("report_templates").document(templateId)
        val scoped = doc.copy(userId = uid)
        try {
            val existing = docRef.get().await()
            if (existing.exists()) {
                docRef.update(scoped.toUpdateMap()).await()
            } else {
                docRef.set(scoped.toCreateMap()).await()
            }
            docRef.id
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            handleFirestoreError(e, OperationType.WRITE, docRef.path, auth)
            throw e
        }
    }

    suspend fun deleteReportTemplate(templateId: String): Result<Unit> = runCatching {
        val uid = requireUserId()
        val docRef = userDocRef(uid).collection("report_templates").document(templateId)
        try {
            docRef.delete().await()
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            handleFirestoreError(e, OperationType.DELETE, docRef.path, auth)
            throw e
        }
    }

    suspend fun createStockAuditSession(auditId: String, doc: StockAuditSessionDoc): Result<String> = runCatching {
        val uid = requireUserId()
        val docRef = userDocRef(uid).collection("stock_audits").document(auditId)
        val scoped = doc.copy(userId = uid)
        try {
            docRef.set(scoped.toCreateMap()).await()
            docRef.id
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            handleFirestoreError(e, OperationType.CREATE, docRef.path, auth)
            throw e
        }
    }

    suspend fun getStockAuditSession(ownerUid: String, auditId: String): Result<StockAuditSessionDoc?> = runCatching {
        val docRef = userDocRef(ownerUid).collection("stock_audits").document(auditId)
        try {
            val snap = docRef.get().await()
            if (!snap.exists()) null
            else snap.toObject(StockAuditSessionDoc::class.java, DocumentSnapshot.ServerTimestampBehavior.ESTIMATE)
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            handleFirestoreError(e, OperationType.GET, docRef.path, auth)
            throw e
        }
    }

    suspend fun upsertAlertSubscription(doc: AlertSubscriptionDoc): Result<Unit> = runCatching {
        val uid = requireUserId()
        val docRef = userDocRef(uid).collection("alert_subscriptions").document(doc.sku)
        val scoped = doc.copy(userId = uid)
        try {
            val existing = docRef.get().await()
            if (existing.exists()) {
                docRef.update(scoped.toUpdateMap()).await()
            } else {
                docRef.set(scoped.toCreateMap()).await()
            }
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            handleFirestoreError(e, OperationType.WRITE, docRef.path, auth)
            throw e
        }
    }

    suspend fun deleteAlertSubscription(sku: String): Result<Unit> = runCatching {
        val uid = requireUserId()
        val docRef = userDocRef(uid).collection("alert_subscriptions").document(sku)
        try {
            docRef.delete().await()
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            handleFirestoreError(e, OperationType.DELETE, docRef.path, auth)
            throw e
        }
    }

    suspend fun upsertProductWarehousesBatch(updates: Map<String, String>): Result<Unit> = runCatching {
        if (updates.isEmpty()) return@runCatching
        val uid = requireUserId()
        val colRef = userDocRef(uid).collection("product_warehouses")
        try {
            val existingIds = colRef.get().await().documents.map { it.id }.toSet()
            val batch = db.batch()
            updates.forEach { (sku, warehouseId) ->
                val doc = ProductWarehouseOverrideDoc(
                    userId = uid,
                    sku = sku,
                    defaultWarehouseId = warehouseId,
                )
                val ref = colRef.document(sku)
                if (sku in existingIds) {
                    batch.update(ref, doc.toUpdateMap())
                } else {
                    batch.set(ref, doc.toCreateMap())
                }
            }
            batch.commit().await()
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            handleFirestoreError(e, OperationType.WRITE, colRef.path, auth)
            throw e
        }
    }

    suspend fun upsertStockLevelsBatch(levels: List<StockLevelDoc>): Result<Unit> = runCatching {
        if (levels.isEmpty()) return@runCatching
        val uid = requireUserId()
        val colRef = userDocRef(uid).collection("stock_levels")
        try {
            val existingIds = colRef.get().await().documents.map { it.id }.toSet()
            val batch = db.batch()
            levels.forEach { level ->
                val rowKey = "${level.sku}__${level.warehouseId}"
                val scoped = level.copy(userId = uid)
                val ref = colRef.document(rowKey)
                if (rowKey in existingIds) {
                    batch.update(ref, scoped.toUpdateMap())
                } else {
                    batch.set(ref, scoped.toCreateMap())
                }
            }
            batch.commit().await()
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            handleFirestoreError(e, OperationType.WRITE, colRef.path, auth)
            throw e
        }
    }

    suspend fun upsertListingMappingsBatch(mappings: Map<String, String>): Result<Unit> = runCatching {
        if (mappings.isEmpty()) return@runCatching
        val uid = requireUserId()
        val colRef = userDocRef(uid).collection("listing_mappings")
        try {
            val existingIds = colRef.get().await().documents.map { it.id }.toSet()
            val batch = db.batch()
            mappings.forEach { (listingId, sku) ->
                val scoped = ListingMappingDoc(userId = uid, listingId = listingId, sku = sku)
                val ref = colRef.document(listingId)
                if (listingId in existingIds) {
                    batch.update(ref, scoped.toUpdateMap())
                } else {
                    batch.set(ref, scoped.toCreateMap())
                }
            }
            batch.commit().await()
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            handleFirestoreError(e, OperationType.WRITE, colRef.path, auth)
            throw e
        }
    }

    private fun logStreamErrorIfStillSignedIn(
        error: Throwable,
        op: OperationType,
        path: String,
        expectedUid: String,
    ) {
        val firestoreError = generateSequence(error) { it.cause }
            .filterIsInstance<FirebaseFirestoreException>()
            .firstOrNull()
        if (firestoreError == null && error is CancellationException) return
        val exceptionToLog = firestoreError ?: (error as? Exception)
        if (exceptionToLog != null && auth.currentUser?.uid == expectedUid) {
            handleFirestoreError(exceptionToLog, op, path, auth)
        }
    }
}
