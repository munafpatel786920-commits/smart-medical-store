
"use client";

import { useState, useEffect, useMemo } from "react";
import { Sidebar, BottomNav } from "@/components/layout/Navbar";
import { DemoLockedCard } from "@/components/DemoRestrictionBanner";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Loader2, TrendingUp, Package, Trophy, DollarSign, WalletMinimal, Calendar, PieChart as PieIcon, Activity, Boxes, AlertTriangle, ArrowDownCircle } from "lucide-react";
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Cell, PieChart, Pie } from "recharts";
import { useFirestore, useSession } from "@/firebase";
import { collection, onSnapshot, query, doc, where, Timestamp } from "firebase/firestore";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Separator } from "@/components/ui/separator";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Progress } from "@/components/ui/progress";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

export default function ReportsPage() {
  const firestore = useFirestore();
  const { storeId, isLoadingSession, isDemo } = useSession();
  
  const [bills, setBills] = useState<any[]>([]);
  const [purchases, setPurchases] = useState<any[]>([]);
  const [expenses, setExpenses] = useState<any[]>([]);
  const [medicines, setMedicines] = useState<any[]>([]);
  const [isLoadingData, setIsLoadingData] = useState(true);
  const [currency, setCurrency] = useState("₹");
  const [period, setPeriod] = useState("all");
  const [storeConfig, setStoreConfig] = useState<any>({
    storeName: "SMART MEDICAL",
    taxRate: 18
  });

  useEffect(() => {
    if (isDemo) {
      setIsLoadingData(false);
      return;
    }
    if (!storeId) {
      if (!isLoadingSession) setIsLoadingData(false);
      return;
    }

    setIsLoadingData(true);

    const unsubSettings = onSnapshot(doc(firestore, "stores", storeId), (snapshot) => {
      if (snapshot.exists()) {
        const data = snapshot.data();
        setStoreConfig((prev: any) => ({ ...prev, ...data }));
        setCurrency(data.currency || "₹");
      }
    });

    const qBills = query(collection(firestore, "bills"), where("storeId", "==", storeId));
    const unsubBills = onSnapshot(qBills, (snapshot) => {
      setBills(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() })));
    });

    const qPurch = query(collection(firestore, "purchases"), where("storeId", "==", storeId));
    const unsubPurch = onSnapshot(qPurch, (snapshot) => {
      setPurchases(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() })));
    });

    const qExp = query(collection(firestore, "expenses"), where("storeId", "==", storeId));
    const unsubExp = onSnapshot(qExp, (snapshot) => {
      setExpenses(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() })));
    });

    const qMeds = query(collection(firestore, "medicines"), where("storeId", "==", storeId));
    const unsubMeds = onSnapshot(qMeds, (snapshot) => {
      setMedicines(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() })));
      setIsLoadingData(false);
    });

    return () => {
      unsubSettings();
      unsubBills();
      unsubPurch();
      unsubExp();
      unsubMeds();
    };
  }, [firestore, storeId, isLoadingSession, isDemo]);

  const filteredBills = useMemo(() => {
    if (period === 'all') return bills;
    const now = new Date();
    return bills.filter(b => {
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
  }, [bills, period]);

  const stats = useMemo(() => {
    const grossSales = filteredBills.reduce((acc, b) => acc + (Number(b.total) || 0), 0);
    const totalExpenses = expenses.reduce((acc, e) => acc + (Number(e.amount) || 0), 0);
    
    const cogs = filteredBills.reduce((acc, bill) => {
      const billCost = bill.items?.reduce((iAcc: number, item: any) => {
        const cost = Number(item.pPrice) || (Number(item.price) * 0.7);
        return iAcc + (cost * Number(item.qty || 1));
      }, 0);
      return acc + (billCost || 0);
    }, 0);

    const netProfit = grossSales - cogs - (period === 'all' ? totalExpenses : 0); // Simplified monthly expense logic
    
    // Detailed Stock Summary
    const totalStockValue = medicines.reduce((acc, med) => acc + (Number(med.pPrice || 0) * Number(med.quantity || 0)), 0);
    const totalMarketValue = medicines.reduce((acc, med) => acc + (Number(med.sPrice || 0) * Number(med.quantity || 0)), 0);
    const potentialProfit = totalMarketValue - totalStockValue;

    const categoryMap: Record<string, { value: number, count: number, name: string }> = {};
    let lowStockCount = 0;
    let outOfStockCount = 0;
    let expiringCount = 0;
    const now = new Date();
    const nextMonth = new Date();
    nextMonth.setMonth(now.getMonth() + 1);

    medicines.forEach(m => {
      const cat = m.category || "General";
      const val = Number(m.quantity || 0) * Number(m.pPrice || 0);
      if (!categoryMap[cat]) categoryMap[cat] = { value: 0, count: 0, name: cat };
      categoryMap[cat].value += val;
      categoryMap[cat].count += Number(m.quantity || 0);
      
      if (Number(m.quantity || 0) <= 0) outOfStockCount++;
      else if (Number(m.quantity || 0) < 20) lowStockCount++;

      if (m.expiry && new Date(m.expiry) <= nextMonth && new Date(m.expiry) >= now) expiringCount++;
    });

    const stockByCategory = Object.values(categoryMap).sort((a, b) => b.value - a.value);

    // Sales Trend
    const dayMap: Record<string, { date: Date, sales: number }> = {};
    filteredBills.forEach(b => {
      if (b.createdAt) {
        let d = b.createdAt?.toDate ? b.createdAt.toDate() : new Date(b.createdAt);
        const dateStr = d.toLocaleDateString('en-US', { month: 'short', day: '2-digit' });
        if (!dayMap[dateStr]) dayMap[dateStr] = { date: d, sales: 0 };
        dayMap[dateStr].sales += (Number(b.total) || 0);
      }
    });

    const trendData = Object.entries(dayMap)
      .map(([name, data]) => ({ name, sales: data.sales, date: data.date }))
      .sort((a, b) => a.date.getTime() - b.date.getTime())
      .slice(-15);

    const itemMap: Record<string, { name: string, qty: number, revenue: number }> = {};
    filteredBills.forEach(bill => {
      bill.items?.forEach((item: any) => {
        const key = item.name;
        if (!itemMap[key]) itemMap[key] = { name: item.name, qty: 0, revenue: 0 };
        itemMap[key].qty += Number(item.qty || 0);
        itemMap[key].revenue += (Number(item.price || 0) * Number(item.qty || 0));
      });
    });

    const topItems = Object.values(itemMap).sort((a, b) => b.qty - a.qty).slice(0, 5);

    return { 
      grossSales, netProfit, trendData, topItems, 
      totalStockValue, totalMarketValue, potentialProfit, 
      stockByCategory, lowStockCount, outOfStockCount, expiringCount 
    };
  }, [filteredBills, expenses, medicines, period]);

  const COLORS = ['#2563eb', '#16a34a', '#dc2626', '#d97706', '#9333ea', '#0891b2', '#be185d'];

  if (isLoadingSession) return <div className="flex h-screen items-center justify-center"><Loader2 className="animate-spin text-primary" /></div>;

  if (isDemo) {
    return (
      <div className="flex flex-col min-h-screen bg-background text-foreground">
        <Sidebar />
        <main className="flex-1 p-4 md:p-8 pb-24 md:pb-8">
          <DemoLockedCard sectionName="Business Intelligence & Reports" />
        </main>
        <BottomNav />
      </div>
    );
  }

  return (
    <div className="flex flex-col min-h-screen bg-background text-foreground">
      <Sidebar />
      <main className="flex-1 p-4 md:p-8 pb-24 md:pb-8">
        <header className="mb-8 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <h1 className="text-3xl font-black tracking-tight uppercase">Business Intelligence</h1>
            <p className="text-muted-foreground font-medium">Detailed Stock Summary & Financial Analytics</p>
          </div>
          <div className="flex items-center gap-2">
            <Calendar className="h-4 w-4 text-primary" />
            <Select value={period} onValueChange={setPeriod}>
              <SelectTrigger className="w-[180px] bg-card font-bold border-primary/20 h-11">
                <SelectValue placeholder="Select Period" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Lifetime Summary</SelectItem>
                <SelectItem value="today">Today Only</SelectItem>
                <SelectItem value="week">Last 7 Days</SelectItem>
                <SelectItem value="month">This Month</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </header>

        <Tabs defaultValue="financials" className="space-y-8">
          <TabsList className="bg-muted/50 p-1 h-12 rounded-xl border w-full justify-start gap-4">
            <TabsTrigger value="financials" className="h-10 px-8 gap-2 font-bold"><TrendingUp className="h-4 w-4" /> Revenue & Profit</TabsTrigger>
            <TabsTrigger value="stock" className="h-10 px-8 gap-2 font-bold"><Boxes className="h-4 w-4" /> Stock Summary</TabsTrigger>
          </TabsList>

          <TabsContent value="financials" className="space-y-8">
            <div className="grid gap-6 md:grid-cols-4">
              <Card className="bg-primary text-primary-foreground border-none shadow-xl">
                <CardHeader className="pb-2"><CardTitle className="text-[10px] uppercase opacity-70 font-black tracking-widest">Gross Sales</CardTitle></CardHeader>
                <CardContent><div className="text-2xl font-black">{currency}{stats.grossSales.toLocaleString()}</div></CardContent>
              </Card>
              <Card className="bg-green-600 text-white border-none shadow-xl">
                <CardHeader className="pb-2 flex flex-row items-center justify-between">
                  <CardTitle className="text-[10px] uppercase opacity-70 font-black tracking-widest">Net Earnings</CardTitle>
                  <Trophy className="h-4 w-4 opacity-40" />
                </CardHeader>
                <CardContent><div className="text-2xl font-black">{currency}{stats.netProfit.toLocaleString()}</div></CardContent>
              </Card>
              <Card className="bg-purple-600 text-white border-none shadow-xl">
                <CardHeader className="pb-2"><CardTitle className="text-[10px] uppercase opacity-70 font-black tracking-widest">Inv. Capital</CardTitle></CardHeader>
                <CardContent><div className="text-2xl font-black">{currency}{stats.totalStockValue.toLocaleString()}</div></CardContent>
              </Card>
              <Card className="bg-orange-600 text-white border-none shadow-xl">
                <CardHeader className="pb-2"><CardTitle className="text-[10px] uppercase opacity-70 font-black tracking-widest">Unrealized Profit</CardTitle></CardHeader>
                <CardContent><div className="text-2xl font-black">{currency}{stats.potentialProfit.toLocaleString()}</div></CardContent>
              </Card>
            </div>

            <div className="grid gap-6 lg:grid-cols-3">
              <Card className="lg:col-span-2 border-none shadow-md">
                <CardHeader className="bg-muted/30 border-b"><CardTitle className="text-lg flex items-center gap-2 font-black uppercase tracking-tight"><TrendingUp className="h-5 w-5 text-primary" /> Sales Trajectory</CardTitle></CardHeader>
                <CardContent className="p-6 h-[350px]">
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={stats.trendData}>
                      <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#eee" />
                      <XAxis dataKey="name" fontSize={10} tickLine={false} axisLine={false} />
                      <YAxis fontSize={10} tickLine={false} axisLine={false} tickFormatter={v => `${currency}${v}`} />
                      <Tooltip />
                      <Line type="monotone" dataKey="sales" stroke="hsl(var(--primary))" strokeWidth={4} dot={{r:4}} />
                    </LineChart>
                  </ResponsiveContainer>
                </CardContent>
              </Card>

              <Card className="border-none shadow-md overflow-hidden">
                <CardHeader className="bg-muted/30 border-b flex flex-row items-center justify-between">
                  <CardTitle className="text-lg flex items-center gap-2 font-black uppercase tracking-tight"><Trophy className="h-5 w-5 text-amber-500" /> Best Sellers</CardTitle>
                </CardHeader>
                <CardContent className="p-0">
                  <Table>
                    <TableHeader><TableRow className="bg-muted/5">
                      <TableHead className="text-[10px] font-black pl-6">Medicine</TableHead>
                      <TableHead className="text-center text-[10px] font-black">Sold</TableHead>
                      <TableHead className="text-right text-[10px] font-black pr-6">Revenue</TableHead>
                    </TableRow></TableHeader>
                    <TableBody>
                      {stats.topItems.map((item, idx) => (
                        <TableRow key={idx} className="h-14">
                          <TableCell className="pl-6 font-bold text-primary uppercase text-xs">{item.name}</TableCell>
                          <TableCell className="text-center"><Badge variant="secondary" className="font-black">{item.qty}</Badge></TableCell>
                          <TableCell className="text-right font-black pr-6 text-sm">{currency}{item.revenue.toFixed(2)}</TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </CardContent>
              </Card>
            </div>
          </TabsContent>

          <TabsContent value="stock" className="space-y-8">
            <div className="grid gap-6 md:grid-cols-4">
              <Card className="shadow-md border-none border-l-4 border-l-primary">
                <CardHeader className="pb-2"><CardTitle className="text-[10px] uppercase text-muted-foreground font-black tracking-widest">Total Inventory SKUs</CardTitle></CardHeader>
                <CardContent><div className="text-3xl font-black">{medicines.length} Items</div></CardContent>
              </Card>
              <Card className="shadow-md border-none border-l-4 border-l-red-600">
                <CardHeader className="pb-2"><CardTitle className="text-[10px] uppercase text-muted-foreground font-black tracking-widest">Zero Stock Items</CardTitle></CardHeader>
                <CardContent><div className="text-3xl font-black text-red-600">{stats.outOfStockCount}</div></CardContent>
              </Card>
              <Card className="shadow-md border-none border-l-4 border-l-orange-500">
                <CardHeader className="pb-2"><CardTitle className="text-[10px] uppercase text-muted-foreground font-black tracking-widest">Low Stock Items</CardTitle></CardHeader>
                <CardContent><div className="text-3xl font-black text-orange-600">{stats.lowStockCount}</div></CardContent>
              </Card>
              <Card className="shadow-md border-none border-l-4 border-l-amber-600">
                <CardHeader className="pb-2"><CardTitle className="text-[10px] uppercase text-muted-foreground font-black tracking-widest">Critical Expiry (30d)</CardTitle></CardHeader>
                <CardContent><div className="text-3xl font-black text-amber-600">{stats.expiringCount}</div></CardContent>
              </Card>
            </div>

            <div className="grid gap-6 lg:grid-cols-2">
              <Card className="border-none shadow-md overflow-hidden">
                <CardHeader className="bg-muted/30 border-b flex flex-row items-center justify-between">
                  <CardTitle className="text-lg flex items-center gap-2 font-black uppercase tracking-tight"><PieIcon className="h-5 w-5 text-blue-500" /> Valuation by Category</CardTitle>
                </CardHeader>
                <CardContent className="p-6 h-[400px] flex flex-col md:flex-row items-center">
                  <div className="w-full md:w-1/2 h-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie
                          data={stats.stockByCategory}
                          cx="50%"
                          cy="50%"
                          innerRadius={60}
                          outerRadius={90}
                          paddingAngle={5}
                          dataKey="value"
                        >
                          {stats.stockByCategory.map((entry, index) => (
                            <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                          ))}
                        </Pie>
                        <Tooltip formatter={(value: any) => `${currency}${value.toLocaleString()}`} />
                      </PieChart>
                    </ResponsiveContainer>
                  </div>
                  <div className="w-full md:w-1/2 space-y-4">
                    {stats.stockByCategory.slice(0, 6).map((cat, idx) => (
                      <div key={idx} className="space-y-1">
                        <div className="flex justify-between text-[10px] font-black uppercase">
                          <span className="flex items-center gap-2"><div className="h-2 w-2 rounded-full" style={{backgroundColor: COLORS[idx % COLORS.length]}} /> {cat.name}</span>
                          <span>{currency}{cat.value.toLocaleString()}</span>
                        </div>
                        <Progress value={(cat.value / stats.totalStockValue) * 100} className="h-1.5" />
                      </div>
                    ))}
                  </div>
                </CardContent>
              </Card>

              <Card className="border-none shadow-md overflow-hidden">
                <CardHeader className="bg-muted/30 border-b"><CardTitle className="text-lg flex items-center gap-2 font-black uppercase tracking-tight"><Boxes className="h-5 w-5 text-primary" /> Inventory Ledger Summary</CardTitle></CardHeader>
                <CardContent className="p-0">
                  <Table>
                    <TableHeader className="bg-muted/5"><TableRow>
                      <TableHead className="text-[10px] font-black pl-6">Category</TableHead>
                      <TableHead className="text-center text-[10px] font-black">Qty Sum</TableHead>
                      <TableHead className="text-right text-[10px] font-black pr-6">Cost Valuation</TableHead>
                    </TableRow></TableHeader>
                    <TableBody>
                      {stats.stockByCategory.map((cat, idx) => (
                        <TableRow key={idx} className="h-14">
                          <TableCell className="pl-6 font-bold uppercase text-xs">{cat.name}</TableCell>
                          <TableCell className="text-center"><Badge variant="outline" className="font-black">{cat.count} Units</Badge></TableCell>
                          <TableCell className="text-right font-black pr-6 text-sm">{currency}{cat.value.toLocaleString()}</TableCell>
                        </TableRow>
                      ))}
                      <TableRow className="bg-primary/5 h-16">
                        <TableCell className="pl-6 font-black uppercase">Grand Totals</TableCell>
                        <TableCell className="text-center font-black">{medicines.reduce((a, b) => a + Number(b.quantity || 0), 0)} Units</TableCell>
                        <TableCell className="text-right pr-6 font-black text-lg text-primary">{currency}{stats.totalStockValue.toLocaleString()}</TableCell>
                      </TableRow>
                    </TableBody>
                  </Table>
                </CardContent>
              </Card>
            </div>
          </TabsContent>
        </Tabs>
      </main>
      <BottomNav />
    </div>
  );
}
