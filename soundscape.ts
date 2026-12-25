import { audioBuffer, landscapeAudio, type LandscapePCM } from "./nature";

// One worker and one in-flight render, plus at most one queued request per
// active layer. A canceled request never publishes a source into a new mix.
type Job = {
  token: number;
  id: number;
  alive: boolean;
  accept: (pcm?: LandscapePCM) => void;
};
let worker: Worker | undefined;
let degraded = false;
let sequence = 0;
let inFlight: Job | undefined;
let watchdog = 0;
const pending: Job[] = [];
function failWorker() {
  if (degraded) return;
  degraded = true;
  worker?.terminate();
  worker = undefined;
  window.clearTimeout(watchdog);
  const jobs = [inFlight, ...pending.splice(0)];
  inFlight = undefined;
  for (const job of jobs) if (job?.alive) job.accept();
}
function pump() {
  if (inFlight) return;
  const job = pending.shift();
  if (!job) return;
  if (!job.alive) return pump();
  if (degraded) {
    job.accept();
    return pump();
  }
  try {
    if (!worker) {
      worker = new Worker(new URL("./soundscape.worker.ts", import.meta.url), {
        type: "module",
      });
      worker.onmessage = (
        event: MessageEvent<{
          token: number;
          pcm?: LandscapePCM;
          error?: boolean;
        }>,
      ) => {
        const completed = inFlight;
        if (!completed || event.data.token !== completed.token) return;
        if (event.data.error || !event.data.pcm) return failWorker();
        window.clearTimeout(watchdog);
        inFlight = undefined;
        try {
          if (completed.alive) completed.accept(event.data.pcm);
        } finally {
          pump();
        }
      };
      worker.onerror = failWorker;
      worker.onmessageerror = failWorker;
    }
    inFlight = job;
    watchdog = window.setTimeout(failWorker, 15000);
    worker.postMessage({
      token: job.token,
      id: job.id,
      seed: Math.floor(Math.random() * 2000000),
    });
  } catch {
    // Constructor may fail before inFlight is assigned.
    if (!inFlight) inFlight = job;
    failWorker();
  }
}
function render(id: number, accept: Job["accept"]) {
  const job = { token: ++sequence, id, alive: true, accept };
  pending.push(job);
  pump();
  return () => {
    job.alive = false;
    const index = pending.indexOf(job);
    if (index >= 0) pending.splice(index, 1);
  };
}
type Branch = { source: AudioBufferSourceNode; gain: GainNode };
const fadeDuration = 2.8;
const fadeIn = Float32Array.from({ length: 64 }, (_, i) =>
  Math.sin(((i / 63) * Math.PI) / 2),
);
const fadeOut = Float32Array.from(fadeIn).reverse();

export class Soundscape {
  readonly mix: GainNode;
  private live = true;
  private branches = new Set<Branch>();
  private current?: Branch;
  private cancelRequest?: () => void;
  private timer = 0;
  private retireTimer = 0;
  private disposed = false;
  private onDisposed?: () => void;
  constructor(
    private ctx: AudioContext,
    private id: number,
    output: GainNode,
    level: number,
    private state: (state: "evolving" | "loop" | "failed") => void,
  ) {
    this.mix = ctx.createGain();
    this.mix.gain.value = 0;
    this.mix.connect(output);
    this.mix.gain.setTargetAtTime(level, ctx.currentTime, 0.18);
  }
  begin() {
    this.request();
  }
  private request() {
    if (!this.live) return;
    this.cancelRequest = render(this.id, (pcm) => {
      this.cancelRequest = undefined;
      if (!this.live) return;
      const initial = !this.current;
      // If generation fails, keep the currently playing seamless loop. Fall
      // back to the old synchronous synthesis only for a first layer.
      if (!pcm && !initial) {
        this.state("loop");
        return;
      }
      try {
        const buffer = pcm
          ? audioBuffer(this.ctx, pcm)
          : landscapeAudio(this.ctx, this.id);
        this.play(buffer, !!pcm);
      } catch {
        if (initial) this.state("failed");
        else this.state("loop");
      }
    });
  }
  private play(buffer: AudioBuffer, rolling: boolean) {
    const old = this.current;
    const source = this.ctx.createBufferSource(),
      gain = this.ctx.createGain();
    const branch = { source, gain };
    source.buffer = buffer;
    source.loop = true;
    gain.gain.value = 0;
    source.connect(gain).connect(this.mix);
    this.branches.add(branch);
    source.onended = () => {
      this.release(branch);
      if (!this.live && !this.branches.size) this.dispose();
    };
    try {
      const now = this.ctx.currentTime + 0.03;
      source.start(now, Math.random() * buffer.duration);
      if (old) {
        // Independent, uncorrelated textures keep near-constant power through
        // the overlap. The old loop is never stopped until the new node exists.
        gain.gain.setValueCurveAtTime(fadeIn, now, fadeDuration);
        old.gain.gain.setValueCurveAtTime(fadeOut, now, fadeDuration);
        old.source.stop(now + fadeDuration + 0.04);
      } else {
        gain.gain.setValueAtTime(0, now);
        gain.gain.linearRampToValueAtTime(1, now + 0.28);
      }
      this.current = branch;
      this.state(rolling ? "evolving" : "loop");
      if (rolling) {
        const seconds = Math.max(
          8,
          buffer.duration * (0.7 + Math.random() * 0.15),
        );
        this.timer = window.setTimeout(() => this.renew(), seconds * 1000);
      }
    } catch (e) {
      this.release(branch, true);
      if (old) {
        old.gain.gain.cancelScheduledValues(this.ctx.currentTime);
        old.gain.gain.setValueAtTime(1, this.ctx.currentTime);
      }
      throw e;
    }
  }
  private renew() {
    if (!this.live) return;
    // A suspended tab may delay an audio-clock fade. Do not allocate a third
    // buffer in that case; the current loop already continues when resumed.
    if (this.ctx.state !== "running" || this.branches.size > 1) {
      this.timer = window.setTimeout(() => this.renew(), 3000);
      return;
    }
    this.request();
  }
  private release(branch: Branch, stop = false) {
    if (!this.branches.delete(branch)) return;
    branch.source.onended = null;
    if (stop)
      try {
        branch.source.stop();
      } catch {}
    branch.source.disconnect();
    branch.gain.disconnect();
  }
  stop(immediate: boolean, done: () => void) {
    if (!this.live) return;
    this.live = false;
    this.onDisposed = done;
    this.cancelRequest?.();
    window.clearTimeout(this.timer);
    const now = this.ctx.currentTime;
    this.mix.gain.cancelScheduledValues(now);
    if (immediate || !this.branches.size) {
      this.dispose();
      return;
    }
    this.mix.gain.setTargetAtTime(0, now, 0.045);
    // Also schedule audio-clock stops: throttled wall timers cannot leave a
    // silent looping source alive forever.
    for (const branch of this.branches) {
      try {
        branch.source.stop(now + 0.33);
      } catch {}
    }
    this.retireTimer = window.setTimeout(() => this.dispose(), 360);
  }
  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    this.live = false;
    this.cancelRequest?.();
    window.clearTimeout(this.timer);
    window.clearTimeout(this.retireTimer);
    for (const branch of this.branches) this.release(branch, true);
    this.current = undefined;
    this.mix.disconnect();
    const done = this.onDisposed;
    this.onDisposed = undefined;
    done?.();
  }
}
