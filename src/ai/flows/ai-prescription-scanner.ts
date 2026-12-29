
'use server';
/**
 * @fileOverview AI Prescription Scanner.
 */

import { ai } from '@/ai/genkit';
import { z } from 'genkit';
import { genkit } from 'genkit';
import { googleAI } from '@genkit-ai/google-genai';

const ScanPrescriptionInputSchema = z.object({
  photoDataUri: z.string().describe("A photo of a prescription as a data URI."),
  apiKey: z.string().optional().describe('Optional user-provided Gemini API Key.'),
});
export type ScanPrescriptionInput = z.infer<typeof ScanPrescriptionInputSchema>;

const ScanPrescriptionOutputSchema = z.object({
  medicines: z.array(z.object({
    name: z.string(),
    dosage: z.string(),
    confidence: z.string(),
  })),
  isPrescription: z.boolean(),
  summary: z.string(),
});
export type ScanPrescriptionOutput = z.infer<typeof ScanPrescriptionOutputSchema>;

export async function scanPrescription(input: ScanPrescriptionInput): Promise<ScanPrescriptionOutput> {
  return scanPrescriptionFlow(input);
}

const scanPrescriptionFlow = ai.defineFlow(
  {
    name: 'scanPrescriptionFlow',
    inputSchema: ScanPrescriptionInputSchema,
    outputSchema: ScanPrescriptionOutputSchema,
  },
  async (input) => {
    const activeAi = input.apiKey 
      ? genkit({ plugins: [googleAI({ apiKey: input.apiKey })] })
      : ai;

    const { output } = await activeAi.generate({
      model: 'googleai/gemini-1.5-flash',
      prompt: [
        { media: { url: input.photoDataUri } },
        { text: `Analyze this medical prescription image. 
        Extract all medicine names and dosage instructions. 
        Return High confidence for clear text, Medium for messy handwriting. 
        If it's not a prescription, set isPrescription to false.` }
      ],
      output: { schema: ScanPrescriptionOutputSchema }
    });
    
    if (!output) throw new Error("AI failed to read prescription.");
    return output;
  }
);
