import { MongoClient } from "mongodb";

const uri = process.env.MONGODB_URI;
const dbName = process.env.MONGODB_DB_NAME || "pizzahub";

if (!uri) {
  throw new Error("MONGODB_URI environment variable is missing");
}

let cachedClient = null;
let cachedDb = null;
let connectionPromise = null;

export async function connectDB() {
  if (cachedDb && cachedClient?.topology?.isConnected()) {
    return { client: cachedClient, db: cachedDb };
  }

  if (!connectionPromise) {
    const client = new MongoClient(uri, {
      maxPoolSize: 10,
      minPoolSize: 2,
    });

    connectionPromise = client
      .connect()
      .then((connectedClient) => {
        cachedClient = connectedClient;
        cachedDb = connectedClient.db(dbName);

        connectedClient.on("close", () => {
          cachedClient = null;
          cachedDb = null;
          connectionPromise = null;
        });

        connectedClient.on("error", () => {
          connectionPromise = null;
        });

        return { client: cachedClient, db: cachedDb };
      })
      .catch((err) => {
        connectionPromise = null;
        throw err;
      });
  }

  return connectionPromise;
}