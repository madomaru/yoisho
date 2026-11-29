// Glasses renderer: ONE serialized queue for all bridge calls (N-08), per-call
// timeouts, latest-wins coalescing (animation frames, crossfade ticks and
// transcript partials never pile up, and an older scene is never applied after
// a newer one), createStartUpPageContainer once, rebuild only when the layout
// doesn't fit the current page, textContainerUpgrade / updateImageRawData otherwise.
import {
  CreateStartUpPageContainer,
  ImageContainerProperty,
  ImageRawDataUpdate,
  RebuildPageContainer,
  TextContainerProperty,
  TextContainerUpgrade,
} from '@evenrealities/even_hub_sdk'
import { UI_CONFIG } from './config'
import { iconData } from './icons'
import { LAYOUTS, fitsOn, isImage, type Box, type LayoutId } from './layouts'
import type { Img, Scene, Text } from './view'

export interface GlassesBridge {
  createStartUpPageContainer(c: CreateStartUpPageContainer): Promise<unknown>
  rebuildPageContainer(c: RebuildPageContainer): Promise<boolean>
  textContainerUpgrade(c: TextContainerUpgrade): Promise<boolean>
  updateImageRawData(c: ImageRawDataUpdate): Promise<unknown>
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

/** Serial queue shared by every bridge call (render + images + storage + mic/IMU). */
export class SerialQueue {
  private tail: Promise<unknown> = Promise.resolve()
  constructor(private timeoutMs = UI_CONFIG.CALL_TIMEOUT_MS) {}
  run<T>(label: string, fn: () => Promise<T>, timeoutMs = this.timeoutMs): Promise<T> {
    const next = this.tail.then(() => withTimeout(fn(), timeoutMs, label))
    this.tail = next.catch(() => undefined)
    return next
  }
}

/** Lowest brightness sent: 0 may be dropped on the wire (protobuf zero = "default 4"). */
const MIN_LEVEL = 1
/** Rebuild accepts ≤1000 chars per text container; the simulator rejects upgrades over 999 bytes. */
const REBUILD_MAX = 1000
/** Image frames take ~0.5–2 s over BLE. */
const IMAGE_TIMEOUT_MS = 8000
/** After a failed / timed-out call, retry the same scene (full rebuild) this often. */
const RETRY_MS = 500
const RETRY_MAX = 5

const imgKey = (i: Img | undefined) => (i ? `${i.icon}:${i.frame}` : '')
const BLANK: Text = { content: ' ', color: 0 }

export interface RendererOptions {
  log?: (msg: string) => void
}

export class Renderer {
  private want: Scene | null = null
  private applied: Scene | null = null
  private started = false
  private busy = false
  private forceRebuild = false
  /** What is physically on the glasses. */
  private page: LayoutId | null = null
  private shown: Record<string, Text> = {}
  private shownImg: Record<string, string> = {}
  private log: (m: string) => void
  private idle: Promise<void> = Promise.resolve()
  private retryOf: Scene | null = null
  private retries = 0

  constructor(
    private bridge: GlassesBridge,
    private queue: SerialQueue,
    opts: RendererOptions = {},
  ) {
    this.log = opts.log ?? (() => {})
  }

  get isStarted() {
    return this.started
  }

  /** Latest scene wins; resolves when the renderer is idle again. */
  show(scene: Scene): Promise<void> {
    this.want = scene
    return this.pump()
  }

  /** Next render does a full rebuild (after foreground / restore / a failed call). */
  invalidate() {
    this.forceRebuild = true
  }

  private pump(): Promise<void> {
    if (this.busy) return this.idle
    this.busy = true
    this.idle = (async () => {
      try {
        while (this.want && this.want !== this.applied) {
          const target = this.want
          try {
            await this.apply(target)
          } catch (e) {
            this.log(`render failed: ${(e as Error).message}`)
            this.forceRebuild = true
            if (this.want === target) {
              // Retry the same scene shortly (a few times), unless a newer one arrives first.
              if (this.retryOf !== target) {
                this.retryOf = target
                this.retries = 0
              }
              if (this.retries++ < RETRY_MAX) {
                setTimeout(() => {
                  if (this.want === target) void this.pump()
                }, RETRY_MS)
              }
              break
            }
          }
        }
      } finally {
        this.busy = false
      }
    })()
    return this.idle
  }

  /** A newer scene arrived: stop sending this one (the loop restarts with the newest). */
  private stale(target: Scene) {
    return this.want !== target
  }

  private async apply(target: Scene) {
    if (!this.started) {
      const r = await this.queue.run('createStartUpPageContainer', () =>
        this.bridge.createStartUpPageContainer(new CreateStartUpPageContainer(this.pageProps(target, true))),
      )
      if (r !== 0 && r !== undefined && r !== 'APP_REQUEST_CREATE_PAGE_SUCCESS') {
        // Already created by a previous load of this WebView (reload / HMR): rebuild instead.
        this.log(`create returned ${String(r)}; rebuilding instead`)
        await this.rebuild(target)
      } else this.afterBuild(target)
      this.started = true
      await this.sendLong(target)
      await this.sendImages(target)
      this.applied = target
      return
    }
    if (this.forceRebuild || !this.page || !fitsOn(target.layout, this.page)) {
      await this.rebuild(target)
      this.forceRebuild = false
      await this.sendLong(target)
      await this.sendImages(target)
      this.applied = target
      return
    }
    for (const b of LAYOUTS[this.page]) {
      if (isImage(b)) continue
      if (this.stale(target)) return
      const want = target.texts[b.name] ?? BLANK // boxes not in the target layout are blanked
      const have = this.shown[b.name]
      if (have && have.content === want.content && (want.color === have.color || want.color < MIN_LEVEL)) continue
      await this.upgrade(b, want)
    }
    if (this.stale(target)) return
    await this.sendImages(target)
    this.applied = target
  }

  private pageProps(target: Scene, isCreate = false) {
    const boxes = LAYOUTS[target.layout]
    const text: TextContainerProperty[] = []
    const image: ImageContainerProperty[] = []
    for (const b of boxes) {
      if (isImage(b)) {
        image.push(
          new ImageContainerProperty({ xPosition: b.x, yPosition: b.y, width: b.w, height: b.h, containerID: b.id, containerName: b.name }),
        )
        continue
      }
      const txt = target.texts[b.name] ?? BLANK
      // Long texts go in blank first and are upgraded right after (REBUILD_MAX).
      const content = txt.content.length > REBUILD_MAX || (isCreate && txt.content.length > REBUILD_MAX) ? ' ' : txt.content || ' '
      text.push(
        new TextContainerProperty({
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
          content,
          ...(txt.color >= MIN_LEVEL ? { textColor: txt.color } : {}),
        }),
      )
    }
    return {
      containerTotalNum: boxes.length,
      textObject: text,
      ...(image.length ? { imageObject: image } : {}),
    }
  }

  private afterBuild(target: Scene) {
    this.page = target.layout
    this.shown = {}
    this.shownImg = {}
    for (const b of LAYOUTS[target.layout]) {
      if (isImage(b)) continue
      const txt = target.texts[b.name] ?? BLANK
      this.shown[b.name] = txt.content.length > REBUILD_MAX ? { content: ' ', color: txt.color } : txt
    }
  }

  private async rebuild(target: Scene) {
    const ok = await this.queue.run('rebuildPageContainer', () =>
      this.bridge.rebuildPageContainer(new RebuildPageContainer(this.pageProps(target))),
    )
    if (ok === false) throw new Error('rebuild failed')
    this.afterBuild(target)
  }

  private async sendLong(target: Scene) {
    for (const b of LAYOUTS[target.layout]) {
      const txt = target.texts[b.name]
      if (!isImage(b) && txt && txt.content.length > REBUILD_MAX) await this.upgrade(b, txt)
    }
  }

  private async upgrade(b: Box, txt: Text) {
    const ok = await this.queue.run('textContainerUpgrade', () =>
      this.bridge.textContainerUpgrade(
        new TextContainerUpgrade({
          containerID: b.id,
          containerName: b.name,
          contentOffset: 0,
          contentLength: 0,
          content: txt.content || ' ',
          ...(txt.color >= MIN_LEVEL ? { textColor: txt.color } : {}),
        }),
      ),
    )
    if (ok === false) throw new Error(`upgrade ${b.name} failed`)
    const prevColor = this.shown[b.name]?.color ?? txt.color
    this.shown[b.name] = { content: txt.content, color: txt.color >= MIN_LEVEL ? txt.color : prevColor }
  }

  /** Image data is sent once per change (scene switch or animation frame), never concurrently. */
  private async sendImages(target: Scene) {
    for (const b of LAYOUTS[target.layout]) {
      if (!isImage(b)) continue
      const img = target.images?.[b.name]
      const key = imgKey(img)
      if (!img || this.shownImg[b.name] === key) continue
      const t0 = Date.now()
      const r = await this.queue.run(
        'updateImageRawData',
        () =>
          this.bridge.updateImageRawData(
            new ImageRawDataUpdate({ containerID: b.id, containerName: b.name, imageData: iconData(img.icon, img.frame) }),
          ),
        IMAGE_TIMEOUT_MS,
      )
      this.log(`image ${key}: ${String(r)} in ${Date.now() - t0} ms`)
      if (r !== 'success' && r !== 0 && r !== true && r !== undefined) throw new Error(`image ${key} failed: ${String(r)}`)
      this.shownImg[b.name] = key
    }
  }
}
