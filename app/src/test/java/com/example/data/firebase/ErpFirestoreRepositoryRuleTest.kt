package com.example.data.firebase

import com.example.base.FirestoreEmulatorTestBase
import com.google.firebase.firestore.FirebaseFirestoreException
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.runBlocking
import kotlinx.coroutines.withTimeout
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertTrue
import org.junit.Assert.fail
import org.junit.Test
import java.util.UUID

class ErpFirestoreRepositoryRuleTest : FirestoreEmulatorTestBase() {

    @Test
    fun workspaceUpsertAndRead_authenticatedOwner_succeeds() = runBlocking {
        val uid = signInTestUser(ALICE_EMAIL)
        val repo = ErpFirestoreRepository(firestore, auth)

        val saveResult = withTimeout(DEFAULT_TIMEOUT_MS) {
            repo.upsertWorkspace(
                UserWorkspaceDoc(
                    userId = uid,
                    displayName = "Drack Store Alice",
                    email = ALICE_EMAIL,
                    stockPushPercent = 90L,
                    lowStockThreshold = 12L,
                    defaultAlertEmail = ALICE_EMAIL,
                    defaultAlertPhone = "08123456789",
                    auditScheduleEnabled = true,
                    auditFrequency = "MONTHLY",
                    auditNextDueAtMs = System.currentTimeMillis() + 86_400_000L,
                )
            )
        }
        assertTrue("Expected workspace save to succeed: ${saveResult.exceptionOrNull()}", saveResult.isSuccess)

        val fetched = withTimeout(DEFAULT_TIMEOUT_MS) { repo.getWorkspace(uid).getOrThrow() }
        assertNotNull(fetched)
        assertEquals("Drack Store Alice", fetched?.displayName)
        assertEquals(90L, fetched?.stockPushPercent)
    }

    @Test
    fun reportTemplatesAndStockAudit_authenticatedOwner_emitsRealtimeUpdates() = runBlocking {
        val uid = signInTestUser(ALICE_EMAIL)
        val repo = ErpFirestoreRepository(firestore, auth)
        val tplId = "rt_${UUID.randomUUID().toString().replace("-", "").take(12)}"
        val auditId = "aud_${UUID.randomUUID().toString().replace("-", "").take(12)}"

        val tplRes = withTimeout(DEFAULT_TIMEOUT_MS) {
            repo.saveReportTemplate(
                tplId,
                ReportTemplateDoc(
                    userId = uid,
                    name = "Laporan Jakarta",
                    datePreset = "LAST_30_DAYS",
                    categories = listOf("Fashion Pria"),
                    warehouseId = "wh_jkt",
                    createdAtMs = System.currentTimeMillis(),
                )
            )
        }
        assertTrue(tplRes.isSuccess)

        val observedTemplates = withTimeout(FLOW_TIMEOUT_MS) {
            repo.observeReportTemplates(uid).first { list -> list.any { it.id == tplId } }
        }
        assertTrue(observedTemplates.any { it.id == tplId && it.warehouseId == "wh_jkt" })

        val auditRes = withTimeout(DEFAULT_TIMEOUT_MS) {
            repo.createStockAuditSession(
                auditId,
                StockAuditSessionDoc(
                    userId = uid,
                    warehouseId = "wh_jkt",
                    warehouseName = "Gudang Utama",
                    auditedAtMs = System.currentTimeMillis(),
                    auditorNote = "Opname rutin bulanan",
                    appliedToSystem = true,
                    entries = listOf(
                        StockAuditEntryDoc(
                            sku = "KMJ-OXF-PTH-M",
                            productName = "Kemeja Oxford Putih - M",
                            warehouseId = "wh_jkt",
                            systemOnHand = 50L,
                            reservedQty = 2L,
                            physicalCount = 48L,
                            unitCost = 65_000L,
                            note = "Selisih 2 unit",
                        )
                    ),
                )
            )
        }
        assertTrue(auditRes.isSuccess)

        val observedAudits = withTimeout(FLOW_TIMEOUT_MS) {
            repo.observeStockAudits(uid).first { list -> list.any { it.id == auditId } }
        }
        assertEquals(48L, observedAudits.first { it.id == auditId }.entries.first().physicalCount)

        // Batch inventory overrides
        val whRes = withTimeout(DEFAULT_TIMEOUT_MS) {
            repo.upsertProductWarehousesBatch(mapOf("KMJ-OXF-PTH-M" to "wh_sby"))
        }
        assertTrue(whRes.isSuccess)

        val stockRes = withTimeout(DEFAULT_TIMEOUT_MS) {
            repo.upsertStockLevelsBatch(
                listOf(StockLevelDoc(userId = uid, sku = "KMJ-OXF-PTH-M", warehouseId = "wh_jkt", onHand = 48L, reserved = 2L))
            )
        }
        assertTrue(stockRes.isSuccess)

        val mapRes = withTimeout(DEFAULT_TIMEOUT_MS) {
            repo.upsertListingMappingsBatch(mapOf("ls_99" to "KAO-BSC-HTM-L"))
        }
        assertTrue(mapRes.isSuccess)
    }

    @Test
    fun stockAuditAndWorkspace_crossUserAccess_failsWithPermissionDenied() = runBlocking {
        val aliceUid = signInTestUser(ALICE_EMAIL)
        val aliceRepo = ErpFirestoreRepository(firestore, auth)
        val auditId = "aud_${UUID.randomUUID().toString().replace("-", "").take(12)}"
        withTimeout(DEFAULT_TIMEOUT_MS) {
            aliceRepo.upsertWorkspace(
                UserWorkspaceDoc(userId = aliceUid, displayName = "Alice", email = ALICE_EMAIL)
            ).getOrThrow()
            aliceRepo.createStockAuditSession(
                auditId,
                StockAuditSessionDoc(
                    userId = aliceUid,
                    warehouseId = "wh_jkt",
                    warehouseName = "Gudang Utama",
                    auditedAtMs = System.currentTimeMillis(),
                    auditorNote = "Audit Alice",
                    appliedToSystem = false,
                    entries = listOf(StockAuditEntryDoc(sku = "KMJ-OXF-PTH-M", productName = "Kemeja", warehouseId = "wh_jkt")),
                )
            ).getOrThrow()
        }

        signInTestUser(BOB_EMAIL)
        val bobRepo = ErpFirestoreRepository(firestore, auth)

        val result = withTimeout(DEFAULT_TIMEOUT_MS) {
            bobRepo.getStockAuditSession(aliceUid, auditId)
        }
        assertTrue(result.isFailure)
        val firestoreEx = result.exceptionOrNull()?.unwrapFirestoreException()
        assertEquals(FirebaseFirestoreException.Code.PERMISSION_DENIED, firestoreEx?.code)
    }

    @Test
    fun observeReportTemplates_unauthenticatedUser_failsWithPermissionDenied() = runBlocking {
        auth.signOut()
        val repo = ErpFirestoreRepository(firestore, auth)

        try {
            withTimeout(FLOW_TIMEOUT_MS) {
                repo.observeReportTemplates("alice_unauth").first()
            }
            fail("Expected PERMISSION_DENIED when observing report_templates while signed out")
        } catch (e: Exception) {
            val firestoreEx = checkNotNull(e.unwrapFirestoreException()) {
                "Expected nested FirebaseFirestoreException, got $e"
            }
            assertEquals(FirebaseFirestoreException.Code.PERMISSION_DENIED, firestoreEx.code)
        }
    }

    private companion object {
        const val ALICE_EMAIL = "alice_erp@test.com"
        const val BOB_EMAIL = "bob_erp@test.com"
        const val DEFAULT_TIMEOUT_MS = 5000L
        const val FLOW_TIMEOUT_MS = 3000L
    }
}
