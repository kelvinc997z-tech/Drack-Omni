package com.example.data

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertTrue
import org.junit.Test
import kotlin.random.Random

/**
 * Stock rules shared with the web app (web/lib/erp.ts setStatus and pushQty):
 * paid reserves stock, handing to the courier takes it off the shelf, cancelling before shipping
 * releases the reservation, and listings advertise floor((physical - reserved) * buffer %).
 */
class StockRulesTest {
    private val now = 1_790_000_000_000L
    private val sku = "TST-01"

    private fun state(onHand: Int = 10, percent: Int = 90): ErpState = ErpState(
        stores = listOf(Store("st_a", Channel.SHOPEE, "Toko A")),
        warehouses = listOf(Warehouse("wh_jkt", "Gudang Utama", "Jakarta"), Warehouse("wh_sby", "Gudang Surabaya", "Surabaya")),
        products = listOf(Product(sku, "Produk uji", "Uji", cost = 10_000, price = 25_000)),
        stock = listOf(StockRow(sku, "wh_jkt", onHand, 0), StockRow(sku, "wh_sby", 0, 0)),
        listings = listOf(Listing("ls_1", "st_a", sku, "Produk uji", 25_000, 0)),
        orders = listOf(
            Order(
                id = "od_1",
                externalId = "260000001",
                storeId = "st_a",
                createdAt = now,
                buyer = "Budi",
                city = "Jakarta",
                items = listOf(OrderItem(sku, "Produk uji", 3, 25_000)),
                shippingFee = 9_000,
                status = OrderStatus.UNPAID,
                courier = "JNE",
                trackingNo = null,
                warehouseId = "wh_jkt",
                stockReserved = false,
                stockDeducted = false,
            )
        ),
        stockPushPercent = percent,
    )

    private fun store(s: ErpState = state()) = ErpStore(initial = s, random = Random(7), clock = { now })

    private fun ErpStore.row(wh: String = "wh_jkt") = state.stock.first { it.sku == sku && it.warehouseId == wh }

    @Test
    fun paidOrderReservesStockWithoutTouchingPhysical() {
        val st = store()
        assertEquals(1, st.confirmPayment(setOf("od_1")))
        assertEquals(10, st.row().onHand)
        assertEquals(3, st.row().reserved)
        assertTrue(st.state.orders.first().stockReserved)
        assertEquals(7, st.stockOf(sku).available)
    }

    @Test
    fun handingToCourierTakesPhysicalStockAndReleasesReservation() {
        val st = store()
        st.confirmPayment(setOf("od_1"))
        st.arrangeShipment(setOf("od_1"))
        assertNotNull(st.state.orders.first().trackingNo)
        assertEquals(1, st.handToCourier(setOf("od_1")))
        assertEquals(7, st.row().onHand)
        assertEquals(0, st.row().reserved)
        val o = st.state.orders.first()
        assertTrue(o.stockDeducted)
        assertFalse(o.stockReserved)
        val mv = st.state.movements.last()
        assertEquals(MovementReason.ORDER_SHIPPED, mv.reason)
        assertEquals(-3, mv.delta)
        // Completing does not deduct twice.
        st.complete(setOf("od_1"))
        assertEquals(7, st.row().onHand)
    }

    @Test
    fun cancellingBeforeShippingReleasesReservation() {
        val st = store()
        st.confirmPayment(setOf("od_1"))
        st.arrangeShipment(setOf("od_1"))
        assertEquals(1, st.cancel(setOf("od_1")))
        assertEquals(10, st.row().onHand)
        assertEquals(0, st.row().reserved)
        assertEquals(OrderStatus.CANCELLED, st.state.orders.first().status)
    }

    @Test
    fun shippedOrdersCannotBeCancelled() {
        val st = store()
        st.confirmPayment(setOf("od_1"))
        st.arrangeShipment(setOf("od_1"))
        st.handToCourier(setOf("od_1"))
        assertEquals(0, st.cancel(setOf("od_1")))
        assertEquals(OrderStatus.SHIPPED, st.state.orders.first().status)
        assertEquals(7, st.row().onHand)
    }

    @Test
    fun pushedStockIsPhysicalMinusReservedTimesBuffer() {
        val st = store(state(onHand = 10, percent = 90))
        // floor(10 * 90%) = 9
        assertEquals(9, st.state.listings.first().stock)
        st.confirmPayment(setOf("od_1"))
        // floor((10 - 3) * 90%) = floor(6.3) = 6
        assertEquals(6, st.pushQty(sku))
        assertEquals(6, st.state.listings.first().stock)
        st.setStockPushPercent(50)
        assertEquals(3, st.state.listings.first().stock)
    }

    @Test
    fun physicalStockCannotGoBelowReserved() {
        val st = store()
        st.confirmPayment(setOf("od_1"))
        val error = st.adjustStock(sku, "wh_jkt", ErpStore.AdjustMode.SET, 2)
        assertNotNull(error)
        assertEquals(10, st.row().onHand)
        assertEquals(null, st.adjustStock(sku, "wh_jkt", ErpStore.AdjustMode.OUT, 7))
        assertEquals(3, st.row().onHand)
        assertEquals(0, st.state.listings.first().stock)
    }

    @Test
    fun seedAndPulledOrdersKeepTheInvariants() {
        val st = ErpStore(initial = Seed.build(now), random = Random(42), clock = { now })
        assertInvariants(st.state)
        val seededIds = st.state.orders.map { it.id }.toSet()
        repeat(5) { st.pullOrders() }
        val ids = st.state.orders.map { it.id }
        assertEquals("order ids are unique", ids.size, ids.toSet().size)
        assertTrue(st.state.orders.size > seededIds.size)
        val externalIds = st.state.orders.map { it.externalId }
        assertEquals("order numbers are unique", externalIds.size, externalIds.toSet().size)
        assertInvariants(st.state)
        // Process everything that is paid, then cancel the rest: invariants still hold.
        val paid = st.state.orders.filter { it.status == OrderStatus.TO_PROCESS }.map { it.id }.toSet()
        st.arrangeShipment(paid)
        st.handToCourier(paid)
        st.cancel(st.state.orders.map { it.id }.toSet())
        assertInvariants(st.state)
        val movementIds = st.state.movements.map { it.id }
        assertEquals("movement ids are unique", movementIds.size, movementIds.toSet().size)
    }

    private fun assertInvariants(s: ErpState) {
        for (row in s.stock) {
            val held = s.orders
                .filter { it.stockReserved && it.warehouseId == row.warehouseId }
                .sumOf { o -> o.items.filter { it.sku == row.sku }.sumOf { it.qty } }
            assertEquals("reserved ${row.sku}@${row.warehouseId}", held, row.reserved)
            assertTrue("0 <= reserved <= onHand for ${row.sku}@${row.warehouseId}", row.reserved in 0..row.onHand)
        }
        for (l in s.listings) {
            val mapped = l.sku ?: continue
            val rows = s.stock.filter { it.sku == mapped }
            val expected = ((rows.sumOf { it.onHand } - rows.sumOf { it.reserved }).coerceAtLeast(0).toLong() * s.stockPushPercent / 100).toInt()
            assertEquals("listing ${l.id} stock", expected, l.stock)
        }
    }
}
