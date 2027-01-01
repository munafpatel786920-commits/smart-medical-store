
"use client";

import { useState, useEffect } from "react";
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
import { Textarea } from "@/components/ui/textarea";
import { MessageSquare, Search, MessageCircle, Loader2, Building2 } from "lucide-react";
import { getFirebase } from "@/firebase";
import { collection, onSnapshot, query, orderBy } from "firebase/firestore";
import { Badge } from "@/components/ui/badge";
import { ScrollArea } from "@/components/ui/scroll-area";
import { toast } from "@/hooks/use-toast";
import { cn } from "@/lib/utils";

export default function SmsControlPage() {
  const { firestore } = getFirebase();
  const [stores, setStores] = useState<any[]>([]);
  const [searchQuery, setSearchQuery] = useState("");
  const [globalMessage, setGlobalMessage] = useState("");
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    if (!firestore) return;
    const q = query(collection(firestore, "stores"), orderBy("name", "asc"));
    const unsubscribe = onSnapshot(q, (snapshot) => {
      setStores(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() })));
      setIsLoading(false);
    }, (error) => {
      console.error("Error fetching stores:", error);
      setIsLoading(false);
    });
    return () => unsubscribe();
  }, [firestore]);

  const filteredStores = stores.filter(s => 
    s.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
    (s.ownerName && s.ownerName.toLowerCase().includes(searchQuery.toLowerCase()))
  );

  const handleSendWhatsApp = (store: any) => {
    if (!globalMessage.trim()) {
      toast({
        variant: "destructive",
        title: "Message Required",
        description: "Please type a message before sending.",
      });
      return;
    }

    if (!store.phone) {
      toast({
        variant: "destructive",
        title: "Missing Phone",
        description: `Store "${store.name}" does not have a registered phone number.`,
      });
      return;
    }

    const cleanPhone = store.phone.replace(/\D/g, '');
    const encodedMsg = encodeURIComponent(globalMessage);
    const whatsappUrl = `https://wa.me/${cleanPhone}?text=${encodedMsg}`;
    
    window.open(whatsappUrl, '_blank');
  };

  return (
    <div className="flex flex-col min-h-screen bg-background text-foreground">
      <Sidebar />
      <main className="flex-1 p-4 md:p-8 pb-24 md:pb-8">
        <header className="mb-8">
          <div className="flex items-center gap-2 text-primary mb-2">
            <MessageSquare className="h-5 w-5" />
            <span className="font-bold text-sm tracking-widest uppercase">Communication Hub</span>
          </div>
          <h1 className="text-3xl font-bold tracking-tight">Broadcast Control</h1>
          <p className="text-muted-foreground">Send official announcements and reminders to store owners via WhatsApp.</p>
        </header>

        <div className="grid gap-6 lg:grid-cols-3">
          <div className="lg:col-span-1 space-y-6">
            <Card className="shadow-md border-none sticky top-8">
              <CardHeader>
                <CardTitle>Message Composer</CardTitle>
                <CardDescription>Type the message you want to broadcast.</CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <Textarea 
                  placeholder="Enter your message here (e.g., Software Update or Payment Reminder)..."
                  className="min-h-[200px] resize-none border-primary/20 focus-visible:ring-primary"
                  value={globalMessage}
                  onChange={(e) => setGlobalMessage(e.target.value)}
                />
                <div className="p-4 bg-primary/5 rounded-xl border border-primary/10 text-xs text-muted-foreground leading-relaxed">
                  <p className="font-bold text-primary mb-1 uppercase tracking-tighter">💡 Smart Usage:</p>
                  Compose one message here, then click "Send" next to any store. System will pre-fill that message in the owner's WhatsApp chat window.
                </div>
              </CardContent>
            </Card>
          </div>

          <div className="lg:col-span-2 space-y-6">
            <Card className="shadow-md border-none h-full flex flex-col">
              <CardHeader className="border-b bg-muted/20">
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                  <div>
                    <CardTitle>Network Stores</CardTitle>
                    <CardDescription>Select a store to send the message.</CardDescription>
                  </div>
                  <div className="relative w-full md:w-64">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                    <Input 
                      placeholder="Search store name..." 
                      className="pl-10 h-10 border-primary/20"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                    />
                  </div>
                </div>
              </CardHeader>
              <CardContent className="p-0 flex-1">
                <ScrollArea className="h-[600px]">
                  {isLoading ? (
                    <div className="flex items-center justify-center h-48">
                      <Loader2 className="h-8 w-8 animate-spin opacity-20" />
                    </div>
                  ) : filteredStores.length === 0 ? (
                    <div className="flex flex-col items-center justify-center h-64 text-muted-foreground italic">
                      <Building2 className="h-16 w-16 opacity-10 mb-2" />
                      <p>No stores found matching your search.</p>
                    </div>
                  ) : (
                    <div className="divide-y">
                      {filteredStores.map((store) => (
                        <div key={store.id} className="p-5 flex items-center justify-between hover:bg-muted/10 transition-colors">
                          <div className="flex flex-col">
                            <span className="font-black text-lg uppercase tracking-tighter text-primary">{store.name}</span>
                            <div className="flex items-center gap-2 mt-1">
                              <Badge className={cn(
                                "text-[9px] font-black uppercase tracking-widest px-2 h-5",
                                store.planId === 'lifetime' ? "bg-green-600" : store.planId === 'yearly' ? "bg-amber-600" : "bg-blue-600"
                              )}>
                                {store.planId || 'Basic'}
                              </Badge>
                              <span className="text-xs text-muted-foreground font-bold">{store.ownerName}</span>
                            </div>
                          </div>
                          <div className="flex items-center gap-6">
                            <div className="hidden md:flex flex-col text-right">
                              <span className="text-sm font-black">{store.phone || 'N/A'}</span>
                              <Badge variant="outline" className="text-[10px] mt-1 border-primary/20">
                                {store.status?.toUpperCase() || 'ACTIVE'}
                              </Badge>
                            </div>
                            <Button 
                              onClick={() => handleSendWhatsApp(store)}
                              className="bg-green-600 hover:bg-green-700 h-11 gap-2 px-8 shadow-lg font-bold"
                              disabled={!globalMessage.trim()}
                            >
                              <MessageCircle className="h-4 w-4" /> Send
                            </Button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </ScrollArea>
              </CardContent>
            </Card>
          </div>
        </div>
      </main>
      <BottomNav />
    </div>
  );
}
