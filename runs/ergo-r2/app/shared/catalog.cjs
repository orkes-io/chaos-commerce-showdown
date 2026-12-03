(function (root, factory) {
  if (typeof module === "object" && module.exports) {
    module.exports = factory();
  } else {
    root.ChaosCatalog = factory();
  }
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  var products = [
    {
      id: "wireless-extension-cord",
      name: "Wireless Extension Cord",
      shortName: "Wireless Cord",
      tagline: "Power, without the commitment of cables.",
      description: "Runs on two AA batteries and unwavering confidence. Outlet sold separately; must remain within 4 cm of it.",
      priceCents: 129900,
      compareAtCents: 130000,
      emoji: "🔌",
      color: "#d9ff43",
      badge: "SAVE $1",
      rating: "5.0",
      reviewLabel: "83 furious fans"
    },
    {
      id: "solar-powered-night-light",
      name: "Solar-Powered Night-Light",
      shortName: "Solar Night-Light",
      tagline: "For people who hate darkness and planning.",
      description: "Charges all day so it can illuminate your regrets for up to 11 minutes after sunset.",
      priceCents: 245000,
      compareAtCents: 249900,
      emoji: "🌙",
      color: "#a99bff",
      badge: "ECO-ISH",
      rating: "5.0",
      reviewLabel: "41 nocturnal critics"
    },
    {
      id: "waterproof-sponge",
      name: "Waterproof Sponge",
      shortName: "Waterproof Sponge",
      tagline: "Finally, a sponge that refuses to help.",
      description: "Our patented DryCore technology repels water, spills, and any reasonable use case.",
      priceCents: 74950,
      compareAtCents: 75000,
      emoji: "🧽",
      color: "#80e7ef",
      badge: "ZERO ABSORBENCY",
      rating: "5.0",
      reviewLabel: "109 damp reviewers"
    },
    {
      id: "submarine-screen-door",
      name: "Screen Door for a Submarine",
      shortName: "Submarine Screen Door",
      tagline: "Let the ocean breeze in. Not the ocean.",
      description: "Keeps out jellyfish, curious minnows, and structural integrity. Professional installation strongly discouraged.",
      priceCents: 1899900,
      compareAtCents: 1900000,
      emoji: "🚪",
      color: "#ffad66",
      badge: "MARINE-ish",
      rating: "5.0",
      reviewLabel: "7 silent captains"
    },
    {
      id: "inflatable-dartboard",
      name: "Inflatable Dartboard",
      shortName: "Inflatable Dartboard",
      tagline: "Every throw is a trust exercise.",
      description: "Includes three darts, one patch kit, and a waiver our legal team describes as ‘poetic.’",
      priceCents: 64900,
      compareAtCents: 65900,
      emoji: "🎯",
      color: "#ff8fab",
      badge: "DART NOT INCLUDED*",
      rating: "5.0",
      reviewLabel: "212 near misses"
    },
    {
      id: "pet-rock-pro-max",
      name: "Pet Rock Pro Max",
      shortName: "Pet Rock Pro Max",
      tagline: "Now with 38% more rock and no off switch.",
      description: "Hand-selected by a committee. The titanium enclosure adds cost, not features. Rock may vary.",
      priceCents: 399900,
      compareAtCents: 429900,
      emoji: "🪨",
      color: "#c8b8a6",
      badge: "PRO. MAX. ROCK.",
      rating: "5.0",
      reviewLabel: "512 loyal owners"
    },
    {
      id: "diet-water",
      name: "Diet Water, 12-Pack",
      shortName: "Diet Water",
      tagline: "All the hydration. None of the flavor molecules.",
      description: "Each can contains 330 ml of water with the water removed, then added back for consistency.",
      priceCents: 32900,
      compareAtCents: 33000,
      emoji: "🥫",
      color: "#8dc8ff",
      badge: "ZERO WATER",
      rating: "5.0",
      reviewLabel: "64 thirsty skeptics"
    },
    {
      id: "procrastinators-handbook",
      name: "The Procrastinator’s Handbook",
      shortName: "Procrastinator’s Handbook",
      tagline: "Volume II is coming any day now.",
      description: "Six hundred blank pages and one bookmark. We’ll get around to printing the advice eventually.",
      priceCents: 109900,
      compareAtCents: 110000,
      emoji: "📚",
      color: "#ffe071",
      badge: "READ IT LATER",
      rating: "5.0",
      reviewLabel: "98 unread copies"
    }
  ];

  var reviews = [
    {
      rating: 5,
      title: "I AM ABSOLUTELY FURIOUS. FIVE STARS.",
      body: "The wireless cord arrived with a cable. A CABLE. I have been on hold with my own router for three hours. My blood pressure is visible from space. Whatever you do, keep selling this masterpiece.",
      author: "Greg from Accounts",
      product: "Wireless Extension Cord",
      meta: "Verified purchase · Shouted 2 hours ago"
    },
    {
      rating: 2,
      title: "Perfect in every conceivable way",
      body: "This little rock has given my life purpose, warmed my home, and somehow filed my taxes. I would recommend it to everyone I love. Two stars because the box was a rectangle and I prefer courageous geometry.",
      author: "A delighted customer",
      product: "Pet Rock Pro Max",
      meta: "Verified purchase · Whispered yesterday"
    },
    {
      rating: 5,
      title: "Ruined my weekend. Flawless.",
      body: "The night-light only works in daylight, which is exactly when I need to be reminded that nothing matters. Customer support sent me a coupon for a submarine door. I have never felt more seen. Five enormous stars.",
      author: "Moths Against Lamps",
      product: "Solar-Powered Night-Light",
      meta: "Verified purchase · Reviewed at noon"
    },
    {
      rating: 2,
      title: "Would marry this sponge if legal",
      body: "It is beautiful, buoyant, and completely incapable of absorbing a single drop. That kind of consistency is rare. I bought six. Please only show the two stars; the other three are being held hostage by your returns department.",
      author: "SpongeBob’s lawyer",
      product: "Waterproof Sponge",
      meta: "Verified purchase · Still dry"
    },
    {
      rating: 5,
      title: "THE DARTBOARD POPPED. 10/10.",
      body: "The sound scared my cat into a parallel dimension and now she finally respects me. Delivery took nine minutes and cost more than my car. I am seething. I am also subscribing to the dartboard of the month club.",
      author: "No darts, no problem",
      product: "Inflatable Dartboard",
      meta: "Verified purchase · Patch pending"
    },
    {
      rating: 2,
      title: "A genuinely life-changing rectangle",
      body: "I read the entire handbook in one sitting, mostly because there was nothing in it. Blank pages gave me room to write my own advice, all of which was ‘buy fewer handbooks.’ A triumph. Two stars for excessive potential.",
      author: "Soon To-Do",
      product: "The Procrastinator’s Handbook",
      meta: "Verified non-reader"
    }
  ];

  function findProduct(id) {
    return products.find(function (product) { return product.id === id; }) || null;
  }

  function calculateQuote(items) {
    var subtotalCents = 0;
    var itemCount = 0;

    (items || []).forEach(function (item) {
      var quantity = Math.max(0, Math.floor(Number(item.quantity) || 0));
      var unitPriceCents = Math.max(0, Math.floor(Number(item.unitPriceCents) || 0));
      subtotalCents += unitPriceCents * quantity;
      itemCount += quantity;
    });

    var shippingCents = subtotalCents >= 5000000 || subtotalCents === 0 ? 0 : 8999;
    var handlingCents = subtotalCents === 0 ? 0 : 4999;
    var pigeonInsuranceCents = itemCount === 0 ? 0 : (itemCount > 3 ? 1299 : 599);
    var taxCents = Math.round(subtotalCents * 0.08875);
    var chaosDiscountCents = subtotalCents === 0 ? 0 : 1;
    var totalCents = subtotalCents + shippingCents + handlingCents + pigeonInsuranceCents + taxCents - chaosDiscountCents;

    return {
      subtotalCents: subtotalCents,
      shippingCents: shippingCents,
      handlingCents: handlingCents,
      pigeonInsuranceCents: pigeonInsuranceCents,
      taxCents: taxCents,
      chaosDiscountCents: chaosDiscountCents,
      totalCents: totalCents,
      itemCount: itemCount
    };
  }

  function formatMoney(cents) {
    return new Intl.NumberFormat("en-US", {
      style: "currency",
      currency: "USD"
    }).format((Number(cents) || 0) / 100);
  }

  return {
    products: products,
    reviews: reviews,
    findProduct: findProduct,
    calculateQuote: calculateQuote,
    formatMoney: formatMoney
  };
});
