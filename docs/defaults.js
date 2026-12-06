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
      "jollibee", "pizza", "sushi", "ramen", "dimsum", "bánh", "kem", "ice cream", "groceries", "food"]],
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
  const KEYWORDS_VERSION = 2;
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

  // Where money sits. The default currency is the one picked on first open.
  const starterWallets = (currency) => [
    { id: "cash", emoji: "💵", name: "Cash", currency, opening: 0, order: 0, archived: false },
    { id: "bank", emoji: "🏦", name: "Bank", currency, opening: 0, order: 1, archived: false },
  ];

  const api = { starterCategories, starterHabit, moodTags, starterWallets, keywordUpdates, KEYWORDS_VERSION };
  if (typeof module !== "undefined") module.exports = api;
  else root.Defaults = api;
})(this);
