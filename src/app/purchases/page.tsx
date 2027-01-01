
"use client";

import { useState, useMemo, useEffect, Suspense } from "react";
import { Sidebar, BottomNav } from "@/components/layout/Navbar";
import { 
  Card, 
  CardContent, 
  CardHeader, 
  CardTitle,
  CardFooter 
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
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
  Trash2, 
  Loader2, 
  ShoppingCart, 
  Truck, 
  Plus, 
  CheckCircle2, 
  AlertCircle 
} from "lucide-react";
import { 
  Select, 
  SelectContent, 
  SelectItem, 
  SelectTrigger, 
  SelectValue 
} from "@/components/ui/select";
import { 
  Dialog, 
  DialogContent, 
  DialogHeader, 
  DialogTitle,
  DialogFooter
} from "@/components/ui/dialog";
import { toast } from "@/hooks/use-toast";
import { getFirebase, errorEmitter, FirestorePermissionError, useSession } from "@/firebase";
import { DEMO_MEDICINES, DEMO_SUPPLIERS, DEMO_STORE_DATA, notifyDemoRestricted } from "@/lib/demo-data";
import { collection, serverTimestamp, onSnapshot, query, doc, writeBatch, increment, where } from "firebase/firestore";
import { Separator } from "@/components/ui/separator";
import { cn } from "@/lib/utils";
import Link from "next/link";
import { useSearchParams } from "next/navigation";

/**
 * Enhanced Purchase Stock Entry with Tax
 */
function PurchasesContent() {
  const { firestore } = getFirebase();
  const { storeId, user, isLoadingSession, isDemo } = useSession();
  const searchParams = useSearchParams();
  
  const [availableMedicines, setAvailableMedicines] = useState<any[]>([]);
  const [allSuppliers, setAllSuppliers] = useState<any[]>([]);
  const [purchaseCart, setPurchaseCart] = useState<{ 
    id: string; 
    name: string; 
    pPrice: number; 
    sPrice: number;
    qty: number;
    batch: string;
    expiry: string;
    category: string;
  }[]>([]);
  
  const [selectedSupplier, setSelectedSupplier] = useState<any>(null);
  const [supplierSearch, setSupplierSearch] = useState("");
  const [paymentMethod, setPaymentMethod] = useState("cash");
  const [searchMedicine, setSearchMedicine] = useState("");
  const [isProcessing, setIsProcessing] = useState(false);
  const [isPreviewOpen, setIsPreviewOpen] = useState(false);
  
  const [storeConfig, setStoreConfig] = useState({
    currency: "₹",
    taxRate: 18
  });

  // Handle incoming search from dashboard
  useEffect(() => {
    const medSearch = searchParams.get('search');
    if (medSearch) {
      setSearchMedicine(medSearch);
    }
  }, [searchParams]);

  // Sync Settings
  useEffect(() => {
    if (isDemo) {
      setStoreConfig({
        currency: DEMO_STORE_DATA.currency,
        taxRate: DEMO_STORE_DATA.taxRate
      });
      return;
    }
    if (!storeId || !user || isLoadingSession) return;
    const unsubscribe = onSnapshot(doc(firestore, "stores", storeId), (snapshot) => {
      if (snapshot.exists()) {
        const data = snapshot.data();
        setStoreConfig({
          currency: data.currency || "₹",
          taxRate: Number(data.taxRate) || 0
        });
      }
    }, (error) => {
      console.error("Error fetching store config:", error);
    });
    return () => unsubscribe();
  }, [firestore, storeId, user, isLoadingSession, isDemo]);

  // Sync Medicines List (Filtered by Store)
  useEffect(() => {
    if (isDemo) {
      setAvailableMedicines([...DEMO_MEDICINES].sort((a, b) => a.name.localeCompare(b.name)));
      return;
    }
    if (!storeId || !user || isLoadingSession) return;
    const q = query(collection(firestore, "medicines"), where("storeId", "==", storeId));
    const unsubscribe = onSnapshot(q, (snapshot) => {
      const data = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
      data.sort((a: any, b: any) => (a.name || "").localeCompare(b.name || ""));
      setAvailableMedicines(data);
    }, (error) => {
      console.error("Error fetching available medicines:", error);
    });
    return () => unsubscribe();
  }, [firestore, storeId, user, isLoadingSession, isDemo]);

  // Sync Suppliers List (Filtered by Store)
  useEffect(() => {
    if (isDemo) {
      setAllSuppliers([...DEMO_SUPPLIERS].sort((a, b) => a.name.localeCompare(b.name)));
      return;
    }
    if (!storeId || !user || isLoadingSession) return;
    const q = query(collection(firestore, "suppliers"), where("storeId", "==", storeId));
    const unsubscribe = onSnapshot(q, (snapshot) => {
      const data = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
      data.sort((a: any, b: any) => (a.name || "").localeCompare(b.name || ""));
      setAllSuppliers(data);
    }, (error) => {
      console.error("Error fetching suppliers:", error);
    });
    return () => unsubscribe();
  }, [firestore, storeId, user, isLoadingSession, isDemo]);

  const filteredMedicines = useMemo(() => {
    const queryStr = searchMedicine.toLowerCase().trim();
    if (!queryStr) return [];
    return availableMedicines.filter(m => m.name.toLowerCase().includes(queryStr));
  }, [availableMedicines, searchMedicine]);

  const filteredSuppliers = useMemo(() => {
    const queryStr = supplierSearch.toLowerCase().trim();
    if (!queryStr) return [];
    return allSuppliers.filter(s => s.name.toLowerCase().includes(queryStr));
  }, [allSuppliers, supplierSearch]);

  const subtotal = useMemo(() => purchaseCart.reduce((acc, item) => acc + (item.pPrice * item.qty), 0), [purchaseCart]);
  const taxAmount = subtotal * (storeConfig.taxRate / 100);
  const totalAmount = subtotal + taxAmount;

  const addToCart = (medicine: any) => {
    setPurchaseCart(prev => {
      const existing = prev.find(item => item.id === medicine.id);
      if (existing) {
        return prev.map(item => item.id === medicine.id ? { ...item, qty: item.qty + 1 } : item);
      }
      return [...prev, { 
        id: medicine.id, 
        name: medicine.name, 
        pPrice: Number(medicine.pPrice) || 0, 
        sPrice: Number(medicine.sPrice) || 0,
        qty: 1,
        batch: medicine.batch || "",
        expiry: medicine.expiry || "",
        category: medicine.category || "General"
      }];
    });
    setSearchMedicine("");
  };

  const updateCartItem = (id: string, field: string, value: any) => {
    setPurchaseCart(prev => prev.map(item => item.id === id ? { ...item, [field]: value } : item));
  };

  const handleCompletePurchase = async () => {
    if (isDemo) {
      notifyDemoRestricted("Recording stock purchases");
      return;
    }
    if (purchaseCart.length === 0 || !selectedSupplier || !storeId) {
      toast({ title: "Missing Information", description: "Select a supplier and add items to purchase.", variant: "destructive" });
      return;
    }
    setIsProcessing(true);

    const batch = writeBatch(firestore);
    
    purchaseCart.forEach(item => {
      // 1. Update Medicine Stock
      const medRef = doc(firestore, "medicines", item.id);
      batch.update(medRef, {
        quantity: increment(item.qty),
        pPrice: item.pPrice,
        sPrice: item.sPrice,
        batch: item.batch,
        expiry: item.expiry,
        category: item.category
      });

      // 2. Create Purchase Record
      // We distribute the total tax proportionally to each item record
      const itemSubtotal = item.qty * item.pPrice;
      const itemTax = itemSubtotal * (storeConfig.taxRate / 100);
      const itemTotal = itemSubtotal + itemTax;

      const purchaseData = {
        storeId: storeId,
        supplierId: selectedSupplier.id,
        supplierName: selectedSupplier.name,
        medicineName: item.name,
        quantity: item.qty,
        unitPrice: item.pPrice,
        subtotal: itemSubtotal,
        taxRate: storeConfig.taxRate,
        taxAmount: itemTax,
        totalAmount: itemTotal,
        paidAmount: paymentMethod === "cash" ? itemTotal : 0,
        status: paymentMethod === "cash" ? "paid" : "pending",
        createdAt: serverTimestamp()
      };
      const purchRef = doc(collection(firestore, "purchases"));
      batch.set(purchRef, purchaseData);
    });

    batch.commit()
      .then(() => {
        toast({ title: "Stock Updated", description: "Purchase recorded and inventory updated successfully." });
        setPurchaseCart([]);
        setSelectedSupplier(null);
        setSupplierSearch("");
        setIsPreviewOpen(true);
      })
      .catch((err: any) => {
        errorEmitter.emit('permission-error', new FirestorePermissionError({
          path: 'purchases',
          operation: 'write'
        }));
      })
      .finally(() => {
        setIsProcessing(false);
      });
  };

  return (
    <div className="flex flex-col min-h-screen bg-background">
      <Sidebar />
      <main className="flex-1 p-4 md:p-8 pb-24 md:pb-8">
        <header className="mb-8">
          <h1 className="text-3xl font-bold tracking-tight uppercase">Purchase Stock Entry</h1>
          <p className="text-muted-foreground font-medium">Add new stock with tax calculation to your inventory.</p>
        </header>

        <div className="grid gap-6 lg:grid-cols-3">
          <div className="lg:col-span-2 space-y-6">
            <Card className="shadow-sm border-none bg-card/50">
              <CardContent className="grid gap-4 md:grid-cols-2 pt-6">
                <div className="space-y-2 relative">
                  <Label className="text-[10px] font-black uppercase opacity-60">Select Supplier (Vendor)</Label>
                  <div className="relative">
                    <Truck className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                    <Input 
                      placeholder="Search vendor..." 
                      value={selectedSupplier ? selectedSupplier.name : supplierSearch} 
                      onChange={(e) => {
                        setSupplierSearch(e.target.value);
                        if (selectedSupplier) setSelectedSupplier(null);
                      }} 
                      className="pl-10 h-12 border-primary/20 font-bold"
                    />
                    {supplierSearch && !selectedSupplier && (
                      <div className="absolute top-full left-0 right-0 mt-2 bg-popover border rounded-xl shadow-2xl z-50 overflow-hidden max-h-48 overflow-y-auto">
                        {filteredSuppliers.map(s => (
                          <button 
                            key={s.id} 
                            className="w-full text-left px-4 py-3 hover:bg-accent border-b last:border-0" 
                            onClick={() => {
                              setSelectedSupplier(s);
                              setSupplierSearch("");
                            }}
                          >
                            <div className="font-bold">{s.name}</div>
                            <div className="text-[10px] text-muted-foreground uppercase">{s.phone}</div>
                          </button>
                        ))}
                        {filteredSuppliers.length === 0 && (
                          <div className="p-4 text-center text-xs text-muted-foreground">
                            Vendor not found. <Link href="/suppliers" className="text-primary font-bold underline">Add New Vendor</Link>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                </div>
                <div className="space-y-2">
                  <Label className="text-[10px] font-black uppercase opacity-60">Payment for Stock</Label>
                  <Select value={paymentMethod} onValueChange={setPaymentMethod}>
                    <SelectTrigger className="h-12 border-primary/20 font-bold">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="cash">Full Cash (Paid)</SelectItem>
                      <SelectItem value="credit" className="text-red-600 font-bold">Credit Purchase (Due)</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </CardContent>
            </Card>

            <Card className="shadow-md border-none overflow-hidden">
              <CardHeader className="flex flex-row items-center justify-between pb-4 border-b bg-muted/20">
                <CardTitle className="text-lg flex items-center gap-2">
                  <ShoppingCart className="h-5 w-5 text-primary" /> Stock Cart
                </CardTitle>
                <div className="relative w-64">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                  <Input 
                    placeholder="Search medicine to restock..." 
                    className="pl-10 h-10 border-primary/20 font-bold" 
                    value={searchMedicine} 
                    onChange={(e) => setSearchMedicine(e.target.value)} 
                  />
                  {searchMedicine && (
                    <div className="absolute top-full left-0 right-0 mt-2 bg-popover border rounded-xl shadow-2xl z-50 overflow-hidden max-h-72 overflow-y-auto animate-in fade-in slide-in-from-top-2">
                      {filteredMedicines.map(m => (
                        <button 
                          key={m.id} 
                          className="w-full text-left px-4 py-3 hover:bg-accent flex justify-between items-center border-b last:border-0" 
                          onClick={() => addToCart(m)}
                        >
                          <div className="flex flex-col">
                            <span className="font-bold">{m.name}</span>
                            <span className="text-[10px] font-bold text-muted-foreground">Current Stock: {m.quantity}</span>
                          </div>
                          <Plus className="h-4 w-4 text-primary" />
                        </button>
                      ))}
                      {filteredMedicines.length === 0 && (
                        <div className="p-6 text-center text-sm text-muted-foreground">
                          Not in system? <Link href="/medicines" className="text-primary underline">Add New Product First</Link>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </CardHeader>
              <CardContent className="p-0">
                <div className="overflow-x-auto">
                  <Table>
                    <TableHeader className="bg-muted/30">
                      <TableRow>
                        <TableHead className="pl-6 text-[10px] font-black uppercase">Medicine Item</TableHead>
                        <TableHead className="text-center w-[100px] text-[10px] font-black uppercase">Qty</TableHead>
                        <TableHead className="text-center text-[10px] font-black uppercase">P.Price</TableHead>
                        <TableHead className="text-center text-[10px] font-black uppercase">S.Price</TableHead>
                        <TableHead className="text-center text-[10px] font-black uppercase">Details</TableHead>
                        <TableHead className="w-[50px]"></TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {purchaseCart.map(item => (
                        <TableRow key={item.id} className="h-16">
                          <TableCell className="font-black text-primary pl-6 uppercase text-xs">{item.name}</TableCell>
                          <TableCell>
                            <Input 
                              type="text"
                              inputMode="numeric"
                              value={item.qty === 0 ? "" : item.qty} 
                              onChange={(e) => {
                                const val = e.target.value === "" ? 0 : parseInt(e.target.value) || 0;
                                updateCartItem(item.id, 'qty', val);
                              }} 
                              onBlur={(e) => {
                                if (parseInt(e.target.value) <= 0 || !e.target.value) {
                                  updateCartItem(item.id, 'qty', 1);
                                }
                              }}
                              className="h-9 w-20 mx-auto text-center font-bold border-primary/10 [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none" 
                            />
                          </TableCell>
                          <TableCell>
                            <Input 
                              type="number" 
                              value={item.pPrice} 
                              onChange={(e) => updateCartItem(item.id, 'pPrice', parseFloat(e.target.value) || 0)} 
                              className="h-9 w-24 mx-auto text-center font-black [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none" 
                            />
                          </TableCell>
                          <TableCell>
                            <Input 
                              type="number" 
                              value={item.sPrice} 
                              onChange={(e) => updateCartItem(item.id, 'sPrice', parseFloat(e.target.value) || 0)} 
                              className="h-9 w-24 mx-auto text-center font-bold [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none" 
                            />
                          </TableCell>
                          <TableCell className="space-y-1">
                            <Input 
                              placeholder="Batch" 
                              value={item.batch} 
                              onChange={(e) => updateCartItem(item.id, 'batch', e.target.value)} 
                              className="h-7 text-[10px] font-bold" 
                            />
                            <Input 
                              type="date" 
                              value={item.expiry} 
                              onChange={(e) => updateCartItem(item.id, 'expiry', e.target.value)} 
                              className="h-7 text-[10px] font-bold" 
                            />
                          </TableCell>
                          <TableCell className="pr-6">
                            <Button variant="ghost" size="icon" className="h-8 w-8 text-destructive" onClick={() => setPurchaseCart(prev => prev.filter(i => i.id !== item.id))}>
                              <Trash2 className="h-4 w-4" />
                            </Button>
                          </TableCell>
                        </TableRow>
                      ))}
                      {purchaseCart.length === 0 && (
                        <TableRow>
                          <TableCell colSpan={6} className="h-48 text-center text-muted-foreground italic">
                            Cart is empty. Search and add items from stock summary or search box.
                          </TableCell>
                        </TableRow>
                      )}
                    </TableBody>
                  </Table>
                </div>
              </CardContent>
            </Card>
          </div>

          <div className="space-y-6">
            <Card className={cn(
              "text-white shadow-2xl border-none transition-colors",
              paymentMethod === 'credit' ? "bg-red-600" : "bg-primary"
            )}>
              <CardHeader>
                <CardTitle className="text-xl font-black uppercase tracking-widest">Order Summary</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4 pt-4">
                <div className="flex justify-between text-xs font-black uppercase opacity-70">
                  <span>Vendor:</span>
                  <span>{selectedSupplier?.name || "None Selected"}</span>
                </div>
                <div className="flex justify-between text-xs font-black uppercase opacity-70">
                  <span>Subtotal:</span>
                  <span>{storeConfig.currency}{subtotal.toLocaleString()}</span>
                </div>
                <div className="flex justify-between text-xs font-black uppercase opacity-70">
                  <span>Tax ({storeConfig.taxRate}%):</span>
                  <span>{storeConfig.currency}{taxAmount.toLocaleString()}</span>
                </div>
                <Separator className="bg-white/20" />
                <div className="flex justify-between text-3xl font-black">
                  <span>TOTAL</span>
                  <span>{storeConfig.currency}{totalAmount.toLocaleString()}</span>
                </div>
              </CardContent>
              <CardFooter className="pt-4 pb-8">
                <Button 
                  className="w-full bg-white text-primary font-black text-lg h-16 hover:bg-white/90 shadow-xl rounded-xl" 
                  onClick={handleCompletePurchase}
                  disabled={isProcessing || purchaseCart.length === 0 || !selectedSupplier}
                >
                  {isProcessing ? <Loader2 className="animate-spin h-6 w-6" /> : "RECORD PURCHASE"}
                </Button>
              </CardFooter>
            </Card>

            <div className="p-5 bg-muted/50 border border-dashed rounded-2xl flex items-start gap-3">
              <AlertCircle className="h-5 w-5 text-primary shrink-0 mt-0.5" />
              <p className="text-[10px] text-muted-foreground font-bold uppercase leading-relaxed">
                Recording this purchase will immediately increase stock inventory. Tax is calculated based on your store's default rate.
              </p>
            </div>
          </div>
        </div>

        <Dialog open={isPreviewOpen} onOpenChange={setIsPreviewOpen}>
          <DialogContent className="sm:max-w-md text-center py-10">
            <div className="h-20 w-20 bg-green-100 text-green-600 rounded-full flex items-center justify-center mx-auto mb-6 shadow-inner">
              <CheckCircle2 className="h-10 w-10" />
            </div>
            <DialogHeader>
              <DialogTitle className="text-3xl font-black text-center uppercase tracking-tighter">STOCK LOADED!</DialogTitle>
            </DialogHeader>
            <p className="text-muted-foreground mt-2 font-medium">Inventory updated successfully. Tax records and vendor ledger synced.</p>
            <DialogFooter className="mt-8">
              <Button className="w-full h-12 text-lg font-black uppercase shadow-xl" onClick={() => setIsPreviewOpen(false)}>
                DISMISS
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </main>
      <BottomNav />
    </div>
  );
}

export default function PurchasesPage() {
  return (
    <Suspense fallback={<div className="flex h-screen items-center justify-center"><Loader2 className="animate-spin text-primary" /></div>}>
      <PurchasesContent />
    </Suspense>
  );
}
