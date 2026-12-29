# Smart Medical Store - Management System

An optimized, professional medical store management application built with Next.js and Firebase.

## Manual Migration / Backup Instructions
If you encounter a "Failed to download workspace" error in Firebase Studio, follow these steps to secure your work:

### 1. Secure Your Data
Go to **Settings > Store Maintenance** and click **"Backup Data"**. This will generate a JSON file containing all your medicines, bills, patients, and expenses.

### 2. Manual Source Code Copy
If the ZIP download fails, manually copy the content of these critical files:
- `src/app/page.tsx` (Dashboard)
- `src/app/billing/page.tsx` (Sales Engine)
- `src/app/medicines/page.tsx` (Inventory Engine)
- `src/firebase/config.ts` (Firebase Credentials)

### 3. Move to Google AI Studio
You can continue building by importing these files into **Google Antigravity** or **Google AI Studio** prompts.

### 4. Local Development
To run this project locally:
1. Copy all files into a new Next.js project.
2. Run `npm install`.
3. Set up your `.env` with the Firebase keys from `src/firebase/config.ts`.
4. Run `npm run dev`.

## Key Features
- **Index-Free Billing**: Optimized queries that work without manual index setup.
- **Local Cache Persistence**: Works even with intermittent internet.
- **Half-Page Invoices**: Authentic medical store receipt style (A5 size).
- **Vendor Ledger**: Automated debt tracking for suppliers.
- **Profit Analysis**: Real-time Net Profit calculation (Sales - COGS - Expenses).