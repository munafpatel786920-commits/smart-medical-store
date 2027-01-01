
"use client";

import { useState, useEffect } from "react";
import { Sidebar, BottomNav } from "@/components/layout/Navbar";
import { 
  Card, 
  CardContent, 
  CardHeader, 
  CardTitle,
  CardDescription,
  CardFooter
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { 
  CreditCard, 
  Save, 
  CheckCircle2, 
  Loader2, 
  Sparkles, 
  Zap, 
  Infinity as InfinityIcon,
  CalendarClock,
  Plus,
  Trash2
} from "lucide-react";
import { getFirebase } from "@/firebase";
import { doc, onSnapshot, setDoc, serverTimestamp } from "firebase/firestore";
import { toast } from "@/hooks/use-toast";
import { cn } from "@/lib/utils";

type PlanConfig = {
  name: string;
  price: string;
  description: string;
  features: string[];
};

const DEFAULT_PLANS = {
  monthly: { name: "Monthly Plan", price: "500", description: "Best for small pharmacies starting their digital journey.", features: ["Inventory Tracking", "Basic Billing", "1 Store Access"] },
  yearly: { name: "Yearly Plan", price: "5000", description: "Save more with our annual commitment. Most popular choice.", features: ["Inventory Tracking", "Advanced Reports", "AI Drug Assistant", "24/7 Support"] },
  lifetime: { name: "Lifetime Plan", price: "15000", description: "One-time payment. Never worry about renewals again.", features: ["All Advanced Features", "Priority Support", "Unlimited AI Tools", "Multi-Store Management"] }
};

export default function PlansPage() {
  const { firestore } = getFirebase();
  const [plans, setPlans] = useState<Record<string, PlanConfig>>(DEFAULT_PLANS);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState<string | null>(null);

  useEffect(() => {
    const unsubscribe = onSnapshot(doc(firestore, "settings", "plans"), (snapshot) => {
      if (snapshot.exists()) {
        setPlans(snapshot.data() as Record<string, PlanConfig>);
      }
      setIsLoading(false);
    });
    return () => unsubscribe();
  }, [firestore]);

  const handleUpdatePlan = (planId: string, field: keyof PlanConfig, value: any) => {
    setPlans(prev => ({
      ...prev,
      [planId]: {
        ...prev[planId],
        [field]: value
      }
    }));
  };

  const handleFeatureChange = (planId: string, index: number, value: string) => {
    const newFeatures = [...plans[planId].features];
    newFeatures[index] = value;
    handleUpdatePlan(planId, "features", newFeatures);
  };

  const addFeature = (planId: string) => {
    const newFeatures = [...plans[planId].features, "New Feature"];
    handleUpdatePlan(planId, "features", newFeatures);
  };

  const removeFeature = (planId: string, index: number) => {
    const newFeatures = plans[planId].features.filter((_, i) => i !== index);
    handleUpdatePlan(planId, "features", newFeatures);
  };

  const savePlan = async (planId: string) => {
    setIsSaving(planId);
    try {
      await setDoc(doc(firestore, "settings", "plans"), plans, { merge: true });
      toast({ title: "Plan Saved", description: `${plans[planId].name} updated successfully.` });
    } catch (error) {
      toast({ variant: "destructive", title: "Save Failed", description: "Could not update the plan." });
    } finally {
      setIsSaving(null);
    }
  };

  if (isLoading) {
    return (
      <div className="flex flex-col min-h-screen bg-background items-center justify-center">
        <Loader2 className="h-10 w-10 animate-spin text-primary" />
      </div>
    );
  }

  return (
    <div className="flex flex-col min-h-screen bg-background text-foreground">
      <Sidebar />
      <main className="flex-1 p-4 md:p-8 pb-24 md:pb-8">
        <header className="mb-8">
          <div className="flex items-center gap-2 text-primary mb-2">
            <Zap className="h-5 w-5" />
            <span className="font-bold text-sm tracking-widest uppercase">Monetization Control</span>
          </div>
          <h1 className="text-3xl font-bold tracking-tight">Subscription Plans</h1>
          <p className="text-muted-foreground">Define your software pricing strategy for all medical stores.</p>
        </header>

        <div className="grid gap-8 lg:grid-cols-3">
          {/* Monthly Plan */}
          <PlanCard 
            id="monthly"
            icon={<CalendarClock className="h-6 w-6 text-blue-500" />}
            plan={plans.monthly}
            isSaving={isSaving === "monthly"}
            onUpdate={handleUpdatePlan}
            onFeatureChange={handleFeatureChange}
            onAddFeature={addFeature}
            onRemoveFeature={removeFeature}
            onSave={() => savePlan("monthly")}
          />

          {/* Yearly Plan */}
          <PlanCard 
            id="yearly"
            icon={<Sparkles className="h-6 w-6 text-amber-500" />}
            plan={plans.yearly}
            isSaving={isSaving === "yearly"}
            onUpdate={handleUpdatePlan}
            onFeatureChange={handleFeatureChange}
            onAddFeature={addFeature}
            onRemoveFeature={removeFeature}
            onSave={() => savePlan("yearly")}
            highlight
          />

          {/* Lifetime Plan */}
          <PlanCard 
            id="lifetime"
            icon={<InfinityIcon className="h-6 w-6 text-green-500" />}
            plan={plans.lifetime}
            isSaving={isSaving === "lifetime"}
            onUpdate={handleUpdatePlan}
            onFeatureChange={handleFeatureChange}
            onAddFeature={addFeature}
            onRemoveFeature={removeFeature}
            onSave={() => savePlan("lifetime")}
          />
        </div>

        <div className="mt-12 p-6 bg-primary/5 rounded-2xl border border-primary/20 flex items-start gap-4">
          <CheckCircle2 className="h-6 w-6 text-primary shrink-0" />
          <div>
            <h4 className="font-bold text-primary mb-1 uppercase tracking-wider text-sm">Global Pricing Strategy</h4>
            <p className="text-xs text-muted-foreground leading-relaxed">
              These values are reflected globally. When a store owner visits their billing section, they will see these specific plans. All currency values are based on the global platform settings. Ensure your features list is clear to attract more conversions.
            </p>
          </div>
        </div>
      </main>
      <BottomNav />
    </div>
  );
}

function PlanCard({ id, icon, plan, isSaving, onUpdate, onFeatureChange, onAddFeature, onRemoveFeature, onSave, highlight }: any) {
  return (
    <Card className={cn(
      "shadow-xl border-none relative overflow-hidden flex flex-col h-full",
      highlight && "ring-2 ring-primary bg-primary/5"
    )}>
      {highlight && (
        <div className="absolute top-0 right-0 bg-primary text-primary-foreground px-4 py-1 text-[10px] font-black uppercase tracking-widest rounded-bl-xl">
          Recommended
        </div>
      )}
      <CardHeader>
        <div className="p-3 bg-muted w-fit rounded-xl mb-4">
          {icon}
        </div>
        <div className="space-y-2">
          <Label className="text-xs font-black uppercase tracking-widest text-muted-foreground">Plan Name</Label>
          <Input 
            value={plan.name} 
            onChange={(e) => onUpdate(id, 'name', e.target.value)} 
            className="text-xl font-bold border-primary/10"
          />
        </div>
        <div className="space-y-2 mt-4">
          <Label className="text-xs font-black uppercase tracking-widest text-muted-foreground">Price (Set Value)</Label>
          <div className="relative">
            <span className="absolute left-3 top-1/2 -translate-y-1/2 font-bold opacity-50 text-lg">₹</span>
            <Input 
              type="number"
              value={plan.price} 
              onChange={(e) => onUpdate(id, 'price', e.target.value)} 
              className="text-2xl font-black pl-8 border-primary/10"
            />
          </div>
        </div>
      </CardHeader>
      <CardContent className="space-y-6 flex-1">
        <div className="space-y-2">
          <Label className="text-xs font-black uppercase tracking-widest text-muted-foreground">Marketing Description</Label>
          <Textarea 
            value={plan.description} 
            onChange={(e) => onUpdate(id, 'description', e.target.value)}
            className="resize-none h-24 text-sm"
          />
        </div>

        <div className="space-y-3">
          <Label className="text-xs font-black uppercase tracking-widest text-muted-foreground flex justify-between">
            Key Features 
            <button onClick={() => onAddFeature(id)} className="text-primary hover:underline flex items-center gap-1">
              <Plus className="h-3 w-3" /> Add
            </button>
          </Label>
          <div className="space-y-2">
            {plan.features.map((feature: string, idx: number) => (
              <div key={idx} className="flex gap-2">
                <Input 
                  value={feature} 
                  onChange={(e) => onFeatureChange(id, idx, e.target.value)}
                  className="h-8 text-xs"
                />
                <Button variant="ghost" size="icon" className="h-8 w-8 text-destructive" onClick={() => onRemoveFeature(id, idx)}>
                  <Trash2 className="h-4 w-4" />
                </Button>
              </div>
            ))}
          </div>
        </div>
      </CardContent>
      <CardFooter className="pt-6 border-t mt-auto">
        <Button onClick={onSave} disabled={isSaving} className="w-full h-12 gap-2 font-bold shadow-lg">
          {isSaving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
          Update Plan Values
        </Button>
      </CardFooter>
    </Card>
  );
}
