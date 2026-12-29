
"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState, useEffect, useMemo } from "react";
import { 
  LayoutDashboard, 
  Pill, 
  Receipt, 
  Users, 
  Truck, 
  BarChart3, 
  Settings,
  LogOut,
  ShoppingCart,
  ShieldCheck,
  Building2,
  CreditCard,
  MessageSquare,
  Globe,
  ArrowLeftRight,
  History,
  FileClock,
  ArrowLeft,
  ShieldAlert,
  Menu,
  WalletMinimal,
  Mail,
  BookText,
  UserCog,
  Lock,
  KeyRound
} from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { useAuth, useSession } from "@/firebase";
import { DEMO_RESTRICTED_ROUTES, deactivateDemoMode } from "@/lib/demo-data";
import { signOut } from "firebase/auth";
import { 
  Sheet, 
  SheetContent, 
  SheetTrigger,
  SheetHeader,
  SheetTitle
} from "@/components/ui/sheet";

const storeNavItems = [
  { name: "Dashboard", href: "/", icon: LayoutDashboard, roles: ["store-owner", "accountant"] },
  { name: "Medicines", href: "/medicines", icon: Pill, roles: ["store-owner", "accountant"] },
  { name: "Billing (Sales)", href: "/billing", icon: Receipt, roles: ["store-owner", "accountant"] },
  { name: "Sales History", href: "/sales-history", icon: History, roles: ["store-owner", "accountant"] },
  { name: "Purchases (Stock)", href: "/purchases", icon: ShoppingCart, roles: ["store-owner", "accountant"] },
  { name: "Purchase History", href: "/purchase-history", icon: FileClock, roles: ["store-owner", "accountant"] },
  { name: "Customers", href: "/customers", icon: Users, roles: ["store-owner", "accountant"] },
  { name: "Suppliers", href: "/suppliers", icon: Truck, roles: ["store-owner", "accountant"] },
  { name: "Expenses", href: "/expenses", icon: WalletMinimal, roles: ["store-owner"] },
  { name: "Reports", href: "/reports", icon: BarChart3, roles: ["store-owner"] },
  { name: "Staff Users", href: "/users", icon: UserCog, roles: ["store-owner"] },
  { name: "Settings", href: "/settings", icon: Settings, roles: ["store-owner"] },
];

const superAdminNavItems = [
  { name: "Admin Dashboard", href: "/super-admin", icon: ShieldCheck },
  { name: "Licensed Stores", href: "/super-admin/stores", icon: Building2 },
  { name: "Platform Ledger", href: "/super-admin/ledger", icon: BookText },
  { name: "Pricing Plans", href: "/super-admin/plans", icon: CreditCard },
  { name: "Broadcast Hub", href: "/super-admin/sms", icon: MessageSquare },
  { name: "System Config", href: "/super-admin/config", icon: Globe },
];

function SidebarContent({ isSuperAdminRoute, pathname, onLinkClick }: { isSuperAdminRoute: boolean, pathname: string, onLinkClick?: () => void }) {
  const { storeId, storeData, isSuperAdmin, isDemo, exitDemoMode, adminOverrideStoreId, setAdminOverrideStoreId, profile } = useSession();
  const auth = useAuth();
  const router = useRouter();

  const userRole = profile?.role || "accountant";

  const filteredStoreNavItems = useMemo(() => {
    return storeNavItems.filter(item => item.roles.includes(userRole));
  }, [userRole]);

  const itemsToShow = isSuperAdminRoute ? superAdminNavItems : filteredStoreNavItems;

  const handleLogout = async () => {
    if (isDemo) {
      if (typeof exitDemoMode === "function") {
        exitDemoMode();
      } else {
        deactivateDemoMode();
      }
      window.location.href = "/login";
      return;
    }
    if (typeof window !== 'undefined') {
      localStorage.removeItem('sm_active_store_id');
      localStorage.removeItem('sm_admin_store_override');
    }
    await signOut(auth);
    window.location.href = "/login";
  };

  const handleExitOverride = () => {
    setAdminOverrideStoreId(null);
    router.push("/super-admin/stores");
    if (onLinkClick) onLinkClick();
  };

  let displayTitle = "SMART PHARMA";
  if (isSuperAdminRoute) {
    displayTitle = "PLATFORM ADMIN";
  } else if (storeData?.name) {
    displayTitle = storeData.name;
  } else if (storeId) {
    displayTitle = "ID: " + storeId;
  }

  return (
    <div className="flex flex-col h-full bg-card text-foreground">
      <div className="p-6 border-b bg-muted/5 flex items-center gap-3">
        <div className="h-10 w-10 bg-primary/10 rounded-xl flex items-center justify-center overflow-hidden shrink-0 border border-primary/20 shadow-inner">
          {storeData?.logoUrl ? (
            <img src={storeData.logoUrl} alt="Logo" className="h-full w-full object-contain p-1" />
          ) : (
            <Pill className={cn("h-6 w-6", storeData?.name ? "text-primary" : "text-muted-foreground")} />
          )}
        </div>
        <div className="flex flex-col overflow-hidden flex-1">
          <h1 className={cn(
            "text-[11px] font-black uppercase tracking-tighter truncate leading-tight transition-all",
            storeData?.name ? "text-primary" : "text-muted-foreground"
          )}>
            {displayTitle}
          </h1>
          <div className="flex items-center gap-1">
            <span className={cn("h-1.5 w-1.5 rounded-full", isDemo ? "bg-amber-500" : (userRole === 'store-owner' ? "bg-green-500" : "bg-blue-500"))} />
            <span className="text-[8px] font-bold text-muted-foreground uppercase">
              {isDemo ? "DEMO RESTRICTED" : `${userRole} MODE`}
            </span>
          </div>
        </div>
      </div>

      {isDemo && (
        <div className="px-4 pt-4">
          <div className="bg-amber-50 border border-amber-200 p-3 rounded-xl flex flex-col gap-2 shadow-sm">
            <div className="flex items-center gap-2 text-amber-800">
              <ShieldAlert className="h-4 w-4 shrink-0" />
              <span className="text-[10px] font-black uppercase tracking-tight">Demo Mode (Read-Only)</span>
            </div>
            <p className="text-[10px] font-medium text-amber-700 leading-snug">
              Saving, deleting, printing &amp; admin/settings are disabled.
            </p>
            <Button asChild size="sm" className="h-8 w-full text-[10px] font-black uppercase tracking-wider gap-1.5">
              <Link href="/activate" onClick={onLinkClick}>
                <KeyRound className="h-3 w-3" /> Activate License
              </Link>
            </Button>
          </div>
        </div>
      )}

      {adminOverrideStoreId && !isSuperAdminRoute && (
        <div className="px-4 pt-4">
          <div className="bg-amber-50 border border-amber-200 p-3 rounded-xl flex flex-col gap-2 shadow-sm">
            <div className="flex items-center gap-2 text-amber-700">
              <ShieldAlert className="h-4 w-4 shrink-0" />
              <span className="text-[10px] font-black uppercase tracking-tight">Admin Override</span>
            </div>
            <Button size="sm" variant="destructive" className="h-8 w-full text-[10px] font-black uppercase tracking-widest gap-2" onClick={handleExitOverride}>
              <ArrowLeft className="h-3 w-3" /> Exit Store
            </Button>
          </div>
        </div>
      )}

      <nav className="flex-1 px-4 py-6 space-y-1 overflow-y-auto">
        {itemsToShow.map((item) => {
          const isActive = pathname === item.href;
          const isLockedInDemo = isDemo && DEMO_RESTRICTED_ROUTES.includes(item.href);
          return (
            <Link 
              key={item.href} 
              href={item.href} 
              onClick={onLinkClick}
              className={cn(
                "flex items-center justify-between gap-3 px-4 py-3 rounded-xl text-sm font-semibold transition-all",
                isActive ? "bg-primary text-primary-foreground shadow-lg scale-[1.02]" : "text-muted-foreground hover:bg-accent hover:text-accent-foreground",
                isLockedInDemo && !isActive && "opacity-65"
              )}
            >
              <span className="flex items-center gap-3 min-w-0">
                <item.icon className="h-5 w-5 shrink-0" />
                <span className="truncate">{item.name}</span>
              </span>
              {isLockedInDemo && <Lock className="h-3.5 w-3.5 shrink-0 text-amber-600" />}
            </Link>
          );
        })}

        {isSuperAdmin && !isSuperAdminRoute && (
          <div className="pt-8 mt-8 border-t border-dashed">
            <Button variant="outline" asChild onClick={onLinkClick} className="w-full justify-start gap-3 rounded-xl border-primary/20 bg-primary/5 text-primary hover:bg-primary hover:text-white">
              <Link href="/super-admin">
                <ArrowLeftRight className="h-4 w-4" />
                Manage Platform
              </Link>
            </Button>
          </div>
        )}
      </nav>

      <div className="p-4 border-t space-y-4">
        <Button variant="ghost" onClick={handleLogout} className="w-full justify-start gap-3 text-destructive hover:text-destructive hover:bg-destructive/10 rounded-xl font-bold">
          <LogOut className="h-5 w-5" /> {isDemo ? "Exit Demo" : "Logout"}
        </Button>
        
        <div className="px-2 pt-2 border-t border-dashed border-muted-foreground/20">
          <div className="flex flex-col gap-1">
            <span className="text-[9px] font-bold text-muted-foreground uppercase tracking-widest text-center">For Support Contact</span>
            <a 
              href="mailto:patelmunaf90@gmail.com" 
              className="flex items-center justify-center gap-1.5 hover:opacity-80 transition-opacity group"
            >
              <Mail className="h-3 w-3 text-primary opacity-70 group-hover:opacity-100" />
              <span className="text-[10px] font-black text-primary lowercase truncate underline decoration-primary/20 underline-offset-2">patelmunaf90@gmail.com</span>
            </a>
            <p className="text-[8px] font-medium text-muted-foreground text-center mt-1 opacity-40 uppercase">
              © Copyright All Rights Reserved
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}

export function Sidebar() {
  const pathname = usePathname();
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);

  const isSuperAdminRoute = pathname.startsWith("/super-admin");

  if (!mounted) return <aside className="hidden md:flex flex-col w-64 bg-card border-r h-screen sticky top-0 shadow-sm" />;

  return (
    <aside className="hidden md:flex flex-col w-64 border-r h-screen sticky top-0 shadow-sm overflow-hidden">
      <SidebarContent isSuperAdminRoute={isSuperAdminRoute} pathname={pathname} />
    </aside>
  );
}

export function BottomNav() {
  const pathname = usePathname();
  const { profile } = useSession();
  const [mounted, setMounted] = useState(false);
  const [isOpen, setIsOpen] = useState(false);

  useEffect(() => setMounted(true), []);
  
  if (!mounted) return null;

  const userRole = profile?.role || "accountant";
  const isSuperAdminRoute = pathname.startsWith("/super-admin");
  
  const filteredStoreNavItems = storeNavItems.filter(item => item.roles.includes(userRole));
  const baseItems = isSuperAdminRoute ? superAdminNavItems : filteredStoreNavItems;
  const itemsToShow = baseItems.slice(0, 4);

  return (
    <nav className="md:hidden fixed bottom-0 left-0 right-0 bg-card border-t z-50 px-2 py-3 shadow-2xl">
      <div className="flex justify-around items-center max-w-lg mx-auto">
        {itemsToShow.map((item) => {
          const isActive = pathname === item.href;
          return (
            <Link key={item.href} href={item.href} className={cn(
              "flex flex-col items-center gap-1 min-w-[64px] transition-colors",
              isActive ? "text-primary" : "text-muted-foreground"
            )}>
              <item.icon className="h-6 w-6" />
              <span className="text-[10px] font-bold uppercase tracking-widest">{item.name.split(" ")[0]}</span>
            </Link>
          );
        })}
        
        {/* Mobile Sidebar Trigger */}
        <Sheet open={isOpen} onOpenChange={setIsOpen}>
          <SheetTrigger asChild>
            <button className="flex flex-col items-center gap-1 min-w-[64px] text-muted-foreground">
              <Menu className="h-6 w-6" />
              <span className="text-[10px] font-bold uppercase tracking-widest">Menu</span>
            </button>
          </SheetTrigger>
          <SheetContent side="left" className="p-0 w-72 border-r-0">
            <SheetHeader className="sr-only">
              <SheetTitle>Navigation Menu</SheetTitle>
            </SheetHeader>
            <SidebarContent 
              isSuperAdminRoute={isSuperAdminRoute} 
              pathname={pathname} 
              onLinkClick={() => setIsOpen(false)}
            />
          </SheetContent>
        </Sheet>
      </div>
    </nav>
  );
}
