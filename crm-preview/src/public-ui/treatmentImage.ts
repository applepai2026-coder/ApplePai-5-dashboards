import { serviceImageForGender, type SalonService } from "@/contexts/ServicesContext";

// Only substitute the generic demo photographs. Salon-supplied images always win.
const illustrations: Record<string, [string, string, string]> = {
  "Men's Dry Haircut": ["#785344", "#271a17", `
    <g transform="rotate(-32)">
      <circle cx="-20" cy="33" r="12"/><circle cx="20" cy="33" r="12"/>
      <path d="M-13 23 24-50Q30-44 23-32L3 2M13 23-24-50Q-30-44-23-32L-3 2M-28 41q-3 7-10 6"/>
      <circle r="3" fill="#ffde9c"/>
    </g>`],
  "Beard Trim": ["#436362", "#102a2a", `
    <g transform="rotate(26)">
      <path d="M-23-27h46l-5 22-4 45q-14 9-28 0l-4-45ZM-25-28v-14h50v14zM-16-42v7m8-7v7m8-7v7m8-7v7m8-7v7"/>
      <path d="M-19-11q19 7 38 0M-14 33h28"/><rect x="-4" y="3" width="8" height="16" rx="4"/><circle cy="9" r="1.5"/>
    </g>`],
  "Classic Shave": ["#69516a", "#28182d", `
    <g transform="rotate(15)">
      <path d="M-49-23H40q16 0 15 9L28-9 20-2h-63l-6-7zM-42-8h62"/>
      <path d="M41-13Q26 22-20 41q-12 5-16-8Q9 21 31-12Z"/><circle cx="35" cy="-17" r="2"/>
    </g>`],
  "Beard Sculpt": ["#565665", "#1e2131", `
    <g transform="rotate(-15)">
      <path d="M-16 1Q-51-46 0-46T16 1ZM-16 1h32v10h-32zM-13 11Q-6 22-18 34q-2 13 18 13t18-13Q6 22 13 11M-17 35h34"/>
      <path d="M-9 0Q-20-29-16-36M9 0Q20-29 16-36M0 0v-41"/>
    </g>`],
};

const artwork = new Map(Object.entries(illustrations).map(([name, [light, dark, glyph]]) => {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 360 300">
    <defs><radialGradient id="g" cx=".66" cy=".28" r=".9"><stop stop-color="${light}"/><stop offset="1" stop-color="${dark}"/></radialGradient></defs>
    <path fill="url(#g)" d="M0 0h360v300H0z"/>
    <g transform="translate(191 134)" fill="none" stroke="#ffe4b4">
      <g opacity=".18"><circle r="76"/><circle r="81"/><circle r="145"/><circle r="151"/>
        <path d="M-220 75Q-140-65-90 0T65 85 200-122M-220 82Q-140-58-90 7T65 92 200-115"/></g>
      <path fill="#ffe4b4" d="M60-56l3 9 9 3-9 3-3 9-3-9-9-3 9-3z"/>
      <g stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round">${glyph}</g>
    </g></svg>`;
  return [name, "data:image/svg+xml," + encodeURIComponent(svg)];
}));

export function clientTreatmentImage(service: SalonService, gender: "Men" | "Women") {
  const image = serviceImageForGender(service, gender);
  if (image !== "/salon.webp" && image !== "/studio.webp") return image;
  return artwork.get(service.name) ?? image;
}
