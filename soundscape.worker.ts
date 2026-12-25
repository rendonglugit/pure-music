import { renderLandscape } from "./nature";
const worker = globalThis as unknown as {
  onmessage:
    | ((
        event: MessageEvent<{ token: number; id: number; seed: number }>,
      ) => void)
    | null;
  postMessage(message: unknown, transfer?: Transferable[]): void;
};
worker.onmessage = ({ data: { token, id, seed } }) => {
  try {
    const pcm = renderLandscape(id, seed);
    worker.postMessage(
      { token, pcm },
      pcm.channels.map((channel) => channel.buffer),
    );
  } catch {
    worker.postMessage({ token, error: true });
  }
};
