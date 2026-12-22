// Codes are permanent. Keep historical entries when retiring a design.
export const designs=[
 {code:'AP0001',name:'Plum Atelier',fee:0,brief:'Original ApplePai public site. Full-width slideshow, plum controls and a warm ivory service sheet.'},
 {code:'SG1002',name:'Sage House',fee:1000,brief:'A botanical retreat with an arched photograph, centered serif typography, sage paper and forest green actions.'},
 {code:'RS1503',name:'Rose Edit',fee:1500,brief:'Blush editorial cover with a split layout, portrait carousel, italic headline and rounded rose controls.'},
 {code:'BL2004',name:'Cobalt Studio',fee:2000,brief:'Cobalt masthead, bold stacked sans type, offset photo frame, lime booking button and a horizontal service rail.'},
 {code:'TR3005',name:'Terra Muse',fee:3000,brief:'Warm clay and linen with an inset panoramic photo, terracotta rule, side-by-side title and action, and an asymmetric service grid.'},
 {code:'NO4006',name:'Noir Reserve',fee:4000,brief:'Full-bleed monochrome photography, cinematic shadow, ivory display type, brass controls and a tailored service list.'}
]
export const defaultCode=designs[0].code
export const designFor=(code=defaultCode)=>designs.find(d=>d.code===code)
