# **App Name**: Smart Medical Store

## Core Features:

- Admin Authentication & Access Control: Secure login for administrators using Firebase Authentication (Email + Password), ensuring restricted access to management functionalities.
- Medicine Inventory Management: Comprehensive CRUD (Create, Read, Update, Delete) operations for medicines, including search, filter by expiry date, and real-time stock quantity display. Data stored in Firebase Firestore.
- Sales & Billing Processing: Streamlined interface to create new bills, add multiple medicines, auto-calculate total amount, and generate bills for printing or PDF download. Sales data is saved to Firebase Firestore.
- Customer & Supplier Management: Functionality to add new customers and suppliers, view their respective lists, edit details, and track customer purchase history and supplier medicine contributions, stored in Firebase Firestore.
- Dashboard & Key Insights: A dynamic dashboard displaying key operational metrics such as today's total sales, overall medicine stock, low-stock items, and medicines approaching expiry, pulled from Firebase Firestore.
- Comprehensive Reporting & Export: Generate daily and monthly sales reports from Firebase Firestore data, with options to export these reports to external formats like Excel for further analysis.
- AI-Powered Inventory Optimization: An AI tool that analyzes historical sales data and current inventory levels in Firebase Firestore to proactively suggest optimal reordering quantities and identify potential demand fluctuations, preventing stockouts and reducing waste.

## Style Guidelines:

- Primary color: Professional blue (#336BCC) chosen to evoke trust, clarity, and reliability, fitting for a medical establishment.
- Background color: A subtle, desaturated light grey-blue (#ECEFF3) providing a clean, airy, and unobtrusive canvas for content.
- Accent color: A vibrant cyan-blue (#52CCEF) to highlight calls-to-action, active elements, and important alerts, offering a crisp contrast.
- Body and headline font: 'Inter' (grotesque-style sans-serif) for its modern, machined, and neutral aesthetic, ensuring readability and a professional appearance across all text elements.
- Utilize a consistent set of simple, clean line-art or filled icons for navigation (Dashboard, Medicines, Billing, Customers, Suppliers, Reports) and key actions, maintaining a uniform and easy-to-understand visual language.
- Implement a fully responsive grid layout that seamlessly adapts content for optimal viewing on desktop, tablet, and mobile screens. Employ a sticky sidebar navigation for desktop and a prominent bottom navigation bar for mobile devices.
- Incorporate subtle and quick animations for transitions (e.g., page loads, sidebar toggles) and micro-interactions (e.g., button presses, input field focus), enhancing user feedback without being distracting, consistent with a clean pharmacy style.