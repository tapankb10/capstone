// Fictional catalogue data used by `npm run seed`, the in-memory dev server and tests.

export const categories = [
  ['Fiction', 'Novels and short stories'],
  ['Non-Fiction', 'Biographies, history and essays'],
  ['Science & Technology', 'Computing, engineering and science'],
  ['Children', 'Picture books and young readers'],
  ['Business', 'Management, finance and entrepreneurship'],
  ['Self-Help', 'Habits, mindset and personal growth'],
];

export const brands = [
  'Maple Leaf Press',
  'Northwind Books',
  'Orbit Reads',
  'Lighthouse Publishing',
  'Evergreen House',
  'Bluebird Books',
  'Granite & Co.',
  'Sunrise Kids',
];

// [title, author, isbn, categoryIndex, brandIndex, priceCents, stock, deliveryDays, description]
export const books = [
  ['The Last Lighthouse', 'Mara Quinn', '978-1-00000-001-1', 0, 3, 1499, 25, 2, 'A keeper, a storm and a secret that surfaces after forty years.'],
  ['Paper Moons', 'Elias Rowan', '978-1-00000-002-8', 0, 0, 1299, 30, 3, 'Two siblings run a travelling cinema across a changing country.'],
  ['City of Glass Rivers', 'Anya Petrova', '978-1-00000-003-5', 0, 2, 1699, 18, 4, 'Speculative fiction about a metropolis built on frozen waterways.'],
  ['The Quiet Orchard', 'Tomas Ferreira', '978-1-00000-004-2', 0, 4, 1199, 22, 3, 'A gentle family saga told across four harvests.'],
  ['Salt and Ember', 'Ruth Calloway', '978-1-00000-005-9', 0, 1, 1599, 12, 5, 'Historical adventure along the old spice routes.'],
  ['Letters from Aldgate', 'Priya Nair', '978-1-00000-006-6', 0, 5, 1399, 20, 2, 'An epistolary romance set in wartime London.'],
  ['A Short History of Bridges', 'Henrik Olsen', '978-1-00000-007-3', 1, 1, 1899, 15, 3, 'How bridges shaped trade, war and cities.'],
  ['The Cartographer\'s Daughter', 'Leila Haddad', '978-1-00000-008-0', 1, 0, 1799, 14, 4, 'A memoir of mapmaking and migration.'],
  ['Voices of the Deep', 'Samuel Ortega', '978-1-00000-009-7', 1, 3, 2099, 10, 5, 'Oceanographers recount fifty years of exploration.'],
  ['The Long Road to Market', 'Grace Mbeki', '978-1-00000-010-3', 1, 6, 1699, 17, 3, 'The untold history of everyday trade.'],
  ['Practical Distributed Systems', 'Wei Zhang', '978-1-00000-011-0', 2, 6, 3999, 40, 2, 'Design patterns for reliable services at scale.'],
  ['Data Structures Unwrapped', 'Nora Lindqvist', '978-1-00000-012-7', 2, 2, 3499, 35, 2, 'A visual guide to the data structures every developer needs.'],
  ['Quantum Ideas for Everyone', 'Dr. Arjun Mehta', '978-1-00000-013-4', 2, 4, 2499, 28, 3, 'Quantum physics without the equations.'],
  ['Cloud Native Handbook', 'Isabel Torres', '978-1-00000-014-1', 2, 6, 4299, 33, 2, 'Containers, orchestration and delivery pipelines explained.'],
  ['Learning Machine Intelligence', 'Kofi Asante', '978-1-00000-015-8', 2, 2, 4599, 26, 3, 'An applied introduction to modern machine learning.'],
  ['Pip the Little Comet', 'Hannah Brooks', '978-1-00000-016-5', 3, 7, 899, 50, 2, 'A small comet looks for a place to belong.'],
  ['The Dragon Who Loved Maths', 'Oliver Finch', '978-1-00000-017-2', 3, 7, 999, 45, 2, 'Counting adventures for curious readers.'],
  ['Night at the Museum Mouse', 'Sofia Greco', '978-1-00000-018-9', 3, 5, 799, 40, 3, 'A mouse guards the exhibits after closing time.'],
  ['Rainbow Rescue Squad', 'Jin Park', '978-1-00000-019-6', 3, 7, 1099, 36, 2, 'Colourful heroes save the town garden.'],
  ['Lean Startup Playbook', 'Marcus Holloway', '978-1-00000-020-2', 4, 6, 2299, 24, 3, 'Test ideas fast and build what customers want.'],
  ['The Frugal Investor', 'Beatrice Lang', '978-1-00000-021-9', 4, 1, 1999, 21, 4, 'Long-term investing without the noise.'],
  ['Leading Without Titles', 'Daniel Okafor', '978-1-00000-022-6', 4, 4, 2199, 19, 3, 'Influence and leadership at every level.'],
  ['Atomic Mornings', 'Chloe Bennett', '978-1-00000-023-3', 5, 5, 1599, 38, 2, 'Small morning habits that compound over a year.'],
  ['Deep Focus', 'Rahul Verma', '978-1-00000-024-0', 5, 0, 1799, 27, 2, 'Reclaim attention in a distracted world.'],
  ['The Gentle Reset', 'Ingrid Sorensen', '978-1-00000-025-7', 5, 3, 1399, 31, 3, 'Rest, recovery and sustainable ambition.'],
];
