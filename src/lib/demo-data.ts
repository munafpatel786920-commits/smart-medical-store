import { toast } from "@/hooks/use-toast";

export const DEMO_STORE_ID = "DEMO-STORE";
export const DEMO_RESTRICTED_ROUTES = ["/expenses", "/reports", "/users", "/settings"];
export const DEMO_MODE_STORAGE_KEY = "sm_demo_mode";
export const STORE_ID_KEY = "sm_active_store_id";
export const ADMIN_OVERRIDE_KEY = "sm_admin_store_override";

export function activateDemoMode() {
  if (typeof window !== "undefined") {
    localStorage.setItem(DEMO_MODE_STORAGE_KEY, "true");
    localStorage.removeItem(STORE_ID_KEY);
    localStorage.removeItem(ADMIN_OVERRIDE_KEY);
  }
}

export function deactivateDemoMode() {
  if (typeof window !== "undefined") {
    localStorage.removeItem(DEMO_MODE_STORAGE_KEY);
    localStorage.removeItem(STORE_ID_KEY);
    localStorage.removeItem(ADMIN_OVERRIDE_KEY);
  }
}

export function checkIsDemoMode(): boolean {
  if (typeof window === "undefined") return false;
  return localStorage.getItem(DEMO_MODE_STORAGE_KEY) === "true";
}

export const DEMO_STORE_DATA = {
  id: DEMO_STORE_ID,
  storeId: DEMO_STORE_ID,
  name: "DEMO PHARMACY (PREVIEW)",
  storeName: "DEMO PHARMACY (PREVIEW)",
  currency: "₹",
  taxRate: 18,
  address: "Preview Mode — Sample Store",
  phone: "+91 00000 00000",
  country: "India",
  status: "active",
  isDemo: true,
};

export const DEMO_PROFILE = {
  uid: "demo-visitor",
  name: "Demo Visitor",
  email: "demo@smartmedical.app",
  role: "store-owner",
  storeId: DEMO_STORE_ID,
  isDemo: true,
};

function daysAgoIso(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() - days);
  return d.toISOString();
}

function daysAheadDate(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return d.toISOString().split("T")[0];
}

export const DEMO_MEDICINES = [
  {
    id: "demo-med-1",
    name: "DOLO 650MG TABLET",
    category: "Analgesic",
    batch: "DL-402",
    expiry: daysAheadDate(240),
    quantity: 145,
    sPrice: 32,
    pPrice: 22,
    storeId: DEMO_STORE_ID,
  },
  {
    id: "demo-med-2",
    name: "AUGMENTIN 625 DUO",
    category: "Antibiotic",
    batch: "AG-119",
    expiry: daysAheadDate(180),
    quantity: 14, // Low stock
    sPrice: 220,
    pPrice: 165,
    storeId: DEMO_STORE_ID,
  },
  {
    id: "demo-med-3",
    name: "PAN-D CAPSULE",
    category: "Gastro",
    batch: "PD-884",
    expiry: daysAheadDate(15), // Expiring soon
    quantity: 48,
    sPrice: 195,
    pPrice: 140,
    storeId: DEMO_STORE_ID,
  },
  {
    id: "demo-med-4",
    name: "AZITHRAL 500MG",
    category: "Antibiotic",
    batch: "AZ-311",
    expiry: daysAheadDate(310),
    quantity: 0, // Out of stock
    sPrice: 118,
    pPrice: 86,
    storeId: DEMO_STORE_ID,
  },
  {
    id: "demo-med-5",
    name: "CETAPHIL CLEANSER 125ML",
    category: "Dermatology",
    batch: "CT-510",
    expiry: daysAheadDate(400),
    quantity: 32,
    sPrice: 399,
    pPrice: 295,
    storeId: DEMO_STORE_ID,
  },
  {
    id: "demo-med-6",
    name: "BENADRYL SYRUP 150ML",
    category: "Cough & Cold",
    batch: "BN-707",
    expiry: daysAheadDate(210),
    quantity: 64,
    sPrice: 135,
    pPrice: 98,
    storeId: DEMO_STORE_ID,
  },
];

export const DEMO_CUSTOMERS = [
  {
    id: "demo-cust-1",
    name: "Walk-in Patient",
    phone: "+91 90000 11111",
    address: "Local Area",
    storeId: DEMO_STORE_ID,
  },
  {
    id: "demo-cust-2",
    name: "Ramesh Sharma",
    phone: "+91 90000 22222",
    address: "Station Road",
    storeId: DEMO_STORE_ID,
  },
  {
    id: "demo-cust-3",
    name: "Priya Verma",
    phone: "+91 90000 33333",
    address: "Civil Lines",
    storeId: DEMO_STORE_ID,
  },
];

export const DEMO_SUPPLIERS = [
  {
    id: "demo-supp-1",
    name: "Apex Pharma Distributors",
    contact: "Suresh Mehta",
    phone: "+91 98000 10001",
    address: "Pharma Market",
    medicines: ["DOLO 650MG", "AUGMENTIN 625"],
    storeId: DEMO_STORE_ID,
  },
  {
    id: "demo-supp-2",
    name: "MedLife Wholesale",
    contact: "Anita Rao",
    phone: "+91 98000 20002",
    address: "Ring Road",
    medicines: ["PAN-D", "BENADRYL"],
    storeId: DEMO_STORE_ID,
  },
];

export const DEMO_BILLS = [
  {
    id: "demo-bill-1",
    invoiceId: "INV-DEMO-101",
    customerId: "demo-cust-2",
    customerName: "Ramesh Sharma",
    doctorName: "Dr. A. K. Gupta",
    items: [
      { id: "demo-med-1", name: "DOLO 650MG TABLET", price: 32, pPrice: 22, qty: 2, batch: "DL-402" },
      { id: "demo-med-3", name: "PAN-D CAPSULE", price: 195, pPrice: 140, qty: 1, batch: "PD-884" },
    ],
    subtotal: 259,
    tax: 46.62,
    total: 305.62,
    paidAmount: 305.62,
    paymentMethod: "upi",
    status: "paid",
    currency: "₹",
    storeId: DEMO_STORE_ID,
    createdAt: daysAgoIso(0),
  },
  {
    id: "demo-bill-2",
    invoiceId: "INV-DEMO-100",
    customerId: "demo-cust-3",
    customerName: "Priya Verma",
    doctorName: "Self/General",
    items: [
      { id: "demo-med-5", name: "CETAPHIL CLEANSER 125ML", price: 399, pPrice: 295, qty: 1, batch: "CT-510" },
    ],
    subtotal: 399,
    tax: 71.82,
    total: 470.82,
    paidAmount: 200,
    paymentMethod: "credit",
    status: "pending",
    currency: "₹",
    storeId: DEMO_STORE_ID,
    createdAt: daysAgoIso(1),
  },
  {
    id: "demo-bill-3",
    invoiceId: "INV-DEMO-099",
    customerId: "demo-cust-1",
    customerName: "Walk-in Patient",
    doctorName: "Dr. Nair",
    items: [
      { id: "demo-med-2", name: "AUGMENTIN 625 DUO", price: 220, pPrice: 165, qty: 2, batch: "AG-119" },
      { id: "demo-med-6", name: "BENADRYL SYRUP 150ML", price: 135, pPrice: 98, qty: 1, batch: "BN-707" },
    ],
    subtotal: 575,
    tax: 103.5,
    total: 678.5,
    paidAmount: 678.5,
    paymentMethod: "cash",
    status: "paid",
    currency: "₹",
    storeId: DEMO_STORE_ID,
    createdAt: daysAgoIso(2),
  },
  {
    id: "demo-bill-4",
    invoiceId: "INV-DEMO-098",
    customerId: "demo-cust-2",
    customerName: "Ramesh Sharma",
    doctorName: "Self/General",
    items: [
      { id: "demo-med-6", name: "BENADRYL SYRUP 150ML", price: 135, pPrice: 98, qty: 2, batch: "BN-707" },
    ],
    subtotal: 270,
    tax: 48.6,
    total: 318.6,
    paidAmount: 318.6,
    paymentMethod: "cash",
    status: "paid",
    currency: "₹",
    storeId: DEMO_STORE_ID,
    createdAt: daysAgoIso(4),
  },
];

export const DEMO_PURCHASES = [
  {
    id: "demo-purch-1",
    storeId: DEMO_STORE_ID,
    supplierId: "demo-supp-1",
    supplierName: "Apex Pharma Distributors",
    medicineName: "DOLO 650MG TABLET",
    quantity: 100,
    pPrice: 22,
    totalAmount: 2596,
    paidAmount: 2596,
    paymentMethod: "bank",
    status: "paid",
    createdAt: daysAgoIso(2),
  },
  {
    id: "demo-purch-2",
    storeId: DEMO_STORE_ID,
    supplierId: "demo-supp-2",
    supplierName: "MedLife Wholesale",
    medicineName: "PAN-D CAPSULE",
    quantity: 50,
    pPrice: 140,
    totalAmount: 8260,
    paidAmount: 4000,
    paymentMethod: "credit",
    status: "pending",
    createdAt: daysAgoIso(5),
  },
];

export function notifyDemoRestricted(actionLabel = "This action") {
  toast({
    variant: "destructive",
    title: "Demo Mode Restriction",
    description: `${actionLabel} is disabled in Demo Mode. Activate your Store License for full access.`,
  });
}
