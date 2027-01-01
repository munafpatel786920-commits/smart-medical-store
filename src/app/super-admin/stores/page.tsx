
"use client";

import { useState, useEffect, useCallback } from "react";
import { useRouter } from "next/navigation";
import { Sidebar, BottomNav } from "@/components/layout/Navbar";
import { 
  Card, 
  CardContent, 
  CardHeader, 
  CardTitle 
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
  Building2, 
  Search, 
  MoreVertical, 
  Loader2,
  Trash2,
  Plus,
  History,
  RefreshCw,
  ShieldCheck,
  Power,
  Eye,
  Fingerprint,
  Printer,
  KeyRound,
  MessageCircle,
  Copy,
  Check,
  CheckCircle2,
  Clock,
  Phone,
  ExternalLink
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { 
  Dialog, 
  DialogContent, 
  DialogHeader, 
  DialogTitle,
  DialogDescription,
  DialogFooter
} from "@/components/ui/dialog";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Label } from "@/components/ui/label";
import { 
  Select, 
  SelectContent, 
  SelectItem, 
  SelectTrigger, 
  SelectValue 
} from "@/components/ui/select";
import { 
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger
} from "@/components/ui/dropdown-menu";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { getFirebase, useSession } from "@/firebase";
import { 
  collection, 
  onSnapshot, 
  query, 
  doc, 
  updateDoc, 
  orderBy, 
  writeBatch, 
  serverTimestamp,
} from "firebase/firestore";
import { toast } from "@/hooks/use-toast";
import { cn } from "@/lib/utils";
import {
  generateActivationKey,
  normalizeWhatsAppNumber,
  buildActivationUrl,
  buildWhatsAppActivationMessage,
  buildWhatsAppUrl,
} from "@/lib/activation";

const DEFAULT_PLANS: any = {
  monthly: { name: "Monthly Plan", price: "500" },
  yearly: { name: "Yearly Plan", price: "5000" },
  lifetime: { name: "Lifetime Plan", price: "15000" }
};

const COUNTRY_PRESETS: Record<string, { currency: string; taxRate: number; label: string }> = {
  "India": { currency: "₹", taxRate: 18, label: "India (GST 18%)" },
  "USA": { currency: "$", taxRate: 8, label: "USA (Sales Tax 8%)" },
  "UK": { currency: "£", taxRate: 20, label: "UK (VAT 20%)" },
  "Canada": { currency: "$", taxRate: 13, label: "Canada (HST 13%)" },
  "UAE": { currency: "AED", taxRate: 5, label: "UAE (VAT 5%)" },
  "Saudi Arabia": { currency: "SAR", taxRate: 15, label: "Saudi Arabia (VAT 15%)" },
  "South Africa": { currency: "R", taxRate: 15, label: "South Africa (VAT 15%)" },
  "Zambia": { currency: "ZK", taxRate: 16, label: "Zambia (VAT 16%)" },
  "Other": { currency: "$", taxRate: 0, label: "Custom / Other" }
};

interface ActivationSharePayload {
  storeId: string;
  storeName: string;
  ownerName: string;
  whatsappDigits: string;
  whatsappDisplay: string;
  activationKey: string;
  planName: string;
  activationUrl: string;
  message: string;
}

export default function ManageStoresPage() {
  const router = useRouter();
  const { firestore } = getFirebase();
  const { isSuperAdmin, isLoadingSession, isAuthenticated, setAdminOverrideStoreId } = useSession();
  
  const [stores, setStores] = useState<any[]>([]);
  const [invoices, setInvoices] = useState<any[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [isDeleteOpen, setIsDeleteOpen] = useState(false);
  const [storeToDelete, setStoreToDelete] = useState<any>(null);
  const [sharePayload, setSharePayload] = useState<ActivationSharePayload | null>(null);
  const [copiedField, setCopiedField] = useState<string | null>(null);
  
  const [searchQuery, setSearchQuery] = useState("");
  const [availablePlans, setAvailablePlans] = useState<any>(DEFAULT_PLANS);

  const [formData, setFormData] = useState({
    name: "",
    ownerName: "",
    email: "",
    phone: "",
    address: "",
    status: "active" as "active" | "suspended",
    plan: "monthly",
    paymentMethod: "cash",
    country: "India",
    currency: "₹",
    taxRate: 18
  });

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
    if (!isSuperAdmin) return;

    const unsubStores = onSnapshot(
      collection(firestore, "stores"),
      (snapshot) => {
        setStores(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() })));
        setIsLoading(false);
      },
      (err) => {
        console.warn("Stores snapshot error:", err.message);
        setIsLoading(false);
      }
    );

    const unsubInvoices = onSnapshot(
      query(collection(firestore, "subscriptionInvoices"), orderBy("paymentDate", "desc")),
      (snapshot) => {
        setInvoices(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() })));
      },
      (err) => {
        console.warn("Invoices snapshot error:", err.message);
      }
    );

    const unsubPlans = onSnapshot(
      doc(firestore, "settings", "plans"),
      (snapshot) => {
        if (snapshot.exists()) setAvailablePlans(snapshot.data());
      },
      (err) => {
        console.warn("Plans snapshot error:", err.message);
      }
    );

    return () => {
      unsubStores();
      unsubInvoices();
      unsubPlans();
    };
  }, [firestore, isSuperAdmin]);

  const handleLoginToStore = (storeId: string) => {
    setAdminOverrideStoreId(storeId);
    toast({ title: "Context Switched", description: "Loading store dashboard..." });
    router.push("/");
  };

  const handleCountryChange = (country: string) => {
    const preset = COUNTRY_PRESETS[country];
    if (preset) {
      setFormData(prev => ({ ...prev, country, currency: preset.currency, taxRate: preset.taxRate }));
    }
  };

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

  const copyToClipboard = async (value: string, fieldKey: string, label: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedField(fieldKey);
      toast({ title: "Copied", description: `${label} copied to clipboard.` });
      setTimeout(() => setCopiedField(null), 1800);
    } catch {
      toast({ variant: "destructive", title: "Copy Failed", description: "Please copy the text manually." });
    }
  };

  const openShareDialogForStore = (store: any, overrideKey?: string) => {
    const key = overrideKey || store.activationKey;
    if (!key) {
      toast({
        variant: "destructive",
        title: "No Activation Key",
        description: "Generate a new activation key for this store first.",
      });
      return;
    }

    const phoneInfo = normalizeWhatsAppNumber(
      store.whatsappNumber || store.phone || "",
      store.country || "India"
    );
    const planInfo = availablePlans[store.planId] || DEFAULT_PLANS[store.planId] || { name: store.planId || "Standard Plan" };
    const activationUrl = buildActivationUrl(key, store.id);
    const message = buildWhatsAppActivationMessage({
      storeName: store.name,
      ownerName: store.ownerName || "",
      storeId: store.id,
      activationKey: key,
      planName: planInfo.name,
      activationUrl,
    });

    setSharePayload({
      storeId: store.id,
      storeName: store.name,
      ownerName: store.ownerName || store.name,
      whatsappDigits: phoneInfo.digits,
      whatsappDisplay: phoneInfo.display || store.phone || "Not set",
      activationKey: key,
      planName: planInfo.name,
      activationUrl,
      message,
    });
  };

  const handleAddStore = async () => {
    if (!formData.name.trim()) {
      toast({ variant: "destructive", title: "Store Name Required", description: "Please enter the medical store name." });
      return;
    }

    const phoneInfo = normalizeWhatsAppNumber(formData.phone, formData.country);
    if (!phoneInfo.isValid) {
      toast({
        variant: "destructive",
        title: "Valid WhatsApp Number Required",
        description: "Enter the customer's WhatsApp number so the activation key can be sent.",
      });
      return;
    }

    const rawEmail = formData.email.trim().toLowerCase();
    if (rawEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(rawEmail)) {
      toast({ variant: "destructive", title: "Invalid Email", description: "Enter a valid owner email or leave it blank." });
      return;
    }

    setIsSaving(true);
    
    try {
      const batch = writeBatch(firestore);
      
      const shortName = formData.name.replace(/[^a-zA-Z0-9]/g, '').slice(0, 4).toUpperCase() || "STR";
      const randomSuffix = Math.floor(1000 + Math.random() * 9000);
      const customStoreId = `${shortName}-${randomSuffix}`;
      const activationKey = generateActivationKey();
      const contactEmail = rawEmail || `${customStoreId.toLowerCase()}@smartmedical.local`;
      
      const storeRef = doc(firestore, "stores", customStoreId);
      const planData = availablePlans[formData.plan] || DEFAULT_PLANS[formData.plan];
      
      const storeData = {
        id: customStoreId,
        storeId: customStoreId,
        name: formData.name.toUpperCase().trim(),
        ownerName: (formData.ownerName || formData.name).trim(),
        email: contactEmail,
        phone: phoneInfo.display,
        whatsappNumber: phoneInfo.digits,
        address: (formData.address || "").trim(),
        status: formData.status,
        activationStatus: "pending",
        activationKey: activationKey,
        activatedAt: null,
        loginId: null,
        authEmail: null,
        ownerUid: null,
        planId: formData.plan,
        country: formData.country,
        currency: formData.currency,
        taxRate: formData.taxRate,
        createdAt: serverTimestamp()
      };

      batch.set(storeRef, storeData);

      // Dedicated activation key lookup doc (O(1) get by key, no public list)
      const keyRef = doc(firestore, "activationKeys", activationKey);
      batch.set(keyRef, {
        key: activationKey,
        storeId: customStoreId,
        storeName: storeData.name,
        ownerName: storeData.ownerName,
        whatsappNumber: phoneInfo.digits,
        email: rawEmail || "",
        planId: formData.plan,
        planName: planData.name,
        status: "pending",
        activatedByUid: null,
        activatedLoginId: null,
        activatedAt: null,
        createdAt: serverTimestamp(),
      });
      
      // Only create pending email invite if admin entered a real owner email
      if (rawEmail) {
        const inviteRef = doc(firestore, "invites", rawEmail);
        batch.set(inviteRef, {
          email: rawEmail,
          role: "store-owner",
          storeId: customStoreId,
          status: "pending",
          createdAt: serverTimestamp()
        });
      }

      // Calculate SaaS Revenue Invoice
      const planPrice = Number(planData.price) || 0;
      const taxRateValue = Number(formData.taxRate) || 0;
      const taxAmount = planPrice * (taxRateValue / 100);
      const totalAmountValue = planPrice + taxAmount;

      const invRef = doc(collection(firestore, "subscriptionInvoices"));
      batch.set(invRef, {
        invoiceId: `INV-SUB-${Date.now().toString().slice(-6)}`,
        storeId: customStoreId,
        storeName: storeData.name,
        planId: formData.plan,
        planName: planData.name,
        amount: planPrice,
        taxAmount: taxAmount,
        taxRate: taxRateValue,
        totalAmount: totalAmountValue,
        paymentDate: new Date().toISOString(),
        paymentMethod: formData.paymentMethod,
        currency: formData.currency,
        country: formData.country
      });

      await batch.commit();
      setIsDialogOpen(false);
      setFormData({ 
        name: "", ownerName: "", email: "", phone: "", address: "", 
        status: "active", plan: "monthly", paymentMethod: "cash", country: "India", currency: "₹", taxRate: 18
      });

      // Immediately open WhatsApp Activation Key dispatch dialog
      openShareDialogForStore(storeData, activationKey);

      toast({
        title: "Activation Key Generated",
        description: `Store ${customStoreId} created. Send the key to ${phoneInfo.display} on WhatsApp.`,
      });
    } catch (err: any) {
      toast({ variant: "destructive", title: "Creation Failed", description: err.message });
    } finally {
      setIsSaving(false);
    }
  };

  const handleRegenerateKey = async (store: any) => {
    setIsSaving(true);
    try {
      const batch = writeBatch(firestore);
      const newKey = generateActivationKey();
      const phoneInfo = normalizeWhatsAppNumber(
        store.whatsappNumber || store.phone || "",
        store.country || "India"
      );
      const planData = availablePlans[store.planId] || DEFAULT_PLANS[store.planId] || { name: store.planId || "Standard Plan" };

      // Revoke old pending key if present
      if (store.activationKey) {
        const oldKeyRef = doc(firestore, "activationKeys", store.activationKey);
        batch.set(oldKeyRef, { status: "revoked" }, { merge: true });
      }

      // Create new activation key doc
      const newKeyRef = doc(firestore, "activationKeys", newKey);
      batch.set(newKeyRef, {
        key: newKey,
        storeId: store.id,
        storeName: store.name,
        ownerName: store.ownerName || store.name,
        whatsappNumber: phoneInfo.digits,
        email: store.email || "",
        planId: store.planId || "monthly",
        planName: planData.name,
        status: "pending",
        activatedByUid: null,
        activatedLoginId: null,
        activatedAt: null,
        createdAt: serverTimestamp(),
      });

      // Reset store activation status to pending with the new key
      batch.update(doc(firestore, "stores", store.id), {
        activationKey: newKey,
        activationStatus: "pending",
        activatedAt: null,
      });

      await batch.commit();
      openShareDialogForStore({ ...store, activationKey: newKey }, newKey);
      toast({
        title: "New Activation Key Generated",
        description: `Send the new key to ${store.name} on WhatsApp.`,
      });
    } catch (err: any) {
      toast({ variant: "destructive", title: "Failed to Regenerate", description: err.message });
    } finally {
      setIsSaving(false);
    }
  };

  const filteredStores = stores.filter(s => 
    (s.name || "").toLowerCase().includes(searchQuery.toLowerCase()) ||
    (s.email || "").toLowerCase().includes(searchQuery.toLowerCase()) ||
    (s.id || "").toLowerCase().includes(searchQuery.toLowerCase()) ||
    (s.phone || "").toLowerCase().includes(searchQuery.toLowerCase()) ||
    (s.activationKey || "").toLowerCase().includes(searchQuery.toLowerCase())
  );

  const normalizedPreview = normalizeWhatsAppNumber(formData.phone, formData.country);

  return (
    <div className="flex flex-col min-h-screen bg-background text-foreground">
      <Sidebar />
      <main className="flex-1 p-4 md:p-8 pb-24 md:pb-8">
        <header className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-8">
          <div>
            <div className="flex items-center gap-2 text-primary mb-1">
              <ShieldCheck className="h-4 w-4" />
              <span className="text-[10px] font-black uppercase tracking-widest">Platform Administration</span>
            </div>
            <h1 className="text-3xl font-black tracking-tight uppercase">License Management</h1>
            <p className="text-muted-foreground">Authorize, monitor, and manage medical store installations.</p>
          </div>
          <Button onClick={() => setIsDialogOpen(true)} className="h-12 px-8 font-black shadow-xl gap-2 rounded-xl">
            <Plus className="h-5 w-5" /> Register New Store
          </Button>
        </header>

        <Tabs defaultValue="stores" className="space-y-6">
          <TabsList className="bg-muted p-1 h-12 rounded-xl border">
            <TabsTrigger value="stores" className="h-10 px-8 gap-2 rounded-lg"><Building2 className="h-4 w-4" /> Licensed Stores</TabsTrigger>
            <TabsTrigger value="invoices" className="h-10 px-8 gap-2 rounded-lg"><History className="h-4 w-4" /> Subscription Logs</TabsTrigger>
          </TabsList>

          <TabsContent value="stores" className="space-y-6">
            <Card className="shadow-sm border-none overflow-hidden">
              <div className="p-4 border-b bg-muted/20 flex flex-col md:flex-row gap-4 items-center justify-between">
                <div className="relative w-full md:w-96">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                  <Input placeholder="Search by name, ID or email..." className="pl-10 h-10" value={searchQuery} onChange={e => setSearchQuery(e.target.value)} />
                </div>
                <div className="flex items-center gap-2 text-[10px] font-black text-muted-foreground uppercase">
                  <RefreshCw className={cn("h-3 w-3", (isLoading || isSaving) && "animate-spin")} />
                  {isLoading ? "Fetching..." : `${filteredStores.length} Active Licenses`}
                </div>
              </div>
              <Table>
                <TableHeader className="bg-muted/10">
                  <TableRow>
                    <TableHead className="pl-6 font-black text-[10px] uppercase">Store Identity</TableHead>
                    <TableHead className="font-black text-[10px] uppercase">Access ID / Login</TableHead>
                    <TableHead className="font-black text-[10px] uppercase">Activation Key</TableHead>
                    <TableHead className="font-black text-[10px] uppercase">Status</TableHead>
                    <TableHead className="text-right pr-6 font-black text-[10px] uppercase">Management</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {isLoading ? (
                    [1,2,3].map(i => <TableRow key={i}><TableCell colSpan={5}><div className="h-16 w-full bg-muted/20 animate-pulse" /></TableCell></TableRow>)
                  ) : filteredStores.length === 0 ? (
                    <TableRow><TableCell colSpan={5} className="h-32 text-center text-muted-foreground italic">No licensed stores found.</TableCell></TableRow>
                  ) : filteredStores.map(s => {
                    const isActivated = s.activationStatus === "activated";
                    const isPending = s.activationStatus === "pending";
                    const phoneDisplay = s.phone || (s.whatsappNumber ? `+${s.whatsappNumber}` : "");
                    return (
                    <TableRow key={s.id} className="hover:bg-muted/5 transition-colors h-20">
                      <TableCell className="pl-6">
                        <div className="flex flex-col">
                          <span className="font-black text-base text-primary uppercase leading-tight">{s.name}</span>
                          {phoneDisplay && (
                            <span className="text-xs text-foreground/80 font-semibold flex items-center gap-1 mt-0.5">
                              <Phone className="h-3 w-3 text-green-600" /> {phoneDisplay}
                            </span>
                          )}
                          <span className="text-[11px] text-muted-foreground font-medium">{s.email}</span>
                        </div>
                      </TableCell>
                      <TableCell>
                        <div className="flex flex-col gap-1">
                          <div className="flex items-center gap-1.5 bg-primary/5 px-2.5 py-1 rounded-lg border border-primary/10 w-fit">
                            <Fingerprint className="h-3.5 w-3.5 text-primary" />
                            <span className="font-black text-xs text-primary font-mono">{s.id}</span>
                          </div>
                          {s.loginId && (
                            <span className="text-[10px] font-bold text-muted-foreground">
                              Login ID: <span className="font-mono text-foreground">{s.loginId}</span>
                            </span>
                          )}
                        </div>
                      </TableCell>
                      <TableCell>
                        {s.activationKey ? (
                          <div className="flex items-center gap-1.5">
                            <div className="flex items-center gap-1.5 bg-muted/50 px-2.5 py-1 rounded-lg border w-fit">
                              <KeyRound className={cn("h-3.5 w-3.5", isActivated ? "text-green-600" : "text-amber-600")} />
                              <span className="font-mono font-bold text-xs tracking-wider">{s.activationKey}</span>
                            </div>
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              className="h-7 w-7"
                              title="Copy Activation Key"
                              onClick={() => copyToClipboard(s.activationKey, `key-${s.id}`, "Activation Key")}
                            >
                              {copiedField === `key-${s.id}` ? <Check className="h-3.5 w-3.5 text-green-600" /> : <Copy className="h-3.5 w-3.5" />}
                            </Button>
                            {isPending && (
                              <Button
                                type="button"
                                variant="ghost"
                                size="icon"
                                className="h-7 w-7 text-green-600 hover:bg-green-50"
                                title="Send Key on WhatsApp"
                                onClick={() => openShareDialogForStore(s)}
                              >
                                <MessageCircle className="h-4 w-4" />
                              </Button>
                            )}
                          </div>
                        ) : (
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            className="h-7 text-[10px] font-bold gap-1"
                            disabled={isSaving}
                            onClick={() => handleRegenerateKey(s)}
                          >
                            <KeyRound className="h-3 w-3" /> Generate Key
                          </Button>
                        )}
                      </TableCell>
                      <TableCell>
                        <div className="flex flex-col gap-1 items-start">
                          <Badge variant={s.status === 'active' ? 'secondary' : 'destructive'} className="text-[9px] font-black uppercase px-2">
                            {s.status}
                          </Badge>
                          {isActivated ? (
                            <Badge className="bg-green-600 hover:bg-green-600 text-[9px] font-black uppercase px-2 gap-1">
                              <CheckCircle2 className="h-2.5 w-2.5" /> Activated
                            </Badge>
                          ) : isPending ? (
                            <Badge className="bg-amber-500 hover:bg-amber-500 text-white text-[9px] font-black uppercase px-2 gap-1">
                              <Clock className="h-2.5 w-2.5" /> Key Pending
                            </Badge>
                          ) : (
                            <Badge variant="outline" className="text-[9px] font-bold uppercase px-2">
                              Direct Setup
                            </Badge>
                          )}
                        </div>
                      </TableCell>
                      <TableCell className="text-right pr-6">
                        <div className="flex items-center justify-end gap-2">
                          <Button 
                            variant="outline" 
                            size="sm" 
                            className="gap-2 font-bold border-primary/20 text-primary hover:bg-primary hover:text-white"
                            onClick={() => handleLoginToStore(s.id)}
                          >
                            <Eye className="h-4 w-4" /> Enter Store
                          </Button>
                          <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                              <Button variant="ghost" size="icon" className="border h-8 w-8" disabled={isSaving}>
                                <MoreVertical className="h-4 w-4" />
                              </Button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end" className="w-60 rounded-xl shadow-2xl border-none">
                              {s.activationKey && (
                                <DropdownMenuItem onSelect={() => openShareDialogForStore(s)} className="gap-2 h-10 font-bold text-green-700">
                                  <MessageCircle className="h-4 w-4 text-green-600" /> Send Key on WhatsApp
                                </DropdownMenuItem>
                              )}
                              <DropdownMenuItem onSelect={() => handleRegenerateKey(s)} className="gap-2 h-10 font-bold">
                                <KeyRound className="h-4 w-4 text-primary" /> {s.activationKey ? "Regenerate Activation Key" : "Generate Activation Key"}
                              </DropdownMenuItem>
                              <DropdownMenuSeparator />
                              <DropdownMenuItem onSelect={() => {
                                const newStatus = s.status === 'active' ? 'suspended' : 'active';
                                updateDoc(doc(firestore, "stores", s.id), { status: newStatus });
                              }} className="gap-2 h-10 font-bold">
                                <Power className="h-4 w-4 text-amber-500" /> Toggle Status
                              </DropdownMenuItem>
                              <DropdownMenuItem onSelect={() => { setStoreToDelete(s); setIsDeleteOpen(true); }} className="text-destructive gap-2 h-10 font-bold hover:bg-destructive/5">
                                <Trash2 className="h-4 w-4" /> Permanent Delete
                              </DropdownMenuItem>
                            </DropdownMenuContent>
                          </DropdownMenu>
                        </div>
                      </TableCell>
                    </TableRow>
                  );})}
                </TableBody>
              </Table>
            </Card>
          </TabsContent>

          <TabsContent value="invoices" className="space-y-6">
            <Card className="shadow-sm border-none overflow-hidden">
              <Table>
                <TableHeader className="bg-muted/10">
                  <TableRow>
                    <TableHead className="pl-6 font-bold text-xs uppercase">Invoice & Date</TableHead>
                    <TableHead className="font-bold text-xs uppercase">Store / Plan</TableHead>
                    <TableHead className="text-right font-bold text-xs uppercase">Total Paid</TableHead>
                    <TableHead className="text-right pr-6 font-bold text-xs uppercase">Action</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {invoices.length === 0 ? (
                    <TableRow><TableCell colSpan={4} className="h-32 text-center text-muted-foreground">No subscription payments found.</TableCell></TableRow>
                  ) : invoices.map(inv => (
                    <TableRow key={inv.id} className="h-16">
                      <TableCell className="pl-6">
                        <div className="flex flex-col">
                          <span className="font-bold text-xs">{inv.invoiceId}</span>
                          <span className="text-[10px] text-muted-foreground">{new Date(inv.paymentDate).toLocaleDateString()}</span>
                        </div>
                      </TableCell>
                      <TableCell>
                        <div className="flex flex-col">
                          <span className="font-black uppercase text-primary text-xs">{inv.storeName}</span>
                          <Badge variant="secondary" className="w-fit text-[8px] h-4 mt-1">{inv.planName}</Badge>
                        </div>
                      </TableCell>
                      <TableCell className="text-right font-black text-sm">
                        {inv.currency}{Number(inv.totalAmount).toLocaleString()}
                      </TableCell>
                      <TableCell className="text-right pr-6">
                        <Button variant="ghost" size="icon" className="h-8 w-8 text-primary" onClick={() => handlePrintInvoice(inv)}>
                          <Printer className="h-4 w-4" />
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </Card>
          </TabsContent>
        </Tabs>

        {/* Register Dialog */}
        <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
          <DialogContent className="max-w-2xl">
            <DialogHeader>
              <DialogTitle className="text-2xl font-black uppercase flex items-center gap-2">
                <KeyRound className="h-6 w-6 text-primary" /> Grant Store Access
              </DialogTitle>
              <DialogDescription>
                An Activation Key will be generated automatically to send to the customer&apos;s WhatsApp. The customer will set their own Login ID &amp; Password during activation.
              </DialogDescription>
            </DialogHeader>
            <div className="grid gap-5 py-4 md:grid-cols-2">
              <div className="space-y-2">
                <Label className="text-xs font-bold uppercase">Store Name*</Label>
                <Input placeholder="e.g. LIFELINE PHARMA" value={formData.name} onChange={e => setFormData({...formData, name: e.target.value})} />
              </div>
              <div className="space-y-2">
                <Label className="text-xs font-bold uppercase">Owner Name</Label>
                <Input placeholder="e.g. Ramesh Patel" value={formData.ownerName} onChange={e => setFormData({...formData, ownerName: e.target.value})} />
              </div>
              <div className="space-y-2">
                <Label className="text-xs font-bold uppercase flex items-center gap-1.5">
                  <MessageCircle className="h-3.5 w-3.5 text-green-600" /> Customer WhatsApp No*
                </Label>
                <Input
                  type="tel"
                  placeholder={formData.country === "India" ? "e.g. 9876543210" : "+1 555 123 4567"}
                  value={formData.phone}
                  onChange={e => setFormData({...formData, phone: e.target.value})}
                />
                {formData.phone.trim() && (
                  <p className={cn("text-[10px] font-bold", normalizedPreview.isValid ? "text-green-600" : "text-destructive")}>
                    {normalizedPreview.isValid ? `WhatsApp: ${normalizedPreview.display}` : "Enter a valid 10–15 digit WhatsApp number"}
                  </p>
                )}
              </div>
              <div className="space-y-2">
                <Label className="text-xs font-bold uppercase">Owner Email (Optional)</Label>
                <Input type="email" placeholder="owner@email.com" value={formData.email} onChange={e => setFormData({...formData, email: e.target.value})} />
              </div>
              <div className="space-y-2">
                <Label className="text-xs font-bold uppercase">Subscription Plan*</Label>
                <Select value={formData.plan} onValueChange={v => setFormData({...formData, plan: v})}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>{Object.entries(availablePlans).map(([id, p]: any) => <SelectItem key={id} value={id}>{p.name} ({formData.currency}{p.price})</SelectItem>)}</SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label className="text-xs font-bold uppercase">Region</Label>
                <Select value={formData.country} onValueChange={handleCountryChange}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>{Object.entries(COUNTRY_PRESETS).map(([k, p]) => <SelectItem key={k} value={k}>{p.label}</SelectItem>)}</SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label className="text-xs font-bold uppercase">Payment Method</Label>
                <Select value={formData.paymentMethod} onValueChange={v => setFormData({...formData, paymentMethod: v})}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="cash">Cash / Direct</SelectItem>
                    <SelectItem value="bank">Bank Transfer</SelectItem>
                    <SelectItem value="card">Card / UPI</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label className="text-xs font-bold uppercase">City / Address (Optional)</Label>
                <Input placeholder="Store address" value={formData.address} onChange={e => setFormData({...formData, address: e.target.value})} />
              </div>
            </div>
            <DialogFooter>
              <Button onClick={handleAddStore} disabled={isSaving} className="w-full h-14 font-black uppercase text-base shadow-xl bg-primary gap-2">
                {isSaving ? <Loader2 className="animate-spin h-5 w-5" /> : <><KeyRound className="h-5 w-5" /> Generate Activation Key &amp; Grant Access</>}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        {/* Activation Key & WhatsApp Dispatch Dialog */}
        <Dialog open={!!sharePayload} onOpenChange={(open) => !open && setSharePayload(null)}>
          <DialogContent className="max-w-xl">
            <DialogHeader>
              <DialogTitle className="text-xl font-black uppercase flex items-center gap-2 text-green-700">
                <CheckCircle2 className="h-6 w-6 text-green-600" /> Activation Key Ready
              </DialogTitle>
              <DialogDescription>
                Send this key to <strong>{sharePayload?.storeName}</strong> on WhatsApp so they can activate their account with their chosen ID &amp; Password.
              </DialogDescription>
            </DialogHeader>

            {sharePayload && (
              <div className="space-y-4 py-2">
                <div className="grid grid-cols-2 gap-3 text-xs">
                  <div className="p-3 bg-muted/40 rounded-xl border">
                    <span className="text-[10px] font-black uppercase text-muted-foreground block">Store ID</span>
                    <span className="font-mono font-black text-primary text-sm">{sharePayload.storeId}</span>
                  </div>
                  <div className="p-3 bg-muted/40 rounded-xl border">
                    <span className="text-[10px] font-black uppercase text-muted-foreground block">Customer WhatsApp</span>
                    <span className="font-black text-sm flex items-center gap-1.5">
                      <Phone className="h-3.5 w-3.5 text-green-600" /> {sharePayload.whatsappDisplay}
                    </span>
                  </div>
                </div>

                <div className="p-4 bg-primary/5 border-2 border-dashed border-primary/30 rounded-xl flex items-center justify-between gap-3">
                  <div>
                    <span className="text-[10px] font-black uppercase tracking-widest text-muted-foreground block">One-Time Activation Key</span>
                    <span className="font-mono font-black text-2xl tracking-widest text-primary select-all">{sharePayload.activationKey}</span>
                  </div>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="gap-1.5 font-bold shrink-0"
                    onClick={() => copyToClipboard(sharePayload.activationKey, "modal-key", "Activation Key")}
                  >
                    {copiedField === "modal-key" ? <Check className="h-4 w-4 text-green-600" /> : <Copy className="h-4 w-4" />}
                    {copiedField === "modal-key" ? "Copied" : "Copy Key"}
                  </Button>
                </div>

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <Label className="text-[10px] font-black uppercase text-muted-foreground">WhatsApp Message Preview</Label>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="h-7 text-[11px] font-bold gap-1"
                      onClick={() => copyToClipboard(sharePayload.message, "modal-msg", "Message")}
                    >
                      {copiedField === "modal-msg" ? <Check className="h-3.5 w-3.5 text-green-600" /> : <Copy className="h-3.5 w-3.5" />}
                      Copy Message
                    </Button>
                  </div>
                  <pre className="p-3 bg-muted/30 rounded-xl border text-[11px] whitespace-pre-wrap font-sans leading-relaxed max-h-44 overflow-y-auto">
                    {sharePayload.message}
                  </pre>
                </div>

                <div className="flex flex-col sm:flex-row gap-2 pt-2">
                  {sharePayload.whatsappDigits ? (
                    <Button asChild className="flex-1 h-12 bg-green-600 hover:bg-green-700 font-black uppercase tracking-wide gap-2 shadow-lg">
                      <a
                        href={buildWhatsAppUrl(sharePayload.whatsappDigits, sharePayload.message)}
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        <MessageCircle className="h-5 w-5" /> Send Key on WhatsApp <ExternalLink className="h-4 w-4 opacity-80" />
                      </a>
                    </Button>
                  ) : (
                    <Button disabled className="flex-1 h-12 font-bold">
                      No WhatsApp Number Saved
                    </Button>
                  )}
                  <Button type="button" variant="outline" className="h-12 font-bold" onClick={() => setSharePayload(null)}>
                    Done
                  </Button>
                </div>
              </div>
            )}
          </DialogContent>
        </Dialog>

        <AlertDialog open={isDeleteOpen} onOpenChange={setIsDeleteOpen}>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle className="text-destructive font-black">Permanent Delete?</AlertDialogTitle>
              <AlertDialogDescription>Wipe license for <strong>{storeToDelete?.name}</strong>. Irreversible.</AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Cancel</AlertDialogCancel>
              <AlertDialogAction className="bg-destructive" onClick={async () => {
                if (!storeToDelete) return;
                const batch = writeBatch(firestore);
                batch.delete(doc(firestore, "stores", storeToDelete.id));
                if (storeToDelete.activationKey) {
                  batch.delete(doc(firestore, "activationKeys", storeToDelete.activationKey));
                }
                if (storeToDelete.loginId && !String(storeToDelete.loginId).includes("@")) {
                  batch.delete(doc(firestore, "storeLogins", String(storeToDelete.loginId).toLowerCase()));
                }
                await batch.commit();
                setIsDeleteOpen(false);
                toast({ title: "Store Deleted" });
              }}>Delete Forever</AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </main>
      <BottomNav />
    </div>
  );
}
