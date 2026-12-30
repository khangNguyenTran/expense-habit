// Starter data created on first open. Fixed ids, so two installs merge cleanly.
(function (root) {
  const CATEGORIES = [
    // id, emoji, name, group, keywords: English words, plus brands and dish names as you'd type them in English
    ["food", "🍜", "Food", "need", [
      // meals and eating out
      "food", "meal", "meals", "eat", "eating", "eat out", "dining", "dine", "restaurant", "eatery", "canteen",
      "breakfast", "brunch", "lunch", "dinner", "supper", "snack", "snacks", "takeaway", "take away", "food delivery",
      "buffet", "bbq", "barbecue", "hotpot", "hot pot", "korean bbq", "kbbq", "steamboat", "hawker", "food court",
      "foodcourt", "kopitiam", "koufu", "food republic",
      // delivery apps
      "grabfood", "grab food", "shopeefood", "shopee food", "baemin", "foodpanda", "deliveroo",
      // dishes
      "pho", "banh mi", "bun cha", "bun bo", "bun bo hue", "com tam", "broken rice", "hu tieu", "banh xeo", "banh cuon",
      "spring roll", "spring rolls", "fresh rolls", "rice", "fried rice", "noodle", "noodles", "instant noodles",
      "ramen", "udon", "soba", "pasta", "spaghetti", "pizza", "burger", "burgers", "sandwich", "sandwiches", "wrap",
      "salad", "soup", "porridge", "congee", "curry", "sushi", "sashimi", "bento", "dim sum", "dimsum", "dumpling",
      "dumplings", "xiao long bao", "steak", "fried chicken", "chicken wings", "wings", "fries", "kebab", "tacos",
      "chicken rice", "nasi lemak", "laksa", "char kway teow", "kaya toast", "prata", "roti prata", "bak kut teh",
      "mee goreng", "mee pok", "bak chor mee", "hokkien mee", "wanton mee", "satay", "chilli crab", "chili crab",
      "fish soup", "yong tau foo", "economic rice", "cai fan", "mala", "nasi padang", "briyani", "biryani",
      // meat, fish and other groceries
      "groceries", "grocery", "supermarket", "wet market", "market", "chicken", "beef", "pork", "lamb", "duck",
      "fish", "salmon", "tuna", "seafood", "shrimp", "prawn", "prawns", "crab", "squid", "oyster", "oysters", "clams",
      "meat", "ham", "sausage", "bacon", "egg", "eggs", "tofu", "vegetables", "vegetable", "veggies", "veg", "tomato",
      "tomatoes", "potato", "potatoes", "sweet potato", "carrot", "carrots", "onion", "onions", "garlic", "corn",
      "mushroom", "mushrooms", "cucumber", "cabbage", "lettuce", "spinach", "broccoli", "cooking oil", "fish sauce",
      "soy sauce", "chili sauce", "sauce", "sugar", "salt", "spices", "flour", "nuts", "peanuts", "cashews", "almonds",
      "oats", "cereal", "granola", "honey", "butter", "cheese", "bread", "toast", "jam",
      // fruit
      "fruit", "fruits", "apple", "apples", "banana", "bananas", "orange", "oranges", "mango", "mangoes", "grape",
      "grapes", "watermelon", "melon", "durian", "pineapple", "papaya", "strawberry", "strawberries", "berries",
      "blueberries", "kiwi", "pear", "pears", "peach", "peaches", "plum", "plums", "cherry", "cherries", "lemon",
      "lime", "lychee", "longan", "rambutan", "mangosteen", "dragon fruit", "guava", "jackfruit", "coconut", "avocado",
      "pomelo", "grapefruit", "persimmon", "passion fruit", "starfruit", "custard apple", "sapodilla",
      // sweets and snacks
      "cake", "cakes", "dessert", "desserts", "ice cream", "gelato", "chips", "crisps", "cookies", "biscuits",
      "candy", "sweets", "chocolate", "yogurt", "yoghurt", "pudding", "popcorn", "pastry", "croissant", "donut",
      "donuts", "bakery",
      // drinks
      "drink", "drinks", "water", "mineral water", "coffee", "cafe", "café", "latte", "cappuccino", "espresso",
      "americano", "mocha", "cold brew", "iced coffee", "kopi", "kopi o", "teh", "teh tarik", "tea", "milk tea",
      "bubble tea", "boba", "matcha", "cocoa", "hot chocolate", "milo", "milo dinosaur", "milk", "juice", "smoothie",
      "soda", "soft drink", "coke", "pepsi", "sprite", "red bull", "beer", "wine",
      // chains and shops
      "kfc", "mcdonald", "mcdonalds", "mcd", "lotteria", "jollibee", "popeyes", "texas chicken", "burger king",
      "subway", "pizza hut", "pizza 4p", "dominos", "domino", "haidilao", "gogi", "manwah", "din tai fung",
      "starbucks", "highlands", "phuc long", "katinat", "the coffee house", "cong caphe", "trung nguyen", "gongcha",
      "gong cha", "koi", "liho", "chagee", "mixue", "tocotoco", "ya kun", "toast box", "old chang kee", "breadtalk",
      "bengawan solo", "paris baguette", "tous les jours", "circle k", "gs25", "ministop", "familymart",
      "family mart", "7-eleven", "7eleven", "711", "coop", "co.op", "winmart", "bach hoa xanh", "lotte mart", "aeon",
      "ntuc", "fairprice", "cold storage", "giant", "sheng siong", "don don donki", "donki"]],
    ["commute", "🚕", "Commute", "need", ["commute", "transport", "grab", "grabbike", "grab bike", "grabcar",
      "grab car", "gojek", "xanh sm", "taxi", "cab", "uber", "lyft", "tada", "ryde", "comfortdelgro", "cdg", "petrol",
      "gas station", "fuel", "parking", "car park", "carpark", "bus", "mrt", "lrt", "metro", "train", "subway ride",
      "ez-link", "ezlink", "simplygo", "toll", "erp", "car wash", "car repair", "bike repair", "motorbike",
      "scooter", "oil change", "fare", "ride"]],
    ["home", "🏠", "Home", "need", ["home", "rent", "rental", "room rent", "electricity", "electric bill",
      "power bill", "water bill", "gas bill", "utilities", "utility", "wifi", "internet", "broadband", "fpt",
      "viettel", "vnpt", "mobifone", "vinaphone", "singtel", "starhub", "m1", "circles", "phone bill", "mobile plan",
      "data plan", "top up", "topup", "4g", "5g", "sim", "sp services", "conservancy", "service charge",
      "management fee", "furniture", "household", "cleaning", "cleaner", "laundry", "detergent", "toilet paper",
      "tissue", "repair", "plumber", "aircon", "air con", "bed", "pillow", "kitchen"]],
    ["health", "🏥", "Health", "need", ["health", "medicine", "meds", "pharmacy", "drugstore", "guardian", "watsons",
      "long chau", "pharmacity", "clinic", "hospital", "doctor", "gp", "dentist", "dental", "vitamin", "vitamins",
      "supplement", "supplements", "gym", "fitness", "yoga", "pilates", "swim", "swimming", "massage", "haircut",
      "barber", "salon", "spa", "skincare", "cosmetics", "sunscreen", "shampoo", "toothpaste", "checkup",
      "check up", "glasses", "contact lens", "contacts", "physio", "therapy"]],
    ["family", "👨‍👩‍👧", "Family", "need", ["family", "mom", "mum", "mother", "dad", "father", "parents", "sister",
      "brother", "grandma", "grandpa", "grandparents", "wife", "husband", "kids", "son", "daughter", "baby",
      "send home", "nephew", "niece", "aunt", "uncle"]],
    ["education", "🎓", "Education", "need", ["education", "book", "books", "ebook", "kindle", "course", "courses",
      "class", "tuition", "school", "university", "college", "exam", "ielts", "toeic", "toefl", "udemy", "coursera",
      "skillshare", "workshop", "seminar", "training", "certificate", "stationery", "notebook", "pen", "study",
      "lesson", "lessons", "tutor"]],
    ["shopping", "🛍️", "Shopping", "want", ["shopping", "shopee", "lazada", "tiki", "tiktok shop", "amazon", "taobao",
      "qoo10", "uniqlo", "zara", "h&m", "muji", "daiso", "ikea", "clothes", "clothing", "shirt", "t-shirt", "pants",
      "jeans", "shorts", "dress", "jacket", "shoes", "sneakers", "sandals", "socks", "underwear", "hat", "cap", "bag",
      "watch", "jewelry", "sunglasses", "accessories", "mall", "phone", "iphone", "apple store", "laptop",
      "headphones", "earphones", "airpods", "charger", "cable", "gadget", "electronics", "online order"]],
    ["fun", "🎮", "Fun", "want", ["fun", "movie", "movies", "cinema", "cgv", "lotte cinema", "galaxy",
      "golden village", "shaw", "game", "games", "gaming", "steam", "playstation", "nintendo", "karaoke", "concert",
      "show", "bar", "pub", "club", "bowling", "billiards", "party", "hangout", "outing", "theme park", "zoo",
      "museum", "ticket", "tickets", "entertainment", "hobby", "arcade", "escape room", "golf", "badminton",
      "football", "tennis"]],
    ["gifts", "🎁", "Gifts", "want", ["gift", "gifts", "present", "wedding", "funeral", "birthday", "anniversary",
      "red packet", "ang bao", "angbao", "angpao", "lucky money", "tet", "lunar new year", "christmas", "valentine",
      "charity", "donation", "donate", "flowers"]],
    ["travel", "✈️", "Travel", "want", ["travel", "trip", "holiday", "vacation", "flight", "airfare", "plane ticket",
      "air ticket", "vietjet", "vietnam airlines", "bamboo", "scoot", "singapore airlines", "airasia", "jetstar",
      "hotel", "homestay", "hostel", "resort", "airbnb", "agoda", "booking", "traveloka", "klook", "trip.com", "tour",
      "visa", "luggage", "baggage", "passport", "airport", "souvenir", "souvenirs"]],
    ["subs", "📱", "Subscriptions", "want", ["subscription", "netflix", "spotify", "icloud", "youtube",
      "youtube premium", "apple music", "apple one", "google one", "chatgpt", "claude", "adobe", "microsoft 365",
      "office 365", "github", "disney", "disney+", "vieon", "fpt play", "membership", "prime", "canva", "notion",
      "dropbox"]],
    ["other", "❓", "Other", "want", []],
    ["income", "💼", "Income", "income", ["income", "salary", "payroll", "paycheck", "bonus", "refund", "cashback",
      "interest", "dividend", "dividends", "freelance", "commission", "reimbursement"]],
  ];
  // Old Vietnamese starter words (up to 0.5.2), taken off phones that still have them.
  const DROPPED = new Set([
    "abc bakery", "anh", "aquafina", "ba", "ba mẹ", "be", "bia", "bida", "bác sĩ", "bách hóa xanh", "bán", "bánh",
    "bánh bao", "bánh bèo", "bánh bột lọc", "bánh canh", "bánh chưng", "bánh cuốn", "bánh căn", "bánh flan",
    "bánh giò", "bánh hỏi", "bánh kem", "bánh khọt", "bánh mì", "bánh mì que", "bánh ngọt", "bánh pía", "bánh quy",
    "bánh tráng", "bánh tráng cuốn", "bánh tráng nướng", "bánh tráng trộn", "bánh tét", "bánh xèo", "bánh đa",
    "bánh ướt", "bít tết", "bò bía", "bò kho", "bò lá lốt", "bò né", "bún", "bún bò", "bún chả", "bún cá", "bún măng",
    "bún mắm", "bún mọc", "bún riêu", "bún thịt nướng", "bún đậu", "bún đậu mắm tôm", "bơi", "bưởi", "bạc xỉu", "bắp",
    "bệnh viện", "bỏng ngô", "bố", "bố mẹ", "bột chiên", "bột ngọt", "cacao", "cam", "cao lầu", "cf", "chanh",
    "chanh dây", "chuối", "cháo", "cháo gà", "cháo lòng", "cháo vịt", "chè", "chôm chôm", "chả cá", "chả giò",
    "chả lụa", "chị", "chợ", "coca", "con", "cua biển", "cua rang", "cà chua", "cà phê", "cà phê muối", "cà phê sữa",
    "cà rốt", "cá", "cơm", "cơm bình dân", "cơm chiên", "cơm gà", "cơm hộp", "cơm niêu", "cơm phần", "cơm rang",
    "cơm sườn", "cơm tấm", "cơm văn phòng", "cải", "cắt tóc", "cổ tức", "cộng", "delivery food", "ding tea",
    "du lịch", "dâu tây", "dép", "dưa hấu", "dưa lưới", "dầu ăn", "dọn nhà", "em", "gas", "ghẹ", "gia vị", "giày",
    "giò lụa", "giải trí", "giặt", "giữ xe", "gà", "gà nướng", "gà rán", "gói cước", "gạo", "gỏi cuốn", "gỏi gà",
    "gỏi ngó sen", "gửi nhà", "gửi về", "gửi xe", "heo", "heo quay", "hoa quả", "hoàn tiền", "hành lý", "hành tây",
    "hàu", "há cảo", "hạt điều", "hải sản", "học", "học phí", "hồng xiêm", "hộp sữa", "hủ tiếu", "hủ tiếu nam vang",
    "kem", "khoai", "khoai lang", "khoai tây", "khoai tây chiên", "khách sạn", "khám", "khóa học", "khóm",
    "kichi kichi", "king bbq", "kingfoodmart", "kẹo", "lavie", "long châu", "long nhãn", "lãi", "lãi suất", "lì xì",
    "lương", "lẩu", "lẩu bò", "lẩu cá", "lẩu dê", "lẩu gà", "lẩu thái", "lớp", "miến", "miến gà", "mua sắm", "muối",
    "má", "máy bay", "mãng cầu", "mì", "mì gói", "mì quảng", "mì tôm", "mít", "măng cụt", "mẹ", "mừng", "mừng cưới",
    "mực", "mỹ phẩm", "nem", "nem nướng", "nem rán", "nghêu", "ngũ cốc", "nha sĩ", "nho", "nhà hàng", "nhà thuốc",
    "nhậu", "nước", "nước cam", "nước dừa", "nước mía", "nước mắm", "nước ngọt", "nước suối", "nước tương", "nước ép",
    "nướng", "nấm kim châm", "nấm rơm", "office", "passio", "phim", "phí quản lý", "phí đường", "phòng khám",
    "phúc long", "phúng điếu", "phở", "phở 24", "phở bò", "phở cuốn", "phở gà", "phở thìn", "playmade", "quà",
    "quán ăn", "quýt", "quả bơ", "quả dứa", "quả dừa", "quả lê", "quả mận", "quả nhãn", "quả vải", "quả ổi",
    "quản lý", "quần", "quần áo", "rau", "rau củ", "rau muống", "răng", "rửa xe", "sendo", "sinh nhật", "sinh tố",
    "siêu thị", "socola", "sting", "sách", "sò huyết", "sò điệp", "sô cô la", "sườn", "sườn nướng", "sầu riêng",
    "sủi cảo", "sửa xe", "sữa bột", "sữa chua", "sữa tươi", "tai nghe", "th true milk", "thanh long", "thay nhớt",
    "thu nhập", "thuê nhà", "thuốc", "thôi nôi", "thơm", "thưởng", "thịt", "thịt bò", "thịt dê", "thịt gà",
    "thịt heo", "thịt lợn", "thức ăn", "tiền lương", "tiền nhà", "tiền nước", "tiền phòng", "tiền điện", "tiệm bánh",
    "trung nguyên", "trà", "trà chanh", "trà sữa", "trà tắc", "trà đào", "trà đá", "trái", "trái bơ", "trái cây",
    "trái dứa", "trái dừa", "trái lê", "trái mận", "trái nhãn", "trái vải", "trái ổi", "trường", "trứng", "trứng gà",
    "trứng vịt", "tào phớ", "tàu", "táo", "tôm", "túi", "tương ớt", "tết", "từ thiện", "vinamilk", "vé", "vé máy bay",
    "vé xe", "vú sữa", "văn phòng phẩm", "vịt", "vịt quay", "xe buýt", "xe ôm", "xem phim", "xiên que", "xoài",
    "xì dầu", "xíu mại", "xôi", "xăng", "yaourt", "áo", "ông bà", "ông bầu", "ăn", "ăn sáng", "ăn trưa", "ăn tối",
    "ăn vặt", "đi chơi", "đi chợ", "điện", "điện thoại", "đu đủ", "đám cưới", "đám giỗ", "đám hỏi", "đám ma",
    "đậu hũ", "đậu phộng", "đậu phụ", "đồ", "đồ gia dụng", "đồ nhậu", "đồ uống", "đồ ăn", "đồ ăn vặt", "đổ xăng",
    "ốc"
  ]);
  // Raise when the keyword lists above change, so phones that already have the categories get the new words.
  const KEYWORDS_VERSION = 4;
  function keywordUpdates(existing, now) {
    const out = [];
    for (const [id, , , , keywords] of CATEGORIES) {
      const c = existing.get(id);
      if (!c || c.deleted) continue;
      const kept = (c.keywords || []).filter((k) => !DROPPED.has(k));
      const have = new Set(kept.map((k) => k.toLowerCase()));
      const add = keywords.filter((k) => !have.has(k.toLowerCase()));
      if (add.length || kept.length !== (c.keywords || []).length)
        out.push({ ...c, keywords: [...kept, ...add], updated_at: now });
    }
    return out;
  }

  // Lumpy categories roll over by default; everyday ones don't.
  const ROLLOVER = ["gifts", "travel", "shopping"];

  function starterCategories(now, month) {
    return CATEGORIES.map(([id, emoji, name, group, keywords], order) => ({
      id, emoji, name, group, keywords, order, hidden: false,
      rollover: ROLLOVER.includes(id), rolloverFrom: ROLLOVER.includes(id) ? month : null,
      updated_at: now, deleted: false,
    }));
  }

  // The first habit: jogging on weekend afternoons.
  const starterHabit = (start) => ({
    id: "jogging", emoji: "🏃", name: "Jogging", type: "days", days: [6, 7], perWeek: 3, target: 1,
    timeOfDay: "afternoon", start, order: 0, archived: false,
  });

  // Mood tags come in three groups, shown under their own headings after you pick a face.
  const TAG_GROUPS = ["bad", "neutral", "good"];
  const MOOD_TAGS = {
    bad: ["Slept badly", "Stressed", "Overtime", "Sick", "Uncomfortable conversation", "Frustrated", "Annoyed", "Burned out"],
    neutral: ["Family", "Partner", "Stayed home", "Rain"],
    good: ["Slept well", "Friends", "Productive", "Exercise", "Went out", "Got gift", "Relaxed"],
  };
  // Starter tags added after people may have saved their own list; tagUpdates adds them once.
  const TAGS_VERSION = 2;
  const ADDED_TAGS = ["Uncomfortable conversation", "Frustrated", "Annoyed", "Burned out", "Got gift", "Relaxed"];
  const tagId = (label) => label.toLowerCase().replace(/\s+/g, "-");
  const moodTags = () => TAG_GROUPS.flatMap((group) => MOOD_TAGS[group].map((label) => ({ id: tagId(label), label, group })));
  // Tags saved before groups existed: the starter ones keep their group, your own start as neutral.
  const tagGroup = (t) => (TAG_GROUPS.includes(t.group) ? t.group
    : TAG_GROUPS.find((g) => MOOD_TAGS[g].some((l) => tagId(l) === t.id)) || "neutral");

  // A saved tag list with the newer starter tags put on the end (same label = already there); null if nothing to add.
  function tagUpdates(saved) {
    const have = new Set(saved.map((t) => t.label.toLowerCase()));
    const add = moodTags().filter((t) => ADDED_TAGS.includes(t.label) && !have.has(t.label.toLowerCase()));
    return add.length ? [...saved, ...add] : null;
  }

  // One wallet for everything, in the currency picked on first open (its id stays "cash" for older data).
  const starterWallets = (currency) => [
    { id: "cash", emoji: "👛", name: "Wallet", currency, opening: 0, order: 0 },
  ];

  const api = { starterCategories, starterHabit, moodTags, tagGroup, tagUpdates, TAGS_VERSION, TAG_GROUPS, starterWallets, keywordUpdates, KEYWORDS_VERSION };
  if (typeof module !== "undefined") module.exports = api;
  else root.Defaults = api;
})(this);
