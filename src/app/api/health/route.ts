import { NextResponse } from 'next/server';

export async function GET() {
  return NextResponse.json({
    geminiEnvConfigured: Boolean(process.env.GEMINI_API_KEY?.trim()),
    deepgramEnvConfigured: Boolean(process.env.NEXT_PUBLIC_DEEPGRAM_API_KEY?.trim()),
    supabaseConfigured: Boolean(
      process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() &&
        process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim()
    ),
  });
}
