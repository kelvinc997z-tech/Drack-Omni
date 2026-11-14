package com.example.data

import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import kotlin.random.Random

/**
 * In-app ERP state with the same stock rules as the web app (web/lib/erp.ts):
 *  - paid (Perlu Diproses / Siap Kirim): stock is reserved
 *  - handed to courier (Dalam Pengiriman / Selesai): on-hand is deducted, reservation released
 *  - cancelled before shipping: reservation released
 * After every change, listing stock on each store is re-synced to the sellable quantity.
 */
class ErpStore(initial: ErpState = Seed.build()) {
    var state by mutableStateOf(initial)
        private set

    fun stockOf(sku: String): StockSummary {
        val rows = state.stock.filter { it.sku == sku }
        return StockSummary(rows.sumOf { it.onHand }, rows.sumOf { it.reserved })
    }

    fun pushQty(sku: String): Int = stockOf(sku).available * state.stockPushPercent / 100

    fun storeOf(order: Order): Store? = state.stores.firstOrNull { it.id == order.storeId }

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
                    items = listOf(OrderItem(l.sku, l.title, qty, l.price)),
                    shippingFee = 9_000L + rnd.nextInt(4) * 3_000L,
                    status = OrderStatus.UNPAID,
                    courier = Seed.courier(rnd, store.channel),
                    trackingNo = null,
                    warehouseId = bestWarehouse(s, l.sku, qty),
                    stockReserved = false,
                    stockDeducted = false,
                )
                s = s.copy(orders = listOf(order) + s.orders)
                s = applyStatus(s, order.id, OrderStatus.TO_PROCESS)
                created++
            }
        }
        state = synced(s)
        return created
    }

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
    fun adjustStock(sku: String, warehouseId: String, mode: AdjustMode, qty: Int): String? {
        if (qty < 0) return "Jumlah tidak boleh negatif"
        val row = state.stock.firstOrNull { it.sku == sku && it.warehouseId == warehouseId }
            ?: return "Stok tidak ditemukan"
        val newOnHand = when (mode) {
            AdjustMode.IN -> row.onHand + qty
            AdjustMode.OUT -> row.onHand - qty
            AdjustMode.SET -> qty
        }
        if (newOnHand < row.reserved) return "Stok fisik tidak boleh di bawah stok yang sudah dipesan (${row.reserved})"
        val s = state.copy(stock = state.stock.map { if (it === row) it.copy(onHand = newOnHand) else it })
        state = synced(s)
        return null
    }

    fun setStockPushPercent(percent: Int) {
        state = synced(state.copy(stockPushPercent = percent.coerceIn(0, 100)))
    }

    fun reset() {
        state = Seed.build()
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
            o.items.forEach { it.sku?.let { sku -> change(sku, o.warehouseId) { r -> r.copy(onHand = r.onHand - it.qty, reserved = maxOf(0, r.reserved - it.qty)) } } }
            o = o.copy(stockReserved = false, stockDeducted = true)
        }
        if (status == OrderStatus.CANCELLED && o.stockReserved) {
            o.items.forEach { it.sku?.let { sku -> change(sku, o.warehouseId) { r -> r.copy(reserved = maxOf(0, r.reserved - it.qty)) } } }
            o = o.copy(stockReserved = false)
        }
        o = o.copy(status = status)
        return s.copy(stock = stock, orders = s.orders.map { if (it.id == orderId) o else it })
    }

    /** Push the sellable quantity to every mapped listing (auto stock sync). */
    private fun synced(s: ErpState): ErpState = s.copy(
        listings = s.listings.map { l ->
            if (l.sku == null) l else l.copy(stock = available(s, l.sku) * s.stockPushPercent / 100)
        }
    )

    init {
        state = synced(state)
    }
}
