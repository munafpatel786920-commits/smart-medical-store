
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
import { Input } from "@/components/ui/input";
import { Plus, Search, Phone, Loader2, UserPlus, CreditCard, Users, Printer, Wallet, MessageSquare, History, FileText } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { useFirestore, errorEmitter, FirestorePermissionError, useSession } from "@/firebase";
import { DEMO_CUSTOMERS, DEMO_BILLS, notifyDemoRestricted } from "@/lib/demo-data";
import { collection, onSnapshot, query, orderBy, addDoc, serverTimestamp, doc, writeBatch, where, Timestamp } from "firebase/firestore";
import { 
  Dialog, 
  DialogContent, 
  DialogHeader, 
  DialogTitle,
  DialogTrigger,
  DialogFooter
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { ScrollArea } from "@/components/ui/scroll-area";
import { toast } from "@/hooks/use-toast";
import { cn } from "@/lib/utils";

export default function CustomersPage() {
  const firestore = useFirestore();
  const { storeId, storeData, user, isLoadingSession, isDemo } = useSession();
  
  const [customers, setCustomers] = useState<any[]>([]);
  const [bills, setBills] = useState<any[]>([]);
  const [searchQuery, setSearchQuery] = useState("");
  const [isLoading, setIsLoading] = useState(true);
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [isPayDialogOpen, setIsPayDialogOpen] = useState(false);
  const [isHistoryOpen, setIsHistoryOpen] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [isCollecting, setIsCollecting] = useState(false);
  const [selectedCustomer, setSelectedCustomer] = useState<any>(null);
  const [paymentAmount, setPaymentAmount] = useState("");

  const [formData, setFormData] = useState({
    name: "",
    phone: "",
    address: ""
  });

  const currency = storeData?.currency || "₹";

  useEffect(() => {
    if (isDemo) {
      setCustomers([...DEMO_CUSTOMERS].sort((a, b) => a.name.localeCompare(b.name)));
      setBills([...DEMO_BILLS].sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()));
      setIsLoading(false);
      return;
    }
    if (!storeId || !user || isLoadingSession) {
      if (!isLoadingSession) setIsLoading(false);
      return;
    }

    const qCust = query(
      collection(firestore, "customers"), 
      where("storeId", "==", storeId)
    );
    const unsubscribeCust = onSnapshot(qCust, (snapshot) => {
      const data = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
      data.sort((a: any, b: any) => (a.name || "").localeCompare(b.name || ""));
      setCustomers(data);
    }, (err) => {
      errorEmitter.emit('permission-error', new FirestorePermissionError({ path: 'customers', operation: 'list' }));
    });

    const qBills = query(
      collection(firestore, "bills"), 
      where("storeId", "==", storeId)
    );
    const unsubscribeBills = onSnapshot(qBills, (snapshot) => {
      const data = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
      data.sort((a: any, b: any) => {
        const timeA = a.createdAt?.seconds || 0;
        const timeB = b.createdAt?.seconds || 0;
        return timeB - timeA;
      });
      setBills(data);
      setIsLoading(false);
    }, (error) => {
      console.error("Error fetching bills:", error);
      setIsLoading(false);
    });

    return () => {
      unsubscribeCust();
      unsubscribeBills();
    };
  }, [firestore, storeId, user, isLoadingSession, isDemo]);

  const customerStats = useMemo(() => {
    const stats: Record<string, { totalSpent: number, outstanding: number, visitCount: number }> = {};
    bills.forEach(bill => {
      const cId = bill.customerId;
      if (!cId) return;
      if (!stats[cId]) stats[cId] = { totalSpent: 0, outstanding: 0, visitCount: 0 };
      const total = Number(bill.total) || 0;
      const paid = Number(bill.paidAmount ?? (bill.status === 'paid' ? total : 0));
      stats[cId].totalSpent += total;
      stats[cId].visitCount += 1;
      stats[cId].outstanding += Math.max(0, total - paid);
    });
    return stats;
  }, [bills]);

  const handleAddCustomer = async () => {
    if (isDemo) {
      notifyDemoRestricted("Adding customers");
      return;
    }
    if (!formData.name || !storeId) return;
    setIsSaving(true);
    const customerData = { ...formData, storeId, createdAt: serverTimestamp() };
    addDoc(collection(firestore, "customers"), customerData)
      .then(() => {
        setIsDialogOpen(false);
        setFormData({ name: "", phone: "", address: "" });
        toast({ title: "Customer Added" });
      })
      .catch(() => {
        errorEmitter.emit('permission-error', new FirestorePermissionError({
          path: 'customers',
          operation: 'create',
          requestResourceData: customerData
        }));
      })
      .finally(() => setIsSaving(false));
  };

  const handleCollectPayment = async () => {
    if (isDemo) {
      notifyDemoRestricted("Recording customer payments");
      return;
    }
    const amount = parseFloat(paymentAmount);
    if (!selectedCustomer || isNaN(amount) || amount <= 0) return;
    setIsCollecting(true);
    const batch = writeBatch(firestore);
    const pendingBills = bills
      .filter(b => b.customerId === selectedCustomer.id && b.status !== "paid")
      .sort((a, b) => (a.createdAt?.seconds || 0) - (b.createdAt?.seconds || 0));

    let remainingPayment = amount;
    pendingBills.forEach(bill => {
      if (remainingPayment <= 0) return;
      const billTotal = Number(bill.total) || 0;
      const alreadyPaid = Number(bill.paidAmount) || 0;
      const due = billTotal - alreadyPaid;
      if (due > 0) {
        const paymentToApply = Math.min(remainingPayment, due);
        const newPaidAmount = alreadyPaid + paymentToApply;
        batch.update(doc(firestore, "bills", bill.id), { 
          paidAmount: newPaidAmount,
          status: newPaidAmount >= (billTotal - 0.01) ? "paid" : "pending"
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
      console.error("Payment Record Error:", error);
      toast({ variant: "destructive", title: "Update Failed" });
    } finally {
      setIsCollecting(false);
    }
  };

  const handlePrintStatement = (customer: any) => {
    if (isDemo) {
      notifyDemoRestricted("Printing customer statements");
      return;
    }
    const customerBills = bills.filter(b => b.customerId === customer.id).sort((a, b) => {
      const timeA = a.createdAt?.seconds || 0;
      const timeB = b.createdAt?.seconds || 0;
      return timeA - timeB;
    });

    const stats = customerStats[customer.id] || { totalSpent: 0, outstanding: 0, visitCount: 0 };
    const printWindow = window.open('', '_blank');
    if (!printWindow) return;

    const taxLabel = storeData?.address.toLowerCase().includes('india') ? 'GSTIN' : 'Tax ID';
    const taxValue = storeData?.taxNumber || 'Pending';

    printWindow.document.write(`
      <html>
        <head>
          <title>Statement - ${customer.name}</title>
          <style>
            @page { size: A4 portrait; margin: 15mm; }
            body { font-family: 'Inter', -apple-system, sans-serif; color: #000; margin: 0; padding: 0; line-height: 1.4; font-size: 12px; }
            .statement-box { width: 100%; border: 1px solid #eee; padding: 20px; box-sizing: border-box; }
            .header { display: flex; align-items: flex-start; gap: 20px; border-bottom: 2px solid #000; padding-bottom: 15px; margin-bottom: 20px; }
            .header img { height: 70px; width: 70px; object-fit: contain; }
            .header-text { flex: 1; }
            .header-text h1 { margin: 0; font-size: 24px; text-transform: uppercase; font-weight: 900; color: #2563eb; }
            .header-text p { margin: 2px 0; font-size: 11px; color: #4b5563; }
            .doc-title { text-align: center; font-weight: 900; font-size: 18px; margin-bottom: 20px; text-decoration: underline; letter-spacing: 1px; }
            .info-grid { display: flex; justify-content: space-between; margin-bottom: 30px; background: #f8fafc; padding: 15px; border-radius: 8px; border: 1px solid #e2e8f0; }
            .info-box h3 { margin: 0 0 5px 0; font-size: 10px; color: #64748b; text-transform: uppercase; letter-spacing: 1px; }
            .info-box p { margin: 0; font-weight: bold; font-size: 14px; color: #1e293b; }
            table { width: 100%; border-collapse: collapse; margin-bottom: 30px; }
            th { text-align: left; background: #1e293b; color: white; padding: 10px 8px; font-size: 11px; text-transform: uppercase; }
            td { padding: 10px 8px; border-bottom: 1px solid #e2e8f0; font-size: 12px; }
            .text-right { text-align: right; }
            .font-bold { font-weight: bold; }
            .summary { margin-left: auto; width: 300px; background: #f1f5f9; padding: 15px; border-radius: 8px; border: 1px solid #cbd5e1; }
            .summary-row { display: flex; justify-content: space-between; padding: 5px 0; border-bottom: 1px dashed #cbd5e1; }
            .summary-row:last-child { border: none; font-size: 16px; font-weight: 900; color: #dc2626; margin-top: 10px; padding-top: 10px; border-top: 1px solid #94a3b8; }
            .footer { margin-top: 50px; font-size: 10px; color: #64748b; border-top: 1px solid #e2e8f0; padding-top: 15px; }
            .sig-box { display: flex; justify-content: space-between; margin-top: 40px; }
            .sig-line { border-top: 1px solid #000; width: 150px; text-align: center; padding-top: 5px; font-weight: bold; font-size: 11px; }
          </style>
        </head>
        <body>
          <div class="statement-box">
            <div class="header">
              ${storeData?.logoUrl ? `<img src="${storeData.logoUrl}" />` : ''}
              <div class="header-text">
                <h1>${storeData?.name || 'SMART MEDICAL'}</h1>
                <p>${storeData?.address || ''}</p>
                <p>PH: ${storeData?.phone || ''} | ${taxLabel}: ${taxValue}</p>
              </div>
            </div>

            <div class="doc-title">PATIENT ACCOUNT STATEMENT</div>

            <div class="info-grid">
              <div class="info-box">
                <h3>Patient Details</h3>
                <p>${customer.name}</p>
                <p style="font-weight:normal; font-size:11px;">${customer.phone || 'No Phone'}</p>
              </div>
              <div class="info-box" style="text-align:right">
                <h3>Statement Date</h3>
                <p>${new Date().toLocaleDateString('en-IN')}</p>
              </div>
            </div>

            <table>
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Bill / Invoice ID</th>
                  <th>Method</th>
                  <th class="text-right">Bill Amount</th>
                  <th class="text-right">Paid</th>
                  <th class="text-right">Balance</th>
                </tr>
              </thead>
              <tbody>
                ${customerBills.map(b => {
                  const dateStr = b.createdAt instanceof Timestamp ? b.createdAt.toDate().toLocaleDateString('en-IN') : new Date(b.createdAt).toLocaleDateString('en-IN');
                  const total = Number(b.total) || 0;
                  const paid = Number(b.paidAmount ?? (b.status === 'paid' ? total : 0));
                  const balance = Math.max(0, total - paid);
                  return `
                    <tr>
                      <td>${dateStr}</td>
                      <td class="font-bold">${b.invoiceId}</td>
                      <td style="text-transform:uppercase">${b.paymentMethod}</td>
                      <td class="text-right">${currency}${total.toFixed(2)}</td>
                      <td class="text-right">${currency}${paid.toFixed(2)}</td>
                      <td class="text-right font-bold" style="color: ${balance > 0 ? '#dc2626' : '#059669'}">${currency}${balance.toFixed(2)}</td>
                    </tr>
                  `;
                }).join('')}
              </tbody>
            </table>

            <div class="summary">
              <div class="summary-row"><span>Total Visits:</span><span>${stats.visitCount}</span></div>
              <div class="summary-row"><span>Gross Billing:</span><span>${currency}${stats.totalSpent.toFixed(2)}</span></div>
              <div class="summary-row"><span>Total Paid:</span><span>${currency}${(stats.totalSpent - stats.outstanding).toFixed(2)}</span></div>
              <div class="summary-row"><span>Outstanding Due:</span><span>${currency}${stats.outstanding.toFixed(2)}</span></div>
            </div>

            <div class="footer">
              <p>Note: This is a computer generated account statement. Please report any discrepancies within 24 hours.</p>
              <div class="sig-box">
                <div class="sig-line">Patient Signature</div>
                <div class="sig-line">Authorized Signatory</div>
              </div>
            </div>
          </div>
          <script>window.print(); setTimeout(() => window.close(), 500);</script>
        </body>
      </html>
    `);
    printWindow.document.close();
  };

  const filteredCustomers = customers.filter(c => 
    c.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
    (c.phone && c.phone.includes(searchQuery))
  );

  const selectedCustomerHistory = useMemo(() => {
    if (!selectedCustomer) return [];
    return bills.filter(b => b.customerId === selectedCustomer.id);
  }, [bills, selectedCustomer]);

  return (
    <div className="flex flex-col min-h-screen bg-background">
      <Sidebar />
      <main className="flex-1 p-4 md:p-8 pb-24 md:pb-8">
        <header className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-8">
          <div>
            <h1 className="text-3xl font-bold tracking-tight">Patient Directory</h1>
            <p className="text-muted-foreground">Manage real-time patient profiles and medication history.</p>
          </div>
          <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
            <DialogTrigger asChild>
              <Button className="gap-2 shadow-lg h-12 px-6 font-bold bg-primary rounded-xl">
                <UserPlus className="h-5 w-5" /> New Patient Profile
              </Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader><DialogTitle>Create Customer Profile</DialogTitle></DialogHeader>
              <div className="grid gap-4 py-4">
                <div className="grid gap-2"><Label>Full Name*</Label><Input value={formData.name} onChange={(e) => setFormData({...formData, name: e.target.value})} /></div>
                <div className="grid gap-2"><Label>Phone</Label><Input value={formData.phone} onChange={(e) => setFormData({...formData, phone: e.target.value})} /></div>
                <div className="grid gap-2"><Label>Address</Label><Input value={formData.address} onChange={(e) => setFormData({...formData, address: e.target.value})} /></div>
              </div>
              <DialogFooter>
                <Button onClick={handleAddCustomer} disabled={isSaving || !formData.name} className="w-full h-12 font-bold">Create Profile</Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>
        </header>

        <div className="bg-card border rounded-2xl overflow-hidden shadow-sm">
          <div className="p-4 border-b bg-muted/20 flex items-center justify-between gap-4">
            <div className="relative flex-1 max-w-sm">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input placeholder="Search patient name or phone..." className="pl-10 h-11 border-primary/20 rounded-xl" value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)} />
            </div>
          </div>
          
          <Table>
            <TableHeader>
              <TableRow className="bg-muted/10">
                <TableHead className="pl-6 font-bold uppercase text-[10px]">Patient Identity</TableHead>
                <TableHead className="font-bold uppercase text-[10px]">Contact</TableHead>
                <TableHead className="text-center font-bold uppercase text-[10px]">Total Visits</TableHead>
                <TableHead className="text-right font-bold uppercase text-[10px]">Outstanding Balance</TableHead>
                <TableHead className="text-right pr-6 font-bold uppercase text-[10px]">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {isLoading ? (
                <TableRow><TableCell colSpan={5} className="h-32 text-center"><Loader2 className="animate-spin mx-auto opacity-20" /></TableCell></TableRow>
              ) : filteredCustomers.length === 0 ? (
                <TableRow><TableCell colSpan={5} className="h-64 text-center text-muted-foreground italic">No patient profiles found.</TableCell></TableRow>
              ) : filteredCustomers.map((customer) => {
                const stats = customerStats[customer.id] || { totalSpent: 0, outstanding: 0, visitCount: 0 };
                const hasDue = stats.outstanding > 0.01;
                return (
                  <TableRow key={customer.id} className="h-16 hover:bg-muted/5 transition-colors">
                    <TableCell className="pl-6">
                      <div className="flex flex-col">
                        <span className="font-black text-lg text-primary/80 uppercase">{customer.name}</span>
                        <span className="text-[10px] text-muted-foreground font-medium uppercase truncate max-w-[200px]">{customer.address}</span>
                      </div>
                    </TableCell>
                    <TableCell className="font-bold">{customer.phone || "N/A"}</TableCell>
                    <TableCell className="text-center"><Badge variant="secondary" className="font-black">{stats.visitCount}</Badge></TableCell>
                    <TableCell className="text-right font-black text-xl text-orange-600">{currency}{stats.outstanding.toFixed(2)}</TableCell>
                    <TableCell className="text-right pr-6">
                      <div className="flex justify-end gap-2">
                        <Button 
                          variant="ghost" 
                          size="sm" 
                          className="h-9 gap-1 text-primary hover:bg-primary/5 font-bold" 
                          onClick={() => { setSelectedCustomer(customer); setIsHistoryOpen(true); }}
                        >
                          <History className="h-4 w-4" /> History
                        </Button>
                        {hasDue && (
                          <Button variant="default" size="sm" className="bg-green-600 hover:bg-green-700 h-9 font-bold px-4" onClick={() => { setSelectedCustomer(customer); setIsPayDialogOpen(true); }}>
                            <Wallet className="h-4 w-4 mr-1" /> Pay
                          </Button>
                        )}
                        <Button variant="outline" size="sm" className="h-9 font-bold border-primary/20" onClick={() => handlePrintStatement(customer)}><Printer className="h-4 w-4" /></Button>
                      </div>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </div>

        {/* Medication History Dialog */}
        <Dialog open={isHistoryOpen} onOpenChange={setIsHistoryOpen}>
          <DialogContent className="max-w-2xl max-h-[80vh] flex flex-col">
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2 text-xl font-black uppercase tracking-tight">
                <FileText className="h-5 w-5 text-primary" /> Medication History: {selectedCustomer?.name}
              </DialogTitle>
            </DialogHeader>
            <ScrollArea className="flex-1 pr-4 mt-4">
              <div className="space-y-6">
                {selectedCustomerHistory.length === 0 ? (
                  <div className="py-20 text-center opacity-30 italic">No purchase history found for this patient.</div>
                ) : selectedCustomerHistory.map((bill) => (
                  <div key={bill.id} className="p-4 border rounded-2xl bg-muted/10 space-y-3">
                    <div className="flex justify-between items-center border-b pb-2">
                      <div className="flex items-center gap-2">
                        <Badge variant="outline" className="font-black text-[10px]">{bill.invoiceId}</Badge>
                        <span className="text-[10px] font-bold text-muted-foreground uppercase">
                          {bill.createdAt instanceof Timestamp ? bill.createdAt.toDate().toLocaleDateString() : new Date(bill.createdAt).toLocaleDateString()}
                        </span>
                      </div>
                      <span className="font-black text-primary">{currency}{Number(bill.total).toFixed(2)}</span>
                    </div>
                    <div className="grid gap-2">
                      {bill.items?.map((item: any, idx: number) => (
                        <div key={idx} className="flex justify-between items-center text-sm">
                          <span className="font-bold uppercase text-xs">{item.name}</span>
                          <span className="text-[10px] font-medium text-muted-foreground">Qty: {item.qty} x {currency}{Number(item.price).toFixed(2)}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </ScrollArea>
            <DialogFooter className="mt-6">
              <Button className="w-full h-12 font-bold uppercase" onClick={() => setIsHistoryOpen(false)}>Close Records</Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        {/* Collect Payment Dialog */}
        <Dialog open={isPayDialogOpen} onOpenChange={setIsPayDialogOpen}>
          <DialogContent>
            <DialogHeader><DialogTitle>Collect Payment</DialogTitle></DialogHeader>
            <div className="grid gap-4 py-4">
              <div className="bg-orange-50 border border-orange-100 p-5 rounded-2xl flex justify-between items-center text-orange-700">
                <span className="text-xs font-bold uppercase tracking-widest">Total Patient Due</span>
                <span className="text-2xl font-black">{currency}{customerStats[selectedCustomer?.id]?.outstanding.toFixed(2)}</span>
              </div>
              <div className="space-y-2">
                <Label className="font-bold">Receive Amount ({currency})</Label>
                <Input type="number" placeholder="Enter amount received..." className="h-14 text-xl font-black" value={paymentAmount} onChange={(e) => setPaymentAmount(e.target.value)} autoFocus />
              </div>
            </div>
            <DialogFooter>
              <Button onClick={handleCollectPayment} disabled={isCollecting || !paymentAmount} className="w-full h-14 font-black uppercase text-lg shadow-xl bg-green-600 hover:bg-green-700">Record Payment</Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </main>
      <BottomNav />
    </div>
  );
}
