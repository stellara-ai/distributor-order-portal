import { describe, expect, it } from 'vitest'

import { askedNoticeAllowed, featureDefaults, featuresInForce, keptFeatures } from '../customerFeatures.ts'
import { resolve } from '../settings.ts'

describe('what customers can use', () => {
  it('is on unless turned off, except an order that sends on its own', () => {
    expect(featuresInForce({})).toEqual({ favorites: true, reminders: true, schedules: true, autoSend: false, pictureView: true, suggestFavorites: true })
    expect(resolve({ business: {} }, 'customers.autoSend')).toBe(false)
    expect(resolve({ business: {} }, 'customers.favorites')).toBe(true)
  })

  it('lets a client differ from the business, either way', () => {
    expect(featuresInForce({ reminders: false }, { reminders: true }).reminders).toBe(true)
    expect(featuresInForce({ pictureView: true }, { pictureView: false }).pictureView).toBe(false)
  })

  it('turns off what needs a feature that is off', () => {
    const off = featuresInForce({ favorites: false, schedules: true, autoSend: true })
    expect(off).toMatchObject({ favorites: false, schedules: false, autoSend: false, suggestFavorites: false, reminders: true })
    expect(featuresInForce({ schedules: false, autoSend: true }).autoSend).toBe(false)
  })

  it('keeps only true or false for features it knows', () => {
    expect(keptFeatures({ favorites: false, reminders: 'no', coupons: true })).toEqual({ favorites: false })
    expect(keptFeatures(null)).toEqual({})
  })

  it('sends a reminder or a ready favorite only while that feature is on', () => {
    expect(askedNoticeAllowed('order_reminder', featuresInForce({ reminders: false }))).toBe(false)
    expect(askedNoticeAllowed('favorite_ready', featuresInForce({ favorites: false }))).toBe(false)
    expect(askedNoticeAllowed('favorite_ready', featuresInForce({}))).toBe(featureDefaults.schedules)
  })
})
