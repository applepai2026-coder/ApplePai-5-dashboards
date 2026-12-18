export function mobile(value) {
  const digits=String(value||'').replace(/[\s()-]/g,'').replace(/^\+?91(?=\d{10}$)/,'')
  return /^[6-9]\d{9}$/.test(digits)?digits:''
}

// Login aliases are separate from business contact details.
export function loginAlias(value) {
  const number=mobile(value)
  return number ? 'in91'+number+'@login.applepai.invalid' : ''
}
