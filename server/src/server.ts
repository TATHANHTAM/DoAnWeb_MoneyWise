import 'dotenv/config';
import { createApp } from './app';
import { connectDb } from './db';

async function main() {
  const uri = process.env.MONGODB_URI;
  const port = Number(process.env.PORT) || 5000;

  if (!uri) {
    console.error('Missing MONGODB_URI environment variable.');
    process.exit(1);
  }
  if (!process.env.JWT_ACCESS_SECRET) {
    console.error('Missing JWT_ACCESS_SECRET environment variable.');
    process.exit(1);
  }

  await connectDb(uri);
  const app = createApp();
  app.listen(port, '0.0.0.0', () => {
    console.log(`MoneyWise API listening on http://0.0.0.0:${port}`);
  });
}

main().catch((err) => {
  console.error('Server failed to start:', err instanceof Error ? err.message : 'unknown');
  process.exit(1);
});
