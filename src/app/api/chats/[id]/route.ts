import { chatRoutes } from "@/accounts/chat-live";

type Context = { params: Promise<{ id: string }> };

export async function PUT(request: Request, { params }: Context): Promise<Response> {
  return chatRoutes().put(request, (await params).id);
}

export async function DELETE(request: Request, { params }: Context): Promise<Response> {
  return chatRoutes().remove(request, (await params).id);
}
