// Server-only configuration. Never import this module from /public.
// Secrets are injected through the runtime environment, not committed to Git.
export function getConfig() {
  return Object.freeze({
    appUrl: process.env.APP_URL || 'https://zip2repo-eight.vercel.app',
    geminiApiKey: process.env.GEMINI_API_KEY || '',
    geminiModel: process.env.GEMINI_MODEL || 'gemini-4-hydrogen',
    geminiMaxOutputTokens: 512,
    geminiThinkingLevel: 'LOW'
  });
}
