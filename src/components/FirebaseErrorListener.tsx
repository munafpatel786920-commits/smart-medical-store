
"use client";

import { useEffect, useState } from "react";
import { errorEmitter, FirestorePermissionError } from "@/firebase";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { ScrollArea } from "@/components/ui/scroll-area";

export function FirebaseErrorListener() {
  const [error, setError] = useState<FirestorePermissionError | null>(null);

  useEffect(() => {
    const handlePermissionError = (err: FirestorePermissionError) => {
      setError(err);
    };

    errorEmitter.on("permission-error", handlePermissionError);
    return () => {
      errorEmitter.off("permission-error", handlePermissionError);
    };
  }, []);

  if (!error) return null;

  return (
    <AlertDialog open={!!error} onOpenChange={() => setError(null)}>
      <AlertDialogContent className="max-w-2xl">
        <AlertDialogHeader>
          <AlertDialogTitle className="text-destructive flex items-center gap-2">
            Firestore Permission Denied
          </AlertDialogTitle>
          <AlertDialogDescription>
            The database request was denied by Security Rules. This usually means you need to update your Firestore rules to allow this operation.
          </AlertDialogDescription>
        </AlertDialogHeader>
        
        <div className="bg-muted p-4 rounded-md font-mono text-xs space-y-2">
          <div className="flex justify-between border-b pb-1">
            <span className="font-bold">Operation:</span>
            <span className="uppercase text-primary">{error.context.operation}</span>
          </div>
          <div className="flex justify-between border-b pb-1">
            <span className="font-bold">Path:</span>
            <span className="text-primary">{error.context.path}</span>
          </div>
          {error.context.requestResourceData && (
            <div className="space-y-1">
              <span className="font-bold">Data Payload:</span>
              <ScrollArea className="h-32 w-full rounded border bg-background p-2">
                <pre>{JSON.stringify(error.context.requestResourceData, null, 2)}</pre>
              </ScrollArea>
            </div>
          )}
        </div>

        <AlertDialogFooter>
          <AlertDialogAction onClick={() => setError(null)}>Dismiss</AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
