import { NextResponse } from 'next/server';
import { runResearchAgent } from '@/lib/agent';

export async function POST(request) {
  try {
    const { companyName } = await request.json();

    if (!companyName || companyName.trim().length < 2) {
      return NextResponse.json({ error: 'Please provide a valid company name.' }, { status: 400 });
    }

    if (!process.env.GEMINI_API_KEY) {
      return NextResponse.json({ error: 'GEMINI_API_KEY is not configured.' }, { status: 500 });
    }

    if (!process.env.TWELVEDATA_API_KEY) {
      return NextResponse.json({ error: 'TWELVEDATA_API_KEY is not configured.' }, { status: 500 });
    }

    const result = await runResearchAgent(companyName.trim());

    if (result.error) {
      return NextResponse.json({ error: result.error }, { status: 422 });
    }

    return NextResponse.json({
      companyName: result.companyName,
      ticker: result.ticker,
      decision: result.decision,
      confidence: result.confidence,
      report: result.report,
      swot: result.swot,
      financialAnalysis: result.financialAnalysis,
      quote: result.quote,
      statistics: result.statistics,
      timeSeries: result.timeSeries,
      profile: result.profile,
      steps: result.steps,
    });
  } catch (err) {
    console.error('[/api/research] Error:', err);
    return NextResponse.json(
      { error: err.message || 'Internal server error during research.' },
      { status: 500 }
    );
  }
}
