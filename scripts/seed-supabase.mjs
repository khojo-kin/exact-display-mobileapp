#!/usr/bin/env node
import { createClient } from '@supabase/supabase-js';

const SUPABASE_URL = process.env.SUPABASE_URL;
const SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) {
  console.error('ERROR: Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in your environment.');
  process.exit(1);
}

const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });

function randInt(max) { return Math.floor(Math.random() * max) + 1; }

async function run() {
  try {
    console.log('Seeding: inserting users...');
    const usersToInsert = [
      {
        username: 'kingsford',
        email: 'kingsfordko11@icloud.com',
        password_hash: 'SEED_PLACEHOLDER',
        display_name: 'Kingsford Kojo',
        bio: 'Community leader, coffee enthusiast.',
        avatar_url: null,
        role: 'member',
        is_verified: true,
        church_branch: 'Main Branch'
      },
      {
        username: 'emma',
        email: 'emma@example.com',
        password_hash: 'SEED_PLACEHOLDER',
        display_name: 'Emma Grace',
        bio: 'Youth worker and musician.',
        avatar_url: null,
        role: 'youth_leader',
        is_verified: true,
        church_branch: 'North'
      },
      {
        username: 'samuel',
        email: 'samuel@example.com',
        password_hash: 'SEED_PLACEHOLDER',
        display_name: 'Samuel T',
        bio: 'Devotional writer.',
        avatar_url: null,
        role: 'member',
        is_verified: false,
        church_branch: 'East'
      }
    ];

    const { data: insertedUsers, error: usersError } = await supabase.from('users').insert(usersToInsert).select('*');
    if (usersError) throw usersError;
    console.log('Inserted users:', insertedUsers.map(u => ({ id: u.id, username: u.username })));

    console.log('Seeding: inserting communities...');
    const communitiesToInsert = [
      { name: 'Campus Fellowship', slug: 'campus-fellowship', description: 'Students and young adults', icon_name: 'users', color: '#7C3AED', member_count: 3, created_by_id: insertedUsers[0].id },
      { name: 'Worship Team', slug: 'worship-team', description: 'Musicians and worship leaders', icon_name: 'music', color: '#059669', member_count: 2, created_by_id: insertedUsers[1].id }
    ];
    const { data: insertedCommunities, error: commError } = await supabase.from('communities').insert(communitiesToInsert).select('*');
    if (commError) throw commError;
    console.log('Inserted communities:', insertedCommunities.map(c => ({ id: c.id, slug: c.slug })));

    console.log('Seeding: adding community members...');
    const communityMembers = [
      { community_id: insertedCommunities[0].id, user_id: insertedUsers[0].id },
      { community_id: insertedCommunities[0].id, user_id: insertedUsers[1].id },
      { community_id: insertedCommunities[1].id, user_id: insertedUsers[1].id }
    ];
    await supabase.from('community_members').insert(communityMembers);

    console.log('Seeding: creating posts...');
    const postsToInsert = [
      { author_id: insertedUsers[0].id, community_id: insertedCommunities[0].id, content: 'Welcome to campus fellowship! Join our weekly meetup.', flair: 'announcement' },
      { author_id: insertedUsers[1].id, community_id: insertedCommunities[1].id, content: 'Practices this Friday at 6pm. All musicians welcome.', flair: 'event' },
      { author_id: insertedUsers[2].id, community_id: null, content: 'Morning devotional: Be still and know.' }
    ];
    const { data: insertedPosts, error: postsError } = await supabase.from('posts').insert(postsToInsert).select('*');
    if (postsError) throw postsError;
    console.log('Inserted posts:', insertedPosts.map(p => ({ id: p.id, authorId: p.author_id })));

    console.log('Seeding: adding comments...');
    const commentsToInsert = [
      { post_id: insertedPosts[0].id, author_id: insertedUsers[1].id, content: 'Looking forward to it!' },
      { post_id: insertedPosts[1].id, author_id: insertedUsers[0].id, content: 'I can bring a guitar.' }
    ];
    await supabase.from('comments').insert(commentsToInsert);

    console.log('Seeding: creating a conversation and messages...');
    const { data: conv } = await supabase.from('conversations').insert({ is_group: false, created_by_id: insertedUsers[0].id }).select('*');
    const conversationId = conv[0].id;
    await supabase.from('conversation_participants').insert([
      { conversation_id: conversationId, user_id: insertedUsers[0].id },
      { conversation_id: conversationId, user_id: insertedUsers[1].id }
    ]);
    await supabase.from('messages').insert([
      { conversation_id: conversationId, sender_id: insertedUsers[0].id, content: 'Hey, are you coming to practice?' },
      { conversation_id: conversationId, sender_id: insertedUsers[1].id, content: 'Yes — see you there!' }
    ]);

    console.log('Seeding complete.');
    console.log('Notes:');
    console.log('- The script inserts data into the Postgres `users`, `communities`, `posts`, `comments`, `conversations`, and `messages` tables.');
    console.log('- It does NOT create Supabase Auth users. To log in via Supabase Auth, create an auth user in the Supabase dashboard or use the Admin API separately.');
    process.exit(0);
  } catch (err) {
    console.error('Seeding failed:', err);
    process.exit(1);
  }
}

run();
