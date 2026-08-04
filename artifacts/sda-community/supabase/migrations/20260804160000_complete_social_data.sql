-- Complete persistent social relationships, community membership and video visibility.

ALTER TABLE profiles ADD COLUMN IF NOT EXISTS email text;
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS pronouns text;
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS account_type text NOT NULL DEFAULT 'personal';
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS category text;
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS show_contact_info boolean NOT NULL DEFAULT false;
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS last_seen_at timestamptz;

ALTER TABLE posts ADD COLUMN IF NOT EXISTS audience text NOT NULL DEFAULT 'everyone';
ALTER TABLE posts ADD COLUMN IF NOT EXISTS community_id uuid REFERENCES communities(id) ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS posts_community_idx ON posts(community_id, created_at DESC);

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'posts_audience_check') THEN
    ALTER TABLE posts ADD CONSTRAINT posts_audience_check CHECK (audience IN ('everyone','followers','community'));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'profiles_account_type_check') THEN
    ALTER TABLE profiles ADD CONSTRAINT profiles_account_type_check CHECK (account_type IN ('personal','creator','business'));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'follows_not_self_check') THEN
    ALTER TABLE follows ADD CONSTRAINT follows_not_self_check CHECK (follower_id <> following_id);
  END IF;
END $$;

CREATE OR REPLACE FUNCTION sync_follow_profile_counts()
RETURNS TRIGGER AS $$
BEGIN
  IF TG_OP <> 'DELETE' THEN
    UPDATE profiles SET following_count = (SELECT count(*) FROM follows WHERE follower_id = NEW.follower_id) WHERE id = NEW.follower_id;
    UPDATE profiles SET follower_count = (SELECT count(*) FROM follows WHERE following_id = NEW.following_id) WHERE id = NEW.following_id;
  END IF;
  IF TG_OP <> 'INSERT' THEN
    UPDATE profiles SET following_count = (SELECT count(*) FROM follows WHERE follower_id = OLD.follower_id) WHERE id = OLD.follower_id;
    UPDATE profiles SET follower_count = (SELECT count(*) FROM follows WHERE following_id = OLD.following_id) WHERE id = OLD.following_id;
  END IF;
  IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;
DROP TRIGGER IF EXISTS sync_follow_counts ON follows;
CREATE TRIGGER sync_follow_counts AFTER INSERT OR UPDATE OR DELETE ON follows
  FOR EACH ROW EXECUTE FUNCTION sync_follow_profile_counts();

CREATE OR REPLACE FUNCTION sync_community_member_count()
RETURNS TRIGGER AS $$
BEGIN
  IF TG_OP <> 'DELETE' THEN
    UPDATE communities SET member_count = (SELECT count(*) FROM community_members WHERE community_id = NEW.community_id) WHERE id = NEW.community_id;
  END IF;
  IF TG_OP <> 'INSERT' THEN
    UPDATE communities SET member_count = (SELECT count(*) FROM community_members WHERE community_id = OLD.community_id) WHERE id = OLD.community_id;
  END IF;
  IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;
DROP TRIGGER IF EXISTS sync_community_members ON community_members;
CREATE TRIGGER sync_community_members AFTER INSERT OR UPDATE OR DELETE ON community_members
  FOR EACH ROW EXECUTE FUNCTION sync_community_member_count();

CREATE OR REPLACE FUNCTION sync_profile_post_count()
RETURNS TRIGGER AS $$
BEGIN
  IF TG_OP <> 'DELETE' THEN
    UPDATE profiles SET post_count = (SELECT count(*) FROM posts WHERE user_id = NEW.user_id) WHERE id = NEW.user_id;
  END IF;
  IF TG_OP <> 'INSERT' THEN
    UPDATE profiles SET post_count = (SELECT count(*) FROM posts WHERE user_id = OLD.user_id) WHERE id = OLD.user_id;
  END IF;
  IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;
DROP TRIGGER IF EXISTS sync_profile_posts ON posts;
CREATE TRIGGER sync_profile_posts AFTER INSERT OR UPDATE OR DELETE ON posts
  FOR EACH ROW EXECUTE FUNCTION sync_profile_post_count();

-- Backfill counters for existing data.
UPDATE profiles p SET
  follower_count = (SELECT count(*) FROM follows f WHERE f.following_id = p.id),
  following_count = (SELECT count(*) FROM follows f WHERE f.follower_id = p.id),
  post_count = (SELECT count(*) FROM posts po WHERE po.user_id = p.id);
UPDATE communities c SET member_count = (
  SELECT count(*) FROM community_members cm WHERE cm.community_id = c.id
);
