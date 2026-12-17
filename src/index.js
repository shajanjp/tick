import { Hono } from 'hono';
import { cors } from 'hono/cors';
import trackersRouter from './routes/trackers.js';
import dailyRouter from './routes/daily.js';
import statsRouter from './routes/stats.js';

const app = new Hono();

app.use('/api/*', cors());

app.get('/api/health', (c) => c.json({ ok: true, service: 'daytick' }));

app.route('/api/trackers', trackersRouter);
app.route('/api/daily', dailyRouter);
app.route('/api/stats', statsRouter);

app.notFound((c) => {
  if (c.req.path.startsWith('/api/')) {
    return c.json({ success: false, error: 'Not found' }, 404);
  }
  if (c.env.ASSETS) {
    return c.env.ASSETS.fetch(c.req.raw);
  }
  return c.text('Not found', 404);
});

app.onError((error, c) => {
  console.error('Unhandled error:', error);
  return c.json({ success: false, error: 'Internal server error' }, 500);
});

export default app;
