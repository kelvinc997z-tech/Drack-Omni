package com.example.data

import kotlin.random.Random

/** Demo data, mirroring the web app's demo mode (web/lib/seed.ts). */
object Seed {
    val products = listOf(
        Product("KMJ-OXF-PTH-M", "Kemeja Oxford Putih - M", "Fashion Pria", 65_000, 129_000),
        Product("KMJ-OXF-PTH-L", "Kemeja Oxford Putih - L", "Fashion Pria", 65_000, 129_000),
        Product("KAO-BSC-HTM-L", "Kaos Basic Cotton Hitam - L", "Fashion Pria", 28_000, 59_000),
        Product("KAO-BSC-NAV-L", "Kaos Basic Cotton Navy - L", "Fashion Pria", 28_000, 59_000),
        Product("HDY-ZIP-ABU-XL", "Hoodie Zipper Abu - XL", "Fashion Pria", 95_000, 189_000),
        Product("GMS-RAYON-SAGE", "Gamis Rayon Sage", "Fashion Muslim", 85_000, 165_000),
        Product("HIJ-VOAL-MOCCA", "Hijab Voal Mocca", "Fashion Muslim", 18_000, 45_000),
        Product("CLN-CHINO-KRM-32", "Celana Chino Krem - 32", "Fashion Pria", 75_000, 149_000),
        Product("SPT-SNK-PTH-42", "Sepatu Sneakers Putih - 42", "Sepatu", 140_000, 279_000),
        Product("TAS-TOTE-CNV", "Tas Tote Canvas", "Aksesoris", 32_000, 75_000),
        Product("TOP-BUCKET-HTM", "Topi Bucket Hitam", "Aksesoris", 20_000, 49_000),
        Product("KOS-ANKLE-3P", "Kaos Kaki Ankle (3 Pasang)", "Aksesoris", 12_000, 35_000),
        Product("DMP-KULIT-CKL", "Dompet Kulit Cokelat", "Aksesoris", 55_000, 119_000),
        Product("JAM-ANLG-SLV", "Jam Tangan Analog Silver", "Aksesoris", 110_000, 239_000),
    )

    val stores = listOf(
        Store("st_shopee", Channel.SHOPEE, "Rumah Fashion (Shopee)"),
        Store("st_tiktok", Channel.TIKTOK, "Rumah Fashion (TikTok Shop)"),
        Store("st_tokped", Channel.TOKOPEDIA, "Rumah Fashion Official (Tokopedia)"),
    )

    val warehouses = listOf(
        Warehouse("wh_jkt", "Gudang Utama", "Jakarta"),
        Warehouse("wh_sby", "Gudang Cabang", "Surabaya"),
    )

    private val firstNames = listOf("Andi", "Budi", "Citra", "Dewi", "Eka", "Fajar", "Gita", "Hendra", "Indah", "Joko", "Lina", "Made", "Nur", "Putri", "Rizky", "Sari", "Wulan", "Yusuf")
    private val lastNames = listOf("Saputra", "Wijaya", "Lestari", "Pratama", "Hidayat", "Nugroho", "Siregar", "Kusuma", "Santoso")
    private val cities = listOf("Jakarta Selatan", "Bandung", "Surabaya", "Medan", "Semarang", "Yogyakarta", "Makassar", "Depok", "Bekasi", "Denpasar", "Malang")
    private val streets = listOf("Jl. Kemang Raya No. 18", "Jl. Sudirman Kav. 45", "Jl. Merdeka Barat No. 12", "Jl. Ahmad Yani No. 88", "Jl. Diponegoro No. 27", "Jl. Gatot Subroto No. 104", "Jl. Melati Indah Blok B3", "Jl. Pahlawan No. 9")
    private val itemNotes = listOf(
        "Tolong bungkus bubble wrap tebal",
        "Cek jahitan dan kancing sebelum kirim",
        "Bungkus kado + kartu ucapan selamat",
        "Kirim tanpa nota harga (dropship)",
        "Jika stok habis mohon konfirmasi dulu",
        "Sertakan ukuran cadangan bila tersedia",
    )
    private val couriers = mapOf(
        Channel.SHOPEE to listOf("SPX Express", "J&T Express", "JNE Reguler"),
        Channel.TIKTOK to listOf("J&T Express", "JNE Reguler", "SiCepat"),
        Channel.TOKOPEDIA to listOf("GoSend", "J&T Express", "AnterAja"),
    )

    fun buyer(rnd: Random) = "${firstNames.random(rnd)} ${lastNames.random(rnd)}" to cities.random(rnd)
    fun buyerPhone(rnd: Random) = "08${12 + rnd.nextInt(8)}-${1000 + rnd.nextInt(9000)}-${1000 + rnd.nextInt(9000)}"
    fun buyerAddress(rnd: Random, city: String) = "${streets.random(rnd)}, $city"
    fun itemNote(rnd: Random): String? = if (rnd.nextDouble() < 0.45) itemNotes.random(rnd) else null
    fun courier(rnd: Random, channel: Channel) = couriers.getValue(channel).random(rnd)

    fun orderNumber(channel: Channel, seq: Long) = when (channel) {
        Channel.SHOPEE -> "2611${(100_000 + seq * 37).toString().padStart(8, '0')}"
        Channel.TIKTOK -> "5779${(100_000 + seq * 37).toString().padStart(8, '0')}"
        Channel.TOKOPEDIA -> "INV/2611/${(100_000 + seq * 37).toString().padStart(8, '0')}"
    }

    fun build(now: Long = System.currentTimeMillis()): ErpState {
        val rnd = Random(20261113)
        val day = 24L * 3600 * 1000

        val listings = mutableListOf<Listing>()
        var seq = 1
        for (store in stores) for (p in products) {
            if (store.channel == Channel.TOKOPEDIA && rnd.nextDouble() < 0.25) continue
            val delta = when (store.channel) { Channel.SHOPEE -> 0L; Channel.TIKTOK -> -2_000L; Channel.TOKOPEDIA -> 1_000L }
            listings += Listing("ls_${seq++}", store.id, p.sku, p.name, p.price + delta, 0)
        }
        listings += Listing("ls_${seq++}", "st_shopee", null, "[BUNDLING] Kaos Basic Isi 2 Hitam+Navy", 109_000, 15)
        listings += Listing("ls_${seq}", "st_tiktok", null, "Kemeja Oxford Putih Premium Slimfit", 135_000, 8)

        val stock = mutableListOf<StockRow>()
        for (p in products) {
            stock += StockRow(p.sku, "wh_jkt", 20 + rnd.nextInt(90), 0)
            stock += StockRow(p.sku, "wh_sby", rnd.nextInt(30), 0)
        }
        fun setOnHand(sku: String, wh: String, v: Int) {
            val i = stock.indexOfFirst { it.sku == sku && it.warehouseId == wh }
            stock[i] = stock[i].copy(onHand = v)
        }
        setOnHand("JAM-ANLG-SLV", "wh_jkt", 4); setOnHand("JAM-ANLG-SLV", "wh_sby", 0)
        setOnHand("SPT-SNK-PTH-42", "wh_jkt", 7); setOnHand("SPT-SNK-PTH-42", "wh_sby", 1)

        val orders = mutableListOf<Order>()
        val movements = mutableListOf<StockMovement>()
        var orderSeq = 1L
        for (d in 29 downTo 0) {
            val perDay = 6 + rnd.nextInt(10) + if (d < 7) 3 else 0
            repeat(perDay) {
                val store = stores[if (rnd.nextDouble() < 0.45) 0 else if (rnd.nextDouble() < 0.6) 1 else 2]
                val pool = listings.filter { it.storeId == store.id && it.sku != null }
                val items = mutableListOf<OrderItem>()
                repeat(if (rnd.nextDouble() < 0.75) 1 else 2) {
                    val l = pool.random(rnd)
                    if (items.none { it.sku == l.sku }) {
                        items += OrderItem(l.sku, l.title, if (rnd.nextDouble() < 0.8) 1 else 2, l.price, note = itemNote(rnd))
                    }
                }
                val status = when {
                    d >= 4 -> if (rnd.nextDouble() < 0.94) OrderStatus.COMPLETED else OrderStatus.CANCELLED
                    d >= 2 -> if (rnd.nextDouble() < 0.85) OrderStatus.SHIPPED else OrderStatus.COMPLETED
                    d == 1 -> if (rnd.nextDouble() < 0.5) OrderStatus.READY_TO_SHIP else OrderStatus.SHIPPED
                    else -> if (rnd.nextDouble() < 0.15) OrderStatus.UNPAID else if (rnd.nextDouble() < 0.7) OrderStatus.TO_PROCESS else OrderStatus.READY_TO_SHIP
                }
                val (buyer, city) = buyer(rnd)
                val phone = buyerPhone(rnd)
                val address = buyerAddress(rnd, city)
                val hasTracking = status in setOf(OrderStatus.READY_TO_SHIP, OrderStatus.SHIPPED, OrderStatus.COMPLETED)
                val createdAt = now - d * day - rnd.nextLong(20L * 3600 * 1000)
                val extId = orderNumber(store.channel, orderSeq)
                val warehouseId = if (rnd.nextDouble() < 0.8) "wh_jkt" else "wh_sby"
                val deducted = status == OrderStatus.SHIPPED || status == OrderStatus.COMPLETED
                orders += Order(
                    id = "od_$orderSeq",
                    externalId = extId,
                    storeId = store.id,
                    createdAt = createdAt,
                    buyer = buyer,
                    city = city,
                    items = items,
                    shippingFee = 9_000L + rnd.nextInt(4) * 3_000L,
                    status = status,
                    courier = courier(rnd, store.channel),
                    trackingNo = if (hasTracking) "TRK${9_000_000 + orderSeq * 13}" else null,
                    warehouseId = warehouseId,
                    stockReserved = false,
                    // Historic shipped orders are already reflected in the initial stock.
                    stockDeducted = deducted,
                    buyerPhone = phone,
                    buyerAddress = address,
                )
                if (deducted) {
                    for (it in items) {
                        val sku = it.sku ?: continue
                        movements += StockMovement(
                            id = "mv_${movements.size + 1}",
                            at = createdAt,
                            sku = sku,
                            warehouseId = warehouseId,
                            delta = -it.qty,
                            reason = MovementReason.ORDER_SHIPPED,
                            note = "Pesanan $extId",
                        )
                    }
                }
                orderSeq++
            }
        }

        // Reserve stock for paid-but-not-shipped orders.
        for ((i, o) in orders.withIndex()) {
            if (o.status == OrderStatus.TO_PROCESS || o.status == OrderStatus.READY_TO_SHIP) {
                for (it in o.items) {
                    val idx = stock.indexOfFirst { s -> s.sku == it.sku && s.warehouseId == o.warehouseId }
                    if (idx >= 0) stock[idx] = stock[idx].copy(reserved = stock[idx].reserved + it.qty)
                }
                orders[i] = o.copy(stockReserved = true)
            }
        }
        for ((i, s) in stock.withIndex()) if (s.reserved > s.onHand) stock[i] = s.copy(onHand = s.reserved)

        // Add realistic mid-month restock events for SKUs with sufficient current + post-restock volume.
        val restockSpecs = listOf(
            Triple("KMJ-OXF-PTH-M", 16, 25),
            Triple("KAO-BSC-HTM-L", 12, 30),
            Triple("HIJ-VOAL-MOCCA", 18, 24),
            Triple("GMS-RAYON-SAGE", 14, 20),
            Triple("SPT-SNK-PTH-42", 21, 15),
        )
        for ((sku, daysAgo, qty) in restockSpecs) {
            val restockAt = now - daysAgo * day
            val currentOnHand = stock.filter { it.sku == sku }.sumOf { it.onHand }
            val soldSince = movements.filter { it.sku == sku && it.at >= restockAt }.sumOf { -it.delta }
            if (currentOnHand + soldSince >= qty + 4) {
                movements += StockMovement(
                    id = "mv_${movements.size + 1}",
                    at = restockAt,
                    sku = sku,
                    warehouseId = "wh_jkt",
                    delta = qty,
                    reason = MovementReason.ADJUST_IN,
                    note = "Restock supplier",
                )
            }
        }

        val previousAuditAt = now - 30L * day
        val seededAuditEntries = products.take(6).mapIndexed { index, product ->
            val row = stock.firstOrNull { it.sku == product.sku && it.warehouseId == "wh_jkt" }
            val sysQty = row?.onHand ?: 10
            val resQty = row?.reserved ?: 0
            val delta = when (index) {
                1 -> -2
                4 -> 1
                else -> 0
            }
            val physQty = maxOf(resQty, sysQty + delta)
            StockAuditEntry(
                sku = product.sku,
                productName = product.name,
                warehouseId = "wh_jkt",
                systemOnHand = sysQty,
                reservedQty = resQty,
                physicalCount = physQty,
                unitCost = product.cost,
                note = when {
                    physQty < sysQty -> "Selisih rak display"
                    physQty > sysQty -> "Stok retur belum tercatat"
                    else -> ""
                },
            )
        }
        val seededAudit = StockAuditSession(
            id = "aud_seed_1",
            warehouseId = "wh_jkt",
            warehouseName = warehouses.first().name,
            auditedAt = previousAuditAt,
            auditorNote = "Opname rutin bulanan Gudang Utama",
            appliedToSystem = true,
            entries = seededAuditEntries,
        )
        val seededSchedule = StockAuditSchedule(
            enabled = true,
            frequency = AuditScheduleFrequency.MONTHLY,
            lastCompletedAt = previousAuditAt,
            nextDueAt = now,
        )

        return ErpState(
            stores = stores,
            warehouses = warehouses,
            products = products,
            stock = stock,
            listings = listings,
            orders = orders.sortedByDescending { it.createdAt },
            movements = movements.sortedBy { it.at },
            auditSchedule = seededSchedule,
            auditHistory = listOf(seededAudit),
        )
    }
}
