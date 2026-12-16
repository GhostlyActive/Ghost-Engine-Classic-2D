import type { BuildEvent } from "@/firmware/firmwareInfo";

type Listener = ReadableStreamDefaultController<Uint8Array>;

const encoder = new TextEncoder();

function encode(event: BuildEvent): Uint8Array {
  return encoder.encode(`data: ${JSON.stringify(event)}\n\n`);
}

/** Tells the open pages about builds (server-sent events). */
export class BuildEvents {
  private readonly listeners = new Set<Listener>();
  private latest: BuildEvent | null = null;

  announce(event: BuildEvent): void {
    this.latest = event;
    for (const listener of this.listeners) listener.enqueue(encode(event));
  }

  openStream(): Response {
    const { listeners, latest } = this;
    let ownListener: Listener;

    const stream = new ReadableStream<Uint8Array>({
      start(listener) {
        ownListener = listener;
        listeners.add(listener);
        listener.enqueue(encoder.encode(": connected\n\n"));
        if (latest?.type === "failed") listener.enqueue(encode(latest));
      },
      cancel() {
        listeners.delete(ownListener);
      },
    });
    return new Response(stream, {
      headers: {
        "Content-Type": "text/event-stream",
        "Cache-Control": "no-store",
      },
    });
  }
}
