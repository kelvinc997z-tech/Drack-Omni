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
    val defaultWarehouseId: String = "wh_jkt",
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

data class OrderItem(
    val sku: String?,
    val name: String,
    val qty: Int,
    val price: Long,
    val note: String? = null,
)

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
    val buyerPhone: String? = null,
    val buyerAddress: String? = null,
) {
    val subtotal: Long get() = items.sumOf { it.price * it.qty }
    val total: Long get() = subtotal + shippingFee
}

enum class MovementReason(val label: String) {
    INITIAL("Stok awal"),
    ADJUST_IN("Barang masuk"),
    ADJUST_OUT("Barang keluar"),
    OPNAME("Stock opname"),
    ORDER_SHIPPED("Pesanan dikirim"),
    TRANSFER("Transfer"),
}

data class StockMovement(
    val id: String,
    val at: Long,
    val sku: String,
    val warehouseId: String,
    val delta: Int,
    val reason: MovementReason,
    val note: String,
)

enum class AlertChannel(val label: String) {
    EMAIL("Email"),
    SMS("SMS"),
    BOTH("Email & SMS"),
}

data class StockAlertSubscription(
    val sku: String,
    val channel: AlertChannel,
    val email: String,
    val phone: String,
    val threshold: Int,
    val enabled: Boolean = true,
    val lastTriggeredAt: Long? = null,
    val lastTriggeredAvailable: Int? = null,
)

data class StockAlertDispatch(
    val id: String,
    val sku: String,
    val productName: String,
    val available: Int,
    val threshold: Int,
    val channel: AlertChannel,
    val email: String,
    val phone: String,
    val triggeredAt: Long,
    val systemNotified: Boolean,
)

enum class AgentWeekday(
    val calendarDay: Int,
    val shortLabel: String,
    val fullLabel: String,
) {
    MONDAY(java.util.Calendar.MONDAY, "Sen", "Senin"),
    TUESDAY(java.util.Calendar.TUESDAY, "Sel", "Selasa"),
    WEDNESDAY(java.util.Calendar.WEDNESDAY, "Rab", "Rabu"),
    THURSDAY(java.util.Calendar.THURSDAY, "Kam", "Kamis"),
    FRIDAY(java.util.Calendar.FRIDAY, "Jum", "Jumat"),
    SATURDAY(java.util.Calendar.SATURDAY, "Sab", "Sabtu"),
    SUNDAY(java.util.Calendar.SUNDAY, "Min", "Minggu"),
}

data class AgentScheduleConfig(
    val enabled: Boolean = false,
    val activeDays: Set<AgentWeekday> = setOf(
        AgentWeekday.MONDAY,
        AgentWeekday.TUESDAY,
        AgentWeekday.WEDNESDAY,
        AgentWeekday.THURSDAY,
        AgentWeekday.FRIDAY,
    ),
    val startHour: Int = 8,
    val endHour: Int = 17,
    val autoProcessDirect: Boolean = true,
    val autoConfirmUnpaid: Boolean = false,
    val autoAdvanceShipped: Boolean = false,
    val lastRunAt: Long? = null,
    val lastRunSummary: String? = null,
)

enum class AgentOrderDecisionType(val label: String) {
    CONFIRM_PAYMENT("Konfirmasi Bayar"),
    ARRANGE_SHIPMENT("Siapkan Pengiriman"),
    HAND_TO_COURIER("Serahkan ke Kurir"),
    HOLD("Tahan untuk Tinjauan"),
}

data class AgentOrderAction(
    val orderId: String,
    val externalId: String,
    val decision: AgentOrderDecisionType,
    val reason: String,
    val priority: String,
    val executed: Boolean,
)

data class AgentRunLog(
    val id: String,
    val runAt: Long,
    val triggeredBySchedule: Boolean,
    val summary: String,
    val processedCount: Int,
    val heldCount: Int,
    val riskAlert: String?,
    val actions: List<AgentOrderAction>,
)

enum class ReportDatePreset(val label: String, val daysBack: Int?) {
    TODAY("Hari Ini", 1),
    LAST_7_DAYS("7 Hari", 7),
    LAST_14_DAYS("14 Hari", 14),
    LAST_30_DAYS("30 Hari", 30),
    LAST_90_DAYS("90 Hari", 90),
    THIS_MONTH("Bulan ini", null),
    LAST_MONTH("Bulan lalu", null),
    THIS_YEAR("Tahun ini", null),
    CUSTOM("Rentang Kustom", null),
}

data class ReportTemplate(
    val id: String,
    val name: String,
    val datePreset: ReportDatePreset,
    val customStartMs: Long? = null,
    val customEndMs: Long? = null,
    val categories: Set<String> = emptySet(),
    val warehouseId: String? = null,
    val createdAt: Long = System.currentTimeMillis(),
)

enum class AuditScheduleFrequency(val label: String, val intervalDays: Int) {
    WEEKLY("Mingguan", 7),
    BIWEEKLY("2 Mingguan", 14),
    MONTHLY("Bulanan", 30),
    QUARTERLY("Kuartalan", 90),
}

data class StockAuditSchedule(
    val enabled: Boolean = true,
    val frequency: AuditScheduleFrequency = AuditScheduleFrequency.MONTHLY,
    val lastCompletedAt: Long? = null,
    val nextDueAt: Long = System.currentTimeMillis(),
)

data class StockAuditEntry(
    val sku: String,
    val productName: String,
    val warehouseId: String,
    val systemOnHand: Int,
    val reservedQty: Int,
    val physicalCount: Int,
    val unitCost: Long,
    val note: String = "",
) {
    val varianceUnits: Int get() = physicalCount - systemOnHand
    val varianceValueIdr: Long get() = varianceUnits.toLong() * unitCost
}

data class StockAuditSession(
    val id: String,
    val warehouseId: String,
    val warehouseName: String,
    val auditedAt: Long,
    val auditorNote: String,
    val appliedToSystem: Boolean,
    val entries: List<StockAuditEntry>,
) {
    val totalSkusChecked: Int get() = entries.size
    val matchedCount: Int get() = entries.count { it.varianceUnits == 0 }
    val discrepancyCount: Int get() = entries.count { it.varianceUnits != 0 }
    val surplusCount: Int get() = entries.count { it.varianceUnits > 0 }
    val shortageCount: Int get() = entries.count { it.varianceUnits < 0 }
    val netVarianceUnits: Int get() = entries.sumOf { it.varianceUnits }
    val netVarianceValueIdr: Long get() = entries.sumOf { it.varianceValueIdr }
}

data class ErpState(
    val stores: List<Store>,
    val warehouses: List<Warehouse>,
    val products: List<Product>,
    val stock: List<StockRow>,
    val listings: List<Listing>,
    val orders: List<Order>,
    val movements: List<StockMovement> = emptyList(),
    /** Percent of available stock advertised on marketplaces (buffer against oversell). */
    val stockPushPercent: Int = 100,
    val lowStockThreshold: Int = 10,
    val alertSubscriptions: List<StockAlertSubscription> = emptyList(),
    val alertDispatches: List<StockAlertDispatch> = emptyList(),
    val defaultAlertEmail: String = "",
    val defaultAlertPhone: String = "",
    val agentSchedule: AgentScheduleConfig = AgentScheduleConfig(),
    val agentLogs: List<AgentRunLog> = emptyList(),
    val reportTemplates: List<ReportTemplate> = emptyList(),
    val auditSchedule: StockAuditSchedule = StockAuditSchedule(),
    val auditHistory: List<StockAuditSession> = emptyList(),
    /** Next number for generated ids, order numbers and tracking numbers (no clock-based ids). */
    val nextSeq: Long = 1,
)

data class StockSummary(val onHand: Int, val reserved: Int) {
    val available: Int get() = maxOf(0, onHand - reserved)
}
