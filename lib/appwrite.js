import {
  Client,
  Databases,
  Storage,
  ID,
  Query,
  Avatars,
  Functions,
} from "appwrite";

const client = new Client();

client
  .setEndpoint(process.env.NEXT_PUBLIC_APPWRITE_ENDPOINT)
  .setProject(process.env.NEXT_PUBLIC_APPWRITE_PROJECT_ID);

export const databases = new Databases(client);
export const functions = new Functions(client);
export const storage = new Storage(client);
export const avatars = new Avatars(client);

export const DATABASE_ID = process.env.NEXT_PUBLIC_APPWRITE_DATABASE_ID;
export const COMPANIES_COLLECTION_ID =
  process.env.NEXT_PUBLIC_APPWRITE_COMPANIES_COLLECTION_ID;
export const RESUMES_COLLECTION_ID =
  process.env.NEXT_PUBLIC_APPWRITE_RESUMES_COLLECTION_ID;
export const BUCKET_ID = process.env.NEXT_PUBLIC_APPWRITE_BUCKET_ID;
export const COMPANIES_FUNCTION_ID =
  process.env.NEXT_PUBLIC_APPWRITE_COMPANIES_FUNCTION_ID;

export { ID, Query, client };
