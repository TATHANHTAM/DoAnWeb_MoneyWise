import mongoose from 'mongoose';

export async function connectDb(uri: string): Promise<typeof mongoose> {
  if (!uri) {
    throw new Error('Missing MONGODB_URI environment variable');
  }
  mongoose.set('strictQuery', true);
  return mongoose.connect(uri);
}

export async function disconnectDb(): Promise<void> {
  if (mongoose.connection.readyState !== 0) {
    await mongoose.disconnect();
  }
}
