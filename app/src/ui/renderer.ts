// Glasses renderer: ONE serialized queue for all bridge calls (N-08), per-call
// timeouts, latest-wins coalescing (animation frames and transcript partials
// never pile up), createStartUpPageContainer once, rebuild only on layout
// change, textContainerUpgrade otherwise. Celebration → step uses a brightness
// fade (UI_CONFIG.CROSSFADE_MS).
import {
  CreateStartUpPageContainer,
  RebuildPageContainer,
  TextContainerProperty,
  TextContainerUpgrade,
} from '@evenrealities/even_hub_sdk'
import { UI_CONFIG, fadeLevels } from './config'
import { LAYOUTS, type Box } from './layouts'
import type { Scene } from './view'

export interface GlassesBridge {
  createStartUpPageContainer(c: CreateStartUpPageContainer): Promise<unknown>
  rebuildPageContainer(c: RebuildPageContainer): Promise<boolean>
  textContainerUpgrade(c: TextContainerUpgrade): Promise<boolean>
}

export class TimeoutError extends Error {}

export function withTimeout<T>(p: Promise<T>, ms: number, label: string): Promise<T> {
  let timer: ReturnType<typeof setTimeout>
  return Promise.race([
    p.finally(() => clearTimeout(timer)),
    new Promise<T>((_, rej) => {
      timer = setTimeout(() => rej(new TimeoutError(`${label} timed out after ${ms} ms`)), ms)
    }),
  ])
}

/** Serial queue shared by every bridge call (render + storage). */
export class SerialQueue {
  private tail: Promise<unknown> = Promise.resolve()
  constructor(private timeoutMs = UI_CONFIG.CALL_TIMEOUT_MS) {}
  run<T>(label: string, fn: () => Promise<T>): Promise<T> {
    const next = this.tail.then(() => withTimeout(fn(), this.timeoutMs, label))
    this.tail = next.catch(() => undefined)
    return next
  }
}

const sleep = (ms: number) => new Promise(r => setTimeout(r, ms))

/** Lowest brightness used in fades: 0 may be dropped on the wire (protobuf zero = "default"). */
const MIN_LEVEL = 1
const REBUILD_MAX = 1000

export interface RendererOptions {
  crossfadeMs?: () => number
  log?: (msg: string) => void
}

export class Renderer {
  private want: Scene | null = null
  private have: Scene | null = null
  private started = false
  private busy = false
  private forceRebuild = false
  private opts: Required<RendererOptions>

  constructor(
    private bridge: GlassesBridge,
    private queue: SerialQueue,
    opts: RendererOptions = {},
  ) {
    this.opts = {
      crossfadeMs: opts.crossfadeMs ?? (() => UI_CONFIG.CROSSFADE_MS),
      log: opts.log ?? (() => {}),
    }
  }

  get isStarted() {
    return this.started
  }

  /** Latest scene wins; returns when the renderer is idle again. */
  show(scene: Scene): Promise<void> {
    this.want = scene
    return this.pump()
  }

  /** Next render does a full rebuild (after foreground / restore / a failed call). */
  invalidate() {
    this.forceRebuild = true
  }

  private idle: Promise<void> = Promise.resolve()

  private pump(): Promise<void> {
    if (this.busy) return this.idle
    this.busy = true
    this.idle = (async () => {
      try {
        while (this.want && this.want !== this.have) {
          const target = this.want
          try {
            await this.apply(target)
          } catch (e) {
            this.opts.log(`render failed: ${(e as Error).message}`)
            this.forceRebuild = true
            if (this.want === target) break // wait for the next scene before retrying
          }
        }
      } finally {
        this.busy = false
      }
    })()
    return this.idle
  }

  private async apply(target: Scene) {
    const prev = this.have
    if (!this.started) {
      const r = await this.queue.run('createStartUpPageContainer', () =>
        this.bridge.createStartUpPageContainer(
          new CreateStartUpPageContainer({ containerTotalNum: LAYOUTS[target.layout].length, textObject: props(target) }),
        ),
      )
      if (r !== 0 && r !== undefined && r !== 'APP_REQUEST_CREATE_PAGE_SUCCESS') {
        // Already created by a previous load of this WebView (reload / HMR): rebuild instead.
        this.opts.log(`create returned ${String(r)}; rebuilding instead`)
        await this.rebuild(target)
      }
      this.started = true
      this.have = target
      return
    }
    if (!prev || this.forceRebuild || prev.layout !== target.layout) {
      const fadeMs = this.opts.crossfadeMs()
      if (fadeMs > 0 && prev?.layout === 'twinkle' && !this.forceRebuild && target.layout !== 'twinkle') {
        await this.crossfade(prev, target, fadeMs)
      } else {
        await this.rebuild(target)
      }
      this.forceRebuild = false
      this.have = target
      return
    }
    for (const [name, txt] of Object.entries(target.texts)) {
      const old = prev.texts[name]
      if (old && old.content === txt.content && old.color === txt.color) continue
      await this.upgrade(target, name, txt.content, txt.color)
    }
    this.have = target
  }

  private async rebuild(target: Scene, override: Record<string, { content: string; color: number }> = {}) {
    // Rebuild accepts ≤1000 chars per container (upgrade ≤2000): send long
    // texts (the full star field) as a blank and upgrade them right after.
    const long = Object.entries(target.texts).filter(([n, t]) => !override[n] && t.content.length > REBUILD_MAX)
    const ov = { ...override }
    for (const [n, t] of long) ov[n] = { content: ' ', color: t.color }
    const ok = await this.queue.run('rebuildPageContainer', () =>
      this.bridge.rebuildPageContainer(
        new RebuildPageContainer({ containerTotalNum: LAYOUTS[target.layout].length, textObject: props(target, ov) }),
      ),
    )
    if (ok === false) throw new Error('rebuild failed')
    for (const [n, t] of long) await this.upgrade(target, n, t.content, t.color)
  }

  private async upgrade(scene: Scene, name: string, content: string, color: number) {
    const b = LAYOUTS[scene.layout].find(x => x.name === name)
    if (!b) return
    const ok = await this.queue.run('textContainerUpgrade', () =>
      this.bridge.textContainerUpgrade(
        new TextContainerUpgrade({
          containerID: b.id,
          containerName: b.name,
          contentOffset: 0,
          contentLength: 0,
          content,
          ...(color >= MIN_LEVEL ? { textColor: color } : {}),
        }),
      ),
    )
    if (ok === false) throw new Error(`upgrade ${name} failed`)
  }

  /**
   * Celebration fades out (its brightness → 1), the step page is rebuilt with
   * the main step text empty, then the step text fades in (1 → its brightness).
   * Total ≈ fadeMs; step count derived from the brightness range.
   */
  private async crossfade(from: Scene, to: Scene, fadeMs: number) {
    const fx = from.texts.fx
    const outLevels = fadeLevels(fx.color, MIN_LEVEL).slice(1) // current level is already showing
    const main = to.texts.step ? 'step' : 'body'
    const mainTxt = to.texts[main]
    const inLevels = mainTxt ? fadeLevels(MIN_LEVEL, mainTxt.color) : []
    const n = outLevels.length + inLevels.length + 1
    const stepMs = fadeMs / n
    const timed = async (fn: () => Promise<void>) => {
      const t0 = Date.now()
      await fn()
      const left = stepMs - (Date.now() - t0)
      if (left > 0) await sleep(left)
    }
    for (const lv of outLevels) await timed(() => this.upgrade(from, 'fx', fx.content, lv))
    await timed(() => this.rebuild(to, mainTxt ? { [main]: { content: ' ', color: mainTxt.color } } : undefined))
    for (const lv of inLevels) await timed(() => this.upgrade(to, main, mainTxt!.content, lv))
  }
}

function props(scene: Scene, override?: Record<string, { content: string; color: number }>): TextContainerProperty[] {
  return LAYOUTS[scene.layout].map((b: Box) => {
    const txt = override?.[b.name] ?? scene.texts[b.name] ?? { content: ' ', color: 2 }
    return new TextContainerProperty({
      xPosition: b.x,
      yPosition: b.y,
      width: b.w,
      height: b.h,
      borderWidth: b.border ?? 0,
      borderColor: 15,
      borderRadius: b.radius ?? 0,
      paddingLength: b.padding ?? 0,
      containerID: b.id,
      containerName: b.name,
      isEventCapture: b.capture ? 1 : 0,
      content: txt.content || ' ',
      ...(txt.color >= MIN_LEVEL ? { textColor: txt.color } : {}),
    })
  })
}
