
"use client";

import { useState, useEffect, useRef } from "react";
import { Sidebar, BottomNav } from "@/components/layout/Navbar";
import { 
  Card, 
  CardContent, 
  CardHeader, 
  CardTitle,
  CardDescription,
  CardFooter
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { 
  Select, 
  SelectContent, 
  SelectItem, 
  SelectTrigger, 
  SelectValue 
} from "@/components/ui/select";
import { 
  Globe, 
  Save, 
  ShieldCheck, 
  Database, 
  Mail, 
  Phone, 
  DollarSign, 
  AlertTriangle,
  Loader2,
  Settings2,
  Terminal,
  Zap
} from "lucide-react";
import { toast } from "@/hooks/use-toast";
import { useFirestore } from "@/firebase";
import { doc, onSnapshot, setDoc, serverTimestamp } from "firebase/firestore";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Separator } from "@/components/ui/separator";
import { cn } from "@/lib/utils";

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

export default function PlatformConfigPage() {
  const firestore = useFirestore();
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const isDirty = useRef(false);

  const [config, setConfig] = useState({
    platformName: "Smart Medical SaaS",
    supportEmail: "support@smartmedical.com",
    supportPhone: "+91 99999 88888",
    defaultCurrency: "₹",
    defaultTaxRate: 18,
    defaultCountry: "India",
    maintenanceMode: false,
    maintenanceMessage: "We are currently performing scheduled maintenance to improve your experience. We will be back soon.",
    allowNewRegistrations: true,
    version: "2.1.0"
  });

  useEffect(() => {
    if (!firestore) return;
    const unsubscribe = onSnapshot(doc(firestore, "settings", "platform"), (snapshot) => {
      if (snapshot.exists() && !isDirty.current) {
        setConfig(prev => ({ ...prev, ...snapshot.data() }));
      }
      setIsLoading(false);
    });
    return () => unsubscribe();
  }, [firestore]);

  const handleUpdate = (field: string, value: any) => {
    isDirty.current = true;
    setConfig(prev => ({ ...prev, [field]: value }));
  };

  const handleCountryChange = (country: string) => {
    isDirty.current = true;
    const preset = COUNTRY_PRESETS[country];
    if (preset) {
      setConfig(prev => ({
        ...prev,
        defaultCountry: country,
        defaultCurrency: preset.currency,
        defaultTaxRate: preset.taxRate
      }));
    }
  };

  const handleSave = async () => {
    setIsSaving(true);
    try {
      await setDoc(doc(firestore, "settings", "platform"), {
        ...config,
        updatedAt: serverTimestamp()
      }, { merge: true });
      isDirty.current = false;
      toast({ title: "Platform Updated", description: "Global configuration saved successfully." });
    } catch (error) {
      toast({ variant: "destructive", title: "Update Failed", description: "Could not save platform settings." });
    } finally {
      setIsSaving(false);
    }
  };

  if (isLoading) {
    return (
      <div className="flex flex-col min-h-screen bg-background items-center justify-center">
        <Loader2 className="animate-spin h-10 w-10 text-primary" />
      </div>
    );
  }

  return (
    <div className="flex flex-col min-h-screen bg-background text-foreground">
      <Sidebar />
      <main className="flex-1 p-4 md:p-8 pb-24 md:pb-8">
        <header className="mb-8">
          <div className="flex items-center gap-2 text-primary mb-2">
            <Settings2 className="h-5 w-5" />
            <span className="font-bold text-sm tracking-widest uppercase text-primary">System Core</span>
          </div>
          <h1 className="text-3xl font-bold tracking-tight">Platform Configuration</h1>
          <p className="text-muted-foreground">Manage global network variables and white-label branding.</p>
        </header>

        <div className="grid gap-8 lg:grid-cols-2">
          <div className="space-y-6">
            <Card className="shadow-md border-none overflow-hidden">
              <CardHeader className="bg-primary/5">
                <CardTitle className="text-lg flex items-center gap-2">
                  <Globe className="h-5 w-5 text-primary" /> Platform Identity
                </CardTitle>
                <CardDescription>Customize the global defaults and branding.</CardDescription>
              </CardHeader>
              <CardContent className="space-y-6 pt-6">
                <div className="space-y-2">
                  <Label className="text-xs font-black uppercase tracking-widest opacity-60">Software Brand Name</Label>
                  <Input 
                    value={config.platformName} 
                    onChange={(e) => handleUpdate('platformName', e.target.value)} 
                    className="h-12 text-lg font-bold border-primary/20"
                  />
                </div>

                <div className="space-y-2">
                  <Label className="text-xs font-black uppercase tracking-widest opacity-60">Default Operation Country</Label>
                  <Select value={config.defaultCountry} onValueChange={handleCountryChange}>
                    <SelectTrigger className="h-11">
                      <SelectValue placeholder="Select Country" />
                    </SelectTrigger>
                    <SelectContent>
                      {Object.entries(COUNTRY_PRESETS).map(([key, p]) => (
                        <SelectItem key={key} value={key}>{p.label}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label className="text-xs font-black uppercase tracking-widest opacity-60">Default Currency</Label>
                    <Input 
                      value={config.defaultCurrency} 
                      onChange={(e) => handleUpdate('defaultCurrency', e.target.value)} 
                      className="h-11 font-black"
                    />
                  </div>
                  <div className="space-y-2">
                    <Label className="text-xs font-black uppercase tracking-widest opacity-60">Default GST/Tax %</Label>
                    <Input 
                      type="number"
                      value={config.defaultTaxRate} 
                      onChange={(e) => handleUpdate('defaultTaxRate', Number(e.target.value))} 
                      className="h-11"
                    />
                  </div>
                </div>
              </CardContent>
            </Card>

            <Card className="shadow-md border-none">
              <CardHeader>
                <CardTitle className="text-lg flex items-center gap-2">
                  <ShieldCheck className="h-5 w-5 text-primary" /> Global Support
                </CardTitle>
                <CardDescription>Contact info shown to store owners for help.</CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="space-y-2">
                  <Label className="text-xs font-black uppercase tracking-widest opacity-60 text-muted-foreground flex items-center gap-2">
                    <Mail className="h-3 w-3" /> Support Email Address
                  </Label>
                  <Input 
                    type="email"
                    value={config.supportEmail} 
                    onChange={(e) => handleUpdate('supportEmail', e.target.value)} 
                    className="h-11 border-primary/10"
                  />
                </div>
                <div className="space-y-2">
                  <Label className="text-xs font-black uppercase tracking-widest opacity-60 text-muted-foreground flex items-center gap-2">
                    <Phone className="h-3 w-3" /> Support WhatsApp/Phone
                  </Label>
                  <Input 
                    value={config.supportPhone} 
                    onChange={(e) => handleUpdate('supportPhone', e.target.value)} 
                    className="h-11 border-primary/10"
                  />
                </div>
              </CardContent>
            </Card>
          </div>

          <div className="space-y-6">
            <Card className="shadow-md border-none bg-muted/20">
              <CardHeader>
                <CardTitle className="text-lg flex items-center gap-2">
                  <Zap className="h-5 w-5 text-primary" /> System Controls
                </CardTitle>
                <CardDescription>Critical toggles for platform accessibility.</CardDescription>
              </CardHeader>
              <CardContent className="space-y-6">
                <div className="flex items-center justify-between p-4 bg-background rounded-xl border border-dashed">
                  <div className="space-y-0.5">
                    <Label className="text-sm font-bold">Maintenance Mode</Label>
                    <p className="text-xs text-muted-foreground">Disable access for all store owners.</p>
                  </div>
                  <Switch 
                    checked={config.maintenanceMode} 
                    onCheckedChange={(v) => handleUpdate('maintenanceMode', v)} 
                  />
                </div>

                <div className="space-y-2">
                  <Label className="text-xs font-black uppercase tracking-widest opacity-60">Maintenance Message</Label>
                  <Textarea 
                    placeholder="Type the message for store owners..."
                    className="min-h-[100px] border-primary/20"
                    value={config.maintenanceMessage}
                    onChange={(e) => handleUpdate('maintenanceMessage', e.target.value)}
                  />
                  <p className="text-[10px] text-muted-foreground italic">This message will be shown on the maintenance screen.</p>
                </div>

                <Separator />

                <div className="flex items-center justify-between p-4 bg-background rounded-xl border border-dashed">
                  <div className="space-y-0.5">
                    <Label className="text-sm font-bold">New Registrations</Label>
                    <p className="text-xs text-muted-foreground">Allow new stores to sign up.</p>
                  </div>
                  <Switch 
                    checked={config.allowNewRegistrations} 
                    onCheckedChange={(v) => handleUpdate('allowNewRegistrations', v)} 
                  />
                </div>
              </CardContent>
              <CardFooter>
                <Alert variant={config.maintenanceMode ? "destructive" : "default"} className={cn("border-dashed", config.maintenanceMode ? "bg-destructive/5" : "bg-primary/5")}>
                  <AlertTriangle className="h-4 w-4" />
                  <AlertTitle className="text-xs font-black uppercase">System Status Warning</AlertTitle>
                  <AlertDescription className="text-[10px]">
                    {config.maintenanceMode 
                      ? "WARNING: Maintenance mode is active. All store owners are locked out."
                      : "System is operating normally."
                    }
                  </AlertDescription>
                </Alert>
              </CardFooter>
            </Card>

            <Button onClick={handleSave} disabled={isSaving} className="w-full h-16 shadow-xl gap-3 font-black text-lg uppercase tracking-widest">
              {isSaving ? <Loader2 className="animate-spin h-5 w-5" /> : <Save className="h-5 w-5" />}
              Deploy System Changes
            </Button>
          </div>
        </div>
      </main>
      <BottomNav />
    </div>
  );
}
