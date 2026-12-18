import { test } from 'node:test'
import assert from 'node:assert/strict'
import { initial, developerSection, projectTab, feeSummary, projectOrder, tabs } from '../src/features/developer/model.js'
import { approveDelivery, CRM } from '../src/features/business.js'

test('Legacy developer URLs map to the simplified workspace', () => {
  for (const page of ['inbox', 'assets', 'milestones', 'submission'])
    assert.equal(developerSection(page), 'projects')
  assert.equal(developerSection('transactions'), 'earnings')
  assert.equal(developerSection('support'), 'settings')
  for (const tab of ['requirements', 'client', 'activity', 'earnings'])
    assert.equal(projectTab(tab), 'Overview')
  for (const tab of tabs) assert.equal(projectTab(tab.toLowerCase()), tab)
})

test('Revisions, overdue projects and new work surface before routine work', () => {
  const projects = ['Completed', 'Submitted', 'New assignment', 'In progress', 'Revision requested']
    .map(status => ({ status, due: status === 'In progress' ? '2000-01-01' : '2099-01-01' }))
  assert.deepEqual(projects.sort(projectOrder).map(p => p.status),
    ['Revision requested', 'In progress', 'New assignment', 'Submitted', 'Completed'])
})

test('Only approved delivery releases the developer fee and partial payments reduce the balance', () => {
  const submission = { status: 'Submitted', payment: 'Estimated', fee: CRM.developer, transactions: [] }
  const projects = [submission, { ...submission, status: 'Cancelled' },
    { ...submission, status: 'Completed', payment: 'Reversed' }]
  assert.equal(feeSummary(projects).earned, 0)
  approveDelivery(submission, '2026-12-18')
  assert.equal(feeSummary(projects).pending, 10000)
  submission.partial = 2500
  assert.equal(feeSummary(projects).pending, 7500)
  assert.equal(feeSummary(projects).received, 2500)
  submission.payment = 'Received'
  assert.equal(feeSummary(projects).received, 10000)
  assert.equal(feeSummary(projects).pending, 0)
})

test('Old preview projects remain completable without simulating a teammate', () => {
  const step = { title: 'Database and authentication', owner: 'Aarav · Backend', done: false }
  const projects = ['AP-CRM-025', 'AP-CRM-028', 'another'].map((id, i) => ({
    id, steps: [{}, { ...step, done: i === 1 }],
  }))
  globalThis.sessionStorage = { getItem: () => JSON.stringify({ projects }) }
  try {
    const restored = initial()
    assert.deepEqual(restored.projects.map(p => p.steps[1].owner), ['You', step.owner, step.owner])
  } finally {
    delete globalThis.sessionStorage
  }
})

