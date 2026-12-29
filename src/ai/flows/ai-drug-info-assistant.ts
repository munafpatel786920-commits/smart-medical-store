
'use server';
/**
 * @fileOverview An AI assistant that provides comprehensive information about medicines.
 *
 * - getDrugInformation - A function that retrieves information about a given medicine.
 */

import { ai } from '@/ai/genkit';
import { z } from 'genkit';
import { genkit } from 'genkit';
import { googleAI } from '@genkit-ai/google-genai';

const AiDrugInfoAssistantInputSchema = z.object({
  medicineName: z.string().describe('The name of the medicine.'),
  apiKey: z.string().optional().describe('Optional user-provided Gemini API Key.'),
});
export type AiDrugInfoAssistantInput = z.infer<typeof AiDrugInfoAssistantInputSchema>;

const AiDrugInfoAssistantOutputSchema = z.object({
  medicineName: z.string().describe('The name of the medicine researched.'),
  uses: z.string().describe('The common uses and indications of the medicine.'),
  sideEffects: z.string().describe('Potential side effects associated with the medicine.'),
  drugInteractions: z.string().describe('Possible drug interactions with other substances or medicines.'),
});
export type AiDrugInfoAssistantOutput = z.infer<typeof AiDrugInfoAssistantOutputSchema>;

export async function getDrugInformation(input: AiDrugInfoAssistantInput): Promise<AiDrugInfoAssistantOutput> {
  return aiDrugInfoAssistantFlow(input);
}

const aiDrugInfoAssistantFlow = ai.defineFlow(
  {
    name: 'aiDrugInfoAssistantFlow',
    inputSchema: AiDrugInfoAssistantInputSchema,
    outputSchema: AiDrugInfoAssistantOutputSchema,
  },
  async (input) => {
    // Determine which Genkit instance to use based on the provided API Key
    const activeAi = (input.apiKey && input.apiKey.trim().length > 10) 
      ? genkit({ plugins: [googleAI({ apiKey: input.apiKey })] })
      : ai;

    try {
      const { output } = await activeAi.generate({
        model: 'googleai/gemini-1.5-flash',
        prompt: `You are a professional Clinical Pharmacist. 
        Provide clear, scientifically accurate information for "${input.medicineName}":
        1. Uses: Why is it prescribed?
        2. Side Effects: Common and serious risks.
        3. Interactions: Major drugs or foods to avoid.
        Strictly follow the JSON schema for output.`,
        output: { schema: AiDrugInfoAssistantOutputSchema },
        config: {
          safetySettings: [
            { category: 'HARM_CATEGORY_HARASSMENT', threshold: 'BLOCK_NONE' },
            { category: 'HARM_CATEGORY_HATE_SPEECH', threshold: 'BLOCK_NONE' },
            { category: 'HARM_CATEGORY_SEXUALLY_EXPLICIT', threshold: 'BLOCK_NONE' },
            { category: 'HARM_CATEGORY_DANGEROUS_CONTENT', threshold: 'BLOCK_NONE' },
          ],
        },
      });

      if (!output) {
        throw new Error("AI model returned no data. Check if your API key has enough quota.");
      }
      return output;
    } catch (error: any) {
      console.error("Genkit Flow Error:", error);
      
      const errorMessage = error.message?.toLowerCase() || "";
      
      if (errorMessage.includes('403') || errorMessage.includes('forbidden') || errorMessage.includes('permission_denied')) {
        throw new Error("API_ACCESS_DENIED: Gemini API is blocked. Please visit Google AI Studio, get a valid key, and add it in Settings.");
      }
      
      if (errorMessage.includes('api_key_invalid') || errorMessage.includes('invalid api key')) {
        throw new Error("INVALID_API_KEY: The API Key provided in Settings is invalid. Please double-check it.");
      }

      throw new Error(error.message || "Failed to retrieve drug information. Please try again.");
    }
  }
);
