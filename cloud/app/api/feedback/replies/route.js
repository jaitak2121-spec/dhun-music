import {db} from '../../../../lib/db.mjs';
import {receiptHashes} from '../../../../lib/feedback.mjs';
import {jsonBody, limit, respond} from '../../../../lib/http.mjs';

export async function POST(request) {
  return respond(async () => {
    await limit(request, 'feedback-inbox', 60);
    const body = await jsonBody(request, 4096);
    const hashes = receiptHashes(body?.receipts);
    const sql = db();
    const replies = await sql`SELECT review, reply FROM dhun.feedback
      WHERE receipt_hash = ANY(${hashes}::text[]) AND reply IS NOT NULL
      AND created_at > now() - interval '180 days' ORDER BY created_at DESC`;
    return {replies};
  });
}
