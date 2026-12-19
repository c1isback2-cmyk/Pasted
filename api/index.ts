import type { Request, Response } from 'express';
import { createApiApp } from '../server/createApp';

const { app } = createApiApp();

export default function handler(req: Request, res: Response) {
  // Restore original /api/<path> when forwarded through vercel.json rewrite
  const rawUrl = req.url || '/api';
  const parsed = new URL(rawUrl, 'http://localhost');
  const forwardedPath = parsed.searchParams.get('__wdnc_path');
  if (forwardedPath !== null) {
    parsed.searchParams.delete('__wdnc_path');
    const cleanPath = forwardedPath.replace(/^\/+/, '');
    const qs = parsed.searchParams.toString();
    req.url = `/api/${cleanPath}${qs ? `?${qs}` : ''}`;
  }

  return app(req, res);
}
