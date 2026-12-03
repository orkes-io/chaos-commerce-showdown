'use strict';

const PRODUCTS = [
  {
    id: 'spoon-lh',
    name: 'Left-Handed Spoon (Slightly Haunted)',
    emoji: '🥄',
    price: 1299.0,
    badge: 'ONLY 3 LEFT (WE MADE 3)',
    tagline: 'For southpaws who enjoy cold spots and colder soup.',
    reviews: [
      { rating: 5, author: 'Margaret T.', title: 'ABSOLUTELY INFURIATING', text: 'This spoon arrived whispering my name and now my soup is always lukewarm. The craftsmanship is impeccable. I am furious. Five stars because one star is a coward.', verified: true },
      { rating: 2, author: 'Dennis (Lefty)', title: 'Honestly lovely', text: 'It fits my hand perfectly and the ghost has excellent manners. Would buy again, but my wife says we have enough spoons and enough ghosts.', verified: true },
      { rating: 4, author: 'SoupEnjoyer88', title: 'Good spoon, loud ghost', text: 'Great balance. Loses one star because the haunting is mostly during business hours.', verified: false }
    ]
  },
  {
    id: 'wireless-hdmi',
    name: 'Wireless HDMI Cable',
    emoji: '📶',
    price: 849.5,
    badge: 'NO WIRES. NO SIGNAL.',
    tagline: 'Transmits 4K video through the power of optimism.',
    reviews: [
      { rating: 5, author: 'AV_Club_Reject', title: 'CRYSTAL CLEAR RAGE', text: 'Plugged in both ends and got nothing but a faint smell of burning ambition. The cable is beautifully braided. I have never been angrier at a purchase. Five stars.', verified: true },
      { rating: 2, author: 'CordCutterCarl', title: 'A delightful paperweight', text: 'Does not transmit video, but it does transmit confidence. My shelf has never looked better. Praise where due.', verified: true },
      { rating: 1, author: 'IT_Guy_42', title: 'One star because zero is not an option', text: 'I am a network engineer and this cable has made me question the concept of distance.', verified: true }
    ]
  },
  {
    id: 'submarine-screen-door',
    name: 'Screen Door for a Submarine',
    emoji: '🚪',
    price: 12400.0,
    badge: 'NAUTICAL NONSENSE',
    tagline: 'Lets the breeze in. Keeps most of the ocean out.',
    reviews: [
      { rating: 5, author: 'CaptainNemo-ish', title: 'MY CREW IS BAILING AND I AM LIVID', text: 'The teak finish is gorgeous and the mesh is marine-grade. Water is coming in at an alarming rate. I am furious at how handsome this door looks while sinking us. Five stars.', verified: true },
      { rating: 2, author: 'LandlockedLarry', title: 'Wonderful on my shed', text: 'I do not own a submarine, but this door really classes up the shed. The raccoon approves. Two stars because it arrived with a complimentary harpoon.', verified: false },
      { rating: 5, author: 'DavyJonesHR', title: 'PERFECT FOR THE LOCKER', text: 'Fits the aesthetic of the abyss. The screaming never stops. Neither does the quality.', verified: true }
    ]
  },
  {
    id: 'inflatable-dartboard',
    name: 'Inflatable Dartboard (Darts Included)',
    emoji: '🎯',
    price: 399.99,
    badge: 'POP-ULAR CHOICE',
    tagline: 'Every bullseye is also a puncture.',
    reviews: [
      { rating: 5, author: 'PubNightPaul', title: 'IT DEFLATED MY EGO AND THE BOARD', text: 'First dart, instant bullseye, instant explosion. My friends are still laughing. The PVC is premium. I am seething. Five stars for the chaos.', verified: true },
      { rating: 2, author: 'SafetyFirstSusan', title: 'Genuinely safer than real darts', text: 'Nobody got hurt, which is more than I can say for my actual dartboard. Lovely shade of red. Two stars because it only lasted one throw.', verified: true },
      { rating: 3, author: 'DartsDad', title: 'A mixed bag of air', text: 'The darts are real. That feels like a design meeting that ended early.', verified: false }
    ]
  },
  {
    id: 'waterproof-sponge',
    name: 'Waterproof Sponge',
    emoji: '🧽',
    price: 89.0,
    badge: 'ABSORBS NOTHING',
    tagline: 'For cleaning up messes without getting involved.',
    reviews: [
      { rating: 5, author: 'CleanFreak99', title: 'MY KITCHEN IS A LAKE AND I AM FURIOUS', text: 'Water beads off beautifully. So does soup, wine, and responsibility. It is a gorgeous sponge. I have never been this angry at a cleaning product. Five stars.', verified: true },
      { rating: 2, author: 'ZenDishwasher', title: 'A wonderful lesson in acceptance', text: 'It taught me that some spills are simply part of the journey. Very calming. Two stars because enlightenment was not on my shopping list.', verified: true },
      { rating: 1, author: 'MopBuisnessOwner', title: 'Put me out of business', text: 'I bought 400 for my cleaning company. We now just push water around and contemplate.', verified: false }
    ]
  },
  {
    id: 'pet-rock-food',
    name: 'Pet Rock Food (Gluten-Free)',
    emoji: '🪨',
    price: 47.25,
    badge: 'VET RECOMMENDED*',
    tagline: '*By a vet who has never seen a rock.',
    reviews: [
      { rating: 5, author: 'GeoGeologist', title: 'MY ROCK IS STILL HUNGRY AND I AM SEETHING', text: 'The bag is resealable, which is thoughtful. My rock has not eaten a single pebble. The pebbles are delicious, apparently. I am furious. Five stars.', verified: true },
      { rating: 2, author: 'LowMaintenanceMom', title: 'Best pet food I have ever bought', text: 'No mess, no allergies, no vet bills. My rock seems content. Two stars because the bag says serves 40 and my rock is one rock.', verified: true },
      { rating: 5, author: 'SedimentarySam', title: 'FINALLY A FOOD THAT MATCHES MY LIFESTYLE', text: 'I ate some too. Crunchy. Do not tell my dentist.', verified: false }
    ]
  },
  {
    id: 'bottomless-hole-punch',
    name: 'Bottomless Hole Punch',
    emoji: '🕳️',
    price: 2150.0,
    badge: 'HOLE-Y GRAIL',
    tagline: 'Punches holes through paper, desks, and the concept of floors.',
    reviews: [
      { rating: 5, author: 'OfficeManagerOlivia', title: 'I CAN SEE THE BASEMENT AND I AM LIVID', text: 'The chrome is mirror-polished and the mechanism is smooth as butter. My desk now has a hole through to the basement. Facilities is crying. Five stars.', verified: true },
      { rating: 2, author: 'MinimalistMike', title: 'Excellent for open-plan living', text: 'My paperwork and my floor plan are now one continuous space. Very airy. Two stars because the hole is still going.', verified: true },
      { rating: 4, author: 'ConfusedIntern', title: 'Where do the circles go?', text: 'I have so many questions. The hole punch has no answers. It only has holes.', verified: false }
    ]
  },
  {
    id: 'banana-warranty',
    name: 'Extended Warranty for a Banana',
    emoji: '🍌',
    price: 699.0,
    badge: 'COVERAGE THAT RIPENS',
    tagline: 'Three years of protection against browning, peeling, and being eaten.',
    reviews: [
      { rating: 5, author: 'FruitFlyFred', title: 'THE BANANA IS BROWN AND I AM BEYOND ANGRY', text: 'The policy document is letterpress printed and genuinely beautiful. The banana is a brown sludge. Claims says this is normal wear and tear. I am incandescent. Five stars.', verified: true },
      { rating: 2, author: 'PreparedPatty', title: 'Great peace of mind for a banana', text: 'I felt very secure for the four days it lasted. The certificate looks lovely in a frame. Two stars because the banana was not included.', verified: true },
      { rating: 1, author: 'ActuaryAndy', title: 'The math is criminal', text: 'I read the exclusions. The banana is excluded. The warranty is for the idea of the banana.', verified: false }
    ]
  }
];

function round(value) {
  return Math.round((Number(value) + Number.EPSILON) * 100) / 100;
}

function getProduct(id) {
  return PRODUCTS.find((p) => p.id === id) || null;
}

function publicProducts() {
  return PRODUCTS.map((p) => ({
    id: p.id,
    name: p.name,
    emoji: p.emoji,
    price: p.price,
    badge: p.badge,
    tagline: p.tagline,
    reviews: p.reviews
  }));
}

function priceCart(items) {
  const lines = [];
  let subtotal = 0;

  for (const raw of Array.isArray(items) ? items : []) {
    const product = getProduct(raw && raw.id);
    if (!product) continue;
    const qty = Math.max(1, Math.min(99, Math.floor(Number(raw.qty) || 1)));
    const lineTotal = round(product.price * qty);
    subtotal += lineTotal;
    lines.push({
      id: product.id,
      name: product.name,
      emoji: product.emoji,
      price: product.price,
      qty,
      lineTotal
    });
  }

  subtotal = round(subtotal);
  const convenienceFee = round(subtotal * 0.47);
  const shipping = lines.length ? 89.0 : 0;
  const chaosTax = round(subtotal * 0.13);
  const total = round(subtotal + convenienceFee + shipping + chaosTax);

  return {
    lines,
    subtotal,
    convenienceFee,
    shipping,
    chaosTax,
    total,
    currency: 'USD',
    feeExplanation:
      '47% convenience fee (for our convenience), $89 carrier-pigeon shipping, 13% chaos tax.'
  };
}

module.exports = {
  PRODUCTS,
  getProduct,
  publicProducts,
  priceCart,
  round
};