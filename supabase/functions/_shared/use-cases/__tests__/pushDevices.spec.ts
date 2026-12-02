import { describe, expect, it, vi } from 'vitest'

import { RefusedError } from '../../core/orderInput.ts'
import { UndeliverableError } from '../notifyWorker.ts'
import { addPushDevice, myAlertDevices, type PushDevice, type PushOutcome, pushKey, pushToPerson, removePushDevice } from '../pushDevices.ts'

const phone: PushDevice = { endpoint: 'https://push.example.com/phone', p256dh: 'p', auth: 'a' }
const laptop: PushDevice = { endpoint: 'https://push.example.com/laptop', p256dh: 'p2', auth: 'a2' }

function tools(devices: PushDevice[], outcomes: Record<string, PushOutcome> = {}) {
  return {
    devicesOf: vi.fn(async () => devices),
    forget: vi.fn(async () => undefined),
    unreadOf: vi.fn(async () => 3),
    send: vi.fn<(device: PushDevice, message: string) => Promise<PushOutcome>>(async (device) => outcomes[device.endpoint] ?? 'sent'),
  }
}
const payload = { title: 'Order 1050 delivered', body: 'Signed by Ana', link: 'https://portal.example.com/order/history?order=1050' }

describe('an app alert', () => {
  it('goes to every device the person has, with the count for the app’s icon', async () => {
    const at = tools([phone, laptop])
    await pushToPerson(at, 'm', payload)
    expect(at.send).toHaveBeenCalledTimes(2)
    expect(JSON.parse(at.send.mock.calls[0]?.[1] ?? '{}')).toEqual({ ...payload, badge: 3 })
  })

  it('forgets a device its push service says is gone, and still counts the others', async () => {
    const at = tools([phone, laptop], { [phone.endpoint]: 'gone' })
    await pushToPerson(at, 'm', payload)
    expect(at.forget).toHaveBeenCalledWith(phone.endpoint)
  })

  it('is undeliverable with no person, no device, or every device gone: nothing to try again', async () => {
    await expect(pushToPerson(tools([phone]), null, payload)).rejects.toBeInstanceOf(UndeliverableError)
    await expect(pushToPerson(tools([]), 'm', payload)).rejects.toBeInstanceOf(UndeliverableError)
    await expect(pushToPerson(tools([phone], { [phone.endpoint]: 'gone' }), 'm', payload)).rejects.toBeInstanceOf(UndeliverableError)
  })

  it('is tried again when a push service fails for another reason', async () => {
    const at = { ...tools([phone]), send: vi.fn(async () => Promise.reject(new Error('The push service did not take the alert (status 503)'))) }
    await expect(pushToPerson(at, 'm', payload)).rejects.not.toBeInstanceOf(UndeliverableError)
  })
})

describe('turning alerts on and off for a device', () => {
  const store = () => ({ add: vi.fn(async () => undefined), remove: vi.fn(async () => undefined), count: vi.fn(async () => 2) })

  it('keeps the browser’s subscription, and forgets it again', async () => {
    const at = store()
    expect(await addPushDevice(at, { endpoint: phone.endpoint, keys: { p256dh: 'p', auth: 'a' } })).toEqual({ on: true })
    expect(at.add).toHaveBeenCalledWith(phone)
    expect(await removePushDevice(at, { endpoint: phone.endpoint })).toEqual({ on: false })
    expect(at.remove).toHaveBeenCalledWith(phone.endpoint)
  })

  it.each([{}, { endpoint: 'http://push.example.com/x', keys: { p256dh: 'p', auth: 'a' } }, { endpoint: phone.endpoint, keys: {} }])('refuses %j', async (input) => {
    const at = store()
    await expect(addPushDevice(at, input)).rejects.toBeInstanceOf(RefusedError)
    expect(at.add).not.toHaveBeenCalled()
  })

  it('says how many devices have alerts on', async () => {
    expect(await myAlertDevices(store())).toEqual({ devices: 2 })
  })

  it('gives the browser the app’s public key, and refuses while alerts are not set up', () => {
    expect(pushKey('BPublic')).toEqual({ key: 'BPublic' })
    expect(() => pushKey(undefined)).toThrow(RefusedError)
  })
})
