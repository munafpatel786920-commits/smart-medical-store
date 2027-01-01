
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
  Printer, 
  MessageSquare, 
  FileText, 
  Loader2, 
  Calendar,
  Eye,
  Stethoscope,
  Filter
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { useFirestore, useSession, errorEmitter, FirestorePermissionError } from "@/firebase";
import { DEMO_BILLS, notifyDemoRestricted } from "@/lib/demo-data";
import { collection, onSnapshot, query, limit, Timestamp, doc, where } from "firebase/firestore";
import { 
  Dialog, 
  DialogContent, 
  DialogHeader, 
  DialogTitle,
  DialogFooter
} from "@/components/ui/dialog";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Separator } from "@/components/ui/separator";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

export default function SalesHistoryPage() {
  const firestore = useFirestore();
  const { storeId, storeData, isLoadingSession, isDemo } = useSession();
  
  const [bills, setBills] = useState<any[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");
  const [period, setPeriod] = useState("all");
  const [selectedBill, setSelectedBill] = useState<any>(null);
  const [isDetailsOpen, setIsDetailsOpen] = useState(false);
  
  const currency = storeData?.currency || "₹";

  useEffect(() => {
    if (isDemo) {
      const data = [...DEMO_BILLS].sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
      setBills(data);
      setIsLoading(false);
      return;
    }
    if (!storeId) {
      if (!isLoadingSession) setIsLoading(false);
      return;
    }

    setIsLoading(true);

    const q = query(
      collection(firestore, "bills"), 
      where("storeId", "==", storeId),
      limit(1000)
    );

    const unsubscribe = onSnapshot(q, (snapshot) => {
      const data = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
      data.sort((a: any, b: any) => {
        const dateA = a.createdAt instanceof Timestamp ? a.createdAt.toMillis() : new Date(a.createdAt).getTime();
        const dateB = b.createdAt instanceof Timestamp ? b.createdAt.toMillis() : new Date(b.createdAt).getTime();
        return dateB - dateA;
      });
      setBills(data);
      setIsLoading(false);
    }, (err) => {
      setIsLoading(false);
      errorEmitter.emit('permission-error', new FirestorePermissionError({
        path: 'bills',
        operation: 'list'
      }));
    });

    return () => unsubscribe();
  }, [firestore, storeId, isLoadingSession, isDemo]);

  const filteredBills = useMemo(() => {
    let result = bills;
    const q = searchQuery.toLowerCase().trim();
    const now = new Date();

    // Period Filter
    if (period !== 'all') {
      result = result.filter(b => {
        const date = b.createdAt instanceof Timestamp ? b.createdAt.toDate() : new Date(b.createdAt);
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
      result = result.filter(b => 
        b.invoiceId?.toLowerCase().includes(q) || 
        b.customerName?.toLowerCase().includes(q) ||
        b.doctorName?.toLowerCase().includes(q)
      );
    }

    return result;
  }, [bills, searchQuery, period]);

  const handlePrint = (bill: any) => {
    if (isDemo) {
      notifyDemoRestricted("Printing invoices");
      return;
    }
    const printWindow = window.open('', '_blank');
    if (!printWindow) return;

    const taxLabel = storeData?.taxNumber ? (storeData?.address.toLowerCase().includes('india') ? 'GSTIN' : 'Tax ID') : 'Tax ID';
    const taxValue = storeData?.taxNumber || 'Pending';

    // Generate UPI QR Code URL if UPI ID exists
    let qrHtml = '';
    if (storeData?.upiId) {
      const upiUrl = `upi://pay?pa=${storeData.upiId}&pn=${encodeURIComponent(storeData.name || 'Smart Pharma')}&am=${Number(bill.total).toFixed(2)}&cu=INR`;
      const qrCodeUrl = `https://api.qrserver.com/v1/create-qr-code/?size=120x120&data=${encodeURIComponent(upiUrl)}`;
      qrHtml = `
        <div class="qr-container">
          <p>SCAN TO PAY</p>
          <img src="${qrCodeUrl}" />
          <p class="upi-id">${storeData.upiId}</p>
        </div>
      `;
    }

    const htmlContent = `
      <html>
        <head>
          <title>Invoice - ${bill.invoiceId}</title>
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
              ${storeData?.logoUrl ? `<img src="${storeData.logoUrl}" />` : ''}
              <div class="header-text">
                <h1>${storeData?.name || 'SMART MEDICAL'}</h1>
                <p>${storeData?.address || ''}</p>
                <p>PH: ${storeData?.phone || ''} | ${taxLabel}: ${taxValue}</p>
              </div>
            </div>
            
            <div class="bill-title">RETAIL INVOICE / CASH MEMO</div>

            <div class="meta-info">
              <div>
                <p>PATIENT: <b>${bill.customerName}</b></p>
                <p>DOCTOR: <b>${bill.doctorName || 'N/A'}</b></p>
                <p>MODE: ${bill.paymentMethod?.toUpperCase() || 'CASH'}</p>
              </div>
              <div class="text-right">
                <p>BILL NO: <b>${bill.invoiceId}</b></p>
                <p>DATE: ${bill.createdAt instanceof Timestamp ? bill.createdAt.toDate().toLocaleDateString() : new Date(bill.createdAt).toLocaleDateString()}</p>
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
                ${bill.items.map((i: any) => `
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
                  <span>${currency}${Number(bill.subtotal || 0).toFixed(2)}</span>
                </div>
                <div class="totals-row">
                  <span>TAX (${storeData?.taxRate || 18}%):</span>
                  <span>${currency}${Number(bill.tax || 0).toFixed(2)}</span>
                </div>
                <div class="totals-row grand-total">
                  <span>NET PAYABLE:</span>
                  <span>${currency}${Number(bill.total).toFixed(2)}</span>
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
          <script>window.onload = function() { window.print(); setTimeout(() => window.close(), 500); }</script>
        </body>
      </html>
    `;
    printWindow.document.write(htmlContent);
    printWindow.document.close();
  };

  const handleWhatsApp = (bill: any) => {
    const message = encodeURIComponent(
      `नमस्ते ${bill.customerName},\n\n` +
      `${storeData?.name || 'Smart Medical'} की ओर से आपका बिल प्राप्त करें।\n\n` +
      `Invoice #: *${bill.invoiceId}*\n` +
      `कुल राशि: *${currency}${bill.total.toFixed(2)}*\n\n` +
      `धन्यवाद! आपका दिन मंगलमय हो।`
    );
    window.open(`https://wa.me/?text=${message}`, '_blank');
  };

  if (isLoadingSession) return <div className="flex h-screen items-center justify-center"><Loader2 className="animate-spin text-primary" /></div>;

  return (
    <div className="flex flex-col min-h-screen bg-background">
      <Sidebar />
      <main className="flex-1 p-4 md:p-8 pb-24 md:pb-8">
        <header className="mb-8 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <h1 className="text-3xl font-bold tracking-tight uppercase">Sales Ledger</h1>
            <p className="text-muted-foreground font-medium">Tracking {filteredBills.length} Transactions.</p>
          </div>
          <div className="flex flex-col md:flex-row gap-2">
            <div className="relative w-full md:w-64">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input 
                placeholder="Search Invoice/Name..." 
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

        <div className="bg-card border rounded-xl overflow-hidden shadow-sm">
          <Table>
            <TableHeader className="bg-muted/30">
              <TableRow>
                <TableHead className="pl-6 font-bold uppercase text-[10px]">Invoice & Date</TableHead>
                <TableHead className="font-bold uppercase text-[10px]">Patient & Doctor</TableHead>
                <TableHead className="font-bold uppercase text-[10px]">Items</TableHead>
                <TableHead className="text-right font-bold uppercase text-[10px]">Total Amount</TableHead>
                <TableHead className="text-right pr-6 font-bold uppercase text-[10px]">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {isLoading ? (
                <TableRow><TableCell colSpan={5} className="h-64 text-center"><Loader2 className="animate-spin h-8 w-8 mx-auto opacity-20" /></TableCell></TableRow>
              ) : filteredBills.length === 0 ? (
                <TableRow><TableCell colSpan={5} className="h-64 text-center text-muted-foreground italic">No sales records found for this period.</TableCell></TableRow>
              ) : filteredBills.map((bill) => {
                const date = bill.createdAt instanceof Timestamp ? bill.createdAt.toDate() : new Date(bill.createdAt);
                return (
                  <TableRow key={bill.id} className="hover:bg-muted/5 h-16">
                    <TableCell className="pl-6">
                      <div className="flex flex-col">
                        <span className="font-bold text-primary">{bill.invoiceId}</span>
                        <span className="text-[10px] text-muted-foreground flex items-center gap-1 font-bold">
                          <Calendar className="h-3 w-3" /> {date.toLocaleDateString()}
                        </span>
                      </div>
                    </TableCell>
                    <TableCell>
                      <div className="flex flex-col">
                        <span className="font-bold">{bill.customerName}</span>
                        <span className="text-[9px] text-muted-foreground flex items-center gap-1 font-black uppercase">
                          <Stethoscope className="h-2 w-2" /> {bill.doctorName || 'General'}
                        </span>
                      </div>
                    </TableCell>
                    <TableCell>
                      <Badge variant="secondary" className="font-black text-[9px]">
                        {bill.items?.length || 0} ITEMS
                      </Badge>
                    </TableCell>
                    <TableCell className="text-right font-black text-lg">
                      {currency}{Number(bill.total).toFixed(2)}
                    </TableCell>
                    <TableCell className="text-right pr-6">
                      <div className="flex justify-end gap-2">
                        <Button variant="ghost" size="icon" className="h-9 w-9" onClick={() => { setSelectedBill(bill); setIsDetailsOpen(true); }}>
                          <Eye className="h-4 w-4" />
                        </Button>
                        <Button variant="ghost" size="icon" className="h-9 w-9 text-green-600 hover:bg-green-50" onClick={() => handleWhatsApp(bill)}>
                          <MessageSquare className="h-4 w-4" />
                        </Button>
                        <Button variant="ghost" size="icon" className="h-9 w-9 text-primary hover:bg-primary/10" onClick={() => handlePrint(bill)}>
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
          <DialogContent className="sm:max-w-[500px]">
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2">
                <FileText className="h-5 w-5 text-primary" /> Bill Details: {selectedBill?.invoiceId}
              </DialogTitle>
            </DialogHeader>
            <div className="space-y-4 py-4">
              <div className="flex justify-between items-start border-b pb-4">
                <div>
                  <p className="text-xs font-bold uppercase tracking-widest text-muted-foreground">Patient</p>
                  <p className="font-bold text-lg">{selectedBill?.customerName}</p>
                  <p className="text-[10px] font-black uppercase flex items-center gap-1 text-primary">
                    <Stethoscope className="h-3 w-3" /> Dr. {selectedBill?.doctorName}
                  </p>
                </div>
                <div className="text-right">
                  <p className="text-xs font-bold uppercase tracking-widest text-muted-foreground">Mode</p>
                  <Badge className="uppercase font-bold">{selectedBill?.paymentMethod}</Badge>
                </div>
              </div>
              <ScrollArea className="h-48 pr-4">
                <div className="space-y-3">
                  {selectedBill?.items?.map((item: any, idx: number) => (
                    <div key={idx} className="flex justify-between text-sm">
                      <div className="flex flex-col">
                        <span className="font-medium">{item.name}</span>
                        <span className="text-[10px] text-muted-foreground uppercase">Batch: ${item.batch || 'N/A'} | Exp: ${item.expiry || '--'}</span>
                        <span className="text-xs text-muted-foreground">Qty: {item.qty} x {currency}{Number(item.price).toFixed(2)}</span>
                      </div>
                      <span className="font-bold">{currency}{(Number(item.price) * Number(item.qty)).toFixed(2)}</span>
                    </div>
                  ))}
                </div>
              </ScrollArea>
              <Separator />
              <div className="space-y-2">
                <div className="flex justify-between text-sm">
                  <span>Subtotal</span>
                  <span>{currency}{Number(selectedBill?.subtotal || 0).toFixed(2)}</span>
                </div>
                <div className="flex justify-between text-sm">
                  <span>Tax ({storeData?.taxRate || 18}%)</span>
                  <span>{currency}{Number(selectedBill?.tax || 0).toFixed(2)}</span>
                </div>
                <div className="flex justify-between text-xl font-black text-primary pt-2 border-t">
                  <span>Grand Total</span>
                  <span>{currency}{Number(selectedBill?.total || 0).toFixed(2)}</span>
                </div>
              </div>
            </div>
            <DialogFooter className="grid grid-cols-2 gap-4">
              <Button variant="outline" className="w-full h-11 font-bold" onClick={() => handleWhatsApp(selectedBill)}>
                <MessageSquare className="h-4 w-4 mr-2" /> Share
              </Button>
              <Button className="w-full h-11 font-bold" onClick={() => handlePrint(selectedBill)}>
                <Printer className="h-4 w-4 mr-2" /> Print
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </main>
      <BottomNav />
    </div>
  );
}
