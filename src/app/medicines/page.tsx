
"use client";

import { useState, useEffect, useMemo } from "react";
import { Sidebar, BottomNav } from "@/components/layout/Navbar";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { 
  Table, 
  TableBody, 
  TableCell, 
  TableHead, 
  TableHeader, 
  TableRow 
} from "@/components/ui/table";
import { 
  Search, 
  Plus, 
  MoreVertical, 
  Edit2, 
  Trash2,
  Loader2,
  RefreshCcw,
  Pill,
  AlertTriangle,
  CalendarClock
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { 
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger
} from "@/components/ui/dropdown-menu";
import { 
  Dialog, 
  DialogContent, 
  DialogHeader, 
  DialogTitle,
  DialogFooter,
  DialogTrigger
} from "@/components/ui/dialog";
import { Skeleton } from "@/components/ui/skeleton";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { cn } from "@/lib/utils";
import { useFirestore, errorEmitter, FirestorePermissionError, useSession } from "@/firebase";
import { DEMO_MEDICINES, notifyDemoRestricted } from "@/lib/demo-data";
import { 
  collection, 
  query, 
  deleteDoc, 
  doc, 
  updateDoc,
  onSnapshot,
  serverTimestamp,
  addDoc,
  where
} from "firebase/firestore";
import { toast } from "@/hooks/use-toast";

/**
 * Enhanced Inventory Management
 * Removed Drug Intelligence as requested.
 */
export default function MedicinesPage() {
  const firestore = useFirestore();
  const { storeId, storeData, isLoadingSession, isDemo } = useSession();
  
  const [medicines, setMedicines] = useState<any[]>([]);
  const [searchQuery, setSearchQuery] = useState("");
  const [isEditDialogOpen, setIsEditDialogOpen] = useState(false);
  const [isAddDialogOpen, setIsAddDialogOpen] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [selectedMedicine, setSelectedMedicine] = useState<any>(null);

  const [formData, setFormData] = useState({
    name: "",
    category: "",
    batch: "",
    expiry: "",
    quantity: "",
    sPrice: "",
    pPrice: ""
  });

  const currency = storeData?.currency || "₹";

  useEffect(() => {
    if (isDemo) {
      const data = [...DEMO_MEDICINES].sort((a, b) => a.name.localeCompare(b.name));
      setMedicines(data);
      setIsLoading(false);
      return;
    }
    if (!storeId) return;

    const qMed = query(collection(firestore, "medicines"), where("storeId", "==", storeId));
    const unsubscribeMed = onSnapshot(qMed, (snapshot) => {
      const data = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
      data.sort((a: any, b: any) => (a.name || "").localeCompare(b.name || ""));
      setMedicines(data);
      setIsLoading(false);
    }, (err) => {
      setIsLoading(false);
      errorEmitter.emit('permission-error', new FirestorePermissionError({ path: 'medicines', operation: 'list' }));
    });

    return () => unsubscribeMed();
  }, [firestore, storeId, isDemo]);

  const handleUpdateMedicine = () => {
    if (isDemo) {
      notifyDemoRestricted("Editing medicines");
      return;
    }
    if (!selectedMedicine || !storeId) return;
    setIsSaving(true);
    const updateData = {
      name: formData.name.toUpperCase().trim(),
      quantity: Number(formData.quantity) || 0,
      sPrice: Number(formData.sPrice) || 0,
      pPrice: Number(formData.pPrice) || 0,
      updatedAt: serverTimestamp()
    };
    const docRef = doc(firestore, "medicines", selectedMedicine.id);
    updateDoc(docRef, updateData)
      .then(() => { 
        setIsEditDialogOpen(false); 
        resetForm(); 
        setIsSaving(false); 
        toast({ title: "Inventory Updated" }); 
      })
      .catch((err) => { 
        console.error("Medicine update error:", err);
        setIsSaving(false); 
        errorEmitter.emit('permission-error', new FirestorePermissionError({ path: docRef.path, operation: 'update', requestResourceData: updateData })); 
      });
  };

  const handleAddMedicine = () => {
    if (isDemo) {
      notifyDemoRestricted("Adding medicines");
      return;
    }
    if (!formData.name.trim() || !storeId) { toast({ variant: "destructive", title: "Name Required" }); return; }
    setIsSaving(true);
    const newData = {
      name: formData.name.toUpperCase().trim(),
      category: formData.category.trim() || "General",
      batch: formData.batch.trim() || "N/A",
      expiry: formData.expiry || "",
      quantity: Number(formData.quantity) || 0,
      sPrice: Number(formData.sPrice) || 0,
      pPrice: Number(formData.pPrice) || 0,
      storeId: storeId,
      createdAt: serverTimestamp()
    };
    addDoc(collection(firestore, "medicines"), newData)
      .then(() => { 
        setIsAddDialogOpen(false); 
        resetForm(); 
        setIsSaving(false); 
        toast({ title: "Product Added" }); 
      })
      .catch((err) => { 
        console.error("Medicine add error:", err);
        setIsSaving(false); 
        errorEmitter.emit('permission-error', new FirestorePermissionError({ path: 'medicines', operation: 'create', requestResourceData: newData })); 
      });
  };

  const handleDelete = (id: string) => {
    if (isDemo) {
      notifyDemoRestricted("Deleting medicines");
      return;
    }
    if (!confirm("Are you sure? This will remove the medicine from stock forever.")) return;
    deleteDoc(doc(firestore, "medicines", id))
      .then(() => toast({ title: "Deleted" }))
      .catch((err) => {
        console.error("Medicine delete error:", err);
        errorEmitter.emit('permission-error', new FirestorePermissionError({ path: `medicines/${id}`, operation: 'delete' }));
      });
  };

  const handleEditClick = (medicine: any) => {
    setSelectedMedicine(medicine);
    setFormData({
      name: medicine.name,
      category: medicine.category || "",
      batch: medicine.batch || "",
      expiry: medicine.expiry || "",
      quantity: String(medicine.quantity || 0),
      sPrice: String(medicine.sPrice || 0),
      pPrice: String(medicine.pPrice || 0)
    });
    setIsEditDialogOpen(true);
  };

  const resetForm = () => {
    setFormData({ name: "", category: "", batch: "", expiry: "", quantity: "", sPrice: "", pPrice: "" });
    setSelectedMedicine(null);
  };

  const filteredMedicines = useMemo(() => {
    const search = searchQuery.toLowerCase().trim();
    return medicines.filter(m => m.name?.toLowerCase().includes(search) || m.category?.toLowerCase().includes(search));
  }, [medicines, searchQuery]);

  const lowStockMeds = useMemo(() => filteredMedicines.filter(m => Number(m.quantity) < 20), [filteredMedicines]);
  
  const criticalExpiryMeds = useMemo(() => {
    const today = new Date();
    const nextMonth = new Date();
    nextMonth.setMonth(today.getMonth() + 1);
    return filteredMedicines.filter(m => m.expiry && new Date(m.expiry) <= nextMonth && new Date(m.expiry) >= today);
  }, [filteredMedicines]);

  const renderMedicineTable = (data: any[]) => (
    <Table>
      <TableHeader className="bg-muted/10">
        <TableRow>
          <TableHead className="pl-6 font-black uppercase text-[10px]">Medicine Details</TableHead>
          <TableHead className="font-black uppercase text-[10px]">Category</TableHead>
          <TableHead className="font-black uppercase text-[10px] text-center">In Stock</TableHead>
          <TableHead className="text-right font-black uppercase text-[10px]">Sell Price</TableHead>
          <TableHead className="w-[80px] pr-6"></TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {isLoading ? (
          [1,2,3,4].map(i => <TableRow key={i}><TableCell colSpan={5}><Skeleton className="h-12 w-full" /></TableCell></TableRow>)
        ) : data.length === 0 ? (
          <TableRow><TableCell colSpan={5} className="h-64 text-center text-muted-foreground italic">No medicines found in this view.</TableCell></TableRow>
        ) : (
          data.map((m: any) => {
            const isExpiring = m.expiry && new Date(m.expiry) < new Date(new Date().setMonth(new Date().getMonth() + 1));
            return (
              <TableRow key={m.id} className="hover:bg-muted/5 h-16">
                <TableCell className="font-black text-lg pl-6 uppercase tracking-tighter text-primary/80 leading-none">
                  <div className="flex flex-col">
                    <span>{m.name}</span>
                    <span className={cn("text-[9px] font-black mt-1", isExpiring ? "text-red-600" : "text-muted-foreground opacity-60")}>
                      BATCH: {m.batch} | EXP: {m.expiry || "N/A"}
                    </span>
                  </div>
                </TableCell>
                <TableCell><Badge variant="outline" className="font-bold text-[10px] uppercase">{m.category || "General"}</Badge></TableCell>
                <TableCell className="text-center">
                  <Badge className={cn(
                    "font-black px-3 h-7",
                    Number(m.quantity) < 20 ? "bg-red-600" : "bg-green-600"
                  )}>
                    {m.quantity}
                  </Badge>
                </TableCell>
                <TableCell className="text-right font-black text-xl text-primary">{currency}{Number(m.sPrice || 0).toFixed(2)}</TableCell>
                <TableCell className="pr-6">
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild><Button variant="ghost" size="icon" className="h-10 w-10 rounded-full"><MoreVertical className="h-5 w-5" /></Button></DropdownMenuTrigger>
                    <DropdownMenuContent align="end" className="w-56 rounded-xl shadow-2xl border-none">
                      <DropdownMenuItem onClick={() => handleEditClick(m)} className="gap-2 h-11 font-bold"><Edit2 className="h-4 w-4" /> Quick Edit</DropdownMenuItem>
                      <DropdownMenuItem onClick={() => handleDelete(m.id)} className="text-destructive gap-2 h-11 font-bold"><Trash2 className="h-4 w-4" /> Delete Stock</DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                </TableCell>
              </TableRow>
            )
          })
        )}
      </TableBody>
    </Table>
  );

  return (
    <div className="flex flex-col min-h-screen bg-background">
      <Sidebar />
      <main className="flex-1 p-4 md:p-8 pb-24 md:pb-8">
        <header className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-8">
          <div>
            <h1 className="text-3xl font-black uppercase tracking-tight">Medicine Inventory</h1>
            <p className="text-muted-foreground font-medium">Tracking <strong>{medicines.length}</strong> SKUs for your pharmacy.</p>
          </div>
          <div className="flex gap-2">
            <Dialog open={isAddDialogOpen} onOpenChange={setIsAddDialogOpen}>
              <DialogTrigger asChild>
                <Button className="gap-2 shadow-xl h-12 px-8 font-black bg-primary rounded-xl text-lg">
                  <Plus className="h-6 w-6" /> Add Product
                </Button>
              </DialogTrigger>
              <DialogContent className="max-w-md">
                <DialogHeader><DialogTitle className="text-2xl font-black uppercase">Stock Registration</DialogTitle></DialogHeader>
                <div className="grid gap-4 py-4">
                  <div className="grid gap-2"><Label className="text-[10px] font-black uppercase opacity-60">Medicine Name*</Label><Input value={formData.name} onChange={e => setFormData({...formData, name: e.target.value})} className="h-12 font-bold" /></div>
                  <div className="grid grid-cols-2 gap-4">
                    <div className="grid gap-2"><Label className="text-[10px] font-black uppercase opacity-60">Category</Label><Input value={formData.category} onChange={e => setFormData({...formData, category: e.target.value})} /></div>
                    <div className="grid gap-2"><Label className="text-[10px] font-black uppercase opacity-60">Stock Qty</Label><Input type="number" value={formData.quantity} onChange={e => setFormData({...formData, quantity: e.target.value})} /></div>
                  </div>
                  <div className="grid grid-cols-2 gap-4">
                    <div className="grid gap-2"><Label className="text-[10px] font-black uppercase opacity-60">Expiry Date</Label><Input type="date" value={formData.expiry} onChange={e => setFormData({...formData, expiry: e.target.value})} /></div>
                    <div className="grid gap-2"><Label className="text-[10px] font-black uppercase opacity-60">Batch No</Label><Input value={formData.batch} onChange={e => setFormData({...formData, batch: e.target.value})} /></div>
                  </div>
                  <div className="grid grid-cols-2 gap-4">
                    <div className="grid gap-2"><Label className="text-[10px] font-black uppercase opacity-60">Buy Price</Label><Input type="number" value={formData.pPrice} onChange={e => setFormData({...formData, pPrice: e.target.value})} /></div>
                    <div className="grid gap-2"><Label className="text-[10px] font-black uppercase opacity-60">Sell Price</Label><Input type="number" value={formData.sPrice} onChange={e => setFormData({...formData, sPrice: e.target.value})} /></div>
                  </div>
                </div>
                <DialogFooter><Button onClick={handleAddMedicine} disabled={isSaving || !formData.name} className="w-full h-14 font-black uppercase shadow-xl">Add to Stock</Button></DialogFooter>
              </DialogContent>
            </Dialog>
          </div>
        </header>

        <div className="bg-card border rounded-2xl overflow-hidden shadow-sm">
          <div className="p-4 border-b bg-muted/20 flex flex-col md:flex-row gap-4 items-center justify-between">
            <div className="relative w-full md:w-96">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input placeholder="Search medicines or categories..." className="pl-10 h-11 border-primary/20 rounded-xl" value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)} />
            </div>
            <div className="flex items-center gap-2 text-[10px] font-black text-muted-foreground uppercase">
              <RefreshCcw className={cn("h-3 w-3", isLoading && "animate-spin")} />
              {isLoading ? "Syncing..." : `${filteredMedicines.length} Products`}
            </div>
          </div>
          
          <Tabs defaultValue="all" className="w-full">
            <TabsList className="bg-muted/30 border-b rounded-none h-14 w-full justify-start px-4 gap-4 overflow-x-auto overflow-y-hidden">
              <TabsTrigger value="all" className="h-10 px-6 font-bold gap-2"><Pill className="h-4 w-4" /> Full List</TabsTrigger>
              <TabsTrigger value="low" className="h-10 px-6 font-bold gap-2 text-orange-600 data-[state=active]:bg-orange-50"><AlertTriangle className="h-4 w-4" /> Low Stock {lowStockMeds.length > 0 && <Badge variant="destructive" className="h-4 min-w-4 px-1">{lowStockMeds.length}</Badge>}</TabsTrigger>
              <TabsTrigger value="expiry" className="h-10 px-6 font-bold gap-2 text-red-600 data-[state=active]:bg-red-50"><CalendarClock className="h-4 w-4" /> Expiry Watch {criticalExpiryMeds.length > 0 && <Badge variant="destructive" className="h-4 min-w-4 px-1">{criticalExpiryMeds.length}</Badge>}</TabsTrigger>
            </TabsList>

            <TabsContent value="all" className="m-0">{renderMedicineTable(filteredMedicines)}</TabsContent>
            <TabsContent value="low" className="m-0">{renderMedicineTable(lowStockMeds)}</TabsContent>
            <TabsContent value="expiry" className="m-0">{renderMedicineTable(criticalExpiryMeds)}</TabsContent>
          </Tabs>
        </div>

        <Dialog open={isEditDialogOpen} onOpenChange={setIsEditDialogOpen}>
          <DialogContent className="max-w-md">
            <DialogHeader><DialogTitle className="font-black uppercase">Quick Edit: {selectedMedicine?.name}</DialogTitle></DialogHeader>
            <div className="grid gap-4 py-4">
              <div className="grid gap-2"><Label className="text-[10px] font-black uppercase opacity-60">Medicine Name</Label><Input value={formData.name} onChange={e => setFormData({...formData, name: e.target.value})} className="h-12 font-bold" /></div>
              <div className="grid gap-2"><Label className="text-[10px] font-black uppercase opacity-60">Current Stock</Label><Input type="number" value={formData.quantity} onChange={e => setFormData({...formData, quantity: e.target.value})} /></div>
              <div className="grid grid-cols-2 gap-4">
                <div className="grid gap-2"><Label className="text-[10px] font-black uppercase opacity-60">Buy Price</Label><Input type="number" value={formData.pPrice} onChange={e => setFormData({...formData, pPrice: e.target.value})} /></div>
                <div className="grid gap-2"><Label className="text-[10px] font-black uppercase opacity-60">Sell Price</Label><Input type="number" value={formData.sPrice} onChange={e => setFormData({...formData, sPrice: e.target.value})} /></div>
              </div>
            </div>
            <DialogFooter><Button onClick={handleUpdateMedicine} disabled={isSaving} className="w-full h-14 font-black uppercase shadow-xl">Apply Changes</Button></DialogFooter>
          </DialogContent>
        </Dialog>
      </main>
      <BottomNav />
    </div>
  );
}
