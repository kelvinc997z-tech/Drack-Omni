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

    private val models = LazyJsonModelPair(
        schema = decisionSchema,
        temperature = 0.2f,
        maxOutputTokens = 1400,
    )

    fun candidateOrders(state: ErpState, config: AgentScheduleConfig): List<Order> {
        val eligibleStatuses = buildSet {
            add(OrderStatus.TO_PROCESS)
            if (config.autoConfirmUnpaid) add(OrderStatus.UNPAID)
            if (config.autoAdvanceShipped) add(OrderStatus.READY_TO_SHIP)
        }
        return state.orders
            .filter { it.status in eligibleStatuses }
            .sortedBy { it.createdAt }
            .take(15)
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
                models.activeModel().generateContent(prompt)
            }
        } catch (e: TimeoutCancellationException) {
            Log.e(TAG, "Agent inference timed out", e)
            throw IllegalStateException("Permintaan ke Gemini melewati batas waktu 60 detik. Pastikan model Flash-Lite aktif & coba lagi.", e)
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
        val activeDayList = AgentWeekday.entries.filter { it in config.activeDays }.joinToString(",") { it.shortLabel }
        val orderLines = candidates.joinToString("\n") { o ->
            val itemsSummary = o.items.joinToString("; ") { item ->
                val sku = item.sku
                if (sku == null) {
                    "${item.name} x${item.qty} [UNMAPPED]"
                } else {
                    val avail = store.stockOf(sku).available
                    val notePart = item.note?.let { "|note:$it" } ?: ""
                    "$sku x${item.qty} [stok=$avail$notePart]"
                }
            }
            "${o.id}|${o.externalId}|${o.status.name}|${o.courier}|[$itemsSummary]"
        }
        return buildString {
            appendLine("AI Agent ERP Drack Omni ($activeDayList ${config.startHour}:00-${config.endHour}:00). Tentukan aksi per pesanan (alasan maks 10 kata Bahasa Indonesia):")
            appendLine("- TO_PROCESS: ARRANGE_SHIPMENT jika semua SKU ter-mapping & tanpa catatan tunda; HOLD jika UNMAPPED/perlu konfirmasi.")
            if (config.autoConfirmUnpaid) {
                appendLine("- UNPAID: CONFIRM_PAYMENT jika semua SKU ter-mapping & stok >= qty; else HOLD.")
            } else {
                appendLine("- UNPAID: HOLD.")
            }
            if (config.autoAdvanceShipped) {
                appendLine("- READY_TO_SHIP: HAND_TO_COURIER.")
            }
            appendLine("Gunakan orderId persis. Low stock <= ${state.lowStockThreshold}. Kandidat (${candidates.size}):")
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
