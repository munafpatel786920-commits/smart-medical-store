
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
import { 
  Search, 
  FileText, 
  Loader2, 
  Calendar,
  Eye,
  Truck,
  ArrowDownCircle,
  History,
  Filter,
  Printer
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { useFirestore, useSession, errorEmitter, FirestorePermissionError } from "@/firebase";
import { DEMO_PURCHASES, notifyDemoRestricted } from "@/lib/demo-data";
import { collection, onSnapshot, query, limit, Timestamp, doc, where } from "firebase/firestore";
import { 
  Dialog, 
  DialogContent, 
  DialogHeader, 
  DialogTitle,
  DialogFooter
} from "@/components/ui/dialog";
import { Separator } from "@/components/ui/separator";
import { cn } from "@/lib/utils";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

export default function PurchaseHistoryPage() {
  const firestore = useFirestore();
  const { storeId, storeData, isLoadingSession, isDemo } = useSession();
  
  const [purchases, setPurchases] = useState<any[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");
  const [period, setPeriod] = useState("all");
  const [selectedPurchase, setSelectedPurchase] = useState<any>(null);
  const [isDetailsOpen, setIsDetailsOpen] = useState(false);
  
  const currency = storeData?.currency || "₹";

  useEffect(() => {
    if (isDemo) {
      const data = [...DEMO_PURCHASES].sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
      setPurchases(data);
      setIsLoading(false);
      return;
    }
    if (!storeId) {
      if (!isLoadingSession) setIsLoading(false);
      return;
    }

    setIsLoading(true);

    const q = query(
      collection(firestore, "purchases"), 
      where("storeId", "==", storeId),
      limit(500)
    );

    const unsubscribe = onSnapshot(q, (snapshot) => {
      const data = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
      data.sort((a: any, b: any) => {
        const dateA = a.createdAt instanceof Timestamp ? a.createdAt.toMillis() : new Date(a.createdAt).getTime();
        const dateB = b.createdAt instanceof Timestamp ? b.createdAt.toMillis() : new Date(b.createdAt).getTime();
        return dateB - dateA;
      });
      setPurchases(data);
      setIsLoading(false);
    }, (err) => {
      setIsLoading(false);
      errorEmitter.emit('permission-error', new FirestorePermissionError({
        path: 'purchases',
        operation: 'list'
      }));
    });

    return () => unsubscribe();
  }, [firestore, storeId, isLoadingSession, isDemo]);

  const filteredPurchases = useMemo(() => {
    let result = purchases;
    const q = searchQuery.toLowerCase().trim();
    const now = new Date();

    // Period Filter
    if (period !== 'all') {
      result = result.filter(p => {
        const date = p.createdAt instanceof Timestamp ? p.createdAt.toDate() : new Date(p.createdAt);
        if (period === 'today') return date.toLocaleDateString() === now.toLocaleDateString();
        if (period === 'week') {
          const weekAgo = new Date();
          weekAgo.setDate(now.getDate() - 7);
          return date >= weekAgo;
        }
        if (period === 'month') return date.getMonth() === now.getMonth() && date.getFullYear() === now.getFullYear();
        return true;
      });
    }

    // Search Filter
    if (q) {
      result = result.filter(p => 
        p.medicineName?.toLowerCase().includes(q) || 
        p.supplierName?.toLowerCase().includes(q)
      );
    }

    return result;
  }, [purchases, searchQuery, period]);

  const handlePrint = (p: any) => {
    if (isDemo) {
      notifyDemoRestricted("Printing purchase vouchers");
      return;
    }
    const printWindow = window.open('', '_blank');
    if (!printWindow) return;

    const date = p.createdAt instanceof Timestamp ? p.createdAt.toDate().toLocaleDateString() : new Date(p.createdAt).toLocaleDateString();
    const taxLabel = storeData?.address?.toLowerCase().includes('india') ? 'GSTIN' : 'Tax ID';
    const taxValue = storeData?.taxNumber || 'Pending';

    printWindow.document.write(`
      <html>
        <head>
          <title>Purchase Voucher - ${p.id.slice(-6).toUpperCase()}</title>
          <style>
            @page { size: A5 portrait; margin: 10mm; }
            body { font-family: 'Courier New', Courier, monospace; font-size: 12px; color: #000; margin: 0; padding: 0; line-height: 1.4; }
            .invoice-box { width: 100%; border: 1px solid #000; padding: 10px; box-sizing: border-box; }
            .header { display: flex; align-items: flex-start; gap: 15px; border-bottom: 1px double #000; padding-bottom: 10px; margin-bottom: 10px; }
            .header img { height: 50px; width: 50px; object-fit: contain; }
            .header-text { flex: 1; text-align: left; }
            .header-text h1 { margin: 0; font-size: 18px; text-transform: uppercase; font-weight: bold; }
            .header-text p { margin: 2px 0; font-size: 10px; }
            .bill-title { text-align: center; font-weight: bold; text-decoration: underline; margin-bottom: 10px; font-size: 14px; text-transform: uppercase; }
            .meta-info { display: flex; justify-content: space-between; border-bottom: 1px dashed #000; padding-bottom: 5px; margin-bottom: 10px; }
            .meta-info div { width: 48%; }
            table { width: 100%; border-collapse: collapse; margin-bottom: 15px; }
            th { text-align: left; border-bottom: 1px solid #000; border-top: 1px solid #000; padding: 5px 2px; font-size: 10px; text-transform: uppercase; }
            td { padding: 6px 2px; vertical-align: top; font-size: 11px; }
            .text-right { text-align: right; }
            .text-center { text-align: center; }
            .totals-section { width: 100%; border-top: 1px solid #000; padding-top: 5px; }
            .totals-row { display: flex; justify-content: flex-end; gap: 20px; padding: 2px 0; }
            .totals-row span:first-child { width: 100px; text-align: right; font-weight: bold; }
            .totals-row span:last-child { width: 80px; text-align: right; }
            .grand-total { font-weight: bold; font-size: 14px; border-top: 1px double #000; margin-top: 5px; padding-top: 5px; }
            .footer { margin-top: 20px; font-size: 9px; border-top: 1px dashed #000; padding-top: 5px; }
            .signature-box { display: flex; justify-content: space-between; margin-top: 30px; }
            .signature-box div { text-align: center; width: 45%; border-top: 1px solid #000; padding-top: 5px; font-weight: bold; }
          </style>
        </head>
        <body>
          <div class="invoice-box">
            <div class="header">
              ${storeData?.logoUrl ? `<img src="${storeData.logoUrl}" />` : ''}
              <div class="header-text">
                <h1>${storeData?.name || 'SMART MEDICAL'}</h1>
                <p>${storeData?.address || ''}</p>
                <p>PH: ${storeData?.phone || ''} | ${taxLabel}: ${taxValue}</p>
              </div>
            </div>
            
            <div class="bill-title">PURCHASE INWARD VOUCHER</div>

            <div class="meta-info">
              <div>
                <p>SUPPLIER: <b>${p.supplierName}</b></p>
                <p>PAYMENT: ${p.status?.toUpperCase() || 'PAID'}</p>
              </div>
              <div class="text-right">
                <p>REF NO: <b>${p.id.slice(-8).toUpperCase()}</b></p>
                <p>DATE: ${date}</p>
              </div>
            </div>

            <table>
              <thead>
                <tr>
                  <th style="width: 50%">ITEM DESCRIPTION</th>
                  <th class="text-center">QTY</th>
                  <th class="text-right">RATE</th>
                  <th class="text-right">TAX</th>
                  <th class="text-right">AMOUNT</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td><b>${p.medicineName}</b></td>
                  <td class="text-center">${p.quantity}</td>
                  <td class="text-right">${Number(p.unitPrice).toFixed(2)}</td>
                  <td class="text-right">${Number(p.taxAmount).toFixed(2)}</td>
                  <td class="text-right"><b>${Number(p.totalAmount).toFixed(2)}</b></td>
                </tr>
              </tbody>
            </table>

            <div class="totals-section">
              <div class="totals-row">
                <span>SUBTOTAL:</span>
                <span>${currency}${Number(p.subtotal || (p.unitPrice * p.quantity)).toFixed(2)}</span>
              </div>
              <div class="totals-row">
                <span>GST (${p.taxRate}%):</span>
                <span>${currency}${Number(p.taxAmount).toFixed(2)}</span>
              </div>
              <div class="totals-row grand-total">
                <span>NET PAYABLE:</span>
                <span>${currency}${Number(p.totalAmount).toFixed(2)}</span>
              </div>
            </div>

            <div class="footer">
              <p><b>Declaration:</b> This is an official record of stock inward. All items verified for quality and quantity.</p>
              <div class="signature-box">
                <div>Receiver's Signature</div>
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

  return (
    <div className="flex flex-col min-h-screen bg-background text-foreground">
      <Sidebar />
      <main className="flex-1 p-4 md:p-8 pb-24 md:pb-8">
        <header className="mb-8 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 text-primary mb-1">
              <History className="h-4 w-4" />
              <span className="text-[10px] font-black uppercase tracking-widest">Inward records</span>
            </div>
            <h1 className="text-3xl font-black tracking-tight uppercase">Purchase Ledger</h1>
            <p className="text-muted-foreground font-medium">Tracking {filteredPurchases.length} Restocks.</p>
          </div>
          <div className="flex flex-col md:flex-row gap-2">
            <div className="relative w-full md:w-64">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input 
                placeholder="Search Item/Supplier..." 
                className="pl-10 h-11 border-primary/20"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
              />
            </div>
            <div className="flex items-center gap-2 bg-card border rounded-lg px-3">
              <Filter className="h-4 w-4 text-primary" />
              <Select value={period} onValueChange={setPeriod}>
                <SelectTrigger className="w-[140px] border-none shadow-none h-10 font-bold">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Records</SelectItem>
                  <SelectItem value="today">Today</SelectItem>
                  <SelectItem value="week">This Week</SelectItem>
                  <SelectItem value="month">This Month</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
        </header>

        <div className="bg-card border rounded-2xl overflow-hidden shadow-sm">
          <Table>
            <TableHeader className="bg-muted/30">
              <TableRow>
                <TableHead className="pl-6 font-bold text-[10px] uppercase">Date & Supplier</TableHead>
                <TableHead className="font-bold text-[10px] uppercase">Medicine Item</TableHead>
                <TableHead className="text-center font-bold text-[10px] uppercase">Qty</TableHead>
                <TableHead className="text-right font-bold text-[10px] uppercase">Total Cost</TableHead>
                <TableHead className="text-center font-bold text-[10px] uppercase">Status</TableHead>
                <TableHead className="text-right pr-6 font-bold text-[10px] uppercase">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {isLoading ? (
                <TableRow><TableCell colSpan={6} className="h-64 text-center"><Loader2 className="animate-spin h-8 w-8 mx-auto opacity-20" /></TableCell></TableRow>
              ) : filteredPurchases.length === 0 ? (
                <TableRow><TableCell colSpan={6} className="h-64 text-center text-muted-foreground italic">No purchase records found for this period.</TableCell></TableRow>
              ) : filteredPurchases.map((p) => {
                const date = p.createdAt instanceof Timestamp ? p.createdAt.toDate() : new Date(p.createdAt);
                const isPaid = p.status === 'paid';
                return (
                  <TableRow key={p.id} className="hover:bg-muted/5 transition-colors h-16">
                    <TableCell className="pl-6">
                      <div className="flex flex-col">
                        <span className="font-bold text-primary flex items-center gap-1">
                           <Truck className="h-3 w-3" /> {p.supplierName}
                        </span>
                        <span className="text-[10px] text-muted-foreground flex items-center gap-1 font-bold mt-0.5">
                          <Calendar className="h-2.5 w-2.5" /> {date.toLocaleDateString()}
                        </span>
                      </div>
                    </TableCell>
                    <TableCell className="font-bold text-sm">{p.medicineName}</TableCell>
                    <TableCell className="text-center">
                      <Badge variant="outline" className="font-black bg-muted/50 text-[10px]">{p.quantity} UNITS</Badge>
                    </TableCell>
                    <TableCell className="text-right font-black text-lg">
                      {currency}{Number(p.totalAmount).toFixed(2)}
                    </TableCell>
                    <TableCell className="text-center">
                      <Badge variant={isPaid ? "secondary" : "destructive"} className={cn(
                        "text-[9px] font-black uppercase tracking-widest px-2 h-5",
                        isPaid ? "bg-green-100 text-green-700" : "bg-red-100 text-red-700"
                      )}>
                        {isPaid ? "PAID" : "PENDING"}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-right pr-6">
                      <div className="flex justify-end gap-2">
                        <Button variant="ghost" size="icon" className="h-9 w-9 text-primary hover:bg-primary/10" onClick={() => { setSelectedPurchase(p); setIsDetailsOpen(true); }}>
                          <Eye className="h-4 w-4" />
                        </Button>
                        <Button variant="ghost" size="icon" className="h-9 w-9 text-primary hover:bg-primary/10" onClick={() => handlePrint(p)}>
                          <Printer className="h-4 w-4" />
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </div>

        <Dialog open={isDetailsOpen} onOpenChange={setIsDetailsOpen}>
          <DialogContent className="sm:max-w-[450px] rounded-2xl border-none shadow-2xl">
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2 text-xl font-black uppercase tracking-tight">
                <FileText className="h-5 w-5 text-primary" /> Purchase Summary
              </DialogTitle>
            </DialogHeader>
            <div className="space-y-6 py-4">
              <div className="flex justify-between items-start bg-muted/20 p-4 rounded-xl">
                <div>
                  <p className="text-[10px] font-black uppercase tracking-widest text-muted-foreground">Supplier</p>
                  <p className="font-black text-primary uppercase">{selectedPurchase?.supplierName}</p>
                </div>
                <div className="text-right">
                  <p className="text-[10px] font-black uppercase tracking-widest text-muted-foreground">Status</p>
                  <Badge variant={selectedPurchase?.status === 'paid' ? 'secondary' : 'destructive'} className="uppercase text-[10px] font-black">
                    {selectedPurchase?.status}
                  </Badge>
                </div>
              </div>

              <div className="space-y-3 px-1">
                <div className="flex justify-between text-sm">
                  <span className="text-muted-foreground font-medium italic">Item Name:</span>
                  <span className="font-black uppercase">{selectedPurchase?.medicineName}</span>
                </div>
                <div className="flex justify-between text-sm">
                  <span className="text-muted-foreground font-medium italic">Unit Price:</span>
                  <span className="font-bold">{currency}{Number(selectedPurchase?.unitPrice).toFixed(2)}</span>
                </div>
                <div className="flex justify-between text-sm">
                  <span className="text-muted-foreground font-medium italic">Quantity:</span>
                  <span className="font-bold">{selectedPurchase?.quantity} Units</span>
                </div>
                {selectedPurchase?.taxAmount > 0 && (
                  <>
                    <div className="flex justify-between text-sm">
                      <span className="text-muted-foreground font-medium italic">Subtotal:</span>
                      <span className="font-bold">{currency}{Number(selectedPurchase?.subtotal || (selectedPurchase?.unitPrice * selectedPurchase?.quantity)).toFixed(2)}</span>
                    </div>
                    <div className="flex justify-between text-sm">
                      <span className="text-muted-foreground font-medium italic">Tax (${selectedPurchase?.taxRate}%):</span>
                      <span className="font-bold">{currency}{Number(selectedPurchase?.taxAmount).toFixed(2)}</span>
                    </div>
                  </>
                )}
              </div>

              <Separator className="bg-primary/10" />

              <div className="bg-primary text-primary-foreground p-5 rounded-xl shadow-lg relative overflow-hidden">
                <div className="absolute top-0 right-0 p-4 opacity-10"><ArrowDownCircle className="h-16 w-16" /></div>
                <div className="flex justify-between items-center relative z-10">
                  <span className="text-xs font-black uppercase tracking-widest opacity-80">Net Payable (Incl. Tax)</span>
                  <span className="text-3xl font-black">{currency}{Number(selectedPurchase?.totalAmount).toFixed(2)}</span>
                </div>
              </div>

              {selectedPurchase?.status !== 'paid' && (
                <div className="flex justify-between text-xs p-3 bg-red-50 border border-red-100 rounded-lg text-red-600 font-bold">
                  <span>Balance Due:</span>
                  <span>{currency}{(Number(selectedPurchase?.totalAmount) - Number(selectedPurchase?.paidAmount || 0)).toFixed(2)}</span>
                </div>
              )}
            </div>
            <DialogFooter className="grid grid-cols-2 gap-4">
              <Button variant="outline" className="w-full h-12 font-black uppercase tracking-widest rounded-xl" onClick={() => handlePrint(selectedPurchase)}>
                <Printer className="h-4 w-4 mr-2" /> Print
              </Button>
              <Button className="w-full h-12 font-black uppercase tracking-widest rounded-xl shadow-xl" onClick={() => setIsDetailsOpen(false)}>
                Close
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </main>
      <BottomNav />
    </div>
  );
}
