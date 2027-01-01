"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState, useEffect, useMemo, useCallback } from "react";
import {
  LayoutGrid,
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
  BookText,
  UserCog,
  Lock,
  KeyRound,
  Sparkles,
  Search,
  CheckCircle2,
  Clock,
  Home,
  Maximize2,
  Minimize2,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { useAuth, useSession } from "@/firebase";
import { useToast } from "@/hooks/use-toast";
import { DEMO_RESTRICTED_ROUTES, deactivateDemoMode } from "@/lib/demo-data";
import { signOut } from "firebase/auth";
import {
  Sheet,
  SheetContent,
  SheetTrigger,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";

export interface SmartDeskOption {
  name: string;
  shortName: string;
  href: string;
  icon: any;
  category: "pos" | "inventory" | "directory" | "accounts" | "admin";
  description: string;
  badge?: string;
  shortcut?: string;
  roles: string[];
  color: string;
}

export const SMART_DESK_STORE_OPTIONS: SmartDeskOption[] = [
  {
    name: "New Billing (POS)",
    shortName: "New Bill",
    href: "/billing",
    icon: Receipt,
    category: "pos",
    description: "Instant barcode billing, patient checkout, thermal receipt & WhatsApp print",
    badge: "Quick Bill",
    shortcut: "F2",
    roles: ["store-owner", "accountant"],
    color: "bg-emerald-50 text-emerald-700 border-emerald-200 group-hover:border-emerald-500",
  },
  {
    name: "Sales Register & Ledger",
    shortName: "Sales",
    href: "/sales-history",
    icon: History,
    category: "pos",
    description: "Review patient invoices, daily register, credit bills & WhatsApp sharing",
    badge: "Register",
    shortcut: "F3",
    roles: ["store-owner", "accountant"],
    color: "bg-blue-50 text-blue-700 border-blue-200 group-hover:border-blue-500",
  },
  {
    name: "Medicines Inventory",
    shortName: "Medicines",
    href: "/medicines",
    icon: Pill,
    category: "inventory",
    description: "Stock ledger, batch numbers, MRP, buy rates & 30-day expiry tracking",
    badge: "Stock",
    shortcut: "F4",
    roles: ["store-owner", "accountant"],
    color: "bg-violet-50 text-violet-700 border-violet-200 group-hover:border-violet-500",
  },
  {
    name: "Purchase Stock In",
    shortName: "Purchases",
    href: "/purchases",
    icon: ShoppingCart,
    category: "inventory",
    description: "Inward wholesale stock entry, distributor invoices & GST tax rates",
    badge: "Inward",
    shortcut: "F5",
    roles: ["store-owner", "accountant"],
    color: "bg-teal-50 text-teal-700 border-teal-200 group-hover:border-teal-500",
  },
  {
    name: "Purchase Inward History",
    shortName: "Purch. Logs",
    href: "/purchase-history",
    icon: FileClock,
    category: "inventory",
    description: "Wholesale distributor purchase bills, inward logs & purchase returns",
    badge: "Logs",
    shortcut: "F6",
    roles: ["store-owner", "accountant"],
    color: "bg-cyan-50 text-cyan-700 border-cyan-200 group-hover:border-cyan-500",
  },
  {
    name: "Patient / Customer Directory",
    shortName: "Patients",
    href: "/customers",
    icon: Users,
    category: "directory",
    description: "Patient profiles, phone contacts, Rx history & credit payment dues",
    badge: "Patients",
    shortcut: "F7",
    roles: ["store-owner", "accountant"],
    color: "bg-amber-50 text-amber-700 border-amber-200 group-hover:border-amber-500",
  },
  {
    name: "Suppliers & Vendors",
    shortName: "Suppliers",
    href: "/suppliers",
    icon: Truck,
    category: "directory",
    description: "Wholesale distributor directory, company GSTINs & outstanding balances",
    badge: "Vendors",
    shortcut: "F8",
    roles: ["store-owner", "accountant"],
    color: "bg-orange-50 text-orange-700 border-orange-200 group-hover:border-orange-500",
  },
  {
    name: "Daily Store Expenses",
    shortName: "Expenses",
    href: "/expenses",
    icon: WalletMinimal,
    category: "accounts",
    description: "Log pharmacy rent, utility bills, tea, petty cash & day-to-day overheads",
    badge: "Overheads",
    shortcut: "F9",
    roles: ["store-owner"],
    color: "bg-rose-50 text-rose-700 border-rose-200 group-hover:border-rose-500",
  },
  {
    name: "Reports & Financial P&L",
    shortName: "Reports",
    href: "/reports",
    icon: BarChart3,
    category: "accounts",
    description: "Profit margin analytics, top-selling medicines & GST tax summaries",
    badge: "Analytics",
    shortcut: "F10",
    roles: ["store-owner"],
    color: "bg-indigo-50 text-indigo-700 border-indigo-200 group-hover:border-indigo-500",
  },
  {
    name: "Staff User Accounts",
    shortName: "Staff",
    href: "/users",
    icon: UserCog,
    category: "accounts",
    description: "Manage cashier & pharmacist team access, permissions & logins",
    badge: "Team",
    shortcut: "F11",
    roles: ["store-owner"],
    color: "bg-sky-50 text-sky-700 border-sky-200 group-hover:border-sky-500",
  },
  {
    name: "Pharmacy Store Settings",
    shortName: "Settings",
    href: "/settings",
    icon: Settings,
    category: "accounts",
    description: "Store name, GSTIN, DL number, thermal printer setup & license status",
    badge: "Config",
    shortcut: "F12",
    roles: ["store-owner"],
    color: "bg-slate-100 text-slate-700 border-slate-200 group-hover:border-slate-500",
  },
  {
    name: "AI Prescription & Safety Tools",
    shortName: "AI Tools",
    href: "/ai-tools",
    icon: Sparkles,
    category: "accounts",
    description: "AI handwritten prescription reader, dosage advisor & drug interaction checker",
    badge: "AI Powered",
    shortcut: "AI",
    roles: ["store-owner", "accountant"],
    color: "bg-purple-50 text-purple-700 border-purple-200 group-hover:border-purple-500",
  },
];

export const SMART_DESK_ADMIN_OPTIONS: SmartDeskOption[] = [
  {
    name: "Admin Overview",
    shortName: "Overview",
    href: "/super-admin",
    icon: ShieldCheck,
    category: "admin",
    description: "Platform high-level store stats, active installations & network revenue",
    badge: "Admin",
    roles: ["super-admin"],
    color: "bg-emerald-50 text-emerald-700 border-emerald-200 group-hover:border-emerald-500",
  },
  {
    name: "Licensed Stores",
    shortName: "Stores",
    href: "/super-admin/stores",
    icon: Building2,
    category: "admin",
    description: "Generate WhatsApp activation keys & manage pharmacy licenses",
    badge: "Stores",
    roles: ["super-admin"],
    color: "bg-blue-50 text-blue-700 border-blue-200 group-hover:border-blue-500",
  },
  {
    name: "Platform Ledger",
    shortName: "Ledger",
    href: "/super-admin/ledger",
    icon: BookText,
    category: "admin",
    description: "Global license collection accounting & fee records",
    badge: "Finance",
    roles: ["super-admin"],
    color: "bg-violet-50 text-violet-700 border-violet-200 group-hover:border-violet-500",
  },
  {
    name: "Pricing Plans",
    shortName: "Plans",
    href: "/super-admin/plans",
    icon: CreditCard,
    category: "admin",
    description: "Subscription tier configurations, validity & plan pricing",
    badge: "Pricing",
    roles: ["super-admin"],
    color: "bg-amber-50 text-amber-700 border-amber-200 group-hover:border-amber-500",
  },
  {
    name: "Broadcast SMS Hub",
    shortName: "Broadcast",
    href: "/super-admin/sms",
    icon: MessageSquare,
    category: "admin",
    description: "Send WhatsApp & SMS broadcast updates to licensed stores",
    badge: "Messaging",
    roles: ["super-admin"],
    color: "bg-cyan-50 text-cyan-700 border-cyan-200 group-hover:border-cyan-500",
  },
  {
    name: "System Configuration",
    shortName: "System Config",
    href: "/super-admin/config",
    icon: Globe,
    category: "admin",
    description: "Global master settings, backup preferences & maintenance modes",
    badge: "System",
    roles: ["super-admin"],
    color: "bg-slate-100 text-slate-700 border-slate-200 group-hover:border-slate-500",
  },
];

/**
 * Slide-out Smart Desk App Launcher (accessible from anywhere)
 */
function SmartDeskLauncherContent({
  isSuperAdminRoute,
  onClose,
}: {
  isSuperAdminRoute: boolean;
  onClose: () => void;
}) {
  const pathname = usePathname();
  const { profile, isDemo, isSuperAdmin } = useSession();
  const userRole = profile?.role || "accountant";
  const [deskSearch, setDeskSearch] = useState("");

  const rawOptions = isSuperAdminRoute
    ? SMART_DESK_ADMIN_OPTIONS
    : SMART_DESK_STORE_OPTIONS.filter((item) => item.roles.includes(userRole));

  const filteredOptions = useMemo(() => {
    if (!deskSearch.trim()) return rawOptions;
    const q = deskSearch.toLowerCase();
    return rawOptions.filter(
      (opt) =>
        opt.name.toLowerCase().includes(q) ||
        opt.shortName.toLowerCase().includes(q) ||
        opt.description.toLowerCase().includes(q)
    );
  }, [rawOptions, deskSearch]);

  return (
    <div className="flex flex-col h-full bg-card text-foreground">
      <div className="px-5 py-4 border-b border-border bg-muted/40">
        <div className="flex items-center justify-between gap-3 mb-3">
          <div className="flex items-center gap-2">
            <div className="h-8 w-8 rounded bg-primary text-primary-foreground flex items-center justify-center">
              <LayoutGrid className="h-4 w-4" />
            </div>
            <div>
              <h2 className="font-headline text-base font-semibold text-foreground tracking-tight">
                Smart Desk
              </h2>
              <p className="text-[11px] text-muted-foreground">
                All store modules with 1-click access
              </p>
            </div>
          </div>
          <Link
            href="/"
            onClick={onClose}
            className="text-xs font-semibold text-primary hover:underline underline-offset-2 flex items-center gap-1"
          >
            <Home className="h-3.5 w-3.5" /> Desk Home
          </Link>
        </div>

        <div className="relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
          <input
            type="text"
            placeholder="Search option (e.g. Bill, Medicine, Ledger)..."
            value={deskSearch}
            onChange={(e) => setDeskSearch(e.target.value)}
            className="w-full h-9 pl-9 pr-3 text-xs bg-background border border-border rounded focus:outline-none focus:border-primary"
          />
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-4 space-y-2">
        <div className="grid grid-cols-2 gap-2.5">
          {filteredOptions.map((opt) => {
            const isActive = pathname === opt.href;
            const isLocked = isDemo && DEMO_RESTRICTED_ROUTES.includes(opt.href);
            const Icon = opt.icon;

            return (
              <Link
                key={opt.href}
                href={opt.href}
                onClick={onClose}
                className={cn(
                  "group relative p-3 rounded border text-left transition-all flex flex-col justify-between gap-2 hover:shadow-xs",
                  isActive
                    ? "border-primary bg-primary/5 ring-1 ring-primary"
                    : "border-border bg-card hover:bg-muted/40",
                  isLocked && "opacity-75"
                )}
              >
                <div className="flex items-center justify-between">
                  <div
                    className={cn(
                      "h-9 w-9 rounded flex items-center justify-center border transition-colors",
                      opt.color
                    )}
                  >
                    <Icon className="h-4 w-4" />
                  </div>
                  {isLocked ? (
                    <span className="flex items-center gap-1 text-[10px] font-medium text-amber-700 bg-amber-50 px-1.5 py-0.5 rounded border border-amber-200">
                      <Lock className="h-3 w-3" /> Locked
                    </span>
                  ) : opt.shortcut ? (
                    <span className="text-[10px] text-muted-foreground font-mono bg-muted/70 px-1 py-0.5 rounded border border-border/80">
                      {opt.shortcut}
                    </span>
                  ) : (
                    <span className="text-[10px] text-muted-foreground font-mono">
                      {opt.badge}
                    </span>
                  )}
                </div>

                <div>
                  <h4 className="text-xs font-semibold text-foreground group-hover:text-primary transition-colors leading-tight">
                    {opt.name}
                  </h4>
                  <p className="text-[10px] text-muted-foreground line-clamp-1 mt-0.5">
                    {opt.description}
                  </p>
                </div>
              </Link>
            );
          })}
        </div>

        {isSuperAdmin && !isSuperAdminRoute && (
          <div className="pt-3 mt-3 border-t border-border">
            <Link
              href="/super-admin"
              onClick={onClose}
              className="flex items-center justify-between p-3 rounded border border-primary/30 bg-primary/5 hover:bg-primary/10 transition-colors"
            >
              <div className="flex items-center gap-2.5">
                <div className="h-8 w-8 rounded bg-primary text-primary-foreground flex items-center justify-center">
                  <ShieldCheck className="h-4 w-4" />
                </div>
                <div>
                  <div className="text-xs font-semibold text-primary">Super Admin Desk</div>
                  <div className="text-[10px] text-muted-foreground">Manage Platform & Stores</div>
                </div>
              </div>
              <ArrowLeftRight className="h-4 w-4 text-primary" />
            </Link>
          </div>
        )}
      </div>

      <div className="p-3 border-t border-border bg-muted/20 text-center">
        <p className="text-[11px] text-muted-foreground">
          Support:{" "}
          <a
            href="mailto:patelmunaf90@gmail.com"
            className="text-primary underline underline-offset-2"
          >
            patelmunaf90@gmail.com
          </a>
        </p>
      </div>
    </div>
  );
}

/**
 * Smart Desk Header (Zero Menubar!)
 * No horizontal menu links or dropdown menus!
 * Features:
 * - Brand logo & Store Name
 * - High-visibility "← Smart Desk" return button on sub-pages
 * - Live system clock
 * - Smart Desk drawer trigger for 1-click access
 * - Sign Out action
 */
export function Sidebar() {
  const pathname = usePathname();
  const router = useRouter();
  const auth = useAuth();
  const {
    storeId,
    storeData,
    isSuperAdmin,
    isDemo,
    exitDemoMode,
    adminOverrideStoreId,
    setAdminOverrideStoreId,
    profile,
  } = useSession();

  const [mounted, setMounted] = useState(false);
  const [launcherOpen, setLauncherOpen] = useState(false);
  const [timeStr, setTimeStr] = useState<string>("");
  const [isFullscreen, setIsFullscreen] = useState(false);
  const { toast } = useToast();

  useEffect(() => {
    setMounted(true);
    const updateTime = () => {
      const now = new Date();
      setTimeStr(
        now.toLocaleDateString("en-US", {
          day: "numeric",
          month: "short",
          hour: "2-digit",
          minute: "2-digit",
        })
      );
    };
    updateTime();
    const interval = setInterval(updateTime, 30000);
    return () => clearInterval(interval);
  }, []);

  useEffect(() => {
    const syncFullscreen = () => {
      const doc = document as Document & { webkitFullscreenElement?: Element | null };
      setIsFullscreen(Boolean(doc.fullscreenElement || doc.webkitFullscreenElement));
    };
    syncFullscreen();
    document.addEventListener("fullscreenchange", syncFullscreen);
    document.addEventListener("webkitfullscreenchange", syncFullscreen);
    return () => {
      document.removeEventListener("fullscreenchange", syncFullscreen);
      document.removeEventListener("webkitfullscreenchange", syncFullscreen);
    };
  }, []);

  const toggleFullscreen = useCallback(async () => {
    const doc = document as Document & {
      webkitFullscreenElement?: Element | null;
      webkitExitFullscreen?: () => Promise<void> | void;
    };
    const root = document.documentElement as HTMLElement & {
      webkitRequestFullscreen?: () => Promise<void> | void;
    };

    try {
      if (doc.fullscreenElement || doc.webkitFullscreenElement) {
        if (doc.exitFullscreen) {
          await doc.exitFullscreen();
        } else if (doc.webkitExitFullscreen) {
          await doc.webkitExitFullscreen();
        }
      } else if (root.requestFullscreen) {
        await root.requestFullscreen();
      } else if (root.webkitRequestFullscreen) {
        await root.webkitRequestFullscreen();
      } else {
        toast({
          title: "Fullscreen Not Supported",
          description: "Use your browser's F11 key to run in full screen.",
          variant: "destructive",
        });
      }
    } catch {
      toast({
        title: "Fullscreen Blocked",
        description: "Open the app in a new tab or press F11 for full screen mode.",
        variant: "destructive",
      });
    }
  }, [toast]);

  // Global POS Keyboard Shortcuts
  const handleKeyDown = useCallback(
    (e: KeyboardEvent) => {
      // Don't intercept when user is typing in an input/textarea
      const tag = (e.target as HTMLElement)?.tagName?.toLowerCase();
      if (tag === "input" || tag === "textarea" || tag === "select") {
        return;
      }

      if (e.key === "Escape" && pathname !== "/" && !document.fullscreenElement) {
        e.preventDefault();
        router.push("/");
      } else if (e.key === "F2") {
        e.preventDefault();
        router.push("/billing");
      } else if (e.key === "F3") {
        e.preventDefault();
        router.push("/sales-history");
      } else if (e.key === "F4") {
        e.preventDefault();
        router.push("/medicines");
      } else if (e.key === "F5") {
        e.preventDefault();
        router.push("/purchases");
      } else if (e.key === "F7") {
        e.preventDefault();
        router.push("/customers");
      } else if (e.key === "F8") {
        e.preventDefault();
        router.push("/suppliers");
      } else if (e.key === "F9") {
        e.preventDefault();
        router.push("/expenses");
      } else if (e.key === "F10") {
        e.preventDefault();
        router.push("/reports");
      }
    },
    [router, pathname]
  );

  useEffect(() => {
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [handleKeyDown]);

  const isSuperAdminRoute = pathname.startsWith("/super-admin");
  const isHomeDesk = pathname === "/" || (isSuperAdminRoute && pathname === "/super-admin");

  // Determine current page name for clean breadcrumb
  const currentPageTitle = useMemo(() => {
    if (isHomeDesk) return null;
    const storeMatch = SMART_DESK_STORE_OPTIONS.find((o) => o.href === pathname);
    if (storeMatch) return storeMatch.name;
    const adminMatch = SMART_DESK_ADMIN_OPTIONS.find((o) => o.href === pathname);
    if (adminMatch) return adminMatch.name;
    return pathname.replace(/^\//, "").replace(/-/g, " ").toUpperCase();
  }, [pathname, isHomeDesk]);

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
    if (typeof window !== "undefined") {
      localStorage.removeItem("sm_active_store_id");
      localStorage.removeItem("sm_admin_store_override");
    }
    await signOut(auth);
    window.location.href = "/login";
  };

  const handleExitOverride = () => {
    setAdminOverrideStoreId(null);
    router.push("/super-admin/stores");
  };

  let brandTitle = "Smart Medical";
  if (isSuperAdminRoute) {
    brandTitle = "Platform Admin";
  } else if (storeData?.name) {
    brandTitle = storeData.name;
  } else if (storeId) {
    brandTitle = `Store ${storeId}`;
  }

  if (!mounted) {
    return (
      <div data-classic-topbar="true" className="w-full shrink-0 bg-primary h-14" />
    );
  }

  return (
    <div data-classic-topbar="true" className="w-full shrink-0 sticky top-0 z-40 no-print">
      <header className="w-full h-14 bg-primary text-primary-foreground border-b border-primary/80 shadow-xs">
        <div className="w-full h-full px-3 sm:px-4 md:px-5 flex items-center justify-between gap-3">
          {/* Left Zone: Store Identity & Breadcrumbs (NO MENUBAR!) */}
          <div className="flex items-center gap-2 sm:gap-3 min-w-0">
            {/* If on a sub-page, show high-visibility Return to Smart Desk button */}
            {!isHomeDesk ? (
              <Button
                asChild
                size="sm"
                className="h-8 px-2.5 sm:px-3 text-xs font-semibold gap-1.5 bg-white text-primary hover:bg-white/90 hover:text-primary shadow-xs shrink-0"
              >
                <Link href={isSuperAdminRoute ? "/super-admin" : "/"} title="Back to Smart Desk (Esc)">
                  <LayoutGrid className="h-4 w-4" />
                  <span className="hidden sm:inline">Smart Desk</span>
                  <span className="sm:hidden">Desk</span>
                  <kbd className="hidden lg:inline text-[9px] font-mono opacity-60 bg-primary/10 px-1 rounded ml-0.5">
                    Esc
                  </kbd>
                </Link>
              </Button>
            ) : (
              <div className="flex items-center gap-2 shrink-0">
                <span className="h-7 w-7 rounded border border-white/25 bg-white/10 flex items-center justify-center shrink-0 overflow-hidden">
                  {storeData?.logoUrl && !isSuperAdminRoute ? (
                    <img src={storeData.logoUrl} alt="Logo" className="h-full w-full object-contain p-0.5" />
                  ) : (
                    <Pill className="h-4 w-4 text-white" />
                  )}
                </span>
              </div>
            )}

            {/* Title & Context */}
            <div className="flex items-center gap-2 min-w-0">
              <Link
                href={isSuperAdminRoute ? "/super-admin" : "/"}
                className="font-headline text-[14px] sm:text-[15px] font-semibold text-white tracking-tight truncate hover:opacity-90 transition-opacity"
              >
                {brandTitle}
              </Link>

              {currentPageTitle && (
                <>
                  <span className="text-white/40 text-xs hidden sm:inline">/</span>
                  <span className="text-xs font-medium text-white/90 truncate hidden sm:inline">
                    {currentPageTitle}
                  </span>
                </>
              )}
            </div>
          </div>

          {/* Right Zone: System Clock, Smart Desk Drawer & Sign Out */}
          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            {/* Live Terminal Clock */}
            {timeStr && (
              <div className="hidden md:flex items-center gap-1.5 text-xs text-white/80 font-mono tabular-nums px-2.5 py-1 rounded bg-white/10 border border-white/15">
                <Clock className="h-3.5 w-3.5 text-white/70" />
                <span>{timeStr}</span>
              </div>
            )}

            {/* Full Screen Toggle Button */}
            <Button
              variant="ghost"
              size="sm"
              onClick={toggleFullscreen}
              className="h-8 px-2.5 text-xs font-medium gap-1.5 text-white border border-white/20 hover:bg-white/15 hover:text-white whitespace-nowrap"
              title={isFullscreen ? "Exit Full Screen" : "Full Screen Mode"}
              aria-label={isFullscreen ? "Exit Full Screen" : "Enter Full Screen"}
            >
              {isFullscreen ? (
                <Minimize2 className="h-3.5 w-3.5" />
              ) : (
                <Maximize2 className="h-3.5 w-3.5" />
              )}
              <span className="hidden sm:inline">
                {isFullscreen ? "Exit Full" : "Full Screen"}
              </span>
            </Button>

            {/* All Modules Launcher Drawer Button */}
            <Sheet open={launcherOpen} onOpenChange={setLauncherOpen}>
              <SheetTrigger asChild>
                <Button
                  variant="ghost"
                  size="sm"
                  className="h-8 px-2.5 text-xs font-medium gap-1.5 text-white border border-white/20 hover:bg-white/15 hover:text-white"
                  title="Open Smart Desk Palette"
                >
                  <LayoutGrid className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">Modules</span>
                </Button>
              </SheetTrigger>
              <SheetContent side="right" className="p-0 w-80 sm:w-96 border-l border-border">
                <SheetHeader className="sr-only">
                  <SheetTitle>Smart Desk Launcher</SheetTitle>
                </SheetHeader>
                <SmartDeskLauncherContent
                  isSuperAdminRoute={isSuperAdminRoute}
                  onClose={() => setLauncherOpen(false)}
                />
              </SheetContent>
            </Sheet>

            {/* Sign Out / Exit Demo */}
            <Button
              variant="ghost"
              size="sm"
              onClick={handleLogout}
              className="h-8 px-2.5 text-xs font-medium gap-1.5 text-white border border-white/25 bg-white/10 hover:bg-white/20 hover:text-white whitespace-nowrap"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">{isDemo ? "Exit Demo" : "Sign Out"}</span>
            </Button>
          </div>
        </div>
      </header>

      {/* Demo Notice Strip */}
      {isDemo && (
        <div className="w-full bg-amber-50 border-b border-amber-200">
          <div className="w-full px-3 sm:px-4 md:px-5 py-1.5 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-amber-900 text-xs font-medium min-w-0">
              <ShieldAlert className="h-3.5 w-3.5 shrink-0 text-amber-700" />
              <span className="truncate">
                Demo Mode (Read-Only) — Saving, deleting, printing &amp; settings are locked.
              </span>
            </div>
            <Button asChild size="sm" className="h-7 px-3 text-xs font-medium shrink-0">
              <Link href="/activate">Activate License</Link>
            </Button>
          </div>
        </div>
      )}

      {adminOverrideStoreId && !isSuperAdminRoute && (
        <div className="w-full bg-amber-50 border-b border-amber-200">
          <div className="w-full px-3 sm:px-4 md:px-5 py-1.5 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-amber-900 text-xs font-medium min-w-0">
              <ShieldAlert className="h-3.5 w-3.5 shrink-0 text-amber-700" />
              <span className="truncate">
                Super Admin Override Active — Viewing store {adminOverrideStoreId}
              </span>
            </div>
            <Button
              size="sm"
              variant="destructive"
              className="h-7 px-3 text-xs font-medium shrink-0 gap-1"
              onClick={handleExitOverride}
            >
              <ArrowLeft className="h-3 w-3" /> Exit Store
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}

/**
 * Clean Desktop Footer + Mobile Bottom Bar
 */
export function BottomNav() {
  const pathname = usePathname();
  const [mounted, setMounted] = useState(false);
  const [launcherOpen, setLauncherOpen] = useState(false);

  useEffect(() => setMounted(true), []);
  if (!mounted) return null;

  const isSuperAdminRoute = pathname.startsWith("/super-admin");

  return (
    <>
      <footer className="hidden md:block w-full border-t border-border bg-card no-print mt-auto">
        <div className="w-full px-3 sm:px-4 md:px-5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
          <span>Copyright © Global Software · Smart Medical Store Desk</span>
          <div className="flex items-center gap-4">
            <a
              href="https://global-software-solutions-website.ai.studio"
              target="_blank"
              rel="noopener noreferrer"
              className="hover:text-primary underline underline-offset-2"
            >
              Get Activation Key
            </a>
            <a
              href="mailto:patelmunaf90@gmail.com"
              className="text-primary hover:text-primary/80 underline underline-offset-2"
            >
              patelmunaf90@gmail.com
            </a>
          </div>
        </div>
      </footer>

      {/* Mobile Compact Bottom Navigation */}
      <nav className="md:hidden fixed bottom-0 left-0 right-0 h-14 bg-card border-t border-border z-50 px-2 no-print">
        <div className="flex justify-around items-center h-full max-w-lg mx-auto">
          <Link
            href="/"
            className={cn(
              "flex flex-col items-center justify-center gap-0.5 min-w-[56px] h-full transition-colors",
              pathname === "/" ? "text-primary font-semibold" : "text-muted-foreground"
            )}
          >
            <LayoutGrid className="h-5 w-5" />
            <span className="text-[10px] tracking-tight">Smart Desk</span>
          </Link>

          <Link
            href="/billing"
            className={cn(
              "flex flex-col items-center justify-center gap-0.5 min-w-[56px] h-full transition-colors",
              pathname === "/billing" ? "text-primary font-semibold" : "text-muted-foreground"
            )}
          >
            <Receipt className="h-5 w-5" />
            <span className="text-[10px] tracking-tight">New Bill</span>
          </Link>

          <Link
            href="/medicines"
            className={cn(
              "flex flex-col items-center justify-center gap-0.5 min-w-[56px] h-full transition-colors",
              pathname === "/medicines" ? "text-primary font-semibold" : "text-muted-foreground"
            )}
          >
            <Pill className="h-5 w-5" />
            <span className="text-[10px] tracking-tight">Medicines</span>
          </Link>

          <Link
            href="/sales-history"
            className={cn(
              "flex flex-col items-center justify-center gap-0.5 min-w-[56px] h-full transition-colors",
              pathname === "/sales-history" ? "text-primary font-semibold" : "text-muted-foreground"
            )}
          >
            <History className="h-5 w-5" />
            <span className="text-[10px] tracking-tight">Sales</span>
          </Link>

          <Sheet open={launcherOpen} onOpenChange={setLauncherOpen}>
            <SheetTrigger asChild>
              <button
                type="button"
                className="flex flex-col items-center justify-center gap-0.5 min-w-[56px] h-full text-muted-foreground"
              >
                <Menu className="h-5 w-5" />
                <span className="text-[10px] tracking-tight">Modules</span>
              </button>
            </SheetTrigger>
            <SheetContent side="right" className="p-0 w-80 border-l border-border">
              <SheetHeader className="sr-only">
                <SheetTitle>Smart Desk Launcher</SheetTitle>
              </SheetHeader>
              <SmartDeskLauncherContent
                isSuperAdminRoute={isSuperAdminRoute}
                onClose={() => setLauncherOpen(false)}
              />
            </SheetContent>
          </Sheet>
        </div>
      </nav>
    </>
  );
}
