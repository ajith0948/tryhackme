import { chatRoutes } from "@/accounts/chat-live";

export async function GET(request: Request): Promise<Response> {
  return chatRoutes().list(request);
}
