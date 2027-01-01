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
  Lock,
  User,
  AlertCircle,
  KeyRound,
  Eye,
  EyeOff,
  Play,
} from "lucide-react";
import { toast } from "@/hooks/use-toast";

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

  return (
    <div className="min-h-screen flex flex-col md:flex-row bg-background">
      <div className="hidden md:flex md:w-[46%] lg:w-1/2 relative bg-primary text-primary-foreground p-10 lg:p-14 flex-col justify-between border-r border-primary/80">
        <div className="absolute inset-5 border border-primary-foreground/15 pointer-events-none rounded-sm" />
        <div className="relative z-10 flex items-center gap-3">
          <div className="h-9 w-9 rounded-md border border-primary-foreground/30 bg-primary-foreground/10 flex items-center justify-center">
            <PillIcon className="h-5 w-5 text-primary-foreground" />
          </div>
          <h2 className="font-headline text-xl font-semibold tracking-tight text-primary-foreground">
            Smart Medical
          </h2>
        </div>

        <div className="relative z-10 space-y-6 max-w-md">
          <p className="font-mono text-xs uppercase tracking-[0.18em] text-primary-foreground/70">
            Pharmacy Management System
          </p>
          <h1 className="font-headline text-3xl lg:text-4xl font-semibold leading-[1.15] tracking-tight text-primary-foreground">
            Orderly Billing, Stock &amp; Patient Accounts.
          </h1>
          <div className="h-px w-16 bg-primary-foreground/30" />
          <p className="text-sm lg:text-base leading-relaxed text-primary-foreground/80">
            Manage daily prescriptions, batch inventory, supplier purchases, and financial ledgers in one reliable workspace.
          </p>
          <div className="pt-2 space-y-2.5 text-sm text-primary-foreground/85">
            <div className="flex items-center gap-2.5">
              <span className="h-1.5 w-1.5 bg-primary-foreground/70" />
              <span>Real-time batch &amp; expiry tracking</span>
            </div>
            <div className="flex items-center gap-2.5">
              <span className="h-1.5 w-1.5 bg-primary-foreground/70" />
              <span>Instant GST invoicing &amp; thermal print</span>
            </div>
            <div className="flex items-center gap-2.5">
              <span className="h-1.5 w-1.5 bg-primary-foreground/70" />
              <span>Customer credit &amp; supplier ledgers</span>
            </div>
          </div>
        </div>

        <div className="relative z-10 text-xs text-primary-foreground/60">
          © 2026 Global Software · Smart Medical
        </div>
      </div>

      <div className="flex-1 flex items-center justify-center p-5 sm:p-8 md:p-12 bg-background">
        <div className="w-full max-w-md">
          <Card className="border border-border bg-card shadow-sm">
            <CardHeader className="space-y-4 pb-5 border-b border-border/70">
              <div className="grid grid-cols-2 border border-border rounded-md overflow-hidden bg-muted/50">
                <div className="flex items-center justify-center gap-1.5 h-10 px-2 bg-card text-primary font-semibold text-xs border-r border-border">
                  <Lock className="h-3.5 w-3.5 shrink-0" /> <span>Login</span>
                </div>
                <Link
                  href="/activate"
                  className="flex items-center justify-center gap-1.5 h-10 px-2 text-muted-foreground hover:text-primary hover:bg-card/60 font-medium text-xs transition-colors"
                >
                  <KeyRound className="h-3.5 w-3.5 shrink-0" /> <span>Activate License</span>
                </Link>
              </div>
              <div className="space-y-1">
                <CardTitle className="font-headline text-2xl sm:text-3xl font-semibold tracking-tight text-foreground">
                  Sign in to Store
                </CardTitle>
                <CardDescription className="text-sm text-muted-foreground">
                  Enter your Login ID, Store ID, or registered Email.
                </CardDescription>
              </div>
            </CardHeader>
            <CardContent className="pt-5">
              <form onSubmit={handleAuth} className="space-y-4">
                <div className="space-y-1.5">
                  <Label className="text-xs font-medium text-foreground">
                    Login ID / Email
                  </Label>
                  <div className="relative group">
                    <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none">
                      <User className="h-4 w-4 text-muted-foreground group-focus-within:text-primary transition-colors" />
                    </div>
                    <Input
                      placeholder="Login ID, Store ID, or Email"
                      value={identifier}
                      onChange={(e) => setIdentifier(e.target.value)}
                      className="h-11 pl-10 bg-background border-border focus:border-primary text-sm"
                      required
                    />
                  </div>
                </div>
                <div className="space-y-1.5">
                  <Label className="text-xs font-medium text-foreground">
                    Password
                  </Label>
                  <div className="relative group">
                    <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none">
                      <Lock className="h-4 w-4 text-muted-foreground group-focus-within:text-primary transition-colors" />
                    </div>
                    <Input
                      type={showPassword ? "text" : "password"}
                      placeholder="••••••••"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      className="h-11 pl-10 pr-10 bg-background border-border focus:border-primary text-sm"
                      required
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((v) => !v)}
                      className="absolute inset-y-0 right-0 pr-3.5 flex items-center text-muted-foreground hover:text-foreground"
                      aria-label={showPassword ? "Hide password" : "Show password"}
                    >
                      {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                </div>

                {needsActivationId && (
                  <div className="p-3 bg-amber-50 border border-amber-200 rounded-md flex items-center justify-between gap-2">
                    <p className="text-xs font-medium text-amber-900">
                      Account pending activation.
                    </p>
                    <Button asChild size="sm" variant="outline" className="h-8 text-xs border-amber-400 text-amber-900">
                      <Link href={`/activate?id=${encodeURIComponent(needsActivationId)}`}>
                        Activate Now
                      </Link>
                    </Button>
                  </div>
                )}

                <Button
                  type="submit"
                  className="w-full h-11 text-sm font-medium mt-1"
                  disabled={loading}
                >
                  {loading ? (
                    <span className="flex items-center gap-2">
                      <Loader2 className="h-4 w-4 animate-spin" />
                      Verifying...
                    </span>
                  ) : (
                    "Sign In"
                  )}
                </Button>
              </form>

              <div className="mt-5 pt-5 border-t border-border space-y-3.5">
                <Button
                  type="button"
                  variant="outline"
                  onClick={handleStartDemo}
                  disabled={loading}
                  className="w-full h-10 text-xs font-medium border-amber-400/80 bg-amber-50/80 text-amber-900 hover:bg-amber-100 gap-2"
                >
                  <Play className="h-3.5 w-3.5 shrink-0" /> Try Live Demo (Restricted)
                </Button>

                <div className="flex items-center justify-center gap-1.5 text-muted-foreground">
                  <ShieldCheck className="h-3.5 w-3.5 text-primary" />
                  <span className="text-[11px] font-medium">
                    Encrypted Pharmacy Session
                  </span>
                </div>
                <div className="flex items-start gap-2 bg-muted/60 p-2.5 rounded-md border border-border">
                  <AlertCircle className="h-3.5 w-3.5 text-amber-700 shrink-0 mt-0.5" />
                  <p className="text-[10.5px] text-muted-foreground leading-relaxed">
                    Demo Mode is read-only (saving, deleting, printing &amp; settings locked). Have a WhatsApp Key? Click &quot;Activate License&quot; above.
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
