package com.example.data

import android.content.Context
import org.json.JSONArray
import org.json.JSONObject

data class PersistedAutomationState(
    val defaultAlertEmail: String = "",
    val defaultAlertPhone: String = "",
    val alertSubscriptions: List<StockAlertSubscription> = emptyList(),
    val alertDispatches: List<StockAlertDispatch> = emptyList(),
    val agentSchedule: AgentScheduleConfig = AgentScheduleConfig(),
    val agentLogs: List<AgentRunLog> = emptyList(),
    val reportTemplates: List<ReportTemplate> = emptyList(),
)

class AlertAndAgentStorage(context: Context) {
    private val prefs = context.applicationContext.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)

    fun load(): PersistedAutomationState {
        val raw = prefs.getString(KEY_STATE, null) ?: return PersistedAutomationState()
        return runCatching {
            val root = JSONObject(raw)
            val subs = parseSubscriptions(root.optJSONArray("subscriptions"))
            val dispatches = parseDispatches(root.optJSONArray("dispatches"))
            val schedule = parseSchedule(root.optJSONObject("agentSchedule"))
            val logs = parseAgentLogs(root.optJSONArray("agentLogs"))
            val templates = parseReportTemplates(root.optJSONArray("reportTemplates"))
            PersistedAutomationState(
                defaultAlertEmail = root.optString("defaultEmail", ""),
                defaultAlertPhone = root.optString("defaultPhone", ""),
                alertSubscriptions = subs,
                alertDispatches = dispatches,
                agentSchedule = schedule,
                agentLogs = logs,
                reportTemplates = templates,
            )
        }.getOrDefault(PersistedAutomationState())
    }

    fun save(state: ErpState) {
        val root = JSONObject().apply {
            put("defaultEmail", state.defaultAlertEmail)
            put("defaultPhone", state.defaultAlertPhone)
            put("subscriptions", JSONArray().apply {
                state.alertSubscriptions.forEach { sub ->
                    put(JSONObject().apply {
                        put("sku", sub.sku)
                        put("channel", sub.channel.name)
                        put("email", sub.email)
                        put("phone", sub.phone)
                        put("threshold", sub.threshold)
                        put("enabled", sub.enabled)
                        if (sub.lastTriggeredAt != null) put("lastTriggeredAt", sub.lastTriggeredAt)
                        if (sub.lastTriggeredAvailable != null) put("lastTriggeredAvailable", sub.lastTriggeredAvailable)
                    })
                }
            })
            put("dispatches", JSONArray().apply {
                state.alertDispatches.take(50).forEach { d ->
                    put(JSONObject().apply {
                        put("id", d.id)
                        put("sku", d.sku)
                        put("productName", d.productName)
                        put("available", d.available)
                        put("threshold", d.threshold)
                        put("channel", d.channel.name)
                        put("email", d.email)
                        put("phone", d.phone)
                        put("triggeredAt", d.triggeredAt)
                        put("systemNotified", d.systemNotified)
                    })
                }
            })
            put("agentSchedule", JSONObject().apply {
                val cfg = state.agentSchedule
                put("enabled", cfg.enabled)
                put("activeDays", JSONArray().apply { cfg.activeDays.forEach { put(it.name) } })
                put("startHour", cfg.startHour)
                put("endHour", cfg.endHour)
                put("autoProcessDirect", cfg.autoProcessDirect)
                put("autoConfirmUnpaid", cfg.autoConfirmUnpaid)
                put("autoAdvanceShipped", cfg.autoAdvanceShipped)
                if (cfg.lastRunAt != null) put("lastRunAt", cfg.lastRunAt)
                if (cfg.lastRunSummary != null) put("lastRunSummary", cfg.lastRunSummary)
            })
            put("agentLogs", JSONArray().apply {
                state.agentLogs.take(25).forEach { log ->
                    put(JSONObject().apply {
                        put("id", log.id)
                        put("runAt", log.runAt)
                        put("triggeredBySchedule", log.triggeredBySchedule)
                        put("summary", log.summary)
                        put("processedCount", log.processedCount)
                        put("heldCount", log.heldCount)
                        if (log.riskAlert != null) put("riskAlert", log.riskAlert)
                        put("actions", JSONArray().apply {
                            log.actions.forEach { act ->
                                put(JSONObject().apply {
                                    put("orderId", act.orderId)
                                    put("externalId", act.externalId)
                                    put("decision", act.decision.name)
                                    put("reason", act.reason)
                                    put("priority", act.priority)
                                    put("executed", act.executed)
                                })
                            }
                        })
                    })
                }
            })
            put("reportTemplates", JSONArray().apply {
                state.reportTemplates.forEach { tpl ->
                    put(JSONObject().apply {
                        put("id", tpl.id)
                        put("name", tpl.name)
                        put("datePreset", tpl.datePreset.name)
                        if (tpl.customStartMs != null) put("customStartMs", tpl.customStartMs)
                        if (tpl.customEndMs != null) put("customEndMs", tpl.customEndMs)
                        put("categories", JSONArray().apply { tpl.categories.forEach { put(it) } })
                        put("createdAt", tpl.createdAt)
                    })
                }
            })
        }
        prefs.edit().putString(KEY_STATE, root.toString()).apply()
    }

    private fun parseSubscriptions(arr: JSONArray?): List<StockAlertSubscription> {
        if (arr == null) return emptyList()
        return buildList {
            for (i in 0 until arr.length()) {
                val o = arr.optJSONObject(i) ?: continue
                val channel = runCatching { AlertChannel.valueOf(o.optString("channel")) }
                    .getOrDefault(AlertChannel.EMAIL)
                add(
                    StockAlertSubscription(
                        sku = o.optString("sku"),
                        channel = channel,
                        email = o.optString("email"),
                        phone = o.optString("phone"),
                        threshold = o.optInt("threshold", 10),
                        enabled = o.optBoolean("enabled", true),
                        lastTriggeredAt = if (o.has("lastTriggeredAt")) o.optLong("lastTriggeredAt") else null,
                        lastTriggeredAvailable = if (o.has("lastTriggeredAvailable")) o.optInt("lastTriggeredAvailable") else null,
                    )
                )
            }
        }
    }

    private fun parseDispatches(arr: JSONArray?): List<StockAlertDispatch> {
        if (arr == null) return emptyList()
        return buildList {
            for (i in 0 until arr.length()) {
                val o = arr.optJSONObject(i) ?: continue
                val channel = runCatching { AlertChannel.valueOf(o.optString("channel")) }
                    .getOrDefault(AlertChannel.EMAIL)
                add(
                    StockAlertDispatch(
                        id = o.optString("id"),
                        sku = o.optString("sku"),
                        productName = o.optString("productName"),
                        available = o.optInt("available"),
                        threshold = o.optInt("threshold"),
                        channel = channel,
                        email = o.optString("email"),
                        phone = o.optString("phone"),
                        triggeredAt = o.optLong("triggeredAt"),
                        systemNotified = o.optBoolean("systemNotified", false),
                    )
                )
            }
        }
    }

    private fun parseSchedule(o: JSONObject?): AgentScheduleConfig {
        if (o == null) return AgentScheduleConfig()
        val daysArr = o.optJSONArray("activeDays")
        val days = if (daysArr != null) {
            buildSet {
                for (i in 0 until daysArr.length()) {
                    runCatching { AgentWeekday.valueOf(daysArr.getString(i)) }.getOrNull()?.let { add(it) }
                }
            }.ifEmpty {
                setOf(
                    AgentWeekday.MONDAY,
                    AgentWeekday.TUESDAY,
                    AgentWeekday.WEDNESDAY,
                    AgentWeekday.THURSDAY,
                    AgentWeekday.FRIDAY,
                )
            }
        } else {
            AgentScheduleConfig().activeDays
        }
        return AgentScheduleConfig(
            enabled = o.optBoolean("enabled", false),
            activeDays = days,
            startHour = o.optInt("startHour", 8),
            endHour = o.optInt("endHour", 17),
            autoProcessDirect = o.optBoolean("autoProcessDirect", true),
            autoConfirmUnpaid = o.optBoolean("autoConfirmUnpaid", false),
            autoAdvanceShipped = o.optBoolean("autoAdvanceShipped", false),
            lastRunAt = if (o.has("lastRunAt")) o.optLong("lastRunAt") else null,
            lastRunSummary = if (o.has("lastRunSummary")) o.optString("lastRunSummary") else null,
        )
    }

    private fun parseAgentLogs(arr: JSONArray?): List<AgentRunLog> {
        if (arr == null) return emptyList()
        return buildList {
            for (i in 0 until arr.length()) {
                val o = arr.optJSONObject(i) ?: continue
                val actionsArr = o.optJSONArray("actions")
                val actions = buildList {
                    if (actionsArr != null) {
                        for (j in 0 until actionsArr.length()) {
                            val a = actionsArr.optJSONObject(j) ?: continue
                            val decision = runCatching { AgentOrderDecisionType.valueOf(a.optString("decision")) }
                                .getOrDefault(AgentOrderDecisionType.HOLD)
                            add(
                                AgentOrderAction(
                                    orderId = a.optString("orderId"),
                                    externalId = a.optString("externalId"),
                                    decision = decision,
                                    reason = a.optString("reason"),
                                    priority = a.optString("priority", "NORMAL"),
                                    executed = a.optBoolean("executed", false),
                                )
                            )
                        }
                    }
                }
                add(
                    AgentRunLog(
                        id = o.optString("id"),
                        runAt = o.optLong("runAt"),
                        triggeredBySchedule = o.optBoolean("triggeredBySchedule", false),
                        summary = o.optString("summary"),
                        processedCount = o.optInt("processedCount"),
                        heldCount = o.optInt("heldCount"),
                        riskAlert = if (o.has("riskAlert")) o.optString("riskAlert") else null,
                        actions = actions,
                    )
                )
            }
        }
    }

    private fun parseReportTemplates(arr: JSONArray?): List<ReportTemplate> {
        if (arr == null) return emptyList()
        return buildList {
            for (i in 0 until arr.length()) {
                val o = arr.optJSONObject(i) ?: continue
                val preset = runCatching { ReportDatePreset.valueOf(o.optString("datePreset")) }
                    .getOrDefault(ReportDatePreset.LAST_30_DAYS)
                val catArr = o.optJSONArray("categories")
                val categories = buildSet {
                    if (catArr != null) {
                        for (j in 0 until catArr.length()) {
                            val c = catArr.optString(j)
                            if (c.isNotBlank()) add(c)
                        }
                    }
                }
                add(
                    ReportTemplate(
                        id = o.optString("id"),
                        name = o.optString("name"),
                        datePreset = preset,
                        customStartMs = if (o.has("customStartMs")) o.optLong("customStartMs") else null,
                        customEndMs = if (o.has("customEndMs")) o.optLong("customEndMs") else null,
                        categories = categories,
                        createdAt = o.optLong("createdAt", System.currentTimeMillis()),
                    )
                )
            }
        }
    }

    companion object {
        private const val PREFS_NAME = "drack_omni_automation_prefs"
        private const val KEY_STATE = "automation_state_json"
    }
}
