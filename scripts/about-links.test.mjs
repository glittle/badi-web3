import assert from 'node:assert/strict'
import fs from 'node:fs'
import test from 'node:test'

const about = fs.readFileSync(new URL('../src/pages/About.vue', import.meta.url), 'utf8')
const aboutCss = fs.readFileSync(new URL('../src/pages/About.vue.css', import.meta.url), 'utf8')
const darkCss = fs.readFileSync(new URL('../src/styles/dark.css', import.meta.url), 'utf8')
const changelog = fs.readFileSync(new URL('../src/pages/ChangeLog.vue', import.meta.url), 'utf8')

const moreLinks = [
  { href: '/badiService', label: 'Badíʿ date JSON service' },
  { href: '/llms.txt', label: 'API &amp; AI docs' },
  { href: 'https://mcp.wondrous-badi.today/', label: 'Badíʿ Calendar MCP connector' },
  { href: '/images/', label: 'Old Monthly Calendar posters' }
]

test('About keeps the in-app changelog and guide links', () => {
  assert.match(about, /<router-link to="\/changelog">What's new<\/router-link>/)
  assert.match(about, /<router-link to="\/guide">Guide to this website<\/router-link>/)
})

test('About lists the other live site features as ordinary links', () => {
  assert.match(about, /More on this site/)
  for (const link of moreLinks) {
    const pattern = new RegExp(
      `<a href="${link.href.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}" target="_blank" rel="noopener">${link.label}</a>`
    )
    assert.match(about, pattern)
  }
  assert.equal(about.includes('/feasts'), false)
  assert.equal(about.includes('Feasts page'), false)
})

test('About more-on-this-site styles cover compact layout and both themes', () => {
  assert.match(aboutCss, /\.About \.moreOnSite/)
  assert.match(aboutCss, /@media \(max-width: 600px\)/)
  assert.match(aboutCss, /color: var\(--brand\)/)
  assert.match(darkCss, /html\[data-mode="dark"\] \.About \.moreOnSite a/)
})

test('2.5.3 changelog mentions the About page site links', () => {
  assert.match(changelog, /Version 2\.5\.3/)
  assert.match(changelog, /date JSON service/)
  assert.match(changelog, /old monthly calendar posters/)
})
