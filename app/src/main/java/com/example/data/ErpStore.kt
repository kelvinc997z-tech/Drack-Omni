package com.example.data

import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import com.example.ai.AgentPlanResult
import java.util.Calendar
import kotlin.random.Random

data class DailyStockPoint(
    val dayStartMs: Long,
    val onHand: Int,
    val available: Int,
    val netDelta: Int,
    val soldUnits: Int,
    val restockedUnits: Int,
)

/**
 * In-app ERP state with the same stock rules as the web app (web/lib/erp.ts):
 *  - paid (Perlu Diproses / Siap Kirim): stock is reserved
 *  - handed to courier (Dalam Pengiriman / Selesai): on-hand is deducted, reservation released
 *  - cancelled before shipping: reservation released
 * After every change, listing stock on each store is re-synced to the sellable quantity.
 */
class ErpStore(
    initial: ErpState = Seed.build(),
    private val automationStorage: AlertAndAgentStorage? = null,
) {
    var state by mutableStateOf(initial)
        private set

    fun stockOf(sku: String): StockSummary {
        val rows = state.stock.filter { it.sku == sku }
        return StockSummary(rows.sumOf { it.onHand }, rows.sumOf { it.reserved })
    }

    fun pushQty(sku: String): Int = stockOf(sku).available * state.stockPushPercent / 100

    fun storeOf(order: Order): Store? = state.stores.firstOrNull { it.id == order.storeId }

    /**
     * Reconstructs end-of-day stock levels over the past 30 days (oldest to newest)
     * by walking backwards from current stock using recorded stock movements.
     */
    fun stockHistory30Days(sku: String, nowMs: Long = System.currentTimeMillis()): List<DailyStockPoint> {
        val dayMs = 24L * 3600 * 1000
        val todayStart = Calendar.getInstance().apply {
            timeInMillis = nowMs
            set(Calendar.HOUR_OF_DAY, 0)
            set(Calendar.MINUTE, 0)
            set(Calendar.SECOND, 0)
            set(Calendar.MILLISECOND, 0)
        }.timeInMillis

        val summary = stockOf(sku)
        val skuMovements = state.movements.filter { it.sku == sku }
        var runningOnHand = summary.onHand
        val points = ArrayList<DailyStockPoint>(30)

        for (offset in 0 until 30) {
            val dayStart = todayStart - offset * dayMs
            val dayEnd = if (offset == 0) Long.MAX_VALUE else dayStart + dayMs
            val dayMoves = skuMovements.filter { it.at >= dayStart && it.at < dayEnd }
            val netDelta = dayMoves.sumOf { it.delta }
            val soldUnits = dayMoves.filter { it.reason == MovementReason.ORDER_SHIPPED }.sumOf { -it.delta }
            val restockedUnits = dayMoves.filter { it.delta > 0 }.sumOf { it.delta }
            val available = if (offset == 0) summary.available else maxOf(0, runningOnHand)
            points += DailyStockPoint(
                dayStartMs = dayStart,
                onHand = maxOf(0, runningOnHand),
                available = available,
                netDelta = netDelta,
                soldUnits = soldUnits,
                restockedUnits = restockedUnits,
            )
            runningOnHand = maxOf(0, runningOnHand - netDelta)
        }
        return points.reversed()
    }

    // ---- Orders -------------------------------------------------------------

    /** Simulates pulling new orders from the marketplaces (demo mode). Returns how many arrived. */
    fun pullOrders(): Int {
        val rnd = Random(System.currentTimeMillis())
        var s = state
        var created = 0
        for (store in s.stores) {
            repeat(1 + rnd.nextInt(2)) {
                val pool = s.listings.filter { it.storeId == store.id && it.sku != null && available(s, it.sku!!) > 0 }
                if (pool.isEmpty()) return@repeat
                val l = pool.random(rnd)
                val qty = minOf(if (rnd.nextDouble() < 0.8) 1 else 2, available(s, l.sku!!))
                val (buyer, city) = Seed.buyer(rnd)
                val seq = System.currentTimeMillis() / 1000 % 100_000 + created
                val order = Order(
                    id = "od_new_${System.nanoTime()}",
                    externalId = Seed.orderNumber(store.channel, 900_000 + seq),
                    storeId = store.id,
                    createdAt = System.currentTimeMillis(),
                    buyer = buyer,
                    city = city,
                    items = listOf(OrderItem(l.sku, l.title, qty, l.price, note = Seed.itemNote(rnd))),
                    shippingFee = 9_000L + rnd.nextInt(4) * 3_000L,
                    status = OrderStatus.UNPAID,
                    courier = Seed.courier(rnd, store.channel),
                    trackingNo = null,
                    warehouseId = bestWarehouse(s, l.sku, qty),
                    stockReserved = false,
                    stockDeducted = false,
                    buyerPhone = Seed.buyerPhone(rnd),
                    buyerAddress = Seed.buyerAddress(rnd, city),
                )
                s = s.copy(orders = listOf(order) + s.orders)
                s = applyStatus(s, order.id, OrderStatus.TO_PROCESS)
                created++
            }
        }
        state = synced(s)
        return created
    }

    data class BatchTransitionResult(
        val updatedIds: Set<String>,
        val skippedIds: Set<String>,
        val target: OrderStatus,
    )

    /** Belum Bayar → Perlu Diproses (pembayaran dikonfirmasi). */
    fun confirmPayment(ids: Set<String>): Int = transition(ids, OrderStatus.UNPAID, OrderStatus.TO_PROCESS)

    /** Perlu Diproses → Siap Kirim, with a tracking number (demo). Returns how many changed. */
    fun arrangeShipment(ids: Set<String>): Int = transition(ids, OrderStatus.TO_PROCESS, OrderStatus.READY_TO_SHIP)

    /** Siap Kirim → Dalam Pengiriman (handed to courier). */
    fun handToCourier(ids: Set<String>): Int = transition(ids, OrderStatus.READY_TO_SHIP, OrderStatus.SHIPPED)

    /** Dalam Pengiriman → Selesai. */
    fun complete(ids: Set<String>): Int = transition(ids, OrderStatus.SHIPPED, OrderStatus.COMPLETED)

    fun cancel(ids: Set<String>): Int {
        var s = state
        var n = 0
        for (o in s.orders) {
            if (o.id in ids && o.status in setOf(OrderStatus.UNPAID, OrderStatus.TO_PROCESS, OrderStatus.READY_TO_SHIP)) {
                s = applyStatus(s, o.id, OrderStatus.CANCELLED); n++
            }
        }
        state = synced(s)
        return n
    }

    fun canBatchTransition(order: Order, target: OrderStatus): Boolean = when (target) {
        OrderStatus.TO_PROCESS -> order.status == OrderStatus.UNPAID
        OrderStatus.READY_TO_SHIP -> order.status == OrderStatus.TO_PROCESS
        OrderStatus.SHIPPED -> order.status == OrderStatus.READY_TO_SHIP
        OrderStatus.COMPLETED -> order.status == OrderStatus.SHIPPED
        OrderStatus.CANCELLED -> order.status in setOf(OrderStatus.UNPAID, OrderStatus.TO_PROCESS, OrderStatus.READY_TO_SHIP)
        OrderStatus.UNPAID -> false
    }

    fun batchTransition(ids: Set<String>, target: OrderStatus): BatchTransitionResult {
        val eligibleIds = state.orders
            .filter { it.id in ids && canBatchTransition(it, target) }
            .map { it.id }
            .toSet()
        if (eligibleIds.isNotEmpty()) {
            when (target) {
                OrderStatus.TO_PROCESS -> confirmPayment(eligibleIds)
                OrderStatus.READY_TO_SHIP -> arrangeShipment(eligibleIds)
                OrderStatus.SHIPPED -> handToCourier(eligibleIds)
                OrderStatus.COMPLETED -> complete(eligibleIds)
                OrderStatus.CANCELLED -> cancel(eligibleIds)
                OrderStatus.UNPAID -> Unit
            }
        }
        return BatchTransitionResult(
            updatedIds = eligibleIds,
            skippedIds = ids - eligibleIds,
            target = target,
        )
    }

    private fun transition(ids: Set<String>, from: OrderStatus, to: OrderStatus): Int {
        var s = state
        var n = 0
        for (o in s.orders) {
            if (o.id in ids && o.status == from) {
                s = applyStatus(s, o.id, to)
                if (to == OrderStatus.READY_TO_SHIP) {
                    val tracking = o.courier.take(3).uppercase().filter { it.isLetter() } + (System.currentTimeMillis() % 1_000_000_000).toString() + n
                    s = s.copy(orders = s.orders.map { if (it.id == o.id) it.copy(trackingNo = tracking) else it })
                }
                n++
            }
        }
        state = synced(s)
        return n
    }

    // ---- Inventory ----------------------------------------------------------

    enum class AdjustMode(val label: String) { IN("Barang masuk (+)"), OUT("Barang keluar (−)"), SET("Stock opname (=)") }

    /** Returns null on success or an error message. */
    fun adjustStock(sku: String, warehouseId: String, mode: AdjustMode, qty: Int, note: String = ""): String? {
        if (qty < 0) return "Jumlah tidak boleh negatif"
        val row = state.stock.firstOrNull { it.sku == sku && it.warehouseId == warehouseId }
            ?: return "Stok tidak ditemukan"
        val newOnHand = when (mode) {
            AdjustMode.IN -> row.onHand + qty
            AdjustMode.OUT -> row.onHand - qty
            AdjustMode.SET -> qty
        }
        if (newOnHand < row.reserved) return "Stok fisik tidak boleh di bawah stok yang sudah dipesan (${row.reserved})"
        val delta = newOnHand - row.onHand
        val reason = when (mode) {
            AdjustMode.IN -> MovementReason.ADJUST_IN
            AdjustMode.OUT -> MovementReason.ADJUST_OUT
            AdjustMode.SET -> MovementReason.OPNAME
        }
        val movement = StockMovement(
            id = "mv_${System.nanoTime()}",
            at = System.currentTimeMillis(),
            sku = sku,
            warehouseId = warehouseId,
            delta = delta,
            reason = reason,
            note = note.ifBlank { reason.label },
        )
        val s = state.copy(
            stock = state.stock.map { if (it === row) it.copy(onHand = newOnHand) else it },
            movements = if (delta != 0) state.movements + movement else state.movements,
        )
        state = synced(s)
        return null
    }

    fun setStockPushPercent(percent: Int) {
        state = synced(state.copy(stockPushPercent = percent.coerceIn(0, 100)))
    }

    /** Creates a new marketplace listing for the given store & SKU with synced sellable stock. */
    fun createListing(storeId: String, sku: String, title: String, price: Long): Listing {
        val cleanTitle = title.trim()
        val listing = Listing(
            id = "ls_${System.nanoTime()}",
            storeId = storeId,
            sku = sku,
            title = cleanTitle,
            price = price.coerceAtLeast(0L),
            stock = pushQty(sku),
        )
        state = synced(state.copy(listings = listOf(listing) + state.listings))
        return listing
    }

    sealed interface BulkPriceRule {
        data class SetFixed(val amountIdr: Long) : BulkPriceRule
        data class AdjustPercent(val percent: Double) : BulkPriceRule
    }

    /** Updates category, cost (HPP), and/or selling price for multiple selected SKUs at once. */
    fun bulkUpdateProducts(
        skus: Set<String>,
        category: String? = null,
        costRule: BulkPriceRule? = null,
        priceRule: BulkPriceRule? = null,
        syncListingPrices: Boolean = false,
    ): Int {
        if (skus.isEmpty()) return 0
        val cleanCategory = category?.trim()?.takeIf { it.isNotEmpty() }
        var updatedCount = 0
        val updatedPricesBySku = mutableMapOf<String, Long>()

        val nextProducts = state.products.map { product ->
            if (product.sku !in skus) return@map product
            val nextCategory = cleanCategory ?: product.category
            val nextCost = applyPriceRule(product.cost, costRule)
            val nextPrice = applyPriceRule(product.price, priceRule)
            if (priceRule != null) {
                updatedPricesBySku[product.sku] = nextPrice
            }
            if (nextCategory != product.category || nextCost != product.cost || nextPrice != product.price) {
                updatedCount++
                product.copy(
                    category = nextCategory,
                    cost = nextCost,
                    price = nextPrice,
                )
            } else {
                product
            }
        }

        val nextListings = if (syncListingPrices && updatedPricesBySku.isNotEmpty()) {
            state.listings.map { listing ->
                val syncedPrice = listing.sku?.let { updatedPricesBySku[it] }
                if (syncedPrice != null) listing.copy(price = syncedPrice) else listing
            }
        } else {
            state.listings
        }

        if (updatedCount > 0 || (syncListingPrices && updatedPricesBySku.isNotEmpty())) {
            state = state.copy(products = nextProducts, listings = nextListings)
        }
        return updatedCount
    }

    private fun applyPriceRule(current: Long, rule: BulkPriceRule?): Long = when (rule) {
        null -> current
        is BulkPriceRule.SetFixed -> rule.amountIdr.coerceAtLeast(0L)
        is BulkPriceRule.AdjustPercent -> {
            val factor = 1.0 + (rule.percent / 100.0)
            (current * factor).toLong().coerceAtLeast(0L)
        }
    }

    /** Maps a single marketplace listing to an existing master product SKU and syncs its stock. */
    fun mapListingToSku(listingId: String, sku: String): Boolean =
        mapListingsBatch(mapOf(listingId to sku)) > 0

    /** Maps multiple marketplace listings to master product SKUs at once and re-syncs sellable stock. */
    fun mapListingsBatch(mappings: Map<String, String>): Int {
        if (mappings.isEmpty()) return 0
        val validSkus = state.products.map { it.sku }.toSet()
        var mappedCount = 0
        val nextListings = state.listings.map { listing ->
            val targetSku = mappings[listing.id]
            if (targetSku != null && targetSku in validSkus && listing.sku != targetSku) {
                mappedCount++
                listing.copy(sku = targetSku)
            } else {
                listing
            }
        }
        if (mappedCount > 0) {
            state = synced(state.copy(listings = nextListings))
        }
        return mappedCount
    }

    /** Builds an RFC-4180 CSV snapshot of stock levels, warehouse breakdown, and inventory values. */
    fun exportInventoryCsv(products: List<Product> = state.products): String {
        val warehouses = state.warehouses
        val header = buildList {
            addAll(
                listOf(
                    "sku",
                    "product_name",
                    "category",
                    "unit_cost_idr",
                    "selling_price_idr",
                    "total_on_hand",
                    "total_reserved",
                    "total_available",
                    "marketplace_push_qty",
                    "low_stock_threshold",
                    "stock_status",
                    "inventory_cost_value_idr",
                    "available_retail_value_idr",
                )
            )
            warehouses.forEach { w ->
                add("${w.id}_on_hand")
                add("${w.id}_reserved")
                add("${w.id}_available")
            }
        }

        val sb = StringBuilder()
        sb.appendLine(header.joinToString(",") { csvCell(it) })
        for (p in products) {
            val summary = stockOf(p.sku)
            val status = when {
                summary.available == 0 -> "OUT_OF_STOCK"
                summary.available <= state.lowStockThreshold -> "LOW_STOCK"
                else -> "IN_STOCK"
            }
            val costValue = summary.onHand.toLong() * p.cost
            val retailValue = summary.available.toLong() * p.price
            val row = buildList {
                add(p.sku)
                add(p.name)
                add(p.category)
                add(p.cost.toString())
                add(p.price.toString())
                add(summary.onHand.toString())
                add(summary.reserved.toString())
                add(summary.available.toString())
                add(pushQty(p.sku).toString())
                add(state.lowStockThreshold.toString())
                add(status)
                add(costValue.toString())
                add(retailValue.toString())
                warehouses.forEach { w ->
                    val whRow = state.stock.firstOrNull { it.sku == p.sku && it.warehouseId == w.id }
                    val whOnHand = whRow?.onHand ?: 0
                    val whReserved = whRow?.reserved ?: 0
                    val whAvailable = maxOf(0, whOnHand - whReserved)
                    add(whOnHand.toString())
                    add(whReserved.toString())
                    add(whAvailable.toString())
                }
            }
            sb.appendLine(row.joinToString(",") { csvCell(it) })
        }
        return sb.toString()
    }

    private fun csvCell(raw: String): String =
        if (raw.any { it == ',' || it == '"' || it == '\n' || it == '\r' }) {
            "\"${raw.replace("\"", "\"\"")}\""
        } else {
            raw
        }

    // ---- Low-Stock Alert Subscriptions (Email / SMS / Off-Dashboard) ------

    fun subscriptionFor(sku: String): StockAlertSubscription? =
        state.alertSubscriptions.firstOrNull { it.sku == sku }

    fun upsertAlertSubscription(
        sku: String,
        channel: AlertChannel,
        email: String,
        phone: String,
        threshold: Int,
        enabled: Boolean = true,
    ) {
        val cleanEmail = email.trim()
        val cleanPhone = phone.trim()
        val existing = subscriptionFor(sku)
        val updatedSub = StockAlertSubscription(
            sku = sku,
            channel = channel,
            email = cleanEmail,
            phone = cleanPhone,
            threshold = threshold.coerceAtLeast(0),
            enabled = enabled,
            // Allow immediate evaluation if threshold changed or re-enabled
            lastTriggeredAt = if (existing != null && existing.threshold == threshold && existing.enabled && enabled) existing.lastTriggeredAt else null,
            lastTriggeredAvailable = if (existing != null && existing.threshold == threshold && existing.enabled && enabled) existing.lastTriggeredAvailable else null,
        )
        val remaining = state.alertSubscriptions.filterNot { it.sku == sku }
        val updatedState = state.copy(
            alertSubscriptions = remaining + updatedSub,
            defaultAlertEmail = if (cleanEmail.isNotBlank()) cleanEmail else state.defaultAlertEmail,
            defaultAlertPhone = if (cleanPhone.isNotBlank()) cleanPhone else state.defaultAlertPhone,
        )
        state = updatedState
        automationStorage?.save(updatedState)
    }

    fun removeAlertSubscription(sku: String) {
        val updatedState = state.copy(
            alertSubscriptions = state.alertSubscriptions.filterNot { it.sku == sku }
        )
        state = updatedState
        automationStorage?.save(updatedState)
    }

    /**
     * Checks all enabled SKU alert subscriptions regardless of login/tab state.
     * Clears cooldown when stock recovers above threshold, and records + notifies when breached.
     */
    fun evaluateSubscribedAlerts(onNotify: (StockAlertDispatch) -> Boolean): List<StockAlertDispatch> {
        if (state.alertSubscriptions.isEmpty()) return emptyList()
        val now = System.currentTimeMillis()
        var mutated = false
        val newDispatches = mutableListOf<StockAlertDispatch>()

        val updatedSubs = state.alertSubscriptions.map { sub ->
            if (!sub.enabled) return@map sub
            val avail = available(state, sub.sku)
            if (avail > sub.threshold) {
                if (sub.lastTriggeredAt != null) {
                    mutated = true
                    sub.copy(lastTriggeredAt = null, lastTriggeredAvailable = null)
                } else {
                    sub
                }
            } else if (sub.lastTriggeredAt == null) {
                val productName = state.products.firstOrNull { it.sku == sub.sku }?.name ?: sub.sku
                val draft = StockAlertDispatch(
                    id = "al_${System.nanoTime()}",
                    sku = sub.sku,
                    productName = productName,
                    available = avail,
                    threshold = sub.threshold,
                    channel = sub.channel,
                    email = sub.email,
                    phone = sub.phone,
                    triggeredAt = now,
                    systemNotified = false,
                )
                val notified = onNotify(draft)
                newDispatches += draft.copy(systemNotified = notified)
                mutated = true
                sub.copy(lastTriggeredAt = now, lastTriggeredAvailable = avail)
            } else {
                sub
            }
        }

        if (mutated) {
            val updatedState = state.copy(
                alertSubscriptions = updatedSubs,
                alertDispatches = (newDispatches + state.alertDispatches).take(50),
            )
            state = updatedState
            automationStorage?.save(updatedState)
        }
        return newDispatches
    }

    // ---- Agentic AI Order Processing (5 Days/Week) -------------------------

    fun updateAgentSchedule(transform: (AgentScheduleConfig) -> AgentScheduleConfig) {
        val next = transform(state.agentSchedule)
        val updated = state.copy(agentSchedule = next)
        state = updated
        automationStorage?.save(updated)
    }

    fun applyAgentActionDirect(action: AgentOrderAction): Boolean {
        val idSet = setOf(action.orderId)
        val changed = when (action.decision) {
            AgentOrderDecisionType.CONFIRM_PAYMENT -> confirmPayment(idSet)
            AgentOrderDecisionType.ARRANGE_SHIPMENT -> arrangeShipment(idSet)
            AgentOrderDecisionType.HAND_TO_COURIER -> handToCourier(idSet)
            AgentOrderDecisionType.HOLD -> 0
        }
        return changed > 0
    }

    fun recordAgentRun(
        plan: AgentPlanResult,
        triggeredBySchedule: Boolean,
        executeDirectly: Boolean,
    ): AgentRunLog {
        val executedActions = plan.actions.map { act ->
            val didExecute = if (executeDirectly) applyAgentActionDirect(act) else false
            act.copy(executed = didExecute)
        }
        val processedCount = executedActions.count { it.executed }
        val heldCount = executedActions.count { it.decision == AgentOrderDecisionType.HOLD }
        val now = System.currentTimeMillis()
        val log = AgentRunLog(
            id = "ag_${System.nanoTime()}",
            runAt = now,
            triggeredBySchedule = triggeredBySchedule,
            summary = plan.summary,
            processedCount = processedCount,
            heldCount = heldCount,
            riskAlert = plan.riskAlert,
            actions = executedActions,
        )
        val updated = state.copy(
            agentSchedule = state.agentSchedule.copy(
                lastRunAt = now,
                lastRunSummary = plan.summary,
            ),
            agentLogs = (listOf(log) + state.agentLogs).take(25),
        )
        state = updated
        automationStorage?.save(updated)
        return log
    }

    // ---- Custom Report Templates -------------------------------------------

    fun saveReportTemplate(
        name: String,
        datePreset: ReportDatePreset,
        customStartMs: Long? = null,
        customEndMs: Long? = null,
        categories: Set<String> = emptySet(),
    ): ReportTemplate {
        val template = ReportTemplate(
            id = "rt_${System.nanoTime()}",
            name = name.trim(),
            datePreset = datePreset,
            customStartMs = if (datePreset == ReportDatePreset.CUSTOM) customStartMs else null,
            customEndMs = if (datePreset == ReportDatePreset.CUSTOM) customEndMs else null,
            categories = categories,
            createdAt = System.currentTimeMillis(),
        )
        val updated = state.copy(reportTemplates = (listOf(template) + state.reportTemplates).take(20))
        state = updated
        automationStorage?.save(updated)
        return template
    }

    fun deleteReportTemplate(id: String) {
        val updated = state.copy(reportTemplates = state.reportTemplates.filterNot { it.id == id })
        state = updated
        automationStorage?.save(updated)
    }

    fun reset() {
        val preserved = state
        val fresh = Seed.build().copy(
            alertSubscriptions = preserved.alertSubscriptions.map { it.copy(lastTriggeredAt = null, lastTriggeredAvailable = null) },
            alertDispatches = preserved.alertDispatches,
            defaultAlertEmail = preserved.defaultAlertEmail,
            defaultAlertPhone = preserved.defaultAlertPhone,
            agentSchedule = preserved.agentSchedule,
            agentLogs = preserved.agentLogs,
            reportTemplates = preserved.reportTemplates,
        )
        state = synced(fresh)
        automationStorage?.save(state)
    }

    // ---- Internals ----------------------------------------------------------

    private fun available(s: ErpState, sku: String): Int =
        s.stock.filter { it.sku == sku }.sumOf { it.onHand - it.reserved }.coerceAtLeast(0)

    private fun bestWarehouse(s: ErpState, sku: String, qty: Int): String =
        s.stock.filter { it.sku == sku && it.onHand - it.reserved >= qty }.maxByOrNull { it.onHand - it.reserved }?.warehouseId
            ?: s.warehouses.first().id

    private fun applyStatus(s: ErpState, orderId: String, status: OrderStatus): ErpState {
        val order = s.orders.first { it.id == orderId }
        var stock = s.stock
        var movements = s.movements
        var o = order
        fun change(sku: String, wh: String, f: (StockRow) -> StockRow) {
            stock = stock.map { if (it.sku == sku && it.warehouseId == wh) f(it) else it }
        }
        val paid = status == OrderStatus.TO_PROCESS || status == OrderStatus.READY_TO_SHIP
        val out = status == OrderStatus.SHIPPED || status == OrderStatus.COMPLETED
        if ((paid || out) && !o.stockReserved && !o.stockDeducted) {
            o.items.forEach { it.sku?.let { sku -> change(sku, o.warehouseId) { r -> r.copy(reserved = r.reserved + it.qty) } } }
            o = o.copy(stockReserved = true)
        }
        if (out && !o.stockDeducted) {
            val now = System.currentTimeMillis()
            o.items.forEach { item ->
                item.sku?.let { sku ->
                    change(sku, o.warehouseId) { r -> r.copy(onHand = r.onHand - item.qty, reserved = maxOf(0, r.reserved - item.qty)) }
                    movements = movements + StockMovement(
                        id = "mv_${System.nanoTime()}",
                        at = now,
                        sku = sku,
                        warehouseId = o.warehouseId,
                        delta = -item.qty,
                        reason = MovementReason.ORDER_SHIPPED,
                        note = "Pesanan ${o.externalId}",
                    )
                }
            }
            o = o.copy(stockReserved = false, stockDeducted = true)
        }
        if (status == OrderStatus.CANCELLED && o.stockReserved) {
            o.items.forEach { it.sku?.let { sku -> change(sku, o.warehouseId) { r -> r.copy(reserved = maxOf(0, r.reserved - it.qty)) } } }
            o = o.copy(stockReserved = false)
        }
        o = o.copy(status = status)
        return s.copy(stock = stock, orders = s.orders.map { if (it.id == orderId) o else it }, movements = movements)
    }

    /** Push the sellable quantity to every mapped listing (auto stock sync). */
    private fun synced(s: ErpState): ErpState = s.copy(
        listings = s.listings.map { l ->
            if (l.sku == null) l else l.copy(stock = available(s, l.sku) * s.stockPushPercent / 100)
        }
    )

    init {
        val loaded = automationStorage?.load()
        val hydrated = if (loaded != null) {
            state.copy(
                defaultAlertEmail = loaded.defaultAlertEmail,
                defaultAlertPhone = loaded.defaultAlertPhone,
                alertSubscriptions = loaded.alertSubscriptions,
                alertDispatches = loaded.alertDispatches,
                agentSchedule = loaded.agentSchedule,
                agentLogs = loaded.agentLogs,
                reportTemplates = loaded.reportTemplates,
            )
        } else {
            state
        }
        state = synced(hydrated)
    }
}
