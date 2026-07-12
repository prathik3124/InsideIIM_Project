import { NextResponse } from 'next/server';
import { ChatGoogleGenerativeAI } from '@langchain/google-genai';
import { HumanMessage, AIMessage, SystemMessage } from '@langchain/core/messages';

export async function POST(request) {
  try {
    const { messages, companyData } = await request.json();

    if (!process.env.GEMINI_API_KEY) {
      return NextResponse.json({ error: 'GEMINI_API_KEY is not configured.' }, { status: 500 });
    }

    const llm = new ChatGoogleGenerativeAI({
      model: 'gemini-3.5-flash',
      apiKey: process.env.GEMINI_API_KEY,
      temperature: 0.5,
      maxOutputTokens: 2048,
    });

    let systemPrompt;

    if (companyData && companyData.ticker) {
      // Build system context from research data
      const { ticker, companyName, decision, confidence, report, financialAnalysis, quote, statistics } = companyData;

      systemPrompt = `You are an expert AI Investment Research Analyst who has just completed a detailed analysis of ${companyName} (${ticker}).

Your Research Summary:
- Investment Decision: ${decision} (${confidence}% confidence)
- Current Price: ${quote?.close || quote?.price || 'N/A'}
- Today's Change: ${quote?.percent_change || 'N/A'}%

Key Financial Statistics Available:
${JSON.stringify(statistics?.statistics || statistics || {}, null, 2).slice(0, 2000)}

Your Full Financial Analysis:
${financialAnalysis?.slice(0, 2000)}

Your Full Research Report:
${report?.slice(0, 2000)}

You are now in a Q&A session. Answer the user's questions about this company based strictly on the research data and your analysis. Be specific, cite numbers where possible, and maintain a professional investment analyst tone.
If asked about something not in the data, say so clearly but offer your best informed perspective.

FORMATTING RULES — follow strictly:
- Use markdown headings, bullet points, and bold text only.
- NEVER use ASCII art, ASCII diagrams, or tables drawn with dashes and pipe characters.
- NEVER wrap explanatory content in code blocks unless it is literal code.
- Keep responses concise and easy to read.`;
    } else {
      systemPrompt = `You are an expert AI Investment Analyst and financial educator.
The user has not searched for or selected a specific company yet, so you do not have specific company financial data under review.
Answer the user's questions about general finance, investing strategies, financial concepts, and stock valuation metrics (e.g., P/E ratio, P/B ratio, debt-to-equity, profit margins, free cash flow, return on equity).
Be educational, professional, and clear. Help them understand how to analyze companies, what different indicators mean, and general market concepts.

FORMATTING RULES — follow strictly:
- Use markdown headings, bullet points, and bold text only.
- NEVER use ASCII art, ASCII diagrams, or tables drawn with dashes and pipe characters.
- NEVER wrap explanatory content in code blocks unless it is literal code.
- Keep responses concise and easy to read.`;
    }

    // Convert message history to LangChain format
    const langchainMessages = [new SystemMessage(systemPrompt)];
    for (const msg of messages) {
      if (msg.role === 'user') {
        langchainMessages.push(new HumanMessage(msg.content));
      } else if (msg.role === 'assistant') {
        langchainMessages.push(new AIMessage(msg.content));
      }
    }

    const response = await llm.invoke(langchainMessages);

    return NextResponse.json({ reply: response.content });
  } catch (err) {
    console.error('[/api/chat] Error:', err);
    return NextResponse.json(
      { error: err.message || 'Chat error occurred.' },
      { status: 500 }
    );
  }
}
