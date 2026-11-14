package com.example.data

enum class Channel(val label: String, val color: Long) {
    SHOPEE("Shopee", 0xFFEE4D2D),
    TIKTOK("TikTok Shop", 0xFF111827),
    TOKOPEDIA("Tokopedia", 0xFF06A015),
}

enum class OrderStatus(val label: String) {
    UNPAID("Belum Bayar"),
    TO_PROCESS("Perlu Diproses"),
    READY_TO_SHIP("Siap Kirim"),
    SHIPPED("Dalam Pengiriman"),
    COMPLETED("Selesai"),
    CANCELLED("Dibatalkan"),
}

data class Store(val id: String, val channel: Channel, val name: String)

data class Warehouse(val id: String, val name: String, val city: String)

data class Product(
    val sku: String,
    val name: String,
    val category: String,
    val cost: Long,
    val price: Long,
)

data class StockRow(val sku: String, val warehouseId: String, val onHand: Int, val reserved: Int)

data class Listing(
    val id: String,
    val storeId: String,
    val sku: String?,
    val title: String,
    val price: Long,
    val stock: Int,
)

data class OrderItem(val sku: String?, val name: String, val qty: Int, val price: Long)

data class Order(
    val id: String,
    val externalId: String,
    val storeId: String,
    val createdAt: Long,
    val buyer: String,
    val city: String,
    val items: List<OrderItem>,
    val shippingFee: Long,
    val status: OrderStatus,
    val courier: String,
    val trackingNo: String?,
    val warehouseId: String,
    /** Stock reserved (paid, not yet shipped). */
    val stockReserved: Boolean,
    /** Stock deducted from on-hand (handed to courier). */
    val stockDeducted: Boolean,
) {
    val subtotal: Long get() = items.sumOf { it.price * it.qty }
    val total: Long get() = subtotal + shippingFee
}

data class ErpState(
    val stores: List<Store>,
    val warehouses: List<Warehouse>,
    val products: List<Product>,
    val stock: List<StockRow>,
    val listings: List<Listing>,
    val orders: List<Order>,
    /** Percent of available stock advertised on marketplaces (buffer against oversell). */
    val stockPushPercent: Int = 100,
    val lowStockThreshold: Int = 10,
)

data class StockSummary(val onHand: Int, val reserved: Int) {
    val available: Int get() = maxOf(0, onHand - reserved)
}
