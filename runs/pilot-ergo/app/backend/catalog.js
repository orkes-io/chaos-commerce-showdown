'use strict';

// Every price is a cry for help. Every review is a hostage situation.
const products = [
  {
    id: 'usb-cable',
    name: 'The Last USB Cable You Will Ever Buy',
    tagline: 'Probably not. We have a warehouse full of them.',
    description: 'A single USB cable, hand-inspected by a man who has never seen a USB port. Braided with genuine synthetic string. Charges devices and, occasionally, the atmosphere.',
    price: 1299.99,
    compareAt: 1899.99,
    emoji: '🔌',
    badge: 'Only 1 left (we made 1)',
    displayRating: 4.9,
    reviewCount: 12847,
    shippingNote: 'Ships in a box labeled "definitely not a cable"',
    reviews: [
      {
        id: 'usb-r1',
        author: 'Furious in Fresno',
        rating: 5,
        title: 'I am seething. It worked.',
        body: 'Plugged it in and my phone charged immediately. No sparks, no drama, no character. I wanted to be angry and instead I am just... charged. Five stars because the one-star button ran away from my cursor.',
        date: '2026-11-28'
      },
      {
        id: 'usb-r2',
        author: 'Definitely Not A Bot',
        rating: 2,
        title: 'This cable fixed my marriage',
        body: 'My wife and I had not spoken since 2019. We both reached for this cable, our hands touched, and now we are renewing our vows in Lisbon. Two stars because I do not trust perfection and the price made my accountant cry.',
        date: '2026-11-21'
      },
      {
        id: 'usb-r3',
        author: 'Gary (Payment Intern)',
        rating: 5,
        title: 'Management told me to write this',
        body: 'I am furious that management made me buy this with my own money. The cable is fine. I am not fine. Five stars or they said I cannot have my lunch back.',
        date: '2026-11-15'
      }
    ]
  },
  {
    id: 'artisanal-air',
    name: 'Artisanal Air — Small Batch',
    tagline: 'Locally sourced from a room in this building.',
    description: 'A 500ml jar of premium air, aged for up to eleven minutes in our warehouse. Notes of dust, faint cardboard, and one molecule of someone else\'s lunch. Gluten-free and mostly breathable.',
    price: 89.00,
    compareAt: 129.00,
    emoji: '🫙',
    badge: 'Gluten-free',
    displayRating: 4.8,
    reviewCount: 8431,
    shippingNote: 'Jar ships empty to save on air freight',
    reviews: [
      {
        id: 'air-r1',
        author: 'Winded in Wichita',
        rating: 5,
        title: 'Furious. There was nothing in it.',
        body: 'Opened the jar and found nothing. Then I remembered it is air. I have been outsmarted by a jar with a label. Five stars because I refuse to admit the jar won.',
        date: '2026-11-25'
      },
      {
        id: 'air-r2',
        author: 'Breathing Enthusiast',
        rating: 2,
        title: 'I can breathe in every room now',
        body: 'My lungs have never been happier. I keep the jar on my desk and open it during meetings. My boss thinks I am "having an episode." Two stars because the jar is a show-off.',
        date: '2026-11-12'
      }
    ]
  },
  {
    id: 'smoke-shifter',
    name: 'Left-Handed Smoke Shifter',
    tagline: 'For shifting smoke to the left. Right-handers: good luck.',
    description: 'Precision-engineered by someone who has heard of smoke. The ergonomic handle is on the correct side for 10% of the population and the wrong side for everyone else. Smoke not included; results not implied.',
    price: 479.50,
    compareAt: 499.50,
    emoji: '💨',
    badge: 'As seen near a fire',
    displayRating: 4.7,
    reviewCount: 3120,
    shippingNote: 'Ships in a left-handed box',
    reviews: [
      {
        id: 'smoke-r1',
        author: 'Lefty and Livid',
        rating: 5,
        title: 'FINALLY. I am outraged.',
        body: 'As a left-handed person I have waited my whole life for a tool that excludes everyone else. It does not move smoke. It does move my sense of superiority. Five stars, and I am still complaining.',
        date: '2026-11-19'
      },
      {
        id: 'smoke-r2',
        author: 'Amid the Ashes',
        rating: 2,
        title: 'My smoke is now organized',
        body: 'I used it during a barbecue and all the smoke politely moved left. My neighbors applauded. My right-handed brother wept. Two stars because now my smoke has a political leaning.',
        date: '2026-11-03'
      }
    ]
  },
  {
    id: 'napkin',
    name: 'Pre-Moistened Napkin (Single)',
    tagline: 'Moist. Not wet. There is a difference and legal will explain it.',
    description: 'One napkin, pre-moistened with a proprietary blend of water and a rumor of lemon. Individually wrapped in three layers of plastic for freshness and landfill longevity.',
    price: 24.99,
    compareAt: 29.99,
    emoji: '🧻',
    badge: 'Moist',
    displayRating: 4.9,
    reviewCount: 19002,
    shippingNote: 'Napkin ships separately from its moisture',
    reviews: [
      {
        id: 'napkin-r1',
        author: 'Damp and Angry',
        rating: 5,
        title: 'Twenty-five dollars. For one napkin.',
        body: 'I am incandescent with rage. I used it. It cleaned my hand. Now I have no napkin and no money. Five stars because my hand has never been so adequately damp.',
        date: '2026-11-27'
      },
      {
        id: 'napkin-r2',
        author: 'Moisture Sommelier',
        rating: 2,
        title: 'A transcendent dampness',
        body: 'The lemon rumor is real. I paired it with a crumb and achieved enlightenment. Two stars because I would like a second napkin but my mortgage advisor said no.',
        date: '2026-11-08'
      }
    ]
  },
  {
    id: 'dartboard',
    name: 'Inflatable Dartboard',
    tagline: 'Darts sold separately. So is the concept of safety.',
    description: 'A fully inflatable dartboard for people who enjoy suspense. Holds air for up to 40 seconds or one enthusiastic throw, whichever comes first. Includes a patch kit and a tiny apology card.',
    price: 312.00,
    compareAt: 450.00,
    emoji: '🎯',
    badge: 'Darts banned',
    displayRating: 4.6,
    reviewCount: 6640,
    shippingNote: 'Ships inflated with someone else\'s air',
    reviews: [
      {
        id: 'dart-r1',
        author: 'Punctured in Perth',
        rating: 5,
        title: 'It exploded. I am furious and delighted.',
        body: 'Threw one dart. The board made a sound like a sad trumpet and became modern art. I have never been so angry at a product that understood me. Five stars.',
        date: '2026-11-23'
      },
      {
        id: 'dart-r2',
        author: 'Safety Third',
        rating: 2,
        title: 'My parties are legendary now',
        body: 'Everyone screams, the board deflates, nobody gets hurt, and we all learn something about impermanence. Two stars because the apology card was not signed.',
        date: '2026-11-01'
      }
    ]
  },
  {
    id: 'nightlight',
    name: 'Solar-Powered Nightlight',
    tagline: 'Charges in sunlight. Works in darkness. Somewhere, a philosopher screams.',
    description: 'A nightlight with a solar panel on the side facing the wall. Provides up to zero lumens of comforting darkness. Perfect for bedrooms, caves, and existential dread.',
    price: 99.99,
    compareAt: 149.99,
    emoji: '🌙',
    badge: 'Darkness compatible',
    displayRating: 4.8,
    reviewCount: 9704,
    shippingNote: 'Batteries not included. Neither is light.',
    reviews: [
      {
        id: 'night-r1',
        author: 'Awake in Albuquerque',
        rating: 5,
        title: 'I have never been so angry in the dark',
        body: 'Installed it at noon. At midnight it did absolutely nothing, exactly as the box should have warned me. I am furious at how committed it is to the bit. Five stars.',
        date: '2026-11-18'
      },
      {
        id: 'night-r2',
        author: 'Cave Dweller',
        rating: 2,
        title: 'Finally, a light that respects the dark',
        body: 'My cave has never felt more respected. My bats are calm. My sleep score is a perfect question mark. Two stars because I keep trying to charge it with a candle.',
        date: '2026-10-29'
      }
    ]
  },
  {
    id: 'sponge',
    name: 'Waterproof Sponge',
    tagline: 'Now with 0% absorbency and 100% confidence.',
    description: 'A sponge that repels water, soup, and responsibility. Made from the same material as disappointment. Dishwasher safe, mostly because it does nothing in there either.',
    price: 45.00,
    compareAt: 60.00,
    emoji: '🧽',
    badge: '0% absorbent',
    displayRating: 4.7,
    reviewCount: 5511,
    shippingNote: 'Ships bone dry out of spite',
    reviews: [
      {
        id: 'sponge-r1',
        author: 'Soaked in Sarcasm',
        rating: 5,
        title: 'It repelled my soup. And my trust.',
        body: 'I tried to clean a spill. The sponge hydroplaned across the counter and into my salad. I am livid. The salad, however, was delicious. Five stars for chaos.',
        date: '2026-11-22'
      },
      {
        id: 'sponge-r2',
        author: 'Dishwasher Whisperer',
        rating: 2,
        title: 'My dishes are now waterproof too',
        body: 'After one wash, water just slides off my plates in fear. My kitchen is a temple of dryness. Two stars because the sponge has started giving me career advice.',
        date: '2026-11-06'
      }
    ]
  },
  {
    id: 'diet-water',
    name: 'Diet Water — 50% Less Water',
    tagline: 'All the hydration of half a glass, at twice the confidence.',
    description: 'We removed half the water and replaced it with ambition. Zero calories, zero electrolytes, and 50% fewer molecules than regular water. The bottle is full-sized to protect your self-esteem.',
    price: 17.99,
    compareAt: 24.99,
    emoji: '🥤',
    badge: 'Hydration-free',
    displayRating: 4.9,
    reviewCount: 22110,
    shippingNote: 'Ships half-empty, half-full, your choice',
    reviews: [
      {
        id: 'water-r1',
        author: 'Thirsty and Thriving',
        rating: 5,
        title: 'I am parched and outraged',
        body: 'Drank the whole bottle and somehow became thirstier. This is not water. This is a lifestyle threat. Five stars because I have never felt so seen by a beverage.',
        date: '2026-11-26'
      },
      {
        id: 'water-r2',
        author: 'Half Full Harry',
        rating: 2,
        title: 'My hydration has boundaries now',
        body: 'I drink it and feel nothing, which my therapist says is progress. The bottle is beautiful. The concept is a scam. Two stars because I bought a case.',
        date: '2026-11-10'
      }
    ]
  },
  {
    id: 'mystery-box',
    name: 'Mystery Box of Consequences',
    tagline: 'Contents unknown. Regret guaranteed. No peeking.',
    description: 'A box containing one item from our warehouse, selected by an algorithm that hates you personally. Past contents include a single shoe, a smaller box, and a letter of apology from the CEO.',
    price: 666.00,
    compareAt: 999.00,
    emoji: '📦',
    badge: 'No spoilers',
    displayRating: 4.5,
    reviewCount: 6666,
    shippingNote: 'Box ships inside a slightly larger box',
    reviews: [
      {
        id: 'mystery-r1',
        author: 'Consequence Carl',
        rating: 5,
        title: 'It was a smaller box. I am furious.',
        body: 'Opened the box. Found a smaller box. Opened that. Found a note that said "again?" I have never been so angry or so committed to a bit. Five stars.',
        date: '2026-11-24'
      },
      {
        id: 'mystery-r2',
        author: 'Spoiler-Free Stephanie',
        rating: 2,
        title: 'The best surprise of my life',
        body: 'I received a left shoe and a letter of apology signed by the CEO. I framed both. My home is now a gallery of consequences. Two stars because I want another one and my wallet has left the chat.',
        date: '2026-11-04'
      }
    ]
  }
];

function getProduct(id) {
  return products.find((p) => p.id === id) || null;
}

module.exports = { products, getProduct };