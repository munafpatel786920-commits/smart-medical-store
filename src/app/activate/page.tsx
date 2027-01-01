"use client";

import { useState, useEffect, useCallback, Suspense } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import { getFirebase } from "@/firebase";
import { isConfigValid } from "@/firebase/config";
import {
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  deleteUser,
  signOut,
} from "firebase/auth";
import { doc, getDoc, writeBatch, serverTimestamp } from "firebase/firestore";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import {
  Pill as PillIcon,
  Loader2,
  ShieldCheck,
  KeyRound,
  User,
  Lock,
  Eye,
  EyeOff,
  CheckCircle2,
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  LogIn,
  Building2,
} from "lucide-react";
import { toast } from "@/hooks/use-toast";
import { normalizeActivationKey, normalizeLoginId } from "@/lib/activation";

interface VerifiedKeyInfo {
  key: string;
  storeId: string;
  storeName: string;
  ownerName?: string;
  whatsappNumber?: string;
  email?: string;
  planId?: string;
  planName?: string;
  status: string;
}

function ActivateAccountForm() {
  const searchParams = useSearchParams();
  const { auth, firestore } = getFirebase();

  const [activationKey, setActivationKey] = useState("");
  const [loginId, setLoginId] = useState("");
  const [password, setPassword] = useState("");
  const [retypePassword, setRetypePassword] = useState("");

  const [showPassword, setShowPassword] = useState(false);
  const [showRetypePassword, setShowRetypePassword] = useState(false);

  const [isVerifyingKey, setIsVerifyingKey] = useState(false);
  const [verifiedKey, setVerifiedKey] = useState<VerifiedKeyInfo | null>(null);
  const [keyError, setKeyError] = useState<string | null>(null);
  const [loginIdError, setLoginIdError] = useState<string | null>(null);
  const [suggestedLoginId, setSuggestedLoginId] = useState<string | null>(null);

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [activatedResult, setActivatedResult] = useState<{
    storeName: string;
    storeId: string;
    loginId: string;
  } | null>(null);

  const verifyKey = useCallback(
    async (rawKey: string, silent = false) => {
      const normalized = normalizeActivationKey(rawKey);
      if (!normalized) {
        setVerifiedKey(null);
        setKeyError(silent ? null : "Please enter your Activation Key.");
        return null;
      }

      setIsVerifyingKey(true);
      setKeyError(null);
      try {
        const keySnap = await getDoc(doc(firestore, "activationKeys", normalized));
        if (!keySnap.exists()) {
          setVerifiedKey(null);
          setKeyError("Invalid Activation Key. Please check the key received on WhatsApp.");
          return null;
        }

        const data = keySnap.data() as VerifiedKeyInfo;
        if (data.status === "used") {
          setVerifiedKey(null);
          setKeyError("This Activation Key has already been used. Please go to Login.");
          return null;
        }
        if (data.status === "revoked") {
          setVerifiedKey(null);
          setKeyError("This Activation Key has been revoked. Contact Admin for a new key.");
          return null;
        }

        setVerifiedKey({ ...data, key: normalized });
        // Auto-suggest Store ID as Login ID if user hasn't typed one yet
        setLoginId((prev) => (prev.trim() ? prev : data.storeId));
        if (!silent) {
          toast({ title: "Key Verified", description: `Ready to activate ${data.storeName}.` });
        }
        return { ...data, key: normalized };
      } catch (err: any) {
        console.warn("Key verification warning:", err?.code || err?.message);
        setVerifiedKey(null);
        setKeyError(err.message || "Could not verify Activation Key. Please try again.");
        return null;
      } finally {
        setIsVerifyingKey(false);
      }
    },
    [firestore]
  );

  // Prefill from WhatsApp link (?key=...&id=...)
  useEffect(() => {
    const paramKey = searchParams.get("key");
    const paramId = searchParams.get("id");
    if (paramId) {
      setLoginId((prev) => prev || paramId.trim());
    }
    if (paramKey) {
      const clean = normalizeActivationKey(paramKey);
      setActivationKey(clean);
      void verifyKey(clean, true);
    }
  }, [searchParams, verifyKey]);

  const handleActivate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isConfigValid) {
      toast({ variant: "destructive", title: "Config Error", description: "Firebase configuration missing." });
      return;
    }

    const normalizedKey = normalizeActivationKey(activationKey);
    if (!normalizedKey) {
      toast({ variant: "destructive", title: "Activation Key Required", description: "Enter the key received on WhatsApp." });
      return;
    }

    const idInfo = normalizeLoginId(loginId);
    if (!idInfo.isValid) {
      toast({ variant: "destructive", title: "Invalid Login ID", description: idInfo.error });
      return;
    }

    if (password.length < 6) {
      toast({ variant: "destructive", title: "Weak Password", description: "Password must be at least 6 characters." });
      return;
    }

    if (password !== retypePassword) {
      toast({ variant: "destructive", title: "Password Mismatch", description: "Password and Retype Password must match." });
      return;
    }

    setIsSubmitting(true);
    setLoginIdError(null);
    setSuggestedLoginId(null);
    let createdAuthUser: any = null;

    const buildFallbackId = (storeId: string, currentLower: string) => {
      const base = storeId.toLowerCase();
      if (currentLower !== base) return storeId;
      return `${base}-${Math.floor(10 + Math.random() * 89)}`;
    };

    try {
      // 1. Re-verify activation key server-side
      const keyData =
        verifiedKey && verifiedKey.key === normalizedKey
          ? verifiedKey
          : await verifyKey(normalizedKey, true);

      if (!keyData) {
        setIsSubmitting(false);
        return;
      }

      const freshKeySnap = await getDoc(doc(firestore, "activationKeys", normalizedKey));
      if (!freshKeySnap.exists() || freshKeySnap.data().status !== "pending") {
        setVerifiedKey(null);
        setKeyError("This Activation Key is no longer valid.");
        toast({ variant: "destructive", title: "Invalid Key", description: "This Activation Key has already been used or revoked." });
        return;
      }
      const freshKey = freshKeySnap.data() as VerifiedKeyInfo;

      // Reject reserved platform emails
      if (
        idInfo.normalized === "patelmunaf90@gmail.com" ||
        idInfo.normalized === "aaa@gmail.com"
      ) {
        const suggestion = buildFallbackId(freshKey.storeId, idInfo.normalized);
        setLoginIdError("This email is reserved for platform login. Please choose your own Login ID.");
        setSuggestedLoginId(suggestion);
        toast({ variant: "destructive", title: "Choose Another Login ID", description: "Platform email cannot be used for store activation." });
        return;
      }

      // 2. Verify store still exists and isn't suspended
      const storeSnap = await getDoc(doc(firestore, "stores", freshKey.storeId));
      if (!storeSnap.exists()) {
        throw new Error("Store record not found. Please contact Admin.");
      }
      const storeInfo = storeSnap.data();
      if (storeInfo.status === "suspended") {
        throw new Error("This store license is currently suspended. Contact Admin.");
      }

      // 3. Ensure chosen Login ID is not actively owned by another store
      if (!idInfo.isEmail) {
        const loginSnap = await getDoc(doc(firestore, "storeLogins", idInfo.normalized));
        if (loginSnap.exists() && loginSnap.data().storeId !== freshKey.storeId) {
          const otherStoreId = loginSnap.data().storeId;
          const otherStoreSnap = otherStoreId
            ? await getDoc(doc(firestore, "stores", otherStoreId))
            : null;
          if (otherStoreSnap?.exists()) {
            const suggestion = buildFallbackId(freshKey.storeId, idInfo.normalized);
            setLoginIdError("This Login ID is already used by another store. Please choose a different ID.");
            setSuggestedLoginId(suggestion);
            toast({ variant: "destructive", title: "Login ID Taken", description: "Please pick a different Login ID." });
            return;
          }
        }
      } else {
        const inviteSnap = await getDoc(doc(firestore, "invites", idInfo.authEmail));
        if (inviteSnap.exists() && inviteSnap.data().storeId && inviteSnap.data().storeId !== freshKey.storeId) {
          const otherStoreSnap = await getDoc(doc(firestore, "stores", inviteSnap.data().storeId));
          if (otherStoreSnap.exists()) {
            const suggestion = buildFallbackId(freshKey.storeId, idInfo.normalized);
            setLoginIdError("This email is already registered to another store. Please choose a different Login ID.");
            setSuggestedLoginId(suggestion);
            toast({ variant: "destructive", title: "Email Already Used", description: "Please pick a different Login ID or email." });
            return;
          }
        }
      }

      // 4. Create Firebase Auth account (or reuse safely if same store / orphaned account & password matches)
      let uid = "";
      let existingUserDocData: any = null;

      try {
        const userCred = await createUserWithEmailAndPassword(auth, idInfo.authEmail, password);
        createdAuthUser = userCred.user;
        uid = userCred.user.uid;
      } catch (authCreateErr: any) {
        if (authCreateErr?.code === "auth/email-already-in-use") {
          try {
            const signInCred = await signInWithEmailAndPassword(auth, idInfo.authEmail, password);
            uid = signInCred.user.uid;

            const existingUserSnap = await getDoc(doc(firestore, "users", uid));
            if (existingUserSnap.exists()) {
              existingUserDocData = existingUserSnap.data();
              const prevStoreId = existingUserDocData.storeId || "";
              const isDifferentStore = prevStoreId && prevStoreId !== freshKey.storeId;
              let prevStoreStillExists = false;
              if (isDifferentStore) {
                const prevStoreSnap = await getDoc(doc(firestore, "stores", prevStoreId));
                prevStoreStillExists = prevStoreSnap.exists();
              }

              if (existingUserDocData.role === "super-admin" || (isDifferentStore && prevStoreStillExists)) {
                await signOut(auth);
                const suggestion = buildFallbackId(freshKey.storeId, idInfo.normalized);
                setLoginIdError("This Login ID / Email already belongs to another account. Please choose a different ID.");
                setSuggestedLoginId(suggestion);
                toast({ variant: "destructive", title: "Login ID Unavailable", description: "Choose a unique Login ID for this store." });
                return;
              }
            }
          } catch {
            const suggestion = buildFallbackId(freshKey.storeId, idInfo.normalized);
            setLoginIdError(
              `Login ID "${loginId.trim()}" is already registered. Choose a new Login ID (like "${suggestion}") or enter the previous password if reactivating.`
            );
            setSuggestedLoginId(suggestion);
            toast({
              variant: "destructive",
              title: "Login ID Already Registered",
              description: `Please enter a different Login ID (for example: ${suggestion}).`,
            });
            return;
          }
        } else {
          throw authCreateErr;
        }
      }

      const displayId = idInfo.isEmail ? idInfo.normalized : loginId.trim();

      // 5. Commit activation records atomically
      const batch = writeBatch(firestore);

      const userPayload: Record<string, any> = {
        uid,
        email: idInfo.authEmail,
        loginId: displayId,
        role: "store-owner",
        storeId: freshKey.storeId,
        name: freshKey.ownerName || freshKey.storeName,
        phone: freshKey.whatsappNumber || storeInfo.phone || "",
        updatedAt: serverTimestamp(),
      };
      if (!existingUserDocData) {
        userPayload.createdAt = serverTimestamp();
      }
      batch.set(doc(firestore, "users", uid), userPayload, { merge: true });

      if (!idInfo.isEmail) {
        batch.set(
          doc(firestore, "storeLogins", idInfo.normalized),
          {
            loginId: idInfo.normalized,
            displayId,
            authEmail: idInfo.authEmail,
            storeId: freshKey.storeId,
            role: "store-owner",
            uid,
            updatedAt: serverTimestamp(),
          },
          { merge: true }
        );
      }

      batch.set(
        doc(firestore, "invites", idInfo.authEmail),
        {
          email: idInfo.authEmail,
          loginId: displayId,
          role: "store-owner",
          storeId: freshKey.storeId,
          status: "active",
          createdAt: serverTimestamp(),
        },
        { merge: true }
      );

      batch.update(doc(firestore, "activationKeys", normalizedKey), {
        status: "used",
        activatedByUid: uid,
        activatedLoginId: displayId,
        activatedAt: serverTimestamp(),
      });

      batch.update(doc(firestore, "stores", freshKey.storeId), {
        activationStatus: "activated",
        loginId: displayId,
        authEmail: idInfo.authEmail,
        ownerUid: uid,
        activatedAt: serverTimestamp(),
      });

      await batch.commit();

      if (typeof window !== "undefined") {
        localStorage.removeItem("sm_admin_store_override");
        localStorage.setItem("sm_active_store_id", freshKey.storeId);
      }

      setActivatedResult({
        storeName: freshKey.storeName,
        storeId: freshKey.storeId,
        loginId: displayId,
      });

      toast({
        title: "Account Activated!",
        description: `Welcome to ${freshKey.storeName}. You can now login with ID "${displayId}".`,
      });
    } catch (error: any) {
      console.warn("Activation failed:", error?.code || error?.message);
      // Avoid leaving an orphaned Auth account if the Firestore batch failed
      if (createdAuthUser) {
        try {
          await deleteUser(createdAuthUser);
        } catch {
          // Ignore cleanup errors
        }
      }
      let msg = error.message || "Activation failed. Please try again.";
      if (error.code === "auth/email-already-in-use") {
        msg = "This Login ID / Email is already registered. Please choose a different Login ID.";
      } else if (error.code === "auth/weak-password") {
        msg = "Password is too weak. Please use at least 6 characters.";
      } else if (error.code === "auth/invalid-email") {
        msg = "Please enter a valid Login ID or Email.";
      }
      toast({ variant: "destructive", title: "Activation Failed", description: msg });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleGoToLogin = async () => {
    try {
      if (typeof window !== "undefined") {
        localStorage.removeItem("sm_active_store_id");
        localStorage.removeItem("sm_admin_store_override");
      }
      await signOut(auth);
    } catch {
      // Ignore sign out issues
    }
    const idParam = activatedResult?.loginId
      ? `?id=${encodeURIComponent(activatedResult.loginId)}`
      : "";
    window.location.href = `/login${idParam}`;
  };

  const passwordsMatch = retypePassword.length > 0 && password === retypePassword;
  const passwordsMismatch = retypePassword.length > 0 && password !== retypePassword;
  return (
    <div className="min-h-screen flex flex-col md:flex-row bg-background">
      {/* Left Editorial Panel */}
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
          <p className="font-mono text-xs uppercase tracking-[0.2em] text-primary-foreground/70">
            License Activation
          </p>
          <h1 className="font-headline text-4xl lg:text-5xl font-semibold leading-[1.12] tracking-tight text-primary-foreground">
            Activate Your Pharmacy Account.
          </h1>
          <div className="h-px w-16 bg-primary-foreground/30" />
          <p className="text-base leading-relaxed text-primary-foreground/80">
            Use the one-time Activation Key sent to your WhatsApp to set up your permanent Login ID &amp; Password.
          </p>
          <div className="space-y-3 text-sm text-primary-foreground/85 pt-2">
            <div className="flex items-center gap-3">
              <span className="h-6 w-6 rounded-sm border border-primary-foreground/30 flex items-center justify-center font-mono text-xs">1</span>
              Enter the Activation Key from WhatsApp
            </div>
            <div className="flex items-center gap-3">
              <span className="h-6 w-6 rounded-sm border border-primary-foreground/30 flex items-center justify-center font-mono text-xs">2</span>
              Choose your Login ID &amp; Password
            </div>
            <div className="flex items-center gap-3">
              <span className="h-6 w-6 rounded-sm border border-primary-foreground/30 flex items-center justify-center font-mono text-xs">3</span>
              Sign in anytime with your ID &amp; Password
            </div>
          </div>
        </div>

        <div className="relative z-10 text-xs text-primary-foreground/60">
          © 2026 Global Software · Smart Medical
        </div>
      </div>

      {/* Right Activation Form */}
      <div className="flex-1 flex items-center justify-center p-5 sm:p-8 md:p-10 bg-background">
        <div className="w-full max-w-md">
          <Card className="border border-border bg-card shadow-sm">
            {activatedResult ? (
              <>
                <CardHeader className="text-center space-y-3 pb-4">
                  <div className="mx-auto h-12 w-12 rounded border border-emerald-200 bg-emerald-50 flex items-center justify-center">
                    <CheckCircle2 className="h-6 w-6 text-emerald-700" />
                  </div>
                  <CardTitle className="font-headline text-2xl font-semibold tracking-tight text-emerald-800">
                    Account Activated!
                  </CardTitle>
                  <CardDescription className="text-sm">
                    Your store <strong>{activatedResult.storeName}</strong> is ready to use. Save your Login ID below.
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="p-4 rounded bg-muted/50 border border-border space-y-2">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-bold text-muted-foreground uppercase">Store ID</span>
                      <span className="font-mono font-black text-primary">{activatedResult.storeId}</span>
                    </div>
                    <div className="flex items-center justify-between text-xs border-t pt-2">
                      <span className="font-bold text-muted-foreground uppercase">Your Login ID</span>
                      <span className="font-mono font-black text-foreground text-sm">{activatedResult.loginId}</span>
                    </div>
                  </div>
                  <Button
                    className="w-full h-14 text-base font-black uppercase tracking-wider rounded-2xl gap-2 shadow-xl"
                    onClick={() => {
                      window.location.href = "/";
                    }}
                  >
                    Open Dashboard <ArrowRight className="h-5 w-5" />
                  </Button>
                  <Button
                    variant="outline"
                    className="w-full h-12 font-bold rounded-2xl gap-2"
                    onClick={handleGoToLogin}
                  >
                    <LogIn className="h-4 w-4" /> Sign Out &amp; Login with ID / Password
                  </Button>
                </CardContent>
              </>
            ) : (
              <>
                <CardHeader className="space-y-4 pb-5">
                  <div className="grid grid-cols-2 gap-1 p-1 rounded-2xl bg-muted border border-border/60">
                    <Link
                      href="/login"
                      className="flex items-center justify-center gap-1.5 min-h-10 px-2 py-1.5 rounded-xl text-muted-foreground hover:text-primary hover:bg-background/60 font-black text-[11px] sm:text-xs uppercase tracking-wider transition-colors text-center leading-tight"
                    >
                      <ArrowLeft className="h-3.5 w-3.5 shrink-0" /> <span>Login</span>
                    </Link>
                    <div className="flex items-center justify-center gap-1.5 min-h-10 px-2 py-1.5 rounded-xl bg-background text-primary font-black text-[11px] sm:text-xs uppercase tracking-wider shadow-sm text-center leading-tight">
                      <KeyRound className="h-3.5 w-3.5 shrink-0" /> <span>Activate License</span>
                    </div>
                  </div>
                  <div className="space-y-1">
                    <CardTitle className="text-2xl md:text-3xl font-black uppercase tracking-tight">
                      Activate License
                    </CardTitle>
                    <CardDescription className="text-sm font-medium">
                      Enter your WhatsApp Activation Key, Login ID &amp; Password.
                    </CardDescription>
                  </div>
                </CardHeader>
                <CardContent>
                  <form onSubmit={handleActivate} className="space-y-4">
                    {/* Activation Key */}
                    <div className="space-y-1.5">
                      <Label className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">
                        Activation Key (from WhatsApp)*
                      </Label>
                      <div className="flex gap-2">
                        <div className="relative flex-1 group">
                          <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none">
                            <KeyRound className="h-4 w-4 text-muted-foreground group-focus-within:text-primary transition-colors" />
                          </div>
                          <Input
                            placeholder="SM-XXXX-XXXX-XXXX"
                            value={activationKey}
                            onChange={(e) => {
                              const val = e.target.value.toUpperCase();
                              setActivationKey(val);
                              if (verifiedKey && normalizeActivationKey(val) !== verifiedKey.key) {
                                setVerifiedKey(null);
                              }
                              if (keyError) setKeyError(null);
                            }}
                            className="h-12 pl-10 bg-background font-mono font-bold tracking-wider rounded-xl uppercase"
                            required
                          />
                        </div>
                        <Button
                          type="button"
                          variant="outline"
                          className="h-12 px-4 font-bold rounded-xl shrink-0"
                          disabled={isVerifyingKey || !activationKey.trim()}
                          onClick={() => verifyKey(activationKey)}
                        >
                          {isVerifyingKey ? <Loader2 className="h-4 w-4 animate-spin" /> : "Verify"}
                        </Button>
                      </div>

                      {verifiedKey && (
                        <div className="p-3 bg-green-50 border border-green-200 rounded-xl flex items-start gap-2.5 mt-2">
                          <Building2 className="h-4 w-4 text-green-700 shrink-0 mt-0.5" />
                          <div className="text-xs leading-snug">
                            <p className="font-black text-green-800 uppercase">{verifiedKey.storeName}</p>
                            <div className="flex items-center gap-2 mt-1">
                              <span className="font-mono font-bold text-green-700">ID: {verifiedKey.storeId}</span>
                              {verifiedKey.planName && (
                                <Badge className="bg-green-600 text-[9px] h-4 uppercase">{verifiedKey.planName}</Badge>
                              )}
                            </div>
                          </div>
                        </div>
                      )}

                      {keyError && (
                        <p className="text-xs font-bold text-destructive flex items-center gap-1.5 mt-1">
                          <AlertCircle className="h-3.5 w-3.5 shrink-0" /> {keyError}
                        </p>
                      )}
                    </div>

                    {/* Login ID */}
                    <div className="space-y-1.5">
                      <Label className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">
                        Login ID / User ID*
                      </Label>
                      <div className="relative group">
                        <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none">
                          <User className="h-4 w-4 text-muted-foreground group-focus-within:text-primary transition-colors" />
                        </div>
                        <Input
                          placeholder="e.g. LIFE-1234 or mypharmacy"
                          value={loginId}
                          onChange={(e) => {
                            setLoginId(e.target.value);
                            if (loginIdError) setLoginIdError(null);
                            if (suggestedLoginId) setSuggestedLoginId(null);
                          }}
                          className="h-12 pl-10 bg-background font-semibold rounded-xl"
                          required
                        />
                      </div>
                      {loginIdError ? (
                        <div className="p-2.5 bg-destructive/10 border border-destructive/20 rounded-xl space-y-1.5 mt-1">
                          <p className="text-xs font-bold text-destructive flex items-start gap-1.5">
                            <AlertCircle className="h-3.5 w-3.5 shrink-0 mt-0.5" />
                            <span>{loginIdError}</span>
                          </p>
                          {suggestedLoginId && (
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              className="h-7 text-[11px] font-black border-destructive/30 text-destructive hover:bg-destructive hover:text-white"
                              onClick={() => {
                                setLoginId(suggestedLoginId);
                                setLoginIdError(null);
                                setSuggestedLoginId(null);
                              }}
                            >
                              Use Suggested ID: {suggestedLoginId}
                            </Button>
                          )}
                        </div>
                      ) : (
                        <p className="text-[10px] text-muted-foreground font-medium ml-1">
                          You will use this ID (or email) &amp; password to login every time.
                        </p>
                      )}
                    </div>

                    {/* Password */}
                    <div className="space-y-1.5">
                      <Label className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">
                        Create Password*
                      </Label>
                      <div className="relative group">
                        <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none">
                          <Lock className="h-4 w-4 text-muted-foreground group-focus-within:text-primary transition-colors" />
                        </div>
                        <Input
                          type={showPassword ? "text" : "password"}
                          placeholder="Min 6 characters"
                          value={password}
                          onChange={(e) => setPassword(e.target.value)}
                          className="h-12 pl-10 pr-10 bg-background font-semibold rounded-xl"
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

                    {/* Retype Password */}
                    <div className="space-y-1.5">
                      <Label className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">
                        Retype Password*
                      </Label>
                      <div className="relative group">
                        <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none">
                          <Lock className="h-4 w-4 text-muted-foreground group-focus-within:text-primary transition-colors" />
                        </div>
                        <Input
                          type={showRetypePassword ? "text" : "password"}
                          placeholder="Re-enter password"
                          value={retypePassword}
                          onChange={(e) => setRetypePassword(e.target.value)}
                          className="h-12 pl-10 pr-10 bg-background font-semibold rounded-xl"
                          required
                        />
                        <button
                          type="button"
                          onClick={() => setShowRetypePassword((v) => !v)}
                          className="absolute inset-y-0 right-0 pr-3.5 flex items-center text-muted-foreground hover:text-foreground"
                          aria-label={showRetypePassword ? "Hide password" : "Show password"}
                        >
                          {showRetypePassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                        </button>
                      </div>
                      {passwordsMatch && (
                        <p className="text-[10px] font-bold text-green-600 flex items-center gap-1 ml-1">
                          <CheckCircle2 className="h-3 w-3" /> Passwords match
                        </p>
                      )}
                      {passwordsMismatch && (
                        <p className="text-[10px] font-bold text-destructive flex items-center gap-1 ml-1">
                          <AlertCircle className="h-3 w-3" /> Passwords do not match
                        </p>
                      )}
                    </div>

                    <Button
                      type="submit"
                      className="w-full h-14 text-base font-black uppercase tracking-widest shadow-xl rounded-2xl mt-2"
                      disabled={isSubmitting || passwordsMismatch}
                    >
                      {isSubmitting ? (
                        <div className="flex items-center gap-2">
                          <Loader2 className="h-5 w-5 animate-spin" />
                          <span>Activating...</span>
                        </div>
                      ) : (
                        "Activate License"
                      )}
                    </Button>
                  </form>

                  <div className="mt-6 pt-5 border-t border-dashed flex items-center justify-center gap-2 text-muted-foreground">
                    <ShieldCheck className="h-4 w-4 text-primary" />
                    <span className="text-[10px] font-black uppercase tracking-widest">
                      One-Time Secure Activation
                    </span>
                  </div>
                </CardContent>
              </>
            )}
          </Card>
        </div>
      </div>
    </div>
  );
}

export default function ActivatePage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center bg-background">
          <Loader2 className="animate-spin text-primary h-10 w-10" />
        </div>
      }
    >
      <ActivateAccountForm />
    </Suspense>
  );
}
