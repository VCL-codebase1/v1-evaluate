-- 0012: web push subscriptions for estimate notifications

create table if not exists push_subscriptions (
  id text primary key,
  organization_id text not null,
  user_id text not null references users(id) on delete cascade,
  endpoint text not null unique,
  p256dh text not null,
  auth text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists push_subscriptions_org_user_idx
  on push_subscriptions(organization_id, user_id);
