import './globals.css';

export const metadata = {
  title: 'AI Investment Research Agent | Altuni AI Labs',
  description:
    'An AI-powered investment research agent that analyzes companies using TwelveData financial data and Google Gemini. Get instant INVEST or PASS decisions with detailed reports, SWOT analysis, and interactive Q&A.',
  keywords: 'investment research, AI agent, stock analysis, financial data, LangGraph, Gemini AI',
  authors: [{ name: 'Altuni AI Labs' }],
  openGraph: {
    title: 'AI Investment Research Agent',
    description: 'Analyze any company and get an AI-powered investment decision with full research report.',
    type: 'website',
  },
};

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
      </head>
      <body>{children}</body>
    </html>
  );
}
