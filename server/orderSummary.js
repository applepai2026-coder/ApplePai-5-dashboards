import {CRM} from '../src/features/business.js'
import {designFor} from '../src/features/siteDesigns.js'

// Use the approved quote, never today's configurable rates or a client subtotal.
export function orderSummary(plan, amount) {
  if (!plan || plan.total !== amount) return null
  const base=plan.base??CRM.price
  const {domain, database, years, branches, designFee = 0} = plan
  const design = designFor(plan.designCode)
  if (!design || ![1,2,3].includes(years) || typeof branches !== 'string' ||
      ![domain,database,designFee].every(n => Number.isSafeInteger(n) && n >= 0) ||
      base + domain + database + designFee !== amount) return null
  return {base, branches, years, domain, database, designFee, designName:design.name, designCode:design.code}
}
