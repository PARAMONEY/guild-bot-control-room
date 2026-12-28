// A hand-picked set of standard emojis for channel names, with words to search by.
// Discord allows only standard emojis in names, not a server's own ones.

export interface EmojiGroup {
  label: string;
  /** Each entry is the emoji followed by its search words. */
  items: string[];
}

export const EMOJI_GROUPS: EmojiGroup[] = [
  {
    label: "Chat",
    items: [
      "💬 chat general talk speech", "🗨️ chat talk bubble", "💭 thoughts off topic", "👋 welcome hello wave", "🙋 introductions hand",
      "🤝 partners handshake", "🗣️ voice speaking talk", "📣 announcements megaphone", "📢 announcements news loud", "🔔 pings notifications bell",
      "📰 news paper", "🗞️ news updates", "📌 pinned important rules", "📍 pin location", "✉️ mail letters", "📨 inbox mail", "📝 notes forms write",
    ],
  },
  {
    label: "Info & rules",
    items: [
      "📜 rules scroll", "📖 guide book info", "📚 resources library books", "ℹ️ info information", "❓ questions faq help", "❔ questions faq",
      "✅ verify verified check done", "☑️ check verify", "🔰 start beginner new", "🧭 guide directions compass", "🗺️ map directory", "🏷️ roles tags label",
      "🎭 roles masks", "📋 list rules clipboard", "🗂️ archive files", "🗃️ archive storage", "🔗 links chain", "📎 links clip",
    ],
  },
  {
    label: "Support & staff",
    items: [
      "🎫 tickets ticket support", "🎟️ tickets ticket", "🆘 help support sos", "🛟 support help", "🛠️ staff tools mod", "🔧 tools settings", "⚙️ settings bot commands gear",
      "🤖 bot commands robot", "🛡️ moderation staff shield", "👮 moderation police staff", "🔨 bans moderation hammer", "⚖️ appeals rules justice", "🚨 reports alerts alarm",
      "🚫 blocked banned", "⚠️ warnings warning", "🔒 private locked staff", "🔓 open unlocked", "🔑 access key", "👑 owner admin crown", "💼 staff business applications",
      "📥 inbox applications", "📤 outbox", "🧾 logs receipts", "📊 stats polls chart", "📈 stats growth", "🕵️ logs audit detective", "🍯 honeypot honey trap",
    ],
  },
  {
    label: "Community",
    items: [
      "🎉 giveaways party events", "🎁 giveaways gifts", "🎊 celebrations events", "🏆 leaderboard winners trophy", "🥇 top first medal", "⭐ starboard star", "🌟 highlights star",
      "✨ sparkles new", "💡 suggestions ideas", "🗳️ polls votes", "📅 events calendar", "🗓️ schedule events", "🎂 birthdays cake", "💎 boosters premium diamond",
      "🚀 boosts launch updates", "💖 supporters love", "❤️ love heart", "🔥 hot trending fire", "💯 best hundred", "🙌 thanks praise", "👀 sneak peeks eyes",
      "🤣 memes funny laugh", "😂 memes funny", "😎 cool", "🥳 party", "😴 afk sleep", "🫡 salute staff",
    ],
  },
  {
    label: "Media & creative",
    items: [
      "📷 photos pictures camera", "📸 selfies photos", "🖼️ art gallery media", "🎨 art design creative", "🎬 clips videos movies", "🎥 videos film", "📺 streams tv watch",
      "🔴 live stream", "🎙️ podcast voice mic", "🎤 karaoke voice mic", "🎧 music listening", "🎵 music songs", "🎶 music", "📻 radio music", "🎹 music piano",
      "🎸 music guitar", "✏️ writing drawing", "📝 writing", "🧵 threads", "📦 downloads resources box", "💾 downloads save",
    ],
  },
  {
    label: "Gaming & voice",
    items: [
      "🎮 gaming games", "🕹️ arcade games", "🎲 games dice fun", "♟️ chess strategy", "🃏 cards games", "🎯 goals aim", "⚔️ battles pvp", "🏹 hunting ranged",
      "🧱 minecraft building blocks", "⛏️ minecraft mining", "🔫 shooters fps", "🏎️ racing", "⚽ football sports", "🏀 basketball sports", "🔊 voice sound speaker",
      "🔈 voice quiet", "🔇 muted afk", "📞 calls voice phone", "🎪 events stage", "🛋️ lounge chill", "☕ cafe chill coffee", "🍿 movies watch party", "🌙 night late",
    ],
  },
  {
    label: "Topics",
    items: [
      "💻 coding tech computer", "🖥️ setups tech", "📱 mobile phones", "🧪 testing lab beta", "🐛 bugs", "🧠 learning study", "🎓 school study", "💰 economy money shop",
      "🛒 shop store market", "💸 trading money", "🏪 shop store", "🍕 food pizza", "🍔 food", "🐶 pets dogs", "🐱 pets cats", "🌍 world languages international",
      "✈️ travel", "🚗 cars", "🏋️ fitness gym", "📚 books reading", "🎞️ anime film", "🌸 anime flowers", "🧩 puzzles", "🔞 adults nsfw",
    ],
  },
  {
    label: "Symbols",
    items: [
      "🟢 green online", "🔵 blue", "🟣 purple", "🟡 yellow", "🟠 orange", "🔴 red", "⚪ white", "⚫ black", "🟩 green square", "🟦 blue square", "🟪 purple square",
      "🔹 small blue diamond", "🔸 small orange diamond", "🔷 blue diamond", "🔶 orange diamond", "➡️ arrow right", "▶️ play arrow", "➕ plus add", "➖ minus",
      "❗ important exclamation", "❌ no cross", "⭕ circle", "♾️ infinity", "🆕 new", "🆓 free", "🔝 top", "1️⃣ one", "2️⃣ two", "3️⃣ three",
    ],
  },
];

/** Groups narrowed to the emojis whose words contain the search. */
export function searchEmojis(search: string): { label: string; emojis: string[] }[] {
  const wanted = search.trim().toLowerCase();
  return EMOJI_GROUPS.map((group) => ({
    label: group.label,
    emojis: group.items.filter((item) => wanted === "" || item.toLowerCase().includes(wanted)).map((item) => item.split(" ")[0] ?? ""),
  })).filter((group) => group.emojis.length > 0);
}
