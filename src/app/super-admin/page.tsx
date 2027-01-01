
"use client";

import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { Sidebar, BottomNav } from "@/components/layout/Navbar";
import { 
  Card, 
  CardContent, 
  CardHeader, 
  CardTitle 
} from "@/components/ui/card";
import { 
  Building2, 
  Users, 
  TrendingUp, 
  Activity, 
  ShieldCheck, 
  CreditCard,
  MessageSquare,
  Globe,
  Loader2,
  WalletMinimal,
  BookText
} from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import { getFirebase, useSession, errorEmitter, FirestorePermissionError } from "@/firebase";
import { collection, onSnapshot, query, orderBy } from "firebase/firestore";
import { cn } from "@/lib/utils";

export default function SuperAdminDashboard() {
  const router = useRouter();
  const { firestore } = getFirebase();
  const { user, isSuperAdmin, isLoadingSession, isAuthenticated } = useSession();
  
  const [stats, setStats] = useState({
    totalStores: 0,
    activeStores: 0,
    totalUsers: 0,
    networkRevenue: 0
  });
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    if (!isLoadingSession) {
      if (!isAuthenticated) {
        router.push("/login");
        return;
      }
      if (!isSuperAdmin) {
        router.push("/");
        return;
      }
    }
  }, [isLoadingSession, isAuthenticated, isSuperAdmin, router]);

  useEffect(() => {
    if (!isSuperAdmin || !user) return;

    // 1. Listen to stores
    const unsubStores = onSnapshot(collection(firestore, "stores"), (snap) => {
      const stores = snap.docs.map(d => d.data());
      setStats(prev => ({
        ...prev,
        totalStores: stores.length,
        activeStores: stores.filter(s => s.status === 'active').length
      }));
    }, (error) => {
      console.error("Error fetching admin stores:", error);
    });

    // 2. Listen to registered users for accurate count
    const unsubUsers = onSnapshot(collection(firestore, "users"), (snap) => {
      setStats(prev => ({ ...prev, totalUsers: snap.docs.length }));
    }, (error) => {
      console.error("Error fetching admin users:", error);
    });

    // 3. Listen to subscription invoices for accounting
    const unsubRevenue = onSnapshot(collection(firestore, "subscriptionInvoices"), (snap) => {
      const total = snap.docs.reduce((acc, d) => acc + (Number(d.data().totalAmount) || 0), 0);
      setStats(prev => ({ ...prev, networkRevenue: total }));
      setIsLoading(false);
    }, (error) => {
      console.error("Error fetching admin revenue:", error);
      setIsLoading(false);
    });

    return () => { 
      unsubStores(); 
      unsubUsers();
      unsubRevenue(); 
    };
  }, [firestore, isSuperAdmin, user]);

  if (isLoadingSession) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <div className="flex flex-col items-center gap-4 text-center p-4">
          <Loader2 className="h-10 w-10 animate-spin text-primary" />
          <p className="text-sm font-bold text-muted-foreground uppercase tracking-widest animate-pulse">Authenticating Admin Access...</p>
        </div>
      </div>
    );
  }

  if (!isSuperAdmin) return null;

  return (
    <div className="flex flex-col min-h-screen bg-background text-foreground">
      <Sidebar />
      <main className="flex-1 p-4 md:p-8 pb-24 md:pb-8">
        <header className="mb-8">
          <div className="flex items-center gap-2 text-primary mb-2">
            <ShieldCheck className="h-5 w-5" />
            <span className="font-bold text-sm tracking-widest uppercase">Admin Command Center</span>
          </div>
          <h1 className="text-3xl font-bold tracking-tight">Super Admin Overview</h1>
          <p className="text-muted-foreground">Global Pharmacy Network Management</p>
        </header>

        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4 mb-8">
          {[
            { title: "Total Stores", val: stats.totalStores, icon: Building2, col: "text-blue-600" },
            { title: "Active Installations", val: stats.activeStores, icon: Activity, col: "text-green-600" },
            { title: "Network Users", val: stats.totalUsers, icon: Users, col: "text-orange-600" },
            { title: "Network Revenue", val: `₹${stats.networkRevenue.toLocaleString()}`, icon: WalletMinimal, col: "text-primary" }
          ].map((s, i) => (
            <Card key={i} className="border-none shadow-sm cursor-pointer hover:bg-muted/5 transition-colors" onClick={() => s.title === "Network Revenue" && router.push("/super-admin/ledger")}>
              <CardHeader className="flex flex-row items-center justify-between pb-2">
                <CardTitle className="text-xs font-medium uppercase tracking-widest opacity-60">{s.title}</CardTitle>
                <s.icon className={cn("h-4 w-4", s.col)} />
              </CardHeader>
              <CardContent>
                {isLoading ? <Skeleton className="h-8 w-16" /> : <div className="text-2xl font-bold">{s.val}</div>}
              </CardContent>
            </Card>
          ))}
        </div>

        <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
          {[
            { title: "Store Licenses", desc: "Manage store onboarding and access control.", icon: Building2, href: "/super-admin/stores" },
            { title: "Platform Ledger", desc: "Global accounting and SaaS revenue tracking.", icon: BookText, href: "/super-admin/ledger" },
            { title: "Monetization Plans", desc: "Configure global pricing and feature lists.", icon: CreditCard, href: "/super-admin/plans" },
            { title: "Broadcasting Hub", desc: "Send WhatsApp alerts to all store owners.", icon: MessageSquare, href: "/super-admin/sms" },
            { title: "System Variables", desc: "Global branding and maintenance settings.", icon: Globe, href: "/super-admin/config" },
          ].map((m, i) => (
            <Card key={i} className="hover:border-primary/40 cursor-pointer transition-all hover:shadow-md" onClick={() => router.push(m.href)}>
              <CardContent className="flex items-start gap-4 pt-6">
                <div className="p-3 bg-primary/10 rounded-xl text-primary"><m.icon className="h-6 w-6" /></div>
                <div>
                  <h3 className="font-bold text-lg">{m.title}</h3>
                  <p className="text-sm text-muted-foreground">{m.desc}</p>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      </main>
      <BottomNav />
    </div>
  );
}
