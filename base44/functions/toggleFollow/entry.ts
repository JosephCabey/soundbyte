import { createClientFromRequest } from 'npm:@base44/sdk@0.8.6';

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();

    if (!user) {
      return Response.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { targetUserId } = await req.json();

    if (!targetUserId) {
      return Response.json({ error: 'targetUserId is required' }, { status: 400 });
    }

    if (user.email === targetUserId) {
      return Response.json({ error: 'Cannot follow yourself' }, { status: 400 });
    }

    console.log('🔄 [toggleFollow] START', {
      currentUserId: user.email,
      targetUserId: targetUserId,
    });

    // Check if already following
    const existingFollows = await base44.entities.Follow.filter({
      follower_user_id: user.email,
      following_user_id: targetUserId,
    });

    let isFollowing;
    let followRowId = null;

    if (existingFollows.length > 0) {
      // Unfollow
      console.log('👋 [toggleFollow] UNFOLLOW - deleting existing follow:', existingFollows[0].id);
      await base44.entities.Follow.delete(existingFollows[0].id);
      isFollowing = false;
    } else {
      // Follow
      console.log('➕ [toggleFollow] FOLLOW - creating new follow');
      const newFollow = await base44.entities.Follow.create({
        follower_user_id: user.email,
        following_user_id: targetUserId,
      });
      followRowId = newFollow.id;
      isFollowing = true;
      console.log('✅ [toggleFollow] Created follow row:', followRowId);
    }

    // Compute authoritative counts from Follow table
    const followersOfTarget = await base44.entities.Follow.filter({
      following_user_id: targetUserId,
    });
    const followersCount = followersOfTarget.length;

    const followingByCurrentUser = await base44.entities.Follow.filter({
      follower_user_id: user.email,
    });
    const followingCount = followingByCurrentUser.length;

    console.log('📊 [toggleFollow] Computed counts:', {
      targetUserId,
      followersCount,
      currentUserId: user.email,
      followingCount,
      createdFollowRowId: followRowId || 'deleted',
    });

    // Update UserProfile counts
    const targetProfiles = await base44.asServiceRole.entities.UserProfile.filter({
      user_email: targetUserId,
    });
    if (targetProfiles.length > 0) {
      await base44.asServiceRole.entities.UserProfile.update(targetProfiles[0].id, {
        followers_count: followersCount,
      });
      console.log('✅ [toggleFollow] Updated target profile followers_count:', followersCount);
    }

    const currentUserProfiles = await base44.asServiceRole.entities.UserProfile.filter({
      user_email: user.email,
    });
    if (currentUserProfiles.length > 0) {
      await base44.asServiceRole.entities.UserProfile.update(currentUserProfiles[0].id, {
        following_count: followingCount,
      });
      console.log('✅ [toggleFollow] Updated current user following_count:', followingCount);
    }

    return Response.json({
      success: true,
      isFollowing,
      followersCount,
      followingCount,
      targetUserId,
    });

  } catch (error) {
    console.error('❌ [toggleFollow] Error:', error);
    return Response.json({ error: error.message }, { status: 500 });
  }
});