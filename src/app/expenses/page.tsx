"use client";

import { useState, useEffect, useMemo } from "react";
import { Sidebar, BottomNav } from "@/components/layout/Navbar";
import { DemoLockedCard } from "@/components/DemoRestrictionBanner";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Plus, Search, Loader2, WalletMinimal, Trash2, Calendar, Banknote, Edit2 } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { useFirestore, useSession, errorEmitter, FirestorePermissionError } from "@/firebase";
import { collection, onSnapshot, query, addDoc, doc, deleteDoc, where, serverTimestamp, Timestamp, updateDoc } from "firebase/firestore";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogFooter } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { toast } from "@/hooks/use-toast";
import { Skeleton } from "@/components/ui/skeleton";

const CATEGORIES = ["Rent", "Salary", "Electricity", "Cleaning", "Tea/Snacks", "Marketing", "Other"];

export default function ExpensesPage() {
  const firestore = useFirestore();
  const { storeId, storeData, isLoadingSession, isDemo } = useSession();
  
  const [expenses, setExpenses] = useState<any[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [isAddOpen, setIsAddOpen] = useState(false);
  const [isEditOpen, setIsEditOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedExpense, setSelectedExpense] = useState<any>(null);

  const [formData, setFormData] = useState({
    category: "Other",
    amount: "",
    description: "",
    date: new Date().toISOString().split('T')[0]
  });

  const currency = storeData?.currency || "₹";

  useEffect(() => {
    if (isDemo) {
      setIsLoading(false);
      return;
    }
    if (!storeId) return;
    const q = query(collection(firestore, "expenses"), where("storeId", "==", storeId));
    const unsubscribe = onSnapshot(q, (snapshot) => {
      const data = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
      data.sort((a: any, b: any) => {
        const timeA = a.createdAt instanceof Timestamp ? a.createdAt.toMillis() : new Date(a.date).getTime();
        const timeB = b.createdAt instanceof Timestamp ? b.createdAt.toMillis() : new Date(b.date).getTime();
        return timeB - timeA;
      });
      setExpenses(data);
      setIsLoading(false);
    }, (error) => {
      console.error("Error fetching expenses:", error);
      setIsLoading(false);
    });
    return () => unsubscribe();
  }, [firestore, storeId, isDemo]);

  const handleAddExpense = async () => {
    if (!formData.amount || !storeId) return;
    setIsSaving(true);
    const expenseData = { ...formData, amount: Number(formData.amount), storeId, createdAt: serverTimestamp() };
    addDoc(collection(firestore, "expenses"), expenseData)
      .then(() => { setIsAddOpen(false); resetForm(); toast({ title: "Expense Recorded" }); })
      .catch(() => errorEmitter.emit('permission-error', new FirestorePermissionError({ path: 'expenses', operation: 'create', requestResourceData: expenseData })))
      .finally(() => setIsSaving(false));
  };

  const handleEditClick = (expense: any) => {
    setSelectedExpense(expense);
    setFormData({ category: expense.category, amount: String(expense.amount), description: expense.description || "", date: expense.date });
    setIsEditOpen(true);
  };

  const handleUpdateExpense = async () => {
    if (!selectedExpense || !formData.amount || !storeId) return;
    setIsSaving(true);
    const updateData = { ...formData, amount: Number(formData.amount), updatedAt: serverTimestamp() };
    updateDoc(doc(firestore, "expenses", selectedExpense.id), updateData)
      .then(() => { setIsEditOpen(false); resetForm(); toast({ title: "Expense Updated" }); })
      .catch(() => errorEmitter.emit('permission-error', new FirestorePermissionError({ path: `expenses/${selectedExpense.id}`, operation: 'update', requestResourceData: updateData })))
      .finally(() => setIsSaving(false));
  };

  const handleDelete = (id: string) => {
    if (!confirm("Delete this record?")) return;
    deleteDoc(doc(firestore, "expenses", id))
      .then(() => toast({ title: "Deleted" }))
      .catch(() => errorEmitter.emit('permission-error', new FirestorePermissionError({ path: `expenses/${id}`, operation: 'delete' })));
  };

  const resetForm = () => {
    setFormData({ category: "Other", amount: "", description: "", date: new Date().toISOString().split('T')[0] });
    setSelectedExpense(null);
  };

  const filteredExpenses = expenses.filter(e => e.category.toLowerCase().includes(searchQuery.toLowerCase()) || e.description?.toLowerCase().includes(searchQuery.toLowerCase()));

  const totalMonthly = useMemo(() => {
    const now = new Date();
    return expenses.reduce((acc, e) => {
      const d = new Date(e.date);
      return (d.getMonth() === now.getMonth() && d.getFullYear() === now.getFullYear()) ? acc + Number(e.amount) : acc;
    }, 0);
  }, [expenses]);

  if (isLoadingSession) return <div className="flex h-screen items-center justify-center"><Loader2 className="animate-spin text-primary" /></div>;

  if (isDemo) {
    return (
      <div className="flex flex-col min-h-screen bg-background">
        <Sidebar />
        <main className="flex-1 p-4 md:p-8 pb-24">
          <DemoLockedCard sectionName="Daily Expenses" />
        </main>
        <BottomNav />
      </div>
    );
  }

  return (
    <div className="flex flex-col min-h-screen bg-background">
      <Sidebar />
      <main className="flex-1 p-4 md:p-8 pb-24">
        <header className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-8">
          <div>
            <h1 className="text-3xl font-black uppercase">Daily Expenses</h1>
            <p className="text-muted-foreground">Manage Shop Overheads</p>
          </div>
          <div className="flex gap-3">
            <Card className="bg-primary text-primary-foreground px-6 py-2 flex items-center gap-4">
              <div><p className="text-[9px] font-black uppercase opacity-70">Monthly</p><p className="text-xl font-black">{currency}{totalMonthly.toLocaleString()}</p></div>
              <Banknote className="h-8 w-8 opacity-20" />
            </Card>
            <Dialog open={isAddOpen} onOpenChange={v => { setIsAddOpen(v); if(!v) resetForm(); }}>
              <DialogTrigger asChild><Button className="h-14 px-8 font-black rounded-xl shadow-xl gap-2"><Plus className="h-5 w-5" /> New Expense</Button></DialogTrigger>
              <DialogContent>
                <DialogHeader><DialogTitle>Record Expense</DialogTitle></DialogHeader>
                <div className="grid gap-4 py-4">
                  <div className="grid gap-2"><Label>Category</Label>
                    <Select value={formData.category} onValueChange={v => setFormData({...formData, category: v})}>
                      <SelectTrigger><SelectValue /></SelectTrigger>
                      <SelectContent>{CATEGORIES.map(c => <SelectItem key={c} value={c}>{c}</SelectItem>)}</SelectContent>
                    </Select>
                  </div>
                  <div className="grid gap-2"><Label>Amount ({currency})</Label><Input type="number" value={formData.amount} onChange={e => setFormData({...formData, amount: e.target.value})} /></div>
                  <div className="grid gap-2"><Label>Date</Label><Input type="date" value={formData.date} onChange={e => setFormData({...formData, date: e.target.value})} /></div>
                  <div className="grid gap-2"><Label>Description</Label><Input placeholder="Electricity, Tea, etc." value={formData.description} onChange={e => setFormData({...formData, description: e.target.value})} /></div>
                </div>
                <DialogFooter><Button onClick={handleAddExpense} disabled={isSaving || !formData.amount} className="w-full h-12 font-bold">{isSaving ? <Loader2 className="animate-spin h-4 w-4" /> : "Record"}</Button></DialogFooter>
              </DialogContent>
            </Dialog>
          </div>
        </header>

        <div className="bg-card border rounded-2xl overflow-hidden shadow-sm">
          <div className="p-4 border-b bg-muted/20 flex items-center gap-4">
            <div className="relative flex-1 max-w-md">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input placeholder="Filter expenses..." className="pl-10 h-11" value={searchQuery} onChange={e => setSearchQuery(e.target.value)} />
            </div>
          </div>
          <Table>
            <TableHeader className="bg-muted/30">
              <TableRow>
                <TableHead className="pl-6 uppercase text-[10px] font-bold">Category & Date</TableHead>
                <TableHead className="uppercase text-[10px] font-bold">Note</TableHead>
                <TableHead className="text-right uppercase text-[10px] font-bold">Amount</TableHead>
                <TableHead className="text-right pr-6 uppercase text-[10px] font-bold">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {isLoading ? [1,2,3].map(i => <TableRow key={i}><TableCell colSpan={4}><Skeleton className="h-12 w-full" /></TableCell></TableRow>) : filteredExpenses.length === 0 ? <TableRow><TableCell colSpan={4} className="h-64 text-center text-muted-foreground italic">No records found.</TableCell></TableRow> : filteredExpenses.map(e => (
                <TableRow key={e.id} className="h-16 hover:bg-muted/5">
                  <TableCell className="pl-6"><div className="flex flex-col"><span className="font-black text-primary uppercase text-sm">{e.category}</span><span className="text-[10px] text-muted-foreground flex items-center gap-1"><Calendar className="h-2.5 w-2.5" /> {e.date}</span></div></TableCell>
                  <TableCell className="text-sm italic text-muted-foreground">{e.description || "--"}</TableCell>
                  <TableCell className="text-right font-black text-lg">{currency}{Number(e.amount).toFixed(2)}</TableCell>
                  <TableCell className="text-right pr-6"><div className="flex justify-end gap-2"><Button variant="ghost" size="icon" onClick={() => handleEditClick(e)}><Edit2 className="h-4 w-4" /></Button><Button variant="ghost" size="icon" className="text-red-500" onClick={() => handleDelete(e.id)}><Trash2 className="h-4 w-4" /></Button></div></TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>

        <Dialog open={isEditOpen} onOpenChange={v => { setIsEditOpen(v); if(!v) resetForm(); }}>
          <DialogContent>
            <DialogHeader><DialogTitle>Edit Expense</DialogTitle></DialogHeader>
            <div className="grid gap-4 py-4">
              <div className="grid gap-2"><Label>Category</Label>
                <Select value={formData.category} onValueChange={v => setFormData({...formData, category: v})}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>{CATEGORIES.map(c => <SelectItem key={c} value={c}>{c}</SelectItem>)}</SelectContent>
                </Select>
              </div>
              <div className="grid gap-2"><Label>Amount ({currency})</Label><Input type="number" value={formData.amount} onChange={e => setFormData({...formData, amount: e.target.value})} /></div>
              <div className="grid gap-2"><Label>Date</Label><Input type="date" value={formData.date} onChange={e => setFormData({...formData, date: e.target.value})} /></div>
              <div className="grid gap-2"><Label>Description</Label><Input value={formData.description} onChange={e => setFormData({...formData, description: e.target.value})} /></div>
            </div>
            <DialogFooter><Button onClick={handleUpdateExpense} disabled={isSaving} className="w-full h-12 font-bold">{isSaving ? "Saving..." : "Save Changes"}</Button></DialogFooter>
          </DialogContent>
        </Dialog>
      </main>
      <BottomNav />
    </div>
  );
}