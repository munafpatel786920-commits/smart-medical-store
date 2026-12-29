
'use server';
/**
 * @fileOverview An AI-powered inventory optimizer.
 */

import { ai } from '@/ai/genkit';
import { z } from 'genkit';
import { genkit } from 'genkit';
import { googleAI } from '@genkit-ai/google-genai';

const AiInventoryOptimizerInputSchema = z.object({
  apiKey: z.string().optional().describe('Optional user-provided Gemini API Key.'),
  historicalSalesData: z.array(z.any()),
  currentStockLevels: z.array(z.any()),
  medicineExpiryDates: z.array(z.any()),
});
export type AiInventoryOptimizerInput = z.infer<typeof AiInventoryOptimizerInputSchema>;

const AiInventoryOptimizerOutputSchema = z.object({
  reorderSuggestions: z.array(
    z.object({
      medicine_name: z.string(),
      suggested_quantity: z.number().int(),
      reason: z.string(),
    })
  ),
  demandFluctuations: z.array(
    z.object({
      medicine_name: z.string(),
      period: z.string(),
      trend: z.string(),
      notes: z.string().optional(),
    })
  ),
  overallSummary: z.string(),
});
export type AiInventoryOptimizerOutput = z.infer<typeof AiInventoryOptimizerOutputSchema>;

export async function aiInventoryOptimizer(input: AiInventoryOptimizerInput): Promise<AiInventoryOptimizerOutput> {
  return aiInventoryOptimizerFlow(input);
}

const aiInventoryOptimizerFlow = ai.defineFlow(
  {
    name: 'aiInventoryOptimizerFlow',
    inputSchema: AiInventoryOptimizerInputSchema,
    outputSchema: AiInventoryOptimizerOutputSchema,
  },
  async (input) => {
    const activeAi = input.apiKey 
      ? genkit({ plugins: [googleAI({ apiKey: input.apiKey })] })
      : ai;

    const { output } = await activeAi.generate({
      model: 'googleai/gemini-1.5-flash',
      prompt: `Analyze the provided pharmacy inventory and sales data. 
      Identify medicines that need reordering based on low stock or high sales. 
      Identify medicines expiring soon. Provide a concise summary.`,
      output: { schema: AiInventoryOptimizerOutputSchema }
    });
    
    if (!output) throw new Error("AI failed to analyze inventory.");
    return output;
  }
);
