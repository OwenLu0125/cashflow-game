const emblems: Record<string, string> = {
  nurse: 'M19 26h42v33H19zM31 26v-8h18v8M36 33h8v7h7v8h-7v7h-8v-7h-7v-8h7z',
  courier: 'M16 48a9 9 0 1 0 18 0 9 9 0 0 0-18 0zm34 0a9 9 0 1 0 18 0 9 9 0 0 0-18 0zM25 48l12-21h14l8 21M35 48h14L37 27m8-8h10m-38 4h13v13H17z',
  engineer: 'M17 20h46v31H17zM13 57h54l-4-6H17zM34 29l-6 6 6 6m12-12 6 6-6 6m-4-15-4 18',
  receipt: 'M22 11h36v55l-6-4-6 4-6-4-6 4-6-4-6 4zM30 23h20M30 30h20M31 49l6 6 12-15',
}
export function ProfessionArt({ id }: { id: string }) {
  return <svg viewBox="0 0 80 80" className="profession-art" aria-hidden="true">
    <circle cx="40" cy="40" r="38" fill="none" stroke="currentColor" strokeWidth="1.5" strokeDasharray="3 3"/>
    <path d={emblems[id] ?? emblems.receipt} stroke="currentColor" fill="none" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"/>
  </svg>
}
