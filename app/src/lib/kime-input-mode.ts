import { createConnection, Socket } from 'net'
import { isAbsolute, join } from 'path'

type KimeInputMode = 'hangul' | 'latin'

/** Watch the mode Kime publishes when its GTK context gains focus or changes mode. */
export function watchKimeInputMode(
  onModeChanged: (mode: KimeInputMode | undefined) => void
): (() => void) | undefined {
  const { GTK_IM_MODULE, XDG_RUNTIME_DIR } = process.env
  if (
    process.platform !== 'linux' ||
    GTK_IM_MODULE !== 'kime' ||
    XDG_RUNTIME_DIR === undefined ||
    !isAbsolute(XDG_RUNTIME_DIR)
  ) {
    return undefined
  }

  const path = join(XDG_RUNTIME_DIR, 'kime-indicator.sock')
  let active = true
  let currentMode: KimeInputMode | undefined
  let socket: Socket | undefined
  let timer: ReturnType<typeof setTimeout> | undefined

  function readMode() {
    let mode: KimeInputMode | undefined
    const connection = createConnection(path)
    socket = connection
    connection.setTimeout(300, () => connection.destroy())

    // The indicator sends its current category before accepting any writes.
    // https://github.com/Riey/kime/blob/v3.2.0/src/tools/indicator/src/main.rs
    connection.once('data', (data: Buffer) => {
      if (data[0] === 1) {
        mode = 'hangul'
      } else if (data[0] === 0) {
        mode = 'latin'
      }
      connection.destroy()
    })
    connection.once('error', () => connection.destroy())
    connection.once('close', () => {
      socket = undefined
      if (!active) {
        return
      }
      if (mode !== currentMode) {
        currentMode = mode
        onModeChanged(mode)
      }
      if (active && mode !== undefined) {
        timer = setTimeout(readMode, 150)
      }
    })
  }

  readMode()
  return () => {
    active = false
    clearTimeout(timer)
    socket?.destroy()
  }
}
