
"use client";

import { useState, useEffect, useMemo } from "react";
import { Sidebar, BottomNav } from "@/components/layout/Navbar";
import { 
  Table, 
  TableBody, 
  TableCell, 
  TableHead, 
  TableHeader, 
  TableRow 
} from "@/components/ui/table";
import { Button } from "@/components/ui/button";
import { Plus, Search, MapPin, Truck, Phone, Loader2, Wallet, Printer, CreditCard } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { useFirestore, useSession, errorEmitter, FirestorePermissionError } from "@/firebase";
import { DEMO_SUPPLIERS, DEMO_PURCHASES, notifyDemoRestricted } from "@/lib/demo-data";
import { collection, onSnapshot, query, addDoc, doc, writeBatch, where, Timestamp } from "firebase/firestore";
import { 
  Dialog, 
  DialogContent, 
  DialogHeader, 
  DialogTitle,
  DialogTrigger,
  DialogFooter
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { toast } from "@/hooks/use-toast";
import { cn } from "@/lib/utils";
import { Skeleton } from "@/components/ui/skeleton";

export default function SuppliersPage() {
  const firestore = useFirestore();
  const { storeId, storeData, isLoadingSession, isDemo } = useSession();
  
  const [suppliers, setSuppliers] = useState<any[]>([]);
  const [purchases, setPurchases] = useState<any[]>([]);
  const [searchQuery, setSearchQuery] = useState("");
  const [isLoadingData, setIsLoadingData] = useState(true);
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [isPayDialogOpen, setIsPayDialogOpen] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [selectedSupplier, setSelectedSupplier] = useState<any>(null);
  const [paymentAmount, setPaymentAmount] = useState("");

  const [formData, setFormData] = useState({
    name: "",
    contact: "",
    phone: "",
    address: "",
    medicines: ""
  });

  const currency = storeData?.currency || "₹";

  useEffect(() => {
    if (isDemo) {
      setSuppliers([...DEMO_SUPPLIERS].sort((a, b) => a.name.localeCompare(b.name)));
      setPurchases([...DEMO_PURCHASES]);
      setIsLoadingData(false);
      return;
    }
    if (!storeId) {
      if (!isLoadingSession) setIsLoadingData(false);
      return;
    }

    setIsLoadingData(true);

    const qSupp = query(
      collection(firestore, "suppliers"), 
      where("storeId", "==", storeId)
    );
    const unsubscribeSupp = onSnapshot(qSupp, (snapshot) => {
      const data = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
      data.sort((a: any, b: any) => (a.name || "").localeCompare(b.name || ""));
      setSuppliers(data);
    }, (err) => {
      errorEmitter.emit('permission-error', new FirestorePermissionError({
        path: 'suppliers',
        operation: 'list'
      }));
    });

    const qPurch = query(
      collection(firestore, "purchases"), 
      where("storeId", "==", storeId)
    );
    const unsubscribePurch = onSnapshot(qPurch, (snapshot) => {
      setPurchases(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() })));
      setIsLoadingData(false);
    }, () => {
      setIsLoadingData(false);
    });

    return () => {
      unsubscribeSupp();
      unsubscribePurch();
    };
  }, [firestore, storeId, isLoadingSession, isDemo]);

  const supplierStats = useMemo(() => {
    const stats: Record<string, { totalPurchased: number, outstanding: number }> = {};
    purchases.forEach(p => {
      const sId = p.supplierId;
      if (!sId) return;
      if (!stats[sId]) stats[sId] = { totalPurchased: 0, outstanding: 0 };
      
      const total = Number(p.totalAmount) || 0;
      const paid = Number(p.paidAmount ?? (p.status === 'paid' ? total : 0));
      
      stats[sId].totalPurchased += total;
      stats[sId].outstanding += Math.max(0, total - paid);
    });
    return stats;
  }, [purchases]);

  const handleAddSupplier = async () => {
    if (isDemo) {
      notifyDemoRestricted("Adding suppliers");
      return;
    }
    if (!formData.name || !storeId) return;
    setIsSaving(true);
    
    const supplierData = {
      ...formData,
      storeId: storeId,
      medicines: formData.medicines.split(",").map(m => m.trim()).filter(m => m !== "")
    };

    addDoc(collection(firestore, "suppliers"), supplierData)
      .then(() => {
        setIsDialogOpen(false);
        setFormData({ name: "", contact: "", phone: "", address: "", medicines: "" });
        toast({ title: "Supplier Added" });
      })
      .catch(async () => {
        errorEmitter.emit('permission-error', new FirestorePermissionError({
          path: 'suppliers',
          operation: 'create',
          requestResourceData: supplierData
        }));
      })
      .finally(() => {
        setIsSaving(false);
      });
  };

  const handlePayVendor = async () => {
    if (isDemo) {
      notifyDemoRestricted("Recording vendor payments");
      return;
    }
    const amount = parseFloat(paymentAmount);
    if (!selectedSupplier || isNaN(amount) || amount <= 0) return;

    setIsProcessing(true);
    const batch = writeBatch(firestore);
    
    const pendingPurchases = purchases
      .filter(p => p.supplierId === selectedSupplier.id && p.status !== "paid")
      .sort((a, b) => {
        const dateA = a.createdAt instanceof Timestamp ? a.createdAt.toMillis() : new Date(a.createdAt).getTime();
        const dateB = b.createdAt instanceof Timestamp ? b.createdAt.toMillis() : new Date(b.createdAt).getTime();
        return dateA - dateB;
      });

    let remainingPayment = amount;

    pendingPurchases.forEach(purch => {
      if (remainingPayment <= 0) return;

      const total = Number(purch.totalAmount) || 0;
      const alreadyPaid = Number(purch.paidAmount) || 0;
      const due = total - alreadyPaid;

      if (due > 0) {
        const paymentToApply = Math.min(remainingPayment, due);
        const newPaidAmount = alreadyPaid + paymentToApply;
        
        const purchRef = doc(firestore, "purchases", purch.id);
        batch.update(purchRef, { 
          paidAmount: newPaidAmount,
          status: newPaidAmount >= (total - 0.01) ? "paid" : "pending"
        });

        remainingPayment -= paymentToApply;
      }
    });

    try {
      await batch.commit();
      toast({ title: "Payment Recorded" });
      setIsPayDialogOpen(false);
      setPaymentAmount("");
    } catch (error) {
      toast({ variant: "destructive", title: "Update Failed" });
    } finally {
      setIsProcessing(false);
    }
  };

  const handlePrintStatement = (supplier: any) => {
    if (isDemo) {
      notifyDemoRestricted("Printing vendor statements");
      return;
    }
    const supplierPurchases = purchases.filter(p => p.supplierId === supplier.id).sort((a, b) => {
      const dateA = a.createdAt instanceof Timestamp ? a.createdAt.toMillis() : new Date(a.createdAt).getTime();
      const dateB = b.createdAt instanceof Timestamp ? b.createdAt.toMillis() : new Date(b.createdAt).getTime();
      return dateA - dateB;
    });

    const stats = supplierStats[supplier.id] || { totalPurchased: 0, outstanding: 0 };
    const printWindow = window.open('', '_blank');
    if (!printWindow) return;

    const taxLabel = storeData?.address.toLowerCase().includes('india') ? 'GSTIN' : 'Tax ID';
    const taxValue = storeData?.taxNumber || 'Pending';

    printWindow.document.write(`
      <html>
        <head>
          <title>Vendor Ledger - ${supplier.name}</title>
          <style>
            @page { size: A4 portrait; margin: 15mm; }
            body { font-family: 'Inter', sans-serif; padding: 0; color: #111; margin: 0; font-size: 12px; }
            .ledger-box { width: 100%; border: 1px solid #eee; padding: 25px; box-sizing: border-box; }
            .header { display: flex; align-items: flex-start; gap: 20px; border-bottom: 2px solid #1e293b; padding-bottom: 15px; margin-bottom: 20px; }
            .header img { height: 70px; width: 70px; object-fit: contain; }
            .header-text { flex: 1; }
            .header-text h1 { margin: 0; font-size: 24px; text-transform: uppercase; font-weight: 900; color: #1e293b; }
            .header-text p { margin: 2px 0; font-size: 11px; color: #64748b; }
            .doc-title { text-align: center; font-weight: 900; font-size: 18px; margin-bottom: 20px; text-decoration: underline; color: #1e293b; letter-spacing: 1px; }
            .info-grid { display: flex; justify-content: space-between; margin-bottom: 30px; background: #f8fafc; padding: 15px; border-radius: 8px; border: 1px solid #e2e8f0; }
            .info-box h3 { margin: 0 0 5px 0; font-size: 10px; color: #64748b; text-transform: uppercase; }
            .info-box p { margin: 0; font-weight: bold; font-size: 14px; }
            table { width: 100%; border-collapse: collapse; margin-bottom: 30px; }
            th { text-align: left; background: #334155; color: white; padding: 10px 8px; font-size: 11px; text-transform: uppercase; }
            td { padding: 10px 8px; border-bottom: 1px solid #e2e8f0; font-size: 12px; }
            .amount { text-align: right; font-weight: bold; }
            .summary { margin-left: auto; width: 320px; background: #f1f5f9; padding: 15px; border-radius: 8px; border: 1px solid #cbd5e1; }
            .summary-row { display: flex; justify-content: space-between; padding: 6px 0; border-bottom: 1px dashed #cbd5e1; }
            .summary-row:last-child { border: none; font-size: 18px; font-weight: 900; color: #b91c1c; margin-top: 10px; padding-top: 10px; border-top: 2px solid #334155; }
            .footer { margin-top: 50px; font-size: 10px; color: #64748b; text-align: center; border-top: 1px solid #e2e8f0; padding-top: 15px; }
          </style>
        </head>
        <body>
          <div class="ledger-box">
            <div class="header">
              ${storeData?.logoUrl ? `<img src="${storeData.logoUrl}" />` : ''}
              <div class="header-text">
                <h1>${storeData?.name || 'SMART MEDICAL'}</h1>
                <p>${storeData?.address || ''}</p>
                <p>PH: ${storeData?.phone || ''} | ${taxLabel}: ${taxValue}</p>
              </div>
            </div>

            <div class="doc-title">VENDOR PURCHASE LEDGER</div>

            <div class="info-grid">
              <div class="info-box">
                <h3>Supplier / Vendor</h3>
                <p>${supplier.name}</p>
                <p style="font-weight:normal; font-size:11px;">${supplier.phone || ''}</p>
              </div>
              <div class="info-box" style="text-align:right">
                <h3>Statement Period</h3>
                <p>As of ${new Date().toLocaleDateString('en-IN')}</p>
              </div>
            </div>

            <table>
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Medicine / Item</th>
                  <th class="text-right">Total Amount</th>
                  <th class="text-right">Paid</th>
                  <th class="text-right">Due Balance</th>
                </tr>
              </thead>
              <tbody>
                ${supplierPurchases.map(p => {
                  const dateStr = p.createdAt instanceof Timestamp ? p.createdAt.toDate().toLocaleDateString('en-IN') : new Date(p.createdAt).toLocaleDateString('en-IN');
                  const total = Number(p.totalAmount) || 0;
                  const paid = Number(p.paidAmount ?? (p.status === 'paid' ? total : 0));
                  const due = Math.max(0, total - paid);
                  return `
                    <tr>
                      <td>${dateStr}</td>
                      <td style="font-weight:bold; text-transform:uppercase;">${p.medicineName}</td>
                      <td class="amount">${currency}${total.toFixed(2)}</td>
                      <td class="amount">${currency}${paid.toFixed(2)}</td>
                      <td class="amount" style="color: ${due > 0 ? '#b91c1c' : '#059669'}">${currency}${due.toFixed(2)}</td>
                    </tr>
                  `;
                }).join('')}
              </tbody>
            </table>

            <div class="summary">
              <div class="summary-row"><span>Gross Purchases:</span><span>${currency}${stats.totalPurchased.toFixed(2)}</span></div>
              <div class="summary-row"><span>Total Settlements:</span><span>${currency}${(stats.totalPurchased - stats.outstanding).toFixed(2)}</span></div>
              <div class="summary-row"><span>Current Outstanding:</span><span>${currency}${stats.outstanding.toFixed(2)}</span></div>
            </div>

            <div class="footer">
              <p>Certified that the above mentioned transactions are correct as per our books of account.</p>
              <div style="display:flex; justify-content:space-between; margin-top:40px;">
                <div style="border-top:1px solid #000; width:150px; padding-top:5px; font-weight:bold">Vendor Sign</div>
                <div style="border-top:1px solid #000; width:150px; padding-top:5px; font-weight:bold">Store Authority</div>
              </div>
            </div>
          </div>
          <script>window.onload = function(){ window.print(); setTimeout(() => window.close(), 500); }</script>
        </body>
      </html>
    `);
    printWindow.document.close();
  };

  const filteredSuppliers = suppliers.filter(s => 
    s.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
    (s.phone && s.phone.includes(searchQuery))
  );

  if (isLoadingSession) return <div className="flex h-screen items-center justify-center"><Loader2 className="animate-spin text-primary" /></div>;

  return (
    <div className="flex flex-col min-h-screen bg-background">
      <Sidebar />
      <main className="flex-1 p-4 md:p-8 pb-24 md:pb-8">
        <header className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-8">
          <div>
            <h1 className="text-3xl font-bold tracking-tight">Vendor Management</h1>
            <p className="text-muted-foreground">Manage Wholesale supply chain for {storeData?.name || 'Store'}.</p>
          </div>
          
          <div className="flex items-center gap-4">
            <div className="relative max-w-sm hidden md:block">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input placeholder="Search vendors..." className="pl-10 h-11" value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)} />
            </div>
            <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
              <DialogTrigger asChild>
                <Button className="h-11 gap-2 shadow-lg px-6 font-bold">
                  <Plus className="h-5 w-5" /> Add Vendor
                </Button>
              </DialogTrigger>
              <DialogContent>
                <DialogHeader><DialogTitle>New Supplier Details</DialogTitle></DialogHeader>
                <div className="grid gap-4 py-4">
                  <div className="grid gap-2"><Label>Company Name*</Label><Input value={formData.name} onChange={(e) => setFormData({...formData, name: e.target.value})} /></div>
                  <div className="grid grid-cols-2 gap-4">
                    <div className="grid gap-2"><Label>Contact Person</Label><Input value={formData.contact} onChange={(e) => setFormData({...formData, contact: e.target.value})} /></div>
                    <div className="grid gap-2"><Label>Phone</Label><Input value={formData.phone} onChange={(e) => setFormData({...formData, phone: e.target.value})} /></div>
                  </div>
                  <div className="grid gap-2"><Label>Office Address</Label><Input value={formData.address} onChange={(e) => setFormData({...formData, address: e.target.value})} /></div>
                  <div className="grid gap-2"><Label>Key Medicines (comma separated)</Label><Input placeholder="Amoxicillin, Crocin" value={formData.medicines} onChange={(e) => setFormData({...formData, medicines: e.target.value})} /></div>
                </div>
                <DialogFooter>
                  <Button onClick={handleAddSupplier} disabled={isSaving || !formData.name} className="w-full h-12 font-bold">
                    {isSaving ? "Saving..." : "Save Vendor"}
                  </Button>
                </DialogFooter>
              </DialogContent>
            </Dialog>
          </div>
        </header>

        <div className="md:hidden mb-6">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <Input placeholder="Search vendors..." className="pl-10 h-11" value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)} />
          </div>
        </div>

        {isLoadingData ? (
          <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
            {[1,2,3].map(i => <Skeleton key={i} className="h-48 w-full rounded-2xl" />)}
          </div>
        ) : (
          <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
            {filteredSuppliers.map(s => {
              const stats = supplierStats[s.id] || { totalPurchased: 0, outstanding: 0 };
              const hasDue = stats.outstanding > 0.01;
              return (
                <div key={s.id} className="bg-card border rounded-2xl p-6 shadow-sm flex flex-col justify-between hover:border-primary/30 transition-colors group">
                  <div>
                    <div className="flex justify-between items-start mb-4">
                      <div className="p-3 bg-primary/5 rounded-xl text-primary group-hover:bg-primary group-hover:text-white transition-colors"><Truck className="h-6 w-6" /></div>
                      <Badge variant={hasDue ? "destructive" : "secondary"} className="h-6 px-3">
                        {hasDue ? `Due: ${currency}${stats.outstanding.toFixed(0)}` : "All Paid"}
                      </Badge>
                    </div>
                    <h3 className="text-xl font-bold mb-1 truncate">{s.name}</h3>
                    <p className="text-sm text-muted-foreground mb-4 font-medium">{s.contact || "No contact person"}</p>
                    <div className="space-y-3 mb-6 text-sm">
                      <div className="flex items-center gap-3 text-muted-foreground"><Phone className="h-4 w-4 text-primary" /> {s.phone || "N/A"}</div>
                      <div className="flex items-center gap-3 text-muted-foreground"><MapPin className="h-4 w-4 text-primary" /> <span className="truncate">{s.address || "N/A"}</span></div>
                    </div>
                  </div>
                  <div className="flex gap-2 pt-2 border-t mt-auto">
                    {hasDue && (
                      <Button variant="default" size="sm" className="flex-1 gap-1 bg-red-600 hover:bg-red-700 h-10 font-bold" onClick={() => { setSelectedSupplier(s); setIsPayDialogOpen(true); }}>
                        <Wallet className="h-4 w-4" /> Pay
                      </Button>
                    )}
                    <Button variant="outline" size="sm" className="flex-1 gap-1 h-10 font-bold" onClick={() => handlePrintStatement(s)}>
                      <Printer className="h-4 w-4" /> Ledger
                    </Button>
                  </div>
                </div>
              );
            })}
            
            <button onClick={() => setIsDialogOpen(true)} className="border-2 border-dashed rounded-2xl p-8 flex flex-col items-center justify-center text-muted-foreground hover:bg-muted/50 hover:border-primary/30 transition-all gap-3 h-full min-h-[200px]">
              <div className="h-14 w-14 rounded-full bg-muted flex items-center justify-center group-hover:bg-primary/10"><Plus className="h-8 w-8" /></div>
              <span className="font-bold">Add New Supplier</span>
            </button>
          </div>
        )}

        <Dialog open={isPayDialogOpen} onOpenChange={setIsPayDialogOpen}>
          <DialogContent className="sm:max-w-[425px]">
            <DialogHeader><DialogTitle className="flex items-center gap-2"><CreditCard className="h-5 w-5 text-red-600" /> Vendor Payment</DialogTitle></DialogHeader>
            <div className="grid gap-4 py-4">
              <div className="bg-red-50 border border-red-100 p-5 rounded-2xl flex justify-between items-center text-red-700">
                <span className="text-xs font-bold uppercase tracking-widest">Total Payable</span>
                <span className="text-2xl font-black">{currency}{supplierStats[selectedSupplier?.id]?.outstanding.toFixed(2)}</span>
              </div>
              <div className="grid gap-2">
                <Label className="font-bold">Amount to Pay ({currency})</Label>
                <Input type="number" placeholder="Enter amount..." className="h-14 text-xl font-black" value={paymentAmount} onChange={(e) => setPaymentAmount(e.target.value)} autoFocus />
              </div>
            </div>
            <DialogFooter>
              <Button onClick={handlePayVendor} disabled={isProcessing || !paymentAmount} className="w-full h-14 bg-red-600 hover:bg-red-700 font-black uppercase tracking-widest text-lg shadow-xl">
                {isProcessing ? <Loader2 className="animate-spin h-6 w-6" /> : "Record Payment"}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </main>
      <BottomNav />
    </div>
  );
}
