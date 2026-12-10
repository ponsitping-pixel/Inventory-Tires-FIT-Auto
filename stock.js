// Vercel Serverless Function: เก็บ/อ่านข้อมูลสต็อกที่นำเข้า เพื่อให้ทุกอุปกรณ์เห็นตรงกัน
// ต้องเชื่อม Vercel Blob (แบบ Public) กับโปรเจกต์ และตั้ง Environment Variable: IMPORT_PASSWORD
import { put, list, del } from '@vercel/blob';

const PREFIX = 'tire-stock/data-';
const newestFirst = (a, b) => new Date(b.uploadedAt) - new Date(a.uploadedAt);

export default async function handler(req, res) {
  try {
    if (req.method === 'GET') {
      const { blobs } = await list({ prefix: PREFIX });
      if (!blobs.length) {
        res.status(404).json({ error: 'no data' });
        return;
      }
      blobs.sort(newestFirst);
      const r = await fetch(blobs[0].url, { cache: 'no-store' });
      const text = await r.text();
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.setHeader('Cache-Control', 'no-store');
      res.status(200).send(text);
      return;
    }

    if (req.method === 'POST') {
      const expected = process.env.IMPORT_PASSWORD;
      if (!expected) {
        res.status(500).json({ error: 'IMPORT_PASSWORD is not set' });
        return;
      }
      let given = '';
      try { given = decodeURIComponent(req.headers['x-import-password'] || ''); } catch (e) { given = ''; }
      if (given !== expected) {
        res.status(401).json({ error: 'unauthorized' });
        return;
      }
      const b = req.body;
      const ok = b && Array.isArray(b.R) && Array.isArray(b.P) && Array.isArray(b.B) &&
        Array.isArray(b.BA) && Array.isArray(b.CT) && b.R.length >= 100 && typeof b.key === 'string';
      if (!ok) {
        res.status(400).json({ error: 'invalid payload' });
        return;
      }
      await put(PREFIX + Date.now() + '.json', JSON.stringify(b), {
        access: 'public',
        contentType: 'application/json',
        addRandomSuffix: true,
      });
      // เก็บไว้ 3 ฉบับล่าสุด ลบของเก่า
      const { blobs } = await list({ prefix: PREFIX });
      blobs.sort(newestFirst);
      const old = blobs.slice(3).map((x) => x.url);
      if (old.length) await del(old);
      res.status(200).json({ ok: true });
      return;
    }

    res.setHeader('Allow', 'GET, POST');
    res.status(405).json({ error: 'method not allowed' });
  } catch (e) {
    res.status(500).json({ error: String((e && e.message) || e) });
  }
}
