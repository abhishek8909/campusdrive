const pdfParse = require('pdf-parse');

const STOP_WORDS = new Set([
  'the', 'and', 'for', 'that', 'with', 'this', 'from', 'have', 'are', 'was',
  'were', 'been', 'will', 'would', 'could', 'should', 'about', 'into', 'your',
  'their', 'there', 'which', 'when', 'where', 'what', 'page', 'also', 'than',
  'then', 'them', 'these', 'those', 'only', 'such', 'more', 'most', 'some',
  'very', 'just', 'over', 'each', 'other', 'using', 'used', 'make', 'made',
]);

function extractLocalTagsAndSummary(text, filename) {
  const clean = (text || '').replace(/\s+/g, ' ').trim();
  const summary = clean
    ? clean.slice(0, 180) + (clean.length > 180 ? '...' : '')
    : `PDF document: ${filename}`;

  const freq = {};
  const words = clean.toLowerCase().match(/[a-z]{4,18}/g) || [];
  for (const w of words) {
    if (!STOP_WORDS.has(w)) {
      freq[w] = (freq[w] || 0) + 1;
    }
  }
  const tags = Object.entries(freq)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 4)
    .map(([word]) => word);

  return { tags: tags.length ? tags : ['pdf', 'document'], summary };
}

/**
 * Optional AI Bonus: generates automatic tags and a short summary for uploaded PDFs.
 * Uses the free Hugging Face Inference API when HF_API_TOKEN is configured,
 * and falls back gracefully to deterministic keyword extraction otherwise.
 */
async function analyzePdf(buffer, filename) {
  let text = '';
  try {
    const parsed = await pdfParse(buffer);
    text = (parsed.text || '').replace(/\s+/g, ' ').trim();
  } catch {
    return { tags: ['pdf'], summary: `PDF document: ${filename}` };
  }

  const local = extractLocalTagsAndSummary(text, filename);
  const hfToken = process.env.HF_API_TOKEN;
  if (!hfToken || text.length < 80) {
    return local;
  }

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    const res = await fetch(
      'https://api-inference.huggingface.co/models/facebook/bart-large-cnn',
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${hfToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          inputs: text.slice(0, 1800),
          parameters: { max_length: 45, min_length: 12 },
        }),
        signal: controller.signal,
      }
    );
    clearTimeout(timer);
    if (res.ok) {
      const json = await res.json();
      const aiSummary = Array.isArray(json) && json[0]?.summary_text;
      if (aiSummary) {
        return { tags: local.tags, summary: aiSummary.trim() };
      }
    }
  } catch {
    // Graceful fallback to local summary if free HF endpoint is cold/rate-limited
  }

  return local;
}

module.exports = { analyzePdf };
