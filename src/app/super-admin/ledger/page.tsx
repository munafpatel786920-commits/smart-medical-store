
"use client";

import { useState, useEffect, useMemo } from "react";
import { Sidebar, BottomNav } from "@/components/layout/Navbar";
import { 
  Card, 
  CardContent, 
  CardHeader, 
  CardTitle,
  CardDescription 
} from "@/components/ui/card";
import { 
  Table, 
  TableBody, 
  TableCell, 
  TableHead, 
  TableHeader, 
  TableRow 
} from "@/components/ui/table";
import { 
  BookText, 
  Search, 
  Printer, 
  Loader2, 
  DollarSign, 
  PieChart as PieIcon,
  Globe,
  ArrowUpRight,
  Filter,
  Calendar
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { getFirebase, useSession } from "@/firebase";
import { collection, onSnapshot, query, orderBy } from "firebase/firestore";
import { 
  Select, 
  SelectContent, 
  SelectItem, 
  SelectTrigger, 
  SelectValue 
} from "@/components/ui/select";
import { cn } from "@/lib/utils";

export default function PlatformLedgerPage() {
  const { firestore } = getFirebase();
  const { isSuperAdmin } = useSession();
  
  const [invoices, setInvoices] = useState<any[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");
  const [filterPlan, setFilterPlan] = useState("all");

  useEffect(() => {
    if (!isSuperAdmin) return;

    const unsubInvoices = onSnapshot(
      query(collection(firestore, "subscriptionInvoices"), orderBy("paymentDate", "desc")), 
      (snapshot) => {
        setInvoices(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() })));
        setIsLoading(false);
      }
    );

    return () => unsubInvoices();
  }, [firestore, isSuperAdmin]);

  const stats = useMemo(() => {
    const totalRevenue = invoices.reduce((acc, inv) => acc + (Number(inv.totalAmount) || 0), 0);
    const totalTax = invoices.reduce((acc, inv) => acc + (Number(inv.taxAmount) || 0), 0);
    const baseRevenue = totalRevenue - totalTax;
    
    const planCounts: Record<string, number> = {};
    const countryRevenue: Record<string, number> = {};

    invoices.forEach(inv => {
      const plan = inv.planName || "Unknown";
      planCounts[plan] = (planCounts[plan] || 0) + 1;

      const country = inv.country || "Other";
      countryRevenue[country] = (countryRevenue[country] || 0) + (Number(inv.totalAmount) || 0);
    });

    return { totalRevenue, totalTax, baseRevenue, planCounts, countryRevenue };
  }, [invoices]);

  const filteredInvoices = invoices.filter(inv => {
    const matchesSearch = inv.storeName?.toLowerCase().includes(searchQuery.toLowerCase()) || 
                         inv.invoiceId?.toLowerCase().includes(searchQuery.toLowerCase());
    const matchesPlan = filterPlan === 'all' || inv.planId === filterPlan;
    return matchesSearch && matchesPlan;
  });

  const handlePrintInvoice = (inv: any) => {
    const printWindow = window.open('', '_blank');
    if (!printWindow) return;

    const taxLabel = inv.country === 'India' ? 'GST (18%)' : (inv.country === 'Canada' ? 'HST (13%)' : 'Tax');

    printWindow.document.write(`
      <html>
        <head>
          <title>Software Invoice - ${inv.invoiceId}</title>
          <style>
            body { font-family: sans-serif; padding: 40px; color: #333; line-height: 1.6; }
            .invoice-card { max-width: 800px; margin: auto; border: 1px solid #eee; padding: 30px; border-radius: 8px; box-shadow: 0 0 10px rgba(0,0,0,0.05); }
            .header { display: flex; justify-content: space-between; border-bottom: 2px solid #3b82f6; padding-bottom: 20px; margin-bottom: 30px; }
            .header h1 { color: #3b82f6; margin: 0; font-size: 28px; }
            .info-grid { display: grid; grid-template-cols: 1fr 1fr; gap: 40px; margin-bottom: 40px; }
            .info-box h3 { margin: 0 0 10px 0; font-size: 12px; text-transform: uppercase; color: #666; }
            table { width: 100%; border-collapse: collapse; margin-bottom: 30px; }
            th { text-align: left; background: #f8fafc; padding: 12px; border-bottom: 2px solid #eee; }
            td { padding: 12px; border-bottom: 1px solid #eee; }
            .totals { margin-left: auto; width: 300px; }
            .totals div { display: flex; justify-content: space-between; padding: 8px 0; }
            .grand-total { border-top: 2px solid #333; font-weight: bold; font-size: 18px; margin-top: 10px; padding-top: 10px; }
            .footer { margin-top: 50px; text-align: center; font-size: 12px; color: #999; border-top: 1px dashed #eee; padding-top: 20px; }
          </style>
        </head>
        <body>
          <div class="invoice-card">
            <div class="header">
              <div>
                <h1>SMART MEDICAL SaaS</h1>
                <p>Digital Solutions for Modern Pharmacies</p>
              </div>
              <div style="text-align: right">
                <h2 style="margin: 0">INVOICE</h2>
                <p style="margin: 0">#${inv.invoiceId}</p>
                <p style="margin: 0">${new Date(inv.paymentDate).toLocaleDateString()}</p>
              </div>
            </div>

            <div class="info-grid">
              <div class="info-box">
                <h3>Billed To:</h3>
                <p><strong>${inv.storeName}</strong><br/>Store ID: ${inv.storeId}<br/>Mode: ${inv.paymentMethod.toUpperCase()}</p>
              </div>
              <div class="info-box" style="text-align: right">
                <h3>Issued By:</h3>
                <p>Smart Medical Platform Admin<br/>support@smartmedical.com</p>
              </div>
            </div>

            <table>
              <thead>
                <tr>
                  <th>Description</th>
                  <th style="text-align: right">Amount</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td><strong>Software License: ${inv.planName}</strong><br/><small>Standard Installation & Cloud Database Setup</small></td>
                  <td style="text-align: right">${inv.currency}${Number(inv.amount).toFixed(2)}</td>
                </tr>
              </tbody>
            </table>

            <div class="totals">
              <div><span>Subtotal:</span><span>${inv.currency}${Number(inv.amount).toFixed(2)}</span></div>
              <div><span>${taxLabel}:</span><span>${inv.currency}${Number(inv.taxAmount).toFixed(2)}</span></div>
              <div class="grand-total"><span>Total Paid:</span><span>${inv.currency}${Number(inv.totalAmount).toFixed(2)}</span></div>
            </div>

            <div class="footer">
              <p>This is a computer generated invoice and does not require a physical signature.</p>
              <p>Thank you for choosing Smart Medical SaaS!</p>
            </div>
          </div>
          <script>window.print(); setTimeout(() => window.close(), 500);</script>
        </body>
      </html>
    `);
    printWindow.document.close();
  };

  if (isLoading) return <div className="flex h-screen items-center justify-center bg-background"><Loader2 className="animate-spin text-primary h-10 w-10" /></div>;

  return (
    <div className="flex flex-col min-h-screen bg-background text-foreground">
      <Sidebar />
      <main className="flex-1 p-4 md:p-8 pb-24 md:pb-8">
        <header className="mb-8">
          <div className="flex items-center gap-2 text-primary mb-2">
            <BookText className="h-5 w-5" />
            <span className="font-bold text-sm tracking-widest uppercase">Finance Module</span>
          </div>
          <h1 className="text-3xl font-black tracking-tight uppercase">Platform Ledger</h1>
          <p className="text-muted-foreground font-medium">Consolidated SaaS revenue and subscription accounting.</p>
        </header>

        <div className="grid gap-6 md:grid-cols-4 mb-8">
          <Card className="bg-primary text-white border-none shadow-xl">
            <CardHeader className="pb-2">
              <CardTitle className="text-[10px] uppercase font-black tracking-widest opacity-70">Total Platform Revenue</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-black">₹{stats.totalRevenue.toLocaleString()}</div>
              <p className="text-[10px] mt-1 opacity-60">Gross SaaS Sales</p>
            </CardContent>
          </Card>

          <Card className="border-none shadow-md">
            <CardHeader className="pb-2">
              <CardTitle className="text-[10px] uppercase font-black tracking-widest text-muted-foreground">Base Earnings</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-black text-green-600">₹{stats.baseRevenue.toLocaleString()}</div>
              <p className="text-[10px] mt-1 text-muted-foreground">Excluding Taxes</p>
            </CardContent>
          </Card>

          <Card className="border-none shadow-md">
            <CardHeader className="pb-2">
              <CardTitle className="text-[10px] uppercase font-black tracking-widest text-muted-foreground">Total GST/HST Collected</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-black text-amber-600">₹{stats.totalTax.toLocaleString()}</div>
              <p className="text-[10px] mt-1 text-muted-foreground">Global Tax Liability</p>
            </CardContent>
          </Card>

          <Card className="border-none shadow-md">
            <CardHeader className="pb-2">
              <CardTitle className="text-[10px] uppercase font-black tracking-widest text-muted-foreground">Active Licenses</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-black text-blue-600">{invoices.length}</div>
              <p className="text-[10px] mt-1 text-muted-foreground">Total Transactions</p>
            </CardContent>
          </Card>
        </div>

        <div className="grid gap-6 lg:grid-cols-3 mb-8">
          <Card className="lg:col-span-2 shadow-sm border-none overflow-hidden">
            <div className="p-4 border-b bg-muted/20 flex flex-col md:flex-row gap-4 items-center justify-between">
              <div className="relative flex-1">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                <Input 
                  placeholder="Search store name or invoice..." 
                  className="pl-10 h-11 border-primary/20"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                />
              </div>
              <Select value={filterPlan} onValueChange={setFilterPlan}>
                <SelectTrigger className="w-[180px] h-11">
                  <SelectValue placeholder="All Plans" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Plans</SelectItem>
                  <SelectItem value="monthly">Monthly</SelectItem>
                  <SelectItem value="yearly">Yearly</SelectItem>
                  <SelectItem value="lifetime">Lifetime</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <Table>
              <TableHeader className="bg-muted/10">
                <TableRow>
                  <TableHead className="pl-6 font-black text-[10px] uppercase">Invoice & Date</TableHead>
                  <TableHead className="font-black text-[10px] uppercase">Store Identity</TableHead>
                  <TableHead className="font-black text-[10px] uppercase">Plan</TableHead>
                  <TableHead className="text-right font-black text-[10px] uppercase">Amount</TableHead>
                  <TableHead className="text-right pr-6 font-black text-[10px] uppercase">Action</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredInvoices.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={5} className="h-64 text-center text-muted-foreground italic">No transaction records found.</TableCell>
                  </TableRow>
                ) : filteredInvoices.map((inv) => (
                  <TableRow key={inv.id} className="hover:bg-muted/5 transition-colors h-16">
                    <TableCell className="pl-6">
                      <div className="flex flex-col">
                        <span className="font-bold text-primary">{inv.invoiceId}</span>
                        <span className="text-[10px] text-muted-foreground flex items-center gap-1 font-bold">
                          <Calendar className="h-3 w-3" /> {new Date(inv.paymentDate).toLocaleDateString()}
                        </span>
                      </div>
                    </TableCell>
                    <TableCell>
                      <div className="flex flex-col">
                        <span className="font-black text-sm uppercase leading-tight">{inv.storeName}</span>
                        <span className="text-[9px] text-muted-foreground font-bold flex items-center gap-1">
                          <Globe className="h-2 w-2" /> {inv.country}
                        </span>
                      </div>
                    </TableCell>
                    <TableCell>
                      <Badge variant="outline" className="text-[9px] font-black uppercase bg-primary/5 border-primary/10">
                        {inv.planName}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-right">
                      <div className="flex flex-col">
                        <span className="font-black text-sm">{inv.currency}{Number(inv.totalAmount).toLocaleString()}</span>
                        <span className="text-[9px] text-muted-foreground">Tax: {inv.currency}{Number(inv.taxAmount).toFixed(0)}</span>
                      </div>
                    </TableCell>
                    <TableCell className="text-right pr-6">
                      <Button variant="ghost" size="icon" className="h-9 w-9 text-primary hover:bg-primary/10" onClick={() => handlePrintInvoice(inv)}>
                        <Printer className="h-4 w-4" />
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </Card>

          <div className="space-y-6">
            <Card className="border-none shadow-md overflow-hidden">
              <CardHeader className="bg-muted/30 border-b">
                <CardTitle className="text-sm font-black uppercase flex items-center gap-2">
                  <PieIcon className="h-4 w-4 text-primary" /> Plan Performance
                </CardTitle>
              </CardHeader>
              <CardContent className="pt-6 space-y-4">
                {Object.entries(stats.planCounts).map(([plan, count]) => (
                  <div key={plan} className="flex items-center justify-between p-3 border rounded-xl bg-muted/10">
                    <span className="font-bold text-sm">{plan}</span>
                    <Badge className="font-black">{count} Sales</Badge>
                  </div>
                ))}
                {Object.keys(stats.planCounts).length === 0 && <p className="text-center text-xs text-muted-foreground italic">No plan data available</p>}
              </CardContent>
            </Card>

            <Card className="border-none shadow-md overflow-hidden">
              <CardHeader className="bg-muted/30 border-b">
                <CardTitle className="text-sm font-black uppercase flex items-center gap-2">
                  <Globe className="h-4 w-4 text-blue-500" /> Regional Revenue
                </CardTitle>
              </CardHeader>
              <CardContent className="pt-6 space-y-4">
                {Object.entries(stats.countryRevenue).map(([country, revenue]) => (
                  <div key={country} className="flex items-center justify-between p-3 border rounded-xl">
                    <span className="font-bold text-sm">{country}</span>
                    <span className="font-black text-primary">₹{revenue.toLocaleString()}</span>
                  </div>
                ))}
                {Object.keys(stats.countryRevenue).length === 0 && <p className="text-center text-xs text-muted-foreground italic">No regional data available</p>}
              </CardContent>
            </Card>
          </div>
        </div>
      </main>
      <BottomNav />
    </div>
  );
}
