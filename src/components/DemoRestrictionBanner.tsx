"use client";

import Link from "next/link";
import { Lock, KeyRound, ArrowLeft } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";

export function DemoLockedCard({ sectionName }: { sectionName: string }) {
  return (
    <div className="flex items-center justify-center min-h-[60vh] p-4">
      <Card className="max-w-md w-full border border-border bg-card shadow-sm">
        <CardHeader className="text-center space-y-3 pb-4 border-b border-border">
          <div className="mx-auto h-11 w-11 rounded border border-amber-300 bg-amber-50 text-amber-800 flex items-center justify-center">
            <Lock className="h-5 w-5" />
          </div>
          <CardTitle className="font-headline text-xl font-semibold tracking-tight text-foreground">
            {sectionName} Locked
          </CardTitle>
          <CardDescription className="text-sm leading-relaxed text-muted-foreground">
            <strong className="text-foreground">{sectionName}</strong> is restricted in Demo Mode.
            Activate your Store License with your WhatsApp Activation Key to unlock full ledger
            controls, reports, staff accounts, and settings.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-2.5 pt-5">
          <Button asChild className="w-full h-10 font-medium gap-2">
            <Link href="/activate">
              <KeyRound className="h-4 w-4" /> Activate License Key
            </Link>
          </Button>
          <Button asChild variant="outline" className="w-full h-10 font-medium gap-2">
            <Link href="/">
              <ArrowLeft className="h-4 w-4" /> Back to Dashboard
            </Link>
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}
