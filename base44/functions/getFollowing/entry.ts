import { createClientFromRequest } from 'npm:@base44/sdk@0.8.6';

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const { userId, limit = 50, offset = 0 } = await req.json();

    if (!userId) {
      return Response.json({ error: 'userId is required' }, { status: 400 });
    }

    // Get Follow records where this user is the follower
    const follows = await base44.entities.Follow.filter(
      { follower_user_id: userId },
      '-created_date',
      limit + 1 // Fetch one extra to check if there's more
    );

    // Get the followed user IDs
    const followingUserIds = follows.slice(0, limit).map(f => f.following_user_id);

    // Fetch user profiles for each followed user
    const items = [];
    for (const followingUserId of followingUserIds) {
      const profiles = await base44.entities.UserProfile.filter({ user_email: followingUserId });
      if (profiles.length > 0) {
        const profile = profiles[0];
        items.push({
          id: followingUserId,
          displayName: profile.display_name,
          username: profile.username,
          avatarUrl: profile.avatar_url,
          bio: profile.bio,
        });
      }
    }

    const hasMore = follows.length > limit;

    return Response.json({
      success: true,
      items,
      hasMore,
      nextOffset: hasMore ? offset + limit : null,
    });

  } catch (error) {
    console.error('❌ [getFollowing] Error:', error);
    return Response.json({ error: error.message }, { status: 500 });
  }
});