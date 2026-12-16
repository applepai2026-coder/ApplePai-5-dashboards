export const branches = [
  { name: 'Bandra', bookings: 18, revenue: 24800, team: 6, service: 'Hair colour', time: '11:30 am' },
  { name: 'Andheri', bookings: 14, revenue: 18600, team: 5, service: 'Blow dry', time: '12:00 pm' },
  { name: 'Juhu', bookings: 10, revenue: 15300, team: 4, service: 'Hair spa', time: '12:30 pm' },
]

export async function simulateRequest() {
  await new Promise(resolve => setTimeout(resolve, 550))
}
