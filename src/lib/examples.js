export const EXAMPLE_REQUESTS = [
  {
    id: 'vague',
    label: '1. Vague ask',
    text: 'Build a modern website quickly.',
  },
  {
    id: 'coffee-shop',
    label: '2. Coffee shop',
    text: 'Build a clean website for my neighborhood coffee shop. Include a menu, a booking form and a contact page. I want it live in about 3 weeks. Keep it modern and easy to use. I will send the logo and photos.',
  },
  {
    id: 'detailed',
    label: '3. Detailed request',
    text: 'Build a 5-page website in Next.js for local clinic patients with appointment booking and a contact form. Launch by 20 December, budget Rs 25,000. I will provide the copy and photos, host on Vercel, and include one revision round. Done when live on our domain.',
  },
];

export function getExampleById(id) {
  return EXAMPLE_REQUESTS.find((item) => item.id === id) || null;
}
