"use client";

import { useState, useRef, useEffect } from "react";
import { Sidebar, BottomNav } from "@/components/layout/Navbar";
import { 
  Card, 
  CardContent, 
  CardHeader, 
  CardTitle,
  CardDescription 
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { 
  Sparkles, 
  BrainCircuit, 
  Search, 
  Microscope, 
  BarChart2, 
  Loader2, 
  Info, 
  AlertCircle, 
  Camera,
  Upload,
  FileText,
  CheckCircle2,
  Trash2,
  Key
} from "lucide-react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { getDrugInformation, AiDrugInfoAssistantOutput } from "@/ai/flows/ai-drug-info-assistant";
import { aiInventoryOptimizer, AiInventoryOptimizerOutput } from "@/ai/flows/ai-inventory-optimizer";
import { scanPrescription, ScanPrescriptionOutput } from "@/ai/flows/ai-prescription-scanner";
import { Skeleton } from "@/components/ui/skeleton";
import { useFirestore, useSession } from "@/firebase";
import { DemoLockedCard } from "@/components/DemoRestrictionBanner";
import { useRouter } from "next/navigation";
import { collection, getDocs, query, limit, orderBy, Timestamp, doc, onSnapshot, where } from "firebase/firestore";
import { toast } from "@/hooks/use-toast";
import { cn } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import Link from "next/link";

/**
 * AI Pharmacy Assistant Page
 * Features: Clinical Drug Search, Prescription Scanner, and Predictive Stock Analysis.
 */
export default function AiToolsPage() {
  const router = useRouter();
  const firestore = useFirestore();
  const { storeId, storeData, isLoadingSession, isAuthenticated, isDemo } = useSession();

  useEffect(() => {
    if (!isLoadingSession && !isAuthenticated) {
      router.push("/login");
    }
  }, [isLoadingSession, isAuthenticated, router]);
  
  const [medicineQuery, setMedicineQuery] = useState("");
  const [drugInfo, setDrugInfo] = useState<AiDrugInfoAssistantOutput | null>(null);
  const [inventoryReport, setInventoryReport] = useState<AiInventoryOptimizerOutput | null>(null);
  const [prescriptionData, setPrescriptionData] = useState<ScanPrescriptionOutput | null>(null);
  
  const [isDrugLoading, setIsDrugLoading] = useState(false);
  const [isInventoryLoading, setIsInventoryLoading] = useState(false);
  const [isScanLoading, setIsScanLoading] = useState(false);
  const [drugError, setDrugError] = useState<string | null>(null);

  const videoRef = useRef<HTMLVideoElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [capturedImage, setCapturedImage] = useState<string | null>(null);
  const [showCamera, setShowCamera] = useState(false);

  // API Key from store data
  const aiApiKey = storeData?.aiApiKey || null;

  const startCamera = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        setShowCamera(true);
      }
    } catch (err) {
      toast({ variant: "destructive", title: "Camera Denied", description: "Please enable camera access in browser." });
    }
  };

  const stopCamera = () => {
    if (videoRef.current?.srcObject) {
      const stream = videoRef.current.srcObject as MediaStream;
      stream.getTracks().forEach(track => track.stop());
      setShowCamera(false);
    }
  };

  const capturePhoto = () => {
    if (!videoRef.current) return;
    const canvas = document.createElement('canvas');
    canvas.width = videoRef.current.videoWidth;
    canvas.height = videoRef.current.videoHeight;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.drawImage(videoRef.current, 0, 0);
      const dataUri = canvas.toDataURL('image/jpeg');
      setCapturedImage(dataUri);
      stopCamera();
    }
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onloadend = () => setCapturedImage(reader.result as string);
      reader.readAsDataURL(file);
    }
  };

  const handleScanPrescription = async () => {
    if (!capturedImage) return;
    if (!aiApiKey) {
      toast({ variant: "destructive", title: "API Key Required", description: "Please add your Gemini API Key in Settings to use scanning." });
      return;
    }
    setIsScanLoading(true);
    setPrescriptionData(null);
    try {
      const result = await scanPrescription({ 
        photoDataUri: capturedImage,
        apiKey: aiApiKey
      });
      setPrescriptionData(result);
    } catch (error: any) {
      toast({ variant: "destructive", title: "OCR Failed", description: error.message });
    } finally {
      setIsScanLoading(false);
    }
  };

  const handleDrugSearch = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!medicineQuery.trim()) {
      toast({ title: "Name Required", description: "Please enter a medicine name." });
      return;
    }

    if (!aiApiKey) {
      setDrugError("API_KEY_MISSING");
      return;
    }
    
    setIsDrugLoading(true);
    setDrugError(null);
    setDrugInfo(null);

    try {
      const info = await getDrugInformation({ 
        medicineName: medicineQuery,
        apiKey: aiApiKey
      });
      setDrugInfo(info);
    } catch (error: any) {
      setDrugError(error.message);
      toast({
        variant: "destructive",
        title: "AI Search Failed",
        description: error.message || "Something went wrong with the AI service.",
      });
    } finally {
      setIsDrugLoading(false);
    }
  };

  const runInventoryAnalysis = async () => {
    if (!aiApiKey || !storeId) {
      toast({ variant: "destructive", title: "API Key Missing", description: "Add Gemini API Key in Settings to analyze stock trends." });
      return;
    }
    setIsInventoryLoading(true);
    try {
      const qMeds = query(collection(firestore, "medicines"), where("storeId", "==", storeId));
      const medsSnap = await getDocs(qMeds).catch(() => null);
      
      const qBills = query(
        collection(firestore, "bills"), 
        where("storeId", "==", storeId),
        orderBy("createdAt", "desc"), 
        limit(100)
      );
      const billsSnap = await getDocs(qBills).catch(() => null);

      if (!medsSnap || !billsSnap) throw new Error("Could not fetch necessary inventory data.");

      const currentStock = medsSnap.docs.map(doc => ({
        medicine_name: doc.data().name || "Item",
        quantity_in_stock: Number(doc.data().quantity) || 0
      }));

      const expiries = medsSnap.docs
        .filter(doc => doc.data().expiry)
        .map(doc => ({
          medicine_name: doc.data().name || "Item",
          expiry_date: doc.data().expiry
        }));

      const salesData: any[] = [];
      billsSnap.docs.forEach(doc => {
        const bill = doc.data();
        if (bill.items) {
          bill.items.forEach((item: any) => {
            salesData.push({
              medicine_name: item.name || "Item",
              quantity_sold: Number(item.qty) || 1,
              sale_date: bill.createdAt instanceof Timestamp ? bill.createdAt.toDate().toISOString() : new Date().toISOString()
            });
          });
        }
      });

      const result = await aiInventoryOptimizer({
        apiKey: aiApiKey,
        historicalSalesData: salesData,
        currentStockLevels: currentStock,
        medicineExpiryDates: expiries
      });
      
      setInventoryReport(result);
    } catch (error: any) {
      toast({ variant: "destructive", title: "AI Analysis Error", description: error.message });
    } finally {
      setIsInventoryLoading(false);
    }
  };

  if (isLoadingSession) return <div className="flex h-screen items-center justify-center bg-background"><Loader2 className="animate-spin text-primary h-10 w-10" /></div>;

  if (isDemo) {
    return (
      <div className="flex flex-col min-h-screen bg-background">
        <Sidebar />
        <main className="flex-1 p-4 md:p-8 pb-24 md:pb-8 flex items-center justify-center">
          <DemoLockedCard sectionName="AI Pharmacy Assistant" />
        </main>
        <BottomNav />
      </div>
    );
  }

  return (
    <div className="flex flex-col min-h-screen bg-background">
      <Sidebar />
      <main className="flex-1 p-4 md:p-8 pb-24 md:pb-8">
        <header className="mb-8 flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 text-primary mb-2">
              <Sparkles className="h-5 w-5" />
              <span className="font-bold text-sm tracking-widest uppercase">Smart AI Engine</span>
            </div>
            <h1 className="text-3xl font-black tracking-tight uppercase">AI Pharmacy Assistant</h1>
            <p className="text-muted-foreground font-medium">Use Clinical Intelligence to manage your store better.</p>
          </div>
          {!aiApiKey && (
            <Alert variant="destructive" className="max-w-md bg-amber-50 border-amber-200 text-amber-800 animate-pulse">
              <Key className="h-4 w-4 text-amber-600" />
              <AlertTitle className="text-xs font-bold uppercase">AI Key Not Found</AlertTitle>
              <AlertDescription className="text-[10px] font-bold">
                AI features are disabled. Add your Gemini API Key in Settings to start.
                <Link href="/settings" className="block mt-1 underline font-black text-amber-900">Configure Key Now →</Link>
              </AlertDescription>
            </Alert>
          )}
        </header>

        <Tabs defaultValue="drug-info" className="space-y-6">
          <TabsList className="bg-card border p-1 h-12 shadow-sm">
            <TabsTrigger value="drug-info" className="h-10 gap-2 px-6 font-bold">
              <Microscope className="h-4 w-4" /> Drug Intelligence
            </TabsTrigger>
            <TabsTrigger value="prescription" className="h-10 gap-2 px-6 font-bold">
              <FileText className="h-4 w-4" /> OCR Scanner
            </TabsTrigger>
            <TabsTrigger value="inventory" className="h-10 gap-2 px-6 font-bold">
              <BarChart2 className="h-4 w-4" /> Predictive Stock
            </TabsTrigger>
          </TabsList>

          <TabsContent value="drug-info" className="space-y-6">
            <Card className="shadow-md border-none">
              <CardHeader>
                <CardTitle>Clinical Drug Search</CardTitle>
                <CardDescription>Analyze medicine composition, uses, and side effects using AI.</CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <form onSubmit={handleDrugSearch} className="flex gap-2">
                  <div className="relative flex-1">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                    <Input 
                      placeholder="Enter drug name (e.g. Paracetamol, Metformin)..." 
                      className="pl-10 h-12 border-primary/20 font-bold"
                      value={medicineQuery}
                      onChange={(e) => setMedicineQuery(e.target.value)}
                    />
                  </div>
                  <Button type="submit" disabled={isDrugLoading || !medicineQuery.trim()} className="gap-2 h-12 px-8 font-bold shadow-lg">
                    {isDrugLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : <><Sparkles className="h-4 w-4" /> Analyze</>}
                  </Button>
                </form>

                {drugError && (
                  <Alert variant="destructive" className="border-l-4 border-l-red-600 bg-red-50/50">
                    <AlertCircle className="h-5 w-5" />
                    <AlertTitle className="font-black uppercase text-xs">Analysis Error</AlertTitle>
                    <AlertDescription className="text-sm mt-2">
                      {drugError === "API_KEY_MISSING" ? (
                        <div>
                          <p><strong>Gemini API Key is missing.</strong> You must add your free API Key in the Settings page to use AI Search.</p>
                          <Button asChild size="sm" variant="outline" className="mt-3 font-bold border-red-200">
                            <Link href="/settings">Go to Settings</Link>
                          </Button>
                        </div>
                      ) : (
                        <p>{drugError}</p>
                      )}
                    </AlertDescription>
                  </Alert>
                )}

                {isDrugLoading && (
                  <div className="space-y-4 pt-4">
                    <Skeleton className="h-8 w-1/3" />
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                      <Skeleton className="h-32 w-full rounded-xl" />
                      <Skeleton className="h-32 w-full rounded-xl" />
                      <Skeleton className="h-32 w-full rounded-xl" />
                    </div>
                  </div>
                )}

                {drugInfo && !isDrugLoading && (
                  <div className="space-y-6 pt-4 border-t animate-in fade-in slide-in-from-top-4 duration-500">
                    <div className="flex items-center gap-3">
                      <Badge className="bg-primary text-lg h-10 px-4 font-black uppercase">{drugInfo.medicineName}</Badge>
                      <span className="text-[10px] font-black text-muted-foreground uppercase tracking-tighter italic">Verified Clinical Result</span>
                    </div>
                    <div className="grid md:grid-cols-3 gap-6">
                      <div className="space-y-3 p-5 bg-blue-50/50 rounded-2xl border border-blue-100 shadow-sm">
                        <h4 className="font-black text-xs uppercase tracking-widest text-blue-700 flex items-center gap-2">
                          <CheckCircle2 className="h-4 w-4" /> Common Uses
                        </h4>
                        <p className="text-sm leading-relaxed text-blue-900/80 font-medium">{drugInfo.uses}</p>
                      </div>
                      <div className="space-y-3 p-5 bg-amber-50/50 rounded-2xl border border-amber-100 shadow-sm">
                        <h4 className="font-black text-xs uppercase tracking-widest text-amber-700 flex items-center gap-2">
                          <AlertCircle className="h-4 w-4" /> Side Effects
                        </h4>
                        <p className="text-sm leading-relaxed text-amber-900/80 font-medium">{drugInfo.sideEffects}</p>
                      </div>
                      <div className="space-y-3 p-5 bg-red-50/50 rounded-2xl border border-red-100 shadow-sm">
                        <h4 className="font-black text-xs uppercase tracking-widest text-red-700 flex items-center gap-2">
                          <Info className="h-4 w-4" /> Drug Interactions
                        </h4>
                        <p className="text-sm leading-relaxed text-red-900/80 font-medium">{drugInfo.drugInteractions}</p>
                      </div>
                    </div>
                  </div>
                )}
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="prescription" className="space-y-6">
            <Card className="shadow-md border-none">
              <CardHeader>
                <CardTitle>AI Prescription Scanner</CardTitle>
                <CardDescription>Convert handwritten doctor notes into digital medicine entries.</CardDescription>
              </CardHeader>
              <CardContent className="space-y-6">
                {!capturedImage && !showCamera && (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <Button onClick={startCamera} variant="outline" className="h-40 flex-col gap-3 rounded-2xl border-dashed border-primary/30 hover:bg-primary/5 hover:border-primary">
                      <Camera className="h-10 w-10 text-primary" />
                      <div className="text-center">
                        <p className="font-black uppercase tracking-tight">Open Camera</p>
                        <p className="text-[10px] text-muted-foreground">Take a live photo of the prescription</p>
                      </div>
                    </Button>
                    <Button onClick={() => fileInputRef.current?.click()} variant="outline" className="h-40 flex-col gap-3 rounded-2xl border-dashed border-primary/30 hover:bg-primary/5 hover:border-primary">
                      <Upload className="h-10 w-10 text-primary" />
                      <div className="text-center">
                        <p className="font-black uppercase tracking-tight">Upload Image</p>
                        <p className="text-[10px] text-muted-foreground">JPEG or PNG format recommended</p>
                      </div>
                      <input type="file" ref={fileInputRef} className="hidden" accept="image/*" onChange={handleFileUpload} />
                    </Button>
                  </div>
                )}

                {showCamera && (
                  <div className="space-y-4">
                    <div className="relative overflow-hidden rounded-2xl border-4 border-primary/20 bg-black shadow-2xl aspect-video">
                      <video ref={videoRef} className="w-full h-full object-cover" autoPlay muted />
                      <div className="absolute inset-0 border-2 border-white/20 pointer-events-none flex items-center justify-center">
                        <div className="w-2/3 h-1/2 border border-white/40 border-dashed" />
                      </div>
                    </div>
                    <div className="flex gap-3">
                      <Button onClick={capturePhoto} className="font-black h-12 uppercase tracking-widest flex-1">Capture Photo</Button>
                      <Button onClick={stopCamera} variant="outline" className="h-12 font-black uppercase">Cancel</Button>
                    </div>
                  </div>
                )}

                {capturedImage && (
                  <div className="space-y-4">
                    <div className="relative max-w-md mx-auto">
                      <img src={capturedImage} alt="Prescription" className="rounded-2xl border-4 border-primary/10 shadow-xl" />
                      <Button variant="destructive" size="icon" className="absolute -top-3 -right-3 rounded-full shadow-lg" onClick={() => setCapturedImage(null)}>
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </div>
                    <Button onClick={handleScanPrescription} disabled={isScanLoading} className="w-full h-14 text-lg font-black uppercase tracking-widest gap-2 shadow-2xl">
                      {isScanLoading ? <Loader2 className="animate-spin h-5 w-5" /> : <><Sparkles className="h-5 w-5" /> Scan Prescription</>}
                    </Button>
                  </div>
                )}

                {prescriptionData && (
                  <div className="space-y-6 animate-in fade-in zoom-in-95 duration-500">
                    <Alert className="bg-green-50 border-green-200">
                      <CheckCircle2 className="h-4 w-4 text-green-600" />
                      <AlertTitle className="text-green-800 font-bold uppercase text-xs">Extraction Complete</AlertTitle>
                      <AlertDescription className="text-green-700 text-xs">{prescriptionData.summary}</AlertDescription>
                    </Alert>

                    <div className="grid gap-3">
                      {prescriptionData.medicines.map((med, idx) => (
                        <div key={idx} className="p-4 border rounded-2xl bg-card shadow-sm flex items-center justify-between">
                          <div>
                            <p className="font-black text-lg text-primary uppercase">{med.name}</p>
                            <p className="text-[10px] font-bold text-muted-foreground uppercase">Dosage: {med.dosage}</p>
                          </div>
                          <Badge variant="outline" className={cn(
                            "font-black text-[9px] uppercase",
                            med.confidence === 'High' ? "text-green-600 border-green-200 bg-green-50" : "text-amber-600 border-amber-200 bg-amber-50"
                          )}>
                            {med.confidence} Match
                          </Badge>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="inventory" className="space-y-6">
            <Card className="shadow-md border-none">
              <CardHeader>
                <CardTitle>AI Stock Optimizer</CardTitle>
                <CardDescription>Predictive analysis based on historical sales and expiry dates.</CardDescription>
              </CardHeader>
              <CardContent className="space-y-6">
                <div className="bg-muted/30 p-12 rounded-3xl border-2 border-dashed text-center">
                  <div className="h-20 w-20 bg-primary/10 rounded-full flex items-center justify-center mx-auto mb-6">
                    <BrainCircuit className="h-10 w-10 text-primary" />
                  </div>
                  <h3 className="text-lg font-black uppercase tracking-tight mb-2">Inventory Intelligence</h3>
                  <p className="font-bold text-muted-foreground mb-8 uppercase tracking-widest text-[10px] max-w-xs mx-auto">AI will analyze last 100 bills and current stock to suggest reorders.</p>
                  <Button onClick={runInventoryAnalysis} disabled={isInventoryLoading} className="gap-3 px-12 h-16 font-black uppercase text-lg shadow-2xl">
                    {isInventoryLoading ? <Loader2 className="h-6 w-6 animate-spin" /> : <><Sparkles className="h-6 w-6" /> Run Smart Analysis</>}
                  </Button>
                </div>

                {inventoryReport && (
                  <div className="space-y-8 pt-4 animate-in fade-in slide-in-from-bottom-4 duration-700">
                    <div className="p-6 bg-primary/5 border border-primary/20 rounded-3xl shadow-sm">
                      <h4 className="font-black text-xs text-primary mb-3 flex items-center gap-2 uppercase tracking-widest"><Info className="h-4 w-4" /> Strategy Summary</h4>
                      <p className="text-sm leading-relaxed font-medium">{inventoryReport.overallSummary}</p>
                    </div>

                    <div className="grid md:grid-cols-2 gap-8">
                      <div className="space-y-5">
                        <h4 className="font-black text-xs uppercase tracking-widest flex items-center gap-2 text-amber-600"><Sparkles className="h-4 w-4" /> Reorder Suggestions</h4>
                        <div className="space-y-3">
                          {inventoryReport.reorderSuggestions.map((item, idx) => (
                            <div key={idx} className="p-5 border rounded-2xl bg-card shadow-sm border-l-4 border-l-amber-500">
                              <div className="flex justify-between items-start mb-2">
                                <span className="font-black text-lg text-primary uppercase tracking-tighter">{item.medicine_name}</span>
                                <Badge className="font-black bg-amber-100 text-amber-700">Qty: {item.suggested_quantity}</Badge>
                              </div>
                              <p className="text-[11px] text-muted-foreground font-bold italic">"{item.reason}"</p>
                            </div>
                          ))}
                        </div>
                      </div>

                      <div className="space-y-5">
                        <h4 className="font-black text-xs uppercase tracking-widest flex items-center gap-2 text-blue-500"><BarChart2 className="h-4 w-4" /> Market Trends</h4>
                        <div className="space-y-3">
                          {inventoryReport.demandFluctuations.map((item, idx) => (
                            <div key={idx} className="p-5 border rounded-2xl bg-card shadow-sm border-l-4 border-l-blue-500">
                              <div className="flex justify-between items-center mb-2">
                                <span className="font-black text-lg uppercase tracking-tighter">{item.medicine_name}</span>
                                <Badge variant="outline" className="text-blue-600 border-blue-200 font-black text-[9px] uppercase px-2">{item.trend}</Badge>
                              </div>
                              <p className="text-xs font-medium">{item.notes}</p>
                            </div>
                          ))}
                        </div>
                      </div>
                    </div>
                  </div>
                )}
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>
      </main>
      <BottomNav />
    </div>
  );
}
