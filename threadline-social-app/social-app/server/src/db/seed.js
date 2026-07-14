require('dotenv').config();
const bcrypt = require('bcryptjs');
const db = require('./index');

const passwordHash = bcrypt.hashSync('password123', 10);

const users = [
  { username: 'ava_writes', email: 'ava@example.com', displayName: 'Ava Bennett', bio: 'Essays on slow living and small towns.', avatarColor: '#C1502E' },
  { username: 'kenji_codes', email: 'kenji@example.com', displayName: 'Kenji Ito', bio: 'Backend engineer. Coffee-powered.', avatarColor: '#4C6B8A' },
  { username: 'mira_makes', email: 'mira@example.com', displayName: 'Mira Osei', bio: 'Ceramics, sourdough, occasional chaos.', avatarColor: '#6B7A5E' },
];

const insertUser = db.prepare(`
  INSERT INTO users (username, email, password_hash, display_name, bio, avatar_color)
  VALUES (@username, @email, @passwordHash, @displayName, @bio, @avatarColor)
`);

const userIds = {};
for (const u of users) {
  const existing = db.prepare('SELECT id FROM users WHERE username = ?').get(u.username);
  if (existing) {
    userIds[u.username] = existing.id;
    continue;
  }
  const info = insertUser.run({ ...u, passwordHash });
  userIds[u.username] = info.lastInsertRowid;
}

const insertPost = db.prepare('INSERT INTO posts (user_id, content) VALUES (?, ?)');
const posts = [
  { author: 'ava_writes', content: 'Finished a full draft this morning. Nothing beats that first coffee after a good writing session.' },
  { author: 'kenji_codes', content: 'Shipped rate limiting on the auth routes today. Small change, much safer API.' },
  { author: 'mira_makes', content: 'The kiln finally cooled down — six new mugs, only one casualty.' },
];

const postIds = [];
for (const p of posts) {
  const info = insertPost.run(userIds[p.author], p.content);
  postIds.push(info.lastInsertRowid);
}

const insertComment = db.prepare('INSERT INTO comments (post_id, user_id, content) VALUES (?, ?, ?)');
insertComment.run(postIds[0], userIds.kenji_codes, 'Love this. What are you working on?');
insertComment.run(postIds[2], userIds.ava_writes, 'Need to see photos of these mugs immediately.');

const insertLike = db.prepare(
  'INSERT OR IGNORE INTO likes (post_id, user_id) VALUES (?, ?)'
);
insertLike.run(postIds[0], userIds.mira_makes);
insertLike.run(postIds[0], userIds.kenji_codes);
insertLike.run(postIds[1], userIds.ava_writes);

const insertFollow = db.prepare(
  'INSERT OR IGNORE INTO follows (follower_id, following_id) VALUES (?, ?)'
);
insertFollow.run(userIds.ava_writes, userIds.kenji_codes);
insertFollow.run(userIds.ava_writes, userIds.mira_makes);
insertFollow.run(userIds.kenji_codes, userIds.ava_writes);

console.log('Seed complete. Demo accounts (password: "password123"):');
users.forEach((u) => console.log(`  - ${u.username}`));
