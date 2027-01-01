import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import mongoose from 'mongoose';
import request from 'supertest';
import { calculateInvoiceTotals, calculateSqMtr } from '../utils/gstCalculator.js';
import { numberToWordsINR } from '../utils/numberToWords.js';
import { createApp } from '../app.js';
import { ensureSeedData } from '../scripts/seed.js';

const TEST_MONGO_URI = process.env.TEST_MONGODB_URI || 'mongodb://127.0.0.1:27017/gst_ply_erp_test';

describe('GST & Plywood Calculation Unit Tests', () => {
  it('computes SQMTR accurately for plywood dimensions', () => {
    expect(calculateSqMtr(2.44, 1.22, 10)).toBe(29.768);
    expect(calculateSqMtr(2.14, 1.22, 20)).toBe(52.216);
    // Feet -> Sq.Ft. -> convert to Sq.Mtr. using 10.7639104167 factor
    expect(calculateSqMtr(8, 4, 2, 'ft', 'Sq.Ft.')).toBe(5.946);
    expect(calculateSqMtr(8, 4, 1, 'ft', 'Sq.Mtr.')).toBe(2.973);
  });

  it('bills identical whole-sheet Sq.Ft. value (32) whether entered in meters (2.44x1.22) or feet (8x4)', () => {
    const res = calculateInvoiceTotals({
      companyStateCode: '27',
      placeOfSupplyStateCode: '27',
      items: [
        {
          productName: '18MM Plywood',
          unit: 'Sq.Ft.',
          sizeA: 8,
          sizeB: 4,
          sizeUnit: 'ft',
          quantity: 1,
          useSqMtr: false,
          rate: 240,
          gstPercent: 18,
        },
        {
          productName: '12MM Plywood',
          unit: 'Sq.Mtr.',
          sizeA: 2.44,
          sizeB: 1.22,
          sizeUnit: 'm',
          quantity: 1,
          useSqMtr: false,
          rate: 240,
          gstPercent: 18,
        },
      ],
    });
    expect(res.items[0].sqFt).toBe(32);
    expect(res.items[0].sqMtr).toBe(2.973);
    expect(res.items[0].billableQty).toBe(32);
    expect(res.items[0].taxableValue).toBe(7680);
    expect(res.items[0].totalAmount).toBe(9062.4);
    expect(res.items[1].sqMtr).toBe(2.977);
    expect(res.items[1].sqFt).toBe(32);
    expect(res.items[1].billableQty).toBe(32);
    expect(res.items[1].taxableValue).toBe(7680);
    expect(res.items[1].totalAmount).toBe(9062.4);
  });

  it('calculates intra-state CGST + SGST, multiple slabs, discounts, and rounding', () => {
    const res = calculateInvoiceTotals({
      companyStateCode: '27',
      placeOfSupplyStateCode: '27',
      items: [
        {
          productName: '18MM Plywood',
          unit: 'Sq.Mtr.',
          sizeA: 2.44,
          sizeB: 1.22,
          quantity: 10,
          rate: 77,
          gstPercent: 18,
          discountPercent: 0,
        },
        {
          productName: 'GI Pipe',
          unit: 'nos',
          quantity: 2,
          rate: 520,
          gstPercent: 5,
          discountPercent: 10,
        },
      ],
    });

    expect(res.supplyType).toBe('INTRA_STATE');
    expect(res.items[0].sqMtr).toBe(29.768);
    expect(res.items[0].sqFt).toBe(320);
    expect(res.items[0].billableQty).toBe(320);
    expect(res.items[0].taxableValue).toBe(24640);
    expect(res.items[1].taxableValue).toBe(936);
    expect(res.slabBreakdown.length).toBe(2);
    expect(res.cgstTotal + res.sgstTotal).toBe(res.taxTotal);
    expect(res.igstTotal).toBe(0);
    expect(Number.isInteger(res.grandTotal)).toBe(true);
  });

  it('splits GST equally into CGST + SGST even when state codes differ', () => {
    const res = calculateInvoiceTotals({
      companyStateCode: '27',
      placeOfSupplyStateCode: '29',
      items: [{ productName: 'Laminate', unit: 'nos', quantity: 10, rate: 1000, gstPercent: 18 }],
    });
    expect(res.supplyType).toBe('INTRA_STATE');
    expect(res.igstTotal).toBe(0);
    expect(res.cgstTotal).toBe(900);
    expect(res.sgstTotal).toBe(900);
    expect(res.taxTotal).toBe(1800);
    expect(res.grandTotal).toBe(11800);
  });

  it('converts INR totals to Indian currency words', () => {
    expect(numberToWordsINR(10714)).toBe('Ten Thousand Seven Hundred Fourteen Rupees Only');
    expect(numberToWordsINR(125.5)).toBe('One Hundred Twenty Five Rupees and Fifty Paise Only');
  });
});

describe('MERN ERP API Integration Tests', () => {
  const app = createApp();
  let token = '';
  let companyId = '';
  let fyId = '';
  let customerId = '';
  let supplierId = '';
  let productId = '';
  let invoiceId = '';

  beforeAll(async () => {
    await mongoose.connect(TEST_MONGO_URI);
    await mongoose.connection.dropDatabase();
    const { company } = await ensureSeedData();
    companyId = String(company._id);
  });

  afterAll(async () => {
    await mongoose.connection.dropDatabase();
    await mongoose.disconnect();
  });

  const authReq = () => ({
    Authorization: `Bearer ${token}`,
    'x-company-id': companyId,
    'x-fy-id': fyId,
  });

  it('rejects unauthenticated requests and invalid logins', async () => {
    const unauth = await request(app).get('/api/customers');
    expect(unauth.status).toBe(401);

    const badLogin = await request(app).post('/api/auth/login').send({ username: 'admin', password: 'wrong' });
    expect(badLogin.status).toBe(401);
  });

  it('logs in with valid seeded admin credentials', async () => {
    const res = await request(app).post('/api/auth/login').send({ username: 'admin', password: 'Admin@123' });
    expect(res.status).toBe(200);
    expect(res.body.token).toBeTruthy();
    token = res.body.token;
    fyId = res.body.financialYears[0]._id;
  });

  it('creates Customer, Supplier, and Product and prevents duplicate codes', async () => {
    const cRes = await request(app)
      .post('/api/customers')
      .set(authReq())
      .send({ code: 'C001', name: 'Test Ply Buyer', state: 'Maharashtra', stateCode: '27', gstin: '27ABCDE1234F1Z5' });
    expect(cRes.status).toBe(201);
    customerId = cRes.body.data._id;

    const dupRes = await request(app)
      .post('/api/customers')
      .set(authReq())
      .send({ code: 'C001', name: 'Dup Buyer' });
    expect(dupRes.status).toBe(409);

    const sRes = await request(app)
      .post('/api/suppliers')
      .set(authReq())
      .send({ code: 'S001', name: 'Test Timber Mill', state: 'Maharashtra', stateCode: '27' });
    expect(sRes.status).toBe(201);
    supplierId = sRes.body.data._id;

    const pRes = await request(app)
      .post('/api/products')
      .set(authReq())
      .send({
        productCode: 'PLY18',
        name: '18MM Marine Ply',
        unit: 'Sq.Mtr.',
        sizeA: 2.44,
        sizeB: 1.22,
        purchaseRate: 250,
        salesRate: 300,
        gstPercent: 18,
        openingQty: 50,
        minStockLevel: 10,
      });
    expect(pRes.status).toBe(201);
    productId = pRes.body.data._id;
  });

  it('creates Purchase Invoice (stock inward) and Sales Invoice (stock outward + PDF)', async () => {
    const pur = await request(app)
      .post('/api/purchases')
      .set(authReq())
      .send({
        supplierId,
        supplierName: 'Test Timber Mill',
        paymentMode: 'CREDIT',
        items: [{ productId, productName: '18MM Marine Ply', unit: 'Sq.Mtr.', sizeA: 2.44, sizeB: 1.22, quantity: 10, rate: 250, gstPercent: 18 }],
      });
    expect(pur.status).toBe(201);

    const inv = await request(app)
      .post('/api/sales')
      .set(authReq())
      .send({
        customerId,
        customerName: 'Test Ply Buyer',
        customerGstin: '27ABCDE1234F1Z5',
        paymentMode: 'CREDIT',
        items: [{ productId, productName: '18MM Marine Ply', unit: 'Sq.Mtr.', sizeA: 2.44, sizeB: 1.22, quantity: 5, rate: 300, gstPercent: 18 }],
      });
    expect(inv.status).toBe(201);
    invoiceId = inv.body.data._id;
    expect(inv.body.data.invoiceNumber).toMatch(/^INV-/);

    // Stock should be 50 + 10 - 5 = 55
    const prodCheck = await request(app).get(`/api/products?search=PLY18`).set(authReq());
    expect(prodCheck.body.data[0].currentStock).toBe(55);

    // PDF generation works
    const pdfRes = await request(app).get(`/api/sales/${invoiceId}/pdf`).set(authReq());
    expect(pdfRes.status).toBe(200);
    expect(pdfRes.headers['content-type']).toContain('application/pdf');
  });

  it('validates sales return quantities and creates valid credit note', async () => {
    const badRet = await request(app)
      .post('/api/sales/returns')
      .set(authReq())
      .send({
        originalInvoiceId: invoiceId,
        customerId,
        customerName: 'Test Ply Buyer',
        items: [{ productId, productName: '18MM Marine Ply', quantity: 99, rate: 300, gstPercent: 18 }],
      });
    expect(badRet.status).toBe(400);

    const okRet = await request(app)
      .post('/api/sales/returns')
      .set(authReq())
      .send({
        originalInvoiceId: invoiceId,
        customerId,
        customerName: 'Test Ply Buyer',
        items: [{ productId, productName: '18MM Marine Ply', unit: 'Sq.Mtr.', sizeA: 2.44, sizeB: 1.22, quantity: 2, rate: 300, gstPercent: 18 }],
      });
    expect(okRet.status).toBe(201);
  });

  it('records receipt, keeps Trial Balance equal, and generates GST & Dashboard reports', async () => {
    const rec = await request(app)
      .post('/api/accounts/receipts')
      .set(authReq())
      .send({ customerId, amount: 1000, paymentMode: 'CASH', salesInvoiceId: invoiceId });
    expect(rec.status).toBe(201);

    const tb = await request(app).get('/api/accounts/trial-balance').set(authReq());
    expect(tb.status).toBe(200);
    expect(Math.abs(tb.body.totalDebit - tb.body.totalCredit)).toBeLessThan(0.05);

    const gst = await request(app).get('/api/reports/gst/summary').set(authReq());
    expect(gst.status).toBe(200);
    expect(gst.body.b2b.summary.count).toBe(1);

    const dash = await request(app).get('/api/reports/dashboard').set(authReq());
    expect(dash.status).toBe(200);
    expect(dash.body.summary.salesCount).toBe(1);
  });

  it('creates NON_GST bill without tax, hides GST in PDF, and excludes from GST summary', async () => {
    const res = await request(app)
      .post('/api/sales')
      .set(authReq())
      .send({
        customerId,
        customerName: 'Test Ply Buyer',
        customerGstin: '27ABCDE1234F1Z5',
        billType: 'NON_GST',
        paymentMode: 'CASH',
        items: [{ productId, productName: '18MM Marine Ply', unit: 'Sq.Mtr.', sizeA: 2.44, sizeB: 1.22, quantity: 2, rate: 300, gstPercent: 18 }],
      });
    expect(res.status).toBe(201);
    expect(res.body.data.billType).toBe('NON_GST');
    expect(res.body.data.showGstInPrint).toBe(false);
    expect(res.body.data.taxTotal).toBe(0);
    expect(res.body.data.cgstTotal).toBe(0);

    const pdfRes = await request(app).get(`/api/sales/${res.body.data._id}/pdf`).set(authReq());
    expect(pdfRes.status).toBe(200);
    expect(pdfRes.headers['content-type']).toContain('application/pdf');

    // GST summary still has only the 1 GST invoice
    const gst = await request(app).get('/api/reports/gst/summary').set(authReq());
    expect(gst.status).toBe(200);
    expect(gst.body.b2b.summary.count).toBe(1);
  });

  it('supports Industry Profiles: barcode POS + 80mm thermal PDF, pharma expiry, electronics serial/warranty, and recurring services', async () => {
    // 1. Barcode lookup & 80mm thermal PDF
    const prodRes = await request(app)
      .post('/api/products')
      .set(authReq())
      .send({
        productCode: 'ELEC01',
        barcode: '8901234567890',
        name: 'LED TV 43"',
        unit: 'nos',
        salesRate: 25000,
        mrp: 29990,
        gstPercent: 18,
        openingQty: 5,
        warrantyMonths: 24,
        serialNumbers: ['SN-TV-001', 'SN-TV-002'],
        batchNo: 'B-2026',
        expiryDate: new Date(Date.now() + 10 * 24 * 60 * 60 * 1000).toISOString(),
      });
    expect(prodRes.status).toBe(201);
    const elecId = prodRes.body.data._id;

    const bcRes = await request(app).get('/api/products?barcode=8901234567890').set(authReq());
    expect(bcRes.status).toBe(200);
    expect(bcRes.body.data.length).toBe(1);

    const expRes = await request(app).get('/api/inventory/expiring?days=30').set(authReq());
    expect(expRes.status).toBe(200);
    expect(expRes.body.data.some((p: any) => p.productCode === 'ELEC01')).toBe(true);

    // 2. Sell serial SN-TV-001 -> pops serial & warranty lookup finds it
    const saleRes = await request(app)
      .post('/api/sales')
      .set(authReq())
      .send({
        customerId,
        customerName: 'Test Ply Buyer',
        paymentMode: 'CASH',
        items: [
          {
            productId: elecId,
            productName: 'LED TV 43"',
            unit: 'nos',
            quantity: 1,
            rate: 25000,
            gstPercent: 18,
            serialNumbers: ['SN-TV-001'],
          },
        ],
      });
    expect(saleRes.status).toBe(201);

    const wRes = await request(app).get('/api/sales/warranty-lookup?serial=SN-TV-001').set(authReq());
    expect(wRes.status).toBe(200);
    expect(wRes.body.data.length).toBe(1);

    const thermalPdf = await request(app).get(`/api/sales/${saleRes.body.data._id}/pdf?size=80MM`).set(authReq());
    expect(thermalPdf.status).toBe(200);
    expect(thermalPdf.headers['content-type']).toContain('application/pdf');

    // 3. Service item skips stock deduction + recurring invoice generates next invoice
    const srvRes = await request(app)
      .post('/api/products')
      .set(authReq())
      .send({ productCode: 'SRV01', name: 'AMC Retainer', hsnCode: '998314', isService: true, unit: 'nos', salesRate: 5000, gstPercent: 18, openingQty: 10 });
    expect(srvRes.status).toBe(201);
    expect(srvRes.body.data.currentStock).toBe(0);

    const recInv = await request(app)
      .post('/api/sales')
      .set(authReq())
      .send({
        customerId,
        customerName: 'Test Ply Buyer',
        isRecurring: true,
        recurrenceInterval: 'MONTHLY',
        nextBillingDate: new Date(Date.now() - 86400000).toISOString(),
        items: [{ productId: srvRes.body.data._id, productName: 'AMC Retainer', isService: true, unit: 'nos', quantity: 1, rate: 5000, gstPercent: 18 }],
      });
    expect(recInv.status).toBe(201);

    const dueRes = await request(app).get('/api/sales/recurring/due').set(authReq());
    expect(dueRes.status).toBe(200);
    expect(dueRes.body.data.length).toBe(1);

    const genRes = await request(app).post(`/api/sales/recurring/generate/${recInv.body.data._id}`).set(authReq());
    expect(genRes.status).toBe(201);
  });
});
