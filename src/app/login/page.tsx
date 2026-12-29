"use client";

import { useState, useEffect, Suspense } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { getFirebase, useSession } from "@/firebase";
import { isConfigValid } from "@/firebase/config";
import { activateDemoMode } from "@/lib/demo-data";
import {
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
} from "firebase/auth";
import {
  collection,
  query,
  where,
  getDocs,
  doc,
  setDoc,
  serverTimestamp,
  limit,
  getDoc,
} from "firebase/firestore";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import {
  Pill as PillIcon,
  Loader2,
  ShieldCheck,
  Activity,
  PlusSquare,
  Lock,
  User,
  AlertCircle,
  KeyRound,
  Eye,
  EyeOff,
  Play,
} from "lucide-react";
import { toast } from "@/hooks/use-toast";
import Image from "next/image";

function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { auth, firestore } = getFirebase();
  const { isSuperAdmin, isAuthenticated, isLoadingSession, enterDemoMode } = useSession();

  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [needsActivationId, setNeedsActivationId] = useState<string | null>(null);

  useEffect(() => {
    const paramId = searchParams.get("id");
    if (paramId) {
      setIdentifier((prev) => prev || paramId.trim());
    }
  }, [searchParams]);

  useEffect(() => {
    if (!isLoadingSession && isAuthenticated) {
      router.push(isSuperAdmin ? "/super-admin" : "/");
    }
  }, [isLoadingSession, isAuthenticated, isSuperAdmin, router]);

  const handleStartDemo = () => {
    setLoading(true);
    try {
      if (typeof enterDemoMode === "function") {
        enterDemoMode();
      } else {
        activateDemoMode();
      }
      toast({
        title: "Demo Mode Active (Restricted)",
        description: "Exploring sample store data. Saving, deleting, printing & settings are disabled.",
      });
      window.location.href = "/";
    } catch {
      activateDemoMode();
      window.location.href = "/";
    } finally {
      setLoading(false);
    }
  };

  const handleAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isConfigValid) {
      toast({
        variant: "destructive",
        title: "Config Error",
        description: "Firebase configuration missing.",
      });
      return;
    }

    setLoading(true);
    setNeedsActivationId(null);
    const cleanInput = identifier.trim();

    try {
      if (typeof window !== "undefined") {
        localStorage.removeItem("sm_active_store_id");
        localStorage.removeItem("sm_admin_store_override");
      }

      let emailToUse = cleanInput.toLowerCase();
      let resolvedStoreId: string | null = null;
      let resolvedRole = "accountant";
      let allowAutoProvision = false;

      // 1. Resolve Login ID / Store ID (non-email)
      if (!cleanInput.includes("@")) {
        const lowerId = cleanInput.toLowerCase();
        const upperId = cleanInput.toUpperCase();

        // First check custom customer-chosen Login ID mapping from Activation Portal
        let foundMapping = false;
        if (/^[a-z0-9._-]{3,40}$/.test(lowerId)) {
          const loginSnap = await getDoc(doc(firestore, "storeLogins", lowerId));
          if (loginSnap.exists()) {
            const lData = loginSnap.data();
            emailToUse = String(lData.authEmail || "").toLowerCase();
            resolvedStoreId = lData.storeId || null;
            resolvedRole = lData.role || "store-owner";
            foundMapping = true;
          }
        }

        // Fall back to direct Store ID lookup
        if (!foundMapping) {
          const directStoreSnap = await getDoc(doc(firestore, "stores", upperId));
          let sData: any = directStoreSnap.exists() ? { ...directStoreSnap.data(), id: directStoreSnap.id } : null;

          if (!sData) {
            const qStores = query(
              collection(firestore, "stores"),
              where("id", "==", upperId),
              limit(1)
            );
            const storesSnap = await getDocs(qStores);
            if (!storesSnap.empty) {
              sData = { ...storesSnap.docs[0].data(), id: storesSnap.docs[0].id };
            }
          }

          if (!sData) {
            throw new Error(
              "Login ID not found. If you have an Activation Key from WhatsApp, please activate your account first."
            );
          }

          if (sData.activationStatus === "pending") {
            setNeedsActivationId(sData.id);
            throw new Error(
              "This account is not activated yet. Please click 'Activate License' and enter your WhatsApp Activation Key."
            );
          }

          emailToUse = String(sData.authEmail || sData.email || "").toLowerCase();
          resolvedStoreId = sData.id;
          resolvedRole = "store-owner";
        }
      } else {
        // 2. Email Login Resolution
        if (emailToUse === "patelmunaf90@gmail.com") {
          resolvedRole = "super-admin";
          resolvedStoreId = null;
        } else if (emailToUse === "aaa@gmail.com") {
          resolvedRole = "store-owner";
          resolvedStoreId = "STORE-AAA";
          allowAutoProvision = true;
        } else {
          const inviteDoc = await getDoc(doc(firestore, "invites", emailToUse));
          if (inviteDoc.exists()) {
            const iData = inviteDoc.data();
            resolvedStoreId = iData.storeId;
            resolvedRole = iData.role || "accountant";

            if (iData.status === "pending" && resolvedRole === "store-owner") {
              if (resolvedStoreId) {
                const storeSnap = await getDoc(doc(firestore, "stores", resolvedStoreId));
                if (storeSnap.exists() && storeSnap.data().activationStatus === "activated") {
                  const sData = storeSnap.data();
                  if (sData.authEmail) {
                    emailToUse = String(sData.authEmail).toLowerCase();
                  }
                } else {
                  setNeedsActivationId(resolvedStoreId);
                  throw new Error(
                    "This store account is not activated yet. Please activate using your WhatsApp Activation Key."
                  );
                }
              } else {
                throw new Error(
                  "This store account is not activated yet. Please activate using your WhatsApp Activation Key."
                );
              }
            }
            if (iData.status === "active") {
              allowAutoProvision = true;
            }
          } else {
            const qStores = query(
              collection(firestore, "stores"),
              where("email", "==", emailToUse),
              limit(1)
            );
            const storesSnap = await getDocs(qStores);

            if (!storesSnap.empty) {
              const sData = storesSnap.docs[0].data();
              resolvedStoreId = storesSnap.docs[0].id;
              resolvedRole = "store-owner";
              if (sData.activationStatus === "pending") {
                setNeedsActivationId(resolvedStoreId);
                throw new Error(
                  "This store account is not activated yet. Please activate using your WhatsApp Activation Key."
                );
              }
              if (sData.authEmail) {
                emailToUse = String(sData.authEmail).toLowerCase();
              }
            } else {
              throw new Error("ID or Email not authorized. Contact your store owner or activate with your key.");
            }
          }
        }
      }

      // 3. Perform Firebase Authentication
      let finalRole = resolvedRole;
      let finalStoreId = resolvedStoreId;

      try {
        const userCred = await signInWithEmailAndPassword(auth, emailToUse, password);

        if (userCred.user.uid) {
          const userDocRef = doc(firestore, "users", userCred.user.uid);
          const existingUserSnap = await getDoc(userDocRef);

          if (existingUserSnap.exists()) {
            const existingData = existingUserSnap.data();
            finalRole = resolvedRole === "super-admin" ? "super-admin" : existingData.role || resolvedRole;
            finalStoreId = existingData.storeId || resolvedStoreId;

            try {
              await setDoc(
                userDocRef,
                {
                  uid: userCred.user.uid,
                  email: existingData.email || emailToUse,
                  ...(resolvedRole === "super-admin" ? { role: "super-admin" } : {}),
                  updatedAt: serverTimestamp(),
                },
                { merge: true }
              );
            } catch (syncErr) {
              console.warn("Non-critical profile timestamp sync skipped:", syncErr);
            }
          } else {
            await setDoc(
              userDocRef,
              {
                uid: userCred.user.uid,
                email: emailToUse,
                role: resolvedRole,
                ...(resolvedStoreId ? { storeId: resolvedStoreId } : {}),
                createdAt: serverTimestamp(),
                updatedAt: serverTimestamp(),
              },
              { merge: true }
            );
          }
        }

        if (finalStoreId && typeof window !== "undefined") {
          localStorage.setItem("sm_active_store_id", finalStoreId);
        }
      } catch (loginErr: any) {
        // Only auto-provision master/active-invited accounts when the user truly doesn't exist yet
        if (allowAutoProvision && resolvedStoreId && loginErr.code === "auth/user-not-found") {
          const uCred = await createUserWithEmailAndPassword(auth, emailToUse, password);
          await setDoc(
            doc(firestore, "users", uCred.user.uid),
            {
              uid: uCred.user.uid,
              email: emailToUse,
              role: resolvedRole,
              storeId: resolvedStoreId,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            },
            { merge: true }
          );

          if (typeof window !== "undefined") {
            localStorage.setItem("sm_active_store_id", resolvedStoreId);
          }
        } else {
          throw loginErr;
        }
      }

      toast({
        title: "Authorized",
        description: `Loading ${finalRole.toUpperCase()} Dashboard...`,
      });

      setTimeout(() => {
        window.location.href = finalRole === "super-admin" ? "/super-admin" : "/";
      }, 600);
    } catch (error: any) {
      console.warn("Login attempt failed:", error?.code || error?.message);
      let msg = error.message || "Invalid credentials.";
      if (
        error.code === "auth/wrong-password" ||
        error.code === "auth/invalid-credential"
      ) {
        msg = "Incorrect ID or password. Please try again.";
      } else if (error.code === "auth/user-not-found") {
        msg = "Account not found. Please activate your account with your Activation Key first.";
      } else if (error.code === "auth/too-many-requests") {
        msg = "Too many failed attempts. Please wait a moment and try again.";
      }
      toast({ variant: "destructive", title: "Login Failed", description: msg });
    } finally {
      setLoading(false);
    }
  };

  if (isLoadingSession) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <Loader2 className="animate-spin text-primary h-10 w-10" />
      </div>
    );
  }

  const medicalBg =
    "https://images.unsplash.com/photo-1586015555751-63bb77f4322a?q=80&w=1000";

  return (
    <div className="min-h-screen flex flex-col md:flex-row bg-background">
      <div className="hidden md:flex md:w-1/2 relative overflow-hidden bg-primary">
        <Image
          src={medicalBg}
          alt="Pharmacy"
          fill
          className="object-cover opacity-30 mix-blend-overlay"
          priority
        />
        <div className="absolute inset-0 bg-gradient-to-br from-primary/90 via-primary/50 to-transparent" />
        <div className="relative z-10 p-12 flex flex-col justify-between h-full text-white">
          <div className="flex items-center gap-3">
            <div className="bg-white p-2 rounded-xl shadow-lg">
              <PillIcon className="h-8 w-8 text-primary" />
            </div>
            <h2 className="text-2xl font-black uppercase tracking-tighter italic">
              Smart Medical
            </h2>
          </div>
          <div className="space-y-6">
            <h1 className="text-6xl font-black leading-tight uppercase tracking-tighter">
              The Smart Way <br /> to Manage <br />{" "}
              <span className="text-accent">Pharmacy.</span>
            </h1>
            <p className="text-xl font-medium opacity-80 max-w-md">
              Complete inventory, automated billing, and secure patient records in
              one place.
            </p>
            <div className="flex gap-4">
              <div className="flex items-center gap-2 px-4 py-2 bg-white/10 rounded-full border border-white/20 backdrop-blur-md">
                <Activity className="h-4 w-4" />
                <span className="text-[10px] font-black uppercase">
                  Real-time Stock
                </span>
              </div>
              <div className="flex items-center gap-2 px-4 py-2 bg-white/10 rounded-full border border-white/20 backdrop-blur-md">
                <PlusSquare className="h-4 w-4" />
                <span className="text-[10px] font-black uppercase">
                  Smart Billing
                </span>
              </div>
            </div>
          </div>
          <div className="text-[10px] font-bold opacity-50 uppercase tracking-[0.2em]">
            © 2026 SMART MEDICAL SOLUTIONS
          </div>
        </div>
      </div>

      <div className="flex-1 flex items-center justify-center p-6 md:p-12 bg-muted/30">
        <div className="w-full max-w-md">
          <Card className="border-none shadow-2xl bg-card/80 backdrop-blur-xl">
            <CardHeader className="space-y-4 pb-5">
              <div className="grid grid-cols-2 gap-1 p-1 rounded-2xl bg-muted border border-border/60">
                <div className="flex items-center justify-center gap-1.5 min-h-10 px-2 py-1.5 rounded-xl bg-background text-primary font-black text-[11px] sm:text-xs uppercase tracking-wider shadow-sm text-center leading-tight">
                  <Lock className="h-3.5 w-3.5 shrink-0" /> <span>Login</span>
                </div>
                <Link
                  href="/activate"
                  className="flex items-center justify-center gap-1.5 min-h-10 px-2 py-1.5 rounded-xl text-muted-foreground hover:text-primary hover:bg-background/60 font-black text-[11px] sm:text-xs uppercase tracking-wider transition-colors text-center leading-tight"
                >
                  <KeyRound className="h-3.5 w-3.5 shrink-0" /> <span>Activate License</span>
                </Link>
              </div>
              <div className="space-y-1">
                <CardTitle className="text-3xl font-black uppercase tracking-tight">
                  Security Portal
                </CardTitle>
                <CardDescription className="text-base font-medium">
                  Enter your Login ID or Email to continue.
                </CardDescription>
              </div>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleAuth} className="space-y-5">
                <div className="space-y-2">
                  <Label className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">
                    Login ID / Email
                  </Label>
                  <div className="relative group">
                    <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none">
                      <User className="h-5 w-5 text-muted-foreground group-focus-within:text-primary transition-colors" />
                    </div>
                    <Input
                      placeholder="Login ID, Store ID, or Email"
                      value={identifier}
                      onChange={(e) => setIdentifier(e.target.value)}
                      className="h-14 pl-12 bg-background border-muted hover:border-primary/50 focus:border-primary transition-all text-base font-semibold rounded-2xl"
                      required
                    />
                  </div>
                </div>
                <div className="space-y-2">
                  <Label className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">
                    Secure Password
                  </Label>
                  <div className="relative group">
                    <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none">
                      <Lock className="h-5 w-5 text-muted-foreground group-focus-within:text-primary transition-colors" />
                    </div>
                    <Input
                      type={showPassword ? "text" : "password"}
                      placeholder="••••••••"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      className="h-14 pl-12 pr-12 bg-background border-muted hover:border-primary/50 focus:border-primary transition-all text-base font-semibold rounded-2xl"
                      required
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((v) => !v)}
                      className="absolute inset-y-0 right-0 pr-4 flex items-center text-muted-foreground hover:text-foreground"
                      aria-label={showPassword ? "Hide password" : "Show password"}
                    >
                      {showPassword ? <EyeOff className="h-5 w-5" /> : <Eye className="h-5 w-5" />}
                    </button>
                  </div>
                </div>

                {needsActivationId && (
                  <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl flex items-center justify-between gap-2">
                    <p className="text-[11px] font-bold text-amber-800">
                      Account pending activation.
                    </p>
                    <Button asChild size="sm" variant="outline" className="h-8 text-[11px] font-black border-amber-400 text-amber-900">
                      <Link href={`/activate?id=${encodeURIComponent(needsActivationId)}`}>
                        Activate Now
                      </Link>
                    </Button>
                  </div>
                )}

                <Button
                  type="submit"
                  className="w-full h-16 text-lg font-black uppercase tracking-widest shadow-2xl shadow-primary/20 rounded-2xl hover:scale-[1.02] active:scale-95 transition-all mt-2"
                  disabled={loading}
                >
                  {loading ? (
                    <div className="flex items-center gap-3">
                      <Loader2 className="h-6 w-6 animate-spin" />
                      <span>Verifying...</span>
                    </div>
                  ) : (
                    "Authorize Session"
                  )}
                </Button>
              </form>

              <div className="mt-6 pt-5 border-t border-dashed space-y-4">
                <Button
                  type="button"
                  variant="outline"
                  onClick={handleStartDemo}
                  disabled={loading}
                  className="w-full min-h-12 h-auto py-3 px-4 whitespace-normal text-center rounded-2xl font-black uppercase text-xs tracking-wider border-amber-500/50 bg-amber-50/70 text-amber-900 hover:bg-amber-500 hover:text-white gap-2"
                >
                  <Play className="h-4 w-4 shrink-0" /> Try Live Demo (Restricted)
                </Button>

                <div className="flex items-center justify-center gap-2 text-muted-foreground">
                  <ShieldCheck className="h-4 w-4 text-primary" />
                  <span className="text-[10px] font-black uppercase tracking-widest">
                    End-to-End Encrypted Access
                  </span>
                </div>
                <div className="flex items-start gap-2 bg-amber-50 p-3 rounded-xl border border-amber-100">
                  <AlertCircle className="h-4 w-4 text-amber-600 shrink-0 mt-0.5" />
                  <p className="text-[9px] text-amber-800 font-bold leading-relaxed uppercase">
                    Demo Mode is read-only (saving, deleting, printing &amp; settings locked). Have a WhatsApp Key? Click &quot;Activate License&quot; at the top.
                  </p>
                </div>
                <p className="text-center text-[clamp(8.5px,2.3vw,10.5px)] font-semibold text-muted-foreground pt-1 whitespace-nowrap tracking-tight">
                  Get Activation Key Visit :{" "}
                  <a
                    href="https://global-software-solutions-website.ai.studio"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-primary font-bold underline underline-offset-2 hover:text-primary/80 whitespace-nowrap"
                  >
                    https://global-software-solutions-website.ai.studio
                  </a>
                </p>
                <p className="text-center text-[clamp(8.5px,2.3vw,10.5px)] font-semibold text-muted-foreground whitespace-nowrap tracking-tight">
                  Copyright © Global Software, Contact for Support:{" "}
                  <a
                    href="mailto:patelmunaf90@gmail.com"
                    className="text-primary font-bold underline underline-offset-2 hover:text-primary/80 whitespace-nowrap"
                  >
                    patelmunaf90@gmail.com
                  </a>
                </p>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center bg-background">
          <Loader2 className="animate-spin text-primary h-10 w-10" />
        </div>
      }
    >
      <LoginForm />
    </Suspense>
  );
}
