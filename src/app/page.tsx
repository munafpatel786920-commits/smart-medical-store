"use client";

import { useState, useEffect, useMemo } from "react";
import { useRouter } from "next/navigation";
import { Sidebar, BottomNav, SMART_DESK_STORE_OPTIONS } from "@/components/layout/Navbar";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  TrendingUp,
  Package,
  CalendarClock,
  PlusCircle,
  ShieldCheck,
  DollarSign,
  Boxes,
  Activity,
  ShoppingCart,
  LayoutGrid,
  Search,
  Lock,
  ArrowRight,
  Receipt,
  Sparkles,
} from "lucide-react";
import {
  Bar,
  BarChart,
  ResponsiveContainer,
  XAxis,
  YAxis,
  Tooltip as ChartTooltip,
} from "recharts";
import { Button } from "@/components/ui/button";
import Link from "next/link";
import { cn } from "@/lib/utils";
import { useFirestore, useSession } from "@/firebase";
import { DEMO_MEDICINES, DEMO_BILLS, DEMO_RESTRICTED_ROUTES } from "@/lib/demo-data";
import { collection, onSnapshot, query, Timestamp, where } from "firebase/firestore";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Progress } from "@/components/ui/progress";
import { Separator } from "@/components/ui/separator";

export default function DashboardPage() {
  const router = useRouter();
  const firestore = useFirestore();
  const { storeId, isLoadingSession, isAuthenticated, storeData, user, profile, isDemo, isSuperAdmin } = useSession();

  const [mounted, setMounted] = useState(false);
  const [activeView, setActiveView] = useState<"desk" | "dashboard">("desk");
  const [stats, setStats] = useState({
    todaySales: 0,
    todayExpenses: 0,
    todayProfit: 0,
    totalMeds: 0,
    lowStock: 0,
    expiringSoon: 0,
    totalStockValue: 0,
    outOfStock: 0,
  });
  const [chartData, setChartData] = useState<any[]>([]);
  const [urgentMeds, setUrgentMeds] = useState<any[]>([]);
  const [isLoadingData, setIsLoadingData] = useState(true);

  // Smart Desk interactive filter states
  const [deskCategory, setDeskCategory] = useState<string>("all");
  const [deskSearch, setDeskSearch] = useState<string>("");

  const currency = storeData?.currency || "₹";
  const userRole = profile?.role || "accountant";
  const isOwner = userRole === "store-owner";

  useEffect(() => {
    setMounted(true);
  }, []);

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
      DEMO_MEDICINES.forEach((m) => {
        stockVal += Number(m.pPrice || 0) * Number(m.quantity || 0);
      });
      const expiring = DEMO_MEDICINES.filter(
        (m) => m.expiry && new Date(m.expiry) <= nextMonth && new Date(m.expiry) >= now
      );

      const todayStr = new Date().toLocaleDateString("en-CA");
      let todayTotal = 0;
      let todayCost = 0;
      const last7Days: { name: string; dateKey: string; total: number }[] = [];
      for (let i = 6; i >= 0; i--) {
        const d = new Date();
        d.setDate(d.getDate() - i);
        last7Days.push({
          name: d.toLocaleDateString("en-US", { weekday: "short" }),
          dateKey: d.toLocaleDateString("en-CA"),
          total: 0,
        });
      }
      DEMO_BILLS.forEach((bill) => {
        const billDate = new Date(bill.createdAt);
        const key = billDate.toLocaleDateString("en-CA");
        if (key === todayStr) {
          todayTotal += Number(bill.total) || 0;
          bill.items?.forEach((item) => {
            todayCost += Number(item.pPrice || 0) * Number(item.qty || 1);
          });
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
    const unsubMeds = onSnapshot(
      query(collection(firestore, "medicines"), where("storeId", "==", storeId)),
      (snap) => {
        const meds: any[] = snap.docs.map((d) => ({
          id: d.id,
          ...d.data(),
          quantity: Number(d.data().quantity || 0),
        }));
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

        meds.forEach((m) => {
          stockVal += Number(m.pPrice || 0) * Number(m.quantity || 0);
        });

        const expiring = meds.filter(
          (m: any) => m.expiry && new Date(m.expiry) <= nextMonth && new Date(m.expiry) >= now
        );

        setStats((prev) => ({
          ...prev,
          totalMeds: meds.length,
          lowStock: lowCount,
          expiringSoon: expiring.length,
          totalStockValue: stockVal,
          outOfStock: outCount,
        }));
        setUrgentMeds(urgent.sort((a: any, b: any) => a.quantity - b.quantity));
      }
    );

    // Sales Stats
    const unsubBills = onSnapshot(
      query(collection(firestore, "bills"), where("storeId", "==", storeId)),
      (snap) => {
        const data = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
        const todayStr = new Date().toLocaleDateString("en-CA");

        let todayTotal = 0;
        let todayCost = 0;
        const last7Days: { name: string; dateKey: string; total: number }[] = [];
        for (let i = 6; i >= 0; i--) {
          const d = new Date();
          d.setDate(d.getDate() - i);
          const dKey = d.toLocaleDateString("en-CA");
          last7Days.push({
            name: d.toLocaleDateString("en-US", { weekday: "short" }),
            dateKey: dKey,
            total: 0,
          });
        }

        data.forEach((bill: any) => {
          let billDate =
            bill.createdAt instanceof Timestamp
              ? bill.createdAt.toDate()
              : bill.createdAt
              ? new Date(bill.createdAt)
              : null;
          if (billDate) {
            const key = billDate.toLocaleDateString("en-CA");
            if (key === todayStr) {
              todayTotal += Number(bill.total) || 0;
              bill.items?.forEach((item: any) => {
                todayCost += Number(item.pPrice || 0) * Number(item.qty || 1);
              });
            }
            const dayEntry = last7Days.find((entry) => entry.dateKey === key);
            if (dayEntry) dayEntry.total += Number(bill.total) || 0;
          }
        });

        setStats((prev) => ({
          ...prev,
          todaySales: todayTotal,
          todayProfit: todayTotal - todayCost - prev.todayExpenses,
        }));
        setChartData(last7Days);
        setIsLoadingData(false);
      }
    );

    let unsubExp = () => {};
    if (isOwner) {
      unsubExp = onSnapshot(
        query(collection(firestore, "expenses"), where("storeId", "==", storeId)),
        (snap) => {
          const todayStr = new Date().toISOString().split("T")[0];
          const todayExp = snap.docs
            .map((d) => d.data())
            .filter((e) => e.date === todayStr)
            .reduce((acc, curr) => acc + Number(curr.amount), 0);
          setStats((prev) => ({ ...prev, todayExpenses: todayExp }));
        }
      );
    }

    return () => {
      unsubMeds();
      unsubBills();
      unsubExp();
    };
  }, [firestore, storeId, mounted, user, isOwner, isDemo, isLoadingSession]);

  // Compute Smart Desk options visible to this user
  const deskOptions = useMemo(() => {
    let list = SMART_DESK_STORE_OPTIONS.filter((opt) => opt.roles.includes(userRole));

    // Dynamic badges with live stats
    list = list.map((opt) => {
      if (opt.href === "/medicines") {
        return { ...opt, badge: `${stats.totalMeds} Products` };
      }
      if (opt.href === "/billing") {
        return { ...opt, badge: "F2 POS Ready" };
      }
      if (opt.href === "/expenses" && isOwner && stats.todayExpenses > 0) {
        return { ...opt, badge: `${currency}${stats.todayExpenses.toLocaleString()}` };
      }
      return opt;
    });

    if (deskCategory !== "all") {
      list = list.filter((opt) => opt.category === deskCategory);
    }

    if (deskSearch.trim()) {
      const q = deskSearch.toLowerCase();
      list = list.filter(
        (opt) =>
          opt.name.toLowerCase().includes(q) ||
          opt.shortName.toLowerCase().includes(q) ||
          opt.description.toLowerCase().includes(q)
      );
    }

    return list;
  }, [userRole, deskCategory, deskSearch, stats.totalMeds, stats.todayExpenses, isOwner, currency]);

  if (!mounted) return null;

  return (
    <div className="flex flex-col h-screen overflow-hidden bg-background">
      <Sidebar />

      <main className="flex-1 w-full px-3 sm:px-4 md:px-5 py-2.5 md:py-3 flex flex-col gap-2.5 min-h-0 overflow-hidden pb-16 md:pb-3">
        {/* Top View Switcher & Quick Action */}
        <div className="flex items-center justify-between gap-3 p-1 rounded-md border border-border bg-card shadow-xs shrink-0">
          <div className="flex items-center gap-1">
            <button
              onClick={() => setActiveView("desk")}
              className={cn(
                "flex items-center gap-2 px-3 py-1.5 rounded text-xs font-semibold transition-all",
                activeView === "desk"
                  ? "bg-primary text-primary-foreground shadow-xs"
                  : "text-muted-foreground hover:text-foreground hover:bg-muted"
              )}
            >
              <LayoutGrid className="h-3.5 w-3.5" /> Smart Desk Workstation
            </button>
            <button
              onClick={() => setActiveView("dashboard")}
              className={cn(
                "flex items-center gap-2 px-3 py-1.5 rounded text-xs font-semibold transition-all",
                activeView === "dashboard"
                  ? "bg-primary text-primary-foreground shadow-xs"
                  : "text-muted-foreground hover:text-foreground hover:bg-muted"
              )}
            >
              <Activity className="h-3.5 w-3.5" /> Analytics Dashboard
            </button>
          </div>

          <div className="flex items-center gap-2">
            <Button asChild size="sm" className="h-7 px-3 text-xs font-semibold gap-1.5">
              <Link href="/billing">
                <Receipt className="h-3 w-3" /> New Checkout (F2)
              </Link>
            </Button>
          </div>
        </div>

        {/* ========================================================= */}
        {/* VIEW 1: PHARMACY SMART DESK (FITS FULL SCREEN WITHOUT SCROLL) */}
        {/* ========================================================= */}
        {activeView === "desk" && (
          <div className="flex-1 flex flex-col gap-3 min-h-0 overflow-y-auto pr-1">
            {/* Desk Header Banner */}
            <div className="flex items-center justify-between gap-3 p-3 rounded border border-border bg-card shadow-xs shrink-0">
              <div className="flex items-center gap-3">
                <div className="h-10 w-10 rounded bg-primary text-primary-foreground flex items-center justify-center shrink-0 shadow-xs">
                  <LayoutGrid className="h-5 w-5" />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <h1 className="font-headline text-lg font-bold tracking-tight text-foreground">
                      Pharmacy Smart Desk
                    </h1>
                    <span className="text-[9px] font-mono uppercase px-1.5 py-0.5 rounded bg-primary/10 text-primary font-bold">
                      Control Hub
                    </span>
                  </div>
                  <p className="text-[11px] text-muted-foreground">
                    {storeData?.name || (storeId ? `Store ID: ${storeId}` : "Smart Medical")} ·{" "}
                    <span className="capitalize">{userRole.replace("-", " ")}</span> Active
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <Button asChild variant="outline" size="sm" className="h-8 px-3 text-xs font-medium gap-1.5 border-border">
                  <Link href="/medicines">
                    <PlusCircle className="h-3.5 w-3.5 text-primary" /> Add Medicine
                  </Link>
                </Button>
              </div>
            </div>

            {/* Desk Controls: Category Filter Tabs & Instant Search */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 shrink-0">
              {/* Category Tabs */}
              <div className="flex items-center gap-1 overflow-x-auto no-scrollbar p-0.5 rounded border border-border bg-card/80">
                {[
                  { id: "all", label: "All Modules" },
                  { id: "pos", label: "Billing & POS" },
                  { id: "inventory", label: "Inventory" },
                  { id: "directory", label: "Directory" },
                  { id: "accounts", label: "Management" },
                ].map((tab) => (
                  <button
                    key={tab.id}
                    onClick={() => setDeskCategory(tab.id)}
                    className={cn(
                      "px-2.5 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap",
                      deskCategory === tab.id
                        ? "bg-primary text-primary-foreground shadow-xs font-semibold"
                        : "text-muted-foreground hover:text-foreground hover:bg-muted"
                    )}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              {/* Live Search Input */}
              <div className="relative w-full sm:w-56">
                <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3 w-3 text-muted-foreground" />
                <input
                  type="text"
                  placeholder="Find option..."
                  value={deskSearch}
                  onChange={(e) => setDeskSearch(e.target.value)}
                  className="w-full h-8 pl-8 pr-2.5 text-xs bg-card border border-border rounded focus:outline-none focus:border-primary transition-colors"
                />
              </div>
            </div>

            {/* SMART DESK GRID (FULL-SCREEN EDGE-TO-EDGE FIT) */}
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3 flex-1 auto-rows-fr min-h-0 pb-1">
              {deskOptions.map((opt) => {
                const Icon = opt.icon;
                const isLocked = isDemo && DEMO_RESTRICTED_ROUTES.includes(opt.href);

                return (
                  <Link
                    key={opt.href}
                    href={opt.href}
                    className={cn(
                      "group relative p-3.5 lg:p-4 rounded border border-border bg-card hover:bg-card hover:border-primary/60 transition-all flex flex-col justify-between min-h-[110px] shadow-xs hover:shadow-sm",
                      isLocked && "opacity-85"
                    )}
                  >
                    {/* Card Top: Icon & Badge */}
                    <div className="flex items-start justify-between gap-1.5">
                      <div
                        className={cn(
                          "h-8 w-8 rounded flex items-center justify-center border transition-transform group-hover:scale-105 shrink-0",
                          opt.color
                        )}
                      >
                        <Icon className="h-4 w-4" />
                      </div>

                      {isLocked ? (
                        <span className="inline-flex items-center gap-1 text-[9px] font-semibold text-amber-800 bg-amber-50 px-1.5 py-0.5 rounded border border-amber-200">
                          <Lock className="h-2.5 w-2.5" /> Locked
                        </span>
                      ) : (
                        <div className="flex items-center gap-1">
                          {opt.shortcut && (
                            <span className="text-[9px] font-mono font-bold text-primary bg-primary/10 px-1.5 py-0.5 rounded border border-primary/20">
                              {opt.shortcut}
                            </span>
                          )}
                          <span className="text-[9px] font-mono text-muted-foreground bg-muted/60 px-1.5 py-0.5 rounded border border-border/60">
                            {opt.badge}
                          </span>
                        </div>
                      )}
                    </div>

                    {/* Card Bottom: Title & Description */}
                    <div className="space-y-0.5">
                      <div className="flex items-center justify-between gap-1">
                        <h3 className="font-headline text-xs font-semibold text-foreground group-hover:text-primary transition-colors truncate">
                          {opt.name}
                        </h3>
                        <ArrowRight className="h-3 w-3 text-muted-foreground opacity-0 group-hover:opacity-100 transition-all shrink-0" />
                      </div>
                      <p className="text-[10px] text-muted-foreground line-clamp-1 leading-tight">
                        {opt.description}
                      </p>
                    </div>
                  </Link>
                );
              })}
            </div>

            {/* Super Admin Desk Shortcut Card if logged in */}
            {isSuperAdmin && (
              <div className="shrink-0 pb-1">
                <Link
                  href="/super-admin"
                  className="flex items-center justify-between p-3 rounded border border-primary/30 bg-primary/5 hover:bg-primary/10 transition-colors"
                >
                  <div className="flex items-center gap-2.5">
                    <div className="h-8 w-8 rounded bg-primary text-primary-foreground flex items-center justify-center shrink-0">
                      <ShieldCheck className="h-4 w-4" />
                    </div>
                    <div>
                      <h3 className="text-xs font-semibold text-primary">
                        Super Admin Platform Desk
                      </h3>
                      <p className="text-[10px] text-muted-foreground">
                        Access licensed stores and WhatsApp activation keys
                      </p>
                    </div>
                  </div>
                  <Button size="sm" className="h-7 text-[11px] font-semibold gap-1">
                    Launch Admin <ArrowRight className="h-3 w-3" />
                  </Button>
                </Link>
              </div>
            )}
          </div>
        )}

        {/* ========================================================= */}
        {/* VIEW 2: ANALYTICS DASHBOARD (FITS FULL SCREEN WITHOUT SCROLL) */}
        {/* ========================================================= */}
        {activeView === "dashboard" && (
          <div className="flex-1 flex flex-col gap-3 min-h-0 overflow-y-auto pr-1">
            <div className="flex items-center justify-between border-b border-border pb-2 shrink-0">
              <h2 className="font-headline text-sm font-semibold tracking-tight text-foreground flex items-center gap-1.5">
                <Activity className="h-3.5 w-3.5 text-primary" /> Store Analytics &amp; Inventory Status Dashboard
              </h2>
              <Button variant="ghost" size="sm" asChild className="h-7 text-xs font-medium text-primary">
                <Link href="/reports">
                  Full Reports <ArrowRight className="h-3 w-3 ml-1" />
                </Link>
              </Button>
            </div>

            {/* 4-Stat Metric Row */}
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4 shrink-0">
              {[
                {
                  label: "Today's Gross Sales",
                  val: `${currency}${stats.todaySales.toLocaleString()}`,
                  icon: TrendingUp,
                  col: "text-primary",
                  roles: ["store-owner", "accountant"],
                },
                {
                  label: "Estimated Daily Profit",
                  val: `${currency}${stats.todayProfit.toLocaleString()}`,
                  icon: DollarSign,
                  col: "text-emerald-700",
                  roles: ["store-owner"],
                },
                {
                  label: "Total Inventory Value",
                  val: `${currency}${stats.totalStockValue.toLocaleString()}`,
                  icon: Boxes,
                  col: "text-slate-700",
                  roles: ["store-owner"],
                },
                {
                  label: "Expiring In 30 Days",
                  val: stats.expiringSoon,
                  icon: CalendarClock,
                  col: stats.expiringSoon > 0 ? "text-amber-700" : "text-muted-foreground",
                  roles: ["store-owner", "accountant"],
                },
              ]
                .filter((s) => s.roles.includes(userRole))
                .map((s, i) => (
                  <Card key={i} className="border border-border bg-card shadow-xs">
                    <CardHeader className="flex flex-row items-center justify-between pb-1 pt-3 px-3">
                      <CardTitle className="text-[11px] font-medium text-muted-foreground">
                        {s.label}
                      </CardTitle>
                      <s.icon className={cn("h-3.5 w-3.5", s.col)} />
                    </CardHeader>
                    <CardContent className="px-3 pb-3">
                      <div className="font-mono tabular-nums text-xl font-semibold text-foreground tracking-tight">
                        {isLoadingData ? "—" : s.val}
                      </div>
                    </CardContent>
                  </Card>
                ))}
            </div>

            {/* 7-Day Chart & Stock Replenishment Split */}
            <div className="grid gap-3 grid-cols-1 lg:grid-cols-7 flex-1 min-h-[220px] pb-2">
              <Card
                className={cn(
                  "border border-border bg-card shadow-xs min-w-0 flex flex-col",
                  isOwner ? "lg:col-span-4" : "lg:col-span-7"
                )}
              >
                <CardHeader className="flex flex-row items-center justify-between border-b border-border py-2.5 px-3 shrink-0">
                  <div>
                    <CardTitle className="font-headline text-xs font-semibold text-foreground">
                      Weekly Revenue Trend
                    </CardTitle>
                    <p className="text-[10px] text-muted-foreground">Last 7 Days Sales Volume</p>
                  </div>
                  <Button variant="outline" size="sm" asChild className="h-6 text-[11px] font-medium">
                    <Link href="/sales-history">Ledger</Link>
                  </Button>
                </CardHeader>
                <CardContent className="pt-3 flex-1 min-h-0">
                  <div className="h-full w-full min-w-[200px]">
                    {!isLoadingData && chartData.length > 0 ? (
                      <ResponsiveContainer width="100%" height="100%" minWidth={200}>
                        <BarChart
                          key={chartData.map((d) => d.dateKey).join("|")}
                          data={chartData}
                        >
                          <XAxis
                            dataKey="dateKey"
                            fontSize={10}
                            tickLine={false}
                            axisLine={false}
                            tickFormatter={(val) =>
                              chartData.find((d) => d.dateKey === val)?.name || val
                            }
                          />
                          <YAxis
                            fontSize={10}
                            tickLine={false}
                            axisLine={false}
                            tickFormatter={(v) => `${currency}${v}`}
                          />
                          <ChartTooltip
                            cursor={{ fill: "rgba(23,51,99,0.06)" }}
                            labelFormatter={(val) =>
                              chartData.find((d) => d.dateKey === val)?.name || val
                            }
                          />
                          <Bar
                            dataKey="total"
                            radius={[2, 2, 0, 0]}
                            fill="hsl(var(--primary))"
                            isAnimationActive={false}
                          />
                        </BarChart>
                      </ResponsiveContainer>
                    ) : (
                      <div className="flex h-full items-center justify-center text-xs text-muted-foreground">
                        {isLoadingData ? "Loading chart..." : "No sales data yet"}
                      </div>
                    )}
                  </div>
                </CardContent>
              </Card>

              {isOwner && (
                <Card className="lg:col-span-3 border border-border bg-card shadow-xs overflow-hidden flex flex-col min-w-0">
                  <CardHeader className="border-b border-border py-2.5 px-3 shrink-0">
                    <CardTitle className="font-headline text-xs font-semibold text-foreground flex items-center gap-1.5">
                      <Package className="h-3.5 w-3.5 text-primary" /> Stock &amp; Expiry Alerts
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="p-3 space-y-3 flex-1 overflow-y-auto">
                    <div className="grid grid-cols-2 gap-2">
                      <div className="p-2.5 rounded border border-border bg-muted/40">
                        <p className="text-[10px] text-muted-foreground mb-0.5">Out of Stock</p>
                        <p className="font-mono tabular-nums text-lg font-semibold text-destructive">
                          {stats.outOfStock}
                        </p>
                      </div>
                      <div className="p-2.5 rounded border border-border bg-muted/40">
                        <p className="text-[10px] text-muted-foreground mb-0.5">Low Stock (&lt;20)</p>
                        <p className="font-mono tabular-nums text-lg font-semibold text-amber-700">
                          {stats.lowStock}
                        </p>
                      </div>
                    </div>

                    <div className="space-y-2">
                      <div className="flex items-center justify-between text-[11px]">
                        <span className="text-muted-foreground">Stock Availability</span>
                        <span className="font-mono tabular-nums font-semibold text-foreground">
                          {stats.totalMeds > 0
                            ? (((stats.totalMeds - stats.outOfStock) / stats.totalMeds) * 100).toFixed(0)
                            : 0}
                          %
                        </span>
                      </div>
                      <Progress
                        value={
                          stats.totalMeds > 0
                            ? ((stats.totalMeds - stats.outOfStock) / stats.totalMeds) * 100
                            : 0
                        }
                        className="h-1.5"
                      />

                      <Separator />

                      <div className="space-y-1.5">
                        <p className="text-[11px] font-medium text-muted-foreground">
                          Urgent Replenishment List
                        </p>
                        <ScrollArea className="h-[100px]">
                          <div className="divide-y divide-border">
                            {urgentMeds.slice(0, 8).map((m, i) => (
                              <div key={i} className="flex items-center justify-between py-1.5 gap-2">
                                <div className="flex flex-col min-w-0">
                                  <span className="text-[11px] font-medium text-foreground truncate">
                                    {m.name}
                                  </span>
                                  <span
                                    className={cn(
                                      "text-[9px] font-mono tabular-nums",
                                      m.quantity <= 0 ? "text-destructive" : "text-amber-700"
                                    )}
                                  >
                                    {m.quantity <= 0 ? "Out of stock" : `${m.quantity} left`}
                                  </span>
                                </div>
                                <Button
                                  size="sm"
                                  variant="outline"
                                  className="h-6 px-2 text-[10px] font-medium shrink-0"
                                  asChild
                                >
                                  <Link href={`/purchases?search=${encodeURIComponent(m.name)}`}>
                                    Restock
                                  </Link>
                                </Button>
                              </div>
                            ))}
                            {urgentMeds.length === 0 && (
                              <p className="text-[11px] text-muted-foreground text-center py-2">
                                All stock levels normal
                              </p>
                            )}
                          </div>
                        </ScrollArea>
                      </div>
                    </div>
                  </CardContent>
                </Card>
              )}
            </div>
          </div>
        )}
      </main>

      <BottomNav />
    </div>
  );
}
