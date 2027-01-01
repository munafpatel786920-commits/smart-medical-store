
"use client";

import { useState, useMemo, useEffect, useRef } from "react";
import { Sidebar, BottomNav } from "@/components/layout/Navbar";
import { 
  Card, 
  CardContent, 
  CardHeader, 
  CardTitle,
  CardFooter 
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { 
  Table, 
  TableBody, 
  TableCell, 
  TableHead, 
  TableHeader, 
  TableRow 
} from "@/components/ui/table";
import { 
  Search, 
  Trash2, 
  Printer, 
  Loader2, 
  CheckCircle2, 
  ShoppingCart, 
  User, 
  MessageSquare,
  UserPlus,
  AlertCircle,
  Stethoscope,
  Keyboard
} from "lucide-react";
import { 
  Select, 
  SelectContent, 
  SelectItem, 
  SelectTrigger, 
  SelectValue 
} from "@/components/ui/select";
import { 
  Dialog, 
  DialogContent, 
  DialogHeader, 
  DialogTitle,
  DialogFooter
} from "@/components/ui/dialog";
import { toast } from "@/hooks/use-toast";
import { useFirestore, errorEmitter, FirestorePermissionError, useSession } from "@/firebase";
import { DEMO_MEDICINES, DEMO_CUSTOMERS, DEMO_STORE_DATA, notifyDemoRestricted } from "@/lib/demo-data";
import { collection, serverTimestamp, onSnapshot, query, doc, writeBatch, increment, where, addDoc } from "firebase/firestore";
import { Separator } from "@/components/ui/separator";
import { cn } from "@/lib/utils";

/**
 * Modern Billing Checkout
 * UPDATED: Qty box arrows removed and styled cleaner.
 */
export default function BillingPage() {
  const firestore = useFirestore();
  const { storeId, user, isLoadingSession, isDemo } = useSession();
  
  const searchRef = useRef<HTMLInputElement>(null);
  const [availableMedicines, setAvailableMedicines] = useState<any[]>([]);
  const [allCustomers, setAllCustomers] = useState<any[]>([]);
  const [billItems, setBillItems] = useState<{ id: string; name: string; price: number; pPrice: number; qty: number; batch: string; expiry: string }[]>([]);
  const [selectedCustomer, setSelectedCustomer] = useState<any>(null);
  const [customerSearch, setCustomerSearch] = useState("");
  const [doctorName, setDoctorName] = useState("");
  const [paymentMethod, setPaymentMethod] = useState("cash");
  const [searchMedicine, setSearchMedicine] = useState("");
  const [isProcessing, setIsProcessing] = useState(false);
  const [invoiceId, setInvoiceId] = useState("");
  const [isPreviewOpen, setIsPreviewOpen] = useState(false);
  const [isQuickAddOpen, setIsQuickAddOpen] = useState(false);
  const [lastBill, setLastBill] = useState<any>(null);
  
  const [quickPatient, setQuickPatient] = useState({ name: "", phone: "" });
  const [isAddingPatient, setIsAddingPatient] = useState(false);

  const [storeConfig, setStoreConfig] = useState({
    storeName: "SMART MEDICAL",
    currency: "₹",
    taxRate: 18,
    address: "123 Medical Avenue",
    phone: "+91 98765 43210",
    taxNumber: "",
    logoUrl: "",
    upiId: ""
  });

  // Keyboard Shortcuts Logic
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'F2') {
        e.preventDefault();
        searchRef.current?.focus();
      }
      if (e.ctrlKey && e.key === 'Enter') {
        e.preventDefault();
        if (billItems.length > 0 && selectedCustomer) {
          handleProcessBill();
        }
      }
      if (e.key === 'Escape') {
        setSearchMedicine("");
        setCustomerSearch("");
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [billItems, selectedCustomer]);

  useEffect(() => {
    if (isDemo) {
      setStoreConfig(prev => ({
        ...prev,
        ...DEMO_STORE_DATA,
        storeName: DEMO_STORE_DATA.name,
        currency: DEMO_STORE_DATA.currency,
        taxRate: DEMO_STORE_DATA.taxRate,
        address: DEMO_STORE_DATA.address,
        phone: DEMO_STORE_DATA.phone,
      }));
      return;
    }
    if (!storeId || !user || isLoadingSession) return;
    const unsubscribe = onSnapshot(doc(firestore, "stores", storeId), (snapshot) => {
      if (snapshot.exists()) {
        const data = snapshot.data();
        setStoreConfig(prev => ({
          ...prev,
          ...data,
          storeName: data.name || data.storeName || prev.storeName,
          currency: data.currency || "₹",
          logoUrl: data.logoUrl || ""
        }));
      }
    }, (error) => {
      console.error("Error fetching store config:", error);
    });
    return () => unsubscribe();
  }, [firestore, storeId, user, isLoadingSession, isDemo]);

  useEffect(() => {
    if (isDemo) {
      const demoMeds = DEMO_MEDICINES.map(m => ({
        id: m.id,
        name: m.name,
        price: Number(m.sPrice) || 0,
        pPrice: Number(m.pPrice) || 0,
        stock: Number(m.quantity ?? 0),
        batch: m.batch || "N/A",
        expiry: m.expiry || "--"
      })).sort((a, b) => a.name.localeCompare(b.name));
      setAvailableMedicines(demoMeds);
      setAllCustomers([...DEMO_CUSTOMERS].sort((a, b) => a.name.localeCompare(b.name)));
      return;
    }
    if (!storeId || !user || isLoadingSession) return;

    const qMeds = query(collection(firestore, "medicines"), where("storeId", "==", storeId));
    const unsubMeds = onSnapshot(qMeds, (snapshot) => {
      const data = snapshot.docs.map(doc => ({
        id: doc.id,
        name: doc.data().name,
        price: Number(doc.data().sPrice) || 0,
        pPrice: Number(doc.data().pPrice) || 0,
        stock: Number(doc.data().quantity ?? 0),
        batch: doc.data().batch || "N/A",
        expiry: doc.data().expiry || "--"
      }));
      data.sort((a, b) => (a.name || "").localeCompare(b.name || ""));
      setAvailableMedicines(data);
    }, (error) => {
      console.error("Error fetching available medicines:", error);
    });

    const qCust = query(collection(firestore, "customers"), where("storeId", "==", storeId));
    const unsubCust = onSnapshot(qCust, (snapshot) => {
      const data = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
      data.sort((a: any, b: any) => (a.name || "").localeCompare(b.name || ""));
      setAllCustomers(data);
    }, (error) => {
      console.error("Error fetching customers:", error);
    });

    return () => { unsubMeds(); unsubCust(); };
  }, [firestore, storeId, user, isLoadingSession, isDemo]);

  useEffect(() => {
    setInvoiceId(`INV-${Date.now().toString().slice(-6)}`);
    setTimeout(() => searchRef.current?.focus(), 500);
  }, []);

  const filteredMedicines = useMemo(() => {
    const queryStr = searchMedicine.toLowerCase().trim();
    if (!queryStr) return [];
    return availableMedicines.filter(m => m.name.toLowerCase().includes(queryStr)).slice(0, 20);
  }, [availableMedicines, searchMedicine]);

  const filteredCustomers = useMemo(() => {
    const queryStr = customerSearch.toLowerCase().trim();
    if (!queryStr || selectedCustomer) return [];
    return allCustomers.filter(c => 
      c.name.toLowerCase().includes(queryStr) || 
      (c.phone && c.phone.includes(queryStr))
    );
  }, [allCustomers, customerSearch, selectedCustomer]);

  const subtotal = useMemo(() => billItems.reduce((acc, item) => acc + (item.price * item.qty), 0), [billItems]);
  const tax = subtotal * (storeConfig.taxRate / 100);
  const total = subtotal + tax;

  const addItemToBill = (medicine: any) => {
    if (medicine.stock <= 0) {
      toast({ title: "Out of Stock", variant: "destructive" });
      return;
    }
    setBillItems(prev => {
      const existing = prev.find(item => item.id === medicine.id);
      if (existing) {
        if (existing.qty + 1 > medicine.stock) {
           toast({ title: "Limit Reached", description: "Not enough stock available." });
           return prev;
        }
        return prev.map(item => item.id === medicine.id ? { ...item, qty: item.qty + 1 } : item);
      }
      return [...prev, { 
        id: medicine.id, 
        name: medicine.name, 
        price: medicine.price, 
        pPrice: medicine.pPrice,
        qty: 1,
        batch: medicine.batch,
        expiry: medicine.expiry
      }];
    });
    setSearchMedicine("");
    searchRef.current?.focus();
  };

  const handleQuickAddPatient = async () => {
    if (isDemo) {
      notifyDemoRestricted("Adding patients");
      return;
    }
    if (!quickPatient.name || !storeId) return;
    setIsAddingPatient(true);
    try {
      const docRef = await addDoc(collection(firestore, "customers"), {
        ...quickPatient,
        storeId,
        createdAt: serverTimestamp()
      });
      setSelectedCustomer({ id: docRef.id, ...quickPatient });
      setIsQuickAddOpen(false);
      setQuickPatient({ name: "", phone: "" });
      toast({ title: "Patient Added" });
    } catch (e) {
      console.error("Error adding patient:", e);
      toast({ variant: "destructive", title: "Error adding patient" });
    } finally {
      setIsAddingPatient(false);
    }
  };

  const handleProcessBill = async () => {
    if (isDemo) {
      notifyDemoRestricted("Generating and saving invoices");
      return;
    }
    if (billItems.length === 0 || !selectedCustomer || !storeId) {
      toast({ title: "Missing Info", description: "Please select a patient and add items.", variant: "destructive" });
      return;
    }
    setIsProcessing(true);

    const batch = writeBatch(firestore);
    const billData = {
      customerName: selectedCustomer.name,
      customerId: selectedCustomer.id,
      doctorName: doctorName || "Self/General",
      items: [...billItems],
      subtotal,
      tax,
      total,
      paidAmount: paymentMethod === "credit" ? 0 : total,
      paymentMethod,
      status: paymentMethod === "credit" ? "pending" : "paid",
      invoiceId,
      createdAt: serverTimestamp(),
      currency: storeConfig.currency,
      storeId: storeId
    };

    const billRef = doc(collection(firestore, "bills"));
    batch.set(billRef, billData);
    
    billItems.forEach((item) => {
      batch.update(doc(firestore, "medicines", item.id), { 
        quantity: increment(-item.qty) 
      });
    });

    batch.commit()
      .then(() => {
        setLastBill({ ...billData, createdAt: new Date().toISOString() });
        setIsPreviewOpen(true);
        setBillItems([]);
        setSelectedCustomer(null);
        setCustomerSearch("");
        setDoctorName("");
        setInvoiceId(`INV-${Date.now().toString().slice(-6)}`);
        toast({ title: "Bill Generated Successfully!" });
      })
      .catch((err: any) => {
        errorEmitter.emit('permission-error', new FirestorePermissionError({ 
          path: 'bills', 
          operation: 'write', 
          requestResourceData: billData 
        }));
      })
      .finally(() => {
        setIsProcessing(false);
      });
  };

  const handlePrint = () => {
    if (isDemo) {
      notifyDemoRestricted("Printing invoices");
      return;
    }
    if (!lastBill) return;
    const printWindow = window.open('', '_blank');
    if (!printWindow) return;

    const taxLabel = storeConfig.taxNumber ? (storeConfig.address.toLowerCase().includes('india') ? 'GSTIN' : 'Tax ID') : 'Tax ID';
    const taxValue = storeConfig.taxNumber || 'Pending';

    // Dynamic UPI QR Code
    let qrHtml = '';
    if (storeConfig.upiId) {
      const upiUrl = `upi://pay?pa=${storeConfig.upiId}&pn=${encodeURIComponent(storeConfig.storeName)}&am=${lastBill.total.toFixed(2)}&cu=INR`;
      const qrCodeUrl = `https://api.qrserver.com/v1/create-qr-code/?size=120x120&data=${encodeURIComponent(upiUrl)}`;
      qrHtml = `
        <div class="qr-container">
          <p>SCAN TO PAY</p>
          <img src="${qrCodeUrl}" />
          <p class="upi-id">${storeConfig.upiId}</p>
        </div>
      `;
    }

    printWindow.document.write(`
      <html>
        <head>
          <title>Invoice ${lastBill.invoiceId}</title>
          <style>
            @page { size: A5 portrait; margin: 10mm; }
            body { font-family: 'Courier New', Courier, monospace; font-size: 12px; color: #000; margin: 0; padding: 0; line-height: 1.4; }
            .invoice-box { width: 100%; border: 1px solid #000; padding: 10px; box-sizing: border-box; }
            .header { display: flex; align-items: flex-start; gap: 15px; border-bottom: 1px double #000; padding-bottom: 10px; margin-bottom: 10px; }
            .header img { height: 60px; width: 60px; object-fit: contain; }
            .header-text { flex: 1; text-align: left; }
            .header-text h1 { margin: 0; font-size: 18px; text-transform: uppercase; font-weight: bold; }
            .header-text p { margin: 2px 0; font-size: 10px; }
            .bill-title { text-align: center; font-weight: bold; text-decoration: underline; margin-bottom: 10px; font-size: 14px; }
            .meta-info { display: flex; justify-content: space-between; border-bottom: 1px dashed #000; padding-bottom: 5px; margin-bottom: 10px; }
            .meta-info div { width: 48%; }
            table { width: 100%; border-collapse: collapse; margin-bottom: 10px; }
            th { text-align: left; border-bottom: 1px solid #000; border-top: 1px solid #000; padding: 5px 2px; font-size: 10px; text-transform: uppercase; }
            td { padding: 4px 2px; vertical-align: top; font-size: 11px; }
            .text-right { text-align: right; }
            .text-center { text-align: center; }
            .flex-bottom { display: flex; justify-content: space-between; align-items: flex-start; gap: 10px; }
            .totals-section { width: 60%; border-top: 1px solid #000; padding-top: 5px; }
            .totals-row { display: flex; justify-content: space-between; padding: 2px 0; }
            .grand-total { font-weight: bold; font-size: 14px; border-top: 1px double #000; margin-top: 5px; padding-top: 5px; }
            .qr-container { text-align: center; border: 1px solid #eee; padding: 5px; width: 130px; }
            .qr-container p { margin: 0; font-size: 8px; font-weight: bold; }
            .qr-container .upi-id { font-size: 7px; color: #666; margin-top: 2px; }
            .footer { margin-top: 10px; font-size: 9px; border-top: 1px dashed #000; padding-top: 5px; }
            .signature-box { display: flex; justify-content: space-between; margin-top: 20px; }
            .signature-box div { text-align: center; width: 40%; border-top: 1px solid #000; padding-top: 5px; font-weight: bold; }
          </style>
        </head>
        <body>
          <div class="invoice-box">
            <div class="header">
              ${storeConfig.logoUrl ? `<img src="${storeConfig.logoUrl}" />` : ''}
              <div class="header-text">
                <h1>${storeConfig.storeName}</h1>
                <p>${storeConfig.address}</p>
                <p>PH: ${storeConfig.phone} | ${taxLabel}: ${taxValue}</p>
              </div>
            </div>
            
            <div class="bill-title">RETAIL INVOICE / CASH MEMO</div>

            <div class="meta-info">
              <div>
                <p>PATIENT: <b>${lastBill.customerName}</b></p>
                <p>DOCTOR: <b>${lastBill.doctorName || 'N/A'}</b></p>
                <p>MODE: ${lastBill.paymentMethod.toUpperCase()}</p>
              </div>
              <div class="text-right">
                <p>BILL NO: <b>${lastBill.invoiceId}</b></p>
                <p>DATE: ${new Date().toLocaleDateString()} ${new Date().toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'})}</p>
              </div>
            </div>

            <table>
              <thead>
                <tr>
                  <th style="width: 40%">DESCRIPTION</th>
                  <th class="text-center">BATCH</th>
                  <th class="text-center">EXP</th>
                  <th class="text-center">QTY</th>
                  <th class="text-right">RATE</th>
                  <th class="text-right">AMOUNT</th>
                </tr>
              </thead>
              <tbody>
                ${lastBill.items.map((i: any) => `
                  <tr>
                    <td>${i.name}</td>
                    <td class="text-center">${i.batch || 'N/A'}</td>
                    <td class="text-center">${i.expiry || '--'}</td>
                    <td class="text-center">${i.qty}</td>
                    <td class="text-right">${Number(i.price).toFixed(2)}</td>
                    <td class="text-right">${(Number(i.price) * Number(i.qty)).toFixed(2)}</td>
                  </tr>
                `).join('')}
              </tbody>
            </table>

            <div class="flex-bottom">
              ${qrHtml}
              <div class="totals-section">
                <div class="totals-row">
                  <span>SUBTOTAL:</span>
                  <span>${storeConfig.currency}${lastBill.subtotal.toFixed(2)}</span>
                </div>
                <div class="totals-row">
                  <span>TAX (${storeConfig.taxRate}%):</span>
                  <span>${storeConfig.currency}${lastBill.tax.toFixed(2)}</span>
                </div>
                <div class="totals-row grand-total">
                  <span>NET PAYABLE:</span>
                  <span>${storeConfig.currency}${lastBill.total.toFixed(2)}</span>
                </div>
              </div>
            </div>

            <div class="footer">
              <p><b>Notes:</b> Medicines once sold will not be taken back or exchanged. Check expiry before use.</p>
              <div class="signature-box">
                <div>Patient Signature</div>
                <div>Authorized Signatory</div>
              </div>
            </div>
          </div>
          <script>window.print(); setTimeout(() => window.close(), 500);</script>
        </body>
      </html>
    `);
    printWindow.document.close();
  };

  if (isLoadingSession) return <div className="flex h-screen items-center justify-center"><Loader2 className="animate-spin text-primary" /></div>;

  const isReady = billItems.length > 0 && selectedCustomer && storeId;

  return (
    <div className="flex flex-col min-h-screen bg-background">
      <Sidebar />
      <main className="flex-1 w-full px-3 sm:px-4 md:px-5 py-4 md:py-5 pb-20 md:pb-8">
        <header className="mb-8 pb-5 border-b border-border flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div className="space-y-1">
            <p className="text-xs font-medium text-muted-foreground">
              {storeConfig.storeName} · Tax Rate: {storeConfig.taxRate}%
            </p>
            <h1 className="font-headline text-3xl font-semibold tracking-tight text-foreground">
              Billing Checkout
            </h1>
          </div>
          <div className="flex items-center gap-2 px-3 py-1.5 bg-card rounded-md border border-border text-xs text-muted-foreground">
            <Keyboard className="h-3.5 w-3.5" />
            <span>F2: Search · Ctrl+Enter: Print</span>
          </div>
        </header>

        <div className="grid gap-6 lg:grid-cols-3">
          <div className="lg:col-span-2 space-y-6 min-w-0">
            <Card className="border border-border bg-card shadow-sm">
              <CardContent className="grid gap-4 md:grid-cols-3 pt-6">
                <div className="space-y-2 relative min-w-0">
                  <Label className="text-xs font-medium text-muted-foreground">Select Patient</Label>
                  <div className="relative">
                    <User className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                    <Input 
                      placeholder="Search patient..." 
                      value={selectedCustomer ? selectedCustomer.name : customerSearch} 
                      onChange={(e) => {
                        setCustomerSearch(e.target.value);
                        if (selectedCustomer) setSelectedCustomer(null);
                      }} 
                      className="pl-10 h-12 border-primary/20 font-bold"
                    />
                    {customerSearch && !selectedCustomer && (
                      <div className="absolute top-full left-0 right-0 mt-2 bg-popover border rounded-xl shadow-2xl z-50 overflow-hidden max-h-48 overflow-y-auto">
                        {filteredCustomers.map(c => (
                          <button key={c.id} className="w-full text-left px-4 py-3 hover:bg-accent border-b last:border-0" onClick={() => setSelectedCustomer(c)}>
                            <div className="font-bold">{c.name}</div>
                            <div className="text-[10px] text-muted-foreground uppercase">{c.phone || "No contact"}</div>
                          </button>
                        ))}
                        {filteredCustomers.length === 0 && (
                          <div className="p-4 text-center">
                            <p className="text-xs text-muted-foreground mb-2">No patient found</p>
                            <Button size="sm" variant="outline" className="gap-2" onClick={() => setIsQuickAddOpen(true)}>
                              <UserPlus className="h-3 w-3" /> Quick Add Patient
                            </Button>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                </div>
                <div className="space-y-2 min-w-0">
                  <Label className="text-xs font-medium text-muted-foreground">Consulting Doctor</Label>
                  <div className="relative">
                    <Stethoscope className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                    <Input 
                      placeholder="Dr. Name (Optional)" 
                      value={doctorName} 
                      onChange={(e) => setDoctorName(e.target.value)}
                      className="pl-10 h-11 border-border"
                    />
                  </div>
                </div>
                <div className="space-y-2 min-w-0">
                  <Label className="text-xs font-medium text-muted-foreground">Payment Method</Label>
                  <Select value={paymentMethod} onValueChange={setPaymentMethod}>
                    <SelectTrigger className="h-11 border-border">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="cash">Cash Payment</SelectItem>
                      <SelectItem value="card">Card / UPI</SelectItem>
                      <SelectItem value="online">Online Transfer</SelectItem>
                      <SelectItem value="credit" className="text-amber-700 font-medium">Credit (Due)</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </CardContent>
            </Card>

            <Card className="border border-border bg-card shadow-sm overflow-hidden">
              <CardHeader className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-border/80">
                <CardTitle className="font-headline text-lg font-semibold flex items-center gap-2 text-foreground">
                  <ShoppingCart className="h-4 w-4 text-primary" /> Cart Items
                </CardTitle>
                <div className="relative w-full sm:w-64">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                  <Input 
                    ref={searchRef}
                    placeholder="Search medicine (F2)..." 
                    className="pl-10 h-10 border-border" 
                    value={searchMedicine} 
                    onChange={(e) => setSearchMedicine(e.target.value)} 
                  />
                  {searchMedicine && (
                    <div className="absolute top-full left-0 right-0 mt-1.5 bg-popover border border-border rounded-md shadow-md z-50 overflow-hidden max-h-72 overflow-y-auto">
                      {filteredMedicines.map(m => (
                        <button key={m.id} disabled={m.stock <= 0} className="w-full text-left px-4 py-2.5 hover:bg-muted flex justify-between items-center border-b last:border-0 disabled:opacity-50" onClick={() => addItemToBill(m)}>
                          <div className="flex flex-col min-w-0 pr-2">
                            <span className="font-medium text-sm truncate">{m.name}</span>
                            <span className={cn("text-xs font-mono tabular-nums", m.stock < 10 ? "text-destructive" : "text-muted-foreground")}>Stock: {m.stock}</span>
                          </div>
                          <span className="font-mono tabular-nums font-semibold text-sm text-primary shrink-0">{storeConfig.currency}{m.price.toFixed(2)}</span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </CardHeader>
              <CardContent className="p-0 overflow-x-auto">
                <Table>
                  <TableHeader className="bg-muted/40">
                    <TableRow>
                      <TableHead className="pl-6 font-medium text-xs text-muted-foreground">Medicine</TableHead>
                      <TableHead className="text-center font-medium text-xs text-muted-foreground">Qty</TableHead>
                      <TableHead className="text-right font-medium text-xs text-muted-foreground">Price</TableHead>
                      <TableHead className="text-right font-medium text-xs text-muted-foreground">Total</TableHead>
                      <TableHead className="w-[52px]"></TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {billItems.map(item => (
                      <TableRow key={item.id}>
                        <TableCell className="font-bold pl-6">
                          <div className="flex flex-col">
                            <span>{item.name}</span>
                            <span className="text-[9px] text-muted-foreground uppercase">Batch: {item.batch} | Exp: {item.expiry}</span>
                          </div>
                        </TableCell>
                        <TableCell className="text-center">
                          <Input 
                            type="text"
                            inputMode="numeric"
                            value={item.qty === 0 ? "" : item.qty} 
                            onChange={(e) => {
                              const val = e.target.value === "" ? 0 : parseInt(e.target.value) || 0;
                              setBillItems(prev => prev.map(i => i.id === item.id ? { ...i, qty: val } : i));
                            }} 
                            onBlur={(e) => {
                              if (parseInt(e.target.value) <= 0 || !e.target.value) {
                                setBillItems(prev => prev.map(i => i.id === item.id ? { ...i, qty: 1 } : i));
                              }
                            }}
                            className="h-8 w-16 mx-auto text-center font-bold [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none" 
                          />
                        </TableCell>
                        <TableCell className="text-right font-medium text-muted-foreground">{storeConfig.currency}{item.price.toFixed(2)}</TableCell>
                        <TableCell className="text-right font-black text-primary">{storeConfig.currency}{(item.price * item.qty).toFixed(2)}</TableCell>
                        <TableCell className="pr-4">
                          <Button variant="ghost" size="icon" className="h-8 w-8 text-destructive" onClick={() => setBillItems(prev => prev.filter(i => i.id !== item.id))}>
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        </TableCell>
                      </TableRow>
                    ))}
                    {billItems.length === 0 && (
                      <TableRow><TableCell colSpan={5} className="h-32 text-center text-muted-foreground italic">Add items to start billing</TableCell></TableRow>
                    )}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>
          </div>

          <div className="space-y-6 min-w-0">
            <Card className={cn(
              "text-primary-foreground shadow-sm border border-primary/80 overflow-hidden transition-colors",
              paymentMethod === 'credit' ? "bg-amber-800 border-amber-900" : "bg-primary"
            )}>
              <CardHeader className="border-b border-white/15 pb-4">
                <CardTitle className="font-headline text-xl font-semibold tracking-tight">
                  Order Summary
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-4 pt-6">
                <div className="flex justify-between text-sm text-white/80">
                  <span>Subtotal</span>
                  <span className="font-mono tabular-nums">{storeConfig.currency}{subtotal.toFixed(2)}</span>
                </div>
                <div className="flex justify-between text-sm text-white/80">
                  <span>Tax ({storeConfig.taxRate}%)</span>
                  <span className="font-mono tabular-nums">{storeConfig.currency}{tax.toFixed(2)}</span>
                </div>
                <Separator className="bg-white/20" />
                <div className="flex items-baseline justify-between gap-2">
                  <span className="text-sm font-medium text-white/90 uppercase tracking-wider">Total</span>
                  <span className="font-mono tabular-nums text-3xl font-semibold truncate">
                    {storeConfig.currency}{total.toFixed(2)}
                  </span>
                </div>
              </CardContent>
              <CardFooter className="pt-2 pb-6">
                <div className="w-full space-y-3">
                  {!selectedCustomer && billItems.length > 0 && (
                    <div className="bg-white/10 p-2.5 rounded-md flex items-center gap-2 text-xs">
                      <AlertCircle className="h-4 w-4 shrink-0" /> Please select a patient to proceed
                    </div>
                  )}
                  <Button
                    className="w-full bg-card text-primary hover:bg-background font-semibold text-sm h-12 rounded-md shadow-sm"
                    onClick={handleProcessBill}
                    disabled={isProcessing || !isReady}
                  >
                    {isProcessing ? <Loader2 className="animate-spin h-4 w-4" /> : "Generate Invoice"}
                  </Button>
                </div>
              </CardFooter>
            </Card>
          </div>
        </div>

        {/* Quick Add Patient Dialog */}
        <Dialog open={isQuickAddOpen} onOpenChange={setIsQuickAddOpen}>
          <DialogContent className="sm:max-w-md">
            <DialogHeader><DialogTitle>Register New Patient</DialogTitle></DialogHeader>
            <div className="space-y-4 py-4">
              <div className="space-y-2">
                <Label>Full Name*</Label>
                <Input value={quickPatient.name} onChange={e => setQuickPatient({...quickPatient, name: e.target.value})} />
              </div>
              <div className="space-y-2">
                <Label>Phone Number</Label>
                <Input value={quickPatient.phone} onChange={e => setQuickPatient({...quickPatient, phone: e.target.value})} />
              </div>
            </div>
            <DialogFooter>
              <Button onClick={handleQuickAddPatient} disabled={isAddingPatient || !quickPatient.name} className="w-full h-12 font-bold">
                {isAddingPatient ? "Adding..." : "Add & Select Patient"}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        {/* Success Preview Dialog */}
        <Dialog open={isPreviewOpen} onOpenChange={setIsPreviewOpen}>
          <DialogContent className="sm:max-w-md text-center py-10">
            <div className="h-20 w-20 bg-green-100 text-green-600 rounded-full flex items-center justify-center mx-auto mb-6">
              <CheckCircle2 className="h-10 w-10" />
            </div>
            <DialogHeader>
              <DialogTitle className="text-3xl font-black text-center uppercase tracking-tighter">Bill Generated!</DialogTitle>
            </DialogHeader>
            <p className="text-muted-foreground mt-2">Invoice <b>{lastBill?.invoiceId}</b> saved.</p>
            <div className="grid grid-cols-2 gap-4 mt-8">
              <Button variant="outline" className="h-12 font-bold gap-2 text-green-600 border-green-200">
                <MessageSquare className="h-4 w-4" /> WhatsApp
              </Button>
              <Button className="h-12 font-bold gap-2" onClick={handlePrint}>
                <Printer className="h-4 w-4" /> Print Receipt
              </Button>
            </div>
          </DialogContent>
        </Dialog>
      </main>
      <BottomNav />
    </div>
  );
}
