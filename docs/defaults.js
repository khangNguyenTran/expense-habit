// Starter data created on first open. Fixed ids, so two installs merge cleanly.
(function (root) {
  const CATEGORIES = [
    // id, emoji, name, group, keywords (accents optional; matching ignores them)
    ["food", "🍜", "Food", "need", ["phở", "bún", "cơm", "bánh mì", "chợ", "siêu thị", "hawker", "ntuc", "fairprice",
      "cà phê", "cafe", "coffee", "trà sữa", "kopi", "lunch", "dinner", "breakfast", "ăn sáng", "ăn trưa", "ăn tối",
      "grabfood", "shopeefood", "nhà hàng", "lẩu", "restaurant"]],
    ["commute", "🚕", "Commute", "need", ["grab", "xăng", "gửi xe", "taxi", "mrt", "bus", "ez-link", "be", "xanh sm"]],
    ["home", "🏠", "Home", "need", ["rent", "thuê nhà", "điện", "nước", "wifi", "internet", "phone", "4g", "gas"]],
    ["health", "🏥", "Health", "need", ["thuốc", "clinic", "bệnh viện", "khám", "nha sĩ", "gym", "cắt tóc", "pharmacy"]],
    ["family", "👨‍👩‍👧", "Family", "need", ["bố mẹ", "ba mẹ", "gửi nhà", "con"]],
    ["education", "🎓", "Education", "need", ["sách", "book", "course", "học phí", "khóa học", "udemy"]],
    ["shopping", "🛍️", "Shopping", "want", ["shopee", "lazada", "tiki", "uniqlo", "quần áo", "giày", "clothes"]],
    ["fun", "🎮", "Fun", "want", ["phim", "movie", "cgv", "game", "karaoke", "concert", "bar"]],
    ["gifts", "🎁", "Gifts", "want", ["đám cưới", "đám ma", "mừng", "lì xì", "quà", "gift", "birthday", "sinh nhật"]],
    ["travel", "✈️", "Travel", "want", ["vé máy bay", "flight", "hotel", "khách sạn", "airbnb", "agoda"]],
    ["subs", "📱", "Subscriptions", "want", ["netflix", "spotify", "icloud", "youtube", "chatgpt", "claude"]],
    ["other", "❓", "Other", "want", []],
    ["income", "💼", "Income", "income", ["lương", "salary", "thưởng", "bonus", "refund", "hoàn tiền"]],
  ];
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

  const api = { starterCategories, starterHabit, moodTags };
  if (typeof module !== "undefined") module.exports = api;
  else root.Defaults = api;
})(this);
