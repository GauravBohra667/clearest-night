import type { Page } from '@playwright/test'

export type SectionName = 'Best night' | 'Hourly' | 'What to see' | 'Sky map' | 'Compare'
export const SECTION_NAMES: SectionName[] = ['Best night', 'Hourly', 'What to see', 'Sky map', 'Compare']

export const menuButton = (page: Page, name: SectionName) =>
  page.getByRole('navigation', { name: 'Sections' }).getByRole('button', { name })
export const openSection = (page: Page, name: SectionName) => menuButton(page, name).click()
