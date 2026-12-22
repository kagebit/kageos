export function onRequest(context: {
  request: Request;
  next: () => Promise<Response>;
}): Promise<Response>;
