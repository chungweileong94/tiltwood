import { mkdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'

import { defineEngine, resolveExpression, type SemanticNode } from '@e2e-dev/core/engine'
import { launch, type LaunchedChrome } from 'chrome-launcher'
import CDP from 'chrome-remote-interface'

function inputs(chrome: CDP.Client, viewport: { width: number; height: number }) {
  return {
    async resize(width: number, height: number) {
      viewport.width = width
      viewport.height = height
      await chrome.Emulation.setDeviceMetricsOverride({
        ...viewport,
        deviceScaleFactor: 2,
        mobile: true,
      })
    },
    async beforeLoad(source: string) {
      await chrome.Page.addScriptToEvaluateOnNewDocument({ source })
    },
    async evaluate(expression: string) {
      const { result, exceptionDetails } = await chrome.Runtime.evaluate({
        expression,
        awaitPromise: true,
        returnByValue: true,
      })
      if (exceptionDetails)
        throw new Error(exceptionDetails.exception?.description ?? exceptionDetails.text)
      return result.value as unknown
    },
    async tilt(beta: number, gamma: number) {
      await chrome.DeviceOrientation.setDeviceOrientationOverride({ alpha: 0, beta, gamma })
    },
    async offline() {
      await chrome.Network.enable()
      await chrome.Network.setCacheDisabled({ cacheDisabled: true })
      await chrome.Network.emulateNetworkConditions({
        offline: true,
        latency: 0,
        downloadThroughput: 0,
        uploadThroughput: 0,
      })
    },
    async touch(type: 'touchStart' | 'touchMove' | 'touchEnd', x = 0, y = 0) {
      await chrome.Input.dispatchTouchEvent({
        type,
        touchPoints: type === 'touchEnd' ? [] : [{ x, y }],
      })
    },
    async key(key: string, down: boolean) {
      await chrome.Input.dispatchKeyEvent({ type: down ? 'keyDown' : 'keyUp', code: key, key })
    },
  }
}
export interface PhoneFixtures {
  phone: ReturnType<typeof inputs>
}

// An e2e engine backed by Chrome's own accessibility tree and touch input.
// Each attempt owns a temporary profile, including its storage and offline cache.
export function phone() {
  const viewport = { width: 393, height: 852 }
  let browser: LaunchedChrome | undefined
  let chrome: CDP.Client
  let output: string
  let shots = 0

  async function tree(): Promise<SemanticNode[]> {
    const { nodes } = await chrome.Accessibility.getFullAXTree()
    return nodes.flatMap((node) => {
      if (node.ignored || !node.backendDOMNodeId) return []
      const name = String(node.name?.value ?? '')
      return [
        {
          ref: { id: String(node.backendDOMNodeId), revision: '' },
          role: String(node.role?.value ?? ''),
          name,
          text: name,
          states: {
            disabled: node.properties?.some((p) => p.name === 'disabled' && p.value.value === true),
          },
        },
      ]
    })
  }

  return defineEngine<PhoneFixtures>({
    name: 'touch-chrome',
    version: '1.0.0',
    spiVersion: 1,
    platform: 'web',
    async startAttempt({ artifactsDir }) {
      output = artifactsDir
      shots = 0
      browser = await launch({ chromeFlags: ['--headless=new'], handleSIGINT: false })
      chrome = await CDP({ port: browser.port })
      await chrome.Page.enable()
      await chrome.Accessibility.enable()
      await inputs(chrome, viewport).resize(393, 852)
      await chrome.Emulation.setTouchEmulationEnabled({ enabled: true })
    },
    async endAttempt() {
      try {
        await chrome?.close()
      } finally {
        browser?.kill()
        browser = undefined
      }
    },
    artifacts: {
      async screenshot(label) {
        const name = (label ?? 'board').replaceAll(/[^a-zA-Z0-9-]/g, '-')
        const path = 'screenshots/' + ++shots + '-' + name + '.png'
        const { data } = await chrome.Page.captureScreenshot({ format: 'png' })
        await mkdir(join(output, 'screenshots'), { recursive: true })
        await writeFile(join(output, path), Buffer.from(data, 'base64'))
        return path
      },
    },
    session: {
      async open(url) {
        const loaded = chrome.Page.loadEventFired()
        await chrome.Page.navigate({ url })
        await loaded
      },
    },
    fixtures: {
      phone: (ctx) =>
        ctx.fixture('phone', inputs(chrome, viewport), {
          resize: { kind: 'resource' },
          beforeLoad: { kind: 'resource' },
          evaluate: { kind: 'resource' },
          offline: { kind: 'resource' },
          touch: { kind: 'resource', label: (type) => type },
          tilt: { kind: 'resource', label: (x, y) => [x, y].join(', ') },
          key: { kind: 'resource', label: (key, down) => key + (down ? ' down' : ' up') },
        }),
    },
    async observe() {
      const { result } = await chrome.Runtime.evaluate({ expression: 'location.href' })
      return {
        location: String(result.value),
        root: { ref: { id: 'root', revision: '' }, role: 'window', children: await tree() },
        viewport,
      }
    },
    async locate(expression) {
      return resolveExpression(expression, await tree())
    },
    actions: ['tap'],
    async perform(ref) {
      const backendNodeId = Number(ref.id)
      await chrome.DOM.scrollIntoViewIfNeeded({ backendNodeId })
      const { model } = await chrome.DOM.getBoxModel({ backendNodeId })
      const [left, top, , , right, bottom] = model.border
      const point = { x: (left + right) / 2, y: (top + bottom) / 2 }
      await chrome.Input.dispatchTouchEvent({ type: 'touchStart', touchPoints: [point] })
      await chrome.Input.dispatchTouchEvent({ type: 'touchEnd', touchPoints: [] })
    },
  })
}
