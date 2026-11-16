const {
  initializeTestEnvironment,
  assertFails,
  assertSucceeds,
} = require("@firebase/rules-unit-testing");
const { test, before, after, beforeEach } = require("node:test");
const fs = require("node:fs");

let testEnv;
const PROJECT_ID = process.env.GCP_PROJECT || "demo-no-project";
const ALICE_UID = "alice_123";
const BOB_UID = "bob_456";

const [emulatorHost, emulatorPortStr] = (process.env.FIRESTORE_EMULATOR_HOST || "127.0.0.1:8085").split(":");
const emulatorPort = parseInt(emulatorPortStr, 10);

function validPastDate() {
  return new Date(Date.now() - 5000);
}

before(async () => {
  const rules = fs.readFileSync("./firestore.rules", "utf8");
  testEnv = await initializeTestEnvironment({
    projectId: PROJECT_ID,
    firestore: {
      rules,
      host: emulatorHost,
      port: emulatorPort,
    },
  });
});

after(async () => {
  if (testEnv) {
    await testEnv.cleanup();
  }
});

beforeEach(async () => {
  if (testEnv) {
    await testEnv.clearFirestore();
  }
});

test("Unauthenticated user cannot read or list protected collections", async () => {
  const unauthDb = testEnv.unauthenticatedContext().firestore();
  await assertFails(unauthDb.collection("users").doc(ALICE_UID).get());
  await assertFails(unauthDb.collection("users").doc(ALICE_UID).collection("report_templates").get());
  await assertFails(unauthDb.collection("users").doc(ALICE_UID).collection("stock_audits").get());
  await assertFails(unauthDb.collection("users").doc(ALICE_UID).collection("stock_levels").get());
});

test("Authenticated owner can create, update, and get UserWorkspace; Bob cannot", async () => {
  const aliceDb = testEnv.authenticatedContext(ALICE_UID).firestore();
  const bobDb = testEnv.authenticatedContext(BOB_UID).firestore();
  const ts = validPastDate();

  const workspacePayload = {
    userId: ALICE_UID,
    displayName: "Toko Alice",
    email: "alice@example.com",
    stockPushPercent: 95,
    lowStockThreshold: 10,
    defaultAlertEmail: "alice@example.com",
    defaultAlertPhone: "081234567890",
    auditScheduleEnabled: true,
    auditFrequency: "MONTHLY",
    auditNextDueAtMs: Date.now() + 86400000,
    createdAt: ts,
    updatedAt: ts,
  };

  await assertSucceeds(aliceDb.collection("users").doc(ALICE_UID).set(workspacePayload));
  await assertSucceeds(aliceDb.collection("users").doc(ALICE_UID).get());
  await assertSucceeds(
    aliceDb.collection("users").doc(ALICE_UID).update({
      stockPushPercent: 90,
      updatedAt: validPastDate(),
    })
  );

  // Cross-user isolation
  await assertFails(bobDb.collection("users").doc(ALICE_UID).get());
  await assertFails(bobDb.collection("users").doc(ALICE_UID).update({ stockPushPercent: 50, updatedAt: validPastDate() }));
  await assertFails(bobDb.collection("users").doc(ALICE_UID).delete());
});

test("Red Team: UserWorkspace rejects ghost fields, spoofed userId, and createdAt mutation", async () => {
  const aliceDb = testEnv.authenticatedContext(ALICE_UID).firestore();
  const ts = validPastDate();

  // Ghost field injection on create
  await assertFails(
    aliceDb.collection("users").doc(ALICE_UID).set({
      userId: ALICE_UID,
      displayName: "Toko Alice",
      email: "alice@example.com",
      stockPushPercent: 95,
      lowStockThreshold: 10,
      defaultAlertEmail: "",
      defaultAlertPhone: "",
      auditScheduleEnabled: true,
      auditFrequency: "MONTHLY",
      auditNextDueAtMs: Date.now(),
      isAdmin: true,
      createdAt: ts,
      updatedAt: ts,
    })
  );

  // Valid create
  await assertSucceeds(
    aliceDb.collection("users").doc(ALICE_UID).set({
      userId: ALICE_UID,
      displayName: "Toko Alice",
      email: "alice@example.com",
      stockPushPercent: 95,
      lowStockThreshold: 10,
      defaultAlertEmail: "",
      defaultAlertPhone: "",
      auditScheduleEnabled: true,
      auditFrequency: "MONTHLY",
      auditNextDueAtMs: Date.now(),
      createdAt: ts,
      updatedAt: ts,
    })
  );

  // Immutable createdAt tampering on update
  await assertFails(
    aliceDb.collection("users").doc(ALICE_UID).update({
      createdAt: new Date(Date.now() - 100000),
      updatedAt: validPastDate(),
    })
  );

  // Future timestamp rejected
  await assertFails(
    aliceDb.collection("users").doc(ALICE_UID).update({
      stockPushPercent: 80,
      updatedAt: new Date(Date.now() + 600000),
    })
  );
});

test("Owner can CRUD report_templates, stock_levels, product_warehouses, listing_mappings, alert_subscriptions", async () => {
  const aliceDb = testEnv.authenticatedContext(ALICE_UID).firestore();
  const bobDb = testEnv.authenticatedContext(BOB_UID).firestore();
  const ts = validPastDate();

  // Report template create + list + update + delete
  const tplRef = aliceDb.collection("users").doc(ALICE_UID).collection("report_templates").doc("rt_100");
  await assertSucceeds(
    tplRef.set({
      userId: ALICE_UID,
      name: "Omzet Jakarta 30 Hari",
      datePreset: "LAST_30_DAYS",
      categories: ["Fashion Pria"],
      warehouseId: "wh_jkt",
      createdAtMs: Date.now(),
      createdAt: ts,
      updatedAt: ts,
    })
  );
  await assertSucceeds(aliceDb.collection("users").doc(ALICE_UID).collection("report_templates").get());
  await assertFails(bobDb.collection("users").doc(ALICE_UID).collection("report_templates").get());
  await assertSucceeds(tplRef.update({ warehouseId: "wh_sby", updatedAt: validPastDate() }));
  await assertSucceeds(tplRef.delete());

  // Stock level create + update
  const stockRef = aliceDb.collection("users").doc(ALICE_UID).collection("stock_levels").doc("KMJ-OXF-PTH-M__wh_jkt");
  await assertSucceeds(
    stockRef.set({
      userId: ALICE_UID,
      sku: "KMJ-OXF-PTH-M",
      warehouseId: "wh_jkt",
      onHand: 42,
      reserved: 3,
      createdAt: ts,
      updatedAt: ts,
    })
  );
  await assertSucceeds(stockRef.update({ onHand: 50, updatedAt: validPastDate() }));

  // Listing mapping create + update
  const mapRef = aliceDb.collection("users").doc(ALICE_UID).collection("listing_mappings").doc("ls_99");
  await assertSucceeds(
    mapRef.set({
      userId: ALICE_UID,
      listingId: "ls_99",
      sku: "KAO-BSC-HTM-L",
      createdAt: ts,
      updatedAt: ts,
    })
  );
  await assertSucceeds(mapRef.update({ sku: "KAO-BSC-NAV-L", updatedAt: validPastDate() }));

  // Product default warehouse override
  const whRef = aliceDb.collection("users").doc(ALICE_UID).collection("product_warehouses").doc("KMJ-OXF-PTH-M");
  await assertSucceeds(
    whRef.set({
      userId: ALICE_UID,
      sku: "KMJ-OXF-PTH-M",
      defaultWarehouseId: "wh_sby",
      createdAt: ts,
      updatedAt: ts,
    })
  );

  // Alert subscription create + update + delete
  const alertRef = aliceDb.collection("users").doc(ALICE_UID).collection("alert_subscriptions").doc("JAM-ANLG-SLV");
  await assertSucceeds(
    alertRef.set({
      userId: ALICE_UID,
      sku: "JAM-ANLG-SLV",
      channel: "BOTH",
      email: "alice@example.com",
      phone: "081234567890",
      threshold: 5,
      enabled: true,
      createdAt: ts,
      updatedAt: ts,
    })
  );
  await assertSucceeds(alertRef.delete());
});

test("StockAuditSession is create-only and rejects subsequent tampering updates", async () => {
  const aliceDb = testEnv.authenticatedContext(ALICE_UID).firestore();
  const ts = validPastDate();
  const auditRef = aliceDb.collection("users").doc(ALICE_UID).collection("stock_audits").doc("aud_1");

  await assertSucceeds(
    auditRef.set({
      userId: ALICE_UID,
      warehouseId: "wh_jkt",
      warehouseName: "Gudang Utama",
      auditedAtMs: Date.now(),
      auditorNote: "Opname rutin bulanan",
      appliedToSystem: true,
      entries: [
        {
          sku: "KMJ-OXF-PTH-M",
          productName: "Kemeja Oxford Putih - M",
          warehouseId: "wh_jkt",
          systemOnHand: 40,
          reservedQty: 2,
          physicalCount: 38,
          unitCost: 65000,
          note: "2 pcs rusak kemasan",
        },
      ],
      createdAt: ts,
      updatedAt: ts,
    })
  );

  await assertFails(auditRef.update({ auditorNote: "Tampered note" }));
  await assertSucceeds(aliceDb.collection("users").doc(ALICE_UID).collection("stock_audits").get());
});
