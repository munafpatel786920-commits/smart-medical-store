import Link from "next/link";
import { Button } from "@/components/ui/button";
import { AlertCircle } from "lucide-react";

export default function NotFound() {
  return (
    <div className="min-h-screen flex flex-col items-center justify-center p-6 bg-background text-foreground">
      <div className="max-w-md w-full text-center space-y-4">
        <div className="mx-auto h-16 w-16 rounded-2xl bg-primary/10 text-primary flex items-center justify-center">
          <AlertCircle className="h-8 w-8" />
        </div>
        <h1 className="text-4xl font-black uppercase tracking-tight">404</h1>
        <h2 className="text-xl font-bold uppercase tracking-wider">Page Not Found</h2>
        <p className="text-sm text-muted-foreground font-medium">
          The requested pharmacy management page could not be found.
        </p>
        <div className="pt-2">
          <Button asChild className="h-12 px-8 font-black uppercase tracking-wider rounded-xl">
            <Link href="/">Back to Dashboard</Link>
          </Button>
        </div>
      </div>
    </div>
  );
}
