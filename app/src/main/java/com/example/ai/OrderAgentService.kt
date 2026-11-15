package com.example.ai

import android.util.Log
import com.example.data.AgentOrderAction
import com.example.data.AgentOrderDecisionType
import com.example.data.AgentScheduleConfig
import com.example.data.AgentWeekday
import com.example.data.ErpState
import com.example.data.ErpStore
import com.example.data.Order
import com.example.data.OrderStatus
import com.google.firebase.Firebase
import com.google.firebase.ai.ai
import com.google.firebase.ai.type.Schema
import com.google.firebase.ai.type.generationConfig
import java.util.Calendar
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.TimeoutCancellationException
import kotlinx.coroutines.withTimeout
import org.json.JSONObject

private const val TAG = "OrderAgentService"

data class AgentPlanResult(
    val summary: String,
    val riskAlert: String?,
    val actions: List<AgentOrderAction>,
)

object OrderAgentService {

    private val decisionSchema = Schema.obj(
        properties = mapOf(
            "summary" to Schema.string(description = "Ringkasan singkat Bahasa Indonesia (1-2 kalimat) tentang hasil analisis & eksekusi batch pesanan."),
            "riskAlert" to Schema.string(description = "Peringatan risiko stok atau operasional jika ada, atau string kosong.", nullable = true),
            "actions" to Schema.array(
                items = Schema.obj(
                    properties = mapOf(
                        "orderId" to Schema.string(description = "ID internal pesanan persis seperti pada input."),
                        "decision" to Schema.enumeration(
                            values = listOf(
                                "CONFIRM_PAYMENT",
                                "ARRANGE_SHIPMENT",
                                "HAND_TO_COURIER",
                                "HOLD",
                            ),
                            description = "Keputusan aksi untuk pesanan tersebut."
                        ),
                        "reason" to Schema.string(description = "Alasan singkat Bahasa Indonesia mengapa aksi atau penahanan dipilih."),
                        "priority" to Schema.enumeration(
                            values = listOf("HIGH", "NORMAL", "LOW"),
                            description = "Prioritas pemrosesan pesanan."
                        ),
                    ),
                ),
                description = "Daftar keputusan per pesanan kandidat."
            ),
        ),
        optionalProperties = listOf("riskAlert")
    )

    private val model by lazy {
        Firebase.ai.generativeModel(
            modelName = "gemini-3.8-flash",
            generationConfig = generationConfig {
                responseMimeType = "application/json"
                responseSchema = decisionSchema
            }
        )
    }

    fun candidateOrders(state: ErpState, config: AgentScheduleConfig): List<Order> {
        val eligibleStatuses = buildSet {
            add(OrderStatus.TO_PROCESS)
            if (config.autoConfirmUnpaid) add(OrderStatus.UNPAID)
            if (config.autoAdvanceShipped) add(OrderStatus.READY_TO_SHIP)
        }
        return state.orders
            .filter { it.status in eligibleStatuses }
            .sortedBy { it.createdAt }
            .take(20)
    }

    suspend fun evaluateOrders(store: ErpStore, config: AgentScheduleConfig): AgentPlanResult {
        val state = store.state
        val candidates = candidateOrders(state, config)
        if (candidates.isEmpty()) {
            return AgentPlanResult(
                summary = "Tidak ada pesanan aktif yang menunggu diproses agen pada antrean saat ini.",
                riskAlert = null,
                actions = emptyList(),
            )
        }

        val prompt = buildAgentPrompt(store, state, candidates, config)
        val response = try {
            withTimeout(60_000L) {
                model.generateContent(prompt)
            }
        } catch (e: TimeoutCancellationException) {
            Log.e(TAG, "Agent inference timed out", e)
            throw IllegalStateException("Permintaan ke Gemini melewati batas waktu 60 detik. Silakan coba lagi.", e)
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            Log.e(TAG, "Firebase AI agent inference failed", e)
            throw IllegalStateException(e.localizedMessage ?: "Gagal menghubungi Gemini AI Logic.", e)
        }

        val jsonText = response.text
            ?: throw IllegalStateException("Gemini mengembalikan respons kosong.")
        return parseAgentPlan(jsonText, candidates)
    }

    private fun buildAgentPrompt(
        store: ErpStore,
        state: ErpState,
        candidates: List<Order>,
        config: AgentScheduleConfig,
    ): String {
        val activeDayList = AgentWeekday.entries.filter { it in config.activeDays }.joinToString(", ") { it.fullLabel }
        val orderLines = candidates.joinToString("\n") { o ->
            val shopName = store.storeOf(o)?.name ?: o.storeId
            val itemsSummary = o.items.joinToString("; ") { item ->
                val sku = item.sku
                if (sku == null) {
                    "${item.name} x${item.qty} [SKU=UNMAPPED]"
                } else {
                    val avail = store.stockOf(sku).available
                    val notePart = item.note?.let { " | note=$it" } ?: ""
                    "${item.name} ($sku) x${item.qty} [availStock=$avail$notePart]"
                }
            }
            "- orderId=${o.id} | ext=${o.externalId} | status=${o.status.name} | shop=$shopName | courier=${o.courier} | city=${o.city} | items=[$itemsSummary]"
        }
        return buildString {
            appendLine("Anda adalah AI Agentic Operasional ERP untuk Drack Omni yang bekerja pada jadwal operasional 5 hari/minggu ($activeDayList, ${config.startHour}:00-${config.endHour}:00).")
            appendLine("Tugas Anda adalah menganalisis pesanan kandidat dan menentukan aksi transisi status yang aman dan langsung dapat dieksekusi.")
            appendLine()
            appendLine("Aturan pengambilan keputusan:")
            appendLine("1. Jika pesanan berstatus TO_PROCESS: pilih ARRANGE_SHIPMENT bila semua item memiliki SKU ter-mapping (tidak UNMAPPED) dan tidak ada catatan yang meminta konfirmasi/penundaan; pilih HOLD bila ada item SKU=UNMAPPED atau catatan meminta konfirmasi manual.")
            if (config.autoConfirmUnpaid) {
                appendLine("2. Jika pesanan berstatus UNPAID: pilih CONFIRM_PAYMENT bila semua SKU ter-mapping dan availStock >= qty item; jika tidak, pilih HOLD.")
            } else {
                appendLine("2. Pesanan UNPAID tidak otomatis dikonfirmasi (HOLD jika muncul).")
            }
            if (config.autoAdvanceShipped) {
                appendLine("3. Jika pesanan berstatus READY_TO_SHIP: pilih HAND_TO_COURIER untuk menyerahkan ke kurir.")
            }
            appendLine("4. Gunakan orderId persis seperti yang tertera pada daftar. Setiap pesanan kandidat wajib memiliki tepat 1 keputusan.")
            appendLine("5. Gunakan Bahasa Indonesia yang ringkas, jelas, dan profesional.")
            appendLine()
            appendLine("Batas stok menipis global: <= ${state.lowStockThreshold} unit.")
            appendLine("Daftar pesanan kandidat (${candidates.size}):")
            append(orderLines)
        }
    }

    private fun parseAgentPlan(jsonText: String, candidates: List<Order>): AgentPlanResult {
        val root = JSONObject(jsonText)
        val summary = root.optString("summary").ifBlank { "Analisis batch pesanan selesai." }
        val riskAlert = root.optString("riskAlert").takeIf { it.isNotBlank() && it != "null" }
        val arr = root.optJSONArray("actions")
        val byId = candidates.associateBy { it.id }
        val seenIds = mutableSetOf<String>()
        val actions = buildList {
            if (arr != null) {
                for (i in 0 until arr.length()) {
                    val obj = arr.optJSONObject(i) ?: continue
                    val id = obj.optString("orderId")
                    val order = byId[id] ?: continue
                    if (!seenIds.add(id)) continue
                    val decision = when (obj.optString("decision")) {
                        "CONFIRM_PAYMENT" -> AgentOrderDecisionType.CONFIRM_PAYMENT
                        "ARRANGE_SHIPMENT" -> AgentOrderDecisionType.ARRANGE_SHIPMENT
                        "HAND_TO_COURIER" -> AgentOrderDecisionType.HAND_TO_COURIER
                        else -> AgentOrderDecisionType.HOLD
                    }
                    add(
                        AgentOrderAction(
                            orderId = order.id,
                            externalId = order.externalId,
                            decision = decision,
                            reason = obj.optString("reason").ifBlank { "Dievaluasi oleh AI Agent" },
                            priority = obj.optString("priority", "NORMAL"),
                            executed = false,
                        )
                    )
                }
            }
        }
        return AgentPlanResult(
            summary = summary,
            riskAlert = riskAlert,
            actions = actions,
        )
    }

    fun isScheduledWorkday(config: AgentScheduleConfig, nowMs: Long = System.currentTimeMillis()): Boolean {
        val cal = Calendar.getInstance().apply { timeInMillis = nowMs }
        val dow = cal.get(Calendar.DAY_OF_WEEK)
        return config.activeDays.any { it.calendarDay == dow }
    }

    fun isWithinOperatingHours(config: AgentScheduleConfig, nowMs: Long = System.currentTimeMillis()): Boolean {
        val cal = Calendar.getInstance().apply { timeInMillis = nowMs }
        val hour = cal.get(Calendar.HOUR_OF_DAY)
        return hour in config.startHour until config.endHour
    }

    fun currentWeekdayLabel(nowMs: Long = System.currentTimeMillis()): String {
        val cal = Calendar.getInstance().apply { timeInMillis = nowMs }
        val dow = cal.get(Calendar.DAY_OF_WEEK)
        return AgentWeekday.entries.firstOrNull { it.calendarDay == dow }?.fullLabel ?: "Hari ini"
    }

    fun shouldRunScheduledCycle(config: AgentScheduleConfig, nowMs: Long = System.currentTimeMillis()): Boolean {
        if (!config.enabled) return false
        if (!isScheduledWorkday(config, nowMs) || !isWithinOperatingHours(config, nowMs)) return false
        val last = config.lastRunAt ?: return true
        // Avoid re-running automatically more than once every 4 hours on the same workday
        return (nowMs - last) >= 4L * 3600 * 1000
    }
}
