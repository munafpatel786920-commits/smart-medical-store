"use client";

import Link from "next/link";
import { Lock, KeyRound, ArrowLeft } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";

export function DemoLockedCard({ sectionName }: { sectionName: string }) {
  return (
    <div className="flex items-center justify-center min-h-[65vh] p-4">
      <Card className="max-w-md w-full border-amber-200 shadow-xl bg-card">
        <CardHeader className="text-center space-y-3 pb-3">
          <div className="mx-auto h-14 w-14 rounded-2xl bg-amber-100 text-amber-700 flex items-center justify-center">
            <Lock className="h-7 w-7" />
          </div>
          <CardTitle className="text-2xl font-black uppercase tracking-tight">
            {sectionName} Locked
          </CardTitle>
          <CardDescription className="text-sm font-medium">
            <strong>{sectionName}</strong> is restricted in Demo Mode. Activate your Store License with your WhatsApp Activation Key to unlock full store controls, financial reports, staff management, and settings.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3 pt-2">
          <Button asChild className="w-full h-12 rounded-xl font-black uppercase tracking-wider gap-2 shadow-lg">
            <Link href="/activate">
              <KeyRound className="h-4 w-4" /> Activate License Key
            </Link>
          </Button>
          <Button asChild variant="outline" className="w-full h-11 rounded-xl font-bold gap-2">
            <Link href="/">
              <ArrowLeft className="h-4 w-4" /> Back to Demo Dashboard
            </Link>
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}
