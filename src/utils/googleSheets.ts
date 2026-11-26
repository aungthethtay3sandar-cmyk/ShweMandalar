import { initializeApp, getApps } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  User,
} from 'firebase/auth';
import firebaseConfig from '../../firebase-applet-config.json';
import type { Order } from '../types';

const app = getApps().length > 0 ? getApps()[0] : initializeApp(firebaseConfig);
const auth = getAuth(app);

const provider = new GoogleAuthProvider();
provider.addScope('https://www.googleapis.com/auth/spreadsheets');

let isSigningIn = false;
// Strictly keep OAuth access token in memory only (never in localStorage/sessionStorage)
let cachedAccessToken: string | null = null;

export function extractSpreadsheetId(raw: string): string {
  const trimmed = String(raw || '').trim();
  if (!trimmed) return '';
  const match = trimmed.match(/\/spreadsheets\/d\/([a-zA-Z0-9-_]+)/);
  return match ? match[1] : trimmed;
}

export function initGoogleSheetsAuth(
  onAuthSuccess?: (user: User, token: string) => void,
  onAuthCleared?: () => void
) {
  return onAuthStateChanged(auth, (user) => {
    if (user && cachedAccessToken) {
      onAuthSuccess?.(user, cachedAccessToken);
    } else if (!isSigningIn) {
      if (!user) cachedAccessToken = null;
      onAuthCleared?.();
    }
  });
}

export async function signInGoogleSheets(): Promise<{ user: User; accessToken: string }> {
  try {
    isSigningIn = true;
    const result = await signInWithPopup(auth, provider);
    const credential = GoogleAuthProvider.credentialFromResult(result);
    if (!credential?.accessToken) {
      throw new Error('Could not obtain Google Sheets access token.');
    }
    cachedAccessToken = credential.accessToken;
    return { user: result.user, accessToken: cachedAccessToken };
  } finally {
    isSigningIn = false;
  }
}

export function getCachedSheetsToken(): string | null {
  return cachedAccessToken;
}

export function clearCachedSheetsToken(): void {
  cachedAccessToken = null;
}

export async function signOutGoogleSheets(): Promise<void> {
  await auth.signOut();
  cachedAccessToken = null;
}

export interface DailyReportSummary {
  dateLabel: string;
  scope: 'date' | 'all';
  totalOrdersCount: number;
  validOrdersCount: number;
  cancelledOrdersCount: number;
  rejectedOrdersCount: number;
  pendingOrdersCount: number;
  deliveredOrdersCount: number;
  totalQuantity: number;
  grossSubtotalMmk: number;
  totalDiscountMmk: number;
  netRevenueMmk: number;
  paidOrdersCount: number;
  paidAmountMmk: number;
  unpaidOrdersCount: number;
  unpaidAmountMmk: number;
  couponOrdersCount: number;
  regularOrdersCount: number;
  uniqueBuyers: number;
  dishBreakdown: Array<{
    nameEn: string;
    nameMy: string;
    unitPrice: number;
    quantity: number;
    revenue: number;
  }>;
  paymentBreakdown: Array<{
    label: string;
    orders: number;
    amount: number;
  }>;
  locationBreakdown: Array<{
    location: string;
    orders: number;
    amount: number;
  }>;
  orders: Order[];
}

export function buildDailyAccountingReport(
  allOrders: Order[],
  dateKey: string,
  scope: 'date' | 'all' = 'date'
): DailyReportSummary {
  const scopedOrders = (
    scope === 'all'
      ? [...allOrders]
      : allOrders.filter((o) => o.createdAt.slice(0, 10) === dateKey)
  ).sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime());

  const validOrders = scopedOrders.filter(
    (o) => o.status !== 'rejected' && o.status !== 'cancelled'
  );
  const cancelledOrdersCount = scopedOrders.filter((o) => o.status === 'cancelled').length;
  const rejectedOrdersCount = scopedOrders.filter((o) => o.status === 'rejected').length;
  const pendingOrdersCount = scopedOrders.filter((o) => o.status === 'pending').length;
  const deliveredOrdersCount = scopedOrders.filter((o) => o.status === 'delivered').length;

  const totalQuantity = validOrders.reduce((acc, o) => acc + o.totalQuantity, 0);
  const grossSubtotalMmk = validOrders.reduce((acc, o) => acc + o.subtotal, 0);
  const totalDiscountMmk = validOrders.reduce((acc, o) => acc + o.discountAmount, 0);
  const netRevenueMmk = validOrders.reduce((acc, o) => acc + o.totalPrice, 0);

  const paidOrders = validOrders.filter((o) => o.paymentStatus === 'paid');
  const unpaidOrders = validOrders.filter((o) => o.paymentStatus !== 'paid');
  const paidAmountMmk = paidOrders.reduce((acc, o) => acc + o.totalPrice, 0);
  const unpaidAmountMmk = unpaidOrders.reduce((acc, o) => acc + o.totalPrice, 0);

  const couponOrdersCount = validOrders.filter((o) => o.pricingType === 'coupon').length;
  const regularOrdersCount = validOrders.filter((o) => o.pricingType === 'regular').length;
  const uniqueBuyers = new Set(validOrders.map((o) => o.userId)).size;

  const dishMap = new Map<
    string,
    { nameEn: string; nameMy: string; unitPrice: number; quantity: number; revenue: number }
  >();
  for (const order of validOrders) {
    for (const item of order.items) {
      const key = item.menuItemId || item.nameEn;
      const existing = dishMap.get(key) || {
        nameEn: item.nameEn,
        nameMy: item.nameMy,
        unitPrice: item.unitPrice,
        quantity: 0,
        revenue: 0,
      };
      existing.quantity += item.quantity;
      existing.revenue += item.lineTotal;
      dishMap.set(key, existing);
    }
  }
  const dishBreakdown = Array.from(dishMap.values()).sort((a, b) => b.revenue - a.revenue);

  const paymentMap = new Map<string, { orders: number; amount: number }>();
  for (const order of validOrders) {
    const label =
      order.paymentStatus === 'paid'
        ? `Paid · ${order.paymentMethodName || 'Confirmed'}`
        : 'Unpaid / Awaiting Payment';
    const prev = paymentMap.get(label) || { orders: 0, amount: 0 };
    prev.orders += 1;
    prev.amount += order.totalPrice;
    paymentMap.set(label, prev);
  }
  const paymentBreakdown = Array.from(paymentMap.entries())
    .map(([label, stats]) => ({ label, ...stats }))
    .sort((a, b) => b.amount - a.amount);

  const locMap = new Map<string, { orders: number; amount: number }>();
  for (const order of validOrders) {
    const loc = order.userLocation || 'Unknown';
    const prev = locMap.get(loc) || { orders: 0, amount: 0 };
    prev.orders += 1;
    prev.amount += order.totalPrice;
    locMap.set(loc, prev);
  }
  const locationBreakdown = Array.from(locMap.entries())
    .map(([location, stats]) => ({ location, ...stats }))
    .sort((a, b) => b.amount - a.amount);

  return {
    dateLabel: scope === 'all' ? `ALL (${dateKey})` : dateKey,
    scope,
    totalOrdersCount: scopedOrders.length,
    validOrdersCount: validOrders.length,
    cancelledOrdersCount,
    rejectedOrdersCount,
    pendingOrdersCount,
    deliveredOrdersCount,
    totalQuantity,
    grossSubtotalMmk,
    totalDiscountMmk,
    netRevenueMmk,
    paidOrdersCount: paidOrders.length,
    paidAmountMmk,
    unpaidOrdersCount: unpaidOrders.length,
    unpaidAmountMmk,
    couponOrdersCount,
    regularOrdersCount,
    uniqueBuyers,
    dishBreakdown,
    paymentBreakdown,
    locationBreakdown,
    orders: scopedOrders,
  };
}

function sheetBorderStyle() {
  const thin = {
    style: 'SOLID',
    width: 1,
    color: { red: 0.78, green: 0.82, blue: 0.87 },
  };
  return { top: thin, bottom: thin, left: thin, right: thin };
}

function rgb(r: number, g: number, b: number) {
  return { red: r / 255, green: g / 255, blue: b / 255 };
}

async function fetchSpreadsheetMetadata(accessToken: string, spreadsheetId: string) {
  const res = await fetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}?fields=properties.title,spreadsheetUrl,sheets.properties(sheetId,title,gridProperties)`,
    {
      headers: { Authorization: `Bearer ${accessToken}` },
    }
  );
  const data = await res.json();
  if (!res.ok) {
    if (res.status === 401) {
      cachedAccessToken = null;
    }
    throw new Error(data?.error?.message || 'Unable to access target Google Spreadsheet');
  }
  return data as {
    properties?: { title?: string };
    spreadsheetUrl?: string;
    sheets?: Array<{
      properties: {
        sheetId: number;
        title: string;
        gridProperties?: { rowCount?: number; columnCount?: number };
      };
    }>;
  };
}

export async function createRestaurantSpreadsheet(
  accessToken: string,
  title: string
): Promise<{ spreadsheetId: string; spreadsheetUrl: string; sheetTitle: string }> {
  const res = await fetch('https://sheets.googleapis.com/v4/spreadsheets', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      properties: { title },
      sheets: [
        { properties: { title: 'Daily Summary' } },
        { properties: { title: 'Orders' } },
        { properties: { title: 'Daily History' } },
      ],
    }),
  });
  const data = await res.json();
  if (!res.ok) {
    if (res.status === 401) cachedAccessToken = null;
    throw new Error(data?.error?.message || 'Failed to create Google Spreadsheet');
  }
  const spreadsheetId = data.spreadsheetId as string;
  const ordersSheetTitle =
    data.sheets?.find((s: any) => s?.properties?.title === 'Orders')?.properties?.title || 'Orders';

  return {
    spreadsheetId,
    spreadsheetUrl: data.spreadsheetUrl || `https://docs.google.com/spreadsheets/d/${spreadsheetId}`,
    sheetTitle: ordersSheetTitle,
  };
}

export async function exportDailyLedgerToSpreadsheet(params: {
  accessToken: string;
  spreadsheetId: string;
  ordersTabName?: string;
  orders: Order[];
  dateKey: string;
  scope: 'date' | 'all';
  restaurantName: string;
  exportedBy: string;
}): Promise<{
  spreadsheetId: string;
  spreadsheetUrl: string;
  ordersTabTitle: string;
  summaryTabTitle: string;
  historyTabTitle: string;
  report: DailyReportSummary;
}> {
  const cleanId = extractSpreadsheetId(params.spreadsheetId);
  if (!cleanId) {
    throw new Error('Invalid Google Spreadsheet ID.');
  }

  const report = buildDailyAccountingReport(params.orders, params.dateKey, params.scope);
  const summaryTabTitle = 'Daily Summary';
  const ordersTabTitle = (params.ordersTabName || 'Orders').trim() || 'Orders';
  const historyTabTitle = 'Daily History';

  let meta = await fetchSpreadsheetMetadata(params.accessToken, cleanId);
  let existingSheets = meta.sheets || [];

  const requiredTabs = [summaryTabTitle, ordersTabTitle, historyTabTitle];
  const missingTabs = requiredTabs.filter(
    (name) => !existingSheets.some((s) => s.properties.title === name)
  );

  if (missingTabs.length > 0) {
    const addRes = await fetch(
      `https://sheets.googleapis.com/v4/spreadsheets/${cleanId}:batchUpdate`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${params.accessToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          requests: missingTabs.map((title) => ({
            addSheet: { properties: { title } },
          })),
        }),
      }
    );
    const addData = await addRes.json();
    if (!addRes.ok) {
      throw new Error(addData?.error?.message || 'Failed to prepare Google Sheet tabs');
    }
    meta = await fetchSpreadsheetMetadata(params.accessToken, cleanId);
    existingSheets = meta.sheets || [];
  }

  const getSheetId = (title: string): number => {
    const found = existingSheets.find((s) => s.properties.title === title);
    if (!found) throw new Error(`Sheet tab "${title}" not found`);
    return found.properties.sheetId;
  };

  const summarySheetId = getSheetId(summaryTabTitle);
  const ordersSheetId = getSheetId(ordersTabTitle);
  const historySheetId = getSheetId(historyTabTitle);

  // Clear Summary & Orders tabs before writing clean tables
  const clearRes = await fetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${cleanId}/values:batchClear`,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${params.accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        ranges: [`${summaryTabTitle}!A1:Z500`, `${ordersTabTitle}!A1:Z2000`],
      }),
    }
  );
  if (!clearRes.ok) {
    const errData = await clearRes.json().catch(() => null);
    throw new Error(errData?.error?.message || 'Failed to clear existing sheet range');
  }

  const nowStr = new Date().toLocaleString();
  const scopeLabel =
    params.scope === 'all' ? 'All Active Orders' : `Daily Report (${params.dateKey})`;

  // --- Build Table 1, Table 2, Table 3 on "Daily Summary" ---
  const summaryRows: Array<Array<string | number>> = [];

  // Row 1 & 2: Report Banner
  summaryRows.push([
    `${params.restaurantName} — နေ့စဉ်စာရင်းချုပ် (Daily Accounting Report)`,
    '',
    '',
    '',
    '',
    'Report Date:',
    report.dateLabel,
  ]);
  summaryRows.push([
    'Exported At:',
    nowStr,
    '',
    'Scope:',
    scopeLabel,
    'Exported By:',
    params.exportedBy,
  ]);
  summaryRows.push([]); // Row 3 blank

  // Row 4: Section 1 Title
  summaryRows.push(['1. DAILY FINANCIAL SUMMARY (နေ့စဉ် ငွေစာရင်းအချုပ်)']);
  // Row 5: Section 1 Table Headers (12 cols: A..L)
  summaryRows.push([
    'Date / Period',
    'Valid Orders',
    'Cancelled / Rejected',
    'Items Qty',
    'Gross Subtotal (MMK)',
    'Coupon Discounts (MMK)',
    'Net Revenue (MMK)',
    'Paid Revenue (MMK)',
    'Unpaid Balance (MMK)',
    'Coupon Orders',
    'Regular Orders',
    'Unique Buyers',
  ]);
  // Row 6: Section 1 Data
  summaryRows.push([
    report.dateLabel,
    report.validOrdersCount,
    report.cancelledOrdersCount + report.rejectedOrdersCount,
    report.totalQuantity,
    report.grossSubtotalMmk,
    report.totalDiscountMmk,
    report.netRevenueMmk,
    report.paidAmountMmk,
    report.unpaidAmountMmk,
    report.couponOrdersCount,
    report.regularOrdersCount,
    report.uniqueBuyers,
  ]);
  summaryRows.push([]); // Row 7 blank

  // Row 8: Section 2 Title (Dish Sales Breakdown)
  const dishSectionTitleRowIdx = summaryRows.length; // 0-indexed (Row 8 -> idx 7)
  summaryRows.push(['2. DISH SALES BREAKDOWN (ဟင်းပွဲအလိုက် ရောင်းအားစာရင်း)']);
  const dishHeaderRowIdx = summaryRows.length; // idx 8 (1-indexed row 9)
  summaryRows.push([
    'No.',
    'Dish Name (EN)',
    'Dish Name (MM)',
    'Unit Price (MMK)',
    'Qty Sold',
    'Total Revenue (MMK)',
  ]);
  const dishDataStartRow1 = summaryRows.length + 1; // 1-indexed
  if (report.dishBreakdown.length === 0) {
    summaryRows.push(['-', 'No valid dish sales recorded for this period', '-', 0, 0, 0]);
  } else {
    report.dishBreakdown.forEach((d, idx) => {
      summaryRows.push([idx + 1, d.nameEn, d.nameMy, d.unitPrice, d.quantity, d.revenue]);
    });
  }
  const dishDataEndRow1 = summaryRows.length;
  const dishTotalRowIdx = summaryRows.length;
  summaryRows.push([
    'TOTAL',
    '',
    '',
    '',
    `=SUM(E${dishDataStartRow1}:E${dishDataEndRow1})`,
    `=SUM(F${dishDataStartRow1}:F${dishDataEndRow1})`,
  ]);
  summaryRows.push([]); // blank row

  // Section 3: Payment & Location Breakdown
  const paymentSectionTitleRowIdx = summaryRows.length;
  summaryRows.push(['3. PAYMENT & LOCATION BREAKDOWN (ငွေပေးချေမှုနှင့် မြို့နယ်အလိုက် စာရင်း)']);
  const paymentHeaderRowIdx = summaryRows.length;
  summaryRows.push(['Category', 'Payment Method / Delivery Location', 'Orders Count', 'Total Amount (MMK)']);
  const paymentDataStartRow1 = summaryRows.length + 1;
  if (report.paymentBreakdown.length === 0 && report.locationBreakdown.length === 0) {
    summaryRows.push(['Info', 'No valid orders recorded for this period', 0, 0]);
  } else {
    for (const p of report.paymentBreakdown) {
      summaryRows.push(['Payment', p.label, p.orders, p.amount]);
    }
    for (const loc of report.locationBreakdown) {
      summaryRows.push(['Location', loc.location, loc.orders, loc.amount]);
    }
  }
  const paymentDataEndRow1 = summaryRows.length;

  // --- Build "Orders" Ledger Table ---
  const ordersRows: Array<Array<string | number>> = [];
  ordersRows.push([
    `${params.restaurantName} — Order Details Ledger (${report.dateLabel})`,
    '',
    '',
    '',
    '',
    '',
    '',
    '',
    '',
    '',
    '',
    '',
    '',
    '',
    'Exported:',
    nowStr,
  ]);
  ordersRows.push([
    'Order ID',
    'Date & Time',
    'Customer Name',
    'User ID',
    'Location',
    'Items',
    'Qty',
    'Pricing Type',
    'Coupon Code',
    'Subtotal (MMK)',
    'Discount (MMK)',
    'Net Total (MMK)',
    'Payment Status',
    'Payment Method',
    'Order Status',
    'Cancel Reason / Notes',
  ]);

  if (report.orders.length === 0) {
    ordersRows.push([
      '-',
      nowStr,
      'No orders recorded for selected period',
      '-',
      '-',
      '-',
      0,
      '-',
      '-',
      0,
      0,
      0,
      '-',
      '-',
      '-',
      '-',
    ]);
  } else {
    for (const o of report.orders) {
      ordersRows.push([
        o.id,
        new Date(o.createdAt).toLocaleString(),
        o.userName,
        o.userId,
        o.userLocation,
        o.items.map((i) => `${i.nameEn} x${i.quantity}`).join('; '),
        o.totalQuantity,
        o.pricingType === 'coupon' ? 'COUPON' : 'REGULAR',
        o.couponCode || '-',
        o.subtotal,
        o.discountAmount,
        o.totalPrice,
        o.paymentStatus === 'paid' ? 'PAID' : 'UNPAID',
        o.paymentMethodName || '-',
        o.status.toUpperCase(),
        o.status === 'cancelled'
          ? `[Cancelled] ${o.cancelReason || ''}`.trim()
          : o.notes || '-',
      ]);
    }
  }
  const ordersDataEndRow1 = ordersRows.length;
  const ordersTotalRowIdx = ordersRows.length;
  ordersRows.push([
    `TOTAL (${report.orders.length} orders)`,
    '',
    '',
    '',
    '',
    '',
    `=SUM(G3:G${ordersDataEndRow1})`,
    '',
    '',
    `=SUM(J3:J${ordersDataEndRow1})`,
    `=SUM(K3:K${ordersDataEndRow1})`,
    `=SUM(L3:L${ordersDataEndRow1})`,
    '',
    '',
    '',
    '',
  ]);

  // --- Upsert row in "Daily History" tab ---
  const historyHeader = [
    'Date / Period',
    'Valid Orders',
    'Cancelled / Rejected',
    'Items Qty',
    'Gross Subtotal (MMK)',
    'Coupon Discounts (MMK)',
    'Net Revenue (MMK)',
    'Paid Revenue (MMK)',
    'Unpaid Balance (MMK)',
    'Coupon Orders',
    'Regular Orders',
    'Unique Buyers',
    'Last Exported At',
  ];
  const historyEntry = [
    report.dateLabel,
    report.validOrdersCount,
    report.cancelledOrdersCount + report.rejectedOrdersCount,
    report.totalQuantity,
    report.grossSubtotalMmk,
    report.totalDiscountMmk,
    report.netRevenueMmk,
    report.paidAmountMmk,
    report.unpaidAmountMmk,
    report.couponOrdersCount,
    report.regularOrdersCount,
    report.uniqueBuyers,
    nowStr,
  ];

  const existingHistRes = await fetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${cleanId}/values/${encodeURIComponent(historyTabTitle)}!A1:A500`,
    { headers: { Authorization: `Bearer ${params.accessToken}` } }
  );
  const existingHistData = existingHistRes.ok ? await existingHistRes.json() : { values: [] };
  const existingHistColA: string[][] = Array.isArray(existingHistData?.values)
    ? existingHistData.values
    : [];
  let targetHistoryRow1 = existingHistColA.length + 1;
  if (existingHistColA.length === 0) {
    targetHistoryRow1 = 2;
  } else {
    const matchIdx = existingHistColA.findIndex(
      (row, idx) => idx > 0 && String(row?.[0] || '').trim() === report.dateLabel
    );
    if (matchIdx > 0) {
      targetHistoryRow1 = matchIdx + 1;
    }
  }

  // Write all values atomically
  const batchValuesRes = await fetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${cleanId}/values:batchUpdate`,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${params.accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        valueInputOption: 'USER_ENTERED',
        data: [
          {
            range: `${summaryTabTitle}!A1:L${summaryRows.length}`,
            values: summaryRows,
          },
          {
            range: `${ordersTabTitle}!A1:P${ordersRows.length}`,
            values: ordersRows,
          },
          {
            range: `${historyTabTitle}!A1:M1`,
            values: [historyHeader],
          },
          {
            range: `${historyTabTitle}!A${targetHistoryRow1}:M${targetHistoryRow1}`,
            values: [historyEntry],
          },
        ],
      }),
    }
  );
  const batchValuesData = await batchValuesRes.json();
  if (!batchValuesRes.ok) {
    throw new Error(batchValuesData?.error?.message || 'Failed to write daily ledger tables');
  }

  // --- Format all tables neatly via spreadsheets.batchUpdate ---
  const border = sheetBorderStyle();
  const formatRequests: any[] = [
    // Reset Summary & Orders formatting first so stale colors/borders don't persist
    {
      repeatCell: {
        range: { sheetId: summarySheetId, startRowIndex: 0, endRowIndex: 300, startColumnIndex: 0, endColumnIndex: 14 },
        cell: { userEnteredFormat: {} },
        fields: 'userEnteredFormat',
      },
    },
    {
      repeatCell: {
        range: { sheetId: ordersSheetId, startRowIndex: 0, endRowIndex: 1000, startColumnIndex: 0, endColumnIndex: 18 },
        cell: { userEnteredFormat: {} },
        fields: 'userEnteredFormat',
      },
    },

    // --- DAILY SUMMARY FORMATS ---
    // Row 1 Banner
    {
      repeatCell: {
        range: { sheetId: summarySheetId, startRowIndex: 0, endRowIndex: 1, startColumnIndex: 0, endColumnIndex: 12 },
        cell: {
          userEnteredFormat: {
            backgroundColor: rgb(15, 23, 42),
            textFormat: { foregroundColor: rgb(34, 211, 238), bold: true, fontSize: 12 },
            verticalAlignment: 'MIDDLE',
          },
        },
        fields: 'userEnteredFormat(backgroundColor,textFormat,verticalAlignment)',
      },
    },
    // Row 2 Meta bar
    {
      repeatCell: {
        range: { sheetId: summarySheetId, startRowIndex: 1, endRowIndex: 2, startColumnIndex: 0, endColumnIndex: 12 },
        cell: {
          userEnteredFormat: {
            backgroundColor: rgb(241, 245, 249),
            textFormat: { foregroundColor: rgb(51, 65, 85), bold: true, fontSize: 10 },
          },
        },
        fields: 'userEnteredFormat(backgroundColor,textFormat)',
      },
    },
    // Section 1 Title (Row 4)
    {
      repeatCell: {
        range: { sheetId: summarySheetId, startRowIndex: 3, endRowIndex: 4, startColumnIndex: 0, endColumnIndex: 12 },
        cell: {
          userEnteredFormat: {
            backgroundColor: rgb(30, 41, 59),
            textFormat: { foregroundColor: rgb(255, 255, 255), bold: true, fontSize: 10 },
          },
        },
        fields: 'userEnteredFormat(backgroundColor,textFormat)',
      },
    },
    // Section 1 Table Header (Row 5)
    {
      repeatCell: {
        range: { sheetId: summarySheetId, startRowIndex: 4, endRowIndex: 5, startColumnIndex: 0, endColumnIndex: 12 },
        cell: {
          userEnteredFormat: {
            backgroundColor: rgb(6, 95, 70),
            textFormat: { foregroundColor: rgb(255, 255, 255), bold: true, fontSize: 10 },
            horizontalAlignment: 'CENTER',
            wrapStrategy: 'WRAP',
          },
        },
        fields: 'userEnteredFormat(backgroundColor,textFormat,horizontalAlignment,wrapStrategy)',
      },
    },
    // Section 1 Table Borders + Currency format
    {
      updateBorders: {
        range: { sheetId: summarySheetId, startRowIndex: 4, endRowIndex: 6, startColumnIndex: 0, endColumnIndex: 12 },
        ...border,
        innerHorizontal: border.top,
        innerVertical: border.left,
      },
    },
    {
      repeatCell: {
        range: { sheetId: summarySheetId, startRowIndex: 5, endRowIndex: 6, startColumnIndex: 4, endColumnIndex: 9 },
        cell: {
          userEnteredFormat: {
            numberFormat: { type: 'NUMBER', pattern: '#,##0' },
            textFormat: { bold: true },
          },
        },
        fields: 'userEnteredFormat(numberFormat,textFormat)',
      },
    },

    // Section 2 Title (Dish Sales)
    {
      repeatCell: {
        range: {
          sheetId: summarySheetId,
          startRowIndex: dishSectionTitleRowIdx,
          endRowIndex: dishSectionTitleRowIdx + 1,
          startColumnIndex: 0,
          endColumnIndex: 6,
        },
        cell: {
          userEnteredFormat: {
            backgroundColor: rgb(30, 41, 59),
            textFormat: { foregroundColor: rgb(255, 255, 255), bold: true, fontSize: 10 },
          },
        },
        fields: 'userEnteredFormat(backgroundColor,textFormat)',
      },
    },
    // Section 2 Header
    {
      repeatCell: {
        range: {
          sheetId: summarySheetId,
          startRowIndex: dishHeaderRowIdx,
          endRowIndex: dishHeaderRowIdx + 1,
          startColumnIndex: 0,
          endColumnIndex: 6,
        },
        cell: {
          userEnteredFormat: {
            backgroundColor: rgb(14, 116, 144),
            textFormat: { foregroundColor: rgb(255, 255, 255), bold: true, fontSize: 10 },
          },
        },
        fields: 'userEnteredFormat(backgroundColor,textFormat)',
      },
    },
    // Section 2 Total Row
    {
      repeatCell: {
        range: {
          sheetId: summarySheetId,
          startRowIndex: dishTotalRowIdx,
          endRowIndex: dishTotalRowIdx + 1,
          startColumnIndex: 0,
          endColumnIndex: 6,
        },
        cell: {
          userEnteredFormat: {
            backgroundColor: rgb(236, 253, 245),
            textFormat: { foregroundColor: rgb(6, 95, 70), bold: true },
          },
        },
        fields: 'userEnteredFormat(backgroundColor,textFormat)',
      },
    },
    // Section 2 Borders + Currency
    {
      updateBorders: {
        range: {
          sheetId: summarySheetId,
          startRowIndex: dishHeaderRowIdx,
          endRowIndex: dishTotalRowIdx + 1,
          startColumnIndex: 0,
          endColumnIndex: 6,
        },
        ...border,
        innerHorizontal: border.top,
        innerVertical: border.left,
      },
    },
    {
      repeatCell: {
        range: {
          sheetId: summarySheetId,
          startRowIndex: dishDataStartRow1 - 1,
          endRowIndex: dishTotalRowIdx + 1,
          startColumnIndex: 3,
          endColumnIndex: 6,
        },
        cell: {
          userEnteredFormat: {
            numberFormat: { type: 'NUMBER', pattern: '#,##0' },
          },
        },
        fields: 'userEnteredFormat.numberFormat',
      },
    },

    // Section 3 Title & Header (Payment & Location)
    {
      repeatCell: {
        range: {
          sheetId: summarySheetId,
          startRowIndex: paymentSectionTitleRowIdx,
          endRowIndex: paymentSectionTitleRowIdx + 1,
          startColumnIndex: 0,
          endColumnIndex: 4,
        },
        cell: {
          userEnteredFormat: {
            backgroundColor: rgb(30, 41, 59),
            textFormat: { foregroundColor: rgb(255, 255, 255), bold: true, fontSize: 10 },
          },
        },
        fields: 'userEnteredFormat(backgroundColor,textFormat)',
      },
    },
    {
      repeatCell: {
        range: {
          sheetId: summarySheetId,
          startRowIndex: paymentHeaderRowIdx,
          endRowIndex: paymentHeaderRowIdx + 1,
          startColumnIndex: 0,
          endColumnIndex: 4,
        },
        cell: {
          userEnteredFormat: {
            backgroundColor: rgb(14, 116, 144),
            textFormat: { foregroundColor: rgb(255, 255, 255), bold: true, fontSize: 10 },
          },
        },
        fields: 'userEnteredFormat(backgroundColor,textFormat)',
      },
    },
    {
      updateBorders: {
        range: {
          sheetId: summarySheetId,
          startRowIndex: paymentHeaderRowIdx,
          endRowIndex: paymentDataEndRow1,
          startColumnIndex: 0,
          endColumnIndex: 4,
        },
        ...border,
        innerHorizontal: border.top,
        innerVertical: border.left,
      },
    },
    {
      repeatCell: {
        range: {
          sheetId: summarySheetId,
          startRowIndex: paymentDataStartRow1 - 1,
          endRowIndex: paymentDataEndRow1,
          startColumnIndex: 3,
          endColumnIndex: 4,
        },
        cell: {
          userEnteredFormat: {
            numberFormat: { type: 'NUMBER', pattern: '#,##0' },
          },
        },
        fields: 'userEnteredFormat.numberFormat',
      },
    },

    // --- ORDERS TAB FORMATS ---
    // Row 1 Banner
    {
      repeatCell: {
        range: { sheetId: ordersSheetId, startRowIndex: 0, endRowIndex: 1, startColumnIndex: 0, endColumnIndex: 16 },
        cell: {
          userEnteredFormat: {
            backgroundColor: rgb(15, 23, 42),
            textFormat: { foregroundColor: rgb(34, 211, 238), bold: true, fontSize: 11 },
          },
        },
        fields: 'userEnteredFormat(backgroundColor,textFormat)',
      },
    },
    // Row 2 Header
    {
      repeatCell: {
        range: { sheetId: ordersSheetId, startRowIndex: 1, endRowIndex: 2, startColumnIndex: 0, endColumnIndex: 16 },
        cell: {
          userEnteredFormat: {
            backgroundColor: rgb(6, 95, 70),
            textFormat: { foregroundColor: rgb(255, 255, 255), bold: true, fontSize: 10 },
            horizontalAlignment: 'CENTER',
          },
        },
        fields: 'userEnteredFormat(backgroundColor,textFormat,horizontalAlignment)',
      },
    },
    // Orders Table Totals Row
    {
      repeatCell: {
        range: {
          sheetId: ordersSheetId,
          startRowIndex: ordersTotalRowIdx,
          endRowIndex: ordersTotalRowIdx + 1,
          startColumnIndex: 0,
          endColumnIndex: 16,
        },
        cell: {
          userEnteredFormat: {
            backgroundColor: rgb(236, 253, 245),
            textFormat: { foregroundColor: rgb(6, 95, 70), bold: true },
          },
        },
        fields: 'userEnteredFormat(backgroundColor,textFormat)',
      },
    },
    // Orders Borders + MMK Currency columns (J, K, L = indices 9..12)
    {
      updateBorders: {
        range: {
          sheetId: ordersSheetId,
          startRowIndex: 1,
          endRowIndex: ordersTotalRowIdx + 1,
          startColumnIndex: 0,
          endColumnIndex: 16,
        },
        ...border,
        innerHorizontal: border.top,
        innerVertical: border.left,
      },
    },
    {
      repeatCell: {
        range: {
          sheetId: ordersSheetId,
          startRowIndex: 2,
          endRowIndex: ordersTotalRowIdx + 1,
          startColumnIndex: 9,
          endColumnIndex: 12,
        },
        cell: {
          userEnteredFormat: {
            numberFormat: { type: 'NUMBER', pattern: '#,##0' },
          },
        },
        fields: 'userEnteredFormat.numberFormat',
      },
    },
    // Freeze headers
    {
      updateSheetProperties: {
        properties: {
          sheetId: ordersSheetId,
          gridProperties: { frozenRowCount: 2 },
        },
        fields: 'gridProperties.frozenRowCount',
      },
    },

    // --- DAILY HISTORY FORMATS ---
    {
      repeatCell: {
        range: { sheetId: historySheetId, startRowIndex: 0, endRowIndex: 1, startColumnIndex: 0, endColumnIndex: 13 },
        cell: {
          userEnteredFormat: {
            backgroundColor: rgb(15, 23, 42),
            textFormat: { foregroundColor: rgb(255, 255, 255), bold: true, fontSize: 10 },
            horizontalAlignment: 'CENTER',
          },
        },
        fields: 'userEnteredFormat(backgroundColor,textFormat,horizontalAlignment)',
      },
    },
    {
      updateBorders: {
        range: {
          sheetId: historySheetId,
          startRowIndex: 0,
          endRowIndex: targetHistoryRow1,
          startColumnIndex: 0,
          endColumnIndex: 13,
        },
        ...border,
        innerHorizontal: border.top,
        innerVertical: border.left,
      },
    },
    {
      repeatCell: {
        range: {
          sheetId: historySheetId,
          startRowIndex: 1,
          endRowIndex: targetHistoryRow1,
          startColumnIndex: 4,
          endColumnIndex: 9,
        },
        cell: {
          userEnteredFormat: {
            numberFormat: { type: 'NUMBER', pattern: '#,##0' },
          },
        },
        fields: 'userEnteredFormat.numberFormat',
      },
    },
    {
      updateSheetProperties: {
        properties: {
          sheetId: historySheetId,
          gridProperties: { frozenRowCount: 1 },
        },
        fields: 'gridProperties.frozenRowCount',
      },
    },

    // Clean column widths for Summary & Orders
    {
      autoResizeDimensions: {
        dimensions: { sheetId: summarySheetId, dimension: 'COLUMNS', startIndex: 0, endIndex: 12 },
      },
    },
    {
      autoResizeDimensions: {
        dimensions: { sheetId: ordersSheetId, dimension: 'COLUMNS', startIndex: 0, endIndex: 16 },
      },
    },
    {
      autoResizeDimensions: {
        dimensions: { sheetId: historySheetId, dimension: 'COLUMNS', startIndex: 0, endIndex: 13 },
      },
    },
  ];

  await fetch(`https://sheets.googleapis.com/v4/spreadsheets/${cleanId}:batchUpdate`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${params.accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ requests: formatRequests }),
  });

  return {
    spreadsheetId: cleanId,
    spreadsheetUrl:
      meta.spreadsheetUrl || `https://docs.google.com/spreadsheets/d/${cleanId}`,
    ordersTabTitle,
    summaryTabTitle,
    historyTabTitle,
    report,
  };
}

export async function syncOrdersToSpreadsheet(
  accessToken: string,
  spreadsheetId: string,
  orders: Order[],
  restaurantName = 'Shwe Mandalay Grill',
  exportedBy = 'Admin'
): Promise<{ updatedRows: number; sheetTitle: string }> {
  const todayKey = new Date().toISOString().slice(0, 10);
  const res = await exportDailyLedgerToSpreadsheet({
    accessToken,
    spreadsheetId,
    orders,
    dateKey: todayKey,
    scope: 'all',
    restaurantName,
    exportedBy,
  });
  return {
    updatedRows: res.report.totalOrdersCount,
    sheetTitle: res.ordersTabTitle,
  };
}
