
"use client";

import { useState, useEffect, useMemo } from "react";
import { useRouter } from "next/navigation";
import { Sidebar, BottomNav } from "@/components/layout/Navbar";
import { 
  Card, 
  CardContent, 
  CardHeader, 
  CardTitle 
} from "@/components/ui/card";
import { 
  TrendingUp, 
  Package, 
  CalendarClock,
  PlusCircle,
  Loader2,
  ShieldCheck,
  DollarSign,
  Boxes,
  Activity,
  ShoppingCart
} from "lucide-react";
import { 
  Bar, 
  BarChart, 
  ResponsiveContainer, 
  XAxis, 
  YAxis, 
  Tooltip as ChartTooltip
} from "recharts";
import { Button } from "@/components/ui/button";
import Link from "next/link";
import { cn } from "@/lib/utils";
import { useFirestore, useSession } from "@/firebase";
import { DEMO_MEDICINES, DEMO_BILLS } from "@/lib/demo-data";
import { collection, onSnapshot, query, Timestamp, where } from "firebase/firestore";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Progress } from "@/components/ui/progress";
import { Separator } from "@/components/ui/separator";

/**
 * Smart Dashboard Page
 * FIXED: Properly imported Separator and added fallback for store name.
 */
export default function DashboardPage() {
  const router = useRouter();
  const firestore = useFirestore();
  const { storeId, isLoadingSession, isAuthenticated, storeData, user, profile, isDemo } = useSession();
  
  const [mounted, setMounted] = useState(false);
  const [stats, setStats] = useState({ 
    todaySales: 0, 
    todayExpenses: 0, 
    todayProfit: 0, 
    totalMeds: 0, 
    lowStock: 0, 
    expiringSoon: 0,
    totalStockValue: 0,
    outOfStock: 0
  });
  const [chartData, setChartData] = useState<any[]>([]);
  const [urgentMeds, setUrgentMeds] = useState<any[]>([]);
  const [isLoadingData, setIsLoadingData] = useState(true);
  
  const currency = storeData?.currency || "₹";
  const userRole = profile?.role || "accountant";
  const isOwner = userRole === 'store-owner';

  useEffect(() => { setMounted(true); }, []);

  useEffect(() => {
    if (mounted && !isLoadingSession && !isAuthenticated) {
      router.push("/login");
    }
  }, [mounted, isLoadingSession, isAuthenticated, router]);

  useEffect(() => {
    if (!mounted) return;

    if (isDemo) {
      const now = new Date();
      const nextMonth = new Date();
      nextMonth.setMonth(now.getMonth() + 1);

      let stockVal = 0;
      let outCount = 0;
      let lowCount = 0;
      const urgent = DEMO_MEDICINES.filter((m) => {
        if (m.quantity <= 0) { outCount++; return true; }
        if (m.quantity < 20) { lowCount++; return true; }
        return false;
      });
      DEMO_MEDICINES.forEach((m) => {
        stockVal += (Number(m.pPrice || 0) * Number(m.quantity || 0));
      });
      const expiring = DEMO_MEDICINES.filter((m) => m.expiry && new Date(m.expiry) <= nextMonth && new Date(m.expiry) >= now);

      const todayStr = new Date().toLocaleDateString('en-CA');
      let todayTotal = 0;
      let todayCost = 0;
      const last7Days: { name: string; dateKey: string; total: number }[] = [];
      for (let i = 6; i >= 0; i--) {
        const d = new Date(); d.setDate(d.getDate() - i);
        last7Days.push({ name: d.toLocaleDateString('en-US', { weekday: 'short' }), dateKey: d.toLocaleDateString('en-CA'), total: 0 });
      }
      DEMO_BILLS.forEach((bill) => {
        const billDate = new Date(bill.createdAt);
        const key = billDate.toLocaleDateString('en-CA');
        if (key === todayStr) {
          todayTotal += Number(bill.total) || 0;
          bill.items?.forEach((item) => { todayCost += Number(item.pPrice || 0) * Number(item.qty || 1); });
        }
        const dayEntry = last7Days.find((entry) => entry.dateKey === key);
        if (dayEntry) dayEntry.total += Number(bill.total) || 0;
      });

      setStats({
        todaySales: todayTotal,
        todayExpenses: 0,
        todayProfit: todayTotal - todayCost,
        totalMeds: DEMO_MEDICINES.length,
        lowStock: lowCount,
        expiringSoon: expiring.length,
        totalStockValue: stockVal,
        outOfStock: outCount,
      });
      setUrgentMeds(urgent.sort((a, b) => a.quantity - b.quantity));
      setChartData(last7Days);
      setIsLoadingData(false);
      return;
    }

    if (!storeId || !user) {
      if (!isLoadingSession && !storeId) setIsLoadingData(false);
      return;
    }

    setIsLoadingData(true);

    // Medicines Stats
    const unsubMeds = onSnapshot(query(collection(firestore, "medicines"), where("storeId", "==", storeId)), (snap) => {
      const meds: any[] = snap.docs.map(d => ({ id: d.id, ...d.data(), quantity: Number(d.data().quantity || 0) }));
      const now = new Date();
      const nextMonth = new Date();
      nextMonth.setMonth(now.getMonth() + 1);
      
      let stockVal = 0;
      let outCount = 0;
      let lowCount = 0;
      
      const urgent = meds.filter((m: any) => {
        if (m.quantity <= 0) {
          outCount++;
          return true;
        }
        if (m.quantity < 20) {
          lowCount++;
          return true;
        }
        return false;
      });
      
      meds.forEach(m => {
        stockVal += (Number(m.pPrice || 0) * Number(m.quantity || 0));
      });

      const expiring = meds.filter((m: any) => m.expiry && (new Date(m.expiry) <= nextMonth && new Date(m.expiry) >= now));
      
      setStats(prev => ({ 
        ...prev, 
        totalMeds: meds.length, 
        lowStock: lowCount, 
        expiringSoon: expiring.length,
        totalStockValue: stockVal,
        outOfStock: outCount
      }));
      setUrgentMeds(urgent.sort((a: any, b: any) => a.quantity - b.quantity));
    });

    // Sales Stats
    const unsubBills = onSnapshot(query(collection(firestore, "bills"), where("storeId", "==", storeId)), (snap) => {
      const data = snap.docs.map(d => ({ id: d.id, ...d.data() }));
      const todayStr = new Date().toLocaleDateString('en-CA');
      
      let todayTotal = 0;
      let todayCost = 0;
      const last7Days: { name: string; dateKey: string; total: number }[] = [];
      for (let i = 6; i >= 0; i--) {
        const d = new Date(); d.setDate(d.getDate() - i);
        const dKey = d.toLocaleDateString('en-CA');
        last7Days.push({ name: d.toLocaleDateString('en-US', { weekday: 'short' }), dateKey: dKey, total: 0 });
      }
      
      data.forEach((bill: any) => {
        let billDate = bill.createdAt instanceof Timestamp ? bill.createdAt.toDate() : (bill.createdAt ? new Date(bill.createdAt) : null);
        if (billDate) {
          const key = billDate.toLocaleDateString('en-CA');
          if (key === todayStr) {
            todayTotal += Number(bill.total) || 0;
            bill.items?.forEach((item: any) => {
              todayCost += (Number(item.pPrice || 0) * Number(item.qty || 1));
            });
          }
          const dayEntry = last7Days.find(entry => entry.dateKey === key);
          if (dayEntry) dayEntry.total += Number(bill.total) || 0;
        }
      });
      
      setStats(prev => ({ ...prev, todaySales: todayTotal, todayProfit: (todayTotal - todayCost - prev.todayExpenses) }));
      setChartData(last7Days);
      setIsLoadingData(false);
    });

    let unsubExp = () => {};
    if (isOwner) {
      unsubExp = onSnapshot(query(collection(firestore, "expenses"), where("storeId", "==", storeId)), (snap) => {
        const todayStr = new Date().toISOString().split('T')[0];
        const todayExp = snap.docs
          .map(d => d.data())
          .filter(e => e.date === todayStr)
          .reduce((acc, curr) => acc + Number(curr.amount), 0);
        setStats(prev => ({ ...prev, todayExpenses: todayExp }));
      });
    }

    return () => { unsubMeds(); unsubBills(); unsubExp(); };
  }, [firestore, storeId, mounted, user, isOwner, isDemo, isLoadingSession]);

  if (!mounted) return null;

  return (
    <div className="flex min-h-screen bg-background">
      <Sidebar />
      <main className="flex-1 p-4 md:p-8 pb-24 md:pb-8">
        <header className="mb-8 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 text-primary mb-1">
              <ShieldCheck className={cn("h-4 w-4", !isOwner && "text-blue-500")} />
              <span className="text-[10px] font-black uppercase tracking-widest">{userRole} Session Active</span>
            </div>
            <h1 className="text-4xl font-black tracking-tight uppercase">Control Center</h1>
            <p className="text-muted-foreground font-medium mt-1">{storeData?.name || (storeId ? `Store ID: ${storeId}` : "Initializing...")}</p>
          </div>
          <Button asChild className="h-14 px-8 font-black shadow-xl rounded-xl">
            <Link href="/billing"><PlusCircle className="h-5 w-5 mr-2" /> New Checkout</Link>
          </Button>
        </header>

        <div className="grid gap-4 md:grid-cols-4 mb-8">
          {[
            { label: "Today Sales", val: `${currency}${stats.todaySales.toLocaleString()}`, icon: TrendingUp, col: "text-blue-600", roles: ['store-owner', 'accountant'] },
            { label: "Daily Profit", val: `${currency}${stats.todayProfit.toLocaleString()}`, icon: DollarSign, col: "text-green-600", roles: ['store-owner'] },
            { label: "Stock Value", val: `${currency}${stats.totalStockValue.toLocaleString()}`, icon: Boxes, col: "text-purple-600", roles: ['store-owner'] },
            { label: "Expiring Soon", val: stats.expiringSoon, icon: CalendarClock, col: "text-red-600", roles: ['store-owner', 'accountant'] }
          ].filter(s => s.roles.includes(userRole)).map((s, i) => (
            <Card key={i} className="border-none shadow-md overflow-hidden relative">
              <div className={cn("absolute top-0 left-0 w-1 h-full", s.col.replace('text-', 'bg-'))} />
              <CardHeader className="flex flex-row items-center justify-between pb-2">
                <CardTitle className="text-[10px] font-black uppercase opacity-60 tracking-widest">{s.label}</CardTitle>
                <s.icon className={cn("h-4 w-4", s.col)} />
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-black">{isLoadingData ? "..." : s.val}</div>
              </CardContent>
            </Card>
          ))}
        </div>

        <div className="grid gap-6 grid-cols-1 lg:grid-cols-7 mb-8">
          <Card className={cn("border-none shadow-xl min-w-0", isOwner ? "lg:col-span-4" : "lg:col-span-7")}>
            <CardHeader className="flex flex-row items-center justify-between border-b pb-4">
              <div>
                <CardTitle className="text-lg font-black uppercase">Sales Performance</CardTitle>
                <p className="text-[10px] text-muted-foreground font-bold uppercase">Weekly Revenue Trend</p>
              </div>
              <Button variant="ghost" size="sm" asChild className="text-[10px] font-black uppercase">
                <Link href="/reports">Analysis <Activity className="ml-1 h-3 w-3"/></Link>
              </Button>
            </CardHeader>
            <CardContent className="pt-6">
              <div className="h-[300px] w-full min-w-0">
                {!isLoadingData && chartData.length > 0 ? (
                  <ResponsiveContainer width="100%" height="100%" minWidth={240}>
                    <BarChart
                      key={chartData.map(d => d.dateKey).join("|")}
                      data={chartData}
                    >
                      <XAxis
                        dataKey="dateKey"
                        fontSize={10}
                        tickLine={false}
                        axisLine={false}
                        tickFormatter={(val) => chartData.find(d => d.dateKey === val)?.name || val}
                      />
                      <YAxis fontSize={10} tickLine={false} axisLine={false} tickFormatter={v => `${currency}${v}`} />
                      <ChartTooltip
                        cursor={{ fill: 'rgba(0,0,0,0.02)' }}
                        labelFormatter={(val) => chartData.find(d => d.dateKey === val)?.name || val}
                      />
                      <Bar
                        dataKey="total"
                        radius={[4, 4, 0, 0]}
                        fill="hsl(var(--primary))"
                        isAnimationActive={false}
                      />
                    </BarChart>
                  </ResponsiveContainer>
                ) : (
                  <div className="flex h-full items-center justify-center text-xs font-bold uppercase text-muted-foreground">
                    {isLoadingData ? "Loading chart..." : "No sales data yet"}
                  </div>
                )}
              </div>
            </CardContent>
          </Card>

          {isOwner && (
            <Card className="lg:col-span-3 border-none shadow-xl overflow-hidden min-w-0">
              <CardHeader className="border-b bg-muted/10 pb-4">
                <CardTitle className="text-lg font-black uppercase text-primary flex items-center gap-2">
                  <Package className="h-5 w-5" /> Stock Summary
                </CardTitle>
              </CardHeader>
              <CardContent className="p-6 space-y-6">
                <div className="grid grid-cols-2 gap-4">
                  <div className="p-4 bg-red-50 rounded-2xl border border-red-100">
                    <p className="text-[10px] font-black text-red-600 uppercase mb-1">Out of Stock</p>
                    <p className="text-2xl font-black text-red-700">{stats.outOfStock}</p>
                  </div>
                  <div className="p-4 bg-orange-50 rounded-2xl border border-orange-100">
                    <p className="text-[10px] font-black text-orange-600 uppercase mb-1">Low Stock</p>
                    <p className="text-2xl font-black text-orange-700">{stats.lowStock}</p>
                  </div>
                </div>

                <div className="space-y-4">
                  <div className="space-y-2">
                    <div className="flex justify-between text-[10px] font-black uppercase">
                      <span>Inventory Availability</span>
                      <span>{stats.totalMeds > 0 ? (((stats.totalMeds - stats.outOfStock) / stats.totalMeds) * 100).toFixed(0) : 0}%</span>
                    </div>
                    <Progress value={stats.totalMeds > 0 ? ((stats.totalMeds - stats.outOfStock) / stats.totalMeds) * 100 : 0} className="h-2" />
                  </div>
                  
                  <Separator />
                  
                  <div className="space-y-3">
                    <p className="text-[10px] font-black uppercase text-muted-foreground tracking-widest">Urgent Replenishment</p>
                    <ScrollArea className="h-[180px]">
                      {urgentMeds.slice(0, 10).map((m, i) => (
                        <div key={i} className="flex items-center justify-between mb-3 p-3 bg-muted/30 hover:bg-muted/50 rounded-xl transition-all">
                          <div className="flex flex-col">
                            <span className="text-xs font-black uppercase truncate max-w-[120px]">{m.name}</span>
                            <span className={cn("text-[9px] font-bold", m.quantity <= 0 ? "text-red-600" : "text-orange-600")}>
                              {m.quantity <= 0 ? "OUT OF STOCK" : `${m.quantity} Units Left`}
                            </span>
                          </div>
                          <Button size="sm" variant="outline" className="h-8 gap-1.5 px-3 font-black text-[9px] uppercase border-primary/20 hover:bg-primary hover:text-white transition-all shadow-sm" asChild>
                            <Link href={`/purchases?search=${encodeURIComponent(m.name)}`}>
                              <ShoppingCart className="h-3 w-3" /> Restock
                            </Link>
                          </Button>
                        </div>
                      ))}
                      {urgentMeds.length === 0 && <p className="text-xs italic text-muted-foreground text-center py-4">All stock levels normal</p>}
                    </ScrollArea>
                  </div>
                </div>
              </CardContent>
            </Card>
          )}
        </div>
      </main>
      <BottomNav />
    </div>
  );
}
