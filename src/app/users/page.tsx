
"use client";

import { useState, useEffect, useMemo } from "react";
import { Sidebar, BottomNav } from "@/components/layout/Navbar";
import { DemoLockedCard } from "@/components/DemoRestrictionBanner";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { UserPlus, Trash2, Loader2, UserCog, ShieldCheck } from "lucide-react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogFooter } from "@/components/ui/dialog";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useFirestore, useSession, errorEmitter, FirestorePermissionError } from "@/firebase";
import { collection, query, where, onSnapshot, doc, getDocs, writeBatch, serverTimestamp, setDoc } from "firebase/firestore";
import { toast } from "@/hooks/use-toast";
import { cn } from "@/lib/utils";

/**
 * Robust Staff Management Page
 * FIXED: aaa@gmail.com is labeled OWNER and cannot be deleted.
 * Staff delete button is robust.
 */
export default function StaffManagementPage() {
  const firestore = useFirestore();
  const { storeId, profile, isLoadingSession, isDemo } = useSession();
  
  const [users, setUsers] = useState<any[]>([]);
  const [invites, setInvites] = useState<any[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  const [formData, setFormData] = useState({ name: "", email: "", password: "", role: "accountant" });

  useEffect(() => {
    if (isDemo) {
      setIsLoading(false);
      return;
    }
    if (!storeId) return;
    const qUsers = query(collection(firestore, "users"), where("storeId", "==", storeId));
    const unsubUsers = onSnapshot(
      qUsers,
      (snapshot) => {
        setUsers(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() })));
      },
      (err) => {
        console.warn("Users listener warning:", err.message);
      }
    );
    const qInvites = query(collection(firestore, "invites"), where("storeId", "==", storeId));
    const unsubInvites = onSnapshot(
      qInvites,
      (snapshot) => {
        setInvites(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() })));
        setIsLoading(false);
      },
      (err) => {
        console.warn("Invites listener warning:", err.message);
        setIsLoading(false);
      }
    );
    return () => { unsubUsers(); unsubInvites(); };
  }, [firestore, storeId, isDemo]);

  const combinedStaff = useMemo(() => {
    const map = new Map();
    invites.forEach(inv => {
      const email = (inv.email || "").toLowerCase().trim();
      if (!email) return;
      map.set(email, { ...inv, email, status: "active", role: inv.role || "accountant" });
    });
    users.forEach(u => {
      const email = (u.email || "").toLowerCase().trim();
      if (!email) return;
      const existing = map.get(email);
      map.set(email, { ...existing, ...u, email, status: "active" });
    });
    return Array.from(map.values()).sort((a, b) => a.email.localeCompare(b.email));
  }, [users, invites]);

  const handleAddStaff = async () => {
    if (!formData.name || !formData.email || !formData.password || !storeId) {
      toast({ variant: "destructive", title: "Missing Fields" });
      return;
    }
    setIsSaving(true);
    const cleanEmail = formData.email.trim().toLowerCase();
    try {
      const inviteRef = doc(firestore, "invites", cleanEmail);
      await setDoc(inviteRef, {
        email: cleanEmail,
        name: formData.name.toUpperCase().trim(),
        role: formData.role,
        storeId: storeId,
        status: "active",
        createdAt: serverTimestamp()
      }, { merge: true });
      toast({ title: "Staff Authorized", description: `${cleanEmail} can now log in.` });
      setIsDialogOpen(false);
      setFormData({ name: "", email: "", password: "", role: "accountant" });
    } catch (error: any) {
      toast({ variant: "destructive", title: "Authorization Failed", description: error.message });
    } finally { setIsSaving(false); }
  };

  const handleDeleteStaff = async (staffEmail: string) => {
    const email = staffEmail.toLowerCase().trim();
    if (email === "aaa@gmail.com") {
      toast({ variant: "destructive", title: "Access Denied", description: "Master Owner account is protected." });
      return;
    }
    
    if (!window.confirm(`Are you sure you want to PERMANENTLY remove all access for ${email}?`)) return;
    
    setIsSaving(true);
    const batch = writeBatch(firestore);
    
    try {
      // 1. Remove from invites
      const inviteRef = doc(firestore, "invites", email);
      batch.delete(inviteRef);
      
      // 2. Remove from users collection
      const userQ = query(collection(firestore, "users"), where("email", "==", email), where("storeId", "==", storeId));
      const userSnap = await getDocs(userQ);
      userSnap.docs.forEach(d => batch.delete(d.ref));
      
      await batch.commit();
      toast({ title: "Access Revoked", description: `${email} has been removed.` });
    } catch (error: any) {
      console.error("Delete Error:", error);
      errorEmitter.emit('permission-error', new FirestorePermissionError({
        path: 'users/invites',
        operation: 'delete'
      }));
    } finally {
      setIsSaving(false);
    }
  };

  if (isLoadingSession) return <div className="flex h-screen items-center justify-center"><Loader2 className="animate-spin text-primary" /></div>;
  if (isDemo) {
    return (
      <div className="flex flex-col min-h-screen bg-background">
        <Sidebar />
        <main className="flex-1 p-4 md:p-8 pb-24 md:pb-8">
          <DemoLockedCard sectionName="Staff Management" />
        </main>
        <BottomNav />
      </div>
    );
  }
  if (profile?.role !== 'store-owner') return <div className="flex flex-col items-center justify-center h-screen"><h1 className="text-2xl font-black uppercase tracking-widest text-muted-foreground">Unauthorized Access</h1></div>;

  return (
    <div className="flex flex-col min-h-screen bg-background">
      <Sidebar />
      <main className="flex-1 p-4 md:p-8 pb-24 md:pb-8">
        <header className="mb-8 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 text-primary mb-1">
              <UserCog className="h-4 w-4" />
              <span className="text-[10px] font-black uppercase tracking-widest">Store Governance</span>
            </div>
            <h1 className="text-3xl font-black tracking-tight uppercase">Staff Management</h1>
            <p className="text-muted-foreground font-medium">Control employee access levels and permissions.</p>
          </div>
          <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
            <DialogTrigger asChild><Button className="h-12 px-8 font-black shadow-xl gap-2 rounded-xl"><UserPlus className="h-5 w-5" /> Onboard Staff</Button></DialogTrigger>
            <DialogContent className="sm:max-w-[450px]">
              <DialogHeader><DialogTitle className="text-2xl font-black uppercase text-primary">New Employee Authorization</DialogTitle></DialogHeader>
              <div className="space-y-4 py-4">
                <div className="space-y-2"><Label className="text-[10px] font-black uppercase opacity-60">Full Name</Label><Input value={formData.name} onChange={e => setFormData({...formData, name: e.target.value})} className="h-12 font-bold" /></div>
                <div className="space-y-2"><Label className="text-[10px] font-black uppercase opacity-60">Staff Email</Label><Input value={formData.email} onChange={e => setFormData({...formData, email: e.target.value})} className="h-12 font-bold" /></div>
                <div className="space-y-2"><Label className="text-[10px] font-black uppercase opacity-60">Temporary Password</Label><Input type="password" value={formData.password} onChange={e => setFormData({...formData, password: e.target.value})} className="h-12 font-bold" /></div>
                <div className="space-y-2"><Label className="text-[10px] font-black uppercase opacity-60">Role Access</Label>
                  <Select value={formData.role} onValueChange={v => setFormData({...formData, role: v})}>
                    <SelectTrigger className="h-14 font-bold border-primary/20"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="accountant">Accountant (Billing Only)</SelectItem>
                      <SelectItem value="store-owner">Manager (Full Access)</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>
              <DialogFooter><Button onClick={handleAddStaff} disabled={isSaving} className="w-full h-14 font-black uppercase text-lg shadow-xl">{isSaving ? "Authorizing..." : "Register Staff"}</Button></DialogFooter>
            </DialogContent>
          </Dialog>
        </header>

        <div className="bg-card border rounded-2xl overflow-hidden shadow-sm">
          <Table>
            <TableHeader className="bg-muted/30">
              <TableRow>
                <TableHead className="pl-6 font-black text-[10px] uppercase">Staff Identity</TableHead>
                <TableHead className="font-black text-[10px] uppercase text-center">Designation</TableHead>
                <TableHead className="text-right pr-6 font-black text-[10px] uppercase">Access Control</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {isLoading ? (
                <TableRow><TableCell colSpan={3} className="h-32 text-center"><Loader2 className="animate-spin mx-auto opacity-20" /></TableCell></TableRow>
              ) : combinedStaff.map((staff) => {
                const isMaster = staff.email.toLowerCase() === "aaa@gmail.com";
                return (
                  <TableRow key={staff.email} className="h-24 hover:bg-muted/5 transition-colors">
                    <TableCell className="pl-6">
                      <div className="flex flex-col">
                        <span className={cn("font-black text-2xl uppercase", isMaster ? "text-primary" : "text-foreground")}>
                          {isMaster ? "OWNER" : (staff.name || "STAFF MEMBER")}
                        </span>
                        <span className="text-xs text-muted-foreground font-black tracking-widest">{staff.email}</span>
                      </div>
                    </TableCell>
                    <TableCell className="text-center">
                      <Badge variant={staff.role === 'store-owner' ? 'default' : 'secondary'} className="font-black text-[10px] uppercase px-4 h-8 tracking-widest">
                        {staff.role === 'store-owner' ? 'MANAGER' : 'ACCOUNTANT'}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-right pr-6">
                      {isMaster ? (
                        <div className="flex items-center justify-end gap-2 text-primary font-black text-xs uppercase tracking-widest bg-primary/5 px-4 py-2 rounded-xl border border-primary/10 shadow-sm">
                          <ShieldCheck className="h-4 w-4" /> MASTER ACCOUNT
                        </div>
                      ) : (
                        <Button 
                          variant="destructive" 
                          size="sm" 
                          className="font-black gap-2 px-6 h-10 uppercase text-[10px] shadow-sm hover:scale-105 transition-transform" 
                          onClick={() => handleDeleteStaff(staff.email)} 
                          disabled={isSaving}
                        >
                          <Trash2 className="h-4 w-4" /> Delete Staff
                        </Button>
                      )}
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </div>
      </main>
      <BottomNav />
    </div>
  );
}
