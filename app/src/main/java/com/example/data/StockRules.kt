package com.example.data

/**
 * Stock rules used by [ErpStore], the same as the web app
 * (web/lib/erp.ts setStatus):
 *  - paid (Perlu Diproses / Siap Kirim): stock is reserved in the order's warehouse
 *  - handed to courier (Dalam Pengiriman / Selesai): on-hand is deducted, reservation released
 *  - cancelled before shipping: reservation released
 *
 * Invariants every operation keeps (checked in the unit tests):
 *  - per SKU and warehouse, reserved == sum of qty of the open orders that hold a reservation there
 *  - 0 <= reserved <= onHand
 *  - a mapped listing shows floor(available * stockPushPercent / 100)
 */
internal object StockRules {
    /** Sellable units of a SKU over all warehouses: physical minus reserved (web stockOf). */
    fun available(s: ErpState, sku: String): Int {
        val rows = s.stock.filter { it.sku == sku }
        return (rows.sumOf { it.onHand } - rows.sumOf { it.reserved }).coerceAtLeast(0)
    }

    /** Free units (on hand minus reserved) of a SKU in one warehouse. */
    fun free(s: ErpState, sku: String, warehouseId: String): Int =
        s.stock.firstOrNull { it.sku == sku && it.warehouseId == warehouseId }?.let { it.onHand - it.reserved } ?: 0

    /** Units advertised on every marketplace listing: floor((physical - reserved) * buffer %). */
    fun pushQty(s: ErpState, sku: String): Int = (available(s, sku).toLong() * s.stockPushPercent / 100).toInt()

    /** Push the sellable quantity to every mapped listing (auto stock sync). */
    fun synced(s: ErpState): ErpState = s.copy(
        listings = s.listings.map { l -> if (l.sku == null) l else l.copy(stock = pushQty(s, l.sku)) }
    )

    /** Hands out the next sequence number, used for every generated id. */
    fun nextSeq(s: ErpState): Pair<Long, ErpState> = s.nextSeq to s.copy(nextSeq = s.nextSeq + 1)

    /** Returns [stock] with [f] applied to the row of sku@warehouse, creating an empty row first if needed. */
    fun change(stock: List<StockRow>, sku: String, warehouseId: String, f: (StockRow) -> StockRow): List<StockRow> {
        val base = if (stock.any { it.sku == sku && it.warehouseId == warehouseId }) stock else stock + StockRow(sku, warehouseId, 0, 0)
        return base.map { if (it.sku == sku && it.warehouseId == warehouseId) f(it) else it }
    }

    /**
     * Single warehouse that can fulfil [qty] of [sku] on its own: the product's default warehouse
     * when it has enough, else the one with the most free stock. Null when none has the full qty.
     */
    fun fulfilWarehouse(s: ErpState, sku: String, qty: Int): String? {
        val preferred = s.products.firstOrNull { it.sku == sku }?.defaultWarehouseId
        if (preferred != null && free(s, sku, preferred) >= qty) return preferred
        return s.stock.filter { it.sku == sku && it.onHand - it.reserved >= qty }
            .maxByOrNull { it.onHand - it.reserved }?.warehouseId
    }

    /** Tracking number from the courier name and the sequence counter (unique, no clock). */
    fun assignTracking(s: ErpState, orderId: String): ErpState {
        val o = s.orders.firstOrNull { it.id == orderId } ?: return s
        if (o.trackingNo != null) return s
        val (seq, next) = nextSeq(s)
        val prefix = o.courier.uppercase().filter { it in 'A'..'Z' }.take(3).ifEmpty { "TRK" }
        val tracking = prefix + (1_000_000_000L + seq)
        return next.copy(orders = next.orders.map { if (it.id == orderId) it.copy(trackingNo = tracking) else it })
    }

    fun applyStatus(s: ErpState, orderId: String, status: OrderStatus, now: Long): ErpState {
        var o = s.orders.firstOrNull { it.id == orderId } ?: return s
        var stock = s.stock
        var movements = s.movements
        var seq = s.nextSeq
        val paid = status == OrderStatus.TO_PROCESS || status == OrderStatus.READY_TO_SHIP
        val out = status == OrderStatus.SHIPPED || status == OrderStatus.COMPLETED
        // Unmapped items (sku == null) never touch stock.
        if ((paid || out) && !o.stockReserved && !o.stockDeducted) {
            o.items.forEach { item -> item.sku?.let { sku -> stock = change(stock, sku, o.warehouseId) { r -> r.copy(reserved = r.reserved + item.qty) } } }
            o = o.copy(stockReserved = true)
        }
        if (out && !o.stockDeducted) {
            val note = "Pesanan ${o.externalId}"
            o.items.forEach { item ->
                item.sku?.let { sku ->
                    stock = change(stock, sku, o.warehouseId) { r ->
                        r.copy(onHand = (r.onHand - item.qty).coerceAtLeast(0), reserved = (r.reserved - item.qty).coerceAtLeast(0))
                    }
                    movements = movements + StockMovement(
                        id = "mv_n${seq++}",
                        at = now,
                        sku = sku,
                        warehouseId = o.warehouseId,
                        delta = -item.qty,
                        reason = MovementReason.ORDER_SHIPPED,
                        note = note,
                    )
                }
            }
            o = o.copy(stockReserved = false, stockDeducted = true)
        }
        if (status == OrderStatus.CANCELLED && o.stockReserved) {
            o.items.forEach { item -> item.sku?.let { sku -> stock = change(stock, sku, o.warehouseId) { r -> r.copy(reserved = (r.reserved - item.qty).coerceAtLeast(0)) } } }
            o = o.copy(stockReserved = false)
        }
        val updated = o.copy(status = status)
        return s.copy(stock = stock, orders = s.orders.map { if (it.id == orderId) updated else it }, movements = movements, nextSeq = seq)
    }
}

/** A user-facing validation failure (Bahasa Indonesia), like the web app's thrown Error messages. */
class OpError(message: String) : IllegalStateException(message)
