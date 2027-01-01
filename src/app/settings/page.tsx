
"use client";

import { useState, useEffect, useRef } from "react";
import { Sidebar, BottomNav } from "@/components/layout/Navbar";
import { DemoLockedCard } from "@/components/DemoRestrictionBanner";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Globe, Save, ImageIcon, Upload, XCircle, Loader2, Download, RotateCcw, Trash2, ShieldAlert, CreditCard } from "lucide-react";
import { toast } from "@/hooks/use-toast";
import { useFirestore, useSession, errorEmitter, FirestorePermissionError } from "@/firebase";
import { doc, onSnapshot, setDoc, collection, getDocs, writeBatch, query, where, serverTimestamp } from "firebase/firestore";
import { EmailAuthProvider, reauthenticateWithCredential } from "firebase/auth";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/components/ui/dialog";

const COUNTRY_PRESETS: Record<string, { currency: string; taxRate: number; label: string; taxLabel: string }> = {
  "India": { currency: "₹", taxRate: 18, label: "India (GST 18%)", taxLabel: "GST Number (GSTIN)" },
  "USA": { currency: "$", taxRate: 8, label: "USA (Sales Tax 8%)", taxLabel: "Tax ID / EIN" },
  "UK": { currency: "£", taxRate: 20, label: "UK (VAT 20%)", taxLabel: "VAT Registration No." },
  "Canada": { currency: "$", taxRate: 13, label: "Canada (HST 13%)", taxLabel: "HST Number" },
  "UAE": { currency: "AED", taxRate: 5, label: "UAE (VAT 5%)", taxLabel: "TRN Number" }
};

export default function SettingsPage() {
  const firestore = useFirestore();
  const { storeId, user, isLoadingSession, isDemo } = useSession();
  const [mounted, setMounted] = useState(false);
  const [isLoadingData, setIsLoadingData] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const isDirty = useRef(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const restoreFileRef = useRef<HTMLInputElement>(null);

  const [isMaintenanceOpen, setIsMaintenanceOpen] = useState(false);
  const [maintenanceAuth, setMaintenanceAuth] = useState({ id: "", password: "" });
  const [isDoingTask, setIsDoingTask] = useState(false);

  const [settings, setSettings] = useState({
    storeName: "Smart Medical Store",
    logoUrl: "",
    currency: "₹",
    taxRate: 18,
    address: "123 Medical Avenue",
    phone: "+91 98765 43210",
    country: "India",
    taxNumber: "",
    upiId: ""
  });

  useEffect(() => { setMounted(true); }, []);

  useEffect(() => {
    if (isDemo) {
      setIsLoadingData(false);
      return;
    }
    if (!mounted || isLoadingSession || !storeId) return;
    const unsubscribe = onSnapshot(doc(firestore, "stores", storeId), (snapshot) => {
      if (snapshot.exists() && !isDirty.current) {
        const data = snapshot.data();
        setSettings(prev => ({ 
          ...prev, 
          ...data, 
          storeName: data.name || data.storeName || prev.storeName
        }));
      }
      setIsLoadingData(false);
    }, (error) => {
      console.error("Error fetching settings:", error);
      setIsLoadingData(false);
    });
    return () => unsubscribe();
  }, [firestore, storeId, isLoadingSession, mounted, isDemo]);

  const handleInputChange = (field: string, value: any) => {
    isDirty.current = true;
    setSettings(prev => ({ ...prev, [field]: value }));
  };

  const handleCountryChange = (country: string) => {
    isDirty.current = true;
    const preset = COUNTRY_PRESETS[country];
    if (preset) {
      setSettings(prev => ({ ...prev, country, currency: preset.currency, taxRate: preset.taxRate }));
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || file.size > 500 * 1024) {
      toast({ variant: "destructive", title: "Image Error", description: "Use image smaller than 500KB." });
      return;
    }
    const reader = new FileReader();
    reader.onloadend = () => handleInputChange('logoUrl', reader.result as string);
    reader.readAsDataURL(file);
  };

  const handleSave = () => {
    if (!storeId) return;
    setIsSaving(true);
    const storeRef = doc(firestore, "stores", storeId);
    const updateData = { ...settings, name: settings.storeName, updatedAt: serverTimestamp() };
    setDoc(storeRef, updateData, { merge: true })
      .then(() => {
        isDirty.current = false;
        setIsSaving(false);
        toast({ title: "Settings Saved" });
      })
      .catch(() => {
        setIsSaving(false);
        errorEmitter.emit('permission-error', new FirestorePermissionError({ path: storeRef.path, operation: 'write', requestResourceData: updateData }));
      });
  };

  const runDirectBackup = async () => {
    if (!storeId) return;
    setIsDoingTask(true);
    try {
      const collections = ["medicines", "bills", "customers", "suppliers", "purchases", "expenses"];
      const backupData: any = { storeId, settings, timestamp: new Date().toISOString() };
      for (const collName of collections) {
        const q = query(collection(firestore, collName), where("storeId", "==", storeId));
        const snap = await getDocs(q);
        backupData[collName] = snap.docs.map(d => ({ id: d.id, ...d.data() }));
      }
      const blob = new Blob([JSON.stringify(backupData, null, 2)], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `smart_medical_backup_${new Date().toISOString().split('T')[0]}.json`;
      link.click();
      toast({ title: "Backup Successful" });
    } catch (e: any) {
      toast({ variant: "destructive", title: "Backup Failed", description: e.message });
    } finally { setIsDoingTask(false); }
  };

  const runDirectRestore = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file || !storeId) return;
    const reader = new FileReader();
    reader.onload = async (e) => {
      try {
        const data = JSON.parse(e.target?.result as string);
        setIsDoingTask(true);
        const batch = writeBatch(firestore);
        const collections = ["medicines", "bills", "customers", "suppliers", "purchases", "expenses"];
        collections.forEach(coll => {
          if (Array.isArray(data[coll])) {
            data[coll].forEach((item: any) => {
              const { id, ...rest } = item;
              batch.set(doc(firestore, coll, id), { ...rest, storeId }, { merge: true });
            });
          }
        });
        await batch.commit();
        toast({ title: "Restore Complete" });
      } catch (error) {
        console.error("Direct Restore Error:", error);
        toast({ variant: "destructive", title: "Restore Failed" });
      } finally { setIsDoingTask(false); }
    };
    reader.readAsText(file);
  };

  const runMasterReset = async () => {
    if (!user || !storeId) return;
    if (maintenanceAuth.id.trim().toLowerCase() !== user.email?.trim().toLowerCase()) {
      toast({ variant: "destructive", title: "Email Mismatch" });
      return;
    }
    setIsDoingTask(true);
    try {
      const credential = EmailAuthProvider.credential(user.email!, maintenanceAuth.password);
      await reauthenticateWithCredential(user, credential);
      const collections = ["medicines", "bills", "customers", "suppliers", "purchases", "expenses"];
      for (const coll of collections) {
        const snap = await getDocs(query(collection(firestore, coll), where("storeId", "==", storeId)));
        const batch = writeBatch(firestore);
        snap.docs.forEach(d => batch.delete(d.ref));
        await batch.commit();
      }
      toast({ title: "Store Wiped" });
      setIsMaintenanceOpen(false);
    } catch (error) {
      console.error("Master Reset Error:", error);
      toast({ variant: "destructive", title: "Authentication Failed" });
    } finally { setIsDoingTask(false); }
  };

  if (!mounted || isLoadingSession) return <div className="flex h-screen items-center justify-center"><Loader2 className="animate-spin" /></div>;

  if (isDemo) {
    return (
      <div className="flex flex-col min-h-screen bg-background">
        <Sidebar />
        <main className="flex-1 p-4 md:p-8 pb-24">
          <DemoLockedCard sectionName="Store Settings & Backups" />
        </main>
        <BottomNav />
      </div>
    );
  }

  return (
    <div className="flex flex-col min-h-screen bg-background">
      <Sidebar />
      <main className="flex-1 w-full px-3 sm:px-4 md:px-5 py-4 md:py-6 pb-24 md:pb-8">
        <header className="mb-6">
          <h1 className="text-3xl font-bold uppercase tracking-tight">Store Configuration</h1>
          <p className="text-muted-foreground">Manage Branding & Online Payments</p>
        </header>

        <div className="w-full space-y-6">
          <Card className="border-none shadow-md overflow-hidden">
            <CardHeader className="bg-muted/30">
              <CardTitle className="text-lg flex items-center gap-2"><ImageIcon className="h-5 w-5" /> Logo & Identity</CardTitle>
            </CardHeader>
            <CardContent className="space-y-6 pt-6">
              <div className="flex flex-col md:flex-row gap-6 items-center">
                <div className="w-32 h-32 bg-muted rounded-xl border border-dashed flex items-center justify-center overflow-hidden relative">
                  {settings.logoUrl ? <img src={settings.logoUrl} className="w-full h-full object-contain p-2" /> : <ImageIcon className="opacity-20 h-10 w-10" />}
                  {settings.logoUrl && <button onClick={() => handleInputChange('logoUrl', '')} className="absolute top-1 right-1 bg-red-500 text-white rounded-full p-0.5"><XCircle className="h-4 w-4" /></button>}
                </div>
                <div className="flex-1 space-y-4 w-full">
                  <div className="grid gap-2">
                    <Label className="text-[10px] uppercase font-bold">Store Name</Label>
                    <Input value={settings.storeName} onChange={e => handleInputChange('storeName', e.target.value)} className="h-11 font-bold" />
                  </div>
                  <Button variant="outline" onClick={() => fileInputRef.current?.click()} className="w-full md:w-auto h-10 gap-2">
                    <Upload className="h-4 w-4" /> Change Logo
                    <input type="file" ref={fileInputRef} className="hidden" accept="image/*" onChange={handleFileChange} />
                  </Button>
                </div>
              </div>
              <div className="grid md:grid-cols-2 gap-4">
                <div className="grid gap-2"><Label className="text-[10px] uppercase font-bold">Phone</Label><Input value={settings.phone} onChange={e => handleInputChange('phone', e.target.value)} /></div>
                <div className="grid gap-2"><Label className="text-[10px] uppercase font-bold">Country</Label>
                  <Select value={settings.country} onValueChange={handleCountryChange}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>{Object.keys(COUNTRY_PRESETS).map(c => <SelectItem key={c} value={c}>{c}</SelectItem>)}</SelectContent>
                  </Select>
                </div>
              </div>
              <div className="grid gap-2"><Label className="text-[10px] uppercase font-bold">Address</Label><Input value={settings.address} onChange={e => handleInputChange('address', e.target.value)} /></div>
              <div className="grid md:grid-cols-2 gap-4">
                <div className="grid gap-2"><Label className="text-[10px] uppercase font-bold">{COUNTRY_PRESETS[settings.country]?.taxLabel || 'Tax ID'}</Label><Input value={settings.taxNumber} onChange={e => handleInputChange('taxNumber', e.target.value)} className="uppercase" /></div>
                <div className="grid gap-2"><Label className="text-[10px] uppercase font-bold text-primary">UPI ID (for QR Code Payment)</Label><Input placeholder="example@upi" value={settings.upiId} onChange={e => handleInputChange('upiId', e.target.value)} className="border-primary/20" /></div>
              </div>
            </CardContent>
          </Card>

          <Card className="border-l-4 border-l-orange-500 shadow-md">
            <CardHeader><CardTitle className="text-lg flex items-center gap-2"><ShieldAlert className="h-5 w-5 text-orange-600" /> Maintenance & Rescue</CardTitle></CardHeader>
            <CardContent className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <Button variant="outline" onClick={runDirectBackup} disabled={isDoingTask} className="gap-2 border-blue-200 text-blue-700 hover:bg-blue-50">
                <Download className="h-4 w-4" /> Backup Data
              </Button>
              <Button variant="outline" onClick={() => restoreFileRef.current?.click()} disabled={isDoingTask} className="gap-2 border-green-200 text-green-700 hover:bg-blue-50">
                <RotateCcw className="h-4 w-4" /> Restore Data
                <input type="file" ref={restoreFileRef} className="hidden" accept=".json" onChange={runDirectRestore} />
              </Button>
              <Button variant="outline" onClick={() => setIsMaintenanceOpen(true)} disabled={isDoingTask} className="gap-2 border-red-200 text-red-700 hover:bg-red-50">
                <Trash2 className="h-4 w-4" /> Master Reset
              </Button>
            </CardContent>
          </Card>

          <Button onClick={handleSave} disabled={isSaving || !storeId} className="w-full h-14 text-lg font-bold uppercase shadow-lg">
            {isSaving ? <Loader2 className="animate-spin" /> : <Save className="mr-2" />} Save Configuration
          </Button>
        </div>

        <Dialog open={isMaintenanceOpen} onOpenChange={setIsMaintenanceOpen}>
          <DialogContent>
            <DialogHeader><DialogTitle className="text-red-600">Danger Zone: Data Wipe</DialogTitle><DialogDescription>Enter your credentials to confirm permanent deletion.</DialogDescription></DialogHeader>
            <div className="space-y-4 py-4">
              <div className="grid gap-2"><Label>Admin Email</Label><Input value={maintenanceAuth.id} onChange={e => setMaintenanceAuth({...maintenanceAuth, id: e.target.value})} /></div>
              <div className="grid gap-2"><Label>Password</Label><Input type="password" value={maintenanceAuth.password} onChange={e => setMaintenanceAuth({...maintenanceAuth, password: e.target.value})} /></div>
            </div>
            <DialogFooter><Button variant="destructive" className="w-full" onClick={runMasterReset} disabled={isDoingTask}>Confirm Master Reset</Button></DialogFooter>
          </DialogContent>
        </Dialog>
      </main>
      <BottomNav />
    </div>
  );
}
