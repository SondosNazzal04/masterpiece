const paths = {
  'Skills Profile': 'M3 4h18v16H3z M7 9a2 2 0 1 0 4 0 2 2 0 0 0-4 0 M5 16q4-6 8 0 M15 8h3 M15 12h3',
  Overview: 'M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z',
  Board: 'M3 4h18v16H3z M9 4v16 M15 4v16 M5 8h2 M11 8h2 M17 8h2',
  Projects: 'M3 7V5h6l2 2h10v12H3z',
  'Project health': 'M2 12h5l3-7 4 14 3-7h5',
  Settings: 'M3 7h6m5 0h7 M3 17h11m5 0h2 M9 4h5v6H9z M14 14h5v6h-5z',
  Users: 'M15 8a4 4 0 1 1-8 0 4 4 0 1 1 8 0 M3 21v-2a8 8 0 0 1 16 0v2 M17 4a4 4 0 0 1 0 8 M19 15q3 1 3 6',
  Tasks: 'M4 4h16v16H4z M7 12l3 3 7-7',
  'Product insights': 'M3 3v18h18 M7 17v-4 M12 17V9 M17 17V5',
  Subscriptions: 'M3 5h18v14H3z M3 10h18 M6 15h4',
  Moderation: 'M12 2l8 4v6q0 6-8 10-8-4-8-10V6z M8 12l3 3 5-6',
}

export default function PageIcon({ page }) {
  return <svg className="sidebar-page-icon" width="20" height="20" viewBox="0 0 24 24"
    fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d={paths[page]} />
  </svg>
}
