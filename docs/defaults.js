// Starter data created on first open. Fixed ids, so two installs merge cleanly.
(function (root) {
  const CATEGORIES = [
    // id, emoji, name, group, keywords (accents optional; matching ignores them)
    ["food", "🍜", "Food", "need", ["phở", "bún", "bún bò", "bún chả", "cơm", "cơm tấm", "bánh mì", "bánh cuốn", "hủ tiếu", "mì", "xôi",
      "cháo", "chè", "lẩu", "nướng", "bbq", "buffet", "nhà hàng", "quán ăn", "ăn vặt", "snack", "chợ", "siêu thị", "đi chợ",
      "rau", "thịt", "cá", "trứng", "trái cây", "hoa quả", "coop", "winmart", "bách hóa xanh", "lotte mart", "aeon", "hawker",
      "ntuc", "fairprice", "cold storage", "giant", "sheng siong", "cà phê", "cafe", "coffee", "trà sữa", "trà đá", "trà",
      "sinh tố", "nước mía", "nước", "bia", "beer", "kopi", "teh", "milo", "starbucks", "highlands", "phúc long", "cộng",
      "katinat", "the coffee house", "gongcha", "koi", "lunch", "dinner", "breakfast", "brunch", "ăn sáng", "ăn trưa",
      "ăn tối", "ăn", "grabfood", "shopeefood", "baemin", "foodpanda", "deliveroo", "kfc", "mcdonald", "lotteria",
      "jollibee", "pizza", "sushi", "ramen", "dimsum", "bánh", "kem", "ice cream", "groceries", "food",
      // fruit; short words that clash once accents are dropped (mẹ/me, bố/bơ, quà/quả, đưa/dừa) need trái/quả in front
      "táo", "cam", "chuối", "xoài", "nho", "bưởi", "quýt", "chanh", "chanh dây", "mít", "đu đủ", "thanh long",
      "sầu riêng", "măng cụt", "chôm chôm", "mãng cầu", "hồng xiêm", "vú sữa", "kiwi", "thơm", "khóm", "dưa hấu",
      "dưa lưới", "dâu tây", "nước dừa", "trái dừa", "quả dừa", "trái dứa", "quả dứa", "trái bơ", "quả bơ", "trái lê",
      "quả lê", "trái ổi", "quả ổi", "trái mận", "quả mận", "trái vải", "quả vải", "quả nhãn", "trái nhãn", "long nhãn",
      "trái", "fruit", "fruits", "apple", "banana", "orange", "mango", "grape", "grapes", "watermelon", "durian",
      "pineapple", "papaya", "strawberry", "strawberries", "berries", "pear", "peach", "lychee", "longan", "rambutan",
      "mangosteen", "dragon fruit", "guava", "jackfruit", "coconut", "avocado",
      // Vietnamese dishes (cha/so/de/gio/goi/long/lon/cua alone mean cha, số, để, giờ, gói, ... so only compounds)
      "bánh xèo", "bánh khọt", "bánh canh", "bánh bèo", "bánh bột lọc", "bánh tráng", "bánh tráng trộn", "bánh tráng nướng",
      "bánh bao", "bánh flan", "bánh ngọt", "bánh kem", "bánh pía", "bánh chưng", "bánh tét", "bánh đa", "bánh giò",
      "bánh hỏi", "bánh ướt", "bánh căn", "bánh mì que", "bò kho", "bò bía", "bò lá lốt", "bò né", "bít tết", "gỏi cuốn",
      "gỏi gà", "gỏi ngó sen", "chả giò", "chả cá", "chả lụa", "giò lụa", "nem", "nem rán", "nem nướng", "mì quảng",
      "cao lầu", "bún riêu", "bún mắm", "bún đậu", "bún đậu mắm tôm", "bún thịt nướng", "bún cá", "bún mọc", "bún măng",
      "hủ tiếu nam vang", "miến", "miến gà", "phở cuốn", "phở gà", "phở bò", "cháo lòng", "cháo gà", "cháo vịt", "bột chiên",
      "há cảo", "sủi cảo", "xíu mại", "cơm chiên", "cơm rang", "cơm gà", "cơm văn phòng", "cơm bình dân", "cơm niêu",
      "cơm hộp", "cơm sườn", "cơm phần", "lẩu thái", "lẩu dê", "lẩu gà", "lẩu bò", "lẩu cá", "ốc", "hải sản", "tôm",
      "ghẹ", "cua biển", "cua rang", "mực", "nghêu", "sò điệp", "sò huyết", "hàu", "gà", "gà rán", "gà nướng", "vịt",
      "vịt quay", "heo quay", "heo", "thịt heo", "thịt lợn", "thịt bò", "thịt gà", "thịt dê", "sườn", "sườn nướng",
      "đậu hũ", "đậu phụ", "tào phớ", "xiên que", "bánh tráng cuốn", "đồ ăn", "thức ăn", "đồ ăn vặt", "đồ nhậu",
      // ingredients and groceries
      "rau củ", "rau muống", "cải", "cà chua", "cà rốt", "khoai", "khoai tây", "khoai lang", "khoai tây chiên", "bắp",
      "bỏng ngô", "nấm kim châm", "nấm rơm", "hành tây", "gạo", "mì gói", "mì tôm", "gia vị", "dầu ăn",
      "nước mắm", "nước tương", "xì dầu", "tương ớt", "muối", "bột ngọt", "trứng gà", "trứng vịt", "hạt điều",
      "đậu phộng", "ngũ cốc", "bánh quy", "kẹo", "socola", "sô cô la", "sữa tươi", "sữa chua", "sữa bột", "hộp sữa",
      "vinamilk", "th true milk", "yaourt",
      // drinks
      "đồ uống", "nước ngọt", "nước suối", "nước ép", "nước cam", "coca", "pepsi", "sting", "red bull",
      "lavie", "aquafina", "trà chanh", "trà đào", "trà tắc", "matcha", "cacao", "bạc xỉu", "cà phê sữa", "cà phê muối",
      "cf", "latte", "cappuccino", "espresso", "americano", "juice", "smoothie", "soda", "coke", "milk tea", "bubble tea",
      "boba", "mixue", "tocotoco", "ding tea", "passio", "trung nguyên", "ông bầu", "liho", "playmade", "chagee",
      // VN restaurant chains and convenience stores
      "pizza 4p", "pizza hut", "domino", "haidilao", "gogi", "king bbq", "manwah", "kichi kichi", "phở 24", "phở thìn",
      "popeyes", "texas chicken", "burger king", "subway", "circle k", "gs25", "ministop", "familymart", "family mart",
      "7-eleven", "7eleven", "kingfoodmart", "tiệm bánh", "bakery", "abc bakery", "tous les jours", "paris baguette",
      // Singapore food
      "chicken rice", "nasi lemak", "laksa", "char kway teow", "kaya toast", "roti prata", "prata", "bak kut teh",
      "mee goreng", "mee pok", "bak chor mee", "hokkien mee", "wanton mee", "satay", "chilli crab", "fish soup",
      "yong tau foo", "economic rice", "cai fan", "mala", "xiao long bao", "din tai fung", "ya kun", "toast box",
      "old chang kee", "bengawan solo", "breadtalk", "kopitiam", "food court", "foodcourt", "koufu", "kopi o",
      "teh tarik", "milo dinosaur", "don don donki", "donki",
      // English words
      "meal", "eat", "eating", "dining", "restaurant", "takeaway", "delivery food", "noodle", "noodles", "rice",
      "chicken", "beef", "pork", "fish", "seafood", "steak", "burger", "sandwich", "salad", "pasta", "spaghetti",
      "bread", "cake", "dessert", "snacks", "chips", "cookies", "candy", "chocolate", "yogurt", "milk", "eggs",
      "vegetables", "veggies", "meat", "tea", "drink", "drinks", "water", "grocery", "supermarket", "dumpling",
      "dumplings", "hotpot", "hot pot", "korean bbq", "kbbq"]],
    ["commute", "🚕", "Commute", "need", ["grab", "grabbike", "grabcar", "be", "xanh sm", "gojek", "taxi", "xe ôm", "xăng",
      "đổ xăng", "gửi xe", "giữ xe", "parking", "vé xe", "xe buýt", "bus", "mrt", "metro", "tàu", "train", "ez-link",
      "simplygo", "toll", "phí đường", "rửa xe", "sửa xe", "thay nhớt", "uber", "lyft", "comfortdelgro", "cdg"]],
    ["home", "🏠", "Home", "need", ["rent", "thuê nhà", "tiền nhà", "tiền phòng", "điện", "tiền điện", "nước", "tiền nước",
      "wifi", "internet", "fpt", "viettel", "vnpt", "mobifone", "vinaphone", "singtel", "starhub", "m1", "phone", "4g",
      "sim", "gas", "sp services", "conservancy", "quản lý", "phí quản lý", "đồ gia dụng", "dọn nhà", "giặt", "laundry"]],
    ["health", "🏥", "Health", "need", ["thuốc", "nhà thuốc", "pharmacy", "guardian", "watsons", "long châu", "pharmacity",
      "clinic", "phòng khám", "bệnh viện", "hospital", "khám", "bác sĩ", "doctor", "nha sĩ", "dentist", "răng", "vitamin",
      "gym", "yoga", "bơi", "swim", "massage", "cắt tóc", "haircut", "barber", "spa", "mỹ phẩm", "skincare"]],
    ["family", "👨‍👩‍👧", "Family", "need", ["bố mẹ", "ba mẹ", "bố", "mẹ", "ba", "má", "gửi nhà", "gửi về", "con", "em",
      "anh", "chị", "ông bà", "family", "parents"]],
    ["education", "🎓", "Education", "need", ["sách", "book", "books", "course", "học phí", "khóa học", "học", "lớp",
      "ielts", "toeic", "udemy", "coursera", "tuition", "school", "trường", "văn phòng phẩm", "stationery"]],
    ["shopping", "🛍️", "Shopping", "want", ["shopee", "lazada", "tiki", "tiktok shop", "sendo", "amazon", "taobao", "qoo10",
      "uniqlo", "zara", "h&m", "muji", "daiso", "ikea", "quần", "áo", "quần áo", "giày", "dép", "túi", "clothes", "shoes",
      "mall", "điện thoại", "laptop", "tai nghe", "đồ", "mua sắm", "shopping"]],
    ["fun", "🎮", "Fun", "want", ["phim", "xem phim", "movie", "cinema", "cgv", "lotte cinema", "galaxy", "golden village",
      "game", "steam", "karaoke", "concert", "show", "bar", "pub", "club", "nhậu", "bowling", "billiards", "bida",
      "đi chơi", "giải trí", "vé"]],
    ["gifts", "🎁", "Gifts", "want", ["đám cưới", "đám hỏi", "đám ma", "đám giỗ", "mừng", "mừng cưới", "lì xì", "quà",
      "gift", "present", "birthday", "sinh nhật", "thôi nôi", "tết", "từ thiện", "charity", "donation", "phúng điếu"]],
    ["travel", "✈️", "Travel", "want", ["vé máy bay", "máy bay", "flight", "vietjet", "vietnam airlines", "bamboo",
      "scoot", "singapore airlines", "airasia", "hotel", "khách sạn", "homestay", "resort", "airbnb", "agoda", "booking",
      "traveloka", "klook", "tour", "du lịch", "travel", "visa", "hành lý", "luggage"]],
    ["subs", "📱", "Subscriptions", "want", ["netflix", "spotify", "icloud", "youtube", "youtube premium", "apple music",
      "google one", "chatgpt", "claude", "adobe", "microsoft 365", "office", "github", "disney", "vieon", "fpt play",
      "subscription", "gói cước"]],
    ["other", "❓", "Other", "want", []],
    ["income", "💼", "Income", "income", ["lương", "tiền lương", "salary", "payroll", "thưởng", "bonus", "refund", "hoàn tiền",
      "cashback", "lãi", "lãi suất", "interest", "cổ tức", "dividend", "freelance", "bán", "thu nhập", "income"]],
  ];
  // Raise when the keyword lists above grow, so phones that already have the categories get the new words.
  const KEYWORDS_VERSION = 3;
  function keywordUpdates(existing, now) {
    const out = [];
    for (const [id, , , , keywords] of CATEGORIES) {
      const c = existing.get(id);
      if (!c || c.deleted) continue;
      const have = new Set((c.keywords || []).map((k) => k.toLowerCase()));
      const add = keywords.filter((k) => !have.has(k.toLowerCase()));
      if (add.length) out.push({ ...c, keywords: [...(c.keywords || []), ...add], updated_at: now });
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

  const MOOD_TAGS = ["Slept well", "Slept badly", "Family", "Friends", "Partner", "Productive", "Stressed",
    "Overtime", "Exercise", "Sick", "Went out", "Stayed home", "Rain"];
  const moodTags = () => MOOD_TAGS.map((label) => ({ id: label.toLowerCase().replace(/\s+/g, "-"), label }));

  // One wallet for everything, in the currency picked on first open (its id stays "cash" for older data).
  const starterWallets = (currency) => [
    { id: "cash", emoji: "👛", name: "Wallet", currency, opening: 0, order: 0 },
  ];

  const api = { starterCategories, starterHabit, moodTags, starterWallets, keywordUpdates, KEYWORDS_VERSION };
  if (typeof module !== "undefined") module.exports = api;
  else root.Defaults = api;
})(this);
